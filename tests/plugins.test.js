'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const { Plugins } = require('../backend/plugins');
const { Market } = require('../backend/market');
const { GnAccount, ALLOWED } = require('../backend/gnaccount');
const { writeZip } = require('../backend/nxp');
const { Store } = require('../backend/store');
const { tmp, fakeCrypto } = require('./fixture');

const pack = (manifest, main = 'module.exports = n => { n.ui.set([{ type: "text", text: "hallo " + n.app.id }]); };') =>
    writeZip({ 'plugin.json': Buffer.from(JSON.stringify(Object.assign({ format: 1, id: 'demo', name: 'Demo', version: '1.0.0', main: 'main.js' }, manifest))), 'main.js': Buffer.from(main) });
const fakeApp = (extra = {}) => { const dir = tmp(); return Object.assign({ dataDir: dir, store: new Store(path.join(dir, 's.json'), fakeCrypto), host: {}, gn: { status: () => ({ connected: false }) } }, extra); };
const waitFor = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 50)); } throw new Error('Zeitüberschreitung'); };

test('Plugins: nur Pakete mit "apps" für D2 Nexus, fremde Rechte nur angezeigt', async () => {
    const p = new Plugins(fakeApp());
    assert.throws(() => p.inspect(pack({})), /nur für VRC Nexus/);                       // ohne "apps" = altes VRC-Plugin
    assert.throws(() => p.inspect(pack({ apps: ['d2'], permissions: ['root'] })), /Unbekannte Rechte/);
    assert.throws(() => p.inspect(pack({ apps: ['d2'], d2nexus: '>=99.0.0' })), /braucht D2 Nexus 99/);
    const r = p.inspect(pack({ apps: ['vrc', 'd2'], permissions: ['ghostnode', 'chatbox', 'destiny'] }));
    assert.deepStrictEqual(r.perms.map(x => x.id), ['ghostnode', 'destiny']);
    assert.deepStrictEqual(r.foreign.map(x => x.id), ['chatbox']);
    assert.ok(/^[0-9a-f]{24}$/.test(r.token));
});

test('Plugins: mitgeliefertes Admin-Panel installieren, startet abgeschottet und zeigt Anmelde-Knopf', async () => {
    const app = fakeApp();
    const p = new Plugins(app);
    const l = await p.action('list');
    assert.ok(l.bundled.includes('ghostnode-admin'));
    const r = await p.action('inspect', { bundled: 'ghostnode-admin' });
    assert.strictEqual(r.manifest.id, 'ghostnode-admin');
    assert.deepStrictEqual(r.manifest.apps, ['vrc', 'd2']);
    await p.action('install', { token: r.token });
    try {
        const ui = await waitFor(() => { const it = p.list().find(x => x.id === 'ghostnode-admin'); return it && it.ui.length && it.ui; });
        assert.ok(ui.some(x => x.type === 'button' && x.id === 'login'));
        assert.ok(ui.some(x => /D2 Nexus/.test(x.text || '')));
    } finally { await p.stop(); }
});

test('Plugins: ohne Recht kein Zugriff auf GhostNode, VRC-Aufrufe abgelehnt', async () => {
    const p = new Plugins(fakeApp());
    const main = 'module.exports = async n => { const out = []; for (const f of [() => n.ghostnode.status(), () => n.chatbox ? n.chatbox.send("x") : Promise.reject(new Error("fehlt"))]) { try { await f(); out.push("ok"); } catch (e) { out.push("nein"); } } n.ui.set([{ type: "text", text: out.join(",") + "|" + n.app.id }]); };';
    const r = p.inspect(pack({ apps: ['d2'] }, main));
    await p.install(r.token);
    try {
        const ui = await waitFor(() => { const it = p.list().find(x => x.id === 'demo'); return it && it.ui.length && it.ui; });
        assert.strictEqual(ui[0].text, 'nein,nein|d2');
    } finally { await p.stop(); }
});

function signedIndex(plugins) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const index = JSON.stringify({ format: 1, generated: 1, plugins });
    const key = publicKey.export({ format: 'der', type: 'spki' }).subarray(12).toString('base64');
    return { index, key, sig: crypto.sign(null, Buffer.from(index), privateKey).toString('base64') };
}

test('Marktplatz: signierter Katalog, nur Plugins für D2 Nexus, Prüfsumme beim Laden', async () => {
    const buf = pack({ id: 'both', apps: ['vrc', 'd2'] }).toString('base64');
    const raw = Buffer.from(buf, 'base64');
    const plugins = [
        { id: 'vrc-only', name: 'Nur VRC', version: '1.0.0' },
        { id: 'both', name: 'Beide', version: '1.0.0', apps: ['vrc', 'd2'], tags: ['admin'], size: raw.length, sha256: crypto.createHash('sha256').update(raw).digest('hex'), url: 'https://ghostnode-labs.dev/market.php?dl=both' },
        { id: 'future', name: 'Zukunft', version: '1.0.0', apps: ['d2'], d2nexus: '>=99.0.0' },
    ];
    const signed = signedIndex(plugins);
    const app = fakeApp();
    app.plugins = new Plugins(app);
    let bad = false;
    const m = new Market(app, { fetch: async u => u.includes('api=index') ? { ok: true, status: 200, json: async () => signed } : { ok: true, status: 200, arrayBuffer: async () => (bad ? Buffer.from('x') : raw) } });
    const l = await m.list(true);
    assert.deepStrictEqual(l.items.map(i => i.id), ['both', 'future']);
    assert.strictEqual(l.items[1].fits, false);
    assert.deepStrictEqual(l.items[0].tags, ['admin']);
    const g = await m.get('both');
    assert.strictEqual(g.manifest.id, 'both'); assert.ok(g.market);
    await assert.rejects(m.get('vrc-only'), /nicht für D2 Nexus/);
    bad = true;
    await assert.rejects(m.get('both'), /Größe|Prüfsumme/);
    // anderer Schlüssel = abgelehnt (gemerkt beim ersten Abruf)
    const other = signedIndex(plugins);
    const m2 = new Market(app, { fetch: async () => ({ ok: true, status: 200, json: async () => other }) });
    await assert.rejects(m2.list(true), /Signaturschlüssel/);
});

test('GhostNode-Konto: nur freigegebene Pfade, Token verschlüsselt, 401 meldet ab', async () => {
    const data = {};
    const calls = [];
    let status = 200;
    const gn = new GnAccount({ base: () => 'https://gn.test', get: k => data[k] ?? null, set: (k, v) => { data[k] = v; }, crypt: fakeCrypto, openUrl: () => {},
        fetch: async (u, o) => { calls.push([u, o]); return { ok: status < 400, status, json: async () => (status < 400 ? { id: 1, name: 'Ada', admin: true } : { error: 'x' }) }; } });
    assert.ok(ALLOWED.test('admin/market/review'));
    assert.ok(!ALLOWED.test('admin/../keys'));
    await assert.rejects(gn.api('GET', 'me'), /Nicht mit GhostNode verbunden/);
    gn.saveToken('gno_' + 'a'.repeat(40), null);
    assert.ok(!String(data.gn_account).includes('gno_'));                     // nicht im Klartext
    await assert.rejects(gn.api('GET', 'keys'), /nicht erlaubt/);
    await assert.rejects(gn.api('DELETE', 'me'), /nicht erlaubt/);
    const me = await gn.refresh();
    assert.strictEqual(me.name, 'Ada');
    assert.strictEqual(calls[0][0], 'https://gn.test/api.php?r=me');
    assert.strictEqual(calls[0][1].headers.Authorization, 'Bearer gno_' + 'a'.repeat(40));
    assert.deepStrictEqual(gn.status().admin, true);
    status = 401;
    await assert.rejects(gn.api('GET', 'admin/overview'), /abgelaufen/);
    assert.strictEqual(gn.status().connected, false);
});

test('GhostNode-Konto: Anmeldung per PKCE über 127.0.0.1-Rückruf', async () => {
    const data = {};
    let tokenBody = null;
    const gn = new GnAccount({ base: () => 'https://gn.test', get: k => data[k] ?? null, set: (k, v) => { data[k] = v; }, crypt: fakeCrypto,
        openUrl: url => {
            const u = new URL(url);
            assert.strictEqual(u.searchParams.get('client_id'), 'gnc_6e6578757361707073303031');
            assert.strictEqual(u.searchParams.get('code_challenge_method'), 'S256');
            assert.ok(/admin/.test(u.searchParams.get('scope')));
            const back = new URL(u.searchParams.get('redirect_uri'));
            assert.strictEqual(back.hostname, '127.0.0.1');
            // falscher state wird abgelehnt? → erst gültig zurückkehren
            back.searchParams.set('code', 'ab'.repeat(16)); back.searchParams.set('state', u.searchParams.get('state'));
            setTimeout(() => http.get(back.toString(), r => r.resume()), 20);
        },
        fetch: async (u, o) => {
            if (u.endsWith('r=token')) { tokenBody = new URLSearchParams(o.body); return { ok: true, status: 200, json: async () => ({ access_token: 'gno_' + 'b'.repeat(40) }) }; }
            return { ok: true, status: 200, json: async () => ({ id: 2, name: 'Bea', admin: true }) };
        } });
    const s = await gn.login();
    assert.strictEqual(s.connected, true);
    assert.strictEqual(s.user.name, 'Bea');
    assert.strictEqual(tokenBody.get('grant_type'), 'authorization_code');
    assert.ok(tokenBody.get('code_verifier').length >= 43);
    assert.strictEqual(gn.token(), 'gno_' + 'b'.repeat(40));
});

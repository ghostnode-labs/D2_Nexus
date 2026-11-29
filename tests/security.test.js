'use strict';
/* Sicherheit: Update-Signaturen (Wegwerf-Schlüssel), Adressen nach draußen, CSP der Oberfläche. Nur Attrappen. */
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const S = require('../backend/updsig');
const { Updater } = require('../backend/updater');
const { Store } = require('../backend/store');
const { safeExternal, sameFile } = require('../backend/extlink');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const pair = () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
    return { priv: privateKey.export({ format: 'pem', type: 'pkcs8' }), pub: publicKey.export({ format: 'der', type: 'spki' }).toString('base64') };
};
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const mockFetch = map => async url => {
    if (!(url in map)) return { ok: false, status: 404, body: null };
    const buf = Buffer.from(map[url]);
    return { ok: true, status: 200, headers: { get: () => String(buf.length) }, body: (async function* () { for (let i = 0; i < buf.length; i += 11) yield buf.subarray(i, i + 11); }()) };
};

test('Update-Signatur: Rundlauf und jede Abweichung wird abgelehnt', () => {
    const k = pair();
    const f = { app: 'd2-nexus', version: '0.11.0', file: 'D2-Nexus-0.11.0-Setup.exe', size: 77, sha256: sha('a') };
    const sig = JSON.stringify(S.sign(k.priv, f));
    assert.strictEqual(S.verify(sig, f, k.pub), true);
    for (const [key, val] of [['version', '0.10.9'], ['file', 'D2-Nexus-0.11.0-portable.exe'], ['size', 78], ['sha256', sha('b')], ['app', 'vrc-nexus']]) assert.throws(() => S.verify(sig, { ...f, [key]: val }, k.pub), /abgelehnt/);
    assert.throws(() => S.verify(sig, f, pair().pub), /Signatur ist ungültig/);
    assert.throws(() => S.verify(sig, f, S.PLACEHOLDER), /kein Prüfschlüssel/, 'Platzhalter → nie installieren');
    if (S.pinned()) assert.throws(() => S.verify(sig, f), /Signatur ist ungültig/, 'eingebauter Schlüssel lehnt Test-Signaturen ab');
});

test('Update-Download: nur mit gültiger Signatur, sonst gelöscht', async () => {
    const k = pair(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd2sig-'));
    const name = 'D2-Nexus-0.11.0-Setup.exe', body = crypto.randomBytes(3000), url = 'https://github.com/x/' + name;
    const sig = JSON.stringify(S.sign(k.priv, { app: 'd2-nexus', version: '0.11.0', file: name, size: body.length, sha256: sha(body) }));
    const asset = { name, url, size: body.length, sig: url + '.sig' };
    const file = await S.download({ asset, version: '0.11.0', dir, fetch: mockFetch({ [url]: body, [url + '.sig']: sig }), publicKey: k.pub });
    assert.ok(fs.readFileSync(file).equals(body)); fs.unlinkSync(file);
    const evil = Buffer.from(body); evil[0] ^= 0xff;
    await assert.rejects(S.download({ asset, version: '0.11.0', dir, fetch: mockFetch({ [url]: evil, [url + '.sig']: sig }), publicKey: k.pub }), /abgelehnt/);
    await assert.rejects(S.download({ asset: { ...asset, sig: '' }, version: '0.11.0', dir, fetch: mockFetch({ [url]: body }), publicKey: k.pub }), /keine Signatur/);
    assert.deepStrictEqual(fs.readdirSync(dir), []);
});

test('Updater: Releases ohne .sig werden nicht installiert', async () => {
    const store = new Store(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'd2u-')), 's.json'));
    const fetch = async () => ({ ok: true, status: 200, json: async () => [{ tag_name: 'v99.0.0', assets: [{ name: 'D2-Nexus-99.0.0-Setup.exe', browser_download_url: 'https://x/n.exe', size: 9 }] }] });
    const u = new Updater({ store, fetch, kind: 'setup', host: { installUpdate: async () => { throw new Error('darf nicht laufen'); } } });
    assert.ok(!(await u.check()).available);
    store.set('upd.last', { version: '99.0.0', asset: { name: 'D2-Nexus-99.0.0-Setup.exe', url: 'https://x/n.exe', size: 9 } });   // alter Stand ohne Signatur
    await assert.rejects(u.install(), /nicht signiert|neueste Version/);
});

test('Signier-Skript: Platzhalter-Prüfung und Schlüssel-Pflicht', () => {
    const run = (args, env) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'update-sign.js'), ...args], { env: { ...process.env, UPDATE_SIGNING_KEY: '', ...(env || {}) }, encoding: 'utf8' });
    const c = run(['--check']);
    assert.strictEqual(c.status, S.pinned() ? 0 : 1);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd2s-')), f = path.join(dir, 'a.exe'); fs.writeFileSync(f, 'x');
    assert.match(run([f]).stderr, /UPDATE_SIGNING_KEY fehlt/);
    assert.ok(!fs.existsSync(f + '.sig'));
    const k = pair(); fs.writeFileSync(path.join(dir, 'k.pem'), k.priv);
    assert.strictEqual(run(['--pub', path.join(dir, 'k.pem')]).stdout.trim(), k.pub);
});

test('Adressen nach draußen: nur https', () => {
    for (const u of ['https://www.bungie.net/7/de/User/Profile', 'https://ghostnode-labs.dev/']) assert.ok(safeExternal(u), u);
    for (const u of ['http://example.com', 'file:///C:/x.exe', 'javascript:alert(1)', 'https://u:p@x.com', '\\\\srv\\x', 'https://a b', '', null, 'ms-settings:']) assert.ok(!safeExternal(u), String(u));
});

test('Oberfläche: strenge CSP, keine Inline-Skripte, Navigation nur zur eigenen index.html', () => {
    const html = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf8');
    const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
    assert.match(csp, /script-src 'self'(;|$)/); assert.match(csp, /object-src 'none'/); assert.match(csp, /base-uri 'none'/);
    assert.ok(!/unsafe-eval/.test(csp));
    for (const m of html.matchAll(/<script\b([^>]*)>/gi)) assert.match(m[1], /\bsrc=/);
    assert.ok(!/\son[a-z]{3,}\s*=/i.test(html));
    const main = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
    assert.ok(!/startsWith\('file:\/\/'\)/.test(main), 'nicht mehr jede file://-Adresse erlauben');
    assert.match(main, /sameIndex\(url\)/);
    const idx = path.join(ROOT, 'renderer', 'index.html'), u = pathToFileURL(idx).href;
    assert.ok(sameFile(u, idx) && sameFile(u + '?titlebar=34#x', idx));
    for (const bad of [pathToFileURL(path.join(ROOT, 'renderer', 'other.html')).href, pathToFileURL(path.join(os.tmpdir(), 'index.html')).href, 'https://x/index.html', 'file://server/share/index.html', u.replace('index.html', '../renderer/../main.js')]) assert.ok(!sameFile(bad, idx), bad);
    assert.match(main, /ipcMain\.handle\('d2:open', \(e, url\) => \{ if \(e\.sender === \(win && win\.webContents\)/);
});

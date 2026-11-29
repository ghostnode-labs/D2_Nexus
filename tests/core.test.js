'use strict';
/* Tests nur mit Attrappen – nie gegen echte Bungie-Konten. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Bungie, BungieError } = require('../backend/bungie');
const { optimize, pareto } = require('../backend/optimizer');
const { Store } = require('../backend/store');
const { D2NexusApp, call, METHODS } = require('../backend/app');
const { D2, B } = require('../backend/d2');
const F = require('../renderer/filter');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'd2n-'));
const res = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const ok = r => ({ ErrorCode: 1, ErrorStatus: 'Success', Response: r });
const fakeCrypto = { encrypt: s => Buffer.from(s).toString('base64').split('').reverse().join(''), decrypt: s => Buffer.from(s.split('').reverse().join(''), 'base64').toString() };

function mockBungie(routes, extra = {}) {
    const calls = [];
    let tok = null;
    const b = new Bungie({
        config: () => ({ apiKey: 'a'.repeat(32), clientId: '123', clientSecret: extra.secret || '' }),
        tokens: { get: () => tok, set: t => { tok = t; } },
        fetch: async (url, opt = {}) => {
            calls.push({ url, opt });
            for (const [re, fn] of routes) if (re.test(url)) return fn(url, opt);
            return res({ ErrorCode: 1, Response: {} });
        },
        sleep: async () => {}, now: extra.now || Date.now
    });
    b.minGap = 0;
    return { b, calls, setTok: t => { tok = t; }, getTok: () => tok };
}

test('Bungie: API-Key-Header und Fehlercodes', async () => {
    const { b, calls } = mockBungie([[/Milestones/, () => res(ok({ x: 1 }))], [/Broken/, () => res({ ErrorCode: 7, Message: 'Kaputt' })], [/Maint/, () => res({ ErrorCode: 5, Message: 'm' })]]);
    assert.deepStrictEqual(await b.req('/Destiny2/Milestones/'), { x: 1 });
    assert.strictEqual(calls[0].opt.headers['X-API-Key'], 'a'.repeat(32));
    assert.ok(!calls[0].opt.headers.Authorization);
    await assert.rejects(b.req('/Broken/'), e => e instanceof BungieError && e.code === 7 && /Kaputt/.test(e.message));
    await assert.rejects(b.req('/Maint/'), /Wartung/);
});

test('Bungie: Drosselung wird einmal abgewartet und wiederholt', async () => {
    let n = 0;
    const { b } = mockBungie([[/Thr/, () => (++n === 1 ? res({ ErrorCode: 36, ThrottleSeconds: 2 }) : res(ok('ja')))]]);
    assert.strictEqual(await b.req('/Thr/'), 'ja');
    assert.strictEqual(n, 2);
});

test('Bungie: angemeldete Anfrage ohne Token → login-Fehler', async () => {
    const { b } = mockBungie([]);
    await assert.rejects(b.req('/User/GetMembershipsForCurrentUser/', { auth: true }), e => e.code === 'login');
});

test('Bungie: Code-Tausch (Confidential = Basic-Auth) und Refresh', async () => {
    let now = 1000000;
    const { b, calls, getTok } = mockBungie([
        [/OAuth\/Token/, (u, o) => res({ access_token: o.body.includes('refresh_token=') ? 'A2' : 'A1', expires_in: 3600, refresh_token: 'R', refresh_expires_in: 7776000, membership_id: '42' })],
        [/Me/, () => res(ok('ich'))]
    ], { secret: 's3cr3t', now: () => now });
    await b.exchangeCode('CODE');
    const tc = calls[0];
    assert.match(tc.opt.headers.Authorization, /^Basic /);
    assert.ok(!tc.opt.body.includes('client_id'), 'bei Confidential kein client_id im Body');
    assert.strictEqual(getTok().access, 'A1');
    assert.strictEqual(await b.req('/Me/', { auth: true }), 'ich');
    assert.strictEqual(calls[1].opt.headers.Authorization, 'Bearer A1');
    now += 3600 * 1000;   // abgelaufen → Refresh
    await b.req('/Me/', { auth: true });
    assert.strictEqual(getTok().access, 'A2');
    assert.ok(b.loggedIn());
});

test('Bungie: Public-Client schickt client_id statt Basic-Auth', async () => {
    const { b, calls } = mockBungie([[/OAuth\/Token/, () => res({ access_token: 'X', expires_in: 3600 })]]);
    await b.exchangeCode('C');
    assert.ok(!calls[0].opt.headers.Authorization);
    assert.match(calls[0].opt.body, /client_id=123/);
});

test('Bungie: 401 bei angemeldeter Anfrage meldet ab', async () => {
    const { b, setTok, getTok } = mockBungie([[/X/, () => res({ ErrorCode: 99 }, 401)]]);
    setTok({ access: 'A', accessExp: Date.now() + 3600000, refresh: '', refreshExp: 0 });
    await assert.rejects(b.req('/X/', { auth: true }), e => e.code === 'login');
    assert.strictEqual(getTok(), null);
});

test('Optimierer: Mindestwerte, höchstens ein Exotic, beste Summe zuerst', () => {
    const P = (id, v, exotic = false, hash = 1) => ({ id, v, exotic, hash });
    const slots = [
        [P('h1', [10, 10, 10, 10, 10, 10]), P('h2', [30, 2, 2, 20, 2, 2]), P('hx', [30, 30, 2, 2, 2, 2], true, 77)],
        [P('g1', [10, 10, 10, 10, 10, 10]), P('gx', [30, 30, 2, 2, 2, 2], true, 78)],
        [P('c1', [10, 10, 10, 10, 10, 10])],
        [P('l1', [10, 10, 10, 10, 10, 10]), P('l2', [5, 5, 5, 5, 5, 5])],
        [P('k1', [2, 2, 2, 2, 2, 2])]
    ];
    const r = optimize(slots, { min: [0, 0, 0, 0, 0, 0] });
    assert.ok(r.results.length > 0);
    for (const x of r.results) assert.ok(!(x.items.includes('hx') && x.items.includes('gx')), 'nie zwei Exotics');
    assert.ok(!r.results.some(x => x.items.includes('l2')), 'dominiertes Teil wurde aussortiert');
    const withMin = optimize(slots, { min: [0, 0, 0, 40, 0, 0] });
    for (const x of withMin.results) assert.ok(x.stats[3] >= 40);
    const forced = optimize(slots, { exotic: 78 });
    assert.ok(forced.results.every(x => x.items.includes('gx')));
    const none = optimize(slots, { exotic: -1 });
    assert.ok(none.results.every(x => !x.items.includes('gx') && !x.items.includes('hx')));
    assert.strictEqual(optimize(slots, { min: [999, 0, 0, 0, 0, 0] }).results.length, 0);
});

test('Optimierer: Pareto behält Exotics getrennt', () => {
    const l = pareto([{ id: 'a', v: [10, 10], exotic: false, sum: 20 }, { id: 'b', v: [5, 5], exotic: true, sum: 10 }, { id: 'c', v: [5, 5], exotic: false, sum: 10 }]);
    assert.deepStrictEqual(l.map(x => x.id).sort(), ['a', 'b']);
});

test('Filter: Syntax', () => {
    const items = [
        { id: '1', hash: 5, name: 'Gjallarhorn', type: 'Raketenwerfer', exotic: true, tier: 6, bucket: 953998645, power: 2010, locked: true, damage: 3, owner: 'c1', perks: [{ name: 'Wolfsrudel' }] },
        { id: '2', hash: 6, name: 'Fatebringer', type: 'Handfeuerwaffe', exotic: false, tier: 5, bucket: 1498876634, power: 1990, locked: false, damage: 2, owner: 'vault', perks: [] },
        { id: '3', hash: 6, name: 'Fatebringer', type: 'Handfeuerwaffe', exotic: false, tier: 5, bucket: 1498876634, power: 1980, locked: false, damage: 2, owner: 'vault', perks: [] },
        { id: '4', hash: 9, name: 'Helm', type: 'Helm', exotic: false, tier: 5, bucket: 3448274439, power: 2000, total: 68, classType: 1, owner: 'c1', perks: [] }
    ];
    const ctx = { tags: { 2: 'favorit' }, notes: { 3: 'gutes PvP-Roll' }, dupes: F.dupes(items) };
    const q = s => items.filter(F.compile(s, ctx)).map(i => i.id);
    assert.deepStrictEqual(q('is:exotic'), ['1']);
    assert.deepStrictEqual(q('ist:waffe -is:exotic'), ['2', '3']);
    assert.deepStrictEqual(q('power:>=2000'), ['1', '4']);
    assert.deepStrictEqual(q('is:dupe'), ['2', '3']);
    assert.deepStrictEqual(q('tag:favorit'), ['2']);
    assert.deepStrictEqual(q('notiz:pvp'), ['3']);
    assert.deepStrictEqual(q('perk:wolf'), ['1']);
    assert.deepStrictEqual(q('is:solar'), ['1']);
    assert.deepStrictEqual(q('is:tresor'), ['2', '3']);
    assert.deepStrictEqual(q('total:>65 is:jäger'), ['4']);
    assert.deepStrictEqual(q('"fate"'), ['2', '3']);
    assert.deepStrictEqual(q(''), ['1', '2', '3', '4']);
});

test('Store: Geheimnisse nur verschlüsselt auf der Platte', () => {
    const dir = tmp(); const f = path.join(dir, 's.json');
    const s = new Store(f, fakeCrypto);
    s.setSecret('tokens', { access: 'GEHEIM123' }); s.flush();
    const raw = fs.readFileSync(f, 'utf8');
    assert.ok(!raw.includes('GEHEIM123'));
    assert.strictEqual(new Store(f, fakeCrypto).secret('tokens').access, 'GEHEIM123');
    const plain = new Store(path.join(dir, 'p.json'));
    assert.throws(() => plain.setSecret('x', 'y'), /Sicherer Speicher/);
});

const { appWithMock } = require('./fixture');

test('App: Charaktere, Inventar und Währungen aus Manifest + Profil', async () => {
    const { app } = appWithMock();
    const c = await app.d2.characters();
    assert.strictEqual(c.account.bungieName, 'Loona#0042');
    assert.strictEqual(c.characters[0].id, 'c1');
    assert.strictEqual(c.characters[0].className, 'Jäger');
    assert.strictEqual(c.guardianRank, 7);
    assert.deepStrictEqual(c.currencies.map(x => [x.name, x.qty]), [['Glimmer', 250000]]);
    const inv = await app.d2.inventory();
    const g = inv.items.find(i => i.id === '1001');
    assert.ok(g.exotic && g.equipped && g.locked && g.power === 2010 && g.owner === 'c1');
    const f = inv.items.find(i => i.id === '1002');
    assert.strictEqual(f.owner, 'vault'); assert.strictEqual(f.bucket, B.kinetic);
});

test('App: Verschieben Tresor → Charakter und Ausrüsten (über Bungie-Aktionen)', async () => {
    const { app, posted } = appWithMock();
    await app.d2.move('1002', 'c2', { equip: true });
    assert.deepStrictEqual(posted.map(p => p.path), ['/Destiny2/Actions/Items/TransferItem/', '/Destiny2/Actions/Items/EquipItem/']);
    assert.deepStrictEqual(posted[0].body, { itemReferenceHash: 101, stackSize: 1, transferToVault: false, itemId: '1002', characterId: 'c2', membershipType: 3 });
});

test('App: ausgerüsteter Gegenstand wird vor dem Verschieben ersetzt', async () => {
    const { app, posted } = appWithMock();
    // 1003 ist ausgerüstet auf c1 und hat keinen Ersatz → klare Fehlermeldung
    await assert.rejects(app.d2.move('1003', 'vault'), /Kein Ersatz/);
    assert.strictEqual(posted.length, 0);
});

test('App: Charakter → Charakter läuft über den Tresor', async () => {
    const { app, posted } = appWithMock();
    // 1002 erst auf c2 legen, dann zu c1
    await app.d2.move('1002', 'c2');
    posted.length = 0;
    app.d2.profile.profileInventory.data.items = [];
    app.d2.profile.characterInventories.data.c2.items = [{ itemHash: 101, itemInstanceId: '1002', bucketHash: B.kinetic }];
    app.d2.profileAt = Date.now();
    await app.d2.move('1002', 'c1');
    assert.deepStrictEqual(posted.map(p => p.body.transferToVault), [true, false]);
    assert.deepStrictEqual(posted.map(p => p.body.characterId), ['c2', 'c1']);
});

test('App: Loadouts speichern, anlegen, löschen', async () => {
    const { app, posted } = appWithMock();
    const l = await app.loadoutFromEquipped('c1', 'Raid');
    assert.strictEqual(l.name, 'Raid'); assert.deepStrictEqual(l.items.map(i => i.id).sort(), ['1001', '1003']);
    const l2 = app.saveLoadout({ name: 'Mit Tresor', classType: 1, items: [{ id: '1002', name: 'Fatebringer' }, { id: '9999', name: 'Weg' }, { id: 'evil;', name: 'x' }] });
    assert.strictEqual(l2.items.length, 2, 'ungültige IDs fliegen raus');
    const r = await app.applyLoadout(l2.id, 'c1');
    assert.deepStrictEqual(r.missing, ['Weg']);
    assert.ok(posted.some(p => p.path.includes('EquipItems')));
    app.deleteLoadout(l2.id);
    assert.strictEqual(app.loadouts().length, 1);
});

test('App: Einstellungen prüfen Eingaben, Secret verschlüsselt', () => {
    const { app, dir } = appWithMock();
    assert.throws(() => app.saveSettings({ apiKey: 'zu-kurz' }), /API-Key/);
    assert.throws(() => app.saveSettings({ clientId: 'abc' }), /Zahl/);
    assert.throws(() => app.saveSettings({ redirect: 'http://unsicher' }), /https/);
    app.saveSettings({ clientSecret: 'SUPERGEHEIM' }); app.store.flush();
    assert.ok(!fs.readFileSync(path.join(dir, 'd.json'), 'utf8').includes('SUPERGEHEIM'));
    const s = app.settings();
    assert.ok(s.hasSecret); assert.ok(!JSON.stringify(s).includes('SUPERGEHEIM')); assert.ok(!JSON.stringify(s).includes('b'.repeat(32)));
});

test('App: Anmeldung prüft den state-Parameter', async () => {
    const { app } = appWithMock([[/OAuth\/Token/, () => res({ access_token: 'NEU', expires_in: 3600 })]]);
    const st = app.loginStart();
    assert.match(st.url, /client_id=99&response_type=code&state=[a-f0-9]{32}/);
    await assert.rejects(app.loginFinish(st.redirect + '?code=x&state=falsch'), /ungültiger Status/);
    const st2 = app.loginStart();
    const me = await app.loginFinish(st2.redirect + '?code=x&state=' + st2.state);
    assert.strictEqual(me.membershipId, '4611');
});

test('App: Woche, Xûr und öffentliche Daten', async () => {
    const { app } = appWithMock();
    const m = await app.d2.milestones();
    assert.strictEqual(m.milestones[0].name, 'Raid der Woche');
    assert.strictEqual(m.milestones[0].activities[0].name, 'Gläserne Kammer');
    const x = await app.xur();
    assert.ok(x.here); assert.strictEqual(x.vendor.sales[0].name, 'Gjallarhorn'); assert.strictEqual(x.vendor.sales[0].costs[0].qty, 29);
});

test('App: Wochen-Reset ist Dienstag 17:00 UTC', () => {
    const d = new D2({ bungie: {}, manifest: {}, store: {} });
    assert.strictEqual(d.nextReset(new Date('2026-11-27T12:00:00Z')), '2026-12-01T17:00:00.000Z');   // Freitag
    assert.strictEqual(d.nextReset(new Date('2026-12-01T16:59:00Z')), '2026-12-01T17:00:00.000Z');   // Dienstag kurz davor
    assert.strictEqual(d.nextReset(new Date('2026-12-01T17:00:00Z')), '2026-12-08T17:00:00.000Z');   // genau zum Reset
});

test('IPC: nur erlaubte Methoden, Fehler als Objekt', async () => {
    const { app } = appWithMock();
    assert.deepStrictEqual(await call(app, 'constructor'), { ok: false, error: 'Unbekannte Funktion.' });
    assert.deepStrictEqual(await call(app, '__proto__'), { ok: false, error: 'Unbekannte Funktion.' });
    const r = await call(app, 'setTag', ['abc', 'favorit']);
    assert.strictEqual(r.ok, false);
    assert.ok((await call(app, 'setTag', ['1001', 'favorit'])).ok);
    assert.strictEqual(app.tags().tags['1001'], 'favorit');
    assert.ok(Object.keys(METHODS).length > 40);
});

test('Manifest: Tabellen werden verkleinert und auf der Platte zwischengespeichert', async () => {
    const { app, dir } = appWithMock();
    const t = await app.manifest.table('DestinyInventoryItemLiteDefinition');
    assert.strictEqual(t[100].n, 'Gjallarhorn'); assert.strictEqual(t[100].ex, 1);
    assert.ok(fs.existsSync(path.join(dir, 'manifest', 'v1', 'de', 'DestinyInventoryItemLiteDefinition.json')));
    app.manifest.tables.clear();
    let fetched = 0; const orig = app.bungie.getJson.bind(app.bungie); app.bungie.getJson = async u => { fetched++; return orig(u); };
    await app.manifest.table('DestinyInventoryItemLiteDefinition');
    assert.strictEqual(fetched, 0, 'zweites Mal aus dem Cache');
});

/* ---------- 0.2.0 ---------- */
const { res: R, ok: OK } = require('./fixture');
const agg = (h, clears, fastest) => ({ activityHash: h, values: { activityCompletions: { basic: { value: clears } }, activityKills: { basic: { value: 10 } }, activityDeaths: { basic: { value: 1 } }, activitySecondsPlayed: { basic: { value: 3600 } }, fastestCompletionMsForActivity: { basic: { value: fastest } } } });

test('0.2: Raid-/Dungeon-Zähler fasst Schwierigkeiten und Charaktere zusammen', async () => {
    const { app } = appWithMock([[/AggregateActivityStats/, u => R(OK({ activities: u.includes('/c1/') ? [agg(77, 5, 2000000), agg(78, 2, 1500000), agg(79, 3, 0), agg(80, 50, 0)] : [agg(77, 1, 0)] }))]]);
    const r = await app.d2.completions();
    assert.strictEqual(r.raids.length, 1, 'Meister zählt zum selben Raid');
    assert.strictEqual(r.raids[0].clears, 8);
    assert.strictEqual(r.raids[0].fastest, 1500000);
    assert.strictEqual(r.totalDungeons, 3);
    assert.ok(!r.raids.concat(r.dungeons).some(x => x.name === 'Strike'), 'Strikes zählen nicht');
});

test('0.2: Zufalls-Loadout rüstet höchstens ein Exotic aus', async () => {
    const { app, posted } = appWithMock();
    const r = await app.d2.randomLoadout('c1', { rnd: () => 0 });
    assert.ok(r.items.length >= 2);
    assert.ok(r.items.filter(i => i.exotic).length <= 1);
    assert.ok(posted.some(p => p.path.includes('EquipItems')));
});

test('0.2: Wochen-Checkliste – Haken, eigene Punkte, Reset', () => {
    const { app } = appWithMock();
    let c = app.checklist();
    assert.ok(c.items.length >= 5); assert.deepStrictEqual(c.done, []);
    c = app.saveChecklist({ toggle: c.items[0].id });
    assert.deepStrictEqual(c.done, [c.items[0].id]);
    c = app.saveChecklist({ items: [...c.items, { id: '', text: '  Dungeon mit Clan  ' }, { id: '', text: '' }] });
    assert.strictEqual(c.items[c.items.length - 1].text, 'Dungeon mit Clan');
    // neue Woche: Haken weg
    const real = app.d2.nextReset; app.d2.nextReset = () => '2099-01-06T17:00:00.000Z';
    assert.deepStrictEqual(app.checklist().done, []);
    app.d2.nextReset = real;
});

test('0.2: CSV-Export entschärft Formeln und Trennzeichen', async () => {
    const { app } = appWithMock();
    app.setNote('1001', '=HYPERLINK("x");böse');
    const csv = await app.exportCsv();
    assert.ok(csv.startsWith('﻿Name;'));
    assert.ok(csv.includes('"\'=HYPERLINK(""x"");böse"'), 'Formel wird als Text markiert');
    assert.ok(csv.includes('Gjallarhorn;'));
});

test('0.2: Bild-Proxy nur für bungie.net-Bildpfade', async () => {
    const { app } = appWithMock([[/bungie\.net\/img\/a\.png/, () => ({ ok: true, status: 200, arrayBuffer: async () => new Uint8Array([137, 80, 78, 71]).buffer })]]);
    assert.match(await app.imageData('/img/a.png'), /^data:image\/png;base64,iVBORw==$/);
    await assert.rejects(app.imageData('https://evil.example/x.png'), /Ungültiger Bildpfad/);
    await assert.rejects(app.imageData('/../../etc/passwd'), /Ungültiger Bildpfad/);
});

/* ---------- 0.3.0: Auto-Update & System ---------- */
const { Updater, newer, kind } = require('../backend/updater');
const relList = (assets) => [
    { tag_name: 'v9.9.9', prerelease: true, assets: [{ name: 'D2-Nexus-9.9.9-Setup.exe', browser_download_url: 'https://x/s.exe', size: 5 }] },
    { tag_name: 'v99.0.0', assets },   // immer neuer als die eigene Version (sonst bricht der Test beim Versionssprung)
    { tag_name: 'v0.0.1', assets: [{ name: 'D2-Nexus-0.0.1-Setup.exe', browser_download_url: 'https://x/a.exe', size: 1 }] },
    { tag_name: 'egal', assets: [] }
];

test('0.3: Versionsvergleich', () => {
    assert.ok(newer('0.10.0', '0.9.9')); assert.ok(newer('1.0.0', '0.99.99')); assert.ok(!newer('0.2.0', '0.2.0')); assert.ok(!newer('0.1.9', '0.2.0'));
    assert.strictEqual(kind({}, 'win32'), 'setup'); assert.strictEqual(kind({ PORTABLE_EXECUTABLE_FILE: 'x' }, 'win32'), 'portable');
    assert.strictEqual(kind({ APPIMAGE: '/a' }, 'linux'), 'appimage'); assert.strictEqual(kind({}, 'darwin'), 'manual');
});

test('0.3: Updater findet passende Datei, ignoriert Vorabversionen und unfertige Releases', async () => {
    const { store } = appWithMock();
    const fetch = async () => ({ ok: true, status: 200, json: async () => relList([{ name: 'D2-Nexus-99.0.0-Setup.exe', browser_download_url: 'https://x/n.exe', size: 9, state: 'uploaded' }, { name: 'D2-Nexus-99.0.0-Setup.exe.sig', browser_download_url: 'https://x/n.exe.sig', size: 1, state: 'uploaded' }]) });
    const u = new Updater({ store, fetch, kind: 'setup', host: { installUpdate: async () => {} } });
    const st = await u.check();
    assert.strictEqual(st.version, '99.0.0'); assert.ok(st.available); assert.strictEqual(st.asset.url, 'https://x/n.exe'); assert.strictEqual(st.asset.sig, 'https://x/n.exe.sig'); assert.ok(st.canInstall);
    // portable: im Release fehlt die Datei → älteres Release ohne portable auch nicht → kein Update
    const p = new Updater({ store, fetch, kind: 'portable' });
    const sp = await p.check();
    assert.ok(!sp.available);
});

test('0.3: Installieren meldet Fortschritt und sperrt doppeltes Starten', async () => {
    const { store } = appWithMock();
    let release;
    const host = { installUpdate: (asset, k, prog) => { prog(5, 10); return new Promise(r => { release = r; }); } };
    const fetch = async () => ({ ok: true, status: 200, json: async () => relList([{ name: 'D2-Nexus-99.0.0-Setup.exe', browser_download_url: 'https://x/n.exe', size: 10 }, { name: 'D2-Nexus-99.0.0-Setup.exe.sig', browser_download_url: 'https://x/n.exe.sig', size: 1 }]) });
    const u = new Updater({ store, fetch, kind: 'setup', host });
    await u.check();
    const p = u.install();
    assert.strictEqual(u.status().prog.pct, 50);
    await assert.rejects(u.install(), /läuft schon/);
    release(); const r = await p; assert.match(r.msg, /99\.0\.0/);
});

test('0.3: Auto-Update-Einstellungen und GitHub-Fehler', async () => {
    const { store } = appWithMock();
    const u = new Updater({ store, fetch: async () => ({ ok: false, status: 403 }), kind: 'setup' });
    assert.deepStrictEqual([u.cfg().check, u.cfg().mode], [true, 'notify']);
    u.setCfg({ check: false, mode: 'auto' }); assert.deepStrictEqual([u.cfg().check, u.cfg().mode], [false, 'auto']);
    u.setCfg({ mode: 'quatsch' }); assert.strictEqual(u.cfg().mode, 'auto');
    await assert.rejects(u.check(), /begrenzt/);
    await assert.rejects(u.install(), /neueste Version/);
});

test('0.3: System-Einstellungen werden begrenzt und an den Hauptprozess gemeldet', () => {
    const { app } = appWithMock();
    let applied = null; app.host.applySystem = s => { applied = s; };
    const s = app.saveSystem({ autostart: true, hover: false, hoverDelay: 99999, refresh: -5, tray: 'ja' });
    assert.strictEqual(s.autostart, true); assert.strictEqual(s.hover, false); assert.strictEqual(s.hoverDelay, 1500); assert.strictEqual(s.refresh, 0); assert.strictEqual(s.tray, true);
    assert.deepStrictEqual(applied, s);
    assert.ok(app.settings().update && app.settings().system);
});

/* ---------- 0.4.0: eingebaute Bungie-App ---------- */
test('0.4: eingebaute App – Broker tauscht den Code, kein Secret in der App', async () => {
    const { app, store } = appWithMock([[/d2auth\.php/, (u, o) => { const b = JSON.parse(o.body); return R(b.grant_type === 'authorization_code' && b.code === 'C0DE' ? { access_token: 'AT', expires_in: 3600, refresh_token: 'RT', refresh_expires_in: 7776000, membership_id: '7' } : { error: 'falsch' }, b.code === 'C0DE' || b.refresh_token ? 200 : 400); }]]);
    app.builtin = { apiKey: 'c'.repeat(32), clientId: '4242', broker: 'https://ghostnode-labs.dev/d2auth.php', redirect: 'https://ghostnode-labs.dev/d2-callback' };
    store.set('ownApp', false);
    const c = app.config();
    assert.ok(c.builtin && c.broker && c.clientSecret === '');
    const st = app.loginStart();
    assert.match(st.url, /client_id=4242/);
    await app.loginFinish(st.redirect + '?code=C0DE&state=' + st.state);
    assert.strictEqual(store.secret('tokens').refresh, 'RT');
    const s = app.settings();
    assert.ok(s.hasBuiltin && !s.ownApp);
    assert.ok(!JSON.stringify(s).includes('c'.repeat(32)), 'eingebauter Key wird nicht ausgegeben');
    // Wechsel auf eigene App meldet ab
    app.saveSettings({ ownApp: true });
    assert.strictEqual(store.secret('tokens'), null);
    assert.ok(!app.config().builtin);
});

test('0.4: builtin.json wird geprüft', () => {
    const b = require('../backend/builtin');
    const dir = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'd2b-'));
    const f = require('path').join(dir, 'b.json');
    require('fs').writeFileSync(f, JSON.stringify({ apiKey: 'nope', clientId: '1' }));
    assert.strictEqual(b.load(f), null);
    require('fs').writeFileSync(f, JSON.stringify({ apiKey: 'a'.repeat(32), clientId: '12', broker: 'http://unsicher' }));
    assert.deepStrictEqual(b.load(f), { apiKey: 'a'.repeat(32), clientId: '12', broker: '', redirect: '' });
    assert.strictEqual(b.load(f + '.fehlt'), null);
});

/* ---------- 0.5.0: God-Rolls, Freunde & Chat ---------- */
const { GodRolls, parse: parseWl } = require('../backend/godroll');
const WL = 'title:Test\n// Kommentar\ndimwishlist:item=101&perks=11,12,13,14#notes:PvE-Gott\ndimwishlist:item=101&perks=21,22\ndimwishlist:item=-69420&perks=31,32\ndimwishlist:item=-5&perks=1\nunsinn\n';
const NAMES = { 11: { n: 'Rahmen' }, 12: { n: 'Magazin' }, 13: { n: 'Wolfsrudel' }, 14: { n: 'Rampage' }, 99: { n: 'Rampage' }, 21: { n: 'A' }, 22: { n: 'B' }, 31: { n: 'Fav1' }, 32: { n: 'Fav2' }, 50: { n: 'Lieblingsperk' }, 51: { n: 'Zweiter' } };

test('0.5: Wunschliste lesen', () => {
    const p = parseWl(WL);
    assert.strictEqual(p.count, 3);
    assert.strictEqual(p.map.get('101').length, 2);
    assert.strictEqual(p.map.get('101')[0].notes, 'PvE-Gott');
    assert.ok(!p.map.has('-5'), 'Müll-Rolls ignoriert');
});

test('0.5: God-Roll, verbesserter Perk über den Namen, guter Roll, Lieblings-Perks, Rüstung', async () => {
    const { store, dir } = appWithMock();
    let fetched = 0;
    const gr = new GodRolls({ store, dir, fetch: async () => { fetched++; return { ok: true, status: 200, text: async () => WL, headers: { get: () => 'etag1' } }; } });
    await gr.load();
    assert.strictEqual(fetched, 1);
    const W = 1498876634, H = 3448274439;
    const items = [
        { id: 'a', hash: 101, bucket: W, rolled: [11, 12, 13, 99] },        // 99 = „Rampage“ verbessert → God-Roll
        { id: 'b', hash: 101, bucket: W, rolled: [11, 12, 13, 7] },         // 3/4 → gut
        { id: 'c', hash: 555, bucket: W, rolled: [50, 51] },                // Lieblings-Perks
        { id: 'd', hash: 555, bucket: W, rolled: [7] },
        ...[60, 55, 50, 45, 40, 35, 30].map((t, k) => ({ id: 'h' + k, hash: 1, bucket: H, classType: 1, total: t }))
    ];
    gr.toggleFav('Lieblingsperk'); gr.toggleFav('Zweiter');
    gr.mark(items, NAMES);
    const by = id => items.find(i => i.id === id).roll;
    assert.strictEqual(by('a').kind, 'god'); assert.strictEqual(by('a').notes, 'PvE-Gott');
    assert.strictEqual(by('b').kind, 'good');
    assert.strictEqual(by('c').kind, 'good'); assert.match(by('c').why, /Lieblings/);
    assert.strictEqual(by('d'), undefined);
    assert.strictEqual(by('h0').kind, 'good'); assert.strictEqual(by('h1').kind, 'good'); assert.strictEqual(by('h2'), undefined);
    // zweites Laden am selben Tag: aus der Datei
    gr.map = null; await gr.load(); assert.strictEqual(fetched, 1);
    // abschaltbar
    gr.setCfg({ enabled: false }); gr.mark(items, NAMES); assert.strictEqual(by('a'), undefined);
    assert.throws(() => gr.setCfg({ custom: 'http://unsicher' }), /https/);
});

test('0.9.1: Plugs ohne Namen im Manifest bringen die God-Roll-Markierung nicht zum Absturz', async () => {
    const { store, dir } = appWithMock();
    const gr = new GodRolls({ store, dir, fetch: async () => ({ ok: true, status: 200, text: async () => WL, headers: { get: () => 'e' } }) });
    await gr.load();
    const names = Object.assign({}, NAMES, { 7: { n: '' }, 8: { i: '/x.png' }, 9: 42 });
    const items = [{ id: 'x', hash: 101, bucket: 1498876634, rolled: [7, 8, 9, 11] }];
    assert.doesNotThrow(() => gr.mark(items, names));
});

test('0.5: God-Roll-Liste offline: alter Stand bleibt', async () => {
    const { store, dir } = appWithMock();
    const ok = new GodRolls({ store, dir, fetch: async () => ({ ok: true, status: 200, text: async () => WL, headers: { get: () => '' } }) });
    await ok.load();
    const off = new GodRolls({ store, dir, fetch: async () => { throw new Error('offline'); } });
    const m = await off.load(true);
    assert.ok(m && m.get('101'));
    assert.match(off.status().error, /offline/);
});

test('0.5: Freunde + Clan zusammengeführt, online zuerst, „neu online“', async () => {
    const { app } = appWithMock([
        [/Social\/Friends/, () => R(OK({ friends: [{ bungieGlobalDisplayName: 'Kai', bungieGlobalDisplayNameCode: 7, onlineStatus: 0, bungieNetUser: { membershipId: '222' } }, { bungieGlobalDisplayName: 'Mo', bungieGlobalDisplayNameCode: 1, onlineStatus: 1, bungieNetUser: { membershipId: '444' } }] }))],
        [/GroupV2\/User/, () => R(OK({ results: [{ group: { groupId: '900', name: 'Ghosts', memberCount: 2, clanInfo: { clanCallsign: 'GN' } } }] }))],
        [/GroupV2\/900\/Members/, () => R(OK({ results: [{ isOnline: true, memberType: 2, destinyUserInfo: { bungieGlobalDisplayName: 'Kai', bungieGlobalDisplayNameCode: 7, membershipType: 3, membershipId: '5001' }, bungieNetUserInfo: { membershipId: '222' } }] }))]
    ]);
    const r = await app.social.people();
    assert.strictEqual(r.people[0].name, 'Kai'); assert.ok(r.people[0].online && r.people[0].clan && r.people[0].friend);
    assert.strictEqual(r.people.length, 2);
    assert.deepStrictEqual(r.cameOnline, []);
});

test('0.5: Chat über den GhostNode-Server mit Bungie-Token', async () => {
    const seen = [];
    const { app } = appWithMock([[/d2chat\.php/, (u, o) => { seen.push({ u, o }); const a = new URL(u).searchParams.get('a'); return R(a === 'chans' ? { chans: [{ chan: 'clan:900', name: 'Ghosts', kind: 'clan', unread: 2 }] } : a === 'send' ? { ok: true, id: 5 } : { msgs: [] }); }]]);
    const c = await app.social.chans();
    assert.strictEqual(c.chans[0].unread, 2);
    assert.strictEqual(seen[0].o.headers.Authorization, 'Bearer TOK');
    await app.social.send('222', 'Hallo');
    assert.deepStrictEqual(JSON.parse(seen[1].o.body), { to: '222', text: 'Hallo' });
    await app.social.send('clan:900', 'Hi Clan');
    assert.deepStrictEqual(JSON.parse(seen[2].o.body), { chan: 'clan:900', text: 'Hi Clan' });
    assert.throws(() => app.social.messages('../etc', 0), /Ungültiger Kanal/);
    assert.throws(() => app.social.send('clan:900', '   '), /Leere/);
    assert.throws(() => app.social.send('clan:900', 'x'.repeat(1001)), /1000/);
});

/* ---------- 0.6.0: Admin-Plugin & direkte Aktivität ---------- */
test('0.6: Admin-Aktionen gehen nur über die freigegebenen Wege an den Server', async () => {
    const seen = [];
    const { app } = appWithMock([[/d2chat\.php/, (u, o) => { seen.push({ u, o }); return R({ ok: true }); }]]);
    await app.social.admin('stats');
    assert.match(seen[0].u, /a=admin&op=stats/); assert.strictEqual(seen[0].o.method, 'GET');
    await app.social.admin('block', { id: '222', blocked: true, purge: true });
    assert.strictEqual(seen[1].o.method, 'POST'); assert.deepStrictEqual(JSON.parse(seen[1].o.body), { op: 'block', id: '222', blocked: true, purge: true });
    assert.throws(() => app.social.admin('drop_tables'), /Unbekannte Admin-Aktion/);
    await app.social.messages('news', 0);
    assert.match(seen[2].u, /chan=news/);
});

test('0.7: Plugin-IPC – alte Methoden weg, neue erreichbar', async () => {
    const { app } = appWithMock();
    assert.strictEqual((await call(app, 'setPlugin', ['admin', false])).ok, false);
    const l = (await call(app, 'plug', ['list'])).data;
    assert.deepStrictEqual(l.items, []);
    assert.ok(l.bundled.includes('ghostnode-admin'));
    assert.strictEqual((await call(app, 'gnStatus')).data.connected, false);
    assert.strictEqual((await call(app, 'plug', ['remove', { id: '../x' }])).ok, false);
});

test('0.7.1: News-Bilder (auch Mobil-Bild als Ersatz) und CSP erlaubt den Bild-Server von Bungie', async () => {
    const { app } = appWithMock([[/NewsArticles/, () => res(ok({ NewsArticles: [
        { Title: 'A', Link: '/7/de/News/Article/a', PubDate: '2026-11-27', ImagePath: 'https://images.contentstack.io/v3/assets/x/a.jpg', Description: 'x' },
        { Title: 'B', Link: 'https://www.bungie.net/b', PubDate: '2026-11-26', ImagePath: '', OptionalMobileImagePath: 'https://images.contentstack.io/v3/assets/x/b.jpg', Description: 'y' }] }))]]);
    const n = await app.d2.news(0);
    assert.deepStrictEqual(n.articles.map(a => a.image), ['https://images.contentstack.io/v3/assets/x/a.jpg', 'https://images.contentstack.io/v3/assets/x/b.jpg']);
    const csp = fs.readFileSync(path.join(__dirname, '../renderer/index.html'), 'utf8').match(/img-src ([^;]+)/)[1];
    assert.ok(csp.includes('https://images.contentstack.io') && csp.includes('https://www.bungie.net'));
    assert.ok(!/img-src[^;]*\*(?!\.)/.test(csp), 'kein Platzhalter für alle Server');
});

test('0.7.2: Abzeichen anderer Hüter (zuletzt gespielter Charakter), nur gültige IDs', async () => {
    const { app } = appWithMock([[/Profile\/4611686018400000001\/\?components=200$/, () => res(ok({ characters: { data: {
        a: { characterId: 'a', dateLastPlayed: '2026-11-01T00:00:00Z', emblemPath: '/old.jpg', emblemBackgroundPath: '/old_bg.jpg' },
        b: { characterId: 'b', dateLastPlayed: '2026-11-27T00:00:00Z', emblemPath: '/new.jpg', emblemBackgroundPath: '/new_bg.jpg' } } } }))]]);
    const r = await call(app, 'playerEmblem', [3, '4611686018400000001']);
    assert.deepStrictEqual(r.data, { emblem: '/new.jpg', emblemBg: '/new_bg.jpg' });
    assert.strictEqual((await call(app, 'playerEmblem', [3, '../x'])).ok, false);
    assert.strictEqual((await call(app, 'playerEmblem', [0, '1'])).ok, false);
});

test('0.8: Hüter-Profil – öffentliche Daten zusammengeführt, Ausrüstung nur Waffen/Rüstung, Bio, Clan, Statistik', async () => {
    const { app } = appWithMock(require('./profile-routes')(res, ok));
    const r = await call(app, 'playerProfile', [3, '4611686018400000077']);
    assert.ok(r.ok, r.error);
    const p = r.data;
    assert.strictEqual(p.name, 'Ikora'); assert.strictEqual(p.code, 42);
    assert.strictEqual(p.bungieId, '77'); assert.match(p.bio, /Forscht gern/); assert.strictEqual(p.status, 'Im Turm');
    assert.strictEqual(p.guardianRank, 8); assert.strictEqual(p.triumphs, 12345);
    assert.deepStrictEqual(p.clan, { id: '555', name: 'Die Vorhut', motto: 'Licht voraus', members: 42 });
    assert.deepStrictEqual(p.characters.map(c => c.id), ['w', 'h'], 'zuletzt gespielt zuerst');
    assert.strictEqual(p.emblem, '/e2.png'); assert.strictEqual(p.emblemBg, '/bg2.png');
    assert.deepStrictEqual(p.characters[0].equipment.map(i => i.slot), [1498876634, 953998645], 'Reihenfolge Kinetisch → Schwer, Abzeichen-Fach nicht');
    assert.strictEqual(p.minutesTotal, 7200);
    assert.strictEqual(p.stats.pve.kills, '120.000'); assert.strictEqual(p.stats.pvp.killsDeathsRatio, '1,42');
    assert.deepStrictEqual(p.privateParts, []);
    assert.strictEqual((await call(app, 'playerProfile', [3, 'x;y'])).ok, false);
});

test('0.8: Hüter-Profil – private Teile fehlen ohne Fehler', async () => {
    const { app } = appWithMock([[/Profile\/4611686018400000088\/\?components/, () => res(ok({ profile: { data: { userInfo: { bungieGlobalDisplayName: 'Zavala' } } }, characters: { data: {} } }))],
        [/GetMembershipsById|GroupV2\/User|\/Stats\//, () => res({ ErrorCode: 1665, ErrorStatus: 'DestinyPrivacyRestriction', Message: 'privat' }, 200)]]);
    const p = (await call(app, 'playerProfile', [3, '4611686018400000088'])).data;
    assert.strictEqual(p.name, 'Zavala'); assert.strictEqual(p.clan, null); assert.strictEqual(p.stats, null);
    assert.deepStrictEqual(p.privateParts, ['Ausrüstung', 'Statistik']);
});

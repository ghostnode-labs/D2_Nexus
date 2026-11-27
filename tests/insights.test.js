'use strict';
/* 0.10-Auswertungen – nur Attrappen, nie echte Bungie-Konten. */
const test = require('node:test');
const assert = require('node:assert');
const I = require('../backend/insights');
const { B } = require('../backend/d2');
const { METHODS, call } = require('../backend/app');
const { appWithMock, res, ok } = require('./fixture');

const inv = () => [
    { id: '1', hash: 10, name: 'Fatebringer', icon: '/f.png', bucket: B.kinetic, location: B.vault, owner: 'vault', tier: 5, tierName: 'Legendär', type: 'Handfeuerwaffe', damageName: 'Kinetisch', power: 2000, rolled: [501, 502], perks: [{ hash: 501, name: 'Explosive Ladung' }], stats: { 4284893193: 140, 1935470627: 2000 } },
    { id: '2', hash: 10, name: 'Fatebringer', icon: '/f.png', bucket: B.kinetic, location: B.vault, owner: 'vault', tier: 5, tierName: 'Legendär', type: 'Handfeuerwaffe', damageName: 'Kinetisch', power: 1980, rolled: [503], perks: [], stats: { 4284893193: 110 } },
    { id: '3', hash: 11, name: 'Gjallarhorn', bucket: B.power, location: B.power, owner: 'c1', equipped: true, exotic: true, tier: 6, type: 'Raketenwerfer', power: 2010, rolled: [] },
    { id: '4', hash: 12, name: 'Helm A', bucket: B.helmet, location: B.vault, owner: 'vault', classType: 1, tier: 5, power: 1995, total: 60 },
    { id: '5', hash: 13, name: 'Energie', bucket: B.energy, location: B.energy, owner: 'c1', tier: 5, power: 2005, rolled: [502] },
    { id: '6', hash: 14, name: 'Engramm', bucket: B.power, location: B.postmaster, owner: 'c1', tier: 5, power: 0 }
];
const chars = [{ id: 'c1', className: 'Jäger', classType: 1, light: 2001 }];

test('Exotic-Übersicht: je Klasse, Duplikate im Manifest nur einmal, Sammlung zählt', () => {
    const defs = {
        11: { n: 'Gjallarhorn', ex: 1, cs: 91, b: B.power, tt: 3, c: 3 },
        111: { n: 'Gjallarhorn', ex: 1, cs: 91, b: B.power, tt: 3, c: 3 },
        20: { n: 'Celestial', ex: 1, cs: 92, b: B.chest, tt: 2, c: 1 },
        21: { n: 'Ornament', ex: 1, cs: 93, b: 999, tt: 19, c: 1 },
        22: { n: 'Omnioculus', ex: 1, cs: 94, b: B.chest, tt: 2, c: 1 }
    };
    const r = I.exoticsOverview(defs, inv(), h => (h === 92 ? { state: 0 } : { state: 1 }));
    assert.strictEqual(r.weapons.total, 1);
    assert.strictEqual(r.weapons.owned, 1);
    const hunter = r.classes[1];
    assert.strictEqual(hunter.total, 2);
    assert.strictEqual(hunter.collected, 1);
    assert.strictEqual(hunter.slots[0].bucket, B.chest);
});

test('Sammlungs-Lücken: nach Quelle gruppiert, unsichtbare und erhaltene fehlen', () => {
    const cols = { 1: { n: 'A', it: 10, src: 'Quelle: Raid' }, 2: { n: 'B', it: 11, src: 'Quelle: Raid' }, 3: { n: 'C', it: 12, src: 'Quelle: Xûr' }, 4: { n: 'D', it: 10, src: 'x' }, 5: { n: 'E', it: 10, src: 'y' } };
    const defs = { 10: { tt: 3, tier: 5 }, 11: { tt: 3, tier: 6, ex: 1 }, 12: { tt: 2, tier: 5 } };
    const st = { 1: { state: 1 }, 2: { state: 1 }, 3: { state: 1 }, 4: { state: 0 }, 5: { state: 5 } };
    const r = I.collectionGaps(cols, defs, h => st[h]);
    assert.strictEqual(r.total, 4);
    assert.strictEqual(r.missing, 3);
    assert.strictEqual(r.groups[0].source, 'Raid');
    assert.strictEqual(r.groups[0].items[0].name, 'B', 'exotisch zuerst');
    assert.strictEqual(I.collectionGaps(cols, defs, h => st[h], { kind: 'armor' }).missing, 1);
    assert.strictEqual(I.collectionGaps(cols, defs, h => st[h], { kind: 'exotic' }).missing, 1);
    assert.strictEqual(I.collectionGaps(cols, defs, h => st[h], { q: 'xûr' }).missing, 1);
});

test('Fast geschafft: Fortschritt ≥ 60 %, Abholbereit getrennt', () => {
    const recs = { 1: { n: 'Fast', sc: 10 }, 2: { n: 'Weit weg' }, 3: { n: 'Abholen', sc: 20 }, 4: { n: 'Unsichtbar' }, 5: { n: 'Abgeholt' } };
    const objs = { 9: { n: 'Gegner besiegt' } };
    const m = new Map([
        ['1', { state: 4, objectives: [{ objectiveHash: 9, progress: 80, completionValue: 100 }] }],
        ['2', { state: 4, objectives: [{ objectiveHash: 9, progress: 10, completionValue: 100 }] }],
        ['3', { state: 0, objectives: [] }],
        ['4', { state: 20, objectives: [{ progress: 99, completionValue: 100 }] }],
        ['5', { state: 1 }]
    ]);
    const r = I.nearRecords(recs, objs, m);
    assert.deepStrictEqual(r.near.map(x => [x.name, x.pct]), [['Fast', 80]]);
    assert.strictEqual(r.near[0].objectives[0].name, 'Gegner besiegt');
    assert.deepStrictEqual(r.claim.map(x => x.name), ['Abholen']);
});

test('stateFns: Profil- und Charakter-Triumphe zusammengeführt', () => {
    const f = I.stateFns({ profileRecords: { data: { records: { 1: { state: 0 } } } }, characterRecords: { data: { c1: { records: { 2: { state: 4 } } } } }, profileCollectibles: { data: { collectibles: { 7: { state: 0 } } } } });
    assert.strictEqual(f.allRecords().size, 2);
    assert.strictEqual(f.col(7).state, 0);
    assert.strictEqual(f.rec(2).state, 4);
});

test('Waffen-Vergleich: Licht ausgeblendet, bester Wert markiert', () => {
    const r = I.compareItems(inv().slice(0, 2), { 4284893193: { n: 'Feuerrate' }, 1935470627: { n: 'Licht' } });
    assert.strictEqual(r.rows.length, 1);
    assert.deepStrictEqual(r.rows[0].values, [140, 110]);
    assert.strictEqual(r.rows[0].best, 140);
    assert.strictEqual(r.items[0].perks[0], 'Explosive Ladung');
});

test('Perk-Suche: findet eigene Waffen, aktive Perks zuerst', () => {
    const defs = { 501: { n: 'Explosive Ladung', pc: 'traits' }, 502: { n: 'Explosiver Kopf', pc: 'traits' }, 503: { n: 'Lauf', pc: 'barrels' } };
    const r = I.perkSearch(inv(), defs, 'ladung');
    assert.strictEqual(r.total, 1);
    assert.strictEqual(r.perks[0].items[0].active, true);
    assert.strictEqual(I.perkSearch(inv(), defs, 'explosiv').total, 2);
    assert.strictEqual(I.perkSearch(inv(), defs, 'e').total, 0, 'zu kurz');
});

test('Tresor-Statistik: Belegung, Verteilung, Duplikate', () => {
    const r = I.vaultStats(inv());
    assert.strictEqual(r.used, 3);
    assert.strictEqual(r.size, 700);
    assert.strictEqual(r.weapons, 2);
    assert.strictEqual(r.armor, 1);
    assert.deepStrictEqual(r.duplicates, [{ key: 'Fatebringer', n: 2 }]);
    assert.strictEqual(r.weaponTypes[0].key, 'Handfeuerwaffe');
});

test('Schlechte Rolls: nur mit Liste, ohne Markierung, geschützte und getaggte bleiben', () => {
    const items = inv(); items[0].roll = { kind: 'god' };
    const r = I.badRolls(items, h => h === 10 || h === 13, { tags: {}, protectedIds: new Set(['5']) });
    assert.deepStrictEqual(r.map(x => x.id), ['2']);
    assert.strictEqual(I.badRolls(items, () => true, { tags: { 2: 'behalten' }, protectedIds: new Set(['5']) }).length, 0);
});

test('Postmeister: Warnstufen', () => {
    const many = Array.from({ length: 16 }, (_, k) => ({ id: 'p' + k, owner: 'c1', location: B.postmaster, tier: 5, name: 'X' }));
    assert.strictEqual(I.postmasterSummary(inv(), chars)[0].count, 1);
    assert.strictEqual(I.postmasterSummary(many, chars)[0].level, 'warn');
    assert.strictEqual(I.postmasterSummary([...many, ...many.slice(0, 5)], chars)[0].level, 'full');
});

test('Aktivitäts-Auswertung: Modi, Quote, Woche', () => {
    const reset = '2026-12-01T17:00:00.000Z';
    const acts = [
        { date: '2026-11-28T10:00:00Z', mode: 4, name: 'Raid X', seconds: 3600, kills: 100, deaths: 2, completed: true },
        { date: '2026-11-25T10:00:00Z', mode: 5, name: 'Kontrolle', seconds: 600, kills: 10, deaths: 10, completed: false },
        { date: '2026-11-20T10:00:00Z', mode: 4, name: 'Raid X', seconds: 3000, kills: 50, deaths: 0, completed: true }
    ];
    const r = I.activitySummary(acts, reset);
    assert.strictEqual(r.total.count, 3);
    assert.strictEqual(r.total.rate, 67);
    assert.strictEqual(r.modes[0].mode, 'Raid');
    assert.strictEqual(r.top[0].name, 'Raid X');
    assert.strictEqual(r.thisWeek.count, 2);
    assert.strictEqual(r.lastWeek.count, 1);
    assert.strictEqual(r.weekdays.find(d => d.day === 'Sa').count, 1);
});

test('Waffen-Nutzung: Charaktere zusammengezählt', () => {
    const w = (id, k, p) => ({ referenceId: id, values: { uniqueWeaponKills: { basic: { value: k } }, uniqueWeaponPrecisionKills: { basic: { value: p } } } });
    const r = I.weaponUsage([{ weapons: [w(10, 100, 50), w(11, 5, 0)] }, { weapons: [w(10, 20, 10)] }], { 10: { n: 'Fatebringer', t: 'Handfeuerwaffe' }, 11: { n: 'Gjallarhorn', t: 'Raketenwerfer', ex: 1 } });
    assert.strictEqual(r.weapons[0].kills, 120);
    assert.strictEqual(r.weapons[0].precisionPct, 50);
    assert.strictEqual(r.total, 125);
    assert.strictEqual(r.types[0].type, 'Handfeuerwaffe');
});

test('Händler: neu für dich / schon im Besitz', () => {
    const v = { vendors: [{ sales: [{ hash: 10 }, { hash: 20 }, { hash: 30 }] }] };
    I.markVendorSales(v, { 10: { cs: 1 }, 20: { cs: 2 }, 30: {} }, h => ({ state: h === 2 ? 1 : 0 }), new Set([10]));
    assert.deepStrictEqual(v.vendors[0].sales.map(s => [s.owned, s.isNew]), [[true, false], [false, true], [false, false]]);
});

test('Ruf-Ränge aus der Händler-Antwort', () => {
    const raw = { vendors: { data: { 1: { progression: { progressionHash: 5, level: 7, progressToNextLevel: 300, nextLevelAt: 1000, currentResetCount: 2 } }, 2: {} } } };
    const r = I.reputations(raw, { 1: { n: 'Zavala' }, 2: { n: 'Ohne' } }, { 5: { n: 'Vorhut-Ruf', steps: 16 } });
    assert.deepStrictEqual(r.map(x => [x.vendor, x.level, x.steps, x.resets]), [['Zavala', 7, 16, 2]]);
});

test('Kopfgelder & Quests: Fortschritt, Ablauf, fertig zuerst', () => {
    const profile = {
        characterInventories: { data: { c1: { items: [
            { itemHash: 1, itemInstanceId: '11', bucketHash: I.PURSUITS, expirationDate: '2026-01-01T00:00:00Z' },
            { itemHash: 2, bucketHash: I.PURSUITS },
            { itemHash: 3, itemInstanceId: '33', bucketHash: B.kinetic }
        ] } } },
        itemComponents: { objectives: { data: { 11: { objectives: [{ objectiveHash: 9, progress: 5, completionValue: 10, complete: false }] } } } },
        characterUninstancedItemComponents: { c1: { objectives: { data: { 2: { objectives: [{ objectiveHash: 9, progress: 1, completionValue: 1, complete: true }] } } } } }
    };
    const r = I.pursuits(profile, { 1: { n: 'Kopfgeld', tt: 26 }, 2: { n: 'Quest', tt: 12 }, 3: { n: 'Waffe' } }, { 9: { n: 'Ziel' } }, chars, Date.parse('2026-06-01'));
    const c = r[0];
    assert.strictEqual(c.items.length, 2);
    assert.strictEqual(c.items[0].name, 'Quest');
    assert.strictEqual(c.items[0].done, true);
    assert.strictEqual(c.items[1].pct, 50);
    assert.strictEqual(c.items[1].expired, true);
    assert.deepStrictEqual([c.bounties, c.quests, c.ready], [1, 1, 1]);
});

test('Tags-Übersicht: verwaiste Einträge erkannt', () => {
    const r = I.taggedItems(inv(), { 1: 'favorit', 99: 'zerlegen' }, { 2: 'Notiz' });
    assert.strictEqual(r.items.length, 3);
    assert.deepStrictEqual(r.orphans, ['99']);
    assert.strictEqual(r.counts.favorit, 1);
});

test('Loadout-Code: hin und zurück, kaputte Codes abgelehnt, Abgleich per Hash', () => {
    const code = I.encodeLoadout({ name: 'PvP', classType: 1, notes: 'n', items: [{ id: '777', hash: 10, bucket: B.kinetic }, { id: '3', hash: 11, bucket: B.power }, { id: '8', hash: 99, bucket: 1 }] });
    assert.match(code, /^D2NL1:[\w-]+$/);
    const d = I.decodeLoadout(code);
    assert.strictEqual(d.name, 'PvP');
    assert.strictEqual(d.items.length, 3);
    const m = I.matchLoadout(d, inv());
    assert.deepStrictEqual(m.items.map(i => i.id), ['1', '3'], 'fremde ID → stärkstes Exemplar mit gleichem Hash');
    assert.deepStrictEqual(m.missing, [99]);
    assert.throws(() => I.decodeLoadout('hallo'), /kein D2-Nexus/);
    assert.throws(() => I.decodeLoadout('D2NL1:!!!'), /beschädigt/);
});

test('Loadout-Prüfung und -Nutzung', () => {
    const lo = [{ id: 'a', name: 'A', items: [{ id: '1', name: 'Fatebringer' }, { id: '404', name: 'Weg' }] }];
    assert.deepStrictEqual(I.loadoutUsage(lo), { 1: ['A'], 404: ['A'] });
    const c = I.loadoutCheck(lo, inv())[0];
    assert.deepStrictEqual(c.missing, ['Weg']);
    assert.strictEqual(c.inVault, 1);
});

test('Aktivitäten-CSV: Kopfzeile, Formel-Schutz', () => {
    const csv = I.activitiesCsv([{ date: '2026-11-28', name: '=Böse', mode: 4, seconds: 120, kills: 3, deaths: 1, kd: 3, completed: true, id: '9' }]);
    assert.ok(csv.startsWith('﻿Datum;'));
    assert.ok(csv.includes('"\'=Böse"'));
    assert.ok(csv.includes(';Raid;2;3;1;;3.00;ja;'));
});

test('Höchstes Licht je Fach: Durchschnitt nur, wenn alle Fächer belegt', () => {
    const r = I.maxPower(inv(), chars)[0];
    assert.strictEqual(r.complete, false);
    const full = I.GEAR_SLOTS.map((b, k) => ({ id: 'x' + k, bucket: b, power: 2000 + k, classType: 1, name: 'S' + k }));
    const f = I.maxPower(full, chars)[0];
    assert.strictEqual(f.complete, true);
    assert.strictEqual(f.base, 2003);
    assert.deepStrictEqual(f.lowest, [B.kinetic]);
});

test('App: neue Funktionen stehen in der Whitelist', () => {
    for (const k of ['exotics', 'collectionGaps', 'nearRecords', 'compare', 'perkSearch', 'vaultStats', 'badRolls', 'postmaster', 'maxPower', 'activitySummary', 'exportActivitiesCsv', 'weaponUsage', 'reputations', 'pursuits', 'taggedItems', 'cleanTags', 'loadoutCode', 'importLoadout', 'loadoutCheck'])
        assert.strictEqual(typeof METHODS[k], 'function', k);
});

test('App: Postmeister, Tresor, Licht, Tags aufräumen mit Attrappen-Konto', async () => {
    const { app, store } = appWithMock();
    const pm = await call(app, 'postmaster');
    assert.ok(pm.ok, pm.error);
    assert.deepStrictEqual(pm.data.characters.map(c => c.count), [0, 0]);
    const vs = await call(app, 'vaultStats');
    assert.strictEqual(vs.data.used, 1);
    const mp = await call(app, 'maxPower');
    assert.strictEqual(mp.data.characters[0].slots[0].power, 2000);
    store.set('tags', { 1002: 'favorit', 555: 'zerlegen' });
    const ti = await call(app, 'taggedItems');
    assert.deepStrictEqual(ti.data.orphans, ['555']);
    assert.deepStrictEqual((await call(app, 'cleanTags')).data, { removed: 1 });
    assert.deepStrictEqual(store.get('tags'), { 1002: 'favorit' });
});

test('App: Loadout teilen und importieren', async () => {
    const { app } = appWithMock();
    const l = app.saveLoadout({ name: 'Mein', classType: 1, items: [{ id: '1002', hash: 101, name: 'Fatebringer' }] });
    const c = await call(app, 'loadoutCode', [l.id]);
    assert.ok(c.ok);
    const imp = await call(app, 'importLoadout', [c.data.code]);
    assert.ok(imp.ok, imp.error);
    assert.strictEqual(imp.data.loadout.name, 'Mein');
    assert.notStrictEqual(imp.data.loadout.id, l.id);
    assert.strictEqual(app.loadouts().length, 2);
    const bad = await call(app, 'importLoadout', ['Quatsch']);
    assert.strictEqual(bad.ok, false);
});

test('App: Xûr-Angebote mit Besitz-Markierung, Waffen-Nutzung, Aktivitäten-Auswertung', async () => {
    const { app } = appWithMock([
        [/Stats\/UniqueWeapons/, () => res(ok({ weapons: [{ referenceId: 101, values: { uniqueWeaponKills: { basic: { value: 42 } }, uniqueWeaponPrecisionKills: { basic: { value: 21 } } } }] }))],
        [/Stats\/Activities/, u => res(ok({ activities: u.includes('/c1/') ? [{ period: '2026-11-27T10:00:00Z', activityDetails: { referenceId: 77, instanceId: '5', mode: 4 }, values: { kills: { basic: { value: 9 } }, deaths: { basic: { value: 1 } }, completed: { basic: { value: 1 } }, completionReason: { basic: { value: 0 } }, activityDurationSeconds: { basic: { value: 1800 } } } }] : [] }))]
    ]);
    const x = await app.xur();
    assert.strictEqual(x.vendor.sales[0].owned, true, 'Gjallarhorn liegt im Inventar');
    const w = await call(app, 'weaponUsage');
    assert.ok(w.ok, w.error);
    assert.strictEqual(w.data.weapons[0].name, 'Fatebringer');
    assert.strictEqual(w.data.weapons[0].kills, 84, 'zwei Charaktere');
    const s = await call(app, 'activitySummary', ['', { count: 50 }]);
    assert.ok(s.ok, s.error);
    assert.strictEqual(s.data.total.count, 1);
    assert.strictEqual(s.data.modes[0].mode, 'Raid');
    const csv = await call(app, 'exportActivitiesCsv', ['c1']);
    assert.ok(csv.data.includes('Gläserne Kammer'));
});

test('App: Triumphe, Sammlungs-Lücken, Ruf, Vergleich, Aufträge mit Attrappen-Konto', async () => {
    const recs = { profileRecords: { data: { records: { 5: { state: 4, objectives: [{ objectiveHash: 9, progress: 8, completionValue: 10 }] } } } }, profileCollectibles: { data: { collectibles: { 1: { state: 1 } } } } };
    const { app } = appWithMock([
        [/components=700,800,900/, () => res(ok(recs))],
        [/Character\/c1\/Vendors/, () => res(ok({ vendors: { data: { 2190858386: { enabled: true, progression: { progressionHash: 3, level: 2, progressToNextLevel: 10, nextLevelAt: 100, currentResetCount: 1 } } } }, sales: { data: {} } }))]
    ]);
    const n = await call(app, 'nearRecords', [{ min: 0.5 }]);
    assert.ok(n.ok, n.error);
    assert.deepStrictEqual(n.data.near.map(x => [x.name, x.pct, x.objectives[0].name]), [['Gegner-Jäger', 80, 'Gegner besiegt']]);
    const g = await call(app, 'collectionGaps', [{ kind: 'all' }]);
    assert.strictEqual(g.data.groups[0].source, 'Raid');
    assert.strictEqual(g.data.groups[0].items[0].item, 101);
    const r = await call(app, 'reputations', ['c1']);
    assert.deepStrictEqual(r.data.reputations.map(x => [x.vendor, x.name, x.level, x.steps, x.resets]), [['Xûr', 'Vorhut-Ruf', 2, 3, 1]]);
    const c = await call(app, 'compare', [[{ id: '1002' }, { hash: 100 }, { hash: 999999 }]]);
    assert.ok(c.ok, c.error);
    assert.deepStrictEqual(c.data.items.map(i => i.name), ['Fatebringer', 'Gjallarhorn']);
    const p = await call(app, 'pursuits');
    assert.ok(p.ok, p.error);
    assert.strictEqual(p.data.characters.length, 2);
    const ex = await call(app, 'exotics');
    assert.ok(ex.ok, ex.error);
    assert.strictEqual(ex.data.classes.length, 3);
});

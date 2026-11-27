'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { appWithMock, MANIFEST, res, ok } = require('./fixture');
const { call } = require('../backend/app');

// Perk-Gegenstände + Rahmen für Fatebringer (101) in die Test-Tabelle
Object.assign(MANIFEST.DestinyInventoryItemLiteDefinition, {
    500: { displayProperties: { name: 'Präzisionsrahmen', description: 'Ruhiger Rückstoß', icon: '/frame.png' }, itemTypeDisplayName: 'Eigenschaft', plug: { plugCategoryIdentifier: 'intrinsics' } },
    11: { displayProperties: { name: 'Pfeilspitzen-Bremse', icon: '/b.png' }, itemTypeDisplayName: 'Lauf', plug: { plugCategoryIdentifier: 'barrels' } },
    12: { displayProperties: { name: 'Gerillt', icon: '/b2.png' }, itemTypeDisplayName: 'Lauf', plug: { plugCategoryIdentifier: 'barrels' } },
    21: { displayProperties: { name: 'Explosiver Kopf', icon: '/p.png' }, itemTypeDisplayName: 'Merkmal', plug: { plugCategoryIdentifier: 'frames' } },
    22: { displayProperties: { name: 'Firmly Planted', icon: '/p2.png' }, itemTypeDisplayName: 'Merkmal', plug: { plugCategoryIdentifier: 'frames' } },
    700: { displayProperties: { name: 'Standard-Shader', icon: '/s.png' }, itemTypeDisplayName: 'Shader', plug: { plugCategoryIdentifier: 'shader' } },
});
const FULL101 = { flavorText: 'Für die Gläserne Kammer.', equippingBlock: { ammoType: 1 }, sockets: { socketEntries: [
    { singleInitialItemHash: 500 }, { singleInitialItemHash: 11, randomizedPlugSetHash: 9001 }, { singleInitialItemHash: 21, randomizedPlugSetHash: 9002 }, { singleInitialItemHash: 700, reusablePlugSetHash: 9003 }] } };
const routes = extra => [
    [/Manifest\/DestinyInventoryItemDefinition\/101\//, () => res(ok(FULL101))],
    [/Manifest\/DestinyPlugSetDefinition\/9001\//, () => res(ok({ reusablePlugItems: [{ plugItemHash: 11, currentlyCanRoll: true }, { plugItemHash: 12, currentlyCanRoll: true }] }))],
    [/Manifest\/DestinyPlugSetDefinition\/9002\//, () => res(ok({ reusablePlugItems: [{ plugItemHash: 21, currentlyCanRoll: true }, { plugItemHash: 22, currentlyCanRoll: true }, { plugItemHash: 22, currentlyCanRoll: false }] }))],
    [/Manifest\/DestinyPlugSetDefinition\/9003\//, () => res(ok({ reusablePlugItems: [{ plugItemHash: 700 }] }))],
    ...(extra || []),
];

test('0.9: Gegenstands-Popup – Perk-Spalten, Eigenschaft, Shader ausgeblendet, Munition, Fremd-Exemplar', async () => {
    const { app } = appWithMock(routes([[/Profile\/4611686018400000077\/Item\/6917529000000000001\/\?components=300,304,305/, () => res(ok({
        instance: { data: { primaryStat: { value: 2012 }, damageType: 3 } }, stats: { data: { stats: { 2996146975: { value: 61 } } } }, sockets: { data: { sockets: [{ plugHash: 500 }, { plugHash: 12 }, { plugHash: 22 }] } } }))]]));
    let r = await call(app, 'itemFull', [101]);
    assert.ok(r.ok, r.error);
    const d = r.data;
    assert.strictEqual(d.name, 'Fatebringer'); assert.strictEqual(d.ammo, 'Primär'); assert.strictEqual(d.flavor, 'Für die Gläserne Kammer.');
    assert.strictEqual(d.intrinsic.name, 'Präzisionsrahmen');
    assert.deepStrictEqual(d.columns.map(c => c.perks.map(p => p.name)), [['Pfeilspitzen-Bremse', 'Gerillt'], ['Explosiver Kopf', 'Firmly Planted']], 'Shader-Sockel fehlt, doppelte zusammengefasst');
    assert.ok(d.columns.every(c => c.random));
    // Exemplar eines anderen Hüters
    r = await call(app, 'itemFull', [101, { iid: '6917529000000000001', t: 3, mid: '4611686018400000077' }]);
    assert.strictEqual(r.data.power, 2012); assert.strictEqual(r.data.damageName, 'Solar'); assert.strictEqual(r.data.instFrom, 'other');
    assert.deepStrictEqual(r.data.columns.map(c => c.perks.filter(p => p.cur).map(p => p.name)), [['Gerillt'], ['Firmly Planted']]);
    assert.deepStrictEqual(r.data.stats.map(s => [s.name, s.value]), [['Waffen', 61]]);
    // ungültige Eingaben
    assert.strictEqual((await call(app, 'itemFull', ['abc'])).ok, false);
    assert.strictEqual((await call(app, 'itemFull', [99999])).ok, false);
});

test('0.9: Gegenstands-Popup – empfohlene Rolls markiert (Wunschliste)', async () => {
    const { app } = appWithMock(routes());
    app.godrolls.setCfg({ enabled: true });
    app.godrolls.map = new Map([['101', [{ perks: [11, 21], notes: 'PvE-Gott' }]]]);
    app.godrolls.load = async () => app.godrolls.map;
    const d = (await call(app, 'itemFull', [101])).data;
    assert.deepStrictEqual(d.recommended, [{ perks: ['Pfeilspitzen-Bremse', 'Explosiver Kopf'], notes: 'PvE-Gott' }]);
    assert.deepStrictEqual(d.columns.map(c => c.perks.filter(p => p.god).map(p => p.name)), [['Pfeilspitzen-Bremse'], ['Explosiver Kopf']]);
});

test('0.9: Waffen-Datenbank – Suche, Filter, nur Legendär/Exotisch', async () => {
    const { app } = appWithMock();
    let r = (await call(app, 'itemSearch', ['', {}])).data;
    assert.deepStrictEqual(r.items.map(i => i.name), ['Gjallarhorn', 'Anderer Kinetik', 'Fatebringer'], 'Exotisch zuerst, ohne Glimmer/Helm ohne Bild');
    r = (await call(app, 'itemSearch', ['fate', {}])).data; assert.deepStrictEqual(r.items.map(i => i.name), ['Fatebringer']);
    r = (await call(app, 'itemSearch', ['', { tier: 'exotic' }])).data; assert.deepStrictEqual(r.items.map(i => i.name), ['Gjallarhorn']);
    r = (await call(app, 'itemSearch', ['', { kind: 'armor' }])).data; assert.deepStrictEqual(r.items, []);
    r = (await call(app, 'itemSearch', ['handfeuer', {}])).data; assert.deepStrictEqual(r.items.map(i => i.name), ['Fatebringer'], 'Suche im Typ');
});

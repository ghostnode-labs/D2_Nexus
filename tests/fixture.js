'use strict';
/* Attrappen für Tests und Oberflächen-Probelauf – nie echte Bungie-Daten. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../backend/store');
const { D2NexusApp } = require('../backend/app');
const { B } = require('../backend/d2');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'd2n-'));
const res = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const ok = r => ({ ErrorCode: 1, ErrorStatus: 'Success', Response: r });
const fakeCrypto = { encrypt: s => Buffer.from(s).toString('base64').split('').reverse().join(''), decrypt: s => Buffer.from(s.split('').reverse().join(''), 'base64').toString() };
/* ---------- App mit Attrappen-Bungie ---------- */
const MANIFEST = {
    DestinyInventoryItemLiteDefinition: {
        100: { displayProperties: { name: 'Gjallarhorn', icon: '/g.png' }, itemTypeDisplayName: 'Raketenwerfer', inventory: { tierType: 6, tierTypeName: 'Exotisch', bucketTypeHash: B.power }, classType: 3, equippable: true },
        101: { displayProperties: { name: 'Fatebringer', icon: '/f.png' }, itemTypeDisplayName: 'Handfeuerwaffe', inventory: { tierType: 5, bucketTypeHash: B.kinetic }, classType: 3, equippable: true },
        102: { displayProperties: { name: 'Anderer Kinetik', icon: '/k.png' }, itemTypeDisplayName: 'Automatikgewehr', inventory: { tierType: 5, bucketTypeHash: B.kinetic }, classType: 3, equippable: true },
        200: { displayProperties: { name: 'Helm A' }, inventory: { tierType: 5, bucketTypeHash: B.helmet }, classType: 1 },
        900: { displayProperties: { name: 'Glimmer', icon: '/gl.png' }, inventory: { tierType: 1, bucketTypeHash: 0 } }
    },
    DestinyStatDefinition: { 2996146975: { displayProperties: { name: 'Waffen' } } },
    DestinyClassDefinition: { 1: { displayProperties: { name: 'Jäger' }, classType: 1 } },
    DestinyRaceDefinition: { 2: { displayProperties: { name: 'Mensch' } } },
    DestinyInventoryBucketDefinition: { [B.kinetic]: { displayProperties: { name: 'Kinetisch' } } },
    DestinyDamageTypeDefinition: {},
    DestinyMilestoneDefinition: { 55: { displayProperties: { name: 'Raid der Woche' }, milestoneType: 3 } },
    DestinyActivityDefinition: { 77: { displayProperties: { name: 'Gläserne Kammer' }, pgcrImage: '/vog.jpg', directActivityModeType: 4 }, 78: { displayProperties: { name: 'Gläserne Kammer: Meister' }, directActivityModeType: 4 }, 79: { displayProperties: { name: 'Grube der Ketzerei' }, directActivityModeType: 82 }, 80: { displayProperties: { name: 'Strike' }, directActivityModeType: 3 } },
    DestinyVendorDefinition: { 2190858386: { displayProperties: { name: 'Xûr', subtitle: 'Agent der Neun' } } },
    DestinyRecordDefinition: { 5: { displayProperties: { name: 'Gegner-Jäger' }, completionInfo: { ScoreValue: 10 } } },
    DestinyObjectiveDefinition: { 9: { progressDescription: 'Gegner besiegt', completionValue: 10 } },
    DestinyCollectibleDefinition: { 1: { displayProperties: { name: 'Fatebringer', icon: '/f.png' }, itemHash: 101, sourceString: 'Quelle: Raid' } },
    DestinyProgressionDefinition: { 3: { displayProperties: { name: 'Vorhut-Ruf' }, steps: [{}, {}, {}] } }
};
function appWithMock(extraRoutes = []) {
    const dir = tmp();
    const store = new Store(path.join(dir, 'd.json'), fakeCrypto);
    store.set('apiKey', 'b'.repeat(32)); store.set('clientId', '99');
    const posted = [];
    const profile = {
        profile: { data: { currentGuardianRank: 7, lifetimeHighestGuardianRank: 9 } },
        characters: { data: { c1: { characterId: 'c1', classType: 1, classHash: 1, raceHash: 2, light: 2010, dateLastPlayed: '2026-11-27T10:00:00Z', minutesPlayedTotal: '600' }, c2: { characterId: 'c2', classType: 1, classHash: 1, raceHash: 2, light: 2000, dateLastPlayed: '2026-11-20T10:00:00Z', minutesPlayedTotal: '60' } } },
        characterEquipment: { data: { c1: { items: [{ itemHash: 100, itemInstanceId: '1001', bucketHash: B.power, state: 1 }, { itemHash: 102, itemInstanceId: '1003', bucketHash: B.kinetic }] }, c2: { items: [] } } },
        characterInventories: { data: { c1: { items: [] }, c2: { items: [] } } },
        profileInventory: { data: { items: [{ itemHash: 101, itemInstanceId: '1002', bucketHash: B.vault }] } },
        profileCurrencies: { data: { items: [{ itemHash: 900, quantity: 250000 }] } },
        itemComponents: { instances: { data: { 1001: { primaryStat: { value: 2010 }, canEquip: true }, 1002: { primaryStat: { value: 1990 }, canEquip: true }, 1003: { primaryStat: { value: 2000 }, canEquip: true } } }, stats: { data: {} }, sockets: { data: {} } }
    };
    const routes = [
        ...extraRoutes,
        [/GetMembershipsForCurrentUser/, () => res(ok({ destinyMemberships: [{ membershipType: 3, membershipId: '4611', displayName: 'Loona', bungieGlobalDisplayName: 'Loona', bungieGlobalDisplayNameCode: 42 }], primaryMembershipId: '4611', bungieNetUser: { membershipId: '1', cachedBungieGlobalDisplayName: 'Loona', cachedBungieGlobalDisplayNameCode: 42 } }))],
        [/Destiny2\/Manifest\/$/, () => res(ok({ version: 'v1', jsonWorldComponentContentPaths: { de: Object.fromEntries(Object.keys(MANIFEST).map(k => [k, '/common/' + k + '.json'])) } }))],
        [/\/common\/(\w+)\.json/, u => res(MANIFEST[u.match(/\/common\/(\w+)\.json/)[1]])],
        [/\/Profile\/4611\/\?components/, () => res(ok(profile))],
        [/\/Actions\//, (u, o) => { posted.push({ path: u.replace(/^.*\/Platform/, ''), body: JSON.parse(o.body) }); return res(ok(u.includes('EquipItems') ? { equipResults: [{ itemInstanceId: '1002', equipStatus: 1 }] } : 0)); }],
        [/Destiny2\/Milestones/, () => res(ok({ 55: { activities: [{ activityHash: 77 }], endDate: '2026-12-01T17:00:00Z' } }))],
        [/Destiny2\/Vendors\//, () => res(ok({ vendors: { data: { 2190858386: { enabled: true, nextRefreshDate: '2026-12-01T17:00:00Z' } } }, sales: { data: { 2190858386: { saleItems: { 1: { itemHash: 100, quantity: 1, costs: [{ itemHash: 900, quantity: 29 }] } } } } } }))]
    ];
    const fetch = async (url, opt = {}) => { for (const [re, fn] of routes) if (re.test(url)) return fn(url, opt); return res(ok({})); };
    const app = new D2NexusApp({ dataDir: dir, store, fetch });
    app.bungie.minGap = 0; app.bungie.sleep = async () => {};
    store.setSecret('tokens', { access: 'TOK', accessExp: Date.now() + 3600000, refresh: 'R', refreshExp: Date.now() + 1e9 });
    return { app, posted, store, dir };
}

module.exports = { appWithMock, MANIFEST, res, ok, tmp, fakeCrypto };

'use strict';
/*
 * D2-Dienst: alles, was die App von der Bungie-API nutzt – aufbereitet für die Oberfläche (Namen/Icons aus dem Manifest).
 */
const { BungieError } = require('./bungie');

const B = {   // Inventar-Fächer (bucketTypeHash)
    kinetic: 1498876634, energy: 2465295065, power: 953998645,
    helmet: 3448274439, gauntlets: 3551918588, chest: 14239492, legs: 20886954, classItem: 1585787867,
    ghost: 4023194814, sparrow: 2025709351, ship: 284967655, subclass: 3284755031, emblem: 4274335291,
    vault: 138197802, consumables: 1469714392, modifications: 3313201758, postmaster: 215593132,
    finisher: 3683254069, emote: 1107761855, artifact: 1506418338
};
const WEAPON_BUCKETS = [B.kinetic, B.energy, B.power];
const ARMOR_BUCKETS = [B.helmet, B.gauntlets, B.chest, B.legs, B.classItem];
const GEAR_BUCKETS = [...WEAPON_BUCKETS, ...ARMOR_BUCKETS, B.ghost, B.sparrow, B.ship];
/** Rüstungswerte (Hashes bleiben, die Namen kommen aus dem Manifest) */
const ARMOR_STATS = [2996146975, 392767087, 1943323491, 1735777505, 144602215, 4244567218];
const CLASS = ['Titan', 'Jäger', 'Warlock'];
const PROFILE_COMPONENTS = [100, 102, 103, 104, 200, 201, 202, 204, 205, 206, 300, 301, 302, 304, 305, 309, 310, 1200].join(',');
const STATE = { locked: 1, tracked: 2, masterwork: 4, crafted: 8, highlightedObjective: 16 };

class D2 {
    constructor({ bungie, manifest, store }) {
        this.b = bungie; this.m = manifest; this.store = store;
        this.account = null;        // { membershipType, membershipId, displayName, bungieName, memberships[] }
        this.profile = null; this.profileAt = 0;
    }

    /* ---------- Konto ---------- */
    async me(force = false) {
        if (this.account && !force) return this.account;
        const r = await this.b.req('/User/GetMembershipsForCurrentUser/', { auth: true });
        const ms = (r.destinyMemberships || []).filter(m => !m.crossSaveOverride || m.crossSaveOverride === m.membershipType);
        if (!ms.length) throw new BungieError('Dieses Bungie-Konto hat kein Destiny-2-Profil.', 'noprofile');
        const wanted = this.store.get('membershipId');
        const pick = ms.find(m => m.membershipId === wanted) || ms.find(m => m.membershipId === r.primaryMembershipId) || ms[0];
        const u = r.bungieNetUser || {};
        this.account = {
            membershipType: pick.membershipType, membershipId: pick.membershipId,
            displayName: pick.bungieGlobalDisplayName || pick.displayName || u.displayName || '',
            bungieName: (u.cachedBungieGlobalDisplayName || pick.bungieGlobalDisplayName || '') + (u.cachedBungieGlobalDisplayNameCode || pick.bungieGlobalDisplayNameCode ? '#' + String(u.cachedBungieGlobalDisplayNameCode || pick.bungieGlobalDisplayNameCode).padStart(4, '0') : ''),
            avatar: u.profilePicturePath || '', bungieId: u.membershipId || '',
            memberships: ms.map(m => ({ membershipType: m.membershipType, membershipId: m.membershipId, name: m.displayName, icon: m.iconPath }))
        };
        return this.account;
    }
    async chooseMembership(id) { this.store.set('membershipId', String(id)); this.account = null; this.profile = null; return this.me(true); }
    resetSession() { this.account = null; this.profile = null; }

    /* ---------- Profil + Inventar ---------- */
    async rawProfile(force = false) {
        if (!force && this.profile && Date.now() - this.profileAt < 15000) return this.profile;
        const a = await this.me();
        this.profile = await this.b.req(`/Destiny2/${a.membershipType}/Profile/${a.membershipId}/?components=${PROFILE_COMPONENTS}`, { auth: true });
        this.profileAt = Date.now();
        return this.profile;
    }

    async characters(force = false) {
        const p = await this.rawProfile(force);
        const classes = await this.m.table('DestinyClassDefinition').catch(() => ({}));
        const races = await this.m.table('DestinyRaceDefinition').catch(() => ({}));
        const chars = p.characters && p.characters.data || {};
        const acts = p.characterActivities && p.characterActivities.data || {};
        const list = Object.values(chars).map(c => ({
            id: c.characterId, classType: c.classType,
            className: (classes[c.classHash] && classes[c.classHash].n) || CLASS[c.classType] || '?',
            race: races[c.raceHash] ? races[c.raceHash].n : '', light: c.light,
            emblem: c.emblemPath, emblemBg: c.emblemBackgroundPath, emblemColor: c.emblemColor,
            lastPlayed: c.dateLastPlayed, minutes: Number(c.minutesPlayedTotal) || 0,
            title: c.titleRecordHash || null, stats: c.stats || {},
            activity: acts[c.characterId] ? { hash: acts[c.characterId].currentActivityHash, mode: acts[c.characterId].currentActivityModeHash, since: acts[c.characterId].dateActivityStarted } : null
        })).sort((x, y) => String(y.lastPlayed).localeCompare(String(x.lastPlayed)));
        for (const c of list) {
            if (c.title) { const r = await this.m.get('DestinyRecordDefinition', c.title).catch(() => null); c.titleName = r && r.tt || ''; }
            if (c.activity && c.activity.hash) { const ad = await this.m.get('DestinyActivityDefinition', c.activity.hash).catch(() => null); c.activity.name = ad ? ad.n : ''; c.activity.image = ad ? ad.pi : ''; }
        }
        const prof = p.profile && p.profile.data || {};
        return {
            account: await this.me(), characters: list,
            guardianRank: prof.currentGuardianRank || 0, lifetimeGuardianRank: prof.lifetimeHighestGuardianRank || 0,
            seasonHash: prof.currentSeasonHash || 0, minutesTotal: list.reduce((s, c) => s + c.minutes, 0),
            currencies: await this.currencies(p)
        };
    }

    async currencies(p) {
        const items = await this.m.table('DestinyInventoryItemLiteDefinition');
        return ((p.profileCurrencies && p.profileCurrencies.data && p.profileCurrencies.data.items) || [])
            .map(i => ({ hash: i.itemHash, qty: i.quantity, name: items[i.itemHash] ? items[i.itemHash].n : '', icon: items[i.itemHash] ? items[i.itemHash].i : '' }));
    }

    /** komplettes Inventar als flache Liste (owner = characterId oder 'vault') */
    async inventory(force = false) {
        const p = await this.rawProfile(force);
        const items = await this.m.table('DestinyInventoryItemLiteDefinition');
        const stats = await this.m.table('DestinyStatDefinition');
        const buckets = await this.m.table('DestinyInventoryBucketDefinition');
        const dmg = await this.m.table('DestinyDamageTypeDefinition').catch(() => ({}));
        const ic = p.itemComponents || {};
        const inst = ic.instances && ic.instances.data || {};
        const st = ic.stats && ic.stats.data || {};
        const so = ic.sockets && ic.sockets.data || {};
        const rp = ic.reusablePlugs && ic.reusablePlugs.data || {};
        const out = [];
        const add = (it, owner, equipped) => {
            const d = items[it.itemHash]; if (!d) return;
            const id = it.itemInstanceId || '';
            const ins = id ? inst[id] || {} : {};
            const bucket = owner === 'vault' && it.bucketHash === B.vault ? d.b : it.bucketHash;
            const o = {
                id, hash: it.itemHash, name: d.n, icon: d.i, wm: d.wm, type: d.t, itemType: d.tt, sub: d.st, classType: d.c,
                tier: d.tier, tierName: d.tn, exotic: d.ex === 1, bucket, bucketName: buckets[bucket] ? buckets[bucket].n : '',
                location: it.bucketHash, owner, equipped: !!equipped, qty: it.quantity || 1, transferable: !d.nt && !(it.transferStatus & 2),
                power: ins.primaryStat ? ins.primaryStat.value : 0, damage: ins.damageType || d.dmg || 0,
                locked: !!(it.state & STATE.locked), tracked: !!(it.state & STATE.tracked), masterwork: !!(it.state & STATE.masterwork), crafted: !!(it.state & STATE.crafted),
                canEquip: ins.canEquip !== false, energy: ins.energy ? { cap: ins.energy.energyCapacity, used: ins.energy.energyUsed } : null,
                gearTier: ins.gearTier || it.gearTier || 0
            };
            if (o.damage && dmg[d.dmg]) o.damageName = dmg[d.dmg].n;
            if (id && st[id]) {
                o.stats = {};
                for (const [h, s] of Object.entries(st[id].stats || {})) o.stats[h] = s.value;
                if (ARMOR_BUCKETS.includes(bucket)) o.total = ARMOR_STATS.reduce((sum, h) => sum + (o.stats[h] || 0), 0);
            }
            if (id && so[id]) o.perks = (so[id].sockets || []).filter(s => s.plugHash && s.isVisible !== false).map(s => s.plugHash);
            // Waffen: alle gewürfelten Perk-Optionen (eingesetzte + wählbare) – für God-Roll-Erkennung
            if (id && WEAPON_BUCKETS.includes(bucket)) {
                const set = new Set((so[id] ? so[id].sockets || [] : []).map(s => s.plugHash).filter(Boolean));
                for (const list of Object.values(rp[id] && rp[id].plugs || {})) for (const pl of list || []) if (pl.plugItemHash) set.add(pl.plugItemHash);
                o.rolled = [...set];
            }
            out.push(o);
        };
        for (const [cid, inv] of Object.entries(p.characterInventories && p.characterInventories.data || {})) for (const it of inv.items) add(it, cid, false);
        for (const [cid, inv] of Object.entries(p.characterEquipment && p.characterEquipment.data || {})) for (const it of inv.items) add(it, cid, true);
        for (const it of (p.profileInventory && p.profileInventory.data && p.profileInventory.data.items) || []) add(it, 'vault', false);
        // Perk-Namen auflösen (nur Name/Icon)
        for (const o of out) if (o.perks) o.perks = o.perks.map(h => items[h] ? { hash: h, name: items[h].n, icon: items[h].i, cat: items[h].pc || '' } : null).filter(x => x && x.name);
        const statNames = {}; for (const h of ARMOR_STATS) statNames[h] = stats[h] ? { n: stats[h].n, i: stats[h].i } : { n: String(h), i: '' };
        return { items: out, statNames, armorStats: ARMOR_STATS, buckets: B, vaultCount: out.filter(i => i.location === B.vault).length };
    }

    async findItem(itemId) {
        const inv = await this.inventory();
        const it = inv.items.find(i => i.id === itemId);
        if (!it) throw new BungieError('Gegenstand nicht gefunden (Inventar neu laden).', 'notfound');
        return it;
    }

    /* ---------- Aktionen ---------- */
    async post(path, body) { const a = await this.me(); const r = await this.b.req(path, { method: 'POST', auth: true, body: { ...body, membershipType: a.membershipType } }); this.profileAt = 0; return r; }

    async transfer(it, toVault, characterId) {
        return this.post('/Destiny2/Actions/Items/TransferItem/', { itemReferenceHash: it.hash, stackSize: it.qty || 1, transferToVault: toVault, itemId: it.id || '0', characterId });
    }

    /** Gegenstand verschieben: target = characterId oder 'vault' (Charakter → Charakter läuft über den Tresor) */
    async move(itemId, target, { equip = false } = {}) {
        let it = await this.findItem(itemId);
        const chars = Object.keys((await this.rawProfile()).characters.data || {});
        if (target !== 'vault' && !chars.includes(target)) throw new BungieError('Unbekannter Charakter.', 'bad');
        if (it.location === B.postmaster) { await this.post('/Destiny2/Actions/Items/PullFromPostmaster/', { itemReferenceHash: it.hash, stackSize: it.qty, itemId: it.id || '0', characterId: it.owner }); it = await this.findItem(itemId); }
        if (it.owner === target) { if (equip && !it.equipped) await this.post('/Destiny2/Actions/Items/EquipItem/', { itemId, characterId: target }); return { ok: true }; }
        if (!it.transferable) throw new BungieError('Dieser Gegenstand kann nicht verschoben werden.', 'bad');
        if (it.equipped) await this.unequip(it);
        if (it.owner !== 'vault') await this.transfer(it, true, it.owner);
        if (target !== 'vault') await this.transfer(it, false, target);
        // direkt ausrüsten – nicht über equip(), das bei verzögertem Bungie-Stand erneut verschieben würde
        if (equip && target !== 'vault') await this.post('/Destiny2/Actions/Items/EquipItem/', { itemId, characterId: target });
        return { ok: true };
    }

    /** ausgerüsteten Gegenstand ablegen = anderen Gegenstand desselben Fachs ausrüsten (Exotics beachten) */
    async unequip(it) {
        const inv = await this.inventory(true);
        const alt = inv.items.filter(i => i.owner === it.owner && i.bucket === it.bucket && !i.equipped && i.id !== it.id && i.canEquip && (i.classType === 3 || i.classType === undefined || i.classType === it.classType || it.classType === 3))
            .sort((x, y) => (x.exotic - y.exotic) || (y.power - x.power))[0];
        if (!alt) throw new BungieError('Kein Ersatz zum Ausrüsten auf diesem Charakter – erst einen anderen Gegenstand dieses Fachs dorthin legen.', 'bad');
        await this.post('/Destiny2/Actions/Items/EquipItem/', { itemId: alt.id, characterId: it.owner });
    }

    async equip(itemId, characterId) {
        const it = await this.findItem(itemId);
        if (it.owner !== characterId) return this.move(itemId, characterId, { equip: true });
        return this.post('/Destiny2/Actions/Items/EquipItem/', { itemId, characterId });
    }

    async equipMany(itemIds, characterId) {
        for (const id of itemIds) { const it = await this.findItem(id); if (it.owner !== characterId) await this.move(id, characterId); }
        const r = await this.post('/Destiny2/Actions/Items/EquipItems/', { itemIds, characterId });
        return { results: (r && r.equipResults || []).map(x => ({ id: x.itemInstanceId, ok: x.equipStatus === 1, code: x.equipStatus })) };
    }

    async lock(itemId, state) { const it = await this.findItem(itemId); return this.post('/Destiny2/Actions/Items/SetLockState/', { state: !!state, itemId, characterId: it.owner === 'vault' ? await this.anyChar() : it.owner }); }
    async track(itemId, state) { const it = await this.findItem(itemId); return this.post('/Destiny2/Actions/Items/SetTrackedState/', { state: !!state, itemId, characterId: it.owner === 'vault' ? await this.anyChar() : it.owner }); }
    async anyChar() { const c = await this.characters(); return c.characters[0].id; }

    async pullPostmaster(characterId) {
        const inv = await this.inventory(true);
        const list = inv.items.filter(i => i.owner === characterId && i.location === B.postmaster);
        const res = [];
        for (const it of list) {
            try { await this.post('/Destiny2/Actions/Items/PullFromPostmaster/', { itemReferenceHash: it.hash, stackSize: it.qty, itemId: it.id || '0', characterId }); res.push({ name: it.name, ok: true }); }
            catch (e) { res.push({ name: it.name, ok: false, error: e.message }); }
        }
        return { results: res };
    }

    /** Sockel ändern (Shader, Ornament, Mods, Perks aus wiederverwendbaren Steckplätzen – nur kostenlose Plugs) */
    async plugOptions(itemId) {
        const p = await this.rawProfile();
        const items = await this.m.table('DestinyInventoryItemLiteDefinition');
        const so = p.itemComponents.sockets.data[itemId];
        const re = p.itemComponents.reusablePlugs && p.itemComponents.reusablePlugs.data && p.itemComponents.reusablePlugs.data[itemId];
        if (!so) return { sockets: [] };
        return {
            sockets: so.sockets.map((s, idx) => ({
                index: idx, current: s.plugHash || 0, currentName: items[s.plugHash] ? items[s.plugHash].n : '', currentIcon: items[s.plugHash] ? items[s.plugHash].i : '', enabled: s.isEnabled,
                options: ((re && re.plugs && re.plugs[idx]) || []).filter(o => o.canInsert && o.enabled !== false && items[o.plugItemHash]).map(o => ({ hash: o.plugItemHash, name: items[o.plugItemHash].n, icon: items[o.plugItemHash].i, desc: items[o.plugItemHash].d }))
            })).filter(s => s.currentName || s.options.length)
        };
    }
    async insertPlug(itemId, socketIndex, plugItemHash) {
        const it = await this.findItem(itemId);
        const characterId = it.owner === 'vault' ? await this.anyChar() : it.owner;
        return this.post('/Destiny2/Actions/Items/InsertSocketPlugFree/', { plug: { socketIndex: Number(socketIndex), socketArrayType: 0, plugItemHash: Number(plugItemHash) }, itemId, characterId });
    }

    /* ---------- Loadouts im Spiel (Bungie) ---------- */
    async gameLoadouts() {
        const p = await this.rawProfile(true);
        const names = await this.m.table('DestinyLoadoutNameDefinition').catch(() => ({}));
        const colors = await this.m.table('DestinyLoadoutColorDefinition').catch(() => ({}));
        const icons = await this.m.table('DestinyLoadoutIconDefinition').catch(() => ({}));
        const inv = await this.inventory();
        const byId = new Map(inv.items.map(i => [i.id, i]));
        const out = {};
        for (const [cid, l] of Object.entries(p.characterLoadouts && p.characterLoadouts.data || {})) {
            out[cid] = (l.loadouts || []).map((x, index) => ({
                index, name: names[x.nameHash] ? names[x.nameHash].n : '', color: colors[x.colorHash] ? colors[x.colorHash].i : '', icon: icons[x.iconHash] ? icons[x.iconHash].i : '',
                empty: !(x.items || []).some(i => i.itemInstanceId && i.itemInstanceId !== '0'),
                items: (x.items || []).filter(i => i.itemInstanceId && i.itemInstanceId !== '0').map(i => { const it = byId.get(i.itemInstanceId); return it ? { id: it.id, name: it.name, icon: it.icon } : { id: i.itemInstanceId, name: '?' }; })
            }));
        }
        return { loadouts: out, names: Object.entries(names).map(([h, n]) => ({ hash: Number(h), name: n.n })), colors: Object.entries(colors).map(([h, c]) => ({ hash: Number(h), icon: c.i })), icons: Object.entries(icons).map(([h, c]) => ({ hash: Number(h), icon: c.i })) };
    }
    gameLoadoutEquip(characterId, loadoutIndex) { return this.post('/Destiny2/Actions/Loadouts/EquipLoadout/', { loadoutIndex: Number(loadoutIndex), characterId }); }
    gameLoadoutSnapshot(characterId, loadoutIndex, ids = {}) { return this.post('/Destiny2/Actions/Loadouts/SnapshotLoadout/', { loadoutIndex: Number(loadoutIndex), characterId, colorHash: Number(ids.colorHash) || 0, iconHash: Number(ids.iconHash) || 0, nameHash: Number(ids.nameHash) || 0 }); }
    gameLoadoutClear(characterId, loadoutIndex) { return this.post('/Destiny2/Actions/Loadouts/ClearLoadout/', { loadoutIndex: Number(loadoutIndex), characterId }); }
    gameLoadoutRename(characterId, loadoutIndex, ids) { return this.post('/Destiny2/Actions/Loadouts/UpdateLoadoutIdentifiers/', { loadoutIndex: Number(loadoutIndex), characterId, colorHash: Number(ids.colorHash) || 0, iconHash: Number(ids.iconHash) || 0, nameHash: Number(ids.nameHash) || 0 }); }

    /* ---------- Händler ---------- */
    async vendors(characterId) { return this.mapVendors(await this.vendorsRaw(characterId)); }
    /** rohe Händler-Antwort eines Charakters (für Angebote und Ruf-Ränge) */
    async vendorsRaw(characterId) {
        const a = await this.me();
        const cid = characterId || await this.anyChar();
        return this.b.req(`/Destiny2/${a.membershipType}/Profile/${a.membershipId}/Character/${cid}/Vendors/?components=400,401,402`, { auth: true });
    }
    /** öffentliche Händler (ohne Anmeldung, z. B. Xûr) */
    async publicVendors() { return this.mapVendors(await this.b.req('/Destiny2/Vendors/?components=400,402')); }
    async mapVendors(r) {
        const vdefs = await this.m.table('DestinyVendorDefinition');
        const items = await this.m.table('DestinyInventoryItemLiteDefinition');
        const vs = r.vendors && r.vendors.data || {};
        const sales = r.sales && r.sales.data || {};
        const list = [];
        for (const [vh, v] of Object.entries(vs)) {
            const d = vdefs[vh]; if (!d || !d.n || v.enabled === false) continue;
            const s = Object.values(sales[vh] && sales[vh].saleItems || {}).map(x => {
                const it = items[x.itemHash]; if (!it || !it.n) return null;
                return { hash: x.itemHash, name: it.n, icon: it.i, type: it.t, tier: it.tier, exotic: it.ex === 1, qty: x.quantity,
                    costs: (x.costs || []).map(c => ({ hash: c.itemHash, qty: c.quantity, name: items[c.itemHash] ? items[c.itemHash].n : '', icon: items[c.itemHash] ? items[c.itemHash].i : '' })),
                    status: x.saleStatus || 0 };
            }).filter(Boolean);
            list.push({ hash: Number(vh), name: d.n, subtitle: d.sub, icon: d.i, large: d.lg, refresh: v.nextRefreshDate, canPurchase: v.canPurchase, sales: s });
        }
        return { vendors: list.sort((x, y) => y.sales.length - x.sales.length) };
    }

    /* ---------- Meilensteine / Wochen-Reset ---------- */
    async milestones() {
        const pub = await this.b.req('/Destiny2/Milestones/');
        const mdefs = await this.m.table('DestinyMilestoneDefinition');
        const adefs = await this.m.table('DestinyActivityDefinition');
        const list = [];
        for (const [h, m] of Object.entries(pub || {})) {
            const d = mdefs[h]; if (!d || !d.n) continue;
            list.push({ hash: Number(h), name: d.n, desc: d.d, icon: d.i, image: d.img, end: m.endDate || null,
                activities: (m.activities || []).map(a => adefs[a.activityHash] ? { name: adefs[a.activityHash].n, image: adefs[a.activityHash].pi, light: adefs[a.activityHash].ll } : null).filter(Boolean) });
        }
        let mine = null;
        if (this.b.loggedIn()) {
            const p = await this.rawProfile();
            mine = {};
            for (const [cid, cp] of Object.entries(p.characterProgressions && p.characterProgressions.data || {})) {
                mine[cid] = Object.entries(cp.milestones || {}).map(([h, m]) => mdefs[h] ? {
                    hash: Number(h), name: mdefs[h].n, icon: mdefs[h].i,
                    done: (m.availableQuests || []).every(q => q.status && q.status.completed) && (m.activities || []).every(a => (a.challenges || []).every(c => c.objective && c.objective.complete)),
                    rewards: (m.rewards || []).flatMap(r => r.entries || []).map(e => ({ earned: e.earned, redeemed: e.redeemed }))
                } : null).filter(Boolean);
            }
        }
        return { milestones: list, mine, resetAt: this.nextReset() };
    }
    /** wöchentlicher Reset: Dienstag 17:00 UTC */
    nextReset(now = new Date()) {
        const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 17, 0, 0));
        let add = (2 - d.getUTCDay() + 7) % 7; if (add === 0 && now >= d) add = 7;
        d.setUTCDate(d.getUTCDate() + add); return d.toISOString();
    }

    /* ---------- Triumphe, Titel, Sammlungen ---------- */
    async records() {
        const p = await this.rawProfile(true);
        const a = await this.me();
        const r = await this.b.req(`/Destiny2/${a.membershipType}/Profile/${a.membershipId}/?components=700,800,900,1100`, { auth: true });
        const nodes = await this.m.table('DestinyPresentationNodeDefinition');
        const recs = await this.m.table('DestinyRecordDefinition');
        const pr = r.profileRecords && r.profileRecords.data || {};
        const cr = r.characterRecords && r.characterRecords.data || {};
        const recState = h => { if (pr.records && pr.records[h]) return pr.records[h]; for (const c of Object.values(cr)) if (c.records && c.records[h]) return c.records[h]; return null; };
        const seals = [];
        const sealRoot = nodes[pr.recordSealsRootNodeHash];
        for (const nh of sealRoot ? sealRoot.ch.n : []) {
            const n = nodes[nh]; if (!n) continue;
            const crh = n.cr; const rd = crh ? recs[crh] : null; const st = crh ? recState(crh) : null;
            const children = n.ch.r.map(h => recState(h)).filter(Boolean);
            const done = children.filter(s => !(s.state & 4)).length;
            seals.push({ hash: nh, name: n.n, icon: n.i, title: rd && rd.tt || n.n, total: n.ch.r.length, done, complete: !!(st && !(st.state & 4)), gilded: !!(st && st.completedCount > 0) });
        }
        const tracked = [pr.trackedRecordHash].filter(Boolean).map(h => ({ hash: h, name: recs[h] ? recs[h].n : '' }));
        return { score: pr.activeScore || pr.score || 0, legacyScore: pr.legacyScore || 0, lifetimeScore: pr.lifetimeScore || 0, seals, tracked, rootNode: pr.recordCategoriesRootNodeHash, collectionRoot: r.profileCollectibles && r.profileCollectibles.data && r.profileCollectibles.data.collectionCategoriesRootNodeHash };
    }

    /** Triumph-, Sammlungs- und Knoten-Status (Komponenten 700/800/900), eine Minute gemerkt */
    async recordsRaw(force = false) {
        const a = await this.me();
        if (force || !this.recCache || Date.now() - this.recCache.at > 60000) {
            const r = await this.b.req(`/Destiny2/${a.membershipType}/Profile/${a.membershipId}/?components=700,800,900`, { auth: true });
            this.recCache = { at: Date.now(), r };
        }
        return this.recCache.r;
    }
    /** Knoten (Triumph-/Sammlungs-Kategorie) mit Kindern und Fortschritt */
    async node(hash) {
        const r = await this.recordsRaw();
        const nodes = await this.m.table('DestinyPresentationNodeDefinition');
        const n = nodes[hash]; if (!n) throw new BungieError('Kategorie nicht gefunden.', 'notfound');
        const recs = n.ch.r.length ? await this.m.table('DestinyRecordDefinition') : {};
        const cols = n.ch.c.length ? await this.m.table('DestinyCollectibleDefinition') : {};
        const objs = n.ch.r.length ? await this.m.table('DestinyObjectiveDefinition') : {};
        const items = n.ch.c.length ? await this.m.table('DestinyInventoryItemLiteDefinition') : {};
        const pr = r.profileRecords && r.profileRecords.data || {};
        const cr = r.characterRecords && r.characterRecords.data || {};
        const pc = r.profileCollectibles && r.profileCollectibles.data || {};
        const cc = r.characterCollectibles && r.characterCollectibles.data || {};
        const pn = r.profilePresentationNodes && r.profilePresentationNodes.data || {};
        const recState = h => (pr.records && pr.records[h]) || Object.values(cr).map(c => c.records && c.records[h]).find(Boolean) || null;
        const colState = h => (pc.collectibles && pc.collectibles[h]) || Object.values(cc).map(c => c.collectibles && c.collectibles[h]).find(Boolean) || null;
        return {
            hash, name: n.n, icon: n.i,
            nodes: n.ch.n.map(h => nodes[h] ? { hash: h, name: nodes[h].n, icon: nodes[h].i, progress: pn.nodes && pn.nodes[h] ? { done: pn.nodes[h].progressValue, total: pn.nodes[h].completionValue } : null } : null).filter(x => x && x.name),
            records: n.ch.r.map(h => { const d = recs[h]; if (!d || !d.n) return null; const s = recState(h) || {}; const ob = (s.objectives || s.intervalObjectives || []).map(o => ({ name: objs[o.objectiveHash] ? objs[o.objectiveHash].n : '', progress: o.progress, total: o.completionValue, done: o.complete }));
                return { hash: h, name: d.n, desc: d.d, icon: d.i, score: d.sc || 0, done: s.state !== undefined && !(s.state & 4), redeemed: !!(s.state & 1), objectives: ob }; }).filter(Boolean),
            collectibles: n.ch.c.map(h => { const d = cols[h]; if (!d || !d.n) return null; const s = colState(h); return { hash: h, name: d.n, icon: d.i, source: d.src, item: d.it, tier: items[d.it] ? items[d.it].tier : 0, owned: s ? !(s.state & 1) : false }; }).filter(Boolean)
        };
    }

    /* ---------- Clan, Freunde, Suche ---------- */
    async clan() {
        const a = await this.me();
        const r = await this.b.req(`/GroupV2/User/${a.membershipType}/${a.membershipId}/0/1/`);
        const g = r.results && r.results[0] && r.results[0].group;
        if (!g) return { clan: null, members: [] };
        const m = await this.b.req(`/GroupV2/${g.groupId}/Members/?currentpage=1`);
        const members = (m.results || []).map(x => ({
            name: x.destinyUserInfo.bungieGlobalDisplayName || x.destinyUserInfo.displayName, code: x.destinyUserInfo.bungieGlobalDisplayNameCode,
            membershipType: x.destinyUserInfo.membershipType, membershipId: x.destinyUserInfo.membershipId, bungieId: x.bungieNetUserInfo ? String(x.bungieNetUserInfo.membershipId || '') : '', online: !!x.isOnline, rank: x.memberType,
            joined: x.joinDate, lastOnline: x.lastOnlineStatusChange ? new Date(Number(x.lastOnlineStatusChange) * 1000).toISOString() : null, icon: x.destinyUserInfo.iconPath
        })).sort((x, y) => (y.online - x.online) || String(y.lastOnline).localeCompare(String(x.lastOnline)));
        return { clan: { id: g.groupId, name: g.name, motto: g.motto, about: g.about, members: g.memberCount, banner: g.clanInfo && g.clanInfo.clanCallsign ? '[' + g.clanInfo.clanCallsign + ']' : '', created: g.creationDate }, members };
    }
    /** was macht ein anderer Spieler gerade (öffentliches Profil) */
    async playerActivity(membershipType, membershipId) {
        const r = await this.b.req(`/Destiny2/${Number(membershipType)}/Profile/${encodeURIComponent(membershipId)}/?components=100,200,204`);
        const acts = r.characterActivities && r.characterActivities.data || {};
        let cur = null;
        for (const [cid, a] of Object.entries(acts)) if (a.currentActivityHash && (!cur || a.dateActivityStarted > cur.since)) cur = { cid, hash: a.currentActivityHash, since: a.dateActivityStarted };
        if (cur) { const d = await this.m.get('DestinyActivityDefinition', cur.hash).catch(() => null); cur.name = d ? d.n : ''; }
        const chars = Object.values(r.characters && r.characters.data || {}).map(c => ({ id: c.characterId, classType: c.classType, light: c.light, emblem: c.emblemPath, emblemBg: c.emblemBackgroundPath, lastPlayed: c.dateLastPlayed }))
            .sort((x, y) => String(y.lastPlayed).localeCompare(String(x.lastPlayed)));
        return { name: r.profile && r.profile.data && r.profile.data.userInfo ? r.profile.data.userInfo.bungieGlobalDisplayName : '', characters: chars, activity: cur,
            emblem: chars[0] ? chars[0].emblem || '' : '', emblemBg: chars[0] ? chars[0].emblemBg || '' : '' };
    }
    /**
     * Profil eines anderen Hüters (wie die Profil-Ansicht in VRC Nexus): nur öffentliche Daten der Bungie-API.
     * Teile, die der Spieler privat gestellt hat oder die fehlschlagen, bleiben einfach leer.
     */
    async playerProfile(membershipType, membershipId) {
        const t = Number(membershipType), id = String(membershipId);
        const safe = p => p.catch(() => null);
        const [r, mem, grp, st] = await Promise.all([
            this.b.req(`/Destiny2/${t}/Profile/${encodeURIComponent(id)}/?components=100,200,204,205,900`),
            safe(this.b.req(`/User/GetMembershipsById/${encodeURIComponent(id)}/${t}/`)),
            safe(this.b.req(`/GroupV2/User/${t}/${encodeURIComponent(id)}/0/1/`)),
            safe(this.b.req(`/Destiny2/${t}/Account/${encodeURIComponent(id)}/Stats/?groups=1`)),
        ]);
        const classes = await this.m.table('DestinyClassDefinition').catch(() => ({}));
        const races = await this.m.table('DestinyRaceDefinition').catch(() => ({}));
        const items = await this.m.table('DestinyInventoryItemLiteDefinition').catch(() => ({}));
        const prof = r.profile && r.profile.data || {};
        const ui = prof.userInfo || {};
        const acts = r.characterActivities && r.characterActivities.data || {};
        const equip = r.characterEquipment && r.characterEquipment.data || {};
        const chars = Object.values(r.characters && r.characters.data || {}).sort((x, y) => String(y.dateLastPlayed).localeCompare(String(x.dateLastPlayed)));
        const SLOTS = [B.kinetic, B.energy, B.power, B.helmet, B.gauntlets, B.chest, B.legs, B.classItem, B.subclass];
        const characters = [];
        for (const c of chars) {
            const a = acts[c.characterId];
            let activity = null;
            if (a && a.currentActivityHash) { const d = await this.m.get('DestinyActivityDefinition', a.currentActivityHash).catch(() => null); activity = { name: d ? d.n : '', since: a.dateActivityStarted }; }
            let titleName = '';
            if (c.titleRecordHash) { const rd = await this.m.get('DestinyRecordDefinition', c.titleRecordHash).catch(() => null); titleName = rd && rd.tt || ''; }
            const eq = ((equip[c.characterId] || {}).items || []).filter(i => SLOTS.includes(i.bucketHash)).sort((x, y) => SLOTS.indexOf(x.bucketHash) - SLOTS.indexOf(y.bucketHash))
                .map(i => { const d = items[i.itemHash] || {}; return { hash: i.itemHash, id: i.itemInstanceId || '', name: d.n || '', icon: d.i || '', type: d.t || '', exotic: !!d.ex, tier: d.tier || 0, slot: i.bucketHash }; });
            characters.push({ id: c.characterId, classType: c.classType, className: (classes[c.classHash] && classes[c.classHash].n) || CLASS[c.classType] || '?', race: races[c.raceHash] ? races[c.raceHash].n : '',
                light: c.light, emblem: c.emblemPath || '', emblemBg: c.emblemBackgroundPath || '', titleName, lastPlayed: c.dateLastPlayed, minutes: Number(c.minutesPlayedTotal) || 0, activity, equipment: eq });
        }
        const bu = mem && mem.bungieNetUser || null;
        const g = grp && grp.results && grp.results[0] && grp.results[0].group;
        const rec = r.profileRecords && r.profileRecords.data || {};
        const pick = (grpData, keys) => Object.fromEntries(keys.map(k => [k, grpData && grpData[k] ? grpData[k].basic.displayValue : '–']));
        const keys = ['activitiesCleared', 'kills', 'deaths', 'killsDeathsRatio', 'efficiency', 'secondsPlayed', 'longestKillSpree', 'bestSingleGameKills'];
        const ma = st && st.mergedAllCharacters && st.mergedAllCharacters.results || {};
        const bio = bu ? String(bu.about || '').slice(0, 1000) : '';
        return {
            membershipType: t, membershipId: id,
            name: ui.bungieGlobalDisplayName || ui.displayName || (bu && bu.displayName) || '', code: ui.bungieGlobalDisplayNameCode || 0,
            bungieId: bu ? String(bu.membershipId || '') : '', bio, status: bu ? String(bu.statusText || '').slice(0, 200) : '',
            avatar: bu && bu.profilePicturePath || '', since: bu && bu.firstAccess || null,
            guardianRank: prof.currentGuardianRank || 0, lifetimeGuardianRank: prof.lifetimeHighestGuardianRank || 0, lastPlayed: prof.dateLastPlayed || (characters[0] && characters[0].lastPlayed) || null,
            triumphs: rec.activeScore || rec.score || 0, lifetimeTriumphs: rec.lifetimeScore || 0,
            clan: g ? { id: String(g.groupId), name: g.name, motto: g.motto || '', members: g.memberCount || 0 } : null,
            characters, minutesTotal: characters.reduce((s, c) => s + c.minutes, 0),
            emblem: characters[0] ? characters[0].emblem : '', emblemBg: characters[0] ? characters[0].emblemBg : '',
            stats: st ? { pve: pick(ma.allPvE && ma.allPvE.allTime, keys), pvp: pick(ma.allPvP && ma.allPvP.allTime, keys) } : null,
            privateParts: [!r.characterEquipment || !r.characterEquipment.data ? 'Ausrüstung' : '', !st ? 'Statistik' : ''].filter(Boolean),
        };
    }
    /** nur das Abzeichen des zuletzt gespielten Charakters (für Freundesliste / Clan) */
    async playerEmblem(membershipType, membershipId) {
        const r = await this.b.req(`/Destiny2/${Number(membershipType)}/Profile/${encodeURIComponent(membershipId)}/?components=200`);
        const c = Object.values(r.characters && r.characters.data || {}).sort((x, y) => String(y.dateLastPlayed).localeCompare(String(x.dateLastPlayed)))[0];
        return { emblem: c ? c.emblemPath || '' : '', emblemBg: c ? c.emblemBackgroundPath || '' : '' };
    }
    async friends() {
        const r = await this.b.req('/Social/Friends/', { auth: true });
        return { friends: (r.friends || []).map(f => ({ bungieId: f.bungieNetUser ? String(f.bungieNetUser.membershipId || '') : '', name: f.bungieGlobalDisplayName || (f.bungieNetUser && f.bungieNetUser.displayName) || '', code: f.bungieGlobalDisplayNameCode, online: f.onlineStatus === 1, title: f.onlineTitle, membershipId: f.lastSeenAsMembershipId, membershipType: f.lastSeenAsBungieMembershipType })).sort((x, y) => (y.online - x.online) || x.name.localeCompare(y.name)) };
    }
    async searchPlayer(q) {
        q = String(q || '').trim();
        if (q.length < 2) return { players: [] };
        const m = q.match(/^(.+)#(\d{1,4})$/);
        if (m) {
            const r = await this.b.req('/Destiny2/SearchDestinyPlayerByBungieName/-1/', { method: 'POST', body: { displayName: m[1], displayNameCode: Number(m[2]) } });
            return { players: (r || []).map(p => ({ name: p.bungieGlobalDisplayName, code: p.bungieGlobalDisplayNameCode, membershipType: p.membershipType, membershipId: p.membershipId, icon: p.iconPath })) };
        }
        const r = await this.b.req('/User/Search/GlobalName/0/', { method: 'POST', body: { displayNamePrefix: q.slice(0, 26) } });
        const players = [];
        for (const u of r.searchResults || []) for (const p of (u.destinyMemberships || []).filter(x => !x.crossSaveOverride || x.crossSaveOverride === x.membershipType).slice(0, 1))
            players.push({ name: u.bungieGlobalDisplayName, code: u.bungieGlobalDisplayNameCode, membershipType: p.membershipType, membershipId: p.membershipId, icon: p.iconPath });
        return { players };
    }

    /* ---------- Aktivitäten & Statistik ---------- */
    async activities(characterId, { mode = 0, page = 0, count = 25 } = {}) {
        const a = await this.me();
        const cid = characterId || await this.anyChar();
        const r = await this.b.req(`/Destiny2/${a.membershipType}/Account/${a.membershipId}/Character/${cid}/Stats/Activities/?count=${Math.min(250, count)}&mode=${Number(mode) || 0}&page=${Number(page) || 0}`, { auth: true });
        const adefs = await this.m.table('DestinyActivityDefinition');
        return { activities: (r.activities || []).map(x => {
            const d = adefs[x.activityDetails.referenceId] || {};
            const v = k => x.values[k] ? x.values[k].basic.value : 0;
            return { id: x.activityDetails.instanceId, date: x.period, name: d.n || '?', image: d.pi || '', mode: x.activityDetails.mode, kills: v('kills'), deaths: v('deaths'), assists: v('assists'), kd: v('killsDeathsRatio'), seconds: v('activityDurationSeconds'), completed: v('completed') === 1 && v('completionReason') === 0, standing: x.values.standing ? x.values.standing.basic.displayValue : '' };
        }) };
    }
    /** mehrere Seiten Verlauf; characterId leer = alle Charaktere zusammen (neueste zuerst) */
    async activityHistory(characterId, { mode = 0, count = 100 } = {}) {
        count = Math.max(1, Math.min(250, Number(count) || 100));
        const ids = characterId ? [characterId] : (await this.characters()).characters.map(c => c.id);
        const all = [];
        for (const id of ids) all.push(...(await this.activities(id, { mode, count })).activities);
        return all.sort((x, y) => String(y.date).localeCompare(String(x.date))).slice(0, characterId ? count : count * ids.length);
    }
    /** Kills je Waffe (Bungie: UniqueWeapons), alle Charaktere */
    async uniqueWeapons() {
        const a = await this.me();
        const out = [];
        for (const c of (await this.characters()).characters) out.push(await this.b.req(`/Destiny2/${a.membershipType}/Account/${a.membershipId}/Character/${c.id}/Stats/UniqueWeapons/`, { auth: true }).catch(() => null));
        return out.filter(Boolean);
    }
    async pgcr(instanceId) {
        const r = await this.b.req(`/Destiny2/Stats/PostGameCarnageReport/${encodeURIComponent(instanceId)}/`, { host: 'stats' });
        const d = await this.m.get('DestinyActivityDefinition', r.activityDetails.referenceId).catch(() => null);
        return { id: instanceId, date: r.period, name: d ? d.n : '', image: d ? d.pi : '', teams: (r.teams || []).map(t => ({ id: t.teamId, name: t.teamName, score: t.score ? t.score.basic.value : 0, standing: t.standing ? t.standing.basic.displayValue : '' })),
            players: (r.entries || []).map(e => ({ name: e.player.destinyUserInfo.bungieGlobalDisplayName || e.player.destinyUserInfo.displayName, className: e.player.characterClass, light: e.player.lightLevel, team: e.values.team ? e.values.team.basic.value : null,
                kills: e.values.kills ? e.values.kills.basic.value : 0, deaths: e.values.deaths ? e.values.deaths.basic.value : 0, assists: e.values.assists ? e.values.assists.basic.value : 0, score: e.values.score ? e.values.score.basic.value : 0, completed: e.values.completed ? e.values.completed.basic.value === 1 : false, membershipId: e.player.destinyUserInfo.membershipId, membershipType: e.player.destinyUserInfo.membershipType })) };
    }
    async stats() {
        const a = await this.me();
        const r = await this.b.req(`/Destiny2/${a.membershipType}/Account/${a.membershipId}/Stats/?groups=1,2`, { auth: true });
        const pick = (g, keys) => Object.fromEntries(keys.map(k => [k, g && g[k] ? g[k].basic.displayValue : '–']));
        const keys = ['activitiesCleared', 'activitiesEntered', 'kills', 'deaths', 'assists', 'killsDeathsRatio', 'efficiency', 'precisionKills', 'secondsPlayed', 'longestKillSpree', 'bestSingleGameKills', 'suicides', 'resurrectionsPerformed', 'publicEventsCompleted', 'heroicPublicEventsCompleted', 'orbsDropped', 'longestKillDistance', 'highestLightLevel'];
        const m = r.mergedAllCharacters && r.mergedAllCharacters.results || {};
        return { pve: pick(m.allPvE && m.allPvE.allTime, keys), pvp: pick(m.allPvP && m.allPvP.allTime, keys), total: pick(r.mergedAllCharacters && r.mergedAllCharacters.merged && r.mergedAllCharacters.merged.allTime, keys) };
    }

    /* ---------- Saison ---------- */
    async season() {
        const p = await this.rawProfile();
        const prof = p.profile && p.profile.data || {};
        const s = prof.currentSeasonHash ? await this.m.get('DestinySeasonDefinition', prof.currentSeasonHash).catch(() => null) : null;
        if (!s) return { season: null };
        const pass = s.pass ? await this.m.get('DestinySeasonPassDefinition', s.pass).catch(() => null) : null;
        let rank = 0, progress = null;
        const cp = Object.values(p.characterProgressions && p.characterProgressions.data || {})[0];
        if (pass && cp && cp.progressions) {
            const r1 = cp.progressions[pass.rp] || {}; const r2 = cp.progressions[pass.pp] || {};
            rank = (r1.level || 0) + (r2.level || 0);
            const cur = r1.level >= r1.levelCap ? r2 : r1;
            progress = { into: cur.progressToNextLevel || 0, next: cur.nextLevelAt || 0 };
        }
        return { season: { name: s.n, number: s.nr, start: s.start, end: s.end, icon: s.i }, pass: pass ? { name: pass.n } : null, rank, progress };
    }

    /* ---------- News & Hinweise ---------- */
    async news(page = 0) {
        const r = await this.b.req('/Content/Rss/NewsArticles/' + (Number(page) || 0) + '/?includebody=false');
        return { articles: (r.NewsArticles || []).map(n => ({ title: n.Title, link: n.Link && n.Link.startsWith('http') ? n.Link : 'https://www.bungie.net' + (n.Link || ''), date: n.PubDate, image: n.ImagePath || n.OptionalMobileImagePath || '', desc: n.Description })), next: r.NextPaginationToken || null };
    }
    async alerts() {
        const r = await this.b.req('/GlobalAlerts/');
        return { alerts: (r || []).map(x => ({ key: x.AlertKey, html: x.AlertHtml, level: x.AlertLevel, link: x.AlertLink, time: x.AlertTimestamp })) };
    }

    /* ---------- Raid- & Dungeon-Zähler (alle Charaktere zusammen) ---------- */
    async completions() {
        const a = await this.me();
        const chars = (await this.characters()).characters;
        const adefs = await this.m.table('DestinyActivityDefinition');
        const sum = new Map();
        for (const c of chars) {
            const r = await this.b.req(`/Destiny2/${a.membershipType}/Account/${a.membershipId}/Character/${c.id}/Stats/AggregateActivityStats/`, { auth: true });
            for (const x of r.activities || []) {
                const d = adefs[x.activityHash]; if (!d || !d.n) continue;
                const kind = d.mode === 4 ? 'raid' : d.mode === 82 ? 'dungeon' : null; if (!kind) continue;
                const v = k => x.values && x.values[k] ? x.values[k].basic.value : 0;
                const name = d.n.replace(/:\s*(Meister|Master|Normal|Legende|Legend|Wettbewerb|Contest).*$/i, '').trim();
                const key = kind + ':' + name;
                const o = sum.get(key) || { name, kind, image: d.pi, clears: 0, kills: 0, deaths: 0, seconds: 0, fastest: 0, byClass: {} };
                const cl = v('activityCompletions');
                o.clears += cl; o.kills += v('activityKills'); o.deaths += v('activityDeaths'); o.seconds += v('activitySecondsPlayed');
                const f = v('fastestCompletionMsForActivity'); if (f && (!o.fastest || f < o.fastest)) o.fastest = f;
                o.byClass[c.className] = (o.byClass[c.className] || 0) + cl;
                sum.set(key, o);
            }
        }
        const list = [...sum.values()].filter(x => x.clears > 0 || x.seconds > 0).sort((x, y) => y.clears - x.clears);
        return { raids: list.filter(x => x.kind === 'raid'), dungeons: list.filter(x => x.kind === 'dungeon'), totalRaids: list.filter(x => x.kind === 'raid').reduce((s, x) => s + x.clears, 0), totalDungeons: list.filter(x => x.kind === 'dungeon').reduce((s, x) => s + x.clears, 0) };
    }

    /** Zufalls-Loadout: je Waffenfach eine Waffe, je Rüstungsfach ein Teil – höchstens ein exotisches von jeder Sorte */
    async randomLoadout(characterId, { rnd = Math.random, armor = true } = {}) {
        const inv = await this.inventory(true);
        const c = (await this.characters()).characters.find(x => x.id === characterId);
        if (!c) throw new BungieError('Unbekannter Charakter.', 'bad');
        const pick = (list) => list.length ? list[Math.floor(rnd() * list.length)] : null;
        const usable = i => !!i.id && i.canEquip !== false && (i.classType === 3 || i.classType === c.classType) && i.location !== B.postmaster && (i.owner === characterId || (i.transferable && !i.equipped));
        const chosen = [];
        for (const group of [WEAPON_BUCKETS, armor ? ARMOR_BUCKETS : []]) {
            let exoticUsed = false;
            for (const b of group) {
                const opts = inv.items.filter(i => i.bucket === b && usable(i) && !(exoticUsed && i.exotic));
                const it = pick(opts); if (!it) continue;
                if (it.exotic) exoticUsed = true;
                chosen.push(it);
            }
        }
        if (!chosen.length) throw new BungieError('Nichts zum Auswürfeln gefunden.', 'bad');
        const r = await this.equipMany(chosen.map(i => i.id), characterId);
        return { ...r, items: chosen.map(i => ({ id: i.id, name: i.name, icon: i.icon, exotic: i.exotic })) };
    }

    /* ---------- Gegenstands-Details ---------- */
    async itemDetail(hashOrId) {
        const items = await this.m.table('DestinyInventoryItemLiteDefinition');
        const stats = await this.m.table('DestinyStatDefinition');
        let inst = null;
        if (/^\d{10,}$/.test(String(hashOrId)) && this.profile) inst = (await this.inventory()).items.find(i => i.id === String(hashOrId)) || null;
        const h = inst ? inst.hash : Number(hashOrId);
        const d = items[h]; if (!d) throw new BungieError('Unbekannter Gegenstand.', 'notfound');
        const s = inst && inst.stats ? inst.stats : d.stats || {};
        return { hash: h, name: d.n, desc: d.d, flavor: d.fl || '', icon: d.i, screenshot: d.sh, type: d.t, tierName: d.tn, exotic: d.ex === 1, instance: inst,
            stats: Object.entries(s).map(([k, v]) => stats[k] && stats[k].n ? { hash: Number(k), name: stats[k].n, value: v } : null).filter(Boolean) };
    }
    /* ---------- Waffen- & Rüstungs-Popup: alles zu einem Gegenstand ---------- */
    /** volle Definition direkt von Bungie (Sockel, Munition …) – die schlanke Tabelle hat das nicht; im Speicher gemerkt */
    async fullDef(hash) {
        this._defs = this._defs || new Map();
        if (this._defs.has(hash)) return this._defs.get(hash);
        const d = await this.b.req('/Destiny2/Manifest/DestinyInventoryItemDefinition/' + (Number(hash) >>> 0) + '/').catch(() => null);
        if (this._defs.size > 400) this._defs.clear();
        this._defs.set(hash, d);
        return d;
    }
    async plugSet(hash) {
        this._sets = this._sets || new Map();
        if (this._sets.has(hash)) return this._sets.get(hash);
        const d = await this.b.req('/Destiny2/Manifest/DestinyPlugSetDefinition/' + (Number(hash) >>> 0) + '/').catch(() => null);
        const list = d && Array.isArray(d.reusablePlugItems) ? [...new Set(d.reusablePlugItems.filter(x => x.currentlyCanRoll !== false).map(x => x.plugItemHash))] : [];
        if (this._sets.size > 800) this._sets.clear();
        this._sets.set(hash, list);
        return list;
    }
    /**
     * @param {number} hash
     * @param {{ iid?: string, t?: number, mid?: string }} [inst] Exemplar eines anderen Hüters (Profil) – öffentlich, wenn die Privatsphäre es erlaubt
     */
    async itemCore(hash, inst = {}) {
        const items = await this.m.table('DestinyInventoryItemLiteDefinition');
        const statDefs = await this.m.table('DestinyStatDefinition');
        const buckets = await this.m.table('DestinyInventoryBucketDefinition').catch(() => ({}));
        hash = Number(hash);
        const d = items[hash];
        if (!d) throw new BungieError('Unbekannter Gegenstand.', 'notfound');
        const full = await this.fullDef(hash);
        const DMG = { 1: 'Kinetisch', 2: 'Arkus', 3: 'Solar', 4: 'Leere', 6: 'Stasis', 7: 'Strang' };
        const AMMO = { 1: 'Primär', 2: 'Spezial', 3: 'Schwer' };
        const CLS = ['Titan', 'Jäger', 'Warlock'];
        // eigenes oder fremdes Exemplar?
        let power = 0, damage = d.dmg || 0, statVals = null, plugged = [], own = [], instFrom = '';
        if (this.profile) {
            const inv = await this.inventory().catch(() => null);
            if (inv) own = inv.items.filter(i => i.hash === hash && i.id).map(i => ({ id: i.id, power: i.power, owner: i.owner, equipped: !!i.equipped, locked: !!i.locked, perks: (i.perks || []).map(p => p.hash), rolled: i.rolled || [], stats: i.stats || {}, total: i.total }));
        }
        const mine = inst.iid && own.find(o => o.id === String(inst.iid));
        if (mine) { power = mine.power; statVals = mine.stats; plugged = mine.perks.length ? mine.perks : mine.rolled; instFrom = 'mine'; }
        else if (inst.iid && inst.t && inst.mid) {
            const r = await this.b.req(`/Destiny2/${Number(inst.t)}/Profile/${encodeURIComponent(inst.mid)}/Item/${encodeURIComponent(inst.iid)}/?components=300,304,305`).catch(() => null);
            if (r) {
                const i = r.instance && r.instance.data; if (i) { power = i.primaryStat ? i.primaryStat.value : 0; damage = i.damageType || damage; }
                const st = r.stats && r.stats.data && r.stats.data.stats; if (st) statVals = Object.fromEntries(Object.entries(st).map(([k, v]) => [k, v.value]));
                const so = r.sockets && r.sockets.data && r.sockets.data.sockets; if (so) plugged = so.map(x => x.plugHash).filter(Boolean);
                instFrom = 'other';
            }
        }
        const sv = statVals || d.stats || {};
        const HIDE = new Set(['1480404414', '1935470627', '3897883278', '1885944937']);   // Angriff, Macht, Verteidigung, (leer)
        const stats = Object.entries(sv).filter(([k]) => !HIDE.has(String(k))).map(([k, v]) => statDefs[k] && statDefs[k].n ? { hash: Number(k), name: statDefs[k].n, value: v } : null).filter(Boolean);
        // Sockel → Perk-Spalten (mögliche Perks) und Eigenschaft (Rahmen / Exo-Perk)
        const SKIP = /shader|skins|ornament|mod|masterwork|tracker|crafting|memento|enhancement|v400|emote|transmat|deepsight|empty|weapon_level|kill_effect/i;
        const columns = []; let intrinsic = null;
        const plugInfo = h => { const x = items[h]; return x && x.n ? { hash: Number(h), name: x.n, icon: x.i, desc: x.d || '', type: x.t || '' } : null; };
        const entries = (full && full.sockets && full.sockets.socketEntries) || [];
        for (let idx = 0; idx < entries.length && columns.length < 7; idx++) {
            const e = entries[idx];
            const first = items[e.singleInitialItemHash] || null;
            const pc = first ? first.pc || '' : '';
            if (pc && SKIP.test(pc)) continue;
            let pool = [];
            if (e.randomizedPlugSetHash) pool = await this.plugSet(e.randomizedPlugSetHash);
            else if (e.reusablePlugSetHash) pool = await this.plugSet(e.reusablePlugSetHash);
            if (!pool.length && Array.isArray(e.reusablePlugItems)) pool = e.reusablePlugItems.map(x => x.plugItemHash);
            if (!pool.length && e.singleInitialItemHash) pool = [e.singleInitialItemHash];
            let perks = pool.map(plugInfo).filter(Boolean).filter(x => !SKIP.test((items[x.hash] || {}).pc || ''));
            if (!perks.length) continue;
            if (/intrinsic/i.test(pc) || (perks.length === 1 && /intrinsic/i.test((items[perks[0].hash] || {}).pc || ''))) { if (!intrinsic) intrinsic = perks[0]; continue; }
            if (d.ex && perks.length === 1 && !intrinsic && /exotic|intrinsic/i.test(perks[0].type)) { intrinsic = perks[0]; continue; }
            const seen = new Set(); perks = perks.filter(x => !seen.has(x.name) && seen.add(x.name)).slice(0, 24);   // aufgewertete Varianten zusammenfassen
            const pset = new Set(plugged.map(Number));
            for (const x of perks) x.cur = pset.has(x.hash) || plugged.some(h => items[h] && items[h].n === x.name);
            columns.push({ name: (perks[0].type || 'Perk'), random: !!e.randomizedPlugSetHash, perks });
        }
        const col = d.cs ? await this.m.get('DestinyCollectibleDefinition', d.cs).catch(() => null) : null;
        const season = d.sb ? await this.m.get('DestinySeasonDefinition', d.sb).catch(() => null) : null;
        return {
            hash, name: d.n, desc: d.d || '', flavor: (full && full.flavorText) || d.fl || '', icon: d.i, screenshot: d.sh || (full && full.screenshot) || '', watermark: d.wm || '',
            type: d.t, tier: d.tier || 0, tierName: d.tn, exotic: d.ex === 1, classType: d.c, className: CLS[d.c] || '',
            slot: buckets[d.b] ? buckets[d.b].n : '', weapon: WEAPON_BUCKETS.includes(d.b), armor: ARMOR_BUCKETS.includes(d.b),
            damage, damageName: DMG[damage] || '', ammo: full && full.equippingBlock ? AMMO[full.equippingBlock.ammoType] || '' : '',
            power, instFrom, stats, columns, intrinsic, plugged,
            source: col ? col.src : '', season: season ? (season.nr ? 'Saison ' + season.nr + ' · ' : '') + season.n : '',
            own,
        };
    }
    /** Suche in allen Waffen und Rüstungen (Manifest, ohne Anmeldung) */
    async itemSearch(q, f = {}) {
        const items = await this.m.table('DestinyInventoryItemLiteDefinition');
        q = String(q || '').trim().toLowerCase();
        const want = String(f.kind || 'all'), tier = String(f.tier || 'all'), cls = f.cls === undefined || f.cls === '' ? -1 : Number(f.cls), dmg = Number(f.dmg) || 0;
        const out = [], seen = new Map();
        for (const [h, d] of Object.entries(items)) {
            if (!d.eq || !d.n || !d.i) continue;
            const weapon = WEAPON_BUCKETS.includes(d.b), armor = ARMOR_BUCKETS.includes(d.b);
            if (!weapon && !armor) continue;
            if (want === 'weapon' && !weapon) continue;
            if (want === 'armor' && !armor) continue;
            if ((d.tier || 0) < 5 && tier !== 'all-low') continue;   // nur Legendär/Exotisch
            if (tier === 'exotic' && d.ex !== 1) continue;
            if (tier === 'legendary' && d.tier !== 5) continue;
            if (cls >= 0 && armor && d.c !== cls) continue;
            if (dmg && weapon && d.dmg !== dmg) continue;
            if (q && !(d.n.toLowerCase().includes(q) || (d.t || '').toLowerCase().includes(q))) continue;
            const key = d.n + '|' + d.b + '|' + d.c;
            const o = { hash: Number(h), name: d.n, icon: d.i, wm: d.wm || '', type: d.t, tier: d.tier, exotic: d.ex === 1, weapon, dmg: d.dmg || 0, classType: d.c, season: d.sb || 0 };
            const prev = seen.get(key);
            if (prev) { if ((o.season || 0) > (prev.season || 0)) Object.assign(prev, o); continue; }   // Neuauflagen: die neueste zeigen
            seen.set(key, o); out.push(o);
            if (out.length >= 400) break;
        }
        const qq = q;
        out.sort((a, b) => (qq ? (a.name.toLowerCase().startsWith(qq) ? 0 : 1) - (b.name.toLowerCase().startsWith(qq) ? 0 : 1) : 0) || (b.exotic - a.exotic) || a.name.localeCompare(b.name));
        return { items: out.slice(0, 120), total: out.length };
    }
}


module.exports = { D2, B, WEAPON_BUCKETS, ARMOR_BUCKETS, GEAR_BUCKETS, ARMOR_STATS, STATE };

'use strict';
/*
 * Auswertungen für 0.10: reine Funktionen ohne Netz – bekommen Inventar, Manifest-Tabellen und Bungie-Antworten
 * und bereiten sie für die Oberfläche auf. Dadurch lassen sie sich mit Attrappen testen.
 */
const { B, WEAPON_BUCKETS, ARMOR_BUCKETS } = require('./d2');

const PURSUITS = 1345459588;          // Fach „Aufträge“ (Kopfgelder, Quests)
const VAULT_SIZE = 700;
const POSTMASTER_SIZE = 21;
const GEAR_SLOTS = [...WEAPON_BUCKETS, ...ARMOR_BUCKETS];
const CLASS = ['Titan', 'Jäger', 'Warlock'];
const MODE_NAMES = { 0: 'Sonstiges', 2: 'Story', 3: 'Strike', 4: 'Raid', 5: 'Schmelztiegel', 6: 'Patrouille', 7: 'PvE', 10: 'Kontrolle', 18: 'Strikes', 19: 'Eisenbanner', 37: 'Überleben', 46: 'Dämmerung', 63: 'Gambit', 69: 'Wettkampf', 82: 'Dungeon', 84: 'Prüfungen', 91: 'Gegenoffensive' };
const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
/** Werte, die beim Vergleich nichts aussagen (Licht, Angriff, Verteidigung …) */
const SKIP_STATS = new Set([1935470627, 1480404414, 3897883278, 1885944937, 3291498656, 3291498659, 3291498658, 3291498661, 1501155019]);

const nameOf = d => (d && typeof d.n === 'string' ? d.n : '');
const clampPct = (a, b) => (b > 0 ? Math.max(0, Math.min(1, a / b)) : 0);

/* ---------- Zustände aus Profil-Komponenten 700/800/900 ---------- */
function stateFns(r = {}) {
    const pr = r.profileRecords && r.profileRecords.data || {};
    const cr = r.characterRecords && r.characterRecords.data || {};
    const pc = r.profileCollectibles && r.profileCollectibles.data || {};
    const cc = r.characterCollectibles && r.characterCollectibles.data || {};
    return {
        rec: h => (pr.records && pr.records[h]) || Object.values(cr).map(c => c.records && c.records[h]).find(Boolean) || null,
        col: h => (pc.collectibles && pc.collectibles[h]) || Object.values(cc).map(c => c.collectibles && c.collectibles[h]).find(Boolean) || null,
        allRecords: () => { const m = new Map(); for (const c of Object.values(cr)) for (const [h, s] of Object.entries(c.records || {})) if (!m.has(h)) m.set(h, s); for (const [h, s] of Object.entries(pr.records || {})) m.set(h, s); return m; },
        allCollectibles: () => { const m = new Map(); for (const c of Object.values(cc)) for (const [h, s] of Object.entries(c.collectibles || {})) if (!m.has(h)) m.set(h, s); for (const [h, s] of Object.entries(pc.collectibles || {})) m.set(h, s); return m; }
    };
}
/** Sammlungs-Status: 1 = noch nicht erhalten, 4 = unsichtbar */
const colOwned = s => !!s && !(s.state & 1);

/* ---------- 1. Exotic-Übersicht pro Klasse ---------- */
function exoticsOverview(defs, invItems, col) {
    const ownedHashes = new Set(invItems.map(i => i.hash));
    const ownedNames = new Set(invItems.filter(i => i.exotic).map(i => i.name + ':' + i.bucket));
    const seen = new Set();
    const list = [];
    for (const [h, d] of Object.entries(defs)) {
        if (d.ex !== 1 || !d.n || !d.cs || !GEAR_SLOTS.includes(d.b) || (d.tt !== 2 && d.tt !== 3)) continue;
        const key = d.n + ':' + d.b + ':' + (d.tt === 2 ? d.c : 3);
        if (seen.has(key)) continue;
        seen.add(key);
        const st = col ? col(d.cs) : null;
        const inInv = ownedHashes.has(Number(h)) || ownedNames.has(d.n + ':' + d.b);
        list.push({ hash: Number(h), name: d.n, icon: d.i, type: d.t, bucket: d.b, classType: d.tt === 2 ? d.c : 3, weapon: d.tt === 3, owned: inInv, collected: inInv || colOwned(st) });
    }
    list.sort((a, b) => GEAR_SLOTS.indexOf(a.bucket) - GEAR_SLOTS.indexOf(b.bucket) || a.name.localeCompare(b.name));
    const group = items => ({ total: items.length, collected: items.filter(i => i.collected).length, owned: items.filter(i => i.owned).length,
        slots: [...new Set(items.map(i => i.bucket))].map(b => ({ bucket: b, items: items.filter(i => i.bucket === b) })) });
    return {
        classes: [0, 1, 2].map(ct => ({ classType: ct, className: CLASS[ct], ...group(list.filter(i => !i.weapon && i.classType === ct)) })),
        weapons: group(list.filter(i => i.weapon))
    };
}

/* ---------- 2. Sammlungs-Lücken (nach Quelle) ---------- */
function collectionGaps(colDefs, itemDefs, col, { q = '', kind = 'all', limit = 400 } = {}) {
    const needle = String(q || '').trim().toLowerCase();
    const groups = new Map();
    let total = 0, missing = 0;
    for (const [h, d] of Object.entries(colDefs)) {
        if (!d || !d.n) continue;
        const s = col(h);
        if (!s || (s.state & 4)) continue;          // unbekannt oder unsichtbar
        total++;
        if (colOwned(s)) continue;
        const it = itemDefs[d.it] || {};
        const isWeapon = it.tt === 3, isArmor = it.tt === 2;
        if (kind === 'weapon' && !isWeapon) continue;
        if (kind === 'armor' && !isArmor) continue;
        if (kind === 'exotic' && it.ex !== 1) continue;
        const src = String(d.src || '').replace(/^(Quelle|Source):\s*/i, '').trim() || 'Unbekannte Quelle';
        if (needle && !(d.n.toLowerCase().includes(needle) || src.toLowerCase().includes(needle))) continue;
        missing++;
        if (!groups.has(src)) groups.set(src, []);
        groups.get(src).push({ hash: Number(h), item: d.it || 0, name: d.n, icon: d.i, tier: it.tier || 0, type: it.t || '' });
    }
    let shown = 0;
    const out = [...groups.entries()].map(([source, items]) => ({ source, count: items.length, items: items.sort((a, b) => (b.tier - a.tier) || a.name.localeCompare(b.name)) }))
        .sort((a, b) => b.count - a.count || a.source.localeCompare(b.source))
        .map(g => { const items = g.items.slice(0, Math.max(0, limit - shown)); shown += items.length; return { ...g, items }; })
        .filter(g => g.items.length);
    return { total, missing, groups: out, truncated: shown < missing };
}

/* ---------- 3. Fast geschaffte und abholbereite Triumphe ---------- */
function nearRecords(recDefs, objDefs, records, { min = 0.6, limit = 60 } = {}) {
    const near = [], claim = [];
    for (const [h, s] of records) {
        const d = recDefs[h];
        if (!d || !d.n || !s || (s.state & 16) || (s.state & 8)) continue;       // unsichtbar/verdeckt
        const obs = (s.objectives && s.objectives.length ? s.objectives : s.intervalObjectives || []).filter(o => o && Number(o.completionValue) > 0);
        if (!(s.state & 4)) {   // Ziel erreicht
            if (!(s.state & 1) && !(s.state & 2)) claim.push({ hash: Number(h), name: d.n, desc: d.d, icon: d.i, score: d.sc || 0 });
            continue;
        }
        if (!obs.length) continue;
        let got = 0, need = 0;
        for (const o of obs) { const cv = Number(o.completionValue); need += cv; got += Math.min(cv, Number(o.progress) || 0); }
        const pct = clampPct(got, need);
        if (pct < min || pct >= 1) continue;
        near.push({ hash: Number(h), name: d.n, desc: d.d, icon: d.i, score: d.sc || 0, pct: Math.round(pct * 100),
            objectives: obs.map(o => ({ name: objDefs[o.objectiveHash] ? objDefs[o.objectiveHash].n : '', progress: Number(o.progress) || 0, total: Number(o.completionValue) })) });
    }
    near.sort((a, b) => b.pct - a.pct || b.score - a.score || a.name.localeCompare(b.name));
    claim.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return { near: near.slice(0, limit), claim: claim.slice(0, limit), nearTotal: near.length, claimTotal: claim.length };
}

/* ---------- 4. Waffen-Vergleich ---------- */
/** items: [{ name, icon, hash, power, stats: { statHash: value } }] – Werte werden nebeneinander gestellt, das Beste markiert */
function compareItems(items, statDefs) {
    const hashes = [];
    for (const i of items) for (const h of Object.keys(i.stats || {})) {
        const n = Number(h);
        if (!SKIP_STATS.has(n) && statDefs[h] && statDefs[h].n && !hashes.includes(n)) hashes.push(n);
    }
    // feste, gut lesbare Reihenfolge: zuerst Werte, die alle haben
    hashes.sort((a, b) => items.filter(i => i.stats && i.stats[b] !== undefined).length - items.filter(i => i.stats && i.stats[a] !== undefined).length || statDefs[a].n.localeCompare(statDefs[b].n));
    const rows = hashes.map(h => {
        const values = items.map(i => (i.stats && i.stats[h] !== undefined ? Number(i.stats[h]) : null));
        const nums = values.filter(v => v !== null);
        const best = nums.length > 1 ? Math.max(...nums) : null;
        return { hash: h, name: statDefs[h].n, values, best: best !== null && nums.some(v => v !== best) ? best : null, max: Math.max(100, ...nums) };
    });
    return { items: items.map(i => ({ id: i.id || '', hash: i.hash, name: i.name, icon: i.icon, type: i.type || '', power: i.power || 0, perks: (i.perks || []).map(p => p.name || p).slice(0, 10) })), rows };
}

/* ---------- 5. Perk-Suche im eigenen Bestand ---------- */
const PERK_CATS = /frames|barrels|magazines|traits|origins|scopes|tubes|bowstrings|arrows|blades|guards|batteries|stocks|grips/i;
function perkSearch(invItems, defs, q, { limit = 40 } = {}) {
    const needle = String(q || '').trim().toLowerCase();
    if (needle.length < 2) return { perks: [], total: 0 };
    const perks = new Map();
    for (const i of invItems) {
        if (!WEAPON_BUCKETS.includes(i.bucket) || !i.rolled) continue;
        const active = new Set((i.perks || []).map(p => p.hash));
        for (const h of i.rolled) {
            const d = defs[h];
            const n = nameOf(d);
            if (!n || !n.toLowerCase().includes(needle) || !PERK_CATS.test(d.pc || '')) continue;
            if (!perks.has(n)) perks.set(n, { name: n, icon: d.i, desc: d.d || '', items: [] });
            const p = perks.get(n);
            if (!p.items.some(x => x.id === i.id)) p.items.push({ id: i.id, hash: i.hash, name: i.name, icon: i.icon, power: i.power, owner: i.owner, tier: i.tier, active: active.has(Number(h)), locked: !!i.locked });
        }
    }
    const list = [...perks.values()].map(p => ({ ...p, items: p.items.sort((a, b) => (b.active - a.active) || (b.power - a.power)) }))
        .sort((a, b) => (a.name.toLowerCase() === needle ? -1 : 0) - (b.name.toLowerCase() === needle ? -1 : 0) || b.items.length - a.items.length);
    return { perks: list.slice(0, limit), total: list.length };
}

/* ---------- 6. Tresor-Statistik ---------- */
function vaultStats(invItems, bucketDefs = {}) {
    const vault = invItems.filter(i => i.location === B.vault);
    const count = (list, key) => { const m = {}; for (const i of list) { const k = key(i); if (k !== null && k !== undefined && k !== '') m[k] = (m[k] || 0) + 1; } return Object.entries(m).map(([k, n]) => ({ key: k, n })).sort((a, b) => b.n - a.n); };
    const weapons = vault.filter(i => WEAPON_BUCKETS.includes(i.bucket));
    const armor = vault.filter(i => ARMOR_BUCKETS.includes(i.bucket));
    return {
        used: vault.length, size: VAULT_SIZE, free: Math.max(0, VAULT_SIZE - vault.length), pct: Math.round(vault.length / VAULT_SIZE * 100),
        weapons: weapons.length, armor: armor.length, other: vault.length - weapons.length - armor.length,
        byTier: count(vault, i => i.tierName || (i.exotic ? 'Exotisch' : '')),
        byBucket: count(vault, i => (bucketDefs[i.bucket] && bucketDefs[i.bucket].n) || i.bucketName || ''),
        weaponTypes: count(weapons, i => i.type),
        damage: count(weapons, i => i.damageName || ''),
        armorClass: count(armor, i => CLASS[i.classType] || ''),
        locked: vault.filter(i => i.locked).length, crafted: weapons.filter(i => i.crafted).length,
        duplicates: count(vault.filter(i => i.id && (WEAPON_BUCKETS.includes(i.bucket) || ARMOR_BUCKETS.includes(i.bucket))), i => i.name).filter(x => x.n > 1).slice(0, 15)
    };
}

/* ---------- 7. Schlechte Rolls (Aufräumhilfe) ---------- */
/** Waffen, für die die God-Roll-Liste Empfehlungen hat, die aber keinen davon auch nur annähernd treffen */
function badRolls(invItems, hasList, { tags = {}, protectedIds = new Set() } = {}) {
    return invItems.filter(i => i.id && WEAPON_BUCKETS.includes(i.bucket) && !i.exotic && !i.locked && !i.crafted && !i.equipped && !tags[i.id] && !protectedIds.has(i.id) && !i.roll && i.rolled && i.rolled.length && hasList(i.hash))
        .map(i => ({ id: i.id, hash: i.hash, name: i.name, icon: i.icon, power: i.power, owner: i.owner, tier: i.tier, type: i.type }))
        .sort((a, b) => a.name.localeCompare(b.name) || a.power - b.power);
}

/* ---------- 9. Postmeister ---------- */
function postmasterSummary(invItems, chars) {
    return chars.map(c => {
        const items = invItems.filter(i => i.owner === c.id && i.location === B.postmaster);
        const n = items.length;
        return { id: c.id, className: c.className, count: n, size: POSTMASTER_SIZE, level: n >= POSTMASTER_SIZE ? 'full' : n >= 15 ? 'warn' : 'ok',
            important: items.filter(i => i.exotic || i.tier === 5).map(i => ({ name: i.name, icon: i.icon, hash: i.hash })).slice(0, 8) };
    });
}

/* ---------- 10. Aktivitäts-Auswertung ---------- */
/**
 * @param acts [{ date, mode, name, seconds, kills, deaths, completed }]
 * @param resetAt ISO-Zeit des NÄCHSTEN Wochen-Resets (für „diese Woche / letzte Woche“)
 */
function activitySummary(acts, resetAt) {
    const sum = list => {
        const kills = list.reduce((s, a) => s + (a.kills || 0), 0), deaths = list.reduce((s, a) => s + (a.deaths || 0), 0);
        return { count: list.length, seconds: list.reduce((s, a) => s + (a.seconds || 0), 0), kills, deaths, kd: deaths ? Math.round(kills / deaths * 100) / 100 : kills,
            completed: list.filter(a => a.completed).length, rate: list.length ? Math.round(list.filter(a => a.completed).length / list.length * 100) : 0 };
    };
    const byMode = {};
    for (const a of acts) { const k = MODE_NAMES[a.mode] || 'Sonstiges'; (byMode[k] = byMode[k] || []).push(a); }
    const top = {};
    for (const a of acts) if (a.name && a.name !== '?') top[a.name] = (top[a.name] || 0) + 1;
    const weekdays = WEEKDAYS.map((n, k) => ({ day: n, count: acts.filter(a => new Date(a.date).getUTCDay() === k).length }));
    const end = Date.parse(resetAt) - 7 * 86400000;   // Beginn dieser Woche
    const inRange = (from, to) => acts.filter(a => { const t = Date.parse(a.date); return t >= from && t < to; });
    const dates = acts.map(a => Date.parse(a.date)).filter(Number.isFinite);
    return {
        total: sum(acts),
        modes: Object.entries(byMode).map(([mode, list]) => ({ mode, ...sum(list) })).sort((a, b) => b.count - a.count),
        top: Object.entries(top).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 8),
        weekdays, thisWeek: sum(inRange(end, end + 7 * 86400000)), lastWeek: sum(inRange(end - 7 * 86400000, end)),
        from: dates.length ? new Date(Math.min(...dates)).toISOString() : null, to: dates.length ? new Date(Math.max(...dates)).toISOString() : null
    };
}

/* ---------- 11. Waffen-Nutzung (UniqueWeapons je Charakter) ---------- */
function weaponUsage(responses, defs, { limit = 40 } = {}) {
    const m = new Map();
    const v = (x, k) => (x.values && x.values[k] && x.values[k].basic ? Number(x.values[k].basic.value) || 0 : 0);
    for (const r of responses) for (const w of (r && r.weapons) || []) {
        const o = m.get(w.referenceId) || { hash: w.referenceId, kills: 0, precision: 0 };
        o.kills += v(w, 'uniqueWeaponKills'); o.precision += v(w, 'uniqueWeaponPrecisionKills');
        m.set(w.referenceId, o);
    }
    const list = [...m.values()].filter(x => x.kills > 0).map(x => { const d = defs[x.hash] || {}; return { ...x, name: d.n || String(x.hash), icon: d.i || '', type: d.t || '', exotic: d.ex === 1, precisionPct: x.kills ? Math.round(x.precision / x.kills * 100) : 0 }; })
        .sort((a, b) => b.kills - a.kills);
    const byType = {};
    for (const x of list) if (x.type) byType[x.type] = (byType[x.type] || 0) + x.kills;
    return { weapons: list.slice(0, limit), total: list.reduce((s, x) => s + x.kills, 0), types: Object.entries(byType).map(([type, kills]) => ({ type, kills })).sort((a, b) => b.kills - a.kills).slice(0, 10) };
}

/* ---------- 13. Händler: „neu für dich“ ---------- */
function markVendorSales(result, defs, col, ownedHashes) {
    for (const v of result.vendors || []) for (const s of v.sales || []) {
        const d = defs[s.hash] || {};
        s.owned = ownedHashes.has(s.hash);
        const st = d.cs && col ? col(d.cs) : null;
        s.isNew = !!(st && !colOwned(st) && !(st.state & 4)) && !s.owned;
    }
    return result;
}

/* ---------- 14. Ruf-Ränge der Händler ---------- */
function reputations(raw, vdefs, pdefs) {
    const vs = raw && raw.vendors && raw.vendors.data || {};
    const out = [];
    for (const [vh, v] of Object.entries(vs)) {
        const p = v.progression; const d = vdefs[vh];
        if (!p || !p.progressionHash || !d || !d.n) continue;
        const pd = pdefs[p.progressionHash] || {};
        out.push({ vendor: d.n, icon: d.i, sub: d.sub || '', name: pd.n || '', level: p.level || 0, steps: pd.steps || p.levelCap || 0,
            into: p.progressToNextLevel || 0, next: p.nextLevelAt || 0, resets: p.currentResetCount || 0, total: p.currentProgress || 0 });
    }
    return out.sort((a, b) => b.resets - a.resets || b.level - a.level || a.vendor.localeCompare(b.vendor));
}

/* ---------- 15. Kopfgelder & Quests ---------- */
function pursuits(profile, defs, objDefs, chars, now = Date.now()) {
    const inv = profile.characterInventories && profile.characterInventories.data || {};
    const insObj = profile.itemComponents && profile.itemComponents.objectives && profile.itemComponents.objectives.data || {};
    const unObj = profile.characterUninstancedItemComponents || {};
    return chars.map(c => {
        const items = ((inv[c.id] || {}).items || []).filter(i => i.bucketHash === PURSUITS).map(i => {
            const d = defs[i.itemHash]; if (!d || !d.n) return null;
            const src = i.itemInstanceId ? insObj[i.itemInstanceId] : unObj[c.id] && unObj[c.id].objectives && unObj[c.id].objectives.data && unObj[c.id].objectives.data[i.itemHash];
            const obs = (src && src.objectives || []).map(o => ({ name: objDefs[o.objectiveHash] ? objDefs[o.objectiveHash].n : '', progress: Number(o.progress) || 0, total: Number(o.completionValue) || (objDefs[o.objectiveHash] ? objDefs[o.objectiveHash].cv : 0) || 0, done: !!o.complete }));
            const need = obs.reduce((s, o) => s + o.total, 0), got = obs.reduce((s, o) => s + Math.min(o.total, o.progress), 0);
            const exp = i.expirationDate || null;
            return { hash: i.itemHash, id: i.itemInstanceId || '', name: d.n, icon: d.i, type: d.t || '', kind: d.tt === 26 ? 'bounty' : 'quest',
                objectives: obs, pct: obs.length ? (obs.every(o => o.done) ? 100 : Math.round(clampPct(got, need) * 100)) : 0, done: obs.length > 0 && obs.every(o => o.done),
                expires: exp, expired: !!(exp && Date.parse(exp) <= now), tracked: !!(i.state & 2) };
        }).filter(Boolean).sort((a, b) => (b.done - a.done) || (a.kind === b.kind ? 0 : a.kind === 'bounty' ? -1 : 1) || b.pct - a.pct);
        return { id: c.id, className: c.className, items, bounties: items.filter(i => i.kind === 'bounty').length, quests: items.filter(i => i.kind === 'quest').length, ready: items.filter(i => i.done).length };
    });
}

/* ---------- 17. Tags & Notizen ---------- */
function taggedItems(invItems, tags, notes) {
    const byId = new Map(invItems.filter(i => i.id).map(i => [i.id, i]));
    const ids = [...new Set([...Object.keys(tags || {}), ...Object.keys(notes || {})])];
    const rows = ids.map(id => { const i = byId.get(id); return { id, tag: tags[id] || '', note: notes[id] || '', missing: !i, name: i ? i.name : '', icon: i ? i.icon : '', hash: i ? i.hash : 0, owner: i ? i.owner : '', power: i ? i.power : 0, tier: i ? i.tier : 0, type: i ? i.type : '' }; });
    rows.sort((a, b) => (a.missing - b.missing) || a.tag.localeCompare(b.tag) || a.name.localeCompare(b.name));
    const counts = {}; for (const r of rows) if (r.tag) counts[r.tag] = (counts[r.tag] || 0) + 1;
    return { items: rows, counts, orphans: rows.filter(r => r.missing).map(r => r.id) };
}

/* ---------- 18. Loadout teilen ---------- */
const CODE_PREFIX = 'D2NL1:';
function encodeLoadout(l) {
    const data = { n: String(l.name || 'Loadout').slice(0, 60), c: Number(l.classType), no: String(l.notes || '').slice(0, 500), i: (l.items || []).slice(0, 20).map(x => [String(x.id), Number(x.hash) || 0, Number(x.bucket) || 0]) };
    return CODE_PREFIX + Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
}
function decodeLoadout(code) {
    const s = String(code || '').trim();
    if (!s.startsWith(CODE_PREFIX) || s.length > 6000) throw new Error('Das ist kein D2-Nexus-Loadout-Code.');
    let d;
    try { d = JSON.parse(Buffer.from(s.slice(CODE_PREFIX.length), 'base64url').toString('utf8')); } catch (e) { throw new Error('Der Loadout-Code ist beschädigt.'); }
    if (!d || typeof d !== 'object' || !Array.isArray(d.i)) throw new Error('Der Loadout-Code ist beschädigt.');
    return {
        name: String(d.n || 'Loadout').slice(0, 60), classType: [0, 1, 2, 3].includes(Number(d.c)) ? Number(d.c) : 3, notes: String(d.no || '').slice(0, 500),
        items: d.i.filter(x => Array.isArray(x) && /^\d{1,10}$/.test(String(x[1]))).slice(0, 20).map(x => ({ id: /^\d{1,20}$/.test(String(x[0])) ? String(x[0]) : '', hash: Number(x[1]), bucket: Number(x[2]) || 0 }))
    };
}
/** Teile eines (fremden) Loadouts im eigenen Inventar finden: gleiche ID, sonst stärkstes Exemplar mit gleichem Hash */
function matchLoadout(decoded, invItems) {
    const used = new Set(), items = [], missing = [];
    for (const x of decoded.items) {
        let it = x.id && invItems.find(i => i.id === x.id);
        if (!it) it = invItems.filter(i => i.id && i.hash === x.hash && !used.has(i.id)).sort((a, b) => (b.power || 0) - (a.power || 0))[0];
        if (it) { used.add(it.id); items.push({ id: it.id, hash: it.hash, name: it.name, icon: it.icon, bucket: it.bucket }); } else missing.push(x.hash);
    }
    return { items, missing };
}

/* ---------- 19. Loadout-Schutz & -Prüfung ---------- */
function loadoutUsage(loadouts) {
    const m = {};
    for (const l of loadouts) for (const i of l.items || []) (m[i.id] = m[i.id] || []).push(l.name);
    return m;
}
function loadoutCheck(loadouts, invItems) {
    const byId = new Map(invItems.filter(i => i.id).map(i => [i.id, i]));
    return loadouts.map(l => {
        const missing = (l.items || []).filter(i => !byId.has(i.id)).map(i => i.name || String(i.hash));
        const elsewhere = (l.items || []).filter(i => byId.has(i.id) && byId.get(i.id).owner === 'vault').length;
        return { id: l.id, missing, inVault: elsewhere, ok: !missing.length };
    });
}

/* ---------- 20. CSV ---------- */
/** CSV mit Semikolon (Excel-DE), BOM, Formel-Schutz für Zellen, die mit = + - @ beginnen */
function toCsv(rows) {
    const q = v => { const s = String(v === undefined || v === null ? '' : v); return /[";\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"' : s; };
    return '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n');
}
function activitiesCsv(acts) {
    const head = ['Datum', 'Aktivität', 'Modus', 'Dauer (min)', 'Kills', 'Tode', 'Assists', 'K/T', 'Abgeschlossen', 'Platzierung', 'ID'];
    return toCsv([head, ...acts.map(a => [a.date, a.name, MODE_NAMES[a.mode] || a.mode, Math.round((a.seconds || 0) / 60), a.kills, a.deaths, a.assists, a.kd ? Number(a.kd).toFixed(2) : '0', a.completed ? 'ja' : 'nein', a.standing || '', a.id])]);
}

/* ---------- 21. Höchstes Licht je Fach ---------- */
function maxPower(invItems, chars) {
    return chars.map(c => {
        const slots = GEAR_SLOTS.map(b => {
            const best = invItems.filter(i => i.bucket === b && i.power && i.id && (WEAPON_BUCKETS.includes(b) || i.classType === c.classType || i.classType === 3))
                .sort((x, y) => y.power - x.power)[0];
            return { bucket: b, id: best ? best.id : '', hash: best ? best.hash : 0, tier: best ? best.tier : 0, name: best ? best.name : '', icon: best ? best.icon : '', power: best ? best.power : 0, owner: best ? best.owner : '' };
        });
        const filled = slots.filter(s => s.power);
        const avg = filled.length === slots.length ? filled.reduce((s, x) => s + x.power, 0) / slots.length : 0;
        const low = filled.length ? Math.min(...filled.map(s => s.power)) : 0;
        return { id: c.id, className: c.className, classType: c.classType, light: c.light, slots, avg: Math.floor(avg * 100) / 100, base: Math.floor(avg),
            lowest: slots.filter(s => s.power && s.power === low).map(s => s.bucket), complete: filled.length === slots.length };
    });
}

module.exports = {
    stateFns, exoticsOverview, collectionGaps, nearRecords, compareItems, perkSearch, vaultStats, badRolls, postmasterSummary,
    activitySummary, weaponUsage, markVendorSales, reputations, pursuits, taggedItems, encodeLoadout, decodeLoadout, matchLoadout,
    loadoutUsage, loadoutCheck, toCsv, activitiesCsv, maxPower, MODE_NAMES, PURSUITS, VAULT_SIZE, POSTMASTER_SIZE, GEAR_SLOTS
};

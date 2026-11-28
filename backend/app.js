'use strict';
/*
 * D2 Nexus – Backend. Die Oberfläche ruft nur die Methoden aus METHODS auf (über IPC), nichts anderes.
 */
const crypto = require('crypto');
const path = require('path');
const { Bungie, BungieError } = require('./bungie');
const { Manifest } = require('./manifest');
const { D2, ARMOR_BUCKETS, ARMOR_STATS, B } = require('./d2');
const { optimize } = require('./optimizer');
const { Updater } = require('./updater');
const builtin = require('./builtin');
const { Social } = require('./social');
const { GodRolls } = require('./godroll');
const { GnAccount } = require('./gnaccount');
const { Plugins } = require('./plugins');
const { Market } = require('./market');
const I = require('./insights');

const VERSION = require('../package.json').version;
const THEMES = ['nexus', 'solar', 'arc', 'void', 'stasis', 'strand', 'prism', 'warm'];
const DEFAULT_REDIRECT = 'https://ghostnode-labs.dev/d2-callback';
const TAGS = ['favorit', 'behalten', 'pvp', 'pve', 'zerlegen', 'archiv'];

class D2NexusApp {
    /**
     * @param {object} o
     * @param {string} o.dataDir
     * @param {import('./store').Store} o.store
     * @param {Function} [o.fetch]
     * @param {Function} [o.log]
     */
    constructor({ dataDir, store, fetch, log = () => {}, host = {} }) {
        this.store = store; this.log = log; this.pendingState = null; this.host = host;
        this.builtin = builtin.load();
        this.updater = new Updater({ store, fetch, host });
        this.bungie = new Bungie({
            config: () => this.config(),
            tokens: { get: () => this.store.secret('tokens'), set: t => this.store.setSecret('tokens', t) },
            fetch
        });
        this.dataDir = dataDir;
        this.manifest = new Manifest({ bungie: this.bungie, dir: path.join(dataDir, 'manifest'), lang: this.store.get('lang', 'de'), log });
        this.d2 = new D2({ bungie: this.bungie, manifest: this.manifest, store });
        this.social = new Social({ app: this, fetch });
        this.godrolls = new GodRolls({ store, dir: path.join(dataDir, 'godrolls'), fetch, log });
        // GhostNode-Konto (gemeinsam mit VRC Nexus) – Anmeldung im Browser, Token verschlüsselt gespeichert
        this.gn = new GnAccount({
            base: () => (this.builtin && this.builtin.broker ? this.builtin.broker.replace(/\/d2auth\.php.*$/, '') : this.store.get('gnBase', '') || 'https://ghostnode-labs.dev'),
            get: k => this.store.get(k, null), set: (k, v) => this.store.set(k, v),
            crypt: { encrypt: s2 => { if (!this.store.encrypt) throw new Error('Sicherer Speicher ist auf diesem System nicht verfügbar.'); return this.store.encrypt(s2); }, decrypt: s2 => this.store.decrypt(s2) },
            openUrl: u => { if (this.host.openUrl) this.host.openUrl(u); }, fetch, app: 'd2'
        });
        this.plugins = new Plugins(this);
        this.market = new Market(this, { fetch });
    }

    /** eigene Bungie-App (Erweitert) oder die eingebaute GhostNode-App */
    useOwn() { return !this.builtin || !!this.store.get('ownApp', false); }
    config() {
        if (!this.useOwn()) return { apiKey: this.builtin.apiKey, clientId: this.builtin.clientId, clientSecret: '', broker: this.builtin.broker, redirect: this.builtin.redirect || DEFAULT_REDIRECT, builtin: true };
        return {
            apiKey: this.store.get('apiKey', '') || process.env.D2N_API_KEY || '',
            clientId: this.store.get('clientId', '') || process.env.D2N_CLIENT_ID || '',
            clientSecret: (this.store.secret('clientSecret') || '') || process.env.D2N_CLIENT_SECRET || '',
            broker: '', redirect: this.store.get('redirect', '') || DEFAULT_REDIRECT, builtin: false
        };
    }

    /* ---------- Einstellungen ---------- */
    settings() {
        const c = this.config();
        const own = this.store;
        return {
            hasBuiltin: !!this.builtin, ownApp: this.useOwn(), ownApiKey: own.get('apiKey', '') ? own.get('apiKey').slice(0, 4) + '…' + own.get('apiKey').slice(-4) : '', ownClientId: own.get('clientId', ''), ownHasSecret: !!own.secret('clientSecret'), ownRedirect: own.get('redirect', '') || DEFAULT_REDIRECT,
            version: VERSION, apiKey: c.apiKey ? c.apiKey.slice(0, 4) + '…' + c.apiKey.slice(-4) : '', hasApiKey: !!c.apiKey,
            clientId: c.clientId, hasSecret: !!c.clientSecret, redirect: c.redirect, lang: this.manifest.lang,
            loggedIn: this.bungie.loggedIn(), notify: { daily: false, post: false, ...this.store.get('notify', { xur: true, reset: true, clan: false }) },
            theme: THEMES.includes(this.store.get('theme', 'nexus')) ? this.store.get('theme', 'nexus') : 'nexus', startPage: this.store.get('startPage', 'home'),
            system: this.system(), update: this.updater.status()
        };
    }
    saveSettings(s = {}) {
        if (typeof s.apiKey === 'string' && s.apiKey && !s.apiKey.includes('…')) {
            if (!/^[a-f0-9]{32}$/i.test(s.apiKey.trim())) throw new BungieError('Der API-Key sieht falsch aus (32 Zeichen, 0-9 und a-f).', 'bad');
            this.store.set('apiKey', s.apiKey.trim());
        }
        if (typeof s.clientId === 'string') { if (s.clientId && !/^\d{1,10}$/.test(s.clientId.trim())) throw new BungieError('Die OAuth-Client-ID ist eine Zahl.', 'bad'); this.store.set('clientId', s.clientId.trim()); }
        if (typeof s.clientSecret === 'string' && s.clientSecret.trim()) this.store.setSecret('clientSecret', s.clientSecret.trim());
        if (s.clearSecret) this.store.setSecret('clientSecret', null);
        if (typeof s.ownApp === 'boolean' && s.ownApp !== this.useOwn()) {
            // Wechsel der Bungie-App: alte Anmeldung passt nicht mehr
            this.store.set('ownApp', s.ownApp); this.bungie.logout(); this.d2.resetSession();
        }
        if (typeof s.redirect === 'string') { const r = s.redirect.trim(); if (r && !/^https:\/\/[^\s]+$/.test(r)) throw new BungieError('Die Weiterleitungs-URL muss mit https:// beginnen.', 'bad'); this.store.set('redirect', r || null); }
        if (typeof s.lang === 'string') { this.manifest.setLang(s.lang); this.store.set('lang', this.manifest.lang); }
        if (s.notify && typeof s.notify === 'object') this.store.set('notify', { xur: !!s.notify.xur, reset: !!s.notify.reset, clan: !!s.notify.clan, friends: !!s.notify.friends, daily: !!s.notify.daily, post: !!s.notify.post });
        if (typeof s.theme === 'string' && THEMES.includes(s.theme)) this.store.set('theme', s.theme);
        if (typeof s.startPage === 'string') this.store.set('startPage', s.startPage.slice(0, 20));
        return this.settings();
    }

    /* ---------- System (wie bei VRC Nexus) ---------- */
    system() {
        return {
            autostart: !!this.store.get('sys.autostart', false), tray: this.store.get('sys.tray', true) !== false, startMin: !!this.store.get('sys.startMin', false),
            hover: this.store.get('sys.hover', true) !== false, hoverDelay: Math.min(1500, Math.max(0, Number(this.store.get('sys.hoverDelay', 250)) || 0)),
            refresh: Math.min(30, Math.max(0, Number(this.store.get('sys.refresh', 0)) || 0)), dataDir: this.dataDir || ''
        };
    }
    saveSystem(o = {}) {
        for (const k of ['autostart', 'tray', 'startMin', 'hover']) if (typeof o[k] === 'boolean') this.store.set('sys.' + k, o[k]);
        if (o.hoverDelay !== undefined) this.store.set('sys.hoverDelay', Math.min(1500, Math.max(0, Number(o.hoverDelay) || 0)));
        if (o.refresh !== undefined) this.store.set('sys.refresh', Math.min(30, Math.max(0, Number(o.refresh) || 0)));
        if (this.host.applySystem) this.host.applySystem(this.system());
        return this.system();
    }

    /* ---------- Anmeldung ---------- */
    loginStart() {
        const c = this.config();
        if (!c.apiKey || !c.clientId) throw new BungieError('Zuerst API-Key und OAuth-Client-ID unter Einstellungen eintragen.', 'config');
        this.pendingState = crypto.randomBytes(16).toString('hex');
        return { url: this.bungie.authorizeUrl(this.pendingState), redirect: c.redirect, state: this.pendingState };
    }
    /** wird vom Hauptprozess mit der abgefangenen Weiterleitungs-URL aufgerufen */
    async loginFinish(url) {
        const u = new URL(url);
        const code = u.searchParams.get('code'), state = u.searchParams.get('state');
        if (!this.pendingState || state !== this.pendingState) throw new BungieError('Anmeldung abgebrochen (ungültiger Status) – bitte erneut versuchen.', 'auth');
        this.pendingState = null;
        if (!code) throw new BungieError('Bungie hat keine Freigabe erteilt.', 'auth');
        await this.bungie.exchangeCode(code);
        this.d2.resetSession();
        return this.d2.me(true);
    }
    logout() { this.bungie.logout(); this.d2.resetSession(); return { ok: true }; }

    /* ---------- eigene Loadouts (lokal) ---------- */
    loadouts() { return this.store.get('loadouts', []); }
    saveLoadout(l) {
        const list = this.loadouts();
        const clean = {
            id: l.id && /^[a-f0-9]{12}$/.test(l.id) ? l.id : crypto.randomBytes(6).toString('hex'),
            name: String(l.name || 'Loadout').slice(0, 60), classType: [0, 1, 2, 3].includes(Number(l.classType)) ? Number(l.classType) : 3,
            items: (Array.isArray(l.items) ? l.items : []).filter(x => /^\d{1,20}$/.test(String(x.id))).slice(0, 20).map(x => ({ id: String(x.id), hash: Number(x.hash) || 0, name: String(x.name || '').slice(0, 80), icon: String(x.icon || '').slice(0, 200), bucket: Number(x.bucket) || 0 })),
            notes: String(l.notes || '').slice(0, 500), updated: new Date().toISOString()
        };
        const i = list.findIndex(x => x.id === clean.id);
        if (i >= 0) list[i] = clean; else list.push(clean);
        this.store.set('loadouts', list);
        return clean;
    }
    deleteLoadout(id) { this.store.set('loadouts', this.loadouts().filter(x => x.id !== id)); return { ok: true }; }
    async loadoutFromEquipped(characterId, name) {
        const inv = await this.d2.inventory(true);
        const chars = await this.d2.characters();
        const c = chars.characters.find(x => x.id === characterId);
        if (!c) throw new BungieError('Unbekannter Charakter.', 'bad');
        const keep = [B.kinetic, B.energy, B.power, ...ARMOR_BUCKETS, B.subclass, B.ghost];
        const items = inv.items.filter(i => i.owner === characterId && i.equipped && keep.includes(i.bucket));
        return this.saveLoadout({ name: name || (c.className + ' ' + new Date().toLocaleDateString('de-DE')), classType: c.classType, items });
    }
    async applyLoadout(id, characterId) {
        const l = this.loadouts().find(x => x.id === id);
        if (!l) throw new BungieError('Loadout nicht gefunden.', 'notfound');
        const inv = await this.d2.inventory(true);
        const have = new Set(inv.items.map(i => i.id));
        const ids = l.items.map(i => i.id).filter(i => have.has(i));
        const missing = l.items.filter(i => !have.has(i.id)).map(i => i.name);
        const r = ids.length ? await this.d2.equipMany(ids, characterId) : { results: [] };
        return { ...r, missing };
    }

    /* ---------- Tags & Notizen ---------- */
    tags() { return { tags: this.store.get('tags', {}), notes: this.store.get('notes', {}), list: TAGS }; }
    setTag(itemId, tag) {
        if (!/^\d{1,20}$/.test(String(itemId))) throw new BungieError('Ungültiger Gegenstand.', 'bad');
        const t = { ...this.store.get('tags', {}) };
        if (tag && TAGS.includes(tag)) t[itemId] = tag; else delete t[itemId];
        this.store.set('tags', t); return { ok: true };
    }
    setNote(itemId, note) {
        if (!/^\d{1,20}$/.test(String(itemId))) throw new BungieError('Ungültiger Gegenstand.', 'bad');
        const n = { ...this.store.get('notes', {}) };
        if (note && String(note).trim()) n[itemId] = String(note).trim().slice(0, 300); else delete n[itemId];
        this.store.set('notes', n); return { ok: true };
    }

    /* ---------- Wochen-Checkliste (leert sich beim Reset) ---------- */
    checklist() {
        const c = this.store.get('checklist', null) || { items: [
            { id: 'a1', text: 'Raid der Woche' }, { id: 'a2', text: 'Dungeon der Woche' }, { id: 'a3', text: 'Dämmerung (Nightfall)' },
            { id: 'a4', text: 'Schmelztiegel-Belohnung' }, { id: 'a5', text: 'Xûr besuchen' }, { id: 'a6', text: 'Saison-Herausforderungen' }], done: {} };
        const week = this.d2.nextReset();
        return { items: c.items, done: c.done[week] || [], week };
    }
    saveChecklist({ items, toggle } = {}) {
        const c = this.store.get('checklist', null) || { items: this.checklist().items, done: {} };
        if (Array.isArray(items)) c.items = items.slice(0, 40).map((x, i) => ({ id: /^[a-z0-9]{1,12}$/.test(x.id) ? x.id : 'c' + Date.now().toString(36) + i, text: String(x.text || '').trim().slice(0, 80) })).filter(x => x.text);
        if (toggle) {
            const week = this.d2.nextReset();
            const d = new Set(c.done[week] || []);
            if (d.has(toggle)) d.delete(toggle); else d.add(toggle);
            c.done = { [week]: [...d] };   // alte Wochen fallen weg
        }
        this.store.set('checklist', c);
        return this.checklist();
    }

    /* ---------- Inventar als CSV ---------- */
    async exportCsv() {
        const inv = await this.d2.inventory();
        const chars = (await this.d2.characters()).characters;
        const owner = o => o === 'vault' ? 'Tresor' : (chars.find(c => c.id === o) || {}).className || o;
        const q = v => { const s = String(v === undefined || v === null ? '' : v); return /[";\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"' : s; };
        const head = ['Name', 'Typ', 'Seltenheit', 'Licht', 'Ort', 'Ausgerüstet', 'Gesperrt', 'Meisterwerk', 'Werte-Summe', 'Tag', 'Notiz', 'Perks', 'ID'];
        const tags = this.store.get('tags', {}), notes = this.store.get('notes', {});
        const rows = inv.items.filter(i => i.id).map(i => [i.name, i.type, i.tierName, i.power || '', owner(i.owner), i.equipped ? 'ja' : '', i.locked ? 'ja' : '', i.masterwork ? 'ja' : '', i.total === undefined ? '' : i.total, tags[i.id] || '', notes[i.id] || '', (i.perks || []).map(p => p.name).join(', '), i.id]);
        return '\ufeff' + [head, ...rows].map(r => r.map(q).join(';')).join('\r\n');
    }

    /** Bild von bungie.net als data:-URL (für die Hüter-Karte – Canvas darf fremde Bilder sonst nicht exportieren) */
    async imageData(p) {
        if (!/^\/[\w\-./%]+\.(png|jpe?g|webp)$/i.test(String(p || ''))) throw new BungieError('Ungültiger Bildpfad.', 'bad');
        const r = await (this.bungie.fetch)('https://www.bungie.net' + p, {});
        if (!r.ok) throw new BungieError('Bild nicht geladen.', 'http');
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 4 * 1024 * 1024) throw new BungieError('Bild zu groß.', 'bad');
        const type = /\.png$/i.test(p) ? 'image/png' : /\.webp$/i.test(p) ? 'image/webp' : 'image/jpeg';
        return 'data:' + type + ';base64,' + buf.toString('base64');
    }

    /** Inventar mit God-Roll-/Guter-Roll-Markierung */
    async inventory(force = false) {
        const inv = await this.d2.inventory(force);
        try { await this.godrolls.load(); } catch (e) { /* ohne Liste: nur Lieblings-Perks & Rüstung */ }
        const items = await this.manifest.table('DestinyInventoryItemLiteDefinition');
        this.godrolls.mark(inv.items, items);
        return inv;
    }
    /** Perk-Optionen einer Waffe mit Namen (für die Anzeige „gewürfelt“) */
    async rolledPerks(itemId) {
        const inv = await this.d2.inventory();
        const it = inv.items.find(i => i.id === String(itemId));
        if (!it || !it.rolled) return { perks: [] };
        const items = await this.manifest.table('DestinyInventoryItemLiteDefinition');
        const fav = new Set(this.godrolls.cfg().fav.map(x => x.toLowerCase()));
        return { perks: it.rolled.map(h => items[h] ? { hash: h, name: items[h].n, icon: items[h].i, cat: items[h].pc || '', fav: fav.has(String(items[h].n).toLowerCase()) } : null)
            .filter(p => p && p.name && /frames|barrels|magazines|traits|origins|scopes|tubes|bowstrings|arrows|blades|guards|batteries|stocks|grips|intrinsics/i.test(p.cat || 'traits')) };
    }

    /* ---------- Optimierer ---------- */
    async optimize(o = {}) {
        const inv = await this.d2.inventory();
        const classType = Number(o.classType);
        const slots = ARMOR_BUCKETS.map(b => inv.items.filter(i => i.bucket === b && i.stats && (i.classType === classType || i.classType === 3) && (!o.onlyCharacter || i.owner === o.onlyCharacter || i.owner === 'vault'))
            .map(i => ({ id: i.id, hash: i.hash, exotic: i.exotic, v: ARMOR_STATS.map(h => i.stats[h] || 0) })));
        const r = optimize(slots, {
            min: Array.isArray(o.min) ? o.min.map(x => Math.max(0, Number(x) || 0)) : undefined,
            weight: Array.isArray(o.weight) ? o.weight.map(x => Math.max(0, Number(x) || 0)) : undefined,
            cap: Number(o.cap) || 200, bonus: Number(o.bonus) || 0,
            exotic: o.exotic === -1 || o.exotic === '-1' ? -1 : (Number(o.exotic) || null), limit: 30
        });
        const byId = new Map(inv.items.map(i => [i.id, i]));
        r.results = r.results.map(x => ({ ...x, items: x.items.map(id => { const i = byId.get(id); return { id, name: i.name, icon: i.icon, exotic: i.exotic, owner: i.owner, bucket: i.bucket, stats: ARMOR_STATS.map(h => i.stats[h] || 0) }; }) }));
        r.exotics = [...new Map(inv.items.filter(i => i.exotic && ARMOR_BUCKETS.includes(i.bucket) && (i.classType === classType)).map(i => [i.hash, { hash: i.hash, name: i.name, icon: i.icon }])).values()];
        r.statNames = inv.statNames; r.armorStats = ARMOR_STATS;
        return r;
    }

    /* ---------- Übersicht (Startseite) ---------- */
    async home() {
        const out = { loggedIn: this.bungie.loggedIn() };
        const jobs = [
            ['milestones', () => this.d2.milestones()],
            ['news', () => this.d2.news(0)],
            ['alerts', () => this.d2.alerts()]
        ];
        if (out.loggedIn) jobs.push(['profile', () => this.d2.characters(true)], ['season', () => this.d2.season()]);
        await Promise.all(jobs.map(async ([k, f]) => { try { out[k] = await f(); } catch (e) { out[k] = { error: e.message }; } }));
        return out;
    }

    /** Xûr: öffentliche Händler, Vendor-Hash 2190858386 */
    /** Waffen-/Rüstungs-Popup: Daten + empfohlene Rolls (God-Roll-Liste) + eigene Exemplare */
    async itemFull(hash, inst) {
        if (!/^\d{1,10}$/.test(String(hash))) throw new Error('Ungültiger Gegenstand.');
        const i = inst && typeof inst === 'object' ? { iid: /^\d{1,20}$/.test(String(inst.iid || '')) ? String(inst.iid) : '', t: Number(inst.t) || 0, mid: /^\d{1,20}$/.test(String(inst.mid || '')) ? String(inst.mid) : '' } : {};
        const r = await this.d2.itemCore(Number(hash), i);
        if (r.weapon) {
            try { await this.godrolls.load(); } catch (e) { /* ohne Liste */ }
            const rec = this.godrolls.recommended(r.hash);
            const items = await this.d2.m.table('DestinyInventoryItemLiteDefinition');
            const nm = h => (items[h] && items[h].n || '').toLowerCase();
            const want = new Set(rec.flatMap(x => x.perks.map(nm)).filter(Boolean));
            for (const c of r.columns) for (const p of c.perks) p.god = want.has(p.name.toLowerCase());
            r.recommended = rec.slice(0, 6).map(x => ({ perks: x.perks.map(h => items[h] && items[h].n).filter(Boolean), notes: x.notes.slice(0, 300) }));
            const fav = new Set(this.godrolls.cfg().fav.map(x => x.toLowerCase()));
            for (const c of r.columns) for (const p of c.perks) p.fav = fav.has(p.name.toLowerCase());
            if (r.own.length && rec.length) for (const o of r.own) {
                const have = new Set((o.rolled.length ? o.rolled : o.perks).map(nm));
                let best = 0; for (const x of rec) { const w = x.perks.map(nm).filter(Boolean); if (w.length) best = Math.max(best, w.filter(n => have.has(n)).length / w.length); }
                o.match = Math.round(best * 100);
            }
        }
        for (const o of r.own) delete o.rolled;
        return r;
    }
    async xur() {
        const v = await this.markSales(await this.d2.publicVendors());
        const x = v.vendors.find(x => x.hash === 2190858386);
        return { here: !!(x && x.sales.length), vendor: x || null };
    }

    /* ---------- 0.10: Auswertungen (Logik in insights.js) ---------- */
    /** Sammlungs-Status als Funktion (null ohne Anmeldung oder bei Fehler) */
    async colFn() {
        if (!this.bungie.loggedIn()) return null;
        try { return I.stateFns(await this.d2.recordsRaw()).col; } catch (e) { return null; }
    }
    /** Händler-Angebote markieren: „neu für dich“ (nicht in der Sammlung) und „hast du schon“ */
    async markSales(result) {
        const col = await this.colFn();
        const defs = await this.manifest.table('DestinyInventoryItemLiteDefinition');
        let owned = new Set();
        if (this.bungie.loggedIn()) { try { owned = new Set((await this.d2.inventory()).items.map(i => i.hash)); } catch (e) { /* ohne Inventar */ } }
        return I.markVendorSales(result, defs, col, owned);
    }
    async vendors(cid) { return this.markSales(await this.d2.vendors(cid)); }
    async exotics() {
        const [defs, inv, col] = await Promise.all([this.manifest.table('DestinyInventoryItemLiteDefinition'), this.d2.inventory(), this.colFn()]);
        return I.exoticsOverview(defs, inv.items, col);
    }
    async collectionGaps(o = {}) {
        const r = await this.d2.recordsRaw();
        const [cols, defs] = await Promise.all([this.manifest.table('DestinyCollectibleDefinition'), this.manifest.table('DestinyInventoryItemLiteDefinition')]);
        const kind = ['all', 'weapon', 'armor', 'exotic'].includes(o.kind) ? o.kind : 'all';
        return I.collectionGaps(cols, defs, I.stateFns(r).col, { q: String(o.q || '').slice(0, 60), kind, limit: 400 });
    }
    async nearRecords(o = {}) {
        const r = await this.d2.recordsRaw(!!o.force);
        const [recs, objs] = await Promise.all([this.manifest.table('DestinyRecordDefinition'), this.manifest.table('DestinyObjectiveDefinition')]);
        const min = Math.min(0.99, Math.max(0.1, Number(o.min) || 0.6));
        return I.nearRecords(recs, objs, I.stateFns(r).allRecords(), { min, limit: 80 });
    }
    /** refs: [{ id }] eigene Exemplare oder [{ hash }] aus der Datenbank – höchstens 4 */
    async compare(refs = []) {
        const list = (Array.isArray(refs) ? refs : []).slice(0, 4);
        if (!list.length) return { items: [], rows: [] };
        const [defs, statDefs] = await Promise.all([this.manifest.table('DestinyInventoryItemLiteDefinition'), this.manifest.table('DestinyStatDefinition')]);
        const inv = list.some(r => r && r.id) && this.bungie.loggedIn() ? await this.d2.inventory() : { items: [] };
        const items = list.map(r => {
            if (r && /^\d{1,20}$/.test(String(r.id || ''))) { const i = inv.items.find(x => x.id === String(r.id)); if (i) return i; }
            const h = Number(r && r.hash); const d = defs[h];
            return d ? { hash: h, name: d.n, icon: d.i, type: d.t, stats: d.stats || {} } : null;
        }).filter(Boolean);
        return I.compareItems(items, statDefs);
    }
    async perkSearch(q) {
        const [inv, defs] = await Promise.all([this.d2.inventory(), this.manifest.table('DestinyInventoryItemLiteDefinition')]);
        return I.perkSearch(inv.items, defs, String(q || '').slice(0, 40));
    }
    async vaultStats() {
        const inv = await this.d2.inventory();
        return I.vaultStats(inv.items, await this.manifest.table('DestinyInventoryBucketDefinition').catch(() => ({})));
    }
    async badRolls() {
        const inv = await this.inventory();
        const has = h => !!(this.godrolls.map && this.godrolls.map.has(String(h)));
        return { enabled: !!this.godrolls.map, items: I.badRolls(inv.items, has, { tags: this.store.get('tags', {}), protectedIds: new Set(Object.keys(I.loadoutUsage(this.loadouts()))) }) };
    }
    async postmaster() {
        const [inv, ch] = await Promise.all([this.d2.inventory(), this.d2.characters()]);
        return { characters: I.postmasterSummary(inv.items, ch.characters) };
    }
    async maxPower() {
        const [inv, ch] = await Promise.all([this.d2.inventory(), this.d2.characters()]);
        return { characters: I.maxPower(inv.items, ch.characters) };
    }
    async activitySummary(cid, o = {}) {
        const acts = await this.d2.activityHistory(cid ? String(cid) : '', { mode: Number(o.mode) || 0, count: Math.min(250, Number(o.count) || 100) });
        return { ...I.activitySummary(acts, this.d2.nextReset()), count: acts.length };
    }
    async exportActivitiesCsv(cid, o = {}) {
        const acts = await this.d2.activityHistory(cid ? String(cid) : '', { mode: Number(o.mode) || 0, count: Math.min(250, Number(o.count) || 250) });
        return I.activitiesCsv(acts);
    }
    async weaponUsage() {
        const [r, defs] = await Promise.all([this.d2.uniqueWeapons(), this.manifest.table('DestinyInventoryItemLiteDefinition')]);
        return I.weaponUsage(r, defs);
    }
    async reputations(cid) {
        const [raw, vdefs, pdefs] = await Promise.all([this.d2.vendorsRaw(cid ? String(cid) : ''), this.manifest.table('DestinyVendorDefinition'), this.manifest.table('DestinyProgressionDefinition')]);
        return { reputations: I.reputations(raw, vdefs, pdefs) };
    }
    async pursuits() {
        const p = await this.d2.rawProfile();
        const [defs, objs, ch] = await Promise.all([this.manifest.table('DestinyInventoryItemLiteDefinition'), this.manifest.table('DestinyObjectiveDefinition'), this.d2.characters()]);
        return { characters: I.pursuits(p, defs, objs, ch.characters) };
    }
    async taggedItems() {
        const inv = await this.d2.inventory();
        return { ...I.taggedItems(inv.items, this.store.get('tags', {}), this.store.get('notes', {})), list: TAGS };
    }
    /** Tags/Notizen von Gegenständen entfernen, die es nicht mehr gibt (zerlegt) */
    async cleanTags() {
        const inv = await this.d2.inventory(true);
        const r = I.taggedItems(inv.items, this.store.get('tags', {}), this.store.get('notes', {}));
        if (!r.orphans.length) return { removed: 0 };
        const t = { ...this.store.get('tags', {}) }, n = { ...this.store.get('notes', {}) };
        for (const id of r.orphans) { delete t[id]; delete n[id]; }
        this.store.set('tags', t); this.store.set('notes', n);
        return { removed: r.orphans.length };
    }
    loadoutCode(id) {
        const l = this.loadouts().find(x => x.id === id);
        if (!l) throw new BungieError('Loadout nicht gefunden.', 'notfound');
        return { code: I.encodeLoadout(l) };
    }
    async importLoadout(code) {
        const d = I.decodeLoadout(code);
        const inv = await this.d2.inventory();
        const m = I.matchLoadout(d, inv.items);
        if (!m.items.length) throw new BungieError('Keiner der Gegenstände aus dem Code ist in deinem Inventar.', 'bad');
        const defs = await this.manifest.table('DestinyInventoryItemLiteDefinition');
        const saved = this.saveLoadout({ name: d.name, classType: d.classType, notes: d.notes, items: m.items });
        return { loadout: saved, missing: m.missing.map(h => (defs[h] && defs[h].n) || String(h)) };
    }
    async loadoutCheck() {
        const inv = await this.d2.inventory();
        const list = this.loadouts();
        return { check: I.loadoutCheck(list, inv.items), usage: I.loadoutUsage(list) };
    }
}

/** erlaubte Aufrufe aus der Oberfläche: Name → (app, args) => Promise */
const METHODS = Object.assign(Object.create(null), {
    settings: a => a.settings(),
    saveSettings: (a, s) => a.saveSettings(s),
    loginStart: a => a.loginStart(),
    logout: a => a.logout(),
    me: a => a.d2.me(),
    chooseMembership: (a, id) => a.d2.chooseMembership(id),
    home: a => a.home(),
    characters: (a, force) => a.d2.characters(!!force),
    inventory: (a, force) => a.inventory(!!force),
    move: (a, id, target, equip) => a.d2.move(String(id), String(target), { equip: !!equip }),
    equip: (a, id, cid) => a.d2.equip(String(id), String(cid)),
    lock: (a, id, state) => a.d2.lock(String(id), !!state),
    track: (a, id, state) => a.d2.track(String(id), !!state),
    pullPostmaster: (a, cid) => a.d2.pullPostmaster(String(cid)),
    plugOptions: (a, id) => a.d2.plugOptions(String(id)),
    insertPlug: (a, id, idx, hash) => a.d2.insertPlug(String(id), idx, hash),
    itemDetail: (a, h) => a.d2.itemDetail(h),
    loadouts: a => a.loadouts(),
    saveLoadout: (a, l) => a.saveLoadout(l || {}),
    deleteLoadout: (a, id) => a.deleteLoadout(String(id)),
    loadoutFromEquipped: (a, cid, name) => a.loadoutFromEquipped(String(cid), name),
    applyLoadout: (a, id, cid) => a.applyLoadout(String(id), String(cid)),
    gameLoadouts: a => a.d2.gameLoadouts(),
    gameLoadoutEquip: (a, cid, i) => a.d2.gameLoadoutEquip(String(cid), i),
    gameLoadoutSnapshot: (a, cid, i, ids) => a.d2.gameLoadoutSnapshot(String(cid), i, ids || {}),
    gameLoadoutClear: (a, cid, i) => a.d2.gameLoadoutClear(String(cid), i),
    gameLoadoutRename: (a, cid, i, ids) => a.d2.gameLoadoutRename(String(cid), i, ids || {}),
    tags: a => a.tags(),
    setTag: (a, id, t) => a.setTag(id, t),
    setNote: (a, id, n) => a.setNote(id, n),
    optimize: (a, o) => a.optimize(o || {}),
    vendors: (a, cid) => a.vendors(cid ? String(cid) : ''),
    publicVendors: a => a.d2.publicVendors(),
    xur: a => a.xur(),
    milestones: a => a.d2.milestones(),
    records: a => a.d2.records(),
    node: (a, h) => a.d2.node(Number(h)),
    clan: a => a.d2.clan(),
    friends: a => a.d2.friends(),
    searchPlayer: (a, q) => a.d2.searchPlayer(q),
    playerActivity: (a, t, id) => a.d2.playerActivity(t, String(id)),
    playerProfile: (a, t, id) => { if (!/^\d{1,20}$/.test(String(id)) || !(Number(t) > 0 && Number(t) < 300)) throw new Error('Ungültiger Spieler.'); return a.d2.playerProfile(Number(t), String(id)); },
    playerEmblem: (a, t, id) => { if (!/^\d{1,20}$/.test(String(id)) || !(Number(t) > 0 && Number(t) < 300)) throw new Error('Ungültiger Spieler.'); return a.d2.playerEmblem(Number(t), String(id)); },
    activities: (a, cid, o) => a.d2.activities(cid ? String(cid) : '', o || {}),
    pgcr: (a, id) => a.d2.pgcr(String(id)),
    stats: a => a.d2.stats(),
    season: a => a.d2.season(),
    news: (a, p) => a.d2.news(p),
    alerts: a => a.d2.alerts(),
    completions: a => a.d2.completions(),
    randomLoadout: (a, cid, o) => a.d2.randomLoadout(String(cid), { armor: !(o && o.armor === false) }),
    checklist: a => a.checklist(),
    saveChecklist: (a, o) => a.saveChecklist(o || {}),
    exportCsv: a => a.exportCsv(),
    imageData: (a, p) => a.imageData(p),
    system: a => a.system(),
    saveSystem: (a, o) => a.saveSystem(o || {}),
    updateStatus: a => a.updater.status(),
    updateCheck: a => a.updater.check(),
    updateInstall: a => a.updater.install(),
    updateCfg: (a, o) => a.updater.setCfg(o || {}),
    people: a => a.social.people(),
    chatMe: a => a.social.chatMe(),
    chatChans: a => a.social.chans(),
    chatMessages: (a, chan, after) => a.social.messages(String(chan), after),
    chatSend: (a, target, text) => a.social.send(String(target), String(text || '')),
    chatAdmin: (a, op, params) => a.social.admin(String(op), params || {}),
    gnStatus: a => a.gn.status(),
    gnLogin: a => a.gn.login({ admin: true }),
    gnLogout: a => a.gn.logout(),
    gnRefresh: async a => { await a.gn.refresh(); return a.gn.status(); },
    plug: (a, act, input) => a.plugins.action(String(act), input && typeof input === 'object' ? input : {}),
    marketList: (a, force) => a.market.list(!!force),
    marketGet: (a, id) => a.market.get(String(id)),
    marketRelearn: a => a.market.relearn(),
    godStatus: a => a.godrolls.status(),
    itemFull: (a, hash, inst) => a.itemFull(hash, inst),
    itemSearch: (a, q, f) => a.d2.itemSearch(String(q || '').slice(0, 60), f && typeof f === 'object' ? f : {}),
    godCfg: (a, o) => a.godrolls.setCfg(o || {}),
    godUpdate: async a => { await a.godrolls.load(true); return a.godrolls.status(); },
    godFav: (a, name) => a.godrolls.toggleFav(name),
    rolledPerks: (a, id) => a.rolledPerks(String(id)),
    exotics: a => a.exotics(),
    collectionGaps: (a, o) => a.collectionGaps(o && typeof o === 'object' ? o : {}),
    nearRecords: (a, o) => a.nearRecords(o && typeof o === 'object' ? o : {}),
    compare: (a, refs) => a.compare(Array.isArray(refs) ? refs.map(r => ({ id: r && r.id ? String(r.id) : '', hash: r && r.hash ? Number(r.hash) : 0 })) : []),
    perkSearch: (a, q) => a.perkSearch(String(q || '')),
    vaultStats: a => a.vaultStats(),
    badRolls: a => a.badRolls(),
    postmaster: a => a.postmaster(),
    maxPower: a => a.maxPower(),
    activitySummary: (a, cid, o) => a.activitySummary(cid ? String(cid) : '', o && typeof o === 'object' ? o : {}),
    exportActivitiesCsv: (a, cid, o) => a.exportActivitiesCsv(cid ? String(cid) : '', o && typeof o === 'object' ? o : {}),
    weaponUsage: a => a.weaponUsage(),
    reputations: (a, cid) => a.reputations(cid ? String(cid) : ''),
    pursuits: a => a.pursuits(),
    taggedItems: a => a.taggedItems(),
    cleanTags: a => a.cleanTags(),
    loadoutCode: (a, id) => a.loadoutCode(String(id)),
    importLoadout: (a, code) => a.importLoadout(String(code || '').slice(0, 6000)),
    loadoutCheck: a => a.loadoutCheck(),
    openDataDir: a => (a.host.openDataDir ? a.host.openDataDir() : null),
    restart: a => (a.host.restart ? a.host.restart() : null)
});

async function call(app, name, args = []) {
    const f = typeof name === 'string' && Object.prototype.hasOwnProperty.call(METHODS, name) ? METHODS[name] : null;
    if (typeof f !== 'function') return { ok: false, error: 'Unbekannte Funktion.' };
    try { return { ok: true, data: await f(app, ...(Array.isArray(args) ? args : [])) }; }
    catch (e) { return { ok: false, error: e.message || String(e), code: e.code === undefined ? null : e.code }; }
}

module.exports = { D2NexusApp, METHODS, call, DEFAULT_REDIRECT };

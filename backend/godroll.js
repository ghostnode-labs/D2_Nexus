'use strict';
/*
 * God-Rolls & gute Rolls.
 * Quelle: offene Community-Wunschliste „voltron“ (github.com/48klocs/dim-wish-list-sources, MIT-Lizenz) – nur die Daten,
 * täglich auf neue Version geprüft und lokal gespeichert. Format je Zeile: dimwishlist:item=<hash>&perks=<hash>,<hash>…[#notes:…]
 * Verglichen wird über Perk-NAMEN, damit verbesserte Perks (eigener Hash, gleicher Name) mitzählen.
 *   ⭐ god  = alle Perks eines empfohlenen Rolls sind gewürfelt
 *   ◆ good = mindestens ¾ eines empfohlenen Rolls, oder ≥ 2 Lieblings-Perks, oder Rüstung unter den besten 15 % je Fach & Klasse
 */
const fs = require('fs');
const path = require('path');

const LISTS = {
    voltron: 'https://raw.githubusercontent.com/48klocs/dim-wish-list-sources/master/voltron.txt',
    choosy: 'https://raw.githubusercontent.com/48klocs/dim-wish-list-sources/master/choosy_voltron.txt'
};
const ANY_ITEM = '-69420';
const WEAPONS = [1498876634, 2465295065, 953998645];
const ARMOR = [3448274439, 3551918588, 14239492, 20886954, 1585787867];

/** Liste lesen → Map<itemHash, [{perks:[hash], notes}]> (+ „für alle Waffen“ unter ANY_ITEM) */
function parse(text) {
    const map = new Map();
    let count = 0;
    for (const line of String(text).split(/\r?\n/)) {
        if (!line.startsWith('dimwishlist:')) continue;
        const m = line.match(/^dimwishlist:item=(-?\d+)(?:&perks=([\d,]+))?(?:#notes:(.*))?$/);
        if (!m || !m[2]) continue;
        const item = m[1];
        if (item.startsWith('-') && item !== ANY_ITEM) continue;   // Müll-Rolls ignorieren
        const perks = m[2].split(',').filter(Boolean).map(Number);
        if (!perks.length) continue;
        if (!map.has(item)) map.set(item, []);
        map.get(item).push({ perks, notes: m[3] ? m[3].slice(0, 300) : '' });
        count++;
    }
    return { map, count };
}

class GodRolls {
    constructor({ store, dir, fetch, log = () => {} }) {
        this.store = store; this.dir = dir; this.fetch = fetch || globalThis.fetch; this.log = log;
        this.map = null; this.count = 0; this.loading = null;
    }
    cfg() {
        const src = this.store.get('gr.source', 'voltron');
        return { enabled: this.store.get('gr.enabled', true) !== false, source: LISTS[src] || src === 'custom' ? src : 'voltron', custom: this.store.get('gr.custom', ''), fav: this.store.get('gr.fav', []) };
    }
    url() { const c = this.cfg(); return c.source === 'custom' ? c.custom : LISTS[c.source]; }
    file() { return path.join(this.dir, 'wishlist-' + this.cfg().source + '.txt'); }
    status() { const c = this.cfg(); const m = this.store.get('gr.meta', {}); return { ...c, url: this.url(), rolls: this.count, items: this.map ? this.map.size : 0, updated: m.updated || null, title: m.title || '', error: m.error || '' }; }
    setCfg(o = {}) {
        if (typeof o.enabled === 'boolean') this.store.set('gr.enabled', o.enabled);
        if (o.source && (LISTS[o.source] || o.source === 'custom')) { this.store.set('gr.source', o.source); this.map = null; }
        if (typeof o.custom === 'string') {
            const u = o.custom.trim();
            if (u && !/^https:\/\/[^\s]+$/.test(u)) throw new Error('Die Listen-Adresse muss mit https:// beginnen.');
            this.store.set('gr.custom', u); if (this.cfg().source === 'custom') this.map = null;
        }
        return this.status();
    }
    toggleFav(name) {
        name = String(name || '').trim().slice(0, 80); if (!name) return this.cfg().fav;
        const f = new Set(this.store.get('gr.fav', []));
        if (f.has(name)) f.delete(name); else f.add(name);
        this.store.set('gr.fav', [...f].slice(0, 200));
        return [...f];
    }

    /** Liste laden: aus der Datei, und höchstens einmal am Tag (oder erzwungen) neu von GitHub */
    async load(force = false) {
        if (!this.cfg().enabled) return null;
        if (this.map && !force) return this.map;
        if (this.loading) return this.loading;
        this.loading = (async () => {
            const meta = this.store.get('gr.meta', {});
            const file = this.file();
            const fresh = meta.source === this.cfg().source && meta.updated && Date.now() - Date.parse(meta.updated) < 86400000;
            let text = null;
            if (!force && fresh && fs.existsSync(file)) text = fs.readFileSync(file, 'utf8');
            if (text === null) {
                const url = this.url();
                try {
                    if (!url) throw new Error('Keine Listen-Adresse.');
                    const headers = { 'User-Agent': 'D2-Nexus' };
                    if (meta.etag && meta.source === this.cfg().source && fs.existsSync(file)) headers['If-None-Match'] = meta.etag;
                    const r = await this.fetch(url, { headers });
                    if (r.status === 304) text = fs.readFileSync(file, 'utf8');
                    else if (!r.ok) throw new Error('HTTP ' + r.status);
                    else {
                        text = await r.text();
                        if (text.length > 80 * 1024 * 1024) throw new Error('Liste zu groß.');
                        fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(file, text);
                    }
                    const title = (String(text).match(/^title:(.*)$/m) || [])[1] || '';
                    this.store.set('gr.meta', { source: this.cfg().source, updated: new Date().toISOString(), etag: r.headers && r.headers.get ? r.headers.get('etag') || '' : '', title: title.trim().slice(0, 120), error: '' });
                } catch (e) {
                    this.store.set('gr.meta', { ...meta, error: 'God-Roll-Liste nicht geladen: ' + e.message });
                    if (fs.existsSync(file)) text = fs.readFileSync(file, 'utf8'); else return null;
                }
            }
            const p = parse(text);
            this.map = p.map; this.count = p.count;
            this.log('God-Rolls: ' + p.count + ' Rolls für ' + p.map.size + ' Waffen');
            return this.map;
        })().finally(() => { this.loading = null; });
        return this.loading;
    }

    /** empfohlene Rolls für eine Waffe (für das Popup): [{ perks: [plugHash…], notes }] */
    recommended(hash) {
        if (!this.cfg().enabled || !this.map) return [];
        return (this.map.get(String(hash)) || []).slice(0, 12).map(r => ({ perks: r.perks.slice(), notes: r.notes || '' }));
    }

    /**
     * Markiert Gegenstände: setzt i.roll = { kind: 'god'|'good', why, notes } (oder nichts).
     * @param items Inventar-Liste (Waffen brauchen i.rolled = [plugHash…])
     * @param names Map/Objekt plugHash → Name (Manifest)
     */
    mark(items, names) {
        const nameOf = h => { const d = names[h] || names[String(h)]; const n = typeof d === 'string' ? d : d && d.n; return typeof n === 'string' ? n : ''; };   // Plugs ohne Namen (Manifest-Einträge mit leerem n) nicht als Objekt weitergeben
        const fav = new Set(this.cfg().fav.map(x => x.toLowerCase()));
        const map = this.cfg().enabled ? this.map : null;
        const any = map ? map.get(ANY_ITEM) || [] : [];
        for (const i of items) {
            delete i.roll;
            if (WEAPONS.includes(i.bucket) && i.rolled && i.rolled.length) {
                const have = new Set(i.rolled.map(h => nameOf(h).toLowerCase()).filter(Boolean));
                let best = null;
                for (const r of [...(map && map.get(String(i.hash)) || []), ...any]) {
                    const want = r.perks.map(h => nameOf(h).toLowerCase()).filter(Boolean);
                    if (!want.length) continue;
                    const hit = want.filter(n => have.has(n)).length / want.length;
                    if (!best || hit > best.hit) best = { hit, r };
                    if (hit === 1) break;
                }
                const favHits = [...have].filter(n => fav.has(n));
                if (best && best.hit === 1) i.roll = { kind: 'god', why: 'Empfohlener God-Roll', notes: best.r.notes };
                else if (best && best.hit >= 0.75) i.roll = { kind: 'good', why: 'Fast ein God-Roll (' + Math.round(best.hit * 100) + ' %)', notes: best.r.notes };
                else if (favHits.length >= 2) i.roll = { kind: 'good', why: favHits.length + ' Lieblings-Perks' };
            }
        }
        // Rüstung: beste 15 % je Fach und Klasse (mindestens das beste Teil)
        for (const b of ARMOR) for (const ct of [0, 1, 2, 3]) {
            const group = items.filter(i => i.bucket === b && i.classType === ct && typeof i.total === 'number' && !i.exotic);
            if (group.length < 4) continue;
            const sorted = group.map(i => i.total).sort((x, y) => y - x);
            const cut = sorted[Math.max(0, Math.ceil(sorted.length * 0.15) - 1)];
            for (const i of group) if (i.total >= cut && !i.roll) i.roll = { kind: 'good', why: 'Rüstung unter den besten 15 % (Summe ' + i.total + ')' };
        }
        return items;
    }
}

module.exports = { GodRolls, parse, LISTS, ANY_ITEM };

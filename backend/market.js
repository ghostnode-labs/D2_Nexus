'use strict';
/*
 * Gemeinsamer Plugin-Marktplatz (VRC Nexus + D2 Nexus) – Katalog von der GhostNode-Website (market.php?api=index).
 *  - Katalog mit Ed25519 signiert; den öffentlichen Schlüssel merkt sich die App beim ersten Abruf (danach muss er gleich bleiben).
 *  - Pakete nur von der Marktplatz-Adresse, Größe + SHA-256 geprüft, danach die normale Plugin-Prüfung + Rechte-Dialog.
 *  - D2 Nexus zeigt nur Plugins mit "apps" enthält "d2".
 */
const crypto = require('crypto');

const MAX_PACK = 6 * 1024 * 1024;
const str = v => (v === undefined || v === null ? '' : String(v));
const cmpVer = (a, b) => { const x = str(a).split('.').map(Number), y = str(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
const fits = (req, mine) => { const m = /^\s*>=?\s*(\d+\.\d+\.\d+)/.exec(str(req)); return !m || cmpVer(mine, m[1]) >= 0; };

class Market {
    constructor(app, { fetch } = {}) { this.app = app; this.index = null; this.at = 0; this.fetch = fetch || ((u, o) => globalThis.fetch(u, o)); }
    base() { const b = this.app.builtin && this.app.builtin.broker; return (b ? b.replace(/\/d2auth\.php.*$/, '') : (this.app.store.get('marketBase', '') || 'https://ghostnode-labs.dev')).replace(/\/+$/, ''); }
    pinned() { return str(this.app.store.get('market_key', '')); }
    verify(j) {
        if (!j || typeof j.index !== 'string' || typeof j.sig !== 'string' || typeof j.key !== 'string') throw new Error('Marktplatz: Antwort unvollständig.');
        const raw = Buffer.from(j.key, 'base64');
        if (raw.length !== 32) throw new Error('Marktplatz: ungültiger Schlüssel.');
        const pin = this.pinned();
        if (pin && pin !== j.key) throw new Error('Marktplatz: Der Signaturschlüssel hat sich geändert – Katalog abgelehnt. Wenn der Wechsel angekündigt war: „Schlüssel neu lernen“.');
        const key = crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]), format: 'der', type: 'spki' });
        if (!crypto.verify(null, Buffer.from(j.index, 'utf8'), key, Buffer.from(j.sig, 'base64'))) throw new Error('Marktplatz: Signatur ungültig – Katalog abgelehnt.');
        if (!pin) this.app.store.set('market_key', j.key);
        const idx = JSON.parse(j.index);
        if (!idx || idx.format !== 1 || !Array.isArray(idx.plugins)) throw new Error('Marktplatz: unbekanntes Katalog-Format.');
        return idx;
    }
    async load(force) {
        if (!force && this.index && Date.now() - this.at < 120000) return this.index;
        let r;
        try { r = await this.fetch(this.base() + '/market.php?api=index', { cache: 'no-store' }); } catch (e) { throw new Error('Marktplatz nicht erreichbar.'); }
        if (!r.ok) throw new Error('Marktplatz: HTTP ' + r.status);
        this.index = this.verify(await r.json());
        this.at = Date.now();
        return this.index;
    }
    async list(force) {
        const idx = await this.load(force), mine = require('../package.json').version, pl = this.app.plugins;
        const items = idx.plugins.filter(p => /^[a-z0-9][a-z0-9-]{1,39}$/.test(str(p.id)) && [].concat(p.apps || ['vrc']).includes('d2')).map(p => {
            const m = pl && pl.manifest(p.id);
            return { id: p.id, name: str(p.name), version: str(p.version), author: str(p.author), description: str(p.description), icon: str(p.icon) || '🧩', category: str(p.category),
                apps: [].concat(p.apps || ['vrc']).map(str), tags: [].concat(p.tags || []).map(str), permissions: [].concat(p.permissions || []).map(str), size: Number(p.size) || 0,
                downloads: Number(p.downloads) || 0, updated: Number(p.updated) || 0, changelog: str(p.changelog), fits: fits(p.d2nexus, mine), d2nexus: str(p.d2nexus),
                installed: m ? m.version : '', update: !!(m && cmpVer(p.version, m.version) > 0) };
        });
        return { items, updates: items.filter(i => i.update).length, generated: idx.generated, key: this.pinned().slice(0, 12) };
    }
    async get(id) {
        const idx = await this.load();
        const p = idx.plugins.find(x => x.id === str(id));
        if (!p || ![].concat(p.apps || ['vrc']).includes('d2')) throw new Error('Plugin nicht im Marktplatz gefunden (oder nicht für D2 Nexus).');
        if (!fits(p.d2nexus, require('../package.json').version)) throw new Error('Dieses Plugin braucht D2 Nexus ' + str(p.d2nexus) + ' – bitte zuerst die App aktualisieren.');
        const url = str(p.url);
        if (!url.startsWith(this.base() + '/market.php?dl=')) throw new Error('Marktplatz: Paket-Adresse nicht erlaubt.');
        if (!(Number(p.size) > 0 && Number(p.size) <= MAX_PACK)) throw new Error('Marktplatz: Paketgröße unzulässig.');
        let r;
        try { r = await this.fetch(url, { redirect: 'error' }); } catch (e) { throw new Error('Paket konnte nicht geladen werden.'); }
        if (!r.ok) throw new Error('Paket: HTTP ' + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > MAX_PACK || buf.length !== Number(p.size)) throw new Error('Paket: Größe stimmt nicht mit dem Katalog überein.');
        if (crypto.createHash('sha256').update(buf).digest('hex') !== str(p.sha256).toLowerCase()) throw new Error('Paket: Prüfsumme stimmt nicht – Installation abgebrochen.');
        const res = this.app.plugins.inspect(buf);
        if (res.manifest.id !== p.id || res.manifest.version !== p.version) throw new Error('Paket passt nicht zum Katalog-Eintrag.');
        return Object.assign(res, { market: true });
    }
    relearn() { this.app.store.set('market_key', null); this.index = null; return { ok: true, msg: 'Der Marktplatz-Schlüssel wird beim nächsten Abruf neu gelernt.' }; }
}

module.exports = { Market, fits, cmpVer };

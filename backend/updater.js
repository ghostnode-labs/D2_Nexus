'use strict';
/*
 * Auto-Update über GitHub-Releases (Tag „v<Version>“) – wie bei VRC Nexus.
 * Windows: Installer still ausführen bzw. portable EXE ersetzen; Linux-AppImage: Datei ersetzen und neu starten.
 * Das eigentliche Herunterladen/Installieren macht der Hauptprozess (host.installUpdate) – nur nach geprüfter
 * Ed25519-Signatur der Datei („<Datei>.sig“, backend/updsig.js).
 */
const REPO = 'ghostnode-labs/d2_nexus';
const VERSION = require('../package.json').version;

/** true, wenn a neuer als b ist („0.10.0“ > „0.9.3“) */
function newer(a, b) {
    const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((pa[i] || 0) > (pb[i] || 0)) return true; if ((pa[i] || 0) < (pb[i] || 0)) return false; }
    return false;
}

/** welche Datei passt zu diesem Gerät */
function kind(env = process.env, platform = process.platform) {
    if (platform === 'win32') return env.PORTABLE_EXECUTABLE_FILE ? 'portable' : 'setup';
    if (platform === 'linux' && env.APPIMAGE) return 'appimage';
    return 'manual';
}
const PATTERN = { setup: /-Setup\.exe$/i, portable: /-portable\.exe$/i, appimage: /\.AppImage$/i, manual: /./ };

class Updater {
    /**
     * @param {object} o
     * @param {import('./store').Store} o.store
     * @param {Function} [o.fetch]
     * @param {object} [o.host]  { installUpdate(asset, progress), notify(title, body) }
     * @param {string} [o.kind]
     */
    constructor({ store, fetch, host = {}, kind: k }) {
        this.store = store; this.fetch = fetch || globalThis.fetch; this.host = host; this.kind = k || kind();
        this.busy = false; this.prog = null; this.timer = null; this.notified = '';
    }
    cfg() { return { check: this.store.get('upd.check', true) !== false, mode: this.store.get('upd.mode', 'notify') === 'auto' ? 'auto' : 'notify' }; }
    setCfg(o = {}) {
        if (typeof o.check === 'boolean') this.store.set('upd.check', o.check);
        if (o.mode === 'auto' || o.mode === 'notify') this.store.set('upd.mode', o.mode);
        return this.status();
    }

    async check() {
        let res;
        try { res = await this.fetch('https://api.github.com/repos/' + REPO + '/releases?per_page=30', { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'D2-Nexus-Updater/' + VERSION } }); }
        catch (e) { throw new Error('GitHub nicht erreichbar (' + e.message + ').'); }
        if (res.status === 403 || res.status === 429) throw new Error('GitHub hat die Anfrage gerade begrenzt – später noch einmal versuchen.');
        if (!res.ok) throw new Error('GitHub antwortet mit HTTP ' + res.status + '.');
        const list = await res.json();
        const need = PATTERN[this.kind];
        let best = null;
        for (const r of Array.isArray(list) ? list : []) {
            const m = String(r.tag_name || '').match(/^v(\d+\.\d+\.\d+)$/);
            if (!m || r.draft || r.prerelease) continue;
            // nur Releases, deren Datei für dieses Gerät schon hochgeladen ist
            const up = a => (!a.state || a.state === 'uploaded') && /^https:\/\//.test(String(a.browser_download_url));
            const asset = (r.assets || []).find(a => need.test(String(a.name)) && !/\.sig$/i.test(String(a.name)) && up(a));
            // Signatur „<Datei>.sig“ (backend/updsig.js): ohne sie wird nichts automatisch installiert
            const sig = asset ? (r.assets || []).find(a => String(a.name) === String(asset.name) + '.sig' && up(a)) : null;
            if (this.kind !== 'manual' && !(asset && sig)) continue;
            if (!best || newer(m[1], best.version)) best = { version: m[1], notes: String(r.body || '').slice(0, 4000), page: String(r.html_url || ''), published: String(r.published_at || ''), asset: asset ? { name: asset.name, url: asset.browser_download_url, size: asset.size, sig: sig ? sig.browser_download_url : '' } : null };
        }
        const out = { checked: new Date().toISOString(), current: VERSION, ...(best || { version: VERSION }), available: !!(best && newer(best.version, VERSION)) };
        this.store.set('upd.last', out);
        return this.status();
    }

    status() {
        const l = this.store.get('upd.last', null) || {};
        return { ...l, current: VERSION, available: !!(l.version && newer(l.version, VERSION)), busy: this.busy, prog: this.prog, kind: this.kind, canInstall: this.kind !== 'manual' && !!this.host.installUpdate, ...this.cfg() };
    }

    async install() {
        let st = this.status();
        if (!st.available) throw new Error('Du hast schon die neueste Version (' + VERSION + ').');
        if (!st.canInstall || !st.asset) throw new Error('Automatisch installieren geht hier nicht – bitte von der Release-Seite laden: ' + (st.page || 'GitHub'));
        if (this.busy) throw new Error('Update läuft schon …');
        if (!st.asset.sig) { st = await this.check(); }   // gespeicherter Stand ohne Signatur-Adresse → neu suchen
        if (!st.available || !st.asset || !st.asset.sig) throw new Error('Dieses Update ist (noch) nicht signiert und wird darum nicht automatisch installiert – bitte später erneut versuchen oder von der Release-Seite laden: ' + (st.page || 'GitHub'));
        this.busy = true; this.prog = { phase: 'download', got: 0, total: st.asset.size || 0, pct: 0 };
        try {
            await this.host.installUpdate(st.asset, this.kind, (got, total) => { this.prog = { phase: 'download', got, total, pct: total ? Math.min(100, Math.round(got / total * 100)) : null }; }, st.version);
            this.prog = { phase: 'install', pct: 100 };
            return { msg: 'Update auf ' + st.version + ' wird installiert – D2 Nexus startet gleich neu.' };
        } catch (e) { this.busy = false; this.prog = { phase: 'error', error: e.message }; throw e; }
    }

    start() {
        const run = () => {
            if (!this.cfg().check) return;
            this.check().then(st => {
                if (!st.available) return;
                if (st.mode === 'auto' && st.canInstall) this.install().catch(() => {});
                else if (this.notified !== st.version && this.host.notify) { this.notified = st.version; this.host.notify('⬆ D2 Nexus ' + st.version + ' ist da', 'Einstellungen → System & Updates → Jetzt aktualisieren'); }
            }).catch(() => {});
        };
        setTimeout(run, 15000);
        this.timer = setInterval(run, 4 * 3600 * 1000);
        if (this.timer.unref) this.timer.unref();
    }
    stop() { if (this.timer) clearInterval(this.timer); }
}

module.exports = { Updater, newer, kind, REPO, VERSION };

'use strict';
/*
 * Plugin-System von D2 Nexus – GLEICHES Format wie VRC Nexus („.nxp“, plugin.json, docs/PLUGINS.md), gleicher Plugin-Prozess
 * (backend/plugin-host.js, identisch in beiden Apps). Ein Plugin mit "apps": ["vrc","d2"] läuft in beiden.
 *   - Jedes Plugin läuft in einem eigenen Prozess mit dem Node-Rechtemodell (nur eigener Ordner lesbar, nur eigener Datenordner schreibbar).
 *   - Alles, was die App betrifft, geht als Nachricht hierher und wird gegen die bei der Installation bestätigten Rechte geprüft.
 *   - Die Oberfläche eines Plugins sind nur Bausteine, die die App selbst zeichnet (kein fremdes HTML).
 *   - Rechte der anderen App (chatbox, osc, game, vrchat) werden angezeigt, aber hier nie erteilt.
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const crypto = require('crypto');
const { readZip } = require('./nxp');

class UserError extends Error {}
const str = v => (v === undefined || v === null ? '' : String(v));
const cut = (s, n) => str(s).slice(0, n);

const APP = 'd2';
const ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
/** Rechte, die D2 Nexus erteilen kann */
const PERMS = {
    notify: ['🔔', 'Hinweise am PC anzeigen'],
    net: ['🌐', 'Ins Internet verbinden'],
    destiny: ['💠', 'Destiny-2-Daten lesen (Charaktere, Inventar, Woche, Händler, Clan)'],
    ghostnode: ['◈', 'Dein GhostNode-Konto nutzen (Web-API mit deiner Anmeldung)'],
};
/** Rechte, die nur VRC Nexus kennt – erlaubt im Paket, hier aber nie erteilt */
const FOREIGN = { chatbox: 'VRC Nexus', osc: 'VRC Nexus', game: 'VRC Nexus', vrchat: 'VRC Nexus' };
const UI_TYPES = new Set(['heading', 'text', 'button', 'input', 'toggle', 'list', 'stat', 'divider', 'select']);
const LOG_KEEP = 200, STORE_MAX = 512 * 1024, RESTARTS = 3;

function versionAtLeast(have, need) {
    const a = str(have).split('.').map(Number), b = str(need).replace(/^>=\s*/, '').split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((a[i] || 0) > (b[i] || 0)) return true; if ((a[i] || 0) < (b[i] || 0)) return false; }
    return true;
}

/** plugin.json prüfen → bereinigtes Manifest (gleiche Regeln wie VRC Nexus, plus "apps", "d2nexus") */
function checkManifest(files, appVersion) {
    if (!files['plugin.json']) throw new UserError('plugin.json fehlt im Paket.');
    let m;
    try { m = JSON.parse(files['plugin.json'].toString('utf8')); } catch (e) { throw new UserError('plugin.json ist kein gültiges JSON.'); }
    if (!m || typeof m !== 'object') throw new UserError('plugin.json ist leer.');
    if (Number(m.format) !== 1) throw new UserError('Unbekanntes Plugin-Format (erwartet „format“: 1).');
    if (!ID.test(str(m.id))) throw new UserError('Ungültige Plugin-ID (nur a–z, 0–9 und „-“, 2–40 Zeichen).');
    const apps = [].concat(m.apps || ['vrc']).map(str);
    if (!apps.includes(APP)) throw new UserError('Dieses Plugin ist nur für ' + (apps.includes('vrc') ? 'VRC Nexus' : apps.join(', ')) + ' gebaut (plugin.json "apps").');
    if (m.d2nexus && !versionAtLeast(appVersion, m.d2nexus)) throw new UserError('Das Plugin braucht D2 Nexus ' + str(m.d2nexus).replace(/^>=\s*/, '') + ' oder neuer.');
    const main = str(m.main || 'main.js');
    if (!files[main] || !main.endsWith('.js')) throw new UserError('Die Hauptdatei „' + cut(main, 60) + '“ fehlt.');
    const perms = [...new Set([].concat(m.permissions || []).map(str))];
    const bad = perms.filter(p => !PERMS[p] && !FOREIGN[p]);
    if (bad.length) throw new UserError('Unbekannte Rechte: ' + bad.join(', '));
    return {
        id: str(m.id), name: cut(str(m.name).trim(), 60) || str(m.id), version: cut(str(m.version || '0.0.0'), 20), author: cut(str(m.author).trim(), 60),
        description: cut(str(m.description).trim(), 400), icon: cut(str(m.icon || '🧩'), 4), main, d2nexus: cut(str(m.d2nexus || ''), 20), apps,
        permissions: perms.filter(p => PERMS[p]), foreign: perms.filter(p => FOREIGN[p]),
        homepage: /^https:\/\/\S+$/.test(str(m.homepage)) ? cut(str(m.homepage), 200) : '', tags: [].concat(m.tags || []).map(str).slice(0, 8),
    };
}

/** Bausteine der Plugin-Oberfläche bereinigen (gleich wie VRC Nexus) */
function cleanUi(items) {
    if (!Array.isArray(items)) throw new Error('ui.set erwartet eine Liste.');
    return items.slice(0, 100).filter(x => x && UI_TYPES.has(x.type)).map(x => {
        const o = { type: x.type };
        if (x.id !== undefined) o.id = cut(str(x.id).replace(/[^\w-]/g, ''), 40);
        for (const k of ['label', 'placeholder']) if (x[k] !== undefined) o[k] = cut(str(x[k]), 200);
        if (x.text !== undefined) o.text = cut(str(x.text), 2000);
        if (x.value !== undefined) o.value = typeof x.value === 'boolean' ? x.value : cut(str(x.value), 2000);
        if (x.multiline) o.multiline = true;
        if (x.secret) o.secret = true;
        if (x.type === 'select' && Array.isArray(x.options)) o.options = x.options.slice(0, 50).map(op => Array.isArray(op) ? [cut(str(op[0]), 100), cut(str(op[1] === undefined ? op[0] : op[1]), 100)] : [cut(str(op), 100), cut(str(op), 100)]);
        if (x.style && ['gold', 'danger', ''].includes(x.style)) o.style = x.style;
        if (Array.isArray(x.items)) o.items = x.items.slice(0, 50).map(i => cut(str(i), 300));
        return o;
    });
}

class Plugins {
    /**
     * @param {object} app  D2NexusApp (store, d2, gn, host, dataDir)
     */
    constructor(app) { this.app = app; this.run = {}; this.pending = {}; this.flag = null; }
    get base() { return path.join(this.app.dataDir || require('os').tmpdir(), 'plugins'); }
    codeDir(id) { return path.join(this.base, 'installed', id); }
    dataDir(id) { return path.join(this.base, 'data', id); }
    state() { return this.app.store.get('plugins_state', {}) || {}; }
    saveState(s) { this.app.store.set('plugins_state', s); }
    paused() { return !!this.app.store.get('plugins_paused', false); }
    manifest(id) { try { return JSON.parse(fs.readFileSync(path.join(this.codeDir(id), '.manifest.json'), 'utf8')); } catch (e) { return null; } }
    version() { return require('../package.json').version; }

    // ---------------- Installieren ----------------
    inspect(buf) {
        const files = readZip(buf), m = checkManifest(files, this.version());
        for (const k of Object.keys(this.pending)) if (Date.now() - this.pending[k].at > 600000) delete this.pending[k];
        const token = crypto.randomBytes(12).toString('hex');
        this.pending[token] = { files, manifest: m, at: Date.now() };
        const old = this.manifest(m.id);
        return { token, manifest: m, files: Object.keys(files).length, size: Object.values(files).reduce((a, b) => a + b.length, 0), update: old ? old.version : '',
            perms: m.permissions.map(p => ({ id: p, icon: PERMS[p][0], label: PERMS[p][1] })), foreign: m.foreign.map(p => ({ id: p, app: FOREIGN[p] })) };
    }
    async install(token) {
        const p = this.pending[str(token)];
        if (!p) throw new UserError('Die Prüfung ist abgelaufen – bitte noch einmal auswählen.');
        delete this.pending[str(token)];
        const m = p.manifest, dest = this.codeDir(m.id), tmp = dest + '.tmp-' + Date.now();
        await this.stopOne(m.id);
        fs.mkdirSync(tmp, { recursive: true });
        try {
            for (const [name, data] of Object.entries(p.files)) {
                const f = path.join(tmp, ...name.split('/'));
                if (!f.startsWith(tmp + path.sep)) throw new UserError('Unerlaubter Pfad.');
                fs.mkdirSync(path.dirname(f), { recursive: true });
                fs.writeFileSync(f, data);
            }
            fs.writeFileSync(path.join(tmp, '.manifest.json'), JSON.stringify(m));
            fs.rmSync(dest, { recursive: true, force: true });
            fs.renameSync(tmp, dest);
        } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
        fs.mkdirSync(this.dataDir(m.id), { recursive: true });
        const s = this.state();
        s[m.id] = { enabled: true, perms: m.permissions, installed: Date.now() };
        this.saveState(s);
        await this.startOne(m.id);
        return m;
    }
    async remove(id) {
        if (!ID.test(str(id))) throw new UserError('Unbekanntes Plugin.');
        await this.stopOne(id);
        fs.rmSync(this.codeDir(id), { recursive: true, force: true });
        fs.rmSync(this.dataDir(id), { recursive: true, force: true });
        const s = this.state(); delete s[id]; this.saveState(s);
        delete this.run[id];
    }
    list() {
        const s = this.state();
        return Object.keys(s).map(id => {
            const m = this.manifest(id), r = this.run[id] || {};
            if (!m) return null;
            const granted = s[id].perms || [];
            return { ...m, enabled: !!s[id].enabled,
                rights: (m.permissions || []).map(p => ({ id: p, icon: (PERMS[p] || ['?'])[0], label: (PERMS[p] || ['', p])[1], on: granted.includes(p) })),
                status: r.child && r.ready ? 'running' : r.child ? 'starting' : r.error ? 'error' : 'stopped', error: r.error || '', ui: r.ui || [] };
        }).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
    }

    // ---------------- Starten / Stoppen ----------------
    start() { if (this.paused()) return; for (const [id, s] of Object.entries(this.state())) if (s.enabled) this.startOne(id).catch(() => {}); }
    stop() { for (const id of Object.keys(this.run)) this.stopOne(id); }
    hostFile() {
        const f = path.join(this.base, 'host', 'plugin-host.js'), src = fs.readFileSync(path.join(__dirname, 'plugin-host.js'), 'utf8');
        fs.mkdirSync(path.dirname(f), { recursive: true });
        let cur = ''; try { cur = fs.readFileSync(f, 'utf8'); } catch (e) { /* neu */ }
        if (cur !== src) fs.writeFileSync(f, src);
        return f;
    }
    async startOne(id) {
        const s = this.state()[id], m = this.manifest(id);
        if (!s || !m) throw new UserError('Plugin nicht gefunden.');
        if (this.run[id] && this.run[id].child) return;
        const r = this.run[id] = Object.assign(this.run[id] || { logs: [], restarts: [] }, { error: '', ready: false, ui: (this.run[id] || {}).ui || [] });
        const host = this.hostFile(), code = this.codeDir(id), data = this.dataDir(id);
        fs.mkdirSync(data, { recursive: true });
        const flags = this.flag ? [this.flag] : ['--permission', '--experimental-permission'];
        for (const flag of flags) {
            const ok = await this.spawn(id, r, flag, host, code, data, m, s);
            if (ok === 'bad-flag') continue;
            if (ok) this.flag = flag;
            return;
        }
        r.error = 'Diese App-Version kann Plugins nicht abgeschottet starten – Plugin bleibt aus.';
        this.addLog(id, 'error', r.error);
    }
    spawn(id, r, flag, host, code, data, m, s) {
        return new Promise(resolve => {
            const env = { NODE_ENV: 'production' };
            for (const k of ['SystemRoot', 'WINDIR', 'TEMP', 'TMP']) if (process.env[k]) env[k] = process.env[k];
            if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1';
            let child;
            try {
                child = cp.fork(host, [code, m.main, JSON.stringify({ id, name: m.name, version: m.version, perms: s.perms || [], app: APP })], {
                    execPath: process.execPath, env, cwd: data, stdio: ['ignore', 'ignore', 'pipe', 'ipc'], windowsHide: true, serialization: 'json',
                    execArgv: [flag, '--allow-fs-read=' + code, '--allow-fs-read=' + host, '--allow-fs-write=' + data, '--max-old-space-size=128', '--disallow-code-generation-from-strings'],
                });
            } catch (e) { r.error = e.message; return resolve(false); }
            r.child = child;
            let err = '', settled = false;
            const done = v => { if (!settled) { settled = true; resolve(v); } };
            child.stderr.on('data', d => { err = (err + d).slice(-2000); });
            child.on('message', msg => this.onMessage(id, child, msg).then(() => { if (msg && msg.t === 'ready') done(true); }));
            child.on('error', e => { r.error = e.message; done(false); });
            child.on('exit', code_ => {
                if (r.child === child) { r.child = null; r.ready = false; }
                if (!settled && /bad option|unknown option|not allowed in NODE_OPTIONS/i.test(err)) return done('bad-flag');
                if (r.stopping) { r.stopping = false; return done(false); }
                if (code_ !== 0) {
                    r.error = 'Plugin beendet (Code ' + code_ + ')' + (err ? ': ' + err.trim().split('\n').slice(-2).join(' ') : '');
                    this.addLog(id, 'error', r.error);
                    const now = Date.now(); r.restarts = (r.restarts || []).filter(t => now - t < 300000);
                    if (settled && r.restarts.length < RESTARTS && (this.state()[id] || {}).enabled && !this.paused()) { r.restarts.push(now); setTimeout(() => this.startOne(id).catch(() => {}), 2000); }
                }
                done(false);
            });
            const t = setTimeout(() => done(!!r.ready), 15000); if (t.unref) t.unref();
        });
    }
    stopOne(id) {
        const r = this.run[id];
        if (!r || !r.child) return Promise.resolve();
        const c = r.child;
        r.stopping = true;
        return new Promise(res => {
            const t = setTimeout(() => { try { c.kill(); } catch (e) { /* egal */ } res(); }, 1500);
            c.once('exit', () => { clearTimeout(t); res(); });
            try { c.send({ t: 'event', name: 'stop' }); setTimeout(() => { try { c.disconnect(); } catch (e) { /* egal */ } }, 300); } catch (e) { try { c.kill(); } catch (x) { /* egal */ } }
        }).then(() => { r.child = null; r.ready = false; });
    }
    emit(id, name, data) { const r = this.run[id]; if (r && r.child && r.ready) { try { r.child.send({ t: 'event', name, data }); } catch (e) { /* egal */ } } }
    has(id, perm) { const s = this.state()[id]; return !!(s && (s.perms || []).includes(perm)); }
    addLog(id, level, text) { const r = this.run[id] = this.run[id] || { logs: [], restarts: [] }; r.logs.push({ at: Date.now(), level, text: cut(str(text), 2000) }); if (r.logs.length > LOG_KEEP) r.logs.splice(0, r.logs.length - LOG_KEEP); }

    // ---------------- Nachrichten vom Plugin ----------------
    async onMessage(id, child, msg) {
        if (!msg || typeof msg !== 'object') return;
        const r = this.run[id];
        if (!r || r.child !== child) return;
        if (msg.t === 'ready') { r.ready = true; r.error = ''; this.emit(id, 'start', {}); return; }
        if (msg.t === 'log') return this.addLog(id, ['info', 'warn', 'error'].includes(msg.level) ? msg.level : 'info', msg.text);
        if (msg.t !== 'call') return;
        let value, error;
        try { value = await this.api(id, r, str(msg.api), Array.isArray(msg.args) ? msg.args : []); } catch (e) { error = e.message || String(e); }
        try { child.send({ t: 'res', id: msg.id, value, error }); } catch (e) { /* Plugin schon weg */ }
    }
    need(id, perm) { if (!this.has(id, perm)) throw new Error('Recht „' + perm + '“ fehlt oder ist gerade ausgeschaltet.'); }
    throttle(r, key, ms) { const now = Date.now(); r.t = r.t || {}; if (now - (r.t[key] || 0) < ms) throw new Error('Zu schnell – bitte etwas warten.'); r.t[key] = now; }
    rate(r, key, max, ms) { const now = Date.now(); r.q = r.q || {}; r.q[key] = (r.q[key] || []).filter(t => now - t < ms); if (r.q[key].length >= max) throw new Error('Zu viele Anfragen – bitte kurz warten.'); r.q[key].push(now); }
    async api(id, r, name, a) {
        const d2 = this.app.d2;
        switch (name) {
            case 'notify': {
                this.need(id, 'notify'); this.throttle(r, 'notify', 5000);
                const host = this.app.host;
                if (host && host.notify) host.notify(cut((this.manifest(id) || {}).name + ': ' + str(a[0]), 120), cut(str(a[1]), 300));
                return true;
            }
            case 'storage.get': return this.store(id)[str(a[0])];
            case 'storage.all': return this.store(id);
            case 'storage.set': {
                const st = this.store(id), k = cut(str(a[0]), 100);
                if (a[1] === undefined || a[1] === null) delete st[k]; else st[k] = a[1];
                const json = JSON.stringify(st);
                if (json.length > STORE_MAX) throw new Error('Plugin-Speicher voll (höchstens 512 KB).');
                fs.writeFileSync(path.join(this.dataDir(id), 'storage.json'), json);
                r.store = st;
                return true;
            }
            case 'ui.set': r.ui = cleanUi(a[0]); if (this.app.host && this.app.host.pluginUi) this.app.host.pluginUi(id); return true;
            case 'secrets.get': return this.secrets(id)[cut(str(a[0]), 60)];
            case 'secrets.has': return this.secrets(id)[cut(str(a[0]), 60)] !== undefined;
            case 'secrets.set': {
                const sec = this.secrets(id), k = cut(str(a[0]), 60);
                if (a[1] === null || a[1] === undefined || a[1] === '') delete sec[k]; else sec[k] = cut(str(a[1]), 2000);
                if (Object.keys(sec).length > 30) throw new Error('Höchstens 30 Zugangsdaten je Plugin.');
                this.app.store.setSecret('plugin:' + id, sec);
                return true;
            }
            case 'app.version': return this.version();
            // ---- Destiny 2 (nur lesen) ----
            case 'destiny.characters': { this.need(id, 'destiny'); this.rate(r, 'd2', 20, 10000); const c = await d2.characters(); return { account: { name: c.account.displayName, bungieName: c.account.bungieName }, guardianRank: c.guardianRank, characters: c.characters.map(x => ({ id: x.id, class: x.className, classType: x.classType, light: x.light, title: x.titleName || '', activity: x.activity && x.activity.name || '', lastPlayed: x.lastPlayed, minutes: x.minutes })) }; }
            case 'destiny.inventory': { this.need(id, 'destiny'); this.rate(r, 'd2', 20, 10000); const inv = await this.app.inventory(); return { items: inv.items.filter(i => i.id).slice(0, 1500).map(i => ({ id: i.id, hash: i.hash, name: i.name, type: i.type, tier: i.tierName, power: i.power, owner: i.owner, equipped: i.equipped, locked: i.locked, exotic: i.exotic, total: i.total, roll: i.roll ? i.roll.kind : '' })) }; }
            case 'destiny.milestones': { this.need(id, 'destiny'); this.rate(r, 'd2', 20, 10000); const m = await d2.milestones(); return { resetAt: m.resetAt, milestones: m.milestones.map(x => ({ name: x.name, activities: x.activities.map(y => y.name), end: x.end })) }; }
            case 'destiny.vendors': { this.need(id, 'destiny'); this.rate(r, 'd2', 20, 10000); const v = await d2.vendors(str(a[0])); return { vendors: v.vendors.map(x => ({ name: x.name, refresh: x.refresh, sales: x.sales.map(s => ({ name: s.name, type: s.type, exotic: s.exotic, costs: s.costs.map(c => c.qty + ' ' + c.name) })) })) }; }
            case 'destiny.clan': { this.need(id, 'destiny'); this.rate(r, 'd2', 20, 10000); const c = await d2.clan(); return { clan: c.clan, members: c.members.map(m => ({ name: m.name, online: m.online, rank: m.rank, lastOnline: m.lastOnline, membershipType: m.membershipType, membershipId: m.membershipId })) }; }
            case 'destiny.activity': { this.need(id, 'destiny'); this.rate(r, 'd2', 20, 10000); const x = await d2.playerActivity(Number(a[0]) || 0, str(a[1])); return { name: x.name, activity: x.activity ? x.activity.name : '', characters: x.characters }; }
            // ---- GhostNode-Konto (beide Apps gleich) ----
            case 'ghostnode.status': this.need(id, 'ghostnode'); return this.app.gn.status();
            case 'ghostnode.login': this.need(id, 'ghostnode'); return this.app.gn.login();
            case 'ghostnode.get': this.need(id, 'ghostnode'); this.rate(r, 'gn', 30, 10000); return this.app.gn.api('GET', str(a[0]), a[1] || {});
            case 'ghostnode.post': this.need(id, 'ghostnode'); this.rate(r, 'gn', 30, 10000); return this.app.gn.api('POST', str(a[0]), a[1] || {});
            // ---- Bereiche, die nur VRC Nexus hat ----
            case 'chatbox.send': case 'chatbox.typing': case 'osc.set': case 'osc.params': case 'game.state': case 'vrchat':
                throw new Error('„' + name + '“ gibt es nur in VRC Nexus.');
            default: throw new Error('Unbekannte Funktion: ' + name);
        }
    }
    secrets(id) {
        const r = this.run[id] = this.run[id] || { logs: [], restarts: [] };
        if (!r.sec) r.sec = this.app.store.secret('plugin:' + id) || {};
        return r.sec;
    }
    store(id) {
        const r = this.run[id] = this.run[id] || { logs: [], restarts: [] };
        if (!r.store) { try { r.store = JSON.parse(fs.readFileSync(path.join(this.dataDir(id), 'storage.json'), 'utf8')); } catch (e) { r.store = {}; } }
        return r.store;
    }

    // ---------------- Aktionen aus der Oberfläche ----------------
    bundled() {
        const dir = path.join(__dirname, '..', 'plugins');
        try { return fs.readdirSync(dir).filter(f => f.endsWith('.nxp')).map(f => path.join(dir, f)); } catch (e) { return []; }
    }
    async action(act, input = {}) {
        switch (act) {
            case 'list': return { items: this.list(), perms: PERMS, paused: this.paused(), bundled: this.bundled().map(f => path.basename(f, '.nxp')) };
            case 'inspect': {
                let buf = null;
                if (input.bundled) { const f = this.bundled().find(x => path.basename(x, '.nxp') === str(input.bundled)); if (f) buf = fs.readFileSync(f); }
                else if (input.data) buf = Buffer.from(str(input.data), 'base64');
                if (!buf) throw new UserError('Bitte eine .nxp-Datei auswählen.');
                if (buf.length > 6 * 1024 * 1024) throw new UserError('Paket zu groß (max. 6 MB).');
                return this.inspect(buf);
            }
            case 'install': { const m = await this.install(input.token); return { items: this.list(), msg: m.name + ' ' + m.version + ' installiert.' }; }
            case 'toggle': {
                const id = str(input.id), s = this.state();
                if (!s[id]) throw new UserError('Plugin nicht gefunden.');
                s[id].enabled = !!input.on; this.saveState(s);
                if (s[id].enabled) { if (this.run[id]) this.run[id].restarts = []; await this.startOne(id); } else await this.stopOne(id);
                return { items: this.list() };
            }
            case 'perm': {
                const id = str(input.id), perm = str(input.perm), s = this.state(), m = this.manifest(id);
                if (!s[id] || !m) throw new UserError('Plugin nicht gefunden.');
                if (!(m.permissions || []).includes(perm)) throw new UserError('Dieses Recht hat das Plugin nicht angefragt.');
                const set = new Set(s[id].perms || []);
                if (input.on) set.add(perm); else set.delete(perm);
                s[id].perms = (m.permissions || []).filter(p => set.has(p)); this.saveState(s);
                if (this.run[id] && this.run[id].child) { await this.stopOne(id); this.run[id].restarts = []; if (s[id].enabled && !this.paused()) await this.startOne(id); }
                return { items: this.list() };
            }
            case 'pause': {
                this.app.store.set('plugins_paused', !!input.on);
                if (input.on) await Promise.all(Object.keys(this.run).map(k => this.stopOne(k))); else for (const [id, st] of Object.entries(this.state())) if (st.enabled) await this.startOne(id).catch(() => {});
                return { items: this.list(), paused: !!input.on };
            }
            case 'restart': { const id = str(input.id); await this.stopOne(id); if (this.run[id]) this.run[id].restarts = []; await this.startOne(id); return { items: this.list() }; }
            case 'remove': await this.remove(str(input.id)); return { items: this.list(), msg: 'Plugin entfernt.' };
            case 'log': { const r = this.run[str(input.id)] || {}; return { logs: (r.logs || []).slice(-LOG_KEEP) }; }
            case 'ui': {
                const id = str(input.id);
                if (!this.state()[id]) throw new UserError('Plugin nicht gefunden.');
                const values = input.values && typeof input.values === 'object' ? input.values : {};
                const v = {}; for (const [k, x] of Object.entries(values).slice(0, 100)) v[cut(str(k), 40)] = typeof x === 'boolean' ? x : cut(str(x), 2000);
                this.emit(id, 'ui', { type: str(input.type) === 'change' ? 'change' : 'click', id: cut(str(input.el), 40), value: v[str(input.el)], values: v });
                await new Promise(res => setTimeout(res, 300));
                return { items: this.list() };
            }
            default: throw new UserError('Unbekannte Plugin-Aktion.');
        }
    }
}

module.exports = { Plugins, checkManifest, cleanUi, PERMS, FOREIGN, APP };

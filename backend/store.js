'use strict';
/*
 * Einfache JSON-Ablage im Datenordner. Geheimnisse (Tokens, Client-Secret) werden über eine
 * austauschbare Verschlüsselung (Electron safeStorage) abgelegt – nie im Klartext.
 */
const fs = require('fs');
const path = require('path');

class Store {
    constructor(file, { encrypt, decrypt } = {}) {
        this.file = file;
        this.encrypt = encrypt || null; this.decrypt = decrypt || null;
        this.data = {};
        try { this.data = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch (e) { this.data = {}; }
        this.timer = null;
    }
    get(k, def = null) { return this.data[k] === undefined ? def : this.data[k]; }
    set(k, v) { if (v === null || v === undefined) delete this.data[k]; else this.data[k] = v; this.save(); }
    save(now = false) {
        clearTimeout(this.timer);
        const write = () => {
            try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.data, null, 1)); fs.renameSync(this.file + '.tmp', this.file); }
            catch (e) { console.error('Speichern fehlgeschlagen', e); }
        };
        if (now) write(); else this.timer = setTimeout(write, 200);
    }
    flush() { this.save(true); }

    /** Geheimnis lesen/schreiben (nur mit Verschlüsselung verfügbar) */
    secret(k) {
        const v = this.data['secret:' + k];
        if (!v || !this.decrypt) return null;
        try { return JSON.parse(this.decrypt(v)); } catch (e) { return null; }
    }
    setSecret(k, v) {
        if (v === null || v === undefined || v === '') { this.set('secret:' + k, null); return; }
        if (!this.encrypt) throw new Error('Sicherer Speicher ist auf diesem System nicht verfügbar.');
        this.set('secret:' + k, this.encrypt(JSON.stringify(v)));
    }
}

module.exports = { Store };

'use strict';
/*
 * Freunde & Chat (rechte Leiste).
 * Freunde: Bungie-Freunde + Clan-Mitglieder zusammengeführt (online zuerst).
 * Chat: GhostNode-Server (d2chat.php) – Anmeldung mit dem Bungie-Token, kein eigenes Konto; Clan-Kanal + Direktnachrichten.
 */
const DEFAULT_CHAT = 'https://ghostnode-labs.dev/d2chat.php';

class Social {
    constructor({ app, fetch }) { this.app = app; this.fetch = fetch || globalThis.fetch; this.lastOnline = null; }
    get d2() { return this.app.d2; }
    chatUrl() {
        const b = this.app.builtin && this.app.builtin.broker;
        if (b) return b.replace(/d2auth\.php.*$/, 'd2chat.php');
        return this.app.store.get('chatUrl', '') || DEFAULT_CHAT;
    }

    /** Freunde + Clan in einer Liste */
    async people() {
        const [fr, cl] = await Promise.all([this.d2.friends().catch(e => ({ error: e.message, friends: [] })), this.d2.clan().catch(e => ({ error: e.message, members: [], clan: null }))]);
        const me = this.d2.account || {};
        const map = new Map();
        for (const f of fr.friends || []) map.set('b:' + (f.bungieId || f.name + '#' + f.code), { ...f, friend: true, clan: false });
        for (const m of cl.members || []) {
            if (m.membershipId === me.membershipId) continue;
            const key = m.bungieId ? 'b:' + m.bungieId : 'd:' + m.membershipId;
            const old = map.get(key);
            map.set(key, { ...(old || {}), name: m.name, code: m.code, online: !!(m.online || (old && old.online)), membershipId: m.membershipId, membershipType: m.membershipType, bungieId: m.bungieId || (old && old.bungieId) || '', clan: true, friend: !!(old && old.friend), lastOnline: m.lastOnline, rank: m.rank });
        }
        const list = [...map.values()].sort((a, b) => (b.online - a.online) || (b.friend - a.friend) || String(a.name).localeCompare(String(b.name)));
        // wer ist neu online? (für Benachrichtigungen)
        const on = new Set(list.filter(p => p.online).map(p => p.name));
        const cameOnline = this.lastOnline ? [...on].filter(n => !this.lastOnline.has(n)) : [];
        this.lastOnline = on;
        return { people: list, online: on.size, clan: cl.clan, errors: [fr.error, cl.error].filter(Boolean), cameOnline };
    }

    /* ---------- Chat über den GhostNode-Server ---------- */
    async chat(a, { method = 'GET', query = {}, body } = {}) {
        const token = await this.app.bungie.accessToken();
        if (!token) { const e = new Error('Für den Chat bitte mit Bungie anmelden.'); e.code = 'login'; throw e; }
        const qs = new URLSearchParams({ a, ...query }).toString();
        let r;
        try { r = await this.fetch(this.chatUrl() + '?' + qs, { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); }
        catch (e) { throw new Error('Chat-Server nicht erreichbar.'); }
        let j = null; try { j = await r.json(); } catch (e) { /* unten */ }
        if (!r.ok || !j) throw new Error((j && j.error) || 'Chat-Fehler (HTTP ' + r.status + ').');
        return j;
    }
    chatMe() { return this.chat('me'); }
    chans() { return this.chat('chans'); }
    messages(chan, after = 0) {
        if (!/^(news|clan:\d{1,20}|dm:\d{1,20}:\d{1,20})$/.test(String(chan))) throw new Error('Ungültiger Kanal.');
        return this.chat('msgs', { query: { chan, after: String(Math.max(0, Number(after) || 0)) } });
    }
    /** Admin-Panel (Plugin): nur für Bungie-IDs, die auf dem Server als Admin eingetragen sind */
    admin(op, params = {}) {
        const read = ['stats', 'users', 'msgs'].includes(op);
        if (!read && !['delete', 'block', 'announce'].includes(op)) throw new Error('Unbekannte Admin-Aktion.');
        const p = params && typeof params === 'object' ? params : {};
        if (read) return this.chat('admin', { query: { op, ...(p.q ? { q: String(p.q).slice(0, 40) } : {}), ...(p.chan ? { chan: String(p.chan) } : {}) } });
        return this.chat('admin', { method: 'POST', body: { op, id: p.id, blocked: !!p.blocked, purge: !!p.purge, text: p.text } });
    }

    send(target, text) {
        text = String(text || '').trim();
        if (!text) throw new Error('Leere Nachricht.');
        if (text.length > 1000) throw new Error('Höchstens 1000 Zeichen.');
        const body = /^\d{1,20}$/.test(String(target)) ? { to: String(target), text } : { chan: String(target), text };
        return this.chat('send', { method: 'POST', body });
    }
}

module.exports = { Social, DEFAULT_CHAT };

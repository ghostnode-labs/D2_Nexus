'use strict';
/*
 * Bungie-API-Client (ohne Pakete, nur fetch).
 * - jede Anfrage mit X-API-Key, angemeldete Anfragen zusätzlich mit Bearer-Token
 * - Token wird vor Ablauf selbst erneuert (Confidential-App mit Refresh-Token)
 * - Bungie-Drosselung (ThrottleSeconds, 429, ErrorCode 36/51) wird abgewartet und einmal wiederholt
 */
const ROOT = 'https://www.bungie.net';
const API = ROOT + '/Platform';
const AUTHORIZE = ROOT + '/en/OAuth/Authorize';
const TOKEN = API + '/App/OAuth/Token/';

class BungieError extends Error {
    constructor(message, code, status, name) { super(message); this.code = code; this.status = status; this.errorStatus = name; }
}

class Bungie {
    /**
     * @param {object} o
     * @param {() => {apiKey:string, clientId:string, clientSecret?:string}} o.config
     * @param {object} o.tokens  { get(): object|null, set(t|null) }
     * @param {Function} [o.fetch]
     * @param {Function} [o.sleep]
     * @param {Function} [o.now]
     */
    constructor(o) {
        this.config = o.config; this.tokens = o.tokens;
        this.fetch = o.fetch || globalThis.fetch;
        this.sleep = o.sleep || (ms => new Promise(r => setTimeout(r, ms)));
        this.now = o.now || Date.now;
        this.refreshing = null;
        this.minGap = 120;            // ms zwischen zwei Anfragen (Bungie mag keine Salven)
        this.last = 0;
    }

    authorizeUrl(state) {
        const c = this.config();
        return AUTHORIZE + '?client_id=' + encodeURIComponent(c.clientId) + '&response_type=code&state=' + encodeURIComponent(state);
    }

    async tokenRequest(form) {
        const c = this.config();
        if (!c.apiKey || !c.clientId) throw new BungieError('API-Key und Client-ID fehlen – bitte unter Einstellungen eintragen.', 'config');
        if (c.broker) return this.brokerRequest(c, form);
        const headers = { 'Content-Type': 'application/x-www-form-urlencoded', 'X-API-Key': c.apiKey };
        const body = new URLSearchParams(form);
        if (c.clientSecret) headers.Authorization = 'Basic ' + Buffer.from(c.clientId + ':' + c.clientSecret).toString('base64');
        else body.set('client_id', c.clientId);
        const r = await this.fetch(TOKEN, { method: 'POST', headers, body: body.toString() });
        let j = null; try { j = await r.json(); } catch (e) { /* unten */ }
        if (!r.ok || !j || !j.access_token) {
            throw new BungieError('Anmeldung bei Bungie fehlgeschlagen' + (j && j.error_description ? ': ' + j.error_description : ' (HTTP ' + r.status + ')'), 'auth', r.status);
        }
        return this.storeTokens(j);
    }

    storeTokens(j) {
        const now = this.now();
        const t = {
            access: j.access_token,
            accessExp: now + (Number(j.expires_in) || 3600) * 1000,
            refresh: j.refresh_token || '',
            refreshExp: j.refresh_token ? now + (Number(j.refresh_expires_in) || 7776000) * 1000 : 0,
            membershipId: String(j.membership_id || '')
        };
        this.tokens.set(t);
        return t;
    }

    /** eingebaute App: Code-Tausch/Erneuerung über den GhostNode-Server (dort liegt das Client-Secret) */
    async brokerRequest(c, form) {
        let r;
        try { r = await this.fetch(c.broker, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-D2-Client': c.clientId }, body: JSON.stringify(form) }); }
        catch (e) { throw new BungieError('Anmeldeserver nicht erreichbar: ' + e.message, 'network'); }
        let j = null; try { j = await r.json(); } catch (e) { /* unten */ }
        if (!r.ok || !j || !j.access_token) throw new BungieError('Anmeldung fehlgeschlagen' + (j && j.error ? ': ' + j.error : ' (HTTP ' + r.status + ')'), 'auth', r.status);
        return this.storeTokens(j);
    }

    exchangeCode(code) { return this.tokenRequest({ grant_type: 'authorization_code', code }); }

    async accessToken() {
        const t = this.tokens.get();
        if (!t) return null;
        if (t.accessExp - this.now() > 60000) return t.access;
        if (!t.refresh || t.refreshExp < this.now()) { this.tokens.set(null); return null; }
        if (!this.refreshing) {
            this.refreshing = this.tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh })
                .catch(e => { if (e.status === 400 || e.status === 401) this.tokens.set(null); throw e; })
                .finally(() => { this.refreshing = null; });
        }
        return (await this.refreshing).access;
    }

    loggedIn() { const t = this.tokens.get(); return !!(t && (t.accessExp > this.now() || (t.refresh && t.refreshExp > this.now()))); }
    logout() { this.tokens.set(null); }

    /** GET/POST auf /Platform – liefert Response oder wirft BungieError */
    async req(path, { method = 'GET', body, auth = false, retry = 1, host = '' } = {}) {
        const c = this.config();
        if (!c.apiKey) throw new BungieError('Kein Bungie-API-Key – bitte unter Einstellungen eintragen.', 'config');
        const headers = { 'X-API-Key': c.apiKey };
        if (auth) {
            const a = await this.accessToken();
            if (!a) throw new BungieError('Nicht angemeldet – bitte mit Bungie anmelden.', 'login');
            headers.Authorization = 'Bearer ' + a;
        }
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        const wait = this.last + this.minGap - this.now();
        if (wait > 0) await this.sleep(wait);
        this.last = this.now();
        let r;
        try { r = await this.fetch((host === 'stats' ? 'https://stats.bungie.net/Platform' : API) + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }); }
        catch (e) { throw new BungieError('Bungie nicht erreichbar: ' + e.message, 'network'); }
        let j = null; try { j = await r.json(); } catch (e) { /* unten */ }
        const throttle = j && Number(j.ThrottleSeconds) || 0;
        if ((r.status === 429 || (j && (j.ErrorCode === 36 || j.ErrorCode === 51))) && retry > 0) {
            await this.sleep(Math.min(10, Math.max(1, throttle)) * 1000);
            return this.req(path, { method, body, auth, retry: retry - 1, host });
        }
        if (r.status === 401 && auth) { this.tokens.set(null); throw new BungieError('Anmeldung abgelaufen – bitte neu mit Bungie anmelden.', 'login', 401); }
        if (!j) throw new BungieError('Ungültige Antwort von Bungie (HTTP ' + r.status + ')', 'http', r.status);
        if (j.ErrorCode === 5) throw new BungieError('Bungie ist gerade in Wartung. Bitte später erneut versuchen.', 5, r.status, j.ErrorStatus);
        if (j.ErrorCode !== 1) throw new BungieError(j.Message || j.ErrorStatus || 'Bungie-Fehler', j.ErrorCode, r.status, j.ErrorStatus);
        return j.Response;
    }

    async getJson(url) {
        // Manifest-Dateien liegen ohne /Platform direkt auf bungie.net
        const r = await this.fetch(url.startsWith('http') ? url : ROOT + url, { headers: {} });
        if (!r.ok) throw new BungieError('Download fehlgeschlagen (HTTP ' + r.status + ')', 'http', r.status);
        return r.json();
    }
}

module.exports = { Bungie, BungieError, ROOT, API };

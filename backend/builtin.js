'use strict';
/*
 * Eingebaute GhostNode-Bungie-App: API-Key + OAuth-Client-ID werden beim Bauen aus den GitHub-Secrets in
 * backend/builtin.json geschrieben (scripts/builtin.js) – die Datei liegt nie im Repository.
 * Das Client-Secret steckt NICHT in der App: Code-Tausch und Token-Erneuerung macht der Server (broker, d2auth.php).
 */
const fs = require('fs');
const path = require('path');

function load(file = path.join(__dirname, 'builtin.json')) {
    try {
        const j = JSON.parse(fs.readFileSync(file, 'utf8'));
        const apiKey = /^[a-f0-9]{32}$/i.test(String(j.apiKey || '')) ? String(j.apiKey) : '';
        const clientId = /^\d{1,10}$/.test(String(j.clientId || '')) ? String(j.clientId) : '';
        const broker = /^https:\/\/[^\s]+$/.test(String(j.broker || '')) ? String(j.broker) : '';
        const redirect = /^https:\/\/[^\s]+$/.test(String(j.redirect || '')) ? String(j.redirect) : '';
        return apiKey && clientId ? { apiKey, clientId, broker, redirect } : null;
    } catch (e) { return null; }
}

module.exports = { load };

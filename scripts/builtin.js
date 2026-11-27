'use strict';
/* Beim Bauen (GitHub Actions): eingebaute Bungie-App aus Umgebungsvariablen nach backend/builtin.json schreiben.
 *   D2_API_KEY, D2_CLIENT_ID (Pflicht), D2_BROKER (Standard: https://ghostnode-labs.dev/d2auth.php), D2_REDIRECT (Standard: https://ghostnode-labs.dev/d2-callback)
 * Fehlen Key oder ID, wird nichts geschrieben – die App fragt dann wie bisher nach einer eigenen Bungie-App. */
const fs = require('fs');
const path = require('path');
const key = String(process.env.D2_API_KEY || '').trim(), id = String(process.env.D2_CLIENT_ID || '').trim();
const out = path.join(__dirname, '..', 'backend', 'builtin.json');
if (!/^[a-f0-9]{32}$/i.test(key) || !/^\d{1,10}$/.test(id)) { console.log('builtin: keine (gültigen) Secrets D2_API_KEY/D2_CLIENT_ID – App ohne eingebaute Bungie-App.'); process.exit(0); }
fs.writeFileSync(out, JSON.stringify({ apiKey: key, clientId: id, broker: process.env.D2_BROKER || 'https://ghostnode-labs.dev/d2auth.php', redirect: process.env.D2_REDIRECT || 'https://ghostnode-labs.dev/d2-callback' }));
console.log('builtin: eingebaute Bungie-App geschrieben (Client-ID ' + id + ').');

'use strict';
/*
 * Welche Adressen darf D2 Nexus an den Browser weitergeben (shell.openExternal)? Eigene Regel, ohne Electron (testbar):
 * nur https, mit Rechnername, ohne Benutzer/Passwort in der Adresse, ohne Leer-/Steuerzeichen und Backslash.
 * Alles andere (file:, javascript:, http:, Programme, UNC-Pfade …) wird nie geöffnet.
 */
function safeExternal(u) {
    if (typeof u !== 'string' || !u || u.length > 4096 || /[\s\u0000-\u001f\u007f\\]/.test(u)) return false;
    let p;
    try { p = new URL(u); } catch (e) { return false; }
    return p.protocol === 'https:' && !!p.hostname && !p.username && !p.password;
}

/** ist die Adresse genau diese lokale Datei? (file://…, Abfrage/Anker egal) – für will-navigate im Hauptfenster */
function sameFile(u, file) {
    const path = require('path'), { fileURLToPath } = require('url');
    try { const p = new URL(String(u)); return p.protocol === 'file:' && !p.host && path.normalize(fileURLToPath(p)) === path.normalize(file); } catch (e) { return false; }
}

module.exports = { safeExternal, sameFile };

'use strict';
/* Setzt das Farbschema, bevor die Seite gezeichnet wird (kein Aufblitzen). Wert kommt aus dem lokalen Speicher,
 * den app.js beim Speichern der Einstellungen aktualisiert; maßgeblich bleibt die Einstellung im Backend. Kein Geheimnis. */
(function () {
    try {
        var t = localStorage.getItem('d2n-theme');
        if (/^(nexus|solar|arc|void|stasis|strand|prism|warm)$/.test(t)) document.documentElement.setAttribute('data-theme', t);
    } catch (e) { /* ohne Speicher: Standard */ }
})();

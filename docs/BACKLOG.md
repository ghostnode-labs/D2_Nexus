# Backlog – Fehler & Ideen

Sammelliste, bis genug für ein Update zusammen ist. Neue Einträge oben in der passenden Liste. Erledigte Punkte werden mit Version abgehakt.

Format: `- [ ] **Bereich** – Beschreibung` (Quelle/Datei, falls bekannt)

## 🐞 Fehler

- [ ] **Einstellungen (alle Reiter)** – Die Karten sind nur ca. 760 px breit, rechts bleibt die halbe Seite leer. Ziel: volle Breite nutzen, auf breiten Fenstern z. B. zwei Spalten (Aussehen & Sprache | God-Rolls …). Ursache: `.setup { max-width: 760px; }` (`renderer/app.css`), Seiten-Aufbau in `renderer/app.js` (Einstellungen).

## 💡 Ideen

- _(noch leer)_

## ✅ Erledigt

- [x] **Inventar** – Absturz „nameOf(...).toLowerCase is not a function“ bei Perks ohne Namen (0.9.1)

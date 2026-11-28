# Update: Mauerwerk-Raster (Masonry) + volle Breite – Notizen für den Koordinator

## Was (DE, kurz)
- **Mauerwerk-Raster** (`renderer/masonry.js`, eigene Datei wegen CSP, ohne Abhängigkeit): Karten-Raster (`.grid`, `.grid.sm`, `.chars`, `.prof-chars`, `.setup` und jedes mehrspaltige Grid mit `.panel`/`.card`-Kindern) bekommen 4-px-Zeilen; jede Karte belegt per `grid-row-end: span N` genau ihre Höhe → keine Lücken unter kürzeren Karten (z. B. Tresor-Statistik, Loadouts, Profil, Woche, Händler). ResizeObserver + MutationObserver, Reihenfolge bleibt; einspaltig unverändert.
  Nicht angefasst: App-Gerüst `#app`, Symbol-Raster (`.coll`, `.items`, `.db-grid`, `.pw-grid`), Zeilen-Raster (`.stat`, `.brow`, `.opt-res`, `.cmp-v`, `.prof-eq`) und die Popup-Spalten (`.ip-body`).
- **Volle Breite**: sechs Seiten-Karten mit `max-width` 640/720/900 px (Woche, Saison, Spielersuche, GhostNode-Konto in den Einstellungen, Plugin-Installation, Plugin-Fortschritt) nutzen jetzt die volle Breite; das Gegenstands-Popup (profilartig) geht über die volle Fensterbreite statt max. 1060 px. Hüter-Profil ist eine Seite → schon volle Breite.

## English changelog text
- **Masonry layout:** card grids no longer leave empty gaps under shorter cards; pages and the item inspector now use the full width.

## Geänderte Dateien
- `renderer/masonry.js` (neu), `renderer/index.html` (Skript vor app.js), `renderer/app.css` (`.nxm-on`-Regeln, `.ipop` volle Breite), `renderer/app.js` (6 × `max-width` an Seiten-Karten entfernt). Keine neuen UI-Texte. Tests: `npm test` 78/78.

## Geprüfte Seiten (Playwright, Attrappen-API aus tests/fixture.js)
249 Ansichten × 1366 / 1920 / 420 px – alle Seiten der Navigation samt Reitern: home, inventory, loadouts, optimizer, vaultclean, vaultstats, exotics, compare, perks, tagged, weekly, checklist, raids, season, triumphs, collections, gaps, near, pursuits, reputation, power, vendors, xur, clan, friends, search, activities, stats, insights, weapons, db, news, card, plugins, settings (alle Reiter).

| Ansicht | Raster | vorher | nachher |
|---|---|---|---|
| loadouts | div.grid | 1366:54 | ok |
| vaultstats | div.grid | 1366:63 | ok |

Mit den Attrappen-Daten zeigten nur Loadouts (54 px) und Tresor-Statistik (63 px) Karten-Lücken; nachher 0. Breite: Inhaltsbereich = volle Breite zwischen den Seitenleisten (840/1366, 1394/1920); vorher zu schmal: Wochen-Checkliste und Plugins (Panel 640 px, 47–80 %), Spielersuche (720 px, 53–90 %) → nachher keine Elemente unter 95 %.
Screenshots: /tmp/claude-0/-home-user/31e02857-c6ba-52f5-92db-f58542b7414f/scratchpad/masonry/shots/d2-before-1366-vaultstats.png ↔ d2-after-1366-vaultstats.png, d2-before-1366-loadouts.png ↔ d2-after-1366-loadouts.png, d2-after-settings-1366.png.

## Offene Punkte
- Handy-Breite nicht relevant (Fenster min. 980 px).

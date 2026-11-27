# Notizen zum Update 0.10.0 (für den Koordinator)

Version in `package.json` ist **nicht** angehoben (steht noch auf 0.9.1), README nicht bearbeitet.

## Backlog

- Einstellungen nutzen die volle Breite, ab 1280 px Fensterbreite zwei Spalten (`.setup` als Raster; bei einer ungeraden Zahl von Karten geht die letzte über beide Spalten). In `docs/BACKLOG.md` als erledigt (0.10.0) abgehakt.

## 20 neue Funktionen (DE, kurz)

1. **Exotics je Klasse** – alle exotischen Rüstungsteile je Klasse und alle exotischen Waffen, nach Fach: im Besitz / in der Sammlung (abholbar) / fehlt, mit Zähler.
2. **Sammlungs-Lücken** – alles, was in den Sammlungen fehlt, gruppiert nach Herkunft (Raid, Xûr, Dämmerung …), mit Suche und Filter (Waffen, Rüstung, Exotisch).
3. **Fast geschafft & abholbereit** – Triumphe ab 50/60/75/90 % Fortschritt mit Zielen, dazu Triumphe, deren Belohnung nur noch abgeholt werden muss.
4. **Vergleichs-Seite** – bis zu 4 Waffen nebeneinander (eigene Exemplare oder aus der Datenbank), bester Wert je Zeile markiert; „⚖ Vergleichen“ im Gegenstands-Popup und in der Detail-Ansicht.
5. **Perk-Suche** – welche eigenen Waffen einen Perk gewürfelt haben (auch nicht eingesetzte Optionen), eingesetzte markiert.
6. **Tresor-Statistik** – Belegung x/700 mit Warnfarbe, Aufteilung nach Seltenheit, Waffen-Typ, Element, Klasse, Fach, häufigste Duplikate.
7. **Schwache Rolls finden** – in „Tresor aufräumen“: Waffen, für die die God-Roll-Liste Empfehlungen hat, die das eigene Exemplar aber nicht (auch nicht zu ¾) trifft; alle auf einmal als „zerlegen“ markierbar.
8. **Loadout-Schutz** – Teile aus eigenen Loadouts tauchen in der Aufräumhilfe nicht als Zerlege-Vorschlag auf.
9. **Loadout-Prüfung** – eigene Loadouts zeigen fehlende (zerlegte) Teile grau mit Hinweis und wie viele Teile im Tresor liegen.
10. **Loadouts teilen** – „🔗 Teilen“ kopiert einen Code (`D2NL1:…`); „📥 Importieren“ legt das Loadout an und nimmt bei fremden Codes das stärkste eigene Exemplar desselben Gegenstands.
11. **Tags & Notizen-Übersicht** – alle getaggten/notierten Gegenstände mit Filter je Tag, direkt änderbar; verwaiste Einträge (zerlegte Gegenstände) mit einem Klick aufräumen.
12. **Kopfgelder & Quests** – je Charakter mit Zielen, Fortschrittsbalken, Ablaufzeit, „abgelaufen“ und „✔ abgeben“; Filter Kopfgelder/Quests/Fertig.
13. **Ruf-Ränge** – Rang, Fortschritt bis zum nächsten Rang und Zurücksetzungen bei allen Händlern mit Ruf, je Charakter.
14. **Höchstes Licht** – stärkster Gegenstand je Fach (Inventar + Tresor) je Charakter, mögliches Basis-Licht, schwächstes Fach rot markiert.
15. **Aktivitäts-Auswertung** – letzte 50/100/250 Aktivitäten (ein oder alle Charaktere): Summen, Abschlussquote, nach Modus, meistgespielt, nach Wochentag, **diese Woche vs. letzte Woche**.
16. **Aktivitäten als CSV** – Verlauf (bis 250 je Charakter) als CSV für Excel (Semikolon, Formel-Schutz).
17. **Waffen-Nutzung** – Kills und Präzisions-Anteil je Waffe über alle Charaktere, Ranking und Verteilung nach Waffen-Typ.
18. **Händler: „NEU“ / „✔ hast du“** – Angebote bei allen Händlern und Xûr zeigen, was dir in der Sammlung noch fehlt und was du schon besitzt.
19. **Postmeister-Warnung** – Startseite warnt ab 15/21 Gegenständen je Charakter (mit wichtigen Teilen und „Abholen“-Knopf); dazu optionale Benachrichtigung.
20. **Schnellsprung & Tastenkürzel** – Strg + K öffnet eine Seitensuche (Enter springt), „/“ fokussiert die Inventarsuche; neue Benachrichtigung „Täglicher Reset“; Tastenkürzel-Hilfe ergänzt.

## English README text

### New in 0.10.0

- **Settings use the full width** – two columns on wide windows.
- **Exotics per class** – every exotic armor piece per class and every exotic weapon by slot: owned, in collections, or still missing.
- **Collection gaps** – everything you are missing, grouped by source (raid, Xûr, Nightfall …), with search and filters.
- **Almost there & ready to claim** – triumphs close to completion (adjustable threshold) with their objectives, plus triumphs whose rewards only need to be claimed.
- **Compare page** – up to four weapons side by side (your own rolls or from the item database), best value per stat highlighted; “Compare” button in the item popup and the detail panel.
- **Perk search** – find which of your weapons rolled a perk, including unselected options.
- **Vault statistics** – vault usage (x/700) and breakdown by rarity, weapon type, element, class, slot and most frequent duplicates.
- **Weak rolls** – the vault cleanup lists weapons that have wish-list recommendations but whose roll matches none of them; tag them all for dismantling at once.
- **Loadout protection & check** – items used in your loadouts are never suggested for dismantling; loadouts show missing and vaulted items.
- **Share loadouts** – copy a loadout code and import codes from friends (missing exact items are replaced by your strongest copy of the same item).
- **Tags & notes overview** – all tagged and annotated items in one list, editable, with one-click cleanup of entries for items that no longer exist.
- **Bounties & quests** – per character with objectives, progress, expiry and “ready to turn in”.
- **Reputation ranks** – rank, progress and resets for every vendor reputation.
- **Highest power** – strongest item per slot and character, achievable base power, weakest slot highlighted.
- **Activity insights** – last 50/100/250 activities: totals, completion rate, by mode, most played, by weekday, this week vs. last week – with CSV export.
- **Weapon usage** – kills and precision share per weapon across all characters.
- **Vendor markers** – vendor and Xûr offers are marked “new” (missing from your collections) or “owned”.
- **Postmaster warning** – the overview warns when a postmaster has 15 or more items; optional desktop notification.
- **Quick jump** – Ctrl + K opens a page search, “/” focuses the inventory search; optional daily reset notification.

## NSFW-Text

– keiner (D2 Nexus hat keine NSFW-Inhalte).

## Bungie-API (alle öffentlich dokumentiert)

- `GET /Destiny2/{type}/Profile/{id}/?components=…` – zusätzlich Komponente **301** (ItemObjectives) für Kopfgelder/Quests; 700/800/900 (Triumphe, Sammlungen, Knoten).
- `GET /Destiny2/{type}/Profile/{id}/Character/{cid}/Vendors/?components=400,401,402` – Angebote und `progression` (Ruf).
- `GET /Destiny2/{type}/Account/{id}/Character/{cid}/Stats/Activities/` – Verlauf (Auswertung, CSV).
- `GET /Destiny2/{type}/Account/{id}/Character/{cid}/Stats/UniqueWeapons/` – Waffen-Nutzung.
- Manifest-Tabellen: InventoryItemLite, Collectible, Record, Objective, Stat, Vendor, Progression, InventoryBucket.

## Geänderte / neue Dateien

- neu: `backend/insights.js` (reine Auswerte-Funktionen), `tests/insights.test.js` (24 Tests), `docs/update-0.10.md`
- geändert: `backend/app.js` (neue Methoden + Whitelist `METHODS`, Benachrichtigungs-Optionen `daily`/`post`, Händler über `markSales`), `backend/d2.js` (`recordsRaw`, `vendorsRaw`, `activityHistory`, `uniqueWeapons`, Komponente 301), `main.js` (Tages-Reset- und Postmeister-Benachrichtigung), `renderer/app.js` (12 neue Seiten, Navigation, Schnellsprung, Loadout teilen/importieren, Aufräumhilfe, Händler-Marker, Startseite), `renderer/app.css` (Einstellungs-Raster, neue Seiten), `tests/fixture.js` (zusätzliche Manifest-Tabellen), `docs/BACKLOG.md`
- Keine neuen Pakete.

## Tests

`npm test`: 78 Tests grün (54 alt + 24 neu), nur Attrappen.

## Offene Punkte

- Oberfläche nur per Attrappen-Probelauf (Node, ohne Electron) geprüft, nicht im echten Fenster – bitte einmal Sichtprüfung der neuen Seiten und der Einstellungen (zwei Spalten) machen.
- Die Navigation ist länger geworden (Ausrüstung 10, Fortschritt 11 Einträge); Alt + 1…9 zielt weiter auf die ersten neun Einträge. Ggf. später Abschnitte einklappbar machen.
- „Höchstes Licht“ rechnet mit dem Durchschnitt der 8 Fächer (ohne Artefakt-Bonus); bei Rüstung mit Klassen-Bindung nur passende Klasse.
- „Schwache Rolls“ braucht die God-Roll-Liste (Einstellungen → Allgemein); ohne Liste erscheint ein Hinweis.
- Tresor-Größe fest auf 700 Plätze.

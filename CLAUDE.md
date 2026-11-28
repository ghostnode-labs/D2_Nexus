# D2 Nexus – working rules

- Answer the owner in **German**; decide sensibly yourself instead of asking ("wähle immer die logische Anforderung").
- D2 Nexus = Destiny-2 companion app by GhostNode (Electron, like VRC Nexus). Name: **D2 Nexus**.
- No secrets in code, Git or chat: Bungie API key, OAuth client secret and tokens only in the app settings (encrypted via Electron safeStorage) or as environment variables / GitHub secrets. Never ask for passwords.
- Built-in Bungie app: `D2_API_KEY` / `D2_CLIENT_ID` are GitHub Actions secrets, written to `backend/builtin.json` at build time (`scripts/builtin.js`, git-ignored). The client secret lives only on the website server (`d2auth.php` broker, env `GN_BUNGIE_CLIENT_SECRET`).
- Open libraries, public APIs and similar are generally allowed (owner's OK, 2026-11-28; API keys only as secrets/env, respect terms of use) – prefer well-known publishers (e.g. Google/AndroidX, Microsoft, OpenJS/Electron, buttplugio, Signal, official org packages) that are actively maintained; add when they bring real value, pin versions, check the license, prefer built-ins for small things. Currently the runtime uses only built-ins (fetch, crypto). Dev: electron, electron-builder.
- **Layout: always the 4-column grid (masonry)** – four equal columns (2 on narrow, 1 on phones); every card is S (1 col), M (2, default), L (3) or XL (4, full width) via class `sz-s|m|l|xl`; free space on the right is filled, no gaps, no overlaps (owner, 2026-11-28). Check all pages before pushing.
- **Layout: always use the full width between the sidebars** (no max-width containers). **Basic rule: windows and pop-ups always sit between the sidebars (sidebar | content | sidebar)** – sidebars stay visible (owner, 2026-11-28).
- Tests with mocks only, never against real Bungie accounts: `npm test` (node:test). Fixtures in `tests/fixture.js`.
- Do not copy code or design from other Destiny tools (DIM, Ishtar, Braytech, light.gg …); own implementation, own design.
- UI texts German; README in English with "### New in X".
- Renderer: no inline scripts (CSP), all clicks via `data-act`; IPC only through the whitelist `METHODS` in `backend/app.js`.
- Every push to `main` runs the tests and publishes a release (`.github/workflows/release.yml`, tag `v<package.json version>`). Bump `version` for a new release; same version = files replaced.
- Commit messages neutral.
- Related: website `https://ghostnode-labs.dev` (repo ghostnode-labs/ghostenode), app VRC Nexus (ghostnode-labs/vrc_nexus), Discord bot (ghostnode-labs/node_discord).
- **Design rules (owner, 2026-11-28): always follow the skills `apple-design` and `brand-guidelines`.** `apple-design` = Apple HIG as principles (readable text ≥ 12px, contrast ≥ 4.5:1 in every theme, hit targets ≥ 28px / 44px touch, visible focus, keyboard use, reduced motion/transparency/increased contrast respected, blur only on floating layers, one prominent action per view). `brand-guidelines` = only its principles applied to GhostNode's own identity: calm base colours, one primary accent plus at most two secondary accents, one heading font and one body font, text colour chosen by background. The Anthropic palette itself (#141413 / #faf9f5 / #b0aea5 / #e8e6dc, accents #d97757 orange, #6a9bcc blue, #788c5d green; Poppins headings / Lora body with Arial / Georgia fallback, fonts not bundled) exists only as the optional theme **"Warm"**; the GhostNode look (dark, cyan/gold) stays the default.

## What the parts do
- `main.js` / `preload.js` – Electron main process and the IPC bridge (whitelist `METHODS` in `backend/app.js`).
- `backend/bungie.js` – official Bungie API (OAuth via the website broker `d2auth.php`), `manifest.js` (item database), `d2.js` (characters, inventory, vault, loadouts), `godroll.js` (wish lists / roll rating), `optimizer.js` (armor stats), `insights.js` (statistics, collections, triumphs), `social.js` (clan/friends), `market.js` + `plugins.js` + `plugin-host.js` + `nxp.js` (plugins, shared format with VRC Nexus), `gnaccount.js` (GhostNode account), `updater.js`, `store.js` (local settings, tags, notes, loadouts), `builtin.js` (built-in Bungie app from CI secrets).
- `renderer/` – UI (German, 4-column grid, no inline scripts); `tests/` – mocked tests; `scripts/` – build helpers.

## Backup policy
- **Git is the backup for code.** Commit locally after every finished step; every push to `main` publishes a release, so push only finished, tested work. Unfinished work goes to a branch **`backup/<topic>`** (the release workflow runs on `main` only).
- **Before risky operations** create `git branch backup/<date>-<topic>`; never force-push `main`.
- **User data** (tags, notes, loadouts, settings, tokens) lives only in the user's app data folder – never in Git. Tokens/keys stay encrypted with Electron safeStorage. Changes to the store format must migrate on start and keep a copy of the old file.

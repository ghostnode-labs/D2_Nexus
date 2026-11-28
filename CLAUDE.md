# D2 Nexus – working rules

- Answer the owner in **German**; decide sensibly yourself instead of asking ("wähle immer die logische Anforderung").
- D2 Nexus = Destiny-2 companion app by GhostNode (Electron, like VRC Nexus). Name: **D2 Nexus**.
- No secrets in code, Git or chat: Bungie API key, OAuth client secret and tokens only in the app settings (encrypted via Electron safeStorage) or as environment variables / GitHub secrets. Never ask for passwords.
- Built-in Bungie app: `D2_API_KEY` / `D2_CLIENT_ID` are GitHub Actions secrets, written to `backend/builtin.json` at build time (`scripts/builtin.js`, git-ignored). The client secret lives only on the website server (`d2auth.php` broker, env `GN_BUNGIE_CLIENT_SECRET`).
- Open libraries, public APIs and similar are generally allowed (owner's OK, 2026-11-28; API keys only as secrets/env, respect terms of use) – prefer well-known publishers (e.g. Google/AndroidX, Microsoft, OpenJS/Electron, buttplugio, Signal, official org packages) that are actively maintained; add when they bring real value, pin versions, check the license, prefer built-ins for small things. Currently the runtime uses only built-ins (fetch, crypto). Dev: electron, electron-builder.
- **Layout: always use a masonry grid** for cards of different heights (owner, 2026-11-28) – no empty gaps under shorter cards; build new pages that way and check all pages before pushing.
- **Layout: always use the full width between the sidebars** (no max-width containers leaving empty space); exception: popups/dialogs – but profile popups also use the full width (owner, 2026-11-28).
- Tests with mocks only, never against real Bungie accounts: `npm test` (node:test). Fixtures in `tests/fixture.js`.
- Do not copy code or design from other Destiny tools (DIM, Ishtar, Braytech, light.gg …); own implementation, own design.
- UI texts German; README in English with "### New in X".
- Renderer: no inline scripts (CSP), all clicks via `data-act`; IPC only through the whitelist `METHODS` in `backend/app.js`.
- Every push to `main` runs the tests and publishes a release (`.github/workflows/release.yml`, tag `v<package.json version>`). Bump `version` for a new release; same version = files replaced.
- Commit messages neutral.
- Related: website `https://ghostnode-labs.dev` (repo ghostnode-labs/ghostenode), app VRC Nexus (ghostnode-labs/vrc_nexus), Discord bot (ghostnode-labs/node_discord).

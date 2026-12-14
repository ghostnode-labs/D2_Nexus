# D2 Nexus

**D2 Nexus** is GhostNode's Destiny 2 companion for Windows and Linux. It is built in the same style as VRC Nexus, but for Destiny 2.

It talks directly to the official Bungie API. No GhostNode server is involved, and your keys stay on your PC.

> D2 Nexus is not affiliated with or endorsed by Bungie. Destiny is a trademark of Bungie, Inc.

## The meaning of GhostNode

- **Ghost** stands for privacy, digital self-determination and independence from big tech companies.
- **Node** stands for networking, decentralised infrastructure and independent digital nodes.
- **Labs** stands for development, research, open source and innovation.

### New in 0.11.0 – security update
- **Signed updates:** the app only installs an update when its GhostNode signature (Ed25519, checked against the key built into the app) matches name, version, size and checksum; anything else is deleted and refused.
- **Electron 45** (supported release line) and a stricter content security policy (`object-src`, `base-uri`, `form-action`, `frame-src`, `worker-src`).
- **Navigation lock:** the window can only show its own page; external links open only as https without credentials.
- **Plugins:** shared plugin host with VRC Nexus 9.4 (heartbeat, no signals to other processes).
- Release builds only run from `main` and version tags; GitHub Actions are pinned to commit hashes.

### New in 0.10.2
- **Design rules**: the interface now follows Apple's Human Interface Guidelines as principles (same base as the GhostNode website): text is at least 12 px, muted text reaches 4.5:1 contrast, one system UI font stack plus one monospace stack, hit targets of at least 28 px (44 px on touch), visible keyboard focus, icon-only buttons carry an `aria-label`, menu entries are reachable by keyboard, links in running text are underlined. Reduced motion, reduced transparency, increased contrast and forced colours are respected. Blur stays on the pop-up backdrop only. The D2 Nexus look (dark, cyan/gold) is unchanged.
- **Optional theme "Warm"** (Settings, colour scheme): a light theme (#faf9f5 background, #141413 text, #e8e6dc cards, #b0aea5 borders, accents #d97757 / #6a9bcc / #788c5d). Text colours are darkened variants so everything stays at 4.5:1 or better. Headings use Poppins with Arial fallback, body text Lora with Georgia fallback (font lists only, nothing is bundled). The choice is stored in the settings (validated) and applied before the first paint, so there is no flicker. The default theme stays "Nexus".

### New in 0.10.1

- **Masonry layout:** card grids no longer leave empty gaps under shorter cards; pages and the item inspector now use the full width.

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

### New in 0.9.1

- Fix: the inventory could stop loading with “nameOf(...).toLowerCase is not a function” when an item carried a perk without a name in the Bungie manifest. Such perks are now simply skipped when checking god rolls.

### New in 0.9.0

- **Weapon & armor popup**: a large detail view for any weapon or armor piece. Open it by clicking an item on a guardian profile, at vendors and Xûr, in collections or in the item database. In the inventory, right-click an item or use "⤢ Großansicht".
  - Shows the screenshot banner, icon with season watermark, type, rarity, element, ammo type, power and flavor text.
  - Shows the intrinsic frame or exotic perk, all stats as bars, and the source and season.
  - **All possible perks per column**: barrel, magazine, traits and so on. The perks of the opened copy are highlighted (also for other guardians' items, if their privacy allows it), ⭐ marks perks from the community wish list and ♥ marks your favorite perks.
  - **Recommended rolls** with notes.
  - **Your copies** of the item with power, location and how close each is to a recommended roll (⭐ god roll / %), with buttons to open them in the inventory.
- **🗃 Weapon database** (menu "Mehr"): search all legendary and exotic weapons and armor in the Destiny manifest by name or type. Filter by weapons/armor, rarity, element and class. No sign-in needed.
- Full item definitions and perk sets are loaded on demand from the Bungie API and kept in memory.

### New in 0.8.0

- **Guardian profiles**, like the profile view in VRC Nexus. Open one from the right sidebar (click a person → 👤 Profil), the Friends page, the clan list or the player search. A profile shows:
  - the emblem as picture and banner, Bungie name, clan, and what the player is doing right now (or when they last played)
  - guardian rank, triumph score, hours played and highest light
  - status text and "about" from Bungie.net
  - every character with class, race, title, light, play time and the equipped weapons and armor (exotics highlighted)
  - lifetime PvE and PvP statistics and the clan
  - buttons for a direct message (D2 Nexus chat), the Bungie.net profile and a refresh
- Only public data from the Bungie API is used. If a player has set parts of their profile to private on Bungie.net, those parts are left out and the page says so.

### New in 0.7.2

- **Emblems in the friends list**: friends and clan members show the emblem of their most recently played character as their picture, with the emblem background as a banner behind the row. This works in the right sidebar, on the Friends page and in the clan list.
  - The online/offline dot sits on the emblem's corner.
  - Emblems are loaded quietly in the background (at most 80 at a time, 2 requests in parallel) and remembered for 12 hours.

### New in 0.7.1

- **News images are back.** Bungie now serves news images from `images.contentstack.io`, which the app's content security policy blocked. That host is now allowed (images only). If an article has no image, its card shows your emblem instead.
- **Your emblem as profile picture and banner**: the account box at the top left shows the emblem of your most recently played character as the picture, with the emblem background as a banner behind it.

### New in 0.7.0

- **Shared plugin system with VRC Nexus**: D2 Nexus now uses the same `.nxp` plugin format as VRC Nexus.
  - A plugin with `"apps": ["vrc", "d2"]` in its `plugin.json` runs in both apps.
  - Every plugin runs in its own sandboxed process (Node permission model) and only gets the rights you confirm.
  - The app draws the plugin UI itself from building blocks; plugins never inject HTML.
  - Plugins with a UI get their own menu entry under "Plugins".
  - New rights: `destiny` (characters, inventory, milestones, vendors, clan, activity) and `ghostnode` (your GhostID). VRC-only rights are shown but never granted in D2 Nexus.
- **Shared marketplace**: "🧩 Plugins & Marktplatz" lists plugins from the GhostNode marketplace (`ghostnode-labs.dev/market.php`) with tags and game filter. The catalog is Ed25519-signed and every package is checked by size and SHA-256. You can also install `.nxp` files directly.
- **GhostID** (Settings → ◈ GhostID): sign in with your GhostID in the browser (OAuth PKCE, including two-factor). No ID to type in, and the sign-in stays saved (encrypted) until you sign out.
- **GhostNode admin panel as a plugin** (bundled, works in D2 Nexus and VRC Nexus): server overview, plugin review (approve/reject), user list with lock/unlock, audit log, D2 chat moderation and announcements. The website checks admin rights on every request.
- The renderer-JS plugin system from 0.6.0 has been removed.

### New in 0.6.0

- **"Currently doing" without clicking**: the clan page and the right sidebar ask Bungie directly what every online member is doing, for example "▶ Vault of Glass" or "in orbit / menu". Results are cached for 2 minutes, with at most 3 requests at a time.
- **Plugin system**:
  - Plugins live in `renderer/plugins/<id>.js` and register with `D2.register({...})`.
  - They can add their own menu entries, pages and actions.
  - You turn them on or off under Settings → 🧩 Plugins.
- **Admin panel plugin**, only for Bungie accounts entered as D2 admins on the GhostNode website:
  - statistics (users, activity, messages, clans, login type)
  - message moderation: delete messages, block senders; DM contents stay private
  - user list with search, block/unblock, optionally removing their messages
  - 📢 announcements to all D2 Nexus users in a new read-only "Ankündigungen" (announcements) channel
  - The server checks every admin action itself.

### New in 0.5.0

- **God rolls & good rolls**
  - ⭐ marks weapons that have every perk of a recommended roll. All rolled perk options count, not just the plugged ones, and enhanced perks are matched by name.
  - ◆ marks good rolls:
    - at least ¾ of a recommended roll
    - or 2 of your favorite perks
    - or armor whose stat total is in the top 15 % of your pieces for that slot
  - Search with `is:godroll` / `is:gut`.
  - The hover card shows the roll notes.
  - In the item details, click a rolled perk to mark it as a favorite perk.
  - Data: the open community wish list "voltron" by 48klocs and contributors (github.com/48klocs/dim-wish-list-sources, MIT license). It is checked daily and cached locally; you can switch to "choosy_voltron" or your own list URL.
- **Friends & chat in the right sidebar**
  - Bungie friends and clan members merged into one list, online first, with search.
  - Click a person to see their current activity and light.
  - Optional toast when friends come online.
  - Chat with D2 Nexus users: a clan channel and direct messages. It runs through the GhostNode server (MySQL) and identifies you by your Bungie sign-in, so no extra account is needed. Messages are kept for 30 days.
  - Hide or show the sidebar with `F` or 👥.
- Scrollbars removed from the side panels, the navigation is more compact, and the item details now open as a drawer over the right sidebar.

### New in 0.4.1

- First build with the built-in Bungie app enabled: just sign in.

### New in 0.4.0

- **Bungie API built in**: just click "Sign in with Bungie". You no longer need your own Bungie application.
  - API key and OAuth client ID are injected at build time from the GitHub secrets `D2_API_KEY` and `D2_CLIENT_ID`. They are never in the repository.
  - The OAuth **client secret never ships with the app**. The code exchange and token refresh go through the GhostNode server (`https://ghostnode-labs.dev/d2auth.php`), so users stay signed in for about 90 days.
  - "Advanced" in the settings still lets you use your own Bungie application.

### New in 0.3.0

- **Info hover**
  - Hovering over an item shows a card with light, tier, damage type, location, locked/masterwork/crafted status, armor stats with total, perks, energy, tag and note, and a duplicate hint.
  - Menu entries and important buttons explain themselves on hover.
  - Can be switched off; the delay is adjustable.
- **Auto update, like VRC Nexus**
  - Checks GitHub releases at start and every 4 hours.
  - You choose between "just tell me" and "install automatically".
  - Supports the Windows installer, the portable EXE (replaced in place) and the Linux AppImage.
  - Shows download progress (also in the taskbar) and the release notes.
- **Settings in tabs**: Bungie account, General, Notifications, System & Updates, About.
- **System**
  - Tray icon with quick menu.
  - Closing keeps D2 Nexus running in the tray, so Xûr and reset notifications still arrive.
  - Optional start with the system, start minimized.
  - Window size and position are remembered.
  - Custom title bar on Windows.
- Optional automatic inventory refresh (every 1–10 min).
- You can choose the start page.

### New in 0.2.0

- **Raids & dungeons**: clear counter across all characters, with:
  - difficulties merged
  - clears per class
  - fastest clear, total time, kills and deaths
  - a small raid rank
- **Guardian card**: a 1200×630 PNG to share, with light, guardian rank, play time, triumph score, titles, raids and dungeons.
- **Random loadout** 🎲: rolls weapons (and optionally armor) from your whole collection, with at most one exotic, and equips them.
- **Weekly checklist**: editable, clears itself at the weekly reset, and throws confetti when everything is done.
- **Compare items**: mark one item, open another, and see light and stats side by side with differences.
- **CSV export** of the inventory, safe against spreadsheet formula injection.
- **Daily and weekly reset countdowns** on the start page.
- **Themes**: Nexus, Solar, Arc, Void, Stasis, Strand, Prismatic.
- **Ghost quips** in the sidebar: click it or press `G` for the next one.
- **Keyboard shortcuts**:
  - `Alt+1…9` jumps to a page
  - `?` opens the help
  - `Ctrl+F` searches
  - `F5` reloads
  - `Esc` closes the detail panel

### New in 0.1.1

- The left menu and the detail panel stay in place; only the content area scrolls.

### New in 0.1.0 (first release)

- **Sign in with Bungie** (OAuth)
  - The sign-in opens in its own window.
  - Supports cross save and choosing a platform.
  - Tokens are stored encrypted (OS keychain via Electron safeStorage).
- **Inventory**
  - Shows all characters and the vault side by side, plus the postmaster.
  - Move items by drag & drop. Hold Shift while dropping to also equip the item.
  - Equip, lock or unlock items.
  - Change sockets for free plugs (shaders, ornaments, mods, switchable perks).
  - Add tags and notes.
  - Search syntax:
    - `is:exotic`, `is:dupe`, `is:weapon`, `is:armor`, `is:solar`
    - `power:>2000`, `total:>=65`
    - `tag:favorit`, `perk:…`, `note:…`
    - prefix a term with `-` to negate it
- **Loadouts**
  - Your own D2 Nexus loadouts: save what you have equipped and apply it to any character. Items are fetched from the vault or another character automatically.
  - In-game loadouts: equip, save into a slot, or clear a slot.
- **Armor optimizer**
  - Finds the best combinations of helmet, gauntlets, chest, legs and class item.
  - Options: minimum per stat, weighting, a cap per stat, and a flat bonus for mods.
  - At most one exotic, or a specific exotic you choose.
  - Apply a result directly or save it as a loadout.
- **Vault cleanup**: suggests duplicates and low-stat armor and can tag them `zerlegen` ("dismantle"). D2 Nexus never deletes anything.
- **Week & milestones**
  - Countdown to the weekly reset.
  - Rotating activities.
  - Your weekly reward progress per character.
- **Season**: season rank and progress to the next rank.
- **Triumphs & titles**: triumph score, seals with progress, and the full triumph tree with objectives.
- **Collections**: the full collection tree, with owned and missing items.
- **Vendors**: all vendors per character with prices and refresh timers.
- **Xûr**: what he sells and when he is around.
- **Clan**: members with online status, plus "what is this player doing right now".
- **Friends**: your Bungie.net friends with online status.
- **Player search**: search by Bungie name (`Name#1234`) or name prefix.
- **Activities**: history per character, filtered by mode (raid, dungeon, Crucible, Gambit, strikes, Nightfall). Click an activity to open its post-game report.
- **Statistics**: lifetime PvE, PvP and total.
- **News & alerts**: Bungie news and global alerts (maintenance etc.).
- **Notifications**: when Xûr arrives and at the weekly reset.
- **Item names in 10 languages**: the Destiny manifest is cached locally per version and language.

## Setup (maintainers, once)

1. Create **one** Bungie application at <https://www.bungie.net/en/Application>:
   - OAuth client type: `Confidential`
   - Redirect URL: `https://ghostnode-labs.dev/d2-callback`
   - Scopes: read Destiny 2 information, move/equip gear, read BNet friends
2. In GitHub → this repository → *Settings → Secrets and variables → Actions*, add two secrets: `D2_API_KEY` (API key) and `D2_CLIENT_ID` (OAuth client_id).
3. Give the website server the API key, client ID and client secret:
   - either with `ghostnode-root.sh secrets` (`GN_BUNGIE_KEY`, `GN_BUNGIE_CLIENT_ID`, `GN_BUNGIE_CLIENT_SECRET`)
   - or in the admin section at the bottom of `d2nexus.php`

Users then only have to sign in.

## Own Bungie application (optional, Settings → Advanced)

D2 Nexus needs your own free Bungie application:

1. Go to <https://www.bungie.net/en/Application> and choose **Create New App**.
2. **OAuth Client Type**: `Confidential` keeps you signed in for about 90 days. `Public` also works, but then you must sign in again every hour.
3. **Redirect URL**: `https://ghostnode-labs.dev/d2-callback`
   - The page does not have to exist. D2 Nexus intercepts the redirect.
   - You can use any other https URL, as long as it matches the one in D2 Nexus settings.
4. **Scopes**:
   - Read your Destiny 2 information
   - Move or equip Destiny gear
   - Read your BNet friends
5. **Origin Header**: leave it empty.
6. In D2 Nexus → **Einstellungen** (Settings), enter the API key, the OAuth client_id and, for a Confidential app, the client_secret.
7. Click **Mit Bungie anmelden** (Sign in with Bungie).

## Download

Every push to `main` builds a release:

- Windows: setup or portable `.exe`
- Linux: AppImage or tar.gz

**Portable data on a USB stick:** put a folder named `D2-Nexus-Daten` next to the portable `.exe`. All data is then stored there.

## Development

```
npm ci
npm start      # run the app
npm test       # tests (node:test, mocks only – never real Bungie accounts)
npm run dist   # Windows build
```

| Path | Contents |
|---|---|
| `main.js` / `preload.js` | Electron main process: window, Bungie sign-in, notifications. IPC is whitelisted. |
| `backend/bungie.js` | API client: API key, OAuth, token refresh, throttling. |
| `backend/manifest.js` | Destiny manifest: loads only the needed tables, slims them down and caches them. |
| `backend/d2.js` | Profile, inventory, actions, vendors, milestones, records, clan, activities, stats. |
| `backend/optimizer.js` | Armor optimizer: Pareto filter plus search with pruning. |
| `backend/app.js` | Settings, sign-in, loadouts, tags, and the allowed IPC methods. |
| `backend/plugins.js`, `plugin-host.js`, `nxp.js` | Plugin system (same format as VRC Nexus, see `docs/PLUGINS.md`). |
| `backend/market.js` | Shared plugin marketplace (signed catalog). |
| `backend/gnaccount.js` | GhostID sign-in (OAuth PKCE, shared with VRC Nexus). |
| `plugins/src/` | Bundled plugins, packed by `node scripts/build-plugins.js`. |
| `renderer/` | User interface: HTML, CSS and JS, no framework, strict CSP. |

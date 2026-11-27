# Plugins for D2 Nexus (and VRC Nexus)

D2 Nexus and VRC Nexus share one plugin format and one marketplace. A plugin is a `.nxp` file (a ZIP) with a `plugin.json` and a main script.

## plugin.json

```json
{
  "format": 1,
  "id": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "author": "you",
  "description": "What it does",
  "icon": "🧩",
  "main": "main.js",
  "apps": ["vrc", "d2"],
  "nexus": ">=8.1.0",
  "d2nexus": ">=0.7.0",
  "permissions": ["notify", "ghostnode"],
  "tags": ["admin", "tools"]
}
```

- `apps`: which apps the plugin is for: `vrc` (VRC Nexus), `d2` (D2 Nexus) or both. Without `apps`, the plugin counts as VRC-only.
- `nexus` / `d2nexus`: minimum app version for each app.
- `tags`: up to 8 tags, shown and filterable in the marketplace.

## Permissions

| Permission | VRC Nexus | D2 Nexus | Grants |
|---|---|---|---|
| `notify` | ✔ | ✔ | `nexus.notify(title, text)` |
| `net` | ✔ | ✔ | outgoing network access |
| `ghostnode` | ✔ | ✔ | `nexus.ghostnode.status()`, `login()`, `get(path, query)`, `post(path, body)`; uses the user's GhostNode sign-in |
| `destiny` | – | ✔ | `nexus.destiny.characters()`, `inventory()`, `milestones()`, `vendors(characterId)`, `clan()`, `activity(membershipType, membershipId)` |
| `chatbox`, `osc`, `game`, `vrchat` | ✔ | – | VRChat features (see the VRC Nexus docs) |

A permission of the other app is allowed in the package but never granted. Check `nexus.app.id` (`"vrc"` or `"d2"`) before calling app-specific namespaces.

The `ghostnode` permission only reaches these web API paths: `me`, `market`, `versions`, `versions/latest` and `admin/*` (`overview`, `market`, `market/review`, `users`, `users/active`, `audit`, `d2`). Admin paths only work for website accounts with admin rights; the website checks this on every request.

## Main script

```js
module.exports = nexus => {
  nexus.on('start', () => nexus.ui.set([
    { type: 'heading', text: 'Hello' },
    { type: 'text', text: 'Running in ' + nexus.app.name },
    { type: 'button', id: 'hi', label: 'Click me' }
  ]));
  // e = { id, type: 'click' | 'change', values: { inputId: value, … } }
  nexus.on('ui', e => { if (e.id === 'hi') nexus.notify('Hi', 'Clicked'); });
};
```

UI building blocks: `heading`, `text`, `button`, `input`, `toggle`, `list`, `stat`, `divider`, `select`. Storage (`nexus.storage`) and secrets (`nexus.secrets`) work the same in both apps.

## Publishing

Upload the `.nxp` at <https://ghostnode-labs.dev/market.php>. After an admin approves it, it appears in the marketplace of every app listed in `apps`.

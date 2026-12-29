# pterodactyl-style-zh API reference

[繁體中文](API.md)

This document covers the API the pterodactyl-style-zh theme **adds** to the panel: quick commands, the custom startup command, switching the core, database contents, the Minecraft tools, self-service servers, and the scopes of API keys. For the panel's own API see the official documentation; the theme does not change how it behaves, except for the limits described under [Key scopes](#key-scopes).

Applies to theme **v1.6.2** and later on Pterodactyl Panel **2.0.0**.

- [Basics](#basics)
- [Key scopes](#key-scopes)
- [Subuser permissions](#subuser-permissions)
- Client API (`ptlc_` keys)
  - [Quick commands](#quick-commands)
  - [Custom startup command](#custom-startup-command)
  - [Switching the core (egg)](#switching-the-core-egg)
  - [Database contents](#database-contents)
  - [Minecraft: server core](#minecraft-server-core)
  - [Minecraft: mods and plugins](#minecraft-mods-and-plugins)
  - [Minecraft: logs and crash analysis](#minecraft-logs-and-crash-analysis)
  - [Minecraft: players and settings](#minecraft-players-and-settings)
  - [Self-service servers (quotas)](#self-service-servers-quotas)
- [Application API (`ptla_` keys)](#application-api-ptla_-keys)
- [Activity log events](#activity-log-events)

---

## Basics

### Authentication

Every request carries an API key and asks for JSON:

```bash
curl "https://panel.example.com/api/client/servers/1a2b3c4d/quick-commands" \
  -H "Authorization: Bearer ptlc_YOUR_KEY" \
  -H "Accept: application/json"
```

| Key | Created under | Used for |
| --- | --- | --- |
| Client key `ptlc_…` | Account → API Keys | `/api/client/…`, acting as the key's owner |
| Application key `ptla_…` | Admin → API Keys | `/api/application/…`, administration |

### URL parameters

| Parameter | Meaning |
| --- | --- |
| `{server}` | The server's short identifier (such as `1a2b3c4d`) or its full UUID |
| `{database}` | The database's identifier, from the panel's own `GET /api/client/servers/{server}/databases` |

### Errors

Errors look the same as in the panel's own API:

```json
{
  "errors": [
    {
      "code": "AccessDeniedHttpException",
      "status": "403",
      "detail": "This action is unauthorized."
    }
  ]
}
```

| Status | Meaning |
| --- | --- |
| `403` | A permission is missing, or the key's scope does not include the action |
| `404` | The server does not exist, **or the key may not be used on it** |
| `409` | The server's state does not allow the action (for example changing the core while it runs) |
| `422` | Invalid parameters |
| `429` | Too many requests; see the rate limits below |

### Rate limits

On top of the panel's own limits, these endpoints allow at most:

| Endpoint | Per minute |
| --- | --- |
| `PUT …/quick-commands` | 30 |
| `POST …/explorer/query` | 60 |
| `GET …/explorer/export`, `POST …/explorer/import` | 10 |
| `POST …/minecraft/addons/install` | 30 |
| `GET …/minecraft/modrinth/*`, `GET …/minecraft/curseforge/*` | 60 |
| `POST …/minecraft/cores/install` | 10 |
| `PUT …/settings/egg` | 5 |
| `POST /api/client/quota/servers`, `PUT`/`DELETE …/quota` | 10 |

---

## Key scopes

### Client keys

Under **Account → API Keys**, the **Limit what it can do** button beside a key limits it to:

- **Some servers**: the key works only on the servers picked. Any request about another server answers `404`, as if the server did not exist (the server list, `GET /api/client`, is unchanged).
- **Some permissions**: the key can only use the [subuser permissions](#subuser-permissions) picked — the panel's own and the theme's `tools.*` and `minecraft.*`. A whole group can be picked, such as `minecraft.*`.

Rules:

- A key **never does more than its owner**. Where the owner is a subuser, the key can only use permissions that are both in the owner's subuser permissions and in the key's scope.
- A limited key **cannot use the admin API** (`/api/admin/…`), even when its owner is an administrator.
- Scopes **can only be changed in the panel**; calling `…/api-keys/scopes` with an API key is refused, so a key cannot lift its own limits.
- A key without a scope works exactly as before.
- Changing a scope is logged (`user:api-key.scope`), and every action taken with an API key shows which key it was.

### Application keys

The core `r_*` permissions of application keys (servers, nodes, users…) are unchanged. The theme's admin features are set separately under **Admin → API Keys → create or edit → Theme features**:

| Resource | Covers | Value |
| --- | --- | --- |
| `glass_usage` | Usage statistics, host monitoring, data retention and deletion | `0` none, `1` read, `3` read and write |
| `glass_quotas` | The default and per-user quotas for self-service servers | as above |
| `glass_appearance` | Theme colours, announcement, backgrounds | as above |
| `glass_server_options` | Whether each server may have its own startup command | as above |

`GET` needs read; every other method needs write.

---

## Subuser permissions

The theme adds two groups of permissions, picked on the Subusers page and in key scopes. Server owners and administrators hold all of them.

| Permission | Allows | Also needs |
| --- | --- | --- |
| `tools.quick-commands` | Adding, changing and removing quick commands (pressing one only needs `control.console`) | `control.console` |
| `tools.startup-command` | Writing the server's startup command, where an administrator allows it | `startup.update` |
| `tools.switch-core` | Moving to another core (egg) that shares a tag | `settings.reinstall` |
| `tools.database-browse` | Seeing tables and rows, downloading .sql | `database.view_password` |
| `tools.database-write` | Running SQL, importing .sql | `database.update` |
| `minecraft.players` | Whitelist, operators, bans, kicking players | |
| `minecraft.addons` | Installing, turning on or off and deleting mods and plugins | the matching `file.*` |
| `minecraft.version` | Changing the game version and server core | `file.create`, `file.update`, `file.delete` |
| `minecraft.motd` | Designing the MOTD, the server icon | |
| `minecraft.settings` | Changing `server.properties` | |
| `minecraft.crash` | Reading and analysing logs and crash reports | `file.read-content` |

Each endpoint below lists the permissions it needs; **all of them** are required.

---

## Quick commands

Quick commands are stored with the server, so they are the same on every device and for everyone who may use the console.

### List quick commands

`GET /api/client/servers/{server}/quick-commands`

Permissions: `control.console`

```json
{
  "object": "quick_commands",
  "attributes": {
    "commands": [
      { "label": "Save", "command": "save-all", "confirm": false },
      { "label": "Announce", "command": "say Event at 9 pm\nsave-all", "confirm": true }
    ]
  }
}
```

A `command` may have several lines; they are sent one after another. With `confirm` set, the panel asks before running it.

### Save quick commands

`PUT /api/client/servers/{server}/quick-commands`

Permissions: `control.console`, `tools.quick-commands`

Replaces the whole list.

| Field | Type | Description |
| --- | --- | --- |
| `commands` | array, required | Up to 24; may be empty |
| `commands[].label` | string | Button text, up to 32 characters; the command is shown when empty |
| `commands[].command` | string, required | Up to 2000 characters |
| `commands[].confirm` | boolean | Ask before running; `false` by default |

```bash
curl -X PUT "https://panel.example.com/api/client/servers/1a2b3c4d/quick-commands" \
  -H "Authorization: Bearer ptlc_YOUR_KEY" -H "Accept: application/json" -H "Content-Type: application/json" \
  -d '{"commands":[{"label":"Save","command":"save-all"},{"label":"Stop","command":"stop","confirm":true}]}'
```

The response is the same as listing them.

---

## Custom startup command

A user can change the command only after an administrator allows it for that server, under **Admin → Servers → a server → Startup → User Startup Command**.

### Whether it is allowed

The panel's own `GET /api/client/servers/{server}/startup` gains `custom_startup` in its `meta`:

```json
"meta": {
  "startup_command": "java -Xms256M -Xmx2048M -jar server.jar nogui",
  "raw_startup_command": "java -Xms256M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}} nogui",
  "custom_startup": {
    "allowed": true,
    "default": "java -Xms128M -XX:MaxRAMPercentage=95.0 -jar {{SERVER_JARFILE}}",
    "is_default": false,
    "builtins": [
      { "name": "SERVER_MEMORY", "value": "2048" },
      { "name": "SERVER_IP", "value": "0.0.0.0" },
      { "name": "SERVER_PORT", "value": "25565" }
    ]
  }
}
```

| Field | Meaning |
| --- | --- |
| `allowed` | Whether an administrator allows a custom command on this server |
| `default` | The egg's own startup command |
| `is_default` | Whether the egg's command is the one in use |
| `builtins` | The variables the panel fills in itself, with this server's values; the egg's variables are in `data` |

### Change the startup command

`PUT /api/client/servers/{server}/startup/command`

Permissions: `startup.update`, `tools.startup-command`

| Field | Type | Description |
| --- | --- | --- |
| `startup` | string or `null`, required | The new command, up to 4096 characters, with `{{VARIABLES}}`. `null` or an empty string goes back to the egg's command |

```json
{
  "object": "startup_command",
  "attributes": {
    "startup_command": "java -Xms256M -Xmx2048M -jar server.jar nogui",
    "raw_startup_command": "java -Xms256M -Xmx{{SERVER_MEMORY}}M -jar {{SERVER_JARFILE}} nogui",
    "custom_startup": { "allowed": true, "default": "…", "is_default": false, "builtins": [] }
  }
}
```

Answers `403` when it is not allowed. The new command is used the next time the server starts.

---

## Switching the core (egg)

A server can move to another egg that **shares a tag** with its current one (tags are set under Admin → Eggs).

### Eggs to switch to

`GET /api/client/servers/{server}/settings/eggs`

Permissions: `startup.read`, `tools.switch-core`

```json
{
  "object": "switchable_eggs",
  "attributes": {
    "current": { "id": 3, "name": "Paper", "description": "…", "icon": null, "tags": [{ "name": "Minecraft", "color": "#5B8731" }] },
    "eggs": [
      { "id": 5, "name": "Bungeecord", "description": "…", "icon": null, "tags": [{ "name": "Minecraft", "color": "#5B8731" }] }
    ]
  }
}
```

### Switch

`PUT /api/client/servers/{server}/settings/egg`

Permissions: `settings.reinstall`, `tools.switch-core`

| Field | Type | Description |
| --- | --- | --- |
| `egg_id` | integer, required | One of the `eggs` above |
| `keep_variables` | boolean | Keep the values of variables with the same name; `true` by default |
| `reinstall` | boolean | Reinstall after switching; `true` by default |

Answers `204`. While the server installs, is suspended or is being transferred it answers `409`.

---

## Database contents

Prefix: `/api/client/servers/{server}/databases/{database}/explorer`

### Tables

`GET …/explorer/tables`

Permissions: `database.view_password`, `tools.database-browse`

```json
{
  "object": "database_tables",
  "attributes": {
    "tables": [
      { "name": "homes", "type": "table", "engine": "InnoDB", "rows": 21, "size": 32768, "collation": "utf8mb4_unicode_ci" }
    ]
  }
}
```

`type` is `table` or `view`. `rows` is MySQL's estimate.

### Rows of a table

`GET …/explorer/tables/{table}`

Permissions: `database.view_password`, `tools.database-browse`

| Query | Description |
| --- | --- |
| `page` | Page number, 1 by default |
| `per_page` | Rows per page, 1–200, 50 by default |
| `sort` | Column to sort by (must exist) |
| `direction` | `asc` (default) or `desc` |

```json
{
  "object": "database_table",
  "attributes": {
    "name": "homes",
    "type": "table",
    "columns": [
      { "name": "id", "type": "int(11)", "nullable": false, "key": "PRI", "default": null, "extra": "auto_increment" }
    ],
    "page": 1,
    "per_page": 2,
    "total": 21,
    "estimated": false,
    "rows": [
      [{ "v": "1" }, { "v": "1" }, { "v": "home" }, { "v": null }]
    ],
    "create": "CREATE TABLE `homes` (…)"
  }
}
```

Each cell is `{ "v": value }`: a `null` value is NULL; binary data is `{ "v": "0x…", "t": "binary" }`; text over 2000 characters is cut and marked `"t": "truncated"`. For large tables `total` may be an estimate, shown by `estimated: true`.

### Run SQL

`POST …/explorer/query`

Permissions: `database.update`, `database.view_password`, `tools.database-browse`, `tools.database-write`

| Field | Type | Description |
| --- | --- | --- |
| `sql` | string, required | One statement, up to 100 KB |

```json
{
  "object": "database_query",
  "attributes": {
    "columns": ["id", "name"],
    "rows": [[{ "v": "1" }, { "v": "home" }]],
    "affected": null,
    "truncated": false,
    "duration": 0.4
  }
}
```

- At most 500 rows are returned, with `truncated: true` beyond that; a statement may run for 30 seconds
- A statement that returns no rows (`UPDATE`, `DELETE`…) reports the rows it changed in `affected` and is recorded in the activity log
- An error in the SQL itself still answers `200`, as `{ "attributes": { "error": "message" } }`

### Download (export .sql)

`GET …/explorer/export`

Permissions: `database.view_password`, `tools.database-browse`

Answers with an `application/sql` download holding the structure and rows of every table.

```bash
curl -o backup.sql "https://panel.example.com/api/client/servers/1a2b3c4d/databases/olejRejN/explorer/export" \
  -H "Authorization: Bearer ptlc_YOUR_KEY"
```

### Import .sql

`POST …/explorer/import` (`multipart/form-data`)

Permissions: `database.update`, `database.view_password`, `tools.database-browse`, `tools.database-write`

| Field | Type | Description |
| --- | --- | --- |
| `file` | file, required | A `.sql` file, up to 500 MB |
| `wipe` | boolean | Drop every table first (overwrite); `false` by default |

```bash
curl -X POST "https://panel.example.com/api/client/servers/1a2b3c4d/databases/olejRejN/explorer/import" \
  -H "Authorization: Bearer ptlc_YOUR_KEY" -H "Accept: application/json" \
  -F "file=@backup.sql" -F "wipe=1"
```

```json
{ "object": "database_import", "attributes": { "executed": 128, "error": null } }
```

Statements run in order and stop at the first that fails; `executed` counts those that ran and `error` says why it stopped.

---

## Minecraft: server core

Cores, versions and builds come from [MCJars](https://mcjars.app). Prefix: `/api/client/servers/{server}/minecraft`

### Cores

`GET …/cores`

Permissions: `minecraft.version`

```json
{
  "object": "minecraft_cores",
  "attributes": {
    "groups": [
      {
        "key": "recommended",
        "types": [
          {
            "key": "PAPER", "name": "Paper", "icon": "https://s3.mcjars.app/icons/paper.png", "color": "#3B2A22",
            "description": "…", "homepage": "https://papermc.io", "categories": ["plugins"],
            "experimental": false, "deprecated": false, "versions": 120, "builds": 6200
          }
        ]
      }
    ],
    "installed": { "type": "PAPER", "version": "1.21.4", "build": "#232", "installed": "2026-12-29T22:24:16+08:00" }
  }
}
```

`groups[].key` is one of `recommended`, `established`, `experimental`, `miscellaneous`, `limbos`. `installed` is the core last installed through the panel, or `null`.

### Versions

`GET …/cores/{type}` (for example `…/cores/PAPER`)

Permissions: `minecraft.version`

```json
{
  "object": "minecraft_core_versions",
  "attributes": {
    "versions": [
      { "id": "1.21.4", "type": "release", "supported": true, "java": 21, "builds": 232, "created": "2024-12-03T10:12:57", "latest": "#232" }
    ]
  }
}
```

### Builds

`GET …/cores/{type}/{version}`

Permissions: `minecraft.version`

```json
{
  "object": "minecraft_core_builds",
  "attributes": {
    "builds": [
      { "id": 233760, "name": "#232", "experimental": false, "created": "2025-06-09T10:18:55.778", "changes": ["Fix infinite loop in RegionFile IO"], "size": 51437498 }
    ]
  }
}
```

### Install a core

`POST …/cores/install`

Permissions: `minecraft.version`, `file.create`, `file.update`, `file.delete`

| Field | Type | Description |
| --- | --- | --- |
| `type` | string, required | The core, such as `PAPER` |
| `version` | string, required | The game version, such as `1.21.4` |
| `build` | integer, required | The build's `id` |

The server must be **stopped**, or it answers `409`. The new jar replaces the one the startup command runs; worlds, plugins and mods stay. When the version needs another Java, the panel switches to the egg's matching Docker image. The response is the same as the install progress.

### Install progress

`GET …/cores/install`

Permissions: `minecraft.version`

```json
{
  "object": "minecraft_core_install",
  "attributes": {
    "status": "running",
    "type": "FORGE",
    "version": "1.20.1",
    "build": "47.3.0",
    "step": 2,
    "steps": 3,
    "downloads": [{ "file": "libraries.zip", "size": 48211000, "done": 21000000 }],
    "message": null,
    "java": { "needed": 17, "image": "ghcr.io/pterodactyl/yolks:java_17", "changed": true }
  }
}
```

`status` is `idle` (nothing installing), `running`, `done` or `failed` (with the reason in `message`). Poll every 2–3 seconds while it runs; the panel moves on to the next step once the downloads finish.

---

## Minecraft: mods and plugins

Prefix: `/api/client/servers/{server}/minecraft`. `kind` is `mods` (the `/mods` folder) or `plugins` (the `/plugins` folder).

### Installed files

`GET …/addons?kind=plugins`

Permissions: `file.read-content`, `minecraft.addons`

```json
{
  "object": "minecraft_addons",
  "attributes": {
    "exists": true,
    "files": [
      { "name": "EssentialsX-2.20.1.jar", "enabled": true, "size": 3211448, "modified": "2026-12-26T15:05:04.247Z" },
      { "name": "OldPlugin.jar.disabled", "enabled": false, "size": 81234, "modified": "2026-11-02T09:00:00.000Z" }
    ],
    "folders": ["Essentials", "LuckPerms"]
  }
}
```

Turned-off files end in `.disabled`. `folders` are the plugins' settings folders, which can be deleted with a plugin.

### Turn on or off

`POST …/addons/toggle`

Permissions: `file.update`, `minecraft.addons`

| Field | Type | Description |
| --- | --- | --- |
| `kind` | string, required | `mods` or `plugins` |
| `name` | string, required | The file name, with or without `.disabled` |
| `enabled` | boolean, required | On or off |

Answers `204`. Applies after a restart.

### Delete

`POST …/addons/delete`

Permissions: `file.update`, `minecraft.addons` (and `file.delete`)

| Field | Type | Description |
| --- | --- | --- |
| `kind` | string, required | `mods` or `plugins` |
| `names` | string[], required | 1–100 files or folders, such as `["LuckPerms-Bukkit-5.4.141.jar", "LuckPerms"]` |

Answers `204`.

### Install

`POST …/addons/install`

Permissions: `file.update`, `minecraft.addons` (and `file.create`)

| Field | Type | Description |
| --- | --- | --- |
| `kind` | string, required | `mods` or `plugins` |
| `url` | string, required | The file's URL; only Modrinth (`cdn.modrinth.com`) and CurseForge download URLs are accepted |
| `filename` | string, required | The name to save it as, ending in `.jar` or `.zip` |

Answers `204`; Wings downloads the file straight onto the server.

### Sources

`GET …/sources`

Permissions: `file.read-content`, `minecraft.addons`

```json
{ "object": "minecraft_addon_sources", "attributes": { "sources": ["modrinth", "curseforge"] } }
```

`curseforge` is listed only after an administrator enters a CurseForge API key under **Admin → Settings → Advanced → Integrations**. Without one only `modrinth` is listed and the CurseForge endpoints answer `404`.

### Search Modrinth

`GET …/modrinth/search`

Permissions: `file.read-content`, `minecraft.addons`

| Query | Description |
| --- | --- |
| `kind` | Required, `mods` or `plugins` |
| `query` | Words to look for, up to 100 characters |
| `loader` | A loader, such as `paper`, `fabric`, `forge`, `neoforge` |
| `version` | A game version, such as `1.21.4` |
| `offset` | Results to skip (20 per page) |

```json
{
  "object": "modrinth_search",
  "attributes": {
    "total": 123,
    "hits": [
      {
        "id": "Vebnzrzj", "slug": "luckperms", "title": "LuckPerms", "description": "A permissions plugin/mod for Minecraft servers.",
        "author": "lucko", "downloads": 3391788, "icon": "https://cdn.modrinth.com/…", "categories": ["bukkit", "paper"], "versions": ["26.4.1", "1.21.4"]
      }
    ]
  }
}
```

### Files of a Modrinth project

`GET …/modrinth/projects/{project}/versions`

Permissions: `file.read-content`, `minecraft.addons`

| Query | Description |
| --- | --- |
| `loader` | Only files for this loader |
| `version` | Only files for this game version |

```json
{
  "object": "modrinth_versions",
  "attributes": {
    "versions": [
      {
        "id": "abc123", "name": "v5.5.95 (Bukkit)", "number": "5.5.95", "type": "release", "published": "2026-12-01T08:00:00Z",
        "loaders": ["paper", "spigot"], "game_versions": ["1.21.4"],
        "file": { "url": "https://cdn.modrinth.com/…/LuckPerms-Bukkit-5.5.95.jar", "name": "LuckPerms-Bukkit-5.5.95.jar", "size": 1512345 }
      }
    ]
  }
}
```

Up to 100, newest first. Pass `file.url` and `file.name` to Install.

### Search CurseForge / files of a CurseForge project

`GET …/curseforge/search`, `GET …/curseforge/projects/{project}/files`

Permissions: `file.read-content`, `minecraft.addons`

The parameters and answers match the two Modrinth endpoints (`object` is `curseforge_search` and `curseforge_files`). `project` is CurseForge's numeric id; search results add `url` (the CurseForge page), and `number` is the file name.

### Game versions

`GET …/versions`

Permissions: `minecraft.version`

```json
{
  "object": "minecraft_versions",
  "attributes": {
    "latest": "26.4.1",
    "versions": [{ "id": "26.4.1", "type": "release", "released": "2026-12-17T14:36:40+00:00" }]
  }
}
```

### Server icon

`GET …/icon`

Permissions: `file.read-content`, `minecraft.motd`

```json
{ "object": "minecraft_icon", "attributes": { "icon": "data:image/png;base64,iVBORw0…" } }
```

Reads `server-icon.png` in the server's root folder; `null` when it is missing or not a PNG. To change the icon, upload `server-icon.png` to the root with the panel's file upload API (the game wants a 64×64 PNG; the panel's page cuts and shrinks any picture for you).

---

## Minecraft: logs and crash analysis

### Logs and crash reports

`GET /api/client/servers/{server}/minecraft/logs`

Permissions: `file.read-content`, `minecraft.crash`

```json
{
  "object": "minecraft_logs",
  "attributes": {
    "files": [
      { "path": "/logs/latest.log", "folder": "logs", "name": "latest.log", "size": 2067, "modified": "2026-12-29T14:35:04.255Z" },
      { "path": "/crash-reports/crash-2026-12-28_10.02.11-server.txt", "folder": "crash-reports", "name": "crash-2026-12-28_10.02.11-server.txt", "size": 8123, "modified": "2026-12-28T02:02:11.000Z" }
    ]
  }
}
```

### Read a log

`GET /api/client/servers/{server}/minecraft/logs/read?path=/logs/latest.log`

Permissions: `file.read-content`, `minecraft.crash`

```json
{ "object": "minecraft_log", "attributes": { "path": "/logs/latest.log", "content": "[10:02:11] [Server thread/INFO]: Starting minecraft server version 1.21.4\n…" } }
```

`path` must be a `.log` or `.txt` file in `/logs/` or `/crash-reports/`, up to 8 MB; larger files answer `422`. The analysis (wrong Java version, out of memory, missing or clashing mods, a port in use, a frozen tick and so on) runs in the browser; the API only serves the text.

---

## Minecraft: players and settings

These endpoints existed in earlier versions; this version adds permission checks to them. Player names are 1–16 letters, digits or underscores (Bedrock names may start with `.` or `*`). While the server runs, changes go through console commands, named with the `minecraft:` namespace so a plugin's command of the same name cannot catch them; while it is stopped the list files are written directly.

| Endpoint | Permissions | Description |
| --- | --- | --- |
| `GET …/minecraft/status` | `websocket.connect` | Players online, their names, version and MOTD (asked by the panel host) |
| `GET …/minecraft/lists` | `file.read-content`, plus one of `minecraft.players`, `minecraft.settings`, `minecraft.motd` | Whitelist, operators, bans |
| `POST …/minecraft/lists/{list}` | `minecraft.players` | `list` is `whitelist`, `ops` or `banned`; fields `action` (`add`/`remove`) and `name` |
| `POST …/minecraft/whitelist` | `minecraft.players` | Field `enabled` (boolean) turns the whitelist on or off |
| `POST …/minecraft/kick` | `minecraft.players` | Field `name`, kicks a player who is online |
| `GET …/minecraft/properties` | `file.read-content`, plus one of `minecraft.players`, `minecraft.settings`, `minecraft.motd` | Reads `server.properties` |
| `PUT …/minecraft/properties` | `file.update`, plus `minecraft.settings` or `minecraft.motd` | Field `content` (the whole file, up to 64 KB) |

---

## Self-service servers (quotas)

Available once an administrator turns it on under **Admin → Settings → Quotas**. Only a server's **owner** can resize or delete it.

| Endpoint | Description |
| --- | --- |
| `GET /api/client/quota` | Your quota, what you use, and the nodes and eggs you may pick |
| `POST /api/client/quota/servers` | Creates a server: `name`, `egg`, `node`, plus `cpu` (%), `memory` (MiB), `disk` (MiB), `databases`, `backups`, `allocations` |
| `GET /api/client/servers/{server}/quota` | The server's resources and how far they can change |
| `PUT /api/client/servers/{server}/quota` | Resizes it, with the same fields as creating (without `name`, `egg`, `node`) |
| `DELETE /api/client/servers/{server}/quota` | Deletes it; field `name` must match the server's name |

---

## Application API (`ptla_` keys)

Prefix: `/api/application/glass`. Each group needs the key's access to its resource (see [Application keys](#application-keys)).

### `glass_usage`: usage statistics and host monitoring

| Endpoint | Description |
| --- | --- |
| `GET /usage` | Overview: chart data and totals |
| `GET /usage/ranking` | Nodes or servers ranked |
| `GET /usage/export` | CSV export |
| `GET /usage/nodes/{id}` | One node's usage |
| `GET /usage/servers/{id}` | One server's usage (deleted servers too) |
| `GET /usage/retention`, `PUT /usage/retention` | Retention settings |
| `POST /usage/purge` | Deletes usage data |
| `GET /nodes/{id}/host-stats` | A node host's live state (needs host monitoring) |

Query parameters shared by the usage endpoints:

| Parameter | Description |
| --- | --- |
| `range` | `today`, `month`, `year` or `custom` |
| `from`, `to` | Required with `range=custom`, as `YYYY-MM-DD` |
| `node` or `server` | Only one node or one server (by id; not both) |
| `limit` | Rows in a ranking, 1–500 |

```bash
curl "https://panel.example.com/api/application/glass/usage?range=month&node=1" \
  -H "Authorization: Bearer ptla_YOUR_KEY" -H "Accept: application/json"
```

### `glass_quotas`: quotas

| Endpoint | Description |
| --- | --- |
| `GET /quotas`, `PUT /quotas` | On or off, the default quota, allowed nodes and eggs |
| `GET /users/{id}/quota`, `PUT /users/{id}/quota` | One user's quota and current use |

### `glass_appearance`: appearance

| Endpoint | Description |
| --- | --- |
| `GET /appearance`, `PUT /appearance` | Theme colours, announcement, footer, animation bounce, background rotation and the rest |

### `glass_server_options`: server options

| Endpoint | Description |
| --- | --- |
| `GET /servers/{id}/options` | `{ "custom_startup": false }` |
| `PUT /servers/{id}/options` | Field `custom_startup` (boolean): whether users may write their own startup command |

```bash
curl -X PUT "https://panel.example.com/api/application/glass/servers/12/options" \
  -H "Authorization: Bearer ptla_YOUR_KEY" -H "Accept: application/json" -H "Content-Type: application/json" \
  -d '{"custom_startup": true}'
```

`{id}` is the server's numeric id, as used by the application API.

---

## Activity log events

Changes made through these endpoints are written to the server's activity log; with an API key, the key is recorded too (`api_key.identifier` and `api_key.memo`).

| Event | When |
| --- | --- |
| `server:console.quick-commands` | Quick commands saved |
| `server:startup.command` | Startup command changed |
| `server:startup.egg` | Core (egg) switched |
| `server:database.query` | SQL that changes data was run |
| `server:database.import` | .sql imported |
| `server:database.export` | .sql downloaded |
| `server:minecraft.core-install` | Server core installed |
| `server:minecraft.addon-install`, `addon-enable`, `addon-disable`, `addon-delete` | Mods and plugins |
| `user:api-key.scope` | A key's scope changed |
| `admin:api-key.theme-access` | An application key's theme access changed |
| `server:startup.custom-allow`, `server:startup.custom-deny` | An administrator allowed or stopped a server's custom startup command |

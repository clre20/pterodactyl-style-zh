# pterodactyl-style-zh API 文件

[English](API.en.md)

本文件說明 pterodactyl-style-zh 主題**額外加入**的 API：快速指令、自訂啟動指令、切換核心、資料庫內容、Minecraft 工具、自助建立伺服器，以及 API 金鑰的權限範圍。面板內建的 API 請參考官方文件；本主題沒有改變內建 API 的行為，只多了下方〈[金鑰權限範圍](#金鑰權限範圍)〉的限制。

適用版本：主題 **v1.6.2** 以上，Pterodactyl Panel **2.0.0**。

- [基本說明](#基本說明)
- [金鑰權限範圍](#金鑰權限範圍)
- [子使用者權限](#子使用者權限)
- 用戶端 API（`ptlc_` 金鑰）
  - [快速指令](#快速指令)
  - [自訂啟動指令](#自訂啟動指令)
  - [切換核心（蛋）](#切換核心蛋)
  - [資料庫內容](#資料庫內容)
  - [Minecraft：伺服器核心](#minecraft伺服器核心)
  - [Minecraft：模組與插件](#minecraft模組與插件)
  - [Minecraft：日誌與崩潰分析](#minecraft日誌與崩潰分析)
  - [Minecraft：玩家與設定](#minecraft玩家與設定)
  - [自助建立伺服器（額度）](#自助建立伺服器額度)
- [應用程式 API（`ptla_` 金鑰）](#應用程式-apiptla_-金鑰)
- [活動紀錄事件](#活動紀錄事件)

---

## 基本說明

### 驗證

所有請求都要帶上 API 金鑰，並要求 JSON 回應：

```bash
curl "https://panel.example.com/api/client/servers/1a2b3c4d/quick-commands" \
  -H "Authorization: Bearer ptlc_你的金鑰" \
  -H "Accept: application/json"
```

| 金鑰 | 建立位置 | 用於 |
| --- | --- | --- |
| 用戶端金鑰 `ptlc_…` | 帳戶設定 → API 金鑰 | `/api/client/…`，以金鑰擁有者的身分操作 |
| 應用程式金鑰 `ptla_…` | 管理後台 → API 金鑰 | `/api/application/…`，管理用途 |

### 網址參數

| 參數 | 說明 |
| --- | --- |
| `{server}` | 伺服器的短識別碼（例如 `1a2b3c4d`）或完整 UUID |
| `{database}` | 資料庫的識別碼，可從內建的 `GET /api/client/servers/{server}/databases` 取得 |

### 錯誤

錯誤的格式與面板內建 API 相同：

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

| 狀態碼 | 意思 |
| --- | --- |
| `403` | 沒有需要的權限，或金鑰的權限範圍不包含這個動作 |
| `404` | 伺服器不存在，**或金鑰沒有被允許使用這台伺服器** |
| `409` | 伺服器目前的狀態不允許這個動作（例如執行中不能更換核心） |
| `422` | 參數錯誤 |
| `429` | 請求太頻繁，請看各端點的頻率限制 |

### 頻率限制

除了面板本身的限制，以下端點另有每分鐘上限：

| 端點 | 每分鐘 |
| --- | --- |
| `PUT …/quick-commands` | 30 |
| `POST …/explorer/query` | 60 |
| `GET …/explorer/export`、`POST …/explorer/import` | 10 |
| `POST …/minecraft/addons/install` | 30 |
| `GET …/minecraft/modrinth/*`、`GET …/minecraft/curseforge/*` | 60 |
| `POST …/minecraft/cores/install` | 10 |
| `PUT …/settings/egg` | 5 |
| `POST /api/client/quota/servers`、`PUT`／`DELETE …/quota` | 10 |

---

## 金鑰權限範圍

### 用戶端金鑰

在「帳戶設定 → API 金鑰」按金鑰旁的「權限範圍」，可以把一把金鑰限制在：

- **部分伺服器**：只能使用勾選的伺服器。對其他伺服器的任何請求一律回應 `404`，就像伺服器不存在一樣（伺服器列表 `GET /api/client` 的內容不變）。
- **部分權限**：只能使用勾選的[子使用者權限](#子使用者權限)，包含內建權限與本主題的 `tools.*`、`minecraft.*`。可以勾整組（例如 `minecraft.*`）。

規則：

- 金鑰**永遠不會超過擁有者本身的權限**。擁有者是某台伺服器的子使用者時，金鑰只能使用「子使用者權限」與「金鑰權限範圍」兩者都有的權限。
- 被限制過的金鑰**不能使用管理後台 API**（`/api/admin/…`），即使擁有者是管理員。
- 權限範圍**只能在面板網頁上修改**；用 API 金鑰呼叫 `…/api-keys/scopes` 會被拒絕，金鑰無法替自己解除限制。
- 未設定範圍的金鑰與以前完全相同。
- 修改範圍會記錄在活動紀錄（`user:api-key.scope`）；每筆用 API 金鑰做的活動都會顯示是哪一把金鑰。

### 應用程式金鑰

應用程式金鑰原本的 `r_*` 權限（伺服器、節點、使用者…）不變。本主題的管理功能另外在「管理後台 → API 金鑰 → 建立／編輯 → 主題功能」設定：

| 資源 | 包含 | 值 |
| --- | --- | --- |
| `glass_usage` | 用量統計、主機監控、資料保留與刪除 | `0` 無、`1` 讀取、`3` 讀取與寫入 |
| `glass_quotas` | 自助建立伺服器的預設額度與個別額度 | 同上 |
| `glass_appearance` | 主題色、公告、背景 | 同上 |
| `glass_server_options` | 每台伺服器是否允許自訂啟動指令 | 同上 |

`GET` 需要讀取，其他方法需要寫入。

---

## 子使用者權限

本主題新增兩組權限，可在「子使用者」頁面與「金鑰權限範圍」中勾選。伺服器擁有者與管理員自動擁有全部權限。

| 權限 | 允許 | 另外需要 |
| --- | --- | --- |
| `tools.quick-commands` | 新增、修改、移除快速指令（按下快速指令只需要 `control.console`） | `control.console` |
| `tools.startup-command` | 修改伺服器的啟動指令（需管理員對該伺服器開放） | `startup.update` |
| `tools.switch-core` | 切換到同標籤的其他核心（蛋） | `settings.reinstall` |
| `tools.database-browse` | 檢視資料表與資料、下載 .sql | `database.view_password` |
| `tools.database-write` | 執行 SQL、匯入 .sql | `database.update` |
| `minecraft.players` | 白名單、管理員、封鎖名單、踢出玩家 | |
| `minecraft.addons` | 安裝、啟用／停用、刪除模組與插件 | 各動作對應的 `file.*` |
| `minecraft.version` | 更換遊戲版本與伺服器核心 | `file.create`、`file.update`、`file.delete` |
| `minecraft.motd` | 設計 MOTD、上傳伺服器圖示 | |
| `minecraft.settings` | 修改 `server.properties` | |
| `minecraft.crash` | 讀取日誌與崩潰報告並分析 | `file.read-content` |

下方每個端點都會寫出需要的權限，**全部都要有**才能使用。

---

## 快速指令

快速指令存在伺服器上，所有裝置、所有能使用主控台的人看到的都一樣。

### 取得快速指令

`GET /api/client/servers/{server}/quick-commands`

權限：`control.console`

```json
{
  "object": "quick_commands",
  "attributes": {
    "commands": [
      { "label": "存檔", "command": "save-all", "confirm": false },
      { "label": "廣播", "command": "say 今晚 9 點開活動\nsave-all", "confirm": true }
    ]
  }
}
```

`command` 可以有多行，按下時會一行一行依序送出。`confirm` 為 `true` 時，面板會在執行前先詢問。

### 儲存快速指令

`PUT /api/client/servers/{server}/quick-commands`

權限：`control.console`、`tools.quick-commands`

整份清單一次取代。

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `commands` | array，必填 | 最多 24 個，可為空陣列 |
| `commands[].label` | string | 按鈕名稱，最多 32 字；留空時用指令本身 |
| `commands[].command` | string，必填 | 最多 2000 字 |
| `commands[].confirm` | boolean | 執行前是否詢問，預設 `false` |

```bash
curl -X PUT "https://panel.example.com/api/client/servers/1a2b3c4d/quick-commands" \
  -H "Authorization: Bearer ptlc_你的金鑰" -H "Accept: application/json" -H "Content-Type: application/json" \
  -d '{"commands":[{"label":"存檔","command":"save-all"},{"label":"關服","command":"stop","confirm":true}]}'
```

回應與「取得快速指令」相同。

---

## 自訂啟動指令

管理員在「管理後台 → 伺服器 → 選一台伺服器 → 啟動設定」的「使用者自訂啟動指令」開放後，使用者才能修改。

### 查詢是否開放

內建的 `GET /api/client/servers/{server}/startup` 回應的 `meta` 多了 `custom_startup`：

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

| 欄位 | 說明 |
| --- | --- |
| `allowed` | 管理員是否開放這台伺服器自訂 |
| `default` | 蛋原本的啟動指令 |
| `is_default` | 目前是否就是蛋原本的指令 |
| `builtins` | 面板自動填入的變數與這台伺服器的值；蛋的變數在 `data` 中 |

### 修改啟動指令

`PUT /api/client/servers/{server}/startup/command`

權限：`startup.update`、`tools.startup-command`

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `startup` | string 或 `null`，必填 | 新的啟動指令，最多 4096 字，可用 `{{變數}}`。`null` 或空字串會改回蛋原本的指令 |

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

未開放時回應 `403`。新指令在下次啟動伺服器時生效。

---

## 切換核心（蛋）

可以切換到與目前的蛋**有相同標籤**的其他蛋（標籤在「管理後台 → 蛋」設定）。

### 可切換的蛋

`GET /api/client/servers/{server}/settings/eggs`

權限：`startup.read`、`tools.switch-core`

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

### 切換

`PUT /api/client/servers/{server}/settings/egg`

權限：`settings.reinstall`、`tools.switch-core`

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `egg_id` | integer，必填 | 上面 `eggs` 中的一個 |
| `keep_variables` | boolean | 保留同名變數的值，預設 `true` |
| `reinstall` | boolean | 切換後重新安裝，預設 `true` |

成功回應 `204`。伺服器安裝中、停權或轉移中時回應 `409`。

---

## 資料庫內容

前綴：`/api/client/servers/{server}/databases/{database}/explorer`

### 資料表清單

`GET …/explorer/tables`

權限：`database.view_password`、`tools.database-browse`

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

`type` 為 `table` 或 `view`。`rows` 是 MySQL 的估計值。

### 資料表內容

`GET …/explorer/tables/{table}`

權限：`database.view_password`、`tools.database-browse`

| 查詢參數 | 說明 |
| --- | --- |
| `page` | 頁碼，預設 1 |
| `per_page` | 每頁筆數，1–200，預設 50 |
| `sort` | 依哪個欄位排序（必須是存在的欄位） |
| `direction` | `asc`（預設）或 `desc` |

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

每一格是 `{ "v": 值 }`：`v` 為 `null` 代表 NULL；二進位資料是 `{ "v": "0x…", "t": "binary" }`；超過 2000 字的內容會截斷並標示 `"t": "truncated"`。資料很多時 `total` 可能是估計值，此時 `estimated` 為 `true`。

### 執行 SQL

`POST …/explorer/query`

權限：`database.update`、`database.view_password`、`tools.database-browse`、`tools.database-write`

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `sql` | string，必填 | 一個敘述，最多 100 KB |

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

- 查詢最多回傳 500 筆，超過時 `truncated` 為 `true`；單一敘述最多執行 30 秒
- 不回傳資料的敘述（`UPDATE`、`DELETE`…）會在 `affected` 寫出影響的筆數，並記錄在活動紀錄
- SQL 本身出錯時仍回應 `200`，內容為 `{ "attributes": { "error": "錯誤訊息" } }`

### 下載（匯出 .sql）

`GET …/explorer/export`

權限：`database.view_password`、`tools.database-browse`

回應為 `application/sql` 檔案下載，包含所有資料表的結構與資料。

```bash
curl -o backup.sql "https://panel.example.com/api/client/servers/1a2b3c4d/databases/olejRejN/explorer/export" \
  -H "Authorization: Bearer ptlc_你的金鑰"
```

### 匯入 .sql

`POST …/explorer/import`（`multipart/form-data`）

權限：`database.update`、`database.view_password`、`tools.database-browse`、`tools.database-write`

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `file` | file，必填 | `.sql` 檔，最大 500 MB |
| `wipe` | boolean | 匯入前先刪除所有資料表（覆蓋），預設 `false` |

```bash
curl -X POST "https://panel.example.com/api/client/servers/1a2b3c4d/databases/olejRejN/explorer/import" \
  -H "Authorization: Bearer ptlc_你的金鑰" -H "Accept: application/json" \
  -F "file=@backup.sql" -F "wipe=1"
```

```json
{ "object": "database_import", "attributes": { "executed": 128, "error": null } }
```

依序執行每個敘述，遇到第一個錯誤就停止；`executed` 是成功執行的數量，`error` 是停下來的原因。

---

## Minecraft：伺服器核心

核心、版本與組建資料來自 [MCJars](https://mcjars.app)。前綴：`/api/client/servers/{server}/minecraft`

### 核心清單

`GET …/cores`

權限：`minecraft.version`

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

`groups[].key`：`recommended`、`established`、`experimental`、`miscellaneous`、`limbos`。`installed` 是最後一次透過面板安裝的核心，沒有時為 `null`。

### 版本

`GET …/cores/{type}`（例如 `…/cores/PAPER`）

權限：`minecraft.version`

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

### 組建

`GET …/cores/{type}/{version}`

權限：`minecraft.version`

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

### 安裝核心

`POST …/cores/install`

權限：`minecraft.version`、`file.create`、`file.update`、`file.delete`

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `type` | string，必填 | 核心，例如 `PAPER` |
| `version` | string，必填 | 遊戲版本，例如 `1.21.4` |
| `build` | integer，必填 | 組建的 `id` |

伺服器必須**已停止**，否則回應 `409`。新的 jar 會取代啟動指令使用的檔案，世界、插件與模組都保留。需要不同 Java 版本時，面板會自動換成蛋提供的對應 Docker 映像。回應與「安裝進度」相同。

### 安裝進度

`GET …/cores/install`

權限：`minecraft.version`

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

`status`：`idle`（沒有安裝）、`running`、`done`、`failed`（原因在 `message`）。安裝進行中請每 2–3 秒查詢一次，面板會在下載完成後繼續下一步。

---

## Minecraft：模組與插件

前綴：`/api/client/servers/{server}/minecraft`。`kind` 為 `mods`（`/mods` 資料夾）或 `plugins`（`/plugins` 資料夾）。

### 已安裝的檔案

`GET …/addons?kind=plugins`

權限：`file.read-content`、`minecraft.addons`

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

停用的檔案會加上 `.disabled`。`folders` 是插件的設定資料夾，刪除插件時可一併刪除。

### 啟用／停用

`POST …/addons/toggle`

權限：`file.update`、`minecraft.addons`

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `kind` | string，必填 | `mods` 或 `plugins` |
| `name` | string，必填 | 檔名（可含或不含 `.disabled`） |
| `enabled` | boolean，必填 | 是否啟用 |

成功回應 `204`。重新啟動伺服器後生效。

### 刪除

`POST …/addons/delete`

權限：`file.update`、`minecraft.addons`（以及 `file.delete`）

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `kind` | string，必填 | `mods` 或 `plugins` |
| `names` | string[]，必填 | 1–100 個檔案或資料夾名稱，例如 `["LuckPerms-Bukkit-5.4.141.jar", "LuckPerms"]` |

成功回應 `204`。

### 安裝

`POST …/addons/install`

權限：`file.update`、`minecraft.addons`（以及 `file.create`）

| 欄位 | 類型 | 說明 |
| --- | --- | --- |
| `kind` | string，必填 | `mods` 或 `plugins` |
| `url` | string，必填 | 檔案網址，只接受 Modrinth（`cdn.modrinth.com`）與 CurseForge 的下載網址 |
| `filename` | string，必填 | 存檔名稱，必須是 `.jar` 或 `.zip` |

成功回應 `204`，由 Wings 直接下載到伺服器。

### 下載來源

`GET …/sources`

權限：`file.read-content`、`minecraft.addons`

```json
{ "object": "minecraft_addon_sources", "attributes": { "sources": ["modrinth", "curseforge"] } }
```

管理員在「系統設定 → 進階 → 整合」填入 CurseForge API 金鑰後才會有 `curseforge`；沒有填就只有 `modrinth`，CurseForge 的端點會回應 `404`。

### 搜尋 Modrinth

`GET …/modrinth/search`

權限：`file.read-content`、`minecraft.addons`

| 查詢參數 | 說明 |
| --- | --- |
| `kind` | 必填，`mods` 或 `plugins` |
| `query` | 關鍵字，最多 100 字 |
| `loader` | 載入器，例如 `paper`、`fabric`、`forge`、`neoforge` |
| `version` | 遊戲版本，例如 `1.21.4` |
| `offset` | 跳過幾筆（每頁 20 筆） |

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

### Modrinth 專案的檔案

`GET …/modrinth/projects/{project}/versions`

權限：`file.read-content`、`minecraft.addons`

| 查詢參數 | 說明 |
| --- | --- |
| `loader` | 只列出此載入器的檔案 |
| `version` | 只列出此遊戲版本的檔案 |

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

最多 100 個，新的在前。把 `file.url` 與 `file.name` 傳給「安裝」即可。

### 搜尋 CurseForge／CurseForge 專案的檔案

`GET …/curseforge/search`、`GET …/curseforge/projects/{project}/files`

權限：`file.read-content`、`minecraft.addons`

參數與回應格式和 Modrinth 的兩個端點相同（`object` 分別為 `curseforge_search`、`curseforge_files`）。`project` 是 CurseForge 的數字 ID；搜尋結果多了 `url`（CurseForge 頁面）；`number` 是檔名。

### 遊戲版本

`GET …/versions`

權限：`minecraft.version`

```json
{
  "object": "minecraft_versions",
  "attributes": {
    "latest": "26.4.1",
    "versions": [{ "id": "26.4.1", "type": "release", "released": "2026-12-17T14:36:40+00:00" }]
  }
}
```

### 伺服器圖示

`GET …/icon`

權限：`file.read-content`、`minecraft.motd`

```json
{ "object": "minecraft_icon", "attributes": { "icon": "data:image/png;base64,iVBORw0…" } }
```

讀取伺服器根目錄的 `server-icon.png`，沒有或不是 PNG 時為 `null`。上傳圖示請用內建的檔案上傳 API，存成根目錄的 `server-icon.png`（遊戲要求 64×64 PNG；面板網頁上傳時會自動裁切縮小）。

---

## Minecraft：日誌與崩潰分析

### 日誌與崩潰報告清單

`GET /api/client/servers/{server}/minecraft/logs`

權限：`file.read-content`、`minecraft.crash`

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

### 讀取日誌

`GET /api/client/servers/{server}/minecraft/logs/read?path=/logs/latest.log`

權限：`file.read-content`、`minecraft.crash`

```json
{ "object": "minecraft_log", "attributes": { "path": "/logs/latest.log", "content": "[10:02:11] [Server thread/INFO]: Starting minecraft server version 1.21.4\n…" } }
```

`path` 只能是 `/logs/` 或 `/crash-reports/` 中的 `.log`、`.txt` 檔，最大 8 MB，超過時回應 `422`。分析（判斷 Java 版本不符、記憶體不足、缺少或衝突的模組、連接埠被占用、伺服器卡住等）在瀏覽器中進行，API 只提供文字內容。

---

## Minecraft：玩家與設定

這些端點在較早的版本就已存在，此版本加上了權限檢查。玩家名稱格式為 1–16 個英數字或底線（基岩版名稱可用 `.` 或 `*` 開頭）。伺服器執行中時透過主控台指令修改（指令會加上 `minecraft:` 前綴，避免被插件的同名指令攔截）；停止時直接寫入名單檔案。

| 端點 | 權限 | 說明 |
| --- | --- | --- |
| `GET …/minecraft/status` | `websocket.connect` | 線上人數、玩家、版本與 MOTD（由面板主機連線查詢） |
| `GET …/minecraft/lists` | `file.read-content`，加上 `minecraft.players`、`minecraft.settings`、`minecraft.motd` 其中一個 | 白名單、管理員、封鎖名單 |
| `POST …/minecraft/lists/{list}` | `minecraft.players` | `list` 為 `whitelist`、`ops`、`banned`；欄位 `action`（`add`／`remove`）、`name` |
| `POST …/minecraft/whitelist` | `minecraft.players` | 欄位 `enabled`（boolean），開關白名單 |
| `POST …/minecraft/kick` | `minecraft.players` | 欄位 `name`，踢出線上玩家 |
| `GET …/minecraft/properties` | `file.read-content`，加上 `minecraft.players`、`minecraft.settings`、`minecraft.motd` 其中一個 | 讀取 `server.properties` |
| `PUT …/minecraft/properties` | `file.update`，加上 `minecraft.settings` 或 `minecraft.motd` | 欄位 `content`（整份檔案內容，最多 64 KB） |

---

## 自助建立伺服器（額度）

管理員在「系統設定 → 額度」啟用後才能使用。只有伺服器**擁有者**能調整與刪除。

| 端點 | 說明 |
| --- | --- |
| `GET /api/client/quota` | 自己的額度、已使用量、可選的節點與蛋 |
| `POST /api/client/quota/servers` | 建立伺服器：`name`、`egg`、`node`，以及 `cpu`（%）、`memory`（MiB）、`disk`（MiB）、`databases`、`backups`、`allocations` |
| `GET /api/client/servers/{server}/quota` | 這台伺服器的資源與可調整的範圍 |
| `PUT /api/client/servers/{server}/quota` | 調整資源，欄位同建立（不含 `name`、`egg`、`node`） |
| `DELETE /api/client/servers/{server}/quota` | 刪除伺服器，欄位 `name` 必須與伺服器名稱相同 |

---

## 應用程式 API（`ptla_` 金鑰）

前綴：`/api/application/glass`。每一組需要金鑰對該資源的權限（見〈[應用程式金鑰](#應用程式金鑰)〉）。

### `glass_usage`：用量統計與主機監控

| 端點 | 說明 |
| --- | --- |
| `GET /usage` | 總覽：圖表資料與合計 |
| `GET /usage/ranking` | 節點或伺服器排行 |
| `GET /usage/export` | CSV 匯出 |
| `GET /usage/nodes/{id}` | 單一節點的用量 |
| `GET /usage/servers/{id}` | 單一伺服器的用量（含已刪除的伺服器） |
| `GET /usage/retention`、`PUT /usage/retention` | 資料保留設定 |
| `POST /usage/purge` | 刪除用量資料 |
| `GET /nodes/{id}/host-stats` | 節點主機的即時狀態（需安裝主機監控） |

用量端點共用的查詢參數：

| 參數 | 說明 |
| --- | --- |
| `range` | `today`、`month`、`year` 或 `custom` |
| `from`、`to` | `range=custom` 時必填，格式 `YYYY-MM-DD` |
| `node` 或 `server` | 只統計某個節點或某台伺服器（ID，兩者擇一） |
| `limit` | 排行筆數，1–500 |

```bash
curl "https://panel.example.com/api/application/glass/usage?range=month&node=1" \
  -H "Authorization: Bearer ptla_你的金鑰" -H "Accept: application/json"
```

### `glass_quotas`：額度

| 端點 | 說明 |
| --- | --- |
| `GET /quotas`、`PUT /quotas` | 是否啟用、預設額度、允許的節點與蛋 |
| `GET /users/{id}/quota`、`PUT /users/{id}/quota` | 單一使用者的額度與目前用量 |

### `glass_appearance`：外觀

| 端點 | 說明 |
| --- | --- |
| `GET /appearance`、`PUT /appearance` | 主題色、公告、頁尾、動畫彈力、背景切換等設定 |

### `glass_server_options`：伺服器選項

| 端點 | 說明 |
| --- | --- |
| `GET /servers/{id}/options` | `{ "custom_startup": false }` |
| `PUT /servers/{id}/options` | 欄位 `custom_startup`（boolean），是否允許使用者自訂啟動指令 |

```bash
curl -X PUT "https://panel.example.com/api/application/glass/servers/12/options" \
  -H "Authorization: Bearer ptla_你的金鑰" -H "Accept: application/json" -H "Content-Type: application/json" \
  -d '{"custom_startup": true}'
```

`{id}` 是伺服器的數字 ID（應用程式 API 使用的 ID）。

---

## 活動紀錄事件

透過這些 API 做的修改會寫入伺服器的活動紀錄，用 API 金鑰時會一併記下是哪一把金鑰（`api_key.identifier` 與 `api_key.memo`）。

| 事件 | 時機 |
| --- | --- |
| `server:console.quick-commands` | 儲存快速指令 |
| `server:startup.command` | 修改啟動指令 |
| `server:startup.egg` | 切換核心（蛋） |
| `server:database.query` | 執行會修改資料的 SQL |
| `server:database.import` | 匯入 .sql |
| `server:database.export` | 下載 .sql |
| `server:minecraft.core-install` | 安裝伺服器核心 |
| `server:minecraft.addon-install`、`addon-enable`、`addon-disable`、`addon-delete` | 模組與插件 |
| `user:api-key.scope` | 修改金鑰權限範圍 |
| `admin:api-key.theme-access` | 修改應用程式金鑰的主題功能權限 |
| `server:startup.custom-allow`、`server:startup.custom-deny` | 管理員開放或關閉伺服器的自訂啟動指令 |

# Pterodactyl Style ZH

深色毛玻璃主題 + 完整繁體中文，適用 **Pterodactyl Panel 2.0.0**。

使用者介面、管理後台、系統郵件、活動紀錄、錯誤訊息都已翻譯，並可隨時切換回 English。前端已預先編譯，伺服器**不需要安裝 Node.js**。

> 使用 Pterodactyl Panel 1.15.x 的請改用 [`1.15.3` 分支](https://github.com/clre20/pterodactyl-style-zh/tree/1.15.3)。

[English](#english)

| 伺服器列表 | 主控台與快速指令 |
| --- | --- |
| ![伺服器列表](docs/screenshots/dashboard.png) | ![主控台](docs/screenshots/console.png) |
| **Minecraft：伺服器核心** | **Minecraft：模組與插件** |
| ![伺服器核心](docs/screenshots/minecraft-core.png) | ![模組與插件](docs/screenshots/minecraft-addons.png) |
| **Minecraft：MOTD 設計** | **Minecraft：崩潰分析** |
| ![MOTD 設計](docs/screenshots/minecraft-motd.png) | ![崩潰分析](docs/screenshots/minecraft-crash.png) |
| **資料庫內容** | **API 金鑰權限範圍** |
| ![資料庫](docs/screenshots/database.png) | ![權限範圍](docs/screenshots/api-scope.png) |
| **用量統計** | **管理後台總覽** |
| ![用量統計](docs/screenshots/admin-usage.png) | ![管理後台](docs/screenshots/admin-overview.png) |

| 手機：主控台 | 手機：伺服器核心 | 手機：伺服器列表 |
| --- | --- | --- |
| ![手機主控台](docs/screenshots/mobile-console.png) | ![手機伺服器核心](docs/screenshots/mobile-minecraft.png) | ![手機伺服器列表](docs/screenshots/mobile-dashboard.png) |

## 特色

- **深色毛玻璃外觀**：使用者介面與管理後台一致的霧面卡片、跟著主題色變化的背景光暈、頁面切換動畫；手機與觸控裝置自動關閉模糊效果，系統設定為減少動態效果時也會停用動畫
- **活潑的動畫**：卡片依序彈入、統計數字與圓環從 0 跑到目前數值、選取膠囊滑動、按鈕按壓回彈、對話框彈出、狀態切換閃光、背景光暈緩慢流動；彈力可在後台調整，系統設定為減少動態效果時自動關閉
- **繁體中文 / English**：頂部列、登入頁、帳戶設定都能切換，選擇會記在帳號上，郵件也會使用同一個語言
- **用量統計**：管理後台「用量統計」頁面，可依今天、本月、今年或自訂區間，查看每個節點與每台伺服器的處理器、記憶體、磁碟、網路（接收／傳送）用量，附折線圖、排行表與 CSV 匯出；可切換統計對象，只看指定節點或指定伺服器在時間範圍內的總量。節點與伺服器頁面也有各自的「用量」分頁。已刪除的伺服器仍保留紀錄
- **主機監控（新）**：在每個節點裝上附帶的小程式後，管理後台可看到實體主機的處理器（每個核心與平均）、記憶體、磁碟、處理器溫度、負載、處理器型號、主機運作時間與 Wings 版本，每 10 秒更新；用量統計也會記錄節點溫度
- **圖表下載（新）**：用量統計的圖表可下載成圖片，5 種樣式、4 種尺寸（含社群直式）
- **用量資料管理（新）**：設定資料保留天數與自動刪除過期資料，也能依節點、伺服器、時間範圍手動刪除
- **管理後台總覽**：統計卡，以及每個節點的實體主機用量（未安裝主機監控時顯示伺服器合計）；節點頁的「概況」顯示主機狀態與已分配的處理器、記憶體、磁碟
- **伺服器圖示**：依照伺服器使用的蛋自動選擇（Minecraft、GPU / AI、遊戲、資料庫、網站、程式），也可以自訂 Font Awesome 圖示與顏色
- **伺服器列表工具**：釘選常用伺服器、依節點分組、清單／卡片兩種檢視、即時篩選；每台伺服器附即時走勢線，可各自切換顯示處理器、記憶體或網路（上傳與下載各一條線）
- **主控台**：終端機在左，右側即時顯示處理器、記憶體、網路、磁碟。數字以計數方式滾動到新數值（增加往上、減少往下），處理器、記憶體與磁碟附上限比例線，每項都有平滑捲動的用量線，網路刻度隨流量浮動；接近上限時變成警告色。連線位址一鍵複製；手機上資源卡片排在終端機上方
- **主控台工具**：字體縮放、複製選取的文字或全部輸出、展開成整個視窗（按 Esc 收回），另有指令歷史、搜尋輸出、錯誤與警告自動上色、下載紀錄、清除畫面
- **快速指令（新）**：獨立成主控台旁的卡片，可新增、編輯、排序、刪除；一個按鈕可以放多行指令依序送出，也可以設定「執行前詢問」。快速指令存在伺服器上，換裝置、其他子使用者看到的都一樣
- **Minecraft 分頁**（只在 Minecraft 伺服器顯示）：
  - **伺服器核心（新）**：列出 [MCJars](https://mcjars.app) 提供的所有核心（Vanilla、Paper、Purpur、Folia、Fabric、Forge、NeoForge、Quilt、Velocity、BungeeCord、Mohist、Arclight、Leaf、Limbo… 共數十種），自動偵測目前的核心與版本並建議要裝的版本，以下拉選單篩選版本與組建後一鍵安裝；需要不同 Java 版本時自動切換 Docker 映像
  - **模組與插件（新）**：列出已安裝的檔案，可啟用／停用、上傳、刪除（插件可一併刪除設定資料夾）；從 Modrinth 與 CurseForge 搜尋並安裝，會依伺服器的核心與版本篩選並建議最適合的檔案
  - **MOTD 設計（新）**：顏色與格式按鈕、仿遊戲多人遊戲清單的即時預覽（含像素字型與伺服器圖示）、範本，以及上傳任意圖片自動裁成 64×64 的伺服器圖示
  - **崩潰分析（新）**：讀取崩潰報告、日誌或目前的主控台，用白話說明可能的原因（Java 版本不符、記憶體不足、缺少或衝突的模組、連接埠被占用、伺服器卡住…）與解決方法，並列出可疑的模組
  - **玩家管理**：線上玩家與踢出、白名單／管理員／封鎖名單（伺服器停止時也能修改；指令一律加上 `minecraft:` 前綴，不會被插件的同名指令攔截）
  - **設定**：以表單（列出全部設定並附中文說明）或文字編輯 `server.properties`
- **資料庫內容（新）**：在「資料庫」頁直接檢視每個資料表的資料與結構（可排序、分頁、點一格看完整內容）、執行 SQL、下載成 `.sql`、上傳 `.sql` 匯入或覆蓋
- **自訂啟動指令（新）**：管理員可針對單一伺服器開放使用者修改啟動指令；編輯器旁列出所有 `{{變數}}`，點一下就插入，並即時顯示實際執行的指令，隨時可改回蛋的預設值
- **切換核心（新）**：在伺服器「設定」頁切換到同標籤的其他蛋（例如 Paper ↔ Fabric ↔ Forge），可保留變數並自動重新安裝
- **API 金鑰權限範圍（新）**：帳戶的 API 金鑰可限制只能用在部分伺服器、只能使用部分權限（細到單一動作）；應用程式金鑰可分別設定主題各項管理功能的讀寫權限。子使用者也多了 `tools.*` 與 `minecraft.*` 權限。詳見〈[API 文件](docs/API.md)〉
- **活動紀錄顯示 API 金鑰**：用 API 金鑰做的動作會顯示是哪一把金鑰（說明與識別碼）
- **手機最佳化（新）**：較大的按鈕與點擊範圍、輸入文字時 iOS 不會自動放大畫面、伺服器分頁固定在容易按到的位置、對話框改成由下往上滑出，並減少特效以節省效能與電量
- **上傳資料夾（新）**：檔案頁的「上傳資料夾」按鈕，或直接把資料夾拖進頁面，整個資料夾連同子資料夾一起上傳，結構保持不變（電腦版瀏覽器；手機無法選取資料夾）
- **上傳與解壓縮遇到同名檔案會先詢問**：每個檔案都能各自選擇「覆蓋」、「都保留」（新檔案自動改名為 `檔名 (1).副檔名`）或「略過」，也可以一鍵全部套用。解壓縮時已存在的資料夾會合併，只詢問裡面重複的檔案
- **自助建立伺服器（額度制）**：管理員給每位使用者一份額度，使用者在額度內自己建立、調整與刪除伺服器，適合免費託管
- **外觀設定**：在「系統設定 → 外觀」修改主題色、頁面與登入頁背景、登入頁副標題、頁尾文字，不必重新編譯
- **公告橫幅**：站長在後台輸入公告，顯示在使用者介面每一頁的最上方
- **載入與空白畫面**：骨架載入、空白狀態插圖、全新的錯誤頁（404、403、500、維護中等）；安裝中、停權、轉移、還原都有專屬插圖
- **淺色系統郵件**：重設密碼、帳戶建立、伺服器安裝完成等郵件都有新設計，並依收件人的語言寄出
- **自動更新**：更新主題後，已開啟的面板在下次換頁或切回畫面時，會顯示「正在更新到最新版」畫面並自動載入新版；正在輸入文字或編輯檔案時會等完成後才更新
- **可完整還原**：安裝前自動備份，一行指令即可還原成原本的面板

## 安裝

> 需求：Pterodactyl Panel **2.0.0**、可使用 `sudo` 的帳號，以及面板排程（`schedule:run` 的 cron，官方安裝步驟已包含）。其他 2.x 版本安裝腳本會先詢問是否繼續，但不保證相容。

1. 建議先備份資料庫：
   ```bash
   mysqldump -u root -p panel > ~/panel-db-backup.sql
   ```
2. 下載並安裝：
   ```bash
   cd ~ && curl -L https://github.com/clre20/pterodactyl-style-zh/releases/latest/download/pterodactyl-style-zh.tar.gz | tar xz
   sudo bash pterodactyl-style-zh/install.sh /var/www/pterodactyl
   ```
   - 會被覆蓋的檔案會先備份成 `pterodactyl-backup-日期時間.tar.gz`，放在面板資料夾的上一層
   - 擴充套件的檔案（`public/assets/extensions`）不會被動到
   - 最後會詢問是否把繁體中文設為所有使用者的預設語言
3. 第一次安裝時，請已開啟面板的人重新整理一次頁面；之後更新主題都會自動套用
4. （選用）在**每個節點**安裝主機監控，見下方〈[主機監控](#主機監控)〉

### 從 1.15.3 版主題升級

1. 依官方〈[Upgrading From 1.x](https://docs.pterodactyl.io/v2/upgrading/upgrading-from-v1)〉把面板升級到 2.0.0。官方做法是把 2.0 裝在新資料夾、只複製 `.env`，舊的 1.x 資料夾（含 1.15.3 版主題）保持不動，**不需要先還原舊主題**
2. 確認官方 2.0 能正常運作後，刪掉舊的 `~/pterodactyl-style-zh` 資料夾，再依上面的步驟安裝本版

1.15.3 版的額度資料與額度設定會直接沿用；外觀設定（主題色、公告、背景）的存放方式不同，請在「系統設定 → 外觀」重新設定。

## 更新

再執行一次上面的下載與安裝指令即可。腳本會偵測到先前的安裝，**保留第一次安裝時的原始備份**，只另外備份這次才會修改的原始檔案，所以還原指令不變。

## 還原

安裝完成時畫面會顯示還原指令，格式如下：

```bash
sudo bash ~/pterodactyl-style-zh/restore.sh /var/www/pterodactyl-backup-日期時間.tar.gz /var/www/pterodactyl
```

還原會一併移除本主題建立的資料表（額度、用量統計、伺服器選項、API 金鑰權限範圍）與主題的所有設定。

## 自訂外觀

- **名稱**：管理後台 →「系統設定」→「一般」的「公司名稱」欄位
- **標誌**：「系統設定」→「一般」上傳面板標誌（也會用在瀏覽器分頁圖示、登入頁與郵件）
- 其餘都在「系統設定」→「**外觀**」分頁：

| 項目 | 說明 |
| --- | --- |
| 主題色 | 預設跟著主題，或選 6 組預設配色之一，也可以自選主要與次要顏色。按鈕、連結、背景光暈、郵件按鈕都會跟著變 |
| 登入頁副標題 | 面板名稱下方的文字，留空則不顯示 |
| 頁尾文字 | 顯示在登入頁與使用者介面底部，留空則不顯示 |
| 公告 | 可選一般資訊、好消息、警告、緊急四種樣式；使用者可自行關閉，內容更新後會再次顯示 |
| 頁面背景 | 使用者介面與管理後台所有頁面的背景圖，PNG / JPG / WebP，每張 4 MB 以內，最多 8 張 |
| 登入頁背景 | PNG / JPG / WebP，建議橫向、至少 1600×900、4 MB 以內，會自動調暗，最多 8 張 |
| 背景切換 | 有多張背景時，可選「每次造訪隨機一張」或「輪播」（可設定間隔秒數，淡入淡出切換） |
| 動畫彈力 | 0（不回彈）到 100（誇張地彈好幾下），預設 40；拖動滑桿時可即時預覽，儲存後全站與登入頁立即套用 |

### 用量統計

管理後台 →「**用量統計**」。

- 面板每分鐘向每個節點查詢一次所有伺服器的用量（每個節點只發一個請求），整理成每小時與每天的資料
- 「統計對象」可選全部、指定節點或指定伺服器（含已刪除的伺服器）；排行表點名稱即可切換，網址會記住選擇，CSV 匯出跟著目前的選擇
- 時間範圍 2 天以內顯示每小時資料，其餘顯示每天資料；每天的資料最多約晚 1 小時更新
- 網路流量以容器啟動後的累計值相減計算，伺服器重新啟動也不會漏算；節點數字是該節點所有伺服器的合計，不含系統本身與 SFTP
- 節點裝了主機監控後會一併記錄處理器溫度（平均與最高），伺服器沒有溫度
- 每張圖表都能下載成圖片：玻璃深色、簡報淺色、極簡線稿、霓虹、漸層卡片 5 種樣式，報告／寬版、簡報 Full HD、方形、社群／直式 4 種尺寸
- 「**資料管理**」按鈕：
  - 保留設定：每小時資料保留天數（預設 90 天），以及是否自動刪除過期的每天資料（預設保留 2 年，可關閉改為永久保留）；每天 00:37 自動清理一次
  - 刪除資料：可選全部、指定節點或指定伺服器，以及時間範圍與資料類型，刪除前會顯示筆數並再次確認，並記錄在活動紀錄
- 需要面板排程（`* * * * * php /var/www/pterodactyl/artisan schedule:run`），並使用 Redis 等可保存資料的快取（官方預設即是）

### 主機監控

Wings 本身不提供整台主機的用量，所以主題附了一個小程式，裝在每個節點上，跟著 Wings 一起啟動與停止，每 10 秒把主機用量回報給面板。只需要 bash、curl 與 systemd，不用開新的連接埠；面板網址與金鑰直接讀取 Wings 的設定檔 `/etc/pterodactyl/config.yml`。

在**每個節點**上執行：

```bash
cd ~ && curl -L https://github.com/clre20/pterodactyl-style-zh/releases/latest/download/pterodactyl-style-zh.tar.gz | tar xz
sudo bash pterodactyl-style-zh/node/install.sh
```

- 會安裝成 `wings-hoststats.service`；再執行一次即可更新
- 回報的內容：處理器每個核心與平均用量、記憶體、磁碟（Wings 資料所在的磁碟）、處理器溫度、負載、處理器型號、主機運作時間
- 沒有溫度感測器的主機（部分 VPS）溫度會顯示為無
- 移除：`sudo bash pterodactyl-style-zh/node/uninstall.sh`
- 沒有安裝的節點，總覽仍會顯示該節點伺服器的合計用量

### 自助建立伺服器（額度）

讓使用者在你給的額度內自己開伺服器，不必由管理員一台一台建立。

1. 管理後台 →「系統設定」→「**額度**」：啟用功能，並設定**預設額度**與允許的**節點**、**蛋**。預設額度保持 0 代表只有你指定的使用者能建立伺服器。
2. 個別使用者：管理後台 →「使用者」→ 選一位使用者 →「額度」區塊。欄位留空使用預設額度；節點與蛋可選「使用預設」或「為此使用者指定」。這裡也會顯示他目前的用量。
3. 使用者在伺服器列表上方會看到「我的額度」與「建立伺服器」按鈕；在伺服器的「設定」頁可以調整資源或刪除伺服器。

規則：

- 使用者擁有的**所有**伺服器都計入額度，包含管理員在後台建立的伺服器。
- 額度與節點剩餘容量都由面板檢查；同時送出的多個請求也不會超額。
- 調低一定可以；調高需要額度有剩。管理員把額度調得比目前用量低時，現有伺服器不受影響，但使用者只能調低、不能再調高或建立。
- 磁碟不能縮到比目前已使用的量還小；資料庫、備份、額外連接埠的上限不能低於目前的數量。
- 建立時自動分配節點上一個空閒的連接埠，並使用蛋的預設變數，之後可在「啟動設定」頁面修改。
- 只有擁有者能調整與刪除（子使用者、管理員都不行）；刪除需要輸入伺服器名稱確認。安裝失敗的伺服器也可以刪除，不會一直佔用額度。
- 停權、轉移中、節點維護中、還原備份中的伺服器不能調整或刪除。
- 不需要修改 Wings。額度存在資料表 `glass_quotas`，安裝時自動建立，還原時移除。

### Minecraft 工具

- **CurseForge**：管理後台 →「系統設定」→「進階」→「整合」填入 [CurseForge API 金鑰](https://console.curseforge.com/)。**沒有填就不會使用 CurseForge**，模組與插件頁面只會顯示 Modrinth。
- **伺服器核心**：更換前要先停止伺服器。新的 jar 會取代啟動指令使用的那個檔案，世界、插件與模組都會保留；請先備份，並讓世界維持在相同或更新的版本。需要較新的 Java 時，會從蛋提供的 Docker 映像中自動換成對應版本，蛋沒有該版本時會提示請管理員處理。
- 核心清單、模組與插件的資料都由面板主機向 MCJars、Modrinth、CurseForge 查詢並暫存，檔案則由 Wings 直接下載到伺服器。
- 子使用者可以分別給予 `minecraft.players`、`minecraft.addons`、`minecraft.version`、`minecraft.motd`、`minecraft.settings`、`minecraft.crash` 權限；沒有權限的分頁會自動隱藏。

### 自訂啟動指令

管理後台 →「伺服器」→ 選一台伺服器 →「啟動設定」→「使用者自訂啟動指令」開啟後，伺服器擁有者（以及有 `startup.update` 與 `tools.startup-command` 權限的子使用者）就能在「啟動設定」頁修改啟動指令。預設關閉。

### 切換核心

在管理後台 →「蛋」為蛋加上相同的**標籤**（例如把 Paper、Fabric、Forge 都標上「Minecraft」），使用者就能在伺服器的「設定」頁互相切換。切換需要 `settings.reinstall` 與 `tools.switch-core` 權限，預設會保留同名變數並重新安裝。

### API 金鑰權限範圍

- **帳戶的 API 金鑰**：「帳戶設定」→「API 金鑰」→ 金鑰旁的「權限範圍」，可選只能使用哪些伺服器、在這些伺服器上能做哪些事。金鑰永遠不會超過擁有者本身的權限；被限制的金鑰不能使用管理後台 API，也不能修改自己的範圍。
- **應用程式金鑰**：管理後台 →「API 金鑰」建立或編輯時的「主題功能」，分別設定用量統計、額度、外觀、伺服器選項的「無／讀取／讀取與寫入」。
- 完整的端點、參數與範例請見 **[API 文件](docs/API.md)**（[English](docs/API.en.md)）。

### 伺服器圖示

管理後台 →「蛋」→ 選一個蛋 →「設定」分頁的「伺服器圖示」。輸入 [Font Awesome Free](https://fontawesome.com/search?o=r&m=free) 的圖示名稱（例如 `cube`、`dragon`、`fa-brands fa-discord`），或直接貼上該網站複製的程式碼，也可以另外指定顏色。留空則由面板依蛋的內容自動選擇。

## 注意事項

- **Minecraft 線上玩家**是由面板主機直接連到遊戲連接埠查詢的。面板主機連不到遊戲連接埠時（防火牆、內網位址），人數不會顯示，其餘功能不受影響。伺服器運作中時，名單是透過主控台指令修改；停止時則直接寫入名單檔案，此時新增正版玩家需要面板主機能連到 `api.mojang.com` 查詢 UUID。
- 釘選的伺服器、檢視方式、走勢線顯示項目與主控台字體大小儲存在各自的瀏覽器中，換裝置需要重新設定；快速指令存在伺服器上（舊版存在瀏覽器裡的快速指令，第一次開啟時會自動搬到伺服器）。
- **資料庫內容**是由面板主機直接連到資料庫主機。匯入 `.sql` 前請先下載備份；勾選「覆蓋」會先刪除所有資料表。執行 SQL 與匯入會記錄在活動紀錄。
- **升級 Pterodactyl 前請先還原。** 面板升級會覆蓋這些修改；升級後請確認本主題是否已支援新版本。
- 本主題直接修改內建的 classic 主題；在「主題」頁啟用其他主題時，外觀會改由該主題決定，翻譯與功能仍然有效。
- 主題的樣式與程式檔網址會自動加上版本，使用 Cloudflare 時不需要手動清除快取。請不要對面板頁面本身設定「Cache Everything」之類的快取規則，否則瀏覽器拿不到新版頁面。
- 字型（Inter、Noto Sans TC、JetBrains Mono）與 Font Awesome Free 圖示字型已內建在主題中，不會連到 Google 或其他外部網站。

## 修改的檔案

| 路徑 | 內容 |
| --- | --- |
| `app/` | 語言切換 API、用量統計、管理後台總覽、外觀設定、額度與自助建立伺服器、Minecraft 工具（核心、模組與插件、MOTD、崩潰分析、玩家）、快速指令、自訂啟動指令、切換核心、資料庫內容、API 金鑰權限範圍、同名檔案處理、伺服器圖示、郵件語言 |
| `config/usage.php` | 用量統計的預設保留天數 |
| `database/migrations/` | 用量統計資料表（含節點溫度）、額度資料表 `glass_quotas`、伺服器選項 `glass_server_options`、API 金鑰權限範圍 `glass_api_key_scopes`、蛋的圖示欄位 |
| `resources/views/` | 郵件樣板與錯誤頁 |
| `resources/lang/zh*` | 後端翻譯 |
| `resources/scripts/` | 前端原始碼（介面翻譯在 `locales/zh/*.json`） |
| `routes/` | 新增的路由 |
| `packages/sdk/` | 主題色彩與字型設定 |
| `public/assets/` | 已編譯的前端 |
| `docs/` | [API 文件](docs/API.md)與截圖 |

### 自行編譯前端

如果修改了 `files/resources/scripts/`，把 `files/` 的內容複製到一份 2.0.0 的面板原始碼，然後執行：

```bash
npm ci
npm run build
```

再把產生的 `public/assets/`（不含 `extensions`）放回 `files/public/assets/`。

## 授權與致謝

- 以 [MIT License](LICENSE) 授權。
- 本專案修改自 [Pterodactyl Panel](https://github.com/pterodactyl/panel)（MIT License，© Dane Everitt and contributors）。Pterodactyl® 是其所有者的商標，本專案與 Pterodactyl 官方無關。
- 主題作者：[clre20](https://github.com/clre20)

---

## English

A dark glassmorphism theme with a complete **Traditional Chinese (zh-TW)** translation for **Pterodactyl Panel 2.0.0**. The client area, admin area, emails, activity log and error messages are translated, and users can switch between 繁體中文 and English at any time. Frontend assets are prebuilt, so Node.js is not required on the server. For Panel 1.15.x use the `1.15.3` branch.

**Install**

```bash
cd ~ && curl -L https://github.com/clre20/pterodactyl-style-zh/releases/latest/download/pterodactyl-style-zh.tar.gz | tar xz
sudo bash pterodactyl-style-zh/install.sh /var/www/pterodactyl
```

The installer backs up every file it replaces and prints a restore command when it finishes. Run the same commands again to update. Restore before upgrading Pterodactyl.

**Usage statistics:** Admin → Usage Statistics shows CPU, memory, disk and network (in/out) per node and per server for today, this month, this year or a custom range, with charts, a ranking table and CSV export. The panel polls each node once a minute (one request per node). Retention (hourly 90 days, daily 2 years by default, or forever) and manual deletion are under the **Data management** button, and charts can be downloaded as images in 5 styles and 4 sizes. Requires the standard `schedule:run` cron.

**Host monitoring:** Wings has no host-level usage API, so run `sudo bash pterodactyl-style-zh/node/install.sh` on every node. It installs `wings-hoststats.service`, which starts and stops with Wings and pushes per-core CPU, memory, disk, CPU temperature, load, CPU model and uptime to the panel every 10 seconds using the URL and token in `/etc/pterodactyl/config.yml`. Remove it with `node/uninstall.sh`.

**Self-service servers:** turn them on under **Admin → Settings → Quotas**, set a default quota (servers, CPU, memory, disk, databases, backups, extra ports, allowed nodes and eggs) and per-user quotas on each user's page. Users then create, resize and delete their own servers within it. No Wings changes are needed.

**Console and quick commands:** the console has text zoom, copying, and a full-window mode. Quick commands sit in their own card beside it; they can be edited and reordered, hold several lines, ask before running, and are stored with the server so every device and subuser sees the same ones.

**Minecraft tools** (Minecraft servers only): install any core [MCJars](https://mcjars.app) offers — Vanilla, Paper, Purpur, Folia, Fabric, Forge, NeoForge, Quilt, Velocity, proxies, hybrids and limbos — with the current core and version detected and a version suggested, switching the Java image when needed; manage mods and plugins and install them from Modrinth or CurseForge (CurseForge appears once an API key is entered under **Admin → Settings → Advanced → Integrations**); design the MOTD with a preview drawn like the multiplayer list and set the server icon; have crash reports and logs explained in plain words; manage players and `server.properties`.

**Databases:** browse tables and rows, run SQL, download a `.sql` dump and import or overwrite from one.

**Startup and core:** an administrator can let a server's users write their own startup command (Admin → Servers → Startup), with every `{{VARIABLE}}` listed beside the editor. Eggs that share a tag can be switched between on the server's Settings page.

**API key scopes:** account keys can be limited to some servers and some permissions; application keys get read or write access to each of the theme's admin features. Subusers gain `tools.*` and `minecraft.*` permissions, and the activity log shows which key took an action. See the **[API reference](docs/API.en.md)**.

**Folder upload:** the Files page has an **Upload folder** button, and folders can be dragged onto the page; subfolders keep their layout, and files that already exist are asked about once.

**Phones:** larger tap targets, inputs that do not make iOS zoom in, server tabs kept within reach, dialogs that slide up from the bottom, and lighter effects for speed and battery.

Licensed under the MIT License. Based on Pterodactyl Panel (MIT). Not affiliated with the Pterodactyl project.

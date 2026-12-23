# 行事曆 App 交接筆記（2026-12-23，對應 0.34.0）

這份讓任何人（或新的 Claude 對話）只靠這個 repo 就能接手。這是公開版，伺服器網址等資訊刻意不寫；使用者手上有。
程式細節以程式碼和 `git log` 為準，這裡主要記「為什麼」和看程式看不出來的事。

## 一、合作偏好
- 回覆用繁體中文、簡短，使用者在手機上看。
- 沒指定的細節選最簡單的做法，做完再說選了什麼。不做沒要求的功能，可以提議。
- 說「給我預覽圖／色卡」：只出圖，不改程式，等選定再改。
- 說「確認好再做」：先回報量測或建議，同意後才改。
- 貼圖說「照這個版本」：照圖的每個細節，只改他說要改的地方。
- 說「用量測的」「中心一樣」：實際量墨跡位置，2x／3x／4x 都量，不能只憑 CSS 推論。
- 每件有意義的修改各自一個版本（+0.1）、一個 commit、一次 push，確認 GitHub Actions 部署成功才做下一件。只改文件不升版。
- 暫時的建置與腳本放 repo 外面。

## 二、專案
- 網址：https://actuarial-lens.github.io/calendar-app/ 。push 到 `main` 後自動測試並部署，約 45 秒。
- Vite + React 19 + TypeScript、純 CSS、Dexie（IndexedDB `blue-week`）、vite-plugin-pwa（`src/sw.ts`）、Vitest、Playwright（Python）。
- 主要位置：`src/App.tsx` 串接；`src/lib/` 純邏輯（`actions`、`repeat`、`alerts`、`search`、`cloudBackup`…）；`src/db/` 存取；`src/notify/` 提醒、推播、雲端備份；`src/components/` 畫面；`server/worker.js` Cloudflare Worker。
- 所有修改都先算成 `Changes`，由 `db/changes.ts` 的 `commit` 寫入，並回傳反向變更供「復原」使用。

## 三、資料在哪裡
- 事項與隨手記只存在每支手機的瀏覽器裡，**不在 GitHub**。Safari 分頁和主畫面 App 的資料是分開的；換網址等於全新的空 App。
- 搬資料有兩條路：設定頁「匯出／匯入」JSON，或「雲端備份」（加密後存到使用者自己的 Cloudflare D1，用 20 碼還原碼取回，留最近 7 天）。
- 雲端備份**不是同步**，同一組還原碼只在一支手機上開啟。忘記還原碼就無法取回。
- 使用者只在換機時還原，不會兩支手機來回合併。

## 四、已定案的設計（不要自行改掉）
- 未完成事項不會自動延後；手動「延後」一次 +1 天，可「恢復」。
- 重複：每日往後排 30 天，每週、每月排 60 天，打開 App 時補排。每月沒有那一天就用月底。
- 改重複事項的標題、時間、分類、提醒、備註、重要、截止日時，問「僅限這次／未來每一次」；改日期只改那一筆；改頻率或結束日會另開一組。
- 有新版時，等使用者離開 App 才重新整理，不打斷輸入。
- 還原方式有「合併」（預設，較新的修改留下）與「回到那一天」（換回備份內容，之後新增的保留），後者可馬上「復原這次還原」。
- 放大鏡在右、齒輪在左，兩邊對稱。
- 配色是「森林墨綠」，變數在 `src/styles.css` 的 `:root`。`App.tsx` 的滑動按鈕色、`vite.config.ts` 與 `index.html` 的主題色是寫死的，要一起改；`e2e/heat.py`、`alerts.py`、`tag_align.py` 也有寫死的 rgb。
- 面板裡的按鈕用 `.btn-primary`／`.btn-ghost`／`.btn-text`；`.btn-outline` 是設定頁的小按鈕。卡片標示用 `.mark`，`.tag` 是上方頁籤。

## 五、測試
- 單元：`for tz in UTC America/Los_Angeles Asia/Taipei; do TZ=$tz npx vitest run; done`（0.34.0：377 個）
- 型別：`npx tsc --noEmit -p tsconfig.json` 與 `-p tsconfig.sw.json`
- e2e：`npm run build && npx vite preview --port 4173`，再 `python3 e2e/<名稱>.py`，說明見 `e2e/README.md`。有印 `FAILS` 的，空的或 0 代表全過；其他的看印出的結果。
- 改按鈕或膠囊跑 `capsule_center.py`；改卡片版面跑 `tag_align.py`；改提示框跑 `alerts.py`、`expired_align.py`。
- 已知：`backup.py` 填完欄位沒有等待就檢查按鈕，常會失敗，加 500ms 等待就過，不是 App 的錯。`offline.py` 的失敗是真的問題（見下面第 2 項）。
- e2e 直接寫 IndexedDB 後要重新整理頁面，畫面才會更新。

## 六、已知但還沒修的問題（由使用者決定要不要修）
1. 重複事項：先在後面一筆選「未來每一次」，再到前面一筆選「未來每一次」，之後新排的會退回舊設定。
2. 離線時點通知打開 App，會出現無法連線（預先快取不認得帶參數的網址，如 `?date=`）。
3. 重複事項只改結束日或頻率時會另開一組：該筆「僅限這次」的修改變成整組設定，個別刪改過的也會被重排。
4. 已過期的「重要＋截止日」按「全部移至本日」或「延後」，截止日會跟著改掉。
5. 推播排程同步失敗後不會自動重試。
6. 按過「不再通知」的事項，之後改日期或標截止日，提示框仍不再列。
7. 結束日早於事項日期時存成「不結束」，但面板寫「到 X 為止」。
8. 切到背景的當下剛好到點的提醒可能漏掉（最多約 15 秒的空窗）。
9. 每週重複落在星期日時，面板提示寫「每日重複」（`repeatHint`）。0.34.0 有了真正的每日重複後更容易誤會。
10. 新版重新整理後若已隔天，畫面可能停在前一天。
11. Worker 的 `/backup/*` 在資料庫出錯時沒有回傳可讀的錯誤。
12. 備份後改過重複頻率或結束日，再用「回到那一天」，會多出一組重複（可用「刪除所有重複」刪掉）。
13. 「復原這次還原」不會改回 3 個提醒設定。

## 七、等使用者在 iPhone 上確認
- 雲端備份：開啟後要看到「上次備份：今天…」。2026-11 中旬檢查時，伺服器上還沒有任何備份。
- 每日重複：四個選項的排列，以及卡片上的「↻ 每日」。
- 對齊是用 Linux 的 Noto Sans TC 量的，iPhone 的字型可能差約 0.5px；若反映沒對齊，先請他截圖。

## 八、Cloudflare（細節見 `server/README.md`）
- Worker 由使用者在網頁貼上 `server/worker.js` 部署，push 到 GitHub **不會**更新它。0.31.0 之後 Worker 沒有再改。
- 需要 KV 綁定 `PUSH_KV`、D1 綁定 `BACKUP_DB`、每分鐘的 Cron，以及 `VAPID_PUBLIC`、`VAPID_PRIVATE`、`APP_SECRET`、`VAPID_SUBJECT`。值只在使用者手上。
- 在 Cloudflare 改設定後一定要按儲存，曾因沒存而失效。

# sand-frame 專案交接

## 目標與使用情境
- 產品名稱：**液態流沙畫框**（`Sand Frame`），極簡相框式純靜態離線液態流沙畫 Web App，版本標記 `v005 · Beta`。
- 裝置定位：全裝置適用（手機直向呈現豎幅藝廊框、桌面與橫向呈現 16:10 橫幅擺飾框）；體感翻轉感測為行動裝置選用加值，桌面可使用「翻轉」按鈕或空白鍵 / `F`。
- 80/20 與分享二分（R053）：主頁只留「翻轉 · 3 組自然色盤 · 留存 PNG 截圖」三組核心控件，連結分享按鈕置於「？」說明頁頂端顯眼處，保持相框極簡視覺重心。

## 使用者已確認的偏好、專案例外及原因
- 使用者一次性完整授權：規格拍板、實作、驗收、`offline.html`、獨立 Git 與公開 Repo `peterkuo/sand-frame`、GitHub Pages、`v001 · Beta` 標記、公開目錄投遞箱同步與標準收尾。
- 專案例外：`offline.html` 與 `tools/verify.mjs`／`tools/history.mjs` 精準白名單同時放行意見許願箱（`https://peterkuo.github.io/webApps/feedback/?...`）與公開目錄連結（`https://peterkuo.github.io/webApps/`，符合 R042），其餘外部連結、CDN 與統計一律禁止。
- `Beta` 發表標記：`version.js` 維持嚴格 `const RELEASE = 'v001';`，畫面由 `app.js` 加上 ` · Beta` 呈現低調純文字 `v001 · Beta by TaiOne`。

## 檔案分工、資料保存、版本與快取機制
- `sand-engine.js`：零 DOM 依賴的 2D 網格細胞自動機＋浮力氣泡屏障引擎（橫向 320×200／直向 224×308），支援質量守恆翻轉、輕拍擾動、3 組低彩度色盤 LUT 與 `Uint32Array` 零 GC 渲染。
- `app.js`：雙層 Canvas 渲染（離屏小畫布＋主畫布柔光漸層氣泡）、180° 翻轉動效（尊重 `prefers-reduced-motion`）、一鍵 PNG 截圖下載、體感翻轉、鍵盤快捷鍵、`localStorage`（`sand-frame.language`、`sand-frame.settings`，`schemaVersion: 1`）與全域錯誤逃生條（原地重置，不使用 `location.reload()`）。
- `style.css`：無印／侘寂共用 Tokens、安全區＋`--top-gap` 頂端留白、`#language` 防截字、等寬不抖動進度讀數、非擠動式 Toast、`ar` RTL 對齊。
- `locales.js` / `tools/directory-names.json`：完整 18 語系翻譯與 R034 分段粗體說明。
- `sw.js` / `site.js` / `download.js` / `versions.js`：沿用 `webapp-kit` 範本的瀏覽器自動查版與安裝版手動更新雙快取隔離、GoatCounter 固定路徑 `/sand-frame/`（僅正式站線上頂層開啟計數）、`Ctrl+S`/`⌘S` 離線單檔下載、按需歷史版本索引。

## 單檔離線版產生與驗收、授權和素材來源
- `offline.html` 由 `node tools/prepare-preview.mjs`（內部呼叫 `tools/offline.mjs`）產生，內嵌 `style.css`、`version.js`、`locales.js`、`sand-engine.js`、`app.js` 與 MIT `LICENSE` 全文。
- 所有程式、幾何圖示（`tools/icons.mjs`）皆為 TaiOne 原創自製、MIT 授權、零外部 CDN。詳見 [RIGHTS.md](RIGHTS.md)。

## 本次更新的通用偏好與範本同步狀態
- 查核日期：2026-12-25，對齊 `webapp-kit` 最新 `AGENTS.md`、`design.md`、`languages.md`、`legal.md`、`publishing.md` 與 `docs/TASTE.md`。
- `.webapp-kit` 與 `docs/WEBAPP-RULES.md` 已建立基準快照。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- 公開目錄：採投遞箱模式排入 `directory_queue`（待 `webApps` 窗口執行 `flush` 合併發布，避免搶鎖塞車）。
- 本機清單 `webApps.html`：將於發布驗證時登記／註記狀態（不將區網位址寫入公開 Git）。

## 本機預覽、測試、建置及發布指令
```powershell
cd C:\projects\webApp\sand-frame
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
# 跨專案靜態與煙霧檢查（於 webapp-kit 執行）
node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs sand-frame
node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs sand-frame
# 發布並排入公開目錄投遞箱
node C:\projects\webApp\webapp-kit\tools\publish-app.mjs sand-frame --publish --queue
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- 儲存庫：`https://github.com/peterkuo/sand-frame`（Public，`main` 分支，Pages 來源為 `main` 根目錄）
- 正式網址：`https://peterkuo.github.io/sand-frame/`
- 部署與線上驗收狀態：待本輪建倉推送後更新確認。

## 已測項目與結果、實機待測項目
- **v002（2026-12-26，依 `docs/REVIEW.md` 修繕 Top 3 與關鍵 Bug）**：
  - `#toast` 改採 Top Layer `popover="manual"`（含舊瀏覽器 fallback），確保 `<dialog>` 內點擊分享／體感／重鋪沙景時提示完整可見（R098）；點擊 `#resetSand` 並自動關閉彈窗以便直接看見新鋪山景，按 `R` 鍵亦補齊 Toast 回饋。
  - `style.css` 將隱藏 `.icon-btn .btn-label` 的斷點由 `390px` 下修至 `340px`，iPhone 標準寬度（390px）完整顯示「留存／Save」文字並維持 ≥ 44px 熱區（R100）。
  - 體感翻轉改以 `DeviceMotionEvent` 重力 `y` 軸反轉為主、放寬 `DeviceOrientationEvent` `beta`（±35°）為輔，且沙層流動中延後 `resizeOrientation()` 重置，避免旋轉手機誤洗正在沉降的沙山。
  - 靜止狀態點擊畫框直接觸發翻轉、流動中點擊則輕拍釋放氣泡；修正 `nudge()` 空白區補泡條件與氣泡凍結死碼（等殘餘氣泡自然上浮消融再休眠）；主頁移除工程感 `#progressValue` 百分比讀數。
  - 升級 `#saveShot` 支援行動裝置 Web Share Level 2（`navigator.canShare({ files })`）原生圖片分享，並為 `SandSimulation` 與 `#shareApp` 加入 `?p=&s=` 色盤與種子直連還原。
  - 驗證結果：`node --test tools/verify.mjs` **20/20 PASS**、`stability-lint sand-frame` **0 error(s), 0 warn(s)**、`stability-smoke sand-frame` **5/5 gates PASS**。
- 自動化單元與離線／權限／物理守恆測試：`node --test tools/verify.mjs` **20/20 PASS**
- 靜態穩定度檢查：`stability-lint sand-frame` **0 error(s), 0 warn(s)**
- 無頭 Edge 混沌煙霧測試：`stability-smoke sand-frame` **5/5 gates PASS**
- 無頭 Edge 核心互動與視覺截圖驗證：桌面 `1280×800` 與手機 `390×844` 無水平溢位、翻轉沉降正常、3 色盤切換與 `localStorage` 持久化正常、PNG 截圖 Toast 正常、`?` 彈窗與 `feedback`/`catalogLink` 網址正確、`de` 最長字與 `ar` RTL 無破版、`file://` 實開 `offline.html` 運作正常、0 `console.error` / `pageerror`。
- 實機待測：iPhone Safari / Android Chrome 主畫面獨立安裝後 `DeviceOrientation` 體感翻轉手感、實際長按選字與螢幕安全區外觀。

## 已知限制與下一步
- 轉正（移除 `Beta` 標記）前，須依規範通過 5 角色黑盒假人驗貨（Persona QA）。
- `DeviceOrientation` 需支援動作感測之行動裝置與 iOS 13+ 權限核准；桌面可改用「翻轉」按鈕或空白鍵 / `F`。
- 旋轉視窗在直向與橫向版面之間切換時，會依新比例重塑初始山巒層理。

- 2026-12-27 (v003): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。

## v004 回歸檢查

寬字型或德文介面下允許窄螢幕換行，檢查 360px 和 390px 不超出視窗。網頁與離線版都須可操作。

## v005 靜態覆核

縮減手機安全區外留白、語言選單移入說明頂端、目錄連結統一識別碼、剪貼簿拒絕時嘗試選取複製，仍失敗走原替代流程、離頁清理裝置資源、安全來源檢查與裝置降級說明。Chrome 桌機與手機模擬、網頁與離線回測，未用真實硬體。見 _codex-review/lifecycle-20261229/phase9/T2/sand-frame.json，待獨立複驗，未提交或發布。


## 本機封存相容補驗 v005（未提交、未發布）
只在檢查 v004 時辨認原目錄連結，封存內容保留舊標記。現版需唯一 moreApps。證據見工作區 _codex-review/lifecycle-20261229/phase9/cross-archive/sand-frame/evidence.json。

## 實景背景升級 v005（已通過評審團 2.1 `95 / 100`）
- 原封接入 `R230` 核准母版 `./real-backdrop.js`（`mode: 'dom', anchor: 'desk', domContactShadow: false`，`stageEl: #frameStage` 與 `#frameShell` 180° 翻轉動畫解耦，`dialog` 對齊 `#helpDialog`），同步納入 `sw.js` 離線快取與 `offline.html` 單檔內嵌。
- 啟用實景照片（`html.rb-dom-active`）時，畫框外圍完全透明露出 `.rb-dom-bg` 實景書桌與牆面散景，中空 `.frame-bezel` 自帶立體落地陰影隨畫框一體縮放位移（關閉重複 DOM 浮影），玻璃空水區切換為半透明清澈微折射水層（`alpha: 42` + 輕柔景深折射），且 `.status-row` 錨定於底部控制列上方安全帶避免移框碰觸；`saveSnapshot()` 自動補回自然水色底層確保輸出 PNG 完整乾淨。
- `tools/history.mjs` 與 `tools/verify.mjs` 在保留 `v004` `legacyLink` 跨版封存相容邏輯前提下，補齊 `indexedDB.open(` 封存前綴隔離；`locales.js` 全 18 語系（對齊 `real-backdrop.js` 各語系實際按鈕名稱）與 `index.html` 預設英文說明同步補入實景照片匯入與構圖鎖定引導。
- 驗證與評審紀錄：`node --test tools/verify.mjs` **20/20 PASS**、`stability-lint --strict` **0 error / 0 warn**、`stability-smoke` **8/8 PASS**、獨立唯讀評審團 2.1（`R227 r2`）總體質 **`95 / 100`**、環境光學融合 **`96 / 100`**（**0 P0 / 0 P1 / 0 P2 / 0 P3**）。

# sand-frame 專案規則

此為獨立的 GitHub Pages Web App（**液態流沙畫框 / Sand Frame**，公開試作版標記 `v001 · Beta`）。先讀相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節、`../webapp-kit/docs/TASTE.md`。無法存取時讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案具體例外優先。用繁體中文（台灣）溝通。

- 每次施工先依共用開工流程檢查規範更新，再按固定順序查 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先完整讀完第一層與第二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 與 Git 工作區。
- 寫入前先向 `webapp-kit/tools/lock.mjs` 取得 `sand-frame` 鎖，收尾時更新 `docs/HANDOFF.md`、`docs/KNOWLEDGE.md`、確認工作區乾淨並釋放鎖。
- 公開目錄同步一律優先採投遞箱模式：`node tools/publish-app.mjs sand-frame --publish --queue`。

## 本專案特有規格與護欄

- **核心物理**：輕量 2D 網格／細胞自動機（`sand-engine.js`，零 DOM 依賴、橫向 320×200／直向 224×308、`Uint8Array` + 浮力氣泡屏障與阻力遮罩、預計算 LUT + `Uint32Array` 寫入 ImageData），嚴格質量守恆、60fps 順暢渲染、靜止自動休眠省電、背景分頁暫停。
- **視覺美學**：對齊無印／侘寂美學，3 組低彩度自然色盤（深海浮金、苔原晨霧、玄武暮光），零廉價 emoji、零浮誇漸層、等寬數字（`tabular-nums`）不抖動、純文字不可點擊 `v001 · Beta by TaiOne`。
- **分享二分（R053）**：主頁 80/20 保留「翻轉 · 3 色盤 · 留存 PNG 截圖」三件核心操作；連結分享按鈕置於「？」說明頁頂端顯眼處。
- **離線白名單**：`offline.html` 僅保留精確前綴的意見許願箱（`https://peterkuo.github.io/webApps/feedback/?...`）與公開目錄連結（`https://peterkuo.github.io/webApps/`，依 R042），其他任何外部資源與統計一律禁止。
- **版本標記**：`version.js` 維持嚴格 `const RELEASE = 'v001';`；畫面以 `BETA_LABEL = ' · Beta'` 呈現低調 `v001 · Beta`（待轉正時通過 Persona QA 後移除）。

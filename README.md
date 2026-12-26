# GEAR AI 顧問診斷 — 產品說明

**版本：v1.0（內容）／遊戲版（React + Phaser 介面）**
**品牌：GEAR｜智能時代的個人進化系統**

---

## 1. 呢個係咩

一份客戶自己填、即時出初步顧問報告的 AI 顧問診斷工具。核心流程**先講目的，後講 AI**：

1. 先幫客戶整理心底想做的事、點解重要、現況同卡點
2. 再用 GEAR 四個角度（G 目標／E 架構／A 代理／R 例行）評估判斷力有幾多係 AI 用得到
3. 最後按身份（打工／創業／企業）同狀態，建議下一步同起點（L1 診斷／L2 架構設計／L3 落地陪跑）

而家有兩個版本，**內容、題目、文案、計分、報告 100% 相同**：

| 檔案 | 版本 | 說明 |
|---|---|---|
| `index.html` | **遊戲版 — GEAR 目的探索之旅** | React 19 + Phaser 3 互動遊戲版，build 成單一 self-contained HTML（約 1.8MB），可直接 `file://` 開或放 GitHub Pages |
| `classic.html` | **舊文字版 v1.0** | 原封不動保留原本 `index.html`（單檔、無外部依賴、離線可用、手機優先） |
| `.nojekyll` | 部署用 | 俾 GitHub Pages 唔好經 Jekyll 處理 |
| `app/` | 遊戲版原始碼 | Vite + React + Phaser；`app/src/...` 係全部 source；`app/dist/` 係 build 中間產物（唔入 git） |
| `screenshots/` | 驗收截圖 | 1440×900 同 390×844 的 landing／遊戲中／報告截圖 |

**遊戲版名稱**：GEAR 目的探索之旅（副標：由你心底想做嘅事開始 · AI 顧問初步診斷）
**定調**：夜晚星空 × 浮島地圖 × 暖燈紙質，承襲品牌色（paper `#f4efe4`、card `#fffdf8`、ink `#1e1b16`、accent `#0e5c4f`、accent-deep `#0a473d`、accent-soft `#e6f0ec`、warm `#9a4a1f`、warm-soft `#f8ecdf`）。
**完全離線、零外部請求**：JS/CSS 全部 inline，字體用系統字體（-apple-system／PingFang HK／Noto Sans TC／Georgia）；世界、角色、地標、粒子、音效全部由 Phaser Graphics／Canvas／WebAudio 程序生成，冇任何外部圖片、CDN、字體或音檔。

---

## 2. 客戶流程（8 站；創業者 9 站）

| 站 | 遊戲世界站點 | 內容 | 備註 |
|---|---|---|---|
| 1 | 目的之泉 | 目的：心底想做的事（p1–p3 三條長答） | 唔提 AI |
| 2 | 現況之境 | 現況：卡點、進度、最唔想犧牲、目的狀態（探索×承諾）、難度（挑戰×技能）、深刻一刻 | 唔計入 G/E/A/R |
| 3 | 目的整理 | 用客戶答案回顧確認（echo） | 可返上一站改 |
| 4 | 目標之塔 | G 目標（3 題評分＋1 條追問） | 0–6 分 |
| 5 | 架構之塔 | E 架構（3 題評分＋1 條追問） | 0–6 分 |
| 6 | 代理之塔 | A 代理（3 題評分） | 0–6 分 |
| 7 | 例行之塔 | R 例行（3 題評分） | 0–6 分 |
| 8 | 身份之門 | 背景：身份（打工／創業／企業）＋分流問題、稱呼、行業、團隊、期限、聯絡 | 按身份改字眼同例子 |
| 9 | 創業者花園（只限創業身份） | 創業者加問：品牌／內容／產品三問 | Dan Koe 練習 |
| 終 | 報告殿堂 | 完成後出報告 | 全頁 React 排版，可列印 |

**遊戲版玩法**：
- 開場 Landing：Phaser 動態星空浮島背景 + 紙質卡片，有齊標題、四角度 chips、私隱聲明、開始旅程／繼續旅程／重新開始、切換文字版連結
- 角色：程序生成小提燈精靈，可用 **方向鍵／WASD** 行，亦可**點擊／按住地面**移動（支援觸控 drag）；行到當前站附近自動打開對話卡
- 引導：HUD 顯示「第 X / N 站」、四粒 G/E/A/R 寶石槽、音效開關、文字版連結、上一站；底部有 persistent「前往下一站／開始回答」按鈕（唔想行路都可用）；點站點標籤亦可開卡（已到訪／當前站）
- 完成回饋：答完一站會亮起站點（小旗＋星）、粒子爆、鏡頭 pan、寶石飛入 HUD；四角度完成有星雨慶祝；下一站角色會自動行過去
- 問題對話卡：一題一答（「第 x / y 題」）、必答檢查（紅字＋震動）、每題「AI 說明」可展開／收起（預設收起，內容 = 原 `HINTS`；數字鍵 1–6 可揀選項）、站內上一題／下一題／完成此站、桌面置中卡片／手機底部 70vh bottom-sheet
- 音效：WebAudio 合成（click／過站／收寶石／完成／error），第一次互動先建立 AudioContext，可靜音；headless／無音效環境唔會 throw
- `prefers-reduced-motion`：減少粒子、鏡頭飄移、震動同轉場動畫
- 世界大小 2400×1700、camera follow、DPR cap 2、手機 390×844 正常運作

**舊文字版（classic.html）**：保留原本 8 步一頁式問卷、進度條、AI 說明隱藏切換、必答檢查、上一頁、報告、分享／複製／列印；由遊戲版 Landing 或 HUD 的「切換文字版」連結進入。

**功能**：每題附「AI 說明」框、進度、必答檢查、自動儲存（重新整理可續玩）、上一站／上一題修改。

---

## 3. 即時報告包含（新舊版內容相同）

1. 客戶心底想做的事（目的、原因、12 個月重點、現況）
2. 你嘅目的狀態：擴散／早閉／延緩／達成 ＋ 針對性建議
3. 四角度雷達圖（SVG 4 軸）、每角分數（0–6）同總分（0–24）
4. 身份透鏡：以打工／創業／企業角度俾限制同建議；創業者顯示品牌／內容／產品答案
5. 最大缺口＋下一步建議
6. 建議起點：L1/L2/L3（以客戶目的做標題）
7. 兩星期最細一步（結合目的狀態、難度調整）
8. 四角度逐項診斷
9. 下一步 CTA：分享／傳送結果、WhatsApp／Email（已設定）、了解 GEAR 課程

**操作**：分享／傳送結果（手機用系統分享，桌面或分享失敗自動複製）、複製結果摘要、列印／存 PDF（專用列印版式：只印報告、白底、panel 避免斷頁、有姓名＋日期 header，`document.title` 設 `GEAR AI 顧問診斷報告｜姓名｜YYYY/MM/DD`）、修改答案（返第一站、保留答案）、重新填寫（清空 answers + localStorage 回首頁）。

- WhatsApp：`https://wa.me/85293841048?text=` + `encodeURIComponent(summaryText)`
- Email：`mailto:delicclub@gmail.com?subject=...&body=...`
- 課程連結：`https://www.delicclub.ai/courses/gear`

---

## 4. 診斷邏輯（改之前知吓）

- **四角度**：每角 3 條評分題，選項分 0／1／2，每角滿分 6。
- **目的狀態**（Marcia 身份狀態）：`diffusion` 擴散、`foreclosure` 早閉、`moratorium` 延緩、`achievement` 達成。
- **難度**（心流）：`easy` 太易、`fit` 啱啱好、`hard` 太難、`unsure` 唔清楚。
- **建議起點**：總分 0–8 → L1 診斷；9–15 → L2 架構設計；16–24 → L3 落地陪跑。
- **身份分流**：`employee` 打工、`founder` 創業、`enterprise` 企業；改字眼、例子、分流問題同結果透鏡。
- **報告文案**：`ANGLES`（四角度診斷）、`STATE_INFO`（狀態）、`CHALLENGE_INFO`（難度）、`LEVELS`（L1/L2/L3）。
- **內容保留**：`app/src/data/content.js` 由 `classic.html` 原封不動抽出（CONFIG／STEPS／HINTS／PERSONAS／ANGLES／LEVELS／STATE_INFO／CHALLENGE_INFO）；`app/src/lib/diagnostic.js` 逐行保留原 `summaryText()`、計分、echo、動態題邏輯。可用 `npm run verify:content` 自動比對。

---

## 5. 顧問設定（改 CONFIG 就得）

- **遊戲版**：改 `app/src/data/content.js` 頂部 `export const CONFIG = { ... }`，然後 rebuild（見第 6 節）。
- **文字版**：直接改 `classic.html` 入面 `var CONFIG = { ... }`。

```js
export const CONFIG = {
  brand: "GEAR｜智能時代的個人進化系統",
  consultantName: "阿南",
  consultantTitle: "GEAR 課程設計者",
  version: "v1.0",
  whatsapp: "85293841048",      // 國碼＋號碼，唔要 + 或空格
  email: "delicclub@gmail.com",
  bookingUrl: "https://www.delicclub.ai/courses/gear"
};
```

- 填 `whatsapp` 後，報告頁自動出現「WhatsApp 傳送」掣（預填整份結果摘要）。
- 填 `email` 後，自動出現「Email 傳送」掣（預填標題同整份摘要）。
- `bookingUrl` 係「了解 GEAR 課程」連結；改 `""` 可以隱藏。

---

## 6. 遊戲版開發同 build（`app/`）

需要 Node 20+（實測 Node 24）同 npm。

```bash
cd app
npm install                 # 安裝 vite / react / react-dom / phaser / vite-plugin-singlefile
npm run dev                 # 本地開發（Vite dev server）
npm run build               # vite build → app/dist/index.html，再自動複製去 repo root index.html
npm run build:app           # 只 build 去 app/dist
npm run build:root          # 只將 app/dist/index.html 複製去 repo root（並檢查外部資源）
npm run verify:content      # 比對 app/src/data/content.js 同 classic.html 內容 100% 一致 + 檢查單檔無外部引用
npm run test:e2e            # headless Chrome（CDP）端到端驗收，輸出 screenshots/ 同 app/e2e-results.json
```

- `app/vite.config.js` 用 `vite-plugin-singlefile` 將 JS/CSS inline；`outDir` 保持 `app/dist`，**唔會**指向 repo root，避免清空 `classic.html` 等檔案。複製由 `app/scripts/build-root.mjs` 負責。
- 測試需要本機 Google Chrome（`/Applications/Google Chrome.app/...`）；`npm run test:e2e` 用 Node 內建 fetch + WebSocket 直接講 CDP，唔使安裝 Playwright／Puppeteer。可單獨跑：`node scripts/e2e-test.mjs employee|world|founder|mobile|reduced`。
- 測試截圖放 `screenshots/`：`landing-desktop-1440x900.png`、`journey-card-desktop-1440x900.png`、`journey-world-desktop-1440x900.png`、`report-desktop-1440x900.png`、`report-desktop-full.png`、`report-founder-desktop-1440x900.png`、`landing-mobile-390x844.png`、`journey-card-mobile-390x844.png`、`journey-now-mobile-390x844.png`、`journey-world-mobile-390x844.png`、`report-mobile-390x844.png`。

### `app/` 目錄結構

```
app/
├── index.html                  Vite entry（title / meta / data-URL favicon，零外部字體）
├── package.json
├── vite.config.js              Vite + React + vite-plugin-singlefile（outDir: dist）
├── scripts/
│   ├── build-root.mjs          build 完複製 dist/index.html → repo root index.html + 外部引用檢查
│   ├── verify-content.mjs      classic.html ↔ content.js 內容比對 + 單檔檢查
│   ├── cdp.mjs                 極簡 CDP client（headless Chrome）
│   └── e2e-test.mjs            端到端驗收（打工 8 站／創業 9 站／reload／修改／世界操作／手機／reduced-motion）
└── src/
    ├── main.jsx                React entry
    ├── App.jsx                 遊戲狀態機（landing / journey / report）、存檔、站點切換、寶石飛入、toast
    ├── styles.css              品牌色、夜晚星空紙質風、HUD、對話卡、報告、print CSS、reduced-motion
    ├── data/content.js         100% 原內容（CONFIG / STEPS / HINTS / PERSONAS / ANGLES / LEVELS / STATE_INFO / CHALLENGE_INFO）
    ├── lib/
    │   ├── diagnostic.js       計分、qView 動態題、echo、summaryText、狀態／level 計算
    │   ├── storage.js          localStorage（新 key gear_consult_diag_game_v1）
    │   └── audio.js            WebAudio 合成音效（第一次互動才建立 AudioContext）
    ├── game/
    │   ├── bridge.js           React ↔ Phaser 溝通
    │   ├── stationMeta.js      世界座標、10 個站點資料、G/E/A/R 寶石色
    │   ├── JourneyScene.js     Phaser 3 場景：程序生成星空／浮島／地標／角色／粒子、鏡頭、WASD＋pointer 移動
    │   └── GameWorld.jsx       Phaser.Game mount（DPR cap 2、report 時 sleep）
    └── components/
        ├── Landing.jsx         開場 overlay
        ├── GameHud.jsx         HUD（站數、寶石槽、按鈕）
        ├── DialogueCard.jsx    RPG 對話卡（逐題、AI 說明、必答震動、數字鍵、echo）
        └── Report.jsx          報告（雷達 SVG、所有 panel、分享／複製／列印／修改／重新填寫）
```

---

## 7. 分享與部署

**最快（完全離線）**：直接 WhatsApp／Email 將 `index.html`（遊戲版）或 `classic.html`（文字版）發俾客戶，對方用瀏覽器打開就用得。

**GitHub Pages（repo root）**：
1. Repo root 已經有 `index.html`、`classic.html`、`.nojekyll`。
2. GitHub repo → Settings → Pages → Source 揀 `Deploy from a branch` → branch `main`、folder `/ (root)`。
3. 之後 `https://<user>.github.io/gear-ai-diagnostic/` 開遊戲版，`/classic.html` 開文字版。
4. 改完 source 記得 `cd app && npm run build`，再 commit repo root `index.html`。

其他靜態 hosting（Netlify Drop／Cloudflare Pages／自己 server）：上載 repo root（或至少 `index.html` + `classic.html` + `.nojekyll`）即可。

> ⚠️ 對外發布公開連結／網域之前，先經 nam 批准（SOUL 紅線：不對外發布）。

---

## 8. 收集客戶結果

呢個產品**冇後端、冇追蹤、冇收集任何資料**；客戶答案只存喺佢自己部裝置（localStorage）。收結果方法：
1. 客戶按「分享／傳送結果」→ 手機系統分享去 WhatsApp／Email；或
2. 按「複製結果摘要」→ 貼上 WhatsApp；或
3. 按「列印／存 PDF」→ 存檔傳回。

想自動收：日後可加 Formspree／Google Sheet／自建 API，屬 v1.1 或以上，需 nam 批准同帳號。

---

## 9. 私隱

- 無後端、無 Cookie、無分析追蹤、無外部請求。
- 遊戲版答案只寫入客戶瀏覽器 localStorage（key: `gear_consult_diag_game_v1`，存 `{answers, screen, stationIndex, questionIndex, hintsOn, savedAt}`）；舊文字版用 `gear_consult_diag_v2`（兩者唔互通）。
- 「重新填寫」會清空 `gear_consult_diag_game_v1` 並回首頁。
- 報告只會喺客戶主動按分享／複製／列印時先離開佢部裝置。

---

## 10. 對應顧問服務（服務菜單）

| 層級 | 客戶得到 | 交付物 | 適合 |
|---|---|---|---|
| **L1 診斷** | 先整理你手上有咩 | 知識資產地圖＋風險清單＋下一步建議（60–90 分鐘對話） | 未清楚由邊度開始 |
| **L2 架構設計** | 把判斷寫成 AI 讀得到嘅系統 | 系統架構圖＋試點流程計劃＋交接文件模板 | 已有方向同基礎 |
| **L3 落地陪跑** | 跑通一次真工作 | 跑通嘅系統＋回測案例＋交接文件 | 想即刻見成果 |

價錢／包裝由 nam 定（呢份文件未設定價）。

---

## 11. 改內容速查

| 想改 | 搵邊度（遊戲版） | 文字版 |
|---|---|---|
| 題目／選項／必答 | `app/src/data/content.js` → `STEPS` | `classic.html` → `STEPS` |
| 每題 AI 說明 | `app/src/data/content.js` → `HINTS` | `classic.html` → `HINTS` |
| 四角度診斷文案 | `app/src/data/content.js` → `ANGLES` | `classic.html` → `ANGLES` |
| 身份分流字眼／透鏡／分流題 | `app/src/data/content.js` → `PERSONAS` | `classic.html` → `PERSONAS` |
| 目的狀態文案 | `app/src/data/content.js` → `STATE_INFO` | `classic.html` → `STATE_INFO` |
| 難度建議文案 | `app/src/data/content.js` → `CHALLENGE_INFO` | `classic.html` → `CHALLENGE_INFO` |
| L1/L2/L3 門檻 | `app/src/lib/diagnostic.js` → `computeResult()` | `classic.html` → `computeResult()` |
| 服務起點內容 | `app/src/data/content.js` → `LEVELS` | `classic.html` → `LEVELS` |
| 品牌／聯絡／版本 | `app/src/data/content.js` → `CONFIG` | `classic.html` → `CONFIG` |
| 世界站點位置／外觀 | `app/src/game/stationMeta.js`、`JourneyScene.js` | — |
| 開場／HUD／報告排版 | `app/src/components/`、`app/src/styles.css` | `classic.html` CSS |

改完遊戲版：
```bash
cd app
npm run verify:content      # 確認內容無改漏
npm run build               # 出 repo root index.html
npm run test:e2e            # 如環境有 Chrome，跑埋端到端驗收
```

---

## 12. 驗收 checklist（上線前）

- [ ] `cd app && npm install && npm run build` 成功，repo root `index.html` 約 1.8MB 單檔
- [ ] `diff <(git show HEAD:index.html) classic.html` 為空（文字版 = 原 v1.0）
- [ ] 遊戲版 Landing 有標題、四角度、私隱、開始旅程；有存檔時有繼續旅程／重新開始
- [ ] 打工流程 8 站、創業流程 9 站（多創業者花園 f1/f2/f3）行完並出報告
- [ ] 必答未答按下一題／完成此站被擋＋出紅字錯誤＋震動
- [ ] 重新整理後可繼續旅程，返回原本站／原本題，答案仍在
- [ ] 修改答案返第一站、答案仍在；重新填寫清空 localStorage 回首頁
- [ ] 報告：雷達圖、總分、目的狀態、身份透鏡、最大缺口、建議起點（含目的 heading）、兩星期最細一步、四角度、創業者加問、WhatsApp／Email／課程 links、分享／複製／列印／修改／重新填寫
- [ ] 鍵盤 WASD／方向鍵、pointer 點擊移動角色；行到站點／按鈕／點站點標籤都開到對話卡
- [ ] 1440×900 同 390×844 無橫向溢出、手機對話卡係 70vh bottom-sheet、input font-size ≥16px
- [ ] 列印預覽只印報告（白底、姓名＋日期 header、無按鈕／canvas）
- [ ] Console 無 error／uncaught exception；Network 無外部 http(s) 請求

---

## 13. 版本紀錄

- **v1.0（2026-12-17）** — 產品化：配置 CONFIG、私隱說明、報告列印版式、分享／WhatsApp／Email 傳送、了解 GEAR 連結、修改答案、產品 footer、favicon／meta；連同使用者說明。內容原封不動保留為 `classic.html`。
- **遊戲版（GEAR 目的探索之旅）** — 新增 React 19 + Phaser 3 互動遊戲版：星空浮島世界、程序生成角色／地標／粒子／音效、逐題 RPG 對話卡、HUD 寶石槽、站點光路、四角度慶祝、localStorage 續玩（`gear_consult_diag_game_v1`）、Vite 單檔 build、`npm run verify:content` 同 headless Chrome 端到端測試（236 項檢查）。

---

## 管線回測（Pipeline Backtest）

本庫已接入共用 runner（`scripts/pipeline_backtest.py`）＋可重跑案例檔 `pipeline-checks/gear-ai-diagnostic.遊戲診斷.json`（5 個 required case：`npm ci`、單檔 build、內容一致性、成品契約、headless Chrome e2e 236 項）。

```bash
python3 scripts/pipeline_backtest.py \
  --cases "pipeline-checks/gear-ai-diagnostic.遊戲診斷.json" \
  --json-out pipeline-checks/evidence/2026-12-26-backtest.json
```

- 退出碼 0＝全部 required case PASS；`pass: true`。實跑證據：`pipeline-checks/evidence/2026-12-26-backtest.json`。
- `product-contract` case（`pipeline-checks/helpers/check_product.py`）pin 住 `classic.html` 的 SHA256（原 v1.0 正本），並檢查 root `index.html` 關鍵內容同零靜態外部引用。
- 案例檔內容改動按平台公約要經人審；e2e case 會重寫 `screenshots/` 同 `app/e2e-results.json`，跑完可用 `git checkout -- screenshots app/e2e-results.json` 還原。

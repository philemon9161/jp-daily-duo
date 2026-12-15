# jp_daily_duo — 每日日本時事 Duolingo 風格日語學習網站（N5–N3）

全本機 Python ＋ **Gemini 4 Hydrogen Subagent** 驅動的每日日語微學習網站，徹底告別 Colab GPU 與小模型亂碼，結合 **Duolingo 風格闖關介面**、**`edge-tts` 男女分聲 MP3（自動備援 Web Speech API）**與 **SM-2 間隔重複複習**，可完全離線本機開啟（`file://`）或零設定部署至 GitHub Pages。

---

## 核心特色

1. **每日 6+1 日本時事主題（N5–N3 混合難度）**
   - 週一 `life`（生活消費）｜週二 `work_travel`（職場旅遊）｜週三 `social`（社群熱議）
   - 週四 `culture`（時事文化）｜週五 `med_tech`（醫療科技）｜週六 `drama_anime`（日劇動漫，100% 原創生活對話）
   - 週日 `review`（週總複習 Boss 關，自動彙整本週一～六重點生字與文法）
2. **雙重品質防線**
   - **Layer 1 本機硬驗證**（`pipeline/validator.py`）：Pydantic v2 Schema、SudachiPy 假名讀音交叉比對＋多音字注意清單、振假名 `漢字《かな》` 還原比對、`word_bank` 詞塊拼接 100% 驗算、防洩題、純簡體／大陸用語與日文漂移偵測（零 OpenCC 盲目誤改）。
   - **Layer 2 獨立校對 Subagent**：獨立上下文的 Gemini 4 Hydrogen Proofreader 逐一複核文法自然度、多音字語境讀音、唯一解與台灣繁中品質。
3. **混合語音引擎（`js/audio.js`）**
   - 優先播放本機 `edge-tts` 預先產出的真人級神經語音 MP3（女聲 `ja-JP-NanamiNeural`／男聲 `ja-JP-KeitaNeural`），支援 `0.7x 🐢`、`0.85x`、`1.0x`、`1.15x` 保音高變速。
   - 若音檔缺失或載入失敗，自動無縫降級至瀏覽器內建日語 `Web Speech API`。
4. **Duolingo 風格 5 種互動題型（`js/quiz_engine.js`）**
   - `match_pairs`（詞彙配對消除）、`listening_choice`（聽力辨識）、`cloze_choice`（情境克漏字）、`word_bank`（字卡組句）、`dialogue_reply`（短對話接話），答錯自動排入尾端重練並送入 SM-2 SRS 複習佇列。
5. **純靜態 PWA 與 JSON 備份**
   - 含 `manifest.webmanifest`（手機可加入主畫面當 App），所有進度、連續天數、XP 與 SRS 存於 `localStorage`，支援一鍵 JSON 匯出／匯入跨裝置同步。

---

## 快速開始（本機預覽與測試）

### 1. 本機直接體驗網站
- **方式 A（最簡單）**：直接雙擊開啟專案根目錄的 [`index.html`](index.html)。
- **方式 B（本機 HTTP 伺服器，完整體驗 PWA 與 MP3）**：
  ```powershell
  uv run python -m http.server 8765
  ```
  接著以瀏覽器開啟 `http://localhost:8765/`。

### 2. 執行自動化測試
```powershell
uv run python -m unittest discover -s tests -v
```

---

## 每日課程產出流程

### 方式 A：使用 Antigravity 自動化工作流（推薦）
直接透過 Antigravity 執行 [`pipeline/workflow_daily.py`](pipeline/workflow_daily.py)（或以 `/automation` 設為每日定時任務），自動串接：
1. `pipeline/fetch_candidates.py`（抓 23 個公開日本 RSS ＋ 12 週歷史去重）
2. **Researcher Subagent**（Gemini 4 Hydrogen）選題與補充背景
3. **Author Subagent**（Gemini 4 Hydrogen）撰寫 `DailyLesson` JSON
4. `pipeline/validator.py`（硬驗證＋多音字偵測）↔ **Proofreader Subagent** ↔ **Revise Subagent**
5. `pipeline/tts_builder.py`（`edge-tts` 男女分聲 MP3 ＋ SHA-256 雜湊快取）
6. `pipeline/build_site_data.py`（編譯 `data/*.js` 並更新 `index.html` 版本號）

### 方式 B：單步本機 CLI 指令
```powershell
# 1. 抓取指定日期之日本 RSS 候選（或週日複習池）
uv run python pipeline/fetch_candidates.py --date 2026-12-15

# 2. 驗證草稿或正式教案 JSON
uv run python pipeline/validator.py --input data/lessons/raw/2026-12-15.json

# 3. 批次產出男女聲 MP3（具快取，重複執行秒跳過）
uv run python pipeline/tts_builder.py --date 2026-12-15

# 4. 編譯靜態前端題庫並更新 index.html 版本號
uv run python pipeline/build_site_data.py
```

---

## 發布至 GitHub Pages（日後上線步驟）

本專案網站入口 `index.html` 直接位於根目錄，完全相容 GitHub Pages 零設定部署：

1. 在 GitHub 建立新 Repository（例：`philemon9161/jp-daily-duo`，勿勾選自動產生 README）。
2. 在本機連結 Remote 並推送：
   ```powershell
   git remote add origin https://github.com/philemon9161/jp-daily-duo.git
   git push -u origin main
   ```
3. 至 GitHub Repository 的 **Settings → Pages**：
   - **Source** 選擇 **Deploy from a branch**
   - **Branch** 選擇 **`main`**、資料夾選擇 **`/ (root)`** → 點擊 **Save**
4. 約 1～2 分鐘後即可於 `https://philemon9161.github.io/jp-daily-duo/` 上網學習，手機瀏覽器可點「加入主畫面」當作每日日語 App 使用！

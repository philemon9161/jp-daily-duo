# 日々日本語（jp_daily_duo v3）— 日式教材風格每日日語學習網站（N5–N3）

全本機 Python ＋ **Gemini 4 Helium Subagent** 驅動的每日時事日語學習帖，融合 **NHK やさしいことばニュース**、**いろどり**、**エリンが挑戦！** 與 **Renshuu** 的設計精髓，以溫潤和紙藍染版面取代模板化介面，支援手機單手操作、**`edge-tts` 男女分聲 MP3 ＋ Web Speech 補音**、**跟讀自動留白＋本機麥克風錄音原音對照**、**方案 A 多使用者 Profile**、**月曆補課**、**個人筆記本**與**多週錯題自動回流**。

---

## 核心規格（v3）

1. **每日拉滿份量 ＋ 防重機制**
   - **15 個生字**（驗證範圍 10–15）＋ `data/history_vocab.json` **365 天內不重複**（SudachiPy 辭書形正規化比對）。
   - **8 條重要文法**（驗證範圍 5–8；主力核心＋實用句型分層）＋ `data/history_grammar.json` **60 天內不重複**。
   - **15 句共用精選例句**（驗證範圍 10–15），與當日生字、文法雙向串連並支援一鍵跟讀連播。
2. **七步驟いろどり學習流（聽・讀・寫・跟讀全包）**
   - ① 生字 → ② 文法 → ③ 例句與跟讀（變速・自動留白・**本機麥克風錄音原音對照**）→ ④ NHK 式短文閱讀（文內生字紅字點查＋2 題理解）→ ⑤ エリン式互動聽力（四段字幕切換對話＋6 題互動聽力）→ ⑥ いろどり引導寫作（半引導填空／自由造句雙模式自動批改）→ ⑦ 10 題綜合練習。
3. **跨日與多使用者功能**
   - **方案 A 多使用者 Profile**（`js/storage.js`）：可建立與切換多位使用者，紀錄、筆記與錯題完全隔離，支援單人 JSON 匯出／匯入，並預留 `StorageAdapter` 擴充雲端同步介面。
   - **學習月曆與補課**：以朱紅印章標示 `済`（當日完成）、`補済`（補課完成）、`途`（進行中）、`未`（漏掉可補課），提供「只看未完成補課」一鍵篩選。
   - **個人單字・文法筆記本**：支援收藏、編輯個人記憶筆記與自造句、篩選常錯項目，並可直接對篩選清單啟動閃卡或小測驗。
   - **多週錯題主動回流**：答錯的原題依 **1 天 → 3 天 → 1 週 → 2 週 → 4 週** 自動排程，每日開課前主動以「溫故熱身」呈現，並可於「錯題複習」頁檢視未來 4 週預告。

---

## 本機預覽與測試

### 1. 本機啟動預覽伺服器（推薦，支援完整 MP3 與麥克風錄音對照）
```powershell
uv run python -m http.server 8765
```
開啟瀏覽器前往 `http://localhost:8765/`。

### 2. 執行自動化測試
```powershell
uv run python -m unittest discover -s tests -v
```

### 3. 每日自動化產課（兩段式 Gemini 4 Helium 工作流）
執行 [`pipeline/workflow_daily.py`](pipeline/workflow_daily.py)（完成建置後預設自動 `git add data/ index.html`、`git commit` 並 `git push` 上推 GitHub；若需暫停自動推送可傳入 `auto_push: false`），或手動執行單步 CLI：
```powershell
uv run python pipeline/fetch_candidates.py --date 2026-12-15
uv run python pipeline/validator.py --input data/lessons/raw/2026-12-15.json
uv run python pipeline/tts_builder.py --date 2026-12-15
uv run python pipeline/build_site_data.py
```

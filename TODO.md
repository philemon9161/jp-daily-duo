# jp_daily_duo（日々日本語）專案交接與待辦清單

> 最後更新：2026-12-17（v3.2）  
> 線上網址：https://philemon9161.github.io/jp-daily-duo/  
> 最新已上線 Commit：`7a1fe88`（v3.1；本機已完成 v3.2 全部 6 項待辦與 `2026-12-17` 三段分級課程，待確認後提交發布）

---

## 一、專案現況速覽（供新對話快速接手，不需翻讀舊對話紀錄）

- **架構**：純靜態前端（`index.html`, `css/style.css`, `js/*.js`）＋ 本機 Python 產課管線（`pipeline/*.py`, `pipeline/prompts/*.md`）＋ `edge-tts` 男女聲 MP3（`data/audio/YYYY-MM-DD/*.mp3`）。
- **目前版本 v3.2 規格**：
  - **三段實質分級內容**：同日單一新聞主題平行產出 **初級（`N5`）**／**中級（`N5–N4`）**／**高級（`N5–N3`）** 三份獨立教材（生字、文法、例句、短文、對話、聽力、寫作、綜合練習與對應音檔），前端切換即時生效（並向下相容 v3.0／v3.1 單級舊課）。
  - **70 / 20 / 10 多元新聞選題**：70% 日本大報・商業生活雜誌・垂直媒體／20% 歐美媒體日文版／10% 歐美原版報刊，搭配各來源 Round-Robin 均衡抽樣、負面速報過濾、近 7 日課程標題去重。
  - **防破題音訊設計**：對話接話（`dialogue_reply`）作答前依男女聲連播 `contextLines` 題幹對話，答題後解析區才提供正確回應語音；情境克漏字（`cloze_choice`）作答前隱藏完整句音檔，答題後才於解析區提供完整句朗讀。
  - **跨課 20 題節奏配對**：綜合練習單字配對優先納入本課生字並由 `window.JP_V3_VOCAB` 依難度抽樣補足至 20 組，每次點選「再挑戰一次」重新抽題並洗牌。
  - **前端安全加固**：`index.html` 加入相容 `blob:` 錄音回放的嚴格 CSP 標頭；`js/app.js` 新增 `safeHttpUrl()` 外連網址 `http(s)://` 白名單檢查。
- **本機課程清單**：
  - `2026-12-15`（v3.0 向下相容，已補齊對話接話題幹音檔）
  - `2026-12-16`（v3.1，已補齊對話接話題幹音檔）
  - `2026-12-17`（v3.2 三段實質分級首課：週四時事文化《班克西街頭新作亮相，幽默聊年末日常》，133 個 MP3）
- **測試指令**：`uv run python -m unittest discover -s tests -v`（15 項執行測試全數通過）

---

## 二、已完成事項（2026-12-17）

- [x] **1. 修正選題機制**：`pipeline/fetch_candidates.py` 改為 70/20/10 配額＋各來源 Round-Robin 抽樣＋刑案／死亡／政治負面速報過濾；`workflow_daily.py` 與 `researcher.md` 傳入近 7 日課程標題避免題材面向重複。
- [x] **2. 擴大新聞與專欄素材來源（70 / 20 / 10 配比）**：全部 RSS URL 已逐一即時連線驗證並寫入 `pipeline/rss_sources.json`（並將 NHK 舊址全面更新為最新 `news.web.nhk`）。
- [x] **3. 三段難易度實質分級（初級 N5／中級 N5–N4／高級 N5–N3）**：升級 `config.py`、`schemas.py`、`validator.py`、`tts_builder.py`、`build_site_data.py`、`workflow_daily.py`、prompts 與前端 `js/app.js`、`index.html`。
- [x] **4. 修正綜合練習對話接話與克漏字破題語音**：`dialogue_reply` 改為作答前依序朗讀 `contextLines` 男女聲、`cloze_choice` 作答前不播完整句，皆改為答題後解析區提供正確句播放；已補齊 `2026-12-15`、`2026-12-16` 既有資料與 MP3。
- [x] **5. 綜合練習單字配對升級為跨課 20 題且重玩變換內容與順序**：更新 `js/quiz_engine.js`（`samplePairs()`）與 `js/app.js`（合併 `window.JP_V3_VOCAB` 詞庫與音檔映射）。
- [x] **6. 前端安全加固**：`index.html` 加入 CSP `<meta>` 標頭，`js/app.js` 新增 `safeHttpUrl()` 白名單驗證並補齊 `tests/test_frontend_smoke.py` 冒煙測試。

---

## 三、後續待辦

- [ ] 確認本機變更與手機／瀏覽器實測無誤後，執行 `git commit` 並 `git push` 部署至 GitHub Pages。

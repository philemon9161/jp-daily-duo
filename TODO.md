# jp_daily_duo（日々日本語）專案交接與待辦清單

> 最後更新：2026-12-17（v3.3）  
> 線上網址：https://philemon9161.github.io/jp-daily-duo/  
> 最新版本：v3.3（含 8 項手機實測優化與 `2026-12-18` 三段實質分級課程）

---

## 一、專案現況速覽（供新對話快速接手，不需翻讀舊對話紀錄）

- **架構**：純靜態前端（`index.html`, `css/style.css`, `js/*.js`）＋ 本機 Python 產課管線（`pipeline/*.py`, `pipeline/prompts/*.md`）＋ `edge-tts` 男女聲 MP3（`data/audio/YYYY-MM-DD/*.mp3`）。
- **目前版本 v3.3 規格**：
  - **三段實質分級內容**：同日單一新聞主題平行產出 **初級（`N5`）**／**中級（`N5–N4`）**／**高級（`N5–N3`）** 三份獨立教材（生字、文法、例句、短文、對話、聽力、寫作、綜合練習與對應音檔），前端切換即時生效（並向下相容 v3.0／v3.1 單級舊課）。
  - **TTS 精準發音與副標題朗讀**：
    - 每日日文副標題（`subtitleJa`）具專屬 `subtitle.mp3` 與頂部喇叭按鈕。
    - 單獨生字與單字配對統一以 SudachiPy 驗證後之純假名 `reading` 合成 MP3（並於 Web Speech 回退優先傳入假名），根治單漢字誤讀（如「壁」讀 `かべ`）。
    - 例句、短文、對話、聽力、寫作與文法對比例句在合成前經 `prepare_tts_text()` 依 `ruby` 振假名與多音字清單＋SudachiPy 比對自動對齊讀音（如 `描《えが》いたり` 轉為 `えがいたり` 送給 TTS），確保畫面振假名與語音 100% 一致。
  - **文法易混淆雙例句對比**：`GrammarContrast` 支援本課文法 `mainExamples`（2 句）＋對比文法 `targetExamples`（2 句），各附振假名、中文翻譯與 MP3 朗讀（向下相容舊課誤／正單句）。
  - **行動端單手 UX 優化**：
    - 收藏夾頂部獨立雙欄 SVG Icon 入口卡片（「閃卡複習」與「快速小測驗」）。
    - 所有語音測驗卡片全面升級為 4 段語速切換（`1.15x` / `1.0x` / `0.85x` / `0.7x`），並與頁首語速即時同步。
    - 「各項練習正確率」、「近期學習紀錄」、「全部已發布課程」、「未來 4 週回流排程預告」四大次要列表收合為精簡 SVG Icon 按鈕，點擊於 Modal 彈窗展開。
    - 支援「超前學習」狀態與專屬抹茶綠印章（`先済` 超前完成／`先` 可超前預習），月曆、日期選單與學習統計全面連動。
  - **70 / 20 / 10 多元新聞選題**：70% 日本大報・商業生活雜誌・垂直媒體／20% 歐美媒體日文版／10% 歐美原版報刊，搭配各來源 Round-Robin 均衡抽樣、負面速報過濾、近 7 日課程標題去重。
  - **防破題音訊設計**：對話接話（`dialogue_reply`）作答前依男女聲連播 `contextLines` 題幹對話，答題後解析區才提供正確回應語音；情境克漏字（`cloze_choice`）作答前隱藏完整句音檔，答題後才於解析區提供完整句朗讀。
  - **跨課 20 題節奏配對**：綜合練習單字配對優先納入本課生字並由 `window.JP_V3_VOCAB` 依難度抽樣補足至 20 組，每次點選「再挑戰一次」重新抽題並洗牌。
  - **前端安全加固**：`index.html` 加入相容 `blob:` 錄音回放的嚴格 CSP 標頭；`js/app.js` 新增 `safeHttpUrl()` 外連網址 `http(s)://` 白名單檢查。
- **本機課程清單**：
  - `2026-12-15`（v3.0 向下相容，已補齊副標題／假名生字／多音字對齊與對話題幹音檔）
  - `2026-12-16`（v3.1，已補齊副標題／假名生字／多音字對齊與對話題幹音檔）
  - `2026-12-17`（v3.2 三段實質分級：週四時事文化《班克西街頭新作亮相，幽默聊年末日常》，134 個 MP3，已修正「壁」與「描いたり」發音並補齊副標題音檔）
  - `2026-12-18`（v3.3 三段實質分級＋文法雙例句對比：週五醫療科技《修圖可一鍵關AI，數位創作自由選》，168 個 MP3，可供今日超前學習）
- **測試指令**：`uv run python -m unittest discover -s tests -v`（17 項執行測試全數通過）

---

## 二、待辦事項

目前手機實測回饋項目已全數完成，暫無待辦項目。後續若有新體驗回饋或功能需求可再新增於此。

---

## 三、已完成事項

### v3.3（2026-12-17）
- [x] **1. 每日課程日文副標題朗讀**：`schemas.py` 新增 `subtitleAudioPath`，`tts_builder.py` 合成 `subtitle.mp3`（已補齊 `2026-12-15`～`2026-12-18`），`app.js` 於 `lesson-subtitle-ja` 旁新增發音喇叭按鈕。
- [x] **2. 修正單獨生字與單字配對 TTS 誤讀**：`tts_builder.py` 改以驗證後純假名 `v.reading` 合成生字 MP3，`quiz_engine.js`（`speakWord(pair)`）與 `app.js` 同步改用假名作為 Web Speech 回退文字，並重新合成 `2026-12-15`～`2026-12-17` 受影響單字（含 `v-kabe`「壁」`かべ`）。
- [x] **3. 修正例句多音漢字 TTS 與振假名不一致**：`tts_builder.py` 新增 `prepare_tts_text(ja, ruby)`（多音字清單＋SudachiPy 讀音比對，自動以 `ruby` 假名對齊多音漢字並保留其餘漢字維持聲調），已重新合成既有課程受影響音檔（含 `2026-12-17` `example_E04.mp3`「描いたり」→ `えがいたり`）。
- [x] **4. 文法易混淆對比改為雙方文法各舉 2 個例句**：`schemas.py` 新增 `ContrastExample` 與 `GrammarContrast.mainExamples`／`targetExamples`，同步更新 `author_core.md`、`proofreader.md`、`revise.md`、`validator.py`、`tts_builder.py` 與 `app.js` 雙分組呈現（向下相容舊課）。
- [x] **5. 收藏夾主頁突顯「閃卡複習」與「快速小測驗」入口**：於 `renderNotebookTab` 與 `style.css` 新增雙欄 SVG Icon 捷徑卡片（靛藍翻卡／朱紅測驗），清楚標示目前篩選題數。
- [x] **6. 語音測驗卡片全面升級 4 段速選單**：`quiz_engine.js` 建立共用 `buildSpeedControlHtml`／`bindSpeedControls`（`1.15x` / `1.0x` / `0.85x` / `0.7x`），取代原本單一 `0.7x` 按鈕並與頁首語速顯示即時同步。
- [x] **7. 精簡頁面版面（四大次要列表收合為 Icon 按鈕彈窗）**：將「近期學習紀錄」、「各項練習正確率」、「全部已發布課程」、「未來 4 週回流排程預告」收合為精簡 SVG Icon 快捷按鈕，點擊於 Modal 展開互動檢視（並一併修正 `我的紀錄` 已掌握錯題數欄位名稱 `masteredMistakesCount`）。
- [x] **8. 支援「超前學習」狀態、專屬印章與進度紀錄**：`progress.js` 新增 `isAdvance`、`advance`／`upcoming` 狀態、`getAdvanceLessonDates` 與 `advanceCount`；`app.js` 完整支援 `先済`／`先` 印章、月曆「可超前學習」篩選與統計呈現。
- [x] **9. 產出明日 `2026-12-18` 三段分級課程（週五醫療科技《修圖可一鍵關AI，數位創作自由選》）並推送 GitHub**。

### v3.2（2026-12-17）
- [x] **1. 修正選題機制**：`pipeline/fetch_candidates.py` 改為 70/20/10 配額＋各來源 Round-Robin 抽樣＋刑案／死亡／政治負面速報過濾；`workflow_daily.py` 與 `researcher.md` 傳入近 7 日課程標題避免題材面向重複。
- [x] **2. 擴大新聞與專欄素材來源（70 / 20 / 10 配比）**：全部 RSS URL 已逐一即時連線驗證並寫入 `pipeline/rss_sources.json`（並將 NHK 舊址全面更新為最新 `news.web.nhk`）。
- [x] **3. 三段難易度實質分級（初級 N5／中級 N5–N4／高級 N5–N3）**：升級 `config.py`、`schemas.py`、`validator.py`、`tts_builder.py`、`build_site_data.py`、`workflow_daily.py`、prompts 與前端 `js/app.js`、`index.html`。
- [x] **4. 修正綜合練習對話接話與克漏字破題語音**：`dialogue_reply` 改為作答前依序朗讀 `contextLines` 男女聲、`cloze_choice` 作答前不播完整句，皆改為答題後解析區提供正確句播放；已補齊 `2026-12-15`、`2026-12-16` 既有資料與 MP3。
- [x] **5. 綜合練習單字配對升級為跨課 20 題且重玩變換內容與順序**：更新 `js/quiz_engine.js`（`samplePairs()`）與 `js/app.js`（合併 `window.JP_V3_VOCAB` 詞庫與音檔映射）。
- [x] **6. 前端安全加固**：`index.html` 加入 CSP `<meta>` 標頭，`js/app.js` 新增 `safeHttpUrl()` 白名單驗證並補齊 `tests/test_frontend_smoke.py` 冒煙測試。
- [x] **7. 產出 `2026-12-17` 三段分級課程並部署 GitHub Pages**：Commit `0f00a32` 已上線。

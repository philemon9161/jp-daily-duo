# jp_daily_duo（日々日本語）專案交接與待辦清單

> 最後更新：2026-12-23（v3.5）  
> 線上網址：https://philemon9161.github.io/jp-daily-duo/  
> 最新版本：v3.5（新增專職高階 `Translator` Subagent 台灣繁中「信・雅・達」翻譯潤飾管線；單字 TTS 改為「漢字優先＋SudachiPy 多音字分流」修正重音偏差；新增英文縮寫 `AI`/`SNS`/`QR` 等片假名保護）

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
- **產課與改版部署規範**：**以後所有完成事項（含每日產課、前後端功能修正與詞庫更新）皆直接自動提交並上推 GitHub Pages 上線**（`pipeline/workflow_daily.py` 已內建 Phase 7 自動執行 `git add data/ index.html` → `git commit` → `git push`；手動產課或程式碼改版亦於驗證通過後直接 `git commit` + `git push`）。
- **測試指令**：`uv run python -m unittest discover -s tests -v`（22 項執行測試全數通過、2 項 Node 測試於未安裝 Node 環境自動略過）

---

## 二、待辦事項

### 1. 建立「每日自動產出明天課程」Antigravity 背景自動化排程（含防漏防重）
- **已拍板規格**：
  - **架構**：採行 **方案 1（Antigravity 內建 Scheduled Automation 背景排程）**，100% 沿用現有 v3.5 完整產課管線（[workflow_daily.py](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/pipeline/workflow_daily.py)）與 Phase 7 自動 `git push`。
  - **每日執行時間**：台北時間每天 **21:00**（`CRON_TZ=Asia/Taipei 0 21 * * *`）。
  - **涵蓋星期**：**每週七天皆執行**（週一～週六六大主題＋週日 `review` 週複習）。
  - **補漏與防重策略**：每次觸發時**檢查「今天」與「明天」（台北時區）兩天**，若 `data/lessons/raw/{YYYY-MM-DD}.json` 不存在即自動補產並推送上線，若已存在則安全略過（冪等不覆蓋、不浪費額度）。
- **預定實作步驟（供新對話直接接手執行）**：
  1. 於 `pipeline/workflow_daily.py` 補齊 `date` 動態日期解析（支援 `"today"`／`"tomorrow"` 台北時區）與 `skip_if_exists=True` 冪等防重複檢查（並確認週日 `review` 模式可順暢執行）。
  2. 依 `automation` skill 規範建立背景排程自動化（`CRON_TZ=Asia/Taipei 0 21 * * *`），自包含提示詞明確指示檢查今天＋明天並對缺課日期呼叫 `workflow_daily.py`（`auto_push: true`）。
  3. 執行一次完整測試試跑，驗證權限（工作區、`uv run python`、`git` 推送）並將實際所需權限寫入 `agent_permissions`，最後提示使用者於卡片點擊 **Enable** 正式啟用。

### 2. 收藏庫「單字／文法條列清單」改為精簡 ICON 按鈕收合（不直接展開長頁）
- **需求說明**：收藏夾（`renderNotebookTab`）中目前會在主頁直接以條列式捲動呈現所篩選出的單字／文法內容，改為**不要直接呈現長清單**，比照其他次要列表改用精簡 SVG ICON 按鈕收合起來（顯示筆數），點擊後再於 Modal 彈窗展開瀏覽所選單字／文法清單，讓收藏夾主頁更俐落好操作。
- **預定做法**：
  - 於 `js/app.js` 的 `renderNotebookTab()` 移除主頁直接展開的條列卡片牆，改以精簡 SVG ICON 入口按鈕（如「檢視單字清單（N 筆）」／「檢視文法清單（N 筆）」）呈現，點擊開啟 Modal 彈窗瀏覽（保留發音與取消收藏操作）。

### 3. 收藏夾「單字挑戰（5 大關 × 40 小類生活閃卡）」剩餘 31 小類詞庫與進階功能
- **專屬文件已獨立拆出**：詳見 [VOCAB_CHALLENGE.md](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/VOCAB_CHALLENGE.md)（包含模組架構、核心檔案地圖、剩餘 31 小類待補詞清單、Phase 6 進階功能與完整工作紀錄）。
- **接手原則**：若僅針對「單字挑戰」進行補詞、功能新增或除錯，只需閱讀 `VOCAB_CHALLENGE.md` 即可，不需翻讀本檔。

> （另：v3.4 六大選題與產課引擎已就緒，後續可視需求產出週六 `2026-12-19` 首堂三級獨立作品之「日劇動漫」課程，並提交推送至 GitHub。）

---

## 三、已完成事項

### v3.5（2026-12-23）
- [x] **1. 修正單字發音重音異常（`期限`、`意見` 等同音詞重音跑掉）**：於 `pipeline/tts_builder.py` 新增 `prepare_vocab_tts_text()`（預設保留無歧義漢字原詞讓 `edge-tts` 維持標準東京腔高低音調，僅於多音字黑名單或 SudachiPy 讀音不一致時退回純假名 `reading`），同步套用至 `pipeline/build_vocab_challenge.py`，並批次重錄既有 12 課與單字挑戰受影響之單字 MP3。
- [x] **2. 修正 TTS 英文縮寫發音異常（`AI` 唸成 `I`）**：於 `pipeline/tts_builder.py` 新增 `normalize_acronyms_for_tts()`（以英數邊界保護 `AI`→`エーアイ`、`SNS`、`IT`、`QR`、`IC`、`PC`、`TV`、`NG`、`Wi-Fi`），整合進 `prepare_tts_text()`、`prepare_vocab_tts_text()` 與副標題／測驗語音，並重錄 `2026-12-18` 等既有課程受影響 MP3（含單元測試驗證）。
- [x] **3. 新增專職高階 `Translator` Subagent 台灣繁中「信・雅・達」翻譯潤飾管線並完成全站 12 課批次升級**：建立 `pipeline/prompts/translator.md`、`pipeline/translation_polish.py` 與 `pipeline/workflow_polish_zh.py`（支援分批平行），升級 `pipeline/workflow_daily.py`（Phase 3 Proofreader 通過後抽取純 `(ja, zh)` 句對交由高階模型潤飾再安全回填），同步強化 `author_core.md` 與 `proofreader.md` 審校門檻，並已完成既有全站 12 課（`2026-12-15`～`2026-12-26`）全面「信・雅・達」中文潤飾、硬驗證與重建上線。

### v3.4.1（2026-12-22）
- [x] **1. 修正 `2026-12-19` 中級主題中文翻譯**：將 `重啟人生：家庭餐廳的懷舊與假設閒聊` 修正為更自然貼近副標題 `ファミレスで昔を思い出しながら語り合う夜` 的 `重啟人生：家庭餐廳的懷舊夜聊`，並重建 `data/index.js`、`data/lessons/2026-12-19.js`、`data/history_topics.json` 與 `data/history_drama_anime.json`。
- [x] **2. 修正 `2026-12-21` 文法 2「`～方`」句型發音問題**：`pipeline/tts_builder.py` 新增 `prepare_grammar_pattern_tts(pattern, connection)`（優先擷取 `connection` 內 `漢字（かな）` 標註並內建多音文法覆寫表，將 `～方` 轉為 `かた` 避免被誤讀為 `ほう`），同步更新 `js/app.js` Web Speech 回退邏輯、重新合成 `data/audio/2026-12-21/grammar_g-kata_pattern.mp3`，並補齊單元測試。
- [x] **3. 短文生字快查樣式與提示改為「紅色字」**：`css/style.css` 將 `.vocab-lookup-btn`（含 `ruby rt`）由藍色點狀虛線底線改為朱紅色字體（`var(--vermilion)`），`js/app.js` 提示文字改為「提示：點紅色字詞可快查生字；…」，並同步更新 `README.md`。
- [x] **4. 同步更新模型名稱為 Gemini Helium**：將 `pyproject.toml`、`README.md` 與 `pipeline/prompts/author.md` 中的 `Gemini 4 Hydrogen` 全面更新為 `Gemini 4 Helium`。
- [x] **5. 收藏夾「單字挑戰（5 大關 × 40 小類生活閃卡）」系列開發與改版**：完整工作紀錄與待辦事項已獨立移至 [VOCAB_CHALLENGE.md](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/VOCAB_CHALLENGE.md)（含 Phase 1+2 第一關 9 小類 287 字 / 574 MP3、分頁鑽入＋閃卡配對＋第五關魔王挑戰、翻卡「← 返回上層」＋精選 20 張語音說日文與正確率紀錄）。

### v3.4（2026-12-17）
- [x] **1. 升級週六「日劇動漫（`drama_anime`）」產課機制（30 部片單庫 × 熱門時事雙軌制 × 三級各自 1 部作品）**：
  - 新增 30 部精選片單庫 [drama_anime_catalog.json](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/pipeline/drama_anime_catalog.json)（初級 N5 10 部、中級 N5–N4 10 部、高級 N5–N3 10 部）與輪替紀錄 [history_drama_anime.json](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/data/history_drama_anime.json)。
  - 擴充共用分級獨立主題底座：`pipeline/schemas.py` 新增 `FeaturedWorkInfo` 與 `LessonTierContent` 可選欄位（`titleZh`, `subtitleJa`, `subtitleAudioPath`, `backgroundZh`, `featuredWork`）；`pipeline/tts_builder.py` 支援分級獨立副標題音檔（`beg_subtitle.mp3` / `adv_subtitle.mp3`）；`pipeline/validator.py` 補齊分級主題中文檢查；`js/app.js` 的 `resolveLessonTier()` 同步切換該級標題、副標題朗讀、作品導讀卡（`.featured-work-box`）與背景說明；`pipeline/build_site_data.py` 自動彙整寫入輪替紀錄。
  - `rss_sources.json` 補入即時驗證通過之 `CINRA（影劇文化）` 與 `Yahoo!ニュース（エンタメ）`。
- [x] **2. 升級週二「職場旅遊（`work_travel`）」產課機制（RSS 分組清理 ＋ 單雙週輪替 ＋ 30 實戰情境庫 × 方案 B 三級分流）**：
  - `rss_sources.json` 拆分為 `subTopic: "travel"`（`トラベル Watch`, `乗りものニュース`, `MATCHA`, `Guardian Travel`, `NYT Travel`）與 `subTopic: "work"`（`ITmedia ビジネス`, `東洋経済`, `PRESIDENT Online`, `ダイヤモンド・オンライン`, `WIRED.jp`），移除 `BBC News Japan`、`朝日新聞（経済）` 與促銷過多之 `TRAICY`。
  - 新增 30 個實戰情境庫 [work_travel_catalog.json](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/pipeline/work_travel_catalog.json)（旅遊 15 題＋職場 15 題，各級 5 題）與輪替紀錄 [history_work_travel.json](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/data/history_work_travel.json)，共用 `drama_anime` 之分級獨立主題底座與雙軌載入器。
  - `fetch_candidates.py` 新增單雙週自動輪替 `resolve_active_subtopic()` 與財報／促銷／人事雜訊濾網。
- [x] **3. 輕量優化週一「生活消費（`life`）」選題機制**：
  - `rss_sources.json` 移除 `CNN.co.jp`，新增即時驗證存活之 `食品産業新聞社ニュースWEB`、`流通ニュース` 與 `メシ通（ホットペッパーグルメ）`。
  - 新增 12 情境輕量備援池 [life_fallback_catalog.json](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/pipeline/life_fallback_catalog.json) 與 4 大日常面向輪替脈絡（`load_life_context()`），並於 `researcher.md`／`author_core.md` 強制落地店內實戰對話。
- [x] **4. 優化週四「時事文化（`culture`）」選題質感（80% 日本文化季節藝文 ＋ 20% 國際／社會軟新聞）**：
  - `rss_sources.json` 移除 `毎日新聞（速報）`、`読売新聞オンライン`、`東洋経済`、`BBC News Japan`、`CNN.co.jp`，新增即時驗證存活之 `nippon.com（日本語）`、`和樂web`、`CINRA`、`Japaaan` 與 `ハフポスト日本版`。
  - `fetch_candidates.py` 新增 1～12 月日本季節風物詩（`JAPAN_SEASONAL_MOTIFS`）自動注入 `seasonalGuide`。
- [x] **5. 優化週五「醫療科技（`med_tech`）」選題機制（健康醫療 ↔ 生活科技單雙週輪替 ＋ 日常就醫保健場景）**：
  - `rss_sources.json` 移除 `CNN.co.jp`、`PC Watch`、`Economist SciTech`，拆分為 `subTopic: "health"`（增補實測存活之 `ヨミドクター`、`FYTTE`、`オトナンサー`）與 `subTopic: "tech"`，共用單雙週自動輪替與 3C 特價／硬核資安雜訊濾網。
  - `researcher.md` 與 `author_core.md` 加入健康週強制落地就醫／藥局／症狀描述／作息保健實戰對話規範。
- [x] **6. 輕量優化週三「社群熱議（`social`）」選題與口語特色**：
  - `rss_sources.json` 移除 `CNN.co.jp`、`ダイヤモンド・オンライン`、`ライフハッカー`、`GIGAZINE`，新增即時驗證存活之日本 SNS 授權整理媒體 `grape（グレイプ）`、`オトナンサー` 與 `おたくま経済新聞`。
  - `fetch_candidates.py` 串接 `Google Trends JP` 公開 RSS（`googleTrendsJp`）與個人口袋靈感箱 [social_inbox.json](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/data/social_inbox.json)；`workflow_daily.py` 於採用靈感箱題材並完成建置後自動標記已使用；`researcher.md`／`author_core.md` 強化 SNS 共鳴與聊天表態口語。
- [x] **7. 補齊自動化測試與實測驗證**：新增 [test_v34_topic_engines.py](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/tests/test_v34_topic_engines.py)，全套 24 項單元測試（22 執行＋2 略過）與 6 類 RSS 即時抓稿驗證全數通過。
- [x] **8. 改善各單元句內 ICON 擠壓句子寬度問題（2026-12-18）**：將聽力對話（`.dialogue-line-head`）、短文單句（`.reading-sent-actions`）、生字／文法例句與對比例句（`.sent-row-head`／`.sent-icon-bar`）及測驗日文題幹（`.quiz-prompt-row`）的操作 ICON 獨立成列，讓每行日文句子與中譯享有 100% 完整寬度。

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

# jp_daily_duo（日々日本語）專案交接與待辦清單

> 最後更新：2026-12-22（v3.4.1）  
> 線上網址：https://philemon9161.github.io/jp-daily-duo/  
> 最新版本：v3.4（六日分流選題與產課引擎全面升級：30 部日劇動漫片單庫、30 個職場旅遊實戰情境庫、週一四面向＋店內實戰備援池、週三 SNS 媒體＋Google Trends JP＋口袋靈感箱、週四 80/20 季節風物、週五健康↔科技單雙週輪替，以及共用分級獨立主題前後端底座）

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

### 1. 修正 TTS 英文縮寫發音異常（`2026-12-18` 多句「AI」唸成只有「I」）
- **問題現象**：`2026-12-18` 課程中許多含 `"AI"` 的例句／短文／對話／練習音檔，`edge-tts` 日文語音將 `AI` 吞掉開頭的 `A` 音，聽起來變成只有 `"I"`。
- **預定做法**：
  - 於 `pipeline/tts_builder.py` 的 `prepare_tts_text()` 新增獨立英文縮寫轉日文片假名讀音對照（例如以詞邊界替換 `AI` → `エーアイ`，並一併檢視 `SNS`、`IT`、`QR`、`IC`、`Wi-Fi` 等常見縮寫是否需要保護），確保發音清晰自然。
  - 重新合成 `2026-12-18`（及既有課程若有出現之）受影響 MP3 音檔，並補齊單元測試驗證。

### 2. 收藏庫「單字／文法條列清單」改為精簡 ICON 按鈕收合（不直接展開長頁）
- **需求說明**：收藏夾（`renderNotebookTab`）中目前會在主頁直接以條列式捲動呈現所篩選出的單字／文法內容，改為**不要直接呈現長清單**，比照其他次要列表改用精簡 SVG ICON 按鈕收合起來（顯示筆數），點擊後再於 Modal 彈窗展開瀏覽所選單字／文法清單，讓收藏夾主頁更俐落好操作。
- **預定做法**：
  - 於 `js/app.js` 的 `renderNotebookTab()` 移除主頁直接展開的條列卡片牆，改以精簡 SVG ICON 入口按鈕（如「檢視單字清單（N 筆）」／「檢視文法清單（N 筆）」）呈現，點擊開啟 Modal 彈窗瀏覽（保留發音與取消收藏操作）。

### 3. 收藏夾「單字挑戰（4 大關 × 40 小類生活閃卡）」剩餘 31 小類詞庫與進階功能
- **已完成底座與第一關（Phase 1 + Phase 2）**：前端完整骨架（`index.html`、`js/progress.js`、`js/app.js`、`css/style.css`）、建置與 TTS 腳本（`pipeline/build_vocab_challenge.py`）、4 大關 × 40 小類總目錄（`pipeline/vocab_challenge/catalog.json`），以及 **第一關・新手挑戰 9 小類全部完成**（共 287 字與 574 支 MP3：01 水果 36、02 蔬菜 48、03 肉類與蛋奶 35、04 魚介與水產 36、05 穀物與豆類 30、06 基本調味料 26、07 高湯醬汁與沙拉醬 24、08 香辛料與油品 26、09 乾貨與海藻類 26）。
- **尚未產製之 31 小類清單（各小類詞數不固定，每字皆附 1 組超短搭配詞／點餐短句與 MP3）**：
  - **第二關・美食獵人（剩餘 13 小類，`pipeline/vocab_challenge/stage_2.json`）**：
    - [ ] `s2_01` 10. 居酒屋菜單（居酒屋メニュー）
    - [ ] `s2_02` 11. 壽司店菜單（寿司屋メニュー）
    - [ ] `s2_03` 12. 拉麵店菜單（ラーメン屋メニュー）
    - [ ] `s2_04` 13. 燒肉與串燒菜單（焼肉・焼き鳥メニュー）
    - [ ] `s2_05` 14. 關東煮菜單（おでん屋メニュー）
    - [ ] `s2_06` 15. 清酒與燒酒（日本酒・焼酎）
    - [ ] `s2_07` 16. 居酒屋酒類與飲法（お酒・飲み方）
    - [ ] `s2_08` 17. 咖啡與義式飲品（コーヒー・エスプレッソ）
    - [ ] `s2_09` 18. 咖啡廳茶飲與特調（紅茶・ドリンク）
    - [ ] `s2_10` 19. 西式甜點與蛋糕（洋菓子・ケーキ）
    - [ ] `s2_11` 20. 日式傳統甜點（和菓子）
    - [ ] `s2_12` 21. 咖啡廳輕食（軽食・モーニング）
    - [ ] `s2_13` 22. 點餐與客製化用語（注文・カスタマイズ）
  - **第三關・日常生存（剩餘 10 小類，`pipeline/vocab_challenge/stage_3.json`）**：
    - [ ] `s3_01` 23. 超商與超市麵包（パン・ベーカリー）
    - [ ] `s3_02` 24. 飯糰與常見口味（おにぎり・おむすび）
    - [ ] `s3_03` 25. 櫃檯熱食與炸物（ホットスナック・揚げ物）
    - [ ] `s3_04` 26. 零食與點心（お菓子・スナック）
    - [ ] `s3_05` 27. 超商與超市結帳用語（レジ・買い物）
    - [ ] `s3_06` 28. 洗髮、沐浴與口腔清潔（バス・トイレタリー）
    - [ ] `s3_07` 29. 臉部保養與皮膚護理（スキンケア）
    - [ ] `s3_08` 30. 居家與衣物清潔（洗濯・掃除用品）
    - [ ] `s3_09` 31. 紙品與衛生用品（紙製品・衛生用品）
    - [ ] `s3_10` 32. 常見日用品與小物（日用品・雑貨）
  - **第四關・終極挑戰（剩餘 8 小類，`pipeline/vocab_challenge/stage_4.json`）**：
    - [ ] `s4_01` 33. 常見成藥與症狀分類（市販薬・症状）
    - [ ] `s4_02` 34. 維他命與保健食品（ビタミン・サプリメント）
    - [ ] `s4_03` 35. 藥品包裝用語與劑型（用法・用量・剤形）
    - [ ] `s4_04` 36. 身體部位（体の部位）
    - [ ] `s4_05` 37. 醫院與診所常見科別（診療科）
    - [ ] `s4_06` 38. 掛號、看診與領藥流程（受付・診察・会計）
    - [ ] `s4_07` 39. 常見症狀與身體不適（症状・痛み）
    - [ ] `s4_08` 40. 檢查與治療相關（検査・処置）
- **後續可選進階功能（Phase 6）**：
  - [ ] 各小類新增「四選一速測」模式。
  - [ ] 「我的紀錄」統計面板納入單字挑戰熟記數與通關印章總覽。
- **補詞指令**：編輯對應 `pipeline/vocab_challenge/stage_X.json` 後執行 `uv run python pipeline/build_vocab_challenge.py --tts` 即可自動驗證、更新 JS 與批次合成 MP3。

> （另：v3.4 六大選題與產課引擎已就緒，後續可視需求產出週六 `2026-12-19` 首堂三級獨立作品之「日劇動漫」課程，並提交推送至 GitHub。）

---

## 三、已完成事項

### v3.4.1（2026-12-22）
- [x] **1. 修正 `2026-12-19` 中級主題中文翻譯**：將 `重啟人生：家庭餐廳的懷舊與假設閒聊` 修正為更自然貼近副標題 `ファミレスで昔を思い出しながら語り合う夜` 的 `重啟人生：家庭餐廳的懷舊夜聊`，並重建 `data/index.js`、`data/lessons/2026-12-19.js`、`data/history_topics.json` 與 `data/history_drama_anime.json`。
- [x] **2. 修正 `2026-12-21` 文法 2「`～方`」句型發音問題**：`pipeline/tts_builder.py` 新增 `prepare_grammar_pattern_tts(pattern, connection)`（優先擷取 `connection` 內 `漢字（かな）` 標註並內建多音文法覆寫表，將 `～方` 轉為 `かた` 避免被誤讀為 `ほう`），同步更新 `js/app.js` Web Speech 回退邏輯、重新合成 `data/audio/2026-12-21/grammar_g-kata_pattern.mp3`，並補齊單元測試。
- [x] **3. 短文生字快查樣式與提示改為「紅色字」**：`css/style.css` 將 `.vocab-lookup-btn`（含 `ruby rt`）由藍色點狀虛線底線改為朱紅色字體（`var(--vermilion)`），`js/app.js` 提示文字改為「提示：點紅色字詞可快查生字；…」，並同步更新 `README.md`。
- [x] **4. 同步更新模型名稱為 Gemini Helium**：將 `pyproject.toml`、`README.md` 與 `pipeline/prompts/author.md` 中的 `Gemini 4 Hydrogen` 全面更新為 `Gemini 4 Helium`。
- [x] **5. 收藏夾新增「單字挑戰（4 大關 × 40 小類生活閃卡）」Phase 1 底座與第一關全部 9 小類**：
  - 建立 4 大關 × 40 小類總表 [catalog.json](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/pipeline/vocab_challenge/catalog.json)（9 / 13 / 10 / 8）與自動驗證／建置／TTS 腳本 [build_vocab_challenge.py](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/pipeline/build_vocab_challenge.py)。
  - 完成第一關「新手挑戰（採買食材與調味）」全 9 小類豐富詞庫（[stage_1.json](file:///c:/Users/gemini/Documents/gemini/jp_daily_duo/pipeline/vocab_challenge/stage_1.json)）：水果 36、蔬菜 48、肉類與蛋奶 35、魚介與水產 36、穀物與豆類 30、基本調味料 26、高湯醬汁與沙拉醬 24、香辛料與油品 26、乾貨與海藻類 26，合計 **287 字**、每字皆附 1 組生活搭配短句與 **574 支 `edge-tts` MP3**。
  - 完成前端完整骨架：`js/progress.js` 輕量 SRS 進度與星號紀錄、`js/app.js` 三段切換／4 大關卡／40 小類格狀卡片／3 種翻卡模式（日→中、中→日、聽音辨字）／3 級自評（不熟重出、有印象、已熟記）／分回挑戰與單字表瀏覽、`css/style.css` 日式手帳樣式。
- [x] **6. 單字挑戰改版為分頁鑽入架構、全層級閃卡配對遊戲與「第五關・魔王挑戰」**：
  - 取消關卡與細項同頁捲幕式呈現，改為「關卡總覽 → 點選關卡直接跳轉至該關細項分類頁（附返回關卡總覽）」。
  - 每一細項分類啟動視窗新增「閃卡配對遊戲（隨機抽 20 組）」，並於每一關卡細項頁頂部增設「本關全單字・閃卡配對遊戲」。
  - 新增「第五關・魔王挑戰」，內含 **(1) 初級配對**（全分類隨機抽 20 張，答錯放回牌堆底層，直到 20 張全清空過關）與 **(2) 限時速配對**（全分類隨機抽 20 張、限時 60 秒、答錯放回牌堆底層，20 張全清空過關），並於 `js/quiz_engine.js` 實作 `requeueOnError` 與 `timeLimitSec` 倒數機制、`js/progress.js` 記錄魔王通關次數與最佳秒數。
- [x] **7. 單字挑戰翻卡模式新增「← 返回上層」導覽與「精選 20 張・語音輸入日文」模式（2026-12-23）**：
  - `js/app.js` 的 `openModal()` 支援 `onBack` 參數，於彈窗標題列增設「← 返回上層」按鈕，讓進入翻卡模式、語音挑戰、閃卡配對與單字表後皆可一鍵回到該小類挑戰設定視窗，不再只能按「關閉」直接退回上上層。
  - 翻卡模式新增「語音說日文（精選 20 張・看中文說日文）」功能：顯示中文意思，透過 Web Speech API（`ja-JP`）語音輸入日文並比對漢字／平假名／片假名讀音（不支援麥克風環境自動提供日文鍵盤輸入備援），即時顯示本回正確率，結算後於 `js/progress.js`（`vocabChallengeVoice`）持久化記錄各分類累計與最佳正確率，並列出答錯單字供即席複習。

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

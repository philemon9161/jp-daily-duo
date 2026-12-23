# 收藏夾「單字挑戰（5 大關 × 40 小類生活閃卡）」專屬工作紀錄與待辦清單

> 最後更新：2026-12-23  
> 適用範圍：**若本次任務僅針對「單字挑戰」進行補詞、功能開發或錯誤修正，只需閱讀本文件即可快速接手，不需翻讀 `TODO.md` 或舊對話紀錄。**  
> 線上網址：https://philemon9161.github.io/jp-daily-duo/

---

## 一、模組架構與核心檔案地圖

### 1. 詞庫來源與建置管線
- **4 大關 × 40 小類總表**：`pipeline/vocab_challenge/catalog.json`（第一關 9 類、第二關 13 類、第三關 10 類、第四關 8 類；另有前端第五關「魔王挑戰」）
- **各關卡詞庫原始檔**：
  - `pipeline/vocab_challenge/stage_1.json`（**已完成全部 9 小類，共 287 字**）
  - `pipeline/vocab_challenge/stage_2.json`（**已完成全部 13 小類，共 328 字**）
  - `pipeline/vocab_challenge/stage_3.json`（待補 10 小類）
  - `pipeline/vocab_challenge/stage_4.json`（待補 8 小類）
- **驗證／打包／TTS 腳本**：`pipeline/build_vocab_challenge.py`
  - 補詞後執行：`uv run python pipeline/build_vocab_challenge.py --tts`
  - 自動產出：`data/vocab_challenge/index.js`、`data/vocab_challenge/stage_X.js`、`data/audio/challenge/<subId>/*.mp3`（每字含單字讀音 MP3 與搭配短句 MP3）

### 2. 前端實作位置
- **`index.html`**：載入 `data/vocab_challenge/index.js`（各關卡 `stage_X.js` 採動態載入與快取）。
- **`js/progress.js`**：
  - `vocabChallenge`：輕量 SRS 狀態（`status`, `stage`, `nextDue`, `wrongCount`, `starred`, `lastSeen`）與 `recordChallengeReview` / `toggleChallengeStar` / `getChallengeStats` / `buildChallengeQueue`。
  - `vocabChallengeBoss`：魔王挑戰通關次數與最佳秒數（`getChallengeBossStats` / `recordChallengeBossClear`）。
  - `vocabChallengeVoice`：語音說日文挑戰正確率持久化（`getChallengeVoiceStats` / `recordChallengeVoiceSession`，依小類與總體記錄累計正確率、最佳正確率與近期紀錄，並寫入學習日誌）。
- **`js/quiz_engine.js`**：
  - `mountMatchPairsCard` 支援 `requeueOnError`（答錯放回牌堆底層）、`timeLimitSec`（60 秒倒數）與 `onComplete` 回呼。
- **`js/app.js`**：
  - `openModal(title, bodyHtml, onBind, modalOpts)`：支援 `modalOpts.onBack`，於彈窗標題列提供「`← 返回上層`」按鈕。
  - `renderVocabChallengeView()`：分頁鑽入架構（Level 1 五大關卡總覽 → Level 2 單一關卡細項分類頁／第五關魔王挑戰頁）。
  - `openChallengeSubcategoryModal()`：單一小類挑戰設定視窗（4 種模式：`日 → 中`、`中 → 日`、`聽音辨字`、`語音說日文`；以及精選 15 張、全部挑戰、精選 20 張語音挑戰、重點加強、閃卡配對、單字表）。
  - `openChallengeFlashcards()`：標準翻卡模式（含 3 級自評、自動播音、星號標記、不熟本回重出、`← 返回上層`）。
  - `openChallengeVoiceFlashcards()`：精選 20 張語音說日文模式（顯示中文，同步啟動 Web Speech API `ja-JP` 收音、以 `normalizeJaSpeech()` / `isJaSpeechMatch()` 比對漢字／平假名／片假名、不支援環境提供日文鍵盤輸入備援、即時與結算正確率紀錄、錯字複習清單、`← 返回上層`）。
  - `openChallengeMatchModal()`／`openChallengeWordListModal()`：小類／全關卡／魔王閃卡配對與單字表瀏覽（皆支援 `← 返回上層`）。
- **`css/style.css`**：`.vc-*` 系列樣式與 `.modal-head-actions`。

### 3. 測試與上線規範
- **專屬單元測試**：`tests/test_vocab_challenge.py`
- **全套驗證指令**：`uv run python -m unittest discover -s tests -v`
  - 注意：`tests/test_frontend_smoke.py` 會嚴格檢查 `js/app.js` 不得含任何 emoji 或 dingbat 符號（如 `✓`、`✕`）。
- **部署規範**：功能修正、補詞或測試通過後，直接執行 `git add` → `git commit` → `git push` 上推 GitHub Pages 上線。

---

## 二、待辦事項

### 1. 剩餘 18 小類詞庫與 MP3 建置
> 各小類詞數不固定（建議每小類 20–40 字以上），每字皆附 `word`、`ruby`、`reading`、`meaning`、`pos`、`level` 與 1 組超短生活搭配詞／點餐短句（`phraseJa`、`phraseRuby`、`phraseZh`），完成後執行 `uv run python pipeline/build_vocab_challenge.py --tts`。

- **第二關・美食獵人（已完成全部 13 小類，`pipeline/vocab_challenge/stage_2.json`，共 328 字與 656 支 MP3）**：
  - [x] `s2_01` 10. 居酒屋菜單（居酒屋メニュー）— 28 字
  - [x] `s2_02` 11. 壽司店菜單（寿司屋メニュー）— 28 字
  - [x] `s2_03` 12. 拉麵店菜單（ラーメン屋メニュー）— 26 字
  - [x] `s2_04` 13. 燒肉與串燒菜單（焼肉・焼き鳥メニュー）— 26 字
  - [x] `s2_05` 14. 關東煮菜單（おでん屋メニュー）— 24 字
  - [x] `s2_06` 15. 清酒與燒酒（日本酒・焼酎）— 24 字
  - [x] `s2_07` 16. 居酒屋酒類與飲法（お酒・飲み方）— 26 字
  - [x] `s2_08` 17. 咖啡與義式飲品（コーヒー・エスプレッソ）— 24 字
  - [x] `s2_09` 18. 咖啡廳茶飲與特調（紅茶・ドリンク）— 24 字
  - [x] `s2_10` 19. 西式甜點與蛋糕（洋菓子・ケーキ）— 24 字
  - [x] `s2_11` 20. 日式傳統甜點（和菓子）— 24 字
  - [x] `s2_12` 21. 咖啡廳輕食（軽食・モーニング）— 24 字
  - [x] `s2_13` 22. 點餐與客製化用語（注文・カスタマイズ）— 26 字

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

### 2. 後續可選進階功能（Phase 6）
- [ ] 各小類新增「四選一速測」模式。
- [ ] 「我的紀錄」統計面板納入單字挑戰熟記數、語音挑戰總正確率與通關印章總覽。

---

## 三、已完成工作紀錄

### 2026-12-23
- [x] **精選 20 張語音挑戰流程精簡（移除造句、即時判定對錯並自動跳下一題）**：
  - `openChallengeVoiceFlashcards()` 移除答題後的實用搭配短句區塊，語音辨識完成（或鍵盤送出）後直接判定正確／答錯、顯示日文正解與讀音，並於短暫停留後自動跳至下一題（答對約 1 秒、答錯約 1.8 秒，亦可點「立即下一題 →」手動跳過）。
- [x] **完成第二關・美食獵人全 13 小類詞庫與 MP3 音檔建置**：
  - 建立 `pipeline/vocab_challenge/stage_2.json`（`s2_01`～`s2_13` 共 13 小類、**328 字**，每字皆附振假名、純假名讀音與實用點餐短句），並以 `build_vocab_challenge.py --tts` 產出 `data/vocab_challenge/stage_2.js`、`data/vocab_challenge/index.js` 與 **656 支 `edge-tts` MP3**（失敗 0 支），累計已開放 **22 / 40 小類、615 字**。
  - 補齊 `tests/test_vocab_challenge.py` 第二關全 13 小類驗證測試。
- [x] **修正 Chrome 語音辨識麥克風啟動順序與錯誤診斷（Commit `c5847ff`）**：
  - `openChallengeVoiceFlashcards()` 點擊麥克風按鈕時，改為先停止 `JP_AUDIO` 與 `JP_RECORDER`，並於點擊事件內**同步呼叫 `sr.start()`**，改以就地更新按鈕與狀態文字（不先重繪整個 Modal DOM），避免 Chrome 失去使用者手勢授權。
  - 新增 `onstart`／`onaudiostart` 實際收音狀態顯示，並於錯誤訊息附上瀏覽器原始錯誤碼（如 `not-allowed`、`audio-capture`、`network`）。
- [x] **翻卡模式新增「← 返回上層」導覽與「精選 20 張・語音輸入日文」模式（Commit `8063e7a`）**：
  - `js/app.js` 的 `openModal()` 支援 `onBack` 參數，於標題列增設「← 返回上層」按鈕，進入翻卡、語音挑戰、閃卡配對與單字表後皆可一鍵回到該小類挑戰設定，不再按關閉就直接跳回上上層。
  - 新增「語音說日文（精選 20 張・看中文說日文）」模式：顯示中文、透過 Web Speech API（`ja-JP`）收音辨識日文、統一比對漢字／平假名／片假名讀音（含鍵盤輸入備援）、即時顯示正確率，並於 `js/progress.js`（`vocabChallengeVoice`）持久化記錄各分類累計與最佳正確率及錯字複習清單。

### 2026-12-22
- [x] **單字挑戰改版為分頁鑽入架構、全層級閃卡配對遊戲與「第五關・魔王挑戰」**：
  - 改為「關卡總覽 → 點選關卡直接跳轉至該關細項分類頁（附返回關卡總覽）」。
  - 每一細項分類啟動視窗新增「閃卡配對遊戲（隨機抽 20 組）」，並於每一關卡細項頁頂部增設「本關全單字・閃卡配對遊戲」。
  - 新增「第五關・魔王挑戰」：含 **(1) 初級配對**（全分類隨機抽 20 張，答錯放回牌堆底層，直到 20 張全清空）與 **(2) 限時速配對**（全分類隨機抽 20 張、限時 60 秒、答錯放回牌堆底層），並於 `js/quiz_engine.js` 實作 `requeueOnError` 與 `timeLimitSec`、`js/progress.js` 記錄通關次數與最佳秒數。
- [x] **Phase 1 底座與第一關・新手挑戰全 9 小類完成**：
  - 建立 `catalog.json`、`build_vocab_challenge.py` 與前端完整骨架（`index.html`、`js/progress.js`、`js/app.js`、`css/style.css`、`tests/test_vocab_challenge.py`）。
  - 完成第一關全 9 小類豐富詞庫（`stage_1.json`）：水果 36、蔬菜 48、肉類與蛋奶 35、魚介與水產 36、穀物與豆類 30、基本調味料 26、高湯醬汁與沙拉醬 24、香辛料與油品 26、乾貨與海藻類 26，合計 **287 字** 與 **574 支 `edge-tts` MP3**。

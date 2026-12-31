# 歌謠日語（`songs/`）開發交接文件

> 本文件供新對話快速接續開發與維護「日々日本語・歌謠日語（5～7 天日文歌學習帖）」子模組使用。  
> 最後更新：2026-12-31 19:15（Schema 1.3）｜已包含：本機 MP3 即時自由升降 KEY（`-6`～`+6` 半音變調不變速＋可抽換式 `SongsPitchEngine` 模組）、「循環本日段落」與「標準日語對照」預設 ON、IndexedDB 本機 MP3 持久化＋極簡 2 列播放器與 `⚙ 音檔與對時` 收折、Day 1–7 免滑動格狀切換、電腦版 `.lrc` 選檔過濾、單雙數日男女聲自動輪替、Day N 挑戰直跳＋自動蓋印、**文法挑戰（含待複習文法）**、跟讀日（`practice`）全曲播放、方案 B 三級獨立精選＋日常例句、以及已完成 5 首個人歌曲與新版新手操作手冊 PDF。

---

## 1. 專案總覽與網址

* **定位**：`jp_daily_duo`（日々日本語）下的獨立純 HTML/JS 子網站（比照 `kana/` 架構），承襲和紙藍染教材風格。
* **GitHub Repo**：`https://github.com/philemon9161/jp-daily-duo`（`main` 分支）
* **線上測試網址（GitHub Pages）**：
  * 歌謠日語直達頁：https://philemon9161.github.io/jp-daily-duo/songs/
  * 日々日本語主站（頂部工具列「歌 ↗」與桌機導覽列「歌謠日語 ↗」皆可進入）：https://philemon9161.github.io/jp-daily-duo/
* **版權隔離設計**：
  * GitHub 公開 Repo **僅含程式碼與 3 首公有領域示範曲**（詞曲皆已進入公有領域，音檔為自產神經網路朗讀 MP3，歌曲旋律採 YouTube 官方嵌入）。
  * 個人有版權之 J-POP / 動漫歌曲透過網頁「**匯入本機歌曲 JSON**」、「**載入本機音檔 (MP3/M4A)**」與「**匯入 `.lrc`**」只存於本機瀏覽器 **IndexedDB**／記憶體，絕不上傳 GitHub。
  * `.gitignore` 已忽略 `songs/local_songs/` 內的 `*.json`、`*.lrc`、`*.mp3`、`*.m4a`、`*.wav`。

---

## 2. 檔案結構總覽

```text
songs/
├── index.html                # 主頁（含 YouTube 相容 CSP、假名／字體切換、桌機與手機四分頁導覽）
├── songs.css                 # 和紙藍染風格樣式表（含三步驟分頁、單卡滑動翻頁、對時面板）
├── songs_data.js             # 3 首公有領域示範曲教材資料（含 Colab 強制對齊時間軸）＋ 空白 JSON 範本產生器
├── songs_audio_manifest.js   # 161 個自然女聲朗讀 MP3 對照表（由 build_songs_audio.py 自動產生）
├── songs_store.js            # IndexedDB 儲存引擎（songs / progress / challengeLogs / audioFiles）、LRC 解析對時、JSON 匯入匯出
├── songs_pitch_engine.js     # 可抽換式即時變調引擎（預設 WSOLA / SoundTouch 同源演算法，支援 registerAdapter 升級 WASM）
├── songs_player.js           # 雙軌播放器（本機 MP3/M4A 零廣告模式＋即時升降 KEY ＋ YouTube IFrame 模式）＋ 神經網路 MP3 朗讀
├── songs_challenge.js        # 每週挑戰引擎（單字配對挑戰計時＋Combo＋錯題回流、例句填空四選一、文法情境四選一）
├── songs_app.js              # 主控制器與四視圖（歌曲庫、分日學習教室、每週挑戰、紀錄與複習）
├── build_songs_audio.py      # edge-tts (Nanami 女聲 + Keita 男聲) 批次產製示範曲朗讀 MP3 腳本
├── embed_song_tts.py         # 為個人歌曲 JSON 內嵌輕量 MP3（預設 --mode mixed-day 單數日女聲／雙數日男聲，24kbps mono）
├── PROMPT_HYDROGEN.md        # Gemini Hydrogen 歌曲教材生成與升級標準規範（Schema 1.3）
├── make_lrc.py               # 本機音檔自動產 .lrc 小工具（支援 whisper 偵測或零套件 ffmpeg 模式）
├── colab_align_lrc.py        # Google Colab T4 GPU（stable-ts Forced Alignment）一鍵強制對齊腳本
├── audio/nanami/*.mp3        # 內建示範曲自然女聲朗讀 MP3（274 個）
├── audio/keita/*.mp3         # 內建示範曲自然男聲朗讀 MP3（274 個）
├── lrc/                      # 3 首示範曲經 Colab GPU 強制對齊後之標準 .lrc 檔
│   ├── pd-akatombo.lrc
│   ├── pd-shabondama.lrc
│   └── pd-aogeba.lrc
├── local_songs/README.txt    # 本機個人歌曲素材放置區說明（實檔受 .gitignore 保護）
└── HANDOFF.md                # 本交接文件
```

另已修改之主站檔案：
* `index.html`：於頂部工具列與桌機導覽列新增「歌謠日語 ↗」入口連結。
* `.gitignore`：新增 `songs/local_songs/*.{json,lrc,mp3,m4a,wav}` 忽略規則。

---

## 3. 已完成之核心功能與設計規格

### A. 教材內容與 JSON 規格（`schemaVersion: "1.3"`，向下相容 `1.2` / `1.1`）
* **不加羅馬拼音**，全面使用 `<ruby>` 振假名（可一鍵開關）。
* **分層資料設計（逐句全解析 ＋ 方案 B 三級獨立精選）**：
  * `lyrics[].breakdown: { vocab: [...], grammar: [...] }`：每句歌詞皆附該句完整實詞單字（含讀音、詞性、**JLPT N 級徽章**、中文意思、語境／詞形變化說明）與深度文法拆解（含 **JLPT N 級徽章**、**`connection` 接續方式**與 60～130 字詳細解析）。
  * `days[].vocab` / `days[].grammar` 維持每日預設精選（5～6 個生字、2～3 條文法），並新增 **`days[].vocabByLevel` / `days[].grammarByLevel`**（`beginner` / `intermediate` / `advanced` 三級各自彈性 3～6 字、2～3 文法），**每張卡片皆附獨立日常例句（嚴禁使用歌詞原句）**與 `<ruby>`。
* **內建 3 首公有領域示範曲**（皆已由 Gemini Hydrogen 升級至 `schemaVersion: "1.3"`，含完整三級精選＋全新日常例句與深度文法分析；各 5 天課程）：
  1. **〈赤とんぼ〉**（N4，預設 YouTube：`1D-g_3oJ35s`，備選：`Ld4e1dw0bWI`、`UDdCSDOWWXU`）
  2. **〈シャボン玉〉**（N5，預設 YouTube：`Dtq9JwpxYTg`，備選：`qE2_WRskjB4`、`Laz2F709Jc0`）
  3. **〈仰げば尊し〉**（N3，預設 YouTube：`TN6U4FrzrwA`，備選：`_sEsNJz4uLo`、`9qTSSPgxeJE`）— 已加入「古語 vs 現代日語」專屬文法對照卡（如 `尊し→尊い`、`疾し→早い`、`睦みし→睦んだ`、`別るる→別れる`、`〜ぞなき→〜がない`）。
* **每日份量**：每個 `learn` 日含 **5～6 個生字、3～4 條文法**，每條皆附日常例句（含 `ruby` 振假名與繁體中文翻譯）。
* **空白 JSON 範本**：歌曲庫提供「**下載空白 JSON 範本**」按鈕（`jp_song_template.json`），已升級至 `schemaVersion: "1.2"`，內含 7 天均衡制 `_aiPromptHint` 提示詞與 `breakdown` 範例，可直接貼給免費 AI 網頁版轉換任何日文歌。

### B. 分日學習教室、句內展開解析與單卡翻頁體驗
* 頂部拆成三步驟分頁（避免手機長捲幕）：**`① 歌詞與播放`** → **`② 單字翻頁`** → **`③ 文法翻頁`**。
* **句內手風琴展開解析（Accordion）**：
  * 每句歌詞下方提供 `▾ 單字與文法解析（N字・M文法）` 展開按鈕（預設全收合、單開手風琴模式，展開時自動抑制自動捲動搶焦點）。
  * 展開抽屜內僅呈現**單字**（含 `<ruby>` 讀音、詞性、精選標記、中文、變化說明、`唸` 朗讀按鈕、`＋待複習`／`★ 待複習`）與**文法**（標題、中文與說明）；不加羅馬拼音，亦不重複堆疊右側既有的整句「朗讀」與「↻ 重複」。
  * 展開／收合與切換 `★ 待複習` 皆採**局部 DOM 更新＋背景持久化**，聽歌時操作完全不斷音；從抽屜加入待複習的任何單字會同步收錄進「紀錄與複習」清單及「僅測待複習單字」配對挑戰。
* 單字卡與文法卡皆採**單卡聚焦＋手機左右滑動（Touch Swipe）翻頁**，附進度條與圓點導覽；單字卡提供 **`閃卡遮罩：ON/OFF`** 自我測驗模式。

### C. 雙軌播放器、自然語音朗讀與三層對時
* **YouTube 嵌入模式**：已修正換日重繪時 iframe 失效問題；支援 `0.75x / 0.85x / 1.0x / 1.15x` 調速、**`循環本日段落：ON/OFF`**（重複播放本日第 1 句至最後 1 句）、短廣告長度防呆，以及 3 首示範曲各 3 個推薦版本一鍵切換（已移除「單句自動停」按鈕，單句精練由每句右側 `↻ 重複` 負責）。
* **Day 7（挑戰日）直跳挑戰**：點選 `weekly_challenge` 日（如 Day 7 或示範曲 Day 5）或從前一日點「前往 Day N 挑戰 →」時，直接進入「每週挑戰」分頁並鎖定目前歌曲，不再列出全曲歌詞；完成本曲任一挑戰後自動為該挑戰日蓋上「済」印章。
* **本機音檔模式（MP3 / M4A，IndexedDB 持久化＋即時自由升降 KEY）**：使用 IndexedDB `audioFiles` 儲存區依 `songId` 獨立保存本機 MP3 `Blob`，**重新進入網站或切換歌曲回到原課程皆自動還原**、徹底 0 廣告。載入本機 MP3 後播放器自動切換為**極簡 2 列緊湊模式**（倍速＋`KEY − 原調 ＋` 升降半音控制＋`⚙ 音檔與對時` 折疊抽屜＋播放條）：
  * **變調不變速（`-6`～`+6` 半音）**：由獨立模組 `songs_pitch_engine.js`（預設 WSOLA / SoundTouch 同源演算法）驅動，保留 `registerAdapter` / `setActiveAdapter` 介面供日後無縫升級 WASM 引擎；原調（`0`）時走原生 `<audio>` 零耗電旁路，非原調時自動解碼並無縫切換變調播放條，每曲最後使用之 KEY 存於 IndexedDB `progress.pitchSemitones`。
  * **預設開關**：「循環本日段落」與「標準日文對照」皆預設為 **ON**；倍速與升降 KEY 切換皆採局部 DOM 更新、播放不中斷。
* **Day 1～Day 7 免滑動緊湊格狀切換**：`.day-stepper` 採響應式 Grid 排列（手機版 4 欄 × 2 排、桌機單排均分），免橫向滑動即可一眼點選所有天數；跟讀日（`type === 'practice'`）維持全曲完整歌詞播放。
* **LRC 選檔智慧過濾**：電腦版自動加上 `accept=".lrc"` 限定顯示 `.lrc` 檔，手機版（iOS／Android）維持不設限避免反灰無法選檔。
* **跟唱與練句增強功能**：
  * **歌詞自動捲動（`自動捲動：ON/OFF`）**：唱到新一句時平滑置中跟隨；偵測到使用者手動滑動／滾輪時自動暫停跟隨 4 秒，不與手指搶畫面。
  * **單句重複播放（每句 `↻ 重複` 按鈕）**：點擊即可無限重播該句，每次播完加入 **0.6 秒換氣小停頓**再跳回起點，點同一按鈕、點他句或按取消即可停止。
  * **底部懸浮迷你播放條**：向下捲動離開主播放器時自動浮出（手機版停於底部導覽列正上方不遮擋），提供「播放／暫停」、「-5s 倒退」、倍速切換與「取消重複」快捷操作。
* **自然男女聲日語朗讀與日別自動輪替**：已移除頂部手動切換按鈕；內建 3 首示範曲與個人歌曲皆採**單數日女聲 Nanami、雙數日男聲 Keita** 自動輪替（個人曲透過 `songs/embed_song_tts.py --mode mixed-day` 單聲內嵌、24kbps mono）；無內嵌語音時退回最佳化 Web Speech API。
* **每日單字與文法分級（方案 B）**：支援 `全部`、`初級 (N5)`、`中級 (N5–N4)`、`高級 (N4–N3/N2)` 切換，優先讀取該級獨立精選池（`vocabByLevel`／`grammarByLevel`，彈性 3～6 字、2～3 文法，張張皆附獨立日常例句，不再從 `breakdown` 撈無例句詞條或歌詞原句）。
* **每週挑戰（單字配對＋例句填空＋文法挑戰）**：
  * 單字配對涵蓋整首歌曲所有單字（合併每日精選與逐句 `breakdown.vocab` 去重），每輪 **15 組（分 3 批 × 每次顯示 5 組）** 免捲動；開局預載 15 支音檔快取並改為**局部 DOM 更新**，點擊反應與發音零延遲、答錯閃紅縮短至 220ms。
  * **文法挑戰**：以文法句型＋日常例句（作答前隱藏中譯避免洩題）出題四選一，作答後自動朗讀例句並展開接續方式（`connection`）、深度解析與例句中譯；答錯自動加入待複習文法（`reviewGrammarIds`），支援「僅測待複習文法」與分級篩選。
* **連續播放本日結束自動停止**：當 `循環本日段落：OFF` 時，播完本日最後一句（`+0.3s` 尾音緩衝）自動暫停並提示；手動拉動進度條超過本日終點則不干擾。
* **MP3 / LRC 狀態常駐顯示**：載入本機 MP3 後按鈕變為抹茶綠 `✓ 已載入 MP3：<檔名>`；匯入 `.lrc` 後將 `lrcMeta` 存進 IndexedDB，外層按鈕與對時面板內皆常駐顯示 `✓ 已匯入 .lrc（N 句）`。
* **三層對時工具**（全存於 IndexedDB，匯出單曲 JSON 時自動合併寫入）：
  1. **匯入 `.lrc` 動態歌詞**（支援選檔或直接貼上文字，自動解析 `[mm:ss.xx]` 與間奏空白行；已於 `bd2d03a` 移除 `#input-lrc-file` 的 `accept` 過濾，解決 iPhone／Android／Google Drive 反灰無法點選 `.lrc` 問題）。
  2. **一鍵對齊前奏**（聽到第 1 句開唱點一下自動平移全曲，附 `±0.5s / ±1s` 微調）。
  3. **單句抓秒校準**（開啟後每句出現「設為起點／設為終點」即時抓秒）。
* **Colab GPU 強制對齊**：3 首示範曲皆已透過 Google Colab 免費 T4 GPU 執行 `stable-ts`（Whisper `medium`）強制對齊並回寫 `songs/songs_data.js` 與 `songs/lrc/*.lrc`（Colab VM 已關閉釋放）。

* **全站完整備份與智慧合併還原**（位於「紀錄與複習」頁）：
  * `exportFullBackup()` / `downloadFullBackup()`：一鍵打包所有已匯入本機歌曲（`localSongs`）、各曲學習進度（`progress`）與挑戰歷史（`challengeLogs`）為 `jp_songs_backup_YYYYMMDD.json`，供使用者存至個人 Google Drive。
  * `importFullBackup(raw)`：跨裝置還原時自動智慧合併（聯集已完成天數與單字標記、依時間保留最新對時覆寫、自動去重挑戰紀錄），且在歌曲庫誤選備份檔時亦會自動識別並還原。

---

## 4. 常用指令速查

### 本機預覽與測試
```powershell
# 啟動本機預覽伺服器（開啟 http://localhost:8765/songs/）
uv run python -m http.server 8765

# 執行既有自動化測試（目前 38 項全數通過）
uv run python -m unittest discover -s tests -v
```

### 更新內建示範曲朗讀 MP3
```powershell
uv run python songs/build_songs_audio.py
```

### 個人新歌製作標準 SOP（實戰驗證版）
* **素材與產出存放位置（不進 Git）**：
  * 使用者 Google Drive 共用資料夾捷徑：`G:\我的雲端硬碟\jp-thru-songs.lnk`
  * Windows 實際解析路徑：`G:\.shortcut-targets-by-id\1DjP1XgzZMObNnIF3NcrxbFMIHAhPsRt-\jp-thru-songs\`
  * 流程：每首歌各自建立獨立子資料夾 `<歌名>/`（如 `bliss/`、`the_story_of_us/`、`yusha/`）；使用者先放入 `<歌名>.txt`（正確官方歌詞，按樂句斷行）並提供 YouTube 連結、天數與難度；產出 `<歌名>.mp3`、`<歌名>.lrc`、`<歌名>.json` 直接存回該歌子資料夾，跨電腦／手機即可從 Google Drive 匯入網頁學習。
* **音檔擷取**：
  * Google Colab 資料中心 IP 易被 YouTube 擋下載，建議直接於本機透過既有 `yt-dlp`（`C:\Users\gemini\Documents\gemini\YouTube-to-PDF-A-01\.venv\Scripts\yt-dlp.exe`）＋ `ffmpeg` 擷取 192 kbps MP3（10 秒內完成）。
  * **403 避坑指令**：若預設 DASH 格式（如 format `251`）因缺少 deno 出現 `HTTP Error 403`，改指定 HLS 串流 `-f "ba[protocol^=m3u8]/b[protocol^=m3u8]"` 即可秒速下載轉檔：
    ```powershell
    & "C:\Users\gemini\Documents\gemini\YouTube-to-PDF-A-01\.venv\Scripts\yt-dlp.exe" -f "ba[protocol^=m3u8]/b[protocol^=m3u8]" -x --audio-format mp3 --audio-quality 192K --no-playlist -o "<out>.%(ext)s" "<YouTube_URL>"
    ```
* **時間軸對齊策略（全面優化版，適用於全部歌曲）**：
  * **統一標準流程（本機 `faster-whisper` 字級時間戳 ＋ 實聽尾音確認）**：無論抒情曲、中板或快節奏歌曲，**一律先跑本機已快取之 `faster-whisper`**（位於 `C:\Users\gemini\Documents\gemini\YouTube-to-PDF-A-01\.venv`，模型已快取於 `C:\Users\gemini\.cache\huggingface\hub`，免安裝、免下載、免開 Colab）擷取逐字時間戳（`word_timestamps=True, beam_size=1, cpu_threads=8, local_files_only=True`，3 分鐘歌曲約 1 分鐘完成），逐句錨定精確起唱秒數（±0.1s），再輔以實聽確認長尾音、輕聲氣音與漏辨識段落，徹底避免純人耳分段估秒產生的整體延遲（0.5～1.0s 漂移）。
    ```powershell
    & "C:\Users\gemini\Documents\gemini\YouTube-to-PDF-A-01\.venv\Scripts\python.exe" -c "
    import json
    from faster_whisper import WhisperModel
    model = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=8, local_files_only=True)
    segs, _ = model.transcribe(r'<mp3_path>', language='ja', word_timestamps=True, beam_size=1, vad_filter=False)
    words = [{'start': round(w.start,2), 'end': round(w.end,2), 'word': w.word} for s in segs for w in (s.words or [])]
    open(r'<out_words.json>', 'w', encoding='utf-8').write(json.dumps(words, ensure_ascii=False, indent=2))
    "
    ```
  * **備用（極端重節奏伴奏／人聲被樂器掩蓋時）**：可先以本機快取之 `HTDemucs` 或 Colab T4 GPU 分離純人聲後再跑強制對齊。
  * **避坑提醒**：對動態範圍大的歌曲（如主歌氣音輕、副歌高潮大聲），**切勿使用全曲最高音量（如 99th percentile）作為統一 RMS 靜音裁切門檻**，否則會誤砍輕聲起唱（太晚開始）與漸弱尾音（太早結束）。
* **課程切分原則（最新共識：分節精讀 → 全曲跟讀 → 直跳綜合挑戰）**：
  * **Day 1 ～ Day N-2（`learn` 分節精讀）**：依自然樂段均分全曲歌詞（例如 3 節歌排 5 天、4 節歌排 6 天、長篇 J-POP 排 7 天），每天精學該段歌詞、三級單字與文法。
  * **倒數第 2 天（`practice` 全曲跟讀）**：**一律安排全曲完整歌詞**（所有 `lyrics` ID），讓學習者從頭到尾完整跟唱並清點待複習單字（網頁端亦已針對 `type === 'practice'` 自動顯示全曲）。
  * **最後一天（`weekly_challenge` 每週挑戰）**：點選直接跳轉「每週挑戰」畫面並鎖定本曲，完成任一挑戰（單字配對／例句填空／文法挑戰）即自動蓋上「済」印章。
* **更新現有歌曲時間軸提醒**：
  * 重新匯入新版 `<歌名>.json` 後，若先前在網頁點過「匯入 `.lrc`」或手動對時，請於「對時與 .lrc 工具」點一下 **「重設時間軸」**，清除 IndexedDB 舊覆寫以套用新版秒數。

* **已完成個人歌曲與分享文件（存於 Google Drive `jp-thru-songs`，絕不進 Git，5 首皆為 `schemaVersion: "1.3"` 三級精選＋深度文法＋單聲日別輪替 TTS＋完整全曲跟讀日）**：
  1. **《bliss》**（milet，《葬送的芙莉蓮》特別片尾曲，YouTube：`xqAJprQyTRU`）— `bliss.json`（7 天制：Day 1–5 分段精讀＋Day 6 全曲跟讀 30 句＋Day 7 挑戰，2.72 MB）、`bliss.mp3`、`bliss.lrc`。
  2. **《The Story of Us》**（milet，《葬送的芙莉蓮》第 2 期片尾曲，YouTube：`_1NbGbYG4qg`）— `the_story_of_us.json`（7 天制：Day 1–5 分段精讀＋Day 6 全曲跟讀 50 句＋Day 7 挑戰，3.59 MB）、`the_story_of_us.mp3`、`the_story_of_us.lrc`。
  3. **《勇者》**（YOASOBI，《葬送的芙莉蓮》第 1 期片頭曲，YouTube：`OIBODIPC_8Y`）— `yusha.json`（7 天制：Day 1–5 分段精讀＋Day 6 全曲跟讀 52 句＋Day 7 挑戰，4.73 MB）、`yusha.mp3`、`yusha.lrc`。
  4. **《安けさは川のごとく》**（聖歌 466 番，〈It Is Well with My Soul〉日文版，YouTube：`EES3XCb51AU`）— `yasukesa_wa_kawa_no_gotoku.json`（`schema 1.3`、6 天制：Day 1–4 分節精讀＋Day 5 全曲跟讀 26 句＋Day 6 綜合挑戰，含文語↔現代語對照與三級精選日常例句＋單聲日別輪替 TTS，1.99 MB）、`yasukesa_wa_kawa_no_gotoku.mp3`、`yasukesa_wa_kawa_no_gotoku.lrc`、`yasukesa_wa_kawa_no_gotoku.txt`。
  5. **《人生の海の嵐に》**（聖歌 499 番，〈The Haven of Rest〉日文版，YouTube：`nKaZskw8LmE`，存於 `さんびか\人生の海の嵐に\`）— `jinsei_no_umi_no_arashi_ni.json`（`schema 1.3`、5 天制：Day 1–3 分節精讀＋Day 4 全曲跟讀 28 句＋Day 5 綜合挑戰，含文語↔現代語對照與三級精選日常例句＋單聲日別輪替 TTS，1.61 MB）、`jinsei_no_umi_no_arashi_ni.mp3`、`jinsei_no_umi_no_arashi_ni.lrc`、`jinsei_no_umi_no_arashi_ni.txt`。
  6. **《歌謠日語_新手操作手冊_v2.pdf》**（3 頁 A4，同步最新 Schema 1.3、MP3 持久化、文法挑戰與 Day 7 直跳功能；同步備份於 `jp_daily_duo\歌謠日語_新手操作手冊_v2.pdf`）。

### 未來新歌自動產製 `.lrc`（Colab／本機腳本指令參考）
* **方式 1：Google Colab 免費 T4 GPU 強制對齊（最精準，免裝本機大套件）**
  * 使用 `colab-operator` skill，於 Windows PowerShell 透過 WSL2 呼叫：
    ```powershell
    wsl -d Ubuntu -- /home/gemini/.local/bin/colab new -s lrc-align --gpu T4
    wsl -d Ubuntu -- /home/gemini/.local/bin/colab install -s lrc-align stable-ts yt-dlp
    wsl -d Ubuntu -- /home/gemini/.local/bin/colab upload -s lrc-align /mnt/c/Users/gemini/Documents/gemini/jp_daily_duo/songs/colab_align_lrc.py /content/colab_align_lrc.py
    # 上傳音檔與歌詞後執行：
    # python3 /content/colab_align_lrc.py --audio /content/my_song.mp3 --lyrics /content/my_song.txt --out-lrc /content/my_song.lrc
    # 完成後務必關閉 VM：
    wsl -d Ubuntu -- /home/gemini/.local/bin/colab stop -s lrc-align
    ```
* **方式 2：本機快速產製 `.lrc`**
  ```powershell
  uv run python songs/make_lrc.py --audio songs/local_songs/my_song.mp3 --lyrics songs/local_songs/my_song.txt --update-json songs/local_songs/my_song.json
  ```

---

## 5. 已知注意事項與後續可擴充方向

1. **YouTube Premium 嵌入仍有廣告原因**：Safari ITP 與 Chrome 阻擋第三方 Cookie 會讓 `github.io` 內的 `youtube.com` iframe 無法讀取登入狀態。解法為載入本機音檔（0 廣告），或在電腦 Chrome 針對本站允許第三方 Cookie。
2. **手機端重設時間軸**：若先前已在手機瀏覽器操作過「前奏對齊」或「單句抓秒」，更新網站後請在「對時與 .lrc 工具」點一下 **「重設時間軸」**，以套用最新 Colab GPU 精準秒數。
3. **後續可考慮擴充**：
   * 單句播放結束時增加「+2 秒延播」或「接續播放下一句」快捷按鈕。
   * 幫 3 首公有領域示範曲透過 `score-to-vocal`（Colab）或鋼琴合成產出無版權完整歌曲 MP3 作為預設零廣告音源。
   * 針對使用者自選的新日文歌，以「空白 JSON 範本 ＋ Colab `stable-ts` 強制對齊」走一遍完整新歌製作流程。

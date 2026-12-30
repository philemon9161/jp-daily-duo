# 歌謠日語（Schema 1.3）Gemini Hydrogen 教材生成與升級規範

本規範供 **Gemini Hydrogen（High / Medium）** 產製新日文歌教材或升級既有歌曲 JSON 時使用，確保逐句解析深度、JLPT N 級準確度與三級精選日常例句品質一致。

---

## 一、語言與排版鐵則

1. **繁體中文（台灣用語）**：所有中文意思、文法解析與例句翻譯皆須自然流暢。
2. **不加羅馬拼音**：全面使用 `reading`（純平假名／片假名）與 `ruby` 陣列（`[{ "t": "漢字", "r": "かな" }, { "t": "送り仮名" }]`）。
3. **保留既有時間軸與基本欄位**：升級既有歌曲時，`id`、`title`、`lyrics[].id`、`startSec`、`endSec`、`text`、`ttsText`、`ruby`、`zh`、`days[].day`、`targetLineIds` 一律不可更動。

---

## 二、逐句展開解析（`lyrics[].breakdown`）規格

每一句歌詞的 `breakdown` 必須包含：

### 1. `breakdown.vocab`（該句所有實詞）
每筆物件欄位：
```json
{
  "word": "詞典原形（或歌詞代表形）",
  "reading": "純假名讀音",
  "pos": "詞性（名詞／五段動詞／一段動詞／い形容詞／な形容詞／副詞／接尾詞等）",
  "jlpt": "N5 | N4 | N3 | N2 | N1 | 古語",
  "meaning": "簡明精準的台灣繁中釋義",
  "note": "說明在歌詞中的詞形變化（如て形、被動形、可能形）或語境用法"
}
```

### 2. `breakdown.grammar`（該句核心文法深度剖析）
每筆物件欄位：
```json
{
  "pattern": "句型名稱（例如：動詞ます形＋はてる）",
  "jlpt": "N5 | N4 | N3 | N2 | N1 | 古語",
  "meaning": "一句話核心中文意思",
  "connection": "明確接續方式（例如：動詞ます形去ます ＋ はてる）",
  "explanation": "詳細分析（60～130 字）：1) 說明在這句歌詞中的詞形變化與結構拆解；2) 說明語氣與細微語感（含歌詞常見省略／倒裝／書面語）；3) 補充與日常口語或相似句型的對比差異。"
}
```

---

## 三、每日三級精選翻頁卡（方案 B：`days[].vocabByLevel` / `grammarByLevel`）

每個 `type: "learn"` 的學習日：
1. **預設精選**（`days[].vocab`、`days[].grammar`）：維持每日最精華的 **5～6 個單字、2～3 條文法**（供「全部」檢視）。
2. **三級獨立精選**（`days[].vocabByLevel`、`days[].grammarByLevel`）：
   * `beginner`（初級 N5）
   * `intermediate`（中級 N5–N4）
   * `advanced`（高級 N4–N3／N2・古語）
   * 每級每日採**彈性份量**：**單字 3～6 個、文法 2～3 條**（依當天歌詞實際難度挑選，不為湊數而硬塞無關詞彙）。
3. **全新獨立日常例句（強制要求）**：
   * 每一筆單字與每一條文法**都必須附 1 句全新的日常生活例句**（`examples: [{ "jp": "...", "ruby": [...], "zh": "..." }]`）。
   * **嚴禁直接使用歌詞原句作為例句**，例句須貼近現代日本生活對話或實用情境，且與該詞條／文法精準對應。
   * 每條文法亦須補上 `connection`（接續方式）與詳細 `explanation`。

---

## 四、個人歌曲 TTS 語音內嵌策略

個人歌曲 JSON 透過 `songs/embed_song_tts.py` 內嵌輕量 MP3（預設 `--mode mixed-day`）：
* **單數日（Day 1 / 3 / 5 / 7）**：女聲 Nanami（`ja-JP-NanamiNeural`）
* **雙數日（Day 2 / 4 / 6）**：男聲 Keita（`ja-JP-KeitaNeural`）
* 每句僅存 1 份音檔，檔案體積減半（升級方案 B 後仍維持約 3.5～4.5 MB）。

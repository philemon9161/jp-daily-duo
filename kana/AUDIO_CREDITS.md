# 五十音道場音訊授權說明 (Audio Credits)

本模組採用「真人標準五十音 ＋ 神經網路單字朗讀」雙軌音訊架構：

1. **104 個日語假名標準發音（46 清音、20 濁音、5 半濁音、33 拗音）**
   - 來源：[veardk/just-gojuon](https://github.com/veardk/just-gojuon)（`public/sounds/`）
   - 授權：MIT License（Copyright (c) 2025 Levon）

2. **範例單字與拼圖單字朗讀（105 個日語詞彙）**
   - 來源：Microsoft Edge Neural TTS（`ja-JP-NanamiNeural`），透過 [build_kana_audio.py](build_kana_audio.py) 預先產出。

3. **92 個平假名／片假名標準筆順向量資料**
   - 來源：[KanjiVG](https://github.com/KanjiVG/kanjivg)（透過 [build_kana_strokes.py](build_kana_strokes.py) 打包為 `kana_strokes.js`）
   - 授權：Creative Commons Attribution-Share Alike 3.0 (CC BY-SA 3.0)


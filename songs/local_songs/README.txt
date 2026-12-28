# 本機個人歌曲素材放置區（不進 Git）

此資料夾內的 `*.json`、`*.lrc`、`*.mp3`、`*.m4a`、`*.wav` 已加入 `.gitignore`，不會被上傳至 GitHub。
你可以安心將自己整理的 J-POP / 動漫歌曲檔案放在這裡備份，並從網頁匯入至瀏覽器 IndexedDB 學習。

## 新增一首新歌的標準步驟

1. 在「歌謠日語」網站點擊「下載空白 JSON 範本」，請 AI 將歌詞轉換成 `<歌名>.json`。
2. （選用）若你有該首歌的本機音檔與純文字歌詞檔（一行一句），可用本機工具自動產出 `.lrc` 時間軸：

```powershell
# 自動偵測引擎（有裝 faster-whisper 就用 AI 精準對齊，否則自動用 ffmpeg 開箱即用）
uv run python songs/make_lrc.py --audio songs/local_songs/my_song.mp3 --lyrics songs/local_songs/my_song.txt

# 也可以同時直接把時間軸寫回歌曲 JSON
uv run python songs/make_lrc.py --audio songs/local_songs/my_song.mp3 --lyrics songs/local_songs/my_song.txt --update-json songs/local_songs/my_song.json
```

3. 打開網站 → 匯入 `<歌名>.json`（與 `.lrc` / 本機音檔）即可開始 5～7 天學習。

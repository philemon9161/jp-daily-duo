r"""本機音檔自動產製 .lrc 動態歌詞時間軸小工具（純本機執行，音檔與歌詞不進 Git）。

支援兩種自動對齊引擎：
  1. whisper 引擎（最精準）：若本機已安裝 `faster-whisper` 或 `openai-whisper`，
     自動辨識日語歌唱時間軸，並與你提供的歌詞檔（--lyrics）做讀音／字元對齊。
  2. ffmpeg 引擎（零額外套件，開箱即用）：使用本機 `ffmpeg` 偵測前奏與段落靜音，
     自動估算每句歌詞的 [mm:ss.xx] 時間軸，匯入網頁後可再一鍵微調。

常用範例：
  # 1. 由本機 MP3 + 歌詞文字檔自動產出 .lrc（自動選用最佳可用引擎）
  uv run python songs/make_lrc.py --audio songs/local_songs/my_song.mp3 --lyrics songs/local_songs/my_song.txt

  # 2. 產出 .lrc 並同時把精準時間寫回歌曲 JSON
  uv run python songs/make_lrc.py --audio songs/local_songs/my_song.mp3 --lyrics songs/local_songs/my_song.txt --update-json songs/local_songs/my_song.json

  # 3. 強制指定引擎（auto / whisper / ffmpeg）與手動指定前奏秒數
  uv run python songs/make_lrc.py --audio my_song.mp3 --lyrics my_song.txt --engine ffmpeg --intro-sec 14.5
"""

from __future__ import annotations

import argparse
import difflib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path


def format_lrc_time(sec: float) -> str:
    sec = max(0.0, float(sec))
    minutes = int(sec // 60)
    rem = sec - minutes * 60
    return f"[{minutes:02d}:{rem:05.2f}]"


def normalize_text(text: str) -> str:
    return re.sub(r"[\s　、。,.!！?？「」『』（）()・\-~～♪♫]+", "", text).lower()


def load_lyrics_lines(lyrics_path: Path) -> list[str]:
    raw = lyrics_path.read_text(encoding="utf-8-sig")
    lines = []
    for line in raw.splitlines():
        cleaned = re.sub(r"^\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]", "", line).strip()
        if cleaned:
            lines.append(cleaned)
    if not lines:
        raise ValueError(f"歌詞檔 {lyrics_path} 內沒有有效歌詞行。")
    return lines


def get_audio_duration(audio_path: Path) -> float:
    """使用 ffprobe 或 ffmpeg 取得音檔總長度（秒）。"""
    ffprobe = shutil.which("ffprobe")
    if ffprobe:
        proc = subprocess.run(
            [
                ffprobe,
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(audio_path),
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            return float(proc.stdout.strip())

    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("找不到 ffmpeg，請確認已安裝並加入系統 PATH。")
    proc = subprocess.run(
        [ffmpeg, "-i", str(audio_path)],
        capture_output=True,
        text=True,
        check=False,
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr)
    if not m:
        raise RuntimeError(f"無法讀取音檔長度：{audio_path}")
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def detect_speech_segments_ffmpeg(
    audio_path: Path,
    noise_db: str = "-30dB",
    min_silence: float = 0.6,
) -> tuple[float, list[tuple[float, float]]]:
    """使用 ffmpeg silencedetect 偵測非靜音歌唱區段。"""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("找不到 ffmpeg，請確認已安裝並加入系統 PATH。")

    duration = get_audio_duration(audio_path)
    proc = subprocess.run(
        [
            ffmpeg,
            "-i", str(audio_path),
            "-af", f"silencedetect=noise={noise_db}:d={min_silence}",
            "-f", "null",
            "-",
        ],
        capture_output=True,
        text=True,
        check=False,
    )

    silences: list[tuple[float, float]] = []
    cur_start: float | None = None
    for line in proc.stderr.splitlines():
        ms = re.search(r"silence_start:\s*([0-9.]+)", line)
        if ms:
            cur_start = float(ms.group(1))
            continue
        me = re.search(r"silence_end:\s*([0-9.]+)", line)
        if me:
            end_val = float(me.group(1))
            start_val = cur_start if cur_start is not None else 0.0
            silences.append((start_val, end_val))
            cur_start = None
    if cur_start is not None:
        silences.append((cur_start, duration))

    # 靜音區間反轉為「有聲歌唱區間」
    voiced: list[tuple[float, float]] = []
    cursor = 0.0
    for s_start, s_end in silences:
        if s_start - cursor >= 0.4:
            voiced.append((round(cursor, 2), round(s_start, 2)))
        cursor = max(cursor, s_end)
    if duration - cursor >= 0.4:
        voiced.append((round(cursor, 2), round(duration, 2)))

    if not voiced:
        voiced = [(0.0, round(duration, 2))]

    return duration, voiced


def align_with_ffmpeg(
    audio_path: Path,
    lyrics: list[str],
    intro_sec: float | None = None,
    outro_margin: float = 2.0,
) -> list[tuple[float, float, str]]:
    """依據有聲區段與各句字數比例分配精簡時間軸。"""
    duration, voiced = detect_speech_segments_ffmpeg(audio_path)

    if intro_sec is not None:
        active_start = max(0.0, float(intro_sec))
        active_end = max(active_start + 1.0, duration - outro_margin)
        active_spans = [(active_start, active_end)]
    else:
        active_spans = voiced

    total_voiced = sum(max(0.1, e - s) for s, e in active_spans)
    weights = [max(2, len(normalize_text(line))) for line in lyrics]
    total_weight = sum(weights)

    def map_pos_to_time(pos: float) -> float:
        rem = pos
        for s, e in active_spans:
            span_len = max(0.1, e - s)
            if rem <= span_len:
                return round(s + rem, 2)
            rem -= span_len
        return round(active_spans[-1][1], 2)

    results: list[tuple[float, float, str]] = []
    acc = 0.0
    for line, w in zip(lyrics, weights):
        start_pos = (acc / total_weight) * total_voiced
        acc += w
        end_pos = (acc / total_weight) * total_voiced
        t_start = map_pos_to_time(start_pos)
        t_end = max(t_start + 0.5, map_pos_to_time(end_pos))
        results.append((t_start, t_end, line))
    return results


def try_transcribe_whisper(audio_path: Path, model_size: str = "small") -> list[tuple[float, float, str]] | None:
    """若本機裝有 faster-whisper 或 openai-whisper，回傳日語辨識區段 [(start, end, text), ...]。"""
    try:
        from faster_whisper import WhisperModel  # type: ignore

        print(f"[INFO] 偵測到 faster-whisper，使用 {model_size} 模型辨識日語時間軸…")
        model = WhisperModel(model_size, device="auto", compute_type="int8")
        segments, _ = model.transcribe(str(audio_path), language="ja", vad_filter=True)
        return [(round(s.start, 2), round(s.end, 2), s.text.strip()) for s in segments if s.text.strip()]
    except ImportError:
        pass

    try:
        import whisper  # type: ignore

        print(f"[INFO] 偵測到 openai-whisper，使用 {model_size} 模型辨識日語時間軸…")
        model = whisper.load_model(model_size)
        out = model.transcribe(str(audio_path), language="ja")
        return [
            (round(float(s["start"]), 2), round(float(s["end"]), 2), str(s["text"]).strip())
            for s in out.get("segments", [])
            if str(s.get("text", "")).strip()
        ]
    except ImportError:
        return None


def align_lyrics_to_whisper(
    segments: list[tuple[float, float, str]],
    lyrics: list[str],
) -> list[tuple[float, float, str]]:
    """將乾淨歌詞行對齊到 Whisper 辨識出的時間軸。"""
    if not segments:
        raise ValueError("Whisper 未辨識出任何語音段落。")

    # 建立字元層級時間對照表，再以順序相似度匹配每一行歌詞
    seg_norms = [normalize_text(s[2]) for s in segments]
    results: list[tuple[float, float, str]] = []
    seg_cursor = 0
    total_segs = len(segments)

    for idx, line in enumerate(lyrics):
        target = normalize_text(line)
        best_i = seg_cursor
        best_score = -1.0
        window_end = min(total_segs, seg_cursor + 5)

        for j in range(seg_cursor, window_end):
            score = difflib.SequenceMatcher(None, target, seg_norms[j]).ratio()
            if score > best_score:
                best_score = score
                best_i = j

        if best_score >= 0.35:
            s_start, s_end, _ = segments[best_i]
            seg_cursor = min(total_segs - 1, best_i + 1)
            results.append((s_start, s_end, line))
        else:
            # 找不到高相似度段落時，按剩餘比例內插
            ratio_start = idx / max(1, len(lyrics))
            ratio_end = (idx + 1) / max(1, len(lyrics))
            t0 = segments[0][0]
            t1 = segments[-1][1]
            results.append((
                round(t0 + (t1 - t0) * ratio_start, 2),
                round(t0 + (t1 - t0) * ratio_end, 2),
                line,
            ))

    return results


def build_lrc_content(entries: list[tuple[float, float, str]], title: str = "") -> str:
    lines: list[str] = []
    if title:
        lines.append(f"[ti:{title}]")
    lines.append("[by:jp_daily_duo make_lrc.py]")

    for i, (start_sec, end_sec, text) in enumerate(entries):
        lines.append(f"{format_lrc_time(start_sec)}{text}")
        # 若下一句間隔超過 3 秒（間奏），補上空白結束時間戳，方便單句自動暫停
        if i + 1 < len(entries):
            next_start = entries[i + 1][0]
            if next_start - end_sec >= 3.0:
                lines.append(f"{format_lrc_time(end_sec)}")
        else:
            lines.append(f"{format_lrc_time(end_sec)}")

    return "\n".join(lines) + "\n"


def update_song_json(json_path: Path, entries: list[tuple[float, float, str]]) -> int:
    data = json.loads(json_path.read_text(encoding="utf-8-sig"))
    lyrics_arr = data.get("lyrics", [])
    updated = 0
    for i, line_obj in enumerate(lyrics_arr):
        if i < len(entries):
            line_obj["startSec"] = round(entries[i][0], 1)
            line_obj["endSec"] = round(entries[i][1], 1)
            updated += 1
    json_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return updated


def main() -> int:
    parser = argparse.ArgumentParser(description="本機音檔自動產製 .lrc 動態歌詞時間軸工具")
    parser.add_argument("--audio", required=True, type=Path, help="本機音檔路徑（MP3 / M4A / WAV）")
    parser.add_argument("--lyrics", required=True, type=Path, help="歌詞純文字檔路徑（一行一句）")
    parser.add_argument("--output", type=Path, default=None, help="輸出 .lrc 路徑（預設與音檔同名 .lrc）")
    parser.add_argument("--engine", choices=["auto", "whisper", "ffmpeg"], default="auto", help="對齊引擎（預設 auto）")
    parser.add_argument("--whisper-model", default="small", help="Whisper 模型大小（tiny / base / small / medium）")
    parser.add_argument("--intro-sec", type=float, default=None, help="（選填）手動指定前奏結束／第一句開唱秒數")
    parser.add_argument("--update-json", type=Path, default=None, help="（選填）同步更新指定的歌曲 JSON 時間軸")
    args = parser.parse_args()

    if not args.audio.exists():
        print(f"[ERROR] 找不到音檔：{args.audio}", file=sys.stderr)
        return 1
    if not args.lyrics.exists():
        print(f"[ERROR] 找不到歌詞檔：{args.lyrics}", file=sys.stderr)
        return 1

    lyrics = load_lyrics_lines(args.lyrics)
    entries: list[tuple[float, float, str]] | None = None
    used_engine = ""

    if args.engine in ("auto", "whisper"):
        segs = try_transcribe_whisper(args.audio, model_size=args.whisper_model)
        if segs is not None:
            entries = align_lyrics_to_whisper(segs, lyrics)
            used_engine = f"whisper ({args.whisper_model})"
        elif args.engine == "whisper":
            print(
                "[ERROR] 尚未安裝 faster-whisper 或 openai-whisper。\n"
                "若要使用 AI 語音精準對齊，請先安裝：uv pip install faster-whisper\n"
                "或改用免安裝套件模式：--engine ffmpeg",
                file=sys.stderr,
            )
            return 2

    if entries is None:
        print("[INFO] 使用本機 ffmpeg 有聲段落偵測產製時間軸（零額外套件模式）…")
        entries = align_with_ffmpeg(args.audio, lyrics, intro_sec=args.intro_sec)
        used_engine = "ffmpeg"

    out_path = args.output or args.audio.with_suffix(".lrc")
    lrc_text = build_lrc_content(entries, title=args.audio.stem)
    out_path.write_text(lrc_text, encoding="utf-8")
    print(f"[OK] 已產出 .lrc（引擎：{used_engine}，共 {len(entries)} 句）：{out_path}")

    if args.update_json:
        if not args.update_json.exists():
            print(f"[WARN] 找不到要更新的 JSON：{args.update_json}", file=sys.stderr)
        else:
            count = update_song_json(args.update_json, entries)
            print(f"[OK] 已同步更新 {count} 句時間軸至：{args.update_json}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

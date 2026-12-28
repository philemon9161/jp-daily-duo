r"""Google Colab GPU 一鍵強制對齊工具（stable-ts Forced Alignment）。

用途：
  在 Google Colab 免費 T4 GPU 上執行，將音檔與乾淨日文歌詞做逐字強制對齊，
  精準抓出每一句實際開唱（startSec）與唱完（endSec）秒數，並自動加上尾音緩衝，
  確保單句播放絕不被截斷。

  ※ 注意：此腳本僅擷取純數值時間戳與 .lrc，不保存任何 YouTube 音檔。

單曲用法（在 Colab 內）：
  python colab_align_lrc.py --audio /content/my_song.mp3 --lyrics /content/my_song.txt --out-lrc /content/my_song.lrc

批次對齊 3 首公有領域示範曲（搭配 --batch-builtin）：
  python colab_align_lrc.py --batch-builtin --out-dir /content/lrc_out
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path


BUILTIN_TARGETS = [
    {
        "id": "pd-akatombo",
        "title": "赤とんぼ",
        "youtubeVideoId": "1D-g_3oJ35s",
        "lines": [
            ("L01", "夕焼け小焼けの赤とんぼ", "ゆうやけこやけの あかとんぼ"),
            ("L02", "負われて見たのはいつの日か", "おわれてみたのは いつのひか"),
            ("L03", "山の畑の桑の実を", "やまのはたけの くわのみを"),
            ("L04", "小籠に摘んだはまぼろしか", "こかごにつんだは まぼろしか"),
            ("L05", "十五でねえやは嫁に行き", "じゅうごでねえやは よめにいき"),
            ("L06", "お里のたよりも絶えはてた", "おさとのたよりも たえはてた"),
            ("L07", "夕焼け小焼けの赤とんぼ", "ゆうやけこやけの あかとんぼ"),
            ("L08", "とまっているよ竿の先", "とまっているよ さおのさき"),
        ],
    },
    {
        "id": "pd-shabondama",
        "title": "シャボン玉",
        "youtubeVideoId": "Dtq9JwpxYTg",
        "lines": [
            ("S01", "シャボン玉飛んだ", "しゃぼんだま とんだ"),
            ("S02", "屋根まで飛んだ", "やねまで とんだ"),
            ("S03", "屋根まで飛んで", "やねまで とんで"),
            ("S04", "こわれて消えた", "こわれて きえた"),
            ("S05", "シャボン玉消えた", "しゃぼんだま きえた"),
            ("S06", "飛ばずに消えた", "とばずに きえた"),
            ("S07", "生まれてすぐに", "うまれて すぐに"),
            ("S08", "こわれて消えた", "こわれて きえた"),
            ("S09", "風、風、吹くな", "かぜ かぜ ふくな"),
            ("S10", "シャボン玉飛ばそ", "しゃぼんだま とばそ"),
        ],
    },
    {
        "id": "pd-aogeba",
        "title": "仰げば尊し",
        "youtubeVideoId": "TN6U4FrzrwA",
        "lines": [
            ("A01", "仰げば尊し我が師の恩", "あおげばとうとし わがしのおん"),
            ("A02", "教えの庭にもはや幾年", "おしえのにわにも はやいくとせ"),
            ("A03", "思えばいと疾しこの年月", "おもえば いととし このとしつき"),
            ("A04", "今こそ別れめいざさらば", "いまこそわかれめ いざさらば"),
            ("A05", "互いに睦みし日頃の恩", "たがいにむつみし ひごろのおん"),
            ("A06", "別るる後にもやよ忘るな", "わかるるのちにも やよわするな"),
            ("A07", "身を立て名を上げやよ励めよ", "みをたて なをあげ やよはげめよ"),
            ("A08", "今こそ別れめいざさらば", "いまこそわかれめ いざさらば"),
            ("A09", "朝夕馴れにし学びの窓", "あさゆうなれにし まなびのまど"),
            ("A10", "蛍の灯火積む白雪", "ほたるのともしび つむしらゆき"),
            ("A11", "忘るる間ぞなきゆく年月", "わするるまぞなき ゆくとしつき"),
            ("A12", "今こそ別れめいざさらば", "いまこそわかれめ いざさらば"),
        ],
    },
]


def format_lrc_time(sec: float) -> str:
    sec = max(0.0, float(sec))
    minutes = int(sec // 60)
    rem = sec - minutes * 60
    return f"[{minutes:02d}:{rem:05.2f}]"


def download_temp_audio(video_id: str, out_wav: Path) -> Path:
    """在 Colab 暫存區下載音訊供強制對齊使用（對齊後立即刪除）。"""
    url = f"https://www.youtube.com/watch?v={video_id}"
    tmp_raw = out_wav.with_suffix(".audio")
    attempts = [
        ["yt-dlp", "--js-runtimes", "node", "-f", "bestaudio/best", "--no-playlist", "-o", str(tmp_raw), url],
        ["yt-dlp", "--extractor-args", "youtube:player_client=android", "-f", "bestaudio/best", "--no-playlist", "-o", str(tmp_raw), url],
        ["yt-dlp", "--extractor-args", "youtube:player_client=tv_embedded", "-f", "bestaudio/best", "--no-playlist", "-o", str(tmp_raw), url],
    ]
    last_err = None
    for cmd in attempts:
        if tmp_raw.exists():
            tmp_raw.unlink()
        proc = subprocess.run(cmd, check=False)
        if proc.returncode == 0 and tmp_raw.exists() and tmp_raw.stat().st_size > 1000:
            last_err = None
            break
        last_err = proc.returncode
    if last_err is not None:
        raise RuntimeError(f"無法從 YouTube 擷取暫存音訊 ({video_id})，exit={last_err}")
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(tmp_raw), "-ac", "1", "-ar", "16000", str(out_wav)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    if tmp_raw.exists():
        tmp_raw.unlink()
    return out_wav


def align_lines_with_stable_ts(
    model,
    audio_path: Path,
    lines: list[tuple[str, str, str]],
    lead_in: float = 0.15,
    tail_pad: float = 0.40,
) -> list[dict]:
    """使用 stable-ts 強制對齊每一句歌詞並加上安全前後緩衝。"""
    # 使用假名稿對齊，避免古語漢字（如 疾し、年月）影響聲學對齊
    align_text = "\n".join(kana for _, _, kana in lines)
    result = model.align(str(audio_path), align_text, language="ja", original_split=True)

    segs = list(result.segments)
    if len(segs) != len(lines):
        # 若段落數不同，依詞組總數按字元比例回推每句起訖
        all_words = [w for s in segs for w in (s.words or [])]
        raw_timings = []
        if all_words:
            char_counts = [max(1, len(re.sub(r"\s+", "", kana))) for _, _, kana in lines]
            total_chars = sum(char_counts)
            w_total = len(all_words)
            acc = 0
            for c in char_counts:
                i0 = min(w_total - 1, int((acc / total_chars) * w_total))
                acc += c
                i1 = min(w_total - 1, max(i0, int((acc / total_chars) * w_total) - 1))
                raw_timings.append((float(all_words[i0].start), float(all_words[i1].end)))
        else:
            for i in range(len(lines)):
                s = segs[min(i, len(segs) - 1)]
                raw_timings.append((float(s.start), float(s.end)))
    else:
        raw_timings = [(float(s.start), float(s.end)) for s in segs]

    aligned: list[dict] = []
    for i, ((lid, display_text, _), (s_raw, e_raw)) in enumerate(zip(lines, raw_timings)):
        start_sec = max(0.0, s_raw - lead_in)
        end_sec = max(start_sec + 0.8, e_raw + tail_pad)
        if i + 1 < len(raw_timings):
            next_start = max(0.0, raw_timings[i + 1][0] - 0.08)
            if end_sec > next_start and next_start > start_sec + 0.6:
                end_sec = next_start
        aligned.append({
            "id": lid,
            "text": display_text,
            "startSec": round(start_sec, 1),
            "endSec": round(end_sec, 1),
        })
    return aligned


def write_lrc(aligned: list[dict], out_path: Path, title: str = "") -> None:
    rows = []
    if title:
        rows.append(f"[ti:{title}]")
    rows.append("[by:Colab stable-ts Forced Alignment]")
    for i, item in enumerate(aligned):
        rows.append(f"{format_lrc_time(item['startSec'])}{item['text']}")
        if i + 1 < len(aligned):
            gap = aligned[i + 1]["startSec"] - item["endSec"]
            if gap >= 1.5:
                rows.append(format_lrc_time(item["endSec"]))
        else:
            rows.append(format_lrc_time(item["endSec"]))
    out_path.write_text("\n".join(rows) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Colab GPU stable-ts 歌詞強制對齊工具")
    parser.add_argument("--batch-builtin", action="store_true", help="批次對齊 3 首公有領域示範曲")
    parser.add_argument("--out-dir", type=Path, default=Path("/content/lrc_out"), help="輸出資料夾")
    parser.add_argument("--model", default="medium", help="Whisper 模型（small / medium / large-v3）")
    parser.add_argument("--audio", type=Path, default=None, help="單曲音檔路徑")
    parser.add_argument("--lyrics", type=Path, default=None, help="單曲歌詞文字檔（一行一句）")
    parser.add_argument("--out-lrc", type=Path, default=None, help="單曲輸出 .lrc 路徑")
    args = parser.parse_args()

    import stable_whisper  # type: ignore

    print(f"[INFO] 載入 stable-ts Whisper 模型：{args.model} …")
    model = stable_whisper.load_model(args.model)

    if args.batch_builtin:
        args.out_dir.mkdir(parents=True, exist_ok=True)
        summary: dict[str, dict] = {}
        for song in BUILTIN_TARGETS:
            sid = song["id"]
            vid = song["youtubeVideoId"]
            print(f"\n=== 對齊《{song['title']}》(YouTube: {vid}) ===")
            tmp_wav = Path(f"/tmp/{sid}.wav")
            try:
                download_temp_audio(vid, tmp_wav)
                aligned = align_lines_with_stable_ts(model, tmp_wav, song["lines"])
                lrc_path = args.out_dir / f"{sid}.lrc"
                write_lrc(aligned, lrc_path, title=song["title"])
                summary[sid] = {
                    "youtubeVideoId": vid,
                    "lines": aligned,
                }
                for item in aligned:
                    print(f"  {item['id']} [{item['startSec']:5.1f}s - {item['endSec']:5.1f}s] {item['text']}")
            finally:
                if tmp_wav.exists():
                    tmp_wav.unlink()

        out_json = args.out_dir / "aligned_timings.json"
        out_json.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"\n[OK] 全部 3 首強制對齊完成！輸出：{out_json}")
        return 0

    if not args.audio or not args.lyrics:
        print("[ERROR] 請指定 --batch-builtin，或同時提供 --audio 與 --lyrics。", file=sys.stderr)
        return 1

    raw_lines = [ln.strip() for ln in args.lyrics.read_text(encoding="utf-8-sig").splitlines() if ln.strip()]
    line_tuples = [(f"L{i+1:02d}", ln, ln) for i, ln in enumerate(raw_lines)]
    aligned = align_lines_with_stable_ts(model, args.audio, line_tuples)
    out_lrc = args.out_lrc or args.audio.with_suffix(".lrc")
    write_lrc(aligned, out_lrc, title=args.audio.stem)
    print(f"[OK] 單曲強制對齊完成：{out_lrc}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

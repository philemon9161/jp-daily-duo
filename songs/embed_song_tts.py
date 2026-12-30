r"""Embed natural Japanese TTS audio (Nanami female + Keita male) directly into a personal song JSON.

Usage:
  uv run python songs/embed_song_tts.py path/to/song.json [--out path/to/output.json] [--bitrate 24k]
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import hashlib
import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import edge_tts

VOICES = {
    "nanami": "ja-JP-NanamiNeural",
    "keita": "ja-JP-KeitaNeural",
}

CACHE_DIR = Path(__file__).resolve().parent / ".tts_cache"


def _add_vocab_keys(target: dict[str, None], vocab_list: list[dict[str, Any]] | None) -> None:
    for v in vocab_list or []:
        key = (v.get("reading") or v.get("word") or "").strip()
        if key:
            target.setdefault(key, None)
        for ex in v.get("examples") or []:
            jp = (ex.get("jp") or "").strip()
            if jp:
                target.setdefault(jp, None)


def _add_grammar_keys(target: dict[str, None], grammar_list: list[dict[str, Any]] | None) -> None:
    for g in grammar_list or []:
        for ex in g.get("examples") or []:
            jp = (ex.get("jp") or "").strip()
            if jp:
                target.setdefault(jp, None)


def collect_song_spoken_keys_by_voice(
    song: dict[str, Any],
    mode: str = "mixed-day",
) -> dict[str, list[str]]:
    """Collect spoken keys per voice.

    - mode == 'mixed-day': odd days (1,3,5,7) -> nanami (female), even days (2,4,6) -> keita (male).
      Each unique phrase is embedded once (~50% smaller JSON).
    - mode == 'dual': every phrase is embedded in both nanami and keita.
    """
    if mode == "dual":
        all_keys: dict[str, None] = {}
        for line in song.get("lyrics") or []:
            tts_text = (line.get("ttsText") or "").strip()
            if tts_text:
                all_keys.setdefault(tts_text, None)
            else:
                ruby = line.get("ruby")
                if isinstance(ruby, list) and ruby:
                    joined = "".join(str(seg.get("r") or seg.get("t") or "") for seg in ruby).strip()
                    if joined:
                        all_keys.setdefault(joined, None)
                elif (line.get("text") or "").strip():
                    all_keys.setdefault(line["text"].strip(), None)
            bd = line.get("breakdown")
            if isinstance(bd, dict):
                for v in bd.get("vocab") or []:
                    key = (v.get("reading") or v.get("word") or "").strip()
                    if key:
                        all_keys.setdefault(key, None)
        for day in song.get("days") or []:
            _add_vocab_keys(all_keys, day.get("vocab"))
            _add_grammar_keys(all_keys, day.get("grammar"))
            for tier_list in (day.get("vocabByLevel") or {}).values():
                _add_vocab_keys(all_keys, tier_list)
            for tier_list in (day.get("grammarByLevel") or {}).values():
                _add_grammar_keys(all_keys, tier_list)
        keys = list(all_keys.keys())
        return {"nanami": keys, "keita": keys}

    # mixed-day mode: assign each key to nanami (odd day) or keita (even day), deduplicated globally
    by_voice: dict[str, dict[str, None]] = {"nanami": {}, "keita": {}}
    assigned: dict[str, str] = {}

    def assign(voice_key: str, keys_dict: dict[str, None]) -> None:
        for k in keys_dict:
            if k not in assigned:
                assigned[k] = voice_key
                by_voice[voice_key].setdefault(k, None)

    for line in song.get("lyrics") or []:
        day_num = int(line.get("day") or 1)
        vkey = "nanami" if (day_num % 2 == 1) else "keita"
        bucket: dict[str, None] = {}
        tts_text = (line.get("ttsText") or "").strip()
        if tts_text:
            bucket.setdefault(tts_text, None)
        else:
            ruby = line.get("ruby")
            if isinstance(ruby, list) and ruby:
                joined = "".join(str(seg.get("r") or seg.get("t") or "") for seg in ruby).strip()
                if joined:
                    bucket.setdefault(joined, None)
            elif (line.get("text") or "").strip():
                bucket.setdefault(line["text"].strip(), None)
        bd = line.get("breakdown")
        if isinstance(bd, dict):
            for v in bd.get("vocab") or []:
                key = (v.get("reading") or v.get("word") or "").strip()
                if key:
                    bucket.setdefault(key, None)
        assign(vkey, bucket)

    for day in song.get("days") or []:
        day_num = int(day.get("day") or 1)
        vkey = "nanami" if (day_num % 2 == 1) else "keita"
        bucket = {}
        _add_vocab_keys(bucket, day.get("vocab"))
        _add_grammar_keys(bucket, day.get("grammar"))
        for tier_list in (day.get("vocabByLevel") or {}).values():
            _add_vocab_keys(bucket, tier_list)
        for tier_list in (day.get("grammarByLevel") or {}).values():
            _add_grammar_keys(bucket, tier_list)
        assign(vkey, bucket)

    return {vk: list(d.keys()) for vk, d in by_voice.items()}


def collect_song_spoken_keys(song: dict[str, Any]) -> list[str]:
    """Backward-compatible helper returning all unique spoken keys."""
    return collect_song_spoken_keys_by_voice(song, mode="dual")["nanami"]


def compress_mp3_bytes(raw_bytes: bytes, bitrate: str) -> bytes:
    """Optional ffmpeg compression to keep embedded JSON compact (~24kbps mono)."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg or not bitrate:
        return raw_bytes
    with tempfile.TemporaryDirectory() as td:
        src = Path(td) / "in.mp3"
        dst = Path(td) / "out.mp3"
        src.write_bytes(raw_bytes)
        proc = subprocess.run(
            [ffmpeg, "-y", "-i", str(src), "-ac", "1", "-ar", "22050", "-b:a", bitrate, str(dst)],
            capture_output=True,
        )
        if proc.returncode == 0 and dst.exists() and dst.stat().st_size > 150:
            return dst.read_bytes()
    return raw_bytes


async def synth_key(
    sem: asyncio.Semaphore,
    key: str,
    voice_key: str,
    voice_name: str,
    bitrate: str,
) -> tuple[str, str | None]:
    digest = hashlib.md5(f"{voice_key}:{bitrate}:{key}".encode("utf-8")).hexdigest()[:12]
    cache_path = CACHE_DIR / voice_key / f"{digest}.mp3"
    cache_path.parent.mkdir(parents=True, exist_ok=True)

    if cache_path.exists() and cache_path.stat().st_size > 150:
        b64 = base64.b64encode(cache_path.read_bytes()).decode("ascii")
        return key, f"data:audio/mpeg;base64,{b64}"

    async with sem:
        for attempt in range(3):
            try:
                tmp_path = cache_path.with_suffix(".tmp.mp3")
                comm = edge_tts.Communicate(key, voice=voice_name, rate="-5%")
                await comm.save(str(tmp_path))
                if tmp_path.exists() and tmp_path.stat().st_size > 150:
                    data = compress_mp3_bytes(tmp_path.read_bytes(), bitrate)
                    tmp_path.unlink(missing_ok=True)
                    cache_path.write_bytes(data)
                    b64 = base64.b64encode(data).decode("ascii")
                    return key, f"data:audio/mpeg;base64,{b64}"
            except Exception as exc:
                if attempt == 2:
                    print(f"[WARN] Failed ({voice_name}) '{key}': {exc}")
                await asyncio.sleep(0.8 * (attempt + 1))
    return key, None


async def embed_tts_into_song(
    json_path: Path,
    out_path: Path,
    bitrate: str,
    mode: str = "mixed-day",
) -> None:
    song = json.loads(json_path.read_text(encoding="utf-8"))
    keys_by_voice = collect_song_spoken_keys_by_voice(song, mode=mode)
    total_clips = sum(len(v) for v in keys_by_voice.values())
    print(f"[{json_path.name}] Mode={mode} | nanami={len(keys_by_voice['nanami'])}, keita={len(keys_by_voice['keita'])} (total {total_clips} clips)...")

    sem = asyncio.Semaphore(6)
    tts_audio: dict[str, dict[str, str]] = {}

    for voice_key, voice_name in VOICES.items():
        vkeys = keys_by_voice.get(voice_key, [])
        tasks = [synth_key(sem, k, voice_key, voice_name, bitrate) for k in vkeys]
        results = await asyncio.gather(*tasks)
        voice_map = {k: uri for k, uri in results if uri}
        tts_audio[voice_key] = voice_map
        print(f"  [{voice_key}] Embedded {len(voice_map)}/{len(vkeys)} clips.")

    song["ttsAudio"] = tts_audio
    song["ttsVoiceMode"] = "mixed_day" if mode == "mixed-day" else "dual"
    out_path.write_text(json.dumps(song, ensure_ascii=False, indent=2), encoding="utf-8")
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"  -> Wrote {out_path} ({size_mb:.2f} MB)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Embed Nanami & Keita edge-tts audio into a song JSON.")
    parser.add_argument("song_json", type=Path, help="Input song JSON path")
    parser.add_argument("--out", type=Path, default=None, help="Output JSON path (default: overwrite input)")
    parser.add_argument("--bitrate", default="24k", help="FFmpeg mono MP3 bitrate (default: 24k)")
    parser.add_argument(
        "--mode",
        choices=("mixed-day", "dual"),
        default="mixed-day",
        help="mixed-day (default): odd days female Nanami, even days male Keita (~50% smaller); dual: both voices for all clips",
    )
    args = parser.parse_args()

    out_path = args.out or args.song_json
    asyncio.run(embed_tts_into_song(args.song_json, out_path, args.bitrate, mode=args.mode))


if __name__ == "__main__":
    main()

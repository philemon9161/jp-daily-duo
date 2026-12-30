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


def collect_song_spoken_keys(song: dict[str, Any]) -> list[str]:
    """Collect all spoken keys used by songs_app.js for a single song JSON."""
    seen: dict[str, None] = {}

    for line in song.get("lyrics") or []:
        tts_text = (line.get("ttsText") or "").strip()
        if tts_text:
            seen.setdefault(tts_text, None)
        else:
            ruby = line.get("ruby")
            if isinstance(ruby, list) and ruby:
                joined = "".join(str(seg.get("r") or seg.get("t") or "") for seg in ruby).strip()
                if joined:
                    seen.setdefault(joined, None)
            elif (line.get("text") or "").strip():
                seen.setdefault(line["text"].strip(), None)

        bd = line.get("breakdown")
        if isinstance(bd, dict):
            for v in bd.get("vocab") or []:
                key = (v.get("reading") or v.get("word") or "").strip()
                if key:
                    seen.setdefault(key, None)

    for day in song.get("days") or []:
        for v in day.get("vocab") or []:
            key = (v.get("reading") or v.get("word") or "").strip()
            if key:
                seen.setdefault(key, None)
            for ex in v.get("examples") or []:
                jp = (ex.get("jp") or "").strip()
                if jp:
                    seen.setdefault(jp, None)
        for g in day.get("grammar") or []:
            for ex in g.get("examples") or []:
                jp = (ex.get("jp") or "").strip()
                if jp:
                    seen.setdefault(jp, None)

    return list(seen.keys())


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


async def embed_tts_into_song(json_path: Path, out_path: Path, bitrate: str) -> None:
    song = json.loads(json_path.read_text(encoding="utf-8"))
    keys = collect_song_spoken_keys(song)
    print(f"[{json_path.name}] Collected {len(keys)} unique spoken phrases...")

    sem = asyncio.Semaphore(6)
    tts_audio: dict[str, dict[str, str]] = {}

    for voice_key, voice_name in VOICES.items():
        tasks = [synth_key(sem, k, voice_key, voice_name, bitrate) for k in keys]
        results = await asyncio.gather(*tasks)
        voice_map = {k: uri for k, uri in results if uri}
        tts_audio[voice_key] = voice_map
        print(f"  [{voice_key}] Embedded {len(voice_map)}/{len(keys)} clips.")

    song["ttsAudio"] = tts_audio
    out_path.write_text(json.dumps(song, ensure_ascii=False, indent=2), encoding="utf-8")
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"  -> Wrote {out_path} ({size_mb:.2f} MB)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Embed Nanami & Keita edge-tts audio into a song JSON.")
    parser.add_argument("song_json", type=Path, help="Input song JSON path")
    parser.add_argument("--out", type=Path, default=None, help="Output JSON path (default: overwrite input)")
    parser.add_argument("--bitrate", default="24k", help="FFmpeg mono MP3 bitrate (default: 24k)")
    args = parser.parse_args()

    out_path = args.out or args.song_json
    asyncio.run(embed_tts_into_song(args.song_json, out_path, args.bitrate))


if __name__ == "__main__":
    main()

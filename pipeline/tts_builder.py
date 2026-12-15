"""Batch Japanese MP3 synthesizer using edge-tts with hash caching and graceful fallback.

Synthesizes lightweight mono MP3 files (ja-JP-NanamiNeural / ja-JP-KeitaNeural) under
`data/audio/YYYY-MM-DD/*.mp3`. Any network/rate-limit failure logs a warning and leaves
`audioPath = None` so the frontend seamlessly falls back to Web Speech API.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Coroutine, Sequence

_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from pipeline.config import (
    AUDIO_DIR,
    DEFAULT_TTS_VOICE,
    RAW_LESSONS_DIR,
    TTS_RATE,
    TTS_TIMEOUT_SECONDS,
    TTS_VOICES,
)
from pipeline.schemas import DailyLesson

SynthFunc = Callable[[str, str, Path], Coroutine[Any, Any, None]]


@dataclass(frozen=True)
class AudioTask:
    audio_id: str
    text: str
    voice_key: str  # "female" | "male"
    voice_name: str
    target_path: Path
    rel_path: str
    content_hash: str


def compute_audio_hash(voice_name: str, text: str, rate: str = TTS_RATE) -> str:
    payload = f"{voice_name}|{rate}|{text.strip()}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()[:16]


def collect_audio_tasks(
    lesson: DailyLesson,
    audio_root: Path = AUDIO_DIR,
) -> list[AudioTask]:
    """Collect every speakable item in a DailyLesson with deterministic IDs & relative paths."""
    date_dir = audio_root / lesson.date
    tasks: list[AudioTask] = []

    def _add(audio_id: str, text: str, voice_key: str = DEFAULT_TTS_VOICE) -> None:
        cleaned = text.strip()
        if not cleaned:
            return
        v_key = voice_key if voice_key in TTS_VOICES else DEFAULT_TTS_VOICE
        v_name = TTS_VOICES[v_key]
        filename = f"{audio_id}.mp3"
        tasks.append(
            AudioTask(
                audio_id=audio_id,
                text=cleaned,
                voice_key=v_key,
                voice_name=v_name,
                target_path=date_dir / filename,
                rel_path=f"data/audio/{lesson.date}/{filename}",
                content_hash=compute_audio_hash(v_name, cleaned),
            )
        )

    for v in lesson.vocab:
        _add(f"vocab_{v.id}", v.word, "female")
        _add(f"vocab_{v.id}_ex", v.example.ja, "female")

    for g in lesson.grammar:
        for idx, ex in enumerate(g.examples, start=1):
            _add(f"grammar_{g.id}_ex{idx}", ex.ja, "female" if idx % 2 == 1 else "male")

    for line in lesson.dialogue:
        _add(f"dlg_{line.id}", line.ja, line.voice)

    for ex in lesson.exercises:
        if ex.type == "listening_choice":
            _add(f"ex_{ex.id}", ex.audioJa, ex.audioVoice)
        elif ex.type == "cloze_choice":
            _add(f"ex_{ex.id}", ex.audioJa, "female")
        elif ex.type == "word_bank":
            _add(f"ex_{ex.id}", ex.targetJa, "female")
        elif ex.type == "dialogue_reply":
            _add(f"ex_{ex.id}", ex.audioJa, "male")

    return tasks


async def _default_edge_tts_synth(text: str, voice_name: str, out_path: Path) -> None:
    import edge_tts

    out_path.parent.mkdir(parents=True, exist_ok=True)
    communicate = edge_tts.Communicate(text=text, voice=voice_name, rate=TTS_RATE)
    await asyncio.wait_for(communicate.save(str(out_path)), timeout=TTS_TIMEOUT_SECONDS)


async def build_lesson_audio_async(
    lesson_dict: dict[str, Any],
    *,
    audio_root: Path = AUDIO_DIR,
    synth_func: SynthFunc | None = None,
    dry_run: bool = False,
    concurrency: int = 3,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Synthesize all MP3s for a lesson dict and populate `audioPath` fields in place (on a copy)."""
    lesson = DailyLesson.model_validate(lesson_dict)
    tasks = collect_audio_tasks(lesson, audio_root=audio_root)
    date_dir = audio_root / lesson.date
    manifest_path = date_dir / ".tts_cache.json"

    cache: dict[str, str] = {}
    if manifest_path.exists():
        try:
            cache = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    fn = synth_func or _default_edge_tts_synth
    sem = asyncio.Semaphore(max(1, concurrency))
    generated = 0
    cached = 0
    failed: list[dict[str, str]] = []
    available_map: dict[str, str] = {}

    async def _run_one(task: AudioTask) -> None:
        nonlocal generated, cached
        if (
            cache.get(task.audio_id) == task.content_hash
            and task.target_path.exists()
            and task.target_path.stat().st_size > 128
        ):
            cached += 1
            available_map[task.audio_id] = task.rel_path
            return

        if dry_run:
            available_map[task.audio_id] = task.rel_path
            return

        async with sem:
            try:
                await fn(task.text, task.voice_name, task.target_path)
                if task.target_path.exists() and task.target_path.stat().st_size > 128:
                    cache[task.audio_id] = task.content_hash
                    generated += 1
                    available_map[task.audio_id] = task.rel_path
                else:
                    failed.append({"audioId": task.audio_id, "error": "empty audio output"})
            except Exception as exc:
                failed.append({"audioId": task.audio_id, "error": str(exc)})

    await asyncio.gather(*(_run_one(t) for t in tasks))

    if not dry_run and (generated > 0 or cached > 0):
        date_dir.mkdir(parents=True, exist_ok=True)
        manifest_path.write_text(
            json.dumps(cache, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )

    # Inject resolved audioPath values back into a deep-copied dict
    updated = json.loads(json.dumps(lesson_dict, ensure_ascii=False))
    for v in updated.get("vocab", []):
        vid = v["id"]
        v["audioPath"] = available_map.get(f"vocab_{vid}")
        if isinstance(v.get("example"), dict):
            v["example"]["audioPath"] = available_map.get(f"vocab_{vid}_ex")

    for g in updated.get("grammar", []):
        gid = g["id"]
        for idx, ex in enumerate(g.get("examples", []), start=1):
            ex["audioPath"] = available_map.get(f"grammar_{gid}_ex{idx}")

    for line in updated.get("dialogue", []):
        line["audioPath"] = available_map.get(f"dlg_{line['id']}")

    for ex in updated.get("exercises", []):
        eid = ex["id"]
        if ex.get("type") in ("listening_choice", "cloze_choice", "word_bank", "dialogue_reply"):
            ex["audioPath"] = available_map.get(f"ex_{eid}")

    stats = {
        "date": lesson.date,
        "totalTasks": len(tasks),
        "generated": generated,
        "cached": cached,
        "failedCount": len(failed),
        "failed": failed,
    }
    return updated, stats


def build_lesson_audio(
    lesson_dict: dict[str, Any],
    *,
    audio_root: Path = AUDIO_DIR,
    synth_func: SynthFunc | None = None,
    dry_run: bool = False,
) -> tuple[dict[str, Any], dict[str, Any]]:
    return asyncio.run(
        build_lesson_audio_async(
            lesson_dict,
            audio_root=audio_root,
            synth_func=synth_func,
            dry_run=dry_run,
        )
    )


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate edge-tts MP3 audio for a DailyLesson.")
    parser.add_argument("--date", required=True, help="Lesson date YYYY-MM-DD (reads data/lessons/raw/<date>.json)")
    parser.add_argument("--raw-dir", default=str(RAW_LESSONS_DIR), help="Directory containing raw lesson JSONs")
    parser.add_argument("--audio-dir", default=str(AUDIO_DIR), help="Directory to write audio MP3s")
    parser.add_argument("--dry-run", action="store_true", help="Plan tasks without calling edge-tts")
    args = parser.parse_args(argv)

    raw_path = Path(args.raw_dir) / f"{args.date}.json"
    if not raw_path.exists():
        print(f"[tts_builder] ERROR: raw lesson not found: {raw_path}", file=sys.stderr)
        return 1

    lesson_dict = json.loads(raw_path.read_text(encoding="utf-8"))
    updated, stats = build_lesson_audio(
        lesson_dict,
        audio_root=Path(args.audio_dir),
        dry_run=args.dry_run,
    )
    if not args.dry_run:
        raw_path.write_text(json.dumps(updated, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(
        f"[tts_builder] date={stats['date']} total={stats['totalTasks']} "
        f"generated={stats['generated']} cached={stats['cached']} failed={stats['failedCount']}"
    )
    if stats["failed"]:
        for item in stats["failed"][:5]:
            print(f"  WARN: {item['audioId']} -> {item['error']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

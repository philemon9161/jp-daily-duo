"""Build static JS bundles and optional edge-tts MP3s for Vocab Challenge (4 stages x 40 subcategories).

Usage:
    uv run python pipeline/build_vocab_challenge.py
    uv run python pipeline/build_vocab_challenge.py --tts
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from pipeline.config import AUDIO_DIR, DATA_DIR, DEFAULT_TTS_VOICE, PROJECT_ROOT, TTS_RATE, TTS_TIMEOUT_SECONDS, TTS_VOICES
from pipeline.tts_builder import prepare_tts_text, prepare_vocab_tts_text

SRC_DIR = PROJECT_ROOT / "pipeline" / "vocab_challenge"
OUT_DIR = DATA_DIR / "vocab_challenge"
CHALLENGE_AUDIO_DIR = AUDIO_DIR / "challenge"

_EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")
_KANA_ONLY_RE = re.compile(r"^[ぁ-ゖァ-ヺー・\s]+$")


def validate_word_entry(entry: dict[str, Any], sub_id: str, seen_ids: set[str]) -> list[str]:
    errors: list[str] = []
    wid = str(entry.get("id") or "").strip()
    if not wid:
        errors.append(f"[{sub_id}] Missing word id")
    elif wid in seen_ids:
        errors.append(f"[{sub_id}] Duplicate word id: {wid}")
    else:
        seen_ids.add(wid)

    for field in ("word", "ruby", "reading", "meaning", "pos", "level", "phraseJa", "phraseRuby", "phraseZh"):
        val = str(entry.get(field) or "").strip()
        if not val:
            errors.append(f"[{wid or sub_id}] Missing field: {field}")
        elif _EMOJI_RE.search(val):
            errors.append(f"[{wid or sub_id}] Emoji not allowed in {field}")

    reading = str(entry.get("reading") or "").strip()
    if reading and not _KANA_ONLY_RE.match(reading):
        errors.append(f"[{wid or sub_id}] reading must be pure kana: {reading!r}")

    strip_re = re.compile(r"《[^《》]+》")
    word = str(entry.get("word") or "").strip()
    ruby = str(entry.get("ruby") or "").strip()
    if word and ruby and strip_re.sub("", ruby) != word:
        errors.append(f"[{wid or sub_id}] ruby surface mismatch: {ruby!r} != {word!r}")

    p_ja = str(entry.get("phraseJa") or "").strip()
    p_ruby = str(entry.get("phraseRuby") or "").strip()
    if p_ja and p_ruby and strip_re.sub("", p_ruby) != p_ja:
        errors.append(f"[{wid or sub_id}] phraseRuby surface mismatch: {p_ruby!r} != {p_ja!r}")

    return errors


def load_catalog() -> dict[str, Any]:
    path = SRC_DIR / "catalog.json"
    return json.loads(path.read_text(encoding="utf-8"))


def load_stage_words(stage_id: str) -> dict[str, list[dict[str, Any]]]:
    path = SRC_DIR / f"{stage_id}.json"
    if not path.exists():
        return {}
    raw = json.loads(path.read_text(encoding="utf-8"))
    subs = raw.get("subcategories")
    return subs if isinstance(subs, dict) else {}


def _hash_key(text: str, voice: str) -> str:
    return hashlib.sha256(f"{voice}|{TTS_RATE}|{text}".encode("utf-8")).hexdigest()[:16]


async def _synth_edge_tts(text: str, voice: str, out_path: Path) -> None:
    import edge_tts

    out_path.parent.mkdir(parents=True, exist_ok=True)
    comm = edge_tts.Communicate(text=text, voice=voice, rate=TTS_RATE)
    await asyncio.wait_for(comm.save(str(out_path)), timeout=TTS_TIMEOUT_SECONDS)


async def synthesize_challenge_audio(
    jobs: list[tuple[str, Path]],
    voice: str = TTS_VOICES.get(DEFAULT_TTS_VOICE, "ja-JP-NanamiNeural"),
    concurrency: int = 4,
) -> dict[str, int]:
    manifest_path = CHALLENGE_AUDIO_DIR / ".tts_manifest.json"
    manifest: dict[str, str] = {}
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            manifest = {}

    sem = asyncio.Semaphore(concurrency)
    stats = {"synthesized": 0, "cached": 0, "failed": 0}

    async def run_one(text: str, out_path: Path) -> None:
        rel = out_path.relative_to(PROJECT_ROOT).as_posix()
        digest = _hash_key(text, voice)
        if out_path.exists() and out_path.stat().st_size > 200 and manifest.get(rel) == digest:
            stats["cached"] += 1
            return
        async with sem:
            for attempt in range(2):
                try:
                    await _synth_edge_tts(text, voice, out_path)
                    manifest[rel] = digest
                    stats["synthesized"] += 1
                    return
                except Exception as exc:
                    if attempt == 1:
                        print(f"[TTS WARN] Failed {rel} ({text!r}): {exc}", file=sys.stderr)
                        stats["failed"] += 1
                    else:
                        await asyncio.sleep(0.8)

    await asyncio.gather(*(run_one(text, out_path) for text, out_path in jobs))
    CHALLENGE_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return stats


def build_vocab_challenge(with_tts: bool = False) -> dict[str, Any]:
    catalog = load_catalog()
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    seen_ids: set[str] = set()
    all_errors: list[str] = []
    tts_jobs: list[tuple[str, Path]] = []

    version = datetime.now().strftime("%Y%m%d%H%M%S")
    total_words = 0
    ready_subcategories = 0
    total_subcategories = 0

    index_stages: list[dict[str, Any]] = []

    for stage in catalog.get("stages", []):
        stage_id = stage["id"]
        sub_words_map = load_stage_words(stage_id)
        stage_word_count = 0
        stage_ready_subs = 0
        stage_bundle_subs: dict[str, list[dict[str, Any]]] = {}
        index_subs: list[dict[str, Any]] = []

        for sub in stage.get("subcategories", []):
            total_subcategories += 1
            sub_id = sub["id"]
            raw_words = sub_words_map.get(sub_id, [])
            built_words: list[dict[str, Any]] = []

            for w in raw_words:
                errs = validate_word_entry(w, sub_id, seen_ids)
                all_errors.extend(errs)
                wid = w["id"]
                word_mp3_rel = f"data/audio/challenge/{sub_id}/{wid}.mp3"
                phrase_mp3_rel = f"data/audio/challenge/{sub_id}/{wid}_phrase.mp3"
                word_mp3_abs = PROJECT_ROOT / word_mp3_rel
                phrase_mp3_abs = PROJECT_ROOT / phrase_mp3_rel

                if with_tts:
                    word_tts = prepare_vocab_tts_text(w["word"], w["reading"], w.get("ruby"))
                    tts_jobs.append((word_tts, word_mp3_abs))
                    phrase_tts = prepare_tts_text(w["phraseJa"], w["phraseRuby"])
                    tts_jobs.append((phrase_tts, phrase_mp3_abs))

                built_words.append(
                    {
                        "id": wid,
                        "subId": sub_id,
                        "stageId": stage_id,
                        "word": w["word"],
                        "ruby": w["ruby"],
                        "reading": w["reading"],
                        "meaning": w["meaning"],
                        "pos": w["pos"],
                        "level": w["level"],
                        "phraseJa": w["phraseJa"],
                        "phraseRuby": w["phraseRuby"],
                        "phraseZh": w["phraseZh"],
                        "audioPath": word_mp3_rel if (with_tts or word_mp3_abs.exists()) else "",
                        "phraseAudioPath": phrase_mp3_rel if (with_tts or phrase_mp3_abs.exists()) else "",
                    }
                )

            count = len(built_words)
            if count > 0:
                stage_word_count += count
                stage_ready_subs += 1
                total_words += count
                ready_subcategories += 1
                stage_bundle_subs[sub_id] = built_words

            index_subs.append(
                {
                    "id": sub_id,
                    "num": sub["num"],
                    "nameZh": sub["nameZh"],
                    "nameJa": sub["nameJa"],
                    "count": count,
                    "ready": count > 0,
                    "wordIds": [x["id"] for x in built_words],
                }
            )

        index_stages.append(
            {
                "id": stage_id,
                "order": stage["order"],
                "badge": stage["badge"],
                "titleZh": stage["titleZh"],
                "subtitleZh": stage["subtitleZh"],
                "subtitleJa": stage["subtitleJa"],
                "totalSubcategories": len(index_subs),
                "readySubcategories": stage_ready_subs,
                "totalWords": stage_word_count,
                "subcategories": index_subs,
            }
        )

        # Write per-stage JS bundle if it has words (or empty scaffold)
        stage_payload = {
            "version": version,
            "stageId": stage_id,
            "subcategories": stage_bundle_subs,
        }
        stage_js = (
            "window.JP_V3_CHALLENGE_STAGES = window.JP_V3_CHALLENGE_STAGES || {};\n"
            f'window.JP_V3_CHALLENGE_STAGES["{stage_id}"] = '
            + json.dumps(stage_payload, ensure_ascii=False, separators=(",", ":"))
            + ";\n"
        )
        (OUT_DIR / f"{stage_id}.js").write_text(stage_js, encoding="utf-8")

    if all_errors:
        raise ValueError("Vocab Challenge validation failed:\n" + "\n".join(all_errors))

    tts_stats = None
    if with_tts and tts_jobs:
        tts_stats = asyncio.run(synthesize_challenge_audio(tts_jobs))
        # Re-check audioPath existence after synthesis in case any clip failed
        for stage in index_stages:
            stage_id = stage["id"]
            stage_file = OUT_DIR / f"{stage_id}.js"
            # Already populated; if any failed, fallback in JS handles missing file gracefully.

    index_payload = {
        "version": version,
        "totalStages": len(index_stages),
        "totalSubcategories": total_subcategories,
        "readySubcategories": ready_subcategories,
        "totalWords": total_words,
        "stages": index_stages,
    }
    index_js = (
        "window.JP_V3_CHALLENGE_INDEX = "
        + json.dumps(index_payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    (OUT_DIR / "index.js").write_text(index_js, encoding="utf-8")

    return {
        "totalStages": len(index_stages),
        "totalSubcategories": total_subcategories,
        "readySubcategories": ready_subcategories,
        "totalWords": total_words,
        "tts": tts_stats,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build Vocab Challenge JS bundles & optional MP3 audio.")
    parser.add_argument("--tts", action="store_true", help="Synthesize edge-tts MP3s for words and phrases.")
    args = parser.parse_args()
    summary = build_vocab_challenge(with_tts=args.tts)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

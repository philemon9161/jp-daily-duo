"""Batch Japanese MP3 synthesizer using edge-tts with hash caching and graceful fallback (v3).

Synthesizes mono MP3 files (ja-JP-NanamiNeural / ja-JP-KeitaNeural) under `data/audio/YYYY-MM-DD/*.mp3` for:
- Vocab words (10-15)
- Grammar demo sentences (5-8)
- Shared example pool sentences (10-15)
- Reading passage sentences (4-6)
- Dialogue lines (4-6)
- Listening task clips (listening_cloze & audio_word_bank)
- Writing model sentences (2-3)
- Comprehensive exercise clips (cloze_choice, word_bank, dialogue_reply)
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import re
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
from pipeline.schemas import DailyLesson, clean_grammar_pattern_for_tts
from pipeline.validator import POLYPHONIC_WATCHLIST, katakana_to_hiragana, normalize_kana_for_compare

SynthFunc = Callable[[str, str, Path], Coroutine[Any, Any, None]]

_RUBY_UNIT_RE = re.compile(
    r"([0-9０-９]*[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆〇ヶ]+)《([^《》]+)》"
)
_RUBY_CLUSTER_RE = re.compile(
    r"(?:[0-9０-９]*[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆〇ヶ]+《[^《》]+》)+"
)

# Polyphonic / TTS-prone single kanji stems whose reading frequently diverges in neural TTS
# even with surrounding context. Common verbs/nouns with okurigana or strong context
# (e.g., 着いて, 入れながら, その場で, 行って, 入り口, お気に入り) are intentionally kept
# as kanji so edge-tts preserves natural Tokyo pitch accent and does not misread them
# as particles (e.g., 家に着いて -> 家について).
_TTS_POLYPHONIC_SINGLE: frozenset[str] = frozenset(
    {
        "描", "壁", "空", "辛", "方", "角", "柄", "額",
    }
)

# Multi-kanji compounds prone to alternate readings in neural TTS
_TTS_POLYPHONIC_COMPOUNDS: frozenset[str] = frozenset(
    set(POLYPHONIC_WATCHLIST.keys())
    | {
        "昨日", "二日", "三日", "四日", "五日", "六日", "七日", "八日", "九日", "十日", "二十日",
        "街角", "今年", "来年", "去年", "今朝", "今夜", "今度", "今回", "工夫", "利益",
        "紅葉", "大勢", "白髪", "笑顔", "最中", "年中", "一時", "一言", "一生",
    }
)

# Unambiguous compound overrides for plain-text fields that have no `ruby` annotation
# (e.g. subtitleJa, cloze_choice.audioJa, dialogue_reply turns).
_PLAIN_TTS_COMPOUND_OVERRIDES: tuple[tuple[str, str], ...] = (
    ("休館日", "きゅうかんび"),
    ("開館日", "かいかんび"),
    ("一週間", "いっしゅうかん"),
    ("一杯", "いっぱい"),
    ("一皿", "ひとさら"),
    ("九時", "くじ"),
)

_SUDACHI_TTS_CACHE: tuple[Any, Any, bool] = (None, None, False)

# Common English acronyms that Japanese edge-tts neural voices frequently swallow or misread
# (e.g., "AI" pronounced as "I"). Matched with ASCII alphanumeric boundaries so Japanese
# compounds like "AI機能" or "SNSで" are protected without touching regular English words.
_TTS_ACRONYM_KANA_MAP: dict[str, str] = {
    "AI": "エーアイ",
    "SNS": "エスエヌエス",
    "IT": "アイティー",
    "QR": "キューアール",
    "IC": "アイシー",
    "PC": "ピーシー",
    "TV": "ティービー",
    "NG": "エヌジー",
    "Wi-Fi": "ワイファイ",
}
_TTS_ACRONYM_RE = re.compile(
    r"(?<![A-Za-z0-9])("
    + "|".join(re.escape(k) for k in sorted(_TTS_ACRONYM_KANA_MAP.keys(), key=len, reverse=True))
    + r")(?![A-Za-z0-9])"
)
_KANJI_CHAR_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆〇ヶ]")

# Manual per-vocab override map for rare edge-tts pitch/reading quirks
_VOCAB_TTS_OVERRIDES: dict[str, str] = {}


def normalize_acronyms_for_tts(text: str) -> str:
    """Replace standalone English acronyms (AI, SNS, QR, etc.) with natural katakana for Japanese TTS."""
    if not text:
        return text
    return _TTS_ACRONYM_RE.sub(lambda m: _TTS_ACRONYM_KANA_MAP[m.group(1)], text)


def _get_tts_sudachi() -> tuple[Any, Any]:
    global _SUDACHI_TTS_CACHE
    tok, mode, initialized = _SUDACHI_TTS_CACHE
    if initialized:
        return tok, mode
    try:
        import sudachipy

        tok = sudachipy.Dictionary().tokenizer()
        mode = sudachipy.SplitMode.C
    except Exception:
        tok = None
        mode = None
    _SUDACHI_TTS_CACHE = (tok, mode, True)
    return tok, mode


def _sudachi_span_readings(text: str) -> list[tuple[int, int, str, str]]:
    """Return list of (start, end, surface, hiragana_reading) spans from SudachiPy."""
    tok, mode = _get_tts_sudachi()
    if tok is None or not text:
        return []
    spans: list[tuple[int, int, str, str]] = []
    pos = 0
    try:
        for m in tok.tokenize(text, mode):
            surf = m.surface()
            if not surf:
                continue
            start = pos
            end = pos + len(surf)
            pos = end
            rd = m.reading_form() or surf
            hira = katakana_to_hiragana(rd)
            spans.append((start, end, surf, hira))
    except Exception:
        return []
    return spans


def _sudachi_reading_for_span(
    spans: list[tuple[int, int, str, str]],
    start: int,
    end: int,
) -> str | None:
    """Resolve SudachiPy's normalized hiragana reading for character range [start, end).

    Handles both multi-morpheme compounds (e.g., 休館日 = 休館 + 日, 一杯 = 一 + 杯)
    and single morphemes with trailing okurigana (e.g., 着いて -> 着い, 飲酒離れ -> 離れ).
    """
    overlapping = [sp for sp in spans if sp[1] > start and sp[0] < end]
    if not overlapping:
        return None

    first_start = overlapping[0][0]
    last_end = overlapping[-1][1]
    joined_surf = "".join(sp[2] for sp in overlapping)
    joined_hira = "".join(sp[3] for sp in overlapping)

    # Trim leading pure-kana prefix if a morpheme started before `start`
    lead_len = start - first_start
    if lead_len > 0:
        lead_surf = joined_surf[:lead_len]
        if _KANJI_CHAR_RE.search(lead_surf):
            return None
        lead_hira = katakana_to_hiragana(lead_surf)
        if joined_hira.startswith(lead_hira):
            joined_hira = joined_hira[len(lead_hira):]
        else:
            return None

    # Trim trailing pure-kana okurigana if a morpheme extended past `end`
    trail_len = last_end - end
    if trail_len > 0:
        trail_surf = joined_surf[len(joined_surf) - trail_len:]
        if _KANJI_CHAR_RE.search(trail_surf):
            return None
        trail_hira = katakana_to_hiragana(trail_surf)
        if joined_hira.endswith(trail_hira):
            joined_hira = joined_hira[: len(joined_hira) - len(trail_hira)]
        else:
            return None

    return normalize_kana_for_compare(joined_hira)


def prepare_plain_tts_text(ja: str) -> str:
    """Prepare plain Japanese text without `ruby` markup for neural TTS."""
    cleaned = (ja or "").strip()
    if not cleaned:
        return cleaned
    out = cleaned
    for src, dst in _PLAIN_TTS_COMPOUND_OVERRIDES:
        if src in out:
            out = out.replace(src, dst)
    return normalize_acronyms_for_tts(out)


def prepare_tts_text(ja: str, ruby: str | None = None) -> str:
    """Align polyphonic / misread kanji in `ja` with their exact `ruby` kana before TTS synthesis.

    Unambiguous kanji stay as kanji so edge-tts preserves natural Japanese pitch accent;
    high-risk polyphonic clusters or clusters whose `ruby` reading disagrees with SudachiPy's
    span-aligned reading (including multi-morpheme compounds like 休館日/一杯/一皿/九時)
    are replaced with their exact `ruby` kana so spoken audio matches visual furigana 100%.
    English acronyms like AI/SNS/QR are expanded to katakana so neural TTS pronounces them clearly.
    """
    cleaned_ja = (ja or "").strip()
    cleaned_ruby = (ruby or "").strip()
    if not cleaned_ruby or "《" not in cleaned_ruby:
        return prepare_plain_tts_text(cleaned_ja)

    # Reconstruct plain text directly from `cleaned_ruby` so character offsets align 1:1
    plain_from_ruby = re.sub(r"《[^《》]*》", "", cleaned_ruby)
    spans = _sudachi_span_readings(plain_from_ruby)

    out_parts: list[str] = []
    last_ruby_end = 0
    plain_cursor = 0

    for match in _RUBY_CLUSTER_RE.finditer(cleaned_ruby):
        between = cleaned_ruby[last_ruby_end : match.start()]
        between_plain = re.sub(r"《[^《》]*》", "", between)
        out_parts.append(between_plain)
        plain_cursor += len(between_plain)

        cluster = match.group(0)
        units = _RUBY_UNIT_RE.findall(cluster)
        if not units:
            out_parts.append(cluster)
            last_ruby_end = match.end()
            continue

        base = "".join(u[0] for u in units)
        kana = "".join(u[1] for u in units)
        cluster_start = plain_cursor
        cluster_end = plain_cursor + len(base)
        plain_cursor = cluster_end
        last_ruby_end = match.end()

        replace_with_kana = False

        # 1. Exact high-risk single-kanji or compound watchlist match
        if base in _TTS_POLYPHONIC_SINGLE or base in _TTS_POLYPHONIC_COMPOUNDS:
            replace_with_kana = True
        elif any(comp in base for comp in _TTS_POLYPHONIC_COMPOUNDS if len(comp) >= 2):
            replace_with_kana = True
        elif len(base) == 1 and base in ("描", "壁", "空", "辛"):
            replace_with_kana = True

        # 2. Span-aligned disagreement with SudachiPy (catches 休館日, 一杯, 一皿, 九時, 一週間, 飲酒離れ, etc.)
        if not replace_with_kana and spans:
            sudachi_rd = _sudachi_reading_for_span(spans, cluster_start, cluster_end)
            ruby_norm = normalize_kana_for_compare(kana)
            if sudachi_rd and ruby_norm and ruby_norm != sudachi_rd:
                replace_with_kana = True

        out_parts.append(kana if replace_with_kana else base)

    tail = cleaned_ruby[last_ruby_end:]
    out_parts.append(re.sub(r"《[^《》]*》", "", tail))

    final_text = "".join(out_parts).strip() or cleaned_ja
    return normalize_acronyms_for_tts(final_text)


def _sudachi_full_reading(text: str) -> str | None:
    """Return normalized full hiragana reading of `text` via SudachiPy, or None if unavailable."""
    tok, mode = _get_tts_sudachi()
    if tok is None or not text:
        return None
    try:
        parts = [m.reading_form() or m.surface() for m in tok.tokenize(text, mode)]
        joined = "".join(parts)
        return normalize_kana_for_compare(katakana_to_hiragana(joined))
    except Exception:
        return None


def prepare_vocab_tts_text(
    word: str,
    reading: str | None = None,
    ruby: str | None = None,
) -> str:
    """Resolve optimal TTS speech text for a standalone vocabulary word.

    Keeps unambiguous kanji words (e.g., 期限, 意見, 電車) as kanji so edge-tts uses
    the correct Tokyo pitch accent instead of guessing among homophones (e.g., 機嫌/違憲).
    Falls back to pure-kana `reading` only when the word hits polyphonic/single-kanji
    watchlists or disagrees with SudachiPy's default reading (e.g., 壁 -> かべ).
    """
    cleaned_word = (word or "").strip()
    cleaned_reading = (reading or "").strip()
    if not cleaned_word:
        return normalize_acronyms_for_tts(cleaned_reading)

    if cleaned_word in _VOCAB_TTS_OVERRIDES:
        return _VOCAB_TTS_OVERRIDES[cleaned_word]

    # Pure kana or Latin/katakana words (expand acronyms like AI / SNS)
    if not _KANJI_CHAR_RE.search(cleaned_word):
        return normalize_acronyms_for_tts(cleaned_word)

    # Known polyphonic single kanji or compounds -> fall back to verified pure-kana reading
    if cleaned_reading:
        if (
            cleaned_word in _TTS_POLYPHONIC_SINGLE
            or cleaned_word in _TTS_POLYPHONIC_COMPOUNDS
            or cleaned_word in POLYPHONIC_WATCHLIST
        ):
            return normalize_acronyms_for_tts(cleaned_reading)
        if any(comp in cleaned_word for comp in _TTS_POLYPHONIC_COMPOUNDS if len(comp) >= 2):
            return normalize_acronyms_for_tts(cleaned_reading)
        if len(cleaned_word) == 1 and any(
            cleaned_word in k for k in POLYPHONIC_WATCHLIST if len(k) == 1
        ):
            return normalize_acronyms_for_tts(cleaned_reading)

        # Cross-check whole-word default reading with SudachiPy
        # (strip acronyms before SudachiPy check if mixed like "AI機能")
        sudachi_rd = _sudachi_full_reading(cleaned_word)
        target_rd = normalize_kana_for_compare(katakana_to_hiragana(cleaned_reading))
        if sudachi_rd and target_rd and sudachi_rd != target_rd:
            return normalize_acronyms_for_tts(cleaned_reading)

    # Otherwise keep kanji so edge-tts preserves standard Tokyo pitch accent
    return normalize_acronyms_for_tts(cleaned_word)


_GRAMMAR_PATTERN_TTS_OVERRIDES: dict[str, str] = {
    "方": "かた",
}

_KANA_PAREN_RE = r"[（(]([ぁ-ゖァ-ヺー]+)[）)]"


def prepare_grammar_pattern_tts(pattern: str, connection: str = "") -> str:
    """Resolve unambiguous TTS speech text for a grammar pattern.

    Uses explicit kana annotations in `connection` (e.g., ``方（かた）``) or
    `_GRAMMAR_PATTERN_TTS_OVERRIDES` to prevent polyphonic single-kanji
    grammar suffixes like ``～方`` from being misread (e.g., as ``ほう``).
    """
    cleaned = clean_grammar_pattern_for_tts(pattern)
    if not cleaned:
        return cleaned
    if connection:
        match = re.search(re.escape(cleaned) + _KANA_PAREN_RE, connection)
        if match:
            return match.group(1)
    if cleaned in _GRAMMAR_PATTERN_TTS_OVERRIDES:
        return _GRAMMAR_PATTERN_TTS_OVERRIDES[cleaned]
    return cleaned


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


_TIER_AUDIO_PREFIX: dict[str, str] = {
    "beginner": "beg_",
    "intermediate": "",
    "advanced": "adv_",
}


def _collect_block_audio_tasks(
    block: Any,
    *,
    lesson_date: str,
    date_dir: Path,
    prefix: str,
) -> list[AudioTask]:
    tasks: list[AudioTask] = []

    def _add(audio_id: str, text: str, voice_key: str = DEFAULT_TTS_VOICE) -> None:
        cleaned = text.strip()
        if not cleaned:
            return
        v_key = voice_key if voice_key in TTS_VOICES else DEFAULT_TTS_VOICE
        v_name = TTS_VOICES[v_key]
        full_id = f"{prefix}{audio_id}"
        filename = f"{full_id}.mp3"
        tasks.append(
            AudioTask(
                audio_id=full_id,
                text=cleaned,
                voice_key=v_key,
                voice_name=v_name,
                target_path=date_dir / filename,
                rel_path=f"data/audio/{lesson_date}/{filename}",
                content_hash=compute_audio_hash(v_name, cleaned),
            )
        )

    for v in block.vocab:
        # Keep unambiguous kanji words (e.g., 期限, 意見) as kanji so edge-tts uses
        # natural Tokyo pitch accent; fall back to pure-kana only for polyphonic/mismatched words.
        vocab_speech = prepare_vocab_tts_text(v.word, v.reading, v.ruby)
        _add(f"vocab_{v.id}", vocab_speech, "female")

    for idx, g in enumerate(block.grammar, start=1):
        pattern_speech = prepare_grammar_pattern_tts(g.pattern, g.connection)
        _add(f"grammar_{g.id}_pattern", pattern_speech, "female")
        _add(
            f"grammar_{g.id}_demo",
            prepare_tts_text(g.demoJa, g.demoRuby),
            "female" if idx % 2 == 1 else "male",
        )
        if g.contrast:
            for m_idx, cex in enumerate(g.contrast.mainExamples or [], start=1):
                _add(
                    f"grammar_{g.id}_cmain{m_idx}",
                    prepare_tts_text(cex.ja, cex.ruby),
                    "female" if m_idx % 2 == 1 else "male",
                )
            for t_idx, cex in enumerate(g.contrast.targetExamples or [], start=1):
                _add(
                    f"grammar_{g.id}_ctarget{t_idx}",
                    prepare_tts_text(cex.ja, cex.ruby),
                    "male" if t_idx % 2 == 1 else "female",
                )

    for ex_item in block.examples:
        _add(f"example_{ex_item.id}", prepare_tts_text(ex_item.ja, ex_item.ruby), ex_item.voice)

    for sent in block.reading.sentences:
        _add(f"reading_{sent.id}", prepare_tts_text(sent.ja, sent.ruby), "female")

    for line in block.dialogue:
        _add(f"dlg_{line.id}", prepare_tts_text(line.ja, line.ruby), line.voice)

    for lt in block.listeningTasks:
        if lt.type == "listening_cloze":
            _add(f"lt_{lt.id}", prepare_tts_text(lt.audioJa, lt.audioRuby), lt.audioVoice)
        elif lt.type == "audio_word_bank":
            _add(f"lt_{lt.id}", prepare_tts_text(lt.targetJa, lt.targetRuby), lt.audioVoice)

    for wt in block.writingTasks:
        _add(f"wt_{wt.id}", prepare_tts_text(wt.modelJa, wt.modelRuby), "female")

    for ex in block.exercises:
        if ex.type == "cloze_choice":
            _add(f"ex_{ex.id}", prepare_plain_tts_text(ex.audioJa), "female")
        elif ex.type == "word_bank":
            _add(f"ex_{ex.id}", prepare_tts_text(ex.targetJa, ex.targetRuby), "female")
        elif ex.type == "dialogue_reply":
            for c_idx, turn in enumerate(ex.contextLines, start=1):
                _add(f"ex_{ex.id}_ctx{c_idx}", prepare_plain_tts_text(turn.ja), turn.voice)
            _add(f"ex_{ex.id}", prepare_plain_tts_text(ex.answer or ex.audioJa), "male")

    return tasks


def collect_audio_tasks(
    lesson: DailyLesson,
    audio_root: Path = AUDIO_DIR,
) -> list[AudioTask]:
    """Collect every speakable item in a v3/v3.2 DailyLesson (including subtitle & all tiers)."""
    date_dir = audio_root / lesson.date
    tasks: list[AudioTask] = []
    seen_ids: set[str] = set()

    # Daily lesson Japanese subtitle audio (shared across tiers)
    sub_text = prepare_plain_tts_text(lesson.subtitleJa or "")
    if sub_text:
        v_name = TTS_VOICES[DEFAULT_TTS_VOICE]
        tasks.append(
            AudioTask(
                audio_id="subtitle",
                text=sub_text,
                voice_key=DEFAULT_TTS_VOICE,
                voice_name=v_name,
                target_path=date_dir / "subtitle.mp3",
                rel_path=f"data/audio/{lesson.date}/subtitle.mp3",
                content_hash=compute_audio_hash(v_name, sub_text),
            )
        )
        seen_ids.add("subtitle")

    if lesson.tiers:
        for tier_key, tier_block in lesson.tiers.items():
            pref = _TIER_AUDIO_PREFIX.get(tier_key, f"{tier_key}_")
            tier_sub = prepare_plain_tts_text(tier_block.subtitleJa or "")
            if tier_sub and (tier_sub != sub_text or pref):
                sub_id = f"{pref}subtitle"
                if sub_id not in seen_ids:
                    v_name = TTS_VOICES[DEFAULT_TTS_VOICE]
                    tasks.append(
                        AudioTask(
                            audio_id=sub_id,
                            text=tier_sub,
                            voice_key=DEFAULT_TTS_VOICE,
                            voice_name=v_name,
                            target_path=date_dir / f"{sub_id}.mp3",
                            rel_path=f"data/audio/{lesson.date}/{sub_id}.mp3",
                            content_hash=compute_audio_hash(v_name, tier_sub),
                        )
                    )
                    seen_ids.add(sub_id)
            for t in _collect_block_audio_tasks(
                tier_block,
                lesson_date=lesson.date,
                date_dir=date_dir,
                prefix=pref,
            ):
                if t.audio_id not in seen_ids:
                    seen_ids.add(t.audio_id)
                    tasks.append(t)
        return tasks

    for t in _collect_block_audio_tasks(
        lesson,
        lesson_date=lesson.date,
        date_dir=date_dir,
        prefix="",
    ):
        if t.audio_id not in seen_ids:
            seen_ids.add(t.audio_id)
            tasks.append(t)
    return tasks


async def _default_edge_tts_synth(text: str, voice_name: str, out_path: Path) -> None:
    import edge_tts

    out_path.parent.mkdir(parents=True, exist_ok=True)
    communicate = edge_tts.Communicate(text=text, voice=voice_name, rate=TTS_RATE)
    await asyncio.wait_for(communicate.save(str(out_path)), timeout=TTS_TIMEOUT_SECONDS)


def _inject_block_audio_paths(
    block: dict[str, Any],
    available_map: dict[str, str],
    prefix: str,
) -> None:
    for v in block.get("vocab", []):
        v["audioPath"] = available_map.get(f"{prefix}vocab_{v['id']}")

    for g in block.get("grammar", []):
        g["patternAudioPath"] = available_map.get(f"{prefix}grammar_{g['id']}_pattern")
        g["demoAudioPath"] = available_map.get(f"{prefix}grammar_{g['id']}_demo")
        contrast = g.get("contrast")
        if isinstance(contrast, dict):
            for m_idx, cex in enumerate(contrast.get("mainExamples") or [], start=1):
                if isinstance(cex, dict):
                    cex["audioPath"] = available_map.get(f"{prefix}grammar_{g['id']}_cmain{m_idx}")
            for t_idx, cex in enumerate(contrast.get("targetExamples") or [], start=1):
                if isinstance(cex, dict):
                    cex["audioPath"] = available_map.get(f"{prefix}grammar_{g['id']}_ctarget{t_idx}")

    for ex_item in block.get("examples", []):
        ex_item["audioPath"] = available_map.get(f"{prefix}example_{ex_item['id']}")

    reading = block.get("reading")
    if isinstance(reading, dict):
        for sent in reading.get("sentences", []):
            sent["audioPath"] = available_map.get(f"{prefix}reading_{sent['id']}")

    for line in block.get("dialogue", []):
        line["audioPath"] = available_map.get(f"{prefix}dlg_{line['id']}")

    for lt in block.get("listeningTasks", []):
        if lt.get("type") in ("listening_cloze", "audio_word_bank"):
            lt["audioPath"] = available_map.get(f"{prefix}lt_{lt['id']}")

    for wt in block.get("writingTasks", []):
        wt["modelAudioPath"] = available_map.get(f"{prefix}wt_{wt['id']}")

    for ex in block.get("exercises", []):
        if ex.get("type") in ("cloze_choice", "word_bank", "dialogue_reply"):
            ex["audioPath"] = available_map.get(f"{prefix}ex_{ex['id']}")
        if ex.get("type") == "dialogue_reply":
            for c_idx, turn in enumerate(ex.get("contextLines", []), start=1):
                turn["audioPath"] = available_map.get(f"{prefix}ex_{ex['id']}_ctx{c_idx}")


async def build_lesson_audio_async(
    lesson_dict: dict[str, Any],
    *,
    audio_root: Path = AUDIO_DIR,
    synth_func: SynthFunc | None = None,
    dry_run: bool = False,
    concurrency: int = 6,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Synthesize all MP3s for a v3 lesson dict and populate audioPath fields on a copy."""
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

    # Inject resolved audio paths into deep-copied dict (subtitle + root + all tiers if present)
    updated = json.loads(json.dumps(lesson_dict, ensure_ascii=False))
    updated["subtitleAudioPath"] = available_map.get("subtitle")
    root_prefix = _TIER_AUDIO_PREFIX.get(str(updated.get("difficulty", "intermediate")), "")
    _inject_block_audio_paths(updated, available_map, root_prefix)

    tiers_dict = updated.get("tiers")
    if isinstance(tiers_dict, dict):
        for tier_key, tier_block in tiers_dict.items():
            if isinstance(tier_block, dict):
                pref = _TIER_AUDIO_PREFIX.get(tier_key, f"{tier_key}_")
                tier_sub_audio = available_map.get(f"{pref}subtitle")
                if tier_sub_audio:
                    tier_block["subtitleAudioPath"] = tier_sub_audio
                elif tier_block.get("subtitleJa"):
                    tier_block["subtitleAudioPath"] = available_map.get("subtitle")
                _inject_block_audio_paths(tier_block, available_map, pref)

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
    parser = argparse.ArgumentParser(description="Generate edge-tts MP3 audio for a v3 DailyLesson.")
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

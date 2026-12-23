"""Lightweight extraction & safe write-back helpers for Japanese-to-zh_TW translation polishing.

Extracts only `(key, section, ja, currentZh)` pairs from a DailyLesson (or single tier dict)
so a dedicated high-tier Translator Subagent can focus 100% on 信・雅・達 Taiwanese Traditional
Chinese quality without risking any mutation to `ja`, `kana`, `ruby`, `linkedIds`, or quiz answers.
"""

from __future__ import annotations

import copy
from typing import Any


def _extract_block_pairs(
    block: dict[str, Any],
    *,
    prefix: str,
    tier_label: str,
) -> list[dict[str, str]]:
    pairs: list[dict[str, str]] = []

    def _add(path: str, section: str, ja: Any, zh: Any) -> None:
        ja_s = str(ja or "").strip()
        zh_s = str(zh or "").strip()
        if ja_s and zh_s:
            pairs.append(
                {
                    "key": f"{prefix}{path}",
                    "tier": tier_label,
                    "section": section,
                    "ja": ja_s,
                    "currentZh": zh_s,
                }
            )

    for g_idx, g in enumerate(block.get("grammar") or []):
        if not isinstance(g, dict):
            continue
        _add(f"grammar[{g_idx}].demoZh", "grammar_demo", g.get("demoJa"), g.get("demoZh"))
        contrast = g.get("contrast")
        if isinstance(contrast, dict):
            for m_idx, ex in enumerate(contrast.get("mainExamples") or []):
                if isinstance(ex, dict):
                    _add(
                        f"grammar[{g_idx}].contrast.mainExamples[{m_idx}].zh",
                        "grammar_contrast",
                        ex.get("ja"),
                        ex.get("zh"),
                    )
            for t_idx, ex in enumerate(contrast.get("targetExamples") or []):
                if isinstance(ex, dict):
                    _add(
                        f"grammar[{g_idx}].contrast.targetExamples[{t_idx}].zh",
                        "grammar_contrast",
                        ex.get("ja"),
                        ex.get("zh"),
                    )

    for e_idx, ex in enumerate(block.get("examples") or []):
        if isinstance(ex, dict):
            _add(f"examples[{e_idx}].zh", "example", ex.get("ja"), ex.get("zh"))

    reading = block.get("reading")
    if isinstance(reading, dict):
        for r_idx, sent in enumerate(reading.get("sentences") or []):
            if isinstance(sent, dict):
                _add(f"reading.sentences[{r_idx}].zh", "reading", sent.get("ja"), sent.get("zh"))

    for d_idx, line in enumerate(block.get("dialogue") or []):
        if isinstance(line, dict):
            _add(f"dialogue[{d_idx}].zh", "dialogue", line.get("ja"), line.get("zh"))

    for w_idx, wt in enumerate(block.get("writingTasks") or []):
        if isinstance(wt, dict):
            _add(f"writingTasks[{w_idx}].modelZh", "writing_model", wt.get("modelJa"), wt.get("modelZh"))

    for q_idx, ex in enumerate(block.get("exercises") or []):
        if not isinstance(ex, dict):
            continue
        ex_type = ex.get("type")
        if ex_type == "dialogue_reply":
            for c_idx, turn in enumerate(ex.get("contextLines") or []):
                if isinstance(turn, dict):
                    _add(
                        f"exercises[{q_idx}].contextLines[{c_idx}].zh",
                        "dialogue_reply_ctx",
                        turn.get("ja"),
                        turn.get("zh"),
                    )
        elif ex_type == "word_bank":
            _add(f"exercises[{q_idx}].promptZh", "word_bank", ex.get("targetJa"), ex.get("promptZh"))

    return pairs


def extract_tier_translation_pairs(
    tier_block: dict[str, Any],
    tier_label: str = "intermediate",
) -> list[dict[str, str]]:
    """Extract all `(ja, currentZh)` sentence pairs from a single tier or single-tier lesson dict."""
    return _extract_block_pairs(tier_block, prefix="", tier_label=tier_label)


def extract_lesson_translation_pairs(lesson_dict: dict[str, Any]) -> dict[str, list[dict[str, str]]]:
    """Extract sentence pairs grouped by tier (`beginner`/`intermediate`/`advanced` or `root`)."""
    tiers = lesson_dict.get("tiers")
    if isinstance(tiers, dict) and tiers:
        grouped: dict[str, list[dict[str, str]]] = {}
        for tk in ("beginner", "intermediate", "advanced"):
            tb = tiers.get(tk)
            if isinstance(tb, dict):
                grouped[tk] = _extract_block_pairs(tb, prefix="", tier_label=tk)
        return grouped
    diff = str(lesson_dict.get("difficulty") or "intermediate")
    return {"root": _extract_block_pairs(lesson_dict, prefix="", tier_label=diff)}


def _set_by_path(root: dict[str, Any], path: str, value: str) -> bool:
    """Safely navigate a dotted/indexed path (e.g. `reading.sentences[2].zh`) and set its string value."""
    tokens: list[str | int] = []
    for part in path.split("."):
        if "[" in part and part.endswith("]"):
            name, idx_part = part[:-1].split("[", 1)
            if name:
                tokens.append(name)
            tokens.append(int(idx_part))
        else:
            tokens.append(part)

    cur: Any = root
    for tok in tokens[:-1]:
        if isinstance(tok, int):
            if not isinstance(cur, list) or tok < 0 or tok >= len(cur):
                return False
            cur = cur[tok]
        else:
            if not isinstance(cur, dict) or tok not in cur:
                return False
            cur = cur[tok]

    last = tokens[-1]
    if isinstance(last, int):
        if not isinstance(cur, list) or last < 0 or last >= len(cur):
            return False
        cur[last] = value
        return True
    if isinstance(cur, dict) and last in cur:
        cur[last] = value
        return True
    return False


def apply_tier_translation_updates(
    tier_block: dict[str, Any],
    translations: dict[str, str],
) -> tuple[dict[str, Any], int]:
    """Return a deep copy of `tier_block` with polished `zh` values applied. Returns (updated, applied_count)."""
    updated = copy.deepcopy(tier_block)
    applied = 0
    for key, new_zh in (translations or {}).items():
        cleaned = str(new_zh or "").strip()
        if not cleaned:
            continue
        if _set_by_path(updated, key, cleaned):
            applied += 1
    return updated, applied


def sync_root_from_default_tier(lesson_dict: dict[str, Any]) -> dict[str, Any]:
    """Keep top-level fields of a v3.2 multi-tier lesson in sync with its default tier (`intermediate`)."""
    tiers = lesson_dict.get("tiers")
    if not isinstance(tiers, dict) or not tiers:
        return lesson_dict
    default_key = str(lesson_dict.get("difficulty") or "intermediate")
    if default_key not in tiers:
        default_key = next(iter(tiers.keys()))
    tb = tiers[default_key]
    for field in (
        "vocab",
        "grammar",
        "examples",
        "reading",
        "dialogue",
        "listeningTasks",
        "writingTasks",
        "exercises",
    ):
        if field in tb:
            lesson_dict[field] = copy.deepcopy(tb[field])
    return lesson_dict

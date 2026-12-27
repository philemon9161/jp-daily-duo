"""Standalone Antigravity `run_workflow` script to polish zh_TW translations on existing lessons.

Usage (via run_workflow Args):
- date: "2026-12-23" (single date) or dates: ["2026-12-15", ...]
- preview_only: True (default True for safety: writes preview JSON + markdown diff under pipeline/work/ without overwriting raw lessons)
- translator_model: "Gemini Hydrogen (Medium)" (default; can override if needed)
- rebuild_site: True (only used when preview_only=False)
"""

import json
import subprocess
import sys
from pathlib import Path

workspace = Path(WORKSPACES[0]) if WORKSPACES else Path.cwd()
if str(workspace) not in sys.path:
    sys.path.insert(0, str(workspace))

from pipeline.translation_polish import (
    apply_tier_translation_updates,
    extract_lesson_translation_pairs,
    sync_root_from_default_tier,
)

DIFFICULTY_GUIDE = {
    "beginner": "初級（N5：親切、簡明、自然口語）",
    "intermediate": "中級（N5–N4：自然流暢的台灣日常會話與生活報導語氣）",
    "advanced": "高級（N5–N3：洗鍊典雅的書面報導與評論語感）",
}

raw_dir = workspace / "data" / "lessons" / "raw"
work_dir = workspace / "pipeline" / "work"
work_dir.mkdir(parents=True, exist_ok=True)
translator_sys = (workspace / "pipeline" / "prompts" / "translator.md").read_text(encoding="utf-8")

target_dates = args.get("dates")
if not target_dates:
    single = args.get("date")
    if not single:
        raise ValueError("Please provide `date` or `dates` in Args.")
    target_dates = [single]

preview_only = bool(args.get("preview_only", True))
translator_model = str(args.get("translator_model", "Gemini Hydrogen (Medium)"))
rebuild_site = bool(args.get("rebuild_site", True))


def run_uv(cmd_args):
    proc = subprocess.run(
        ["uv", "run", "python", *cmd_args],
        cwd=str(workspace),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    return proc.returncode, proc.stdout, proc.stderr


async def polish_one_lesson(lesson_date: str):
    raw_path = raw_dir / f"{lesson_date}.json"
    if not raw_path.exists():
        raise FileNotFoundError(f"Lesson raw JSON not found: {raw_path}")

    lesson_dict = json.loads(raw_path.read_text(encoding="utf-8"))
    grouped_pairs = extract_lesson_translation_pairs(lesson_dict)

    async def _polish_tier(tier_key: str):
        pairs = grouped_pairs[tier_key]
        diff_label = tier_key if tier_key in DIFFICULTY_GUIDE else str(lesson_dict.get("difficulty", "intermediate"))
        diff_desc = DIFFICULTY_GUIDE.get(diff_label, DIFFICULTY_GUIDE["intermediate"])
        res = await agent(
            prompt=(
                f"{translator_sys}\n\n"
                f"## 課程資訊\n- date: {lesson_date}\n- titleZh: {lesson_dict.get('titleZh', '')}\n"
                f"- difficulty: \"{diff_label}\"（{diff_desc}）\n\n"
                f"## 待潤飾日漢句對清單（共 {len(pairs)} 句）\n"
                f"```json\n{json.dumps(pairs, ensure_ascii=False, indent=2)}\n```\n"
            ),
            schema={
                "type": "object",
                "properties": {
                    "translations": {
                        "type": "object",
                        "additionalProperties": {"type": "string"},
                    }
                },
                "required": ["translations"],
            },
            role=f"Translator ({lesson_date} {tier_key})",
            model=translator_model,
        )
        return tier_key, pairs, (res.get("translations") if isinstance(res, dict) else {})

    tier_keys = list(grouped_pairs.keys())
    tier_outputs = await parallel(tier_keys, _polish_tier)

    updated_lesson = json.loads(json.dumps(lesson_dict, ensure_ascii=False))
    diff_rows = []
    total_pairs = 0
    total_changed = 0

    for tier_key, pairs, trans_map in tier_outputs:
        total_pairs += len(pairs)
        if tier_key == "root":
            updated_lesson, _ = apply_tier_translation_updates(updated_lesson, trans_map)
        else:
            updated_tier, _ = apply_tier_translation_updates(updated_lesson["tiers"][tier_key], trans_map)
            updated_lesson["tiers"][tier_key] = updated_tier

        for p in pairs:
            new_zh = str(trans_map.get(p["key"], "")).strip()
            if new_zh and new_zh != p["currentZh"]:
                total_changed += 1
                diff_rows.append(
                    {
                        "tier": tier_key,
                        "section": p["section"],
                        "key": p["key"],
                        "ja": p["ja"],
                        "before": p["currentZh"],
                        "after": new_zh,
                    }
                )

    if "tiers" in updated_lesson and isinstance(updated_lesson["tiers"], dict):
        updated_lesson = sync_root_from_default_tier(updated_lesson)

    preview_path = work_dir / f"{lesson_date}_polished_preview.json"
    preview_path.write_text(json.dumps(updated_lesson, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Validate preview JSON against full hard validator
    val_report_path = work_dir / f"{lesson_date}_polish_validation.json"
    rc, out, err = run_uv(["pipeline/validator.py", "--input", str(preview_path), "--report-out", str(val_report_path)])
    log(f"[{lesson_date}] Validation rc={rc}: {out.strip() or err.strip()}")
    if rc != 0:
        raise RuntimeError(f"[{lesson_date}] Polished lesson failed validation: {out}\n{err}")

    # Write human-readable before/after diff markdown
    md_lines = [
        f"# {lesson_date} 中文翻譯「信・雅・達」潤飾前後對照",
        "",
        f"- 課程標題：{lesson_dict.get('titleZh', '')}",
        f"- 潤飾模型：`{translator_model}`",
        f"- 總句數：{total_pairs} 句｜調整句數：{total_changed} 句",
        f"- 預覽 JSON：`pipeline/work/{lesson_date}_polished_preview.json`",
        "",
    ]
    for tk in tier_keys:
        tk_rows = [r for r in diff_rows if r["tier"] == tk]
        md_lines.append(f"## {tk}（調整 {len(tk_rows)} 句）")
        md_lines.append("")
        md_lines.append("| 區塊 | 日文原句 | 修改前 | 修改後 |")
        md_lines.append("| :--- | :--- | :--- | :--- |")
        for r in tk_rows:
            ja_esc = r["ja"].replace("|", "\\|")
            b_esc = r["before"].replace("|", "\\|")
            a_esc = r["after"].replace("|", "\\|")
            md_lines.append(f"| `{r['section']}` | {ja_esc} | {b_esc} | {a_esc} |")
        md_lines.append("")

    diff_md_path = work_dir / f"{lesson_date}_polish_diff.md"
    diff_md_path.write_text("\n".join(md_lines), encoding="utf-8")

    applied_to_raw = False
    if not preview_only:
        raw_path.write_text(json.dumps(updated_lesson, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        applied_to_raw = True

    return {
        "date": lesson_date,
        "totalPairs": total_pairs,
        "changedCount": total_changed,
        "previewPath": str(preview_path),
        "diffMdPath": str(diff_md_path),
        "appliedToRaw": applied_to_raw,
    }


batch_size = max(1, int(args.get("batch_size", 3)))
phase(f"Polish zh_TW translations for {len(target_dates)} lesson(s) (preview_only={preview_only}, batch_size={batch_size})")
results = []
for start in range(0, len(target_dates), batch_size):
    chunk = target_dates[start : start + batch_size]
    log(f"Running batch {start // batch_size + 1}: {chunk}")
    chunk_results = await parallel(chunk, polish_one_lesson)
    results.extend(chunk_results)

if not preview_only and rebuild_site:
    phase("Rebuild static site data")
    rc, out, err = run_uv(["pipeline/build_site_data.py"])
    log(out.strip() or err.strip())
    if rc != 0:
        raise RuntimeError(f"build_site_data failed: {err}")

return {"previewOnly": preview_only, "results": results}

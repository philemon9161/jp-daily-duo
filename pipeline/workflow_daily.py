"""Antigravity `run_workflow` orchestration script for daily jp_daily_duo generation.

Run via Antigravity's `run_workflow` tool:
  run_workflow(
      ScriptPath="<workspace>/pipeline/workflow_daily.py",
      Args={"date": "2026-12-15", "category": None},
      Description="Generate daily Japanese Duolingo lesson with Gemini 4 Hydrogen"
  )

Pipeline stages:
1. Local Python: fetch_candidates.py (23 public Japanese RSS + 12-week history dedup)
2. Researcher Subagent (Gemini 4 Hydrogen / model="flash"): pick topic + enrich context
3. Author Subagent (Gemini 4 Hydrogen / model="flash"): author DailyLesson JSON
4. Loop (up to 2 revise rounds):
   - Local Python: validator.py (Pydantic + Taiwan zh-TW + word_bank + SudachiPy polyphonic notes)
   - Independent Proofreader Subagent (model="flash"): review grammar/naturalness/readings/unique answer
   - Revise Subagent (model="flash") if any hard errors or Proofreader REVISE
5. Local Python: tts_builder.py (edge-tts Nanami/Keita MP3 with cache & fallback)
6. Local Python: build_site_data.py (compile static JS bundles + update index.html version)
"""

import json
import subprocess
from pathlib import Path

workspace = Path(WORKSPACES[0]) if WORKSPACES else Path.cwd()
target_date = args.get("date")
category_override = args.get("category")
offline_mock = bool(args.get("offline_mock", False))
max_revise_rounds = int(args.get("max_revise_rounds", 2))

prompts_dir = workspace / "pipeline" / "prompts"
work_dir = workspace / "pipeline" / "work"
raw_dir = workspace / "data" / "lessons" / "raw"
work_dir.mkdir(parents=True, exist_ok=True)
raw_dir.mkdir(parents=True, exist_ok=True)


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


# ---------------------------------------------------------------------------
# Phase 1: Local RSS fetch + 12-week history deduplication
# ---------------------------------------------------------------------------
phase("1. Fetch RSS Candidates")
fetch_cmd = ["pipeline/fetch_candidates.py"]
if target_date:
    fetch_cmd += ["--date", target_date]
if category_override:
    fetch_cmd += ["--category", category_override]
if offline_mock:
    fetch_cmd.append("--offline-mock")

candidates_path = work_dir / f"{target_date or 'latest'}_candidates.json"
fetch_cmd += ["--out", str(candidates_path)]
rc, out, err = run_uv(fetch_cmd)
log(out.strip() or err.strip())
if rc != 0:
    raise RuntimeError(f"fetch_candidates failed: {err}")

candidates_data = json.loads(candidates_path.read_text(encoding="utf-8"))
lesson_date = candidates_data["date"]
lesson_week = candidates_data["week"]
lesson_weekday = candidates_data.get("weekday", 0)
category_code = candidates_data["categoryCode"]
log(f"Target lesson: date={lesson_date}, week={lesson_week}, category={category_code}")

# ---------------------------------------------------------------------------
# Phase 2: Researcher Subagent (Gemini 4 Hydrogen)
# ---------------------------------------------------------------------------
phase("2. Researcher Subagent (Gemini 4 Hydrogen)")
researcher_sys = (prompts_dir / "researcher.md").read_text(encoding="utf-8")
research_brief = await agent(
    prompt=(
        f"{researcher_sys}\n\n"
        f"## 當日參數\n- date: {lesson_date}\n- week: {lesson_week}\n- categoryCode: {category_code}\n\n"
        f"## 候選資料 JSON\n```json\n{json.dumps(candidates_data, ensure_ascii=False, indent=2)}\n```\n"
    ),
    schema={"type": "object"},
    role=f"Researcher ({lesson_date} {category_code})",
    model="flash",
)
(work_dir / f"{lesson_date}_research.json").write_text(
    json.dumps(research_brief, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)
log(f"Selected topic: {research_brief.get('titleZh', 'N/A')}")

# ---------------------------------------------------------------------------
# Phase 3: Author Subagent (Gemini 4 Hydrogen)
# ---------------------------------------------------------------------------
phase("3. Author Subagent (Gemini 4 Hydrogen)")
author_sys = (prompts_dir / "author.md").read_text(encoding="utf-8")
lesson_draft = await agent(
    prompt=(
        f"{author_sys}\n\n"
        f"## 當日固定中繼資料（請完全照填）\n"
        f"- schemaVersion: \"2.0\"\n"
        f"- date: \"{lesson_date}\"\n"
        f"- week: \"{lesson_week}\"\n"
        f"- weekday: {lesson_weekday}\n"
        f"- categoryCode: \"{category_code}\"\n\n"
        f"## Researcher 選題簡報\n```json\n{json.dumps(research_brief, ensure_ascii=False, indent=2)}\n```\n"
    ),
    schema={"type": "object"},
    role=f"Author ({lesson_date} {category_code})",
    model="flash",
)

# ---------------------------------------------------------------------------
# Phase 4: Local Hard Validator + Independent Proofreader + Revise Loop
# ---------------------------------------------------------------------------
phase("4. Hard Validation & Independent Proofreading")
proofreader_sys = (prompts_dir / "proofreader.md").read_text(encoding="utf-8")
revise_sys = (prompts_dir / "revise.md").read_text(encoding="utf-8")

draft_path = work_dir / f"{lesson_date}_draft.json"
report_path = work_dir / f"{lesson_date}_validation.json"
approved = False

for attempt in range(max_revise_rounds + 1):
    draft_path.write_text(
        json.dumps(lesson_draft, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    rc, out, err = run_uv(
        ["pipeline/validator.py", "--input", str(draft_path), "--report-out", str(report_path)]
    )
    log(f"[Round {attempt}] {out.strip() or err.strip()}")
    val_report = json.loads(report_path.read_text(encoding="utf-8"))

    if not val_report["valid"]:
        if attempt >= max_revise_rounds:
            raise RuntimeError(f"Hard validation still failing after {max_revise_rounds} rounds: {val_report['hardErrors']}")
        lesson_draft = await agent(
            prompt=(
                f"{revise_sys}\n\n"
                f"## 本機硬驗證錯誤（請全數修正）\n```json\n{json.dumps(val_report['hardErrors'], ensure_ascii=False, indent=2)}\n```\n\n"
                f"## 目前版本 DailyLesson JSON\n```json\n{json.dumps(lesson_draft, ensure_ascii=False, indent=2)}\n```\n"
            ),
            schema={"type": "object"},
            role=f"Revise Hard Errors (R{attempt + 1})",
            model="flash",
        )
        continue

    review = await agent(
        prompt=(
            f"{proofreader_sys}\n\n"
            f"## SudachiPy 多音字／音變注意清單\n```json\n{json.dumps(val_report.get('pronunciationNotes', []), ensure_ascii=False, indent=2)}\n```\n\n"
            f"## 待校對 DailyLesson JSON\n```json\n{json.dumps(lesson_draft, ensure_ascii=False, indent=2)}\n```\n"
        ),
        schema={
            "type": "object",
            "properties": {
                "verdict": {"type": "string", "enum": ["PASS", "REVISE"]},
                "summaryZh": {"type": "string"},
                "issues": {"type": "array"},
            },
            "required": ["verdict", "summaryZh", "issues"],
        },
        role=f"Proofreader (R{attempt})",
        model="flash",
    )
    log(f"[Round {attempt}] Proofreader verdict={review.get('verdict')} | {review.get('summaryZh')}")

    if review.get("verdict") == "PASS":
        lesson_draft["reviewMeta"] = {
            "rounds": attempt + 1,
            "verdict": "PASS",
            "summaryZh": review.get("summaryZh", ""),
            "polyphonicNotesChecked": len(val_report.get("pronunciationNotes", [])),
        }
        approved = True
        break

    if attempt >= max_revise_rounds:
        raise RuntimeError(f"Proofreader did not approve after {max_revise_rounds} rounds: {review}")

    lesson_draft = await agent(
        prompt=(
            f"{revise_sys}\n\n"
            f"## 獨立校對官退稿意見\n```json\n{json.dumps(review, ensure_ascii=False, indent=2)}\n```\n\n"
            f"## 目前版本 DailyLesson JSON\n```json\n{json.dumps(lesson_draft, ensure_ascii=False, indent=2)}\n```\n"
        ),
        schema={"type": "object"},
        role=f"Revise Proofreader Feedback (R{attempt + 1})",
        model="flash",
    )

if not approved:
    raise RuntimeError("Lesson did not pass approval gate.")

final_raw_path = raw_dir / f"{lesson_date}.json"
final_raw_path.write_text(
    json.dumps(lesson_draft, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)

# ---------------------------------------------------------------------------
# Phase 5 & 6: edge-tts Audio Synthesis + Build Static Site Data
# ---------------------------------------------------------------------------
phase("5. Synthesize edge-tts MP3 & Build Site Data")
rc_tts, out_tts, err_tts = run_uv(["pipeline/tts_builder.py", "--date", lesson_date])
log(out_tts.strip() or err_tts.strip())

rc_build, out_build, err_build = run_uv(["pipeline/build_site_data.py"])
log(out_build.strip() or err_build.strip())
if rc_build != 0:
    raise RuntimeError(f"build_site_data failed: {err_build}")

print(f"DONE: {lesson_date} ({category_code}) built successfully.")

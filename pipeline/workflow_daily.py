"""Antigravity `run_workflow` orchestration script for daily jp_daily_duo v3 generation.

Pipeline stages:
1. Local Python: fetch_candidates.py (23 public Japanese RSS + 12w topic + 365d vocab + 60d grammar dedup)
2. Researcher Subagent (Gemini 4 Hydrogen / model="flash"): pick topic + Can-do goal + writing scenarios
3a. Author Core Subagent (model="flash"): 15 vocab + 8 grammar + 15 shared examples + reading + 6 dialogue lines
3b. Author Practice Subagent (model="flash"): 6 listening tasks + 3 guided writing tasks + 10 exercises
4. Loop (up to 2 revise rounds):
   - Local Python: validator.py (v3 Pydantic + 365d vocab dedup + 60d grammar dedup + Taiwan zh-TW + SudachiPy)
   - Independent Proofreader Subagent (model="flash")
   - Revise Subagent (model="flash") if any hard errors or Proofreader REVISE
5. Local Python: tts_builder.py (edge-tts Nanami/Keita MP3 with cache & fallback)
6. Local Python: build_site_data.py (compile static v3 JS bundles + update 365d/60d histories + index.html version)
"""

import json
import subprocess
from pathlib import Path

workspace = Path(WORKSPACES[0]) if WORKSPACES else Path.cwd()
target_date = args.get("date")
category_override = args.get("category")
difficulty_level = args.get("difficulty", "intermediate")
offline_mock = bool(args.get("offline_mock", False))
max_revise_rounds = int(args.get("max_revise_rounds", 2))

DIFFICULTY_GUIDE = {
    "beginner": "初級（N5–N4 為主：基礎日常生字、簡明短句、生活情境）",
    "intermediate": "中級（N4–N3 為主：實務生活與職場時事、自然複句）",
    "advanced": "高級（N3–N2 為主：新聞書面表現、進階文法與較長語境）",
}
difficulty_desc = DIFFICULTY_GUIDE.get(difficulty_level, DIFFICULTY_GUIDE["intermediate"])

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
# Phase 1: Local RSS fetch + 12w topic / 365d vocab / 60d grammar avoid lists
# ---------------------------------------------------------------------------
phase("1. Fetch RSS Candidates & Avoid Lists")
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
avoid_vocab = candidates_data.get("avoidVocab365d", [])
avoid_grammar = candidates_data.get("avoidGrammar60d", [])
log(
    f"Target lesson: date={lesson_date}, week={lesson_week}, category={category_code}, "
    f"avoid_vocab={len(avoid_vocab)}, avoid_grammar={len(avoid_grammar)}"
)

# ---------------------------------------------------------------------------
# Phase 2: Researcher Subagent
# ---------------------------------------------------------------------------
phase("2. Researcher Subagent (Gemini 4 Hydrogen)")
researcher_sys = (prompts_dir / "researcher.md").read_text(encoding="utf-8")
research_brief = await agent(
    prompt=(
        f"{researcher_sys}\n\n"
        f"## 當日參數\n- date: {lesson_date}\n- week: {lesson_week}\n- categoryCode: {category_code}\n- difficulty: {difficulty_level}（{difficulty_desc}）\n\n"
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
# Phase 3a: Author Core Subagent (15 vocab + 8 grammar + 15 examples + reading + dialogue)
# ---------------------------------------------------------------------------
phase("3a. Author Core Subagent (6-9 Vocab / 2-3 Grammar / 6-9 Examples / Reading / Dialogue)")
author_core_sys = (prompts_dir / "author_core.md").read_text(encoding="utf-8")
core_draft = await agent(
    prompt=(
        f"{author_core_sys}\n\n"
        f"## 當日固定中繼資料（請完全照填）\n"
        f"- schemaVersion: \"3.1\"\n"
        f"- difficulty: \"{difficulty_level}\"（{difficulty_desc}）\n"
        f"- date: \"{lesson_date}\"\n"
        f"- week: \"{lesson_week}\"\n"
        f"- weekday: {lesson_weekday}\n"
        f"- categoryCode: \"{category_code}\"\n\n"
        f"## 近 365 天已出現生字（嚴禁重複）\n```json\n{json.dumps(avoid_vocab, ensure_ascii=False)}\n```\n\n"
        f"## 近 60 天已出現文法（嚴禁重複）\n```json\n{json.dumps(avoid_grammar, ensure_ascii=False)}\n```\n\n"
        f"## Researcher 選題簡報\n```json\n{json.dumps(research_brief, ensure_ascii=False, indent=2)}\n```\n"
    ),
    schema={"type": "object"},
    role=f"Author Core ({lesson_date})",
    model="flash",
)
(work_dir / f"{lesson_date}_core.json").write_text(
    json.dumps(core_draft, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)
log(
    f"Core authored: vocab={len(core_draft.get('vocab', []))}, "
    f"grammar={len(core_draft.get('grammar', []))}, "
    f"examples={len(core_draft.get('examples', []))}"
)

# ---------------------------------------------------------------------------
# Phase 3b: Author Practice Subagent (6 listening + 3 writing + 10 exercises)
# ---------------------------------------------------------------------------
phase("3b. Author Practice Subagent (Listening / Guided Writing / Exercises)")
author_practice_sys = (prompts_dir / "author_practice.md").read_text(encoding="utf-8")
practice_draft = await agent(
    prompt=(
        f"{author_practice_sys}\n\n"
        f"## Researcher 寫作情境建議\n```json\n{json.dumps(research_brief.get('writingScenarios', []), ensure_ascii=False, indent=2)}\n```\n\n"
        f"## Core 教材 JSON（請嚴格引用其中的 vocab / grammar / dialogue ID）\n"
        f"```json\n{json.dumps(core_draft, ensure_ascii=False, indent=2)}\n```\n"
    ),
    schema={"type": "object"},
    role=f"Author Practice ({lesson_date})",
    model="flash",
)

lesson_draft = dict(core_draft)
lesson_draft["listeningTasks"] = practice_draft.get("listeningTasks", [])
lesson_draft["writingTasks"] = practice_draft.get("writingTasks", [])
lesson_draft["exercises"] = practice_draft.get("exercises", [])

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
            raise RuntimeError(
                f"Hard validation still failing after {max_revise_rounds} rounds: {val_report['hardErrors']}"
            )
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
                "issues": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "path": {"type": "string"},
                            "severity": {"type": "string"},
                            "problemZh": {"type": "string"},
                            "suggestion": {"type": "string"},
                        },
                    },
                },
            },
            "required": ["verdict", "summaryZh", "issues"],
        },
        role=f"Proofreader (R{attempt})",
        model="flash",
    )
    (work_dir / f"{lesson_date}_review.json").write_text(
        json.dumps(review, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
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
        raise RuntimeError(f"Proofreader still rejected after {max_revise_rounds} rounds: {review}")

    lesson_draft = await agent(
        prompt=(
            f"{revise_sys}\n\n"
            f"## Proofreader 校對修改建議\n```json\n{json.dumps(review, ensure_ascii=False, indent=2)}\n```\n\n"
            f"## 目前版本 DailyLesson JSON\n```json\n{json.dumps(lesson_draft, ensure_ascii=False, indent=2)}\n```\n"
        ),
        schema={"type": "object"},
        role=f"Revise Proofreader (R{attempt + 1})",
        model="flash",
    )

if not approved:
    raise RuntimeError("Lesson was not approved.")

final_raw_path = raw_dir / f"{lesson_date}.json"
final_raw_path.write_text(
    json.dumps(lesson_draft, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
)

# ---------------------------------------------------------------------------
# Phase 5: Local edge-tts MP3 Synthesis
# ---------------------------------------------------------------------------
phase("5. Synthesize edge-tts MP3 Audio")
rc, out, err = run_uv(["pipeline/tts_builder.py", "--date", lesson_date])
log(out.strip() or err.strip())
if rc != 0:
    raise RuntimeError(f"tts_builder failed: {err}")

# ---------------------------------------------------------------------------
# Phase 6: Compile Static Site Data + Update 365d/60d Histories
# ---------------------------------------------------------------------------
phase("6. Build Static Site Data & Histories")
rc, out, err = run_uv(["pipeline/build_site_data.py"])
log(out.strip() or err.strip())
if rc != 0:
    raise RuntimeError(f"build_site_data failed: {err}")

return {
    "date": lesson_date,
    "categoryCode": category_code,
    "titleZh": lesson_draft.get("titleZh"),
    "vocabCount": len(lesson_draft.get("vocab", [])),
    "grammarCount": len(lesson_draft.get("grammar", [])),
    "exampleCount": len(lesson_draft.get("examples", [])),
    "listeningCount": len(lesson_draft.get("listeningTasks", [])),
    "writingCount": len(lesson_draft.get("writingTasks", [])),
    "exerciseCount": len(lesson_draft.get("exercises", [])),
}

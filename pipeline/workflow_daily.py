"""Antigravity `run_workflow` orchestration script for daily jp_daily_duo v3.2 generation.

Pipeline stages:
1. Local Python: fetch_candidates.py (70/20/10 RSS sources, round-robin + negative filter + 7d recent titles + 365d vocab + 60d grammar dedup)
2. Researcher Subagent (default model="Gemini Hydrogen (Medium)"): pick topic tightly aligned with today's category & avoiding recent 7d topical angles + plan 3-tier Can-do goals
3. Parallel 3-Tier Authoring & Verification (`beginner` N5 / `intermediate` N5-N4 / `advanced` N5-N3):
   - Author Core Subagent (6-9 vocab, 2-3 grammar, 6-9 examples, reading, dialogue)
   - Author Practice Subagent (4 listening, 2 multi-blank writing, 6 exercises)
   - Local Hard Validator + Independent Proofreader + Revise loop (up to max_revise_rounds)
   - Dedicated Translator Subagent (信・雅・達 zh_TW polishing)
4. Assemble unified v3.2 DailyLesson (root synced with `intermediate` + `tiers` containing all 3 tiers) & run final full-lesson validation
5. Local Python: tts_builder.py (edge-tts Nanami/Keita MP3 for all 3 tiers, including dialogue_reply context turns)
6. Local Python: build_site_data.py (compile static v3.2 JS bundles + update 365d/60d histories + index.html version)
7. Local Git: auto stage (`data/`, `index.html`), commit, and push to GitHub (enabled by default; pass `auto_push: false` to disable)
"""

import json
import subprocess
import sys
from pathlib import Path

workspace = Path(WORKSPACES[0]) if WORKSPACES else Path.cwd()
if str(workspace) not in sys.path:
    sys.path.insert(0, str(workspace))
from pipeline.config import resolve_target_date
from pipeline.translation_polish import (
    apply_tier_translation_updates,
    extract_tier_translation_pairs,
)
raw_date_arg = args.get("date")
target_date = resolve_target_date(raw_date_arg)
category_override = args.get("category")
subtopic_override = args.get("subtopic")
multi_tier = bool(args.get("multi_tier", True))
single_difficulty = args.get("difficulty", "intermediate")
offline_mock = bool(args.get("offline_mock", False))
max_revise_rounds = int(args.get("max_revise_rounds", 2))
auto_push = bool(args.get("auto_push", True))
skip_if_exists = bool(args.get("skip_if_exists", True))

DIFFICULTY_GUIDE = {
    "beginner": "初級（僅限 N5：基礎日常生字、簡明丁寧體短句與生活對話，全部項目 level 一律為 \"N5\"）",
    "intermediate": "中級（僅限 N5–N4：實務生活與時事應用、自然複句，須混合 N5 與 N4，不可出現 N3/N2）",
    "advanced": "高級（僅限 N5–N3：新聞書面表現、進階文法與文化評論長句，須含 N3，不可出現 N2）",
}

prompts_dir = workspace / "pipeline" / "prompts"
work_dir = workspace / "pipeline" / "work"
raw_dir = workspace / "data" / "lessons" / "raw"
work_dir.mkdir(parents=True, exist_ok=True)
raw_dir.mkdir(parents=True, exist_ok=True)

researcher_sys = (prompts_dir / "researcher.md").read_text(encoding="utf-8")
author_core_sys = (prompts_dir / "author_core.md").read_text(encoding="utf-8")
author_practice_sys = (prompts_dir / "author_practice.md").read_text(encoding="utf-8")
proofreader_sys = (prompts_dir / "proofreader.md").read_text(encoding="utf-8")
revise_sys = (prompts_dir / "revise.md").read_text(encoding="utf-8")
translator_sys = (prompts_dir / "translator.md").read_text(encoding="utf-8")
agent_model = str(args.get("agent_model", "Gemini Hydrogen (Medium)"))
translator_model = str(args.get("translator_model", agent_model))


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


def run_git(cmd_args):
    proc = subprocess.run(
        ["git", *cmd_args],
        cwd=str(workspace),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    return proc.returncode, proc.stdout, proc.stderr


async def _run_daily_workflow():
    # ---------------------------------------------------------------------------
    # Phase 0: Idempotent Skip Guard (skip_if_exists=True by default)
    # ---------------------------------------------------------------------------
    existing_raw_path = raw_dir / f"{target_date}.json"
    if skip_if_exists and existing_raw_path.exists():
        phase(f"0. Skip Existing Lesson ({target_date})")
        existing_title = None
        existing_cat = None
        try:
            existing_doc = json.loads(existing_raw_path.read_text(encoding="utf-8"))
            existing_title = existing_doc.get("titleZh")
            existing_cat = existing_doc.get("categoryCode")
        except Exception:
            pass
        log(f"Lesson {target_date} already exists at {existing_raw_path}; skipping generation (skip_if_exists=True).")
        return {
            "date": target_date,
            "skipped": True,
            "reason": "already_exists",
            "categoryCode": existing_cat,
            "titleZh": existing_title,
            "rawPath": str(existing_raw_path),
            "gitPush": {"enabled": auto_push, "pushed": False, "commit": None},
        }

    # ---------------------------------------------------------------------------
    # Phase 1: Local RSS fetch + 70/20/10 Round-Robin + 7d recent + 365d/60d dedup
    # ---------------------------------------------------------------------------
    phase("1. Fetch 70/20/10 RSS Candidates & Avoid Lists")
    fetch_cmd = ["pipeline/fetch_candidates.py", "--date", target_date]
    if category_override:
        fetch_cmd += ["--category", category_override]
    if subtopic_override:
        fetch_cmd += ["--subtopic", subtopic_override]
    if offline_mock:
        fetch_cmd.append("--offline-mock")

    candidates_path = work_dir / f"{target_date}_candidates.json"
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
    category_name = candidates_data.get("categoryName", "")
    category_desc = candidates_data.get("categoryDescription", "")
    active_subtopic = candidates_data.get("activeSubTopic")
    per_tier_topic_mode = bool(candidates_data.get("perTierTopicMode", False))
    recent_lessons_7d = candidates_data.get("recentLessons7d", [])
    avoid_vocab = candidates_data.get("avoidVocab365d", [])
    avoid_grammar = candidates_data.get("avoidGrammar60d", [])
    log(
        f"Target lesson: date={lesson_date}, week={lesson_week}, category={category_code} ({category_name}), "
        f"subTopic={active_subtopic}, perTierTopic={per_tier_topic_mode}, "
        f"tiers={candidates_data.get('tierCounts')}, recent7d={len(recent_lessons_7d)}, "
        f"avoid_vocab={len(avoid_vocab)}, avoid_grammar={len(avoid_grammar)}"
    )

    # ---------------------------------------------------------------------------
    # Phase 2: Researcher Subagent
    # ---------------------------------------------------------------------------
    phase("2. Researcher Subagent (Topic & 3-Tier Can-do Planning)")
    research_brief = await agent(
        prompt=(
            f"{researcher_sys}\n\n"
            f"## 當日參數\n"
            f"- date: {lesson_date}\n"
            f"- week: {lesson_week}\n"
            f"- categoryCode: {category_code}\n"
            f"- categoryName: {category_name}\n"
            f"- categoryDescription: {category_desc}\n\n"
            f"## 近 7 天已發布課程（務必拉開題材面向，絕對不可重複同類型主題！）\n"
            f"```json\n{json.dumps(recent_lessons_7d, ensure_ascii=False, indent=2)}\n```\n\n"
            f"## 候選資料 JSON（70/20/10 來源配比）\n"
            f"```json\n{json.dumps(candidates_data, ensure_ascii=False, indent=2)}\n```\n"
        ),
        schema={"type": "object"},
        role=f"Researcher ({lesson_date} {category_code})",
        model=agent_model,
    )
    (work_dir / f"{lesson_date}_research.json").write_text(
        json.dumps(research_brief, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    log(f"Selected topic: {research_brief.get('titleZh', 'N/A')} | {research_brief.get('subtitleJa', '')}")


    # ---------------------------------------------------------------------------
    # Phase 3: Parallel 3-Tier Authoring, Hard Validation & Independent Proofreading
    # ---------------------------------------------------------------------------
    tiers_to_build = ["beginner", "intermediate", "advanced"] if multi_tier else [single_difficulty]
    phase(f"3. Author & Verify {len(tiers_to_build)} Difficulty Tier(s) in Parallel")

    tier_can_dos = research_brief.get("tierCanDo") if isinstance(research_brief.get("tierCanDo"), dict) else {}
    tier_topics = research_brief.get("tierTopics") if isinstance(research_brief.get("tierTopics"), dict) else {}


    async def build_single_tier(diff_key):
        diff_desc = DIFFICULTY_GUIDE[diff_key]
        tier_cando = tier_can_dos.get(diff_key) or research_brief.get("canDoZh", "")
        tier_brief = dict(research_brief)
        if tier_cando:
            tier_brief["canDoZh"] = tier_cando
        if diff_key in tier_topics and isinstance(tier_topics[diff_key], dict):
            tt = tier_topics[diff_key]
            for k in ("titleZh", "subtitleJa", "backgroundZh", "featuredWork", "dialogueSetting", "readingAngle", "writingScenarios", "canDoZh"):
                if tt.get(k):
                    tier_brief[k] = tt[k]
        tier_writing_scenarios = tier_brief.get("writingScenarios") or research_brief.get("writingScenarios", [])

        core_draft = await agent(
            prompt=(
                f"{author_core_sys}\n\n"
                f"## 當日固定中繼資料（請完全照填）\n"
                f"- schemaVersion: \"3.2\"\n"
                f"- difficulty: \"{diff_key}\"（{diff_desc}）\n"
                f"- date: \"{lesson_date}\"\n"
                f"- week: \"{lesson_week}\"\n"
                f"- weekday: {lesson_weekday}\n"
                f"- categoryCode: \"{category_code}\"\n"
                f"- categoryName: \"{category_name}\"\n\n"
                f"## 近 365 天已出現生字（嚴禁重複）\n```json\n{json.dumps(avoid_vocab, ensure_ascii=False)}\n```\n\n"
                f"## 近 60 天已出現文法（嚴禁重複）\n```json\n{json.dumps(avoid_grammar, ensure_ascii=False)}\n```\n\n"
                f"## Researcher 選題簡報\n```json\n{json.dumps(tier_brief, ensure_ascii=False, indent=2)}\n```\n"
            ),
            schema={"type": "object"},
            role=f"Author Core [{diff_key}]",
            model=agent_model,
        )
        (work_dir / f"{lesson_date}_{diff_key}_core.json").write_text(
            json.dumps(core_draft, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

        practice_draft = await agent(
            prompt=(
                f"{author_practice_sys}\n\n"
                f"## 目標難易度\n- difficulty: \"{diff_key}\"（{diff_desc}）\n\n"
                f"## Researcher 寫作情境建議\n```json\n{json.dumps(tier_writing_scenarios, ensure_ascii=False, indent=2)}\n```\n\n"
                f"## Core 教材 JSON（請嚴格引用其中的 vocab / grammar / dialogue ID）\n"
                f"```json\n{json.dumps(core_draft, ensure_ascii=False, indent=2)}\n```\n"
            ),
            schema={"type": "object"},
            role=f"Author Practice [{diff_key}]",
            model=agent_model,
        )

        tier_lesson = dict(core_draft)
        tier_lesson["schemaVersion"] = "3.2"
        tier_lesson["difficulty"] = diff_key
        if research_brief.get("selectionMode"):
            tier_lesson["selectionMode"] = research_brief["selectionMode"]
        if active_subtopic or research_brief.get("subTopic"):
            tier_lesson["subTopic"] = research_brief.get("subTopic") or active_subtopic
        if tier_brief.get("featuredWork") and not tier_lesson.get("featuredWork"):
            tier_lesson["featuredWork"] = tier_brief["featuredWork"]
        tier_lesson["listeningTasks"] = practice_draft.get("listeningTasks", [])
        tier_lesson["writingTasks"] = practice_draft.get("writingTasks", [])
        tier_lesson["exercises"] = practice_draft.get("exercises", [])

        draft_path = work_dir / f"{lesson_date}_{diff_key}_draft.json"
        report_path = work_dir / f"{lesson_date}_{diff_key}_validation.json"
        approved = False
        review_summary = ""
        rounds_used = 0
        poly_count = 0

        for attempt in range(max_revise_rounds + 1):
            rounds_used = attempt + 1
            draft_path.write_text(
                json.dumps(tier_lesson, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
            )
            rc, out, err = run_uv(
                ["pipeline/validator.py", "--input", str(draft_path), "--report-out", str(report_path)]
            )
            log(f"[{diff_key} R{attempt}] {out.strip() or err.strip()}")
            val_report = json.loads(report_path.read_text(encoding="utf-8"))
            poly_count = len(val_report.get("pronunciationNotes", []))

            if not val_report["valid"]:
                if attempt >= max_revise_rounds:
                    raise RuntimeError(
                        f"[{diff_key}] Hard validation failed after {max_revise_rounds} rounds: {val_report['hardErrors']}"
                    )
                tier_lesson = await agent(
                    prompt=(
                        f"{revise_sys}\n\n"
                        f"## 目標難易度\n- difficulty: \"{diff_key}\"（{diff_desc}）\n\n"
                        f"## 本機硬驗證錯誤（請全數修正）\n```json\n{json.dumps(val_report['hardErrors'], ensure_ascii=False, indent=2)}\n```\n\n"
                        f"## 目前版本 JSON\n```json\n{json.dumps(tier_lesson, ensure_ascii=False, indent=2)}\n```\n"
                    ),
                    schema={"type": "object"},
                    role=f"Revise Hard [{diff_key} R{attempt + 1}]",
                    model=agent_model,
                )
                continue

            review = await agent(
                prompt=(
                    f"{proofreader_sys}\n\n"
                    f"## 目標難易度\n- difficulty: \"{diff_key}\"（{diff_desc}）\n\n"
                    f"## SudachiPy 多音字／音變注意清單\n```json\n{json.dumps(val_report.get('pronunciationNotes', []), ensure_ascii=False, indent=2)}\n```\n\n"
                    f"## 待校對 DailyLesson JSON\n```json\n{json.dumps(tier_lesson, ensure_ascii=False, indent=2)}\n```\n"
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
                role=f"Proofreader [{diff_key} R{attempt}]",
                model=agent_model,
            )
            (work_dir / f"{lesson_date}_{diff_key}_review.json").write_text(
                json.dumps(review, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
            )
            log(f"[{diff_key} R{attempt}] Proofreader verdict={review.get('verdict')} | {review.get('summaryZh')}")

            if review.get("verdict") == "PASS":
                review_summary = review.get("summaryZh", "")
                approved = True
                break

            if attempt >= max_revise_rounds:
                raise RuntimeError(f"[{diff_key}] Proofreader rejected after {max_revise_rounds} rounds: {review}")

            tier_lesson = await agent(
                prompt=(
                    f"{revise_sys}\n\n"
                    f"## 目標難易度\n- difficulty: \"{diff_key}\"（{diff_desc}）\n\n"
                    f"## Proofreader 校對修改建議\n```json\n{json.dumps(review, ensure_ascii=False, indent=2)}\n```\n\n"
                    f"## 目前版本 JSON\n```json\n{json.dumps(tier_lesson, ensure_ascii=False, indent=2)}\n```\n"
                ),
                schema={"type": "object"},
                role=f"Revise Proofreader [{diff_key} R{attempt + 1}]",
                model=agent_model,
            )

        if not approved:
            raise RuntimeError(f"[{diff_key}] Tier was not approved.")

        # Dedicated high-tier Translator Subagent (信・雅・達 zh_TW polishing on lightweight ja/zh pairs only)
        pairs = extract_tier_translation_pairs(tier_lesson, tier_label=diff_key)
        polished_count = 0
        if pairs:
            polish_res = await agent(
                prompt=(
                    f"{translator_sys}\n\n"
                    f"## 目標難易度\n- difficulty: \"{diff_key}\"（{diff_desc}）\n\n"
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
                role=f"Translator [{diff_key}]",
                model=translator_model,
            )
            translations_map = polish_res.get("translations") if isinstance(polish_res, dict) else {}
            if isinstance(translations_map, dict) and translations_map:
                tier_lesson, polished_count = apply_tier_translation_updates(tier_lesson, translations_map)
                log(f"[{diff_key}] Translator polished {polished_count}/{len(pairs)} zh sentences.")

        return {
            "difficulty": diff_key,
            "lesson": tier_lesson,
            "reviewMeta": {
                "rounds": rounds_used,
                "verdict": "PASS",
                "summaryZh": review_summary,
                "polyphonicNotesChecked": poly_count,
                "zhPolishedCount": polished_count,
            },
        }


    tier_results = await parallel(tiers_to_build, build_single_tier)
    by_diff = {r["difficulty"]: r for r in tier_results}

    # ---------------------------------------------------------------------------
    # Phase 4: Assemble Unified v3.2 Multi-Tier DailyLesson & Final Validation
    # ---------------------------------------------------------------------------
    phase("4. Assemble Unified v3.2 DailyLesson & Validate")
    default_key = "intermediate" if "intermediate" in by_diff else tiers_to_build[0]
    base_lesson = dict(by_diff[default_key]["lesson"])
    base_lesson["schemaVersion"] = "3.2"
    base_lesson["difficulty"] = default_key
    # Keep canonical top-level metadata from Researcher so masthead stays consistent
    base_lesson["titleZh"] = research_brief.get("titleZh") or base_lesson.get("titleZh")
    base_lesson["subtitleJa"] = research_brief.get("subtitleJa") or base_lesson.get("subtitleJa")
    base_lesson["backgroundZh"] = research_brief.get("backgroundZh") or base_lesson.get("backgroundZh")
    if active_subtopic or research_brief.get("subTopic"):
        base_lesson["subTopic"] = research_brief.get("subTopic") or active_subtopic
    if research_brief.get("selectionMode"):
        base_lesson["selectionMode"] = research_brief["selectionMode"]
    if research_brief.get("featuredWork"):
        base_lesson["featuredWork"] = research_brief["featuredWork"]
    elif default_key in tier_topics and isinstance(tier_topics[default_key], dict) and tier_topics[default_key].get("featuredWork"):
        base_lesson["featuredWork"] = tier_topics[default_key]["featuredWork"]
    if research_brief.get("sources") is not None:
        base_lesson["sources"] = research_brief["sources"]

    if multi_tier:
        tiers_payload = {}
        for dk in ("beginner", "intermediate", "advanced"):
            tl = by_diff[dk]["lesson"]
            tt = tier_topics.get(dk) if isinstance(tier_topics.get(dk), dict) else {}
            tier_entry = {
                "difficulty": dk,
                "canDoZh": tl.get("canDoZh"),
                "vocab": tl["vocab"],
                "grammar": tl["grammar"],
                "examples": tl["examples"],
                "reading": tl["reading"],
                "dialogue": tl["dialogue"],
                "listeningTasks": tl["listeningTasks"],
                "writingTasks": tl["writingTasks"],
                "exercises": tl["exercises"],
            }
            if per_tier_topic_mode or tt:
                if tt.get("titleZh") or tl.get("titleZh"):
                    tier_entry["titleZh"] = tt.get("titleZh") or tl.get("titleZh")
                if tt.get("subtitleJa") or tl.get("subtitleJa"):
                    tier_entry["subtitleJa"] = tt.get("subtitleJa") or tl.get("subtitleJa")
                if tt.get("backgroundZh") or tl.get("backgroundZh"):
                    tier_entry["backgroundZh"] = tt.get("backgroundZh") or tl.get("backgroundZh")
                if tt.get("featuredWork") or tl.get("featuredWork"):
                    tier_entry["featuredWork"] = tt.get("featuredWork") or tl.get("featuredWork")
            tiers_payload[dk] = tier_entry
        base_lesson["tiers"] = tiers_payload
        base_lesson["reviewMeta"] = {
            "verdict": "PASS",
            "multiTier": True,
            "tiers": {dk: by_diff[dk]["reviewMeta"] for dk in ("beginner", "intermediate", "advanced")},
        }
    else:
        base_lesson["reviewMeta"] = by_diff[default_key]["reviewMeta"]

    final_raw_path = raw_dir / f"{lesson_date}.json"
    final_raw_path.write_text(
        json.dumps(base_lesson, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    final_report_path = work_dir / f"{lesson_date}_final_validation.json"
    rc, out, err = run_uv(
        ["pipeline/validator.py", "--input", str(final_raw_path), "--report-out", str(final_report_path)]
    )
    log(f"[Final Validation] {out.strip() or err.strip()}")
    if rc != 0:
        raise RuntimeError(f"Final unified validation failed: {out}\n{err}")

    # ---------------------------------------------------------------------------
    # Phase 5: Local edge-tts MP3 Synthesis (All Tiers + Context Turns)
    # ---------------------------------------------------------------------------
    phase("5. Synthesize edge-tts MP3 Audio (All Tiers)")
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

    # Mark consumed social_inbox item as used if applicable
    used_inbox_id = research_brief.get("usedSocialInboxId")
    if used_inbox_id:
        inbox_path = workspace / "data" / "social_inbox.json"
        if inbox_path.exists():
            try:
                inbox_data = json.loads(inbox_path.read_text(encoding="utf-8"))
                changed = False
                for it in inbox_data.get("items", []):
                    if isinstance(it, dict) and it.get("id") == used_inbox_id and not it.get("used"):
                        it["used"] = True
                        it["usedDate"] = lesson_date
                        changed = True
                if changed:
                    inbox_path.write_text(json.dumps(inbox_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                    log(f"Marked social_inbox item {used_inbox_id!r} as used on {lesson_date}")
            except Exception as exc:
                log(f"WARN: failed updating social_inbox.json: {exc}")

    # ---------------------------------------------------------------------------
    # Phase 7: Auto Commit & Push to GitHub (default enabled)
    # ---------------------------------------------------------------------------
    git_push_result = {"enabled": auto_push, "pushed": False, "commit": None}
    if auto_push:
        phase("7. Auto Commit & Push to GitHub")
        rc, out, err = run_git(["add", "data/", "index.html"])
        if rc != 0:
            raise RuntimeError(f"git add failed: {err or out}")

        rc_diff, _, _ = run_git(["diff", "--cached", "--quiet"])
        if rc_diff == 0:
            log("No staged lesson changes to commit.")
        else:
            tier_tag = "3-tier" if multi_tier else single_difficulty
            commit_msg = f"feat(lessons): add {lesson_date} ({category_code}) {tier_tag} lesson"
            rc, out, err = run_git(["commit", "-m", commit_msg])
            log(out.strip() or err.strip())
            if rc != 0:
                raise RuntimeError(f"git commit failed: {err or out}")

            rc_sha, sha_out, _ = run_git(["rev-parse", "--short", "HEAD"])
            commit_sha = sha_out.strip() if rc_sha == 0 else None

            rc, out, err = run_git(["push"])
            log((out.strip() + "\n" + err.strip()).strip())
            if rc != 0:
                raise RuntimeError(f"git push failed: {err or out}")

            git_push_result = {"enabled": True, "pushed": True, "commit": commit_sha, "message": commit_msg}
            log(f"Pushed commit {commit_sha} to GitHub.")

    return {
        "date": lesson_date,
        "skipped": False,
        "categoryCode": category_code,
        "titleZh": base_lesson.get("titleZh"),
        "multiTier": multi_tier,
        "gitPush": git_push_result,
        "tiersSummary": {
            dk: {
                "vocab": len(by_diff[dk]["lesson"].get("vocab", [])),
                "grammar": len(by_diff[dk]["lesson"].get("grammar", [])),
                "examples": len(by_diff[dk]["lesson"].get("examples", [])),
            }
            for dk in tiers_to_build
        },
    }


workflow_result = await _run_daily_workflow()
print(json.dumps(workflow_result, ensure_ascii=False, indent=2))
workflow_result

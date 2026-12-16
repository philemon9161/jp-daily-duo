"""Static frontend smoke tests & v3 aesthetic / live lesson verification."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

from pipeline.config import PROJECT_ROOT, RAW_LESSONS_DIR
from pipeline.validator import validate_lesson_dict

_EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")


class TestV3FrontendSmoke(unittest.TestCase):
    def test_index_html_references_all_v3_assets_and_zero_emoji(self) -> None:
        html = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
        for asset in (
            "css/style.css",
            "js/storage.js",
            "js/progress.js",
            "js/audio.js",
            "js/recorder.js",
            "js/quiz_engine.js",
            "js/app.js",
            "data/index.js",
            "data/vocab_bank.js",
            "data/grammar_bank.js",
        ):
            self.assertIn(asset, html, msg=f"Missing asset in index.html: {asset}")
        self.assertEqual(_EMOJI_RE.findall(html), [], msg="index.html must not contain emojis")

    def test_css_has_washi_palette_and_no_ai_gradients(self) -> None:
        css = (PROJECT_ROOT / "css" / "style.css").read_text(encoding="utf-8")
        self.assertIn("#F7F4EC", css)
        self.assertIn("#1F4E79", css)
        self.assertIn("#C44536", css)
        self.assertNotIn("linear-gradient", css.lower())

    def test_js_files_pass_node_syntax_check_if_available(self) -> None:
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        for js_file in sorted((PROJECT_ROOT / "js").glob("*.js")):
            proc = subprocess.run([node, "--check", str(js_file)], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, msg=f"Syntax error in {js_file.name}: {proc.stderr}")

    def test_render_ruby_aligns_strictly_over_kanji(self) -> None:
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        js_code = (
            "global.window = global;"
            "require('./js/quiz_engine.js');"
            "const out = window.JP_QUIZ.renderRuby('のパーティー用《よう》に探《さが》していたお詫《わ》び');"
            "if (out !== 'のパーティー<ruby>用<rt>よう</rt></ruby>に<ruby>探<rt>さが</rt></ruby>していたお<ruby>詫<rt>わ</rt></ruby>び') {"
            "  console.error('MISMATCH:', out); process.exit(1);"
            "}"
        )
        proc = subprocess.run([node, "-e", js_code], cwd=str(PROJECT_ROOT), capture_output=True, text=True)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)

    def test_index_html_has_csp_header_compatible_with_recorder_and_no_inline_scripts(self) -> None:
        html = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn('http-equiv="Content-Security-Policy"', html)
        for directive in (
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline'",
            "media-src 'self' blob:",
            "connect-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
        ):
            self.assertIn(directive, html, msg=f"Missing CSP directive: {directive}")
        self.assertNotRegex(html, r"\son[a-z]+\s*=", msg="index.html must not contain inline event handlers")

    def test_frontend_security_and_v32_features_wired(self) -> None:
        app_js = (PROJECT_ROOT / "js" / "app.js").read_text(encoding="utf-8")
        quiz_js = (PROJECT_ROOT / "js" / "quiz_engine.js").read_text(encoding="utf-8")
        # External URL whitelist
        self.assertIn("function safeHttpUrl(", app_js)
        self.assertIn("safeHttpUrl(s.url)", app_js)
        # 3-tier JLPT alignment & tier resolver
        self.assertIn('sub: "N5"', app_js)
        self.assertIn('sub: "N5–N4"', app_js)
        self.assertIn('sub: "N5–N3"', app_js)
        self.assertIn("function resolveLessonTier(", app_js)
        # dialogue_reply uses audioSequence for contextLines and answerAudioOpts post-answer
        self.assertIn("audioSequence: ctxAudioSeq", app_js)
        self.assertIn("answerAudioOpts:", app_js)
        self.assertIn("js-ans-play", quiz_js)
        # 20-pair cross-lesson matching & replay resampling
        self.assertIn("targetCount: 20", app_js)
        self.assertIn("reviewPool: reviewPool", app_js)
        self.assertIn("function samplePairs()", quiz_js)

    def test_round_robin_and_negative_filter_in_fetch_candidates(self) -> None:
        from pipeline.fetch_candidates import is_excluded_headline, select_balanced_candidates
        from pipeline.schemas import CandidateItem

        self.assertTrue(is_excluded_headline("東京都内で強盗傷害事件 容疑者を逮捕"))
        self.assertTrue(is_excluded_headline("Police confirm suspect arrested after shooting"))
        self.assertFalse(is_excluded_headline("冬の京都で伝統工芸の特別展示会を開催"))

        def mk(tier: str, src: str, i: int) -> CandidateItem:
            return CandidateItem(
                id=f"c-{src}-{i}",
                categoryCode="culture",
                sourceId=src,
                sourceName=src,
                tier=tier,
                lang="en" if tier == "intl_en" else "ja",
                title=f"Title {src} {i}",
                url=f"https://example.com/{src}/{i}",
                publishedAt=f"2026-12-16T{10 + (i % 10):02d}:00:00+08:00",
            )

        items_by_src = [
            ("jp_main", "fast_wire", [mk("jp_main", "fast_wire", i) for i in range(20)]),
            ("jp_main", "asahi", [mk("jp_main", "asahi", i) for i in range(5)]),
            ("intl_jp", "bbc_jp", [mk("intl_jp", "bbc_jp", i) for i in range(6)]),
            ("intl_en", "guardian", [mk("intl_en", "guardian", i) for i in range(5)]),
        ]
        picked = select_balanced_candidates(items_by_src, max_candidates=20)
        self.assertEqual(len(picked), 20)
        by_tier = {"jp_main": 0, "intl_jp": 0, "intl_en": 0}
        by_src: dict[str, int] = {}
        for c in picked:
            by_tier[c.tier] += 1
            by_src[c.sourceId] = by_src.get(c.sourceId, 0) + 1
        self.assertEqual(by_tier, {"jp_main": 14, "intl_jp": 4, "intl_en": 2})
        self.assertGreaterEqual(by_src.get("asahi", 0), 5)

    def test_live_day3_lesson_validates_as_v32_multitier_spec(self) -> None:
        raw_path = RAW_LESSONS_DIR / "2026-12-17.json"
        if not raw_path.exists():
            self.skipTest("2026-12-17.json not generated yet")
        data = json.loads(raw_path.read_text(encoding="utf-8"))
        self.assertEqual(data.get("schemaVersion"), "3.2")
        report = validate_lesson_dict(data)
        self.assertTrue(report.valid, msg=f"Live 2026-12-17 failed validation: {report.hard_errors}")
        tiers = data.get("tiers") or {}
        self.assertEqual(set(tiers.keys()), {"beginner", "intermediate", "advanced"})
        # Verify strict JLPT alignment per tier
        beg_levels = {v["level"] for v in tiers["beginner"]["vocab"]} | {g["level"] for g in tiers["beginner"]["grammar"]}
        self.assertEqual(beg_levels, {"N5"})
        int_levels = {v["level"] for v in tiers["intermediate"]["vocab"]} | {g["level"] for g in tiers["intermediate"]["grammar"]}
        self.assertTrue(int_levels.issubset({"N5", "N4"}))
        adv_levels = {v["level"] for v in tiers["advanced"]["vocab"]} | {g["level"] for g in tiers["advanced"]["grammar"]}
        self.assertTrue(adv_levels.issubset({"N5", "N4", "N3"}))
        self.assertIn("N3", adv_levels)

    def test_live_day2_lesson_validates_as_v31_compact_spec(self) -> None:
        raw_path = RAW_LESSONS_DIR / "2026-12-16.json"
        if not raw_path.exists():
            self.skipTest("2026-12-16.json not generated yet")
        data = json.loads(raw_path.read_text(encoding="utf-8"))
        self.assertEqual(data.get("schemaVersion"), "3.1")
        report = validate_lesson_dict(data)
        self.assertTrue(report.valid, msg=f"Live 2026-12-16 failed validation: {report.hard_errors}")
        self.assertTrue(6 <= len(data["vocab"]) <= 9)
        self.assertTrue(2 <= len(data["grammar"]) <= 3)
        self.assertTrue(6 <= len(data["examples"]) <= 9)
        for rq in data["reading"]["questions"]:
            self.assertTrue(rq.get("optionsJa"))
        for wt in data["writingTasks"]:
            self.assertTrue(2 <= len(wt.get("fillBlanks", [])) <= 3)

    def test_live_day1_lesson_validates_as_v3_full_capacity(self) -> None:
        raw_path = RAW_LESSONS_DIR / "2026-12-15.json"
        if not raw_path.exists():
            self.skipTest("2026-12-15.json not generated yet")
        data = json.loads(raw_path.read_text(encoding="utf-8"))
        self.assertEqual(data.get("schemaVersion"), "3.0")
        report = validate_lesson_dict(data)
        self.assertTrue(report.valid, msg=f"Live 2026-12-15 failed validation: {report.hard_errors}")
        self.assertGreaterEqual(len(data["vocab"]), 10)
        self.assertGreaterEqual(len(data["grammar"]), 5)
        self.assertGreaterEqual(len(data["examples"]), 10)
        self.assertGreaterEqual(len(data["listeningTasks"]), 4)
        self.assertGreaterEqual(len(data["writingTasks"]), 2)


if __name__ == "__main__":
    unittest.main()

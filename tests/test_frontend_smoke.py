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

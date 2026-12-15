"""Static frontend smoke tests (offline/file:// compatibility & contract integrity)."""

from __future__ import annotations

import json
import re
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent


class TestFrontendSmoke(unittest.TestCase):
    def test_required_frontend_files_exist_utf8_no_bom(self) -> None:
        required = [
            "index.html",
            "manifest.webmanifest",
            "css/style.css",
            "js/audio.js",
            "js/progress.js",
            "js/quiz_engine.js",
            "js/app.js",
        ]
        for rel in required:
            p = PROJECT_ROOT / rel
            self.assertTrue(p.exists(), f"Missing frontend file: {rel}")
            raw = p.read_bytes()
            self.assertFalse(raw.startswith(b"\xef\xbb\xbf"), f"File should not have UTF-8 BOM: {rel}")
            raw.decode("utf-8")

    def test_index_html_offline_compatible_and_version_block_valid(self) -> None:
        html = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
        # Must NOT use ES modules (breaks file:// in browsers) or external CDN scripts
        self.assertNotIn('type="module"', html)
        self.assertIsNone(re.search(r'<script[^>]+src="https?://', html))
        self.assertIsNone(re.search(r'<link[^>]+href="https?://', html))
        # Must contain DATA_VERSION block with all 3 data scripts
        self.assertIn("<!-- DATA_VERSION -->", html)
        self.assertIn("<!-- /DATA_VERSION -->", html)
        self.assertIn("data/index.js?v=", html)
        self.assertIn("data/vocab_bank.js?v=", html)
        self.assertIn("data/grammar_bank.js?v=", html)

    def test_manifest_is_valid_json(self) -> None:
        manifest = json.loads((PROJECT_ROOT / "manifest.webmanifest").read_text(encoding="utf-8"))
        self.assertEqual(manifest["display"], "standalone")
        self.assertEqual(manifest["lang"], "zh-Hant-TW")

    def test_quiz_engine_supports_all_5_types(self) -> None:
        quiz_js = (PROJECT_ROOT / "js" / "quiz_engine.js").read_text(encoding="utf-8")
        for qtype in ("match_pairs", "listening_choice", "cloze_choice", "word_bank", "dialogue_reply"):
            self.assertIn(qtype, quiz_js, f"quiz_engine.js missing handler for {qtype}")


if __name__ == "__main__":
    unittest.main()

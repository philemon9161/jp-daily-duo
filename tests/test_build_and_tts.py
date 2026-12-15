"""Tests for RSS candidate fetcher, edge-tts builder caching/fallback, and static site compiler."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from pipeline.build_site_data import build_site_data
from pipeline.fetch_candidates import (
    build_weekly_review_pool,
    fetch_daily_candidates,
    parse_feed_bytes,
)
from pipeline.tts_builder import build_lesson_audio
from tests.test_schemas_and_validator import make_clean_valid_lesson

SAMPLE_RSS_XML = b"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Mock NHK</title>
    <item>
      <title>\xe5\x86\xac\xe3\x81\xae\xe9\x80\x9a\xe5\x8b\xa4\xe3\x82\xb5\xe3\x83\xbc\xe3\x83\x93\xe3\x82\xb9</title>
      <link>https://www3.nhk.or.jp/news/html/item1.html</link>
      <description>\xe9\xa7\x85\xe3\x81\xae\xe6\x96\xb0\xe3\x82\xb5\xe3\x83\xbc\xe3\x83\x93\xe3\x82\xb9</description>
      <pubDate>Tue, 15 Dec 2026 09:00:00 +0900</pubDate>
    </item>
  </channel>
</rss>
"""

SAMPLE_INDEX_HTML = """<!DOCTYPE html>
<html>
<body>
<!-- DATA_VERSION -->
<script src="data/index.js?v=0"></script>
<script src="data/vocab_bank.js?v=0"></script>
<script src="data/grammar_bank.js?v=0"></script>
<!-- /DATA_VERSION -->
</body>
</html>
"""


class TestBuildAndTts(unittest.TestCase):
    def test_parse_rss_and_offline_mock(self) -> None:
        items = parse_feed_bytes(
            SAMPLE_RSS_XML,
            category_code="work_travel",
            source_id="nhk",
            source_name="NHK",
        )
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0].url, "https://www3.nhk.or.jp/news/html/item1.html")

        mock_res = fetch_daily_candidates(target_date_str="2026-12-15", offline_mock=True)
        self.assertEqual(mock_res["categoryCode"], "work_travel")
        self.assertGreaterEqual(len(mock_res["candidates"]), 2)

    def test_tts_builder_caching_and_graceful_fallback(self) -> None:
        lesson = make_clean_valid_lesson()
        calls: list[tuple[str, str]] = []

        async def mock_synth(text: str, voice_name: str, out_path: Path) -> None:
            calls.append((voice_name, text))
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(b"ID3" + b"\x00" * 256)

        with tempfile.TemporaryDirectory() as tmp:
            audio_dir = Path(tmp) / "audio"
            updated1, stats1 = build_lesson_audio(lesson, audio_root=audio_dir, synth_func=mock_synth)
            self.assertEqual(stats1["failedCount"], 0)
            self.assertGreater(stats1["generated"], 15)
            self.assertEqual(stats1["cached"], 0)
            self.assertTrue(updated1["dialogue"][0]["audioPath"].endswith("dlg_L01.mp3"))
            # Verify both Nanami (female) and Keita (male) were invoked
            voices_used = {v for v, _ in calls}
            self.assertIn("ja-JP-NanamiNeural", voices_used)
            self.assertIn("ja-JP-KeitaNeural", voices_used)

            # Second run should hit cache 100% and make 0 new calls
            calls.clear()
            _, stats2 = build_lesson_audio(lesson, audio_root=audio_dir, synth_func=mock_synth)
            self.assertEqual(len(calls), 0)
            self.assertEqual(stats2["generated"], 0)
            self.assertEqual(stats2["cached"], stats1["totalTasks"])

            # Failure fallback test: failing synth does NOT crash and sets audioPath=None
            async def failing_synth(text: str, voice_name: str, out_path: Path) -> None:
                raise RuntimeError("simulated network outage")

            updated3, stats3 = build_lesson_audio(
                lesson, audio_root=Path(tmp) / "audio_fail", synth_func=failing_synth
            )
            self.assertEqual(stats3["generated"], 0)
            self.assertEqual(stats3["failedCount"], stats3["totalTasks"])
            self.assertIsNone(updated3["dialogue"][0]["audioPath"])

    def test_build_site_data_and_review_pool(self) -> None:
        lesson = make_clean_valid_lesson()
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            data_dir = tmp_path / "data"
            raw_dir = data_dir / "lessons" / "raw"
            raw_dir.mkdir(parents=True, exist_ok=True)
            (raw_dir / "2026-12-15.json").write_text(
                json.dumps(lesson, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            idx_html = tmp_path / "index.html"
            idx_html.write_text(SAMPLE_INDEX_HTML, encoding="utf-8")

            res = build_site_data(
                raw_dir=raw_dir,
                data_dir=data_dir,
                index_html_path=idx_html,
                version_tag="test999",
            )
            self.assertEqual(res["totalLessons"], 1)
            self.assertEqual(res["totalVocab"], 6)
            self.assertEqual(res["totalGrammar"], 2)
            self.assertTrue(res["indexHtmlUpdated"])

            self.assertTrue((data_dir / "index.js").exists())
            self.assertTrue((data_dir / "vocab_bank.js").exists())
            self.assertTrue((data_dir / "grammar_bank.js").exists())
            self.assertTrue((data_dir / "lessons" / "2026-12-15.js").exists())
            self.assertTrue((data_dir / "history_topics.json").exists())

            html_after = idx_html.read_text(encoding="utf-8")
            self.assertIn("data/index.js?v=test999", html_after)
            self.assertIn("data/vocab_bank.js?v=test999", html_after)
            self.assertIn("data/grammar_bank.js?v=test999", html_after)

            # Sunday review pool on 2026-12-20 should pick up Tuesday 2026-12-15's vocab & grammar
            pool = build_weekly_review_pool("2026-12-20", raw_dir=raw_dir)
            self.assertEqual(pool["mode"], "weekly_review_pool")
            self.assertEqual(len(pool["vocabPool"]), 6)
            self.assertEqual(len(pool["grammarPool"]), 2)


if __name__ == "__main__":
    unittest.main()

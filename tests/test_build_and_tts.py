"""Tests for v3 build_site_data (including 365d/60d history export) and tts_builder."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from pipeline.build_site_data import build_site_data
from pipeline.schemas import DailyLesson
from pipeline.tts_builder import build_lesson_audio, collect_audio_tasks
from tests.test_schemas_and_validator import make_valid_v3_lesson


class TestV3BuildAndTts(unittest.TestCase):
    def test_tts_collect_and_mock_build_populates_all_v3_audio_paths(self) -> None:
        lesson_dict = make_valid_v3_lesson()
        lesson = DailyLesson.model_validate(lesson_dict)

        with tempfile.TemporaryDirectory() as tmp:
            audio_root = Path(tmp) / "audio"
            tasks = collect_audio_tasks(lesson, audio_root=audio_root)
            # 10 vocab + 5 grammar pattern + 5 grammar demo + 10 examples + 4 reading + 4 dialogue + 2 listening clips + 2 writing models + 6 exercises + 2 dialogue_reply contextLines = 50
            self.assertEqual(len(tasks), 50)

            async def fake_synth(text: str, voice_name: str, out_path: Path) -> None:
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_bytes(b"ID3" + b"\x00" * 256)

            updated, stats1 = build_lesson_audio(lesson_dict, audio_root=audio_root, synth_func=fake_synth)
            self.assertEqual(stats1["generated"], 50)
            self.assertEqual(stats1["failedCount"], 0)
            self.assertTrue(updated["vocab"][0]["audioPath"].endswith(".mp3"))
            self.assertTrue(updated["grammar"][0]["patternAudioPath"].endswith(".mp3"))
            self.assertTrue(updated["grammar"][0]["demoAudioPath"].endswith(".mp3"))
            self.assertTrue(updated["examples"][0]["audioPath"].endswith(".mp3"))
            self.assertTrue(updated["reading"]["sentences"][0]["audioPath"].endswith(".mp3"))
            self.assertTrue(updated["writingTasks"][0]["modelAudioPath"].endswith(".mp3"))
            reply_ex = [ex for ex in updated["exercises"] if ex["type"] == "dialogue_reply"][0]
            self.assertTrue(reply_ex["contextLines"][0]["audioPath"].endswith("_ctx1.mp3"))
            self.assertTrue(reply_ex["contextLines"][1]["audioPath"].endswith("_ctx2.mp3"))

            # Second run should hit 100% cache
            _, stats2 = build_lesson_audio(lesson_dict, audio_root=audio_root, synth_func=fake_synth)
            self.assertEqual(stats2["generated"], 0)
            self.assertEqual(stats2["cached"], 50)

    def test_build_site_data_writes_v3_bundles_and_histories(self) -> None:
        lesson_dict = make_valid_v3_lesson()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            raw_dir = root / "raw"
            data_dir = root / "data"
            raw_dir.mkdir(parents=True, exist_ok=True)
            (raw_dir / "2026-12-15.json").write_text(
                json.dumps(lesson_dict, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            fake_html = root / "index.html"
            fake_html.write_text(
                '<!-- DATA_VERSION --><script src="data/index.js?v=old"></script><!-- /DATA_VERSION -->',
                encoding="utf-8",
            )

            res = build_site_data(
                raw_dir=raw_dir,
                data_dir=data_dir,
                index_html_path=fake_html,
                version_tag="20261215999999",
            )
            self.assertEqual(res["totalLessons"], 1)
            self.assertEqual(res["totalVocab"], 10)
            self.assertEqual(res["totalGrammar"], 5)
            self.assertEqual(res["historyVocabCount"], 10)
            self.assertEqual(res["historyGrammarCount"], 5)
            self.assertTrue(res["indexHtmlUpdated"])

            self.assertTrue((data_dir / "index.js").exists())
            self.assertTrue((data_dir / "vocab_bank.js").exists())
            self.assertTrue((data_dir / "grammar_bank.js").exists())
            self.assertTrue((data_dir / "lessons" / "2026-12-15.js").exists())
            self.assertTrue((data_dir / "history_vocab.json").exists())
            self.assertTrue((data_dir / "history_grammar.json").exists())
            self.assertIn("?v=20261215999999", fake_html.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()

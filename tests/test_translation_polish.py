"""Unit tests for lightweight ja/zh translation extraction and safe write-back."""

from __future__ import annotations

import unittest

from pipeline.translation_polish import (
    apply_tier_translation_updates,
    extract_lesson_translation_pairs,
    extract_tier_translation_pairs,
    sync_root_from_default_tier,
)
from tests.test_schemas_and_validator import make_valid_v3_lesson


class TestTranslationPolish(unittest.TestCase):
    def test_extract_and_apply_preserves_japanese_and_updates_only_zh(self) -> None:
        lesson = make_valid_v3_lesson()
        pairs = extract_tier_translation_pairs(lesson, tier_label="intermediate")
        keys = {p["key"] for p in pairs}

        self.assertIn("examples[0].zh", keys)
        self.assertIn("reading.sentences[0].zh", keys)
        self.assertIn("dialogue[0].zh", keys)
        self.assertIn("grammar[0].demoZh", keys)
        self.assertIn("writingTasks[0].modelZh", keys)

        orig_ja = lesson["examples"][0]["ja"]
        orig_ruby = lesson["examples"][0]["ruby"]
        updated, count = apply_tier_translation_updates(
            lesson,
            {
                "examples[0].zh": "潤飾後的自然台灣繁中例句。",
                "reading.sentences[0].zh": "潤飾後的短文第一句。",
                "nonexistent.path[99].zh": "ignored",
            },
        )
        self.assertEqual(count, 2)
        self.assertEqual(updated["examples"][0]["zh"], "潤飾後的自然台灣繁中例句。")
        self.assertEqual(updated["reading"]["sentences"][0]["zh"], "潤飾後的短文第一句。")
        # Japanese fields and original dict must remain untouched
        self.assertEqual(updated["examples"][0]["ja"], orig_ja)
        self.assertEqual(updated["examples"][0]["ruby"], orig_ruby)
        self.assertNotEqual(lesson["examples"][0]["zh"], "潤飾後的自然台灣繁中例句。")

    def test_multi_tier_extract_and_sync_root(self) -> None:
        base = make_valid_v3_lesson()
        multi = dict(base)
        multi["difficulty"] = "intermediate"
        multi["tiers"] = {
            "beginner": make_valid_v3_lesson(),
            "intermediate": make_valid_v3_lesson(),
            "advanced": make_valid_v3_lesson(),
        }
        grouped = extract_lesson_translation_pairs(multi)
        self.assertEqual(set(grouped.keys()), {"beginner", "intermediate", "advanced"})

        multi["tiers"]["intermediate"]["examples"][0]["zh"] = "中級潤飾句"
        synced = sync_root_from_default_tier(multi)
        self.assertEqual(synced["examples"][0]["zh"], "中級潤飾句")


if __name__ == "__main__":
    unittest.main()

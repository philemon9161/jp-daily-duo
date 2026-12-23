"""Unit tests for Vocab Challenge (4 stages x 40 subcategories) data, builder, and frontend wiring."""

from __future__ import annotations

import json
import unittest

from pipeline.build_vocab_challenge import load_catalog, load_stage_words, validate_word_entry
from pipeline.config import DATA_DIR, PROJECT_ROOT


class TestVocabChallenge(unittest.TestCase):
    def test_catalog_has_4_stages_and_40_subcategories(self) -> None:
        cat = load_catalog()
        stages = cat["stages"]
        self.assertEqual(len(stages), 4)
        counts = [len(s["subcategories"]) for s in stages]
        self.assertEqual(counts, [9, 13, 10, 8])
        self.assertEqual(sum(counts), 40)

    def test_stage_1_all_9_subcategories_are_valid_and_rich(self) -> None:
        subs = load_stage_words("stage_1")
        expected_subs = [f"s1_{i:02d}" for i in range(1, 10)]
        for sid in expected_subs:
            self.assertIn(sid, subs, msg=f"Missing subcategory {sid}")
            self.assertGreaterEqual(len(subs[sid]), 20, msg=f"Subcategory {sid} has too few words")

        seen_ids: set[str] = set()
        for sub_id, words in subs.items():
            for w in words:
                errs = validate_word_entry(w, sub_id, seen_ids)
                self.assertEqual(errs, [], msg=f"Validation errors in {sub_id}: {errs}")
        self.assertGreaterEqual(len(seen_ids), 250)

    def test_stage_2_all_13_subcategories_are_valid_and_rich(self) -> None:
        subs = load_stage_words("stage_2")
        expected_subs = [f"s2_{i:02d}" for i in range(1, 14)]
        for sid in expected_subs:
            self.assertIn(sid, subs, msg=f"Missing subcategory {sid}")
            self.assertGreaterEqual(len(subs[sid]), 20, msg=f"Subcategory {sid} has too few words")

        seen_ids: set[str] = set()
        for sub_id, words in subs.items():
            for w in words:
                errs = validate_word_entry(w, sub_id, seen_ids)
                self.assertEqual(errs, [], msg=f"Validation errors in {sub_id}: {errs}")
        self.assertGreaterEqual(len(seen_ids), 300)

    def test_built_js_bundles_and_frontend_wiring(self) -> None:
        idx_js = (DATA_DIR / "vocab_challenge" / "index.js").read_text(encoding="utf-8")
        self.assertIn("window.JP_V3_CHALLENGE_INDEX", idx_js)
        raw_json = idx_js.split("=", 1)[1].strip().rstrip(";")
        parsed = json.loads(raw_json)
        self.assertEqual(parsed["totalStages"], 4)
        self.assertEqual(parsed["totalSubcategories"], 40)
        self.assertGreaterEqual(parsed["readySubcategories"], 2)
        self.assertGreaterEqual(parsed["totalWords"], 80)

        s1_js = (DATA_DIR / "vocab_challenge" / "stage_1.js").read_text(encoding="utf-8")
        self.assertIn('window.JP_V3_CHALLENGE_STAGES["stage_1"]', s1_js)
        s2_js = (DATA_DIR / "vocab_challenge" / "stage_2.js").read_text(encoding="utf-8")
        self.assertIn('window.JP_V3_CHALLENGE_STAGES["stage_2"]', s2_js)

        html = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn("data/vocab_challenge/index.js", html)

        app_js = (PROJECT_ROOT / "js" / "app.js").read_text(encoding="utf-8")
        for sym in (
            "renderVocabChallengeView",
            "openChallengeSubcategoryModal",
            "openChallengeFlashcards",
            "openChallengeMatchModal",
            "loadChallengeStage",
            "loadStageChallengeWords",
            "js-vc-back-overview",
            "js-vc-stage-match",
            "js-vc-start-match",
            "js-vc-boss-basic",
            "js-vc-boss-timed",
            "timeLimitSec: 60",
            "requeueOnError: true",
            "js-modal-back",
            "openChallengeVoiceFlashcards",
            "normalizeJaSpeech",
            "isJaSpeechMatch",
            "js-vc-start-voice",
            "js-vcv-mic",
            "recordChallengeVoiceSession",
            "getChallengeVoiceStats",
        ):
            self.assertIn(sym, app_js)

        quiz_js = (PROJECT_ROOT / "js" / "quiz_engine.js").read_text(encoding="utf-8")
        for sym in ("requeueOnError", "timeLimitSec", "vc-requeue-banner", "onComplete"):
            self.assertIn(sym, quiz_js)

        prog_js = (PROJECT_ROOT / "js" / "progress.js").read_text(encoding="utf-8")
        for sym in (
            "recordChallengeReview",
            "toggleChallengeStar",
            "getChallengeStats",
            "buildChallengeQueue",
            "getChallengeBossStats",
            "recordChallengeBossClear",
            "getChallengeVoiceStats",
            "recordChallengeVoiceSession",
            "vocabChallengeVoice",
        ):
            self.assertIn(sym, prog_js)


if __name__ == "__main__":
    unittest.main()

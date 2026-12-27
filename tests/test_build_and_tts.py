"""Tests for v3 build_site_data (including 365d/60d history export) and tts_builder."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from pipeline.build_site_data import build_site_data
from pipeline.schemas import DailyLesson
from pipeline.tts_builder import (
    build_lesson_audio,
    collect_audio_tasks,
    normalize_acronyms_for_tts,
    prepare_grammar_pattern_tts,
    prepare_tts_text,
    prepare_vocab_tts_text,
)
from tests.test_schemas_and_validator import make_valid_v3_lesson


class TestV3BuildAndTts(unittest.TestCase):
    def test_prepare_tts_text_aligns_polyphonic_kanji_with_ruby(self) -> None:
        ja = "忘年会ではおいしい料理を食べたり、面白い絵を描いたりしました。"
        ruby = "忘《ぼう》年《ねん》会《かい》ではおいしい料《りょう》理《り》を食《た》べたり、面《おも》白《しろ》い絵《え》を描《えが》いたりしました。"
        aligned = prepare_tts_text(ja, ruby)
        self.assertIn("忘年会", aligned)
        self.assertIn("料理", aligned)
        self.assertIn("絵をえがいたり", aligned)
        self.assertNotIn("描", aligned)

        ja_kabe = "街の壁に新しい作品を描きました。"
        ruby_kabe = "街《まち》の壁《かべ》に新《あたら》しい作《さく》品《ひん》を描《えが》きました。"
        aligned_kabe = prepare_tts_text(ja_kabe, ruby_kabe)
        self.assertIn("かべに", aligned_kabe)
        self.assertIn("えがきました", aligned_kabe)

    def test_prepare_tts_text_preserves_context_kanji_and_fixes_compound_readings(self) -> None:
        # Must NOT turn 家に着いて -> 家について, その場で -> そのばで, or 入り口 -> いり口
        ja_nabe = "家に着いてからは、温かい鍋を食べながら、お気に入りの紙の漫画雑誌を二人で順番にめくりました。"
        ruby_nabe = "家《いえ》に着《つ》いてからは、温《あたた》かい鍋《なべ》を食《た》べながら、お気《き》に入《い》りの紙《かみ》の漫画雑誌《まんがざっし》を二人《ふたり》で順番《じゅんばん》にめくりました。"
        aligned_nabe = prepare_tts_text(ja_nabe, ruby_nabe)
        self.assertIn("家に着いて", aligned_nabe)
        self.assertIn("温かい鍋", aligned_nabe)
        self.assertIn("お気に入りの", aligned_nabe)
        self.assertIn("ふたりで", aligned_nabe)

        ja_ba = "彼はその場ですぐ丁寧に返事をしました。"
        ruby_ba = "彼《かれ》はその場《ば》ですぐ丁寧《ていねい》に返事《へんじ》をしました。"
        self.assertIn("その場で", prepare_tts_text(ja_ba, ruby_ba))

        ja_entry = "大きな入り口から、ゆっくり中に入ります。"
        ruby_entry = "大《おお》きな入《い》り口《ぐち》から、ゆっくり中《なか》に入《はい》ります。"
        self.assertIn("入り口", prepare_tts_text(ja_entry, ruby_entry))

        # Must catch multi-morpheme SudachiPy disagreements (休館日, 一杯, 一皿, 九時)
        ja_kyukan = "食後は美術館の休館日を調べて、年末年始に冬のキャンプと温泉へ行くつもりだと話しました。"
        ruby_kyukan = "食後《しょくご》は美術館《びじゅつかん》の休館日《きゅうかんび》を調《しら》べて、年末年始《ねんまつねんし》に冬《ふゆ》のキャンプと温泉《おんせん》へ行《い》くつもりだと話《はな》しました。"
        aligned_kyukan = prepare_tts_text(ja_kyukan, ruby_kyukan)
        self.assertIn("きゅうかんび", aligned_kyukan)
        self.assertIn("行くつもり", aligned_kyukan)

        ja_ippai = "最初の一杯は、ノンアルコールの梅酒にします。"
        ruby_ippai = "最《さい》初《しょ》の一《いっ》杯《ぱい》は、ノンアルコールの梅《うめ》酒《しゅ》にします。"
        self.assertIn("いっぱい", prepare_tts_text(ja_ippai, ruby_ippai))

        ja_kuji = "休みの日は、九時から五時まで見る時間があります。"
        ruby_kuji = "休《やす》みの日《ひ》は、九《く》時《じ》から五《ご》時《じ》まで見《み》る時《じ》間《かん》があります。"
        self.assertIn("くじから", prepare_tts_text(ja_kuji, ruby_kuji))

    def test_prepare_grammar_pattern_tts_resolves_polyphonic_kata(self) -> None:
        self.assertEqual(
            prepare_grammar_pattern_tts("～方", "動詞ます形（去ます）＋方（かた）"),
            "かた",
        )
        self.assertEqual(prepare_grammar_pattern_tts("～方"), "かた")
        self.assertEqual(prepare_grammar_pattern_tts("～中", "名詞＋中（ちゅう）"), "ちゅう")
        self.assertEqual(prepare_grammar_pattern_tts("～やすい"), "やすい")

    def test_prepare_vocab_tts_text_preserves_kanji_pitch_and_guards_polyphonic(self) -> None:
        # Unambiguous kanji stay as kanji for accurate Tokyo pitch accent (e.g., 期限/意見 vs 機嫌/違憲)
        self.assertEqual(prepare_vocab_tts_text("期限", "きげん"), "期限")
        self.assertEqual(prepare_vocab_tts_text("意見", "いけん"), "意見")
        self.assertEqual(prepare_vocab_tts_text("電車", "でんしゃ"), "電車")
        # Polyphonic single kanji or watchlist compounds fall back to pure-kana reading
        self.assertEqual(prepare_vocab_tts_text("壁", "かべ"), "かべ")
        self.assertEqual(prepare_vocab_tts_text("方", "かた"), "かた")
        self.assertEqual(prepare_vocab_tts_text("昨日", "きのう"), "きのう")
        # English acronyms in vocab are expanded to katakana
        self.assertEqual(prepare_vocab_tts_text("AI機能", "えーあいきのう"), "エーアイ機能")
        self.assertEqual(prepare_vocab_tts_text("SNS", "えすえぬえす"), "エスエヌエス")

    def test_normalize_acronyms_for_tts_protects_ai_and_japanese_compounds(self) -> None:
        self.assertEqual(
            normalize_acronyms_for_tts("ワンクリックでAIをオフにできます。"),
            "ワンクリックでエーアイをオフにできます。",
        )
        self.assertEqual(
            normalize_acronyms_for_tts("SNSでQRコードとWi-Fiを共有する。"),
            "エスエヌエスでキューアールコードとワイファイを共有する。",
        )
        # Do not alter regular English words containing "AI" or "IT"
        self.assertEqual(normalize_acronyms_for_tts("TRAIN and WAIT"), "TRAIN and WAIT")
        # Integrated with prepare_tts_text
        self.assertEqual(
            prepare_tts_text("AI機能をオフにします。", "AI機《き》能《のう》をオフにします。"),
            "エーアイ機能をオフにします。",
        )

    def test_tts_collect_and_mock_build_populates_all_v3_audio_paths(self) -> None:
        lesson_dict = make_valid_v3_lesson()
        lesson_dict["grammar"][0]["contrast"]["mainExamples"] = [
            {
                "ja": "雨が降るので、傘を持っていきます。",
                "kana": "あめがふるので、かさをもっていきます。",
                "ruby": "雨《あめ》が降《ふ》るので、傘《かさ》を持《も》っていきます。",
                "zh": "因為會下雨，所以我帶著傘去。",
            },
            {
                "ja": "道が混んでいるので、電車に乗ります。",
                "kana": "みちがこんでいるので、でんしゃにのります。",
                "ruby": "道《みち》が混《こ》んでいるので、電《でん》車《しゃ》に乗《の》ります。",
                "zh": "因為路很塞，所以我搭電車。",
            },
        ]
        lesson_dict["grammar"][0]["contrast"]["targetExamples"] = [
            {
                "ja": "危ないから、走らないでください。",
                "kana": "あぶないから、はしらないでください。",
                "ruby": "危《あぶ》ないから、走《はし》らないでください。",
                "zh": "因為很危險，請不要奔跑。",
            },
            {
                "ja": "もう遅いから、早く帰りましょう。",
                "kana": "もうおそいから、はやくかえりましょう。",
                "ruby": "もう遅《おそ》いから、早《はや》く帰《かえ》りましょう。",
                "zh": "因為已經很晚了，早點回家吧。",
            },
        ]
        lesson = DailyLesson.model_validate(lesson_dict)

        with tempfile.TemporaryDirectory() as tmp:
            audio_root = Path(tmp) / "audio"
            tasks = collect_audio_tasks(lesson, audio_root=audio_root)
            # 1 subtitle + 10 vocab + 5 grammar pattern + 5 grammar demo + 4 contrast examples + 10 examples + 4 reading + 4 dialogue + 2 listening clips + 2 writing models + 6 exercises + 2 dialogue_reply contextLines = 55
            self.assertEqual(len(tasks), 55)
            vocab_task = [t for t in tasks if t.audio_id == "vocab_v-densha"][0]
            self.assertEqual(vocab_task.text, "電車")

            async def fake_synth(text: str, voice_name: str, out_path: Path) -> None:
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_bytes(b"ID3" + b"\x00" * 256)

            updated, stats1 = build_lesson_audio(lesson_dict, audio_root=audio_root, synth_func=fake_synth)
            self.assertEqual(stats1["generated"], 55)
            self.assertEqual(stats1["failedCount"], 0)
            self.assertTrue(updated["subtitleAudioPath"].endswith("subtitle.mp3"))
            self.assertTrue(updated["vocab"][0]["audioPath"].endswith(".mp3"))
            self.assertTrue(updated["grammar"][0]["patternAudioPath"].endswith(".mp3"))
            self.assertTrue(updated["grammar"][0]["demoAudioPath"].endswith(".mp3"))
            self.assertTrue(updated["grammar"][0]["contrast"]["mainExamples"][0]["audioPath"].endswith("_cmain1.mp3"))
            self.assertTrue(updated["grammar"][0]["contrast"]["targetExamples"][1]["audioPath"].endswith("_ctarget2.mp3"))
            self.assertTrue(updated["examples"][0]["audioPath"].endswith(".mp3"))
            self.assertTrue(updated["reading"]["sentences"][0]["audioPath"].endswith(".mp3"))
            self.assertTrue(updated["writingTasks"][0]["modelAudioPath"].endswith(".mp3"))
            reply_ex = [ex for ex in updated["exercises"] if ex["type"] == "dialogue_reply"][0]
            self.assertTrue(reply_ex["contextLines"][0]["audioPath"].endswith("_ctx1.mp3"))
            self.assertTrue(reply_ex["contextLines"][1]["audioPath"].endswith("_ctx2.mp3"))

            # Second run should hit 100% cache
            _, stats2 = build_lesson_audio(lesson_dict, audio_root=audio_root, synth_func=fake_synth)
            self.assertEqual(stats2["generated"], 0)
            self.assertEqual(stats2["cached"], 55)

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

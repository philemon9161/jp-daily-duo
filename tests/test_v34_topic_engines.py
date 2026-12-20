"""Unit tests for jp_daily_duo v3.4 six-day topic engines, tiered catalogs, and per-tier topics."""

from __future__ import annotations

import copy
import json
import tempfile
import unittest
from pathlib import Path

from pipeline.build_site_data import build_site_data
from pipeline.config import (
    DRAMA_ANIME_CATALOG_PATH,
    LIFE_FALLBACK_CATALOG_PATH,
    PROJECT_ROOT,
    RSS_SOURCES_PATH,
    WORK_TRAVEL_CATALOG_PATH,
)
from pipeline.fetch_candidates import (
    fetch_daily_candidates,
    is_excluded_headline,
    load_social_inbox,
    load_tiered_catalog_recommendations,
    resolve_active_subtopic,
)
from pipeline.schemas import DailyLesson
from pipeline.tts_builder import build_lesson_audio, collect_audio_tasks
from pipeline.validator import validate_lesson_dict
from tests.test_schemas_and_validator import make_valid_v3_lesson


class TestV34TopicEngines(unittest.TestCase):
    def test_catalogs_meet_30_30_12_specifications(self) -> None:
        drama = json.loads(DRAMA_ANIME_CATALOG_PATH.read_text(encoding="utf-8"))
        self.assertEqual(len(drama["items"]), 30)
        drama_tiers = {"beginner": 0, "intermediate": 0, "advanced": 0}
        for item in drama["items"]:
            drama_tiers[item["tier"]] += 1
            self.assertIn(item["type"], ("drama", "anime"))
            self.assertTrue(item["titleZh"] and item["titleJa"])
            self.assertTrue(item["typicalScenes"] and item["speechStyle"] and item["focusExpressions"])
        self.assertEqual(drama_tiers, {"beginner": 10, "intermediate": 10, "advanced": 10})

        wt = json.loads(WORK_TRAVEL_CATALOG_PATH.read_text(encoding="utf-8"))
        self.assertEqual(len(wt["items"]), 30)
        wt_counts: dict[tuple[str, str], int] = {}
        for item in wt["items"]:
            key = (item["subTopic"], item["tier"])
            wt_counts[key] = wt_counts.get(key, 0) + 1
        for sub in ("travel", "work"):
            for tier in ("beginner", "intermediate", "advanced"):
                self.assertEqual(wt_counts.get((sub, tier)), 5, msg=f"Expected 5 items for {(sub, tier)}")

        life_fb = json.loads(LIFE_FALLBACK_CATALOG_PATH.read_text(encoding="utf-8"))
        self.assertEqual(len(life_fb["items"]), 12)
        self.assertEqual(len(life_fb["aspects"]), 4)

    def test_rss_sources_cleaned_and_subtopics_grouped(self) -> None:
        cfg = json.loads(RSS_SOURCES_PATH.read_text(encoding="utf-8"))
        cats = cfg["categories"]
        # CNN removed across life/social/culture/med_tech
        for c in ("life", "social", "culture", "med_tech"):
            ids = {s["id"] for s in cats[c]}
            self.assertNotIn("cnn_jp", ids, msg=f"cnn_jp should be removed from {c}")
        # work_travel split into travel / work and TRAICY/BBC/Asahi business removed
        wt_ids = {s["id"] for s in cats["work_travel"]}
        self.assertNotIn("traicy_travel", wt_ids)
        self.assertNotIn("bbc_japan", wt_ids)
        self.assertNotIn("asahi_business", wt_ids)
        wt_subs = {s.get("subTopic") for s in cats["work_travel"]}
        self.assertEqual(wt_subs, {"travel", "work"})
        # med_tech split into health / tech
        mt_subs = {s.get("subTopic") for s in cats["med_tech"]}
        self.assertEqual(mt_subs, {"health", "tech"})
        # culture cleaned & enriched
        cul_ids = {s["id"] for s in cats["culture"]}
        for removed in ("mainichi_flash", "yomiuri_top", "toyokeizai", "bbc_japan"):
            self.assertNotIn(removed, cul_ids)
        for added in ("nippon_ja", "waraku_web", "cinra"):
            self.assertIn(added, cul_ids)
        # social enriched with JP SNS curated media
        soc_ids = {s["id"] for s in cats["social"]}
        for added in ("grapee", "otonanswer", "otakuma"):
            self.assertIn(added, soc_ids)

    def test_biweekly_subtopic_rotation_and_category_noise_filters(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            hist_path = Path(tmp) / "history_topics.json"
            # 2026-12-15 is ISO week 51 (odd) -> travel / health
            self.assertEqual(resolve_active_subtopic("work_travel", "2026-12-15", history_path=hist_path), "travel")
            self.assertEqual(resolve_active_subtopic("med_tech", "2026-12-18", history_path=hist_path), "health")
            # 2026-12-22 is ISO week 52 (even) -> work / tech
            self.assertEqual(resolve_active_subtopic("work_travel", "2026-12-22", history_path=hist_path), "work")
            self.assertEqual(resolve_active_subtopic("med_tech", "2026-12-25", history_path=hist_path), "tech")

            # History flip overrides parity when previous entry exists
            hist_path.write_text(
                json.dumps(
                    {
                        "schemaVersion": "3.2",
                        "updatedAt": "2026-12-15T12:00:00+08:00",
                        "entries": [
                            {
                                "date": "2026-12-15",
                                "week": "2026-W51",
                                "categoryCode": "work_travel",
                                "titleZh": "上週職場測試",
                                "subtitleJa": "テスト",
                                "titleKey": "テスト",
                                "urls": [],
                                "subTopic": "work",
                            }
                        ],
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
            self.assertEqual(resolve_active_subtopic("work_travel", "2026-12-22", history_path=hist_path), "travel")

        # Category-specific noise filters
        self.assertTrue(is_excluded_headline("第3四半期決算で純利益20%増", category_code="work_travel"))
        self.assertTrue(is_excluded_headline("Amazonセールでお買い得PCまとめ", category_code="med_tech"))
        self.assertTrue(is_excluded_headline("人気俳優の熱愛報道でSNS炎上", category_code="social"))
        self.assertFalse(is_excluded_headline("新幹線の指定席変更がスマホで簡単に", category_code="work_travel"))

    def test_tiered_catalog_avoids_recently_used_and_enriches_candidates(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            hist_da = Path(tmp) / "history_drama_anime.json"
            hist_da.write_text(
                json.dumps(
                    {
                        "schemaVersion": "3.2",
                        "entries": [
                            {"date": "2026-12-12", "catalogIds": ["da-beg-01", "da-int-01", "da-adv-01"]}
                        ],
                    }
                ),
                encoding="utf-8",
            )
            rec = load_tiered_catalog_recommendations(
                catalog_path=DRAMA_ANIME_CATALOG_PATH,
                history_path=hist_da,
                target_date_str="2026-12-19",
                per_tier=3,
            )
            for tier, excluded_id in (("beginner", "da-beg-01"), ("intermediate", "da-int-01"), ("advanced", "da-adv-01")):
                picked_ids = [it["id"] for it in rec["recommendedByTier"][tier]]
                self.assertEqual(len(picked_ids), 3)
                self.assertNotIn(excluded_id, picked_ids)

            inbox_path = Path(tmp) / "social_inbox.json"
            inbox_path.write_text(
                json.dumps(
                    {
                        "items": [
                            {"id": "in-1", "topicZh": "已用話題", "used": True},
                            {"id": "in-2", "topicZh": "電車禮儀討論", "used": False},
                        ]
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
            unused = load_social_inbox(inbox_path)
            self.assertEqual([x["id"] for x in unused], ["in-2"])

        # Offline mock enrichment checks for culture, drama_anime, work_travel, life
        cul_res = fetch_daily_candidates(target_date_str="2026-12-17", category_override="culture", offline_mock=True)
        self.assertEqual(cul_res["seasonalGuide"]["month"], 12)
        self.assertIn("忘年会", cul_res["seasonalGuide"]["motifs"])

        da_res = fetch_daily_candidates(target_date_str="2026-12-19", category_override="drama_anime", offline_mock=True)
        self.assertTrue(da_res["perTierTopicMode"])
        self.assertIn("recommendedByTier", da_res["catalogRecommendations"])

        lf_res = fetch_daily_candidates(target_date_str="2026-12-21", category_override="life", offline_mock=True)
        self.assertEqual(len(lf_res["lifeContext"]["fallbackItems"]), 12)

    def test_per_tier_topic_schema_tts_and_build_rotation_history(self) -> None:
        base = make_valid_v3_lesson(date_str="2026-12-19", week_str="2026-W51", weekday=5)
        base["schemaVersion"] = "3.2"
        base["categoryCode"] = "drama_anime"
        base["categoryName"] = "日劇動漫"
        base["selectionMode"] = "catalog"
        base["sources"] = []

        # Trim v3.0 10-vocab fixture to v3.2 compact bounds (8 vocab, 3 grammar, 8 examples) for tier validation
        def make_tier(diff: str, jlpt_override: str, title_zh: str, sub_ja: str, cid: str) -> dict:
            t = copy.deepcopy(base)
            t["vocab"] = t["vocab"][:8]
            t["grammar"] = t["grammar"][:3]
            t["examples"] = t["examples"][:8]
            # Keep exampleIds/vocabIds/grammarIds in bounds
            valid_v = {v["id"] for v in t["vocab"]}
            valid_g = {g["id"] for g in t["grammar"]}
            valid_e = {e["id"] for e in t["examples"]}
            for v in t["vocab"]:
                v["level"] = jlpt_override
                v["exampleIds"] = [eid for eid in v["exampleIds"] if eid in valid_e] or ["E01"]
            for g in t["grammar"]:
                g["level"] = jlpt_override
                g["exampleIds"] = [eid for eid in g["exampleIds"] if eid in valid_e] or ["E01"]
                if g.get("contrast"):
                    g["contrast"]["mainExamples"] = [
                        {"ja": "電車が混むので、早く出ます。", "kana": "でんしゃがこむので、はやくでます。", "ruby": "電《でん》車《しゃ》が混《こ》むので、早《はや》く出《で》ます。", "zh": "因為電車會擠，我早點出門。"},
                        {"ja": "雨が降るので、傘を持ちます。", "kana": "あめがふるので、かさをもちます。", "ruby": "雨《あめ》が降《ふ》るので、傘《かさ》を持《も》ちます。", "zh": "因為會下雨，我帶著傘。"},
                    ]
                    g["contrast"]["targetExamples"] = [
                        {"ja": "危ないから、走らないでください。", "kana": "あぶないから、はしらないでください。", "ruby": "危《あぶ》ないから、走《はし》らないでください。", "zh": "因為危險，請不要跑。"},
                        {"ja": "もう遅いから、帰りましょう。", "kana": "もうおそいから、かえりましょう。", "ruby": "もう遅《おそ》いから、帰《かえ》りましょう。", "zh": "因為很晚了，回去吧。"},
                    ]
            for e in t["examples"]:
                e["level"] = jlpt_override
                e["vocabIds"] = [vid for vid in e["vocabIds"] if vid in valid_v] or ["v-densha"]
                e["grammarIds"] = [gid for gid in e["grammarIds"] if gid in valid_g]
            for s in t["reading"]["sentences"]:
                s["highlightVocabIds"] = [vid for vid in s["highlightVocabIds"] if vid in valid_v]
            for rq in t["reading"]["questions"]:
                rq["level"] = jlpt_override
                rq["promptJa"] = "短文の内容に合うものはどれですか。"
                rq["promptRuby"] = "短《たん》文《ぶん》の内《ない》容《よう》に合《あ》うものはどれですか。"
                rq["optionsJa"] = ["少し早く出る", "切符を毎回買う", "電車に乗らない", "昼に出かける"]
                rq["optionsRuby"] = ["少《すこ》し早《はや》く出《で》る", "切《きっ》符《ぷ》を毎《まい》回《かい》買《か》う", "電《でん》車《しゃ》に乗《の》らない", "昼《ひる》に出《で》かける"]
                rq["answerJa"] = "少し早く出る"
                rq["linkedIds"] = ["v-densha"]
            for lt in t["listeningTasks"]:
                lt["level"] = jlpt_override
                lt["linkedIds"] = ["v-densha"]
                if lt["type"] == "dialogue_comprehension":
                    lt["promptJa"] = "会話の内容として正しいものはどれですか。"
                    lt["promptRuby"] = "会《かい》話《わ》の内《ない》容《よう》として正《ただ》しいものはどれですか。"
                    lt["optionsJa"] = ["便利だから", "安いから", "人が多いから", "コーヒーを買うから"]
                    lt["optionsRuby"] = ["便《べん》利《り》だから", "安《やす》いから", "人《ひと》が多《おお》いから", "コーヒーを買《か》うから"]
                    lt["answerJa"] = "便利だから"
            for wt in t["writingTasks"]:
                wt["level"] = jlpt_override
                wt["targetGrammarId"] = "g-node"
                wt["requiredVocabIds"] = ["v-densha"]
                wt["linkedIds"] = ["v-densha"]
                wt["fillPromptJa"] = "電車が（　　）ので、（　　）出ます。"
                wt["fillBlanks"] = [["混む", "こむ"], ["早く", "はやく"]]
            for ex in t["exercises"]:
                ex["level"] = jlpt_override
                ex["linkedIds"] = ["v-densha"]
            return {
                "difficulty": diff,
                "titleZh": title_zh,
                "subtitleJa": sub_ja,
                "backgroundZh": "本級以代表作品的日常場景改寫原創生活對話，幫助學習者掌握自然語氣。",
                "featuredWork": {
                    "catalogId": cid,
                    "kind": "anime",
                    "titleZh": title_zh,
                    "titleJa": sub_ja,
                    "speechStyle": "自然生活對話風格",
                    "watchNoteZh": "追劇時可留意句尾語氣與日常寒暄表現。",
                },
                "canDoZh": "能用本級作品風格的自然生活日語進行互動。",
                "vocab": t["vocab"],
                "grammar": t["grammar"],
                "examples": t["examples"],
                "reading": t["reading"],
                "dialogue": t["dialogue"],
                "listeningTasks": t["listeningTasks"],
                "writingTasks": t["writingTasks"],
                "exercises": t["exercises"],
            }

        tier_beg = make_tier("beginner", "N5", "白熊咖啡廳點餐日常", "カフェでおすすめを聞く", "da-beg-01")
        tier_int = make_tier("intermediate", "N4", "搖曳露營行前準備", "冬のキャンプの準備をする", "da-int-01")
        tier_adv = make_tier("advanced", "N3", "躍動青春的人際距離", "新生活での人との距離感", "da-adv-01")

        # Sync root with intermediate
        lesson_dict = {
            **base,
            "difficulty": "intermediate",
            "titleZh": tier_int["titleZh"],
            "subtitleJa": tier_int["subtitleJa"],
            "backgroundZh": tier_int["backgroundZh"],
            "featuredWork": tier_int["featuredWork"],
            "canDoZh": tier_int["canDoZh"],
            "vocab": tier_int["vocab"],
            "grammar": tier_int["grammar"],
            "examples": tier_int["examples"],
            "reading": tier_int["reading"],
            "dialogue": tier_int["dialogue"],
            "listeningTasks": tier_int["listeningTasks"],
            "writingTasks": tier_int["writingTasks"],
            "exercises": tier_int["exercises"],
            "tiers": {
                "beginner": tier_beg,
                "intermediate": tier_int,
                "advanced": tier_adv,
            },
        }

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            report = validate_lesson_dict(
                lesson_dict,
                history_vocab_path=root / "none_vocab.json",
                history_grammar_path=root / "none_grammar.json",
            )
            self.assertTrue(report.valid, msg=f"Per-tier drama_anime lesson failed validation: {report.hard_errors}")

            audio_root = root / "audio"
            lesson_obj = DailyLesson.model_validate(lesson_dict)
            tasks = collect_audio_tasks(lesson_obj, audio_root=audio_root)
            task_ids = {t.audio_id for t in tasks}
            self.assertIn("subtitle", task_ids)
            self.assertIn("beg_subtitle", task_ids)
            self.assertIn("adv_subtitle", task_ids)

            async def fake_synth(text: str, voice_name: str, out_path: Path) -> None:
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_bytes(b"ID3" + b"\x00" * 256)

            updated, stats = build_lesson_audio(lesson_dict, audio_root=audio_root, synth_func=fake_synth)
            self.assertEqual(stats["failedCount"], 0)
            self.assertTrue(updated["tiers"]["beginner"]["subtitleAudioPath"].endswith("beg_subtitle.mp3"))
            self.assertTrue(updated["tiers"]["intermediate"]["subtitleAudioPath"].endswith("subtitle.mp3"))
            self.assertTrue(updated["tiers"]["advanced"]["subtitleAudioPath"].endswith("adv_subtitle.mp3"))

            raw_dir = root / "raw"
            data_dir = root / "data"
            raw_dir.mkdir(parents=True, exist_ok=True)
            (raw_dir / "2026-12-19.json").write_text(json.dumps(updated, ensure_ascii=False), encoding="utf-8")
            build_site_data(raw_dir=raw_dir, data_dir=data_dir, index_html_path=None)

            hist_da = json.loads((data_dir / "history_drama_anime.json").read_text(encoding="utf-8"))
            self.assertEqual(len(hist_da["entries"]), 1)
            self.assertEqual(set(hist_da["entries"][0]["catalogIds"]), {"da-beg-01", "da-int-01", "da-adv-01"})

        # Check frontend wiring for featuredWork & per-tier topic resolution
        app_js = (PROJECT_ROOT / "js" / "app.js").read_text(encoding="utf-8")
        self.assertIn("featured-work-box", app_js)
        self.assertIn("resolvedFeaturedWork", app_js)
        self.assertIn("_hasPerTierTopic", app_js)


if __name__ == "__main__":
    unittest.main()

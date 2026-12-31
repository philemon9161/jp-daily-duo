"""Regression tests for 歌謠日語 (songs/) dual-voice TTS, JLPT tiering, day-end auto-stop, and MP3/LRC status."""

from __future__ import annotations

import json
import re
import unittest
from pathlib import Path

from pipeline.config import PROJECT_ROOT

SONGS_DIR = PROJECT_ROOT / "songs"


class TestSongsFeatures(unittest.TestCase):
    def test_index_html_has_no_voice_toggle_and_keeps_data_media_csp(self) -> None:
        html = (SONGS_DIR / "index.html").read_text(encoding="utf-8")
        self.assertNotIn('id="toggle-voice-btn"', html)
        self.assertNotIn('id="voice-state-badge"', html)
        self.assertIn("media-src 'self' blob: data:", html)

    def test_dual_voice_manifest_and_audio_files_exist(self) -> None:
        manifest_js = (SONGS_DIR / "songs_audio_manifest.js").read_text(encoding="utf-8")
        self.assertIn("window.SONGS_AUDIO_MANIFEST =", manifest_js)
        self.assertIn("window.SONGS_AUDIO_VOICES =", manifest_js)

        m = re.search(r"window\.SONGS_AUDIO_VOICES\s*=\s*(\{.*\});\s*$", manifest_js, re.S)
        self.assertIsNotNone(m, msg="Could not parse SONGS_AUDIO_VOICES JSON")
        voices = json.loads(m.group(1))
        self.assertEqual(set(voices.keys()), {"nanami", "keita"})
        self.assertGreater(len(voices["nanami"]), 200)
        self.assertEqual(len(voices["nanami"]), len(voices["keita"]))

        for voice_key, mapping in voices.items():
            for rel_path in list(mapping.values())[:20]:
                full = SONGS_DIR / rel_path
                self.assertTrue(full.exists(), msg=f"Missing {voice_key} MP3: {rel_path}")
                self.assertGreater(full.stat().st_size, 200)

    def test_builtin_songs_breakdown_all_have_jlpt_tags(self) -> None:
        js = (SONGS_DIR / "songs_data.js").read_text(encoding="utf-8")
        main_part = js.split("function createBlankTemplate", 1)[0]
        bd_vocab_entries = re.findall(
            r"\{\s*word:\s*'[^']+',\s*reading:\s*'[^']*',\s*pos:\s*'[^']+'[^}]*\}",
            main_part,
        )
        self.assertGreater(len(bd_vocab_entries), 80)
        for entry in bd_vocab_entries:
            self.assertIn("jlpt:", entry, msg=f"Missing jlpt in breakdown vocab: {entry}")

        bd_grammar_entries = re.findall(
            r"\{\s*pattern:\s*'[^']+'[^}]*explanation:\s*'[^']*'\s*\}",
            main_part,
        )
        self.assertGreater(len(bd_grammar_entries), 30)
        for entry in bd_grammar_entries:
            self.assertIn("jlpt:", entry, msg=f"Missing jlpt in breakdown grammar: {entry}")

    def test_player_app_and_store_wire_new_features(self) -> None:
        player_js = (SONGS_DIR / "songs_player.js").read_text(encoding="utf-8")
        for sym in ("setVoice:", "setVoiceForDay:", "getVoice:", "setSongTtsAudio:", "setDayEndStop:", "dayEndStopAt", "preservesPitch"):
            self.assertIn(sym, player_js, msg=f"Missing {sym} in songs_player.js")

        app_js = (SONGS_DIR / "songs_app.js").read_text(encoding="utf-8")
        for sym in (
            "getDayFilteredVocab",
            "getDayFilteredGrammar",
            "初級 (N5)",
            "中級 (N5–N4)",
            "高級 (N4–N3/N2)",
            "setDayEndStop",
            "setVoiceForDay",
            "循環本日段落：",
            "isChallengeDay",
            "openSongChallenge",
            "isMobileDevice",
            'accept=".lrc"',
            "is-local-compact",
            "⚙ 音檔與對時",
            "dayObj.type === 'practice'",
            'data-cmode="grammar"',
            "文法挑戰",
            "已載入 MP3",
            "已匯入 .lrc",
            "lrcMeta",
        ):
            self.assertIn(sym, app_js, msg=f"Missing {sym} in songs_app.js")
        self.assertNotIn("toggle-voice-btn", app_js)
        self.assertNotIn("btn-toggle-single", app_js)

        challenge_js = (SONGS_DIR / "songs_challenge.js").read_text(encoding="utf-8")
        for sym in ("collectGrammarPool", "startGrammarQuiz", "grammar_quiz"):
            self.assertIn(sym, challenge_js, msg=f"Missing {sym} in songs_challenge.js")

        store_js = (SONGS_DIR / "songs_store.js").read_text(encoding="utf-8")
        for sym in (
            "cleaned.ttsAudio",
            "lrcMeta:",
            "reviewGrammarIds:",
            "jlpt: String(v.jlpt",
            "AUDIO_FILES: 'audioFiles'",
            "saveLocalAudio:",
            "getLocalAudio:",
            "deleteLocalAudio:",
            "vocabByLevel",
            "grammarByLevel",
            "connection: String(g.connection",
        ):
            self.assertIn(sym, store_js, msg=f"Missing {sym} in songs_store.js")

    def test_v13_matching_challenge_and_breakdown_upgrades(self) -> None:
        challenge_js = (SONGS_DIR / "songs_challenge.js").read_text(encoding="utf-8")
        for sym in (
            "Math.min(15, pool.length)",
            "const batchSize = 5",
            "preloadAudioKeys",
            "renderBatch",
            "vocabByLevel",
            "220",
        ):
            self.assertIn(sym, challenge_js, msg=f"Missing {sym} in songs_challenge.js")

        player_js = (SONGS_DIR / "songs_player.js").read_text(encoding="utf-8")
        for sym in ("localAudioMap", "preloadAudioKeys:", "getCachedAudio"):
            self.assertIn(sym, player_js, msg=f"Missing {sym} in songs_player.js")

        app_js = (SONGS_DIR / "songs_app.js").read_text(encoding="utf-8")
        for sym in (
            "ensureLocalAudioRestored",
            "vocabByLevel",
            "grammarByLevel",
            "bd-jlpt-badge",
            "bd-grammar-conn",
            "接續",
        ):
            self.assertIn(sym, app_js, msg=f"Missing {sym} in songs_app.js")

        data_js = (SONGS_DIR / "songs_data.js").read_text(encoding="utf-8")
        for sym in ("schemaVersion: '1.3'", "vocabByLevel:", "grammarByLevel:", "connection:"):
            self.assertIn(sym, data_js, msg=f"Missing {sym} in songs_data.js")

    def test_embed_song_tts_mixed_day_mode(self) -> None:
        from songs.embed_song_tts import collect_song_spoken_keys_by_voice

        sample_song = {
            "lyrics": [
                {"id": "L01", "day": 1, "ttsText": "あさ", "breakdown": {"vocab": [{"word": "朝", "reading": "あさ"}]}},
                {"id": "L02", "day": 2, "ttsText": "よる", "breakdown": {"vocab": [{"word": "夜", "reading": "よる"}]}},
            ],
            "days": [
                {
                    "day": 1,
                    "vocab": [],
                    "grammar": [],
                    "vocabByLevel": {
                        "beginner": [{"word": "朝", "reading": "あさ", "examples": [{"jp": "朝ごはんです。"}]}]
                    },
                },
                {
                    "day": 2,
                    "vocab": [],
                    "grammar": [],
                    "grammarByLevel": {
                        "intermediate": [{"pattern": "〜て", "examples": [{"jp": "夜に歩きます。"}]}]
                    },
                },
            ],
        }
        mixed = collect_song_spoken_keys_by_voice(sample_song, mode="mixed-day")
        self.assertIn("あさ", mixed["nanami"])
        self.assertIn("朝ごはんです。", mixed["nanami"])
        self.assertNotIn("朝ごはんです。", mixed["keita"])
        self.assertIn("よる", mixed["keita"])
        self.assertIn("夜に歩きます。", mixed["keita"])
        self.assertNotIn("夜に歩きます。", mixed["nanami"])

    def test_default_toggles_and_modular_pitch_engine(self) -> None:
        html = (SONGS_DIR / "index.html").read_text(encoding="utf-8")
        engine_pos = html.find('<script src="songs_pitch_engine.js"></script>')
        player_pos = html.find('<script src="songs_player.js"></script>')
        self.assertGreater(engine_pos, 0, msg="songs_pitch_engine.js script tag missing in index.html")
        self.assertGreater(player_pos, engine_pos, msg="songs_pitch_engine.js must load before songs_player.js")

        engine_js = (SONGS_DIR / "songs_pitch_engine.js").read_text(encoding="utf-8")
        for sym in (
            "SongsPitchEngine",
            "wsola-soundtouch",
            "registerAdapter:",
            "setActiveAdapter:",
            "createSession:",
            "MIN_SEMITONES",
            "MAX_SEMITONES",
            "clampSemitones:",
        ):
            self.assertIn(sym, engine_js, msg=f"Missing {sym} in songs_pitch_engine.js")

        player_js = (SONGS_DIR / "songs_player.js").read_text(encoding="utf-8")
        for sym in (
            "setPitchSemitones:",
            "getPitchSemitones:",
            "isPitchDecoding:",
            "getDuration:",
            "ensurePitchSession",
            "isPitchShiftActive",
        ):
            self.assertIn(sym, player_js, msg=f"Missing {sym} in songs_player.js")

        store_js = (SONGS_DIR / "songs_store.js").read_text(encoding="utf-8")
        self.assertIn("pitchSemitones: 0", store_js)
        self.assertIn("baseInc.pitchSemitones", store_js)

        app_js = (SONGS_DIR / "songs_app.js").read_text(encoding="utf-8")
        self.assertIn("showStandardJp: true,", app_js)
        self.assertIn("loopEnabled: true,", app_js)
        self.assertIn("state.loopEnabled = true;", app_js)
        self.assertNotIn("state.loopEnabled = false;", app_js)
        for sym in (
            "data-pitch-delta",
            "btn-pitch-reset",
            "pitch-audio-bar",
            "pitch-seek-slider",
            "syncPitchTransportUi",
        ):
            self.assertIn(sym, app_js, msg=f"Missing {sym} in songs_app.js")


if __name__ == "__main__":
    unittest.main()

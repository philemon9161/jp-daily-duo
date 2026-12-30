"""Regression tests for 歌謠日語 (songs/) dual-voice TTS, JLPT tiering, day-end auto-stop, and MP3/LRC status."""

from __future__ import annotations

import json
import re
import unittest
from pathlib import Path

from pipeline.config import PROJECT_ROOT

SONGS_DIR = PROJECT_ROOT / "songs"


class TestSongsFeatures(unittest.TestCase):
    def test_index_html_has_voice_toggle_and_data_media_csp(self) -> None:
        html = (SONGS_DIR / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="toggle-voice-btn"', html)
        self.assertIn('id="voice-state-badge"', html)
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
        for sym in ("setVoice:", "getVoice:", "setSongTtsAudio:", "setDayEndStop:", "dayEndStopAt", "preservesPitch"):
            self.assertIn(sym, player_js, msg=f"Missing {sym} in songs_player.js")

        app_js = (SONGS_DIR / "songs_app.js").read_text(encoding="utf-8")
        for sym in (
            "getDayFilteredVocab",
            "getDayFilteredGrammar",
            "初級 (N5)",
            "中級 (N5–N4)",
            "高級 (N4–N3/N2)",
            "setDayEndStop",
            "已載入 MP3",
            "已匯入 .lrc",
            "lrcMeta",
            "toggle-voice-btn",
        ):
            self.assertIn(sym, app_js, msg=f"Missing {sym} in songs_app.js")

        store_js = (SONGS_DIR / "songs_store.js").read_text(encoding="utf-8")
        for sym in ("cleaned.ttsAudio", "lrcMeta:", "jlpt: String(v.jlpt"):
            self.assertIn(sym, store_js, msg=f"Missing {sym} in songs_store.js")


if __name__ == "__main__":
    unittest.main()

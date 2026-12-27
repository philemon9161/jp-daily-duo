"""Tests for Asia/Taipei dynamic date resolution and Sunday review support."""

from __future__ import annotations

import unittest
from datetime import datetime, timezone

from pipeline.config import resolve_target_date
from pipeline.fetch_candidates import fetch_daily_candidates


class TestDailyScheduleHelpers(unittest.TestCase):
    def test_resolve_target_date_today_and_tomorrow_in_taipei(self) -> None:
        # 2026-12-27 16:30 UTC == 2026-12-28 00:30 Asia/Taipei
        utc_now = datetime(2026, 12, 27, 16, 30, tzinfo=timezone.utc)
        self.assertEqual(resolve_target_date(None, now=utc_now), "2026-12-28")
        self.assertEqual(resolve_target_date("today", now=utc_now), "2026-12-28")
        self.assertEqual(resolve_target_date("TODAY", now=utc_now), "2026-12-28")
        self.assertEqual(resolve_target_date("tomorrow", now=utc_now), "2026-12-29")

    def test_resolve_target_date_year_boundary(self) -> None:
        utc_now = datetime(2026, 12, 31, 13, 0, tzinfo=timezone.utc)  # 21:00 Taipei
        self.assertEqual(resolve_target_date("today", now=utc_now), "2026-12-31")
        self.assertEqual(resolve_target_date("tomorrow", now=utc_now), "2027-01-01")

    def test_resolve_target_date_explicit_and_invalid(self) -> None:
        self.assertEqual(resolve_target_date("2026-12-28"), "2026-12-28")
        with self.assertRaises(ValueError):
            resolve_target_date("2026/12/28")

    def test_sunday_review_mode_candidates(self) -> None:
        # 2026-12-27 is Sunday
        res = fetch_daily_candidates(target_date_str="2026-12-27", offline_mock=True)
        self.assertEqual(res["mode"], "weekly_review_pool")
        self.assertEqual(res["categoryCode"], "review")
        self.assertEqual(res["date"], "2026-12-27")
        self.assertIn("vocabPool", res)
        self.assertIn("grammarPool", res)


if __name__ == "__main__":
    unittest.main()

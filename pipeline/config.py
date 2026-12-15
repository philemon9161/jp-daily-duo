"""Centralized configuration for jp_daily_duo pipeline."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Final

try:
    from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
except ImportError:  # pragma: no cover
    ZoneInfo = None  # type: ignore[assignment]
    ZoneInfoNotFoundError = Exception  # type: ignore[misc,assignment]

# ---------------------------------------------------------------------------
# Paths (strictly relative to repository root)
# ---------------------------------------------------------------------------
PROJECT_ROOT: Final[Path] = Path(__file__).resolve().parent.parent
PIPELINE_DIR: Final[Path] = PROJECT_ROOT / "pipeline"
PROMPTS_DIR: Final[Path] = PIPELINE_DIR / "prompts"
WORK_DIR: Final[Path] = PIPELINE_DIR / "work"
RSS_SOURCES_PATH: Final[Path] = PIPELINE_DIR / "rss_sources.json"

DATA_DIR: Final[Path] = PROJECT_ROOT / "data"
LESSONS_DIR: Final[Path] = DATA_DIR / "lessons"
RAW_LESSONS_DIR: Final[Path] = LESSONS_DIR / "raw"
AUDIO_DIR: Final[Path] = DATA_DIR / "audio"
HISTORY_TOPICS_PATH: Final[Path] = DATA_DIR / "history_topics.json"
INDEX_JS_PATH: Final[Path] = DATA_DIR / "index.js"
VOCAB_BANK_JS_PATH: Final[Path] = DATA_DIR / "vocab_bank.js"
GRAMMAR_BANK_JS_PATH: Final[Path] = DATA_DIR / "grammar_bank.js"
INDEX_HTML_PATH: Final[Path] = PROJECT_ROOT / "index.html"

SCHEMA_VERSION: Final[str] = "2.0"

# ---------------------------------------------------------------------------
# Timezone (Asia/Taipei, UTC+08:00) & date helpers
# ---------------------------------------------------------------------------
def _get_taipei_tz() -> timezone:
    if ZoneInfo is not None:
        try:
            return ZoneInfo("Asia/Taipei")  # type: ignore[return-value]
        except ZoneInfoNotFoundError:
            pass
    return timezone(timedelta(hours=8))


TAIPEI_TZ: Final[timezone] = _get_taipei_tz()
DATE_RE: Final[re.Pattern[str]] = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ISO_WEEK_RE: Final[re.Pattern[str]] = re.compile(r"^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$")


def now_taipei() -> datetime:
    return datetime.now(TAIPEI_TZ)


def iso_now_taipei() -> str:
    return now_taipei().isoformat(timespec="seconds")


def today_taipei_str() -> str:
    return now_taipei().date().isoformat()


def parse_date_str(date_str: str) -> date:
    if not DATE_RE.match(date_str):
        raise ValueError(f"Invalid date format (expected YYYY-MM-DD): {date_str!r}")
    return date.fromisoformat(date_str)


def date_to_iso_week(d: date) -> str:
    iso = d.isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


# ---------------------------------------------------------------------------
# 6+1 Daily Topic Schedule (Monday=0 .. Sunday=6)
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class TopicSpec:
    weekday: int
    code: str
    name: str
    icon: str
    color: str
    description: str
    uses_rss: bool = True


WEEKLY_TOPICS: Final[tuple[TopicSpec, ...]] = (
    TopicSpec(
        weekday=0,
        code="life",
        name="生活消費",
        icon="🛒",
        color="#58CC02",
        description="日本物價、超商超市、消費趨勢與飲食",
    ),
    TopicSpec(
        weekday=1,
        code="work_travel",
        name="職場旅遊",
        icon="🚆",
        color="#1CB0F6",
        description="職場文化、通勤、日本交通與旅遊情境",
    ),
    TopicSpec(
        weekday=2,
        code="social",
        name="社群熱議",
        icon="💬",
        color="#CE82FF",
        description="日本 SNS 熱門話題與網路流行實用表現",
    ),
    TopicSpec(
        weekday=3,
        code="culture",
        name="時事文化",
        icon="⛩️",
        color="#FF9600",
        description="社會時事、季節活動、傳統與現代文化",
    ),
    TopicSpec(
        weekday=4,
        code="med_tech",
        name="醫療科技",
        icon="🧬",
        color="#00CD9C",
        description="健康睡眠、AI、數位服務與生活科技",
    ),
    TopicSpec(
        weekday=5,
        code="drama_anime",
        name="日劇動漫",
        icon="🎬",
        color="#FF4B4B",
        description="作品新聞話題背景＋100% 原創生活對話（嚴禁引用劇中台詞）",
    ),
    TopicSpec(
        weekday=6,
        code="review",
        name="週總複習 Boss 關",
        icon="🏆",
        color="#FFC800",
        description="彙整本週一～六重點生字、文法與新變化題型組合成複習挑戰",
        uses_rss=False,
    ),
)

TOPIC_BY_WEEKDAY: Final[dict[int, TopicSpec]] = {t.weekday: t for t in WEEKLY_TOPICS}
TOPIC_BY_CODE: Final[dict[str, TopicSpec]] = {t.code: t for t in WEEKLY_TOPICS}
CATEGORY_CODES: Final[tuple[str, ...]] = tuple(t.code for t in WEEKLY_TOPICS)
RSS_CATEGORY_CODES: Final[tuple[str, ...]] = tuple(t.code for t in WEEKLY_TOPICS if t.uses_rss)
CATEGORY_CODE_TO_NAME: Final[dict[str, str]] = {t.code: t.name for t in WEEKLY_TOPICS}
CATEGORY_NAME_TO_CODE: Final[dict[str, str]] = {t.name: t.code for t in WEEKLY_TOPICS}


def get_topic_for_date(date_str: str) -> TopicSpec:
    d = parse_date_str(date_str)
    return TOPIC_BY_WEEKDAY[d.weekday()]


def resolve_category_code(value: str) -> str:
    cleaned = value.strip()
    if cleaned in TOPIC_BY_CODE:
        return cleaned
    if cleaned in CATEGORY_NAME_TO_CODE:
        return CATEGORY_NAME_TO_CODE[cleaned]
    raise ValueError(f"Unknown category: {value!r}")


# ---------------------------------------------------------------------------
# JLPT N5-N3 Mixed Difficulty & Lesson Bounds
# ---------------------------------------------------------------------------
ALLOWED_JLPT_LEVELS: Final[tuple[str, ...]] = ("N5", "N4", "N3")

MIN_VOCAB: Final[int] = 6
MAX_VOCAB: Final[int] = 8
MIN_VERB_COLLOCATIONS: Final[int] = 3

MIN_GRAMMAR: Final[int] = 2
MAX_GRAMMAR: Final[int] = 2
MIN_GRAMMAR_CONTRASTS: Final[int] = 1
GRAMMAR_EXAMPLES_COUNT: Final[int] = 2

MIN_DIALOGUE_LINES: Final[int] = 4
MAX_DIALOGUE_LINES: Final[int] = 6

MIN_EXERCISES: Final[int] = 10
MAX_EXERCISES: Final[int] = 12
EXERCISE_TYPE_BOUNDS: Final[dict[str, tuple[int, int]]] = {
    "match_pairs": (1, 2),
    "listening_choice": (2, 2),
    "cloze_choice": (3, 3),
    "word_bank": (2, 3),
    "dialogue_reply": (2, 2),
}

# ---------------------------------------------------------------------------
# RSS & Deduplication Settings
# ---------------------------------------------------------------------------
HISTORY_AVOID_WEEKS: Final[int] = 12
RSS_TIMEOUT_SECONDS: Final[int] = 15
RSS_USER_AGENT: Final[str] = "jp-daily-duo/2.0 (+https://github.com/philemon9161/jp_daily_duo)"

# ---------------------------------------------------------------------------
# edge-tts Voice Settings (Japanese Neural Voices)
# ---------------------------------------------------------------------------
TTS_VOICES: Final[dict[str, str]] = {
    "female": "ja-JP-NanamiNeural",
    "male": "ja-JP-KeitaNeural",
}
DEFAULT_TTS_VOICE: Final[str] = "female"
TTS_RATE: Final[str] = "+0%"
TTS_TIMEOUT_SECONDS: Final[int] = 25

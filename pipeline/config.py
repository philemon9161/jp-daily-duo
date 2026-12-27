"""Centralized configuration for jp_daily_duo v3 pipeline."""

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
DRAMA_ANIME_CATALOG_PATH: Final[Path] = PIPELINE_DIR / "drama_anime_catalog.json"
WORK_TRAVEL_CATALOG_PATH: Final[Path] = PIPELINE_DIR / "work_travel_catalog.json"
LIFE_FALLBACK_CATALOG_PATH: Final[Path] = PIPELINE_DIR / "life_fallback_catalog.json"

DATA_DIR: Final[Path] = PROJECT_ROOT / "data"
LESSONS_DIR: Final[Path] = DATA_DIR / "lessons"
RAW_LESSONS_DIR: Final[Path] = LESSONS_DIR / "raw"
AUDIO_DIR: Final[Path] = DATA_DIR / "audio"

HISTORY_TOPICS_PATH: Final[Path] = DATA_DIR / "history_topics.json"
HISTORY_VOCAB_PATH: Final[Path] = DATA_DIR / "history_vocab.json"
HISTORY_GRAMMAR_PATH: Final[Path] = DATA_DIR / "history_grammar.json"
HISTORY_DRAMA_ANIME_PATH: Final[Path] = DATA_DIR / "history_drama_anime.json"
HISTORY_WORK_TRAVEL_PATH: Final[Path] = DATA_DIR / "history_work_travel.json"
SOCIAL_INBOX_PATH: Final[Path] = DATA_DIR / "social_inbox.json"

GOOGLE_TRENDS_JP_RSS_URL: Final[str] = "https://trends.google.com/trending/rss?geo=JP"

INDEX_JS_PATH: Final[Path] = DATA_DIR / "index.js"
VOCAB_BANK_JS_PATH: Final[Path] = DATA_DIR / "vocab_bank.js"
GRAMMAR_BANK_JS_PATH: Final[Path] = DATA_DIR / "grammar_bank.js"
INDEX_HTML_PATH: Final[Path] = PROJECT_ROOT / "index.html"

SCHEMA_VERSION: Final[str] = "3.2"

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


def resolve_target_date(date_arg: str | None, *, now: datetime | None = None) -> str:
    """Resolve None/'today'/'tomorrow' or explicit 'YYYY-MM-DD' in Asia/Taipei."""
    base_date = (now.astimezone(TAIPEI_TZ) if now is not None else now_taipei()).date()
    if date_arg is None:
        return base_date.isoformat()
    cleaned = str(date_arg).strip()
    lower = cleaned.lower()
    if not lower or lower == "today":
        return base_date.isoformat()
    if lower == "tomorrow":
        return (base_date + timedelta(days=1)).isoformat()
    return parse_date_str(cleaned).isoformat()


def date_to_iso_week(d: date) -> str:
    iso = d.isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


# ---------------------------------------------------------------------------
# 6+1 Daily Topic Schedule (Japanese traditional colors & kanji seals, zero emoji)
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class TopicSpec:
    weekday: int
    code: str
    name: str
    seal: str
    color: str
    description: str
    uses_rss: bool = True


WEEKLY_TOPICS: Final[tuple[TopicSpec, ...]] = (
    TopicSpec(
        weekday=0,
        code="life",
        name="生活消費",
        seal="暮",
        color="#3E6B48",  # 抹茶綠
        description="日本物價、超商超市、飲食與日常消費",
    ),
    TopicSpec(
        weekday=1,
        code="work_travel",
        name="職場旅遊",
        seal="旅",
        color="#1F4E79",  # 藍染
        description="職場溝通、通勤鐵道與日本旅遊情境",
    ),
    TopicSpec(
        weekday=2,
        code="social",
        name="社群熱議",
        seal="話",
        color="#6D4C6B",  # 葡萄鼠
        description="日本社群討論與實用日常口語表現",
    ),
    TopicSpec(
        weekday=3,
        code="culture",
        name="時事文化",
        seal="文",
        color="#B86B27",  # 柿渋
        description="社會時事、季節風物與現代日本文化",
    ),
    TopicSpec(
        weekday=4,
        code="med_tech",
        name="醫療科技",
        seal="技",
        color="#2E6F73",  # 納戶
        description="健康睡眠、數位服務與生活科技應用",
    ),
    TopicSpec(
        weekday=5,
        code="drama_anime",
        name="日劇動漫",
        seal="劇",
        color="#A63D33",  # 茜色
        description="作品新聞話題背景與 100% 原創生活對話（不引用台詞）",
    ),
    TopicSpec(
        weekday=6,
        code="review",
        name="週總複習",
        seal="復",
        color="#C44536",  # 朱紅
        description="彙整本週一至六重點生字、文法與易錯點進行綜合複習",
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
# JLPT N5-N3 Difficulty Tiers & v3.2 Multi-Tier Daily Lesson Bounds
# ---------------------------------------------------------------------------
ALLOWED_JLPT_LEVELS: Final[tuple[str, ...]] = ("N5", "N4", "N3", "N2")
DIFFICULTY_ORDER: Final[tuple[str, ...]] = ("beginner", "intermediate", "advanced")

DIFFICULTY_SPECS: Final[dict[str, dict[str, object]]] = {
    "beginner": {
        "code": "beginner",
        "label": "初級",
        "jlpt": ("N5",),
        "description": "基礎日常生字、簡明短句與生活對話（N5）",
    },
    "intermediate": {
        "code": "intermediate",
        "label": "中級",
        "jlpt": ("N5", "N4"),
        "description": "實務生活與職場時事應用（N5–N4）",
    },
    "advanced": {
        "code": "advanced",
        "label": "高級",
        "jlpt": ("N5", "N4", "N3"),
        "description": "新聞書面表現、進階文法與自然複句（N5–N3）",
    },
}
DEFAULT_DIFFICULTY: Final[str] = "intermediate"

MIN_VOCAB: Final[int] = 6
MAX_VOCAB: Final[int] = 9
TARGET_VOCAB: Final[int] = 8
MIN_VERB_COLLOCATIONS: Final[int] = 2

MIN_GRAMMAR: Final[int] = 2
MAX_GRAMMAR: Final[int] = 3
TARGET_GRAMMAR: Final[int] = 3
MIN_CORE_GRAMMAR: Final[int] = 1
MIN_GRAMMAR_CONTRASTS: Final[int] = 1

MIN_EXAMPLES: Final[int] = 6
MAX_EXAMPLES: Final[int] = 9
TARGET_EXAMPLES: Final[int] = 8

MIN_READING_SENTENCES: Final[int] = 4
MAX_READING_SENTENCES: Final[int] = 6
READING_QUESTIONS_COUNT: Final[int] = 2

MIN_DIALOGUE_LINES: Final[int] = 4
MAX_DIALOGUE_LINES: Final[int] = 6

MIN_LISTENING_TASKS: Final[int] = 3
MAX_LISTENING_TASKS: Final[int] = 6
LISTENING_TYPE_BOUNDS: Final[dict[str, tuple[int, int]]] = {
    "dialogue_comprehension": (1, 2),
    "listening_cloze": (1, 2),
    "audio_word_bank": (1, 2),
}

MIN_WRITING_TASKS: Final[int] = 2
MAX_WRITING_TASKS: Final[int] = 3
MIN_WRITING_BLANKS: Final[int] = 2
MAX_WRITING_BLANKS: Final[int] = 3

MIN_EXERCISES: Final[int] = 5
MAX_EXERCISES: Final[int] = 10
EXERCISE_TYPE_BOUNDS: Final[dict[str, tuple[int, int]]] = {
    "match_pairs": (1, 2),
    "cloze_choice": (2, 3),
    "word_bank": (1, 3),
    "dialogue_reply": (1, 2),
}

# ---------------------------------------------------------------------------
# RSS & Deduplication Settings
# ---------------------------------------------------------------------------
HISTORY_AVOID_WEEKS: Final[int] = 12
VOCAB_DEDUP_DAYS: Final[int] = 365
GRAMMAR_DEDUP_DAYS: Final[int] = 60

RSS_TIMEOUT_SECONDS: Final[int] = 15
RSS_USER_AGENT: Final[str] = "jp-daily-duo/3.0 (+https://github.com/philemon9161/jp-daily-duo)"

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

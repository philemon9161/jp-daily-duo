"""Fetch daily Japanese RSS candidates (or Sunday weekly review pool) with:
- 12-week RSS topic deduplication
- 365-day vocabulary avoid-list injection
- 60-day grammar avoid-list injection

Uses Python standard library only (urllib.request + xml.etree.ElementTree).
"""

from __future__ import annotations

import argparse
import email.utils
import hashlib
import html
import json
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Callable, Sequence

_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from pipeline.config import (
    CATEGORY_CODE_TO_NAME,
    DRAMA_ANIME_CATALOG_PATH,
    GOOGLE_TRENDS_JP_RSS_URL,
    GRAMMAR_DEDUP_DAYS,
    HISTORY_AVOID_WEEKS,
    HISTORY_DRAMA_ANIME_PATH,
    HISTORY_GRAMMAR_PATH,
    HISTORY_TOPICS_PATH,
    HISTORY_VOCAB_PATH,
    HISTORY_WORK_TRAVEL_PATH,
    LIFE_FALLBACK_CATALOG_PATH,
    RAW_LESSONS_DIR,
    RSS_SOURCES_PATH,
    RSS_TIMEOUT_SECONDS,
    RSS_USER_AGENT,
    SCHEMA_VERSION,
    SOCIAL_INBOX_PATH,
    TAIPEI_TZ,
    TOPIC_BY_CODE,
    VOCAB_DEDUP_DAYS,
    WORK_DIR,
    WORK_TRAVEL_CATALOG_PATH,
    date_to_iso_week,
    get_topic_for_date,
    iso_now_taipei,
    parse_date_str,
    resolve_category_code,
    resolve_target_date,
    today_taipei_str,
)
from pipeline.schemas import (
    CandidateItem,
    HistoryGrammarFile,
    HistoryTopicsFile,
    HistoryVocabFile,
    validate_http_url,
)

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_WS_RE = re.compile(r"\s+")
_XML_ENCODING_RE = re.compile(
    rb'<\?xml[^>]+encoding\s*=\s*["\']([^"\']+)["\']', re.IGNORECASE
)
_ATOM_NS = "{http://www.w3.org/2005/Atom}"
_RSS1_NS = "{http://purl.org/rss/1.0/}"
_DC_NS = "{http://purl.org/dc/elements/1.1/}"

NEGATIVE_JA_KEYWORDS: tuple[str, ...] = (
    "殺害",
    "殺人",
    "死体",
    "遺体",
    "死亡",
    "重体",
    "逮捕",
    "送検",
    "書類送検",
    "容疑者",
    "容疑で",
    "起訴",
    "求刑",
    "懲役",
    "判決",
    "暴行",
    "傷害",
    "強盗",
    "詐欺",
    "横領",
    "わいせつ",
    "不同意性交",
    "ひき逃げ",
    "墜落",
    "自殺",
    "銃撃",
    "放火",
    "ミサイル",
    "核実験",
    "空爆",
    "与野党",
    "内閣支持率",
    "政党支持率",
    "裏金",
    "政治資金",
    "不倫",
    "謝罪会見",
    "懲戒免職",
    "強制捜査",
    "家宅捜索",
)
_NEGATIVE_EN_RE = re.compile(
    r"\b(murder|murdered|homicide|manslaughter|killed|massacre|shooting|"
    r"airstrike|airstrikes|indicted|arrested|convicted|sentenced|"
    r"sexual assault|rape|suicide|genocide)\b",
    re.IGNORECASE,
)

DEFAULT_TIER_WEIGHTS: dict[str, float] = {
    "jp_main": 0.70,
    "intl_jp": 0.20,
    "intl_en": 0.10,
}

# Category-specific noise keywords (promo spam, corporate earnings, hard IT exploits, gossip)
CATEGORY_NOISE_JA: dict[str, tuple[str, ...]] = {
    "work_travel": (
        "決算",
        "純利益",
        "営業利益",
        "増益",
        "減益",
        "株価",
        "株主総会",
        "為替",
        "人事異動",
        "代表取締役",
        "社長交代",
        "タイムセール",
        "ポイント還元",
        "マイル還元",
        "キャンペーン実施",
        "割引クーポン",
        "新規オープン記念セール",
    ),
    "life": (
        "決算",
        "純利益",
        "営業利益",
        "増益",
        "減益",
        "株価",
        "為替",
        "株主総会",
        "お買い得",
        "タイムセール",
        "半額セール",
        "ポイント還元",
    ),
    "med_tech": (
        "お買い得",
        "タイムセール",
        "割引クーポン",
        "半額セール",
        "アマゾンセール",
        "Amazonセール",
        "脆弱性",
        "ゼロデイ",
        "ランサムウェア",
        "ファームウェア更新",
        "決算",
        "株価",
        "サプライチェーン",
    ),
    "culture": (
        "決算",
        "株価",
        "為替",
        "株主総会",
        "衆院選",
        "参院選",
        "総裁選",
        "国会答弁",
    ),
    "social": (
        "タイムセール",
        "お買い得",
        "割引クーポン",
        "炎上",
        "熱愛",
        "破局",
        "離婚",
        "文春",
    ),
    "drama_anime": (
        "熱愛",
        "破局",
        "離婚",
        "文春",
        "炎上",
        "コンプラ違反",
        "契約解除",
    ),
}

# Bi-weekly alternating sub-topics: odd ISO week -> first, even ISO week -> second (or flip from last entry)
SUBTOPIC_PAIRS: dict[str, tuple[str, str]] = {
    "work_travel": ("travel", "work"),
    "med_tech": ("health", "tech"),
}

# Monthly Japanese seasonal motifs (季節風物詩) injected for Thursday "culture"
JAPAN_SEASONAL_MOTIFS: dict[int, dict[str, Any]] = {
    1: {"seasonZh": "仲冬・正月", "motifs": ["初詣（はつもうで）", "おせち料理", "年賀状", "七草がゆ", "成人式", "箱根駅伝"]},
    2: {"seasonZh": "晚冬・早春", "motifs": ["節分・恵方巻", "梅まつり", "バレンタイン", "さっぽろ雪まつり", "受験シーズン"]},
    3: {"seasonZh": "初春・送別", "motifs": ["ひな祭り", "卒業式", "ホワイトデー", "春分・お彼岸", "桜開花予想", "引っ越し"]},
    4: {"seasonZh": "仲春・新生活", "motifs": ["お花見・夜桜", "入学式・入社式", "新生活準備", "春野菜・たけのこ"]},
    5: {"seasonZh": "晚春・新綠", "motifs": ["ゴールデンウィーク", "こどもの日・こいのぼり", "新茶", "母の日", "五月病対策"]},
    6: {"seasonZh": "梅雨・初夏", "motifs": ["梅雨の暮らし", "あじさい（紫陽花）", "衣替え", "父の日", "和菓子の日・水無月"]},
    7: {"seasonZh": "盛夏・祭典", "motifs": ["七夕", "夏祭り・盆踊り", "花火大会", "土用の丑の日", "風鈴・うちわ", "お中元"]},
    8: {"seasonZh": "盛夏・お盆", "motifs": ["お盆・帰省", "夏休み・自由研究", "かき氷・そうめん", "甲子園", "残暑見舞い"]},
    9: {"seasonZh": "初秋・賞月", "motifs": ["お月見（十五夜）", "防災の日", "敬老の日", "彼岸花", "秋の味覚（さんま・梨）"]},
    10: {"seasonZh": "仲秋・藝文", "motifs": ["読書の秋・芸術の秋", "運動会", "紅葉狩り（北部）", "ハロウィン", "新米"]},
    11: {"seasonZh": "晚秋・紅葉", "motifs": ["紅葉ライトアップ", "七五三", "文化の日・博物館", "ボジョレー・新そば", "勤労感謝の日"]},
    12: {"seasonZh": "初冬・歲末", "motifs": ["忘年会", "イルミネーション", "冬至・ゆず湯", "大掃除", "クリスマスケーキ", "年越しそば・おせち準備"]},
}

HttpFetcher = Callable[[str, int], bytes]


def is_excluded_headline(title: str, summary: str = "", category_code: str | None = None) -> bool:
    """Return True if a candidate is crime/death/scandal/hard-politics or category-specific noise."""
    haystack = f"{title} {summary[:160]}"
    for kw in NEGATIVE_JA_KEYWORDS:
        if kw in haystack:
            return True
    if _NEGATIVE_EN_RE.search(haystack):
        return True
    if category_code and category_code in CATEGORY_NOISE_JA:
        for kw in CATEGORY_NOISE_JA[category_code]:
            if kw in haystack:
                return True
    return False


def resolve_active_subtopic(
    category_code: str,
    target_date_str: str,
    *,
    history_path: Path = HISTORY_TOPICS_PATH,
    subtopic_override: str | None = None,
) -> str | None:
    """Determine active bi-weekly subTopic for work_travel (travel/work) or med_tech (health/tech)."""
    pair = SUBTOPIC_PAIRS.get(category_code)
    if not pair:
        return None
    if subtopic_override and subtopic_override in pair:
        return subtopic_override

    target_d = parse_date_str(target_date_str)
    # Check most recent historical entry for this category before target_date
    if history_path.exists():
        try:
            hist = HistoryTopicsFile.model_validate(json.loads(history_path.read_text(encoding="utf-8")))
            prior = [
                e for e in hist.entries
                if e.categoryCode == category_code and e.date < target_date_str and e.subTopic in pair
            ]
            if prior:
                prior.sort(key=lambda x: x.date, reverse=True)
                last_sub = prior[0].subTopic
                return pair[1] if last_sub == pair[0] else pair[0]
        except Exception:
            pass

    # Fallback: ISO week parity (odd -> pair[0], even -> pair[1])
    iso_week_num = target_d.isocalendar().week
    return pair[0] if iso_week_num % 2 == 1 else pair[1]


def _load_recent_catalog_ids(history_path: Path, target_date_str: str, keep_recent: int = 8) -> list[str]:
    if not history_path.exists():
        return []
    try:
        data = json.loads(history_path.read_text(encoding="utf-8"))
        entries = [e for e in data.get("entries", []) if str(e.get("date", "")) < target_date_str]
        entries.sort(key=lambda x: str(x.get("date", "")), reverse=True)
        used: list[str] = []
        for e in entries[:keep_recent]:
            for cid in e.get("catalogIds", []):
                if cid and cid not in used:
                    used.append(cid)
        return used
    except Exception:
        return []


def load_tiered_catalog_recommendations(
    *,
    catalog_path: Path,
    history_path: Path,
    target_date_str: str,
    subtopic: str | None = None,
    per_tier: int = 3,
) -> dict[str, Any]:
    """Generic tiered catalog loader shared by Saturday drama_anime & Tuesday work_travel."""
    if not catalog_path.exists():
        return {}
    try:
        catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    except Exception:
        return {}

    items = catalog.get("items", [])
    if subtopic:
        items = [it for it in items if it.get("subTopic") == subtopic]

    recent_used = _load_recent_catalog_ids(history_path, target_date_str)
    recent_set = set(recent_used)

    # Deterministic weekly rotation offset so repeated runs without history still spread smoothly
    iso_week_num = parse_date_str(target_date_str).isocalendar().week
    by_tier: dict[str, list[dict[str, Any]]] = {}
    for tier in ("beginner", "intermediate", "advanced"):
        tier_items = [it for it in items if it.get("tier") == tier]
        fresh = [it for it in tier_items if it.get("id") not in recent_set]
        pool = fresh if fresh else tier_items
        if pool:
            shift = iso_week_num % len(pool)
            rotated = pool[shift:] + pool[:shift]
            by_tier[tier] = rotated[:per_tier]
        else:
            by_tier[tier] = []

    return {
        "catalogPath": catalog_path.name,
        "subTopic": subtopic,
        "recentlyUsedIds": recent_used,
        "recommendedByTier": by_tier,
    }


def load_life_context(
    target_date_str: str,
    *,
    history_path: Path = HISTORY_TOPICS_PATH,
    fallback_catalog_path: Path = LIFE_FALLBACK_CATALOG_PATH,
) -> dict[str, Any]:
    """Load Monday 4-aspect rotation hint + 12-item fallback pool for store/dining scenarios."""
    recent_life: list[dict[str, str]] = []
    if history_path.exists():
        try:
            hist = HistoryTopicsFile.model_validate(json.loads(history_path.read_text(encoding="utf-8")))
            target_d = parse_date_str(target_date_str)
            cutoff = target_d - timedelta(days=35)
            for e in hist.entries:
                if e.categoryCode == "life" and e.date < target_date_str:
                    try:
                        ed = parse_date_str(e.date)
                    except ValueError:
                        continue
                    if ed >= cutoff:
                        recent_life.append({"date": e.date, "titleZh": e.titleZh, "subtitleJa": e.subtitleJa})
            recent_life.sort(key=lambda x: x["date"], reverse=True)
        except Exception:
            pass

    fallback_data: dict[str, Any] = {}
    if fallback_catalog_path.exists():
        try:
            fallback_data = json.loads(fallback_catalog_path.read_text(encoding="utf-8"))
        except Exception:
            fallback_data = {}

    return {
        "recentMondayLessons": recent_life[:4],
        "aspects": fallback_data.get("aspects", []),
        "fallbackItems": fallback_data.get("items", []),
    }


def load_social_inbox(inbox_path: Path = SOCIAL_INBOX_PATH) -> list[dict[str, Any]]:
    """Return unused user-curated FB/IG/X/Threads topic ideas from data/social_inbox.json."""
    if not inbox_path.exists():
        return []
    try:
        data = json.loads(inbox_path.read_text(encoding="utf-8"))
        items = data.get("items", [])
        return [it for it in items if isinstance(it, dict) and not it.get("used", False)]
    except Exception:
        return []


def fetch_google_trends_jp(
    fetcher: HttpFetcher | None = None,
    limit: int = 10,
) -> list[str]:
    """Fetch Google Trends JP public RSS titles as an optional popularity hint (best-effort)."""
    try:
        fn = fetcher or default_http_fetch
        raw = fn(GOOGLE_TRENDS_JP_RSS_URL, RSS_TIMEOUT_SECONDS)
        items = parse_feed_bytes(
            raw,
            category_code="social",
            source_id="google_trends_jp",
            source_name="Google Trends JP",
            tier="jp_main",
            lang="ja",
        )
        return [it.title for it in items[:limit]]
    except Exception:
        return []


def clean_text(text: str | None) -> str:
    if not text:
        return ""
    unescaped = html.unescape(text)
    stripped = _HTML_TAG_RE.sub(" ", unescaped)
    return _WS_RE.sub(" ", stripped).strip()


def normalize_title_key(title: str) -> str:
    cleaned = clean_text(title).lower()
    return re.sub(r"[\s\u3000・、。！？「」『』【】（）()\[\]\-—–_:/|]+", "", cleaned)


def decode_xml_bytes(raw: bytes) -> str:
    if raw.startswith(b"\xef\xbb\xbf"):
        raw = raw[3:]
    declared: str | None = None
    match = _XML_ENCODING_RE.search(raw[:256])
    if match:
        declared = match.group(1).decode("ascii", errors="ignore").strip()

    candidates: list[str] = []
    if declared:
        candidates.append(declared)
    for enc in ("utf-8", "cp932", "shift_jis", "euc-jp"):
        if enc.lower() not in {c.lower() for c in candidates}:
            candidates.append(enc)

    for enc in candidates:
        try:
            text = raw.decode(enc)
            text = re.sub(
                r'(<\?xml[^>]*?)\s+encoding\s*=\s*["\'][^"\']+["\']',
                r"\1",
                text,
                count=1,
                flags=re.IGNORECASE,
            )
            return text.lstrip("\ufeff")
        except (UnicodeDecodeError, LookupError):
            continue

    text = raw.decode("utf-8", errors="replace").lstrip("\ufeff")
    return re.sub(
        r'(<\?xml[^>]*?)\s+encoding\s*=\s*["\'][^"\']+["\']',
        r"\1",
        text,
        count=1,
        flags=re.IGNORECASE,
    )


def parse_feed_datetime(raw: str | None) -> str | None:
    if not raw or not raw.strip():
        return None
    text = raw.strip()
    try:
        iso_candidate = text[:-1] + "+00:00" if text.endswith("Z") else text
        dt = datetime.fromisoformat(iso_candidate)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=TAIPEI_TZ)
        return dt.astimezone(TAIPEI_TZ).isoformat(timespec="seconds")
    except ValueError:
        pass
    try:
        dt = email.utils.parsedate_to_datetime(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=TAIPEI_TZ)
        return dt.astimezone(TAIPEI_TZ).isoformat(timespec="seconds")
    except (TypeError, ValueError):
        return None


def _first_child_text(elem: ET.Element, tag_names: Sequence[str]) -> str:
    for tag in tag_names:
        child = elem.find(tag)
        if child is not None and child.text and child.text.strip():
            return child.text.strip()
    wanted = {t.split("}", 1)[-1] for t in tag_names}
    for child in elem:
        local = child.tag.split("}", 1)[-1]
        if local in wanted and child.text and child.text.strip():
            return child.text.strip()
    return ""


def _extract_atom_link(entry: ET.Element) -> str:
    fallback = ""
    for child in entry:
        if child.tag.split("}", 1)[-1] != "link":
            continue
        href = (child.attrib.get("href") or "").strip()
        rel = (child.attrib.get("rel") or "alternate").strip().lower()
        if href:
            if rel == "alternate":
                return href
            if not fallback:
                fallback = href
        elif child.text and child.text.strip() and not fallback:
            fallback = child.text.strip()
    return fallback


def parse_feed_bytes(
    raw_bytes: bytes,
    *,
    category_code: str,
    source_id: str,
    source_name: str,
    tier: str = "jp_main",
    lang: str = "ja",
    sub_topic: str | None = None,
) -> list[CandidateItem]:
    xml_text = decode_xml_bytes(raw_bytes)
    root = ET.fromstring(xml_text)
    root_local = root.tag.split("}", 1)[-1].lower()
    raw_items: list[tuple[str, str, str, str | None]] = []

    if root_local == "feed":
        entries = root.findall(f"{_ATOM_NS}entry") or root.findall("entry")
        for entry in entries:
            title = clean_text(_first_child_text(entry, (f"{_ATOM_NS}title", "title")))
            summary = clean_text(
                _first_child_text(entry, (f"{_ATOM_NS}summary", "summary", f"{_ATOM_NS}content", "content"))
            )
            link = _extract_atom_link(entry)
            pub_raw = _first_child_text(
                entry, (f"{_ATOM_NS}published", "published", f"{_ATOM_NS}updated", "updated")
            )
            raw_items.append((title, summary, link, parse_feed_datetime(pub_raw)))
    else:
        items = (
            root.findall("./channel/item")
            or root.findall(f".//{_RSS1_NS}item")
            or root.findall(".//item")
        )
        for item in items:
            title = clean_text(_first_child_text(item, ("title", f"{_RSS1_NS}title")))
            summary = clean_text(
                _first_child_text(item, ("description", f"{_RSS1_NS}description", "summary"))
            )
            link = _first_child_text(item, ("link", f"{_RSS1_NS}link"))
            pub_raw = _first_child_text(
                item, ("pubDate", f"{_DC_NS}date", "date", "published", "updated")
            )
            raw_items.append((title, summary, link, parse_feed_datetime(pub_raw)))

    results: list[CandidateItem] = []
    for title, summary, link, pub_at in raw_items:
        if not title or not link:
            continue
        try:
            valid_url = validate_http_url(link)
        except ValueError:
            continue
        digest = hashlib.sha1(f"{source_id}|{valid_url}|{title}".encode("utf-8")).hexdigest()[:10]
        results.append(
            CandidateItem(
                id=f"{category_code}-{source_id}-{digest}",
                categoryCode=category_code,  # type: ignore[arg-type]
                sourceId=source_id,
                sourceName=source_name,
                tier=tier,
                lang=lang,
                subTopic=sub_topic,
                title=title,
                summary=summary[:300],
                url=valid_url,
                publishedAt=pub_at,
            )
        )
    return results


def default_http_fetch(url: str, timeout: int = RSS_TIMEOUT_SECONDS) -> bytes:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": RSS_USER_AGENT,
            "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def load_recent_history(
    target_date_str: str,
    history_path: Path = HISTORY_TOPICS_PATH,
    avoid_weeks: int = HISTORY_AVOID_WEEKS,
) -> tuple[set[str], set[str]]:
    """Return (recent_title_keys, recent_urls) within the last `avoid_weeks` weeks (excluding target_date)."""
    if not history_path.exists():
        return set(), set()
    try:
        data = json.loads(history_path.read_text(encoding="utf-8"))
        hist = HistoryTopicsFile.model_validate(data)
    except Exception:
        return set(), set()

    target_d = parse_date_str(target_date_str)
    cutoff = target_d - timedelta(days=avoid_weeks * 7)
    keys: set[str] = set()
    urls: set[str] = set()
    for entry in hist.entries:
        if entry.date == target_date_str:
            continue
        try:
            ed = parse_date_str(entry.date)
        except ValueError:
            continue
        if cutoff <= ed <= target_d:
            if entry.titleKey:
                keys.add(entry.titleKey)
            for u in entry.urls:
                urls.add(u.strip())
    return keys, urls


def load_recent_lesson_summaries(
    target_date_str: str,
    history_path: Path = HISTORY_TOPICS_PATH,
    days: int = 7,
) -> list[dict[str, str]]:
    """Return recent lesson summaries within the past `days` days (excluding target_date)."""
    if not history_path.exists():
        return []
    try:
        data = json.loads(history_path.read_text(encoding="utf-8"))
        hist = HistoryTopicsFile.model_validate(data)
    except Exception:
        return []

    target_d = parse_date_str(target_date_str)
    cutoff = target_d - timedelta(days=days)
    recent: list[dict[str, str]] = []
    for entry in hist.entries:
        if entry.date == target_date_str:
            continue
        try:
            ed = parse_date_str(entry.date)
        except ValueError:
            continue
        if cutoff <= ed <= target_d:
            recent.append(
                {
                    "date": entry.date,
                    "categoryCode": entry.categoryCode,
                    "categoryName": CATEGORY_CODE_TO_NAME.get(entry.categoryCode, entry.categoryCode),
                    "titleZh": entry.titleZh,
                    "subtitleJa": entry.subtitleJa,
                }
            )
    recent.sort(key=lambda x: x["date"], reverse=True)
    return recent


def _round_robin_take(
    queues: list[list[CandidateItem]],
    limit: int,
) -> list[CandidateItem]:
    """Pull up to `limit` items round-robin across per-source queues (mutates queues in place)."""
    picked: list[CandidateItem] = []
    if limit <= 0 or not queues:
        return picked
    while len(picked) < limit:
        progressed = False
        for q in queues:
            if q and len(picked) < limit:
                picked.append(q.pop(0))
                progressed = True
        if not progressed:
            break
    return picked


def select_balanced_candidates(
    items_by_source: list[tuple[str, str, list[CandidateItem]]],
    *,
    max_candidates: int = 20,
    tier_weights: dict[str, float] | None = None,
) -> list[CandidateItem]:
    """Select candidates using 70/20/10 tier quotas + per-source Round-Robin.

    Ensures every working source gets fair representation and prevents fast-publishing
    wires from flooding the candidate list.
    """
    weights = tier_weights or DEFAULT_TIER_WEIGHTS
    tier_order = ("jp_main", "intl_jp", "intl_en")
    tier_queues: dict[str, list[list[CandidateItem]]] = {t: [] for t in tier_order}

    for tier, _src_id, items in items_by_source:
        t_key = tier if tier in tier_queues else "jp_main"
        if items:
            sorted_items = sorted(items, key=lambda x: x.publishedAt or "", reverse=True)
            tier_queues[t_key].append(sorted_items)

    # Calculate integer quotas summing to max_candidates (if non-empty tiers exist)
    raw_quotas = {t: int(round(max_candidates * weights.get(t, 0.0))) for t in tier_order}
    # Ensure jp_main absorbs any rounding difference
    diff = max_candidates - sum(raw_quotas.values())
    raw_quotas["jp_main"] = max(0, raw_quotas["jp_main"] + diff)

    selected: list[CandidateItem] = []
    for t in tier_order:
        selected.extend(_round_robin_take(tier_queues[t], raw_quotas[t]))

    # Backfill any remaining slots if a tier had fewer items than its quota
    remaining_slots = max_candidates - len(selected)
    if remaining_slots > 0:
        for t in tier_order:
            if remaining_slots <= 0:
                break
            extra = _round_robin_take(tier_queues[t], remaining_slots)
            selected.extend(extra)
            remaining_slots = max_candidates - len(selected)

    return selected


def load_avoid_vocab(
    target_date_str: str,
    history_vocab_path: Path = HISTORY_VOCAB_PATH,
    dedup_days: int = VOCAB_DEDUP_DAYS,
) -> list[str]:
    """Return sorted list of vocabulary words used within the last 365 days (excluding target_date)."""
    if not history_vocab_path.exists():
        return []
    try:
        hist = HistoryVocabFile.model_validate(json.loads(history_vocab_path.read_text(encoding="utf-8")))
    except Exception:
        return []
    target_d = parse_date_str(target_date_str)
    cutoff = target_d - timedelta(days=dedup_days)
    words: set[str] = set()
    for entry in hist.entries:
        for ds in entry.dates:
            if ds == target_date_str:
                continue
            try:
                ed = parse_date_str(ds)
            except ValueError:
                continue
            if cutoff <= ed <= target_d:
                words.add(entry.word)
                if entry.lemma and entry.lemma != entry.word:
                    words.add(entry.lemma)
                break
    return sorted(words)


def load_avoid_grammar(
    target_date_str: str,
    history_grammar_path: Path = HISTORY_GRAMMAR_PATH,
    dedup_days: int = GRAMMAR_DEDUP_DAYS,
) -> list[str]:
    """Return sorted list of grammar patterns used within the last 60 days (excluding target_date)."""
    if not history_grammar_path.exists():
        return []
    try:
        hist = HistoryGrammarFile.model_validate(json.loads(history_grammar_path.read_text(encoding="utf-8")))
    except Exception:
        return []
    target_d = parse_date_str(target_date_str)
    cutoff = target_d - timedelta(days=dedup_days)
    patterns: set[str] = set()
    for entry in hist.entries:
        for ds in entry.dates:
            if ds == target_date_str:
                continue
            try:
                ed = parse_date_str(ds)
            except ValueError:
                continue
            if cutoff <= ed <= target_d:
                patterns.add(entry.pattern)
                break
    return sorted(patterns)


def build_weekly_review_pool(
    target_date_str: str,
    raw_dir: Path = RAW_LESSONS_DIR,
) -> dict[str, Any]:
    """Collect vocabulary, grammar, and topics from Mon-Sat of the same week for Sunday Review."""
    target_d = parse_date_str(target_date_str)
    week_str = date_to_iso_week(target_d)
    pool_lessons: list[dict[str, Any]] = []
    vocab_pool: list[dict[str, Any]] = []
    grammar_pool: list[dict[str, Any]] = []

    if raw_dir.exists():
        for path in sorted(raw_dir.glob("*.json")):
            try:
                lesson = json.loads(path.read_text(encoding="utf-8"))
            except Exception:
                continue
            if lesson.get("categoryCode") == "review":
                continue
            try:
                ld = parse_date_str(str(lesson.get("date", "")))
            except ValueError:
                continue
            if (target_d - timedelta(days=6)) <= ld < target_d:
                pool_lessons.append(
                    {
                        "date": lesson["date"],
                        "categoryCode": lesson["categoryCode"],
                        "categoryName": lesson["categoryName"],
                        "titleZh": lesson["titleZh"],
                        "subtitleJa": lesson["subtitleJa"],
                    }
                )
                for v in lesson.get("vocab", []):
                    vocab_pool.append({**v, "sourceDate": lesson["date"], "categoryName": lesson["categoryName"]})
                for g in lesson.get("grammar", []):
                    grammar_pool.append({**g, "sourceDate": lesson["date"], "categoryName": lesson["categoryName"]})

    return {
        "schemaVersion": SCHEMA_VERSION,
        "mode": "weekly_review_pool",
        "date": target_date_str,
        "week": week_str,
        "weekday": target_d.weekday(),
        "categoryCode": "review",
        "categoryName": "週總複習",
        "fetchedAt": iso_now_taipei(),
        "sourceLessons": pool_lessons,
        "vocabPool": vocab_pool,
        "grammarPool": grammar_pool,
        "avoidVocab365d": [],
        "avoidGrammar60d": [],
    }


def fetch_daily_candidates(
    *,
    target_date_str: str | None = None,
    category_override: str | None = None,
    subtopic_override: str | None = None,
    rss_sources_path: Path = RSS_SOURCES_PATH,
    history_path: Path = HISTORY_TOPICS_PATH,
    history_vocab_path: Path = HISTORY_VOCAB_PATH,
    history_grammar_path: Path = HISTORY_GRAMMAR_PATH,
    history_drama_path: Path = HISTORY_DRAMA_ANIME_PATH,
    history_work_travel_path: Path = HISTORY_WORK_TRAVEL_PATH,
    social_inbox_path: Path = SOCIAL_INBOX_PATH,
    raw_dir: Path = RAW_LESSONS_DIR,
    fetcher: HttpFetcher = default_http_fetch,
    max_candidates: int = 20,
    offline_mock: bool = False,
) -> dict[str, Any]:
    date_str = resolve_target_date(target_date_str)
    d = parse_date_str(date_str)
    week_str = date_to_iso_week(d)

    if category_override:
        cat_code = resolve_category_code(category_override)
    else:
        cat_code = get_topic_for_date(date_str).code

    if cat_code == "review":
        return build_weekly_review_pool(date_str, raw_dir=raw_dir)

    active_subtopic = resolve_active_subtopic(
        cat_code,
        date_str,
        history_path=history_path,
        subtopic_override=subtopic_override,
    )
    avoid_vocab = load_avoid_vocab(date_str, history_vocab_path=history_vocab_path)
    avoid_grammar = load_avoid_grammar(date_str, history_grammar_path=history_grammar_path)

    # Category-specific enrichment (catalogs, seasonal guide, inbox, trends)
    extra_context: dict[str, Any] = {}
    if active_subtopic:
        extra_context["activeSubTopic"] = active_subtopic

    if cat_code == "drama_anime":
        extra_context["perTierTopicMode"] = True
        extra_context["catalogRecommendations"] = load_tiered_catalog_recommendations(
            catalog_path=DRAMA_ANIME_CATALOG_PATH,
            history_path=history_drama_path,
            target_date_str=date_str,
            per_tier=3,
        )
    elif cat_code == "work_travel":
        extra_context["perTierTopicMode"] = True
        extra_context["catalogRecommendations"] = load_tiered_catalog_recommendations(
            catalog_path=WORK_TRAVEL_CATALOG_PATH,
            history_path=history_work_travel_path,
            target_date_str=date_str,
            subtopic=active_subtopic,
            per_tier=3,
        )
    elif cat_code == "life":
        extra_context["lifeContext"] = load_life_context(date_str, history_path=history_path)
    elif cat_code == "culture":
        extra_context["seasonalGuide"] = {
            "month": d.month,
            **JAPAN_SEASONAL_MOTIFS.get(d.month, {}),
            "ratioPolicy": "80% 日本文化・季節風物・藝文展覽為主 ＋ 20% 國際／社會軟新聞為輔",
        }
    elif cat_code == "med_tech":
        extra_context["medTechGuidance"] = (
            "本週輪到「健康・睡眠・就醫保健（health）」：對話、寫作與練習須自然落地到症狀描述、藥局買藥、診所掛號看診或作息保健實戰。"
            if active_subtopic == "health"
            else "本週輪到「生活科技・AI・數位應用（tech）」：聚焦一般人日常用得到的 AI 工具、手機 App、穿戴裝置與智慧生活習慣。"
        )
    elif cat_code == "social":
        extra_context["socialInbox"] = load_social_inbox(social_inbox_path)
        if not offline_mock:
            extra_context["googleTrendsJp"] = fetch_google_trends_jp(fetcher=fetcher)

    if offline_mock:
        mock_items = [
            CandidateItem(
                id=f"{cat_code}-mock-01",
                categoryCode=cat_code,  # type: ignore[arg-type]
                sourceId="mock_nhk",
                sourceName="NHKニュース（モック）",
                subTopic=active_subtopic,
                title="冬の通勤・通学に便利な温かい飲み物と最新キャッシュレス事情",
                summary="日本各地で冬向けの温かい飲み物やタッチ決済の活用が広がっています。",
                url="https://www3.nhk.or.jp/news/html/mock01.html",
                publishedAt=iso_now_taipei(),
            ),
            CandidateItem(
                id=f"{cat_code}-mock-02",
                categoryCode=cat_code,  # type: ignore[arg-type]
                sourceId="mock_yahoo",
                sourceName="Yahoo!ニュース（モック）",
                subTopic=active_subtopic,
                title="コンビニ各社が冬限定スイーツを発売、値上げの中でも好評",
                summary="手頃な価格で楽しめる季節限定スイーツが人気を集めています。",
                url="https://news.yahoo.co.jp/articles/mock02",
                publishedAt=iso_now_taipei(),
            ),
        ]
        return {
            "schemaVersion": SCHEMA_VERSION,
            "mode": "rss_candidates",
            "date": date_str,
            "week": week_str,
            "weekday": d.weekday(),
            "categoryCode": cat_code,
            "fetchedAt": iso_now_taipei(),
            "sourcesStatus": [{"sourceId": "mock", "ok": True, "count": len(mock_items)}],
            "avoidVocab365d": avoid_vocab,
            "avoidGrammar60d": avoid_grammar,
            **extra_context,
            "candidates": [c.model_dump() for c in mock_items],
        }

    rss_cfg = json.loads(rss_sources_path.read_text(encoding="utf-8"))
    sources = rss_cfg.get("categories", {}).get(cat_code, [])
    if active_subtopic:
        filtered_sources = [s for s in sources if not s.get("subTopic") or s.get("subTopic") == active_subtopic]
        if filtered_sources:
            sources = filtered_sources
    tier_weights = rss_cfg.get("tierWeights") or DEFAULT_TIER_WEIGHTS
    recent_keys, recent_urls = load_recent_history(date_str, history_path=history_path)
    recent_lessons_7d = load_recent_lesson_summaries(date_str, history_path=history_path, days=7)
    topic_spec = TOPIC_BY_CODE[cat_code]

    items_by_source: list[tuple[str, str, list[CandidateItem]]] = []
    sources_status: list[dict[str, Any]] = []
    seen_keys: set[str] = set(recent_keys)
    seen_urls: set[str] = set(recent_urls)

    for src in sources:
        if not src.get("enabled", True):
            continue
        src_id = src["id"]
        src_name = src["name"]
        src_url = src["url"]
        src_tier = src.get("tier", "jp_main")
        src_lang = src.get("lang", "ja")
        src_sub = src.get("subTopic")
        try:
            raw_bytes = fetcher(src_url, RSS_TIMEOUT_SECONDS)
            parsed = parse_feed_bytes(
                raw_bytes,
                category_code=cat_code,
                source_id=src_id,
                source_name=src_name,
                tier=src_tier,
                lang=src_lang,
                sub_topic=src_sub,
            )
            src_items: list[CandidateItem] = []
            filtered_out = 0
            for item in parsed:
                tkey = normalize_title_key(item.title)
                if not tkey or tkey in seen_keys or item.url in seen_urls:
                    continue
                if is_excluded_headline(item.title, item.summary, category_code=cat_code):
                    filtered_out += 1
                    continue
                seen_keys.add(tkey)
                seen_urls.add(item.url)
                src_items.append(item)
            items_by_source.append((src_tier, src_id, src_items))
            sources_status.append(
                {
                    "sourceId": src_id,
                    "name": src_name,
                    "tier": src_tier,
                    "lang": src_lang,
                    "subTopic": src_sub,
                    "ok": True,
                    "count": len(src_items),
                    "filteredOut": filtered_out,
                }
            )
        except Exception as exc:
            sources_status.append(
                {
                    "sourceId": src_id,
                    "name": src_name,
                    "tier": src_tier,
                    "lang": src_lang,
                    "subTopic": src_sub,
                    "ok": False,
                    "error": str(exc),
                }
            )

    selected = select_balanced_candidates(
        items_by_source,
        max_candidates=max_candidates,
        tier_weights=tier_weights,
    )

    tier_counts: dict[str, int] = {}
    for c in selected:
        tier_counts[c.tier] = tier_counts.get(c.tier, 0) + 1

    return {
        "schemaVersion": SCHEMA_VERSION,
        "mode": "rss_candidates",
        "date": date_str,
        "week": week_str,
        "weekday": d.weekday(),
        "categoryCode": cat_code,
        "categoryName": topic_spec.name,
        "categoryDescription": topic_spec.description,
        "fetchedAt": iso_now_taipei(),
        "tierCounts": tier_counts,
        "sourcesStatus": sources_status,
        "recentLessons7d": recent_lessons_7d,
        "avoidVocab365d": avoid_vocab,
        "avoidGrammar60d": avoid_grammar,
        **extra_context,
        "candidates": [c.model_dump() for c in selected],
    }


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Fetch daily Japanese RSS candidates for jp_daily_duo v3.")
    parser.add_argument("--date", default=None, help="Target date YYYY-MM-DD, 'today', or 'tomorrow' (default: today in Asia/Taipei)")
    parser.add_argument("--category", default=None, help="Override category code or Chinese name")
    parser.add_argument("--subtopic", default=None, help="Override bi-weekly subTopic (travel/work or health/tech)")
    parser.add_argument("--max", type=int, default=20, help="Max candidate items to return")
    parser.add_argument("--out", default=None, help="Output JSON path (default: pipeline/work/<date>_candidates.json)")
    parser.add_argument("--offline-mock", action="store_true", help="Use offline mock candidates")
    args = parser.parse_args(argv)

    result = fetch_daily_candidates(
        target_date_str=args.date,
        category_override=args.category,
        subtopic_override=args.subtopic,
        max_candidates=args.max,
        offline_mock=args.offline_mock,
    )
    out_path = Path(args.out) if args.out else WORK_DIR / f"{result['date']}_candidates.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    count = len(result.get("candidates", result.get("vocabPool", [])))
    print(
        f"[fetch_candidates] date={result['date']} category={result['categoryCode']} "
        f"items={count} avoid_vocab={len(result.get('avoidVocab365d', []))} "
        f"avoid_grammar={len(result.get('avoidGrammar60d', []))} -> {out_path}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

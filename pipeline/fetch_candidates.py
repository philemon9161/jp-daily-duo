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
    GRAMMAR_DEDUP_DAYS,
    HISTORY_AVOID_WEEKS,
    HISTORY_GRAMMAR_PATH,
    HISTORY_TOPICS_PATH,
    HISTORY_VOCAB_PATH,
    RAW_LESSONS_DIR,
    RSS_SOURCES_PATH,
    RSS_TIMEOUT_SECONDS,
    RSS_USER_AGENT,
    SCHEMA_VERSION,
    TAIPEI_TZ,
    VOCAB_DEDUP_DAYS,
    WORK_DIR,
    date_to_iso_week,
    get_topic_for_date,
    iso_now_taipei,
    parse_date_str,
    resolve_category_code,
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

HttpFetcher = Callable[[str, int], bytes]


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
    rss_sources_path: Path = RSS_SOURCES_PATH,
    history_path: Path = HISTORY_TOPICS_PATH,
    history_vocab_path: Path = HISTORY_VOCAB_PATH,
    history_grammar_path: Path = HISTORY_GRAMMAR_PATH,
    raw_dir: Path = RAW_LESSONS_DIR,
    fetcher: HttpFetcher = default_http_fetch,
    max_candidates: int = 20,
    offline_mock: bool = False,
) -> dict[str, Any]:
    date_str = target_date_str or today_taipei_str()
    d = parse_date_str(date_str)
    week_str = date_to_iso_week(d)

    if category_override:
        cat_code = resolve_category_code(category_override)
    else:
        cat_code = get_topic_for_date(date_str).code

    if cat_code == "review":
        return build_weekly_review_pool(date_str, raw_dir=raw_dir)

    avoid_vocab = load_avoid_vocab(date_str, history_vocab_path=history_vocab_path)
    avoid_grammar = load_avoid_grammar(date_str, history_grammar_path=history_grammar_path)

    if offline_mock:
        mock_items = [
            CandidateItem(
                id=f"{cat_code}-mock-01",
                categoryCode=cat_code,  # type: ignore[arg-type]
                sourceId="mock_nhk",
                sourceName="NHKニュース（モック）",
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
            "candidates": [c.model_dump() for c in mock_items],
        }

    rss_cfg = json.loads(rss_sources_path.read_text(encoding="utf-8"))
    sources = rss_cfg.get("categories", {}).get(cat_code, [])
    recent_keys, recent_urls = load_recent_history(date_str, history_path=history_path)

    all_items: list[CandidateItem] = []
    sources_status: list[dict[str, Any]] = []
    seen_keys: set[str] = set(recent_keys)
    seen_urls: set[str] = set(recent_urls)

    for src in sources:
        if not src.get("enabled", True):
            continue
        src_id = src["id"]
        src_name = src["name"]
        src_url = src["url"]
        try:
            raw_bytes = fetcher(src_url, RSS_TIMEOUT_SECONDS)
            parsed = parse_feed_bytes(
                raw_bytes,
                category_code=cat_code,
                source_id=src_id,
                source_name=src_name,
            )
            added = 0
            for item in parsed:
                tkey = normalize_title_key(item.title)
                if not tkey or tkey in seen_keys or item.url in seen_urls:
                    continue
                seen_keys.add(tkey)
                seen_urls.add(item.url)
                all_items.append(item)
                added += 1
            sources_status.append({"sourceId": src_id, "name": src_name, "ok": True, "count": added})
        except Exception as exc:
            sources_status.append(
                {"sourceId": src_id, "name": src_name, "ok": False, "error": str(exc)}
            )

    all_items.sort(key=lambda x: x.publishedAt or "", reverse=True)
    selected = all_items[:max_candidates]

    return {
        "schemaVersion": SCHEMA_VERSION,
        "mode": "rss_candidates",
        "date": date_str,
        "week": week_str,
        "weekday": d.weekday(),
        "categoryCode": cat_code,
        "fetchedAt": iso_now_taipei(),
        "sourcesStatus": sources_status,
        "avoidVocab365d": avoid_vocab,
        "avoidGrammar60d": avoid_grammar,
        "candidates": [c.model_dump() for c in selected],
    }


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Fetch daily Japanese RSS candidates for jp_daily_duo v3.")
    parser.add_argument("--date", default=None, help="Target date YYYY-MM-DD (default: today in Asia/Taipei)")
    parser.add_argument("--category", default=None, help="Override category code or Chinese name")
    parser.add_argument("--max", type=int, default=20, help="Max candidate items to return")
    parser.add_argument("--out", default=None, help="Output JSON path (default: pipeline/work/<date>_candidates.json)")
    parser.add_argument("--offline-mock", action="store_true", help="Use offline mock candidates")
    args = parser.parse_args(argv)

    result = fetch_daily_candidates(
        target_date_str=args.date,
        category_override=args.category,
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

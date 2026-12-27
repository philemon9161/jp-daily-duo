"""Layer-1 Hard Programmatic Validator for jp_daily_duo v3.

Validates:
1. Pydantic v2 schema contract (v3 bounds: 10-15 vocab, 5-8 grammar, 10-15 examples, reading, listening, writing, exercises).
2. 365-day vocabulary deduplication (normalized via SudachiPy dictionary form / lemma, skipping Sunday review).
3. 60-day grammar pattern deduplication (skipping Sunday review).
4. Pure Simplified Chinese character check on Chinese fields only (protecting 「...」/『...』 quotes).
5. Mainland Chinese terminology blocklist check on Chinese fields only (no blind OpenCC rewriting).
6. Unquoted Japanese hiragana drift detection on Chinese fields.
7. SudachiPy reading cross-check + polyphonic kanji watchlist notes for the Proofreader Subagent.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass, field
from datetime import timedelta
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Sequence

from pydantic import ValidationError

_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from pipeline.config import (
    GRAMMAR_DEDUP_DAYS,
    HISTORY_GRAMMAR_PATH,
    HISTORY_VOCAB_PATH,
    VOCAB_DEDUP_DAYS,
    parse_date_str,
)
from pipeline.schemas import DailyLesson, HistoryGrammarFile, HistoryVocabFile

# ---------------------------------------------------------------------------
# Quote stripping & Japanese drift regexes
# ---------------------------------------------------------------------------
_JP_QUOTE_RE = re.compile(r"「[^「」]*」|『[^『』]*』")
_HIRAGANA_RE = re.compile(r"[\u3041-\u3096]")
_RUBY_UNIT_RE = re.compile(
    r"([0-9０-９]*[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆〇ヶ]+)《([^《》]+)》"
)
_BARE_KANJI_RE = re.compile(r"[\u4e00-\u9fff]")
_PUNCT_SPACE_RE = re.compile(
    r"[\s\u3000、。，．！？!?「」『』【】（）()\[\]・…―—–\-～〜~：:;；\"'‘’“”,.　]+"
)
_ASCII_ALNUM_RE = re.compile(r"[A-Za-z0-9Ａ-Ｚａ-ｚ０-９]+")

# Pure Mainland Simplified Chinese chars (absent from both Taiwan Traditional & Japanese Joyo/Shinjitai)
_PURE_SIMPLIFIED_STR: str = (
    "这个们为吗现还积对时间东开关机网价买卖馆龙飞云书长兴欢爱邻乡厂库"
    "仅众优伤伦伪债倾储儿兰养军农冻净凑凤凭凯击划则刚创删剂剑剧劝办"
    "务动势勋汇华协单卫厉压厌厕厢厦厨叹听启员响哑哗唤围圣场坏块坚"
    "坛坝垫报拟拥拦拨择挡挣挤挥捞损捡换掷搁揽摆摇摊撑跃辩辽达迁过"
    "迈运进远违连适选逊递逻遗邮郑酿鉴队阳阴阵阶际陆陈险隐隶难雾韩韵"
    "齐齿龄龟电热气发变乐药权县济岁杂实图广应战"
    "认讨让训议讯记讲讳讶许讹论讼讽设访诀证评识诈诉诊词译试诗诚诛话"
    "诞询诣详语误说诵请诸诺读课谁调谅谈谊谋谍谎谐谒谓谜谢谨谬谭谱谴"
    "针钉钞钟钢钥钦钩钮钻钾铁铃铅铜铝铭铰铲铸铺链销锁锅锋锌锐错锦锭"
    "键锯锻镀镇镜"
    "门问闪闭闲闷闸闹闻闽阁阅阐阔"
    "贝贞负贡财责贤败账货质贩贪贫贬购贮贯贰贱贴贵贷贸费贺贼贾贿资赔"
    "赏赐赛赞赠赢"
    "红纤约级纪纬纯纲纳纵纷纸纹纺纽线练组绅细织终绊经结绕绘给绚络绝"
    "绞统继绩绪续绰绳维绵综绿缀缓编缘缚缝缠缩缴"
    "马驭驯驰驱驳驴驶驹驻驼驾骂骄骆骇验骏骑骗骚骤"
    "车轨轮软轻载较辅辆辈辉辑输辖"
    "见观规觅视览觉亲"
    "页顶顷项顺须顽顾顿颁颂预颅领颇颈颊频颗题颜额颠颤"
    "饭饮饰饱饲饵饶饺饼饿馁馅馋馏馒"
    "鱼鲁鲜鲤鲸鸟鸡鸣鸦鸭鹅鹊鹏鹤鹰风飒飙"
)
PURE_SIMPLIFIED_CHARS: frozenset[str] = frozenset(_PURE_SIMPLIFIED_STR)

MAINLAND_TERM_BLOCKLIST: tuple[str, ...] = (
    "視頻",
    "信息",
    "軟件",
    "硬件",
    "性價比",
    "價效比",
    "質量",
    "點贊",
    "靠譜",
    "給力",
    "牛逼",
    "老鐵",
    "打印",
    "數據庫",
    "人工智能",
    "移動支付",
    "互聯網",
    "程序員",
    "內存",
    "硬盤",
    "寬帶",
    "網絡",
    "博客",
    "博主",
    "公交車",
    "出租車",
    "優盤",
    "鼠標",
    "屏幕",
    "默認",
    "緩存",
    "服務器",
    "客戶端",
    "報錯",
    "調試",
    "在線",
    "掃碼",
    "快遞",
    "外賣",
    "充值",
    "包郵",
    "小夥伴",
    "刷屏",
    "打工人",
    "查檢視",
)

POLYPHONIC_WATCHLIST: dict[str, str] = {
    "今日": "多音漢字「今日」（きょう／こんにち），請依語境確認讀音",
    "明日": "多音漢字「明日」（あした／あす／みょうにち），請依語境確認讀音",
    "日本": "多音漢字「日本」（にほん／にっぽん），請依語境確認讀音",
    "一方": "多音漢字「一方」（いっぽう／ひとかた），請依語境確認讀音",
    "行く": "多音動詞「行く」（いく／ゆく），請依語境確認讀音",
    "一人": "特殊訓讀「一人」（ひとり／いちにん），請依語境確認讀音",
    "二人": "特殊訓讀「二人」（ふたり／ににん），請依語境確認讀音",
    "一日": "多音漢字「一日」（ついたち／いちにち），請依語境確認讀音",
    "一本": "量詞音變「一本」（いっぽん），請確認促音與半濁音",
    "三本": "量詞音變「三本」（さんぼん），請確認濁音",
    "六本": "量詞音變「六本」（ろっぽん），請確認促音與半濁音",
    "八本": "量詞音變「八本」（はっぽん），請確認促音與半濁音",
    "十本": "量詞音變「十本」（じゅっぽん／じっぽん），請確認促音與半濁音",
    "何": "多音漢字「何」（なに／なん），請確認後接助詞與讀音一致",
    "上手": "多音漢字「上手」（じょうず／うわて／かみて），請依語境確認讀音",
    "下手": "多音漢字「下手」（へた／したて／しもて），請依語境確認讀音",
    "大人": "多音漢字「大人」（おとな／だいにん），請依語境確認讀音",
    "市場": "多音漢字「市場」（しじょう／いちば），請依語境確認讀音",
    "人気": "多音漢字「人気」（にんき／ひとけ），請依語境確認讀音",
    "開く": "多音動詞「開く」（あく／ひらく），請依語境確認讀音",
    "空く": "多音動詞「空く」（あく／すく），請依語境確認讀音",
    "空": "多音漢字「空」（そら／から），請依語境確認讀音",
    "辛い": "多音形容詞「辛い」（からい／つらい），請依語境確認讀音",
    "大家": "多音漢字「大家」（おおや／たいか），請依語境確認讀音",
    "十分": "多音漢字「十分」（じゅうぶん／じゅっぷん），請依語境確認讀音",
    "生物": "多音漢字「生物」（せいぶつ／なまもの），請依語境確認讀音",
    "描": "多音漢字「描く」（えがく／かく），請依語境確認讀音與振假名一致",
    "壁": "單漢字易誤讀「壁」（かべ／へき），請確認單詞與例句讀音一致",
}

_SUDACHI_TOKENIZER: Any = None
_SUDACHI_SPLIT_MODE: Any = None
_SUDACHI_INIT: bool = False


def _get_sudachi() -> tuple[Any, Any]:
    global _SUDACHI_TOKENIZER, _SUDACHI_SPLIT_MODE, _SUDACHI_INIT
    if _SUDACHI_INIT:
        return _SUDACHI_TOKENIZER, _SUDACHI_SPLIT_MODE
    _SUDACHI_INIT = True
    try:
        import sudachipy

        _SUDACHI_TOKENIZER = sudachipy.Dictionary().tokenizer()
        _SUDACHI_SPLIT_MODE = sudachipy.SplitMode.C
    except Exception:
        _SUDACHI_TOKENIZER = None
        _SUDACHI_SPLIT_MODE = None
    return _SUDACHI_TOKENIZER, _SUDACHI_SPLIT_MODE


def strip_japanese_quotes(text: str) -> str:
    return _JP_QUOTE_RE.sub("", text)


def katakana_to_hiragana(text: str) -> str:
    return "".join(chr(ord(ch) - 0x60) if 0x30A1 <= ord(ch) <= 0x30F6 else ch for ch in text)


def normalize_kana_for_compare(text: str) -> str:
    hira = katakana_to_hiragana(text)
    hira = _PUNCT_SPACE_RE.sub("", hira)
    hira = _ASCII_ALNUM_RE.sub("", hira)
    return hira.replace("づ", "ず").replace("ぢ", "じ").replace("ー", "")


def normalize_vocab_lemma(word: str) -> str:
    """Normalize a Japanese word/collocation to its SudachiPy dictionary form (lemma)."""
    cleaned = re.sub(r"[\s\u3000・～〜~（）()]+", "", word.strip())
    if not cleaned:
        return ""
    tokenizer, split_mode = _get_sudachi()
    if tokenizer is None:
        return cleaned
    try:
        morphemes = list(tokenizer.tokenize(cleaned, split_mode))
        parts: list[str] = []
        for m in morphemes:
            pos = m.part_of_speech()
            # Drop polite auxiliary ます/です so 食べます and 食べる collapse to 食べる
            if pos and pos[0] == "助動詞" and m.dictionary_form() in ("ます", "です", "た"):
                continue
            parts.append(m.dictionary_form() or m.surface())
        result = "".join(parts).strip()
        return result or cleaned
    except Exception:
        return cleaned


def normalize_grammar_key(pattern: str) -> str:
    """Normalize a grammar pattern string for 60-day deduplication."""
    cleaned = _PUNCT_SPACE_RE.sub("", pattern.strip())
    return cleaned.lower()


def find_pure_simplified_chars(text: str) -> list[str]:
    unquoted = strip_japanese_quotes(text)
    return sorted({ch for ch in unquoted if ch in PURE_SIMPLIFIED_CHARS})


def find_mainland_terms(text: str) -> list[str]:
    unquoted = strip_japanese_quotes(text)
    return [term for term in MAINLAND_TERM_BLOCKLIST if term in unquoted]


def find_unquoted_hiragana(text: str) -> list[str]:
    return _HIRAGANA_RE.findall(strip_japanese_quotes(text))


@dataclass
class ValidationReport:
    valid: bool
    hard_errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    pronunciation_notes: list[dict[str, Any]] = field(default_factory=list)
    sudachi_available: bool = True

    def to_dict(self) -> dict[str, Any]:
        return {
            "valid": self.valid,
            "hardErrors": self.hard_errors,
            "warnings": self.warnings,
            "pronunciationNotes": self.pronunciation_notes,
            "sudachiAvailable": self.sudachi_available,
        }


def _iter_lesson_blocks(lesson: DailyLesson) -> list[tuple[str, Any]]:
    """Return (prefix, block) for each distinct content tier in a lesson."""
    if lesson.tiers:
        return [(f"tiers.{tk}", block) for tk, block in lesson.tiers.items()]
    return [("", lesson)]


# ---------------------------------------------------------------------------
# 365-Day Vocab & 60-Day Grammar History Checks
# ---------------------------------------------------------------------------
def check_vocab_history_duplicates(
    lesson: DailyLesson,
    history_vocab_path: Path = HISTORY_VOCAB_PATH,
    dedup_days: int = VOCAB_DEDUP_DAYS,
) -> list[str]:
    """Return hard errors if any vocab word/lemma appeared in the past `dedup_days` days."""
    if lesson.categoryCode == "review":
        return []

    errors: list[str] = []
    blocks = _iter_lesson_blocks(lesson)

    # 1. Check duplicate lemmas within each tier
    for prefix, block in blocks:
        tag = f"{prefix}." if prefix else ""
        seen_lemmas: dict[str, str] = {}
        for v in block.vocab:
            lemma = normalize_vocab_lemma(v.word)
            if lemma in seen_lemmas:
                errors.append(
                    f"{tag}vocab[{v.id}]: 當日生字「{v.word}」（辭書形：{lemma}）與「{seen_lemmas[lemma]}」重複。"
                )
            else:
                seen_lemmas[lemma] = v.word

    if not history_vocab_path.exists():
        return errors

    try:
        hist = HistoryVocabFile.model_validate(json.loads(history_vocab_path.read_text(encoding="utf-8")))
    except Exception:
        return errors

    target_d = parse_date_str(lesson.date)
    cutoff = target_d - timedelta(days=dedup_days)

    recent_by_lemma: dict[str, tuple[str, str]] = {}
    recent_by_word: dict[str, str] = {}
    for entry in hist.entries:
        other_dates = [d for d in entry.dates if d != lesson.date]
        recent_dates = []
        for ds in other_dates:
            try:
                ed = parse_date_str(ds)
            except ValueError:
                continue
            if cutoff <= ed <= target_d:
                recent_dates.append(ds)
        if recent_dates:
            latest = max(recent_dates)
            recent_by_word[entry.word.strip()] = latest
            if entry.lemma:
                recent_by_lemma[entry.lemma] = (entry.word, latest)

    for prefix, block in blocks:
        tag = f"{prefix}." if prefix else ""
        for v in block.vocab:
            w = v.word.strip()
            lemma = normalize_vocab_lemma(w)
            if w in recent_by_word:
                errors.append(
                    f"{tag}vocab[{v.id}]: 生字「{w}」已於 {recent_by_word[w]} 出現過（違反 {dedup_days} 天內不重複規定），請更換新詞。"
                )
            elif lemma in recent_by_lemma:
                prev_word, prev_date = recent_by_lemma[lemma]
                errors.append(
                    f"{tag}vocab[{v.id}]: 生字「{w}」（辭書形：{lemma}）與 {prev_date} 已出現的「{prev_word}」重複（{dedup_days} 天去重），請更換新詞。"
                )

    return errors


def check_grammar_history_duplicates(
    lesson: DailyLesson,
    history_grammar_path: Path = HISTORY_GRAMMAR_PATH,
    dedup_days: int = GRAMMAR_DEDUP_DAYS,
) -> list[str]:
    """Return hard errors if any grammar pattern appeared in the past `dedup_days` days."""
    if lesson.categoryCode == "review":
        return []

    errors: list[str] = []
    blocks = _iter_lesson_blocks(lesson)

    for prefix, block in blocks:
        tag = f"{prefix}." if prefix else ""
        seen_keys: dict[str, str] = {}
        for g in block.grammar:
            gk = normalize_grammar_key(g.pattern)
            if gk in seen_keys:
                errors.append(
                    f"{tag}grammar[{g.id}]: 當日文法「{g.pattern}」與「{seen_keys[gk]}」重複。"
                )
            else:
                seen_keys[gk] = g.pattern

    if not history_grammar_path.exists():
        return errors

    try:
        hist = HistoryGrammarFile.model_validate(json.loads(history_grammar_path.read_text(encoding="utf-8")))
    except Exception:
        return errors

    target_d = parse_date_str(lesson.date)
    cutoff = target_d - timedelta(days=dedup_days)

    recent_by_key: dict[str, tuple[str, str]] = {}
    for entry in hist.entries:
        other_dates = [d for d in entry.dates if d != lesson.date]
        recent_dates = []
        for ds in other_dates:
            try:
                ed = parse_date_str(ds)
            except ValueError:
                continue
            if cutoff <= ed <= target_d:
                recent_dates.append(ds)
        if recent_dates:
            recent_by_key[entry.patternKey] = (entry.pattern, max(recent_dates))

    for prefix, block in blocks:
        tag = f"{prefix}." if prefix else ""
        for g in block.grammar:
            gk = normalize_grammar_key(g.pattern)
            if gk in recent_by_key:
                prev_pat, prev_date = recent_by_key[gk]
                errors.append(
                    f"{tag}grammar[{g.id}]: 文法「{g.pattern}」與 {prev_date} 的「{prev_pat}」重複（違反 {dedup_days} 天內不重複規定），請更換其他文法。"
                )

    return errors


# ---------------------------------------------------------------------------
# Chinese Fields & JA/Kana Pair Iterators
# ---------------------------------------------------------------------------
def _collect_zh_fields_for_block(
    block: dict[str, Any],
    prefix: str,
    fields: list[tuple[str, str, bool]],
) -> None:
    def _add(path: str, val: Any, strict_no_hira: bool = True) -> None:
        if isinstance(val, str) and val.strip():
            full = f"{prefix}.{path}" if prefix else path
            fields.append((full, val, strict_no_hira))

    _add("canDoZh", block.get("canDoZh"), True)
    if prefix:
        _add("titleZh", block.get("titleZh"), True)
        _add("backgroundZh", block.get("backgroundZh"), True)
    fw = block.get("featuredWork")
    if isinstance(fw, dict):
        _add("featuredWork.titleZh", fw.get("titleZh"), True)
        _add("featuredWork.speechStyle", fw.get("speechStyle"), False)
        _add("featuredWork.watchNoteZh", fw.get("watchNoteZh"), True)

    for i, v in enumerate(block.get("vocab") or []):
        if isinstance(v, dict):
            _add(f"vocab[{i}].meaning", v.get("meaning"), True)
            _add(f"vocab[{i}].nuance", v.get("nuance"), True)

    for i, g in enumerate(block.get("grammar") or []):
        if isinstance(g, dict):
            _add(f"grammar[{i}].connection", g.get("connection"), False)
            _add(f"grammar[{i}].meaning", g.get("meaning"), True)
            _add(f"grammar[{i}].nuance", g.get("nuance"), True)
            _add(f"grammar[{i}].demoZh", g.get("demoZh"), True)
            contrast = g.get("contrast")
            if isinstance(contrast, dict):
                _add(f"grammar[{i}].contrast.difference", contrast.get("difference"), True)
                for j, cex in enumerate(contrast.get("mainExamples") or []):
                    if isinstance(cex, dict):
                        _add(f"grammar[{i}].contrast.mainExamples[{j}].zh", cex.get("zh"), True)
                for j, cex in enumerate(contrast.get("targetExamples") or []):
                    if isinstance(cex, dict):
                        _add(f"grammar[{i}].contrast.targetExamples[{j}].zh", cex.get("zh"), True)

    for i, ex in enumerate(block.get("examples") or []):
        if isinstance(ex, dict):
            _add(f"examples[{i}].zh", ex.get("zh"), True)

    reading = block.get("reading")
    if isinstance(reading, dict):
        _add("reading.titleZh", reading.get("titleZh"), True)
        for i, sent in enumerate(reading.get("sentences") or []):
            if isinstance(sent, dict):
                _add(f"reading.sentences[{i}].zh", sent.get("zh"), True)
        for i, q in enumerate(reading.get("questions") or []):
            if isinstance(q, dict):
                _add(f"reading.questions[{i}].promptZh", q.get("promptZh"), True)
                _add(f"reading.questions[{i}].explanation", q.get("explanation"), True)

    for i, line in enumerate(block.get("dialogue") or []):
        if isinstance(line, dict):
            _add(f"dialogue[{i}].zh", line.get("zh"), True)

    for i, lt in enumerate(block.get("listeningTasks") or []):
        if isinstance(lt, dict):
            _add(f"listeningTasks[{i}].promptZh", lt.get("promptZh"), True)
            _add(f"listeningTasks[{i}].explanation", lt.get("explanation"), True)

    for i, wt in enumerate(block.get("writingTasks") or []):
        if isinstance(wt, dict):
            _add(f"writingTasks[{i}].scenarioZh", wt.get("scenarioZh"), True)
            _add(f"writingTasks[{i}].scaffoldHintZh", wt.get("scaffoldHintZh"), False)
            _add(f"writingTasks[{i}].modelZh", wt.get("modelZh"), True)
            _add(f"writingTasks[{i}].explanation", wt.get("explanation"), True)

    for i, ex in enumerate(block.get("exercises") or []):
        if isinstance(ex, dict):
            _add(f"exercises[{i}].promptZh", ex.get("promptZh"), True)
            _add(f"exercises[{i}].explanation", ex.get("explanation"), True)
            for j, pair in enumerate(ex.get("pairs") or []):
                if isinstance(pair, dict):
                    _add(f"exercises[{i}].pairs[{j}].zh", pair.get("zh"), True)
            for j, turn in enumerate(ex.get("contextLines") or []):
                if isinstance(turn, dict):
                    _add(f"exercises[{i}].contextLines[{j}].zh", turn.get("zh"), True)


def _iter_zh_fields(lesson: dict[str, Any]) -> list[tuple[str, str, bool]]:
    """Return (field_path, text, strict_no_hiragana) tuples for all Chinese fields."""
    fields: list[tuple[str, str, bool]] = []

    for top_key in ("titleZh", "backgroundZh"):
        val = lesson.get(top_key)
        if isinstance(val, str) and val.strip():
            fields.append((top_key, val, True))

    tiers = lesson.get("tiers")
    if isinstance(tiers, dict) and tiers:
        if isinstance(lesson.get("canDoZh"), str) and lesson["canDoZh"].strip():
            fields.append(("canDoZh", lesson["canDoZh"], True))
        for tk, tblock in tiers.items():
            if isinstance(tblock, dict):
                _collect_zh_fields_for_block(tblock, f"tiers.{tk}", fields)
    else:
        _collect_zh_fields_for_block(lesson, "", fields)

    return fields


def _iter_ruby_items(lesson: DailyLesson) -> list[tuple[str, str, str | None, str]]:
    """Return (field_path, ja_text, kana_text_or_none, ruby_text) for all ruby-annotated fields."""
    items: list[tuple[str, str, str | None, str]] = []
    for prefix, block in _iter_lesson_blocks(lesson):
        tag = f"{prefix}." if prefix else ""
        for v in block.vocab:
            items.append((f"{tag}vocab.{v.id}.ruby", v.word, v.reading, v.ruby))
        for g in block.grammar:
            items.append((f"{tag}grammar.{g.id}.demoRuby", g.demoJa, g.demoKana, g.demoRuby))
            if g.contrast:
                for m_idx, cex in enumerate(g.contrast.mainExamples or []):
                    items.append((f"{tag}grammar.{g.id}.contrast.mainExamples[{m_idx}].ruby", cex.ja, cex.kana, cex.ruby))
                for t_idx, cex in enumerate(g.contrast.targetExamples or []):
                    items.append((f"{tag}grammar.{g.id}.contrast.targetExamples[{t_idx}].ruby", cex.ja, cex.kana, cex.ruby))
        for ex_item in block.examples:
            items.append((f"{tag}examples.{ex_item.id}.ruby", ex_item.ja, ex_item.kana, ex_item.ruby))
        items.append((f"{tag}reading.titleRuby", block.reading.titleJa, None, block.reading.titleRuby))
        for sent in block.reading.sentences:
            items.append((f"{tag}reading.{sent.id}.ruby", sent.ja, sent.kana, sent.ruby))
        for line in block.dialogue:
            items.append((f"{tag}dialogue.{line.id}.ruby", line.ja, line.kana, line.ruby))
        for lt in block.listeningTasks:
            if lt.type == "listening_cloze":
                items.append((f"{tag}listeningTasks.{lt.id}.audioRuby", lt.audioJa, lt.audioKana, lt.audioRuby))
            elif lt.type == "audio_word_bank":
                items.append((f"{tag}listeningTasks.{lt.id}.targetRuby", lt.targetJa, lt.targetKana, lt.targetRuby))
        for wt in block.writingTasks:
            items.append((f"{tag}writingTasks.{wt.id}.modelRuby", wt.modelJa, wt.modelKana, wt.modelRuby))
        for ex in block.exercises:
            if ex.type == "word_bank":
                items.append((f"{tag}exercises.{ex.id}.targetRuby", ex.targetJa, ex.targetKana, ex.targetRuby))
    return items


def _check_ruby_integrity(lesson: DailyLesson) -> list[str]:
    """Validate that all kanji in `ruby` have furigana and expanded ruby matches `kana`."""
    errors: list[str] = []
    for field_path, ja, kana, ruby in _iter_ruby_items(lesson):
        if not ruby:
            continue
        # 1. No bare kanji left unannotated inside ruby
        stripped = _RUBY_UNIT_RE.sub("", ruby)
        stripped = re.sub(r"《[^《》]*》", "", stripped)
        bare = _BARE_KANJI_RE.findall(stripped)
        if bare:
            errors.append(
                f"{field_path}: 振假名漏標漢字 {''.join(bare)!r}（ruby={ruby!r}）"
            )
            continue

        # 2. Expanded ruby reading must match `kana` when no ASCII/digits are present
        if kana and not _ASCII_ALNUM_RE.search(ja):
            expanded = _RUBY_UNIT_RE.sub(lambda m: m.group(2), ruby)
            expanded = re.sub(r"《[^《》]*》", "", expanded)
            n_exp = normalize_kana_for_compare(expanded).replace("は", "わ").replace("へ", "え")
            n_kana = normalize_kana_for_compare(kana).replace("は", "わ").replace("へ", "え")
            if n_exp and n_kana and n_exp != n_kana:
                errors.append(
                    f"{field_path}: 振假名展開讀音與 kana 不一致（可能漏送假名或誤標）；"
                    f"ruby展開={n_exp!r}，kana={n_kana!r}（ruby={ruby!r}）"
                )
    return errors


def _iter_ja_kana_pairs(lesson: DailyLesson) -> list[tuple[str, str, str]]:
    """Return (field_path, ja_text, kana_text) pairs for SudachiPy reading cross-check."""
    pairs: list[tuple[str, str, str]] = []
    for prefix, block in _iter_lesson_blocks(lesson):
        tag = f"{prefix}." if prefix else ""
        for v in block.vocab:
            pairs.append((f"{tag}vocab.{v.id}.word", v.word, v.reading))
        for g in block.grammar:
            pairs.append((f"{tag}grammar.{g.id}.demo", g.demoJa, g.demoKana))
            if g.contrast:
                for m_idx, cex in enumerate(g.contrast.mainExamples or []):
                    pairs.append((f"{tag}grammar.{g.id}.contrast.mainExamples[{m_idx}]", cex.ja, cex.kana))
                for t_idx, cex in enumerate(g.contrast.targetExamples or []):
                    pairs.append((f"{tag}grammar.{g.id}.contrast.targetExamples[{t_idx}]", cex.ja, cex.kana))
        for ex_item in block.examples:
            pairs.append((f"{tag}examples.{ex_item.id}", ex_item.ja, ex_item.kana))
        for sent in block.reading.sentences:
            pairs.append((f"{tag}reading.{sent.id}", sent.ja, sent.kana))
        for line in block.dialogue:
            pairs.append((f"{tag}dialogue.{line.id}", line.ja, line.kana))
        for lt in block.listeningTasks:
            if lt.type == "listening_cloze":
                pairs.append((f"{tag}listeningTasks.{lt.id}.audio", lt.audioJa, lt.audioKana))
            elif lt.type == "audio_word_bank":
                pairs.append((f"{tag}listeningTasks.{lt.id}.target", lt.targetJa, lt.targetKana))
        for wt in block.writingTasks:
            pairs.append((f"{tag}writingTasks.{wt.id}.model", wt.modelJa, wt.modelKana))
        for ex in block.exercises:
            if ex.type == "word_bank":
                pairs.append((f"{tag}exercises.{ex.id}.target", ex.targetJa, ex.targetKana))
            elif ex.type == "dialogue_reply":
                for idx, turn in enumerate(ex.contextLines):
                    pairs.append((f"{tag}exercises.{ex.id}.context[{idx}]", turn.ja, turn.kana))
    return pairs


def _sudachi_check_pair(
    *,
    field_path: str,
    ja: str,
    kana: str,
    tokenizer: Any,
    split_mode: Any,
) -> tuple[list[str], list[dict[str, Any]]]:
    errors: list[str] = []
    notes: list[dict[str, Any]] = []

    morphemes = list(tokenizer.tokenize(ja, split_mode))
    sudachi_parts: list[str] = []
    seen_watch: set[str] = set()

    for m in morphemes:
        surface = m.surface()
        reading = m.reading_form()
        if surface == "は" and "助詞" in m.part_of_speech():
            sudachi_parts.append("は")
        elif surface == "へ" and "助詞" in m.part_of_speech():
            sudachi_parts.append("へ")
        elif surface == "を" and "助詞" in m.part_of_speech():
            sudachi_parts.append("を")
        else:
            sudachi_parts.append(reading if reading else surface)

        for watch_key, watch_msg in POLYPHONIC_WATCHLIST.items():
            if watch_key in surface and watch_key not in seen_watch:
                seen_watch.add(watch_key)
                notes.append(
                    {
                        "field": field_path,
                        "surface": surface,
                        "watchKey": watch_key,
                        "sudachiReading": katakana_to_hiragana(reading),
                        "sentenceJa": ja,
                        "providedKana": kana,
                        "note": watch_msg,
                    }
                )

    sudachi_norm = normalize_kana_for_compare("".join(sudachi_parts))
    provided_norm = normalize_kana_for_compare(kana)

    sudachi_soft = sudachi_norm.replace("は", "わ").replace("へ", "え")
    provided_soft = provided_norm.replace("は", "わ").replace("へ", "え")

    if sudachi_norm and provided_norm:
        ratio = max(
            SequenceMatcher(None, sudachi_norm, provided_norm).ratio(),
            SequenceMatcher(None, sudachi_soft, provided_soft).ratio(),
        )
        threshold = 0.72 if len(sudachi_norm) <= 6 else 0.80
        if ratio < threshold:
            errors.append(
                f"{field_path}: 假名讀音與 SudachiPy 差異過大（相似度 {ratio:.2f} < {threshold:.2f}）"
                f"；原文={ja!r}，提供={kana!r}，Sudachi={katakana_to_hiragana(''.join(sudachi_parts))!r}"
            )

    return errors, notes


def validate_lesson_dict(
    lesson_data: dict[str, Any],
    *,
    history_vocab_path: Path = HISTORY_VOCAB_PATH,
    history_grammar_path: Path = HISTORY_GRAMMAR_PATH,
) -> ValidationReport:
    """Run all Layer-1 hard programmatic checks on a raw v3 lesson dict."""
    hard_errors: list[str] = []
    warnings: list[str] = []
    pronunciation_notes: list[dict[str, Any]] = []

    # 1. Pydantic v2 schema contract
    lesson_model: DailyLesson | None = None
    try:
        lesson_model = DailyLesson.model_validate(lesson_data)
    except ValidationError as exc:
        for err in exc.errors():
            loc = ".".join(str(x) for x in err.get("loc", ()))
            msg = err.get("msg", "validation error")
            hard_errors.append(f"Schema[{loc}]: {msg}")

    # 2. 365-day vocab dedup, 60-day grammar dedup & v3.2+ contrast dual-example check
    if lesson_model is not None:
        hard_errors.extend(
            check_vocab_history_duplicates(lesson_model, history_vocab_path=history_vocab_path)
        )
        hard_errors.extend(
            check_grammar_history_duplicates(lesson_model, history_grammar_path=history_grammar_path)
        )
        if lesson_model.date >= "2026-12-18":
            for prefix, block in _iter_lesson_blocks(lesson_model):
                tag = f"{prefix}." if prefix else ""
                for g in block.grammar:
                    if g.contrast is not None:
                        if not g.contrast.mainExamples or len(g.contrast.mainExamples) != 2:
                            hard_errors.append(
                                f"{tag}grammar[{g.id}].contrast.mainExamples: 易混淆對比必須為本課文法提供 2 個自然例句（含 ja/kana/ruby/zh）。"
                            )
                        if not g.contrast.targetExamples or len(g.contrast.targetExamples) != 2:
                            hard_errors.append(
                                f"{tag}grammar[{g.id}].contrast.targetExamples: 易混淆對比必須為對比文法「{g.contrast.target}」提供 2 個自然例句（含 ja/kana/ruby/zh）。"
                            )

    # 3. Chinese field checks
    for field_path, text, strict_no_hira in _iter_zh_fields(lesson_data):
        simp = find_pure_simplified_chars(text)
        if simp:
            hard_errors.append(
                f"{field_path}: 含純簡體字 {''.join(simp)!r}（請改用台灣繁體中文）"
            )
        mainland = find_mainland_terms(text)
        if mainland:
            hard_errors.append(
                f"{field_path}: 含大陸用語 {mainland!r}（請改用台灣習慣用語）"
            )
        if strict_no_hira:
            hira = find_unquoted_hiragana(text)
            if len(hira) >= 3:
                hard_errors.append(
                    f"{field_path}: 繁中欄位出現未以「」括起之日文平假名（{''.join(hira[:10])!r}），"
                    "疑為語種漂移；日文舉例請用「」括起，說明文字請用台灣繁體中文。"
                )

    # 4. Ruby completeness & ruby-vs-kana consistency check
    if lesson_model is not None:
        hard_errors.extend(_check_ruby_integrity(lesson_model))

    # 5. SudachiPy reading cross-check & polyphonic notes
    tokenizer, split_mode = _get_sudachi()
    sudachi_ok = tokenizer is not None
    if lesson_model is not None and sudachi_ok:
        for field_path, ja, kana in _iter_ja_kana_pairs(lesson_model):
            errs, notes = _sudachi_check_pair(
                field_path=field_path,
                ja=ja,
                kana=kana,
                tokenizer=tokenizer,
                split_mode=split_mode,
            )
            hard_errors.extend(errs)
            pronunciation_notes.extend(notes)
    elif not sudachi_ok:
        warnings.append("SudachiPy 無法載入，已略過假名讀音交叉比對。")

    return ValidationReport(
        valid=len(hard_errors) == 0,
        hard_errors=hard_errors,
        warnings=warnings,
        pronunciation_notes=pronunciation_notes,
        sudachi_available=sudachi_ok,
    )


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate a jp_daily_duo v3 DailyLesson JSON file.")
    parser.add_argument("--input", required=True, help="Path to raw DailyLesson JSON")
    parser.add_argument("--report-out", default=None, help="Optional path to write JSON validation report")
    parser.add_argument("--history-vocab", default=str(HISTORY_VOCAB_PATH), help="Path to history_vocab.json")
    parser.add_argument("--history-grammar", default=str(HISTORY_GRAMMAR_PATH), help="Path to history_grammar.json")
    args = parser.parse_args(argv)

    in_path = Path(args.input)
    data = json.loads(in_path.read_text(encoding="utf-8"))
    report = validate_lesson_dict(
        data,
        history_vocab_path=Path(args.history_vocab),
        history_grammar_path=Path(args.history_grammar),
    )

    if args.report_out:
        out_path = Path(args.report_out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report.to_dict(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if report.valid:
        print(
            f"[validator] PASS: {in_path.name} "
            f"(polyphonic_notes={len(report.pronunciation_notes)}, sudachi={report.sudachi_available})"
        )
        return 0

    print(f"[validator] FAIL: {in_path.name} ({len(report.hard_errors)} hard errors)")
    for err in report.hard_errors:
        print(f"  - {err}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())

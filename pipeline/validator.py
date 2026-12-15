"""Layer-1 Hard Programmatic Validator for jp_daily_duo.

Validates:
1. Pydantic v2 schema contract (bounds, IDs, ruby integrity, word_bank token reconstruction, anti-leakage).
2. Pure Simplified Chinese character check on Chinese fields only (protecting 「...」/『...』 quotes).
3. Mainland Chinese terminology blocklist check on Chinese fields only (no blind OpenCC rewriting).
4. Unquoted Japanese hiragana drift detection on Chinese explanation/meaning/translation fields.
5. SudachiPy reading cross-check + polyphonic kanji watchlist notes for the Proofreader Subagent.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Sequence

from pydantic import ValidationError

_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from pipeline.schemas import DailyLesson

# ---------------------------------------------------------------------------
# Quote stripping & Japanese drift regexes
# ---------------------------------------------------------------------------
_JP_QUOTE_RE = re.compile(r"「[^「」]*」|『[^『』]*』")
_HIRAGANA_RE = re.compile(r"[\u3041-\u3096]")
_PUNCT_SPACE_RE = re.compile(
    r"[\s\u3000、。，．！？!?「」『』【】（）()\[\]・…―—–\-～~：:;；\"'‘’“”,.　]+"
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


def _iter_zh_fields(lesson: dict[str, Any]) -> list[tuple[str, str, bool]]:
    """Return (field_path, text, strict_no_hiragana) tuples for all Chinese fields."""
    fields: list[tuple[str, str, bool]] = []

    def _add(path: str, val: Any, strict_no_hira: bool = True) -> None:
        if isinstance(val, str) and val.strip():
            fields.append((path, val, strict_no_hira))

    _add("titleZh", lesson.get("titleZh"), True)
    _add("backgroundZh", lesson.get("backgroundZh"), True)

    for i, v in enumerate(lesson.get("vocab") or []):
        if isinstance(v, dict):
            _add(f"vocab[{i}].meaning", v.get("meaning"), True)
            _add(f"vocab[{i}].nuance", v.get("nuance"), True)
            ex = v.get("example")
            if isinstance(ex, dict):
                _add(f"vocab[{i}].example.zh", ex.get("zh"), True)

    for i, g in enumerate(lesson.get("grammar") or []):
        if isinstance(g, dict):
            # connection may legitimately mention Japanese particles/forms without quotes, so strict_no_hira=False
            _add(f"grammar[{i}].connection", g.get("connection"), False)
            _add(f"grammar[{i}].meaning", g.get("meaning"), True)
            _add(f"grammar[{i}].nuance", g.get("nuance"), True)
            contrast = g.get("contrast")
            if isinstance(contrast, dict):
                _add(f"grammar[{i}].contrast.difference", contrast.get("difference"), True)
            for j, ex in enumerate(g.get("examples") or []):
                if isinstance(ex, dict):
                    _add(f"grammar[{i}].examples[{j}].zh", ex.get("zh"), True)

    for i, line in enumerate(lesson.get("dialogue") or []):
        if isinstance(line, dict):
            _add(f"dialogue[{i}].zh", line.get("zh"), True)

    for i, ex in enumerate(lesson.get("exercises") or []):
        if isinstance(ex, dict):
            _add(f"exercises[{i}].promptZh", ex.get("promptZh"), True)
            _add(f"exercises[{i}].explanation", ex.get("explanation"), True)
            for j, pair in enumerate(ex.get("pairs") or []):
                if isinstance(pair, dict):
                    _add(f"exercises[{i}].pairs[{j}].zh", pair.get("zh"), True)
            for j, turn in enumerate(ex.get("contextLines") or []):
                if isinstance(turn, dict):
                    _add(f"exercises[{i}].contextLines[{j}].zh", turn.get("zh"), True)

    return fields


def _iter_ja_kana_pairs(lesson: DailyLesson) -> list[tuple[str, str, str]]:
    """Return (field_path, ja_text, kana_text) pairs for SudachiPy reading cross-check."""
    pairs: list[tuple[str, str, str]] = []
    for v in lesson.vocab:
        pairs.append((f"vocab.{v.id}.word", v.word, v.reading))
        pairs.append((f"vocab.{v.id}.example", v.example.ja, v.example.kana))
    for g in lesson.grammar:
        for idx, ex in enumerate(g.examples):
            pairs.append((f"grammar.{g.id}.examples[{idx}]", ex.ja, ex.kana))
    for line in lesson.dialogue:
        pairs.append((f"dialogue.{line.id}", line.ja, line.kana))
    for ex in lesson.exercises:
        if ex.type == "listening_choice":
            pairs.append((f"exercises.{ex.id}.audio", ex.audioJa, ex.audioKana))
        elif ex.type == "word_bank":
            pairs.append((f"exercises.{ex.id}.target", ex.targetJa, ex.targetKana))
        elif ex.type == "dialogue_reply":
            for idx, turn in enumerate(ex.contextLines):
                pairs.append((f"exercises.{ex.id}.context[{idx}]", turn.ja, turn.kana))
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
        # Handle particle は/へ/を phonetic spellings softly via normalization below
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

    # Also allow particle は↔わ / へ↔え minor difference
    sudachi_soft = sudachi_norm.replace("は", "わ").replace("へ", "え")
    provided_soft = provided_norm.replace("は", "わ").replace("へ", "え")

    if sudachi_norm and provided_norm:
        ratio = max(
            SequenceMatcher(None, sudachi_norm, provided_norm).ratio(),
            SequenceMatcher(None, sudachi_soft, provided_soft).ratio(),
        )
        # Strict threshold catches hallucinated readings like びようかいでん / つかいかせ
        threshold = 0.72 if len(sudachi_norm) <= 6 else 0.80
        if ratio < threshold:
            errors.append(
                f"{field_path}: 假名讀音與 SudachiPy 差異過大（相似度 {ratio:.2f} < {threshold:.2f}）"
                f"；原文={ja!r}，提供={kana!r}，Sudachi={katakana_to_hiragana(''.join(sudachi_parts))!r}"
            )

    return errors, notes


def validate_lesson_dict(lesson_data: dict[str, Any]) -> ValidationReport:
    """Run all Layer-1 hard programmatic checks on a raw lesson dict."""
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

    # 2. Chinese field checks (Taiwan Traditional Chinese, no Mainland terms, no unquoted Japanese drift)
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

    # 3. SudachiPy reading cross-check & polyphonic notes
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
    parser = argparse.ArgumentParser(description="Validate a jp_daily_duo DailyLesson JSON file.")
    parser.add_argument("--input", required=True, help="Path to raw DailyLesson JSON")
    parser.add_argument("--report-out", default=None, help="Optional path to write JSON validation report")
    args = parser.parse_args(argv)

    in_path = Path(args.input)
    data = json.loads(in_path.read_text(encoding="utf-8"))
    report = validate_lesson_dict(data)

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

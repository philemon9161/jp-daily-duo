"""Pydantic v2 data contracts for jp_daily_duo (N5-N3 daily Duolingo lessons)."""

from __future__ import annotations

import re
from typing import Annotated, Any, Literal, Union
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from pipeline.config import (
    CATEGORY_CODE_TO_NAME,
    DATE_RE,
    EXERCISE_TYPE_BOUNDS,
    GRAMMAR_EXAMPLES_COUNT,
    ISO_WEEK_RE,
    MAX_DIALOGUE_LINES,
    MAX_EXERCISES,
    MAX_GRAMMAR,
    MAX_VOCAB,
    MIN_DIALOGUE_LINES,
    MIN_EXERCISES,
    MIN_GRAMMAR,
    MIN_GRAMMAR_CONTRASTS,
    MIN_VERB_COLLOCATIONS,
    MIN_VOCAB,
    SCHEMA_VERSION,
    date_to_iso_week,
    parse_date_str,
)

# ---------------------------------------------------------------------------
# Literals & Regexes
# ---------------------------------------------------------------------------
CategoryCodeLiteral = Literal[
    "life",
    "work_travel",
    "social",
    "culture",
    "med_tech",
    "drama_anime",
    "review",
]
JlptLevelLiteral = Literal["N5", "N4", "N3"]
VoiceLiteral = Literal["female", "male"]
SpeakerLiteral = Literal["A", "B"]

VOCAB_ID_RE = re.compile(r"^v-[a-z0-9]+(?:-[a-z0-9]+)*$")
GRAMMAR_ID_RE = re.compile(r"^g-[a-z0-9]+(?:-[a-z0-9]+)*$")
LINE_ID_RE = re.compile(r"^L0[1-9]$")
EXERCISE_ID_RE = re.compile(r"^q(0[1-9]|1[0-5])$")

KANJI_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆〇]")
RUBY_BRACKET_RE = re.compile(r"《([^《》]*)》")
RUBY_KANA_ONLY_RE = re.compile(r"^[\u3041-\u3096\u30A1-\u30F6ー]+$")
QUIZ_BLANK_RE = re.compile(r"（\s*）|\(\s*\)|_{2,}|＿{2,}|□+|【\s*】|\[\s*\]")
QUIZ_QUOTED_TERM_RE = re.compile(r"[「『]([^「」『』]+)[」』]")


def contains_kanji(text: str) -> bool:
    return bool(KANJI_RE.search(text))


def strip_ruby_annotations(ruby_text: str) -> str:
    return RUBY_BRACKET_RE.sub("", ruby_text)


def validate_ruby_matches_base(base_text: str, ruby_text: str, field_name: str = "ruby") -> str:
    """Validate that `漢字《かな》` markup has valid kana readings and strips to base_text."""
    if not ruby_text or not ruby_text.strip():
        raise ValueError(f"{field_name} must not be empty.")
    # Check unbalanced or nested brackets
    depth = 0
    for ch in ruby_text:
        if ch == "《":
            depth += 1
            if depth > 1:
                raise ValueError(f"{field_name} has nested '《' brackets: {ruby_text!r}")
        elif ch == "》":
            depth -= 1
            if depth < 0:
                raise ValueError(f"{field_name} has unmatched '》' bracket: {ruby_text!r}")
    if depth != 0:
        raise ValueError(f"{field_name} has unclosed '《' bracket: {ruby_text!r}")

    for reading in RUBY_BRACKET_RE.findall(ruby_text):
        if not reading or not RUBY_KANA_ONLY_RE.match(reading):
            raise ValueError(
                f"{field_name} reading 《{reading}》 must contain only hiragana/katakana/ー: {ruby_text!r}"
            )

    stripped = strip_ruby_annotations(ruby_text)
    if stripped != base_text:
        raise ValueError(
            f"{field_name} stripped text {stripped!r} does not match base text {base_text!r}"
        )

    # If base text contains kanji, ruby should annotate at least one reading
    if contains_kanji(base_text) and "《" not in ruby_text:
        raise ValueError(
            f"{field_name} is missing furigana 《...》 annotations for kanji text: {base_text!r}"
        )
    return ruby_text


def validate_http_url(url: str) -> str:
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError(f"Invalid http(s) URL: {url!r}")
    return cleaned


def find_quiz_leakage_reason(
    prompt: str,
    answer: str,
    options: list[str] | tuple[str, ...],
) -> str | None:
    """Detect answer leakage in multiple-choice prompts."""
    prm = prompt.strip()
    ans = answer.strip()
    if len(ans) >= 2 and ans in prm:
        return (
            f"題幹直接洩漏正確答案 {ans!r}（題幹：{prm!r}）；請改用挖空句（　　）或繁中語意選項。"
        )
    if not QUIZ_BLANK_RE.search(prm):
        quoted_terms: set[str] = set()
        for match in QUIZ_QUOTED_TERM_RE.findall(prm):
            cleaned = match.strip().lstrip("～〜~").strip()
            if len(cleaned) >= 2:
                quoted_terms.add(cleaned)
        for opt in options:
            opt_clean = str(opt).strip().lstrip("～〜~").strip()
            if len(opt_clean) >= 2 and opt_clean in quoted_terms:
                return (
                    f"非填空題選項 {opt!r} 直接重複題幹引號關鍵詞（題幹：{prm!r}）；請避免洩題。"
                )
    return None


# ---------------------------------------------------------------------------
# Core Lesson Models
# ---------------------------------------------------------------------------
class SourceLink(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str = Field(min_length=1)
    url: str = Field(min_length=1)
    source: str = Field(default="")

    @field_validator("url")
    @classmethod
    def _check_url(cls, v: str) -> str:
        return validate_http_url(v)


class ExampleSentence(BaseModel):
    model_config = ConfigDict(extra="ignore")

    ja: str = Field(min_length=1)
    kana: str = Field(min_length=1)
    ruby: str = Field(min_length=1)
    zh: str = Field(min_length=1)
    audioPath: str | None = None

    @field_validator("kana")
    @classmethod
    def _check_kana_no_kanji(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"kana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_ruby(self) -> "ExampleSentence":
        validate_ruby_matches_base(self.ja, self.ruby, "example.ruby")
        return self


class VocabItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=3)
    word: str = Field(min_length=1)
    reading: str = Field(min_length=1)
    ruby: str = Field(min_length=1)
    pos: str = Field(min_length=1)
    isVerbOrCollocation: bool = Field(default=False)
    level: JlptLevelLiteral
    meaning: str = Field(min_length=1)
    nuance: str = Field(min_length=4)
    example: ExampleSentence
    audioPath: str | None = None

    @field_validator("id")
    @classmethod
    def _check_id(cls, v: str) -> str:
        if not VOCAB_ID_RE.match(v):
            raise ValueError(f"Invalid vocab id {v!r} (expected ^v-[a-z0-9-]+$)")
        return v

    @field_validator("reading")
    @classmethod
    def _check_reading_no_kanji(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"vocab.reading must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_ruby(self) -> "VocabItem":
        validate_ruby_matches_base(self.word, self.ruby, f"vocab[{self.id}].ruby")
        return self


class GrammarContrast(BaseModel):
    model_config = ConfigDict(extra="ignore")

    target: str = Field(min_length=1)
    difference: str = Field(min_length=8)
    wrongExample: str | None = None
    rightExample: str | None = None


class GrammarItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=3)
    pattern: str = Field(min_length=1)
    level: JlptLevelLiteral
    connection: str = Field(min_length=2)
    meaning: str = Field(min_length=2)
    nuance: str = Field(min_length=8)
    contrast: GrammarContrast | None = None
    examples: list[ExampleSentence] = Field(
        min_length=GRAMMAR_EXAMPLES_COUNT,
        max_length=GRAMMAR_EXAMPLES_COUNT,
    )

    @field_validator("id")
    @classmethod
    def _check_id(cls, v: str) -> str:
        if not GRAMMAR_ID_RE.match(v):
            raise ValueError(f"Invalid grammar id {v!r} (expected ^g-[a-z0-9-]+$)")
        return v


class DialogueLine(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=3)
    speaker: SpeakerLiteral
    speakerName: str = Field(min_length=1)
    voice: VoiceLiteral
    ja: str = Field(min_length=1)
    kana: str = Field(min_length=1)
    ruby: str = Field(min_length=1)
    zh: str = Field(min_length=1)
    audioPath: str | None = None

    @field_validator("id")
    @classmethod
    def _check_id(cls, v: str) -> str:
        if not LINE_ID_RE.match(v):
            raise ValueError(f"Invalid dialogue line id {v!r} (expected L01..L09)")
        return v

    @field_validator("kana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"dialogue.kana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_ruby(self) -> "DialogueLine":
        validate_ruby_matches_base(self.ja, self.ruby, f"dialogue[{self.id}].ruby")
        return self


# ---------------------------------------------------------------------------
# 5 Duolingo Interactive Exercise Types
# ---------------------------------------------------------------------------
class ExerciseBase(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=3)
    level: JlptLevelLiteral
    explanation: str = Field(min_length=8)
    linkedIds: list[str] = Field(min_length=1)

    @field_validator("id")
    @classmethod
    def _check_ex_id(cls, v: str) -> str:
        if not EXERCISE_ID_RE.match(v):
            raise ValueError(f"Invalid exercise id {v!r} (expected q01..q15)")
        return v


class MatchPair(BaseModel):
    model_config = ConfigDict(extra="ignore")

    ja: str = Field(min_length=1)
    reading: str = Field(min_length=1)
    zh: str = Field(min_length=1)

    @field_validator("reading")
    @classmethod
    def _check_reading(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"match_pairs reading must not contain kanji: {v!r}")
        return v


class MatchPairsExercise(ExerciseBase):
    type: Literal["match_pairs"] = "match_pairs"
    promptZh: str = Field(default="將日文詞彙與對應的中文意思配對")
    pairs: list[MatchPair] = Field(min_length=4, max_length=5)

    @model_validator(mode="after")
    def _check_unique_pairs(self) -> "MatchPairsExercise":
        ja_set = {p.ja.strip() for p in self.pairs}
        zh_set = {p.zh.strip() for p in self.pairs}
        if len(ja_set) != len(self.pairs):
            raise ValueError(f"{self.id}: match_pairs has duplicate Japanese items")
        if len(zh_set) != len(self.pairs):
            raise ValueError(f"{self.id}: match_pairs has duplicate Chinese items")
        return self


class ListeningChoiceExercise(ExerciseBase):
    type: Literal["listening_choice"] = "listening_choice"
    promptZh: str = Field(min_length=4)
    audioJa: str = Field(min_length=2)
    audioKana: str = Field(min_length=2)
    audioRuby: str = Field(min_length=2)
    audioVoice: VoiceLiteral = "female"
    audioPath: str | None = None
    options: list[str] = Field(min_length=4, max_length=4)
    answer: str = Field(min_length=1)

    @field_validator("audioKana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"listening_choice audioKana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_listening(self) -> "ListeningChoiceExercise":
        validate_ruby_matches_base(self.audioJa, self.audioRuby, f"{self.id}.audioRuby")
        stripped = [o.strip() for o in self.options]
        if any(not o for o in stripped) or len(set(stripped)) != 4:
            raise ValueError(f"{self.id}: options must be 4 unique non-empty strings")
        if self.answer.strip() not in stripped:
            raise ValueError(f"{self.id}: answer {self.answer!r} not in options")
        leak = find_quiz_leakage_reason(self.promptZh, self.answer, stripped)
        if leak:
            raise ValueError(f"{self.id}: {leak}")
        return self


class ClozeChoiceExercise(ExerciseBase):
    type: Literal["cloze_choice"] = "cloze_choice"
    promptJa: str = Field(min_length=4)
    promptKana: str = Field(min_length=4)
    promptZh: str = Field(min_length=2)
    options: list[str] = Field(min_length=4, max_length=4)
    answer: str = Field(min_length=1)
    audioJa: str = Field(min_length=4)
    audioPath: str | None = None

    @field_validator("promptKana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"cloze_choice promptKana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_cloze(self) -> "ClozeChoiceExercise":
        if not QUIZ_BLANK_RE.search(self.promptJa):
            raise ValueError(
                f"{self.id}: cloze_choice promptJa must include a blank placeholder like （　　）"
            )
        stripped = [o.strip() for o in self.options]
        if any(not o for o in stripped) or len(set(stripped)) != 4:
            raise ValueError(f"{self.id}: options must be 4 unique non-empty strings")
        if self.answer.strip() not in stripped:
            raise ValueError(f"{self.id}: answer {self.answer!r} not in options")
        leak = find_quiz_leakage_reason(self.promptJa, self.answer, stripped)
        if leak:
            raise ValueError(f"{self.id}: {leak}")
        return self


class WordBankExercise(ExerciseBase):
    type: Literal["word_bank"] = "word_bank"
    promptZh: str = Field(min_length=4)
    targetJa: str = Field(min_length=4)
    targetKana: str = Field(min_length=4)
    targetRuby: str = Field(min_length=4)
    answerTokens: list[str] = Field(min_length=3, max_length=12)
    distractors: list[str] = Field(min_length=1, max_length=2)
    audioPath: str | None = None

    @field_validator("targetKana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"word_bank targetKana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_word_bank(self) -> "WordBankExercise":
        validate_ruby_matches_base(self.targetJa, self.targetRuby, f"{self.id}.targetRuby")
        if any(not t or not t.strip() for t in self.answerTokens):
            raise ValueError(f"{self.id}: answerTokens must not contain empty strings")
        reconstructed = "".join(self.answerTokens)
        if reconstructed != self.targetJa:
            raise ValueError(
                f"{self.id}: ''.join(answerTokens)={reconstructed!r} != targetJa={self.targetJa!r}"
            )
        if any(not d or not d.strip() for d in self.distractors):
            raise ValueError(f"{self.id}: distractors must not contain empty strings")
        if len(set(self.distractors)) != len(self.distractors):
            raise ValueError(f"{self.id}: distractors must be unique")
        overlap = set(self.answerTokens) & set(self.distractors)
        if overlap:
            raise ValueError(f"{self.id}: distractors overlap with answerTokens: {sorted(overlap)}")
        return self


class DialogueContextTurn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    speaker: str = Field(min_length=1)
    voice: VoiceLiteral = "female"
    ja: str = Field(min_length=1)
    kana: str = Field(min_length=1)
    zh: str = Field(min_length=1)

    @field_validator("kana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"dialogue_reply context kana must not contain kanji: {v!r}")
        return v


class DialogueReplyExercise(ExerciseBase):
    type: Literal["dialogue_reply"] = "dialogue_reply"
    contextLines: list[DialogueContextTurn] = Field(min_length=2, max_length=3)
    promptZh: str = Field(default="請選出最自然、符合語境的回應")
    options: list[str] = Field(min_length=4, max_length=4)
    answer: str = Field(min_length=1)
    audioJa: str = Field(min_length=2)
    audioPath: str | None = None

    @model_validator(mode="after")
    def _check_reply(self) -> "DialogueReplyExercise":
        stripped = [o.strip() for o in self.options]
        if any(not o for o in stripped) or len(set(stripped)) != 4:
            raise ValueError(f"{self.id}: options must be 4 unique non-empty strings")
        if self.answer.strip() not in stripped:
            raise ValueError(f"{self.id}: answer {self.answer!r} not in options")
        leak = find_quiz_leakage_reason(self.promptZh, self.answer, stripped)
        if leak:
            raise ValueError(f"{self.id}: {leak}")
        return self


ExerciseUnion = Annotated[
    Union[
        MatchPairsExercise,
        ListeningChoiceExercise,
        ClozeChoiceExercise,
        WordBankExercise,
        DialogueReplyExercise,
    ],
    Field(discriminator="type"),
]


# ---------------------------------------------------------------------------
# DailyLesson Root Contract
# ---------------------------------------------------------------------------
class DailyLesson(BaseModel):
    model_config = ConfigDict(extra="ignore")

    schemaVersion: str = Field(default=SCHEMA_VERSION)
    date: str = Field(min_length=10, max_length=10)
    week: str = Field(min_length=8, max_length=8)
    weekday: int = Field(ge=0, le=6)
    categoryCode: CategoryCodeLiteral
    categoryName: str = Field(min_length=1)
    titleZh: str = Field(min_length=4)
    subtitleJa: str = Field(min_length=4)
    backgroundZh: str = Field(min_length=20)
    sources: list[SourceLink] = Field(default_factory=list, max_length=3)
    vocab: list[VocabItem] = Field(min_length=MIN_VOCAB, max_length=MAX_VOCAB)
    grammar: list[GrammarItem] = Field(min_length=MIN_GRAMMAR, max_length=MAX_GRAMMAR)
    dialogue: list[DialogueLine] = Field(min_length=MIN_DIALOGUE_LINES, max_length=MAX_DIALOGUE_LINES)
    exercises: list[ExerciseUnion] = Field(min_length=MIN_EXERCISES, max_length=MAX_EXERCISES)
    reviewMeta: dict[str, Any] | None = None

    @model_validator(mode="after")
    def _validate_lesson_consistency(self) -> "DailyLesson":
        # 1. Date / week / weekday consistency
        if not DATE_RE.match(self.date):
            raise ValueError(f"Invalid date: {self.date!r}")
        d = parse_date_str(self.date)
        if not ISO_WEEK_RE.match(self.week):
            raise ValueError(f"Invalid ISO week: {self.week!r}")
        expected_week = date_to_iso_week(d)
        if self.week != expected_week:
            raise ValueError(f"week {self.week!r} does not match date {self.date!r} (expected {expected_week!r})")
        if self.weekday != d.weekday():
            raise ValueError(f"weekday {self.weekday} does not match date {self.date!r} (expected {d.weekday()})")

        # 2. Category name consistency
        expected_cat_name = CATEGORY_CODE_TO_NAME[self.categoryCode]
        if self.categoryName != expected_cat_name:
            raise ValueError(
                f"categoryName {self.categoryName!r} does not match categoryCode {self.categoryCode!r} "
                f"(expected {expected_cat_name!r})"
            )

        # 3. Non-review lessons must include 1-3 source links
        if self.categoryCode != "review" and len(self.sources) < 1:
            raise ValueError("Non-review daily lesson must include at least 1 news source link.")

        # 4. Vocab uniqueness & verb/collocation minimum
        vocab_ids = [v.id for v in self.vocab]
        if len(set(vocab_ids)) != len(vocab_ids):
            raise ValueError(f"Duplicate vocab IDs: {vocab_ids}")
        verb_count = sum(
            1
            for v in self.vocab
            if v.isVerbOrCollocation or ("動詞" in v.pos) or ("搭配" in v.pos) or ("慣用" in v.pos)
        )
        if verb_count < MIN_VERB_COLLOCATIONS:
            raise ValueError(
                f"Lesson must include at least {MIN_VERB_COLLOCATIONS} verbs or verb collocations (got {verb_count})."
            )

        # 5. Grammar uniqueness & at least 1 contrast
        grammar_ids = [g.id for g in self.grammar]
        if len(set(grammar_ids)) != len(grammar_ids):
            raise ValueError(f"Duplicate grammar IDs: {grammar_ids}")
        contrast_count = sum(1 for g in self.grammar if g.contrast is not None)
        if contrast_count < MIN_GRAMMAR_CONTRASTS:
            raise ValueError(
                f"Lesson must include at least {MIN_GRAMMAR_CONTRASTS} grammar contrast comparison."
            )

        # 6. Dialogue IDs unique & sequential
        line_ids = [line.id for line in self.dialogue]
        if len(set(line_ids)) != len(line_ids):
            raise ValueError(f"Duplicate dialogue line IDs: {line_ids}")

        # 7. Exercise IDs unique, all 5 types within bounds, linkedIds valid
        ex_ids = [ex.id for ex in self.exercises]
        if len(set(ex_ids)) != len(ex_ids):
            raise ValueError(f"Duplicate exercise IDs: {ex_ids}")

        counts: dict[str, int] = {k: 0 for k in EXERCISE_TYPE_BOUNDS}
        for ex in self.exercises:
            counts[ex.type] = counts.get(ex.type, 0) + 1
        for ex_type, (lo, hi) in EXERCISE_TYPE_BOUNDS.items():
            cnt = counts.get(ex_type, 0)
            if not (lo <= cnt <= hi):
                raise ValueError(
                    f"Exercise type {ex_type!r} count must be in [{lo}, {hi}], got {cnt}"
                )

        valid_targets = set(vocab_ids) | set(grammar_ids)
        for ex in self.exercises:
            unknown = [lid for lid in ex.linkedIds if lid not in valid_targets]
            if unknown:
                raise ValueError(
                    f"Exercise {ex.id} has linkedIds not present in lesson vocab/grammar: {unknown}"
                )

        # 8. Mixed N5-N3 level check: should have at least 2 distinct levels across the lesson
        all_levels = (
            {v.level for v in self.vocab}
            | {g.level for g in self.grammar}
            | {e.level for e in self.exercises}
        )
        if len(all_levels) < 2:
            raise ValueError(
                f"Daily lesson should mix N5-N3 difficulty levels (at least 2 distinct levels, got {sorted(all_levels)})"
            )

        return self


# ---------------------------------------------------------------------------
# Candidate & History Models
# ---------------------------------------------------------------------------
class CandidateItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    categoryCode: CategoryCodeLiteral
    sourceId: str
    sourceName: str
    title: str
    summary: str = ""
    url: str
    publishedAt: str | None = None


class HistoryEntry(BaseModel):
    model_config = ConfigDict(extra="ignore")

    date: str
    week: str
    categoryCode: CategoryCodeLiteral
    titleZh: str
    subtitleJa: str
    titleKey: str
    urls: list[str] = Field(default_factory=list)


class HistoryTopicsFile(BaseModel):
    model_config = ConfigDict(extra="ignore")

    schemaVersion: str = Field(default=SCHEMA_VERSION)
    updatedAt: str = Field(default="")
    entries: list[HistoryEntry] = Field(default_factory=list)

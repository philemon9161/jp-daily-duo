"""Pydantic v2 data contracts for jp_daily_duo v3 (Japanese textbook-style N5-N3 daily lessons)."""

from __future__ import annotations

import re
from typing import Annotated, Any, Literal, Union
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from pipeline.config import (
    CATEGORY_CODE_TO_NAME,
    DATE_RE,
    DEFAULT_DIFFICULTY,
    EXERCISE_TYPE_BOUNDS,
    ISO_WEEK_RE,
    LISTENING_TYPE_BOUNDS,
    MAX_DIALOGUE_LINES,
    MAX_EXAMPLES,
    MAX_EXERCISES,
    MAX_GRAMMAR,
    MAX_LISTENING_TASKS,
    MAX_READING_SENTENCES,
    MAX_VOCAB,
    MAX_WRITING_BLANKS,
    MAX_WRITING_TASKS,
    MIN_CORE_GRAMMAR,
    MIN_DIALOGUE_LINES,
    MIN_EXAMPLES,
    MIN_EXERCISES,
    MIN_GRAMMAR,
    MIN_GRAMMAR_CONTRASTS,
    MIN_LISTENING_TASKS,
    MIN_READING_SENTENCES,
    MIN_VERB_COLLOCATIONS,
    MIN_VOCAB,
    MIN_WRITING_BLANKS,
    MIN_WRITING_TASKS,
    READING_QUESTIONS_COUNT,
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
JlptLevelLiteral = Literal["N5", "N4", "N3", "N2"]
DifficultyLiteral = Literal["beginner", "intermediate", "advanced"]
VoiceLiteral = Literal["female", "male"]
SpeakerLiteral = Literal["A", "B"]
GrammarTierLiteral = Literal["core", "support"]

VOCAB_ID_RE = re.compile(r"^v-[a-z0-9]+(?:-[a-z0-9]+)*$")
GRAMMAR_ID_RE = re.compile(r"^g-[a-z0-9]+(?:-[a-z0-9]+)*$")
EXAMPLE_ID_RE = re.compile(r"^E(0[1-9]|1[0-5])$")
READING_SENT_ID_RE = re.compile(r"^R0[1-6]$")
READING_Q_ID_RE = re.compile(r"^rq0[1-3]$")
LINE_ID_RE = re.compile(r"^L0[1-9]$")
LISTENING_ID_RE = re.compile(r"^lt0[1-6]$")
WRITING_ID_RE = re.compile(r"^wt0[1-3]$")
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


def _check_four_options(item_id: str, options: list[str], answer: str) -> list[str]:
    stripped = [o.strip() for o in options]
    if any(not o for o in stripped) or len(set(stripped)) != 4:
        raise ValueError(f"{item_id}: options must be 4 unique non-empty strings")
    if answer.strip() not in stripped:
        raise ValueError(f"{item_id}: answer {answer!r} not in options")
    return stripped


# ---------------------------------------------------------------------------
# Core Content Models (Vocab, Grammar, Shared Example Pool, Reading, Dialogue)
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
    exampleIds: list[str] = Field(min_length=1)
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


class ContrastExample(BaseModel):
    model_config = ConfigDict(extra="ignore")

    ja: str = Field(min_length=4)
    kana: str = Field(min_length=4)
    ruby: str = Field(min_length=4)
    zh: str = Field(min_length=2)
    audioPath: str | None = None

    @field_validator("kana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"contrast example kana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_ruby(self) -> "ContrastExample":
        validate_ruby_matches_base(self.ja, self.ruby, "contrast.example.ruby")
        return self


class GrammarContrast(BaseModel):
    model_config = ConfigDict(extra="ignore")

    target: str = Field(min_length=1)
    difference: str = Field(min_length=8)
    wrongExample: str | None = None
    rightExample: str | None = None
    mainExamples: list[ContrastExample] | None = None
    targetExamples: list[ContrastExample] | None = None

    @model_validator(mode="after")
    def _check_contrast_examples(self) -> "GrammarContrast":
        if self.mainExamples is not None and len(self.mainExamples) != 2:
            raise ValueError(
                f"contrast.mainExamples must contain exactly 2 examples (got {len(self.mainExamples)})"
            )
        if self.targetExamples is not None and len(self.targetExamples) != 2:
            raise ValueError(
                f"contrast.targetExamples must contain exactly 2 examples (got {len(self.targetExamples)})"
            )
        return self


def clean_grammar_pattern_for_tts(pattern: str) -> str:
    """Strip tilde/placeholder markers so TTS speaks only the core grammar pattern."""
    cleaned = re.sub(r"[～〜~・／/（）()\[\]［］＿_]+", " ", pattern)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned or pattern.strip()


def _check_bilingual_ja_fields(
    item_id: str,
    prompt_ja: str | None,
    prompt_ruby: str | None,
    options_ja: list[str] | None,
    options_ruby: list[str] | None,
    answer_ja: str | None,
) -> None:
    if prompt_ja is not None and prompt_ruby is not None:
        validate_ruby_matches_base(prompt_ja, prompt_ruby, f"{item_id}.promptRuby")
    if options_ja is not None:
        if answer_ja is None or not answer_ja.strip():
            raise ValueError(f"{item_id}: answerJa is required when optionsJa is provided")
        _check_four_options(f"{item_id}.optionsJa", options_ja, answer_ja)
        if options_ruby is not None:
            if len(options_ruby) != 4:
                raise ValueError(f"{item_id}: optionsRuby must have 4 items matching optionsJa")
            for idx, (base_opt, rb_opt) in enumerate(zip(options_ja, options_ruby)):
                validate_ruby_matches_base(base_opt, rb_opt, f"{item_id}.optionsRuby[{idx}]")


class GrammarItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=3)
    pattern: str = Field(min_length=1)
    tier: GrammarTierLiteral = "core"
    level: JlptLevelLiteral
    connection: str = Field(min_length=2)
    meaning: str = Field(min_length=2)
    nuance: str = Field(min_length=8)
    patternAudioPath: str | None = None
    demoJa: str = Field(min_length=4)
    demoKana: str = Field(min_length=4)
    demoRuby: str = Field(min_length=4)
    demoZh: str = Field(min_length=2)
    demoAudioPath: str | None = None
    contrast: GrammarContrast | None = None
    exampleIds: list[str] = Field(min_length=1)

    @field_validator("id")
    @classmethod
    def _check_id(cls, v: str) -> str:
        if not GRAMMAR_ID_RE.match(v):
            raise ValueError(f"Invalid grammar id {v!r} (expected ^g-[a-z0-9-]+$)")
        return v

    @field_validator("demoKana")
    @classmethod
    def _check_demo_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"grammar.demoKana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_demo_ruby(self) -> "GrammarItem":
        validate_ruby_matches_base(self.demoJa, self.demoRuby, f"grammar[{self.id}].demoRuby")
        return self


class PoolExample(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=3)
    ja: str = Field(min_length=4)
    kana: str = Field(min_length=4)
    ruby: str = Field(min_length=4)
    zh: str = Field(min_length=2)
    level: JlptLevelLiteral
    voice: VoiceLiteral = "female"
    vocabIds: list[str] = Field(min_length=1)
    grammarIds: list[str] = Field(default_factory=list)
    audioPath: str | None = None

    @field_validator("id")
    @classmethod
    def _check_id(cls, v: str) -> str:
        if not EXAMPLE_ID_RE.match(v):
            raise ValueError(f"Invalid example id {v!r} (expected E01..E15)")
        return v

    @field_validator("kana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"example.kana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_ruby(self) -> "PoolExample":
        validate_ruby_matches_base(self.ja, self.ruby, f"examples[{self.id}].ruby")
        return self


class ReadingSentence(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=3)
    ja: str = Field(min_length=4)
    kana: str = Field(min_length=4)
    ruby: str = Field(min_length=4)
    zh: str = Field(min_length=2)
    highlightVocabIds: list[str] = Field(default_factory=list)
    audioPath: str | None = None

    @field_validator("id")
    @classmethod
    def _check_id(cls, v: str) -> str:
        if not READING_SENT_ID_RE.match(v):
            raise ValueError(f"Invalid reading sentence id {v!r} (expected R01..R06)")
        return v

    @field_validator("kana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"reading.kana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_ruby(self) -> "ReadingSentence":
        validate_ruby_matches_base(self.ja, self.ruby, f"reading[{self.id}].ruby")
        return self


class ReadingQuestion(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=4)
    level: JlptLevelLiteral
    promptZh: str = Field(min_length=4)
    promptJa: str | None = None
    promptRuby: str | None = None
    options: list[str] = Field(min_length=4, max_length=4)
    answer: str = Field(min_length=1)
    optionsJa: list[str] | None = None
    optionsRuby: list[str] | None = None
    answerJa: str | None = None
    explanation: str = Field(min_length=8)
    linkedIds: list[str] = Field(min_length=1)

    @field_validator("id")
    @classmethod
    def _check_id(cls, v: str) -> str:
        if not READING_Q_ID_RE.match(v):
            raise ValueError(f"Invalid reading question id {v!r} (expected rq01..rq03)")
        return v

    @model_validator(mode="after")
    def _check_question(self) -> "ReadingQuestion":
        stripped = _check_four_options(self.id, self.options, self.answer)
        leak = find_quiz_leakage_reason(self.promptZh, self.answer, stripped)
        if leak:
            raise ValueError(f"{self.id}: {leak}")
        _check_bilingual_ja_fields(
            self.id,
            self.promptJa,
            self.promptRuby,
            self.optionsJa,
            self.optionsRuby,
            self.answerJa,
        )
        return self


class ReadingPassage(BaseModel):
    model_config = ConfigDict(extra="ignore")

    titleJa: str = Field(min_length=3)
    titleRuby: str = Field(min_length=3)
    titleZh: str = Field(min_length=3)
    sentences: list[ReadingSentence] = Field(
        min_length=MIN_READING_SENTENCES,
        max_length=MAX_READING_SENTENCES,
    )
    questions: list[ReadingQuestion] = Field(
        min_length=READING_QUESTIONS_COUNT,
        max_length=READING_QUESTIONS_COUNT,
    )

    @model_validator(mode="after")
    def _check_reading(self) -> "ReadingPassage":
        validate_ruby_matches_base(self.titleJa, self.titleRuby, "reading.titleRuby")
        sids = [s.id for s in self.sentences]
        if len(set(sids)) != len(sids):
            raise ValueError(f"Duplicate reading sentence IDs: {sids}")
        qids = [q.id for q in self.questions]
        if len(set(qids)) != len(qids):
            raise ValueError(f"Duplicate reading question IDs: {qids}")
        return self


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
# Interactive Listening Tasks (3 types)
# ---------------------------------------------------------------------------
class ListeningTaskBase(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=4)
    level: JlptLevelLiteral
    promptZh: str = Field(min_length=4)
    explanation: str = Field(min_length=8)
    linkedIds: list[str] = Field(min_length=1)

    @field_validator("id")
    @classmethod
    def _check_id(cls, v: str) -> str:
        if not LISTENING_ID_RE.match(v):
            raise ValueError(f"Invalid listening task id {v!r} (expected lt01..lt06)")
        return v


class DialogueComprehensionTask(ListeningTaskBase):
    type: Literal["dialogue_comprehension"] = "dialogue_comprehension"
    focusLineIds: list[str] = Field(default_factory=list)
    promptJa: str | None = None
    promptRuby: str | None = None
    options: list[str] = Field(min_length=4, max_length=4)
    answer: str = Field(min_length=1)
    optionsJa: list[str] | None = None
    optionsRuby: list[str] | None = None
    answerJa: str | None = None

    @model_validator(mode="after")
    def _check_comp(self) -> "DialogueComprehensionTask":
        stripped = _check_four_options(self.id, self.options, self.answer)
        leak = find_quiz_leakage_reason(self.promptZh, self.answer, stripped)
        if leak:
            raise ValueError(f"{self.id}: {leak}")
        _check_bilingual_ja_fields(
            self.id,
            self.promptJa,
            self.promptRuby,
            self.optionsJa,
            self.optionsRuby,
            self.answerJa,
        )
        return self


class ListeningClozeTask(ListeningTaskBase):
    type: Literal["listening_cloze"] = "listening_cloze"
    clozeJa: str = Field(min_length=4)
    clozeKana: str = Field(min_length=4)
    audioJa: str = Field(min_length=4)
    audioKana: str = Field(min_length=4)
    audioRuby: str = Field(min_length=4)
    audioVoice: VoiceLiteral = "female"
    audioPath: str | None = None
    options: list[str] = Field(min_length=4, max_length=4)
    answer: str = Field(min_length=1)

    @field_validator("clozeKana", "audioKana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"listening_cloze kana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_lcloze(self) -> "ListeningClozeTask":
        validate_ruby_matches_base(self.audioJa, self.audioRuby, f"{self.id}.audioRuby")
        if not QUIZ_BLANK_RE.search(self.clozeJa):
            raise ValueError(f"{self.id}: clozeJa must contain a blank like （　　）")
        stripped = _check_four_options(self.id, self.options, self.answer)
        leak = find_quiz_leakage_reason(self.clozeJa, self.answer, stripped)
        if leak:
            raise ValueError(f"{self.id}: {leak}")
        return self


class AudioWordBankTask(ListeningTaskBase):
    type: Literal["audio_word_bank"] = "audio_word_bank"
    audioVoice: VoiceLiteral = "male"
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
            raise ValueError(f"audio_word_bank targetKana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_awb(self) -> "AudioWordBankTask":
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


ListeningTaskUnion = Annotated[
    Union[DialogueComprehensionTask, ListeningClozeTask, AudioWordBankTask],
    Field(discriminator="type"),
]


# ---------------------------------------------------------------------------
# Guided Writing Task (Irodori-style dual-mode scaffolded writing)
# ---------------------------------------------------------------------------
class WritingTask(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(min_length=4)
    level: JlptLevelLiteral
    scenarioZh: str = Field(min_length=8)
    targetGrammarId: str = Field(min_length=3)
    requiredVocabIds: list[str] = Field(min_length=1)
    scaffoldJa: str = Field(min_length=4)
    scaffoldHintZh: str = Field(min_length=6)
    fillPromptJa: str = Field(min_length=4)
    fillAnswers: list[str] = Field(default_factory=list)
    fillBlanks: list[list[str]] | None = None
    acceptedAnswers: list[str] = Field(min_length=2)
    requiredPatterns: list[str] = Field(min_length=1)
    modelJa: str = Field(min_length=4)
    modelKana: str = Field(min_length=4)
    modelRuby: str = Field(min_length=4)
    modelZh: str = Field(min_length=2)
    modelAudioPath: str | None = None
    explanation: str = Field(min_length=8)
    linkedIds: list[str] = Field(min_length=1)

    @field_validator("id")
    @classmethod
    def _check_id(cls, v: str) -> str:
        if not WRITING_ID_RE.match(v):
            raise ValueError(f"Invalid writing task id {v!r} (expected wt01..wt03)")
        return v

    @field_validator("modelKana")
    @classmethod
    def _check_kana(cls, v: str) -> str:
        if contains_kanji(v):
            raise ValueError(f"writing.modelKana must not contain kanji: {v!r}")
        return v

    @model_validator(mode="after")
    def _check_writing(self) -> "WritingTask":
        validate_ruby_matches_base(self.modelJa, self.modelRuby, f"{self.id}.modelRuby")
        blanks_found = QUIZ_BLANK_RE.findall(self.fillPromptJa)
        if not blanks_found:
            raise ValueError(f"{self.id}: fillPromptJa must contain at least one blank like （　　）")
        if self.fillBlanks is not None:
            if not (1 <= len(self.fillBlanks) <= MAX_WRITING_BLANKS):
                raise ValueError(
                    f"{self.id}: fillBlanks must contain 1..{MAX_WRITING_BLANKS} blanks, got {len(self.fillBlanks)}"
                )
            if len(blanks_found) != len(self.fillBlanks):
                raise ValueError(
                    f"{self.id}: fillPromptJa has {len(blanks_found)} blanks but fillBlanks has {len(self.fillBlanks)} entries"
                )
            for idx, opts in enumerate(self.fillBlanks):
                if not opts or any(not a.strip() for a in opts):
                    raise ValueError(f"{self.id}: fillBlanks[{idx}] must have non-empty acceptable answers")
            if not self.fillAnswers:
                self.fillAnswers = list(self.fillBlanks[0])
        else:
            if not self.fillAnswers or any(not a.strip() for a in self.fillAnswers):
                raise ValueError(f"{self.id}: either fillBlanks or non-empty fillAnswers is required")
        if any(not a.strip() for a in self.acceptedAnswers):
            raise ValueError(f"{self.id}: acceptedAnswers must not contain empty strings")
        if any(not p.strip() for p in self.requiredPatterns):
            raise ValueError(f"{self.id}: requiredPatterns must not contain empty strings")
        if self.modelJa.strip() not in [a.strip() for a in self.acceptedAnswers]:
            raise ValueError(f"{self.id}: modelJa must be included in acceptedAnswers")
        return self


# ---------------------------------------------------------------------------
# Comprehensive Practice Exercises (4 types)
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
    pairs: list[MatchPair] = Field(min_length=4, max_length=9)

    @model_validator(mode="after")
    def _check_unique_pairs(self) -> "MatchPairsExercise":
        ja_set = {p.ja.strip() for p in self.pairs}
        zh_set = {p.zh.strip() for p in self.pairs}
        if len(ja_set) != len(self.pairs):
            raise ValueError(f"{self.id}: match_pairs has duplicate Japanese items")
        if len(zh_set) != len(self.pairs):
            raise ValueError(f"{self.id}: match_pairs has duplicate Chinese items")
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
        stripped = _check_four_options(self.id, self.options, self.answer)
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
    audioPath: str | None = None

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
        stripped = _check_four_options(self.id, self.options, self.answer)
        leak = find_quiz_leakage_reason(self.promptZh, self.answer, stripped)
        if leak:
            raise ValueError(f"{self.id}: {leak}")
        return self


ExerciseUnion = Annotated[
    Union[
        MatchPairsExercise,
        ClozeChoiceExercise,
        WordBankExercise,
        DialogueReplyExercise,
    ],
    Field(discriminator="type"),
]


# ---------------------------------------------------------------------------
# Shared Content Consistency Helper & Tier Content Model (v3.2 Multi-Tier)
# ---------------------------------------------------------------------------
_TIER_ALLOWED_JLPT: dict[str, set[str]] = {
    "beginner": {"N5"},
    "intermediate": {"N5", "N4"},
    "advanced": {"N5", "N4", "N3"},
}


def _validate_content_block(
    *,
    prefix: str,
    schema_version: str,
    difficulty: DifficultyLiteral,
    vocab: list[VocabItem],
    grammar: list[GrammarItem],
    examples: list[PoolExample],
    reading: ReadingPassage,
    dialogue: list[DialogueLine],
    listening_tasks: list[ListeningTaskUnion],
    writing_tasks: list[WritingTask],
    exercises: list[ExerciseUnion],
    strict_tier_jlpt: bool,
) -> None:
    tag = f"[{prefix}] " if prefix else ""
    is_legacy_v30 = schema_version == "3.0"
    if not is_legacy_v30:
        if not (MIN_VOCAB <= len(vocab) <= MAX_VOCAB):
            raise ValueError(
                f"{tag}lesson vocab count must be in [{MIN_VOCAB}, {MAX_VOCAB}], got {len(vocab)}"
            )
        if not (MIN_GRAMMAR <= len(grammar) <= MAX_GRAMMAR):
            raise ValueError(
                f"{tag}lesson grammar count must be in [{MIN_GRAMMAR}, {MAX_GRAMMAR}], got {len(grammar)}"
            )
        if not (MIN_EXAMPLES <= len(examples) <= MAX_EXAMPLES):
            raise ValueError(
                f"{tag}lesson examples count must be in [{MIN_EXAMPLES}, {MAX_EXAMPLES}], got {len(examples)}"
            )
        for rq in reading.questions:
            if not rq.promptJa or not rq.optionsJa or not rq.answerJa:
                raise ValueError(
                    f"{tag}reading question {rq.id} must include bilingual fields (promptJa, optionsJa, answerJa)"
                )
        for lt in listening_tasks:
            if isinstance(lt, DialogueComprehensionTask):
                if not lt.promptJa or not lt.optionsJa or not lt.answerJa:
                    raise ValueError(
                        f"{tag}dialogue_comprehension {lt.id} must include bilingual fields (promptJa, optionsJa, answerJa)"
                    )
        for wt in writing_tasks:
            if not wt.fillBlanks or not (MIN_WRITING_BLANKS <= len(wt.fillBlanks) <= MAX_WRITING_BLANKS):
                raise ValueError(
                    f"{tag}writing task {wt.id} must include {MIN_WRITING_BLANKS}-{MAX_WRITING_BLANKS} fillBlanks"
                )

    # Vocab uniqueness (IDs + surface words) & verb/collocation minimum
    vocab_ids = [v.id for v in vocab]
    if len(set(vocab_ids)) != len(vocab_ids):
        raise ValueError(f"{tag}Duplicate vocab IDs: {vocab_ids}")
    vocab_words = [v.word.strip() for v in vocab]
    if len(set(vocab_words)) != len(vocab_words):
        raise ValueError(f"{tag}Duplicate vocab words within the same tier: {vocab_words}")
    verb_count = sum(
        1
        for v in vocab
        if v.isVerbOrCollocation or ("動詞" in v.pos) or ("搭配" in v.pos) or ("慣用" in v.pos)
    )
    if verb_count < MIN_VERB_COLLOCATIONS:
        raise ValueError(
            f"{tag}Lesson must include at least {MIN_VERB_COLLOCATIONS} verbs or verb collocations (got {verb_count})."
        )

    # Grammar uniqueness, core minimum & contrasts minimum
    grammar_ids = [g.id for g in grammar]
    if len(set(grammar_ids)) != len(grammar_ids):
        raise ValueError(f"{tag}Duplicate grammar IDs: {grammar_ids}")
    core_count = sum(1 for g in grammar if g.tier == "core")
    if core_count < MIN_CORE_GRAMMAR:
        raise ValueError(f"{tag}Lesson must include at least {MIN_CORE_GRAMMAR} core grammar items (got {core_count}).")
    contrast_count = sum(1 for g in grammar if g.contrast is not None)
    if contrast_count < MIN_GRAMMAR_CONTRASTS:
        raise ValueError(
            f"{tag}Lesson must include at least {MIN_GRAMMAR_CONTRASTS} grammar contrast comparisons (got {contrast_count})."
        )

    # Shared examples pool uniqueness & referential integrity
    example_ids = [e.id for e in examples]
    if len(set(example_ids)) != len(example_ids):
        raise ValueError(f"{tag}Duplicate example IDs: {example_ids}")
    example_id_set = set(example_ids)
    vocab_id_set = set(vocab_ids)
    grammar_id_set = set(grammar_ids)
    valid_targets = vocab_id_set | grammar_id_set

    for v in vocab:
        bad = [eid for eid in v.exampleIds if eid not in example_id_set]
        if bad:
            raise ValueError(f"{tag}Vocab {v.id} references unknown exampleIds: {bad}")
    for g in grammar:
        bad = [eid for eid in g.exampleIds if eid not in example_id_set]
        if bad:
            raise ValueError(f"{tag}Grammar {g.id} references unknown exampleIds: {bad}")
    for ex_item in examples:
        bad_v = [vid for vid in ex_item.vocabIds if vid not in vocab_id_set]
        if bad_v:
            raise ValueError(f"{tag}Example {ex_item.id} references unknown vocabIds: {bad_v}")
        bad_g = [gid for gid in ex_item.grammarIds if gid not in grammar_id_set]
        if bad_g:
            raise ValueError(f"{tag}Example {ex_item.id} references unknown grammarIds: {bad_g}")

    # Reading passage highlightVocabIds & question linkedIds integrity
    for sent in reading.sentences:
        bad_hv = [vid for vid in sent.highlightVocabIds if vid not in vocab_id_set]
        if bad_hv:
            raise ValueError(f"{tag}Reading sentence {sent.id} has unknown highlightVocabIds: {bad_hv}")
    for rq in reading.questions:
        bad_rq = [lid for lid in rq.linkedIds if lid not in valid_targets]
        if bad_rq:
            raise ValueError(f"{tag}Reading question {rq.id} has unknown linkedIds: {bad_rq}")

    # Dialogue line IDs unique
    line_ids = [line.id for line in dialogue]
    if len(set(line_ids)) != len(line_ids):
        raise ValueError(f"{tag}Duplicate dialogue line IDs: {line_ids}")
    line_id_set = set(line_ids)

    # Listening tasks bounds & integrity
    lt_ids = [t.id for t in listening_tasks]
    if len(set(lt_ids)) != len(lt_ids):
        raise ValueError(f"{tag}Duplicate listening task IDs: {lt_ids}")
    lt_counts: dict[str, int] = {k: 0 for k in LISTENING_TYPE_BOUNDS}
    for task in listening_tasks:
        lt_counts[task.type] = lt_counts.get(task.type, 0) + 1
        unknown = [lid for lid in task.linkedIds if lid not in valid_targets]
        if unknown:
            raise ValueError(f"{tag}Listening task {task.id} has unknown linkedIds: {unknown}")
        if isinstance(task, DialogueComprehensionTask) and task.focusLineIds:
            bad_fl = [fl for fl in task.focusLineIds if fl not in line_id_set]
            if bad_fl:
                raise ValueError(f"{tag}Listening task {task.id} has unknown focusLineIds: {bad_fl}")
    for ltype, (lo, hi) in LISTENING_TYPE_BOUNDS.items():
        cnt = lt_counts.get(ltype, 0)
        if not (lo <= cnt <= hi):
            raise ValueError(f"{tag}Listening task type {ltype!r} count must be in [{lo}, {hi}], got {cnt}")

    # Writing tasks integrity
    wt_ids = [w.id for w in writing_tasks]
    if len(set(wt_ids)) != len(wt_ids):
        raise ValueError(f"{tag}Duplicate writing task IDs: {wt_ids}")
    for wt in writing_tasks:
        if wt.targetGrammarId not in grammar_id_set:
            raise ValueError(f"{tag}Writing task {wt.id} references unknown targetGrammarId: {wt.targetGrammarId!r}")
        bad_rv = [vid for vid in wt.requiredVocabIds if vid not in vocab_id_set]
        if bad_rv:
            raise ValueError(f"{tag}Writing task {wt.id} references unknown requiredVocabIds: {bad_rv}")
        unknown = [lid for lid in wt.linkedIds if lid not in valid_targets]
        if unknown:
            raise ValueError(f"{tag}Writing task {wt.id} has unknown linkedIds: {unknown}")

    # Comprehensive exercises IDs unique, type bounds & linkedIds
    ex_ids = [ex.id for ex in exercises]
    if len(set(ex_ids)) != len(ex_ids):
        raise ValueError(f"{tag}Duplicate exercise IDs: {ex_ids}")
    counts: dict[str, int] = {k: 0 for k in EXERCISE_TYPE_BOUNDS}
    for ex in exercises:
        counts[ex.type] = counts.get(ex.type, 0) + 1
        unknown = [lid for lid in ex.linkedIds if lid not in valid_targets]
        if unknown:
            raise ValueError(f"{tag}Exercise {ex.id} has unknown linkedIds: {unknown}")
    for ex_type, (lo, hi) in EXERCISE_TYPE_BOUNDS.items():
        cnt = counts.get(ex_type, 0)
        if not (lo <= cnt <= hi):
            raise ValueError(f"{tag}Exercise type {ex_type!r} count must be in [{lo}, {hi}], got {cnt}")

    # JLPT level checks
    all_levels = (
        {v.level for v in vocab}
        | {g.level for g in grammar}
        | {e.level for e in exercises}
        | {ex_item.level for ex_item in examples}
        | {rq.level for rq in reading.questions}
        | {lt.level for lt in listening_tasks}
        | {wt.level for wt in writing_tasks}
    )
    if strict_tier_jlpt:
        allowed = _TIER_ALLOWED_JLPT[difficulty]
        disallowed = all_levels - allowed
        if disallowed:
            raise ValueError(
                f"{tag}Tier {difficulty!r} only allows JLPT levels {sorted(allowed)}, found {sorted(disallowed)}"
            )
        if difficulty == "intermediate" and "N4" not in all_levels:
            raise ValueError(f"{tag}Tier 'intermediate' (N5-N4) must include N4 items (got {sorted(all_levels)})")
        if difficulty == "advanced" and "N3" not in all_levels:
            raise ValueError(f"{tag}Tier 'advanced' (N5-N3) must include N3 items (got {sorted(all_levels)})")
    else:
        core_levels = {v.level for v in vocab} | {g.level for g in grammar} | {e.level for e in exercises}
        if difficulty != "beginner" and len(core_levels) < 2:
            raise ValueError(
                f"{tag}Daily lesson should mix difficulty levels (at least 2 distinct levels, got {sorted(core_levels)})"
            )


class FeaturedWorkInfo(BaseModel):
    """Optional per-tier featured work (drama/anime) or practical scenario metadata."""

    model_config = ConfigDict(extra="ignore")

    catalogId: str | None = None
    kind: Literal["drama", "anime", "travel", "work", "life"] | None = None
    titleZh: str | None = None
    titleJa: str | None = None
    speechStyle: str | None = None
    watchNoteZh: str | None = None


class LessonTierContent(BaseModel):
    model_config = ConfigDict(extra="ignore")

    difficulty: DifficultyLiteral
    titleZh: str | None = None
    subtitleJa: str | None = None
    subtitleAudioPath: str | None = None
    backgroundZh: str | None = None
    featuredWork: FeaturedWorkInfo | None = None
    canDoZh: str | None = None
    vocab: list[VocabItem] = Field(min_length=MIN_VOCAB, max_length=MAX_VOCAB)
    grammar: list[GrammarItem] = Field(min_length=MIN_GRAMMAR, max_length=MAX_GRAMMAR)
    examples: list[PoolExample] = Field(min_length=MIN_EXAMPLES, max_length=MAX_EXAMPLES)
    reading: ReadingPassage
    dialogue: list[DialogueLine] = Field(min_length=MIN_DIALOGUE_LINES, max_length=MAX_DIALOGUE_LINES)
    listeningTasks: list[ListeningTaskUnion] = Field(
        min_length=MIN_LISTENING_TASKS,
        max_length=MAX_LISTENING_TASKS,
    )
    writingTasks: list[WritingTask] = Field(
        min_length=MIN_WRITING_TASKS,
        max_length=MAX_WRITING_TASKS,
    )
    exercises: list[ExerciseUnion] = Field(min_length=MIN_EXERCISES, max_length=MAX_EXERCISES)

    @model_validator(mode="after")
    def _validate_tier(self) -> "LessonTierContent":
        _validate_content_block(
            prefix=f"tier:{self.difficulty}",
            schema_version=SCHEMA_VERSION,
            difficulty=self.difficulty,
            vocab=self.vocab,
            grammar=self.grammar,
            examples=self.examples,
            reading=self.reading,
            dialogue=self.dialogue,
            listening_tasks=self.listeningTasks,
            writing_tasks=self.writingTasks,
            exercises=self.exercises,
            strict_tier_jlpt=True,
        )
        return self


# ---------------------------------------------------------------------------
# DailyLesson v3 Root Contract (supports v3.0, v3.1, and v3.2 multi-tier)
# ---------------------------------------------------------------------------
class DailyLesson(BaseModel):
    model_config = ConfigDict(extra="ignore")

    schemaVersion: str = Field(default=SCHEMA_VERSION)
    difficulty: DifficultyLiteral = Field(default=DEFAULT_DIFFICULTY)
    date: str = Field(min_length=10, max_length=10)
    week: str = Field(min_length=8, max_length=8)
    weekday: int = Field(ge=0, le=6)
    categoryCode: CategoryCodeLiteral
    categoryName: str = Field(min_length=1)
    titleZh: str = Field(min_length=4)
    subtitleJa: str = Field(min_length=4)
    subtitleAudioPath: str | None = None
    subTopic: str | None = None
    selectionMode: str | None = None
    featuredWork: FeaturedWorkInfo | None = None
    canDoZh: str = Field(min_length=8)
    backgroundZh: str = Field(min_length=20)
    sources: list[SourceLink] = Field(default_factory=list, max_length=3)

    vocab: list[VocabItem] = Field(min_length=MIN_VOCAB, max_length=15)
    grammar: list[GrammarItem] = Field(min_length=MIN_GRAMMAR, max_length=8)
    examples: list[PoolExample] = Field(min_length=MIN_EXAMPLES, max_length=15)
    reading: ReadingPassage
    dialogue: list[DialogueLine] = Field(min_length=MIN_DIALOGUE_LINES, max_length=MAX_DIALOGUE_LINES)
    listeningTasks: list[ListeningTaskUnion] = Field(
        min_length=MIN_LISTENING_TASKS,
        max_length=MAX_LISTENING_TASKS,
    )
    writingTasks: list[WritingTask] = Field(
        min_length=MIN_WRITING_TASKS,
        max_length=MAX_WRITING_TASKS,
    )
    exercises: list[ExerciseUnion] = Field(min_length=MIN_EXERCISES, max_length=MAX_EXERCISES)
    tiers: dict[DifficultyLiteral, LessonTierContent] | None = None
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

        # 3. Non-review RSS lessons must include 1-3 source links (pure catalog mode may omit external links)
        if self.categoryCode != "review" and self.selectionMode != "catalog" and len(self.sources) < 1:
            raise ValueError("Non-review daily lesson must include at least 1 news source link.")

        # 4. Validate root content block (strict tier JLPT only on v3.2+)
        strict_root_jlpt = self.schemaVersion not in ("3.0", "3.1")
        _validate_content_block(
            prefix="",
            schema_version=self.schemaVersion,
            difficulty=self.difficulty,
            vocab=self.vocab,
            grammar=self.grammar,
            examples=self.examples,
            reading=self.reading,
            dialogue=self.dialogue,
            listening_tasks=self.listeningTasks,
            writing_tasks=self.writingTasks,
            exercises=self.exercises,
            strict_tier_jlpt=strict_root_jlpt,
        )

        # 5. Validate multi-tier keys if present
        if self.tiers is not None:
            for tier_key, tier_obj in self.tiers.items():
                if tier_obj.difficulty != tier_key:
                    raise ValueError(
                        f"tiers[{tier_key!r}].difficulty={tier_obj.difficulty!r} does not match key {tier_key!r}"
                    )

        return self


# ---------------------------------------------------------------------------
# Candidate & History Models (Topics 12w, Vocab 365d, Grammar 60d)
# ---------------------------------------------------------------------------
class CandidateItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str
    categoryCode: CategoryCodeLiteral
    sourceId: str
    sourceName: str
    tier: str = "jp_main"
    lang: str = "ja"
    subTopic: str | None = None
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
    subTopic: str | None = None
    selectionMode: str | None = None
    catalogIds: list[str] = Field(default_factory=list)


class HistoryTopicsFile(BaseModel):
    model_config = ConfigDict(extra="ignore")

    schemaVersion: str = Field(default=SCHEMA_VERSION)
    updatedAt: str = Field(default="")
    entries: list[HistoryEntry] = Field(default_factory=list)


class HistoryVocabEntry(BaseModel):
    model_config = ConfigDict(extra="ignore")

    word: str
    reading: str
    lemma: str
    firstDate: str
    lastDate: str
    dates: list[str] = Field(default_factory=list)


class HistoryVocabFile(BaseModel):
    model_config = ConfigDict(extra="ignore")

    schemaVersion: str = Field(default=SCHEMA_VERSION)
    updatedAt: str = Field(default="")
    entries: list[HistoryVocabEntry] = Field(default_factory=list)


class HistoryGrammarEntry(BaseModel):
    model_config = ConfigDict(extra="ignore")

    pattern: str
    patternKey: str
    firstDate: str
    lastDate: str
    dates: list[str] = Field(default_factory=list)


class HistoryGrammarFile(BaseModel):
    model_config = ConfigDict(extra="ignore")

    schemaVersion: str = Field(default=SCHEMA_VERSION)
    updatedAt: str = Field(default="")
    entries: list[HistoryGrammarEntry] = Field(default_factory=list)

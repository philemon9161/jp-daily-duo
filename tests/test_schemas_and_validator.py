"""Tests for DailyLesson Pydantic v2 schemas and Layer-1 hard validator."""

from __future__ import annotations

import copy
import sys
import unittest
from pathlib import Path
from typing import Any

_ROOT = str(Path(__file__).resolve().parent.parent)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

from pipeline.validator import validate_lesson_dict


def make_valid_lesson() -> dict[str, Any]:
    """Return a clean, 100% valid DailyLesson fixture (Tuesday 2026-12-15, work_travel)."""
    return {
        "schemaVersion": "2.0",
        "date": "2026-12-15",
        "week": "2026-W51",
        "weekday": 1,
        "categoryCode": "work_travel",
        "categoryName": "職場旅遊",
        "titleZh": "日本通勤族最愛的車站便利服務與交通卡技巧",
        "subtitleJa": "駅ナカサービスと交通系ICカードの便利な使い方",
        "backgroundZh": "在日本搭電車通勤或旅遊時，許多人會善用車站內的便利設施與交通卡加值功能。了解這些日常實用表達，無論出差或自由行都能更從容。",
        "sources": [
            {
                "title": "冬の通勤・旅行に便利な駅サービス特集",
                "url": "https://www3.nhk.or.jp/news/html/example.html",
                "source": "NHKニュース",
            }
        ],
        "vocab": [
            {
                "id": "v-norikaeru",
                "word": "乗り換える",
                "reading": "のりかえる",
                "ruby": "乗《の》り換《か》える",
                "pos": "動詞（一段）",
                "isVerbOrCollocation": True,
                "level": "N5",
                "meaning": "轉車、換乘",
                "nuance": "指換搭不同路線的電車或公車，旅遊通勤最常使用。",
                "example": {
                    "ja": "次の駅で地下鉄に乗り換えます。",
                    "kana": "つぎのえきでちかてつにのりかえます。",
                    "ruby": "次《つぎ》の駅《えき》で地下鉄《ちかてつ》に乗《の》り換《か》えます。",
                    "zh": "在下一站轉搭地下鐵。",
                },
            },
            {
                "id": "v-charge-suru",
                "word": "チャージする",
                "reading": "ちゃーじする",
                "ruby": "チャージする",
                "pos": "動詞搭配（サ變）",
                "isVerbOrCollocation": True,
                "level": "N4",
                "meaning": "加值、儲值",
                "nuance": "常用於交通卡或電子錢包加值，台灣習慣稱為加值。",
                "example": {
                    "ja": "改札に入る前にカードにチャージしました。",
                    "kana": "かいさつにはいるまえにかーどにちゃーじしました。",
                    "ruby": "改札《かいさつ》に入《はい》る前《まえ》にカードにチャージしました。",
                    "zh": "在進驗票口前先幫卡片加值了。",
                },
            },
            {
                "id": "v-ma-ni-au",
                "word": "間に合う",
                "reading": "まにあう",
                "ruby": "間《ま》に合《あ》う",
                "pos": "動詞搭配",
                "isVerbOrCollocation": True,
                "level": "N4",
                "meaning": "來得及、趕得上",
                "nuance": "搭配助詞「に」表示趕上特定班次或約定時間。",
                "example": {
                    "ja": "急げば九時の新幹線に間に合います。",
                    "kana": "いそげばくじのしんかんせんにまにあいます。",
                    "ruby": "急《いそ》げば九時《くじ》の新幹線《しんかんせん》に間《ま》に合《あ》います。",
                    "zh": "趕快走的話就來得及搭九點的新幹線。",
                },
            },
            {
                "id": "v-kaisatsu",
                "word": "改札",
                "reading": "かいさつ",
                "ruby": "改札《かいさつ》",
                "pos": "名詞",
                "isVerbOrCollocation": False,
                "level": "N4",
                "meaning": "剪票口、驗票閘門",
                "nuance": "日本車站進出刷卡的閘門區域，約見面時常說在驗票口前。",
                "example": {
                    "ja": "今日は北口の改札で待ち合わせしましょう。",
                    "kana": "きょうはきたぐちのかいさつでまちあわせしましょう。",
                    "ruby": "今日《きょう》は北口《きたぐち》の改札《かいさつ》で待《ま》ち合《あ》わせしましょう。",
                    "zh": "今天就在北口驗票閘門會合吧。",
                },
            },
            {
                "id": "v-tsukin",
                "word": "通勤",
                "reading": "つうきん",
                "ruby": "通勤《つうきん》",
                "pos": "名詞・サ變動詞",
                "isVerbOrCollocation": False,
                "level": "N3",
                "meaning": "通勤、上下班往返",
                "nuance": "專指上班族往返住家與公司；學生上學則用「通学」。",
                "example": {
                    "ja": "通勤ラッシュの時間帯は電車がとても混みます。",
                    "kana": "つうきんらっしゅのじかんたいはでんしゃがとてもこみます。",
                    "ruby": "通勤《つうきん》ラッシュの時間帯《じかんたい》は電車《でんしゃ》がとても混《こ》みます。",
                    "zh": "通勤尖峰時段的電車非常擁擠。",
                },
            },
            {
                "id": "v-kakunin-suru",
                "word": "確認する",
                "reading": "かくにんする",
                "ruby": "確認《かくにん》する",
                "pos": "動詞（サ變）",
                "isVerbOrCollocation": True,
                "level": "N3",
                "meaning": "確認、核對",
                "nuance": "在職場或旅遊確認時刻表、預約內容時極為常用。",
                "example": {
                    "ja": "出発する前に時刻表を確認しておきます。",
                    "kana": "しゅっぱつするまえにじこくひょうをかくにんしておきます。",
                    "ruby": "出発《しゅっぱつ》する前《まえ》に時刻表《じこくひょう》を確認《かくにん》しておきます。",
                    "zh": "出發前先把時刻表確認好。",
                },
            },
        ],
        "grammar": [
            {
                "id": "g-te-oku",
                "pattern": "～ておく",
                "level": "N4",
                "connection": "動詞て形 ＋ おく",
                "meaning": "事先做好……、預先準備好……",
                "nuance": "表示為了接下來的行程或目的，提前完成某個準備動作；口語常縮約成「～とく」。",
                "contrast": {
                    "target": "～てある",
                    "difference": "「～ておく」強調『提前去做準備』這個動作本身；「～てある」強調準備完成後『目前保持的狀態』。",
                    "wrongExample": "明日のために、もう切符が買ってありますからこれから買います。",
                    "rightExample": "明日の旅行のために、今日のうちに切符を買っておきます。",
                },
                "examples": [
                    {
                        "ja": "今のうちにカードにチャージしておきましょう。",
                        "kana": "いまのうちにかーどにちゃーじしておきましょう。",
                        "ruby": "今《いま》のうちにカードにチャージしておきましょう。",
                        "zh": "趁現在先把卡片加值好吧。",
                    },
                    {
                        "ja": "乗り換えのホームを事前に調べておきました。",
                        "kana": "のりかえのほーむをじぜんにしらべておきました。",
                        "ruby": "乗《の》り換《か》えのホームを事前《じぜん》に調《しら》べておきました。",
                        "zh": "我已經事先查好轉車的月台了。",
                    },
                ],
            },
            {
                "id": "g-you-ni-naru",
                "pattern": "～ようになる",
                "level": "N3",
                "connection": "動詞辭書形／可能形／ない形 ＋ ようになる",
                "meaning": "變得能夠……、開始變得……",
                "nuance": "用來描述能力或環境隨時間推移產生的自然變化，特別常搭配可能形使用。",
                "contrast": None,
                "examples": [
                    {
                        "ja": "スマホ一つで改札を通れるようになりました。",
                        "kana": "すまほひとつでかいさつをとられるようになりました。",
                        "ruby": "スマホ一《ひと》つで改札《かいさつ》を通《とお》れるようになりました。",
                        "zh": "現在只要一支手機就能通過驗票口了。",
                    },
                    {
                        "ja": "最近は駅で仕事ができるスペースが増えるようになりました。",
                        "kana": "さいきんはえきでしごとができるすぺーすがふえるようになりました。",
                        "ruby": "最近《さいきん》は駅《えき》で仕事《しごと》ができるスペースが増《ふ》えるようになりました。",
                        "zh": "最近車站裡可以辦公的空間變得越來越多了。",
                    },
                ],
            },
        ],
        "dialogue": [
            {
                "id": "L01",
                "speaker": "A",
                "speakerName": "美咲",
                "voice": "female",
                "ja": "あ、もうすぐ電車が来ますね。カードにチャージは大丈夫ですか。",
                "kana": "あ、もうすぐでんしゃがきますね。かーどにちゃーじはだいじょうぶですか。",
                "ruby": "あ、もうすぐ電車《でんしゃ》が来《き》ますね。カードにチャージは大丈夫《だいじょうぶ》ですか。",
                "zh": "啊，電車快來了呢。你的卡片餘額還夠嗎？",
            },
            {
                "id": "L02",
                "speaker": "B",
                "speakerName": "健太",
                "voice": "male",
                "ja": "さっき改札の前で確認しておきましたよ。残高は十分あります。",
                "kana": "さっきかいさつのまえでかくにんしておきましたよ。ざんだかはじゅうぶんあります。",
                "ruby": "さっき改札《かいさつ》の前《まえ》で確認《かくにん》しておきましたよ。残高《ざんだか》は十分《じゅうぶん》あります。",
                "zh": "剛才在驗票口前先確認過了喔，餘額很充足。",
            },
            {
                "id": "L03",
                "speaker": "A",
                "speakerName": "美咲",
                "voice": "female",
                "ja": "さすがですね。次の駅で乗り換えれば会議に間に合いますよ。",
                "kana": "さすがですね。つぎのえきでのりかえればかいぎにまにあいますよ。",
                "ruby": "さすがですね。次《つぎ》の駅《えき》でのりかえれば会議《かいぎ》に間《ま》に合《あ》いますよ。",
                "zh": "真不愧是你。在下一站轉車的話就趕得上會議喔。",
            },
            {
                "id": "L04",
                "speaker": "B",
                "speakerName": "健太",
                "voice": "male",
                "ja": "最近はスマホで簡単にチャージできるようになって本当に便利ですね。",
                "kana": "さいきんはすまほでかんたんにちゃーじできるようになってほんとうにべんりですね。",
                "ruby": "最近《さいきん》はスマホで簡単《かんたん》にチャージできるようになって本当《ほんとう》に便利《べんり》ですね。",
                "zh": "最近用手機就能輕鬆加值，真的很方便呢。",
            },
        ],
        "exercises": [
            {
                "id": "q01",
                "type": "match_pairs",
                "level": "N5",
                "promptZh": "將今日實用日文詞彙與對應的台灣繁中意思配對",
                "pairs": [
                    {"ja": "乗り換える", "reading": "のりかえる", "zh": "轉車、換乘"},
                    {"ja": "改札", "reading": "かいさつ", "zh": "驗票閘門"},
                    {"ja": "間に合う", "reading": "まにあう", "zh": "來得及、趕得上"},
                    {"ja": "確認する", "reading": "かくにんする", "zh": "確認、核對"},
                ],
                "explanation": "這四個詞是日本搭車與通勤最常聽到的核心表現，請搭配讀音一起記熟。",
                "linkedIds": ["v-norikaeru", "v-kaisatsu", "v-ma-ni-au", "v-kakunin-suru"],
            },
            {
                "id": "q02",
                "type": "listening_choice",
                "level": "N5",
                "promptZh": "請聽音檔，選出這句話的正確中文意思",
                "audioJa": "次の駅で地下鉄に乗り換えます。",
                "audioKana": "つぎのえきでちかてつにのりかえます。",
                "audioRuby": "次《つぎ》の駅《えき》で地下鉄《ちかてつ》に乗《の》り換《か》えます。",
                "audioVoice": "female",
                "options": [
                    "在下一站轉搭地下鐵。",
                    "在上一站已經下電車了。",
                    "明天要搭公車去公司。",
                    "這班電車不會停靠下一站。",
                ],
                "answer": "在下一站轉搭地下鐵。",
                "explanation": "「次の駅」是下一站，「地下鉄に乗り換えます」則是轉搭地下鐵的意思。",
                "linkedIds": ["v-norikaeru"],
            },
            {
                "id": "q03",
                "type": "listening_choice",
                "level": "N4",
                "promptZh": "請聽音檔，說話者在出發前做了什麼準備？",
                "audioJa": "出発する前に時刻表を確認しておきます。",
                "audioKana": "しゅっぱつするまえにじこくひょうをかくにんしておきます。",
                "audioRuby": "出発《しゅっぱつ》する前《まえ》に時刻表《じこくひょう》を確認《かくにん》しておきます。",
                "audioVoice": "male",
                "options": [
                    "事先確認好時刻表",
                    "去超商買早餐",
                    "幫手機充電",
                    "打電話給同事請假",
                ],
                "answer": "事先確認好時刻表",
                "explanation": "句中的「時刻表を確認しておきます」使用了「～ておく」，表示出發前預先核對時刻表。",
                "linkedIds": ["v-kakunin-suru", "g-te-oku"],
            },
            {
                "id": "q04",
                "type": "cloze_choice",
                "level": "N4",
                "promptJa": "急げば九時の新幹線に（　　）と思います。",
                "promptKana": "いそげばくじのしんかんせんに（　　）とおもいます。",
                "promptZh": "我想趕快走的話應該來得及搭九點的新幹線。",
                "options": ["間に合う", "通勤する", "乗り換える", "確認する"],
                "answer": "間に合う",
                "audioJa": "急げば九時の新幹線に間に合うと思います。",
                "explanation": "搭配助詞「に」且表達「趕得上某班車」時，應選「間に合う」。其他三個動詞語意不合。",
                "linkedIds": ["v-ma-ni-au"],
            },
            {
                "id": "q05",
                "type": "cloze_choice",
                "level": "N4",
                "promptJa": "改札が混む前に、今のうちにカードにチャージ（　　）ましょう。",
                "promptKana": "かいさつがこむまえに、いまのうちにかーどにちゃーじ（　　）ましょう。",
                "promptZh": "在驗票口變擠之前，趁現在先把卡片加值好吧。",
                "options": ["しておき", "してあり", "になって", "しながら"],
                "answer": "しておき",
                "audioJa": "改札が混む前に、今のうちにカードにチャージしておきましょう。",
                "explanation": "表達為了稍後順利通過而「事先做好準備」，應使用「～ておく」的禮貌勸誘形「しておきましょう」。",
                "linkedIds": ["v-charge-suru", "g-te-oku"],
            },
            {
                "id": "q06",
                "type": "cloze_choice",
                "level": "N3",
                "promptJa": "スマホ一つで簡単に改札を通れる（　　）。",
                "promptKana": "すまほひとつでかんたんにかいさつをとられる（　　）。",
                "promptZh": "變得只要一支手機就能輕鬆通過驗票口了。",
                "options": ["ようになりました", "ておきました", "ところでした", "ばかりです"],
                "answer": "ようになりました",
                "audioJa": "スマホ一つで簡単に改札を通れるようになりました。",
                "explanation": "接在可能形「通れる」後方表示環境或能力上的變化，應選「ようになりました」。",
                "linkedIds": ["v-kaisatsu", "g-you-ni-naru"],
            },
            {
                "id": "q07",
                "type": "word_bank",
                "level": "N4",
                "promptZh": "把下列日文詞塊組合成：「趁現在先把卡片加值好吧。」",
                "targetJa": "今のうちにチャージしておきましょう。",
                "targetKana": "いまのうちにちゃーじしておきましょう。",
                "targetRuby": "今《いま》のうちにチャージしておきましょう。",
                "answerTokens": ["今のうちに", "チャージ", "して", "おきましょう。"],
                "distractors": ["通れる", "改札を"],
                "explanation": "「今のうちに」意為趁現在，後方接「チャージしておきましょう」構成「事先加值好吧」。",
                "linkedIds": ["v-charge-suru", "g-te-oku"],
            },
            {
                "id": "q08",
                "type": "word_bank",
                "level": "N3",
                "promptZh": "把下列日文詞塊組合成：「出發前先把時刻表確認好。」",
                "targetJa": "出発前に時刻表を確認しておきます。",
                "targetKana": "しゅっぱつまえにじこくひょうをかくにんしておきます。",
                "targetRuby": "出発前《しゅっぱつまえ》に時刻表《じこくひょう》を確認《かくにん》しておきます。",
                "answerTokens": ["出発前に", "時刻表を", "確認して", "おきます。"],
                "distractors": ["間に合って", "改札から"],
                "explanation": "時間點「出発前に」放句首，受詞「時刻表を」搭配「確認しておきます」表達提前核對。",
                "linkedIds": ["v-kakunin-suru", "g-te-oku"],
            },
            {
                "id": "q09",
                "type": "dialogue_reply",
                "level": "N4",
                "contextLines": [
                    {
                        "speaker": "美咲",
                        "voice": "female",
                        "ja": "もうすぐ電車が来ますよ。カードにチャージは大丈夫ですか。",
                        "kana": "もうすぐでんしゃがきますよ。かーどにちゃーじはだいじょうぶですか。",
                        "zh": "電車快來了喔，卡片加值沒問題嗎？",
                    },
                    {
                        "speaker": "健太",
                        "voice": "male",
                        "ja": "はい、さっき確認しました。",
                        "kana": "はい、さっきかくにんしました。",
                        "zh": "沒問題，我剛才確認過了。",
                    },
                ],
                "promptZh": "接著健太想補充說「剛剛在車站裡已經先加值好了」，最自然的接話是哪一句？",
                "options": [
                    "駅の中でチャージしておきましたよ。",
                    "駅の中で通勤しておきましたよ。",
                    "改札を乗り換えるようになりました。",
                    "時刻表に間に合いませんでした。",
                ],
                "answer": "駅の中でチャージしておきましたよ。",
                "audioJa": "駅の中でチャージしておきましたよ。",
                "explanation": "回應對方關心卡片餘額，用「チャージしておきましたよ」表示已經事先加值好，最自然貼切。",
                "linkedIds": ["v-charge-suru", "g-te-oku"],
            },
            {
                "id": "q10",
                "type": "dialogue_reply",
                "level": "N3",
                "contextLines": [
                    {
                        "speaker": "健太",
                        "voice": "male",
                        "ja": "最近、通勤電車がとても混みますね。",
                        "kana": "さいきん、つうきんでんしゃがとてもこみますね。",
                        "zh": "最近通勤電車非常擁擠呢。",
                    },
                    {
                        "speaker": "美咲",
                        "voice": "female",
                        "ja": "そうですね。でも私は少し工夫しているんです。",
                        "kana": "そうですね。でもわたしはすこしくふうしているんです。",
                        "zh": "是啊，不過我有稍微想了一點辦法喔。",
                    },
                ],
                "promptZh": "美咲想說「現在變得早一點出門，就能輕鬆趕上電車了」，最自然的說法是？",
                "options": [
                    "早く家を出るようにして、余裕で間に合うようになりました。",
                    "改札を確認して、電車をチャージしました。",
                    "次の駅で時刻表に乗り換えました。",
                    "通勤ラッシュを事前に買っておきました。",
                ],
                "answer": "早く家を出るようにして、余裕で間に合うようになりました。",
                "audioJa": "早く家を出るようにして、余裕で間に合うようになりました。",
                "explanation": "「間に合うようになりました」自然表達透過調整作息後『變得來得及趕上』的狀態變化。",
                "linkedIds": ["v-tsukin", "v-ma-ni-au", "g-you-ni-naru"],
            },
        ],
    }


# Fix subtle kana typo in fixture before running tests (通れる = とおれる, 乗り換えれば ruby matches)
def make_clean_valid_lesson() -> dict[str, Any]:
    lesson = make_valid_lesson()
    lesson["grammar"][1]["examples"][0]["kana"] = "すまほひとつでかいさつをとおれるようになりました。"
    lesson["dialogue"][2]["ruby"] = "さすがですね。次《つぎ》の駅《えき》で乗《の》り換《か》えれば会議《かいぎ》に間《ま》に合《あ》いますよ。"
    lesson["exercises"][5]["promptKana"] = "すまほひとつでかんたんにかいさつをとおれる（　　）。"
    return lesson


class TestSchemasAndValidator(unittest.TestCase):
    def test_valid_lesson_passes_with_sudachi_and_polyphonic_notes(self) -> None:
        lesson = make_clean_valid_lesson()
        report = validate_lesson_dict(lesson)
        self.assertTrue(report.sudachi_available, "SudachiPy should be available in .venv")
        self.assertTrue(report.valid, f"Expected valid lesson, got errors: {report.hard_errors}")
        # Fixture contains 「今日」 and 「十分」 which should produce polyphonic watchlist notes
        watch_keys = {n["watchKey"] for n in report.pronunciation_notes}
        self.assertIn("今日", watch_keys)
        self.assertIn("十分", watch_keys)

    def test_rejects_kanji_in_kana(self) -> None:
        lesson = make_clean_valid_lesson()
        lesson["dialogue"][0]["kana"] = "あ、もうすぐ電車がきますね。"
        report = validate_lesson_dict(lesson)
        self.assertFalse(report.valid)
        self.assertTrue(any("kanji" in e.lower() for e in report.hard_errors))

    def test_rejects_mismatched_ruby(self) -> None:
        lesson = make_clean_valid_lesson()
        lesson["vocab"][0]["ruby"] = "乗《の》り替《か》える"  # 替 != 換
        report = validate_lesson_dict(lesson)
        self.assertFalse(report.valid)
        self.assertTrue(any("ruby" in e.lower() for e in report.hard_errors))

    def test_rejects_word_bank_mismatch_and_overlap(self) -> None:
        lesson = make_clean_valid_lesson()
        lesson["exercises"][6]["answerTokens"] = ["今のうちに", "チャージ", "おきましょう。"]  # missing して
        report = validate_lesson_dict(lesson)
        self.assertFalse(report.valid)
        self.assertTrue(any("answerTokens" in e for e in report.hard_errors))

        lesson2 = make_clean_valid_lesson()
        lesson2["exercises"][6]["distractors"] = ["チャージ"]  # overlaps answerTokens
        report2 = validate_lesson_dict(lesson2)
        self.assertFalse(report2.valid)
        self.assertTrue(any("overlap" in e for e in report2.hard_errors))

    def test_rejects_cloze_answer_leakage(self) -> None:
        lesson = make_clean_valid_lesson()
        lesson["exercises"][3]["promptJa"] = "間に合うなら九時の新幹線に（　　）と思います。"
        report = validate_lesson_dict(lesson)
        self.assertFalse(report.valid)
        self.assertTrue(any("洩漏" in e for e in report.hard_errors))

    def test_rejects_simplified_chinese_and_mainland_terms(self) -> None:
        lesson = make_clean_valid_lesson()
        lesson["backgroundZh"] = "这个服务性价比很高，非常适合查檢視。"
        report = validate_lesson_dict(lesson)
        self.assertFalse(report.valid)
        self.assertTrue(any("純簡體字" in e for e in report.hard_errors))
        self.assertTrue(any("大陸用語" in e for e in report.hard_errors))

    def test_rejects_unquoted_hiragana_drift_in_explanation(self) -> None:
        lesson = make_clean_valid_lesson()
        lesson["exercises"][3]["explanation"] = "これはとてもべんりなひょうげんです。"
        report = validate_lesson_dict(lesson)
        self.assertFalse(report.valid)
        self.assertTrue(any("語種漂移" in e for e in report.hard_errors))

    def test_sudachi_catches_bogus_reading(self) -> None:
        lesson = make_clean_valid_lesson()
        # Simulate v1 small-model hallucinated reading error
        lesson["vocab"][0]["reading"] = "ばいかせ"
        report = validate_lesson_dict(lesson)
        self.assertFalse(report.valid)
        self.assertTrue(any("SudachiPy" in e for e in report.hard_errors))

    def test_rejects_missing_exercise_type(self) -> None:
        lesson = make_clean_valid_lesson()
        # Remove the only match_pairs exercise
        lesson["exercises"].pop(0)
        report = validate_lesson_dict(lesson)
        self.assertFalse(report.valid)


if __name__ == "__main__":
    unittest.main()

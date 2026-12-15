"""Automated tests for jp_daily_duo v3 schemas, 365d vocab dedup, 60d grammar dedup, and validator."""

from __future__ import annotations

import copy
import json
import tempfile
import unittest
from pathlib import Path

from pipeline.schemas import DailyLesson
from pipeline.validator import normalize_vocab_lemma, validate_lesson_dict


def make_valid_v3_lesson(date_str: str = "2026-12-15", week_str: str = "2026-W51", weekday: int = 1) -> dict:
    """Build a minimal valid v3 DailyLesson dict (10 vocab, 5 grammar, 10 examples, reading, listening, writing, 8 exercises)."""
    vocab_specs = [
        ("v-densha", "電車", "でんしゃ", "電《でん》車《しゃ》", "名詞", False, "N5", "電車", "日常通勤最常見的鐵道交通工具"),
        ("v-noru", "乗る", "のる", "乗《の》る", "動詞", True, "N5", "搭乘", "常用「電車に乗る」表示搭電車"),
        ("v-norikaeru", "乗り換える", "のりかえる", "乗《の》り換《か》える", "動詞", True, "N4", "轉乘、換車", "在車站換搭另一條路線時使用"),
        ("v-eki", "駅", "えき", "駅《えき》", "名詞", False, "N5", "車站", "鐵道或捷運停靠的站點"),
        ("v-kippu", "切符", "きっぷ", "切《きっ》符《ぷ》", "名詞", False, "N5", "車票", "乘車票或入場券"),
        ("v-kau", "買う", "かう", "買《か》う", "動詞", True, "N5", "購買", "購買車票或商品的基本動詞"),
        ("v-komu", "混む", "こむ", "混《こ》む", "動詞", True, "N4", "擁擠", "通勤尖峰時段電車很擠常用「混んでいる」"),
        ("v-hayaku", "早く", "はやく", "早《はや》く", "副詞", False, "N5", "早一點", "形容時間提早，與「速く」速度區分"),
        ("v-benri", "便利", "べんり", "便《べん》利《り》", "な形容詞", False, "N5", "方便", "形容交通或數位工具很便利"),
        ("v-annai", "案内", "あんない", "案《あん》内《ない》", "名詞・する動詞", True, "N4", "引導、通知", "車站廣播或導覽說明常用詞"),
    ]
    vocab = []
    for i, (vid, w, rd, rb, pos, is_v, lv, mean, nua) in enumerate(vocab_specs, start=1):
        vocab.append(
            {
                "id": vid,
                "word": w,
                "reading": rd,
                "ruby": rb,
                "pos": pos,
                "isVerbOrCollocation": is_v,
                "level": lv,
                "meaning": mean,
                "nuance": nua,
                "exampleIds": [f"E{i:02d}"],
            }
        )

    grammar = [
        {
            "id": "g-node",
            "pattern": "～ので",
            "tier": "core",
            "level": "N4",
            "connection": "普通形（な形・名詞＋な）＋ので",
            "meaning": "因為…所以…（客觀溫和原因）",
            "nuance": "比「から」語氣更柔和客觀，常用於禮貌說明原因或請求。",
            "demoJa": "電車が混むので、早く出ます。",
            "demoKana": "でんしゃがこむので、はやくでます。",
            "demoRuby": "電《でん》車《しゃ》が混《こ》むので、早《はや》く出《で》ます。",
            "demoZh": "因為電車會很擠，所以我早點出門。",
            "contrast": {
                "target": "～から",
                "difference": "「から」偏主觀理由或命令語氣，「ので」偏客觀事實與委婉說明。",
                "wrongExample": "雨だから、すみませんが遅れます。",
                "rightExample": "雨なので、少し遅れます。",
            },
            "exampleIds": ["E01", "E07"],
        },
        {
            "id": "g-temoii",
            "pattern": "～てもいいです",
            "tier": "core",
            "level": "N5",
            "connection": "動詞て形＋もいいです",
            "meaning": "可以…（許可或詢問）",
            "nuance": "用來表示允許，句尾加「か」即為禮貌徵詢許可。",
            "demoJa": "ここで切符を買ってもいいですか。",
            "demoKana": "ここできっぷをかってもいいですか。",
            "demoRuby": "ここで切《きっ》符《ぷ》を買《か》ってもいいですか。",
            "demoZh": "可以在這裡買車票嗎？",
            "contrast": {
                "target": "～なくてもいいです",
                "difference": "「てもいい」表示可以做某事，「なくてもいい」表示不必做某事。",
                "wrongExample": "カードがあるから切符を買ってもいいです。",
                "rightExample": "カードがあるので切符を買わなくてもいいです。",
            },
            "exampleIds": ["E05", "E06"],
        },
        {
            "id": "g-teiru",
            "pattern": "～ている",
            "tier": "support",
            "level": "N5",
            "connection": "動詞て形＋いる",
            "meaning": "正在…／處於…狀態",
            "nuance": "除了正在進行，也常表示動作完成後持續的狀態如「混んでいる」。",
            "demoJa": "朝の駅はとても混んでいます。",
            "demoKana": "あさのえきはとてもこんでいます。",
            "demoRuby": "朝《あさ》の駅《えき》はとても混《こ》んでいます。",
            "demoZh": "早上的車站非常擁擠。",
            "contrast": None,
            "exampleIds": ["E04", "E07"],
        },
        {
            "id": "g-made",
            "pattern": "～から～まで",
            "tier": "support",
            "level": "N5",
            "connection": "名詞（起點）＋から＋名詞（終點）＋まで",
            "meaning": "從…到…",
            "nuance": "同時適用於時間區間與地點路線範圍，交通問路極常用。",
            "demoJa": "家から駅まで歩いて十分です。",
            "demoKana": "いえからえきまであるいてじゅっぷんです。",
            "demoRuby": "家《いえ》から駅《えき》まで歩《ある》いて十《じゅっ》分《ぷん》です。",
            "demoZh": "從家裡走到車站要十分鐘。",
            "contrast": None,
            "exampleIds": ["E02", "E03"],
        },
        {
            "id": "g-hougaii",
            "pattern": "～たほうがいい",
            "tier": "support",
            "level": "N4",
            "connection": "動詞た形＋ほうがいい",
            "meaning": "最好…（建議）",
            "nuance": "向對方提出具體建議，平輩間常用，對長輩建議加上「と思います」。",
            "demoJa": "朝は早く出たほうがいいです。",
            "demoKana": "あさははやくでたほうがいいです。",
            "demoRuby": "朝《あさ》は早《はや》く出《で》たほうがいいです。",
            "demoZh": "早上最好早一點出門。",
            "contrast": None,
            "exampleIds": ["E08", "E09", "E10"],
        },
    ]

    examples_raw = [
        ("E01", "毎日電車で会社へ行きます。", "まいにちでんしゃでかいしゃへいきます。", "毎《まい》日《にち》電《でん》車《しゃ》で会《かい》社《しゃ》へ行《い》きます。", "每天搭電車去公司。", "N5", "female", ["v-densha"], ["g-node"]),
        ("E02", "東京駅から山手線に乗ります。", "とうきょうえきからやまのてせんにのります。", "東《とう》京《きょう》駅《えき》から山《やま》手《の》線《てせん》に乗《の》ります。", "從東京車站搭山手線。", "N5", "male", ["v-noru", "v-eki"], ["g-made"]),
        ("E03", "次の駅で地下鉄に乗り換えます。", "つぎのえきでちかてつにのりかえます。", "次《つぎ》の駅《えき》で地《ち》下《か》鉄《てつ》に乗《の》り換《か》えます。", "在下一站轉乘地下鐵。", "N4", "female", ["v-norikaeru"], ["g-made"]),
        ("E04", "駅の前は人がたくさんいます。", "えきのまえはひとがたくさんいます。", "駅《えき》の前《まえ》は人《ひと》がたくさんいます。", "車站前面有很多人。", "N5", "male", ["v-eki"], ["g-teiru"]),
        ("E05", "券売機で切符を買ってもいいです。", "けんばいきできっぷをかってもいいです。", "券《けん》売《ばい》機《き》で切《きっ》符《ぷ》を買《か》ってもいいです。", "可以在售票機買車票。", "N5", "female", ["v-kippu", "v-kau"], ["g-temoii"]),
        ("E06", "アプリで切符を買うことができます。", "あぷりできっぷをかうことができます。", "アプリで切《きっ》符《ぷ》を買《か》うことができます。", "可以用應用程式買車票。", "N4", "male", ["v-kau"], ["g-temoii"]),
        ("E07", "八時は電車がとても混んでいます。", "はちじはでんしゃがとてもこんでいます。", "八《はち》時《じ》は電《でん》車《しゃ》がとても混《こ》んでいます。", "八點的時候電車非常擁擠。", "N4", "female", ["v-komu"], ["g-teiru"]),
        ("E08", "混むので早く家を出たほうがいいです。", "こむのではやくいえをでたほうがいいです。", "混《こ》むので早《はや》く家《いえ》を出《で》たほうがいいです。", "因為會很擠，最好早點出門。", "N4", "male", ["v-hayaku", "v-komu"], ["g-node", "g-hougaii"]),
        ("E09", "交通カードはとても便利です。", "こうつうかーどはとてもべんりです。", "交《こう》通《つう》カードはとても便《べん》利《り》です。", "交通卡非常方便。", "N5", "female", ["v-benri"], ["g-hougaii"]),
        ("E10", "駅の案内をよく聞いたほうがいいです。", "えきのあんないをよくきいたほうがいいです。", "駅《えき》の案《あん》内《ない》をよく聞《き》いたほうがいいです。", "最好仔細聽車站廣播通知。", "N4", "male", ["v-annai"], ["g-hougaii"]),
    ]
    examples = [
        {
            "id": eid, "ja": ja, "kana": ka, "ruby": rb, "zh": zh,
            "level": lv, "voice": vo, "vocabIds": vids, "grammarIds": gids,
        }
        for (eid, ja, ka, rb, zh, lv, vo, vids, gids) in examples_raw
    ]

    return {
        "schemaVersion": "3.0",
        "date": date_str,
        "week": week_str,
        "weekday": weekday,
        "categoryCode": "work_travel",
        "categoryName": "職場旅遊",
        "titleZh": "東京通勤與車站轉乘指南",
        "subtitleJa": "東京の通勤と便利な乗り換え",
        "canDoZh": "能聽懂日本車站轉乘廣播，並用原因句與建議句向同事說明通勤安排。",
        "backgroundZh": "日本都會區通勤鐵道準時又密集，但尖峰時段相當擁擠。學會轉乘、買票與車站引導相關說法，無論上班或自由行都非常實用。",
        "sources": [
            {"title": "首都圏の鉄道利用ガイド", "url": "https://www3.nhk.or.jp/news/html/sample.html", "source": "NHK"}
        ],
        "vocab": vocab,
        "grammar": grammar,
        "examples": examples,
        "reading": {
            "titleJa": "朝の通勤を楽にする工夫",
            "titleRuby": "朝《あさ》の通《つう》勤《きん》を楽《らく》にする工《く》夫《ふう》",
            "titleZh": "讓早上通勤更輕鬆的小技巧",
            "sentences": [
                {
                    "id": "R01",
                    "ja": "東京の朝は電車がとても混んでいます。",
                    "kana": "とうきょうのあさはでんしゃがとてもこんでいます。",
                    "ruby": "東《とう》京《きょう》の朝《あさ》は電《でん》車《しゃ》がとても混《こ》んでいます。",
                    "zh": "東京早上的電車非常擁擠。",
                    "highlightVocabIds": ["v-densha", "v-komu"],
                },
                {
                    "id": "R02",
                    "ja": "そのため、少し早く家を出たほうがいいです。",
                    "kana": "そのため、すこしはやくいえをでたほうがいいです。",
                    "ruby": "そのため、少《すこ》し早《はや》く家《いえ》を出《で》たほうがいいです。",
                    "zh": "因此，稍微早一點出門比較好。",
                    "highlightVocabIds": ["v-hayaku"],
                },
                {
                    "id": "R03",
                    "ja": "切符を毎回買うより、交通カードを使うと便利です。",
                    "kana": "きっぷをまいかいかうより、こうつうかーどをつかうとべんりです。",
                    "ruby": "切《きっ》符《ぷ》を毎《まい》回《かい》買《か》うより、交《こう》通《つう》カードを使《つか》うと便《べん》利《り》です。",
                    "zh": "比起每次買車票，使用交通卡更方便。",
                    "highlightVocabIds": ["v-kippu", "v-kau", "v-benri"],
                },
                {
                    "id": "R04",
                    "ja": "大きな駅で乗り換えるときは、案内を確認しましょう。",
                    "kana": "おおきなえきでのりかえるときは、あんないをかくにんしましょう。",
                    "ruby": "大《おお》きな駅《えき》で乗《の》り換《か》えるときは、案《あん》内《ない》を確《かく》認《にん》しましょう。",
                    "zh": "在大車站轉車時，記得確認導覽標示。",
                    "highlightVocabIds": ["v-eki", "v-norikaeru", "v-annai"],
                },
            ],
            "questions": [
                {
                    "id": "rq01",
                    "level": "N5",
                    "promptZh": "短文建議用什麼方式避免早上搭電車過於擁擠？",
                    "options": ["稍微早一點出門", "每次都買紙本車票", "完全不搭電車", "中午才去車站"],
                    "answer": "稍微早一點出門",
                    "explanation": "第二句提到因為早上電車很擠，所以稍微早一點出門比較好。",
                    "linkedIds": ["v-hayaku", "g-hougaii"],
                },
                {
                    "id": "rq02",
                    "level": "N4",
                    "promptZh": "在大車站轉車時，作者建議做什麼？",
                    "options": ["確認導覽標示", "改搭計程車", "把車票收起來", "先去買早餐"],
                    "answer": "確認導覽標示",
                    "explanation": "最後一句說明在大車站轉乘時要確認「案内」。",
                    "linkedIds": ["v-norikaeru", "v-annai"],
                },
            ],
        },
        "dialogue": [
            {"id": "L01", "speaker": "A", "speakerName": "美咲", "voice": "female", "ja": "健太さん、次の駅で乗り換えますか。", "kana": "けんたさん、つぎのえきでのりかえますか。", "ruby": "健《けん》太《た》さん、次《つぎ》の駅《えき》で乗《の》り換《か》えますか。", "zh": "健太，你會在下一站轉車嗎？"},
            {"id": "L02", "speaker": "B", "speakerName": "健太", "voice": "male", "ja": "はい、地下鉄のほうが便利なので乗り換えます。", "kana": "はい、ちかてつのほうがべんりなのでのりかえます。", "ruby": "はい、地《ち》下《か》鉄《てつ》のほうが便《べん》利《り》なので乗《の》り換《か》えます。", "zh": "是的，因為地下鐵比較方便所以會轉車。"},
            {"id": "L03", "speaker": "A", "speakerName": "美咲", "voice": "female", "ja": "今日は電車が少し混んでいますね。", "kana": "きょうはでんしゃがすこしこんでいますね。", "ruby": "今《きょう》日《》は電《でん》車《しゃ》が少《すこ》し混《こ》んでいますね。".replace("今《きょう》日《》", "今日《きょう》"), "zh": "今天的電車有點擠呢。"},
            {"id": "L04", "speaker": "B", "speakerName": "健太", "voice": "male", "ja": "明日はもう少し早く出たほうがいいですね。", "kana": "あしたはもうすこしはやくでたほうがいいですね。", "ruby": "明日《あした》はもう少《すこ》し早《はや》く出《で》たほうがいいですね。", "zh": "明天最好再早一點出門呢。"},
        ],
        "listeningTasks": [
            {
                "id": "lt01", "type": "dialogue_comprehension", "level": "N4",
                "promptZh": "健太為什麼要在下一站轉乘地下鐵？",
                "focusLineIds": ["L02"],
                "options": ["因為比較方便", "因為車票比較便宜", "因為地下鐵人比較多", "因為要買咖啡"],
                "answer": "因為比較方便",
                "explanation": "健太在第二句提到「地下鉄のほうが便利なので」。",
                "linkedIds": ["v-benri", "g-node"],
            },
            {
                "id": "lt02", "type": "dialogue_comprehension", "level": "N4",
                "promptZh": "兩人最後針對明天通勤做出什麼結論？",
                "focusLineIds": ["L04"],
                "options": ["明天最好再早點出門", "明天改走路去公司", "明天不用轉車", "明天在家休息"],
                "answer": "明天最好再早點出門",
                "explanation": "健太說「明日はもう少し早く出たほうがいいですね」。",
                "linkedIds": ["v-hayaku", "g-hougaii"],
            },
            {
                "id": "lt03", "type": "listening_cloze", "level": "N5",
                "promptZh": "聽語音，選出空格中出現的詞彙。",
                "clozeJa": "ここで（　　）を買ってもいいですか。",
                "clozeKana": "ここで（　　）をかってもいいですか。",
                "audioJa": "ここで切符を買ってもいいですか。",
                "audioKana": "ここできっぷをかってもいいですか。",
                "audioRuby": "ここで切《きっ》符《ぷ》を買《か》ってもいいですか。",
                "audioVoice": "female",
                "options": ["切符", "案内", "電車", "会社"],
                "answer": "切符",
                "explanation": "語音朗讀的是「切符（きっぷ）」，意為車票。",
                "linkedIds": ["v-kippu", "g-temoii"],
            },
            {
                "id": "lt04", "type": "audio_word_bank", "level": "N4",
                "promptZh": "仔細聆聽語音，點選詞塊排出聽到的日文句子。",
                "audioVoice": "male",
                "targetJa": "次の駅で乗り換えます。",
                "targetKana": "つぎのえきでのりかえます。",
                "targetRuby": "次《つぎ》の駅《えき》で乗《の》り換《か》えます。",
                "answerTokens": ["次の", "駅で", "乗り換えます。"],
                "distractors": ["買います。"],
                "explanation": "表示在下一站轉車用地點助詞「で」搭配「乗り換えます」。",
                "linkedIds": ["v-eki", "v-norikaeru"],
            },
        ],
        "writingTasks": [
            {
                "id": "wt01", "level": "N4",
                "scenarioZh": "跟同事說明因為電車很擠，所以你提早出門。",
                "targetGrammarId": "g-node",
                "requiredVocabIds": ["v-densha", "v-komu"],
                "scaffoldJa": "電車が＿＿ので、早く＿＿。",
                "scaffoldHintZh": "用普通形接「ので」表達客觀原因。",
                "fillPromptJa": "電車が（　　）、早く出ます。",
                "fillAnswers": ["混むので", "こむので"],
                "acceptedAnswers": ["電車が混むので、早く出ます。", "でんしゃがこむので、はやくでます。"],
                "requiredPatterns": ["ので"],
                "modelJa": "電車が混むので、早く出ます。",
                "modelKana": "でんしゃがこむので、はやくでます。",
                "modelRuby": "電《でん》車《しゃ》が混《こ》むので、早《はや》く出《で》ます。",
                "modelZh": "因為電車會很擠，所以我早點出門。",
                "explanation": "動詞辭書形「混む」直接接「ので」表原因。",
                "linkedIds": ["g-node", "v-komu"],
            },
            {
                "id": "wt02", "level": "N5",
                "scenarioZh": "在車站服務台禮貌詢問是否可以在這裡買車票。",
                "targetGrammarId": "g-temoii",
                "requiredVocabIds": ["v-kippu", "v-kau"],
                "scaffoldJa": "ここで切符を＿＿もいいですか。",
                "scaffoldHintZh": "將「買う」改為て形「買って」再接「もいいですか」。",
                "fillPromptJa": "ここで切符を（　　）いいですか。",
                "fillAnswers": ["買っても", "かっても"],
                "acceptedAnswers": ["ここで切符を買ってもいいですか。", "ここできっぷをかってもいいですか。"],
                "requiredPatterns": ["買ってもいい", "かってもいい"],
                "modelJa": "ここで切符を買ってもいいですか。",
                "modelKana": "ここできっぷをかってもいいですか。",
                "modelRuby": "ここで切《きっ》符《ぷ》を買《か》ってもいいですか。",
                "modelZh": "請問可以在這裡買車票嗎？",
                "explanation": "「買う」屬五段う尾動詞，て形促音便為「買って」。",
                "linkedIds": ["g-temoii", "v-kippu", "v-kau"],
            },
        ],
        "exercises": [
            {
                "id": "q01", "type": "match_pairs", "level": "N5",
                "promptZh": "配對交通基本生字與中文意思",
                "pairs": [
                    {"ja": "電車", "reading": "でんしゃ", "zh": "電車"},
                    {"ja": "駅", "reading": "えき", "zh": "車站"},
                    {"ja": "切符", "reading": "きっぷ", "zh": "車票"},
                    {"ja": "便利", "reading": "べんり", "zh": "方便"},
                ],
                "explanation": "這四個字是日本通勤與旅遊最核心的高頻詞。",
                "linkedIds": ["v-densha", "v-eki", "v-kippu", "v-benri"],
            },
            {
                "id": "q02", "type": "match_pairs", "level": "N4",
                "promptZh": "配對常用動作詞彙與中文意思",
                "pairs": [
                    {"ja": "乗る", "reading": "のる", "zh": "搭乘"},
                    {"ja": "乗り換える", "reading": "のりかえる", "zh": "轉乘"},
                    {"ja": "混む", "reading": "こむ", "zh": "擁擠"},
                    {"ja": "案内", "reading": "あんない", "zh": "引導通知"},
                ],
                "explanation": "牢記動詞與名詞搭配，聽車站廣播更容易抓到重點。",
                "linkedIds": ["v-noru", "v-norikaeru", "v-komu", "v-annai"],
            },
            {
                "id": "q03", "type": "cloze_choice", "level": "N4",
                "promptJa": "ここは便利（　　）、毎日使っています。",
                "promptKana": "ここはべんり（　　）、まいにちつかっています。",
                "promptZh": "因為這裡很方便，所以我每天都在用。",
                "options": ["なので", "ので", "だからで", "ても"],
                "answer": "なので",
                "audioJa": "ここは便利なので、毎日使っています。",
                "explanation": "な形容詞「便利」接「ので」時必須加上「な」，變成「便利なので」。",
                "linkedIds": ["v-benri", "g-node"],
            },
            {
                "id": "q04", "type": "cloze_choice", "level": "N5",
                "promptJa": "朝の駅はとても（　　）います。",
                "promptKana": "あさのえきはとても（　　）います。",
                "promptZh": "早上的車站非常擁擠。",
                "options": ["混んで", "混む", "混まない", "混んだ"],
                "answer": "混んで",
                "audioJa": "朝の駅はとても混んでいます。",
                "explanation": "描述持續擁擠狀態要使用て形＋「いる」，「混む」的て形為撥音便「混んで」。",
                "linkedIds": ["v-komu", "g-teiru"],
            },
            {
                "id": "q05", "type": "cloze_choice", "level": "N4",
                "promptJa": "明日は早く（　　）ほうがいいですよ。",
                "promptKana": "あしたははやく（　　）ほうがいいですよ。",
                "promptZh": "明天最好早點出門喔。",
                "options": ["出た", "出る", "出て", "出ます"],
                "answer": "出た",
                "audioJa": "明日は早く出たほうがいいですよ。",
                "explanation": "表達正面建議「最好做某事」時，前面習慣接動詞た形「出た」。",
                "linkedIds": ["v-hayaku", "g-hougaii"],
            },
            {
                "id": "q06", "type": "word_bank", "level": "N5",
                "promptZh": "從家裡到車站要十分鐘。",
                "targetJa": "家から駅まで十分です。",
                "targetKana": "いえからえきまでじゅっぷんです。",
                "targetRuby": "家《いえ》から駅《えき》まで十《じゅっ》分《ぷん》です。",
                "answerTokens": ["家から", "駅まで", "十分です。"],
                "distractors": ["乗ります。"],
                "explanation": "起點用「から」、終點用「まで」。",
                "linkedIds": ["v-eki", "g-made"],
            },
            {
                "id": "q07", "type": "word_bank", "level": "N4",
                "promptZh": "最好仔細聽車站廣播通知。",
                "targetJa": "駅の案内を聞いたほうがいいです。",
                "targetKana": "えきのあんないをきいたほうがいいです。",
                "targetRuby": "駅《えき》の案《あん》内《ない》を聞《き》いたほうがいいです。",
                "answerTokens": ["駅の", "案内を", "聞いた", "ほうがいいです。"],
                "distractors": ["買う"],
                "explanation": "「聞く」的た形為「聞いた」，後接「ほうがいいです」。",
                "linkedIds": ["v-annai", "g-hougaii"],
            },
            {
                "id": "q08", "type": "dialogue_reply", "level": "N5",
                "contextLines": [
                    {"speaker": "友人", "voice": "female", "ja": "ここで切符を買ってもいいですか。", "kana": "ここできっぷをかってもいいですか。", "zh": "可以在這裡買車票嗎？"},
                    {"speaker": "駅員", "voice": "male", "ja": "ええ、あちらの券売機でどうぞ。", "kana": "ええ、あちらのけんばいきでどうぞ。", "zh": "可以，請到那邊的售票機購買。"},
                ],
                "promptZh": "聽到站務員引導後，最自然的道謝回應是哪一句？",
                "options": ["ありがとうございます。買ってみます。", "いいえ、電車は混んでいません。", "昨日は切符を買いました。", "駅まで十分かかります。"],
                "answer": "ありがとうございます。買ってみます。",
                "audioJa": "ありがとうございます。買ってみます。",
                "explanation": "對站務員道謝並回應去買票最符合自然語境。",
                "linkedIds": ["v-kippu", "v-kau"],
            },
        ],
    }


class TestV3SchemasAndValidator(unittest.TestCase):
    def test_valid_v3_lesson_passes(self) -> None:
        lesson = make_valid_v3_lesson()
        with tempfile.TemporaryDirectory() as tmp:
            report = validate_lesson_dict(
                lesson,
                history_vocab_path=Path(tmp) / "hv.json",
                history_grammar_path=Path(tmp) / "hg.json",
            )
            self.assertTrue(report.valid, msg=f"Unexpected errors: {report.hard_errors}")

    def test_365_day_vocab_dedup_blocks_exact_and_lemma(self) -> None:
        lesson = make_valid_v3_lesson(date_str="2026-12-15")
        with tempfile.TemporaryDirectory() as tmp:
            hv_path = Path(tmp) / "history_vocab.json"
            # Put "乗ります" (lemma: 乗る) 100 days ago -> should conflict with "乗る"
            hv_data = {
                "schemaVersion": "3.0",
                "updatedAt": "2026-12-01T00:00:00+08:00",
                "entries": [
                    {
                        "word": "乗ります",
                        "reading": "のります",
                        "lemma": normalize_vocab_lemma("乗ります"),
                        "firstDate": "2026-09-01",
                        "lastDate": "2026-09-01",
                        "dates": ["2026-09-01"],
                    }
                ],
            }
            hv_path.write_text(json.dumps(hv_data, ensure_ascii=False), encoding="utf-8")
            report = validate_lesson_dict(lesson, history_vocab_path=hv_path, history_grammar_path=Path(tmp) / "hg.json")
            self.assertFalse(report.valid)
            self.assertTrue(any("365 天" in e for e in report.hard_errors), msg=report.hard_errors)

            # Older than 365 days should pass
            hv_data["entries"][0]["dates"] = ["2025-10-01"]
            hv_data["entries"][0]["lastDate"] = "2025-10-01"
            hv_path.write_text(json.dumps(hv_data, ensure_ascii=False), encoding="utf-8")
            report_old = validate_lesson_dict(lesson, history_vocab_path=hv_path, history_grammar_path=Path(tmp) / "hg.json")
            self.assertTrue(report_old.valid, msg=report_old.hard_errors)

    def test_60_day_grammar_dedup_blocks_recent_pattern(self) -> None:
        lesson = make_valid_v3_lesson(date_str="2026-12-15")
        with tempfile.TemporaryDirectory() as tmp:
            hg_path = Path(tmp) / "history_grammar.json"
            hg_data = {
                "schemaVersion": "3.0",
                "updatedAt": "2026-12-01T00:00:00+08:00",
                "entries": [
                    {
                        "pattern": "～ので",
                        "patternKey": "ので",
                        "firstDate": "2026-11-20",
                        "lastDate": "2026-11-20",
                        "dates": ["2026-11-20"],
                    }
                ],
            }
            hg_path.write_text(json.dumps(hg_data, ensure_ascii=False), encoding="utf-8")
            report = validate_lesson_dict(lesson, history_vocab_path=Path(tmp) / "hv.json", history_grammar_path=hg_path)
            self.assertFalse(report.valid)
            self.assertTrue(any("60 天" in e for e in report.hard_errors), msg=report.hard_errors)

    def test_writing_model_must_be_in_accepted_answers(self) -> None:
        lesson = make_valid_v3_lesson()
        lesson["writingTasks"][0]["acceptedAnswers"] = ["別の文です。", "べつのぶんです。"]
        with self.assertRaises(Exception):
            DailyLesson.model_validate(lesson)

    def test_mainland_terms_and_simplified_chars_rejected(self) -> None:
        lesson = make_valid_v3_lesson()
        lesson["backgroundZh"] = "这个视频介紹日本電車的軟件與信息，非常好用且很方便通勤。"
        with tempfile.TemporaryDirectory() as tmp:
            report = validate_lesson_dict(lesson, history_vocab_path=Path(tmp) / "hv.json", history_grammar_path=Path(tmp) / "hg.json")
            self.assertFalse(report.valid)
            joined = "\n".join(report.hard_errors)
            self.assertIn("純簡體字", joined)
            self.assertIn("大陸用語", joined)


if __name__ == "__main__":
    unittest.main()

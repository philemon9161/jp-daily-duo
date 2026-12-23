/* ==========================================================================
   日々日本語・五十音道場 — Complete Kana Dataset (window.KANA_DATA)
   - 46 Seion (清音) with Kanji origins, visual mnemonics, pronunciation tips,
     and real-life vocabulary examples
   - 25 Dakuon / Handakuon (濁音・半濁音) & 33 Youon (拗音)
   - Twin Confusable Groups (雙胞胎找碴), Row-Unlocked Words, Puzzle Words
   ========================================================================== */
(function (global) {
  "use strict";

  var ROWS = [
    { id: "a", label: "あ行", sub: "母音五兄弟", badge: "あ", color: "indigo", tip: "日文最核心的 5 個母音，嘴型比中文更緊湊短促，不拖尾音。" },
    { id: "ka", label: "か行", sub: "k + 母音", badge: "か", color: "indigo", tip: "子音 k 放在字首略帶氣音，放在字中則較輕柔（接近不送氣的ㄍ）。" },
    { id: "sa", label: "さ行", sub: "s + 母音", badge: "さ", color: "indigo", tip: "注意「し (shi)」發音接近「西」，不是「思」。" },
    { id: "ta", label: "た行", sub: "t + 母音", badge: "た", color: "indigo", tip: "注意兩個特別音：「ち (chi)」念「七」、「つ (tsu)」念輕促的「次」。" },
    { id: "na", label: "な行", sub: "n + 母音", badge: "な", color: "indigo", tip: "鼻音 n 搭配五個母音，發音自然平穩，很像台語或國語的ㄋ音。" },
    { id: "ha", label: "は行", sub: "h + 母音", badge: "は", color: "indigo", tip: "注意「ふ (fu)」不是上下唇咬齒的 f，而是雙唇微開輕吹氣的音。" },
    { id: "ma", label: "ま行", sub: "m + 母音", badge: "ま", color: "indigo", tip: "雙唇閉合發 m 音，非常穩定好記，很多美食單字都在這行。" },
    { id: "ya", label: "や行", sub: "y + a/u/o", badge: "や", color: "indigo", tip: "現代日文只有 3 個字（や、ゆ、よ），也是組成「拗音」的重要主角。" },
    { id: "ra", label: "ら行", sub: "r + 母音", badge: "ら", color: "indigo", tip: "日文的 r 不是英文捲舌音，而是舌尖輕彈上顎一下，介於 l 與 r 之間。" },
    { id: "wa", label: "わ行", sub: "わ・を・ん", badge: "わ", color: "indigo", tip: "「を」幾乎只當助詞用（發音同 お）；「ん」是鼻音撥音，絕不出現在字首。" }
  ];

  // 46 Seion (row 0..9, col 0..4 for a,i,u,e,o; null slots handled by col index)
  var SEION = [
    // あ行
    {
      id: "a", row: "a", col: 0, hira: "あ", kata: "ア", romaji: "a",
      zhHint: "類似「阿」，嘴巴自然微張、短促不拖音。",
      hiraOrigin: "安", kataOrigin: "阿",
      hiraMnemonic: "草書的「安」字：頭上一橫加彎彎的弧線，像「安」靜坐著的人喊「阿！」。",
      kataMnemonic: "「阿」字的左耳旁變形，像一把大「斧」頭（a）斜切下來。",
      words: [
        { jp: "あめ", kanji: "雨／飴", zh: "雨／糖果", romaji: "ame" },
        { jp: "アイス", kanji: "", zh: "冰淇淋", romaji: "aisu" }
      ]
    },
    {
      id: "i", row: "a", col: 1, hira: "い", kata: "イ", romaji: "i",
      zhHint: "類似「衣」，嘴角微向兩側拉，不要太用力。",
      hiraOrigin: "以", kataOrigin: "伊",
      hiraMnemonic: "「以」字簡化成的左右兩筆，像兩隻「鰻魚」排排站，左長右短。",
      kataMnemonic: "「伊」字的單人旁（亻），念起來就是「伊 (i)」。",
      words: [
        { jp: "いぬ", kanji: "犬", zh: "狗", romaji: "inu" },
        { jp: "いちご", kanji: "苺", zh: "草莓", romaji: "ichigo" }
      ]
    },
    {
      id: "u", row: "a", col: 2, hira: "う", kata: "ウ", romaji: "u",
      zhHint: "嘴唇不要像中文「烏」那樣嘟起，保持自然放鬆微開，從喉嚨發出短促的 u。",
      hiraOrigin: "宇", kataOrigin: "宇",
      hiraMnemonic: "「宇」宙的寶蓋頭變圓，像被拳頭打到肚子彎腰喊「嗚 (u)！」。",
      kataMnemonic: "「宇」的寶蓋頭（宀）拉長右邊一撇，方方正正的「屋 (u)」頂。",
      words: [
        { jp: "うみ", kanji: "海", zh: "大海", romaji: "umi" },
        { jp: "うどん", kanji: "", zh: "烏龍麵", romaji: "udon" }
      ]
    },
    {
      id: "e", row: "a", col: 3, hira: "え", kata: "エ", romaji: "e",
      zhHint: "類似台語「蝦」的韻母或英文 egg 的 e，不是中文的「鵝」。",
      hiraOrigin: "衣", kataOrigin: "江",
      hiraMnemonic: "像「元」字一筆連寫，又像一個人在跑步喊「欸 (e) 等等我！」。",
      kataMnemonic: "直接寫成「工」字！想成「工 (e)」程師每天都在說「欸？」。",
      words: [
        { jp: "えき", kanji: "駅", zh: "車站", romaji: "eki" },
        { jp: "エアコン", kanji: "", zh: "冷氣機", romaji: "eakon" }
      ]
    },
    {
      id: "o", row: "a", col: 4, hira: "お", kata: "オ", romaji: "o",
      zhHint: "嘴唇略圓但不必太嘟，接近短促的「歐」。",
      hiraOrigin: "於", kataOrigin: "於",
      hiraMnemonic: "「於」字草書，右上方有一顆小點像高爾夫球飛出去，驚呼「喔 (o)！」。",
      kataMnemonic: "長得很像中文的「才」字，原來是「才」華洋溢的「喔 (o)」！",
      words: [
        { jp: "おちゃ", kanji: "お茶", zh: "茶", romaji: "ocha" },
        { jp: "オレンジ", kanji: "", zh: "柳橙", romaji: "orenji" }
      ]
    },

    // か行
    {
      id: "ka", row: "ka", col: 0, hira: "か", kata: "カ", romaji: "ka",
      zhHint: "類似「卡」，字中時氣音變輕。",
      hiraOrigin: "加", kataOrigin: "加",
      hiraMnemonic: "就是「加」字右邊的「口」變成一點！多出一點「力」氣「卡 (ka)」進去。",
      kataMnemonic: "直接拿「加」字的左半邊「力」，有力氣就能「卡 (ka)」嚓剪開！",
      words: [
        { jp: "かさ", kanji: "傘", zh: "雨傘", romaji: "kasa" },
        { jp: "カメラ", kanji: "", zh: "相機", romaji: "kamera" }
      ]
    },
    {
      id: "ki", row: "ka", col: 1, hira: "き", kata: "キ", romaji: "ki",
      zhHint: "類似「Ki」（英文 key 的短音）。",
      hiraOrigin: "幾", kataOrigin: "幾",
      hiraMnemonic: "長得超像一把復古「鑰匙 (key)」！上面兩道齒痕，下面一個圓握把。",
      kataMnemonic: "鑰匙 (key) 的上半部齒痕，兩橫一斜俐落好認。",
      words: [
        { jp: "きって", kanji: "切手", zh: "郵票", romaji: "kitte" },
        { jp: "ケーキ", kanji: "", zh: "蛋糕", romaji: "keeki" }
      ]
    },
    {
      id: "ku", row: "ka", col: 2, hira: "く", kata: "ク", romaji: "ku",
      zhHint: "k + 不嘟嘴的 u，輕輕送氣。",
      hiraOrigin: "久", kataOrigin: "久",
      hiraMnemonic: "一個向左張開的鳥嘴（＜），像布穀鳥在叫「咕 (ku) 咕！」。",
      kataMnemonic: "取自「久」字的上半部，像一個帥「酷 (ku)」的 7 字造型。",
      words: [
        { jp: "くつ", kanji: "靴", zh: "鞋子", romaji: "kutsu" },
        { jp: "クラス", kanji: "", zh: "班級", romaji: "kurasu" }
      ]
    },
    {
      id: "ke", row: "ka", col: 3, hira: "け", kata: "ケ", romaji: "ke",
      zhHint: "k + e，類似英文 ke(t) 的短音。",
      hiraOrigin: "計", kataOrigin: "介",
      hiraMnemonic: "來自「計」字，左邊一豎、右邊十字，像計算機（ke）的形狀。",
      kataMnemonic: "長得像「竹」字的右半邊，也可以想成英文 K 稍微轉個角度。",
      words: [
        { jp: "けしき", kanji: "景色", zh: "風景", romaji: "keshiki" },
        { jp: "ケチャップ", kanji: "", zh: "番茄醬", romaji: "kechappu" }
      ]
    },
    {
      id: "ko", row: "ka", col: 4, hira: "こ", kata: "コ", romaji: "ko",
      zhHint: "k + o，短促清脆。",
      hiraOrigin: "己", kataOrigin: "己",
      hiraMnemonic: "「己」字簡化，上下兩道弧線像兩枚金「幣 (coin)」上下疊著。",
      kataMnemonic: "「己」字的上半邊框框，像一個打開左邊的「口 (ko)」字。",
      words: [
        { jp: "こども", kanji: "子供", zh: "小孩", romaji: "kodomo" },
        { jp: "コーヒー", kanji: "", zh: "咖啡", romaji: "koohii" }
      ]
    },

    // さ行
    {
      id: "sa", row: "sa", col: 0, hira: "さ", kata: "サ", romaji: "sa",
      zhHint: "類似「撒」，舌尖靠近上齒背輕輕送氣。",
      hiraOrigin: "左", kataOrigin: "散",
      hiraMnemonic: "和「き」只差一橫！像一把只有一齒的鑰匙，或「左」字草書。",
      kataMnemonic: "就是中文的草字頭「艹」！右邊那一豎往左彎，像「撒 (sa)」下的草種子。",
      words: [
        { jp: "さくら", kanji: "桜", zh: "櫻花", romaji: "sakura" },
        { jp: "サラダ", kanji: "", zh: "沙拉", romaji: "sarada" }
      ]
    },
    {
      id: "shi", row: "sa", col: 1, hira: "し", kata: "シ", romaji: "shi",
      zhHint: "接近中文「西」，不要捲舌。",
      hiraOrigin: "之", kataOrigin: "之",
      hiraMnemonic: "像一根彎彎的「吸 (shi)」管，或是釣魚鉤。",
      kataMnemonic: "像一張微笑的臉（兩點直排，下面由下往上挑），對你笑「嘻 (shi) 嘻」。",
      words: [
        { jp: "しお", kanji: "塩", zh: "鹽巴", romaji: "shio" },
        { jp: "シャツ", kanji: "", zh: "襯衫", romaji: "shatsu" }
      ]
    },
    {
      id: "su", row: "sa", col: 2, hira: "す", kata: "ス", romaji: "su",
      zhHint: "s + 不嘟嘴的 u，嘴唇放平，像輕輕發出「絲」帶點 u。",
      hiraOrigin: "寸", kataOrigin: "須",
      hiraMnemonic: "中間打一個圓圈再往左甩，像拿筷子捲「壽司 (sushi)」或拉麵。",
      kataMnemonic: "像一個正在滑雪（ski）衝刺的人，咻一聲「速 (su)」度超快！",
      words: [
        { jp: "すし", kanji: "寿司", zh: "壽司", romaji: "sushi" },
        { jp: "スープ", kanji: "", zh: "湯", romaji: "suupu" }
      ]
    },
    {
      id: "se", row: "sa", col: 3, hira: "せ", kata: "セ", romaji: "se",
      zhHint: "s + e，短促有力。",
      hiraOrigin: "世", kataOrigin: "世",
      hiraMnemonic: "就是「世」界的「世」去掉最左邊一豎！念起來剛好接近台語「世 (se)」。",
      kataMnemonic: "比平假名更精簡的「世」字，兩筆就寫完。",
      words: [
        { jp: "せかい", kanji: "世界", zh: "世界", romaji: "sekai" },
        { jp: "セーター", kanji: "", zh: "毛衣", romaji: "seetaa" }
      ]
    },
    {
      id: "so", row: "sa", col: 4, hira: "そ", kata: "ソ", romaji: "so",
      zhHint: "s + o，接近「搜」的短音。",
      hiraOrigin: "曽", kataOrigin: "曽",
      hiraMnemonic: "上面 Z 字下面 C 字一筆連寫，像縫紉機（sew）車出來的鋸齒線。",
      kataMnemonic: "取自「曽」字頭上兩點，一點一長撇由上往下，注意和「ン」區分！",
      words: [
        { jp: "そら", kanji: "空", zh: "天空", romaji: "sora" },
        { jp: "ソース", kanji: "", zh: "醬汁", romaji: "soosu" }
      ]
    },

    // た行
    {
      id: "ta", row: "ta", col: 0, hira: "た", kata: "タ", romaji: "ta",
      zhHint: "類似「他」，在字中會稍輕一點。",
      hiraOrigin: "太", kataOrigin: "多",
      hiraMnemonic: "左邊是「十」，右邊是「こ」，合起來就像英文的「t + a」＝ ta！",
      kataMnemonic: "就是「多」字的一半「夕」！夕陽西下「他 (ta)」回家了。",
      words: [
        { jp: "たまご", kanji: "卵", zh: "雞蛋", romaji: "tamago" },
        { jp: "タクシー", kanji: "", zh: "計程車", romaji: "takushii" }
      ]
    },
    {
      id: "chi", row: "ta", col: 1, hira: "ち", kata: "チ", romaji: "chi",
      zhHint: "接近中文「七」，不要捲舌。",
      hiraOrigin: "知", kataOrigin: "千",
      hiraMnemonic: "長得超像數字「5」，想像「5」跟「7 (chi)」是好兄弟！",
      kataMnemonic: "就是中文的「千」字！台語「千 (chhian)」的開頭音就是 chi。",
      words: [
        { jp: "ちず", kanji: "地図", zh: "地圖", romaji: "chizu" },
        { jp: "チーズ", kanji: "", zh: "起司", romaji: "chiizu" }
      ]
    },
    {
      id: "tsu", row: "ta", col: 2, hira: "つ", kata: "ツ", romaji: "tsu",
      zhHint: "接近「次」但嘴唇略帶 u 的氣流，短促清脆。",
      hiraOrigin: "川", kataOrigin: "川",
      hiraMnemonic: "像海嘯（tsunami）捲起來的一道大浪花！",
      kataMnemonic: "「川」字三筆變形：上排兩短點橫排，右邊一撇由上往下衝！",
      words: [
        { jp: "つき", kanji: "月", zh: "月亮", romaji: "tsuki" },
        { jp: "ツアー", kanji: "", zh: "旅行團", romaji: "tsuaa" }
      ]
    },
    {
      id: "te", row: "ta", col: 3, hira: "て", kata: "テ", romaji: "te",
      zhHint: "t + e，不拖音。",
      hiraOrigin: "天", kataOrigin: "天",
      hiraMnemonic: "像一隻彎曲的「手」（日文手就是 て te！），或是英文大寫 T 尾巴彎起來。",
      kataMnemonic: "來自「天」字，像一根電線桿（T）加上一撇，傳送「電 (te)」波。",
      words: [
        { jp: "てがみ", kanji: "手紙", zh: "信件", romaji: "tegami" },
        { jp: "テスト", kanji: "", zh: "測驗", romaji: "tesuto" }
      ]
    },
    {
      id: "to", row: "ta", col: 4, hira: "と", kata: "ト", romaji: "to",
      zhHint: "t + o，類似短促的「托」。",
      hiraOrigin: "止", kataOrigin: "止",
      hiraMnemonic: "像一根腳趾頭（toe）扎到一根刺！",
      kataMnemonic: "就是中文的「卜」字，蘿「蔔 (to)」站得直挺挺的。",
      words: [
        { jp: "とけい", kanji: "時計", zh: "時鐘／手錶", romaji: "tokei" },
        { jp: "トマト", kanji: "", zh: "番茄", romaji: "tomato" }
      ]
    },

    // な行
    {
      id: "na", row: "na", col: 0, hira: "な", kata: "ナ", romaji: "na",
      zhHint: "類似「那」。",
      hiraOrigin: "奈", kataOrigin: "奈",
      hiraMnemonic: "來自「奈」字：上面十字，右邊一點，下面打結，像「那 (na)」個蝴蝶結。",
      kataMnemonic: "取「奈」字上面的一橫一撇，俐落的十字偏左，像刀子（knife）。",
      words: [
        { jp: "なつ", kanji: "夏", zh: "夏天", romaji: "natsu" },
        { jp: "ナイフ", kanji: "", zh: "餐刀", romaji: "naifu" }
      ]
    },
    {
      id: "ni", row: "na", col: 1, hira: "に", kata: "ニ", romaji: "ni",
      zhHint: "類似「尼」。",
      hiraOrigin: "仁", kataOrigin: "仁",
      hiraMnemonic: "來自「仁」字，左邊一豎右邊一個「二」，日文數字 2 就是 に (ni)！",
      kataMnemonic: "直接寫成中文的「二」！上短下長，念「に (ni)」。",
      words: [
        { jp: "にく", kanji: "肉", zh: "肉", romaji: "niku" },
        { jp: "ニュース", kanji: "", zh: "新聞", romaji: "nyuusu" }
      ]
    },
    {
      id: "nu", row: "na", col: 2, hira: "ぬ", kata: "ヌ", romaji: "nu",
      zhHint: "n + 不嘟嘴的 u。",
      hiraOrigin: "奴", kataOrigin: "奴",
      hiraMnemonic: "「奴」字草書，尾巴多打了一個圈圈！想成筷子捲起一團「麵條 (noodle)」。",
      kataMnemonic: "取自「奴」字右邊的「又」，像兩根筷子夾住麵條 (noodle)。",
      words: [
        { jp: "ぬいぐるみ", kanji: "", zh: "絨毛娃娃", romaji: "nuigurumi" },
        { jp: "ヌードル", kanji: "", zh: "麵條", romaji: "nuudoru" }
      ]
    },
    {
      id: "ne", row: "na", col: 3, hira: "ね", kata: "ネ", romaji: "ne",
      zhHint: "n + e，短促平穩。",
      hiraOrigin: "祢", kataOrigin: "祢",
      hiraMnemonic: "右邊尾巴捲成小圈圈，像「貓咪 (neko)」蜷起來的尾巴！",
      kataMnemonic: "就是中文的示字旁「礻」，源自「祢」字的左邊。",
      words: [
        { jp: "ねこ", kanji: "猫", zh: "貓咪", romaji: "neko" },
        { jp: "ネクタイ", kanji: "", zh: "領帶", romaji: "nekutai" }
      ]
    },
    {
      id: "no", row: "na", col: 4, hira: "の", kata: "ノ", romaji: "no",
      zhHint: "n + o，非常常見的助詞「的」。",
      hiraOrigin: "乃", kataOrigin: "乃",
      hiraMnemonic: "繞一圈像禁止標誌「NO！」的圓圈，台灣招牌也超常見「の」！",
      kataMnemonic: "「乃」字的第一筆，簡潔有力的一撇「ノ」，說「NO」乾脆俐落。",
      words: [
        { jp: "のり", kanji: "海苔", zh: "海苔", romaji: "nori" },
        { jp: "ノート", kanji: "", zh: "筆記本", romaji: "nooto" }
      ]
    },

    // は行
    {
      id: "ha", row: "ha", col: 0, hira: "は", kata: "ハ", romaji: "ha",
      zhHint: "類似「哈」。當助詞時讀作「wa」。",
      hiraOrigin: "波", kataOrigin: "八",
      hiraMnemonic: "左邊一豎、右邊十字打結，像英文 H + a，開心大笑「哈 (ha) 哈！」。",
      kataMnemonic: "就是中文的「八」字！八字鬍大叔笑起來「哈 (ha) 哈哈」。",
      words: [
        { jp: "はな", kanji: "花", zh: "花朵", romaji: "hana" },
        { jp: "ハンバーガー", kanji: "", zh: "漢堡", romaji: "hanbaagaa" }
      ]
    },
    {
      id: "hi", row: "ha", col: 1, hira: "ひ", kata: "ヒ", romaji: "hi",
      zhHint: "接近「嘻」，氣流從舌面與硬顎間輕輕送出。",
      hiraOrigin: "比", kataOrigin: "比",
      hiraMnemonic: "長得像一張大大咧開的笑臉嘴巴，發出「嘻 (hi) 嘻」笑聲！",
      kataMnemonic: "取自「比」字的左半邊「匕」，像一隻「匕 (hi)」首。",
      words: [
        { jp: "ひと", kanji: "人", zh: "人", romaji: "hito" },
        { jp: "ヒーロー", kanji: "", zh: "英雄", romaji: "hiiroo" }
      ]
    },
    {
      id: "fu", row: "ha", col: 2, hira: "ふ", kata: "フ", romaji: "fu",
      zhHint: "雙唇微開輕輕吹氣（像吹熄蠟燭），上齒不要咬下唇。",
      hiraOrigin: "不", kataOrigin: "不",
      hiraMnemonic: "像「富 (Fu)」士山山頂飄著一朵白雲，左右還有兩棵小樹。",
      kataMnemonic: "像富士山的一側山坡，只有一筆，輕吹一口氣「呼 (fu)」。",
      words: [
        { jp: "ふゆ", kanji: "冬", zh: "冬天", romaji: "fuyu" },
        { jp: "フルーツ", kanji: "", zh: "水果", romaji: "furuutsu" }
      ]
    },
    {
      id: "he", row: "ha", col: 3, hira: "へ", kata: "ヘ", romaji: "he",
      zhHint: "h + e。當方向助詞時讀作「e」。",
      hiraOrigin: "部", kataOrigin: "部",
      hiraMnemonic: "平片假名幾乎長一模一樣！像一座小山丘或微笑的眼睛「へ」。",
      kataMnemonic: "和平假名「へ」幾乎完全相同，線條稍微硬挺一點。",
      words: [
        { jp: "へや", kanji: "部屋", zh: "房間", romaji: "heya" },
        { jp: "ヘルメット", kanji: "", zh: "安全帽", romaji: "herumetto" }
      ]
    },
    {
      id: "ho", row: "ha", col: 4, hira: "ほ", kata: "ホ", romaji: "ho",
      zhHint: "類似「齁」的短音。",
      hiraOrigin: "保", kataOrigin: "保",
      hiraMnemonic: "比「は」多了一頂帽子（兩橫不出頭），像聖誕老人戴帽子喊「Ho Ho Ho！」。",
      kataMnemonic: "取自「保」字右下方的「木」字簡化，像「ホ」裡有十字與兩點。",
      words: [
        { jp: "ほし", kanji: "星", zh: "星星", romaji: "hoshi" },
        { jp: "ホテル", kanji: "", zh: "飯店", romaji: "hoteru" }
      ]
    },

    // ま行
    {
      id: "ma", row: "ma", col: 0, hira: "ま", kata: "マ", romaji: "ma",
      zhHint: "類似「媽」。",
      hiraOrigin: "末", kataOrigin: "末",
      hiraMnemonic: "來自「末」字，兩橫穿過一豎再打結，像「媽 (ma)」媽綁起圍裙。",
      kataMnemonic: "像媽媽張開雙臂的側面，兩筆折角乾脆好認。",
      words: [
        { jp: "まち", kanji: "町", zh: "城鎮／街道", romaji: "machi" },
        { jp: "マンゴー", kanji: "", zh: "芒果", romaji: "mangoo" }
      ]
    },
    {
      id: "mi", row: "ma", col: 1, hira: "み", kata: "ミ", romaji: "mi",
      zhHint: "類似「咪」。",
      hiraOrigin: "美", kataOrigin: "三",
      hiraMnemonic: "長得像數字「21」，想像「21」歲正是「美 (mi)」麗的年紀！",
      kataMnemonic: "三條斜斜的「貓咪 (mi)」鬍鬚，就是「三」字斜寫！",
      words: [
        { jp: "みず", kanji: "水", zh: "水", romaji: "mizu" },
        { jp: "ミルク", kanji: "", zh: "牛奶", romaji: "miruku" }
      ]
    },
    {
      id: "mu", row: "ma", col: 2, hira: "む", kata: "ム", romaji: "mu",
      zhHint: "m + 不嘟嘴的 u。",
      hiraOrigin: "武", kataOrigin: "牟",
      hiraMnemonic: "像一頭乳牛的側臉，右上角還有一隻耳朵，叫著「哞 (mu)〜」。",
      kataMnemonic: "就是「牟」字上面那個「厶」！牛叫聲就是「牟 (mu)」。",
      words: [
        { jp: "むし", kanji: "虫", zh: "昆蟲", romaji: "mushi" },
        { jp: "ムード", kanji: "", zh: "氣氛", romaji: "muudo" }
      ]
    },
    {
      id: "me", row: "ma", col: 3, hira: "め", kata: "メ", romaji: "me",
      zhHint: "m + e，日文的「眼睛」就念 め (me)。",
      hiraOrigin: "女", kataOrigin: "女",
      hiraMnemonic: "「女」字草書！和「ぬ」很像，但「め」沒有尾巴小圈圈，像一隻「眼 (me)」睛。",
      kataMnemonic: "取自「女」字交叉的那兩筆，像一個俐落的打叉「メ」。",
      words: [
        { jp: "めがね", kanji: "眼鏡", zh: "眼鏡", romaji: "megane" },
        { jp: "メロン", kanji: "", zh: "哈密瓜", romaji: "meron" }
      ]
    },
    {
      id: "mo", row: "ma", col: 4, hira: "も", kata: "モ", romaji: "mo",
      zhHint: "m + o，類似短促的「摸」。",
      hiraOrigin: "毛", kataOrigin: "毛",
      hiraMnemonic: "就是中文的「毛 (mo)」字！想成在釣魚鉤上多加（more）兩隻餌。",
      kataMnemonic: "也是「毛」字去掉捲尾，兩橫一豎折，方正版的毛。",
      words: [
        { jp: "もも", kanji: "桃", zh: "水蜜桃", romaji: "momo" },
        { jp: "モデル", kanji: "", zh: "模特兒", romaji: "moderu" }
      ]
    },

    // や行
    {
      id: "ya", row: "ya", col: 0, hira: "や", kata: "ヤ", romaji: "ya",
      zhHint: "類似「呀」。",
      hiraOrigin: "也", kataOrigin: "也",
      hiraMnemonic: "來自「也」字，像一隻長角氂牛（yak）的側影。",
      kataMnemonic: "同樣來自「也」字，比平假名少了右邊一點，更俐落有角。",
      words: [
        { jp: "やま", kanji: "山", zh: "山", romaji: "yama" },
        { jp: "ヤクルト", kanji: "", zh: "養樂多", romaji: "yakuruto" }
      ]
    },
    {
      id: "yu", row: "ya", col: 2, hira: "ゆ", kata: "ユ", romaji: "yu",
      zhHint: "y + 不嘟嘴的 u，接近輕促的「優」。",
      hiraOrigin: "由", kataOrigin: "由",
      hiraMnemonic: "像一條向右游的熱帶魚！日本溫泉暖簾上常寫著大大的「ゆ（湯）」。",
      kataMnemonic: "像潛水艇伸出水面的潛望鏡，底下一橫是水面。",
      words: [
        { jp: "ゆき", kanji: "雪", zh: "雪", romaji: "yuki" },
        { jp: "ユニクロ", kanji: "", zh: "UNIQLO", romaji: "yunikuro" }
      ]
    },
    {
      id: "yo", row: "ya", col: 4, hira: "よ", kata: "ヨ", romaji: "yo",
      zhHint: "類似「優」的 o 音（yo）。",
      hiraOrigin: "与", kataOrigin: "與",
      hiraMnemonic: "像一顆垂著繩子的「溜溜球 (yo-yo)」，隨時可以甩出去！",
      kataMnemonic: "像左右反轉的英文大寫「E」，三橫對齊右邊，念「喲 (yo)！」。",
      words: [
        { jp: "よる", kanji: "夜", zh: "夜晚", romaji: "yoru" },
        { jp: "ヨーグルト", kanji: "", zh: "優格", romaji: "yooguruto" }
      ]
    },

    // ら行
    {
      id: "ra", row: "ra", col: 0, hira: "ら", kata: "ラ", romaji: "ra",
      zhHint: "舌尖輕彈上顎一下（介於 la 與 ra 之間），不捲舌。",
      hiraOrigin: "良", kataOrigin: "良",
      hiraMnemonic: "像數字「5」戴了一頂小帽子，像一隻可愛的兔子（rabbit）。",
      kataMnemonic: "像一碗「拉 (ra)」麵的蓋子微掀開，飄出香味！",
      words: [
        { jp: "らいねん", kanji: "来年", zh: "明年", romaji: "rainen" },
        { jp: "ラーメン", kanji: "", zh: "拉麵", romaji: "raamen" }
      ]
    },
    {
      id: "ri", row: "ra", col: 1, hira: "り", kata: "リ", romaji: "ri",
      zhHint: "舌尖輕彈發 ri/li，像「利」的輕音。",
      hiraOrigin: "利", kataOrigin: "利",
      hiraMnemonic: "就是「利」字的右半邊（刂），兩條河岸像一條「河流 (river)」。",
      kataMnemonic: "和平假名幾乎一樣！只是左邊那一豎不帶回勾，更筆直。",
      words: [
        { jp: "りんご", kanji: "林檎", zh: "蘋果", romaji: "ringo" },
        { jp: "リボン", kanji: "", zh: "緞帶", romaji: "ribon" }
      ]
    },
    {
      id: "ru", row: "ra", col: 2, hira: "る", kata: "ル", romaji: "ru",
      zhHint: "舌尖輕彈 + 不嘟嘴的 u。",
      hiraOrigin: "留", kataOrigin: "流",
      hiraMnemonic: "像數字「3」尾巴多繞一個紅寶石（ruby）圈圈！對照「ろ」沒有圈圈。",
      kataMnemonic: "取自「流」字右下方，像樹「根 (root)」分開的兩條腿。",
      words: [
        { jp: "るす", kanji: "留守", zh: "不在家", romaji: "rusu" },
        { jp: "ルール", kanji: "", zh: "規則", romaji: "ruuru" }
      ]
    },
    {
      id: "re", row: "ra", col: 3, hira: "れ", kata: "レ", romaji: "re",
      zhHint: "舌尖輕彈 + e。",
      hiraOrigin: "礼", kataOrigin: "礼",
      hiraMnemonic: "跟「ね」「わ」是三胞胎！但「れ」的尾巴向右踢出去，像在「練 (re)」踢腿！",
      kataMnemonic: "就是「礼」字的右半邊，像一個大大的打勾「レ」，準備好（ready）！",
      words: [
        { jp: "れきし", kanji: "歴史", zh: "歷史", romaji: "rekishi" },
        { jp: "レモン", kanji: "", zh: "檸檬", romaji: "remon" }
      ]
    },
    {
      id: "ro", row: "ra", col: 4, hira: "ろ", kata: "ロ", romaji: "ro",
      zhHint: "舌尖輕彈 + o。",
      hiraOrigin: "呂", kataOrigin: "呂",
      hiraMnemonic: "長得像數字「3」，比「る」少了尾巴的小圈圈，是一條暢通的「路 (road)」。",
      kataMnemonic: "就是中文的「口」字！取自「呂」字的一半，像機器人（robot）的方頭。",
      words: [
        { jp: "ろうそく", kanji: "蝋燭", zh: "蠟燭", romaji: "rousoku" },
        { jp: "ロボット", kanji: "", zh: "機器人", romaji: "robotto" }
      ]
    },

    // わ行
    {
      id: "wa", row: "wa", col: 0, hira: "わ", kata: "ワ", romaji: "wa",
      zhHint: "類似「哇」，雙唇不必過度收圓。",
      hiraOrigin: "和", kataOrigin: "和",
      hiraMnemonic: "三胞胎中最圓潤的一位！大大的圓肚子像「哇 (wa)」吃太飽了。",
      kataMnemonic: "「和」字右邊「口」打開底部，像一隻「青蛙 (wa)」張開嘴。",
      words: [
        { jp: "わたし", kanji: "私", zh: "我", romaji: "watashi" },
        { jp: "ワイン", kanji: "", zh: "葡萄酒", romaji: "wain" }
      ]
    },
    {
      id: "wo", row: "wa", col: 2, hira: "を", kata: "ヲ", romaji: "o (wo)",
      zhHint: "現代日文發音與「お」相同，主要用來當文法助詞（受詞標記）。",
      hiraOrigin: "遠", kataOrigin: "乎",
      hiraMnemonic: "像一個人站在懸崖邊喊「喔 (o)！好高！」。幾乎只當助詞出現。",
      kataMnemonic: "兩橫加一撇，平常很少出現，多半只在漫畫擬聲詞或特殊標記看到。",
      words: [
        { jp: "みずをのむ", kanji: "水を飲む", zh: "喝水", romaji: "mizu o nomu" },
        { jp: "ほんをよむ", kanji: "本を読む", zh: "看書", romaji: "hon o yomu" }
      ]
    },
    {
      id: "n", row: "wa", col: 4, hira: "ん", kata: "ン", romaji: "n",
      zhHint: "鼻音撥音，自成一拍，絕不會出現在單字的第一個字。",
      hiraOrigin: "无", kataOrigin: "尓",
      hiraMnemonic: "長得就像英文小寫的「n」！念起來就是鼻音「嗯 (n)」。",
      kataMnemonic: "只有一點＋由下往上挑的一畫（單眼眨眼），注意別跟「ソ」搞混！",
      words: [
        { jp: "ほん", kanji: "本", zh: "書本", romaji: "hon" },
        { jp: "パン", kanji: "", zh: "麵包", romaji: "pan" }
      ]
    }
  ];

  // Dakuon & Handakuon (濁音・半濁音)
  var DAKUON = [
    { row: "が行", items: [
      { hira: "が", kata: "ガ", romaji: "ga" }, { hira: "ぎ", kata: "ギ", romaji: "gi" },
      { hira: "ぐ", kata: "グ", romaji: "gu" }, { hira: "げ", kata: "ゲ", romaji: "ge" }, { hira: "ご", kata: "ゴ", romaji: "go" }
    ]},
    { row: "ざ行", items: [
      { hira: "ざ", kata: "ザ", romaji: "za" }, { hira: "じ", kata: "ジ", romaji: "ji" },
      { hira: "ず", kata: "ズ", romaji: "zu" }, { hira: "ぜ", kata: "ゼ", romaji: "ze" }, { hira: "ぞ", kata: "ゾ", romaji: "zo" }
    ]},
    { row: "だ行", items: [
      { hira: "だ", kata: "ダ", romaji: "da" }, { hira: "ぢ", kata: "ヂ", romaji: "ji" },
      { hira: "づ", kata: "ヅ", romaji: "zu" }, { hira: "で", kata: "デ", romaji: "de" }, { hira: "ど", kata: "ド", romaji: "do" }
    ]},
    { row: "ば行", items: [
      { hira: "ば", kata: "バ", romaji: "ba" }, { hira: "び", kata: "ビ", romaji: "bi" },
      { hira: "ぶ", kata: "ブ", romaji: "bu" }, { hira: "べ", kata: "ベ", romaji: "be" }, { hira: "ぼ", kata: "ボ", romaji: "bo" }
    ]},
    { row: "ぱ行（半濁音）", items: [
      { hira: "ぱ", kata: "パ", romaji: "pa" }, { hira: "ぴ", kata: "ピ", romaji: "pi" },
      { hira: "ぷ", kata: "プ", romaji: "pu" }, { hira: "ぺ", kata: "ペ", romaji: "pe" }, { hira: "ぽ", kata: "ポ", romaji: "po" }
    ]}
  ];

  // Youon (拗音)
  var YOUON = [
    { row: "き", items: [{ hira: "きゃ", kata: "キャ", romaji: "kya" }, { hira: "きゅ", kata: "キュ", romaji: "kyu" }, { hira: "きょ", kata: "キョ", romaji: "kyo" }] },
    { row: "し", items: [{ hira: "しゃ", kata: "シャ", romaji: "sha" }, { hira: "しゅ", kata: "シュ", romaji: "shu" }, { hira: "しょ", kata: "ショ", romaji: "sho" }] },
    { row: "ち", items: [{ hira: "ちゃ", kata: "チャ", romaji: "cha" }, { hira: "ちゅ", kata: "チュ", romaji: "chu" }, { hira: "ちょ", kata: "チョ", romaji: "cho" }] },
    { row: "に", items: [{ hira: "にゃ", kata: "ニャ", romaji: "nya" }, { hira: "にゅ", kata: "ニュ", romaji: "nyu" }, { hira: "にょ", kata: "ニョ", romaji: "nyo" }] },
    { row: "ひ", items: [{ hira: "ひゃ", kata: "ヒャ", romaji: "hya" }, { hira: "ひゅ", kata: "ヒュ", romaji: "hyu" }, { hira: "ひょ", kata: "ヒョ", romaji: "hyo" }] },
    { row: "み", items: [{ hira: "みゃ", kata: "ミャ", romaji: "mya" }, { hira: "みゅ", kata: "ミュ", romaji: "myu" }, { hira: "みょ", kata: "ミョ", romaji: "myo" }] },
    { row: "り", items: [{ hira: "りゃ", kata: "リャ", romaji: "rya" }, { hira: "りゅ", kata: "リュ", romaji: "ryu" }, { hira: "りょ", kata: "リョ", romaji: "ryo" }] },
    { row: "ぎ", items: [{ hira: "ぎゃ", kata: "ギャ", romaji: "gya" }, { hira: "ぎゅ", kata: "ギュ", romaji: "gyu" }, { hira: "ぎょ", kata: "ギョ", romaji: "gyo" }] },
    { row: "じ", items: [{ hira: "じゃ", kata: "ジャ", romaji: "ja" }, { hira: "じゅ", kata: "ジュ", romaji: "ju" }, { hira: "じょ", kata: "ジョ", romaji: "jo" }] },
    { row: "び", items: [{ hira: "びゃ", kata: "ビャ", romaji: "bya" }, { hira: "びゅ", kata: "ビュ", romaji: "byu" }, { hira: "びょ", kata: "ビョ", romaji: "byo" }] },
    { row: "ぴ", items: [{ hira: "ぴゃ", kata: "ピャ", romaji: "pya" }, { hira: "ぴゅ", kata: "ピュ", romaji: "pyu" }, { hira: "ぴょ", kata: "ピョ", romaji: "pyo" }] }
  ];

  // Confusable "Twin" Groups (雙胞胎找碴)
  var TWIN_GROUPS = [
    {
      id: "hira-ao", script: "hira", title: "あ vs お",
      ids: ["a", "o"],
      tip: "「あ」下面繞大圈沒點點；「お」右上方多一顆飛出去的小點點。"
    },
    {
      id: "hira-nume", script: "hira", title: "ぬ vs め",
      ids: ["nu", "me"],
      tip: "「ぬ (noodle)」尾巴多捲一圈像麵條；「め (眼)」尾巴乾脆停住沒捲圈。"
    },
    {
      id: "hira-wanere", script: "hira", title: "わ・ね・れ 三胞胎",
      ids: ["wa", "ne", "re"],
      tip: "「わ」大圓肚收進去；「ね」尾巴捲小圈像貓尾；「れ」尾巴往右外踢出去！"
    },
    {
      id: "hira-ruro", script: "hira", title: "る vs ろ",
      ids: ["ru", "ro"],
      tip: "「る」尾巴有圓圈像握著寶石；「ろ」尾巴空空如也像數字 3。"
    },
    {
      id: "hira-sachi", script: "hira", title: "さ vs ち vs き",
      ids: ["sa", "chi", "ki"],
      tip: "「さ」開口朝左、「ち」開口朝右（像 5）、「き」有兩道橫線。"
    },
    {
      id: "hira-haho", script: "hira", title: "は vs ほ vs ま",
      ids: ["ha", "ho", "ma"],
      tip: "「は」右邊一橫、「ほ」右邊兩橫不出頭、「ま」沒有左豎且兩橫穿過。"
    },
    {
      id: "kata-shitsu", script: "kata", title: "大魔王：シ・ツ・ソ・ン",
      ids: ["shi", "tsu", "so", "n"],
      tip: "口訣「シン向上挑、ツソ向下衝」！左邊直排點是 シ/ン，上面橫排點是 ツ/ソ。"
    },
    {
      id: "kata-kuketa", script: "kata", title: "ク・ケ・タ・ワ",
      ids: ["ku", "ke", "ta", "wa"],
      tip: "「ク」沒出頭、「タ」中間多一點像夕、「ケ」多一橫、「ワ」左邊是直豎。"
    },
    {
      id: "kata-ama", script: "kata", title: "ア vs マ vs ヤ",
      ids: ["a", "ma", "ya"],
      tip: "「ア」第二筆往左撇、「マ」第二筆往右下點、「ヤ」第二筆穿出頭。"
    },
    {
      id: "kata-noko", script: "kata", title: "コ vs ユ vs ヨ",
      ids: ["ko", "yu", "yo"],
      tip: "「コ」口字缺左邊、「ユ」底線往左右突出、「ヨ」中間多一橫。"
    }
  ];

  // Words unlocked progressively by row (5 words per row, using ONLY kana from this row & earlier rows!)
  var ROW_WORDS = {
    a: [
      { jp: "あい", kanji: "愛", zh: "愛", chars: ["あ", "い"] },
      { jp: "あお", kanji: "青", zh: "藍色", chars: ["あ", "お"] },
      { jp: "いえ", kanji: "家", zh: "家", chars: ["い", "え"] },
      { jp: "うえ", kanji: "上", zh: "上面", chars: ["う", "え"] },
      { jp: "あう", kanji: "会う", zh: "見面", chars: ["あ", "う"] }
    ],
    ka: [
      { jp: "あか", kanji: "赤", zh: "紅色", chars: ["あ", "か"] },
      { jp: "えき", kanji: "駅", zh: "車站", chars: ["え", "き"] },
      { jp: "いけ", kanji: "池", zh: "池塘", chars: ["い", "け"] },
      { jp: "こえ", kanji: "声", zh: "聲音", chars: ["こ", "え"] },
      { jp: "かお", kanji: "顔", zh: "臉", chars: ["か", "お"] }
    ],
    sa: [
      { jp: "すし", kanji: "寿司", zh: "壽司", chars: ["す", "し"] },
      { jp: "かさ", kanji: "傘", zh: "雨傘", chars: ["か", "さ"] },
      { jp: "あさ", kanji: "朝", zh: "早晨", chars: ["あ", "さ"] },
      { jp: "せかい", kanji: "世界", zh: "世界", chars: ["せ", "か", "い"] },
      { jp: "すいか", kanji: "西瓜", zh: "西瓜", chars: ["す", "い", "か"] }
    ],
    ta: [
      { jp: "くつ", kanji: "靴", zh: "鞋子", chars: ["く", "つ"] },
      { jp: "つき", kanji: "月", zh: "月亮", chars: ["つ", "き"] },
      { jp: "あした", kanji: "明日", zh: "明天", chars: ["あ", "し", "た"] },
      { jp: "とけい", kanji: "時計", zh: "時鐘", chars: ["と", "け", "い"] },
      { jp: "くち", kanji: "口", zh: "嘴巴", chars: ["く", "ち"] }
    ],
    na: [
      { jp: "いぬ", kanji: "犬", zh: "狗", chars: ["い", "ぬ"] },
      { jp: "ねこ", kanji: "猫", zh: "貓咪", chars: ["ね", "こ"] },
      { jp: "なつ", kanji: "夏", zh: "夏天", chars: ["な", "つ"] },
      { jp: "にく", kanji: "肉", zh: "肉", chars: ["に", "く"] },
      { jp: "かに", kanji: "蟹", zh: "螃蟹", chars: ["か", "に"] }
    ],
    ha: [
      { jp: "はな", kanji: "花", zh: "花朵", chars: ["は", "な"] },
      { jp: "ほし", kanji: "星", zh: "星星", chars: ["ほ", "し"] },
      { jp: "ひと", kanji: "人", zh: "人", chars: ["ひ", "と"] },
      { jp: "はし", kanji: "箸／橋", zh: "筷子／橋", chars: ["は", "し"] },
      { jp: "ふね", kanji: "船", zh: "船", chars: ["ふ", "ね"] }
    ],
    ma: [
      { jp: "うみ", kanji: "海", zh: "大海", chars: ["う", "み"] },
      { jp: "あめ", kanji: "雨", zh: "雨", chars: ["あ", "め"] },
      { jp: "もも", kanji: "桃", zh: "水蜜桃", chars: ["も", "も"] },
      { jp: "まち", kanji: "町", zh: "城鎮", chars: ["ま", "ち"] },
      { jp: "みみ", kanji: "耳", zh: "耳朵", chars: ["み", "み"] }
    ],
    ya: [
      { jp: "やま", kanji: "山", zh: "山", chars: ["や", "ま"] },
      { jp: "ゆき", kanji: "雪", zh: "雪", chars: ["ゆ", "き"] },
      { jp: "へや", kanji: "部屋", zh: "房間", chars: ["へ", "や"] },
      { jp: "ふゆ", kanji: "冬", zh: "冬天", chars: ["ふ", "ゆ"] },
      { jp: "ゆめ", kanji: "夢", zh: "夢／夢想", chars: ["ゆ", "め"] }
    ],
    ra: [
      { jp: "そら", kanji: "空", zh: "天空", chars: ["そ", "ら"] },
      { jp: "さくら", kanji: "桜", zh: "櫻花", chars: ["さ", "く", "ら"] },
      { jp: "よる", kanji: "夜", zh: "夜晚", chars: ["よ", "る"] },
      { jp: "のり", kanji: "海苔", zh: "海苔", chars: ["の", "り"] },
      { jp: "くるま", kanji: "車", zh: "汽車", chars: ["く", "る", "ま"] }
    ],
    wa: [
      { jp: "わたし", kanji: "私", zh: "我", chars: ["わ", "た", "し"] },
      { jp: "ほん", kanji: "本", zh: "書本", chars: ["ほ", "ん"] },
      { jp: "みかん", kanji: "蜜柑", zh: "橘子", chars: ["み", "か", "ん"] },
      { jp: "にほん", kanji: "日本", zh: "日本", chars: ["に", "ほ", "ん"] },
      { jp: "かわ", kanji: "川", zh: "河流", chars: ["か", "わ"] }
    ]
  };

  // Word Tile Puzzle Bank (Hiragana + Katakana)
  var PUZZLE_WORDS = [
    { jp: "すし", kanji: "寿司", zh: "壽司", script: "hira", chars: ["す", "し"] },
    { jp: "ねこ", kanji: "猫", zh: "貓咪", script: "hira", chars: ["ね", "こ"] },
    { jp: "いぬ", kanji: "犬", zh: "狗狗", script: "hira", chars: ["い", "ぬ"] },
    { jp: "さくら", kanji: "桜", zh: "櫻花", script: "hira", chars: ["さ", "く", "ら"] },
    { jp: "やま", kanji: "山", zh: "高山", script: "hira", chars: ["や", "ま"] },
    { jp: "うみ", kanji: "海", zh: "大海", script: "hira", chars: ["う", "み"] },
    { jp: "そら", kanji: "空", zh: "天空", script: "hira", chars: ["そ", "ら"] },
    { jp: "あめ", kanji: "雨", zh: "下雨", script: "hira", chars: ["あ", "め"] },
    { jp: "ゆき", kanji: "雪", zh: "白雪", script: "hira", chars: ["ゆ", "き"] },
    { jp: "はな", kanji: "花", zh: "花朵", script: "hira", chars: ["は", "な"] },
    { jp: "ほし", kanji: "星", zh: "星星", script: "hira", chars: ["ほ", "し"] },
    { jp: "つき", kanji: "月", zh: "月亮", script: "hira", chars: ["つ", "き"] },
    { jp: "にほん", kanji: "日本", zh: "日本", script: "hira", chars: ["に", "ほ", "ん"] },
    { jp: "みかん", kanji: "蜜柑", zh: "橘子", script: "hira", chars: ["み", "か", "ん"] },
    { jp: "あした", kanji: "明日", zh: "明天", script: "hira", chars: ["あ", "し", "た"] },
    { jp: "とけい", kanji: "時計", zh: "手錶／時鐘", script: "hira", chars: ["と", "け", "い"] },
    { jp: "わたし", kanji: "私", zh: "我", script: "hira", chars: ["わ", "た", "し"] },
    { jp: "かわいい", kanji: "可愛い", zh: "可愛", script: "hira", chars: ["か", "わ", "い", "い"] },
    { jp: "カメラ", kanji: "", zh: "相機", script: "kata", chars: ["カ", "メ", "ラ"] },
    { jp: "トマト", kanji: "", zh: "番茄", script: "kata", chars: ["ト", "マ", "ト"] },
    { jp: "ホテル", kanji: "", zh: "飯店", script: "kata", chars: ["ホ", "テ", "ル"] },
    { jp: "メロン", kanji: "", zh: "哈密瓜", script: "kata", chars: ["メ", "ロ", "ン"] },
    { jp: "レモン", kanji: "", zh: "檸檬", script: "kata", chars: ["レ", "モ", "ン"] },
    { jp: "ミルク", kanji: "", zh: "牛奶", script: "kata", chars: ["ミ", "ル", "ク"] },
    { jp: "テスト", kanji: "", zh: "測驗", script: "kata", chars: ["テ", "ス", "ト"] },
    { jp: "クラス", kanji: "", zh: "班級", script: "kata", chars: ["ク", "ラ", "ス"] },
    { jp: "アイス", kanji: "", zh: "冰淇淋", script: "kata", chars: ["ア", "イ", "ス"] },
    { jp: "ナイフ", kanji: "", zh: "餐刀", script: "kata", chars: ["ナ", "イ", "フ"] }
  ];

  // Build quick lookup map
  var BY_ID = {};
  for (var i = 0; i < SEION.length; i++) {
    BY_ID[SEION[i].id] = SEION[i];
  }

  function getRowItems(rowId) {
    return SEION.filter(function (item) {
      return item.row === rowId;
    });
  }

  global.KANA_DATA = {
    ROWS: ROWS,
    SEION: SEION,
    DAKUON: DAKUON,
    YOUON: YOUON,
    TWIN_GROUPS: TWIN_GROUPS,
    ROW_WORDS: ROW_WORDS,
    PUZZLE_WORDS: PUZZLE_WORDS,
    BY_ID: BY_ID,
    getRowItems: getRowItems
  };
})(window);

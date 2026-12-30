/* ==========================================================================
   日々日本語・歌謠日語 (songs_data.js)
   內建 3 首公有領域日本經典歌曲（赤とんぼ、シャボン玉、仰げば尊し）
   - 每個 learn 日皆含 5～6 個生字、3～4 條文法，並附日常例句與振假名
   - 內建已驗證之推薦 YouTube 連結清單，支援一鍵切換或自訂貼上
   - 附空白 JSON 範本產生器（不含羅馬拼音）
   ========================================================================== */

(function (global) {
  'use strict';

  const BUILTIN_SONGS = [
    /* ======================================================================
       1. 赤とんぼ（三木露風 作詞・山田耕筰 作曲｜公有領域｜N4｜5 天）
       ====================================================================== */
    {
      schemaVersion: '1.2',
      id: 'pd-akatombo',
      sourceType: 'builtin_pd',
      title: '赤とんぼ',
      titleReading: 'あかとんぼ',
      titleZh: '紅蜻蜓',
      artist: '日本童謠',
      lyricist: '三木露風',
      composer: '山田耕筰',
      difficulty: 'N4',
      totalDays: 5,
      youtubeVideoId: '1D-g_3oJ35s',
      recommendedVideos: [
        { id: '1D-g_3oJ35s', label: 'すくいく（國王唱片・歌詞附）' },
        { id: 'Ld4e1dw0bWI', label: '結花乃（溫柔動畫・歌詞附）' },
        { id: 'UDdCSDOWWXU', label: 'ひまわり（清晰伴奏・歌詞附）' }
      ],
      youtubeSearchQuery: '赤とんぼ 童謡 歌詞',
      tags: ['童謠', '公有領域', '懷舊', 'N4'],
      lyrics: [
        {
          id: 'L01',
          section: '1番',
          day: 1,
          startSec: 13.8,
          endSec: 24.3,
          text: '夕焼け小焼けの赤とんぼ',
          ttsText: 'ゆうやけこやけの、あかとんぼ',
          ruby: [
            { t: '夕焼', r: 'ゆうや' }, { t: 'け' },
            { t: '小焼', r: 'こや' }, { t: 'けの' },
            { t: '赤', r: 'あか' }, { t: 'とんぼ' }
          ],
          zh: '晚霞滿天中的紅蜻蜓',
          standardJp: '夕焼けの空にいる赤とんぼ',
          note: '「小焼け」是接在「夕焼け」後的韻律詞，用來加強傍晚餘暉的氛圍。',
          breakdown: {
            vocab: [
              { word: '夕焼け', reading: 'ゆうやけ', pos: '名詞', jlpt: 'N4', meaning: '晚霞、夕陽餘暉', note: '黃昏時天空被夕陽染紅的景象' },
              { word: '小焼け', reading: 'こやけ', pos: '名詞', jlpt: 'N3', meaning: '晚霞餘暉（韻律強調詞）', note: '常接在「夕焼け」之後加強傍晚氣氛' },
              { word: '赤とんぼ', reading: 'あかとんぼ', pos: '名詞', jlpt: 'N4', meaning: '紅蜻蜓', note: '日本秋季代表昆蟲' }
            ],
            grammar: [
              { pattern: '名詞＋の＋名詞', jlpt: 'N5', meaning: '……的……', explanation: '用助詞「の」連接名詞，表示「晚霞滿天之中的紅蜻蜓」。' }
            ]
          }
        },
        {
          id: 'L02',
          section: '1番',
          day: 1,
          startSec: 24.9,
          endSec: 35.3,
          text: '負われて見たのはいつの日か',
          ttsText: 'おわれてみたのは、いつのひか',
          ruby: [
            { t: '負', r: 'お' }, { t: 'われて' },
            { t: '見', r: 'み' }, { t: 'たのはいつの' },
            { t: '日', r: 'ひ' }, { t: 'か' }
          ],
          zh: '被背在背上看見它，是哪一天的事呢？',
          standardJp: 'おんぶされて見たのはいつのことだっただろうか',
          note: '「負う」為書面語「背負」，現代日常口語背小孩常說「おんぶする」。',
          breakdown: {
            vocab: [
              { word: '負う', reading: 'おう', pos: '五段動詞', jlpt: 'N3', meaning: '背負、承擔', note: '歌詞為被動形「負われて（被背在背上）」，現代口語常說「おんぶされる」' },
              { word: '見る', reading: 'みる', pos: '一段動詞', jlpt: 'N5', meaning: '看、看見', note: '歌詞用過去式「見た」' },
              { word: 'いつ', reading: 'いつ', pos: '疑問詞', jlpt: 'N5', meaning: '什麼時候', note: '搭配「いつの日か」表示「哪一天呢」' },
              { word: '日', reading: 'ひ', pos: '名詞', jlpt: 'N5', meaning: '日子、那天', note: '這裡指遙遠記憶中的某一天' }
            ],
            grammar: [
              { pattern: '動詞受身形（〜られる／〜われる）', jlpt: 'N4', meaning: '被……', explanation: '「負う」變為被動形「負われる」，て形「負われて」表示「被背著」。' },
              { pattern: '〜たのは', jlpt: 'N4', meaning: '……的事情是……', explanation: '過去式動詞＋「の」名詞化，再以「は」提示主題，強調「看見的那件事」。' },
              { pattern: '疑問詞＋か', jlpt: 'N5', meaning: '（感嘆／不確定）……呢？', explanation: '「いつの日か」帶有懷念與自問自答的語氣。' }
            ]
          }
        },
        {
          id: 'L03',
          section: '2番',
          day: 2,
          startSec: 35.8,
          endSec: 47.4,
          text: '山の畑の桑の実を',
          ttsText: 'やまのはたけの、くわのみを',
          ruby: [
            { t: '山', r: 'やま' }, { t: 'の' },
            { t: '畑', r: 'はたけ' }, { t: 'の' },
            { t: '桑', r: 'くわ' }, { t: 'の' },
            { t: '実', r: 'み' }, { t: 'を' }
          ],
          zh: '山間田地裡的桑椹果實',
          standardJp: '山の畑にある桑の実を',
          note: '連續使用三個「の」由大到小層層限定範圍（山 → 畑 → 桑 → 実）。',
          breakdown: {
            vocab: [
              { word: '山', reading: 'やま', pos: '名詞', jlpt: 'N5', meaning: '山' },
              { word: '畑', reading: 'はたけ', pos: '名詞', jlpt: 'N4', meaning: '旱田、農田', note: '相對於水田「田んぼ」，指種植蔬果或桑樹的田地' },
              { word: '桑', reading: 'くわ', pos: '名詞', jlpt: 'N3', meaning: '桑樹' },
              { word: '実', reading: 'み', pos: '名詞', jlpt: 'N4', meaning: '果實', note: '「桑の実」即桑椹' }
            ],
            grammar: [
              { pattern: '連續助詞「の」', jlpt: 'N5', meaning: '由大到小層層限定', explanation: '「山の畑の桑の実」依序縮小範圍：山 → 農田 → 桑樹 → 果實。' },
              { pattern: '名詞＋を', jlpt: 'N5', meaning: '提示動作受詞', explanation: '「を」標示動作對象，承接下一句的動詞「摘んだ（摘取）」。' }
            ]
          }
        },
        {
          id: 'L04',
          section: '2番',
          day: 2,
          startSec: 47.5,
          endSec: 57.5,
          text: '小籠に摘んだはまぼろしか',
          ttsText: 'こかごにつんだは、まぼろしか',
          ruby: [
            { t: '小籠', r: 'こかご' }, { t: 'に' },
            { t: '摘', r: 'つ' }, { t: 'んだはまぼろしか' }
          ],
          zh: '摘進小竹籃裡的事，難道只是幻影嗎？',
          standardJp: '小さいかごに摘んだのは夢（まぼろし）だったのだろうか',
          note: '「摘んだは」是書面／歌詞省略「の」的寫法，現代口語為「摘んだのは」。',
          breakdown: {
            vocab: [
              { word: '小籠', reading: 'こかご', pos: '名詞', jlpt: 'N3', meaning: '小竹籃、小提籃', note: '現代日語常寫作「小さいかご」' },
              { word: '摘む', reading: 'つむ', pos: '五段動詞', jlpt: 'N3', meaning: '摘取、採摘', note: '歌詞用過去式「摘んだ」（む結尾撥音便）' },
              { word: 'まぼろし', reading: 'まぼろし', pos: '名詞', jlpt: 'N3', meaning: '幻影、虛幻的夢', note: '漢字寫作「幻」' }
            ],
            grammar: [
              { pattern: '〜たは（省略「の」）', jlpt: 'N3', meaning: '……的事情（書面／歌詞用法）', explanation: '「摘んだは」相當於現代口語「摘んだのは」，歌詞中常省略形式名詞「の」。' },
              { pattern: '名詞＋に（歸著點）', jlpt: 'N5', meaning: '裝進……裡', explanation: '「小籠に摘んだ」表示將桑椹摘下來放進小竹籃裡。' }
            ]
          }
        },
        {
          id: 'L05',
          section: '3番',
          day: 3,
          startSec: 106.0,
          endSec: 117.2,
          text: '十五でねえやは嫁に行き',
          ttsText: 'じゅうごでねえやは、よめにいき',
          ruby: [
            { t: '十五', r: 'じゅうご' }, { t: 'でねえやは' },
            { t: '嫁', r: 'よめ' }, { t: 'に' },
            { t: '行', r: 'い' }, { t: 'き' }
          ],
          zh: '十五歲時，照顧我的姊姊出嫁了',
          standardJp: '十五歳でねえやは結婚して嫁に行き',
          note: '「ねえや」是舊時對家中年輕女傭或保姆姊姊的親切稱呼。',
          breakdown: {
            vocab: [
              { word: '十五', reading: 'じゅうご', pos: '名詞', jlpt: 'N5', meaning: '十五（歲）', note: '歌詞省略「歳」' },
              { word: 'ねえや', reading: 'ねえや', pos: '名詞', jlpt: 'N3', meaning: '（舊時）保姆姊姊、年輕女傭', note: '帶有親切回憶的稱呼' },
              { word: '嫁', reading: 'よめ', pos: '名詞', jlpt: 'N4', meaning: '新娘、媳婦', note: '「嫁に行く」意為「出嫁」' },
              { word: '行く', reading: 'いく', pos: '五段動詞', jlpt: 'N5', meaning: '去', note: '歌詞用ます形連用中止「行き」' }
            ],
            grammar: [
              { pattern: '年齡＋で', jlpt: 'N5', meaning: '在……歲時', explanation: '「十五で」表示事件發生的年齡點，相當於「十五歳で」。' },
              { pattern: '動詞ます形連用中止', jlpt: 'N3', meaning: '……然後……', explanation: '「行き」是書面與歌詞常用的中止形，功能類似て形「行って」，語氣更簡潔優雅。' }
            ]
          }
        },
        {
          id: 'L06',
          section: '3番',
          day: 3,
          startSec: 117.6,
          endSec: 126.7,
          text: 'お里のたよりも絶えはてた',
          ttsText: 'おさとのたよりも、たえはてた',
          ruby: [
            { t: 'お' }, { t: '里', r: 'さと' }, { t: 'のたよりも' },
            { t: '絶', r: 'た' }, { t: 'えはてた' }
          ],
          zh: '連故鄉來的音訊也完全斷絕了',
          standardJp: '実家からの連絡もすっかり途絶えてしまった',
          note: '「〜はてる」接在動詞ます形後，表示「徹底地、完全地〜」。',
          breakdown: {
            vocab: [
              { word: 'お里', reading: 'おさと', pos: '名詞', jlpt: 'N4', meaning: '故鄉、娘家', note: '「里」加美化語「お」，指ねえや的故鄉或娘家' },
              { word: 'たより', reading: 'たより', pos: '名詞', jlpt: 'N4', meaning: '音訊、書信', note: '漢字寫作「便り」' },
              { word: '絶える', reading: 'たえる', pos: '一段動詞', jlpt: 'N3', meaning: '斷絕、中斷', note: '歌詞接複合動詞「絶えはてた」' },
              { word: 'はてる', reading: 'はてる', pos: '接尾動詞', jlpt: 'N3', meaning: '完全……、徹底……', note: '漢字寫作「果てる」，歌詞用過去式「はてた」' }
            ],
            grammar: [
              { pattern: '動詞ます形＋はてる', jlpt: 'N3', meaning: '徹底地、完全地……', explanation: '「絶えはてた」強調音訊徹底斷絕、再無任何消息，帶有深沉的失落感。' },
              { pattern: '助詞「も」', jlpt: 'N5', meaning: '連……也……', explanation: '「たよりも」強調不只人離開了，連書信往來也斷了。' }
            ]
          }
        },
        {
          id: 'L07',
          section: '4番',
          day: 3,
          startSec: 126.7,
          endSec: 139.1,
          text: '夕焼け小焼けの赤とんぼ',
          ttsText: 'ゆうやけこやけの、あかとんぼ',
          ruby: [
            { t: '夕焼', r: 'ゆうや' }, { t: 'け' },
            { t: '小焼', r: 'こや' }, { t: 'けの' },
            { t: '赤', r: 'あか' }, { t: 'とんぼ' }
          ],
          zh: '晚霞滿天中的紅蜻蜓',
          standardJp: '夕焼けの空の赤とんぼ',
          note: '回到開頭的黃昏場景，首尾呼應。',
          breakdown: {
            vocab: [
              { word: '夕焼け', reading: 'ゆうやけ', pos: '名詞', jlpt: 'N4', meaning: '晚霞、夕陽餘暉' },
              { word: '小焼け', reading: 'こやけ', pos: '名詞', jlpt: 'N3', meaning: '晚霞餘暉（韻律詞）' },
              { word: '赤とんぼ', reading: 'あかとんぼ', pos: '名詞', jlpt: 'N4', meaning: '紅蜻蜓' }
            ],
            grammar: [
              { pattern: '名詞＋の＋名詞（首尾呼應）', jlpt: 'N5', meaning: '……的……', explanation: '重複第 1 句，將回憶拉回眼前的黃昏景色。' }
            ]
          }
        },
        {
          id: 'L08',
          section: '4番',
          day: 3,
          startSec: 139.0,
          endSec: 150.4,
          text: 'とまっているよ竿の先',
          ttsText: 'とまっているよ、さおのさき',
          ruby: [
            { t: 'とまっているよ' },
            { t: '竿', r: 'さお' }, { t: 'の' },
            { t: '先', r: 'さき' }
          ],
          zh: '正停歇在那裡喔，竹竿的尖端上',
          standardJp: '竿の先にとまっているよ',
          note: '歌詞使用倒裝句，把「とまっているよ」提前，營造發現蜻蜓的生動感。',
          breakdown: {
            vocab: [
              { word: 'とまる', reading: 'とまる', pos: '五段動詞', jlpt: 'N5', meaning: '停歇、停下來', note: '漢字寫作「止まる／留まる」，歌詞用「とまっている」' },
              { word: '竿', reading: 'さお', pos: '名詞', jlpt: 'N3', meaning: '竹竿、長竿' },
              { word: '先', reading: 'さき', pos: '名詞', jlpt: 'N5', meaning: '尖端、頂端', note: '「竿の先」指竹竿的尖端' }
            ],
            grammar: [
              { pattern: '〜ている（結果狀態）', jlpt: 'N5', meaning: '正停在……', explanation: '瞬間動詞「とまる」接「ている」表示動作完成後的持續狀態。' },
              { pattern: '終助詞「よ」＋倒裝句', jlpt: 'N5', meaning: '……喔！（提醒、生動發現）', explanation: '把「とまっているよ」提前到「竿の先」之前，營造突然看見紅蜻蜓的生動感。' }
            ]
          }
        }
      ],
      days: [
        {
          day: 1,
          title: 'Day 1：第一段與黃昏記憶（6 生字・3 文法）',
          type: 'learn',
          targetLineIds: ['L01', 'L02'],
          vocab: [
            {
              id: 'v-aka-01',
              word: '夕焼け',
              reading: 'ゆうやけ',
              pos: '名詞',
              meaning: '晚霞、夕陽餘暉',
              jlpt: 'N4',
              lineId: 'L01',
              examples: [
                {
                  jp: '今日の夕焼けはとてもきれいだね。',
                  ruby: [{ t: '今日', r: 'きょう' }, { t: 'の' }, { t: '夕焼', r: 'ゆうや' }, { t: 'けはとてもきれいだね。' }],
                  zh: '今天的晚霞真漂亮呢。'
                }
              ]
            },
            {
              id: 'v-aka-02',
              word: '赤とんぼ',
              reading: 'あかとんぼ',
              pos: '名詞',
              meaning: '紅蜻蜓（秋季代表昆蟲）',
              jlpt: 'N4',
              lineId: 'L01',
              examples: [
                {
                  jp: '秋になると、公園で赤とんぼをよく見かける。',
                  ruby: [{ t: '秋', r: 'あき' }, { t: 'になると、' }, { t: '公園', r: 'こうえん' }, { t: 'で' }, { t: '赤', r: 'あか' }, { t: 'とんぼをよく' }, { t: '見', r: 'み' }, { t: 'かける。' }],
                  zh: '一到秋天，在公園裡常常看得到紅蜻蜓。'
                }
              ]
            },
            {
              id: 'v-aka-03',
              word: '負う',
              reading: 'おう',
              pos: '五段動詞',
              meaning: '背負、承擔（責任／傷勢）',
              jlpt: 'N3',
              lineId: 'L02',
              lyricNote: '歌詞為被動形「負われて（被背在背上）」。',
              examples: [
                {
                  jp: '自分の行動に責任を負う。',
                  ruby: [{ t: '自分', r: 'じぶん' }, { t: 'の' }, { t: '行動', r: 'こうどう' }, { t: 'に' }, { t: '責任', r: 'せきにん' }, { t: 'を' }, { t: '負', r: 'お' }, { t: 'う。' }],
                  zh: '對自己的行動負起責任。'
                }
              ]
            },
            {
              id: 'v-aka-04',
              word: '見る',
              reading: 'みる',
              pos: '一段動詞',
              meaning: '看、看見',
              jlpt: 'N5',
              lineId: 'L02',
              examples: [
                {
                  jp: '週末に友達と新しい映画を見た。',
                  ruby: [{ t: '週末', r: 'しゅうまつ' }, { t: 'に' }, { t: '友達', r: 'ともだち' }, { t: 'と' }, { t: '新', r: 'あたら' }, { t: 'しい' }, { t: '映画', r: 'えいが' }, { t: 'を' }, { t: '見', r: 'み' }, { t: 'た。' }],
                  zh: '週末和朋友看了新電影。'
                }
              ]
            },
            {
              id: 'v-aka-05',
              word: 'いつ',
              reading: 'いつ',
              pos: '疑問詞',
              meaning: '什麼時候',
              jlpt: 'N5',
              lineId: 'L02',
              lyricNote: '搭配「いつの日か」意為「哪一天呢／總有一天」。',
              examples: [
                {
                  jp: '次の旅行はいつ行きますか。',
                  ruby: [{ t: '次', r: 'つぎ' }, { t: 'の' }, { t: '旅行', r: 'りょこう' }, { t: 'はいつ' }, { t: '行', r: 'い' }, { t: 'きますか。' }],
                  zh: '下次旅行什麼時候去呢？'
                }
              ]
            },
            {
              id: 'v-aka-06',
              word: '日',
              reading: 'ひ',
              pos: '名詞',
              meaning: '日子、太陽',
              jlpt: 'N5',
              lineId: 'L02',
              examples: [
                {
                  jp: '晴れた日は散歩するのが気持ちいい。',
                  ruby: [{ t: '晴', r: 'は' }, { t: 'れた' }, { t: '日', r: 'ひ' }, { t: 'は' }, { t: '散歩', r: 'さんぽ' }, { t: 'するのが' }, { t: '気持', r: 'きも' }, { t: 'ちいい。' }],
                  zh: '晴朗的日子去散步很舒服。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-aka-01',
              pattern: '動詞受身形（〜られる／〜われる）',
              meaning: '被動語態「被……」',
              jlpt: 'N4',
              lineId: 'L02',
              explanation: '五段動詞將語尾改為あ段＋れる（う結尾改為わ＋れる，如「負う → 負われる」），表示主語承受他人動作。',
              examples: [
                {
                  jp: '先生に日本語の発音をほめられた。',
                  ruby: [{ t: '先生', r: 'せんせい' }, { t: 'に' }, { t: '日本語', r: 'にほんご' }, { t: 'の' }, { t: '発音', r: 'はつおん' }, { t: 'をほめられた。' }],
                  zh: '被老師稱讚了日文發音。'
                }
              ]
            },
            {
              id: 'g-aka-02',
              pattern: '〜たのは（名詞化強調）',
              meaning: '「〜的事情是……」',
              jlpt: 'N4',
              lineId: 'L02',
              explanation: '動詞過去式（た形）加上形式名詞「の」變成名詞子句，再用「は」提示主題，用來強調動作發生的時間、地點或對象。',
              examples: [
                {
                  jp: '日本へ行ったのは去年の秋です。',
                  ruby: [{ t: '日本', r: 'にほん' }, { t: 'へ' }, { t: '行', r: 'い' }, { t: 'ったのは' }, { t: '去年', r: 'きょねん' }, { t: 'の' }, { t: '秋', r: 'あき' }, { t: 'です。' }],
                  zh: '去日本是在去年秋天。'
                }
              ]
            },
            {
              id: 'g-aka-03',
              pattern: 'いつの日か（慣用疑問／期盼）',
              meaning: '「是哪一天呢／總有一天」',
              jlpt: 'N3',
              lineId: 'L02',
              explanation: '「いつ＋の＋日＋か」在過去語境中表示回想「那是哪一天的事呢」，在未來語境中則表示「總有一天（いつか）」。',
              examples: [
                {
                  jp: 'いつの日か、またこの町に戻ってきたい。',
                  ruby: [{ t: 'いつの' }, { t: '日', r: 'ひ' }, { t: 'か、またこの' }, { t: '町', r: 'まち' }, { t: 'に' }, { t: '戻', r: 'もど' }, { t: 'ってきたい。' }],
                  zh: '總有一天，我想再回到這座城鎮。'
                }
              ]
            }
          ],
          tasks: [
            '聽完 1番 歌詞 2 次，點單句試試單句播放自動暫停',
            '完成本日 6 個生字與例句朗讀',
            '理解被動形與「〜たのは」句型並念出例句'
          ]
        },
        {
          day: 2,
          title: 'Day 2：第二段與山野童年（6 生字・3 文法）',
          type: 'learn',
          targetLineIds: ['L03', 'L04'],
          vocab: [
            {
              id: 'v-aka-07',
              word: '山',
              reading: 'やま',
              pos: '名詞',
              meaning: '山、山丘',
              jlpt: 'N5',
              lineId: 'L03',
              examples: [
                {
                  jp: '休みの日に家族で山に登った。',
                  ruby: [{ t: '休', r: 'やす' }, { t: 'みの' }, { t: '日', r: 'ひ' }, { t: 'に' }, { t: '家族', r: 'かぞく' }, { t: 'で' }, { t: '山', r: 'やま' }, { t: 'に' }, { t: '登', r: 'のぼ' }, { t: 'った。' }],
                  zh: '放假時和家人去爬山了。'
                }
              ]
            },
            {
              id: 'v-aka-08',
              word: '畑',
              reading: 'はたけ',
              pos: '名詞',
              meaning: '旱田、農田、菜園',
              jlpt: 'N4',
              lineId: 'L03',
              examples: [
                {
                  jp: '祖父は裏の畑で野菜を育てている。',
                  ruby: [{ t: '祖父', r: 'そふ' }, { t: 'は' }, { t: '裏', r: 'うら' }, { t: 'の' }, { t: '畑', r: 'はたけ' }, { t: 'で' }, { t: '野菜', r: 'やさい' }, { t: 'を' }, { t: '育', r: 'そだ' }, { t: 'てている。' }],
                  zh: '祖父在後面的菜園種蔬菜。'
                }
              ]
            },
            {
              id: 'v-aka-09',
              word: '実',
              reading: 'み',
              pos: '名詞',
              meaning: '果實、種子',
              jlpt: 'N3',
              lineId: 'L03',
              examples: [
                {
                  jp: '庭の木に赤い実がたくさんなっている。',
                  ruby: [{ t: '庭', r: 'にわ' }, { t: 'の' }, { t: '木', r: 'き' }, { t: 'に' }, { t: '赤', r: 'あか' }, { t: 'い' }, { t: '実', r: 'み' }, { t: 'がたくさんなっている。' }],
                  zh: '院子的樹上結了好多紅色的果實。'
                }
              ]
            },
            {
              id: 'v-aka-10',
              word: '小籠',
              reading: 'こかご',
              pos: '名詞',
              meaning: '小竹籃、小提籃',
              jlpt: 'N3',
              lineId: 'L04',
              examples: [
                {
                  jp: '小籠に果物を入れてピクニックへ行った。',
                  ruby: [{ t: '小籠', r: 'こかご' }, { t: 'に' }, { t: '果物', r: 'くだもの' }, { t: 'を' }, { t: '入', r: 'い' }, { t: 'れてピクニックへ' }, { t: '行', r: 'い' }, { t: 'った。' }],
                  zh: '把水果裝進小籃子裡去野餐了。'
                }
              ]
            },
            {
              id: 'v-aka-11',
              word: '摘む',
              reading: 'つむ',
              pos: '五段動詞',
              meaning: '採摘（花、果實、茶葉）',
              jlpt: 'N3',
              lineId: 'L04',
              examples: [
                {
                  jp: '春に公園で小さな花を摘んだ。',
                  ruby: [{ t: '春', r: 'はる' }, { t: 'に' }, { t: '公園', r: 'こうえん' }, { t: 'で' }, { t: '小', r: 'ちい' }, { t: 'さな' }, { t: '花', r: 'はな' }, { t: 'を' }, { t: '摘', r: 'つ' }, { t: 'んだ。' }],
                  zh: '春天時在公園裡摘了小花。'
                }
              ]
            },
            {
              id: 'v-aka-12',
              word: '幻',
              reading: 'まぼろし',
              pos: '名詞',
              meaning: '幻影、虛幻的夢境',
              jlpt: 'N3',
              lineId: 'L04',
              lyricNote: '歌詞以平假名「まぼろし」書寫，增添柔和懷舊感。',
              examples: [
                {
                  jp: 'あの日の出来事はまるで幻のようだ。',
                  ruby: [{ t: 'あの日', r: 'あのひ' }, { t: 'の' }, { t: '出来事', r: 'できごと' }, { t: 'はまるで' }, { t: '幻', r: 'まぼろし' }, { t: 'のようだ。' }],
                  zh: '那天發生的事情簡直像一場幻夢。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-aka-04',
              pattern: '名詞＋の＋名詞（連續所屬限定）',
              meaning: '「……的……的……」',
              jlpt: 'N5',
              lineId: 'L03',
              explanation: '日文習慣由大範圍往小範圍層層縮小（山の畑の桑の実），越後面的名詞才是核心主詞。',
              examples: [
                {
                  jp: '東京の駅の近くのカフェで会いましょう。',
                  ruby: [{ t: '東京', r: 'とうきょう' }, { t: 'の' }, { t: '駅', r: 'えき' }, { t: 'の' }, { t: '近', r: 'ちか' }, { t: 'くのカフェで' }, { t: '会', r: 'あ' }, { t: 'いましょう。' }],
                  zh: '我們在東京車站附近的咖啡廳見面吧。'
                }
              ]
            },
            {
              id: 'g-aka-05',
              pattern: '〜に（動作歸著點）',
              meaning: '「放入／採進……之中」',
              jlpt: 'N5',
              lineId: 'L04',
              explanation: '搭配「入れる、摘む、書く」等動詞時，助詞「に」標示物體移動後的歸著容器或位置（小籠に摘む）。',
              examples: [
                {
                  jp: 'ノートに新しい単語を書いた。',
                  ruby: [{ t: 'ノートに' }, { t: '新', r: 'あたら' }, { t: 'しい' }, { t: '単語', r: 'たんご' }, { t: 'を' }, { t: '書', r: 'か' }, { t: 'いた。' }],
                  zh: '在筆記本上寫下新單字。'
                }
              ]
            },
            {
              id: 'g-aka-06',
              pattern: '名詞＋か（自問感嘆）',
              meaning: '「是……嗎？（自言自語／懷念）」',
              jlpt: 'N4',
              lineId: 'L04',
              explanation: '普通形或名詞直接加「か」，在歌詞與獨白中常用來表達自問、疑惑或感嘆。',
              examples: [
                {
                  jp: 'もう十年前か、時間が経つのは早いな。',
                  ruby: [{ t: 'もう' }, { t: '十年', r: 'じゅうねん' }, { t: '前', r: 'まえ' }, { t: 'か、' }, { t: '時間', r: 'じかん' }, { t: 'が' }, { t: '経', r: 'た' }, { t: 'つのは' }, { t: '早', r: 'はや' }, { t: 'いな。' }],
                  zh: '已經是十年前了嗎，時間過得真快啊。'
                }
              ]
            }
          ],
          tasks: [
            '複習 Day 1 並精讀 2番 歌詞',
            '熟記「摘む → 摘んだ」的撥音便變化',
            '完成本日 6 生字與 3 文法卡片'
          ]
        },
        {
          day: 3,
          title: 'Day 3：第三、四段與倒裝語感（6 生字・4 文法）',
          type: 'learn',
          targetLineIds: ['L05', 'L06', 'L07', 'L08'],
          vocab: [
            {
              id: 'v-aka-13',
              word: '嫁に行く',
              reading: 'よめにいく',
              pos: '慣用語',
              meaning: '出嫁',
              jlpt: 'N3',
              lineId: 'L05',
              examples: [
                {
                  jp: '姉は来月、遠くの町へ嫁に行く。',
                  ruby: [{ t: '姉', r: 'あね' }, { t: 'は' }, { t: '来月', r: 'らいげつ' }, { t: '、' }, { t: '遠', r: 'とお' }, { t: 'くの' }, { t: '町', r: 'まち' }, { t: 'へ' }, { t: '嫁', r: 'よめ' }, { t: 'に' }, { t: '行', r: 'い' }, { t: 'く。' }],
                  zh: '姊姊下個月要嫁去遙遠的城鎮。'
                }
              ]
            },
            {
              id: 'v-aka-14',
              word: '里',
              reading: 'さと',
              pos: '名詞',
              meaning: '故鄉、娘家、鄉里',
              jlpt: 'N3',
              lineId: 'L06',
              lyricNote: '加美化語「お」成為「お里（故鄉／娘家）」。',
              examples: [
                {
                  jp: 'お正月は家族で里に帰る予定です。',
                  ruby: [{ t: 'お' }, { t: '正月', r: 'しょうがつ' }, { t: 'は' }, { t: '家族', r: 'かぞく' }, { t: 'で' }, { t: '里', r: 'さと' }, { t: 'に' }, { t: '帰', r: 'かえ' }, { t: 'る' }, { t: '予定', r: 'よてい' }, { t: 'です。' }],
                  zh: '過年預計和家人回故鄉。'
                }
              ]
            },
            {
              id: 'v-aka-15',
              word: '便り',
              reading: 'たより',
              pos: '名詞',
              meaning: '音訊、書信、消息',
              jlpt: 'N3',
              lineId: 'L06',
              lyricNote: '歌詞以平假名「たより」呈現。',
              examples: [
                {
                  jp: '久しぶりに友人から便りが届いた。',
                  ruby: [{ t: '久', r: 'ひさ' }, { t: 'しぶりに' }, { t: '友人', r: 'ゆうじん' }, { t: 'から' }, { t: '便', r: 'たよ' }, { t: 'りが' }, { t: '届', r: 'とど' }, { t: 'いた。' }],
                  zh: '久違地收到了朋友寄來的消息。'
                }
              ]
            },
            {
              id: 'v-aka-16',
              word: '絶える',
              reading: 'たえる',
              pos: '一段動詞',
              meaning: '斷絕、中斷',
              jlpt: 'N2',
              lineId: 'L06',
              examples: [
                {
                  jp: 'その店は毎日お客さんが絶えない。',
                  ruby: [{ t: 'その' }, { t: '店', r: 'みせ' }, { t: 'は' }, { t: '毎日', r: 'まいにち' }, { t: 'お' }, { t: '客', r: 'きゃく' }, { t: 'さんが' }, { t: '絶', r: 'た' }, { t: 'えない。' }],
                  zh: '那家店每天客人絡繹不絕。'
                }
              ]
            },
            {
              id: 'v-aka-17',
              word: '止まる',
              reading: 'とまる',
              pos: '五段動詞（自動詞）',
              meaning: '停歇（鳥／蟲）、停止',
              jlpt: 'N5',
              lineId: 'L08',
              examples: [
                {
                  jp: '白い蝶が花の上にとまった。',
                  ruby: [{ t: '白', r: 'しろ' }, { t: 'い' }, { t: '蝶', r: 'ちょう' }, { t: 'が' }, { t: '花', r: 'はな' }, { t: 'の' }, { t: '上', r: 'うえ' }, { t: 'にとまった。' }],
                  zh: '白色的蝴蝶停在花朵上了。'
                }
              ]
            },
            {
              id: 'v-aka-18',
              word: '先',
              reading: 'さき',
              pos: '名詞',
              meaning: '尖端、前方、未來',
              jlpt: 'N5',
              lineId: 'L08',
              examples: [
                {
                  jp: '鉛筆の先が折れてしまった。',
                  ruby: [{ t: '鉛筆', r: 'えんぴつ' }, { t: 'の' }, { t: '先', r: 'さき' }, { t: 'が' }, { t: '折', r: 'お' }, { t: 'れてしまった。' }],
                  zh: '鉛筆的筆尖斷掉了。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-aka-07',
              pattern: '年齡＋で（時間界線／年紀）',
              meaning: '「在……歲時」',
              jlpt: 'N4',
              lineId: 'L05',
              explanation: '助詞「で」接在年齡或期限後，表示「在那個年紀／時間點發生某事」（十五で嫁に行き）。',
              examples: [
                {
                  jp: '彼は二十歳で一人暮らしを始めた。',
                  ruby: [{ t: '彼', r: 'かれ' }, { t: 'は' }, { t: '二十歳', r: 'はたち' }, { t: 'で' }, { t: '一人暮', r: 'ひとりぐ' }, { t: 'らしを' }, { t: '始', r: 'はじ' }, { t: 'めた。' }],
                  zh: '他在二十歲時開始獨居生活。'
                }
              ]
            },
            {
              id: 'g-aka-08',
              pattern: '動詞ます形中頓（〜行き、〜）',
              meaning: '「……之後，接著……（書面語連接）」',
              jlpt: 'N3',
              lineId: 'L05',
              explanation: '與口語的て形（行って）相同，歌詞與文章常使用動詞ます形去掉ます直接斷句連接下文，節奏更緊湊優雅。',
              examples: [
                {
                  jp: '朝早く起き、公園を散歩した。',
                  ruby: [{ t: '朝早', r: 'あさはや' }, { t: 'く' }, { t: '起', r: 'お' }, { t: 'き、' }, { t: '公園', r: 'こうえん' }, { t: 'を' }, { t: '散歩', r: 'さんぽ' }, { t: 'した。' }],
                  zh: '一大早起床，去公園散了步。'
                }
              ]
            },
            {
              id: 'g-aka-09',
              pattern: '動詞ます形＋はてる',
              meaning: '「完全地〜、徹底地〜」',
              jlpt: 'N2',
              lineId: 'L06',
              explanation: '表示動作或狀態到達極限，多用於消極或徹底結束的語境，如「疲れはてる（筋疲力盡）」、「絶えはてる（徹底斷絕）」。',
              examples: [
                {
                  jp: '一日中歩いて、すっかり疲れはてた。',
                  ruby: [{ t: '一日中', r: 'いちにちじゅう' }, { t: '歩', r: 'ある' }, { t: 'いて、すっかり' }, { t: '疲', r: 'つか' }, { t: 'れはてた。' }],
                  zh: '走了一整天，徹底筋疲力盡了。'
                }
              ]
            },
            {
              id: 'g-aka-10',
              pattern: '〜ているよ（結果狀態持續＋告知）',
              meaning: '「正停在那裡喔」',
              jlpt: 'N5',
              lineId: 'L08',
              explanation: '瞬間動詞「とまる」加「ている」表示停下後的狀態持續；句尾加終助詞「よ」帶有向聽者提醒、分享發現的語氣。',
              examples: [
                {
                  jp: '窓の外に鳥がとまっているよ。',
                  ruby: [{ t: '窓', r: 'まど' }, { t: 'の' }, { t: '外', r: 'そと' }, { t: 'に' }, { t: '鳥', r: 'とり' }, { t: 'がとまっているよ。' }],
                  zh: '窗外停著一隻鳥喔！'
                }
              ]
            }
          ],
          tasks: [
            '精讀 3番 與 4番 歌詞，體會「とまっているよ竿の先」的倒裝語感',
            '完成本日 6 個生字與 4 條文法卡片'
          ]
        },
        {
          day: 4,
          title: 'Day 4：慢速跟讀與聽力拆解',
          type: 'practice',
          targetLineIds: ['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08'],
          vocab: [],
          grammar: [],
          tasks: [
            '開啟「單句自動停：ON」，將播放速度調至 0.75x 逐句跟唱',
            '關閉中文翻譯，確認每一句都能立刻反應意思',
            '切回 1.0x 原速，完整跟唱全曲'
          ]
        },
        {
          day: 5,
          title: 'Day 5：全曲總複習與每週單字挑戰',
          type: 'weekly_challenge',
          targetLineIds: ['L01', 'L02', 'L03', 'L04', 'L05', 'L06', 'L07', 'L08'],
          vocab: [],
          grammar: [],
          tasks: [
            '關閉振假名，挑戰只看漢字流暢朗讀或跟唱',
            '完成本曲「單字配對挑戰」與「例句填空挑戰」'
          ]
        }
      ]
    },

    /* ======================================================================
       2. シャボン玉（野口雨情 作詞・中山晋平 作曲｜公有領域｜N5｜5 天）
       ====================================================================== */
    {
      schemaVersion: '1.2',
      id: 'pd-shabondama',
      sourceType: 'builtin_pd',
      title: 'シャボン玉',
      titleReading: 'しゃぼんだま',
      titleZh: '肥皂泡',
      artist: '日本童謠',
      lyricist: '野口雨情',
      composer: '中山晋平',
      difficulty: 'N5',
      totalDays: 5,
      youtubeVideoId: 'Dtq9JwpxYTg',
      recommendedVideos: [
        { id: 'Dtq9JwpxYTg', label: '結花乃（動畫・歌詞附）' },
        { id: 'qE2_WRskjB4', label: '歌唱＋鋼琴伴奏（歌詞附）' },
        { id: 'Laz2F709Jc0', label: 'ひまわり（清晰發音・歌詞附）' }
      ],
      youtubeSearchQuery: 'シャボン玉 童謡 歌詞',
      tags: ['童謠', '公有領域', '動詞變化', 'N5'],
      lyrics: [
        {
          id: 'S01',
          section: '1番 前半',
          day: 1,
          startSec: 16.8,
          endSec: 21.5,
          text: 'シャボン玉飛んだ',
          ttsText: 'しゃぼんだま、とんだ',
          ruby: [{ t: 'シャボン' }, { t: '玉', r: 'だま' }, { t: '飛', r: 'と' }, { t: 'んだ' }],
          zh: '肥皂泡飛起來了',
          standardJp: 'シャボン玉が飛んだ',
          note: '歌詞中省略了主格助詞「が」，簡潔有力。',
          breakdown: {
            vocab: [
              { word: 'シャボン玉', reading: 'シャボンだま', pos: '名詞', jlpt: 'N4', meaning: '肥皂泡', note: '「シャボン」源自葡萄牙語 sabão（肥皂）' },
              { word: '飛ぶ', reading: 'とぶ', pos: '五段動詞', jlpt: 'N5', meaning: '飛、飄飛', note: '歌詞用過去式「飛んだ」' }
            ],
            grammar: [
              { pattern: '五段動詞「ぶ」的た形音便', jlpt: 'N5', meaning: '……了（過去式）', explanation: '語尾為「ぶ・む・ぬ」的五段動詞變た形時撥音便為「んだ」（飛ぶ → 飛んだ）。' },
              { pattern: '省略助詞「が」', jlpt: 'N5', meaning: '簡潔節奏表現', explanation: '童謠與歌詞常省略主語助詞「が」，原句為「シャボン玉が飛んだ」。' }
            ]
          }
        },
        {
          id: 'S02',
          section: '1番 前半',
          day: 1,
          startSec: 22.0,
          endSec: 26.5,
          text: '屋根まで飛んだ',
          ttsText: 'やねまで、とんだ',
          ruby: [{ t: '屋根', r: 'やね' }, { t: 'まで' }, { t: '飛', r: 'と' }, { t: 'んだ' }],
          zh: '飛到了屋頂那麼高',
          standardJp: '屋根の高さまで飛んだ',
          note: '「まで」標示移動到達的終點或極限。',
          breakdown: {
            vocab: [
              { word: '屋根', reading: 'やね', pos: '名詞', jlpt: 'N4', meaning: '屋頂' },
              { word: '飛ぶ', reading: 'とぶ', pos: '五段動詞', jlpt: 'N5', meaning: '飛', note: '歌詞用過去式「飛んだ」' }
            ],
            grammar: [
              { pattern: '名詞＋まで', jlpt: 'N5', meaning: '到達……、直到……', explanation: '「屋根まで」表示動作到達的空間終點，意為「飛到屋頂那麼高」。' }
            ]
          }
        },
        {
          id: 'S03',
          section: '1番 後半',
          day: 2,
          startSec: 26.4,
          endSec: 31.7,
          text: '屋根まで飛んで',
          ttsText: 'やねまで、とんで',
          ruby: [{ t: '屋根', r: 'やね' }, { t: 'まで' }, { t: '飛', r: 'と' }, { t: 'んで' }],
          zh: '飛到屋頂之後',
          standardJp: '屋根まで飛んでいって',
          note: '五段動詞「飛ぶ」的て形為撥音便「飛んで」。',
          breakdown: {
            vocab: [
              { word: '屋根', reading: 'やね', pos: '名詞', jlpt: 'N4', meaning: '屋頂' },
              { word: '飛ぶ', reading: 'とぶ', pos: '五段動詞', jlpt: 'N5', meaning: '飛', note: '歌詞用て形「飛んで」承接下一句' }
            ],
            grammar: [
              { pattern: '動詞て形（動作接續）', jlpt: 'N5', meaning: '……之後（接著……）', explanation: '「飛んで」連接下一句「こわれて消えた」，表示飛到屋頂後隨即破掉。' }
            ]
          }
        },
        {
          id: 'S04',
          section: '1番 後半',
          day: 2,
          startSec: 31.6,
          endSec: 37.8,
          text: 'こわれて消えた',
          ttsText: 'こわれて、きえた',
          ruby: [{ t: 'こわれて' }, { t: '消', r: 'き' }, { t: 'えた' }],
          zh: '破掉消失了',
          standardJp: '割れて消えてしまった',
          note: '「こわれる」為自動詞「壞掉、破掉」，接「消える」表示連續發生的變化。',
          breakdown: {
            vocab: [
              { word: 'こわれる', reading: 'こわれる', pos: '一段動詞', jlpt: 'N4', meaning: '破掉、壞掉', note: '漢字寫作「壊れる」（自動詞），歌詞用て形「こわれて」' },
              { word: '消える', reading: 'きえる', pos: '一段動詞', jlpt: 'N5', meaning: '消失、不見', note: '自動詞，歌詞用過去式「消えた」' }
            ],
            grammar: [
              { pattern: '自動詞て形＋自動詞', jlpt: 'N5', meaning: '自然發生的連續變化', explanation: '「こわれて消えた」連用兩個自動詞，描寫肥皂泡自然破裂並消失的瞬間。' }
            ]
          }
        },
        {
          id: 'S05',
          section: '2番',
          day: 3,
          startSec: 38.1,
          endSec: 42.8,
          text: 'シャボン玉消えた',
          ttsText: 'しゃぼんだま、きえた',
          ruby: [{ t: 'シャボン' }, { t: '玉', r: 'だま' }, { t: '消', r: 'き' }, { t: 'えた' }],
          zh: '肥皂泡消失了',
          standardJp: 'シャボン玉が消えた',
          note: '',
          breakdown: {
            vocab: [
              { word: 'シャボン玉', reading: 'シャボンだま', pos: '名詞', jlpt: 'N4', meaning: '肥皂泡' },
              { word: '消える', reading: 'きえる', pos: '一段動詞', jlpt: 'N5', meaning: '消失', note: '一段動詞直接去「る」加「た」變成「消えた」' }
            ],
            grammar: [
              { pattern: '一段動詞た形＋省略助詞「が」', jlpt: 'N5', meaning: '……消失了', explanation: '完整說法為「シャボン玉が消えた」，省略「が」讓旋律更輕快。' }
            ]
          }
        },
        {
          id: 'S06',
          section: '2番',
          day: 3,
          startSec: 42.7,
          endSec: 48.2,
          text: '飛ばずに消えた',
          ttsText: 'とばずに、きえた',
          ruby: [{ t: '飛', r: 'と' }, { t: 'ばずに' }, { t: '消', r: 'き' }, { t: 'えた' }],
          zh: '還沒飛起來就消失了',
          standardJp: '飛ばないで消えてしまった',
          note: '「〜ずに」是「〜ないで」較簡練的說法，表示「沒有做前項就做後項」。',
          breakdown: {
            vocab: [
              { word: '飛ぶ', reading: 'とぶ', pos: '五段動詞', jlpt: 'N5', meaning: '飛', note: '歌詞接否定「ずに」成為「飛ばずに」' },
              { word: '消える', reading: 'きえる', pos: '一段動詞', jlpt: 'N5', meaning: '消失', note: '過去式「消えた」' }
            ],
            grammar: [
              { pattern: '動詞ない形去ない＋ずに', jlpt: 'N3', meaning: '沒有做……就……', explanation: '相當於「〜ないで」的書面／優雅說法。「飛ばずに消えた」意為「還沒飛起來就消失了」。' }
            ]
          }
        },
        {
          id: 'S07',
          section: '2番',
          day: 3,
          startSec: 48.1,
          endSec: 53.4,
          text: '生まれてすぐに',
          ttsText: 'うまれて、すぐに',
          ruby: [{ t: '生', r: 'う' }, { t: 'まれてすぐに' }],
          zh: '才剛誕生沒多久',
          standardJp: '生まれてすぐのときに',
          note: '',
          breakdown: {
            vocab: [
              { word: '生まれる', reading: 'うまれる', pos: '一段動詞', jlpt: 'N5', meaning: '誕生、出生', note: '歌詞用て形「生まれて」' },
              { word: 'すぐ', reading: 'すぐ', pos: '副詞', jlpt: 'N5', meaning: '馬上、立刻', note: '歌詞加「に」成為「すぐに」' }
            ],
            grammar: [
              { pattern: '動詞て形＋すぐに', jlpt: 'N5', meaning: '一……就馬上……', explanation: '「生まれてすぐに」表示剛吹出來沒多久，緊接著發生下一句的破裂。' }
            ]
          }
        },
        {
          id: 'S08',
          section: '2番',
          day: 3,
          startSec: 53.3,
          endSec: 58.8,
          text: 'こわれて消えた',
          ttsText: 'こわれて、きえた',
          ruby: [{ t: 'こわれて' }, { t: '消', r: 'き' }, { t: 'えた' }],
          zh: '就破掉消失了',
          standardJp: '割れて消えてしまった',
          note: '',
          breakdown: {
            vocab: [
              { word: 'こわれる', reading: 'こわれる', pos: '一段動詞', jlpt: 'N4', meaning: '破掉、壞掉', note: 'て形「こわれて」' },
              { word: '消える', reading: 'きえる', pos: '一段動詞', jlpt: 'N5', meaning: '消失', note: '過去式「消えた」' }
            ],
            grammar: [
              { pattern: '動詞て形接續（反覆強調）', jlpt: 'N5', meaning: '破掉而消失了', explanation: '重複第 4 句，強化泡泡短暫易碎的印象。' }
            ]
          }
        },
        {
          id: 'S09',
          section: '2番 結尾',
          day: 3,
          startSec: 58.7,
          endSec: 64.3,
          text: '風、風、吹くな',
          ttsText: 'かぜ、かぜ、ふくな',
          ruby: [{ t: '風', r: 'かぜ' }, { t: '、' }, { t: '風', r: 'かぜ' }, { t: '、' }, { t: '吹', r: 'ふ' }, { t: 'くな' }],
          zh: '風啊、風啊，別吹呀',
          standardJp: '風よ、吹かないでほしい',
          note: '動詞辭書形＋「な」為禁止形，在歌詞中是對大自然祈求的語氣。',
          breakdown: {
            vocab: [
              { word: '風', reading: 'かぜ', pos: '名詞', jlpt: 'N5', meaning: '風', note: '重複呼喚「風、風」帶有童趣與懇求感' },
              { word: '吹く', reading: 'ふく', pos: '五段動詞', jlpt: 'N5', meaning: '吹（風）', note: '歌詞接禁止助詞「な」成為「吹くな」' }
            ],
            grammar: [
              { pattern: '動詞辭書形＋な', jlpt: 'N4', meaning: '不要……！（禁止形）', explanation: '直接接在辭書形後表示強烈禁止，「吹くな」即「別吹呀」。' }
            ]
          }
        },
        {
          id: 'S10',
          section: '2番 結尾',
          day: 3,
          startSec: 64.8,
          endSec: 69.4,
          text: 'シャボン玉飛ばそ',
          ttsText: 'しゃぼんだま、とばそ',
          ruby: [{ t: 'シャボン' }, { t: '玉', r: 'だま' }, { t: '飛', r: 'と' }, { t: 'ばそ' }],
          zh: '一起吹肥皂泡讓它飛吧',
          standardJp: 'シャボン玉を飛ばそう',
          note: '「飛ばそ」是意志形「飛ばそう」省略長音「う」的口語寫法。',
          breakdown: {
            vocab: [
              { word: 'シャボン玉', reading: 'シャボンだま', pos: '名詞', jlpt: 'N4', meaning: '肥皂泡' },
              { word: '飛ばす', reading: 'とばす', pos: '五段動詞', jlpt: 'N4', meaning: '使……飛、放飛', note: '「飛ぶ」的對應他動詞；歌詞「飛ばそ」是意志形「飛ばそう」的口語縮略' }
            ],
            grammar: [
              { pattern: '動詞意志形口語縮略（〜おう → 〜お）', jlpt: 'N4', meaning: '一起……吧！', explanation: '「飛ばそう」縮短長音唸成「飛ばそ」，口語感十足且貼合童謠拍子。' }
            ]
          }
        }
      ],
      days: [
        {
          day: 1,
          title: 'Day 1：第一段前半與自動詞基礎（5 生字・3 文法）',
          type: 'learn',
          targetLineIds: ['S01', 'S02'],
          vocab: [
            {
              id: 'v-sha-01',
              word: 'シャボン玉',
              reading: 'しゃぼんだま',
              pos: '名詞',
              meaning: '肥皂泡',
              jlpt: 'N4',
              lineId: 'S01',
              examples: [
                {
                  jp: '子供たちが公園でシャボン玉を作っている。',
                  ruby: [{ t: '子供', r: 'こども' }, { t: 'たちが' }, { t: '公園', r: 'こうえん' }, { t: 'でシャボン' }, { t: '玉', r: 'だま' }, { t: 'を' }, { t: '作', r: 'つく' }, { t: 'っている。' }],
                  zh: '孩子們正在公園裡吹肥皂泡。'
                }
              ]
            },
            {
              id: 'v-sha-02',
              word: '玉',
              reading: 'たま',
              pos: '名詞',
              meaning: '球體、珠子（連濁成 だま）',
              jlpt: 'N4',
              lineId: 'S01',
              examples: [
                {
                  jp: '雪を丸めて大きな玉を作った。',
                  ruby: [{ t: '雪', r: 'ゆき' }, { t: 'を' }, { t: '丸', r: 'まる' }, { t: 'めて' }, { t: '大', r: 'おお' }, { t: 'きな' }, { t: '玉', r: 'たま' }, { t: 'を' }, { t: '作', r: 'つく' }, { t: 'った。' }],
                  zh: '把雪搓圓做成大雪球。'
                }
              ]
            },
            {
              id: 'v-sha-03',
              word: '飛ぶ',
              reading: 'とぶ',
              pos: '五段動詞（自動詞）',
              meaning: '飛、飛翔、跳躍',
              jlpt: 'N5',
              lineId: 'S01',
              examples: [
                {
                  jp: '鳥が空を高く飛んでいる。',
                  ruby: [{ t: '鳥', r: 'とり' }, { t: 'が' }, { t: '空', r: 'そら' }, { t: 'を' }, { t: '高', r: 'たか' }, { t: 'く' }, { t: '飛', r: 'と' }, { t: 'んでいる。' }],
                  zh: '鳥在空中高高飛翔。'
                }
              ]
            },
            {
              id: 'v-sha-04',
              word: '屋根',
              reading: 'やね',
              pos: '名詞',
              meaning: '屋頂',
              jlpt: 'N4',
              lineId: 'S02',
              examples: [
                {
                  jp: '猫が屋根の上で昼寝をしている。',
                  ruby: [{ t: '猫', r: 'ねこ' }, { t: 'が' }, { t: '屋根', r: 'やね' }, { t: 'の' }, { t: '上', r: 'うえ' }, { t: 'で' }, { t: '昼寝', r: 'ひるね' }, { t: 'をしている。' }],
                  zh: '貓咪正在屋頂上午睡。'
                }
              ]
            },
            {
              id: 'v-sha-05',
              word: '空',
              reading: 'そら',
              pos: '名詞',
              meaning: '天空（聯想擴充詞）',
              jlpt: 'N5',
              lineId: 'S02',
              examples: [
                {
                  jp: '今日は空が青くて気持ちがいい。',
                  ruby: [{ t: '今日', r: 'きょう' }, { t: 'は' }, { t: '空', r: 'そら' }, { t: 'が' }, { t: '青', r: 'あお' }, { t: 'くて' }, { t: '気持', r: 'きも' }, { t: 'ちがいい。' }],
                  zh: '今天天空很藍，讓人心情很好。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-sha-01',
              pattern: '五段動詞撥音便（ぶ・む・ぬ → んだ）',
              meaning: '普通體過去式「〜了」',
              jlpt: 'N5',
              lineId: 'S01',
              explanation: '語尾為「ぶ、む、ぬ」的五段動詞，變為過去式た形時發生撥音便並濁化：飛ぶ → 飛んだ、読む → 読んだ。',
              examples: [
                {
                  jp: '昨日、図書館で面白い本を読んだ。',
                  ruby: [{ t: '昨日', r: 'きのう' }, { t: '、' }, { t: '図書館', r: 'としょかん' }, { t: 'で' }, { t: '面白', r: 'おもしろ' }, { t: 'い' }, { t: '本', r: 'ほん' }, { t: 'を' }, { t: '読', r: 'よ' }, { t: 'んだ。' }],
                  zh: '昨天在圖書館讀了一本有趣的書。'
                }
              ]
            },
            {
              id: 'g-sha-02',
              pattern: '名詞＋まで（到達終點）',
              meaning: '「直到……為止」',
              jlpt: 'N5',
              lineId: 'S02',
              explanation: '「まで」接在場所或時間後面，表示移動的終點或持續的界線。',
              examples: [
                {
                  jp: '家から駅まで歩いて十分かかります。',
                  ruby: [{ t: '家', r: 'いえ' }, { t: 'から' }, { t: '駅', r: 'えき' }, { t: 'まで' }, { t: '歩', r: 'ある' }, { t: 'いて' }, { t: '十分', r: 'じゅっぷん' }, { t: 'かかります。' }],
                  zh: '從家裡走到車站需要十分鐘。'
                }
              ]
            },
            {
              id: 'g-sha-03',
              pattern: '歌詞與口語的助詞省略（が／を）',
              meaning: '省略主格「が」讓語句簡潔',
              jlpt: 'N5',
              lineId: 'S01',
              explanation: '日文口語與歌詞常省略「が、を」，例如「シャボン玉（が）飛んだ」。正式書寫時建議補回助詞。',
              examples: [
                {
                  jp: 'あ、バス（が）来たよ！急ごう！',
                  ruby: [{ t: 'あ、バスが' }, { t: '来', r: 'き' }, { t: 'たよ！' }, { t: '急', r: 'いそ' }, { t: 'ごう！' }],
                  zh: '啊，公車來了喔！快走吧！'
                }
              ]
            }
          ],
          tasks: [
            '聽 1番 前半 2 次，練習「飛ぶ → 飛んだ」的音便發音',
            '完成本日 5 生字與 3 文法例句練習'
          ]
        },
        {
          day: 2,
          title: 'Day 2：第一段後半與て形串接（5 生字・3 文法）',
          type: 'learn',
          targetLineIds: ['S03', 'S04'],
          vocab: [
            {
              id: 'v-sha-06',
              word: '壊れる',
              reading: 'こわれる',
              pos: '一段動詞（自動詞）',
              meaning: '壞掉、破損',
              jlpt: 'N4',
              lineId: 'S04',
              examples: [
                {
                  jp: '昨日、パソコンが急に壊れてしまった。',
                  ruby: [{ t: '昨日', r: 'きのう' }, { t: '、パソコンが' }, { t: '急', r: 'きゅう' }, { t: 'に' }, { t: '壊', r: 'こわ' }, { t: 'れてしまった。' }],
                  zh: '昨天電腦突然壞掉了。'
                }
              ]
            },
            {
              id: 'v-sha-07',
              word: '壊す',
              reading: 'こわす',
              pos: '五段動詞（他動詞）',
              meaning: '弄壞、破壞（對應自動詞：壊れる）',
              jlpt: 'N4',
              lineId: 'S04',
              examples: [
                {
                  jp: 'うっかり大切なコップを壊してしまった。',
                  ruby: [{ t: 'うっかり' }, { t: '大切', r: 'たいせつ' }, { t: 'なコップを' }, { t: '壊', r: 'こわ' }, { t: 'してしまった。' }],
                  zh: '一不小心把重要的杯子弄壞了。'
                }
              ]
            },
            {
              id: 'v-sha-08',
              word: '消える',
              reading: 'きえる',
              pos: '一段動詞（自動詞）',
              meaning: '消失、熄滅',
              jlpt: 'N5',
              lineId: 'S04',
              examples: [
                {
                  jp: '部屋の電気が急に消えた。',
                  ruby: [{ t: '部屋', r: 'へや' }, { t: 'の' }, { t: '電気', r: 'でんき' }, { t: 'が' }, { t: '急', r: 'きゅう' }, { t: 'に' }, { t: '消', r: 'き' }, { t: 'えた。' }],
                  zh: '房間的電燈突然熄滅了。'
                }
              ]
            },
            {
              id: 'v-sha-09',
              word: '消す',
              reading: 'けす',
              pos: '五段動詞（他動詞）',
              meaning: '關掉、擦掉（對應自動詞：消える）',
              jlpt: 'N5',
              lineId: 'S04',
              examples: [
                {
                  jp: '部屋を出るとき、電気を消してください。',
                  ruby: [{ t: '部屋', r: 'へや' }, { t: 'を' }, { t: '出', r: 'で' }, { t: 'るとき、' }, { t: '電気', r: 'でんき' }, { t: 'を' }, { t: '消', r: 'け' }, { t: 'してください。' }],
                  zh: '離開房間時請關燈。'
                }
              ]
            },
            {
              id: 'v-sha-10',
              word: '割れる',
              reading: 'われる',
              pos: '一段動詞（自動詞）',
              meaning: '破裂、碎掉（泡泡／玻璃）',
              jlpt: 'N4',
              lineId: 'S04',
              examples: [
                {
                  jp: '風船が大きい音を立てて割れた。',
                  ruby: [{ t: '風船', r: 'ふうせん' }, { t: 'が' }, { t: '大', r: 'おお' }, { t: 'きい' }, { t: '音', r: 'おと' }, { t: 'を' }, { t: '立', r: 'た' }, { t: 'てて' }, { t: '割', r: 'わ' }, { t: 'れた。' }],
                  zh: '氣球發出很大的聲音破掉了。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-sha-04',
              pattern: '動詞て形＋動詞（動作先後）',
              meaning: '「……之後，接著……」',
              jlpt: 'N5',
              lineId: 'S03',
              explanation: '使用動詞て形依時間順序串接兩個以上動作：「飛んで（飛上去）→ こわれて（破掉）→ 消えた（消失了）」。',
              examples: [
                {
                  jp: '朝起きて、顔を洗って、朝ごはんを食べます。',
                  ruby: [{ t: '朝', r: 'あさ' }, { t: '起', r: 'お' }, { t: 'きて、' }, { t: '顔', r: 'かお' }, { t: 'を' }, { t: '洗', r: 'あら' }, { t: 'って、' }, { t: '朝', r: 'あさ' }, { t: 'ごはんを' }, { t: '食', r: 'た' }, { t: 'べます。' }],
                  zh: '早上起床、洗臉，然後吃早餐。'
                }
              ]
            },
            {
              id: 'g-sha-05',
              pattern: '自動詞 vs 他動詞配對（れる／す）',
              meaning: '自然變化（が）vs 人為動作（を）',
              jlpt: 'N4',
              lineId: 'S04',
              explanation: '「壊れる／壊す」、「消える／消す」是超常見自他動詞對。主語自己變化用自動詞＋が，人去操作用他動詞＋を。',
              examples: [
                {
                  jp: 'テレビが壊れたので、新しいのを買った。',
                  ruby: [{ t: 'テレビが' }, { t: '壊', r: 'こわ' }, { t: 'れたので、' }, { t: '新', r: 'あたら' }, { t: 'しいのを' }, { t: '買', r: 'か' }, { t: 'った。' }],
                  zh: '因為電視壞掉了，所以買了新的。'
                }
              ]
            },
            {
              id: 'g-sha-06',
              pattern: '動詞て形（因果／原因）',
              meaning: '「因為……而……」',
              jlpt: 'N4',
              lineId: 'S04',
              explanation: '「こわれて消えた」除時間順序外，也帶有「因為破掉了所以消失」的因果關聯。',
              examples: [
                {
                  jp: 'ニュースを聞いて安心しました。',
                  ruby: [{ t: 'ニュースを' }, { t: '聞', r: 'き' }, { t: 'いて' }, { t: '安心', r: 'あんしん' }, { t: 'しました。' }],
                  zh: '聽到消息後安心了。'
                }
              ]
            }
          ],
          tasks: [
            '區分自動詞「壊れる／消える」與他動詞「壊す／消す」',
            '完成本日 5 生字與 3 文法例句朗讀'
          ]
        },
        {
          day: 3,
          title: 'Day 3：第二段「〜ずに」、禁止與意志形（6 生字・4 文法）',
          type: 'learn',
          targetLineIds: ['S05', 'S06', 'S07', 'S08', 'S09', 'S10'],
          vocab: [
            {
              id: 'v-sha-11',
              word: '生まれる',
              reading: 'うまれる',
              pos: '一段動詞',
              meaning: '誕生、出生',
              jlpt: 'N5',
              lineId: 'S07',
              examples: [
                {
                  jp: '私は台湾の台北で生まれました。',
                  ruby: [{ t: '私', r: 'わたし' }, { t: 'は' }, { t: '台湾', r: 'たいわん' }, { t: 'の' }, { t: '台北', r: 'たいぺい' }, { t: 'で' }, { t: '生', r: 'う' }, { t: 'まれました。' }],
                  zh: '我在台灣的台北出生。'
                }
              ]
            },
            {
              id: 'v-sha-12',
              word: 'すぐに',
              reading: 'すぐに',
              pos: '副詞',
              meaning: '立刻、馬上',
              jlpt: 'N5',
              lineId: 'S07',
              examples: [
                {
                  jp: 'メールを見たら、すぐに返事をします。',
                  ruby: [{ t: 'メールを' }, { t: '見', r: 'み' }, { t: 'たら、すぐに' }, { t: '返事', r: 'へんじ' }, { t: 'をします。' }],
                  zh: '看到信之後我會馬上回覆。'
                }
              ]
            },
            {
              id: 'v-sha-13',
              word: '風',
              reading: 'かぜ',
              pos: '名詞',
              meaning: '風',
              jlpt: 'N5',
              lineId: 'S09',
              examples: [
                {
                  jp: '窓を開けると、涼しい風が入ってきた。',
                  ruby: [{ t: '窓', r: 'まど' }, { t: 'を' }, { t: '開', r: 'あ' }, { t: 'けると、' }, { t: '涼', r: 'すず' }, { t: 'しい' }, { t: '風', r: 'かぜ' }, { t: 'が' }, { t: '入', r: 'はい' }, { t: 'ってきた。' }],
                  zh: '打開窗戶後，涼爽的風吹了進來。'
                }
              ]
            },
            {
              id: 'v-sha-14',
              word: '吹く',
              reading: 'ふく',
              pos: '五段動詞',
              meaning: '吹（風）、吹奏',
              jlpt: 'N5',
              lineId: 'S09',
              examples: [
                {
                  jp: '今日は冷たい風が強く吹いている。',
                  ruby: [{ t: '今日', r: 'きょう' }, { t: 'は' }, { t: '冷', r: 'つめ' }, { t: 'たい' }, { t: '風', r: 'かぜ' }, { t: 'が' }, { t: '強', r: 'つよ' }, { t: 'く' }, { t: '吹', r: 'ふ' }, { t: 'いている。' }],
                  zh: '今天冷風吹得很強。'
                }
              ]
            },
            {
              id: 'v-sha-15',
              word: '飛ばす',
              reading: 'とばす',
              pos: '五段動詞（他動詞）',
              meaning: '使……飛起、放飛',
              jlpt: 'N4',
              lineId: 'S10',
              lyricNote: '歌詞「飛ばそ」為意志形「飛ばそう」的口語縮寫。',
              examples: [
                {
                  jp: '公園で紙飛行機を飛ばして遊んだ。',
                  ruby: [{ t: '公園', r: 'こうえん' }, { t: 'で' }, { t: '紙飛行機', r: 'かみひこうき' }, { t: 'を' }, { t: '飛', r: 'と' }, { t: 'ばして' }, { t: '遊', r: 'あそ' }, { t: 'んだ。' }],
                  zh: '在公園放紙飛機玩了起來。'
                }
              ]
            },
            {
              id: 'v-sha-16',
              word: '遊ぶ',
              reading: 'あそぶ',
              pos: '五段動詞',
              meaning: '玩耍、遊玩（聯想詞）',
              jlpt: 'N5',
              lineId: 'S10',
              examples: [
                {
                  jp: '放課後に友達と外で遊んだ。',
                  ruby: [{ t: '放課後', r: 'ほうかご' }, { t: 'に' }, { t: '友達', r: 'ともだち' }, { t: 'と' }, { t: '外', r: 'そと' }, { t: 'で' }, { t: '遊', r: 'あそ' }, { t: 'んだ。' }],
                  zh: '放學後和朋友在外面玩了。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-sha-07',
              pattern: '動詞ない形去ない＋ずに',
              meaning: '「沒有做……就……」',
              jlpt: 'N3',
              lineId: 'S06',
              explanation: '相當於「〜ないで」，語氣較書面俐落。「する」例外變成「せずに」。',
              examples: [
                {
                  jp: '朝ごはんを食べずに学校へ行った。',
                  ruby: [{ t: '朝', r: 'あさ' }, { t: 'ごはんを' }, { t: '食', r: 'た' }, { t: 'べずに' }, { t: '学校', r: 'がっこう' }, { t: 'へ' }, { t: '行', r: 'い' }, { t: 'った。' }],
                  zh: '沒吃早餐就去學校了。'
                }
              ]
            },
            {
              id: 'g-sha-08',
              pattern: '〜てすぐに（動作後緊接著）',
              meaning: '「一……就立刻……」',
              jlpt: 'N4',
              lineId: 'S07',
              explanation: '動詞て形接「すぐに」，表示前一個動作剛完成，幾乎沒有間隔就發生下一件事。',
              examples: [
                {
                  jp: '家に帰ってすぐにシャワーを浴びた。',
                  ruby: [{ t: '家', r: 'いえ' }, { t: 'に' }, { t: '帰', r: 'かえ' }, { t: 'ってすぐにシャワーを' }, { t: '浴', r: 'あ' }, { t: 'びた。' }],
                  zh: '一回到家就立刻去沖澡了。'
                }
              ]
            },
            {
              id: 'g-sha-09',
              pattern: '動詞辭書形＋な（禁止形）',
              meaning: '「不准……、別……」',
              jlpt: 'N4',
              lineId: 'S09',
              explanation: '直接接在動詞辭書形後表示強烈禁止。日常對人較有禮貌的說法是「〜ないでください」。',
              examples: [
                {
                  jp: '危ないから、ここに触るな！',
                  ruby: [{ t: '危', r: 'あぶ' }, { t: 'ないから、ここに' }, { t: '触', r: 'さわ' }, { t: 'るな！' }],
                  zh: '很危險，別碰這裡！'
                }
              ]
            },
            {
              id: 'g-sha-10',
              pattern: '動詞意志形（〜おう／〜よう）',
              meaning: '「……吧！（提議或決心）」',
              jlpt: 'N4',
              lineId: 'S10',
              explanation: '五段動詞語尾改お段＋う（飛ばす → 飛ばそう），歌詞中常把長音「う」略去變成輕快的「飛ばそ」。',
              examples: [
                {
                  jp: '晴れたから、一緒に外で遊ぼう。',
                  ruby: [{ t: '晴', r: 'は' }, { t: 'れたから、' }, { t: '一緒', r: 'いっしょ' }, { t: 'に' }, { t: '外', r: 'そと' }, { t: 'で' }, { t: '遊', r: 'あそ' }, { t: 'ぼう。' }],
                  zh: '放晴了，一起去外面玩吧。'
                }
              ]
            }
          ],
          tasks: [
            '區分自動詞「飛ぶ」與他動詞「飛ばす」',
            '完成本日 6 生字與 4 條文法卡片'
          ]
        },
        {
          day: 4,
          title: 'Day 4：慢速跟讀與動詞變化總整理',
          type: 'practice',
          targetLineIds: ['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10'],
          vocab: [],
          grammar: [],
          tasks: [
            '以 0.75x 慢速逐句跟讀全曲，留意促音與撥音便',
            '打開「標準日文對照」，比較歌詞簡化與日常說法'
          ]
        },
        {
          day: 5,
          title: 'Day 5：全曲跟唱與單字配對挑戰',
          type: 'weekly_challenge',
          targetLineIds: ['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10'],
          vocab: [],
          grammar: [],
          tasks: [
            '1.0x 原速脫稿跟唱〈シャボン玉〉',
            '完成本曲單字配對挑戰與例句填空'
          ]
        }
      ]
    },

    /* ======================================================================
       3. 仰げば尊し（文部省唱歌・1884年｜公有領域｜N3｜5 天）
       ====================================================================== */
    {
      schemaVersion: '1.2',
      id: 'pd-aogeba',
      sourceType: 'builtin_pd',
      title: '仰げば尊し',
      titleReading: 'あおげばとうとし',
      titleZh: '仰望師恩（驪歌）',
      artist: '文部省唱歌',
      lyricist: '不詳（明治17年）',
      composer: '不詳',
      difficulty: 'N3',
      totalDays: 5,
      youtubeVideoId: 'TN6U4FrzrwA',
      recommendedVideos: [
        { id: 'TN6U4FrzrwA', label: 'クラス合唱200曲（斉唱・歌詞附）' },
        { id: '_sEsNJz4uLo', label: '結花乃（動畫・歌詞附）' },
        { id: '9qTSSPgxeJE', label: 'ミラ中合唱部（斉唱・歌詞附）' }
      ],
      youtubeSearchQuery: '仰げば尊し 歌詞 合唱',
      tags: ['卒業歌', '公有領域', '文語表現', 'N3'],
      lyrics: [
        {
          id: 'A01',
          section: '1番',
          day: 1,
          startSec: 19.3,
          endSec: 33.2,
          text: '仰げば尊し我が師の恩',
          ttsText: 'あおげばとうとし、わがしのおん',
          ruby: [
            { t: '仰', r: 'あお' }, { t: 'げば' },
            { t: '尊', r: 'とうと' }, { t: 'し' },
            { t: '我', r: 'わ' }, { t: 'が' },
            { t: '師', r: 'し' }, { t: 'の' },
            { t: '恩', r: 'おん' }
          ],
          zh: '仰望思念，恩師的恩情何其崇高',
          standardJp: '仰ぎ見ると尊い、私たちの先生の恩よ',
          note: '「尊し」是文語形容詞終止形，現代日語為「尊い（とうとい）」。',
          breakdown: {
            vocab: [
              { word: '仰ぐ', reading: 'あおぐ', pos: '五段動詞', jlpt: 'N3', meaning: '仰望、敬仰', note: '歌詞用假定形「仰げば（一仰望思念）」' },
              { word: '尊し', reading: 'とうとし', pos: '古語形容詞', jlpt: 'N2', meaning: '崇高、可貴', note: '現代日語為「尊い（とうとい）」' },
              { word: '我が', reading: 'わが', pos: '連體詞', jlpt: 'N3', meaning: '我的、我們的', note: '莊重書面語，相當於「私の」' },
              { word: '師', reading: 'し', pos: '名詞', jlpt: 'N3', meaning: '恩師、老師' },
              { word: '恩', reading: 'おん', pos: '名詞', jlpt: 'N3', meaning: '恩情、恩惠' }
            ],
            grammar: [
              { pattern: '動詞假定形＋ば', jlpt: 'N4', meaning: '一……就……／回想起來……', explanation: '「仰げば」表示「每當仰望恩師時，就深感其恩情崇高」。' },
              { pattern: '古語形容詞終止形「〜し」', jlpt: 'N2', meaning: '相當於現代形容詞「〜い」', explanation: '文語形容詞以「し」結尾，「尊し」即現代日語「尊い」。' }
            ]
          }
        },
        {
          id: 'A02',
          section: '1番',
          day: 1,
          startSec: 34.2,
          endSec: 49.4,
          text: '教えの庭にもはや幾年',
          ttsText: 'おしえのにわにも、はやいくとせ',
          ruby: [
            { t: '教', r: 'おし' }, { t: 'えの' },
            { t: '庭', r: 'にわ' }, { t: 'にもはや' },
            { t: '幾年', r: 'いくとせ' }
          ],
          zh: '在求學的校園裡，轉眼已過數年',
          standardJp: '学びの場（学校）で過ごして、もう何年になっただろう',
          note: '「教えの庭」比喻學校校園；「幾年（いくとせ）」意為好幾年。',
          breakdown: {
            vocab: [
              { word: '教え', reading: 'おしえ', pos: '名詞', jlpt: 'N3', meaning: '教誨、教導', note: '由動詞「教える」轉名詞' },
              { word: '庭', reading: 'にわ', pos: '名詞', jlpt: 'N5', meaning: '庭園、場所', note: '「教えの庭」是學校、校園的雅稱' },
              { word: 'もはや', reading: 'もはや', pos: '副詞', jlpt: 'N3', meaning: '已經、轉眼間', note: '書面語，相當於「もう」' },
              { word: '幾年', reading: 'いくとせ', pos: '名詞', jlpt: 'N2', meaning: '好幾年、數年', note: '「とせ」為古語「年」，現代口語說「何年」' }
            ],
            grammar: [
              { pattern: '體言止（以名詞結尾）', jlpt: 'N3', meaning: '留下餘韻的簡潔修辭', explanation: '句尾停在名詞「幾年」，省略「過了（過ぎたか）」，讓感嘆更有詩意。' }
            ]
          }
        },
        {
          id: 'A03',
          section: '1番',
          day: 1,
          startSec: 51.1,
          endSec: 64.7,
          text: '思えばいと疾しこの年月',
          ttsText: 'おもえば、いととし、このとしつき',
          ruby: [
            { t: '思', r: 'おも' }, { t: 'えばいと' },
            { t: '疾', r: 'と' }, { t: 'しこの' },
            { t: '年月', r: 'としつき' }
          ],
          zh: '回想起來，這段歲月過得何其飛快',
          standardJp: '思えば本当に早い、この年月よ',
          note: '「いと」是古語「非常（とても）」；「疾し（とし）」意為「早い（迅速）」。',
          breakdown: {
            vocab: [
              { word: '思う', reading: 'おもう', pos: '五段動詞', jlpt: 'N5', meaning: '思考、回想', note: '歌詞用假定形「思えば（回想起來）」' },
              { word: 'いと', reading: 'いと', pos: '古語副詞', jlpt: 'N2', meaning: '非常、極其', note: '相當於現代日語的「とても」' },
              { word: '疾し', reading: 'とし', pos: '古語形容詞', jlpt: 'N2', meaning: '飛快、迅速', note: '現代日語為「早い（はやい）」' },
              { word: '年月', reading: 'としつき', pos: '名詞', jlpt: 'N3', meaning: '歲月、光陰', note: '這裡採訓讀「としつき」，不讀「ねんげつ」' }
            ],
            grammar: [
              { pattern: '古語副詞「いと」＋「〜し」', jlpt: 'N2', meaning: '非常……', explanation: '「いと疾し」意為「非常飛快（とても早い）」。' },
              { pattern: '倒裝句', jlpt: 'N3', meaning: '強調感嘆語氣', explanation: '把述語「いと疾し」放在主語「この年月」之前，突顯時光飛逝之感。' }
            ]
          }
        },
        {
          id: 'A04',
          section: '1番',
          day: 1,
          startSec: 65.9,
          endSec: 81.0,
          text: '今こそ別れめいざさらば',
          ttsText: 'いまこそわかれめ、いざさらば',
          ruby: [
            { t: '今', r: 'いま' }, { t: 'こそ' },
            { t: '別', r: 'わか' }, { t: 'れめいざさらば' }
          ],
          zh: '此刻正是離別之時，珍重再見吧',
          standardJp: '今こそ別れよう、さあさようなら',
          note: '「こそ〜め」為古語係結用法，強調「正是現在要道別」。',
          breakdown: {
            vocab: [
              { word: '今', reading: 'いま', pos: '名詞', jlpt: 'N5', meaning: '現在、此刻' },
              { word: '別れる', reading: 'わかれる', pos: '一段動詞', jlpt: 'N4', meaning: '分別、道別', note: '歌詞為古語未然形＋「め」成為「別れめ」' },
              { word: 'いざ', reading: 'いざ', pos: '感嘆詞', jlpt: 'N2', meaning: '來吧、那麼（下定決心）', note: '書面／古語用語' },
              { word: 'さらば', reading: 'さらば', pos: '感嘆詞', jlpt: 'N2', meaning: '再見、珍重道別', note: '古語離別語，相當於「さようなら」' }
            ],
            grammar: [
              { pattern: '〜こそ〜め（古語係り結び）', jlpt: 'N2', meaning: '正是……的時候吧', explanation: '強調助詞「こそ」呼應古語意志助動詞「む」的已然形「め」，「今こそ別れめ」意為「此刻正是離別之時」。' }
            ]
          }
        },
        {
          id: 'A05',
          section: '2番',
          day: 2,
          startSec: 82.1,
          endSec: 94.8,
          text: '互いに睦みし日頃の恩',
          ttsText: 'たがいにむつみし、ひごろのおん',
          ruby: [
            { t: '互', r: 'たが' }, { t: 'いに' },
            { t: '睦', r: 'むつ' }, { t: 'みし' },
            { t: '日頃', r: 'ひごろ' }, { t: 'の' },
            { t: '恩', r: 'おん' }
          ],
          zh: '彼此和睦相處、平日相伴的恩情',
          standardJp: 'お互いに仲良く過ごした日頃の恩よ',
          note: '「睦みし」的「し」為古語過去助動詞「き」的連體形（現代語為「た」）。',
          breakdown: {
            vocab: [
              { word: '互いに', reading: 'たがいに', pos: '副詞', jlpt: 'N3', meaning: '彼此、互相' },
              { word: '睦む', reading: 'むつむ', pos: '五段動詞', jlpt: 'N2', meaning: '和睦相處、親近', note: '歌詞為古語過去式「睦みし（曾和睦相處的）」' },
              { word: '日頃', reading: 'ひごろ', pos: '名詞', jlpt: 'N3', meaning: '平日、平素' },
              { word: '恩', reading: 'おん', pos: '名詞', jlpt: 'N3', meaning: '恩情' }
            ],
            grammar: [
              { pattern: '動詞連用形＋し（古語過去助動詞）', jlpt: 'N2', meaning: '曾經……的（修飾名詞）', explanation: '「し」為古語過去助動詞「き」的連體形；「睦みし」相當於現代日語「睦んだ」。' }
            ]
          }
        },
        {
          id: 'A06',
          section: '2番',
          day: 2,
          startSec: 96.0,
          endSec: 112.3,
          text: '別るる後にもやよ忘るな',
          ttsText: 'わかるるのちにも、やよわするな',
          ruby: [
            { t: '別', r: 'わか' }, { t: 'るる' },
            { t: '後', r: 'のち' }, { t: 'にもやよ' },
            { t: '忘', r: 'わす' }, { t: 'るな' }
          ],
          zh: '即使分別之後，也千萬不要忘記啊',
          standardJp: '別れた後にも、どうか忘れないでほしい',
          note: '「やよ」是古語呼喚語氣詞，意近「さあ、どうか」。',
          breakdown: {
            vocab: [
              { word: '別るる', reading: 'わかるる', pos: '古語動詞', jlpt: 'N2', meaning: '分別', note: '現代日語為「別れる」，這裡採古語連體形修飾「後」' },
              { word: '後', reading: 'のち', pos: '名詞', jlpt: 'N5', meaning: '之後、以後', note: '書面讀音為「のち」' },
              { word: 'やよ', reading: 'やよ', pos: '古語感嘆詞', jlpt: 'N2', meaning: '喂、啊（鄭重呼喚提醒）' },
              { word: '忘る', reading: 'わする', pos: '古語動詞', jlpt: 'N2', meaning: '忘記', note: '現代日語為「忘れる」；「忘るな」即「千萬別忘記」' }
            ],
            grammar: [
              { pattern: '古語動詞終止形＋な', jlpt: 'N2', meaning: '千萬不要……', explanation: '「忘るな」相當於現代日語「忘れるな」，語氣懇切莊重。' },
              { pattern: '〜後にも', jlpt: 'N3', meaning: '即使在……之後也', explanation: '「別るる後にも」表示就算畢業分道揚鑣之後，也不要忘記這份情誼。' }
            ]
          }
        },
        {
          id: 'A07',
          section: '2番',
          day: 2,
          startSec: 113.3,
          endSec: 127.4,
          text: '身を立て名を上げやよ励めよ',
          ttsText: 'みをたてなをあげ、やよはげめよ',
          ruby: [
            { t: '身', r: 'み' }, { t: 'を' },
            { t: '立', r: 'た' }, { t: 'て' },
            { t: '名', r: 'な' }, { t: 'を' },
            { t: '上', r: 'あ' }, { t: 'げやよ' },
            { t: '励', r: 'はげ' }, { t: 'めよ' }
          ],
          zh: '立身成業、揚名於世，努力奮發吧',
          standardJp: '立派に自立して名声を得られるよう、さあ励みなさい',
          note: '「励めよ」為命令形加語氣助詞「よ」，勉勵畢業生向前邁進。',
          breakdown: {
            vocab: [
              { word: '身', reading: 'み', pos: '名詞', jlpt: 'N3', meaning: '自身、立身處世' },
              { word: '立てる', reading: 'たてる', pos: '一段動詞', jlpt: 'N4', meaning: '建立、立身', note: '歌詞用連用中止「立て」' },
              { word: '名', reading: 'な', pos: '名詞', jlpt: 'N5', meaning: '名聲、美名' },
              { word: '上げる', reading: 'あげる', pos: '一段動詞', jlpt: 'N4', meaning: '揚起、提升', note: '歌詞用連用中止「上げ」' },
              { word: '励む', reading: 'はげむ', pos: '五段動詞', jlpt: 'N3', meaning: '努力、奮發', note: '歌詞為命令形「励めよ（努力吧）」' }
            ],
            grammar: [
              { pattern: '慣用句「身を立て名を上げる」', jlpt: 'N2', meaning: '立身成業、揚名於世', explanation: '鼓勵畢業生在社會上有所成就、不負所學。' },
              { pattern: '命令形＋よ', jlpt: 'N4', meaning: '……吧！（勉勵命令）', explanation: '五段動詞命令形「励め」加「よ」加強勸勉語氣。' }
            ]
          }
        },
        {
          id: 'A08',
          section: '2番',
          day: 2,
          startSec: 128.9,
          endSec: 143.2,
          text: '今こそ別れめいざさらば',
          ttsText: 'いまこそわかれめ、いざさらば',
          ruby: [
            { t: '今', r: 'いま' }, { t: 'こそ' },
            { t: '別', r: 'わか' }, { t: 'れめいざさらば' }
          ],
          zh: '此刻正是離別之時，珍重再見吧',
          standardJp: '今こそ別れよう、さあさようなら',
          note: '',
          breakdown: {
            vocab: [
              { word: '今', reading: 'いま', pos: '名詞', jlpt: 'N5', meaning: '現在、此刻' },
              { word: '別れる', reading: 'わかれる', pos: '一段動詞', jlpt: 'N4', meaning: '分別', note: '古語「別れめ」' },
              { word: 'いざ', reading: 'いざ', pos: '感嘆詞', jlpt: 'N2', meaning: '來吧、那麼' },
              { word: 'さらば', reading: 'さらば', pos: '感嘆詞', jlpt: 'N2', meaning: '再見、珍重' }
            ],
            grammar: [
              { pattern: '〜こそ〜め（副歌重複）', jlpt: 'N2', meaning: '此刻正是離別之時', explanation: '重複第 1 段結尾，呼應畢業離別的核心主題。' }
            ]
          }
        },
        {
          id: 'A09',
          section: '3番',
          day: 3,
          startSec: 163.5,
          endSec: 178.5,
          text: '朝夕馴れにし学びの窓',
          ttsText: 'あさゆうなれにし、まなびのまど',
          ruby: [
            { t: '朝夕', r: 'あさゆう' },
            { t: '馴', r: 'な' }, { t: 'れにし' },
            { t: '学', r: 'まな' }, { t: 'びの' },
            { t: '窓', r: 'まど' }
          ],
          zh: '朝夕相伴熟悉的求學窗畔',
          standardJp: '朝も夕方も慣れ親しんだ学びの教室の窓よ',
          note: '「学びの窓」為校園與教室的雅稱。',
          breakdown: {
            vocab: [
              { word: '朝夕', reading: 'あさゆう', pos: '名詞', jlpt: 'N3', meaning: '朝夕、早晚' },
              { word: '馴れる', reading: 'なれる', pos: '一段動詞', jlpt: 'N4', meaning: '熟悉、習慣', note: '現代多寫作「慣れる」；歌詞「馴れにし」意為「曾經朝夕相伴熟悉的」' },
              { word: '学び', reading: 'まなび', pos: '名詞', jlpt: 'N3', meaning: '學習、求學' },
              { word: '窓', reading: 'まど', pos: '名詞', jlpt: 'N5', meaning: '窗戶', note: '「学びの窓」為教室、校園的雅稱' }
            ],
            grammar: [
              { pattern: '動詞連用形＋にし（古語完了＋過去）', jlpt: 'N2', meaning: '已經……的、曾經……的', explanation: '「に」（完了助動詞「ぬ」連用形）＋「し」（過去助動詞「き」連體形），「馴れにし」相當於現代「慣れ親しんだ」。' }
            ]
          }
        },
        {
          id: 'A10',
          section: '3番',
          day: 3,
          startSec: 178.5,
          endSec: 194.5,
          text: '蛍の灯火積む白雪',
          ttsText: 'ほたるのともしび、つむしらゆき',
          ruby: [
            { t: '蛍', r: 'ほたる' }, { t: 'の' },
            { t: '灯火', r: 'ともしび' },
            { t: '積', r: 'つ' }, { t: 'む' },
            { t: '白雪', r: 'しらゆき' }
          ],
          zh: '囊螢映雪般刻苦向學的日子',
          standardJp: '蛍の光や積もる白雪のもとで励んだ勉強の日々',
          note: '典出漢文「蛍雪の功（囊螢映雪）」，象徵勤學不倦。',
          breakdown: {
            vocab: [
              { word: '蛍', reading: 'ほたる', pos: '名詞', jlpt: 'N3', meaning: '螢火蟲' },
              { word: '灯火', reading: 'ともしび', pos: '名詞', jlpt: 'N3', meaning: '燈火、微光', note: '比喻清苦卻堅定的求學之光' },
              { word: '積む', reading: 'つむ', pos: '五段動詞', jlpt: 'N3', meaning: '堆積、累積', note: '修飾後方的「白雪」' },
              { word: '白雪', reading: 'しらゆき', pos: '名詞', jlpt: 'N4', meaning: '白雪' }
            ],
            grammar: [
              { pattern: '典故「蛍雪の功（囊螢映雪）」', jlpt: 'N2', meaning: '刻苦向學的歲月', explanation: '引用晉代車胤囊螢、孫康映雪讀書的典故，比喻多年勤奮苦讀。' },
              { pattern: '動詞辭書形＋名詞', jlpt: 'N5', meaning: '……的……', explanation: '「積む白雪」意為「堆積的白雪」。' }
            ]
          }
        },
        {
          id: 'A11',
          section: '3番',
          day: 3,
          startSec: 194.5,
          endSec: 205.3,
          text: '忘るる間ぞなきゆく年月',
          ttsText: 'わするるまぞなき、ゆくとしつき',
          ruby: [
            { t: '忘', r: 'わす' }, { t: 'るる' },
            { t: '間', r: 'ま' }, { t: 'ぞなきゆく' },
            { t: '年月', r: 'としつき' }
          ],
          zh: '流逝的歲月裡，一刻也未曾忘懷',
          standardJp: '忘れる時間などない、過ぎゆく年月よ',
          note: '「間ぞなき」＝「間がない（沒有空隙／一刻也無法忘懷）」。',
          breakdown: {
            vocab: [
              { word: '忘るる', reading: 'わするる', pos: '古語動詞', jlpt: 'N2', meaning: '忘記', note: '古語連體形，相當於現代「忘れる」' },
              { word: '間', reading: 'ま', pos: '名詞', jlpt: 'N4', meaning: '空隙、片刻', note: '「忘るる間」指「忘懷的片刻」' },
              { word: 'なき', reading: 'なき', pos: '古語形容詞', jlpt: 'N2', meaning: '沒有', note: '「なし（ない）」的連體形' },
              { word: 'ゆく', reading: 'ゆく', pos: '五段動詞', jlpt: 'N3', meaning: '流逝、前去', note: '「ゆく年月」意為「流逝的歲月」' },
              { word: '年月', reading: 'としつき', pos: '名詞', jlpt: 'N3', meaning: '歲月、光陰' }
            ],
            grammar: [
              { pattern: '〜ぞなき（古語係り結び）', jlpt: 'N2', meaning: '完全沒有……（相當於「〜がない」）', explanation: '強調助詞「ぞ」呼應形容詞連體形「なき」，「忘るる間ぞなき」意為「一刻也未曾忘懷」。' }
            ]
          }
        },
        {
          id: 'A12',
          section: '3番',
          day: 3,
          startSec: 205.2,
          endSec: 228.2,
          text: '今こそ別れめいざさらば',
          ttsText: 'いまこそわかれめ、いざさらば',
          ruby: [
            { t: '今', r: 'いま' }, { t: 'こそ' },
            { t: '別', r: 'わか' }, { t: 'れめいざさらば' }
          ],
          zh: '此刻正是離別之時，珍重再見吧',
          standardJp: '今こそ別れよう、さあさようなら',
          note: '',
          breakdown: {
            vocab: [
              { word: '今', reading: 'いま', pos: '名詞', jlpt: 'N5', meaning: '現在、此刻' },
              { word: '別れる', reading: 'わかれる', pos: '一段動詞', jlpt: 'N4', meaning: '分別', note: '古語「別れめ」' },
              { word: 'いざ', reading: 'いざ', pos: '感嘆詞', jlpt: 'N2', meaning: '來吧、那麼' },
              { word: 'さらば', reading: 'さらば', pos: '感嘆詞', jlpt: 'N2', meaning: '再見、珍重' }
            ],
            grammar: [
              { pattern: '〜こそ〜め（終曲收尾）', jlpt: 'N2', meaning: '此刻正是離別之時，珍重再見吧', explanation: '全曲以莊重不捨的道別作結。' }
            ]
          }
        }
      ],
      days: [
        {
          day: 1,
          title: 'Day 1：第一段與文語形容詞「〜し」（6 生字・4 文法）',
          type: 'learn',
          targetLineIds: ['A01', 'A02', 'A03', 'A04'],
          vocab: [
            {
              id: 'v-aog-01',
              word: '仰ぐ',
              reading: 'あおぐ',
              pos: '五段動詞',
              meaning: '仰望、尊敬、請教',
              jlpt: 'N2',
              lineId: 'A01',
              examples: [
                {
                  jp: '夜空を仰いで星を数えた。',
                  ruby: [{ t: '夜空', r: 'よぞら' }, { t: 'を' }, { t: '仰', r: 'あお' }, { t: 'いで' }, { t: '星', r: 'ほし' }, { t: 'を' }, { t: '数', r: 'かぞ' }, { t: 'えた。' }],
                  zh: '仰望夜空數著星星。'
                }
              ]
            },
            {
              id: 'v-aog-02',
              word: '尊い',
              reading: 'とうとい',
              pos: 'い形容詞',
              meaning: '崇高的、珍貴的',
              jlpt: 'N2',
              lineId: 'A01',
              lyricNote: '歌詞為文語形「尊し」。',
              examples: [
                {
                  jp: '人々の尊い命を守ることが大切だ。',
                  ruby: [{ t: '人々', r: 'ひとびと' }, { t: 'の' }, { t: '尊', r: 'とうと' }, { t: 'い' }, { t: '命', r: 'いのち' }, { t: 'を' }, { t: '守', r: 'まも' }, { t: 'ることが' }, { t: '大切', r: 'たいせつ' }, { t: 'だ。' }],
                  zh: '守護人們寶貴的生命是最重要的。'
                }
              ]
            },
            {
              id: 'v-aog-03',
              word: '恩',
              reading: 'おん',
              pos: '名詞',
              meaning: '恩情、恩惠',
              jlpt: 'N3',
              lineId: 'A01',
              examples: [
                {
                  jp: '助けてくれた人の恩は一生忘れない。',
                  ruby: [{ t: '助', r: 'たす' }, { t: 'けてくれた' }, { t: '人', r: 'ひと' }, { t: 'の' }, { t: '恩', r: 'おん' }, { t: 'は' }, { t: '一生', r: 'いっしょう' }, { t: '忘', r: 'わす' }, { t: 'れない。' }],
                  zh: '幫助過我的人的恩情一輩子都不會忘記。'
                }
              ]
            },
            {
              id: 'v-aog-04',
              word: '教え',
              reading: 'おしえ',
              pos: '名詞',
              meaning: '教誨、教導',
              jlpt: 'N3',
              lineId: 'A02',
              examples: [
                {
                  jp: '先生の教えを今でも大切にしている。',
                  ruby: [{ t: '先生', r: 'せんせい' }, { t: 'の' }, { t: '教', r: 'おし' }, { t: 'えを' }, { t: '今', r: 'いま' }, { t: 'でも' }, { t: '大切', r: 'たいせつ' }, { t: 'にしている。' }],
                  zh: '至今依然珍視老師的教導。'
                }
              ]
            },
            {
              id: 'v-aog-05',
              word: '年月',
              reading: 'としつき',
              pos: '名詞',
              meaning: '歲月、光陰',
              jlpt: 'N3',
              lineId: 'A03',
              examples: [
                {
                  jp: '長い年月を経て、町の様子が大きく変わった。',
                  ruby: [{ t: '長', r: 'なが' }, { t: 'い' }, { t: '年月', r: 'としつき' }, { t: 'を' }, { t: '経', r: 'へ' }, { t: 'て、' }, { t: '町', r: 'まち' }, { t: 'の' }, { t: '様子', r: 'ようす' }, { t: 'が' }, { t: '大', r: 'おお' }, { t: 'きく' }, { t: '変', r: 'か' }, { t: 'わった。' }],
                  zh: '歷經漫長歲月，城鎮的面貌有了很大的變化。'
                }
              ]
            },
            {
              id: 'v-aog-06',
              word: '別れる',
              reading: 'わかれる',
              pos: '一段動詞',
              meaning: '分別、道別',
              jlpt: 'N4',
              lineId: 'A04',
              examples: [
                {
                  jp: '駅の改札口で友達と別れた。',
                  ruby: [{ t: '駅', r: 'えき' }, { t: 'の' }, { t: '改札口', r: 'かいさつぐち' }, { t: 'で' }, { t: '友達', r: 'ともだち' }, { t: 'と' }, { t: '別', r: 'わか' }, { t: 'れた。' }],
                  zh: '在車站剪票口和朋友道別了。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-aog-00',
              pattern: '古語形容詞「〜し」vs 現代「〜い」（尊し→尊い）',
              meaning: '文語終止形「〜し」＝現代い形容詞「〜い」',
              jlpt: 'N3',
              lineId: 'A01',
              explanation: '古語（文語）形容詞結句時使用終止形「〜し」，現代日語則統一變為「〜い」。例如：尊し（とうとし）→ 尊い（とうとい）、疾し（とし）→ 早い（はやい）、美し（うつくし）→ 美しい。現代日語中仍可在成語或新聞標題看到「良し（よし）」「無し（なし）」等殘留用法。',
              examples: [
                {
                  jp: '先生の恩はとても尊い。',
                  ruby: [{ t: '先生', r: 'せんせい' }, { t: 'の' }, { t: '恩', r: 'おん' }, { t: 'はとても' }, { t: '尊', r: 'とうと' }, { t: 'い。' }],
                  zh: '（現代語對應「尊し」）老師的恩情非常崇高。'
                },
                {
                  jp: '時間が経つのは本当に早い。',
                  ruby: [{ t: '時間', r: 'じかん' }, { t: 'が' }, { t: '経', r: 'た' }, { t: 'つのは' }, { t: '本当', r: 'ほんとう' }, { t: 'に' }, { t: '早', r: 'はや' }, { t: 'い。' }],
                  zh: '（現代語對應「いと疾し」）時間過得真的很快。'
                }
              ]
            },
            {
              id: 'g-aog-01',
              pattern: '動詞假定形＋ば（〜ば）',
              meaning: '「如果……的話／一……就……」',
              jlpt: 'N4',
              lineId: 'A01',
              explanation: '五段動詞將語尾改為え段＋ば（仰ぐ → 仰げば、思う → 思えば），表示條件或回想「一想起就覺得……」。',
              examples: [
                {
                  jp: 'よく考えれば、彼の言ったことは正しい。',
                  ruby: [{ t: 'よく' }, { t: '考', r: 'かんが' }, { t: 'えれば、' }, { t: '彼', r: 'かれ' }, { t: 'の' }, { t: '言', r: 'い' }, { t: 'ったことは' }, { t: '正', r: 'ただ' }, { t: 'しい。' }],
                  zh: '仔細一想，他說的話是對的。'
                }
              ]
            },
            {
              id: 'g-aog-02',
              pattern: '我が〜（わが〜）',
              meaning: '「我們的……、我的……（莊重語）」',
              jlpt: 'N2',
              lineId: 'A01',
              explanation: '較莊重或書面的「私の／私たちの」，常見於「我が国（我國）」、「我が家（我家）」、「我が社（敝公司）」。',
              examples: [
                {
                  jp: '旅行から帰ると、やはり我が家が一番落ち着く。',
                  ruby: [{ t: '旅行', r: 'りょこう' }, { t: 'から' }, { t: '帰', r: 'かえ' }, { t: 'ると、やはり' }, { t: '我', r: 'わ' }, { t: 'が' }, { t: '家', r: 'や' }, { t: 'が' }, { t: '一番', r: 'いちばん' }, { t: '落', r: 'お' }, { t: 'ち' }, { t: '着', r: 'つ' }, { t: 'く。' }],
                  zh: '旅行回來後，果然還是自己家最令人安心。'
                }
              ]
            },
            {
              id: 'g-aog-03',
              pattern: '名詞＋こそ（強烈強調）',
              meaning: '「正是……才……」',
              jlpt: 'N3',
              lineId: 'A04',
              explanation: '現代日語高頻強調助詞，特指「就是這個（不是別的）」，如「今こそ（正是現在）」、「こちらこそ（我才是）」。',
              examples: [
                {
                  jp: '今こそ新しいことに挑戦するチャンスだ。',
                  ruby: [{ t: '今', r: 'いま' }, { t: 'こそ' }, { t: '新', r: 'あたら' }, { t: 'しいことに' }, { t: '挑戦', r: 'ちょうせん' }, { t: 'するチャンスだ。' }],
                  zh: '現在正是挑戰新事物的好機會。'
                }
              ]
            }
          ],
          tasks: [
            '對照「標準日文」理解 1番 的文語詞彙與正確讀音',
            '完成本日 6 生字與 3 條文法卡片'
          ]
        },
        {
          day: 2,
          title: 'Day 2：第二段與古語動詞變化（6 生字・4 文法）',
          type: 'learn',
          targetLineIds: ['A05', 'A06', 'A07', 'A08'],
          vocab: [
            {
              id: 'v-aog-07',
              word: '互いに',
              reading: 'たがいに',
              pos: '副詞',
              meaning: '互相、彼此',
              jlpt: 'N3',
              lineId: 'A05',
              examples: [
                {
                  jp: '困ったときは互いに助け合いましょう。',
                  ruby: [{ t: '困', r: 'こま' }, { t: 'ったときは' }, { t: '互', r: 'たが' }, { t: 'いに' }, { t: '助', r: 'たす' }, { t: 'け' }, { t: '合', r: 'あ' }, { t: 'いましょう。' }],
                  zh: '遇到困難的時候彼此互相幫助吧。'
                }
              ]
            },
            {
              id: 'v-aog-08',
              word: '日頃',
              reading: 'ひごろ',
              pos: '名詞',
              meaning: '平時、平日',
              jlpt: 'N2',
              lineId: 'A05',
              examples: [
                {
                  jp: '日頃の練習の成果が出た。',
                  ruby: [{ t: '日頃', r: 'ひごろ' }, { t: 'の' }, { t: '練習', r: 'れんしゅう' }, { t: 'の' }, { t: '成果', r: 'せいか' }, { t: 'が' }, { t: '出', r: 'で' }, { t: 'た。' }],
                  zh: '平時練習的成果展現出來了。'
                }
              ]
            },
            {
              id: 'v-aog-09',
              word: '後',
              reading: 'のち',
              pos: '名詞',
              meaning: '之後、日後（較「あと」書面）',
              jlpt: 'N3',
              lineId: 'A06',
              examples: [
                {
                  jp: 'その出来事は後に大きなニュースになった。',
                  ruby: [{ t: 'その' }, { t: '出来事', r: 'できごと' }, { t: 'は' }, { t: '後', r: 'のち' }, { t: 'に' }, { t: '大', r: 'おお' }, { t: 'きなニュースになった。' }],
                  zh: '那件事日後成了大新聞。'
                }
              ]
            },
            {
              id: 'v-aog-10',
              word: '忘れる',
              reading: 'わすれる',
              pos: '一段動詞',
              meaning: '忘記',
              jlpt: 'N5',
              lineId: 'A06',
              examples: [
                {
                  jp: '傘を電車の中に忘れてしまった。',
                  ruby: [{ t: '傘', r: 'かさ' }, { t: 'を' }, { t: '電車', r: 'でんしゃ' }, { t: 'の' }, { t: '中', r: 'なか' }, { t: 'に' }, { t: '忘', r: 'わす' }, { t: 'れてしまった。' }],
                  zh: '不小心把雨傘忘在電車裡了。'
                }
              ]
            },
            {
              id: 'v-aog-11',
              word: '名を上げる',
              reading: 'なをあげる',
              pos: '慣用語',
              meaning: '揚名、出名',
              jlpt: 'N2',
              lineId: 'A07',
              examples: [
                {
                  jp: '彼は国際大会で優勝して名を上げた。',
                  ruby: [{ t: '彼', r: 'かれ' }, { t: 'は' }, { t: '国際大会', r: 'こくさいたいかい' }, { t: 'で' }, { t: '優勝', r: 'ゆうしょう' }, { t: 'して' }, { t: '名', r: 'な' }, { t: 'を' }, { t: '上', r: 'あ' }, { t: 'げた。' }],
                  zh: '他在國際大賽奪冠而聲名大噪。'
                }
              ]
            },
            {
              id: 'v-aog-12',
              word: '励む',
              reading: 'はげむ',
              pos: '五段動詞',
              meaning: '努力、勤奮投入',
              jlpt: 'N2',
              lineId: 'A07',
              examples: [
                {
                  jp: '毎日日本語の勉強に励んでいる。',
                  ruby: [{ t: '毎日', r: 'まいにち' }, { t: '日本語', r: 'にほんご' }, { t: 'の' }, { t: '勉強', r: 'べんきょう' }, { t: 'に' }, { t: '励', r: 'はげ' }, { t: 'んでいる。' }],
                  zh: '每天都勤奮投入日文學習。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-aog-03b',
              pattern: '古語動詞變化 vs 現代語（睦みし・別るる・忘るな）',
              meaning: '古語過去「〜し」＝「〜た」／古語「〜るる」＝「〜れる」',
              jlpt: 'N3',
              lineId: 'A05',
              explanation: '本段出現三個經典古語差異：①「睦みし」的「し」是古語過去助動詞「き」的連體形，現代說「睦んだ（仲良くした）」；②「別るる」是古語下二段動詞連體形，現代一段動詞為「別れる」；③「忘るな」在現代日語為「忘れるな（不要忘記）」。',
              examples: [
                {
                  jp: '別れた後も、どうか忘れないでください。',
                  ruby: [{ t: '別', r: 'わか' }, { t: 'れた' }, { t: '後', r: 'あと' }, { t: 'も、どうか' }, { t: '忘', r: 'わす' }, { t: 'れないでください。' }],
                  zh: '（現代語對應「別るる後にもやよ忘るな」）分別之後也請千萬不要忘記。'
                }
              ]
            },
            {
              id: 'g-aog-04',
              pattern: '動詞＋後にも（〜の後でも）',
              meaning: '「即使在……之後也」',
              jlpt: 'N3',
              lineId: 'A06',
              explanation: '表示在某個時間點或事件結束之後，某種心情或約定依然延續不變。',
              examples: [
                {
                  jp: '卒業した後にも、みんなで集まろうね。',
                  ruby: [{ t: '卒業', r: 'そつぎょう' }, { t: 'した' }, { t: '後', r: 'あと' }, { t: 'にも、みんなで' }, { t: '集', r: 'あつ' }, { t: 'まろうね。' }],
                  zh: '畢業之後大家也要聚一聚喔。'
                }
              ]
            },
            {
              id: 'g-aog-05',
              pattern: '動詞命令形＋よ（激勵與勉勵）',
              meaning: '「……吧！（奮發／號召）」',
              jlpt: 'N3',
              lineId: 'A07',
              explanation: '五段動詞語尾改為え段（励む → 励め）加「よ」，在歌謠、演說或加油標語中用來鼓舞人心。',
              examples: [
                {
                  jp: '諦めずに最後まで進めよ！',
                  ruby: [{ t: '諦', r: 'あきら' }, { t: 'めずに' }, { t: '最後', r: 'さいご' }, { t: 'まで' }, { t: '進', r: 'すす' }, { t: 'めよ！' }],
                  zh: '不要放棄，堅持前進到最後吧！'
                }
              ]
            },
            {
              id: 'g-aog-06',
              pattern: 'A を B、C を D（對偶並列）',
              meaning: '「立身並揚名（韻律並列）」',
              jlpt: 'N3',
              lineId: 'A07',
              explanation: '利用動詞連用形「身を立て、名を上げ」構成對仗節奏，是書面語與演講詞常見的修辭結構。',
              examples: [
                {
                  jp: '力を合わせ、目標を達成しよう。',
                  ruby: [{ t: '力', r: 'ちから' }, { t: 'を' }, { t: '合', r: 'あ' }, { t: 'わせ、' }, { t: '目標', r: 'もくひょう' }, { t: 'を' }, { t: '達成', r: 'たっせい' }, { t: 'しよう。' }],
                  zh: '齊心協力，達成目標吧。'
                }
              ]
            }
          ],
          tasks: [
            '精讀 2番 歌詞，學習「互いに」「日頃」「励む」等實用書面詞',
            '完成本日 6 生字與 3 條文法卡片'
          ]
        },
        {
          day: 3,
          title: 'Day 3：第三段與蛍雪典故（6 生字・3 文法）',
          type: 'learn',
          targetLineIds: ['A09', 'A10', 'A11', 'A12'],
          vocab: [
            {
              id: 'v-aog-13',
              word: '朝夕',
              reading: 'あさゆう',
              pos: '名詞',
              meaning: '早晚、朝夕',
              jlpt: 'N3',
              lineId: 'A09',
              examples: [
                {
                  jp: '秋になって、朝夕は少し涼しくなった。',
                  ruby: [{ t: '秋', r: 'あき' }, { t: 'になって、' }, { t: '朝夕', r: 'あさゆう' }, { t: 'は' }, { t: '少', r: 'すこ' }, { t: 'し' }, { t: '涼', r: 'すず' }, { t: 'しくなった。' }],
                  zh: '到了秋天，早晚變得有點涼爽了。'
                }
              ]
            },
            {
              id: 'v-aog-14',
              word: '慣れる',
              reading: 'なれる',
              pos: '一段動詞',
              meaning: '習慣、熟悉',
              jlpt: 'N4',
              lineId: 'A09',
              lyricNote: '歌詞寫作「馴れにし（熟悉親近的）」。',
              examples: [
                {
                  jp: '新しい仕事にも少しずつ慣れてきた。',
                  ruby: [{ t: '新', r: 'あたら' }, { t: 'しい' }, { t: '仕事', r: 'しごと' }, { t: 'にも' }, { t: '少', r: 'すこ' }, { t: 'しずつ' }, { t: '慣', r: 'な' }, { t: 'れてきた。' }],
                  zh: '對新工作也漸漸習慣起來了。'
                }
              ]
            },
            {
              id: 'v-aog-15',
              word: '学び',
              reading: 'まなび',
              pos: '名詞',
              meaning: '學習、學問',
              jlpt: 'N3',
              lineId: 'A09',
              examples: [
                {
                  jp: '今回の経験は大きな学びになった。',
                  ruby: [{ t: '今回', r: 'こんかい' }, { t: 'の' }, { t: '経験', r: 'けいけん' }, { t: 'は' }, { t: '大', r: 'おお' }, { t: 'きな' }, { t: '学', r: 'まな' }, { t: 'びになった。' }],
                  zh: '這次的經驗成了一次很大的收穫。'
                }
              ]
            },
            {
              id: 'v-aog-16',
              word: '蛍',
              reading: 'ほたる',
              pos: '名詞',
              meaning: '螢火蟲',
              jlpt: 'N2',
              lineId: 'A10',
              examples: [
                {
                  jp: '夏の夜、川の近くで蛍の光を見た。',
                  ruby: [{ t: '夏', r: 'なつ' }, { t: 'の' }, { t: '夜', r: 'よる' }, { t: '、' }, { t: '川', r: 'かわ' }, { t: 'の' }, { t: '近', r: 'ちか' }, { t: 'くで' }, { t: '蛍', r: 'ほたる' }, { t: 'の' }, { t: '光', r: 'ひかり' }, { t: 'を' }, { t: '見', r: 'み' }, { t: 'た。' }],
                  zh: '夏夜裡，在河邊看到了螢火蟲的光芒。'
                }
              ]
            },
            {
              id: 'v-aog-17',
              word: '灯火',
              reading: 'ともしび',
              pos: '名詞',
              meaning: '燈火、微光',
              jlpt: 'N1',
              lineId: 'A10',
              examples: [
                {
                  jp: '遠くに町の灯火が見える。',
                  ruby: [{ t: '遠', r: 'とお' }, { t: 'くに' }, { t: '町', r: 'まち' }, { t: 'の' }, { t: '灯火', r: 'ともしび' }, { t: 'が' }, { t: '見', r: 'み' }, { t: 'える。' }],
                  zh: '遠處看得到城鎮的燈火。'
                }
              ]
            },
            {
              id: 'v-aog-18',
              word: '積む',
              reading: 'つむ',
              pos: '五段動詞',
              meaning: '堆積、累積（經驗）',
              jlpt: 'N3',
              lineId: 'A10',
              examples: [
                {
                  jp: '若いときにいろいろな経験を積むといい。',
                  ruby: [{ t: '若', r: 'わか' }, { t: 'いときにいろいろな' }, { t: '経験', r: 'けいけん' }, { t: 'を' }, { t: '積', r: 'つ' }, { t: 'むといい。' }],
                  zh: '年輕時多累積各種經驗很好。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-aog-07',
              pattern: '古語「〜ぞなき」vs 現代「〜がない」（忘るる間ぞなき）',
              meaning: '「連……的空檔都沒有（強調否定）」',
              jlpt: 'N3',
              lineId: 'A11',
              explanation: '古語「ぞ」是強調助詞，受其影響句尾形容詞「なし」變為連體形「なき」（稱為「係結」）；對應現代日語就是「忘れる間（ま）がない」。日常也常說「休む間もない（連休息的空檔都沒有）」。',
              examples: [
                {
                  jp: '今日は忙しくて、昼ごはんを食べる間もなかった。',
                  ruby: [{ t: '今日', r: 'きょう' }, { t: 'は' }, { t: '忙', r: 'いそが' }, { t: 'しくて、' }, { t: '昼', r: 'ひる' }, { t: 'ごはんを' }, { t: '食', r: 'た' }, { t: 'べる' }, { t: '間', r: 'ま' }, { t: 'もなかった。' }],
                  zh: '今天太忙了，連吃午飯的空檔都沒有。'
                }
              ]
            },
            {
              id: 'g-aog-08',
              pattern: 'ゆく＋時間名詞（過ぎゆく〜）',
              meaning: '「流逝的……（書面語）」',
              jlpt: 'N3',
              lineId: 'A11',
              explanation: '「ゆく（行く）」用來修飾「年月、春、夏」等時間名詞時，帶有「漸漸離去、流逝」的抒情意味。',
              examples: [
                {
                  jp: '過ぎゆく季節を惜しみながら歩いた。',
                  ruby: [{ t: '過', r: 'す' }, { t: 'ぎゆく' }, { t: '季節', r: 'きせつ' }, { t: 'を' }, { t: '惜', r: 'お' }, { t: 'しみながら' }, { t: '歩', r: 'ある' }, { t: 'いた。' }],
                  zh: '一邊惋惜流逝的季節一邊散步。'
                }
              ]
            },
            {
              id: 'g-aog-09',
              pattern: '動詞ます形名詞化（学び・教え）',
              meaning: '將動詞轉為抽象名詞',
              jlpt: 'N4',
              lineId: 'A09',
              explanation: '日文常把動詞ます形去掉ます直接當名詞使用：学ぶ → 学び（學習）、教える → 教え（教誨）、別れる → 別れ（道別）。',
              examples: [
                {
                  jp: '新しい出会いと別れを繰り返して成長する。',
                  ruby: [{ t: '新', r: 'あたら' }, { t: 'しい' }, { t: '出会', r: 'であ' }, { t: 'いと' }, { t: '別', r: 'わか' }, { t: 'れを' }, { t: '繰', r: 'く' }, { t: 'り' }, { t: '返', r: 'かえ' }, { t: 'して' }, { t: '成長', r: 'せいちょう' }, { t: 'する。' }],
                  zh: '反覆經歷新的相遇與離別而成長。'
                }
              ]
            }
          ],
          tasks: [
            '精讀 3番 歌詞與「蛍雪」意象',
            '完成本日 6 生字與 3 條文法卡片'
          ]
        },
        {
          day: 4,
          title: 'Day 4：文語與現代語對照跟讀',
          type: 'practice',
          targetLineIds: ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11', 'A12'],
          vocab: [],
          grammar: [],
          tasks: [
            '開啟「標準日文對照」與「單句自動停」，逐句以 0.75x 跟讀全曲',
            '複習前三天標記「待複習」的單字'
          ]
        },
        {
          day: 5,
          title: 'Day 5：全曲總複習與每週單字挑戰',
          type: 'weekly_challenge',
          targetLineIds: ['A01', 'A02', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11', 'A12'],
          vocab: [],
          grammar: [],
          tasks: [
            '嘗試不看翻譯朗讀全曲 3 段歌詞',
            '完成本曲單字配對挑戰與例句填空'
          ]
        }
      ]
    }
  ];

  /* ------------------------------------------------------------------------
     空白 JSON 範本產生器（下載後可直接貼給 AI 轉成同格式歌曲檔）
     ------------------------------------------------------------------------ */
  function createBlankTemplate() {
    return {
      _aiPromptHint: '請幫我把以下日文歌曲轉換成完全符合此 JSON 結構的繁體中文學習檔（台灣用語、不需羅馬拼音）。排課請採「7 天均衡制」：Day 1～5 為 type: "learn"（將全曲歌詞依自然樂段均分，每天約 4～7 句，過短的和聲或 Oh 請併入主樂句；每個 learn 日必須提供 5～8 個生字與 3～5 條文法，並為每個生字與文法附帶 1～2 句日常實用日文例句，含 ruby 振假名與 zh 翻譯；文言／書面用法請附現代口語對照）、Day 6 為 type: "practice"（不要塞全曲，僅從全曲精選 8～10 句關鍵難句與副歌做慢速跟讀，vocab 與 grammar 留空陣列）、Day 7 為 type: "weekly_challenge"（targetLineIds 列全曲所有句 ID，vocab 與 grammar 留空陣列）。每句歌詞皆須提供準確的 ruby 振假名、zh 翻譯、ttsText 假名朗讀稿（避免特殊漢字讀音誤讀），以及 breakdown: { vocab: [...], grammar: [...] } 逐句單字與文法完整拆解（列出該句所有實詞單字與關鍵文法，供點擊展開閱讀）。',
      schemaVersion: '1.2',
      id: 'local-my-song-01',
      sourceType: 'local_import',
      title: '請填入日文歌名',
      titleReading: 'ひらがなよみ',
      titleZh: '中文譯名',
      artist: '歌手名',
      lyricist: '作詞者',
      composer: '作曲者',
      difficulty: 'N4-N3',
      totalDays: 7,
      youtubeVideoId: '填入YouTube網址v=後面的11碼ID（可留空之後再貼）',
      youtubeSearchQuery: '歌名 歌手 公式',
      tags: ['J-POP', '本機匯入'],
      lyrics: [
        {
          id: 'L01',
          section: 'Aメロ',
          day: 1,
          startSec: 10,
          endSec: 18,
          text: 'ここに日本語の歌詞を入れる',
          ttsText: 'ここににほんごのかしをいれる',
          ruby: [
            { t: 'ここに' },
            { t: '日本語', r: 'にほんご' },
            { t: 'の' },
            { t: '歌詞', r: 'かし' },
            { t: 'を' },
            { t: '入', r: 'い' },
            { t: 'れる' }
          ],
          zh: '這裡填入繁體中文歌詞翻譯',
          standardJp: '（選填）若歌詞有倒裝、省略或口語縮約，填入標準日文說法',
          note: '（選填）補充說明歌詞語氣或文化背景',
          breakdown: {
            vocab: [
              { word: '日本語', reading: 'にほんご', pos: '名詞', jlpt: 'N5', meaning: '日語' },
              { word: '歌詞', reading: 'かし', pos: '名詞', jlpt: 'N3', meaning: '歌詞' },
              { word: '入れる', reading: 'いれる', pos: '一段動詞', jlpt: 'N5', meaning: '放入、填入' }
            ],
            grammar: [
              { pattern: '名詞＋を＋動詞', jlpt: 'N5', meaning: '提示動作受詞', explanation: '「歌詞を入れる」意為「填入歌詞」。' }
            ]
          }
        }
      ],
      days: [
        {
          day: 1,
          title: 'Day 1：Aメロ精讀（5～8 生字・3～5 文法）',
          type: 'learn',
          targetLineIds: ['L01'],
          vocab: [
            {
              id: 'v-custom-01',
              word: '歌詞',
              reading: 'かし',
              pos: '名詞',
              meaning: '歌詞',
              jlpt: 'N3',
              lineId: 'L01',
              lyricNote: '（選填）歌詞中的特殊用法或讀法',
              examples: [
                {
                  jp: 'この曲の歌詞はとても感動的だ。',
                  ruby: [
                    { t: 'この' },
                    { t: '曲', r: 'きょく' },
                    { t: 'の' },
                    { t: '歌詞', r: 'かし' },
                    { t: 'はとても' },
                    { t: '感動的', r: 'かんどうてき' },
                    { t: 'だ。' }
                  ],
                  zh: '這首歌的歌詞非常感人。'
                }
              ]
            }
          ],
          grammar: [
            {
              id: 'g-custom-01',
              pattern: '〜を入れる',
              meaning: '放入……',
              jlpt: 'N5',
              lineId: 'L01',
              explanation: '這裡填寫文法解說，可補充歌詞口語與日常用法的差異。',
              examples: [
                {
                  jp: 'コーヒーに砂糖を入れますか。',
                  ruby: [
                    { t: 'コーヒーに' },
                    { t: '砂糖', r: 'さとう' },
                    { t: 'を' },
                    { t: '入', r: 'い' },
                    { t: 'れますか。' }
                  ],
                  zh: '咖啡要加糖嗎？'
                }
              ]
            }
          ],
          tasks: [
            '聽完本日段落 2 次（0.85x 與 1.0x）',
            '學習本日 5～8 個生字與 3～5 條文法並朗讀例句'
          ]
        },
        {
          day: 2,
          title: 'Day 2：慢速跟讀與聽力拆解',
          type: 'practice',
          targetLineIds: ['L01'],
          vocab: [],
          grammar: [],
          tasks: [
            '開啟「單句自動停」，以 0.75x → 1.0x 逐句跟讀',
            '複習標記為「待複習」的單字'
          ]
        },
        {
          day: 3,
          title: 'Day 3：全曲跟唱與單字配對挑戰',
          type: 'weekly_challenge',
          targetLineIds: ['L01'],
          vocab: [],
          grammar: [],
          tasks: [
            '關閉中文翻譯跟唱全曲',
            '完成每週單字配對挑戰'
          ]
        }
      ]
    };
  }

  global.SongsData = {
    BUILTIN_SONGS: BUILTIN_SONGS,
    createBlankTemplate: createBlankTemplate
  };
})(window);

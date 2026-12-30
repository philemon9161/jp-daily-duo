/* ==========================================================================
   日々日本語・歌謠日語 (songs_challenge.js)
   每週挑戰引擎：
   1. 單字配對挑戰（Matching Game）：計時、Combo 連擊、錯題自動加入待複習
   2. 例句填空挑戰（Context Quiz）：從單字例句挖空四選一，強化語境記憶
   3. 文法挑戰（Grammar Quiz）：依文法句型與日常例句四選一，作答後朗讀並顯示接續與解析
   ========================================================================== */

(function (global) {
  'use strict';

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function matchesLevelFilter(jlptStr, levelFilter) {
    if (!levelFilter || levelFilter === 'all') return true;
    const raw = String(jlptStr || '').toUpperCase();
    if (!raw) return false;
    if (levelFilter === 'beginner') return raw.indexOf('N5') >= 0;
    if (levelFilter === 'intermediate') return raw.indexOf('N5') >= 0 || raw.indexOf('N4') >= 0;
    if (levelFilter === 'advanced') return raw.indexOf('N4') >= 0 || raw.indexOf('N3') >= 0 || raw.indexOf('N2') >= 0 || raw.indexOf('古') >= 0;
    return true;
  }

  function collectVocabPool(songs, progressMap, scope, currentSongId, levelFilter) {
    const pool = [];
    const seenIds = {};
    const seenWords = {};
    const lvl = levelFilter || 'all';

    const pushItem = function (song, v, fallbackId, lineId) {
      const vid = v.vocabId || v.id || fallbackId;
      if (scope === 'review') {
        const prog = progressMap[song.id] || { reviewVocabIds: [] };
        const reviewIds = Array.isArray(prog.reviewVocabIds) ? prog.reviewVocabIds : [];
        if (reviewIds.indexOf(vid) < 0) return;
      } else if (!matchesLevelFilter(v.jlpt, lvl)) {
        return;
      }
      if (seenIds[vid] || (v.word && seenWords[song.id + '|' + v.word])) return;
      seenIds[vid] = true;
      if (v.word) seenWords[song.id + '|' + v.word] = true;
      pool.push({
        id: vid,
        word: v.word,
        reading: v.reading || '',
        pos: v.pos || '',
        jlpt: v.jlpt || '',
        meaning: v.meaning || '',
        lyricNote: v.lyricNote || v.note || '',
        lineId: v.lineId || lineId || '',
        examples: Array.isArray(v.examples) ? v.examples : [],
        songId: song.id,
        songTitle: song.title
      });
    };

    songs.forEach(function (song) {
      if (scope === 'current' && song.id !== currentSongId) return;
      // 1. 優先收錄每日精選單字（含三級獨立精選，附日常例句供例句填空測驗使用）
      (song.days || []).forEach(function (d) {
        if (lvl !== 'all' && d.vocabByLevel && Array.isArray(d.vocabByLevel[lvl])) {
          d.vocabByLevel[lvl].forEach(function (v, vi) {
            pushItem(song, v, song.id + '-v-' + d.day + '-' + lvl + '-' + vi, v.lineId);
          });
        }
        (d.vocab || []).forEach(function (v, vi) {
          pushItem(song, v, song.id + '-v-' + d.day + '-' + vi, v.lineId);
        });
        if (lvl === 'all' && d.vocabByLevel && typeof d.vocabByLevel === 'object') {
          ['beginner', 'intermediate', 'advanced'].forEach(function (tierKey) {
            (d.vocabByLevel[tierKey] || []).forEach(function (v, vi) {
              pushItem(song, v, song.id + '-v-' + d.day + '-' + tierKey + '-' + vi, v.lineId);
            });
          });
        }
      });
      // 2. 合併整首歌歌詞解析（breakdown.vocab）全部單字，維持整首歌詞庫
      (song.lyrics || []).forEach(function (line) {
        const bdVocab = (line.breakdown && Array.isArray(line.breakdown.vocab)) ? line.breakdown.vocab : [];
        bdVocab.forEach(function (v, vi) {
          pushItem(song, v, song.id + '-bd-' + line.id + '-' + (vi + 1), line.id);
        });
      });
    });
    return pool;
  }

  /* ------------------------------------------------------------------------
     1. 單字配對挑戰（Matching Game：每輪 15 組、分 3 批 × 每批 5 組、局部更新零延遲）
     ------------------------------------------------------------------------ */
  function startMatchingGame(container, opts) {
    const pool = opts.pool || [];
    const showReading = opts.showReading !== false;
    const onFinish = opts.onFinish || function () {};
    const onWrongVocab = opts.onWrongVocab || function () {};

    if (pool.length < 2) {
      container.innerHTML =
        '<div class="empty-card">' +
          '<p>目前範圍內的單字不足 2 個，無法啟動配對挑戰。</p>' +
          '<p class="muted">請切換為「全部歌曲」或先標記幾個待複習單字。</p>' +
        '</div>';
      return { destroy: function () {} };
    }

    const roundSize = Math.min(15, pool.length);
    const batchSize = 5;
    const items = shuffle(pool).slice(0, roundSize);
    const batches = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }

    // 開局立即在背景預載本輪 15 個單字的音檔，點擊時 0ms 發音
    if (global.SongsPlayer && typeof global.SongsPlayer.preloadAudioKeys === 'function') {
      global.SongsPlayer.preloadAudioKeys(items.map(function (x) { return x.reading || x.word; }));
    }

    let batchIdx = 0;
    let selectedLeft = null;
    let selectedRight = null;
    let matchedInBatch = {};
    let totalMatched = 0;
    let attempts = 0;
    let correctCount = 0;
    let combo = 0;
    let maxCombo = 0;
    let wrongIds = {};
    let startTime = Date.now();
    let timerId = null;
    let batchAdvanceTimer = null;

    function updateHud() {
      const progEl = container.querySelector('#match-progress');
      const comboEl = container.querySelector('#match-combo');
      const batchEl = container.querySelector('#match-batch-label');
      if (progEl) progEl.textContent = totalMatched + ' / ' + roundSize;
      if (comboEl) comboEl.textContent = String(combo);
      if (batchEl) batchEl.textContent = '第 ' + (batchIdx + 1) + ' / ' + batches.length + ' 批';
    }

    function renderBatch() {
      const currentItems = batches[batchIdx] || [];
      const leftCards = shuffle(currentItems);
      const rightCards = shuffle(currentItems);
      const itemMap = {};
      currentItems.forEach(function (it) { itemMap[it.id] = it; });

      selectedLeft = null;
      selectedRight = null;
      matchedInBatch = {};

      const elapsedSec = Math.floor((Date.now() - startTime) / 1000);
      let html =
        '<div class="challenge-hud">' +
          '<span>配對進度：<strong id="match-progress">' + totalMatched + ' / ' + roundSize + '</strong></span>' +
          (batches.length > 1
            ? '<span class="challenge-batch-pill" id="match-batch-label">第 ' + (batchIdx + 1) + ' / ' + batches.length + ' 批</span>'
            : '') +
          '<span>連擊 Combo：<strong id="match-combo">' + combo + '</strong></span>' +
          '<span>耗時：<strong id="match-timer">' + elapsedSec + 's</strong></span>' +
        '</div>' +
        '<div class="match-board">' +
          '<div class="match-col" aria-label="日文單字">';

      leftCards.forEach(function (item) {
        html +=
          '<button type="button" class="match-card" data-side="left" data-id="' + escapeHtml(item.id) + '">' +
            '<span class="match-word">' + escapeHtml(item.word) + '</span>' +
            (showReading && item.reading ? '<span class="match-reading">' + escapeHtml(item.reading) + '</span>' : '') +
          '</button>';
      });

      html += '</div><div class="match-col" aria-label="中文意思">';

      rightCards.forEach(function (item) {
        html +=
          '<button type="button" class="match-card match-card-zh" data-side="right" data-id="' + escapeHtml(item.id) + '">' +
            '<span>' + escapeHtml(item.meaning) + '</span>' +
            '<span class="match-song-tag">' + escapeHtml(item.songTitle) + '</span>' +
          '</button>';
      });

      html += '</div></div>';
      container.innerHTML = html;

      const leftEls = {};
      const rightEls = {};
      container.querySelectorAll('.match-card').forEach(function (btn) {
        const side = btn.getAttribute('data-side');
        const id = btn.getAttribute('data-id');
        if (side === 'left') leftEls[id] = btn;
        else rightEls[id] = btn;

        btn.addEventListener('click', function () {
          if (matchedInBatch[id]) return;

          if (side === 'left') {
            if (selectedLeft === id) {
              btn.classList.remove('is-selected');
              selectedLeft = null;
              return;
            }
            const found = itemMap[id];
            if (found && global.SongsPlayer) {
              global.SongsPlayer.speakJa(found.reading || found.word, 1.0);
            }
            if (selectedLeft && leftEls[selectedLeft]) {
              leftEls[selectedLeft].classList.remove('is-selected');
            }
            selectedLeft = id;
            btn.classList.add('is-selected');
          } else {
            if (selectedRight === id) {
              btn.classList.remove('is-selected');
              selectedRight = null;
              return;
            }
            if (selectedRight && rightEls[selectedRight]) {
              rightEls[selectedRight].classList.remove('is-selected');
            }
            selectedRight = id;
            btn.classList.add('is-selected');
          }

          if (selectedLeft && selectedRight) {
            attempts++;
            const lid = selectedLeft;
            const rid = selectedRight;
            const lBtn = leftEls[lid];
            const rBtn = rightEls[rid];
            selectedLeft = null;
            selectedRight = null;

            if (lid === rid) {
              matchedInBatch[lid] = true;
              totalMatched++;
              correctCount++;
              combo++;
              if (combo > maxCombo) maxCombo = combo;
              if (lBtn) {
                lBtn.classList.remove('is-selected', 'is-wrong');
                lBtn.classList.add('is-matched');
                lBtn.disabled = true;
              }
              if (rBtn) {
                rBtn.classList.remove('is-selected', 'is-wrong');
                rBtn.classList.add('is-matched');
                rBtn.disabled = true;
              }
              updateHud();

              if (Object.keys(matchedInBatch).length === currentItems.length) {
                if (batchIdx + 1 < batches.length) {
                  batchIdx++;
                  batchAdvanceTimer = setTimeout(function () {
                    batchAdvanceTimer = null;
                    renderBatch();
                  }, 180);
                } else {
                  finishGame();
                }
              }
            } else {
              combo = 0;
              updateHud();
              const wrongItem = itemMap[lid];
              if (wrongItem) {
                wrongIds[wrongItem.id] = true;
                onWrongVocab(wrongItem);
              }
              if (lBtn) {
                lBtn.classList.remove('is-selected');
                lBtn.classList.add('is-wrong');
              }
              if (rBtn) {
                rBtn.classList.remove('is-selected');
                rBtn.classList.add('is-wrong');
              }
              setTimeout(function () {
                if (lBtn) lBtn.classList.remove('is-wrong');
                if (rBtn) rBtn.classList.remove('is-wrong');
              }, 220);
            }
          }
        });
      });
    }

    function finishGame() {
      if (timerId) clearInterval(timerId);
      if (batchAdvanceTimer) clearTimeout(batchAdvanceTimer);
      const durationSec = Math.max(1, Math.round((Date.now() - startTime) / 1000));
      const accuracy = attempts > 0 ? Math.round((correctCount / attempts) * 100) : 100;
      const wrongList = Object.keys(wrongIds);

      container.innerHTML =
        '<div class="result-sheet">' +
          '<div class="result-stamp">済</div>' +
          '<h3>單字配對挑戰完成！</h3>' +
          '<div class="result-metrics">' +
            '<div><span class="metric-label">配對組數</span><strong class="metric-val">' + roundSize + ' 組</strong></div>' +
            '<div><span class="metric-label">正確率</span><strong class="metric-val">' + accuracy + '%</strong></div>' +
            '<div><span class="metric-label">耗時</span><strong class="metric-val">' + durationSec + ' 秒</strong></div>' +
            '<div><span class="metric-label">最高連擊</span><strong class="metric-val">' + maxCombo + '</strong></div>' +
          '</div>' +
          (wrongList.length > 0
            ? '<p class="result-note">有 ' + wrongList.length + ' 個單字已自動加入「待複習」，下次挑戰可優先加強。</p>'
            : '<p class="result-note">全對過關！所有單字都精準配對成功。</p>') +
          '<button type="button" id="btn-replay-challenge" class="btn-primary">再挑戰一輪</button>' +
        '</div>';

      const replayBtn = container.querySelector('#btn-replay-challenge');
      if (replayBtn) {
        replayBtn.addEventListener('click', function () {
          startMatchingGame(container, opts);
        });
      }

      onFinish({
        mode: 'matching',
        scope: opts.scope || 'all',
        totalPairs: roundSize,
        accuracy: accuracy,
        durationSec: durationSec,
        maxCombo: maxCombo,
        wrongVocabIds: wrongList
      });
    }

    timerId = setInterval(function () {
      const el = document.getElementById('match-timer');
      if (el) el.textContent = Math.floor((Date.now() - startTime) / 1000) + 's';
    }, 1000);

    renderBatch();

    return {
      destroy: function () {
        if (timerId) clearInterval(timerId);
        if (batchAdvanceTimer) clearTimeout(batchAdvanceTimer);
      }
    };
  }

  /* ------------------------------------------------------------------------
     2. 例句填空挑戰（Context Quiz）
     ------------------------------------------------------------------------ */
  function startContextQuiz(container, opts) {
    const pool = (opts.pool || []).filter(function (v) {
      return Array.isArray(v.examples) && v.examples.length > 0 && v.examples[0].jp;
    });
    const onFinish = opts.onFinish || function () {};
    const onWrongVocab = opts.onWrongVocab || function () {};

    if (pool.length < 4) {
      container.innerHTML =
        '<div class="empty-card">' +
          '<p>目前範圍內附有例句的單字不足 4 個，無法產生四選一測驗。</p>' +
          '<p class="muted">請切換為「全部歌曲」進行例句填空挑戰。</p>' +
        '</div>';
      return { destroy: function () {} };
    }

    const questions = shuffle(pool).slice(0, Math.min(6, pool.length)).map(function (target) {
      const ex = target.examples[0];
      const distractors = shuffle(pool.filter(function (x) { return x.id !== target.id; })).slice(0, 3);
      const options = shuffle([target].concat(distractors));
      let masked = ex.jp;
      if (masked.indexOf(target.word) >= 0) {
        masked = masked.replace(target.word, '（　　　）');
      } else if (target.reading && masked.indexOf(target.reading) >= 0) {
        masked = masked.replace(target.reading, '（　　　）');
      } else {
        masked = '（　　　） ← ' + target.meaning + ' ｜ ' + ex.jp;
      }
      return {
        target: target,
        example: ex,
        maskedJp: masked,
        options: options
      };
    });

    let idx = 0;
    let score = 0;
    let answered = false;
    let wrongIds = [];
    const startTime = Date.now();

    function renderQuestion() {
      const q = questions[idx];
      answered = false;
      let html =
        '<div class="challenge-hud">' +
          '<span>例句填空：<strong>' + (idx + 1) + ' / ' + questions.length + '</strong></span>' +
          '<span>目前答對：<strong>' + score + '</strong></span>' +
        '</div>' +
        '<div class="quiz-card">' +
          '<p class="quiz-prompt-jp">' + escapeHtml(q.maskedJp) + '</p>' +
          '<p class="quiz-prompt-zh">' + escapeHtml(q.example.zh || '') + '</p>' +
          '<div class="quiz-options">';

      q.options.forEach(function (opt) {
        html +=
          '<button type="button" class="quiz-opt-btn" data-id="' + escapeHtml(opt.id) + '">' +
            '<span class="quiz-opt-word">' + escapeHtml(opt.word) + '</span>' +
            (opt.reading ? '<span class="quiz-opt-read">' + escapeHtml(opt.reading) + '</span>' : '') +
          '</button>';
      });

      html += '</div><div id="quiz-feedback" class="quiz-feedback is-hidden"></div></div>';
      container.innerHTML = html;

      container.querySelectorAll('.quiz-opt-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (answered) return;
          answered = true;
          const chosenId = btn.getAttribute('data-id');
          const isCorrect = chosenId === q.target.id;

          container.querySelectorAll('.quiz-opt-btn').forEach(function (b) {
            const bid = b.getAttribute('data-id');
            b.disabled = true;
            if (bid === q.target.id) b.classList.add('is-correct');
            else if (bid === chosenId) b.classList.add('is-wrong');
          });

          if (isCorrect) {
            score++;
          } else {
            wrongIds.push(q.target.id);
            onWrongVocab(q.target);
          }

          if (global.SongsPlayer) {
            global.SongsPlayer.speakJa(q.example.jp, 0.95);
          }

          const fb = container.querySelector('#quiz-feedback');
          if (fb) {
            fb.classList.remove('is-hidden');
            fb.innerHTML =
              '<p><strong>' + (isCorrect ? '答對了！' : '正確答案：' + escapeHtml(q.target.word) + '（' + escapeHtml(q.target.meaning) + '）') + '</strong></p>' +
              '<p class="muted">' + escapeHtml(q.example.jp) + '</p>' +
              '<button type="button" id="btn-next-q" class="btn-primary">' +
                (idx + 1 < questions.length ? '下一題' : '查看成績') +
              '</button>';
            fb.querySelector('#btn-next-q').addEventListener('click', function () {
              idx++;
              if (idx < questions.length) renderQuestion();
              else finishQuiz();
            });
          }
        });
      });
    }

    function finishQuiz() {
      const durationSec = Math.max(1, Math.round((Date.now() - startTime) / 1000));
      const accuracy = Math.round((score / questions.length) * 100);
      container.innerHTML =
        '<div class="result-sheet">' +
          '<div class="result-stamp">済</div>' +
          '<h3>例句填空挑戰完成！</h3>' +
          '<div class="result-metrics">' +
            '<div><span class="metric-label">正確率</span><strong class="metric-val">' + accuracy + '%</strong></div>' +
            '<div><span class="metric-label">答對題數</span><strong class="metric-val">' + score + ' / ' + questions.length + '</strong></div>' +
            '<div><span class="metric-label">耗時</span><strong class="metric-val">' + durationSec + ' 秒</strong></div>' +
          '</div>' +
          '<button type="button" id="btn-replay-quiz" class="btn-primary">再測驗一次</button>' +
        '</div>';

      const btn = container.querySelector('#btn-replay-quiz');
      if (btn) btn.addEventListener('click', function () { startContextQuiz(container, opts); });

      onFinish({
        mode: 'context_quiz',
        scope: opts.scope || 'all',
        totalPairs: questions.length,
        accuracy: accuracy,
        durationSec: durationSec,
        wrongVocabIds: wrongIds
      });
    }

    renderQuestion();
    return { destroy: function () {} };
  }

  function renderRubyHtml(rubyArr, fallbackText) {
    if (!Array.isArray(rubyArr) || rubyArr.length === 0) {
      return escapeHtml(fallbackText || '');
    }
    return rubyArr.map(function (seg) {
      const t = escapeHtml(seg.t || '');
      if (seg.r) {
        return '<ruby>' + t + '<rt>' + escapeHtml(seg.r) + '</rt></ruby>';
      }
      return t;
    }).join('');
  }

  function collectGrammarPool(songs, progressMap, scope, currentSongId, levelFilter) {
    const pool = [];
    const seenIds = {};
    const seenPatterns = {};
    const lvl = levelFilter || 'all';

    const pushItem = function (song, g, fallbackId) {
      const pattern = String(g.pattern || g.title || '').trim();
      const meaning = String(g.meaning || '').trim();
      if (!pattern || !meaning) return;
      const gid = g.id || fallbackId;
      if (scope === 'review') {
        const prog = progressMap[song.id] || { reviewGrammarIds: [] };
        const reviewIds = Array.isArray(prog.reviewGrammarIds) ? prog.reviewGrammarIds : [];
        if (reviewIds.indexOf(gid) < 0) return;
      } else if (!matchesLevelFilter(g.jlpt, lvl)) {
        return;
      }
      if (seenIds[gid] || seenPatterns[song.id + '|' + pattern]) return;
      seenIds[gid] = true;
      seenPatterns[song.id + '|' + pattern] = true;
      pool.push({
        id: gid,
        pattern: pattern,
        meaning: meaning,
        jlpt: g.jlpt || '',
        connection: g.connection || '',
        explanation: g.explanation || g.note || '',
        examples: Array.isArray(g.examples) ? g.examples : [],
        songId: song.id,
        songTitle: song.title
      });
    };

    songs.forEach(function (song) {
      if (scope === 'current' && song.id !== currentSongId) return;
      // 1. 優先收錄每日精選文法（含三級獨立精選，附日常例句與接續解析）
      (song.days || []).forEach(function (d) {
        if (lvl !== 'all' && d.grammarByLevel && Array.isArray(d.grammarByLevel[lvl])) {
          d.grammarByLevel[lvl].forEach(function (g, gi) {
            pushItem(song, g, song.id + '-g-' + d.day + '-' + lvl + '-' + gi);
          });
        }
        (d.grammar || []).forEach(function (g, gi) {
          pushItem(song, g, song.id + '-g-' + d.day + '-' + gi);
        });
        if (lvl === 'all' && d.grammarByLevel && typeof d.grammarByLevel === 'object') {
          ['beginner', 'intermediate', 'advanced'].forEach(function (tierKey) {
            (d.grammarByLevel[tierKey] || []).forEach(function (g, gi) {
              pushItem(song, g, song.id + '-g-' + d.day + '-' + tierKey + '-' + gi);
            });
          });
        }
      });
      // 2. 合併整首歌逐句解析（breakdown.grammar）
      (song.lyrics || []).forEach(function (line) {
        const bdGrammar = (line.breakdown && Array.isArray(line.breakdown.grammar)) ? line.breakdown.grammar : [];
        bdGrammar.forEach(function (g, gi) {
          pushItem(song, g, song.id + '-bdg-' + line.id + '-' + (gi + 1));
        });
      });
    });
    return pool;
  }

  /* ------------------------------------------------------------------------
     3. 文法挑戰（Grammar Quiz：文法句型＋日常例句四選一，作答後朗讀並顯示接續與解析）
     ------------------------------------------------------------------------ */
  function startGrammarQuiz(container, opts) {
    const pool = opts.pool || [];
    const fallbackPool = Array.isArray(opts.distractorPool) && opts.distractorPool.length > 0 ? opts.distractorPool : pool;
    const onFinish = opts.onFinish || function () {};
    const onWrongGrammar = opts.onWrongGrammar || function () {};

    if (pool.length === 0) {
      container.innerHTML =
        '<div class="empty-card">' +
          '<p>目前範圍內沒有符合條件的文法題目。</p>' +
          '<p class="muted">請切換為「目前歌曲」、「全部歌曲」或「全部」分級再開始文法挑戰。</p>' +
        '</div>';
      return { destroy: function () {} };
    }

    const withExamples = shuffle(pool.filter(function (g) {
      return Array.isArray(g.examples) && g.examples.length > 0 && g.examples[0].jp;
    }));
    const withoutExamples = shuffle(pool.filter(function (g) {
      return !(Array.isArray(g.examples) && g.examples.length > 0 && g.examples[0].jp);
    }));
    const pickedTargets = withExamples.concat(withoutExamples).slice(0, Math.min(6, pool.length));

    const questions = pickedTargets.map(function (target) {
      const ex = (Array.isArray(target.examples) && target.examples.length > 0 && target.examples[0].jp)
        ? target.examples[0]
        : null;
      const seenMeanings = {};
      seenMeanings[target.meaning] = true;
      const distractors = [];
      const addFrom = function (list) {
        shuffle(list).forEach(function (cand) {
          if (distractors.length >= 3) return;
          if (!cand || cand.id === target.id || cand.pattern === target.pattern) return;
          if (!cand.meaning || seenMeanings[cand.meaning]) return;
          seenMeanings[cand.meaning] = true;
          distractors.push(cand);
        });
      };
      addFrom(pool);
      if (distractors.length < 3) addFrom(fallbackPool);
      const options = shuffle([target].concat(distractors));
      return {
        target: target,
        example: ex,
        options: options
      };
    }).filter(function (q) { return q.options.length >= 2; });

    if (questions.length === 0) {
      container.innerHTML =
        '<div class="empty-card">' +
          '<p>目前範圍內的文法選項不足，無法產生文法測驗。</p>' +
          '<p class="muted">請切換為「全部歌曲」進行文法挑戰。</p>' +
        '</div>';
      return { destroy: function () {} };
    }

    let idx = 0;
    let score = 0;
    let answered = false;
    let wrongIds = [];
    const startTime = Date.now();

    function renderQuestion() {
      const q = questions[idx];
      answered = false;
      let html =
        '<div class="challenge-hud">' +
          '<span>文法挑戰：<strong>' + (idx + 1) + ' / ' + questions.length + '</strong></span>' +
          '<span>目前答對：<strong>' + score + '</strong></span>' +
        '</div>' +
        '<div class="quiz-card">' +
          '<div class="quiz-grammar-meta">' +
            (q.target.jlpt ? '<span class="badge badge-level">' + escapeHtml(q.target.jlpt) + '</span>' : '') +
            '<span class="badge">' + escapeHtml(q.target.songTitle) + '</span>' +
          '</div>' +
          '<p class="quiz-prompt-jp">' + escapeHtml(q.target.pattern) + '</p>' +
          (q.example
            ? '<div class="quiz-grammar-example">' +
                '<p class="quiz-grammar-ex-jp">' + renderRubyHtml(q.example.ruby, q.example.jp) + '</p>' +
                '<button type="button" class="speak-mini-btn" id="btn-grammar-q-tts">朗讀例句</button>' +
              '</div>'
            : '') +
          '<p class="quiz-prompt-zh">請選出此文法句型的正確意思與用法：</p>' +
          '<div class="quiz-options quiz-options-grammar">';

      q.options.forEach(function (opt) {
        html +=
          '<button type="button" class="quiz-opt-btn quiz-opt-grammar" data-id="' + escapeHtml(opt.id) + '">' +
            '<span class="quiz-opt-meaning">' + escapeHtml(opt.meaning) + '</span>' +
          '</button>';
      });

      html += '</div><div id="quiz-feedback" class="quiz-feedback is-hidden"></div></div>';
      container.innerHTML = html;

      const ttsBtn = container.querySelector('#btn-grammar-q-tts');
      if (ttsBtn && q.example) {
        ttsBtn.addEventListener('click', function () {
          if (global.SongsPlayer) global.SongsPlayer.speakJa(q.example.jp, 0.95);
        });
      }

      container.querySelectorAll('.quiz-opt-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (answered) return;
          answered = true;
          const chosenId = btn.getAttribute('data-id');
          const isCorrect = chosenId === q.target.id;

          container.querySelectorAll('.quiz-opt-btn').forEach(function (b) {
            const bid = b.getAttribute('data-id');
            b.disabled = true;
            if (bid === q.target.id) b.classList.add('is-correct');
            else if (bid === chosenId) b.classList.add('is-wrong');
          });

          if (isCorrect) {
            score++;
          } else {
            wrongIds.push(q.target.id);
            onWrongGrammar(q.target);
          }

          if (q.example && global.SongsPlayer) {
            global.SongsPlayer.speakJa(q.example.jp, 0.95);
          }

          const fb = container.querySelector('#quiz-feedback');
          if (fb) {
            fb.classList.remove('is-hidden');
            fb.innerHTML =
              '<p><strong>' + (isCorrect ? '答對了！' : '正確答案：' + escapeHtml(q.target.pattern) + ' — ' + escapeHtml(q.target.meaning)) + '</strong></p>' +
              (q.target.connection
                ? '<p class="bd-grammar-conn grammar-conn-box"><span class="bd-conn-label">接續</span>' + escapeHtml(q.target.connection) + '</p>'
                : '') +
              (q.target.explanation ? '<p class="quiz-grammar-exp">' + escapeHtml(q.target.explanation) + '</p>' : '') +
              (q.example && q.example.zh ? '<p class="muted">例句中譯：' + escapeHtml(q.example.zh) + '</p>' : '') +
              '<button type="button" id="btn-next-q" class="btn-primary">' +
                (idx + 1 < questions.length ? '下一題' : '查看成績') +
              '</button>';
            fb.querySelector('#btn-next-q').addEventListener('click', function () {
              idx++;
              if (idx < questions.length) renderQuestion();
              else finishQuiz();
            });
          }
        });
      });
    }

    function finishQuiz() {
      const durationSec = Math.max(1, Math.round((Date.now() - startTime) / 1000));
      const accuracy = Math.round((score / questions.length) * 100);
      container.innerHTML =
        '<div class="result-sheet">' +
          '<div class="result-stamp">済</div>' +
          '<h3>文法挑戰完成！</h3>' +
          '<div class="result-metrics">' +
            '<div><span class="metric-label">正確率</span><strong class="metric-val">' + accuracy + '%</strong></div>' +
            '<div><span class="metric-label">答對題數</span><strong class="metric-val">' + score + ' / ' + questions.length + '</strong></div>' +
            '<div><span class="metric-label">耗時</span><strong class="metric-val">' + durationSec + ' 秒</strong></div>' +
          '</div>' +
          (wrongIds.length > 0
            ? '<p class="result-note">有 ' + wrongIds.length + ' 條文法已自動加入「待複習」，下次可選擇「僅測待複習文法」加強。</p>'
            : '<p class="result-note">全對過關！所有文法句型與語境都掌握得非常準確。</p>') +
          '<button type="button" id="btn-replay-quiz" class="btn-primary">再測驗一次</button>' +
        '</div>';

      const btn = container.querySelector('#btn-replay-quiz');
      if (btn) btn.addEventListener('click', function () { startGrammarQuiz(container, opts); });

      onFinish({
        mode: 'grammar_quiz',
        scope: opts.scope || 'all',
        totalPairs: questions.length,
        accuracy: accuracy,
        durationSec: durationSec,
        wrongGrammarIds: wrongIds
      });
    }

    renderQuestion();
    return { destroy: function () {} };
  }

  global.SongsChallenge = {
    collectVocabPool: collectVocabPool,
    collectGrammarPool: collectGrammarPool,
    startMatchingGame: startMatchingGame,
    startContextQuiz: startContextQuiz,
    startGrammarQuiz: startGrammarQuiz
  };
})(window);

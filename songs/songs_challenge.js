/* ==========================================================================
   日々日本語・歌謠日語 (songs_challenge.js)
   每週挑戰引擎：
   1. 單字配對挑戰（Matching Game）：計時、Combo 連擊、錯題自動加入待複習
   2. 例句填空挑戰（Context Quiz）：從單字例句挖空四選一，強化語境記憶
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
    songs.forEach(function (song) {
      if (scope === 'current' && song.id !== currentSongId) return;
      const prog = progressMap[song.id] || { reviewVocabIds: [] };
      const reviewIds = Array.isArray(prog.reviewVocabIds) ? prog.reviewVocabIds : [];
      (song.days || []).forEach(function (d) {
        (d.vocab || []).forEach(function (v) {
          if (scope === 'review' && reviewIds.indexOf(v.id) < 0) return;
          if (scope !== 'review' && !matchesLevelFilter(v.jlpt, lvl)) return;
          if (seenIds[v.id]) return;
          seenIds[v.id] = true;
          if (v.word) seenWords[song.id + '|' + v.word] = true;
          pool.push(Object.assign({}, v, { songId: song.id, songTitle: song.title }));
        });
      });
      if ((scope === 'review' && reviewIds.length > 0) || (scope !== 'review' && lvl !== 'all')) {
        (song.lyrics || []).forEach(function (line) {
          const bdVocab = (line.breakdown && Array.isArray(line.breakdown.vocab)) ? line.breakdown.vocab : [];
          bdVocab.forEach(function (v, vi) {
            const vid = v.vocabId || v.id || (song.id + '-bd-' + line.id + '-' + (vi + 1));
            if (scope === 'review') {
              if (reviewIds.indexOf(vid) < 0 || seenIds[vid]) return;
            } else {
              if (!matchesLevelFilter(v.jlpt, lvl)) return;
              if (seenIds[vid] || (v.word && seenWords[song.id + '|' + v.word])) return;
            }
            seenIds[vid] = true;
            if (v.word) seenWords[song.id + '|' + v.word] = true;
            pool.push({
              id: vid,
              word: v.word,
              reading: v.reading || '',
              pos: v.pos || '',
              jlpt: v.jlpt || '',
              meaning: v.meaning || '',
              lyricNote: v.note || '',
              lineId: line.id,
              examples: [],
              songId: song.id,
              songTitle: song.title
            });
          });
        });
      }
    });
    return pool;
  }

  /* ------------------------------------------------------------------------
     1. 單字配對挑戰（Matching Game）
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

    const roundSize = Math.min(6, pool.length);
    const items = shuffle(pool).slice(0, roundSize);
    const leftCards = shuffle(items);
    const rightCards = shuffle(items);

    let selectedLeft = null;
    let selectedRight = null;
    let matchedIds = {};
    let attempts = 0;
    let correctCount = 0;
    let combo = 0;
    let maxCombo = 0;
    let wrongIds = {};
    let startTime = Date.now();
    let timerId = null;

    function render() {
      const elapsedSec = Math.floor((Date.now() - startTime) / 1000);
      const matchedTotal = Object.keys(matchedIds).length;

      let html =
        '<div class="challenge-hud">' +
          '<span>配對進度：<strong>' + matchedTotal + ' / ' + roundSize + '</strong></span>' +
          '<span>連擊 Combo：<strong>' + combo + '</strong></span>' +
          '<span>耗時：<strong id="match-timer">' + elapsedSec + 's</strong></span>' +
        '</div>' +
        '<div class="match-board">' +
          '<div class="match-col" aria-label="日文單字">';

      leftCards.forEach(function (item) {
        const isMatched = Boolean(matchedIds[item.id]);
        const isSelected = selectedLeft === item.id;
        html +=
          '<button type="button" class="match-card' +
            (isMatched ? ' is-matched' : '') +
            (isSelected ? ' is-selected' : '') +
          '" data-side="left" data-id="' + escapeHtml(item.id) + '"' + (isMatched ? ' disabled' : '') + '>' +
            '<span class="match-word">' + escapeHtml(item.word) + '</span>' +
            (showReading && item.reading ? '<span class="match-reading">' + escapeHtml(item.reading) + '</span>' : '') +
          '</button>';
      });

      html += '</div><div class="match-col" aria-label="中文意思">';

      rightCards.forEach(function (item) {
        const isMatched = Boolean(matchedIds[item.id]);
        const isSelected = selectedRight === item.id;
        html +=
          '<button type="button" class="match-card match-card-zh' +
            (isMatched ? ' is-matched' : '') +
            (isSelected ? ' is-selected' : '') +
          '" data-side="right" data-id="' + escapeHtml(item.id) + '"' + (isMatched ? ' disabled' : '') + '>' +
            '<span>' + escapeHtml(item.meaning) + '</span>' +
            '<span class="match-song-tag">' + escapeHtml(item.songTitle) + '</span>' +
          '</button>';
      });

      html += '</div></div>';
      container.innerHTML = html;

      container.querySelectorAll('.match-card').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const side = btn.getAttribute('data-side');
          const id = btn.getAttribute('data-id');
          if (matchedIds[id]) return;

          if (side === 'left') {
            selectedLeft = (selectedLeft === id) ? null : id;
            const found = items.find(function (x) { return x.id === id; });
            if (found && selectedLeft && global.SongsPlayer) {
              global.SongsPlayer.speakJa(found.reading || found.word, 1.0);
            }
          } else {
            selectedRight = (selectedRight === id) ? null : id;
          }

          if (selectedLeft && selectedRight) {
            attempts++;
            if (selectedLeft === selectedRight) {
              matchedIds[selectedLeft] = true;
              correctCount++;
              combo++;
              if (combo > maxCombo) maxCombo = combo;
              selectedLeft = null;
              selectedRight = null;
              if (Object.keys(matchedIds).length === roundSize) {
                finishGame();
                return;
              }
              render();
            } else {
              combo = 0;
              const wrongItem = items.find(function (x) { return x.id === selectedLeft; });
              if (wrongItem) {
                wrongIds[wrongItem.id] = true;
                onWrongVocab(wrongItem);
              }
              const leftEl = container.querySelector('.match-card[data-side="left"][data-id="' + CSS.escape(selectedLeft) + '"]');
              const rightEl = container.querySelector('.match-card[data-side="right"][data-id="' + CSS.escape(selectedRight) + '"]');
              if (leftEl) leftEl.classList.add('is-wrong');
              if (rightEl) rightEl.classList.add('is-wrong');
              selectedLeft = null;
              selectedRight = null;
              setTimeout(render, 420);
            }
          } else {
            render();
          }
        });
      });
    }

    function finishGame() {
      if (timerId) clearInterval(timerId);
      const durationSec = Math.max(1, Math.round((Date.now() - startTime) / 1000));
      const accuracy = attempts > 0 ? Math.round((correctCount / attempts) * 100) : 100;
      const wrongList = Object.keys(wrongIds);

      container.innerHTML =
        '<div class="result-sheet">' +
          '<div class="result-stamp">済</div>' +
          '<h3>單字配對挑戰完成！</h3>' +
          '<div class="result-metrics">' +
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

    render();

    return {
      destroy: function () {
        if (timerId) clearInterval(timerId);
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

  global.SongsChallenge = {
    collectVocabPool: collectVocabPool,
    startMatchingGame: startMatchingGame,
    startContextQuiz: startContextQuiz
  };
})(window);

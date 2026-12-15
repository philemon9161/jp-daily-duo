/* ==========================================================================
   jp_daily_duo — Duolingo 5-Type Interactive Quiz Engine (window.JP_V2_QUIZ)
   Types: match_pairs, listening_choice, cloze_choice, word_bank, dialogue_reply
   Features: end-of-session missed-question retry + automatic SM-2 SRS enrollment
   ========================================================================== */
(function (global) {
  "use strict";

  var TYPE_LABELS = {
    match_pairs: "🧩 詞彙配對消除",
    listening_choice: "🎧 聽力辨識",
    cloze_choice: "✍️ 情境克漏字",
    word_bank: "🧱 字卡組句",
    dialogue_reply: "💬 情境對話接話"
  };

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffle(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function renderRubyHtml(rubyStr) {
    if (!rubyStr) return "";
    return esc(rubyStr).replace(/([^《》\s、。！？「」『』（）・]+)《([^《》]+)》/g, "<ruby>$1<rt>$2</rt></ruby>");
  }

  var state = null;
  var overlayEl = null;
  var onFinishCallback = null;

  function start(lesson, opts) {
    opts = opts || {};
    overlayEl = document.getElementById("quiz-overlay");
    if (!overlayEl || !lesson || !Array.isArray(lesson.exercises) || !lesson.exercises.length) return;

    onFinishCallback = typeof opts.onFinish === "function" ? opts.onFinish : null;

    var queue = lesson.exercises.map(function (ex) {
      return { ex: ex, isRetry: false };
    });

    state = {
      lesson: lesson,
      queue: queue,
      totalOriginal: lesson.exercises.length,
      answeredCorrectly: 0,
      firstTryCorrect: 0,
      firstTryTotal: lesson.exercises.length,
      missedLinkedIds: {},
      checked: false,
      lastCorrect: false,
      // Per-question working state
      selectedOption: null,
      wordTray: [],
      wordPool: [],
      matchLeft: [],
      matchRight: [],
      matchSelectedLeft: null,
      matchMatched: {},
      matchMistakes: 0,
      shuffledOptions: []
    };

    prepareCurrentQuestion();
    overlayEl.classList.remove("is-hidden");
    document.body.style.overflow = "hidden";
    render();
  }

  function closeQuiz() {
    if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.stop();
    if (overlayEl) {
      overlayEl.classList.add("is-hidden");
      overlayEl.innerHTML = "";
    }
    document.body.style.overflow = "";
    state = null;
  }

  function prepareCurrentQuestion() {
    if (!state || !state.queue.length) return;
    var item = state.queue[0];
    var ex = item.ex;
    state.checked = false;
    state.lastCorrect = false;
    state.selectedOption = null;
    state.wordTray = [];
    state.matchSelectedLeft = null;
    state.matchMatched = {};
    state.matchMistakes = 0;

    if (ex.type === "listening_choice" || ex.type === "cloze_choice" || ex.type === "dialogue_reply") {
      state.shuffledOptions = shuffle(ex.options);
    } else if (ex.type === "word_bank") {
      var tokens = ex.answerTokens.concat(ex.distractors).map(function (t, idx) {
        return { uid: "tk_" + idx, text: t };
      });
      state.wordPool = shuffle(tokens);
    } else if (ex.type === "match_pairs") {
      state.matchLeft = shuffle(ex.pairs.map(function (p, i) { return { idx: i, ja: p.ja, reading: p.reading }; }));
      state.matchRight = shuffle(ex.pairs.map(function (p, i) { return { idx: i, zh: p.zh }; }));
    }

    // Auto-play audio for listening_choice
    if (ex.type === "listening_choice" && global.JP_V2_AUDIO) {
      setTimeout(function () {
        if (state && state.queue.length && state.queue[0].ex.id === ex.id) {
          global.JP_V2_AUDIO.play({ audioPath: ex.audioPath, text: ex.audioJa, id: ex.id });
        }
      }, 260);
    }
  }

  function recordMiss(ex) {
    if (!ex || !Array.isArray(ex.linkedIds)) return;
    ex.linkedIds.forEach(function (lid) {
      state.missedLinkedIds[lid] = true;
    });
  }

  function submitCheck() {
    if (!state || state.checked || !state.queue.length) return;
    var item = state.queue[0];
    var ex = item.ex;
    var isCorrect = false;

    if (ex.type === "listening_choice" || ex.type === "cloze_choice" || ex.type === "dialogue_reply") {
      if (state.selectedOption === null) return;
      isCorrect = state.selectedOption.trim() === ex.answer.trim();
    } else if (ex.type === "word_bank") {
      if (!state.wordTray.length) return;
      var built = state.wordTray.map(function (t) { return t.text; }).join("");
      isCorrect = built === ex.targetJa;
    } else if (ex.type === "match_pairs") {
      isCorrect = Object.keys(state.matchMatched).length === ex.pairs.length && state.matchMistakes === 0;
    }

    state.checked = true;
    state.lastCorrect = isCorrect;

    if (isCorrect) {
      state.answeredCorrectly++;
      if (!item.isRetry) state.firstTryCorrect++;
      if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.playSfx("correct");
    } else {
      recordMiss(ex);
      if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.playSfx("wrong");
    }

    // Play target sentence audio for cloze/word_bank/dialogue_reply upon checking
    if (global.JP_V2_AUDIO && ex.type !== "match_pairs") {
      var speakText = ex.targetJa || ex.audioJa || "";
      if (speakText && (ex.type === "word_bank" || ex.type === "cloze_choice" || ex.type === "dialogue_reply")) {
        setTimeout(function () {
          global.JP_V2_AUDIO.play({ audioPath: ex.audioPath, text: speakText, id: ex.id + "_fb" });
        }, 280);
      }
    }

    render();
  }

  function goNext() {
    if (!state || !state.queue.length) return;
    if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.stop();
    var current = state.queue.shift();
    if (!state.lastCorrect) {
      // Re-queue missed question to the end of the session for Duolingo mastery loop
      state.queue.push({ ex: current.ex, isRetry: true });
    }

    if (state.queue.length === 0) {
      finishSession();
      return;
    }
    prepareCurrentQuestion();
    render();
  }

  function finishSession() {
    var accuracy = Math.round((state.firstTryCorrect / Math.max(1, state.firstTryTotal)) * 100);
    var xpEarned = state.totalOriginal * 10 + 30;
    var enrolledSrs = [];

    if (global.JP_V2_PROGRESS) {
      global.JP_V2_PROGRESS.completeLesson(state.lesson.date, accuracy, xpEarned);
      Object.keys(state.missedLinkedIds).forEach(function (lid) {
        var kind = lid.indexOf("g-") === 0 ? "grammar" : "vocab";
        global.JP_V2_PROGRESS.enrollSrs(kind, lid, true);
        enrolledSrs.push(lid);
      });
    }

    if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.playSfx("complete");

    var streak = global.JP_V2_PROGRESS ? global.JP_V2_PROGRESS.getStreak() : 1;
    overlayEl.innerHTML =
      '<div class="quiz-body" style="padding-bottom:40px">' +
      '  <div class="celebration-card">' +
      '    <div class="celebration-emoji">🎉</div>' +
      '    <h2 style="margin:0 0 6px;font-size:26px;font-weight:900">今日闖關達成！</h2>' +
      '    <p style="margin:0;color:var(--text-muted)">' + esc(state.lesson.titleZh) + '</p>' +
      '    <div class="celebration-stats">' +
      '      <div class="c-stat-box"><div class="c-stat-val">+' + xpEarned + '</div><div class="c-stat-lbl">獲得 XP</div></div>' +
      '      <div class="c-stat-box"><div class="c-stat-val">' + accuracy + '%</div><div class="c-stat-lbl">首答正確率</div></div>' +
      '      <div class="c-stat-box"><div class="c-stat-val">🔥 ' + streak + ' 天</div><div class="c-stat-lbl">連續學習</div></div>' +
      '    </div>' +
      (enrolledSrs.length
        ? '<p style="font-size:13.5px;background:var(--gold-bg);padding:10px 14px;border-radius:12px;margin-bottom:18px">' +
          '🔁 已自動將本次答錯關聯的 <strong>' + enrolledSrs.length + '</strong> 個生字／文法加入 SRS 複習佇列！</p>'
        : '<p style="font-size:13.5px;background:var(--green-bg);color:var(--green-dark);padding:10px 14px;border-radius:12px;margin-bottom:18px">' +
          '✨ 全數一次過關，太厲害了！</p>') +
      '    <button type="button" id="quiz-done-btn" class="btn btn-primary btn-block">回到學習路徑</button>' +
      '  </div>' +
      '</div>';

    var doneBtn = document.getElementById("quiz-done-btn");
    if (doneBtn) {
      doneBtn.addEventListener("click", function () {
        var cb = onFinishCallback;
        closeQuiz();
        if (cb) cb();
      });
    }
  }

  function handleMatchTap(side, idx) {
    if (!state || state.checked) return;
    var ex = state.queue[0].ex;
    if (state.matchMatched[idx] && side === "left") return;
    if (state.matchMatched[idx] && side === "right") return;

    if (side === "left") {
      state.matchSelectedLeft = idx;
      if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.playSfx("tap");
      render();
      return;
    }

    // Right column tapped
    if (state.matchSelectedLeft === null) return;
    var leftIdx = state.matchSelectedLeft;
    if (leftIdx === idx) {
      state.matchMatched[idx] = true;
      state.matchSelectedLeft = null;
      if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.playSfx("correct");
      // Check if all pairs matched
      if (Object.keys(state.matchMatched).length === ex.pairs.length) {
        state.checked = true;
        state.lastCorrect = state.matchMistakes === 0;
        if (state.lastCorrect) {
          state.answeredCorrectly++;
          if (!state.queue[0].isRetry) state.firstTryCorrect++;
        } else {
          // Even with a mistake, allow continuing cleanly while enrolling SRS
          state.answeredCorrectly++;
          state.lastCorrect = true;
          recordMiss(ex);
        }
      }
      render();
    } else {
      state.matchMistakes++;
      state.matchSelectedLeft = null;
      if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.playSfx("wrong");
      var wrongTile = overlayEl.querySelector('[data-match-right="' + idx + '"]');
      if (wrongTile) {
        wrongTile.classList.add("is-wrong");
        setTimeout(function () { render(); }, 360);
      } else {
        render();
      }
    }
  }

  function renderQuestionBody(ex) {
    if (ex.type === "match_pairs") {
      var leftHtml = state.matchLeft.map(function (item) {
        var matched = Boolean(state.matchMatched[item.idx]);
        var selected = state.matchSelectedLeft === item.idx;
        var cls = "match-tile" + (matched ? " is-matched" : selected ? " is-selected" : "");
        return '<button type="button" class="' + cls + '" data-match-left="' + item.idx + '"' + (matched ? " disabled" : "") + '>' +
          '<span>' + esc(item.ja) + '</span><small>' + esc(item.reading) + '</small></button>';
      }).join("");

      var rightHtml = state.matchRight.map(function (item) {
        var matched = Boolean(state.matchMatched[item.idx]);
        var cls = "match-tile" + (matched ? " is-matched" : "");
        return '<button type="button" class="' + cls + '" data-match-right="' + item.idx + '"' + (matched ? " disabled" : "") + '>' +
          '<span>' + esc(item.zh) + '</span></button>';
      }).join("");

      return '<div class="match-grid"><div class="match-col">' + leftHtml + '</div><div class="match-col">' + rightHtml + '</div></div>';
    }

    if (ex.type === "listening_choice") {
      var optsHtml = state.shuffledOptions.map(function (opt, i) {
        var cls = "option-btn";
        if (state.checked) {
          if (opt.trim() === ex.answer.trim()) cls += " is-correct";
          else if (state.selectedOption === opt) cls += " is-wrong";
        } else if (state.selectedOption === opt) {
          cls += " is-selected";
        }
        return '<button type="button" class="' + cls + '" data-opt-idx="' + i + '"' + (state.checked ? " disabled" : "") + '>' +
          '<span class="opt-key">' + (i + 1) + '</span><span>' + esc(opt) + '</span></button>';
      }).join("");

      var revealHtml = state.checked
        ? '<div class="example-box" style="margin-top:12px"><div class="example-ja">' + renderRubyHtml(ex.audioRuby) + '</div>' +
          '<div class="example-zh">' + esc(ex.audioKana) + '</div></div>'
        : "";

      return (
        '<div class="q-stimulus-card">' +
        '  <div class="listening-hero">' +
        '    <button type="button" id="q-play-normal" class="big-audio-btn" title="正常語速播放" aria-label="正常語速播放">🔊</button>' +
        '    <button type="button" id="q-play-slow" class="slow-audio-btn" title="慢速 0.7x 播放" aria-label="慢速播放">🐢</button>' +
        '  </div>' +
        '  <p style="text-align:center;margin:0;font-size:13px;color:var(--text-muted)">點擊 🔊 正常聽，或點擊 🐢 0.7x 慢速重聽</p>' +
        revealHtml +
        '</div>' +
        '<div class="options-grid">' + optsHtml + '</div>'
      );
    }

    if (ex.type === "cloze_choice") {
      var displayBlank = state.selectedOption || "　　";
      var formattedJa = esc(ex.promptJa).replace(/（\s*）|\(\s*\)|_{2,}|＿{2,}/, '<span class="cloze-blank">' + esc(displayBlank) + '</span>');
      var optsHtml2 = state.shuffledOptions.map(function (opt, i) {
        var cls = "option-btn";
        if (state.checked) {
          if (opt.trim() === ex.answer.trim()) cls += " is-correct";
          else if (state.selectedOption === opt) cls += " is-wrong";
        } else if (state.selectedOption === opt) {
          cls += " is-selected";
        }
        return '<button type="button" class="' + cls + '" data-opt-idx="' + i + '"' + (state.checked ? " disabled" : "") + '>' +
          '<span class="opt-key">' + (i + 1) + '</span><span>' + esc(opt) + '</span></button>';
      }).join("");

      return (
        '<div class="q-stimulus-card">' +
        '  <div class="cloze-ja">' + formattedJa + '</div>' +
        '  <div style="font-size:13.5px;color:var(--text-muted)">' + esc(ex.promptKana) + '</div>' +
        '  <div style="font-size:14.5px;margin-top:6px;font-weight:700">' + esc(ex.promptZh) + '</div>' +
        '</div>' +
        '<div class="options-grid">' + optsHtml2 + '</div>'
      );
    }

    if (ex.type === "word_bank") {
      var usedMap = {};
      state.wordTray.forEach(function (t) { usedMap[t.uid] = true; });

      var trayHtml = state.wordTray.length
        ? state.wordTray.map(function (t, i) {
            return '<button type="button" class="word-tile in-tray" data-tray-idx="' + i + '"' + (state.checked ? " disabled" : "") + '>' + esc(t.text) + '</button>';
          }).join("")
        : '<span style="color:var(--text-muted);font-size:14px">點擊下方日文詞塊，依序組成完整句子…</span>';

      var poolHtml = state.wordPool.map(function (t) {
        var used = Boolean(usedMap[t.uid]);
        return '<button type="button" class="word-tile' + (used ? " is-used" : "") + '" data-pool-uid="' + esc(t.uid) + '"' + (state.checked || used ? " disabled" : "") + '>' + esc(t.text) + '</button>';
      }).join("");

      var answerReveal = state.checked
        ? '<div class="example-box"><div class="example-ja">' + renderRubyHtml(ex.targetRuby) + '</div>' +
          '<div class="example-zh">' + esc(ex.targetKana) + '</div></div>'
        : "";

      return (
        '<div class="q-stimulus-card"><div style="font-size:17px;font-weight:800">' + esc(ex.promptZh) + '</div></div>' +
        '<div class="word-tray">' + trayHtml + '</div>' +
        '<div class="word-bank-pool">' + poolHtml + '</div>' +
        answerReveal
      );
    }

    if (ex.type === "dialogue_reply") {
      var ctxHtml = ex.contextLines.map(function (turn, idx) {
        return '<div class="dialogue-row' + (idx % 2 === 1 ? " speaker-B" : "") + '">' +
          '<div class="avatar avatar-' + esc(turn.voice || "female") + '">' + esc(turn.speaker.slice(0, 1)) + '</div>' +
          '<div class="bubble">' +
          '  <div class="bubble-head"><span>' + esc(turn.speaker) + '</span>' +
          '    <button type="button" class="play-btn" data-ctx-speak="' + idx + '">🔊</button></div>' +
          '  <div class="bubble-ja">' + esc(turn.ja) + '</div>' +
          '  <div class="bubble-zh">' + esc(turn.zh) + '</div>' +
          '</div></div>';
      }).join("");

      var optsHtml3 = state.shuffledOptions.map(function (opt, i) {
        var cls = "option-btn";
        if (state.checked) {
          if (opt.trim() === ex.answer.trim()) cls += " is-correct";
          else if (state.selectedOption === opt) cls += " is-wrong";
        } else if (state.selectedOption === opt) {
          cls += " is-selected";
        }
        return '<button type="button" class="' + cls + '" data-opt-idx="' + i + '"' + (state.checked ? " disabled" : "") + '>' +
          '<span class="opt-key">' + (i + 1) + '</span><span>' + esc(opt) + '</span></button>';
      }).join("");

      return '<div class="dialogue-list">' + ctxHtml + '</div><div class="options-grid">' + optsHtml3 + '</div>';
    }

    return "";
  }

  function render() {
    if (!state || !state.queue.length || !overlayEl) return;
    var item = state.queue[0];
    var ex = item.ex;
    var pct = Math.min(100, Math.round((state.answeredCorrectly / Math.max(1, state.totalOriginal)) * 100));

    var canCheck = false;
    if (ex.type === "listening_choice" || ex.type === "cloze_choice" || ex.type === "dialogue_reply") {
      canCheck = state.selectedOption !== null;
    } else if (ex.type === "word_bank") {
      canCheck = state.wordTray.length > 0;
    }

    var footerCls = "quiz-footer" + (state.checked ? (state.lastCorrect ? " state-correct" : " state-wrong") : "");
    var footerHtml = "";
    if (!state.checked) {
      if (ex.type === "match_pairs") {
        footerHtml = '<div class="quiz-footer-inner"><p style="margin:0;text-align:center;font-size:14px;color:var(--text-muted);font-weight:700">配對所有詞彙即可自動過關</p></div>';
      } else {
        footerHtml = '<div class="quiz-footer-inner"><button type="button" id="q-check-btn" class="btn btn-primary btn-block"' + (canCheck ? "" : " disabled") + '>檢查答案</button></div>';
      }
    } else {
      var correctAnswerNote = "";
      if (!state.lastCorrect) {
        if (ex.type === "word_bank") correctAnswerNote = '<div style="font-size:14px;font-weight:800;color:var(--red-dark)">正確句子：' + esc(ex.targetJa) + '</div>';
        else if (ex.answer) correctAnswerNote = '<div style="font-size:14px;font-weight:800;color:var(--red-dark)">正確答案：' + esc(ex.answer) + '</div>';
      }
      footerHtml =
        '<div class="quiz-footer-inner">' +
        '  <div class="feedback-heading"><span>' + (state.lastCorrect ? "✅ 太棒了！答對了！" : "❌ 再記一次，稍後重練！") + '</span></div>' +
        correctAnswerNote +
        '  <p class="feedback-explain">' + esc(ex.explanation) + '</p>' +
        '  <button type="button" id="q-next-btn" class="btn ' + (state.lastCorrect ? "btn-primary" : "btn-danger") + ' btn-block">繼續</button>' +
        '</div>';
    }

    overlayEl.innerHTML =
      '<div class="quiz-header">' +
      '  <button type="button" id="q-exit-btn" class="quiz-close-btn" aria-label="離開闖關">✕</button>' +
      '  <div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '  <div class="quiz-counter">' + state.answeredCorrectly + '/' + state.totalOriginal + '</div>' +
      '</div>' +
      '<div class="quiz-body">' +
      (item.isRetry ? '<div class="retry-banner">🔁 錯題重練時間！再答對這題就能完成關卡</div>' : "") +
      '  <div class="q-type-row">' +
      '    <span class="tag-pill">' + esc(TYPE_LABELS[ex.type] || ex.type) + '</span>' +
      '    <span class="lvl-badge lvl-' + esc(ex.level) + '">' + esc(ex.level) + '</span>' +
      '  </div>' +
      '  <h2 class="q-prompt">' + esc(ex.type === "cloze_choice" ? "選出最適合填入空格的表現" : ex.promptZh) + '</h2>' +
      renderQuestionBody(ex) +
      '</div>' +
      '<div class="' + footerCls + '">' + footerHtml + '</div>';

    bindEvents(ex);
  }

  function bindEvents(ex) {
    var exitBtn = document.getElementById("q-exit-btn");
    if (exitBtn) exitBtn.addEventListener("click", closeQuiz);

    var checkBtn = document.getElementById("q-check-btn");
    if (checkBtn) checkBtn.addEventListener("click", submitCheck);

    var nextBtn = document.getElementById("q-next-btn");
    if (nextBtn) nextBtn.addEventListener("click", goNext);

    // Listening buttons
    var playNorm = document.getElementById("q-play-normal");
    if (playNorm && global.JP_V2_AUDIO) {
      playNorm.addEventListener("click", function () {
        global.JP_V2_AUDIO.play({ audioPath: ex.audioPath, text: ex.audioJa, rate: 1.0, id: ex.id });
      });
    }
    var playSlow = document.getElementById("q-play-slow");
    if (playSlow && global.JP_V2_AUDIO) {
      playSlow.addEventListener("click", function () {
        global.JP_V2_AUDIO.play({ audioPath: ex.audioPath, text: ex.audioJa, rate: 0.7, id: ex.id + "_slow" });
      });
    }

    // Choice buttons
    overlayEl.querySelectorAll("[data-opt-idx]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (state.checked) return;
        var idx = Number(btn.getAttribute("data-opt-idx"));
        state.selectedOption = state.shuffledOptions[idx];
        if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.playSfx("tap");
        render();
      });
    });

    // Word bank pool & tray
    overlayEl.querySelectorAll("[data-pool-uid]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (state.checked) return;
        var uid = btn.getAttribute("data-pool-uid");
        var tok = state.wordPool.find(function (t) { return t.uid === uid; });
        if (tok) {
          state.wordTray.push(tok);
          if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.playSfx("tap");
          render();
        }
      });
    });
    overlayEl.querySelectorAll("[data-tray-idx]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (state.checked) return;
        var idx = Number(btn.getAttribute("data-tray-idx"));
        state.wordTray.splice(idx, 1);
        render();
      });
    });

    // Match pairs
    overlayEl.querySelectorAll("[data-match-left]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        handleMatchTap("left", Number(btn.getAttribute("data-match-left")));
      });
    });
    overlayEl.querySelectorAll("[data-match-right]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        handleMatchTap("right", Number(btn.getAttribute("data-match-right")));
      });
    });

    // Dialogue reply context audio
    overlayEl.querySelectorAll("[data-ctx-speak]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var idx = Number(btn.getAttribute("data-ctx-speak"));
        var turn = ex.contextLines[idx];
        if (turn && global.JP_V2_AUDIO) {
          global.JP_V2_AUDIO.play({ text: turn.ja, id: ex.id + "_ctx_" + idx });
        }
      });
    });
  }

  // Keyboard support: 1-4 select option, Enter checks or continues
  document.addEventListener("keydown", function (ev) {
    if (!state || !state.queue.length) return;
    if (ev.key === "Escape") {
      closeQuiz();
      return;
    }
    if (ev.key === "Enter") {
      if (state.checked) goNext();
      else submitCheck();
      return;
    }
    if (!state.checked && ["1", "2", "3", "4"].indexOf(ev.key) !== -1) {
      var idx = Number(ev.key) - 1;
      if (state.shuffledOptions && state.shuffledOptions[idx] !== undefined) {
        state.selectedOption = state.shuffledOptions[idx];
        render();
      }
    }
  });

  global.JP_V2_QUIZ = {
    start: start,
    close: closeQuiz
  };
})(window);

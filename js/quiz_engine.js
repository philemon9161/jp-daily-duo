/* ==========================================================================
   日々日本語 v3 — Unified Interactive Practice & Grading Engine (window.JP_QUIZ)
   Handles:
   - Multiple choice (reading Q, dialogue comprehension, listening cloze, cloze, dialogue reply)
   - Word Bank & Audio Word Bank
   - Match Pairs (with instant audio on tap)
   - Irodori Guided Writing (dual-mode: semi-guided fill OR free Japanese typing with smart grading)
   ========================================================================== */
(function (global) {
  "use strict";

  var SPEAK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderRuby(rubyStr) {
    if (!rubyStr) return "";
    return esc(rubyStr).replace(/([^《》\s、。！？「」『』（）・]+)《([^《》]+)》/g, "<ruby>$1<rt>$2</rt></ruby>");
  }

  function hasJapanese(str) {
    return /[\u3040-\u30ff\u4e00-\u9fff]/.test(String(str || ""));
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

  function normalizeJp(str) {
    return String(str || "")
      .trim()
      .replace(/[\s\u3000、。，．！？!?「」『』（）()・\-ー〜～~]+/g, "")
      .replace(/[Ａ-Ｚａ-ｚ０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
  }

  function gradeWriting(task, mode, inputStr) {
    var raw = String(inputStr || "").trim();
    if (!raw) {
      return { ok: false, feedback: "請先輸入日文答案再送出檢查。" };
    }
    var norm = normalizeJp(raw);

    if (mode === "fill") {
      var matchedFill = (task.fillAnswers || []).some(function (ans) {
        return normalizeJp(ans) === norm;
      });
      if (matchedFill) {
        return { ok: true, feedback: "正確！已準確運用本課指定文法與詞彙變化。" };
      }
      return {
        ok: false,
        feedback: "還差一點。參考填空答案：" + (task.fillAnswers || []).join(" ／ ") + "。"
      };
    }

    // Free typing mode: exact/normalized match against acceptedAnswers OR contains requiredPatterns + reasonable length
    var exact = (task.acceptedAnswers || []).some(function (ans) {
      return normalizeJp(ans) === norm;
    });
    if (exact) {
      return { ok: true, feedback: "寫得非常自然！完全符合標準句型與語境。" };
    }

    var hitPattern = (task.requiredPatterns || []).some(function (pat) {
      return norm.indexOf(normalizeJp(pat)) !== -1;
    });
    if (hitPattern && norm.length >= 6) {
      return {
        ok: true,
        feedback: "文法運用正確！（屬於合理變化句，也可對照下方範文語氣與用字。）"
      };
    }

    return {
      ok: false,
      feedback: "未偵測到本題指定文法重點（例如：「" + (task.requiredPatterns || []).join("」「") + "」），請參考句型骨架或範文再試一次。"
    };
  }

  // -------------------------------------------------------------------------
  // Render & Bind a Single Multiple-Choice Question Card
  // -------------------------------------------------------------------------
  function mountChoiceCard(container, config) {
    // config: { badge, level, promptHtml, subHtml, audioOpts, options, answer, explanation, onResult(isCorrect) }
    var answered = false;
    var options = shuffle(config.options || []);

    var html = [];
    html.push('<div class="quiz-card">');
    html.push('<div class="card-meta-row">');
    if (config.badge) html.push('<span class="tag-pill">' + esc(config.badge) + '</span>');
    if (config.level) html.push('<span class="tag-pill level-' + esc(config.level) + '">' + esc(config.level) + '</span>');
    html.push('</div>');

    if (config.audioOpts) {
      html.push('<div class="shadow-group" style="margin:8px 0;">');
      html.push('<button type="button" class="speak-btn js-q-play">' + SPEAK_SVG + '<span>播放題目語音</span></button>');
      html.push('<button type="button" class="btn btn-sm js-q-slow">0.7x 慢速重聽</button>');
      html.push('</div>');
    }

    if (config.promptHtml) html.push('<div class="quiz-prompt jp-text">' + config.promptHtml + '</div>');
    if (config.subHtml) html.push('<div class="section-sub">' + config.subHtml + '</div>');

    html.push('<div class="option-grid">');
    options.forEach(function (opt, idx) {
      html.push('<div style="display:flex;gap:6px;align-items:stretch;">');
      html.push('<button type="button" class="option-btn js-opt" data-idx="' + idx + '" style="flex:1;"><span>' + esc(opt) + '</span></button>');
      if (hasJapanese(opt)) {
        html.push('<button type="button" class="speak-btn js-opt-speak" data-idx="' + idx + '" title="聽此選項發音">' + SPEAK_SVG + '</button>');
      }
      html.push('</div>');
    });
    html.push('</div>');
    html.push('<div class="js-feedback"></div>');
    html.push('</div>');

    container.innerHTML = html.join("");
    var cardEl = container.firstElementChild;

    if (config.audioOpts) {
      var playBtn = cardEl.querySelector(".js-q-play");
      var slowBtn = cardEl.querySelector(".js-q-slow");
      if (playBtn) {
        playBtn.addEventListener("click", function () {
          if (global.JP_AUDIO) global.JP_AUDIO.play(config.audioOpts);
        });
      }
      if (slowBtn) {
        slowBtn.addEventListener("click", function () {
          if (global.JP_AUDIO) global.JP_AUDIO.play(Object.assign({}, config.audioOpts, { rate: 0.7 }));
        });
      }
    }

    cardEl.querySelectorAll(".js-opt-speak").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var text = options[Number(btn.getAttribute("data-idx"))];
        if (global.JP_AUDIO) global.JP_AUDIO.play({ text: text });
      });
    });

    cardEl.querySelectorAll(".js-opt").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (answered) return;
        answered = true;
        var chosen = options[Number(btn.getAttribute("data-idx"))];
        var isCorrect = chosen.trim() === String(config.answer || "").trim();

        cardEl.classList.add(isCorrect ? "is-correct" : "is-wrong");
        cardEl.querySelectorAll(".js-opt").forEach(function (b) {
          b.disabled = true;
          var txt = options[Number(b.getAttribute("data-idx"))].trim();
          if (txt === String(config.answer || "").trim()) b.classList.add("is-correct");
          else if (b === btn && !isCorrect) b.classList.add("is-wrong");
        });

        var fb = cardEl.querySelector(".js-feedback");
        var revealAudio = config.revealRuby
          ? '<p class="jp-text" style="margin:6px 0 4px;">' + renderRuby(config.revealRuby) + '</p>'
          : "";
        fb.innerHTML =
          '<div class="feedback-box ' + (isCorrect ? "is-ok" : "is-err") + '">' +
          '<strong>' + (isCorrect ? "答對了！" : "答錯了 — 正確答案：「" + esc(config.answer) + "」（已排入多週錯題複習）") + '</strong>' +
          revealAudio +
          '<p style="margin:4px 0 0;">' + esc(config.explanation || "") + '</p>' +
          '</div>';

        if (typeof config.onResult === "function") config.onResult(isCorrect);
      });
    });
  }

  // -------------------------------------------------------------------------
  // Render & Bind Word Bank / Audio Word Bank Card
  // -------------------------------------------------------------------------
  function mountWordBankCard(container, config) {
    // config: { badge, level, promptZh, audioOnly, audioOpts, targetJa, targetRuby, answerTokens, distractors, explanation, onResult }
    var pool = shuffle((config.answerTokens || []).concat(config.distractors || []).map(function (t, i) {
      return { uid: "wb_" + i, text: t };
    }));
    var tray = [];
    var checked = false;

    function render() {
      var usedMap = {};
      tray.forEach(function (x) { usedMap[x.uid] = true; });

      var html = [];
      html.push('<div class="quiz-card">');
      html.push('<div class="card-meta-row">');
      html.push('<span class="tag-pill">' + esc(config.badge || "字卡組句") + '</span>');
      html.push('<span class="tag-pill level-' + esc(config.level) + '">' + esc(config.level) + '</span>');
      html.push('</div>');

      if (config.audioOpts) {
        html.push('<div class="shadow-group" style="margin:8px 0;">');
        html.push('<button type="button" class="speak-btn js-wb-play">' + SPEAK_SVG + '<span>' + (config.audioOnly ? "播放聽力原句" : "聽提示語音") + '</span></button>');
        html.push('<button type="button" class="btn btn-sm js-wb-slow">0.7x 慢速</button>');
        html.push('</div>');
      }

      html.push('<div class="quiz-prompt">' + esc(config.promptZh) + '</div>');

      html.push('<div class="word-tray">');
      if (!tray.length) {
        html.push('<span style="font-size:13px;color:var(--ink-muted);align-self:center;">請點擊下方詞塊依序組出日文句子</span>');
      } else {
        tray.forEach(function (tok, idx) {
          html.push('<button type="button" class="token-chip js-tray-tok" data-idx="' + idx + '"' + (checked ? " disabled" : "") + '>' + esc(tok.text) + '</button>');
        });
      }
      html.push('</div>');

      html.push('<div class="word-pool">');
      pool.forEach(function (tok) {
        var used = Boolean(usedMap[tok.uid]);
        html.push('<button type="button" class="token-chip js-pool-tok' + (used ? " is-used" : "") + '" data-uid="' + tok.uid + '"' + ((used || checked) ? " disabled" : "") + '>' + esc(tok.text) + '</button>');
      });
      html.push('</div>');

      if (!checked) {
        html.push('<div class="shadow-group">');
        html.push('<button type="button" class="btn btn-primary btn-sm js-wb-check"' + (!tray.length ? " disabled" : "") + '>檢查句子</button>');
        html.push('<button type="button" class="btn btn-sm js-wb-clear"' + (!tray.length ? " disabled" : "") + '>重選</button>');
        html.push('</div>');
      }
      html.push('<div class="js-wb-fb"></div>');
      html.push('</div>');

      container.innerHTML = html.join("");
      var card = container.firstElementChild;

      var playBtn = card.querySelector(".js-wb-play");
      if (playBtn) playBtn.addEventListener("click", function () { if (global.JP_AUDIO) global.JP_AUDIO.play(config.audioOpts); });
      var slowBtn = card.querySelector(".js-wb-slow");
      if (slowBtn) slowBtn.addEventListener("click", function () { if (global.JP_AUDIO) global.JP_AUDIO.play(Object.assign({}, config.audioOpts, { rate: 0.7 })); });

      card.querySelectorAll(".js-pool-tok").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var uid = btn.getAttribute("data-uid");
          var found = pool.find(function (p) { return p.uid === uid; });
          if (found) {
            tray.push(found);
            render();
          }
        });
      });

      card.querySelectorAll(".js-tray-tok").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var idx = Number(btn.getAttribute("data-idx"));
          tray.splice(idx, 1);
          render();
        });
      });

      var clearBtn = card.querySelector(".js-wb-clear");
      if (clearBtn) clearBtn.addEventListener("click", function () { tray = []; render(); });

      var checkBtn = card.querySelector(".js-wb-check");
      if (checkBtn) {
        checkBtn.addEventListener("click", function () {
          checked = true;
          var joined = tray.map(function (t) { return t.text; }).join("");
          var isCorrect = joined === config.targetJa;
          render();
          var card2 = container.firstElementChild;
          card2.classList.add(isCorrect ? "is-correct" : "is-wrong");
          var fb = card2.querySelector(".js-wb-fb");
          fb.innerHTML =
            '<div class="feedback-box ' + (isCorrect ? "is-ok" : "is-err") + '">' +
            '<strong>' + (isCorrect ? "完全正確！" : "語順有誤（已排入多週錯題複習）") + '</strong>' +
            '<p class="jp-text" style="margin:6px 0 4px;">' + renderRuby(config.targetRuby || config.targetJa) + '</p>' +
            '<p style="margin:0;">' + esc(config.explanation || "") + '</p>' +
            '</div>';
          if (global.JP_AUDIO && config.audioOpts) global.JP_AUDIO.play(config.audioOpts);
          if (typeof config.onResult === "function") config.onResult(isCorrect);
        });
      }
    }

    render();
  }

  // -------------------------------------------------------------------------
  // Render & Bind Match Pairs Card
  // -------------------------------------------------------------------------
  function mountMatchPairsCard(container, config) {
    var left = shuffle((config.pairs || []).map(function (p, i) { return { idx: i, ja: p.ja, reading: p.reading }; }));
    var right = shuffle((config.pairs || []).map(function (p, i) { return { idx: i, zh: p.zh }; }));
    var selectedLeft = null;
    var matched = {};
    var mistakes = 0;
    var finished = false;

    function render(flashErrLeft, flashErrRight) {
      var html = [];
      html.push('<div class="quiz-card' + (finished ? (mistakes === 0 ? " is-correct" : " is-wrong") : "") + '">');
      html.push('<div class="card-meta-row"><span class="tag-pill">詞彙配對</span><span class="tag-pill level-' + esc(config.level) + '">' + esc(config.level) + '</span></div>');
      html.push('<div class="quiz-prompt">' + esc(config.promptZh || "點選左側日文與右側對應中文配對") + '</div>');

      html.push('<div class="match-columns">');
      html.push('<div class="match-col">');
      left.forEach(function (item) {
        var cls = "match-item js-m-left";
        if (matched[item.idx]) cls += " is-matched";
        else if (selectedLeft === item.idx) cls += " is-selected";
        if (flashErrLeft === item.idx) cls += " is-flash-err";
        html.push('<button type="button" class="' + cls + '" data-idx="' + item.idx + '"' + (matched[item.idx] ? " disabled" : "") + '><strong>' + esc(item.ja) + '</strong><div style="font-size:12px;color:var(--ink-muted);">' + esc(item.reading) + '</div></button>');
      });
      html.push('</div>');

      html.push('<div class="match-col">');
      right.forEach(function (item) {
        var cls = "match-item js-m-right";
        if (matched[item.idx]) cls += " is-matched";
        if (flashErrRight === item.idx) cls += " is-flash-err";
        html.push('<button type="button" class="' + cls + '" data-idx="' + item.idx + '"' + (matched[item.idx] ? " disabled" : "") + '>' + esc(item.zh) + '</button>');
      });
      html.push('</div>');
      html.push('</div>');

      if (finished) {
        html.push('<div class="feedback-box ' + (mistakes === 0 ? "is-ok" : "is-err") + '">');
        html.push('<strong>' + (mistakes === 0 ? "全數一次配對成功！" : "配對完成（誤配 " + mistakes + " 次，已記錄加強複習）") + '</strong>');
        html.push('<p style="margin:4px 0 0;">' + esc(config.explanation || "") + '</p>');
        html.push('</div>');
      }
      html.push('</div>');

      container.innerHTML = html.join("");
      var card = container.firstElementChild;

      card.querySelectorAll(".js-m-left").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var idx = Number(btn.getAttribute("data-idx"));
          selectedLeft = idx;
          var found = left.find(function (l) { return l.idx === idx; });
          if (found && global.JP_AUDIO) global.JP_AUDIO.play({ text: found.ja });
          render();
        });
      });

      card.querySelectorAll(".js-m-right").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (selectedLeft === null) return;
          var rIdx = Number(btn.getAttribute("data-idx"));
          if (rIdx === selectedLeft) {
            matched[rIdx] = true;
            selectedLeft = null;
            if (Object.keys(matched).length === left.length) {
              finished = true;
              if (typeof config.onResult === "function") config.onResult(mistakes === 0);
            }
            render();
          } else {
            mistakes++;
            var badL = selectedLeft;
            selectedLeft = null;
            render(badL, rIdx);
            setTimeout(function () { render(); }, 450);
          }
        });
      });
    }

    render();
  }

  // -------------------------------------------------------------------------
  // Render & Bind Irodori Guided Writing Card (Dual Mode: Fill / Free Input)
  // -------------------------------------------------------------------------
  function mountWritingCard(container, config) {
    // config: { task, grammarItem, vocabItems, onResult(isCorrect), onSaveSentence(text) }
    var task = config.task;
    var mode = "fill"; // "fill" | "free"
    var showScaffold = false;
    var inputVal = "";
    var graded = null;

    function render() {
      var html = [];
      html.push('<div class="quiz-card' + (graded ? (graded.ok ? " is-correct" : " is-wrong") : "") + '">');
      html.push('<div class="card-meta-row">');
      html.push('<span class="tag-pill">引導寫作 ' + esc(task.id.toUpperCase()) + '</span>');
      html.push('<span class="tag-pill level-' + esc(task.level) + '">' + esc(task.level) + '</span>');
      if (config.grammarItem) {
        html.push('<span class="tag-pill tier-core">指定文法：' + esc(config.grammarItem.pattern) + '</span>');
      }
      (config.vocabItems || []).forEach(function (v) {
        html.push('<span class="tag-pill">詞彙：' + esc(v.word) + '</span>');
      });
      html.push('</div>');

      html.push('<div class="quiz-prompt">情境任務：' + esc(task.scenarioZh) + '</div>');

      // Mode switcher & scaffold toggle
      html.push('<div class="shadow-group" style="justify-content:space-between;margin-bottom:10px;">');
      html.push('<div class="seg-control">');
      html.push('<button type="button" class="seg-btn js-w-mode' + (mode === "fill" ? " is-active" : "") + '" data-mode="fill">半引導填空</button>');
      html.push('<button type="button" class="seg-btn js-w-mode' + (mode === "free" ? " is-active" : "") + '" data-mode="free">自由造句輸入</button>');
      html.push('</div>');
      html.push('<button type="button" class="btn btn-sm js-w-scaffold">' + (showScaffold ? "隱藏句型骨架" : "查看句型骨架提示") + '</button>');
      html.push('</div>');

      if (showScaffold) {
        html.push('<div class="scaffold-box">');
        html.push('<div><strong>句型骨架：</strong><span class="jp-text">' + esc(task.scaffoldJa) + '</span></div>');
        html.push('<div style="margin-top:4px;color:var(--ink-secondary);">' + esc(task.scaffoldHintZh) + '</div>');
        html.push('</div>');
      }

      if (mode === "fill") {
        html.push('<div style="padding:10px 12px;background:var(--washi-warm);border:1px solid var(--line);border-radius:4px;margin-bottom:10px;">');
        html.push('<div style="font-size:12px;color:var(--ink-muted);margin-bottom:3px;">請輸入括號內的正確日文（支援漢字或純假名）：</div>');
        html.push('<div class="jp-text" style="font-size:17px;">' + esc(task.fillPromptJa) + '</div>');
        html.push('</div>');
        html.push('<input type="text" class="text-input js-w-input" placeholder="在此輸入括號中的日文..." value="' + esc(inputVal) + '">');
      } else {
        html.push('<textarea class="writing-textarea js-w-input" placeholder="請依情境以日文造句（支援漢字或純假名）...">' + esc(inputVal) + '</textarea>');
      }

      html.push('<div class="shadow-group" style="margin-top:10px;">');
      html.push('<button type="button" class="btn btn-primary btn-sm js-w-check">送出批改</button>');
      html.push('<button type="button" class="btn btn-sm js-w-model">查看範文與發音</button>');
      html.push('</div>');

      if (graded) {
        html.push('<div class="feedback-box ' + (graded.ok ? "is-ok" : "is-err") + '">');
        html.push('<strong>' + esc(graded.feedback) + '</strong>');
        html.push('<div style="margin-top:8px;display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">');
        html.push('<div><div style="font-size:12px;color:var(--ink-muted);">參考範文：</div><div class="jp-text" style="font-size:17px;">' + renderRuby(task.modelRuby) + '</div><div style="font-size:13px;color:var(--ink-secondary);">' + esc(task.modelZh) + '</div></div>');
        html.push('<button type="button" class="speak-btn js-w-speak">' + SPEAK_SVG + '<span>朗讀</span></button>');
        html.push('</div>');
        html.push('<p style="margin:6px 0 8px;">' + esc(task.explanation) + '</p>');
        if (inputVal.trim() && typeof config.onSaveSentence === "function") {
          html.push('<button type="button" class="btn btn-sm js-w-savenote">將我的造句存進文法筆記</button>');
        }
        html.push('</div>');
      }

      html.push('</div>');
      container.innerHTML = html.join("");
      var card = container.firstElementChild;

      card.querySelectorAll(".js-w-mode").forEach(function (btn) {
        btn.addEventListener("click", function () {
          mode = btn.getAttribute("data-mode");
          inputVal = "";
          graded = null;
          render();
        });
      });

      var scBtn = card.querySelector(".js-w-scaffold");
      if (scBtn) scBtn.addEventListener("click", function () { showScaffold = !showScaffold; render(); });

      var inp = card.querySelector(".js-w-input");
      if (inp) {
        inp.addEventListener("input", function () { inputVal = inp.value; });
      }

      var checkBtn = card.querySelector(".js-w-check");
      if (checkBtn) {
        checkBtn.addEventListener("click", function () {
          var firstTime = !graded;
          graded = gradeWriting(task, mode, inputVal);
          render();
          if (firstTime && typeof config.onResult === "function") {
            config.onResult(graded.ok);
          }
        });
      }

      var modelBtn = card.querySelector(".js-w-model");
      if (modelBtn) {
        modelBtn.addEventListener("click", function () {
          graded = graded || { ok: true, feedback: "以下為本題參考範文與語法解析：" };
          render();
          if (global.JP_AUDIO) {
            global.JP_AUDIO.play({ id: "wt_" + task.id, audioPath: task.modelAudioPath, text: task.modelJa });
          }
        });
      }

      var speakBtn = card.querySelector(".js-w-speak");
      if (speakBtn) {
        speakBtn.addEventListener("click", function () {
          if (global.JP_AUDIO) {
            global.JP_AUDIO.play({ id: "wt_" + task.id, audioPath: task.modelAudioPath, text: task.modelJa });
          }
        });
      }

      var saveBtn = card.querySelector(".js-w-savenote");
      if (saveBtn) {
        saveBtn.addEventListener("click", function () {
          config.onSaveSentence(inputVal.trim());
          saveBtn.disabled = true;
          saveBtn.textContent = "已存入文法筆記";
        });
      }
    }

    render();
  }

  global.JP_QUIZ = {
    SPEAK_SVG: SPEAK_SVG,
    esc: esc,
    renderRuby: renderRuby,
    normalizeJp: normalizeJp,
    gradeWriting: gradeWriting,
    mountChoiceCard: mountChoiceCard,
    mountWordBankCard: mountWordBankCard,
    mountMatchPairsCard: mountMatchPairsCard,
    mountWritingCard: mountWritingCard
  };
})(window);

/* ==========================================================================
   日々日本語 v3.1 — Unified Interactive Practice & Grading Engine (window.JP_QUIZ)
   Handles:
   - Accurate Kanji-only Furigana rendering (zero hiragana shift)
   - Bilingual (JA/ZH switchable) Multiple Choice cards
   - Word Bank & Audio Word Bank
   - Duolingo Match Madness-inspired Tap-to-Match with refill, combo & WebAudio SFX
   - Irodori Multi-Blank (2-3 inline blanks) + Free Typing Guided Writing
   ========================================================================== */
(function (global) {
  "use strict";

  var SPEAK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  var BLANK_SPLIT_RE = /(（\s*）|\(\s*\)|_{2,}|＿{2,}|□+|【\s*】|\[\s*\])/g;
  var BLANK_TEST_RE = /^(?:（\s*）|\(\s*\)|_{2,}|＿{2,}|□+|【\s*】|\[\s*\])$/;
  var SPEED_RATES = [1.15, 1.0, 0.85, 0.7];

  function getActiveRate() {
    if (global.JP_AUDIO && typeof global.JP_AUDIO.getState === "function") {
      return global.JP_AUDIO.getState().rate;
    }
    return 1.0;
  }

  function formatRateLabel(r) {
    return Number(r).toFixed(2).replace(/\.00$/, ".0").replace(/0$/, "") + "x";
  }

  function buildSpeedControlHtml(groupAttr) {
    var activeRate = getActiveRate();
    var attr = groupAttr ? ' data-speed-group="' + esc(groupAttr) + '"' : "";
    var out = ['<div class="seg-control seg-compact seg-speed"' + attr + ' role="group" aria-label="語音播放速度">'];
    SPEED_RATES.forEach(function (r) {
      var isAct = Math.abs(activeRate - r) < 0.01;
      out.push(
        '<button type="button" class="seg-btn js-speed-btn' + (isAct ? " is-active" : "") + '" data-rate="' + r + '">' +
        formatRateLabel(r) +
        '</button>'
      );
    });
    out.push('</div>');
    return out.join("");
  }

  function bindSpeedControls(scopeEl, groupAttr, onPlayWithRate) {
    var selector = groupAttr ? '[data-speed-group="' + groupAttr + '"] .js-speed-btn' : ".js-speed-btn";
    scopeEl.querySelectorAll(selector).forEach(function (btn) {
      btn.addEventListener("click", function () {
        var r = parseFloat(btn.getAttribute("data-rate"));
        if (!isFinite(r)) return;
        if (global.JP_AUDIO && typeof global.JP_AUDIO.setRate === "function") {
          global.JP_AUDIO.setRate(r);
        }
        scopeEl.querySelectorAll(".js-speed-btn").forEach(function (other) {
          var or = parseFloat(other.getAttribute("data-rate"));
          other.classList.toggle("is-active", Math.abs(or - r) < 0.01);
        });
        if (typeof onPlayWithRate === "function") onPlayWithRate(r);
      });
    });
  }

  var audioCtx = null;

  function getAudioCtx() {
    try {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      return audioCtx;
    } catch (_e) {
      return null;
    }
  }

  function playSfx(kind, combo) {
    var ctx = getAudioCtx();
    if (!ctx) return;
    try {
      var now = ctx.currentTime;
      if (kind === "match") {
        var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];
        var idx = Math.min(scale.length - 1, Math.max(0, (combo || 1) - 1));
        var freq = scale[idx];
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.11);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.23);
      } else if (kind === "error") {
        var oscE = ctx.createOscillator();
        var gainE = ctx.createGain();
        oscE.type = "sawtooth";
        oscE.frequency.setValueAtTime(195, now);
        oscE.frequency.linearRampToValueAtTime(135, now + 0.16);
        gainE.gain.setValueAtTime(0.09, now);
        gainE.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        oscE.connect(gainE);
        gainE.connect(ctx.destination);
        oscE.start(now);
        oscE.stop(now + 0.19);
      } else if (kind === "clear") {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = "triangle";
          o.frequency.setValueAtTime(f, now + i * 0.08);
          g.gain.setValueAtTime(0.14, now + i * 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.24);
          o.connect(g);
          g.connect(ctx.destination);
          o.start(now + i * 0.08);
          o.stop(now + i * 0.08 + 0.25);
        });
      }
    } catch (_e) {}
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Align furigana STRICTLY over kanji spans (and optional numeric counters like 3日),
   * never absorbing preceding hiragana/katakana particles.
   */
  function renderRuby(rubyStr) {
    if (!rubyStr) return "";
    return esc(rubyStr).replace(
      /([0-9０-９]*[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff々〆〇ヶ]+)《([^《》]+)》/g,
      "<ruby>$1<rt>$2</rt></ruby>"
    );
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

  function getWritingBlanksSpec(task) {
    if (Array.isArray(task.fillBlanks) && task.fillBlanks.length > 0) {
      return task.fillBlanks;
    }
    if (Array.isArray(task.fillAnswers) && task.fillAnswers.length > 0) {
      return [task.fillAnswers];
    }
    return [];
  }

  function gradeWriting(task, mode, inputVal) {
    if (mode === "fill") {
      var blanksSpec = getWritingBlanksSpec(task);
      var values = Array.isArray(inputVal) ? inputVal : [String(inputVal || "")];
      var allEmpty = values.every(function (v) { return !String(v || "").trim(); });
      if (allEmpty) {
        return { ok: false, feedback: "請先在空格中輸入日文答案再送出檢查。", blankResults: [] };
      }

      var blankResults = blanksSpec.map(function (acceptedList, idx) {
        var userRaw = String(values[idx] || "").trim();
        var userNorm = normalizeJp(userRaw);
        var ok = Boolean(userNorm) && acceptedList.some(function (ans) {
          return normalizeJp(ans) === userNorm;
        });
        return {
          index: idx,
          ok: ok,
          expected: acceptedList
        };
      });

      var correctCount = blankResults.filter(function (r) { return r.ok; }).length;
      if (correctCount === blankResults.length && blankResults.length > 0) {
        return {
          ok: true,
          feedback: "全部 " + blankResults.length + " 格皆正確！已準確掌握本課文法與詞彙。",
          blankResults: blankResults
        };
      }

      var wrongHints = blankResults
        .filter(function (r) { return !r.ok; })
        .map(function (r) { return "第 " + (r.index + 1) + " 格：「" + r.expected.join("／") + "」"; })
        .join("；");
      return {
        ok: false,
        feedback: "答對 " + correctCount + " / " + blankResults.length + " 格。參考解答：" + wrongHints + "。",
        blankResults: blankResults
      };
    }

    var raw = String(inputVal || "").trim();
    if (!raw) {
      return { ok: false, feedback: "請先輸入日文句子再送出檢查。" };
    }
    var norm = normalizeJp(raw);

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
  // Render & Bind a Single Multiple-Choice Question Card (with JA/ZH Switch)
  // -------------------------------------------------------------------------
  function mountChoiceCard(container, config) {
    // config: { badge, level, promptHtml, subHtml, audioOpts, audioSequence, answerAudioOpts,
    //           options, answer,
    //           bilingual?: { promptJa, promptRuby, optionsJa, optionsRuby, answerJa, defaultLang },
    //           revealRuby, revealJa, explanation, onResult(isCorrect) }
    var bi = config.bilingual && Array.isArray(config.bilingual.optionsJa) && config.bilingual.optionsJa.length === 4
      ? config.bilingual
      : null;
    var hasAudioSeq = Array.isArray(config.audioSequence) && config.audioSequence.length > 0;
    var hasPreAudio = Boolean(config.audioOpts) || hasAudioSeq;

    var lang = bi ? (bi.defaultLang === "zh" ? "zh" : "ja") : "zh";
    var answered = false;
    var chosenOrigIdx = null;
    var isCorrectFinal = false;

    // Shuffle indices once so switching JA <-> ZH preserves order and selection
    var origOptions = config.options || [];
    var order = shuffle(origOptions.map(function (_o, idx) { return idx; }));

    function getCorrectOrigIdx() {
      var ansZh = String(config.answer || "").trim();
      for (var i = 0; i < origOptions.length; i++) {
        if (String(origOptions[i] || "").trim() === ansZh) return i;
      }
      if (bi) {
        var ansJa = String(bi.answerJa || "").trim();
        for (var j = 0; j < bi.optionsJa.length; j++) {
          if (String(bi.optionsJa[j] || "").trim() === ansJa) return j;
        }
      }
      return 0;
    }

    var correctOrigIdx = getCorrectOrigIdx();

    function render() {
      var html = [];
      html.push('<div class="quiz-card' + (answered ? (isCorrectFinal ? " is-correct" : " is-wrong") : "") + '">');
      html.push('<div class="card-head" style="align-items:center;margin-bottom:6px;">');
      html.push('<div class="card-meta-row" style="margin:0;">');
      if (config.badge) html.push('<span class="tag-pill">' + esc(config.badge) + '</span>');
      if (config.level) html.push('<span class="tag-pill level-' + esc(config.level) + '">' + esc(config.level) + '</span>');
      html.push('</div>');

      if (bi) {
        html.push('<div class="seg-control seg-compact" aria-label="題目語言切換">');
        html.push('<button type="button" class="seg-btn js-lang-btn' + (lang === "ja" ? " is-active" : "") + '" data-lang="ja">日文</button>');
        html.push('<button type="button" class="seg-btn js-lang-btn' + (lang === "zh" ? " is-active" : "") + '" data-lang="zh">中文</button>');
        html.push('</div>');
      }
      html.push('</div>');

      if (hasPreAudio) {
        html.push('<div class="shadow-group" style="margin:8px 0;">');
        html.push('<button type="button" class="speak-btn js-q-play">' + SPEAK_SVG + '<span>播放題目語音</span></button>');
        html.push(buildSpeedControlHtml("q-pre"));
        html.push('</div>');
      }

      if (bi && lang === "ja") {
        var pHtml = bi.promptRuby ? renderRuby(bi.promptRuby) : esc(bi.promptJa || "");
        html.push('<div class="quiz-prompt-row">');
        html.push('<div class="quiz-prompt jp-text" style="margin:0;flex:1;">' + pHtml + '</div>');
        if (bi.promptJa) {
          html.push('<button type="button" class="icon-btn js-prompt-speak" title="朗讀日文題目" aria-label="朗讀日文題目">' + SPEAK_SVG + '</button>');
        }
        html.push('</div>');
      } else if (config.promptHtml) {
        html.push('<div class="quiz-prompt jp-text">' + config.promptHtml + '</div>');
      }
      if (config.subHtml) html.push('<div class="section-sub">' + config.subHtml + '</div>');

      html.push('<div class="option-grid">');
      order.forEach(function (origIdx) {
        var textPlain = (bi && lang === "ja") ? bi.optionsJa[origIdx] : origOptions[origIdx];
        var labelHtml = (bi && lang === "ja")
          ? (bi.optionsRuby && bi.optionsRuby[origIdx] ? renderRuby(bi.optionsRuby[origIdx]) : esc(textPlain))
          : esc(textPlain);

        var cls = "option-btn js-opt";
        if (answered) {
          if (origIdx === correctOrigIdx) cls += " is-correct";
          else if (origIdx === chosenOrigIdx && !isCorrectFinal) cls += " is-wrong";
        }

        html.push('<div style="display:flex;gap:8px;align-items:stretch;">');
        html.push('<button type="button" class="' + cls + '" data-orig="' + origIdx + '" style="flex:1;"' + (answered ? " disabled" : "") + '><span class="jp-text">' + labelHtml + '</span></button>');
        if (hasJapanese(textPlain)) {
          html.push('<button type="button" class="icon-btn js-opt-speak" data-orig="' + origIdx + '" title="聽此選項發音" aria-label="聽此選項發音">' + SPEAK_SVG + '</button>');
        }
        html.push('</div>');
      });
      html.push('</div>');

      if (answered) {
        var ansDisplay = (bi && lang === "ja") ? bi.optionsJa[correctOrigIdx] : origOptions[correctOrigIdx];
        var revealAudio = config.revealRuby
          ? '<p class="jp-text" style="margin:8px 0 4px;">' + renderRuby(config.revealRuby) + '</p>'
          : (config.revealJa ? '<p class="jp-text" style="margin:8px 0 4px;">' + esc(config.revealJa) + '</p>' : "");
        html.push('<div class="feedback-box ' + (isCorrectFinal ? "is-ok" : "is-err") + '">');
        html.push('<strong>' + (isCorrectFinal ? "答對了！" : "答錯了 — 正確答案：「" + esc(ansDisplay) + "」（已排入多週錯題複習）") + '</strong>');
        html.push(revealAudio);
        if (config.answerAudioOpts) {
          html.push('<div class="shadow-group" style="margin:8px 0 4px;"><button type="button" class="speak-btn js-ans-play">' + SPEAK_SVG + '<span>播放正確句語音</span></button>' + buildSpeedControlHtml("q-ans") + '</div>');
        }
        html.push('<p style="margin:6px 0 0;">' + esc(config.explanation || "") + '</p>');
        html.push('</div>');
      }
      html.push('</div>');

      container.innerHTML = html.join("");
      var cardEl = container.firstElementChild;

      cardEl.querySelectorAll(".js-lang-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          lang = btn.getAttribute("data-lang");
          render();
        });
      });

      var promptSpeak = cardEl.querySelector(".js-prompt-speak");
      if (promptSpeak && bi && bi.promptJa) {
        promptSpeak.addEventListener("click", function () {
          if (global.JP_AUDIO) global.JP_AUDIO.play({ text: bi.promptJa });
        });
      }

      if (hasPreAudio) {
        var playBtn = cardEl.querySelector(".js-q-play");
        var playPreAt = function (rate) {
          if (!global.JP_AUDIO) return;
          if (hasAudioSeq) {
            var seqOpts = { shadowing: false, gapMs: 320 };
            if (typeof rate === "number") seqOpts.rate = rate;
            global.JP_AUDIO.playSequence(config.audioSequence, seqOpts);
          } else {
            var singleOpts = typeof rate === "number"
              ? Object.assign({}, config.audioOpts, { rate: rate })
              : config.audioOpts;
            global.JP_AUDIO.play(singleOpts);
          }
        };
        if (playBtn) {
          playBtn.addEventListener("click", function () { playPreAt(); });
        }
        bindSpeedControls(cardEl, "q-pre", function (r) { playPreAt(r); });
      }

      if (answered && config.answerAudioOpts) {
        var ansPlayBtn = cardEl.querySelector(".js-ans-play");
        if (ansPlayBtn) {
          ansPlayBtn.addEventListener("click", function () {
            if (global.JP_AUDIO) global.JP_AUDIO.play(config.answerAudioOpts);
          });
        }
        bindSpeedControls(cardEl, "q-ans", function (r) {
          if (global.JP_AUDIO) global.JP_AUDIO.play(Object.assign({}, config.answerAudioOpts, { rate: r }));
        });
      }

      cardEl.querySelectorAll(".js-opt-speak").forEach(function (btn) {
        btn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          var oi = Number(btn.getAttribute("data-orig"));
          var text = (bi && lang === "ja") ? bi.optionsJa[oi] : origOptions[oi];
          if (global.JP_AUDIO) global.JP_AUDIO.play({ text: text });
        });
      });

      cardEl.querySelectorAll(".js-opt").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (answered) return;
          answered = true;
          chosenOrigIdx = Number(btn.getAttribute("data-orig"));
          isCorrectFinal = chosenOrigIdx === correctOrigIdx;
          playSfx(isCorrectFinal ? "match" : "error", 2);
          render();
          if (typeof config.onResult === "function") config.onResult(isCorrectFinal);
        });
      });
    }

    render();
  }

  // -------------------------------------------------------------------------
  // Render & Bind Word Bank / Audio Word Bank Card
  // -------------------------------------------------------------------------
  function mountWordBankCard(container, config) {
    var pool = shuffle((config.answerTokens || []).concat(config.distractors || []).map(function (t, i) {
      return { uid: "wb_" + i, text: t };
    }));
    var tray = [];
    var checked = false;
    var isCorrectFinal = false;

    function render() {
      var usedMap = {};
      tray.forEach(function (x) { usedMap[x.uid] = true; });

      var html = [];
      html.push('<div class="quiz-card' + (checked ? (isCorrectFinal ? " is-correct" : " is-wrong") : "") + '">');
      html.push('<div class="card-meta-row">');
      html.push('<span class="tag-pill">' + esc(config.badge || "字卡組句") + '</span>');
      html.push('<span class="tag-pill level-' + esc(config.level) + '">' + esc(config.level) + '</span>');
      html.push('</div>');

      if (config.audioOpts) {
        html.push('<div class="shadow-group" style="margin:8px 0;">');
        html.push('<button type="button" class="speak-btn js-wb-play">' + SPEAK_SVG + '<span>' + (config.audioOnly ? "播放聽力原句" : "聽提示語音") + '</span></button>');
        html.push(buildSpeedControlHtml("wb"));
        html.push('</div>');
      }

      html.push('<div class="quiz-prompt">' + esc(config.promptZh) + '</div>');

      html.push('<div class="word-tray">');
      if (!tray.length) {
        html.push('<span style="font-size:15px;color:var(--ink-muted);align-self:center;">請點擊下方詞塊依序組出日文句子</span>');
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
      } else {
        html.push('<div class="feedback-box ' + (isCorrectFinal ? "is-ok" : "is-err") + '">');
        html.push('<strong>' + (isCorrectFinal ? "完全正確！" : "語順有誤（已排入多週錯題複習）") + '</strong>');
        html.push('<p class="jp-text" style="margin:8px 0 4px;">' + renderRuby(config.targetRuby || config.targetJa) + '</p>');
        html.push('<p style="margin:0;">' + esc(config.explanation || "") + '</p>');
        html.push('</div>');
      }
      html.push('</div>');

      container.innerHTML = html.join("");
      var card = container.firstElementChild;

      var playBtn = card.querySelector(".js-wb-play");
      if (playBtn) playBtn.addEventListener("click", function () { if (global.JP_AUDIO) global.JP_AUDIO.play(config.audioOpts); });
      bindSpeedControls(card, "wb", function (r) {
        if (global.JP_AUDIO && config.audioOpts) {
          global.JP_AUDIO.play(Object.assign({}, config.audioOpts, { rate: r }));
        }
      });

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
          isCorrectFinal = joined === config.targetJa;
          playSfx(isCorrectFinal ? "match" : "error", 3);
          render();
          if (global.JP_AUDIO && config.audioOpts) global.JP_AUDIO.play(config.audioOpts);
          if (typeof config.onResult === "function") config.onResult(isCorrectFinal);
        });
      }
    }

    render();
  }

  // -------------------------------------------------------------------------
  // Duolingo Match Madness-Inspired Tap-to-Match Game
  // - Bidirectional selection (Left->Right OR Right->Left)
  // - Fixed 4-5 row grid with smooth in-place refill from pool
  // - Tactile 3D buttons, Combo streak, Shake error, Rising-pitch WebAudio SFX
  // - Timer & Replay challenge
  // -------------------------------------------------------------------------
  function mountMatchPairsCard(container, config) {
    // config: { level?, badgeLabel?, hideReviewBadge?, promptZh?, pairs, reviewPool?, targetCount?,
    //           audioMapByWord?, hideReading?, requeueOnError?, timeLimitSec?, explanation?, onResult?, onComplete? }
    var basePairsRaw = Array.isArray(config.pairs) ? config.pairs : [];
    var reviewPoolRaw = Array.isArray(config.reviewPool) ? config.reviewPool : [];
    var targetCount = typeof config.targetCount === "number" && config.targetCount > 0
      ? config.targetCount
      : Math.max(basePairsRaw.length, reviewPoolRaw.length > 0 ? 20 : basePairsRaw.length);
    var requeueOnError = Boolean(config.requeueOnError);
    var timeLimitSec = typeof config.timeLimitSec === "number" && config.timeLimitSec > 0 ? config.timeLimitSec : 0;
    var badgeLabel = config.badgeLabel || "節奏配對";
    var hideReviewBadge = Boolean(config.hideReviewBadge);

    var audioMap = Object.assign({}, config.audioMapByWord || {});
    reviewPoolRaw.forEach(function (item) {
      if (item && item.ja && item.audioPath && !audioMap[item.ja]) {
        audioMap[item.ja] = item.audioPath;
      }
    });

    var prevReviewKeys = {};
    var prevOrderSig = "";
    var activePairs = [];
    var roundReviewCount = 0;
    var boardSize = 4;

    var queue = [];
    var leftSlots = [];
    var rightSlots = [];
    var selectedLeftSlot = null;
    var selectedRightSlot = null;
    var matchedCount = 0;
    var mistakes = 0;
    var requeuedCount = 0;
    var requeueNotice = "";
    var combo = 0;
    var maxCombo = 0;
    var finished = false;
    var timedOut = false;
    var reportedOnce = false;
    var startedAt = null;
    var elapsedSec = 0;
    var timerHandle = null;
    var lockInput = false;
    var fxState = { okL: null, okR: null, errL: null, errR: null, refillL: null, refillR: null };

    function samplePairs() {
      var usedJa = {};
      var usedZh = {};
      var chosen = [];

      // 1. Prioritize current lesson's mandatory pairs
      basePairsRaw.forEach(function (p) {
        if (!p || !p.ja || !p.zh) return;
        var jaKey = String(p.ja).trim();
        var zhKey = String(p.zh).trim();
        if (!jaKey || !zhKey || usedJa[jaKey] || usedZh[zhKey]) return;
        if (chosen.length >= targetCount) return;
        usedJa[jaKey] = true;
        usedZh[zhKey] = true;
        chosen.push({ ja: jaKey, reading: p.reading || "", zh: zhKey, isReview: false });
      });

      var baseCount = chosen.length;
      var needed = Math.max(0, targetCount - baseCount);
      var newReviewKeys = {};

      // 2. Top up from past learned vocab pool (preferring unseen-in-prev-round & difficulty-matched)
      if (needed > 0 && reviewPoolRaw.length > 0) {
        var freshPref = [];
        var freshOther = [];
        var prevPref = [];
        var prevOther = [];

        reviewPoolRaw.forEach(function (p) {
          if (!p || !p.ja || !p.zh) return;
          var jaKey = String(p.ja).trim();
          var zhKey = String(p.zh).trim();
          if (!jaKey || !zhKey || usedJa[jaKey] || usedZh[zhKey]) return;
          var wasPrev = Boolean(prevReviewKeys[jaKey]);
          var isPref = p.preferred !== false;
          if (!wasPrev && isPref) freshPref.push(p);
          else if (!wasPrev) freshOther.push(p);
          else if (isPref) prevPref.push(p);
          else prevOther.push(p);
        });

        var orderedBuckets = shuffle(freshPref)
          .concat(shuffle(freshOther))
          .concat(shuffle(prevPref))
          .concat(shuffle(prevOther));

        for (var i = 0; i < orderedBuckets.length && chosen.length < targetCount; i++) {
          var cand = orderedBuckets[i];
          var cJa = String(cand.ja).trim();
          var cZh = String(cand.zh).trim();
          if (usedJa[cJa] || usedZh[cZh]) continue;
          usedJa[cJa] = true;
          usedZh[cZh] = true;
          newReviewKeys[cJa] = true;
          chosen.push({ ja: cJa, reading: cand.reading || "", zh: cZh, isReview: true });
        }
      }

      prevReviewKeys = newReviewKeys;
      roundReviewCount = chosen.length - baseCount;

      // 3. Shuffle order and avoid repeating exact previous order
      var shuffled = shuffle(chosen);
      if (shuffled.length > 1 && prevOrderSig) {
        for (var tries = 0; tries < 6; tries++) {
          var sig = shuffled.map(function (x) { return x.ja; }).join("|");
          if (sig !== prevOrderSig) break;
          shuffled = shuffle(chosen);
        }
      }
      prevOrderSig = shuffled.map(function (x) { return x.ja; }).join("|");

      return shuffled.map(function (p, idx) {
        return { id: idx, ja: p.ja, reading: p.reading, zh: p.zh, isReview: p.isReview };
      });
    }

    function stopTimer() {
      if (timerHandle) {
        clearInterval(timerHandle);
        timerHandle = null;
      }
    }

    function ensureTimerStarted() {
      if (startedAt !== null || finished) return;
      startedAt = Date.now();
      timerHandle = setInterval(function () {
        if (finished || !container.isConnected) { stopTimer(); return; }
        elapsedSec = (Date.now() - startedAt) / 1000;
        var el = container.querySelector(".js-match-timer");
        if (timeLimitSec > 0) {
          var leftSec = Math.max(0, timeLimitSec - elapsedSec);
          if (el) {
            el.textContent = "剩餘 " + leftSec.toFixed(1) + " 秒";
            el.classList.toggle("is-urgent", leftSec <= 10);
          }
          if (leftSec <= 0) {
            finished = true;
            timedOut = true;
            lockInput = false;
            stopTimer();
            playSfx("error", 0);
            if (!reportedOnce && typeof config.onResult === "function") {
              reportedOnce = true;
              config.onResult(false);
            }
            if (typeof config.onComplete === "function") {
              config.onComplete({
                passed: false,
                timedOut: true,
                matchedCount: matchedCount,
                total: activePairs.length,
                mistakes: mistakes,
                requeuedCount: requeuedCount,
                elapsedSec: timeLimitSec,
                maxCombo: maxCombo
              });
            }
            render();
          }
        } else if (el) {
          el.textContent = elapsedSec.toFixed(1) + " 秒";
        }
      }, 100);
    }

    function initGame() {
      stopTimer();
      activePairs = samplePairs();
      boardSize = Math.min(5, Math.max(4, activePairs.length <= 5 ? activePairs.length : 5));
      var initial = activePairs.slice(0, boardSize);
      queue = activePairs.slice(boardSize);

      leftSlots = shuffle(initial).map(function (p) { return { pair: p, cleared: false }; });
      rightSlots = shuffle(initial).map(function (p) { return { pair: p, cleared: false }; });
      selectedLeftSlot = null;
      selectedRightSlot = null;
      matchedCount = 0;
      mistakes = 0;
      requeuedCount = 0;
      requeueNotice = "";
      combo = 0;
      maxCombo = 0;
      finished = false;
      timedOut = false;
      startedAt = null;
      elapsedSec = 0;
      lockInput = false;
      fxState = { okL: null, okR: null, errL: null, errR: null, refillL: null, refillR: null };
      render();
    }

    function speakWord(pair) {
      if (!global.JP_AUDIO || !pair || !pair.ja) return;
      var path = audioMap[pair.ja] || "";
      var fallbackText = (pair.reading && String(pair.reading).trim()) ? pair.reading : pair.ja;
      global.JP_AUDIO.play({ audioPath: path, text: fallbackText });
    }

    function attemptMatch(lSlotIdx, rSlotIdx) {
      var lItem = leftSlots[lSlotIdx];
      var rItem = rightSlots[rSlotIdx];
      if (!lItem || !rItem || lItem.cleared || rItem.cleared) return;

      lockInput = true;
      selectedLeftSlot = null;
      selectedRightSlot = null;

      if (lItem.pair.id === rItem.pair.id) {
        combo++;
        if (combo > maxCombo) maxCombo = combo;
        matchedCount++;
        requeueNotice = "";
        playSfx("match", combo);
        fxState = { okL: lSlotIdx, okR: rSlotIdx, errL: null, errR: null, refillL: null, refillR: null };
        render();

        setTimeout(function () {
          if (finished || !container.isConnected) return;
          if (queue.length > 0) {
            var nextPair = queue.shift();
            leftSlots[lSlotIdx] = { pair: nextPair, cleared: false };
            rightSlots[rSlotIdx] = { pair: nextPair, cleared: false };
            // Swap right slot with another active right slot so new pair doesn't always sit on same row
            var activeRightIndices = [];
            rightSlots.forEach(function (s, idx) {
              if (!s.cleared && idx !== rSlotIdx) activeRightIndices.push(idx);
            });
            var placedR = rSlotIdx;
            if (activeRightIndices.length > 0) {
              var swapIdx = activeRightIndices[Math.floor(Math.random() * activeRightIndices.length)];
              var tmp = rightSlots[rSlotIdx];
              rightSlots[rSlotIdx] = rightSlots[swapIdx];
              rightSlots[swapIdx] = tmp;
              placedR = swapIdx;
            }
            fxState = { okL: null, okR: null, errL: null, errR: null, refillL: lSlotIdx, refillR: placedR };
          } else {
            leftSlots[lSlotIdx].cleared = true;
            rightSlots[rSlotIdx].cleared = true;
            fxState = { okL: null, okR: null, errL: null, errR: null, refillL: null, refillR: null };
          }

          if (matchedCount >= activePairs.length) {
            finished = true;
            timedOut = false;
            stopTimer();
            elapsedSec = startedAt ? (Date.now() - startedAt) / 1000 : 0;
            playSfx("clear", combo);
            if (!reportedOnce && typeof config.onResult === "function") {
              reportedOnce = true;
              config.onResult(requeueOnError ? true : mistakes === 0);
            }
            if (typeof config.onComplete === "function") {
              config.onComplete({
                passed: true,
                timedOut: false,
                matchedCount: matchedCount,
                total: activePairs.length,
                mistakes: mistakes,
                requeuedCount: requeuedCount,
                elapsedSec: elapsedSec,
                maxCombo: maxCombo
              });
            }
          }
          lockInput = false;
          render();
        }, 320);
      } else {
        mistakes++;
        combo = 0;
        if (requeueOnError) {
          requeueNotice = "答錯！「" + lItem.pair.ja + "」已放回牌堆底層";
        }
        playSfx("error", 0);
        fxState = { okL: null, okR: null, errL: lSlotIdx, errR: rSlotIdx, refillL: null, refillR: null };
        render();
        setTimeout(function () {
          if (finished || !container.isConnected) return;
          if (requeueOnError) {
            var matchRIdx = -1;
            for (var ri = 0; ri < rightSlots.length; ri++) {
              if (!rightSlots[ri].cleared && rightSlots[ri].pair.id === lItem.pair.id) {
                matchRIdx = ri;
                break;
              }
            }
            if (queue.length > 0 && matchRIdx !== -1) {
              var wrongPair = lItem.pair;
              queue.push(wrongPair);
              requeuedCount++;
              var replacement = queue.shift();
              leftSlots[lSlotIdx] = { pair: replacement, cleared: false };
              rightSlots[matchRIdx] = { pair: replacement, cleared: false };
              var activeRightIdx = [];
              rightSlots.forEach(function (s, idx) {
                if (!s.cleared && idx !== matchRIdx) activeRightIdx.push(idx);
              });
              var placedR2 = matchRIdx;
              if (activeRightIdx.length > 0) {
                var swapIdx2 = activeRightIdx[Math.floor(Math.random() * activeRightIdx.length)];
                var tmpR = rightSlots[matchRIdx];
                rightSlots[matchRIdx] = rightSlots[swapIdx2];
                rightSlots[swapIdx2] = tmpR;
                placedR2 = swapIdx2;
              }
              fxState = { okL: null, okR: null, errL: null, errR: null, refillL: lSlotIdx, refillR: placedR2 };
            } else {
              requeuedCount++;
              var activeIdx = [];
              var activePairsOnRight = [];
              rightSlots.forEach(function (s, idx) {
                if (!s.cleared) {
                  activeIdx.push(idx);
                  activePairsOnRight.push(s.pair);
                }
              });
              if (activeIdx.length > 1) {
                var reshuffled = shuffle(activePairsOnRight);
                activeIdx.forEach(function (slotIdx, k) {
                  rightSlots[slotIdx] = { pair: reshuffled[k], cleared: false };
                });
              }
              fxState = { okL: null, okR: null, errL: null, errR: null, refillL: null, refillR: null };
            }
          } else {
            fxState = { okL: null, okR: null, errL: null, errR: null, refillL: null, refillR: null };
          }
          lockInput = false;
          render();
        }, 420);
      }
    }

    function render() {
      var remaining = Math.max(0, activePairs.length - matchedCount);
      var pct = activePairs.length ? Math.round((matchedCount / activePairs.length) * 100) : 100;
      var hideReading = Boolean(config.hideReading);

      var cardStateCls = "";
      if (finished) {
        if (timedOut) cardStateCls = " is-wrong";
        else if (requeueOnError || mistakes === 0) cardStateCls = " is-correct";
        else cardStateCls = " is-wrong";
      }

      var html = [];
      html.push('<div class="quiz-card match-arcade' + cardStateCls + '">');

      // Arcade HUD bar
      html.push('<div class="match-hud">');
      html.push('<div class="card-meta-row" style="margin:0;">');
      html.push('<span class="tag-pill tier-core">' + esc(badgeLabel) + '</span>');
      if (config.level) {
        html.push('<span class="tag-pill level-' + esc(config.level) + '">' + esc(config.level) + '</span>');
      }
      html.push('<span class="tag-pill">剩餘 ' + remaining + ' / ' + activePairs.length + ' 組</span>');
      if (roundReviewCount > 0 && !hideReviewBadge) {
        html.push('<span class="tag-pill">含過往複習 ' + roundReviewCount + ' 詞</span>');
      }
      html.push('</div>');
      html.push('<div class="match-hud-right">');
      if (combo >= 2) {
        html.push('<span class="combo-badge">Combo ×' + combo + '</span>');
      }
      if (timeLimitSec > 0) {
        var leftSecNow = Math.max(0, timeLimitSec - elapsedSec);
        html.push('<span class="match-timer js-match-timer' + (leftSecNow <= 10 ? " is-urgent" : "") + '">剩餘 ' + leftSecNow.toFixed(1) + ' 秒</span>');
      } else {
        html.push('<span class="match-timer js-match-timer">' + elapsedSec.toFixed(1) + ' 秒</span>');
      }
      html.push('</div>');
      html.push('</div>');

      // Progress bar
      html.push('<div class="match-progress-track"><div class="match-progress-fill" style="width:' + pct + '%;"></div></div>');

      if (requeueOnError && requeueNotice && !finished) {
        html.push('<div class="vc-requeue-banner">' + esc(requeueNotice) + '（牌堆尚有 ' + queue.length + ' 張）</div>');
      }

      html.push('<div class="quiz-prompt" style="margin:10px 0 12px;">' + esc(config.promptZh || "點選對應的日文與中文卡片快速配對消除（左右皆可先點）") + '</div>');

      html.push('<div class="match-columns">');
      // Left: Japanese tiles
      html.push('<div class="match-col">');
      leftSlots.forEach(function (slot, sIdx) {
        var cls = "match-tile js-m-left";
        if (slot.cleared) cls += " is-cleared";
        else if (fxState.okL === sIdx) cls += " is-pop-ok";
        else if (fxState.errL === sIdx) cls += " is-shake-err";
        else if (selectedLeftSlot === sIdx) cls += " is-selected";
        if (fxState.refillL === sIdx) cls += " is-refill-in";
        html.push(
          '<button type="button" class="' + cls + '" data-slot="' + sIdx + '"' + (slot.cleared ? " disabled" : "") + '>' +
          '<span class="match-ja">' + esc(slot.pair.ja) + '</span>' +
          (!hideReading && slot.pair.reading ? '<span class="match-reading">' + esc(slot.pair.reading) + '</span>' : '') +
          '</button>'
        );
      });
      html.push('</div>');

      // Right: Chinese tiles
      html.push('<div class="match-col">');
      rightSlots.forEach(function (slot, sIdx) {
        var cls = "match-tile match-tile-zh js-m-right";
        if (slot.cleared) cls += " is-cleared";
        else if (fxState.okR === sIdx) cls += " is-pop-ok";
        else if (fxState.errR === sIdx) cls += " is-shake-err";
        else if (selectedRightSlot === sIdx) cls += " is-selected";
        if (fxState.refillR === sIdx) cls += " is-refill-in";
        html.push(
          '<button type="button" class="' + cls + '" data-slot="' + sIdx + '"' + (slot.cleared ? " disabled" : "") + '>' +
          '<span>' + esc(slot.pair.zh) + '</span>' +
          '</button>'
        );
      });
      html.push('</div>');
      html.push('</div>');

      if (finished) {
        var isPass = !timedOut && (requeueOnError || mistakes === 0);
        var summaryTitle = "";
        var summaryDetail = "";
        if (timedOut) {
          summaryTitle = "時間到！挑戰失敗（已清空 " + matchedCount + " / " + activePairs.length + " 組）";
          summaryDetail = "誤配 <strong>" + mistakes + " 次</strong> ・ 最高連擊 <strong>Combo ×" + maxCombo + "</strong>";
        } else if (requeueOnError) {
          summaryTitle = mistakes === 0 ? "完美零失誤過關！全部 " + activePairs.length + " 張已清空！" : "過關！全部 " + activePairs.length + " 張已清空！（誤配 " + mistakes + " 次）";
          var leftHint = timeLimitSec > 0 ? "（剩餘 " + Math.max(0, timeLimitSec - elapsedSec).toFixed(1) + " 秒）" : "";
          summaryDetail = "耗時 <strong>" + elapsedSec.toFixed(1) + " 秒</strong>" + leftHint + " ・ 最高連擊 <strong>Combo ×" + maxCombo + "</strong>";
        } else {
          summaryTitle = mistakes === 0 ? "完美零失誤完賽！" : "配對完成！（誤配 " + mistakes + " 次）";
          summaryDetail = "耗時 <strong>" + elapsedSec.toFixed(1) + " 秒</strong> ・ 最高連擊 <strong>Combo ×" + maxCombo + "</strong>";
        }
        html.push('<div class="feedback-box ' + (isPass ? "is-ok" : "is-err") + '">');
        html.push('<div class="match-summary-row">');
        html.push('<div><strong>' + summaryTitle + '</strong>');
        html.push('<div style="font-size:14px;margin-top:4px;">' + summaryDetail + '</div></div>');
        html.push('<button type="button" class="btn btn-sm btn-primary js-match-replay">再挑戰一次</button>');
        html.push('</div>');
        if (config.explanation) {
          html.push('<p style="margin:8px 0 0;">' + esc(config.explanation) + '</p>');
        }
        html.push('</div>');
      }
      html.push('</div>');

      container.innerHTML = html.join("");
      var card = container.firstElementChild;

      card.querySelectorAll(".js-m-left").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (lockInput || finished) return;
          ensureTimerStarted();
          var sIdx = Number(btn.getAttribute("data-slot"));
          if (leftSlots[sIdx].cleared) return;
          speakWord(leftSlots[sIdx].pair);
          if (selectedLeftSlot === sIdx) {
            selectedLeftSlot = null;
            render();
            return;
          }
          selectedLeftSlot = sIdx;
          if (selectedRightSlot !== null) {
            attemptMatch(selectedLeftSlot, selectedRightSlot);
          } else {
            render();
          }
        });
      });

      card.querySelectorAll(".js-m-right").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (lockInput || finished) return;
          ensureTimerStarted();
          var sIdx = Number(btn.getAttribute("data-slot"));
          if (rightSlots[sIdx].cleared) return;
          if (selectedRightSlot === sIdx) {
            selectedRightSlot = null;
            render();
            return;
          }
          selectedRightSlot = sIdx;
          if (selectedLeftSlot !== null) {
            attemptMatch(selectedLeftSlot, selectedRightSlot);
          } else {
            render();
          }
        });
      });

      var replayBtn = card.querySelector(".js-match-replay");
      if (replayBtn) {
        replayBtn.addEventListener("click", function () { initGame(); });
      }
    }

    initGame();
    return { destroy: stopTimer, replay: initGame };
  }

  // -------------------------------------------------------------------------
  // Render & Bind Irodori Multi-Blank (2-3 blanks) + Free Typing Writing Card
  // -------------------------------------------------------------------------
  function mountWritingCard(container, config) {
    // config: { task, grammarItem, vocabItems, defaultMode?, defaultShowScaffold?, onResult(isCorrect) }
    var task = config.task;
    var blanksSpec = getWritingBlanksSpec(task);
    var mode = config.defaultMode === "free" ? "free" : "fill";
    var showScaffold = Boolean(config.defaultShowScaffold);
    var blankValues = blanksSpec.map(function () { return ""; });
    var freeVal = "";
    var graded = null;
    var reported = false;

    function buildInlineBlanksHtml() {
      var parts = String(task.fillPromptJa || "").split(BLANK_SPLIT_RE);
      var bIdx = 0;
      var out = [];
      parts.forEach(function (part) {
        if (!part) return;
        if (BLANK_TEST_RE.test(part)) {
          var idx = bIdx++;
          var val = blankValues[idx] || "";
          var stateCls = "";
          if (graded && Array.isArray(graded.blankResults) && graded.blankResults[idx]) {
            stateCls = graded.blankResults[idx].ok ? " is-ok" : " is-err";
          }
          out.push(
            '<input type="text" class="inline-blank-input js-w-blank' + stateCls + '" ' +
            'data-bidx="' + idx + '" placeholder="空格 ' + (idx + 1) + '" ' +
            'aria-label="第 ' + (idx + 1) + ' 格填空" value="' + esc(val) + '">'
          );
        } else {
          out.push('<span>' + esc(part) + '</span>');
        }
      });
      return out.join("");
    }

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

      html.push('<div class="shadow-group" style="justify-content:space-between;margin-bottom:12px;">');
      html.push('<div class="seg-control">');
      html.push('<button type="button" class="seg-btn js-w-mode' + (mode === "fill" ? " is-active" : "") + '" data-mode="fill">半引導填空（' + Math.max(1, blanksSpec.length) + ' 格）</button>');
      html.push('<button type="button" class="seg-btn js-w-mode' + (mode === "free" ? " is-active" : "") + '" data-mode="free">自由造句輸入</button>');
      html.push('</div>');
      html.push('<button type="button" class="btn btn-sm js-w-scaffold">' + (showScaffold ? "隱藏句型骨架" : "查看句型骨架提示") + '</button>');
      html.push('</div>');

      if (showScaffold) {
        html.push('<div class="scaffold-box">');
        html.push('<div><strong>句型骨架：</strong><span class="jp-text">' + esc(task.scaffoldJa) + '</span></div>');
        html.push('<div style="margin-top:6px;color:var(--ink-secondary);">' + esc(task.scaffoldHintZh) + '</div>');
        html.push('</div>');
      }

      if (mode === "fill") {
        html.push('<div class="writing-blanks-box">');
        html.push('<div style="font-size:14px;color:var(--ink-muted);margin-bottom:8px;">請在句中各空格填入正確日文（支援漢字或純假名）：</div>');
        html.push('<div class="writing-blanks-sentence jp-text">' + buildInlineBlanksHtml() + '</div>');
        html.push('</div>');
      } else {
        html.push('<textarea class="writing-textarea js-w-free" placeholder="請依情境以日文造句（支援漢字或純假名）...">' + esc(freeVal) + '</textarea>');
      }

      html.push('<div class="shadow-group" style="margin-top:12px;">');
      html.push('<button type="button" class="btn btn-primary btn-sm js-w-check">送出批改</button>');
      html.push('<button type="button" class="btn btn-sm js-w-model">查看範文與發音</button>');
      html.push('</div>');

      if (graded) {
        html.push('<div class="feedback-box ' + (graded.ok ? "is-ok" : "is-err") + '">');
        html.push('<strong>' + esc(graded.feedback) + '</strong>');
        html.push('<div style="margin-top:10px;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">');
        html.push('<div><div style="font-size:13px;color:var(--ink-muted);">參考範文：</div><div class="jp-text ex-ja">' + renderRuby(task.modelRuby) + '</div><div class="ex-zh">' + esc(task.modelZh) + '</div></div>');
        html.push('<button type="button" class="speak-btn js-w-speak">' + SPEAK_SVG + '<span>朗讀</span></button>');
        html.push('</div>');
        html.push('<p style="margin:8px 0 0;">' + esc(task.explanation) + '</p>');
        html.push('</div>');
      }

      html.push('</div>');
      container.innerHTML = html.join("");
      var card = container.firstElementChild;

      card.querySelectorAll(".js-w-mode").forEach(function (btn) {
        btn.addEventListener("click", function () {
          mode = btn.getAttribute("data-mode");
          graded = null;
          render();
        });
      });

      var scBtn = card.querySelector(".js-w-scaffold");
      if (scBtn) scBtn.addEventListener("click", function () { showScaffold = !showScaffold; render(); });

      card.querySelectorAll(".js-w-blank").forEach(function (inp) {
        inp.addEventListener("input", function () {
          var bi = Number(inp.getAttribute("data-bidx"));
          blankValues[bi] = inp.value;
        });
      });

      var freeInp = card.querySelector(".js-w-free");
      if (freeInp) {
        freeInp.addEventListener("input", function () { freeVal = freeInp.value; });
      }

      var checkBtn = card.querySelector(".js-w-check");
      if (checkBtn) {
        checkBtn.addEventListener("click", function () {
          graded = gradeWriting(task, mode, mode === "fill" ? blankValues : freeVal);
          playSfx(graded.ok ? "match" : "error", 2);
          render();
          if (!reported && typeof config.onResult === "function") {
            reported = true;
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
    }

    render();
  }

  global.JP_QUIZ = {
    SPEAK_SVG: SPEAK_SVG,
    esc: esc,
    renderRuby: renderRuby,
    normalizeJp: normalizeJp,
    gradeWriting: gradeWriting,
    playSfx: playSfx,
    mountChoiceCard: mountChoiceCard,
    mountWordBankCard: mountWordBankCard,
    mountMatchPairsCard: mountMatchPairsCard,
    mountWritingCard: mountWritingCard
  };
})(window);

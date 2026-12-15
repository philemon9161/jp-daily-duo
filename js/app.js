/* ==========================================================================
   日々日本語 v3 — Main Application Controller (window.JP_APP)
   5 Tabs:
   1. today     — 7-Step Irodori Lesson Workspace (Vocab/Grammar/Examples+Shadowing+Mic/Reading/Listening/Writing/Quiz)
   2. calendar  — Monthly Japanese Hanko Calendar & Missed Lesson Makeup
   3. notebook  — Renshuu-Style Personal Vocab & Grammar Notebook + Flashcards / Quick Quiz
   4. review    — Multi-Week Active Mistake Recall Center (1d / 3d / 1w / 2w / 4w)
   5. profile   — Plan A Multi-User Profile Manager, Records & JSON Backup
   ========================================================================== */
(function (global) {
  "use strict";

  var WEEKDAY_JA = ["月", "火", "水", "木", "金", "土", "日"];
  var STEPS = [
    { key: "vocab", num: "一", label: "生字" },
    { key: "grammar", num: "二", label: "文法" },
    { key: "examples", num: "三", label: "例句跟讀" },
    { key: "reading", num: "四", label: "短文閱讀" },
    { key: "listening", num: "五", label: "互動聽力" },
    { key: "writing", num: "六", label: "引導寫作" },
    { key: "quiz", num: "七", label: "綜合練習" }
  ];

  var BOOKMARK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>';

  var appState = {
    tab: "today",
    currentDate: null,
    currentStep: "vocab",
    lessonCache: {},
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(), // 0-11
    calOnlyMissed: false,
    nbKind: "vocab",       // "vocab" | "grammar"
    nbFilter: "all",       // "all" | "bookmarked" | "noted" | "frequent"
    nbLevel: "ALL",
    nbQuery: "",
    activeSpeakingId: null,
    shadowPauseInfo: null
  };

  function esc(s) { return global.JP_QUIZ.esc(s); }
  function renderRuby(s) { return global.JP_QUIZ.renderRuby(s); }
  function speakSvg() { return global.JP_QUIZ.SPEAK_SVG; }

  function toast(msg) {
    var root = document.getElementById("toast-root");
    if (!root) return;
    var el = document.createElement("div");
    el.className = "toast-item";
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2800);
  }

  function getIndex() {
    return global.JP_V3_INDEX || { lessons: [], weeks: [], totalLessons: 0, totalVocab: 0, totalGrammar: 0 };
  }

  function getVocabBank() { return global.JP_V3_VOCAB || []; }
  function getGrammarBank() { return global.JP_V3_GRAMMAR || []; }

  function loadLessonByDate(dateStr) {
    if (global.JP_V3_LESSONS && global.JP_V3_LESSONS[dateStr]) {
      appState.lessonCache[dateStr] = global.JP_V3_LESSONS[dateStr];
      return Promise.resolve(appState.lessonCache[dateStr]);
    }
    if (appState.lessonCache[dateStr]) return Promise.resolve(appState.lessonCache[dateStr]);

    return new Promise(function (resolve, reject) {
      var idx = getIndex();
      var ver = idx.version || Date.now();
      var script = document.createElement("script");
      script.src = "data/lessons/" + dateStr + ".js?v=" + ver;
      script.onload = function () {
        var data = global.JP_V3_LESSONS && global.JP_V3_LESSONS[dateStr];
        if (data) {
          appState.lessonCache[dateStr] = data;
          resolve(data);
        } else {
          reject(new Error("找不到課程資料：" + dateStr));
        }
      };
      script.onerror = function () { reject(new Error("無法載入課程檔案：" + dateStr)); };
      document.head.appendChild(script);
    });
  }

  // -------------------------------------------------------------------------
  // Header Sync (Ruby Toggle, Rate, Profile Chip, Badges)
  // -------------------------------------------------------------------------
  function syncHeaderUI() {
    var prefs = global.JP_PROGRESS.getPrefs();
    var showRuby = prefs.showRuby !== false;
    document.body.classList.toggle("hide-ruby", !showRuby);

    var rubyBtn = document.getElementById("toggle-ruby-btn");
    var rubyBadge = document.getElementById("ruby-state-badge");
    if (rubyBtn) {
      rubyBtn.classList.toggle("is-on", showRuby);
      rubyBtn.setAttribute("aria-pressed", showRuby ? "true" : "false");
    }
    if (rubyBadge) rubyBadge.textContent = showRuby ? "ON" : "OFF";

    var rateBadge = document.getElementById("rate-state-badge");
    if (rateBadge && global.JP_AUDIO) {
      rateBadge.textContent = global.JP_AUDIO.getState().rate.toFixed(2).replace(/\.00$/, ".0").replace(/0$/, "") + "x";
    }

    var profile = global.JP_STORAGE.getActiveProfile();
    var sealEl = document.getElementById("header-profile-seal");
    var nameEl = document.getElementById("header-profile-name");
    if (sealEl) sealEl.textContent = profile.seal;
    if (nameEl) nameEl.textContent = profile.name;

    // Update missed & due review badges
    var allDates = (getIndex().lessons || []).map(function (l) { return l.date; });
    var missedCount = global.JP_PROGRESS.getMissedLessonDates(allDates).length;
    var dueCount = global.JP_PROGRESS.getDueMistakes().length;

    updateBadge("nav-missed-badge", missedCount);
    updateBadge("m-missed-badge", missedCount);
    updateBadge("nav-review-badge", dueCount);
    updateBadge("m-review-badge", dueCount);

    document.querySelectorAll("[data-tab]").forEach(function (el) {
      el.classList.toggle("is-active", el.getAttribute("data-tab") === appState.tab);
    });
  }

  function updateBadge(id, count) {
    var el = document.getElementById(id);
    if (!el) return;
    if (count > 0) {
      el.textContent = count > 99 ? "99+" : String(count);
      el.classList.remove("is-hidden");
    } else {
      el.classList.add("is-hidden");
    }
  }

  // -------------------------------------------------------------------------
  // Modal Helpers
  // -------------------------------------------------------------------------
  function openModal(title, bodyHtml, onBind) {
    var root = document.getElementById("modal-root");
    if (!root) return;
    root.innerHTML =
      '<div class="modal-card">' +
      '<div class="modal-head">' +
      '<h3 class="section-heading" style="margin:0;font-size:18px;">' + esc(title) + '</h3>' +
      '<button type="button" class="btn btn-sm js-modal-close">關閉</button>' +
      '</div>' +
      '<div class="js-modal-body">' + bodyHtml + '</div>' +
      '</div>';
    root.classList.remove("is-hidden");
    root.querySelector(".js-modal-close").addEventListener("click", closeModal);
    root.onclick = function (ev) { if (ev.target === root) closeModal(); };
    if (typeof onBind === "function") onBind(root.querySelector(".js-modal-body"));
  }

  function closeModal() {
    var root = document.getElementById("modal-root");
    if (!root) return;
    if (global.JP_AUDIO) global.JP_AUDIO.stop();
    root.classList.add("is-hidden");
    root.innerHTML = "";
  }

  // -------------------------------------------------------------------------
  // Recorder Strip Helper (Used in Examples, Reading, Dialogue)
  // -------------------------------------------------------------------------
  function buildRecorderStripHtml(itemId) {
    var recState = global.JP_RECORDER ? global.JP_RECORDER.getState() : { recordingId: null };
    var isRec = recState.recordingId === itemId;
    var hasRec = global.JP_RECORDER && global.JP_RECORDER.hasRecording(itemId);
    var html = [];
    html.push('<div class="rec-strip" data-rec-slot="' + esc(itemId) + '">');
    html.push('<button type="button" class="rec-btn js-rec-toggle' + (isRec ? " is-recording" : "") + '" data-rec-id="' + esc(itemId) + '"><span class="rec-dot"></span><span>' + (isRec ? "停止錄音" : "錄音跟讀") + '</span></button>');
    if (hasRec) {
      html.push('<button type="button" class="btn btn-sm js-rec-play" data-rec-id="' + esc(itemId) + '">聽自己</button>');
      html.push('<button type="button" class="btn btn-sm btn-primary js-rec-compare" data-rec-id="' + esc(itemId) + '">原音與自己對照</button>');
    }
    html.push('</div>');
    return html.join("");
  }

  function bindRecorderStrips(container, audioLookupMap) {
    container.querySelectorAll(".js-rec-toggle").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-rec-id");
        var recState = global.JP_RECORDER.getState();
        if (recState.recordingId === id) {
          global.JP_RECORDER.stopRecording();
        } else {
          global.JP_RECORDER.startRecording(id).catch(function (err) {
            toast(err.message || "無法使用麥克風");
          });
        }
      });
    });

    container.querySelectorAll(".js-rec-play").forEach(function (btn) {
      btn.addEventListener("click", function () {
        global.JP_RECORDER.playRecording(btn.getAttribute("data-rec-id"));
      });
    });

    container.querySelectorAll(".js-rec-compare").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-rec-id");
        var nativeOpts = audioLookupMap[id];
        if (!nativeOpts) return;
        global.JP_RECORDER.compareWithNative(id, nativeOpts, function (phase) {
          if (phase === "native") btn.textContent = "播放原音中…";
          else if (phase === "user") btn.textContent = "播放自己錄音…";
          else btn.textContent = "原音與自己對照";
        });
      });
    });
  }

  // -------------------------------------------------------------------------
  // Tab 1: Today's 7-Step Irodori Lesson Workspace
  // -------------------------------------------------------------------------
  function renderTodayTab(main) {
    var idx = getIndex();
    if (!idx.lessons || !idx.lessons.length) {
      main.innerHTML = '<div class="paper-sheet">尚未建立任何課程資料，請先執行每日產課管線。</div>';
      return;
    }

    if (!appState.currentDate) {
      var today = global.JP_PROGRESS.todayLocalIso();
      var match = idx.lessons.find(function (l) { return l.date === today; });
      appState.currentDate = match ? match.date : idx.lessons[0].date;
      var savedProg = global.JP_PROGRESS.getLessonProgress(appState.currentDate);
      appState.currentStep = savedProg.lastStep || "vocab";
    }

    main.innerHTML = '<div class="loading-sheet">正在開啟 ' + esc(appState.currentDate) + ' 學習帖…</div>';

    loadLessonByDate(appState.currentDate).then(function (lesson) {
      renderLessonWorkspace(main, lesson);
    }).catch(function (err) {
      main.innerHTML = '<div class="paper-sheet">' + esc(err.message) + '</div>';
    });
  }

  function renderLessonWorkspace(main, lesson) {
    var prog = global.JP_PROGRESS.getLessonProgress(lesson.date);
    var status = global.JP_PROGRESS.getLessonStatus(lesson.date);
    var dueMistakes = global.JP_PROGRESS.getDueMistakes();
    var idx = getIndex();
    var summary = (idx.lessons || []).find(function (l) { return l.date === lesson.date; }) || {};
    var wd = WEEKDAY_JA[lesson.weekday] || "";

    var statusStamp = "";
    if (status === "done") statusStamp = '<span class="hanko-stamp">済</span>';
    else if (status === "makeup") statusStamp = '<span class="hanko-stamp">補済</span>';
    else if (status === "in_progress") statusStamp = '<span class="hanko-stamp is-yamabuki">途</span>';
    else if (status === "missed") statusStamp = '<span class="hanko-stamp is-muted">未</span>';

    var html = [];

    // Warm-up banner for due multi-week mistakes
    if (dueMistakes.length > 0) {
      html.push('<div class="warmup-banner">');
      html.push('<div class="warmup-info">');
      html.push('<strong>溫故熱身：今日有 ' + dueMistakes.length + ' 題歷史錯題到期複習</strong>');
      html.push('<p>包含過去 1 天至 4 週內曾答錯的題目，建議花 2 分鐘先複習再進新課。</p>');
      html.push('</div>');
      html.push('<button type="button" class="btn btn-vermilion btn-sm js-start-warmup">開始溫故複習</button>');
      html.push('</div>');
    }

    // Editorial Masthead
    html.push('<section class="lesson-masthead">');
    html.push('<div class="masthead-top">');
    html.push('<div>');
    html.push('<div class="masthead-kicker">');
    html.push('<span class="hanko-stamp is-indigo">' + esc(summary.categorySeal || "日") + '</span>');
    html.push('<span>' + esc(lesson.date) + '（' + wd + '）・' + esc(lesson.categoryName) + '</span>');
    if (idx.lessons.length > 1) {
      html.push('<select id="lesson-date-select" class="tool-btn" aria-label="切換課程日期" style="min-height:30px;padding:2px 6px;">');
      idx.lessons.forEach(function (l) {
        html.push('<option value="' + esc(l.date) + '"' + (l.date === lesson.date ? " selected" : "") + '>' + esc(l.date) + ' ' + esc(l.titleZh) + '</option>');
      });
      html.push('</select>');
    }
    html.push('</div>');
    html.push('<h1 class="lesson-title-zh">' + esc(lesson.titleZh) + '</h1>');
    html.push('<p class="lesson-subtitle-ja">' + esc(lesson.subtitleJa) + '</p>');
    html.push('</div>');
    html.push('<div>' + statusStamp + '</div>');
    html.push('</div>');

    html.push('<div class="cando-box"><span class="cando-label">今日目標</span>' + esc(lesson.canDoZh) + '</div>');

    html.push('<details class="background-toggle"><summary>展開話題背景導讀與參考出處（' + (lesson.sources || []).length + ' 筆）</summary>');
    html.push('<div class="background-body"><p style="margin:0 0 8px;">' + esc(lesson.backgroundZh) + '</p>');
    if (lesson.sources && lesson.sources.length) {
      html.push('<ul class="source-list">');
      lesson.sources.forEach(function (s) {
        html.push('<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + '</a>' + (s.source ? '（' + esc(s.source) + '）' : '') + '</li>');
      });
      html.push('</ul>');
    }
    html.push('</div></details>');
    html.push('</section>');

    // 7-Step Stepper
    html.push('<div class="step-bar" role="tablist" aria-label="課程七步驟">');
    STEPS.forEach(function (st) {
      var active = appState.currentStep === st.key;
      var done = Boolean(prog.stepsDone && prog.stepsDone[st.key]);
      html.push(
        '<button type="button" role="tab" class="step-pill' + (active ? " is-active" : "") + (done ? " is-done" : "") + '" data-step="' + st.key + '">' +
        '<span class="step-num">' + st.num + '</span>' +
        '<span>' + st.label + '</span>' +
        (done ? '<span style="font-family:var(--font-serif);font-size:11px;">済</span>' : '') +
        '</button>'
      );
    });
    html.push('</div>');

    html.push('<div id="lesson-step-body"></div>');
    main.innerHTML = html.join("");

    // Bind top controls
    var warmupBtn = main.querySelector(".js-start-warmup");
    if (warmupBtn) warmupBtn.addEventListener("click", function () { startMistakeRecallSession(dueMistakes.slice(0, 5)); });

    var sel = main.querySelector("#lesson-date-select");
    if (sel) {
      sel.addEventListener("change", function () {
        if (global.JP_AUDIO) global.JP_AUDIO.stop();
        appState.currentDate = sel.value;
        appState.currentStep = global.JP_PROGRESS.getLessonProgress(sel.value).lastStep || "vocab";
        renderCurrentView();
      });
    }

    main.querySelectorAll(".step-pill").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (global.JP_AUDIO) global.JP_AUDIO.stop();
        appState.currentStep = btn.getAttribute("data-step");
        global.JP_PROGRESS.setLastStep(lesson.date, appState.currentStep);
        renderLessonWorkspace(main, lesson);
      });
    });

    var stepBody = main.querySelector("#lesson-step-body");
    renderStepContent(stepBody, lesson, function () {
      renderLessonWorkspace(main, lesson);
    });
  }

  function renderStepFooter(container, lesson, stepKey, onRefresh) {
    var idx = STEPS.findIndex(function (s) { return s.key === stepKey; });
    var prevStep = idx > 0 ? STEPS[idx - 1] : null;
    var nextStep = idx < STEPS.length - 1 ? STEPS[idx + 1] : null;

    var nav = document.createElement("div");
    nav.className = "step-footer-nav";
    nav.innerHTML =
      (prevStep ? '<button type="button" class="btn js-step-prev">← 上一步：' + prevStep.label + '</button>' : '<span></span>') +
      (nextStep
        ? '<button type="button" class="btn btn-primary js-step-next">完成此步，前往「' + nextStep.label + '」→</button>'
        : '<button type="button" class="btn btn-vermilion js-step-finish">蓋上「済」完成本課</button>');
    container.appendChild(nav);

    var prevBtn = nav.querySelector(".js-step-prev");
    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        if (global.JP_AUDIO) global.JP_AUDIO.stop();
        appState.currentStep = prevStep.key;
        global.JP_PROGRESS.setLastStep(lesson.date, prevStep.key);
        onRefresh();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    var nextBtn = nav.querySelector(".js-step-next");
    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        if (global.JP_AUDIO) global.JP_AUDIO.stop();
        global.JP_PROGRESS.markStepDone(lesson.date, stepKey);
        appState.currentStep = nextStep.key;
        global.JP_PROGRESS.setLastStep(lesson.date, nextStep.key);
        syncHeaderUI();
        onRefresh();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    var finBtn = nav.querySelector(".js-step-finish");
    if (finBtn) {
      finBtn.addEventListener("click", function () {
        global.JP_PROGRESS.markStepDone(lesson.date, "quiz");
        syncHeaderUI();
        toast("恭喜完成本課！已蓋上完成印章。");
        onRefresh();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }

  function renderStepContent(container, lesson, onRefresh) {
    var exById = {};
    (lesson.examples || []).forEach(function (e) { exById[e.id] = e; });
    var vocabById = {};
    (lesson.vocab || []).forEach(function (v) { vocabById[v.id] = v; });
    var grammarById = {};
    (lesson.grammar || []).forEach(function (g) { grammarById[g.id] = g; });

    var step = appState.currentStep;

    if (step === "vocab") {
      renderVocabStep(container, lesson, exById);
      renderStepFooter(container, lesson, "vocab", onRefresh);
    } else if (step === "grammar") {
      renderGrammarStep(container, lesson, exById);
      renderStepFooter(container, lesson, "grammar", onRefresh);
    } else if (step === "examples") {
      renderExamplesStep(container, lesson);
      renderStepFooter(container, lesson, "examples", onRefresh);
    } else if (step === "reading") {
      renderReadingStep(container, lesson, vocabById);
      renderStepFooter(container, lesson, "reading", onRefresh);
    } else if (step === "listening") {
      renderListeningStep(container, lesson);
      renderStepFooter(container, lesson, "listening", onRefresh);
    } else if (step === "writing") {
      renderWritingStep(container, lesson, vocabById, grammarById);
      renderStepFooter(container, lesson, "writing", onRefresh);
    } else if (step === "quiz") {
      renderQuizStep(container, lesson, onRefresh);
      renderStepFooter(container, lesson, "quiz", onRefresh);
    }
  }

  // ---- Step 1: 15 Vocabulary Cards ----
  function renderVocabStep(container, lesson, exById) {
    var html = [];
    html.push('<div class="shadow-toolbar">');
    html.push('<div><strong>今日重點生字（共 ' + lesson.vocab.length + ' 個）</strong><div style="font-size:13px;color:var(--ink-muted);">點擊喇叭即時發音，可隨時收藏或寫下記憶筆記。</div></div>');
    html.push('<button type="button" class="btn btn-sm btn-primary js-play-all-vocab">全部生字連播</button>');
    html.push('</div>');

    html.push('<div class="card-stack">');
    lesson.vocab.forEach(function (v, i) {
      var saved = global.JP_PROGRESS.isBookmarked("vocab", v.id);
      var note = global.JP_PROGRESS.getNote("vocab", v.id);
      html.push('<article class="study-card">');
      html.push('<div class="card-head">');
      html.push('<div>');
      html.push('<h3 class="word-main jp-text">' + (i + 1) + '. ' + renderRuby(v.ruby) + '</h3>');
      html.push('<div class="word-reading">' + esc(v.reading) + '</div>');
      html.push('</div>');
      html.push('<div class="card-actions">');
      html.push('<button type="button" class="speak-btn js-speak-vocab" data-vid="' + esc(v.id) + '" title="朗讀生字">' + speakSvg() + '</button>');
      html.push('<button type="button" class="bookmark-btn js-bm' + (saved ? " is-saved" : "") + '" data-kind="vocab" data-id="' + esc(v.id) + '">' + BOOKMARK_SVG + '<span>' + (saved ? "已收藏" : "收藏") + '</span></button>');
      html.push('</div></div>');

      html.push('<div class="card-meta-row">');
      html.push('<span class="tag-pill level-' + esc(v.level) + '">' + esc(v.level) + '</span>');
      html.push('<span class="tag-pill">' + esc(v.pos) + '</span>');
      if (v.isVerbOrCollocation) html.push('<span class="tag-pill">動詞・搭配</span>');
      html.push('</div>');

      html.push('<div class="card-meaning">' + esc(v.meaning) + '</div>');
      html.push('<div class="card-nuance">' + esc(v.nuance) + '</div>');

      var linkedExs = (v.exampleIds || []).map(function (eid) { return exById[eid]; }).filter(Boolean);
      if (linkedExs.length) {
        html.push('<div class="linked-ex-box">');
        linkedExs.forEach(function (ex) {
          html.push('<div class="linked-ex-row">');
          html.push('<div><p class="ex-ja jp-text">' + renderRuby(ex.ruby) + '</p><p class="ex-zh">' + esc(ex.zh) + '</p></div>');
          html.push('<button type="button" class="speak-btn js-speak-ex" data-eid="' + esc(ex.id) + '" title="朗讀例句">' + speakSvg() + '</button>');
          html.push('</div>');
        });
        html.push('</div>');
      }

      html.push('<div class="note-inline"><div class="note-input-row">');
      html.push('<input type="text" class="text-input js-note-inp" data-kind="vocab" data-id="' + esc(v.id) + '" placeholder="寫下個人記憶口訣或補充筆記..." value="' + esc(note) + '">');
      html.push('<button type="button" class="btn btn-sm js-note-save" data-kind="vocab" data-id="' + esc(v.id) + '">儲存</button>');
      html.push('</div></div>');
      html.push('</article>');
    });
    html.push('</div>');

    container.innerHTML = html.join("");

    container.querySelector(".js-play-all-vocab").addEventListener("click", function () {
      var items = lesson.vocab.map(function (v) {
        return { id: "vocab_" + v.id, audioPath: v.audioPath, text: v.word };
      });
      global.JP_AUDIO.playSequence(items, { shadowing: false, gapMs: 700 });
    });

    container.querySelectorAll(".js-speak-vocab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var v = lesson.vocab.find(function (x) { return x.id === btn.getAttribute("data-vid"); });
        if (v) global.JP_AUDIO.play({ id: "vocab_" + v.id, audioPath: v.audioPath, text: v.word });
      });
    });

    container.querySelectorAll(".js-speak-ex").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var ex = exById[btn.getAttribute("data-eid")];
        if (ex) global.JP_AUDIO.play({ id: "example_" + ex.id, audioPath: ex.audioPath, text: ex.ja });
      });
    });

    bindBookmarkAndNoteControls(container);
  }

  // ---- Step 2: 8 Grammar Cards (Core + Support) ----
  function renderGrammarStep(container, lesson, exById) {
    var coreList = lesson.grammar.filter(function (g) { return g.tier === "core"; });
    var supportList = lesson.grammar.filter(function (g) { return g.tier !== "core"; });

    function renderGroup(title, list) {
      if (!list.length) return "";
      var parts = ['<h3 class="section-heading" style="font-size:17px;margin:14px 0 10px;">' + esc(title) + '</h3><div class="card-stack">'];
      list.forEach(function (g) {
        var saved = global.JP_PROGRESS.isBookmarked("grammar", g.id);
        var note = global.JP_PROGRESS.getNote("grammar", g.id);
        parts.push('<article class="study-card' + (g.tier === "core" ? " is-core" : "") + '">');
        parts.push('<div class="card-head">');
        parts.push('<div><h4 class="grammar-pattern">' + esc(g.pattern) + '</h4><div class="grammar-conn">接續：' + esc(g.connection) + '</div></div>');
        parts.push('<div class="card-actions">');
        parts.push('<button type="button" class="speak-btn js-speak-gdemo" data-gid="' + esc(g.id) + '" title="朗讀文法示範句">' + speakSvg() + '</button>');
        parts.push('<button type="button" class="bookmark-btn js-bm' + (saved ? " is-saved" : "") + '" data-kind="grammar" data-id="' + esc(g.id) + '">' + BOOKMARK_SVG + '<span>' + (saved ? "已收藏" : "收藏") + '</span></button>');
        parts.push('</div></div>');

        parts.push('<div class="card-meta-row"><span class="tag-pill level-' + esc(g.level) + '">' + esc(g.level) + '</span>' + (g.tier === "core" ? '<span class="tag-pill tier-core">主力核心</span>' : '<span class="tag-pill">實用句型</span>') + '</div>');
        parts.push('<div class="card-meaning">' + esc(g.meaning) + '</div>');
        parts.push('<div class="card-nuance">' + esc(g.nuance) + '</div>');

        // Core demo sentence
        parts.push('<div class="linked-ex-box">');
        parts.push('<div class="linked-ex-row"><div><div style="font-size:11px;color:var(--ink-muted);">核心示範句</div><p class="ex-ja jp-text">' + renderRuby(g.demoRuby) + '</p><p class="ex-zh">' + esc(g.demoZh) + '</p></div><button type="button" class="speak-btn js-speak-gdemo" data-gid="' + esc(g.id) + '">' + speakSvg() + '</button></div>');

        (g.exampleIds || []).map(function (eid) { return exById[eid]; }).filter(Boolean).forEach(function (ex) {
          parts.push('<div class="linked-ex-row"><div><div style="font-size:11px;color:var(--ink-muted);">關聯例句 ' + esc(ex.id) + '</div><p class="ex-ja jp-text">' + renderRuby(ex.ruby) + '</p><p class="ex-zh">' + esc(ex.zh) + '</p></div><button type="button" class="speak-btn js-speak-ex" data-eid="' + esc(ex.id) + '">' + speakSvg() + '</button></div>');
        });
        parts.push('</div>');

        // Contrast box with click-to-speak
        if (g.contrast) {
          parts.push('<div class="contrast-box">');
          parts.push('<div class="contrast-title">易混淆對比：vs ' + esc(g.contrast.target) + '</div>');
          parts.push('<div>' + esc(g.contrast.difference) + '</div>');
          parts.push('<div class="contrast-pair">');
          if (g.contrast.wrongExample) {
            parts.push('<div class="contrast-line"><span>誤：' + esc(g.contrast.wrongExample) + '</span></div>');
          }
          if (g.contrast.rightExample) {
            parts.push('<div class="contrast-line"><span>正：' + esc(g.contrast.rightExample) + '</span><button type="button" class="speak-btn js-speak-raw" data-text="' + esc(g.contrast.rightExample) + '" title="聽正確句發音">' + speakSvg() + '</button></div>');
          }
          parts.push('</div></div>');
        }

        parts.push('<div class="note-inline"><div class="note-input-row">');
        parts.push('<input type="text" class="text-input js-note-inp" data-kind="grammar" data-id="' + esc(g.id) + '" placeholder="記下文法筆記或自造句..." value="' + esc(note) + '">');
        parts.push('<button type="button" class="btn btn-sm js-note-save" data-kind="grammar" data-id="' + esc(g.id) + '">儲存</button>');
        parts.push('</div></div>');
        parts.push('</article>');
      });
      parts.push('</div>');
      return parts.join("");
    }

    container.innerHTML =
      renderGroup("主力核心文法（" + coreList.length + " 條）", coreList) +
      renderGroup("實用句型與助詞搭配（" + supportList.length + " 條）", supportList);

    container.querySelectorAll(".js-speak-gdemo").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var g = lesson.grammar.find(function (x) { return x.id === btn.getAttribute("data-gid"); });
        if (g) global.JP_AUDIO.play({ id: "grammar_" + g.id + "_demo", audioPath: g.demoAudioPath, text: g.demoJa });
      });
    });

    container.querySelectorAll(".js-speak-ex").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var ex = exById[btn.getAttribute("data-eid")];
        if (ex) global.JP_AUDIO.play({ id: "example_" + ex.id, audioPath: ex.audioPath, text: ex.ja });
      });
    });

    container.querySelectorAll(".js-speak-raw").forEach(function (btn) {
      btn.addEventListener("click", function () {
        global.JP_AUDIO.play({ text: btn.getAttribute("data-text") });
      });
    });

    bindBookmarkAndNoteControls(container);
  }

  // ---- Step 3: 15 Shared Examples + Shadowing & Local Mic Comparison ----
  function renderExamplesStep(container, lesson) {
    var prefs = global.JP_PROGRESS.getPrefs();
    var hideZh = Boolean(prefs.hideExampleZh);
    var shadowPause = prefs.shadowingAutoPause !== false;
    var audioMap = {};
    lesson.examples.forEach(function (ex) {
      audioMap["ex_" + ex.id] = { id: "example_" + ex.id, audioPath: ex.audioPath, text: ex.ja };
    });

    var html = [];
    html.push('<div class="shadow-toolbar">');
    html.push('<div class="shadow-group">');
    html.push('<button type="button" class="btn btn-primary btn-sm js-ex-playall">連播全部 ' + lesson.examples.length + ' 句</button>');
    html.push('<button type="button" class="btn btn-sm js-ex-stop">停止</button>');
    html.push('</div>');
    html.push('<div class="shadow-group">');
    html.push('<button type="button" class="tool-btn js-toggle-shadow' + (shadowPause ? " is-on" : "") + '">跟讀自動留白：<strong>' + (shadowPause ? "開" : "關") + '</strong></button>');
    html.push('<button type="button" class="tool-btn js-toggle-zh' + (hideZh ? " is-on" : "") + '">' + (hideZh ? "顯示中譯" : "隱藏中譯") + '</button>');
    html.push('</div>');
    html.push('<div id="ex-pause-meter" class="pause-meter is-hidden" style="width:100%;"><div id="ex-pause-text">請跟讀…</div><div class="pause-bar-track"><div id="ex-pause-fill" class="pause-bar-fill"></div></div></div>');
    html.push('</div>');

    html.push('<div class="card-stack">');
    lesson.examples.forEach(function (ex) {
      var slotId = "ex_" + ex.id;
      html.push('<div class="sentence-row" data-audio-row="example_' + esc(ex.id) + '">');
      html.push('<div class="sentence-head">');
      html.push('<div class="shadow-group"><span class="sentence-id">' + esc(ex.id) + '</span><span class="tag-pill level-' + esc(ex.level) + '">' + esc(ex.level) + '</span><span class="tag-pill">' + (ex.voice === "male" ? "男聲" : "女聲") + '</span></div>');
      html.push('<div class="shadow-group">');
      html.push('<button type="button" class="btn btn-sm js-ex-loop" data-eid="' + esc(ex.id) + '">單句循環</button>');
      html.push('<button type="button" class="speak-btn js-ex-speak" data-eid="' + esc(ex.id) + '">' + speakSvg() + '<span>朗讀</span></button>');
      html.push('</div></div>');
      html.push('<p class="ex-ja jp-text" style="font-size:18px;">' + renderRuby(ex.ruby) + '</p>');
      if (!hideZh) html.push('<p class="ex-zh">' + esc(ex.zh) + '</p>');
      html.push(buildRecorderStripHtml(slotId));
      html.push('</div>');
    });
    html.push('</div>');

    container.innerHTML = html.join("");

    var meter = container.querySelector("#ex-pause-meter");
    var meterTxt = container.querySelector("#ex-pause-text");
    var meterFill = container.querySelector("#ex-pause-fill");

    function startSeq(items, loopSingle) {
      global.JP_AUDIO.playSequence(items, {
        shadowing: shadowPause,
        loopSingle: loopSingle,
        onItemStart: function (item) {
          if (meter) meter.classList.add("is-hidden");
          container.querySelectorAll(".sentence-row").forEach(function (r) {
            r.classList.toggle("is-speaking", r.getAttribute("data-audio-row") === item.id);
          });
        },
        onPauseTick: function (item, pct, remMs) {
          if (meter) {
            meter.classList.remove("is-hidden");
            meterTxt.textContent = "跟讀時間：請唸一次（剩餘 " + (remMs / 1000).toFixed(1) + " 秒）";
            meterFill.style.width = Math.round(pct * 100) + "%";
          }
        },
        onPauseEnd: function () {
          if (meter) meter.classList.add("is-hidden");
        },
        onComplete: function () {
          if (meter) meter.classList.add("is-hidden");
          container.querySelectorAll(".sentence-row").forEach(function (r) { r.classList.remove("is-speaking"); });
        }
      });
    }

    container.querySelector(".js-ex-playall").addEventListener("click", function () {
      var items = lesson.examples.map(function (ex) {
        return { id: "example_" + ex.id, audioPath: ex.audioPath, text: ex.ja };
      });
      startSeq(items, false);
    });

    container.querySelector(".js-ex-stop").addEventListener("click", function () {
      global.JP_AUDIO.stop();
      if (meter) meter.classList.add("is-hidden");
      container.querySelectorAll(".sentence-row").forEach(function (r) { r.classList.remove("is-speaking"); });
    });

    container.querySelector(".js-toggle-shadow").addEventListener("click", function () {
      global.JP_PROGRESS.setPref("shadowingAutoPause", !shadowPause);
      renderExamplesStep(container, lesson);
    });

    container.querySelector(".js-toggle-zh").addEventListener("click", function () {
      global.JP_PROGRESS.setPref("hideExampleZh", !hideZh);
      renderExamplesStep(container, lesson);
    });

    container.querySelectorAll(".js-ex-speak").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var ex = lesson.examples.find(function (x) { return x.id === btn.getAttribute("data-eid"); });
        if (ex) global.JP_AUDIO.play({ id: "example_" + ex.id, audioPath: ex.audioPath, text: ex.ja });
      });
    });

    container.querySelectorAll(".js-ex-loop").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var ex = lesson.examples.find(function (x) { return x.id === btn.getAttribute("data-eid"); });
        if (ex) startSeq([{ id: "example_" + ex.id, audioPath: ex.audioPath, text: ex.ja }], true);
      });
    });

    bindRecorderStrips(container, audioMap);
  }

  // ---- Step 4: NHK Easy Style Reading Passage + Word Lookup + 2 Qs ----
  function renderReadingSentenceHtml(sent, vocabById) {
    // Render ruby first, then wrap highlighted vocab words as clickable lookup triggers
    var html = renderRuby(sent.ruby);
    (sent.highlightVocabIds || []).forEach(function (vid) {
      var v = vocabById[vid];
      if (!v) return;
      var targetRuby = renderRuby(v.ruby);
      if (targetRuby && html.indexOf(targetRuby) !== -1) {
        html = html.replace(
          targetRuby,
          '<button type="button" class="vocab-lookup-btn js-lookup-word" data-vid="' + esc(vid) + '">' + targetRuby + '</button>'
        );
      } else if (v.word && html.indexOf(esc(v.word)) !== -1) {
        html = html.replace(
          esc(v.word),
          '<button type="button" class="vocab-lookup-btn js-lookup-word" data-vid="' + esc(vid) + '">' + esc(v.word) + '</button>'
        );
      }
    });
    return html;
  }

  function openVocabLookupModal(v) {
    var saved = global.JP_PROGRESS.isBookmarked("vocab", v.id);
    var note = global.JP_PROGRESS.getNote("vocab", v.id);
    var body =
      '<div class="card-head"><div><div class="word-main jp-text">' + renderRuby(v.ruby) + '</div><div class="word-reading">' + esc(v.reading) + '</div></div>' +
      '<div class="card-actions">' +
      '<button type="button" class="speak-btn js-pop-speak">' + speakSvg() + '<span>發音</span></button>' +
      '<button type="button" class="bookmark-btn js-pop-bm' + (saved ? " is-saved" : "") + '">' + BOOKMARK_SVG + '<span>' + (saved ? "已收藏" : "收藏") + '</span></button>' +
      '</div></div>' +
      '<div class="card-meta-row"><span class="tag-pill level-' + esc(v.level) + '">' + esc(v.level) + '</span><span class="tag-pill">' + esc(v.pos) + '</span></div>' +
      '<p class="card-meaning">' + esc(v.meaning) + '</p>' +
      '<p class="card-nuance">' + esc(v.nuance) + '</p>' +
      '<div class="note-inline"><div class="note-input-row">' +
      '<input type="text" class="text-input js-pop-note" placeholder="寫下個人筆記..." value="' + esc(note) + '">' +
      '<button type="button" class="btn btn-sm btn-primary js-pop-save">儲存筆記</button>' +
      '</div></div>';

    openModal("生字快查", body, function (box) {
      box.querySelector(".js-pop-speak").addEventListener("click", function () {
        global.JP_AUDIO.play({ id: "vocab_" + v.id, audioPath: v.audioPath, text: v.word });
      });
      var bmBtn = box.querySelector(".js-pop-bm");
      bmBtn.addEventListener("click", function () {
        var now = global.JP_PROGRESS.toggleBookmark("vocab", v.id);
        bmBtn.classList.toggle("is-saved", now);
        bmBtn.querySelector("span").textContent = now ? "已收藏" : "收藏";
        toast(now ? "已加入生字筆記本" : "已取消收藏");
      });
      box.querySelector(".js-pop-save").addEventListener("click", function () {
        var val = box.querySelector(".js-pop-note").value;
        global.JP_PROGRESS.setNote("vocab", v.id, val);
        toast("已儲存生字筆記");
      });
    });
  }

  function renderReadingStep(container, lesson, vocabById) {
    var r = lesson.reading;
    var showZh = false;
    var audioMap = {};
    r.sentences.forEach(function (s) {
      audioMap["read_" + s.id] = { id: "reading_" + s.id, audioPath: s.audioPath, text: s.ja };
    });

    function paintPassage() {
      var passageBox = container.querySelector("#reading-passage-box");
      var html = [];
      html.push('<article class="reading-article">');
      html.push('<div class="shadow-toolbar" style="margin-bottom:14px;">');
      html.push('<div class="shadow-group"><button type="button" class="btn btn-primary btn-sm js-read-all">全文逐句朗讀</button><button type="button" class="btn btn-sm js-read-stop">停止</button></div>');
      html.push('<button type="button" class="tool-btn js-read-zh' + (showZh ? " is-on" : "") + '">' + (showZh ? "隱藏中文翻譯" : "顯示中文翻譯") + '</button>');
      html.push('</div>');
      html.push('<h2 class="reading-title-ja jp-text">' + renderRuby(r.titleRuby) + '</h2>');
      if (showZh) html.push('<p class="section-sub">' + esc(r.titleZh) + '</p>');
      html.push('<p style="font-size:12px;color:var(--ink-muted);margin:0 0 10px;">提示：文中帶虛線底線的今日生字可直接點擊查閱意思與發音。</p>');

      r.sentences.forEach(function (sent) {
        html.push('<div class="reading-sentence" data-read-row="reading_' + esc(sent.id) + '">');
        html.push('<div class="reading-sent-top">');
        html.push('<p class="reading-sent-ja jp-text">' + renderReadingSentenceHtml(sent, vocabById) + '</p>');
        html.push('<button type="button" class="speak-btn js-read-sent" data-sid="' + esc(sent.id) + '" title="朗讀此句">' + speakSvg() + '</button>');
        html.push('</div>');
        if (showZh) html.push('<p class="ex-zh">' + esc(sent.zh) + '</p>');
        html.push(buildRecorderStripHtml("read_" + sent.id));
        html.push('</div>');
      });
      html.push('</article>');
      passageBox.innerHTML = html.join("");

      passageBox.querySelector(".js-read-all").addEventListener("click", function () {
        var items = r.sentences.map(function (s) {
          return { id: "reading_" + s.id, audioPath: s.audioPath, text: s.ja };
        });
        global.JP_AUDIO.playSequence(items, {
          shadowing: false,
          gapMs: 500,
          onItemStart: function (item) {
            passageBox.querySelectorAll(".reading-sentence").forEach(function (el) {
              el.classList.toggle("is-speaking", el.getAttribute("data-read-row") === item.id);
            });
          },
          onComplete: function () {
            passageBox.querySelectorAll(".reading-sentence").forEach(function (el) { el.classList.remove("is-speaking"); });
          }
        });
      });

      passageBox.querySelector(".js-read-stop").addEventListener("click", function () {
        global.JP_AUDIO.stop();
        passageBox.querySelectorAll(".reading-sentence").forEach(function (el) { el.classList.remove("is-speaking"); });
      });

      passageBox.querySelector(".js-read-zh").addEventListener("click", function () {
        showZh = !showZh;
        paintPassage();
      });

      passageBox.querySelectorAll(".js-read-sent").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var s = r.sentences.find(function (x) { return x.id === btn.getAttribute("data-sid"); });
          if (s) global.JP_AUDIO.play({ id: "reading_" + s.id, audioPath: s.audioPath, text: s.ja });
        });
      });

      passageBox.querySelectorAll(".js-lookup-word").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var v = vocabById[btn.getAttribute("data-vid")];
          if (v) openVocabLookupModal(v);
        });
      });

      bindRecorderStrips(passageBox, audioMap);
    }

    container.innerHTML = '<div id="reading-passage-box"></div><h3 class="section-heading" style="font-size:17px;margin:16px 0 10px;">短文理解測驗（' + r.questions.length + ' 題）</h3><div id="reading-qs-box"></div>';
    paintPassage();

    var qBox = container.querySelector("#reading-qs-box");
    r.questions.forEach(function (rq, idx) {
      var wrap = document.createElement("div");
      qBox.appendChild(wrap);
      global.JP_QUIZ.mountChoiceCard(wrap, {
        badge: "閱讀理解 " + (idx + 1),
        level: rq.level,
        promptHtml: esc(rq.promptZh),
        options: rq.options,
        answer: rq.answer,
        explanation: rq.explanation,
        onResult: function (ok) {
          global.JP_PROGRESS.recordAttempt({
            lessonDate: lesson.date,
            section: "reading",
            itemId: rq.id,
            isCorrect: ok,
            promptPreview: rq.promptZh,
            linkedIds: rq.linkedIds
          });
          syncHeaderUI();
        }
      });
    });
  }

  // ---- Step 5: Erin-Style Dialogue + 6 Interactive Listening Tasks ----
  function renderListeningStep(container, lesson) {
    var subMode = global.JP_PROGRESS.getPrefs().dialogueSubtitleMode || "full";
    var audioMap = {};
    lesson.dialogue.forEach(function (line) {
      audioMap["dlg_" + line.id] = { id: "dlg_" + line.id, audioPath: line.audioPath, text: line.ja };
    });

    function paintDialogue() {
      var dlgBox = container.querySelector("#dialogue-box");
      var html = [];
      html.push('<div class="shadow-toolbar">');
      html.push('<div class="shadow-group"><button type="button" class="btn btn-primary btn-sm js-dlg-all">播放整段對話</button><button type="button" class="btn btn-sm js-dlg-stop">停止</button></div>');
      html.push('<div class="seg-control" aria-label="字幕模式">');
      [
        { k: "blind", lbl: "無字幕" },
        { k: "ja", lbl: "日文" },
        { k: "ruby", lbl: "假名" },
        { k: "full", lbl: "中譯" }
      ].forEach(function (m) {
        html.push('<button type="button" class="seg-btn js-submode' + (subMode === m.k ? " is-active" : "") + '" data-mode="' + m.k + '">' + m.lbl + '</button>');
      });
      html.push('</div></div>');

      html.push('<div class="dialogue-list">');
      lesson.dialogue.forEach(function (line) {
        html.push('<div class="dialogue-row speaker-' + esc(line.speaker) + '" data-dlg-row="dlg_' + esc(line.id) + '">');
        html.push('<div class="speaker-badge">' + esc(line.speaker) + '</div>');
        html.push('<div class="dialogue-body">');
        html.push('<div class="speaker-name">' + esc(line.speakerName) + '（' + (line.voice === "male" ? "男聲" : "女聲") + '）</div>');
        if (subMode === "blind") {
          html.push('<p style="margin:4px 0;color:var(--ink-muted);font-size:14px;">［盲聽練習中 — 請點擊右側喇叭收聽］</p>');
        } else if (subMode === "ja") {
          html.push('<p class="ex-ja" style="font-size:17px;">' + esc(line.ja) + '</p>');
        } else if (subMode === "ruby") {
          html.push('<p class="ex-ja jp-text" style="font-size:17px;">' + renderRuby(line.ruby) + '</p>');
        } else {
          html.push('<p class="ex-ja jp-text" style="font-size:17px;">' + renderRuby(line.ruby) + '</p>');
          html.push('<p class="ex-zh">' + esc(line.zh) + '</p>');
        }
        html.push(buildRecorderStripHtml("dlg_" + line.id));
        html.push('</div>');
        html.push('<button type="button" class="speak-btn js-dlg-one" data-lid="' + esc(line.id) + '" title="朗讀此句">' + speakSvg() + '</button>');
        html.push('</div>');
      });
      html.push('</div>');
      dlgBox.innerHTML = html.join("");

      dlgBox.querySelectorAll(".js-submode").forEach(function (btn) {
        btn.addEventListener("click", function () {
          subMode = btn.getAttribute("data-mode");
          global.JP_PROGRESS.setPref("dialogueSubtitleMode", subMode);
          paintDialogue();
        });
      });

      dlgBox.querySelector(".js-dlg-all").addEventListener("click", function () {
        var items = lesson.dialogue.map(function (l) {
          return { id: "dlg_" + l.id, audioPath: l.audioPath, text: l.ja };
        });
        global.JP_AUDIO.playSequence(items, {
          shadowing: false,
          gapMs: 450,
          onItemStart: function (item) {
            dlgBox.querySelectorAll(".dialogue-row").forEach(function (el) {
              el.classList.toggle("is-speaking", el.getAttribute("data-dlg-row") === item.id);
            });
          },
          onComplete: function () {
            dlgBox.querySelectorAll(".dialogue-row").forEach(function (el) { el.classList.remove("is-speaking"); });
          }
        });
      });

      dlgBox.querySelector(".js-dlg-stop").addEventListener("click", function () {
        global.JP_AUDIO.stop();
        dlgBox.querySelectorAll(".dialogue-row").forEach(function (el) { el.classList.remove("is-speaking"); });
      });

      dlgBox.querySelectorAll(".js-dlg-one").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var l = lesson.dialogue.find(function (x) { return x.id === btn.getAttribute("data-lid"); });
          if (l) global.JP_AUDIO.play({ id: "dlg_" + l.id, audioPath: l.audioPath, text: l.ja });
        });
      });

      bindRecorderStrips(dlgBox, audioMap);
    }

    container.innerHTML = '<h3 class="section-heading" style="font-size:17px;">情境對話（可切換四段字幕）</h3><div id="dialogue-box"></div><h3 class="section-heading" style="font-size:17px;margin:18px 0 10px;">互動聽力練習（' + lesson.listeningTasks.length + ' 題）</h3><div id="listening-tasks-box"></div>';
    paintDialogue();

    var ltBox = container.querySelector("#listening-tasks-box");
    lesson.listeningTasks.forEach(function (lt, idx) {
      var wrap = document.createElement("div");
      ltBox.appendChild(wrap);
      mountListeningTask(wrap, lesson, lt, idx + 1, function (ok) {
        global.JP_PROGRESS.recordAttempt({
          lessonDate: lesson.date,
          section: "listening",
          itemId: lt.id,
          isCorrect: ok,
          promptPreview: lt.promptZh,
          linkedIds: lt.linkedIds
        });
        syncHeaderUI();
      });
    });
  }

  function mountListeningTask(container, lesson, lt, num, onResult) {
    if (lt.type === "dialogue_comprehension") {
      global.JP_QUIZ.mountChoiceCard(container, {
        badge: "對話理解 " + num,
        level: lt.level,
        promptHtml: esc(lt.promptZh),
        options: lt.options,
        answer: lt.answer,
        explanation: lt.explanation,
        onResult: onResult
      });
    } else if (lt.type === "listening_cloze") {
      global.JP_QUIZ.mountChoiceCard(container, {
        badge: "聽辨填空 " + num,
        level: lt.level,
        audioOpts: { id: "lt_" + lt.id, audioPath: lt.audioPath, text: lt.audioJa },
        promptHtml: esc(lt.clozeJa),
        subHtml: esc(lt.promptZh),
        revealRuby: lt.audioRuby,
        options: lt.options,
        answer: lt.answer,
        explanation: lt.explanation,
        onResult: onResult
      });
    } else if (lt.type === "audio_word_bank") {
      global.JP_QUIZ.mountWordBankCard(container, {
        badge: "聽音排句 " + num,
        level: lt.level,
        audioOnly: true,
        audioOpts: { id: "lt_" + lt.id, audioPath: lt.audioPath, text: lt.targetJa },
        promptZh: lt.promptZh,
        targetJa: lt.targetJa,
        targetRuby: lt.targetRuby,
        answerTokens: lt.answerTokens,
        distractors: lt.distractors,
        explanation: lt.explanation,
        onResult: onResult
      });
    }
  }

  // ---- Step 6: Irodori Guided Writing (3 Tasks) ----
  function renderWritingStep(container, lesson, vocabById, grammarById) {
    container.innerHTML =
      '<div class="paper-sheet is-tinted" style="padding:12px 14px;margin-bottom:14px;">' +
      '<strong>引導式寫作練習（' + lesson.writingTasks.length + ' 題）</strong>' +
      '<div style="font-size:13px;color:var(--ink-secondary);">手機操作可選「半引導填空」，想挑戰完整造句可切至「自由造句輸入」，寫完可直接存進文法筆記本。</div>' +
      '</div><div id="writing-tasks-box"></div>';

    var wBox = container.querySelector("#writing-tasks-box");
    lesson.writingTasks.forEach(function (wt) {
      var wrap = document.createElement("div");
      wBox.appendChild(wrap);
      global.JP_QUIZ.mountWritingCard(wrap, {
        task: wt,
        grammarItem: grammarById[wt.targetGrammarId],
        vocabItems: (wt.requiredVocabIds || []).map(function (id) { return vocabById[id]; }).filter(Boolean),
        onResult: function (ok) {
          global.JP_PROGRESS.recordAttempt({
            lessonDate: lesson.date,
            section: "writing",
            itemId: wt.id,
            isCorrect: ok,
            promptPreview: wt.scenarioZh,
            linkedIds: wt.linkedIds
          });
          syncHeaderUI();
        },
        onSaveSentence: function (sentence) {
          global.JP_PROGRESS.appendNote("grammar", wt.targetGrammarId, "［自造句 " + lesson.date + "］" + sentence);
          toast("已存入對應文法筆記！");
        }
      });
    });
  }

  // ---- Step 7: Comprehensive 10 Exercises ----
  function renderQuizStep(container, lesson) {
    var answeredCount = 0;
    var correctCount = 0;
    var total = lesson.exercises.length;

    container.innerHTML =
      '<div class="shadow-toolbar"><div><strong>綜合練習（共 ' + total + ' 題）</strong><div id="quiz-score-line" style="font-size:13px;color:var(--ink-muted);">作答進度：0 / ' + total + '（答錯題目將自動排入未來 1 天～4 週回流複習）</div></div></div>' +
      '<div id="quiz-list-box"></div>';

    var listBox = container.querySelector("#quiz-list-box");
    var scoreLine = container.querySelector("#quiz-score-line");

    lesson.exercises.forEach(function (ex, idx) {
      var wrap = document.createElement("div");
      listBox.appendChild(wrap);
      mountExercise(wrap, ex, idx + 1, function (ok) {
        answeredCount++;
        if (ok) correctCount++;
        var pct = Math.round((correctCount / total) * 100);
        scoreLine.textContent = "作答進度：" + answeredCount + " / " + total + " ・ 目前答對 " + correctCount + " 題（" + pct + "%）";
        global.JP_PROGRESS.recordAttempt({
          lessonDate: lesson.date,
          section: "exercise",
          itemId: ex.id,
          isCorrect: ok,
          promptPreview: ex.promptZh || ex.promptJa || ex.id,
          linkedIds: ex.linkedIds
        });
        if (answeredCount === total) {
          global.JP_PROGRESS.markStepDone(lesson.date, "quiz", { quizScore: pct });
          toast("綜合練習完成！正確率 " + pct + "%，已蓋上完成印章。");
        }
        syncHeaderUI();
      });
    });
  }

  function mountExercise(container, ex, num, onResult) {
    if (ex.type === "match_pairs") {
      global.JP_QUIZ.mountMatchPairsCard(container, {
        level: ex.level,
        promptZh: "第 " + num + " 題：" + ex.promptZh,
        pairs: ex.pairs,
        explanation: ex.explanation,
        onResult: onResult
      });
    } else if (ex.type === "cloze_choice") {
      global.JP_QUIZ.mountChoiceCard(container, {
        badge: "情境克漏字 " + num,
        level: ex.level,
        promptHtml: esc(ex.promptJa),
        subHtml: esc(ex.promptZh),
        audioOpts: { id: "ex_" + ex.id, audioPath: ex.audioPath, text: ex.audioJa },
        options: ex.options,
        answer: ex.answer,
        explanation: ex.explanation,
        onResult: onResult
      });
    } else if (ex.type === "word_bank") {
      global.JP_QUIZ.mountWordBankCard(container, {
        badge: "字卡組句 " + num,
        level: ex.level,
        audioOnly: false,
        audioOpts: { id: "ex_" + ex.id, audioPath: ex.audioPath, text: ex.targetJa },
        promptZh: ex.promptZh,
        targetJa: ex.targetJa,
        targetRuby: ex.targetRuby,
        answerTokens: ex.answerTokens,
        distractors: ex.distractors,
        explanation: ex.explanation,
        onResult: onResult
      });
    } else if (ex.type === "dialogue_reply") {
      var ctxHtml = (ex.contextLines || []).map(function (c) {
        return '<div style="margin-bottom:4px;"><strong>' + esc(c.speaker) + '：</strong>' + esc(c.ja) + ' <span style="font-size:13px;color:var(--ink-muted);">（' + esc(c.zh) + '）</span></div>';
      }).join("");
      global.JP_QUIZ.mountChoiceCard(container, {
        badge: "對話接話 " + num,
        level: ex.level,
        promptHtml: ctxHtml,
        subHtml: esc(ex.promptZh),
        audioOpts: { id: "ex_" + ex.id, audioPath: ex.audioPath, text: ex.audioJa },
        options: ex.options,
        answer: ex.answer,
        explanation: ex.explanation,
        onResult: onResult
      });
    }
  }

  function bindBookmarkAndNoteControls(container) {
    container.querySelectorAll(".js-bm").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var kind = btn.getAttribute("data-kind");
        var id = btn.getAttribute("data-id");
        var now = global.JP_PROGRESS.toggleBookmark(kind, id);
        btn.classList.toggle("is-saved", now);
        btn.querySelector("span").textContent = now ? "已收藏" : "收藏";
        toast(now ? "已收藏至筆記本" : "已取消收藏");
      });
    });

    container.querySelectorAll(".js-note-save").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var kind = btn.getAttribute("data-kind");
        var id = btn.getAttribute("data-id");
        var inp = container.querySelector('.js-note-inp[data-kind="' + kind + '"][data-id="' + id + '"]');
        if (inp) {
          global.JP_PROGRESS.setNote(kind, id, inp.value);
          toast("已儲存筆記");
        }
      });
    });
  }

  // -------------------------------------------------------------------------
  // Tab 2: Monthly Calendar & Missed Lesson Makeup
  // -------------------------------------------------------------------------
  function renderCalendarTab(main) {
    var idx = getIndex();
    var lessonsByDate = {};
    (idx.lessons || []).forEach(function (l) { lessonsByDate[l.date] = l; });
    var allDates = Object.keys(lessonsByDate);
    var missedDates = global.JP_PROGRESS.getMissedLessonDates(allDates);
    var today = global.JP_PROGRESS.todayLocalIso();

    var y = appState.calYear;
    var m = appState.calMonth;
    var firstDay = new Date(y, m, 1);
    var startDow = (firstDay.getDay() + 6) % 7; // Monday = 0
    var daysInMonth = new Date(y, m + 1, 0).getDate();

    var html = [];
    html.push('<section class="paper-sheet">');
    html.push('<div class="cal-header">');
    html.push('<div><h2 class="section-heading" style="margin:0;">學習月曆與補課</h2><p class="section-sub" style="margin:2px 0 0;">漏掉的日子隨時可以點進來補學，補完自動蓋上「補済」印章。</p></div>');
    html.push('<button type="button" class="filter-chip js-cal-missed' + (appState.calOnlyMissed ? " is-active" : "") + '">只看未完成補課（' + missedDates.length + ' 天）</button>');
    html.push('</div>');

    if (appState.calOnlyMissed) {
      if (!missedDates.length) {
        html.push('<p style="color:var(--matcha);font-weight:600;">目前沒有漏掉未補的課程，太棒了！</p>');
      } else {
        html.push('<div class="card-stack">');
        missedDates.forEach(function (dt) {
          var l = lessonsByDate[dt];
          var st = global.JP_PROGRESS.getLessonStatus(dt);
          html.push('<div class="study-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">');
          html.push('<div><div style="font-size:13px;color:var(--ink-muted);">' + esc(dt) + ' ・ ' + esc(l.categoryName) + '</div><strong>' + esc(l.titleZh) + '</strong></div>');
          html.push('<div class="shadow-group"><span class="hanko-stamp ' + (st === "in_progress" ? "is-yamabuki" : "is-muted") + '">' + (st === "in_progress" ? "途" : "未") + '</span><button type="button" class="btn btn-primary btn-sm js-open-date" data-date="' + esc(dt) + '">前往補課</button></div>');
          html.push('</div>');
        });
        html.push('</div>');
      }
    } else {
      html.push('<div class="cal-header" style="margin-bottom:8px;">');
      html.push('<button type="button" class="btn btn-sm js-cal-prev">← 上個月</button>');
      html.push('<strong style="font-family:var(--font-serif);font-size:18px;">' + y + ' 年 ' + (m + 1) + ' 月</strong>');
      html.push('<button type="button" class="btn btn-sm js-cal-next">下個月 →</button>');
      html.push('</div>');

      html.push('<div class="cal-grid">');
      WEEKDAY_JA.forEach(function (d) { html.push('<div class="cal-dow">' + d + '</div>'); });
      for (var i = 0; i < startDow; i++) html.push('<div class="cal-cell is-empty"></div>');

      for (var day = 1; day <= daysInMonth; day++) {
        var ds = y + "-" + String(m + 1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
        var lesson = lessonsByDate[ds];
        var isToday = ds === today;

        if (!lesson) {
          html.push('<div class="cal-cell no-lesson' + (isToday ? " is-today" : "") + '"><span class="cal-day-num">' + day + '</span></div>');
        } else {
          var st = global.JP_PROGRESS.getLessonStatus(ds);
          var stamp = '<span class="hanko-stamp is-indigo" style="min-width:24px;height:22px;font-size:11px;">課</span>';
          if (st === "done") stamp = '<span class="hanko-stamp" style="min-width:24px;height:22px;font-size:11px;">済</span>';
          else if (st === "makeup") stamp = '<span class="hanko-stamp" style="min-width:28px;height:22px;font-size:10px;">補済</span>';
          else if (st === "in_progress") stamp = '<span class="hanko-stamp is-yamabuki" style="min-width:24px;height:22px;font-size:11px;">途</span>';
          else if (st === "missed") stamp = '<span class="hanko-stamp is-muted" style="min-width:24px;height:22px;font-size:11px;">未</span>';

          html.push('<button type="button" class="cal-cell js-open-date' + (isToday ? " is-today" : "") + '" data-date="' + ds + '" title="' + esc(lesson.titleZh) + '"><span class="cal-day-num">' + day + '</span>' + stamp + '</button>');
        }
      }
      html.push('</div>');
      html.push('<div class="card-meta-row" style="margin-top:12px;font-size:12px;color:var(--ink-muted);"><span>圖例：</span><span class="hanko-stamp" style="min-width:22px;height:20px;font-size:10px;">済</span><span>當日完成</span><span class="hanko-stamp" style="min-width:26px;height:20px;font-size:10px;">補済</span><span>補課完成</span><span class="hanko-stamp is-yamabuki" style="min-width:22px;height:20px;font-size:10px;">途</span><span>進行中</span><span class="hanko-stamp is-muted" style="min-width:22px;height:20px;font-size:10px;">未</span><span>可補課</span></div>');
    }
    html.push('</section>');

    // All published lessons archive list
    html.push('<section class="paper-sheet"><h3 class="section-heading" style="font-size:17px;">全部已發布課程（' + idx.lessons.length + ' 課）</h3><div class="card-stack">');
    (idx.lessons || []).forEach(function (l) {
      var st = global.JP_PROGRESS.getLessonStatus(l.date);
      var lbl = st === "done" ? "済" : (st === "makeup" ? "補済" : (st === "in_progress" ? "途" : (st === "missed" ? "未" : "新")));
      var cls = st === "done" || st === "makeup" ? "" : (st === "in_progress" ? "is-yamabuki" : (st === "missed" ? "is-muted" : "is-indigo"));
      html.push('<div class="study-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;">');
      html.push('<div><div style="font-size:12px;color:var(--ink-muted);">' + esc(l.date) + ' ・ ' + esc(l.categoryName) + ' ・ ' + l.vocabCount + '字 / ' + l.grammarCount + '文法</div><strong>' + esc(l.titleZh) + '</strong></div>');
      html.push('<div class="shadow-group"><span class="hanko-stamp ' + cls + '">' + lbl + '</span><button type="button" class="btn btn-sm js-open-date" data-date="' + esc(l.date) + '">開啟</button></div>');
      html.push('</div>');
    });
    html.push('</div></section>');

    main.innerHTML = html.join("");

    main.querySelector(".js-cal-missed").addEventListener("click", function () {
      appState.calOnlyMissed = !appState.calOnlyMissed;
      renderCalendarTab(main);
    });
    var prevBtn = main.querySelector(".js-cal-prev");
    if (prevBtn) prevBtn.addEventListener("click", function () {
      appState.calMonth--;
      if (appState.calMonth < 0) { appState.calMonth = 11; appState.calYear--; }
      renderCalendarTab(main);
    });
    var nextBtn = main.querySelector(".js-cal-next");
    if (nextBtn) nextBtn.addEventListener("click", function () {
      appState.calMonth++;
      if (appState.calMonth > 11) { appState.calMonth = 0; appState.calYear++; }
      renderCalendarTab(main);
    });
    main.querySelectorAll(".js-open-date").forEach(function (btn) {
      btn.addEventListener("click", function () {
        appState.currentDate = btn.getAttribute("data-date");
        appState.currentStep = global.JP_PROGRESS.getLessonProgress(appState.currentDate).lastStep || "vocab";
        appState.tab = "today";
        renderCurrentView();
      });
    });
  }

  // -------------------------------------------------------------------------
  // Tab 3: Renshuu-Style Personal Vocab & Grammar Notebook + Flashcards
  // -------------------------------------------------------------------------
  function renderNotebookTab(main) {
    var kind = appState.nbKind;
    var rawList = kind === "vocab" ? getVocabBank() : getGrammarBank();
    var q = appState.nbQuery.trim().toLowerCase();

    var filtered = rawList.filter(function (item) {
      if (appState.nbLevel !== "ALL" && item.level !== appState.nbLevel) return false;
      if (appState.nbFilter === "bookmarked" && !global.JP_PROGRESS.isBookmarked(kind, item.id)) return false;
      if (appState.nbFilter === "noted" && !global.JP_PROGRESS.getNote(kind, item.id)) return false;
      if (appState.nbFilter === "frequent" && global.JP_PROGRESS.getErrorCount(kind, item.id) < 1) return false;
      if (q) {
        var hay = ((item.word || item.pattern || "") + " " + (item.reading || "") + " " + (item.meaning || "") + " " + global.JP_PROGRESS.getNote(kind, item.id)).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var html = [];
    html.push('<section class="paper-sheet">');
    html.push('<div class="cal-header" style="flex-wrap:wrap;">');
    html.push('<div><h2 class="section-heading" style="margin:0;">單字・文法筆記本</h2><p class="section-sub" style="margin:2px 0 0;">依目前使用者獨立儲存，可直接對篩選清單啟動閃卡或小測驗複習。</p></div>');
    html.push('<div class="seg-control">');
    html.push('<button type="button" class="seg-btn js-nb-kind' + (kind === "vocab" ? " is-active" : "") + '" data-kind="vocab">單字筆記（' + getVocabBank().length + '）</button>');
    html.push('<button type="button" class="seg-btn js-nb-kind' + (kind === "grammar" ? " is-active" : "") + '" data-kind="grammar">文法筆記（' + getGrammarBank().length + '）</button>');
    html.push('</div></div>');

    html.push('<div class="filter-bar">');
    [
      { k: "all", lbl: "全部" },
      { k: "bookmarked", lbl: "已收藏" },
      { k: "noted", lbl: "有個人筆記" },
      { k: "frequent", lbl: "曾答錯" }
    ].forEach(function (f) {
      html.push('<button type="button" class="filter-chip js-nb-filter' + (appState.nbFilter === f.k ? " is-active" : "") + '" data-f="' + f.k + '">' + f.lbl + '</button>');
    });
    ["ALL", "N5", "N4", "N3"].forEach(function (lv) {
      html.push('<button type="button" class="filter-chip js-nb-level' + (appState.nbLevel === lv ? " is-active" : "") + '" data-lv="' + lv + '">' + (lv === "ALL" ? "全等級" : lv) + '</button>');
    });
    html.push('</div>');

    html.push('<div class="shadow-group" style="justify-content:space-between;margin-bottom:14px;">');
    html.push('<input type="search" id="nb-search-input" class="text-input" style="max-width:340px;" placeholder="搜尋日文、假名、中文或筆記內容..." value="' + esc(appState.nbQuery) + '">');
    html.push('<div class="shadow-group">');
    html.push('<button type="button" class="btn btn-primary btn-sm js-nb-flash"' + (!filtered.length ? " disabled" : "") + '>閃卡複習（' + filtered.length + '）</button>');
    html.push('<button type="button" class="btn btn-sm js-nb-quiz"' + (filtered.length < 4 ? " disabled" : "") + '>筆記小測驗</button>');
    html.push('</div></div>');

    if (!filtered.length) {
      html.push('<p style="color:var(--ink-muted);">目前篩選條件下沒有符合的項目。</p>');
    } else {
      html.push('<div class="card-stack">');
      filtered.forEach(function (item) {
        var saved = global.JP_PROGRESS.isBookmarked(kind, item.id);
        var note = global.JP_PROGRESS.getNote(kind, item.id);
        var errs = global.JP_PROGRESS.getErrorCount(kind, item.id);
        html.push('<article class="study-card">');
        html.push('<div class="card-head"><div>');
        if (kind === "vocab") {
          html.push('<h4 class="word-main jp-text" style="font-size:20px;">' + renderRuby(item.ruby) + '</h4><div class="word-reading">' + esc(item.reading) + '</div>');
        } else {
          html.push('<h4 class="grammar-pattern" style="font-size:18px;">' + esc(item.pattern) + '</h4><div class="grammar-conn">接續：' + esc(item.connection) + '</div>');
        }
        html.push('</div><div class="card-actions">');
        html.push('<button type="button" class="speak-btn js-nb-speak" data-id="' + esc(item.id) + '">' + speakSvg() + '</button>');
        html.push('<button type="button" class="bookmark-btn js-bm' + (saved ? " is-saved" : "") + '" data-kind="' + kind + '" data-id="' + esc(item.id) + '">' + BOOKMARK_SVG + '<span>' + (saved ? "已收藏" : "收藏") + '</span></button>');
        html.push('</div></div>');

        html.push('<div class="card-meta-row"><span class="tag-pill level-' + esc(item.level) + '">' + esc(item.level) + '</span><span class="tag-pill">' + esc(item.categoryName || "") + '</span>' + (errs > 0 ? '<span class="tag-pill tier-core">答錯 ' + errs + ' 次</span>' : '') + '</div>');
        html.push('<div class="card-meaning">' + esc(item.meaning) + '</div>');
        html.push('<div class="card-nuance">' + esc(item.nuance) + '</div>');
        if (kind === "grammar" && item.demoRuby) {
          html.push('<div class="linked-ex-box"><div class="ex-ja jp-text">' + renderRuby(item.demoRuby) + '</div><div class="ex-zh">' + esc(item.demoZh) + '</div></div>');
        } else if (kind === "vocab" && item.sampleExample) {
          html.push('<div class="linked-ex-box"><div class="ex-ja jp-text">' + renderRuby(item.sampleExample.ruby) + '</div><div class="ex-zh">' + esc(item.sampleExample.zh) + '</div></div>');
        }

        html.push('<div class="note-inline"><div class="note-input-row">');
        html.push('<input type="text" class="text-input js-note-inp" data-kind="' + kind + '" data-id="' + esc(item.id) + '" placeholder="編輯個人筆記..." value="' + esc(note) + '">');
        html.push('<button type="button" class="btn btn-sm js-note-save" data-kind="' + kind + '" data-id="' + esc(item.id) + '">儲存</button>');
        html.push('</div></div>');
        html.push('</article>');
      });
      html.push('</div>');
    }

    html.push('</section>');
    main.innerHTML = html.join("");

    main.querySelectorAll(".js-nb-kind").forEach(function (b) {
      b.addEventListener("click", function () { appState.nbKind = b.getAttribute("data-kind"); renderNotebookTab(main); });
    });
    main.querySelectorAll(".js-nb-filter").forEach(function (b) {
      b.addEventListener("click", function () { appState.nbFilter = b.getAttribute("data-f"); renderNotebookTab(main); });
    });
    main.querySelectorAll(".js-nb-level").forEach(function (b) {
      b.addEventListener("click", function () { appState.nbLevel = b.getAttribute("data-lv"); renderNotebookTab(main); });
    });
    var searchInp = main.querySelector("#nb-search-input");
    if (searchInp) {
      searchInp.addEventListener("input", function () { appState.nbQuery = searchInp.value; renderNotebookTab(main); });
    }
    main.querySelectorAll(".js-nb-speak").forEach(function (b) {
      b.addEventListener("click", function () {
        var found = filtered.find(function (x) { return x.id === b.getAttribute("data-id"); });
        if (!found) return;
        if (kind === "vocab") global.JP_AUDIO.play({ id: "vocab_" + found.id, audioPath: found.audioPath, text: found.word });
        else global.JP_AUDIO.play({ id: "grammar_" + found.id + "_demo", audioPath: found.demoAudioPath, text: found.demoJa });
      });
    });
    main.querySelector(".js-nb-flash").addEventListener("click", function () { openNotebookFlashcards(kind, filtered); });
    main.querySelector(".js-nb-quiz").addEventListener("click", function () { openNotebookQuiz(kind, filtered); });
    bindBookmarkAndNoteControls(main);
  }

  function openNotebookFlashcards(kind, items) {
    var idx = 0;
    var revealed = false;
    function showCard() {
      var item = items[idx];
      var title = (kind === "vocab" ? "單字閃卡" : "文法閃卡") + "（" + (idx + 1) + " / " + items.length + "）";
      var front = kind === "vocab"
        ? '<div class="word-main jp-text" style="font-size:28px;margin:16px 0;">' + renderRuby(item.ruby) + '</div>'
        : '<div class="grammar-pattern" style="font-size:24px;margin:16px 0;">' + esc(item.pattern) + '</div>';
      var back = revealed
        ? '<div class="linked-ex-box" style="margin:12px 0;"><div class="card-meaning">' + esc(item.meaning) + '</div><div class="card-nuance">' + esc(item.nuance) + '</div>' +
          (global.JP_PROGRESS.getNote(kind, item.id) ? '<div style="margin-top:6px;font-size:13px;color:var(--indigo);">個人筆記：' + esc(global.JP_PROGRESS.getNote(kind, item.id)) + '</div>' : '') + '</div>'
        : '<button type="button" class="btn btn-primary js-fc-reveal" style="width:100%;margin:12px 0;">翻面看意思與筆記</button>';

      var body =
        '<div style="text-align:center;">' + front +
        '<button type="button" class="speak-btn js-fc-speak">' + speakSvg() + '<span>播放發音</span></button></div>' +
        back +
        '<div class="step-footer-nav">' +
        '<button type="button" class="btn btn-sm js-fc-prev"' + (idx === 0 ? " disabled" : "") + '>上一張</button>' +
        '<button type="button" class="btn btn-sm btn-primary js-fc-next">' + (idx < items.length - 1 ? "下一張 →" : "完成複習") + '</button>' +
        '</div>';

      openModal(title, body, function (box) {
        box.querySelector(".js-fc-speak").addEventListener("click", function () {
          if (kind === "vocab") global.JP_AUDIO.play({ audioPath: item.audioPath, text: item.word });
          else global.JP_AUDIO.play({ audioPath: item.demoAudioPath, text: item.demoJa });
        });
        var rev = box.querySelector(".js-fc-reveal");
        if (rev) rev.addEventListener("click", function () { revealed = true; showCard(); });
        var prev = box.querySelector(".js-fc-prev");
        if (prev) prev.addEventListener("click", function () { idx--; revealed = false; showCard(); });
        box.querySelector(".js-fc-next").addEventListener("click", function () {
          if (idx < items.length - 1) { idx++; revealed = false; showCard(); }
          else { closeModal(); toast("完成 " + items.length + " 張筆記閃卡複習！"); }
        });
      });
    }
    showCard();
  }

  function openNotebookQuiz(kind, items) {
    var pool = items.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 8);
    var cur = 0;
    var okCount = 0;

    function nextQ() {
      if (cur >= pool.length) {
        openModal("筆記小測驗完成", '<p>本次共答對 <strong>' + okCount + ' / ' + pool.length + '</strong> 題！</p><button type="button" class="btn btn-primary js-nq-done">結束</button>', function (box) {
          box.querySelector(".js-nq-done").addEventListener("click", closeModal);
        });
        return;
      }
      var target = pool[cur];
      var distractors = items.filter(function (x) { return x.id !== target.id; }).sort(function () { return Math.random() - 0.5; }).slice(0, 3);
      var opts = [target.meaning].concat(distractors.map(function (d) { return d.meaning; }));

      openModal("筆記小測驗（" + (cur + 1) + " / " + pool.length + "）", '<div id="nq-slot"></div><div style="margin-top:12px;text-align:right;"><button type="button" class="btn btn-primary btn-sm js-nq-next is-hidden">下一題 →</button></div>', function (box) {
        var nextBtn = box.querySelector(".js-nq-next");
        global.JP_QUIZ.mountChoiceCard(box.querySelector("#nq-slot"), {
          badge: kind === "vocab" ? "單字測驗" : "文法測驗",
          level: target.level,
          promptHtml: kind === "vocab" ? renderRuby(target.ruby) : esc(target.pattern),
          audioOpts: kind === "vocab" ? { audioPath: target.audioPath, text: target.word } : { audioPath: target.demoAudioPath, text: target.demoJa },
          options: opts,
          answer: target.meaning,
          explanation: target.nuance,
          onResult: function (ok) {
            if (ok) okCount++;
            nextBtn.classList.remove("is-hidden");
          }
        });
        nextBtn.addEventListener("click", function () { cur++; nextQ(); });
      });
    }
    nextQ();
  }

  // -------------------------------------------------------------------------
  // Tab 4: Multi-Week Active Mistake Recall Center
  // -------------------------------------------------------------------------
  function renderReviewTab(main) {
    var due = global.JP_PROGRESS.getDueMistakes();
    var upcoming = global.JP_PROGRESS.getUpcomingMistakes(28);
    var frequent = global.JP_PROGRESS.getFrequentMistakes();
    var mastered = global.JP_PROGRESS.getMasteredMistakes();

    var html = [];
    html.push('<div class="stat-strip">');
    html.push('<div class="stat-tile"><div class="stat-val" style="color:var(--vermilion);">' + due.length + '</div><div class="stat-lbl">今日到期錯題</div></div>');
    html.push('<div class="stat-tile"><div class="stat-val">' + upcoming.length + '</div><div class="stat-lbl">未來 4 週排程</div></div>');
    html.push('<div class="stat-tile"><div class="stat-val">' + frequent.length + '</div><div class="stat-lbl">高頻易錯（≥2次）</div></div>');
    html.push('<div class="stat-tile"><div class="stat-val" style="color:var(--matcha);">' + mastered.length + '</div><div class="stat-lbl">已掌握（卒業）</div></div>');
    html.push('</div>');

    html.push('<section class="paper-sheet">');
    html.push('<div class="cal-header" style="flex-wrap:wrap;">');
    html.push('<div><h2 class="section-heading" style="margin:0;">多週錯題自動回流複習</h2><p class="section-sub" style="margin:2px 0 0;">答錯的聽力、閱讀、寫作與測驗原題，會依「1 天 → 3 天 → 1 週 → 2 週 → 4 週」自動再現。</p></div>');
    html.push('<button type="button" class="btn btn-vermilion js-run-due"' + (!due.length ? " disabled" : "") + '>開始今日到期複習（' + due.length + ' 題）</button>');
    html.push('</div>');

    if (!due.length) {
      html.push('<p style="color:var(--matcha);font-weight:600;">今日到期的錯題皆已清空！日常練習答錯的題目會自動排入此佇列。</p>');
    } else {
      html.push('<div class="card-stack">');
      due.forEach(function (m) {
        html.push('<div class="study-card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">');
        html.push('<div><div class="card-meta-row" style="margin:0 0 4px;"><span class="tag-pill tier-core">' + esc(global.JP_PROGRESS.getStageLabel(m.stage)) + '</span><span class="tag-pill">來自 ' + esc(m.lessonDate) + '</span><span class="tag-pill">錯誤 ' + m.lapses + ' 次</span></div><div>' + esc(m.promptPreview || m.itemId) + '</div></div>');
        html.push('<button type="button" class="btn btn-sm js-run-one-mistake" data-key="' + esc(m.key) + '">立即複習</button>');
        html.push('</div>');
      });
      html.push('</div>');
    }
    html.push('</section>');

    // Upcoming 4-week schedule preview
    html.push('<section class="paper-sheet"><h3 class="section-heading" style="font-size:17px;">未來 4 週回流排程預告</h3>');
    if (!upcoming.length) {
      html.push('<p class="section-sub" style="margin:0;">目前未來 4 週尚無排程錯題。</p>');
    } else {
      html.push('<div class="card-stack">');
      upcoming.forEach(function (m) {
        html.push('<div class="study-card" style="padding:10px 14px;display:flex;justify-content:space-between;align-items:center;gap:8px;">');
        html.push('<div><strong>' + esc(m.nextDueDate) + '</strong> ・ <span class="tag-pill">' + esc(global.JP_PROGRESS.getStageLabel(m.stage)) + '</span> <span style="font-size:14px;">' + esc(m.promptPreview || m.itemId) + '</span></div>');
        html.push('<button type="button" class="btn btn-sm js-run-one-mistake" data-key="' + esc(m.key) + '">提前練習</button>');
        html.push('</div>');
      });
      html.push('</div>');
    }
    html.push('</section>');

    main.innerHTML = html.join("");

    main.querySelector(".js-run-due").addEventListener("click", function () { startMistakeRecallSession(due); });
    main.querySelectorAll(".js-run-one-mistake").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-key");
        var all = due.concat(upcoming);
        var found = all.find(function (m) { return m.key === key; });
        if (found) startMistakeRecallSession([found]);
      });
    });
  }

  function startMistakeRecallSession(mistakeList) {
    if (!mistakeList || !mistakeList.length) return;
    var pos = 0;

    function runItem() {
      if (pos >= mistakeList.length) {
        closeModal();
        toast("已完成本輪錯題回流複習！");
        syncHeaderUI();
        renderCurrentView();
        return;
      }
      var m = mistakeList[pos];
      var title = "錯題回流複習（" + (pos + 1) + " / " + mistakeList.length + "）・" + global.JP_PROGRESS.getStageLabel(m.stage);

      openModal(title, '<div class="loading-sheet">正在載入原題（' + esc(m.lessonDate) + '）…</div>');

      loadLessonByDate(m.lessonDate).then(function (lesson) {
        var bodyHtml =
          '<div class="card-meta-row" style="margin-top:0;"><span class="tag-pill">原課日期：' + esc(m.lessonDate) + '</span><span class="tag-pill tier-core">已錯 ' + m.lapses + ' 次</span></div>' +
          '<div id="recall-q-slot"></div>' +
          '<div style="margin-top:12px;text-align:right;"><button type="button" class="btn btn-primary btn-sm js-rc-next is-hidden">下一題 →</button></div>';

        openModal(title, bodyHtml, function (box) {
          var slot = box.querySelector("#recall-q-slot");
          var nextBtn = box.querySelector(".js-rc-next");
          var doneCb = function (ok) {
            var updated = global.JP_PROGRESS.recordReviewResult(m.key, ok);
            if (updated) {
              toast(updated.mastered ? "此題已完成 4 週驗證，正式掌握！" : (ok ? "答對！下次將於 " + updated.nextDueDate + " 再現" : "再次答錯，已重排明日複習"));
            }
            nextBtn.classList.remove("is-hidden");
          };
          nextBtn.addEventListener("click", function () { pos++; runItem(); });

          if (m.section === "reading") {
            var rq = (lesson.reading && lesson.reading.questions || []).find(function (q) { return q.id === m.itemId; });
            if (rq) {
              global.JP_QUIZ.mountChoiceCard(slot, { badge: "閱讀原題", level: rq.level, promptHtml: esc(rq.promptZh), options: rq.options, answer: rq.answer, explanation: rq.explanation, onResult: doneCb });
              return;
            }
          } else if (m.section === "listening") {
            var lt = (lesson.listeningTasks || []).find(function (t) { return t.id === m.itemId; });
            if (lt) { mountListeningTask(slot, lesson, lt, pos + 1, doneCb); return; }
          } else if (m.section === "writing") {
            var wt = (lesson.writingTasks || []).find(function (w) { return w.id === m.itemId; });
            if (wt) {
              var vMap = {}; lesson.vocab.forEach(function (v) { vMap[v.id] = v; });
              var gMap = {}; lesson.grammar.forEach(function (g) { gMap[g.id] = g; });
              global.JP_QUIZ.mountWritingCard(slot, {
                task: wt,
                grammarItem: gMap[wt.targetGrammarId],
                vocabItems: (wt.requiredVocabIds || []).map(function (id) { return vMap[id]; }).filter(Boolean),
                onResult: doneCb
              });
              return;
            }
          } else {
            var ex = (lesson.exercises || []).find(function (e) { return e.id === m.itemId; });
            if (ex) { mountExercise(slot, ex, pos + 1, doneCb); return; }
          }

          slot.innerHTML = '<p>無法還原此原題，已跳過。</p>';
          nextBtn.classList.remove("is-hidden");
        });
      }).catch(function (err) {
        toast(err.message);
        pos++;
        runItem();
      });
    }

    runItem();
  }

  // -------------------------------------------------------------------------
  // Tab 5: Plan A Multi-User Profile Manager, Records & JSON Backup
  // -------------------------------------------------------------------------
  function renderProfileTab(main) {
    var profiles = global.JP_STORAGE.listProfiles();
    var active = global.JP_STORAGE.getActiveProfile();
    var stats = global.JP_PROGRESS.getDashboardStats();

    function pct(obj) {
      return obj && obj.total > 0 ? Math.round((obj.ok / obj.total) * 100) + "%（" + obj.ok + "/" + obj.total + "）" : "尚無作答";
    }

    var html = [];
    // Multi-user switcher
    html.push('<section class="paper-sheet">');
    html.push('<h2 class="section-heading">使用者切換與管理（方案 A）</h2>');
    html.push('<p class="section-sub">每位使用者的學習進度、月曆印章、個人筆記與錯題排程均獨立儲存，互不干擾。</p>');
    html.push('<div class="card-stack" style="margin-bottom:14px;">');
    profiles.forEach(function (p) {
      var isAct = p.id === active.id;
      html.push('<div class="study-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;' + (isAct ? "border-color:var(--indigo);background:var(--indigo-tint);" : "") + '">');
      html.push('<div class="shadow-group"><span class="hanko-stamp ' + (isAct ? "" : "is-indigo") + '">' + esc(p.seal) + '</span><div><strong>' + esc(p.name) + '</strong>' + (isAct ? ' <span class="tag-pill tier-core">使用中</span>' : '') + '<div style="font-size:12px;color:var(--ink-muted);">目標等級：' + esc(p.targetLevel || "N4") + '</div></div></div>');
      html.push('<div class="shadow-group">');
      if (!isAct) html.push('<button type="button" class="btn btn-primary btn-sm js-switch-prof" data-pid="' + esc(p.id) + '">切換</button>');
      if (profiles.length > 1) html.push('<button type="button" class="btn btn-sm js-del-prof" data-pid="' + esc(p.id) + '">刪除</button>');
      html.push('</div></div>');
    });
    html.push('</div>');

    html.push('<div style="padding-top:12px;border-top:1px dashed var(--line);">');
    html.push('<strong style="font-size:14px;">新增使用者</strong>');
    html.push('<div class="shadow-group" style="margin-top:8px;">');
    html.push('<input type="text" id="new-prof-name" class="text-input" style="max-width:180px;" placeholder="輸入暱稱（例：媽媽）">');
    html.push('<select id="new-prof-seal" class="tool-btn">');
    global.JP_STORAGE.DEFAULT_SEALS.forEach(function (s) { html.push('<option value="' + s + '">印章：' + s + '</option>'); });
    html.push('</select>');
    html.push('<select id="new-prof-level" class="tool-btn"><option value="N5">目標 N5</option><option value="N4" selected>目標 N4</option><option value="N3">目標 N3</option></select>');
    html.push('<button type="button" class="btn btn-primary btn-sm js-add-prof">新增並切換</button>');
    html.push('</div></div>');
    html.push('</section>');

    // Learning Records Dashboard
    html.push('<div class="stat-strip">');
    html.push('<div class="stat-tile"><div class="stat-val">' + stats.streak + '</div><div class="stat-lbl">連續學習天數</div></div>');
    html.push('<div class="stat-tile"><div class="stat-val">' + stats.completedCount + '</div><div class="stat-lbl">完成課數（含補課 ' + stats.makeupCount + '）</div></div>');
    html.push('<div class="stat-tile"><div class="stat-val">' + stats.bookmarkedCount + '</div><div class="stat-lbl">收藏字彙・文法</div></div>');
    html.push('<div class="stat-tile"><div class="stat-val">' + stats.notesCount + '</div><div class="stat-lbl">個人筆記則數</div></div>');
    html.push('</div>');

    html.push('<section class="paper-sheet"><h3 class="section-heading" style="font-size:17px;">各項練習正確率</h3>');
    html.push('<div class="card-stack">');
    html.push('<div class="study-card" style="padding:10px 14px;display:flex;justify-content:space-between;"><span>短文閱讀理解</span><strong>' + pct(stats.skillStats.reading) + '</strong></div>');
    html.push('<div class="study-card" style="padding:10px 14px;display:flex;justify-content:space-between;"><span>互動聽力練習</span><strong>' + pct(stats.skillStats.listening) + '</strong></div>');
    html.push('<div class="study-card" style="padding:10px 14px;display:flex;justify-content:space-between;"><span>引導式寫作</span><strong>' + pct(stats.skillStats.writing) + '</strong></div>');
    html.push('<div class="study-card" style="padding:10px 14px;display:flex;justify-content:space-between;"><span>綜合闖關練習</span><strong>' + pct(stats.skillStats.exercise) + '</strong></div>');
    html.push('</div></section>');

    // Recent Logs
    html.push('<section class="paper-sheet"><h3 class="section-heading" style="font-size:17px;">近期學習紀錄</h3>');
    if (!stats.recentLogs.length) {
      html.push('<p class="section-sub" style="margin:0;">尚未有完成紀錄，開始今日課程或錯題複習後將自動寫入。</p>');
    } else {
      html.push('<div class="card-stack">');
      stats.recentLogs.slice(0, 12).forEach(function (lg) {
        html.push('<div style="padding:8px 0;border-bottom:1px dashed var(--line);font-size:14px;display:flex;justify-content:space-between;gap:10px;"><span><strong>' + esc(lg.date) + '</strong> ・ ' + esc(lg.section) + '：' + esc(lg.detail || "") + '</span><span style="color:var(--ink-muted);font-size:12px;">' + esc(lg.lessonDate || "") + '</span></div>');
      });
      html.push('</div>');
    }
    html.push('</section>');

    // JSON Backup for current user
    html.push('<section class="paper-sheet"><h3 class="section-heading" style="font-size:17px;">跨裝置備份同步（目前使用者：' + esc(active.name) + '）</h3>');
    html.push('<p class="section-sub">可將目前使用者的所有紀錄、筆記與錯題排程匯出為 JSON 檔，於手機或另一台電腦匯入續學。</p>');
    html.push('<div class="shadow-group">');
    html.push('<button type="button" class="btn btn-primary btn-sm js-export-json">匯出個人備份 JSON</button>');
    html.push('<label class="btn btn-sm" style="cursor:pointer;">匯入備份 JSON<input type="file" id="import-json-file" accept=".json,application/json" style="display:none;"></label>');
    html.push('</div></section>');

    main.innerHTML = html.join("");

    main.querySelectorAll(".js-switch-prof").forEach(function (b) {
      b.addEventListener("click", function () {
        var prof = global.JP_STORAGE.switchProfile(b.getAttribute("data-pid"));
        if (prof) {
          toast("已切換使用者為「" + prof.name + "」");
          syncHeaderUI();
          renderProfileTab(main);
        }
      });
    });

    main.querySelectorAll(".js-del-prof").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!window.confirm("確定要刪除此使用者的所有本機紀錄與筆記嗎？")) return;
        global.JP_STORAGE.deleteProfile(b.getAttribute("data-pid"));
        toast("已刪除使用者");
        syncHeaderUI();
        renderProfileTab(main);
      });
    });

    main.querySelector(".js-add-prof").addEventListener("click", function () {
      var nm = main.querySelector("#new-prof-name").value;
      var sl = main.querySelector("#new-prof-seal").value;
      var lv = main.querySelector("#new-prof-level").value;
      var created = global.JP_STORAGE.createProfile(nm, sl, lv);
      toast("已建立並切換至「" + created.name + "」");
      syncHeaderUI();
      renderProfileTab(main);
    });

    main.querySelector(".js-export-json").addEventListener("click", function () {
      var dataStr = global.JP_PROGRESS.exportUserJson();
      var blob = new Blob([dataStr], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "jp_daily_" + active.name + "_" + global.JP_PROGRESS.todayLocalIso() + ".json";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast("已下載個人備份檔");
    });

    var fileInp = main.querySelector("#import-json-file");
    if (fileInp) {
      fileInp.addEventListener("change", function () {
        var file = fileInp.files && fileInp.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            global.JP_PROGRESS.importUserJson(String(reader.result || ""));
            toast("已成功匯入個人紀錄與筆記！");
            syncHeaderUI();
            renderProfileTab(main);
          } catch (err) {
            toast(err.message || "匯入失敗");
          }
        };
        reader.readAsText(file, "utf-8");
      });
    }
  }

  // -------------------------------------------------------------------------
  // Main Render Router & Event Bootstrap
  // -------------------------------------------------------------------------
  function renderCurrentView() {
    syncHeaderUI();
    var main = document.getElementById("main-content");
    if (!main) return;
    if (appState.tab === "today") renderTodayTab(main);
    else if (appState.tab === "calendar") renderCalendarTab(main);
    else if (appState.tab === "notebook") renderNotebookTab(main);
    else if (appState.tab === "review") renderReviewTab(main);
    else if (appState.tab === "profile") renderProfileTab(main);
  }

  function init() {
    // Sync header buttons
    document.getElementById("brand-home-btn").addEventListener("click", function () {
      appState.tab = "today";
      renderCurrentView();
    });

    document.getElementById("toggle-ruby-btn").addEventListener("click", function () {
      var cur = global.JP_PROGRESS.getPrefs().showRuby !== false;
      global.JP_PROGRESS.setPref("showRuby", !cur);
      syncHeaderUI();
    });

    document.getElementById("cycle-rate-btn").addEventListener("click", function () {
      var r = global.JP_AUDIO.cycleRate();
      syncHeaderUI();
      toast("朗讀速度已切為 " + r + "x");
    });

    document.getElementById("profile-quick-btn").addEventListener("click", function () {
      appState.tab = "profile";
      renderCurrentView();
    });

    document.querySelectorAll("[data-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (global.JP_AUDIO) global.JP_AUDIO.stop();
        appState.tab = btn.getAttribute("data-tab");
        renderCurrentView();
        window.scrollTo({ top: 0, behavior: "instant" });
      });
    });

    // Re-render active recorder strip on recorder state changes
    if (global.JP_RECORDER) {
      global.JP_RECORDER.subscribe(function () {
        if (appState.tab === "today" && (appState.currentStep === "examples" || appState.currentStep === "reading" || appState.currentStep === "listening")) {
          var main = document.getElementById("main-content");
          var lesson = appState.lessonCache[appState.currentDate];
          if (main && lesson) renderLessonWorkspace(main, lesson);
        }
      });
    }

    renderCurrentView();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.JP_APP = { renderCurrentView: renderCurrentView };
})(window);

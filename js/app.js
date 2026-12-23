/* ==========================================================================
   日々日本語 v3.1 — Main Application Controller (window.JP_APP)
   Upgrades:
   - 3-tier Difficulty Switcher (初級 / 中級 / 高級) with instant presets
   - 4x2 No-Scroll 7-Step Grid Menu +「上一關」「下一關」navigation
   - Card-by-Card Focused Pager (with List toggle & keyboard support)
   - Vocab & Grammar sequential playback INCLUDING example sentences
   - Grammar speaker plays pattern ONLY; example speaker plays full sentence
   - Whole-passage Reading & Whole-dialogue Listening with compact inline Speak/Mic icons
   - Bilingual (JA/ZH switchable) Reading & Listening comprehension questions
   - Pure Favorites + Mistakes + Flashcards Collection tab (zero note inputs)
   ========================================================================== */
(function (global) {
  "use strict";

  var WEEKDAY_JA = ["月", "火", "水", "木", "金", "土", "日"];
  var STEPS = [
    { key: "vocab", num: "1", label: "生字" },
    { key: "grammar", num: "2", label: "文法" },
    { key: "examples", num: "3", label: "例句" },
    { key: "reading", num: "4", label: "短文" },
    { key: "listening", num: "5", label: "聽力" },
    { key: "writing", num: "6", label: "寫作" },
    { key: "quiz", num: "7", label: "綜合" }
  ];

  var DIFFICULTIES = [
    { key: "beginner", label: "初級", sub: "N5" },
    { key: "intermediate", label: "中級", sub: "N5–N4" },
    { key: "advanced", label: "高級", sub: "N5–N3" }
  ];

  var DIFFICULTY_JLPT_MAP = {
    beginner: { N5: true },
    intermediate: { N5: true, N4: true },
    advanced: { N5: true, N4: true, N3: true }
  };

  var FONT_SIZES = [
    { key: "md", label: "標準" },
    { key: "lg", label: "大" },
    { key: "xl", label: "特大" }
  ];

  var BOOKMARK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>';
  var MIC_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v5M8 22h8"/></svg>';
  var STOP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
  var PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
  var COMPARE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/></svg>';
  var FLASHCARD_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="15" height="12" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v11"/><path d="M7 11h7M7 14h4"/></svg>';
  var QUIZ_CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 9l2 2 4-4M8 15h8"/></svg>';
  var LIST_BOOK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/><circle cx="19" cy="18" r="2"/></svg>';
  var SCHEDULE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/><path d="M12 13v3l2 1"/></svg>';
  var CHART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h16"/><rect x="6" y="11" width="3" height="6"/><rect x="11" y="7" width="3" height="10"/><rect x="16" y="4" width="3" height="13"/></svg>';
  var HISTORY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  var STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9L12 3z"/></svg>';
  var MATCH_GAME_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="13" width="7" height="7" rx="1.5"/><rect x="14" y="13" width="7" height="7" rx="1.5"/><path d="M10 7.5h4M10 16.5h4"/></svg>';
  var CHEVRON_SVG = '<svg class="compact-entry-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

  var appState = {
    tab: "today",
    currentDate: null,
    currentStep: "vocab",
    stepIdx: { vocab: 0, grammar: 0, examples: 0, writing: 0, quiz: 0 },
    lessonCache: {},
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    calFilter: "all",      // "all" | "missed" | "upcoming"
    nbKind: "vocab",
    nbFilter: "all",       // "all" | "bookmarked" | "frequent"
    nbLevel: "ALL",
    nbQuery: "",
    nbChallengeStage: null, // null (overview) | "stage_1".."stage_4" | "stage_5" (boss)
    nbChallengeMode: "ja2zh",  // "ja2zh" | "zh2ja" | "audio" | "voice"
    nbChallengeAutoPlay: true,
    challengeStageCache: {},
    activeModalCleanup: null,
    activePagerCtl: null
  };

  function esc(s) { return global.JP_QUIZ.esc(s); }
  function renderRuby(s) { return global.JP_QUIZ.renderRuby(s); }
  function speakSvg() { return global.JP_QUIZ.SPEAK_SVG; }

  function cleanGrammarPattern(pattern, connection) {
    var cleaned = String(pattern || "")
      .replace(/[～〜~・／/（）()\[\]［］＿_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || String(pattern || "");
    if (connection && cleaned) {
      var escaped = cleaned.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      var m = String(connection).match(new RegExp(escaped + "[（(]([ぁ-ゖァ-ヺー]+)[）)]"));
      if (m && m[1]) return m[1];
    }
    if (cleaned === "方") return "かた";
    return cleaned;
  }

  function safeHttpUrl(url) {
    var trimmed = String(url || "").trim();
    if (!/^https?:\/\//i.test(trimmed)) return "";
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch (_e) {}
    return "";
  }

  function resolveLessonTier(rawLesson, diffKey) {
    if (!rawLesson || typeof rawLesson !== "object") return rawLesson;
    var targetDiff = diffKey || "intermediate";
    if (rawLesson.tiers && rawLesson.tiers[targetDiff]) {
      var tier = rawLesson.tiers[targetDiff];
      var resolvedTitleZh = tier.titleZh || rawLesson.titleZh;
      var resolvedSubtitleJa = tier.subtitleJa || rawLesson.subtitleJa;
      var resolvedSubtitleAudio = tier.subtitleAudioPath || (tier.subtitleJa && tier.subtitleJa !== rawLesson.subtitleJa ? "" : rawLesson.subtitleAudioPath);
      var resolvedBackgroundZh = tier.backgroundZh || rawLesson.backgroundZh;
      var resolvedFeaturedWork = tier.featuredWork || rawLesson.featuredWork || null;
      return Object.assign({}, rawLesson, tier, {
        difficulty: targetDiff,
        titleZh: resolvedTitleZh,
        subtitleJa: resolvedSubtitleJa,
        subtitleAudioPath: resolvedSubtitleAudio,
        backgroundZh: resolvedBackgroundZh,
        featuredWork: resolvedFeaturedWork,
        canDoZh: tier.canDoZh || rawLesson.canDoZh,
        _hasTiers: true,
        _hasPerTierTopic: Boolean(tier.titleZh && tier.titleZh !== rawLesson.titleZh)
      });
    }
    return Object.assign({}, rawLesson, { _hasTiers: false, _hasPerTierTopic: false });
  }

  function buildMatchReviewContext(lesson, diffKey) {
    var allowedLevels = DIFFICULTY_JLPT_MAP[diffKey] || DIFFICULTY_JLPT_MAP.intermediate;
    var audioMapByWord = {};
    (lesson.vocab || []).forEach(function (v) {
      if (v.word && v.audioPath) audioMapByWord[v.word] = v.audioPath;
    });
    var reviewPool = [];
    getVocabBank().forEach(function (item) {
      if (!item || !item.word || !item.meaning) return;
      if (item.audioPath && !audioMapByWord[item.word]) {
        audioMapByWord[item.word] = item.audioPath;
      }
      reviewPool.push({
        ja: item.word,
        reading: item.reading || "",
        zh: item.meaning,
        level: item.level || "N5",
        audioPath: item.audioPath || "",
        preferred: Boolean(allowedLevels[item.level])
      });
    });
    return { audioMapByWord: audioMapByWord, reviewPool: reviewPool };
  }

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
  function getChallengeIndex() {
    return global.JP_V3_CHALLENGE_INDEX || { version: "", totalStages: 0, totalSubcategories: 0, readySubcategories: 0, totalWords: 0, stages: [] };
  }

  function loadChallengeStage(stageId) {
    if (global.JP_V3_CHALLENGE_STAGES && global.JP_V3_CHALLENGE_STAGES[stageId]) {
      appState.challengeStageCache[stageId] = global.JP_V3_CHALLENGE_STAGES[stageId];
      return Promise.resolve(appState.challengeStageCache[stageId]);
    }
    if (appState.challengeStageCache[stageId]) {
      return Promise.resolve(appState.challengeStageCache[stageId]);
    }
    return new Promise(function (resolve, reject) {
      var idx = getChallengeIndex();
      var ver = idx.version || Date.now();
      var script = document.createElement("script");
      script.src = "data/vocab_challenge/" + stageId + ".js?v=" + ver;
      script.onload = function () {
        var data = global.JP_V3_CHALLENGE_STAGES && global.JP_V3_CHALLENGE_STAGES[stageId];
        if (data) {
          appState.challengeStageCache[stageId] = data;
          resolve(data);
        } else {
          reject(new Error("找不到單字挑戰資料：" + stageId));
        }
      };
      script.onerror = function () { reject(new Error("無法載入單字挑戰檔案：" + stageId)); };
      document.head.appendChild(script);
    });
  }

  function loadStageChallengeWords(stageId) {
    return loadChallengeStage(stageId).then(function (bundle) {
      var subs = (bundle && bundle.subcategories) || {};
      var all = [];
      Object.keys(subs).forEach(function (sid) {
        all = all.concat(subs[sid] || []);
      });
      return all;
    });
  }

  function loadAllReadyChallengeWords() {
    var idx = getChallengeIndex();
    var readyStages = (idx.stages || []).filter(function (st) { return st.readySubcategories > 0; });
    if (!readyStages.length) return Promise.resolve([]);
    return Promise.all(readyStages.map(function (st) { return loadChallengeStage(st.id); })).then(function (bundles) {
      var all = [];
      bundles.forEach(function (b) {
        var subs = (b && b.subcategories) || {};
        Object.keys(subs).forEach(function (sid) {
          all = all.concat(subs[sid] || []);
        });
      });
      return all;
    });
  }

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
  // Header Sync (Ruby, Font Size, Rate, Profile, Badges)
  // -------------------------------------------------------------------------
  function syncHeaderUI() {
    var prefs = global.JP_PROGRESS.getPrefs();
    var showRuby = prefs.showRuby !== false;
    document.body.classList.toggle("hide-ruby", !showRuby);

    var fontKey = prefs.fontSize || "lg";
    document.body.classList.remove("font-md", "font-lg", "font-xl");
    document.body.classList.add("font-" + fontKey);

    var rubyBtn = document.getElementById("toggle-ruby-btn");
    var rubyBadge = document.getElementById("ruby-state-badge");
    if (rubyBtn) {
      rubyBtn.classList.toggle("is-on", showRuby);
      rubyBtn.setAttribute("aria-pressed", showRuby ? "true" : "false");
    }
    if (rubyBadge) rubyBadge.textContent = showRuby ? "ON" : "OFF";

    var fontBadge = document.getElementById("font-state-badge");
    if (fontBadge) {
      var fSpec = FONT_SIZES.find(function (f) { return f.key === fontKey; }) || FONT_SIZES[1];
      fontBadge.textContent = fSpec.label;
    }

    var rateBadge = document.getElementById("rate-state-badge");
    if (rateBadge && global.JP_AUDIO) {
      rateBadge.textContent = global.JP_AUDIO.getState().rate.toFixed(2).replace(/\.00$/, ".0").replace(/0$/, "") + "x";
    }

    var profile = global.JP_STORAGE.getActiveProfile();
    var sealEl = document.getElementById("header-profile-seal");
    var nameEl = document.getElementById("header-profile-name");
    if (sealEl) sealEl.textContent = profile.seal;
    if (nameEl) nameEl.textContent = profile.name;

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

  function applyDifficulty(levelKey, hasTierContent) {
    if (global.JP_AUDIO) global.JP_AUDIO.stop();
    global.JP_PROGRESS.setPref("difficulty", levelKey);
    var suffix = hasTierContent ? "（已切換至該難度專屬教材）" : "";
    if (levelKey === "beginner") {
      global.JP_PROGRESS.setPref("showRuby", true);
      global.JP_PROGRESS.setPref("dialogueSubtitleMode", "full");
      global.JP_PROGRESS.setPref("compLang", "zh");
      if (global.JP_AUDIO) global.JP_AUDIO.setRate(0.85);
      toast("已切換為「初級 N5」：開啟假名、語速 0.85x" + suffix);
    } else if (levelKey === "intermediate") {
      global.JP_PROGRESS.setPref("showRuby", true);
      global.JP_PROGRESS.setPref("dialogueSubtitleMode", "ruby");
      global.JP_PROGRESS.setPref("compLang", "ja");
      if (global.JP_AUDIO) global.JP_AUDIO.setRate(1.0);
      toast("已切換為「中級 N5–N4」：語速 1.0x、題目預設日文" + suffix);
    } else {
      global.JP_PROGRESS.setPref("showRuby", false);
      global.JP_PROGRESS.setPref("dialogueSubtitleMode", "blind");
      global.JP_PROGRESS.setPref("compLang", "ja");
      if (global.JP_AUDIO) global.JP_AUDIO.setRate(1.0);
      toast("已切換為「高級 N5–N3」：隱藏假名、對話盲聽、自由造句" + suffix);
    }
    syncHeaderUI();
  }

  // -------------------------------------------------------------------------
  // Modal Helpers
  // -------------------------------------------------------------------------
  function runModalCleanup() {
    if (typeof appState.activeModalCleanup === "function") {
      try { appState.activeModalCleanup(); } catch (_e) {}
    }
    appState.activeModalCleanup = null;
  }

  function openModal(title, bodyHtml, onBind, modalOpts) {
    var root = document.getElementById("modal-root");
    if (!root) return;
    runModalCleanup();
    var hasBack = modalOpts && typeof modalOpts.onBack === "function";
    var backLabel = (modalOpts && modalOpts.backLabel) || "← 返回上層";
    root.innerHTML =
      '<div class="modal-card">' +
      '<div class="modal-head">' +
      '<h3 class="section-heading" style="margin:0;font-size:20px;">' + esc(title) + '</h3>' +
      '<div class="modal-head-actions">' +
      (hasBack ? '<button type="button" class="btn btn-sm js-modal-back">' + esc(backLabel) + '</button>' : '') +
      '<button type="button" class="btn btn-sm js-modal-close">關閉</button>' +
      '</div>' +
      '</div>' +
      '<div class="js-modal-body">' + bodyHtml + '</div>' +
      '</div>';
    root.classList.remove("is-hidden");
    root.querySelector(".js-modal-close").addEventListener("click", closeModal);
    if (hasBack) {
      root.querySelector(".js-modal-back").addEventListener("click", function () {
        runModalCleanup();
        if (global.JP_AUDIO) global.JP_AUDIO.stop();
        modalOpts.onBack();
      });
    }
    root.onclick = function (ev) { if (ev.target === root) closeModal(); };
    if (typeof onBind === "function") {
      var cleanup = onBind(root.querySelector(".js-modal-body"));
      if (typeof cleanup === "function") appState.activeModalCleanup = cleanup;
    }
  }

  function closeModal() {
    var root = document.getElementById("modal-root");
    if (!root) return;
    runModalCleanup();
    if (global.JP_AUDIO) global.JP_AUDIO.stop();
    root.classList.add("is-hidden");
    root.innerHTML = "";
  }

  function buildCompactEntryBtnHtml(opts) {
    return (
      '<button type="button" class="compact-entry-btn ' + esc(opts.cls || "") + (opts.accent ? " is-" + esc(opts.accent) : "") + '">' +
      '<span class="compact-entry-icon">' + opts.iconSvg + '</span>' +
      '<span class="compact-entry-body">' +
      '<span class="compact-entry-title">' + esc(opts.title) + '</span>' +
      (opts.sub ? '<span class="compact-entry-sub">' + esc(opts.sub) + '</span>' : '') +
      '</span>' +
      (opts.badge != null ? '<span class="compact-entry-badge">' + esc(opts.badge) + '</span>' : '') +
      CHEVRON_SVG +
      '</button>'
    );
  }

  // -------------------------------------------------------------------------
  // Compact Inline Icon Recorder (for Reading & Dialogue) & Full Strip (Examples)
  // -------------------------------------------------------------------------
  function buildInlineMicIconsHtml(itemId) {
    var recState = global.JP_RECORDER ? global.JP_RECORDER.getState() : { recordingId: null };
    var isRec = recState.recordingId === itemId;
    var hasRec = global.JP_RECORDER && global.JP_RECORDER.hasRecording(itemId);
    var out = [];
    out.push(
      '<button type="button" class="inline-icon-btn js-rec-toggle' + (isRec ? " is-recording" : "") + '" ' +
      'data-rec-id="' + esc(itemId) + '" title="' + (isRec ? "停止錄音" : "發音練習（錄音跟讀）") + '" ' +
      'aria-label="' + (isRec ? "停止錄音" : "發音練習") + '">' + (isRec ? STOP_SVG : MIC_SVG) + '</button>'
    );
    if (hasRec && !isRec) {
      out.push('<button type="button" class="inline-icon-btn is-ready js-rec-play" data-rec-id="' + esc(itemId) + '" title="播放自己的錄音" aria-label="播放自己的錄音">' + PLAY_SVG + '</button>');
      out.push('<button type="button" class="inline-icon-btn is-compare js-rec-compare" data-rec-id="' + esc(itemId) + '" title="原音與自己對照" aria-label="原音與自己對照">' + COMPARE_SVG + '</button>');
    }
    return out.join("");
  }

  function buildRecorderStripHtml(itemId) {
    var recState = global.JP_RECORDER ? global.JP_RECORDER.getState() : { recordingId: null };
    var isRec = recState.recordingId === itemId;
    var hasRec = global.JP_RECORDER && global.JP_RECORDER.hasRecording(itemId);
    var html = [];
    html.push('<div class="rec-strip" data-rec-slot="' + esc(itemId) + '">');
    html.push('<button type="button" class="rec-btn js-rec-toggle' + (isRec ? " is-recording" : "") + '" data-rec-id="' + esc(itemId) + '"><span class="rec-dot"></span><span>' + (isRec ? "停止錄音" : "錄音跟讀") + '</span></button>');
    if (hasRec) {
      html.push('<button type="button" class="btn btn-sm js-rec-play" data-rec-id="' + esc(itemId) + '">聽自己</button>');
      html.push('<button type="button" class="btn btn-sm btn-primary js-rec-compare" data-rec-id="' + esc(itemId) + '">原音對照</button>');
    }
    html.push('</div>');
    return html.join("");
  }

  function bindRecorderButtons(container, audioLookupMap) {
    container.querySelectorAll(".js-rec-toggle").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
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
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        global.JP_RECORDER.playRecording(btn.getAttribute("data-rec-id"));
      });
    });

    container.querySelectorAll(".js-rec-compare").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var id = btn.getAttribute("data-rec-id");
        var nativeOpts = audioLookupMap[id];
        if (!nativeOpts) return;
        btn.classList.add("is-playing");
        global.JP_RECORDER.compareWithNative(id, nativeOpts, function (phase) {
          if (phase === "done") btn.classList.remove("is-playing");
        });
      });
    });
  }

  // -------------------------------------------------------------------------
  // Reusable Card-by-Card Pager Controller (Stateful — hides/shows mounted items)
  // -------------------------------------------------------------------------
  function attachStatefulPager(container, stepKey, itemElements, unitLabel) {
    var total = itemElements.length;
    if (!total) return null;

    var prefs = global.JP_PROGRESS.getPrefs();
    var viewMode = prefs.viewMode === "list" ? "list" : "card";
    var curIdx = Math.min(total - 1, Math.max(0, appState.stepIdx[stepKey] || 0));

    var topBar = document.createElement("div");
    topBar.className = "pager-top-bar";

    var bottomBar = document.createElement("div");
    bottomBar.className = "pager-bottom-bar";

    var listHost = itemElements[0].parentNode;
    listHost.parentNode.insertBefore(topBar, listHost);
    listHost.parentNode.insertBefore(bottomBar, listHost.nextSibling);

    function sync() {
      appState.stepIdx[stepKey] = curIdx;
      var isCard = viewMode === "card";

      itemElements.forEach(function (el, idx) {
        el.classList.toggle("is-page-hidden", isCard && idx !== curIdx);
      });

      // Top bar: quick-jump numbered pills + Card/List mode switch
      var topHtml = [];
      topHtml.push('<div class="pager-dots" role="tablist" aria-label="項目切換">');
      if (isCard) {
        for (var i = 0; i < total; i++) {
          topHtml.push(
            '<button type="button" class="pager-dot js-p-jump' + (i === curIdx ? " is-active" : "") + '" data-idx="' + i + '">' + (i + 1) + '</button>'
          );
        }
      } else {
        topHtml.push('<span class="pager-list-label">全部總覽（共 ' + total + ' ' + esc(unitLabel) + '）</span>');
      }
      topHtml.push('</div>');
      topHtml.push(
        '<div class="seg-control seg-compact">' +
        '<button type="button" class="seg-btn js-p-mode' + (isCard ? " is-active" : "") + '" data-mode="card">單卡</button>' +
        '<button type="button" class="seg-btn js-p-mode' + (!isCard ? " is-active" : "") + '" data-mode="list">總覽</button>' +
        '</div>'
      );
      topBar.innerHTML = topHtml.join("");

      topBar.querySelectorAll(".js-p-jump").forEach(function (b) {
        b.addEventListener("click", function () {
          curIdx = Number(b.getAttribute("data-idx"));
          sync();
        });
      });
      topBar.querySelectorAll(".js-p-mode").forEach(function (b) {
        b.addEventListener("click", function () {
          viewMode = b.getAttribute("data-mode");
          global.JP_PROGRESS.setPref("viewMode", viewMode);
          sync();
        });
      });

      // Bottom thumb-zone prev/next bar (shown in card mode only)
      if (isCard && total > 1) {
        bottomBar.classList.remove("is-hidden");
        bottomBar.innerHTML =
          '<button type="button" class="btn pager-nav-btn js-p-prev"' + (curIdx <= 0 ? " disabled" : "") + '>← 上一個</button>' +
          '<span class="pager-counter">' + (curIdx + 1) + ' / ' + total + '</span>' +
          '<button type="button" class="btn btn-primary pager-nav-btn js-p-next"' + (curIdx >= total - 1 ? " disabled" : "") + '>下一個 →</button>';
        bottomBar.querySelector(".js-p-prev").addEventListener("click", function () {
          if (curIdx > 0) { curIdx--; sync(); }
        });
        bottomBar.querySelector(".js-p-next").addEventListener("click", function () {
          if (curIdx < total - 1) { curIdx++; sync(); }
        });
      } else {
        bottomBar.classList.add("is-hidden");
        bottomBar.innerHTML = "";
      }
    }

    sync();

    var ctl = {
      goTo: function (idx) {
        if (idx >= 0 && idx < total) {
          curIdx = idx;
          sync();
        }
      },
      prev: function () { if (viewMode === "card" && curIdx > 0) { curIdx--; sync(); } },
      next: function () { if (viewMode === "card" && curIdx < total - 1) { curIdx++; sync(); } }
    };
    appState.activePagerCtl = ctl;
    return ctl;
  }

  // -------------------------------------------------------------------------
  // Tab 1: Today's 7-Step Lesson Workspace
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

  function renderLessonWorkspace(main, rawLesson) {
    appState.activePagerCtl = null;
    var prefs = global.JP_PROGRESS.getPrefs();
    var curDiff = prefs.difficulty || "intermediate";
    var lesson = resolveLessonTier(rawLesson, curDiff);
    var prog = global.JP_PROGRESS.getLessonProgress(lesson.date);
    var status = global.JP_PROGRESS.getLessonStatus(lesson.date);
    var dueMistakes = global.JP_PROGRESS.getDueMistakes();
    var idx = getIndex();
    var summary = (idx.lessons || []).find(function (l) { return l.date === lesson.date; }) || {};
    var wd = WEEKDAY_JA[lesson.weekday] || "";

    var statusStamp = "";
    if (status === "done") statusStamp = '<span class="hanko-stamp">済</span>';
    else if (status === "makeup") statusStamp = '<span class="hanko-stamp">補済</span>';
    else if (status === "advance") statusStamp = '<span class="hanko-stamp is-matcha">先済</span>';
    else if (status === "in_progress") statusStamp = '<span class="hanko-stamp is-yamabuki">途</span>';
    else if (status === "missed") statusStamp = '<span class="hanko-stamp is-muted">未</span>';
    else if (status === "upcoming") statusStamp = '<span class="hanko-stamp is-matcha">先</span>';

    var todayIso = global.JP_PROGRESS.todayLocalIso();

    var doneStepsCount = STEPS.filter(function (st) {
      return Boolean(prog.stepsDone && prog.stepsDone[st.key]);
    }).length;

    var html = [];

    if (dueMistakes.length > 0) {
      html.push('<div class="warmup-banner">');
      html.push('<div class="warmup-info">');
      html.push('<strong>溫故熱身：今日有 ' + dueMistakes.length + ' 題錯題到期複習</strong>');
      html.push('<p>包含過去 1 天至 4 週內曾答錯的題目，建議先花 2 分鐘複習。</p>');
      html.push('</div>');
      html.push('<button type="button" class="btn btn-vermilion btn-sm js-start-warmup">開始複習</button>');
      html.push('</div>');
    }

    // Editorial Masthead + Difficulty Switcher
    html.push('<section class="lesson-masthead">');
    html.push('<div class="masthead-top">');
    html.push('<div style="flex:1;min-width:0;">');
    html.push('<div class="masthead-kicker">');
    html.push('<span class="hanko-stamp is-indigo">' + esc(summary.categorySeal || "日") + '</span>');
    html.push('<span>' + esc(lesson.date) + '（' + wd + '）・' + esc(lesson.categoryName) + '</span>');
    if (idx.lessons.length > 1) {
      html.push('<select id="lesson-date-select" class="tool-btn" aria-label="切換課程日期" style="min-height:32px;padding:2px 8px;">');
      idx.lessons.forEach(function (l) {
        var tagPrefix = l.date > todayIso ? "［超前］" : "";
        html.push('<option value="' + esc(l.date) + '"' + (l.date === lesson.date ? " selected" : "") + '>' + esc(l.date) + ' ' + tagPrefix + esc(l.titleZh) + '</option>');
      });
      html.push('</select>');
    }
    html.push('</div>');
    html.push('<h1 class="lesson-title-zh">' + esc(lesson.titleZh) + '</h1>');
    html.push('<div class="lesson-subtitle-row">');
    html.push('<p class="lesson-subtitle-ja">' + esc(lesson.subtitleJa) + '</p>');
    html.push('<button type="button" class="inline-icon-btn js-speak-subtitle" title="朗讀當日日文主題" aria-label="朗讀當日日文主題">' + speakSvg() + '</button>');
    html.push('</div>');
    html.push('</div>');
    html.push('<div>' + statusStamp + '</div>');
    html.push('</div>');

    // Difficulty bar (初級 N5 / 中級 N5–N4 / 高級 N5–N3)
    html.push('<div class="difficulty-bar">');
    html.push('<span class="difficulty-label">學習難度</span>');
    html.push('<div class="seg-control" role="group" aria-label="學習難易度切換">');
    DIFFICULTIES.forEach(function (d) {
      html.push(
        '<button type="button" class="seg-btn js-diff-btn' + (curDiff === d.key ? " is-active" : "") + '" data-diff="' + d.key + '">' +
        d.label + '<span class="diff-sub"> ' + d.sub + '</span></button>'
      );
    });
    html.push('</div>');
    html.push('<span class="tag-pill" style="margin-left:auto;">' + (lesson._hasTiers ? '三段實質分級內容' : '舊版單級內容') + '</span>');
    html.push('</div>');

    html.push('<div class="cando-box"><span class="cando-label">今日目標</span>' + esc(lesson.canDoZh) + '</div>');

    if (lesson.featuredWork && (lesson.featuredWork.titleZh || lesson.featuredWork.watchNoteZh)) {
      var fw = lesson.featuredWork;
      var fwKindLabel = fw.kind === "drama" ? "推薦日劇" : fw.kind === "anime" ? "推薦動漫" : fw.kind === "travel" ? "旅遊情境" : fw.kind === "work" ? "職場情境" : "情境預習";
      html.push('<div class="featured-work-box">');
      html.push('<div class="featured-work-head">');
      html.push('<span class="featured-work-badge">' + esc(fwKindLabel) + '</span>');
      if (fw.titleZh) {
        html.push('<strong class="featured-work-title">' + esc(fw.titleZh) + '</strong>');
      }
      if (fw.titleJa) {
        html.push('<span class="featured-work-ja">' + esc(fw.titleJa) + '</span>');
      }
      html.push('</div>');
      if (fw.speechStyle) {
        html.push('<div class="featured-work-meta">語氣風格：' + esc(fw.speechStyle) + '</div>');
      }
      if (fw.watchNoteZh) {
        html.push('<div class="featured-work-note">' + esc(fw.watchNoteZh) + '</div>');
      }
      html.push('</div>');
    }

    var srcCount = (lesson.sources || []).length;
    var bgSummaryText = srcCount > 0 ? ("展開話題背景與新聞出處（" + srcCount + " 筆）") : "展開話題背景與情境導讀";
    html.push('<details class="background-toggle"><summary>' + bgSummaryText + '</summary>');
    html.push('<div class="background-body"><p style="margin:0 0 8px;">' + esc(lesson.backgroundZh) + '</p>');
    if (lesson.sources && lesson.sources.length) {
      html.push('<ul class="source-list">');
      lesson.sources.forEach(function (s) {
        var safeHref = safeHttpUrl(s.url);
        if (safeHref) {
          html.push('<li><a href="' + esc(safeHref) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + '</a>' + (s.source ? '（' + esc(s.source) + '）' : '') + '</li>');
        } else {
          html.push('<li><span>' + esc(s.title) + '</span>' + (s.source ? '（' + esc(s.source) + '）' : '') + '</li>');
        }
      });
      html.push('</ul>');
    }
    html.push('</div></details>');
    html.push('</section>');

    // 4x2 No-Scroll 7-Step Grid Navigation
    html.push('<div class="step-grid" role="tablist" aria-label="七大關卡選單">');
    STEPS.forEach(function (st) {
      var active = appState.currentStep === st.key;
      var done = Boolean(prog.stepsDone && prog.stepsDone[st.key]);
      html.push(
        '<button type="button" role="tab" aria-selected="' + (active ? "true" : "false") + '" ' +
        'class="step-tile' + (active ? " is-active" : "") + (done ? " is-done" : "") + '" data-step="' + st.key + '">' +
        '<span class="step-tile-num">' + st.num + '</span>' +
        '<span class="step-tile-label">' + st.label + '</span>' +
        (done ? '<span class="step-tile-done">済</span>' : '') +
        '</button>'
      );
    });
    html.push(
      '<div class="step-tile is-summary" aria-label="今日完課進度">' +
      '<span class="step-tile-num">進度</span>' +
      '<span class="step-tile-label">' + doneStepsCount + ' / ' + STEPS.length + '</span>' +
      '</div>'
    );
    html.push('</div>');

    html.push('<div id="lesson-step-body"></div>');
    main.innerHTML = html.join("");

    // Bind top controls
    var warmupBtn = main.querySelector(".js-start-warmup");
    if (warmupBtn) warmupBtn.addEventListener("click", function () { startMistakeRecallSession(dueMistakes.slice(0, 5)); });

    var subSpeakBtn = main.querySelector(".js-speak-subtitle");
    if (subSpeakBtn) {
      subSpeakBtn.addEventListener("click", function () {
        if (global.JP_AUDIO) {
          global.JP_AUDIO.play({
            id: "subtitle_" + lesson.date + "_" + curDiff,
            audioPath: lesson.subtitleAudioPath || "",
            text: lesson.subtitleJa
          });
        }
      });
    }

    var sel = main.querySelector("#lesson-date-select");
    if (sel) {
      sel.addEventListener("change", function () {
        if (global.JP_AUDIO) global.JP_AUDIO.stop();
        appState.currentDate = sel.value;
        appState.stepIdx = { vocab: 0, grammar: 0, examples: 0, writing: 0, quiz: 0 };
        appState.currentStep = global.JP_PROGRESS.getLessonProgress(sel.value).lastStep || "vocab";
        renderCurrentView();
      });
    }

    main.querySelectorAll(".js-diff-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var nextDiff = btn.getAttribute("data-diff");
        appState.stepIdx = { vocab: 0, grammar: 0, examples: 0, writing: 0, quiz: 0 };
        applyDifficulty(nextDiff, Boolean(rawLesson.tiers && rawLesson.tiers[nextDiff]));
        renderLessonWorkspace(main, rawLesson);
      });
    });

    main.querySelectorAll(".step-tile[data-step]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (global.JP_AUDIO) global.JP_AUDIO.stop();
        appState.currentStep = btn.getAttribute("data-step");
        global.JP_PROGRESS.setLastStep(lesson.date, appState.currentStep);
        renderLessonWorkspace(main, rawLesson);
      });
    });

    var stepBody = main.querySelector("#lesson-step-body");
    renderStepContent(stepBody, lesson, function () {
      renderLessonWorkspace(main, rawLesson);
    });
  }

  function renderStepFooter(container, lesson, stepKey, onRefresh) {
    var idx = STEPS.findIndex(function (s) { return s.key === stepKey; });
    var prevStep = idx > 0 ? STEPS[idx - 1] : null;
    var nextStep = idx < STEPS.length - 1 ? STEPS[idx + 1] : null;

    var nav = document.createElement("div");
    nav.className = "step-footer-nav";
    nav.innerHTML =
      (prevStep ? '<button type="button" class="btn js-step-prev">← 上一關</button>' : '<span></span>') +
      (nextStep
        ? '<button type="button" class="btn btn-primary js-step-next">下一關 →</button>'
        : '<button type="button" class="btn btn-vermilion js-step-finish">完成本課</button>');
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
        var rec = global.JP_PROGRESS.markStepDone(lesson.date, "quiz");
        syncHeaderUI();
        if (rec && rec.isAdvance) toast("超前完成本課！已蓋上「先済」印章。");
        else if (rec && rec.isMakeup) toast("補課完成！已蓋上「補済」印章。");
        else toast("恭喜完成本課！已蓋上完成印章。");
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
      renderQuizStep(container, lesson);
      renderStepFooter(container, lesson, "quiz", onRefresh);
    }
  }

  // ---- Step 1: Vocab (6-9 words, NO note input, Play All WITH examples, Paged) ----
  function renderVocabStep(container, lesson, exById) {
    var html = [];
    html.push('<div class="shadow-toolbar">');
    html.push('<div><strong>今日生字（共 ' + lesson.vocab.length + ' 個）</strong><div class="toolbar-sub">連讀會依序朗讀生字與對應例句。</div></div>');
    html.push('<div class="shadow-group"><button type="button" class="btn btn-sm btn-primary js-play-all-vocab">全部生字連讀（含例句）</button><button type="button" class="btn btn-sm js-vocab-stop">停止</button></div>');
    html.push('</div>');

    html.push('<div class="card-stack" id="vocab-card-stack">');
    lesson.vocab.forEach(function (v, i) {
      var saved = global.JP_PROGRESS.isBookmarked("vocab", v.id);
      html.push('<article class="study-card" data-vocab-idx="' + i + '" data-audio-card="vocab_' + esc(v.id) + '">');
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
          html.push('<div class="linked-ex-row" data-audio-sub="v_' + esc(v.id) + '_ex_' + esc(ex.id) + '">');
          html.push('<div class="sent-body"><p class="ex-ja jp-text">' + renderRuby(ex.ruby) + '</p><p class="ex-zh">' + esc(ex.zh) + '</p></div>');
          html.push('<div class="sent-icon-bar"><button type="button" class="inline-icon-btn js-speak-ex" data-eid="' + esc(ex.id) + '" title="朗讀例句" aria-label="朗讀例句">' + speakSvg() + '</button></div>');
          html.push('</div>');
        });
        html.push('</div>');
      }
      html.push('</article>');
    });
    html.push('</div>');

    container.innerHTML = html.join("");
    var cards = Array.prototype.slice.call(container.querySelectorAll("#vocab-card-stack > .study-card"));
    var pager = attachStatefulPager(container, "vocab", cards, "個生字");

    function clearSpeakHighlights() {
      container.querySelectorAll(".is-speaking").forEach(function (el) { el.classList.remove("is-speaking"); });
    }

    container.querySelector(".js-play-all-vocab").addEventListener("click", function () {
      var seq = [];
      lesson.vocab.forEach(function (v, idx) {
        seq.push({
          id: "vocab_" + v.id,
          vocabIdx: idx,
          subKey: null,
          audioPath: v.audioPath,
          text: v.reading || v.word
        });
        (v.exampleIds || []).map(function (eid) { return exById[eid]; }).filter(Boolean).forEach(function (ex) {
          seq.push({
            id: "v_" + v.id + "_ex_" + ex.id,
            vocabIdx: idx,
            subKey: "v_" + v.id + "_ex_" + ex.id,
            audioPath: ex.audioPath,
            text: ex.ja
          });
        });
      });
      global.JP_AUDIO.playSequence(seq, {
        shadowing: false,
        gapMs: 650,
        onItemStart: function (item) {
          if (pager) pager.goTo(item.vocabIdx);
          clearSpeakHighlights();
          if (item.subKey) {
            var sub = container.querySelector('[data-audio-sub="' + item.subKey + '"]');
            if (sub) sub.classList.add("is-speaking");
          } else {
            var card = container.querySelector('[data-audio-card="' + item.id + '"]');
            if (card) card.classList.add("is-speaking");
          }
        },
        onComplete: clearSpeakHighlights
      });
    });

    container.querySelector(".js-vocab-stop").addEventListener("click", function () {
      global.JP_AUDIO.stop();
      clearSpeakHighlights();
    });

    container.querySelectorAll(".js-speak-vocab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var v = lesson.vocab.find(function (x) { return x.id === btn.getAttribute("data-vid"); });
        if (v) global.JP_AUDIO.play({ id: "vocab_" + v.id, audioPath: v.audioPath, text: v.reading || v.word });
      });
    });

    container.querySelectorAll(".js-speak-ex").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var ex = exById[btn.getAttribute("data-eid")];
        if (ex) global.JP_AUDIO.play({ id: "example_" + ex.id, audioPath: ex.audioPath, text: ex.ja });
      });
    });

    bindBookmarkControls(container);
  }

  // ---- Step 2: Grammar (2-3 items, Pattern-only speaker, Play All WITH examples, NO note input) ----
  function renderGrammarStep(container, lesson, exById) {
    var html = [];
    html.push('<div class="shadow-toolbar">');
    html.push('<div><strong>今日重要文法（共 ' + lesson.grammar.length + ' 條）</strong><div class="toolbar-sub">文法標題喇叭只讀句型本身；連讀則依序朗讀文法與例句。</div></div>');
    html.push('<div class="shadow-group"><button type="button" class="btn btn-sm btn-primary js-play-all-grammar">全部文法連讀（含例句）</button><button type="button" class="btn btn-sm js-grammar-stop">停止</button></div>');
    html.push('</div>');

    html.push('<div class="card-stack" id="grammar-card-stack">');
    lesson.grammar.forEach(function (g, i) {
      var saved = global.JP_PROGRESS.isBookmarked("grammar", g.id);
      html.push('<article class="study-card is-core" data-grammar-idx="' + i + '" data-audio-card="grammar_pat_' + esc(g.id) + '">');
      html.push('<div class="card-head">');
      html.push('<div><h4 class="grammar-pattern">' + (i + 1) + '. ' + esc(g.pattern) + '</h4><div class="grammar-conn">接續：' + esc(g.connection) + '</div></div>');
      html.push('<div class="card-actions">');
      html.push('<button type="button" class="speak-btn js-speak-gpattern" data-gid="' + esc(g.id) + '" title="朗讀文法句型本身">' + speakSvg() + '</button>');
      html.push('<button type="button" class="bookmark-btn js-bm' + (saved ? " is-saved" : "") + '" data-kind="grammar" data-id="' + esc(g.id) + '">' + BOOKMARK_SVG + '<span>' + (saved ? "已收藏" : "收藏") + '</span></button>');
      html.push('</div></div>');

      html.push('<div class="card-meta-row"><span class="tag-pill level-' + esc(g.level) + '">' + esc(g.level) + '</span><span class="tag-pill tier-core">重點文法</span></div>');
      html.push('<div class="card-meaning">' + esc(g.meaning) + '</div>');
      html.push('<div class="card-nuance">' + esc(g.nuance) + '</div>');

      html.push('<div class="linked-ex-box">');
      html.push('<div class="linked-ex-row" data-audio-sub="g_' + esc(g.id) + '_demo"><div class="sent-row-head"><div class="ex-label">核心示範句</div><button type="button" class="inline-icon-btn js-speak-gdemo" data-gid="' + esc(g.id) + '" title="朗讀示範句" aria-label="朗讀示範句">' + speakSvg() + '</button></div><div class="sent-body"><p class="ex-ja jp-text">' + renderRuby(g.demoRuby) + '</p><p class="ex-zh">' + esc(g.demoZh) + '</p></div></div>');

      (g.exampleIds || []).map(function (eid) { return exById[eid]; }).filter(Boolean).forEach(function (ex) {
        html.push('<div class="linked-ex-row" data-audio-sub="g_' + esc(g.id) + '_ex_' + esc(ex.id) + '"><div class="sent-row-head"><div class="ex-label">關聯例句 ' + esc(ex.id) + '</div><button type="button" class="inline-icon-btn js-speak-ex" data-eid="' + esc(ex.id) + '" title="朗讀例句" aria-label="朗讀例句">' + speakSvg() + '</button></div><div class="sent-body"><p class="ex-ja jp-text">' + renderRuby(ex.ruby) + '</p><p class="ex-zh">' + esc(ex.zh) + '</p></div></div>');
      });
      html.push('</div>');

      if (g.contrast) {
        var mainExs = Array.isArray(g.contrast.mainExamples) ? g.contrast.mainExamples : [];
        var targetExs = Array.isArray(g.contrast.targetExamples) ? g.contrast.targetExamples : [];
        var hasDualContrast = mainExs.length > 0 || targetExs.length > 0;
        html.push('<div class="contrast-box">');
        html.push('<div class="contrast-title">易混淆對比：' + esc(g.pattern) + ' vs ' + esc(g.contrast.target) + '</div>');
        html.push('<div class="contrast-diff">' + esc(g.contrast.difference) + '</div>');
        if (hasDualContrast) {
          if (mainExs.length) {
            html.push('<div class="contrast-group">');
            html.push('<div class="contrast-group-title is-main">本課文法「' + esc(g.pattern) + '」例句</div>');
            mainExs.forEach(function (cex) {
              html.push('<div class="contrast-ex-row"><div class="sent-body"><p class="ex-ja jp-text">' + renderRuby(cex.ruby || cex.ja) + '</p><p class="ex-zh">' + esc(cex.zh) + '</p></div><div class="sent-icon-bar"><button type="button" class="inline-icon-btn js-speak-contrast" data-audio="' + esc(cex.audioPath || "") + '" data-text="' + esc(cex.ja) + '" title="朗讀本課文法例句" aria-label="朗讀本課文法例句">' + speakSvg() + '</button></div></div>');
            });
            html.push('</div>');
          }
          if (targetExs.length) {
            html.push('<div class="contrast-group">');
            html.push('<div class="contrast-group-title is-target">對比文法「' + esc(g.contrast.target) + '」例句</div>');
            targetExs.forEach(function (cex) {
              html.push('<div class="contrast-ex-row"><div class="sent-body"><p class="ex-ja jp-text">' + renderRuby(cex.ruby || cex.ja) + '</p><p class="ex-zh">' + esc(cex.zh) + '</p></div><div class="sent-icon-bar"><button type="button" class="inline-icon-btn js-speak-contrast" data-audio="' + esc(cex.audioPath || "") + '" data-text="' + esc(cex.ja) + '" title="朗讀對比文法例句" aria-label="朗讀對比文法例句">' + speakSvg() + '</button></div></div>');
            });
            html.push('</div>');
          }
        } else {
          html.push('<div class="contrast-pair">');
          if (g.contrast.wrongExample) {
            html.push('<div class="contrast-line"><span>誤：' + esc(g.contrast.wrongExample) + '</span></div>');
          }
          if (g.contrast.rightExample) {
            html.push('<div class="contrast-line"><span>正：' + esc(g.contrast.rightExample) + '</span><div class="sent-icon-bar"><button type="button" class="inline-icon-btn js-speak-raw" data-text="' + esc(g.contrast.rightExample) + '" title="聽正確句發音" aria-label="聽正確句發音">' + speakSvg() + '</button></div></div>');
          }
          html.push('</div>');
        }
        html.push('</div>');
      }
      html.push('</article>');
    });
    html.push('</div>');

    container.innerHTML = html.join("");
    var cards = Array.prototype.slice.call(container.querySelectorAll("#grammar-card-stack > .study-card"));
    var pager = attachStatefulPager(container, "grammar", cards, "條文法");

    function clearSpeakHighlights() {
      container.querySelectorAll(".is-speaking").forEach(function (el) { el.classList.remove("is-speaking"); });
    }

    container.querySelector(".js-play-all-grammar").addEventListener("click", function () {
      var seq = [];
      lesson.grammar.forEach(function (g, idx) {
        seq.push({
          id: "grammar_pat_" + g.id,
          grammarIdx: idx,
          subKey: null,
          audioPath: g.patternAudioPath || "",
          text: cleanGrammarPattern(g.pattern, g.connection)
        });
        seq.push({
          id: "g_" + g.id + "_demo",
          grammarIdx: idx,
          subKey: "g_" + g.id + "_demo",
          audioPath: g.demoAudioPath,
          text: g.demoJa
        });
        (g.exampleIds || []).map(function (eid) { return exById[eid]; }).filter(Boolean).forEach(function (ex) {
          seq.push({
            id: "g_" + g.id + "_ex_" + ex.id,
            grammarIdx: idx,
            subKey: "g_" + g.id + "_ex_" + ex.id,
            audioPath: ex.audioPath,
            text: ex.ja
          });
        });
      });

      global.JP_AUDIO.playSequence(seq, {
        shadowing: false,
        gapMs: 700,
        onItemStart: function (item) {
          if (pager) pager.goTo(item.grammarIdx);
          clearSpeakHighlights();
          if (item.subKey) {
            var sub = container.querySelector('[data-audio-sub="' + item.subKey + '"]');
            if (sub) sub.classList.add("is-speaking");
          } else {
            var card = container.querySelector('[data-audio-card="' + item.id + '"]');
            if (card) card.classList.add("is-speaking");
          }
        },
        onComplete: clearSpeakHighlights
      });
    });

    container.querySelector(".js-grammar-stop").addEventListener("click", function () {
      global.JP_AUDIO.stop();
      clearSpeakHighlights();
    });

    container.querySelectorAll(".js-speak-gpattern").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var g = lesson.grammar.find(function (x) { return x.id === btn.getAttribute("data-gid"); });
        if (g) {
          global.JP_AUDIO.play({
            id: "grammar_" + g.id + "_pattern",
            audioPath: g.patternAudioPath || "",
            text: cleanGrammarPattern(g.pattern, g.connection)
          });
        }
      });
    });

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

    container.querySelectorAll(".js-speak-contrast").forEach(function (btn) {
      btn.addEventListener("click", function () {
        global.JP_AUDIO.play({
          audioPath: btn.getAttribute("data-audio") || "",
          text: btn.getAttribute("data-text") || ""
        });
      });
    });

    bindBookmarkControls(container);
  }

  // ---- Step 3: 6-9 Shared Examples + Shadowing + Mic Compare (Paged) ----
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
    html.push('<button type="button" class="tool-btn js-toggle-shadow' + (shadowPause ? " is-on" : "") + '">跟讀留白：<strong>' + (shadowPause ? "開" : "關") + '</strong></button>');
    html.push('<button type="button" class="tool-btn js-toggle-zh' + (hideZh ? " is-on" : "") + '">' + (hideZh ? "顯示中譯" : "隱藏中譯") + '</button>');
    html.push('</div>');
    html.push('<div id="ex-pause-meter" class="pause-meter is-hidden" style="width:100%;"><div id="ex-pause-text">請跟讀…</div><div class="pause-bar-track"><div id="ex-pause-fill" class="pause-bar-fill"></div></div></div>');
    html.push('</div>');

    html.push('<div class="card-stack" id="examples-card-stack">');
    lesson.examples.forEach(function (ex) {
      var slotId = "ex_" + ex.id;
      html.push('<div class="sentence-row" data-audio-row="example_' + esc(ex.id) + '">');
      html.push('<div class="sentence-head">');
      html.push('<div class="shadow-group"><span class="sentence-id">' + esc(ex.id) + '</span><span class="tag-pill level-' + esc(ex.level) + '">' + esc(ex.level) + '</span><span class="tag-pill">' + (ex.voice === "male" ? "男聲" : "女聲") + '</span></div>');
      html.push('<div class="shadow-group">');
      html.push('<button type="button" class="btn btn-sm js-ex-loop" data-eid="' + esc(ex.id) + '">單句循環</button>');
      html.push('<button type="button" class="speak-btn js-ex-speak" data-eid="' + esc(ex.id) + '">' + speakSvg() + '<span>朗讀</span></button>');
      html.push('</div></div>');
      html.push('<p class="ex-ja jp-text">' + renderRuby(ex.ruby) + '</p>');
      if (!hideZh) html.push('<p class="ex-zh">' + esc(ex.zh) + '</p>');
      html.push(buildRecorderStripHtml(slotId));
      html.push('</div>');
    });
    html.push('</div>');

    container.innerHTML = html.join("");
    var rows = Array.prototype.slice.call(container.querySelectorAll("#examples-card-stack > .sentence-row"));
    var pager = attachStatefulPager(container, "examples", rows, "句例句");

    var meter = container.querySelector("#ex-pause-meter");
    var meterTxt = container.querySelector("#ex-pause-text");
    var meterFill = container.querySelector("#ex-pause-fill");

    function startSeq(items, loopSingle) {
      global.JP_AUDIO.playSequence(items, {
        shadowing: shadowPause,
        loopSingle: loopSingle,
        onItemStart: function (item) {
          if (meter) meter.classList.add("is-hidden");
          if (typeof item.exIdx === "number" && pager) pager.goTo(item.exIdx);
          container.querySelectorAll(".sentence-row").forEach(function (r) {
            r.classList.toggle("is-speaking", r.getAttribute("data-audio-row") === item.id);
          });
        },
        onPauseTick: function (_item, pct, remMs) {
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
      var items = lesson.examples.map(function (ex, idx) {
        return { id: "example_" + ex.id, exIdx: idx, audioPath: ex.audioPath, text: ex.ja };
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

    bindRecorderButtons(container, audioMap);
  }

  // ---- Step 4: Whole-Passage Reading + Compact Speak/Mic Icons + Bilingual Qs ----
  function renderReadingSentenceHtml(sent, vocabById) {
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
    var body =
      '<div class="card-head"><div><div class="word-main jp-text">' + renderRuby(v.ruby) + '</div><div class="word-reading">' + esc(v.reading) + '</div></div>' +
      '<div class="card-actions">' +
      '<button type="button" class="speak-btn js-pop-speak">' + speakSvg() + '<span>發音</span></button>' +
      '<button type="button" class="bookmark-btn js-pop-bm' + (saved ? " is-saved" : "") + '">' + BOOKMARK_SVG + '<span>' + (saved ? "已收藏" : "收藏") + '</span></button>' +
      '</div></div>' +
      '<div class="card-meta-row"><span class="tag-pill level-' + esc(v.level) + '">' + esc(v.level) + '</span><span class="tag-pill">' + esc(v.pos) + '</span></div>' +
      '<p class="card-meaning">' + esc(v.meaning) + '</p>' +
      '<p class="card-nuance">' + esc(v.nuance) + '</p>';

    openModal("生字快查", body, function (box) {
      box.querySelector(".js-pop-speak").addEventListener("click", function () {
        global.JP_AUDIO.play({ id: "vocab_" + v.id, audioPath: v.audioPath, text: v.reading || v.word });
      });
      var bmBtn = box.querySelector(".js-pop-bm");
      bmBtn.addEventListener("click", function () {
        var now = global.JP_PROGRESS.toggleBookmark("vocab", v.id);
        bmBtn.classList.toggle("is-saved", now);
        bmBtn.querySelector("span").textContent = now ? "已收藏" : "收藏";
        toast(now ? "已加入收藏夾" : "已取消收藏");
      });
    });
  }

  function renderReadingStep(container, lesson, vocabById) {
    var r = lesson.reading;
    var prefs = global.JP_PROGRESS.getPrefs();
    var showZh = prefs.difficulty === "beginner";
    var audioMap = {};
    r.sentences.forEach(function (s) {
      audioMap["read_" + s.id] = { id: "reading_" + s.id, audioPath: s.audioPath, text: s.ja };
    });

    function paintPassage() {
      var passageBox = container.querySelector("#reading-passage-box");
      var html = [];
      html.push('<article class="reading-article">');
      html.push('<div class="shadow-toolbar" style="margin-bottom:14px;">');
      html.push('<div class="shadow-group"><button type="button" class="btn btn-primary btn-sm js-read-all">全文連播</button><button type="button" class="btn btn-sm js-read-stop">停止</button></div>');
      html.push('<button type="button" class="tool-btn js-read-zh' + (showZh ? " is-on" : "") + '">' + (showZh ? "隱藏中譯" : "顯示中譯") + '</button>');
      html.push('</div>');

      html.push('<h2 class="reading-title-ja jp-text">' + renderRuby(r.titleRuby) + '</h2>');
      if (showZh) html.push('<p class="section-sub">' + esc(r.titleZh) + '</p>');
      html.push('<p class="article-tip">提示：點紅色字詞可快查生字；每句下方的喇叭與麥克風圖示可單句發音或錄音練習。</p>');

      // Full-width sentence blocks with dedicated icon bar underneath
      html.push('<div class="reading-flow">');
      r.sentences.forEach(function (sent) {
        html.push('<div class="reading-inline-sent" data-read-row="reading_' + esc(sent.id) + '">');
        html.push('<div class="reading-sent-ja jp-text">' + renderReadingSentenceHtml(sent, vocabById) + '</div>');
        html.push('<div class="reading-sent-actions"><div class="inline-sent-icons">');
        html.push('<button type="button" class="inline-icon-btn js-read-sent" data-sid="' + esc(sent.id) + '" title="朗讀此句" aria-label="朗讀此句">' + speakSvg() + '</button>');
        html.push(buildInlineMicIconsHtml("read_" + sent.id));
        html.push('</div></div>');
        html.push('</div>');
      });
      html.push('</div>');

      if (showZh) {
        html.push('<div class="reading-zh-block">');
        html.push('<div class="ex-label" style="margin-bottom:4px;">全文中文參考</div>');
        html.push('<p class="reading-zh-para">' + r.sentences.map(function (s) { return esc(s.zh); }).join("") + '</p>');
        html.push('</div>');
      }
      html.push('</article>');
      passageBox.innerHTML = html.join("");

      passageBox.querySelector(".js-read-all").addEventListener("click", function () {
        var items = r.sentences.map(function (s) {
          return { id: "reading_" + s.id, audioPath: s.audioPath, text: s.ja };
        });
        global.JP_AUDIO.playSequence(items, {
          shadowing: false,
          gapMs: 450,
          onItemStart: function (item) {
            passageBox.querySelectorAll(".reading-inline-sent").forEach(function (el) {
              el.classList.toggle("is-speaking", el.getAttribute("data-read-row") === item.id);
            });
          },
          onComplete: function () {
            passageBox.querySelectorAll(".reading-inline-sent").forEach(function (el) { el.classList.remove("is-speaking"); });
          }
        });
      });

      passageBox.querySelector(".js-read-stop").addEventListener("click", function () {
        global.JP_AUDIO.stop();
        passageBox.querySelectorAll(".reading-inline-sent").forEach(function (el) { el.classList.remove("is-speaking"); });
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

      bindRecorderButtons(passageBox, audioMap);
    }

    container.innerHTML =
      '<div id="reading-passage-box"></div>' +
      '<h3 class="section-heading" style="font-size:19px;margin:18px 0 10px;">短文理解測驗（' + r.questions.length + ' 題・可切換中日文）</h3>' +
      '<div id="reading-qs-box"></div>';
    paintPassage();

    var defaultLang = prefs.compLang || (prefs.difficulty === "beginner" ? "zh" : "ja");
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
        bilingual: rq.optionsJa ? {
          promptJa: rq.promptJa,
          promptRuby: rq.promptRuby,
          optionsJa: rq.optionsJa,
          optionsRuby: rq.optionsRuby,
          answerJa: rq.answerJa,
          defaultLang: defaultLang
        } : null,
        explanation: rq.explanation,
        onResult: function (ok) {
          global.JP_PROGRESS.recordAttempt({
            lessonDate: lesson.date,
            difficulty: lesson.difficulty,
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

  // ---- Step 5: Whole-Dialogue Sheet + Compact Speak/Mic Icons + Bilingual Tasks ----
  function renderListeningStep(container, lesson) {
    var prefs = global.JP_PROGRESS.getPrefs();
    var subMode = prefs.dialogueSubtitleMode || "full";
    var audioMap = {};
    lesson.dialogue.forEach(function (line) {
      audioMap["dlg_" + line.id] = { id: "dlg_" + line.id, audioPath: line.audioPath, text: line.ja };
    });

    function paintDialogue() {
      var dlgBox = container.querySelector("#dialogue-box");
      var html = [];
      html.push('<article class="dialogue-sheet">');
      html.push('<div class="shadow-toolbar" style="margin-bottom:14px;">');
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

      html.push('<div class="dialogue-unified">');
      lesson.dialogue.forEach(function (line) {
        html.push('<div class="dialogue-script-line speaker-' + esc(line.speaker) + '" data-dlg-row="dlg_' + esc(line.id) + '">');
        html.push('<div class="dialogue-line-head">');
        html.push('<span class="speaker-tag">' + esc(line.speakerName) + '</span>');
        html.push('<div class="inline-sent-icons">');
        html.push('<button type="button" class="inline-icon-btn js-dlg-one" data-lid="' + esc(line.id) + '" title="朗讀此句" aria-label="朗讀此句">' + speakSvg() + '</button>');
        html.push(buildInlineMicIconsHtml("dlg_" + line.id));
        html.push('</div>');
        html.push('</div>');
        html.push('<div class="dialogue-script-content">');
        if (subMode === "blind") {
          html.push('<span class="blind-hint">［盲聽中 — 點上方喇叭收聽］</span>');
        } else if (subMode === "ja") {
          html.push('<span class="ex-ja">' + esc(line.ja) + '</span>');
        } else if (subMode === "ruby") {
          html.push('<span class="ex-ja jp-text">' + renderRuby(line.ruby) + '</span>');
        } else {
          html.push('<span class="ex-ja jp-text">' + renderRuby(line.ruby) + '</span>');
          html.push('<div class="ex-zh">' + esc(line.zh) + '</div>');
        }
        html.push('</div>');
        html.push('</div>');
      });
      html.push('</div>');
      html.push('</article>');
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
            dlgBox.querySelectorAll(".dialogue-script-line").forEach(function (el) {
              el.classList.toggle("is-speaking", el.getAttribute("data-dlg-row") === item.id);
            });
          },
          onComplete: function () {
            dlgBox.querySelectorAll(".dialogue-script-line").forEach(function (el) { el.classList.remove("is-speaking"); });
          }
        });
      });

      dlgBox.querySelector(".js-dlg-stop").addEventListener("click", function () {
        global.JP_AUDIO.stop();
        dlgBox.querySelectorAll(".dialogue-script-line").forEach(function (el) { el.classList.remove("is-speaking"); });
      });

      dlgBox.querySelectorAll(".js-dlg-one").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var l = lesson.dialogue.find(function (x) { return x.id === btn.getAttribute("data-lid"); });
          if (l) global.JP_AUDIO.play({ id: "dlg_" + l.id, audioPath: l.audioPath, text: l.ja });
        });
      });

      bindRecorderButtons(dlgBox, audioMap);
    }

    container.innerHTML =
      '<div id="dialogue-box"></div>' +
      '<h3 class="section-heading" style="font-size:19px;margin:18px 0 10px;">互動聽力練習（' + lesson.listeningTasks.length + ' 題）</h3>' +
      '<div id="listening-tasks-box"></div>';
    paintDialogue();

    var ltBox = container.querySelector("#listening-tasks-box");
    lesson.listeningTasks.forEach(function (lt, idx) {
      var wrap = document.createElement("div");
      ltBox.appendChild(wrap);
      mountListeningTask(wrap, lesson, lt, idx + 1, function (ok) {
        global.JP_PROGRESS.recordAttempt({
          lessonDate: lesson.date,
          difficulty: lesson.difficulty,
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
    var prefs = global.JP_PROGRESS.getPrefs();
    var defaultLang = prefs.compLang || (prefs.difficulty === "beginner" ? "zh" : "ja");
    if (lt.type === "dialogue_comprehension") {
      global.JP_QUIZ.mountChoiceCard(container, {
        badge: "對話理解 " + num,
        level: lt.level,
        promptHtml: esc(lt.promptZh),
        options: lt.options,
        answer: lt.answer,
        bilingual: lt.optionsJa ? {
          promptJa: lt.promptJa,
          promptRuby: lt.promptRuby,
          optionsJa: lt.optionsJa,
          optionsRuby: lt.optionsRuby,
          answerJa: lt.answerJa,
          defaultLang: defaultLang
        } : null,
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

  // ---- Step 6: Multi-Blank Guided Writing (Paged) ----
  function renderWritingStep(container, lesson, vocabById, grammarById) {
    var prefs = global.JP_PROGRESS.getPrefs();
    var diff = prefs.difficulty || "intermediate";

    container.innerHTML =
      '<div class="paper-sheet is-tinted" style="padding:12px 14px;margin-bottom:14px;">' +
      '<strong>引導式寫作練習（' + lesson.writingTasks.length + ' 題）</strong>' +
      '<div class="toolbar-sub">每題支援 2–3 處句內填空，也可切換「自由造句輸入」挑戰完整句。</div>' +
      '</div><div id="writing-tasks-box"></div>';

    var wBox = container.querySelector("#writing-tasks-box");
    var wraps = [];
    lesson.writingTasks.forEach(function (wt) {
      var wrap = document.createElement("div");
      wBox.appendChild(wrap);
      wraps.push(wrap);
      global.JP_QUIZ.mountWritingCard(wrap, {
        task: wt,
        grammarItem: grammarById[wt.targetGrammarId],
        vocabItems: (wt.requiredVocabIds || []).map(function (id) { return vocabById[id]; }).filter(Boolean),
        defaultMode: diff === "advanced" ? "free" : "fill",
        defaultShowScaffold: diff === "beginner",
        onResult: function (ok) {
          global.JP_PROGRESS.recordAttempt({
            lessonDate: lesson.date,
            difficulty: lesson.difficulty,
            section: "writing",
            itemId: wt.id,
            isCorrect: ok,
            promptPreview: wt.scenarioZh,
            linkedIds: wt.linkedIds
          });
          syncHeaderUI();
        }
      });
    });

    attachStatefulPager(container, "writing", wraps, "題寫作");
  }

  // ---- Step 7: Comprehensive Practice (Duolingo Match + Exercises, Paged) ----
  function renderQuizStep(container, lesson) {
    var answeredCount = 0;
    var correctCount = 0;
    var total = lesson.exercises.length;
    var prefs = global.JP_PROGRESS.getPrefs();
    var matchCtx = buildMatchReviewContext(lesson, prefs.difficulty || lesson.difficulty || "intermediate");

    container.innerHTML =
      '<div class="shadow-toolbar"><div><strong>綜合練習（共 ' + total + ' 題）</strong><div id="quiz-score-line" class="toolbar-sub">作答進度：0 / ' + total + '（答錯題目自動排入多週回流複習）</div></div></div>' +
      '<div id="quiz-list-box"></div>';

    var listBox = container.querySelector("#quiz-list-box");
    var scoreLine = container.querySelector("#quiz-score-line");
    var wraps = [];

    lesson.exercises.forEach(function (ex, idx) {
      var wrap = document.createElement("div");
      listBox.appendChild(wrap);
      wraps.push(wrap);
      mountExercise(wrap, ex, idx + 1, matchCtx, function (ok) {
        answeredCount++;
        if (ok) correctCount++;
        var pct = Math.round((correctCount / total) * 100);
        scoreLine.textContent = "作答進度：" + answeredCount + " / " + total + " ・ 目前答對 " + correctCount + " 題（" + pct + "%）";
        global.JP_PROGRESS.recordAttempt({
          lessonDate: lesson.date,
          difficulty: lesson.difficulty,
          section: "exercise",
          itemId: ex.id,
          isCorrect: ok,
          promptPreview: ex.promptZh || ex.promptJa || ex.id,
          linkedIds: ex.linkedIds
        });
        if (answeredCount === total) {
          var rec = global.JP_PROGRESS.markStepDone(lesson.date, "quiz", { quizScore: pct });
          if (rec && rec.isAdvance) toast("綜合練習完成！正確率 " + pct + "%，超前學習蓋上「先済」印章！");
          else toast("綜合練習完成！正確率 " + pct + "%，已蓋上完成印章。");
        }
        syncHeaderUI();
      });
    });

    attachStatefulPager(container, "quiz", wraps, "題綜合練習");
  }

  function mountExercise(container, ex, num, matchCtx, onResult) {
    var prefs = global.JP_PROGRESS.getPrefs();
    var audioMapByWord = (matchCtx && matchCtx.audioMapByWord) ? matchCtx.audioMapByWord : (matchCtx || {});
    var reviewPool = (matchCtx && Array.isArray(matchCtx.reviewPool)) ? matchCtx.reviewPool : [];

    if (ex.type === "match_pairs") {
      global.JP_QUIZ.mountMatchPairsCard(container, {
        level: ex.level,
        promptZh: "第 " + num + " 題：" + ex.promptZh,
        pairs: ex.pairs,
        reviewPool: reviewPool,
        targetCount: 20,
        audioMapByWord: audioMapByWord,
        hideReading: prefs.difficulty === "advanced",
        explanation: ex.explanation,
        onResult: onResult
      });
    } else if (ex.type === "cloze_choice") {
      global.JP_QUIZ.mountChoiceCard(container, {
        badge: "情境克漏字 " + num,
        level: ex.level,
        promptHtml: esc(ex.promptJa),
        subHtml: esc(ex.promptZh),
        revealJa: ex.audioJa,
        answerAudioOpts: { id: "ex_" + ex.id, audioPath: ex.audioPath, text: ex.audioJa },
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
      var ctxLines = ex.contextLines || [];
      var ctxHtml = ctxLines.map(function (c) {
        return '<div style="margin-bottom:6px;"><strong>' + esc(c.speaker) + '：</strong>' + esc(c.ja) + ' <span style="font-size:15px;color:var(--ink-muted);">（' + esc(c.zh) + '）</span></div>';
      }).join("");
      var ctxAudioSeq = ctxLines.map(function (c, cIdx) {
        return {
          id: "ex_" + ex.id + "_ctx" + (cIdx + 1),
          audioPath: c.audioPath || "",
          text: c.ja
        };
      });
      global.JP_QUIZ.mountChoiceCard(container, {
        badge: "對話接話 " + num,
        level: ex.level,
        promptHtml: ctxHtml,
        subHtml: esc(ex.promptZh),
        audioSequence: ctxAudioSeq,
        answerAudioOpts: { id: "ex_" + ex.id, audioPath: ex.audioPath, text: ex.answer || ex.audioJa },
        options: ex.options,
        answer: ex.answer,
        explanation: ex.explanation,
        onResult: onResult
      });
    }
  }

  function bindBookmarkControls(container) {
    container.querySelectorAll(".js-bm").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var kind = btn.getAttribute("data-kind");
        var id = btn.getAttribute("data-id");
        var now = global.JP_PROGRESS.toggleBookmark(kind, id);
        btn.classList.toggle("is-saved", now);
        btn.querySelector("span").textContent = now ? "已收藏" : "收藏";
        toast(now ? "已加入收藏夾" : "已取消收藏");
      });
    });
  }

  // -------------------------------------------------------------------------
  // Tab 2: Monthly Calendar, Missed Lesson Makeup & Advance Study
  // -------------------------------------------------------------------------
  function getStampInfo(st) {
    if (st === "done") return { lbl: "済", cls: "", w: "24px", fs: "11px" };
    if (st === "makeup") return { lbl: "補済", cls: "", w: "28px", fs: "10px" };
    if (st === "advance") return { lbl: "先済", cls: "is-matcha", w: "28px", fs: "10px" };
    if (st === "in_progress") return { lbl: "途", cls: "is-yamabuki", w: "24px", fs: "11px" };
    if (st === "missed") return { lbl: "未", cls: "is-muted", w: "24px", fs: "11px" };
    if (st === "upcoming") return { lbl: "先", cls: "is-matcha", w: "24px", fs: "11px" };
    return { lbl: "課", cls: "is-indigo", w: "24px", fs: "11px" };
  }

  function openAllLessonsModal(lessons) {
    var html = ['<div class="card-stack">'];
    (lessons || []).forEach(function (l) {
      var st = global.JP_PROGRESS.getLessonStatus(l.date);
      var info = getStampInfo(st);
      html.push('<div class="study-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;">');
      html.push('<div><div style="font-size:13px;color:var(--ink-muted);">' + esc(l.date) + ' ・ ' + esc(l.categoryName) + ' ・ ' + l.vocabCount + '字 / ' + l.grammarCount + '文法</div><strong>' + esc(l.titleZh) + '</strong></div>');
      html.push('<div class="shadow-group"><span class="hanko-stamp ' + info.cls + '">' + info.lbl + '</span><button type="button" class="btn btn-sm js-modal-open-date" data-date="' + esc(l.date) + '">開啟</button></div>');
      html.push('</div>');
    });
    html.push('</div>');
    openModal("全部已發布課程（" + (lessons || []).length + " 課）", html.join(""), function (box) {
      box.querySelectorAll(".js-modal-open-date").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var dt = btn.getAttribute("data-date");
          closeModal();
          appState.currentDate = dt;
          appState.stepIdx = { vocab: 0, grammar: 0, examples: 0, writing: 0, quiz: 0 };
          appState.currentStep = global.JP_PROGRESS.getLessonProgress(dt).lastStep || "vocab";
          appState.tab = "today";
          renderCurrentView();
        });
      });
    });
  }

  function renderCalendarTab(main) {
    var idx = getIndex();
    var lessonsByDate = {};
    (idx.lessons || []).forEach(function (l) { lessonsByDate[l.date] = l; });
    var allDates = Object.keys(lessonsByDate);
    var missedDates = global.JP_PROGRESS.getMissedLessonDates(allDates);
    var advanceDates = global.JP_PROGRESS.getAdvanceLessonDates(allDates);
    var today = global.JP_PROGRESS.todayLocalIso();

    var y = appState.calYear;
    var m = appState.calMonth;
    var firstDay = new Date(y, m, 1);
    var startDow = (firstDay.getDay() + 6) % 7;
    var daysInMonth = new Date(y, m + 1, 0).getDate();

    var html = [];
    html.push('<section class="paper-sheet">');
    html.push('<div class="cal-header" style="flex-wrap:wrap;">');
    html.push('<div><h2 class="section-heading" style="margin:0;">學習月曆・補課與超前學習</h2><p class="section-sub" style="margin:2px 0 0;">補學漏課蓋「補済」印章；提早完成明日後課程蓋「先済」印章。</p></div>');
    html.push('<div class="shadow-group">');
    html.push('<button type="button" class="filter-chip js-cal-filter' + (appState.calFilter === "missed" ? " is-active" : "") + '" data-filter="missed">未完成補課（' + missedDates.length + '）</button>');
    if (advanceDates.length > 0 || appState.calFilter === "upcoming") {
      html.push('<button type="button" class="filter-chip js-cal-filter' + (appState.calFilter === "upcoming" ? " is-active" : "") + '" data-filter="upcoming">可超前學習（' + advanceDates.length + '）</button>');
    }
    html.push('</div></div>');

    if (appState.calFilter === "missed") {
      if (!missedDates.length) {
        html.push('<p style="color:var(--matcha);font-weight:600;">目前沒有漏掉未補的課程，太棒了！</p>');
      } else {
        html.push('<div class="card-stack">');
        missedDates.forEach(function (dt) {
          var l = lessonsByDate[dt];
          var st = global.JP_PROGRESS.getLessonStatus(dt);
          var info = getStampInfo(st);
          html.push('<div class="study-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">');
          html.push('<div><div style="font-size:14px;color:var(--ink-muted);">' + esc(dt) + ' ・ ' + esc(l.categoryName) + '</div><strong>' + esc(l.titleZh) + '</strong></div>');
          html.push('<div class="shadow-group"><span class="hanko-stamp ' + info.cls + '">' + info.lbl + '</span><button type="button" class="btn btn-primary btn-sm js-open-date" data-date="' + esc(dt) + '">前往補課</button></div>');
          html.push('</div>');
        });
        html.push('</div>');
      }
    } else if (appState.calFilter === "upcoming") {
      if (!advanceDates.length) {
        html.push('<p style="color:var(--ink-muted);">目前尚未有未來日期的已發布課程可供超前學習。</p>');
      } else {
        html.push('<div class="card-stack">');
        advanceDates.sort().forEach(function (dt) {
          var l = lessonsByDate[dt];
          var st = global.JP_PROGRESS.getLessonStatus(dt);
          var info = getStampInfo(st);
          html.push('<div class="study-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">');
          html.push('<div><div style="font-size:14px;color:var(--ink-muted);">' + esc(dt) + ' ・ ' + esc(l.categoryName) + '</div><strong>' + esc(l.titleZh) + '</strong></div>');
          html.push('<div class="shadow-group"><span class="hanko-stamp ' + info.cls + '">' + info.lbl + '</span><button type="button" class="btn btn-primary btn-sm js-open-date" data-date="' + esc(dt) + '">搶先預習</button></div>');
          html.push('</div>');
        });
        html.push('</div>');
      }
    } else {
      html.push('<div class="cal-header" style="margin-bottom:8px;">');
      html.push('<button type="button" class="btn btn-sm js-cal-prev">← 上個月</button>');
      html.push('<strong style="font-family:var(--font-serif);font-size:20px;">' + y + ' 年 ' + (m + 1) + ' 月</strong>');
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
          var info = getStampInfo(st);
          var stamp = '<span class="hanko-stamp ' + info.cls + '" style="min-width:' + info.w + ';height:22px;font-size:' + info.fs + ';">' + info.lbl + '</span>';
          html.push('<button type="button" class="cal-cell js-open-date' + (isToday ? " is-today" : "") + '" data-date="' + ds + '" title="' + esc(lesson.titleZh) + '"><span class="cal-day-num">' + day + '</span>' + stamp + '</button>');
        }
      }
      html.push('</div>');
      html.push('<div class="card-meta-row" style="margin-top:12px;font-size:13px;color:var(--ink-muted);"><span>圖例：</span><span class="hanko-stamp" style="min-width:22px;height:20px;font-size:10px;">済</span><span>當日完成</span><span class="hanko-stamp" style="min-width:26px;height:20px;font-size:10px;">補済</span><span>補課完成</span><span class="hanko-stamp is-matcha" style="min-width:26px;height:20px;font-size:10px;">先済</span><span>超前完成</span><span class="hanko-stamp is-yamabuki" style="min-width:22px;height:20px;font-size:10px;">途</span><span>進行中</span><span class="hanko-stamp is-muted" style="min-width:22px;height:20px;font-size:10px;">未</span><span>可補課</span><span class="hanko-stamp is-matcha" style="min-width:22px;height:20px;font-size:10px;">先</span><span>可超前</span></div>');
    }
    html.push('</section>');

    html.push('<div class="compact-entry-grid is-single">');
    html.push(buildCompactEntryBtnHtml({
      cls: "js-open-all-lessons",
      iconSvg: LIST_BOOK_SVG,
      title: "全部已發布課程",
      sub: "點擊展開清單快速切換各日課程",
      badge: (idx.lessons || []).length + " 課",
      accent: "indigo"
    }));
    html.push('</div>');

    main.innerHTML = html.join("");

    main.querySelectorAll(".js-cal-filter").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-filter");
        appState.calFilter = appState.calFilter === target ? "all" : target;
        renderCalendarTab(main);
      });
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
        appState.stepIdx = { vocab: 0, grammar: 0, examples: 0, writing: 0, quiz: 0 };
        appState.currentStep = global.JP_PROGRESS.getLessonProgress(appState.currentDate).lastStep || "vocab";
        appState.tab = "today";
        renderCurrentView();
      });
    });
    var allBtn = main.querySelector(".js-open-all-lessons");
    if (allBtn) {
      allBtn.addEventListener("click", function () { openAllLessonsModal(idx.lessons || []); });
    }
  }

  // -------------------------------------------------------------------------
  // Tab 3: Pure Collection & Mistake Vocabulary + Flashcards (NO note input)
  // -------------------------------------------------------------------------
  function renderNotebookTab(main) {
    var kind = appState.nbKind;
    var challengeIdx = getChallengeIndex();

    if (kind === "challenge") {
      renderVocabChallengeView(main, challengeIdx);
      return;
    }

    var rawList = kind === "vocab" ? getVocabBank() : getGrammarBank();
    var q = appState.nbQuery.trim().toLowerCase();

    var filtered = rawList.filter(function (item) {
      if (appState.nbLevel !== "ALL" && item.level !== appState.nbLevel) return false;
      if (appState.nbFilter === "bookmarked" && !global.JP_PROGRESS.isBookmarked(kind, item.id)) return false;
      if (appState.nbFilter === "frequent" && global.JP_PROGRESS.getErrorCount(kind, item.id) < 1) return false;
      if (q) {
        var hay = ((item.word || item.pattern || "") + " " + (item.reading || "") + " " + (item.meaning || "")).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var html = [];
    html.push('<section class="paper-sheet">');
    html.push('<div class="cal-header" style="flex-wrap:wrap;">');
    html.push('<div><h2 class="section-heading" style="margin:0;">收藏夾・錯題詞彙・閃卡複習</h2><p class="section-sub" style="margin:2px 0 0;">集中複習已收藏與曾答錯的單字和文法，隨時開啟閃卡或單字挑戰。</p></div>');
    html.push('<div class="seg-control">');
    html.push('<button type="button" class="seg-btn js-nb-kind' + (kind === "vocab" ? " is-active" : "") + '" data-kind="vocab">單字庫（' + getVocabBank().length + '）</button>');
    html.push('<button type="button" class="seg-btn js-nb-kind' + (kind === "grammar" ? " is-active" : "") + '" data-kind="grammar">文法庫（' + getGrammarBank().length + '）</button>');
    html.push('<button type="button" class="seg-btn js-nb-kind' + (kind === "challenge" ? " is-active" : "") + '" data-kind="challenge">單字挑戰（' + (challengeIdx.totalSubcategories || 40) + '）</button>');
    html.push('</div></div>');

    html.push('<div class="filter-bar">');
    [
      { k: "all", lbl: "全部" },
      { k: "bookmarked", lbl: "已收藏" },
      { k: "frequent", lbl: "曾答錯" }
    ].forEach(function (f) {
      html.push('<button type="button" class="filter-chip js-nb-filter' + (appState.nbFilter === f.k ? " is-active" : "") + '" data-f="' + f.k + '">' + f.lbl + '</button>');
    });
    ["ALL", "N5", "N4", "N3"].forEach(function (lv) {
      html.push('<button type="button" class="filter-chip js-nb-level' + (appState.nbLevel === lv ? " is-active" : "") + '" data-lv="' + lv + '">' + (lv === "ALL" ? "全等級" : lv) + '</button>');
    });
    html.push('</div>');

    html.push('<div class="nb-action-grid">');
    html.push(
      '<button type="button" class="nb-action-card is-indigo js-nb-flash"' + (!filtered.length ? " disabled" : "") + '>' +
      '<span class="nb-action-icon">' + FLASHCARD_SVG + '</span>' +
      '<span class="nb-action-text">' +
      '<span class="nb-action-title">閃卡複習</span>' +
      '<span class="nb-action-sub">' + (filtered.length ? ('依目前篩選翻卡複習（共 ' + filtered.length + ' 張）') : '目前篩選條件無項目') + '</span>' +
      '</span>' +
      '<span class="nb-action-count">' + filtered.length + '</span>' +
      '</button>'
    );
    html.push(
      '<button type="button" class="nb-action-card is-vermilion js-nb-quiz"' + (filtered.length < 4 ? " disabled" : "") + '>' +
      '<span class="nb-action-icon">' + QUIZ_CHECK_SVG + '</span>' +
      '<span class="nb-action-text">' +
      '<span class="nb-action-title">快速小測驗</span>' +
      '<span class="nb-action-sub">' + (filtered.length >= 4 ? ('隨機出題測驗（' + Math.min(8, filtered.length) + ' 題四選一）') : '需至少 4 項即可開啟測驗') + '</span>' +
      '</span>' +
      '<span class="nb-action-count">' + (filtered.length >= 4 ? Math.min(8, filtered.length) + '題' : '—') + '</span>' +
      '</button>'
    );
    html.push('</div>');

    html.push('<div style="margin-bottom:14px;">');
    html.push('<input type="search" id="nb-search-input" class="text-input" placeholder="搜尋日文、假名或中文..." value="' + esc(appState.nbQuery) + '">');
    html.push('</div>');

    if (!filtered.length) {
      html.push('<p style="color:var(--ink-muted);">目前篩選條件下沒有符合的項目。</p>');
    } else {
      html.push('<div class="card-stack">');
      filtered.forEach(function (item) {
        var saved = global.JP_PROGRESS.isBookmarked(kind, item.id);
        var errs = global.JP_PROGRESS.getErrorCount(kind, item.id);
        html.push('<article class="study-card">');
        html.push('<div class="card-head"><div>');
        if (kind === "vocab") {
          html.push('<h4 class="word-main jp-text">' + renderRuby(item.ruby) + '</h4><div class="word-reading">' + esc(item.reading) + '</div>');
        } else {
          html.push('<h4 class="grammar-pattern">' + esc(item.pattern) + '</h4><div class="grammar-conn">接續：' + esc(item.connection) + '</div>');
        }
        html.push('</div><div class="card-actions">');
        html.push('<button type="button" class="speak-btn js-nb-speak" data-id="' + esc(item.id) + '" title="' + (kind === "vocab" ? "朗讀生字" : "朗讀文法句型") + '">' + speakSvg() + '</button>');
        html.push('<button type="button" class="bookmark-btn js-bm' + (saved ? " is-saved" : "") + '" data-kind="' + kind + '" data-id="' + esc(item.id) + '">' + BOOKMARK_SVG + '<span>' + (saved ? "已收藏" : "收藏") + '</span></button>');
        html.push('</div></div>');

        html.push('<div class="card-meta-row"><span class="tag-pill level-' + esc(item.level) + '">' + esc(item.level) + '</span><span class="tag-pill">' + esc(item.categoryName || "") + '</span>' + (errs > 0 ? '<span class="tag-pill tier-core">答錯 ' + errs + ' 次</span>' : '') + '</div>');
        html.push('<div class="card-meaning">' + esc(item.meaning) + '</div>');
        html.push('<div class="card-nuance">' + esc(item.nuance) + '</div>');
        if (kind === "grammar" && item.demoRuby) {
          html.push('<div class="linked-ex-box"><div class="linked-ex-row"><div><div class="ex-ja jp-text">' + renderRuby(item.demoRuby) + '</div><div class="ex-zh">' + esc(item.demoZh) + '</div></div><button type="button" class="speak-btn js-nb-demo" data-id="' + esc(item.id) + '" title="朗讀示範句">' + speakSvg() + '</button></div></div>');
        } else if (kind === "vocab" && item.sampleExample) {
          html.push('<div class="linked-ex-box"><div class="linked-ex-row"><div><div class="ex-ja jp-text">' + renderRuby(item.sampleExample.ruby) + '</div><div class="ex-zh">' + esc(item.sampleExample.zh) + '</div></div><button type="button" class="speak-btn js-nb-ex" data-id="' + esc(item.id) + '" title="朗讀例句">' + speakSvg() + '</button></div></div>');
        }
        html.push('</article>');
      });
      html.push('</div>');
    }

    html.push('</section>');
    main.innerHTML = html.join("");

    main.querySelectorAll(".js-nb-kind").forEach(function (b) {
      b.addEventListener("click", function () {
        var nextKind = b.getAttribute("data-kind");
        appState.nbKind = nextKind;
        if (nextKind === "challenge") appState.nbChallengeStage = null;
        renderNotebookTab(main);
      });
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
        if (kind === "vocab") global.JP_AUDIO.play({ id: "vocab_" + found.id, audioPath: found.audioPath, text: found.reading || found.word });
        else global.JP_AUDIO.play({ id: "grammar_" + found.id + "_pattern", audioPath: found.patternAudioPath || "", text: cleanGrammarPattern(found.pattern, found.connection) });
      });
    });
    main.querySelectorAll(".js-nb-demo").forEach(function (b) {
      b.addEventListener("click", function () {
        var found = filtered.find(function (x) { return x.id === b.getAttribute("data-id"); });
        if (found) global.JP_AUDIO.play({ id: "grammar_" + found.id + "_demo", audioPath: found.demoAudioPath, text: found.demoJa });
      });
    });
    main.querySelectorAll(".js-nb-ex").forEach(function (b) {
      b.addEventListener("click", function () {
        var found = filtered.find(function (x) { return x.id === b.getAttribute("data-id"); });
        if (found && found.sampleExample) global.JP_AUDIO.play({ audioPath: found.sampleExample.audioPath, text: found.sampleExample.ja });
      });
    });
    main.querySelector(".js-nb-flash").addEventListener("click", function () { openNotebookFlashcards(kind, filtered); });
    main.querySelector(".js-nb-quiz").addEventListener("click", function () { openNotebookQuiz(kind, filtered); });
    bindBookmarkControls(main);
  }

  function openNotebookFlashcards(kind, items) {
    var idx = 0;
    var revealed = false;
    function showCard() {
      var item = items[idx];
      var title = (kind === "vocab" ? "單字閃卡" : "文法閃卡") + "（" + (idx + 1) + " / " + items.length + "）";
      var front = kind === "vocab"
        ? '<div class="word-main jp-text" style="margin:18px 0;">' + renderRuby(item.ruby) + '</div>'
        : '<div class="grammar-pattern" style="font-size:26px;margin:18px 0;">' + esc(item.pattern) + '</div>';
      var back = revealed
        ? '<div class="linked-ex-box" style="margin:14px 0;"><div class="card-meaning">' + esc(item.meaning) + '</div><div class="card-nuance">' + esc(item.nuance) + '</div></div>'
        : '<button type="button" class="btn btn-primary js-fc-reveal" style="width:100%;margin:14px 0;">翻面查看意思與用法</button>';

      var body =
        '<div style="text-align:center;">' + front +
        '<button type="button" class="speak-btn js-fc-speak">' + speakSvg() + '<span>播放發音</span></button></div>' +
        back +
        '<div class="step-footer-nav">' +
        '<button type="button" class="btn btn-sm js-fc-prev"' + (idx === 0 ? " disabled" : "") + '>← 上一張</button>' +
        '<button type="button" class="btn btn-sm btn-primary js-fc-next">' + (idx < items.length - 1 ? "下一張 →" : "完成複習") + '</button>' +
        '</div>';

      openModal(title, body, function (box) {
        box.querySelector(".js-fc-speak").addEventListener("click", function () {
          if (kind === "vocab") global.JP_AUDIO.play({ audioPath: item.audioPath, text: item.reading || item.word });
          else global.JP_AUDIO.play({ audioPath: item.patternAudioPath || "", text: cleanGrammarPattern(item.pattern, item.connection) });
        });
        var rev = box.querySelector(".js-fc-reveal");
        if (rev) rev.addEventListener("click", function () { revealed = true; showCard(); });
        var prev = box.querySelector(".js-fc-prev");
        if (prev) prev.addEventListener("click", function () { idx--; revealed = false; showCard(); });
        box.querySelector(".js-fc-next").addEventListener("click", function () {
          if (idx < items.length - 1) { idx++; revealed = false; showCard(); }
          else { closeModal(); toast("完成 " + items.length + " 張閃卡複習！"); }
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
        openModal("小測驗完成", '<p style="font-size:18px;">本次共答對 <strong>' + okCount + ' / ' + pool.length + '</strong> 題！</p><button type="button" class="btn btn-primary js-nq-done">結束</button>', function (box) {
          box.querySelector(".js-nq-done").addEventListener("click", closeModal);
        });
        return;
      }
      var target = pool[cur];
      var distractors = items.filter(function (x) { return x.id !== target.id; }).sort(function () { return Math.random() - 0.5; }).slice(0, 3);
      var opts = [target.meaning].concat(distractors.map(function (d) { return d.meaning; }));

      openModal("快速小測驗（" + (cur + 1) + " / " + pool.length + "）", '<div id="nq-slot"></div><div style="margin-top:12px;text-align:right;"><button type="button" class="btn btn-primary btn-sm js-nq-next is-hidden">下一題 →</button></div>', function (box) {
        var nextBtn = box.querySelector(".js-nq-next");
        global.JP_QUIZ.mountChoiceCard(box.querySelector("#nq-slot"), {
          badge: kind === "vocab" ? "單字測驗" : "文法測驗",
          level: target.level,
          promptHtml: kind === "vocab" ? renderRuby(target.ruby) : esc(target.pattern),
          audioOpts: kind === "vocab"
            ? { audioPath: target.audioPath, text: target.reading || target.word }
            : { audioPath: target.patternAudioPath || "", text: cleanGrammarPattern(target.pattern, target.connection) },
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
  // Vocab Challenge (5 Stages: 4 Content Stages x 40 Subcategories + Boss Stage)
  // -------------------------------------------------------------------------
  function buildChallengeMatchData(words) {
    var pool = [];
    var audioMapByWord = {};
    (words || []).forEach(function (w) {
      if (!w || !w.word || !w.meaning) return;
      var ja = String(w.word).trim();
      var zh = String(w.meaning).trim();
      if (!ja || !zh) return;
      if (w.audioPath && !audioMapByWord[ja]) {
        audioMapByWord[ja] = w.audioPath;
      }
      pool.push({
        ja: ja,
        reading: w.reading || "",
        zh: zh,
        audioPath: w.audioPath || "",
        preferred: true
      });
    });
    return { pool: pool, audioMapByWord: audioMapByWord };
  }

  function openChallengeMatchModal(opts) {
    var data = buildChallengeMatchData(opts.words || []);
    if (data.pool.length < 2) {
      toast("可配對的單字數量不足。");
      return;
    }
    var count = Math.min(opts.targetCount || 20, data.pool.length);
    var body = '<div id="vc-match-slot"></div>';
    if (typeof opts.onBack === "function") {
      body += '<div style="margin-top:12px;"><button type="button" class="btn btn-sm js-vcm-back" style="width:100%;">' + esc(opts.backLabel || "返回") + '</button></div>';
    }

    openModal(opts.title || "閃卡配對遊戲", body, function (box) {
      var slot = box.querySelector("#vc-match-slot");
      var hideReading = global.JP_PROGRESS.getPrefs().showRuby === false;
      var ctl = global.JP_QUIZ.mountMatchPairsCard(slot, {
        badgeLabel: opts.badgeLabel || "閃卡配對",
        hideReviewBadge: true,
        promptZh: opts.promptZh || ("隨機抽選 " + count + " 組單字，點選對應日文與中文卡片快速配對消除（左右皆可先點）"),
        pairs: [],
        reviewPool: data.pool,
        targetCount: count,
        audioMapByWord: data.audioMapByWord,
        hideReading: hideReading,
        requeueOnError: Boolean(opts.requeueOnError),
        timeLimitSec: opts.timeLimitSec || 0,
        explanation: opts.explanation || "",
        onComplete: opts.onComplete
      });
      var backBtn = box.querySelector(".js-vcm-back");
      if (backBtn && typeof opts.onBack === "function") {
        backBtn.addEventListener("click", function () {
          if (ctl && typeof ctl.destroy === "function") ctl.destroy();
          opts.onBack();
        });
      }
      return function () {
        if (ctl && typeof ctl.destroy === "function") ctl.destroy();
      };
    }, typeof opts.onBack === "function" ? { onBack: opts.onBack, backLabel: "← 返回上層" } : null);
  }

  function renderVocabChallengeView(main, challengeIdx) {
    var stages = challengeIdx.stages || [];
    var activeStageId = appState.nbChallengeStage;
    var activeStage = activeStageId && activeStageId !== "stage_5"
      ? stages.find(function (s) { return s.id === activeStageId; }) || null
      : null;
    if (activeStageId && activeStageId !== "stage_5" && !activeStage) {
      activeStageId = null;
      appState.nbChallengeStage = null;
    }

    var allWordIds = [];
    stages.forEach(function (st) {
      (st.subcategories || []).forEach(function (sub) {
        if (Array.isArray(sub.wordIds)) allWordIds = allWordIds.concat(sub.wordIds);
      });
    });
    var overall = global.JP_PROGRESS.getChallengeStats(allWordIds);
    var weakCount = overall.learning + overall.familiar;
    var bossStats = global.JP_PROGRESS.getChallengeBossStats();

    var html = [];
    html.push('<section class="paper-sheet">');
    html.push('<div class="cal-header" style="flex-wrap:wrap;">');
    html.push('<div><h2 class="section-heading" style="margin:0;">生活單字挑戰・5 大關</h2><p class="section-sub" style="margin:2px 0 0;">從採買食材、餐廳點餐到超商藥妝、就醫救急與魔王終極配對，點選關卡進入細項。</p></div>');
    html.push('<div class="seg-control">');
    html.push('<button type="button" class="seg-btn js-nb-kind" data-kind="vocab">單字庫（' + getVocabBank().length + '）</button>');
    html.push('<button type="button" class="seg-btn js-nb-kind" data-kind="grammar">文法庫（' + getGrammarBank().length + '）</button>');
    html.push('<button type="button" class="seg-btn js-nb-kind is-active" data-kind="challenge">單字挑戰（' + (challengeIdx.totalSubcategories || 40) + '）</button>');
    html.push('</div></div>');

    if (!activeStageId) {
      // ---- Level 1: Stage Overview (5 Stages) ----
      html.push('<div class="vc-stat-strip">');
      html.push('<div class="vc-stat-tile"><div class="vc-stat-val is-matcha">' + overall.mastered + '<span class="vc-stat-den">/' + overall.total + '</span></div><div class="vc-stat-lbl">已熟記單字</div></div>');
      html.push('<div class="vc-stat-tile"><div class="vc-stat-val is-indigo">' + overall.due + '</div><div class="vc-stat-lbl">今日待複習</div></div>');
      html.push('<div class="vc-stat-tile"><div class="vc-stat-val is-vermilion">' + overall.starred + '</div><div class="vc-stat-lbl">星號重點字</div></div>');
      html.push('<div class="vc-stat-tile"><div class="vc-stat-val">' + (challengeIdx.readySubcategories || 0) + '<span class="vc-stat-den">/' + (challengeIdx.totalSubcategories || 40) + '</span></div><div class="vc-stat-lbl">已開放小類</div></div>');
      html.push('</div>');

      html.push('<div class="nb-action-grid">');
      html.push(
        '<button type="button" class="nb-action-card is-indigo js-vc-due"' + (!overall.due ? " disabled" : "") + '>' +
        '<span class="nb-action-icon">' + FLASHCARD_SVG + '</span>' +
        '<span class="nb-action-text">' +
        '<span class="nb-action-title">今日到期複習</span>' +
        '<span class="nb-action-sub">' + (overall.due ? ('依間隔排程回流複習（共 ' + overall.due + ' 字）') : '目前沒有到期單字，可點下方關卡開刷') + '</span>' +
        '</span>' +
        '<span class="nb-action-count">' + overall.due + '</span>' +
        '</button>'
      );
      html.push(
        '<button type="button" class="nb-action-card is-vermilion js-vc-weak"' + (!(weakCount || overall.starred) ? " disabled" : "") + '>' +
        '<span class="nb-action-icon">' + STAR_SVG + '</span>' +
        '<span class="nb-action-text">' +
        '<span class="nb-action-title">不熟與星號加強</span>' +
        '<span class="nb-action-sub">' + ((weakCount || overall.starred) ? '集中複習不熟、有點印象或星號標記詞' : '翻卡標記不熟或星號後即可集中複習') + '</span>' +
        '</span>' +
        '<span class="nb-action-count">' + (weakCount + overall.starred) + '</span>' +
        '</button>'
      );
      html.push('</div>');

      html.push('<div class="vc-stage-grid" aria-label="五大關卡">');
      stages.forEach(function (st) {
        var stWordIds = [];
        (st.subcategories || []).forEach(function (sub) {
          if (Array.isArray(sub.wordIds)) stWordIds = stWordIds.concat(sub.wordIds);
        });
        var stStats = global.JP_PROGRESS.getChallengeStats(stWordIds);
        var pct = stStats.total ? Math.round((stStats.mastered / stStats.total) * 100) : 0;
        html.push(
          '<button type="button" class="vc-stage-card js-vc-stage" data-stage="' + esc(st.id) + '">' +
          '<div class="vc-stage-top"><span class="vc-stage-badge">' + esc(st.badge) + '</span><span class="vc-stage-ready">' + st.readySubcategories + '/' + st.totalSubcategories + ' 類</span></div>' +
          '<div class="vc-stage-title">' + esc(st.titleZh) + '</div>' +
          '<div class="vc-stage-sub">' + esc(st.subtitleZh) + '</div>' +
          '<div class="vc-bar-track"><div class="vc-bar-fill" style="width:' + pct + '%;"></div></div>' +
          '<div class="vc-stage-foot">' + (stStats.total ? ('熟記 ' + stStats.mastered + ' / ' + stStats.total + ' 字・點此進入 →') : '詞庫建置中・點此查看 →') + '</div>' +
          '</button>'
        );
      });

      // Stage 5: Boss Challenge
      var totalBossClears = (bossStats.basic.clears || 0) + (bossStats.timed.clears || 0);
      html.push(
        '<button type="button" class="vc-stage-card is-boss js-vc-stage" data-stage="stage_5">' +
        '<div class="vc-stage-top"><span class="vc-stage-badge is-boss">第五關</span><span class="vc-stage-ready">2 種試煉</span></div>' +
        '<div class="vc-stage-title">魔王挑戰</div>' +
        '<div class="vc-stage-sub">全分類隨機 20 牌終極配對</div>' +
        '<div class="vc-stage-foot">' + (totalBossClears > 0 ? ('初級 ' + bossStats.basic.clears + ' 勝・限時 ' + bossStats.timed.clears + ' 勝 →') : ('全分類共 ' + (challengeIdx.totalWords || 0) + ' 字・點此挑戰 →')) + '</div>' +
        '</button>'
      );
      html.push('</div>');
    } else if (activeStageId === "stage_5") {
      // ---- Level 2: Stage 5 Boss Challenge ----
      html.push('<div class="vc-drill-bar">');
      html.push('<button type="button" class="btn btn-sm js-vc-back-overview">← 返回關卡總覽</button>');
      html.push('<span class="tag-pill tier-core">全分類題庫：共 ' + (challengeIdx.totalWords || 0) + ' 字</span>');
      html.push('</div>');

      html.push('<div class="vc-sub-header">');
      html.push('<div><h3 class="vc-sub-heading">第五關・魔王挑戰（全分類終極配對）</h3>');
      html.push('<div class="vc-sub-ja jp-text">全カテゴリー総当たり・ボスマッチ</div></div>');
      html.push('</div>');

      var hasBossPool = (challengeIdx.totalWords || 0) >= 2;
      html.push('<div class="vc-boss-grid">');

      // (1) 初級配對
      html.push('<article class="vc-boss-card">');
      html.push('<div class="vc-boss-head"><span class="vc-boss-num">試煉 01</span><span class="tag-pill">無時限・20 張清空</span></div>');
      html.push('<h4 class="vc-boss-title">初級配對</h4>');
      html.push('<p class="vc-boss-desc">每次從全部分類中隨機抽 20 張牌配對，答錯就放回牌堆底層，直到 20 張全部清空才算過關。</p>');
      html.push('<div class="vc-boss-record">' + (bossStats.basic.clears > 0 ? ('已過關 <strong>' + bossStats.basic.clears + '</strong> 次' + (bossStats.basic.bestSec !== null ? (' ・ 最佳 <strong>' + bossStats.basic.bestSec.toFixed(1) + ' 秒</strong>') : '')) : '尚未過關，準備好迎接全分類試煉！') + '</div>');
      html.push('<button type="button" class="btn btn-primary js-vc-boss-basic" style="width:100%;"' + (!hasBossPool ? " disabled" : "") + '>開始初級配對（抽 20 張）</button>');
      html.push('</article>');

      // (2) 限時速配對
      html.push('<article class="vc-boss-card is-timed">');
      html.push('<div class="vc-boss-head"><span class="vc-boss-num is-vermilion">試煉 02</span><span class="tag-pill tier-core">限時 60 秒・20 張清空</span></div>');
      html.push('<h4 class="vc-boss-title">限時速配對</h4>');
      html.push('<p class="vc-boss-desc">每次從全部分類中隨機抽 20 張牌，限時 60 秒配對完成，答錯就放回牌堆底層，直到 20 張全部清空才算過關。</p>');
      html.push('<div class="vc-boss-record">' + (bossStats.timed.clears > 0 ? ('已過關 <strong>' + bossStats.timed.clears + '</strong> 次' + (bossStats.timed.bestSec !== null ? (' ・ 最快 <strong>' + bossStats.timed.bestSec.toFixed(1) + ' 秒</strong>') : '')) : '尚未過關，挑戰 60 秒極限清空！') + '</div>');
      html.push('<button type="button" class="btn btn-vermilion js-vc-boss-timed" style="width:100%;"' + (!hasBossPool ? " disabled" : "") + '>開始 60 秒限時速配（抽 20 張）</button>');
      html.push('</article>');

      html.push('</div>');
    } else if (activeStage) {
      // ---- Level 2: Stage 1-4 Subcategories Drill-Down ----
      var curStageWordIds = [];
      (activeStage.subcategories || []).forEach(function (sub) {
        if (Array.isArray(sub.wordIds)) curStageWordIds = curStageWordIds.concat(sub.wordIds);
      });
      var curStageStats = global.JP_PROGRESS.getChallengeStats(curStageWordIds);

      html.push('<div class="vc-drill-bar">');
      html.push('<button type="button" class="btn btn-sm js-vc-back-overview">← 返回關卡總覽</button>');
      html.push('<span class="tag-pill">' + (curStageStats.total ? ('本關熟記 ' + curStageStats.mastered + ' / ' + curStageStats.total + ' 字') : '詞庫建置中') + '</span>');
      html.push('</div>');

      html.push('<div class="vc-sub-header">');
      html.push('<div><h3 class="vc-sub-heading">' + esc(activeStage.badge) + '・' + esc(activeStage.titleZh) + '（' + esc(activeStage.subtitleZh) + '）</h3>');
      html.push('<div class="vc-sub-ja jp-text">' + esc(activeStage.subtitleJa) + '</div></div>');
      html.push('</div>');

      // Stage-wide Flashcard Matching Game Banner (Requirement 3)
      var stageReadyWords = activeStage.totalWords || 0;
      html.push(
        '<button type="button" class="nb-action-card is-indigo vc-stage-match-btn js-vc-stage-match" data-stage="' + esc(activeStage.id) + '"' + (stageReadyWords < 2 ? " disabled" : "") + '>' +
        '<span class="nb-action-icon">' + MATCH_GAME_SVG + '</span>' +
        '<span class="nb-action-text">' +
        '<span class="nb-action-title">' + esc(activeStage.badge) + '全單字・閃卡配對遊戲</span>' +
        '<span class="nb-action-sub">' + (stageReadyWords >= 2 ? ('從本關所有細項分類（共 ' + stageReadyWords + ' 字）隨機抽 ' + Math.min(20, stageReadyWords) + ' 組配對挑戰') : '本關細項詞庫建置中，開放後即可挑戰') + '</span>' +
        '</span>' +
        '<span class="nb-action-count">' + (stageReadyWords >= 2 ? (Math.min(20, stageReadyWords) + '組') : '—') + '</span>' +
        '</button>'
      );

      html.push('<div class="vc-sub-grid">');
      (activeStage.subcategories || []).forEach(function (sub) {
        var subStats = global.JP_PROGRESS.getChallengeStats(sub.wordIds || []);
        var subPct = subStats.total ? Math.round((subStats.mastered / subStats.total) * 100) : 0;
        var isDone = sub.ready && subStats.total > 0 && subStats.mastered >= subStats.total;
        var numStr = String(sub.num).padStart(2, "0");

        html.push(
          '<button type="button" class="vc-sub-card js-vc-sub' + (sub.ready ? " is-ready" : " is-pending") + (isDone ? " is-done" : "") + '" data-stage="' + esc(activeStage.id) + '" data-sub="' + esc(sub.id) + '">' +
          '<div class="vc-sub-card-head">' +
          '<span class="vc-sub-num">' + numStr + '</span>' +
          (isDone ? '<span class="vc-hanko-done" aria-label="已全部熟記">済</span>' : (sub.ready ? '<span class="vc-sub-count-pill">' + sub.count + ' 字</span>' : '<span class="vc-sub-pending-pill">準備中</span>')) +
          '</div>' +
          '<div class="vc-sub-name">' + esc(sub.nameZh) + '</div>' +
          '<div class="vc-sub-name-ja jp-text">' + esc(sub.nameJa) + '</div>' +
          (sub.ready
            ? '<div class="vc-bar-track"><div class="vc-bar-fill" style="width:' + subPct + '%;"></div></div>' +
              '<div class="vc-sub-meta"><span>熟記 ' + subStats.mastered + '/' + subStats.total + '</span>' +
              (subStats.due > 0 ? '<span class="vc-due-tag">待複習 ' + subStats.due + '</span>' : '<span>' + subPct + '%</span>') +
              '</div>'
            : '<div class="vc-sub-meta"><span>排程建置中</span></div>') +
          '</button>'
        );
      });
      html.push('</div>');
    }

    html.push('</section>');
    main.innerHTML = html.join("");

    main.querySelectorAll(".js-nb-kind").forEach(function (b) {
      b.addEventListener("click", function () {
        var nextKind = b.getAttribute("data-kind");
        appState.nbKind = nextKind;
        if (nextKind === "challenge") appState.nbChallengeStage = null;
        renderNotebookTab(main);
      });
    });

    main.querySelectorAll(".js-vc-stage").forEach(function (b) {
      b.addEventListener("click", function () {
        appState.nbChallengeStage = b.getAttribute("data-stage");
        renderNotebookTab(main);
        window.scrollTo({ top: 0, behavior: "instant" });
      });
    });

    var backOverviewBtn = main.querySelector(".js-vc-back-overview");
    if (backOverviewBtn) {
      backOverviewBtn.addEventListener("click", function () {
        appState.nbChallengeStage = null;
        renderNotebookTab(main);
        window.scrollTo({ top: 0, behavior: "instant" });
      });
    }

    var stageMatchBtn = main.querySelector(".js-vc-stage-match");
    if (stageMatchBtn && activeStage) {
      stageMatchBtn.addEventListener("click", function () {
        loadStageChallengeWords(activeStage.id).then(function (words) {
          if (words.length < 2) { toast("本關尚無足夠單字可供配對。"); return; }
          openChallengeMatchModal({
            title: activeStage.badge + "・" + activeStage.titleZh + "（全單字閃卡配對）",
            words: words,
            targetCount: Math.min(20, words.length),
            badgeLabel: activeStage.badge + "全配對"
          });
        }).catch(function (err) { toast(err.message || "載入關卡單字失敗"); });
      });
    }

    var bossBasicBtn = main.querySelector(".js-vc-boss-basic");
    if (bossBasicBtn) {
      bossBasicBtn.addEventListener("click", function () {
        loadAllReadyChallengeWords().then(function (allWords) {
          if (allWords.length < 2) { toast("目前題庫字數不足。"); return; }
          openChallengeMatchModal({
            title: "魔王挑戰（1）初級配對",
            words: allWords,
            targetCount: Math.min(20, allWords.length),
            badgeLabel: "魔王・初級配對",
            promptZh: "全分類隨機抽 20 張牌配對，答錯就放回牌堆底層，直到 20 張全部清空才算過關！",
            requeueOnError: true,
            timeLimitSec: 0,
            onComplete: function (res) {
              if (res && res.passed) {
                global.JP_PROGRESS.recordChallengeBossClear("basic", res.elapsedSec);
                toast("恭喜通過魔王挑戰・初級配對！");
                renderNotebookTab(main);
              }
            }
          });
        }).catch(function (err) { toast(err.message || "載入題庫失敗"); });
      });
    }

    var bossTimedBtn = main.querySelector(".js-vc-boss-timed");
    if (bossTimedBtn) {
      bossTimedBtn.addEventListener("click", function () {
        loadAllReadyChallengeWords().then(function (allWords) {
          if (allWords.length < 2) { toast("目前題庫字數不足。"); return; }
          openChallengeMatchModal({
            title: "魔王挑戰（2）限時速配對",
            words: allWords,
            targetCount: Math.min(20, allWords.length),
            badgeLabel: "魔王・限時 60 秒",
            promptZh: "全分類隨機抽 20 張牌，限時 60 秒完成！答錯放回牌堆底層，20 張全清空即過關！",
            requeueOnError: true,
            timeLimitSec: 60,
            onComplete: function (res) {
              if (res && res.passed) {
                global.JP_PROGRESS.recordChallengeBossClear("timed", res.elapsedSec);
                toast("恭喜通過魔王挑戰・60 秒限時速配！");
                renderNotebookTab(main);
              }
            }
          });
        }).catch(function (err) { toast(err.message || "載入題庫失敗"); });
      });
    }

    var dueBtn = main.querySelector(".js-vc-due");
    if (dueBtn) {
      dueBtn.addEventListener("click", function () {
        loadAllReadyChallengeWords().then(function (allWords) {
          var q = global.JP_PROGRESS.buildChallengeQueue(allWords, { mode: "due" });
          if (!q.length) { toast("目前沒有到期單字。"); return; }
          openChallengeFlashcards("今日到期複習", q, function () { renderNotebookTab(main); });
        }).catch(function (err) { toast(err.message || "載入失敗"); });
      });
    }

    var weakBtn = main.querySelector(".js-vc-weak");
    if (weakBtn) {
      weakBtn.addEventListener("click", function () {
        loadAllReadyChallengeWords().then(function (allWords) {
          var q = global.JP_PROGRESS.buildChallengeQueue(allWords, { mode: "weak" });
          if (!q.length) { toast("目前沒有不熟或星號標記的單字。"); return; }
          openChallengeFlashcards("不熟與星號加強", q, function () { renderNotebookTab(main); });
        }).catch(function (err) { toast(err.message || "載入失敗"); });
      });
    }

    main.querySelectorAll(".js-vc-sub").forEach(function (b) {
      b.addEventListener("click", function () {
        var stId = b.getAttribute("data-stage");
        var subId = b.getAttribute("data-sub");
        var st = stages.find(function (x) { return x.id === stId; });
        var sub = st && (st.subcategories || []).find(function (x) { return x.id === subId; });
        if (!sub) return;
        if (!sub.ready) {
          toast("「" + sub.nameZh + "」詞庫已排入建置清單，敬請期待！");
          return;
        }
        loadChallengeStage(stId).then(function (bundle) {
          var words = (bundle.subcategories && bundle.subcategories[subId]) || [];
          if (!words.length) { toast("此分類目前沒有單字。"); return; }
          openChallengeSubcategoryModal(sub, words, function () { renderNotebookTab(main); });
        }).catch(function (err) { toast(err.message || "載入分類失敗"); });
      });
    });
  }

  function openChallengeSubcategoryModal(sub, words, onRefresh) {
    var ids = words.map(function (w) { return w.id; });
    var stats = global.JP_PROGRESS.getChallengeStats(ids);
    var voiceStats = global.JP_PROGRESS.getChallengeVoiceStats(sub.id);
    var subVoice = voiceStats && voiceStats.sub ? voiceStats.sub : null;
    var weakQ = global.JP_PROGRESS.buildChallengeQueue(words, { mode: "weak" });
    var hasMultiBatch = words.length > 15;
    var voiceTargetCount = Math.min(20, words.length);
    var goBackToSub = function () { openChallengeSubcategoryModal(sub, words, onRefresh); };

    function renderLaunch() {
      var mode = appState.nbChallengeMode;
      var body = [];
      body.push('<div class="vc-launch-summary">');
      body.push('<div class="vc-launch-ja jp-text">' + esc(sub.nameJa) + '</div>');
      body.push('<div class="vc-launch-pills">');
      body.push('<span class="tag-pill">共 ' + words.length + ' 字</span>');
      body.push('<span class="tag-pill">已熟記 ' + stats.mastered + '</span>');
      if (stats.due > 0) body.push('<span class="tag-pill tier-core">待複習 ' + stats.due + '</span>');
      if (stats.starred > 0) body.push('<span class="tag-pill">星號 ' + stats.starred + '</span>');
      if (subVoice && subVoice.accuracy !== null) {
        body.push('<span class="tag-pill vc-voice-acc-pill">語音正確率 ' + subVoice.accuracy + '%（' + subVoice.ok + '/' + subVoice.total + '）</span>');
      }
      body.push('</div></div>');

      body.push('<div class="vc-launch-group">');
      body.push('<div class="vc-launch-label">選擇翻卡模式</div>');
      body.push('<div class="seg-control vc-mode-seg vc-mode-seg-4">');
      [
        { k: "ja2zh", lbl: "日 → 中" },
        { k: "zh2ja", lbl: "中 → 日" },
        { k: "audio", lbl: "聽音辨字" },
        { k: "voice", lbl: "語音說日文" }
      ].forEach(function (m) {
        body.push('<button type="button" class="seg-btn js-vc-mode' + (mode === m.k ? " is-active" : "") + '" data-mode="' + m.k + '">' + m.lbl + '</button>');
      });
      body.push('</div></div>');

      body.push('<div class="vc-launch-actions">');
      if (mode === "voice") {
        body.push('<button type="button" class="btn btn-primary js-vc-start-voice" style="width:100%;">精選 ' + voiceTargetCount + ' 張語音挑戰（看中文說日文）</button>');
        if (words.length > 20) {
          body.push('<button type="button" class="btn js-vc-start-voice-all" style="width:100%;">全部 ' + words.length + ' 張語音挑戰</button>');
        }
      } else {
        if (hasMultiBatch) {
          body.push('<button type="button" class="btn btn-primary js-vc-start-15" style="width:100%;">精選 15 張挑戰（優先未學與不熟）</button>');
          body.push('<button type="button" class="btn js-vc-start-all" style="width:100%;">全部 ' + words.length + ' 張一次挑戰</button>');
        } else {
          body.push('<button type="button" class="btn btn-primary js-vc-start-all" style="width:100%;">開始挑戰（共 ' + words.length + ' 張）</button>');
        }
        body.push('<button type="button" class="btn vc-btn-voice js-vc-start-voice" style="width:100%;">語音輸入日文挑戰（精選 ' + voiceTargetCount + ' 張・看中文說日文）</button>');
      }
      if (weakQ.length > 0 && mode !== "voice") {
        body.push('<button type="button" class="btn js-vc-start-weak" style="width:100%;">只練不熟與星號（' + weakQ.length + ' 張）</button>');
      }
      if (words.length >= 2) {
        body.push('<button type="button" class="btn btn-vermilion js-vc-start-match" style="width:100%;">閃卡配對遊戲（隨機抽 ' + Math.min(20, words.length) + ' 組）</button>');
      }
      body.push('<button type="button" class="btn btn-sm js-vc-browse" style="width:100%;">檢視本類全部單字表（' + words.length + ' 字）</button>');
      body.push('</div>');

      openModal(String(sub.num).padStart(2, "0") + ". " + sub.nameZh, body.join(""), function (box) {
        box.querySelectorAll(".js-vc-mode").forEach(function (btn) {
          btn.addEventListener("click", function () {
            appState.nbChallengeMode = btn.getAttribute("data-mode");
            renderLaunch();
          });
        });
        var bVoice = box.querySelector(".js-vc-start-voice");
        if (bVoice) {
          bVoice.addEventListener("click", function () {
            openChallengeVoiceFlashcards(sub, words, onRefresh, goBackToSub, { limit: 20 });
          });
        }
        var bVoiceAll = box.querySelector(".js-vc-start-voice-all");
        if (bVoiceAll) {
          bVoiceAll.addEventListener("click", function () {
            openChallengeVoiceFlashcards(sub, words, onRefresh, goBackToSub, { limit: 0 });
          });
        }
        var b15 = box.querySelector(".js-vc-start-15");
        if (b15) {
          b15.addEventListener("click", function () {
            var q = global.JP_PROGRESS.buildChallengeQueue(words, { mode: "session", limit: 15 });
            openChallengeFlashcards(sub.nameZh, q, onRefresh, goBackToSub);
          });
        }
        var bAll = box.querySelector(".js-vc-start-all");
        if (bAll) {
          bAll.addEventListener("click", function () {
            var q = global.JP_PROGRESS.buildChallengeQueue(words, { mode: "all" });
            openChallengeFlashcards(sub.nameZh, q, onRefresh, goBackToSub);
          });
        }
        var bw = box.querySelector(".js-vc-start-weak");
        if (bw) {
          bw.addEventListener("click", function () {
            openChallengeFlashcards(sub.nameZh + "・重點加強", weakQ.slice(), onRefresh, goBackToSub);
          });
        }
        var bm = box.querySelector(".js-vc-start-match");
        if (bm) {
          bm.addEventListener("click", function () {
            openChallengeMatchModal({
              title: sub.nameZh + "・閃卡配對遊戲",
              words: words,
              targetCount: Math.min(20, words.length),
              badgeLabel: sub.nameZh + "配對",
              backLabel: "返回「" + sub.nameZh + "」挑戰設定",
              onBack: goBackToSub
            });
          });
        }
        box.querySelector(".js-vc-browse").addEventListener("click", function () {
          openChallengeWordListModal(sub, words, onRefresh);
        });
      });
    }
    renderLaunch();
  }

  function openChallengeWordListModal(sub, words, onRefresh) {
    var html = [];
    html.push('<div class="vc-list-stack">');
    words.forEach(function (w) {
      var rec = global.JP_PROGRESS.getChallengeRecord(w.id);
      var statusLabel = !rec || rec.status === "unseen" ? "未學" : (rec.status === "mastered" ? "已熟記" : (rec.status === "familiar" ? "有印象" : "不熟"));
      var statusCls = !rec || rec.status === "unseen" ? "" : (rec.status === "mastered" ? " is-mastered" : (rec.status === "familiar" ? " is-familiar" : " is-learning"));
      html.push('<article class="vc-list-item">');
      html.push('<div class="vc-list-row">');
      html.push('<div><div class="vc-list-word jp-text">' + renderRuby(w.ruby) + '</div><div class="vc-list-reading">' + esc(w.reading) + '・' + esc(w.meaning) + '</div></div>');
      html.push('<div class="vc-list-btns"><span class="vc-status-pill' + statusCls + '">' + statusLabel + '</span><button type="button" class="speak-btn js-vcl-speak" data-id="' + esc(w.id) + '" title="朗讀單字">' + speakSvg() + '</button></div>');
      html.push('</div>');
      if (w.phraseRuby) {
        html.push('<div class="vc-list-phrase"><div><div class="ex-ja jp-text">' + renderRuby(w.phraseRuby) + '</div><div class="ex-zh">' + esc(w.phraseZh) + '</div></div><button type="button" class="speak-btn js-vcl-phrase" data-id="' + esc(w.id) + '" title="朗讀搭配短句">' + speakSvg() + '</button></div>');
      }
      html.push('</article>');
    });
    html.push('</div>');
    html.push('<div style="margin-top:12px;"><button type="button" class="btn btn-primary js-vcl-back" style="width:100%;">返回挑戰設定</button></div>');

    openModal(sub.nameZh + "・單字表（" + words.length + " 字）", html.join(""), function (box) {
      box.querySelectorAll(".js-vcl-speak").forEach(function (b) {
        b.addEventListener("click", function () {
          var item = words.find(function (x) { return x.id === b.getAttribute("data-id"); });
          if (item) global.JP_AUDIO.play({ audioPath: item.audioPath, text: item.reading || item.word });
        });
      });
      box.querySelectorAll(".js-vcl-phrase").forEach(function (b) {
        b.addEventListener("click", function () {
          var item = words.find(function (x) { return x.id === b.getAttribute("data-id"); });
          if (item) global.JP_AUDIO.play({ audioPath: item.phraseAudioPath, text: item.phraseJa });
        });
      });
      box.querySelector(".js-vcl-back").addEventListener("click", function () {
        openChallengeSubcategoryModal(sub, words, onRefresh);
      });
    }, { onBack: function () { openChallengeSubcategoryModal(sub, words, onRefresh); }, backLabel: "← 返回上層" });
  }

  function normalizeJaSpeech(str) {
    if (!str) return "";
    return String(str)
      .trim()
      .toLowerCase()
      .replace(/[ーｰ−‐]/g, "ー")
      .replace(/[\s　。、.,!?！？・「」『』（）()〜～]/g, "")
      .replace(/[\u30A1-\u30F6]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0x60);
      });
  }

  function isJaSpeechMatch(transcripts, item) {
    if (!item) return false;
    var targets = [];
    if (item.word) targets.push(normalizeJaSpeech(item.word));
    if (item.reading) targets.push(normalizeJaSpeech(item.reading));
    targets = targets.filter(Boolean);
    if (!targets.length) return false;
    var list = Array.isArray(transcripts) ? transcripts : [transcripts];
    for (var i = 0; i < list.length; i++) {
      var norm = normalizeJaSpeech(list[i]);
      if (!norm) continue;
      for (var j = 0; j < targets.length; j++) {
        if (norm === targets[j]) return true;
      }
    }
    return false;
  }

  function openChallengeVoiceFlashcards(sub, words, onRefresh, onBack, opts) {
    var limit = opts && typeof opts.limit === "number" ? opts.limit : 20;
    var queue = limit > 0
      ? global.JP_PROGRESS.buildChallengeQueue(words, { mode: "session", limit: limit })
      : global.JP_PROGRESS.buildChallengeQueue(words, { mode: "all" });
    if (!queue.length) {
      toast("此分類目前沒有單字。");
      return;
    }

    var SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition || null;
    var totalCards = queue.length;
    var idx = 0;
    var correctCount = 0;
    var wrongCount = 0;
    var answeredCount = 0;
    var missedItems = [];
    var activeRec = null;
    var recToken = 0;
    var showFallbackInput = !SpeechRec;

    var cardState = {
      status: "idle", // "idle" | "listening" | "wrong_retry" | "correct" | "wrong"
      transcript: "",
      errorMsg: "",
      retried: false
    };

    var modalBackOpts = typeof onBack === "function"
      ? {
          onBack: function () {
            stopRecognition();
            if (typeof onRefresh === "function") onRefresh();
            onBack();
          },
          backLabel: "← 返回上層"
        }
      : null;

    function playWord(item) {
      if (!item) return;
      global.JP_AUDIO.play({ id: "vc_vw_" + item.id, audioPath: item.audioPath, text: item.reading || item.word });
    }

    function playPhrase(item) {
      if (!item || !item.phraseJa) return;
      global.JP_AUDIO.play({ id: "vc_vp_" + item.id, audioPath: item.phraseAudioPath, text: item.phraseJa });
    }

    function stopRecognition() {
      recToken++;
      if (activeRec) {
        try {
          activeRec.onresult = null;
          activeRec.onerror = null;
          activeRec.onend = null;
          activeRec.abort();
        } catch (_e) {}
        activeRec = null;
      }
    }

    function finalizeCard(item, isCorrect, spokenText) {
      stopRecognition();
      cardState.status = isCorrect ? "correct" : "wrong";
      if (spokenText) cardState.transcript = spokenText;
      cardState.errorMsg = "";
      answeredCount++;
      if (isCorrect) {
        correctCount++;
        global.JP_PROGRESS.recordChallengeReview(item.id, cardState.retried ? "hard" : "mastered");
      } else {
        wrongCount++;
        missedItems.push(item);
        global.JP_PROGRESS.recordChallengeReview(item.id, "again");
      }
      renderCard();
      if (appState.nbChallengeAutoPlay) {
        playWord(item);
      }
    }

    function showSummary() {
      stopRecognition();
      var accuracy = totalCards > 0 ? Math.round((correctCount / totalCards) * 100) : 0;
      var savedStats = global.JP_PROGRESS.recordChallengeVoiceSession({
        subId: sub.id,
        title: sub.nameZh,
        ok: correctCount,
        total: totalCards
      });
      if (typeof onRefresh === "function") onRefresh();
      var subStats = savedStats && savedStats.sub ? savedStats.sub : null;
      var hanko = accuracy >= 90 ? "優" : (accuracy >= 70 ? "良" : "練");

      var body = [];
      body.push('<div class="vc-summary-box">');
      body.push('<div class="vc-summary-hanko">' + hanko + '</div>');
      body.push('<div class="vc-summary-title">語音挑戰完成・正確率 ' + accuracy + '%</div>');
      body.push('<div class="vc-summary-grid">');
      body.push('<div class="vc-stat-tile"><div class="vc-stat-val is-matcha">' + correctCount + '</div><div class="vc-stat-lbl">語音答對</div></div>');
      body.push('<div class="vc-stat-tile"><div class="vc-stat-val is-vermilion">' + wrongCount + '</div><div class="vc-stat-lbl">答錯 / 跳過</div></div>');
      body.push('<div class="vc-stat-tile"><div class="vc-stat-val is-indigo">' + (subStats && subStats.accuracy !== null ? (subStats.accuracy + '%') : (accuracy + '%')) + '</div><div class="vc-stat-lbl">本類累計正確率</div></div>');
      body.push('</div>');

      if (subStats && subStats.bestAccuracy !== null) {
        body.push('<div class="vc-voice-hist-note">本類已挑戰 ' + subStats.sessions + ' 回合・累計 ' + subStats.ok + '/' + subStats.total + ' 題・最佳 ' + subStats.bestAccuracy + '%</div>');
      }

      if (missedItems.length > 0) {
        body.push('<div class="vc-voice-missed">');
        body.push('<div class="vc-voice-missed-title">本回合答錯單字複習（' + missedItems.length + ' 字）</div>');
        body.push('<div class="vc-voice-missed-list">');
        missedItems.forEach(function (w) {
          body.push(
            '<div class="vc-voice-missed-row">' +
            '<div><div class="vc-voice-missed-ja jp-text">' + renderRuby(w.ruby) + '</div><div class="vc-voice-missed-sub">' + esc(w.reading) + '・' + esc(w.meaning) + '</div></div>' +
            '<button type="button" class="speak-btn js-vcv-miss-speak" data-id="' + esc(w.id) + '" title="朗讀單字">' + speakSvg() + '</button>' +
            '</div>'
          );
        });
        body.push('</div></div>');
      }

      body.push('<div class="vc-launch-actions">');
      body.push('<button type="button" class="btn btn-primary js-vcv-again" style="width:100%;">再挑戰 ' + Math.min(20, words.length) + ' 張</button>');
      if (typeof onBack === "function") {
        body.push('<button type="button" class="btn js-vcv-back" style="width:100%;">← 返回上層（挑戰設定）</button>');
      }
      body.push('<button type="button" class="btn btn-sm js-vcv-close" style="width:100%;">關閉</button>');
      body.push('</div></div>');

      openModal(sub.nameZh + "・語音結算", body.join(""), function (box) {
        box.querySelectorAll(".js-vcv-miss-speak").forEach(function (b) {
          b.addEventListener("click", function () {
            var item = missedItems.find(function (x) { return x.id === b.getAttribute("data-id"); });
            if (item) playWord(item);
          });
        });
        box.querySelector(".js-vcv-again").addEventListener("click", function () {
          openChallengeVoiceFlashcards(sub, words, onRefresh, onBack, { limit: limit });
        });
        var backBtn = box.querySelector(".js-vcv-back");
        if (backBtn && typeof onBack === "function") {
          backBtn.addEventListener("click", onBack);
        }
        box.querySelector(".js-vcv-close").addEventListener("click", closeModal);
      }, modalBackOpts);
    }

    function renderCard() {
      if (idx >= totalCards) {
        showSummary();
        return;
      }
      var item = queue[idx];
      var rec = global.JP_PROGRESS.getChallengeRecord(item.id);
      var starred = !!(rec && rec.starred);
      var liveAcc = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : null;
      var title = sub.nameZh + "・語音挑戰（" + (idx + 1) + " / " + totalCards + "）";

      var body = [];
      body.push('<div class="vc-fc-topbar">');
      body.push('<div class="vc-fc-modes">');
      body.push('<span class="vc-mini-chip is-active">語音說日文</span>');
      body.push('<span class="vc-voice-live-acc">' + (liveAcc !== null ? ('正確率 ' + liveAcc + '%（' + correctCount + '/' + answeredCount + '）') : ('精選 ' + totalCards + ' 張')) + '</span>');
      body.push('</div>');
      body.push('<div class="vc-fc-tools">');
      body.push('<button type="button" class="vc-mini-chip js-vcv-auto' + (appState.nbChallengeAutoPlay ? " is-active" : "") + '">自動播音 ' + (appState.nbChallengeAutoPlay ? "ON" : "OFF") + '</button>');
      body.push('<button type="button" class="vc-star-btn js-vcv-star' + (starred ? " is-starred" : "") + '" title="' + (starred ? "取消星號" : "標記星號重點") + '">' + STAR_SVG + '</button>');
      body.push('</div></div>');

      // Card Front (Chinese Prompt)
      body.push('<div class="vc-fc-stage">');
      body.push('<div class="vc-fc-meta"><span class="tag-pill level-' + esc(item.level) + '">' + esc(item.level) + '</span><span class="tag-pill">' + esc(item.pos) + '</span></div>');
      body.push('<div class="vc-fc-meaning-front">' + esc(item.meaning) + '</div>');
      if (cardState.status !== "correct" && cardState.status !== "wrong") {
        body.push('<div class="vc-fc-hint">請點擊下方麥克風，用日文說出這個單字</div>');
      }
      body.push('</div>');

      if (cardState.status === "idle" || cardState.status === "listening" || cardState.status === "wrong_retry") {
        body.push('<div class="vc-voice-panel">');
        if (SpeechRec) {
          var isListening = cardState.status === "listening";
          body.push(
            '<button type="button" class="vc-voice-mic-btn js-vcv-mic' + (isListening ? " is-listening" : "") + '">' +
            '<span class="vc-voice-mic-icon">' + (isListening ? STOP_SVG : MIC_SVG) + '</span>' +
            '<span class="js-vcv-mic-label">' + (isListening ? "聆聽中… 請說出日文（點擊停止）" : (cardState.status === "wrong_retry" ? "再唸一次日文" : "點擊開始語音輸入日文")) + '</span>' +
            '</button>'
          );
        } else {
          body.push('<div class="vc-voice-warn">目前瀏覽器不支援日語語音辨識（iPhone／iPad 請改用 Safari；電腦／Android 請使用 Chrome 或 Edge），您也可直接用下方日文鍵盤作答。</div>');
        }

        body.push('<div class="vc-voice-transcript' + (cardState.status === "wrong_retry" ? " is-mismatch" : "") + '" id="vc-voice-live-text">');
        if (cardState.status === "listening") {
          body.push(cardState.transcript ? ('辨識中：「<strong class="jp-text">' + esc(cardState.transcript) + '</strong>」') : '正在聆聽日文發音…');
        } else if (cardState.status === "wrong_retry") {
          body.push('辨識結果：「<strong class="jp-text">' + esc(cardState.transcript) + '</strong>」尚未吻合，可再唸一次或查看解答');
        } else if (cardState.errorMsg) {
          body.push('<span class="vc-voice-err">' + esc(cardState.errorMsg) + '</span>');
        } else {
          body.push('等待語音輸入（辨識語言：日文 ja-JP）');
        }
        body.push('</div>');

        if (cardState.status === "wrong_retry") {
          body.push('<div class="vc-voice-retry-actions">');
          body.push('<button type="button" class="btn btn-sm btn-vermilion js-vcv-giveup">查看解答（計為答錯）</button>');
          body.push('<button type="button" class="btn btn-sm js-vcv-override">辨識誤差，算我答對</button>');
          body.push('</div>');
        } else if (cardState.status === "idle") {
          body.push('<div class="vc-voice-sub-actions">');
          body.push('<button type="button" class="btn btn-sm js-vcv-giveup">不會／看解答（計為答錯）</button>');
          if (SpeechRec) {
            body.push('<button type="button" class="btn btn-sm js-vcv-toggle-input">' + (showFallbackInput ? "隱藏鍵盤輸入" : "改用鍵盤輸入") + '</button>');
          }
          body.push('</div>');
        }

        if (showFallbackInput && cardState.status !== "listening") {
          body.push(
            '<form class="vc-voice-fallback-form js-vcv-form">' +
            '<input type="text" class="vc-voice-input js-vcv-input" placeholder="輸入日文（假名或漢字皆可）" autocomplete="off" autocapitalize="off" spellcheck="false">' +
            '<button type="submit" class="btn btn-primary btn-sm">送出核對</button>' +
            '</form>'
          );
        }
        body.push('</div>');
      } else {
        // Result + Card Back
        var isOk = cardState.status === "correct";
        body.push(
          '<div class="vc-voice-result-banner ' + (isOk ? "is-ok" : "is-ng") + '">' +
          '<strong>' + (isOk ? "回答正確！" : "本題答錯") + '</strong>' +
          (cardState.transcript ? ('<span class="jp-text">（辨識：' + esc(cardState.transcript) + '）</span>') : '') +
          '</div>'
        );

        body.push('<div class="vc-fc-back">');
        body.push('<div class="vc-fc-ans-row">');
        body.push('<div>');
        body.push('<div class="vc-fc-ans-ja jp-text">' + renderRuby(item.ruby) + '</div>');
        body.push('<div class="vc-fc-ans-reading">讀音：' + esc(item.reading) + '</div>');
        body.push('<div class="vc-fc-ans-zh">' + esc(item.meaning) + '</div>');
        body.push('</div>');
        body.push('<button type="button" class="speak-btn js-vcv-speak-word" title="朗讀單字">' + speakSvg() + '</button>');
        body.push('</div>');

        if (item.phraseRuby) {
          body.push('<div class="vc-phrase-box">');
          body.push('<div class="vc-phrase-head"><span class="vc-phrase-label">實用搭配・短句</span><button type="button" class="speak-btn js-vcv-speak-phrase" title="朗讀搭配短句">' + speakSvg() + '<span>唸短句</span></button></div>');
          body.push('<div class="vc-phrase-ja jp-text">' + renderRuby(item.phraseRuby) + '</div>');
          body.push('<div class="vc-phrase-zh">' + esc(item.phraseZh) + '</div>');
          body.push('</div>');
        }
        body.push('</div>');

        body.push('<button type="button" class="btn btn-primary js-vcv-next" style="width:100%;margin-top:12px;">' + (idx + 1 < totalCards ? "下一題 →" : "查看本回正確率結算") + '</button>');
      }

      openModal(title, body.join(""), function (box) {
        box.querySelector(".js-vcv-auto").addEventListener("click", function () {
          appState.nbChallengeAutoPlay = !appState.nbChallengeAutoPlay;
          renderCard();
        });

        box.querySelector(".js-vcv-star").addEventListener("click", function () {
          var nowStar = global.JP_PROGRESS.toggleChallengeStar(item.id);
          toast(nowStar ? "已加入星號重點" : "已取消星號標記");
          renderCard();
        });

        var micBtn = box.querySelector(".js-vcv-mic");
        if (micBtn && SpeechRec) {
          var setListeningUi = function (listening, statusHtml) {
            micBtn.classList.toggle("is-listening", listening);
            var iconEl = micBtn.querySelector(".vc-voice-mic-icon");
            if (iconEl) iconEl.innerHTML = listening ? STOP_SVG : MIC_SVG;
            var lblEl = micBtn.querySelector(".js-vcv-mic-label");
            if (lblEl) {
              lblEl.textContent = listening
                ? "聆聽中… 請說出日文（點擊停止）"
                : (cardState.status === "wrong_retry" ? "再唸一次日文" : "點擊開始語音輸入日文");
            }
            var liveEl = document.getElementById("vc-voice-live-text");
            if (liveEl && typeof statusHtml === "string") {
              liveEl.classList.remove("is-mismatch");
              liveEl.innerHTML = statusHtml;
            }
          };

          micBtn.addEventListener("click", function () {
            if (cardState.status === "listening") {
              if (activeRec && cardState.transcript) {
                try { activeRec.stop(); } catch (_e) { stopRecognition(); }
                return;
              }
              stopRecognition();
              cardState.status = cardState.retried ? "wrong_retry" : "idle";
              renderCard();
              return;
            }

            if (global.JP_AUDIO) global.JP_AUDIO.stop();
            if (global.JP_RECORDER) {
              global.JP_RECORDER.stopRecording();
              global.JP_RECORDER.stopPlayback();
            }
            stopRecognition();

            var myToken = ++recToken;
            var sr = new SpeechRec();
            sr.lang = "ja-JP";
            sr.interimResults = true;
            sr.maxAlternatives = 5;
            sr.continuous = false;
            activeRec = sr;
            cardState.status = "listening";
            cardState.transcript = "";
            cardState.errorMsg = "";

            sr.onstart = function () {
              if (myToken !== recToken) return;
              setListeningUi(true, "正在開啟麥克風…");
            };

            sr.onaudiostart = function () {
              if (myToken !== recToken) return;
              setListeningUi(true, "麥克風已開啟，請說出日文…");
            };

            sr.onresult = function (ev) {
              if (myToken !== recToken) return;
              var res = ev.results[ev.results.length - 1];
              if (!res) return;
              var alts = [];
              for (var k = 0; k < res.length; k++) {
                if (res[k] && res[k].transcript) alts.push(res[k].transcript);
              }
              var primary = alts[0] || "";
              cardState.transcript = primary;
              if (!res.isFinal) {
                setListeningUi(true, '辨識中：「<strong class="jp-text">' + esc(primary) + '</strong>」');
                return;
              }
              stopRecognition();
              if (isJaSpeechMatch(alts, item)) {
                finalizeCard(item, true, primary);
              } else {
                cardState.status = "wrong_retry";
                cardState.retried = true;
                cardState.errorMsg = "";
                renderCard();
              }
            };

            sr.onerror = function (ev) {
              if (myToken !== recToken) return;
              var code = ev && ev.error ? ev.error : "unknown";
              activeRec = null;
              if (code === "aborted") return;
              var msg = "語音辨識發生錯誤（" + code + "），請再試一次。";
              if (code === "not-allowed" || code === "service-not-allowed") {
                msg = "麥克風權限被拒絕（" + code + "），請點網址列左側圖示允許麥克風後重整頁面再試。";
              } else if (code === "no-speech") {
                msg = "未偵測到語音（no-speech），請靠近麥克風再唸一次。";
              } else if (code === "audio-capture") {
                msg = "找不到或無法存取麥克風裝置（audio-capture），請檢查系統麥克風設定。";
              } else if (code === "network") {
                msg = "語音辨識連線異常（network），請確認網路連線或改用鍵盤輸入。";
              } else if (code === "language-not-supported") {
                msg = "此瀏覽器環境不支援日語（ja-JP）語音辨識，請改用鍵盤輸入。";
              }
              cardState.status = cardState.retried && cardState.transcript ? "wrong_retry" : "idle";
              cardState.errorMsg = msg;
              renderCard();
            };

            sr.onend = function () {
              if (myToken !== recToken) return;
              activeRec = null;
              if (cardState.status === "listening") {
                if (cardState.transcript) {
                  if (isJaSpeechMatch([cardState.transcript], item)) {
                    finalizeCard(item, true, cardState.transcript);
                    return;
                  }
                  cardState.status = "wrong_retry";
                  cardState.retried = true;
                  renderCard();
                  return;
                }
                cardState.status = cardState.retried ? "wrong_retry" : "idle";
                if (!cardState.errorMsg) {
                  cardState.errorMsg = "未偵測到語音，請再點擊麥克風唸一次。";
                }
                renderCard();
              }
            };

            try {
              sr.start();
              setListeningUi(true, "正在開啟麥克風，請準備說出日文…");
            } catch (err) {
              activeRec = null;
              cardState.status = "idle";
              var errInfo = err && (err.name || err.message) ? ("（" + (err.name || err.message) + "）") : "";
              cardState.errorMsg = "無法啟動語音辨識" + errInfo + "，請確認瀏覽器麥克風權限。";
              renderCard();
            }
          });
        }

        var giveUpBtn = box.querySelector(".js-vcv-giveup");
        if (giveUpBtn) {
          giveUpBtn.addEventListener("click", function () {
            finalizeCard(item, false, cardState.transcript);
          });
        }

        var overrideBtn = box.querySelector(".js-vcv-override");
        if (overrideBtn) {
          overrideBtn.addEventListener("click", function () {
            finalizeCard(item, true, cardState.transcript || item.word);
          });
        }

        var toggleInputBtn = box.querySelector(".js-vcv-toggle-input");
        if (toggleInputBtn) {
          toggleInputBtn.addEventListener("click", function () {
            showFallbackInput = !showFallbackInput;
            renderCard();
          });
        }

        var form = box.querySelector(".js-vcv-form");
        if (form) {
          form.addEventListener("submit", function (ev) {
            ev.preventDefault();
            var inp = form.querySelector(".js-vcv-input");
            var val = inp ? inp.value.trim() : "";
            if (!val) { toast("請輸入日文單字"); return; }
            if (isJaSpeechMatch([val], item)) {
              finalizeCard(item, true, val);
            } else {
              cardState.transcript = val;
              cardState.status = "wrong_retry";
              cardState.retried = true;
              renderCard();
            }
          });
        }

        var sw = box.querySelector(".js-vcv-speak-word");
        if (sw) sw.addEventListener("click", function () { playWord(item); });
        var sp = box.querySelector(".js-vcv-speak-phrase");
        if (sp) sp.addEventListener("click", function () { playPhrase(item); });

        var nextBtn = box.querySelector(".js-vcv-next");
        if (nextBtn) {
          nextBtn.addEventListener("click", function () {
            idx++;
            cardState = { status: "idle", transcript: "", errorMsg: "", retried: false };
            renderCard();
          });
        }

        return function () {
          stopRecognition();
        };
      }, modalBackOpts);
    }

    renderCard();
  }

  function openChallengeFlashcards(sessionTitle, initialQueue, onRefresh, onReplayLaunch) {
    var queue = initialQueue.slice();
    var totalUnique = queue.length;
    var doneMap = {};
    var doneCount = 0;
    var masteredCount = 0;
    var hardCount = 0;
    var againCount = 0;
    var revealed = false;
    var modalBackOpts = typeof onReplayLaunch === "function"
      ? {
          onBack: function () {
            if (typeof onRefresh === "function") onRefresh();
            onReplayLaunch();
          },
          backLabel: "← 返回上層"
        }
      : null;

    function playWord(item) {
      if (!item) return;
      global.JP_AUDIO.play({ id: "vc_w_" + item.id, audioPath: item.audioPath, text: item.reading || item.word });
    }

    function playPhrase(item) {
      if (!item || !item.phraseJa) return;
      global.JP_AUDIO.play({ id: "vc_p_" + item.id, audioPath: item.phraseAudioPath, text: item.phraseJa });
    }

    function showSummary() {
      if (typeof onRefresh === "function") onRefresh();
      var body =
        '<div class="vc-summary-box">' +
        '<div class="vc-summary-hanko">完</div>' +
        '<div class="vc-summary-title">本回合挑戰完成！</div>' +
        '<div class="vc-summary-grid">' +
        '<div class="vc-stat-tile"><div class="vc-stat-val is-matcha">' + masteredCount + '</div><div class="vc-stat-lbl">已熟記</div></div>' +
        '<div class="vc-stat-tile"><div class="vc-stat-val is-indigo">' + hardCount + '</div><div class="vc-stat-lbl">有點印象</div></div>' +
        '<div class="vc-stat-tile"><div class="vc-stat-val is-vermilion">' + againCount + '</div><div class="vc-stat-lbl">重練次數</div></div>' +
        '</div>' +
        '<div class="vc-launch-actions">' +
        (typeof onReplayLaunch === "function" ? '<button type="button" class="btn btn-primary js-vc-again" style="width:100%;">← 返回上層（挑戰設定）</button>' : '') +
        '<button type="button" class="btn js-vc-close" style="width:100%;">關閉並返回分類列表</button>' +
        '</div></div>';

      openModal(sessionTitle + "・結算", body, function (box) {
        var ag = box.querySelector(".js-vc-again");
        if (ag) ag.addEventListener("click", onReplayLaunch);
        box.querySelector(".js-vc-close").addEventListener("click", closeModal);
      }, modalBackOpts);
    }

    function showCard(autoSpeak) {
      if (!queue.length) {
        showSummary();
        return;
      }
      var item = queue[0];
      var mode = appState.nbChallengeMode === "voice" ? "zh2ja" : appState.nbChallengeMode;
      var rec = global.JP_PROGRESS.getChallengeRecord(item.id);
      var starred = !!(rec && rec.starred);
      var retryPending = Math.max(0, queue.length - (totalUnique - doneCount));

      var title = sessionTitle + "（" + Math.min(doneCount + 1, totalUnique) + " / " + totalUnique + "）";

      var body = [];
      body.push('<div class="vc-fc-topbar">');
      body.push('<div class="vc-fc-modes">');
      [
        { k: "ja2zh", lbl: "日→中" },
        { k: "zh2ja", lbl: "中→日" },
        { k: "audio", lbl: "聽音" }
      ].forEach(function (m) {
        body.push('<button type="button" class="vc-mini-chip js-vcfc-mode' + (mode === m.k ? " is-active" : "") + '" data-mode="' + m.k + '">' + m.lbl + '</button>');
      });
      body.push('</div>');
      body.push('<div class="vc-fc-tools">');
      body.push('<button type="button" class="vc-mini-chip js-vcfc-auto' + (appState.nbChallengeAutoPlay ? " is-active" : "") + '">自動播音 ' + (appState.nbChallengeAutoPlay ? "ON" : "OFF") + '</button>');
      body.push('<button type="button" class="vc-star-btn js-vcfc-star' + (starred ? " is-starred" : "") + '" title="' + (starred ? "取消星號" : "標記星號重點") + '">' + STAR_SVG + '</button>');
      body.push('</div></div>');

      if (retryPending > 0) {
        body.push('<div class="vc-retry-note">本回合尚有 ' + retryPending + ' 張不熟單字將再次出現</div>');
      }

      // Card Front
      body.push('<div class="vc-fc-stage' + (revealed ? " is-revealed" : "") + '">');
      if (mode === "ja2zh") {
        body.push('<div class="vc-fc-meta"><span class="tag-pill level-' + esc(item.level) + '">' + esc(item.level) + '</span><span class="tag-pill">' + esc(item.pos) + '</span></div>');
        body.push('<div class="vc-fc-word jp-text">' + renderRuby(item.ruby) + '</div>');
        body.push('<button type="button" class="speak-btn js-vcfc-speak-word">' + speakSvg() + '<span>朗讀單字</span></button>');
      } else if (mode === "zh2ja") {
        body.push('<div class="vc-fc-meta"><span class="tag-pill level-' + esc(item.level) + '">' + esc(item.level) + '</span><span class="tag-pill">' + esc(item.pos) + '</span></div>');
        body.push('<div class="vc-fc-meaning-front">' + esc(item.meaning) + '</div>');
        body.push('<div class="vc-fc-hint">先在心中回想日文與讀音，再翻面核對</div>');
      } else {
        body.push('<div class="vc-fc-meta"><span class="tag-pill level-' + esc(item.level) + '">' + esc(item.level) + '</span><span class="tag-pill">聽音辨字</span></div>');
        body.push('<div style="margin:18px 0;"><button type="button" class="btn btn-primary js-vcfc-speak-word" style="min-width:180px;">' + speakSvg() + '<span style="margin-left:6px;">再聽一次發音</span></button></div>');
        body.push('<div class="vc-fc-hint">聽完發音回想字形與意思，再點擊翻面</div>');
      }
      body.push('</div>');

      // Card Back or Flip Trigger
      if (!revealed) {
        body.push('<button type="button" class="btn btn-primary js-vcfc-flip" style="width:100%;margin-top:12px;">翻面查看解答與搭配短句</button>');
      } else {
        body.push('<div class="vc-fc-back">');
        body.push('<div class="vc-fc-ans-row">');
        body.push('<div>');
        if (mode !== "ja2zh") {
          body.push('<div class="vc-fc-ans-ja jp-text">' + renderRuby(item.ruby) + '</div>');
        }
        body.push('<div class="vc-fc-ans-reading">讀音：' + esc(item.reading) + '</div>');
        body.push('<div class="vc-fc-ans-zh">' + esc(item.meaning) + '</div>');
        body.push('</div>');
        body.push('<button type="button" class="speak-btn js-vcfc-speak-word-back" title="朗讀單字">' + speakSvg() + '</button>');
        body.push('</div>');

        if (item.phraseRuby) {
          body.push('<div class="vc-phrase-box">');
          body.push('<div class="vc-phrase-head"><span class="vc-phrase-label">實用搭配・短句</span><button type="button" class="speak-btn js-vcfc-speak-phrase" title="朗讀搭配短句">' + speakSvg() + '<span>唸短句</span></button></div>');
          body.push('<div class="vc-phrase-ja jp-text">' + renderRuby(item.phraseRuby) + '</div>');
          body.push('<div class="vc-phrase-zh">' + esc(item.phraseZh) + '</div>');
          body.push('</div>');
        }
        body.push('</div>');

        body.push('<div class="vc-rate-grid">');
        body.push('<button type="button" class="vc-rate-btn is-again js-vcfc-rate" data-rate="again"><span class="vc-rate-main">不熟</span><span class="vc-rate-sub">本回重出</span></button>');
        body.push('<button type="button" class="vc-rate-btn is-hard js-vcfc-rate" data-rate="hard"><span class="vc-rate-main">有印象</span><span class="vc-rate-sub">1–3 天後</span></button>');
        body.push('<button type="button" class="vc-rate-btn is-mastered js-vcfc-rate" data-rate="mastered"><span class="vc-rate-main">已熟記</span><span class="vc-rate-sub">計入進度</span></button>');
        body.push('</div>');
      }

      openModal(title, body.join(""), function (box) {
        box.querySelectorAll(".js-vcfc-mode").forEach(function (b) {
          b.addEventListener("click", function () {
            appState.nbChallengeMode = b.getAttribute("data-mode");
            revealed = false;
            showCard(true);
          });
        });

        box.querySelector(".js-vcfc-auto").addEventListener("click", function () {
          appState.nbChallengeAutoPlay = !appState.nbChallengeAutoPlay;
          showCard(false);
        });

        box.querySelector(".js-vcfc-star").addEventListener("click", function () {
          var nowStar = global.JP_PROGRESS.toggleChallengeStar(item.id);
          toast(nowStar ? "已加入星號重點" : "已取消星號標記");
          showCard(false);
        });

        var sw = box.querySelector(".js-vcfc-speak-word");
        if (sw) sw.addEventListener("click", function () { playWord(item); });
        var swb = box.querySelector(".js-vcfc-speak-word-back");
        if (swb) swb.addEventListener("click", function () { playWord(item); });
        var sp = box.querySelector(".js-vcfc-speak-phrase");
        if (sp) sp.addEventListener("click", function () { playPhrase(item); });

        var flipBtn = box.querySelector(".js-vcfc-flip");
        if (flipBtn) {
          flipBtn.addEventListener("click", function () {
            revealed = true;
            showCard(false);
            if (appState.nbChallengeAutoPlay && mode === "zh2ja") {
              playWord(item);
            }
          });
        }

        box.querySelectorAll(".js-vcfc-rate").forEach(function (b) {
          b.addEventListener("click", function () {
            var rate = b.getAttribute("data-rate");
            global.JP_PROGRESS.recordChallengeReview(item.id, rate);
            queue.shift();
            if (rate === "again") {
              againCount++;
              // Re-insert 2-3 cards later so user actively recalls it again
              var insertAt = Math.min(queue.length, 3);
              queue.splice(insertAt, 0, item);
            } else {
              if (!doneMap[item.id]) {
                doneMap[item.id] = true;
                doneCount++;
              }
              if (rate === "mastered") masteredCount++;
              else hardCount++;
            }
            revealed = false;
            showCard(true);
          });
        });

        if (autoSpeak && appState.nbChallengeAutoPlay && (mode === "ja2zh" || mode === "audio")) {
          playWord(item);
        }
      }, modalBackOpts);
    }

    showCard(true);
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
    html.push('<div><h2 class="section-heading" style="margin:0;">多週錯題自動回流複習</h2><p class="section-sub" style="margin:2px 0 0;">答錯的原題會依「1 天 → 3 天 → 1 週 → 2 週 → 4 週」自動再現。</p></div>');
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

    html.push('<div class="compact-entry-grid is-single">');
    html.push(buildCompactEntryBtnHtml({
      cls: "js-open-upcoming-mistakes",
      iconSvg: SCHEDULE_SVG,
      title: "未來 4 週回流排程預告",
      sub: upcoming.length ? "查看即將到期題目或提前複習" : "目前未來 4 週尚無排程錯題",
      badge: upcoming.length + " 題",
      accent: "yamabuki"
    }));
    html.push('</div>');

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
    var upBtn = main.querySelector(".js-open-upcoming-mistakes");
    if (upBtn) {
      upBtn.addEventListener("click", function () {
        var body = !upcoming.length
          ? '<p class="section-sub" style="margin:0;">目前未來 4 週尚無排程錯題。</p>'
          : '<div class="card-stack">' + upcoming.map(function (m) {
              return (
                '<div class="study-card" style="padding:10px 14px;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
                '<div><strong>' + esc(m.nextDueDate) + '</strong> ・ <span class="tag-pill">' + esc(global.JP_PROGRESS.getStageLabel(m.stage)) + '</span> <span>' + esc(m.promptPreview || m.itemId) + '</span></div>' +
                '<button type="button" class="btn btn-sm js-modal-run-mistake" data-key="' + esc(m.key) + '">提前練習</button>' +
                '</div>'
              );
            }).join("") + '</div>';
        openModal("未來 4 週回流排程預告（" + upcoming.length + " 題）", body, function (box) {
          box.querySelectorAll(".js-modal-run-mistake").forEach(function (btn) {
            btn.addEventListener("click", function () {
              var key = btn.getAttribute("data-key");
              var found = upcoming.find(function (m) { return m.key === key; });
              if (found) startMistakeRecallSession([found]);
            });
          });
        });
      });
    }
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

      loadLessonByDate(m.lessonDate).then(function (rawLesson) {
        var targetDiff = m.difficulty || global.JP_PROGRESS.getPrefs().difficulty || "intermediate";
        var lesson = resolveLessonTier(rawLesson, targetDiff);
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

          var matchCtx = buildMatchReviewContext(lesson, targetDiff);

          if (m.section === "reading") {
            var rq = (lesson.reading && lesson.reading.questions || []).find(function (q) { return q.id === m.itemId; });
            if (rq) {
              var prefs = global.JP_PROGRESS.getPrefs();
              global.JP_QUIZ.mountChoiceCard(slot, {
                badge: "閱讀原題",
                level: rq.level,
                promptHtml: esc(rq.promptZh),
                options: rq.options,
                answer: rq.answer,
                bilingual: rq.optionsJa ? {
                  promptJa: rq.promptJa,
                  promptRuby: rq.promptRuby,
                  optionsJa: rq.optionsJa,
                  optionsRuby: rq.optionsRuby,
                  answerJa: rq.answerJa,
                  defaultLang: prefs.compLang || "ja"
                } : null,
                explanation: rq.explanation,
                onResult: doneCb
              });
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
            if (ex) { mountExercise(slot, ex, pos + 1, matchCtx, doneCb); return; }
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
  // Tab 5: Multi-User Profile Manager, Records & JSON Backup
  // -------------------------------------------------------------------------
  function renderProfileTab(main) {
    var profiles = global.JP_STORAGE.listProfiles();
    var active = global.JP_STORAGE.getActiveProfile();
    var stats = global.JP_PROGRESS.getDashboardStats();

    function pct(obj) {
      return obj && obj.total > 0 ? Math.round((obj.ok / obj.total) * 100) + "%（" + obj.ok + "/" + obj.total + "）" : "尚無作答";
    }

    var html = [];
    html.push('<section class="paper-sheet">');
    html.push('<h2 class="section-heading">使用者切換與管理</h2>');
    html.push('<p class="section-sub">每位使用者的學習進度、難易度偏好、月曆印章、收藏夾與錯題排程均獨立儲存。</p>');
    html.push('<div class="card-stack" style="margin-bottom:14px;">');
    profiles.forEach(function (p) {
      var isAct = p.id === active.id;
      html.push('<div class="study-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;' + (isAct ? "border-color:var(--indigo);background:var(--indigo-tint);" : "") + '">');
      html.push('<div class="shadow-group"><span class="hanko-stamp ' + (isAct ? "" : "is-indigo") + '">' + esc(p.seal) + '</span><div><strong>' + esc(p.name) + '</strong>' + (isAct ? ' <span class="tag-pill tier-core">使用中</span>' : '') + '<div style="font-size:13px;color:var(--ink-muted);">目標等級：' + esc(p.targetLevel || "N4") + '</div></div></div>');
      html.push('<div class="shadow-group">');
      if (!isAct) html.push('<button type="button" class="btn btn-primary btn-sm js-switch-prof" data-pid="' + esc(p.id) + '">切換</button>');
      if (profiles.length > 1) html.push('<button type="button" class="btn btn-sm js-del-prof" data-pid="' + esc(p.id) + '">刪除</button>');
      html.push('</div></div>');
    });
    html.push('</div>');

    html.push('<div style="padding-top:12px;border-top:1px dashed var(--line);">');
    html.push('<strong style="font-size:15px;">新增使用者</strong>');
    html.push('<div class="shadow-group" style="margin-top:8px;">');
    html.push('<input type="text" id="new-prof-name" class="text-input" style="max-width:180px;" placeholder="輸入暱稱（例：媽媽）">');
    html.push('<select id="new-prof-seal" class="tool-btn">');
    global.JP_STORAGE.DEFAULT_SEALS.forEach(function (s) { html.push('<option value="' + s + '">印章：' + s + '</option>'); });
    html.push('</select>');
    html.push('<select id="new-prof-level" class="tool-btn"><option value="N5">目標 N5</option><option value="N4" selected>目標 N4</option><option value="N3">目標 N3</option></select>');
    html.push('<button type="button" class="btn btn-primary btn-sm js-add-prof">新增並切換</button>');
    html.push('</div></div>');
    html.push('</section>');

    html.push('<div class="stat-strip">');
    html.push('<div class="stat-tile"><div class="stat-val">' + stats.streak + '</div><div class="stat-lbl">連續學習天數</div></div>');
    html.push('<div class="stat-tile"><div class="stat-val">' + stats.completedCount + '</div><div class="stat-lbl">完成課數（補課 ' + stats.makeupCount + '・超前 ' + (stats.advanceCount || 0) + '）</div></div>');
    html.push('<div class="stat-tile"><div class="stat-val">' + stats.bookmarkedCount + '</div><div class="stat-lbl">收藏生字・文法</div></div>');
    html.push('<div class="stat-tile"><div class="stat-val" style="color:var(--matcha);">' + (stats.masteredMistakesCount || 0) + '</div><div class="stat-lbl">已掌握錯題數</div></div>');
    html.push('</div>');

    var totalAnswered =
      (stats.skillStats.reading.total || 0) +
      (stats.skillStats.listening.total || 0) +
      (stats.skillStats.writing.total || 0) +
      (stats.skillStats.exercise.total || 0);
    var totalOk =
      (stats.skillStats.reading.ok || 0) +
      (stats.skillStats.listening.ok || 0) +
      (stats.skillStats.writing.ok || 0) +
      (stats.skillStats.exercise.ok || 0);
    var overallPctBadge = totalAnswered > 0 ? Math.round((totalOk / totalAnswered) * 100) + "%" : "尚無";

    html.push('<div class="compact-entry-grid">');
    html.push(buildCompactEntryBtnHtml({
      cls: "js-open-skill-stats",
      iconSvg: CHART_SVG,
      title: "各項練習正確率",
      sub: totalAnswered > 0 ? ("累計作答 " + totalAnswered + " 題") : "開始測驗後自動統計",
      badge: overallPctBadge,
      accent: "indigo"
    }));
    html.push(buildCompactEntryBtnHtml({
      cls: "js-open-recent-logs",
      iconSvg: HISTORY_SVG,
      title: "近期學習紀錄",
      sub: stats.recentLogs.length ? ("最新：" + stats.recentLogs[0].date + " " + stats.recentLogs[0].section) : "尚無完課或複習紀錄",
      badge: stats.recentLogs.length + " 筆",
      accent: "matcha"
    }));
    html.push('</div>');

    html.push('<section class="paper-sheet"><h3 class="section-heading" style="font-size:19px;">跨裝置備份同步（目前使用者：' + esc(active.name) + '）</h3>');
    html.push('<p class="section-sub">可將目前使用者的所有紀錄、收藏與錯題排程匯出為 JSON 檔，於手機或另一台電腦匯入續學。</p>');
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
        if (!window.confirm("確定要刪除此使用者的所有本機紀錄與收藏嗎？")) return;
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

    var skillBtn = main.querySelector(".js-open-skill-stats");
    if (skillBtn) {
      skillBtn.addEventListener("click", function () {
        var body =
          '<div class="card-stack">' +
          '<div class="study-card" style="padding:12px 14px;display:flex;justify-content:space-between;"><span>短文閱讀理解</span><strong>' + pct(stats.skillStats.reading) + '</strong></div>' +
          '<div class="study-card" style="padding:12px 14px;display:flex;justify-content:space-between;"><span>互動聽力練習</span><strong>' + pct(stats.skillStats.listening) + '</strong></div>' +
          '<div class="study-card" style="padding:12px 14px;display:flex;justify-content:space-between;"><span>引導式寫作</span><strong>' + pct(stats.skillStats.writing) + '</strong></div>' +
          '<div class="study-card" style="padding:12px 14px;display:flex;justify-content:space-between;"><span>綜合闖關練習</span><strong>' + pct(stats.skillStats.exercise) + '</strong></div>' +
          '</div>';
        openModal("各項練習正確率", body);
      });
    }

    var logsBtn = main.querySelector(".js-open-recent-logs");
    if (logsBtn) {
      logsBtn.addEventListener("click", function () {
        var body = !stats.recentLogs.length
          ? '<p class="section-sub" style="margin:0;">尚未有完成紀錄，開始今日課程或錯題複習後將自動寫入。</p>'
          : '<div class="card-stack">' + stats.recentLogs.slice(0, 20).map(function (lg) {
              return '<div style="padding:8px 0;border-bottom:1px dashed var(--line);font-size:15px;display:flex;justify-content:space-between;gap:10px;"><span><strong>' + esc(lg.date) + '</strong> ・ ' + esc(lg.section) + '：' + esc(lg.detail || "") + '</span><span style="color:var(--ink-muted);font-size:13px;">' + esc(lg.lessonDate || "") + '</span></div>';
            }).join("") + '</div>';
        openModal("近期學習紀錄（共 " + stats.recentLogs.length + " 筆）", body);
      });
    }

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
            toast("已成功匯入個人紀錄與收藏！");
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
    document.getElementById("brand-home-btn").addEventListener("click", function () {
      appState.tab = "today";
      renderCurrentView();
    });

    document.getElementById("toggle-ruby-btn").addEventListener("click", function () {
      var cur = global.JP_PROGRESS.getPrefs().showRuby !== false;
      global.JP_PROGRESS.setPref("showRuby", !cur);
      syncHeaderUI();
    });

    var fontBtn = document.getElementById("cycle-font-btn");
    if (fontBtn) {
      fontBtn.addEventListener("click", function () {
        var cur = global.JP_PROGRESS.getPrefs().fontSize || "lg";
        var idx = FONT_SIZES.findIndex(function (f) { return f.key === cur; });
        var next = FONT_SIZES[(idx + 1) % FONT_SIZES.length];
        global.JP_PROGRESS.setPref("fontSize", next.key);
        syncHeaderUI();
        toast("字體大小已切換為「" + next.label + "」");
      });
    }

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

    // Keyboard arrow support for focused card pager
    document.addEventListener("keydown", function (ev) {
      if (!appState.activePagerCtl) return;
      var tag = (ev.target && ev.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (ev.key === "ArrowLeft") appState.activePagerCtl.prev();
      else if (ev.key === "ArrowRight") appState.activePagerCtl.next();
    });

    // Keep header rate badge synced when speed is switched inside quiz cards
    if (global.JP_AUDIO && typeof global.JP_AUDIO.subscribe === "function") {
      global.JP_AUDIO.subscribe(function (st) {
        var rb = document.getElementById("rate-state-badge");
        if (rb && st && typeof st.rate === "number") {
          rb.textContent = st.rate.toFixed(2).replace(/\.00$/, ".0").replace(/0$/, "") + "x";
        }
      });
    }

    // Re-render active recorder icons/strips on recorder state changes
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

  global.JP_APP = {
    renderCurrentView: renderCurrentView,
    safeHttpUrl: safeHttpUrl,
    resolveLessonTier: resolveLessonTier
  };
})(window);

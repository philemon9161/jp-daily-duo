/* ==========================================================================
   jp_daily_duo — Main Single-Page App Controller (window.JP_V2_APP)
   Learning Path Map, 2-Step Daily Briefing, Vocab Bank, Grammar Bank, SRS, Backup
   ========================================================================== */
(function (global) {
  "use strict";

  var WEEKDAY_ZH = ["週一", "週二", "週三", "週四", "週五", "週六", "週日"];

  var currentTab = "path";
  var activeLessonDate = null;
  var activeLesson = null;
  var vocabFilter = { q: "", level: "ALL", category: "ALL", verbsOnly: false };
  var grammarFilter = { q: "", level: "ALL", category: "ALL" };
  var srsState = { revealed: false, queue: [] };
  var playingLineId = null;

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderRuby(rubyStr, fallbackJa) {
    var src = rubyStr || fallbackJa || "";
    return esc(src).replace(/([^《》\s、。！？「」『』（）・]+)《([^《》]+)》/g, "<ruby>$1<rt>$2</rt></ruby>");
  }

  function toast(msg) {
    var box = document.getElementById("toast-container");
    if (!box) return;
    var el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2600);
  }

  function getIndex() {
    return global.JP_V2_INDEX || { version: "0", lessons: [], weeks: [], totalLessons: 0, totalVocab: 0, totalGrammar: 0 };
  }

  function getVocabBank() {
    return Array.isArray(global.JP_V2_VOCAB) ? global.JP_V2_VOCAB : [];
  }

  function getGrammarBank() {
    return Array.isArray(global.JP_V2_GRAMMAR) ? global.JP_V2_GRAMMAR : [];
  }

  function updateHud() {
    var prog = global.JP_V2_PROGRESS;
    var audio = global.JP_V2_AUDIO;
    var streakEl = document.getElementById("hud-streak");
    var xpEl = document.getElementById("hud-xp");
    var sfxBtn = document.getElementById("hud-sfx-btn");
    if (streakEl && prog) streakEl.textContent = String(prog.getStreak());
    if (xpEl && prog) xpEl.textContent = String(prog.getXp());
    if (sfxBtn && audio) sfxBtn.textContent = audio.isSfxEnabled() ? "🔊" : "🔇";

    var dueCount = prog ? prog.getDueSrsItems().length : 0;
    ["nav-srs-badge", "m-nav-srs-badge"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.textContent = String(dueCount);
      el.classList.toggle("is-hidden", dueCount === 0);
    });
  }

  function syncNavTabs() {
    document.querySelectorAll("[data-tab]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-tab") === currentTab);
    });
  }

  // Dynamic <script> loader (works on both file:// and GitHub Pages without CORS issues)
  function loadLessonScript(dateStr, scriptPath, onLoaded, onError) {
    global.JP_V2_LESSONS = global.JP_V2_LESSONS || {};
    if (global.JP_V2_LESSONS[dateStr]) {
      onLoaded(global.JP_V2_LESSONS[dateStr]);
      return;
    }
    var idx = getIndex();
    var script = document.createElement("script");
    script.src = scriptPath + "?v=" + encodeURIComponent(idx.version || "0");
    script.onload = function () {
      if (global.JP_V2_LESSONS && global.JP_V2_LESSONS[dateStr]) {
        onLoaded(global.JP_V2_LESSONS[dateStr]);
      } else {
        onError("課程檔案載入異常：" + dateStr);
      }
    };
    script.onerror = function () {
      onError("找不到課程資料檔：" + scriptPath);
    };
    document.body.appendChild(script);
  }

  // -------------------------------------------------------------------------
  // Tab 1: Learning Path Map
  // -------------------------------------------------------------------------
  function renderPath() {
    var main = document.getElementById("main-content");
    var idx = getIndex();
    var prog = global.JP_V2_PROGRESS;

    if (!idx.weeks || !idx.weeks.length) {
      main.innerHTML =
        '<div class="empty-card">' +
        '  <div style="font-size:48px;margin-bottom:8px">🌱</div>' +
        '  <h2 style="margin:0 0 8px">尚未發布每日課程</h2>' +
        '  <p>請先執行本機管線產出第一天課程，並執行 <code>uv run python pipeline/build_site_data.py</code>。</p>' +
        '</div>';
      return;
    }

    var latest = idx.lessons[0];
    var completedCount = Object.keys(prog.getAllCompleted()).length;

    var heroHtml =
      '<section class="hero-banner">' +
      '  <div>' +
      '    <h1>每日 5 分鐘，日語闖關不中斷！</h1>' +
      '    <p>已收錄 ' + idx.totalLessons + ' 天課程・' + idx.totalVocab + ' 個生字・' + idx.totalGrammar + ' 個文法・已完成 ' + completedCount + ' 關</p>' +
      '  </div>' +
      (latest
        ? '<button type="button" class="btn btn-gold" id="hero-open-latest">' + esc(latest.categoryIcon) + ' 進入最新關卡（' + esc(latest.date) + '）</button>'
        : "") +
      '</section>';

    var unitsHtml = idx.weeks.map(function (unit, uIdx) {
      var nodesHtml = unit.lessons.map(function (lesson, lIdx) {
        var done = prog.isLessonCompleted(lesson.date);
        var rec = prog.getLessonRecord(lesson.date);
        var offsetCls = lIdx % 3 === 1 ? " offset-left" : lIdx % 3 === 2 ? " offset-right" : "";
        var levelsHtml = (lesson.levels || []).map(function (lv) {
          return '<span class="lvl-badge lvl-' + esc(lv) + '">' + esc(lv) + '</span>';
        }).join("");

        return (
          '<button type="button" class="path-node-row' + offsetCls + (done ? " is-completed" : "") + '" data-open-date="' + esc(lesson.date) + '" data-script-path="' + esc(lesson.scriptPath) + '">' +
          '  <div class="node-circle' + (done ? " is-completed" : "") + '" style="background:' + esc(lesson.categoryColor || "#58CC02") + '">' +
          '    <span>' + esc(lesson.categoryIcon || "📘") + '</span>' +
          (done ? '<span class="node-crown" aria-label="已通關">👑</span>' : "") +
          '  </div>' +
          '  <div class="node-meta">' +
          '    <div class="node-date-row">' +
          '      <span>' + esc(lesson.date) + '（' + esc(WEEKDAY_ZH[lesson.weekday] || "") + '）</span>' +
          '      <span>・' + esc(lesson.categoryName) + '</span>' +
          levelsHtml +
          '    </div>' +
          '    <h3 class="node-title">' + esc(lesson.titleZh) + '</h3>' +
          '    <p class="node-sub">' + esc(lesson.subtitleJa) + '</p>' +
          '  </div>' +
          '  <span class="node-status-pill ' + (done ? "done" : "todo") + '">' +
          (done ? ("已通關 " + (rec ? rec.bestAccuracy + "%" : "")) : (lesson.exerciseCount + " 題闖關")) +
          '  </span>' +
          '</button>'
        );
      }).join("");

      return (
        '<section class="unit-section">' +
        '  <div class="unit-header">' +
        '    <div>' +
        '      <h2 class="unit-title">Unit ' + (idx.weeks.length - uIdx) + ' ・ ' + esc(unit.week) + '</h2>' +
        '      <p class="unit-sub">共 ' + unit.lessons.length + ' 天每日微學習（N5–N3 混合難度）</p>' +
        '    </div>' +
        '    <span class="tag-pill">🗺️ 學習地圖</span>' +
        '  </div>' +
        '  <div class="path-track">' + nodesHtml + '</div>' +
        '</section>'
      );
    }).join("");

    main.innerHTML = heroHtml + unitsHtml;

    var latestBtn = document.getElementById("hero-open-latest");
    if (latestBtn && latest) {
      latestBtn.addEventListener("click", function () {
        openLesson(latest.date, latest.scriptPath);
      });
    }

    main.querySelectorAll("[data-open-date]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openLesson(btn.getAttribute("data-open-date"), btn.getAttribute("data-script-path"));
      });
    });
  }

  function openLesson(dateStr, scriptPath) {
    var main = document.getElementById("main-content");
    main.innerHTML = '<div class="loading-box">正在載入 ' + esc(dateStr) + ' 課程資料…</div>';
    loadLessonScript(
      dateStr,
      scriptPath,
      function (lesson) {
        activeLessonDate = dateStr;
        activeLesson = lesson;
        renderLessonBriefing();
        window.scrollTo({ top: 0, behavior: "smooth" });
      },
      function (errMsg) {
        main.innerHTML = '<div class="empty-card"><p>' + esc(errMsg) + '</p><button type="button" class="btn btn-outline" id="err-back-btn">返回路徑</button></div>';
        var b = document.getElementById("err-back-btn");
        if (b) b.addEventListener("click", renderPath);
      }
    );
  }

  // -------------------------------------------------------------------------
  // Step 1 of 2-Step Daily Experience: Lesson Briefing + Audio + Start Quest
  // -------------------------------------------------------------------------
  function renderLessonBriefing() {
    var lesson = activeLesson;
    if (!lesson) return renderPath();
    var main = document.getElementById("main-content");
    var prog = global.JP_V2_PROGRESS;
    var audio = global.JP_V2_AUDIO;
    var prefs = prog.getPrefs();
    var showRuby = prefs.showRuby !== false;
    var dlgMode = prefs.dialogueMode || "full";
    var rate = audio ? audio.getRate() : 1.0;

    var speedHtml = (audio ? audio.ALLOWED_RATES : [0.7, 0.85, 1.0, 1.15]).map(function (r) {
      var label = r === 0.7 ? "🐢 0.7x" : r + "x";
      return '<button type="button" class="speed-btn' + (rate === r ? " is-active" : "") + '" data-set-rate="' + r + '">' + label + '</button>';
    }).join("");

    var sourcesHtml = (lesson.sources || []).map(function (s) {
      return '<a class="source-link" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">🔗 ' + esc(s.source || "新聞出處") + '：' + esc(s.title) + '</a>';
    }).join("");

    var vocabHtml = lesson.vocab.map(function (v) {
      var tracked = prog.isTrackedSrs("vocab", v.id);
      return (
        '<article class="vocab-card">' +
        '  <div class="vocab-top">' +
        '    <div>' +
        '      <div class="vocab-word">' + renderRuby(v.ruby, v.word) + '</div>' +
        '      <div class="vocab-reading">' + esc(v.reading) + ' ・ ' + esc(v.pos) + '</div>' +
        '    </div>' +
        '    <div style="display:flex;gap:6px;align-items:center">' +
        '      <span class="lvl-badge lvl-' + esc(v.level) + '">' + esc(v.level) + '</span>' +
        '      <button type="button" class="play-btn" data-speak-text="' + esc(v.word) + '" data-speak-mp3="' + esc(v.audioPath || "") + '">🔊</button>' +
        '    </div>' +
        '  </div>' +
        '  <div class="vocab-meaning">' + esc(v.meaning) + '</div>' +
        '  <div class="vocab-nuance">' + esc(v.nuance) + '</div>' +
        '  <div class="example-box">' +
        '    <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">' +
        '      <div class="example-ja">' + renderRuby(v.example.ruby, v.example.ja) + '</div>' +
        '      <button type="button" class="play-btn" style="flex-shrink:0" data-speak-text="' + esc(v.example.ja) + '" data-speak-mp3="' + esc(v.example.audioPath || "") + '">🔊</button>' +
        '    </div>' +
        '    <div class="example-zh">' + esc(v.example.zh) + '</div>' +
        '  </div>' +
        '  <div style="margin-top:auto;padding-top:4px">' +
        '    <button type="button" class="btn btn-sm ' + (tracked ? "btn-gold" : "btn-outline") + '" data-toggle-srs="vocab:' + esc(v.id) + '">' +
        (tracked ? "⭐ 已在 SRS 複習中" : "＋ 加入 SRS 複習") + '</button>' +
        '  </div>' +
        '</article>'
      );
    }).join("");

    var grammarHtml = lesson.grammar.map(function (g) {
      var tracked = prog.isTrackedSrs("grammar", g.id);
      var contrastHtml = g.contrast
        ? '<div class="contrast-box">' +
          '  <div class="contrast-title">⚖️ 易混淆對比：vs ' + esc(g.contrast.target) + '</div>' +
          '  <div>' + esc(g.contrast.difference) + '</div>' +
          (g.contrast.wrongExample ? '<div style="margin-top:4px;color:var(--red-dark)">❌ ' + esc(g.contrast.wrongExample) + '</div>' : "") +
          (g.contrast.rightExample ? '<div style="color:var(--green-dark)">⭕ ' + esc(g.contrast.rightExample) + '</div>' : "") +
          '</div>'
        : "";

      var exHtml = g.examples.map(function (ex) {
        return (
          '<div class="example-box" style="margin-top:8px">' +
          '  <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">' +
          '    <div class="example-ja">' + renderRuby(ex.ruby, ex.ja) + '</div>' +
          '    <button type="button" class="play-btn" style="flex-shrink:0" data-speak-text="' + esc(ex.ja) + '" data-speak-mp3="' + esc(ex.audioPath || "") + '">🔊</button>' +
          '  </div>' +
          '  <div class="example-zh">' + esc(ex.zh) + '</div>' +
          '</div>'
        );
      }).join("");

      return (
        '<article class="grammar-item">' +
        '  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">' +
        '    <div class="grammar-pattern">' + esc(g.pattern) + '</div>' +
        '    <div style="display:flex;gap:8px;align-items:center">' +
        '      <span class="lvl-badge lvl-' + esc(g.level) + '">' + esc(g.level) + '</span>' +
        '      <button type="button" class="btn btn-sm ' + (tracked ? "btn-gold" : "btn-outline") + '" data-toggle-srs="grammar:' + esc(g.id) + '">' +
        (tracked ? "⭐ 已在 SRS" : "＋ 加入 SRS") + '</button>' +
        '    </div>' +
        '  </div>' +
        '  <div class="grammar-conn">接續：' + esc(g.connection) + '</div>' +
        '  <div style="font-weight:800;margin:4px 0">' + esc(g.meaning) + '</div>' +
        '  <div style="font-size:14px;color:var(--text-muted)">' + esc(g.nuance) + '</div>' +
        contrastHtml + exHtml +
        '</article>'
      );
    }).join("");

    var dialogueHtml = lesson.dialogue.map(function (line) {
      var activeCls = playingLineId === line.id ? " is-active-line" : "";
      var body = "";
      if (dlgMode === "blind") {
        body = '<div class="blind-mask">🎧 盲聽模式中（點擊 🔊 聆聽後可切換顯示原文）</div>';
      } else if (dlgMode === "ja") {
        body = '<div class="bubble-ja">' + renderRuby(line.ruby, line.ja) + '</div>';
      } else {
        body =
          '<div class="bubble-ja">' + renderRuby(line.ruby, line.ja) + '</div>' +
          '<div class="bubble-kana">' + esc(line.kana) + '</div>' +
          '<div class="bubble-zh">' + esc(line.zh) + '</div>';
      }
      return (
        '<div class="dialogue-row speaker-' + esc(line.speaker) + activeCls + '">' +
        '  <div class="avatar avatar-' + esc(line.voice) + '">' + esc(line.speakerName.slice(0, 1)) + '</div>' +
        '  <div class="bubble">' +
        '    <div class="bubble-head">' +
        '      <span>' + esc(line.speakerName) + '（' + (line.voice === "male" ? "男聲" : "女聲") + '）</span>' +
        '      <button type="button" class="play-btn" data-speak-text="' + esc(line.ja) + '" data-speak-mp3="' + esc(line.audioPath || "") + '" data-line-id="' + esc(line.id) + '">🔊 聽這句</button>' +
        '    </div>' +
        body +
        '  </div>' +
        '</div>'
      );
    }).join("");

    main.innerHTML =
      '<div class="' + (showRuby ? "" : "hide-ruby") + '">' +
      '  <div class="back-bar">' +
      '    <button type="button" id="back-to-path" class="btn btn-outline btn-sm">← 回到學習路徑</button>' +
      '    <div class="audio-toolbar">' +
      '      <div class="speed-group" aria-label="語速調整">' + speedHtml + '</div>' +
      '      <button type="button" id="toggle-ruby-btn" class="btn btn-outline btn-sm">' + (showRuby ? "振假名：開" : "振假名：關") + '</button>' +
      '    </div>' +
      '  </div>' +

      '  <section class="card lesson-header-card">' +
      '    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">' +
      '      <span class="tag-pill">' + esc(lesson.date) + '（' + esc(WEEKDAY_ZH[lesson.weekday] || "") + '）</span>' +
      '      <span class="tag-pill">' + esc(lesson.categoryName) + '</span>' +
      '    </div>' +
      '    <h1>' + esc(lesson.titleZh) + '</h1>' +
      '    <p class="lesson-subtitle-ja">' + esc(lesson.subtitleJa) + '</p>' +
      '    <div class="background-box">' + esc(lesson.backgroundZh) + '</div>' +
      (sourcesHtml ? '<div class="source-list">' + sourcesHtml + '</div>' : "") +
      '  </section>' +

      '  <section class="card">' +
      '    <div class="section-heading"><h2>📘 今日重點生字與動詞搭配（' + lesson.vocab.length + '）</h2></div>' +
      '    <div class="vocab-grid">' + vocabHtml + '</div>' +
      '  </section>' +

      '  <section class="card">' +
      '    <div class="section-heading"><h2>⚖️ 今日核心文法（' + lesson.grammar.length + '）</h2></div>' +
      grammarHtml +
      '  </section>' +

      '  <section class="card">' +
      '    <div class="section-heading">' +
      '      <h2>🎧 情境短對話（男女分聲）</h2>' +
      '      <div style="display:flex;gap:8px">' +
      '        <button type="button" id="play-full-dlg" class="btn btn-blue btn-sm">▶ 整段連播</button>' +
      '        <button type="button" id="stop-audio-btn" class="btn btn-outline btn-sm">⏹ 停止</button>' +
      '      </div>' +
      '    </div>' +
      '    <div class="dialogue-controls">' +
      '      <button type="button" class="mode-chip' + (dlgMode === "blind" ? " is-active" : "") + '" data-dlg-mode="blind">🙈 盲聽</button>' +
      '      <button type="button" class="mode-chip' + (dlgMode === "ja" ? " is-active" : "") + '" data-dlg-mode="ja">🇯🇵 僅日文</button>' +
      '      <button type="button" class="mode-chip' + (dlgMode === "full" ? " is-active" : "") + '" data-dlg-mode="full">🇹🇼 日文＋假名＋繁中</button>' +
      '    </div>' +
      '    <div class="dialogue-list">' + dialogueHtml + '</div>' +
      '  </section>' +

      '  <div class="start-quest-cta">' +
      '    <button type="button" id="start-daily-quiz-btn" class="btn btn-primary btn-block" style="font-size:17px;padding:15px">' +
      '      🚀 開始今日闖關（' + lesson.exercises.length + ' 題・5 種 Duolingo 互動題型）' +
      '    </button>' +
      '  </div>' +
      '</div>';

    // Bind briefing events
    document.getElementById("back-to-path").addEventListener("click", function () {
      if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.stop();
      activeLessonDate = null;
      activeLesson = null;
      renderPath();
    });

    document.getElementById("toggle-ruby-btn").addEventListener("click", function () {
      prog.savePrefs({ showRuby: !showRuby });
      renderLessonBriefing();
    });

    main.querySelectorAll("[data-set-rate]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.setRate(Number(btn.getAttribute("data-set-rate")));
        renderLessonBriefing();
      });
    });

    main.querySelectorAll("[data-dlg-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        prog.savePrefs({ dialogueMode: btn.getAttribute("data-dlg-mode") });
        renderLessonBriefing();
      });
    });

    main.querySelectorAll("[data-speak-text]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!global.JP_V2_AUDIO) return;
        var text = btn.getAttribute("data-speak-text");
        var mp3 = btn.getAttribute("data-speak-mp3");
        var lid = btn.getAttribute("data-line-id") || null;
        playingLineId = lid;
        global.JP_V2_AUDIO.play({
          audioPath: mp3,
          text: text,
          id: lid || text,
          onDone: function () {
            if (playingLineId === lid) {
              playingLineId = null;
            }
          }
        });
      });
    });

    document.getElementById("play-full-dlg").addEventListener("click", function () {
      if (!global.JP_V2_AUDIO) return;
      var seq = lesson.dialogue.map(function (l) {
        return { id: l.id, audioPath: l.audioPath, text: l.ja };
      });
      global.JP_V2_AUDIO.playSequence(seq, {
        onStep: function (item) {
          playingLineId = item.id;
          renderLessonBriefing();
        },
        onComplete: function () {
          playingLineId = null;
          renderLessonBriefing();
        }
      });
    });

    document.getElementById("stop-audio-btn").addEventListener("click", function () {
      if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.stop();
      playingLineId = null;
      renderLessonBriefing();
    });

    main.querySelectorAll("[data-toggle-srs]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var parts = btn.getAttribute("data-toggle-srs").split(":");
        var kind = parts[0], id = parts[1];
        if (prog.isTrackedSrs(kind, id)) {
          prog.removeSrs(kind, id);
          toast("已從 SRS 複習清單移除");
        } else {
          prog.enrollSrs(kind, id, false);
          toast("已加入 SRS 每日複習清單！");
        }
        updateHud();
        renderLessonBriefing();
      });
    });

    document.getElementById("start-daily-quiz-btn").addEventListener("click", function () {
      if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.stop();
      global.JP_V2_QUIZ.start(lesson, {
        onFinish: function () {
          updateHud();
          activeLesson = null;
          activeLessonDate = null;
          renderPath();
        }
      });
    });
  }

  // -------------------------------------------------------------------------
  // Tab 2: Vocab Bank
  // -------------------------------------------------------------------------
  function renderVocabTab() {
    var main = document.getElementById("main-content");
    var prog = global.JP_V2_PROGRESS;
    var all = getVocabBank();

    var filtered = all.filter(function (v) {
      if (vocabFilter.level !== "ALL" && v.level !== vocabFilter.level) return false;
      if (vocabFilter.category !== "ALL" && v.categoryCode !== vocabFilter.category) return false;
      if (vocabFilter.verbsOnly && !v.isVerbOrCollocation) return false;
      if (vocabFilter.q) {
        var q = vocabFilter.q.toLowerCase();
        var hay = (v.word + " " + v.reading + " " + v.meaning + " " + v.nuance).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var cardsHtml = filtered.length
      ? '<div class="vocab-grid">' + filtered.map(function (v) {
          var tracked = prog.isTrackedSrs("vocab", v.id);
          return (
            '<article class="vocab-card">' +
            '  <div class="vocab-top">' +
            '    <div><div class="vocab-word">' + renderRuby(v.ruby, v.word) + '</div>' +
            '    <div class="vocab-reading">' + esc(v.reading) + ' ・ ' + esc(v.pos) + '</div></div>' +
            '    <div style="display:flex;gap:6px;align-items:center">' +
            '      <span class="lvl-badge lvl-' + esc(v.level) + '">' + esc(v.level) + '</span>' +
            '      <button type="button" class="play-btn" data-speak-text="' + esc(v.word) + '" data-speak-mp3="' + esc(v.audioPath || "") + '">🔊</button>' +
            '    </div>' +
            '  </div>' +
            '  <div class="vocab-meaning">' + esc(v.meaning) + '</div>' +
            '  <div class="vocab-nuance">' + esc(v.nuance) + '</div>' +
            '  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:6px">' +
            '    <span class="tag-pill">' + esc(v.categoryIcon || "") + ' ' + esc(v.categoryName || "") + '</span>' +
            '    <button type="button" class="btn btn-sm ' + (tracked ? "btn-gold" : "btn-outline") + '" data-toggle-srs="vocab:' + esc(v.id) + '">' +
            (tracked ? "⭐ SRS 中" : "＋ SRS") + '</button>' +
            '  </div>' +
            '</article>'
          );
        }).join("") + '</div>'
      : '<div class="empty-card">找不到符合條件的生字。</div>';

    main.innerHTML =
      '<div class="section-heading"><h2>📘 跨日生字本（' + filtered.length + ' / ' + all.length + '）</h2></div>' +
      '<div class="filter-bar">' +
      '  <input id="vb-search" class="filter-input" type="search" placeholder="搜尋日文、假名或中文意思…" value="' + esc(vocabFilter.q) + '">' +
      '  <select id="vb-level" class="filter-select">' +
      '    <option value="ALL"' + (vocabFilter.level === "ALL" ? " selected" : "") + '>全部難度</option>' +
      '    <option value="N5"' + (vocabFilter.level === "N5" ? " selected" : "") + '>N5 基礎</option>' +
      '    <option value="N4"' + (vocabFilter.level === "N4" ? " selected" : "") + '>N4 核心</option>' +
      '    <option value="N3"' + (vocabFilter.level === "N3" ? " selected" : "") + '>N3 進階</option>' +
      '  </select>' +
      '  <select id="vb-cat" class="filter-select">' +
      '    <option value="ALL"' + (vocabFilter.category === "ALL" ? " selected" : "") + '>全部主題</option>' +
      '    <option value="life"' + (vocabFilter.category === "life" ? " selected" : "") + '>🛒 生活消費</option>' +
      '    <option value="work_travel"' + (vocabFilter.category === "work_travel" ? " selected" : "") + '>🚆 職場旅遊</option>' +
      '    <option value="social"' + (vocabFilter.category === "social" ? " selected" : "") + '>💬 社群熱議</option>' +
      '    <option value="culture"' + (vocabFilter.category === "culture" ? " selected" : "") + '>⛩️ 時事文化</option>' +
      '    <option value="med_tech"' + (vocabFilter.category === "med_tech" ? " selected" : "") + '>🧬 醫療科技</option>' +
      '    <option value="drama_anime"' + (vocabFilter.category === "drama_anime" ? " selected" : "") + '>🎬 日劇動漫</option>' +
      '    <option value="review"' + (vocabFilter.category === "review" ? " selected" : "") + '>🏆 週總複習</option>' +
      '  </select>' +
      '  <button type="button" id="vb-verbs" class="mode-chip' + (vocabFilter.verbsOnly ? " is-active" : "") + '">僅動詞／搭配</button>' +
      '</div>' +
      cardsHtml;

    document.getElementById("vb-search").addEventListener("input", function (e) {
      vocabFilter.q = e.target.value;
      renderVocabTab();
    });
    document.getElementById("vb-level").addEventListener("change", function (e) {
      vocabFilter.level = e.target.value;
      renderVocabTab();
    });
    document.getElementById("vb-cat").addEventListener("change", function (e) {
      vocabFilter.category = e.target.value;
      renderVocabTab();
    });
    document.getElementById("vb-verbs").addEventListener("click", function () {
      vocabFilter.verbsOnly = !vocabFilter.verbsOnly;
      renderVocabTab();
    });

    bindCommonBankEvents(main, renderVocabTab);
  }

  // -------------------------------------------------------------------------
  // Tab 3: Grammar Bank
  // -------------------------------------------------------------------------
  function renderGrammarTab() {
    var main = document.getElementById("main-content");
    var prog = global.JP_V2_PROGRESS;
    var all = getGrammarBank();

    var filtered = all.filter(function (g) {
      if (grammarFilter.level !== "ALL" && g.level !== grammarFilter.level) return false;
      if (grammarFilter.category !== "ALL" && g.categoryCode !== grammarFilter.category) return false;
      if (grammarFilter.q) {
        var q = grammarFilter.q.toLowerCase();
        var hay = (g.pattern + " " + g.meaning + " " + g.nuance).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var cardsHtml = filtered.length
      ? filtered.map(function (g) {
          var tracked = prog.isTrackedSrs("grammar", g.id);
          var contrastHtml = g.contrast
            ? '<div class="contrast-box"><div class="contrast-title">⚖️ 易混淆對比：vs ' + esc(g.contrast.target) + '</div><div>' + esc(g.contrast.difference) + '</div></div>'
            : "";
          var exHtml = (g.examples || []).map(function (ex) {
            return '<div class="example-box" style="margin-top:8px"><div style="display:flex;justify-content:space-between;gap:8px">' +
              '<div class="example-ja">' + renderRuby(ex.ruby, ex.ja) + '</div>' +
              '<button type="button" class="play-btn" style="flex-shrink:0" data-speak-text="' + esc(ex.ja) + '" data-speak-mp3="' + esc(ex.audioPath || "") + '">🔊</button>' +
              '</div><div class="example-zh">' + esc(ex.zh) + '</div></div>';
          }).join("");

          return (
            '<article class="card">' +
            '  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
            '    <div class="grammar-pattern">' + esc(g.pattern) + '</div>' +
            '    <div style="display:flex;gap:8px;align-items:center">' +
            '      <span class="tag-pill">' + esc(g.categoryIcon || "") + ' ' + esc(g.categoryName || "") + '</span>' +
            '      <span class="lvl-badge lvl-' + esc(g.level) + '">' + esc(g.level) + '</span>' +
            '      <button type="button" class="btn btn-sm ' + (tracked ? "btn-gold" : "btn-outline") + '" data-toggle-srs="grammar:' + esc(g.id) + '">' +
            (tracked ? "⭐ SRS 中" : "＋ SRS") + '</button>' +
            '    </div>' +
            '  </div>' +
            '  <div class="grammar-conn">接續：' + esc(g.connection) + '</div>' +
            '  <div style="font-weight:800;margin:4px 0">' + esc(g.meaning) + '</div>' +
            '  <div style="font-size:14px;color:var(--text-muted)">' + esc(g.nuance) + '</div>' +
            contrastHtml + exHtml +
            '</article>'
          );
        }).join("")
      : '<div class="empty-card">找不到符合條件的文法點。</div>';

    main.innerHTML =
      '<div class="section-heading"><h2>⚖️ 跨日文法庫（' + filtered.length + ' / ' + all.length + '）</h2></div>' +
      '<div class="filter-bar">' +
      '  <input id="gb-search" class="filter-input" type="search" placeholder="搜尋文法句型或中文意思…" value="' + esc(grammarFilter.q) + '">' +
      '  <select id="gb-level" class="filter-select">' +
      '    <option value="ALL"' + (grammarFilter.level === "ALL" ? " selected" : "") + '>全部難度</option>' +
      '    <option value="N5"' + (grammarFilter.level === "N5" ? " selected" : "") + '>N5 基礎</option>' +
      '    <option value="N4"' + (grammarFilter.level === "N4" ? " selected" : "") + '>N4 核心</option>' +
      '    <option value="N3"' + (grammarFilter.level === "N3" ? " selected" : "") + '>N3 進階</option>' +
      '  </select>' +
      '</div>' +
      cardsHtml;

    document.getElementById("gb-search").addEventListener("input", function (e) {
      grammarFilter.q = e.target.value;
      renderGrammarTab();
    });
    document.getElementById("gb-level").addEventListener("change", function (e) {
      grammarFilter.level = e.target.value;
      renderGrammarTab();
    });

    bindCommonBankEvents(main, renderGrammarTab);
  }

  function bindCommonBankEvents(container, rerender) {
    var prog = global.JP_V2_PROGRESS;
    container.querySelectorAll("[data-speak-text]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!global.JP_V2_AUDIO) return;
        global.JP_V2_AUDIO.play({
          audioPath: btn.getAttribute("data-speak-mp3"),
          text: btn.getAttribute("data-speak-text")
        });
      });
    });
    container.querySelectorAll("[data-toggle-srs]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var parts = btn.getAttribute("data-toggle-srs").split(":");
        if (prog.isTrackedSrs(parts[0], parts[1])) {
          prog.removeSrs(parts[0], parts[1]);
          toast("已從 SRS 移除");
        } else {
          prog.enrollSrs(parts[0], parts[1], false);
          toast("已加入 SRS 每日複習");
        }
        updateHud();
        rerender();
      });
    });
  }

  // -------------------------------------------------------------------------
  // Tab 4: SM-2 SRS Flashcard Review
  // -------------------------------------------------------------------------
  function resolveSrsEntry(rec) {
    if (rec.kind === "vocab") {
      return getVocabBank().find(function (v) { return v.id === rec.id; }) || null;
    }
    return getGrammarBank().find(function (g) { return g.id === rec.id; }) || null;
  }

  function renderSrsTab() {
    var main = document.getElementById("main-content");
    var prog = global.JP_V2_PROGRESS;
    var due = prog.getDueSrsItems().filter(function (r) { return Boolean(resolveSrsEntry(r)); });
    var totalTracked = prog.getAllSrsItems().length;

    if (!due.length) {
      main.innerHTML =
        '<div class="empty-card">' +
        '  <div style="font-size:48px;margin-bottom:8px">🌟</div>' +
        '  <h2 style="margin:0 0 8px">今日 SRS 複習已全部完成！</h2>' +
        '  <p style="margin-bottom:18px">目前共追蹤 <strong>' + totalTracked + '</strong> 筆項目。闖關時答錯的生字與文法會自動加入，也可以到生字本／文法庫手動收藏。</p>' +
        '  <button type="button" id="srs-go-path" class="btn btn-primary">前往學習路徑</button>' +
        '</div>';
      document.getElementById("srs-go-path").addEventListener("click", function () {
        switchTab("path");
      });
      return;
    }

    var rec = due[0];
    var item = resolveSrsEntry(rec);
    var preview = prog.previewSrsIntervals(rec.kind, rec.id);

    var frontTitle = rec.kind === "vocab" ? item.word : item.pattern;
    var frontAudio = rec.kind === "vocab" ? (item.audioPath || "") : (item.examples && item.examples[0] ? item.examples[0].audioPath || "" : "");
    var frontSpeakText = rec.kind === "vocab" ? item.word : (item.examples && item.examples[0] ? item.examples[0].ja : item.pattern);

    var backHtml = "";
    if (srsState.revealed) {
      var extra = rec.kind === "vocab"
        ? '<div class="vocab-reading" style="margin-bottom:6px">' + esc(item.reading) + ' ・ ' + esc(item.pos) + '</div>' +
          '<div class="vocab-meaning" style="margin-bottom:6px">' + esc(item.meaning) + '</div>' +
          '<div class="vocab-nuance" style="margin-bottom:10px">' + esc(item.nuance) + '</div>' +
          '<div class="example-box"><div class="example-ja">' + renderRuby(item.example.ruby, item.example.ja) + '</div><div class="example-zh">' + esc(item.example.zh) + '</div></div>'
        : '<div class="grammar-conn">接續：' + esc(item.connection) + '</div>' +
          '<div style="font-weight:800;margin:6px 0">' + esc(item.meaning) + '</div>' +
          '<div style="font-size:14px;color:var(--text-muted);margin-bottom:10px">' + esc(item.nuance) + '</div>' +
          (item.examples && item.examples[0]
            ? '<div class="example-box"><div class="example-ja">' + renderRuby(item.examples[0].ruby, item.examples[0].ja) + '</div><div class="example-zh">' + esc(item.examples[0].zh) + '</div></div>'
            : "");

      backHtml =
        '<div class="srs-answer-box">' +
        extra +
        '  <div class="srs-rating-grid">' +
        '    <button type="button" class="btn btn-danger btn-sm" data-srs-rate="1">忘記（' + preview[1] + '天）</button>' +
        '    <button type="button" class="btn btn-outline btn-sm" data-srs-rate="3">困難（' + preview[3] + '天）</button>' +
        '    <button type="button" class="btn btn-blue btn-sm" data-srs-rate="4">記得（' + preview[4] + '天）</button>' +
        '    <button type="button" class="btn btn-primary btn-sm" data-srs-rate="5">簡單（' + preview[5] + '天）</button>' +
        '  </div>' +
        '</div>';
    } else {
      backHtml = '<div style="margin-top:20px"><button type="button" id="srs-reveal-btn" class="btn btn-primary btn-block">顯示答案與詳解</button></div>';
    }

    main.innerHTML =
      '<div class="section-heading"><h2>🔁 SM-2 間隔重複複習</h2><span class="tag-pill">今日尚餘 ' + due.length + ' 張</span></div>' +
      '<div class="srs-card">' +
      '  <div style="display:flex;justify-content:center;gap:8px;align-items:center">' +
      '    <span class="tag-pill">' + (rec.kind === "vocab" ? "📘 生字" : "⚖️ 文法") + '</span>' +
      '    <span class="lvl-badge lvl-' + esc(item.level) + '">' + esc(item.level) + '</span>' +
      '  </div>' +
      '  <div class="srs-front-word">' + esc(frontTitle) + '</div>' +
      '  <button type="button" id="srs-play-btn" class="play-btn">🔊 聆聽發音</button>' +
      backHtml +
      '</div>';

    document.getElementById("srs-play-btn").addEventListener("click", function () {
      if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.play({ audioPath: frontAudio, text: frontSpeakText });
    });

    var revBtn = document.getElementById("srs-reveal-btn");
    if (revBtn) {
      revBtn.addEventListener("click", function () {
        srsState.revealed = true;
        renderSrsTab();
      });
    }

    main.querySelectorAll("[data-srs-rate]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var q = Number(btn.getAttribute("data-srs-rate"));
        prog.reviewSrs(rec.kind, rec.id, q);
        if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.playSfx(q >= 3 ? "correct" : "wrong");
        srsState.revealed = false;
        updateHud();
        renderSrsTab();
      });
    });
  }

  // -------------------------------------------------------------------------
  // Tab 5: Settings & Cross-Device JSON Backup
  // -------------------------------------------------------------------------
  function renderSettingsTab() {
    var main = document.getElementById("main-content");
    var prog = global.JP_V2_PROGRESS;
    var audio = global.JP_V2_AUDIO;
    var prefs = prog.getPrefs();
    var rate = audio ? audio.getRate() : 1.0;

    main.innerHTML =
      '<section class="card">' +
      '  <h2 style="margin:0 0 8px">⚙️ 學習偏好設定</h2>' +
      '  <div class="settings-row">' +
      '    <div><strong>預設語音速度</strong><div style="font-size:13px;color:var(--text-muted)">MP3 與 Web Speech 備援同步套用</div></div>' +
      '    <div class="speed-group">' +
      [0.7, 0.85, 1.0, 1.15].map(function (r) {
        return '<button type="button" class="speed-btn' + (rate === r ? " is-active" : "") + '" data-pref-rate="' + r + '">' + (r === 0.7 ? "🐢 0.7x" : r + "x") + '</button>';
      }).join("") +
      '    </div>' +
      '  </div>' +
      '  <div class="settings-row">' +
      '    <div><strong>漢字振假名（Ruby）</strong><div style="font-size:13px;color:var(--text-muted)">例句與對話漢字上方顯示平假名</div></div>' +
      '    <button type="button" id="pref-ruby-btn" class="btn btn-sm ' + (prefs.showRuby !== false ? "btn-primary" : "btn-outline") + '">' + (prefs.showRuby !== false ? "已開啟" : "已關閉") + '</button>' +
      '  </div>' +
      '  <div class="settings-row">' +
      '    <div><strong>答題回饋音效</strong><div style="font-size:13px;color:var(--text-muted)">答對／答錯／通關輕量提示音</div></div>' +
      '    <button type="button" id="pref-sfx-btn" class="btn btn-sm ' + (audio && audio.isSfxEnabled() ? "btn-primary" : "btn-outline") + '">' + (audio && audio.isSfxEnabled() ? "已開啟" : "已關閉") + '</button>' +
      '  </div>' +
      '</section>' +

      '<section class="card">' +
      '  <h2 style="margin:0 0 8px">💾 學習紀錄備份與跨裝置還原（JSON）</h2>' +
      '  <p style="font-size:14px;color:var(--text-muted);margin-top:0">本站為純靜態架構，連續天數、XP、通關紀錄與 SRS 皆保存在瀏覽器 <code>localStorage</code>。您可隨時匯出 JSON 備份檔，在手機與電腦之間自由同步。</p>' +
      '  <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:14px">' +
      '    <button type="button" id="btn-export-json" class="btn btn-blue">⬇️ 匯出學習紀錄 JSON</button>' +
      '    <label class="btn btn-outline" style="cursor:pointer">⬆️ 匯入學習紀錄 JSON<input id="input-import-json" type="file" accept=".json,application/json" style="display:none"></label>' +
      '    <button type="button" id="btn-reset-all" class="btn btn-danger">🗑️ 重設所有紀錄</button>' +
      '  </div>' +
      '</section>';

    main.querySelectorAll("[data-pref-rate]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (audio) audio.setRate(Number(btn.getAttribute("data-pref-rate")));
        renderSettingsTab();
      });
    });

    document.getElementById("pref-ruby-btn").addEventListener("click", function () {
      prog.savePrefs({ showRuby: prefs.showRuby === false });
      renderSettingsTab();
    });

    document.getElementById("pref-sfx-btn").addEventListener("click", function () {
      if (audio) audio.setSfxEnabled(!audio.isSfxEnabled());
      updateHud();
      renderSettingsTab();
    });

    document.getElementById("btn-export-json").addEventListener("click", function () {
      var blob = new Blob([prog.exportJson()], { type: "application/json;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "jp_daily_duo_backup_" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast("已下載學習紀錄備份檔！");
    });

    document.getElementById("input-import-json").addEventListener("change", function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          prog.importJson(String(reader.result || ""));
          updateHud();
          toast("學習紀錄已成功匯入還原！");
          renderSettingsTab();
        } catch (err) {
          toast("匯入失敗：" + err.message);
        }
      };
      reader.readAsText(file, "utf-8");
    });

    document.getElementById("btn-reset-all").addEventListener("click", function () {
      if (global.confirm("確定要清除所有連續天數、XP、通關與 SRS 複習紀錄嗎？（建議先匯出 JSON 備份）")) {
        prog.resetAll();
        updateHud();
        toast("已重設所有學習紀錄");
        renderSettingsTab();
      }
    });
  }

  // -------------------------------------------------------------------------
  // Router & Initialization
  // -------------------------------------------------------------------------
  function switchTab(tab) {
    if (global.JP_V2_AUDIO) global.JP_V2_AUDIO.stop();
    currentTab = tab;
    activeLesson = null;
    activeLessonDate = null;
    srsState.revealed = false;
    syncNavTabs();
    if (tab === "path") renderPath();
    else if (tab === "vocab") renderVocabTab();
    else if (tab === "grammar") renderGrammarTab();
    else if (tab === "srs") renderSrsTab();
    else if (tab === "settings") renderSettingsTab();
  }

  function init() {
    document.querySelectorAll("[data-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTab(btn.getAttribute("data-tab"));
      });
    });

    var homeBtn = document.getElementById("brand-home-btn");
    if (homeBtn) homeBtn.addEventListener("click", function () { switchTab("path"); });

    var sfxBtn = document.getElementById("hud-sfx-btn");
    if (sfxBtn && global.JP_V2_AUDIO) {
      sfxBtn.addEventListener("click", function () {
        global.JP_V2_AUDIO.setSfxEnabled(!global.JP_V2_AUDIO.isSfxEnabled());
        updateHud();
        toast(global.JP_V2_AUDIO.isSfxEnabled() ? "已開啟答題音效" : "已靜音答題音效");
      });
    }

    updateHud();
    switchTab("path");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.JP_V2_APP = {
    switchTab: switchTab,
    openLesson: openLesson
  };
})(window);

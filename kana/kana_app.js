/* ==========================================================================
   日々日本語・五十音道場 — Interactive App Controller (window.KANA_APP)
   - Mountable via window.KANA_APP.mount(container) for future merge
   - Strict CSP safe (zero inline handlers), pure Vanilla JS
   ========================================================================== */
(function (global) {
  "use strict";

  var DATA = global.KANA_DATA;
  var AUDIO = global.KANA_AUDIO;
  var STORE = global.KANA_STORE;

  var state = {
    tab: "chart",          // chart | dojo | arena | record
    chartCategory: "seion",// seion | dakuon | youon
    chartScript: "both",   // hira | kata | both
    arenaScript: "hira",   // hira | kata | mix
    activeDojo: null,      // { rowId, stage, idx, items, words, score, combo, answered, built, bank }
    activeGame: null,      // { type, ... }
    blitzTimerId: null
  };

  var rootEl = null;
  var modalBackdrop = null;
  var modalContent = null;

  /* ---------- Utilities ---------- */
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

  function pickScript(mode) {
    if (mode === "mix") return Math.random() < 0.5 ? "hira" : "kata";
    return mode === "kata" ? "kata" : "hira";
  }

  function clearBlitzTimer() {
    if (state.blitzTimerId) {
      clearInterval(state.blitzTimerId);
      state.blitzTimerId = null;
    }
  }

  function setTab(tab) {
    clearBlitzTimer();
    state.tab = tab;
    state.activeDojo = null;
    state.activeGame = null;
    syncNavActive();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function syncNavActive() {
    var navBtns = document.querySelectorAll("[data-tab]");
    for (var i = 0; i < navBtns.length; i++) {
      var btn = navBtns[i];
      if (btn.getAttribute("data-tab") === state.tab) {
        btn.classList.add("is-active");
      } else {
        btn.classList.remove("is-active");
      }
    }
  }

  /* ---------- Main Render Dispatcher ---------- */
  function render() {
    if (!rootEl) return;
    if (state.tab === "chart") renderChart();
    else if (state.tab === "dojo") renderDojo();
    else if (state.tab === "arena") renderArena();
    else if (state.tab === "record") renderRecord();
  }

  /* ========================================================================
     TAB 1: 五十音圖鑑 (Interactive Gojuon Chart + Mastery Heatmap)
     ======================================================================== */
  function renderChart() {
    var allIds = DATA.SEION.map(function (x) { return x.id; });
    var summary = STORE.getMasterySummary(allIds);
    var nextRow = DATA.ROWS.find(function (r) { return !summary.clearedRows[r.id]; }) || DATA.ROWS[0];

    var html = "";
    html += '<section class="hero-strip">';
    html += '  <div class="hero-metrics">';
    html += '    <div class="metric-chip"><span class="metric-val">' + summary.mastered + '<small>/' + summary.total + '</small></span><span class="metric-lbl">清音精通</span></div>';
    html += '    <div class="metric-chip"><span class="metric-val">' + summary.clearedRowCount + '<small>/10</small></span><span class="metric-lbl">道場印章</span></div>';
    html += '    <div class="metric-chip"><span class="metric-val">' + summary.stats.bestCombo + '</span><span class="metric-lbl">最高連擊</span></div>';
    html += '  </div>';
    html += '  <button type="button" class="btn btn-primary btn-sm" data-action="quick-dojo" data-row="' + nextRow.id + '">繼續闖關：' + esc(nextRow.label) + ' →</button>';
    html += '</section>';

    html += '<section class="washi-card">';
    html += '  <div class="section-head">';
    html += '    <div><h1 class="section-title">五十音互動圖鑑</h1><p class="section-sub">點任一假名立即發音，並打開字源故事、口訣與手寫描紅板。</p></div>';
    html += '    <div style="display:flex;flex-wrap:wrap;gap:8px;">';
    html += '      <div class="segmented" role="group" aria-label="假名分類">';
    html += '        <button type="button" class="seg-btn ' + (state.chartCategory === "seion" ? "is-active" : "") + '" data-cat="seion">清音 46</button>';
    html += '        <button type="button" class="seg-btn ' + (state.chartCategory === "dakuon" ? "is-active" : "") + '" data-cat="dakuon">濁音 25</button>';
    html += '        <button type="button" class="seg-btn ' + (state.chartCategory === "youon" ? "is-active" : "") + '" data-cat="youon">拗音 33</button>';
    html += '      </div>';
    html += '      <div class="segmented" role="group" aria-label="字體切換">';
    html += '        <button type="button" class="seg-btn ' + (state.chartScript === "hira" ? "is-active" : "") + '" data-script="hira">平假名</button>';
    html += '        <button type="button" class="seg-btn ' + (state.chartScript === "kata" ? "is-active" : "") + '" data-script="kata">片假名</button>';
    html += '        <button type="button" class="seg-btn ' + (state.chartScript === "both" ? "is-active" : "") + '" data-script="both">雙排</button>';
    html += '      </div>';
    html += '    </div>';
    html += '  </div>';

    if (state.chartCategory === "seion") {
      html += '<div class="legend-row">';
      html += '  <span class="legend-item"><span class="legend-dot lv0"></span>未探索</span>';
      html += '  <span class="legend-item"><span class="legend-dot lv1"></span>練習中</span>';
      html += '  <span class="legend-item"><span class="legend-dot lv2"></span>熟悉</span>';
      html += '  <span class="legend-item"><span class="legend-dot lv3"></span>精通</span>';
      html += '</div>';

      html += '<div class="kana-table-wrap">';
      html += '  <div class="kana-col-headers"><div></div><div>a 段</div><div>i 段</div><div>u 段</div><div>e 段</div><div>o 段</div></div>';

      for (var r = 0; r < DATA.ROWS.length; r++) {
        var row = DATA.ROWS[r];
        var items = DATA.getRowItems(row.id);
        var byCol = {};
        for (var k = 0; k < items.length; k++) byCol[items[k].col] = items[k];
        var isCleared = !!summary.clearedRows[row.id];

        html += '<div class="kana-row-line">';
        html += '  <div class="kana-row-tag ' + (isCleared ? "is-cleared" : "") + '" title="' + esc(row.sub) + '">' + esc(row.badge) + '</div>';
        for (var c = 0; c < 5; c++) {
          var item = byCol[c];
          if (!item) {
            html += '<div class="kana-cell-empty" aria-hidden="true"></div>';
            continue;
          }
          var rec = summary.kanaMap[item.id];
          var lv = rec ? rec.level : 0;
          var mainGlyph = state.chartScript === "kata" ? item.kata : item.hira;
          var subGlyph = state.chartScript === "both" ? item.kata : "";
          var origin = state.chartScript === "kata" ? item.kataOrigin : item.hiraOrigin;

          html += '<button type="button" class="kana-cell lv' + lv + '" data-kana-id="' + item.id + '">';
          if (lv >= 3) html += '<span class="kana-lv-stamp" title="已精通"></span>';
          html += '  <span class="kana-origin-mini" title="漢字字源">' + esc(origin) + '</span>';
          html += '  <div><span class="kana-glyph-main">' + esc(mainGlyph) + '</span>' + (subGlyph ? '<span class="kana-glyph-sub">' + esc(subGlyph) + '</span>' : '') + '</div>';
          html += '  <span class="kana-romaji">' + esc(item.romaji) + '</span>';
          html += '</button>';
        }
        html += '</div>';
      }
      html += '</div>';
    } else if (state.chartCategory === "dakuon") {
      html += '<p class="section-sub" style="margin-bottom:12px;">濁音是在清音右上角加上「゛（濁點）」，半濁音則是加上「゜（半濁點）」。點擊即可聽發音。</p>';
      for (var d = 0; d < DATA.DAKUON.length; d++) {
        var dRow = DATA.DAKUON[d];
        html += '<div class="sub-grid-5">';
        html += '  <div class="kana-row-tag">' + esc(dRow.row) + '</div>';
        for (var di = 0; di < dRow.items.length; di++) {
          var dItem = dRow.items[di];
          var dMain = state.chartScript === "kata" ? dItem.kata : dItem.hira;
          var dSub = state.chartScript === "both" ? dItem.kata : "";
          html += '<button type="button" class="kana-cell kana-cell-compact" data-speak="' + esc(dItem.hira) + '">';
          html += '  <div><span class="kana-glyph-main">' + esc(dMain) + '</span>' + (dSub ? '<span class="kana-glyph-sub">' + esc(dSub) + '</span>' : '') + '</div>';
          html += '  <span class="kana-romaji">' + esc(dItem.romaji) + '</span>';
          html += '</button>';
        }
        html += '</div>';
      }
    } else {
      html += '<p class="section-sub" style="margin-bottom:12px;">拗音是「い段假名」加上小寫的「ゃ、ゅ、ょ」，兩字合念成一拍。點擊即可聽發音。</p>';
      for (var y = 0; y < DATA.YOUON.length; y++) {
        var yRow = DATA.YOUON[y];
        html += '<div class="sub-grid-3">';
        html += '  <div class="kana-row-tag">' + esc(yRow.row) + '</div>';
        for (var yi = 0; yi < yRow.items.length; yi++) {
          var yItem = yRow.items[yi];
          var yMain = state.chartScript === "kata" ? yItem.kata : yItem.hira;
          var ySub = state.chartScript === "both" ? yItem.kata : "";
          html += '<button type="button" class="kana-cell kana-cell-compact" data-speak="' + esc(yItem.hira) + '">';
          html += '  <div><span class="kana-glyph-main">' + esc(yMain) + '</span>' + (ySub ? '<span class="kana-glyph-sub">' + esc(ySub) + '</span>' : '') + '</div>';
          html += '  <span class="kana-romaji">' + esc(yItem.romaji) + '</span>';
          html += '</button>';
        }
        html += '</div>';
      }
    }

    html += '</section>';
    rootEl.innerHTML = html;
  }

  /* ---------- Detail Modal + KanjiVG Stroke Order + Canvas Tracing Pad ---------- */
  var activeStrokeTimers = [];
  var modalKeyHandler = null;

  function clearStrokeTimers() {
    for (var i = 0; i < activeStrokeTimers.length; i++) {
      clearTimeout(activeStrokeTimers[i]);
    }
    activeStrokeTimers = [];
  }

  function openKanaModal(kanaId, modalOpts) {
    var item = DATA.BY_ID[kanaId];
    if (!item || !modalBackdrop || !modalContent) return;

    var seionIdx = DATA.SEION.findIndex(function (x) { return x.id === item.id; });
    var prevItem = DATA.SEION[(seionIdx - 1 + DATA.SEION.length) % DATA.SEION.length];
    var nextItem = DATA.SEION[(seionIdx + 1) % DATA.SEION.length];

    STORE.markSeen(item.id);
    AUDIO.speak(item.hira);
    AUDIO.sfxClick();

    var traceScript = (modalOpts && modalOpts.traceScript) ? modalOpts.traceScript : (state.chartScript === "kata" ? "kata" : "hira");
    var showGuide = (modalOpts && typeof modalOpts.showGuide === "boolean") ? modalOpts.showGuide : true;
    var showNumbers = (modalOpts && typeof modalOpts.showNumbers === "boolean") ? modalOpts.showNumbers : true;
    var stepIdx = -1; // -1 = resting (show base guide), 0..N-1 = highlighted stroke

    function navigateToKana(targetItem) {
      openKanaModal(targetItem.id, {
        traceScript: traceScript,
        showGuide: showGuide,
        showNumbers: showNumbers
      });
      if (modalContent) modalContent.scrollTop = 0;
    }

    function getStrokeData(ch) {
      var bank = global.KANA_STROKES || {};
      return bank[ch] || null;
    }

    function buildStrokeSvg(strokeData) {
      if (!strokeData || !strokeData.p) return "";
      var paths = strokeData.p;
      var nums = strokeData.n || [];
      var svg = '<svg id="trace-stroke-svg" class="trace-stroke-svg" viewBox="0 0 109 109" aria-label="筆順圖解">';

      if (showGuide) {
        for (var i = 0; i < paths.length; i++) {
          svg += '<path class="stroke-base" d="' + esc(paths[i]) + '"/>';
        }
      }

      // Highlighted strokes (when playing or stepping)
      if (stepIdx >= 0) {
        for (var j = 0; j < paths.length; j++) {
          if (j < stepIdx) {
            svg += '<path class="stroke-done" d="' + esc(paths[j]) + '"/>';
          } else if (j === stepIdx) {
            svg += '<path id="stroke-active-path" class="stroke-active" d="' + esc(paths[j]) + '"/>';
          }
        }
      }

      if (showNumbers) {
        for (var k = 0; k < nums.length; k++) {
          var pt = nums[k];
          var cls = "stroke-num" + (k === stepIdx ? " is-current" : "");
          svg += '<text class="' + cls + '" x="' + pt[0] + '" y="' + pt[1] + '">' + (k + 1) + '</text>';
        }
      }

      svg += '<circle id="stroke-start-dot" class="stroke-start-dot is-hidden" r="3.4" cx="0" cy="0"/>';
      svg += '</svg>';
      return svg;
    }

    function animateActiveStroke(durationMs) {
      var activePath = document.getElementById("stroke-active-path");
      var dot = document.getElementById("stroke-start-dot");
      if (!activePath || typeof activePath.getTotalLength !== "function") return;
      var len = activePath.getTotalLength();
      if (dot && typeof activePath.getPointAtLength === "function") {
        var startPt = activePath.getPointAtLength(0);
        dot.setAttribute("cx", String(startPt.x));
        dot.setAttribute("cy", String(startPt.y));
        dot.classList.remove("is-hidden");
      }
      activePath.style.transition = "none";
      activePath.style.strokeDasharray = String(len);
      activePath.style.strokeDashoffset = String(len);
      // Force layout reflow
      activePath.getBoundingClientRect();
      activePath.style.transition = "stroke-dashoffset " + (durationMs || 520) + "ms ease-in-out";
      activePath.style.strokeDashoffset = "0";
    }

    function refreshStrokeLayerOnly(shouldAnimate) {
      var traceChar = traceScript === "kata" ? item.kata : item.hira;
      var sData = getStrokeData(traceChar);
      var host = document.getElementById("trace-stroke-host");
      var statusEl = document.getElementById("stroke-status-text");
      if (host) host.innerHTML = buildStrokeSvg(sData);
      if (statusEl && sData) {
        if (stepIdx >= 0) {
          statusEl.textContent = "第 " + (stepIdx + 1) + " / " + sData.p.length + " 筆（紅點為起筆位置）";
        } else {
          statusEl.textContent = "共 " + sData.p.length + " 筆・點「▶ 播放筆順」看動畫，或直接於格子內手寫描紅";
        }
      }
      if (shouldAnimate && stepIdx >= 0) animateActiveStroke(520);
    }

    function playFullStrokeAnimation() {
      clearStrokeTimers();
      var traceChar = traceScript === "kata" ? item.kata : item.hira;
      var sData = getStrokeData(traceChar);
      if (!sData || !sData.p.length) return;
      AUDIO.sfxClick();
      var total = sData.p.length;
      for (var i = 0; i < total; i++) {
        (function (idx) {
          var t = setTimeout(function () {
            stepIdx = idx;
            refreshStrokeLayerOnly(true);
          }, idx * 720);
          activeStrokeTimers.push(t);
        })(i);
      }
      var endT = setTimeout(function () {
        var statusEl = document.getElementById("stroke-status-text");
        if (statusEl) statusEl.textContent = "筆順示範完成（共 " + total + " 筆），現在可以直接在格子裡描寫！";
      }, total * 720 + 450);
      activeStrokeTimers.push(endT);
    }

    function renderModalInner() {
      clearStrokeTimers();
      var traceChar = traceScript === "kata" ? item.kata : item.hira;
      var sData = getStrokeData(traceChar);
      var strokeCount = sData && sData.p ? sData.p.length : 0;

      var html = "";
      html += '<div class="modal-top">';
      html += '  <div class="modal-glyph-pair">';
      html += '    <span id="modal-kana-title" class="modal-big-char">' + esc(item.hira) + '</span>';
      html += '    <span class="modal-alt-char">' + esc(item.kata) + '</span>';
      html += '    <div><span class="modal-romaji-pill">' + esc(item.romaji) + '</span></div>';
      html += '  </div>';
      html += '  <div style="display:flex;gap:8px;">';
      html += '    <button type="button" class="btn btn-primary btn-sm" id="modal-speak-btn">🔊 發音</button>';
      html += '    <button type="button" class="btn btn-sm" id="modal-close-btn" aria-label="關閉">✕</button>';
      html += '  </div>';
      html += '</div>';

      html += '<div class="origin-strip">';
      html += '  <div class="origin-box"><div class="origin-head"><span>平假名字源</span><span class="origin-kanji">' + esc(item.hiraOrigin) + ' → ' + esc(item.hira) + '</span></div><p class="origin-text">' + esc(item.hiraMnemonic) + '</p></div>';
      html += '  <div class="origin-box"><div class="origin-head"><span>片假名字源</span><span class="origin-kanji">' + esc(item.kataOrigin) + ' → ' + esc(item.kata) + '</span></div><p class="origin-text">' + esc(item.kataMnemonic) + '</p></div>';
      html += '</div>';

      html += '<div class="pron-tip"><strong>發音撇步：</strong>' + esc(item.zhHint) + '</div>';

      html += '<div class="word-list">';
      for (var i = 0; i < item.words.length; i++) {
        var w = item.words[i];
        html += '<button type="button" class="word-pill" data-modal-speak="' + esc(w.jp) + '">';
        html += '  <div><div class="word-jp">' + esc(w.jp) + (w.kanji ? ' <small style="font-weight:400;color:var(--ink-muted)">(' + esc(w.kanji) + ')</small>' : '') + '</div><div class="word-zh">' + esc(w.zh) + '・' + esc(w.romaji) + '</div></div>';
        html += '  <span aria-hidden="true">🔊</span>';
        html += '</button>';
      }
      html += '</div>';

      html += '<div class="trace-section">';
      html += '  <div class="trace-head">';
      html += '    <strong style="font-size:14px;">和紙筆順教學與描紅' + (strokeCount ? '（共 ' + strokeCount + ' 筆）' : '') + '</strong>';
      html += '    <div style="display:flex;gap:6px;flex-wrap:wrap;">';
      html += '      <button type="button" class="btn btn-sm" id="trace-toggle-script">切換：' + (traceScript === "hira" ? "片假名 " + esc(item.kata) : "平假名 " + esc(item.hira)) + '</button>';
      html += '      <button type="button" class="btn btn-sm" id="trace-clear-btn">清除筆跡</button>';
      html += '    </div>';
      html += '  </div>';
      html += '  <div class="trace-canvas-wrap">';
      html += '    <svg class="trace-grid-svg" viewBox="0 0 210 210" aria-hidden="true"><line x1="105" y1="0" x2="105" y2="210" stroke="#DED7C8" stroke-dasharray="4 4"/><line x1="0" y1="105" x2="210" y2="105" stroke="#DED7C8" stroke-dasharray="4 4"/></svg>';
      if (sData) {
        html += '    <div id="trace-stroke-host">' + buildStrokeSvg(sData) + '</div>';
      } else {
        html += '    <div class="trace-watermark ' + (showGuide ? "" : "is-hidden") + '">' + esc(traceChar) + '</div>';
      }
      html += '    <canvas id="trace-canvas" class="trace-canvas" width="420" height="420"></canvas>';
      html += '  </div>';
      if (sData) {
        html += '  <div id="stroke-status-text" class="stroke-status">共 ' + strokeCount + ' 筆・點「▶ 播放筆順」看動畫，或直接於格子內手寫描紅</div>';
        html += '  <div class="stroke-controls">';
        html += '    <button type="button" class="btn btn-primary btn-sm" id="stroke-play-btn">▶ 播放筆順</button>';
        html += '    <button type="button" class="btn btn-sm" id="stroke-prev-btn">◀ 上一筆</button>';
        html += '    <button type="button" class="btn btn-sm" id="stroke-next-btn">下一筆 ▶</button>';
        html += '    <button type="button" class="btn btn-sm" id="trace-toggle-num">' + (showNumbers ? "隱藏編號" : "顯示編號") + '</button>';
        html += '    <button type="button" class="btn btn-sm" id="trace-toggle-guide">' + (showGuide ? "隱藏底字" : "顯示底字") + '</button>';
        html += '  </div>';
      }
      html += '</div>';

      // Sticky Prev / Back / Next Kana Footer Navigation
      var prevGlyph = traceScript === "kata" ? prevItem.kata : prevItem.hira;
      var nextGlyph = traceScript === "kata" ? nextItem.kata : nextItem.hira;
      var rowMeta = DATA.ROWS.find(function (r) { return r.id === item.row; });
      var nextRowChanged = nextItem.row !== item.row;
      var nextRowMeta = nextRowChanged ? DATA.ROWS.find(function (r) { return r.id === nextItem.row; }) : null;

      html += '<div class="modal-footer-nav" aria-label="切換上下一個假名">';
      html += '  <button type="button" class="modal-nav-btn" id="modal-prev-kana" title="上一個假名（鍵盤 ←）">';
      html += '    <span>←</span><span class="modal-nav-glyph">' + esc(prevGlyph) + '</span><span>(' + esc(prevItem.romaji) + ')</span>';
      html += '  </button>';
      html += '  <button type="button" class="modal-nav-center" id="modal-back-chart" title="返回五十音圖鑑">';
      html += '    <span>' + (rowMeta ? esc(rowMeta.label) : "") + '・' + (seionIdx + 1) + '/' + DATA.SEION.length + '</span>';
      html += '    <span style="text-decoration:underline;">回圖鑑</span>';
      html += '  </button>';
      html += '  <button type="button" class="modal-nav-btn is-next" id="modal-next-kana" title="下一個假名（鍵盤 →）">';
      html += '    <span class="modal-nav-glyph">' + esc(nextGlyph) + '</span><span>(' + esc(nextItem.romaji) + ')' + (nextRowMeta ? '・' + esc(nextRowMeta.label) : '') + '</span><span>→</span>';
      html += '  </button>';
      html += '</div>';

      modalContent.innerHTML = html;
      bindModalEvents();
      initTraceCanvas();
    }

    function bindModalEvents() {
      var closeBtn = document.getElementById("modal-close-btn");
      var speakBtn = document.getElementById("modal-speak-btn");
      var scriptBtn = document.getElementById("trace-toggle-script");
      var guideBtn = document.getElementById("trace-toggle-guide");
      var numBtn = document.getElementById("trace-toggle-num");
      var clearBtn = document.getElementById("trace-clear-btn");
      var playBtn = document.getElementById("stroke-play-btn");
      var prevBtn = document.getElementById("stroke-prev-btn");
      var nextBtn = document.getElementById("stroke-next-btn");
      var prevKanaBtn = document.getElementById("modal-prev-kana");
      var nextKanaBtn = document.getElementById("modal-next-kana");
      var backChartBtn = document.getElementById("modal-back-chart");

      if (closeBtn) closeBtn.addEventListener("click", closeKanaModal);
      if (backChartBtn) backChartBtn.addEventListener("click", closeKanaModal);
      if (prevKanaBtn) prevKanaBtn.addEventListener("click", function () { navigateToKana(prevItem); });
      if (nextKanaBtn) nextKanaBtn.addEventListener("click", function () { navigateToKana(nextItem); });
      if (speakBtn) speakBtn.addEventListener("click", function () { AUDIO.speak(item.hira); });
      if (scriptBtn) scriptBtn.addEventListener("click", function () {
        traceScript = traceScript === "hira" ? "kata" : "hira";
        stepIdx = -1;
        renderModalInner();
      });
      if (guideBtn) guideBtn.addEventListener("click", function () {
        showGuide = !showGuide;
        guideBtn.textContent = showGuide ? "隱藏底字" : "顯示底字";
        refreshStrokeLayerOnly(false);
      });
      if (numBtn) numBtn.addEventListener("click", function () {
        showNumbers = !showNumbers;
        numBtn.textContent = showNumbers ? "隱藏編號" : "顯示編號";
        refreshStrokeLayerOnly(false);
      });
      if (clearBtn) clearBtn.addEventListener("click", function () {
        var cv = document.getElementById("trace-canvas");
        if (cv) cv.getContext("2d").clearRect(0, 0, cv.width, cv.height);
        AUDIO.sfxClick();
      });
      if (playBtn) playBtn.addEventListener("click", playFullStrokeAnimation);
      if (prevBtn) prevBtn.addEventListener("click", function () {
        clearStrokeTimers();
        var traceChar = traceScript === "kata" ? item.kata : item.hira;
        var sData = getStrokeData(traceChar);
        if (!sData) return;
        stepIdx = stepIdx <= 0 ? sData.p.length - 1 : stepIdx - 1;
        AUDIO.sfxClick();
        refreshStrokeLayerOnly(true);
      });
      if (nextBtn) nextBtn.addEventListener("click", function () {
        clearStrokeTimers();
        var traceChar = traceScript === "kata" ? item.kata : item.hira;
        var sData = getStrokeData(traceChar);
        if (!sData) return;
        stepIdx = (stepIdx + 1) % sData.p.length;
        AUDIO.sfxClick();
        refreshStrokeLayerOnly(true);
      });

      var wordBtns = modalContent.querySelectorAll("[data-modal-speak]");
      for (var i = 0; i < wordBtns.length; i++) {
        wordBtns[i].addEventListener("click", function (ev) {
          var txt = ev.currentTarget.getAttribute("data-modal-speak");
          AUDIO.speak(txt);
        });
      }
    }

    function initTraceCanvas() {
      var cv = document.getElementById("trace-canvas");
      if (!cv) return;
      var ctx = cv.getContext("2d");
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#1F2421";
      ctx.lineWidth = 14;

      var drawing = false;
      function getPos(e) {
        var rect = cv.getBoundingClientRect();
        var scaleX = cv.width / rect.width;
        var scaleY = cv.height / rect.height;
        return {
          x: (e.clientX - rect.left) * scaleX,
          y: (e.clientY - rect.top) * scaleY
        };
      }

      cv.addEventListener("pointerdown", function (e) {
        drawing = true;
        cv.setPointerCapture(e.pointerId);
        var p = getPos(e);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      });
      cv.addEventListener("pointermove", function (e) {
        if (!drawing) return;
        var p = getPos(e);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      });
      cv.addEventListener("pointerup", function () { drawing = false; });
      cv.addEventListener("pointercancel", function () { drawing = false; });
    }

    if (modalKeyHandler) {
      document.removeEventListener("keydown", modalKeyHandler);
    }
    modalKeyHandler = function (e) {
      if (!modalBackdrop || modalBackdrop.classList.contains("is-hidden")) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        navigateToKana(prevItem);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        navigateToKana(nextItem);
      }
    };
    document.addEventListener("keydown", modalKeyHandler);

    renderModalInner();
    modalBackdrop.classList.remove("is-hidden");
  }

  function closeKanaModal() {
    clearStrokeTimers();
    if (modalKeyHandler) {
      document.removeEventListener("keydown", modalKeyHandler);
      modalKeyHandler = null;
    }
    if (modalBackdrop) modalBackdrop.classList.add("is-hidden");
    if (state.tab === "chart") renderChart();
  }

  /* ========================================================================
     TAB 2: 分行道場 (Drops-style 3-Stage Row Micro-Lessons)
     ======================================================================== */
  function renderDojo() {
    if (state.activeDojo) {
      renderDojoLesson();
      return;
    }

    var summary = STORE.getMasterySummary(DATA.SEION.map(function (x) { return x.id; }));
    var html = '<section class="washi-card">';
    html += '  <div class="section-head">';
    html += '    <div><h1 class="section-title">分行微課程道場</h1><p class="section-sub">每關只需 2–3 分鐘：先看聯想卡 → 聽音辨字 → 馬上拼出真實日文單字，通關蓋上朱紅「済」印章！</p></div>';
    html += '  </div>';
    html += '  <div class="dojo-grid">';

    for (var i = 0; i < DATA.ROWS.length; i++) {
      var row = DATA.ROWS[i];
      var items = DATA.getRowItems(row.id);
      var cleared = !!summary.clearedRows[row.id];
      var words = DATA.ROW_WORDS[row.id] || [];

      html += '<button type="button" class="dojo-row-card" data-start-dojo="' + row.id + '">';
      html += '  <div class="dojo-card-top">';
      html += '    <div><div class="dojo-row-name">' + esc(row.label) + '</div><div style="font-size:12.5px;color:var(--ink-muted)">' + esc(row.sub) + '</div></div>';
      html += cleared ? '<span class="hanko-cleared" title="已通關">済</span>' : '<span class="stage-pill">開始闖關</span>';
      html += '  </div>';
      html += '  <div class="dojo-kana-preview">' + items.map(function (x) { return esc(x.hira); }).join(" ") + '</div>';
      html += '  <div style="font-size:12.5px;color:var(--ink-secondary);">可拼單字：' + words.slice(0, 3).map(function (w) { return esc(w.jp) + "(" + esc(w.zh) + ")"; }).join("、") + '</div>';
      html += '</button>';
    }

    html += '  </div>';
    html += '</section>';
    rootEl.innerHTML = html;
  }

  function startDojoRow(rowId) {
    var row = DATA.ROWS.find(function (r) { return r.id === rowId; });
    var items = DATA.getRowItems(rowId);
    var words = shuffle(DATA.ROW_WORDS[rowId] || []).slice(0, 3);
    state.tab = "dojo";
    syncNavActive();
    state.activeDojo = {
      row: row,
      items: items,
      quizItems: shuffle(items.concat(items.slice(0, Math.max(0, 5 - items.length)))).slice(0, 5),
      words: words,
      stage: "intro", // intro | listen | build | done
      idx: 0,
      combo: 0,
      correctCount: 0,
      feedback: null,
      options: [],
      built: [],
      tileBank: []
    };
    AUDIO.speak(items[0].hira);
    renderDojoLesson();
  }

  function prepareDojoListenQuestion(d) {
    var target = d.quizItems[d.idx];
    var pool = d.items.filter(function (x) { return x.id !== target.id; });
    if (pool.length < 3) {
      var extra = shuffle(DATA.SEION.filter(function (x) { return x.row !== d.row.id; }));
      pool = pool.concat(extra);
    }
    d.options = shuffle([target].concat(shuffle(pool).slice(0, 3)));
    d.feedback = null;
    AUDIO.speak(target.hira);
  }

  function prepareDojoBuildWord(d) {
    var word = d.words[d.idx];
    var distractors = shuffle(d.items.map(function (x) { return x.hira; }).filter(function (ch) {
      return word.chars.indexOf(ch) === -1;
    })).slice(0, 3);
    var tiles = shuffle(word.chars.concat(distractors)).map(function (ch, idx) {
      return { ch: ch, uid: idx, used: false };
    });
    d.built = [];
    d.tileBank = tiles;
    d.feedback = null;
    AUDIO.speak(word.jp);
  }

  function renderDojoLesson() {
    var d = state.activeDojo;
    var totalSteps = d.items.length + d.quizItems.length + d.words.length;
    var currentStep = d.stage === "intro" ? d.idx
      : d.stage === "listen" ? d.items.length + d.idx
      : d.stage === "build" ? d.items.length + d.quizItems.length + d.idx
      : totalSteps;
    var pct = Math.round((currentStep / Math.max(totalSteps, 1)) * 100);

    var stageLabel = d.stage === "intro" ? "步驟 1/3・認識假名"
      : d.stage === "listen" ? "步驟 2/3・聽音選字"
      : d.stage === "build" ? "步驟 3/3・拼出真單字"
      : "通關蓋章！";

    var html = '<section class="washi-card">';
    html += '  <div class="lesson-bar">';
    html += '    <button type="button" class="btn btn-sm" data-action="exit-dojo">← 返回</button>';
    html += '    <div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>';
    html += '    <span class="stage-pill">' + stageLabel + '</span>';
    html += '  </div>';

    if (d.stage === "intro") {
      var item = d.items[d.idx];
      STORE.markSeen(item.id);
      html += '<div class="intro-card">';
      html += '  <div style="font-size:13px;color:var(--ink-muted);margin-bottom:6px;">' + esc(d.row.label) + '（' + (d.idx + 1) + ' / ' + d.items.length + '）— 點擊假名重聽發音</div>';
      html += '  <div class="intro-giant" data-speak="' + esc(item.hira) + '">' + esc(item.hira) + '<span class="intro-kata">' + esc(item.kata) + '</span></div>';
      html += '  <div style="margin:8px 0 14px;"><span class="modal-romaji-pill">' + esc(item.romaji) + '</span> <button type="button" class="btn btn-sm" data-speak="' + esc(item.hira) + '">🔊 聽發音</button></div>';
      html += '  <div class="origin-box" style="text-align:left;max-width:480px;margin:0 auto 12px;"><div class="origin-head"><span>字源聯想</span><span class="origin-kanji">' + esc(item.hiraOrigin) + ' → ' + esc(item.hira) + '</span></div><p class="origin-text">' + esc(item.hiraMnemonic) + '</p></div>';
      html += '  <div class="pron-tip" style="text-align:left;max-width:480px;margin:0 auto 16px;"><strong>發音提示：</strong>' + esc(item.zhHint) + '</div>';
      html += '  <button type="button" class="btn btn-primary" data-dojo-next-intro="1">' + (d.idx + 1 < d.items.length ? "下一個假名 →" : "進入聽音測驗 →") + '</button>';
      html += '</div>';
    } else if (d.stage === "listen") {
      var target = d.quizItems[d.idx];
      html += '<div class="quiz-prompt-box">';
      html += '  <div style="font-size:13px;color:var(--ink-muted);margin-bottom:10px;">請聽發音，選出正確的假名（第 ' + (d.idx + 1) + ' / ' + d.quizItems.length + ' 題）</div>';
      html += '  <button type="button" class="quiz-audio-btn" data-speak="' + esc(target.hira) + '" aria-label="播放發音">🔊</button>';
      html += '</div>';
      html += '<div class="quiz-options">';
      for (var i = 0; i < d.options.length; i++) {
        var opt = d.options[i];
        var cls = "quiz-opt";
        if (d.feedback) {
          if (opt.id === target.id) cls += " is-correct";
          else if (d.feedback.picked === opt.id) cls += " is-wrong";
        }
        html += '<button type="button" class="' + cls + '" data-dojo-pick="' + opt.id + '" ' + (d.feedback ? "disabled" : "") + '>';
        html += '  <span>' + esc(opt.hira) + '</span>';
        if (d.feedback) html += '<span style="font-size:13px;font-family:var(--font-sans);color:var(--ink-muted)">' + esc(opt.romaji) + '</span>';
        html += '</button>';
      }
      html += '</div>';
      if (d.feedback) {
        html += '<div class="quiz-feedback ' + (d.feedback.ok ? "ok" : "ng") + '">' + esc(d.feedback.msg) + '</div>';
        html += '<div style="text-align:center;margin-top:14px;"><button type="button" class="btn btn-primary" data-dojo-next-listen="1">繼續 →</button></div>';
      }
    } else if (d.stage === "build") {
      var word = d.words[d.idx];
      html += '<div class="quiz-prompt-box">';
      html += '  <div style="font-size:13px;color:var(--ink-muted);margin-bottom:6px;">學以致用！拼出這個日文單字（第 ' + (d.idx + 1) + ' / ' + d.words.length + ' 題）</div>';
      html += '  <div style="font-family:var(--font-serif);font-size:28px;font-weight:700;margin-bottom:8px;">' + esc(word.zh) + (word.kanji ? ' <small style="font-size:16px;color:var(--ink-muted)">（' + esc(word.kanji) + '）</small>' : '') + '</div>';
      html += '  <button type="button" class="btn btn-sm" data-speak="' + esc(word.jp) + '">🔊 聽單字發音</button>';
      html += '</div>';

      html += '<div class="puzzle-slots">';
      for (var s = 0; s < word.chars.length; s++) {
        var placed = d.built[s];
        html += '<button type="button" class="puzzle-slot ' + (placed ? "is-filled" : "") + '" data-dojo-unbuild="' + s + '">' + (placed ? esc(placed.ch) : "") + '</button>';
      }
      html += '</div>';

      html += '<div class="puzzle-bank">';
      for (var t = 0; t < d.tileBank.length; t++) {
        var tile = d.tileBank[t];
        html += '<button type="button" class="puzzle-tile" data-dojo-tile="' + tile.uid + '" ' + (tile.used || d.feedback ? "disabled" : "") + '>' + esc(tile.ch) + '</button>';
      }
      html += '</div>';

      if (d.feedback) {
        html += '<div class="quiz-feedback ' + (d.feedback.ok ? "ok" : "ng") + '">' + esc(d.feedback.msg) + '</div>';
        html += '<div style="text-align:center;margin-top:14px;"><button type="button" class="btn btn-primary" data-dojo-next-build="1">' + (d.feedback.ok ? "繼續 →" : "重試這一題") + '</button></div>';
      }
    } else if (d.stage === "done") {
      html += '<div class="intro-card">';
      html += '  <div style="margin-bottom:14px;"><span class="hanko-cleared is-slam" style="width:74px;height:74px;font-size:34px;border-width:3px;">済</span></div>';
      html += '  <h2 style="font-family:var(--font-serif);margin:0 0 6px;">' + esc(d.row.label) + ' 道場通關！</h2>';
      html += '  <p style="color:var(--ink-secondary);margin:0 0 18px;">已獲得朱紅印章，並學會用這行假名拼出 ' + d.words.map(function (w) { return "「" + esc(w.jp) + "」"; }).join("、") + '！</p>';
      html += '  <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">';
      html += '    <button type="button" class="btn" data-action="exit-dojo">回道場選單</button>';
      html += '    <button type="button" class="btn btn-primary" data-tab="arena">去趣味挑戰場試身手 →</button>';
      html += '  </div>';
      html += '</div>';
    }

    html += '</section>';
    rootEl.innerHTML = html;
  }

  /* ========================================================================
     TAB 3: 趣味挑戰 (4 Mini-Games: Blitz, Twin Showdown, Match, Word Puzzle)
     ======================================================================== */
  function renderArena() {
    if (state.activeGame) {
      if (state.activeGame.type === "blitz") renderBlitzGame();
      else if (state.activeGame.type === "twin") renderTwinGame();
      else if (state.activeGame.type === "match") renderMatchGame();
      else if (state.activeGame.type === "puzzle") renderPuzzleGame();
      else if (state.activeGame.type === "weak") renderWeakDrillGame();
      return;
    }

    var summary = STORE.getMasterySummary(DATA.SEION.map(function (x) { return x.id; }));
    var html = '<section class="washi-card">';
    html += '  <div class="section-head">';
    html += '    <div><h1 class="section-title">趣味挑戰場</h1><p class="section-sub">把枯燥背誦變成 1 分鐘微遊戲！所有答題紀錄都會自動更新圖鑑熟練度。</p></div>';
    html += '    <div class="segmented" role="group" aria-label="挑戰字體">';
    html += '      <button type="button" class="seg-btn ' + (state.arenaScript === "hira" ? "is-active" : "") + '" data-arena-script="hira">平假名</button>';
    html += '      <button type="button" class="seg-btn ' + (state.arenaScript === "kata" ? "is-active" : "") + '" data-arena-script="kata">片假名</button>';
    html += '      <button type="button" class="seg-btn ' + (state.arenaScript === "mix" ? "is-active" : "") + '" data-arena-script="mix">混合</button>';
    html += '    </div>';
    html += '  </div>';

    html += '  <div class="arena-grid">';
    html += '    <button type="button" class="arena-card" data-start-game="blitz">';
    html += '      <div><span class="arena-badge blitz">60 秒連擊</span><h3 style="margin:10px 0 6px;font-family:var(--font-serif);">聽音閃電戰</h3><p style="margin:0;font-size:13.5px;color:var(--ink-secondary);">聽到發音馬上選出正確假名，連擊 Combo 越高分數加乘越快！</p></div>';
    html += '      <div style="font-size:12.5px;color:var(--indigo);font-weight:700;">最高紀錄：' + summary.stats.bestBlitzScore + ' 分 →</div>';
    html += '    </button>';

    html += '    <button type="button" class="arena-card" data-start-game="twin">';
    html += '      <div><span class="arena-badge twin">必考魔王</span><h3 style="margin:10px 0 6px;font-family:var(--font-serif);">雙胞胎找碴</h3><p style="margin:0;font-size:13.5px;color:var(--ink-secondary);">專攻最容易搞混的字組：あ/お、ぬ/め、わ/ね/れ、シ/ツ/ソ/ン，附即時辨別口訣！</p></div>';
    html += '      <div style="font-size:12.5px;color:var(--indigo);font-weight:700;">通關次數：' + summary.stats.twinCleared + ' 次 →</div>';
    html += '    </button>';

    html += '    <button type="button" class="arena-card" data-start-game="match">';
    html += '      <div><span class="arena-badge match">平片對應</span><h3 style="margin:10px 0 6px;font-family:var(--font-serif);">平片消消樂</h3><p style="margin:0;font-size:13.5px;color:var(--ink-secondary);">把 6 組平假名與片假名配對消除，邊消邊聽發音，練出直覺反應。</p></div>';
    html += '      <div style="font-size:12.5px;color:var(--indigo);font-weight:700;">通關次數：' + summary.stats.matchCleared + ' 次 →</div>';
    html += '    </button>';

    html += '    <button type="button" class="arena-card" data-start-game="puzzle">';
    html += '      <div><span class="arena-badge puzzle">真實單字</span><h3 style="margin:10px 0 6px;font-family:var(--font-serif);">單字積木拼圖</h3><p style="margin:0;font-size:13.5px;color:var(--ink-secondary);">看中文＋聽發音，用假名積木拼出壽司、櫻花、拉麵等 28 個生活單字！</p></div>';
    html += '      <div style="font-size:12.5px;color:var(--indigo);font-weight:700;">通關次數：' + summary.stats.puzzleCleared + ' 次 →</div>';
    html += '    </button>';
    html += '  </div>';
    html += '</section>';
    rootEl.innerHTML = html;
  }

  /* --- Game 1: 60s Audio Blitz --- */
  function startBlitzGame() {
    clearBlitzTimer();
    var g = {
      type: "blitz",
      timeLeft: 60,
      score: 0,
      combo: 0,
      maxCombo: 0,
      correct: 0,
      wrong: 0,
      done: false,
      target: null,
      script: "hira",
      options: [],
      lastWrongId: null
    };
    state.activeGame = g;
    nextBlitzQuestion(g);
    state.blitzTimerId = setInterval(function () {
      if (!state.activeGame || state.activeGame.type !== "blitz" || state.activeGame.done) {
        clearBlitzTimer();
        return;
      }
      state.activeGame.timeLeft -= 1;
      if (state.activeGame.timeLeft <= 0) {
        state.activeGame.timeLeft = 0;
        state.activeGame.done = true;
        clearBlitzTimer();
        STORE.recordBlitzScore(state.activeGame.score, state.activeGame.maxCombo);
        AUDIO.sfxStamp();
        renderBlitzGame();
      } else {
        var el = document.getElementById("blitz-timer-val");
        if (el) el.textContent = String(state.activeGame.timeLeft) + "s";
      }
    }, 1000);
    renderBlitzGame();
  }

  function nextBlitzQuestion(g) {
    var pool = shuffle(DATA.SEION);
    g.target = pool[0];
    g.script = pickScript(state.arenaScript);
    g.options = shuffle(pool.slice(0, 4));
    g.lastWrongId = null;
    AUDIO.speak(g.target.hira);
  }

  function renderBlitzGame() {
    var g = state.activeGame;
    var html = '<section class="washi-card">';
    html += '  <div class="game-hud">';
    html += '    <button type="button" class="btn btn-sm" data-action="exit-game">← 結束</button>';
    html += '    <div class="hud-stat">剩餘<strong id="blitz-timer-val">' + g.timeLeft + 's</strong></div>';
    html += '    <div class="hud-stat">分數<strong>' + g.score + '</strong></div>';
    html += '    ' + (g.combo >= 2 ? '<span class="combo-badge is-pop">' + g.combo + ' COMBO!</span>' : '<span class="hud-stat">連擊<strong>' + g.combo + '</strong></span>');
    html += '  </div>';

    if (g.done) {
      html += '<div class="intro-card">';
      html += '  <div style="margin-bottom:12px;"><span class="hanko-cleared is-slam" style="width:72px;height:72px;font-size:28px;">完</span></div>';
      html += '  <h2 style="font-family:var(--font-serif);margin:0 0 8px;">閃電戰結束！總分 ' + g.score + ' 分</h2>';
      html += '  <p style="color:var(--ink-secondary);margin:0 0 18px;">答對 ' + g.correct + ' 題、答錯 ' + g.wrong + ' 題、最高連擊 ' + g.maxCombo + ' Combo</p>';
      html += '  <div style="display:flex;justify-content:center;gap:10px;"><button type="button" class="btn" data-action="exit-game">回挑戰場</button><button type="button" class="btn btn-primary" data-start-game="blitz">再戰 60 秒</button></div>';
      html += '</div>';
    } else {
      html += '<div class="quiz-prompt-box">';
      html += '  <div style="font-size:13px;color:var(--ink-muted);margin-bottom:10px;">聽音快速選出正確假名（點喇叭可重播）</div>';
      html += '  <button type="button" class="quiz-audio-btn" data-speak="' + esc(g.target.hira) + '">🔊</button>';
      html += '</div>';
      html += '<div class="quiz-options">';
      for (var i = 0; i < g.options.length; i++) {
        var opt = g.options[i];
        var ch = g.script === "kata" ? opt.kata : opt.hira;
        var cls = "quiz-opt" + (g.lastWrongId === opt.id ? " is-wrong" : "");
        html += '<button type="button" class="' + cls + '" data-blitz-pick="' + opt.id + '">' + esc(ch) + '</button>';
      }
      html += '</div>';
    }

    html += '</section>';
    rootEl.innerHTML = html;
  }

  /* --- Game 2: Twin Confusable Showdown (雙胞胎找碴) --- */
  function startTwinGame(groupId) {
    var groups = groupId
      ? DATA.TWIN_GROUPS.filter(function (x) { return x.id === groupId; })
      : shuffle(DATA.TWIN_GROUPS);
    var questions = [];
    for (var i = 0; i < 8; i++) {
      var grp = groups[i % groups.length];
      var targetId = grp.ids[Math.floor(Math.random() * grp.ids.length)];
      questions.push({
        group: grp,
        target: DATA.BY_ID[targetId],
        options: shuffle(grp.ids.map(function (id) { return DATA.BY_ID[id]; }))
      });
    }
    state.activeGame = {
      type: "twin",
      questions: questions,
      idx: 0,
      correct: 0,
      combo: 0,
      feedback: null,
      done: false
    };
    AUDIO.speak(questions[0].target.hira);
    renderTwinGame();
  }

  function renderTwinGame() {
    var g = state.activeGame;
    var html = '<section class="washi-card">';
    html += '  <div class="game-hud">';
    html += '    <button type="button" class="btn btn-sm" data-action="exit-game">← 返回</button>';
    html += '    <div class="hud-stat">雙胞胎找碴<strong>' + Math.min(g.idx + 1, g.questions.length) + '/' + g.questions.length + '</strong></div>';
    html += '    <div class="hud-stat">答對<strong>' + g.correct + '</strong></div>';
    html += '  </div>';

    if (g.done) {
      html += '<div class="intro-card">';
      html += '  <div style="margin-bottom:12px;"><span class="hanko-cleared is-slam" style="width:72px;height:72px;font-size:28px;">明</span></div>';
      html += '  <h2 style="font-family:var(--font-serif);margin:0 0 8px;">火眼金睛！答對 ' + g.correct + ' / ' + g.questions.length + ' 題</h2>';
      html += '  <p style="color:var(--ink-secondary);margin:0 0 18px;">易混淆假名多看幾次辨別口訣，馬上就能秒認！</p>';
      html += '  <div style="display:flex;justify-content:center;gap:10px;"><button type="button" class="btn" data-action="exit-game">回挑戰場</button><button type="button" class="btn btn-primary" data-start-game="twin">再挑戰一輪</button></div>';
      html += '</div>';
    } else {
      var q = g.questions[g.idx];
      html += '<div class="quiz-prompt-box">';
      html += '  <div style="margin-bottom:8px;"><span class="arena-badge twin">' + esc(q.group.title) + '</span></div>';
      html += '  <div style="font-size:14px;color:var(--ink-muted);margin-bottom:10px;">請找出讀音為 <strong style="color:var(--indigo);font-size:20px;">' + esc(q.target.romaji) + '</strong> 的假名</div>';
      html += '  <button type="button" class="quiz-audio-btn" data-speak="' + esc(q.target.hira) + '">🔊</button>';
      html += '</div>';

      html += '<div class="quiz-options">';
      for (var i = 0; i < q.options.length; i++) {
        var opt = q.options[i];
        var ch = q.group.script === "kata" ? opt.kata : opt.hira;
        var cls = "quiz-opt";
        if (g.feedback) {
          if (opt.id === q.target.id) cls += " is-correct";
          else if (g.feedback.picked === opt.id) cls += " is-wrong";
        }
        html += '<button type="button" class="' + cls + '" data-twin-pick="' + opt.id + '" ' + (g.feedback ? "disabled" : "") + '>';
        html += '  <span>' + esc(ch) + '</span>';
        if (g.feedback) html += '<span style="font-size:13px;font-family:var(--font-sans);color:var(--ink-muted)">' + esc(opt.romaji) + '</span>';
        html += '</button>';
      }
      html += '</div>';

      if (g.feedback) {
        html += '<div class="quiz-feedback ' + (g.feedback.ok ? "ok" : "ng") + '">' + esc(g.feedback.msg) + '</div>';
        html += '<div class="pron-tip" style="margin-top:10px;"><strong>辨別口訣：</strong>' + esc(q.group.tip) + '</div>';
        html += '<div style="text-align:center;margin-top:12px;"><button type="button" class="btn btn-primary" data-twin-next="1">下一題 →</button></div>';
      }
    }

    html += '</section>';
    rootEl.innerHTML = html;
  }

  /* --- Game 3: Hiragana <-> Katakana Match (平片消消樂) --- */
  function startMatchGame() {
    var chosen = shuffle(DATA.SEION).slice(0, 6);
    var tiles = [];
    for (var i = 0; i < chosen.length; i++) {
      tiles.push({ uid: "h-" + chosen[i].id, id: chosen[i].id, char: chosen[i].hira, tag: "平", matched: false });
      tiles.push({ uid: "k-" + chosen[i].id, id: chosen[i].id, char: chosen[i].kata, tag: "片", matched: false });
    }
    state.activeGame = {
      type: "match",
      tiles: shuffle(tiles),
      selectedUid: null,
      wrongUids: [],
      matchedPairs: 0,
      mistakes: 0,
      startAt: Date.now(),
      elapsedSec: 0,
      done: false
    };
    renderMatchGame();
  }

  function renderMatchGame() {
    var g = state.activeGame;
    var html = '<section class="washi-card">';
    html += '  <div class="game-hud">';
    html += '    <button type="button" class="btn btn-sm" data-action="exit-game">← 返回</button>';
    html += '    <div class="hud-stat">已配對<strong>' + g.matchedPairs + '/6</strong></div>';
    html += '    <div class="hud-stat">失誤<strong>' + g.mistakes + '</strong></div>';
    html += '  </div>';

    if (g.done) {
      html += '<div class="intro-card">';
      html += '  <div style="margin-bottom:12px;"><span class="hanko-cleared is-slam" style="width:72px;height:72px;font-size:28px;">合</span></div>';
      html += '  <h2 style="font-family:var(--font-serif);margin:0 0 8px;">全數消除！耗時 ' + g.elapsedSec + ' 秒</h2>';
      html += '  <p style="color:var(--ink-secondary);margin:0 0 18px;">共失誤 ' + g.mistakes + ' 次，平片假名切換越來越流暢了！</p>';
      html += '  <div style="display:flex;justify-content:center;gap:10px;"><button type="button" class="btn" data-action="exit-game">回挑戰場</button><button type="button" class="btn btn-primary" data-start-game="match">再來一局</button></div>';
      html += '</div>';
    } else {
      html += '<p class="section-sub" style="margin-bottom:12px;">點選一個平假名與對應的片假名進行配對消除：</p>';
      html += '<div class="match-grid">';
      for (var i = 0; i < g.tiles.length; i++) {
        var t = g.tiles[i];
        var cls = "match-tile";
        if (t.matched) cls += " is-matched";
        else if (g.wrongUids.indexOf(t.uid) !== -1) cls += " is-wrong";
        else if (g.selectedUid === t.uid) cls += " is-selected";
        html += '<button type="button" class="' + cls + '" data-match-uid="' + t.uid + '">';
        html += '  <span>' + esc(t.char) + '</span><span class="tile-tag">' + t.tag + '</span>';
        html += '</button>';
      }
      html += '</div>';
    }

    html += '</section>';
    rootEl.innerHTML = html;
  }

  /* --- Game 4: Word Tile Puzzle (單字積木拼圖) --- */
  function startPuzzleGame() {
    var filtered = DATA.PUZZLE_WORDS.filter(function (w) {
      if (state.arenaScript === "mix") return true;
      return w.script === state.arenaScript;
    });
    var words = shuffle(filtered).slice(0, 6);
    var g = {
      type: "puzzle",
      words: words,
      idx: 0,
      correct: 0,
      built: [],
      tileBank: [],
      feedback: null,
      done: false
    };
    state.activeGame = g;
    preparePuzzleWord(g);
    renderPuzzleGame();
  }

  function preparePuzzleWord(g) {
    var word = g.words[g.idx];
    var poolChars = DATA.SEION.map(function (x) {
      return word.script === "kata" ? x.kata : x.hira;
    });
    var distractors = shuffle(poolChars.filter(function (ch) {
      return word.chars.indexOf(ch) === -1;
    })).slice(0, 4);
    g.built = [];
    g.tileBank = shuffle(word.chars.concat(distractors)).map(function (ch, idx) {
      return { ch: ch, uid: idx, used: false };
    });
    g.feedback = null;
    AUDIO.speak(word.jp);
  }

  function renderPuzzleGame() {
    var g = state.activeGame;
    var html = '<section class="washi-card">';
    html += '  <div class="game-hud">';
    html += '    <button type="button" class="btn btn-sm" data-action="exit-game">← 返回</button>';
    html += '    <div class="hud-stat">單字拼圖<strong>' + Math.min(g.idx + 1, g.words.length) + '/' + g.words.length + '</strong></div>';
    html += '    <div class="hud-stat">答對<strong>' + g.correct + '</strong></div>';
    html += '  </div>';

    if (g.done) {
      html += '<div class="intro-card">';
      html += '  <div style="margin-bottom:12px;"><span class="hanko-cleared is-slam" style="width:72px;height:72px;font-size:28px;">秀</span></div>';
      html += '  <h2 style="font-family:var(--font-serif);margin:0 0 8px;">拼字完成！成功拼出 ' + g.correct + ' 個單字</h2>';
      html += '  <p style="color:var(--ink-secondary);margin:0 0 18px;">你已經能用五十音讀出生活中的日文詞彙了！</p>';
      html += '  <div style="display:flex;justify-content:center;gap:10px;"><button type="button" class="btn" data-action="exit-game">回挑戰場</button><button type="button" class="btn btn-primary" data-start-game="puzzle">再拼 6 個字</button></div>';
      html += '</div>';
    } else {
      var word = g.words[g.idx];
      html += '<div class="quiz-prompt-box">';
      html += '  <div style="font-size:13px;color:var(--ink-muted);margin-bottom:4px;">' + (word.script === "kata" ? "片假名外來語" : "平假名生活單字") + '</div>';
      html += '  <div style="font-family:var(--font-serif);font-size:30px;font-weight:700;margin-bottom:10px;">' + esc(word.zh) + (word.kanji ? ' <small style="font-size:16px;color:var(--ink-muted)">(' + esc(word.kanji) + ')</small>' : '') + '</div>';
      html += '  <button type="button" class="btn btn-sm" data-speak="' + esc(word.jp) + '">🔊 重聽發音</button>';
      html += '</div>';

      html += '<div class="puzzle-slots">';
      for (var s = 0; s < word.chars.length; s++) {
        var placed = g.built[s];
        html += '<button type="button" class="puzzle-slot ' + (placed ? "is-filled" : "") + '" data-puzzle-unbuild="' + s + '">' + (placed ? esc(placed.ch) : "") + '</button>';
      }
      html += '</div>';

      html += '<div class="puzzle-bank">';
      for (var t = 0; t < g.tileBank.length; t++) {
        var tile = g.tileBank[t];
        html += '<button type="button" class="puzzle-tile" data-puzzle-tile="' + tile.uid + '" ' + (tile.used || g.feedback ? "disabled" : "") + '>' + esc(tile.ch) + '</button>';
      }
      html += '</div>';

      if (g.feedback) {
        html += '<div class="quiz-feedback ' + (g.feedback.ok ? "ok" : "ng") + '">' + esc(g.feedback.msg) + '</div>';
        html += '<div style="text-align:center;margin-top:12px;"><button type="button" class="btn btn-primary" data-puzzle-next="1">' + (g.feedback.ok ? "下一題 →" : "再試一次") + '</button></div>';
      }
    }

    html += '</section>';
    rootEl.innerHTML = html;
  }

  /* --- Game 5: Weak Kana Targeted Drill (弱點特訓) --- */
  function startWeakDrill() {
    var weak = STORE.getWeakestKana(DATA.SEION, 8);
    var items = weak.length > 0 ? weak.map(function (w) { return w.item; }) : shuffle(DATA.SEION).slice(0, 6);
    state.tab = "arena";
    syncNavActive();
    var g = {
      type: "weak",
      items: shuffle(items),
      idx: 0,
      correct: 0,
      options: [],
      feedback: null,
      done: false
    };
    state.activeGame = g;
    prepareWeakQuestion(g);
    renderWeakDrillGame();
  }

  function prepareWeakQuestion(g) {
    var target = g.items[g.idx];
    var distractors = shuffle(DATA.SEION.filter(function (x) { return x.id !== target.id; })).slice(0, 3);
    g.options = shuffle([target].concat(distractors));
    g.feedback = null;
    AUDIO.speak(target.hira);
  }

  function renderWeakDrillGame() {
    var g = state.activeGame;
    var html = '<section class="washi-card">';
    html += '  <div class="game-hud">';
    html += '    <button type="button" class="btn btn-sm" data-tab="record">← 回印章頁</button>';
    html += '    <div class="hud-stat">弱點特訓<strong>' + Math.min(g.idx + 1, g.items.length) + '/' + g.items.length + '</strong></div>';
    html += '    <div class="hud-stat">答對<strong>' + g.correct + '</strong></div>';
    html += '  </div>';

    if (g.done) {
      html += '<div class="intro-card">';
      html += '  <div style="margin-bottom:12px;"><span class="hanko-cleared is-slam" style="width:72px;height:72px;font-size:28px;">克</span></div>';
      html += '  <h2 style="font-family:var(--font-serif);margin:0 0 8px;">弱點特訓完成！答對 ' + g.correct + ' / ' + g.items.length + ' 題</h2>';
      html += '  <div style="display:flex;justify-content:center;gap:10px;margin-top:16px;"><button type="button" class="btn" data-tab="record">查看弱點更新</button><button type="button" class="btn btn-primary" data-start-weak="1">再特訓一次</button></div>';
      html += '</div>';
    } else {
      var target = g.items[g.idx];
      html += '<div class="quiz-prompt-box">';
      html += '  <div style="font-size:13px;color:var(--ink-muted);margin-bottom:10px;">聽音選出正確假名（同時記憶平片假名）</div>';
      html += '  <button type="button" class="quiz-audio-btn" data-speak="' + esc(target.hira) + '">🔊</button>';
      html += '</div>';
      html += '<div class="quiz-options">';
      for (var i = 0; i < g.options.length; i++) {
        var opt = g.options[i];
        var cls = "quiz-opt";
        if (g.feedback) {
          if (opt.id === target.id) cls += " is-correct";
          else if (g.feedback.picked === opt.id) cls += " is-wrong";
        }
        html += '<button type="button" class="' + cls + '" data-weak-pick="' + opt.id + '" ' + (g.feedback ? "disabled" : "") + '>';
        html += '  <span>' + esc(opt.hira) + ' <small style="font-size:20px;color:var(--ink-muted)">' + esc(opt.kata) + '</small></span>';
        if (g.feedback) html += '<span style="font-size:13px;font-family:var(--font-sans);color:var(--ink-muted)">' + esc(opt.romaji) + '</span>';
        html += '</button>';
      }
      html += '</div>';
      if (g.feedback) {
        html += '<div class="quiz-feedback ' + (g.feedback.ok ? "ok" : "ng") + '">' + esc(g.feedback.msg) + '</div>';
        html += '<div class="pron-tip" style="margin-top:10px;"><strong>口訣複習：</strong>' + esc(target.hiraMnemonic) + '</div>';
        html += '<div style="text-align:center;margin-top:12px;"><button type="button" class="btn btn-primary" data-weak-next="1">繼續 →</button></div>';
      }
    }

    html += '</section>';
    rootEl.innerHTML = html;
  }

  /* ========================================================================
     TAB 4: 印章與弱點 (Stamp Wall + Stats + Weak Kana Drill)
     ======================================================================== */
  function renderRecord() {
    var summary = STORE.getMasterySummary(DATA.SEION.map(function (x) { return x.id; }));
    var weak = STORE.getWeakestKana(DATA.SEION, 10);
    var acc = summary.stats.totalAnswered > 0
      ? Math.round((summary.stats.totalCorrect / summary.stats.totalAnswered) * 100)
      : 0;

    var html = "";
    html += '<section class="washi-card">';
    html += '  <div class="section-head"><div><h1 class="section-title">道場印章牆（' + summary.clearedRowCount + ' / 10）</h1><p class="section-sub">完成每一行的「分行道場」即可蓋上一枚朱紅印章。</p></div></div>';
    html += '  <div class="stamp-wall">';
    for (var i = 0; i < DATA.ROWS.length; i++) {
      var row = DATA.ROWS[i];
      var stamped = !!summary.clearedRows[row.id];
      html += '<button type="button" class="stamp-slot ' + (stamped ? "is-stamped" : "") + '" data-start-dojo="' + row.id + '">';
      html += '  <div class="stamp-circle">' + (stamped ? "済" : esc(row.badge)) + '</div>';
      html += '  <span style="font-size:13px;font-weight:700;">' + esc(row.label) + '</span>';
      html += '</button>';
    }
    html += '  </div>';
    html += '</section>';

    html += '<section class="washi-card">';
    html += '  <div class="section-head">';
    html += '    <div><h2 class="section-title">弱點假名自動追蹤</h2><p class="section-sub">答錯或尚未精通的假名會自動出現在這裡。</p></div>';
    html += '    <button type="button" class="btn btn-vermilion btn-sm" data-start-weak="1">開始弱點特訓 →</button>';
    html += '  </div>';
    if (weak.length === 0) {
      html += '<p style="color:var(--ink-muted);margin:0;">目前還沒有弱點紀錄！先去「分行道場」或「趣味挑戰」玩一輪吧。</p>';
    } else {
      html += '<div class="weak-list">';
      for (var w = 0; w < weak.length; w++) {
        var wk = weak[w];
        html += '<button type="button" class="weak-chip" data-kana-id="' + wk.item.id + '">';
        html += '  <span class="weak-char">' + esc(wk.item.hira) + '</span>';
        html += '  <span style="font-size:13px;color:var(--ink-secondary)">' + esc(wk.item.kata) + '・' + esc(wk.item.romaji) + ' <small style="color:var(--vermilion)">(錯 ' + wk.wrong + ')</small></span>';
        html += '</button>';
      }
      html += '</div>';
    }
    html += '</section>';

    html += '<section class="washi-card">';
    html += '  <div class="section-head">';
    html += '    <div><h2 class="section-title">學習統計</h2></div>';
    html += '    <button type="button" class="btn btn-sm" data-action="reset-progress">重設學習紀錄</button>';
    html += '  </div>';
    html += '  <div class="hero-metrics">';
    html += '    <div class="metric-chip"><span class="metric-val">' + summary.stats.totalAnswered + '</span><span class="metric-lbl">累計答題</span></div>';
    html += '    <div class="metric-chip"><span class="metric-val">' + acc + '%</span><span class="metric-lbl">平均正確率</span></div>';
    html += '    <div class="metric-chip"><span class="metric-val">' + summary.stats.bestBlitzScore + '</span><span class="metric-lbl">閃電戰最高分</span></div>';
    html += '    <div class="metric-chip"><span class="metric-val">' + summary.stats.bestCombo + '</span><span class="metric-lbl">最高連擊</span></div>';
    html += '  </div>';
    html += '</section>';

    rootEl.innerHTML = html;
  }

  /* ========================================================================
     Delegated Event Handling (CSP-Safe, Single Listener on rootEl)
     ======================================================================== */
  function handleRootClick(e) {
    var target = e.target.closest("button");
    if (!target) {
      var speakEl = e.target.closest("[data-speak]");
      if (speakEl) AUDIO.speak(speakEl.getAttribute("data-speak"));
      return;
    }

    // Direct tab switch inside workspace
    if (target.hasAttribute("data-tab")) {
      setTab(target.getAttribute("data-tab"));
      return;
    }

    // Speak button
    if (target.hasAttribute("data-speak")) {
      AUDIO.speak(target.getAttribute("data-speak"));
      return;
    }

    // Chart controls
    if (target.hasAttribute("data-cat")) {
      state.chartCategory = target.getAttribute("data-cat");
      AUDIO.sfxClick();
      renderChart();
      return;
    }
    if (target.hasAttribute("data-script")) {
      state.chartScript = target.getAttribute("data-script");
      AUDIO.sfxClick();
      renderChart();
      return;
    }
    if (target.hasAttribute("data-kana-id")) {
      openKanaModal(target.getAttribute("data-kana-id"));
      return;
    }
    if (target.getAttribute("data-action") === "quick-dojo") {
      startDojoRow(target.getAttribute("data-row"));
      return;
    }

    // Dojo controls
    if (target.hasAttribute("data-start-dojo")) {
      startDojoRow(target.getAttribute("data-start-dojo"));
      return;
    }
    if (target.getAttribute("data-action") === "exit-dojo") {
      state.activeDojo = null;
      renderDojo();
      return;
    }
    if (target.hasAttribute("data-dojo-next-intro")) {
      var d = state.activeDojo;
      AUDIO.sfxClick();
      if (d.idx + 1 < d.items.length) {
        d.idx += 1;
        AUDIO.speak(d.items[d.idx].hira);
      } else {
        d.stage = "listen";
        d.idx = 0;
        prepareDojoListenQuestion(d);
      }
      renderDojoLesson();
      return;
    }
    if (target.hasAttribute("data-dojo-pick")) {
      var d2 = state.activeDojo;
      var picked = target.getAttribute("data-dojo-pick");
      var ans = d2.quizItems[d2.idx];
      var ok = picked === ans.id;
      d2.combo = ok ? d2.combo + 1 : 0;
      if (ok) {
        d2.correctCount += 1;
        AUDIO.sfxCorrect(d2.combo);
      } else {
        AUDIO.sfxWrong();
      }
      STORE.recordAnswer(ans.id, ok, d2.combo);
      d2.feedback = {
        ok: ok,
        picked: picked,
        msg: ok ? "答對了！" + ans.hira + " (" + ans.romaji + ")" : "正確答案是「" + ans.hira + " (" + ans.romaji + ")」"
      };
      renderDojoLesson();
      return;
    }
    if (target.hasAttribute("data-dojo-next-listen")) {
      var d3 = state.activeDojo;
      if (d3.idx + 1 < d3.quizItems.length) {
        d3.idx += 1;
        prepareDojoListenQuestion(d3);
      } else {
        d3.stage = "build";
        d3.idx = 0;
        prepareDojoBuildWord(d3);
      }
      renderDojoLesson();
      return;
    }
    if (target.hasAttribute("data-dojo-tile")) {
      var d4 = state.activeDojo;
      var uid = parseInt(target.getAttribute("data-dojo-tile"), 10);
      var tile = d4.tileBank.find(function (t) { return t.uid === uid; });
      var word = d4.words[d4.idx];
      if (!tile || tile.used || d4.built.length >= word.chars.length) return;
      tile.used = true;
      d4.built.push(tile);
      AUDIO.sfxClick();
      if (d4.built.length === word.chars.length) {
        var attempt = d4.built.map(function (t) { return t.ch; }).join("");
        var isOk = attempt === word.jp;
        if (isOk) {
          AUDIO.sfxCorrect(3);
          AUDIO.speak(word.jp);
          d4.feedback = { ok: true, msg: "太棒了！拼出「" + word.jp + "」＝ " + word.zh };
        } else {
          AUDIO.sfxWrong();
          d4.feedback = { ok: false, msg: "差一點點！你拼成「" + attempt + "」，正確是「" + word.jp + "」" };
        }
      }
      renderDojoLesson();
      return;
    }
    if (target.hasAttribute("data-dojo-unbuild")) {
      var d5 = state.activeDojo;
      if (d5.feedback) return;
      var slotIdx = parseInt(target.getAttribute("data-dojo-unbuild"), 10);
      var removed = d5.built.splice(slotIdx, 1)[0];
      if (removed) removed.used = false;
      renderDojoLesson();
      return;
    }
    if (target.hasAttribute("data-dojo-next-build")) {
      var d6 = state.activeDojo;
      if (!d6.feedback.ok) {
        prepareDojoBuildWord(d6);
      } else if (d6.idx + 1 < d6.words.length) {
        d6.idx += 1;
        prepareDojoBuildWord(d6);
      } else {
        d6.stage = "done";
        STORE.markRowCleared(d6.row.id);
        AUDIO.sfxStamp();
      }
      renderDojoLesson();
      return;
    }

    // Arena controls
    if (target.hasAttribute("data-arena-script")) {
      state.arenaScript = target.getAttribute("data-arena-script");
      AUDIO.sfxClick();
      renderArena();
      return;
    }
    if (target.getAttribute("data-action") === "exit-game") {
      clearBlitzTimer();
      state.activeGame = null;
      renderArena();
      return;
    }
    if (target.hasAttribute("data-start-game")) {
      var type = target.getAttribute("data-start-game");
      if (type === "blitz") startBlitzGame();
      else if (type === "twin") startTwinGame();
      else if (type === "match") startMatchGame();
      else if (type === "puzzle") startPuzzleGame();
      return;
    }
    if (target.hasAttribute("data-start-weak")) {
      startWeakDrill();
      return;
    }

    // Blitz pick
    if (target.hasAttribute("data-blitz-pick")) {
      var bg = state.activeGame;
      var bPick = target.getAttribute("data-blitz-pick");
      if (bPick === bg.target.id) {
        bg.combo += 1;
        if (bg.combo > bg.maxCombo) bg.maxCombo = bg.combo;
        bg.correct += 1;
        bg.score += 10 + Math.min(bg.combo, 10) * 2;
        AUDIO.sfxCorrect(bg.combo);
        STORE.recordAnswer(bg.target.id, true, bg.combo);
        nextBlitzQuestion(bg);
      } else {
        bg.combo = 0;
        bg.wrong += 1;
        bg.lastWrongId = bPick;
        AUDIO.sfxWrong();
        STORE.recordAnswer(bg.target.id, false, 0);
      }
      renderBlitzGame();
      return;
    }

    // Twin pick
    if (target.hasAttribute("data-twin-pick")) {
      var tg = state.activeGame;
      var tq = tg.questions[tg.idx];
      var tPick = target.getAttribute("data-twin-pick");
      var tOk = tPick === tq.target.id;
      tg.combo = tOk ? tg.combo + 1 : 0;
      if (tOk) {
        tg.correct += 1;
        AUDIO.sfxCorrect(tg.combo);
      } else {
        AUDIO.sfxWrong();
      }
      STORE.recordAnswer(tq.target.id, tOk, tg.combo);
      var correctGlyph = tq.group.script === "kata" ? tq.target.kata : tq.target.hira;
      tg.feedback = {
        ok: tOk,
        picked: tPick,
        msg: tOk ? "眼力超好！這就是「" + correctGlyph + " (" + tq.target.romaji + ")」" : "小心雙胞胎！正確答案是「" + correctGlyph + " (" + tq.target.romaji + ")」"
      };
      renderTwinGame();
      return;
    }
    if (target.hasAttribute("data-twin-next")) {
      var tg2 = state.activeGame;
      if (tg2.idx + 1 < tg2.questions.length) {
        tg2.idx += 1;
        tg2.feedback = null;
        AUDIO.speak(tg2.questions[tg2.idx].target.hira);
      } else {
        tg2.done = true;
        STORE.incrementGameClear("twinCleared");
        AUDIO.sfxStamp();
      }
      renderTwinGame();
      return;
    }

    // Match tile
    if (target.hasAttribute("data-match-uid")) {
      var mg = state.activeGame;
      var mUid = target.getAttribute("data-match-uid");
      var mTile = mg.tiles.find(function (x) { return x.uid === mUid; });
      if (!mTile || mTile.matched) return;
      mg.wrongUids = [];
      if (!mg.selectedUid) {
        mg.selectedUid = mUid;
        AUDIO.sfxClick();
      } else if (mg.selectedUid === mUid) {
        mg.selectedUid = null;
      } else {
        var first = mg.tiles.find(function (x) { return x.uid === mg.selectedUid; });
        if (first && first.id === mTile.id && first.tag !== mTile.tag) {
          first.matched = true;
          mTile.matched = true;
          mg.matchedPairs += 1;
          mg.selectedUid = null;
          AUDIO.sfxCorrect(mg.matchedPairs);
          AUDIO.speak(DATA.BY_ID[mTile.id].hira);
          STORE.recordAnswer(mTile.id, true, mg.matchedPairs);
          if (mg.matchedPairs === 6) {
            mg.done = true;
            mg.elapsedSec = Math.max(1, Math.round((Date.now() - mg.startAt) / 1000));
            STORE.incrementGameClear("matchCleared");
            setTimeout(function () { AUDIO.sfxStamp(); }, 250);
          }
        } else {
          mg.mistakes += 1;
          mg.wrongUids = [mg.selectedUid, mUid];
          mg.selectedUid = null;
          AUDIO.sfxWrong();
          STORE.recordAnswer(first.id, false, 0);
        }
      }
      renderMatchGame();
      return;
    }

    // Puzzle tile
    if (target.hasAttribute("data-puzzle-tile")) {
      var pg = state.activeGame;
      var pUid = parseInt(target.getAttribute("data-puzzle-tile"), 10);
      var pTile = pg.tileBank.find(function (t) { return t.uid === pUid; });
      var pWord = pg.words[pg.idx];
      if (!pTile || pTile.used || pg.built.length >= pWord.chars.length) return;
      pTile.used = true;
      pg.built.push(pTile);
      AUDIO.sfxClick();
      if (pg.built.length === pWord.chars.length) {
        var pAttempt = pg.built.map(function (t) { return t.ch; }).join("");
        var pOk = pAttempt === pWord.jp;
        if (pOk) {
          pg.correct += 1;
          AUDIO.sfxCorrect(pg.correct);
          AUDIO.speak(pWord.jp);
          pg.feedback = { ok: true, msg: "正確！「" + pWord.jp + "」＝ " + pWord.zh };
        } else {
          AUDIO.sfxWrong();
          pg.feedback = { ok: false, msg: "你拼成「" + pAttempt + "」，正確是「" + pWord.jp + "」" };
        }
      }
      renderPuzzleGame();
      return;
    }
    if (target.hasAttribute("data-puzzle-unbuild")) {
      var pg2 = state.activeGame;
      if (pg2.feedback) return;
      var pSlot = parseInt(target.getAttribute("data-puzzle-unbuild"), 10);
      var pRem = pg2.built.splice(pSlot, 1)[0];
      if (pRem) pRem.used = false;
      renderPuzzleGame();
      return;
    }
    if (target.hasAttribute("data-puzzle-next")) {
      var pg3 = state.activeGame;
      if (!pg3.feedback.ok) {
        preparePuzzleWord(pg3);
      } else if (pg3.idx + 1 < pg3.words.length) {
        pg3.idx += 1;
        preparePuzzleWord(pg3);
      } else {
        pg3.done = true;
        STORE.incrementGameClear("puzzleCleared");
        AUDIO.sfxStamp();
      }
      renderPuzzleGame();
      return;
    }

    // Weak drill pick
    if (target.hasAttribute("data-weak-pick")) {
      var wg = state.activeGame;
      var wTarget = wg.items[wg.idx];
      var wPick = target.getAttribute("data-weak-pick");
      var wOk = wPick === wTarget.id;
      if (wOk) {
        wg.correct += 1;
        AUDIO.sfxCorrect(wg.correct);
      } else {
        AUDIO.sfxWrong();
      }
      STORE.recordAnswer(wTarget.id, wOk, wOk ? wg.correct : 0);
      wg.feedback = {
        ok: wOk,
        picked: wPick,
        msg: wOk ? "記住了！" + wTarget.hira + " / " + wTarget.kata + " (" + wTarget.romaji + ")" : "再記一次：「" + wTarget.hira + " / " + wTarget.kata + " (" + wTarget.romaji + ")」"
      };
      renderWeakDrillGame();
      return;
    }
    if (target.hasAttribute("data-weak-next")) {
      var wg2 = state.activeGame;
      if (wg2.idx + 1 < wg2.items.length) {
        wg2.idx += 1;
        prepareWeakQuestion(wg2);
      } else {
        wg2.done = true;
        AUDIO.sfxStamp();
      }
      renderWeakDrillGame();
      return;
    }

    // Reset progress
    if (target.getAttribute("data-action") === "reset-progress") {
      if (window.confirm("確定要清除所有五十音道場的印章與學習紀錄嗎？")) {
        STORE.resetProgress();
        renderRecord();
      }
    }
  }

  /* ========================================================================
     Mount API (for standalone kana/index.html & future jp_daily_duo merge)
     ======================================================================== */
  function mount(containerEl, opts) {
    rootEl = containerEl;
    modalBackdrop = document.getElementById("kana-modal-backdrop");
    modalContent = document.getElementById("kana-modal-content");

    rootEl.removeEventListener("click", handleRootClick);
    rootEl.addEventListener("click", handleRootClick);

    if (modalBackdrop && !modalBackdrop._kanaBound) {
      modalBackdrop._kanaBound = true;
      modalBackdrop.addEventListener("click", function (e) {
        if (e.target === modalBackdrop) closeKanaModal();
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && !modalBackdrop.classList.contains("is-hidden")) {
          closeKanaModal();
        }
      });
    }

    if (opts && opts.tab) state.tab = opts.tab;
    syncNavActive();
    render();
  }

  function bindStandaloneChrome() {
    var navBtns = document.querySelectorAll(".desktop-nav [data-tab], .mobile-tabbar [data-tab]");
    for (var i = 0; i < navBtns.length; i++) {
      navBtns[i].addEventListener("click", function (ev) {
        setTab(ev.currentTarget.getAttribute("data-tab"));
      });
    }

    var brandBtn = document.getElementById("kana-brand-btn");
    if (brandBtn) brandBtn.addEventListener("click", function () { setTab("chart"); });

    var rateBtn = document.getElementById("kana-rate-btn");
    var rateBadge = document.getElementById("kana-rate-badge");
    if (rateBadge) rateBadge.textContent = AUDIO.getRate().toFixed(2).replace(/\.00$/, ".0").replace(/0$/, "") + "x";
    if (rateBtn) {
      rateBtn.addEventListener("click", function () {
        var next = AUDIO.cycleRate();
        if (rateBadge) rateBadge.textContent = String(next) + "x";
        AUDIO.sfxClick();
      });
    }

    // Voice selector (auto-appears when 2+ voices like nanami + keita are generated)
    var voiceBtn = document.getElementById("kana-voice-btn");
    var voiceBadge = document.getElementById("kana-voice-badge");
    if (voiceBtn && typeof AUDIO.getVoices === "function" && AUDIO.getVoices().length > 1) {
      voiceBtn.classList.remove("is-hidden");
      var syncVoiceUI = function () {
        var v = AUDIO.getVoice();
        if (voiceBadge) voiceBadge.textContent = v === "keita" ? "男" : "女";
      };
      syncVoiceUI();
      voiceBtn.addEventListener("click", function () {
        AUDIO.cycleVoice();
        syncVoiceUI();
        AUDIO.sfxClick();
        AUDIO.speak("あ");
      });
    }

    var sfxBtn = document.getElementById("kana-sfx-btn");
    var sfxBadge = document.getElementById("kana-sfx-badge");
    function syncSfxUI() {
      var on = AUDIO.isSfxEnabled();
      if (sfxBtn) {
        sfxBtn.classList.toggle("is-on", on);
        sfxBtn.setAttribute("aria-pressed", on ? "true" : "false");
      }
      if (sfxBadge) sfxBadge.textContent = on ? "ON" : "OFF";
    }
    syncSfxUI();
    if (sfxBtn) {
      sfxBtn.addEventListener("click", function () {
        AUDIO.toggleSfx();
        syncSfxUI();
      });
    }
  }

  global.KANA_APP = {
    mount: mount,
    setTab: setTab
  };

  // Auto-boot when opened as standalone kana/index.html
  document.addEventListener("DOMContentLoaded", function () {
    var el = document.getElementById("kana-root");
    if (el) {
      bindStandaloneChrome();
      mount(el);
    }
  });
})(window);

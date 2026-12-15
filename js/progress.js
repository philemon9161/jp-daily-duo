/* ==========================================================================
   jp_daily_duo — Progress, Streak, XP, SM-2 SRS & JSON Backup (window.JP_V2_PROGRESS)
   All keys strictly prefixed with "jp_daily_duo:"
   ========================================================================== */
(function (global) {
  "use strict";

  var STORAGE_KEY = "jp_daily_duo:state_v1";
  var DAY_MS = 24 * 60 * 60 * 1000;

  var memoryFallback = null;

  function defaultState() {
    return {
      schemaVersion: "2.0",
      xp: 0,
      completedLessons: {}, // { "YYYY-MM-DD": { attempts, bestAccuracy, xpEarned, completedAt } }
      activeDates: [],      // ["YYYY-MM-DD", ...] unique sorted
      srs: {},              // { "vocab:v-xxx" | "grammar:g-xxx": { id, kind, reps, interval, easeFactor, lapses, dueAt } }
      prefs: {
        showRuby: true,
        dialogueMode: "full" // "blind" | "ja" | "full"
      }
    };
  }

  function loadState() {
    try {
      if (global.localStorage) {
        var raw = global.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            var base = defaultState();
            return {
              schemaVersion: "2.0",
              xp: typeof parsed.xp === "number" ? parsed.xp : 0,
              completedLessons: parsed.completedLessons && typeof parsed.completedLessons === "object" ? parsed.completedLessons : {},
              activeDates: Array.isArray(parsed.activeDates) ? parsed.activeDates : [],
              srs: parsed.srs && typeof parsed.srs === "object" ? parsed.srs : {},
              prefs: Object.assign(base.prefs, parsed.prefs || {})
            };
          }
        }
      }
    } catch (_e) {}
    return memoryFallback || defaultState();
  }

  function saveState(state) {
    memoryFallback = state;
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (_e) {}
  }

  function todayLocalIso() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function shiftDateIso(isoDate, deltaDays) {
    var parts = isoDate.split("-").map(Number);
    var dt = new Date(parts[0], parts[1] - 1, parts[2] + deltaDays);
    var y = dt.getFullYear();
    var m = String(dt.getMonth() + 1).padStart(2, "0");
    var day = String(dt.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function recordActiveToday(state) {
    var today = todayLocalIso();
    if (state.activeDates.indexOf(today) === -1) {
      state.activeDates.push(today);
      state.activeDates.sort();
    }
  }

  function getStreak() {
    var state = loadState();
    if (!state.activeDates.length) return 0;
    var set = {};
    for (var i = 0; i < state.activeDates.length; i++) {
      set[state.activeDates[i]] = true;
    }
    var today = todayLocalIso();
    var cursor = set[today] ? today : shiftDateIso(today, -1);
    if (!set[cursor]) return 0;

    var streak = 0;
    while (set[cursor]) {
      streak++;
      cursor = shiftDateIso(cursor, -1);
    }
    return streak;
  }

  function getXp() {
    return loadState().xp;
  }

  function addXp(amount) {
    var state = loadState();
    state.xp = Math.max(0, state.xp + (Number(amount) || 0));
    recordActiveToday(state);
    saveState(state);
    return state.xp;
  }

  function completeLesson(lessonDate, accuracy, xpEarned) {
    var state = loadState();
    var prev = state.completedLessons[lessonDate] || { attempts: 0, bestAccuracy: 0, xpEarned: 0 };
    state.completedLessons[lessonDate] = {
      attempts: prev.attempts + 1,
      bestAccuracy: Math.max(prev.bestAccuracy, Math.round(accuracy)),
      xpEarned: prev.xpEarned + xpEarned,
      completedAt: new Date().toISOString()
    };
    state.xp += xpEarned;
    recordActiveToday(state);
    saveState(state);
    return state.completedLessons[lessonDate];
  }

  function isLessonCompleted(lessonDate) {
    var state = loadState();
    return Boolean(state.completedLessons[lessonDate]);
  }

  function getLessonRecord(lessonDate) {
    return loadState().completedLessons[lessonDate] || null;
  }

  // -------------------------------------------------------------------------
  // SM-2 Spaced Repetition System
  // -------------------------------------------------------------------------
  function srsKey(kind, id) {
    return kind + ":" + id;
  }

  function enrollSrs(kind, id, forceDueNow) {
    var state = loadState();
    var key = srsKey(kind, id);
    var now = Date.now();
    if (!state.srs[key]) {
      state.srs[key] = {
        id: id,
        kind: kind,
        reps: 0,
        interval: 0,
        easeFactor: 2.5,
        lapses: 0,
        dueAt: now
      };
    } else if (forceDueNow) {
      state.srs[key].dueAt = now;
      state.srs[key].lapses = (state.srs[key].lapses || 0) + 1;
    }
    saveState(state);
    return state.srs[key];
  }

  function removeSrs(kind, id) {
    var state = loadState();
    delete state.srs[srsKey(kind, id)];
    saveState(state);
  }

  function isTrackedSrs(kind, id) {
    var state = loadState();
    return Boolean(state.srs[srsKey(kind, id)]);
  }

  function computeNextSm2(rec, quality) {
    // quality: 1 (忘記), 3 (困難), 4 (記得), 5 (簡單)
    var reps = rec.reps || 0;
    var interval = rec.interval || 0;
    var ef = rec.easeFactor || 2.5;
    var lapses = rec.lapses || 0;

    if (quality < 3) {
      reps = 0;
      interval = 1;
      lapses += 1;
    } else {
      if (reps === 0) interval = 1;
      else if (reps === 1) interval = 6;
      else interval = Math.max(1, Math.round(interval * ef));
      if (quality === 3) interval = Math.max(1, Math.round(interval * 0.8));
      if (quality === 5) interval = Math.max(2, Math.round(interval * 1.25));
      reps += 1;
    }

    ef = ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
    if (ef < 1.3) ef = 1.3;

    return {
      reps: reps,
      interval: interval,
      easeFactor: Math.round(ef * 100) / 100,
      lapses: lapses,
      dueAt: Date.now() + interval * DAY_MS
    };
  }

  function reviewSrs(kind, id, quality) {
    var state = loadState();
    var key = srsKey(kind, id);
    var rec = state.srs[key] || { id: id, kind: kind, reps: 0, interval: 0, easeFactor: 2.5, lapses: 0, dueAt: Date.now() };
    var next = computeNextSm2(rec, quality);
    state.srs[key] = Object.assign({ id: id, kind: kind }, next);
    state.xp += 5;
    recordActiveToday(state);
    saveState(state);
    return state.srs[key];
  }

  function previewSrsIntervals(kind, id) {
    var state = loadState();
    var rec = state.srs[srsKey(kind, id)] || { reps: 0, interval: 0, easeFactor: 2.5, lapses: 0 };
    return {
      1: computeNextSm2(rec, 1).interval,
      3: computeNextSm2(rec, 3).interval,
      4: computeNextSm2(rec, 4).interval,
      5: computeNextSm2(rec, 5).interval
    };
  }

  function getDueSrsItems() {
    var state = loadState();
    var now = Date.now();
    var list = [];
    Object.keys(state.srs).forEach(function (k) {
      var rec = state.srs[k];
      if (rec && rec.dueAt <= now) list.push(rec);
    });
    list.sort(function (a, b) { return a.dueAt - b.dueAt; });
    return list;
  }

  function getAllSrsItems() {
    var state = loadState();
    return Object.keys(state.srs).map(function (k) { return state.srs[k]; });
  }

  // -------------------------------------------------------------------------
  // Preferences & JSON Backup / Restore
  // -------------------------------------------------------------------------
  function getPrefs() {
    return loadState().prefs;
  }

  function savePrefs(partial) {
    var state = loadState();
    state.prefs = Object.assign({}, state.prefs, partial || {});
    saveState(state);
    return state.prefs;
  }

  function exportJson() {
    return JSON.stringify(loadState(), null, 2);
  }

  function importJson(jsonText) {
    var parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== "object" || typeof parsed.xp !== "number") {
      throw new Error("備份檔格式不正確，請確認為 jp_daily_duo 匯出之 JSON。");
    }
    var base = defaultState();
    var merged = {
      schemaVersion: "2.0",
      xp: parsed.xp,
      completedLessons: parsed.completedLessons || {},
      activeDates: Array.isArray(parsed.activeDates) ? parsed.activeDates : [],
      srs: parsed.srs || {},
      prefs: Object.assign(base.prefs, parsed.prefs || {})
    };
    saveState(merged);
    return merged;
  }

  function resetAll() {
    saveState(defaultState());
  }

  global.JP_V2_PROGRESS = {
    getStreak: getStreak,
    getXp: getXp,
    addXp: addXp,
    completeLesson: completeLesson,
    isLessonCompleted: isLessonCompleted,
    getLessonRecord: getLessonRecord,
    getAllCompleted: function () { return loadState().completedLessons; },
    enrollSrs: enrollSrs,
    removeSrs: removeSrs,
    isTrackedSrs: isTrackedSrs,
    reviewSrs: reviewSrs,
    previewSrsIntervals: previewSrsIntervals,
    getDueSrsItems: getDueSrsItems,
    getAllSrsItems: getAllSrsItems,
    getPrefs: getPrefs,
    savePrefs: savePrefs,
    exportJson: exportJson,
    importJson: importJson,
    resetAll: resetAll
  };
})(window);

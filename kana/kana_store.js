/* ==========================================================================
   日々日本語・五十音道場 — Progress & Mastery Store (window.KANA_STORE)
   - Namespaced localStorage ready for multi-profile merge with jp_daily_duo
   - Tracks per-kana mastery levels (0..3), cleared row hanko stamps,
     blitz high score, max combo, and weakest kana list
   ========================================================================== */
(function (global) {
  "use strict";

  var KEY_PREFIX = "jp_daily:kana:v1:";
  var ACTIVE_PROFILE_KEY = "jp_daily:v3:active_profile";

  function getActiveProfileId() {
    try {
      var id = global.localStorage && global.localStorage.getItem(ACTIVE_PROFILE_KEY);
      if (id && id.trim()) return id.trim();
    } catch (_e) {}
    return "default";
  }

  function getStorageKey() {
    return KEY_PREFIX + getActiveProfileId();
  }

  function defaultState() {
    return {
      version: 1,
      kana: {},          // { [id]: { seen, correct, wrong, streak, level } }
      clearedRows: {},   // { [rowId]: timestamp }
      stats: {
        totalAnswered: 0,
        totalCorrect: 0,
        bestBlitzScore: 0,
        bestCombo: 0,
        matchCleared: 0,
        puzzleCleared: 0,
        twinCleared: 0
      }
    };
  }

  function load() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(getStorageKey());
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      var base = defaultState();
      if (parsed && typeof parsed === "object") {
        base.kana = parsed.kana || {};
        base.clearedRows = parsed.clearedRows || {};
        base.stats = Object.assign(base.stats, parsed.stats || {});
      }
      return base;
    } catch (_e) {
      return defaultState();
    }
  }

  function save(state) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(getStorageKey(), JSON.stringify(state));
      }
    } catch (_e) {}
  }

  function computeLevel(rec) {
    if (!rec || (rec.correct === 0 && rec.wrong === 0 && rec.seen === 0)) return 0;
    var total = rec.correct + rec.wrong;
    var acc = total > 0 ? rec.correct / total : 0;
    if (rec.correct >= 4 && acc >= 0.8 && rec.streak >= 2) return 3; // 精通 (matcha)
    if (rec.correct >= 2 && acc >= 0.6) return 2;                    // 熟悉 (yamabuki)
    return 1;                                                         // 練習中 (indigo-tint)
  }

  function markSeen(kanaId) {
    if (!kanaId) return;
    var state = load();
    var rec = state.kana[kanaId] || { seen: 0, correct: 0, wrong: 0, streak: 0, level: 0 };
    rec.seen += 1;
    rec.level = Math.max(rec.level, 1);
    state.kana[kanaId] = rec;
    save(state);
  }

  function recordAnswer(kanaId, isCorrect, currentCombo) {
    var state = load();
    state.stats.totalAnswered += 1;
    if (isCorrect) state.stats.totalCorrect += 1;
    if (currentCombo && currentCombo > state.stats.bestCombo) {
      state.stats.bestCombo = currentCombo;
    }
    if (kanaId) {
      var rec = state.kana[kanaId] || { seen: 0, correct: 0, wrong: 0, streak: 0, level: 0 };
      rec.seen += 1;
      if (isCorrect) {
        rec.correct += 1;
        rec.streak += 1;
      } else {
        rec.wrong += 1;
        rec.streak = 0;
      }
      rec.level = computeLevel(rec);
      state.kana[kanaId] = rec;
    }
    save(state);
    return state;
  }

  function markRowCleared(rowId) {
    if (!rowId) return;
    var state = load();
    state.clearedRows[rowId] = Date.now();
    save(state);
  }

  function recordBlitzScore(score, maxCombo) {
    var state = load();
    if (score > state.stats.bestBlitzScore) state.stats.bestBlitzScore = score;
    if (maxCombo > state.stats.bestCombo) state.stats.bestCombo = maxCombo;
    save(state);
  }

  function incrementGameClear(key) {
    var state = load();
    if (typeof state.stats[key] === "number") {
      state.stats[key] += 1;
      save(state);
    }
  }

  function getKanaLevel(kanaId) {
    var state = load();
    var rec = state.kana[kanaId];
    return rec ? rec.level : 0;
  }

  function getMasterySummary(allIds) {
    var state = load();
    var mastered = 0;
    var learning = 0;
    var total = allIds.length;
    for (var i = 0; i < total; i++) {
      var rec = state.kana[allIds[i]];
      if (!rec) continue;
      if (rec.level >= 3) mastered++;
      else if (rec.level >= 1) learning++;
    }
    return {
      total: total,
      mastered: mastered,
      learning: learning,
      clearedRowCount: Object.keys(state.clearedRows).length,
      stats: state.stats,
      clearedRows: state.clearedRows,
      kanaMap: state.kana
    };
  }

  function getWeakestKana(allItems, limit) {
    var state = load();
    var scored = [];
    for (var i = 0; i < allItems.length; i++) {
      var item = allItems[i];
      var rec = state.kana[item.id];
      if (!rec || (rec.wrong === 0 && rec.level >= 3)) continue;
      var total = rec.correct + rec.wrong;
      var errorRate = total > 0 ? rec.wrong / total : 0;
      if (rec.wrong > 0 || rec.level < 3) {
        scored.push({
          item: item,
          wrong: rec.wrong,
          correct: rec.correct,
          level: rec.level,
          score: rec.wrong * 3 + errorRate * 5 + (3 - rec.level)
        });
      }
    }
    scored.sort(function (a, b) {
      return b.score - a.score;
    });
    return scored.slice(0, limit || 10);
  }

  function resetProgress() {
    save(defaultState());
  }

  global.KANA_STORE = {
    load: load,
    markSeen: markSeen,
    recordAnswer: recordAnswer,
    markRowCleared: markRowCleared,
    recordBlitzScore: recordBlitzScore,
    incrementGameClear: incrementGameClear,
    getKanaLevel: getKanaLevel,
    getMasterySummary: getMasterySummary,
    getWeakestKana: getWeakestKana,
    resetProgress: resetProgress
  };
})(window);

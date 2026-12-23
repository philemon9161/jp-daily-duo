/* ==========================================================================
   日々日本語 v3 — Learning Records, Makeup Calendar, Notebook & Multi-Week Mistake Recall
   (window.JP_PROGRESS) — Isolated per active profile via window.JP_STORAGE
   ========================================================================== */
(function (global) {
  "use strict";

  // Multi-week recall schedule (days): 1d -> 3d -> 1w -> 2w -> 4w
  var REVIEW_STAGES = [1, 3, 7, 14, 28];
  var STAGE_LABELS = ["第 1 天複習", "第 3 天複習", "第 1 週複習", "第 2 週複習", "第 4 週複習"];
  var STEP_KEYS = ["vocab", "grammar", "examples", "reading", "listening", "writing", "quiz"];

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

  function defaultUserState() {
    return {
      schemaVersion: "3.0",
      activeDates: [],
      lessonProgress: {}, // { "YYYY-MM-DD": { stepsDone:{}, lastStep:"vocab", quizScore:null, completedAt:null, isMakeup:false } }
      bookmarks: {},      // { "vocab:v-xxx": true, "grammar:g-xxx": true }
      notes: {},          // { "vocab:v-xxx": "...", "grammar:g-xxx": "..." }
      errorCounts: {},    // { "vocab:v-xxx": 2, ... }
      mistakes: {},       // { "YYYY-MM-DD::section::itemId": { key, lessonDate, section, itemId, promptPreview, linkedIds, stage, lapses, nextDueDate, lastReviewedAt, mastered } }
      vocabChallenge: {}, // { "vc_s1_01_001": { status, stage, nextDue, wrongCount, starred, lastSeen } }
      vocabChallengeBoss: {
        basic: { clears: 0, bestSec: null },
        timed: { clears: 0, bestSec: null }
      },
      vocabChallengeVoice: {
        totalOk: 0,
        totalAnswered: 0,
        sessions: 0,
        bySub: {}, // { "s1_01": { ok, total, sessions, lastAccuracy, bestAccuracy, lastAt } }
        recent: [] // [{ subId, title, ok, total, accuracy, at }]
      },
      skillStats: {
        reading: { ok: 0, total: 0 },
        listening: { ok: 0, total: 0 },
        writing: { ok: 0, total: 0 },
        exercise: { ok: 0, total: 0 }
      },
      recentLogs: [],
      prefs: {
        showRuby: true,
        hideExampleZh: false,
        shadowingAutoPause: true,
        dialogueSubtitleMode: "full", // "blind" | "ja" | "ruby" | "full"
        difficulty: "intermediate",   // "beginner" | "intermediate" | "advanced"
        fontSize: "lg",               // "md" | "lg" | "xl"
        viewMode: "card",             // "card" | "list"
        compLang: "ja"                // "ja" | "zh"
      }
    };
  }

  function normalizeState(raw) {
    var base = defaultUserState();
    if (!raw || typeof raw !== "object") return base;
    return {
      schemaVersion: "3.0",
      activeDates: Array.isArray(raw.activeDates) ? raw.activeDates.slice() : [],
      lessonProgress: raw.lessonProgress && typeof raw.lessonProgress === "object" ? raw.lessonProgress : {},
      bookmarks: raw.bookmarks && typeof raw.bookmarks === "object" ? raw.bookmarks : {},
      notes: raw.notes && typeof raw.notes === "object" ? raw.notes : {},
      errorCounts: raw.errorCounts && typeof raw.errorCounts === "object" ? raw.errorCounts : {},
      mistakes: raw.mistakes && typeof raw.mistakes === "object" ? raw.mistakes : {},
      vocabChallenge: raw.vocabChallenge && typeof raw.vocabChallenge === "object" ? raw.vocabChallenge : {},
      vocabChallengeBoss: {
        basic: Object.assign({ clears: 0, bestSec: null }, (raw.vocabChallengeBoss && raw.vocabChallengeBoss.basic) || {}),
        timed: Object.assign({ clears: 0, bestSec: null }, (raw.vocabChallengeBoss && raw.vocabChallengeBoss.timed) || {})
      },
      vocabChallengeVoice: {
        totalOk: Number(raw.vocabChallengeVoice && raw.vocabChallengeVoice.totalOk) || 0,
        totalAnswered: Number(raw.vocabChallengeVoice && raw.vocabChallengeVoice.totalAnswered) || 0,
        sessions: Number(raw.vocabChallengeVoice && raw.vocabChallengeVoice.sessions) || 0,
        bySub: (raw.vocabChallengeVoice && raw.vocabChallengeVoice.bySub && typeof raw.vocabChallengeVoice.bySub === "object")
          ? raw.vocabChallengeVoice.bySub
          : {},
        recent: (raw.vocabChallengeVoice && Array.isArray(raw.vocabChallengeVoice.recent))
          ? raw.vocabChallengeVoice.recent.slice(0, 20)
          : []
      },
      skillStats: {
        reading: Object.assign({ ok: 0, total: 0 }, (raw.skillStats && raw.skillStats.reading) || {}),
        listening: Object.assign({ ok: 0, total: 0 }, (raw.skillStats && raw.skillStats.listening) || {}),
        writing: Object.assign({ ok: 0, total: 0 }, (raw.skillStats && raw.skillStats.writing) || {}),
        exercise: Object.assign({ ok: 0, total: 0 }, (raw.skillStats && raw.skillStats.exercise) || {})
      },
      recentLogs: Array.isArray(raw.recentLogs) ? raw.recentLogs.slice(0, 60) : [],
      prefs: Object.assign(base.prefs, raw.prefs || {})
    };
  }

  function load() {
    var profile = global.JP_STORAGE.getActiveProfile();
    var saved = global.JP_STORAGE.loadUserState(profile.id);
    if (saved) return normalizeState(saved);

    // One-time migration from legacy v1 state for default profile
    var fresh = defaultUserState();
    if (profile.id === "u_default") {
      var legacy = global.JP_STORAGE.readLegacyV1State();
      if (legacy && typeof legacy === "object") {
        if (Array.isArray(legacy.activeDates)) fresh.activeDates = legacy.activeDates.slice();
        if (legacy.completedLessons && typeof legacy.completedLessons === "object") {
          Object.keys(legacy.completedLessons).forEach(function (dt) {
            var rec = legacy.completedLessons[dt];
            fresh.lessonProgress[dt] = {
              stepsDone: { vocab: true, grammar: true, examples: true, reading: true, listening: true, writing: true, quiz: true },
              lastStep: "quiz",
              quizScore: rec && typeof rec.bestAccuracy === "number" ? rec.bestAccuracy : 100,
              completedAt: (rec && rec.completedAt) || new Date().toISOString(),
              isMakeup: false
            };
          });
        }
        if (legacy.prefs && typeof legacy.prefs.showRuby === "boolean") {
          fresh.prefs.showRuby = legacy.prefs.showRuby;
        }
        global.JP_STORAGE.saveUserState(fresh, profile.id);
      }
    }
    return fresh;
  }

  function save(state) {
    global.JP_STORAGE.saveUserState(state);
  }

  function touchActiveToday(state) {
    var today = todayLocalIso();
    if (state.activeDates.indexOf(today) === -1) {
      state.activeDates.push(today);
      state.activeDates.sort();
    }
  }

  function appendLog(state, entry) {
    state.recentLogs.unshift(Object.assign({
      date: todayLocalIso(),
      at: new Date().toISOString()
    }, entry));
    if (state.recentLogs.length > 60) {
      state.recentLogs = state.recentLogs.slice(0, 60);
    }
  }

  // -------------------------------------------------------------------------
  // Lesson 7-Step Progress & Makeup Calendar Status
  // -------------------------------------------------------------------------
  function ensureLessonRecord(state, lessonDate) {
    if (!state.lessonProgress[lessonDate]) {
      state.lessonProgress[lessonDate] = {
        stepsDone: {},
        lastStep: "vocab",
        quizScore: null,
        completedAt: null,
        isMakeup: false,
        isAdvance: false
      };
    }
    return state.lessonProgress[lessonDate];
  }

  function setLastStep(lessonDate, stepKey) {
    var state = load();
    var rec = ensureLessonRecord(state, lessonDate);
    rec.lastStep = stepKey;
    save(state);
  }

  function markStepDone(lessonDate, stepKey, extra) {
    var state = load();
    var rec = ensureLessonRecord(state, lessonDate);
    rec.stepsDone[stepKey] = true;
    rec.lastStep = stepKey;
    if (extra && typeof extra.quizScore === "number") {
      rec.quizScore = Math.max(rec.quizScore || 0, Math.round(extra.quizScore));
    }
    touchActiveToday(state);

    // Check if lesson is completed (quiz done or all 7 steps done)
    var allCoreDone = STEP_KEYS.every(function (k) { return Boolean(rec.stepsDone[k]); });
    if ((stepKey === "quiz" || allCoreDone) && !rec.completedAt) {
      var today = todayLocalIso();
      rec.completedAt = new Date().toISOString();
      rec.isMakeup = lessonDate < today;
      rec.isAdvance = lessonDate > today;
      appendLog(state, {
        lessonDate: lessonDate,
        section: rec.isMakeup ? "補課完成" : (rec.isAdvance ? "超前完成" : "今日完成"),
        detail: "完成課程" + (rec.quizScore != null ? "（綜合 " + rec.quizScore + "%）" : "")
      });
    }
    save(state);
    return rec;
  }

  function getLessonProgress(lessonDate) {
    var state = load();
    return state.lessonProgress[lessonDate] || {
      stepsDone: {},
      lastStep: "vocab",
      quizScore: null,
      completedAt: null,
      isMakeup: false,
      isAdvance: false
    };
  }

  function getLessonStatus(lessonDate) {
    var rec = getLessonProgress(lessonDate);
    if (rec.completedAt) {
      if (rec.isMakeup) return "makeup";
      if (rec.isAdvance) return "advance";
      return "done";
    }
    var doneCount = Object.keys(rec.stepsDone || {}).filter(function (k) { return rec.stepsDone[k]; }).length;
    if (doneCount > 0) return "in_progress";
    var today = todayLocalIso();
    if (lessonDate < today) return "missed";
    if (lessonDate > today) return "upcoming";
    return "pending";
  }

  function getMissedLessonDates(allLessonDates) {
    var today = todayLocalIso();
    return (allLessonDates || []).filter(function (dt) {
      if (dt >= today) return false;
      var st = getLessonStatus(dt);
      return st === "missed" || st === "in_progress";
    });
  }

  function getAdvanceLessonDates(allLessonDates) {
    var today = todayLocalIso();
    return (allLessonDates || []).filter(function (dt) {
      if (dt <= today) return false;
      var st = getLessonStatus(dt);
      return st === "upcoming" || st === "in_progress";
    });
  }

  function getStreak() {
    var state = load();
    if (!state.activeDates.length) return 0;
    var set = {};
    state.activeDates.forEach(function (d) { set[d] = true; });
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

  // -------------------------------------------------------------------------
  // Personal Notebook (Bookmarks, Notes, Frequent Error Counter)
  // -------------------------------------------------------------------------
  function itemKey(kind, id) {
    return kind + ":" + id;
  }

  function toggleBookmark(kind, id) {
    var state = load();
    var k = itemKey(kind, id);
    if (state.bookmarks[k]) delete state.bookmarks[k];
    else state.bookmarks[k] = true;
    save(state);
    return Boolean(state.bookmarks[k]);
  }

  function isBookmarked(kind, id) {
    return Boolean(load().bookmarks[itemKey(kind, id)]);
  }

  function setNote(kind, id, text) {
    var state = load();
    var k = itemKey(kind, id);
    var cleaned = String(text || "").trim();
    if (cleaned) state.notes[k] = cleaned;
    else delete state.notes[k];
    save(state);
    return cleaned;
  }

  function getNote(kind, id) {
    return load().notes[itemKey(kind, id)] || "";
  }

  function appendNote(kind, id, line) {
    var cur = getNote(kind, id);
    var next = cur ? (cur + "\n" + line) : line;
    return setNote(kind, id, next);
  }

  function getErrorCount(kind, id) {
    return load().errorCounts[itemKey(kind, id)] || 0;
  }

  // -------------------------------------------------------------------------
  // Skill Recording & Multi-Week Active Mistake Recall
  // -------------------------------------------------------------------------
  function recordAttempt(info) {
    // info: { lessonDate, section ("reading"|"listening"|"writing"|"exercise"), itemId, isCorrect, promptPreview, linkedIds }
    var state = load();
    var sec = info.section || "exercise";
    if (state.skillStats[sec]) {
      state.skillStats[sec].total += 1;
      if (info.isCorrect) state.skillStats[sec].ok += 1;
    }
    touchActiveToday(state);

    if (!info.isCorrect) {
      var mKey = info.lessonDate + "::" + sec + "::" + info.itemId;
      var prev = state.mistakes[mKey];
      var today = todayLocalIso();
      state.mistakes[mKey] = {
        key: mKey,
        lessonDate: info.lessonDate,
        difficulty: info.difficulty || null,
        section: sec,
        itemId: info.itemId,
        promptPreview: String(info.promptPreview || "").slice(0, 80),
        linkedIds: Array.isArray(info.linkedIds) ? info.linkedIds.slice() : [],
        stage: 0,
        lapses: (prev ? prev.lapses : 0) + 1,
        nextDueDate: shiftDateIso(today, REVIEW_STAGES[0]),
        lastReviewedAt: new Date().toISOString(),
        mastered: false
      };

      // Increment error counters for linked vocab & grammar
      (info.linkedIds || []).forEach(function (lid) {
        var kind = String(lid).indexOf("g-") === 0 ? "grammar" : "vocab";
        var ek = itemKey(kind, lid);
        state.errorCounts[ek] = (state.errorCounts[ek] || 0) + 1;
      });
    }

    save(state);
  }

  function recordReviewResult(mistakeKey, isCorrect) {
    var state = load();
    var rec = state.mistakes[mistakeKey];
    if (!rec) return null;
    var today = todayLocalIso();

    if (isCorrect) {
      var nextStage = (rec.stage || 0) + 1;
      if (nextStage >= REVIEW_STAGES.length) {
        rec.stage = nextStage;
        rec.mastered = true;
        rec.nextDueDate = null;
      } else {
        rec.stage = nextStage;
        rec.mastered = false;
        rec.nextDueDate = shiftDateIso(today, REVIEW_STAGES[nextStage]);
      }
    } else {
      rec.stage = 0;
      rec.lapses = (rec.lapses || 0) + 1;
      rec.mastered = false;
      rec.nextDueDate = shiftDateIso(today, REVIEW_STAGES[0]);
    }
    rec.lastReviewedAt = new Date().toISOString();
    touchActiveToday(state);
    appendLog(state, {
      lessonDate: rec.lessonDate,
      section: "錯題複習",
      detail: (isCorrect ? "複習通過：" : "再次答錯，重排明日：") + (rec.promptPreview || rec.itemId)
    });
    save(state);
    return rec;
  }

  function getDueMistakes(asOfIso) {
    var state = load();
    var ref = asOfIso || todayLocalIso();
    var list = [];
    Object.keys(state.mistakes).forEach(function (k) {
      var m = state.mistakes[k];
      if (m && !m.mastered && m.nextDueDate && m.nextDueDate <= ref) {
        list.push(m);
      }
    });
    list.sort(function (a, b) {
      if (a.nextDueDate !== b.nextDueDate) return a.nextDueDate < b.nextDueDate ? -1 : 1;
      return (b.lapses || 0) - (a.lapses || 0);
    });
    return list;
  }

  function getUpcomingMistakes(daysAhead) {
    var state = load();
    var today = todayLocalIso();
    var horizon = shiftDateIso(today, daysAhead || 28);
    var list = [];
    Object.keys(state.mistakes).forEach(function (k) {
      var m = state.mistakes[k];
      if (m && !m.mastered && m.nextDueDate && m.nextDueDate > today && m.nextDueDate <= horizon) {
        list.push(m);
      }
    });
    list.sort(function (a, b) {
      return a.nextDueDate < b.nextDueDate ? -1 : (a.nextDueDate > b.nextDueDate ? 1 : 0);
    });
    return list;
  }

  function getFrequentMistakes() {
    var state = load();
    var list = [];
    Object.keys(state.mistakes).forEach(function (k) {
      var m = state.mistakes[k];
      if (m && (m.lapses || 0) >= 2) list.push(m);
    });
    list.sort(function (a, b) { return (b.lapses || 0) - (a.lapses || 0); });
    return list;
  }

  function getMasteredMistakes() {
    var state = load();
    var list = [];
    Object.keys(state.mistakes).forEach(function (k) {
      var m = state.mistakes[k];
      if (m && m.mastered) list.push(m);
    });
    return list;
  }

  function getStageLabel(stage) {
    var idx = Math.min(STAGE_LABELS.length - 1, Math.max(0, stage || 0));
    return STAGE_LABELS[idx];
  }

  // -------------------------------------------------------------------------
  // Vocab Challenge (4 Stages x 40 Subcategories Life Flashcards + Light SRS)
  // -------------------------------------------------------------------------
  var CHALLENGE_STAGE_DAYS = [1, 3, 7, 14, 30];

  function getChallengeMap() {
    var state = load();
    return state.vocabChallenge || {};
  }

  function getChallengeRecord(wordId) {
    var map = getChallengeMap();
    return map[wordId] || null;
  }

  function recordChallengeReview(wordId, rating) {
    if (!wordId) return null;
    var state = load();
    if (!state.vocabChallenge) state.vocabChallenge = {};
    var today = todayLocalIso();
    var prev = state.vocabChallenge[wordId] || {
      status: "learning",
      stage: 0,
      nextDue: today,
      wrongCount: 0,
      starred: false,
      lastSeen: today
    };
    var next = Object.assign({}, prev, { lastSeen: today });
    if (rating === "again") {
      next.status = "learning";
      next.stage = 0;
      next.wrongCount = (prev.wrongCount || 0) + 1;
      next.nextDue = today;
    } else if (rating === "hard") {
      next.status = "familiar";
      var hardStage = prev.stage >= 1 ? 1 : 0;
      next.stage = hardStage;
      next.nextDue = shiftDateIso(today, CHALLENGE_STAGE_DAYS[hardStage]);
    } else {
      next.status = "mastered";
      var mStage = Math.min(CHALLENGE_STAGE_DAYS.length - 1, Math.max(2, (prev.stage || 0) + 1));
      next.stage = mStage;
      next.nextDue = shiftDateIso(today, CHALLENGE_STAGE_DAYS[mStage]);
    }
    state.vocabChallenge[wordId] = next;
    touchActiveToday(state);
    save(state);
    return next;
  }

  function toggleChallengeStar(wordId) {
    if (!wordId) return false;
    var state = load();
    if (!state.vocabChallenge) state.vocabChallenge = {};
    var today = todayLocalIso();
    var prev = state.vocabChallenge[wordId] || {
      status: "unseen",
      stage: 0,
      nextDue: null,
      wrongCount: 0,
      starred: false,
      lastSeen: null
    };
    prev.starred = !prev.starred;
    if (!prev.lastSeen && prev.starred) prev.lastSeen = today;
    state.vocabChallenge[wordId] = prev;
    save(state);
    return prev.starred;
  }

  function getChallengeStats(wordIds) {
    var ids = Array.isArray(wordIds) ? wordIds : [];
    var map = getChallengeMap();
    var today = todayLocalIso();
    var stats = {
      total: ids.length,
      mastered: 0,
      familiar: 0,
      learning: 0,
      unseen: 0,
      due: 0,
      starred: 0
    };
    for (var i = 0; i < ids.length; i++) {
      var rec = map[ids[i]];
      if (!rec || rec.status === "unseen") {
        stats.unseen++;
        if (rec && rec.starred) stats.starred++;
        continue;
      }
      if (rec.status === "mastered") stats.mastered++;
      else if (rec.status === "familiar") stats.familiar++;
      else stats.learning++;
      if (rec.nextDue && rec.nextDue <= today) stats.due++;
      if (rec.starred) stats.starred++;
    }
    return stats;
  }

  function buildChallengeQueue(words, opts) {
    var list = Array.isArray(words) ? words.slice() : [];
    var cfg = opts || {};
    var mode = cfg.mode || "all";
    var limit = cfg.limit || 15;
    var map = getChallengeMap();
    var today = todayLocalIso();

    if (mode === "due") {
      list = list.filter(function (w) {
        var r = map[w.id];
        return r && r.nextDue && r.nextDue <= today;
      });
    } else if (mode === "weak") {
      list = list.filter(function (w) {
        var r = map[w.id];
        return r && (r.status === "learning" || r.status === "familiar" || (r.wrongCount || 0) > 0 || r.starred);
      });
    } else if (mode === "starred") {
      list = list.filter(function (w) {
        var r = map[w.id];
        return r && r.starred;
      });
    }

    function priority(w) {
      var r = map[w.id];
      if (!r || r.status === "unseen") return 2;
      if (r.status === "learning" || (r.nextDue && r.nextDue <= today)) return 0;
      if (r.status === "familiar") return 1;
      return 3;
    }

    var keyed = list.map(function (w) {
      return { w: w, p: priority(w), rand: Math.random() };
    });
    keyed.sort(function (a, b) {
      if (a.p !== b.p) return a.p - b.p;
      return a.rand - b.rand;
    });
    var ordered = keyed.map(function (x) { return x.w; });
    if (mode === "session" && limit > 0 && ordered.length > limit) {
      return ordered.slice(0, limit);
    }
    return ordered;
  }

  function getChallengeBossStats() {
    var st = load().vocabChallengeBoss || {};
    return {
      basic: Object.assign({ clears: 0, bestSec: null }, st.basic || {}),
      timed: Object.assign({ clears: 0, bestSec: null }, st.timed || {})
    };
  }

  function recordChallengeBossClear(mode, elapsedSec) {
    var key = mode === "timed" ? "timed" : "basic";
    var state = load();
    if (!state.vocabChallengeBoss) {
      state.vocabChallengeBoss = {
        basic: { clears: 0, bestSec: null },
        timed: { clears: 0, bestSec: null }
      };
    }
    var rec = Object.assign({ clears: 0, bestSec: null }, state.vocabChallengeBoss[key] || {});
    rec.clears = (rec.clears || 0) + 1;
    var sec = typeof elapsedSec === "number" && isFinite(elapsedSec) ? Math.round(elapsedSec * 10) / 10 : null;
    if (sec !== null && (rec.bestSec === null || sec < rec.bestSec)) {
      rec.bestSec = sec;
    }
    state.vocabChallengeBoss[key] = rec;
    save(state);
    return rec;
  }

  function getChallengeVoiceStats(subId) {
    var vc = load().vocabChallengeVoice || {};
    var totalOk = Number(vc.totalOk) || 0;
    var totalAnswered = Number(vc.totalAnswered) || 0;
    var sessions = Number(vc.sessions) || 0;
    var accuracy = totalAnswered > 0 ? Math.round((totalOk / totalAnswered) * 100) : null;
    var bySub = vc.bySub || {};
    var subRaw = subId && bySub[subId] ? bySub[subId] : null;
    var sub = subRaw ? {
      ok: Number(subRaw.ok) || 0,
      total: Number(subRaw.total) || 0,
      sessions: Number(subRaw.sessions) || 0,
      accuracy: (Number(subRaw.total) || 0) > 0 ? Math.round(((Number(subRaw.ok) || 0) / (Number(subRaw.total) || 1)) * 100) : null,
      lastAccuracy: typeof subRaw.lastAccuracy === "number" ? subRaw.lastAccuracy : null,
      bestAccuracy: typeof subRaw.bestAccuracy === "number" ? subRaw.bestAccuracy : null,
      lastAt: subRaw.lastAt || null
    } : null;
    return {
      totalOk: totalOk,
      totalAnswered: totalAnswered,
      sessions: sessions,
      accuracy: accuracy,
      sub: sub,
      recent: Array.isArray(vc.recent) ? vc.recent.slice(0, 20) : []
    };
  }

  function recordChallengeVoiceSession(info) {
    var ok = Math.max(0, Number(info && info.ok) || 0);
    var total = Math.max(0, Number(info && info.total) || 0);
    if (total <= 0) return getChallengeVoiceStats(info && info.subId);
    if (ok > total) ok = total;
    var acc = Math.round((ok / total) * 100);
    var subId = info && info.subId ? String(info.subId) : "";
    var title = info && info.title ? String(info.title) : "單字語音挑戰";
    var nowIso = new Date().toISOString();

    var state = load();
    if (!state.vocabChallengeVoice) {
      state.vocabChallengeVoice = { totalOk: 0, totalAnswered: 0, sessions: 0, bySub: {}, recent: [] };
    }
    var vc = state.vocabChallengeVoice;
    vc.totalOk = (Number(vc.totalOk) || 0) + ok;
    vc.totalAnswered = (Number(vc.totalAnswered) || 0) + total;
    vc.sessions = (Number(vc.sessions) || 0) + 1;
    if (!vc.bySub || typeof vc.bySub !== "object") vc.bySub = {};
    if (subId) {
      var prev = vc.bySub[subId] || { ok: 0, total: 0, sessions: 0, lastAccuracy: null, bestAccuracy: null, lastAt: null };
      prev.ok = (Number(prev.ok) || 0) + ok;
      prev.total = (Number(prev.total) || 0) + total;
      prev.sessions = (Number(prev.sessions) || 0) + 1;
      prev.lastAccuracy = acc;
      prev.bestAccuracy = prev.bestAccuracy === null ? acc : Math.max(prev.bestAccuracy, acc);
      prev.lastAt = nowIso;
      vc.bySub[subId] = prev;
    }
    if (!Array.isArray(vc.recent)) vc.recent = [];
    vc.recent.unshift({
      subId: subId,
      title: title,
      ok: ok,
      total: total,
      accuracy: acc,
      at: nowIso
    });
    if (vc.recent.length > 20) vc.recent = vc.recent.slice(0, 20);

    touchActiveToday(state);
    appendLog(state, {
      lessonDate: todayLocalIso(),
      section: "單字語音挑戰",
      detail: title + "（正確率 " + acc + "%，" + ok + "/" + total + "）"
    });
    save(state);
    return getChallengeVoiceStats(subId);
  }

  // -------------------------------------------------------------------------
  // Prefs & Backup Export/Import
  // -------------------------------------------------------------------------
  function getPrefs() {
    return load().prefs;
  }

  function setPref(key, value) {
    var state = load();
    state.prefs[key] = value;
    save(state);
    return state.prefs;
  }

  function getDashboardStats() {
    var state = load();
    var completedCount = 0;
    var makeupCount = 0;
    var advanceCount = 0;
    Object.keys(state.lessonProgress).forEach(function (dt) {
      var rec = state.lessonProgress[dt];
      if (rec && rec.completedAt) {
        completedCount++;
        if (rec.isMakeup) makeupCount++;
        if (rec.isAdvance) advanceCount++;
      }
    });
    var bookmarkedCount = Object.keys(state.bookmarks).length;
    var notesCount = Object.keys(state.notes).length;
    return {
      streak: getStreak(),
      completedCount: completedCount,
      makeupCount: makeupCount,
      advanceCount: advanceCount,
      bookmarkedCount: bookmarkedCount,
      notesCount: notesCount,
      dueMistakesCount: getDueMistakes().length,
      upcomingMistakesCount: getUpcomingMistakes(28).length,
      frequentMistakesCount: getFrequentMistakes().length,
      masteredMistakesCount: getMasteredMistakes().length,
      skillStats: state.skillStats,
      recentLogs: state.recentLogs
    };
  }

  function exportUserJson() {
    var profile = global.JP_STORAGE.getActiveProfile();
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      schemaVersion: "3.0",
      profile: profile,
      state: load()
    }, null, 2);
  }

  function importUserJson(rawStr) {
    var parsed = JSON.parse(rawStr);
    if (!parsed || typeof parsed !== "object" || !parsed.state) {
      throw new Error("備份檔格式不正確，請選擇由本網站匯出的 JSON 檔。");
    }
    var normalized = normalizeState(parsed.state);
    save(normalized);
    return normalized;
  }

  global.JP_PROGRESS = {
    REVIEW_STAGES: REVIEW_STAGES,
    STEP_KEYS: STEP_KEYS,
    todayLocalIso: todayLocalIso,
    shiftDateIso: shiftDateIso,
    getLessonProgress: getLessonProgress,
    setLastStep: setLastStep,
    markStepDone: markStepDone,
    getLessonStatus: getLessonStatus,
    getMissedLessonDates: getMissedLessonDates,
    getAdvanceLessonDates: getAdvanceLessonDates,
    getStreak: getStreak,
    toggleBookmark: toggleBookmark,
    isBookmarked: isBookmarked,
    setNote: setNote,
    getNote: getNote,
    appendNote: appendNote,
    getErrorCount: getErrorCount,
    recordAttempt: recordAttempt,
    recordReviewResult: recordReviewResult,
    getDueMistakes: getDueMistakes,
    getUpcomingMistakes: getUpcomingMistakes,
    getFrequentMistakes: getFrequentMistakes,
    getMasteredMistakes: getMasteredMistakes,
    getStageLabel: getStageLabel,
    getChallengeRecord: getChallengeRecord,
    recordChallengeReview: recordChallengeReview,
    toggleChallengeStar: toggleChallengeStar,
    getChallengeStats: getChallengeStats,
    buildChallengeQueue: buildChallengeQueue,
    getChallengeBossStats: getChallengeBossStats,
    recordChallengeBossClear: recordChallengeBossClear,
    getChallengeVoiceStats: getChallengeVoiceStats,
    recordChallengeVoiceSession: recordChallengeVoiceSession,
    getPrefs: getPrefs,
    setPref: setPref,
    getDashboardStats: getDashboardStats,
    exportUserJson: exportUserJson,
    importUserJson: importUserJson
  };
})(window);

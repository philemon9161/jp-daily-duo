/* ==========================================================================
   日々日本語・歌謠日語 (songs_store.js)
   IndexedDB 本機儲存引擎：
   - songs         : 使用者本機匯入的歌曲 JSON（絕不上傳 GitHub）
   - progress      : 各曲目的分日完成進度、單字熟記／待複習、文法勾選、自訂 YouTube ID
   - challengeLogs : 每週單字配對與例句挑戰成績紀錄
   ========================================================================== */

(function (global) {
  'use strict';

  const DB_NAME = 'jp_song_learner_db';
  const DB_VERSION = 1;
  const STORES = {
    SONGS: 'songs',
    PROGRESS: 'progress',
    LOGS: 'challengeLogs'
  };

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) {
        reject(new Error('此瀏覽器不支援 IndexedDB'));
        return;
      }
      const req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (event) {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORES.SONGS)) {
          db.createObjectStore(STORES.SONGS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.PROGRESS)) {
          db.createObjectStore(STORES.PROGRESS, { keyPath: 'songId' });
        }
        if (!db.objectStoreNames.contains(STORES.LOGS)) {
          const logStore = db.createObjectStore(STORES.LOGS, { keyPath: 'id', autoIncrement: true });
          logStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('無法開啟 IndexedDB')); };
    });
    return dbPromise;
  }

  function txPromise(storeName, mode, runner) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = runner(store);
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  /* ------------------------------------------------------------------------
     驗證匯入的歌曲 JSON
     ------------------------------------------------------------------------ */
  function validateAndNormalizeSong(raw) {
    if (!raw || typeof raw !== 'object') {
      throw new Error('JSON 根結構必須是物件。');
    }
    const title = String(raw.title || '').trim();
    if (!title) throw new Error('缺少歌曲名稱（title）。');

    if (!Array.isArray(raw.lyrics) || raw.lyrics.length === 0) {
      throw new Error('缺少歌詞陣列（lyrics），至少需包含 1 句歌詞。');
    }
    if (!Array.isArray(raw.days) || raw.days.length === 0) {
      throw new Error('缺少分日學習排程（days），至少需包含 1 天。');
    }

    const id = String(raw.id || ('local-' + Date.now())).trim();
    const cleaned = Object.assign({}, raw);
    delete cleaned._aiPromptHint;

    cleaned.schemaVersion = String(raw.schemaVersion || '1.0');
    cleaned.id = id;
    cleaned.sourceType = 'local_import';
    cleaned.title = title;
    cleaned.titleReading = String(raw.titleReading || '');
    cleaned.titleZh = String(raw.titleZh || '');
    cleaned.artist = String(raw.artist || '未知歌手');
    cleaned.lyricist = String(raw.lyricist || '');
    cleaned.composer = String(raw.composer || '');
    cleaned.difficulty = String(raw.difficulty || 'N4');
    cleaned.youtubeVideoId = extractYouTubeId(raw.youtubeVideoId || '');
    cleaned.youtubeSearchQuery = String(raw.youtubeSearchQuery || (title + ' ' + cleaned.artist));
    cleaned.tags = Array.isArray(raw.tags) ? raw.tags.map(String) : ['本機匯入'];
    cleaned.importedAt = new Date().toISOString();

    cleaned.lyrics = raw.lyrics.map(function (line, idx) {
      return {
        id: String(line.id || ('L' + String(idx + 1).padStart(2, '0'))),
        section: String(line.section || ''),
        day: Number(line.day || 1),
        startSec: Number.isFinite(Number(line.startSec)) ? Number(line.startSec) : 0,
        endSec: Number.isFinite(Number(line.endSec)) ? Number(line.endSec) : 0,
        text: String(line.text || ''),
        ruby: Array.isArray(line.ruby) ? line.ruby : null,
        zh: String(line.zh || ''),
        standardJp: String(line.standardJp || ''),
        note: String(line.note || '')
      };
    });

    cleaned.days = raw.days.map(function (d, idx) {
      const dayNum = Number(d.day || (idx + 1));
      return {
        day: dayNum,
        title: String(d.title || ('Day ' + dayNum)),
        type: ['learn', 'practice', 'review', 'weekly_challenge'].indexOf(d.type) >= 0 ? d.type : 'learn',
        targetLineIds: Array.isArray(d.targetLineIds) ? d.targetLineIds.map(String) : [],
        vocab: Array.isArray(d.vocab) ? d.vocab.map(function (v, vi) {
          return {
            id: String(v.id || (id + '-v-' + dayNum + '-' + vi)),
            word: String(v.word || ''),
            reading: String(v.reading || ''),
            pos: String(v.pos || ''),
            meaning: String(v.meaning || ''),
            jlpt: String(v.jlpt || ''),
            lineId: String(v.lineId || ''),
            lyricNote: String(v.lyricNote || ''),
            examples: Array.isArray(v.examples) ? v.examples : []
          };
        }) : [],
        grammar: Array.isArray(d.grammar) ? d.grammar.map(function (g, gi) {
          return {
            id: String(g.id || (id + '-g-' + dayNum + '-' + gi)),
            pattern: String(g.pattern || ''),
            meaning: String(g.meaning || ''),
            jlpt: String(g.jlpt || ''),
            lineId: String(g.lineId || ''),
            explanation: String(g.explanation || ''),
            examples: Array.isArray(g.examples) ? g.examples : []
          };
        }) : [],
        tasks: Array.isArray(d.tasks) ? d.tasks.map(String) : []
      };
    });

    cleaned.totalDays = cleaned.days.length;
    return cleaned;
  }

  /* ------------------------------------------------------------------------
     YouTube URL / ID 解析工具
     ------------------------------------------------------------------------ */
  function extractYouTubeId(input) {
    if (!input) return '';
    const trimmed = String(input).trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const patterns = [
      /[?&]v=([a-zA-Z0-9_-]{11})/,
      /youtu\.be\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/
    ];
    for (let i = 0; i < patterns.length; i++) {
      const m = trimmed.match(patterns[i]);
      if (m && m[1]) return m[1];
    }
    return '';
  }

  /* ------------------------------------------------------------------------
     公開 API：歌曲庫、進度、挑戰紀錄
     ------------------------------------------------------------------------ */
  function getLocalSongs() {
    return txPromise(STORES.SONGS, 'readonly', function (store) {
      return store.getAll();
    }).catch(function () { return []; });
  }

  function getAllSongs() {
    const builtins = (global.SongsData && global.SongsData.BUILTIN_SONGS) ? global.SongsData.BUILTIN_SONGS : [];
    return getLocalSongs().then(function (locals) {
      return builtins.concat(locals);
    });
  }

  function saveLocalSong(rawJson) {
    const normalized = validateAndNormalizeSong(rawJson);
    return txPromise(STORES.SONGS, 'readwrite', function (store) {
      return store.put(normalized);
    }).then(function () { return normalized; });
  }

  function deleteLocalSong(songId) {
    return txPromise(STORES.SONGS, 'readwrite', function (store) {
      return store.delete(songId);
    });
  }

  function defaultProgress(songId) {
    return {
      songId: songId,
      completedDays: [],
      knownVocabIds: [],
      reviewVocabIds: [],
      completedGrammarIds: [],
      checkedTasks: {},
      customYoutubeId: '',
      timeOffsetSec: 0,
      customTimings: {},
      updatedAt: null
    };
  }

  function getProgress(songId) {
    return txPromise(STORES.PROGRESS, 'readonly', function (store) {
      return store.get(songId);
    }).then(function (res) {
      return res ? Object.assign(defaultProgress(songId), res) : defaultProgress(songId);
    }).catch(function () {
      return defaultProgress(songId);
    });
  }

  function getAllProgressMap() {
    return txPromise(STORES.PROGRESS, 'readonly', function (store) {
      return store.getAll();
    }).then(function (list) {
      const map = {};
      (list || []).forEach(function (item) {
        map[item.songId] = Object.assign(defaultProgress(item.songId), item);
      });
      return map;
    }).catch(function () { return {}; });
  }

  function saveProgress(progressObj) {
    const data = Object.assign({}, progressObj, { updatedAt: new Date().toISOString() });
    return txPromise(STORES.PROGRESS, 'readwrite', function (store) {
      return store.put(data);
    }).then(function () { return data; });
  }

  function addChallengeLog(entry) {
    const record = Object.assign({}, entry, {
      createdAt: new Date().toISOString()
    });
    return txPromise(STORES.LOGS, 'readwrite', function (store) {
      return store.add(record);
    });
  }

  function getChallengeLogs() {
    return txPromise(STORES.LOGS, 'readonly', function (store) {
      return store.getAll();
    }).then(function (list) {
      return (list || []).sort(function (a, b) {
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    }).catch(function () { return []; });
  }

  /* ------------------------------------------------------------------------
     LRC 動態歌詞解析與自動對時（純前端，支援 [mm:ss.xx] 與間奏空白行）
     ------------------------------------------------------------------------ */
  function normalizeLyricForMatch(str) {
    return String(str || '')
      .replace(/[\s　、。,.!！?？「」『』（）()・\-~～]/g, '')
      .toLowerCase();
  }

  function parseLrc(lrcText) {
    const lines = String(lrcText || '').split(/\r?\n/);
    const rawEvents = [];
    const tagRe = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

    lines.forEach(function (line) {
      const timestamps = [];
      let match;
      tagRe.lastIndex = 0;
      while ((match = tagRe.exec(line)) !== null) {
        const min = parseInt(match[1], 10);
        const sec = parseInt(match[2], 10);
        const fracRaw = match[3] || '0';
        const frac = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
        timestamps.push(Math.round((min * 60 + sec + frac) * 10) / 10);
      }
      if (timestamps.length === 0) return;
      const text = line.replace(tagRe, '').trim();
      timestamps.forEach(function (t) {
        rawEvents.push({ time: t, text: text });
      });
    });

    rawEvents.sort(function (a, b) { return a.time - b.time; });

    const entries = [];
    for (let i = 0; i < rawEvents.length; i++) {
      const cur = rawEvents[i];
      if (!cur.text) continue; // 空白行只作為前一句的結束標記
      const next = rawEvents[i + 1];
      const endSec = next && next.time > cur.time
        ? Math.round(next.time * 10) / 10
        : Math.round((cur.time + 8) * 10) / 10;
      entries.push({
        startSec: cur.time,
        endSec: endSec,
        text: cur.text,
        norm: normalizeLyricForMatch(cur.text)
      });
    }
    return entries;
  }

  function applyLrcToLyrics(lrcText, songLyrics) {
    const entries = parseLrc(lrcText);
    if (entries.length === 0) {
      throw new Error('找不到有效的 [mm:ss.xx] 時間戳，請確認為標準 .lrc 格式。');
    }

    const timings = {};
    const usedIdx = {};
    let textMatched = 0;

    songLyrics.forEach(function (line) {
      const normText = normalizeLyricForMatch(line.text);
      const normKana = normalizeLyricForMatch(line.ttsText || '');
      let hitIdx = -1;
      for (let i = 0; i < entries.length; i++) {
        if (usedIdx[i]) continue;
        const en = entries[i].norm;
        if (!en) continue;
        if (en === normText || (normKana && en === normKana) ||
            (normText.length >= 4 && (en.indexOf(normText) >= 0 || normText.indexOf(en) >= 0))) {
          hitIdx = i;
          break;
        }
      }
      if (hitIdx >= 0) {
        usedIdx[hitIdx] = true;
        timings[line.id] = {
          startSec: entries[hitIdx].startSec,
          endSec: entries[hitIdx].endSec
        };
        textMatched++;
      }
    });

    // 若文字比對命中率低於 50%（例如假名 LRC 對漢字 JSON），改採依序對應
    let mode = 'text';
    if (textMatched < Math.ceil(songLyrics.length * 0.5)) {
      mode = 'sequence';
      const seqTimings = {};
      const count = Math.min(songLyrics.length, entries.length);
      for (let i = 0; i < count; i++) {
        seqTimings[songLyrics[i].id] = {
          startSec: entries[i].startSec,
          endSec: entries[i].endSec
        };
      }
      return { timings: seqTimings, matchedCount: count, totalLrc: entries.length, mode: mode };
    }

    return { timings: timings, matchedCount: textMatched, totalLrc: entries.length, mode: mode };
  }

  function buildExportSongWithTimings(song, prog) {
    const copy = JSON.parse(JSON.stringify(song));
    const offset = Number(prog && prog.timeOffsetSec) || 0;
    const custom = (prog && prog.customTimings) || {};
    if (prog && prog.customYoutubeId) {
      copy.youtubeVideoId = prog.customYoutubeId;
    }
    if (Array.isArray(copy.lyrics)) {
      copy.lyrics = copy.lyrics.map(function (line) {
        const ov = custom[line.id];
        const baseStart = ov ? Number(ov.startSec) : Number(line.startSec || 0);
        const baseEnd = ov ? Number(ov.endSec) : Number(line.endSec || 0);
        line.startSec = Math.max(0, Math.round((baseStart + offset) * 10) / 10);
        line.endSec = Math.max(line.startSec, Math.round((baseEnd + offset) * 10) / 10);
        return line;
      });
    }
    return copy;
  }

  /* ------------------------------------------------------------------------
     檔案下載輔助（下載空白 JSON 範本／匯出單曲 JSON）
     ------------------------------------------------------------------------ */
  function triggerJsonDownload(obj, filename) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function downloadBlankTemplate() {
    const tpl = global.SongsData.createBlankTemplate();
    triggerJsonDownload(tpl, 'jp_song_template.json');
  }

  global.SongsStore = {
    extractYouTubeId: extractYouTubeId,
    validateAndNormalizeSong: validateAndNormalizeSong,
    getLocalSongs: getLocalSongs,
    getAllSongs: getAllSongs,
    saveLocalSong: saveLocalSong,
    deleteLocalSong: deleteLocalSong,
    getProgress: getProgress,
    getAllProgressMap: getAllProgressMap,
    saveProgress: saveProgress,
    addChallengeLog: addChallengeLog,
    getChallengeLogs: getChallengeLogs,
    triggerJsonDownload: triggerJsonDownload,
    downloadBlankTemplate: downloadBlankTemplate,
    parseLrc: parseLrc,
    applyLrcToLyrics: applyLrcToLyrics,
    buildExportSongWithTimings: buildExportSongWithTimings
  };
})(window);

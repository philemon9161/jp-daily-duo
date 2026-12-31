/* ==========================================================================
   日々日本語・歌謠日語 (songs_app.js)
   主控制器與 4 個分頁視圖：
   1. library   : 歌曲庫（3 首公有領域示範曲 + 本機 JSON 匯入 + 下載空白範本）
   2. study     : 分日學習教室（三步驟分頁：① 歌詞與雙軌播放＋LRC/前奏對時、② 單字單卡翻頁、③ 文法單卡翻頁）
   3. challenge : 每週挑戰中心（單字配對挑戰 + 例句填空挑戰）
   4. record    : 學習紀錄與印章（各曲進度、待複習單字清單、挑戰歷史）
   ========================================================================== */

(function (global) {
  'use strict';

  const LEVEL_STORAGE_KEY = 'jp_songs_level_filter';
  const LEVEL_OPTIONS = [
    { key: 'all', label: '全部' },
    { key: 'beginner', label: '初級 (N5)' },
    { key: 'intermediate', label: '中級 (N5–N4)' },
    { key: 'advanced', label: '高級 (N4–N3/N2)' }
  ];

  function readSavedLevel() {
    try {
      const v = global.localStorage && global.localStorage.getItem(LEVEL_STORAGE_KEY);
      if (v === 'all' || v === 'beginner' || v === 'intermediate' || v === 'advanced') return v;
    } catch (_) {}
    return 'all';
  }

  function saveLevel(lvl) {
    try {
      if (global.localStorage) global.localStorage.setItem(LEVEL_STORAGE_KEY, lvl);
    } catch (_) {}
  }

  function matchesLevelFilter(jlptStr, levelFilter) {
    if (!levelFilter || levelFilter === 'all') return true;
    const raw = String(jlptStr || '').toUpperCase();
    if (!raw) return false;
    if (levelFilter === 'beginner') return raw.indexOf('N5') >= 0;
    if (levelFilter === 'intermediate') return raw.indexOf('N5') >= 0 || raw.indexOf('N4') >= 0;
    if (levelFilter === 'advanced') return raw.indexOf('N4') >= 0 || raw.indexOf('N3') >= 0 || raw.indexOf('N2') >= 0 || raw.indexOf('古') >= 0;
    return true;
  }

  function getLevelLabel(levelKey) {
    const found = LEVEL_OPTIONS.find(function (o) { return o.key === levelKey; });
    return found ? found.label : '全部';
  }

  const state = {
    tab: 'library',
    songs: [],
    progressMap: {},
    challengeLogs: [],
    currentSongId: 'pd-akatombo',
    currentDay: 1,
    studyStep: 'lyrics', // 'lyrics' | 'vocab' | 'grammar'
    levelFilter: readSavedLevel(),
    vocabIndex: 0,
    grammarIndex: 0,
    vocabFlashcardMode: false,
    vocabRevealed: false,
    showRuby: true,
    showZh: true,
    showStandardJp: true,
    loopEnabled: true,
    autoScroll: true,
    repeatingLineId: null,
    activeLineId: null,
    expandedLineId: null,
    userScrollPauseUntil: 0,
    playerObserver: null,
    syncToolsOpen: false,
    tapSyncMode: false,
    lrcPasteOpen: false,
    rate: 1.0,
    fontScale: 'lg',
    activeChallengeHandle: null,
    challengeMode: 'matching',
    challengeScope: 'all',
    challengeShowReading: true
  };

  function isMobileDevice() {
    try {
      return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    } catch (_) {
      return false;
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderRubyHtml(rubyArr, fallbackText) {
    if (!Array.isArray(rubyArr) || rubyArr.length === 0) {
      return escapeHtml(fallbackText || '');
    }
    return rubyArr.map(function (seg) {
      const t = escapeHtml(seg.t || '');
      if (seg.r) {
        return '<ruby>' + t + '<rt>' + escapeHtml(seg.r) + '</rt></ruby>';
      }
      return t;
    }).join('');
  }

  function showToast(msg) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () {
      el.classList.add('is-fading');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 300);
    }, 2600);
  }

  function getSongById(id) {
    return state.songs.find(function (s) { return s.id === id; }) || state.songs[0] || null;
  }

  function getProgress(songId) {
    if (!state.progressMap[songId]) {
      state.progressMap[songId] = {
        songId: songId,
        completedDays: [],
        knownVocabIds: [],
        reviewVocabIds: [],
        reviewGrammarIds: [],
        completedGrammarIds: [],
        checkedTasks: {},
        customYoutubeId: '',
        timeOffsetSec: 0,
        pitchSemitones: 0,
        customTimings: {},
        lrcMeta: null
      };
    }
    return state.progressMap[songId];
  }

  function persistProgress(songId) {
    const prog = getProgress(songId);
    return global.SongsStore.saveProgress(prog).then(function (saved) {
      state.progressMap[songId] = saved;
      return saved;
    });
  }

  function getEffectiveYoutubeId(song) {
    if (!song) return '';
    const prog = getProgress(song.id);
    return prog.customYoutubeId || song.youtubeVideoId || '';
  }

  function getEffectiveLineTiming(line, prog) {
    const offset = Number(prog && prog.timeOffsetSec) || 0;
    const ov = prog && prog.customTimings && prog.customTimings[line.id];
    const baseStart = ov ? Number(ov.startSec) : Number(line.startSec || 0);
    const baseEnd = ov ? Number(ov.endSec) : Number(line.endSec || 0);
    const startSec = Math.max(0, Math.round((baseStart + offset) * 10) / 10);
    const endSec = Math.max(startSec, Math.round((baseEnd + offset) * 10) / 10);
    return { startSec: startSec, endSec: endSec };
  }

  function formatSec(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return m + ':' + String(r).padStart(2, '0');
  }

  function formatOffset(sec) {
    const v = Math.round((Number(sec) || 0) * 10) / 10;
    if (v === 0) return '0s';
    return (v > 0 ? '+' : '') + v + 's';
  }

  function formatPitchLabel(semitones) {
    const n = Math.round(Number(semitones) || 0);
    if (n === 0) return '原調';
    return (n > 0 ? '+' : '') + n + ' KEY';
  }

  function attachSwipe(el, onLeft, onRight) {
    if (!el) return;
    let startX = 0;
    let startY = 0;
    el.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    }, { passive: true });
    el.addEventListener('touchend', function (e) {
      if (!e.changedTouches || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx < 0) onLeft();
        else onRight();
      }
    }, { passive: true });
  }

  /* ------------------------------------------------------------------------
     初始化與資料載入
     ------------------------------------------------------------------------ */
  function loadAllData() {
    return Promise.all([
      global.SongsStore.getAllSongs(),
      global.SongsStore.getAllProgressMap(),
      global.SongsStore.getChallengeLogs()
    ]).then(function (res) {
      state.songs = res[0] || [];
      state.progressMap = res[1] || {};
      state.challengeLogs = res[2] || [];
      if (!getSongById(state.currentSongId) && state.songs.length > 0) {
        state.currentSongId = state.songs[0].id;
      }
    });
  }

  function cleanupStudyObserver() {
    if (state.playerObserver) {
      try { state.playerObserver.disconnect(); } catch (_) {}
      state.playerObserver = null;
    }
  }

  function isChallengeDay(song, dayNum) {
    const dayObj = song && song.days
      ? song.days.find(function (d) { return d.day === dayNum; })
      : null;
    return Boolean(dayObj && dayObj.type === 'weekly_challenge');
  }

  function openSongChallenge(songId) {
    if (songId) state.currentSongId = songId;
    state.challengeScope = 'current';
    setTab('challenge');
  }

  function setTab(tabName) {
    cleanupStudyObserver();
    if (state.activeChallengeHandle && typeof state.activeChallengeHandle.destroy === 'function') {
      state.activeChallengeHandle.destroy();
      state.activeChallengeHandle = null;
    }
    if (tabName !== 'study' && global.SongsPlayer) {
      global.SongsPlayer.destroy();
    }
    state.repeatingLineId = null;
    state.activeLineId = null;
    state.expandedLineId = null;
    state.tab = tabName;
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tabName);
    });
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const audioRestoreChecked = {};

  function ensureLocalAudioRestored(songId) {
    if (!songId || !global.SongsStore || typeof global.SongsStore.getLocalAudio !== 'function') {
      return Promise.resolve(false);
    }
    if (global.SongsPlayer.getLocalAudioInfo(songId)) {
      audioRestoreChecked[songId] = true;
      return Promise.resolve(true);
    }
    if (audioRestoreChecked[songId]) {
      return Promise.resolve(false);
    }
    audioRestoreChecked[songId] = true;
    return global.SongsStore.getLocalAudio(songId).then(function (rec) {
      if (rec && rec.blob) {
        global.SongsPlayer.setLocalAudioFile(rec.blob, songId, rec.name);
        return true;
      }
      return false;
    }).catch(function () { return false; });
  }

  function openSongStudy(songId, dayNum) {
    state.currentSongId = songId;
    const song = getSongById(songId);
    const maxDay = song && song.days ? song.days.length : 1;
    const targetDay = Math.min(Math.max(1, dayNum || 1), maxDay);
    if (isChallengeDay(song, targetDay)) {
      openSongChallenge(songId);
      return;
    }
    state.currentDay = targetDay;
    state.studyStep = 'lyrics';
    state.vocabIndex = 0;
    state.grammarIndex = 0;
    state.vocabRevealed = false;
    state.loopEnabled = true;
    state.repeatingLineId = null;
    state.activeLineId = null;
    state.expandedLineId = null;
    ensureLocalAudioRestored(songId).then(function () {
      setTab('study');
    });
  }

  function render() {
    document.body.classList.toggle('hide-ruby', !state.showRuby);
    const root = document.getElementById('songs-root');
    if (!root) return;

    if (state.tab === 'library') renderLibrary(root);
    else if (state.tab === 'study') renderStudy(root);
    else if (state.tab === 'challenge') renderChallenge(root);
    else if (state.tab === 'record') renderRecord(root);
  }

  /* ------------------------------------------------------------------------
     視圖 1：歌曲庫與本機 JSON 匯入
     ------------------------------------------------------------------------ */
  function renderLibrary(root) {
    const builtins = state.songs.filter(function (s) { return s.sourceType === 'builtin_pd'; });
    const locals = state.songs.filter(function (s) { return s.sourceType !== 'builtin_pd'; });

    let html =
      '<section class="hero-card">' +
        '<div class="hero-eyebrow">歌謠日語・5～7 天分日學習法</div>' +
        '<h1>用日文歌學單字與文法</h1>' +
        '<p class="hero-desc">內建 3 首日本公有領域經典示範曲；你喜歡的 J-POP 或動漫歌可下載空白 JSON 範本、請 AI 轉換後匯入本機瀏覽器（IndexedDB），歌詞與音檔僅留存於你的裝置中，絕不上傳 GitHub。</p>' +
        '<div class="hero-actions">' +
          '<label class="btn-primary file-import-btn">' +
            '<input type="file" id="import-json-input" accept=".json,application/json" hidden>' +
            '<span>匯入本機歌曲 JSON</span>' +
          '</label>' +
          '<button type="button" id="btn-download-template" class="btn-secondary">下載空白 JSON 範本</button>' +
        '</div>' +
      '</section>';

    html += '<section class="section-block"><h2 class="section-title">內建公有領域示範曲（3 首）</h2><div class="song-grid">';
    builtins.forEach(function (song) { html += renderSongCard(song); });
    html += '</div></section>';

    html += '<section class="section-block"><h2 class="section-title">本機匯入歌曲（僅存於此瀏覽器 IndexedDB）</h2>';
    if (locals.length === 0) {
      html +=
        '<div class="empty-card">' +
          '<p>尚未匯入個人歌曲。你可以點擊上方「<strong>下載空白 JSON 範本</strong>」，貼給 AI 協助把喜歡的日文歌轉成同格式 JSON，再匯入這裡開始 5～7 天學習。</p>' +
        '</div>';
    } else {
      html += '<div class="song-grid">';
      locals.forEach(function (song) { html += renderSongCard(song); });
      html += '</div>';
    }
    html += '</section>';

    root.innerHTML = html;

    const importInput = root.querySelector('#import-json-input');
    if (importInput) {
      importInput.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const parsed = JSON.parse(String(reader.result || ''));
            if (parsed && parsed.backupType === 'jp_songs_full_backup') {
              global.SongsStore.importFullBackup(parsed).then(function (res) {
                return loadAllData().then(function () {
                  showToast('已還原完整備份：' + res.songsImported + ' 首歌、' + res.progressMerged + ' 筆進度、' + res.logsAdded + ' 筆挑戰');
                  render();
                });
              }).catch(function (err) {
                showToast('備份還原失敗：' + (err && err.message ? err.message : '格式錯誤'));
              });
              return;
            }
            global.SongsStore.saveLocalSong(parsed).then(function (saved) {
              return loadAllData().then(function () {
                showToast('已匯入《' + saved.title + '》（共 ' + saved.totalDays + ' 天課程）');
                render();
              });
            }).catch(function (err) {
              showToast('匯入失敗：' + (err && err.message ? err.message : '格式錯誤'));
            });
          } catch (_) {
            showToast('JSON 解析失敗，請確認檔案格式正確。');
          }
        };
        reader.readAsText(file, 'utf-8');
        importInput.value = '';
      });
    }

    const dlBtn = root.querySelector('#btn-download-template');
    if (dlBtn) {
      dlBtn.addEventListener('click', function () {
        global.SongsStore.downloadBlankTemplate();
        showToast('已下載空白範本 jp_song_template.json');
      });
    }

    root.querySelectorAll('[data-open-song]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-open-song');
        const prog = getProgress(sid);
        const song = getSongById(sid);
        let nextDay = 1;
        if (song && song.days) {
          for (let i = 0; i < song.days.length; i++) {
            if (prog.completedDays.indexOf(song.days[i].day) < 0) {
              nextDay = song.days[i].day;
              break;
            }
          }
        }
        openSongStudy(sid, nextDay);
      });
    });

    root.querySelectorAll('[data-delete-song]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-delete-song');
        const song = getSongById(sid);
        if (!song) return;
        if (!window.confirm('確定要從本機刪除《' + song.title + '》嗎？（不會影響 GitHub 檔案）')) return;
        global.SongsStore.deleteLocalSong(sid).then(function () {
          return loadAllData();
        }).then(function () {
          showToast('已刪除《' + song.title + '》');
          render();
        });
      });
    });

    root.querySelectorAll('[data-export-song]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-export-song');
        const song = getSongById(sid);
        if (song) {
          const exported = global.SongsStore.buildExportSongWithTimings(song, getProgress(sid));
          global.SongsStore.triggerJsonDownload(exported, song.id + '.json');
          showToast('已匯出《' + song.title + '》JSON（含校準時間軸）');
        }
      });
    });
  }

  function renderSongCard(song) {
    const prog = getProgress(song.id);
    const doneCount = prog.completedDays.length;
    const total = song.days ? song.days.length : song.totalDays;
    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const vocabCount = (song.days || []).reduce(function (acc, d) { return acc + (d.vocab ? d.vocab.length : 0); }, 0);
    const grammarCount = (song.days || []).reduce(function (acc, d) { return acc + (d.grammar ? d.grammar.length : 0); }, 0);

    return (
      '<article class="song-card">' +
        '<div class="song-card-top">' +
          '<span class="badge badge-level">' + escapeHtml(song.difficulty) + '</span>' +
          '<span class="badge ' + (song.sourceType === 'builtin_pd' ? 'badge-pd' : 'badge-local') + '">' +
            (song.sourceType === 'builtin_pd' ? '公有領域' : '本機匯入') +
          '</span>' +
          (doneCount >= total && total > 0 ? '<span class="hanko-mini">済</span>' : '') +
        '</div>' +
        '<h3 class="song-card-title">' + escapeHtml(song.title) + '</h3>' +
        '<p class="song-card-sub">' + escapeHtml(song.titleReading) + (song.titleZh ? '｜' + escapeHtml(song.titleZh) : '') + '</p>' +
        '<p class="song-card-meta">' + escapeHtml(song.artist) + '・' + total + ' 天課程・' + vocabCount + ' 單字・' + grammarCount + ' 文法</p>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="progress-caption">學習進度：' + doneCount + ' / ' + total + ' 天（' + pct + '%）</div>' +
        '<div class="song-card-actions">' +
          '<button type="button" class="btn-primary" data-open-song="' + escapeHtml(song.id) + '">' +
            (doneCount > 0 ? '繼續學習' : '開始 Day 1') +
          '</button>' +
          '<button type="button" class="btn-ghost" data-export-song="' + escapeHtml(song.id) + '" title="匯出此曲 JSON（含校準秒數）">匯出</button>' +
          (song.sourceType !== 'builtin_pd'
            ? '<button type="button" class="btn-ghost btn-danger" data-delete-song="' + escapeHtml(song.id) + '">刪除</button>'
            : '') +
        '</div>' +
      '</article>'
    );
  }

  /* ------------------------------------------------------------------------
     視圖 2：分日學習教室（三步驟分頁 ＋ 單卡翻頁 ＋ 雙軌播放對時）
     ------------------------------------------------------------------------ */
  function renderStudy(root) {
    const song = getSongById(state.currentSongId);
    if (!song) {
      root.innerHTML = '<div class="empty-card"><p>找不到歌曲，請先回到歌曲庫選擇曲目。</p></div>';
      return;
    }

    const prog = getProgress(song.id);
    const dayObj = (song.days || []).find(function (d) { return d.day === state.currentDay; }) || song.days[0];
    const isDayDone = prog.completedDays.indexOf(dayObj.day) >= 0;
    const ytId = getEffectiveYoutubeId(song);
    const localAudio = global.SongsPlayer.getLocalAudioInfo(song.id);
    if (!localAudio && !audioRestoreChecked[song.id]) {
      ensureLocalAudioRestored(song.id).then(function (restored) {
        if (restored && state.tab === 'study' && state.currentSongId === song.id) {
          render();
        }
      });
    }

    global.SongsPlayer.setSongTtsAudio(song.ttsAudio || null);
    if (typeof global.SongsPlayer.setVoiceForDay === 'function') {
      global.SongsPlayer.setVoiceForDay(dayObj.day);
    }

    const targetLines = (dayObj.type === 'practice')
      ? song.lyrics
      : ((dayObj.targetLineIds && dayObj.targetLineIds.length > 0)
          ? song.lyrics.filter(function (l) { return dayObj.targetLineIds.indexOf(l.id) >= 0; })
          : song.lyrics);

    const rawHasVocab = (dayObj.vocab && dayObj.vocab.length > 0) ||
      Boolean(dayObj.vocabByLevel && (
        (dayObj.vocabByLevel.beginner && dayObj.vocabByLevel.beginner.length > 0) ||
        (dayObj.vocabByLevel.intermediate && dayObj.vocabByLevel.intermediate.length > 0) ||
        (dayObj.vocabByLevel.advanced && dayObj.vocabByLevel.advanced.length > 0)
      ));
    const rawHasGrammar = (dayObj.grammar && dayObj.grammar.length > 0) ||
      Boolean(dayObj.grammarByLevel && (
        (dayObj.grammarByLevel.beginner && dayObj.grammarByLevel.beginner.length > 0) ||
        (dayObj.grammarByLevel.intermediate && dayObj.grammarByLevel.intermediate.length > 0) ||
        (dayObj.grammarByLevel.advanced && dayObj.grammarByLevel.advanced.length > 0)
      ));

    const vocabList = getDayFilteredVocab(song, dayObj, targetLines, state.levelFilter);
    const grammarList = getDayFilteredGrammar(song, dayObj, targetLines, state.levelFilter);
    const hasVocab = rawHasVocab;
    const hasGrammar = rawHasGrammar;

    if (state.studyStep === 'vocab' && !hasVocab) state.studyStep = 'lyrics';
    if (state.studyStep === 'grammar' && !hasGrammar) state.studyStep = 'lyrics';

    let html =
      '<div class="study-header">' +
        '<div>' +
          '<button type="button" id="btn-back-library" class="link-back">← 返回歌曲庫</button>' +
          '<h1 class="study-title">' + escapeHtml(song.title) +
            '<span class="study-title-zh">' + (song.titleZh ? '（' + escapeHtml(song.titleZh) + '）' : '') + '</span>' +
          '</h1>' +
          '<p class="study-meta">' + escapeHtml(song.artist) +
            (song.lyricist ? '・作詞：' + escapeHtml(song.lyricist) : '') +
            (song.composer ? '・作曲：' + escapeHtml(song.composer) : '') +
          '</p>' +
        '</div>' +
        '<div class="study-song-switch">' +
          '<label for="study-song-select" class="sr-only">切換歌曲</label>' +
          '<select id="study-song-select" class="select-input">' +
            state.songs.map(function (s) {
              return '<option value="' + escapeHtml(s.id) + '"' + (s.id === song.id ? ' selected' : '') + '>' +
                escapeHtml(s.title) + '（' + escapeHtml(s.difficulty) + '）</option>';
            }).join('') +
          '</select>' +
        '</div>' +
      '</div>';

    /* 分日切換條 */
    html += '<div class="day-stepper" role="tablist" aria-label="分日學習進度">';
    song.days.forEach(function (d) {
      const done = prog.completedDays.indexOf(d.day) >= 0;
      const active = d.day === dayObj.day;
      html +=
        '<button type="button" class="day-pill' + (active ? ' is-active' : '') + (done ? ' is-done' : '') + '" data-day="' + d.day + '">' +
          '<span class="day-pill-num">Day ' + d.day + '</span>' +
          '<span class="day-pill-tag">' + dayTypeLabel(d.type) + (done ? ' ✓' : '') + '</span>' +
        '</button>';
    });
    html += '</div>';

    /* 三步驟子分頁（聚焦免長捲幕） */
    if (hasVocab || hasGrammar) {
      const vTabCount = vocabList.length > 0 ? (Math.min(state.vocabIndex, vocabList.length - 1) + 1) + '/' + vocabList.length : '0';
      const gTabCount = grammarList.length > 0 ? (Math.min(state.grammarIndex, grammarList.length - 1) + 1) + '/' + grammarList.length : '0';
      html +=
        '<div class="step-tabs" role="tablist" aria-label="本日學習步驟">' +
          '<button type="button" class="step-tab' + (state.studyStep === 'lyrics' ? ' is-active' : '') + '" data-step="lyrics">① 歌詞與播放</button>' +
          (hasVocab
            ? '<button type="button" class="step-tab' + (state.studyStep === 'vocab' ? ' is-active' : '') + '" data-step="vocab">② 單字翻頁 (' + vTabCount + ')</button>'
            : '') +
          (hasGrammar
            ? '<button type="button" class="step-tab' + (state.studyStep === 'grammar' ? ' is-active' : '') + '" data-step="grammar">③ 文法翻頁 (' + gTabCount + ')</button>'
            : '') +
        '</div>';
    }

    if (state.studyStep === 'lyrics') {
      html += renderLyricsStepHtml(song, dayObj, prog, targetLines, ytId, localAudio, hasVocab, hasGrammar);
    } else if (state.studyStep === 'vocab') {
      html += renderVocabPagerHtml(vocabList, prog, hasGrammar);
    } else if (state.studyStep === 'grammar') {
      html += renderGrammarPagerHtml(grammarList, prog, dayObj, isDayDone);
    }

    const nextDayObj = (song.days || []).find(function (d) { return d.day === dayObj.day + 1; });

    /* 本日完成印章列 */
    html +=
      '<section class="day-finish-bar">' +
        '<button type="button" id="btn-complete-day" class="' + (isDayDone ? 'btn-secondary' : 'btn-primary') + '">' +
          (isDayDone ? '✓ Day ' + dayObj.day + ' 已蓋印完成（點擊取消）' : '完成 Day ' + dayObj.day + ' 並蓋上「済」印章') +
        '</button>' +
        (nextDayObj
          ? '<button type="button" id="btn-next-day" class="btn-secondary">' +
              (nextDayObj.type === 'weekly_challenge'
                ? '前往 Day ' + nextDayObj.day + ' 挑戰 →'
                : '前往 Day ' + nextDayObj.day + ' →') +
            '</button>'
          : '') +
      '</section>';

    root.innerHTML = html;

    /* 掛載音訊／YouTube（僅在歌詞分頁） */
    cleanupStudyObserver();
    if (state.studyStep === 'lyrics') {
      const timings = targetLines.map(function (l) { return getEffectiveLineTiming(l, prog); });
      const firstStart = timings.length > 0 ? timings[0].startSec : 0;
      const lastEnd = timings.length > 0 ? timings[timings.length - 1].endSec : 0;
      const loopObj = state.loopEnabled && lastEnd > firstStart ? { start: firstStart, end: lastEnd } : null;

      const syncPitchTransportUi = function (info) {
        const st = info || {
          semitones: global.SongsPlayer.getPitchSemitones(),
          decoding: global.SongsPlayer.isPitchDecoding()
        };
        const semitones = Math.round(Number(st.semitones) || 0);
        const decoding = Boolean(st.decoding);
        const audioEl = root.querySelector('#local-audio-host');
        const pitchBar = root.querySelector('#pitch-audio-bar');
        const resetBtn = root.querySelector('#btn-pitch-reset');
        const decHint = root.querySelector('#pitch-decoding-hint');
        const downBtn = root.querySelector('[data-pitch-delta="-1"]');
        const upBtn = root.querySelector('[data-pitch-delta="1"]');
        const minSemi = global.SongsPitchEngine ? global.SongsPitchEngine.MIN_SEMITONES : -6;
        const maxSemi = global.SongsPitchEngine ? global.SongsPitchEngine.MAX_SEMITONES : 6;

        if (resetBtn) {
          resetBtn.textContent = formatPitchLabel(semitones);
          resetBtn.classList.toggle('is-active', semitones !== 0);
        }
        if (downBtn) downBtn.disabled = semitones <= minSemi;
        if (upBtn) upBtn.disabled = semitones >= maxSemi;
        if (audioEl) audioEl.hidden = semitones !== 0;
        if (pitchBar) pitchBar.hidden = semitones === 0;
        if (decHint) {
          decHint.hidden = !decoding;
          if (decoding) decHint.textContent = '音訊變調準備中…';
        }
      };

      const syncPitchProgressUi = function (sec, dur) {
        const slider = root.querySelector('#pitch-seek-slider');
        const timeEl = root.querySelector('#pitch-time-label');
        const total = (typeof dur === 'number' && dur > 0) ? dur : global.SongsPlayer.getDuration();
        if (slider && !slider.dataset.dragging) {
          if (total > 0) {
            slider.max = String(Math.floor(total * 10) / 10);
            slider.value = String(Math.max(0, Math.min(total, sec || 0)));
          }
        }
        if (timeEl) {
          timeEl.textContent = formatSec(sec || 0) + ' / ' + formatSec(total || 0);
        }
      };

      const syncMiniBarUi = function (playing) {
        const statusEl = root.querySelector('#mini-player-status');
        const playBtn = root.querySelector('#btn-mini-play');
        const pitchPlayBtn = root.querySelector('#btn-pitch-play');
        const stopRepBtn = root.querySelector('#btn-mini-stop-repeat');
        const rateBtn = root.querySelector('#btn-mini-rate');
        const isPlayingNow = typeof playing === 'boolean' ? playing : global.SongsPlayer.isPlaying();
        if (playBtn) {
          playBtn.textContent = isPlayingNow ? '❚❚ 暫停' : '▶ 播放';
          playBtn.classList.toggle('is-active', isPlayingNow);
        }
        if (pitchPlayBtn) {
          pitchPlayBtn.textContent = isPlayingNow ? '❚❚' : '▶';
          pitchPlayBtn.setAttribute('aria-label', isPlayingNow ? '暫停' : '播放');
          pitchPlayBtn.classList.toggle('is-active', isPlayingNow);
        }
        if (rateBtn) rateBtn.textContent = state.rate + 'x';
        if (stopRepBtn) stopRepBtn.hidden = !state.repeatingLineId;
        if (statusEl) {
          if (state.repeatingLineId) {
            statusEl.textContent = '↻ 重複 ' + state.repeatingLineId;
          } else if (state.activeLineId) {
            statusEl.textContent = (isPlayingNow ? '播放中 ' : '暫停於 ') + state.activeLineId;
          } else {
            statusEl.textContent = isPlayingNow ? '播放中' : '準備就緒';
          }
        }
      };

      const highlightFn = function (sec, dur) {
        syncPitchProgressUi(sec, dur);
        let matchedRow = null;
        let matchedId = null;
        root.querySelectorAll('.lyric-row').forEach(function (row) {
          const lid = row.getAttribute('data-line-id');
          const s = Number(row.getAttribute('data-start'));
          const e = Number(row.getAttribute('data-end'));
          const isHit = (state.repeatingLineId && lid === state.repeatingLineId)
            ? true
            : (e > s && sec >= s && sec < e);
          row.classList.toggle('is-playing', isHit);
          if (isHit && !matchedRow) {
            matchedRow = row;
            matchedId = lid;
          }
        });

        if (matchedId && matchedId !== state.activeLineId) {
          state.activeLineId = matchedId;
          if (state.autoScroll && !state.expandedLineId && Date.now() >= state.userScrollPauseUntil && matchedRow) {
            try {
              matchedRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } catch (_) {
              matchedRow.scrollIntoView();
            }
          }
          syncMiniBarUi(true);
        }
      };

      const playerOpts = {
        songId: song.id,
        loopRange: loopObj,
        pitchSemitones: Number(prog.pitchSemitones) || 0,
        onTimeUpdate: highlightFn,
        onPlayStateChange: syncMiniBarUi,
        onPitchStateChange: syncPitchTransportUi
      };

      if (localAudio) {
        global.SongsPlayer.mountLocalAudio('local-audio-host', playerOpts);
        syncPitchTransportUi({ semitones: Number(prog.pitchSemitones) || 0, decoding: global.SongsPlayer.isPitchDecoding() });
      } else if (ytId) {
        global.SongsPlayer.mount('yt-player-host', ytId, playerOpts);
      } else {
        global.SongsPlayer.destroy();
      }

      /* 連續播放時，播完本日最後一句自動停止（未開啟 A-B 循環時生效） */
      const dayStopSec = (!state.loopEnabled && lastEnd > 0) ? (lastEnd + 0.3) : null;
      global.SongsPlayer.setDayEndStop(dayStopSec, function () {
        showToast('本日（Day ' + dayObj.day + '）歌詞已播完，已自動暫停');
      });

      /* 捲動離開主播放器時自動顯示底部懸浮迷你播放條 */
      const playerCard = root.querySelector('.player-card');
      const miniBar = root.querySelector('#mini-player-bar');
      if (playerCard && miniBar && (localAudio || ytId) && typeof global.IntersectionObserver === 'function') {
        state.playerObserver = new global.IntersectionObserver(function (entries) {
          const entry = entries[0];
          const show = Boolean(entry && !entry.isIntersecting && entry.boundingClientRect.top < 0);
          miniBar.hidden = !show;
          miniBar.classList.toggle('is-visible', show);
          if (show) syncMiniBarUi();
        }, { threshold: 0.05 });
        state.playerObserver.observe(playerCard);
      }
    } else {
      global.SongsPlayer.destroy();
    }

    bindStudyEvents(root, song, dayObj, targetLines, vocabList, grammarList);
  }

  function renderLyricsStepHtml(song, dayObj, prog, targetLines, ytId, localAudio, hasVocab, hasGrammar) {
    const searchUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(song.youtubeSearchQuery || (song.title + ' ' + song.artist));
    const offsetSec = Number(prog.timeOffsetSec) || 0;
    const lrcMeta = prog && prog.lrcMeta ? prog.lrcMeta : null;
    const lrcAcceptAttr = isMobileDevice() ? '' : ' accept=".lrc"';

    const speedButtonsHtml = [0.75, 0.85, 1.0, 1.15].map(function (r) {
      return '<button type="button" class="chip-btn' + (state.rate === r ? ' is-active' : '') + '" data-rate="' + r + '">' + r + 'x</button>';
    }).join('');

    let html = '<section class="player-card' + (localAudio ? ' is-local-compact' : '') + '">';

    if (localAudio) {
      const pitchVal = Math.round(Number(prog.pitchSemitones) || 0);
      html +=
        '<div class="player-top-bar player-compact-bar">' +
          '<div class="speed-group" role="group" aria-label="播放速度">' + speedButtonsHtml + '</div>' +
          '<div class="pitch-group" role="group" aria-label="升降 KEY 調音">' +
            '<span class="pitch-label">KEY</span>' +
            '<button type="button" class="chip-btn pitch-step-btn" data-pitch-delta="-1" title="降 1 個半音"' + (pitchVal <= -6 ? ' disabled' : '') + '>−</button>' +
            '<button type="button" id="btn-pitch-reset" class="chip-btn pitch-val-btn' + (pitchVal !== 0 ? ' is-active' : '') + '" title="點擊恢復原調">' + formatPitchLabel(pitchVal) + '</button>' +
            '<button type="button" class="chip-btn pitch-step-btn" data-pitch-delta="1" title="升 1 個半音"' + (pitchVal >= 6 ? ' disabled' : '') + '>＋</button>' +
          '</div>' +
          '<button type="button" id="btn-toggle-sync-tools" class="chip-btn' + (state.syncToolsOpen ? ' is-active' : (state.tapSyncMode ? ' is-vermilion' : '')) + '">' +
            '⚙ 音檔與對時' + (offsetSec !== 0 ? '（' + formatOffset(offsetSec) + '）' : '') +
          '</button>' +
        '</div>' +
        '<div class="local-audio-compact">' +
          '<div class="local-audio-caption" title="' + escapeHtml(localAudio.name) + '">✓ 已載入 MP3：' + escapeHtml(localAudio.name) + (lrcMeta ? '・✓ 已匯入 .lrc（' + lrcMeta.matchedCount + ' 句）' : '') + '</div>' +
          '<audio id="local-audio-host" class="local-audio-el" controls preload="metadata"' + (pitchVal !== 0 ? ' hidden' : '') + '></audio>' +
          '<div id="pitch-audio-bar" class="pitch-audio-bar"' + (pitchVal === 0 ? ' hidden' : '') + '>' +
            '<button type="button" id="btn-pitch-play" class="pitch-play-btn" aria-label="播放">▶</button>' +
            '<input type="range" id="pitch-seek-slider" class="pitch-seek-slider" min="0" max="100" step="0.1" value="0" aria-label="音檔播放進度">' +
            '<span id="pitch-time-label" class="pitch-time-label">0:00 / 0:00</span>' +
            '<span id="pitch-decoding-hint" class="pitch-decoding-hint" hidden>音訊變調準備中…</span>' +
          '</div>' +
        '</div>';
    } else {
      html +=
        '<div class="player-top-bar">' +
          '<span class="player-label">YouTube 嵌入與時間軸控制</span>' +
          '<div class="speed-group" role="group" aria-label="播放速度">' + speedButtonsHtml + '</div>' +
        '</div>';

      if (ytId) {
        html += '<div class="yt-frame-wrap"><div id="yt-player-host"></div></div>';
      } else {
        html +=
          '<div class="yt-placeholder">' +
            '<p>尚未綁定 YouTube 影片，可載入本機 MP3/M4A 音檔（0 廣告），或貼上 YouTube 網址。</p>' +
          '</div>';
      }

      html +=
        '<div class="audio-utility-row">' +
          '<label class="chip-btn file-chip-btn" title="選擇本機 MP3/M4A 音檔，自動記住、完全零廣告">' +
            '<input type="file" id="input-local-audio" accept="audio/*" hidden>' +
            '<span>載入本機音檔 (MP3/M4A)</span>' +
          '</label>' +
          '<button type="button" id="btn-toggle-sync-tools" class="chip-btn' + (state.syncToolsOpen ? ' is-active' : (lrcMeta ? ' is-matcha' : '')) + '">' +
            (lrcMeta
              ? ('✓ 已匯入 .lrc（' + lrcMeta.matchedCount + ' 句）' + (offsetSec !== 0 ? '・' + formatOffset(offsetSec) : ''))
              : ('對時與 .lrc 工具' + (offsetSec !== 0 ? '（' + formatOffset(offsetSec) + '）' : ''))) +
          '</button>' +
          '<button type="button" id="btn-toggle-tap-sync" class="chip-btn' + (state.tapSyncMode ? ' is-vermilion' : '') + '">' +
            '單句抓秒校準：' + (state.tapSyncMode ? 'ON' : 'OFF') +
          '</button>' +
        '</div>';
    }

    /* 展開式：音檔管理（本機模式）＋ 前奏對齊 ＋ LRC 匯入 */
    if (state.syncToolsOpen) {
      html += '<div class="sync-panel">';
      if (localAudio) {
        html +=
          '<div class="sync-row">' +
            '<span class="sync-label">本機音檔：</span>' +
            '<label class="chip-btn file-chip-btn is-matcha">' +
              '<input type="file" id="input-local-audio" accept="audio/*" hidden>' +
              '<span>更換 MP3/M4A</span>' +
            '</label>' +
            '<button type="button" id="btn-clear-local-audio" class="btn-ghost btn-sm">移除並切回 YouTube</button>' +
            '<button type="button" id="btn-toggle-tap-sync" class="chip-btn' + (state.tapSyncMode ? ' is-vermilion' : '') + '">' +
              '單句抓秒校準：' + (state.tapSyncMode ? 'ON' : 'OFF') +
            '</button>' +
          '</div>';
      }
      html +=
        '<div class="sync-row">' +
          '<span class="sync-label">前奏對齊（目前偏移 <strong>' + formatOffset(offsetSec) + '</strong>）：</span>' +
          '<button type="button" id="btn-align-intro" class="btn-primary btn-sm">現在唱到第 1 句！</button>' +
          '<button type="button" class="chip-btn" data-offset-delta="-1">-1s</button>' +
          '<button type="button" class="chip-btn" data-offset-delta="-0.5">-0.5s</button>' +
          '<button type="button" class="chip-btn" data-offset-delta="0.5">+0.5s</button>' +
          '<button type="button" class="chip-btn" data-offset-delta="1">+1s</button>' +
          '<button type="button" id="btn-reset-timings" class="btn-ghost btn-sm">重設時間軸</button>' +
        '</div>' +
        '<div class="sync-row">' +
          '<span class="sync-label">動態歌詞對時：</span>' +
          (lrcMeta
            ? '<span class="status-loaded-pill">✓ 已匯入：' + escapeHtml(lrcMeta.fileName || '.lrc') + '（' + lrcMeta.matchedCount + ' 句）</span>'
            : '') +
          '<label class="btn-secondary btn-sm file-import-btn">' +
            '<input type="file" id="input-lrc-file"' + lrcAcceptAttr + ' hidden>' +
            '<span>' + (lrcMeta ? '重新匯入 .lrc 檔案' : '匯入 .lrc 檔案') + '</span>' +
          '</label>' +
          '<button type="button" id="btn-toggle-lrc-paste" class="btn-ghost btn-sm">' + (state.lrcPasteOpen ? '收合貼上區' : '直接貼上 LRC 文字') + '</button>' +
        '</div>' +
        (state.lrcPasteOpen
          ? '<div class="lrc-paste-box">' +
              '<textarea id="lrc-paste-textarea" class="lrc-textarea" rows="5" placeholder="貼上標準 LRC 內容，例如：\n[00:14.20]夕焼け小焼けの赤とんぼ\n[00:22.80]負われて見たのはいつの日か"></textarea>' +
              '<button type="button" id="btn-apply-lrc-paste" class="btn-primary btn-sm">套用 LRC 時間軸</button>' +
            '</div>'
          : '') +
      '</div>';
    }

    if (!localAudio) {
      if (Array.isArray(song.recommendedVideos) && song.recommendedVideos.length > 0) {
        html +=
          '<div class="yt-rec-row">' +
            '<span class="yt-rec-label">推薦版本：</span>' +
            song.recommendedVideos.map(function (rv) {
              return '<button type="button" class="chip-btn' + (ytId === rv.id ? ' is-active' : '') + '" data-pick-yt="' + escapeHtml(rv.id) + '">' + escapeHtml(rv.label) + '</button>';
            }).join('') +
          '</div>';
      }
      html +=
        '<div class="yt-bind-row">' +
          '<input type="text" id="yt-url-input" class="text-input" placeholder="貼上 YouTube 網址或 11 碼影片 ID" value="' + escapeHtml(ytId) + '">' +
          '<button type="button" id="btn-bind-yt" class="btn-secondary">綁定影片</button>' +
          '<a href="' + searchUrl + '" target="_blank" rel="noopener noreferrer" class="btn-ghost">YouTube 搜尋 ↗</a>' +
        '</div>';
    }
    html += '</section>';

    /* 本日標題與任務清單 */
    html +=
      '<section class="study-day-banner">' +
        '<h2>' + escapeHtml(dayObj.title) + '</h2>' +
        (dayObj.tasks && dayObj.tasks.length > 0
          ? '<ul class="task-list">' + dayObj.tasks.map(function (t, i) {
              const key = 'd' + dayObj.day + '-' + i;
              const checked = Boolean(prog.checkedTasks && prog.checkedTasks[key]);
              return '<li><label class="task-item"><input type="checkbox" data-task-key="' + key + '"' + (checked ? ' checked' : '') + '><span>' + escapeHtml(t) + '</span></label></li>';
            }).join('') + '</ul>'
          : '') +
      '</section>';

    /* 歌詞對照區 */
    html +=
      '<section class="section-block">' +
        '<div class="section-head-row">' +
          '<h3 class="section-title">' + (dayObj.type === 'practice' ? '全曲歌詞對照' : '本日歌詞對照') + '</h3>' +
          '<div class="inline-toggles">' +
            '<button type="button" id="btn-toggle-loop" class="chip-btn' + (state.loopEnabled ? ' is-active' : '') + '">循環本日段落：' + (state.loopEnabled ? 'ON' : 'OFF') + '</button>' +
            '<button type="button" id="btn-toggle-autoscroll" class="chip-btn' + (state.autoScroll ? ' is-active' : '') + '">自動捲動：' + (state.autoScroll ? 'ON' : 'OFF') + '</button>' +
            '<button type="button" id="btn-toggle-zh" class="chip-btn' + (state.showZh ? ' is-active' : '') + '">中文翻譯</button>' +
            '<button type="button" id="btn-toggle-std" class="chip-btn' + (state.showStandardJp ? ' is-active' : '') + '">標準日文對照</button>' +
          '</div>' +
        '</div>' +
        '<div class="lyrics-list">';

    targetLines.forEach(function (line, idx) {
      const timing = getEffectiveLineTiming(line, prog);
      const spokenKey = line.ttsText || (Array.isArray(line.ruby) ? line.ruby.map(function (s) { return s.r || s.t; }).join('') : line.text);
      const isRep = state.repeatingLineId === line.id;
      const bd = getLineBreakdown(song, line);
      const hasBd = bd.vocab.length > 0 || bd.grammar.length > 0;
      const isExpanded = hasBd && state.expandedLineId === line.id;
      const bdLabelParts = [];
      if (bd.vocab.length > 0) bdLabelParts.push(bd.vocab.length + ' 字');
      if (bd.grammar.length > 0) bdLabelParts.push(bd.grammar.length + ' 文法');
      const bdSummary = bdLabelParts.join('・');

      html +=
        '<div class="lyric-row' + (isRep ? ' is-repeating' : '') + (isExpanded ? ' is-expanded' : '') + '" data-line-id="' + escapeHtml(line.id) + '" data-start="' + timing.startSec + '" data-end="' + timing.endSec + '">' +
          '<div class="lyric-row-main">' +
            '<div class="lyric-time-col">' +
              '<button type="button" class="time-jump-btn" data-seek="' + timing.startSec + '" data-end="' + timing.endSec + '" data-speak="' + escapeHtml(spokenKey) + '" title="播這一句（' + formatSec(timing.startSec) + '–' + formatSec(timing.endSec) + '）">' +
                '▶ ' + formatSec(timing.startSec) +
              '</button>' +
              (line.section ? '<span class="lyric-sec-tag">' + escapeHtml(line.section) + '</span>' : '') +
            '</div>' +
            '<div class="lyric-body">' +
              '<p class="lyric-jp">' + renderRubyHtml(line.ruby, line.text) + '</p>' +
              (state.showZh && line.zh ? '<p class="lyric-zh">' + escapeHtml(line.zh) + '</p>' : '') +
              (state.showStandardJp && line.standardJp ? '<p class="lyric-std">日常說法：' + escapeHtml(line.standardJp) + '</p>' : '') +
              (line.note ? '<p class="lyric-note">' + escapeHtml(line.note) + '</p>' : '') +
              (hasBd
                ? '<div class="lyric-bd-trigger-row">' +
                    '<button type="button" class="breakdown-toggle-btn' + (isExpanded ? ' is-open' : '') + '" data-toggle-bd="' + escapeHtml(line.id) + '" data-bd-summary="' + escapeHtml(bdSummary) + '" aria-expanded="' + (isExpanded ? 'true' : 'false') + '">' +
                      (isExpanded ? '▴ 收合解析' : ('▾ 單字與文法解析（' + escapeHtml(bdSummary) + '）')) +
                    '</button>' +
                  '</div>'
                : '') +
              (state.tapSyncMode
                ? '<div class="tap-sync-row">' +
                    '<button type="button" class="chip-btn is-vermilion" data-mark-start="' + escapeHtml(line.id) + '" data-prev-id="' + (idx > 0 ? escapeHtml(targetLines[idx - 1].id) : '') + '">設為起點 (' + formatSec(timing.startSec) + ')</button>' +
                    '<button type="button" class="chip-btn" data-mark-end="' + escapeHtml(line.id) + '">設為終點 (' + formatSec(timing.endSec) + ')</button>' +
                  '</div>'
                : '') +
            '</div>' +
            '<div class="lyric-action-col">' +
              '<button type="button" class="speak-mini-btn" data-tts="' + escapeHtml(spokenKey) + '" title="朗讀此句">朗讀</button>' +
              '<button type="button" class="repeat-mini-btn' + (isRep ? ' is-active' : '') + '" data-repeat-id="' + escapeHtml(line.id) + '" data-start="' + timing.startSec + '" data-end="' + timing.endSec + '" title="單句重複播放（每次間隔 0.6 秒換氣）">' +
                (isRep ? '↻ 重複中' : '↻ 重複') +
              '</button>' +
            '</div>' +
          '</div>' +
          (hasBd ? renderBreakdownDrawerHtml(bd, prog, isExpanded) : '') +
        '</div>';
    });
    html += '</div></section>';

    if (localAudio || ytId) {
      html +=
        '<div id="mini-player-bar" class="mini-player-bar" hidden>' +
          '<span id="mini-player-status" class="mini-player-status">準備就緒</span>' +
          '<div class="mini-player-controls">' +
            '<button type="button" id="btn-mini-play" class="mini-ctrl-btn">▶ 播放</button>' +
            '<button type="button" id="btn-mini-back5" class="mini-ctrl-btn" title="倒退 5 秒">-5s</button>' +
            '<button type="button" id="btn-mini-rate" class="mini-ctrl-btn" title="切換播放速度">' + state.rate + 'x</button>' +
            '<button type="button" id="btn-mini-stop-repeat" class="mini-ctrl-btn is-vermilion" hidden>取消重複</button>' +
          '</div>' +
        '</div>';
    }

    if (hasVocab) {
      html +=
        '<div class="step-next-cta">' +
          '<button type="button" class="btn-primary" data-step="vocab">下一步：進入本日單字翻頁卡 →</button>' +
        '</div>';
    } else if (hasGrammar) {
      html +=
        '<div class="step-next-cta">' +
          '<button type="button" class="btn-primary" data-step="grammar">下一步：進入本日文法翻頁卡 →</button>' +
        '</div>';
    }

    if (dayObj.type === 'weekly_challenge') {
      html +=
        '<section class="cta-banner">' +
          '<div><h3>進入本週單字配對與例句挑戰</h3><p class="muted">檢驗這幾天學完的所有單字與例句，答錯的單字會自動加入複習清單。</p></div>' +
          '<button type="button" id="btn-goto-song-challenge" class="btn-primary">開始本曲挑戰 →</button>' +
        '</section>';
    }

    return html;
  }

  /* ------------------------------------------------------------------------
     每日分級精選（方案 B：三級獨立精選＋日常例句，不從 breakdown 湊無例句卡片）
     ------------------------------------------------------------------------ */
  function getDayFilteredVocab(song, dayObj, targetLines, levelFilter) {
    const baseList = Array.isArray(dayObj.vocab) ? dayObj.vocab : [];
    if (!levelFilter || levelFilter === 'all') {
      return baseList.slice();
    }
    if (dayObj.vocabByLevel && Array.isArray(dayObj.vocabByLevel[levelFilter])) {
      return dayObj.vocabByLevel[levelFilter].slice();
    }
    return baseList.filter(function (v) {
      return matchesLevelFilter(v.jlpt, levelFilter);
    });
  }

  function getDayFilteredGrammar(song, dayObj, targetLines, levelFilter) {
    const baseList = Array.isArray(dayObj.grammar) ? dayObj.grammar : [];
    if (!levelFilter || levelFilter === 'all') {
      return baseList.slice();
    }
    if (dayObj.grammarByLevel && Array.isArray(dayObj.grammarByLevel[levelFilter])) {
      return dayObj.grammarByLevel[levelFilter].slice();
    }
    return baseList.filter(function (g) {
      return matchesLevelFilter(g.jlpt, levelFilter);
    });
  }

  function renderLevelFilterBarHtml(activeLevel) {
    return (
      '<div class="level-filter-bar" role="group" aria-label="學習程度分級">' +
        '<span class="level-filter-label">分級程度：</span>' +
        LEVEL_OPTIONS.map(function (opt) {
          return '<button type="button" class="chip-btn' + (activeLevel === opt.key ? ' is-active' : '') + '" data-level-filter="' + opt.key + '">' + opt.label + '</button>';
        }).join('') +
      '</div>'
    );
  }

  function renderSourceLyricQuoteHtml(sourceLyric) {
    if (!sourceLyric || !sourceLyric.text) return '';
    return (
      '<div class="source-lyric-quote">' +
        '<div class="source-lyric-label">出自本日歌詞</div>' +
        '<div class="example-row">' +
          '<div class="example-text">' +
            '<p class="example-jp">' + renderRubyHtml(sourceLyric.ruby, sourceLyric.text) + '</p>' +
            (sourceLyric.zh ? '<p class="example-zh">' + escapeHtml(sourceLyric.zh) + '</p>' : '') +
          '</div>' +
          '<button type="button" class="speak-mini-btn" data-tts="' + escapeHtml(sourceLyric.ttsText || sourceLyric.text) + '">朗讀</button>' +
        '</div>' +
      '</div>'
    );
  }

  /* ------------------------------------------------------------------------
     單字單卡翻頁視圖（免長捲幕＋左右滑動＋閃卡遮罩）
     ------------------------------------------------------------------------ */
  function renderVocabPagerHtml(vocabList, prog, hasGrammar) {
    const total = vocabList.length;
    if (total === 0) {
      return (
        '<section class="pager-section">' +
          renderLevelFilterBarHtml(state.levelFilter) +
          '<div class="empty-card">' +
            '<p>本日歌詞在「<strong>' + escapeHtml(getLevelLabel(state.levelFilter)) + '</strong>」程度下沒有符合的單字卡。</p>' +
            '<button type="button" class="btn-secondary" data-level-filter="all">切換為「全部」顯示本日單字</button>' +
          '</div>' +
        '</section>'
      );
    }
    const idx = Math.min(Math.max(0, state.vocabIndex), total - 1);
    state.vocabIndex = idx;
    const v = vocabList[idx];
    const isKnown = prog.knownVocabIds.indexOf(v.id) >= 0;
    const isReview = prog.reviewVocabIds.indexOf(v.id) >= 0;
    const pct = Math.round(((idx + 1) / total) * 100);
    const hideAnswer = state.vocabFlashcardMode && !state.vocabRevealed;

    return (
      '<section class="pager-section">' +
        renderLevelFilterBarHtml(state.levelFilter) +
        '<div class="pager-topbar">' +
          '<span class="pager-counter">本日單字卡：<strong>' + (idx + 1) + ' / ' + total + '</strong></span>' +
          '<button type="button" id="btn-toggle-flashcard" class="chip-btn' + (state.vocabFlashcardMode ? ' is-active' : '') + '">' +
            '閃卡遮罩：' + (state.vocabFlashcardMode ? 'ON' : 'OFF') +
          '</button>' +
        '</div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="pager-dots">' +
          vocabList.map(function (item, i) {
            const done = prog.knownVocabIds.indexOf(item.id) >= 0;
            return '<button type="button" class="pager-dot' + (i === idx ? ' is-active' : '') + (done ? ' is-done' : '') + '" data-vdot="' + i + '" aria-label="第 ' + (i + 1) + ' 張"></button>';
          }).join('') +
        '</div>' +
        '<article id="swipe-vocab-card" class="study-card pager-card">' +
          '<div class="card-head">' +
            '<div>' +
              '<span class="vocab-word">' + escapeHtml(v.word) + '</span>' +
              (v.reading && v.reading !== v.word ? '<span class="vocab-reading">（' + escapeHtml(v.reading) + '）</span>' : '') +
            '</div>' +
            '<div class="card-badges">' +
              (v.pos ? '<span class="badge">' + escapeHtml(v.pos) + '</span>' : '') +
              (v.jlpt ? '<span class="badge badge-level">' + escapeHtml(v.jlpt) + '</span>' : '') +
              '<button type="button" class="speak-mini-btn" data-tts="' + escapeHtml(v.reading || v.word) + '">發音</button>' +
            '</div>' +
          '</div>' +
          (hideAnswer
            ? '<div class="flashcard-mask">' +
                '<p class="muted">先試著回想中文意思與用法，再點擊翻面查看答案</p>' +
                '<button type="button" id="btn-reveal-vocab" class="btn-secondary">顯示中文意思與例句</button>' +
              '</div>'
            : '<p class="vocab-meaning">' + escapeHtml(v.meaning) + '</p>' +
              (v.lyricNote ? '<p class="lyric-note">' + escapeHtml(v.lyricNote) + '</p>' : '') +
              renderExamplesBlock(v.examples)) +
          '<div class="card-footer-actions">' +
            '<button type="button" class="chip-btn' + (isKnown ? ' is-matcha' : '') + '" data-vocab-known="' + escapeHtml(v.id) + '">' + (isKnown ? '✓ 已熟記' : '標記已熟記') + '</button>' +
            '<button type="button" class="chip-btn' + (isReview ? ' is-vermilion' : '') + '" data-vocab-review="' + escapeHtml(v.id) + '">' + (isReview ? '★ 待複習' : '加入待複習') + '</button>' +
          '</div>' +
        '</article>' +
        '<div class="pager-nav-bar">' +
          '<button type="button" id="btn-vocab-prev" class="btn-secondary"' + (idx === 0 ? ' disabled' : '') + '>← 上一張</button>' +
          (idx < total - 1
            ? '<button type="button" id="btn-vocab-next" class="btn-primary">下一張 →</button>'
            : (hasGrammar
                ? '<button type="button" class="btn-primary" data-step="grammar">完成單字・前往文法卡 →</button>'
                : '<button type="button" class="btn-secondary" data-step="lyrics">回到歌詞</button>')) +
        '</div>' +
        '<p class="swipe-hint">提示：手機可直接在卡片上左右滑動翻頁</p>' +
      '</section>'
    );
  }

  /* ------------------------------------------------------------------------
     文法單卡翻頁視圖（免長捲幕＋左右滑動）
     ------------------------------------------------------------------------ */
  function renderGrammarPagerHtml(grammarList, prog, dayObj, isDayDone) {
    const total = grammarList.length;
    if (total === 0) {
      return (
        '<section class="pager-section">' +
          renderLevelFilterBarHtml(state.levelFilter) +
          '<div class="empty-card">' +
            '<p>本日歌詞在「<strong>' + escapeHtml(getLevelLabel(state.levelFilter)) + '</strong>」程度下沒有符合的文法卡。</p>' +
            '<button type="button" class="btn-secondary" data-level-filter="all">切換為「全部」顯示本日文法</button>' +
          '</div>' +
        '</section>'
      );
    }
    const idx = Math.min(Math.max(0, state.grammarIndex), total - 1);
    state.grammarIndex = idx;
    const g = grammarList[idx];
    const isDone = prog.completedGrammarIds.indexOf(g.id) >= 0;
    const pct = Math.round(((idx + 1) / total) * 100);

    return (
      '<section class="pager-section">' +
        renderLevelFilterBarHtml(state.levelFilter) +
        '<div class="pager-topbar">' +
          '<span class="pager-counter">本日文法卡：<strong>' + (idx + 1) + ' / ' + total + '</strong></span>' +
          (g.jlpt ? '<span class="badge badge-level">' + escapeHtml(g.jlpt) + '</span>' : '') +
        '</div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="pager-dots">' +
          grammarList.map(function (item, i) {
            const done = prog.completedGrammarIds.indexOf(item.id) >= 0;
            return '<button type="button" class="pager-dot' + (i === idx ? ' is-active' : '') + (done ? ' is-done' : '') + '" data-gdot="' + i + '" aria-label="第 ' + (i + 1) + ' 條"></button>';
          }).join('') +
        '</div>' +
        '<article id="swipe-grammar-card" class="study-card grammar-card pager-card">' +
          '<div class="card-head">' +
            '<span class="grammar-pattern">' + escapeHtml(g.pattern) + '</span>' +
          '</div>' +
          '<p class="vocab-meaning">' + escapeHtml(g.meaning) + '</p>' +
          (g.connection ? '<p class="bd-grammar-conn grammar-conn-box"><span class="bd-conn-label">接續</span>' + escapeHtml(g.connection) + '</p>' : '') +
          (g.explanation ? '<p class="grammar-exp">' + escapeHtml(g.explanation) + '</p>' : '') +
          renderExamplesBlock(g.examples) +
          '<div class="card-footer-actions">' +
            '<button type="button" class="chip-btn' + (isDone ? ' is-matcha' : '') + '" data-grammar-done="' + escapeHtml(g.id) + '">' + (isDone ? '✓ 我理解了' : '標記已理解') + '</button>' +
          '</div>' +
        '</article>' +
        '<div class="pager-nav-bar">' +
          '<button type="button" id="btn-grammar-prev" class="btn-secondary"' + (idx === 0 ? ' disabled' : '') + '>← 上一條</button>' +
          (idx < total - 1
            ? '<button type="button" id="btn-grammar-next" class="btn-primary">下一條 →</button>'
            : '<button type="button" class="btn-secondary" data-step="lyrics">回到歌詞複習</button>') +
        '</div>' +
        '<p class="swipe-hint">提示：手機可直接在卡片上左右滑動翻頁</p>' +
      '</section>'
    );
  }

  function renderExamplesBlock(examples) {
    if (!Array.isArray(examples) || examples.length === 0) return '';
    return (
      '<div class="examples-box">' +
        '<div class="examples-label">學習例句</div>' +
        examples.map(function (ex) {
          return (
            '<div class="example-row">' +
              '<div class="example-text">' +
                '<p class="example-jp">' + renderRubyHtml(ex.ruby, ex.jp) + '</p>' +
                '<p class="example-zh">' + escapeHtml(ex.zh || '') + '</p>' +
              '</div>' +
              '<button type="button" class="speak-mini-btn" data-tts="' + escapeHtml(ex.jp) + '">朗讀</button>' +
            '</div>'
          );
        }).join('') +
      '</div>'
    );
  }

  function getLineBreakdown(song, line) {
    const featuredById = {};
    const featuredByWord = {};
    (song.days || []).forEach(function (d) {
      (d.vocab || []).forEach(function (v) {
        featuredById[v.id] = v;
        if (v.word && !featuredByWord[v.word]) featuredByWord[v.word] = v;
      });
    });

    if (line.breakdown && typeof line.breakdown === 'object') {
      const rawV = Array.isArray(line.breakdown.vocab) ? line.breakdown.vocab : [];
      const rawG = Array.isArray(line.breakdown.grammar) ? line.breakdown.grammar : [];
      if (rawV.length > 0 || rawG.length > 0) {
        const vocab = rawV.map(function (v, vi) {
          const matched = (v.vocabId && featuredById[v.vocabId]) || featuredByWord[v.word] || null;
          return {
            id: matched ? matched.id : (v.id || (song.id + '-bd-' + line.id + '-' + (vi + 1))),
            word: v.word,
            reading: v.reading || (matched ? matched.reading : ''),
            ruby: Array.isArray(v.ruby) ? v.ruby : null,
            pos: v.pos || (matched ? matched.pos : ''),
            jlpt: v.jlpt || (matched ? matched.jlpt : ''),
            meaning: v.meaning || (matched ? matched.meaning : ''),
            note: v.note || v.lyricNote || '',
            isFeatured: Boolean(matched)
          };
        });
        const grammar = rawG.map(function (g) {
          return {
            pattern: g.pattern || g.title || '',
            jlpt: g.jlpt || '',
            meaning: g.meaning || '',
            connection: g.connection || '',
            explanation: g.explanation || g.note || ''
          };
        });
        return { vocab: vocab, grammar: grammar };
      }
    }

    const fallbackVocab = [];
    const fallbackGrammar = [];
    (song.days || []).forEach(function (d) {
      (d.vocab || []).forEach(function (v) {
        if (v.lineId === line.id) {
          fallbackVocab.push({
            id: v.id,
            word: v.word,
            reading: v.reading || '',
            ruby: null,
            pos: v.pos || '',
            jlpt: v.jlpt || '',
            meaning: v.meaning || '',
            note: v.lyricNote || '',
            isFeatured: true
          });
        }
      });
      (d.grammar || []).forEach(function (g) {
        if (g.lineId === line.id) {
          fallbackGrammar.push({
            pattern: g.pattern || '',
            jlpt: g.jlpt || '',
            meaning: g.meaning || '',
            connection: g.connection || '',
            explanation: g.explanation || ''
          });
        }
      });
    });
    return { vocab: fallbackVocab, grammar: fallbackGrammar };
  }

  function renderBreakdownWordHtml(v) {
    if (Array.isArray(v.ruby) && v.ruby.length > 0) {
      return renderRubyHtml(v.ruby, v.word);
    }
    if (v.reading && v.reading !== v.word) {
      return '<ruby>' + escapeHtml(v.word) + '<rt>' + escapeHtml(v.reading) + '</rt></ruby>';
    }
    return escapeHtml(v.word);
  }

  function renderBreakdownDrawerHtml(bd, prog, isExpanded) {
    const reviewIds = Array.isArray(prog.reviewVocabIds) ? prog.reviewVocabIds : [];
    let html = '<div class="lyric-breakdown-drawer"' + (isExpanded ? '' : ' hidden') + '>';

    if (bd.vocab.length > 0) {
      html += '<div class="bd-section"><div class="bd-section-label">單字</div><div class="bd-vocab-list">';
      bd.vocab.forEach(function (v) {
        const isReview = reviewIds.indexOf(v.id) >= 0;
        const ttsTarget = v.reading || v.word;
        html +=
          '<div class="bd-vocab-item">' +
            '<div class="bd-vocab-main">' +
              '<div class="bd-vocab-head">' +
                '<span class="bd-vocab-word">' + renderBreakdownWordHtml(v) + '</span>' +
                (v.jlpt ? '<span class="badge badge-level bd-jlpt-badge">' + escapeHtml(v.jlpt) + '</span>' : '') +
                (v.pos ? '<span class="badge bd-pos-badge">' + escapeHtml(v.pos) + '</span>' : '') +
                (v.isFeatured ? '<span class="badge badge-level bd-featured-badge">精選</span>' : '') +
              '</div>' +
              '<p class="bd-vocab-meaning">' + escapeHtml(v.meaning) + '</p>' +
              (v.note ? '<p class="bd-vocab-note">' + escapeHtml(v.note) + '</p>' : '') +
            '</div>' +
            '<div class="bd-vocab-actions">' +
              '<button type="button" class="speak-mini-btn" data-tts="' + escapeHtml(ttsTarget) + '" title="朗讀此單字">唸</button>' +
              '<button type="button" class="chip-btn bd-review-btn' + (isReview ? ' is-vermilion' : '') + '" data-bd-review="' + escapeHtml(v.id) + '">' +
                (isReview ? '★ 待複習' : '＋待複習') +
              '</button>' +
            '</div>' +
          '</div>';
      });
      html += '</div></div>';
    }

    if (bd.grammar.length > 0) {
      html += '<div class="bd-section"><div class="bd-section-label">文法</div><div class="bd-grammar-list">';
      bd.grammar.forEach(function (g) {
        html +=
          '<div class="bd-grammar-item">' +
            '<div class="bd-grammar-title">' +
              (g.jlpt ? '<span class="badge badge-level bd-jlpt-badge">' + escapeHtml(g.jlpt) + '</span> ' : '') +
              escapeHtml(g.pattern) +
              (g.meaning ? '<span class="bd-grammar-meaning">（' + escapeHtml(g.meaning) + '）</span>' : '') +
            '</div>' +
            (g.connection ? '<p class="bd-grammar-conn"><span class="bd-conn-label">接續</span>' + escapeHtml(g.connection) + '</p>' : '') +
            (g.explanation ? '<p class="bd-grammar-exp">' + escapeHtml(g.explanation) + '</p>' : '') +
          '</div>';
      });
      html += '</div></div>';
    }

    html += '</div>';
    return html;
  }

  function dayTypeLabel(type) {
    if (type === 'practice') return '跟讀';
    if (type === 'review') return '複習';
    if (type === 'weekly_challenge') return '挑戰';
    return '精學';
  }

  function bindStudyEvents(root, song, dayObj, targetLines, vocabList, grammarList) {
    const backBtn = root.querySelector('#btn-back-library');
    if (backBtn) backBtn.addEventListener('click', function () { setTab('library'); });

    const songSel = root.querySelector('#study-song-select');
    if (songSel) {
      songSel.addEventListener('change', function () { openSongStudy(songSel.value, 1); });
    }

    root.querySelectorAll('.day-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextDay = Number(btn.getAttribute('data-day'));
        if (isChallengeDay(song, nextDay)) {
          openSongChallenge(song.id);
          return;
        }
        state.currentDay = nextDay;
        state.studyStep = 'lyrics';
        state.vocabIndex = 0;
        state.grammarIndex = 0;
        state.vocabRevealed = false;
        state.repeatingLineId = null;
        state.activeLineId = null;
        state.expandedLineId = null;
        global.SongsPlayer.stopLineRepeat();
        render();
      });
    });

    root.querySelectorAll('[data-step]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.studyStep = btn.getAttribute('data-step');
        state.vocabRevealed = false;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    root.querySelectorAll('[data-level-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextLevel = btn.getAttribute('data-level-filter') || 'all';
        if (state.levelFilter === nextLevel) return;
        state.levelFilter = nextLevel;
        saveLevel(nextLevel);
        state.vocabIndex = 0;
        state.grammarIndex = 0;
        state.vocabRevealed = false;
        showToast('分級程度：' + getLevelLabel(nextLevel));
        render();
      });
    });

    /* 播放速度、本機 MP3 升降 KEY 與循環本日段落開關 */
    root.querySelectorAll('[data-rate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.rate = Number(btn.getAttribute('data-rate'));
        global.SongsPlayer.setRate(state.rate);
        root.querySelectorAll('[data-rate]').forEach(function (b) {
          b.classList.toggle('is-active', Number(b.getAttribute('data-rate')) === state.rate);
        });
        const miniRateBtn = root.querySelector('#btn-mini-rate');
        if (miniRateBtn) miniRateBtn.textContent = state.rate + 'x';
      });
    });

    const applyPitchChange = function (nextPitch) {
      const clamped = global.SongsPitchEngine
        ? global.SongsPitchEngine.clampSemitones(nextPitch)
        : Math.max(-6, Math.min(6, Math.round(Number(nextPitch) || 0)));
      const prog = getProgress(song.id);
      if (prog.pitchSemitones === clamped && global.SongsPlayer.getPitchSemitones() === clamped) return;
      prog.pitchSemitones = clamped;
      persistProgress(song.id);
      global.SongsPlayer.setPitchSemitones(clamped).then(function (actual) {
        if (actual !== clamped) {
          prog.pitchSemitones = actual;
          persistProgress(song.id);
          showToast('音訊變調初始化失敗，已切回原調');
        }
      });
    };

    root.querySelectorAll('[data-pitch-delta]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const delta = Number(btn.getAttribute('data-pitch-delta')) || 0;
        const cur = Number(getProgress(song.id).pitchSemitones) || 0;
        applyPitchChange(cur + delta);
      });
    });

    const pitchResetBtn = root.querySelector('#btn-pitch-reset');
    if (pitchResetBtn) {
      pitchResetBtn.addEventListener('click', function () {
        applyPitchChange(0);
      });
    }

    const pitchPlayBtn = root.querySelector('#btn-pitch-play');
    if (pitchPlayBtn) {
      pitchPlayBtn.addEventListener('click', function () {
        global.SongsPlayer.togglePlayPause();
      });
    }

    const pitchSlider = root.querySelector('#pitch-seek-slider');
    if (pitchSlider) {
      pitchSlider.addEventListener('pointerdown', function () { pitchSlider.dataset.dragging = '1'; });
      pitchSlider.addEventListener('pointerup', function () { delete pitchSlider.dataset.dragging; });
      pitchSlider.addEventListener('input', function () {
        const sec = Number(pitchSlider.value) || 0;
        const timeEl = root.querySelector('#pitch-time-label');
        if (timeEl) timeEl.textContent = formatSec(sec) + ' / ' + formatSec(global.SongsPlayer.getDuration());
      });
      pitchSlider.addEventListener('change', function () {
        delete pitchSlider.dataset.dragging;
        const sec = Number(pitchSlider.value) || 0;
        const wasPlaying = global.SongsPlayer.isPlaying();
        global.SongsPlayer.seekTo(sec, wasPlaying);
      });
    }

    const loopBtn = root.querySelector('#btn-toggle-loop');
    if (loopBtn) {
      loopBtn.addEventListener('click', function () {
        state.loopEnabled = !state.loopEnabled;
        const prog = getProgress(song.id);
        const timings = targetLines.map(function (l) { return getEffectiveLineTiming(l, prog); });
        const firstStart = timings.length > 0 ? timings[0].startSec : 0;
        const lastEnd = timings.length > 0 ? timings[timings.length - 1].endSec : 0;
        global.SongsPlayer.setLoopRange(state.loopEnabled && lastEnd > firstStart ? { start: firstStart, end: lastEnd } : null);
        global.SongsPlayer.setDayEndStop(!state.loopEnabled && lastEnd > 0 ? (lastEnd + 0.3) : null, function () {
          showToast('本日（Day ' + dayObj.day + '）歌詞已播完，已自動暫停');
        });
        render();
      });
    }

    /* 本機音檔載入／清除（同步存進 IndexedDB，換歌與重開不遺失） */
    const localAudioInput = root.querySelector('#input-local-audio');
    if (localAudioInput) {
      localAudioInput.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        global.SongsPlayer.setLocalAudioFile(file, song.id);
        audioRestoreChecked[song.id] = true;
        global.SongsStore.saveLocalAudio(song.id, file).then(function () {
          showToast('已載入並記住本機音檔「' + file.name + '」（零廣告模式）');
        }).catch(function () {
          showToast('已載入本機音檔「' + file.name + '」（本機暫存失敗，僅本次有效）');
        });
        render();
      });
    }

    const clearLocalBtn = root.querySelector('#btn-clear-local-audio');
    if (clearLocalBtn) {
      clearLocalBtn.addEventListener('click', function () {
        global.SongsPlayer.clearLocalAudio(song.id);
        global.SongsStore.deleteLocalAudio(song.id).then(function () {
          showToast('已移除此曲本機音檔並切回 YouTube 嵌入播放器');
          render();
        });
      });
    }

    /* 對時工具列與單句抓秒 */
    const syncToolsBtn = root.querySelector('#btn-toggle-sync-tools');
    if (syncToolsBtn) syncToolsBtn.addEventListener('click', function () { state.syncToolsOpen = !state.syncToolsOpen; render(); });

    const tapSyncBtn = root.querySelector('#btn-toggle-tap-sync');
    if (tapSyncBtn) {
      tapSyncBtn.addEventListener('click', function () {
        state.tapSyncMode = !state.tapSyncMode;
        if (state.tapSyncMode) showToast('已開啟單句抓秒模式：邊播歌邊點「設為起點／終點」即可校準');
        render();
      });
    }

    const alignIntroBtn = root.querySelector('#btn-align-intro');
    if (alignIntroBtn) {
      alignIntroBtn.addEventListener('click', function () {
        const now = global.SongsPlayer.getCurrentTime();
        if (now === null) {
          showToast('請先播放影片或本機音檔，聽到第 1 句開唱時再點擊！');
          return;
        }
        const firstLine = song.lyrics && song.lyrics[0];
        if (!firstLine) return;
        const prog = getProgress(song.id);
        const ov = prog.customTimings && prog.customTimings[firstLine.id];
        const baseStart = ov ? Number(ov.startSec) : Number(firstLine.startSec || 0);
        prog.timeOffsetSec = Math.round((now - baseStart) * 2) / 2;
        persistProgress(song.id).then(function () {
          showToast('已對齊前奏！整體時間偏移：' + formatOffset(prog.timeOffsetSec));
          render();
        });
      });
    }

    root.querySelectorAll('[data-offset-delta]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const delta = Number(btn.getAttribute('data-offset-delta'));
        const prog = getProgress(song.id);
        prog.timeOffsetSec = Math.round(((Number(prog.timeOffsetSec) || 0) + delta) * 10) / 10;
        persistProgress(song.id).then(render);
      });
    });

    const resetTimingsBtn = root.querySelector('#btn-reset-timings');
    if (resetTimingsBtn) {
      resetTimingsBtn.addEventListener('click', function () {
        const prog = getProgress(song.id);
        prog.timeOffsetSec = 0;
        prog.customTimings = {};
        prog.lrcMeta = null;
        persistProgress(song.id).then(function () {
          showToast('已重設為預設時間軸');
          render();
        });
      });
    }

    /* 匯入 .lrc 檔案或貼上文字 */
    const applyLrcText = function (rawText, fileName, source) {
      try {
        const res = global.SongsStore.applyLrcToLyrics(rawText, song.lyrics || []);
        const prog = getProgress(song.id);
        prog.customTimings = Object.assign({}, prog.customTimings || {}, res.timings);
        prog.timeOffsetSec = 0;
        prog.lrcMeta = {
          fileName: fileName || '貼上 LRC 文字',
          matchedCount: res.matchedCount,
          source: source || 'paste',
          importedAt: new Date().toISOString()
        };
        persistProgress(song.id).then(function () {
          state.lrcPasteOpen = false;
          showToast('✓ 已匯入 LRC：' + (fileName || '貼上文字') + '（更新 ' + res.matchedCount + ' 句）');
          render();
        });
      } catch (err) {
        showToast('LRC 套用失敗：' + (err && err.message ? err.message : '格式錯誤'));
      }
    };

    const lrcFileInput = root.querySelector('#input-lrc-file');
    if (lrcFileInput) {
      lrcFileInput.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () { applyLrcText(String(reader.result || ''), file.name, 'file'); };
        reader.readAsText(file, 'utf-8');
        lrcFileInput.value = '';
      });
    }

    const toggleLrcPaste = root.querySelector('#btn-toggle-lrc-paste');
    if (toggleLrcPaste) toggleLrcPaste.addEventListener('click', function () { state.lrcPasteOpen = !state.lrcPasteOpen; render(); });

    const applyLrcPasteBtn = root.querySelector('#btn-apply-lrc-paste');
    if (applyLrcPasteBtn) {
      applyLrcPasteBtn.addEventListener('click', function () {
        const ta = root.querySelector('#lrc-paste-textarea');
        if (ta) applyLrcText(ta.value, '貼上 LRC 文字', 'paste');
      });
    }

    /* 單句抓秒按鈕 */
    root.querySelectorAll('[data-mark-start]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const now = global.SongsPlayer.getCurrentTime();
        if (now === null) { showToast('請先開始播放音訊再抓秒'); return; }
        const lid = btn.getAttribute('data-mark-start');
        const prevId = btn.getAttribute('data-prev-id');
        const prog = getProgress(song.id);
        const offset = Number(prog.timeOffsetSec) || 0;
        const rawSec = Math.max(0, Math.round((now - offset) * 10) / 10);
        prog.customTimings = prog.customTimings || {};
        const line = song.lyrics.find(function (l) { return l.id === lid; });
        const curOv = prog.customTimings[lid] || { startSec: line.startSec, endSec: line.endSec };
        prog.customTimings[lid] = {
          startSec: rawSec,
          endSec: curOv.endSec > rawSec ? curOv.endSec : Math.round((rawSec + 8) * 10) / 10
        };
        if (prevId) {
          const prevLine = song.lyrics.find(function (l) { return l.id === prevId; });
          const prevOv = prog.customTimings[prevId] || { startSec: prevLine.startSec, endSec: prevLine.endSec };
          if (rawSec > prevOv.startSec) {
            prog.customTimings[prevId] = { startSec: prevOv.startSec, endSec: rawSec };
          }
        }
        persistProgress(song.id).then(function () {
          showToast('已設為起點：' + formatSec(now));
          render();
        });
      });
    });

    root.querySelectorAll('[data-mark-end]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const now = global.SongsPlayer.getCurrentTime();
        if (now === null) { showToast('請先開始播放音訊再抓秒'); return; }
        const lid = btn.getAttribute('data-mark-end');
        const prog = getProgress(song.id);
        const offset = Number(prog.timeOffsetSec) || 0;
        const rawSec = Math.max(0, Math.round((now - offset) * 10) / 10);
        prog.customTimings = prog.customTimings || {};
        const line = song.lyrics.find(function (l) { return l.id === lid; });
        const curOv = prog.customTimings[lid] || { startSec: line.startSec, endSec: line.endSec };
        prog.customTimings[lid] = {
          startSec: Math.min(curOv.startSec, rawSec),
          endSec: rawSec
        };
        persistProgress(song.id).then(function () {
          showToast('已設為終點：' + formatSec(now));
          render();
        });
      });
    });

    /* YouTube 推薦與自訂綁定 */
    root.querySelectorAll('[data-pick-yt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const vid = btn.getAttribute('data-pick-yt');
        const prog = getProgress(song.id);
        prog.customYoutubeId = vid;
        persistProgress(song.id).then(function () {
          showToast('已切換推薦影片（' + vid + '）');
          render();
        });
      });
    });

    const bindYtBtn = root.querySelector('#btn-bind-yt');
    const ytInput = root.querySelector('#yt-url-input');
    if (bindYtBtn && ytInput) {
      bindYtBtn.addEventListener('click', function () {
        const raw = ytInput.value.trim();
        const vid = global.SongsStore.extractYouTubeId(raw);
        if (raw && !vid) {
          showToast('無法辨識 YouTube 網址或影片 ID，請確認格式。');
          return;
        }
        const prog = getProgress(song.id);
        prog.customYoutubeId = vid;
        persistProgress(song.id).then(function () {
          showToast(vid ? '已綁定 YouTube 影片（' + vid + '）' : '已清除自訂 YouTube 影片');
          render();
        });
      });
    }

    /* 歌詞顯示切換與點擊播放 */
    const autoScrollBtn = root.querySelector('#btn-toggle-autoscroll');
    if (autoScrollBtn) {
      autoScrollBtn.addEventListener('click', function () {
        state.autoScroll = !state.autoScroll;
        autoScrollBtn.classList.toggle('is-active', state.autoScroll);
        autoScrollBtn.textContent = '自動捲動：' + (state.autoScroll ? 'ON' : 'OFF');
        if (state.autoScroll) {
          state.userScrollPauseUntil = 0;
          showToast('已開啟歌詞自動捲動');
        } else {
          showToast('已關閉歌詞自動捲動');
        }
      });
    }

    const updateRepeatDomState = function () {
      root.querySelectorAll('.lyric-row').forEach(function (row) {
        const lid = row.getAttribute('data-line-id');
        const active = Boolean(state.repeatingLineId && lid === state.repeatingLineId);
        row.classList.toggle('is-repeating', active);
        if (active) row.classList.add('is-playing');
      });
      root.querySelectorAll('[data-repeat-id]').forEach(function (btn) {
        const lid = btn.getAttribute('data-repeat-id');
        const active = Boolean(state.repeatingLineId && lid === state.repeatingLineId);
        btn.classList.toggle('is-active', active);
        btn.textContent = active ? '↻ 重複中' : '↻ 重複';
      });
      const stopRepBtn = root.querySelector('#btn-mini-stop-repeat');
      const statusEl = root.querySelector('#mini-player-status');
      if (stopRepBtn) stopRepBtn.hidden = !state.repeatingLineId;
      if (statusEl) {
        statusEl.textContent = state.repeatingLineId
          ? ('↻ 重複 ' + state.repeatingLineId)
          : (state.activeLineId ? ('播放中 ' + state.activeLineId) : '準備就緒');
      }
    };

    const zhBtn = root.querySelector('#btn-toggle-zh');
    if (zhBtn) zhBtn.addEventListener('click', function () { state.showZh = !state.showZh; render(); });

    const stdBtn = root.querySelector('#btn-toggle-std');
    if (stdBtn) stdBtn.addEventListener('click', function () { state.showStandardJp = !state.showStandardJp; render(); });

    root.querySelectorAll('[data-seek]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (state.repeatingLineId) {
          state.repeatingLineId = null;
          global.SongsPlayer.stopLineRepeat();
          updateRepeatDomState();
        }
        const sec = Number(btn.getAttribute('data-seek'));
        const text = btn.getAttribute('data-speak');
        const ok = global.SongsPlayer.seekTo(sec, true);
        if (!ok) {
          global.SongsPlayer.speakJa(text, state.rate);
          showToast('尚未載入音訊，已改用自然日語語音朗讀此句');
        }
      });
    });

    /* 單句重複播放（含 0.6 秒換氣停頓） */
    root.querySelectorAll('[data-repeat-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const lid = btn.getAttribute('data-repeat-id');
        const sec = Number(btn.getAttribute('data-start'));
        const end = Number(btn.getAttribute('data-end'));
        if (state.repeatingLineId === lid) {
          state.repeatingLineId = null;
          global.SongsPlayer.stopLineRepeat();
          global.SongsPlayer.pausePlayback();
          updateRepeatDomState();
          showToast('已停止單句重複');
          return;
        }
        const ok = global.SongsPlayer.startLineRepeat(lid, sec, end, 600);
        if (!ok) {
          showToast('請先載入本機音檔或確認 YouTube 影片已就緒，再使用單句重複');
          return;
        }
        state.repeatingLineId = lid;
        state.activeLineId = lid;
        updateRepeatDomState();
        showToast('單句重複 ' + lid + '（' + formatSec(sec) + '–' + formatSec(end) + '・間隔 0.6 秒換氣）');
      });
    });

    /* 底部迷你播放條事件 */
    const miniPlayBtn = root.querySelector('#btn-mini-play');
    if (miniPlayBtn) {
      miniPlayBtn.addEventListener('click', function () {
        global.SongsPlayer.togglePlayPause();
      });
    }

    const miniBack5Btn = root.querySelector('#btn-mini-back5');
    if (miniBack5Btn) {
      miniBack5Btn.addEventListener('click', function () {
        if (state.repeatingLineId) {
          state.repeatingLineId = null;
          global.SongsPlayer.stopLineRepeat();
          updateRepeatDomState();
        }
        global.SongsPlayer.skipBy(-5);
      });
    }

    const miniRateBtn = root.querySelector('#btn-mini-rate');
    if (miniRateBtn) {
      miniRateBtn.addEventListener('click', function () {
        const rates = [0.75, 0.85, 1.0, 1.15];
        const nextIdx = (rates.indexOf(state.rate) + 1) % rates.length;
        state.rate = rates[nextIdx];
        global.SongsPlayer.setRate(state.rate);
        miniRateBtn.textContent = state.rate + 'x';
        root.querySelectorAll('[data-rate]').forEach(function (b) {
          b.classList.toggle('is-active', Number(b.getAttribute('data-rate')) === state.rate);
        });
        showToast('播放速度：' + state.rate + 'x');
      });
    }

    const miniStopRepeatBtn = root.querySelector('#btn-mini-stop-repeat');
    if (miniStopRepeatBtn) {
      miniStopRepeatBtn.addEventListener('click', function () {
        state.repeatingLineId = null;
        global.SongsPlayer.stopLineRepeat();
        global.SongsPlayer.pausePlayback();
        updateRepeatDomState();
        showToast('已取消單句重複');
      });
    }

    /* 句內單字與文法解析（手風琴單開，局部更新 DOM 不斷音） */
    root.querySelectorAll('[data-toggle-bd]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const lid = btn.getAttribute('data-toggle-bd');
        const nextId = state.expandedLineId === lid ? null : lid;
        state.expandedLineId = nextId;
        root.querySelectorAll('.lyric-row').forEach(function (row) {
          const rLid = row.getAttribute('data-line-id');
          const open = Boolean(nextId && rLid === nextId);
          row.classList.toggle('is-expanded', open);
          const drawer = row.querySelector('.lyric-breakdown-drawer');
          if (drawer) drawer.hidden = !open;
          const tBtn = row.querySelector('[data-toggle-bd]');
          if (tBtn) {
            const summary = tBtn.getAttribute('data-bd-summary') || '';
            tBtn.classList.toggle('is-open', open);
            tBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            tBtn.textContent = open ? '▴ 收合解析' : ('▾ 單字與文法解析（' + summary + '）');
          }
        });
      });
    });

    /* 展開抽屜內的「＋待複習」按鈕（局部更新不斷音） */
    root.querySelectorAll('[data-bd-review]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const vid = btn.getAttribute('data-bd-review');
        const prog = getProgress(song.id);
        const i = prog.reviewVocabIds.indexOf(vid);
        let added = false;
        if (i >= 0) {
          prog.reviewVocabIds.splice(i, 1);
        } else {
          prog.reviewVocabIds.push(vid);
          const ki = prog.knownVocabIds.indexOf(vid);
          if (ki >= 0) prog.knownVocabIds.splice(ki, 1);
          added = true;
        }
        root.querySelectorAll('[data-bd-review="' + vid + '"]').forEach(function (b) {
          b.classList.toggle('is-vermilion', added);
          b.textContent = added ? '★ 待複習' : '＋待複習';
        });
        persistProgress(song.id);
        showToast(added ? '已加入「待複習」單字清單' : '已移出「待複習」單字清單');
      });
    });

    root.querySelectorAll('[data-tts]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const text = btn.getAttribute('data-tts');
        if (!global.SongsPlayer.speakJa(text, state.rate)) {
          showToast('此瀏覽器不支援語音朗讀');
        }
      });
    });

    root.querySelectorAll('[data-task-key]').forEach(function (chk) {
      chk.addEventListener('change', function () {
        const key = chk.getAttribute('data-task-key');
        const prog = getProgress(song.id);
        prog.checkedTasks = prog.checkedTasks || {};
        prog.checkedTasks[key] = chk.checked;
        persistProgress(song.id);
      });
    });

    /* 單字翻頁控制與滑動 */
    const goVocab = function (nextIdx) {
      if (nextIdx < 0 || nextIdx >= vocabList.length) return;
      state.vocabIndex = nextIdx;
      state.vocabRevealed = false;
      render();
    };
    const vPrev = root.querySelector('#btn-vocab-prev');
    const vNext = root.querySelector('#btn-vocab-next');
    if (vPrev) vPrev.addEventListener('click', function () { goVocab(state.vocabIndex - 1); });
    if (vNext) vNext.addEventListener('click', function () { goVocab(state.vocabIndex + 1); });
    root.querySelectorAll('[data-vdot]').forEach(function (b) {
      b.addEventListener('click', function () { goVocab(Number(b.getAttribute('data-vdot'))); });
    });
    attachSwipe(root.querySelector('#swipe-vocab-card'),
      function () { goVocab(state.vocabIndex + 1); },
      function () { goVocab(state.vocabIndex - 1); }
    );

    const flashBtn = root.querySelector('#btn-toggle-flashcard');
    if (flashBtn) {
      flashBtn.addEventListener('click', function () {
        state.vocabFlashcardMode = !state.vocabFlashcardMode;
        state.vocabRevealed = false;
        render();
      });
    }
    const revealBtn = root.querySelector('#btn-reveal-vocab');
    if (revealBtn) {
      revealBtn.addEventListener('click', function () {
        state.vocabRevealed = true;
        render();
      });
    }

    /* 文法翻頁控制與滑動 */
    const goGrammar = function (nextIdx) {
      if (nextIdx < 0 || nextIdx >= grammarList.length) return;
      state.grammarIndex = nextIdx;
      render();
    };
    const gPrev = root.querySelector('#btn-grammar-prev');
    const gNext = root.querySelector('#btn-grammar-next');
    if (gPrev) gPrev.addEventListener('click', function () { goGrammar(state.grammarIndex - 1); });
    if (gNext) gNext.addEventListener('click', function () { goGrammar(state.grammarIndex + 1); });
    root.querySelectorAll('[data-gdot]').forEach(function (b) {
      b.addEventListener('click', function () { goGrammar(Number(b.getAttribute('data-gdot'))); });
    });
    attachSwipe(root.querySelector('#swipe-grammar-card'),
      function () { goGrammar(state.grammarIndex + 1); },
      function () { goGrammar(state.grammarIndex - 1); }
    );

    /* 單字／文法狀態標記 */
    root.querySelectorAll('[data-vocab-known]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const vid = btn.getAttribute('data-vocab-known');
        const prog = getProgress(song.id);
        const i = prog.knownVocabIds.indexOf(vid);
        if (i >= 0) prog.knownVocabIds.splice(i, 1);
        else {
          prog.knownVocabIds.push(vid);
          const ri = prog.reviewVocabIds.indexOf(vid);
          if (ri >= 0) prog.reviewVocabIds.splice(ri, 1);
        }
        persistProgress(song.id).then(render);
      });
    });

    root.querySelectorAll('[data-vocab-review]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const vid = btn.getAttribute('data-vocab-review');
        const prog = getProgress(song.id);
        const i = prog.reviewVocabIds.indexOf(vid);
        if (i >= 0) prog.reviewVocabIds.splice(i, 1);
        else {
          prog.reviewVocabIds.push(vid);
          const ki = prog.knownVocabIds.indexOf(vid);
          if (ki >= 0) prog.knownVocabIds.splice(ki, 1);
        }
        persistProgress(song.id).then(render);
      });
    });

    root.querySelectorAll('[data-grammar-done]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const gid = btn.getAttribute('data-grammar-done');
        const prog = getProgress(song.id);
        const i = prog.completedGrammarIds.indexOf(gid);
        if (i >= 0) prog.completedGrammarIds.splice(i, 1);
        else prog.completedGrammarIds.push(gid);
        persistProgress(song.id).then(render);
      });
    });

    const gotoChallenge = root.querySelector('#btn-goto-song-challenge');
    if (gotoChallenge) {
      gotoChallenge.addEventListener('click', function () {
        state.challengeScope = 'current';
        state.challengeMode = 'matching';
        setTab('challenge');
      });
    }

    const completeBtn = root.querySelector('#btn-complete-day');
    if (completeBtn) {
      completeBtn.addEventListener('click', function () {
        const prog = getProgress(song.id);
        const idx = prog.completedDays.indexOf(dayObj.day);
        if (idx >= 0) {
          prog.completedDays.splice(idx, 1);
          showToast('已取消 Day ' + dayObj.day + ' 完成標記');
        } else {
          prog.completedDays.push(dayObj.day);
          prog.completedDays.sort(function (a, b) { return a - b; });
          showToast('太棒了！Day ' + dayObj.day + ' 已蓋上「済」印章');
        }
        persistProgress(song.id).then(render);
      });
    }

    const nextBtn = root.querySelector('#btn-next-day');
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        const nextDay = dayObj.day + 1;
        if (isChallengeDay(song, nextDay)) {
          openSongChallenge(song.id);
          return;
        }
        state.currentDay = nextDay;
        state.studyStep = 'lyrics';
        state.vocabIndex = 0;
        state.grammarIndex = 0;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  /* ------------------------------------------------------------------------
     視圖 3：每週挑戰中心（單字配對＋例句填空＋文法挑戰）
     ------------------------------------------------------------------------ */
  function renderChallenge(root) {
    const curSong = getSongById(state.currentSongId);
    const mergedTts = { nanami: {}, keita: {} };
    state.songs.forEach(function (s) {
      if (s && s.ttsAudio) {
        if (s.ttsAudio.nanami) Object.assign(mergedTts.nanami, s.ttsAudio.nanami);
        if (s.ttsAudio.keita) Object.assign(mergedTts.keita, s.ttsAudio.keita);
      }
    });
    global.SongsPlayer.setSongTtsAudio(mergedTts);
    const isGrammarMode = state.challengeMode === 'grammar';
    const vocabPool = isGrammarMode
      ? []
      : global.SongsChallenge.collectVocabPool(state.songs, state.progressMap, state.challengeScope, state.currentSongId, state.levelFilter);
    const grammarPool = isGrammarMode
      ? global.SongsChallenge.collectGrammarPool(state.songs, state.progressMap, state.challengeScope, state.currentSongId, state.levelFilter)
      : [];
    const allGrammarPool = isGrammarMode
      ? global.SongsChallenge.collectGrammarPool(state.songs, state.progressMap, 'all', state.currentSongId, 'all')
      : [];

    root.innerHTML =
      '<section class="section-block">' +
        '<h1 class="study-title">每週挑戰</h1>' +
        '<p class="muted">透過單字配對、例句填空與文法挑戰檢驗吸收成果；答錯的題目會自動加入「待複習」清單。</p>' +
        '<div class="challenge-controls">' +
          '<div class="control-group">' +
            '<span class="control-label">挑戰模式</span>' +
            '<button type="button" class="chip-btn' + (state.challengeMode === 'matching' ? ' is-active' : '') + '" data-cmode="matching">單字配對挑戰</button>' +
            '<button type="button" class="chip-btn' + (state.challengeMode === 'context' ? ' is-active' : '') + '" data-cmode="context">例句填空挑戰</button>' +
            '<button type="button" class="chip-btn' + (state.challengeMode === 'grammar' ? ' is-active' : '') + '" data-cmode="grammar">文法挑戰</button>' +
          '</div>' +
          '<div class="control-group">' +
            '<span class="control-label">題庫範圍</span>' +
            '<button type="button" class="chip-btn' + (state.challengeScope === 'all' ? ' is-active' : '') + '" data-cscope="all">全部歌曲（跨曲混合）</button>' +
            '<button type="button" class="chip-btn' + (state.challengeScope === 'current' ? ' is-active' : '') + '" data-cscope="current">目前歌曲：' + escapeHtml(curSong ? curSong.title : '') + '</button>' +
            '<button type="button" class="chip-btn' + (state.challengeScope === 'review' ? ' is-active' : '') + '" data-cscope="review">' + (isGrammarMode ? '僅測待複習文法' : '僅測待複習單字') + '</button>' +
          '</div>' +
          '<div class="control-group">' +
            '<span class="control-label">分級程度</span>' +
            LEVEL_OPTIONS.map(function (opt) {
              return '<button type="button" class="chip-btn' + (state.levelFilter === opt.key ? ' is-active' : '') + '" data-clevel="' + opt.key + '">' + opt.label + '</button>';
            }).join('') +
          '</div>' +
          (state.challengeMode === 'matching'
            ? '<div class="control-group">' +
                '<span class="control-label">輔助</span>' +
                '<button type="button" id="btn-toggle-creading" class="chip-btn' + (state.challengeShowReading ? ' is-active' : '') + '">顯示假名：' + (state.challengeShowReading ? 'ON' : 'OFF') + '</button>' +
              '</div>'
            : '') +
        '</div>' +
        '<div id="challenge-arena"></div>' +
      '</section>';

    root.querySelectorAll('[data-cmode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.challengeMode = btn.getAttribute('data-cmode');
        renderChallenge(root);
      });
    });

    root.querySelectorAll('[data-cscope]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.challengeScope = btn.getAttribute('data-cscope');
        renderChallenge(root);
      });
    });

    root.querySelectorAll('[data-clevel]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextLevel = btn.getAttribute('data-clevel') || 'all';
        state.levelFilter = nextLevel;
        saveLevel(nextLevel);
        renderChallenge(root);
      });
    });

    const rBtn = root.querySelector('#btn-toggle-creading');
    if (rBtn) {
      rBtn.addEventListener('click', function () {
        state.challengeShowReading = !state.challengeShowReading;
        renderChallenge(root);
      });
    }

    if (state.activeChallengeHandle && typeof state.activeChallengeHandle.destroy === 'function') {
      state.activeChallengeHandle.destroy();
    }

    const arena = root.querySelector('#challenge-arena');
    const callbacks = {
      pool: isGrammarMode ? grammarPool : vocabPool,
      distractorPool: allGrammarPool,
      scope: state.challengeScope,
      showReading: state.challengeShowReading,
      onWrongVocab: function (item) {
        if (!item || !item.songId) return;
        const prog = getProgress(item.songId);
        if (prog.reviewVocabIds.indexOf(item.id) < 0) {
          prog.reviewVocabIds.push(item.id);
          persistProgress(item.songId);
        }
      },
      onWrongGrammar: function (item) {
        if (!item || !item.songId) return;
        const prog = getProgress(item.songId);
        prog.reviewGrammarIds = Array.isArray(prog.reviewGrammarIds) ? prog.reviewGrammarIds : [];
        if (prog.reviewGrammarIds.indexOf(item.id) < 0) {
          prog.reviewGrammarIds.push(item.id);
          persistProgress(item.songId);
        }
      },
      onFinish: function (result) {
        if (state.challengeScope === 'current' && curSong && Array.isArray(curSong.days)) {
          const challengeDay = curSong.days.find(function (d) { return d.type === 'weekly_challenge'; });
          if (challengeDay) {
            const prog = getProgress(curSong.id);
            if (prog.completedDays.indexOf(challengeDay.day) < 0) {
              prog.completedDays.push(challengeDay.day);
              prog.completedDays.sort(function (a, b) { return a - b; });
              persistProgress(curSong.id);
              showToast('太棒了！《' + curSong.title + '》Day ' + challengeDay.day + ' 挑戰已自動蓋上「済」印章');
            }
          }
        }
        global.SongsStore.addChallengeLog(result).then(function () {
          return global.SongsStore.getChallengeLogs();
        }).then(function (logs) {
          state.challengeLogs = logs;
        });
      }
    };

    if (state.challengeMode === 'matching') {
      state.activeChallengeHandle = global.SongsChallenge.startMatchingGame(arena, callbacks);
    } else if (state.challengeMode === 'grammar') {
      state.activeChallengeHandle = global.SongsChallenge.startGrammarQuiz(arena, callbacks);
    } else {
      state.activeChallengeHandle = global.SongsChallenge.startContextQuiz(arena, callbacks);
    }
  }

  /* ------------------------------------------------------------------------
     視圖 4：學習紀錄與印章
     ------------------------------------------------------------------------ */
  function renderRecord(root) {
    const reviewItems = global.SongsChallenge.collectVocabPool(state.songs, state.progressMap, 'review', state.currentSongId);

    let totalDaysDone = 0;
    let totalKnownVocab = 0;
    state.songs.forEach(function (s) {
      const p = getProgress(s.id);
      totalDaysDone += p.completedDays.length;
      totalKnownVocab += p.knownVocabIds.length;
    });

    let html =
      '<section class="section-block">' +
        '<h1 class="study-title">學習紀錄與印章</h1>' +
        '<div class="summary-grid">' +
          '<div class="summary-tile"><span class="metric-label">已完成天數</span><strong class="metric-val">' + totalDaysDone + ' 天</strong></div>' +
          '<div class="summary-tile"><span class="metric-label">已熟記單字</span><strong class="metric-val">' + totalKnownVocab + ' 字</strong></div>' +
          '<div class="summary-tile"><span class="metric-label">待複習單字</span><strong class="metric-val">' + reviewItems.length + ' 字</strong></div>' +
          '<div class="summary-tile"><span class="metric-label">完成挑戰次數</span><strong class="metric-val">' + state.challengeLogs.length + ' 次</strong></div>' +
        '</div>' +
      '</section>';

    const localSongCount = state.songs.filter(function (s) { return s.sourceType !== 'builtin_pd'; }).length;
    html +=
      '<section class="section-block">' +
        '<h2 class="section-title">雲端備份與跨裝置還原（Google Drive）</h2>' +
        '<div class="empty-card">' +
          '<p style="margin-bottom:10px;">一鍵打包目前 <strong>' + localSongCount + ' 首已匯入歌曲</strong>＋全部學習進度、待複習單字與挑戰紀錄成 JSON，存到自己的 Google Drive；換手機或電腦時匯入即可完整還原（智慧合併，不誤刪既有紀錄；MP3 音檔請直接從 Google Drive 載入）。</p>' +
          '<div class="hero-actions">' +
            '<button type="button" id="btn-export-backup" class="btn-primary">匯出完整備份（JSON）</button>' +
            '<label class="btn-secondary file-import-btn">' +
              '<input type="file" id="import-backup-input" accept=".json,application/json" hidden>' +
              '<span>匯入完整備份（JSON）</span>' +
            '</label>' +
          '</div>' +
        '</div>' +
      '</section>';

    html += '<section class="section-block"><h2 class="section-title">待複習單字清單（' + reviewItems.length + '）</h2>';
    if (reviewItems.length === 0) {
      html += '<div class="empty-card"><p>目前沒有待複習單字，繼續保持！</p></div>';
    } else {
      html += '<div class="review-list">';
      reviewItems.forEach(function (item) {
        html +=
          '<div class="review-row">' +
            '<div>' +
              '<strong>' + escapeHtml(item.word) + '</strong>' +
              (item.reading ? ' <span class="muted">（' + escapeHtml(item.reading) + '）</span>' : '') +
              ' — ' + escapeHtml(item.meaning) +
              ' <span class="badge">' + escapeHtml(item.songTitle) + '</span>' +
            '</div>' +
            '<div class="review-row-actions">' +
              '<button type="button" class="speak-mini-btn" data-tts="' + escapeHtml(item.reading || item.word) + '" data-tts-song="' + escapeHtml(item.songId) + '">發音</button>' +
              '<button type="button" class="chip-btn" data-clear-review="' + escapeHtml(item.id) + '" data-song-id="' + escapeHtml(item.songId) + '">移出複習</button>' +
            '</div>' +
          '</div>';
      });
      html += '</div>';
    }
    html += '</section>';

    html += '<section class="section-block"><h2 class="section-title">每週挑戰歷史紀錄</h2>';
    if (state.challengeLogs.length === 0) {
      html += '<div class="empty-card"><p>尚未完成任何挑戰，前往「每週挑戰」試試單字配對吧！</p></div>';
    } else {
      html += '<div class="log-list">';
      state.challengeLogs.slice(0, 15).forEach(function (log) {
        const dt = log.createdAt ? log.createdAt.slice(0, 16).replace('T', ' ') : '';
        const modeLabel = log.mode === 'matching'
          ? '單字配對'
          : (log.mode === 'grammar_quiz' ? '文法挑戰' : '例句填空');
        html +=
          '<div class="log-row">' +
            '<span><strong>' + modeLabel + '</strong>・正確率 ' + log.accuracy + '%・耗時 ' + log.durationSec + ' 秒</span>' +
            '<span class="muted">' + escapeHtml(dt) + '</span>' +
          '</div>';
      });
      html += '</div>';
    }
    html += '</section>';

    root.innerHTML = html;

    const exportBackupBtn = root.querySelector('#btn-export-backup');
    if (exportBackupBtn) {
      exportBackupBtn.addEventListener('click', function () {
        global.SongsStore.downloadFullBackup().then(function (payload) {
          showToast('已匯出完整備份（' + payload.localSongs.length + ' 首本機歌曲、' + payload.progress.length + ' 筆進度）');
        }).catch(function () {
          showToast('匯出備份失敗，請稍後再試。');
        });
      });
    }

    const importBackupInput = root.querySelector('#import-backup-input');
    if (importBackupInput) {
      importBackupInput.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const parsed = JSON.parse(String(reader.result || ''));
            global.SongsStore.importFullBackup(parsed).then(function (res) {
              return loadAllData().then(function () {
                showToast('已還原完整備份：' + res.songsImported + ' 首歌、' + res.progressMerged + ' 筆進度、' + res.logsAdded + ' 筆挑戰');
                render();
              });
            }).catch(function (err) {
              showToast('備份還原失敗：' + (err && err.message ? err.message : '格式錯誤'));
            });
          } catch (_) {
            showToast('JSON 解析失敗，請確認檔案格式正確。');
          }
        };
        reader.readAsText(file, 'utf-8');
        e.target.value = '';
      });
    }

    /* 句內單字與文法解析（手風琴單開，局部更新 DOM 不斷音） */
    root.querySelectorAll('[data-toggle-bd]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const lid = btn.getAttribute('data-toggle-bd');
        const nextId = state.expandedLineId === lid ? null : lid;
        state.expandedLineId = nextId;
        root.querySelectorAll('.lyric-row').forEach(function (row) {
          const rLid = row.getAttribute('data-line-id');
          const open = Boolean(nextId && rLid === nextId);
          row.classList.toggle('is-expanded', open);
          const drawer = row.querySelector('.lyric-breakdown-drawer');
          if (drawer) drawer.hidden = !open;
          const tBtn = row.querySelector('[data-toggle-bd]');
          if (tBtn) {
            const summary = tBtn.getAttribute('data-bd-summary') || '';
            tBtn.classList.toggle('is-open', open);
            tBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            tBtn.textContent = open ? '▴ 收合解析' : ('▾ 單字與文法解析（' + summary + '）');
          }
        });
      });
    });

    /* 展開抽屜內的「＋待複習」按鈕（局部更新不斷音） */
    root.querySelectorAll('[data-bd-review]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const vid = btn.getAttribute('data-bd-review');
        const prog = getProgress(song.id);
        const i = prog.reviewVocabIds.indexOf(vid);
        let added = false;
        if (i >= 0) {
          prog.reviewVocabIds.splice(i, 1);
        } else {
          prog.reviewVocabIds.push(vid);
          const ki = prog.knownVocabIds.indexOf(vid);
          if (ki >= 0) prog.knownVocabIds.splice(ki, 1);
          added = true;
        }
        root.querySelectorAll('[data-bd-review="' + vid + '"]').forEach(function (b) {
          b.classList.toggle('is-vermilion', added);
          b.textContent = added ? '★ 待複習' : '＋待複習';
        });
        persistProgress(song.id);
        showToast(added ? '已加入「待複習」單字清單' : '已移出「待複習」單字清單');
      });
    });

    root.querySelectorAll('[data-tts]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-tts-song');
        if (sid) {
          const s = getSongById(sid);
          global.SongsPlayer.setSongTtsAudio(s && s.ttsAudio ? s.ttsAudio : null);
        }
        global.SongsPlayer.speakJa(btn.getAttribute('data-tts'), state.rate);
      });
    });

    root.querySelectorAll('[data-clear-review]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const vid = btn.getAttribute('data-clear-review');
        const sid = btn.getAttribute('data-song-id');
        const prog = getProgress(sid);
        const i = prog.reviewVocabIds.indexOf(vid);
        if (i >= 0) prog.reviewVocabIds.splice(i, 1);
        persistProgress(sid).then(render);
      });
    });
  }

  /* ------------------------------------------------------------------------
     啟動綁定
     ------------------------------------------------------------------------ */
  function init() {
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setTab(btn.getAttribute('data-tab'));
      });
    });

    const brandBtn = document.getElementById('songs-brand-btn');
    if (brandBtn) brandBtn.addEventListener('click', function () { setTab('library'); });

    const rubyBtn = document.getElementById('toggle-ruby-btn');
    const rubyBadge = document.getElementById('ruby-state-badge');
    if (rubyBtn) {
      rubyBtn.addEventListener('click', function () {
        state.showRuby = !state.showRuby;
        rubyBtn.classList.toggle('is-on', state.showRuby);
        rubyBtn.setAttribute('aria-pressed', String(state.showRuby));
        if (rubyBadge) rubyBadge.textContent = state.showRuby ? 'ON' : 'OFF';
        document.body.classList.toggle('hide-ruby', !state.showRuby);
      });
    }

    const fontBtn = document.getElementById('cycle-font-btn');
    const fontBadge = document.getElementById('font-state-badge');
    if (fontBtn) {
      const scales = ['md', 'lg', 'xl'];
      const labels = { md: '中', lg: '大', xl: '特大' };
      fontBtn.addEventListener('click', function () {
        const next = scales[(scales.indexOf(state.fontScale) + 1) % scales.length];
        state.fontScale = next;
        document.body.classList.remove('font-md', 'font-lg', 'font-xl');
        document.body.classList.add('font-' + next);
        if (fontBadge) fontBadge.textContent = labels[next];
      });
    }

    /* 使用者手動滑動／滾輪時暫停自動捲動 4 秒，不與手指搶畫面 */
    const pauseAutoScroll = function () {
      state.userScrollPauseUntil = Date.now() + 4000;
    };
    window.addEventListener('wheel', pauseAutoScroll, { passive: true });
    window.addEventListener('touchstart', pauseAutoScroll, { passive: true });

    loadAllData().then(function () {
      render();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);

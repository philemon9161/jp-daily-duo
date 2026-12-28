/* ==========================================================================
   日々日本語・歌謠日語 (songs_app.js)
   主控制器與 4 個分頁視圖：
   1. library   : 歌曲庫（3 首公有領域示範曲 + 本機 JSON 匯入 + 下載空白範本）
   2. study     : 分日學習教室（YouTube 時間軸/調速/A-B 循環 + 歌詞 + 每日單字/文法卡片）
   3. challenge : 每週挑戰中心（單字配對挑戰 + 例句填空挑戰）
   4. record    : 學習紀錄與印章（各曲進度、待複習單字清單、挑戰歷史）
   ========================================================================== */

(function (global) {
  'use strict';

  const state = {
    tab: 'library',
    songs: [],
    progressMap: {},
    challengeLogs: [],
    currentSongId: 'pd-akatombo',
    currentDay: 1,
    showRuby: true,
    showZh: true,
    showStandardJp: false,
    loopEnabled: false,
    singleLineAutoStop: true,
    rate: 1.0,
    fontScale: 'lg',
    activeChallengeHandle: null,
    challengeMode: 'matching',
    challengeScope: 'all',
    challengeShowReading: true
  };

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
        completedGrammarIds: [],
        checkedTasks: {},
        customYoutubeId: ''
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

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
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

  function setTab(tabName) {
    if (state.activeChallengeHandle && typeof state.activeChallengeHandle.destroy === 'function') {
      state.activeChallengeHandle.destroy();
      state.activeChallengeHandle = null;
    }
    if (tabName !== 'study' && global.SongsPlayer) {
      global.SongsPlayer.destroy();
    }
    state.tab = tabName;
    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tabName);
    });
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openSongStudy(songId, dayNum) {
    state.currentSongId = songId;
    const song = getSongById(songId);
    const maxDay = song && song.days ? song.days.length : 1;
    state.currentDay = Math.min(Math.max(1, dayNum || 1), maxDay);
    state.loopEnabled = false;
    setTab('study');
  }

  /* ------------------------------------------------------------------------
     主渲染分派
     ------------------------------------------------------------------------ */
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
        '<p class="hero-desc">內建 3 首日本公有領域經典示範曲；你喜歡的 J-POP 或動漫歌可下載空白 JSON 範本、請 AI 轉換後匯入本機瀏覽器（IndexedDB），歌詞僅留存於你的裝置中，絕不上傳 GitHub。</p>' +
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
            global.SongsStore.saveLocalSong(parsed).then(function (saved) {
              return loadAllData().then(function () {
                showToast('已匯入《' + saved.title + '》（共 ' + saved.totalDays + ' 天課程）');
                render();
              });
            }).catch(function (err) {
              showToast('匯入失敗：' + (err && err.message ? err.message : '格式錯誤'));
            });
          } catch (err) {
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
          global.SongsStore.triggerJsonDownload(song, song.id + '.json');
          showToast('已匯出《' + song.title + '》JSON');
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
          '<button type="button" class="btn-ghost" data-export-song="' + escapeHtml(song.id) + '" title="匯出此曲 JSON">匯出</button>' +
          (song.sourceType !== 'builtin_pd'
            ? '<button type="button" class="btn-ghost btn-danger" data-delete-song="' + escapeHtml(song.id) + '">刪除</button>'
            : '') +
        '</div>' +
      '</article>'
    );
  }

  /* ------------------------------------------------------------------------
     視圖 2：分日學習教室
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

    const targetLines = (dayObj.targetLineIds && dayObj.targetLineIds.length > 0)
      ? song.lyrics.filter(function (l) { return dayObj.targetLineIds.indexOf(l.id) >= 0; })
      : song.lyrics;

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

    /* YouTube 播放器與綁定區 */
    const searchUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(song.youtubeSearchQuery || (song.title + ' ' + song.artist));
    html +=
      '<section class="player-card">' +
        '<div class="player-top-bar">' +
          '<span class="player-label">YouTube 官方影片嵌入與時間軸控制</span>' +
          '<div class="speed-group" role="group" aria-label="播放速度與控制">' +
            [0.75, 0.85, 1.0, 1.15].map(function (r) {
              return '<button type="button" class="chip-btn' + (state.rate === r ? ' is-active' : '') + '" data-rate="' + r + '">' + r + 'x</button>';
            }).join('') +
            '<button type="button" id="btn-toggle-single" class="chip-btn' + (state.singleLineAutoStop ? ' is-active' : '') + '" title="點擊歌詞時只播放該句並自動暫停">單句自動停：' + (state.singleLineAutoStop ? 'ON' : 'OFF') + '</button>' +
            '<button type="button" id="btn-toggle-loop" class="chip-btn' + (state.loopEnabled ? ' is-active' : '') + '">A-B 循環：' + (state.loopEnabled ? 'ON' : 'OFF') + '</button>' +
          '</div>' +
        '</div>';

    if (ytId) {
      html += '<div class="yt-frame-wrap"><div id="yt-player-host"></div></div>';
    } else {
      html +=
        '<div class="yt-placeholder">' +
          '<p>尚未綁定 YouTube 影片 ID（點下方歌詞仍可直接使用內建自然日語語音朗讀）。</p>' +
          '<p class="muted">請貼上你想搭配的官方 YouTube 網址或 11 碼影片 ID，綁定後會儲存在本機 IndexedDB。</p>' +
        '</div>';
    }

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
          '<input type="text" id="yt-url-input" class="text-input" placeholder="貼上 YouTube 網址或 11 碼影片 ID（例：https://www.youtube.com/watch?v=...）" value="' + escapeHtml(ytId) + '">' +
          '<button type="button" id="btn-bind-yt" class="btn-secondary">綁定影片</button>' +
          '<a href="' + searchUrl + '" target="_blank" rel="noopener noreferrer" class="btn-ghost">在 YouTube 搜尋 ↗</a>' +
        '</div>' +
      '</section>';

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
          '<h3 class="section-title">本日歌詞對照（點擊句子跳轉秒數／朗讀）</h3>' +
          '<div class="inline-toggles">' +
            '<button type="button" id="btn-toggle-zh" class="chip-btn' + (state.showZh ? ' is-active' : '') + '">中文翻譯</button>' +
            '<button type="button" id="btn-toggle-std" class="chip-btn' + (state.showStandardJp ? ' is-active' : '') + '">標準日文對照</button>' +
          '</div>' +
        '</div>' +
        '<div class="lyrics-list">';

    targetLines.forEach(function (line) {
      const spokenKey = line.ttsText || (Array.isArray(line.ruby) ? line.ruby.map(function (s) { return s.r || s.t; }).join('') : line.text);
      html +=
        '<div class="lyric-row" data-line-id="' + escapeHtml(line.id) + '" data-start="' + line.startSec + '" data-end="' + line.endSec + '">' +
          '<div class="lyric-time-col">' +
            '<button type="button" class="time-jump-btn" data-seek="' + line.startSec + '" data-end="' + line.endSec + '" data-speak="' + escapeHtml(spokenKey) + '" title="播這一句（' + formatSec(line.startSec) + '–' + formatSec(line.endSec) + '）">' +
              '▶ ' + formatSec(line.startSec) +
            '</button>' +
            (line.section ? '<span class="lyric-sec-tag">' + escapeHtml(line.section) + '</span>' : '') +
          '</div>' +
          '<div class="lyric-body">' +
            '<p class="lyric-jp">' + renderRubyHtml(line.ruby, line.text) + '</p>' +
            (state.showZh && line.zh ? '<p class="lyric-zh">' + escapeHtml(line.zh) + '</p>' : '') +
            (state.showStandardJp && line.standardJp ? '<p class="lyric-std">日常說法：' + escapeHtml(line.standardJp) + '</p>' : '') +
            (line.note ? '<p class="lyric-note">' + escapeHtml(line.note) + '</p>' : '') +
          '</div>' +
          '<button type="button" class="speak-mini-btn" data-tts="' + escapeHtml(spokenKey) + '" title="自然日語語音朗讀此句">朗讀</button>' +
        '</div>';
    });
    html += '</div></section>';

    /* 本日單字卡片 */
    if (dayObj.vocab && dayObj.vocab.length > 0) {
      html += '<section class="section-block"><h3 class="section-title">本日單字卡片（' + dayObj.vocab.length + ' 個）</h3><div class="card-stack">';
      dayObj.vocab.forEach(function (v) {
        const isKnown = prog.knownVocabIds.indexOf(v.id) >= 0;
        const isReview = prog.reviewVocabIds.indexOf(v.id) >= 0;
        html +=
          '<article class="study-card">' +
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
            '<p class="vocab-meaning">' + escapeHtml(v.meaning) + '</p>' +
            (v.lyricNote ? '<p class="lyric-note">' + escapeHtml(v.lyricNote) + '</p>' : '') +
            renderExamplesBlock(v.examples) +
            '<div class="card-footer-actions">' +
              '<button type="button" class="chip-btn' + (isKnown ? ' is-matcha' : '') + '" data-vocab-known="' + escapeHtml(v.id) + '">' + (isKnown ? '✓ 已熟記' : '標記已熟記') + '</button>' +
              '<button type="button" class="chip-btn' + (isReview ? ' is-vermilion' : '') + '" data-vocab-review="' + escapeHtml(v.id) + '">' + (isReview ? '★ 待複習' : '加入待複習') + '</button>' +
            '</div>' +
          '</article>';
      });
      html += '</div></section>';
    }

    /* 本日文法卡片 */
    if (dayObj.grammar && dayObj.grammar.length > 0) {
      html += '<section class="section-block"><h3 class="section-title">本日文法卡片（' + dayObj.grammar.length + ' 條）</h3><div class="card-stack">';
      dayObj.grammar.forEach(function (g) {
        const isDone = prog.completedGrammarIds.indexOf(g.id) >= 0;
        html +=
          '<article class="study-card grammar-card">' +
            '<div class="card-head">' +
              '<span class="grammar-pattern">' + escapeHtml(g.pattern) + '</span>' +
              (g.jlpt ? '<span class="badge badge-level">' + escapeHtml(g.jlpt) + '</span>' : '') +
            '</div>' +
            '<p class="vocab-meaning">' + escapeHtml(g.meaning) + '</p>' +
            (g.explanation ? '<p class="grammar-exp">' + escapeHtml(g.explanation) + '</p>' : '') +
            renderExamplesBlock(g.examples) +
            '<div class="card-footer-actions">' +
              '<button type="button" class="chip-btn' + (isDone ? ' is-matcha' : '') + '" data-grammar-done="' + escapeHtml(g.id) + '">' + (isDone ? '✓ 我理解了' : '標記已理解') + '</button>' +
            '</div>' +
          '</article>';
      });
      html += '</div></section>';
    }

    /* 若為每週挑戰日，提供直達挑戰按鈕 */
    if (dayObj.type === 'weekly_challenge') {
      html +=
        '<section class="cta-banner">' +
          '<div><h3>進入本週單字配對與例句挑戰</h3><p class="muted">檢驗這幾天學完的所有單字與例句，答錯的單字會自動加入複習清單。</p></div>' +
          '<button type="button" id="btn-goto-song-challenge" class="btn-primary">開始本曲挑戰 →</button>' +
        '</section>';
    }

    /* 本日完成印章列 */
    html +=
      '<section class="day-finish-bar">' +
        '<button type="button" id="btn-complete-day" class="' + (isDayDone ? 'btn-secondary' : 'btn-primary') + '">' +
          (isDayDone ? '✓ Day ' + dayObj.day + ' 已蓋印完成（點擊取消）' : '完成 Day ' + dayObj.day + ' 並蓋上「済」印章') +
        '</button>' +
        (dayObj.day < song.days.length
          ? '<button type="button" id="btn-next-day" class="btn-secondary">前往 Day ' + (dayObj.day + 1) + ' →</button>'
          : '') +
      '</section>';

    root.innerHTML = html;

    /* 掛載 YouTube 播放器 */
    if (ytId) {
      const firstStart = targetLines.length > 0 ? targetLines[0].startSec : 0;
      const lastEnd = targetLines.length > 0 ? targetLines[targetLines.length - 1].endSec : 0;
      global.SongsPlayer.mount('yt-player-host', ytId, {
        loopRange: state.loopEnabled && lastEnd > firstStart ? { start: firstStart, end: lastEnd } : null,
        onTimeUpdate: function (sec) {
          root.querySelectorAll('.lyric-row').forEach(function (row) {
            const s = Number(row.getAttribute('data-start'));
            const e = Number(row.getAttribute('data-end'));
            row.classList.toggle('is-playing', e > s && sec >= s && sec < e);
          });
        }
      });
    } else {
      global.SongsPlayer.destroy();
    }

    bindStudyEvents(root, song, dayObj, targetLines);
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

  function dayTypeLabel(type) {
    if (type === 'practice') return '跟讀';
    if (type === 'review') return '複習';
    if (type === 'weekly_challenge') return '挑戰';
    return '精學';
  }

  function bindStudyEvents(root, song, dayObj, targetLines) {
    const backBtn = root.querySelector('#btn-back-library');
    if (backBtn) backBtn.addEventListener('click', function () { setTab('library'); });

    const songSel = root.querySelector('#study-song-select');
    if (songSel) {
      songSel.addEventListener('change', function () {
        openSongStudy(songSel.value, 1);
      });
    }

    root.querySelectorAll('.day-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.currentDay = Number(btn.getAttribute('data-day'));
        render();
      });
    });

    root.querySelectorAll('[data-rate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.rate = Number(btn.getAttribute('data-rate'));
        global.SongsPlayer.setRate(state.rate);
        render();
      });
    });

    const singleBtn = root.querySelector('#btn-toggle-single');
    if (singleBtn) {
      singleBtn.addEventListener('click', function () {
        state.singleLineAutoStop = !state.singleLineAutoStop;
        render();
      });
    }

    const loopBtn = root.querySelector('#btn-toggle-loop');
    if (loopBtn) {
      loopBtn.addEventListener('click', function () {
        state.loopEnabled = !state.loopEnabled;
        const firstStart = targetLines.length > 0 ? targetLines[0].startSec : 0;
        const lastEnd = targetLines.length > 0 ? targetLines[targetLines.length - 1].endSec : 0;
        global.SongsPlayer.setLoopRange(state.loopEnabled && lastEnd > firstStart ? { start: firstStart, end: lastEnd } : null);
        render();
      });
    }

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

    const zhBtn = root.querySelector('#btn-toggle-zh');
    if (zhBtn) zhBtn.addEventListener('click', function () { state.showZh = !state.showZh; render(); });

    const stdBtn = root.querySelector('#btn-toggle-std');
    if (stdBtn) stdBtn.addEventListener('click', function () { state.showStandardJp = !state.showStandardJp; render(); });

    root.querySelectorAll('[data-seek]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sec = Number(btn.getAttribute('data-seek'));
        const end = Number(btn.getAttribute('data-end'));
        const text = btn.getAttribute('data-speak');
        const ok = (state.singleLineAutoStop && end > sec)
          ? global.SongsPlayer.playSegment(sec, end)
          : global.SongsPlayer.seekTo(sec, true);
        if (!ok) {
          global.SongsPlayer.speakJa(text, state.rate);
          showToast('尚未綁定 YouTube，已改用自然日語語音朗讀此句');
        } else if (state.singleLineAutoStop && end > sec) {
          showToast('單句播放中（' + formatSec(sec) + '–' + formatSec(end) + '），唱完自動暫停');
        }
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
        state.currentDay = dayObj.day + 1;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  /* ------------------------------------------------------------------------
     視圖 3：每週挑戰中心（單字配對＋例句填空）
     ------------------------------------------------------------------------ */
  function renderChallenge(root) {
    const curSong = getSongById(state.currentSongId);
    const pool = global.SongsChallenge.collectVocabPool(state.songs, state.progressMap, state.challengeScope, state.currentSongId);

    root.innerHTML =
      '<section class="section-block">' +
        '<h1 class="study-title">每週單字與例句挑戰</h1>' +
        '<p class="muted">透過計時配對與例句填空檢驗吸收成果；答錯的單字會自動加入該曲的「待複習」清單。</p>' +
        '<div class="challenge-controls">' +
          '<div class="control-group">' +
            '<span class="control-label">挑戰模式</span>' +
            '<button type="button" class="chip-btn' + (state.challengeMode === 'matching' ? ' is-active' : '') + '" data-cmode="matching">單字配對挑戰</button>' +
            '<button type="button" class="chip-btn' + (state.challengeMode === 'context' ? ' is-active' : '') + '" data-cmode="context">例句填空挑戰</button>' +
          '</div>' +
          '<div class="control-group">' +
            '<span class="control-label">題庫範圍</span>' +
            '<button type="button" class="chip-btn' + (state.challengeScope === 'all' ? ' is-active' : '') + '" data-cscope="all">全部歌曲（跨曲混合）</button>' +
            '<button type="button" class="chip-btn' + (state.challengeScope === 'current' ? ' is-active' : '') + '" data-cscope="current">目前歌曲：' + escapeHtml(curSong ? curSong.title : '') + '</button>' +
            '<button type="button" class="chip-btn' + (state.challengeScope === 'review' ? ' is-active' : '') + '" data-cscope="review">僅測待複習單字</button>' +
          '</div>' +
          (state.challengeMode === 'matching'
            ? '<div class="control-group">' +
                '<span class="control-label">難度</span>' +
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
      pool: pool,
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
      onFinish: function (result) {
        global.SongsStore.addChallengeLog(result).then(function () {
          return global.SongsStore.getChallengeLogs();
        }).then(function (logs) {
          state.challengeLogs = logs;
        });
      }
    };

    if (state.challengeMode === 'matching') {
      state.activeChallengeHandle = global.SongsChallenge.startMatchingGame(arena, callbacks);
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
              '<button type="button" class="speak-mini-btn" data-tts="' + escapeHtml(item.reading || item.word) + '">發音</button>' +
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
        html +=
          '<div class="log-row">' +
            '<span><strong>' + (log.mode === 'matching' ? '單字配對' : '例句填空') + '</strong>・正確率 ' + log.accuracy + '%・耗時 ' + log.durationSec + ' 秒</span>' +
            '<span class="muted">' + escapeHtml(dt) + '</span>' +
          '</div>';
      });
      html += '</div>';
    }
    html += '</section>';

    root.innerHTML = html;

    root.querySelectorAll('[data-tts]').forEach(function (btn) {
      btn.addEventListener('click', function () {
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

    loadAllData().then(function () {
      render();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);

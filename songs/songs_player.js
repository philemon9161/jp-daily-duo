/* ==========================================================================
   日々日本語・歌謠日語 (songs_player.js)
   統一雙軌播放器（本機音檔 MP3/M4A 零廣告模式 ＋ YouTube IFrame 模式）
   ＋ 神經網路 MP3（ja-JP-NanamiNeural）朗讀引擎：
   - 支援本機音檔載入（URL.createObjectURL，僅存記憶體、零廣告、毫秒精準）
   - 支援「單句播放自動暫停」playSegment(startSec, endSec)
   - 支援播放調速（0.75x / 0.85x / 1.0x / 1.15x）與 A-B 段落循環
   - 提供 getCurrentTime() 供前奏對齊與單句抓秒校準使用
   ========================================================================== */

(function (global) {
  'use strict';

  let ytApiReady = false;
  let ytApiLoading = false;
  let readyCallbacks = [];

  let player = null;
  let playerReady = false;
  let currentVideoId = '';
  let currentRate = 1.0;
  let loopRange = null;        // { start, end } | null
  let singleLineStopAt = null; // number | null
  let singleLineRepeat = null; // { id, start, end, gapMs } | null
  let dayEndStopAt = null;     // number | null（連續播放時本日結束自動停止點）
  let dayEndArmed = false;     // 是否正在監控本日結束點（從本日範圍內開始播時啟用）
  let onDayEndCallback = null;
  let repeatPauseTimer = null;
  let pollTimer = null;
  let onTimeCallback = null;
  let onPlayStateCallback = null;
  let pendingAction = null;

  // 本機音檔（MP3 / M4A / WAV）狀態（依 songId 獨立快取，切換歌曲不互蓋）
  const localAudioMap = {}; // { [songId]: { url, name, size, blob, decodedBuffer, decodePromise } }
  let activeLocalSongId = '';
  let localAudioEl = null;

  // 本機音檔即時升降 KEY（變調不變速，semitones === 0 時維持原生 <audio> 零負擔旁路）
  let currentPitchSemitones = 0;
  let pitchAudioCtx = null;
  let pitchSession = null;
  let pitchSessionSongId = '';
  let pitchDecoding = false;
  let onPitchStateCallback = null;

  function clampPitch(val) {
    if (global.SongsPitchEngine && typeof global.SongsPitchEngine.clampSemitones === 'function') {
      return global.SongsPitchEngine.clampSemitones(val);
    }
    const n = Math.round(Number(val) || 0);
    return Math.max(-6, Math.min(6, n));
  }

  function getPitchAudioContext() {
    if (pitchAudioCtx) return pitchAudioCtx;
    const Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) return null;
    pitchAudioCtx = new Ctx();
    return pitchAudioCtx;
  }

  function notifyPitchState() {
    if (typeof onPitchStateCallback === 'function') {
      try {
        onPitchStateCallback({
          semitones: currentPitchSemitones,
          decoding: pitchDecoding,
          active: isPitchShiftActive()
        });
      } catch (_) {}
    }
  }

  function destroyPitchSession() {
    if (pitchSession) {
      try { pitchSession.destroy(); } catch (_) {}
      pitchSession = null;
    }
    pitchSessionSongId = '';
  }

  function isPitchShiftActive() {
    return Boolean(
      currentPitchSemitones !== 0 &&
      isLocalAudioActive() &&
      pitchSession &&
      pitchSessionSongId === activeLocalSongId
    );
  }

  function ensurePitchSession(songId) {
    const sid = String(songId || activeLocalSongId || '');
    const entry = sid ? localAudioMap[sid] : null;
    if (!entry || !entry.blob || !global.SongsPitchEngine) {
      return Promise.resolve(null);
    }
    if (pitchSession && pitchSessionSongId === sid) {
      return Promise.resolve(pitchSession);
    }
    const ctx = getPitchAudioContext();
    if (!ctx) return Promise.resolve(null);

    const buildFromBuffer = function (audioBuffer) {
      if (sid !== activeLocalSongId || currentPitchSemitones === 0) return null;
      destroyPitchSession();
      pitchSession = global.SongsPitchEngine.createSession(ctx, audioBuffer, {
        semitones: currentPitchSemitones,
        tempo: currentRate,
        onEnded: function () {
          stopPolling();
          singleLineStopAt = null;
          stopLineRepeat();
          notifyPlayState(false);
        }
      });
      pitchSessionSongId = sid;
      return pitchSession;
    };

    if (entry.decodedBuffer) {
      return Promise.resolve(buildFromBuffer(entry.decodedBuffer));
    }

    if (!entry.decodePromise) {
      pitchDecoding = true;
      notifyPitchState();
      const readBuf = typeof entry.blob.arrayBuffer === 'function'
        ? entry.blob.arrayBuffer()
        : new Promise(function (resolve, reject) {
            const reader = new FileReader();
            reader.onload = function () { resolve(reader.result); };
            reader.onerror = function () { reject(reader.error); };
            reader.readAsArrayBuffer(entry.blob);
          });
      entry.decodePromise = readBuf.then(function (arrBuf) {
        return new Promise(function (resolve, reject) {
          const p = ctx.decodeAudioData(arrBuf.slice(0), resolve, reject);
          if (p && typeof p.then === 'function') p.then(resolve, reject);
        });
      }).then(function (decoded) {
        entry.decodedBuffer = decoded;
        entry.decodePromise = null;
        pitchDecoding = false;
        notifyPitchState();
        return decoded;
      }).catch(function (err) {
        entry.decodePromise = null;
        pitchDecoding = false;
        notifyPitchState();
        throw err;
      });
    }

    return entry.decodePromise.then(function (decoded) {
      return buildFromBuffer(decoded);
    });
  }

  // 單詞／例句朗讀音檔與男女音色設定（nanami | keita，依單數日女聲／雙數日男聲自動輪替）
  let currentTtsAudio = null;
  let currentVoice = 'nanami';
  let activeSongTtsAudio = null; // { nanami: {key: dataUri}, keita: {key: dataUri} } | null
  const ttsAudioCache = {};
  const ttsCacheOrder = [];
  const TTS_CACHE_MAX = 60;

  function setVoice(voice) {
    currentVoice = (voice === 'keita') ? 'keita' : 'nanami';
    return currentVoice;
  }

  function setVoiceForDay(dayNum) {
    const n = Number(dayNum) || 1;
    return setVoice(n % 2 === 0 ? 'keita' : 'nanami');
  }

  function getVoice() {
    return currentVoice;
  }

  function setSongTtsAudio(ttsAudioObj) {
    activeSongTtsAudio = (ttsAudioObj && typeof ttsAudioObj === 'object') ? ttsAudioObj : null;
  }

  function setDayEndStop(endSec, onStop) {
    const val = Number(endSec);
    dayEndStopAt = (Number.isFinite(val) && val > 0) ? val : null;
    onDayEndCallback = typeof onStop === 'function' ? onStop : null;
    dayEndArmed = false;
  }

  function loadYouTubeAPI(cb) {
    if (ytApiReady && global.YT && global.YT.Player) {
      cb();
      return;
    }
    readyCallbacks.push(cb);
    if (ytApiLoading) return;
    ytApiLoading = true;

    const prevHandler = global.onYouTubeIframeAPIReady;
    global.onYouTubeIframeAPIReady = function () {
      ytApiReady = true;
      if (typeof prevHandler === 'function') prevHandler();
      const list = readyCallbacks.slice();
      readyCallbacks = [];
      list.forEach(function (fn) { try { fn(); } catch (_) {} });
    };

    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    document.head.appendChild(tag);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function notifyPlayState(playing) {
    if (typeof onPlayStateCallback === 'function') {
      try { onPlayStateCallback(Boolean(playing)); } catch (_) {}
    }
  }

  function clearRepeatTimer() {
    if (repeatPauseTimer) {
      clearTimeout(repeatPauseTimer);
      repeatPauseTimer = null;
    }
  }

  function stopLineRepeat() {
    clearRepeatTimer();
    singleLineRepeat = null;
  }

  function getLineRepeat() {
    return singleLineRepeat ? Object.assign({}, singleLineRepeat) : null;
  }

  function handlePlaybackTick(t, duration) {
    // 單句重複播放優先（唱完暫停 0.6s 換氣後自動重播）
    if (singleLineRepeat && singleLineRepeat.end > singleLineRepeat.start) {
      if (duration && duration > 0 && duration < singleLineRepeat.end - 2) {
        return;
      }
      if (t >= singleLineRepeat.end) {
        if (!repeatPauseTimer) {
          const rep = singleLineRepeat;
          pausePlayback(true);
          repeatPauseTimer = setTimeout(function () {
            repeatPauseTimer = null;
            if (!singleLineRepeat || singleLineRepeat.id !== rep.id) return;
            jumpAndPlayInternal(rep.start);
          }, rep.gapMs || 600);
        }
        return;
      }
    }

    // 廣告防呆：若 YouTube 正在播短廣告（影片長度明顯短於單句終點），不誤觸暫停
    if (singleLineStopAt !== null) {
      if (duration && duration > 0 && duration < singleLineStopAt - 2) {
        return;
      }
      if (t >= singleLineStopAt) {
        singleLineStopAt = null;
        pausePlayback();
        return;
      }
    }

    if (loopRange && loopRange.end > loopRange.start && t >= loopRange.end) {
      if (isPitchShiftActive()) {
        pitchSession.seek(loopRange.start);
      } else if (isLocalAudioActive() && localAudioEl) {
        localAudioEl.currentTime = loopRange.start;
      } else if (player && playerReady) {
        try { player.seekTo(loopRange.start, true); } catch (_) {}
      }
      return;
    }

    // 連續播放時，播完本日最後一句自動暫停（未開單句停、未開 A-B 循環）
    if (dayEndStopAt !== null && singleLineStopAt === null && !singleLineRepeat && !loopRange) {
      if (duration && duration > 0 && duration < dayEndStopAt - 2) {
        return;
      }
      if (t < dayEndStopAt - 0.15) {
        dayEndArmed = true;
      } else if (dayEndArmed && t >= dayEndStopAt) {
        dayEndArmed = false;
        pausePlayback();
        notifyPlayState(false);
        if (typeof onDayEndCallback === 'function') {
          try { onDayEndCallback(); } catch (_) {}
        }
        return;
      }
    }

    if (typeof onTimeCallback === 'function') {
      onTimeCallback(t, duration);
    }
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(function () {
      if (isPitchShiftActive()) {
        if (!pitchSession.isPlaying()) return;
        handlePlaybackTick(pitchSession.getCurrentTime(), pitchSession.getDuration());
        return;
      }
      if (isLocalAudioActive() && localAudioEl) {
        if (localAudioEl.paused) return;
        handlePlaybackTick(localAudioEl.currentTime || 0, localAudioEl.duration || 0);
        return;
      }
      if (!player || !playerReady || typeof player.getCurrentTime !== 'function') return;
      if (typeof player.getPlayerState === 'function' && player.getPlayerState() !== 1) return;
      const t = player.getCurrentTime();
      const dur = typeof player.getDuration === 'function' ? player.getDuration() : 0;
      handlePlaybackTick(t, dur);
    }, 100);
  }

  function isPlayerAliveInDom() {
    if (!player || typeof player.getIframe !== 'function') return false;
    try {
      const iframe = player.getIframe();
      return Boolean(iframe && document.body.contains(iframe));
    } catch (_) {
      return false;
    }
  }

  function isLocalAudioActive() {
    const entry = activeLocalSongId ? localAudioMap[activeLocalSongId] : null;
    return Boolean(entry && entry.url && localAudioEl && document.body.contains(localAudioEl));
  }

  function destroyYouTube() {
    stopPolling();
    stopLineRepeat();
    singleLineStopAt = null;
    pendingAction = null;
    playerReady = false;
    currentVideoId = '';
    if (player && typeof player.destroy === 'function') {
      try { player.destroy(); } catch (_) {}
    }
    player = null;
  }

  function destroy() {
    destroyYouTube();
    destroyPitchSession();
    loopRange = null;
    onPlayStateCallback = null;
    onPitchStateCallback = null;
    if (localAudioEl) {
      try { localAudioEl.pause(); } catch (_) {}
      localAudioEl = null;
    }
  }

  /* ------------------------------------------------------------------------
     本機音檔（MP3/M4A）載入與掛載（每首歌獨立快取，支援從 IndexedDB 還原）
     ------------------------------------------------------------------------ */
  function setLocalAudioFile(fileOrBlob, songId, fileNameOverride) {
    const sid = String(songId || '_default');
    const prev = localAudioMap[sid];
    if (prev && prev.url) {
      try { URL.revokeObjectURL(prev.url); } catch (_) {}
    }
    if (pitchSessionSongId === sid) {
      destroyPitchSession();
    }
    const url = URL.createObjectURL(fileOrBlob);
    localAudioMap[sid] = {
      url: url,
      name: String(fileNameOverride || (fileOrBlob && fileOrBlob.name) || '本機音檔'),
      size: Number((fileOrBlob && fileOrBlob.size) || 0),
      blob: fileOrBlob,
      decodedBuffer: null,
      decodePromise: null
    };
    activeLocalSongId = sid;
    destroyYouTube();
    return localAudioMap[sid];
  }

  function clearLocalAudio(songId) {
    const sid = String(songId || activeLocalSongId || '');
    if (pitchSessionSongId === sid || !songId) {
      destroyPitchSession();
    }
    if (localAudioEl && (!songId || sid === activeLocalSongId)) {
      try { localAudioEl.pause(); } catch (_) {}
      localAudioEl = null;
    }
    if (sid && localAudioMap[sid]) {
      if (localAudioMap[sid].url) {
        try { URL.revokeObjectURL(localAudioMap[sid].url); } catch (_) {}
      }
      delete localAudioMap[sid];
    }
    if (sid === activeLocalSongId) {
      activeLocalSongId = '';
    }
    stopLineRepeat();
    stopPolling();
  }

  function getLocalAudioInfo(songId) {
    const sid = String(songId || activeLocalSongId || '');
    if (!sid || !localAudioMap[sid]) return null;
    return localAudioMap[sid];
  }

  function mountLocalAudio(audioElementId, opts) {
    const options = opts || {};
    onTimeCallback = options.onTimeUpdate || null;
    onPlayStateCallback = options.onPlayStateChange || null;
    onPitchStateCallback = options.onPitchStateChange || null;
    loopRange = options.loopRange || null;
    const sid = String(options.songId || activeLocalSongId || '');
    const entry = sid ? localAudioMap[sid] : null;
    const el = document.getElementById(audioElementId);
    if (!el || !entry || !entry.url) return;
    if (pitchSessionSongId && pitchSessionSongId !== sid) {
      destroyPitchSession();
    }
    activeLocalSongId = sid;
    localAudioEl = el;
    if (el.getAttribute('src') !== entry.url) {
      el.src = entry.url;
    }
    el.playbackRate = currentRate;
    el.onplay = function () { startPolling(); notifyPlayState(true); };
    el.onpause = function () {
      stopPolling();
      if (!repeatPauseTimer) notifyPlayState(false);
    };
    el.onended = function () {
      stopPolling();
      singleLineStopAt = null;
      stopLineRepeat();
      notifyPlayState(false);
    };

    const initialPitch = typeof options.pitchSemitones === 'number'
      ? clampPitch(options.pitchSemitones)
      : currentPitchSemitones;
    currentPitchSemitones = initialPitch;
    if (currentPitchSemitones !== 0) {
      ensurePitchSession(sid).then(function () {
        notifyPitchState();
        if (typeof onTimeCallback === 'function' && pitchSession) {
          onTimeCallback(pitchSession.getCurrentTime(), pitchSession.getDuration());
        }
      }).catch(function () {
        currentPitchSemitones = 0;
        notifyPitchState();
      });
    } else {
      notifyPitchState();
    }
  }

  function mount(containerId, videoId, opts) {
    const options = opts || {};
    onTimeCallback = options.onTimeUpdate || null;
    onPlayStateCallback = options.onPlayStateChange || null;
    loopRange = options.loopRange || null;

    if (!videoId) {
      destroyYouTube();
      return;
    }

    loadYouTubeAPI(function () {
      const el = document.getElementById(containerId);
      if (!el) return;

      if (player && currentVideoId === videoId && isPlayerAliveInDom()) {
        if (playerReady) {
          try { player.setPlaybackRate(currentRate); } catch (_) {}
        }
        return;
      }

      destroyYouTube();
      currentVideoId = videoId;
      player = new global.YT.Player(containerId, {
        videoId: videoId,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1
        },
        events: {
          onReady: function (e) {
            playerReady = true;
            try { e.target.setPlaybackRate(currentRate); } catch (_) {}
            if (typeof pendingAction === 'function') {
              const fn = pendingAction;
              pendingAction = null;
              fn();
            }
            if (typeof options.onReady === 'function') options.onReady();
          },
          onStateChange: function (e) {
            if (e.data === 1) {
              startPolling();
              notifyPlayState(true);
            } else {
              stopPolling();
              if (!repeatPauseTimer) notifyPlayState(false);
            }
          }
        }
      });
    });
  }

  function pausePlayback(keepRepeat) {
    if (!keepRepeat) {
      clearRepeatTimer();
    }
    if (isPitchShiftActive()) {
      try { pitchSession.pause(); } catch (_) {}
      stopPolling();
      return;
    }
    if (isLocalAudioActive() && localAudioEl) {
      try { localAudioEl.pause(); } catch (_) {}
      return;
    }
    if (player && playerReady && typeof player.pauseVideo === 'function') {
      try { player.pauseVideo(); } catch (_) {}
    }
  }

  function jumpAndPlayInternal(sec) {
    const s = Math.max(0, Number(sec) || 0);
    if (isLocalAudioActive() && currentPitchSemitones !== 0) {
      if (isPitchShiftActive()) {
        pitchSession.setTempo(currentRate);
        pitchSession.play(s);
        startPolling();
        notifyPlayState(true);
        return true;
      }
      ensurePitchSession(activeLocalSongId).then(function (sess) {
        if (!sess) return;
        sess.setTempo(currentRate);
        sess.play(s);
        startPolling();
        notifyPlayState(true);
        notifyPitchState();
      }).catch(function () {});
      return true;
    }
    if (isLocalAudioActive() && localAudioEl) {
      localAudioEl.currentTime = s;
      localAudioEl.playbackRate = currentRate;
      const p = localAudioEl.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
      startPolling();
      notifyPlayState(true);
      return true;
    }
    if (!currentVideoId || !isPlayerAliveInDom()) return false;
    const run = function () {
      if (!player || typeof player.seekTo !== 'function') return;
      player.seekTo(s, true);
      if (typeof player.playVideo === 'function') {
        player.playVideo();
      }
      startPolling();
      notifyPlayState(true);
    };
    if (playerReady) run();
    else pendingAction = run;
    return true;
  }

  function startLineRepeat(lineId, startSec, endSec, gapMs) {
    stopAudio();
    singleLineStopAt = null;
    clearRepeatTimer();
    const s = Math.max(0, Number(startSec) || 0);
    const e = Number(endSec) || 0;
    if (e <= s) return false;
    if (!isLocalAudioActive() && (!currentVideoId || !isPlayerAliveInDom())) return false;
    singleLineRepeat = {
      id: String(lineId || ''),
      start: s,
      end: e,
      gapMs: typeof gapMs === 'number' ? gapMs : 600
    };
    return jumpAndPlayInternal(s);
  }

  function isPlaying() {
    if (repeatPauseTimer) return true;
    if (isPitchShiftActive()) {
      return pitchSession.isPlaying();
    }
    if (isLocalAudioActive() && localAudioEl) {
      return !localAudioEl.paused && !localAudioEl.ended;
    }
    if (player && playerReady && isPlayerAliveInDom() && typeof player.getPlayerState === 'function') {
      return player.getPlayerState() === 1;
    }
    return false;
  }

  function togglePlayPause() {
    if (isPlaying()) {
      clearRepeatTimer();
      pausePlayback();
      notifyPlayState(false);
      return false;
    }
    if (isLocalAudioActive() && currentPitchSemitones !== 0) {
      if (isPitchShiftActive()) {
        pitchSession.setTempo(currentRate);
        pitchSession.play();
        startPolling();
        notifyPlayState(true);
        return true;
      }
      const startFrom = (localAudioEl && Number.isFinite(localAudioEl.currentTime)) ? localAudioEl.currentTime : 0;
      ensurePitchSession(activeLocalSongId).then(function (sess) {
        if (!sess) return;
        sess.setTempo(currentRate);
        sess.play(startFrom);
        startPolling();
        notifyPlayState(true);
        notifyPitchState();
      }).catch(function () {});
      return true;
    }
    if (isLocalAudioActive() && localAudioEl) {
      localAudioEl.playbackRate = currentRate;
      const p = localAudioEl.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
      startPolling();
      notifyPlayState(true);
      return true;
    }
    if (player && playerReady && isPlayerAliveInDom() && typeof player.playVideo === 'function') {
      player.playVideo();
      startPolling();
      notifyPlayState(true);
      return true;
    }
    return false;
  }

  function skipBy(deltaSec) {
    const now = getCurrentTime();
    if (now === null) return false;
    const next = Math.max(0, now + Number(deltaSec || 0));
    if (isPitchShiftActive()) {
      pitchSession.seek(next);
      if (typeof onTimeCallback === 'function') onTimeCallback(next, pitchSession.getDuration());
      return true;
    }
    if (isLocalAudioActive() && localAudioEl) {
      localAudioEl.currentTime = next;
      if (typeof onTimeCallback === 'function') onTimeCallback(next, localAudioEl.duration || 0);
      return true;
    }
    if (player && playerReady && isPlayerAliveInDom() && typeof player.seekTo === 'function') {
      player.seekTo(next, true);
      if (typeof onTimeCallback === 'function') onTimeCallback(next, 0);
      return true;
    }
    return false;
  }

  function stopAudio() {
    if (currentTtsAudio) {
      try {
        currentTtsAudio.pause();
        currentTtsAudio.currentTime = 0;
      } catch (_) {}
      currentTtsAudio = null;
    }
    if (global.speechSynthesis) {
      try { global.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  function seekTo(sec, autoPlay) {
    stopAudio();
    stopLineRepeat();
    singleLineStopAt = null;
    const s = Math.max(0, Number(sec) || 0);
    if (dayEndStopAt !== null && s < dayEndStopAt - 0.15) {
      dayEndArmed = true;
    } else {
      dayEndArmed = false;
    }

    if (isLocalAudioActive() && currentPitchSemitones !== 0) {
      if (isPitchShiftActive()) {
        pitchSession.seek(s);
        if (autoPlay !== false) {
          pitchSession.setTempo(currentRate);
          pitchSession.play(s);
          startPolling();
          notifyPlayState(true);
        } else if (typeof onTimeCallback === 'function') {
          onTimeCallback(s, pitchSession.getDuration());
        }
        return true;
      }
      ensurePitchSession(activeLocalSongId).then(function (sess) {
        if (!sess) return;
        sess.seek(s);
        if (autoPlay !== false) {
          sess.setTempo(currentRate);
          sess.play(s);
          startPolling();
          notifyPlayState(true);
        }
        notifyPitchState();
      }).catch(function () {});
      return true;
    }

    if (isLocalAudioActive() && localAudioEl) {
      localAudioEl.currentTime = s;
      localAudioEl.playbackRate = currentRate;
      if (autoPlay !== false) {
        const p = localAudioEl.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
        startPolling();
      }
      return true;
    }

    if (!currentVideoId || !isPlayerAliveInDom()) return false;
    const run = function () {
      if (!player || typeof player.seekTo !== 'function') return;
      player.seekTo(s, true);
      if (autoPlay !== false && typeof player.playVideo === 'function') {
        player.playVideo();
      }
    };
    if (playerReady) run();
    else pendingAction = run;
    return true;
  }

  function playSegment(startSec, endSec) {
    stopAudio();
    stopLineRepeat();
    const s = Math.max(0, Number(startSec) || 0);
    const e = Number(endSec) || 0;

    if (isLocalAudioActive() && currentPitchSemitones !== 0) {
      singleLineStopAt = e > s ? e : null;
      if (isPitchShiftActive()) {
        pitchSession.setTempo(currentRate);
        pitchSession.play(s);
        startPolling();
        notifyPlayState(true);
        return true;
      }
      ensurePitchSession(activeLocalSongId).then(function (sess) {
        if (!sess) return;
        sess.setTempo(currentRate);
        sess.play(s);
        startPolling();
        notifyPlayState(true);
        notifyPitchState();
      }).catch(function () {});
      return true;
    }

    if (isLocalAudioActive() && localAudioEl) {
      singleLineStopAt = e > s ? e : null;
      localAudioEl.currentTime = s;
      localAudioEl.playbackRate = currentRate;
      const p = localAudioEl.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
      startPolling();
      return true;
    }

    if (!currentVideoId || !isPlayerAliveInDom()) return false;
    const run = function () {
      if (!player || typeof player.seekTo !== 'function') return;
      singleLineStopAt = e > s ? e : null;
      player.seekTo(s, true);
      if (typeof player.playVideo === 'function') {
        player.playVideo();
      }
      startPolling();
    };
    if (playerReady) run();
    else pendingAction = run;
    return true;
  }

  function getCurrentTime() {
    if (isPitchShiftActive()) {
      return Math.round(pitchSession.getCurrentTime() * 10) / 10;
    }
    if (isLocalAudioActive() && localAudioEl) {
      return Math.round((localAudioEl.currentTime || 0) * 10) / 10;
    }
    if (player && playerReady && isPlayerAliveInDom() && typeof player.getCurrentTime === 'function') {
      return Math.round((player.getCurrentTime() || 0) * 10) / 10;
    }
    return null;
  }

  function getDuration() {
    if (isPitchShiftActive()) {
      return pitchSession.getDuration() || 0;
    }
    if (isLocalAudioActive() && localAudioEl && Number.isFinite(localAudioEl.duration)) {
      return localAudioEl.duration;
    }
    return 0;
  }

  function setPitchSemitones(semitones) {
    const next = clampPitch(semitones);
    const prev = currentPitchSemitones;
    if (next === prev && (next === 0 || isPitchShiftActive())) {
      return Promise.resolve(next);
    }

    const wasPlaying = isPlaying();
    const curSec = getCurrentTime() || 0;
    currentPitchSemitones = next;

    if (!isLocalAudioActive()) {
      notifyPitchState();
      return Promise.resolve(next);
    }

    // 切回原調（0 半音）：關閉變調引擎，恢復原生 <audio> 零耗電播放
    if (next === 0) {
      destroyPitchSession();
      stopPolling();
      if (localAudioEl) {
        try { localAudioEl.currentTime = curSec; } catch (_) {}
        localAudioEl.playbackRate = currentRate;
        if (wasPlaying) {
          const p = localAudioEl.play();
          if (p && typeof p.catch === 'function') p.catch(function () {});
          startPolling();
          notifyPlayState(true);
        } else {
          notifyPlayState(false);
        }
      }
      notifyPitchState();
      return Promise.resolve(0);
    }

    // 已在變調模式中：直接即時改半音，零中斷
    if (isPitchShiftActive()) {
      pitchSession.setSemitones(next);
      notifyPitchState();
      return Promise.resolve(next);
    }

    // 從原調切入變調模式：先暫停原生 <audio>，解碼並無縫接手
    if (localAudioEl && !localAudioEl.paused) {
      try { localAudioEl.pause(); } catch (_) {}
    }
    stopPolling();
    notifyPitchState();

    return ensurePitchSession(activeLocalSongId).then(function (sess) {
      if (!sess) {
        currentPitchSemitones = 0;
        notifyPitchState();
        return 0;
      }
      sess.setSemitones(currentPitchSemitones);
      sess.setTempo(currentRate);
      sess.seek(curSec);
      if (wasPlaying) {
        sess.play(curSec);
        startPolling();
        notifyPlayState(true);
      } else {
        notifyPlayState(false);
      }
      notifyPitchState();
      if (typeof onTimeCallback === 'function') {
        onTimeCallback(curSec, sess.getDuration());
      }
      return currentPitchSemitones;
    }).catch(function () {
      currentPitchSemitones = 0;
      notifyPitchState();
      return 0;
    });
  }

  function getPitchSemitones() {
    return currentPitchSemitones;
  }

  function isPitchDecoding() {
    return pitchDecoding;
  }

  function setRate(rate) {
    currentRate = Number(rate) || 1.0;
    if (isPitchShiftActive()) {
      pitchSession.setTempo(currentRate);
    }
    if (isLocalAudioActive() && localAudioEl) {
      localAudioEl.playbackRate = currentRate;
    }
    if (player && playerReady && isPlayerAliveInDom() && typeof player.setPlaybackRate === 'function') {
      try { player.setPlaybackRate(currentRate); } catch (_) {}
    }
  }

  function getRate() {
    return currentRate;
  }

  function setLoopRange(range) {
    loopRange = range;
  }

  /* ------------------------------------------------------------------------
     日語朗讀：優先順序
     1. 個人歌曲內嵌語音（song.ttsAudio[voice][key]）
     2. 內建示範曲雙語音 MP3（SONGS_AUDIO_VOICES[voice][key]）
     3. 最佳化 Web Speech API（依男女聲挑選對應日語語音）
     ------------------------------------------------------------------------ */
  function pickBestJaVoice(voicePref) {
    if (!global.speechSynthesis || !global.speechSynthesis.getVoices) return null;
    const voices = global.speechSynthesis.getVoices() || [];
    const jaVoices = voices.filter(function (v) {
      return v.lang && v.lang.toLowerCase().indexOf('ja') === 0;
    });
    if (jaVoices.length === 0) return null;
    const preferred = voicePref === 'keita'
      ? ['keita', 'otoya', 'ichiro', 'hattori', 'daichi', 'google 日本語']
      : ['nanami', 'kyoko', 'haruka', 'ayumi', 'o-ren', 'google 日本語'];
    for (let i = 0; i < preferred.length; i++) {
      const hit = jaVoices.find(function (v) {
        return (v.name || '').toLowerCase().indexOf(preferred[i]) >= 0;
      });
      if (hit) return hit;
    }
    return jaVoices[0];
  }

  function resolveTtsAudioSrc(key) {
    const altVoice = currentVoice === 'keita' ? 'nanami' : 'keita';

    if (activeSongTtsAudio) {
      const primaryMap = activeSongTtsAudio[currentVoice];
      if (primaryMap && primaryMap[key]) return primaryMap[key];
      const altMap = activeSongTtsAudio[altVoice];
      if (altMap && altMap[key]) return altMap[key];
    }

    const voicesMap = global.SONGS_AUDIO_VOICES || null;
    if (voicesMap) {
      if (voicesMap[currentVoice] && voicesMap[currentVoice][key]) {
        return voicesMap[currentVoice][key];
      }
      if (voicesMap[altVoice] && voicesMap[altVoice][key]) {
        return voicesMap[altVoice][key];
      }
    }

    const legacyManifest = global.SONGS_AUDIO_MANIFEST || {};
    if (legacyManifest[key]) return legacyManifest[key];
    return '';
  }

  function getCachedAudio(src) {
    if (!src) return null;
    if (ttsAudioCache[src]) return ttsAudioCache[src];
    try {
      const audio = new Audio(src);
      audio.preload = 'auto';
      if ('preservesPitch' in audio) audio.preservesPitch = true;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
      if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
      ttsAudioCache[src] = audio;
      ttsCacheOrder.push(src);
      while (ttsCacheOrder.length > TTS_CACHE_MAX) {
        const oldSrc = ttsCacheOrder.shift();
        if (oldSrc && oldSrc !== src && ttsAudioCache[oldSrc] !== currentTtsAudio) {
          delete ttsAudioCache[oldSrc];
        }
      }
      return audio;
    } catch (_) {
      return null;
    }
  }

  function preloadAudioKeys(keys) {
    if (!Array.isArray(keys)) return;
    keys.forEach(function (k) {
      const trimmed = String(k || '').trim();
      if (!trimmed) return;
      const src = resolveTtsAudioSrc(trimmed);
      if (!src || ttsAudioCache[src]) return;
      const audio = getCachedAudio(src);
      if (audio && typeof audio.load === 'function') {
        try { audio.load(); } catch (_) {}
      }
    });
  }

  function speakJa(text, rateOverride) {
    if (!text) return false;
    stopAudio();
    const key = String(text).trim();
    const rate = Number(rateOverride || currentRate || 1.0);
    const src = resolveTtsAudioSrc(key);

    if (src) {
      try {
        const audio = getCachedAudio(src) || new Audio(src);
        try { audio.currentTime = 0; } catch (_) {}
        audio.playbackRate = Math.min(1.5, Math.max(0.6, rate));
        if ('preservesPitch' in audio) audio.preservesPitch = true;
        if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = true;
        if ('mozPreservesPitch' in audio) audio.mozPreservesPitch = true;
        currentTtsAudio = audio;
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function () { fallbackWebSpeech(key, rate); });
        }
        return true;
      } catch (_) {
        return fallbackWebSpeech(key, rate);
      }
    }

    return fallbackWebSpeech(key, rate);
  }

  function fallbackWebSpeech(text, rate) {
    if (!global.speechSynthesis) return false;
    try {
      global.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = 'ja-JP';
      utter.rate = Math.min(1.3, Math.max(0.65, Number(rate) || 1.0));
      const voice = pickBestJaVoice(currentVoice);
      if (voice) utter.voice = voice;
      global.speechSynthesis.speak(utter);
      return true;
    } catch (_) {
      return false;
    }
  }

  global.SongsPlayer = {
    mount: mount,
    mountLocalAudio: mountLocalAudio,
    setLocalAudioFile: setLocalAudioFile,
    clearLocalAudio: clearLocalAudio,
    getLocalAudioInfo: getLocalAudioInfo,
    destroy: destroy,
    seekTo: seekTo,
    playSegment: playSegment,
    startLineRepeat: startLineRepeat,
    stopLineRepeat: stopLineRepeat,
    getLineRepeat: getLineRepeat,
    togglePlayPause: togglePlayPause,
    pausePlayback: pausePlayback,
    skipBy: skipBy,
    isPlaying: isPlaying,
    getCurrentTime: getCurrentTime,
    getDuration: getDuration,
    setPitchSemitones: setPitchSemitones,
    getPitchSemitones: getPitchSemitones,
    isPitchDecoding: isPitchDecoding,
    setRate: setRate,
    getRate: getRate,
    setLoopRange: setLoopRange,
    setDayEndStop: setDayEndStop,
    setVoice: setVoice,
    setVoiceForDay: setVoiceForDay,
    getVoice: getVoice,
    setSongTtsAudio: setSongTtsAudio,
    preloadAudioKeys: preloadAudioKeys,
    speakJa: speakJa,
    stopAudio: stopAudio
  };
})(window);

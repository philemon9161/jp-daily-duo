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
  let repeatPauseTimer = null;
  let pollTimer = null;
  let onTimeCallback = null;
  let onPlayStateCallback = null;
  let pendingAction = null;

  // 本機音檔（MP3 / M4A / WAV）狀態
  let localAudioUrl = '';
  let localAudioName = '';
  let localAudioSongId = '';
  let localAudioEl = null;

  // 單詞／例句朗讀音檔
  let currentTtsAudio = null;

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
      if (isLocalAudioActive() && localAudioEl) {
        localAudioEl.currentTime = loopRange.start;
      } else if (player && playerReady) {
        try { player.seekTo(loopRange.start, true); } catch (_) {}
      }
      return;
    }

    if (typeof onTimeCallback === 'function') {
      onTimeCallback(t);
    }
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(function () {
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
    return Boolean(localAudioUrl && localAudioEl && document.body.contains(localAudioEl));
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
    loopRange = null;
    onPlayStateCallback = null;
    if (localAudioEl) {
      try { localAudioEl.pause(); } catch (_) {}
      localAudioEl = null;
    }
  }

  /* ------------------------------------------------------------------------
     本機音檔（MP3/M4A）載入與掛載
     ------------------------------------------------------------------------ */
  function setLocalAudioFile(file, songId) {
    if (localAudioUrl) {
      try { URL.revokeObjectURL(localAudioUrl); } catch (_) {}
    }
    localAudioUrl = URL.createObjectURL(file);
    localAudioName = file.name || '本機音檔';
    localAudioSongId = songId || '';
    destroyYouTube();
  }

  function clearLocalAudio() {
    if (localAudioEl) {
      try { localAudioEl.pause(); } catch (_) {}
      localAudioEl = null;
    }
    if (localAudioUrl) {
      try { URL.revokeObjectURL(localAudioUrl); } catch (_) {}
    }
    localAudioUrl = '';
    localAudioName = '';
    localAudioSongId = '';
    stopLineRepeat();
    stopPolling();
  }

  function getLocalAudioInfo(songId) {
    if (!localAudioUrl) return null;
    if (songId && localAudioSongId && localAudioSongId !== songId) return null;
    return { url: localAudioUrl, name: localAudioName };
  }

  function mountLocalAudio(audioElementId, opts) {
    const options = opts || {};
    onTimeCallback = options.onTimeUpdate || null;
    onPlayStateCallback = options.onPlayStateChange || null;
    loopRange = options.loopRange || null;
    const el = document.getElementById(audioElementId);
    if (!el || !localAudioUrl) return;
    localAudioEl = el;
    if (el.getAttribute('src') !== localAudioUrl) {
      el.src = localAudioUrl;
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
    if (isLocalAudioActive() && localAudioEl) {
      localAudioEl.currentTime = next;
      if (typeof onTimeCallback === 'function') onTimeCallback(next);
      return true;
    }
    if (player && playerReady && isPlayerAliveInDom() && typeof player.seekTo === 'function') {
      player.seekTo(next, true);
      if (typeof onTimeCallback === 'function') onTimeCallback(next);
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
    if (isLocalAudioActive() && localAudioEl) {
      return Math.round((localAudioEl.currentTime || 0) * 10) / 10;
    }
    if (player && playerReady && isPlayerAliveInDom() && typeof player.getCurrentTime === 'function') {
      return Math.round((player.getCurrentTime() || 0) * 10) / 10;
    }
    return null;
  }

  function setRate(rate) {
    currentRate = Number(rate) || 1.0;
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
     日語朗讀：優先播放預產神經網路 MP3（ja-JP-NanamiNeural）
     ------------------------------------------------------------------------ */
  function pickBestJaVoice() {
    if (!global.speechSynthesis || !global.speechSynthesis.getVoices) return null;
    const voices = global.speechSynthesis.getVoices() || [];
    const jaVoices = voices.filter(function (v) {
      return v.lang && v.lang.toLowerCase().indexOf('ja') === 0;
    });
    if (jaVoices.length === 0) return null;
    const preferred = ['nanami', 'google 日本語', 'kyoko', 'otoya', 'haruka', 'o-ren'];
    for (let i = 0; i < preferred.length; i++) {
      const hit = jaVoices.find(function (v) {
        return (v.name || '').toLowerCase().indexOf(preferred[i]) >= 0;
      });
      if (hit) return hit;
    }
    return jaVoices[0];
  }

  function speakJa(text, rateOverride) {
    if (!text) return false;
    stopAudio();
    const key = String(text).trim();
    const rate = Number(rateOverride || currentRate || 1.0);
    const manifest = global.SONGS_AUDIO_MANIFEST || {};

    if (manifest[key]) {
      try {
        const audio = new Audio(manifest[key]);
        audio.playbackRate = Math.min(1.5, Math.max(0.6, rate));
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
      const voice = pickBestJaVoice();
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
    setRate: setRate,
    getRate: getRate,
    setLoopRange: setLoopRange,
    speakJa: speakJa,
    stopAudio: stopAudio
  };
})(window);

/* ==========================================================================
   日々日本語・歌謠日語 (songs_player.js)
   YouTube IFrame Player API ＋ 神經網路 MP3 朗讀封裝：
   - 修正換日／重繪後 DOM 失效問題（自動偵測 iframe 是否仍在文件樹中）
   - 支援「單句播放自動暫停」playSegment(startSec, endSec)
   - 支援播放調速（0.75x / 0.85x / 1.0x / 1.15x）與 A-B 段落循環
   - 朗讀優先播放預產之 ja-JP-NanamiNeural MP3，本機匯入曲則自動退回最佳化日語語音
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
  let pollTimer = null;
  let onTimeCallback = null;
  let pendingAction = null;    // queued seek/segment if clicked while YT player is initializing

  let currentAudio = null;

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

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(function () {
      if (!player || !playerReady || typeof player.getCurrentTime !== 'function') return;
      if (typeof player.getPlayerState === 'function' && player.getPlayerState() !== 1) return;
      const t = player.getCurrentTime();

      if (singleLineStopAt !== null && t >= singleLineStopAt) {
        singleLineStopAt = null;
        try { player.pauseVideo(); } catch (_) {}
        return;
      }

      if (loopRange && loopRange.end > loopRange.start && t >= loopRange.end) {
        try { player.seekTo(loopRange.start, true); } catch (_) {}
        return;
      }

      if (typeof onTimeCallback === 'function') {
        onTimeCallback(t);
      }
    }, 120);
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

  function destroy() {
    stopPolling();
    loopRange = null;
    singleLineStopAt = null;
    pendingAction = null;
    playerReady = false;
    currentVideoId = '';
    if (player && typeof player.destroy === 'function') {
      try { player.destroy(); } catch (_) {}
    }
    player = null;
  }

  function mount(containerId, videoId, opts) {
    const options = opts || {};
    onTimeCallback = options.onTimeUpdate || null;
    loopRange = options.loopRange || null;

    if (!videoId) {
      destroy();
      return;
    }

    loadYouTubeAPI(function () {
      const el = document.getElementById(containerId);
      if (!el) return;

      // 只有當同影片且 iframe 確實還在目前 DOM 中時才沿用，避免換日重繪後變黑框
      if (player && currentVideoId === videoId && isPlayerAliveInDom()) {
        if (playerReady) {
          try { player.setPlaybackRate(currentRate); } catch (_) {}
        }
        return;
      }

      destroy();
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
            } else {
              stopPolling();
            }
          }
        }
      });
    });
  }

  function stopAudio() {
    if (currentAudio) {
      try {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch (_) {}
      currentAudio = null;
    }
    if (global.speechSynthesis) {
      try { global.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  function seekTo(sec, autoPlay) {
    stopAudio();
    singleLineStopAt = null;
    if (!currentVideoId || !isPlayerAliveInDom()) return false;
    const run = function () {
      if (!player || typeof player.seekTo !== 'function') return;
      player.seekTo(Math.max(0, Number(sec) || 0), true);
      if (autoPlay !== false && typeof player.playVideo === 'function') {
        player.playVideo();
      }
    };
    if (playerReady) {
      run();
    } else {
      pendingAction = run;
    }
    return true;
  }

  function playSegment(startSec, endSec) {
    stopAudio();
    const s = Math.max(0, Number(startSec) || 0);
    const e = Number(endSec) || 0;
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
    if (playerReady) {
      run();
    } else {
      pendingAction = run;
    }
    return true;
  }

  function setRate(rate) {
    currentRate = Number(rate) || 1.0;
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

  function hasActiveVideo() {
    return Boolean(currentVideoId && isPlayerAliveInDom());
  }

  /* ------------------------------------------------------------------------
     日語朗讀：優先使用預產神經網路 MP3（ja-JP-NanamiNeural），否則退回 Web Speech API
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
        currentAudio = audio;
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
    destroy: destroy,
    seekTo: seekTo,
    playSegment: playSegment,
    setRate: setRate,
    getRate: getRate,
    setLoopRange: setLoopRange,
    hasActiveVideo: hasActiveVideo,
    speakJa: speakJa,
    stopAudio: stopAudio
  };
})(window);

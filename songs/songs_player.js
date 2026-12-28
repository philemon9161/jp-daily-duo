/* ==========================================================================
   日々日本語・歌謠日語 (songs_player.js)
   YouTube IFrame Player API 封裝：
   - 支援點擊歌詞時間軸跳轉（seekTo）
   - 支援播放調速（0.75x / 0.85x / 1.0x / 1.15x）
   - 支援本日段落 A-B 循環播放
   - 支援即時追蹤播放秒數以高亮目前唱到的歌詞
   - 另提供 Web Speech API 日語朗讀（單句歌詞、單字、例句皆可直接聽發音）
   ========================================================================== */

(function (global) {
  'use strict';

  let ytApiReady = false;
  let ytApiLoading = false;
  let readyCallbacks = [];

  let player = null;
  let currentVideoId = '';
  let currentRate = 1.0;
  let loopRange = null; // { start, end } | null
  let pollTimer = null;
  let onTimeCallback = null;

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
      if (!player || typeof player.getCurrentTime !== 'function') return;
      if (typeof player.getPlayerState === 'function' && player.getPlayerState() !== 1) return;
      const t = player.getCurrentTime();
      if (loopRange && loopRange.end > loopRange.start && t >= loopRange.end) {
        player.seekTo(loopRange.start, true);
        return;
      }
      if (typeof onTimeCallback === 'function') {
        onTimeCallback(t);
      }
    }, 250);
  }

  function destroy() {
    stopPolling();
    loopRange = null;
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

      if (player && currentVideoId === videoId) {
        try { player.setPlaybackRate(currentRate); } catch (_) {}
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
            try { e.target.setPlaybackRate(currentRate); } catch (_) {}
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

  function seekTo(sec, autoPlay) {
    if (!player || typeof player.seekTo !== 'function') return false;
    player.seekTo(Math.max(0, Number(sec) || 0), true);
    if (autoPlay !== false && typeof player.playVideo === 'function') {
      player.playVideo();
    }
    return true;
  }

  function setRate(rate) {
    currentRate = Number(rate) || 1.0;
    if (player && typeof player.setPlaybackRate === 'function') {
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
    return Boolean(player && currentVideoId);
  }

  /* ------------------------------------------------------------------------
     Web Speech API 日語朗讀（單句歌詞／單字／例句隨時可點聽）
     ------------------------------------------------------------------------ */
  function speakJa(text, rateOverride) {
    if (!text || !global.speechSynthesis) return false;
    try {
      global.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = 'ja-JP';
      utter.rate = Number(rateOverride || currentRate || 1.0);
      const voices = global.speechSynthesis.getVoices ? global.speechSynthesis.getVoices() : [];
      const jaVoice = voices.find(function (v) { return v.lang && v.lang.toLowerCase().indexOf('ja') === 0; });
      if (jaVoice) utter.voice = jaVoice;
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
    setRate: setRate,
    getRate: getRate,
    setLoopRange: setLoopRange,
    hasActiveVideo: hasActiveVideo,
    speakJa: speakJa
  };
})(window);

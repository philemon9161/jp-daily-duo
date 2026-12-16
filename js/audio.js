/* ==========================================================================
   日々日本語 v3 — Hybrid Japanese Audio & Shadowing Engine (window.JP_AUDIO)
   - MP3-first (edge-tts Nanami/Keita) + seamless Web Speech API fallback
   - Pitch-preserving speed control (0.7x / 0.85x / 1.0x / 1.15x)
   - Shadowing sequence playback with automatic repeat pause countdown & A-B loop
   ========================================================================== */
(function (global) {
  "use strict";

  var ALLOWED_RATES = [0.7, 0.85, 1.0, 1.15];
  var RATE_KEY = "jp_daily:v3:speech_rate";

  var currentRate = readRate();
  var activeAudio = null;
  var playbackToken = 0;
  var currentId = null;
  var isPlaying = false;
  var isShadowPause = false;
  var sequenceActive = false;
  var pauseTimer = null;
  var pauseInterval = null;
  var selectedVoice = null;
  var listeners = [];

  function readRate() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(RATE_KEY);
      if (raw !== null) {
        var val = parseFloat(raw);
        if (ALLOWED_RATES.indexOf(val) !== -1) return val;
      }
    } catch (_e) {}
    return 1.0;
  }

  function notify() {
    var snap = getState();
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](snap);
      } catch (_e) {}
    }
  }

  function refreshVoices() {
    try {
      if (!global.speechSynthesis || typeof global.speechSynthesis.getVoices !== "function") return;
      var voices = global.speechSynthesis.getVoices() || [];
      var ja = voices.filter(function (v) {
        return v && v.lang && v.lang.toLowerCase().indexOf("ja") === 0;
      });
      if (ja.length > 0) {
        selectedVoice =
          ja.find(function (v) { return /nanami|kyoko|google|natural|haruka/i.test(v.name || ""); }) || ja[0];
      }
    } catch (_e) {}
  }

  if (global.speechSynthesis) {
    refreshVoices();
    try {
      global.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
    } catch (_e) {
      global.speechSynthesis.onvoiceschanged = refreshVoices;
    }
  }

  function clearPauseTimers() {
    if (pauseTimer) {
      clearTimeout(pauseTimer);
      pauseTimer = null;
    }
    if (pauseInterval) {
      clearInterval(pauseInterval);
      pauseInterval = null;
    }
    isShadowPause = false;
  }

  function stop() {
    playbackToken++;
    clearPauseTimers();
    sequenceActive = false;
    if (activeAudio) {
      try {
        activeAudio.onended = null;
        activeAudio.onerror = null;
        activeAudio.pause();
        activeAudio.currentTime = 0;
      } catch (_e) {}
      activeAudio = null;
    }
    try {
      if (global.speechSynthesis && typeof global.speechSynthesis.cancel === "function") {
        global.speechSynthesis.cancel();
      }
    } catch (_e) {}
    isPlaying = false;
    currentId = null;
    notify();
  }

  function setRate(rate) {
    var parsed = parseFloat(rate);
    if (ALLOWED_RATES.indexOf(parsed) === -1) return currentRate;
    currentRate = parsed;
    try {
      if (global.localStorage) global.localStorage.setItem(RATE_KEY, String(parsed));
    } catch (_e) {}
    if (activeAudio) {
      try {
        activeAudio.playbackRate = currentRate;
      } catch (_e) {}
    }
    notify();
    return currentRate;
  }

  function cycleRate() {
    var idx = ALLOWED_RATES.indexOf(currentRate);
    var next = ALLOWED_RATES[(idx + 1) % ALLOWED_RATES.length];
    return setRate(next);
  }

  function speakWebSpeech(text, rate, token, onDone) {
    var startedAt = Date.now();
    try {
      if (!global.speechSynthesis || typeof global.SpeechSynthesisUtterance !== "function") {
        if (token === playbackToken) {
          isPlaying = false;
          currentId = null;
          notify();
          if (onDone) onDone(1500);
        }
        return;
      }
      refreshVoices();
      global.speechSynthesis.cancel();
      var utter = new global.SpeechSynthesisUtterance(text);
      utter.lang = "ja-JP";
      utter.rate = rate;
      if (selectedVoice) utter.voice = selectedVoice;

      isPlaying = true;
      notify();

      var finish = function () {
        if (token !== playbackToken) return;
        isPlaying = false;
        currentId = null;
        notify();
        if (onDone) onDone(Math.max(1200, Date.now() - startedAt));
      };
      utter.onend = finish;
      utter.onerror = finish;
      global.speechSynthesis.speak(utter);
    } catch (_e) {
      if (token === playbackToken) {
        isPlaying = false;
        currentId = null;
        notify();
        if (onDone) onDone(1500);
      }
    }
  }

  function playSingleInternal(opts, token, onDone) {
    var audioPath = opts.audioPath || "";
    var text = opts.text || "";
    var rate = typeof opts.rate === "number" ? opts.rate : currentRate;
    currentId = opts.id || null;

    if (!audioPath) {
      if (text) speakWebSpeech(text, rate, token, onDone);
      else if (onDone) onDone(1000);
      return;
    }

    var startedAt = Date.now();
    try {
      var audio = new Audio(audioPath);
      audio.preload = "auto";
      audio.playbackRate = rate;
      if ("preservesPitch" in audio) audio.preservesPitch = true;
      if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
      if ("mozPreservesPitch" in audio) audio.mozPreservesPitch = true;
      activeAudio = audio;

      var fellBack = false;
      var fallback = function () {
        if (fellBack || token !== playbackToken) return;
        fellBack = true;
        activeAudio = null;
        if (text) {
          speakWebSpeech(text, rate, token, onDone);
        } else {
          isPlaying = false;
          currentId = null;
          notify();
          if (onDone) onDone(1200);
        }
      };

      audio.onended = function () {
        if (token !== playbackToken) return;
        var durMs = (audio.duration && isFinite(audio.duration))
          ? Math.round((audio.duration * 1000) / rate)
          : Math.max(1200, Date.now() - startedAt);
        activeAudio = null;
        isPlaying = false;
        currentId = null;
        notify();
        if (onDone) onDone(durMs);
      };
      audio.onerror = fallback;

      isPlaying = true;
      notify();

      var p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(fallback);
      }
    } catch (_e) {
      if (text) speakWebSpeech(text, rate, token, onDone);
      else if (onDone) onDone(1200);
    }
  }

  function play(opts) {
    opts = opts || {};
    stop();
    var token = playbackToken;
    playSingleInternal(opts, token, function (durMs) {
      if (typeof opts.onDone === "function") opts.onDone(durMs);
    });
  }

  function playPromise(opts) {
    return new Promise(function (resolve) {
      play(Object.assign({}, opts, {
        onDone: function (durMs) {
          resolve(durMs);
        }
      }));
    });
  }

  function playSequence(items, opts) {
    opts = opts || {};
    if (!Array.isArray(items) || !items.length) return;
    stop();
    var token = playbackToken;
    sequenceActive = true;

    var shadowing = Boolean(opts.shadowing);
    var pauseRatio = typeof opts.pauseRatio === "number" ? opts.pauseRatio : 1.3;
    var minPauseMs = typeof opts.minPauseMs === "number" ? opts.minPauseMs : 2200;
    var gapMs = typeof opts.gapMs === "number" ? opts.gapMs : 450;
    var loopSingle = Boolean(opts.loopSingle);
    var idx = typeof opts.startIndex === "number" ? opts.startIndex : 0;

    function nextStep() {
      if (token !== playbackToken || !sequenceActive) return;
      if (idx >= items.length) {
        sequenceActive = false;
        isPlaying = false;
        currentId = null;
        notify();
        if (typeof opts.onComplete === "function") opts.onComplete();
        return;
      }

      var item = items[idx];
      if (typeof opts.onItemStart === "function") opts.onItemStart(item, idx);

      var playItem = typeof opts.rate === "number"
        ? Object.assign({}, item, { rate: opts.rate })
        : item;

      playSingleInternal(playItem, token, function (durMs) {
        if (token !== playbackToken || !sequenceActive) return;
        var waitMs = shadowing ? Math.max(minPauseMs, Math.round(durMs * pauseRatio)) : gapMs;

        if (shadowing) {
          isShadowPause = true;
          notify();
          var pauseStart = Date.now();
          if (typeof opts.onPauseTick === "function") {
            opts.onPauseTick(item, 0, waitMs);
          }
          pauseInterval = setInterval(function () {
            if (token !== playbackToken) {
              clearPauseTimers();
              return;
            }
            var elapsed = Date.now() - pauseStart;
            var pct = Math.min(1, elapsed / waitMs);
            if (typeof opts.onPauseTick === "function") {
              opts.onPauseTick(item, pct, Math.max(0, waitMs - elapsed));
            }
          }, 100);
        }

        pauseTimer = setTimeout(function () {
          clearPauseTimers();
          if (token !== playbackToken || !sequenceActive) return;
          if (typeof opts.onPauseEnd === "function") opts.onPauseEnd(item);
          if (!loopSingle) idx++;
          nextStep();
        }, waitMs);
      });
    }

    nextStep();
  }

  function getState() {
    return {
      isPlaying: isPlaying,
      isShadowPause: isShadowPause,
      sequenceActive: sequenceActive,
      currentId: currentId,
      rate: currentRate,
      allowedRates: ALLOWED_RATES.slice()
    };
  }

  function subscribe(fn) {
    if (typeof fn === "function") listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn; });
    };
  }

  global.JP_AUDIO = {
    play: play,
    playPromise: playPromise,
    playSequence: playSequence,
    stop: stop,
    setRate: setRate,
    cycleRate: cycleRate,
    getState: getState,
    subscribe: subscribe
  };
})(window);

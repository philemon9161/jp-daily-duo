/* ==========================================================================
   jp_daily_duo — Hybrid Japanese Audio Engine (window.JP_V2_AUDIO)
   MP3-first (edge-tts Nanami/Keita) + automatic Web Speech API fallback
   Supports 0.7x / 0.85x / 1.0x / 1.15x with pitch preservation + Web Audio SFX
   ========================================================================== */
(function (global) {
  "use strict";

  var ALLOWED_RATES = [0.7, 0.85, 1.0, 1.15];
  var RATE_KEY = "jp_daily_duo:speech_rate";
  var SFX_KEY = "jp_daily_duo:sfx_enabled";

  var currentRate = readRate();
  var sfxEnabled = readSfx();
  var activeAudio = null;
  var playbackToken = 0;
  var currentId = null;
  var isPlaying = false;
  var activeEngine = "idle"; // "mp3" | "speech" | "idle"
  var listeners = [];
  var selectedVoice = null;
  var audioCtx = null;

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

  function readSfx() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(SFX_KEY);
      if (raw === "0") return false;
    } catch (_e) {}
    return true;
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
        // Prefer Google / Microsoft / Kyoko / Nanami natural Japanese voices
        selectedVoice =
          ja.find(function (v) { return /nanami|kyoko|google|natural/i.test(v.name || ""); }) || ja[0];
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

  function stop() {
    playbackToken++;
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
    activeEngine = "idle";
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

  function setSfxEnabled(flag) {
    sfxEnabled = Boolean(flag);
    try {
      if (global.localStorage) global.localStorage.setItem(SFX_KEY, sfxEnabled ? "1" : "0");
    } catch (_e) {}
    notify();
    return sfxEnabled;
  }

  function speakWebSpeech(text, rate, token, onDone) {
    try {
      if (!global.speechSynthesis || typeof global.SpeechSynthesisUtterance !== "function") {
        if (token === playbackToken) {
          isPlaying = false;
          currentId = null;
          activeEngine = "idle";
          notify();
          if (onDone) onDone();
        }
        return;
      }
      refreshVoices();
      global.speechSynthesis.cancel();
      var utter = new global.SpeechSynthesisUtterance(text);
      utter.lang = "ja-JP";
      utter.rate = rate;
      if (selectedVoice) utter.voice = selectedVoice;

      activeEngine = "speech";
      isPlaying = true;
      notify();

      utter.onend = function () {
        if (token !== playbackToken) return;
        isPlaying = false;
        currentId = null;
        activeEngine = "idle";
        notify();
        if (onDone) onDone();
      };
      utter.onerror = function () {
        if (token !== playbackToken) return;
        isPlaying = false;
        currentId = null;
        activeEngine = "idle";
        notify();
        if (onDone) onDone();
      };
      global.speechSynthesis.speak(utter);
    } catch (_e) {
      if (token === playbackToken) {
        isPlaying = false;
        currentId = null;
        activeEngine = "idle";
        notify();
        if (onDone) onDone();
      }
    }
  }

  function play(opts) {
    opts = opts || {};
    var audioPath = opts.audioPath || "";
    var text = opts.text || "";
    var rate = typeof opts.rate === "number" ? opts.rate : currentRate;
    var itemId = opts.id || null;
    var onDone = typeof opts.onDone === "function" ? opts.onDone : null;

    stop();
    var token = playbackToken;
    currentId = itemId;

    if (!audioPath) {
      if (text) speakWebSpeech(text, rate, token, onDone);
      else if (onDone) onDone();
      return;
    }

    try {
      var audio = new Audio(audioPath);
      audio.preload = "auto";
      audio.playbackRate = rate;
      if ("preservesPitch" in audio) audio.preservesPitch = true;
      if ("webkitPreservesPitch" in audio) audio.webkitPreservesPitch = true;
      if ("mozPreservesPitch" in audio) audio.mozPreservesPitch = true;

      activeAudio = audio;
      activeEngine = "mp3";
      isPlaying = true;
      notify();

      var fellBack = false;
      function fallbackToSpeech() {
        if (fellBack || token !== playbackToken) return;
        fellBack = true;
        activeAudio = null;
        if (text) {
          speakWebSpeech(text, rate, token, onDone);
        } else {
          isPlaying = false;
          currentId = null;
          activeEngine = "idle";
          notify();
          if (onDone) onDone();
        }
      }

      audio.onended = function () {
        if (token !== playbackToken) return;
        activeAudio = null;
        isPlaying = false;
        currentId = null;
        activeEngine = "idle";
        notify();
        if (onDone) onDone();
      };

      audio.onerror = fallbackToSpeech;

      var promise = audio.play();
      if (promise && typeof promise.catch === "function") {
        promise.catch(fallbackToSpeech);
      }
    } catch (_e) {
      if (text) speakWebSpeech(text, rate, token, onDone);
      else if (onDone) onDone();
    }
  }

  function playSequence(items, opts) {
    opts = opts || {};
    if (!Array.isArray(items) || items.length === 0) return;
    stop();
    var seqToken = playbackToken;
    var idx = 0;

    function next() {
      if (seqToken !== playbackToken || idx >= items.length) {
        if (typeof opts.onComplete === "function") opts.onComplete();
        return;
      }
      var item = items[idx++];
      if (typeof opts.onStep === "function") opts.onStep(item, idx - 1);
      play({
        audioPath: item.audioPath,
        text: item.text,
        id: item.id,
        rate: typeof opts.rate === "number" ? opts.rate : currentRate,
        onDone: function () {
          // Restore outer sequence token check by chaining directly
          setTimeout(function () {
            if (idx < items.length && isPlaying === false) {
              // Start next item
              next();
            } else if (idx >= items.length && typeof opts.onComplete === "function") {
              opts.onComplete();
            }
          }, 260);
        }
      });
      // Keep seqToken synchronized with play()'s incremented token
      seqToken = playbackToken;
    }

    next();
  }

  // Lightweight synthesized Duolingo-style feedback chimes (no external audio assets needed)
  function playSfx(kind) {
    if (!sfxEnabled) return;
    try {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();

      var now = audioCtx.currentTime;
      function tone(freq, startOffset, duration, type, gainPeak) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(gainPeak || 0.12, now + startOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      }

      if (kind === "correct") {
        tone(523.25, 0, 0.13, "triangle", 0.14); // C5
        tone(659.25, 0.09, 0.2, "triangle", 0.16); // E5
      } else if (kind === "wrong") {
        tone(220, 0, 0.16, "sawtooth", 0.08);
        tone(174.6, 0.11, 0.22, "sawtooth", 0.08);
      } else if (kind === "complete") {
        tone(523.25, 0, 0.14, "triangle", 0.14);
        tone(659.25, 0.1, 0.14, "triangle", 0.14);
        tone(783.99, 0.2, 0.16, "triangle", 0.15);
        tone(1046.5, 0.32, 0.32, "triangle", 0.18);
      } else if (kind === "tap") {
        tone(440, 0, 0.05, "sine", 0.06);
      }
    } catch (_e) {}
  }

  function getState() {
    return {
      isPlaying: isPlaying,
      currentId: currentId,
      engine: activeEngine,
      rate: currentRate,
      sfxEnabled: sfxEnabled
    };
  }

  function onStateChange(fn) {
    if (typeof fn === "function") listeners.push(fn);
  }

  global.addEventListener("beforeunload", stop);

  global.JP_V2_AUDIO = {
    ALLOWED_RATES: ALLOWED_RATES.slice(),
    getRate: function () { return currentRate; },
    setRate: setRate,
    isSfxEnabled: function () { return sfxEnabled; },
    setSfxEnabled: setSfxEnabled,
    getState: getState,
    play: play,
    playSequence: playSequence,
    stop: stop,
    playSfx: playSfx,
    onStateChange: onStateChange
  };
})(window);

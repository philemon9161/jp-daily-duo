/* ==========================================================================
   日々日本語・五十音道場 — Hybrid MP3 + Micro-SFX Engine (window.KANA_AUDIO)
   - MP3-first (edge-tts NanamiNeural / future KeitaNeural) with in-memory cache
   - Seamless Web Speech API fallback
   - Shares speech rate key with main app (0.7x / 0.85x / 1.0x / 1.15x)
   - Pure Web Audio API synthesized koto/marimba micro-SFX
   ========================================================================== */
(function (global) {
  "use strict";

  var ALLOWED_RATES = [0.7, 0.85, 1.0, 1.15];
  var RATE_KEY = "jp_daily:v3:speech_rate";
  var SFX_KEY = "jp_daily:kana:v1:sfx_enabled";
  var VOICE_KEY = "jp_daily:kana:v1:voice";

  var currentRate = readRate();
  var sfxEnabled = readSfx();
  var currentVoice = readVoice();
  var selectedWebVoice = null;
  var activeAudio = null;
  var audioCache = {};
  var audioCtx = null;

  function getManifest() {
    return global.KANA_AUDIO_MANIFEST || null;
  }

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

  function readVoice() {
    var m = getManifest();
    var fallback = (m && m.defaultVoice) ? m.defaultVoice : "nanami";
    try {
      var raw = global.localStorage && global.localStorage.getItem(VOICE_KEY);
      if (raw && m && Array.isArray(m.voices)) {
        for (var i = 0; i < m.voices.length; i++) {
          if (m.voices[i].id === raw) return raw;
        }
      }
    } catch (_e) {}
    return fallback;
  }

  function refreshWebVoices() {
    try {
      if (!global.speechSynthesis || typeof global.speechSynthesis.getVoices !== "function") return;
      var voices = global.speechSynthesis.getVoices() || [];
      var ja = voices.filter(function (v) {
        return v && v.lang && v.lang.toLowerCase().indexOf("ja") === 0;
      });
      if (ja.length > 0) {
        selectedWebVoice =
          ja.find(function (v) {
            return /nanami|kyoko|google|natural|haruka|o-ren/i.test(v.name || "");
          }) || ja[0];
      }
    } catch (_e) {}
  }

  if (global.speechSynthesis) {
    refreshWebVoices();
    try {
      global.speechSynthesis.addEventListener("voiceschanged", refreshWebVoices);
    } catch (_e) {
      global.speechSynthesis.onvoiceschanged = refreshWebVoices;
    }
  }

  function stopPlayback() {
    if (activeAudio) {
      try {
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
  }

  function speakWebFallback(text, rate) {
    try {
      if (!global.speechSynthesis || typeof global.SpeechSynthesisUtterance !== "function") return;
      global.speechSynthesis.cancel();
      var utter = new global.SpeechSynthesisUtterance(String(text));
      utter.lang = "ja-JP";
      utter.rate = rate || currentRate;
      if (selectedWebVoice) utter.voice = selectedWebVoice;
      global.speechSynthesis.speak(utter);
    } catch (_e) {}
  }

  function resolveMp3Url(text) {
    var m = getManifest();
    if (!m || !m.files) return null;
    var fname = m.files[text];
    if (!fname) return null;
    var base = m.basePath || "audio";
    var voice = currentVoice || m.defaultVoice || "nanami";
    return base + "/" + voice + "/" + fname + "?v=3";
  }

  function preload(textList) {
    if (!Array.isArray(textList) || typeof global.Audio !== "function") return;
    for (var i = 0; i < textList.length; i++) {
      var url = resolveMp3Url(String(textList[i] || ""));
      if (!url || audioCache[url]) continue;
      try {
        var el = new global.Audio(url);
        el.preload = "auto";
        el.load();
        audioCache[url] = el;
      } catch (_e) {}
    }
  }

  function speak(text, opts) {
    if (!text) return;
    var str = String(text);
    var rate = (opts && opts.rate) ? opts.rate : currentRate;
    stopPlayback();

    var url = resolveMp3Url(str);
    if (url && typeof global.Audio === "function") {
      try {
        var el = audioCache[url];
        if (!el) {
          el = new global.Audio(url);
          el.preload = "auto";
          audioCache[url] = el;
        }
        el.currentTime = 0;
        el.playbackRate = rate;
        if ("preservesPitch" in el) el.preservesPitch = true;
        if ("webkitPreservesPitch" in el) el.webkitPreservesPitch = true;
        activeAudio = el;

        var playPromise = el.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(function () {
            speakWebFallback(str, rate);
          });
        }
        return;
      } catch (_e) {
        // fall through to Web Speech API
      }
    }

    speakWebFallback(str, rate);
  }

  function getRate() {
    return currentRate;
  }

  function cycleRate() {
    var idx = ALLOWED_RATES.indexOf(currentRate);
    var next = ALLOWED_RATES[(idx + 1) % ALLOWED_RATES.length];
    currentRate = next;
    try {
      if (global.localStorage) global.localStorage.setItem(RATE_KEY, String(next));
    } catch (_e) {}
    if (activeAudio) {
      try { activeAudio.playbackRate = currentRate; } catch (_e) {}
    }
    return currentRate;
  }

  function getVoices() {
    var m = getManifest();
    return (m && Array.isArray(m.voices)) ? m.voices : [];
  }

  function getVoice() {
    return currentVoice;
  }

  function cycleVoice() {
    var voices = getVoices();
    if (voices.length <= 1) return currentVoice;
    var idx = 0;
    for (var i = 0; i < voices.length; i++) {
      if (voices[i].id === currentVoice) {
        idx = i;
        break;
      }
    }
    currentVoice = voices[(idx + 1) % voices.length].id;
    try {
      if (global.localStorage) global.localStorage.setItem(VOICE_KEY, currentVoice);
    } catch (_e) {}
    return currentVoice;
  }

  function isSfxEnabled() {
    return sfxEnabled;
  }

  function toggleSfx() {
    sfxEnabled = !sfxEnabled;
    try {
      if (global.localStorage) global.localStorage.setItem(SFX_KEY, sfxEnabled ? "1" : "0");
    } catch (_e) {}
    if (sfxEnabled) sfxClick();
    return sfxEnabled;
  }

  function ensureCtx() {
    if (!sfxEnabled) return null;
    try {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      return audioCtx;
    } catch (_e) {
      return null;
    }
  }

  function playTone(freq, duration, type, volume, delay) {
    var ctx = ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume || 0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function sfxClick() {
    playTone(540, 0.06, "triangle", 0.06, 0);
  }

  function sfxCorrect(combo) {
    var step = Math.min(Math.max((combo || 1) - 1, 0), 8);
    var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    var base = scale[step];
    playTone(base, 0.14, "triangle", 0.11, 0);
    playTone(base * 1.25, 0.18, "sine", 0.09, 0.055);
  }

  function sfxWrong() {
    playTone(210, 0.12, "triangle", 0.1, 0);
    playTone(165, 0.16, "sine", 0.09, 0.06);
  }

  function sfxStamp() {
    playTone(140, 0.12, "sine", 0.15, 0);
    playTone(523.25, 0.14, "triangle", 0.1, 0.05);
    playTone(659.25, 0.14, "triangle", 0.1, 0.13);
    playTone(783.99, 0.18, "triangle", 0.11, 0.21);
    playTone(1046.5, 0.32, "sine", 0.12, 0.30);
  }

  global.KANA_AUDIO = {
    speak: speak,
    stop: stopPlayback,
    preload: preload,
    getRate: getRate,
    cycleRate: cycleRate,
    getVoices: getVoices,
    getVoice: getVoice,
    cycleVoice: cycleVoice,
    isSfxEnabled: isSfxEnabled,
    toggleSfx: toggleSfx,
    sfxClick: sfxClick,
    sfxCorrect: sfxCorrect,
    sfxWrong: sfxWrong,
    sfxStamp: sfxStamp
  };
})(window);

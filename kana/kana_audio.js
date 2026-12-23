/* ==========================================================================
   日々日本語・五十音道場 — Audio & Micro-SFX Engine (window.KANA_AUDIO)
   - Japanese TTS via Web Speech API (shares speech rate key with main app)
   - Pure Web Audio API synthesized koto/marimba micro-SFX (zero external files)
   ========================================================================== */
(function (global) {
  "use strict";

  var ALLOWED_RATES = [0.7, 0.85, 1.0, 1.15];
  var RATE_KEY = "jp_daily:v3:speech_rate";
  var SFX_KEY = "jp_daily:kana:v1:sfx_enabled";

  var currentRate = readRate();
  var sfxEnabled = readSfx();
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

  function refreshVoices() {
    try {
      if (!global.speechSynthesis || typeof global.speechSynthesis.getVoices !== "function") return;
      var voices = global.speechSynthesis.getVoices() || [];
      var ja = voices.filter(function (v) {
        return v && v.lang && v.lang.toLowerCase().indexOf("ja") === 0;
      });
      if (ja.length > 0) {
        selectedVoice =
          ja.find(function (v) {
            return /nanami|kyoko|google|natural|haruka|o-ren/i.test(v.name || "");
          }) || ja[0];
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

  function speak(text, opts) {
    if (!text) return;
    // If main app JP_AUDIO is present and has speak, still keep standalone reliable TTS
    try {
      if (!global.speechSynthesis || typeof global.SpeechSynthesisUtterance !== "function") return;
      global.speechSynthesis.cancel();
      var utter = new global.SpeechSynthesisUtterance(String(text));
      utter.lang = "ja-JP";
      utter.rate = (opts && opts.rate) ? opts.rate : currentRate;
      if (selectedVoice) utter.voice = selectedVoice;
      global.speechSynthesis.speak(utter);
    } catch (_e) {}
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
    return currentRate;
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

  // Pleasant ascending Japanese pentatonic chime; pitches up with combo!
  function sfxCorrect(combo) {
    var step = Math.min(Math.max((combo || 1) - 1, 0), 8);
    var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    var base = scale[step];
    playTone(base, 0.14, "triangle", 0.11, 0);
    playTone(base * 1.25, 0.18, "sine", 0.09, 0.055);
  }

  // Gentle wooden knock for wrong answer
  function sfxWrong() {
    playTone(210, 0.12, "triangle", 0.1, 0);
    playTone(165, 0.16, "sine", 0.09, 0.06);
  }

  // Hanko stamp celebration fanfare
  function sfxStamp() {
    playTone(140, 0.12, "sine", 0.15, 0);
    playTone(523.25, 0.14, "triangle", 0.1, 0.05);
    playTone(659.25, 0.14, "triangle", 0.1, 0.13);
    playTone(783.99, 0.18, "triangle", 0.11, 0.21);
    playTone(1046.5, 0.32, "sine", 0.12, 0.30);
  }

  global.KANA_AUDIO = {
    speak: speak,
    getRate: getRate,
    cycleRate: cycleRate,
    isSfxEnabled: isSfxEnabled,
    toggleSfx: toggleSfx,
    sfxClick: sfxClick,
    sfxCorrect: sfxCorrect,
    sfxWrong: sfxWrong,
    sfxStamp: sfxStamp
  };
})(window);

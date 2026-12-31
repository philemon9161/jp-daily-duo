/* ==========================================================================
   日々日本語・歌謠日語 (songs_pitch_engine.js)
   可抽換式音高變調引擎（Modular Pitch-Shift Engine）：
   - 預設採用純 JS WSOLA（Waveform Similarity Overlap-Add，SoundTouch 同源演算法）
     實現「變調不變速」即時升降 KEY（-6 ～ +6 半音）與獨立倍速控制
   - 提供 registerAdapter / setActiveAdapter 介面，未來可無縫升級為
     WASM 引擎（如 Signalsmith Stretch / RubberBand）而免改播放器與 UI
   ========================================================================== */

(function (global) {
  'use strict';

  const MIN_SEMITONES = -6;
  const MAX_SEMITONES = 6;
  const adapters = {};
  let activeAdapterName = 'wsola-soundtouch';

  function clampSemitones(val) {
    const n = Math.round(Number(val) || 0);
    return Math.max(MIN_SEMITONES, Math.min(MAX_SEMITONES, n));
  }

  function clampTempo(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return 1.0;
    return Math.max(0.5, Math.min(2.0, n));
  }

  /* ------------------------------------------------------------------------
     預設引擎：WSOLA (SoundTouch-style) 即時立體聲變調不變速
     ------------------------------------------------------------------------ */
  function createWsolaSession(audioCtx, audioBuffer, opts) {
    const options = opts || {};
    const srcRate = audioBuffer.sampleRate;
    const outRate = audioCtx.sampleRate || srcRate;
    const srRatio = srcRate / outRate;
    const totalSamples = audioBuffer.length;
    const duration = audioBuffer.duration || (totalSamples / srcRate);
    const numChannels = audioBuffer.numberOfChannels || 1;
    const chL = audioBuffer.getChannelData(0);
    const chR = numChannels > 1 ? audioBuffer.getChannelData(1) : chL;

    // 預建單聲道陣列供 WSOLA 波形相似度相關性比對（極低 CPU 消耗）
    const mono = new Float32Array(totalSamples);
    if (numChannels > 1) {
      for (let i = 0; i < totalSamples; i++) {
        mono[i] = 0.5 * (chL[i] + chR[i]);
      }
    } else {
      mono.set(chL);
    }

    // 窗長約 48ms（強制偶數），50% 重疊（Hann 窗完美相加為 1.0，零振幅漣波）
    const rawWin = Math.round(outRate * 0.048);
    const winSize = Math.max(1024, rawWin & ~1);
    const hopOut = winSize >> 1;
    const seekWindow = Math.max(128, Math.round(srcRate * 0.014));

    const hannWin = new Float32Array(winSize);
    for (let i = 0; i < winSize; i++) {
      hannWin[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / winSize));
    }

    const overlapL = new Float32Array(hopOut);
    const overlapR = new Float32Array(hopOut);
    const refTail = new Float32Array(hopOut);

    const fifoCap = winSize * 4;
    const fifoL = new Float32Array(fifoCap);
    const fifoR = new Float32Array(fifoCap);
    let fifoRead = 0;
    let fifoWrite = 0;
    let fifoCount = 0;

    let semitones = clampSemitones(options.semitones || 0);
    let pitchRatio = Math.pow(2, semitones / 12);
    let tempo = clampTempo(options.tempo || 1.0);
    let inputPos = 0;
    let playing = false;
    let hasPrevGrain = false;
    let destroyed = false;
    let endedCallback = typeof options.onEnded === 'function' ? options.onEnded : null;
    let endNotified = false;

    const procBufSize = 2048;
    const scriptNode = audioCtx.createScriptProcessor(procBufSize, 0, 2);
    let isConnected = false;

    function sampleLinear(arr, pos) {
      if (pos < 0 || pos >= totalSamples - 1) {
        if (pos >= 0 && pos < totalSamples) return arr[pos | 0];
        return 0;
      }
      const idx = pos | 0;
      const frac = pos - idx;
      return arr[idx] + (arr[idx + 1] - arr[idx]) * frac;
    }

    function resetBuffers() {
      overlapL.fill(0);
      overlapR.fill(0);
      refTail.fill(0);
      fifoRead = 0;
      fifoWrite = 0;
      fifoCount = 0;
      hasPrevGrain = false;
    }

    function findBestOffset(targetPos, effPitch) {
      const minDelta = Math.max(-seekWindow, -Math.floor(targetPos));
      const maxSpan = winSize * effPitch;
      const maxDelta = Math.min(seekWindow, Math.floor(totalSamples - 2 - maxSpan - targetPos));
      if (maxDelta <= minDelta) return 0;

      const corrStride = 4; // 降採樣 4x 計算相關性，省 75% CPU 且準確度幾乎無損
      const corrLen = hopOut;

      function scoreDelta(delta) {
        const base = targetPos + delta;
        let dot = 0;
        let energy = 1e-9;
        for (let j = 0; j < corrLen; j += corrStride) {
          const p = base + j * effPitch;
          const idx = p | 0;
          const s = (idx >= 0 && idx < totalSamples) ? mono[idx] : 0;
          dot += refTail[j] * s;
          energy += s * s;
        }
        return dot / Math.sqrt(energy);
      }

      // 粗搜（步進 4 樣本）
      let bestDelta = 0;
      let bestScore = -1e9;
      for (let d = minDelta; d <= maxDelta; d += 4) {
        const sc = scoreDelta(d);
        if (sc > bestScore) {
          bestScore = sc;
          bestDelta = d;
        }
      }

      // 細搜（最佳點附近 ±3 樣本）
      const fineStart = Math.max(minDelta, bestDelta - 3);
      const fineEnd = Math.min(maxDelta, bestDelta + 3);
      for (let d = fineStart; d <= fineEnd; d++) {
        const sc = scoreDelta(d);
        if (sc > bestScore) {
          bestScore = sc;
          bestDelta = d;
        }
      }
      return bestDelta;
    }

    function synthesizeHop() {
      const effPitch = pitchRatio * srRatio;
      const effTempo = tempo * srRatio;

      if (inputPos >= totalSamples) {
        return false;
      }

      let actualPos = inputPos;
      if (hasPrevGrain) {
        const delta = findBestOffset(inputPos, effPitch);
        actualPos = Math.max(0, Math.min(totalSamples - 1, inputPos + delta));
      }

      // 前半窗：與前一個 grain 的尾端相加輸出
      for (let i = 0; i < hopOut; i++) {
        const pos = actualPos + i * effPitch;
        const w = hannWin[i];
        const sL = sampleLinear(chL, pos);
        const sR = sampleLinear(chR, pos);
        const outL = hasPrevGrain ? (overlapL[i] + sL * w) : (sL * w);
        const outR = hasPrevGrain ? (overlapR[i] + sR * w) : (sR * w);

        fifoL[fifoWrite] = outL;
        fifoR[fifoWrite] = outR;
        fifoWrite = (fifoWrite + 1) % fifoCap;
        fifoCount++;
      }

      // 後半窗：保存為下一次 overlap 尾端與相似度比對參考
      for (let i = 0; i < hopOut; i++) {
        const pos = actualPos + (hopOut + i) * effPitch;
        const w = hannWin[hopOut + i];
        const sL = sampleLinear(chL, pos);
        const sR = sampleLinear(chR, pos);
        overlapL[i] = sL * w;
        overlapR[i] = sR * w;
        refTail[i] = 0.5 * (sL + sR);
      }

      hasPrevGrain = true;
      inputPos += effTempo * hopOut;
      return true;
    }

    scriptNode.onaudioprocess = function (ev) {
      const outL = ev.outputBuffer.getChannelData(0);
      const outR = ev.outputBuffer.getChannelData(1);
      const frames = outL.length;

      if (!playing || destroyed) {
        outL.fill(0);
        outR.fill(0);
        return;
      }

      while (fifoCount < frames) {
        if (!synthesizeHop()) break;
      }

      const toCopy = Math.min(frames, fifoCount);
      for (let i = 0; i < toCopy; i++) {
        outL[i] = fifoL[fifoRead];
        outR[i] = fifoR[fifoRead];
        fifoRead = (fifoRead + 1) % fifoCap;
      }
      fifoCount -= toCopy;

      if (toCopy < frames) {
        for (let i = toCopy; i < frames; i++) {
          outL[i] = 0;
          outR[i] = 0;
        }
        if (inputPos >= totalSamples && !endNotified) {
          endNotified = true;
          playing = false;
          setTimeout(function () {
            disconnectNode();
            if (typeof endedCallback === 'function') {
              try { endedCallback(); } catch (_) {}
            }
          }, 0);
        }
      }
    };

    function connectNode() {
      if (!isConnected && !destroyed) {
        try {
          scriptNode.connect(audioCtx.destination);
          isConnected = true;
        } catch (_) {}
      }
    }

    function disconnectNode() {
      if (isConnected) {
        try { scriptNode.disconnect(); } catch (_) {}
        isConnected = false;
      }
    }

    function seek(sec) {
      const clamped = Math.max(0, Math.min(duration, Number(sec) || 0));
      inputPos = clamped * srcRate;
      endNotified = false;
      resetBuffers();
    }

    function play(fromSec) {
      if (destroyed) return;
      if (typeof fromSec === 'number' && Number.isFinite(fromSec)) {
        seek(fromSec);
      } else if (inputPos >= totalSamples) {
        seek(0);
      }
      endNotified = false;
      playing = true;
      connectNode();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        try { audioCtx.resume(); } catch (_) {}
      }
    }

    function pause() {
      playing = false;
      disconnectNode();
    }

    function setSemitones(val) {
      semitones = clampSemitones(val);
      pitchRatio = Math.pow(2, semitones / 12);
    }

    function setTempo(val) {
      tempo = clampTempo(val);
    }

    function getCurrentTime() {
      const bufferedOutSec = fifoCount / outRate;
      const t = (inputPos / srcRate) - bufferedOutSec * tempo;
      return Math.max(0, Math.min(duration, t));
    }

    function destroy() {
      destroyed = true;
      playing = false;
      disconnectNode();
      try { scriptNode.onaudioprocess = null; } catch (_) {}
      resetBuffers();
    }

    return {
      adapterName: 'wsola-soundtouch',
      setSemitones: setSemitones,
      getSemitones: function () { return semitones; },
      setTempo: setTempo,
      getTempo: function () { return tempo; },
      play: play,
      pause: pause,
      seek: seek,
      getCurrentTime: getCurrentTime,
      getDuration: function () { return duration; },
      isPlaying: function () { return playing && !destroyed; },
      onEnded: function (cb) { endedCallback = typeof cb === 'function' ? cb : null; },
      destroy: destroy
    };
  }

  function registerAdapter(name, factoryFn) {
    if (!name || typeof factoryFn !== 'function') return false;
    adapters[String(name)] = factoryFn;
    return true;
  }

  function setActiveAdapter(name) {
    if (adapters[name]) {
      activeAdapterName = name;
      return true;
    }
    return false;
  }

  function getActiveAdapterName() {
    return activeAdapterName;
  }

  function listAdapters() {
    return Object.keys(adapters);
  }

  function createSession(audioCtx, audioBuffer, opts) {
    const factory = adapters[activeAdapterName] || adapters['wsola-soundtouch'];
    return factory(audioCtx, audioBuffer, opts);
  }

  registerAdapter('wsola-soundtouch', createWsolaSession);

  global.SongsPitchEngine = {
    MIN_SEMITONES: MIN_SEMITONES,
    MAX_SEMITONES: MAX_SEMITONES,
    clampSemitones: clampSemitones,
    registerAdapter: registerAdapter,
    setActiveAdapter: setActiveAdapter,
    getActiveAdapterName: getActiveAdapterName,
    listAdapters: listAdapters,
    createSession: createSession
  };
})(window);

/* ==========================================================================
   日々日本語 v3 — Local Microphone Recorder & Native Comparison (window.JP_RECORDER)
   100% in-browser memory (MediaRecorder + ObjectURL). Never uploads audio.
   ========================================================================== */
(function (global) {
  "use strict";

  var slots = {}; // { itemId: { url, mimeType, createdAt } }
  var mediaRecorder = null;
  var activeStream = null;
  var activeRecordingId = null;
  var chunks = [];
  var playbackAudio = null;
  var compareToken = 0;
  var listeners = [];

  function isSupported() {
    return Boolean(
      global.navigator &&
      global.navigator.mediaDevices &&
      typeof global.navigator.mediaDevices.getUserMedia === "function" &&
      typeof global.MediaRecorder === "function"
    );
  }

  function notify() {
    var snap = getState();
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](snap);
      } catch (_e) {}
    }
  }

  function stopPlayback() {
    compareToken++;
    if (playbackAudio) {
      try {
        playbackAudio.onended = null;
        playbackAudio.pause();
        playbackAudio.currentTime = 0;
      } catch (_e) {}
      playbackAudio = null;
    }
  }

  function releaseStream() {
    if (activeStream) {
      try {
        activeStream.getTracks().forEach(function (t) { t.stop(); });
      } catch (_e) {}
      activeStream = null;
    }
  }

  function startRecording(itemId) {
    if (!isSupported()) {
      return Promise.reject(new Error("此瀏覽器或非 HTTPS/localhost 環境不支援麥克風錄音。"));
    }
    if (global.JP_AUDIO) global.JP_AUDIO.stop();
    stopPlayback();

    if (activeRecordingId) {
      stopRecording();
    }

    return global.navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      activeStream = stream;
      chunks = [];
      activeRecordingId = itemId;

      var mimeType = "";
      var candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      if (typeof global.MediaRecorder.isTypeSupported === "function") {
        for (var i = 0; i < candidates.length; i++) {
          if (global.MediaRecorder.isTypeSupported(candidates[i])) {
            mimeType = candidates[i];
            break;
          }
        }
      }

      mediaRecorder = mimeType ? new global.MediaRecorder(stream, { mimeType: mimeType }) : new global.MediaRecorder(stream);

      mediaRecorder.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      mediaRecorder.onstop = function () {
        var finishedId = activeRecordingId;
        activeRecordingId = null;
        if (chunks.length > 0 && finishedId) {
          var blob = new Blob(chunks, { type: mimeType || "audio/webm" });
          if (slots[finishedId] && slots[finishedId].url) {
            try { URL.revokeObjectURL(slots[finishedId].url); } catch (_e) {}
          }
          slots[finishedId] = {
            url: URL.createObjectURL(blob),
            mimeType: blob.type,
            createdAt: Date.now()
          };
        }
        chunks = [];
        releaseStream();
        mediaRecorder = null;
        notify();
      };

      mediaRecorder.start();
      notify();
      return true;
    }).catch(function (err) {
      activeRecordingId = null;
      releaseStream();
      notify();
      var msg = (err && err.name === "NotAllowedError")
        ? "未取得麥克風權限，請於瀏覽器網址列允許麥克風後再試。"
        : "無法啟動麥克風錄音（需在 localhost 或 HTTPS 頁面下使用）。";
      throw new Error(msg);
    });
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try {
        mediaRecorder.stop();
      } catch (_e) {
        activeRecordingId = null;
        releaseStream();
        mediaRecorder = null;
        notify();
      }
    }
  }

  function hasRecording(itemId) {
    return Boolean(slots[itemId] && slots[itemId].url);
  }

  function playRecording(itemId) {
    return new Promise(function (resolve) {
      if (!hasRecording(itemId)) {
        resolve(false);
        return;
      }
      if (global.JP_AUDIO) global.JP_AUDIO.stop();
      stopPlayback();
      var audio = new Audio(slots[itemId].url);
      playbackAudio = audio;
      audio.onended = function () {
        playbackAudio = null;
        notify();
        resolve(true);
      };
      audio.onerror = function () {
        playbackAudio = null;
        notify();
        resolve(false);
      };
      notify();
      var p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(function () {
          playbackAudio = null;
          notify();
          resolve(false);
        });
      }
    });
  }

  function compareWithNative(itemId, nativeAudioOpts, onPhaseChange) {
    if (!hasRecording(itemId)) return Promise.resolve(false);
    stopPlayback();
    if (global.JP_AUDIO) global.JP_AUDIO.stop();
    var token = ++compareToken;

    if (typeof onPhaseChange === "function") onPhaseChange("native");
    var playNative = global.JP_AUDIO
      ? global.JP_AUDIO.playPromise(nativeAudioOpts)
      : Promise.resolve();

    return playNative.then(function () {
      if (token !== compareToken) return false;
      return new Promise(function (resolve) {
        setTimeout(function () {
          if (token !== compareToken) {
            resolve(false);
            return;
          }
          if (typeof onPhaseChange === "function") onPhaseChange("user");
          var audio = new Audio(slots[itemId].url);
          playbackAudio = audio;
          audio.onended = function () {
            playbackAudio = null;
            if (typeof onPhaseChange === "function") onPhaseChange("done");
            notify();
            resolve(true);
          };
          audio.onerror = function () {
            playbackAudio = null;
            if (typeof onPhaseChange === "function") onPhaseChange("done");
            notify();
            resolve(false);
          };
          notify();
          var p = audio.play();
          if (p && typeof p.catch === "function") {
            p.catch(function () {
              playbackAudio = null;
              if (typeof onPhaseChange === "function") onPhaseChange("done");
              notify();
              resolve(false);
            });
          }
        }, 380);
      });
    });
  }

  function clearAll() {
    stopRecording();
    stopPlayback();
    Object.keys(slots).forEach(function (k) {
      if (slots[k] && slots[k].url) {
        try { URL.revokeObjectURL(slots[k].url); } catch (_e) {}
      }
    });
    slots = {};
    notify();
  }

  function getState() {
    return {
      supported: isSupported(),
      recordingId: activeRecordingId,
      isPlayingUser: Boolean(playbackAudio)
    };
  }

  function subscribe(fn) {
    if (typeof fn === "function") listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn; });
    };
  }

  global.JP_RECORDER = {
    isSupported: isSupported,
    startRecording: startRecording,
    stopRecording: stopRecording,
    hasRecording: hasRecording,
    playRecording: playRecording,
    compareWithNative: compareWithNative,
    stopPlayback: stopPlayback,
    clearAll: clearAll,
    getState: getState,
    subscribe: subscribe
  };
})(window);

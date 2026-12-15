/* ==========================================================================
   日々日本語 v3 — StorageAdapter & Multi-User Profile Manager (window.JP_STORAGE)
   Plan A: Pure static localStorage multi-user isolation with clean adapter
   abstraction so cloud sync (Supabase) can plug in later without UI rewrites.
   ========================================================================== */
(function (global) {
  "use strict";

  var PROFILES_KEY = "jp_daily:v3:profiles";
  var ACTIVE_KEY = "jp_daily:v3:active_profile";
  var USER_PREFIX = "jp_daily:v3:user:";
  var LEGACY_V1_KEY = "jp_daily_duo:state_v1";

  var DEFAULT_SEALS = ["青", "朱", "松", "墨", "菊", "竹", "楓", "月"];
  var memStore = {};

  // Abstract StorageAdapter (LocalStorage implementation; swappable with CloudAdapter)
  var LocalStorageAdapter = {
    getItem: function (key) {
      try {
        if (global.localStorage) {
          var v = global.localStorage.getItem(key);
          if (v !== null) return v;
        }
      } catch (_e) {}
      return Object.prototype.hasOwnProperty.call(memStore, key) ? memStore[key] : null;
    },
    setItem: function (key, value) {
      memStore[key] = value;
      try {
        if (global.localStorage) {
          global.localStorage.setItem(key, value);
        }
      } catch (_e) {}
    },
    removeItem: function (key) {
      delete memStore[key];
      try {
        if (global.localStorage) {
          global.localStorage.removeItem(key);
        }
      } catch (_e) {}
    }
  };

  var adapter = LocalStorageAdapter;

  function setAdapter(customAdapter) {
    if (customAdapter && typeof customAdapter.getItem === "function") {
      adapter = customAdapter;
    }
  }

  function readJson(key, fallback) {
    try {
      var raw = adapter.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch (_e) {}
    return fallback;
  }

  function writeJson(key, obj) {
    adapter.setItem(key, JSON.stringify(obj));
  }

  function makeUid() {
    return "u_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function ensureProfiles() {
    var list = readJson(PROFILES_KEY, null);
    if (!Array.isArray(list) || !list.length) {
      var defaultProfile = {
        id: "u_default",
        name: "学習者",
        seal: "青",
        targetLevel: "N4",
        createdAt: new Date().toISOString()
      };
      list = [defaultProfile];
      writeJson(PROFILES_KEY, list);
      adapter.setItem(ACTIVE_KEY, defaultProfile.id);
    }
    var activeId = adapter.getItem(ACTIVE_KEY);
    if (!list.some(function (p) { return p.id === activeId; })) {
      activeId = list[0].id;
      adapter.setItem(ACTIVE_KEY, activeId);
    }
    return { list: list, activeId: activeId };
  }

  function listProfiles() {
    return ensureProfiles().list.slice();
  }

  function getActiveProfile() {
    var info = ensureProfiles();
    for (var i = 0; i < info.list.length; i++) {
      if (info.list[i].id === info.activeId) return info.list[i];
    }
    return info.list[0];
  }

  function switchProfile(profileId) {
    var info = ensureProfiles();
    var found = info.list.find(function (p) { return p.id === profileId; });
    if (!found) return null;
    adapter.setItem(ACTIVE_KEY, found.id);
    return found;
  }

  function createProfile(name, seal, targetLevel) {
    var info = ensureProfiles();
    var cleanName = String(name || "").trim().slice(0, 16) || ("学習者" + (info.list.length + 1));
    var cleanSeal = String(seal || DEFAULT_SEALS[info.list.length % DEFAULT_SEALS.length]).trim().slice(0, 1) || "青";
    var profile = {
      id: makeUid(),
      name: cleanName,
      seal: cleanSeal,
      targetLevel: targetLevel || "N4",
      createdAt: new Date().toISOString()
    };
    info.list.push(profile);
    writeJson(PROFILES_KEY, info.list);
    adapter.setItem(ACTIVE_KEY, profile.id);
    return profile;
  }

  function updateProfile(profileId, patch) {
    var info = ensureProfiles();
    for (var i = 0; i < info.list.length; i++) {
      if (info.list[i].id === profileId) {
        if (patch.name !== undefined) {
          var nm = String(patch.name).trim().slice(0, 16);
          if (nm) info.list[i].name = nm;
        }
        if (patch.seal !== undefined) {
          var sl = String(patch.seal).trim().slice(0, 1);
          if (sl) info.list[i].seal = sl;
        }
        if (patch.targetLevel !== undefined) {
          info.list[i].targetLevel = patch.targetLevel;
        }
        writeJson(PROFILES_KEY, info.list);
        return info.list[i];
      }
    }
    return null;
  }

  function deleteProfile(profileId) {
    var info = ensureProfiles();
    if (info.list.length <= 1) return false;
    var next = info.list.filter(function (p) { return p.id !== profileId; });
    if (next.length === info.list.length) return false;
    writeJson(PROFILES_KEY, next);
    adapter.removeItem(USER_PREFIX + profileId);
    if (info.activeId === profileId) {
      adapter.setItem(ACTIVE_KEY, next[0].id);
    }
    return true;
  }

  function loadUserState(profileId) {
    var id = profileId || getActiveProfile().id;
    return readJson(USER_PREFIX + id, null);
  }

  function saveUserState(state, profileId) {
    var id = profileId || getActiveProfile().id;
    writeJson(USER_PREFIX + id, state);
  }

  function readLegacyV1State() {
    return readJson(LEGACY_V1_KEY, null);
  }

  global.JP_STORAGE = {
    DEFAULT_SEALS: DEFAULT_SEALS,
    setAdapter: setAdapter,
    listProfiles: listProfiles,
    getActiveProfile: getActiveProfile,
    switchProfile: switchProfile,
    createProfile: createProfile,
    updateProfile: updateProfile,
    deleteProfile: deleteProfile,
    loadUserState: loadUserState,
    saveUserState: saveUserState,
    readLegacyV1State: readLegacyV1State
  };
})(window);

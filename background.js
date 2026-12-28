'use strict';

importScripts('update-config.js');

var CFG = self.PcgUpdateConfig;
var ALARM_NAME = 'pcg-update-check';
var PERIOD_MIN = 30;
var STATE_KEY = 'pcgUpdateStateV1';
var RELOAD_KEY = 'pcgReloadAfterUpdateV1';
var PENDING_UPDATE_KEY = 'pcgPendingUpdateV1';
var UPDATE_RESULT_KEY = 'pcgUpdateResultV1';
var PENDING_TTL_MS = 10 * 60 * 1000;
var GAME_PATTERNS = [
  'https://pokecatch-online.app/*',
  'https://pokecatch-online.pages.dev/*',
  'https://pokecatch-online.netlify.app/*'
];
var GAME_URL_RE = /^https:\/\/(pokecatch-online\.app|pokecatch-online\.pages\.dev|pokecatch-online\.netlify\.app)\//;
var KEEP_ALIVE_KEY = 'spiderKeepTabAlive';
var KEEP_AWAKE_KEY = 'spiderKeepSystemAwake';
var keepSettings = { tabAlive: false, systemAwake: false };
var systemAwakeActive = false;

var sweepStorage = chrome.storage.local;
var sweepStorageKey = function (tabId) { return 'spiderSweepCheckpoint:' + tabId; };
chrome.tabs.onRemoved.addListener(function (tabId) {
  void sweepStorage.remove(sweepStorageKey(tabId)).catch(function () {});
});

var inFlightCheck = null;

function currentVersion() {
  try {
    var m = chrome.runtime.getManifest();
    return String(m.version || m.version_name || '');
  } catch (e) { return ''; }
}

function readState() {
  return new Promise(function (resolve) {
    try {
      chrome.storage.local.get([STATE_KEY], function (o) {
        void chrome.runtime.lastError;
        resolve((o && o[STATE_KEY]) || { current: currentVersion() });
      });
    } catch (e) { resolve({ current: currentVersion() }); }
  });
}

function writeState(state) {
  return new Promise(function (resolve) {
    var o = {};
    o[STATE_KEY] = state;
    try {
      chrome.storage.local.set(o, function () {
        void chrome.runtime.lastError;
        resolve(state);
      });
    } catch (e) { resolve(state); }
  });
}

function readStorageValue(key) {
  return new Promise(function (resolve) {
    try {
      chrome.storage.local.get([key], function (o) {
        void chrome.runtime.lastError;
        resolve((o && o[key]) || null);
      });
    } catch (e) { resolve(null); }
  });
}

function writeStorageValue(key, value) {
  return new Promise(function (resolve) {
    var o = {};
    o[key] = value;
    try {
      chrome.storage.local.set(o, function () {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch (e) { resolve(); }
  });
}

function removeStorageValue(key) {
  return new Promise(function (resolve) {
    try {
      chrome.storage.local.remove([key], function () {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch (e) { resolve(); }
  });
}

var verifyPendingInFlight = null;

// 扩展重载后核对：写入的新版本是否真的成为当前加载版本；不是则说明覆盖目录选错了
function verifyPendingUpdate() {
  if (verifyPendingInFlight) return verifyPendingInFlight;
  verifyPendingInFlight = (async function () {
    var pending = await readStorageValue(PENDING_UPDATE_KEY);
    if (!pending || typeof pending !== 'object') return null;
    var at = Number(pending.at) || 0;
    if (!at || Date.now() - at > PENDING_TTL_MS) {
      await removeStorageValue(PENDING_UPDATE_KEY);
      return null;
    }
    var detected = currentVersion();
    var result = {
      ok: String(detected) === String(pending.to || ''),
      from: String(pending.from || ''),
      to: String(pending.to || ''),
      detected: String(detected || ''),
      dirName: String(pending.dirName || ''),
      at: at,
      verifiedAt: Date.now()
    };
    await writeStorageValue(UPDATE_RESULT_KEY, result);
    await removeStorageValue(PENDING_UPDATE_KEY);
    return result;
  })().finally(function () { verifyPendingInFlight = null; });
  return verifyPendingInFlight;
}

function attachRuntimeInfo(state) {
  return verifyPendingUpdate().then(function (fresh) {
    return readStorageValue(UPDATE_RESULT_KEY).then(function (stored) {
      return Object.assign({}, state, { current: currentVersion(), lastApply: fresh || stored || null });
    });
  });
}

function ensureAlarm() {
  try {
    chrome.alarms.get(ALARM_NAME, function (existing) {
      void chrome.runtime.lastError;
      if (!existing || existing.periodInMinutes !== PERIOD_MIN) {
        try { chrome.alarms.create(ALARM_NAME, { periodInMinutes: PERIOD_MIN }); } catch (e) { /* ignore */ }
      }
    });
  } catch (e) {
    try { chrome.alarms.create(ALARM_NAME, { periodInMinutes: PERIOD_MIN }); } catch (e2) { /* ignore */ }
  }
}

async function checkForUpdates(force) {
  if (inFlightCheck) return inFlightCheck;
  var prev = await readState();
  var now = Date.now();
  if (!force && prev.checkedAt && now - prev.checkedAt < 10000 && prev.status && prev.status !== 'error') return prev;
  inFlightCheck = (async function () {
    var cur = currentVersion();
    var override = await CFG.readStoredOverride();
    var source = CFG.resolveSource(override);
    if (!source) {
      return await writeState({
        status: 'unconfigured',
        configured: false,
        current: cur,
        checkedAt: Date.now(),
        error: '尚未配置更新源'
      });
    }
    await writeState(Object.assign({}, prev, {
      status: 'checking',
      configured: true,
      current: cur,
      sourceLabel: source.label,
      error: ''
    }));
    try {
      var hit = await CFG.fetchManifest(source);
      var info = hit.manifest;
      var latest = String(info.version || '').trim();
      var cmp = CFG.cmpVersion(latest, cur);
      var changelog = Array.isArray(info.changelog)
        ? info.changelog.map(String).filter(Boolean)
        : (info.changelog ? [String(info.changelog)] : []);
      var zipUrls = CFG.candidateZipUrls(source, info);
      return await writeState({
        status: cmp > 0 ? 'new' : 'latest',
        configured: true,
        current: cur,
        latest: latest,
        tag: String(info.tag || ('v' + latest)),
        releasedAt: String(info.releasedAt || ''),
        changelog: changelog,
        zipUrls: zipUrls,
        zipUrl: zipUrls[0] || '',
        zipName: CFG.zipNameFor(info, latest),
        sha256: String(info.sha256 || ''),
        sourceLabel: source.label,
        manifestUrl: hit.url,
        checkedAt: Date.now(),
        error: ''
      });
    } catch (err) {
      var msg = (err && err.message) || '检查更新失败';
      return await writeState(Object.assign({}, prev, {
        status: 'error',
        configured: true,
        current: cur,
        sourceLabel: source.label,
        checkedAt: Date.now(),
        error: msg
      }));
    }
  })();
  inFlightCheck = inFlightCheck.finally(function () { inFlightCheck = null; });
  return inFlightCheck;
}

function queryGameTabs() {
  return new Promise(function (resolve) {
    try {
      chrome.tabs.query({ url: GAME_PATTERNS }, function (tabs) {
        void chrome.runtime.lastError;
        resolve(tabs || []);
      });
    } catch (e) { resolve([]); }
  });
}

function applyAutoDiscardable(tab, keepAlive) {
  if (!tab || typeof tab.id !== 'number') return;
  var desired = !keepAlive;
  if (tab.autoDiscardable === desired) return;
  try {
    chrome.tabs.update(tab.id, { autoDiscardable: desired }, function () {
      void chrome.runtime.lastError;
    });
  } catch (e) { /* ignore */ }
}

function applyTabKeepAlive(keepAlive) {
  queryGameTabs().then(function (tabs) {
    tabs.forEach(function (tab) { applyAutoDiscardable(tab, keepAlive); });
  });
}

function applySystemAwake(on) {
  if (on === systemAwakeActive) return;
  try {
    if (on) {
      chrome.power.requestKeepAwake('system');
      systemAwakeActive = true;
    } else {
      chrome.power.releaseKeepAwake();
      systemAwakeActive = false;
    }
  } catch (e) { /* ignore */ }
}

function syncKeepSettings() {
  try {
    chrome.storage.local.get([KEEP_ALIVE_KEY, KEEP_AWAKE_KEY], function (o) {
      void chrome.runtime.lastError;
      keepSettings.tabAlive = !!(o && o[KEEP_ALIVE_KEY] === true);
      keepSettings.systemAwake = !!(o && o[KEEP_AWAKE_KEY] === true);
      applyTabKeepAlive(keepSettings.tabAlive);
      applySystemAwake(keepSettings.systemAwake);
    });
  } catch (e) { /* ignore */ }
}

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area !== 'local') return;
  if (changes[KEEP_ALIVE_KEY]) {
    keepSettings.tabAlive = changes[KEEP_ALIVE_KEY].newValue === true;
    applyTabKeepAlive(keepSettings.tabAlive);
  }
  if (changes[KEEP_AWAKE_KEY]) {
    keepSettings.systemAwake = changes[KEEP_AWAKE_KEY].newValue === true;
    applySystemAwake(keepSettings.systemAwake);
  }
});

chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
  if (!keepSettings.tabAlive || !tab) return;
  if (changeInfo.autoDiscardable !== undefined) return;
  if (!GAME_URL_RE.test(tab.url || changeInfo.url || '')) return;
  applyAutoDiscardable(tab, true);
});

function setReloadFlag(tabIds) {
  return new Promise(function (resolve) {
    try {
      var o = {};
      o[RELOAD_KEY] = { tabs: tabIds || [], at: Date.now() };
      chrome.storage.local.set(o, function () {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch (e) { resolve(); }
  });
}

function flushReloadFlag() {
  try {
    chrome.storage.local.get([RELOAD_KEY], function (o) {
      void chrome.runtime.lastError;
      var flag = o && o[RELOAD_KEY];
      if (!flag) return;
      try { chrome.storage.local.remove([RELOAD_KEY], function () { void chrome.runtime.lastError; }); } catch (e0) { /* ignore */ }
      if (!flag.at || Date.now() - flag.at > PENDING_TTL_MS) return;
      var ids = Array.isArray(flag.tabs) ? flag.tabs : [];
      var reloadList = function (list) {
        for (var i = 0; i < list.length; i++) {
          var id = typeof list[i] === 'number' ? list[i] : (list[i] && list[i].id);
          if (typeof id !== 'number') continue;
          try { chrome.tabs.reload(id, function () { void chrome.runtime.lastError; }); } catch (e1) { /* ignore */ }
        }
      };
      if (ids.length) reloadList(ids);
      else queryGameTabs().then(reloadList);
    });
  } catch (e) { /* ignore */ }
}

function openUpdaterTab() {
  return new Promise(function (resolve) {
    try {
      chrome.tabs.create({ url: chrome.runtime.getURL('updater.html') }, function () {
        resolve({ ok: !chrome.runtime.lastError });
      });
    } catch (e) { resolve({ ok: false, error: (e && e.message) || String(e) }); }
  });
}

chrome.runtime.onInstalled.addListener(function () {
  ensureAlarm();
  void verifyPendingUpdate();
  flushReloadFlag();
  void checkForUpdates(false);
});

chrome.runtime.onStartup.addListener(function () {
  ensureAlarm();
  void verifyPendingUpdate();
  flushReloadFlag();
  void checkForUpdates(false);
});

chrome.alarms.onAlarm.addListener(function (alarm) {
  if (alarm && alarm.name === ALARM_NAME) void checkForUpdates(false);
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || !msg.type) return;

  if (msg.type === 'spider-sweep-checkpoint') {
    if (!Number.isInteger(sender.tab?.id) || sender.frameId !== 0) return;
    var key = sweepStorageKey(sender.tab.id);
    var operation = Object.hasOwn(msg, 'run')
      ? (msg.run ? sweepStorage.set({ [key]: msg.run }) : sweepStorage.remove(key)).then(function () { return { ok: true }; })
      : sweepStorage.get(key).then(function (values) { return { ok: true, run: values[key] || null }; });
    operation.then(sendResponse, function () { sendResponse({ ok: false }); });
    return true;
  }

  if (msg.type === 'pcg-update-state') {
    readState().then(attachRuntimeInfo).then(function (state) {
      sendResponse({ ok: true, state: state });
    });
    return true;
  }

  if (msg.type === 'pcg-update-check') {
    checkForUpdates(!!msg.force).then(attachRuntimeInfo).then(function (state) {
      sendResponse({ ok: true, state: state });
    }, function (err) {
      sendResponse({ ok: false, error: (err && err.message) || String(err) });
    });
    return true;
  }

  if (msg.type === 'pcg-update-open') {
    openUpdaterTab().then(sendResponse);
    return true;
  }

  if (msg.type === 'pcg-update-reload') {
    var tabs = Array.isArray(msg.tabs) ? msg.tabs.filter(function (n) { return typeof n === 'number'; }) : [];
    var pending = {
      from: String(msg.from || currentVersion()),
      to: String(msg.to || ''),
      dirName: String(msg.dirName || ''),
      at: Date.now()
    };
    Promise.all([setReloadFlag(tabs), writeStorageValue(PENDING_UPDATE_KEY, pending)]).then(function () {
      sendResponse({ ok: true });
      setTimeout(function () {
        try { chrome.runtime.reload(); } catch (e) { /* ignore */ }
      }, 850);
    });
    return true;
  }
});

ensureAlarm();
void verifyPendingUpdate();
flushReloadFlag();
syncKeepSettings();

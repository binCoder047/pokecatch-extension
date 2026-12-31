/* misaka版 v4.0：把扩展资源地址交给页面（MAIN world 的工具脚本用它加载 back2 背景、侧边 Misaka 竖牌按钮与蛛模块 iframe）。
   v4.3：document_start 即写入 data-pcg-misaka 共存标记（独立蛛扩展会让出重复模块）；侧边按钮改用 v3.3 风格的 back1 无字竖牌。 */
(function () {
  'use strict';
  try { if (document.documentElement) document.documentElement.dataset.pcgMisaka = '1'; } catch (_) {}
  var PC_STAT_TAGS_KEY = 'spiderPcStatTagsEnabled';
  var BATTLE_FAST_KEY = 'pcgBattleFastEnabled';
  var BATTLE_FAST_IDLE_KEY = 'pcgBattleFastIdleSecs', battleFastIdleSecs = 30, fastIdleChanged = false;
  function applyBattleFastIdle(value) {
    var n = Number(value);
    battleFastIdleSecs = Number.isFinite(n) && n > 0 ? Math.max(1, Math.min(300, Math.floor(n))) : 30;
    if (document.documentElement) document.documentElement.dataset.pcgBattleFastIdleSecs = String(battleFastIdleSecs);
  }
  var battleFastOn = false, fastLoaded = false, fastChanged = false;
  function applyBattleFast(on) {
    battleFastOn = on === true;
    if (document.documentElement) document.documentElement.dataset.pcgBattleFast = battleFastOn ? '1' : '0';
  }
  chrome.storage.local.get([BATTLE_FAST_KEY, BATTLE_FAST_IDLE_KEY], function (values) {
    if (!chrome.runtime.lastError && !fastChanged) applyBattleFast(values?.[BATTLE_FAST_KEY]);
    if (!chrome.runtime.lastError && !fastIdleChanged) applyBattleFastIdle(values?.[BATTLE_FAST_IDLE_KEY]);
    fastLoaded = true;
  });
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local') return;
    if (changes[BATTLE_FAST_KEY]) { fastChanged = true; applyBattleFast(changes[BATTLE_FAST_KEY].newValue); }
    if (changes[BATTLE_FAST_IDLE_KEY]) { fastIdleChanged = true; applyBattleFastIdle(changes[BATTLE_FAST_IDLE_KEY].newValue); }
    if (changes.spiderStopAllTasksAt?.newValue) {
      fastChanged = true; applyBattleFast(false);
      void chrome.storage.local.set({ [BATTLE_FAST_KEY]: false });
    }
  });
  document.addEventListener('pcg-battle-fast-stop', function () {
    fastChanged = true; applyBattleFast(false); void chrome.storage.local.set({ [BATTLE_FAST_KEY]: false });
  });
  // iframe 里的真实点击会把焦点交给 iframe，跨 world 通知游戏侧暂停切页。
  window.addEventListener('blur', function () {
    if (document.activeElement?.tagName === 'IFRAME') document.dispatchEvent(new CustomEvent('pcg-battle-fast-input'));
  });
  var pcStatTagsOn = true;
  function applyPcStatTags(on) {
    pcStatTagsOn = on !== false;
    try { if (document.documentElement) document.documentElement.dataset.pcgPcStatTags = pcStatTagsOn ? '1' : '0'; } catch (_) {}
  }
  var TRADE_KEEP_KEY = 'spiderTradeKeepEnabled';
  var tradeKeepOn = true;
  function applyTradeKeep(on) {
    tradeKeepOn = on !== false;
    try { if (document.documentElement) document.documentElement.dataset.pcgTradeKeep = tradeKeepOn ? '1' : '0'; } catch (_) {}
  }
  var FAMILY_JUMP_KEY = 'spiderFamilyJumpEnabled';
  var familyJumpOn = true;
  function applyFamilyJump(on) {
    familyJumpOn = on !== false;
    try { if (document.documentElement) document.documentElement.dataset.pcgFamilyJump = familyJumpOn ? '1' : '0'; } catch (_) {}
  }
  var SIDE_BTN_IMAGE_KEY = 'spiderSideBtnImage';
  var SIDE_BTN_SCALE_KEY = 'spiderSideBtnScale';
  var SIDE_BTN_NAME_KEY = 'spiderSideBtnName';
  var sideBtnImage = '';
  var sideBtnScale = 1;
  var sideBtnName = '';
  function applySideBtnImage(data) {
    if (data !== undefined) sideBtnImage = typeof data === 'string' ? data : '';
    try {
      var doc = document.documentElement;
      if (!doc) return;
      var custom = /^data:image\//.test(sideBtnImage);
      var url = custom ? sideBtnImage : (chrome.runtime.getURL('') + 'assets/misaka-pill.png');
      doc.style.setProperty('--pcg-btn-image', 'url("' + url.replace(/["\\\n\r]/g, '') + '")');
      doc.dataset.pcgBtnCustom = custom ? '1' : '0';
    } catch (_) {}
  }
  function applySideBtnScale(data) {
    if (data !== undefined) {
      var n = Number(data);
      sideBtnScale = Number.isFinite(n) && n > 0 ? Math.max(50, Math.min(180, Math.round(n))) / 100 : 1;
    }
    try {
      var doc = document.documentElement;
      if (!doc) return;
      var mobile = window.innerWidth <= 600;
      var w = Math.round((mobile ? 79 : 86) * sideBtnScale * 10) / 10;
      var h = Math.round((mobile ? 198 : 216) * sideBtnScale * 10) / 10;
      doc.style.setProperty('--pcg-btn-w', w + 'px');
      doc.style.setProperty('--pcg-btn-h', h + 'px');
      doc.style.setProperty('--pcg-btn-top', 'calc(50% - ' + (h / 2) + 'px)');
      doc.style.setProperty('--pcg-btn-right', mobile ? '4px' : '6px');
      doc.style.setProperty('--pcg-btn-name-size', Math.max(9, Math.round(13 * sideBtnScale * 10) / 10) + 'px');
    } catch (_) {}
  }
  function applySideBtnName(data) {
    if (data !== undefined) sideBtnName = typeof data === 'string' ? data.trim().slice(0, 12) : '';
    try {
      var btn = document.getElementById('cc-btn');
      if (btn) btn.setAttribute('data-pcg-name', sideBtnName);
    } catch (_) {}
  }
  applyPcStatTags(true);
  applyTradeKeep(true);
  applyFamilyJump(true);
  applySideBtnImage('');
  applySideBtnScale(100);
  applySideBtnName('');
  try { window.addEventListener('resize', function () { applySideBtnScale(); }); } catch (_) {}
  try {
    chrome.storage.local.get([PC_STAT_TAGS_KEY, TRADE_KEEP_KEY, FAMILY_JUMP_KEY, SIDE_BTN_IMAGE_KEY, SIDE_BTN_SCALE_KEY, SIDE_BTN_NAME_KEY], function (values) {
      if (chrome.runtime.lastError) return;
      applyPcStatTags(values && values[PC_STAT_TAGS_KEY] !== false);
      applyTradeKeep(values && values[TRADE_KEEP_KEY] !== false);
      applyFamilyJump(values && values[FAMILY_JUMP_KEY] !== false);
      applySideBtnImage((values && values[SIDE_BTN_IMAGE_KEY]) || '');
      applySideBtnScale(values && values[SIDE_BTN_SCALE_KEY] != null ? values[SIDE_BTN_SCALE_KEY] : 100);
      applySideBtnName((values && values[SIDE_BTN_NAME_KEY]) || '');
    });
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      if (changes[PC_STAT_TAGS_KEY]) applyPcStatTags(changes[PC_STAT_TAGS_KEY].newValue !== false);
      if (changes[TRADE_KEEP_KEY]) applyTradeKeep(changes[TRADE_KEEP_KEY].newValue !== false);
      if (changes[FAMILY_JUMP_KEY]) applyFamilyJump(changes[FAMILY_JUMP_KEY].newValue !== false);
      if (changes[SIDE_BTN_IMAGE_KEY]) applySideBtnImage(changes[SIDE_BTN_IMAGE_KEY].newValue || '');
      if (changes[SIDE_BTN_SCALE_KEY]) applySideBtnScale(changes[SIDE_BTN_SCALE_KEY].newValue != null ? changes[SIDE_BTN_SCALE_KEY].newValue : 100);
      if (changes[SIDE_BTN_NAME_KEY]) applySideBtnName(changes[SIDE_BTN_NAME_KEY].newValue || '');
    });
  } catch (_) {}
  function apply() {
    try {
      var doc = document.documentElement;
      if (!doc) return false;
      var base = chrome.runtime.getURL('');
      doc.dataset.pcgMisaka = '1';
      doc.dataset.pcgExtBase = base;
      doc.dataset.pcgPcStatTags = pcStatTagsOn ? '1' : '0';
      doc.dataset.pcgTradeKeep = tradeKeepOn ? '1' : '0';
      doc.dataset.pcgFamilyJump = familyJumpOn ? '1' : '0';
      doc.dataset.pcgBattleFast = fastLoaded || fastChanged ? (battleFastOn ? '1' : '0') : '0';
      doc.dataset.pcgBattleFastIdleSecs = String(battleFastIdleSecs);
      try {
        var manifest = chrome.runtime.getManifest();
        doc.dataset.pcgExtVersion = String(manifest.version || manifest.version_name || '');
      } catch (_) {}
      doc.style.setProperty('--pcg-panel-bg', 'url("' + chrome.runtime.getURL('assets/panel-back2.jpg') + '")');
      applySideBtnImage();
      applySideBtnScale();
      applySideBtnName();
      return true;
    } catch (_) { return false; }
  }
  if (!apply()) {
    document.addEventListener('DOMContentLoaded', apply, { once: true });
  }
})();

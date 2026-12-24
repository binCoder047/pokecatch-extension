(function () {
  'use strict';

  var CFG = window.PcgUpdateConfig;
  var STATE_KEY = 'pcgUpdateStateV1';

  function byId(id) { return document.getElementById(id); }
  function bg(msg) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(msg, function (resp) {
          void chrome.runtime.lastError;
          resolve(resp || {});
        });
      } catch (e) { resolve({}); }
    });
  }
  function getCurVer() {
    try { var m = chrome.runtime.getManifest(); return String(m.version || ''); }
    catch (e) { return ''; }
  }
  function formatTime(ts) {
    if (!ts) return '尚未检测';
    var diff = Date.now() - ts;
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
    var d = new Date(ts);
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function setup(options) {
    if (options && options.embedded) {
      return { onOpen: function () {}, refresh: function () {}, init: function () {} };
    }

    var button = byId('toggle-update');
    var curEl = byId('update-cur-ver');
    var latestEl = byId('update-latest-ver');
    var statusEl = byId('update-status-text');
    var metaEl = byId('update-meta-text');
    var checkBtn = byId('update-check-btn');
    var installBtn = byId('update-install-btn');
    var notesEl = byId('update-changelog-list');
    var sourceInput = byId('update-source-input');
    var sourceSave = byId('update-source-save');
    var sourceReset = byId('update-source-reset');
    var sourceStatus = byId('update-source-status');
    if (!curEl || !latestEl || !statusEl || !metaEl) {
      return { onOpen: function () {}, refresh: function () {}, init: function () {} };
    }

    var state = {};
    var checking = false;
    var loaded = false;

    function render() {
      var cur = getCurVer();
      curEl.textContent = cur ? ('v' + cur) : '—';
      var latest = state.latest ? String(state.latest) : '';
      var configured = !!state.configured && state.status !== 'unconfigured';
      var hasNew = configured && CFG.hasUpdate(latest, cur);

      latestEl.textContent = state.status === 'unconfigured'
        ? '未配置'
        : latest
          ? ('v' + latest + (hasNew ? '（可更新）' : '（已最新）'))
          : state.status === 'error'
            ? '检查失败'
            : state.status === 'checking' ? '检查中…' : '待检测';
      latestEl.dataset.state = hasNew ? 'new' : latest ? 'latest' : 'idle';

      var statusText;
      var tone = 'idle';
      if (state.status === 'checking' || checking) {
        statusText = '正在检查更新…';
        tone = 'checking';
      } else if (state.status === 'unconfigured') {
        statusText = '尚未配置更新源：请在下方填写你的仓库（owner/repo）或 update.json 地址，或在 update-config.js 里填 owner。';
      } else if (state.status === 'error') {
        statusText = '检查失败：' + (state.error || '未知错误');
        tone = 'error';
      } else if (hasNew) {
        statusText = '发现新版本 v' + latest + '，点击「一键更新」前往覆盖安装。';
        tone = 'new';
      } else if (latest) {
        statusText = '当前已是最新版本。';
        tone = 'latest';
      } else {
        statusText = '每 30 分钟及打开插件时自动检查自有更新源。';
      }
      statusEl.textContent = statusText;
      statusEl.dataset.tone = tone;

      var meta = '上次检测：' + formatTime(state.checkedAt);
      if (state.sourceLabel) meta += ' · 更新源：' + state.sourceLabel;
      metaEl.textContent = meta;

      if (checkBtn) {
        checkBtn.disabled = checking;
        checkBtn.textContent = checking ? '检查中…' : '检查更新';
      }
      if (installBtn) {
        installBtn.classList.toggle('has-update-btn', hasNew);
      }
      if (button) button.classList.toggle('has-update', hasNew);

      if (notesEl) {
        var items = Array.isArray(state.changelog) ? state.changelog.filter(Boolean) : [];
        notesEl.replaceChildren.apply(notesEl, items.map(function (line) {
          var li = document.createElement('li');
          li.textContent = line;
          return li;
        }));
        var historyStatus = byId('update-history-status');
        if (historyStatus) historyStatus.hidden = items.length > 0;
      }
    }

    async function renderSourceStatus() {
      if (!sourceStatus) return;
      var override = await CFG.readStoredOverride();
      var def = CFG.getDefaultSource();
      var defLabel = def ? def.label : '未配置（请在 update-config.js 填 owner）';
      sourceStatus.textContent = '默认更新源：' + defLabel + (override ? ' · 当前已使用自定义覆盖' : '');
      if (sourceInput && document.activeElement !== sourceInput) sourceInput.value = override;
    }

    async function check(force) {
      if (checking) return;
      checking = true;
      render();
      try {
        var resp = await bg({ type: 'pcg-update-check', force: !!force });
        if (resp && resp.state) state = resp.state;
        else if (resp && resp.error) state = { status: 'error', configured: true, error: resp.error };
        loaded = true;
      } finally {
        checking = false;
        render();
      }
    }

    async function refresh() {
      var resp = await bg({ type: 'pcg-update-state' });
      if (resp && resp.state) {
        state = resp.state;
        render();
      }
    }

    async function onOpen() {
      await refresh();
      if (!loaded || !state.checkedAt || Date.now() - state.checkedAt > 60000) {
        await check(false);
      }
      renderSourceStatus();
    }

    if (checkBtn) checkBtn.onclick = function () { void check(true); };
    if (installBtn) installBtn.onclick = async function () {
      var resp = await bg({ type: 'pcg-update-open' });
      if (!resp || !resp.ok) {
        try { chrome.tabs.create({ url: chrome.runtime.getURL('updater.html') }); }
        catch (e) { window.open(chrome.runtime.getURL('updater.html'), '_blank'); }
      }
    };
    if (sourceSave) sourceSave.onclick = async function () {
      var val = sourceInput ? sourceInput.value.trim() : '';
      try {
        if (val) await chrome.storage.local.set({ [CFG.OVERRIDE_KEY]: val });
        else await chrome.storage.local.remove(CFG.OVERRIDE_KEY);
      } catch (e) { /* ignore */ }
      await renderSourceStatus();
      await check(true);
    };
    if (sourceReset) sourceReset.onclick = async function () {
      try { await chrome.storage.local.remove(CFG.OVERRIDE_KEY); } catch (e) { /* ignore */ }
      if (sourceInput) sourceInput.value = '';
      await renderSourceStatus();
      await check(true);
    };

    if (chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== 'local') return;
        if (changes[STATE_KEY]) {
          state = changes[STATE_KEY].newValue || {};
          render();
        }
        if (changes[CFG.OVERRIDE_KEY]) {
          void renderSourceStatus();
        }
      });
    }

    async function init() {
      renderSourceStatus();
      await refresh();
      if (!state.checkedAt) await check(false);
    }

    void init();

    return { onOpen: onOpen, refresh: refresh, init: function () {} };
  }

  window.PcgUpdatePanel = { setup: setup };
})();

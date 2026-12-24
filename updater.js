(function () {
  'use strict';

  var CFG = window.PcgUpdateConfig;
  var DB_NAME = 'pcgUpdaterDB';
  var DB_STORE = 'kv';
  var HANDLE_KEY = 'pluginDirHandle';
  var GAME_URLS = [
    'https://pokecatch-online.app/*',
    'https://pokecatch-online.pages.dev/*',
    'https://pokecatch-online.netlify.app/*'
  ];

  var dirHandle = null;
  var state = {};
  var busy = false;

  function $(id) { return document.getElementById(id); }
  function getCurVer() {
    try { var m = chrome.runtime.getManifest(); return String(m.version || ''); }
    catch (e) { return ''; }
  }
  function canOneClick() { return typeof window.showDirectoryPicker === 'function'; }
  function bg(msg) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(msg, function (r) {
          void chrome.runtime.lastError;
          resolve(r || {});
        });
      } catch (e) { resolve({}); }
    });
  }

  /* ---------- IndexedDB ---------- */
  function openDb() {
    return new Promise(function (resolve, reject) {
      var req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        try { req.result.createObjectStore(DB_STORE); } catch (e) { /* ignore */ }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB 打开失败')); };
    });
  }
  function idbGet(key) {
    return openDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(DB_STORE, 'readonly');
          var req = tx.objectStore(DB_STORE).get(key);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }
  function idbSet(key, val) {
    return openDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).put(val, key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }

  /* ---------- File System Access ---------- */
  function queryPerm(handle) {
    try {
      if (typeof handle.queryPermission !== 'function') return Promise.resolve('granted');
      return handle.queryPermission({ mode: 'readwrite' });
    } catch (e) { return Promise.resolve('prompt'); }
  }
  function requestPerm(handle) {
    try {
      if (typeof handle.requestPermission !== 'function') return Promise.resolve('granted');
      return handle.requestPermission({ mode: 'readwrite' });
    } catch (e) { return Promise.resolve('denied'); }
  }
  function verifyPluginDir(handle) {
    return handle.getFileHandle('manifest.json').then(function (fh) {
      return fh.getFile();
    }).then(function (file) {
      return file.text();
    }).then(function (text) {
      var m = JSON.parse(text);
      return { name: String(m.name || ''), ver: String(m.version || '') };
    });
  }
  function showPickedDir(text, bad) {
    var el = $('dir-name');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'picked' + (bad ? ' bad' : '');
    if ($('step1')) $('step1').classList.toggle('done', !!text && !bad);
  }

  /* ---------- ZIP ---------- */
  function readZip(buf) {
    var u8 = new Uint8Array(buf);
    var dv = new DataView(buf);
    var eocd = -1;
    var low = Math.max(0, u8.length - 22 - 65535);
    for (var i = u8.length - 22; i >= low; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('下载的文件不是有效 ZIP');
    var count = dv.getUint16(eocd + 10, true);
    var p = dv.getUint32(eocd + 16, true);
    var dec = new TextDecoder('utf-8');
    var entries = [];
    for (var n = 0; n < count; n++) {
      if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) {
        throw new Error('ZIP 中央目录损坏（第 ' + (n + 1) + ' 条）');
      }
      var e = {
        method: dv.getUint16(p + 10, true),
        csize: dv.getUint32(p + 20, true),
        nlen: dv.getUint16(p + 28, true),
        elen: dv.getUint16(p + 30, true),
        clen: dv.getUint16(p + 32, true),
        lho: dv.getUint32(p + 42, true)
      };
      e.name = dec.decode(u8.subarray(p + 46, p + 46 + e.nlen)).replace(/\\/g, '/');
      p += 46 + e.nlen + e.elen + e.clen;
      entries.push(e);
    }
    return { u8: u8, dv: dv, entries: entries };
  }
  function extractEntryBytes(z, e) {
    if (z.dv.getUint32(e.lho, true) !== 0x04034b50) throw new Error('ZIP 条目损坏：' + e.name);
    var lnlen = z.dv.getUint16(e.lho + 26, true);
    var lelen = z.dv.getUint16(e.lho + 28, true);
    var off = e.lho + 30 + lnlen + lelen;
    var raw = z.u8.subarray(off, off + e.csize);
    if (e.method === 0) return Promise.resolve(raw);
    if (e.method !== 8) return Promise.reject(new Error('不支持的压缩方法 ' + e.method + '：' + e.name));
    if (typeof DecompressionStream !== 'function') {
      return Promise.reject(new Error('当前浏览器不支持内置解压，请使用下方下载 ZIP 手动安装'));
    }
    var stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
  }
  function findManifestPrefix(z) {
    var best = null;
    for (var i = 0; i < z.entries.length; i++) {
      var name = z.entries[i].name;
      if (!/(^|\/)manifest\.json$/.test(name)) continue;
      var pre = name.slice(0, name.length - 'manifest.json'.length);
      if (best === null || pre.length < best.length) best = pre;
    }
    if (best === null) throw new Error('ZIP 包内未找到 manifest.json');
    return best;
  }
  function writeEntry(rootDir, relPath, bytes) {
    var parts = relPath.split('/').filter(function (s) { return s && s !== '.' && s !== '..'; });
    if (!parts.length) return Promise.resolve();
    var dirP = Promise.resolve(rootDir);
    for (var i = 0; i < parts.length - 1; i++) {
      (function (name) {
        dirP = dirP.then(function (dir) { return dir.getDirectoryHandle(name, { create: true }); });
      })(parts[i]);
    }
    return dirP.then(function (dir) {
      return dir.getFileHandle(parts[parts.length - 1], { create: true });
    }).then(function (fh) {
      return fh.createWritable();
    }).then(function (w) {
      return w.write(bytes).then(function () { return w.close(); }).catch(function (e) {
        try { w.abort(); } catch (e2) { /* ignore */ }
        throw e;
      });
    });
  }

  /* ---------- UI ---------- */
  function logLine(text, tone) {
    var box = $('log');
    if (!box) return;
    var li = document.createElement('li');
    li.textContent = text;
    if (tone) li.className = tone;
    box.appendChild(li);
    box.scrollTop = box.scrollHeight;
  }
  function setMsg(text, tone) {
    var el = $('msg');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'msg' + (tone ? ' ' + tone : '');
  }
  function setBar(done, total, label) {
    var pct = total > 0 ? Math.max(0, Math.min(100, Math.round(done * 100 / total))) : 0;
    if ($('bar')) $('bar').style.width = pct + '%';
    if ($('bar-t')) $('bar-t').textContent = label || (total > 0 ? done + ' / ' + total + '（' + pct + '%）' : '待开始');
  }

  function paint() {
    var cur = getCurVer();
    $('cur-ver').textContent = cur ? ('v' + cur) : '—';
    var latest = state && state.latest ? String(state.latest) : '';
    var configured = !!(state && state.configured);
    var hasNew = configured && CFG.hasUpdate(latest, cur);
    var newEl = $('new-ver');
    if (!configured) {
      newEl.textContent = state && state.status === 'unconfigured' ? '未配置更新源' : (state && state.status === 'error' ? '检查失败' : '检测中…');
      newEl.className = 'ver-to';
    } else if (hasNew) {
      newEl.textContent = '发现新版本 v' + latest;
      newEl.className = 'ver-to is-new';
    } else if (latest) {
      newEl.textContent = '已是最新 v' + latest;
      newEl.className = 'ver-to';
    } else {
      newEl.textContent = state && state.status === 'error' ? '检查失败' : '待检测';
      newEl.className = 'ver-to';
    }

    var meta = [];
    if (state && state.sourceLabel) meta.push('更新源：' + state.sourceLabel);
    if (state && state.checkedAt) meta.push('检测时间：' + new Date(state.checkedAt).toLocaleString());
    if (state && state.sha256) meta.push('SHA-256：' + state.sha256.slice(0, 12) + '…');
    if (state && state.error) meta.push('错误：' + state.error);
    $('meta-line').textContent = meta.length ? meta.join(' · ') : '点击「重新检查更新」获取更新信息。';

    var notesEl = $('notes');
    var items = (state && Array.isArray(state.changelog)) ? state.changelog.filter(Boolean) : [];
    notesEl.replaceChildren.apply(notesEl, items.map(function (line) {
      var li = document.createElement('li');
      li.textContent = line;
      return li;
    }));

    var zipLink = $('zip-link');
    var urls = (state && Array.isArray(state.zipUrls)) ? state.zipUrls : [];
    if (urls.length) {
      zipLink.href = urls[0];
      zipLink.textContent = urls[0];
    } else {
      zipLink.href = '#';
      zipLink.textContent = configured ? '暂无下载地址' : '未配置更新源';
    }

    var tip = $('source-tip');
    if (tip) tip.hidden = configured;

    var fsaOk = canOneClick();
    $('btn-pick').disabled = busy || !fsaOk;
    var canApply = !busy && fsaOk && !!dirHandle && configured && !!latest && urls.length > 0;
    $('btn-apply').disabled = !canApply;
    $('btn-apply').classList.toggle('primary', hasNew);
    $('btn-apply').textContent = hasNew ? ('一键覆盖安装 v' + latest) : (latest ? ('重新覆盖安装 v' + latest) : '一键覆盖安装');
    $('btn-download-zip').disabled = busy || !configured || !latest || urls.length === 0;
    $('btn-recheck').disabled = busy;

    var note = $('unsupported-note');
    if (!fsaOk) {
      note.style.display = '';
      note.textContent = '当前浏览器未开放「网页写文件夹」权限（File System Access API）。请使用上方的「下载新版 ZIP」+「打开扩展管理」手动安装。';
    } else {
      note.style.display = 'none';
    }
  }

  /* ---------- Actions ---------- */
  async function loadState() {
    busy = true;
    paint();
    try {
      var r = await bg({ type: 'pcg-update-check', force: true });
      state = (r && r.state) || { status: 'error', configured: false, error: (r && r.error) || '后台检查未响应' };
    } finally {
      busy = false;
      paint();
    }
  }

  async function pickFolder() {
    if (!canOneClick()) return;
    try {
      var handle = await window.showDirectoryPicker({ mode: 'readwrite' });
      var info = await verifyPluginDir(handle);
      dirHandle = handle;
      await idbSet(HANDLE_KEY, handle);
      showPickedDir('已选择：' + handle.name + '（v' + (info.ver || '?') + '）', false);
      setMsg('插件文件夹已记住，以后每次更新直接点「一键覆盖安装」即可。', 'ok');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      showPickedDir('所选目录缺少 manifest.json，请选插件根目录', true);
      setMsg('选择失败：' + (e && e.message ? e.message : String(e)), 'err');
    }
    paint();
  }

  function sha256Hex(buffer) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve('');
    return crypto.subtle.digest('SHA-256', buffer).then(function (digest) {
      return Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    });
  }

  async function fetchZipBuffer() {
    var urls = (state && Array.isArray(state.zipUrls)) ? state.zipUrls : [];
    var lastErr = null;
    for (var i = 0; i < urls.length; i++) {
      var url = urls[i];
      try {
        logLine('尝试下载：' + url);
        var res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var buf = await res.arrayBuffer();
        if (state.sha256) {
          var hex = await sha256Hex(buf);
          if (hex && hex.toLowerCase() !== String(state.sha256).toLowerCase()) throw new Error('SHA-256 校验失败');
        }
        return buf;
      } catch (e) {
        lastErr = e;
        logLine('下载失败：' + ((e && e.message) || e), 'warn');
      }
    }
    throw lastErr || new Error('没有可用的下载地址');
  }

  async function applyOneClick() {
    if (busy || !dirHandle || !state || !Array.isArray(state.zipUrls) || !state.zipUrls.length) return;
    busy = true;
    $('log').replaceChildren();
    setMsg('', '');
    setBar(0, 100, '准备下载…');
    paint();
    try {
      var perm = await queryPerm(dirHandle);
      if (perm !== 'granted') perm = await requestPerm(dirHandle);
      if (perm !== 'granted') throw new Error('未获得文件夹写入权限，请重新选择并允许修改文件');

      var buffer = await fetchZipBuffer();
      logLine('下载完成（' + buffer.byteLength.toLocaleString() + ' 字节）', 'ok');
      setBar(30, 100, '正在解析 ZIP…');

      var zip = readZip(buffer);
      var prefix = findManifestPrefix(zip);
      var entries = zip.entries.filter(function (e) {
        return !e.name.endsWith('/') && e.name.indexOf(prefix) === 0 && e.name.length > prefix.length;
      });
      var manifestEntry = entries.find(function (entry) { return entry.name === prefix + 'manifest.json'; });
      if (!manifestEntry) throw new Error('ZIP 内没有扩展清单');
      var target = JSON.parse(new TextDecoder().decode(await extractEntryBytes(zip, manifestEntry)));
      if (String(target.version || '') !== String(state.latest || '')) {
        throw new Error('安装包版本（' + (target.version || '?') + '）与更新清单（' + state.latest + '）不一致');
      }

      entries.sort(function (a, b) {
        var am = a.name.slice(prefix.length) === 'manifest.json' ? 1 : 0;
        var bm = b.name.slice(prefix.length) === 'manifest.json' ? 1 : 0;
        return am - bm;
      });

      logLine('开始覆盖写入 ' + entries.length + ' 个文件（manifest.json 最后写入）…');
      for (var i = 0; i < entries.length; i++) {
        var rel = entries[i].name.slice(prefix.length);
        var bytes = await extractEntryBytes(zip, entries[i]);
        await writeEntry(dirHandle, rel, bytes);
        setBar(30 + Math.round(((i + 1) / entries.length) * 65), 100, '写入 ' + (i + 1) + ' / ' + entries.length + '：' + rel);
      }

      setBar(100, 100, '写入完成，正在重载扩展并刷新游戏页…');
      logLine('写入完成，正在重载扩展…', 'ok');
      setMsg('更新安装完成，即将重载扩展并刷新游戏页面。', 'ok');

      var gameTabIds = [];
      try {
        var tabs = await chrome.tabs.query({ url: GAME_URLS });
        gameTabIds = (tabs || []).map(function (t) { return t.id; }).filter(function (id) { return typeof id === 'number'; });
      } catch (e) { /* ignore */ }
      var r = await bg({ type: 'pcg-update-reload', tabs: gameTabIds });
      if (!r || !r.ok) logLine('自动重载未响应，请到 chrome://extensions 手动点刷新。', 'warn');
    } catch (err) {
      logLine('安装失败：' + ((err && err.message) || err), 'err');
      setMsg('覆盖安装未完成：' + ((err && err.message) || err), 'err');
      setBar(0, 100, '已中止');
    } finally {
      busy = false;
      paint();
    }
  }

  async function downloadZipFallback() {
    if (busy || !state || !Array.isArray(state.zipUrls) || !state.zipUrls.length) return;
    busy = true;
    paint();
    setMsg('正在下载新版 ZIP…', '');
    try {
      var buf = await fetchZipBuffer();
      var blob = new Blob([buf], { type: 'application/zip' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = state.zipName || ('pokecatch-extension-v' + (state.latest || 'latest') + '.zip');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      setMsg('已下载完成，请到扩展管理页替换或重新加载 ZIP 解压后的目录。', 'ok');
    } catch (err) {
      setMsg('下载失败：' + ((err && err.message) || err), 'err');
    } finally {
      busy = false;
      paint();
    }
  }

  function openExtensionsPage() {
    try {
      chrome.tabs.create({ url: 'chrome://extensions/' }, function () {
        void chrome.runtime.lastError;
      });
      setMsg('已尝试打开扩展管理；若浏览器未跳转，请手动打开 chrome://extensions。', 'ok');
    } catch (e) {
      setMsg('当前浏览器不允许扩展代开管理页，请手动打开扩展程序页面。', 'warn');
    }
  }

  async function init() {
    $('btn-recheck').addEventListener('click', function () { void loadState(); });
    $('btn-pick').addEventListener('click', function () { void pickFolder(); });
    $('btn-apply').addEventListener('click', function () { void applyOneClick(); });
    $('btn-download-zip').addEventListener('click', function () { void downloadZipFallback(); });
    $('btn-open-ext').addEventListener('click', openExtensionsPage);

    if (canOneClick()) {
      var saved = await idbGet(HANDLE_KEY);
      if (saved) {
        dirHandle = saved;
        try {
          var p = await queryPerm(saved);
          if (p === 'granted') {
            var info = await verifyPluginDir(saved);
            showPickedDir('已记住：' + saved.name + '（v' + (info.ver || '?') + '）', false);
          } else {
            showPickedDir('已记住：' + saved.name + '（安装时会确认写入权限）', false);
          }
        } catch (e) {
          showPickedDir('已记住：' + saved.name, false);
        }
      }
    }

    await loadState();
  }

  void init();
})();

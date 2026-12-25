/* misaka版 v4.0：把嵌入的蛛模块 iframe 请求转交给蛛的内容脚本（farm.js 的 MegaFarmHandle），
   再把结果发回 iframe。布局用工具箱，功能用蛛模块。 */
(function () {
  'use strict';
  if (window.__pcgRelayInstalled) return;
  window.__pcgRelayInstalled = true;
  var origin = '';
  try { origin = chrome.runtime.getURL('').replace(/\/$/, ''); } catch (_) {}
  function replyExt(id, ok, value, error) {
    try {
      window.postMessage({ type: 'pcg-ext-response', id: id, ok: !!ok, value: value, error: error || '' }, location.origin);
    } catch (_) {}
  }
  function handleExtRequest(data) {
    var id = data.id, method = String(data.method || ''), payload = data.payload || {};
    if (method === 'update-state' || method === 'update-check' || method === 'update-open') {
      var msg = method === 'update-state'
        ? { type: 'pcg-update-state' }
        : method === 'update-check'
          ? { type: 'pcg-update-check', force: !!payload.force }
          : { type: 'pcg-update-open' };
      try {
        chrome.runtime.sendMessage(msg, function (resp) {
          var err = chrome.runtime.lastError;
          if (err) { replyExt(id, false, null, err.message || String(err)); return; }
          if (resp === undefined) { replyExt(id, false, null, '后台未响应'); return; }
          replyExt(id, true, resp);
        });
      } catch (e) { replyExt(id, false, null, String((e && e.message) || e)); }
      return;
    }
    if (method === 'storage-get') {
      var keys = payload.keys;
      try {
        chrome.storage.local.get(keys, function (values) {
          var err = chrome.runtime.lastError;
          if (err) { replyExt(id, false, null, err.message || String(err)); return; }
          replyExt(id, true, values || {});
        });
      } catch (e2) { replyExt(id, false, null, String((e2 && e2.message) || e2)); }
      return;
    }
    if (method === 'storage-set') {
      var items = payload.items && typeof payload.items === 'object' ? payload.items : {};
      try {
        chrome.storage.local.set(items, function () {
          var err = chrome.runtime.lastError;
          if (err) { replyExt(id, false, null, err.message || String(err)); return; }
          replyExt(id, true, true);
        });
      } catch (e3) { replyExt(id, false, null, String((e3 && e3.message) || e3)); }
      return;
    }
    replyExt(id, false, null, '不支持的操作：' + method);
  }
  window.addEventListener('message', function (event) {
    var data = event.data || {};
    // MAIN 世界的主面板与扩展后台之间的桥：读取/切换保活设置、检查更新、打开更新页
    if (event.origin === location.origin && data.type === 'pcg-ext-request' && typeof data.id === 'number') {
      handleExtRequest(data);
      return;
    }
    if (!origin || event.origin !== origin) return;
    if (data.type !== 'mega-frame-request' || typeof data.id !== 'number' || !data.request ||
        typeof data.request.type !== 'string' || data.request.type.indexOf('mega-') !== 0) return;
    var source = event.source;
    var reply = function (state) {
      try { source.postMessage({ type: 'mega-frame-response', id: data.id, state: state }, origin); } catch (_) {}
    };
    try {
      var handle = window.MegaFarmHandle;
      if (typeof handle !== 'function') { reply({ error: '扩展模块正在加载，请稍后再试。' }); return; }
      var result = handle(data.request);
      if (result && typeof result.then === 'function') {
        result.then(reply, function () { reply({ error: '本地读取失败，请重试。' }); });
      } else {
        reply(result);
      }
    } catch (e) {
      reply({ error: String(e && e.message || e) });
    }
  });
})();

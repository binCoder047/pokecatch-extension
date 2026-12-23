/* misaka版 v4.0：把嵌入的蛛模块 iframe 请求转交给蛛的内容脚本（farm.js 的 MegaFarmHandle），
   再把结果发回 iframe。布局用工具箱，功能用蛛模块。 */
(function () {
  'use strict';
  if (window.__pcgRelayInstalled) return;
  window.__pcgRelayInstalled = true;
  var origin = '';
  try { origin = chrome.runtime.getURL('').replace(/\/$/, ''); } catch (_) {}
  window.addEventListener('message', function (event) {
    if (!origin || event.origin !== origin) return;
    var data = event.data || {};
    if (data.type !== 'mega-frame-request' || typeof data.id !== 'number' || !data.request ||
        typeof data.request.type !== 'string' || data.request.type.indexOf('mega-') !== 0) return;
    var source = event.source;
    var reply = function (state) {
      try { source.postMessage({ type: 'mega-frame-response', id: data.id, state: state }, origin); } catch (_) {}
    };
    try {
      var handle = window.MegaFarmHandle;
      if (typeof handle !== 'function') { reply({ error: '蛛模块正在加载，请稍后再试。' }); return; }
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

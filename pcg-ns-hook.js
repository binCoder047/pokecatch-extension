/* misaka版 v4.0：最早执行的 MAIN-world 小钩子，只读捕获游戏模块表并挂到 window.__PCG_NS__。
   这样即使主工具箱脚本体积较大、或游戏提前冻结模块表，工具箱仍能拿到游戏接口，不依赖构建号、不会因游戏更新停用。
   v4.3 共存：检测独立蛛扩展是否在本页运行（蛛独有的 window.PCTravMain / __SPIDER_ROAD_NAMESPACE__，
   或已被蛛旧引擎占住且不可重定义的 __SPIDER_ROAD_NS__）。检测到后写入 <html data-pcg-spider="1">，
   Misaka 的重复内容脚本（交换筛选 / 孵蛋浮层 / 沙盒桥 / 地下计算引擎）会让路给蛛，避免双份脚本导致卡死。 */
(function () {
  'use strict';
  // 自身标记（供本扩展其它脚本识别 Misaka 已在运行）
  try { window.__PCG_MISAKA_HOOK__ = '4.3'; } catch (_) {}
  try { if (document.documentElement) document.documentElement.dataset.pcgMisaka = '1'; } catch (_) {}
  if (window.__PCG_NS_HOOK__) return;
  window.__PCG_NS_HOOK__ = true;
  var NS = null;
  try {
    Object.defineProperty(window, '__PCG_NS__', { get: function () { return NS; }, configurable: true });
  } catch (_) {}
  var isNs = function (o) {
    return !!o && typeof o === 'object' && 'STORY' in o && 'Adventure' in o && 'Game' in o && 'DAYTIME' in o && 'WEATHER' in o;
  };
  try {
    var nativeFreeze = Object.freeze;
    Object.freeze = new Proxy(nativeFreeze, {
      apply: function (target, receiver, args) {
        var value = Reflect.apply(target, receiver, args);
        try { if (!NS && isNs(value)) NS = value; } catch (_) {}
        return value;
      }
    });
  } catch (_) {}
  // ---- 检测独立蛛扩展 ----
  var spiderSeen = false;
  var hasSpider = function () {
    try {
      if (window.PCTravMain) return true;
      if (window.__SPIDER_ROAD_NAMESPACE__ === true) return true;
      var d = Object.getOwnPropertyDescriptor(window, '__SPIDER_ROAD_NS__');
      // 蛛的旧引擎用不可重定义的 defineProperty 占位；Misaka 自己的引擎占位时会写 __PCG_MISAKA_ENGINE__
      if (d && d.configurable === false && !window.__PCG_MISAKA_ENGINE__) return true;
    } catch (_) {}
    return false;
  };
  var markSpider = function () {
    if (spiderSeen || !hasSpider()) return;
    spiderSeen = true;
    try { if (document.documentElement) document.documentElement.dataset.pcgSpider = '1'; } catch (_) {}
  };
  try { markSpider(); } catch (_) {}
  // 蛛与 Misaka 的 document_start 脚本谁先执行不确定：稍后再查几次，确保在 document_idle（隔离脚本运行）前写好标记
  var tries = 0;
  var timer = setInterval(function () {
    try { markSpider(); } catch (_) {}
    if (spiderSeen || ++tries > 60) clearInterval(timer);
  }, 50);
  try { setTimeout(markSpider, 0); } catch (_) {}
  try { document.addEventListener('DOMContentLoaded', markSpider, { once: true }); } catch (_) {}
})();
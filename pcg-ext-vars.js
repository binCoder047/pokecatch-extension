/* misaka版 v4.0：把扩展资源地址交给页面（MAIN world 的工具脚本用它加载 back2 背景、侧边 Misaka 竖牌按钮与蛛模块 iframe）。
   v4.3：document_start 即写入 data-pcg-misaka 共存标记（独立蛛扩展会让出重复模块）；侧边按钮改用 v3.3 风格的 back1 无字竖牌。 */
(function () {
  'use strict';
  try { if (document.documentElement) document.documentElement.dataset.pcgMisaka = '1'; } catch (_) {}
  function apply() {
    try {
      var doc = document.documentElement;
      if (!doc) return false;
      var base = chrome.runtime.getURL('');
      doc.dataset.pcgMisaka = '1';
      doc.dataset.pcgExtBase = base;
      try {
        var manifest = chrome.runtime.getManifest();
        doc.dataset.pcgExtVersion = String(manifest.version || manifest.version_name || '');
      } catch (_) {}
      doc.style.setProperty('--pcg-panel-bg', 'url("' + chrome.runtime.getURL('assets/panel-back2.jpg') + '")');
      doc.style.setProperty('--pcg-btn-image', 'url("' + chrome.runtime.getURL('assets/misaka-pill.png') + '")');
      return true;
    } catch (_) { return false; }
  }
  if (!apply()) {
    document.addEventListener('DOMContentLoaded', apply, { once: true });
  }
})();
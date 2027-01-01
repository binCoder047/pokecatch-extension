// Exact-build gate. The adapter is statically compiled as a MAIN content script;
// no eval, inline script, remote code execution or page CSP changes are needed.
(() => {
  'use strict';
  const build = '95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336';
  const proto = Node.prototype, saved = Object.getOwnPropertyDescriptor(proto, 'appendChild');
  const state = window.__pcgSpeedBuild = { supported: false, note: '等待识别游戏版本', build };
  if (!saved?.writable || document.querySelector('script[src*="/bundle/app."]')) { state.note = '加速需刷新游戏后加载'; return; }
  const append = saved.value;
  let timer;
  function restore() { if (proto.appendChild === insert) Object.defineProperty(proto, 'appendChild', saved); clearTimeout(timer); }
  async function load(parent, tag) {
    let started = false;
    try {
      const response = await fetch(tag.src, { cache: 'force-cache', redirect: 'error', signal: AbortSignal.timeout(18000) });
      if (!response.ok) throw Error('主文件读取失败');
      const bytes = await response.arrayBuffer();
      const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (digest !== build || typeof window.__pcgSpeedBoot !== 'function') throw Error('当前构建未适配');
      state.supported = true;
      state.note = '当前构建已适配';
      // Keep the original tag available to tools that discover the build URL.
      tag.type = 'application/x-pcg-adapted';
      append.call(parent, tag);
      window.__pcgSpeedLoading = true;
      started = true;
      window.__pcgSpeedBoot();
      tag.dispatchEvent(new Event('load'));
    } catch (error) {
      state.supported = false;
      state.note = started ? '游戏初始化失败，请刷新游戏' : '沿用原游戏：' + error.message;
      if (!started) append.call(parent, tag);
      else tag.dispatchEvent(new Event('error'));
    } finally { window.__pcgSpeedLoading = false; }
  }
  function insert(node) {
    if (this === document.head && node instanceof HTMLScriptElement && new URL(node.src || location.href, location.href).origin === location.origin && /\/bundle\/app\.[a-f0-9]+\.js$/.test(new URL(node.src || location.href, location.href).pathname)) {
      restore();
      if (node.src === location.origin + '/bundle/app.' + build.slice(0, 10) + '.js' && document.body && !node.integrity) { void load(this, node); return node; }
      state.note = '当前构建未适配，沿用原游戏';
    }
    return append.call(this, node);
  }
  timer = setTimeout(restore, 30000);
  proto.appendChild = insert;
})();

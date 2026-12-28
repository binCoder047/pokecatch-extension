/* 扩展面板嵌入页公共工具：图片资源修正 + 局部 DOM 更新。
   旧工具箱页面迁移到 iframe 后没有页面同源的图片裁剪和 morph，这里统一补齐：
   - 修正 data: 图标与相对路径图标，设置正确的宽高，避免破图和图标过大/过小
   - 更新页面时只改变化的节点，保留滚动位置、焦点和折叠按钮，避免轮询刷新吞点击 */
(() => {
  'use strict';
  function detectOrigin() {
    try {
      if (window.parent && window.parent !== window && window.parent.PcgEmbedUtil?.origin) return window.parent.PcgEmbedUtil.origin;
    } catch (_) {}
    try {
      const list = Array.from(location.ancestorOrigins || []);
      const game = list.find((o) => /^https:\/\/(pokecatch-online\.(app|pages\.dev|netlify\.app))$/i.test(o));
      if (game) return game;
      const https = list.filter((o) => /^https:\/\//i.test(o));
      if (https.length) return https[https.length - 1];
    } catch (_) {}
    try {
      if (document.referrer) {
        const o = new URL(document.referrer).origin;
        if (/^https:\/\//i.test(o)) return o;
      }
    } catch (_) {}
    return 'https://pokecatch-online.app';
  }
  const origin = detectOrigin();
  const sprites = new Map();
  const jobs = new Map();
  function resolveUrl(src) {
    const s = String(src || '');
    if (!s || /^(data:|blob:|https?:|chrome-extension:|\/\/)/i.test(s)) return s;
    return origin + '/' + s.replace(/^\/+/, '');
  }
  function crop(src, abs) {
    if (jobs.has(src)) return jobs.get(src);
    const job = new Promise((resolve) => {
      const img = new Image();
      if (!/^data:/i.test(abs)) img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(0, 0, w, h).data;
          let x0 = w, y0 = h, x1 = -1, y1 = -1;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          if (x1 < 0) return resolve({ url: abs, w, h });
          const o = document.createElement('canvas');
          o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
          o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
          resolve({ url: o.toDataURL(), w: o.width, h: o.height });
        } catch (_) { resolve({ url: abs, w: img.naturalWidth || 32, h: img.naturalHeight || 32 }); }
      };
      img.onerror = () => resolve(null);
      img.src = abs;
    }).then((s) => { if (s) sprites.set(src, s); return s; });
    jobs.set(src, job);
    return job;
  }
  function paint(img, s) {
    if (!s) { img.style.visibility = 'hidden'; return; }
    const bw = +img.dataset.w || 30, bh = +img.dataset.h || 26, fit = Math.min(bw / s.w, bh / s.h);
    const k = img.dataset.px && fit >= 1 ? Math.floor(fit) : fit;
    img.src = s.url;
    img.style.width = Math.round(s.w * k) + 'px';
    img.style.height = Math.round(s.h * k) + 'px';
  }
  function hydrate(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('img[data-spr]').forEach((img) => {
      if (img.getAttribute('src')) return;
      const src = img.dataset.spr || '';
      if (!src) return;
      const hit = sprites.get(src);
      if (hit) { paint(img, hit); return; }
      crop(src, resolveUrl(src)).then((s) => { if (s) paint(img, s); else img.style.visibility = 'hidden'; });
    });
    root.querySelectorAll('img[src]').forEach((img) => {
      const s = img.getAttribute('src') || '';
      if (/^assets\//.test(s)) img.setAttribute('src', resolveUrl(s));
    });
  }
  const isInjected = (n) => !!(n && n.nodeType === 1 && n.hasAttribute && n.hasAttribute('data-pcg-fui'));
  function compatible(x, y) {
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) return false;
    if (x.nodeType === 1 && ['spr', 'w', 'h'].some((k) => x.dataset[k] !== y.dataset[k])) return false;
    return true;
  }
  function syncAttrs(x, y) {
    const painted = x.dataset && x.dataset.spr != null;
    for (const { name } of [...x.attributes]) {
      if (y.hasAttribute(name)) continue;
      if (painted && (name === 'src' || name === 'style')) continue;
      if (x.tagName === 'DETAILS' && name === 'open') continue;
      x.removeAttribute(name);
    }
    for (const { name, value } of [...y.attributes]) if (x.getAttribute(name) !== value) x.setAttribute(name, value);
  }
  function syncForm(x, y) {
    if (x === document.activeElement) return;
    if (x.tagName === 'INPUT') {
      const ty = String(x.getAttribute('type') || 'text').toLowerCase();
      if (ty === 'checkbox' || ty === 'radio') {
        const want = y.hasAttribute('checked');
        if (x.checked !== want) x.checked = want;
      } else if (ty !== 'file') {
        const want = y.getAttribute('value');
        if (want != null && x.value !== want) x.value = want;
      }
    } else if (x.tagName === 'TEXTAREA') {
      if (x.value !== (y.value || '')) x.value = y.value || '';
    } else if (x.tagName === 'SELECT') {
      const opt = [...y.options].find((o) => o.hasAttribute('selected')) || y.options[0];
      const want = opt ? opt.value : '';
      if (x.value !== want) x.value = want;
    }
  }
  function patch(to, from) {
    if (!to || !from) return;
    const olds = [...to.childNodes].filter((n) => !isInjected(n));
    const news = [...from.childNodes];
    const len = Math.max(olds.length, news.length);
    for (let i = 0; i < len; i++) {
      const x = olds[i], y = news[i];
      if (!x && y) { to.appendChild(y.cloneNode(true)); continue; }
      if (x && !y) { x.remove(); continue; }
      if (!compatible(x, y)) { to.replaceChild(y.cloneNode(true), x); continue; }
      if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      syncAttrs(x, y);
      patch(x, y);
      syncForm(x, y);
    }
  }
  function patchHTML(root, html) {
    if (!root) return;
    const tpl = document.createElement('template');
    tpl.innerHTML = html || '';
    patch(root, tpl.content);
  }
  window.PcgEmbedUtil = { origin, resolveUrl, hydrate, patch, patchHTML };
})();

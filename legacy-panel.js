/* 通用旧页面迁移面板：把工具箱原有页面 HTML 渲染到扩展面板，并把点击/输入回放给 MAIN world 桥。
   用于 章节 / 图鉴 / 异色 / 推币机（派驻到游戏城模块的推币机页签）。 */
(() => {
  'use strict';
  const GAME_ORIGIN = (() => { try { return location.ancestorOrigins?.[0] || (document.referrer ? new URL(document.referrer).origin : ''); } catch (_) { return ''; } })() || 'https://pokecatch-online.app';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let cssReady = false;
  function ensureStyle() {
    if (!cssReady) {
      cssReady = true;
      if (!document.getElementById('pcg-legacy-css')) {
        const link = document.createElement('link');
        link.id = 'pcg-legacy-css';
        link.rel = 'stylesheet';
        link.href = 'train-panel.css';
        (document.head || document.documentElement).appendChild(link);
      }
      if (!document.getElementById('pcg-legacy-style')) {
        const st = document.createElement('style');
        st.id = 'pcg-legacy-style';
        st.textContent = `
.pcg-legacy-back{display:flex;gap:6px;margin-bottom:7px}
.pcg-legacy-back button{display:inline-flex;align-items:center;gap:4px;min-height:28px;padding:0 10px;border:1px solid #6f5944;border-radius:8px;background:rgba(48,40,34,.92);color:#f5ead8;cursor:pointer;font:inherit;font-size:12px}
.pcg-legacy-back button:hover{border-color:#e2b94d}
.pcg-legacy-iframe{display:block;width:100%;height:620px;border:0;background:transparent}
.pcg-legacy-err{padding:10px 8px;color:#ff9b9b;font-size:12px}
.pcg-legacy-loading{padding:18px 8px;text-align:center;color:var(--muted,#cfc2ae);font-size:12px}
`;
        (document.head || document.documentElement).appendChild(st);
      }
    }
  }
  function fixAssets(node) {
    try {
      node.querySelectorAll('img[data-spr]').forEach((img) => {
        if (img.getAttribute('src')) return;
        const rel = img.getAttribute('data-spr') || '';
        if (rel) img.setAttribute('src', GAME_ORIGIN + '/' + rel.replace(/^\/+/, ''));
      });
      node.querySelectorAll('img[src]').forEach((img) => {
        const s = img.getAttribute('src') || '';
        if (/^assets\//.test(s)) img.setAttribute('src', GAME_ORIGIN + '/' + s);
      });
    } catch (_) {}
  }
  function pathOf(root, node) {
    const path = [];
    let cur = node;
    while (cur && cur !== root) {
      const parent = cur.parentNode;
      if (!parent) return null;
      const idx = Array.prototype.indexOf.call(parent.childNodes, cur);
      if (idx < 0) return null;
      path.unshift(idx);
      cur = parent;
    }
    return cur === root ? path : null;
  }
  function nodeAt(root, path) {
    let cur = root;
    for (const i of path || []) {
      cur = cur && cur.childNodes ? cur.childNodes[i] : null;
      if (!cur) return null;
    }
    return cur;
  }
  function mount(send, page, container, moduleEl) {
    if (!send || !container) return { refresh() {}, poll() {} };
    ensureStyle();
    let html = '', embed = '', err = '', busy = false, lastOut = '';
    let inputTimer = null;
    let interval = null;
    const scopeOf = () => container.closest('.casino-scroll') || container;
    function visible() {
      if (window.pcgEmbedVisible && !window.pcgEmbedVisible()) return false;
      if (!moduleEl || moduleEl.hidden) return false;
      const sc = scopeOf();
      if (sc && sc.hidden) return false;
      return true;
    }
    async function op(options) {
      try { return await send('mega-mine-ui-op', { options: { page, ...options } }); }
      catch (e) { return { ok: false, error: String(e?.message || e) }; }
    }
    function isTyping() {
      const ae = document.activeElement;
      return !!(ae && container.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName));
    }
    function applyResult(r) {
      if (!r) { err = '界面服务没有响应。'; paint(); return; }
      if (r.ok === false || r.error) { err = String(r.error || '操作失败'); paint(); return; }
      err = '';
      if (r.embed) { embed = String(r.embed); html = ''; paint(); return; }
      embed = '';
      html = r.html || '';
      paint();
    }
    function paint() {
      const activeRoot = container.querySelector('.pcg-legacy-root');
      let activePath = null, s0 = null, s1 = null;
      if (activeRoot && document.activeElement && activeRoot.contains(document.activeElement)) {
        activePath = pathOf(activeRoot, document.activeElement);
        try { s0 = document.activeElement.selectionStart; s1 = document.activeElement.selectionEnd; } catch (_) {}
      }
      let out = '';
      if (embed === 'mega') {
        out = `<div class="pcg-legacy-back"><button type="button" data-pcg-legacy-back="1">← 返回图鉴</button></div><iframe class="pcg-legacy-iframe" src="panel.html?pcg=1&group=single&mod=mega" title="Mega 石自动刷"></iframe>`;
      } else if (err && !html) {
        out = `<div class="pcg-legacy-err">${esc(err)}</div>`;
      } else if (html) {
        out = `${err ? `<div class="pcg-legacy-err">${esc(err)}</div>` : ''}<div class="pcg-train-root pcg-legacy-root">${html}</div>`;
      } else {
        out = `<div class="pcg-legacy-loading">正在读取页面数据…</div>`;
      }
      if (out === lastOut) return;
      lastOut = out;
      container.innerHTML = out;
      fixAssets(container);
      try { window.PcgFold?.decorate(container, page); } catch (_) {}
      if (activePath && activePath.length) {
        try {
          const nr = container.querySelector('.pcg-legacy-root');
          const el = nr && nodeAt(nr, activePath);
          if (el && el.focus) { el.focus({ preventScroll: true }); if (s0 != null && el.setSelectionRange) el.setSelectionRange(s0, s1); }
        } catch (_) {}
      }
    }
    async function refresh(force = false) {
      if (!visible()) return;
      if (!force && (busy || isTyping())) return;
      busy = true;
      try {
        const r = await op({ op: 'state' });
        if (visible()) applyResult(r);
      } finally { busy = false; }
    }
    async function sendAction(options) {
      const r = await op(options);
      if (visible()) applyResult(r);
    }
    function activePathOf(target) {
      const root = container.querySelector('.pcg-legacy-root');
      if (!root || !target || !root.contains(target)) return null;
      return pathOf(root, target);
    }
    container.addEventListener('click', (ev) => {
      const back = ev.target.closest?.('[data-pcg-legacy-back]');
      if (back) { void sendAction({ op: 'setview', view: 'mons' }); return; }
      if (ev.target.closest?.('[data-help]')) return;
      const a = ev.target.closest?.('a[href]');
      if (a) {
        const href = a.getAttribute('href') || '';
        if (/^https?:/i.test(href)) { ev.preventDefault(); try { window.open(href, '_blank', 'noopener'); } catch (_) {} return; }
      }
      const path = activePathOf(ev.target);
      if (!path) return;
      void sendAction({ op: 'click', path });
    });
    container.addEventListener('input', (ev) => {
      const t = ev.target;
      if (!t || !/^(INPUT|TEXTAREA)$/.test(t.tagName)) return;
      if (t.type === 'checkbox' || t.type === 'radio') return;
      const path = activePathOf(t);
      if (!path) return;
      clearTimeout(inputTimer);
      const value = t.value;
      inputTimer = setTimeout(() => { void sendAction({ op: 'input', path, value }); }, 90);
    });
    container.addEventListener('change', (ev) => {
      const t = ev.target;
      if (!t) return;
      const path = activePathOf(t);
      if (!path) return;
      const value = (t.type === 'checkbox' || t.type === 'radio') ? !!t.checked : t.value;
      void sendAction({ op: 'change', path, value });
    });
    if (!interval) {
      interval = setInterval(() => {
        if (!visible() || document.visibilityState === 'hidden') return;
        void refresh();
      }, 900);
    }
    refresh(true);
    return {
      refresh() { void refresh(true); },
      poll() { void refresh(); },
    };
  }
  window.PcgLegacyPanel = { mount };
})();

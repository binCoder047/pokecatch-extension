/* 通用旧页面迁移面板：把工具箱原有页面 HTML 渲染到扩展面板，并把点击/输入回放给 MAIN world 桥。
   用于 章节 / 图鉴 / 异色 / 推币机（派驻到游戏城模块的推币机页签）。 */
(() => {
  'use strict';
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
      if (window.PcgEmbedUtil) { window.PcgEmbedUtil.hydrate(node); return; }
      node.querySelectorAll('img[data-spr]').forEach((img) => {
        if (img.getAttribute('src')) return;
        const rel = img.getAttribute('data-spr') || '';
        if (rel) img.setAttribute('src', /^(data:|https?:)/i.test(rel) ? rel : 'https://pokecatch-online.app/' + rel.replace(/^\/+/, ''));
      });
      node.querySelectorAll('img[src]').forEach((img) => {
        const s = img.getAttribute('src') || '';
        if (/^assets\//.test(s)) img.setAttribute('src', 'https://pokecatch-online.app/' + s);
      });
    } catch (_) {}
  }
  const isInjected = (n) => !!(n && n.nodeType === 1 && n.hasAttribute('data-pcg-fui'));
  function pathOf(root, node) {
    const path = [];
    let cur = node;
    while (cur && cur !== root) {
      const parent = cur.parentNode;
      if (!parent) return null;
      // 折叠箭头等面板自己插入的节点不参与路径计数，否则 MAIN world 回放会点错元素
      let idx = 0, found = false;
      for (const c of parent.childNodes) {
        if (c === cur) { found = true; break; }
        if (!isInjected(c)) idx++;
      }
      if (!found) return null;
      path.unshift(idx);
      cur = parent;
    }
    return cur === root ? path : null;
  }
  function nodeAt(root, path) {
    let cur = root;
    for (const i of path || []) {
      if (!cur || !cur.childNodes) return null;
      let count = 0, next = null;
      for (const c of cur.childNodes) {
        if (isInjected(c)) continue;
        if (count === i) { next = c; break; }
        count++;
      }
      cur = next;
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
    let actionSeq = 0;
    let pickDrag = null, dragSuppressUntil = 0;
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
      if (!ae || !container.contains(ae)) return false;
      if (ae.tagName === 'TEXTAREA') return true;
      if (ae.tagName === 'INPUT') return !/^(checkbox|radio|button|submit|reset|file|range|color)$/i.test(ae.type || 'text');
      return ae.tagName === 'SELECT';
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
      const util = window.PcgEmbedUtil;
      // 局部更新旧页面内容，保留滚动位置、焦点、原生 details 状态和折叠按钮
      if (html && embed !== 'mega' && activeRoot && util) {
        let errEl = container.querySelector('.pcg-legacy-err');
        if (err) {
          if (!errEl) { errEl = document.createElement('div'); errEl.className = 'pcg-legacy-err'; container.insertBefore(errEl, activeRoot); }
          if (errEl.textContent !== err) errEl.textContent = err;
        } else if (errEl) errEl.remove();
        util.patchHTML(activeRoot, html);
        fixAssets(activeRoot);
        try { window.PcgFold?.decorate(container, page); } catch (_) {}
        if (activePath && activePath.length) {
          try {
            const el = nodeAt(activeRoot, activePath);
            if (el && el.focus) { el.focus({ preventScroll: true }); if (s0 != null && el.setSelectionRange) el.setSelectionRange(s0, s1); }
          } catch (_) {}
        }
        return;
      }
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
      const seq = actionSeq;
      try {
        const r = await op({ op: 'state' });
        if (visible() && seq === actionSeq) applyResult(r);
      } finally { busy = false; }
    }
    async function sendAction(options) {
      const seq = ++actionSeq;
      const r = await op(options);
      if (visible() && seq === actionSeq) applyResult(r);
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
      if (Date.now() < dragSuppressUntil && ev.target.closest?.('.cc-chip[data-shpick]')) return;
      // 复选框/下拉/输入框交给 change/input 回放，避免 click + change 双发导致状态被切换两次
      if (ev.target.closest?.('input, select, textarea')) return;
      const lab = ev.target.closest?.('label');
      if (lab && lab.querySelector('input, select, textarea')) return;
      const a = ev.target.closest?.('a[href]');
      if (a) {
        const href = a.getAttribute('href') || '';
        if (/^https?:/i.test(href)) { ev.preventDefault(); try { window.open(href, '_blank', 'noopener'); } catch (_) {} return; }
      }
      const path = activePathOf(ev.target);
      if (!path) return;
      void sendAction({ op: 'click', path });
    });
    container.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const row = ev.target.matches?.('.cc-dexrow') ? ev.target : null;
      if (!row) return;
      ev.preventDefault(); ev.stopPropagation();
      const path = activePathOf(row);
      if (path) void sendAction({ op: 'click', path });
    });
    container.addEventListener('pointerdown', (ev) => {
      const chip = ev.target.closest?.('.cc-chips .cc-chip[data-shpick]');
      if (!chip || ev.button !== 0 || !container.contains(chip)) return;
      pickDrag = { id: ev.pointerId, chip, x0: ev.clientX, y0: ev.clientY, on: false };
    });
    window.addEventListener('pointermove', (ev) => {
      if (!pickDrag || ev.pointerId !== pickDrag.id) return;
      if (!pickDrag.on) {
        if (Math.hypot(ev.clientX - pickDrag.x0, ev.clientY - pickDrag.y0) < 6) return;
        pickDrag.on = true;
        pickDrag.chip.classList.add('cc-dragging');
        pickDrag.chip.style.pointerEvents = 'none';
      }
      ev.preventDefault();
      const list = pickDrag.chip.closest('.cc-chips');
      if (!list) return;
      const target = [...list.querySelectorAll('.cc-chip[data-shpick]')].find((c) => {
        if (c === pickDrag.chip) return false;
        const r = c.getBoundingClientRect();
        return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
      });
      if (!target) return;
      const r = target.getBoundingClientRect();
      const before = ev.clientY < r.top + r.height / 2 || (ev.clientY <= r.bottom && ev.clientX < r.left + r.width / 2);
      list.insertBefore(pickDrag.chip, before ? target : target.nextSibling);
    }, { passive: false });
    const endPickDrag = (ev) => {
      if (!pickDrag || ev.pointerId !== pickDrag.id) return;
      const { on, chip } = pickDrag;
      pickDrag = null;
      if (!on) return;
      chip.classList.remove('cc-dragging');
      chip.style.pointerEvents = '';
      dragSuppressUntil = Date.now() + 400;
      const list = chip.closest('.cc-chips');
      const ids = list ? [...list.querySelectorAll('.cc-chip[data-shpick]')].map((c) => +c.dataset.shpick).filter(Boolean) : [];
      if (ids.length) void sendAction({ op: 'setpickorder', ids });
    };
    window.addEventListener('pointerup', endPickDrag);
    window.addEventListener('pointercancel', endPickDrag);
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
    if (page === 'shiny') {
      // 旧「可以是哪只」只在旧折叠状态 sec:shiny:canbe 为展开时才输出内容，需要把面板折叠状态同步回 MAIN world
      window.addEventListener('pcg-fold-change', (ev) => {
        const detail = ev.detail || {};
        if (!String(detail.key || '').startsWith('sec:shiny:')) return;
        void sendAction({ op: 'setfold', key: detail.key, open: !!detail.open });
      });
      const open = !(window.PcgFold && !window.PcgFold.isOpen('sec:shiny:canbe'));
      void op({ op: 'setfold', key: 'sec:shiny:canbe', open }).then((r) => { if (visible() && r) applyResult(r); });
    }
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

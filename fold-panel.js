/* 迁移页面的子卡片折叠：自动给 .cc-sec（旧页面）、.pcm-sec（新地下面板）等卡片加展开/折叠按钮 */
(() => {
  'use strict';
  const KEY = 'pcgFoldOpenSectionsV3';
  let cache = null;
  let styleDone = false;
  const CHEV = '<svg class="cc-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/[0-9]+/g, '#');
  function state() {
    if (cache) return cache;
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      cache = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch (_) { cache = {}; }
    return cache;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch (_) {} }
  function isOpen(key) { return state()[key] !== false; }
  function ensureStyle() {
    if (styleDone) return;
    styleDone = true;
    if (document.getElementById('pcg-fold-style')) return;
    const st = document.createElement('style');
    st.id = 'pcg-fold-style';
    st.textContent = `
.pcm-fold-toggle{display:inline-flex;align-items:center;justify-content:center;flex:none;width:20px;height:20px;margin:0 4px 0 -2px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--muted,#cfc2ae);cursor:pointer;vertical-align:middle}
.pcm-fold-toggle:hover{background:rgba(255,255,255,.08);color:#f5ead8}
.pcm-fold-toggle svg{width:13px;height:13px;transition:transform .15s}
.pcm-fold-toggle[aria-expanded="false"] svg{transform:rotate(-90deg)}
.pcm-fold-head{cursor:pointer;user-select:none}
.pcm-sec.pcm-folded > :not(h3){display:none!important}
.pcm-sec.pcm-folded > h3{margin-bottom:0}
body.pcg-embed .pcm-fold-toggle{background:transparent!important;border:0!important;box-shadow:none!important;color:var(--muted,#cfc2ae)!important;width:20px!important;height:20px!important;min-height:0!important;padding:0!important;margin:0 4px 0 -2px!important}
`;
    try { (document.head || document.documentElement).appendChild(st); } catch (_) {}
  }
  function applyState(key) {
    const open = isOpen(key);
    const btns = document.querySelectorAll('[data-pcg-fold-key]');
    btns.forEach((btn) => {
      if (btn.dataset.pcgFoldKey !== key) return;
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? '折叠' : '展开');
      btn.title = open ? '折叠' : '展开';
      const card = btn.closest('.pcm-sec, .cc-sec, .cc-ugs, .cc-ugauto, .cc-castauto-panel');
      if (card) {
        if (card.classList.contains('pcm-sec')) card.classList.toggle('pcm-folded', !open);
        else card.classList.toggle('cc-folded', !open);
      }
    });
  }
  function toggle(key) {
    state()[key] = !isOpen(key);
    save();
    applyState(key);
    try { window.dispatchEvent(new CustomEvent('pcg-fold-change', { detail: { key, open: isOpen(key) } })); } catch (_) {}
  }
  function decorate(root, context) {
    if (!root) return;
    ensureStyle();
    const scope = String(context || 'page');
    const seen = new Map();
    const keyOf = (base) => { const n = seen.get(base) || 0; seen.set(base, n + 1); return n ? `${base}#${n}` : base; };
    function add(card, head, base, cls) {
      if (!card || !head) return;
      const key = card.dataset.foldName || keyOf(`${scope}:${base}`);
      const open = isOpen(key);
      let btn = head.querySelector('.cc-fold-toggle, .pcm-fold-toggle');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = cls;
        btn.innerHTML = CHEV;
        head.insertBefore(btn, head.firstChild);
      }
      btn.dataset.pcgFoldKey = key;
      btn.setAttribute('data-pcg-fui', '1');
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? '折叠' : '展开');
      btn.title = open ? '折叠' : '展开';
      head.classList.add(cls === 'pcm-fold-toggle' ? 'pcm-fold-head' : 'cc-fold-head');
      card.classList.add(cls === 'pcm-fold-toggle' ? 'pcm-foldable' : 'cc-foldable');
      if (cls === 'pcm-fold-toggle') card.classList.toggle('pcm-folded', !open);
      else card.classList.toggle('cc-folded', !open);
    }
    // 旧工具箱页面：.cc-sec / .cc-ugs / .cc-ugauto / .cc-castauto-panel
    root.querySelectorAll('.cc-sec').forEach((card) => {
      if (card.classList.contains('cc-empty')) return;
      if (card.tagName === 'DETAILS') return;
      const head = card.firstElementChild;
      if (!head || !head.classList.contains('cc-label') || head.querySelector('[data-drops-toggle], .cc-foldbtn')) return;
      const title = norm(head.querySelector('span')?.textContent || head.textContent);
      add(card, head, `sec:${title}`, 'cc-fold-toggle');
    });
    root.querySelectorAll('.cc-ugs').forEach((card) => {
      const head = card.querySelector(':scope > .cc-ughd');
      if (!head) return;
      const raw = head.querySelector('b')?.textContent || head.textContent;
      add(card, head, `bay:${norm(raw.split('·')[0])}`, 'cc-fold-toggle');
    });
    root.querySelectorAll('.cc-ugauto').forEach((card) => {
      const head = card.querySelector(':scope > .cc-ugauto-hd');
      if (head) add(card, head, 'ugauto', 'cc-fold-toggle');
    });
    root.querySelectorAll('.cc-castauto-panel').forEach((card) => {
      const head = card.querySelector(':scope > .cc-castauto-head');
      if (head) add(card, head, 'castauto', 'cc-fold-toggle');
    });
    // 新面板自定义卡片：地下通道等模块的 .pcm-sec
    root.querySelectorAll('.pcm-sec').forEach((card) => {
      if (card.tagName === 'DETAILS') return;
      const head = card.querySelector(':scope > h3');
      if (!head) return;
      const title = norm(head.querySelector('span')?.textContent || head.textContent);
      if (!title) return;
      add(card, head, `pcm:${title}`, 'pcm-fold-toggle');
    });
  }
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest?.('[data-pcg-fold-key]');
    if (btn) {
      ev.preventDefault();
      ev.stopPropagation();
      toggle(btn.dataset.pcgFoldKey);
      return;
    }
    const head = ev.target.closest?.('.cc-fold-head, .pcm-fold-head');
    if (head && !ev.target.closest('button, a, input, select, textarea, label')) {
      const b = head.querySelector('[data-pcg-fold-key]');
      if (b) {
        ev.preventDefault();
        ev.stopPropagation();
        toggle(b.dataset.pcgFoldKey);
      }
    }
  }, true);
  window.PcgFold = { decorate, toggle, isOpen };
})();

/* 对战预测面板模块：原生战斗卡片由 MAIN world 桥渲染（复用工具箱对战引擎），
   扫荡/日常/模拟/自定义模拟/循环视图通过嵌套 panel 子页面展示各自模块。 */
(() => {
  'use strict';
  const EMBED_VIEWS = ['sweep', 'daily', 'sim', 'train', 'loop'];
  const VIEW_LABELS = [['all', '全部'], ['raid', '活动'], ['zone', '传说'], ['elite', '精英'], ['league', '联盟'], ['gym', '开荒'], ['sweep', '扫荡'], ['daily', '日常'], ['sim', '模拟'], ['train', '自定义模拟'], ['loop', '循环']];
  let send = null, moduleEl = null, rootEl = null;
  let html = '', embedView = null, err = '', busy = false, busyOther = false, busyKey = '', lastOut = '';
  let options = { ignoreMining: false, autoBan: true, borrowFriend: true }, progress = null;
  let pollTimer = null, askTimer = null;
  let reqId = 0;

  function ensureStyle() {
    if (!document.getElementById('pcg-battle-css')) {
      const link = document.createElement('link');
      link.id = 'pcg-battle-css';
      link.rel = 'stylesheet';
      link.href = 'train-panel.css';
      (document.head || document.documentElement).appendChild(link);
    }
    if (document.getElementById('pcg-battle-shell-style')) return;
    const st = document.createElement('style');
    st.id = 'pcg-battle-shell-style';
    st.textContent = `
.pcg-battle-wrap{padding:8px 10px 14px;color:var(--text,#f5ead8);font-size:12px;line-height:1.45}
.pcg-battle-embed-frame{display:block;width:100%;height:640px;border:0;margin-top:8px;background:transparent}
.pcg-battle-status{margin:4px 0 7px;color:var(--muted,#cfc2ae);font-size:11.5px}
.pcg-battle-status.bad{color:#ff9b9b}
.pcg-battle-status.warn{color:#f4d267}
.pcg-battle-progress{height:7px;margin:4px 0 8px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden}
.pcg-battle-progress>i{display:block;height:100%;background:linear-gradient(90deg,#d8a72f,#f4d267);transition:width .25s}
.pcg-battle-progress.indet>i{width:35%;animation:pcg-battle-indet 1.1s ease-in-out infinite}
@keyframes pcg-battle-indet{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}
.pcg-battle-empty{padding:18px 8px;text-align:center;color:var(--muted,#cfc2ae)}
body.pcg-mod-battle .casino-scroll{overflow-y:auto!important;max-height:100%!important;min-height:0!important}
`;
    try { (document.head || document.documentElement).appendChild(st); } catch (_) {}
  }
  async function op(options) {
    if (!send) return null;
    try { return await send('mega-mine-battle-op', { options }); }
    catch (e) { return { ok: false, error: String(e?.message || e) }; }
  }
  function visible() {
    if (window.pcgEmbedVisible && !window.pcgEmbedVisible()) return false;
    return !!(moduleEl && !moduleEl.hidden);
  }
  function isTyping() {
    const ae = document.activeElement;
    if (!ae || !rootEl || !rootEl.contains(ae)) return false;
    if (ae.tagName === 'TEXTAREA') return true;
    if (ae.tagName === 'INPUT') return !/^(checkbox|radio|button|submit|reset|file|range|color)$/i.test(ae.type || 'text');
    return ae.tagName === 'SELECT';
  }
  function fixAssets(node) {
    try { if (window.PcgEmbedUtil) window.PcgEmbedUtil.hydrate(node); } catch (_) {}
  }
  function embedSrc(view) {
    if (view === 'sweep' || view === 'daily') return `panel.html?pcg=1&group=single&mod=elite&sub=${view}`;
    if (view === 'sim') return 'panel.html?pcg=1&group=single&mod=elite&sub=all';
    if (view === 'train') return 'panel.html?pcg=1&group=single&mod=train';
    if (view === 'loop') return 'panel.html?pcg=1&group=single&mod=loop';
    return 'panel.html?pcg=1&group=single&mod=elite&sub=all';
  }
  function renderTabbar(active) {
    return `<div class="pcg-train-root"><div class="cc-btviews"><div class="cc-seg cc-wide cc-turns cc-views" role="group">${VIEW_LABELS.map(([k, label]) => `<button type="button" data-bp-view="${k}"${k === active ? ' class="cc-sel"' : ''}>${label}</button>`).join('')}</div></div></div>`;
  }
  function renderAll() {
    let h = '';
    if (embedView) {
      h += renderTabbar(embedView);
      h += `<iframe class="pcg-battle-embed-frame" src="${embedSrc(embedView)}" title="${VIEW_LABELS.find(([k]) => k === embedView)?.[1] || embedView}"></iframe>`;
      return h;
    }
    if (err) h += `<div class="pcg-battle-status bad">${String(err).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))}</div>`;
    const waits = !!progress?.waits;
    const waitMsg = (() => {
      const why = progress?.waitWhy || '';
      if (why === 'hidden') return '游戏页面在后台：请保持游戏页面在前台，恢复后会自动继续计算…';
      if (why === 'title') return '游戏还在标题页：进入游戏后会自动继续计算…';
      if (why === 'parked') return '游戏当前不在冒险页面：请回到冒险页面后会自动继续计算…';
      if (why === 'catchup') return '等待游戏结算离开时间：请回到冒险页面，结算后会自动继续计算…';
      return '等待游戏继续：回到冒险页面后会自动继续计算…';
    })();
    if (waits) h += `<div class="pcg-battle-status warn">${waitMsg}</div>`;
    else if (busyOther) h += `<div class="pcg-battle-status">正在计算另一场对战${busyKey ? '（' + busyKey + '）' : ''}…</div>`;
    else if (busy) h += `<div class="pcg-battle-status">正在模拟对战…</div>`;
    if (busy || waits) {
      const p = progress && Number.isFinite(progress.pct) ? progress.pct : null;
      const pctText = progress && progress.total ? ` ${progress.done}/${progress.total}` : '';
      h += `<div class="pcg-battle-progress${p == null ? ' indet' : ''}"><i${p != null ? ` style="width:${p}%"` : ''}></i></div>`;
      if (progress && progress.total) h += `<div class="pcg-battle-status">${waits ? '等待中' : '模拟进度'}${pctText}</div>`;
    }
    if (html) h += `<div class="pcg-train-root">${html}</div>`;
    else if (!err) h += `<div class="pcg-battle-empty">正在读取对战数据…</div>`;
    return h;
  }
  function paint() {
    if (!rootEl) return;
    const ae = document.activeElement;
    let fk = null, s0 = null, s1 = null;
    if (ae && rootEl.contains(ae)) {
      const ask = ae.getAttribute?.('data-try-ask');
      if (ask) fk = 'ask:' + ask;
      else if (ae.hasAttribute?.('data-raid-min')) fk = 'raid-min';
      else if (ae.hasAttribute?.('data-bp-view')) fk = 'pk:' + (ae.getAttribute('data-bp-view') || '');
      try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (_) {}
    }
    const out = renderAll();
    if (out === lastOut) return;
    lastOut = out;
    if (window.PcgEmbedUtil) window.PcgEmbedUtil.patchHTML(rootEl, out);
    else rootEl.innerHTML = out;
    fixAssets(rootEl);
    try { window.PcgFold?.decorate(rootEl, 'battle:' + (embedView || 'native')); } catch (_) {}
    if (fk) {
      try {
        const el = fk === 'raid-min' ? rootEl.querySelector('[data-raid-min]')
          : fk.startsWith('ask:') ? [...rootEl.querySelectorAll('[data-try-ask]')].find((x) => x.getAttribute('data-try-ask') === fk.slice(4))
          : [...rootEl.querySelectorAll('[data-bp-view]')].find((x) => x.getAttribute('data-bp-view') === fk.slice(3));
        if (el) { el.focus({ preventScroll: true }); if (s0 != null && el.setSelectionRange) el.setSelectionRange(s0, s1); }
      } catch (_) {}
    }
  }
  function applyResult(r) {
    if (!r) { err = '对战服务没有响应。'; paint(); return; }
    if (r.ok === false || r.error) { err = String(r.error || '读取对战页失败'); paint(); return; }
    err = '';
    if (r.options) options = { ...options, ...r.options };
    progress = r.progress || null;
    if (r.embedView) {
      embedView = r.embedView;
      busy = false; busyOther = false; busyKey = '';
      progress = null;
      paint();
      return;
    }
    html = r.html || '';
    busy = !!r.busy;
    busyOther = !!r.busyKey && !busy;
    busyKey = r.busyKey || '';
    paint();
  }
  async function refreshState(force = false) {
    if (!visible() || embedView) return;
    if (!force && isTyping()) return;
    const r = await op({ op: 'state' });
    if (visible() && !embedView) applyResult(r);
  }
  async function act(payload, force = true) {
    const r = await op({ op: 'act', ...payload });
    if (!visible()) return r;
    if (r?.ok !== false && !r?.error && r?.embedView) {
      embedView = r.embedView;
      paint();
      return r;
    }
    applyResult(r);
    return r;
  }
  function handleView(v) {
    if (!v) return;
    if (EMBED_VIEWS.includes(v)) { embedView = v; err = ''; paint(); return; }
    embedView = null;
    void act({ kind: 'view', value: v });
  }
  function bindEvents() {
    if (!rootEl || rootEl.dataset.bpBound) return;
    rootEl.dataset.bpBound = '1';
    rootEl.addEventListener('click', (ev) => {
      const bp = ev.target.closest?.('[data-bp-view]');
      if (bp) { handleView(bp.dataset.bpView); return; }
      const view = ev.target.closest?.('[data-bt-view]');
      if (view) { handleView(view.dataset.btView); return; }
      const reg = ev.target.closest?.('[data-bt-reg]');
      if (reg) { void act({ kind: 'reg', value: reg.dataset.btReg }); return; }
      const all = ev.target.closest?.('[data-bt-all]');
      if (all) { void act({ kind: 'all', value: all.dataset.btAll }); return; }
      const calc = ev.target.closest?.('[data-bt-calc]');
      if (calc) { void act({ kind: 'calc', value: calc.dataset.btCalc }); return; }
      if (ev.target.closest?.('[data-bt-stop]')) { void act({ kind: 'stop' }); return; }
      const go = ev.target.closest?.('[data-bt-go]');
      if (go && !go.hasAttribute('data-bt-apply')) { void act({ kind: 'go', value: go.dataset.btGo }); return; }
      const apply = ev.target.closest?.('[data-bt-apply]');
      if (apply) {
        void act({ kind: 'apply', value: apply.dataset.btApply, which: apply.dataset.btWhich || 'best', bans: apply.dataset.btBans === '1' ? 1 : 0, go: apply.dataset.btGo === '1' ? 1 : 0 });
        return;
      }
      const twban = ev.target.closest?.('[data-tw-ban]');
      if (twban) { void act({ kind: 'tw-ban', value: twban.dataset.twBan }); return; }
      const unban = ev.target.closest?.('[data-bt-unban]');
      if (unban) { void act({ kind: 'unban', value: unban.dataset.btUnban }); return; }
      const mstep = ev.target.closest?.('[data-bt-mstep]');
      if (mstep) { void act({ kind: 'mstep', value: mstep.dataset.btMstep }); return; }
      const etier = ev.target.closest?.('[data-bt-etier]');
      if (etier) { void act({ kind: 'etier', value: etier.dataset.btEtier }); return; }
      if (ev.target.closest?.('[data-bt-mining]')) { void act({ kind: 'mining' }); return; }
      const opt = ev.target.closest?.('[data-bt-opt]');
      if (opt) {
        const key = opt.dataset.btOpt;
        if (key && !busy) void act({ kind: 'opt', key, value: !options[key] });
        return;
      }
      const queue = ev.target.closest?.('[data-queue-row]');
      if (queue) { void act({ kind: 'queue-row', row: queue.dataset.queueRow, id: queue.dataset.queueId }); return; }
      const cx = ev.target.closest?.('[data-cx-add]');
      if (cx) { void act({ kind: 'cx-add', value: cx.dataset.cxAdd }); return; }
      if (ev.target.closest?.('[data-cast-auto-toggle]')) { void act({ kind: 'cast-toggle' }); return; }
      if (ev.target.closest?.('[data-cast-auto-start]')) { void act({ kind: 'cast-start' }); return; }
      if (ev.target.closest?.('[data-cast-auto-stop]')) { void act({ kind: 'cast-stop' }); return; }
      if (ev.target.closest?.('[data-cast-auto-clear]')) { void act({ kind: 'cast-clear' }); return; }
      if (ev.target.closest?.('[data-cast-see]')) { void act({ kind: 'cast-see' }); return; }
      const tryOpen = ev.target.closest?.('[data-try-open]');
      if (tryOpen) { void act({ kind: 'try-open', value: tryOpen.dataset.tryOpen }); return; }
      const tryBtn = ev.target.closest?.('[data-try]');
      if (tryBtn) { void act({ kind: 'try', what: tryBtn.dataset.try, value: tryBtn.dataset.tv }); return; }
    });
    rootEl.addEventListener('change', (ev) => {
      const t = ev.target;
      if (t?.matches?.('[data-raid-min]')) { void act({ kind: 'raid-min', value: t.value }); return; }
      if (t?.matches?.('[data-cast-cap]')) { void act({ kind: 'cast-cfg', key: 'capOn', value: t.checked }); return; }
      if (t?.matches?.('[data-cast-cut]')) { void act({ kind: 'cast-cfg', key: 'cutMin', value: t.value }); return; }
      if (t?.matches?.('[data-cast-rolls]')) { void act({ kind: 'cast-cfg', key: 'rolls', value: t.value }); return; }
      if (t?.dataset?.tryAsk) { void act({ kind: 'try-ask', k: t.dataset.tryAsk, value: t.value }); }
    });
    rootEl.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t?.dataset?.tryAsk && t.tagName !== 'SELECT') {
        clearTimeout(askTimer);
        const k = t.dataset.tryAsk, v = t.value;
        askTimer = setTimeout(() => { void act({ kind: 'try-ask', k, value: v }); }, k === 'q' ? 140 : 0);
      }
    });
  }
  function setup(sendFn) {
    send = sendFn;
    moduleEl = document.getElementById('battle-module');
    rootEl = document.getElementById('battle-root');
    if (!rootEl) return { refresh() {}, poll() {} };
    ensureStyle();
    bindEvents();
    paint();
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        if (!visible() || embedView) return;
        if (document.visibilityState === 'hidden' && !busy) return;
        void refreshState();
      }, 900);
    }
    return {
      refresh() { if (visible()) { embedView = null; lastOut = ''; paint(); void refreshState(true); } },
      poll() { if (visible() && !embedView) void refreshState(); },
    };
  }
  window.PcgBattlePanel = { setup };
})();

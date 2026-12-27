/* 自定义模拟 / 培养方案面板模块
   UI 已迁到 panel.html；战斗模拟与训练计算暂时复用工具箱 MAIN world 的桥 window.__pcgTrainBridge，
   面板只通过 mine-engine 的 train-op 请求渲染好的训练卡片 HTML 并转发点击/输入事件。 */
(() => {
  'use strict';
  const STATE_KEY = 'pcgTrainPanelStateV1';
  const GAME_ORIGIN = (() => { try { return location.ancestorOrigins?.[0] || (document.referrer ? new URL(document.referrer).origin : ''); } catch (_) { return ''; } })() || 'https://pokecatch-online.app';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let send = null, moduleEl = null, rootEl = null;
  let state = { key: '', group: '' };
  let fights = [];
  let current = null, err = '', busy = false, lastHtml = '';
  let options = { ignoreMining: false, autoBan: true, borrowFriend: true };
  let askTimer = null, askKey = '', pollTimer = null;

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      if (raw && typeof raw === 'object') return { key: String(raw.key || ''), group: String(raw.group || '') };
    } catch (_) {}
    return { key: '', group: '' };
  }
  function saveState() { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (_) {} }
  function ensureStyle() {
    if (!document.getElementById('pcg-train-panel-css')) {
      const link = document.createElement('link');
      link.id = 'pcg-train-panel-css';
      link.rel = 'stylesheet';
      link.href = 'train-panel.css';
      (document.head || document.documentElement).appendChild(link);
    }
    if (document.getElementById('pcg-train-shell-style')) return;
    const st = document.createElement('style');
    st.id = 'pcg-train-shell-style';
    st.textContent = `
.pcg-train-wrap{padding:8px 10px 14px;color:var(--text,#f5ead8);font-size:12px;line-height:1.45}
.pcg-train-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:7px}
.pcg-train-bar select{height:29px;min-width:0;max-width:100%;padding:0 7px;border:1px solid #6f5944;border-radius:8px;background:rgba(20,16,22,.72);color:inherit;font:inherit;font-size:12px}
.pcg-train-bar .grow{flex:1 1 160px}
.pcg-train-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:29px;padding:0 10px;border:1px solid #6f5944;border-radius:8px;background:rgba(48,40,34,.92);color:inherit;cursor:pointer;font:inherit;font-size:12px}
.pcg-train-btn:hover{border-color:#e2b94d}
.pcg-train-btn:disabled{opacity:.45;cursor:default}
.pcg-train-status{margin:4px 0 7px;color:var(--muted,#cfc2ae);font-size:11.5px}
.pcg-train-status.bad{color:#ff9b9b}
.pcg-train-status.ok{color:#7ed957}
.pcg-train-status.warn{color:#f4d267}
.pcg-train-opts{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 7px}
.pcg-train-opt{display:inline-flex;align-items:center;height:26px;padding:0 10px;border:1px solid #6f5944;border-radius:999px;background:rgba(48,40,34,.85);color:#cfc2ae;cursor:pointer;font:inherit;font-size:11.5px;font-weight:600}
.pcg-train-opt:hover:not(:disabled){color:#f5ead8}
.pcg-train-opt:disabled{opacity:.45;cursor:default}
.pcg-train-opt.on{border-color:rgba(246,196,69,.65);background:rgba(246,196,69,.14);color:#f6c445}
body.pcg-embed .pcg-train-wrap .pcg-train-opt{height:26px!important;min-height:0!important;padding:0 10px!important;border-radius:999px!important;background:rgba(48,40,34,.85)!important;color:#cfc2ae!important;border:1px solid #6f5944!important;box-shadow:none!important;font-size:11.5px!important}
body.pcg-embed .pcg-train-wrap .pcg-train-opt.on{background:rgba(246,196,69,.16)!important;color:#f6c445!important;border-color:rgba(246,196,69,.7)!important}
.pcg-train-progress{height:7px;margin:5px 0;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden}
.pcg-train-progress>i{display:block;height:100%;background:linear-gradient(90deg,#d8a72f,#f4d267);transition:width .25s}
.pcg-train-progress.indet>i{width:34%;animation:pcg-train-indet 1.1s ease-in-out infinite}
@keyframes pcg-train-indet{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}
.pcg-train-empty{padding:18px 8px;text-align:center;color:var(--muted,#cfc2ae)}
.pcg-train-stage{min-height:40px}
body.pcg-mod-train .casino-scroll{overflow-y:auto!important;max-height:100%!important;min-height:0!important}
`;
    try { (document.head || document.documentElement).appendChild(st); } catch (_) {}
  }
  async function op(options) {
    if (!send) return null;
    try { return await send('mega-mine-train-op', { options }); }
    catch (e) { return { ok: false, error: String(e?.message || e) }; }
  }
  function visible() {
    if (window.pcgEmbedVisible && !window.pcgEmbedVisible()) return false;
    return !!(moduleEl && !moduleEl.hidden);
  }
  function isTyping() {
    const ae = document.activeElement;
    return !!(ae && rootEl && rootEl.contains(ae) && /^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName));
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
  function renderAll() {
    const groups = [];
    for (const f of fights) if (f.group && !groups.includes(f.group)) groups.push(f.group);
    if (state.group && !groups.includes(state.group)) state.group = '';
    const list = fights.filter((f) => !state.group || f.group === state.group);
    if (state.key && !fights.some((f) => f.key === state.key)) state.key = '';
    const groupOpts = `<option value="">全部分类</option>` + groups.map((g) => `<option value="${esc(g)}"${g === state.group ? ' selected' : ''}>${esc(g)}</option>`).join('');
    const fightOpts = `<option value="">选择一场对战…</option>` + list.map((f) => `<option value="${esc(f.key)}"${f.key === state.key ? ' selected' : ''}>${esc(f.label)}${f.sub ? ' · ' + esc(f.sub) : ''}${f.ready ? '（已计算）' : ''}</option>`).join('');
    let status = '';
    const waitMsg = (() => {
      const why = current?.waitWhy || '';
      if (why === 'hidden') return '游戏页面在后台：请保持游戏页面在前台，恢复后会自动继续计算…';
      if (why === 'title') return '游戏还在标题页：进入游戏后会自动继续计算…';
      if (why === 'parked') return '游戏当前不在冒险页面：请回到冒险页面后会自动继续计算…';
      if (why === 'catchup') return '等待游戏结算离开时间：请回到冒险页面，结算后会自动继续计算…';
      return '等待游戏继续：回到冒险页面后会自动继续计算…';
    })();
    if (err) status = `<div class="pcg-train-status bad">${esc(err)}</div>`;
    else if (current?.waits) status = `<div class="pcg-train-status warn">${waitMsg}</div>`;
    else if (busy || current?.computing) status = `<div class="pcg-train-status">正在计算本场对战…计算完成后会自动打开培养面板</div>`;
    else if (current?.busyOther) status = `<div class="pcg-train-status">正在计算另一场对战${current.busyKey ? '（' + esc(fights.find((f) => f.key === current.busyKey)?.label || current.busyKey) + '）' : ''}，等它结束后会自动开始本场</div>`;
    else if (current?.failed) status = `<div class="pcg-train-status bad">本场计算失败，可以点「重新计算」再试一次</div>`;
    else if (current?.stale) status = `<div class="pcg-train-status">当前队伍或配置已变化，原始胜率可能过期，建议重新计算</div>`;
    let prog = '';
    if (current?.progress?.total) {
      const p = Math.max(0, Math.min(100, Math.round(100 * current.progress.done / current.progress.total)));
      prog = `<div class="pcg-train-progress"><i style="width:${p}%"></i></div><div class="pcg-train-status">正在寻找培养方案 ${current.progress.done}/${current.progress.total}${current.progress.mode === 'box' ? '（全图鉴异色推荐）' : ''}</div>`;
    } else if (current?.calcProgress?.total) {
      const done = +current.calcProgress.done || 0, total = +current.calcProgress.total || 0;
      const p = Math.max(0, Math.min(99, Math.round(100 * done / total)));
      prog = `<div class="pcg-train-progress"><i style="width:${p}%"></i></div><div class="pcg-train-status">${current.waits ? '等待中，已模拟' : '正在模拟对战'} ${done}/${total}</div>`;
    } else if (busy || current?.computing || current?.waits) {
      prog = `<div class="pcg-train-progress indet"><i></i></div>`;
    }
    const optDefs = [['ignoreMining', '忽略挖矿', '将正在地下挖矿的宝可梦一并纳入模拟计算'], ['autoBan', '自动禁技能', '对适合的首领/精英/传说战斗自动尝试禁用招式来提高胜率'], ['borrowFriend', '借用好友', '将好友借出的宝可梦纳入模拟计算']];
    const optDisabled = !!(busy || current?.computing || current?.busyOther);
    const opts = `<div class="pcg-train-opts">${optDefs.map(([k, label, tip]) => `<button type="button" class="pcg-train-opt${options[k] ? ' on' : ''}" data-tr-opt="${k}" aria-pressed="${!!options[k]}"${optDisabled ? ' disabled' : ''} title="${esc(tip)}">${label}</button>`).join('')}</div>`;
    const stage = !state.key ? `<div class="pcg-train-empty">先在上面选择一场对战</div>`
      : !current?.html ? `<div class="pcg-train-empty">${current?.computing || busy ? '正在计算本场对战…' : err ? '读取失败' : current?.waits ? '等待游戏结算离开时间…' : '正在读取…'}</div>`
      : `<div class="pcg-train-root">${current.html}</div>`;
    return `<div class="pcg-train-bar"><select class="grow" data-tr-group aria-label="对战分类">${groupOpts}</select><select class="grow" data-tr-fight aria-label="对战">${fightOpts}</select><button type="button" class="pcg-train-btn" data-tr-act="reload">刷新列表</button><button type="button" class="pcg-train-btn" data-tr-act="recalc"${state.key ? '' : ' disabled'}>重新计算</button></div>${opts}${status}${prog}<div class="pcg-train-stage">${stage}</div>`;
  }
  function paint() {
    if (!rootEl) return;
    const ae = document.activeElement;
    let fk = null, s0 = null, s1 = null;
    if (ae && rootEl.contains(ae)) {
      const askAttr = ae.getAttribute?.('data-try-ask');
      if (askAttr) fk = 'ask:' + askAttr;
      else if (ae.hasAttribute?.('data-tr-group')) fk = 'tr:group';
      else if (ae.hasAttribute?.('data-tr-fight')) fk = 'tr:fight';
      try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (_) {}
    }
    const html = renderAll();
    if (html === lastHtml) return;
    lastHtml = html;
    rootEl.innerHTML = html;
    fixAssets(rootEl);
    try { window.PcgFold?.decorate(rootEl, 'train'); } catch (_) {}
    if (fk) {
      try {
        const el = fk === 'tr:group' ? rootEl.querySelector('[data-tr-group]')
          : fk === 'tr:fight' ? rootEl.querySelector('[data-tr-fight]')
          : [...rootEl.querySelectorAll('[data-try-ask]')].find((x) => x.getAttribute('data-try-ask') === fk.slice(4));
        if (el) { el.focus({ preventScroll: true }); if (s0 != null && el.setSelectionRange) el.setSelectionRange(s0, s1); }
      } catch (_) {}
    }
  }
  function applyResult(r) {
    if (!r) { err = '对战模拟服务没有响应。'; paint(); return; }
    if (r.options) options = { ...options, ...r.options };
    if (r.ok === false || r.error) { err = String(r.error || '读取失败'); if (r.html != null) current = r; paint(); return; }
    err = '';
    current = r;
    paint();
  }
  async function refreshList(selectSaved = true) {
    const r = await op({ op: 'list' });
    if (!r || r.ok === false) { err = String(r?.error || '读取对战列表失败'); fights = []; paint(); return; }
    fights = r.fights || [];
    if (r.options) options = { ...options, ...r.options };
    paint();
    if (selectSaved && state.key && fights.some((f) => f.key === state.key)) await selectFight(state.key);
    else if (selectSaved && !state.key) { /* 等用户选择 */ }
  }
  async function selectFight(key) {
    if (!key) { state.key = ''; saveState(); current = null; err = ''; paint(); return; }
    state.key = key; saveState(); err = ''; current = { computing: true, options: { ...options } }; busy = true; paint();
    try {
      const r = await op({ op: 'select', key });
      busy = false;
      applyResult(r);
    } finally { busy = false; }
  }
  async function poll() {
    if (!visible() || !state.key) return;
    if (busy) return;
    busy = true;
    try {
      const r = await op({ op: 'state', key: state.key });
      if (visible() && state.key && r && !isTyping()) applyResult(r);
    } finally { busy = false; }
  }
  function sendAsk(k, value) {
    if (!state.key) return;
    clearTimeout(askTimer);
    askTimer = setTimeout(async () => {
      const r = await op({ op: 'ask', key: state.key, k, value });
      if (r && r.ok !== false && !r.error) applyResult(r);
    }, k === 'q' ? 140 : 0);
  }
  function bindEvents() {
    if (!rootEl || rootEl.dataset.trBound) return;
    rootEl.dataset.trBound = '1';
    rootEl.addEventListener('click', async (ev) => {
      const tr = ev.target.closest?.('[data-tr-act]');
      if (tr) {
        if (tr.dataset.trAct === 'reload') { await refreshList(true); return; }
        if (tr.dataset.trAct === 'recalc') {
          if (!state.key) return;
          err = ''; current = { computing: true, options: { ...options } }; busy = true; paint();
          try { const r = await op({ op: 'recalc', key: state.key }); applyResult(r); }
          finally { busy = false; }
          return;
        }
        return;
      }
      const optBtn = ev.target.closest?.('[data-tr-opt]');
      if (optBtn) {
        if (busy || current?.computing || current?.busyOther) return;
        const key = optBtn.dataset.trOpt;
        const r = await op({ op: 'option', key, value: !options[key] });
        if (r?.options) options = { ...options, ...r.options };
        if (r?.ok === false) { err = String(r.error || '设置模拟选项失败'); paint(); return; }
        err = '';
        if (state.key) await refreshList(true); else { lastHtml = ''; paint(); }
        return;
      }
      const open = ev.target.closest?.('[data-try-open]');
      if (open) { if (state.key) { const r = await op({ op: 'click', key: state.key, what: 'open', value: open.dataset.tryOpen }); applyResult(r); } return; }
      const btn = ev.target.closest?.('[data-try]');
      if (btn) {
        if (!state.key || btn.disabled) return;
        const r = await op({ op: 'click', key: state.key, what: btn.dataset.try, value: btn.dataset.tv });
        applyResult(r);
      }
    });
    rootEl.addEventListener('change', async (ev) => {
      const t = ev.target;
      if (t.matches?.('[data-tr-group]')) { state.group = t.value || ''; saveState(); lastHtml = ''; paint(); return; }
      if (t.matches?.('[data-tr-fight]')) { await selectFight(t.value || ''); return; }
      if (t?.dataset?.tryAsk) { await op({ op: 'ask', key: state.key, k: t.dataset.tryAsk, value: t.value }).then(applyResult); }
    });
    rootEl.addEventListener('input', (ev) => {
      const t = ev.target;
      if (t?.dataset?.tryAsk && t.tagName !== 'SELECT') sendAsk(t.dataset.tryAsk, t.value);
    });
  }
  function setup(sendFn) {
    send = sendFn;
    moduleEl = document.getElementById('train-module');
    rootEl = document.getElementById('train-root');
    if (!rootEl) return { refresh() {}, poll() {} };
    state = loadState();
    ensureStyle();
    bindEvents();
    paint();
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        if (!visible()) return;
        if (document.visibilityState === 'hidden' && !current?.computing) return;
        void poll();
      }, 850);
    }
    return {
      refresh() { if (visible()) void refreshList(true); },
      poll() { if (visible()) void poll(); },
    };
  }
  window.PcgTrainPanel = { setup };
})();

/* 地下通道面板模块（从工具箱迁移到扩展 panel.html）
   数据通过 panel.js 的 send() → pcg-relay/farm.js → mine-bridge/mine-engine 获取快照与执行操作。 */
(() => {
  'use strict';
  const GEODE_KEYS = ['common', 'uncommon', 'rare', 'legendary', 'mega'];
  const GEODE_ZH = ['普通', '少见', '稀有', '传说', '至尊'];
  const THEME_LOOK = {
    flooded: ['🌊', '#3b8fe0'], volcanic: ['🌋', '#ff7a3a'], crystal: ['💎', '#7fd4ff'], dark: ['🌑', '#8a6ad8'],
    ancient: ['🏛️', '#c9a24a'], galleries: ['⛏️', '#c08a4a'], lush: ['🌿', '#57b85a'], industrial: ['⚙️', '#8f9aa8'],
    frozen: ['❄️', '#8fd8f0'], ossuary: ['🦴', '#b9b2a0'], hideout: ['🥷', '#b0684a'], meteor: ['☄️', '#e0664a'],
  };
  const SCORE_PRESET_ZH = { balanced: '综合价值', supreme: '至尊优先', legend: '传说优先', rare: '稀有晶洞优先', candy: '神奇糖果优先', fossil: '化石优先', custom: '自定义' };
  const SCORE_TIERS = ['普通', '少见', '稀有', '传说', '至尊'];
  const STATE_KEY = 'pcgMinePanelStateV2';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GAME_ORIGIN = (window.PcgEmbedUtil && window.PcgEmbedUtil.origin) || 'https://pokecatch-online.app';
  const numOr = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const fmt = (n) => { n = Number(n) || 0; if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + 'M'; if (Math.abs(n) >= 1e4) return (n / 1e3).toFixed(1) + 'k'; return String(Math.round(n)); };
  const hm = (ms) => { const m = Math.max(0, Math.round(numOr(ms) / 60000)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
  const sprites = (id, shiny = false, cls = 'pcm-spr') => (Number.isInteger(+id) && +id > 0 ? `<img class="${cls}" src="${GAME_ORIGIN}/assets/pokemon/${shiny ? 'shiny/' : ''}${+id}.png" alt="">` : '');
  const geodeImg = (tier, cls = 'pcm-ico') => `<img class="${cls}" src="${GAME_ORIGIN}/assets/ui/underground/geode-${GEODE_KEYS[tier] || 'common'}.png" alt="">`;

  let send = null, moduleEl = null, rootEl = null;
  let snap = null, snapErr = '', snapLoading = false, lastFetch = 0, lastHtml = '';
  let localBusy = false, pollBurst = false;
  let exactState = { key: '', loading: false, data: null, error: '' };
  let searchRun = { busy: false, res: null, err: '' };
  let autoNotice = '';
  let etaOn = true;
  let state = loadState();
  let pollTimer = null;

  function loadState() {
    const def = { tab: 'plan', planMode: 'ten', excludedThemes: [], autoSkip: false, noBorrow: false, scanDepth: 400, excludedUids: [], scenario: 0, searchTrips: 10, lootDepth: 0, searchTheme: '', searchStart: 1, searchRunN: null, pick: null, logDay: 0, scoreOpen: false };
    try {
      const raw = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return def;
      return {
        ...def, ...raw,
        tab: ['plan', 'search', 'income'].includes(raw.tab) ? raw.tab : def.tab,
        planMode: ['ten', 'free', 'recommend'].includes(raw.planMode) ? raw.planMode : 'ten',
        excludedThemes: Array.isArray(raw.excludedThemes) ? raw.excludedThemes.map(String) : [],
        excludedUids: Array.isArray(raw.excludedUids) ? raw.excludedUids.map(String) : [],
        noBorrow: raw.noBorrow === true,
        scanDepth: [200, 250, 300, 350, 400].includes(Number(raw.scanDepth)) ? Number(raw.scanDepth) : 400,
        searchTrips: [3, 5, 10].includes(Number(raw.searchTrips)) ? Number(raw.searchTrips) : 10,
        lootDepth: [0, 50, 100, 150, 200, 250, 300, 350, 400].includes(Number(raw.lootDepth)) ? Number(raw.lootDepth) : 0,
        logDay: Math.max(0, Math.floor(numOr(raw.logDay))),
      };
    } catch (_) { return def; }
  }
  function saveState() { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (_) {} }

  function ensureStyle() {
    if (document.getElementById('pcg-mine-style')) return;
    const st = document.createElement('style');
    st.id = 'pcg-mine-style';
    st.textContent = `
.pcg-mine-root{padding:8px 10px 14px;color:var(--text,#f5ead8);font-size:12px;line-height:1.45}
.pcm-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.pcm-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:28px;padding:0 9px;border:1px solid #6f5944;border-radius:8px;background:rgba(48,40,34,.92);color:inherit;cursor:pointer;font:inherit;font-size:12px}
.pcm-btn:hover{border-color:#e2b94d!important}
.pcm-btn.sel{background:linear-gradient(180deg,#d8a72f,#b98a22)!important;border-color:#f4d267!important;color:#21170c!important;font-weight:700}
.pcm-btn:disabled{opacity:.45!important;cursor:default}
.pcm-btn.sm{min-height:24px;padding:0 7px;font-size:11px}
.pcm-sec{margin-bottom:8px;padding:8px;border:1px solid rgba(125,99,72,.55);border-radius:10px;background:rgba(27,33,42,.72)}
.pcm-sec>h3{margin:0 0 6px;font-size:12.5px;color:#f4d267;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.pcm-sec>h3 small{color:var(--muted,#cfc2ae);font-weight:400}
.pcm-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.pcm-row+.pcm-row{margin-top:6px}
.pcm-row>label{display:inline-flex;align-items:center;gap:5px;color:inherit}
.pcg-mine-root input[type="checkbox"]{width:15px!important;height:15px!important;min-width:15px!important;flex:none!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important;color:inherit!important;accent-color:#e2b94d!important;box-sizing:border-box}
.pcm-note{color:var(--muted,#cfc2ae);font-size:11.5px}
.pcm-warn{color:#e5a94c}
.pcm-ok{color:#7ed957}
.pcm-bad{color:#ff9b9b}
.pcm-themes{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.pcm-theme{display:inline-flex;align-items:center;gap:3px;height:25px;padding:0 7px;border:1px solid var(--th,#666)!important;border-radius:999px;background:rgba(14,18,28,.62)!important;color:#f5ead8!important;cursor:pointer;font-size:11.5px}
.pcm-theme.off{opacity:.38!important;text-decoration:line-through}
.pcm-bar{height:6px;margin:6px 0;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden}
.pcm-bar>i{display:block;height:100%;background:linear-gradient(90deg,#d8a72f,#f4d267)}
.pcm-card{margin-top:6px;padding:7px 8px;border:1px solid rgba(125,99,72,.45);border-radius:9px;background:rgba(20,25,32,.62)}
.pcm-card.now{border-color:#f4d267}
.pcm-hd{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
.pcm-hd b{font-size:12px}
.pcm-pill{display:inline-flex;align-items:center;height:19px;padding:0 6px;border:1px solid rgba(255,255,255,.18);border-radius:999px;font-size:10.5px;color:var(--muted,#cfc2ae)}
.pcm-pill.gold{border-color:#f4d267;color:#f4d267}
.pcm-pill.low{border-color:#a55;color:#e99}
.pcm-pill.ok{border-color:#7ed957;color:#7ed957}
.pcm-mons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:5px}
.pcm-mon{display:flex;align-items:center;gap:4px;min-width:0}
.pcm-mon>span:not(.pcm-av){display:flex;flex-direction:column;min-width:0;line-height:1.2}
.pcm-av{position:relative;display:inline-flex;flex:none}
.pcm-lent{position:absolute;left:-2px;bottom:-3px;padding:0 3px;border-radius:4px;background:rgba(14,18,28,.92);box-shadow:inset 0 0 0 1px rgba(127,211,255,.55);color:#9fd8ff;font:700 9.5px/13px system-ui,sans-serif;font-style:normal;pointer-events:none;z-index:2}
.pcm-mon b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;font-weight:500}
.pcm-mon small{font-size:10.5px;color:var(--muted,#cfc2ae)}
.pcm-spr{width:30px;height:26px;object-fit:contain;image-rendering:pixelated;flex:none}
.pcm-ico{width:20px;height:20px;object-fit:contain;image-rendering:pixelated;vertical-align:-4px}
.pcm-chips{display:flex;flex-wrap:wrap;align-items:center;gap:3px 8px;margin-top:5px;font-size:11.5px}
.pcm-chip{display:inline-flex;align-items:center;gap:2px}
.pcm-starts{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin-top:5px}
.pcm-grid{display:grid;gap:4px;margin-top:5px}
.pcm-cell{display:flex;flex-direction:column;align-items:center;gap:1px;padding:4px 2px;border:1px solid rgba(125,99,72,.5);border-radius:7px;background:rgba(20,25,32,.55);cursor:pointer;color:inherit;font:inherit;font-variant-numeric:tabular-nums}
.pcm-cell b{font-size:12px}
.pcm-cell small{font-size:10px;color:var(--muted,#cfc2ae)}
.pcm-cell.best{border-color:#f4d267!important}
.pcm-cell.sel{background:#f2c653!important;color:#21170c!important}
.pcm-cell.sel small{color:#452c07!important}
.pcm-monsbox{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:4px;max-height:190px;overflow:auto;margin-top:5px}
.pcm-monbtn{display:flex;align-items:center;gap:4px;padding:3px 5px;border:1px solid rgba(125,99,72,.5);border-radius:7px;background:rgba(20,25,32,.5);color:inherit;cursor:pointer;font:inherit;text-align:left}
.pcm-monbtn.off{opacity:.38!important;text-decoration:line-through}
.pcm-monbtn>span{display:flex;flex-direction:column;min-width:0;line-height:1.2}
.pcm-monbtn b{font-size:11.5px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pcm-monbtn small{font-size:10px;color:var(--muted,#cfc2ae)}
.pcm-select,.pcm-input{height:27px;box-sizing:border-box;padding:0 6px;border:1px solid #6f5944;border-radius:7px;background:rgba(20,16,22,.7);color:inherit;font:inherit;font-size:12px}
.pcm-input{width:78px}
.pcm-empty{padding:16px 8px;text-align:center;color:var(--muted,#cfc2ae)}
.pcm-scoregrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:5px 8px;margin-top:6px}
.pcm-scoregrid label{display:flex;flex-direction:column;gap:2px;font-size:11px;color:var(--muted,#cfc2ae)}
.pcm-scoregrid .pcm-input{width:100%}
.pcm-kv{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 10px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.07)}
.pcm-kv:last-child{border-bottom:0}
.pcm-kv small{display:block;color:var(--muted,#cfc2ae);font-size:10.5px}
.pcm-teamtiles{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.pcm-tile{display:inline-flex;align-items:center;gap:2px}
.pcm-logrow{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.07)}
.pcm-details>summary{cursor:pointer;color:#f4d267;font-weight:600;margin-bottom:4px}
.pcm-scroll{max-height:220px;overflow:auto}
`;
    try { (document.head || document.documentElement).appendChild(st); } catch (_) {}
  }

  function scope() {
    return { planMode: state.planMode, ten: state.planMode === 'ten', scanDepth: state.scanDepth, excludedThemes: state.excludedThemes.slice(), autoSkip: !!state.autoSkip, noBorrow: state.noBorrow === true, excludedUids: state.excludedUids.slice(), legendPriority: false, corePct: 100, start150: false, fastMode: false };
  }
  function themeName(key) {
    const list = snap?.themes || [];
    const hit = list.find((x) => x.key === key);
    if (hit?.name) return hit.name;
    const look = THEME_LOOK[key];
    return look ? `${look[0]} ${key}` : (key || '待抽取');
  }
  function themeTag(key) {
    if (!key) return `<span class="pcm-pill">待抽取</span>`;
    const look = THEME_LOOK[key];
    return `<span class="pcm-pill" style="border-color:${look ? look[1] : '#666'};color:${look ? look[1] : 'inherit'}">${look ? look[0] + ' ' : ''}${esc(themeName(key))}</span>`;
  }
  function monTiles(team) {
    if (!Array.isArray(team) || !team.length) return '';
    return `<div class="pcm-mons">${team.map((m) => {
      const lent = !!m.lent;
      const tip = [m.name || ('#' + m.id), lent ? `向 ${m.lentFrom || '好友'} 借的` : ''].filter(Boolean).join(' · ');
      return `<span class="pcm-mon" title="${esc(tip)}"><span class="pcm-av">${sprites(m.id, !!m.shiny)}${lent ? '<i class="pcm-lent">借</i>' : ''}</span><span><b>${esc(m.name || ('#' + m.id))}</b><small>Lv.${m.level == null ? '?' : m.level}${m.shiny ? ' ✦' : ''}${m.rank ? ` · ${m.rank}阶` : ''}</small></span></span>`;
    }).join('')}</div>`;
  }
  function rewardChips(res) {
    const r = Array.isArray(res?.rewards) ? res.rewards : null;
    if (!r) return '';
    const parts = [];
    for (let i = 0; i < 5; i++) if (r[4 - i]) parts.push(`<span class="pcm-chip">${geodeImg(i)}×${r[4 - i]}</span>`);
    if (r[5]) parts.push(`<span class="pcm-chip">🍬×${r[5]}</span>`);
    if (r[6]) parts.push(`<span class="pcm-chip">🦴×${r[6]}</span>`);
    if (r[7]) parts.push(`<span class="pcm-chip">✨×${r[7]}</span>`);
    if (r[8]) parts.push(`<span class="pcm-chip">🎁×${r[8]}</span>`);
    if (r[9]) parts.push(`<span class="pcm-chip">${fmt(r[9])}₽</span>`);
    return parts.length ? `<div class="pcm-chips">${parts.join('')}</div>` : '';
  }
  function sumChips(sum) {
    if (!sum) return '';
    const p = [];
    (sum.geodes || [0, 0, 0, 0, 0]).forEach((n, i) => { if (n) p.push(`<span class="pcm-chip">${geodeImg(i)}×${n}</span>`); });
    (sum.plates || []).forEach((x) => p.push(`<span class="pcm-chip">石板 ${esc(x.type || '')}×${x.t || 1}</span>`));
    if (sum.shards) p.push(`<span class="pcm-chip">✨×${sum.shards}</span>`);
    if (sum.money) p.push(`<span class="pcm-chip">${fmt(sum.money)}₽</span>`);
    for (const [id, n] of Object.entries(sum.items || {})) if (n) p.push(`<span class="pcm-chip">${esc(id)}×${n}</span>`);
    return p.length ? `<div class="pcm-chips">${p.join('')}</div>` : '';
  }
  function geodeIcons(geodes) {
    return (geodes || [0, 0, 0, 0, 0]).map((n, i) => n ? `<span class="pcm-chip">${geodeImg(i)}×${Math.round(Number(n) || 0)}</span>` : '').filter(Boolean).join('');
  }
  function freeBays() { return (snap?.bays || []).filter((b) => b.free); }

  async function fetchSnap(force = false) {
    if (window.pcgEmbedVisible && !window.pcgEmbedVisible()) return;
    if (!send || !rootEl || snapLoading) return;
    if (!force && Date.now() - lastFetch < 600) return;
    snapLoading = true; lastFetch = Date.now();
    try {
      const r = await send('mega-mine-calc-status', { ...scope() });
      if (!r) { if (!snap) snapErr = '地下通道引擎没有响应，请刷新游戏页。'; }
      else if (r.error) { snapErr = String(r.error); }
      else { snap = r; snapErr = ''; }
    } catch (e) { if (!snap) snapErr = String(e?.message || e); }
    finally { snapLoading = false; paint(); if (snap?.progress != null && pollBurst) setTimeout(() => { if (pollBurst && !moduleEl.hidden) void fetchSnap(true); }, 650); }
  }
  function startBurst() {
    pollBurst = true;
    const tick = async () => {
      if (!pollBurst) return;
      await fetchSnap(true);
      if (snap?.progress != null && !moduleEl.hidden) setTimeout(tick, 650);
      else pollBurst = false;
    };
    setTimeout(tick, 400);
  }

  async function runPlan() {
    if (localBusy) return;
    localBusy = true; snapErr = ''; paint();
    const op = state.planMode === 'ten' ? 'plan-ten' : state.planMode === 'free' ? 'plan' : 'recommend';
    try {
      const r = await send('mega-mine-calc-' + op, { ...scope() });
      if (r?.error) snapErr = String(r.error);
      else if (r) { snap = r; if (r.notice) snapErr = String(r.notice); }
    } catch (e) { snapErr = String(e?.message || e); }
    finally { localBusy = false; paint(); startBurst(); }
  }
  async function calcOp(op, extra = {}) {
    try {
      const r = await send('mega-mine-calc-' + op, { ...scope(), ...extra });
      if (r?.error) snapErr = String(r.error);
      else if (r) { snap = r; if (r.notice) snapErr = String(r.notice); }
    } catch (e) { snapErr = String(e?.message || e); }
    paint();
  }
  async function localOp(op, options = {}) {
    try { return await send('mega-mine-' + op, { options }); } catch (_) { return null; }
  }
  async function syncScope() {
    const r = await localOp('scope-config', { scope: scope() });
    if (!r || r.error) snapErr = String(r?.error || '排班设置未同步，请重试');
  }
  async function applyPreset(bay, uids, start, runN) {
    try {
      const r = await send('mega-mine-calc-apply-preset', { ...scope(), bay: Number(bay), options: { uids: uids.slice(), start: Math.max(1, Number(start) || 1) } });
      if (r?.error) snapErr = String(r.error);
      else if (r) { snap = r; if (r.notice) snapErr = String(r.notice); }
    } catch (e) { snapErr = String(e?.message || e); }
    paint(); void fetchSnap(true);
  }
  async function fetchExact() {
    if (!snap || !state.pick) return;
    const runN = Number(state.pick.runN), start = Math.max(1, Number(state.pick.start) || 1);
    const themes = (snap.themes || []).filter((x) => !state.excludedThemes.includes(x.key));
    const bayTh = freeBays().find((b) => b.nextKey && themes.some((x) => x.key === b.nextKey))?.nextKey;
    const th = bayTh || themes[0]?.key || 'flooded';
    const defaultDepth = Math.max(start, Math.min(400, Number(snap.xray?.scanDepth) || 400, Number(snap.deepest) || 100));
    const depth = state.lootDepth || defaultDepth;
    const key = `${runN}|${start}|${depth}|${th}`;
    if (exactState.key === key && (exactState.data || exactState.loading)) return;
    exactState = { key, loading: true, data: null, error: '' };
    paint();
    try {
      const r = await localOp('exact-loot', { runN, start, depth, themeKey: th });
      if (exactState.key !== key) return;
      if (!r || r.error) { exactState = { key, loading: false, data: null, error: String(r?.error || '读取精确掉落失败') }; }
      else exactState = { key, loading: false, data: r, error: '' };
    } catch (e) { if (exactState.key === key) exactState = { key, loading: false, data: null, error: String(e?.message || e) }; }
    paint();
  }
  async function runSearchRun() {
    if (searchRun.busy || !snap) return;
    const themes = (snap.themes || []).map((x) => x.key).filter((k) => !state.excludedThemes.includes(k));
    const themeKey = themes.includes(state.searchTheme) ? state.searchTheme : (freeBays().find((b) => b.nextKey && themes.includes(b.nextKey))?.nextKey || themes[0] || 'flooded');
    const starts = snap.starts || [1];
    const start = starts.includes(Number(state.searchStart)) ? Number(state.searchStart) : starts[0];
    const runN = Number.isSafeInteger(Number(state.searchRunN)) && state.searchRunN != null ? Number(state.searchRunN) : Number(snap.currentRunN) || 0;
    searchRun = { busy: true, res: null, err: '' }; paint();
    try {
      const r = await send('mega-mine-calc-search-run', { ...scope(), options: { themeKey, start, runN } });
      if (!r) searchRun = { busy: false, res: null, err: '模拟搜队超时或没有响应。' };
      else if (r.error) searchRun = { busy: false, res: null, err: String(r.error) };
      else if (r.ok) { searchRun = { busy: false, res: r, err: '' }; state.searchTheme = themeKey; state.searchStart = start; state.searchRunN = runN; saveState(); }
      else searchRun = { busy: false, res: null, err: '模拟搜队没有返回结果。' };
    } catch (e) { searchRun = { busy: false, res: null, err: String(e?.message || e) }; }
    paint();
  }

  // ---- 渲染 ----
  function renderTabs() {
    const tabs = [['plan', '排班'], ['search', '预测 / 搜队'], ['income', '收益与记录']];
    return `<div class="pcm-tabs">${tabs.map(([k, label]) => `<button type="button" class="pcm-btn${state.tab === k ? ' sel' : ''}" data-act="tab" data-v="${k}">${label}</button>`).join('')}</div>`;
  }
  function planScenarioOf(s, count) {
    const raw = s && Number.isInteger(s.planScenario) ? s.planScenario : state.scenario;
    return Math.max(0, Math.min(Number(raw) || 0, Math.max(1, count) - 1));
  }
  function renderPlan() {
    const s = snap;
    const busy = s?.progress != null || localBusy;
    const themes = s?.themes || [];
    const mode = state.planMode;
    const modes = [['ten', '十次排班'], ['free', '空闲排班'], ['recommend', '各通道推荐']];
    const themeBtns = themes.map((th) => {
      const look = THEME_LOOK[th.key], off = state.excludedThemes.includes(th.key);
      return `<button type="button" class="pcm-theme${off ? ' off' : ''}" data-act="theme" data-key="${esc(th.key)}" style="--th:${look ? look[1] : '#666'}">${look ? look[0] + ' ' : ''}${esc(th.name)}</button>`;
    }).join('');
    const depths = [200, 250, 300, 350, 400].map((d) => `<option value="${d}"${d === state.scanDepth ? ' selected' : ''}>${d}</option>`).join('');
    const hasResult = mode === 'recommend' ? !!(s?.teams?.length) : !!((mode === 'ten' ? s?.planTen : (s?.planCalculated && !s?.planTen)) && s?.plans?.length);
    const canCalc = mode === 'recommend' || (s && s.left > 0);
    let h = `<div class="pcm-sec"><h3>地下排班 <small>${esc(modes.find(([k]) => k === mode)?.[1] || '')}</small></h3>`
      + `<div class="pcm-row">${modes.map(([k, label]) => `<button type="button" class="pcm-btn${mode === k ? ' sel' : ''}" data-act="mode" data-v="${k}">${label}</button>`).join('')}</div>`
      + `<div class="pcm-row" style="margin-top:8px"><b>排除主题</b><span class="pcm-note">勾选后不派往该主题；修改后需重新计算</span></div>`
      + `<div class="pcm-themes">${themeBtns}</div>`
      + `<div class="pcm-row"><label class="pcm-row"><input type="checkbox" data-act="autoskip"${state.autoSkip ? ' checked' : ''}><span>自动跳过打不穿的栏位</span></label><label class="pcm-row">雷达扫描深度<select class="pcm-select" data-act="scan-depth">${depths}</select></label></div>`
      + `<div class="pcm-row"><label><input type="checkbox" data-act="no-borrow"${state.noBorrow ? ' checked' : ''}>不借用好友精灵</label><span class="pcm-note">仅用自有精灵排班；已在外的借用队伍仍正常归来</span></div>`
      + `<div class="pcm-note">额外模拟探测每个栏位，确认打不到本趟至尊或半数传说时跳过</div>`
      + `<div class="pcm-row" style="margin-top:7px">`
      + (busy ? `<button type="button" class="pcm-btn" data-act="stop">停止</button>` : `<button type="button" class="pcm-btn sel" data-act="calc"${canCalc ? '' : ' disabled'}>${hasResult ? '重新计算' : '计算'}</button>`)
      + `<button type="button" class="pcm-btn" data-act="verify"${busy || !(s?.planTen) ? ' disabled' : ''}>核验本趟</button>`
      + `<button type="button" class="pcm-btn" data-act="clear"${busy ? ' disabled' : ''}>清空方案</button></div>`;
    if (s?.progress != null) h += `<div class="pcm-bar"><i style="width:${Math.max(0, Math.min(100, s.progress))}%"></i></div><div class="pcm-note">${s.workers > 1 ? `${s.workers} 核并行计算中 ${s.progress}%` : `计算中 ${s.progress}%`}</div>`;
    const notices = [snapErr, s?.notice, s?.stale ? '结果可能已过期（换天或栏位已变化），请重新计算。' : '', ...((s?.autoSkippedDeep || []).map((x) => `自动跳过 ${x.bay + 1} 号栏位 · ${x.theme}（${x.reason || ''}）`))].filter(Boolean);
    if (notices.length) h += notices.map((x) => `<div class="pcm-note pcm-warn">${esc(x)}</div>`).join('');
    h += '</div>';

    if (!s) return h;
    if (mode === 'ten') {
      const scs = s.planTen && s.schedules?.scenarios ? s.schedules.scenarios : [];
      if (!s.left && !scs.length) h += `<div class="pcm-empty">今天的次数用完了。</div>`;
      else if (!scs.length) h += `<div class="pcm-empty">${busy ? '正在计算…' : '为每个栏位找出要派的队伍'}</div>`;
      else {
        const idx = planScenarioOf(s, scs.length);
        if (scs.length > 1) h += `<div class="pcm-sec"><h3>方案 <small>按价值排序</small></h3><div class="pcm-row">${scs.map((sc, i) => `<button type="button" class="pcm-btn sm${i === idx ? ' sel' : ''}" data-act="scenario" data-v="${i}">方案 ${i + 1} · ${sc.sent || 0} 趟 · 价值 ${Math.round(sc.worth || 0)}</button>`).join('')}</div></div>`;
        const sc = scs[idx] || { actions: [] };
        const sends = (sc.actions || []).map((a, i) => ({ a, i })).filter(({ a }) => a.kind === 'send');
        const n0 = Number(s.currentRunN) || 0;
        h += `<div class="pcm-sec"><h3>推荐队伍 <small>${sends.length} 趟 · 价值 ${Math.round(sc.worth || 0)}</small></h3>`;
        if (!sends.length) h += `<div class="pcm-empty">没有可派遣的趟次。</div>`;
        for (const { a, i } of sends) {
          const r = a.result || {};
          const runN = a.runN;
          const applyBase = `data-act="ten-apply" data-bay="${a.bay}" data-scenario="${idx}" data-action="${i}" data-run="${runN}" data-theme="${esc(a.th || '')}" data-teamkey="${esc(a.teamKey || '')}" data-start="`;
          const cur = runN === n0, spent = runN < n0;
          const bayInfo = (s.bays || []).find((b) => b.bay === a.bay);
          const free = !!bayInfo && bayInfo.free;
          const team = s.schedules?.teams?.[a.teamKey] || [];
          const uids = team.map((m) => String(m.uid)).filter(Boolean);
          const step = (s.plans || []).find((p) => p.runN === runN);
          const startOpts = (step?.startOptions || []).filter((o) => o && Number.isFinite(Number(o.start)));
          const start = Math.max(1, Number(r.start) || 1), depth = Math.max(0, Number(r.depth) || 0);
          let blocked = '';
          if (spent) blocked = '序号已用'; else if (!cur) blocked = '待轮到'; else if (busy) blocked = '计算结束后才能应用'; else if ((s.left || 0) <= 0) blocked = '今日已无剩余出发次数'; else if (!free) blocked = '请先领取这一栏位的队伍'; else if (uids.length !== 3) blocked = '队伍成员已变化，请重新计算';
          const applied = cur && !blocked && step?.applied;
          const startBtns = startOpts.length > 1 ? `<div class="pcm-starts"><span class="pcm-note">起始层候选：</span>${startOpts.map((o) => { const ss = Math.max(1, Number(o.start) || 1), dd = Math.max(0, Number(o.depth) || 0); return `<button type="button" class="pcm-btn sm${ss === start ? ' sel' : ''}" ${applyBase}${ss}"${blocked ? ' disabled' : ''} title="从第 ${ss} 层出发，预计到第 ${dd} 层">${ss}→${dd}</button>`; }).join('')}</div>` : '';
          h += `<div class="pcm-card${cur && !spent ? ' now' : ''}"><div class="pcm-hd"><b>第 ${a.tripNum || (runN - n0 + 1)} 趟</b><span class="pcm-pill">${a.bay + 1} 号栏位</span>${themeTag(a.th)}<span class="pcm-pill${cur && !spent ? ' gold' : ''}">${cur ? (applied ? '已应用' : '现在派') : spent ? '序号已用' : '待轮到'}</span><b style="margin-left:auto">${start} → ${depth} 层</b></div>`
            + `<div class="pcm-note">#${runN} · 约 ${Math.max(1, Math.ceil((Number(r.duration) || 0) / 60000))} 分钟${a.verified ? '' : ' · 预估矿道'}</div>`
            + monTiles(team) + startBtns + rewardChips(r)
            + `<div class="pcm-row" style="margin-top:5px">${applied ? `<span class="pcm-pill ok">已应用</span>` : `<button type="button" class="pcm-btn" ${applyBase}${start}"${blocked ? ' disabled' : ''}>一键应用</button>`}</div>`
            + (blocked && cur ? `<div class="pcm-note pcm-warn">${esc(blocked)}</div>` : '') + '</div>';
        }
        h += '</div>';
        if (sc.actions?.length) {
          h += `<div class="pcm-sec"><h3>派遣 / 领取时间线</h3>`;
          const now = Number(s.now) || Date.now();
          for (const [i, a] of sc.actions.entries()) {
            const when = a.at ? `+${hm(Math.max(0, a.at - now))}` : '';
            const what = a.kind === 'send' ? `派出 #${a.runN ?? '?'} · ${a.bay + 1} 号栏位 · ${themeName(a.th)}` : `领取 · ${a.bay + 1} 号栏位 · ${themeName(a.th)}`;
            h += `<div class="pcm-kv"><span>${i + 1}. ${esc(what)}</span><b>${esc(when)}</b></div>`;
          }
          h += '</div>';
        }
      }
    } else if (mode === 'free') {
      const plans = Array.isArray(s.plans) ? s.plans.filter((x) => x.team && x.team.length === 3) : [];
      if (!s.left) h += `<div class="pcm-empty">今天的次数用完了。</div>`;
      else if (!plans.length) h += `<div class="pcm-empty">${busy ? '正在计算…' : '为每个栏位找出要派的队伍'}</div>`;
      else {
        h += `<div class="pcm-sec"><h3>空闲排班 <small>${plans.length} 个栏位</small></h3>`;
        for (const p of plans) {
          const start = Math.max(1, Number(p.start) || 1), depth = Math.max(0, Number(p.depth) || 0);
          const opts = (p.startOptions || []).filter((o) => o && Number.isFinite(Number(o.start)));
          const uids = (p.team || []).map((m) => String(m.uid)).join(',');
          const blocked = busy || !(s.left > 0) || p.occupied;
          const startBtns = opts.length > 1 ? `<div class="pcm-starts"><span class="pcm-note">起始层候选：</span>${opts.map((o) => { const ss = Math.max(1, Number(o.start) || 1), dd = Math.max(0, Number(o.depth) || 0); return `<button type="button" class="pcm-btn sm${ss === start ? ' sel' : ''}" data-act="apply-free" data-bay="${p.bay}" data-uids="${esc(uids)}" data-start="${ss}" data-run="${p.runN ?? ''}"${blocked ? ' disabled' : ''} title="从第 ${ss} 层出发，预计到第 ${dd} 层">${ss}→${dd}</button>`; }).join('')}</div>` : '';
          h += `<div class="pcm-card${p.ready ? ' now' : ''}"><div class="pcm-hd"><b>${(p.bay ?? 0) + 1} 号栏位</b>${themeTag(p.themeKey || '')}${p.ready ? `<span class="pcm-pill gold">现在派</span>` : p.occupied ? `<span class="pcm-pill">探险中</span>` : ''}<b style="margin-left:auto">${start} → ${depth} 层</b></div>${monTiles(p.team)}${startBtns}<div class="pcm-row" style="margin-top:5px">${p.applied ? `<span class="pcm-pill ok">已应用</span>` : `<button type="button" class="pcm-btn" data-act="apply-free" data-bay="${p.bay}" data-uids="${esc(uids)}" data-start="${start}" data-run="${p.runN ?? ''}"${blocked ? ' disabled' : ''}>应用</button>`}</div></div>`;
        }
        h += '</div>';
      }
    } else {
      const rows = s.teams || [];
      const free = freeBays();
      if (!rows.length) h += `<div class="pcm-empty">${busy ? '正在计算…' : '还没有各通道推荐结果，点「计算」生成。'}</div>`;
      else {
        h += `<div class="pcm-sec"><h3>各通道推荐 <small>${rows.length} 个主题</small></h3>`;
        for (const row of rows) {
          const fresh = (row.assigned || []).find((b) => free.some((f) => f.bay === b));
          const bay = fresh ?? free[0]?.bay ?? null;
          h += `<div class="pcm-card"><div class="pcm-hd">${themeTag(row.themeKey || '')}${row.assigned?.length ? `<span class="pcm-pill">栏位 ${row.assigned.map((b) => b + 1).join('、')}</span>` : ''}</div>`;
          for (const g of row.groups || []) {
            const team = g.team || [], uids = team.map((m) => String(m.uid)).join(',');
            h += `<div style="margin-top:5px"><div class="pcm-hd"><b>${Math.max(1, Number(g.start) || 1)} 层出发</b><b style="margin-left:auto">${Math.max(0, Number(g.depth) || 0)} 层</b></div>${monTiles(team)}<div class="pcm-chips">${geodeIcons(g.geodes)}</div><div class="pcm-row">${bay == null ? `<span class="pcm-note">没有空闲栏位可应用</span>` : `<button type="button" class="pcm-btn sm" data-act="apply-preset" data-bay="${bay}" data-uids="${esc(uids)}" data-start="${Math.max(1, Number(g.start) || 1)}">应用</button>`}</div></div>`;
          }
          h += '</div>';
        }
        h += '</div>';
      }
    }

    // 今日栏位 + 自动挖矿 + 评分配置
    h += renderBaysAndAuto(s);
    h += renderScore(s);
    return h;
  }
  function renderBaysAndAuto(s) {
    let h = `<div class="pcm-sec"><h3>今天 <small>还能派 ${s.left ?? 0}/${s.perDay ?? 0} 次</small><button type="button" class="pcm-btn sm${etaOn ? ' sel' : ''}" data-act="eta" style="margin-left:auto">${etaOn ? '归来时间：已开启' : '归来时间：已关闭'}</button></h3>`;
    const activeByBay = new Map((s.active || []).map((a) => [a.bay, a]));
    for (const b of s.bays || []) {
      const a = activeByBay.get(b.bay);
      const st = b.status === '空闲' ? `<span class="pcm-pill ok">空闲</span>` : b.status === '已归来' ? `<span class="pcm-pill gold">已回来，可领取</span>` : `<span class="pcm-pill">${b.mins != null ? `${b.mins} 分钟后回来` : '探险中'}</span>`;
      h += `<div class="pcm-card"><div class="pcm-hd"><b>${b.bay + 1} 号栏位 · ${esc(b.theme || '通道未定')}</b>${st}${b.next ? `<span class="pcm-note">之后：${esc(b.next)}</span>` : ''}<b style="margin-left:auto">${b.floor != null ? `第 ${b.floor}${b.endFloor ? '/' + b.endFloor : ''} 层` : ''}</b></div>`;
      if (a) {
        h += monTiles(a.team);
        const rem = Math.max(0, (Number(a.depth) || 0) - (Number(a.current) || 0));
        const val = (a.valuable || []).map((v) => `${GEODE_ZH[v.tier] || v.tier}@${v.floor}`).join(' · ');
        h += `<div class="pcm-note">${a.back ? '已回来' : `还剩 ${rem} 层`}${val ? ` · 高价值楼层 ${esc(val)}` : ''}${a.loot?.shinyFossils ? ` · 异色化石 ×${a.loot.shinyFossils}` : ''}</div>`;
        if (a.loot) h += `<div class="pcm-chips">${geodeIcons(a.loot.geodes)}${a.loot.money ? `<span class="pcm-chip">${fmt(a.loot.money)}₽</span>` : ''}${a.loot.rareCandy ? `<span class="pcm-chip">🍬×${a.loot.rareCandy}</span>` : ''}</div>`;
      }
      h += '</div>';
    }
    h += '</div>';
    const au = s.auto || {};
    const runtime = au.runtime || { factor: 1, unlimited: false, reuse: false, maxTrips: 100 };
    const modeName = { ten: '十次排班', free: '空闲排班', recommend: '各通道推荐' }[au.on ? au.planMode : state.planMode] || '十次排班';
    h += `<div class="pcm-sec"><h3>自动挖矿 · ${modeName}</h3><div class="pcm-row">${au.on ? `<button type="button" class="pcm-btn" data-act="auto-stop">停止自动挖矿</button>` : `<button type="button" class="pcm-btn sel" data-act="auto-start">开始自动挖矿</button>`}<span class="pcm-note">${esc(au.status || '按当前排班模式自动出发、领取，直到今天次数用完')}</span></div>`
      + (autoNotice ? `<div class="pcm-note pcm-bad" role="alert">启动失败：${esc(autoNotice)}</div>` : '')
      + `<div class="pcm-row"><label>返程倍率<input class="pcm-input" type="number" min="1" max="16000" value="${runtime.factor}" data-act="runtime-factor"></label><label>本轮趟数上限<input class="pcm-input" type="number" min="1" max="10000" value="${runtime.maxTrips}" data-act="runtime-maxTrips"></label></div>`
      + `<div class="pcm-row"><label><input type="checkbox" data-act="runtime-unlimited"${runtime.unlimited ? ' checked' : ''}>不限每日次数</label><label><input type="checkbox" data-act="runtime-reuse"${runtime.reuse ? ' checked' : ''}>归队成员可再次出发</label></div><div class="pcm-note">${esc(runtime.note || '')} · ${runtime.local ? '本地结算可用' : '当前模式不可用'}。倍率输入后按 Enter 或移开焦点保存；无需开启自动挖矿，对手动派出及含借用成员的队伍也生效，游戏需保持前台主标签。借用成员仍按游戏规则归还；次数与复用影响后续存档规则，关闭后停止继续修改。</div>`
      + (au.on ? `<div class="pcm-note">已派 ${au.sent || 0} 趟 · 已领 ${au.collected || 0} 支</div>` : '')
      + `<div class="pcm-note">自动挖矿由引擎在页面侧执行，关闭面板后仍会继续；队伍里有正在战斗的精灵时会自动通过「仍然派出」确认。</div></div>`;
    return h;
  }
  function renderScore(s) {
    const cfg = s?.scoreCfg;
    if (!cfg) return '';
    const presets = Object.keys(SCORE_PRESET_ZH).filter((k) => k !== 'custom').map((k) => `<option value="${k}"${cfg.preset === k ? ' selected' : ''}>${SCORE_PRESET_ZH[k]}</option>`).join('') + (cfg.preset === 'custom' ? `<option value="custom" selected>自定义</option>` : '');
    const num = (key, label, v) => `<label>${esc(label)}<input class="pcm-input" type="number" min="0" step="any" data-score="${key}" data-fk="score-${key}" value="${esc(String(Number(v) || 0))}"></label>`;
    return `<details class="pcm-sec" data-act="score-details"${state.scoreOpen ? ' open' : ''}><summary>评分配置</summary>`
      + `<div class="pcm-row"><label>预设<select class="pcm-select" data-act="score-preset">${presets}</select></label><button type="button" class="pcm-btn sm" data-act="score-reset">恢复默认</button></div>`
      + `<div class="pcm-scoregrid">${(cfg.geode || []).map((v, i) => num('geode' + i, `晶洞权重 · ${SCORE_TIERS[i] || i}`, v)).join('')}`
      + num('candy', '神奇糖果', cfg.candy) + num('fossil', '化石', cfg.fossil) + num('shard', '碎片', cfg.shard) + num('other', '其他道具', cfg.other) + num('money', '金币 / 1000₽', cfg.money) + num('floor', '每层（平手）', cfg.floor) + `</div>`
      + `<div class="pcm-note">只影响地下收益评分、透视排序、起始层选择和排班；修改后需要重新计算。</div></details>`;
  }

  function renderSearch() {
    const s = snap;
    if (!s) return `<div class="pcm-empty">${esc(snapErr || '正在读取地下数据…')}</div>`;
    const xray = s.xray || {};
    const trips = (xray.trips || []).slice(0, state.searchTrips);
    const starts = Array.isArray(s.starts) && s.starts.length ? s.starts : [1];
    const maxVal = Math.max(0, ...trips.map((x) => Number(x.value) || 0));
    if (!state.pick || !trips.some((x) => (x.runN ?? ((xray.baseRunN || 0) + x.offset)) === state.pick.runN)) {
      const first = trips[0];
      if (first) state.pick = { runN: first.runN ?? ((xray.baseRunN || 0) + first.offset), start: first.bestStart || starts[0] };
    }
    const startSel = starts.includes(Number(state.pick?.start)) ? Number(state.pick.start) : starts[0];
    const tripSelect = `<select class="pcm-select" data-act="search-trips">${[3, 5, 10].map((n) => `<option value="${n}"${n === state.searchTrips ? ' selected' : ''}>看未来 ${n} 趟</option>`).join('')}</select>`;
    let h = `<div class="pcm-sec"><h3>透视雷达 <small>扫描到 ${Number(xray.scanDepth) || state.scanDepth} 层</small></h3><div class="pcm-row">${tripSelect}<button type="button" class="pcm-btn sm" data-act="refresh">刷新</button><span class="pcm-note">点击格子查看该趟精确掉落</span></div>`;
    for (const tr of trips) {
      const runN = tr.runN ?? ((xray.baseRunN || 0) + tr.offset);
      const low = !tr.value || (maxVal > 0 && tr.value < maxVal * 0.5);
      const byStart = new Map((tr.byStart || []).map((o) => [o.start, o]));
      h += `<div class="pcm-card${low ? ' low' : ''}"><div class="pcm-hd"><b>#${runN}</b>${tr.isToday ? `<span class="pcm-pill gold">今天</span>` : ''}${low ? `<span class="pcm-pill low">低价值</span>` : ''}<b style="margin-left:auto">${Math.round(tr.value || 0)}</b></div>`
        + `<div class="pcm-note">最佳出发层 ${tr.bestStart ?? '-'} · 至尊 ×${tr.supreme || 0} · 传说 ×${tr.legend || 0}${tr.supremeFloors?.length ? ` · 至尊层 ${esc(tr.supremeFloors.join('、'))}` : ''}${tr.legendFloors?.length ? ` · 传说层 ${esc(tr.legendFloors.join('、'))}` : ''}</div>`
        + `<div class="pcm-grid" style="grid-template-columns:repeat(${starts.length},minmax(54px,1fr))">${starts.map((st) => { const o = byStart.get(st), sel = state.pick?.runN === runN && startSel === st, best = tr.bestStart === st; const val = o ? Number(o.value) || 0 : 0; const tip = o ? `出发层 ${st} · 至尊×${o.supreme || 0} · 传说×${o.legend || 0} · 价值 ${Math.round(val)}` : ''; return `<button type="button" class="pcm-cell${sel ? ' sel' : ''}${best ? ' best' : ''}" data-act="pick" data-run="${runN}" data-start="${st}" title="${esc(tip)}"><b>${Math.round(val)}</b>${o?.supreme ? `<small>至尊 ${o.supreme}</small>` : ''}${o?.legend ? `<small>传说 ${o.legend}</small>` : ''}</button>`; }).join('')}</div></div>`;
    }
    h += '</div>';

    // 精确掉落
    const themes = (s.themes || []).filter((x) => !state.excludedThemes.includes(x.key));
    const bayTh = freeBays().find((b) => b.nextKey && themes.some((x) => x.key === b.nextKey))?.nextKey;
    const th = bayTh || themes[0]?.key || 'flooded';
    const defaultDepth = Math.max(startSel, Math.min(400, Number(s.xray?.scanDepth) || 400, Number(s.deepest) || 100));
    const depth = state.lootDepth || defaultDepth;
    if (state.pick) {
      const runN = Number(state.pick.runN), start = Math.max(1, Number(state.pick.start) || 1);
      h += `<div class="pcm-sec"><h3>精确掉落 <small>#${runN} · ${start} 层出发 · ${esc(themeName(th))}</small></h3>`
        + `<div class="pcm-row"><label>计算到 <select class="pcm-select" data-act="loot-depth">${[0, 50, 100, 150, 200, 250, 300, 350, 400].map((d) => `<option value="${d}"${d === state.lootDepth ? ' selected' : ''}>${d === 0 ? `自动（${defaultDepth} 层）` : `${d} 层`}</option>`).join('')}</select></label><span class="pcm-note">掉落由出发编号固定，与队伍无关；队伍只决定能走多深</span></div>`;
      const key = `${runN}|${start}|${depth}|${th}`;
      if (exactState.key !== key && !exactState.loading) setTimeout(fetchExact, 0);
      if (exactState.loading || exactState.key !== key) h += `<div class="pcm-note">读取精确掉落…</div>`;
      else if (exactState.error) h += `<div class="pcm-note pcm-bad">${esc(exactState.error)}</div>`;
      else if (exactState.data) {
        const d = exactState.data;
        h += sumChips(d.sum);
        const items = Object.entries(d.sum?.items || {}).map(([id, n]) => `${d.labels?.[id] || id}×${n}`);
        const fossils = (d.sum?.fossils || []).map((id) => `${d.fossilNames?.[id] || id}`);
        if (items.length || fossils.length) h += `<div class="pcm-note">${esc([...items, ...fossils].join(' · '))}</div>`;
        if (d.top?.length) h += `<div class="pcm-note">高价值晶洞楼层：${esc(d.top.map((x) => `${GEODE_ZH[x.t] || x.t} 第 ${x.f} 层`).join(' · '))}</div>`;
      }
      h += '</div>';
    }

    // 排除宝可梦
    const mons = s.availableMons || [], exSet = new Set(state.excludedUids);
    h += `<details class="pcm-sec"${exSet.size ? ' open' : ''}><summary>排除宝可梦（已排除 ${exSet.size} 只）</summary><div class="pcm-note">被排除的宝可梦不会进入排班与搜队候选</div>`
      + (mons.length ? `<div class="pcm-monsbox">${mons.map((m) => { const off = exSet.has(String(m.uid)); return `<button type="button" class="pcm-monbtn${off ? ' off' : ''}" data-act="exclude-mon" data-uid="${esc(String(m.uid))}" title="Lv.${m.level || 1}${m.rank ? ' · ' + m.rank + '阶' : ''}">${sprites(m.id, !!m.shiny, 'pcm-spr')}<span><b>${esc(m.name || ('#' + m.id))}</b><small>Lv.${m.level || 1}${m.rank ? ` · ${m.rank}阶` : ''}</small></span></button>`; }).join('')}</div>` : `<div class="pcm-empty">没有可派出的宝可梦</div>`)
      + `</details>`;

    // 模拟搜队
    const selThemes = themes.map((x) => x.key);
    const defTheme = selThemes.includes(state.searchTheme) ? state.searchTheme : (bayTh || selThemes[0] || 'flooded');
    const defStart = starts.includes(Number(state.searchStart)) ? Number(state.searchStart) : starts[0];
    const defRunN = state.searchRunN != null && Number.isSafeInteger(Number(state.searchRunN)) ? Number(state.searchRunN) : Number(s.currentRunN) || 0;
    h += `<div class="pcm-sec"><h3>模拟搜队</h3><div class="pcm-row">`
      + `<label>主题<select class="pcm-select" data-act="search-theme">${selThemes.map((k) => `<option value="${esc(k)}"${k === defTheme ? ' selected' : ''}>${esc(themeName(k))}</option>`).join('')}</select></label>`
      + `<label>起始层<select class="pcm-select" data-act="search-start">${starts.map((st) => `<option value="${st}"${st === defStart ? ' selected' : ''}>${st}</option>`).join('')}</select></label>`
      + `<label>出发编号<input class="pcm-input" type="number" min="0" step="1" data-act="search-runn" data-fk="search-runn" value="${defRunN}"></label>`
      + `<button type="button" class="pcm-btn sel" data-act="search-run"${searchRun.busy ? ' disabled' : ''}>${searchRun.busy ? '正在模拟候选队伍…' : '模拟搜队'}</button></div>`;
    if (searchRun.busy) h += `<div class="pcm-note">正在模拟候选队伍…</div>`;
    else if (searchRun.err) h += `<div class="pcm-note pcm-bad">${esc(searchRun.err)}</div>`;
    else if (searchRun.res) {
      const r = searchRun.res, team = r.team || [], uids = team.map((m) => String(m.uid)).join(',');
      const fb = freeBays();
      h += `<div class="pcm-card"><div class="pcm-hd">${themeTag(r.themeKey || '')}<span class="pcm-pill gold">#${r.runN} · ${r.start} → ${r.depth} 层</span><b style="margin-left:auto">${Math.round(r.value || 0)}</b></div>${monTiles(team)}${sumChips(r.sum)}`
        + `<div class="pcm-row">${fb.length ? fb.map((b) => `<button type="button" class="pcm-btn sm" data-act="apply-preset" data-bay="${b.bay}" data-uids="${esc(uids)}" data-start="${Math.max(1, Number(r.start) || 1)}">${b.bay + 1} 号栏位 应用</button>`).join('') : `<span class="pcm-note">没有空闲栏位可应用</span>`}</div>`
        + ((r.alts || []).length ? `<div class="pcm-note">备选：${esc(r.alts.map((a) => `${(a.team || []).map((m) => m.name || m.id).join('/')}（${Math.round(a.value || 0)}）`).join(' · '))}</div>` : '')
        + `</div>`;
    }
    h += '</div>';
    return h;
  }

  function renderIncome() {
    const s = snap;
    if (!s) return `<div class="pcm-empty">${esc(snapErr || '正在读取地下数据…')}</div>`;
    let h = '';
    // 纪录与里程碑
    const miles = s.miles || {}, ms = s.milestones || [], best = +s.best || 0, top = +s.top || 0, deepest = Math.max(best, top);
    h += `<div class="pcm-sec"><h3>纪录与里程碑</h3><div class="pcm-kv"><span>${best ? `新纪录 ${best} 层` : '暂无新纪录'}</span><b>历史最高 ${top} 层</b></div>`;
    for (const m of ms) {
      const done = !!miles[m.floor] || deepest >= m.floor;
      const rw = [];
      if (m.geode != null) rw.push(`奖励 ${GEODE_ZH[m.geode] || m.geode}晶洞 ×${m.geode}`);
      if (m.frame) rw.push(`框饰：${m.frame}`);
      if (m.look) rw.push(`外观：${m.look}`);
      h += `<div class="pcm-kv"><span>里程碑 ${m.floor} 层<small>${esc(rw.join(' · '))}</small></span><b class="${done ? 'pcm-ok' : ''}">${done ? '已达成' : `进度 ${deepest}/${m.floor}`}</b></div>`;
    }
    h += '</div>';

    // 今日收益统计
    const todayRuns = (s.log?.runs || []);
    const active = s.active || [];
    const gotG = [0, 0, 0, 0, 0], outG = [0, 0, 0, 0, 0], planG = [0, 0, 0, 0, 0];
    let gotMoney = 0, outMoney = 0, planCount = 0;
    for (const r of todayRuns) (r.geodes || []).forEach((n, i) => { if (i < 5) gotG[i] += Number(n) || 0; });
    for (const a of active) { (a.loot?.geodes || []).forEach((n, i) => { if (i < 5) outG[i] += Number(n) || 0; }); outMoney += Number(a.loot?.money) || 0; }
    if (s.planTen && s.schedules?.scenarios?.length) {
      const sc = s.schedules.scenarios[planScenarioOf(s, s.schedules.scenarios.length)];
      for (const a of sc?.actions || []) {
        if (a.kind !== 'send' || !(a.runN >= (Number(s.currentRunN) || 0))) continue;
        planCount++;
        const rw = a.result?.rewards || [];
        for (let i = 0; i < 5; i++) planG[i] += Number(rw[4 - i]) || 0;
      }
    }
    const tot = [0, 1, 2, 3, 4].map((i) => gotG[i] + outG[i] + planG[i]);
    h += `<div class="pcm-sec"><h3>今日收益统计 <small>已领取 ${todayRuns.length} 趟 · 探险中 ${active.length} 支 · 计划 ${planCount} 趟</small></h3>`
      + `<div class="pcm-note">预计今日总收益</div><div class="pcm-chips">${tot.map((n, i) => n ? `<span class="pcm-chip">${geodeImg(i)}×${n}</span>` : '').join('')}${outMoney ? `<span class="pcm-chip">${fmt(outMoney)}₽</span>` : ''}</div>`
      + `<div class="pcm-note">今日已获取</div><div class="pcm-chips">${gotG.map((n, i) => n ? `<span class="pcm-chip">${geodeImg(i)}×${n}</span>` : '').join('') || '<span class="pcm-note">暂无</span>'}</div></div>`;

    // 探险结果
    const doneBays = (s.bays || []).filter((b) => b.status === '已归来');
    h += `<div class="pcm-sec"><h3>探险结果</h3>`;
    if (doneBays.length) h += `<div class="pcm-row"><span class="pcm-note">领取顺序：${doneBays.map((b) => `${b.bay + 1} 号栏位`).join(' → ')}</span><button type="button" class="pcm-btn sel" data-act="claim-all">一键领取（${doneBays.length}）</button></div>`;
    else h += `<div class="pcm-row"><span class="pcm-note">暂时没有可领取的队伍</span><button type="button" class="pcm-btn" data-act="claim-all" disabled>一键领取</button></div>`;
    if (!active.length) h += `<div class="pcm-empty">没有在探险中的队伍</div>`;
    for (const a of active) {
      const rem = Math.max(0, (Number(a.depth) || 0) - (Number(a.current) || 0));
      const val = (a.valuable || []).map((v) => `${GEODE_ZH[v.tier] || v.tier}@${v.floor}`).join(' · ');
      h += `<div class="pcm-card"><div class="pcm-hd"><b>${a.bay + 1} 号栏位 · ${esc(a.theme || '')}</b><span class="pcm-pill${a.back ? ' gold' : ''}">${a.back ? '已回来' : `第 ${a.current}/${a.depth} 层`}</span></div>`
        + `<div class="pcm-note">${a.back ? '已回来' : `还剩 ${rem} 层`}${val ? ` · 高价值楼层 ${esc(val)}` : ''}${a.loot?.shinyFossils ? ` · 异色化石 ×${a.loot.shinyFossils}` : ''}</div>${monTiles(a.team)}`
        + `<div class="pcm-chips">${geodeIcons(a.loot?.geodes)}${a.loot?.money ? `<span class="pcm-chip">${fmt(a.loot.money)}₽</span>` : ''}</div></div>`;
    }
    h += '</div>';

    // 各主题纪录队伍
    const tr = s.themeRecords || [], free = freeBays();
    h += `<div class="pcm-sec"><h3>各主题纪录队伍</h3>`;
    if (!tr.length) h += `<div class="pcm-empty">还没有主题纪录队伍</div>`;
    for (const row of tr) {
      h += `<div class="pcm-card"><div class="pcm-hd">${themeTag(row.themeKey)}<span class="pcm-pill">共 ${row.n} 次</span></div>`;
      for (const [idx, e] of (row.entries || []).entries()) {
        const tiles = (e.team || []).map((m) => `<span class="pcm-tile" title="${esc([m.name || '', m.lent ? `向 ${m.lentFrom || '好友'} 借的` : ''].filter(Boolean).join(' · '))}"><span class="pcm-av">${sprites(m.id, !!m.shiny)}${m.lent ? '<i class="pcm-lent">借</i>' : ''}</span></span>`).join('');
        const time = e.at > 0 ? new Date(e.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '';
        h += `<div class="pcm-logrow"><span class="pcm-teamtiles">${tiles}</span><b>${e.floor} 层</b><span class="pcm-note">第 ${e.from} 层出发${time ? ` · ${time}` : ''}</span><button type="button" class="pcm-btn sm" data-act="apply-record" data-theme="${esc(row.themeKey)}" data-idx="${idx}"${free.length ? '' : ' disabled'}>套用到空闲栏位</button></div>`;
      }
      h += '</div>';
    }
    h += '</div>';

    // 化石 & 晶洞预告
    const f = s.fossils;
    if (f) {
      const sep = '、';
      h += `<div class="pcm-sec"><h3>化石 <small>已复活 ${f.n} 只</small></h3>`;
      for (const g of f.groups || []) {
        const region = (f.groups.length > 1 ? g.regs?.join(sep) + ' · ' : '') + (g.k <= f.out ? `探险中的队伍带回的 ${f.out} 只里就有` : '');
        h += `<div class="pcm-kv"><span>下一只异色${region ? `<small>${esc(region)}</small>` : ''}</span><b class="${g.k <= f.out ? 'pcm-ok' : ''}">${g.k === 1 ? '就是下一只' : `往后第 ${g.k} 只`}</b></div>`;
      }
      h += '</div>';
    }
    const gn = s.geodeNext;
    if (Array.isArray(gn) && gn.length) {
      h += `<div class="pcm-sec"><h3>晶洞接下来开出</h3>`;
      gn.forEach((list, tier) => {
        if (!list?.length) return;
        h += `<div class="pcm-note">${GEODE_ZH[tier] || tier}晶洞：${esc(list.map((g) => { const [type, t] = String(g.key || '').split(':'); return `${type}T${Number(t) + 1}${g.tier > tier ? `↑` : ''}${g.stone ? `+${g.stone.key}${g.stone.shiny ? '✦' : ''}` : ''}`; }).join(' · '))}</div>`;
      });
      h += '</div>';
    }

    // 挖矿记录分页
    const days = s.logDays || [];
    if (days.length) {
      const di = Math.max(0, Math.min(state.logDay, days.length - 1));
      const day = days[di];
      h += `<div class="pcm-sec"><h3>挖矿记录 <small>共 ${day.runs?.length || 0} 次</small></h3><div class="pcm-row"><button type="button" class="pcm-btn sm" data-act="log-page" data-v="1"${di < days.length - 1 ? '' : ' disabled'}>前一天</button><span class="pcm-note">${esc(day.d)}${di === 0 ? '（最新）' : ''}</span><button type="button" class="pcm-btn sm" data-act="log-page" data-v="-1"${di ? '' : ' disabled'}>后一天</button></div>`;
      for (const r of day.runs || []) {
        const tiles = (r.team || []).map((m) => `<span class="pcm-tile" title="${esc([m.name || '', m.lent ? `向 ${m.lentFrom || '好友'} 借的` : ''].filter(Boolean).join(' · '))}"><span class="pcm-av">${sprites(m.id, !!m.shiny)}${m.lent ? '<i class="pcm-lent">借</i>' : ''}</span></span>`).join('');
        const time = r.at > 0 ? new Date(r.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '';
        h += `<div class="pcm-logrow"><span class="pcm-teamtiles">${tiles}</span><b>${r.depth} 层</b><span class="pcm-note">${esc(r.theme || '')}${r.from > 1 ? ` · ${r.from} 层出发` : ''}${time ? ` · ${time}` : ''}</span><span class="pcm-chips" style="margin:0">${geodeIcons(r.geodes)}</span></div>`;
      }
      h += '</div>';
    }
    return h;
  }

  function renderAll() {
    if (document.body.dataset.autoShortcut === 'mine') {
      if (!snap) return `<div class="pcm-empty">${esc(snapErr || '正在读取地下数据…')}<button type="button" class="pcm-btn" data-act="refresh">重试</button></div>`;
      const au = snap.auto || {};
      return `<div class="pcm-sec"><div class="pcm-row"><button type="button" class="pcm-btn${au.on ? '' : ' sel'}" data-act="${au.on ? 'auto-stop' : 'auto-start'}">${au.on ? '停止' : '启动'}</button><span class="pcm-note" role="status">${esc(autoNotice || snapErr || au.status || '尚未启动')}</span></div><div class="pcm-note">今日还能派 ${snap.left ?? 0}/${snap.perDay ?? 0} 次 · 在外 ${(snap.active || []).length} 支${au.on ? ` · 已派 ${au.sent || 0} 趟 · 已领 ${au.collected || 0} 支` : ''}</div></div>`;
    }
    let h = renderTabs();
    if (!snap) return h + `<div class="pcm-empty">${esc(snapErr || '正在读取地下数据…')}<div class="pcm-row" style="justify-content:center;margin-top:8px"><button type="button" class="pcm-btn" data-act="refresh">重试</button></div></div>`;
    if (state.tab === 'plan') h += renderPlan();
    else if (state.tab === 'search') h += renderSearch();
    else h += renderIncome();
    return h;
  }
  function paint() {
    if (!rootEl) return;
    const ae = document.activeElement;
    let fk = null, s0 = null, s1 = null;
    if (ae && rootEl.contains(ae)) { fk = ae.getAttribute('data-fk') || null; try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (_) {} }
    const html = renderAll();
    if (html === lastHtml) return;
    lastHtml = html;
    if (window.PcgEmbedUtil) window.PcgEmbedUtil.patchHTML(rootEl, html);
    else rootEl.innerHTML = html;
    try { window.PcgFold?.decorate(rootEl, 'mine:' + state.tab); } catch (_) {}
    if (fk) {
      try {
        const el = [...rootEl.querySelectorAll('[data-fk]')].find((x) => x.getAttribute('data-fk') === fk);
        if (el) { el.focus({ preventScroll: true }); if (s0 != null && el.setSelectionRange) el.setSelectionRange(s0, s1); }
      } catch (_) {}
    }
  }

  function scoreCfgFromForm() {
    const val = (k) => { const el = rootEl.querySelector(`[data-score="${k}"]`); const n = Number(el?.value); return Number.isFinite(n) && n >= 0 ? n : 0; };
    return { preset: 'custom', geode: [0, 1, 2, 3, 4].map((i) => val('geode' + i)), candy: val('candy'), fossil: val('fossil'), shard: val('shard'), other: val('other'), money: val('money'), floor: val('floor') };
  }

  function bindEvents() {
    if (!rootEl || rootEl.dataset.pcmBound) return;
    rootEl.dataset.pcmBound = '1';
    rootEl.addEventListener('click', async (ev) => {
      const el = ev.target.closest?.('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'tab') { state.tab = ['plan', 'search', 'income'].includes(el.dataset.v) ? el.dataset.v : 'plan'; saveState(); paint(); void fetchSnap(true); return; }
      if (act === 'mode') { state.planMode = ['ten', 'free', 'recommend'].includes(el.dataset.v) ? el.dataset.v : 'ten'; state.scenario = 0; saveState(); snapErr = ''; paint(); await syncScope(); void fetchSnap(true); return; }
      if (act === 'theme') { const k = el.dataset.key, set = new Set(state.excludedThemes); if (set.has(k)) set.delete(k); else set.add(k); state.excludedThemes = [...set]; saveState(); snapErr = ''; paint(); await syncScope(); void fetchSnap(true); return; }
      if (act === 'scenario') {
        const v = Math.max(0, Number(el.dataset.v) || 0);
        state.scenario = v; saveState();
        if (snap?.planTen) snap.planScenario = v;   // 先乐观更新，引擎同步后会再返回快照
        paint();
        void calcOp('scenario', { options: { scenario: v } });
        return;
      }
      if (act === 'calc') { void runPlan(); return; }
      if (act === 'stop') { void calcOp('stop'); localBusy = false; pollBurst = false; return; }
      if (act === 'verify') { await calcOp('verify-ten'); startBurst(); return; }
      if (act === 'clear') { await calcOp(state.planMode === 'ten' ? 'clear-ten' : 'clear-slots'); snapErr = snap?.notice || ''; void fetchSnap(true); return; }
      if (act === 'ten-apply') {
        const options = {
          scenario: Math.max(0, Number(el.dataset.scenario) || 0),
          action: Number(el.dataset.action),
          runN: Number(el.dataset.run),
          theme: String(el.dataset.theme || ''),
          teamKey: String(el.dataset.teamkey || ''),
          start: Math.max(1, Number(el.dataset.start) || 1),
        };
        await calcOp('apply-ten', { bay: Number(el.dataset.bay), options });
        void fetchSnap(true);
        return;
      }
      if (act === 'apply-preset') {
        const uids = String(el.dataset.uids || '').split(',').filter(Boolean);
        if (uids.length === 3) void applyPreset(el.dataset.bay, uids, el.dataset.start, el.dataset.run);
        return;
      }
      if (act === 'apply-free') {
        const uids = String(el.dataset.uids || '').split(',').filter(Boolean);
        if (uids.length !== 3) return;
        await calcOp('apply', { bay: Number(el.dataset.bay), start: Number(el.dataset.start) || 1, runN: el.dataset.run === '' ? undefined : Number(el.dataset.run) });
        void fetchSnap(true);
        return;
      }
      if (act === 'eta') { etaOn = !etaOn; try { await chrome.storage.local.set({ spiderMineReturnEta: etaOn }); } catch (_) {} paint(); return; }
      if (act === 'auto-start') { state.tab = 'plan'; saveState(); const r = await localOp('auto-start', { scope: scope() }); autoNotice = r?.error || (r?.ok === false ? r?.auto?.status || '启动未成功，请重试' : !r ? '地下控制器没有响应，请重试' : ''); paint(); void fetchSnap(true); return; }
      if (act === 'auto-stop') { await localOp('auto-stop', {}); autoNotice = ''; snapErr = ''; paint(); void fetchSnap(true); return; }
      if (act === 'claim-all') { const r = await localOp('claim-all', {}); if (r?.notice) snapErr = String(r.notice); else if (r?.error) snapErr = String(r.error); void fetchSnap(true); return; }
      if (act === 'apply-record') {
        const r = await localOp('theme-record-apply', { themeKey: el.dataset.theme, idx: Number(el.dataset.idx) });
        if (r?.notice) snapErr = String(r.notice); else if (r?.error) snapErr = String(r.error);
        void fetchSnap(true);
        return;
      }
      if (act === 'refresh') { snapErr = ''; await fetchSnap(true); return; }
      if (act === 'pick') { state.pick = { runN: Number(el.dataset.run), start: Number(el.dataset.start) }; exactState = { key: '', loading: false, data: null, error: '' }; paint(); void fetchExact(); return; }
      if (act === 'exclude-mon') { const uid = String(el.dataset.uid || ''); const set = new Set(state.excludedUids); if (set.has(uid)) set.delete(uid); else set.add(uid); state.excludedUids = [...set]; saveState(); snapErr = ''; paint(); await syncScope(); void fetchSnap(true); return; }
      if (act === 'search-run') { void runSearchRun(); return; }
      if (act === 'log-page') { state.logDay = Math.max(0, state.logDay + Number(el.dataset.v)); saveState(); paint(); return; }
      if (act === 'score-reset') { await localOp('score-reset', {}); void fetchSnap(true); return; }
    });
    rootEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target?.matches('input[type="number"][data-act^="runtime-"]')) { ev.preventDefault(); ev.target.blur(); }
    });
    rootEl.addEventListener('change', async (ev) => {
      const el = ev.target;
      const act = el?.dataset?.act;
      if (el.matches('[data-score]')) { await localOp('score-save', { cfg: scoreCfgFromForm() }); void fetchSnap(true); return; }
      if (act === 'autoskip') { state.autoSkip = !!el.checked; saveState(); snapErr = ''; paint(); await syncScope(); void fetchSnap(true); return; }
      if (act === 'no-borrow') {
        state.noBorrow = !!el.checked; saveState(); snapErr = ''; paint();
        await syncScope();
        void fetchSnap(true); return;
      }
      if (act?.startsWith('runtime-')) {
        const key = act.slice(8), value = key === 'unlimited' || key === 'reuse' ? !!el.checked : Number(el.value);
        const r = await localOp('runtime-config', { [key]: value });
        if (r?.error) snapErr = String(r.error);
        void fetchSnap(true); return;
      }
      if (act === 'scan-depth') { state.scanDepth = [200, 250, 300, 350, 400].includes(Number(el.value)) ? Number(el.value) : 400; saveState(); snapErr = ''; paint(); await syncScope(); void fetchSnap(true); return; }
      if (act === 'search-trips') { state.searchTrips = [3, 5, 10].includes(Number(el.value)) ? Number(el.value) : 10; saveState(); paint(); return; }
      if (act === 'loot-depth') { state.lootDepth = Number(el.value) || 0; saveState(); paint(); void fetchExact(); return; }
      if (act === 'search-theme') { state.searchTheme = el.value; saveState(); paint(); return; }
      if (act === 'search-start') { state.searchStart = Number(el.value) || 1; saveState(); paint(); return; }
      if (act === 'search-runn') { const n = Number(el.value); state.searchRunN = Number.isSafeInteger(n) && n >= 0 ? n : null; saveState(); return; }
      if (act === 'score-preset') { await localOp('score-preset', { name: el.value }); void fetchSnap(true); return; }
    });
    rootEl.addEventListener('input', (ev) => {
      const el = ev.target;
      if (el?.dataset?.act === 'search-runn') { const n = Number(el.value); state.searchRunN = Number.isSafeInteger(n) && n >= 0 ? n : null; saveState(); }
    });
    rootEl.addEventListener('toggle', (ev) => {
      const el = ev.target;
      if (el?.matches?.('details[data-act="score-details"]')) { state.scoreOpen = !!el.open; saveState(); }
    }, true);
  }

  function setup(sendFn) {
    send = sendFn;
    moduleEl = document.getElementById('mine-module');
    rootEl = document.getElementById('mine-root');
    if (!rootEl) return { refresh() {}, poll() {} };
    ensureStyle();
    bindEvents();
    window.addEventListener('pcg-auto-shortcut-change', () => { paint(); void fetchSnap(true); });
    try {
      chrome.storage.local.get(['spiderMineReturnEta']).then((v) => { etaOn = v?.spiderMineReturnEta !== false; }).catch(() => {});
    } catch (_) {}
    if (!pollTimer) {
      pollTimer = setInterval(() => {
        if (window.pcgEmbedVisible && !window.pcgEmbedVisible()) return;
        if (moduleEl && moduleEl.hidden) return;
        if (document.visibilityState === 'hidden' && !snap?.auto?.on) return;
        void fetchSnap();
      }, 1500);
    }
    paint();
    return {
      refresh() { if (!moduleEl || moduleEl.hidden) return; paint(); void fetchSnap(true); },
      poll() { if (!moduleEl || moduleEl.hidden) return; void fetchSnap(); },
    };
  }
  window.PcgMinePanel = { setup };
})();

'use strict';

(function () {
  const byId = id => document.getElementById(id);
  const HEAT_LABELS = ['没人想要', '需求低', '有需求', '需求高'];
  const MOOD_LABELS = ['市场冷清', '市场平稳', '市场活跃', '市场火爆'];
  const MODE_KEY = 'spiderTradeHeatMode';
  const VIEW_KEY = 'spiderTradeHeatView';
  const SCOPE_KEY = 'spiderTradeHeatScope';
  const EXCLUDE_KEY = 'spiderTradeHeatExcludeOwned';
  const FILTER_KEY = 'spiderTradeHeatFilters';
  const FILTERS = [
    { key: 'excludeOwned', id: 'trade-exclude-owned', label: '已收集' },
    { key: 'excludeFav', id: 'trade-exclude-fav', label: '收藏' },
    { key: 'excludeTeam', id: 'trade-exclude-team', label: '队伍' },
    { key: 'excludeCommon', id: 'trade-exclude-common', label: '常见' },
    { key: 'excludeUncommon', id: 'trade-exclude-uncommon', label: '少见' },
  ];

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null && text !== '') node.textContent = String(text);
    return node;
  }

  function setup(send) {
    const module = byId('trade-module');
    if (!module) return { refresh() {} };
    const modeNormal = byId('trade-mode-normal');
    const modeShiny = byId('trade-mode-shiny');
    const scopeBox = byId('trade-scope-box');
    const scopeDex = byId('trade-scope-dex');
    const viewSure = byId('trade-view-sure');
    const viewHeat = byId('trade-view-heat');
    const filterBtns = FILTERS.map(f => ({ ...f, el: byId(f.id) }));
    const refreshBtn = byId('trade-refresh');
    const marketEl = byId('trade-market');
    const summaryEl = byId('trade-summary');
    const statusEl = byId('trade-status');
    const listEl = byId('trade-list');

    let mode = 'normal';
    let scope = 'box';
    let view = 'sure';
    const filters = Object.fromEntries(FILTERS.map(f => [f.key, false]));
    let data = null;
    let loading = false;
    let lastLoadedAt = 0;
    let seq = 0;
    const openTiers = new Set();

    try {
      const savedMode = localStorage.getItem(MODE_KEY);
      if (savedMode === 'shiny' || savedMode === 'normal') mode = savedMode;
      const savedScope = localStorage.getItem(SCOPE_KEY);
      if (savedScope === 'box' || savedScope === 'dex') scope = savedScope;
      const savedView = localStorage.getItem(VIEW_KEY);
      if (savedView === 'sure' || savedView === 'heat') view = savedView;
      let savedFilters = null;
      try { savedFilters = JSON.parse(localStorage.getItem(FILTER_KEY) || 'null'); } catch {}
      if (savedFilters && typeof savedFilters === 'object') {
        for (const f of FILTERS) filters[f.key] = savedFilters[f.key] === true;
      } else if (localStorage.getItem(EXCLUDE_KEY) === '1') {
        filters.excludeOwned = true;
      }
    } catch {}

    function filterSig() {
      return FILTERS.map(f => filters[f.key] ? '1' : '0').join('');
    }

    function saveFilters() {
      try { localStorage.setItem(FILTER_KEY, JSON.stringify(filters)); } catch {}
    }

    async function readStarFavorites() {
      try {
        if (typeof chrome === 'undefined' || !chrome.storage?.local?.get) return [];
        const all = await chrome.storage.local.get(null);
        const ids = [];
        for (const [key, value] of Object.entries(all || {})) {
          if (!key.startsWith('shiny-favorite:') || value !== true) continue;
          const id = Number(key.slice('shiny-favorite:'.length));
          if (Number.isInteger(id) && id > 0) ids.push(id);
        }
        return ids;
      } catch { return []; }
    }

    function syncButtons() {
      modeNormal.setAttribute('aria-pressed', String(mode === 'normal'));
      modeShiny.setAttribute('aria-pressed', String(mode === 'shiny'));
      scopeBox.setAttribute('aria-pressed', String(scope === 'box'));
      scopeDex.setAttribute('aria-pressed', String(scope === 'dex'));
      viewSure.setAttribute('aria-pressed', String(view === 'sure'));
      viewHeat.setAttribute('aria-pressed', String(view === 'heat'));
      for (const f of filterBtns) if (f.el) f.el.setAttribute('aria-pressed', String(!!filters[f.key]));
      refreshBtn.disabled = loading;
    }

    function setStatus(text) {
      statusEl.hidden = !text;
      if (text) statusEl.textContent = text;
    }

    function heatEl(level) {
      const n = Math.max(0, Math.min(3, Number(level) || 0));
      const box = el('span', 'trade-dem d' + n);
      box.title = '这笔交换的需求：' + HEAT_LABELS[n] + '（越高越容易被接受）';
      for (let i = 0; i < 3; i++) box.append(el('i'));
      return box;
    }

    function fmtChance(value, sure) {
      if (sure) return '必成 100%';
      const p = Math.max(0, Math.min(1, Number(value) || 0));
      if (p >= 0.9999) return '必成 100%';
      const pct = p * 100;
      if (pct >= 10) return pct.toFixed(0) + '%';
      return pct.toFixed(1) + '%';
    }

    function sortRows(rows) {
      return [...rows].sort((a, b) => {
        const A = a.best || {}, B = b.best || {};
        return (Number(B.heat) || 0) - (Number(A.heat) || 0) ||
          (Number(B.chance) || 0) - (Number(A.chance) || 0) ||
          (Number(b.sureCount) || 0) - (Number(a.sureCount) || 0) ||
          (Number(a.id) || 0) - (Number(b.id) || 0);
      });
    }

    function renderRow(row) {
      const best = row.best || {};
      const item = el('div', 'trade-row' + (best.sure ? ' is-sure' : ''));
      const main = el('div', 'trade-main');
      const title = el('div', 'trade-title');
      title.append(el('strong', '', row.name || ('#' + row.id)));
      title.append(el('small', '', row.standard ? '标准个体' : 'Lv.' + (row.level || 1)));
      if (best.sure) title.append(el('span', 'trade-badge', '必成'));
      main.append(title);
      const sub = el('div', 'trade-sub');
      const parts = ['用这只换 ' + (best.name || ('#' + best.id)), HEAT_LABELS[Number(best.heat) || 0] || ''];
      if ((Number(row.sureCount) || 0) > 1) parts.push(row.sureCount + ' 种目标可必成');
      if (best.owned) parts.push('目标已收集');
      sub.textContent = parts.filter(Boolean).join(' · ');
      main.append(sub);
      item.append(main);

      const side = el('div', 'trade-side');
      side.append(el('span', 'trade-pct' + (best.sure ? ' is-sure' : ''), fmtChance(best.chance, best.sure)));
      side.append(heatEl(best.heat));
      item.append(side);
      return item;
    }

    function render() {
      syncButtons();
      if (!data) {
        marketEl.textContent = '';
        summaryEl.textContent = '';
        listEl.replaceChildren();
        if (!loading && !statusEl.hidden && statusEl.textContent === '正在读取交换数据…') setStatus('等待读取当前交换数据…');
        return;
      }
      const isDex = data.scope === 'dex';
      if (data.mode === 'shiny') {
        const m = data.market || {};
        const moodBits = [];
        if (Number.isFinite(m.mood)) moodBits.push('适合异色 ×' + m.mood);
        if (Number.isFinite(m.speed)) moodBits.push('训练家速度 ×' + m.speed);
        const level = Number.isInteger(m.level) && m.level >= 0 ? (MOOD_LABELS[m.level] || '未知') : '未知';
        marketEl.textContent = (isDex ? '全图鉴（标准个体）：每行是你交出的精灵 → 想换的目标 · 当前市场 ' : '每行＝你交出的精灵 → 想换的目标 · 当前市场：') + level +
          (moodBits.length ? ' · ' + moodBits.join(' · ') : '') + ' · 需求高 = 100% 必成';
      } else if (isDex) {
        marketEl.textContent = '全图鉴（标准个体）：每行是你交出的精灵 → 想换的目标；不受 Box 影响，必成 = 到期前一定被接受';
      } else {
        marketEl.textContent = '每行＝你交出的精灵 → 想换的目标；必成 = 到期前一定会被接受，百分比为按当前延迟计算的成功率';
      }
      const tiers = Array.isArray(data.tiers) ? data.tiers : [];
      const allCount = tiers.reduce((n, t) => n + (Array.isArray(t.rows) ? t.rows.length : 0), 0);
      const sureCount = tiers.reduce((n, t) => n + (Array.isArray(t.rows) ? t.rows.filter(r => r.best?.sure).length : 0), 0);
      const total = Number(data.usableTotal) || allCount;
      const sure = Number(data.sureTotal) || sureCount;
      const activeFilters = FILTERS.filter(f => filters[f.key]).map(f => f.label);
      summaryEl.textContent = (isDex
        ? `全图鉴可交换 ${total} 种 · 必成 ${sure} 种`
        : `当前可交出 ${total} 种 · 必成 ${sure} 种`) + (activeFilters.length ? ' · 已筛：' + activeFilters.join('、') : '');

      listEl.replaceChildren();
      let shown = 0;
      for (const tier of tiers) {
        const allRows = Array.isArray(tier.rows) ? tier.rows : [];
        const sureInTier = allRows.filter(r => r.best?.sure).length;
        const rows = sortRows(view === 'sure' ? allRows.filter(r => r.best?.sure) : allRows);
        const tierKey = tier.tier ?? tier.label;
        const section = el('details', 'trade-tier');
        const head = el('summary', 'trade-tier-head');
        head.append(el('strong', '', tier.label || ''));
        head.append(el('span', '', `必成 ${sureInTier} 种` + (view === 'heat' ? ` · 共 ${allRows.length} 种` : '')));
        section.append(head);
        section.addEventListener('toggle', () => {
          if (section.open) openTiers.add(tierKey);
          else openTiers.delete(tierKey);
        });
        section.open = openTiers.has(tierKey);
        if (!rows.length) {
          section.append(el('p', 'trade-empty', view === 'sure' ? '该稀有度暂无 100% 必成的发起方案' : '该稀有度暂无可计算的发起方案'));
        } else {
          const box = el('div', 'trade-rows');
          for (const row of rows) box.append(renderRow(row));
          section.append(box);
          shown += rows.length;
        }
        listEl.append(section);
      }
      if (!shown) setStatus(view === 'sure'
        ? '当前筛选下没有 100% 必成的方案：可以切到「热度排行」，或者关掉部分筛选。'
        : '当前筛选下没有可显示的结果，可以关掉部分筛选后再看。');
      else setStatus('');
    }

    async function refresh() {
      if (module.hidden) return;
      const mySeq = ++seq;
      const myMode = mode;
      const myScope = scope;
      const myFilterSig = filterSig();
      const myFilters = { ...filters };
      loading = true;
      syncButtons();
      setStatus('正在读取交换数据…');
      try {
        const favoriteSpecies = myFilters.excludeFav ? await readStarFavorites() : [];
        if (mySeq !== seq) return;
        const res = await send('mega-trade-scan', { options: { mode: myMode, scope: myScope, filters: myFilters, favoriteSpecies } });
        if (mySeq !== seq || myMode !== mode || myScope !== scope || myFilterSig !== filterSig()) return;
        if (res?.error) {
          data = null;
          setStatus(res.error || '读取交换数据失败。');
          render();
          return;
        }
        if (!res || !res.ok) {
          data = null;
          setStatus('读取交换数据失败，请刷新游戏页后重试。');
          render();
          return;
        }
        data = res;
        lastLoadedAt = Date.now();
        loading = false;
        setStatus('');
        render();
      } catch {
        if (mySeq !== seq) return;
        data = null;
        setStatus('读取交换数据失败，请刷新游戏页后重试。');
        render();
      } finally {
        if (mySeq === seq) {
          loading = false;
          syncButtons();
        }
      }
    }

    modeNormal.onclick = () => {
      if (mode === 'normal') return;
      mode = 'normal';
      try { localStorage.setItem(MODE_KEY, mode); } catch {}
      data = null;
      render();
      void refresh();
    };
    modeShiny.onclick = () => {
      if (mode === 'shiny') return;
      mode = 'shiny';
      try { localStorage.setItem(MODE_KEY, mode); } catch {}
      data = null;
      render();
      void refresh();
    };
    scopeBox.onclick = () => {
      if (scope === 'box') return;
      scope = 'box';
      try { localStorage.setItem(SCOPE_KEY, scope); } catch {}
      data = null;
      render();
      void refresh();
    };
    scopeDex.onclick = () => {
      if (scope === 'dex') return;
      scope = 'dex';
      try { localStorage.setItem(SCOPE_KEY, scope); } catch {}
      data = null;
      render();
      void refresh();
    };
    for (const f of filterBtns) {
      if (!f.el) continue;
      f.el.onclick = () => {
        filters[f.key] = !filters[f.key];
        saveFilters();
        data = null;
        render();
        void refresh();
      };
    }
    viewSure.onclick = () => {
      view = 'sure';
      try { localStorage.setItem(VIEW_KEY, view); } catch {}
      render();
    };
    viewHeat.onclick = () => {
      view = 'heat';
      try { localStorage.setItem(VIEW_KEY, view); } catch {}
      render();
    };
    refreshBtn.onclick = () => {
      data = null;
      render();
      void refresh();
    };

    function refreshIfStale(ms) {
      if (module.hidden || loading || !lastLoadedAt || Date.now() - lastLoadedAt < ms) return;
      void refresh();
    }
    window.addEventListener('focus', () => refreshIfStale(800));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfStale(800); });
    module.addEventListener('pointerenter', () => refreshIfStale(2500));

    syncButtons();
    return { refresh };
  }

  window.SpiderTradePanel = { setup };
})();

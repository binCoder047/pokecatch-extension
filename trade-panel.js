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
    { key: 'firstStageOnly', id: 'trade-first-stage', label: '初始形态' },
    { key: 'dailyExchanged', id: 'trade-daily-exchanged', label: '已交换次数' },
    { key: 'excludeFav', id: 'trade-exclude-fav', label: '收藏' },
    { key: 'excludeTeam', id: 'trade-exclude-team', label: '队伍' },
    { key: 'excludeRanked', id: 'trade-exclude-ranked', label: '已升阶' },
    { key: 'excludeCommon', id: 'trade-exclude-common', label: '常见' },
    { key: 'excludeUncommon', id: 'trade-exclude-uncommon', label: '少见' },
  ];
  const DEFAULT_FILTERS = {
    excludeOwned: true,
    firstStageOnly: false,
    dailyExchanged: true,
    excludeFav: false,
    excludeTeam: false,
    excludeRanked: true,
    excludeCommon: false,
    excludeUncommon: false,
  };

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
    const viewMarket = byId('trade-view-market');
    const filterBtns = FILTERS.map(f => ({ ...f, el: byId(f.id) }));
    const refreshBtn = byId('trade-refresh');
    const marketEl = byId('trade-market');
    const summaryEl = byId('trade-summary');
    const statusEl = byId('trade-status');
    const listEl = byId('trade-list');

    let mode = 'normal';
    let scope = 'box';
    let view = 'sure';
    let marketBoost = false;
    const filters = { ...DEFAULT_FILTERS };
    let data = null;
    let loading = false;
    let lastLoadedAt = 0;
    let seq = 0;
    const openTiers = new Set();
    const expandedTargets = new Set();

    try {
      const savedMode = localStorage.getItem(MODE_KEY);
      if (savedMode === 'shiny' || savedMode === 'normal') mode = savedMode;
      const savedScope = localStorage.getItem(SCOPE_KEY);
      if (savedScope === 'box' || savedScope === 'dex') scope = savedScope;
      const savedView = localStorage.getItem(VIEW_KEY);
      if (savedView === 'sure' || savedView === 'heat' || savedView === 'market') view = savedView;
      let savedFilters = null;
      try { savedFilters = JSON.parse(localStorage.getItem(FILTER_KEY) || 'null'); } catch {}
      if (savedFilters && typeof savedFilters === 'object') {
        for (const f of FILTERS) if (typeof savedFilters[f.key] === 'boolean') filters[f.key] = savedFilters[f.key];
      } else {
        const old = localStorage.getItem(EXCLUDE_KEY);
        if (old !== null) filters.excludeOwned = old === '1';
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
      if (viewMarket) viewMarket.setAttribute('aria-pressed', String(view === 'market'));
      module.classList.toggle('trade-market-mode', view === 'market');
      for (const f of filterBtns) {
        if (!f.el) continue;
        f.el.setAttribute('aria-pressed', String(!!filters[f.key]));
        if (f.key === 'dailyExchanged') f.el.disabled = mode !== 'shiny';
      }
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

    function fmtRate(value) {
      const p = Math.max(0, Math.min(1, Number(value) || 0));
      if (p >= 0.9995) return '100%';
      const pct = p * 100;
      return pct >= 10 ? pct.toFixed(0) + '%' : pct.toFixed(1) + '%';
    }

    function fmtChance(value, sure) {
      if (sure) return '必成 100%';
      const p = Math.max(0, Math.min(1, Number(value) || 0));
      if (p >= 0.9999) return '必成 100%';
      return fmtRate(p);
    }

    function timingLabel(row) {
      const tm = row.timing;
      if (!tm || tm.sure) return '';
      if (Number(tm.bestIndex) > 0) return `最佳 ${tm.bestLabel} 约 ${fmtRate(tm.bestChance)}`;
      return '现在最佳';
    }

    function sortRows(rows) {
      return [...rows].sort((a, b) => {
        const A = a.best || {}, B = b.best || {};
        return (a.owned ? 1 : 0) - (b.owned ? 1 : 0) ||
          (Number(B.heat) || 0) - (Number(A.heat) || 0) ||
          (Number(B.chance) || 0) - (Number(A.chance) || 0) ||
          (Number(a.id) || 0) - (Number(b.id) || 0);
      });
    }

    function buildDetail(row, modeNow) {
      const wrap = el('div', 'trade-row-detail');
      const best = row.best || {}, tm = row.timing;
      if (modeNow !== 'shiny') {
        wrap.append(el('p', 'trade-detail-note', '普通交换成功率不受挂出时段影响，当前约 ' + fmtRate(best.chance) + '。'));
        return wrap;
      }
      if (best.sure || tm?.sure) {
        wrap.append(el('p', 'trade-detail-note', '需求高：任意时段挂出都是 100% 必成。'));
        return wrap;
      }
      if (tm && Array.isArray(tm.hourly) && tm.hourly.length) {
        wrap.append(el('p', 'trade-detail-note', `现在约 ${fmtRate(best.chance)} · 最佳 ${tm.bestLabel} 约 ${fmtRate(tm.bestChance)}（按未来 24 小时整点估算，本地时间）`));
        const grid = el('div', 'trade-hours');
        for (let i = 0; i < tm.hourly.length; i++) {
          const hour = (Number(tm.startHour) + i) % 24;
          const cell = el('span', 'trade-hour' + (i === 0 ? ' is-now' : '') + (i === Number(tm.bestIndex) ? ' is-best' : ''));
          cell.append(el('b', '', String(hour).padStart(2, '0')));
          cell.append(el('em', '', Math.round(Number(tm.hourly[i]) || 0) + '%'));
          grid.append(cell);
        }
        wrap.append(grid);
      } else {
        wrap.append(el('p', 'trade-detail-note', '当前约 ' + fmtRate(best.chance) + '。'));
      }
      return wrap;
    }

    function makeGoButton(row, modeNow, scopeNow) {
      const btn = el('button', 'trade-go', '去交换');
      btn.type = 'button';
      btn.title = '在游戏交换页预选双方并打开确认窗口（不会自动提交，最后一步由你点）';
      btn.addEventListener('click', async ev => {
        ev.stopPropagation();
        if (btn.disabled) return;
        const old = btn.textContent;
        btn.disabled = true;
        btn.textContent = '打开中…';
        setStatus('正在打开游戏交换页并预选双方…');
        try {
          const res = await send('mega-trade-prepare', {
            options: {
              mode: modeNow,
              scope: scopeNow,
              targetId: row.id,
              targetName: row.name,
              give: row.give || {},
              filters: { ...filters },
            },
          });
          if (res?.error) setStatus(res.error);
          else setStatus(res?.message || '已打开确认窗口，请点击最后的「发起交换」按钮。');
        } catch {
          setStatus('打开交换页面失败，请刷新游戏页后重试。');
        } finally {
          btn.disabled = false;
          btn.textContent = old;
        }
      });
      return btn;
    }

    function renderRow(row, rank, modeNow, scopeNow) {
      const best = row.best || {}, give = row.give || {};
      const key = `${row.tier}:${row.id}`;
      const item = el('div', 'trade-item');
      const rowEl = el('div', 'trade-row' + (best.sure ? ' is-sure' : ''));
      rowEl.tabIndex = 0;
      rowEl.setAttribute('role', 'button');
      rowEl.title = '点击查看挂出时段明细';
      const main = el('div', 'trade-main');
      const title = el('div', 'trade-title');
      title.append(el('span', 'trade-rank', String(rank)));
      title.append(el('strong', '', row.name || ('#' + row.id)));
      if (row.owned) title.append(el('span', 'trade-owned', '已收集'));
      title.append(el('span', 'trade-heat-tag', HEAT_LABELS[Number(best.heat) || 0] || ''));
      if (best.sure) title.append(el('span', 'trade-badge', '必成'));
      main.append(title);

      const sub = el('div', 'trade-sub');
      const route = give.route || give.name || ('#' + (give.id || row.id));
      const offerText = `${give.standard ? '用标准个体' : '用我的'} ${route} Lv.${give.level || 1} 挂出`;
      const bits = [offerText];
      const tl = timingLabel(row);
      if (tl) bits.push(tl);
      sub.textContent = bits.join(' · ');
      main.append(sub);
      rowEl.append(main);

      const side = el('div', 'trade-side');
      side.append(el('span', 'trade-pct' + (best.sure ? ' is-sure' : ''), best.sure ? '必成 100%' : '现在 ' + fmtRate(best.chance)));
      side.append(heatEl(best.heat));
      side.append(makeGoButton(row, modeNow, scopeNow));
      rowEl.append(side);
      item.append(rowEl);

      const detail = buildDetail(row, modeNow);
      const open = expandedTargets.has(key);
      detail.hidden = !open;
      item.classList.toggle('is-open', open);
      rowEl.setAttribute('aria-expanded', String(open));
      rowEl.addEventListener('click', () => {
        const next = detail.hidden;
        detail.hidden = !next;
        item.classList.toggle('is-open', next);
        rowEl.setAttribute('aria-expanded', String(next));
        if (next) expandedTargets.add(key);
        else expandedTargets.delete(key);
      });
      rowEl.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          rowEl.click();
        }
      });
      item.append(detail);
      return item;
    }

    const MARKET_TOP_N = 10;

    function marketRegionOf(id) {
      const regions = window.TradeHeatData?.regions || [];
      for (const [key, label, from, to] of regions) {
        if (id >= from && id <= to) return { key, label };
      }
      return { key: '', label: '未知' };
    }

    function marketRegionMultiplier(regionKey) {
      const cfg = window.TradeHeatData || {};
      const boost = cfg.regionBoost;
      if (!boost || regionKey !== cfg.latestRegion) return 1;
      const since = Date.parse(boost.since);
      if (!Number.isFinite(since)) return 1;
      const days = Math.max(0, Math.floor((Date.now() - since) / 86400000));
      const max = Number(boost.max) || 1;
      const half = Number(boost.halfLifeDays) || 1;
      return 1 + (max - 1) * Math.pow(0.5, days / half);
    }

    function fmtCoeff(value) {
      return (Math.round((Number(value) || 0) * 100) / 100).toFixed(2);
    }

    function renderMarketRanking() {
      const cfg = window.TradeHeatData;
      if (!cfg || !Array.isArray(cfg.species) || !Array.isArray(cfg.tiers)) {
        marketEl.textContent = '';
        summaryEl.textContent = '';
        listEl.replaceChildren();
        setStatus('热度系数表缺失（trade-heat-data.js），请重新安装扩展。');
        return;
      }
      marketEl.textContent = '按游戏内置隐藏异色系数排行：常见 / 少见 / 稀有各前 10。热度比值 = 给出系数 ÷ 想要系数 × 个体值系数（0.9~1.1），比值 ≥ 0.45 / 0.8 / 2.5 依次点亮 1~3 格。';
      summaryEl.textContent = `数据来源 ${cfg.source || '游戏主包'} · 更新于 ${cfg.updatedAt || '—'} · 当前按${marketBoost ? '当前有效系数（含地区限时）' : '基础系数'}`;
      setStatus('');
      listEl.replaceChildren();

      const modeBar = el('div', 'trade-seg trade-market-modebar');
      for (const [flag, label, tip] of [
        [false, '基础系数', '按隐藏异色系数基础值排行'],
        [true, '含限时加成', '按叠加最新地区限时加成后的当前有效系数排行'],
      ]) {
        const btn = el('button', '', label);
        btn.type = 'button';
        btn.title = tip;
        btn.setAttribute('aria-pressed', String(marketBoost === flag));
        btn.onclick = () => {
          if (marketBoost === flag) return;
          marketBoost = flag;
          renderMarketRanking();
        };
        modeBar.append(btn);
      }
      listEl.append(modeBar);

      cfg.tiers.forEach(([, tierLabel], tierIdx) => {
        const items = cfg.species
          .filter(row => row[2] === tierIdx)
          .map(row => {
            const id = Number(row[0]) || 0;
            const coeff = Number(row[3]) || 1;
            const region = marketRegionOf(id);
            const mult = marketRegionMultiplier(region.key);
            return { id, name: row[1], coeff, regionLabel: region.label, mult, effective: coeff * mult };
          })
          .sort((a, b) => (marketBoost ? b.effective - a.effective : b.coeff - a.coeff) || a.id - b.id);
        const section = el('details', 'trade-tier');
        section.open = true;
        const head = el('summary', 'trade-tier-head');
        head.append(el('strong', '', tierLabel));
        head.append(el('span', '', `前 ${Math.min(MARKET_TOP_N, items.length)} / 共 ${items.length} 种`));
        section.append(head);
        const box = el('div', 'trade-rows');
        items.slice(0, MARKET_TOP_N).forEach((item, index) => {
          const boosted = item.mult > 1.0001;
          const row = el('div', 'trade-row trade-heat-row');
          row.title = `隐藏异色系数（基础）${item.coeff.toFixed(3)}` + (boosted ? `，当前限时 ×${item.mult.toFixed(2)} → ${item.effective.toFixed(3)}` : '');
          const main = el('div', 'trade-main');
          const title = el('div', 'trade-title');
          title.append(el('span', 'trade-rank', String(index + 1)));
          title.append(el('strong', '', item.name));
          title.append(el('small', '', '#' + item.id));
          title.append(el('span', 'trade-region-tag', item.regionLabel));
          if (boosted) title.append(el('span', 'trade-heat-tag', '限时 ×' + item.mult.toFixed(2)));
          main.append(title);
          if (boosted) {
            main.append(el('div', 'trade-sub', marketBoost
              ? '基础 ' + fmtCoeff(item.coeff) + ' × 限时 ' + item.mult.toFixed(2) + ' → 当前有效 ' + fmtCoeff(item.effective)
              : '基础 ' + fmtCoeff(item.coeff) + ' → 当前有效 ' + fmtCoeff(item.effective)));
          }
          row.append(main);
          const side = el('div', 'trade-side');
          side.append(el('span', 'trade-pct', fmtCoeff(marketBoost ? item.effective : item.coeff)));
          row.append(side);
          box.append(row);
        });
        section.append(box);
        listEl.append(section);
      });
    }

    function render() {
      syncButtons();
      if (view === 'market') {
        renderMarketRanking();
        return;
      }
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
        let dailyText = '';
        const d = data.daily;
        if (d && Array.isArray(d.used) && Array.isArray(d.caps)) {
          const tierNames = ['常见', '少见', '稀有'];
          dailyText = d.caps.map((cap, i) => `${tierNames[i]} ${Math.min(Number(d.used[i]) || 0, Number(cap) || 0)}/${Number(cap) || 0}`).join('、');
        }
        marketEl.textContent = (isDex ? '目标视角（全图鉴标准个体）：每行是推荐换到的目标 + 最优挂出方案 · 当前市场：' : '目标视角：每行是推荐换到的目标 + 最优挂出方案 · 当前市场：') + level +
          (moodBits.length ? ' · ' + moodBits.join(' · ') : '') + ' · 需求高 = 100% 必成' + (dailyText ? ' · 今日已交换：' + dailyText : '');
      } else if (isDex) {
        marketEl.textContent = '目标视角（全图鉴标准个体）：不受 Box 影响；每行是推荐换到的目标 + 最优挂出方案，必成 = 到期前一定被接受';
      } else {
        marketEl.textContent = '目标视角：每行是推荐换到的目标 + 最优挂出方案；必成 = 到期前一定会被接受，百分比为按当前延迟计算的成功率';
      }
      const tiers = Array.isArray(data.tiers) ? data.tiers : [];
      const offerTotal = Number(data.offerCount) || 0;
      const missingTotal = Number(data.missingCount) || 0;
      const activeFilters = FILTERS.filter(f => filters[f.key] && !(f.key === 'dailyExchanged' && data.mode !== 'shiny')).map(f => f.label);
      summaryEl.textContent = `可挂出 ${offerTotal} 种 · 可换目标 ${missingTotal} 种` +
        (activeFilters.length ? ' · 已筛：' + activeFilters.join('、') : '');

      listEl.replaceChildren();
      let shown = 0;
      for (const tier of tiers) {
        const allRows = Array.isArray(tier.rows) ? tier.rows : [];
        const rows = sortRows(view === 'sure' ? allRows.filter(r => r.best?.sure) : allRows);
        const tierKey = tier.tier ?? tier.label;
        const section = el('details', 'trade-tier');
        const head = el('summary', 'trade-tier-head');
        head.append(el('strong', '', tier.label || ''));
        head.append(el('span', '', `可挂出 ${Number(tier.offerCount) || 0} 种 · 还缺 ${Number(tier.missingCount) || 0} 种`));
        section.append(head);
        section.addEventListener('toggle', () => {
          if (section.open) openTiers.add(tierKey);
          else openTiers.delete(tierKey);
        });
        section.open = openTiers.has(tierKey);
        if (!rows.length) {
          section.append(el('p', 'trade-empty', view === 'sure' ? '该稀有度暂无 100% 必成的目标' : '该稀有度暂无可推荐的目标'));
        } else {
          const box = el('div', 'trade-rows');
          let rank = 0;
          for (const row of rows) box.append(renderRow(row, ++rank, data.mode, data.scope));
          section.append(box);
          shown += rows.length;
        }
        listEl.append(section);
      }
      if (!shown) setStatus(data.notice || (view === 'sure'
        ? '当前筛选下没有 100% 必成的目标：可以切到「热度排行」，或者关掉部分筛选。'
        : '当前筛选下没有可推荐的目标，可以关掉部分筛选后再看。'));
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
    if (viewMarket) viewMarket.onclick = () => {
      view = 'market';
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

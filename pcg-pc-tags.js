/* misaka版 v4.4：游戏「队伍/电脑」BOX 里的宝可梦图标标注（纯 DOM 标注 .pc-cell[data-uid]，不依赖由谁提供地下计算引擎，和独立蛛扩展共存时仍可用）。
   · 已有性格（口味）的宝可梦：在图标上写性格加成（如 攻+10% 特攻-10%，13px）；悬停看完整能力名；
   · 好友借出的宝可梦：图标上标「借」（悬停看向谁借的）；
   v4.4 起不再在 BOX 图标上显示升阶需要的宝石；
   · 地下宝石列表图标：左上角显示属性名（龙 / 电 / 火…）。 */
(function () {
  'use strict';
  if (window.__PCG_PC_TAGS__) return;
  window.__PCG_PC_TAGS__ = true;
  const SHORT = { atk: '攻', def: '防', spa: '特攻', spd: '特防', spe: '速' };
  const LONG = { atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度' };
  const GEM_TYPE_ZH = {
    normal: '一般', fire: '火', water: '水', grass: '草', electric: '电', ice: '冰',
    fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能', bug: '虫',
    rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精',
  };
  const ns = () => { try { return window.__PCG_NS__ || null; } catch (_) { return null; } };
  function findMon(G, uid) {
    if (uid == null || uid === '') return null;
    try { const m = G.getMon?.(uid); if (m) return m; } catch (_) {}
    const S = G.S || {};
    const lists = [S.mons || [], ...(S.fl?.copies ? Object.values(S.fl.copies) : []).map((m) => (m ? [m] : [])),
      ...(S.under?.slots || []).map((s) => s?.mons || []), ...(S.pension?.mons || []).map((p) => (p?.mon ? [p.mon] : []))];
    for (const list of lists) for (const m of list) if (m && String(m.uid) === String(uid)) return m;
    return null;
  }
  function tasteOf(S, mon) {
    const t = mon && mon.taste;
    if (!t || !t.h) return null;
    const up = Object.entries(t.up || {}).filter(([, n]) => Number(n) > 0).sort((a, b) => Number(b[1]) - Number(a[1]));
    if (!up.length) return null;
    const eff = (n) => { try { return S.TASTES && typeof S.TASTES.eff === 'function' ? S.TASTES.eff(n) : Number(n); } catch (_) { return Number(n); } };
    let dis = 0.1;
    try { dis = +S.CONFIG?.TASTES?.DIS0 || 0.1; } catch (_) {}
    return { up: up.map(([k, n]) => [k, eff(n)]), dn: t.h, dis };
  }
  function decorateCell(S, G, cell) {
    const uid = cell.dataset.uid;
    if (!uid) return;
    const mon = findMon(G, uid);
    if (mon) {
      const taste = tasteOf(S, mon), isLent = !!mon.lent, lent = mon.lent || null;
      const sig = [uid, mon.id, mon.taste ? JSON.stringify(mon.taste) : '', isLent ? `lent:${lent?.name || ''}:${lent?.from || ''}` : ''].join('|');
      if (cell.dataset.pcgTagSig === sig) return;
      cell.dataset.pcgTagSig = sig;
      for (const old of cell.querySelectorAll(':scope > .pcg-box-tags')) old.remove();
      if (!taste && !isLent) { cell.classList.remove('pcg-has-tags'); return; }
      const box = document.createElement('div');
      box.className = 'pcg-box-tags';
      if (isLent) {
        const row = document.createElement('span');
        row.className = 'pcg-tt-lent';
        row.textContent = '借';
        const who = lent?.name ? String(lent.name).split('#')[0] : '';
        row.title = who ? `向 ${who} 借的宝可梦` : '好友借出的宝可梦';
        box.append(row);
      }
      if (taste) {
        // v4.6：加成（红）在左列、减项（绿）在右列，竖向排列且不显示 %
        const ups = taste.up.map(([k, v]) => (SHORT[k] ? `${SHORT[k]}+${Math.round(100 * v)}` : '')).filter(Boolean);
        const dns = taste.dn && SHORT[taste.dn] ? [`${SHORT[taste.dn]}-${Math.round(100 * taste.dis)}`] : [];
        if (ups.length || dns.length) {
          const row = document.createElement('span');
          row.className = 'pcg-tt-taste';
          if (ups.length) { const u = document.createElement('span'); u.className = 'pcg-tt-up'; u.textContent = ups.join(' '); row.append(u); }
          if (dns.length) { const d = document.createElement('span'); d.className = 'pcg-tt-dn'; d.textContent = dns.join(' '); row.append(d); }
          const tip = [...taste.up.map(([k, v]) => (LONG[k] ? `${LONG[k]} +${Math.round(100 * v)}%` : '')),
            taste.dn && LONG[taste.dn] ? `${LONG[taste.dn]} −${Math.round(100 * taste.dis)}%` : ''].filter(Boolean).join(' · ');
          row.title = '性格加成：' + tip;
          box.append(row);
        }
      }
      if (box.childNodes.length) {
        cell.classList.add('pcg-has-tags');
        cell.append(box);
      } else cell.classList.remove('pcg-has-tags');
    } else if (cell.dataset.pcgTagSig !== '') {
      cell.dataset.pcgTagSig = '';
      for (const old of cell.querySelectorAll(':scope > .pcg-box-tags')) old.remove();
      cell.classList.remove('pcg-has-tags');
    }
  }
  function gemTypeOf(cell) {
    const img = cell.querySelector('img');
    const src = img ? (img.getAttribute('src') || img.src || '') : '';
    const m = /gem-([a-z]+)/i.exec(src);
    return m ? m[1].toLowerCase() : '';
  }
  function decorateGemCell(S, cell) {
    const type = gemTypeOf(cell);
    const name = GEM_TYPE_ZH[type] || '';
    const old = cell.querySelector(':scope > .pcg-gem-type');
    if (!name) { old?.remove(); return; }
    if (old && old.dataset.type === type && old.textContent === name) return;
    old?.remove();
    const tag = document.createElement('span');
    tag.className = 'pcg-gem-type';
    tag.dataset.type = type;
    tag.textContent = name;
    try { const color = S?.TYPES?.[type]?.color; if (color) tag.style.setProperty('--pcg-gem-color', color); } catch (_) {}
    cell.append(tag);
  }
  // v4.6：满级宝可梦详情弹窗底部「提升等阶」区域：低阶宝石可合成时，可选数量直接合成并升阶
  const GEM_TIER_ZH = ['常见', '少见', '稀有', '传说', '至尊'];
  const GEM_RANK_ZH = ['0', 'I', 'II', 'III', 'IV', 'V'];
  let rkFlash = { uid: '', text: '', until: 0 };
  function rankOfMon(mon) {
    try { return Math.max(0, Math.floor(+(mon && mon.rank) || 0)); } catch (_) { return 0; }
  }
  function modalMonOf(G, modal) {
    const art = modal.querySelector('.dc-hero img.art') || modal.querySelector('.dc-hero img');
    const src = art ? String(art.getAttribute('src') || '') : '';
    const m = /\/art\/(?:shiny\/)?(\d+)\.(?:gif|png|webp)/i.exec(src) || /\/pokemon\/(?:shiny\/)?(\d+)\./i.exec(src) || /\/(\d+)\.(?:gif|png|webp)/i.exec(src);
    const id = m ? +m[1] : 0;
    if (!id) return null;
    const lvlEl = modal.querySelector('.dc-fact .lvl') || modal.querySelector('.lvl');
    const lvl = Math.max(0, Math.floor(+(/(\d+)/.exec(lvlEl ? lvlEl.textContent || '' : '') || [])[1] || 0));
    const rkEl = modal.querySelector('.dc-hero .rk-n, .rk-n');
    let rank = 0;
    if (rkEl) {
      const t = String(rkEl.title || rkEl.textContent || '').toUpperCase();
      const rm = /(III|IV|V|II|I)/.exec(t);
      rank = rm ? ({ I: 1, II: 2, III: 3, IV: 4, V: 5 })[rm[1]] || 0 : 0;
    }
    const shiny = /\/shiny\//.test(src);
    const list = (G.S && G.S.mons) || [];
    let cands = list.filter((x) => x && x.id === id && (+x.level || 1) === lvl && rankOfMon(x) === rank);
    if (!cands.length) cands = list.filter((x) => x && x.id === id && (+x.level || 1) === lvl);
    if (!cands.length) cands = list.filter((x) => x && x.id === id && rankOfMon(x) === rank);
    if (!cands.length) return null;
    return cands.find((x) => !!x.shiny === shiny) || cands[0];
  }
  function rankCraftInfo(G, mon) {
    const S = G.S || {}, NS = ns();
    const U = NS && NS.Underground;
    if (!U || typeof U.rankOf !== 'function') return null;
    let rk;
    try { rk = U.rankOf(mon); } catch (_) { return null; }
    if (!rk || !Array.isArray(rk.kinds) || !rk.kinds.length) return null;
    const gems = (S.under && S.under.gems) || {};
    const stock = (key) => Math.max(0, Math.floor(+gems[key] || 0));
    const parse = (key) => { const m = /^([a-z]+):(\d+)$/.exec(String(key || '')); return m ? { type: m[1], tier: +m[2] } : null; };
    const fuseTo = (key) => { try { return typeof U.fuseTo === 'function' ? U.fuseTo(key) : null; } catch (_) { return null; } };
    const fuseCost = (key) => { try { const c = Math.floor(+U.fuseCost(key)); return c > 0 ? c : 3; } catch (_) { return 3; } };
    const prevOf = (key) => {
      const p = parse(key);
      if (!p || p.tier <= 0) return null;
      const lower = p.type + ':' + (p.tier - 1);
      if (fuseTo(lower) !== key) return null;
      return { key: lower, cost: fuseCost(lower), tier: p.tier - 1 };
    };
    const availCache = new Map();
    const avail = (key) => {
      if (availCache.has(key)) return availCache.get(key);
      const low = prevOf(key);
      const n = stock(key) + (low ? Math.floor(avail(low.key) / low.cost) : 0);
      availCache.set(key, n);
      return n;
    };
    const kinds = [];
    for (const raw of rk.kinds) {
      const key = String((raw && raw.key) || '');
      const p = parse(key) || { type: '', tier: 0 };
      const prev = prevOf(key);
      const craftable = prev ? Math.floor(avail(prev.key) / prev.cost) : 0;
      kinds.push({ key, type: p.type, tier: p.tier, direct: stock(key), craftable, prev, prev2: prev ? prevOf(prev.key) : null });
    }
    const need = Math.max(0, Math.floor(+rk.need || 0));
    const tier = kinds.length ? Math.max(...kinds.map((k) => k.tier)) : 0;
    const directTotal = kinds.reduce((n, k) => n + k.direct, 0);
    const craftableTotal = kinds.reduce((n, k) => n + k.craftable, 0);
    return {
      rk, need, kinds, directTotal, craftableTotal, total: directTotal + craftableTotal, tier,
      tierName: GEM_TIER_ZH[tier] || ('T' + tier),
      typeNames: kinds.map((k) => GEM_TYPE_ZH[k.type] || k.type).join(' / '),
      stock, can: directTotal + craftableTotal >= need,
    };
  }
  function buildKindPlan(info, ki, count) {
    count = Math.max(0, Math.floor(+count || 0));
    const k = info.kinds[ki];
    if (!k || !k.prev || count < 1 || count > k.craftable) return null;
    const typeZh = GEM_TYPE_ZH[k.type] || k.type;
    const parts = [];
    const ops = [];
    const costByTier = new Map();
    if (k.tier === 1) {
      const n0 = count * k.prev.cost;
      ops.push({ type: k.type, fromTier: 0, toTier: 1, count });
      parts.push(`${n0} 颗${GEM_TIER_ZH[0]}${typeZh}`);
      costByTier.set(0, n0);
    } else if (k.tier === 2 && k.prev2) {
      const needMid = count * k.prev.cost;
      const g1 = info.stock(k.prev.key);
      const use1 = Math.min(g1, needMid);
      const extra1 = needMid - use1;
      if (extra1 > 0) {
        const n0 = extra1 * (k.prev2.cost || 3);
        ops.push({ type: k.type, fromTier: k.prev2.tier, toTier: k.prev.tier, count: extra1 });
        parts.push(`${n0} 颗${GEM_TIER_ZH[0]}${typeZh}`);
        costByTier.set(0, n0);
      }
      if (use1 > 0) {
        parts.push(`${use1} 颗${GEM_TIER_ZH[1]}${typeZh}`);
        costByTier.set(1, use1);
      }
      ops.push({ type: k.type, fromTier: k.prev.tier, toTier: k.tier, count });
    } else return null;
    ops.sort((a, b) => (a.fromTier - b.fromTier) || a.type.localeCompare(b.type));
    const costParts = [...costByTier.entries()].sort((a, b) => b[0] - a[0]).map(([tier, n]) => `${n} 颗${GEM_TIER_ZH[tier] || ''}`);
    return { craftCount: count, type: k.type, typeZh, ops, costParts, costDetail: [`${typeZh}：${parts.join(' + ')}`] };
  }
  async function doRankCraft(G, mon, modal, info, typeSel, sel, go) {
    const ki = Math.floor(Number(typeSel && typeSel.value));
    const count = Math.max(1, Math.floor(Number(sel && sel.value) || 0));
    const plan = buildKindPlan(info, ki, count);
    const NS = ns();
    const U = NS && NS.Underground;
    if (!plan || !plan.ops.length || !U || typeof U.fuseGems !== 'function') {
      go.disabled = true; go.textContent = '材料不足'; return;
    }
    go.disabled = true; go.textContent = '合成中…';
    let ok = true;
    for (const op of plan.ops) {
      let res = null;
      try { res = U.fuseGems(`${op.type}:${op.fromTier}`, op.count); } catch (_) {}
      if (!res) { ok = false; break; }
    }
    if (!ok) {
      go.disabled = false; go.textContent = '合成失败';
      setTimeout(() => { try { if (go.isConnected) { go.textContent = '重试'; go.disabled = false; } } catch (_) {} }, 1200);
      return;
    }
    let rankRes = null;
    try {
      const monNow = findMon(NS.Game, mon.uid) || mon;
      const rkNow = U.rankOf(monNow);
      if (rkNow && !rkNow.why && typeof U.rankUp === 'function') rankRes = U.rankUp(mon.uid);
    } catch (_) {}
    const costTxt = plan.costParts.join(' + ') || '—';
    rkFlash = {
      uid: String(mon.uid),
      text: rankRes
        ? `已合成并升阶到 ${GEM_RANK_ZH[rankRes.rank] || rankRes.rank} 阶（${costTxt}）`
        : `已合成 ${count} 颗${info.tierName}${plan.typeZh}（${costTxt}）`,
      until: Date.now() + 6500,
    };
    try { NS.App?.refresh?.(); } catch (_) {}
    try { NS.Screens?.adventure?.refreshTeam?.(); } catch (_) {}
    try { NS.Screens?.gems?.drain?.(true); } catch (_) {}
    try {
      const freshMon = findMon(NS.Game, mon.uid) || mon;
      const rkFresh = U.rankOf(freshMon);
      if (rkFresh) {
        const whyEl = modal.querySelector('.rk-why');
        const rkBtn = modal.querySelector('.rk-btn');
        const why = rkFresh.why || '';
        if (whyEl) { whyEl.textContent = why; whyEl.hidden = !why; }
        if (rkBtn) { rkBtn.disabled = !!why; rkBtn.title = why; }
      }
      const acts = modal.querySelector('.item-actions.more-actions');
      if (acts) delete acts.dataset.pcgRkSig;
      decorateMonModal(NS.Game);
    } catch (_) {}
    if (rankRes) {
      let cell = null;
      try { cell = document.querySelector(`.pc-cell[data-uid="${CSS.escape(String(mon.uid))}"]`); } catch (_) {}
      if (!cell) { try { cell = document.querySelector(`.slot.filled[data-uid="${CSS.escape(String(mon.uid))}"]`); } catch (_) {} }
      const x = modal.querySelector('.dc-x');
      if (cell && x && x.isConnected) {
        setTimeout(() => {
          try { x.click(); } catch (_) {}
          setTimeout(() => { try { cell.click(); } catch (_) {} }, 180);
        }, 200);
      }
    }
  }
  function decorateMonModal(G) {
    const modal = document.querySelector('.mon-modal');
    if (!modal) return;
    const acts = modal.querySelector('.item-actions.more-actions');
    if (!acts) return;
    const old = acts.querySelector(':scope > .pcg-rk-craft');
    const rkBtn = acts.querySelector('.rk-btn');
    if (!rkBtn) { if (old) { old.remove(); delete acts.dataset.pcgRkSig; } return; }
    const mon = modalMonOf(G, modal);
    if (!mon) { if (old) { old.remove(); delete acts.dataset.pcgRkSig; } return; }
    const NS = ns();
    const maxRank = Math.max(1, Math.floor(+(NS && NS.CONFIG && NS.CONFIG.UNDERGROUND && NS.CONFIG.UNDERGROUND.RANK_MAX) || 5));
    const maxLv = Math.max(1, Math.floor(+(NS && NS.CONFIG && NS.CONFIG.MAX_LEVEL) || 100));
    const rank = rankOfMon(mon);
    const info = rankCraftInfo(G, mon);
    if (!info || rank >= maxRank || (+mon.level || 1) < maxLv) {
      if (old) { old.remove(); delete acts.dataset.pcgRkSig; }
      return;
    }
    const flashText = rkFlash.uid === String(mon.uid) && Date.now() < rkFlash.until ? rkFlash.text : '';
    const sig = [mon.uid || '', mon.id, mon.level, rank, info.need, info.kinds.map((k) => {
      const s1 = k.prev ? info.stock(k.prev.key) : '';
      const s0 = k.prev2 ? info.stock(k.prev2.key) : '';
      return `${k.key}:${k.direct}+${k.craftable}@${s1}/${s0}`;
    }).join(','), flashText].join('|');
    if (old && acts.dataset.pcgRkSig === sig) return;
    acts.dataset.pcgRkSig = sig;
    let box = old;
    if (!box) {
      box = document.createElement('div');
      box.className = 'pcg-rk-craft';
      box.style.gridColumn = '1 / -1';
      acts.append(box);
    }
    box.textContent = '';
    const tn = info.tierName;
    const deficit = Math.max(0, info.need - info.directTotal);
    let text;
    if (info.directTotal >= info.need) {
      text = `可升阶 · 消耗 ${info.need} 颗${tn}（现有 ${info.directTotal} 颗，无需合成）`;
      box.classList.remove('is-lack');
    } else if (info.craftableTotal > 0) {
      if (info.total >= info.need) {
        text = `可升阶 · 还差 ${deficit} 颗${tn}，可用低阶合成（现有 ${info.directTotal}/${info.need}）`;
        box.classList.remove('is-lack');
      } else {
        text = `不可升阶 · 合成后共 ${info.total}/${info.need} 颗${tn}，还差 ${info.need - info.total} 颗`;
        box.classList.add('is-lack');
      }
    } else {
      text = `不可升阶 · 还差 ${deficit} 颗${tn}（现有 ${info.directTotal}/${info.need}，低阶宝石不足）`;
      box.classList.add('is-lack');
    }
    const txt = document.createElement('span');
    txt.className = 'pcg-rk-txt';
    txt.textContent = flashText ? `${flashText} · ${text}` : text;
    box.append(txt);
    // 按属性分别列出当前高阶与低阶库存（每个属性单独一行）
    for (const k of info.kinds) {
      const row = document.createElement('span');
      row.className = 'pcg-rk-more pcg-rk-stocks';
      const tp = GEM_TYPE_ZH[k.type] || k.type;
      let low = '';
      if (k.tier === 2 && k.prev && k.prev2) {
        low = `，${GEM_TIER_ZH[1]}${tp} ${info.stock(k.prev.key)} / ${GEM_TIER_ZH[0]}${tp} ${info.stock(k.prev2.key)}`;
      } else if (k.tier === 1 && k.prev) {
        low = `，${GEM_TIER_ZH[0]}${tp} ${info.stock(k.prev.key)}`;
      }
      row.textContent = `${tp}：${tn} ${k.direct}${low} → 可合 ${k.craftable}`;
      box.append(row);
    }
    if (deficit > 0 && info.craftableTotal > 0) {
      const typeSel = document.createElement('select');
      typeSel.className = 'pcg-rk-n';
      typeSel.title = '选择要合成的高阶宝石属性';
      const craftableKinds = info.kinds.map((k, ki) => ({ k, ki })).filter((x) => x.k.craftable > 0);
      for (const { k, ki } of craftableKinds) {
        const o = document.createElement('option');
        o.value = String(ki);
        o.textContent = `${GEM_TYPE_ZH[k.type] || k.type}（可合 ${k.craftable}）`;
        typeSel.append(o);
      }
      const sel = document.createElement('select');
      sel.className = 'pcg-rk-n';
      sel.title = '选择要合成的高阶宝石数量';
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'pcg-rk-go';
      const preview = document.createElement('span');
      preview.className = 'pcg-rk-more';
      const fillNums = () => {
        const ki = Math.floor(Number(typeSel.value));
        const k = info.kinds[ki];
        const maxPick = k ? Math.min(k.craftable, deficit) : 0;
        sel.replaceChildren();
        for (let n = 1; n <= maxPick; n++) {
          const o = document.createElement('option');
          o.value = String(n);
          o.textContent = `合成 ${n} 颗`;
          sel.append(o);
        }
        sel.value = String(Math.max(1, maxPick));
      };
      const sync = () => {
        const ki = Math.floor(Number(typeSel.value));
        const n = Math.max(1, Math.floor(Number(sel.value) || 0));
        const k = info.kinds[ki];
        const tp = k ? GEM_TYPE_ZH[k.type] || k.type : '';
        const p = buildKindPlan(info, ki, n);
        go.disabled = !p;
        go.textContent = n >= deficit ? '合成并升阶' : '合成';
        preview.textContent = p
          ? `将合成 ${n} 颗${tn}${tp}：消耗 ${p.costParts.join(' + ') || '—'}（${p.costDetail.join('；')}）`
          : '当前属性材料不足';
      };
      typeSel.addEventListener('change', () => { fillNums(); sync(); });
      sel.addEventListener('change', sync);
      fillNums();
      sync();
      go.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!go.disabled) void doRankCraft(G, mon, modal, info, typeSel, sel, go);
      });
      box.append(typeSel, sel, go, preview);
    }
    const lines = [`提升到 ${info.rk.next} 阶：需要 ${info.need} 颗${tn}宝石（${info.typeNames}）`];
    for (const k of info.kinds) {
      const tp = GEM_TYPE_ZH[k.type] || k.type;
      let line = `${tp}：现有 ${tn} ${k.direct} 颗，可合 ${k.craftable} 颗`;
      if (k.prev) {
        if (k.tier === 2 && k.prev2) {
          line += `（${GEM_TIER_ZH[1]}${tp} ${info.stock(k.prev.key)} 颗、${GEM_TIER_ZH[0]}${tp} ${info.stock(k.prev2.key)} 颗；每颗${tn}需 ${k.prev.cost} 颗${GEM_TIER_ZH[1]}，每颗${GEM_TIER_ZH[1]}可用 ${k.prev2.cost || 3} 颗${GEM_TIER_ZH[0]}合成）`;
        } else if (k.tier === 1) {
          line += `（${GEM_TIER_ZH[0]}${tp} ${info.stock(k.prev.key)} 颗；每颗${tn}需 ${k.prev.cost} 颗${GEM_TIER_ZH[0]}合成）`;
        }
      }
      lines.push(line);
    }
    lines.push(info.total >= info.need
      ? `结论：可升阶（现有 ${info.directTotal} + 可合成 ${info.craftableTotal} = ${info.total} 颗，需 ${info.need} 颗）`
      : `结论：合成后共 ${info.total}/${info.need} 颗，还差 ${info.need - info.total} 颗${tn}`);
    box.title = lines.join('\n');
  }
  let queued = false, running = false;
  function pass() {
    queued = false;
    const S = ns();
    if (!S || !S.Game || !S.Game.S) return;
    const cells = document.querySelectorAll('.pc-cell[data-uid]');
    for (const cell of cells) { try { decorateCell(S, S.Game, cell); } catch (_) {} }
    const gems = document.querySelectorAll('.bag-cell.ug-gem');
    for (const cell of gems) { try { decorateGemCell(S, cell); } catch (_) {} }
    try { decorateMonModal(S.Game); } catch (_) {}
  }
  function schedule() {
    if (queued) return;
    queued = true;
    (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16))(() => { if (!running) pass(); });
  }
  function start() {
    if (running) return;
    running = true;
    try {
      const mo = new MutationObserver(schedule);
      mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-uid', 'src'] });
    } catch (_) {}
    // 性格变化/宝石格复用不一定会重绘结构：可见时定期补一次（签名不变则不动 DOM）
    setInterval(() => { if (!document.hidden && document.querySelector('.pc-cell[data-uid], .bag-cell.ug-gem, .mon-modal')) pass(); }, 1000);
    schedule();
  }
  // 游戏模块表在启动时被 Object.freeze 捕获（pcg-ns-hook.js），拿到后开始标注
  let tries = 0;
  const wait = setInterval(() => {
    if (ns() && ns().Game) { clearInterval(wait); start(); }
    else if (++tries > 600) clearInterval(wait);
  }, 200);
  if (ns() && ns().Game) { clearInterval(wait); start(); }
})();
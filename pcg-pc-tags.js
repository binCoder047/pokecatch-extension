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
  let queued = false, running = false;
  function pass() {
    queued = false;
    const S = ns();
    if (!S || !S.Game || !S.Game.S) return;
    const cells = document.querySelectorAll('.pc-cell[data-uid]');
    for (const cell of cells) { try { decorateCell(S, S.Game, cell); } catch (_) {} }
    const gems = document.querySelectorAll('.bag-cell.ug-gem');
    for (const cell of gems) { try { decorateGemCell(S, cell); } catch (_) {} }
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
    setInterval(() => { if (!document.hidden && document.querySelector('.pc-cell[data-uid], .bag-cell.ug-gem')) pass(); }, 1000);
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
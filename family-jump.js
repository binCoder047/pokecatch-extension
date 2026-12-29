// 精灵详情页的「家族」里点另一只，直接打开自己那只的详情。有重复的先挑等阶最高的，再挑等级最高的；左右箭头可以接着翻其余几只（MAIN world）
(() => {
  'use strict';
  if (window.__PCG_FAMILY_JUMP__) return;
  window.__PCG_FAMILY_JUMP__ = true;
  if (document.documentElement?.dataset?.pcgSpider === '1') return;
  const CELL = '.mon-modal .evo[data-evo]:not(.cur)';
  const enabled = () => {
    try {
      const data = document.documentElement?.dataset || {};
      return data.pcgFamilyJump !== '0' && data.pcgSpider !== '1';
    } catch { return false; }
  };
  const names = () => { try { return window.__PCG_NS__ || window.__SPIDER_ROAD_NS__ || null; } catch { return null; } };
  // 「不全在电脑里」这类小图标点了是看说明，不跳
  const cellOf = event => {
    const cell = event.target.closest?.(CELL);
    return cell && !event.target.closest('.fam-away, .evo-pause') ? cell : null;
  };

  // 只有详情页里的家族能点，手指也看得出来
  const sheet = document.createElement('style');
  sheet.textContent = 'html:not([data-pcg-family-jump="0"]):not([data-pcg-spider="1"]) ' + CELL + '{cursor:pointer}'
    + '@media(hover:hover){html:not([data-pcg-family-jump="0"]):not([data-pcg-spider="1"]) ' + CELL + ':hover{filter:brightness(1.18)}}';
  (document.head || document.documentElement || document).append(sheet);

  function pick(Game, id, shiny) {
    const source = typeof Game.ownedMons === 'function' ? Game.ownedMons() : (Game.S?.mons || []);
    const all = (source || []).filter(mon => mon && mon.id === id && !mon.lent);
    const best = list => list.slice().sort((a, b) => (b.rank || 0) - (a.rank || 0) || (b.level || 0) - (a.level || 0));
    // 看异色时先找异色的那只，没有再给普通的，反过来也一样
    const same = best(all.filter(mon => !!mon.shiny === shiny)), rest = best(all.filter(mon => !!mon.shiny !== shiny));
    const open = list => list.filter(mon => { try { return !!Game.getMon(mon.uid); } catch { return false; } });
    return { list: open(same).length ? open(same) : open(rest), owned: all.length };
  }

  document.addEventListener('click', event => {
    if (!enabled()) return;
    const cell = cellOf(event), ns = cell && names();
    if (!ns?.UI?.monDetail || !ns.Game?.getMon) return;
    const id = Number(cell.dataset.evo);
    if (!id) return;
    const shiny = /\/shiny\//.test(cell.querySelector('img')?.src || '');
    let picked;
    try { picked = pick(ns.Game, id, shiny); } catch { return; }
    const { list, owned } = picked, name = ns.Game.DEX?.[id]?.name || '';
    if (!list.length) {
      ns.UI.toast?.(owned ? name + '现在不在电脑里，领回来才能看' : '您还没有' + name);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    // 先关掉现在这页，游戏才会把没喂完的糖果结算好
    document.querySelector('.mon-modal .dc-x')?.click();
    setTimeout(() => { try { ns.UI.monDetail(list[0].uid, list.map(mon => mon.uid), true); } catch {} }, 0);
  }, true);
})();

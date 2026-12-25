/* 好友页签：按捕获异色数量 / 距离上次上线时间排序（只重排已接受好友卡片，原生排序仍可继续使用）。 */
(function () {
  'use strict';
  if (window.__PCG_FRIEND_SORT__) return;
  window.__PCG_FRIEND_SORT__ = true;
  const MODE_KEY = 'pcgFriendSortMode';
  const CACHE_KEY = 'pcgFriendShinyCache';
  const SHINY_TTL = 10 * 60 * 1000;
  let mode = '';
  try { const saved = localStorage.getItem(MODE_KEY); if (saved === 'shiny' || saved === 'seen') mode = saved; } catch (_) {}
  let shinyCache = {};
  try { const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); if (raw && typeof raw === 'object') shinyCache = raw; } catch (_) {}
  const pendingShiny = new Set();
  const shinyQueue = [];
  let shinyBusy = 0;
  const ns = () => { try { return window.__PCG_NS__ || null; } catch (_) { return null; } };
  function saveMode() { try { if (mode) localStorage.setItem(MODE_KEY, mode); else localStorage.removeItem(MODE_KEY); } catch (_) {} }
  function saveCache() {
    try {
      const now = Date.now(), keep = {};
      for (const [uid, entry] of Object.entries(shinyCache)) {
        if (entry && Number.isFinite(+entry.n) && now - (+entry.at || 0) < 24 * 3600 * 1000) keep[uid] = { n: +entry.n, at: +entry.at || 0 };
      }
      shinyCache = keep;
      localStorage.setItem(CACHE_KEY, JSON.stringify(shinyCache));
    } catch (_) {}
  }
  function friendsList() {
    const list = ns()?.Cloud?.friends?.list;
    return Array.isArray(list) ? list : [];
  }
  function directShiny(friend) {
    if (!friend) return null;
    for (const key of ['ownedShiny', 'shinyCount', 'shinies', 'caughtShiny', 'shinyOwned']) {
      const v = friend[key];
      if (typeof v === 'number' && Number.isFinite(v)) return v;
    }
    return null;
  }
  function teamShiny(friend) { return (friend?.team || []).filter((m) => m && m.shiny).length; }
  function shinyCount(friend) {
    if (!friend) return 0;
    const direct = directShiny(friend);
    if (direct != null) return direct;
    const uid = friend.uid == null ? '' : String(friend.uid);
    const cached = uid ? shinyCache[uid] : null;
    if (cached && Number.isFinite(+cached.n) && Date.now() - (+cached.at || 0) < SHINY_TTL) return +cached.n;
    return teamShiny(friend);
  }
  function seenTime(friend) {
    const t = Date.parse(friend?.seen || '');
    return Number.isFinite(t) ? t : 0;
  }
  function compareFriends(a, b) {
    if (!a || !b) return 0;
    if (mode === 'shiny') {
      return (shinyCount(b) - shinyCount(a))
        || (seenTime(b) - seenTime(a))
        || String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true });
    }
    if (mode === 'seen') {
      return (seenTime(b) - seenTime(a))
        || (shinyCount(b) - shinyCount(a))
        || String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true });
    }
    return 0;
  }
  function pumpShiny() {
    while (shinyBusy < 2 && shinyQueue.length) {
      const job = shinyQueue.shift();
      shinyBusy++;
      Promise.resolve().then(job.run).then((n) => {
        if (n != null && Number.isFinite(n)) {
          shinyCache[job.uid] = { n, at: Date.now() };
          saveCache();
          if (mode === 'shiny') schedule();
        }
      }).catch(() => {}).finally(() => { shinyBusy--; pumpShiny(); });
    }
  }
  function ensureShinyCounts(friends) {
    const cloud = ns()?.Cloud;
    const card = cloud?.friends?.card;
    if (typeof card !== 'function') return;
    for (const friend of friends) {
      if (!friend || friend.uid == null || directShiny(friend) != null) continue;
      const uid = String(friend.uid);
      const cached = shinyCache[uid];
      if (cached && Date.now() - (+cached.at || 0) < SHINY_TTL) continue;
      if (pendingShiny.has(uid)) continue;
      pendingShiny.add(uid);
      shinyQueue.push({
        uid,
        run: async () => {
          try {
            const res = await card.call(cloud.friends, friend.uid);
            const data = res && res.data && typeof res.data === 'object' ? res.data : null;
            if (data) {
              for (const key of ['ownedShiny', 'shinyCount', 'shinies']) {
                if (typeof data[key] === 'number' && Number.isFinite(data[key])) return data[key];
              }
              if (data.card && typeof data.card.ownedShiny === 'number' && Number.isFinite(data.card.ownedShiny)) return data.card.ownedShiny;
            }
          } catch (_) {}
          return teamShiny(friend);
        },
      });
    }
    pumpShiny();
  }
  function ensureStyle() {
    if (document.getElementById('pcg-fr-sort-style')) return;
    const style = document.createElement('style');
    style.id = 'pcg-fr-sort-style';
    style.textContent = `
      .pcg-fr-sort{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;margin-left:2px}
      .pcg-fr-sort-btn{display:inline-flex;align-items:center;height:28px;padding:0 10px;border:2px solid var(--line);border-radius:999px;background:var(--panel-2);color:var(--muted);font:700 12px/1 system-ui,"Microsoft YaHei UI",sans-serif;cursor:pointer;white-space:nowrap}
      .pcg-fr-sort-btn:hover{border-color:#ffffff4d;color:var(--text)}
      .pcg-fr-sort-btn.on{border-color:var(--yellow);color:var(--yellow);background:color-mix(in srgb,var(--yellow) 12%,var(--panel-2))}
    `;
    document.head.appendChild(style);
  }
  function syncButtons() {
    document.querySelectorAll('[data-pcg-fr-sort]').forEach((btn) => {
      const on = btn.dataset.pcgFrSort === mode;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }
  function ensureControls(list, head, cards) {
    ensureStyle();
    let bar = list.querySelector(':scope > .pcg-fr-sort');
    if (!bar) bar = list.querySelector(':scope > .fr-sorth > .pcg-fr-sort');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'pcg-fr-sort';
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', '好友排序');
      bar.innerHTML = '<button type="button" class="pcg-fr-sort-btn" data-pcg-fr-sort="shiny" title="按捕获异色数量从多到少">异色数量</button>' +
        '<button type="button" class="pcg-fr-sort-btn" data-pcg-fr-sort="seen" title="按上次上线时间从近到远">上次上线</button>';
      if (head) head.insertBefore(bar, head.querySelector('.sf') || null);
      else if (cards[0]) list.insertBefore(bar, cards[0]);
      else return;
    }
    syncButtons();
  }
  function reorderCards(list, cards, sorted) {
    let same = true;
    for (let i = 0; i < cards.length; i++) if (cards[i] !== sorted[i]) { same = false; break; }
    if (same) return;
    let marker = list.querySelector(':scope > .pcg-fr-sort-mark');
    if (!marker || marker.nextSibling !== cards[0]) {
      marker?.remove();
      marker = document.createElement('span');
      marker.className = 'pcg-fr-sort-mark';
      marker.hidden = true;
      cards[0].before(marker);
    }
    const frag = document.createDocumentFragment();
    for (const card of sorted) frag.appendChild(card);
    marker.after(frag);
  }
  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    const run = () => { scheduled = false; try { pass(); } catch (_) {} };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else setTimeout(run, 16);
  }
  function pass() {
    const list = document.querySelector('#friends-root .fr-list') || document.querySelector('.fr-list');
    if (!list) return;
    const cards = [...list.querySelectorAll(':scope > .fr-row.fr-tile[data-fr-open]')];
    if (!cards.length) return;
    const head = list.querySelector(':scope > .fr-sorth');
    ensureControls(list, head, cards);
    if (!mode || cards.length < 2) return;
    const byUid = new Map();
    const selected = [];
    for (const friend of friendsList()) {
      if (!friend || friend.uid == null) continue;
      const uid = String(friend.uid);
      byUid.set(uid, friend);
      selected.push(friend);
    }
    const relevant = selected.filter((f) => cards.some((c) => c.dataset.frOpen === String(f.uid)));
    if (mode === 'shiny') ensureShinyCounts(relevant);
    const sorted = [...cards].sort((a, b) => compareFriends(byUid.get(a.dataset.frOpen), byUid.get(b.dataset.frOpen)));
    reorderCards(list, cards, sorted);
  }
  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const btn = target.closest('[data-pcg-fr-sort]');
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      const next = btn.dataset.pcgFrSort;
      if (mode === next) {
        mode = '';
        saveMode();
        syncButtons();
        const render = ns()?.Screens?.friends?.render;
        if (typeof render === 'function') { try { render(); } catch (_) {} }
        else schedule();
      } else {
        mode = next === 'shiny' || next === 'seen' ? next : '';
        saveMode();
        syncButtons();
        schedule();
      }
      return;
    }
    // 使用游戏原生排序时让出控制权，避免两套排序互相覆盖
    if (mode && target.closest('.fr-sorth .sf-sp .sf-o, .fr-sorth .sf-sp [data-d]')) {
      mode = '';
      saveMode();
      syncButtons();
    }
  }, true);
  function start() {
    try {
      const mo = new MutationObserver(() => {
        if (document.querySelector('.fr-list')) schedule();
      });
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (_) {}
    const timer = setInterval(() => {
      if (ns()?.Game) { clearInterval(timer); schedule(); }
    }, 200);
    if (ns()?.Game) { clearInterval(timer); schedule(); }
  }
  start();
})();

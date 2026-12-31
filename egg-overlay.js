(() => {
  'use strict';
  // v4.3 共存：本扩展的孵蛋预测浮层自己绘制（按 ownOverlay 管理，不删别人的同名节点），
  // 同时保证本扩展面板的「收回到悬浮窗」也有 SpiderEggDock 数据可用。

  const STORAGE_KEY = 'spiderEggPredictEnabled';
  const COLS_KEY = 'spiderEggPredictCols';
  const DOCK_KEY = 'spiderEggPredictDocked';
  let docked = false;
  let dockCache = null;
  const OVERLAY_ID = 'spider-egg-overlay';
  let enabled = false;
  let colPrefs = { c1: true, c2: true, c3: true, c4: true };
  let lastStamp = '';
  let lastData = null;
  let ownOverlay = null;
  let pollTimer = null;
  let sideObserver = null;
  let observedRes = null;
  let observedEggs = null;
  let applyingHighlights = false;

  function readEggBridge(detail, reply = 'pcg-egg-forecast-result') {
    let data = null;
    const receive = (event) => { try { data = JSON.parse(event.detail); } catch {} };
    document.addEventListener(reply, receive);
    try { document.dispatchEvent(new CustomEvent('pcg-egg-forecast', { detail })); }
    finally { document.removeEventListener(reply, receive); }
    return data;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function formatLayer(layer) {
    if (!layer) return '无亲代';
    return layer.slot + '号位 ' + layer.name;
  }

  function buildMergedRows(items, mode) {
    const wrap = el('div', 'segg-rows');
    if (!items.length) {
      wrap.append(el('div', 'segg-empty', '3500 颗内未检出'));
      return wrap;
    }
    for (const it of items) {
      const isBerry = !!it.needBerry;
      const rowCls = mode === 'normal'
        ? (isBerry ? 'segg-row berry-normal' : 'segg-row')
        : (isBerry ? 'segg-row berry-shiny' : 'segg-row shiny-base');
      const row = el('div', rowCls);
      row.title = 'k=' + it.k + ' · ' + formatLayer(it.layer);
      const left = el('span', 'segg-row-left');
      left.append(document.createTextNode('再过'), el('b', '', String(it.offset)), document.createTextNode('颗'));
      const badgeText = mode === 'normal'
        ? (isBerry ? '吃果闪' : '普通亲代')
        : (isBerry ? '吃果闪' : '闪光');
      const badgeCls = mode === 'normal'
        ? (isBerry ? 'segg-tag segg-tag-nb' : 'segg-tag segg-tag-n')
        : (isBerry ? 'segg-tag segg-tag-sb' : 'segg-tag segg-tag-s');
      const mid = el('span', badgeCls, badgeText);
      row.append(left, mid);
      wrap.append(row);
    }
    return wrap;
  }

  function findCloseChains(hits, maxGap = 5) {
    const pairs = [];
    for (let i = 0; i < hits.length - 1; i++) {
      const diff = hits[i + 1].offset - hits[i].offset;
      if (diff <= maxGap) {
        pairs.push({ a: hits[i], b: hits[i + 1], diff });
      }
    }
    return pairs;
  }

  function renderOverlay(container, data) {
    container.replaceChildren();

    // 第 1 栏：普通亲代（普通亲代 + 吃果闪 按颗数混排）
    const normalMerged = [
      ...data.normalHits.map(x => ({ ...x, needBerry: false })),
      ...data.normalBerryHits.map(x => ({ ...x, needBerry: true })),
    ].sort((a, b) => a.offset - b.offset).slice(0, 10);
    const col1 = el('div', 'segg-col');
    col1.append(
      el('div', 'segg-pill segg-pill-normal', '普通亲代'),
      buildMergedRows(normalMerged, 'normal')
    );

    // 第 2 栏：闪光亲代（闪光 + 吃果闪 按颗数混排）
    const shinyMerged = [
      ...data.shinyHits.map(x => ({ ...x, needBerry: false })),
      ...data.shinyBerryHits.map(x => ({ ...x, needBerry: true })),
    ].sort((a, b) => a.offset - b.offset).slice(0, 12);
    const col2 = el('div', 'segg-col');
    col2.append(
      el('div', 'segg-pill segg-pill-shiny', '闪光亲代'),
      buildMergedRows(shinyMerged, 'shiny')
    );

    // 第 3 栏：未来 50 颗蛋总预测列表
    const col3 = el('div', 'segg-col');
    col3.append(
      el('div', 'segg-pill segg-pill-list', '未来观测'),
      el('div', 'segg-meta', '当前 k=' + data.laid + (data.bx > 0 ? ' · 已吃果剩 ' + data.bx + ' 颗' : ' · 未吃果') +
        (data.sd > 1 ? ' · 百变怪 ×' + data.sd : '') + (data.gifts ? ' · 赠送蛋排在前面' : '') +
        (data.active ? '' : ' · 放入百变怪辅助后产蛋'))
    );
    const listWrap = el('div', 'segg-rows');
    if (data.server) listWrap.append(el('div', 'segg-empty', '等待游戏服务端确定闪光'));
    for (const it of data.list50) {
      const cls = it.isN
        ? ' hit-normal'
        : it.isNB
          ? ' hit-normal-berry'
          : it.isS
            ? ' hit-shiny'
            : it.isSB
              ? ' hit-shiny-berry'
              : '';
      const row = el('div', 'segg-50-row' + cls);
      const left = el('div', 'segg-50-left');
      left.append(
        el('b', '', '+' + it.offset),
        el('span', 'segg-k', 'k' + it.k)
      );
      const tags = el('div', 'segg-50-tags');
      if (it.twin) tags.append(el('span', 'segg-tag-miss', '双蛋第 2 颗'));
      if (it.isN) tags.append(el('span', 'segg-tag segg-tag-n', '普亲闪'));
      else if (it.isNB) tags.append(el('span', 'segg-tag segg-tag-nb', '吃果普'));
      if (it.isS) tags.append(el('span', 'segg-tag segg-tag-s', '闪亲'));
      else if (it.isSB) tags.append(el('span', 'segg-tag segg-tag-sb', '吃果闪'));
      if (!it.isN && !it.isNB && !it.isS && !it.isSB) {
        tags.append(el('span', 'segg-tag-miss', '普通'));
      }
      row.append(left, tags);
      listWrap.append(row);
    }
    col3.append(listWrap);

    // 第 4 栏：总结与连闪提醒（紧凑零滚动）
    const col4 = el('div', 'segg-col segg-col-summary');
    col4.append(el('div', 'segg-pill segg-pill-summary', '总结提醒'));

    const nextNormalAny = normalMerged[0] || null;
    const nextShinyAny = shinyMerged[0] || null;

    // 闪光亲代总结卡
    if (nextShinyAny) {
      const card = el('div', 'segg-card' + (nextShinyAny.needBerry ? ' segg-card-gold' : ''));
      card.title = 'k=' + nextShinyAny.k + ' · ' + formatLayer(nextShinyAny.layer);
      card.append(el('div', 'segg-card-title', '✨ 闪光亲代'));
      const line1 = el('div', 'segg-card-line');
      if (nextShinyAny.offset === 0) {
        line1.innerHTML = '<span class="segg-hl-red">下一颗就是闪！</span>';
      } else {
        line1.innerHTML = '再孵 <span class="segg-hl-gold">' + nextShinyAny.offset + '</span> 颗，下一颗是闪';
      }
      card.append(line1);
      if (nextShinyAny.needBerry) {
        card.append(el('div', 'segg-card-line segg-hl-red', data.bx > nextShinyAny.offset
          ? '提醒：必须吃果（已覆盖）'
          : '提醒：这颗必须吃果'));
      } else {
        card.append(el('div', 'segg-card-line', '无需吃果'));
      }
      col4.append(card);
    }

    // 普通亲代总结卡
    if (nextNormalAny) {
      const card = el('div', 'segg-card' + (nextNormalAny.needBerry ? ' segg-card-berry' : ''));
      card.title = 'k=' + nextNormalAny.k + ' · ' + formatLayer(nextNormalAny.layer);
      card.append(el('div', 'segg-card-title', '🥚 普通亲代'));
      const line1 = el('div', 'segg-card-line');
      if (nextNormalAny.offset === 0) {
        line1.innerHTML = '<span class="segg-hl-red">下一颗就是闪！</span>';
      } else {
        line1.innerHTML = '再孵 <span class="segg-hl-purple">' + nextNormalAny.offset + '</span> 颗，下一颗是闪';
      }
      card.append(line1);
      if (nextNormalAny.needBerry) {
        card.append(el('div', 'segg-card-line segg-hl-red', data.bx > nextNormalAny.offset
          ? '提醒：必须吃果（已覆盖）'
          : '提醒：这颗必须吃果'));
      } else {
        card.append(el('div', 'segg-card-line', '无需吃果'));
      }
      col4.append(card);
    }

    // 5 颗内连闪提醒（去掉括号，简洁防手快）
    const shiny50 = data.list50.filter(it => it.isS || it.isSB);
    const closePairs = findCloseChains(shiny50, 5);
    if (closePairs.length) {
      const warnCard = el('div', 'segg-card segg-card-warn');
      warnCard.append(el('div', 'segg-card-title', '⚠️ 5颗内连闪 · 防手快'));
      for (const p of closePairs.slice(0, 2)) {
        warnCard.append(el(
          'div',
          'segg-card-line',
          '+' + p.a.offset + ' 与 +' + p.b.offset + ' 颗仅隔 ' + p.diff + ' 颗！'
        ));
      }
      col4.append(warnCard);
    } else if (!data.server) {
      const okCard = el('div', 'segg-card segg-card-ok');
      okCard.append(el('div', 'segg-card-line', '✅ 未来 50 颗内无连闪'));
      col4.append(okCard);
    }

    const colsToMount = [
      colPrefs.c1 !== false ? col1 : el('div', 'segg-col-hidden'),
      colPrefs.c2 !== false ? col2 : el('div', 'segg-col-hidden'),
      colPrefs.c3 !== false ? col3 : el('div', 'segg-col-hidden'),
      colPrefs.c4 !== false ? col4 : el('div', 'segg-col-hidden'),
    ];
    container.append(...colsToMount);
  }

  function disconnectSideObserver() {
    if (sideObserver) {
      sideObserver.disconnect();
      sideObserver = null;
    }
    observedRes = null;
    observedEggs = null;
  }

  function ensureSideObserver() {
    const resEl = document.getElementById('pen-res');
    const eggsEl = document.getElementById('pen-eggs');
    if (resEl === observedRes && eggsEl === observedEggs && sideObserver) return;
    disconnectSideObserver();
    if (!resEl && !eggsEl) return;
    sideObserver = new MutationObserver(() => {
      if (applyingHighlights || !enabled || !lastData) return;
      // 游戏每 5 秒会通过 UI.morph 重写 #pen-res 和 #pen-eggs，在微任务阶段立即补回样式与角标，避免渲染出闪烁帧
      updateSideHighlights(lastData);
    });
    const opts = { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] };
    if (resEl) sideObserver.observe(resEl, opts);
    if (eggsEl) sideObserver.observe(eggsEl, opts);
    observedRes = resEl;
    observedEggs = eggsEl;
  }

  function clearSideHighlights() {
    applyingHighlights = true;
    try {
      for (const card of document.querySelectorAll('#pen-res [data-uid]')) {
        card.classList.remove('segg-next-parent', 'segg-next-parent-shiny', 'segg-next-parent-berry');
        card.querySelector('.segg-parent-badge')?.remove();
      }
      for (const card of document.querySelectorAll('#pen-eggs [data-egg]')) {
        card.classList.remove('segg-egg-shiny');
        card.querySelector('.segg-egg-badge')?.remove();
      }
    } finally {
      sideObserver?.takeRecords();
      applyingHighlights = false;
    }
  }

  function updateSideHighlights(data) {
    applyingHighlights = true;
    try {
      // 1. 左侧寄放中：高亮下一颗蛋亲代位置（若下一颗为闪/吃果闪则强高亮标注）
      const nextItem = data.list50[0] || null;
      const nextUid = nextItem?.layer?.uid || '';
      let nextState = 'normal';
      let badgeText = '下一颗蛋';
      if (nextItem) {
        if (nextItem.nextShiny) {
          nextState = 'shiny';
          badgeText = '✨ 下一颗蛋必闪';
        } else if (nextItem.berryOnly) {
          nextState = 'berry';
          badgeText = '🍇 吃果下颗必闪';
        }
      }
      const targetBadgeClass = 'segg-parent-badge ' + nextState;
      for (const card of document.querySelectorAll('#pen-res [data-uid]')) {
        const match = !!nextUid && card.dataset.uid === nextUid;
        const wantNormal = match && nextState === 'normal';
        const wantShiny = match && nextState === 'shiny';
        const wantBerry = match && nextState === 'berry';
        if (card.classList.contains('segg-next-parent') !== wantNormal) {
          card.classList.toggle('segg-next-parent', wantNormal);
        }
        if (card.classList.contains('segg-next-parent-shiny') !== wantShiny) {
          card.classList.toggle('segg-next-parent-shiny', wantShiny);
        }
        if (card.classList.contains('segg-next-parent-berry') !== wantBerry) {
          card.classList.toggle('segg-next-parent-berry', wantBerry);
        }
        let badge = card.querySelector('.segg-parent-badge');
        if (match) {
          if (!badge) {
            badge = el('span', targetBadgeClass, badgeText);
            card.append(badge);
          } else {
            if (badge.className !== targetBadgeClass) badge.className = targetBadgeClass;
            if (badge.textContent !== badgeText) badge.textContent = badgeText;
          }
        } else if (badge) {
          badge.remove();
        }
      }

      // 2. 右侧孵化器：若已产出的蛋是闪蛋，高亮标注「✨ 闪蛋」
      const shinyEggs = new Map(data.shinyEggs);
      for (const card of document.querySelectorAll('#pen-eggs [data-egg]')) {
        const shinyCount = shinyEggs.get(card.dataset.egg) || 0;
        const isShiny = shinyCount > 0;
        if (card.classList.contains('segg-egg-shiny') !== isShiny) {
          card.classList.toggle('segg-egg-shiny', isShiny);
        }
        let badge = card.querySelector('.segg-egg-badge');
        if (isShiny) {
          if (!badge) {
            badge = el('span', 'segg-egg-badge');
            card.append(badge);
          }
          const label = shinyCount > 1 ? '✨ 双闪蛋' : '✨ 闪蛋';
          if (badge.textContent !== label) badge.textContent = label;
        } else if (badge) {
          badge.remove();
        }
      }
    } finally {
      sideObserver?.takeRecords();
      applyingHighlights = false;
    }
  }

  function removeOverlay() {
    disconnectSideObserver();
    if (ownOverlay) {
      ownOverlay.remove();
      ownOverlay = null;
    }
    clearSideHighlights();
    lastStamp = '';
    lastData = null;
  }

  function sync() {
    if (!enabled) {
      removeOverlay();
      return;
    }
    const screen = document.getElementById('screen-pension');
    if (!screen || !screen.classList.contains('active')) {
      removeOverlay();
      return;
    }
    const scene = document.getElementById('pen-scene');
    if (!scene) return;
    let overlay = ownOverlay && ownOverlay.isConnected ? ownOverlay : null;
    if (!overlay || overlay.parentElement !== scene) {
      if (overlay) overlay.remove();
      overlay = document.createElement('div');
      overlay.id = OVERLAY_ID;
      scene.appendChild(overlay);
      ownOverlay = overlay;
      lastStamp = '';
      lastData = null;
    }
    ensureSideObserver();
    const result = readEggBridge(lastStamp);
    if (result?.data) {
      lastStamp = result.signature;
      lastData = result.data;
      renderOverlay(overlay, lastData);
    }
    if (lastData) updateSideHighlights(lastData);
  }

  function startLoop() {
    if (pollTimer) return;
    pollTimer = setInterval(sync, 600);
    sync();
  }

  function stopLoop() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    removeOverlay();
  }

  function applyEnabled(val) {
    enabled = val === true;
    if (enabled) startLoop();
    else stopLoop();
  }

  function applyCols(val) {
    const map = val && typeof val === 'object' ? val : {};
    colPrefs = {
      c1: map.c1 !== false,
      c2: map.c2 !== false,
      c3: map.c3 !== false,
      c4: map.c4 !== false,
    };
    lastStamp = '';
    dockCache = null;
    if (enabled) sync();
  }

  globalThis.SpiderEggDock = () => {
    if (!enabled || !docked) return {html:''};
    const result = readEggBridge(dockCache?.stamp ?? '');
    if (!result?.data) return dockCache || { html: '', waiting: true };
    const container = document.createElement('div');
    renderOverlay(container, result.data);
    dockCache = { stamp: result.signature, html: container.innerHTML };
    return dockCache;
  };

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[DOCK_KEY]) { docked = changes[DOCK_KEY].newValue === true; sync(); }
    if (changes[COLS_KEY]) applyCols(changes[COLS_KEY].newValue);
    if (changes[STORAGE_KEY]) applyEnabled(changes[STORAGE_KEY].newValue);
  });

  chrome.storage.local.get([STORAGE_KEY, COLS_KEY, DOCK_KEY]).then(data => {
    docked = data?.[DOCK_KEY] === true;
    applyCols(data?.[COLS_KEY]);
    applyEnabled(data?.[STORAGE_KEY]);
  }, () => {});

  // ---- 培育屋：按目标剩余时间自动选树果喂蛋 ----
  const PEN_MIN = { 'berry-oran': 5, 'berry-pecha': 15, 'berry-sitrus': 30 };
  const PEN_NAME = { 'berry-oran': '橙橙果', 'berry-pecha': '桃桃果', 'berry-sitrus': '文柚果' };
  const PEN_UNIT = 5 * 60000;
  const PEN_INPUT_KEY = 'pcgPenFeedTarget';
  const PEN_AUTO_KEY = 'pcgPenAutoFeedOn';
  const PEN_STATE_KEY = 'pcgPenFeedState';
  const PEN_STATUS_KEY = 'pcgPenFeedStatus';
  let penCtl = null, penFeeding = false, penCssDone = false, penAutoCooldownUntil = 0;

  function penRead() {
    return readEggBridge('timer', 'pcg-egg-timer-result');
  }
  function penFmt(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    if (h) return `${h}时${String(m).padStart(2, '0')}分`;
    return s ? `${m}分${String(s).padStart(2, '0')}秒` : `${m}分`;
  }
  function penStock() {
    const out = {};
    document.querySelectorAll('#pen-berries button[data-berry]').forEach((b) => {
      const k = b.dataset.berry;
      if (!(k in PEN_MIN)) return;
      const n = Number((b.querySelector('.bag-qty')?.textContent || '').replace(/[^\d]/g, ''));
      out[k] = Number.isFinite(n) ? n : 0;
    });
    return out;
  }
  function penBerryName(key) {
    const b = document.querySelector(`#pen-berries button[data-berry="${key}"]`);
    const lab = (b?.getAttribute('aria-label') || '').split(/[,，]/)[0].trim();
    return lab || PEN_NAME[key] || key;
  }
  function penParseTarget(raw) {
    const s = String(raw || '').trim();
    if (!s) return { error: '先填目标剩余分钟或时间（如 30 / 12:30）' };
    const m = s.match(/^(\d{1,2}):(\d{2})$/);
    if (m) {
      const hh = +m[1], mm = +m[2];
      if (hh > 23 || mm > 59) return { error: '时间格式应为 HH:MM' };
      const now = new Date();
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0).getTime();
      let ms = at - now.getTime();
      if (ms <= 0) ms += 24 * 3600000;
      return { ms, clock: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` };
    }
    const h = s.match(/^(\d+(?:\.\d+)?)\s*(?:h|小时)\s*(?:(\d+(?:\.\d+)?)\s*(?:m|分|分钟)?)?$/i);
    if (h) return { ms: (Number(h[1]) * 60 + (Number(h[2]) || 0)) * 60000 };
    const n = Number(s.replace(/[分分钟mM\s]/g, ''));
    if (!Number.isFinite(n) || n < 0) return { error: '填剩余分钟（如 30）或时间 HH:MM' };
    return { ms: n * 60000 };
  }
  function penPlan(cur, targetMs, stock) {
    if (cur.juice > 0 && cur.strength > 0) {
      // A charge is consumed only when the unboosted berry would not finish the egg.
      const keys = Object.keys(PEN_MIN).filter((key) => stock[key] > 0);
      let frontier = [{ keys: [], remaining: cur.remaining, juice: cur.juice, used: {} }], best = null;
      const better = (a, b) => !b || Math.abs(a.remaining - targetMs) < Math.abs(b.remaining - targetMs)
        || (Math.abs(a.remaining - targetMs) === Math.abs(b.remaining - targetMs) && a.keys.length < b.keys.length);
      for (let n = 0; n < 96 && frontier.length; n++) {
        const next = new Map();
        for (const state of frontier) for (const key of keys) {
          if ((state.used[key] || 0) >= stock[key]) continue;
          const base = PEN_MIN[key] * 60000, charged = state.juice > 0 && state.remaining > base;
          const remaining = Math.max(0, state.remaining - base * (1 + (charged ? cur.strength : 0)));
          if (targetMs > 0 && remaining === 0) continue;
          const candidate = { keys: [...state.keys, key], remaining, juice: state.juice - +charged, used: { ...state.used, [key]: (state.used[key] || 0) + 1 } };
          if (better(candidate, best)) best = candidate;
          if (remaining > targetMs) next.set(JSON.stringify([remaining, candidate.juice, keys.map((k) => candidate.used[k] || 0)]), candidate);
        }
        if (targetMs === 0 && best?.remaining === 0) break;
        frontier = [...next.values()].sort((a, b) => Math.abs(a.remaining - targetMs) - Math.abs(b.remaining - targetMs)).slice(0, 4096);
      }
      return best && (targetMs > 0 || best.remaining === 0) ? { keys: best.keys, remaining: best.remaining } : { none: true };
    }
    const maxT = Math.min(96, Math.ceil((cur.remaining || 0) / PEN_UNIT) + 8);
    const ways = Array(maxT + 1);
    ways[0] = [];
    for (const [key, unit] of [['berry-sitrus', 6], ['berry-pecha', 3], ['berry-oran', 1]]) {
      const lim = Math.min(stock[key] || 0, maxT);
      for (let i = 0; i < lim; i++) {
        let changed = false;
        for (let t = maxT; t >= unit; t--) {
          const prev = ways[t - unit];
          if (prev && (!ways[t] || ways[t].length > prev.length + 1)) {
            ways[t] = [...prev, key];
            changed = true;
          }
        }
        if (!changed) break;
      }
    }
    let bestU = -1, bestDiff = Infinity, bestCount = Infinity;
    if (targetMs === 0) {
      const need = Math.max(1, Math.ceil(cur.remaining / PEN_UNIT));
      for (let u = need; u <= Math.min(maxT, need + 5); u++) {
        const w = ways[u];
        if (!w) continue;
        if (w.length < bestCount || (w.length === bestCount && u < bestU)) {
          bestCount = w.length;
          bestU = u;
        }
      }
    } else {
      const maxU = Math.min(maxT, Math.floor((cur.remaining - 1) / PEN_UNIT));
      for (let u = 0; u <= maxU; u++) {
        const w = ways[u];
        if (!w) continue;
        const remainAfter = cur.remaining - u * PEN_UNIT;
        const diff = Math.abs(remainAfter - targetMs);
        if (diff < bestDiff - 1e-6 || (Math.abs(diff - bestDiff) <= 1e-6 && (bestU < 0 || u < bestU))) {
          bestDiff = diff;
          bestU = u;
        }
      }
    }
    if (bestU <= 0) return { none: true };
    return { keys: ways[bestU], remaining: Math.max(0, cur.remaining - bestU * PEN_UNIT) };
  }
  function penWriteStatus(text, err) {
    try { localStorage.setItem(PEN_STATUS_KEY, JSON.stringify({ text: text || '', err: !!err, at: Date.now() })); } catch {}
  }
  function penSay(text, err) {
    penWriteStatus(text, err);
    if (!penCtl) return;
    const m = penCtl.querySelector('.pcg-pen-msg');
    if (!m) return;
    m.textContent = text || '';
    m.classList.toggle('is-err', !!err);
  }
  function penEnsureCtl() {
    if (!penCssDone) {
      penCssDone = true;
      const st = document.createElement('style');
      st.id = 'pcg-pen-time-css';
      st.textContent = `
#pcg-pen-time{position:absolute;right:10px;bottom:12px;z-index:211;display:flex;flex-wrap:wrap;align-items:center;gap:5px;max-width:calc(100% - 20px);padding:4px 6px;border:1px solid #7d6348;border-radius:10px;background:rgba(18,15,24,.88);color:#f5ead8;font:12px/1.2 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 2px 8px #0007;box-sizing:border-box}
#pcg-pen-time *{box-sizing:border-box}
#pcg-pen-time .pcg-pen-main{display:flex;flex-wrap:wrap;align-items:center;gap:5px;flex:1 1 auto;min-width:0}
#pcg-pen-time .pcg-pen-cur{white-space:nowrap;color:#f2c653;font-weight:700}
#pcg-pen-time .pcg-pen-input{width:88px;height:24px;padding:0 6px;border:1px solid #7d6348;border-radius:7px;background:rgba(20,16,22,.8);color:#f5ead8;font:12px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;outline:none;color-scheme:dark}
#pcg-pen-time .pcg-pen-input:focus{border-color:#f2c653}
#pcg-pen-time .pcg-pen-go{height:24px;padding:0 8px;border:1px solid #f4d267;border-radius:7px;background:linear-gradient(180deg,#d8a72f,#b98a22);color:#21170c;font:700 12px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;white-space:nowrap}
#pcg-pen-time .pcg-pen-min{height:24px;padding:0 6px;border:1px solid #51483d;border-radius:7px;background:rgba(30,26,34,.9);color:#cfc0a6;font:11px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;white-space:nowrap}
#pcg-pen-time .pcg-pen-min:hover{border-color:#f2c653;color:#f2c653}
#pcg-pen-time .pcg-pen-tab{display:none;height:26px;padding:0 9px;border:1px solid #f4d267;border-radius:9px;background:linear-gradient(180deg,#d8a72f,#b98a22);color:#21170c;font:700 12px system-ui,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;white-space:nowrap;box-shadow:0 2px 8px #0007}
#pcg-pen-time.is-busy .pcg-pen-main{opacity:.65;pointer-events:none}
#pcg-pen-time.is-collapsed{top:8px;right:8px;bottom:auto;padding:0;border:0;background:transparent;box-shadow:none}
#pcg-pen-time.is-collapsed .pcg-pen-main{display:none}
#pcg-pen-time.is-collapsed .pcg-pen-tab{display:inline-flex;align-items:center}
#pcg-pen-time .pcg-pen-msg{flex:1 1 100%;font-size:11px;line-height:1.35;color:#cfc0a6}
#pcg-pen-time .pcg-pen-msg:empty{display:none}
#pcg-pen-time .pcg-pen-msg.is-err{color:#ff9a9a}
@media(max-width:560px){#pcg-pen-time{right:6px;bottom:66px}}`;
      (document.head || document.documentElement).appendChild(st);
    }
    const scene = document.getElementById('pen-scene');
    if (!scene) return null;
    if (penCtl && penCtl.isConnected) return penCtl;
    const box = document.createElement('div');
    box.id = 'pcg-pen-time';
    box.innerHTML = '<button class="pcg-pen-tab" type="button" title="展开自动喂果">喂果</button><div class="pcg-pen-main"><span class="pcg-pen-cur">剩 —</span><input class="pcg-pen-input" type="text" inputmode="decimal" autocomplete="off" placeholder="剩余分/HH:MM" title="填目标剩余分钟（如 30，0=立刻生蛋）或目标时间 HH:MM"><button class="pcg-pen-go" type="button">自动喂果</button><button class="pcg-pen-min" type="button" title="收起，不挡住果实喂养">收起</button><span class="pcg-pen-msg"></span></div>';
    scene.appendChild(box);
    penCtl = box;
    const input = box.querySelector('.pcg-pen-input');
    try { input.value = localStorage.getItem(PEN_INPUT_KEY) || ''; } catch {}
    try { if (localStorage.getItem('pcgPenTimeCollapsed') === '1') box.classList.add('is-collapsed'); } catch {}
    input.addEventListener('input', () => { try { localStorage.setItem(PEN_INPUT_KEY, input.value); } catch {} });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void penAutoFeed(); } });
    box.querySelector('.pcg-pen-go').addEventListener('click', () => void penAutoFeed());
    box.querySelector('.pcg-pen-tab').addEventListener('click', () => {
      box.classList.remove('is-collapsed');
      try { localStorage.setItem('pcgPenTimeCollapsed', '0'); } catch {}
      penAvoidBerries();
    });
    box.querySelector('.pcg-pen-min').addEventListener('click', () => {
      box.classList.add('is-collapsed');
      box.style.bottom = '';
      try { localStorage.setItem('pcgPenTimeCollapsed', '1'); } catch {}
    });
    setTimeout(penAvoidBerries, 50);
    return box;
  }
  // 悬浮条默认放在培育屋树果栏上方，避免挡住果实喂养按钮；收起后变成右上角小按钮
  function penAvoidBerries() {
    if (!penCtl || !penCtl.isConnected || penCtl.classList.contains('is-collapsed')) return;
    const scene = document.getElementById('pen-scene');
    const berries = document.getElementById('pen-berries');
    if (!scene || !berries) return;
    const sr = scene.getBoundingClientRect(), br = berries.getBoundingClientRect();
    if (!sr.height || !br.height || !br.width) { penCtl.style.bottom = ''; return; }
    penCtl.style.bottom = Math.max(12, Math.round(sr.bottom - br.top + 8)) + 'px';
  }
  async function penAutoFeed() {
    if (penFeeding) return;
    if (document.documentElement.dataset.pcgAutoBreed === '1') { penSay('自动培育正在管理喂果'); return; }
    const ctl = penEnsureCtl();
    if (!ctl) { penWriteStatus('请先打开培育屋页面再执行自动喂果', true); return; }
    const input = ctl.querySelector('.pcg-pen-input');
    const parsed = penParseTarget(input.value);
    if (parsed.error) { penSay(parsed.error, true); return; }
    const cur = penRead();
    if (!cur) { penSay('等待游戏存档载入', true); return; }
    if (!cur.goal) { penSay('当前没有可生蛋的亲代或百变怪', true); return; }
    if (cur.full) { penSay('孵化器已满，生蛋暂停中', true); return; }
    if (cur.remaining <= 0) { penSay('下一颗蛋已就绪，无需喂果', true); return; }
    if (parsed.ms >= cur.remaining) { penSay(`当前还剩 ${penFmt(cur.remaining)}，已不晚于目标`, true); return; }
    const btnAny = [...document.querySelectorAll('#pen-berries button[data-berry]')].some((b) => !b.disabled);
    if (!btnAny) { penSay('当前不能喂果（需要百变怪、蛋位未满且有树果）', true); return; }
    const plan = penPlan(cur, parsed.ms, penStock());
    if (plan.none) { penSay('现有树果无法达到目标时间', true); return; }
    const counts = {};
    plan.keys.forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
    const planText = Object.entries(counts).map(([k, n]) => `${penBerryName(k)}×${n}`).join(' + ');
    penFeeding = true;
    ctl.classList.add('is-busy');
    penSay(`准备喂 ${planText}，之后剩 ${penFmt(plan.remaining)}`);
    const before = cur.eggs;
    let fed = 0, stalled = false;
    try {
      for (const key of plan.keys) {
        if (document.documentElement.dataset.pcgAutoBreed === '1') return;
        if (!document.querySelector('#screen-pension.active')) { penSay('已离开培育屋页面，停止喂果'); break; }
        const btn = document.querySelector(`#pen-berries button[data-berry="${key}"]`);
        if (!btn || btn.disabled) break;
        const stockBefore = penStock()[key] ?? 0;
        btn.click();
        fed++;
        // 不每颗都解析整份存档：用树果栏位数量是否减少来确认这一次喂果生效，最多等 0.9 秒
        let changed = false;
        for (let w = 0; w < 9; w++) {
          await new Promise((r) => setTimeout(r, 100));
          const nowBtn = document.querySelector(`#pen-berries button[data-berry="${key}"]`);
          const stockNow = penStock()[key] ?? 0;
          if (stockNow < stockBefore || !nowBtn || nowBtn.disabled) { changed = true; break; }
        }
        if (!changed) { stalled = true; break; }
        const live = penRead();
        if (!live || live.eggs > before || live.remaining <= parsed.ms + 1000) break;
        if (fed >= 96) break;
      }
    } catch (e) {
      penSay(String(e?.message || e), true);
    } finally {
      penFeeding = false;
      ctl.classList.remove('is-busy');
    }
    if (stalled) {
      penAutoCooldownUntil = Date.now() + 60000;
      penSay('树果数量没有变化，自动喂果已暂停 1 分钟。请确认培育屋可喂果后再试', true);
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
    const after = penRead();
    if (after && after.eggs > before) penSay(`已生蛋！喂了 ${planText} · 剩 ${penFmt(after.remaining)}`);
    else if (after) penSay(`已喂 ${planText}（${fed} 个）· 剩 ${penFmt(after.remaining)}${parsed.clock ? ` · 目标 ${parsed.clock}` : ''}`);
    else penSay(`已喂 ${fed} 个`, true);
    // 自动模式下如果存档里的剩余时间没有跟着减少，说明游戏还没把喂果写回存档：
    // 暂停自动一段时间，避免每 5 秒按旧剩余时间反复补喂把游戏卡住/浪费树果。
    if (fed > 0 && after && after.eggs <= before && after.remaining >= cur.remaining - 1000) {
      penAutoCooldownUntil = Date.now() + 60000;
      penSay(`已喂 ${fed} 个，但存档剩余时间暂未变化，自动喂果暂停 1 分钟`, true);
    } else {
      penAutoCooldownUntil = Date.now() + 8000;
    }
  }
  function penTickCtl() {
    const screen = document.getElementById('screen-pension');
    const berries = document.getElementById('pen-berries');
    const onPension = !!(screen && screen.classList.contains('active') && berries);
    if (!onPension) {
      // 不在培育屋时不解析整份存档，只写一个轻量状态给外部「自动」页
      try {
        localStorage.setItem(PEN_STATE_KEY, JSON.stringify({
          onPension: false, hasGoal: false, full: false, remaining: 0, eggs: 0, cap: 0, at: Date.now()
        }));
      } catch {}
      return;
    }
    if (document.hidden) return;
    const cur = penRead();
    try {
      localStorage.setItem(PEN_STATE_KEY, JSON.stringify({
        onPension,
        hasGoal: !!(cur && cur.goal),
        full: !!(cur && cur.full),
        remaining: cur ? Math.max(0, Number(cur.remaining) || 0) : 0,
        eggs: cur ? Number(cur.eggs) || 0 : 0,
        cap: cur ? Number(cur.cap) || 0 : 0,
        at: Date.now()
      }));
    } catch {}
    const ctl = penEnsureCtl();
    if (!ctl) return;
    penAvoidBerries();
    const input = ctl.querySelector('.pcg-pen-input');
    try {
      if (input && document.activeElement !== input) {
        const saved = localStorage.getItem(PEN_INPUT_KEY) || '';
        if (input.value !== saved) input.value = saved;
      }
    } catch {}
    const curEl = ctl.querySelector('.pcg-pen-cur');
    if (curEl) curEl.textContent = !cur || !cur.goal ? '剩 —' : cur.full ? '孵化器满' : `剩 ${penFmt(cur.remaining)}`;
    // 外部配置开启自动喂果后：进入培育屋页面时，剩余时间晚于目标就自动按最少树果方案喂到达标
    try {
      if (document.documentElement.dataset.pcgAutoBreed !== '1' && !penFeeding && Date.now() >= penAutoCooldownUntil && cur && cur.goal && !cur.full && cur.remaining > 0 && localStorage.getItem(PEN_AUTO_KEY) === '1') {
        const raw = input ? input.value : (localStorage.getItem(PEN_INPUT_KEY) || '');
        const parsed = penParseTarget(raw);
        if (!parsed.error && parsed.ms < cur.remaining - 1000) {
          if (input && input.value !== raw) input.value = raw;
          void penAutoFeed();
        }
      }
    } catch {}
  }
  if (!globalThis.__pcgPenFeedTimer) {
    globalThis.__pcgPenFeedTimer = setInterval(penTickCtl, 5000);
    setTimeout(penTickCtl, 300);
  }
  if (!globalThis.__pcgPenFeedEvents) {
    globalThis.__pcgPenFeedEvents = true;
    document.addEventListener('pcg-pen-config', () => {
      try {
        if (document.getElementById('screen-pension')?.classList.contains('active')) {
          const ctl = penEnsureCtl();
          const input = ctl?.querySelector('.pcg-pen-input');
          const saved = localStorage.getItem(PEN_INPUT_KEY) || '';
          if (input && document.activeElement !== input && input.value !== saved) input.value = saved;
        }
      } catch {}
      penTickCtl();
    });
    document.addEventListener('pcg-pen-run', () => {
      try {
        const ctl = penEnsureCtl();
        const input = ctl?.querySelector('.pcg-pen-input');
        const saved = localStorage.getItem(PEN_INPUT_KEY) || '';
        if (input) input.value = saved;
      } catch {}
      void penAutoFeed();
    });
  }
})();

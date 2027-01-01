  'use strict';
  const { BUILD, VERSION, gfURL, INSTALL_URL, newest, lastAsk, newer } = gate;   // from the boot gate
  if (window.__catchCompass) return;
  window.__catchCompass = true;
  // Egg Stargazing, now the Eggs tab, stands down when it sees either flag
  window.__pcTools = VERSION;
  window.__eggQuery = true;
  // Up to 6.7.5 a server tool warning turned the script off for good with this flag. A warning no longer stops it,
  // so a flag left behind goes
  try { localStorage.removeItem('seal-pc-off'); } catch {}

  // ---------- Read-only handle on the game's module table ----------
  // Forward freeze unchanged and retain the module table once. Keep the same callable
  // for this document: restoring it later would invalidate references held by the game.
  let NS = null, listening = true;
  const isNamespace = (o) => !!o && typeof o === 'object' &&
    'STORY' in o && 'Adventure' in o && 'Game' in o && 'DAYTIME' in o && 'WEATHER' in o;
  Object.freeze = new Proxy(Object.freeze, {
    apply(target, receiver, args) {
      const result = Reflect.apply(target, receiver, args);
      // The game's freeze already succeeded: nothing in this check may throw into its call
      if (listening) {
        try {
          if (isNamespace(result)) {
            NS = result;
            listening = false;
            if (localStorage.getItem('cc-debug') === '1') window.__ccNS = NS;
          }
        } catch {}
      }
      return result;
    },
  });

  // 扩展版：若游戏模块表已被更早的钩子（pcg-ns-hook.js / 蛛 mine-engine.js）捕获，直接同步过来，
  // 避免因注入时序错过冻结时机而一直停在“等待游戏加载…”。
  let syncSharedNSTimer = 0;
  const stopSyncSharedNS = () => { if (syncSharedNSTimer) { clearInterval(syncSharedNSTimer); syncSharedNSTimer = 0; } };
  const syncSharedNS = () => {
    if (NS || !listening) { stopSyncSharedNS(); return; }
    try {
      const shared = window.__PCG_NS__ || window.__SPIDER_ROAD_NS__ || null;
      if (isNamespace(shared)) {
        NS = shared;
        listening = false;
        stopSyncSharedNS();
        if (localStorage.getItem('cc-debug') === '1') window.__ccNS = NS;
      }
    } catch {}
  };
  syncSharedNS();
  if (!NS && listening) syncSharedNSTimer = setInterval(syncSharedNS, 100);

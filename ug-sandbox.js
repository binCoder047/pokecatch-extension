(() => {
  'use strict';

  function createEngineRuntime(swiftKit) {
    const noop = () => {};
    const ctor = function () {};
    const BUILTINS = [
      'Array', 'Object', 'Number', 'String', 'Boolean', 'Symbol', 'BigInt', 'Function',
      'Date', 'RegExp', 'Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError',
      'Map', 'Set', 'WeakMap', 'WeakSet', 'Promise', 'Proxy', 'Reflect', 'JSON', 'Intl',
      'ArrayBuffer', 'SharedArrayBuffer', 'DataView', 'Int8Array', 'Uint8Array', 'Uint8ClampedArray',
      'Int16Array', 'Uint16Array', 'Int32Array', 'Uint32Array', 'Float32Array', 'Float64Array',
      'BigInt64Array', 'BigUint64Array', 'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder',
      'AbortController', 'AbortSignal', 'crypto', 'structuredClone',
      'isNaN', 'isFinite', 'parseInt', 'parseFloat', 'encodeURI', 'decodeURI',
      'encodeURIComponent', 'decodeURIComponent', 'atob', 'btoa', 'Infinity', 'NaN', 'undefined',
    ];
    const NULL_PROPS = new Set([
      'nextSibling', 'previousSibling', 'parentNode', 'parentElement', 'firstChild', 'lastChild',
      'firstElementChild', 'lastElementChild', 'nextElementSibling', 'previousElementSibling', 'offsetParent',
    ]);
    const NULL_CALLS = new Set(['nextNode', 'previousNode', 'closest']);

    function makeStub() {
      const nil = () => null;
      const stub = new Proxy(function () {}, {
        get(_t, prop) {
          if (prop === Symbol.toPrimitive) return () => '';
          if (prop === 'then' || prop === 'catch' || prop === 'finally') return undefined;
          if (prop === Symbol.iterator) return function* () {};
          if (prop === 'length' || prop === 'size') return 0;
          if (prop === 'hidden') return true;
          if (prop === 'matches') return false;
          if (prop === 'toString' || prop === 'valueOf') return () => '';
          // 标题页会从 template 取节点，并读取查询结果的父节点。
          if (prop === 'querySelector') return () => new Proxy(stub, {
            get(target, key) { return key === 'parentNode' ? stub : target[key]; }
          });
          if (prop === 'createElement') return name => name === 'template' ? { content: { firstElementChild: stub } } : stub;
          if (NULL_PROPS.has(prop)) return null;
          if (NULL_CALLS.has(prop)) return nil;
          return stub;
        },
        set: () => true,
        has: () => true,
        deleteProperty: () => true,
        apply: () => stub,
        construct: () => stub,
      });
      return stub;
    }

    function makeEnv(real, lang) {
      const stub = makeStub();
      const store = new Map();
      const state = { timers: false };
      const localStorage = {
        getItem: (k) => (store.has(String(k)) ? store.get(String(k)) : null),
        setItem: (k, v) => { store.set(String(k), String(v)); },
        removeItem: (k) => { store.delete(String(k)); },
        clear: () => { store.clear(); },
        key: (i) => [...store.keys()][i] ?? null,
        get length() { return store.size; },
      };
      const g = {};
      for (const k of BUILTINS) if (real[k] !== undefined) g[k] = real[k];
      g.Math = Object.create(real.Math);
      Object.assign(g, {
        console: { log: noop, info: noop, debug: noop, warn: noop, error: noop, table: noop, group: noop, groupEnd: noop, trace: noop },
        document: stub, localStorage, sessionStorage: localStorage,
        navigator: { language: 'zh-CN', languages: ['zh-CN'], userAgent: 'SpiderUGSandbox', onLine: false, maxTouchPoints: 0, clipboard: stub },
        location: {
          origin: 'https://pokecatch-online.app', href: 'https://pokecatch-online.app/', protocol: 'https:',
          host: 'pokecatch-online.app', hostname: 'pokecatch-online.app', pathname: '/', hash: '', search: '',
          reload: noop, replace: noop, assign: noop,
        },
        history: stub, screen: { width: 1280, height: 800, orientation: stub }, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
        setTimeout: (fn, ms, ...a) => {
          if (state.timers && !(ms > 0)) {
            Promise.resolve().then(() => { try { fn(...a); } catch {} });
          }
          return 0;
        },
        clearTimeout: noop, setInterval: noop, clearInterval: noop, requestAnimationFrame: noop, cancelAnimationFrame: noop,
        requestIdleCallback: noop, cancelIdleCallback: noop,
        queueMicrotask: (fn) => Promise.resolve().then(fn),
        performance: { now: () => (real.performance ? real.performance.now() : Date.now()), mark: noop, measure: noop, getEntriesByType: () => [] },
        matchMedia: () => ({ matches: false, media: '', addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }),
        addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, postMessage: noop,
        fetch: () => new Promise(() => {}), XMLHttpRequest: ctor, WebSocket: ctor, EventSource: ctor, BroadcastChannel: ctor,
        Worker: undefined, SharedWorker: undefined, indexedDB: undefined, caches: undefined, Notification: undefined,
        visualViewport: undefined, alert: noop, confirm: () => false, prompt: () => null, open: noop, close: noop, focus: noop,
        blur: noop, scrollTo: noop, scroll: noop, scrollBy: noop, print: noop, getComputedStyle: () => stub, getSelection: () => stub,
        Image: ctor, Audio: ctor, AudioContext: undefined, webkitAudioContext: undefined, OffscreenCanvas: undefined, Path2D: ctor,
        ResizeObserver: ctor, MutationObserver: ctor, IntersectionObserver: ctor, PerformanceObserver: ctor, FileReader: ctor,
        DOMParser: ctor, XMLSerializer: ctor, FontFace: ctor,
        Node: function Node() {}, Element: function Element() {}, HTMLElement: function HTMLElement() {},
        HTMLImageElement: function HTMLImageElement() {}, HTMLCanvasElement: function HTMLCanvasElement() {},
        SVGElement: function SVGElement() {}, Event: function Event() {}, CustomEvent: function CustomEvent() {},
        KeyboardEvent: function KeyboardEvent() {}, PointerEvent: function PointerEvent() {}, File: function File() {},
        NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 }, CSS: { escape: (s) => String(s), supports: () => false },
        supabase: stub, onbeforeunload: null, isSecureContext: true,
        LANG_PICK: { pref: lang, lang, LANGS: ['fr', 'en', 'es', 'de', 'zh-Hans', 'zh-Hant', 'ko', 'ja'] },
        LANG_FILES: {}, ADMIN_FILES: [], I18N_DATA: {}, CDN: 'https://pokecatch-online.app/', BUILD: 'sandbox',
        ONLINE: 0, SPREAD: 0, LEAVE: 0, SW_REG: undefined, BOOT_FAIL: noop, GAME_INTRO: '',
        Theme: { PREFS: ['dark', 'light', 'auto'], pref: 'dark', resolved: () => 'dark', set: noop },
      });
      g.window = g.self = g.top = g.parent = g.frames = g.globalThis = g;
      return { g, store, state };
    }

    function runInEnv(env, code, slot) {
      const names = Object.keys(env.g);
      const fn = new Function(...names, '__ugSlot', code);
      return fn(...names.map((k) => env.g[k]), slot);
    }

    function bootGame(src, replay) {
      const env = makeEnv(globalThis, 'zh-Hans');
      if (replay) {
        env.g.Date = new Proxy(Date, {
          get: (target, key) => key === 'now' ? () => replay.at : Reflect.get(target, key),
          construct: (target, args) => new target(...(args.length ? args : [replay.at])),
          apply: () => new Date(replay.at).toString(),
        });
        env.g.Math.random = () => {
          if (replay.running) replay.unseeded = true;
          return Math.random();
        };
      }
      const slot = { ns: null };
      let code = String(src || '');
      // 快速推演（ug-swift.js）：先让游戏脚本把内部推演函数露出来，认不出就原样退回游戏自己的算法
      if (!replay && swiftKit && typeof swiftKit.expose === 'function') {
        try { code = swiftKit.expose(code, '__ugSlot'); } catch {}
      }
      let hooked = 0;
      // 旧版 bundle：模块命名空间对象带 __seal:function(){...} 与 get Game(){...}
      code = code.replace(/__seal\s*:\s*function\s*\(\s*\)\s*\{/, () => {
        hooked++;
        return '__seal:function(){__ugSlot.ns=this;return;';
      });
      const anchor = code.indexOf('get Adventure(){') >= 0 ? code.indexOf('get Adventure(){') : code.indexOf('get Game(){');
      if (anchor >= 0) {
        const head = code.slice(Math.max(0, anchor - 16384), anchor);
        let nsName = null, m;
        const re = /([A-Za-z_$][\w$]*)=\{get [A-Za-z_$][\w$]*\(\)\{/g;
        while ((m = re.exec(head))) nsName = m[1];
        if (nsName) {
          const tail = code.slice(anchor, anchor + 32768);
          const gt = /,([A-Za-z_$][\w$]*)=globalThis,/.exec(tail);
          if (gt) {
            const pos = anchor + gt.index;
            code = code.slice(0, pos) + ',' + gt[1] + '=(__ugSlot.ns=' + nsName + ',globalThis),' + code.slice(pos + gt[0].length);
            hooked++;
          }
        }
      }
      // 新版 bundle（v0.6.35+）：模块经 Proxy 表写入，末尾调用 <proxy>.__seal?.() 冻结模块表；
      // 在调用处把代理对象本身记为 ns，之后通过代理读取 Game/Underground/CONFIG 等模块。
      if (!hooked) {
        const sealRe = /([A-Za-z_$][\w$]*)\.__seal(?:\?\.)?\(\)/;
        const sm = sealRe.exec(code);
        if (sm && /new Proxy\(Object\.create\(null\)/.test(code)) {
          const name = sm[1];
          code = code.replace(sealRe, (all) => '(__ugSlot.ns=' + name + ',' + all + ')');
          hooked++;
        }
      }
      if (!hooked) throw new Error('无法识别游戏脚本模块入口');
      let err = null;
      try { runInEnv(env, code, slot); } catch (e) { err = e; }
      const ns = slot.ns;
      if (!ns || !ns.Game || !ns.Underground || !ns.Adventure || !ns.CONFIG) {
        throw new Error('游戏副本启动失败' + (err ? '：' + (err.message || err) : ''));
      }
      let swift = null;
      try {
        if (slot.inner && swiftKit && typeof swiftKit.create === 'function') swift = swiftKit.create(ns, slot.inner);
      } catch {}
      return { ns, env, swift, swiftChecked: false, swiftOk: false };
    }

    function replayArceus(src, { saveJson, at, version, edition, ends, types, hp, team }) {
      const save = JSON.parse(saveJson), last = Math.round(save.lastTick);
      const z = save.adv?.zone, prior = save.elite?.[493]?.cx;
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const unverified = { end: 'unverified' };
      if (!Number.isSafeInteger(at) || !Number.isSafeInteger(last) || !Number.isSafeInteger(ends) ||
          at <= last || at >= ends || !Number.isInteger(edition) || edition < 1 || save.wb?.fight?.n !== edition ||
          z?.id !== 493 || (z.foe ?? z.id) !== 493 || z.chroma !== 2 || z.won || z.riddle ||
          save.adv?.pending || save.adv?.event || save.adv?.tower || save.adv?.league ||
          (prior?.caught && prior.ed === edition) || !Array.isArray(types) || types.length !== 3 ||
          new Set(types).size !== 3 || !types.every(t => typeof t === 'string' && t) ||
          !Array.isArray(hp) || hp.length !== 4 || !hp.every(n => Number.isFinite(n) && n > 0)) return unverified;

      // Adventure.offline remembers its previous call even within Game.sandbox.
      // Give each replay a fresh game, separate from the title and the mining engine.
      const clock = { at, running: false, unseeded: false };
      const { ns } = bootGame(src, clock);
      const { Game: G, Adventure: A, CONFIG: C, WorldBoss: WB, LegendZones: LZ } = ns;
      if (C.VERSION !== version || at - last > C.OFFLINE_MAX_MS) return unverified;
      return G.sandbox(save, () => {
        const state = WB.state(), mons = G.teamMons();
        if (Math.round(G.time()) !== at || state.phase !== 'capture' || state.n !== edition || state.captureEnd !== ends ||
            !same(WB.trio(), types) || !same(WB.trioHp(), hp) || JSON.stringify(mons) !== team ||
            !mons.length || LZ.chromaStage(493) !== 2) return unverified;
        if (!G.hasRoom()) return { end: 'full' };
        clock.running = true;
        const run = A.offline(at - last), stop = {};
        let caught = null;
        run.onPrize = () => {
          if (!run.sum.captures.some(c => c.id === 493 && c.shiny)) return;
          const rec = save.elite?.[493]?.cx, mon = G.getMon(rec?.uid);
          const played = run.mark().played;
          if (rec?.ed === edition && rec.caught && mon?.id === 493 && mon.shiny && same(mon.wbt, types) &&
              Number.isFinite(played) && played > 0 && played <= at - last) {
            caught = { end: 'caught', played, steps: run.sum.steps, tries: rec.tries };
          }
          throw stop;
        };
        try {
          // The native deadline uses performance.now(), independently of the replay clock.
          if (!run.run(performance.now() + 2000)) return { end: 'failed' };
        } catch (err) {
          if (err !== stop) throw err;
          return !clock.unseeded && caught ? caught : unverified;
        } finally { clock.running = false; }
        return clock.unseeded ? unverified : { end: null, steps: run.sum.steps, won: run.sum.battles, lost: run.sum.defeats };
      });
    }

    let booted = null;
    let bootedBundle = '';
    let loaded = false;
    // v4.4：好友借出的宝可梦副本（S.fl.copies / 带 lent 标记），Game.load 后也保证能按 uid 找到
    let lentCopies = {};

    function loadSave(saveJson) {
      if (!booted) throw new Error('沙盒未启动');
      const { ns, env } = booted;
      let parsed = null;
      try { parsed = typeof saveJson === 'string' ? JSON.parse(saveJson) : saveJson; } catch {}
      env.store.clear();
      env.store.set(ns.CONFIG.SAVE_KEY, typeof saveJson === 'string' ? saveJson : JSON.stringify(saveJson));
      ns.Game.load();
      lentCopies = {};
      try {
        const copies = parsed && parsed.fl && parsed.fl.copies;
        if (copies && typeof copies === 'object') {
          if (ns.Game.S) {
            ns.Game.S.fl = ns.Game.S.fl || {};
            ns.Game.S.fl.copies = Object.assign({}, ns.Game.S.fl.copies || {}, copies);
          }
          for (const [k, m] of Object.entries(copies)) if (m && typeof m === 'object') lentCopies[String(m.uid != null ? m.uid : k)] = m;
        }
        for (const m of (ns.Game.S && ns.Game.S.mons) || []) if (m && m.lent) lentCopies[String(m.uid)] = m;
        for (const m of Object.values((ns.Game.S && ns.Game.S.fl && ns.Game.S.fl.copies) || {})) if (m && typeof m === 'object') lentCopies[String(m.uid != null ? m.uid : '')] = m;
      } catch {}
      loaded = true;
      booted.swiftChecked = false;
      booted.swiftOk = false;
      try { booted.swift?.reset?.(); } catch {}
      return { ok: true };
    }

    async function runSim(uids, themeKey, start, seed, withLoot = false, bans = null) {
      if (!booted || !loaded) throw new Error('沙盒未就绪');
      const { ns, env } = booted;
      const G = ns.Game, UG = ns.Underground;
      const detail = withLoot === 'detail';
      const freshMons = () => {
        const mons = uids.map((u) => {
          let m = null;
          try { m = G.getMon(u); } catch {}
          if (!m) m = lentCopies[String(u)] || null;
          if (!m) { try { m = Object.values((G.S && G.S.fl && G.S.fl.copies) || {}).find((x) => x && String(x.uid) === String(u)) || null; } catch {} }
          return m;
        }).filter(Boolean);
        if (mons.length !== uids.length) throw new Error('队伍成员未找到');
        return mons;
      };
      const tally = (r, wantDetail) => {
        const floors = Math.max(0, Math.floor(+r?.floors || 0));
        let legend = 0, supreme = 0;
        const rewards = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        const items = {};
        const supremeFloors = [];
        const fossils = [];
        const U = G.S?.under || {};
        const megaOpen = !!ns.Mega?.open?.();
        const loot = Array.isArray(r?.loot) ? r.loot.slice(0, floors) : [];
        const addGeode = (tier, floor) => {
          if (tier === 4 && megaOpen) {
            supreme++;
            if (wantDetail) supremeFloors.push(floor);
          } else if (tier === 3) legend++;
          else if (wantDetail && tier >= 0 && tier <= 2) rewards[4 - tier]++;
        };
        for (const [index, entries] of loot.entries()) {
          if (!Array.isArray(entries)) continue;
          for (const e of entries) {
            if (!e) continue;
            if (e.k === 'geode') {
              addGeode(e.t, index + 1);
            } else if (e.k === 'plate' && e.type) {
              const owned = !!(U.plates?.[e.type] || (ns.FORMS?.plateForm && G.owns?.(ns.FORMS.plateForm(e.type))));
              if (owned) {
                if (e.t === 4 && megaOpen) { supreme++; if (wantDetail) supremeFloors.push(index + 1); }
                else if (e.t === 3) legend++;
                else if (wantDetail && e.t >= 0 && e.t <= 2) rewards[4 - e.t]++;
              }
            } else if (wantDetail) {
              if (e.k === 'item') {
                if (e.id === 'rare-candy') rewards[5]++;
                else { rewards[8]++; items[e.id] = (items[e.id] || 0) + 1; }
              }
              else if (e.k === 'fossil') { rewards[6]++; if (e.id != null) fossils.push(e.id); }
              else if (e.k === 'shards') rewards[7] += Number(e.n) || 0;
              else if (e.k === 'money') rewards[9] += Number(e.n) || 0;
            }
          }
        }
        if (!wantDetail) return { floors, supreme, legend };
        rewards[0] = supreme;
        rewards[1] = legend;
        const steps = Math.max(r.end ?? 0, r.at?.[r.at.length - 1] ?? r.steps ?? 0) + 1;
        return { floors, supreme, legend, rewards, items, supremeFloors, fossils, duration: steps * ns.CONFIG.UNDERGROUND.STEP_MS };
      };
      const runOne = async (useSwift, wantDetail) => {
        const mons = freshMons();
        const savedBans = [];
        if (bans) {
          for (const m of mons) {
            const key = String(m && m.uid);
            if (key && Array.isArray(bans[key])) {
              savedBans.push([m, m.ban]);
              m.ban = [...bans[key]];
            }
          }
        }
        let r;
        env.state.timers = true;
        try {
          if (useSwift) {
            if (!booted.swift) throw new Error('swift unavailable');
            r = booted.swift.run(mons, UG.themeOf(themeKey), start, seed);
          } else {
            r = await UG.simulate(mons, UG.themeOf(themeKey), start, seed);
          }
        } finally {
          for (const [m, prev] of savedBans) {
            if (prev === undefined) delete m.ban;
            else m.ban = prev;
          }
          env.state.timers = false;
        }
        return tally(r, wantDetail);
      };
      const project = (out) => withLoot ? (detail ? out : { floors: out.floors, supreme: out.supreme, legend: out.legend }) : out.floors;
      const sameDetail = (a, b) => {
        if (!a || !b) return false;
        if (a.floors !== b.floors || a.supreme !== b.supreme || a.legend !== b.legend || a.duration !== b.duration) return false;
        if (JSON.stringify(a.rewards) !== JSON.stringify(b.rewards)) return false;
        if (JSON.stringify(a.supremeFloors) !== JSON.stringify(b.supremeFloors)) return false;
        if (JSON.stringify(a.fossils) !== JSON.stringify(b.fossils)) return false;
        const keys = (o) => Object.keys(o || {}).sort();
        if (JSON.stringify(keys(a.items)) !== JSON.stringify(keys(b.items))) return false;
        return keys(a.items).every((k) => a.items[k] === b.items[k]);
      };
      // 阿尔宙斯由原生引擎按对手切换已有属性形态，快速引擎只支持固定形态。
      if (freshMons().some((m) => G.isArceus?.(m.id))) return project(await runOne(false, detail));
      // 首次使用直接推演时，用同一场和游戏原本的算法逐项核对；有一项不同就停用直接推演
      if (booted.swift && !booted.swiftChecked) {
        booted.swiftChecked = true;
        let nativeDetail = null, swiftDetail = null;
        try { swiftDetail = await runOne(true, true); } catch { swiftDetail = null; }
        try { nativeDetail = await runOne(false, true); } catch { nativeDetail = null; }
        if (swiftDetail && nativeDetail && sameDetail(swiftDetail, nativeDetail)) {
          booted.swiftOk = true;
          return project(swiftDetail);
        }
        booted.swiftOk = false;
        booted.swift = null;
        if (nativeDetail) return project(nativeDetail);
      }
      if (booted.swift && booted.swiftOk) {
        try { return project(await runOne(true, detail)); } catch { booted.swift = null; booted.swiftOk = false; }
      }
      return project(await runOne(false, detail));
    }

    function boot(src, bundle) {
      if (!booted || (bundle && bundle !== bootedBundle)) {
        booted = bootGame(src);
        bootedBundle = bundle || '';
        loaded = false;
      }
      return { bundle: bootedBundle };
    }

    return { bootGame, boot, loadSave, runSim, replayArceus };
  }

  function workerEntry(factorySource, swiftSource) {
    'use strict';
    const runtime = (0, eval)('(' + factorySource + ')(' + (swiftSource ? '(0,eval)(' + JSON.stringify(swiftSource) + ')' : 'null') + ')');
    self.addEventListener('unhandledrejection', (e) => { try { e.preventDefault(); } catch {} });
    self.onmessage = async (event) => {
      const msg = event.data || {};
      const { id, type } = msg;
      try {
        if (type === 'boot') {
          const data = runtime.boot(msg.src, msg.bundle);
          self.postMessage({ id, ok: true, data });
        } else if (type === 'sync') {
          const data = runtime.loadSave(msg.saveJson);
          self.postMessage({ id, ok: true, data });
        } else if (type === 'sim') {
          const res = await runtime.runSim(msg.uids, msg.themeKey, msg.start, msg.seed, msg.withLoot, msg.bans || null);
          const data = typeof res === 'object' && res !== null ? res : { floors: res };
          self.postMessage({ id, ok: true, data });
        } else {
          self.postMessage({ id, ok: false, error: 'unknown type' });
        }
      } catch (e) {
        self.postMessage({ id, ok: false, error: String(e?.message || e) });
      }
    };
  }

  // ---- Multi-core Web Worker pool with graceful single-thread fallback ----
  const swiftKit = typeof SpiderSwift !== 'undefined' ? SpiderSwift : (globalThis.SpiderSwift || null);
  const localRuntime = createEngineRuntime(swiftKit);
  let workers = [];
  let workerBlobUrl = '';
  let poolBundle = '';
  let usePool = false;
  let workerSeq = 0;
  const taskQueue = [];
  let localQueue = Promise.resolve();

  function targetWorkerCount(corePct, cap) {
    const cores = Math.max(1, Number(globalThis.navigator?.hardwareConcurrency) || 4);
    const pct = [100, 75, 50, 25].includes(Number(corePct)) ? Number(corePct) : 100;
    const want = Math.max(1, Math.min(cores, Math.round((cores * pct) / 100)));
    return cap ? Math.max(1, Math.min(want, cap)) : want;
  }

  function callWorker(slot, payload, timeoutMs) {
    return new Promise((resolve, reject) => {
      const id = ++workerSeq;
      const timer = setTimeout(() => {
        slot.pending.delete(id);
        reject(new Error('worker timeout'));
      }, timeoutMs);
      slot.pending.set(id, {
        resolve: (data) => { clearTimeout(timer); resolve(data); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      });
      try {
        slot.worker.postMessage({ ...payload, id });
      } catch (e) {
        clearTimeout(timer);
        slot.pending.delete(id);
        reject(e);
      }
    });
  }

  function destroyPool() {
    for (const slot of workers) {
      try { slot.worker.terminate(); } catch {}
      for (const cb of slot.pending.values()) cb.reject(new Error('pool reset'));
      slot.pending.clear();
    }
    workers = [];
    usePool = false;
    if (workerBlobUrl) {
      try { URL.revokeObjectURL(workerBlobUrl); } catch {}
      workerBlobUrl = '';
    }
  }

  function spawnPool(corePct, cap) {
    if (typeof Worker !== 'function' || typeof Blob !== 'function' || typeof URL?.createObjectURL !== 'function') {
      return false;
    }
    destroyPool();
    const factorySrc = createEngineRuntime.toString();
    const swiftSrc = swiftKit && swiftKit.source ? String(swiftKit.source) : '';
    const code = '(' + workerEntry.toString() + ')(' + JSON.stringify(factorySrc) + ',' + JSON.stringify(swiftSrc) + ');';
    const blob = new Blob([code], { type: 'application/javascript' });
    workerBlobUrl = URL.createObjectURL(blob);
    const count = targetWorkerCount(corePct, cap);
    try {
      for (let i = 0; i < count; i++) {
        const worker = new Worker(workerBlobUrl);
        const slot = { worker, busy: false, pending: new Map() };
        worker.onmessage = (event) => {
          const msg = event.data || {};
          const cb = slot.pending.get(msg.id);
          if (!cb) return;
          slot.pending.delete(msg.id);
          if (msg.ok) cb.resolve(msg.data);
          else cb.reject(new Error(msg.error || 'worker error'));
        };
        worker.onerror = (err) => {
          const error = new Error(err?.message || 'worker crash');
          for (const cb of slot.pending.values()) cb.reject(error);
          slot.pending.clear();
        };
        workers.push(slot);
      }
      return workers.length > 0;
    } catch {
      destroyPool();
      return false;
    }
  }

  function pumpQueue() {
    if (!usePool || !taskQueue.length) return;
    for (const slot of workers) {
      if (slot.busy || !taskQueue.length) continue;
      const task = taskQueue.shift();
      slot.busy = true;
      callWorker(slot, task.payload, 60000)
        .then(task.resolve, task.reject)
        .finally(() => {
          slot.busy = false;
          pumpQueue();
        });
    }
  }

  function dispatchSim(payload) {
    return new Promise((resolve, reject) => {
      taskQueue.push({ payload, resolve, reject });
      pumpQueue();
    });
  }

  const perfNow = () => (globalThis.performance && typeof performance.now === 'function' ? performance.now() : Date.now());
  let sliceAt = perfNow();
  const breatheQ = [];
  const breatheCh = typeof MessageChannel === 'function' ? new MessageChannel() : null;
  if (breatheCh) {
    breatheCh.port1.onmessage = () => {
      sliceAt = perfNow();
      const fns = breatheQ.splice(0, breatheQ.length);
      for (const fn of fns) fn();
    };
  }
  const breathe = () => {
    const elapsed = perfNow() - sliceAt;
    if (elapsed < 12) return Promise.resolve();
    if (!breatheCh) return new Promise((resolve) => setTimeout(() => { sliceAt = perfNow(); resolve(); }, 0));
    return new Promise((resolve) => {
      breatheQ.push(resolve);
      if (breatheQ.length === 1) breatheCh.port2.postMessage(null);
    });
  };

  async function handleMessage(port, msg) {
    const { id, type } = msg || {};
    const reply = (ok, data, error) => port.postMessage({ id, ok, data, error });
    if (type === 'arceus-replay') {
      try { reply(true, localRuntime.replayArceus(msg.src, msg.request)); }
      catch (e) { reply(false, null, String(e?.message || e)); }
      return;
    }
    if (type === 'boot') {
      try {
        const wantCount = targetWorkerCount(msg.corePct);
        if (usePool && workers.length === wantCount && msg.bundle && msg.bundle === poolBundle) {
          reply(true, { bundle: poolBundle, workers: workers.length });
          return;
        }
        // v4.3：先按满核心启动；若有 worker 启动失败/超时，逐级减半重试，最后才退回单线程，
        // 避免一两个 worker 出错就整体退化成单线程慢算。
        const seen = new Set(), attempts = [];
        for (let cap = wantCount, tries = 0; tries < 3; tries++) {
          const count = targetWorkerCount(msg.corePct, cap);
          if (!seen.has(count)) { seen.add(count); attempts.push(count); }
          if (count <= 1) break;
          cap = Math.max(1, Math.floor(count / 2));
        }
        for (const count of attempts) {
          if (!spawnPool(msg.corePct, count)) break;
          try {
            const timeout = 12000 + count * 1000;
            await Promise.all(workers.map((slot) => callWorker(slot, { type: 'boot', src: msg.src, bundle: msg.bundle }, timeout)));
            poolBundle = msg.bundle || '';
            usePool = true;
            reply(true, { bundle: poolBundle, workers: workers.length });
            return;
          } catch {
            destroyPool();
          }
        }
        const res = localRuntime.boot(msg.src, msg.bundle);
        poolBundle = res.bundle;
        usePool = false;
        reply(true, { bundle: res.bundle, workers: 1 });
      } catch (e) {
        reply(false, null, String(e?.message || e));
      }
      return;
    }
    if (type === 'sync') {
      if (usePool && workers.length) {
        try {
          await Promise.all(workers.map((slot) => callWorker(slot, { type: 'sync', saveJson: msg.saveJson }, 30000)));
          reply(true, { ok: true, workers: workers.length });
        } catch (e) {
          reply(false, null, String(e?.message || e));
        }
        return;
      }
      localQueue = localQueue.then(() => {
        try {
          const res = localRuntime.loadSave(msg.saveJson);
          reply(true, { ...res, workers: 1 });
        } catch (e) {
          reply(false, null, String(e?.message || e));
        }
      });
      return;
    }
    if (type === 'sim') {
      if (usePool && workers.length) {
        dispatchSim({ type: 'sim', uids: msg.uids, themeKey: msg.themeKey, start: msg.start, seed: msg.seed, withLoot: msg.withLoot, ...(msg.bans ? { bans: msg.bans } : {}) })
          .then((data) => reply(true, data))
          .catch((e) => reply(false, null, String(e?.message || e)));
        return;
      }
      localQueue = localQueue.then(async () => {
        try {
          await breathe();
          const res = await localRuntime.runSim(msg.uids, msg.themeKey, msg.start, msg.seed, msg.withLoot, msg.bans || null);
          reply(true, typeof res === 'object' && res !== null ? res : { floors: res });
        } catch (e) {
          reply(false, null, String(e?.message || e));
        }
      });
    }
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('unhandledrejection', (e) => { try { e.preventDefault(); } catch {} });
    window.addEventListener('message', (event) => {
      if (event.data?.type === 'spider-ug-sandbox:connect' && event.ports?.[0]) {
        const port = event.ports[0];
        port.onmessage = (e) => { void handleMessage(port, e.data); };
        port.postMessage({ type: 'ready' });
      }
    });
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = { bootGame: localRuntime.bootGame, loadSave: localRuntime.loadSave, runSim: localRuntime.runSim, replayArceus: localRuntime.replayArceus };
  }
})();

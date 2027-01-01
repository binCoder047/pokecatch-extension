// Attach to native module interfaces before the game makes them read-only.
// No bundle replacement, dynamic code evaluation or page CSP changes.
(() => {
  'use strict';
  if (window.__pcgSpeedBuild?.owner === 'pcg-native-speed-v2') {
    window.__pcgSpeedBuild.duplicateLoads = (window.__pcgSpeedBuild.duplicateLoads || 0) + 1;
    return;
  }
  const state = window.__pcgSpeedBuild = { owner: 'pcg-native-speed-v2', supported: false, underground: false, waiting: false, note: '等待识别游戏接口', mode: 'native' };
  const define = Object.defineProperty, freeze = Object.freeze;
  let adventure = null, underground = null, timer, savedAt = 0, active = true;
  let wrappedStep = null, wrappedTime = null, wrappedCollect = null, wrappedProgress = null;
  const clock = window.performance;
  const clockDescriptor = clock && Object.getOwnPropertyDescriptor(clock, 'now');
  const originalNow = clock?.now?.bind(clock);
  let guard = '', guardOffset = 0, bundle = '';
  const attachedPerf = new WeakSet();
  const eligible = () => window.__pcgFieldSpeed?.canBatch(ns()?.Game?.S?.adv) === true;
  function frames() {
    return String(new Error().stack || '').split('\n').map(line => {
      const match = /at (?:async )?([^ ]+) \((https?:\/\/.*):\d+:\d+\)/.exec(line);
      return match && { name: match[1], url: match[2] };
    }).filter(Boolean);
  }
  function pacedNow() {
    const now = originalNow();
    if (guard && frames().some(frame => frame.name === guard && (!bundle || frame.url === bundle))) {
      if (window.__pcgFieldSpeed?.inside) guardOffset += Math.max(1, ns()?.CONFIG?.ACTION_MS || 2800);
      return now + guardOffset;
    }
    return now;
  }
  const ns = () => window.__PCG_NS__;
  const functions = (value, names) => value && names.every(name => typeof Object.getOwnPropertyDescriptor(value, name)?.value === 'function');
  const replaceable = (value, names) => names.every(name => { const d = Object.getOwnPropertyDescriptor(value, name); return d?.configurable && d.writable; });
  function fail(note) { state.supported = false; state.note = note + '，沿用原游戏'; }
  function attach(value) {
    if (!adventure && functions(value, ['ensure', 'step', 'tick', 'addTime', 'offline']) && typeof Object.getOwnPropertyDescriptor(value, 'state')?.get === 'function') {
      if (!replaceable(value, ['step', 'addTime'])) { fail('战斗接口已锁定，请刷新游戏'); return; }
      const step = value.step, addTime = value.addTime;
      // Native step wrappers expose the limiter name without compiling source.
      const gate = /^\s*\(?\s*\)?\s*=>\s*([\w$]+)\(\)\s*\?\s*[\w$]+\(\)\s*:\s*\[\s*\]\s*$/.exec(Function.prototype.toString.call(step));
      guard = gate?.[1] || '';
      if (functions(value, ['speed']) && replaceable(value, ['speed'])) {
        const speed = value.speed;
        define(value, 'speed', { ...Object.getOwnPropertyDescriptor(value, 'speed'), value: function (...args) {
          const original = Reflect.apply(speed, this, args);
          return eligible() ? Math.max(original, window.__pcgFieldSpeed.state().factor) : original;
        } });
      }
      define(value, 'addTime', { ...Object.getOwnPropertyDescriptor(value, 'addTime'), value: function (...args) {
        const speed = window.__pcgFieldSpeed;
        if (!speed || speed.inside || !speed.canBatch(ns()?.Game?.S?.adv)) return Reflect.apply(addTime, this, args);
      } });
      define(value, 'step', { ...Object.getOwnPropertyDescriptor(value, 'step'), value: function (...args) {
        const speed = window.__pcgFieldSpeed, game = ns()?.Game;
        if (!speed || speed.inside || !speed.canBatch(game?.S?.adv) || !game.teamMons().length) return Reflect.apply(step, this, args);
        if (!bundle) {
          const caller = frames().find(frame => /\/bundle\/app\.[^/]+\.js$/.test(frame.url));
          if (caller) bundle = caller.url;
        }
        try {
          const events = speed.batch(game, value, () => Reflect.apply(step, this, args), ns().CONFIG.ACTION_MS);
          game.S.lastTick = game.time();
          if (Date.now() - savedAt > 3000) { game.save(); savedAt = Date.now(); }
          if (events?.length && ns().App?.current === 'adventure') ns().App.refresh();
          return events || [];
        } catch (error) { console.error(error); speed.halt(); return []; }
      } });
      wrappedStep = value.step; wrappedTime = value.addTime;
      adventure = value;
      state.supported = true; state.note = '原生战斗接口已接入';
    }
    if (functions(value, ['on', 'get', 'set', 'apply']) && Array.isArray(value.ANIM) && replaceable(value, ['on']) && !attachedPerf.has(value)) {
      attachedPerf.add(value);
      const on = value.on;
      define(value, 'on', { ...Object.getOwnPropertyDescriptor(value, 'on'), value: function (name, ...args) {
        if (['atk', 'capture', 'intro', 'reward'].includes(name) && eligible()) return false;
        return Reflect.apply(on, this, [name, ...args]);
      } });
    }
    if (!underground && functions(value, ['progress', 'collect', 'slots', 'send', 'dayKey', 'busy'])) {
      if (!replaceable(value, ['progress', 'collect'])) return;
      const progress = value.progress, collect = value.collect;
      define(value, 'progress', { ...Object.getOwnPropertyDescriptor(value, 'progress'), value: function (...args) {
        window.__pcgUgRuntime?.tick();
        return Reflect.apply(progress, this, args);
      } });
      define(value, 'collect', { ...Object.getOwnPropertyDescriptor(value, 'collect'), value: function (...args) {
        const runtime = window.__pcgUgRuntime;
        runtime?.tick();
        const game = ns()?.Game, day = game?.S?.under, slot = value.slots().find(slot => slot.id === args[0]);
        const result = Reflect.apply(collect, this, args);
        if (result && runtime) { runtime.onReturn(day, slot); game.save(); }
        return result;
      } });
      wrappedCollect = value.collect; wrappedProgress = value.progress;
      underground = value; state.underground = true;
    }
  }
  function locking(value, name, descriptor) {
    if (active && descriptor?.writable === false && descriptor?.configurable === false) {
      try { attach(value); } catch (error) { fail('游戏接口接入失败'); console.error(error); }
    }
    return Reflect.apply(define, Object, [value, name, descriptor]);
  }
  function freezing(value) {
    if (!active) return Reflect.apply(freeze, Object, [value]);
    try {
      attach(value);
      if (value?.Game && value?.Adventure && value?.STORY && value?.DAYTIME) {
        attach(value.Adventure); attach(value.Underground);
        state.check(value); restore();
      }
    } catch (error) { fail('游戏接口接入失败'); console.error(error); }
    return Reflect.apply(freeze, Object, [value]);
  }
  state.check = function (api = ns()) {
    if (!api) { state.supported = false; state.note = '等待游戏接口载入'; return false; }
    if (active && !adventure) { state.supported = false; state.note = state.waiting ? '游戏仍在加载，等待战斗加速接入' : '等待接入原生战斗接口'; return false; }
    const missing = [];
    if (!wrappedStep || api.Adventure?.step !== wrappedStep) missing.push('冒险步骤未接入或被替换');
    if (!wrappedTime || api.Adventure?.addTime !== wrappedTime) missing.push('冒险计时未接入或被替换');
    for (const name of ['time', 'save', 'teamMons', 'inSandbox']) if (typeof api.Game?.[name] !== 'function') missing.push('Game.' + name + ' 缺失');
    if (!Number.isFinite(api.CONFIG?.ACTION_MS) || api.CONFIG.ACTION_MS <= 0) missing.push('战斗步长无效');
    state.missing = missing;
    state.underground = !!wrappedCollect && !!wrappedProgress && api.Underground?.collect === wrappedCollect && api.Underground?.progress === wrappedProgress;
    if (missing.length) { fail('战斗接口检查未通过（' + missing.join('；') + '）'); return false; }
    state.supported = true; state.note = '原生战斗接口已接入';
    return true;
  };
  function restore() {
    active = false;
    state.waiting = false;
    if (Object.defineProperty === locking) Object.defineProperty = define;
    if (Object.freeze === freezing) Object.freeze = freeze;
    if (clock && clock.now === pacedNow) {
      if (clockDescriptor) define(clock, 'now', clockDescriptor);
      else delete clock.now;
    }
    clearTimeout(timer);
  }
  Object.defineProperty = locking;
  Object.freeze = freezing;
  if (originalNow) define(clock, 'now', { configurable: true, writable: true, value: pacedNow });
  // Slow downloads/background suspension do not mean the native API changed.
  // Keep the startup hooks until the namespace actually seals; clock stays real outside batching.
  timer = setTimeout(() => {
    if (active) { state.waiting = true; state.note = '游戏仍在加载，等待战斗加速接入'; }
  }, 30000);
})();

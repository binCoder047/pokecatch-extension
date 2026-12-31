// MAIN：只调整游戏动画与观看页面，不改计时器、不推进战斗、不触碰模拟存档。
(() => {
  'use strict';
  // 760/950 是经验阈值，不是游戏计时下限；降低目标只会延长预热。
  const BEFORE = 'pcgBattleFastBeforeV1', GOOD = 760, BAD = 950;
  function idleMs() {
    const value = Number(document.documentElement?.dataset.pcgBattleFastIdleSecs);
    return (Number.isFinite(value) && value > 0 ? Math.max(1, Math.min(300, Math.floor(value))) : 30) * 1000;
  }
  let enabled = false, account = '', nsSeen = null, lastInput = Date.now(), externalAt = 0;
  let warming = 0, restUntil = 0, calibrated = false, warmSamples = 0, tick = null, at = 0, ema = 1120, watching = false, fresh = '';
  let ownedPage = false, beforePage = '', managed = false, originalSet, originalShow, before = null;
  let note = '已关闭', phase = 'off', points = [];
  try { before = JSON.parse(sessionStorage.getItem(BEFORE)); } catch {}
  const remember = () => { try { if (before) sessionStorage.setItem(BEFORE, JSON.stringify(before)); else sessionStorage.removeItem(BEFORE); } catch {} };
  function resetSample() { tick = null; at = 0; ema = 1120; calibrated = false; warmSamples = 0; watching = false; fresh = ''; points = []; }
  function show(ns, page) {
    managed = true;
    try { ns.App.show(page); } finally { managed = false; }
  }
  function restore(ns, page = true) {
    warming = 0;
    if (before && ns?.Perf) {
      managed = true;
      try {
        for (const key of ns.Perf.ANIM || []) if (key in before && ns.Perf.get(key) === false) ns.Perf.set(key, before[key]);
        before = null; remember();
      } finally { managed = false; }
    }
    if (page && ownedPage && ['map', 'adventure'].includes(ns?.App?.current) && beforePage) show(ns, beforePage);
    ownedPage = false; beforePage = '';
  }
  function attach(ns) {
    if (nsSeen === ns) return;
    nsSeen = ns;
    originalSet = ns.Perf?.set;
    if (typeof originalSet === 'function') ns.Perf.set = function (key, value, ...args) {
      const result = originalSet.call(this, key, value, ...args);
      // 玩家主动改动画时，后续关闭不覆盖这次选择。
      if (!managed && before) {
        for (const part of ns.Perf.ANIM || []) if (part in before && (key === 'preset' || key === 'anim' || key === part || ns.Perf.get(part) !== false)) delete before[part];
        remember();
      }
      return result;
    };
    originalShow = ns.App.show;
    ns.App.show = function (...args) {
      if (!managed) { externalAt = Date.now(); warming = 0; fresh = ''; watching = false; ownedPage = false; }
      return originalShow.apply(this, args);
    };
  }
  function calm(ns) {
    if (!Array.isArray(ns.Perf?.ANIM) || !ns.Perf.ANIM.length || typeof ns.Perf.set !== 'function') return false;
    if (!before) {
      before = Object.fromEntries(ns.Perf.ANIM.map(key => [key, ns.Perf.get(key) !== false])); remember();
      managed = true;
      try { for (const key of ns.Perf.ANIM) ns.Perf.set(key, false); } finally { managed = false; }
    }
    return true;
  }
  function interact(event) {
    if (!event.isTrusted) return;
    lastInput = Date.now(); warming = 0; fresh = ''; watching = false; ownedPage = false;
  }
  for (const type of ['pointerdown', 'keydown', 'wheel', 'input', 'touchstart']) document.addEventListener(type, interact, { capture: true, passive: true });
  // 面板 iframe 内的操作也会让路。
  document.addEventListener('pcg-battle-fast-input', () => interact({ isTrusted: true }));
  const visible = selector => [...document.querySelectorAll(selector)].some(el => !el.hidden && el.getClientRects().length);
  const acknowledgements = new WeakMap();
  function acknowledge(adv, now) {
    const find = selector => [...document.querySelectorAll(selector)].find(el => !el.hidden && !el.disabled && el.getClientRects().length);
    // 这些窗口只展示已经取得的结果，不决定捕获、丢弃或奖励种类。
    const button = find('#modal-root.open .gf-modal .modal-actions > button.gold:only-child, #modal-root.open .dexcard-modal:has(.dc-hero.caught) .modal-actions > button.gold:only-child');
    if (button) {
      if (now - (acknowledgements.get(button) || 0) >= 800) { acknowledgements.set(button, now); button.click(); }
      return '自动确认获得结果，随后继续加速';
    }
    const gift = adv.pending?.type === 'gift' && adv.pending.gift;
    const choices = gift && (gift.items || gift.choices);
    // 原生单选礼物自动选好唯一候选，最后等待 pointerdown；交换类礼物不属于结果提示。
    if (gift && !gift.trade && Array.isArray(choices) && choices.length === 1) {
      const tap = find('.hatch-fx.gift.auto .gift-tap');
      if (tap && tap.style.opacity === '1') {
        if (now - (acknowledgements.get(tap) || 0) >= 800) {
          acknowledgements.set(tap, now);
          tap.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        }
        return '自动确认唯一奖励，随后继续加速';
      }
    }
    return '';
  }
  function block(ns, adv, now) {
    if (document.hidden) return '标签页在后台，暂停加速';
    if (ns.TabLock?.mine?.() === false) return '其他标签页持有存档，暂停加速';
    if (ns.CatchUp?.held || visible('.ti-go,.title-fx')) return '正在离线结算，暂停加速';
    if (document.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]')) return '正在输入，暂停加速';
    const idle = idleMs();
    if (now - lastInput < idle) return '玩家操作后等待 ' + Math.ceil((idle - now + lastInput) / 1000) + ' 秒';
    if (now - externalAt < 1500) return '其他任务正在切页，暂停加速';
    if (!['adventure', 'map'].includes(ns.App.current)) return '当前页面不打扰';
    const ack = acknowledge(adv, now);
    if (ack) return ack;
    if (adv.pending?.type === 'gift') return adv.pending.gift?.trade ? '等待交换任务处理赠礼' : '等待任务按指定目标选择奖励';
    if (adv.pending?.type === 'riddle') return adv.pending.waitAt ? '神兽门正在等待开启，完成后自动恢复' : '神兽门需要选择展示精灵或等待开门';
    if (adv.pending) return '等待当前任务处理剧情选择';
    if (adv.paused) return '战斗已暂停，恢复战斗后自动加速';
    if (visible('dialog[open],[role="dialog"],.modal,.overlay,.sleep-fx,.heal-fx,.hatch-fx,.rank-fx,.geode-fx')) return '等待当前界面处理完成，随后自动恢复';
    return '';
  }
  function run() {
    const ns = window.__PCG_NS__, root = document.documentElement;
    if (!ns?.Game?.S?.trainer || !ns.App) { phase = 'waiting'; note = '等待游戏载入'; return; }
    attach(ns);
    const next = root?.dataset.pcgBattleFast === '1', id = JSON.stringify([ns.Game.S.trainer.id, ns.Game.S.trainer.since]);
    if (account && account !== id) {
      restore(ns, false); enabled = false; root.dataset.pcgBattleFast = '0'; resetSample();
      document.dispatchEvent(new CustomEvent('pcg-battle-fast-stop')); phase = 'off'; note = '存档已更换，已关闭'; account = id; return;
    }
    account = id;
    if (!next) { if (enabled || before) restore(ns); enabled = false; phase = 'off'; note = '已关闭'; resetSample(); return; }
    if (!enabled) {
      if (!calm(ns)) { phase = 'waiting'; note = '当前游戏版本不支持动画设置'; return; }
      enabled = true; lastInput = Date.now(); restUntil = 0; resetSample();
    }
    const now = Date.now(), adv = ns.Game.S.adv || {}, why = block(ns, adv, now);
    if (why) { phase = now - lastInput < idleMs() ? 'yielding' : 'waiting'; warming = 0; fresh = ''; watching = false; points = []; tick = ns.Game.S.lastTick; at = now; note = why; return; }
    if (tick === null) { tick = ns.Game.S.lastTick; at = now; }
    const changed = tick !== ns.Game.S.lastTick;
    if (changed) {
      const gap = now - at;
      if (watching && gap > 0 && gap < 15000) { ema += (gap - ema) * 0.1; warmSamples++; }
      tick = ns.Game.S.lastTick; at = now;
      points.push(now); while (points.length && now - points[0] > 60000) points.shift();
    }
    if (!adv.battle && !adv.chapter && !adv.zone && !adv.event && !adv.league && !adv.tower) { phase = 'waiting'; warming = 0; note = '等待实时战斗'; watching = false; points = []; return; }
    const speed = Number(adv.speed) !== Math.max(...(ns.CONFIG?.SPEEDS || [1])) ? '；调到最快战斗速度效果更好' : '';
    // 尚未达标的预热被玩家操作或弹窗打断后，恢复时继续预热；不能只因低于重试阈值就当作完成。
    if (!warming && (!calibrated || ema > BAD) && now >= restUntil) { calibrated = false; warming = now; beforePage = ns.App.current; }
    if (warming && (ema <= GOOD || now - warming >= 150000)) {
      calibrated = ema <= GOOD;
      restUntil = ema > GOOD ? now + 600000 : 0; warming = 0;
    }
    if (warming) {
      phase = 'warming';
      const foe = adv.battle?.enemies?.some(e => e.hp > 0) ? adv.battle.enemies.map(e => e.uid).join() : '';
      if (ns.App.current === 'adventure' && !foe) { show(ns, 'map'); ownedPage = true; }
      else if (ns.App.current === 'map' && foe && foe === fresh && changed) { show(ns, 'adventure'); ownedPage = true; }
      if (changed) fresh = foe;
      note = '正在预热，玩家操作会立即暂停' + speed;
    } else {
      phase = restUntil > now ? 'resting' : 'running';
      if (ns.App.current === 'adventure') { beforePage ||= 'adventure'; show(ns, 'map'); ownedPage = true; }
      note = (restUntil > now ? '预热未达目标，稍后重试' : '已切到地图推进战斗') + speed;
    }
    watching = ns.App.current === 'adventure';
  }
  window.__pcgBattleFast = {
    state: () => ({ on: enabled, warming: !!warming, phase, note, step: Math.round(ema), target: GOOD, calibrated, idleSecs: idleMs() / 1000,
      warmStep: warmSamples >= 6 ? Math.round(ema) : null,
      // 当前吞吐按可见标签页近一分钟的实际 lastTick 采样，和预热估值分开。
      recentStep: points.length >= 6 && Date.now() - points.at(-1) < 15000 ? Math.round((points.at(-1) - points[0]) / (points.length - 1)) : null }),
    input: () => { interact({ isTrusted: true }); return { ok: true }; },
    stop: () => { if (document.documentElement) document.documentElement.dataset.pcgBattleFast = '0'; run(); return { stopped: true }; },
  };
  function drawIndicator() {
    const top = document.querySelector('.topbar');
    if (!top) return;
    let badge = document.getElementById('pcg-battle-fast-indicator');
    if (!badge) {
      badge = document.createElement('span'); badge.id = 'pcg-battle-fast-indicator';
      badge.setAttribute('role', 'status'); badge.setAttribute('aria-live', 'polite'); top.appendChild(badge);
    } else if (badge.parentElement !== top) top.appendChild(badge);
    badge.hidden = document.documentElement?.dataset.pcgBattleFast !== '1';
    if (badge.hidden) return;
    const state = window.__pcgBattleFast.state(), labels = { warming: '预热中', running: '加速中', yielding: '让路中', waiting: '等待中', resting: '预热休息', off: '启动中' };
    const wait = phase === 'yielding' ? ' · ' + Math.max(0, Math.ceil((idleMs() - Date.now() + lastInput) / 1000)) + ' 秒' : '';
    const reason = phase === 'waiting' ? ' · ' + note : '';
    const speed = state.recentStep != null ? ' · 整轮约 ' + state.recentStep + ' 毫秒/步' : '';
    const warmSpeed = phase === 'warming' && state.warmStep != null ? ' · 出招估值 ' + state.warmStep : '';
    const text = '⚡ ' + (labels[phase] || '等待中') + wait + reason + warmSpeed + speed;
    if (badge.textContent !== text) badge.textContent = text;
    badge.dataset.phase = phase;
    badge.title = note + '。预热出招估值 ' + (state.warmStep ?? '采样中') + '，目标 ' + GOOD + ' 毫秒/步，' + (calibrated ? '已达标' : '尚未达标') + '；整轮速度为最近一分钟的实际步进平均，包含开场、结算等步骤，采样不足时不显示。';
    badge.setAttribute('aria-label', text + '，' + note);
  }
  setInterval(() => { try { run(); } catch { phase = 'waiting'; warming = 0; watching = false; points = []; note = '加速暂停，等待游戏状态恢复'; } }, 40);
  setInterval(() => { try { drawIndicator(); } catch {} }, 1000);
})();

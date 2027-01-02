// Shared battle accelerator. Native game loop owns scheduling and events.
(() => {
  'use strict';
  if (window.__pcgFieldSpeed?.owner === 'pcg-native-speed-v2') return;
  let last = 0, budget = 0, sampleAt = 0, sampleSteps = 0, rate = 0, measured = 0, previousFactor = 0;
  let account = '', save = null, retryAt = 0, inside = false, reason = '已关闭';
  const enabled = () => document.documentElement?.dataset.pcgBattleFast === '1';
  const factor = () => Math.max(1, Math.min(16000, Number(document.documentElement?.dataset.pcgFieldSpeedFactor) || 100));
  const ns = () => window.__PCG_NS__;
  const reset = () => { last = budget = 0; };
  const acknowledged = new WeakMap();
  function acknowledge() {
    if (!enabled() || document.hidden || ns()?.TabLock?.mine?.() === false) return;
    const game = ns()?.Game;
    if (!game?.S?.trainer || game.inSandbox?.() || ns()?.TabLock?.lost) return;
    const current = game.S.trainer.since + ':' + game.S.trainer.id;
    if (account && (account !== current || save !== game.S)) { stop('存档已更换，已关闭'); return; }
    account = current; save = game.S;
    const visible = selector => [...document.querySelectorAll(selector)].find(el => !el.hidden && !el.disabled && el.getClientRects().length);
    let button = visible('#modal-root.open .gf-modal .modal-actions > button.gold:only-child, #modal-root.open .dexcard-modal:has(.dc-hero.caught) .modal-actions > button.gold:only-child');
    let giftTap = false;
    const gift = ns()?.Game?.S?.adv?.pending?.gift, choices = gift && (gift.items || gift.choices);
    if (!button && gift && !gift.trade && Array.isArray(choices) && choices.length === 1) { button = visible('.hatch-fx.gift.auto .gift-tap'); giftTap = true; if (button?.style.opacity !== '1') button = null; }
    if (button && Date.now() - (acknowledged.get(button) || 0) >= 800) { acknowledged.set(button, Date.now()); if (giftTap) button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); else button.click(); }
  }
  function recordStep(ms) {
    const now = performance.now();
    if (!sampleAt) sampleAt = now;
    sampleSteps++;
    if (now - sampleAt >= 1000) { rate = Math.round(sampleSteps * 1000 / (now - sampleAt)); measured = Math.round(sampleSteps * ms / (now - sampleAt)); sampleAt = now; sampleSteps = 0; }
  }
  function stop(note = '已关闭') {
    reset(); reason = note;
    if (document.documentElement) document.documentElement.dataset.pcgBattleFast = '0';
    document.dispatchEvent(new CustomEvent('pcg-battle-fast-stop'));
  }
  const labels = { wild: '地图战斗', legend: '神兽战斗', raid: '异色团体战', world: '世界首领战斗' };
  function modeOf(state) {
    if (!state || state.tower || state.league) return '';
    if (state.event) return state.event.raid && !state.event.fete ? 'raid' : '';
    if (state.zone) {
      const zone = ns()?.LegendZones?.get?.(state.zone.id);
      return zone ? (zone.wb ? 'world' : 'legend') : '';
    }
    const battle = state.battle;
    if (!battle) return 'wild';
    if (battle.raid || battle.elite || battle.roam || battle.megaRaid || battle.league || battle.tower) return '';
    return ['wild', 'trainer', 'gym'].includes(battle.kind) && (battle.kind !== 'wild' || !battle.chapterBoss) ? 'wild' : '';
  }
  function contextOf(state) {
    const zone = state.zone, event = state.event;
    return JSON.stringify([modeOf(state), zone?.id, zone?.foe, zone?.elite, zone?.chroma, zone?.mcap, zone?.mch, event?.id, event?.reg, event?.date]);
  }
  function block(state) {
    const api = ns(), game = api?.Game;
    if (!enabled()) return '已关闭';
    window.__pcgSpeedBuild?.check?.(api);
    if (!window.__pcgSpeedBuild?.supported) return window.__pcgSpeedBuild?.note || '等待识别游戏版本';
    if (!game?.S?.trainer) return '等待游戏载入';
    if (game.inSandbox?.()) return '推演中，暂停加速';
    const key = game.S.trainer.since + ':' + game.S.trainer.id;
    if (account && (key !== account || save !== game.S)) { stop('存档已更换，已关闭'); account = key; save = game.S; return reason; }
    account = key; save = game.S;
    if (document.hidden) return '标签页在后台，暂停加速';
    if (api.TabLock?.mine?.() === false || api.TabLock?.lost) return '其他标签页持有存档';
    if (!api.CONFIG?.SOLO || api.Cloud?.eggServer) return '当前不是本地结算模式';
    if (api.Cloud?.checking || api.CatchUp?.held || api.CatchUp?.pending || api.CatchUp?.busy || api.CatchUp?.launching) return '等待离线结算';
    if (performance.now() < retryAt) return '加速中断，稍后重试';
    if (state !== game.S.adv || !state?.nodes?.length) return '等待冒险载入';
    const mode = modeOf(state);
    if (mode === 'world') {
      const boss = api.WorldBoss, current = boss?.state?.(), zones = api.LegendZones, zone = zones?.get?.(state.zone.id);
      if (api.Cloud?.hold || current?.phase !== 'capture') return '等待世界首领可捕获阶段';
      if (state.zone.chroma) {
        if (zones?.chromaStage?.(zone.id) !== 2) return '世界首领异色捕获尚未开放或已结束';
      } else if (state.zone.elite) {
        if (!zones?.eliteOpen?.(zone)) return '世界首领精英挑战尚未开放或已结束';
      } else if (!boss?.catchable?.(current)) return '等待世界首领可捕获阶段';
    }
    if (!mode) return '等待支持的地图战斗、神兽或异色团体战';
    if (state.paused) return '冒险已暂停';
    if (state.zone?.riddle) return '等待神兽区域谜题选择';
    if (state.pending || (!state.battle && state.nodes[state.node]?.type === 'gift')) return '等待剧情或奖励选择';
    if (document.querySelector('.title-fx .ti-go')) return '标题页或自动离线等待中';
    const held = window.__pcgFieldTasks?.holdReason?.(mode);
    if (held) return held;
    if (document.querySelector('#modal-root.open, .sleep-fx, .hatch-fx, #evt-pick.open')) return '等待当前界面处理完成';
    if (mode === 'wild' && Number(localStorage.getItem('ccDailyActive')) > Date.now() - 120000) return '日常正在使用冒险队伍';
    return '';
  }
  function canBatch(state) {
    const why = block(state);
    if (why) { reason = why; reset(); return false; }
    reason = labels[modeOf(state)] + '加速中'; return true;
  }
  const boundaries = new Set(['gift', 'waiting', 'noTeam', 'chapterEnd', 'raidDone', 'raidOver', 'raidLoop', 'zoneDone', 'zoneOver', 'zoneShut', 'zoneLoop', 'eliteDone', 'leagueEliteDone', 'towerEnd', 'legendFled', 'megaRaidGone', 'megaRaidFull', 'eventWon', 'eventClosed']);
  function batch(game, adventure, run, ms) {
    const now = performance.now(), target = factor(), original = game.S, state = original.adv;
    const mode = modeOf(state), context = contextOf(state), nodes = state.nodes;
    const maxGap = window.__pcgSpeedBuild?.mode === 'native' ? 10000 : 400;
    if (!last || now - last > maxGap || previousFactor !== target) { last = now; budget = 0; previousFactor = target; }
    budget = Math.min(budget + (now - last) * target, ms * 36); last = now;
    let count = 0;
    while (budget >= ms && count < 36 && performance.now() - now < 10) {
      if (!canBatch(state) || game.S !== original) break;
      if (mode === 'wild') document.dispatchEvent(new CustomEvent('pcg-field-before-step'));
      if (mode === 'wild' && document.documentElement?.dataset.pcgFieldFarmHold === '1') { reset(); return; }
      // Run steering/queue decisions before EVERY native step, never once per UI poll.
      if (window.__pcgFieldTasks?.beforeStep?.(mode) === false || game.S !== original || game.S.adv !== state || contextOf(state) !== context || state.nodes !== nodes || !canBatch(state)) { reset(); return; }
      let events;
      inside = true;
      try { adventure.addTime(ms); events = run(); } finally { inside = false; }
      if (!Array.isArray(events) || !events.length) { budget = 0; break; }
      if (game.S !== original || game.S.adv !== state) { reset(); return events; }
      recordStep(ms); count++; budget -= ms;
      window.__pcgFieldTasks?.afterStep?.(events, mode);
      if (mode === 'wild' && document.documentElement?.dataset.pcgFieldFarmActive === '1') document.dispatchEvent(new CustomEvent('pcg-field-step', { detail: JSON.stringify(game.S) }));
      if (game.S !== original || game.S.adv !== state || contextOf(state) !== context || state.nodes !== nodes || state.pending || events.some(event => boundaries.has(event.type))) { reset(); return events; }
      // Acquired results return to the native UI once; completed task targets stop
      // this burst before another encounter can consume the next random draw.
      if (events.some(event => event.type === 'capture' && event.success || event.type === 'megaGem' || event.gem || mode === 'wild' && (event.shiny || event.enemy?.shiny) || ['victory', 'defeat', 'fled'].includes(event.type))) { reset(); return events; }
    }
  }
  const api = window.__pcgFieldSpeed = {
    owner: 'pcg-native-speed-v2',
    get inside() { return inside; }, canBatch, batch,
    halt() { inside = false; reset(); retryAt = performance.now() + 5000; reason = '加速中断，5 秒后重试'; },
    stop,
    state() { const state = ns()?.Game?.S?.adv, why = block(state), mode = modeOf(state), shield = shieldStatus(); return { on: enabled(), running: enabled() && (!why || shield.running), mode: shield.active ? 'world-shield' : mode, supported: !!window.__pcgSpeedBuild?.supported, factor: factor(), stepsPerSecond: shield.active ? 0 : rate, measured: shield.active ? 0 : measured, note: shield.active ? shield.note : why || labels[mode] + '加速中' }; },
  };
  // The native skip appears only after attack settlement. Never start an attack
  // or change its damage/duration; this only finishes the existing animation.
  const skipped = new WeakSet();
  function shieldStatus() {
    if (!enabled()) return {};
    const n = ns(), game = n?.Game;
    if (!game?.S?.trainer || game.inSandbox?.()) return {};
    const current = game.S.trainer.since + ':' + game.S.trainer.id;
    if (account && (account !== current || save !== game.S)) { stop('存档已更换，已关闭'); return {}; }
    account = current; save = game.S;
    const view = document.querySelector('#screen-raid.active .wb-view:not(.bb-view)');
    if (!view || (n.WorldBoss?.state?.()?.phase !== 'shield' && n.WorldBoss?.second?.()?.phase !== 'shield')) return {};
    let note = '';
    if (document.hidden) note = '标签页在后台，暂停加速';
    else if (n.TabLock?.mine?.() === false || n.TabLock?.lost) note = '其他标签页持有存档';
    else if (n.Cloud?.checking || n.Cloud?.hold || n.CatchUp?.held || n.CatchUp?.pending || n.CatchUp?.busy || n.CatchUp?.launching) note = '等待离线结算';
    else if (window.__pcgFieldTasks?.holdReason?.('world')) note = window.__pcgFieldTasks.holdReason('world');
    else if (document.querySelector('.title-fx .ti-go, #modal-root.open, .sleep-fx, .hatch-fx, #evt-pick.open')) note = '等待当前界面处理完成';
    const button = view.querySelector('.wb-skip');
    const running = !note && !!button && !button.hidden && !button.disabled && !!button.getClientRects().length;
    return { active: true, running, button: running ? button : null, note: note || (running ? '世界首领护盾：自动跳过攻击动画' : '世界首领护盾：等待手动开战或原生收尾') };
  }
  setInterval(() => {
    const status = shieldStatus();
    if (status.button && !skipped.has(status.button)) {
      skipped.add(status.button); status.button.click();
      if (status.button.hidden) skipped.delete(status.button);
    }
    // Native UI reuses the button between attacks.
    if (!status.running) {
      const button = document.querySelector('#screen-raid.active .wb-view:not(.bb-view) .wb-skip');
      if (button?.hidden) skipped.delete(button);
    }
  }, 250);
  // Compatibility for existing bridge names; no old page-switching behavior.
  window.__pcgBattleFast = { state: api.state, stop, input() {} };
  document.addEventListener('visibilitychange', reset);
  document.addEventListener('pcg-stop-all', () => stop('已全任务中止'));
  let restored = false;
  setInterval(() => {
    acknowledge();
    const game = ns();
    if (!restored && game?.Perf) {
      restored = true;
      try {
        const before = JSON.parse(sessionStorage.getItem('pcgBattleFastBeforeV1') || 'null');
        for (const key of game.Perf.ANIM || []) if (before && key in before && game.Perf.get(key) === false) game.Perf.set(key, before[key]);
        sessionStorage.removeItem('pcgBattleFastBeforeV1');
      } catch {}
    }
    const status = api.state();
    let badge = document.getElementById('pcg-battle-fast-indicator');
    if (!badge && document.querySelector('.topbar')) { badge = document.createElement('span'); badge.id = 'pcg-battle-fast-indicator'; document.querySelector('.topbar').appendChild(badge); }
    if (badge) { badge.hidden = !status.on; badge.textContent = status.note + (status.stepsPerSecond ? ' · ' + status.stepsPerSecond + ' 步/秒' : ''); }
  }, 1000);
})();

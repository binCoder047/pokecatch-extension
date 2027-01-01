// Shared live underground controller. Never changes simulation rules or rewards.
(() => {
  'use strict';
  const defaults = { factor: 1, unlimited: false, reuse: false, maxTrips: 100 };
  let config = { ...defaults }, who = '', save = null, under = null, clock = new WeakMap();
  let lease = '', sent = 0, collected = 0, returned = new WeakSet(), lastSave = 0, note = '原速';
  const api = () => window.__PCG_NS__;
  const key = trainer => trainer ? trainer.since + ':' + trainer.id : '';
  const tidy = raw => ({ factor: Math.max(1, Math.min(16000, Number(raw?.factor) || 1)), unlimited: raw?.unlimited === true, reuse: raw?.reuse === true, maxTrips: Math.max(1, Math.min(10000, Math.floor(Number(raw?.maxTrips) || 100))) });
  function bind() {
    const ns = api(), game = ns?.Game;
    if (!game?.S?.trainer || game.inSandbox?.()) return false;
    const current = key(game.S.trainer);
    if (who !== current || save !== game.S) {
      const changed = !!save;
      who = current; save = game.S; under = save.under; clock = new WeakMap(); lease = ''; sent = collected = 0; returned = new WeakSet();
      try { const raw=JSON.parse(localStorage.getItem('pcgUgRuntime:' + who) || 'null');config = tidy(raw);sent=Math.max(0,Number(raw?.sent)||0);collected=Math.max(0,Number(raw?.collected)||0); } catch { config = { ...defaults }; }
      if (changed) { config.factor = 1; config.unlimited = config.reuse = false; persist(); document.dispatchEvent(new CustomEvent('pcg-ug-account-change')); }
    }
    if (under !== save.under) { under = save.under; clock = new WeakMap(); }
    return true;
  }
  function blocked(local = true) {
    if (!bind()) return '等待游戏载入';
    const ns = api();
    if (local && (window.__pcgSpeedBuild?.underground === false || window.__pcgSpeedBuild?.mode !== 'native' && window.__pcgSpeedBuild?.supported === false)) return '地下接口未接入，请更新扩展并刷新游戏';
    if (document.hidden) return '游戏标签页在后台，暂停返程加速';
    if (ns.TabLock?.mine?.() === false || ns.TabLock?.lost) return '其他标签页持有存档，暂停返程加速';
    if (local && (ns.CONFIG?.SOLO !== true || ns.Cloud?.eggServer)) return '当前不是本地结算模式，暂停返程加速';
    if (ns.Cloud?.checking || ns.CatchUp?.held || ns.CatchUp?.pending) return '等待离线结算，暂停返程加速';
    if (ns.Game.inSandbox?.()) return '推演中，暂停返程加速';
    if (ns.Underground?.busy?.()) return '地下正在结算，暂停返程加速';
    return '';
  }
  const allowed = (local = true) => !blocked(local);
  function claimBlocked(owner) {
    const why = blocked(false);
    if (why) return why.replace(/，暂停返程加速$/, '');
    if (lease && lease !== owner) return '地下控制权由「' + ({'mine-engine':'自动挖矿','legacy-ug':'旧版自动挖矿'}[lease] || lease) + '」占用，请先停止该入口';
    return '';
  }
  function persist() { try { localStorage.setItem('pcgUgRuntime:' + who, JSON.stringify({ ...config, sent, collected })); } catch {} }
  function tick() {
    const why = blocked();
    if (why) { clock = new WeakMap(); note = why; return; }
    const game = api().Game, now = game.time();
    if (!Number.isFinite(now)) { clock = new WeakMap(); return; }
    let changed = false;
    for (const slot of under?.slots || []) {
      if (!slot || typeof slot !== 'object') continue;
      const before = clock.get(slot); clock.set(slot, now);
      if (config.factor <= 1 || before == null || now <= before || now - before > 2000 || slot.recalled != null) continue;
      if (!Number.isFinite(slot.start) || !Number.isFinite(slot.end) || slot.end <= slot.start || now >= slot.end) continue;
      const extra = Math.min((now - before) * (config.factor - 1), slot.end - now);
      slot.start -= extra; slot.end -= extra; changed = true;
    }
    note = config.factor > 1 ? '返程 ' + config.factor + '×' : '原速';
    if (changed && now - lastSave >= 10000) { lastSave = now; api().Game.save?.(); }
  }
  function onReturn(day, slot) {
    if (!slot || returned.has(slot) || !allowed() || day !== under || (under.slots || []).includes(slot)) return;
    returned.add(slot); collected++;
    if (config.reuse && day.used && typeof day.used === 'object') {
      for (const mon of slot.mons || []) if (mon?.uid != null && !mon.lent) delete day.used[mon.uid];
      document.dispatchEvent(new CustomEvent('pcg-ug-plan-invalid', { detail: { reason: 'return' } }));
    }
    persist();
  }
  function prepareSend(owner) {
    if (!allowed(false) || lease && lease !== owner) return false;
    if (sent >= config.maxTrips) { note = '已达到本轮趟数上限'; return false; }
    const ns = api(), c = ns.CONFIG.UNDERGROUND;
    const extra = Math.min(Math.max(0, Math.floor(Number(under?.extra) || 0)), c.SLOT_BUY.length);
    const limit = c.PER_BOUGHT.reduce((sum, n, i) => sum + (i < extra ? n : 0), c.PER_DAY);
    if (config.unlimited && allowed() && under.sent >= limit) { under.sent = 0; document.dispatchEvent(new CustomEvent('pcg-ug-plan-invalid', { detail: { reason: 'count' } })); }
    return true;
  }
  function stop() { if (!bind()) return; config.factor = 1; config.unlimited = config.reuse = false; lease = ''; clock = new WeakMap(); persist(); note = '已全任务中止'; }
  window.__pcgUgRuntime = {
    tick, onReturn, prepareSend, allowed,
    claimBlocked,
    claim(owner) { const why = claimBlocked(owner); if (why) { note = why; return false; } lease = owner; return true; },
    release(owner) { if (lease === owner) lease = ''; },
    begin(owner) { if (!this.claim(owner)) return false; sent = collected = 0;persist();return true; },
    sent() { if (allowed(false)) {sent++;persist();} },
    rolling() { return allowed() && config.unlimited; },
    capped() { return bind() && sent >= config.maxTrips; },
    configure(raw) { if (!bind()) return { ok: false, error: '等待游戏载入' }; config = tidy({ ...config, ...raw }); clock = new WeakMap(); persist(); document.dispatchEvent(new CustomEvent('pcg-ug-plan-invalid')); return { ok: true, runtime: this.state() }; },
    state() {
      const why = blocked(), now = api()?.Game?.time?.();
      const travelling = (under?.slots || []).filter(slot => slot && slot.recalled == null && Number.isFinite(slot.end) && slot.end > now);
      const borrowed = travelling.filter(slot => slot.mons?.some(mon => mon.lent)).length;
      const status = config.factor <= 1 ? note === '已全任务中止' ? note : '返程原速' : why ||
        (!travelling.length ? '没有需要加速的在外矿队' : '返程 ' + config.factor + '× · ' + travelling.length + ' 支矿队' + (borrowed ? '（含 ' + borrowed + ' 支借用队伍）' : ''));
      return { ...config, sent, collected, owner: lease, note: status, blocked: why, travelling: travelling.length, borrowed, local: !!api()?.CONFIG?.SOLO && !api()?.Cloud?.eggServer };
    }, stop,
  };
  document.addEventListener('visibilitychange', () => { clock = new WeakMap(); });
  document.addEventListener('pcg-stop-all', stop);
  setInterval(tick, 250);
})();

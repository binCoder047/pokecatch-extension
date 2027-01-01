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
  function allowed(local = true) {
    if (!bind()) return false;
    const ns = api();
    return !document.hidden && ns.TabLock?.mine?.() !== false && !ns.TabLock?.lost && (!local || ns.CONFIG?.SOLO === true && !ns.Cloud?.eggServer) && !ns.Cloud?.checking && !ns.CatchUp?.held && !ns.CatchUp?.pending && !ns.Game.inSandbox?.() && !ns.Underground?.busy?.();
  }
  function persist() { try { localStorage.setItem('pcgUgRuntime:' + who, JSON.stringify({ ...config, sent, collected })); } catch {} }
  function tick() {
    if (!allowed()) { clock = new WeakMap(); note = '等待前台主标签及本地结算'; return; }
    const game = api().Game, now = game.time();
    if (!Number.isFinite(now)) { clock = new WeakMap(); return; }
    let changed = false;
    for (const slot of under?.slots || []) {
      if (!slot || typeof slot !== 'object') continue;
      const before = clock.get(slot); clock.set(slot, now);
      if (config.factor <= 1 || before == null || now <= before || now - before > 2000 || slot.recalled != null || slot.mons?.some(mon => mon.lent)) continue;
      if (!Number.isFinite(slot.start) || !Number.isFinite(slot.end) || slot.end <= slot.start || now >= slot.end) continue;
      const extra = Math.min((now - before) * (config.factor - 1), slot.end - now);
      slot.start -= extra; slot.end -= extra; changed = true;
    }
    note = config.factor > 1 ? '返程 ' + config.factor + '×（借用队伍保持原速）' : '原速';
    if (changed && now - lastSave >= 10000) { lastSave = now; api().Game.save?.(); }
  }
  function onReturn(day, slot) {
    if (!slot || returned.has(slot) || !allowed() || day !== under || (under.slots || []).includes(slot)) return;
    returned.add(slot); collected++;
    if (config.reuse && day.used && typeof day.used === 'object') {
      for (const mon of slot.mons || []) if (mon?.uid != null && !mon.lent) delete day.used[mon.uid];
      document.dispatchEvent(new CustomEvent('pcg-ug-plan-invalid'));
    }
    persist();
  }
  function prepareSend(owner) {
    if (!allowed(false) || lease && lease !== owner) return false;
    if (sent >= config.maxTrips) { note = '已达到本轮趟数上限'; return false; }
    const ns = api(), c = ns.CONFIG.UNDERGROUND;
    const extra = Math.min(Math.max(0, Math.floor(Number(under?.extra) || 0)), c.SLOT_BUY.length);
    const limit = c.PER_BOUGHT.reduce((sum, n, i) => sum + (i < extra ? n : 0), c.PER_DAY);
    if (config.unlimited && allowed() && under.sent >= limit) { under.sent = 0; document.dispatchEvent(new CustomEvent('pcg-ug-plan-invalid')); }
    return true;
  }
  function stop() { if (!bind()) return; config.factor = 1; config.unlimited = config.reuse = false; lease = ''; clock = new WeakMap(); persist(); note = '已全任务中止'; }
  window.__pcgUgRuntime = {
    tick, onReturn, prepareSend, allowed,
    claim(owner) { if (!allowed(false) || lease && lease !== owner) return false; lease = owner; return true; },
    release(owner) { if (lease === owner) lease = ''; },
    begin(owner) { if (!this.claim(owner)) return false; sent = collected = 0;persist();return true; },
    sent() { if (allowed(false)) {sent++;persist();} },
    rolling() { return allowed() && config.unlimited; },
    capped() { return bind() && sent >= config.maxTrips; },
    configure(raw) { if (!bind()) return { ok: false, error: '等待游戏载入' }; config = tidy({ ...config, ...raw }); clock = new WeakMap(); persist(); document.dispatchEvent(new CustomEvent('pcg-ug-plan-invalid')); return { ok: true, runtime: this.state() }; },
    state() { bind(); return { ...config, sent, collected, owner: lease, note, local: !!api()?.CONFIG?.SOLO && !api()?.Cloud?.eggServer }; }, stop,
  };
  document.addEventListener('visibilitychange', () => { clock = new WeakMap(); });
  document.addEventListener('pcg-stop-all', stop);
  setInterval(tick, 250);
})();

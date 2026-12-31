// 卖道具在游戏页里的执行入口（MAIN world）：走游戏自己的 itemCount/sell，不打开商店页、不直接改存档
// 和内容脚本用 DOM 事件 pcg-main-request / pcg-main-result 通信（事件名与独立蛛扩展分开，避免串线）
(() => {
  'use strict';

  const getNs = () => window.__PCG_NS__ || window.__SPIDER_ROAD_NS__ || null;
  const accountOf = save => JSON.stringify([save.trainer.id, save.trainer.since]);
  const whole = value => Math.max(0, Math.floor(Number(value) || 0));

  function readyNs() {
    const ns = getNs();
    if (!ns?.Game?.S?.trainer || !Array.isArray(ns.Game.S.mons)) return null;
    return ns;
  }
  function blocked(ns) {
    if (ns.TabLock?.mine?.() === false) return '另一个标签页正在玩这个存档，请到那边操作。';
    return ns.CatchUp?.held ? '游戏正在补算离线进度，请稍后再试。' : '';
  }

  // 卖一种道具：qty 为 null 表示卖到只剩 keep 个；核对数量与金钱确实变化后才算成功
  function sell(options) {
    const ns = readyNs();
    if (!ns) return { error: '等待游戏载入。' };
    const why = blocked(ns);
    if (why) return { error: why };
    const { id, qty, keep, account } = options || {};
    if (typeof id !== 'string' || !id) return { error: '道具编号无效。' };
    const game = ns.Game;
    if (accountOf(game.S) !== account) return { error: '存档换了。' };
    const have = whole(game.itemCount(id));
    const room = Math.max(0, have - whole(keep));
    const n = Math.min(qty == null ? have : whole(qty), room);
    if (!(n > 0)) return { sold: 0, got: 0, have };
    const money = whole(game.S.money);
    const got = game.sell(id, n);
    if (!got || whole(game.itemCount(id)) !== have - n || whole(game.S.money) !== money + got) return { error: '游戏没有卖成功。' };
    try { ns.App?.refresh?.(); } catch (_) {}
    return { sold: n, got, have: have - n };
  }

  // 闪光图鉴：只在游戏页算好数据，返回给扩展面板
  function shinyDexRead() {
    const api = window.PcgShinyDex;
    if (!api) return { error: '闪光图鉴尚未加载，请刷新游戏页。' };
    const result = api.read(getNs());
    if (!result || result.error) return { error: result?.error || '闪光图鉴读取失败。' };
    return { data: result };
  }
  function shinyDexShow(options) {
    const api = window.PcgShinyDex;
    if (!api) return { ok: false, text: '闪光图鉴尚未加载，请刷新游戏页。' };
    return api.show(getNs(), options || {});
  }

  // ---- 树果保持：读取 buff 树果与剩余时间，用游戏自己的 useBuffBerry 补果并核对生效 ----
  const buffNow = game => {
    try { return Number(typeof game.time === 'function' ? game.time() : (game.S?.time ?? Date.now())) || Date.now(); }
    catch { return Date.now(); }
  };
  const buffOf = (game, family, now) => {
    try { if (typeof game.buff === 'function') return game.buff(family, now) || null; } catch {}
    const buff = game.S?.buffs?.[family];
    return buff && Number(buff.until) > now ? buff : null;
  };
  function berryKeepState() {
    const ns = readyNs();
    if (!ns) return { error: '等待游戏载入。' };
    const game = ns.Game, now = buffNow(game);
    const list = Object.entries(ns.CONFIG?.BUFF_BERRIES || {}).map(([key, def]) => {
      const family = String(def?.family || '');
      const buff = family ? buffOf(game, family, now) : null;
      let name = key;
      try { name = ns.UI?.itemName?.(key) || key; } catch {}
      return {
        key, family, mult: Number(def?.mult) || 1, tier: def?.tier || '', only: def?.only || '', name,
        have: whole(game.itemCount(key)),
        left: buff && buff.key === key ? Math.max(0, Number(buff.until) - now) : 0,
        busy: buff && buff.key !== key ? Math.max(0, Number(buff.until) - now) : 0,
      };
    });
    return { ok: true, ready: true, list, account: accountOf(game.S), owner: ns.TabLock?.mine?.() !== false };
  }
  function berryKeepEat(options) {
    const ns = readyNs();
    if (!ns) return { error: '等待游戏载入。' };
    const why = blocked(ns);
    if (why) return { error: why };
    const { key, keep, account } = options || {};
    const def = ns.CONFIG?.BUFF_BERRIES?.[key];
    if (!def) return { error: '不认识这个树果。' };
    const game = ns.Game;
    if (account && accountOf(game.S) !== account) return { error: '存档换了。' };
    if (typeof game.useBuffBerry !== 'function') return { error: '当前游戏版本不支持使用树果。' };
    const family = String(def.family || '');
    const until = () => {
      const buff = family ? buffOf(game, family, buffNow(game)) : null;
      return buff && buff.key === key ? Math.max(0, Number(buff.until) || 0) : 0;
    };
    const have = whole(game.itemCount(key)), before = until(), reserved = Math.max(0, whole(keep));
    if (have <= reserved) return { short: true, have };
    try { game.useBuffBerry(key); } catch (error) { return { error: String(error?.message || error) }; }
    const afterHave = whole(game.itemCount(key)), afterUntil = until();
    const ate = afterHave === have - 1 && afterUntil > Math.max(before, buffNow(game));
    if (ate) {
      try { game.save?.(); } catch {}
      try { ns.App?.refresh?.(); } catch {}
    }
    return { ate, have: afterHave, left: Math.max(0, afterUntil - buffNow(game)) };
  }
  let weeklyEpoch = 0;
  function weeklyState() {
    const ns = readyNs();
    if (!ns?.MegaRaid) return { error: '等待每周 Mega 数据载入。' };
    const G = ns.Game, MR = ns.MegaRaid;
    return G.sandbox(JSON.parse(JSON.stringify(G.S)), () => ({ account: accountOf(G.S), week: MR.weekKey(), bosses: MR.bosses().filter((id) => MR.open(id)) }));
  }
  async function weeklyStart(options) {
    const epoch = ++weeklyEpoch;
    const ns = readyNs();
    if (!ns) return { error: '等待游戏载入。' };
    const why = blocked(ns); if (why) return { error: why };
    const G = ns.Game, MR = ns.MegaRaid, id = Number(options.id), account = accountOf(G.S);
    if (options.account !== account) return { error: '存档换了。' };
    const read = () => G.sandbox(JSON.parse(JSON.stringify(G.S)), () => ({ week: MR.weekKey(), open: MR.open(id), step: MR.nextStep(id) }));
    const before = read();
    if (!before.open || !before.step) return { error: '所选每周 Mega 挑战当前未开放或已完成。' };
    const adv = G.S.adv;
    if (adv.zone || adv.event || adv.league || adv.tower || adv.battle || adv.pending) return { error: '请先结算当前战斗。' };
    const z = MR.zone(id), foe = { id: before.step === 6 ? ns.LegendZones.chromaFoe(z) : ns.LegendZones.eliteFoe(z), level: 100 };
    const eligible = (G.S.mons || []).filter((m) => !G.can(m, 'zone', id));
    const rated = eligible.map((m) => ({ m, value: +ns.Adventure.counterParts(m, foe).value || 0 })).sort((a, b) => b.value - a.value);
    const team = [], existing = G.eventTeam(`zone:${id}`);
    for (const m of [...existing.map((u) => G.getMon(u)).filter(Boolean), ...rated.map((x) => x.m)]) {
      if (team.length >= ns.CONFIG.TEAM_SIZE) break;
      if (!eligible.includes(m) || team.some((x) => x.uid === m.uid) || G.holdsOne(team.map((x) => x.uid), m)) continue;
      const next = [...team.map((x) => x.uid), m.uid];
      if (G.eliteTeam(next).length === next.length) team.push(m);
    }
    if (!team.length) return { error: '没有符合规则的每周 Mega 队伍。' };
    const checked = await window.__pcgBattleBridge?.handle({ op: 'verify-sweep', mode: 'mega_raid', zoneId: id, tier: before.step, team, threshold: 0.5 });
    if (!checked || checked.waiting || !(checked.wins > 0)) return { error: '当前队伍未通过原生战斗复核，请先模拟并配置每周 Mega 队伍。' };
    const after = read();
    if (epoch !== weeklyEpoch || accountOf(G.S) !== account || blocked(ns) || !after.open || after.week !== before.week || after.step !== before.step
        || adv !== G.S.adv || adv.zone || adv.event || adv.league || adv.tower || adv.battle || adv.pending
        || !team.every((m) => G.getMon(m.uid) === m && !G.can(m, 'zone', id))) return { error: '战斗或存档状态已变化，请重试。' };
    existing.splice(0, existing.length, ...team.map((m) => m.uid));
    if (!ns.Adventure.startZone(id, before.step)) return { error: '游戏未进入所选每周 Mega 挑战。' };
    try { ns.App.show('adventure'); ns.App.refresh(); } catch {}
    return { started: true, id, tier: before.step, winRate: checked.winRate };
  }
  const ops = { 'weekly-state': weeklyState, 'weekly-stop': () => { weeklyEpoch++; return { stopped: true }; }, 'weekly-start': weeklyStart, 'sell-item': sell, 'shiny-dex-read': shinyDexRead, 'shiny-dex-show': shinyDexShow, 'berry-keep-state': berryKeepState, 'berry-keep-eat': berryKeepEat };
  ops['auto-breed'] = (options) => window.__pcgBreedBridge?.(options) || { error: '自动培育模块正在加载' };
  ops['battle-fast-state'] = () => window.__pcgBattleFast?.state() || { note: '等待加速模块载入' };
  ops['battle-fast-input'] = () => window.__pcgBattleFast?.input() || { ok: true };
  ops['battle-fast-stop'] = () => window.__pcgBattleFast?.stop() || { stopped: true };
  document.addEventListener('pcg-main-request', async event => {
    let rid;
    let data;
    try {
      const parsed = JSON.parse(event.detail);
      rid = parsed.rid;
      const op = parsed.op;
      data = Object.prototype.hasOwnProperty.call(ops, op) ? await ops[op](parsed.options || {}) : { error: '不支持的操作。' };
    } catch (error) {
      data = { error: String(error?.message || error) };
    }
    document.dispatchEvent(new CustomEvent('pcg-main-result', { detail: JSON.stringify({ rid, data: data ?? null }) }));
  });
})();

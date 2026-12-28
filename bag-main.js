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

  const ops = { 'sell-item': sell };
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

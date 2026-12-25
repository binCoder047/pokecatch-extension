/* 挖矿统一评分：所有界面、透视、起始层与排班共用同一套可编辑权重。 */
(function () {
  'use strict';
  const KEY = 'cc-mineScoreCfg';
  const FIELDS = ['candy', 'fossil', 'shard', 'other', 'money', 'floor'];
  const DEFAULTS = { geode: [108.14, 181.39, 359.8, 1000, 5000], candy: 20, fossil: 40, shard: 1, other: 5, money: 1, floor: 0.0001 };
  const PRESETS = {
    balanced: { geode: [108.14, 181.39, 359.8, 1000, 5000], candy: 20, fossil: 40, shard: 1, other: 5, money: 1, floor: 0.0001 },
    supreme: { geode: [0, 5, 50, 250, 5000], candy: 20, fossil: 20, shard: 1, other: 2, money: 0.5, floor: 0.0001 },
    legend: { geode: [0, 10, 100, 1000, 4000], candy: 20, fossil: 20, shard: 1, other: 2, money: 1, floor: 0.0001 },
    rare: { geode: [0, 20, 500, 100, 500], candy: 20, fossil: 20, shard: 1, other: 2, money: 1, floor: 0.0001 },
    candy: { geode: [1, 6, 60, 300, 1500], candy: 500, fossil: 40, shard: 1, other: 5, money: 1, floor: 0.0001 },
    fossil: { geode: [1, 6, 60, 300, 1500], candy: 20, fossil: 500, shard: 1, other: 5, money: 1, floor: 0.0001 },
  };
  const PRESET_ORDER = ['balanced', 'supreme', 'legend', 'rare', 'candy', 'fossil'];
  const clean = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };
  const copy = (src) => ({
    geode: src.geode.slice(),
    candy: src.candy,
    fossil: src.fossil,
    shard: src.shard,
    other: src.other,
    money: src.money,
    floor: src.floor,
  });
  function normalize(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const base = copy(DEFAULTS);
    const geode = Array.isArray(src.geode) ? base.geode.map((d, i) => clean(src.geode[i], d)) : base.geode;
    const out = { preset: typeof src.preset === 'string' && (src.preset === 'custom' || PRESETS[src.preset]) ? src.preset : 'balanced', geode };
    for (const k of FIELDS) out[k] = clean(src[k], base[k]);
    return out;
  }
  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch { return null; }
  }
  function get() {
    const raw = read();
    return raw ? normalize(raw) : Object.assign({ preset: 'balanced' }, copy(PRESETS.balanced));
  }
  function save(cfg) {
    const out = normalize(cfg);
    try { localStorage.setItem(KEY, JSON.stringify(out)); } catch {}
    return out;
  }
  function preset(name) {
    const p = PRESETS[name] || PRESETS.balanced;
    return save(Object.assign({ preset: PRESETS[name] ? name : 'balanced' }, copy(p)));
  }
  function reset() {
    try { localStorage.removeItem(KEY); } catch {}
    return get();
  }
  function sig(cfg) {
    const c = cfg ? normalize(cfg) : get();
    return JSON.stringify(c.geode.concat([c.candy, c.fossil, c.shard, c.other, c.money, c.floor]));
  }
  const api = { KEY, PRESETS, PRESET_ORDER, FIELDS, DEFAULTS, get, save, normalize, preset, reset, sig };
  try { window.PcgMineScore = api; } catch {}
})();

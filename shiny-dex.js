// 闪光图鉴：每种精灵的异色点亮了没有、手里有没有能进化补上的、没有的话去哪里拿（MAIN world）
// 名单、进化条件、野外分布都现取游戏自己的，游戏加了新精灵不用改这里
(() => {
  'use strict';

  const COND = { night: '夜里', day: '白天', morning: '早上', rain: '下雨', storm: '雷雨', snow: '下雪', blizzard: '暴风雪', sun: '大晴天', ash: '火山灰', sand: '沙暴', fog: '起雾', spring: '春季', summer: '夏季', autumn: '秋季', winter: '冬季' };

  const getNs = ns => ns || window.__PCG_NS__ || window.__SPIDER_ROAD_NS__ || null;
  const zh = (c, text) => { try { return c.ns._t?.(text) || text || ''; } catch { return text || ''; } };
  const baseOf = (c, id) => c.ns.FORMS?.baseOf?.(id) ?? id;
  const sum = list => list.reduce((total, x) => total + x, 0);
  const total = list => Object.values(list || {}).reduce((n, w) => n + (w > 0 ? w : 0), 0);
  const covers = (zone, key) => zone === key || !!key?.startsWith(zone + '|');
  const round2 = x => Math.round(x * 100) / 100;

  /* ---------- 游戏接口 ---------- */
  function ctx(ns) {
    const g = ns?.Game, s = g?.S;
    if (!ns || !g || !s || !s.trainer || s.trainer.id == null || s.trainer.since == null) {
      throw Error('游戏接口或训练家存档尚未就绪，请刷新游戏并加载存档');
    }
    const a = s.adv;
    if (!a || !Array.isArray(a.nodes)) throw Error('冒险节点尚未加载');
    const n = Number.isFinite(s.wildN) ? s.wildN : Math.max(0, Math.floor(+s.stats?.battles || 0));
    return {
      ns, g, s, a, n,
      account: String(s.trainer.since) + ':' + String(s.trainer.id),
      now: typeof g.now === 'function' ? g.now() : Date.now(),
    };
  }

  /* ---------- 路线、时间、天气 ---------- */
  let placeCache = null;
  function places({ ns }) {
    const { CHAPTERS } = ns.STORY;
    if (placeCache?.from === CHAPTERS) return placeCache.list;
    const list = [];
    CHAPTERS.forEach((chapter, ch) => {
      if (chapter.league) return;
      const routes = chapter.steps.filter(step => step.kind === 'route');
      chapter.steps.forEach((step, at) => {
        if (step.kind !== 'route' || !(step.wild > 0)) return;
        const node = {
          type: 'wild', ch, name: step.name, bg: step.bg, fallback: step.fallback, scene: step.scene,
          indoor: step.indoor, climate: step.climate, habitat: step.habitat, areas: step.areas, species: step.species,
          lv: step.lv || ns.STORY.routeBand(ch, routes.indexOf(step), routes.length),
        };
        node.indoor ??= ns.SCENES?.resolve(node, ch)?.indoor ?? ns.DAYTIME.indoorNode(node);
        const earlier = chapter.steps.slice(0, at);
        list.push({
          index: list.length, ch, step, node, earlier, reg: ns.STORY.regionOf(ch).key,
          indoor: node.indoor, habitat: ns.Adventure.habitatKey(node),
          fights: (step.trainers || 0) + earlier.reduce((acc, x) => acc + (x.kind === 'route' ? x.trainers || 0 : /trainer|gym|static/.test(x.kind) ? 1 : 0), 0),
        });
      });
    });
    placeCache = { from: CHAPTERS, list };
    return list;
  }

  const parisDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  function timeAt(c, at) {
    const { DAYTIME, STORY, WEATHER, CONFIG } = c.ns;
    const slot = Math.floor(at / CONFIG.WEATHER.SLOT_MS);
    return {
      at, slot, current: slot === WEATHER.slot(),
      phase: DAYTIME.forced || DAYTIME.PHASES[DAYTIME.indexAt(new Date(at))].key,
      season: DAYTIME.season(at).key, low: STORY.lowTide(at),
      day: Date.parse(parisDate.format(at)) / 864e5,
    };
  }
  const isOpenPlace = (c, place) => place.ch <= c.a.unlocked && !!c.ns.STORY.regionOf(place.ch)?.open;
  const isFarSide = (c, reg) => !!c.s.link && c.g.sideOf(reg) !== c.s.link.side;

  /* ---------- 每条路线会遇到谁 ---------- */
  function habitatOn(c, place, day) {
    const { ns, g } = c, { CONFIG, Adventure } = ns, key = place.habitat;
    let table = ns.HABITATS?.[key];
    if (!table) return null;
    if (Adventure.isSafari?.(place.node)) {
      const type = Adventure.safariType(day);
      table = Object.fromEntries(Object.entries(table).map(([name, list]) => [name,
        list && typeof list === 'object' && !Array.isArray(list) && name !== 'lv'
          ? Object.fromEntries(Object.entries(list).filter(([id]) => g.DEX[id]?.types?.includes(type))) : list]));
    }
    const extras = [
      ...(CONFIG.DAILY_SPOTS || []).filter(spot => covers(Adventure.spotOn(spot, day), key)),
      ...Object.entries(CONFIG.ZONE_EXTRAS || {}).filter(([zone]) => covers(zone, key)).map(([, extra]) => extra),
    ];
    if (!extras.length) return table;
    const base = { ...table.base }, all = sum(Object.values(table.base || {})), babies = [], added = {};
    for (const extra of extras) {
      const pool = extra.pool || { [extra.id]: 1 }, share = all * extra.share / (1 - extra.share), weights = sum(Object.values(pool));
      for (const [id, weight] of Object.entries(pool)) {
        const real = Adventure.capeOf(id, place.node);
        base[real] = round2((base[real] || 0) + share * weight / weights);
        if (extra.babies) babies.push(+real);
      }
      for (const [when, list] of Object.entries(extra.when || {})) {
        const target = added[when] ||= { ...table[when] };
        for (const [id, weight] of Object.entries(list)) target[id] = round2((target[id] || 0) + share * weight / weights);
      }
    }
    return { ...table, ...added, base, allow: babies };
  }

  const pools = new Map();
  function poolOf(c, place, phase, weather, time) {
    const gifts = Object.keys(c.a.gifts || {}).length;
    const key = [place.index, phase, weather, time.season, time.day, gifts, c.account].join('|');
    if (pools.has(key)) return pools.get(key);
    if (pools.size > 3000) pools.clear();
    const pool = buildPool(c, place, phase, weather, time);
    pools.set(key, pool);
    return pool;
  }
  function buildPool(c, place, phase, weather, time) {
    const { ns, g, a } = c, { FORMS, CONFIG, UNOWN } = ns;
    const table = habitatOn(c, place, time.day);
    if (!table) {
      if (place.node.species) return listPool(c, place, phase, weather);
      const list = ns.Adventure.zonePool?.(place.node, place.ch) || [];
      return list.length === 1 ? list : [];
    }
    const { base = {} } = table, active = new Set(place.indoor ? [] : [phase, weather, time.season]);
    if (active.has('morning')) active.add('day');
    const seasons = ns.DAYTIME.SEASONS.map(x => x.key), hour = phase === 'night' ? 'night' : 'day';
    const seasonFor = id => FORMS.seasonOf(+id) ? time.season : null;
    const applies = (when, id) => active.has(when) || seasons.includes(when) && when === seasonFor(id) ||
      when === hour && !!FORMS.hourOf(+id);
    const weights = { ...base }, off = new Set(), hidden = new Set(), seasonal = {};
    for (const [when, list] of Object.entries(table)) {
      if (['base', 'lv', 'allow'].includes(when)) continue;
      if (when.startsWith('quest:')) {
        if (!a.gifts?.[when.slice(6)]) for (const id of Object.keys(list)) hidden.add(id);
        continue;
      }
      for (const [id, weight] of Object.entries(list)) {
        if (weight > 0 && seasons.includes(when)) (seasonal[id] ||= []).push(when);
        if (!applies(when, id)) continue;
        if (weight === 0) off.add(id);
        weights[id] = base[id] > 0 ? weights[id] * weight / base[id] : weight;
      }
    }
    const season = place.indoor ? null : time.season;
    for (const [id, list] of Object.entries(seasonal)) {
      const now = season || seasonFor(id);
      if (now && !list.includes(now)) off.add(id);
    }
    const dexMax = ns.STORY.regionOf(place.ch)?.dex?.[1] ?? 151, { DEX, PREVO } = g;
    const allowed = id => (id <= dexMax || UNOWN?.isUnown(id) && dexMax >= 201 || FORMS.isForm(id) && FORMS.baseOf(id) <= dexMax) &&
      !g.isLegend(id) && (!DEX[id]?.baby || !!table.allow?.includes(id));
    const range = id => {
      let stage = 0;
      for (let x = id; PREVO[x] && !DEX[PREVO[x].from]?.baby; x = PREVO[x].from) stage++;
      const add = table.lv?.[id] ?? stage * (CONFIG.WILD_EVOLVED_LEVELS || 0);
      return { min: Math.min(CONFIG.MAX_LEVEL, place.node.lv[0] + add), max: Math.min(CONFIG.MAX_LEVEL, place.node.lv[1] + add) };
    };
    const pool = new Map();
    for (const [key, w] of Object.entries(weights)) {
      let id = +key;
      if (!(w > 0) || off.has(key) || hidden.has(key) || !allowed(id)) continue;
      for (let from; (from = PREVO[id]) && from.level > 1 && DEX[from.from] && !DEX[from.from].baby && range(id).max < from.level;) id = from.from;
      const found = pool.get(id), { min, max } = range(id);
      if (found) Object.assign(found, { w: found.w + w, min: Math.min(found.min, min), max: Math.max(found.max, max) });
      else pool.set(id, { id, min, max, w });
    }
    return [...pool.values()];
  }
  function listPool(c, place, phase, weather) {
    const { ns, g } = c, { node, ch } = place, [min, max] = node.lv, { RULES = [], DROP = 1 } = ns.CONFIG.CONDITIONAL_WILD || {};
    const factor = weather && ns.WEATHER.info(weather)?.encounters || {};
    let list = node.species.filter(id => !g.DEX[id]?.baby)
      .map(id => ({ id, min, max, w: g.DEX[id].types.reduce((w, type) => w * (factor[type] ?? 1), 1) }));
    const all = sum(list.map(x => x.w)), added = new Set(RULES.flatMap(rule => (rule.add || []).map(([id]) => id)));
    const probe = node.species.find(id => !added.has(id));
    const known = new Set((ns.Adventure.zonePool({ ...node, species: [probe] }, ch, true) || []).map(x => x.id));
    for (const rule of RULES) {
      if (rule.area || rule.place || place.indoor || rule.bg && rule.bg !== node.bg || !rule.when.every(x => x === phase || x === weather)) continue;
      if (rule.drop) list = list.map(x => rule.drop.includes(x.id) ? { ...x, w: x.w * DROP } : x);
      for (const [id, share] of rule.add || []) if (known.has(id)) list.push({ id, min, max, w: all * share });
    }
    return list.filter(x => x.w > 0);
  }

  const boxOf = ({ s }) => [Object.keys(s.dex || {}).length, s.stats?.caught, s.stats?.evolutions, s.stats?.hatched, s.mons?.length,
    (s.mons || []).reduce((acc, mon) => mon.shiny ? acc + mon.id * mon.id : acc, 0)].join();
  let dupCache = {};
  function isDup(c, id, reg) {
    const box = c.box ??= c.account + '|' + boxOf(c);
    if (dupCache.box !== box) dupCache = { box, known: new Map() };
    const key = id + reg;
    if (!dupCache.known.has(key)) dupCache.known.set(key, c.g.isDup({ id, shiny: true, reg }, reg));
    return dupCache.known.get(key);
  }
  function placeText(c, place) {
    return { chapter: zh(c, c.ns.STORY.CHAPTERS[place.ch].name), route: zh(c, place.step.name) };
  }

  /* ---------- 野外分布（每种精灵在哪几段路占比最高，通关进度和日期不变就不重算） ---------- */
  let wildMemo = null;
  function wildOf(c) {
    const { ns, g } = c, day = timeAt(c, c.now).day;
    const key = [c.account, day, Object.keys(c.a.gifts || {}).length, places(c).map(place => Number(isOpenPlace(c, place)) + 2 * Number(isFarSide(c, place.reg))).join('')].join('|');
    if (wildMemo?.key === key) return wildMemo.found;
    const found = new Map(), locked = new Map(), now = timeAt(c, c.now);
    const seasons = ns.DAYTIME.SEASONS.map(item => item.key), phases = ns.DAYTIME.PHASES.map(item => item.key);
    // 用路闪同一套遇敌规则再核对一遍：写在表里、但等级不够或别的原因不会出现的，不列
    const meets = (place, kind, key) => {
      const day = { ...now, season: seasons.includes(key) ? key : now.season };
      const times = phases.includes(key) ? [key] : [...new Set([phases.includes('day') ? 'day' : phases[0], ...phases])];
      const sky = !key || phases.includes(key) || seasons.includes(key) ? null : key;
      return times.some(phase => poolOf(c, place, phase, sky, day).some(row => baseOf(c, row.id) === kind)) ||
        !key && seasons.some(season => poolOf(c, place, times[0], sky, { ...now, season }).some(row => baseOf(c, row.id) === kind));
    };
    for (const place of places(c)) {
      const table = habitatOn(c, place, day), dexMax = ns.STORY.regionOf(place.ch)?.dex?.[1] ?? 151;
      if (!table) continue;
      const base = table.base || {}, all = total(base), hidden = new Set();
      for (const [when, list] of Object.entries(table)) if (when.startsWith('quest:') && !c.a.gifts?.[when.slice(6)]) for (const id of Object.keys(list || {})) hidden.add(+id);
      for (const id of hidden) { const kind = baseOf(c, id); (locked.get(kind) || locked.set(kind, []).get(kind)).push(placeText(c, place).route); }
      const add = (id, weight, sumW, whenKey) => {
        const mon = g.DEX[id], when = COND[whenKey] || '';
        if (!(weight > 0) || !mon || hidden.has(id) || g.isLegend(id) || baseOf(c, id) > dexMax || mon.baby && !table.allow?.includes(id)) return;
        const kind = baseOf(c, id), list = found.get(kind) || [], old = list.find(row => row.place === place), share = weight / Math.max(sumW, weight);
        if (!old && !meets(place, kind, whenKey)) return;
        if (old) { if (share > old.share && (!when || old.when)) Object.assign(old, { share, when }); return; }
        list.push({ place, share, when });
        found.set(kind, list);
      };
      for (const [id, weight] of Object.entries(base)) add(+id, weight, all, '');
      for (const [when, list] of Object.entries(table)) {
        if (['base', 'lv', 'allow'].includes(when) || when.startsWith('quest:') || !list || typeof list !== 'object') continue;
        if (place.indoor && !['day', 'night', 'morning'].includes(when)) continue;
        const sumW = total({ ...base, ...list });
        for (const [id, weight] of Object.entries(list)) if (!(base[id] > 0)) add(+id, weight, sumW, when);
      }
    }
    for (const [id, list] of found) {
      const rows = list.map(({ place, share, when }) => ({ ...placeText(c, place), reg: place.reg, share: Math.round(share * 1000) / 1000, when, open: isOpenPlace(c, place), far: isFarSide(c, place.reg) }));
      rows.sort((a, b) => b.open - a.open || a.far - b.far || !!a.when - !!b.when || b.share - a.share);
      found.set(id, rows);
    }
    wildMemo = { key, found, locked };
    return found;
  }

  // 从 from 进化成 to 要什么
  function stepOf(c, from, to, mon) {
    const { ns, g } = c, rule = (ns.EVOLUTIONS[from] || []).find(item => item.to === to);
    if (!rule) return { text: '进化' };
    const time = ns.CONFIG.TIME_EVOLUTIONS?.[to], parts = [];
    if (rule.item) {
      const have = g.itemCount(rule.item);
      parts.push('用' + zh(c, ns.ITEM_NAMES?.[rule.item] || rule.item) + (have ? '（有 ' + have + ' 个）' : '（还没有）'));
    } else if (rule.level > 1) parts.push(mon && mon.level >= rule.level ? '再升一级' : '升到 ' + rule.level + ' 级');
    else parts.push('升一级');
    if (time) parts.push(time === 'night' ? '要在夜里' : '要在白天');
    if (rule.party) parts.push('队伍里要有' + zh(c, g.DEX[rule.party]?.name));
    if (rule.weather) parts.push('天气要' + rule.weather.map(key => COND[key]).filter(Boolean).join('或'));
    return { text: parts.join('，'), lack: !!rule.item && !g.itemCount(rule.item) };
  }

  let memo = null;
  function dex(c) {
    const { ns, g, s } = c, wild = wildOf(c);
    const own = (g.ownedMons?.() || s.mons).filter(mon => mon && !mon.lent), shiny = own.filter(mon => mon.shiny);
    const lit = Object.keys(s.dex || {}).filter(id => s.dex[id]?.shiny);
    const raids = (() => {
      try {
        const R = ns.Raids;
        return R?.ready?.() ? R.REGIONS().filter(region => R.unlocked?.(region.key) !== false).map(region => ({ reg: region.key, id: baseOf(c, R.bossOn(region.key, R.dateKey())), done: !!R.done?.(region.key) })) : [];
      } catch { return []; }
    })();
    const stamp = [c.account, lit.length, own.length, shiny.map(mon => mon.uid + mon.id + (mon.level >= 100 ? 'x' : mon.level)).join(), JSON.stringify(raids), wildMemo.key].join('|');
    if (memo?.stamp === stamp && Date.now() - memo.at < 60000) return memo.data;

    const quest = new Set(ns.CONFIG.ONLINE_TRADE?.QUEST || []), noEgg = new Set(ns.CONFIG.PENSION?.NO_EGG || []), noTrade = new Set(ns.CONFIG.ONLINE_TRADE?.NO_SHINY || []);
    const regions = ns.STORY.REGIONS.filter(region => region.key && region.open && region.dex);
    const inRegion = id => regions.find(region => id >= region.dex[0] && id <= region.dex[1])?.key;
    const counted = new Set(regions.flatMap(region => g.shinyDex(region.key).ids || []));
    const zones = new Map((ns.LegendZones?.ZONES || []).filter(zone => !zone.mega).map(zone => [baseOf(c, zone.id), zone]));
    const roam = new Set((ns.CONFIG.ROAMING?.GROUPS || []).flatMap(group => group.ids));
    const ownFam = new Set(own.map(mon => g.famRoot(baseOf(c, mon.id))));
    const prevOf = id => { const from = g.PREVO[id]?.from; return from && g.DEX[from] ? baseOf(c, from) : 0; };
    const lineOf = id => { const list = []; for (let x = prevOf(id); x && !list.includes(x); x = prevOf(x)) list.push(x); return list; };

    const held = new Map();
    for (const mon of shiny) { const id = baseOf(c, mon.id); (held.get(id) || held.set(id, []).get(id)).push(mon); }
    // 等级高的先用来进化，省得再练
    for (const list of held.values()) list.sort((a, b) => b.level - a.level);

    const seen = new Set(), families = [];
    for (const mon of ns.POKEDEX) {
      const reg = inRegion(mon.id);
      if (!reg || seen.has(mon.id) || ns.FORMS?.isMega?.(mon.id)) continue;
      const root = g.famRoot(mon.id);
      const ids = [...new Set([mon.id, ...g.familyOf(root)].filter(id => g.DEX[id] && !ns.FORMS?.isForm?.(id) && inRegion(id)))].sort((a, b) => lineOf(a).length - lineOf(b).length || a - b);
      ids.forEach(id => seen.add(id));
      const mons = ids.map(id => ({ id, name: zh(c, g.DEX[id].name), reg: inRegion(id), tier: g.tierOf(id)?.key, types: g.DEX[id].types, lit: !!g.shinyGot(id), held: held.get(id)?.length || 0, count: counted.has(id) }));
      const at = new Map(mons.map(row => [row.id, row])), free = new Map(ids.map(id => [id, [...held.get(id) || []]]));
      // 缺的从最高一阶看起：手里有它前面几阶的异色，就用最近的一只进化上去，路过的也一起点亮；一只只能走一条路
      const lacking = mons.filter(row => !row.lit).sort((a, b) => lineOf(b.id).length - lineOf(a.id).length || a.id - b.id);
      for (const row of lacking) {
        if (row.by) continue;
        const line = lineOf(row.id), from = line.find(id => free.get(id)?.length);
        if (!from) continue;
        const use = free.get(from).shift(), path = [row.id, ...line.slice(0, line.indexOf(from))].reverse();
        path.forEach((id, i) => {
          const target = at.get(id);
          if (target && !target.lit && !target.by) target.by = { uid: use.uid, from, level: use.level, step: stepOf(c, i ? path[i - 1] : from, id, i ? null : use), via: i };
        });
      }
      // 剩下的要再拿：拿到一只低阶的，能顺着进化把上面缺的也补上，所以只数「最高一阶」有几条
      const rest = lacking.filter(row => !row.by), leads = rest.filter(row => !rest.some(other => lineOf(other.id).includes(row.id)));
      const legend = mons.some(row => g.isLegend(row.id)), special = !legend && mons.every(row => quest.has(row.id));
      const from = [];
      if (rest.length) {
        // 能当起点的：缺的本身，和它前面几阶
        const starts = new Set(leads.flatMap(row => [row.id, ...lineOf(row.id)])), usable = [...starts].filter(id => at.has(id));
        const today = raids.find(raid => usable.includes(raid.id));
        if (today) from.push({ kind: 'raid', reg: today.reg, id: today.id, done: today.done });
        const spots = usable.flatMap(id => (wild.get(id) || []).slice(0, 4).map(spot => ({ id, ...spot })));
        // 直接抓得到缺的那只最好，其次抓低阶的回来进化
        const direct = spot => rest.some(row => row.id === spot.id);
        spots.sort((a, b) => b.open - a.open || a.far - b.far || direct(b) - direct(a) || !!a.when - !!b.when || b.share - a.share);
        if (spots.length) from.push({ kind: 'wild', spots: spots.slice(0, 3), open: spots[0].open });
        const quests = [...new Set(ids.flatMap(id => wildMemo.locked.get(id) || []))];
        if (quests.length && !spots.length) from.push({ kind: 'quest', routes: quests.slice(0, 3) });
        const base = ids.find(id => !prevOf(id) && !noEgg.has(id) && g.canLay({ id }) && !g.isLegend(id));
        if (base && !special) from.push({ kind: 'egg', id: base, parent: ownFam.has(root) });
        const zone = ids.map(id => zones.get(id)).find(Boolean);
        if (legend && ids.some(id => roam.has(id))) from.push({ kind: 'roam' });
        if (legend && zone) from.push({ kind: 'zone', reg: zone.region });
        if (legend && !zone && !ids.some(id => roam.has(id))) from.push({ kind: 'event' });
        if (!legend && rest.some(row => !noTrade.has(row.id))) from.push({ kind: 'trade' });
      }
      const home = mons.find(row => rest.includes(row))?.reg || reg;
      // 家族的异色放满了，再抓会被游戏换成经验
      const full = rest.length && !legend ? (() => { try { return isDup(c, rest[0].id, home); } catch { return false; } })() : false;
      families.push({ fam: root, kind: legend ? 'legend' : special ? 'quest' : 'dex', mons: mons.map(({ count, ...row }) => row), rest: rest.map(row => row.id), again: leads.length, from, full,
        state: !lacking.length ? 'done' : rest.length ? 'get' : 'evolve', evolve: lacking.some(row => row.by), never: !mons.some(row => row.lit) });
    }
    const data = {
      account: c.account,
      regions: regions.map(region => {
        const { n, all, need, bonus, per } = g.shinyDex(region.key);
        return { key: region.key, name: zh(c, region.name), got: n, all, need, bonus, per };
      }),
      families,
    };
    memo = { stamp, at: Date.now(), data };
    return data;
  }

  // 打开游戏里那只的详情，和点「家族」跳过去走同一个入口
  function show(c, { uid }) {
    const { ns, g } = c;
    if (typeof uid !== 'string' || !ns.UI?.monDetail || !g.getMon(uid)) return { ok: false, text: '这只现在不在电脑里' };
    document.querySelector('.mon-modal .dc-x')?.click();
    setTimeout(() => ns.UI.monDetail(uid, [uid], true), 0);
    return { ok: true };
  }

  function read(nsArg) {
    const ns = getNs(nsArg);
    if (!ns) return { error: '游戏尚未载入，请刷新游戏页。' };
    const need = ['shinyDex', 'shinyGot', 'famRoot', 'familyOf', 'tierOf', 'isDup', 'canLay', 'isLegend', 'ownedMons'];
    if (need.some(name => typeof ns.Game?.[name] !== 'function') || !ns.Game?.DEX || !ns.Game?.PREVO) return { error: '当前游戏版本无法读取闪光图鉴。' };
    try { return dex(ctx(ns)); } catch (error) { return { error: String(error?.message || error) }; }
  }

  function showDex(nsArg, options) {
    const ns = getNs(nsArg);
    if (!ns) return { ok: false, text: '游戏尚未载入，请刷新游戏页。' };
    try { return show(ctx(ns), options || {}); } catch (error) { return { ok: false, text: String(error?.message || error) }; }
  }

  window.PcgShinyDex = { read, show: showDex };
})();

  // ---------- Underground (game v0.6.1) ----------
  // An expedition is settled when it leaves: Underground.send takes a seed, plays simulate(team, tunnel, start, seed),
  // keeps the result and moves the number S.under.n on. Its fights run on awayDice('under|<seed>|…') and each floor's
  // loot on fixedRoll('under', '<seed>:<floor>'). While the game seeds expeditions itself (ugSeeded: always since
  // v0.6.24) the seed is that number, so the next ones are known before they leave: each is played here on the number
  // it will leave with, its team in the order it goes in, and what it brings is its own loot (ugRun). While the server
  // seeds them (Cloud.underSeed: the number and a secret) nothing of one is known before it leaves: simulate runs on
  // sample seeds of the panel's own (ugSeeds), as sample runs of how deep a team gets (an estimate), and what a run
  // brings is the game's average loot by floor (ugExpect). simulate plays in the game's sandbox, where nothing is saved,
  // and runs here only when asked. A bay's next tunnel is drawn by chance (Math.random) when its expedition leaves, so
  // one tunnel per bay is known ahead.
  const UGC = () => NS.CONFIG?.UNDERGROUND;
  const UG_GEODES = ['common', 'uncommon', 'rare', 'legendary', 'mega'];
  const UG_SCORE_DEFAULT = { preset: 'balanced', geode: [108.14, 181.39, 359.8, 1000, 5000], candy: 20, fossil: 40, shard: 1, other: 5, money: 1, floor: 0.0001 };
  const ugScoreCfg = () => { try { return window.PcgMineScore?.get?.() || UG_SCORE_DEFAULT; } catch { return UG_SCORE_DEFAULT; } };
  const ugScoreSig = (cfg = ugScoreCfg()) => { try { return window.PcgMineScore?.sig?.(cfg) || JSON.stringify(cfg); } catch { return JSON.stringify(cfg); } };
  let ugScoreOpen = (() => { try { return store.get('mineScoreOpen', false) === true; } catch { return false; } })();
  const UG_AUTO_KEY = 'ugAuto';
  const ugAutoBlank = () => ({ on: false, day: null, startedAt: 0, sent: 0, collected: 0, status: '', fail: 0, calc: false });
  let ugAuto = (() => {
    try {
      const raw = store.get(UG_AUTO_KEY, null);
      return raw && typeof raw === 'object' ? { ...ugAutoBlank(), ...raw, on: raw.on === true, calc: false } : ugAutoBlank();
    } catch { return ugAutoBlank(); }
  })();
  let ugAutoBusy = false;
  function ugAutoPersist() {
    try {
      store.set(UG_AUTO_KEY, {
        on: !!ugAuto.on, day: ugAuto.day || null, startedAt: ugAuto.startedAt || 0,
        sent: ugAuto.sent || 0, collected: ugAuto.collected || 0, status: ugAuto.status || '',
      });
    } catch {}
  }
  function ugMineScoreChanged() {
    if (ugJob) ugJob.stop = true;
    if (ugAuto?.on) { ugAuto.on = false; ugAuto.status = T().ugAutoStoppedError(T().ugScoreChanged); ugAutoPersist(); }
    ugBest = null;
    ugTenNote = '';
    ugManualState.clear();
    ugRestoreOff = true;
    try { void ugSpiderReq('stop', ugScopeNow(), 3000); } catch {}
    try { void ugSpiderReq('clear-ten', ugScopeNow(), 3000); } catch {}
    try { showToast(T().ugScoreChanged); } catch {}
    render(true);
  }
  const UG_FOSSIL_ITEM = { 138: 'helix-fossil', 140: 'dome-fossil', 142: 'old-amber', 345: 'root-fossil', 347: 'claw-fossil', 408: 'skull-fossil', 410: 'armor-fossil', 564: 'cover-fossil', 566: 'plume-fossil', 696: 'jaw-fossil', 698: 'sail-fossil' };
  const ugOpen = () => { try { return (ADV()?.badges || []).includes(UGC().OPEN_BADGE); } catch { return false; } };
  // 守卫使用独立权重；旧版本没有 g 时沿用普通表。
  const ugLootWeight = (item, band, guard) => (guard && item.g ? item.g : item.w)[band];
  const ugIsArceus = (mon) => !!mon && !!NS.Game.isArceus?.(mon.id);
  const ugMonUseKey = (mon) => ugIsArceus(mon) && !mon.lent ? `arceus:${!!mon.shiny}` : mon.uid;
  const ugTakenHas = (taken, mon) => taken.has(mon.uid) || taken.has(ugMonUseKey(mon));
  const ugArceusFormsKey = (mon) => !ugIsArceus(mon) ? '' : JSON.stringify((NS.Game.S.mons || [])
    .filter((m) => ugIsArceus(m) && !!m.shiny === !!mon.shiny)
    .map((m) => [m.uid, m.id, m.level, m.rank, m.xp, m.taste, m.sb, m.ban]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  function ugUnavailable(st, mon) {
    if (!mon || st.used[mon.uid]) return true;
    const G = NS.Game;
    try {
      if (G.can(mon, 'region', 'sinnoh')) return true;
      if (mon.lent) return !!(NS.FriendLend?.lock?.(mon) || NS.FriendLend?.hereLock?.('sinnoh'));
    } catch { return true; }
    if (!ugIsArceus(mon)) return false;
    const active = (st.slots || []).flatMap((slot) => slot.mons || []);
    const same = (other) => ugIsArceus(other) && !!other.shiny === !!mon.shiny;
    return active.some(same) || Object.keys(st.used).some((uid) => {
      let other; try { other = G.getMon(uid); } catch {}
      return same(other || active.find((m) => m.uid === uid));
    });
  }
  const ugBand = (floor) => { let band = 0; UGC().LOOT.BANDS.forEach((from, i) => { if (floor >= from) band = i; }); return band; };
  // The Supreme Geode (the Mega Geode before v0.6.2) drops only while Mega Evolution is open in the game (Mega.open, a pure getter)
  const ugMegaOpen = () => { try { return !!NS.Mega?.open?.(); } catch { return false; } };
  // The gems the next n geodes of a tier bring (game v0.6.x), as the game's Underground.openGeode draws them, read only.
  // The count of that tier opened (S.under.opened) fixes each: fixedRoll('geode'+tier, count, t) under GEODE_UP[t] takes
  // it a tier up from t (up to legendary), then slot 9 picks among that tier's gems of the species you own
  // (Underground.gemKinds, the tier below when it has none: a catch of a new type can change them). A Supreme one gives a
  // Mega Stone besides while Mega Evolution is open and Kalos is done: under its chance (slot 20) one of those not
  // found both ways (slot 21; those the geodes before give count as found), the shiny one when the normal one is found,
  // else by slot 22 under Mega.SHINY_FIRST. The chance is MEGA_STONES.RATE, which since v0.6.252 goes up by PITY.STEP
  // for each Supreme geode from the PITY.FROM-th in a row without a stone (pityChance), up to 1: the save keeps that run
  // (S.under.stoneDry, back to 0 at a stone); with none yet the game starts it at the Supreme ones opened before while
  // no stone of MEGA_STONES.KEYS is found either way, else at 0. Each { key: the gem's (type:tier), tier, stone: { key,
  // shiny } or null }.
  function ugGeodeNext(tier, n) {
    const G = NS.Game, U = NS.Underground, C = UGC();
    if (!C || typeof G.fixedRoll !== 'function' || typeof U?.gemKinds !== 'function') return [];
    const kinds = U.gemKinds() || [], up = C.GEODE_UP || [], from = Math.max(0, Math.floor(+G.S.under?.opened?.[tier] || 0));
    const M = NS.Mega, S = C.MEGA_STONES, got = new Set(), out = [];
    const stones = tier === 4 && !!S && !!M?.byKey && ugMegaOpen() && !!G.regionDone?.('kalos');
    const kept = G.S.under?.stoneDry;
    let dry = !stones ? 0 : Number.isFinite(kept) ? kept : (S.KEYS || []).some((k) => M.found(k, false) || M.found(k, true)) ? 0 : from;
    const has = (k, shiny) => got.has(`${k}:${shiny}`) || !!M.found(k, shiny);
    for (let i = 0; i < n; i++) {
      const roll = (s) => G.fixedRoll('geode' + tier, from + i, s);
      let q = tier;
      while (q < 3 && roll(q) < (+up[q] || 0)) q++;
      while (q > 0 && !kinds[q]?.length) q--;
      if (!kinds[q]?.length) break;
      const g = { key: kinds[q][Math.floor(roll(9) * kinds[q].length)], tier: q, stone: null };
      const left = stones ? (S.KEYS || []).filter((k) => M.byKey[k] && !(has(k, false) && has(k, true))) : [];
      if (left.length && roll(20) >= pityChance(S.RATE, dry, S.PITY.FROM, S.PITY.STEP)) dry++;
      else if (left.length) {
        dry = 0;
        const k = left[Math.min(left.length - 1, Math.floor(roll(21) * left.length))];
        g.stone = { key: k, shiny: has(k, false) ? true : has(k, true) ? false : roll(22) < M.SHINY_FIRST };
        got.add(`${k}:${g.stone.shiny}`);
      }
      out.push(g);
    }
    return out;
  }
  // What a start floor multiplies the loot by: its bonus times the game's LOOT_MULT
  const ugBonus = (start) => (+UGC().START_BONUS?.[start] || 1) * (+UGC().LOOT_MULT || 1);
  // S.under as the game reads it today: on a new day (midnight in Paris) the count and who went start over, which the
  // game writes only on its next look
  function ugState() {
    const C = UGC(), G = NS.Game, U = G?.S?.under;
    if (!C || !U || typeof U !== 'object' || Array.isArray(U)) return null;
    let day;
    try { day = NS.Underground.dayKey(G.time()); } catch { return null; }
    const fresh = U.day !== day, extra = Math.min(Math.max(0, Math.floor(+U.extra || 0)), C.SLOT_BUY.length);
    const slots = Array.isArray(U.slots) ? U.slots.filter((s) => s && typeof s === 'object') : [];
    const perDay = C.PER_BOUGHT.reduce((sum, x, i) => sum + (i < extra ? x : 0), C.PER_DAY), sent = fresh ? 0 : Math.max(0, +U.sent || 0);
    return {
      C, U, day, slots, perDay, sent, left: Math.max(0, perDay - sent), used: fresh ? {} : U.used || {},
      best: +U.best || 0, top: +U.top || 0, deepest: Math.max(+U.top || 0, +U.best || 0), miles: U.miles || {},
      bayCount: Math.max(C.SLOTS + extra, slots.length, ...slots.map((s) => (Number.isInteger(s.bay) ? s.bay : -1) + 1)),
    };
  }
  // Whether the next expeditions are known before they leave: the game seeds them itself (serverRolls), the k-th to
  // leave from now with the number S.under.n + k, as send reads it (0 unless a whole number)
  const ugSeeded = () => !serverRolls();
  const ugSeedNext = (st) => (Number.isInteger(st.U.n) && st.U.n >= 0 ? st.U.n : 0);
  const ugStarts = (st) => [1, ...(st.C.START_FLOORS || []).filter((f) => (st.deepest ?? Math.max(st.best || 0, st.top || 0)) >= f)];
  const ugTheme = (key) => UGC().THEMES.find((x) => x.key === key) || null;
  // Each bay with its expedition and the tunnel its next one gets when that is known: the game draws again a free bay's
  // tunnel that a busy bay, or a free one before it, already shows
  function ugBays(st) {
    const next = st.U.next || {}, at = (b) => st.slots.find((s) => s.bay === b) || null, shown = (b) => at(b)?.theme || next[b] || null;
    const all = Array.from({ length: st.bayCount }, (_, b) => b);
    return all.map((b) => {
      const slot = at(b), key = ugTheme(next[b]) ? next[b] : null;
      const redraw = !slot && key != null && all.some((m) => m !== b && shown(m) === key && (at(m) || m < b));
      let prog = null;
      if (slot?.res) { try { prog = NS.Underground.progress(slot); } catch {} }
      return { bay: b, slot, prog, next: redraw ? null : key };
    });
  }
  // What the game's loot draws from now, as Underground's own pool: items of opened regions, fossils (a region's after
  // its League only once its family is in your Pokédex), plates while Arceus is out and not had yet, the Supreme Geode
  // while Mega Evolution is open
  function ugLootPool() {
    const G = NS.Game, L = UGC().LOOT, S = G.S, U = S.under || {};
    const regionOk = (reg) => { try { return !!NS.STORY.regionUnlocked(reg, S.adv); } catch { return false; } };
    const itemOk = (id) => {
      if (id.endsWith('-stone') && !/^(fire|water|thunder|leaf|moon)-/.test(id)) return regionOk(id === 'sun-stone' ? 'johto' : 'sinnoh');
      const evos = Object.values(NS.EVOLUTIONS || {}).flatMap((list) => list.filter((e) => e.item === id));
      return !evos.length || evos.some((e) => regionOk(G.regionOfDex(e.to)));
    };
    const fam = (id) => G.famIds(id).some((m) => S.dex?.[m]);
    const fossils = Object.entries(L.FOSSILS).filter(([reg]) => regionOk(reg))
      .flatMap(([reg, list]) => list.filter(([id]) => !L.FOSSIL_AFTER?.includes(reg) || fam(id)).map(([id, lv]) => ({ id, lv, reg })));
    let arceus = false;
    try { arceus = !!NS.Underground.arceusOut(); } catch {}
    const mega = ugMegaOpen();
    const items = L.ITEMS.map((x) => ({ ...x, of: x.kind === 'item' ? (x.of || [x.id]).filter(itemOk) : x.kind === 'fossil' ? fossils : null }))
      .filter((x) => (!x.of || x.of.length) && (x.kind !== 'plate' || arceus) && (x.tier !== 4 || mega));
    const pending = new Set((Array.isArray(U.slots) ? U.slots : []).flatMap((s) => (s?.res?.loot || []).flat()).filter((x) => x?.k === 'plate').map((x) => x.type));
    const plates = Object.keys(L.PLATES).filter((p) => !U.plates?.[p] && !G.owns(NS.FORMS?.plateForm(p)) && !pending.has(p));
    return { items, plates };
  }
  // What a geode counts for: the shard price of the gem it opens into, a tier higher by chance as the game rolls it. A
  // plate the game already gave turns into its geode, so it counts as that geode. A Supreme Geode opens into a Supreme
  // Gem (an Opal before v0.6.2), worth its GEM_PRICE, though the counter no longer offers one since v0.6.21.
  function ugGeodeW() {
    const c = ugScoreCfg();
    return Array.isArray(c.geode) && c.geode.length === 5 ? c.geode.map((v) => Number(v) || 0) : UG_SCORE_DEFAULT.geode.slice();
  }
  // An item's price in the game (sell value, else Exp. Candy or shop price), only to show the dearest loot first
  const ugItemPrice = (id) => { const C = NS.CONFIG; return +C.SELL?.VALUE?.[id] || +C.EXP_CANDIES?.[id]?.price || +(C.SHOP || []).find((x) => x.id === id && x.price > 0)?.price || 0; };
  // The loot each floor brings on average from a start floor, by the game's own odds, added up by floor: geodes by
  // tier, their worth (ugGeodeW) and the legendary and Mega ones. Each roll draws once, and again by the loot multiplier's
  // chance (the game checks it before every pass: 1 + (multiplier − 1) draws on average); a plate, while one is left to
  // find, comes with a geode of its band, so it counts as one. Cached a minute (what the game can give follows the save
  // slowly).
  let ugCache = { stamp: '', map: new Map() };
  function ugExpect(start) {
    const U = NS.Game.S.under || {}, stamp = [Math.floor(Date.now() / 60000), ADV()?.unlocked, (U.slots || []).length, Object.keys(U.plates || {}).length, ugMegaOpen(), ugScoreSig()].join('|');
    if (ugCache.stamp !== stamp) ugCache = { stamp, map: new Map() };
    if (ugCache.map.has(start)) return ugCache.map.get(start);
    const C = UGC(), L = C.LOOT, { items, plates } = ugLootPool(), W = ugGeodeW(), passes = 1 + Math.min(1, Math.max(0, ugBonus(start) - 1));
    const sum = [0, 0, 0, 0, 0], tiers = [], geodes = [], legend = [];
    let worth = 0, best = 0;
    const roll = (band, guard, count) => {
      const weight = (x) => ugLootWeight(x, band, guard);
      const pool = items.filter((x) => weight(x) > 0 && (!guard || x.guard)), all = pool.reduce((s, x) => s + weight(x), 0);
      if (!all) return;
      const geo = pool.filter((x) => x.kind === 'geode'), geoAll = geo.reduce((s, x) => s + weight(x), 0);
      const plate = plates.length ? pool.filter((x) => x.kind === 'plate').reduce((s, x) => s + weight(x), 0) / all : 0;
      for (const x of geo) {
        const p = count * passes * (weight(x) / all + (geoAll ? (plate * weight(x)) / geoAll : 0));
        sum[x.tier] += p; worth += p * (W[x.tier] || 0); if (x.tier >= 3) best += p;
      }
    };
    for (let f = 1; f <= (+C.FLOORS || 1000); f++) {
      if (f >= start) {
        const band = ugBand(f);
        roll(band, false, L.WALL_ROLLS);
        if (C.GUARD_EVERY && f % C.GUARD_EVERY === 0) roll(band, true, L.GUARD_ROLLS);
      }
      tiers.push([...sum]); geodes.push(worth); legend.push(best);
    }
    const e = { start, tiers, geodes, legend };
    ugCache.map.set(start, e);
    return e;
  }
  // What a run to a floor brings, on average: its legendary and Supreme geodes, the worth of all its geodes (ugGeodeW) and
  // the floors it clears
  function ugGain(start, floors) {
    if (floors < start) return { legend: 0, geodes: 0, floors: 0 };
    const e = ugExpect(start), i = Math.min(floors, e.legend.length) - 1;
    return { legend: e.legend[i], geodes: e.geodes[i], floors: floors - start + 1 };
  }
  // What a run brings, as one number for a team's start floor and the bays' plan alike: its geodes' worth (ugGeodeW),
  // each legendary or Supreme geode counting UG_LEGEND shards more, as they come first, then (below any geode) the floors
  // it clears, as the rest of the loot comes with depth. So a deep start clearing a few floors, a hair more legendary
  // geodes for far fewer geodes in all, gives way to a shallower one clearing many more.
  const UG_LEGEND = 0, UG_GEODE = 1e4;
  const ugValue = (g) => { const c = ugScoreCfg(); return g.geodes + g.legend * UG_LEGEND + (+c.floor || 0) * g.floors; };
  // What a run on its own seed brings, in ugValue's terms, from its own loot: the geodes of the floors it clears (a plate
  // counting as a geode of its tier, as on average; a Supreme one only while Mega Evolution is open) and those floors;
  // with its floors and the whole of that loot (ugTally), to show
  function ugRun(r, floors, start) {
    const sum = ugTally(Array.isArray(r?.loot) ? r.loot : [], floors), W = ugGeodeW(), g = [...sum.geodes];
    for (const p of sum.plates) if (Number.isInteger(p?.t) && p.t >= 0 && p.t < g.length) g[p.t]++;
    if (!ugMegaOpen()) g[4] = 0;
    const gain = floors < start ? { legend: 0, geodes: 0, floors: 0 } : { legend: g[3] + g[4], geodes: g.reduce((s, k, t) => s + k * (W[t] || 0), 0), floors: floors - start + 1 };
    return { floors, value: ugValue(gain), sum };
  }
  // An expedition's loot (ugTally) as the game pays it: with a friend's Pokémon along, that friend's share more money,
  // shards and items (s.fb, up to a half as collecting checks it), each amount the likeliest, as the part of a piece left
  // over is drawn on collecting
  function ugPaid(s, sum) {
    if (!(s.fb > 0 && s.fb <= 0.5)) return sum;
    const more = (n) => Math.round(n * (1 + s.fb));
    return { ...sum, money: more(sum.money), shards: more(sum.shards), items: Object.fromEntries(Object.entries(sum.items).map(([id, n]) => [id, more(n)])) };
  }
  // The loot of floors from..to added up as the game pays it out
  function ugTally(floors, to) {
    const sum = { money: 0, shards: 0, items: {}, geodes: [0, 0, 0, 0, 0], fossils: [], plates: [] };
    for (const list of floors.slice(0, Math.max(0, to))) {
      for (const x of list) {
        if (x.k === 'money') sum.money += x.n;
        else if (x.k === 'shards') sum.shards += x.n;
        else if (x.k === 'item') sum.items[x.id] = (sum.items[x.id] || 0) + 1;
        else if (x.k === 'geode') sum.geodes[x.t]++;
        else if (x.k === 'fossil') sum.fossils.push(x.id);
        else if (x.k === 'plate') sum.plates.push(x);
      }
    }
    return sum;
  }
  // Who is on a Candy Factory run now, by uid, read from the save as Underground.inCandy reads it (CandyRun.run() may
  // write it): the game keeps them from going
  const ugCandy = () => new Set((Array.isArray(NS.Game.S.candy?.run?.mons) ? NS.Game.S.candy.run.mons : []).map((m) => m?.src));
  // Who can go, as Underground.why has it: in your PC, party and buddy included, allowed in Sinnoh while the regions are
  // apart, and not gone yet today; those on a Candy Factory run too, which the game keeps from going till it ends, as
  // they will go then (the teams show them faded: ugOut). With their stats now and the sum of them, and how their types
  // fare in each tunnel (ugFit), which pick who goes alone first there.
  // v4.4：好友借出的宝可梦虚拟池——FriendLend.offers()（今日可借未锁定）、S.fl.copies、带 lent 标记的精灵、Raids.lentOf()
  let ugLentMemo = { at: 0, list: [] };
  function ugLentPool() {
    const G = NS.Game;
    if (Date.now() - ugLentMemo.at < 1500) return ugLentMemo.list;
    const out = [], seen = new Set();
    const add = (m) => {
      if (!m || m.uid == null) return;
      const k = String(m.uid);
      if (seen.has(k)) return;
      seen.add(k);
      out.push(m.lent ? m : Object.assign({}, m, { lent: { from: m.from } }));
    };
    // FriendLend.offers() 要在游戏自己的沙盒副本里读（和战斗模块同一做法：getter 会在副本上补记录，直接读实时存档可能报错或被清空）
    let offers = [];
    try {
      if (NS.FriendLend && typeof NS.FriendLend.offers === 'function' && G && typeof G.sandbox === 'function') {
        offers = G.sandbox(JSON.parse(JSON.stringify(G.S)), () => {
          const FL = NS.FriendLend, out = [];
          if (!FL || typeof FL.offers !== 'function') return out;
          for (const m of FL.offers() || []) {
            if (!m || m.uid == null) continue;
            let locked = false;
            try { locked = !!(FL.lock && FL.lock(m)); } catch {}
            if (locked) continue;
            try { out.push({ ...m, lent: m.lent ? { ...m.lent } : { from: m.from } }); } catch {}
          }
          return out;
        }) || [];
      }
    } catch {}
    if (!offers.length) {
      try {
        const FL = NS.FriendLend;
        if (FL && typeof FL.offers === 'function') for (const m of FL.offers() || []) {
          let locked = false; try { locked = !!(FL.lock && FL.lock(m)); } catch {}
          if (!locked) offers.push(m);
        }
      } catch {}
    }
    for (const m of offers) add(m);
    try { for (const m of Object.values(G?.S?.fl?.copies || {})) add(m); } catch {}
    try { for (const m of G?.S?.mons || []) if (m && m.lent) add(m); } catch {}
    try {
      for (const reg of ['sinnoh', 'kanto', 'johto', 'hoenn', 'unova', 'kalos']) {
        const uids = NS.Raids?.lentOf?.(reg);
        if (!Array.isArray(uids)) continue;
        for (const u of uids) { let m = null; try { m = G.getMon(u); } catch {} if (m) add(m); }
      }
    } catch {}
    ugLentMemo = { at: Date.now(), list: out };
    return out;
  }
  // 估算能力值（好友借出的精灵 statsOf 可能不可用）：种族值按等级折算 × 性格加成 × 等阶加成，不计闪光加成
  function ugEstStats(G, mon) {
    const C = NS.CONFIG || {}, D = G.DEX?.[mon.id] || {};
    const keys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    const raw = D.stats || D.baseStats || D.base || {};
    const base = Array.isArray(raw) ? raw : keys.map((k) => +(raw[k] ?? raw[k.toUpperCase()] ?? 0) || 0);
    const lv = Math.max(1, Math.min(+C.MAX_LEVEL || 100, +mon.level || 100));
    let rank = 0;
    try { const r = G.rankOf?.(mon); rank = r != null ? +r || 0 : +(mon.rank) || 0; } catch { rank = +(mon.rank) || 0; }
    rank = Math.max(0, Math.min(9, Math.floor(rank)));
    const rankMult = Math.pow(+(C.UNDERGROUND?.RANK_STAT || 1.15), rank);
    const up = mon.taste?.up || {}, dn = mon.taste?.h || null;
    const eff = (n) => { try { return NS.TASTES && typeof NS.TASTES.eff === 'function' ? NS.TASTES.eff(n) : (+n || 0); } catch { return +n || 0; } };
    const dis = +(C.TASTES?.DIS0 || 0.1);
    const stats = {};
    keys.forEach((k, i) => {
      const b = +base[i] || 80;
      let v = Math.floor((2 * b * lv) / 100) + 5 + (k === 'hp' ? lv + 10 : 0);
      if (k !== 'hp') {
        if (dn === k) v *= 1 - dis;
        const u = eff(up[k]);
        if (u > 0) v *= 1 + u;
      }
      stats[k] = Math.max(1, Math.round(v * rankMult));
    });
    return stats;
  }
  function ugPool(st) {
    const G = NS.Game, out = [], themes = st.C.THEMES.map((x) => x.key), seen = new Set();
    // v4.3：候选池包含好友借出的宝可梦（S.fl.copies，带 lent 标记）
    const add = (mon, fromCopies) => {
      if (!mon?.uid || seen.has(String(mon.uid)) || ugUnavailable(st, mon)) return;
      const lent = !!(fromCopies || mon.lent);

      seen.add(String(mon.uid));
      let stats = {};
      try { stats = G.statsOf(mon) || {}; } catch {}
      if (!Object.values(stats).some((v) => +v > 0)) stats = ugEstStats(G, mon);
      const power = Object.values(stats).reduce((s, v) => s + (+v || 0), 0);
      out.push({ mon, stats, power, lent, fit: Object.fromEntries(themes.map((th) => [th, ugFit(mon, th)])) });
    };
    try { for (const mon of ugLentPool()) add(mon, true); } catch {}
    for (const mon of G.S.mons || []) add(mon, false);
    return out;
  }
  // Of some Pokémon, those worth a try: none that another of its kind the game's team picker keeps it from going with
  // (Game.holdsOne, a shiny one and a plain one counting apart) beats or matches in level and in every stat, as it goes
  // no deeper in its place, and a copy the simulation cannot tell apart would only be played for nothing. Of two alike,
  // the shiny one, else the one with more experience, else the first.
  const UG_STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const ugRankOfMon = (m) => { try { const r = NS.Game.rankOf?.(m); if (r != null) return Math.max(0, Math.floor(+r) || 0); } catch {} return Math.max(0, Math.floor(+(m?.rank) || 0)); };
  // 同种同阶时优先保留好友借出的那一只
  const ugCovers = (q, p) => {
    if (!q?.mon || !p?.mon || q.mon.id !== p.mon.id) return false;
    const ql = !!q.mon.lent, pl = !!p.mon.lent;
    if (ql !== pl) return ql && ugRankOfMon(q.mon) === ugRankOfMon(p.mon) && !!NS.Game.holdsOne([q.mon.uid], p.mon);
    return (+q.mon.level || 0) >= (+p.mon.level || 0) && UG_STATS.every((k) => (+q.stats[k] || 0) >= (+p.stats[k] || 0)) && !!NS.Game.holdsOne([q.mon.uid], p.mon);
  };
  const ugAhead = (q, p, j, i) => (!!q.mon.lent !== !!p.mon.lent ? !!q.mon.lent : !!q.mon.shiny !== !!p.mon.shiny ? !!q.mon.shiny : (+q.mon.xp || 0) > (+p.mon.xp || 0) || ((+q.mon.xp || 0) === (+p.mon.xp || 0) && j < i));
  const ugField = (list) => list.filter((p, i) => !list.some((q, j) => j !== i && ugCovers(q, p) && (!ugCovers(p, q) || ugAhead(q, p, j, i))));
  // How a Pokémon's types fare in a tunnel by the game's type chart: the wild Pokémon and guards there all share one of
  // the tunnel's types, and each side attacks with its best move, its own types getting a bonus. So: the best of its
  // types against the tunnel's, over what the tunnel's types do to it; 1 when either side's types are unknown.
  function ugFit(mon, th) {
    const chart = NS.TYPE_CHART || {}, mine = NS.Game.DEX?.[mon.id]?.types || [], theirs = ugTheme(th)?.types || [];
    if (!mine.length || !theirs.length) return 1;
    const eff = (a, d) => chart[a]?.[d] ?? 1;
    const hit = theirs.reduce((sum, d) => sum + Math.max(...mine.map((a) => eff(a, d))), 0) / theirs.length;
    const take = theirs.reduce((sum, a) => sum + mine.reduce((p, d) => p * eff(a, d), 1), 0) / theirs.length;
    return (hit + 0.5) / (take + 0.5);
  }
  // ---- A tunnel's team: the three going deepest there ----
  // Found by the game's own simulate, in the game's sandbox, which saves nothing. How deep three go together is no sum
  // of how deep each goes alone (alone, nearly all fall to the same guard): it turns on how their types meet the
  // tunnel's foes and on each run's dice, so threes are played, never guessed. Each is played on the same UG_NUMS sample
  // runs (ugSeeds), so how deep a team gets is an estimate. The candidates are the UG_CANDS strongest by stats and the
  // UG_CANDS strongest by stats and types (ugFit) of those with UG_FLOOR of the strongest one's stats at least (a weaker
  // one, however its types fare, goes down far sooner), less those not worth a try (ugField). A search starts from the
  // threes already played that those Pokémon can make and the UG_SEEDS threes of the candidates strongest by either
  // measure: the UG_KEEP deepest of them on the first sample go on the others too, and the deepest on average is where
  // it starts. Then, up to UG_ROUNDS times, each place of that three takes each other candidate the game lets go with
  // the two left (ugCanGo); the UG_KEEP deepest of those on the first sample go on the others too, and the deepest on
  // average takes over when it gets deeper by more than UG_STEP (a smaller step is well within one run's swing, and each
  // step plays a new set of threes). The UG_FINAL deepest threes on those runs then go on as many runs again, and the
  // deeper half of them on as many more; the deepest on average is the team: one run swings by 20 floors and more
  // (strong threes at Rank V: 15 to 30 from one run to the next), so of threes close on UG_NUMS runs, the one ahead is
  // often behind on more. The bays' plan (ugPlanBays) searches the same way among the Pokémon its other bays leave.
  // Each team then starts from the floor you have opened that brings the most on average: each is played on the first
  // sample run, and the UG_TRY bringing the most there on the search's others too, by what each brings (ugValue). From
  // there it plays all UG_SURE. A team's Pokémon go strongest first: the order hardly matters, as they fight one at a
  // time. On a known seed (ugSeeded) each run is exact: a bay's search plays its threes on its own seed alone, by what
  // each run brings (ugRun), taking any gain, for up to UG_XROUNDS rounds, all from the first floor; its team then plays
  // each start floor you have opened, as do the UG_ALTS threes after it (how deep a team gets from a deeper start turns
  // on the team: the floors there and who it meets), and the best of those plays each order it can go in from its best
  // start (who leads each fight changes the run).
  const UG_CANDS = 10, UG_FLOOR = 0.6, UG_SEEDS = 12, UG_KEEP = 3, UG_ROUNDS = 3, UG_STEP = 0.01, UG_XROUNDS = 4;
  const UG_NUMS = 3, UG_FINAL = 4, UG_TRY = 2, UG_SURE = 12, UG_ALTS = 3;
  // The simulations a search takes, about, and with a team's start floor, for the progress bar
  const UG_PICK = UG_SEEDS + 3 * UG_KEEP * (UG_NUMS - 1) + 2 * 3 * UG_CANDS + (UG_FINAL + UG_FINAL / 2) * UG_NUMS;
  const ugOne = (starts) => UG_PICK + starts.length - 1 + UG_TRY * (UG_NUMS - 1) + UG_SURE - UG_NUMS;
  const ugOneX = (starts) => UG_SEEDS + UG_XROUNDS * 3 * UG_CANDS + (1 + UG_ALTS) * starts.length + 5;
  let ugBest = null, ugJob = null;
  // The sample runs a team is played on: UG_SURE seeds of the panel's own for the game day, a search's first UG_NUMS.
  // While the server seeds expeditions the numbers ahead are no better (a seed is its secret, drawn as one leaves), and
  // these stay the same all day, so the floors played carry over from one working out to the next (ugMemo).
  const ugSeeds = (day) => Array.from({ length: UG_SURE }, (_, k) => `cc.${day}.${k}`);
  // A team's floors in a tunnel from a start floor on a sample run, whatever order its Pokémon go in (the game's
  // simulate gets as deep in any), kept for the game day by what sets them: each one's species, level and rank. On a
  // known seed a run goes by its order too, and is kept for one working out (what it brings follows the save).
  let ugMemo = { day: null, map: new Map() };
  const ugMemoOf = (day) => (ugMemo.day === day ? ugMemo.map : (ugMemo = { day, map: new Map() }).map);
  // Each simulation starts on a task of its own, which lets the page draw in between (a timer would be held back a few
  // ms each once timers nest, one set from another's callback, as they would from one simulation into the next). That
  // task waits behind the page's own work where the browser can tell (scheduler.postTask at background priority), else
  // it is a message to the page. A run plays in one go (ugPlay: the port's whole, a few ms; the game's between its
  // pauses, up to 400 steps, a tenth of a second and more), so while you are using the page (your input within UG_BUSY
  // ms) the search rests between simulations as long as the last one took, at most UG_REST ms: the page then has about
  // half the time to itself.
  const UG_BUSY = 1500, UG_REST = 400;
  let ugInputAt = 0;
  for (const k of ['pointerdown', 'keydown', 'wheel', 'touchstart']) document.addEventListener(k, (e) => { if (e.isTrusted) ugInputAt = Date.now(); }, { capture: true, passive: true });
  const ugTask = () => (globalThis.scheduler?.postTask ? globalThis.scheduler.postTask(() => {}, { priority: 'background' })
    : new Promise((resolve) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); resolve(); }; ch.port2.postMessage(null); }));
  // A run of the Underground's simulate: the battle port's (btEngine().ugSim) while there is one, else the game's. The
  // port is held to the game's as it goes: the first UG_ENG_FIRST runs of a page, and one in UG_ENG_EVERY after, are
  // played both ways and the game's run taken; a run the two tell apart on (any of its figures), or one the port fails
  // on, turns the port off for the Underground for the page. One with a speed tie drawn on in a turn order tells
  // nothing, as in btTrial. eng: what the runs of one search share.
  const UG_ENG_FIRST = 8, UG_ENG_EVERY = 50;
  let ugEngOn = true, ugEngRuns = 0;
  async function ugPlay(team, theme, start, n, eng = {}) {
    if (team.some(ugIsArceus)) return NS.Underground.simulate(team, theme, start, n);
    const sim = ugEngOn ? btEngine()?.ugSim : null;
    if (!sim) return NS.Underground.simulate(team, theme, start, n);
    const k = ugEngRuns++;
    let r = null, tied = 0;
    try { r = sim(team, theme, start, n, eng); tied = eng.ties; } catch (e) { ugEngOn = false; fault('port expedition', e); }
    if (r && k >= UG_ENG_FIRST && k % UG_ENG_EVERY) return r;
    const game = await NS.Underground.simulate(team, theme, start, n);
    if (r && !tied && JSON.stringify(r) !== JSON.stringify(game)) { ugEngOn = false; fault('port expedition', 'ended apart from the game'); }
    return game;
  }
  // What sets how a Pokémon does on a run, for the runs kept: its species, level and rank, its stats as the game works
  // them out (its tastes and all, whatever zone you are in: a zone caps them) and the moves set aside
  const ugMonKey = (m) => { let s = ''; try { s = Object.values(NS.Game.statsOf(m, true) || {}).join('/'); } catch {} return `${m.uid}:${m.id}:${m.level}:${m.rank || 0}:${s}:${(m.ban || []).join('/')}:${ugArceusFormsKey(m)}`; };
  async function ugSim(team, themeKey, start, n, job) {
    const ids = team.map(ugMonKey);
    const key = `${(job.exact ? ids : ids.sort()).join(',')}|${themeKey}|${start}|${n}`, memo = (job.memo ||= new Map());
    if (memo.has(key)) return memo.get(key);
    const rest = Date.now() - ugInputAt < UG_BUSY ? Math.min(UG_REST, job.last || 0) : 0;
    if (rest) await new Promise((resolve) => setTimeout(resolve, rest));
    await ugTask();
    await simWait(job);
    if (job.stop) throw new Error('stopped');
    const at = Date.now();
    let r = null;
    try { r = await ugPlay(team, NS.Underground.themeOf(themeKey), start, n, (job.eng ||= {})); } catch (e) { fault('expedition', e); }
    job.last = Date.now() - at;
    job.done++;
    const floors = Math.max(0, Math.floor(+r?.floors || 0)), out = job.exact ? ugRun(r, floors, start) : floors;
    memo.set(key, out);
    return out;
  }
  const ugMean = (list) => list.reduce((sum, v) => sum + v, 0) / Math.max(1, list.length);
  // A three's run on a number from a start floor (known seeds), by the odds of the tunnels it may go to ([key, chance]
  // each): what it brings, its floors and its geodes by tier, each on those odds; its loot when the
  // tunnel is known (sum), and the most floors it gets in any (top)
  async function ugOn(mons, odds, start, n, job) {
    const rs = [];
    for (const [th] of odds) rs.push(await ugSim(mons, th, start, n, job));
    const w = (f) => odds.reduce((s, [, p], i) => s + p * f(rs[i]), 0);
    return { value: w((r) => r.value), floors: w((r) => r.floors), geodes: [0, 1, 2, 3, 4].map((t) => w((r) => r.sum.geodes[t])), sum: rs.length === 1 ? rs[0].sum : null, top: Math.max(...rs.map((r) => r.floors)) };
  }
  function ugThrees(list) {
    const out = [];
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) for (let c = b + 1; c < list.length; c++) out.push([list[a], list[b], list[c]]);
    return out;
  }
  // A three in each order it can go in, the given one first
  const ugOrders = (list) => (list.length < 2 ? [list] : list.flatMap((m, i) => ugOrders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [m, ...rest])));
  // A three the game's team picker lets go together, as Game.holdsOne has it: no two of one Pokémon (a shiny one and a
  // plain one of a kind count apart) and no pair it keeps apart (Reshiram with Kyurem or White Kyurem, Zekrom with
  // Kyurem or Black Kyurem)
  // v4.3：队伍里最多带一只好友借出的宝可梦（一个矿坑一只）
  const ugCanGo = (ps) => ps.every((p, i) => !NS.Game.holdsOne(ps.slice(0, i).map((q) => q.mon.uid), p.mon))
    && ps.filter((p) => p?.mon?.lent).length <= 1
    && ps.filter((p) => ugIsArceus(p?.mon)).length <= 1;
  // th: a tunnel, or on known seeds the odds of those a run may go to ([key, chance] each), a three then counting by what
  // it brings on those odds (ugOn). find: its top searched for at once (the bays' plan), else only on request (the day's).
  async function ugTunnel(th, pool, starts, nums, job, find = true) {
    const odds = Array.isArray(th) ? th : [[th, 1]], key = odds[0][0], exact = !!job.exact, power = (p) => p.power;
    const score = (p) => p.power * odds.reduce((s, [t, w]) => s + w * p.fit[t], 0);
    // On a known seed a three goes strongest first, as Apply puts it in, and counts by what its run brings
    const lead = (ps) => (exact ? [...ps].sort((a, b) => b.power - a.power || (a.mon.uid < b.mon.uid ? -1 : 1)) : ps).map((p) => p.mon);
    // Each three's floors by sample run, by its uids; and the threes searches found, which later searches start from
    const played = new Map(), found = [];
    const three = (ps) => {
      const key = ps.map((p) => p.mon.uid).sort().join('|');
      if (!played.has(key)) played.set(key, { ps, by: new Map() });
      return played.get(key);
    };
    const on = async (x, n) => { if (!x.by.has(n)) x.by.set(n, exact ? (await ugOn(lead(x.ps), odds, 1, n, job)).value : await ugSim(lead(x.ps), key, 1, n, job)); return x.by.get(n); };
    const mean = (x, ns) => ugMean(ns.map((n) => x.by.get(n)));
    // Of some threes, the UG_KEEP deepest on the first of some sample runs, played on the others too: the deepest on
    // average, of two as deep the deeper on the first
    const deepest = async (list, ns) => {
      const few = [...new Set(list)];
      for (const x of few) await on(x, ns[0]);
      few.sort((a, b) => b.by.get(ns[0]) - a.by.get(ns[0])).splice(UG_KEEP);
      for (const x of few) for (const n of ns.slice(1)) await on(x, n);
      return few.sort((a, b) => mean(b, ns) - mean(a, ns) || b.by.get(ns[0]) - a.by.get(ns[0]))[0] || null;
    };
    // The three going deepest on the sample runs among the Pokémon a set of uids leaves
    const look = nums.slice(0, UG_NUMS);
    const pick = async (taken, ns = look) => {
      const free = pool.filter((p) => !ugTakenHas(taken, p.mon)), top = (list, f) => [...list].sort((a, b) => f(b) - f(a) || !!b.mon.shiny - !!a.mon.shiny).slice(0, UG_CANDS);
      const floor = UG_FLOOR * Math.max(0, ...free.map(power)), sum = (f) => (ps) => ps.reduce((s, p) => s + f(p), 0);
      const cands = ugField([...new Set([...top(free, power), ...top(free.filter((p) => p.power >= floor), score)])]);
      // It starts from the threes found before and those already played on the first sample run that these Pokémon
      // make, and the UG_SEEDS new threes of the candidates strongest by either measure
      const seeds = [...new Set([...found, ...played.values()])].filter((x) => x.ps.every((p) => !ugTakenHas(taken, p.mon)) && (found.includes(x) || x.by.has(ns[0])));
      const seen = new Set(seeds), all = ugThrees(cands).filter(ugCanGo);
      const byScore = [...all].sort((a, b) => sum(score)(b) - sum(score)(a)), byPower = [...all].sort((a, b) => sum(power)(b) - sum(power)(a));
      for (let i = 0, fresh = 0; fresh < UG_SEEDS && i < all.length; i++) {
        for (const ps of [byScore[i], byPower[i]]) {
          const x = fresh < UG_SEEDS && three(ps);
          if (x && !seen.has(x)) { seen.add(x); seeds.push(x); fresh++; }
        }
      }
      let cur = await deepest(seeds, ns);
      // Then each place of the deepest takes each other candidate
      for (let r = 0; cur && r < (exact ? UG_XROUNDS : UG_ROUNDS); r++) {
        const next = [];
        for (let i = 0; i < 3; i++) for (const p of cands) {
          if (cur.ps.includes(p)) continue;
          const ps = cur.ps.map((q, j) => (j === i ? p : q));
          if (ugCanGo(ps)) next.push(three(ps));
        }
        const won = await deepest(next, ns);
        if (!won || mean(won, ns) <= mean(cur, ns) * (exact ? 1 : 1 + UG_STEP)) break;
        cur = won;
      }
      // Then the UG_FINAL deepest threes of the Pokémon free on as many sample runs again, and the deeper half of them
      // on as many more
      const close = [...played.values()].filter((x) => x.ps.every((p) => !ugTakenHas(taken, p.mon)) && ns.every((n) => x.by.has(n)))
        .sort((a, b) => mean(b, ns) - mean(a, ns)).slice(0, UG_FINAL);
      const more = nums.slice(0, 2 * UG_NUMS), most = nums.slice(0, 3 * UG_NUMS);
      for (const x of close) for (const n of more) await on(x, n);
      const last = close.sort((a, b) => mean(b, more) - mean(a, more) || mean(b, ns) - mean(a, ns)).slice(0, UG_FINAL / 2);
      for (const x of last) for (const n of most) await on(x, n);
      if (last.length) cur = last.sort((a, b) => mean(b, most) - mean(a, most) || mean(b, more) - mean(a, more))[0];
      if (cur && !found.includes(cur)) found.push(cur);
      // With the runs it was played on, the first ones: its start floor plays the rest; on a known seed with the UG_ALTS
      // threes of the Pokémon free that bring the most after it
      const out = (x) => ({ ps: [...x.ps].sort((a, b) => b.power - a.power), at: nums.filter((n) => x.by.has(n)).map((n) => x.by.get(n)) });
      const alts = exact && cur ? [...played.values()].filter((x) => x !== cur && x.by.has(nums[0]) && x.ps.every((p) => !ugTakenHas(taken, p.mon))).sort((a, b) => b.by.get(nums[0]) - a.by.get(nums[0])).slice(0, UG_ALTS) : [];
      return cur && { ...out(cur), alts: alts.map(out) };
    };
    // A three found, from the start floor you have opened bringing the most on average on the search's runs, then
    // played from there on all of them: each deeper start on the first run, the UG_TRY bringing the most there on the
    // search's others too
    const team = async (x) => {
      const mons = x.ps.map((p) => p.mon), gain = (s, at) => {
        const all = at.map((r) => ugGain(s, r)), mean = (k) => ugMean(all.map((g) => g[k]));
        return { legend: mean('legend'), geodes: mean('geodes'), floors: mean('floors') };
      };
      let best = { start: 1, at: x.at.slice(0, UG_NUMS) };
      best.gain = gain(1, best.at);
      const tried = [];
      for (const s of starts.slice(1)) {
        const r = await ugSim(mons, key, s, look[0], job);
        if (r < s) break;   // it falls on the floor it starts on: deeper starts are no better
        tried.push({ start: s, at: [r], gain: gain(s, [r]) });
      }
      tried.sort((a, b) => ugValue(b.gain) - ugValue(a.gain));
      for (const c of tried.slice(0, UG_TRY)) {
        for (const n of look.slice(1)) c.at.push(await ugSim(mons, key, c.start, n, job));
        c.gain = gain(c.start, c.at);
        if (ugValue(c.gain) > ugValue(best.gain)) best = c;
      }
      const at = best.start === 1 ? [...x.at] : [...best.at];
      for (const n of nums.slice(at.length)) at.push(await ugSim(mons, key, best.start, n, job));
      return { mons, start: best.start, nums, at, floors: Math.round(ugMean(at)), value: ugValue(gain(best.start, at)) };
    };
    // On a known seed: the three, and the others its search found (pick), from each start floor you have opened while
    // it gets past the floor it starts on (in a tunnel it may go to), then the best of those in each other order from
    // its best start; the run bringing the most (ugRun, on the odds) is the team's, in its order, with its geodes by tier
    // and how long it takes on those odds
    const teamExact = async (x) => {
      const n = nums[0];
      let best = null;
      const play = async (mons, s) => { const r = await ugOn(mons, odds, s, n, job); if (!best || r.value > best.r.value) best = { mons, start: s, r }; return r; };
      for (const y of [x, ...(x.alts || [])]) {
        const first = lead(y.ps);
        for (const s of starts) {
          const r = await play(first, s);
          if (s > 1 && r.top < s) break;   // it falls on the floor it starts on: deeper starts are no better
        }
      }
      for (const mons of ugOrders(best.mons).slice(1)) await play(mons, best.start);
      const r = best.r, floors = Math.round(r.floors);
      return { mons: best.mons, start: best.start, nums: [n], at: [floors], floors, value: r.value, sum: r.sum, geodes: r.geodes };
    };
    const settle = exact ? teamExact : team;
    if (!find) return { top: null, pick, team: settle };
    // Its top: of two searches, the second among the Pokémon the first leaves, the three bringing more (ugValue). The
    // first plays its threes on UG_NUMS runs at first, so it may pass over one that brings more on all the sample runs.
    const first = await pick(new Set()), second = first && await pick(new Set(first.ps.map((p) => ugMonUseKey(p.mon))));
    const tops = [];
    for (const x of [first, second].filter(Boolean)) tops.push(await settle(x));
    tops.sort((a, b) => b.value - a.value);
    // With the search itself and the start floor's pick, for the plan's searches among the Pokémon other bays leave
    return { top: tops[0] || null, pick, team: settle };
  }
  // The tunnels the plan's bays go to (ugPlanned), then what to send. A tunnel's search stands alone (its own threes,
  // its own floors in the memo), so the order changes nothing found. On known seeds the plan is the day's (ugDayPlan).
  // keys: each planned Pokémon as it was when the search began, to tell when one has changed since, meanwhile too (ugLive)
  async function ugFindTeams(st, job) {
    const pool = ugPool(st), starts = ugStarts(st), seeded = ugSeeded(), n0 = ugSeedNext(st);
    const out = { day: st.day, ids: st.slots.map(ugSlotId).filter(Boolean), pool: pool.length, plan: null, n: seeded ? n0 : null };
    if (pool.length < 3) return out;
    job.exact = seeded;
    job.memo = seeded ? new Map() : ugMemoOf(st.day);
    const had = new Map(pool.map((p) => [p.mon.uid, ugMonKey(p.mon)]));
    const planned = (plan) => {
      const keys = new Map([...(plan?.steps || []), ...(plan?.later || [])].flatMap((x) => x.mons || []).map((m) => [m.uid, had.get(m.uid)]));
      return Object.assign(out, { plan, keys });
    };
    if (seeded) return planned(await ugDayPlan(st, pool, starts, n0, job));
    const bays = ugPlanned(st).map((b) => ({ bay: b.bay, th: b.next, seed: null, key: b.next }));
    // The simulations, about, for the progress bar: two searches for each tunnel, then the plan's as if one bay kept
    // its tunnel's top (ugPlanBays)
    const keys = [...new Set(bays.map((b) => b.key))], one = ugOne(starts), seeds = ugSeeds(st.day);
    job.total = (2 * keys.length + ugPlanFinds(Math.max(0, bays.length - 1))) * one;
    const searches = new Map();
    for (const key of keys) {
      const from = job.done, b = bays.find((x) => x.key === key);
      searches.set(key, await ugTunnel(b.th, pool, starts, seeds, job));
      job.done = Math.max(job.done, from + 2 * one);
    }
    return planned(await ugPlanBays(bays, searches, job, one));
  }
  // ---- 扩展版：地下通道计算改用多核计算核心（ug-sandbox Web Worker 池） ----
  // v0.6.35：12 种主题一视同仁，按用户勾选的排除主题（excludedThemes）+ 可选通用自动跳过（autoSkip）；
  // 计分按全部掉落的实际价值（不给至尊/传说额外加权），界面仍由工具箱展示。
  const UG_TEN_SCOPE = { scanDepth: 400, excludedThemes: [], autoSkip: false, corePct: 100, excludedUids: [], ten: true, legendPriority: false };
  // ---- 地下页 UI 状态（3 个分页：排班 / 预测搜队 / 收益记录） ----
  const ugUiTabOk = (v) => (['plan', 'search', 'income'].includes(v) ? v : 'plan');
  const ugUiPlanModeOk = (v) => (['ten', 'free', 'recommend'].includes(v) ? v : 'ten');
  let ugMineTab = ugUiTabOk(store.get('ugMineTab', 'plan'));
  let ugPlanMode = ugUiPlanModeOk(store.get('ugPlanMode', 'ten'));
  let ugExcludedThemeList = (() => { const v = store.get('ugExcludedThemes', []); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; })();
  let ugAutoSkipOpt = store.get('ugAutoSkip', false) === true;
  let ugScanDepthOpt = [200, 250, 300, 350, 400].includes(Number(store.get('ugScanDepth', 400))) ? Number(store.get('ugScanDepth', 400)) : 400;
  let ugExcludedUids = (() => { const v = store.get('ugExcludedMons', []); return Array.isArray(v) ? v.map(String) : []; })();
  let ugScenario = 0;
  let ugSearchTrips = [3, 5, 10].includes(Number(store.get('ugSearchTrips', 10))) ? Number(store.get('ugSearchTrips', 10)) : 10;
  let ugSearchPick = null;   // { runN, start }
  let ugSearchTheme = '';
  let ugSearchStart = 1;
  let ugSearchRunN = null;
  let ugSearchRunRes = null, ugSearchRunBusy = false, ugSearchRunErr = '';
  let ugSnap = null, ugSnapAt = 0, ugSnapBusy = false;
  function ugScopeNow(extra = {}) {
    return {
      ...UG_TEN_SCOPE,
      scanDepth: ugScanDepthOpt,
      excludedThemes: ugExcludedThemeList.slice(),
      excludedUids: ugExcludedUids.slice(),
      autoSkip: ugAutoSkipOpt,
      ten: ugPlanMode === 'ten',
      ...extra,
    };
  }
  function ugScopeChanged(msg = '') {
    if (ugJob) ugJob.stop = true;
    if (ugAuto?.on) { ugAuto.on = false; ugAuto.status = T().ugAutoStopped; ugAutoPersist(); }
    ugBest = null;
    ugTenNote = msg;
    ugManualState.clear();
    ugRestoreOff = true;
    ugSnap = null;
    ugSearchRunRes = null;
    ugSearchRunErr = '';
    try { void ugSpiderReq('stop', ugScopeNow(), 3000); } catch {}
    render(true);
  }
  function ugSetTab(k) {
    ugMineTab = ugUiTabOk(k);
    store.set('ugMineTab', ugMineTab);
    if (ugMineTab !== 'plan') { ugSnapAt = 0; void ugLoadSnap(); }
    render(true);
  }
  function ugSetPlanMode(m) {
    const next = ugUiPlanModeOk(m);
    if (next === ugPlanMode) return;
    ugPlanMode = next;
    store.set('ugPlanMode', ugPlanMode);
    if (ugAuto?.on) { ugAuto.on = false; ugAuto.status = T().ugAutoStopped; ugAutoPersist(); }
    ugMineTab = 'plan';
    store.set('ugMineTab', 'plan');
    ugBest = null;
    ugTenNote = '';
    ugSnap = null;
    ugRestoreOff = false;
    ugSearchRunRes = null;
    render(true);
  }
  function ugToggleExcludedTheme(key) {
    if (!key) return;
    const set = new Set(ugExcludedThemeList);
    if (set.has(key)) set.delete(key); else set.add(key);
    ugExcludedThemeList = [...set];
    store.set('ugExcludedThemes', ugExcludedThemeList);
    ugScopeChanged();
  }
  function ugToggleAutoSkip() {
    ugAutoSkipOpt = !ugAutoSkipOpt;
    store.set('ugAutoSkip', ugAutoSkipOpt);
    ugScopeChanged();
  }
  function ugSetScanDepth(depth) {
    const d = Number(depth);
    if (![200, 250, 300, 350, 400].includes(d) || d === ugScanDepthOpt) return;
    ugScanDepthOpt = d;
    store.set('ugScanDepth', d);
    ugScopeChanged();
  }
  function ugToggleExcludedMon(uid) {
    if (!uid) return;
    const set = new Set(ugExcludedUids);
    if (set.has(uid)) set.delete(uid); else set.add(uid);
    ugExcludedUids = [...set];
    store.set('ugExcludedMons', ugExcludedUids);
    ugScopeChanged();
  }
  function ugSetSearchTrips(n) {
    const v = [3, 5, 10].includes(Number(n)) ? Number(n) : 10;
    ugSearchTrips = v;
    store.set('ugSearchTrips', v);
    render(true);
  }
  function ugSetScenario(i) {
    const n = Math.max(0, Number(i) || 0);
    ugScenario = n;
    if (ugBest?.plan) ugBest.plan.scenario = n;
    render(true);
  }
  async function ugClearPlan() {
    try {
      const r = await ugSpiderReq(ugPlanMode === 'ten' ? 'clear-ten' : 'clear-slots', ugScopeNow(), 4000);
      if (r?.error) ugTenNote = r.error;
    } catch {}
    ugBest = null;
    ugSnap = null;
    ugRestoreOff = true;
    ugTenNote = ugTenNote || '已清空保存的方案。';
    render(true);
  }
  async function ugLoadSnap(force = false) {
    if (ugSnapBusy || (!force && ugSnap && Date.now() - ugSnapAt < 4000)) return;
    ugSnapAt = Date.now();
    ugSnapBusy = true;
    try {
      const snap = await ugSpiderReq('status', ugScopeNow(), 8000);
      if (snap && !snap.error) { ugSnap = snap; ugSnapAt = Date.now(); if (tab === 'mine') render(); }
    } catch {} finally { ugSnapBusy = false; }
  }
  async function ugApplyTeamPreset(bay, uids, start) {
    if (!Array.isArray(uids) || uids.length !== 3) return;
    try {
      const r = await ugSpiderReq('apply-preset', { ...ugScopeNow(), bay: Number(bay), options: { uids: uids.slice(), start: Math.max(1, Number(start) || 1) } }, 8000);
      ugTenNote = r?.notice || r?.error || '';
    } catch { ugTenNote = '一键应用失败，请重试。'; }
    render(true);
  }
  function ugClaimAll() {
    const st = ugState();
    if (!st) return;
    const U = NS?.Underground, G = NS?.Game;
    if (!U || typeof U.collect !== 'function') return;
    const done = ugBays(st).filter((b) => b.slot && b.prog?.done).sort((a, b) => (+a.slot.end || 0) - (+b.slot.end || 0));
    let n = 0;
    for (const b of done) {
      const id = b.slot.id;
      try { U.collect(id); } catch {}
      const after = ugState();
      if (after && !after.slots.some((s) => s.id === id)) n++;
    }
    if (n) {
      try { G?.save?.(); } catch {}
      try { ugRecord(); } catch {}
      try { NS.App?.refresh?.(); } catch {}
    }
    ugTenNote = n ? `已按归来顺序领取 ${n} 支队伍。` : '没有可领取的队伍。';
    render(true);
  }
  async function ugApplyLogTeam(themeKey, idx) {
    const st = ugState();
    if (!st || !themeKey) return;
    let entry = null;
    try { entry = NS.Underground.logOf(themeKey)?.t?.[Number(idx)]; } catch {}
    if (!entry) { ugTenNote = '找不到这条主题纪录。'; render(true); return; }
    const ids = [...new Set((entry[3] || []).map((x) => String(x?.[0])))].filter((u) => { try { return !!NS.Game.getMon(u); } catch { return false; } }).slice(0, 3);
    if (ids.length !== 3) { ugTenNote = '这组纪录队伍有成员已不在电脑里，无法套用。'; render(true); return; }
    const free = ugBays(st).find((b) => !b.slot);
    if (!free) { ugTenNote = '没有空闲栏位可套用。'; render(true); return; }
    await ugApplyTeamPreset(free.bay, ids, Math.max(1, Number(entry[1]) || 1));
  }
  async function ugRunSearchRun() {
    if (ugSearchRunBusy) return;
    const st = ugState();
    if (!st) return;
    const snap = ugSnap;
    const themes = UGC().THEMES.map((x) => x.key).filter((k) => !ugExcludedThemeList.includes(k));
    const themeKey = themes.includes(ugSearchTheme) ? ugSearchTheme : (snap?.bays?.find((b) => !b.slot && b.nextKey && themes.includes(b.nextKey))?.nextKey || themes[0] || UGC().THEMES[0]?.key || 'flooded');
    const starts = snap?.starts || ugStarts(st);
    const start = starts.includes(Number(ugSearchStart)) ? Number(ugSearchStart) : (starts[0] || 1);
    const runNRaw = Number(ugSearchRunN);
    const runN = Number.isSafeInteger(runNRaw) && runNRaw >= 0 ? runNRaw : ugSeedNext(st);
    ugSearchRunBusy = true; ugSearchRunErr = ''; ugSearchRunRes = null;
    render(true);
    try {
      const res = await ugSpiderReq('search-run', { ...ugScopeNow({ ten: false }), options: { themeKey, start, runN } }, 180000);
      if (res?.error) { ugSearchRunErr = res.error; ugSearchRunRes = null; }
      else if (res?.ok) { ugSearchRunRes = res; ugSearchTheme = themeKey; ugSearchStart = start; ugSearchRunN = runN; }
      else { ugSearchRunErr = '模拟搜队没有返回结果。'; }
    } catch (e) { ugSearchRunErr = '模拟搜队失败：' + String(e?.message || e); }
    finally { ugSearchRunBusy = false; render(true); }
  }
  let ugTenNote = '', ugTenBusy = false;
  // v4.4：游戏内地下通道「召回」按钮左侧的归来剩余时间（蛛的功能），默认开启
  let ugEtaOn = store.get('ugEta', true) !== false, ugEtaSent = null;
  function ugEtaSync() {
    if (ugEtaSent === ugEtaOn) return;
    ugEtaSent = ugEtaOn;
    try { window.postMessage({ type: 'pcg-eta-toggle', enabled: ugEtaOn }, location.origin); } catch {}
  }
  const ugSpiderPending = new Map();
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin) return;
    const m = e.data;
    if (m && m.type === 'pc-ch:d' && typeof m.id === 'string' && ugSpiderPending.has(m.id)) {
      const cb = ugSpiderPending.get(m.id);
      ugSpiderPending.delete(m.id);
      cb(m.data);
    }
  });
  function ugSpiderReq(op, extra, timeout = 6000) {
    return new Promise((resolve) => {
      const id = 'u-mine-' + Math.random().toString(36).slice(2) + '-' + Date.now();
      const timer = setTimeout(() => { ugSpiderPending.delete(id); resolve({ error: '地下通道计算核心响应超时' }); }, timeout);
      ugSpiderPending.set(id, (data) => { clearTimeout(timer); resolve(data); });
      window.postMessage({ ...extra, type: 'pc-ch:r', id, op, calculation: true }, location.origin);
    });
  }
  // 发起 plan / plan-ten / recommend / search-run 并轮询到计算结束；返回最终快照（停止时 { stopped: true }）
  async function ugSpiderRun(op, job, scope = ugScopeNow()) {
    let snap = await ugSpiderReq(op, scope, 8000);
    if (snap?.error) throw new Error(snap.error);
    if (snap?.notice) ugTenNote = snap.notice;
    while (!job.stop && snap && !snap.error && snap.progress != null) {
      const p = Number(snap.progress);
      if (Number.isFinite(p)) { job.done = Math.max(0, Math.min(99, p)); job.total = 100; }
      if (snap.workers) job.workers = snap.workers;
      await new Promise((r) => setTimeout(r, 250));
      if (job.stop) break;
      snap = await ugSpiderReq('status', scope, 8000);
    }
    if (job.stop) { await ugSpiderReq('stop', scope, 4000); return { stopped: true }; }
    if (!snap || snap.error) throw new Error(snap?.error || '地下通道计算核心未返回结果');
    if (snap.notice) ugTenNote = snap.notice;
    return snap;
  }
  // v4.3 共存：若让路给独立蛛扩展的旧引擎，team 里没有 uid（只有 name/level/rank/shiny），按这些信息在电脑里找回宝可梦
  const ugSpiderMons = (team) => {
    let lent = [];
    try { lent = ugLentPool(); } catch {}
    const pool = [...(NS.Game.S.mons || []), ...lent], used = new Set(), out = [];
    for (const t of team || []) {
      if (!t) continue;
      let m = null;
      if (t.uid != null) { try { m = NS.Game.getMon(t.uid); } catch {} if (!m) m = pool.find((x) => String(x.uid) === String(t.uid)); }
      if (!m) {
        const named = (x) => { let a = ''; try { a = NS.Game.DEX?.[x.id]?.name || ''; } catch {} return t.name === a || t.name === rawName(x.id) || t.name === nameOf(x.id); };
        m = pool.find((x) => !used.has(x.uid) && named(x) && (+x.level || 0) === (+t.level || 0) && (Number(x.rank) || 0) === (+t.rank || 0) && !!x.shiny === !!t.shiny)
          || pool.find((x) => !used.has(x.uid) && named(x) && (+x.level || 0) === (+t.level || 0)) || null;
      }
      if (m) { used.add(m.uid); out.push(m); }
    }
    return out;
  };
  // 把计算核心快照（plans / schedules）转成工具箱的 ugBest
  function ugSpiderPlan(st, snap) {
    const teamMons = ugSpiderMons, isTen = snap.planTen === true;
    const steps = (snap.plans || []).map((p, i) => {
      const th = p.themeKey || (UGC().THEMES.find((x) => ugThemeName(x.key) === p.theme)?.key) || '';
      const mons = teamMons(p.team), start = Math.max(1, Number(p.start) || 1), floors = Math.max(0, Number(p.depth) || 0);
      const seed = Number.isInteger(p.runN) ? p.runN : (isTen ? ugSeedNext(st) + i : null);
      let sum = null;
      try { sum = isTen && th && floors >= start && seed != null ? (ugAheadGeodes(seed, start, floors, th)?.sum || null) : null; } catch {}
      return { bay: Number.isInteger(p.bay) ? p.bay : null, th, k: 0, mons, start, floors, seed, runN: seed,
        tripNum: p.tripNum, verified: !!p.verified, current: !!p.current, spent: !!p.spent, verify: !!p.verify, sum,
        startOptions: Array.isArray(p.startOptions) ? p.startOptions : [], samples: Array.isArray(p.samples) ? p.samples : [] };
    }).filter((x) => x.th && x.mons.length === 3);
    const later = (snap.laterPlans || []).map((h) => {
      const th = h.themeKey || h.odds?.[0]?.[0] || '';
      const mons = teamMons(h.team), start = Math.max(1, Number(h.start) || 1), floors = Math.max(0, Number(h.floors) || 0);
      const seed = Number.isInteger(h.seed) ? h.seed : null;
      let sum = null;
      try { sum = th && floors >= start && seed != null ? (ugAheadGeodes(seed, start, floors, th)?.sum || null) : null; } catch {}
      return { seed, round: h.round || 1, bay: h.bay, odds: h.odds || [[th, 1]], th, mons, start, floors, sum };
    }).filter((x) => x.th && x.mons.length === 3 && x.seed != null);
    const sc = snap.schedules, tenTeams = new Map();
    if (sc?.teams) for (const [k, team] of Object.entries(sc.teams)) tenTeams.set(k, teamMons(team));
    const scenarios = Array.isArray(sc?.scenarios) ? sc.scenarios.map((s) => ({
      ...s, actions: (s.actions || []).map((a) => (a.kind === 'send' ? { ...a, mons: tenTeams.get(a.teamKey) || [] } : a)),
    })) : [];
    const keys = new Map();
    for (const step of [...steps, ...later]) for (const m of step.mons) keys.set(m.uid, ugMonKey(m));
    for (const team of tenTeams.values()) for (const m of team) keys.set(m.uid, ugMonKey(m));
    const pool = Math.max(0, Number((snap.availableMons || []).length));
    const plan = steps.length || scenarios.length ? {
      ten: isTen, steps, later,
      schedules: scenarios.length ? { scenarios } : null,
      autoSkippedDeep: Array.isArray(snap.autoSkippedDeep) ? snap.autoSkippedDeep : [],
      scenario: Math.max(0, Math.min(ugScenario, Math.max(0, scenarios.length - 1))),
    } : null;
    return { day: st.day, ids: st.slots.map(ugSlotId).filter(Boolean), pool, plan, n: isTen && ugSeeded() ? ugSeedNext(st) : null, keys,
      rulesSig: snap.rulesSig || '',
      currentRunN: Number.isInteger(snap.currentRunN) ? snap.currentRunN : ugSeedNext(st) };
  }
  // 保存的推荐队伍是否仍和当前存档对得上：天数、出发序号一致，且当前空闲栏位的矿道主题与计划一致
  function ugTenFresh(best, st) {
    if (!best || !best.plan || best.day !== st.day) return false;
    const n0 = ugSeedNext(st);
    if (best.currentRunN !== n0) return false;
    const bays = ugBays(st), sc = best.plan.ten && best.plan.schedules?.scenarios?.[best.plan.scenario || 0];
    if (!sc) return false;
    // 计划里当前这一趟仍指向一个现在空闲的栏位即可（矿道主题始终按游戏里实际显示的主题展示与应用）
    const first = (sc.actions || []).find((a) => a.kind === 'send' && a.runN === n0);
    if (!first) return false;
    const b = bays.find((x) => x.bay === first.bay);
    return !!b && !b.slot;
  }
  // v4.5：退出游戏/刷新页面后，下次打开时恢复上次算出的推荐队伍（只在结果仍与当前存档一致时显示；
  // 矿道或出发序号已经变了就忽略旧结果并提示重新计算，不再一直保留过期结果）
  let ugRestoreBusy = false, ugRestoreAt = 0, ugRestoreOff = false;
  async function ugRestorePlan() {
    if (ugRestoreOff || ugBest || ugJob || ugRestoreBusy || Date.now() - ugRestoreAt < 4000) return;
    const st = ugState();
    if (!st) return;
    ugRestoreBusy = true; ugRestoreAt = Date.now();
    try {
      const scope = ugScopeNow();
      const snap = await ugSpiderReq('status', scope, 8000);
      if (!ugBest && !ugJob && snap && !snap.error) {
        ugSnap = snap;
        if (snap.planCalculated && snap.day === st.day) {
          const best = ugSpiderPlan(st, snap);
          const fresh = best.plan && (best.plan.ten ? ugTenFresh(best, st) : true);
          if (fresh) { ugBest = best; if (snap.notice) ugTenNote = snap.notice; if (tab === 'mine') render(true); }
          else { ugTenNote = T().ugSavedStale; ugRestoreOff = true; if (tab === 'mine') render(true); }
        } else ugRestoreOff = true;   // 没有当天保存的方案：本次打开不再反复查询
      }
    } catch {}
    finally { ugRestoreBusy = false; }
  }
  // TODO(后续实测): 同一存档快照对拍 plan-ten 与本地 ugDayPlan 的总收益/每趟层数，再评估是否合并顺序枚举与主题概率。
  async function ugFind() {
    const st = ugState();
    if (ugJob || !st || (ugPlanMode !== 'recommend' && !st.left)) return;
    const job = ugJob = { done: 0, total: 100, stop: false };
    const mode = ugPlanMode, scope = ugScopeNow({ ten: mode === 'ten' });
    const op = mode === 'ten' ? 'plan-ten' : mode === 'free' ? 'plan' : 'recommend';
    ugTenNote = '';
    ugSnapAt = 0;
    // The progress bar drawn twice a second while the Underground tab shows
    const beat = setInterval(() => { if (tab === 'mine') render(); }, 400);
    try {
      let core = null, coreOk = false;
      try { core = await ugSpiderRun(op, job, scope); coreOk = true; } catch (e) { if (!job.stop) fault('expedition core', e); }
      if (coreOk) {
        if (core && !core.stopped) {
          ugSnap = core; ugSnapAt = Date.now();
          if (mode !== 'recommend') ugBest = ugSpiderPlan(st, core);
          else ugBest = null;
        }
      }
      else if (!job.stop && mode !== 'recommend') {
        // 计算核心不可用时退回工具箱自己的计划；失败也不清掉已经算出的结果
        try { const fb = await ugFindTeams(st, job); if (fb?.plan || !ugBest?.plan) ugBest = fb; } catch (e2) { fault('expedition plan', e2); }
      }
    } catch (e) { if (!job.stop) { fault('expedition plan', e); if (mode !== 'recommend' && !ugBest?.plan) ugBest = { day: st.day, plan: null, failed: true }; } }
    finally { clearInterval(beat); ugJob = null; render(true); }
  }
  // 核验本趟：矿道抽取变化后按当前实际矿道与出发序号重新计算（直接走全新一次十次排班，结果一定反映当前存档）
  async function ugTenVerify() {
    if (ugJob || ugTenBusy) return;
    await ugFind();
  }
  // v4.4：推荐队伍每趟手工换人 + 重新计算该趟收益（原计划结果保留用于对比）
  const ugManualState = new Map();   // key: `${runN}|${bay}|${th}` -> { uids:[3], res, busy, err }
  const ugManualKeyOf = (a) => `${a.runN}|${a.bay}|${a.th}`;
  function ugManualGet(a) {
    const k = ugManualKeyOf(a);
    if (!ugManualState.has(k)) {
      // 三格任意一格可自由切换为「借出位」：借出位只选好友借出的宝可梦（默认自动遍历最优），
      // 其余两格是「盒子位」，可自由选择电脑盒子里的精灵（默认原计划的精灵）
      const base = (a.mons || []).slice(0, 3);
      ugManualState.set(k, { slot: 2, lent: '__auto__', box: [0, 1, 2].map((i) => String(base[i]?.uid ?? '')), res: null, busy: false, err: '', bestLent: null });
    }
    const stt = ugManualState.get(k);
    ugManualEnsureBox(stt, a);
    return stt;
  }
  // 盒子位（非借出位）必须是电脑里自己的精灵、彼此不重复
  function ugManualEnsureBox(stt, a) {
    let own = [];
    try { own = ugManualPool().filter((m) => m && !m.lent); } catch {}
    const ownIds = new Set(own.map((m) => String(m.uid))), base = (a?.mons || []).slice(0, 3);
    if (!Array.isArray(stt.box)) stt.box = ['', '', ''];
    const chosen = new Set();
    for (const i of [0, 1, 2]) {
      if (i === stt.slot) continue;
      let uid = String(stt.box[i] || '');
      if (!ownIds.has(uid) || chosen.has(uid)) {
        const orig = base[i] && !base[i].lent ? String(base[i].uid) : '';
        if (orig && ownIds.has(orig) && !chosen.has(orig)) uid = orig;
        else { const pick = own.find((m) => !chosen.has(String(m.uid))) || own.find((m) => String(m.uid) !== uid && !chosen.has(String(m.uid))); uid = pick ? String(pick.uid) : ''; }
      }
      stt.box[i] = uid; chosen.add(uid);
    }
  }
  // 掉落总价值（与引擎 ugLootValue 共用同一套评分配置）
  function ugSumValue(sum) {
    const c = ugScoreCfg(), W = ugGeodeW(), n = (i) => Number(sum?.geodes?.[i]) || 0;
    let v = 0;
    for (let i = 0; i < 5; i++) v += n(i) * (W[i] || 0);
    v += (Number(sum?.shards) || 0) * (+c.shard || 0) + (Number(sum?.money) || 0) / 1000 * (+c.money || 0);
    v += (Array.isArray(sum?.fossils) ? sum.fossils.length : 0) * (+c.fossil || 0);
    for (const [id, count] of Object.entries(sum?.items || {})) v += (Number(count) || 0) * (id === 'rare-candy' ? (+c.candy || 0) : (+c.other || 0));
    for (const p of sum?.plates || []) v += W[p?.t || 0] || 0;
    return v;
  }
  let ugManualPoolMemo = { at: 0, list: [] };
  function ugManualPool() {
    const G = NS.Game, st = ugState(), candy = ugCandy();
    if (Date.now() - ugManualPoolMemo.at < 1500 && ugManualPoolMemo.list.length) return ugManualPoolMemo.list;
    const seen = new Set(), out = [];
    let lent = []; try { lent = ugLentPool(); } catch {}
    for (const m of [...lent, ...(G.S.mons || [])]) {
      if (!m || m.uid == null) continue;
      const k = String(m.uid);
      if (seen.has(k)) continue;
      if (st && (st.used[m.uid] || candy.has(m.uid))) continue;
      if (!m.lent) { try { if (G.can(m, 'region', 'sinnoh')) continue; } catch { continue; } }
      seen.add(k); out.push(m);
    }
    const pw = (m) => { try { const s = G.statsOf(m) || {}; if (!Object.values(s).some((v) => +v > 0)) return Object.values(ugEstStats(G, m)).reduce((a, b) => a + (+b || 0), 0); return Object.values(s).reduce((a, b) => a + (+b || 0), 0); } catch { return (+m.level || 0) * 100; } };
    out.sort((a, b) => pw(b) - pw(a) || (b.lent ? 1 : 0) - (a.lent ? 1 : 0) || (+b.level || 0) - (+a.level || 0));
    ugManualPoolMemo = { at: Date.now(), list: out };
    return out;
  }
  function ugManualFindMon(uid) {
    const G = NS.Game;
    let m = null;
    try { m = G.getMon(uid); } catch {}
    if (!m) { try { m = ugLentPool().find((x) => String(x.uid) === String(uid)) || null; } catch {} }
    if (!m) { try { m = (G.S.mons || []).find((x) => String(x.uid) === String(uid)) || null; } catch {} }
    return m;
  }
  async function ugManualSim(team, themeKey, start, runN) {
    let r = null;
    try { r = await NS.Underground.simulate(team, NS.Underground.themeOf(themeKey), start, runN); } catch (e) {}
    if (!r) { try { r = await ugPlay(team, NS.Underground.themeOf(themeKey), start, runN); } catch (e2) {} }
    return r && r.floors != null ? r : null;
  }
  // 收集指定借出位（slot）下所有可模拟的借出组合；返回 { tries, auto } 或 { err }。forceAuto=true 时忽略下拉指定、遍历全部借出精灵
  function ugManualTriesAt(stt, a, slot, forceAuto) {
    stt.slot = slot;
    ugManualEnsureBox(stt, a);
    const base3 = [0, 1, 2].map((i) => (i === slot ? null : ugManualFindMon(stt.box[i])));
    const boxMons = base3.filter(Boolean);
    if (boxMons.length !== 2) return { err: '另外两格（盒子位）请选择 2 只电脑里的宝可梦' };
    if (String(boxMons[0].uid) === String(boxMons[1].uid)) return { err: '两格盒子位不能是同一只宝可梦' };
    if (boxMons.some((m) => m.lent)) return { err: '盒子位只能选电脑里的宝可梦，借出的请放在借出位' };
    const keepIds = new Set(boxMons.map((m) => String(m.uid)));
    let lentAll = [];
    try { lentAll = ugLentPool().filter((m) => m && m.uid != null && !keepIds.has(String(m.uid))); } catch {}
    const auto = forceAuto || !stt.lent || stt.lent === '__auto__';
    const tries = [];
    if (auto) {
      if (!lentAll.length) return { err: '未读取到好友借出的宝可梦' };
      for (const L of lentAll) {
        const t2 = base3.slice(); t2[slot] = L;
        if (t2.some((m) => !m) || new Set(t2.map((m) => String(m.uid))).size !== 3) continue;
        if (!ugCanGo(t2.map((m) => ({ mon: m })))) continue;
        tries.push({ team: t2, lent: L });
      }
    } else {
      const L = ugManualFindMon(stt.lent);
      if (!L || !L.lent) return { err: '借出位只能选择好友借出的宝可梦' };
      if (keepIds.has(String(L.uid))) return { err: '借出的宝可梦不能和盒子位重复' };
      const t2 = base3.slice(); t2[slot] = L;
      if (!ugCanGo(t2.map((m) => ({ mon: m })))) return { err: '这组队伍不符合选队限制' };
      tries.push({ team: t2, lent: L });
    }
    if (!tries.length) return { err: '没有可用的好友借出组合' };
    return { tries, auto };
  }
  // allSlots=true：自动把第 1、2、3 格分别当作借出位并遍历所有可借精灵，取收益最高的位置与精灵
  async function ugManualCalc(key, allSlots = false) {
    const stt = ugManualState.get(key);
    if (!stt || stt.busy) return;
    const sc = ugBest?.plan?.ten && ugBest.plan.schedules?.scenarios?.[ugBest.plan.scenario || 0];
    const a = (sc?.actions || []).find((x) => x && x.kind === 'send' && ugManualKeyOf(x) === key);
    if (!a) return;
    const curSlot = Math.min(2, Math.max(0, Number(stt.slot) | 0));
    const origBox = Array.isArray(stt.box) ? stt.box.slice() : ['', '', ''];
    const plans = [];
    let firstErr = '';
    for (const s of (allSlots ? [0, 1, 2] : [curSlot])) {
      const got = ugManualTriesAt(stt, a, s, allSlots);
      if (got.err) { if (!firstErr) firstErr = got.err; continue; }
      plans.push({ slot: s, got, box: stt.box.slice() });
    }
    if (!plans.length) {
      stt.box = origBox; ugManualEnsureBox(stt, a);
      stt.err = firstErr || '没有可用的好友借出组合'; render(true); return;
    }
    const st = ugState(), b = st && ugBays(st).find((x) => x.bay === a.bay);
    const liveTh = b && !b.slot && b.next ? b.next : '';
    const themeKey = liveTh || a.th;
    const start = Math.max(1, Number(a.result?.start) || 1);
    stt.busy = true; stt.err = ''; stt.bestLent = null; render(true);
    try {
      const simOne = async (team) => {
        const r = await ugManualSim(team, themeKey, start, a.runN);
        if (!r) return null;
        const floors = Math.max(0, Math.floor(+r.floors || 0));
        let sum = ugSumEmpty();
        sum = ugSumAdd(sum, ugTally(Array.isArray(r.loot) ? r.loot : [], floors));
        try {
          const U = NS.Game.S.under || {};
          for (const p of sum.plates) {
            if (U.plates?.[p.type] || (NS.FORMS?.plateForm && NS.Game.owns?.(NS.FORMS.plateForm(p.type)))) sum.geodes[p.t] = (sum.geodes[p.t] || 0) + 1;
          }
          sum.plates = [];
        } catch {}
        if (!ugMegaOpen()) sum.geodes[4] = 0;
        return { floors, start, sum, themeKey, value: ugSumValue(sum), team: team.map((m) => String(m.uid)) };
      };
      let best = null, tried = 0;
      for (const p of plans) {
        for (const tk of p.got.tries) {
          tried++;
          const res = await simOne(tk.team);
          if (!res) continue;
          if (!best || res.value > best.res.value || (res.value === best.res.value && res.floors > best.res.floors)) best = { slot: p.slot, tk, res, auto: p.got.auto, box: p.box };
        }
      }
      if (!best) stt.err = '模拟失败（该队伍无法模拟）';
      else {
        stt.slot = best.slot;
        stt.box = best.box.slice();
        ugManualEnsureBox(stt, a);
        stt.res = best.res;
        stt.bestLent = { uid: String(best.tk.lent.uid), name: rawName(best.tk.lent.id), count: tried, slot: best.slot };
        if (best.auto) stt.lent = String(best.tk.lent.uid);
      }
    } catch (e) { stt.err = '模拟失败'; fault('manual sim', e); }
    finally { stt.busy = false; render(true); }
  }
  // 一键应用手工/遍历最优的队伍：写入该栏位队伍与起始层（不会派出，走 apply-preset）
  let ugManualApplying = false;
  async function ugManualApply(key) {
    if (ugManualApplying) return;
    const stt = ugManualState.get(key);
    if (!stt || !stt.res || !Array.isArray(stt.res.team) || stt.res.team.length !== 3) return;
    const sc = ugBest?.plan?.ten && ugBest.plan.schedules?.scenarios?.[ugBest.plan.scenario || 0];
    const a = (sc?.actions || []).find((x) => x && x.kind === 'send' && ugManualKeyOf(x) === key);
    if (!a) return;
    ugManualApplying = true;
    try {
      const r = await ugSpiderReq('apply-preset', { ...ugScopeNow(), bay: a.bay, options: { uids: stt.res.team.slice(), start: stt.res.start } }, 8000);
      ugTenNote = r?.notice || r?.error || '';
    } catch (e) { ugTenNote = '一键应用失败，请重试。'; fault('manual apply', e); }
    finally { ugManualApplying = false; render(true); }
  }
  // 一键应用某一趟：写入队伍和起始层（不会派出）。可传入起始层候选（startOptions）覆盖默认起点
  async function ugTenApply(idx, startOverride) {
    if (ugTenBusy) return;
    const sc = ugBest?.plan?.ten && ugBest.plan.schedules?.scenarios?.[ugBest.plan.scenario || 0];
    const a = sc?.actions?.[idx];
    if (!a || a.kind !== 'send') return;
    const uids = (a.mons || []).map((m) => m.uid);
    if (uids.length !== 3) return;
    const override = Number(startOverride);
    const start = Number.isInteger(override) && override > 0 ? override : a.result?.start;
    ugTenBusy = true;
    try {
      const r = await ugSpiderReq('apply-preset', { ...ugScopeNow(), bay: a.bay, options: { uids, start } }, 8000);
      ugTenNote = r?.notice || r?.error || '';
    } catch (e) { ugTenNote = '一键应用失败，请重试。'; fault('expedition apply', e); }
    finally { ugTenBusy = false; render(true); }
  }
  // ---- 自动挖矿：按当前排班自动出发/领取，直到今天次数用完 ----
  function ugAutoLine(st) {
    const t = T();
    if (!ugAuto?.on) return ugAuto?.status || '';
    const parts = [];
    if (ugAuto.status) parts.push(ugAuto.status);
    if (st) {
      parts.push(t.ugAutoLeft(st.left, st.slots.length));
      const ends = st.slots.map((s) => Number(s.end) || 0).filter((x) => x > 0);
      if (ends.length) {
        const ms = Math.min(...ends) - Date.now();
        if (ms > 0) parts.push(t.ugAutoWaitMin(Math.max(1, Math.ceil(ms / 60000))));
      }
    }
    return parts.filter(Boolean).join(' · ');
  }
  function ugAutoStart() {
    const st = ugState(), t = T();
    if (!st) return;
    if (ugPlanMode !== 'ten') {
      ugPlanMode = 'ten'; store.set('ugPlanMode', 'ten');
      ugMineTab = 'plan'; store.set('ugMineTab', 'plan');
      ugBest = null; ugTenNote = ''; ugSnap = null;
    }
    if (st.left <= 0 && !st.slots.length) { ugAuto.status = t.ugAutoDone; ugAutoPersist(); render(true); return; }
    if (NS?.TabLock?.mine?.() === false) {
      ugAuto.on = false; ugAuto.status = t.ugAutoStoppedError(t.ugAutoTabLock); ugAutoPersist(); render(true); return;
    }
    // 中途开始：若旧方案是在手动挖矿之前算的（出发编号已经前进），先丢弃旧方案，按当前剩余次数重新排班
    const n0 = ugSeedNext(st);
    if (ugBest && (ugBest.day !== st.day || ugBest.currentRunN !== n0)) {
      ugBest = null; ugTenNote = ''; ugRestoreOff = false;
    }
    ugAuto = { ...ugAutoBlank(), on: true, day: st.day, startedAt: Date.now(), status: t.ugAutoOn };
    ugAutoPersist(); render(true);
    setTimeout(() => { try { void ugAutoTick(); } catch {} }, 200);
  }
  function ugAutoStop(msg) {
    const t = T();
    ugAuto.on = false;
    ugAuto.status = msg || t.ugAutoStopped;
    if (ugAuto.calc && ugJob) ugJob.stop = true;
    ugAuto.calc = false;
    if (!ugAutoBusy) window.__pcgUgRuntime?.release('legacy-ug');
    ugAutoPersist(); render(true);
  }
  function ugAutoConfirmModals() {
    if (!ugAuto?.on) return;
    try {
      for (const modal of document.querySelectorAll('#modal-root .modal')) {
        const btn = modal.querySelector('.modal-actions button.primary');
        if (!btn || btn.disabled) continue;
        const text = modal.textContent || '', label = btn.textContent || '';
        if (/正在战斗中|combat en ce moment|combattent en ce moment/i.test(text) || /仍然派出|Envoyer quand même/i.test(label)) btn.click();
      }
    } catch {}
  }
  function ugAutoRefreshGame() {
    try {
      if (document.querySelector('#ug-root')) NS.App?.refresh?.();
      else NS.App?.refreshHeader?.();
    } catch {}
  }
  async function ugAutoRecalc(t) {
    ugAuto.status = t.ugAutoCalc;
    ugAuto.calc = true;
    ugAutoPersist(); render(true);
    try {
      if (!ugBest) { try { await ugRestorePlan(); } catch {} }
      if (ugAuto?.on && !ugBest?.plan?.ten) await ugFind();
    } finally { ugAuto.calc = false; }
    if (!ugAuto?.on) return;
    ugAutoPersist(); render(true);
  }
  async function ugAutoTick() {
    if (!ugAuto?.on || ugAutoBusy) return;
    const t = T(), st0 = ugState();
    if (!st0) return;
    if (ugAuto.day && ugAuto.day !== st0.day) { ugAutoStop(t.ugAutoStoppedError(t.ugAutoDayChanged)); return; }
    if (NS?.TabLock?.mine?.() === false) { ugAutoStop(t.ugAutoStoppedError(t.ugAutoTabLock)); return; }
    if (!window.__pcgUgRuntime?.claim('legacy-ug')) return;
    ugAutoBusy = true;
    try {
      window.__pcgUgRuntime.tick();
      ugAutoConfirmModals();
      const U = NS?.Underground, G = NS?.Game;
      if (!U || typeof U.collect !== 'function' || typeof U.send !== 'function') return;
      let st = st0, got = 0;
      // 先领取已经结束的探险
      for (const bay of ugBays(st)) {
        const slot = bay.slot;
        if (!slot || !bay.prog?.done) continue;
        try { U.collect(slot.id); } catch (e) { fault('auto collect', e); }
        const after = ugState();
        if (after && !after.slots.some((s) => s.id === slot.id)) {
          got++; ugAuto.collected = (ugAuto.collected || 0) + 1;
        }
      }
      if (got) {
        try { G?.save?.(); } catch {}
        ugAutoRefreshGame();
        ugAuto.status = t.ugAutoCollected(got); ugAuto.fail = 0;
        ugAutoPersist(); render(true);
        return;
      }
      st = ugState(); if (!st) return;
      if (st.left <= 0 && !st.slots.length) { ugAutoStop(t.ugAutoDone); return; }
      if (st.left <= 0) { if (ugAuto.status !== t.ugAutoWait) { ugAuto.status = t.ugAutoWait; ugAutoPersist(); } return; }
      const bays = ugBays(st);
      if (!bays.some((b) => !b.slot)) {
        if (!ugAuto.status) { ugAuto.status = t.ugAutoOn; ugAutoPersist(); }
        return;
      }
      if (ugJob) { if (ugAuto.status !== t.ugAutoCalc) { ugAuto.status = t.ugAutoCalc; ugAutoPersist(); } return; }
      const n0 = ugSeedNext(st);
      const sc = ugBest?.plan?.ten && ugBest.plan.schedules?.scenarios?.[ugBest.plan.scenario || 0];
      const action = sc?.actions?.find?.((x) => x?.kind === 'send' && x.runN === n0);
      if (!action || ugBest?.day !== st.day) {
        ugAuto.fail = (ugAuto.fail || 0) + 1;
        if (ugAuto.fail >= 3) { ugAutoStop(t.ugAutoStoppedError(t.ugAutoStale)); return; }
        await ugAutoRecalc(t);
        return;
      }
      const bay = bays.find((b) => b.bay === action.bay);
      const team = Array.isArray(action.mons) ? action.mons : [];
      const uids = team.map((m) => m && m.uid);
      const start = Math.max(1, Number(action.result?.start) || 1);
      const teamOk = team.length === 3 && new Set(uids.map(String)).size === 3 && ugStepOk(st, { mons: team });
      if (!bay || bay.slot || !ugStarts(st).includes(start) || !teamOk) {
        ugAuto.fail = (ugAuto.fail || 0) + 1;
        if (ugAuto.fail >= 3) { ugAutoStop(t.ugAutoStoppedError(t.ugAutoStale)); return; }
        await ugAutoRecalc(t);
        return;
      }
      let actualTheme = bay.next;
      if (!actualTheme) { try { actualTheme = U.theme?.(action.bay)?.key || null; } catch {} }
      if (actualTheme && actualTheme !== action.th) {
        ugAuto.fail = (ugAuto.fail || 0) + 1;
        if (ugAuto.fail >= 3) { ugAutoStop(t.ugAutoStoppedError(t.ugAutoThemeChanged)); return; }
        await ugAutoRecalc(t);
        return;
      }
      // 好友借出的精灵若还不在存档副本里，先写入 S.fl.copies，让游戏按 uid 找到它
      try {
        for (const m of team) if (m && m.lent) {
          const c = G.S.fl?.copies || {};
          if (!c[String(m.uid)]) { G.S.fl = G.S.fl || {}; G.S.fl.copies = c; c[String(m.uid)] = m; }
        }
      } catch {}
      let sent = null;
      try { sent = await U.send(uids, action.bay, start); } catch (e) { sent = { error: String(e?.message || e) }; }
      if (!ugAuto?.on) return;
      if (!sent || sent.error) {
        const msg = String(sent?.error || t.ugAutoSendFail);
        ugAuto.fail = (ugAuto.fail || 0) + 1;
        if (ugAuto.fail >= 5) { ugAutoStop(t.ugAutoStoppedError(msg)); return; }
        ugAuto.status = `${t.ugAutoSendFail}：${msg}`; ugAutoPersist(); render(true);
        return;
      }
      try { G?.save?.(); } catch {}
      ugAutoRefreshGame();
      ugAuto.sent = (ugAuto.sent || 0) + 1; ugAuto.fail = 0;
      ugAuto.status = t.ugAutoSent(n0, action.bay + 1);
      ugAutoPersist(); render(true);
    } catch (e) {
      fault('auto mining', e);
      const msg = String(e?.message || e);
      ugAuto.fail = (ugAuto.fail || 0) + 1;
      if (ugAuto.fail >= 5) ugAutoStop(T().ugAutoStoppedError(msg));
      else { ugAuto.status = `${T().ugAutoSendFail}：${msg}`; ugAutoPersist(); render(true); }
    } finally { ugAutoBusy = false; window.__pcgUgRuntime?.release('legacy-ug'); }
  }
  // ---- What to send: a team for each bay's known tunnel ----
  // Each bay free now sends now, each bay out sends once back, and the runs after go round after round, to tunnels drawn
  // as they leave. So the plan takes the bays whose next tunnel is known in that order (of the bays out, the first back
  // first), UG_HOLD at most and no more than the runs left today, and gives each a three, no Pokémon going twice. While
  // the server seeds expeditions none is known before it leaves, so no run is worth more than another and no bay waits;
  // on known seeds the bays wait till all are back, each run leaving on its number, so the plan also picks the order
  // they leave in, and the rounds after are planned too (ugDayPlan).
  const UG_HOLD = 6, UG_TURNS = 2;
  function ugPlanned(st) {
    const out = (b) => (b.slot && !b.prog?.done ? +b.slot.end || 0 : 0);
    return ugBays(st).filter((b) => b.next).sort((a, b) => out(a) - out(b) || a.bay - b.bay).slice(0, Math.min(st.left, UG_HOLD));
  }
  // The searches the plan takes when n bays choose among the Pokémon the others leave: one for each choosing first,
  // then the rest of each of the UG_TURNS turns
  function ugPlanFinds(n) { return n + Math.min(UG_TURNS, n) * Math.max(0, n - 1); }
  async function ugPlanBays(plan, searches, job, one) {
    const bays = plan.map((b) => ({ ...b, top: searches.get(b.key)?.top || null }));
    if (!bays.length) return null;
    // A bay sends its tunnel's team (the three going deepest there of all) when it can: of the bays whose teams can go
    // together, those bringing the most in all by what each brings (ugValue; of two alike, those first in the order)
    const used = new Set(), keep = [];
    let best = null;
    const walk = (i, sum) => {
      if (i === bays.length) { if (!best || sum > best.sum + 0.5) best = { sum, keep: [...keep] }; return; }
      const uids = bays[i].top?.mons.map(ugMonUseKey) || [];
      if (uids.length && !uids.some((u) => used.has(u))) {
        uids.forEach((u) => used.add(u)); keep.push(i);
        walk(i + 1, sum + bays[i].top.value);
        keep.pop(); uids.forEach((u) => used.delete(u));
      }
      walk(i + 1, sum);
    };
    walk(0, 0);
    // The others send the three going deepest in their tunnels of the Pokémon the rest leave, from the start floor
    // bringing the most. They choose in turn, and the first to choose gets the strongest left: the UG_TURNS bringing the
    // most choosing first (the others keeping their teams) each lead a turn, the rest after in the order above, and the
    // turn bringing the most in all is sent (of two alike, the first). The one bringing the most choosing first did not
    // always lead the best turn of all, one of those two did on every plan tried, and each turn costs a search for each
    // bay. A tunnel is searched once with the same Pokémon taken.
    const kept = new Map(best.keep.map((i) => [i, bays[i].top])), redo = bays.map((b, i) => i).filter((i) => !kept.has(i));
    const found = new Map();
    let left = ugPlanFinds(redo.length);
    const find = (i, by) => {
      const key = bays[i].key, taken = new Set([...by].flatMap(([j, t]) => (j === i || !t ? [] : t.mons.map(ugMonUseKey))));
      const id = `${key}|${[...taken].sort().join(',')}`;
      if (!found.has(id)) {
        job.total = job.done + left-- * one;
        found.set(id, (async () => { const s = searches.get(key), got = await s?.pick(taken); return got ? s.team(got) : null; })());
      }
      return found.get(id);
    };
    const lead = new Map();
    for (const i of redo) lead.set(i, (await find(i, kept))?.value ?? -Infinity);
    let sent = null;
    for (const h of [...redo].sort((a, b) => lead.get(b) - lead.get(a) || a - b).slice(0, UG_TURNS)) {
      const by = new Map(kept);
      for (const i of [h, ...redo.filter((j) => j !== h)]) by.set(i, await find(i, by));
      const sum = redo.reduce((s, i) => s + (by.get(i)?.value || 0), 0);
      if (!sent || sum > sent.sum) sent = { sum, by };
    }
    const chosen = sent?.by || kept;
    // Free bays first, then those out in the order they come back; k 0: the bay keeps its tunnel's team
    return { steps: bays.map((b, i) => {
      const team = chosen.get(i);
      return { bay: b.bay, th: b.th, k: kept.has(i) ? 0 : null, mons: team?.mons || null, start: team?.start || 1, floors: team?.floors || 0, seed: b.seed };
    }) };
  }

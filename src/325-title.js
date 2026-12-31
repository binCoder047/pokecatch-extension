
  // ---------- The title screen: what the time away brings ----------
  // Left in a legend's zone, at its ✦, at a Legendary Mega Raid's capture, at a raid, at a chapter's Mega Raid or in a run
  // of the Battle Tower or the Candy Factory, the game goes on with it while it is shut: once Continue is pressed it plays
  // the time away (Adventure.offline, OFFLINE_MAX_MS of it at most) on dice drawn from the moment it was left (the save's
  // lastTick). By then all of it is settled but how much is played, so it is played here first, in the battle port on a
  // copy of the save (away), and a line under Continue says from when on the catch or the stone is in it, and by when to
  // enter, or when the run is over and on which floor. Entered before, the game goes on from there on dice of the moment,
  // and leaving it once more draws anew. Past the longest time away only the last hours of it are played, so its first
  // step moves on with the clock: the same fights, but each under the weather and the hour of another time. What comes of
  // it is then sure only when neither turns before it, looked at anew every minute (CAST_LOOSE: for how long what is said
  // holds). Nothing is sure before the game has set its clock by its server's (Clock.sure; kept: going on from where it
  // was, with no answer) and, for one signed in, looked whether the save online is the newer one (Cloud.checking); nor
  // where a roaming legend may turn the weather (castRoams). None of the game's own steps is played here, which would have
  // it forget the time away (simHeld).
  // cast, while the title screen is up: what it was left at (castAt), what it was played for (key), the moment the game
  // counts from (last), the first step's and how long one takes (from, every), how far from was moved on past the longest
  // time away (late), until when it is to be entered (until), what came of it (out, null meanwhile; was, a minute ago) and
  // whether the tab was told of the catch (told).
  const CAST_LEAST = 15e3, CAST_SPARE = 3e3;   // a shorter time away is not played at all (Sa); what the start may take
  const CAST_LOOSE = 12e4;
  let cast = null, castBeat = null;
  // How long a step of the time away takes: the game's at the speed set, or OFFLINE_STEP_MS when that is shorter
  const castEvery = () => { const C = NS.CONFIG; return C.ACTION_MS / Math.max(NS.Adventure.speed(), C.ACTION_MS / C.OFFLINE_STEP_MS); };
  // What the save was left at, null when the time away is not played there or goes by more than its dice: the Elite tiers
  // and the leagues wait or are left, and the wild ones of a chapter are met on draws of the moment. kind: 'catch', the
  // legend or the boss (id, shiny, star: at its ✦); 'gem', a chapter's Mega Raid while it has a stone left to give; 'run',
  // of the Battle Tower or the Candy Factory (run). ends: when the game shuts it to one coming in (castEnds); shut: it has
  // by now. Read only: the Tower's module drops a run of a week gone by from the save when asked for it, which the game
  // still tells of as it plays the time away
  function castAt() {
    const { LegendZones: LZ, MegaRaid: MR, Raids: RD, Tower: TW } = NS, S = NS.Game.S, { zone: z, event: v, tower } = S.adv;
    const at = (x) => ({ kind: 'catch', id: null, shiny: false, star: false, run: null, ends: Infinity, shut: false, ...x });
    if (tower) {
      const run = tower.kind || 'tower', on = S[run]?.run;
      if (run === 'candy') return on ? at({ kind: 'run', run }) : null;
      return on?.week === TW.weekKey() ? at({ kind: 'run', run, ends: TW.weekEnds() }) : null;
    }
    if (v) return v.raid && !v.fete && !S.raids?.done?.[`${v.reg}|${v.date}`] ? at({ id: RD.formOf(v.id, v.reg, v.date), shiny: true, ends: castEnds('raid', v.date) }) : null;
    const zone = z && LZ.get(z.id);
    if (!zone || z.won || z.riddle) return null;
    if (z.mch) {
      const left = raidStones(z.mch);
      return left.length ? at({ kind: 'gem', id: z.foe ?? zone.boss, shiny: left[0] }) : null;
    }
    const star = z.chroma >= 1, id = z.foe ?? z.id;
    if (z.elite && !star && !z.mcap) return null;
    // A Legendary Mega Raid is played up to the end of its day whenever one comes in (since v0.6.311), which the port looks
    // at; shut once another week is on, or when the week's boss is known to be another
    if (zone.mega) {
      const edition = MR.weekKey(), week = MR.week();
      return at({ id, zoneId: z.id, edition, shiny: star, star, ends: castEnds('mraid'), unverified: !week,
        shut: edition !== MR.weekKey(S.lastTick) || MR.closed() || (!!week && !MR.isBoss(z.id)) });
    }
    if (zone.wb) {
      const wb = NS.WorldBoss.state(), edition = S.wb?.fight?.n ?? wb.n;
      const native = star && z.id === 493 && id === 493 && z.chroma === 2;
      const types = native ? NS.WorldBoss.trio?.() : null, hp = native ? NS.WorldBoss.trioHp?.() : null;
      const trio = native && S.wb?.fight?.n === edition && Number.isInteger(edition) && edition > 0 &&
        Number.isSafeInteger(wb.captureEnd) && Array.isArray(types) && types.length === 3 &&
        new Set(types).size === 3 && types.every(t => typeof t === 'string' && t) &&
        Array.isArray(hp) && hp.length === 4 && hp.every(n => Number.isFinite(n) && n > 0)
        ? { types: [...types], hp: [...hp], version: NS.CONFIG.VERSION } : null;
      return at({ id, zoneId: z.id, edition, shiny: star, star, ends: wb.captureEnd ?? Infinity,
        shut: wb.phase !== 'capture' || edition !== wb.n, trio, unverified: star && !trio });
    }
    return at({ id, shiny: star, star, ends: castEnds(z.elite ? 'elite' : 'zone', null, z.id, id) });
  }
  // When the game shuts a fight by itself, by the kind its card has (Infinity: never): a raid with its day, one of a day
  // gone by staying as it is; a Legendary Mega Raid with its own day; Arceus with its capture; a zone of forms (Deoxys's)
  // with its week, as the game then draws another of those yet to be caught, the first one alone staying until it is. The
  // game goes by the moment one comes in, not by that of the steps played, but for a Legendary Mega Raid (castAt)
  function castEnds(kind, date, id, foe) {
    const { LegendZones: LZ, MegaRaid: MR, Raids: RD, Tower: TW, WorldBoss: WB } = NS, wb = kind === 'wbz' ? WB.state() : null, forms = kind === 'zone' && LZ.get(id)?.forms;
    if (kind === 'raid') return date === RD.dateKey() ? RD.nextDay() : Infinity;
    if (forms) return foe === forms[0] ? Infinity : TW.weekEnds();
    return kind === 'mraid' ? MR.weekEnds() : wb?.phase === 'capture' ? wb.captureEnd : Infinity;
  }
  // The team, with what its fights turn on: one a friend lends changes as they raise it
  const castTeam = () => NS.Game.teamMons().map((m) => [m.uid, m.id, m.level, m.rank, m.taste, m.ban]);
  const castEndAt = (c, out = c.out) => c.from + (c.trio ? out.played ?? 0 : out.steps * c.every);
  const castReadyAt = (c, out = c.out) => Math.max(castEndAt(c, out), c.last + CAST_LEAST) + CAST_SPARE;
  const castNativeTeam = () => JSON.stringify(NS.Game.teamMons());
  function castNativeReplay(c, at) {
    const id = crypto.randomUUID();
    return new Promise(resolve => {
      function finish(result) {
        clearTimeout(timer);
        window.removeEventListener('message', receive);
        resolve(result);
      }
      function receive(event) {
        if (event.source === window && event.origin === location.origin &&
            event.data?.type === 'pcg-arceus-replay-result' && event.data.id === id) {
          finish(event.data.result || { end: 'failed' });
        }
      }
      const timer = setTimeout(() => finish({ end: 'failed' }), 25000);
      window.addEventListener('message', receive);
      window.postMessage({ type: 'pcg-arceus-replay', id,
        request: { saveJson: c.saveJson, at, ...c.trio, edition: c.edition, ends: c.ends, team: c.team },
      }, location.origin);
    }).catch(() => ({ end: 'failed' }));
  }
  function castNativeFresh(c) {
    if (cast !== c || !rulesAccepted || !ownsGameLock() || NS.Cloud?.checking || !NS.Clock?.sure) return false;
    const at = castAt();
    return !!at?.trio && !at.shut && NS.Game.hasRoom() &&
      JSON.stringify([at.edition, at.ends, at.trio, castNativeTeam()]) === c.nativeKey &&
      JSON.stringify(NS.Game.S) === c.saveJson;
  }
  function castNativeUp(at, last) {
    const { Game: G, CONFIG: C } = NS, room = G.hasRoom(), team = castNativeTeam(), saveJson = JSON.stringify(G.S);
    const nativeKey = JSON.stringify([at.edition, at.ends, at.trio, team]);
    const until = Math.min(last + C.OFFLINE_MAX_MS, at.ends) - CAST_SPARE;
    const shut = at.shut || G.time() >= until;
    if (cast?.nativeKey === nativeKey && cast.saveJson === saveJson && cast.shut === shut) return;
    const end = shut ? 'shut' : !room ? 'full' : null;
    const c = cast = { ...at, shut, last, from: last, until, late: 0, team, nativeKey, saveJson,
      out: end ? { end, steps: 0 } : null };
    if (end) return;
    castNativeReplay(c, until - 1).then(out => {
      if (cast !== c) return;
      c.out = out.end === 'caught' && !Number.isFinite(out.played) ? { end: 'failed' } : out;
      decorateTitle();
    });
  }
  function castUp() {
    const G = NS?.Game, C = NS?.CONFIG, S = G?.S, adv = S?.adv, last = Math.round(+S?.lastTick);
    const at = rulesAccepted && ownsGameLock() && last > 0 && adv?.nodes?.length && !adv.pending ? castAt() : null;
    if (!at || !(at.run || G.teamMons().length)) { cast = null; return; }
    if (at.trio) {
      if (NS.Cloud?.checking || !NS.Clock?.sure) { cast = null; return; }
      castNativeUp(at, last);
      return;
    }
    if (!btEngine()) { cast = null; return; }
    let autoCfg = null, autoRun = null;
    try {
      if (typeof castAutoCfg === 'function' && typeof castAutoRun === 'function') { autoCfg = castAutoCfg(); autoRun = castAutoRun(); }
    } catch {}
    const autoCut = !btFixedBossCatch() && autoCfg && autoCfg.on && autoCfg.capOn && autoRun && ['away', 'waiting', 'rerolling'].includes(autoRun.phase) && (autoRun.roll || 0) < autoCfg.rolls ? autoCfg.cutMin : 0;
    const bossTries = at.zoneId && S.elite?.[at.zoneId]?.[at.star ? 'cx' : 'mc']?.tries;
    const key = JSON.stringify([last, at, adv.zone, adv.event, adv.battle?.turn, at.run ? S[at.run].run.floor : castTeam(), autoCut, S.bossN, bossTries]), late = Math.max(0, G.time() - last - C.OFFLINE_MAX_MS), same = cast?.key === key;
    if (same && (!cast.out || (!late === !cast.late && Math.abs(late - cast.late) < 6e4))) return;
    const every = castEvery(), until = Math.min(late ? Infinity : last + C.OFFLINE_MAX_MS - CAST_SPARE, at.ends);
    const save = JSON.parse(JSON.stringify(S)), end = at.shut ? 'shut' : at.unverified ? 'unverified'
      : at.kind === 'catch' && !G.hasRoom() ? 'full' : castRoams(save) ? 'roam' : null;
    // The Tower's week record put out of reach, as in btFloorRun: a floor past it is told to the news feed
    if (at.run === 'tower') save.tower.best = { week: save.tower.run.week, floor: Number.MAX_SAFE_INTEGER, ms: 0 };
    // 自动离线还要换种子时，只需推演到等待上限即可判定是否超限，不必每次把 8 小时全部算完
    let steps = Math.ceil(C.OFFLINE_MAX_MS / every), cut = 0;
    if (!end && autoCut && !late && !at.run) {
      const now = G.time(), ms = Math.max(0, now + autoCut * 60000 - CAST_SPARE - (last + late));
      const need = Math.max(1, Math.ceil(ms / every) + 2);
      if (need < steps) { steps = need; cut = autoCut; }
    }
    cast = { ...at, key, last, late, from: last + late, every, until, cut, out: end && { end, steps: 0 }, was: same ? cast.out : null, told: same && cast.told };
    if (!end) castPlay(cast, save, steps);
  }
  // Whether a roaming legend still free may bring its weather to where the save was left: the game draws where each goes
  // anew every quarter of an hour, so once more as the time away is played. Put there on the copy, the game tells
  // whether it goes there at all, and whether the place takes on its weather
  function castRoams(save) {
    const R = NS.CONFIG.ROAMING, ids = (R?.GROUPS || []).flatMap((g) => g.ids), n = save.adv.nodes[0], ch = n.ch ?? save.adv.chapter;
    const comes = (id) => NS.Game.sandbox({ ...save, roam: { at: { [id]: { ch, until: Infinity } }, caught: ids.filter((x) => x !== id) } },
      () => NS.Roaming.here(ch)?.id === id && NS.WEATHER.current(n) === R.WEATHER[id]);
    return n.weather === undefined && ids.some((id) => !save.roam?.caught?.includes(id) && comes(id));
  }
  // Plays it in slices, so the title screen goes on moving; dropped once the title screen is left. The modules' cache of a
  // run's Pokémon is emptied before each and after it, so the game never takes the copy's for the save's
  async function castPlay(c, save, steps) {
    const G = NS.Game, dice = G.awayDice(c.last), rest = () => { if (c.run) btFloorRest(c.run, save); };
    let run = null, done = false;
    try {
      while (!done && cast === c) {
        G.sandbox(save, () => {
          G.setDice(dice);
          try { rest(); run ||= btEngine().away(save.adv, c.from, c.every, steps, c.late ? CAST_LOOSE : 0); done = run.run(Date.now() + (document.hidden ? 200 : 16)); }
          finally { G.setDice(null); G.setClock(null); rest(); }
        });
        if (!done) await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (done) c.out = run.out;
    } catch (err) { fault('title', err); c.out = { end: 'failed' }; }
    if (cast === c) decorateTitle();
  }
  // Why there is no telling what comes of it ('' when there is): a roaming legend's weather, or too many as fast as each
  // other, named; one of your team can be swapped out, but for a run's
  const castWhy = (o, kind) => (o.end === 'roam' ? T().castRoam : o.end === 'tie' ? T().castTie(o.tied.map((id) => rawName(id)), kind !== 'run') : '');
  // The line's look, and what it says: the news, then what to do about it
  function castSay(c) {
    // The game counts on its own clock; the hours said are the device's
    const t = T(), o = c.out || c.was, now = NS.Game.time(), clock = (at) => hourText(Date.now() + at - now);
    if (!o || (c.cut && !o.end) || NS.Cloud?.checking || !(NS.Clock.sure || NS.Clock.kept)) return ['', t.castRun(c.kind)];
    if (o.end === 'unverified') return ['', t.castAutoUnverified];
    if (o.end === 'full') return ['', t.castAutoFull];
    if (o.end === 'failed') return ['', t.castAutoNoPredict];
    // Its last step, and the moment Continue brings its end from, said as the first whole minute after it; by when to enter
    // stands on a line of its own, with why: the game shuts it then, or that is the longest time away. Past that, it is
    // good for the moment only, whenever the game shuts it
    const end = castEndAt(c, o), at = castReadyAt(c, o), left = c.late ? 0 : at - now, hours = NS.CONFIG.OFFLINE_MAX_MS / 36e5;
    const first = () => hourText(Math.ceil((Date.now() + left) / 6e4) * 6e4), togo = () => t.castLeft(t.castSpan(Math.ceil(left / 1000)));
    if (o.end === 'caught' && at < c.until) {
      const by = c.late || c.until === Infinity ? t.castSoon : (c.until >= c.ends - (c.trio ? CAST_SPARE : 0) ? t.castCloses : t.castBy)(clock(c.until));
      return left > 0
        ? ['wait', c.trio ? t.castTrioFrom(first()) : t.castFrom(first(), c.kind), togo(), by]
        : ['now', c.trio ? t.castTrioNow : t.castNow(c.kind), by];
    }
    if (o.end === 'over') return at >= c.until ? null : left > 0 ? ['wait', t.castEnds(first(), o.floor), togo()] : ['', t.castEnded(o.floor), t.castGo];
    const why = castWhy(o, c.kind);
    if (why) return end - c.from < 6e5 ? ['', t.castNo(c.kind), why] : ['', t.castTill(clock(end), c.kind), t.castThen(why)];
    if (o.end === 'shut' && !o.steps) return ['', t.castOver(c.kind), t.castGo];
    if (o.end === 'shut' || c.ends < end) return ['', t.castShut(clock(Math.min(end, c.ends)), c.kind), t.castGo];
    if (o.end === 'turn') return ['', t.castLate(hours), t.castGo];
    return ['', c.run ? t.castOn(hours, o.floor) : t.castNone(c.kind), t.castGo];
  }
  // What it was left at, as the line names and shows it: the run's pictures are those of its card on Battles
  const castName = (c) => (c.run ? (c.run === 'candy' ? T().btCandy : T().btTower) : rawName(c.id) + (c.star ? ' ✦' : ''));
  const castPic = (c) => (c.run ? `<img src="${esc(c.run === 'candy' ? itemSrc('rare-candy') : BT_TOWER_PIC)}" width="48" height="48" alt="">` : spr(c.id, 56, 48, c.shiny));
  function decorateTitle() {
    const go = document.querySelector('.title-fx .ti-go');
    if (!go) { cast = null; clearInterval(castBeat); castBeat = null; return; }
    castBeat ||= setInterval(() => part('title', decorateTitle), 1000);
    castUp();
    if (part('cast auto', castAutoTitleTick) === 'clicked') return;
    const say = cast && castSay(cast);
    let el = go.parentElement.querySelector(':scope > .cc-cast');
    if (!say) { el?.remove(); return; }
    loadNames(lang);
    const [look, news, ...todo] = say, name = castName(cast);
    if (look === 'now' && !cast.told) { cast.told = true; if (document.hidden) announce(T().castCame(name, cast.kind)); }
    if (!el) {
      el = document.createElement('div');
      go.after(el);
    }
    // The game's font draws its figures small beside Chinese text
    const big = (s) => (lang === 'zh' ? esc(s).replace(/\d[\d:]*/g, '<em>$&</em>') : esc(s));
    const autoLine = castAutoTitleLine();
    const html = `${castPic(cast)}<span>${esc(`${T().castName} · ${name}`)}</span><b>${big(news)}</b>${todo.map((s) => `<small>${big(s)}</small>`).join('')}${autoLine ? `<small class="cc-castauto">${autoLine}</small>` : ''}`;
    if (el.dataset.state === `${look}${html}`) return;   // identical writes would retrigger the page observer
    el.dataset.state = `${look}${html}`;
    el.className = `cc-cast${look ? ` cc-${look}` : ''}`;
    el.title = T().help.cast;
    morph(el, html);
    hydrate(el);
  }

  // ---- On the fight's card (Battles), for it to be known of while playing ----
  // The dice are set the moment the game is left, so while it runs only the chance of a catch can be told, for each of
  // the card's teams. The hour takes a reload, which a button does where the game is at that fight. What would leave the
  // hour untold is said here first, while the team can still be changed.
  const CAST_PEEK = 400;   // the steps looked ahead for too many as fast as each other: a fight or two
  let castSeen = null;
  // What the time away brings at a card's fight, as castAt tells it: null where the game does not play it, or by more than
  // its dice, or has it no more to give (a Legendary Mega Raid's capture made); and whether the game is at it now
  const castKind = (f) => (f.kind === 'tower' || f.kind === 'candy' ? 'run' : f.kind === 'mch' ? 'gem' : (f.kind === 'raid' && !f.done) || f.kind === 'zone' || f.kind === 'wbz' || (btElite(f) && (f.tier === BT_CHROMA || (f.tier === BT_MCAP && !NS.MegaRaid.capDone(f.id)))) ? 'catch' : null);
  function castHere(f) {
    const { zone: z, event: v, tower } = ADV() || {};
    if (f.kind === 'tower' || f.kind === 'candy') return !!tower && (tower.kind || 'tower') === f.kind;
    if (f.kind === 'raid') return !!v?.raid && !v.fete && v.reg === f.reg && v.date === f.date;
    if (!z || z.won || z.riddle || z.id !== f.id) return false;
    if (f.kind === 'mch') return z.mch === f.mch && raidStones(z.mch).length > 0;
    return (z.foe ?? z.id) === f.foe && (btElite(f) ? !!z[f.tier === BT_CHROMA ? 'chroma' : 'mcap'] : !z.elite && !z.mch);
  }
  // A time away of span with a team as worked out (x): each win throws a Ball, a step goes to the next fight, and a raid's
  // Ball is sure once PITY have been thrown
  function castOdds(f, x, span) {
    const C = NS.CONFIG, wins = Math.max(0, span / castEvery() / (x.all + 1) * x.wins / x.n);
    const ball = f.kind === 'raid' ? C.RAID.CATCH : f.kind === 'wbz' ? C.WORLDBOSS.CATCH : f.kind === 'zone' ? C.LEGENDARY_CAPTURE_RATE / 255 : C.ELITE.CHROMA.CATCH;
    let miss = (1 - ball) ** wins;
    if (f.kind === 'mraid' && C.MEGA_RAID?.PITY) {
      const { FROM, STEP } = C.MEGA_RAID.PITY;
      const tries = NS.Game.S.elite?.[f.id]?.[f.tier === BT_CHROMA ? 'cx' : 'mc']?.tries || 0;
      miss = 1;
      for (let i = 0; i < wins && miss > 1e-6; i++) {
        const chance = Math.min(1, ball + Math.max(0, tries + i - FROM + 1) * STEP);
        miss *= (1 - chance) ** Math.min(1, wins - i);
      }
    }
    const p = f.kind === 'raid' && wins >= C.RAID.PITY - f.pity ? 100 : 100 * (1 - miss);
    return `<i>${p > 0 && p < 0.5 ? '&lt;1' : Math.min(99, Math.round(p))}%</i>`;
  }
  // From when to when a card's fight can be left to the time away: now, or, shut now, as it next opens (btWhen), up to
  // when the game shuts it (castEnds). A zone with its hours or its moon sends you out as they turn, found by the game's
  // own check on its clock: an hour at a time, then to the minute, looked at once a minute. The next Legendary Mega Raid
  // has yet to open, on the day this one's week is over
  function castStay(f, r) {
    const G = NS.Game, LZ = NS.LegendZones, now = G.time(), zone = btZone(f) && LZ.get(f.id), minute = Math.floor(now / 6e4);
    if (f.ahead) return [now, Infinity];
    if (!zone?.when && !zone?.moon) return [now, castEnds(f.kind, f.date, f.id, f.foe)];
    if (r.stay?.minute !== minute) {
      const from = btWhen(f) || now, last = from + NS.CONFIG.OFFLINE_MAX_MS, shut = (at) => { G.setClock(at); return LZ.shut(f.id); };
      let end = Infinity;
      try {
        for (let on = from; end === Infinity && on < last; on += HOUR) {
          if (!shut(on + HOUR)) continue;
          let off = on + HOUR;
          for (let mid; off - on > 6e4;) if (shut(mid = (on + off) / 2)) off = mid; else on = mid;
          end = Math.floor(off / 6e4) * 6e4;
        }
      } finally { G.setClock(null); }
      r.stay = { minute, span: [from, end] };
    }
    return r.stay.span;
  }
  // What would leave it untold where the game is (castWhy), looked at once for a place and a team: a roaming legend's
  // weather, and where the foe is always the same one, those of the team too many of which are as fast. The place by what
  // names it, as the game keeps on it how long it was played
  function castHalt(kind) {
    const G = NS.Game, S = G.S, { zone: z, event: v } = S.adv, key = JSON.stringify([z && [z.id, z.foe, z.mch, z.elite, z.chroma, z.mcap], v && [v.reg, v.date, v.id], S.adv.chapter, S.roam?.caught, castTeam()]);
    if (castSeen?.key !== key) {
      castSeen = { key, out: {} };
      try {
        const save = JSON.parse(JSON.stringify(S));
        if (castRoams(save)) castSeen.out = { end: 'roam' };
        else if (kind === 'catch' && S.adv.nodes.length === 1) G.sandbox(save, () => {
          G.setDice(G.awayDice(0));
          try { const run = btEngine().away(save.adv, G.time(), castEvery(), CAST_PEEK); run.run(Infinity); castSeen.out = run.out; }
          finally { G.setDice(null); G.setClock(null); }
        });
      } catch (err) { fault('title', err); }
    }
    return castWhy(castSeen.out, kind);
  }
  // r: the fight worked out, if it is. Its odds are of the longest time away, or up to when the game shuts it where that
  // is sooner. Where the game is not at it the button is off, with why under it. With the title screen up it says what
  // stands there; with the port off, no hour. A stone and a run have no odds to tell, so theirs is there only where the
  // game is at them
  function castRowHTML(f, r) {
    const t = T(), kind = castKind(f), on = !!btEngine(), here = on && !!kind && castHere(f), best = kind === 'catch' && r?.best?.n ? r.best : null;
    if (!here && !best) return '';
    const lines = [], why = here && !cast && kind !== 'run' ? castHalt(kind) : '';
    if (best) {
      const most = NS.CONFIG.OFFLINE_MAX_MS, [from, end] = castStay(f, r), odds = (x) => castOdds(f, x, Math.min(most, end - from));
      lines.push(t.castOdds(most / 36e5, best.wins && r.now?.n && r.now.uids.join() !== best.uids.join() ? `${t.btNow} ${odds(r.now)} · ${t.btBest} ${odds(best)}` : odds(best), end - from < most && hourText(Date.now() + end - NS.Game.time())));
    }
    if (here && cast) lines.push(...(castSay(cast) || ['', t.castNo(kind)]).slice(1).map((s) => esc(s)));
    else if (on) lines.push(esc(why ? t.castHalt(why, kind) : here ? t.castHow(kind) : t.castHere));
    const see = on && !why && !(here && cast) ? `<button type="button" class="cc-radd" data-cast-see${!here || btJob ? ' disabled' : ''}>${t.castSee(kind)}</button>` : '';
    const auto = on ? castAutoCardHTML(f, here, kind) : '';
    return `<div class="cc-btcast"><b>${t.castName}</b>${helpBtn('cast')}${see}${auto}${lines.map((s) => `<span>${s}</span>`).join('')}</div>`;
  }

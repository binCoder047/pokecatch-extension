  // The shiny tab: wild shinies (v4.3: the 野生/孵蛋 switch is gone — egg prediction lives in 培育/优化, the wild view shows directly)
  function shinyTabHTML() {
    return shinyHTML();
  }

  function shinyOptMatch(o) {
    const q = shinyOptQuery.trim().replace(/^#/, '');
    if (!q) return true;
    const mon = NS?.Game?.DEX?.[o.id];
    if (/^\d+$/.test(q)) return +q === o.id || +q === mon?.num;
    const names = [...Object.keys(nameDict).map((l) => rawName(o.id, l)), mon?.name, mon?.key];
    return names.some((name) => name && fold(name).includes(fold(q)));
  }

  // Whether battle n's shiny, at rate mult, can be caught anywhere in reach (berryCatches), for the shiny list's rows
  function shCatches(n, mult) {
    try {
      const draws = landDraw(n), sets = [[], ...(draws.length ? [draws] : [])];
      return sets.some((d) => shinyOptions(n, mult, d).some((o) => o.reach && (o.ok || (o.berry && !o.lack)) && !shinyHeld(o.id)));
    } catch (err) { fault('shCatches', err); return true; }
  }
  // ---- Worked out in turns ----
  // The tables of every route, the first time a page needs them (shRoutes), and a battle's draws over the next 24 hours
  // (laterSteps) take longer than a page may stand still: the tab draws what is known and has the rest worked out some
  // SH_SLICE ms a turn, one job at a time, then draws again, which asks for what is still missing. A job whose save moved
  // on (valid) is dropped, and that drawing starts it over; one that failed waits for the next tick's.
  const SH_SLICE = 25;
  let shWorking = false, shRoutesDone = false;
  const CANBE_FOLD = 'sec:shiny:canbe';
  function shinyWork(steps, valid, after = () => {}) {
    if (shWorking) return;
    shWorking = true;
    const turn = () => {
      let done = true, failed = false;
      try {
        const till = Date.now() + SH_SLICE;
        if (valid()) withShiny(() => { do done = steps.next().done; while (!done && Date.now() < till); });
      } catch (err) { fault('shinyWork', err); done = failed = true; }
      if (!done) { setTimeout(turn, 0); return; }
      shWorking = false;
      after();
      if (!failed) render();
    };
    setTimeout(turn, 0);
  }
  function* shRoutes(list) {
    const chapters = landChapters(null);
    for (const { n, mult } of list) {
      for (const ch of chapters) {
        yield;
        if (shinyAt(n, regionOfCh(ch), mult)) freshWilds(ch).forEach((w, k, all) => { if (w.step !== all[k - 1]?.step) landEntries(null, ch, n, [], w); });
      }
    }
  }
  // The next wild shiny: how far away and where on this run; steering and its berries; the targets; the shinies ahead;
  // and what the next one can be wherever steering can still put it. In an event, league, tower or legend zone its
  // battles take no number, and the rest still holds.
  function shinyHTML() {
    if (!shinyPass) return withShiny(shinyHTML);
    const t = T(), adv = ADV();
    try { normShinyPicks(); normChoice(); } catch (err) { fault('shinyPicks', err); }
    let f = null;
    try { f = shinyForecast(); } catch (err) { fault('shinyForecast', err); }
    if (!f || !(f.base > 0)) return `<div class="cc-sec cc-empty">${t.unknown}</div>`;
    const sub = (s, cls = '') => `<div class="cc-sub${cls}">${s}</div>`;
    const hm = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return t.shHM(Math.floor(m / 60), m % 60); };
    const pace = pacePerHour(), n = f.now, when = (m) => shinyWhen(m, f.w, pace);
    // The count names the shiny steering and the lists plan for: with a shiny berry eaten for it, the first battle only
    // the berry makes shiny when that comes first, with the next one that needs no berry under it
    let aim = null;
    try { aim = landNext(); } catch (err) { fault('landNext', err); }
    const bn = aim?.berry ? aim.n : null, hn = bn ?? n, bName = bn != null ? esc(itemName(aim.berry)) : '';
    let head = `<div class="cc-label"><span>${t.shNextLabel}</span>${helpBtn('shNext')}</div>`;
    if (f.live) head += sub(`<b class="cc-warn">${spark()} ${t.shOn} · ${nameOf(f.live.id)}</b>`);
    if (hn == null) head += sub(`<b>${t.shNone(num(SHINY_SCAN))}</b>`);
    else {
      // How far away, with one short line under it: when, and where it falls on this run.
      const k = hn - f.w, sh = adv && !special(adv) ? shinyStep(adv) : null;
      const bTip = bn != null ? esc(t.shOnlyBerry(itemName(aim.berry))) : '';
      const bi = bn != null ? `<img class="cc-hb" src="${esc(itemSrc(aim.berry))}" alt="${bTip}" title="${bTip}">` : '';
      head += `<div class="cc-hero"><b class="cc-big">${num(k)}</b><span>${bi}${k ? t.shAhead : t.shNextUp}</span></div>`;
      const where = !sh ? '' : sh.away?.length ? esc(t.shOnlyIn(sh.away.map(regionName))) : sh.i < 0 ? t.shNotRun : t.shStepHere(sh.i + 1, sh.i - Math.max(0, adv.node | 0));
      const eta = pace ? `<span title="${esc(t.shPace(Math.round(pace)))}">${t.shEta(hm(k / pace * HOUR))}</span>` : '';
      const line = [eta, where].filter(Boolean).join(' · ');
      if (line) head += sub(line);
      if (bn != null && n != null) head += sub(t.shPlainNext(num(n - f.w), bName));
    }
    const away1 = f.away.find((x) => x.plain);
    if (away1 && (hn == null || away1.n < hn)) head += sub(esc(t.shAwayFirst(num(away1.n - f.w), away1.away.map(regionName))));
    let have = 0;
    try { have = f.top ? Math.max(0, +NS.Game.itemCount(f.top[0]) || 0) : 0; } catch {}
    const EAT = { lasts: t.shEatLasts, at: t.shEatAt, soon: t.shEatSoon, none: t.shEatNone, failed: t.shEatFailed, nobag: t.shEatNoBag, miss: t.shEatMiss, place: () => t.renewPlace };
    const berry = f.top ? esc(itemName(f.top[0])) : '';
    // The switches: steering as the one switch row; under it, while it is on, two small toggles: picking for you and the
    // shiny berry (which, once on, also runs without steering, so it stays in view while it is on)
    const steerTip = t.shAutoTip(shinyLead) + '\n' + t.shAutoPickTip(shinyLead) + (f.top ? '\n' + t.shEatTip(itemName(f.top[0])) : '');
    const eat = (s, b = esc(itemName(s.key))) => (s.k === 'after' ? t.shEatAfter(b, esc(itemName(s.after))) : EAT[s.k](b, when(s.k === 'at' ? Math.max(s.n, f.w) : s.n)));
    const steer = tog('shauto', shinyAuto, t.shAuto) + (shinyAuto && catchState ? sub(eat(catchState)) : '')
      + (shinyAuto && drawState ? sub(eat(drawState)) : '');
    const pill = (act, on, label, tip) => `<button type="button" class="cc-ptog${on ? ' cc-on' : ''}" data-act="${act}" aria-pressed="${on}" title="${esc(tip)}">${on ? ico('check') : ''}${label}</button>`;
    let pills = shinyAuto ? pill('shautopick', shinyAutoPick, t.shAutoPick, t.shAutoPickTip(shinyLead))
      + pill('shfast', shinyFast, t.shFast, t.shFastTip(shinyLead)) : '', pillSub = '';
    // 闪果开关不依赖异色定位：只要游戏里有闪果就展示，避免两个都关时找不到入口
    const berryPill = () => {
      if (!f.top) return;
      const lasts = berryAuto && berryState?.k === 'lasts', eatTip = t.shEatTip(itemName(f.top[0])) + (lasts ? '\n' + eat(berryState, itemName(f.top[0])) : '');
      pills += pill('shberry', berryAuto, `<img class="cc-hb" src="${esc(itemSrc(f.top[0]))}" alt="">${t.shEatShort}`, eatTip);
      if (berryAuto && resting) pillSub = sub(t.renewRest);
      else if (berryAuto && berryState && !lasts) pillSub = sub(eat(berryState, berry));
    };
    // 后续异色不再单独列一块：场次切换（在「可以是哪只」里）已展示同样的未来场次与果子标记
    const list = shinyList(f).slice(0, SHINY_LIST);   // 预热带给之后场次的路线计算
    berryPill();
    const switches = `<div class="cc-sec"><div class="cc-label"><span>${t.autoLabel}</span>${helpBtn('shSteer', steerTip)}</div>${steer}${pills ? `<div class="cc-ptogs">${pills}</div>` : ''}${pillSub}</div>`;
    // 路闪策略：控制提前量、单只异色重开上限、特殊节点清场、联盟挂机与快速刷章节
    const leagueOpts = leaguesOpen();
    const leagueSel = leagueOpts.length
      ? `<select data-shcfg="league" aria-label="${esc(t.shCfgLeague)}" title="${esc(t.shCfgLeagueTip)}"><option value="">${esc(t.shCfgLeagueAuto)}</option>${leagueOpts.map((L) => `<option value="${L[0]}"${idleLeague === L[0] ? ' selected' : ''}>${esc(leagueName(L[0]))}</option>`).join('')}</select>`
      : `<span class="cc-dim">${esc(t.shCfgLeagueNone)}</span>`;
    // 快速刷章节：大章节（地区）→ 小章节（章节）两级选择
    const fchs = fastChapterList();
    const fchNow = fchs.length ? fastChapter() : null;
    const fastSel = shinyFastCh != null && fchs.includes(shinyFastCh) ? shinyFastCh : fchNow;
    const fastGroups = new Map();
    for (const ch of fchs) {
      const reg = regionOfCh(ch) || '';
      if (!fastGroups.has(reg)) fastGroups.set(reg, []);
      fastGroups.get(reg).push(ch);
    }
    const fastTree = fastGroups.size ? `<div class="cc-fasttree">
      <div class="cc-fasthead"><span title="${esc(t.shFastPickTip)}">${t.shFastChapter}</span><b>${fastSel != null ? esc(chapterName(fastSel)) : '—'}</b></div>
      <div class="cc-fastgroups">${[...fastGroups].map(([reg, list]) => {
        const open = fastOpenReg === reg, cur = list.find((ch) => ch === fastSel);
        return `<div class="cc-fastgrp${open ? ' cc-open' : ''}"><button type="button" class="cc-fastgbtn" data-fast-reg="${esc(reg)}" aria-expanded="${open}"><span>${esc(regionName(reg) || reg)}</span>${cur != null ? `<small>${esc(chapterName(cur))}</small>` : ''}${ico('down')}</button>${open ? `<div class="cc-fastlist">${list.map((ch) => `<button type="button" class="cc-fastit${ch === fastSel ? ' cc-sel' : ''}" data-fast-pick="${ch}" aria-pressed="${ch === fastSel}">${esc(chapterName(ch))}${ch === (ADV()?.chapter | 0) ? `<span class="cc-dim">${t.shFastNow}</span>` : ''}</button>`).join('')}</div>` : ''}</div>`;
      }).join('')}</div>
    </div>` : `<div class="cc-fasttree"><div class="cc-fasthead"><span>${t.shFastChapter}</span><b class="cc-dim">${t.shFastNoCh}</b></div></div>`;
    const strategy = `<div class="cc-sec"><div class="cc-label"><span>${t.shCfg}</span>${helpBtn('shCfg')}</div>
      <div class="cc-poprow"><span title="${esc(t.shCfgLeadTip)}">${t.shCfgLead}</span><span><input class="cc-num" type="number" min="5" max="200" step="5" inputmode="numeric" data-shcfg="lead" value="${shinyLead}" title="${esc(t.shCfgLeadTip)}"><span class="cc-dim">${t.shCfgLeadUnit}</span></span></div>
      <div class="cc-poprow"><span title="${esc(t.shCfgTriesTip)}">${t.shCfgTries}</span><span><input class="cc-num" type="number" min="1" max="50" step="1" inputmode="numeric" data-shcfg="tries" value="${shinyTries}" title="${esc(t.shCfgTriesTip)}"><span class="cc-dim">${t.shCfgTriesUnit}</span></span></div>
      <div class="cc-poprow"><span title="${esc(t.shCfgLeagueTip)}">${t.shCfgLeague}</span><span>${leagueSel}</span></div>
      ${fastTree}
      ${tog('shsound', shinySound, t.shCfgSound, t.shCfgSoundTip)}
      ${tog('shclean', shinyClean, t.shCfgClean, t.shCfgCleanTip)}
      <div class="cc-poprow"><span title="${esc(t.shCfgCleanTip)}">${t.shCfgCleanMax}</span><span><input class="cc-num" type="number" min="1" max="50" step="1" inputmode="numeric" data-shcfg="cleanMax" value="${shinyCleanMax}"${shinyClean ? '' : ' disabled'} title="${esc(t.shCfgCleanTip)}"><span class="cc-dim">${t.shCfgCleanMaxUnit}</span></span></div>
    </div>`;
    const chips = [...shinyPicks].map((id, i) => `<button class="cc-chip" type="button" data-shpick="${id}" title="${esc([rawName(id), shinyHeldTip(id)].filter(Boolean).join(' · '))}">${shinyPicks.size > 1 ? `<span class="cc-chip-grip" title="${esc(t.shTargetDrag)}" aria-hidden="true">${ico('grip')}</span><b class="cc-chip-n">${i + 1}</b>` : ''}<span class="cc-sp">${spr(id, 22, 20, true)}</span>${nameOf(id)}${ico('x')}</button>`).join('');
    const addChip = `<button class="cc-chip cc-add${shSearchOpen ? ' cc-on' : ''}" type="button" data-shadd aria-expanded="${shSearchOpen}">${ico('plus')}${t.shAdd}</button>`;
    const targets = `<div class="cc-sec"><div class="cc-label"><span>${t.shTargets}</span>${helpBtn('shTargets')}</div><div class="cc-chips">${chips}${addChip}</div></div>`;
    // What a shiny can be wherever steering can still put it, one row per evolution line, to pick from: steering goes
    // for a pick alone with that shiny, and for the targets otherwise. Lines worth catching by default, or all. Above
    // it, the shinies to pick for: the next one, then the others in the list ahead, those only a shiny berry makes shiny
    // while one is in the bag. A pick for one of those has steering eat a berry for it.
    let where = '';
    const ln = aim;
    const canBeOpen = () => foldOpenState()[CANBE_FOLD] === true;
    if (ln && !shRoutesDone) {
      shinyWork(shRoutes([ln, ...list.map((h) => ({ n: h.n, mult: h.plain || !f.top ? 1 : +f.top[1].mult || 1 }))]), () => true, () => { shRoutesDone = true; });
      where = `<div class="cc-sec" data-fold-name="${CANBE_FOLD}"><div class="cc-label cc-wrapl"><span>${t.shCanBe}</span>${helpBtn('shOpts', t.help.shOpts)}</div>${canBeOpen() ? `<div class="cc-empty">${t.shWorking}</div>` : ''}</div>`;
    } else if (ln && !canBeOpen()) {
      where = `<div class="cc-sec" data-fold-name="${CANBE_FOLD}"><div class="cc-label cc-wrapl"><span>${t.shCanBe}</span>${helpBtn('shOpts', t.help.shOpts)}</div></div>`;
    } else if (ln) {
      const bm = f.top ? +f.top[1].mult || 1 : 1, more = new Map();
      for (const h of [...f.ahead, ...f.away]) if (h.plain || have > 0) more.set(h.n, h.plain ? { n: h.n, mult: 1, berry: null } : { n: h.n, mult: bm, berry: f.top[0] });
      const turnsAll = [ln, ...[...more.values()].filter((x) => x.n > ln.n).sort((a, b) => a.n - b.n)];
      // 没有可抓且未收集宝可梦的场次直接不显示
      const turns = shRoutesDone ? turnsAll.filter((x) => choiceFor(x.n) || shCatches(x.n, x.mult)) : turnsAll;
      if (shRoutesDone && !turns.length) where = '';
      else {
      const shownTurns = turns.slice(0, shListOpen ? SHINY_LIST : SHINY_SHOW);
      const sel = shownTurns.find((x) => x.n === shinyOptN) || shownTurns[0];
      const wn = sel.n, chosen = choiceFor(wn), d = wn - wildAfterMove();
      let r = { rows: [], opts: [], ahead: [], worth: 0, all: 0, pick: null, failed: true };
      // The next 24 hours join once they are worked out; until then no species is said to be out of reach
      const ready = laterReady(wn, sel.mult);
      if (!ready) { const key = laterKey(wn); shinyWork(laterSteps(wn, sel.mult), () => !laterHeld() && laterKey(wn) === key); }
      try { r = shinyRows(wn, sel.mult, true, ready); } catch (err) { fault('shinyRows', err); }
      // 同一个候选列表，过滤已收集的异色和抓不住的，再按热度优先或目标优先排序
      const allRows = (r.rows || []).filter((o) => !shinyHeld(o.id) && (o.ok || (o.berry && !o.lack)));
      const matchedRows = allRows.filter(shinyOptMatch);
      const ordered = shinyOptView === 'heat'
        ? [...matchedRows].sort((a, b) => (b.heat || 0) - (a.heat || 0) || (b.ok - a.ok) || (b.p || 0) - (a.p || 0) || a.id - b.id)
        : [...matchedRows].sort((a, b) => (b.base === r.pick) - (a.base === r.pick) || (a.target ?? 1e9) - (b.target ?? 1e9) || (b.ok - a.ok) || (b.p || 0) - (a.p || 0) || (a.at ?? 0) - (b.at ?? 0) || a.id - b.id);
      const pages = Math.max(1, Math.ceil(ordered.length / SHINY_REC));
      shinyOptPage = Math.max(0, Math.min(shinyOptPage, pages - 1));
      const pageRows = ordered.slice(shinyOptPage * SHINY_REC, (shinyOptPage + 1) * SHINY_REC);
      // A row: the name and chance, then the region whose Shiny Pokédex it counts in, the guide rank, the draw berries it
      // needs, the capture berry and an owned shiny as marks before where and when; one this battle gives only later
      // starts with what differs then (time of day, weather, tide) and when. The full place, route included, is its title.
      // A draw berry steering does not eat says when to eat one for this battle.
      const cueName = (k) => (k === 'clear' ? t.shClear : cond(k).name), eatAt = eatSpan(pace);
      const eatWhen = wn - f.w <= eatAt ? t.shBerryNow : t.shBerryAt(when(wn - eatAt));
      // Each row's region tag (shinyDexOf): gold while that Shiny Pokédex lacks the species, its count and how many more
      // raise the bonus a step in the title; grey once it has it, and for one counting in none
      const sdx = shinyDexBy();
      const dexTag = (id) => {
        const x = shinyDexOf(id, sdx);
        if (!x) return '';
        const reg = regionName(x.key), tip = !x.d ? t.shDexNone(reg) : x.got ? t.shDexHave(reg, x.d.n, x.d.all) : t.shDexNew(reg, x.d.n, x.d.all, x.d.need);
        return `<span class="cc-sdx${x.d && !x.got ? ' cc-new' : ''}" title="${esc(tip)}">${esc(reg)}</span>`;
      };
      const rows = pageRows.map((o) => {
        const on = o.base === r.pick, label = on ? t.shUnchoose : t.shChoose;
        // Line two wraps only between its parts, never inside "battles 1–3"
        const nw = (s) => `<span class="cc-nw">${s}</span>`;
        const when = o.stay != null ? t.shThisRun(o.stay + 1) : t.shFresh(o.from + 1, o.to + 1);
        const span = o.at ? (o.until ? t.shLaterSpan(fmtAt(o.at), fmtAt(o.until, o.at)) : t.shLaterFrom(fmtAt(o.at))) : '';
        const cue = o.at ? `${o.keys.map((k) => (k === 'clear' ? condIcon(k, t.shClear, '🌤️') : condIcons([k]))).join('')}${nw(span)} · ` : '';
        const place = o.stay != null ? nw(when) : `${nw(esc(placeName(o.ch)))} · ${nw(when)}${!o.at && d >= o.from && d <= o.to ? ` · ${nw(`<span class="cc-okc">${t.shFreshNow}</span>`)}` : ''}`;
        const full = (o.at ? `${[...o.keys.map(cueName), span].join(' · ')} · ` : '') + (o.stay != null ? when : `${placeName(o.ch)} · ${tr(o.step.name || '')} · ${when}`);
        const tierName = o.tier ? (t.shRarity[o.tier] || o.tier) : '';
        const rarity = tierName ? `<span class="cc-rk cc-rar" data-tier="${esc(o.tier)}" title="${esc(t.shOptRarityTip(tierName))}">${esc(tierName)}</span>` : '';
        const heatVal = Math.round((+o.heat || 0) * 100) / 100;
        const heat = heatVal > 0 ? `<span class="cc-rk cc-heat" title="${esc(t.shOptHeatTip)}">${esc(t.shOptHeat(heatVal))}</span>` : '';
        // One the wild rarely gives, with its best share on hover, and a special form, with the species it is a form of
        const scarce = o.scarce != null ? `<span class="cc-rk cc-scarce" title="${esc(t.shOptScarceTip(o.scarce > 0 ? pctText(o.scarce / 100) : ''))}">${t.shOptScarce}</span>` : '';
        const form = o.form != null ? `<span class="cc-rk cc-form" title="${esc(t.shOptFormTip(rawName(o.form)))}">${t.shOptForm}</span>` : '';
        // One that Mega Evolves, as it is or once evolved: the game's Mega symbol, which Megas in its title
        const mega = o.mega ? `<img class="cc-bi cc-mega" src="${esc(GAME_PX.mega)}" width="16" height="16" alt="" title="${esc(megaTip(o))}">` : '';
        const draws = (o.draws || []).map((k) => {
          const auto = shinyAuto && heldCount(k, o.ch != null ? regionOfCh(o.ch) : null) > 0, b = itemName(k);
          return `<img class="cc-bi${auto ? '' : ' cc-need'}" src="${esc(itemSrc(k))}" width="16" height="16" alt="" title="${esc(auto ? (on ? t.shCatchEat(b) : t.shDrawEat(b)) : `${t.shCatchBerry(b)} · ${eatWhen}`)}">`;
        }).join('');
        const bn = o.berry ? itemName(o.berry) : '', btip = o.eat ? (on ? t.shCatchEat(bn) : t.shDrawEat(bn)) : o.lack ? t.shCatchLack(bn) : t.shCatchBerry(bn);
        const berry = o.ok ? '' : `<img class="cc-bi${o.eat ? '' : ' cc-need'}" src="${esc(itemSrc(o.berry))}" width="16" height="16" alt="" title="${esc(btip)}">`;
        // A shiny held of it, or of its family (which evolves or breeds into it), marked plainly
        const owned = shinyHeldMark(o.id);
        const inTgt = shinyPicks.has(o.id);
        const tgtBtn = `<button class="cc-radd cc-tgt${inTgt ? ' cc-in' : ''}" type="button" data-shpick="${o.id}" aria-pressed="${inTgt}" title="${esc(inTgt ? t.shPickTargeted : t.shPickTarget)}">${ico(inTgt ? 'check' : 'plus')}<span>${t.shTargetShort}</span></button>`;
        return `<li class="cc-qi cc-ri${on ? ' cc-chosen' : ''}"><span class="cc-sp">${spr(o.id, 32, 28, true)}</span><span class="cc-qn"><b class="cc-oname"><span class="cc-nm">${nameOf(o.id)}</span>${o.target != null ? `<span class="cc-chip-n">${o.target + 1}</span>` : ''}<span class="cc-dim" title="${esc(t.shOptShareTip(rawName(o.id)))}">${t.shOptShare(pctText(o.p))}</span></b><small class="cc-wrap" title="${esc(full)}">${dexTag(o.id)}${rarity}${heat}${scarce}${form}${mega}${draws}${berry}${owned}${cue}${place}${o.places > 1 ? ` · ${nw(t.shMorePlaces(o.places - 1))}` : ''}</small></span><span class="cc-rowacts">${tgtBtn}<button class="cc-radd cc-pick${on ? ' cc-in' : ''}" type="button" data-shchoose="${on ? chosen : o.id}" data-shn="${wn}"${!on && o.draws ? ` data-shdraw="${esc(o.draws.join(','))}"` : ''} title="${label}">${ico(on ? 'x' : 'check')}<span>${label}</span></button></span></li>`;
      }).join('');
      const pager = pages > 1 ? `<div class="cc-pages"><button class="cc-radd" type="button" data-shopt-page="-1"${shinyOptPage ? '' : ' disabled'} aria-label="${t.dexPrev}">${ico('left')}</button><span>${t.dexPage(shinyOptPage + 1, pages)}</span><button class="cc-radd" type="button" data-shopt-page="1"${shinyOptPage < pages - 1 ? '' : ' disabled'} aria-label="${t.dexNext}">${ico('right')}</button></div>` : '';
      // The pick shows as its row; a line names it, to cancel, while that row is on another page or not listed
      const offPage = chosen != null && !pageRows.some((o) => o.base === r.pick);
      // A pick of yours can be held (holdFor): its switch, and once on, where battles pass (Stay put, or a region and
      // then its chapter) and the League waited in, as the Battles page's region buttons
      const own = choiceAt(wn), leagues = own?.id && !own.auto ? leaguesOpen() : [], held = leagues.length > 0 && !!own.hold;
      let holdUi = leagues.length ? tog('shhold', held, t.shHold, t.shHoldTip(shinyLead), ` data-shn="${wn}"`) : '';
      if (held) {
        const idleSeg = (attr, items, on) => `<div class="cc-seg cc-wide cc-turns">${items.map(([k, label]) => `<button type="button" ${attr}="${esc(String(k))}"${k === on ? ' class="cc-sel"' : ''}>${esc(label)}</button>`).join('')}</div>`;
        const wild = wildChapters(), wsel = holdWild(), wreg = wsel == null ? '' : regionOfCh(wsel), lsel = (leagues.find((L) => L[0] === idleLeague) || leagues[0])[0];
        holdUi += `<div class="cc-idle"><span>${t.shIdleWild}</span>${idleSeg('data-idle-reg', [['', t.shIdleStay], ...[...new Set(wild.map(regionOfCh))].map((k) => [k, regionName(k)])], wreg)}`
          + (wsel == null ? '' : idleSeg('data-idle-wild', wild.filter((ch) => regionOfCh(ch) === wreg).map((ch) => [ch, chapterName(ch)]), wsel))
          + `<span>${t.shIdleLeague}</span>${idleSeg('data-idle-league', leagues.map((L) => [L[0], regionName(regionOfCh(L[0]))]), lsel)}</div>`;
      }
      const pick = (offPage ? sub(`${esc((choiceAt(wn)?.auto ? t.shPickedAuto : t.shPicked)(rawName(chosen)))} <button class="cc-link" type="button" data-shchoose="${chosen}" data-shn="${wn}">${t.shUnchoose}</button>`) : '')
        + holdUi
        + (chosen != null && !shinyAuto ? sub(esc(t.shChoiceOff), ' cc-warn') : '');
      const awayAt = shinyElsewhere(wn, sel.mult);
      // The title in a few words: the berry it needs as the game's icon, and where else
      const bTip = sel.berry ? esc(t.shOnlyBerry(itemName(sel.berry))) : '';
      const label = t.shCanBe + (sel.berry ? ` <img class="cc-hb" src="${esc(itemSrc(sel.berry))}" alt="${bTip}" title="${bTip}">` : '') + (awayAt ? esc(t.shWhenAway(awayAt.map(regionName))) : '');
      // Each battle to choose by how far it is, with time, berry and pick in its tooltip
      const turnTip = (x) => {
        const a = shinyElsewhere(x.n, x.mult), c = choiceFor(x.n);
        return [when(x.n), x.berry ? t.shOnlyBerry(itemName(x.berry)) : '', a ? t.shOnlyIn(a.map(regionName)) : '',
          c ? `${c.auto ? t.shPickedAuto : t.shPicked}${rawName(c.id)}` : ''].filter(Boolean).join(' · ');
      };
      // Two to a row: how far, the berry it needs, then a pick's check
      const turnSeg = shownTurns.length > 1 ? `<div class="cc-seg cc-wide cc-turns cc-grid2">${shownTurns.map((x) => {
        const c = choiceFor(x.n);
        return `<button type="button" data-shopt-n="${x.n}"${x === sel ? ' class="cc-sel"' : ''} title="${esc(turnTip(x))}"><span class="cc-tl">${t.shToGo(num(x.n - f.w))}</span><span class="cc-ts">${x.berry ? `<img src="${esc(itemSrc(x.berry))}" width="14" height="14" alt="">` : ''}</span><span class="cc-ts">${c ? ico('check') : ''}</span></button>`;
      }).join('')}</div>` : '';
      const moreTurns = turns.length > SHINY_SHOW ? `<button class="cc-link cc-listmore" type="button" data-act="shlist">${shListOpen ? t.shListLess : t.shListMore(turns.length - SHINY_SHOW)}</button>` : '';
      const sort = `<div class="cc-shsort"><span>${esc(t.shOptCount(matchedRows.length))}</span><select data-shopt-sort aria-label="${esc(t.shOptSort)}">${[['heat', t.shOptSortHeat], ['all', t.shOptSortTarget]].map(([v, l]) => `<option value="${v}"${v === shinyOptView ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
      const search = `<div class="cc-dexbar"><input class="cc-search" type="search" autocomplete="off" data-shopt-q value="${esc(shinyOptQuery)}" placeholder="${esc(t.shOptSearch)}" aria-label="${esc(t.shOptSearch)}"></div>`;
      const opts = ordered.length ? `<ol class="cc-q">${rows}</ol>${pager}` : ready ? `<div class="cc-empty">${esc(shinyOptQuery.trim() && allRows.length ? t.shOptSearchNone(shinyOptQuery.trim()) : t.shOptNoUncollected)}</div>` : '';
      where = `<div class="cc-sec" data-fold-name="${CANBE_FOLD}"><div class="cc-label cc-wrapl"><span>${label}</span>${helpBtn('shOpts', t.help.shOpts)}</div>${turnSeg}${moreTurns}${search}${sort}${pick}${opts ? `<div class="cc-optlist">${opts}</div>` : ''}${ready ? '' : `<div class="cc-empty">${t.shLaterWorking}</div>`}</div>`;
      }
    }
    // 计划预览：当前下一只异色的安排、原地/换章命中概率与期望尝试次数
    let preview = '';
    try {
      const pv = shinyPlanInfo();
      if (!pv || pv.none) {
        preview = `<div class="cc-sec"><div class="cc-label"><span>${t.shPvTitle}</span>${helpBtn('shPv')}</div><div class="cc-empty">${esc(!pv || pv.none === 'target' ? t.shPvNoTarget : t.shPvNoPlan)}</div></div>`;
      } else {
        const pct = (p) => pctText(Math.max(0, Math.min(1, +p || 0)));
        const tries = (p) => { const n = +p > 0 ? Math.ceil(1 / +p) : null; return n == null ? '—' : String(n); };
        const eta = pace ? hm(pv.k / pace * HOUR) : '';
        const headLine = `${t.shPvNow}${t.shPvAct[pv.kind] || pv.kind}${pv.who ? ` · ${pv.who}` : ''}`;
        const lines = [headLine, t.shPvDist(num(pv.k), eta) + (pv.far ? ` · ${t.shPvFar(shinyLead)}` : '')];
        if (pv.live != null) lines.push(t.shPvLive(rawName(pv.live)));
        lines.push(pv.stay ? t.shPvStay(pv.stay.i + 1, pct(pv.stay.g || pv.stay.p), tries(pv.stay.g || pv.stay.p)) : t.shPvStayNone);
        lines.push(pv.move ? t.shPvMove(placeName(pv.move.ch), pv.move.j + 1, pct(pv.move.g || pv.move.p), tries(pv.move.g || pv.move.p)) : t.shPvMoveNone);
        if (pv.later && (!pv.move || (pv.later.g || 0) > (pv.move.g || 0))) lines.push(t.shPvLater(pv.later.j, placeName(pv.later.ch), pct(pv.later.g || pv.later.p)));
        preview = `<div class="cc-sec"><div class="cc-label"><span>${t.shPvTitle}</span>${helpBtn('shPv')}</div>${lines.map((s) => `<div class="cc-sub">${esc(s)}</div>`).join('')}</div>`;
      }
    } catch (err) { fault('shiny preview', err); }

    // 果子计划：闪果/捕获果/诱导果库存与接下来需求
    let berryPlan = '';
    try {
      const bp = shinyBerryPlan(), lack = bp.top ? Math.max(0, bp.need - bp.top.held) : 0;
      const item = (x) => `<span${x.held ? '' : ' class="cc-warn"'}>${esc(x.name)} ×${x.held}</span>`;
      const shinyLine = bp.top
        ? `${bp.active ? `${esc(t.shBpActive(Math.ceil(bp.active.left / 60000)))} · ` : ''}${esc(t.shBpNeed(bp.need, bp.top.held))}${lack ? ` · <b class="cc-warn">${esc(t.shBpLack(lack))}</b>` : ''}`
        : `<span class="cc-warn">${esc(t.shBpNoShiny)}</span>`;
      berryPlan = `<div class="cc-sec"><div class="cc-label"><span>${t.shBpTitle}</span>${helpBtn('shBp')}</div>
        <div class="cc-poprow"><span>${esc(bp.top ? bp.top.name : t.shBpShiny)}</span><b>${bp.top ? `×${bp.top.held}` : '—'}</b></div>
        <div class="cc-sub">${shinyLine}</div>
        <div class="cc-poprow"><span>${t.shBpCap}</span><span>${bp.caps.length ? bp.caps.map(item).join(' · ') : esc(t.shBpCapNone)}</span></div>
        <div class="cc-poprow"><span>${t.shBpDraw}</span><span>${bp.draws.length ? bp.draws.map(item).join(' · ') : esc(t.shBpDrawNone)}</span></div>
      </div>`;
    } catch (err) { fault('shiny berry plan view', err); }

    // 路闪统计
    let statsHtml = '';
    try {
      const st = shinyStats && shinyStats.who === trainerKey() ? shinyStats : null;
      const total = st?.caughtTotal || 0, battles = st?.battles || 0;
      const recent = (st?.caught || []).filter((c) => c.t).slice(-3).reverse().map((c) => `${nameOf(c.id)} ${fmtAt(c.t)}`).join(' · ');
      statsHtml = `<div class="cc-sec"><div class="cc-label"><span>${t.stTitle}</span><button class="cc-link" type="button" data-act="shstatsclear">${t.stClear}</button>${helpBtn('shStat')}</div>
        <div class="cc-poprow"><span>${t.stCaught}</span><b>${num(total)}</b></div>
        ${recent ? `<div class="cc-sub">${esc(t.stRecent + recent)}</div>` : ''}
        <div class="cc-poprow"><span>${t.stBattles}</span><b>${num(battles)}</b></div>
        <div class="cc-poprow"><span>${t.stRestarts}</span><b>${num(st?.restarts || 0)}</b></div>
        <div class="cc-poprow"><span>${t.stBerries}</span><b>${esc(t.stBerryFmt(num(st?.shinyBerries || 0), num(st?.captureBerries || 0), num(st?.drawBerries || 0)))}</b></div>
        ${total && battles ? `<div class="cc-sub">${esc(t.stAvg(num(Math.round(battles / total))))}</div>` : ''}</div>`;
    } catch (err) { fault('shiny stats view', err); }

    // 自动控制：谁在控制、谁在等待，单项独立开关
    const modeNow = autoMode(), modeLabel = modeNow ? t.modes[replayModes.includes(modeNow) ? 'replay' : modeNow] : '';
    const loopOn = (() => { try { return !!globalThis.SpiderLoopActive?.(); } catch { return false; } })();
    const whoNow = landing ? t.ctlSteer : runShiny ? t.ctlRun : modeNow ? modeLabel : loopOn ? t.ctlLoop : (berryAuto && !resting) ? t.ctlBerry : t.ctlIdle;
    const whyNow = landing ? t.ctlWaitSteer : runShiny ? t.ctlWaitRun : '';
    const controlPills = pill('shauto', shinyAuto, t.shAuto, t.shAutoTip(shinyLead))
      + pill('shfast', shinyFast, t.shFast, t.shFastTip(shinyLead))
      + (f.top ? pill('shberry', berryAuto, t.shEatShort, t.shEatTip(itemName(f.top[0]))) : '')
      + (modeNow ? `<button class="cc-ptog" type="button" data-act="shmodeoff">${esc(t.ctlPauseMode(modeLabel))}</button>` : '');
    const control = `<div class="cc-sec"><div class="cc-label"><span>${t.ctlTitle}</span>${helpBtn('shCtl')}</div>
      <div class="cc-poprow"><span>${t.ctlWho}</span><b>${esc(whoNow)}</b></div>
      ${whyNow ? `<div class="cc-sub cc-warn">${esc(whyNow)}</div>` : ''}
      <div class="cc-ptogs">${controlPills}</div>
      <div class="cc-sub">${esc(t.ctlHint)}</div></div>`;

    // 版本公式自检
    let formula = '';
    try {
      const fc = shinyFormulaCheck(), bad = fc.checks.filter((x) => !x.ok);
      const labels = { fixed: t.fcFixed, rate: t.fcRate, catch: t.fcCatch, trade: t.fcTrade, berry: t.fcBerry, save: t.fcSave };
      const chips = fc.checks.map((x) => `<span class="${x.ok ? 'cc-ok' : 'cc-bad'}">${x.ok ? '✓' : '✕'} ${esc(labels[x.k] || t.fcErr)}</span>`).join('');
      const prevT = fc.prev?.at ? fmtAt(fc.prev.at) : '';
      const base = fc.drift
        ? `<div class="cc-sub cc-warn">${esc(t.fcDrift(prevT))} <button class="cc-link" type="button" data-act="shsigack">${esc(t.fcAck)}</button></div>`
        : `<div class="cc-sub">${esc(t.fcBase)}</div>`;
      formula = `<div class="cc-sec"><div class="cc-label"><span>${t.fcTitle}</span>${helpBtn('shFc')}</div>
        <div class="cc-poprow"><span>${esc(bad.length ? t.fcBad(bad.length) : t.fcOk(fc.checks.length))}</span></div>
        <div class="cc-fc">${chips}</div>${base}</div>`;
    } catch (err) { fault('shiny formula check', err); }

    const logLines = shinyLogText();
    const log = `<div class="cc-sec"><div class="cc-label"><button class="cc-foldbtn" type="button" data-act="shlog" aria-expanded="${shLogOpen}">${ico('down')}<span>${t.shLogTitle}</span><span class="cc-meta">${shinyLog.length}</span></button><button class="cc-link" type="button" data-shlog-copy>${t.shLogCopy}</button><button class="cc-link" type="button" data-shlog-clear>${t.shLogClear}</button></div>${shLogOpen ? `<pre class="cc-shlog">${esc(logLines || t.shLogEmpty)}</pre>` : ''}</div>`;
    return `<div class="cc-sec">${head}</div>` + switches + strategy + preview + targets + where + berryPlan + statsHtml + control + formula + log;
  }

  // ---------- Automatic daycare ----------
  const BREED_CONFIG = 'autoBreed:';
  const BREED_RUN = 'pcgAutoBreedRun';
  const BREED_SLOTS = 4;
  const BREED_PARENT_SLOTS = [1, 6, 7, 8];
  let breedRun = null, breedTrainer = '', breedBusy = false, breedMessage = '', breedRetryAt = 0;
  let breedRestorePending = true;
  let breedStopEpoch = 0;
  let breedSpeedAt = 0, breedSpeedMessage = '';
  let breedSpeedEpoch = 0;
  const BREED_SPEED = 'autoBreedSpeed:';
  const breedSpeedConfig = (who) => {
    const saved = store.get(BREED_SPEED + who, null);
    return { on: saved?.on === true, factor: Math.min(1000, Math.max(1, Math.floor(+saved?.factor || 10))) };
  };

  function breedIds(config) {
    return Array.from({ length: 9 }, (_, i) => typeof config?.[i] === 'string' ? config[i] : '');
  }

  // The extra parent slots follow the original six fields so existing saved rosters retain their training slots.
  const breedRoster = (ids) => ({ ditto: ids[0], parents: BREED_PARENT_SLOTS.map((slot) => ids[slot]).filter(Boolean), training: ids.slice(2, 6) });
  const breedSupports = (game) => typeof game.penSupports === 'function';
  const breedGuests = (game) => game.penGuests?.() ?? game.S.pension?.mons ?? [];
  const breedDittoSlot = (game) => typeof game.penLay === 'function' && typeof game.toLay === 'function';
  // Keep the game's current Ditto and helper arrangement, including locked helpers.
  const breedDittoReady = (game, uid) => breedSupports(game)
    ? !!game.pensionDitto?.()
    : game.pensionDitto()?.uid === uid;

  function breedSaveRun() {
    document.documentElement.dataset.pcgAutoBreed = breedRun ? '1' : '0';
    try {
      if (breedRun) sessionStorage.setItem(BREED_RUN, JSON.stringify(breedRun));
      else sessionStorage.removeItem(BREED_RUN);
    } catch {}
  }

  function breedStop(message) {
    breedStopEpoch++;
    breedSpeedEpoch++;
    breedSpeedAt = 0;
    breedSpeedMessage = '培育加速已停止';
    breedRun = null;
    breedRetryAt = 0;
    breedMessage = message;
    breedSaveRun();
  }

  function breedProfile() {
    if (document.body?.classList.contains('titled') || NS?.Cloud?.checking || NS?.CatchUp?.launching) return '';
    const who = NS?.Game?.S?.trainer ? trainerKey() : '';
    if (!who || who === breedTrainer) return who;
    if (breedTrainer) breedStop('已切换存档');
    breedTrainer = who;
    breedRestorePending = false;
    try {
      const saved = JSON.parse(sessionStorage.getItem(BREED_RUN));
      if (saved?.who === who && (saved.phase === 'breed' || saved.phase === 'train')) {
        breedRun = { who, phase: saved.phase, ids: breedIds(saved.ids) };
      }
    } catch {}
    breedSaveRun();
    return who;
  }

  function breedSupported(game) {
    return ['penOpen', 'pensionUnlocked', 'pensionEggGoal', 'eggReady', 'eggRate', 'toPension',
      'fromPension', 'reorderPension', 'isDup', 'sandbox', 'openEgg', 'hatchEgg', 'feedDittoBerry', 'usePensionBerry', 'itemCount', 'save']
      .every((key) => typeof game?.[key] === 'function');
  }

  function breedCanAct(run, game) {
    return breedRun === run && NS.Game === game && trainerKey() === run.who && ownsGameLock() &&
      !document.hidden && !document.body?.classList.contains('titled') && !NS.Cloud?.checking &&
      !NS.CatchUp?.held && !NS.CatchUp?.pending && !NS.CatchUp?.busy && !NS.CatchUp?.launching;
  }

  function breedValidate(game, ids, owned = heldMons()) {
    const { ditto: configuredDitto, parents: parentIds, training } = breedRoster(ids);
    const dittoId = (breedSupports(game) && game.pensionDitto?.()?.uid) || configuredDitto;
    if (!breedSupports(game) && ids[BREED_PARENT_SLOTS.at(-1)]) return '旧版培育屋最多支持 3 只亲代，请清空亲代 4';
    if (!dittoId || !parentIds.length || training.some((uid) => !uid)) return '请选择百变怪、至少 1 只产蛋亲代和 4 只练级精灵';
    if (new Set(parentIds).size !== parentIds.length) return '请为每个亲代位选择不同的精灵';
    if (new Set(training).size !== BREED_SLOTS) return '请选择 4 只不同的练级精灵';
    const byUid = new Map(owned.map((entry) => [entry.m.uid, entry]));
    for (const uid of new Set([dittoId, ...parentIds, ...training])) {
      const entry = byUid.get(uid);
      const name = entry ? rawName(entry.m.id) : '已选精灵';
      if (!entry || (entry.at && entry.at !== 'daycare')) return `${name}当前不可寄放，请检查 BOX、挖矿或交换状态`;
      if (game.S.team?.includes(uid)) return `请先将${name}移出出战队伍`;
    }
    const ditto = byUid.get(dittoId).m, parents = parentIds.map((uid) => byUid.get(uid).m);
    if (ditto.id !== game.DITTO || [...parentIds, ...training].some((uid) => byUid.get(uid).m.id === game.DITTO)) {
      return '百变怪只能选在百变怪栏';
    }
    const test = { ...game.S, pension: { ...game.S.pension, mons: [...parents.map((mon) => ({ mon })), { mon: ditto, sup: breedSupports(game) }] } };
    if (game.penSupports?.().some(({ mon }) => parentIds.includes(mon.uid) || training.includes(mon.uid))) return '亲代和练级精灵需从普通寄放位或 BOX 选择';
    const layers = new Set(eggLayers(test, parents));
    const invalid = parents.find((mon) => !layers.has(mon));
    if (invalid) return `${rawName(invalid.id)}当前无法产蛋，请更换亲代`;
    for (const [label, group] of [['产蛋亲代', [dittoId, ...parentIds]], ['练级名单', training]]) {
      const single = group.map((uid) => game.singleOf?.(byUid.get(uid).m.id)).filter(Boolean);
      if (new Set(single).size !== single.length) return `${label}中有无法同时寄放的精灵`;
    }
    return '';
  }

  function breedCapacity(game) {
    return game.pensionUnlocked() && game.penOpen('eggs') >= BREED_SLOTS && game.penOpen('slots') >= BREED_SLOTS;
  }

  function breedHasRoster(game, wanted) {
    const current = breedGuests(game).map(({ mon }) => mon.uid);
    return current.length === wanted.length && current.every((uid) => wanted.includes(uid));
  }

  // The game advances daycare before each move. Remove Ditto first and place it last so a different parent cannot lay mid-swap.
  function breedPlace(game, wanted) {
    const current = () => breedGuests(game);
    for (const { mon } of [...current()].sort((a, b) => Number(b.mon.id === game.DITTO) - Number(a.mon.id === game.DITTO))) {
      if (mon.id !== game.DITTO && wanted.includes(mon.uid)) continue;
      const result = game.fromPension(mon.uid);
      if (!result?.mon) throw new Error(`领回${rawName(mon.id)}失败：${result?.error || '游戏状态未更新'}`);
    }
    for (const uid of wanted) {
      if (current().some(({ mon }) => mon.uid === uid)) continue;
      const mon = game.S.mons?.find((entry) => entry.uid === uid);
      const result = game.toPension(uid);
      if (!result?.mon) throw new Error(`寄放${mon ? rawName(mon.id) : '所选精灵'}失败：${result?.error || '游戏状态未更新'}`);
    }
    if (!breedHasRoster(game, wanted)) {
      throw new Error('驻场精灵与名单不一致，请检查培育屋');
    }
  }

  function breedRefresh() {
    if (document.querySelector('#screen-pension.active, #screen-team.active')) NS.App?.refresh?.();
    else NS.App?.refreshHeader?.();
  }

  function breedPrepareDitto(game, uid) {
    if (!breedSupports(game)) return;
    if (breedDittoReady(game, uid)) return;
    const mon = game.getMon(uid);
    const dedicated = breedDittoSlot(game) && !mon?.shiny;
    // The native dedicated slot accepts ordinary Ditto; shiny Ditto uses a helper slot.
    if (dedicated) {
      if (game.S.pension.mons.some(({ mon }) => mon.uid === uid)) {
        const result = game.fromPension(uid);
        if (!result?.mon) throw new Error(result?.error || '无法领回百变怪');
      }
      const result = game.toLay(uid);
      if (!result?.mon || game.penLay()?.mon.uid !== uid) throw new Error(result?.error || '无法将百变怪放入专属位');
      breedRefresh();
      return;
    }
    if (game.penSupports().length >= game.penOpen('support')) throw new Error('辅助位已满，请在游戏里空出一个辅助位');
    if (breedGuests(game).some(({ mon }) => mon.uid === uid)) {
      // The game migrates a legacy Ditto on its next pension tick.
      if (!game.S.pension.supIn) { game.pensionTick(); if (breedDittoReady(game, uid)) { breedRefresh(); return; } }
      const result = game.fromPension(uid);
      if (!result?.mon) throw new Error(result?.error || '无法从普通寄放位领回百变怪');
    }
    const result = game.toPension(uid, Infinity, true);
    if (!result?.mon || !breedDittoReady(game, uid)) throw new Error(result?.error || '无法将百变怪放入辅助位');
    breedRefresh();
  }

  function breedHatchForms(egg, future) {
    const forms = NS.FORMS;
    const formNow = forms?.hatchForm?.(egg.id) ?? egg.id;
    if (!future) return [forms?.femaleHere?.(formNow, `h${egg.uid}`) ?? formNow];
    // Weather can differ when a future egg hatches; sex is fixed by its UID once laid.
    const weather = [formNow, egg.id, ...(forms?.LIST || []).filter((form) => form.base === egg.id && form.weather?.length).map((form) => form.id)];
    return [...new Set(weather.flatMap((id) => egg.uid ? [forms?.femaleHere?.(id, `h${egg.uid}`) ?? id]
      : [id, ...(forms?.LIST || []).filter((form) => form.female && form.base === id).map((form) => form.id)]))];
  }

  function breedHatchMon(game, egg, id) {
    const chapter = egg.place ? NS.STORY?.CHAPTERS?.findIndex((ch) => ch.steps?.some((step) => step.name === egg.place)) : -1;
    const reg = NS.FORMS?.regionOf?.(id) || egg.reg || (chapter >= 0 && NS.STORY.regionOf?.(chapter)?.key) || game.homeHere?.();
    return { id, reg, shiny: true };
  }

  function breedHatchRisk(game, state, egg, afterOpen = false) {
    const [id] = breedHatchForms(egg, false);
    const shiny = eggResult(state, { ...egg, id });
    // For server-rolled eggs, opening can resolve whether it is shiny without collecting it.
    if (!afterOpen && shiny === null && state.server && Number.isInteger(egg.k)) return false;
    return shiny !== false && game.isDup(breedHatchMon(game, egg, id));
  }

  // Feed only daycare progress counters. Native pensionTick settles family EXP, points and
  // the prepared egg using real time; support production and residency clocks stay unchanged.
  async function breedAdvance(run, game, extra, produce = false) {
    if (!(extra > 0)) return false;
    if (serverRolls()) { breedSpeedMessage = '云端结算模式，培育加速暂停'; return false; }
    if (typeof game.pensionTick !== 'function') { breedSpeedMessage = '缺少培育结算接口，加速暂停'; return false; }
    const save = game.S, pension = save.pension, epoch = breedSpeedEpoch;
    const fingerprint = () => {
      const state = eggRead();
      return state && JSON.stringify([state.next, state.charges, state.sd, state.twinRate,
        state.parents.map((mon) => [mon.uid, mon.id, !!mon.shiny])]);
    };
    const prepared = produce ? fingerprint() : null;
    // A real positive tick is required by the native engine, even with queued candy/egg progress.
    await new Promise((resolve) => setTimeout(resolve, 8));
    if (!breedCanAct(run, game) || game.S !== save || game.S.pension !== pension || epoch !== breedSpeedEpoch ||
      !breedSpeedConfig(run.who).on || (produce && (!prepared || fingerprint() !== prepared))) return false;
    const pen = game.S.pension, now = gameNow(), elapsed = now - (+pen.tick || now);
    if (!(elapsed > 0)) { breedSpeedMessage = '等待游戏时钟推进'; return false; }
    const goal = game.pensionEggGoal();
    if (produce && (!(goal > 0) || elapsed >= goal)) return false;
    const gain = Math.min(extra, Math.max(0, +NS.CONFIG.PENSION.OFFLINE_MS || 3600000));
    for (const guest of breedGuests(game)) guest.candy = (+guest.candy || 0) + gain;
    if (produce) {
      // At most one prepared batch (including native twins); reselect/refeed before another.
      pen.egg = (+pen.egg || 0) + Math.min(extra, Math.max(0, goal - (+pen.egg || 0) - elapsed));
    }
    for (const egg of pen.eggs) {
      if (Number.isFinite(egg.hatchAt) && egg.hatchAt > now) egg.hatchAt -= Math.min(extra, egg.hatchAt - now);
    }
    game.pensionTick();
    game.save();
    breedSpeedMessage = `培育加速 ${breedSpeedConfig(run.who).factor}× · 产蛋逐批检查，孵化与练级加速`;
    breedRefresh();
    return true;
  }

  // Preference only: an uncollectable shiny batch is still produced if no parent can do better.
  function breedCanCollectBatch(game, state, pending, targets) {
    const save = { ...state.save, mons: [...state.save.mons] };
    return game.sandbox(save, () => {
      const sequence = [...pending, ...targets];
      function check(index) {
        if (index === sequence.length) return true;
        return sequence[index].every((mon) => {
          if (!mon) return check(index + 1);
          if (game.isDup(mon)) return index < pending.length && check(index + 1);
          save.mons.push(mon);
          try { return check(index + 1); } finally { save.mons.pop(); }
        });
      }
      return check(0);
    });
  }

  function breedChoose(game, state, parents) {
    const projected = (egg) => breedHatchForms(egg, true).flatMap((id) => {
      const shiny = eggResult(state, { ...egg, id }), mon = breedHatchMon(game, egg, id);
      return shiny === null ? [mon, null] : shiny ? [mon] : [null];
    });
    const pending = [...state.eggs].sort((a, b) => a.hatchAt - b.hatchAt).flatMap(eggParts).map(projected).filter((forms) => forms.some(Boolean));
    const shinyCount = (batch) => batch.filter((forms) => forms.some(Boolean)).length;
    // Keep the configured priority even after the game moves a parent to another daycare position.
    // Prefer a parent whose shiny offspring can be collected; never discard a shiny opportunity.
    let fallback = null;
    for (const parent of parents) {
      const predict = (charges) => eggBatch(state, parent, state.next, charges).map(projected);
      const base = predict(state.charges);
      let best = base, berries = 0;
      for (let extra = 1; !state.server && state.charges + extra <= base.length; extra++) {
        const boosted = predict(state.charges + extra);
        if (shinyCount(boosted) > shinyCount(best)) { best = boosted; berries = extra; }
      }
      const choice = { parent, berries, count: base.length, shiny: state.server ? null : shinyCount(best) };
      fallback ||= choice;
      if (state.server) return fallback;
      if (choice.shiny < fallback.shiny) continue;
      const targets = eggBatch(state, parent, state.next, state.charges + berries).map((egg) =>
        breedHatchForms(egg, true).map((id) => breedHatchMon(game, egg, id)));
      if (breedCanCollectBatch(game, state, pending, targets)) return choice;
    }
    return fallback;
  }

  function breedSetLayer(game, state, parent) {
    const picked = eggParentAt(state, state.next);
    if (!picked) throw new Error('游戏未能识别下一颗蛋的亲代');
    if (picked.uid === parent.uid) return false;
    const index = breedGuests(game).findIndex(({ mon }) => mon.uid === picked.uid);
    if (index < 0) throw new Error('未找到目标亲代位置');
    game.reorderPension(parent.uid, index);
    const after = eggRead();
    if (!after || after.next !== state.next || eggParentAt(after, after.next)?.uid !== parent.uid) {
      throw new Error('亲代顺序未能通过蛋闪预测核对，请检查培育屋');
    }
    return true;
  }

  function breedAccel(game, goal, laid) {
    const berries = Object.entries(eggPension().BERRIES || {}).filter(([, berry]) => berry.minutes > 0)
      .sort((a, b) => a[1].minutes - b[1].minutes);
    let stockUsed = 0;
    try {
      while (stockUsed < 48) {
        const pen = game.S.pension;
        if (pen.eggs.length !== laid) break;
        const remaining = goal - (+pen.egg || 0) - Math.max(0, gameNow() - (+pen.tick || gameNow()));
        if (remaining <= 100) break;
        const stocked = berries.filter(([key]) => game.itemCount(key) > 0);
        const juice = Math.floor(pen.prep?.juice || 0) > 0 ? pen.prep.jv || game.support?.('juice') || 0 : 0;
        const gain = (berry) => {
          const base = berry.minutes * 60000;
          return base * (1 + (remaining > base ? juice : 0));
        };
        const choice = stocked.find(([, berry]) => gain(berry) >= remaining) || stocked.at(-1);
        if (!choice) break;
        const [key] = choice, before = game.itemCount(key);
        const result = game.usePensionBerry(key);
        if (game.itemCount(key) < before) stockUsed++;
        if (!result && pen.eggs.length === laid) throw new Error('加速果未生效，请检查培育屋');
        if (pen.eggs.length === laid && game.itemCount(key) >= before) throw new Error('加速果库存未更新，已停止喂果');
      }
      return stockUsed;
    } finally {
      if (stockUsed) game.save();
    }
  }

  async function breedCollect(game, uid, canAct, clearGuests = false) {
    const state = eggRead(), egg = state?.eggs.find((item) => item.uid === uid);
    if (!egg || !game.eggReady(egg) || !canAct()) return {};
    if (breedHatchRisk(game, state, egg)) return { protected: egg };
    const opened = await game.openEgg(uid);
    if (!canAct()) return {};
    if (!opened?.ok) return { wait: opened?.wait || 'retry' };
    const after = eggRead(), live = after?.eggs.find((item) => item.uid === uid);
    if (!live || !game.eggReady(live)) return {};
    if (breedHatchRisk(game, after, live, true)) return { protected: live };
    // A locked Ditto still breeds with training guests as soon as there is room. Clear them before freeing a full slot.
    if (clearGuests && breedSupports(game) && after.eggs.length >= BREED_SLOTS) {
      breedPlace(game, []);
      const settled = eggRead(), current = settled?.eggs.find((item) => item.uid === uid);
      if (!current) return {};
      if (breedHatchRisk(game, settled, current, true)) return { protected: current };
    }
    const result = game.hatchEgg(uid);
    if (!result || result.error) throw new Error(`收蛋失败：${result?.error || '游戏未确认孵化'}`);
    game.save();
    breedRefresh();
    return { result };
  }

  async function breedTick() {
    const who = breedProfile(), run = breedRun, game = NS?.Game;
    if (!who || !run || breedBusy) return;
    if (!breedCanAct(run, game)) {
      breedSpeedAt = 0;
      breedSpeedMessage = '培育加速暂停：等待当前标签页取得控制权并完成离线结算';
      return;
    }
    const speed = breedSpeedConfig(who), stamp = Date.now();
    const extra = speed.on ? Math.min(2000, Math.max(0, stamp - (breedSpeedAt || stamp))) * (speed.factor - 1) : 0;
    breedSpeedAt = stamp;
    breedSpeedMessage = speed.on ? speed.factor === 1 ? '培育倍率 1× · 按原速运行' : '等待安全培育步骤' : '培育加速未开启';
    breedBusy = true;
    let berryFed = 0;
    try {
      if (!breedSupported(game) || !breedCapacity(game)) throw new Error('需要解锁 4 个蛋位和 4 个寄放位');
      // Let a manual hatch finish before attempting to collect its egg.
      if (document.querySelector('#pen-eggs .pen-egg.hatching, #pen-eggs .pen-nest.hatching')) return;
      const pen = game.S.pension;
      const state = eggRead();
      if (!state) return;
      const readyEggs = state.eggs.filter((egg) => game.eggReady(egg));
      const protectedEggs = readyEggs.filter((egg) => breedHatchRisk(game, state, egg));
      const unavailable = new Set([...document.querySelectorAll('#pen-eggs [data-egg][disabled]')].map((node) => node.dataset.egg));
      const ready = readyEggs.find((egg) => !protectedEggs.includes(egg) && !unavailable.has(egg.uid));
      const protection = protectedEggs.length ? ` · ${protectedEggs.length} 颗成熟蛋暂缓收取（闪光可能转经验）` : '';
      if (ready) {
        if (Date.now() < breedRetryAt) return;
        const collected = await breedCollect(game, ready.uid, () => breedCanAct(run, game), true);
        if (collected.wait) {
          if (['off', 'auth'].includes(collected.wait)) throw new Error('收蛋需要登录游戏账号');
          breedRetryAt = Date.now() + 30_000;
          breedMessage = '暂时无法收蛋，30 秒后重试';
          return;
        }
        if (collected.protected) {
          breedMessage = `${rawName(collected.protected.id)}的蛋暂缓收取：闪光可能转成经验`;
        } else if (collected.result) {
          const { result } = collected;
          breedMessage = `已收取${rawName(result.mon?.id ?? result.id ?? ready.id)}${result.mon?.shiny ? '（闪光）' : ''}的蛋${protection}`;
        }
        return;
      }

      const full = (pen?.eggs?.length || 0) >= BREED_SLOTS;
      if (!full && state.gifts) { breedMessage = '等待赠送蛋入位' + protection; return; }
      const phase = full ? 'train' : 'breed';
      const ids = phase === run.phase ? run.ids : breedIds(store.get(BREED_CONFIG + who, null));
      const { ditto, parents, training } = breedRoster(ids);
      const supportMode = breedSupports(game);
      const wanted = full ? training : supportMode ? parents : [...parents, ditto];
      const changing = !breedHasRoster(game, wanted);
      const validate = () => {
        const error = breedValidate(game, ids);
        if (error) throw new Error(error);
      };
      const remember = (stage) => {
        if (stage === run.phase && ids.every((uid, index) => uid === run.ids[index])) return;
        run.phase = stage;
        run.ids = ids;
        breedSaveRun();
      };
      if (changing) validate();
      if (full) {
        if (changing) { breedPlace(game, wanted); breedRefresh(); }
        remember('train');
        await breedAdvance(run, game, extra);
        if (!breedCanAct(run, game)) return;
        const waiting = state.eggs.filter((egg) => !game.eggReady(egg));
        const soon = Math.max(1, Math.ceil((Math.min(...waiting.map((egg) => egg.hatchAt)) - gameNow()) / 60000));
        breedMessage = `4/4 个蛋位已满 · 练级中${waiting.length ? ` · 最早约 ${soon} 分钟后可收蛋` : ''}${protection}`;
        return;
      }

      if (supportMode) {
        if (!breedDittoReady(game, ditto)) {
          validate();
          breedPrepareDitto(game, ditto);
        }
      }
      const berryKey = eggPension().SHINY_BERRY;
      const fallback = (choice, next) => {
        const outOfBerry = choice?.berries > 0 && (!berryKey || game.itemCount(berryKey) < choice.berries);
        if (choice && !outOfBerry) return false;
        // With an active Ditto, training guests could lay an unplanned egg in an open slot.
        const fallbackRoster = supportMode ? [] : training;
        if (!breedHasRoster(game, fallbackRoster)) { validate(); breedPlace(game, fallbackRoster); breedRefresh(); }
        const stage = supportMode ? '已清空普通寄放位' : '已切到练级';
        if (outOfBerry) breedStop(`蛋 #${next} 需要靛莓果（${choice.berries} 颗） · ${stage}，补货后可重新启动${protection}`);
        else {
          remember('train');
          breedMessage = `蛋 #${next} 没有可用产蛋亲代 · 已暂停补蛋，${stage}${protection}`;
        }
        return true;
      };
      const feed = (count) => {
        if (!count) return;
        const before = +game.S.pension.bx || 0;
        for (let i = 0; i < count; i++) {
          if (!game.feedDittoBerry()) throw new Error('靛莓果未生效，已暂停喂果');
        }
        if ((+game.S.pension.bx || 0) !== before + count) throw new Error('靛莓果未生效，已暂停喂果');
        berryFed += count;
      };
      if (!breedHasRoster(game, wanted)) {
        const owned = [...breedGuests(game).map(({ mon }) => mon), ...game.S.mons];
        const setup = eggRead();
        const choice = breedChoose(game, setup, parents.map((uid) => owned.find((mon) => mon.uid === uid)));
        if (fallback(choice, setup.next)) { await breedAdvance(run, game, extra); return; }
        if (supportMode) {
          breedPlace(game, []);
          const empty = eggRead();
          const fresh = breedChoose(game, empty, parents.map((uid) => game.S.mons.find((mon) => mon.uid === uid)));
          if (fallback(fresh, empty.next)) { await breedAdvance(run, game, extra); return; }
          feed(fresh.berries);
          const roll = empty.roll(empty.next, 1);
          let size = 0;
          for (const uid of [fresh.parent.uid, ...parents.filter((uid) => uid !== fresh.parent.uid)]) {
            // Keep the chosen parent in the rolled slot at every intermediate roster size.
            const before = Math.floor(roll * size), target = Math.floor(roll * (size + 1));
            const result = game.toPension(uid, target > before ? before : size);
            if (!result?.mon) throw new Error(result?.error || '寄放亲代失败');
            size++;
            if (eggRead()?.next !== empty.next) { breedRefresh(); return; }
          }
        } else breedPlace(game, wanted);
      }
      const after = eggRead();
      const candidates = parents.map((uid) => after?.parents.find((mon) => mon.uid === uid));
      if (!after || after.parents.length !== parents.length || candidates.some((mon) => !mon)) {
        throw new Error('当前亲代无法产蛋，请检查培育屋');
      }
      // Moves can advance the egg number. Use the live forecast to verify the order before feeding any fruit.
      const choice = breedChoose(game, after, candidates);
      if (fallback(choice, after.next)) { await breedAdvance(run, game, extra); return; }
      const reordered = breedSetLayer(game, after, choice.parent);
      remember('breed');
      feed(choice.berries);
      const laid = game.S.pension.eggs.length, goal = game.pensionEggGoal();
      if (!goal) throw new Error('游戏未开始计算产蛋时间');
      // Separate acceleration replaces time berries; shiny berries are still selected above.
      const used = speed.on ? 0 : breedAccel(game, goal, laid);
      await breedAdvance(run, game, extra, true);
      if (!breedCanAct(run, game)) return;
      if (changing || reordered || choice.berries || used) breedRefresh();
      const count = game.S.pension.eggs.length;
      const prediction = choice.shiny === null ? '闪光未知' : choice.shiny ? `预测闪光${choice.count > 1 ? ` ${choice.shiny}/${choice.count}` : ''}` : '预测普通';
      const priority = BREED_PARENT_SLOTS.findIndex((slot) => ids[slot] === choice.parent.uid) + 1;
      const berryNote = berryFed ? `本轮已喂 ${berryFed} 颗靛莓果` : after.charges > 0 ? '已有靛莓果效果，不重复喂'
        : choice.shiny === null ? '闪光未知，未自动喂靛莓果' : choice.shiny === choice.count ? '自然闪光，无需靛莓果'
        : '靛莓果不会增加本批闪光，未喂';
      breedMessage = `${count}/4 个蛋位 · #${after.next} 亲代 ${priority}：${rawName(choice.parent.id)} · ${prediction}${count > laid ? '，已产出' : '，等待产出'} · ${berryNote}${protection}`;
    } catch (error) {
      breedStop(String(error?.message || error));
    } finally {
      breedBusy = false;
    }
  }

  window.__pcgBreedBridge = ({ action, ids, profile, uid, speed } = {}) => {
    if (action === 'stop') breedStop('已停止自动培育');
    const who = breedProfile(), game = NS?.Game;
    if (!who || !breedSupported(game)) return { error: '等待游戏存档载入或当前版本不支持自动培育' };
    const key = BREED_CONFIG + who;
    const unlocked = game.pensionUnlocked(), supportMode = breedSupports(game);
    const cap = unlocked ? game.penOpen('eggs') : 0, slots = unlocked ? game.penOpen('slots') : 0;
    const supports = game.penSupports?.() || [];
    const dittoSlot = breedDittoSlot(game), ditto = dittoSlot ? game.penLay()?.mon : null;
    const state = () => ({ who, ids: breedIds(store.get(key, null)), running: !!breedRun, busy: breedBusy,
      speed: breedSpeedConfig(who), speedMessage: breedRun ? breedSpeedMessage : '启动自动培育后生效',
      eggs: game.S.pension?.eggs?.length || 0, cap, slots, parentLimit: supportMode ? 4 : 3,
      supportLimit: supportMode && unlocked ? game.penOpen('support') : 0,
      dittoSlot, ditto: ditto ? { uid: ditto.uid, name: rawName(ditto.id), shiny: !!ditto.shiny } : null,
      supports: supports.map(({ mon }) => ({ uid: mon.uid, name: rawName(mon.id), shiny: !!mon.shiny, ditto: mon.id === game.DITTO })),
      message: breedMessage || `已解锁 ${cap}/4 个蛋位、${slots}/4 个寄放位` });
    if (action === 'stop' || action === 'state') return state();
    if (action === 'speed') {
      if (profile !== who || !ownsGameLock()) return { error: '游戏存档或控制权已变化，请重试' };
      const factor = Number(speed?.factor);
      if (!Number.isInteger(factor) || factor < 1 || factor > 1000 || typeof speed?.on !== 'boolean') return { error: '培育倍率请输入 1～1000 的整数' };
      if (!store.set(BREED_SPEED + who, { on: speed.on, factor })) return { error: '培育加速保存失败' };
      breedSpeedEpoch++;
      breedSpeedAt = Date.now();
      breedSpeedMessage = speed.on ? '已开启，等待安全培育步骤' : '培育加速未开启';
      return state();
    }
    if (action === 'collect') {
      const stopEpoch = breedStopEpoch;
      const canAct = () => stopEpoch === breedStopEpoch && !breedRun && game.S?.trainer && trainerKey() === who && ownsGameLock() &&
        !document.hidden && !NS.Cloud?.checking && !catchUpOwed() && document.querySelector('#screen-pension.active');
      if (breedBusy || !canAct() || typeof uid !== 'string') return {};
      breedBusy = true;
      return breedCollect(game, uid, canAct).then(({ result, protected: blocked, wait }) => ({ collected: !!result, protected: !!blocked, wait }))
        .finally(() => { breedBusy = false; });
    }
    if (action === 'options') {
      const supportIds = new Set(supports.map(({ mon }) => mon.uid));
      const available = heldMons().filter(({ m, at }) => m.uid && (!at || at === 'daycare') && (m.id === game.DITTO || !supportIds.has(m.uid)));
      const candidates = available.map(({ m }) => m).filter(({ id }) => id !== game.DITTO);
      const fertile = new Set(eggLayers(game.S, candidates));
      const forecast = eggRead();
      return { ...state(), mons: available.map(({ m, at }) => ({ uid: m.uid, ditto: m.id === game.DITTO,
        egg: forecast && fertile.has(m) ? rawName(eggSpeciesOf(forecast, m.id)) : '',
        name: rawName(m.id), reg: regionName(m.reg), shiny: !!m.shiny, fav: !!m.fav, level: m.level,
        daycare: at === 'daycare', support: supportIds.has(m.uid), dittoSlot: ditto?.uid === m.uid, team: game.S.team?.includes(m.uid) })) };
    }
    if (action !== 'save' && action !== 'start') return { error: '未知自动培育操作' };
    if (profile !== who) return { error: '游戏存档已切换，请刷新名单后重试' };
    if (!ownsGameLock()) return { error: '请在当前持有游戏存档的标签页操作' };
    const next = breedIds(action === 'start' && ids === undefined ? store.get(key, null) : ids);
    if (action === 'start') {
      if (breedRun || breedBusy) return { error: '自动培育正在运行或等待游戏收蛋完成' };
      if (!rulesAccepted) return { error: '请先在扩展主面板确认使用提示' };
      if (!breedCapacity(game)) return { error: '请先解锁 4 个蛋位和 4 个寄放位' };
      const error = breedValidate(game, next);
      if (error) return { error };
    }
    if (!store.set(key, next)) return { error: '名单保存失败，请重试' };
    if (action === 'start') {
      breedRun = { who, phase: (game.S.pension?.eggs?.length || 0) >= BREED_SLOTS ? 'train' : 'breed', ids: next };
      breedSpeedAt = Date.now();
      breedSaveRun();
      breedMessage = '已启动自动培育';
    } else if (!breedRun) breedMessage = '名单已保存';
    return state();
  };

  setInterval(() => { if (NS?.Game?.S?.trainer && (breedRun || breedRestorePending)) void breedTick(); }, 2000);

  // ---------- Automatic daycare ----------
  const BREED_CONFIG = 'autoBreed:';
  const BREED_RUN = 'pcgAutoBreedRun';
  const BREED_SLOTS = 4;
  const BREED_PARENT_SLOTS = [1, 6, 7];
  let breedRun = null, breedTrainer = '', breedBusy = false, breedMessage = '', breedRetryAt = 0;
  let breedRestorePending = true;

  function breedIds(config) {
    return Array.from({ length: 8 }, (_, i) => typeof config?.[i] === 'string' ? config[i] : '');
  }

  // The extra parent slots follow the original six fields so existing saved rosters retain their training slots.
  const breedRoster = (ids) => ({ ditto: ids[0], parents: BREED_PARENT_SLOTS.map((slot) => ids[slot]).filter(Boolean), training: ids.slice(2, 6) });

  function breedSaveRun() {
    document.documentElement.dataset.pcgAutoBreed = breedRun ? '1' : '0';
    try {
      if (breedRun) sessionStorage.setItem(BREED_RUN, JSON.stringify(breedRun));
      else sessionStorage.removeItem(BREED_RUN);
    } catch {}
  }

  function breedStop(message) {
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
    const { ditto: dittoId, parents: parentIds, training } = breedRoster(ids);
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
    const test = { ...game.S, pension: { ...game.S.pension, mons: [ditto, ...parents].map((mon) => ({ mon })) } };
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
    const current = (game.S.pension?.mons || []).map(({ mon }) => mon.uid);
    return current.length === wanted.length && current.every((uid) => wanted.includes(uid));
  }

  // The game advances daycare before each move. Remove Ditto first and place it last so a different parent cannot lay mid-swap.
  function breedPlace(game, wanted) {
    const current = () => game.S.pension?.mons || [];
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

  function breedEggShiny(game, state, egg, id) {
    const locked = eggPension().SHINY_LOCK?.includes(id);
    if (!locked && Number.isInteger(egg.so)) return egg.so === 1;
    if ('shiny' in egg) return !!egg.shiny;
    if (locked) return false;
    if (state.server || !Number.isInteger(egg.k)) return null;
    return state.roll(egg.k) < game.eggRate({ ...egg, id });
  }

  function breedHatchRisk(game, state, egg, afterOpen = false) {
    const [id] = breedHatchForms(egg, false);
    const shiny = breedEggShiny(game, state, egg, id);
    // For server-rolled eggs, opening can resolve whether it is shiny without collecting it.
    if (!afterOpen && shiny === null && state.server && Number.isInteger(egg.k)) return false;
    return shiny !== false && game.isDup(breedHatchMon(game, egg, id));
  }

  function breedCanKeep(game, state, target, pending) {
    const save = { ...state.save, mons: [...state.save.mons] };
    return game.sandbox(save, () => {
      // Try the possible hatch forms of earlier eggs against the native rule on a temporary collection.
      function check(index) {
        if (game.isDup(target)) return false;
        if (index === pending.length) return true;
        return pending[index].every((mon) => {
          if (!mon || game.isDup(mon)) return check(index + 1);
          save.mons.push(mon);
          try { return check(index + 1); } finally { save.mons.pop(); }
        });
      }
      return check(0);
    });
  }

  function breedChoose(game, state, parents) {
    const pending = [...state.eggs].sort((a, b) => a.hatchAt - b.hatchAt).map((egg) => breedHatchForms(egg, true).flatMap((id) => {
      const shiny = breedEggShiny(game, state, egg, id), mon = breedHatchMon(game, egg, id);
      return shiny === null ? [mon, null] : shiny ? [mon] : [null];
    })).filter((forms) => forms.some(Boolean));
    const canKeep = (egg, forms) => forms.every((id) => breedCanKeep(game, state, breedHatchMon(game, egg, id), pending));
    // Keep the configured priority even after the game moves a parent to another daycare position.
    for (const parent of parents) {
      const id = eggSpeciesOf(state, parent.id, state.next);
      const egg = { id, reg: game.regOf?.(parent) ?? parent.reg, sp: parent.shiny ? 2 : 0, k: state.next, bx: state.charges > 0 };
      const forms = breedHatchForms(egg, true);
      const shiny = forms.filter((form) => breedEggShiny(game, state, egg, form) !== false);
      const boostedEgg = { ...egg, bx: 1 };
      const boosted = !state.server && !egg.bx && !shiny.length
        ? forms.filter((form) => breedEggShiny(game, state, boostedEgg, form) === true) : [];
      if (shiny.length && !canKeep(egg, shiny)) continue;
      const berry = boosted.length > 0 && canKeep(boostedEgg, boosted);
      return { parent, berry, shiny: state.server ? null : shiny.length > 0 || berry };
    }
    return null;
  }

  function breedSetLayer(game, state, parent) {
    const picked = eggParentAt(state, state.next);
    if (!picked) throw new Error('游戏未能识别下一颗蛋的亲代');
    if (picked.uid === parent.uid) return false;
    const index = game.S.pension.mons.findIndex(({ mon }) => mon.uid === picked.uid);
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
        const choice = stocked.find(([, berry]) => berry.minutes * 60000 >= remaining) || stocked.at(-1);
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

  async function breedTick() {
    const who = breedProfile(), run = breedRun, game = NS?.Game;
    if (!who || !run || breedBusy || !breedCanAct(run, game)) return;
    breedBusy = true;
    try {
      if (!breedSupported(game) || !breedCapacity(game)) throw new Error('需要解锁 4 个蛋位和 4 个寄放位');
      // Let a manual hatch finish before attempting to collect its egg.
      if (document.querySelector('#pen-eggs .pen-egg.hatching')) return;
      const pen = game.S.pension;
      const state = eggRead();
      if (!state) return;
      const readyEggs = state.eggs.filter((egg) => game.eggReady(egg));
      const protectedEggs = readyEggs.filter((egg) => breedHatchRisk(game, state, egg));
      const ready = readyEggs.find((egg) => !protectedEggs.includes(egg));
      const protection = protectedEggs.length ? ` · ${protectedEggs.length} 颗成熟蛋暂缓收取（闪光可能转经验）` : '';
      if (ready) {
        if (Date.now() < breedRetryAt) return;
        const opened = await game.openEgg(ready.uid);
        if (!breedCanAct(run, game)) return;
        if (!opened?.ok) {
          if (opened?.wait === 'off' || opened?.wait === 'auth') throw new Error('收蛋需要登录游戏账号');
          breedRetryAt = Date.now() + 30_000;
          breedMessage = '暂时无法收蛋，30 秒后重试';
          return;
        }
        const after = eggRead(), stillReady = after?.eggs.find((egg) => egg.uid === ready.uid);
        if (!stillReady || !game.eggReady(stillReady)) return;
        if (breedHatchRisk(game, after, stillReady, true)) {
          breedMessage = `${rawName(stillReady.id)}的蛋暂缓收取：闪光可能转成经验`;
          return;
        }
        const result = game.hatchEgg(stillReady.uid);
        if (!result || result.error) throw new Error(`收蛋失败：${result?.error || '游戏未确认孵化'}`);
        game.save();
        breedRefresh();
        breedMessage = `已收取${rawName(result.mon?.id ?? result.id ?? ready.id)}${result.mon?.shiny ? '（闪光）' : ''}的蛋${protection}`;
        return;
      }

      const full = (pen?.eggs?.length || 0) >= BREED_SLOTS;
      if (!full && state.gifts) { breedMessage = '等待赠送蛋入位' + protection; return; }
      const phase = full ? 'train' : 'breed';
      const ids = phase === run.phase ? run.ids : breedIds(store.get(BREED_CONFIG + who, null));
      const { ditto, parents, training } = breedRoster(ids);
      const wanted = full ? training : [...parents, ditto];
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
        const waiting = state.eggs.filter((egg) => !game.eggReady(egg));
        const soon = Math.max(1, Math.ceil((Math.min(...waiting.map((egg) => egg.hatchAt)) - gameNow()) / 60000));
        breedMessage = `4/4 个蛋位已满 · 练级中${waiting.length ? ` · 最早约 ${soon} 分钟后可收蛋` : ''}${protection}`;
        return;
      }

      const berryKey = eggPension().SHINY_BERRY;
      const fallback = (choice, next) => {
        const outOfBerry = choice?.berry && (!berryKey || !game.itemCount(berryKey));
        if (choice && !outOfBerry) return false;
        if (!breedHasRoster(game, training)) { validate(); breedPlace(game, training); breedRefresh(); }
        if (outOfBerry) breedStop(`蛋 #${next} 需要靛莓果。已切到练级，补货后可重新启动${protection}`);
        else {
          remember('train');
          breedMessage = `蛋 #${next} 的已选亲代都可能让闪光转经验 · 已暂停补蛋，练级中${protection}`;
        }
        return true;
      };
      if (changing) {
        const owned = [...(pen?.mons || []).map(({ mon }) => mon), ...game.S.mons];
        if (fallback(breedChoose(game, state, parents.map((uid) => owned.find((mon) => mon.uid === uid))), state.next)) return;
        breedPlace(game, wanted);
      }
      const after = changing ? eggRead() : state;
      const candidates = parents.map((uid) => after?.parents.find((mon) => mon.uid === uid));
      if (!after || after.parents.length !== parents.length || candidates.some((mon) => !mon)) {
        throw new Error('当前亲代无法产蛋，请检查培育屋');
      }
      // Moves can advance the egg number. Use the live forecast to verify the order before feeding any fruit.
      const choice = breedChoose(game, after, candidates);
      if (fallback(choice, after.next)) return;
      const reordered = breedSetLayer(game, after, choice.parent);
      remember('breed');
      if (choice.berry && (!game.feedDittoBerry() || eggRead()?.charges !== after.charges + 1)) {
        throw new Error('靛莓果未生效，已暂停喂果');
      }
      const laid = game.S.pension.eggs.length, goal = game.pensionEggGoal();
      if (!goal) throw new Error('游戏未开始计算产蛋时间');
      const used = breedAccel(game, goal, laid);
      if (changing || reordered || choice.berry || used) breedRefresh();
      const count = game.S.pension.eggs.length;
      const prediction = choice.shiny === null ? '闪光未知' : choice.shiny ? '预测闪光' : '预测普通';
      const priority = BREED_PARENT_SLOTS.findIndex((slot) => ids[slot] === choice.parent.uid) + 1;
      breedMessage = `${count}/4 个蛋位 · #${after.next} 亲代 ${priority}：${rawName(choice.parent.id)} · ${prediction}${count > laid ? '，已产出' : '，等待产出'}${protection}`;
    } catch (error) {
      breedStop(String(error?.message || error));
    } finally {
      breedBusy = false;
    }
  }

  window.__pcgBreedBridge = ({ action, ids, profile } = {}) => {
    if (action === 'stop') breedStop('已停止自动培育');
    const who = breedProfile(), game = NS?.Game;
    if (!who || !breedSupported(game)) return { error: '等待游戏存档载入或当前版本不支持自动培育' };
    const key = BREED_CONFIG + who;
    const cap = game.pensionUnlocked() ? game.penOpen('eggs') : 0;
    const slots = game.pensionUnlocked() ? game.penOpen('slots') : 0;
    const state = () => ({ who, ids: breedIds(store.get(key, null)), running: !!breedRun, busy: breedBusy,
      cap, slots, message: breedMessage || `已解锁 ${cap}/4 个蛋位、${slots}/4 个寄放位` });
    if (action === 'stop' || action === 'state') return state();
    if (action === 'options') {
      const available = heldMons().filter(({ m, at }) => m.uid && (!at || at === 'daycare'));
      const candidates = available.map(({ m }) => m).filter(({ id }) => id !== game.DITTO);
      const fertile = new Set(eggLayers(game.S, candidates));
      const forecast = eggRead();
      return { ...state(), mons: available.map(({ m, at }) => ({ uid: m.uid, ditto: m.id === game.DITTO,
        egg: forecast && fertile.has(m) ? rawName(eggSpeciesOf(forecast, m.id)) : '',
        name: rawName(m.id), reg: regionName(m.reg), shiny: !!m.shiny, level: m.level,
        daycare: at === 'daycare', team: game.S.team?.includes(m.uid) })) };
    }
    if (action !== 'save' && action !== 'start') return { error: '未知自动培育操作' };
    if (profile !== who) return { error: '游戏存档已切换，请刷新名单后重试' };
    if (!ownsGameLock()) return { error: '请在当前持有游戏存档的标签页操作' };
    const next = breedIds(ids);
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
      breedSaveRun();
      breedMessage = '已启动自动培育';
    } else if (!breedRun) breedMessage = '名单已保存';
    return state();
  };

  setInterval(() => { if (NS?.Game?.S?.trainer && (breedRun || breedRestorePending)) void breedTick(); }, 2000);

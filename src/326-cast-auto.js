  // ---------- 自动离线预测 ----------
  // 复用标题页预测，加上自动离开、等待继续与捕获核实。配置和运行状态保存在本地。
  let castAutoMissingTicks = 0;
  let castAutoLeftTitleAt = 0;
  let castAutoOrigLast = null;
  function castAutoRememberLast() {
    if (castAutoOrigLast === null) { try { castAutoOrigLast = NS?.Game?.S?.lastTick ?? null; } catch {} }
  }
  function castAutoRestoreLast() {
    try {
      const S = NS?.Game?.S;
      if (S && castAutoOrigLast != null && document.querySelector('.title-fx .ti-go')) S.lastTick = castAutoOrigLast;
    } catch {}
    castAutoOrigLast = null;
  }
  const CAST_AUTO_GO_TXT = /^(继续|繼續|Continuer|Continue)$/i;
  function castAutoSweepBlocked() {
    try {
      const sweepAt = Number(localStorage.getItem('ccSweepActive') || 0);
      if (sweepAt && Date.now() - sweepAt < 120000) return true;
      const dailyAt = Number(localStorage.getItem('ccDailyActive') || 0);
      return !!(dailyAt && Date.now() - dailyAt < 120000);
    } catch { return false; }
  }
  function castAutoHistoryList() {
    const raw = store.get('castAutoHistory', []);
    if (!Array.isArray(raw)) return [];
    return raw.filter((r) => r && typeof r === 'object' && typeof r.ok === 'boolean').slice(0, 5);
  }
  function castAutoRecord(rec) {
    const list = castAutoHistoryList();
    list.unshift({ ...rec, at: Date.now() });
    if (list.length > 5) list.length = 5;
    store.set('castAutoHistory', list);
  }
  function castAutoWhen(ms) {
    const d = new Date(Number(ms) || Date.now()), p = (n) => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function castAutoHistoryHTML() {
    const t = T(), list = castAutoHistoryList();
    const ok = list.filter((r) => r.ok).length, bad = list.length - ok;
    const rows = list.map((r) => {
      const name = r.name || '', rolls = Number(r.rolls) || 0, dur = castAutoClock(r.elapsedMs || 0);
      const text = r.ok ? t.castAutoHistOk(name, rolls, dur) : t.castAutoHistFail(name, rolls, dur, r.reason || '');
      return `<li class="${r.ok ? 'is-ok' : 'is-bad'}"><time>${esc(castAutoWhen(r.at))}</time><span>${esc(text)}</span></li>`;
    }).join('');
    return `<div class="cc-castauto-hist"><div class="cc-castauto-hist-head"><span>${esc(t.castAutoHistory(ok, bad))}</span>` +
      (rows ? `<button type="button" class="cc-radd" data-cast-auto-clear>${esc(t.castAutoHistClear)}</button>` : '') + '</div>' +
      (rows ? `<ol>${rows}</ol>` : `<p class="cc-castauto-note">${esc(t.castAutoHistEmpty)}</p>`) + '</div>';
  }

  function castAutoCfg() {
    const raw = store.get('castAuto', null);
    const src = raw && typeof raw === 'object' ? raw : {};
    const cut = Number(src.cutMin), rolls = Number(src.rolls);
    return {
      on: src.on === true,
      capOn: src.capOn !== false,
      cutMin: Number.isFinite(cut) ? Math.max(1, Math.min(480, Math.round(cut))) : 10,
      rolls: Number.isFinite(rolls) ? Math.max(0, Math.min(1000, Math.round(rolls))) : 100,
    };
  }
  function setCastAutoCfg(patch) {
    const next = { ...castAutoCfg(), ...(patch || {}) };
    const cut = Number(next.cutMin), rolls = Number(next.rolls);
    const clean = {
      on: next.on === true,
      capOn: next.capOn !== false,
      cutMin: Number.isFinite(cut) ? Math.max(1, Math.min(480, Math.round(cut))) : 10,
      rolls: Number.isFinite(rolls) ? Math.max(0, Math.min(1000, Math.round(rolls))) : 100,
    };
    store.set('castAuto', clean);
    return clean;
  }
  function castAutoRun() {
    const r = store.get('castAutoRun', null);
    return r && typeof r === 'object' && typeof r.phase === 'string' ? r : null;
  }
  function setCastAutoRun(r) {
    if (r) store.set('castAutoRun', r); else store.del('castAutoRun');
  }
  function castAutoClock(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return `${h > 0 ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  function castAutoSig(at) {
    if (!at) return '';
    const sig = [at.kind || '', at.id ?? '', at.star ? 1 : 0, at.shiny ? 1 : 0, at.run || ''];
    if (at.zoneId) sig.push(at.zoneId, at.edition);
    if (at.trio) sig.push(JSON.stringify(at.trio));
    return sig.join('|');
  }
  function castAutoGoButton() {
    const b = document.querySelector('.title-fx .ti-menu .ti-go') || document.querySelector('.title-fx .ti-go');
    if (!b || b.disabled || !b.getClientRects().length) return null;
    if (b.textContent && !CAST_AUTO_GO_TXT.test(b.textContent.trim())) return null;
    return b;
  }
  function castAutoTarget() {
    try {
      if (castAutoSweepBlocked()) return null;
      if (!NS?.Game?.S?.adv || !rulesAccepted || !ownsGameLock() || !NS.Game.hasRoom()) return null;
      const at = castAt();
      if (!at || at.kind !== 'catch' || at.shut || at.unverified || !at.id) return null;
      const S = NS.Game.S, adv = S.adv, z = adv.zone, v = adv.event, LZ = NS.LegendZones;
      const t = {
        id: +at.id, star: !!at.star, shiny: !!at.shiny, sig: castAutoSig(at),
        name: (rawName(at.id) || ('#' + at.id)) + (at.star ? ' ✦' : ''),
      };
      if (v?.raid && !v.fete) {
        if (!v.reg || !v.date || !v.id) return null;
        t.kind = 'raid'; t.rid = +v.id; t.reg = v.reg; t.date = v.date; t.foe = +at.id;
        t.key = `raid:${t.rid}:${t.reg}:${t.date}`;
        return t;
      }
      if (!z) return null;
      const zone = LZ?.get?.(z.id);
      if (!zone || z.won || z.riddle) return null;
      if (z.mch) return null;
      const chroma = +z.chroma || 0;
      if (z.elite && chroma < 2 && !z.mcap) return null;
      if (zone.wb) {
        if (t.star ? !at.trio || LZ.chromaStage(z.id) !== 2 : S.wb?.caught === at.edition) return null;
        t.kind = 'world'; t.zoneId = +z.id; t.foe = +(z.foe ?? z.id);
        t.edition = at.edition;
        if (at.trio) t.types = at.trio.types;
        t.key = `world:${t.zoneId}:${t.edition}${t.star ? ':shiny' : ''}`;
        return t;
      }
      if (zone.mega || z.mega) {
        t.kind = 'mega'; t.zoneId = +z.id; t.foe = +(z.foe ?? at.id);
        t.edition = at.edition;
        if (t.star ? LZ.chromaStage(t.zoneId) !== 2 : !z.mcap || NS.MegaRaid.capDone(t.zoneId)) return null;
        t.key = `mega:${t.zoneId}:${t.star ? 'shiny' : 'normal'}:${t.edition}`;
        return t;
      }
      t.zoneId = +z.id; t.foe = +(z.foe ?? at.id); t.id = +(z.foe ?? at.id);
      t.kind = (chroma >= 2 || at.star) ? 'chroma' : 'zone';
      t.key = `${t.kind}:${t.zoneId}:${t.foe}:${at.star ? 1 : 0}`;
      return t;
    } catch { return null; }
  }
  function castAutoCaptured(t) {
    try {
      const S = NS?.Game?.S || {}, LZ = NS?.LegendZones, RD = NS?.Raids, MR = NS?.MegaRaid, dex = S.dex || {};
      if (!t) return false;
      if (t.kind === 'raid') return !!(t.reg && t.date && RD?.done?.(t.reg, t.date, t.rid));
      if (t.kind === 'world') {
        if (!t.star) return !!t.edition && S.wb?.caught === t.edition;
        const rec = S.elite?.[t.zoneId]?.cx, mon = NS.Game.getMon(rec?.uid);
        return !!(rec?.caught && rec.ed === t.edition && mon?.id === t.id && mon.shiny &&
          Array.isArray(t.types) && JSON.stringify(mon.wbt) === JSON.stringify(t.types));
      }
      if (t.kind === 'mega') {
        return t.star ? !!S.elite?.[t.zoneId]?.cx?.caught : !!MR?.capDone?.(t.zoneId);
      }
      if (t.kind === 'chroma') {
        try { const st = LZ?.chromaStage?.(t.zoneId); if (st != null) return st === 3; } catch {}
        const z = S.adv?.zone;
        if (z && (+z.id === t.zoneId) && z.won) return true;
      return !!(S.seenShiny?.[t.foe] && NS.Game.ownedMons?.().some((m) => m.id === t.foe && m.shiny));
      }
      if (dex[t.foe] || dex[String(t.foe)] || dex[t.id] || dex[String(t.id)]) return true;
      try { const z = LZ?.get?.(t.zoneId); if (z && LZ.state?.(z) === 'done') return true; } catch {}
      return false;
    } catch { return false; }
  }
  function castAutoStatusText() {
    const t = T(), cfg = castAutoCfg(), run = castAutoRun();
    if (!cfg.on) return t.castAutoOff;
    if (castAutoSweepBlocked()) return t.castAutoSweepBlocked;
    if (!run) return t.castAutoIdle;
    const fixed = !!run.target?.types || btFixedBossCatch();
    if (run.phase === 'away') return fixed ? t.castAutoFixedForecast : t.castAutoAway(run.roll || 0, cfg.rolls);
    if (run.phase === 'waiting') {
      if (cast?.verifying) return t.castAutoReplayChecking;
      const left = castAutoClock((run.dueAt || 0) - Date.now());
      return fixed ? t.castAutoFixedWaiting(left) : t.castAutoWaiting(left, run.roll || 0, cfg.rolls);
    }
    if (run.phase === 'rerolling') {
      const text = t.castAutoRerolling(castAutoClock((run.dueAt || 0) - Date.now()), run.roll || 0, cfg.rolls);
      return run.why ? `${text} · ${run.why}` : text;
    }
    if (run.phase === 'entering') return t.castAutoEntering;
    if (run.phase === 'caught') return run.returned ? t.castAutoCaughtLoop(run.name || '') : t.castAutoCaught(run.name || '');
    if (run.phase === 'failed') return t.castAutoFailed(run.reason || '');
    return '';
  }
  function castAutoTitleLine() {
    const cfg = castAutoCfg(), run = castAutoRun();
    if (!cfg.on && !run) return '';
    const text = castAutoStatusText();
    if (!text) return '';
    const canStop = cfg.on && run && run.phase !== 'caught';
    return `${esc(text)}${canStop ? ` <button type="button" class="cc-cast-stop" data-cast-auto-stop>${esc(T().castAutoStop)}</button>` : ''}`;
  }
  function castAutoPanelHTML() {
    const t = T(), cfg = castAutoCfg(), run = castAutoRun();
    const active = !!run && ['away', 'waiting', 'rerolling', 'entering'].includes(run.phase);
    const status = castAutoStatusText();
    const rule = !rulesAccepted ? `<p class="cc-castauto-note">${esc(t.castAutoNeedRules)}</p>` : '';
    const at = rulesAccepted && ADV()?.zone?.id === 493 ? castAt() : null;
    const trio = at?.trio && !at.shut ? `<div class="cc-castauto-row"><b>${esc(castName(at))}</b>` +
      `<button type="button" class="cc-radd" data-cast-see${btJob ? ' disabled' : ''}>${esc(t.castSee('catch'))}</button>` +
      castAutoCardHTML(null, true, 'catch') + '</div>' : '';
    return `<div class="cc-castauto-panel"><div class="cc-castauto-head"><span class="cc-castauto-title"><b>${esc(t.castAutoTitle)}</b>${helpBtn('castAuto', t.castAutoNote, 'info')}</span>` +
      `<button type="button" class="cc-radd" data-cast-auto-toggle>${esc(cfg.on ? t.castAutoOffBtn : t.castAutoOnBtn)}</button>` +
      `${active ? `<button type="button" class="cc-radd" data-cast-auto-stop>${esc(t.castAutoStop)}</button>` : ''}</div>` +
      `<div class="cc-castauto-row">${btFixedBossCatch() ? `<span>${esc(t.castAutoFixed)}</span>` :
      `<label title="${esc(t.castAutoCapTip)}"><input type="checkbox" data-cast-cap${cfg.capOn ? ' checked' : ''}><span>${esc(t.castAutoCap)}</span></label>` +
      `<label>${esc(t.castAutoCut)}<input class="cc-num" type="number" min="1" max="480" step="1" data-cast-cut value="${cfg.cutMin}"><span>${esc(t.castAutoMin)}</span></label>` +
      `<label>${esc(t.castAutoRolls)}<input class="cc-num" type="number" min="0" max="1000" step="1" data-cast-rolls value="${cfg.rolls}"></label>`}` +
      `<span class="cc-castauto-state">${esc(status)}</span></div>` +
      `${trio}${castAutoHistoryHTML()}${rule}</div>`;
  }
  function castAutoCardHTML(f, here, kind) {
    if (!here || kind !== 'catch') return '';
    const t = T(), cfg = castAutoCfg(), run = castAutoRun(), at = castAt(), target = castAutoTarget();
    if (at?.unverified || !NS.Game.hasRoom()) {
      const reason = at?.unverified ? t.castAutoUnverified : t.castAutoFull;
      return `<span class="cc-castauto-tag">${esc(reason)}</span>`;
    }
    if (run && ['away', 'waiting', 'rerolling', 'entering'].includes(run.phase) && target && run.key === target.key) {
      return `<span class="cc-castauto-tag">${esc((at?.trio || btFixedBossCatch()) ? castAutoStatusText() : t.castAutoRunning(run.roll || 0, cfg.rolls))}</span>` +
        `<button type="button" class="cc-radd" data-cast-auto-stop>${esc(t.castAutoStop)}</button>`;
    }
    return `<button type="button" class="cc-radd" data-cast-auto-start>${esc(t.castAutoStart)}</button>`;
  }
  function castAutoReroll(run, why) {
    const cfg = castAutoCfg();
    const roll = (run.roll || 0) + 1;
    const S = NS?.Game?.S;
    // 在标题页直接换内存里的 lastTick 种子并重算，不再刷新整页（刷新只保留给离开战斗返回标题时）
    if (S && document.querySelector('.title-fx .ti-go') && typeof castUp === 'function') {
      castAutoRememberLast();
      try {
        const now = Math.round(NS.Game.time());
        const prev = Math.round(+S.lastTick || 0);
        let seed = now - roll;
        if (!Number.isFinite(seed)) seed = now;
        if (seed === prev) seed -= 1;
        S.lastTick = seed;
      } catch {}
      setCastAutoRun({
        ...run, phase: 'away', roll, limit: cfg.rolls,
        cutMs: cfg.cutMin * 60000, dueAt: null, why: why || '', updatedAt: Date.now(),
      });
      setTimeout(() => {
        try {
          const cur = castAutoRun();
          if (!cur || !castAutoCfg().on) return;
          if (!['away', 'waiting', 'rerolling'].includes(cur.phase)) return;
          if (!document.querySelector('.title-fx .ti-go')) return;
          castUp();
        } catch {}
      }, 0);
      return;
    }
    setCastAutoRun({
      ...run, phase: 'rerolling', roll, limit: cfg.rolls,
      cutMs: cfg.cutMin * 60000, dueAt: Date.now() + 600, why: why || '', updatedAt: Date.now(),
    });
  }
  function castAutoFail(reason) {
    const run = castAutoRun();
    if (!run || run.phase === 'failed') return;
    castAutoRestoreLast();
    if (run.key) store.set('castAutoBlocked', run.key);
    castAutoRecord({
      ok: false, name: run.name || run.target?.name || '', rolls: run.roll || 0,
      elapsedMs: Date.now() - (run.startedAt || run.updatedAt || Date.now()), reason: String(reason || ''),
    });
    setCastAutoRun({ ...run, phase: 'failed', reason: String(reason || ''), failedAt: Date.now(), updatedAt: Date.now() });
  }
  function castAutoToggle() {
    const cfg = castAutoCfg();
    if (cfg.on) { castAutoStop(); return false; }
    if (!rulesAccepted) {
      try { if (typeof showToast === 'function') showToast(T().castAutoNeedRules); } catch {}
      return false;
    }
    if (castAutoSweepBlocked()) {
      try { if (typeof showToast === 'function') showToast(T().castAutoSweepBlocked); } catch {}
      return false;
    }
    setCastAutoCfg({ on: true });
    store.del('castAutoBlocked');
    setCastAutoRun(null);
    castAutoMissingTicks = 0;
    if (castAutoTarget()) return castAutoStartCurrent();
    if (NS?.Game?.S?.adv?.battle) {
      try { if (typeof showToast === 'function') showToast(!NS.Game.hasRoom() ? T().castAutoFull : T().castAutoNoFight); } catch {}
    }
    return true;
  }
  function castAutoStop() {
    setCastAutoCfg({ on: false });
    setCastAutoRun(null);
    castAutoRestoreLast();
    store.del('castAutoBlocked');
    castAutoMissingTicks = 0;
  }
  function castAutoStartCurrent() {
    if (castAutoSweepBlocked()) {
      try { if (typeof showToast === 'function') showToast(T().castAutoSweepBlocked); } catch {}
      return false;
    }
    const target = castAutoTarget();
    if (!target) {
      try { if (typeof showToast === 'function') showToast(T().castAutoNoFight); } catch {}
      return false;
    }
    const cfg = castAutoCfg();
    setCastAutoCfg({ on: true });
    store.del('castAutoBlocked');
    setCastAutoRun({
      phase: 'away', target, key: target.key, sig: target.sig, roll: 0,
      limit: cfg.rolls, cutMs: cfg.cutMin * 60000, startedAt: Date.now(), name: target.name,
    });
    location.reload();
return true;
  }

  function castAutoContinue(run) {
    const btn = castAutoGoButton();
    if (!btn) return;
    castAutoOrigLast = null;
    setCastAutoRun({ ...run, phase: 'entering', enteredAt: Date.now(), updatedAt: Date.now() });
    btn.click();
    return 'clicked';
  }

  async function castAutoVerifyNative(c, run) {
    if (c.verifying) return;
    const at = Math.round(NS.Game.time()), started = performance.now(), ready = castReadyAt(c);
    if (at < ready) return;
    if (at >= c.until) { castAutoFail(T().castAutoShut); return; }
    if (!castNativeFresh(c)) return;
    c.verifying = true;
    try {
      const out = await castNativeReplay(c, at), cur = castAutoRun();
      if (!castAutoCfg().on || cur?.phase !== 'waiting' || cur.startedAt !== run.startedAt ||
          cur.key !== run.key || cur.sig !== run.sig || castAutoSweepBlocked() || !castAutoGoButton()) return;
      const now = NS.Game.time(), elapsed = performance.now() - started;
      if (now >= c.until) { castAutoFail(T().castAutoShut); return; }
      if (!castNativeFresh(c) || castAutoTarget()?.key !== run.key) { castAutoFail(T().castAutoTargetChanged); return; }
      if (elapsed > CAST_SPARE || now < ready || Math.abs(now - at - elapsed) > 250 ||
          out.end !== 'caught' || out.played !== c.out.played || out.steps !== c.out.steps || out.tries !== c.out.tries) {
        castAutoFail(T().castAutoReplayMismatch);
        return;
      }
      castAutoContinue(cur);
    } finally { c.verifying = false; }
  }

  function castAutoTitleTick() {
    const cfg = castAutoCfg(), run = castAutoRun();
    if (!cfg.on || !run) { castAutoMissingTicks = 0; return; }
    if (castAutoSweepBlocked()) return;
    if (castAutoLeftTitleAt && Date.now() - castAutoLeftTitleAt < 15000) return;
    const go = castAutoGoButton();
    if (!go) return;
    const t = T();
    if (run.phase === 'away' || run.phase === 'waiting') {
      if (!cast) {
        if (run.target?.types && (NS.Cloud?.checking || !NS.Clock?.sure)) return;
        if (++castAutoMissingTicks > 8) castAutoFail(t.castAutoNoFight);
        return;
      }
      castAutoMissingTicks = 0;
      if (run.sig && castAutoSig(cast) !== run.sig) { castAutoFail(t.castAutoTargetChanged); return; }
      if (cast.trio && cast.shut) { castAutoFail(t.castAutoShut); return; }
      const reason = { failed: t.castAutoNoPredict, full: t.castAutoFull, unverified: t.castAutoUnverified }[cast.out?.end];
      if (reason) { castAutoFail(reason); return; }
    }
    if (run.phase === 'waiting') {
      // 以当前预测为准刷新等待时间，避免扩展重载/刷新后沿用旧的 dueAt 提前点继续
      if (!cast || !cast.out) return;
      if (NS.Cloud?.checking || !(NS.Clock?.sure || NS.Clock?.kept)) return;
      const o = cast.out, now = NS.Game.time();
      if (o.end === 'caught') {
        const at = castReadyAt(cast);
        const left = cast.late ? 0 : at - now;
        if (!cast.trio && !btFixedBossCatch() && cfg.capOn && left > cfg.cutMin * 60000 && (run.roll || 0) < cfg.rolls) {
          castAutoReroll(run, t.castAutoCutWhy(cfg.cutMin));
          return;
        }
        if (at >= cast.until) {
          setCastAutoRun({ ...run, phase: 'away', dueAt: null, updatedAt: Date.now() });
          return;
        }
        // Keep the scheduled instant stable even when a background tab wakes after it.
        const dueAt = cast.late ? run.dueAt || Date.now() : Date.now() + left;
        if (!run.dueAt || (run.at || 0) !== at || Math.abs(run.dueAt - dueAt) > 250) {
          setCastAutoRun({ ...run, dueAt, at, left, updatedAt: Date.now() });
          return;
        }
        if (Date.now() + 50 < dueAt) return;
        if (cast.trio) { void castAutoVerifyNative(cast, run); return; }
      } else {
        setCastAutoRun({ ...run, phase: 'away', dueAt: null, updatedAt: Date.now() });
        return;
      }
      return castAutoContinue(run);
    }
    if (run.phase === 'rerolling') {
      if (run.target?.types || btFixedBossCatch()) { castAutoFail(t.castAutoNoPredict); return; }
      if (Date.now() + 50 < (run.dueAt || 0)) return;
      const btn = castAutoGoButton();
      if (!btn) return;
      setCastAutoRun({ ...run, phase: 'away', dueAt: null, updatedAt: Date.now() });
      castAutoLeftTitleAt = Date.now();
      btn.click();
      return 'clicked';
    }
    if (run.phase !== 'away') return;
    const o = cast.out;
    if (!o) return;
    if (NS.Cloud?.checking || !(NS.Clock?.sure || NS.Clock?.kept)) return;
    const now = NS.Game.time();
    const at = castReadyAt(cast);
    const left = cast.late ? 0 : at - now;
    const roll = run.roll || 0;
    const canReroll = !cast.trio && !btFixedBossCatch() && roll < cfg.rolls;
    const deadlineLeft = Number.isFinite(cast.until) ? cast.until - now : Infinity;
    const rerollOrFail = (why) => { if (canReroll) castAutoReroll(run, why); else castAutoFail(why); };
    if (o.end === 'caught' && at < cast.until) {
      // 开启「限时换种子」且预测等待超过上限：自动进入再刷新换种子；找到上限内的种子（或重抽次数用完）后再等待
      if (cfg.capOn && left > cfg.cutMin * 60000 && canReroll) {
        castAutoReroll(run, t.castAutoCutWhy(cfg.cutMin));
        return;
      }
      setCastAutoRun({ ...run, phase: 'waiting', dueAt: Date.now() + left, limit: cfg.rolls, at, left, why: '', updatedAt: Date.now() });
      return;
    }
    if (cast.late) { castAutoFail(t.castAutoLate); return; }
    if (cast.shut || o.end === 'shut' || o.end === 'turn') { castAutoFail(t.castAutoShut); return; }
    if (o.end === 'roam' || o.end === 'tie') { castAutoFail(castWhy(o, cast.kind) || t.castAutoRoam); return; }
    if (o.end === 'caught' && at >= cast.until) {
      if (deadlineLeft <= 15000) { castAutoFail(t.castAutoShut); return; }
      rerollOrFail(t.castAutoNoCatch);
      return;
    }
    if (!o.end && cast.cut) { rerollOrFail(t.castAutoCutWhy(cast.cut)); return; }
    if (deadlineLeft <= 15000) { castAutoFail(t.castAutoShut); return; }
    rerollOrFail(o.won === 0 && o.lost > 0 && !cast.cut ? t.castAutoNoWin : t.castAutoNoCatch);
  }
  function castAutoLoopChapter(loops) {
    const chs = NS?.STORY?.CHAPTERS || [];
    for (const key of loops) {
      if (Number.isInteger(key) && key >= 0 && key < chs.length) return key;
      if (typeof key === 'string') {
        for (let i = 0; i < chs.length; i++) {
          if (!chs[i]?.league) continue;
          try { if (NS.Adventure?.loopKey?.(i) === key) return i; } catch {}
        }
      }
    }
    return null;
  }
  function castAutoGoChapter(ch) {
    try {
      if (!NS?.STORY?.CHAPTERS?.[ch]) return false;
      if (document.querySelector('#screen-adventure.active')) {
        if (typeof NS.Screens?.adventure?.goChapter === 'function') { NS.Screens.adventure.goChapter(ch); return true; }
        if (typeof NS.Screens?.adventure?.restartChapter === 'function') { NS.Screens.adventure.restartChapter(ch); return true; }
      }
      if (typeof NS.Adventure?.setChapter === 'function') {
        NS.Adventure.setChapter(ch);
        try { NS.App?.show?.('adventure'); } catch {}
        return true;
      }
    } catch {}
    return false;
  }
  function castAutoReturnStep() {
    try {
      const modal = document.querySelector('#modal-root.open .dexcard-modal');
      if (modal) {
        const btn = modal.querySelector('.dc-x') || modal.querySelector('.modal-actions button.gold') || modal.querySelector('.modal-actions button');
        if (btn && !btn.disabled && btn.getClientRects().length) { btn.click(); return false; }
      }
      const adv = NS?.Game?.S?.adv;
      if (!adv) return false;
      const A = NS.Adventure;
      if (adv.zone) {
        try { A?.leaveZone?.(); } catch {}
        try { NS.App?.refresh?.(); } catch {}
        return false;
      }
      if (adv.event) {
        try { A?.leaveEvent?.(); } catch {}
        try { NS.App?.refresh?.(); } catch {}
        return false;
      }
      if (adv.league) {
        try { A?.leaveLeague?.(); } catch {}
        try { NS.App?.refresh?.(); } catch {}
        return false;
      }
      if (adv.tower) {
        try { A?.leaveTower?.(); } catch {}
        try { NS.App?.refresh?.(); } catch {}
        return false;
      }
      if (!document.querySelector('#screen-adventure.active')) {
        try { NS.App?.show?.('adventure'); } catch {}
        return false;
      }
      const loops = Array.isArray(adv.loops) ? adv.loops : [];
      if (loops.length) {
        let curKey = adv.chapter;
        try { if (typeof A?.loopKey === 'function') curKey = A.loopKey(adv.chapter); } catch {}
        if (!loops.includes(curKey) && !loops.includes(adv.chapter)) {
          const target = castAutoLoopChapter(loops);
          if (target != null && target !== adv.chapter) {
            castAutoGoChapter(target);
            return false;
          }
        }
      }
      return true;
    } catch { return true; }
  }
  function castAutoGameTick() {
    const cfg = castAutoCfg(), run = castAutoRun();
    if (!cfg.on) {
      if (run && ['away', 'waiting', 'rerolling', 'entering'].includes(run.phase)) setCastAutoRun(null);
      return;
    }
    if (castAutoSweepBlocked()) return;
    if (!rulesAccepted || restoring || catchUpOwed() || document.hidden) return;
    if (document.querySelector('.title-fx .ti-go')) return;
    if (typeof btJob !== 'undefined' && btJob) return;
    const S = NS?.Game?.S, adv = S?.adv;
    if (!adv || document.querySelector('.cl-modal,.sleep-fx')) return;
    const t = T();
    let cur = run;
    if (cur && cur.phase === 'entering') {
      if (!castAutoCaptured(cur.target) && Date.now() - (cur.enteredAt || 0) < 1500) return;
      if (castAutoCaptured(cur.target)) {
        castAutoRecord({
          ok: true, name: cur.name || cur.target?.name || '', rolls: cur.roll || 0,
          elapsedMs: Date.now() - (cur.startedAt || cur.updatedAt || Date.now()),
        });
        setCastAutoRun({ ...cur, phase: 'caught', caughtAt: Date.now(), updatedAt: Date.now() });
        try { if (typeof showToast === 'function') showToast(t.castAutoCaught(cur.name || '')); } catch {}
        return;
      }
      const target = castAutoTarget();
      if (!target || target.key !== cur.key) { castAutoFail(t.castAutoTargetChanged); return; }
      if (cur.target?.types || btFixedBossCatch()) { castAutoFail(t.castAutoNoCatch); return; }
      if ((cur.roll || 0) >= cfg.rolls) { castAutoFail(t.castAutoRollsExhausted(cur.roll || 0)); return; }
      setCastAutoRun({
        ...cur, phase: 'away', roll: (cur.roll || 0) + 1, target, key: target.key, sig: target.sig,
        limit: cfg.rolls, cutMs: cfg.cutMin * 60000, dueAt: null, updatedAt: Date.now(),
      });
      return 'reload';
    }
    if (cur && cur.phase === 'failed') {
      const target = castAutoTarget();
      if (!target || target.key === cur.key) return;
      store.del('castAutoBlocked'); setCastAutoRun(null); cur = null;
    }
    if (cur && cur.phase === 'caught') {
      if (!cur.returned) {
        if (!castAutoReturnStep()) return;
        cur = { ...cur, returned: true, returnedAt: Date.now() };
        setCastAutoRun(cur);
      }
      const target = castAutoTarget();
      if (!target) return;
      setCastAutoRun(null); cur = null;
    }
    if (cur && cur.phase === 'waiting') {
      // 玩家在等待期间手动点「继续」进入了游戏：尊重手动接管，停止自动
      castAutoStop();
      try { if (typeof showToast === 'function') showToast(t.castAutoManual); } catch {}
      return;
    }
    if (cur && (cur.phase === 'away' || cur.phase === 'rerolling')) {
      if (cur.phase === 'rerolling') setCastAutoRun({ ...cur, phase: 'away', dueAt: null, updatedAt: Date.now() });
      return 'reload';
    }
    const target = castAutoTarget();
    if (!target) {
      if (cur && cur.phase !== 'caught') setCastAutoRun(null);
      return;
    }
    const blocked = store.get('castAutoBlocked', '');
    if (blocked && blocked === target.key) return;
    if (!cur || cur.key !== target.key || cur.sig !== target.sig) {
      setCastAutoRun({
        phase: 'away', target, key: target.key, sig: target.sig, roll: 0,
        limit: cfg.rolls, cutMs: cfg.cutMin * 60000, startedAt: Date.now(), name: target.name,
      });
      return 'reload';
    }
    if (cur.phase === 'away' || cur.phase === 'rerolling') return 'reload';
  }
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target.closest('[data-cast-auto-stop]') : null;
    if (!el) return;
    e.preventDefault(); e.stopPropagation();
    castAutoStop();
    try { render(true); } catch {}
  }, true);

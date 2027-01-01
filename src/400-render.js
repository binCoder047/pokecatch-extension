  // The page drawn anew goes into the panel in place: a node whose like is drawn at the same spot stays, taking the new
  // attributes and children (a sprite keeps its painted image), and only the rest is swapped, so the panel updates
  // without flashing and keeps what is under the pointer, focused or scrolled
  function morph(el, html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    markPressed(tpl.content);
    decorateFolds(tpl.content);
    patch(el, tpl.content);
  }
  let foldOpenCache = null;
  function foldContext() {
    return tab === 'dex' ? `dex:${dexView}` : tab === 'battle' ? `battle:${btView}` : tab === 'slots' ? `slots:${casinoView}` : tab;
  }
  function foldOpenState() {
    if (foldOpenCache) return foldOpenCache;
    const raw = store.get('foldOpenSections', {});
    foldOpenCache = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
    return foldOpenCache;
  }
  function toggleFold(key) {
    if (!key) return;
    const state = foldOpenState();
    if (state[key]) delete state[key]; else state[key] = true;
    store.set('foldOpenSections', state);
    render(true);
  }
  function decorateFolds(root) {
    const state = foldOpenState(), t = T();
    const seen = new Map();
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().replace(/[0-9]+/g, '#');
    const keyOf = (base) => { const n = seen.get(base) || 0; seen.set(base, n + 1); return n ? `${base}#${n}` : base; };
    const context = foldContext();
    const add = (card, head, base) => {
      if (!card || !head || head.querySelector('.cc-fold-toggle')) return;
      const key = card.dataset.foldName || keyOf(base), open = state[key] === true;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cc-fold-toggle';
      btn.dataset.foldKey = key;
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? t.fold : t.unfold);
      btn.title = open ? t.fold : t.unfold;
      btn.innerHTML = ico('down');
      head.insertBefore(btn, head.firstChild);
      head.classList.add('cc-fold-head');
      card.classList.add('cc-foldable');
      card.classList.toggle('cc-folded', !open);
    };
    root.querySelectorAll('.cc-sec').forEach((card) => {
      if (card.classList.contains('cc-empty')) return;
      // 原生的 <details>（评分权重、排除宝可梦等）用自己的 summary 展开，不能再套折叠卡片，否则内容会被隐藏
      if (card.tagName === 'DETAILS') return;
      const head = card.firstElementChild;
      if (!head || !head.classList.contains('cc-label') || head.querySelector('[data-drops-toggle], .cc-fold-toggle, .cc-foldbtn')) return;
      const title = norm(head.querySelector('span')?.textContent || head.textContent);
      add(card, head, `sec:${context}:${title}`);
    });
    root.querySelectorAll('.cc-ugs').forEach((card) => {
      const head = card.querySelector(':scope > .cc-ughd');
      if (!head) return;
      const raw = head.querySelector('b')?.textContent || head.textContent;
      add(card, head, `bay:${context}:${norm(raw.split('·')[0])}`);
    });
    root.querySelectorAll('.cc-ugauto').forEach((card) => {
      const head = card.querySelector(':scope > .cc-ugauto-hd');
      if (head) add(card, head, 'ugauto');
    });
    root.querySelectorAll('.cc-castauto-panel').forEach((card) => {
      const head = card.querySelector(':scope > .cc-castauto-head');
      if (head) add(card, head, 'castauto');
    });
  }
  // A button lit by its class among others, or a target's, says so to a screen reader too, unless its page already does
  function markPressed(root) {
    for (const b of root.querySelectorAll('.cc-seg button, .cc-mon')) if (!b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', b.matches('.cc-sel, .cc-tgt'));
  }
  function patch(to, from) {
    const olds = [...to.childNodes], news = [...from.childNodes];
    news.forEach((y, i) => {
      const x = olds[i];
      if (!x) to.appendChild(y);
      else if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && ['spr', 'w', 'h'].some((k) => x.dataset[k] !== y.dataset[k]))) to.replaceChild(y, x);
      else if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; }
      else {
        // A sprite's image and size are its painting, not in the page drawn
        const painted = x.dataset.spr != null;
        for (const { name } of [...x.attributes]) if (!y.hasAttribute(name) && !(painted && (name === 'src' || name === 'style'))) x.removeAttribute(name);
        for (const { name, value } of [...y.attributes]) if (x.getAttribute(name) !== value) x.setAttribute(name, value);
        patch(x, y);
      }
    });
    for (let i = olds.length - 1; i >= news.length; i--) olds[i].remove();
  }
  // The queue's first entry still to get, for the status bar while nothing runs: its name, and where it is caught now
  function queueNext() {
    const e = queue.find((x) => !isDone(x));
    if (!e) return '';
    if (e.gem || e.cx) return qName(e);
    const on = (queuePlan().idx.get(qKey(e)) || []).filter((r) => r.on), here = ADV().chapter;
    return qName(e) + (on.some((r) => r.ch === here) ? ` ${T().offHere}` : on.length ? ` · ${spotWhere(on[0])}` : '');
  }
  // A replay's next move in the run under way, read as its tick reads it: the next target ahead (after targets), the
  // next item step that counts (after items), or the steps left to the set step (at step N); '' when nothing is ahead
  function replayAhead(t, mode, adv) {
    if (special(adv)) return '';
    if (mode === 'chapter') {
      const r = runInfo(picks), i = r.hits.findIndex((h, j) => j >= r.cur && h.length);
      return i < 0 ? '' : t.nextHit(rawName(r.hits[i][0]), i + 1, i - r.cur);
    }
    if (mode === 'items') {
      const r = itemRun(), i = r.nodes.findIndex((n, j) => j >= r.cur && r.wanted(n));
      return i < 0 ? '' : t.itemNext(i + 1, i - r.cur);
    }
    const nodes = Array.isArray(adv.nodes) ? adv.nodes : [], lg = leagueRooms(adv);
    const left = stepReplayAt(adv, nodes, lg) + 1 - (lg ? lg.before.length : 0) - Math.max(0, adv.node | 0);
    return left > 0 ? t.replayIn(left) : '';
  }
  // The status bar: what runs now and what comes next, led by its tab's icon with a state dot. The hunt mode and
  // steering lead it; with neither, the berry switches and the coin pusher's drops, which run on their own (extrasOn).
  // Pause stops them all together and Resume brings them back; while nothing runs, its button starts the queue hunt
  function statusBar(t, mode) {
    const adv = NS && ADV(), fresh = !!notice && Date.now() - noticeAt < 20000, extras = extrasOn();
    const hunts = !!(mode || shinyAuto), running = hunts || extras.length > 0, shiny = shinyAuto && (!!landing || !mode), replay = replayModes.includes(mode);
    const was = running ? null : lastMode || (resting ? {} : null), missing = !NS && document.readyState === 'complete', waiting = !NS || !adv || !NS.STORY?.CHAPTERS;
    let pending = 0;
    try { if (!waiting) pending = queue.filter((e) => !isDone(e)).length; } catch {}
    const title = shiny ? t.modeShiny : mode ? t.modes[replay ? 'replay' : mode] : running ? extras.map((k) => t.extras[k]).join(' · ') : was ? t.autoPaused : t.autoOff;
    const resumes = was && [was.mode && t.modes[replayModes.includes(was.mode) ? 'replay' : was.mode], was.shiny && t.modeShiny, resting && t.extras.berries, was.push && t.extras.drops].filter(Boolean).join(' + ');
    let next = '', hunting = '';
    try { if (!running && !was && !waiting && pending) next = t.offNext(pending, queueNext()); } catch {}
    try { if (mode === 'queue' && !waiting) hunting = queueNext(); } catch {}
    const stopped = lockLost() ? t.tabLost : waiting ? '' : !rulesAccepted && running ? t.riskTitle
      : (hunts || extras.includes('berries')) && (adv.paused || document.hidden || catchUpOwed()) ? t.gamePaused : pausedByGuard ? t.paused : '';
    // With no live status, a replay says what comes next in this run (replayAhead) and the queue hunt its next entry;
    // failing that, a replay names its condition as the Auto card does. The mode buttons' tips keep the full sentences
    let ahead = '';
    try { if (replay && !status && !waiting) ahead = replayAhead(t, mode, adv); } catch {}
    const idle = shiny ? t.shinyWatch : ahead || (mode === 'steps' ? t.modeTips.steps(stepAt) : replay ? t.modes[mode]
      : mode ? hunting || t.modeTips[mode] : running ? t.huntOff : was ? t.lastRun(resumes) : next);
    const detail = stopped || (fresh && notice) || status || idle;
    const warn = !!stopped || fresh || statusKind === 'warn' || (!shiny && mode === 'queue' && !queueEmpty && !zoneRun) || (mode === 'items' && !waiting && itemPaused(adv.chapter));
    els.run.parentElement.dataset.state = missing || lockLost() || statusKind === 'bad' ? 'bad' : was ? 'paused' : warn ? 'warn' : running ? 'good' : 'off';
    // With no hunt mode, what is left is steering's, the pusher's drops', or the berries', on the hunt tab
    const lead = mode && !shiny ? null : shiny || (was && !was.mode && was.shiny) ? 'shiny' : (running ? extras[0] === 'drops' : was && !was.mode && was.push && !resting) ? 'slots' : null;
    els.run.dataset.owner = lead || (replay ? 'chapter' : 'queue');
    els.run.toggleAttribute('data-notice', !!stopped || fresh || statusKind === 'bad');
    const icon = lead || (replay || replayModes.includes(was?.mode) ? 'map' : 'ball');
    if (els.stateIcon.dataset.k !== icon) { els.stateIcon.dataset.k = icon; els.stateIcon.innerHTML = pxi(PX[icon], 28); hydrate(els.stateIcon); }
    const head = esc(title) + (running && shinyAuto && !shiny ? spark() : '');
    if (els.stateTitle.dataset.html !== head) { els.stateTitle.dataset.html = head; els.stateTitle.innerHTML = head; }
    statEl.textContent = detail;
    statEl.hidden = !detail;
    els.run.title = detail || title;
    const action = running ? t.pause : was ? t.resume : next ? t.modes.queue : '', label = `${running}:${action}`;
    els.power.hidden = !action;
    if (els.power.dataset.label !== label) { els.power.dataset.label = label; els.power.innerHTML = action ? ico(running ? 'pause' : 'play') + esc(action) : ''; }
    els.qCount.textContent = num(pending);
    els.qCount.hidden = !pending;
    els.qCount.parentElement.title = pending ? t.offNext(pending, '') : '';
  }
  let lastHtml = '', namesJob = null, fieldTaskTick = false;
  function render(force) {
    if (fieldTaskTick) return;
    if (!panel) return;
    const t = T(), mode = autoMode();
    panel.setAttribute('aria-label', t.title);
    panel.querySelectorAll('[data-l]').forEach((b) => { b.classList.toggle('cc-sel', b.dataset.l === lang); b.setAttribute('aria-pressed', b.dataset.l === lang); });
    for (const [k, label] of TABS) {
      const b = panel.querySelector(`[data-tab="${k}"]`);
      b.classList.toggle('cc-sel', k === tab);
      b.setAttribute('aria-label', t[label]);
      if (k === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    panel.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t[el.dataset.t]; });
    panel.querySelectorAll('[data-ph]').forEach((el) => { el.placeholder = t[el.dataset.ph] || ''; });
    panel.querySelectorAll('[data-ta]').forEach((el) => { const v = t[el.dataset.ta]; if (el.getAttribute('aria-label') !== v) el.setAttribute('aria-label', v); });
    panel.querySelectorAll('[data-for]').forEach((el) => { el.hidden = !el.dataset.for.split(' ').includes(tab); });
    panel.querySelector('[data-risk]').hidden = rulesAccepted && !showingRules;
    els.set.title = t.setTitle;
    els.set.setAttribute('aria-label', t.setTitle);
    // 自有更新器：显示当前扩展版本，有新版本时顶部出现胶囊，点它打开 updater.html
    checkUpdate();
    const curV = pcgCurrentVersion(), nv = newVersion();
    els.upd.hidden = false;
    els.upd.disabled = updateAsking;
    if (nv) {
      els.upd.className = 'cc-updchip';
      els.upd.textContent = t.updChip(nv);
      els.upd.title = t.updTip(nv, curV);
    } else if (updateAsking) {
      els.upd.className = 'cc-updchip cc-updwait';
      els.upd.textContent = t.updAsking;
      els.upd.title = t.updNow;
    } else if (updateFailed || update?.status === 'error') {
      els.upd.className = 'cc-updchip cc-updfail';
      els.upd.textContent = t.updChipFail;
      els.upd.title = t.updRecheck;
    } else {
      els.upd.className = 'cc-updchip cc-updok';
      els.upd.textContent = t.updLatest;
      els.upd.title = t.updRecheck;
    }
    els.ver.textContent = nv ? `${curV} → ${nv}` : `${curV}${update?.ver && !updateFailed ? ` · ${t.updLatest}` : ''}`;
    els.updNow.textContent = updateAsking ? t.updAsking : (nv ? t.updGo : t.updNow);
    els.updNow.disabled = updateAsking;
    pcgRenderKeep();
    if (els.report) els.report.textContent = t.reportCopy(faults.length);
    qtop.hidden = !(tab === 'queue' || (tab === 'shiny' && shSearchOpen));
    if (qtop.hidden) sugEl.hidden = true;
    if (tab === 'dex') dexControls();
    searchEl.placeholder = tab === 'shiny' ? t.shSearch : t.qSearch;
    formsEl.checked = searchForms;
    formsEl.parentElement.title = t.dexFormsTip;
    part('status bar', () => statusBar(t, mode));
    syncControls();
    // The button on the page says what it opens and what runs, as its dot does
    const open = panel.classList.contains('cc-open'), says = `${t.title} · ${els.stateTitle.textContent}`;
    if (btn.getAttribute('aria-label') !== says) btn.setAttribute('aria-label', says);
    btn.setAttribute('aria-expanded', open);
    if (!open || dragging != null) return;
    // Names, then form labels for a language the game has not loaded: what is at hand is taken before drawing; a
    // download is waited on once and drawn when it brought something new
    const names = loadNames(lang);
    if (names !== namesJob) { namesJob = names; names.then((got) => { if (got) render(true); }); }

    let html;
    if (!NS) html = `<div class="cc-sec cc-empty">${document.readyState === 'complete' ? t.noHook : t.loading}</div>`;
    else if (!ADV() || !NS.STORY?.CHAPTERS) html = `<div class="cc-sec cc-empty">${t.loading}</div>`;
    else {
      html = part(`page ${tab}`, () => (tab === 'queue' ? huntHTML() : tab === 'dex' ? pcgEmbedHTML('dex', { group: 'single', fill: true, height: '680px', title: '图鉴' }) : tab === 'shiny' ? pcgEmbedHTML('shiny', { group: 'single', fill: true, height: '680px', title: '异色' }) : tab === 'slots' ? pcgEmbedHTML('casino', { group: 'single', fill: true, height: '680px', title: '游戏城预测' }) : tab === 'mine' ? mineHTML() : tab === 'battle' ? battleHTML() : tab === 'cultivate' ? pcgCultivateHTML() : tab === 'auto' ? pcgAutoConfigHTML() : tab === 'optimize' ? pcgEmbedHTML('filter', { group: 'optimize', fill: true, height: '560px', title: '优化' }) : pcgEmbedHTML('chapter', { group: 'single', fill: true, height: '680px', title: '章节' })))
        ?? `<div class="cc-sec cc-empty">${t.tabFault}</div>`;
    }
    if (force || html !== lastHtml) { morph(body, html); lastHtml = html; hydrate(body); }
    if (typeof syncPcgEmbeds === 'function') syncPcgEmbeds();
  }

  function tick(force) {
    if (!shinyPass && (shinyAuto || berryAuto)) return withShiny(() => tick(force));   // steering, the berries and the drawing share one pass
    landing = holding = idling = runShiny = null;
    if (!ownsGameLock()) { cancelQueued(); if (pushAuto || pushPend) pushFail('lock'); if (lockLost()) status = T().tabLost; render(force === true); return; }
    status = ''; statusKind = '';
    if (NS && ADV() && NS.STORY?.CHAPTERS) {
      normQueue();
      noteSeen();
      zoneOver();
      part('pace', trackPace);
      part('shiny chime', shinyChime);
      part('shiny stats', shinyStatsTick);
      part('market', decorateMarket);
      part('training', tryRun);
      part('drops', trackDrops);
      part('expedition log', ugRecord);
      part('expedition import', ugFromSync);
      // 自动挖矿已迁到引擎侧（mine-engine），旧工具箱客户端不再运行 ugAutoTick，避免双自动冲突
      part('main team', mainOut);
      part('coin pusher', pushTick);
      if (!document.hidden && !restoring && store.get(LOOP_KEY, null)) restoreLoops();
      // Waiting for the rules, nothing is steered: loops steering set to wait in go back all the same
      if (!rulesAccepted) part('loops', releaseLoops);
      if (!rulesAccepted || restoring) { render(force === true); return; }
      if (document.hidden) { render(force === true); return; }   // the game is paused; onHide hands over to its own loop
      // The game plays the time away first, on the loops as they are while it runs: nothing is steered, switched or eaten meanwhile
      if (catchUpOwed()) { render(force === true); return; }
      const castAutoAction = part('cast auto', castAutoGameTick);
      if (castAutoAction === 'reload') { location.reload(); return; }
      // On an error in steering or in the mode nothing is moved, and the status bar says so
      let broke = false;
      const moves = (where, run) => { if (!broke) try { run(); } catch (err) { fault(where, err); cancelQueued(); broke = true; } };
      // Shiny landing goes first: while it holds a run or moves for a shiny, the other modes wait, as they do while a
      // shiny is still due on this run
      if (shinyAuto) moves('steering', () => { try { landTick(); } catch (err) { landing = null; throw err; } });
      if (shinyAuto && !landing) moves('shiny on this run', () => { runShiny = shinyOnRun(); });
      // On another screen at a gym yet to be beaten the game stops the adventure and plays the time away once you are
      // back, which nothing can steer: as for a hidden tab (onHide), a held shiny has the League looped meanwhile.
      // Otherwise steering holding no place puts your loops back.
      if (holding && advParked()) part('loops', () => idleLoops(holding.league));
      else if (!idling) part('loops', releaseLoops);
      part('shiny berry', berryTick);
      let mode = null;
      moves('mode', () => {
        normHome();
        mode = landing || runShiny ? null : stoneDue() ? 'stones' : homeDue() ? 'back' : autoMode();
        if (runShiny) { cancelQueued(); status = T().shDue(runShiny.live ? 0 : runShiny.i + 1); }
        else if (mode === 'stones') queueTick(true);
        else if (mode === 'back') homeTick();
        else if (mode === 'queue') queueTick();
        else if (mode === 'items') itemTick();
        else if (mode === 'steps') stepTick();
        else if (mode === 'chapter') {
          const adv = ADV();
          const species = special(adv) ? [] : chapterSpecies(adv.chapter);
          const r = runInfo(picks);
          chapterTick({ ...r, special: special(adv), targetNow: species.some((s) => s.on && picks.has(s.id)), phOnly: onlyPhenom(species, picks), chance: pickChance(species, picks) });
        }
      });
      if (broke) { status = T().modeFault; statusKind = 'bad'; }
      // The queue's target berry, then the berries kept going in the families it leaves
      part('target berry', () => huntTick(mode));
      part('kept berries', () => renewTick(huntState?.rules ? 'rare' : null));
    }
    render(force === true);
  }
  // A part of the tick or of the page: what it throws is noted (fault) and the rest goes on; null then
  function part(where, run) { try { return run() ?? null; } catch (err) { fault(where, err); return null; } }

  const start = () => {
    const mount = () => {
      const root = document.getElementById('app');
      if (!root) return false;
      mountUI(root);
      window.__pcgFieldTasks = {
        holdReason(mode) {
          if (mode === 'wild' || !rulesAccepted || restoring || !castAutoCfg().on || castAutoSweepBlocked() || btJob) return '';
          const run = castAutoRun();
          if (run && ['away', 'waiting', 'rerolling', 'entering'].includes(run.phase)) return '自动离线正在接管捕获';
          const target = castAutoTarget();
          return target && store.get('castAutoBlocked', '') !== target.key ? '等待自动离线接管捕获' : '';
        },
        beforeStep(mode = 'wild') {
          if (!ownsGameLock() || catchUpOwed()) return false;
          if (mode !== 'wild') return !this.holdReason(mode);
          if (shinyAuto || qauto || berryAuto || autoMode()) {
            fieldTaskTick = true;
            try { tick(); } finally { fieldTaskTick = false; }
          }
          return !queued && statusKind !== 'bad';
        },
        afterStep(events) {
          if (events.some(e => e.type === 'capture' && e.success || e.type === 'megaGem' || e.gem)) {
            fieldTaskTick = true;
            try { checkCatch(); } finally { fieldTaskTick = false; }
          }
        },
      };
      setInterval(tick, 2000);
      setInterval(() => { if (NS) checkCatch(); }, 700);
      tick(true);
      return true;
    };
    if (!mount()) {
      const observer = new MutationObserver(() => { if (mount()) observer.disconnect(); });
      observer.observe(document.body, { childList: true });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();

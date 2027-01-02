  // ---- 对战页：扩展到 MAIN world 的桥（复用工具箱对战引擎的 HTML 渲染与操作） ----
  (function () {
    const EMBED_VIEWS = ['sweep', 'daily', 'loop'];
    // Sweep and daily tasks share the native search, without applying a team or spending a run.
    let taskSearch = null;
    // The instant Pokéblock attack has its own job and event team. It never borrows the adventure team.
    let blocJob = null;
    function blocState() {
      const BB = NS.BlocBoss;
      if (!BB?.unlocked?.()) return { unlocked: false, running: !!blocJob && !blocJob.done, token: blocJob?.token, error: blocJob?.error };
      const f = btFights().find((x) => x.kind === 'bloc');
      return { unlocked: true, ready: !!f?.day, day: f?.day?.day, bossName: f?.day ? rawName(f.day.boss) : '',
        runsToday: f?.runs || 0, perDay: f?.per || 1, done: !!f?.played, running: !!blocJob && !blocJob.done,
        token: blocJob?.token, error: blocJob?.error };
    }
    function startBloc(o) {
      if (!ownsGameLock()) throw Error('请在负责存档的游戏标签页运行。');
      if (!NS.BlocBoss?.unlocked?.()) throw Error('宝可方块首领尚未解锁。');
      if (blocJob && !blocJob.done) return { token: blocJob.token };
      const G = NS.Game, save = G.S, f = btFights().find((x) => x.kind === 'bloc');
      if (!f?.day) throw Error('今日宝可方块首领未加载或尚未解锁，请先打开活动页。');
      const why = btCardError(f);
      if (why) throw Error('此对战暂不可用：' + why);
      if (f.played) return { done: true };
      const banned = new Set(o.excluded || []);
      const box = save.mons.filter((m) => !m.lent && !banned.has(m.uid) && btCan(f, m));
      const x = blocJob = { token: crypto.randomUUID(), stop: false, runs: 0, done: false };
      const invalid = () => G.S !== save || !ownsGameLock() || !!btCardError(f) || NS.BlocBoss.today?.()?.day !== f.day.day;
      let attacks = 0;
      void (async () => {
        try {
          while (!x.stop) {
            if (invalid()) throw Error('存档、账号或日期已变化，首领自动任务已停止。');
            const current = btFights().find((v) => v.kind === 'bloc');
            if (!current?.day) throw Error('今日首领数据已失效，请重新加载活动页。');
            const why = btCardError(current);
            if (why) throw Error('此对战暂不可用：' + why);
            if (current?.played) break;
            if (++attacks > current.per) throw Error('首领次数异常，已停止。');
            const result = await btBlocSearch(current, x, box);
            if (x.stop) break;
            if (invalid()) throw Error('存档、账号或日期已变化，首领自动任务已停止。');
            const team = result.best?.uids;
            if (!team?.length || !team.every((u) => box.some((m) => m.uid === u && save.mons.includes(m) && btCan(current, m))) || !btFits(current, team)) throw Error('没有符合首领规则的队伍，请检查禁用名单。');
            const before = G.eventTeam(NS.BlocBoss.TEAM_KEY).slice();
            const target = G.eventTeam(NS.BlocBoss.TEAM_KEY);
            target.splice(0, target.length, ...team);
            try {
              const why = NS.BlocBoss.why?.();
              if (why === 'played') break;
              if (why) throw Error('首领当前不可挑战：' + why);
              const runs = current.runs;
              if (!NS.BlocBoss.attack?.()) throw Error('首领攻击未成功，请重试。');
              if ((btFights().find((v) => v.kind === 'bloc')?.runs || 0) <= runs) throw Error('首领次数没有更新，已停止以避免重复攻击。');
            } finally { target.splice(0, target.length, ...before); G.save(); }
          }
        } catch (e) { if (!x.stop) x.error = String(e.message || e); }
        finally { x.done = true; }
      })();
      return { token: x.token };
    }
    function taskCatalog() {
      const LZ = NS.LegendZones, names = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
      const boss = (z) => {
        const foe = LZ.eliteFoe(z) || LZ.foe(z) || z.id;
        return { key: `${z.id}:${foe}`, name: rawName(foe), region: z.region,
          chroma: !!LZ.hasChroma?.(z) || !!z.chromaOf || !!z.chroma || !!LZ.chromaFoe(z), noElite: !!z.noElite };
      };
      return { version: NS.CONFIG.VERSION, legendBosses: [...LZ.ZONES, ...LZ.ROAM_ZONES].filter((z) => !z.wb).map(boss),
        leagueRegions: Object.entries(names).filter(([key]) => NS.STORY.chaptersOf(key)?.some((ch) => NS.STORY.CHAPTERS[ch]?.league)).map(([key, name]) => ({ key, name })),
        typeNames: { normal: '一般', fire: '火', water: '水', grass: '草', electric: '电', ice: '冰', fighting: '格斗', poison: '毒', ground: '地面', flying: '飞行', psychic: '超能力', bug: '虫', rock: '岩石', ghost: '幽灵', dragon: '龙', dark: '恶', steel: '钢', fairy: '妖精' } };
    }
    function taskFight(o) {
      const G = NS.Game, LZ = NS.LegendZones, id = Number(o.boss?.split(':')[0]), z = LZ.get(id), tier = Number(o.tier);
      if (o.mode === 'candy') {
        const f = btFights().find((f) => f.kind === 'candy');
        if (!f || f.day?.type !== o.candyType) throw new Error('今日糖果工厂数据已变化，请重新读取。');
        return f;
      }
      if (o.mode === 'league_elite') {
        if (![1, 2, 3, 4, 5].includes(tier) || !LZ.leagueOpen(o.region)) throw new Error('精英联盟当前不可挑战。');
        return { kind: 'league', key: `task:league:${o.region}:${tier}`, reg: o.region, tier, team: `league:${o.region}` };
      }
      if (!z || z.wb || z.mega || !['legend_elite', 'legend_capture'].includes(o.mode)) throw new Error('当前扫荡目标不可用。');
      if (o.roam) {
        const f = btFights().find((f) => f.kind === 'roam' && f.id === id);
        if (!f) throw new Error('游走传说当前不可捕捉。');
        return f;
      }
      const elite = o.mode === 'legend_elite';
      if (elite && (![1, 2, 3, 4, 5, 6].includes(tier) || (z.noElite && tier !== 6))) throw new Error('所选精英难度无效。');
      const chroma = elite && tier === BT_CHROMA ? LZ.chromaStage(id) : 0;
      if (elite && (tier === BT_CHROMA ? chroma !== 2 : !LZ.eliteOpen(z))) throw new Error('所选精英难度当前未开放。');
      const foe = (chroma ? LZ.chromaFoe(z) : null) || (elite ? LZ.eliteFoe(z) : LZ.foe(z)) || id;
      return { kind: elite ? 'elite' : 'zone', key: `task:${id}:${elite ? tier : 0}`, id, foe, tier: elite ? tier : 0, chroma, reg: z.region, team: `zone:${id}` };
    }
    function taskSearchState(token, stop = false) {
      const x = taskSearch;
      if (!x || x.token !== token) return { error: '配队任务已失效，请重新计算。' };
      x.seen = Date.now();
      if (stop) x.job.stop = true;
      if (x.invalid()) { x.job.stop = true; x.error = '存档、账号或活动已变化，请重新计算。'; }
      return { token, running: !x.done, stopped: !!x.job.stop, error: x.error,
        retryable: !!x.retryable, progress: { done: x.job.runs, total: x.job.total, waits: !!x.job.waits, waitWhy: x.job.waitWhy }, result: x.done && !x.job.stop ? x.result : null };
    }
    function startTaskSearch(o) {
      if (btJob || btAll) return { error: '另一个配队计算正在进行，请先停止。' };
      if (!ownsGameLock()) return { error: '请在负责存档的游戏标签页计算。' };
      const G = NS.Game, save = G.S, f = taskFight(o);
      const why = btCardError(f);
      if (why) return { error: '此对战暂不可用：' + why };
      const uids = Array.isArray(o.uids) ? [...new Set(o.uids.filter((u) => typeof u === 'string'))] : [];
      const away = new Set(btAwayMons().map((m) => m.uid));
      const box = uids.map((u) => G.getMon(u)).filter((m) => m && save.mons.includes(m) && !m.lent && !away.has(m.uid) && btCan(f, m));
      if (!box.length) return { error: '没有可上阵的宝可梦。' };
      const token = crypto.randomUUID(), job = btJob = { key: f.key, runs: 0, t0: Date.now(), stop: false };
      const keyOf = (m) => JSON.stringify([m.id, m.level, m.shiny, m.rank, m.sb, m.taste, m.ban, btMonKey(m)]);
      const keys = new Map(box.map((m) => [m.uid, keyOf(m)])), day = f.day?.day;
      const targetKey = (f) => JSON.stringify([f.kind, f.id, f.foe, f.tier, f.chroma, f.reg, f.day?.day, f.day?.type]);
      const target = targetKey(f), sameTarget = () => { try { return targetKey(taskFight(o)) === target; } catch { return false; } };
      const invalid = () => G.S !== save || !ownsGameLock() || !!btCardError(f) || box.some((m) => !save.mons.includes(m) || keyOf(m) !== keys.get(m.uid) || !btCan(f, m))
        || !sameTarget() || (f.kind === 'candy' && (NS.CandyRun.today()?.day !== day || NS.CandyRun.today()?.type !== f.day.type));
      const x = taskSearch = { token, job, invalid, seen: Date.now(), done: false, result: null, error: '' };
      const watch = setInterval(() => { if (invalid() || Date.now() - x.seen > 20000) job.stop = true; }, 500);
      void (async () => {
        try {
          await simWait(job);
          if (job.stop || invalid()) throw new Error('配队计算已停止或存档已变化。');
          const r = await btSearchOf(f)(f, job, { box, home: true, nativeBans: o.autoBan === true });
          if (job.stop || invalid()) throw new Error('配队计算已停止或存档已变化。');
          const best = r.best;
          if (!best?.uids?.length) throw new Error('没有找到有效队伍。');
          const team = best.uids.map((uid) => {
            const m = G.getMon(uid), bans = best.ban?.bans?.[uid]?.ban || m.ban || [];
            return { uid, id: m.id, name: rawName(m.id), shiny: !!m.shiny, level: m.level, rank: G.rankOf(m), banKeys: bans };
          });
          let summary = { winRate: best.wins / best.n, runs: best.n, avgFloor: best.floor, maxFloor: best.top };
          if (o.verify && f.kind !== 'candy') {
            const checked = await btVerifySweep({ mode: o.mode, zoneId: f.id, region: f.reg, tier: f.tier,
              team: team.map((m) => ({ ...G.getMon(m.uid), ban: m.banKeys })), threshold: Number(o.threshold) });
            if (!checked || checked.waiting) throw Object.assign(new Error('原生胜率复核暂停或失败，请回到冒险页面后重试。'), { retryable: true });
            summary = { ...summary, winRate: checked.winRate, runs: checked.n };
          }
          if (job.stop || invalid()) throw new Error('配队结果已失效。');
          x.result = { mode: o.mode, zoneId: f.id || null, region: f.reg, team, summary, nativeVerified: true };
        } catch (e) { x.error = e.message || String(e); x.retryable = !!e.retryable; }
        finally { clearInterval(watch); x.done = true; if (btJob === job) btJob = null; }
      })();
      return { token, running: true };
    }
    function progressOf() {
      if (btJob) {
        const total = +btJob.total || 0, done = +btJob.runs || 0;
        return { done, total, waits: !!btJob.waits, waitWhy: btJob.waitWhy || '', pct: total ? Math.min(99, Math.round(100 * done / total)) : null };
      }
      if (btAll) {
        const total = btAll.keys?.length || 0, done = Math.min(btAll.at || 0, total);
        return { done, total, waits: false, pct: total ? Math.min(99, Math.round(100 * done / total)) : null };
      }
      return null;
    }
    function renderState() {
      try {
        if (EMBED_VIEWS.includes(btView)) btView = 'all';
        const html = battleNativeHTML();
        const opts = btSimOptions ? btSimOptions() : null;
        const m = /data-pcg-embed="([^"]+)"/.exec(html || '');
        if (m) {
          try {
            const u = new URL(m[1]);
            const mod = u.searchParams.get('mod'), sub = u.searchParams.get('sub');
            const view = mod === 'loop' ? 'loop' : sub === 'sweep' ? 'sweep' : sub === 'daily' ? 'daily' : null;
            if (view) return { ok: true, embedView: view, busy: !!(btJob || btAll), options: opts, progress: progressOf() };
          } catch (_) {}
        }
        return { ok: true, html, busy: !!(btJob || btAll), busyKey: btJob?.key || null, batch: !!btAll, options: opts, progress: progressOf() };
      } catch (e) { return { ok: true, html: battleFallbackHTML(e), busy: !!(btJob || btAll), busyKey: btJob?.key || null, batch: !!btAll }; }
    }
    function act(o) {
      const kind = o.kind, val = o.value;
      try {
        if (['calc', 'go', 'apply', 'tw-ban'].includes(kind)) {
          const f = btFights().find((x) => x.key === String(val || ''));
          const why = btCardError(f);
          if (why) return { ok: false, error: '此对战暂不可用：' + why };
        }
        if (kind === 'all') { void btComputeAll(String(val || '').split(' ').filter(Boolean)); return renderState(); }
        if (kind === 'calc') { void btCompute(String(val || '')); return renderState(); }
        if (kind === 'stop') { btStopCompute(); return renderState(); }
        if (kind === 'go') { Promise.resolve(btStartFight(String(val || ''))).catch(() => {}); return renderState(); }
        if (kind === 'apply') {
          btNotice = null;
          const key = String(val || '');
          const ok = btApply(key, o.which || 'best', o.bans === '1' || o.bans === 1);
          if (ok && (o.go === '1' || o.go === 1)) Promise.resolve(btStartFight(key)).catch(() => {});
          return renderState();
        }
        if (kind === 'tw-ban') { btTowerBan(String(val || '')); return renderState(); }
        if (kind === 'unban') { banUndo(String(val || '').split(' ').filter(Boolean)); return renderState(); }
        if (kind === 'view') {
          const v = oneOf(String(val || ''), BT_VIEWS, 'raid');
          if (EMBED_VIEWS.includes(v)) return { ok: true, embedView: v };
          btView = v; store.set('btView', btView);
          return renderState();
        }
        if (kind === 'reg') { btReg = String(val || 'all'); store.set('btReg', btReg); return renderState(); }
        if (kind === 'mstep') { const [id, step] = String(val || '').split(':').map(Number); btMegaPick[id] = step; return renderState(); }
        if (kind === 'etier') { const [id, tier] = String(val || '').split(':').map(Number); btElitePick[id] = tier; return renderState(); }
        if (kind === 'mining') { btToggleIgnoreMining(); return renderState(); }
        if (kind === 'opt') {
          const key = String(o.key || ''), on = o.value === true || o.value === 1 || o.value === '1';
          const r = typeof btSetOption === 'function' ? btSetOption(key, on) : { ok: false, error: '模拟选项不可用' };
          if (!r || r.ok === false) return { ok: false, error: r?.error || '设置模拟选项失败', options: btSimOptions ? btSimOptions() : null };
          return renderState();
        }
        if (kind === 'raid-min') { if (val !== '' && val != null) setRaidMin(val); return renderState(); }
        if (kind === 'queue-row') { toggleQueueRow(+o.row, +o.id); return renderState(); }
        if (kind === 'cx-add') { toggleCx(+val); try { tick(true); } catch (_) {} return renderState(); }
        if (kind === 'cast-toggle') { castAutoToggle(); return renderState(); }
        if (kind === 'cast-start') { castAutoStartCurrent(); return renderState(); }
        if (kind === 'cast-stop') { castAutoStop(); return renderState(); }
        if (kind === 'cast-clear') { try { store.del('castAutoHistory'); } catch (_) {} return renderState(); }
        if (kind === 'cast-see') { try { window.__pcgClosePanel?.(); } catch (_) {} setTimeout(() => { try { location.reload(); } catch (_) {} }, 0); return renderState(); }
        if (kind === 'cast-cfg') {
          const patch = {};
          if (o.key === 'capOn') patch.capOn = !!o.value;
          else if (o.key === 'cutMin') patch.cutMin = Number(o.value) || 10;
          else if (o.key === 'rolls') patch.rolls = Number(o.value) || 0;
          setCastAutoCfg(patch);
          return renderState();
        }
        if (kind === 'try-open') { tryToggle(String(val || '')); return renderState(); }
        if (kind === 'try') { tryDo(String(o.what || ''), o.value); return renderState(); }
        if (kind === 'try-ask') { tryAsk(String(o.k || ''), o.value); return renderState(); }
        return { ok: false, error: '未知对战操作：' + kind };
      } catch (e) { return { ok: false, error: '对战操作失败：' + String(e?.message || e) }; }
    }
    window.__pcgBattleBridge = {
      handle(options) {
        try {
          if (options?.op === 'state') return renderState();
          if (options?.op === 'act') return act(options);
          if (options?.op === 'verify-sweep') return btVerifySweep(options);
          if (options?.op === 'task-catalog') return taskCatalog();
          if (options?.op === 'daily-bloc-state') return blocState();
          if (options?.op === 'daily-bloc-start') return startBloc(options);
          if (options?.op === 'daily-bloc-stop') { if (blocJob && (!options.token || options.token === blocJob.token)) blocJob.stop = true; return blocState(); }
          if (options?.op === 'task-search-start') return startTaskSearch(options);
          if (options?.op === 'task-search-state') return taskSearchState(options.token);
          if (options?.op === 'task-search-stop') return taskSearchState(options.token || taskSearch?.token, true);
          return { ok: false, error: '未知操作' };
        } catch (e) { return { ok: false, error: String(e?.message || e) }; }
      },
    };
  })();

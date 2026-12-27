  // ---- 自定义模拟 / 培养方案：扩展到 MAIN world 的桥（复用工具箱对战引擎，面板 UI 迁移到 panel.html） ----
  (function () {
    const TRAIN_GROUPS = { zone: '传说区域', elite: '精英', mraid: '传说团体战', mch: '章节 Mega', league: '联盟', roam: '游荡传说', wbz: '阿尔宙斯', wb: '世界首领', raid: '每日团体战', bloc: '宝可方块首领', candy: '糖果工厂', tower: '对战塔', gym: '道馆' };
    const pendingOpen = new Set();
    let selectedKey = null;

    function fightLabel(f) {
      let name = '', sub = '';
      try {
        const tierRoman = (t) => BT_ROMAN[(t || 1) - 1] || String(t || 1);
        const tierTxt = (t) => t === BT_CHROMA ? '✦' : t === BT_MCAP ? '捕获' : '精英 ' + tierRoman(t);
        if (f.kind === 'zone') { name = nameOf(f.foe ?? f.id); sub = regionName(f.reg) + (f.state === 'open' ? ' · 可挑战' : f.state === 'closed' ? ' · 已捕获' : ' · 已封印'); }
        else if (f.kind === 'elite') { name = nameOf(f.foe ?? f.id); sub = regionName(f.reg) + ' · ' + tierTxt(f.tier); }
        else if (f.kind === 'mraid') { name = nameOf(f.foe ?? f.id); sub = '传说团体战 · ' + tierTxt(f.tier) + (f.ahead ? ' · 下周' : ''); }
        else if (f.kind === 'mch') { name = nameOf(f.foe ?? f.id); sub = '章节 Mega · ' + chapterName(f.ch) + (f.shiny ? ' ✦' : ''); }
        else if (f.kind === 'league') { name = regionName(f.reg) + ' 联盟'; sub = '联盟 · ' + tierRoman(f.tier); }
        else if (f.kind === 'roam') { name = nameOf(f.foe ?? f.id); sub = '游荡传说 · ' + chapterName(f.ch); }
        else if (f.kind === 'wbz') { name = nameOf(493); sub = '阿尔宙斯 · 捕获'; }
        else if (f.kind === 'wb') { name = '世界首领'; sub = f.foe != null ? nameOf(f.foe) : ''; }
        else if (f.kind === 'raid') { name = f.foe != null ? nameOf(f.foe) : '每日团体战'; sub = regionName(f.reg || ''); }
        else if (f.kind === 'bloc') { name = '宝可方块首领'; sub = f.day?.taste ? String(f.day.taste) : ''; }
        else if (f.kind === 'candy') { name = '糖果工厂'; sub = f.best ? '最高 ' + f.best + ' 层' : ''; }
        else if (f.kind === 'tower') { name = '对战塔'; sub = f.floor ? '当前第 ' + f.floor + ' 层' : ''; }
        else if (f.kind === 'gym') { name = (f.gym?.leader ? tr(f.gym.leader) : f.boss?.trainer ? tr(f.boss.trainer) : '') || chapterName(f.ch) || '道馆战'; sub = (f.gym ? '道馆' : '章节战') + ' · ' + chapterName(f.ch); }
      } catch (_) {}
      if (!name) name = f.key;
      return { key: f.key, kind: f.kind, group: TRAIN_GROUPS[f.kind] || f.kind, label: name, sub: sub || '', ready: !!btRes[f.key] && !btRes[f.key]?.failed };
    }
    function findFight(key) {
      try { return (btFights() || []).find((f) => f.key === key) || null; } catch (_) { return null; }
    }
    function listFights() {
      let fights = [];
      try { fights = btFights() || []; } catch (e) { return { ok: false, error: '读取对战列表失败：' + String(e?.message || e) }; }
      const rows = [];
      for (const f of fights) {
        try { if (btOff(f)) continue; } catch (_) {}
        const meta = fightLabel(f);
        meta.ready = !!btRes[f.key] && !btRes[f.key]?.failed;
        rows.push(meta);
      }
      return { ok: true, fights: rows, busyKey: btJob?.key || null, batch: !!btAll, options: btSimOptions ? btSimOptions() : null };
    }
    function stateOf(key) {
      const f = findFight(key);
      if (!f) return { ok: false, error: '这场对战当前不可用（可能已结束或未解锁）。' };
      try { if (btOff(f)) return { ok: false, error: '这场对战当前不可用（可能已结束或未解锁）。' }; } catch (_) {}
      let r = btRes[key];
      if (selectedKey === key && (!r || r.update) && !btJob && !btAll) {
        pendingOpen.add(key);
        try { void btCompute(key); } catch (_) {}
        r = btRes[key];
      }
      if (r && !r.failed && !r.update && pendingOpen.has(key)) {
        pendingOpen.delete(key);
        try { if (btTry?.key !== key) tryToggle(key); } catch (_) {}
      }
      const ready = !!r && !r.failed && !r.update;
      let html = '';
      if (ready) {
        try { html = tryHTML(f); } catch (e) { return { ok: false, error: '渲染培养面板失败：' + String(e?.message || e) }; }
      }
      const x = btTry && btTry.key === key ? btTry : null;
      const activeJob = btJob && (btJob.key === key || (x && x.job === btJob)) ? btJob : null;
      const calcTotal = +activeJob?.total || 0, calcDone = +activeJob?.runs || 0;
      return {
        ok: true, key, ready,
        computing: !!(btJob && (btJob.key === key || (x && x.job === btJob && !x.find?.on && !x.res.size))),
        busyOther: !!((btJob && !(btJob.key === key || (x && x.job === btJob))) || (btAll && !ready)),
        busyKey: btJob?.key || null,
        failed: !!r?.failed,
        stale: !!(ready && (r.stale || (typeof btChanged === 'function' && btChanged(r, [r.now, r.best])))),
        waits: !!activeJob?.waits,
        waitWhy: activeJob?.waitWhy || '',
        heldMs: +activeJob?.held || 0,
        calcProgress: activeJob && calcTotal ? { done: calcDone, total: calcTotal } : null,
        progress: x?.find?.on && x.find.total ? { done: x.find.done || 0, total: x.find.total, mode: x.find.mode || 'find' } : null,
        options: btSimOptions ? btSimOptions() : null,
        html,
      };
    }
    function selectFight(key) {
      const f = findFight(key);
      if (!f) return { ok: false, error: '这场对战当前不可用（可能已结束或未解锁）。' };
      try { if (btOff(f)) return { ok: false, error: '这场对战当前不可用（可能已结束或未解锁）。' }; } catch (_) {}
      selectedKey = key;
      if (btTry && btTry.key !== key) { try { btTry.job.stop = true; } catch (_) {} btTry = null; }
      const r = btRes[key];
      if (!r || r.failed || r.update) {
        pendingOpen.add(key);
        if (!btJob && !btAll) { try { void btCompute(key); } catch (e) { return { ok: false, error: '启动计算失败：' + String(e?.message || e) }; } }
      } else {
        pendingOpen.delete(key);
        try { if (btTry?.key !== key) tryToggle(key); else tryRun(); } catch (e) { return { ok: false, error: '打开培养面板失败：' + String(e?.message || e) }; }
      }
      return stateOf(key);
    }
    function recalc(key) {
      const f = findFight(key);
      if (!f) return { ok: false, error: '这场对战当前不可用（可能已结束或未解锁）。' };
      if (btTry) { try { btTry.job.stop = true; } catch (_) {} btTry = null; }
      delete btRes[key];
      pendingOpen.add(key);
      selectedKey = key;
      if (!btJob && !btAll) { try { void btCompute(key); } catch (e) { return { ok: false, error: '启动计算失败：' + String(e?.message || e) }; } }
      return stateOf(key);
    }
    function click(key, what, value) {
      const f = findFight(key);
      if (!f) return { ok: false, error: '这场对战当前不可用。' };
      if (what === 'open') {
        try { tryToggle(key); } catch (e) { return { ok: false, error: '打开培养面板失败：' + String(e?.message || e) }; }
        return stateOf(key);
      }
      if (!btTry || btTry.key !== key) return stateOf(key);
      try { tryDo(what, value); } catch (e) { return { ok: false, error: '操作失败：' + String(e?.message || e) }; }
      return stateOf(key);
    }
    function ask(key, k, value) {
      if (!btTry || btTry.key !== key) return stateOf(key);
      try { tryAsk(k, value); } catch (e) { return { ok: false, error: '筛选失败：' + String(e?.message || e) }; }
      return stateOf(key);
    }
    window.__pcgTrainBridge = {
      handle(options) {
        const op = options?.op;
        try {
          if (op === 'list') return listFights();
          if (op === 'select') return selectFight(String(options?.key || ''));
          if (op === 'recalc') return recalc(String(options?.key || ''));
          if (op === 'state') return stateOf(String(options?.key || ''));
          if (op === 'click') return click(String(options?.key || ''), String(options?.what || ''), options?.value);
          if (op === 'ask') return ask(String(options?.key || ''), String(options?.k || ''), options?.value);
          if (op === 'option') {
            const res = typeof btSetOption === 'function' ? btSetOption(String(options?.key || ''), options?.value) : { ok: false, error: '模拟选项不可用' };
            if (!res || res.ok === false) return { ok: false, error: res?.error || '设置模拟选项失败', options: btSimOptions ? btSimOptions() : null };
            if (selectedKey) {
              if (!btJob && !btAll) { pendingOpen.add(selectedKey); try { void btCompute(selectedKey); } catch (_) {} }
              return Object.assign(stateOf(selectedKey), { ok: true, options: btSimOptions ? btSimOptions() : null });
            }
            return { ok: true, options: btSimOptions ? btSimOptions() : null };
          }
          return { ok: false, error: '未知的训练操作：' + op };
        } catch (e) { return { ok: false, error: String(e?.message || e) }; }
      },
    };
  })();

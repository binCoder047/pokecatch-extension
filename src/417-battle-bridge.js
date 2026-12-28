  // ---- 对战页：扩展到 MAIN world 的桥（复用工具箱对战引擎的 HTML 渲染与操作） ----
  (function () {
    const EMBED_VIEWS = ['sweep', 'daily', 'sim', 'train', 'loop'];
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
            const view = mod === 'train' ? 'train' : mod === 'loop' ? 'loop' : sub === 'sweep' ? 'sweep' : sub === 'daily' ? 'daily' : mod === 'elite' ? 'sim' : null;
            if (view) return { ok: true, embedView: view, busy: !!(btJob || btAll), options: opts, progress: progressOf() };
          } catch (_) {}
        }
        return { ok: true, html, busy: !!(btJob || btAll), busyKey: btJob?.key || null, batch: !!btAll, options: opts, progress: progressOf() };
      } catch (e) { return { ok: false, error: '渲染对战页失败：' + String(e?.message || e) }; }
    }
    function act(o) {
      const kind = o.kind, val = o.value;
      try {
        if (kind === 'all') { void btComputeAll(String(val || '').split(' ').filter(Boolean)); return renderState(); }
        if (kind === 'calc') { void btCompute(String(val || '')); return renderState(); }
        if (kind === 'stop') { if (btJob) btJob.stop = true; return renderState(); }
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
          return { ok: false, error: '未知操作' };
        } catch (e) { return { ok: false, error: String(e?.message || e) }; }
      },
    };
  })();

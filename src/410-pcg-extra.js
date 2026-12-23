  // ---- misaka版 v4.0 扩展：蛛模块嵌入 + 拆超级石（Mega 还原 / 存档备份恢复） ----
  function pcgExtBaseUrl() {
    try { return document.documentElement.dataset.pcgExtBase || ''; } catch (_) { return ''; }
  }
  function pcgEmbedHTML(mod, opts) {
    opts = opts || {};
    const base = pcgExtBaseUrl();
    if (!base) return `<div class="cc-sec cc-empty">扩展资源尚未就绪，请刷新页面重试。</div>`;
    const q = new URLSearchParams();
    q.set('pcg', '1');
    q.set('group', opts.group || 'single');
    q.set('mod', mod || '');
    if (opts.sub) q.set('sub', opts.sub);
    const src = base + 'panel.html?' + q.toString();
    const style = `height:${opts.height || '520px'}`;
    return `<div class="pcg-embed${(opts.group || opts.fill) ? ' pcg-embed-tab' : ''}" style="${esc(style)}"><iframe src="${esc(src)}" title="${esc(opts.title || 'Misaka 模块')}" allow="clipboard-write"></iframe></div>`;
  }
  function pcgMegaItems() {
    try {
      if (!NS || !NS.Game || !NS.Game.S || !NS.Mega || !NS.Mega.byMega) return [];
      const mons = NS.Game.S.mons || [], out = [];
      for (const mon of mons) {
        if (!mon || mon.id == null) continue;
        const gem = NS.Mega.byMega[mon.id];
        if (gem) out.push({ mon, gem });
      }
      return out;
    } catch (_) { return []; }
  }
  function pcgSplitName(id) {
    try { return (NS.Game && NS.Game.DEX && NS.Game.DEX[id] && NS.Game.DEX[id].name) || ('#' + id); }
    catch (_) { return '#' + id; }
  }
  function pcgSplitBase(id) {
    try { return (NS.FORMS && typeof NS.FORMS.baseOf === 'function') ? NS.FORMS.baseOf(id) : null; }
    catch (_) { return null; }
  }
  function pcgSplitHTML(collapsible) {
    let ready = false;
    try { ready = !!(NS && NS.Game && NS.Game.S && NS.Mega && NS.Mega.byMega); } catch (_) {}
    const items = ready ? pcgMegaItems() : [];
    const rows = items.map(({ mon, gem }) => {
      const baseId = pcgSplitBase(mon.id);
      const sub = `Lv.${mon.level == null ? '?' : mon.level}${mon.rank ? ` · 等阶${mon.rank}` : ''}${baseId ? ` · 还原为 ${esc(pcgSplitName(baseId))}` : ''}${gem ? ` · 返还 ${esc(gem.z || gem.k || '超级石')}` : ''}`;
      return `<div class="pcg-split-row"><div class="nm"><span class="${mon.shiny ? 'sw' : ''}">${mon.shiny ? '✦ ' : ''}${esc(pcgSplitName(mon.id))}</span><small>${sub}</small></div><button type="button" class="cc-radd" data-pcg-act="unmega" data-pcg-uid="${esc(String(mon.uid))}">拆下</button></div>`;
    }).join('');
    const body = !ready ? '<div class="cc-empty">等待游戏加载…</div>'
      : rows ? rows : '<div class="cc-empty">当前存档没有可拆下的 Mega 宝可梦。</div>';
    const tools = `<div class="pcg-split-tools"><button type="button" data-pcg-act="backup">⬇ 备份存档</button><button type="button" data-pcg-act="restore">⬆ 恢复存档</button></div>`
      + `<div class="pcg-note">拆下后宝可梦变回普通形态，超级石返还到「收藏 › 超级石」。恢复存档会覆盖当前进度并刷新页面。</div>`;
    if (collapsible) {
      return `<details class="cc-sec pcg-split-details"><summary><span>拆超级石（Mega 还原）</span><span class="cc-meta">${items.length ? items.length + ' 只' : ''}</span></summary>${tools}${body}</details>`;
    }
    return `<div class="cc-sec"><div class="cc-label"><span>拆超级石（Mega 还原）</span><span class="cc-meta">${items.length ? items.length + ' 只' : ''}</span></div>${tools}${body}</div>`;
  }
  function pcgCultivateHTML() {
    return pcgSplitHTML(true) + pcgEmbedHTML('pokeblock', { group: 'cultivate', fill: true, height: '520px', title: '培育' });
  }
  function pcgBattleExtra() { return ''; }
  (function pcgExtraBind(){
    if (window.__pcgExtraBound) return;
    window.__pcgExtraBound = true;
    function splitAct(act, el) {
      if (act === 'backup') {
        try {
          const raw = localStorage.getItem('gachamon-save-v1');
          if (!raw) { window.alert('没有找到本地存档（gachamon-save-v1）。\n请先进入游戏，让存档写入本地。'); return; }
          const blob = new Blob([raw], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const d = new Date(), pad = (n) => String(n).padStart(2, '0');
          a.href = url;
          a.download = 'pokecatch-存档-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '_' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + '.json';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
        } catch (e) { window.alert('备份失败：' + (e && e.message ? e.message : e)); }
        return;
      }
      if (act === 'restore') {
        const input = document.createElement('input');
        input.type = 'file'; input.accept = '.json,application/json'; input.style.display = 'none';
        input.addEventListener('change', () => {
          const f = input.files && input.files[0];
          input.remove();
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            try {
              const text = String(reader.result || '');
              if (!text.trim()) throw new Error('文件内容为空');
              JSON.parse(text);
              if (!window.confirm('确定用这个备份覆盖当前存档吗？\n当前进度会被替换。建议先点「备份存档」留一份当前进度。')) return;
              localStorage.setItem('gachamon-save-v1', text);
              location.reload();
            } catch (e2) { window.alert('恢复失败（文件可能不是有效的存档）：' + (e2 && e2.message ? e2.message : e2)); }
          };
          reader.onerror = () => window.alert('读取文件失败。');
          reader.readAsText(f);
        });
        document.body.appendChild(input); input.click();
        return;
      }
      if (act === 'unmega') {
        const uid = el.getAttribute('data-pcg-uid') || '';
        let mon = null;
        try { mon = (NS.Game.S.mons || []).find((m) => String(m && m.uid) === uid); } catch (_) {}
        if (!mon) { window.alert('找不到这只宝可梦，请刷新面板。'); return; }
        const baseId = pcgSplitBase(mon.id);
        const name = pcgSplitName(mon.id);
        const target = baseId ? pcgSplitName(baseId) : '普通形态';
        if (!window.confirm('确定要拆下 ' + name + ' 的超级石吗？\n它会变回「' + target + '」，超级石返还到「收藏 › 超级石」。')) return;
        el.disabled = true; el.textContent = '处理中…';
        try {
          const res = NS.Mega.unmega(mon.uid);
          if (res && res.to != null) {
            try { render(true); } catch (_) {}
            return;
          }
          let why = '无法拆下（未知原因）';
          try { if (typeof NS.Mega.unwhy === 'function') { const r = NS.Mega.unwhy(mon); if (typeof r === 'string' && r) why = r; } } catch (_) {}
          window.alert(why);
          el.disabled = false; el.textContent = '拆下';
        } catch (e) {
          window.alert('还原出错：' + (e && e.message ? e.message : e));
          el.disabled = false; el.textContent = '拆下';
        }
      }
    }
    document.addEventListener('click', (e) => {
      const el = e.target && e.target.closest && e.target.closest('[data-pcg-act]');
      if (!el) return;
      e.preventDefault(); e.stopPropagation();
      splitAct(el.getAttribute('data-pcg-act'), el);
    }, true);
  })();

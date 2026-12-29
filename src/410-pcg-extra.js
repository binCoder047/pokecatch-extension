  // ---- misaka版 v4.0 扩展：蛛模块嵌入 + 拆超级石（Mega 还原 / 存档备份恢复） ----
  const PCG_RESTORE_BACKUP_KEY = 'gachamon-save-v1.before-restore';
  // 游戏 unwhy 返回的固定原因文案（默认法语）映射为中文；未命中则原样返回
  const PCG_WHY_ZH = {
    "Cette Méga n'a pas de Méga-Gemme à reprendre.": '没有可返还的超级石（不是用超级石 Mega 进化的）',
    "Il est à la Pension.": '它在寄养所，先取回后再拆',
    "Il est en expédition au Souterrain.": '它正在地下远征，等它回来后再拆',
    "Il est dans un échange en cours.": '它正在交易中，交易结束后再拆',
  };
  function pcgLocalizeWhy(why) {
    if (!why) return '';
    const raw = String(why).trim();
    return PCG_WHY_ZH[raw] || raw;
  }
  function pcgExtBaseUrl() {
    try { return document.documentElement.dataset.pcgExtBase || ''; } catch (_) { return ''; }
  }
  // 嵌入面板的 iframe 常驻在 #cc-panel 内的固定图层中，切换主标签/对战子标签或关闭面板时
  // 只隐藏、不销毁，这样一键扫荡/日常等轮询任务不会因为切换页面而被中断。
  var pcgEmbedPool = pcgEmbedPool || new Map();
  var pcgEmbedLayer = pcgEmbedLayer || null, pcgEmbedBound = pcgEmbedBound || false, pcgEmbedScheduled = pcgEmbedScheduled || false;
  var pcgPendingDexTab = pcgPendingDexTab || '';
  function pcgDexExtOrigin() {
    try { return new URL(pcgExtBaseUrl()).origin; } catch (_) { return ''; }
  }
  function domMarkPcgDexTab(tab) {
    if (typeof panel === 'undefined' || !panel) return;
    panel.querySelectorAll('[data-pcg-dex-tab]').forEach((b) => {
      const on = b.dataset.pcgDexTab === tab;
      b.classList.toggle('cc-sel', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  function pcgSendDexTab(tab) {
    if (!['mons', 'shiny', 'stones', 'automega'].includes(tab)) return;
    pcgPendingDexTab = tab;
    domMarkPcgDexTab(tab);
    try { setDexView(tab); if (typeof dexControls === 'function') dexControls(); } catch (_) {}
    let live = null;
    try {
      for (const item of pcgEmbedPool.values()) {
        const src = item?.iframe?.getAttribute('src') || item?.iframe?.src || '';
        if (/[?&]mod=dex(?:&|$)/.test(src)) { live = item; break; }
      }
    } catch (_) {}
    if (!live?.iframe?.contentWindow) return;
    const origin = pcgDexExtOrigin();
    if (!origin) return;
    try { live.iframe.contentWindow.postMessage({ type: 'pcg-dex-tab', tab }, origin); } catch (_) {}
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
    return `<div class="pcg-embed pcg-embed-slot${(opts.group || opts.fill) ? ' pcg-embed-tab' : ''}" data-pcg-embed="${esc(src)}" data-pcg-title="${esc(opts.title || 'Pokémon 模块')}" style="${esc(style)}"></div>`;
  }
  function pcgEmbedPostVis(live, visible, force = false) {
    if (!live) return;
    live.wanted = visible;
    if (!force && live.vis === visible) return;
    live.vis = visible;
    try { live.iframe?.contentWindow?.postMessage({ type: 'pcg-embed-visibility', visible: visible === true }, '*'); } catch (_) {}
  }
  function pcgEmbedHide(live) {
    pcgEmbedPostVis(live, false);
    const w = live.wrap;
    w.style.visibility = 'hidden';
    w.style.opacity = '0';
    w.style.pointerEvents = 'none';
    w.style.left = '-9999px';
    w.style.top = '-9999px';
    w.style.clipPath = 'none';
  }
  function syncPcgEmbeds() {
    if (typeof panel === 'undefined' || !panel || !pcgEmbedPool) return;
    if (!pcgEmbedBound) {
      pcgEmbedBound = true;
      const run = () => {
        if (pcgEmbedScheduled) return;
        pcgEmbedScheduled = true;
        requestAnimationFrame(() => { pcgEmbedScheduled = false; try { syncPcgEmbeds(); } catch {} });
      };
      window.addEventListener('resize', run);
      document.addEventListener('scroll', run, true);
      new MutationObserver(run).observe(panel, { attributes: true, attributeFilter: ['style', 'class'] });
      window.addEventListener('message', (event) => {
        if (!event.data || event.data.type !== 'pcg-dex-tab-state') return;
        const origin = pcgDexExtOrigin();
        if (origin && event.origin !== origin) return;
        const tab = String(event.data.tab || '');
        if (['mons', 'shiny', 'stones', 'automega'].includes(tab)) domMarkPcgDexTab(tab);
      });
      setInterval(() => { if (panel.classList.contains('cc-open')) run(); }, 800);
    }
    if (!pcgEmbedLayer || !pcgEmbedLayer.isConnected) {
      pcgEmbedLayer = document.createElement('div');
      pcgEmbedLayer.className = 'cc-pcg-embed-layer';
      panel.append(pcgEmbedLayer);
    }
    const open = panel.classList.contains('cc-open');
    const bodyRect = open && typeof body !== 'undefined' && body ? body.getBoundingClientRect() : null;
    const seen = new Set();
    panel.querySelectorAll('.pcg-embed-slot').forEach((slot) => {
      const src = slot.dataset.pcgEmbed;
      if (!src || !slot.isConnected) return;
      seen.add(src);
      let live = pcgEmbedPool.get(src);
      if (!live) {
        const wrap = document.createElement('div');
        wrap.className = 'pcg-embed pcg-embed-live';
        const iframe = document.createElement('iframe');
        iframe.src = src;
        iframe.title = slot.dataset.pcgTitle || 'Pokémon 模块';
        iframe.allow = 'clipboard-write';
        wrap.append(iframe);
        pcgEmbedLayer.append(wrap);
        live = { wrap, iframe };
        pcgEmbedPool.set(src, live);
        iframe.addEventListener('load', () => {
          try { pcgEmbedPostVis(live, live.wanted === true, true); } catch (_) {}
          try {
            const src = iframe.getAttribute('src') || '';
            const origin = pcgDexExtOrigin();
            if (origin && pcgPendingDexTab && /[?&]mod=dex(?:&|$)/.test(src)) iframe.contentWindow?.postMessage({ type: 'pcg-dex-tab', tab: pcgPendingDexTab }, origin);
          } catch (_) {}
        });
        pcgEmbedHide(live);
      }
      if (!open) { pcgEmbedHide(live); return; }
      const r = slot.getBoundingClientRect();
      if (!r.width || !r.height) { pcgEmbedHide(live); return; }
      let top = 0, right = 0, bottom = 0, left = 0;
      if (bodyRect) {
        top = Math.max(0, bodyRect.top - r.top);
        bottom = Math.max(0, r.bottom - bodyRect.bottom);
        left = Math.max(0, bodyRect.left - r.left);
        right = Math.max(0, r.right - bodyRect.right);
        if (top + bottom >= r.height || left + right >= r.width) { pcgEmbedHide(live); return; }
      }
      const w = live.wrap;
      w.style.left = r.left + 'px';
      w.style.top = r.top + 'px';
      w.style.width = r.width + 'px';
      w.style.height = r.height + 'px';
      w.style.visibility = 'visible';
      w.style.opacity = '1';
      w.style.pointerEvents = 'auto';
      w.style.clipPath = bodyRect ? `inset(${top}px ${right}px ${bottom}px ${left}px)` : 'none';
      pcgEmbedPostVis(live, true);
    });
    for (const [key, live] of pcgEmbedPool) if (!seen.has(key)) pcgEmbedHide(live);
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
    let loaded = false, apiOk = false, hasUnwhy = false;
    try {
      loaded = !!(NS && NS.Game && NS.Game.S && NS.Mega && NS.Mega.byMega);
      apiOk = loaded && typeof NS.Mega.unmega === 'function';
      hasUnwhy = loaded && typeof NS.Mega.unwhy === 'function';
    } catch (_) {}
    const ready = loaded && apiOk;
    const items = ready ? pcgMegaItems() : [];
    const rows = items.map(({ mon, gem }) => {
      const baseId = pcgSplitBase(mon.id);
      const sub = `Lv.${mon.level == null ? '?' : mon.level}${mon.rank ? ` · 等阶${mon.rank}` : ''}${baseId ? ` · 还原为 ${esc(pcgSplitName(baseId))}` : ''}${gem ? ` · 返还 ${esc(gem.z || gem.k || '超级石')}` : ''}`;
      let why = '';
      try { if (hasUnwhy) why = pcgLocalizeWhy(NS.Mega.unwhy(mon)); } catch (_) {}
      const whyHTML = why ? `<small style="color:#f59e0b">不可拆：${esc(why)}</small>` : '';
      const btn = why
        ? `<button type="button" class="cc-radd" disabled title="${esc(why)}" style="opacity:.55;cursor:not-allowed">不可拆</button>`
        : `<button type="button" class="cc-radd" data-pcg-act="unmega" data-pcg-uid="${esc(String(mon.uid))}">拆下</button>`;
      return `<div class="pcg-split-row"><div class="nm"><span class="${mon.shiny ? 'sw' : ''}">${mon.shiny ? '✦ ' : ''}${esc(pcgSplitName(mon.id))}</span><small>${sub}</small>${whyHTML}</div>${btn}</div>`;
    }).join('');
    const body = !loaded ? '<div class="cc-empty">等待游戏加载…</div>'
      : !apiOk ? '<div class="cc-empty">游戏版本已变化：未找到拆超级石接口（NS.Mega.unmega），请等待插件更新。</div>'
      : rows ? rows : '<div class="cc-empty">当前存档没有可拆下的 Mega 宝可梦。</div>';
    const tools = `<div class="pcg-split-tools"><button type="button" data-pcg-act="backup">⬇ 备份存档</button><button type="button" data-pcg-act="restore">⬆ 恢复存档</button></div>`
      + `<div class="pcg-note">拆下后宝可梦变回普通形态，超级石返还到「收藏 › 超级石」。恢复存档会覆盖当前进度并刷新页面。</div>`;
    if (collapsible) {
      return `<details class="cc-sec pcg-split-details"><summary><span>拆超级石（Mega 还原）</span><span class="cc-meta">${items.length ? items.length + ' 只' : ''}</span></summary>${tools}${body}</details>`;
    }
    return `<div class="cc-sec"><div class="cc-label"><span>拆超级石（Mega 还原）</span><span class="cc-meta">${items.length ? items.length + ' 只' : ''}</span></div>${tools}${body}</div>`;
  }
  function pcgCultivateHTML() {
    // 拆超级石/存档已并入培育组的子功能，不再单独占顶部一块
    return pcgEmbedHTML('pokeblock', { group: 'cultivate', fill: true, height: '680px', title: '培育' });
  }
  // ---- 外部「自动」页签：集中配置自动喂果（培育屋）/ 自动挖矿 / 对战一键日常 ----
  const PCG_AUTO_PEN_TARGET_KEY = 'pcgPenFeedTarget';
  const PCG_AUTO_PEN_ON_KEY = 'pcgPenAutoFeedOn';
  const PCG_AUTO_PEN_STATE_KEY = 'pcgPenFeedState';
  const PCG_AUTO_PEN_STATUS_KEY = 'pcgPenFeedStatus';
  function pcgAutoFmt(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    if (h) return `${h}时${String(m).padStart(2, '0')}分`;
    return s ? `${m}分${String(s).padStart(2, '0')}秒` : `${m}分`;
  }
  function pcgAutoPenSnap() {
    let target = '', auto = false, state = null, status = null;
    try { target = localStorage.getItem(PCG_AUTO_PEN_TARGET_KEY) || ''; } catch {}
    try { auto = localStorage.getItem(PCG_AUTO_PEN_ON_KEY) === '1'; } catch {}
    try { state = JSON.parse(localStorage.getItem(PCG_AUTO_PEN_STATE_KEY) || 'null'); } catch {}
    try { status = JSON.parse(localStorage.getItem(PCG_AUTO_PEN_STATUS_KEY) || 'null'); } catch {}
    return { target, auto, state, status };
  }
  function pcgAutoPenStateText(st) {
    if (!st || !st.at || Date.now() - st.at > 20000) return '等待培育屋状态同步（进入培育屋页面后更新）';
    if (!st.onPension) return '当前不在培育屋页面';
    if (!st.hasGoal) return '当前没有可生蛋的亲代 / 百变怪';
    if (st.full) return '孵化器满（生蛋暂停中）';
    if (!(Number(st.remaining) > 0)) return '下一颗蛋已就绪，无需喂果';
    return `下一颗蛋剩余 ${pcgAutoFmt(st.remaining)}${st.cap ? ` · 已有蛋 ${st.eggs}/${st.cap}` : ''}`;
  }
  function pcgAutoPenTargetInput() {
    return document.querySelector('#cc-panel [data-auto-pen-target]');
  }
  function pcgAutoSetPenTarget() {
    const input = pcgAutoPenTargetInput();
    const val = input ? String(input.value || '').trim() : '';
    try { localStorage.setItem(PCG_AUTO_PEN_TARGET_KEY, val); } catch {}
    document.dispatchEvent(new Event('pcg-pen-config'));
    return val;
  }
  function pcgAutoTogglePenAuto() {
    let on = false;
    try { on = localStorage.getItem(PCG_AUTO_PEN_ON_KEY) === '1'; } catch {}
    const next = !on;
    try { localStorage.setItem(PCG_AUTO_PEN_ON_KEY, next ? '1' : '0'); } catch {}
    document.dispatchEvent(new Event('pcg-pen-config'));
    try { showToast(next ? '已开启：进入培育屋自动喂果' : '已关闭培育屋自动喂果'); } catch {}
    return next;
  }
  function pcgAutoConfigHTML() {
    const pen = pcgAutoPenSnap();
    const stateTxt = pcgAutoPenStateText(pen.state);
    const status = pen.status && pen.status.text && Date.now() - (pen.status.at || 0) < 300000 ? pen.status : null;
    const penCard = `<div class="cc-sec pcg-auto-wrap">
      <div class="cc-label"><span>自动喂果（培育屋）</span></div>
      <div class="pcg-auto-row">
        <label class="pcg-auto-field">目标剩余时间
          <input class="cc-num pcg-auto-input" type="text" inputmode="decimal" autocomplete="off" data-auto-pen-target placeholder="30 或 12:30" value="${esc(pen.target)}">
        </label>
        <button type="button" class="cc-radd" data-auto-pen-save>保存目标</button>
        <button type="button" class="cc-radd" data-auto-pen-run>立即喂果</button>
        <button type="button" class="cc-tog${pen.auto ? ' cc-on' : ''}" data-auto-pen-auto aria-pressed="${pen.auto}"><span>进入培育屋自动喂果</span><span class="cc-switch"><i></i></span></button>
      </div>
      <div class="pcg-auto-note">当前：${esc(stateTxt)}</div>
      ${status ? `<div class="pcg-auto-note ${status.err ? 'pcg-auto-bad' : 'pcg-auto-ok'}">${esc(status.text)}</div>` : ''}
      <div class="pcg-auto-note">支持剩余分钟（如 30）、时间 HH:MM（如 12:30）或 0（立刻生蛋）。开启后每 5 秒检查培育屋，达到目标前自动喂树果；需要先进入培育屋页面。</div>
    </div>`;
    const mineCard = `<div class="cc-sec pcg-auto-wrap">
      <div class="cc-label"><span>自动挖矿</span><small>与「地下」页共用同一个面板</small></div>
      ${pcgEmbedHTML('mine', { group: 'single', fill: true, height: '640px', title: '自动挖矿' })}
    </div>`;
    const dailyCard = `<div class="cc-sec pcg-auto-wrap">
      <div class="cc-label"><span>一键日常</span><small>对战 · 日常任务配置与执行</small></div>
      ${pcgEmbedHTML('elite', { sub: 'daily', fill: true, height: '560px', title: '一键日常' })}
    </div>`;
    return penCard + mineCard + dailyCard;
  }
  function pcgBattleExtra() { return ''; }
  (function pcgExtraBind(){
    if (window.__pcgExtraBound) return;
    window.__pcgExtraBound = true;
    function splitAct(act, el) {
      if (act === 'backup') {
        try {
          // 先让游戏把内存里的最新进度落盘，避免导出滞后的 localStorage 快照
          try { NS.Game?.save?.(); } catch (_) {}
          const raw = localStorage.getItem('gachamon-save-v1');
          if (!raw) { window.alert('没有找到本地存档（gachamon-save-v1）。\n请先进入游戏，让存档写入本地。'); return; }
          try {
            JSON.parse(raw);
          } catch (_) {
            if (!window.confirm('本地存档内容不是合法 JSON（可能已损坏），仍要按原样导出吗？')) return;
          }
          const blob = new Blob([raw], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const d = new Date(), pad = (n) => String(n).padStart(2, '0');
          a.href = url;
          a.download = 'pokecatch-存档-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '_' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + '-' + pad(d.getSeconds()) + '.json';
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
              const text = String(reader.result || '').replace(/^\uFEFF/, '');
              if (!text.trim()) throw new Error('文件内容为空');
              const obj = JSON.parse(text);
              // 校验存档结构：必须是普通对象且包含 mons 数组，避免 null/数组/无关 JSON 清空存档
              if (!obj || typeof obj !== 'object' || Array.isArray(obj) || !Array.isArray(obj.mons)) {
                throw new Error('文件不是有效的 PokeCatch 存档（缺少 mons 列表）');
              }
              let cloudHint = '';
              try {
                if (NS.Cloud && (NS.Cloud.user || NS.Cloud.linked?.())) {
                  cloudHint = '\n\n注意：检测到云存档已关联。恢复旧备份后，游戏启动时可能被云端存档覆盖或弹出「两份存档」选择，建议先退出云存档登录或断网再操作。';
                }
              } catch (_) {}
              if (!window.confirm('确定用这个备份覆盖当前存档吗？\n当前进度会被替换，并自动保留一份到本地键「' + PCG_RESTORE_BACKUP_KEY + '」。\n建议再点「备份存档」留一份文件，并确保只开了一个游戏标签页。' + cloudHint)) return;
              // 覆盖前自动保留当前存档，便于手动回退
              try {
                const prev = localStorage.getItem('gachamon-save-v1');
                if (prev) localStorage.setItem(PCG_RESTORE_BACKUP_KEY, prev);
              } catch (_) {}
              localStorage.setItem('gachamon-save-v1', text);
              // 关键：停掉游戏的保存逻辑，否则 location.reload() 触发的 beforeunload 会把内存里的旧存档写回覆盖
              try { NS.Game?.stopSaving?.(); NS.Game?.holdSave?.(true); } catch (_) {}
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
        if (typeof NS.Mega?.unmega !== 'function') {
          window.alert('游戏版本已变化：未找到拆超级石接口（NS.Mega.unmega），请等待插件更新。');
          return;
        }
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
            // 触发游戏自身界面刷新，让队伍/收藏等界面同步显示还原后的形态
            try { NS.App?.refresh?.(); } catch (_) {}
            try { render(true); } catch (_) {}
            return;
          }
          let why = '无法拆下（未知原因）';
          try { if (typeof NS.Mega.unwhy === 'function') { const r = NS.Mega.unwhy(mon); if (typeof r === 'string' && r) why = pcgLocalizeWhy(r); } } catch (_) {}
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

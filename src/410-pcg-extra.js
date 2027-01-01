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
    return `<div class="pcg-embed pcg-embed-slot${(opts.group || opts.fill) ? ' pcg-embed-tab' : ''}" data-pcg-embed="${esc(src)}" data-pcg-shortcut="${esc(opts.shortcut || '')}" data-pcg-title="${esc(opts.title || 'Pokémon 模块')}" style="${esc(style)}"></div>`;
  }
  function pcgEmbedPostVis(live, visible, force = false) {
    if (!live) return;
    live.wanted = visible;
    if (!force && live.vis === visible) return;
    live.vis = visible;
    try { live.iframe?.contentWindow?.postMessage({ type: 'pcg-embed-visibility', visible: visible === true }, '*'); } catch (_) {}
  }
  function pcgEmbedShortcut(live, shortcut, force = false) {
    if (!force && live.shortcut === shortcut) return;
    live.shortcut = shortcut;
    try { live.iframe?.contentWindow?.postMessage({ type: 'pcg-auto-shortcut', shortcut }, pcgDexExtOrigin()); } catch (_) {}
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
  function pcgAutoEmbedMessage(event) {
    const data = event.data;
    if (!data || !['pcg-auto-embed-size', 'pcg-auto-embed-wheel'].includes(data.type)) return;
    const origin = pcgDexExtOrigin();
    if (!origin || event.origin !== origin || !['breed', 'mine', 'daily', 'mega'].includes(data.shortcut)) return;
    const live = Array.from(pcgEmbedPool.values()).find(item => item.iframe?.contentWindow === event.source);
    if (!live || live.shortcut !== data.shortcut || !live.slot?.isConnected || live.slot.dataset.pcgShortcut !== data.shortcut) return;
    if (data.type === 'pcg-auto-embed-size') {
      if (!Number.isFinite(data.height) || data.height <= 0 || data.height > 20000) return;
      const height = Math.ceil(data.height);
      live.shortcutHeights = live.shortcutHeights || {};
      live.shortcutHeights[data.shortcut] = height;
      live.slot.style.height = height + 'px';
      syncPcgEmbeds();
    } else {
      if (!panel.classList.contains('cc-open') || !live.vis || !live.wanted || typeof body === 'undefined' || !body) return;
      if (!Number.isFinite(data.deltaX) || !Number.isFinite(data.deltaY)) return;
      body.scrollBy({ left: Math.max(-2000, Math.min(2000, data.deltaX)), top: Math.max(-2000, Math.min(2000, data.deltaY)), behavior: 'instant' });
      syncPcgEmbeds();
    }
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
      window.addEventListener('message', pcgAutoPlanMessage);
      window.addEventListener('message', pcgAutoEmbedMessage);
      setInterval(() => { if (panel.classList.contains('cc-open')) { run(); pcgAutoPlanTick(); } }, 800);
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
          try { pcgEmbedShortcut(live, live.shortcut || '', true); } catch (_) {}
          try { pcgEmbedPostVis(live, live.wanted === true, true); } catch (_) {}
          try {
            const src = iframe.getAttribute('src') || '';
            const origin = pcgDexExtOrigin();
            if (origin && pcgPendingDexTab && /[?&]mod=dex(?:&|$)/.test(src)) iframe.contentWindow?.postMessage({ type: 'pcg-dex-tab', tab: pcgPendingDexTab }, origin);
          } catch (_) {}
        });
        pcgEmbedHide(live);
      }
      live.slot = slot;
      const shortcut = slot.dataset.pcgShortcut || '';
      live.wrap.classList.toggle('pcg-embed-shortcut', !!shortcut);
      if (shortcut && live.shortcutHeights?.[shortcut]) slot.style.height = live.shortcutHeights[shortcut] + 'px';
      pcgEmbedShortcut(live, shortcut);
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
  const pcgAutoPlanRows = new Map();
  let pcgAutoPlanSave = null, pcgAutoPlanEpoch = 0, pcgAutoPlanNext = 0, pcgAutoPlanId = 0, pcgAutoInactiveOpen = false;
  const pcgAutoPlanKinds = { breed: ['breed'], mine: ['mine'], daily: ['candy','raid','bloc'], mega: ['mega'] };
  function pcgAutoPlanMessage(event) {
    const data=event.data;
    if(data?.type!=='pcg-auto-plan-state'||event.origin!==pcgDexExtOrigin()||data.epoch!==pcgAutoPlanEpoch||NS.Game?.S!==pcgAutoPlanSave)return;
    const live=[...pcgEmbedPool.values()].find(x=>x.iframe.contentWindow===event.source);
    if(!live||live.autoPlanKind!==data.kind||live.autoPlanId!==data.id)return;
    live.autoPlanAt=0;
    if(Array.isArray(data.rows))for(const r of data.rows){
      if(!pcgAutoPlanKinds[data.kind]?.includes(r.id)||!['running','waiting','done','stopped','unknown'].includes(r.state))continue;
      pcgAutoPlanRows.set(r.id,{state:r.state,text:String(r.text||'').slice(0,240),at:Date.now()});
    }
    pcgAutoPlanPaint();
  }
  function pcgAutoPlanHTML() {
    const labels={breed:'自动培育',mine:'自动挖矿',candy:'糖果工厂',raid:'异色团体战',bloc:'宝可方块首领',road:'路闪',mega:'自动刷石'};
    const states={running:'执行中',waiting:'等待',done:'已完成',stopped:'已停止',unknown:'读取中'};
    const rows=Object.entries(labels).map(([id,name])=>{
      let s=pcgAutoPlanRows.get(id);
      if(!s||Date.now()-s.at>10000)s={state:'unknown',text:'等待状态同步'};
      if(id==='road')s={state:shinyAuto?(/等待|暂停/.test(notice||'')?'waiting':'running'):'stopped',text:notice||'目标 '+shinyPicks.size+' 只 · '+(shinyAuto?'自动定位已开启':'自动定位未开启')};
      return {id,name,...s};
    });
    const speed=window.__pcgFieldSpeed?.state(),underground=window.__pcgUgRuntime?.state();
    if(speed)rows.push({id:'speed',name:'战斗加速',state:speed.on?(speed.running?'running':'waiting'):'stopped',text:speed.note+(speed.stepsPerSecond?' · '+speed.stepsPerSecond+' 步/秒':'')});
    if(underground)rows.push({id:'ug-speed',name:'地下返程',state:underground.factor>1?(underground.note.startsWith('等待')?'waiting':'running'):'stopped',text:underground.note});
    const active=rows.filter(r=>['running','waiting','unknown'].includes(r.state)),inactive=rows.filter(r=>!active.includes(r));
    const row=r=>`<button type="button" class="pcg-plan-row" data-auto-jump="${r.id}"><span class="pcg-plan-name">${r.name}<small class="pcg-plan-state" data-state="${r.state}">${states[r.state]}</small></span><span class="pcg-plan-text">${esc(r.text)}</span></button>`;
    const counts=['running','waiting'].map(k=>states[k]+' '+rows.filter(r=>r.state===k).length+' 项').join(' · ');
    return `<div class="cc-label"><span>总计划</span><button type="button" class="cc-link" data-auto-stopall>全部停止</button></div><div class="pcg-auto-note" role="status">${counts}${rows.some(r=>r.state==='unknown')?' · 正在同步':''}</div><div class="pcg-plan-list">${active.map(row).join('')||'<div class="pcg-auto-note">当前没有自动任务在执行。</div>'}</div>${inactive.length?`<details data-auto-inactive${pcgAutoInactiveOpen?' open':''}><summary>已停止 / 已完成（${inactive.length} 项）</summary><div class="pcg-plan-list">${inactive.map(row).join('')}</div></details>`:''}`;
  }
  function pcgAutoPlanPaint() {
    const root=panel?.querySelector('[data-auto-plan]');
    if(!root)return;
    const details=root.querySelector('[data-auto-inactive]');
    if(details)pcgAutoInactiveOpen=details.open;
    const html=pcgAutoPlanHTML();
    if(root.pcgPlanHTML!==html){root.innerHTML=html;root.pcgPlanHTML=html;}
  }
  function pcgAutoPlanTick() {
    if(!panel?.querySelector('[data-auto-plan]'))return;
    const save=NS.Game?.S;
    if(save!==pcgAutoPlanSave){pcgAutoPlanSave=save;pcgAutoPlanEpoch++;pcgAutoPlanRows.clear();pcgAutoPlanNext=0;}
    pcgAutoPlanPaint();
    if(Date.now()<pcgAutoPlanNext)return;
    pcgAutoPlanNext=Date.now()+2000;
    for(const live of pcgEmbedPool.values()){
      const url=new URL(live.iframe.src),mod=url.searchParams.get('mod');
      const kind=mod==='pokeblock'?'breed':mod==='mine'?'mine':mod==='elite'&&url.searchParams.get('sub')==='daily'?'daily':mod==='dex'?'mega':null;
      if(!kind||(live.autoPlanEpoch===pcgAutoPlanEpoch&&Date.now()-(live.autoPlanAt||0)<7000))continue;
      live.autoPlanKind=kind;live.autoPlanEpoch=pcgAutoPlanEpoch;live.autoPlanId=++pcgAutoPlanId;live.autoPlanAt=Date.now();
      live.iframe.contentWindow?.postMessage({type:'pcg-auto-plan-read',kind,epoch:pcgAutoPlanEpoch,id:live.autoPlanId},pcgDexExtOrigin());
    }
  }
  // 自动页只提供入口；复用常驻面板、保存的配置和执行流程。
  function pcgAutoConfigHTML() {
    const card = (title, note, target, embed) => `<div class="cc-sec pcg-auto-wrap" data-auto-card="${target}"><div class="cc-label"><span>${title}</span><button type="button" class="cc-link" data-auto-config="${target}">配置 →</button></div><div class="pcg-auto-note">${note}</div>${embed}</div>`;
    return `<div class="cc-sec pcg-auto-wrap" data-auto-plan>${pcgAutoPlanHTML()}</div>` + card('自动培育', '使用已保存的百变怪、亲代与练级名单；自动产蛋、收蛋，蛋位满时练级。', 'cultivate',
      pcgEmbedHTML('pokeblock', { group: 'cultivate', shortcut: 'breed', height: '190px', title: '自动培育' }))
      + card('自动挖矿', '沿用地下排班与收益偏好。糖果工厂、团体战运行时暂停新派遣，仍自动领取；宝可方块首领可并行。', 'mine',
        pcgEmbedHTML('mine', { group: 'single', shortcut: 'mine', height: '190px', title: '自动挖矿' }))
      + card('一键日常', '糖果工厂与异色团体战按顺序执行，宝可方块首领独立并行。已出发的矿队需等归来。', 'daily',
        pcgEmbedHTML('elite', { sub: 'daily', shortcut: 'daily', height: '380px', title: '一键日常' }))
      + card('路闪', '沿用路闪中保存的目标与定位设置。', 'shiny',
        `<div class="cc-sub">目标 ${shinyPicks.size} 只 · ${shinyAuto ? '运行中 · 自动定位已开启' : '已停止'}${notice ? ' · ' + esc(notice) : ''}</div><button type="button" class="cc-radd" data-act="shauto">${shinyAuto ? '停止自动定位' : '开始自动定位'}</button>`)
      + card('自动刷石', '使用已勾选的刷取队列与选项。', 'mega',
        pcgEmbedHTML('dex', { group: 'single', shortcut: 'mega', height: '190px', title: '自动刷石' }));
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

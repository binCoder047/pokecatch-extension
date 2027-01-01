  let btn, panel, body, statEl, qtop, sugEl, searchEl, formsEl;
  let shSearchOpen = false;   // the shiny tab's search, opened by its Add chip
  let searchForms = false;   // the search's Forms switch: other forms listed too, as in the Pokédex
  const els = {};
  const MODES = ['off', 'chapter', 'items', 'steps', 'queue'];
  // 自有 GitHub 更新源：后台每 30 分钟检查，主面板通过隔离世界桥请求检查结果、打开 updater.html 一键覆盖。
  const UPDATE_EVERY = 5 * 60e3;
  let update = null, updateAsking = false, updateFailed = false, updateCheckedAt = 0;
  const pcgExtCalls = new Map();
  let pcgExtCallSeq = 0, pcgExtBridgeBound = false;
  function pcgExtRequest(method, payload) {
    return new Promise((resolve) => {
      try { if (!pcgExtBaseUrl()) { resolve(null); return; } } catch { resolve(null); return; }
      if (!pcgExtBridgeBound) {
        pcgExtBridgeBound = true;
        window.addEventListener('message', (e) => {
          if (e.origin !== location.origin) return;
          const d = e.data || {};
          if (d.type !== 'pcg-ext-response' || typeof d.id !== 'number') return;
          const waiter = pcgExtCalls.get(d.id);
          if (!waiter) return;
          pcgExtCalls.delete(d.id);
          clearTimeout(waiter.timer);
          clearInterval(waiter.retry);
          waiter.resolve(d);
        });
      }
      const id = ++pcgExtCallSeq;
      const send = () => {
        if (!pcgExtCalls.has(id)) return;
        try { window.postMessage({ type: 'pcg-ext-request', id, method, payload: payload || {} }, location.origin); }
        catch { clearTimeout(timer); clearInterval(retry); pcgExtCalls.delete(id); resolve(null); }
      };
      const retry = setInterval(send, 600);
      const timer = setTimeout(() => {
        if (!pcgExtCalls.delete(id)) return;
        clearInterval(retry);
        resolve(null);
      }, 10000);
      pcgExtCalls.set(id, { resolve, timer, retry });
      send();
    });
  }
  function pcgCurrentVersion() {
    try { return document.documentElement.dataset.pcgExtVersion || update?.current || VERSION; } catch { return update?.current || VERSION; }
  }
  function pcgVersionParts(v) { return String(v || '').replace(/^v/i, '').split(/[^0-9]+/).filter(Boolean).map(Number); }
  function pcgVersionNewer(latest, current) {
    const a = pcgVersionParts(latest), b = pcgVersionParts(current);
    if (!a.length || !b.length) return false;
    for (let i = 0, n = Math.max(a.length, b.length); i < n; i++) {
      const x = a[i] || 0, y = b[i] || 0;
      if (x !== y) return x > y;
    }
    return false;
  }
  const newVersion = () => {
    const latest = String(update?.latest || '').trim();
    if (!latest || !update?.configured || update?.status === 'unconfigured') return null;
    return pcgVersionNewer(latest, pcgCurrentVersion()) ? latest : null;
  };
  function checkUpdate(now = false, quiet = false) {
    if (updateAsking) return;
    if (!now && updateCheckedAt && Date.now() - updateCheckedAt < UPDATE_EVERY) return;
    updateAsking = true;
    if (now) render();
    pcgExtRequest('update-check', { force: !!now }).then((res) => {
      updateAsking = false;
      updateCheckedAt = Date.now();
      const state = res?.ok ? res.value?.state : null;
      updateFailed = !res?.ok || !res?.value?.ok || !state || state.status === 'error';
      if (state) update = { ...state, ver: state.latest || '', at: Date.now(), ok: !updateFailed };
      if (!quiet && (now || newVersion())) tellUpdate(now);
      render();
    }).catch(() => {
      updateAsking = false;
      updateCheckedAt = Date.now();
      updateFailed = true;
      if (now && !quiet) tellUpdate(true);
      render();
    });
  }
  // The toast: a newer version the first time it is seen; to Check now, its answer whatever it is
  function tellUpdate(now) {
    const t = T(), nv = newVersion();
    if (now && updateFailed) showToast(t.updFail);
    else if (nv && (now || store.get('updateTold', '') !== nv)) { store.set('updateTold', nv); showToast(t.updToast(nv)); }
    else if (now) showToast(t.updUpToDate(pcgCurrentVersion()));
  }
  function pcgOpenUpdater() {
    pcgExtRequest('update-open').then((res) => {
      if (res?.ok && res.value?.ok) return;
      try { const b = pcgExtBaseUrl(); if (b) window.open(b + 'updater.html', '_blank', 'noopener'); } catch {}
    });
  }
  const PCG_KEEP_KEYS = { tab: 'spiderKeepTabAlive', awake: 'spiderKeepSystemAwake', resume: 'spiderRefreshResume', title: 'spiderAutoTitleContinue', backup: 'spiderAutoSaveBackup' };
  const PCG_SIDE_BTN_KEY = 'spiderSideBtnImage';
  const PCG_SIDE_BTN_SCALE_KEY = 'spiderSideBtnScale';
  const PCG_SIDE_BTN_NAME_KEY = 'spiderSideBtnName';
  let pcgSideBtnScale = 100;
  let pcgSideBtnName = '';
  function pcgApplySideBtnName(name) {
    pcgSideBtnName = String(name == null ? '' : name).trim().slice(0, 12);
    try { if (btn) btn.setAttribute('data-pcg-name', pcgSideBtnName); } catch (_) {}
    const input = panel && panel.querySelector('[data-sidebtn-name]');
    if (input && document.activeElement !== input) input.value = pcgSideBtnName;
  }
  function pcgNormalizeSideBtnScale(v) {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.max(50, Math.min(180, Math.round(n))) : 100;
  }
  function pcgApplySideBtnScale(v) {
    pcgSideBtnScale = pcgNormalizeSideBtnScale(v === undefined ? pcgSideBtnScale : v);
    try {
      const doc = document.documentElement;
      const mobile = window.innerWidth <= 600;
      const s = pcgSideBtnScale / 100;
      const w = Math.round((mobile ? 79 : 86) * s * 10) / 10;
      const h = Math.round((mobile ? 198 : 216) * s * 10) / 10;
      doc.style.setProperty('--pcg-btn-w', w + 'px');
      doc.style.setProperty('--pcg-btn-h', h + 'px');
      doc.style.setProperty('--pcg-btn-top', 'calc(50% - ' + (h / 2) + 'px)');
      doc.style.setProperty('--pcg-btn-right', mobile ? '4px' : '6px');
      doc.style.setProperty('--pcg-btn-name-size', Math.max(9, Math.round(13 * s * 10) / 10) + 'px');
    } catch (_) {}
    const input = panel && panel.querySelector('[data-sidebtn-scale]');
    if (input) input.value = String(pcgSideBtnScale);
  }
  function pcgApplySideBtnImage(data) {
    try {
      const doc = document.documentElement;
      const custom = /^data:image\//.test(String(data || ''));
      const base = pcgExtBaseUrl();
      const url = custom ? String(data) : (base ? base + 'assets/misaka-pill.png' : '');
      if (url) doc.style.setProperty('--pcg-btn-image', 'url("' + url.replace(/["\\\n\r]/g, '') + '")');
      doc.dataset.pcgBtnCustom = custom ? '1' : '0';
    } catch (_) {}
  }
  function pcgPrepareSideBtnImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || '')) { reject(new Error('not image')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read failed'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode failed'));
        img.onload = () => {
          try {
            const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
            if (!iw || !ih) { reject(new Error('empty image')); return; }
            const scale = Math.min(1, 360 / iw, 900 / ih);
            const w = Math.max(1, Math.round(iw * scale)), h = Math.max(1, Math.round(ih * scale));
            const cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            cv.getContext('2d').drawImage(img, 0, 0, w, h);
            let out = '';
            try { out = cv.toDataURL('image/webp', 0.9); } catch (_) {}
            if (!/^data:image\//.test(out)) out = cv.toDataURL('image/png');
            resolve(out);
          } catch (err) { reject(err); }
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }
  const pcgKeepState = { tab: false, awake: false, resume: false, title: false, backup: true };
  function pcgRenderKeep() {
    if (!panel) return;
    const t = T();
    panel.querySelectorAll('[data-keep]').forEach((b) => {
      const on = !!pcgKeepState[b.dataset.keep];
      b.textContent = on ? t.keepOn : t.keepOff;
      b.classList.toggle('cc-on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }
  function pcgLoadKeep() {
    pcgExtRequest('storage-get', { keys: [...Object.values(PCG_KEEP_KEYS), PCG_SIDE_BTN_KEY, PCG_SIDE_BTN_SCALE_KEY, PCG_SIDE_BTN_NAME_KEY] }).then((res) => {
      const v = res?.ok ? res.value : null;
      if (v) {
        for (const [k, key] of Object.entries(PCG_KEEP_KEYS)) pcgKeepState[k] = k === 'backup' ? v[key] !== false : v[key] === true;
        if (typeof v[PCG_SIDE_BTN_KEY] === 'string') pcgApplySideBtnImage(v[PCG_SIDE_BTN_KEY]);
        if (v[PCG_SIDE_BTN_SCALE_KEY] != null) pcgApplySideBtnScale(v[PCG_SIDE_BTN_SCALE_KEY]);
        if (typeof v[PCG_SIDE_BTN_NAME_KEY] === 'string') pcgApplySideBtnName(v[PCG_SIDE_BTN_NAME_KEY]);
      }
      pcgRenderKeep();
    }).catch(() => pcgRenderKeep());
  }
  function mountUI(root) {
    if (btn) return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    btn = document.createElement('button');
    btn.id = 'cc-btn';
    btn.innerHTML = `<img src="${PX.emblem}" alt="">`;
    panel = document.createElement('div');
    panel.id = 'cc-panel';
    panel.innerHTML = `<button class="cc-grab" type="button" data-ta="aSheet"><i></i></button>
<div class="cc-head"><img class="cc-logo" src="${esc((() => { try { const b = document.documentElement.dataset.pcgExtBase || ''; return b ? b + 'assets/icon.jpeg' : PX.emblem; } catch (_) { return PX.emblem; } })())}" alt=""><b class="cc-title" data-t="title"></b><span class="cc-gap"></span><button class="cc-updchip" type="button" data-upd hidden></button><button class="cc-iconbtn" type="button" data-set>${ico('sliders')}</button><button class="cc-iconbtn" type="button" data-x data-ta="aClose">${ico('x')}</button></div>
<div class="cc-main">
<nav class="cc-tabs">${TABS.map(([k, label, src]) => `<button type="button" data-tab="${k}"><span class="cc-tabi">${pxi(src, 32)}${k === 'queue' ? '<small class="cc-qbadge" data-q-count hidden></small>' : ''}</span><span data-t="${label}"></span></button>`).join('')}</nav>
<div class="cc-col">
<div class="cc-status"><div class="cc-statebar" data-state="off"><button class="cc-state" type="button" data-run><span class="cc-statei"><span data-state-icon></span><i class="cc-dot"></i></span><span class="cc-statet"><b data-state-title></b><small class="cc-stat"></small></span></button><button class="cc-radd cc-power" type="button" data-power hidden></button></div></div>
<div class="cc-risk" data-risk hidden><b data-t="riskTitle"></b><p data-t="riskText"></p><button type="button" class="cc-link" data-riskok data-t="riskOk"></button></div>
<div class="cc-qtop" hidden><div class="cc-dexbar"><input class="cc-search" type="search" autocomplete="off"><label class="cc-dexforms"><input type="checkbox" data-q-forms>${ico('check')}<span data-t="dexForms"></span></label></div><div class="cc-sugs" hidden></div></div>
<div class="cc-dextop" data-for="dex"><div class="cc-seg cc-wide pcg-dex-tabs" role="tablist" aria-label="图鉴视图"><button type="button" data-pcg-dex-tab="mons" aria-pressed="false">宝可梦</button><button type="button" data-pcg-dex-tab="shiny" class="cc-sel" aria-pressed="true">闪光图鉴</button><button type="button" data-pcg-dex-tab="stones" aria-pressed="false">进化石</button><button type="button" data-pcg-dex-tab="automega" aria-pressed="false">自动刷石</button></div><div class="cc-seg cc-wide cc-views"><button type="button" data-dexview="mons" data-t="dexMons"></button><button type="button" data-dexview="shiny" data-t="dexShinies"></button><button type="button" data-dexview="stones" data-t="dexStones"></button><button type="button" data-dexview="automega" data-t="dexAutoMega"></button></div><div class="cc-dexbar" data-monbar><input class="cc-search" type="search" autocomplete="off" data-dex-q><label class="cc-dexforms"><input type="checkbox" data-dex-forms>${ico('check')}<span data-t="dexForms"></span></label></div><div class="cc-dexbar" data-monbar data-dexfold><select data-dex-scope></select><select data-dex-filter></select></div><div class="cc-dexbar" data-stonebar><input class="cc-search" type="search" autocomplete="off" data-stone-q><button class="cc-dexforms cc-filterbtn" type="button" data-dex-fold aria-expanded="false">${ico('sliders')}<span></span></button></div><div class="cc-dexbar" data-stonebar data-dexfold><span class="cc-seg" role="group"><button type="button" data-stonekind="normal"><span></span></button><button type="button" data-stonekind="shiny">${spark()}<span></span></button></span><select data-stone-way></select></div><div class="cc-dexbar" data-stonebar data-dexfold><select data-stone-scope></select><select data-stone-filter></select></div></div>
<div class="cc-body"></div>
</div>
</div>
<div class="cc-pop" data-pop hidden><b data-t="setTitle"></b>
  <div class="cc-poprow"><span data-t="setLang"></span><span class="cc-seg"><button type="button" data-l="zh">中文</button><button type="button" data-l="en">English</button></span></div>
  <div class="cc-poprow"><span data-t="extra"></span><span><input class="cc-num" type="number" min="0" max="20" data-min><span class="cc-dim">–</span><input class="cc-num" type="number" min="0" max="20" data-max><span class="cc-dim" data-t="extraUnit"></span></span></div>
  <div class="cc-poprow"><span data-t="setResume"></span><button type="button" class="cc-link" data-keep="resume"></button></div>
  <div class="cc-poprow"><span data-t="setAutoTitle"></span><button type="button" class="cc-link" data-keep="title"></button></div>
  <div class="cc-poprow"><span data-t="setAutoBackup"></span><button type="button" class="cc-link" data-keep="backup"></button></div>
  <div class="cc-poprow"><span data-t="setKeepTab"></span><button type="button" class="cc-link" data-keep="tab"></button></div>
  <div class="cc-poprow"><span data-t="setKeepAwake"></span><button type="button" class="cc-link" data-keep="awake"></button></div>
  <div class="cc-poprow"><span data-t="setSideBtn"></span><span><button type="button" class="cc-link" data-sidebtn-upload data-t="sideBtnUpload"></button><button type="button" class="cc-link" data-sidebtn-reset data-t="sideBtnReset"></button></span></div>
  <div class="cc-poprow"><span data-t="sideBtnName"></span><input class="cc-name" type="text" maxlength="12" autocomplete="off" data-sidebtn-name value="" data-ph="sideBtnNamePh"></div>
  <div class="cc-poprow"><span data-t="sideBtnScale"></span><span><input class="cc-num" type="number" min="50" max="180" step="5" inputmode="numeric" data-sidebtn-scale value="100"><span class="cc-dim">%</span></span></div>
  <div class="cc-poprow"><span data-t="setStopAll"></span><button type="button" class="cc-link" data-stopall data-t="stopAllBtn"></button></div>
  <div class="cc-poprow"><span data-t="setVer"></span><span><span data-ver></span><button type="button" class="cc-link" data-updnow></button></span></div>
</div>
<input type="file" accept="image/*" data-sidebtn-file hidden>
<div class="cc-tip" data-tip role="tooltip" hidden></div>
<div class="cc-say" data-say aria-live="polite"></div>
<button class="cc-resize" type="button" tabindex="-1" aria-hidden="true"></button>`;
    root.append(btn, panel);
    hydrate(panel.querySelector('.cc-tabs'));
    body = panel.querySelector('.cc-body');
    statEl = panel.querySelector('.cc-stat');
    qtop = panel.querySelector('.cc-qtop');
    sugEl = panel.querySelector('.cc-sugs');
    searchEl = panel.querySelector('.cc-search');
    formsEl = panel.querySelector('[data-q-forms]');
    els.say = panel.querySelector('[data-say]');
    els.run = panel.querySelector('[data-run]');
    els.power = panel.querySelector('[data-power]');
    els.stateIcon = panel.querySelector('[data-state-icon]');
    els.stateTitle = panel.querySelector('[data-state-title]');
    els.qCount = panel.querySelector('[data-q-count]');
    els.set = panel.querySelector('[data-set]');
    els.upd = panel.querySelector('[data-upd]');
    els.ver = panel.querySelector('[data-ver]');
    els.updNow = panel.querySelector('[data-updnow]');
    els.report = panel.querySelector('[data-report]');
    els.min = panel.querySelector('[data-min]');
    els.max = panel.querySelector('[data-max]');
    els.min.value = extraMin;
    els.max.value = extraMax;
    syncControls();
    pcgLoadKeep();

    // Pin a fixed element at x, y, kept whole inside the page's visible area (the window less its scrollbars) with a
    // margin, so neither edge nor the button's status dot runs past it
    const EDGE = 8;
    const place = (el, x, y) => {
      const vw = document.documentElement.clientWidth || innerWidth, vh = document.documentElement.clientHeight || innerHeight;
      const p = { x: Math.max(EDGE, Math.min(vw - el.offsetWidth - EDGE, x)), y: Math.max(EDGE, Math.min(vh - el.offsetHeight - EDGE, y)) };
      Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px', right: 'auto', bottom: 'auto' });
      return p;
    };
    const keepOnScreen = () => {
      if (panel.style.left && panel.classList.contains('cc-open')) place(panel, parseFloat(panel.style.left) || 0, parseFloat(panel.style.top) || 0);
      if (btn.style.left) place(btn, parseFloat(btn.style.left) || 0, parseFloat(btn.style.top) || 0);
    };
    const toFront = () => { window.__pcZ = (window.__pcZ || 100000) + 1; panel.style.zIndex = window.__pcZ; toastOver(); };
    addEventListener('resize', keepOnScreen);
    panel.addEventListener('pointerdown', toFront);
    // Closed from the keyboard (byKey) it leaves the focus on its button; closed with the pointer, on the page, so the next
    // key is the game's. On a phone that button lies where a message's Undo is, which goes with the panel
    let updateOpenAt = 0;
    const setOpen = (on, byKey = false) => {
      if (!on && matchMedia(PHONE).matches && toastEl?.classList.contains('cc-undo')) hideToast();
      if (byKey) btn.focus({ preventScroll: true });
      panel.classList.toggle('cc-open', on); store.set('open', on); if (on) toFront();
      if (on && Date.now() - updateOpenAt > 15000) { updateOpenAt = Date.now(); checkUpdate(true, true); }
      render(true); keepOnScreen();
    };
    window.__pcgClosePanel = () => setOpen(false);
    // The button drags too: a press that moves 5px or more moves it instead of opening the panel
    let btnMoved = false;
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const r = btn.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, sx = e.clientX, sy = e.clientY;
      btnMoved = false;
      const move = (ev) => {
        if (!btnMoved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        btnMoved = true;
        place(btn, ev.clientX - dx, ev.clientY - dy);
      };
      const up = () => {
        btn.removeEventListener('pointermove', move); btn.removeEventListener('pointerup', up); btn.removeEventListener('pointercancel', up);
        if (btnMoved) store.set('btnPos', { x: parseFloat(btn.style.left) || 0, y: parseFloat(btn.style.top) || 0 });
      };
      try { btn.setPointerCapture(e.pointerId); } catch {}
      btn.addEventListener('pointermove', move); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
    });
    btn.onclick = () => { if (btnMoved) { btnMoved = false; return; } setOpen(!panel.classList.contains('cc-open')); };
    panel.querySelector('[data-x]').onclick = (e) => setOpen(false, e.detail === 0);
    // One popover at a time, the settings or a (?) text; a tap anywhere else or Esc closes it
    const pop = panel.querySelector('[data-pop]'), tip = panel.querySelector('[data-tip]');
    let tipKey = null, tipFor = null, tipPinned = false;   // the tip shown, what it was opened from, and whether a click holds it
    const closeTip = () => { tip.hidden = true; tipKey = tipFor = null; tipPinned = false; panel.querySelectorAll('.cc-help.cc-on').forEach((x) => x.classList.remove('cc-on')); };
    const closePop = () => {
      if (pop.contains(document.activeElement)) els.set.focus({ preventScroll: true });
      pop.hidden = true; els.set.classList.remove('cc-on'); els.set.setAttribute('aria-expanded', false);
    };
    const showTip = (el, key, text, pin = true) => {
      const same = tipKey === key;
      if (same) {
        if (!pin) return;
        if (!tipPinned) { tipPinned = true; return; }
        closeTip();
        return;
      }
      closePop(); closeTip();
      if (!text) return;
      tip.textContent = text; tip.hidden = false; tipKey = key; tipFor = el; tipPinned = pin;
      if (el.matches('.cc-help')) el.classList.add('cc-on');
      // Under what was tapped, or above it when that would run past the panel's bottom
      const pr = panel.getBoundingClientRect(), r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, below = r.bottom - pr.top + 6;
      tip.style.left = Math.max(8, Math.min(pr.width - w - 8, r.left - pr.left + r.width / 2 - w / 2)) + 'px';
      tip.style.top = (below + h <= pr.height - 8 ? below : Math.max(8, r.top - pr.top - h - 6)) + 'px';
    };
    els.set.onclick = () => { closeTip(); pop.hidden = !pop.hidden; els.set.classList.toggle('cc-on', !pop.hidden); els.set.setAttribute('aria-expanded', String(!pop.hidden)); if (!pop.hidden) pcgLoadKeep(); };
    closePop();
    // The game's rules on tools like this one: shown until read, and again from the settings
    panel.querySelector('[data-riskok]').onclick = acceptRules;
    const riskShow = panel.querySelector('[data-riskshow]');
    if (riskShow) riskShow.onclick = () => { showingRules = true; closePop(); render(true); };
    // A finger has no hover: a tap on what only its title explains shows that title. What acts on a tap keeps its action
    let touched = false;
    panel.addEventListener('pointerdown', (e) => { touched = e.pointerType !== 'mouse'; }, true);
    panel.addEventListener('click', (e) => {
      const h = e.target.closest('[data-help]');
      if (h) { showTip(h, 'h:' + h.dataset.help, h.dataset.text || T().help[h.dataset.help]); return; }
      const cell = e.target.closest('.cc-n[title]');
      if (cell) { showTip(cell, 'n:' + cell.title, cell.title); return; }
      const told = touched && !e.target.closest('button, a, input, select, label, .cc-stepseg, .cc-dexrow') && e.target.closest('#cc-panel [title]');
      if (told) showTip(told, 't:' + told.title, told.title);
    });
    // A hovered (?) or (i) opens its tip under the pointer; a click holds it open after the pointer leaves
    panel.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse' || !(e.target instanceof Element)) return;
      const h = e.target.closest('[data-help]');
      if (h) showTip(h, 'h:' + h.dataset.help, h.dataset.text || T().help[h.dataset.help], false);
    });
    panel.addEventListener('pointerout', (e) => {
      if (e.pointerType !== 'mouse' || tipPinned || !tipFor || !(e.target instanceof Element)) return;
      const h = e.target.closest('[data-help]');
      if (!h || h !== tipFor) return;
      if (e.relatedTarget instanceof Node && h.contains(e.relatedTarget)) return;
      closeTip();
    });
    // Rows that open and route cells answer Enter and Space as a tap does. The game's own keys never see the press: on
    // anything but a button, a link or a box, its Game Corner takes it for a spin or a drop
    panel.addEventListener('keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || !(e.target instanceof Element) || !e.target.matches('.cc-dexrow, .cc-n, .cc-stepseg')) return;
      e.preventDefault();
      e.stopPropagation();
      e.target.click();
    });
    // The route strip is one tab stop, on the step you are at; the arrows go through its steps from there, Home and End
    // to its ends. A step taken draws it anew, the tab stop on the new step.
    panel.addEventListener('keydown', (e) => {
      if (!(e.target instanceof Element) || !e.target.matches('.cc-n')) return;
      const cells = [...body.querySelectorAll('.cc-n')], i = cells.indexOf(e.target), per = body.querySelector('.cc-route').children.length;
      const to = cells[{ ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - per, ArrowDown: i + per, Home: 0, End: cells.length - 1 }[e.key]];
      if (!to) return;
      e.preventDefault();
      cells.forEach((c) => { c.tabIndex = c === to ? 0 : -1; });
      to.focus();
    });
    const outside = (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!tip.hidden && !el?.closest('[data-tip], [data-help], .cc-n, [data-run]') && !tipFor.contains(el)) closeTip();
      if (!pop.hidden && !el?.closest('[data-pop], [data-set]')) closePop();
    };
    const onKey = (e) => { if (e.key === 'Escape') { closeTip(); closePop(); } };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey);
    // The game's Collect button takes an expedition out of its bay: the mining record reads the bays once more just
    // before the game's own handler (on the Underground screen's root) acts
    const onCollect = (e) => { if (e.target instanceof Element && e.target.closest('[data-ug-take]')) { try { ugRecord(); } catch {} } };
    document.addEventListener('click', onCollect, true);
    const goTab = (k) => { tab = k; store.set('tab', tab); shSearchOpen = false; closeTip(); body.scrollTop = 0; render(true); };
    panel.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => goTab(b.dataset.tab)));
    // The status bar's text opens the tab that owns what it says: steering's shiny tab, the chapter a replay runs in, or
    // the Hunt tab with its 自动 card; a warning shows whole in a tip too
    els.run.onclick = () => {
      const detail = statEl.textContent, notice = els.run.hasAttribute('data-notice'), same = tipKey === 'status';
      if (els.run.dataset.owner === 'slots') { casinoView = 'push'; store.set('casinoView', casinoView); }
      goTab(els.run.dataset.owner || 'queue');
      if (notice && detail && !same) showTip(els.run, 'status', detail);
    };
    els.power.onclick = () => {
      if (autoMode() || shinyAuto || extrasOn().length) pauseAll();
      else if (lastMode || resting) resumeAll();
      else setMode('queue');
    };
    panel.querySelectorAll('[data-l]').forEach((b) => (b.onclick = () => {
      lang = b.dataset.l; store.set('lang', lang); render(true);
    }));
    els.upd.onclick = () => {
      if (updateAsking) return;
      if (newVersion()) pcgOpenUpdater();
      else checkUpdate(true);
    };
    els.updNow.onclick = () => {
      if (updateAsking) return;
      if (newVersion()) { closePop(); pcgOpenUpdater(); }
      else { checkUpdate(true); render(); }
    };
    panel.querySelectorAll('[data-keep]').forEach((b) => {
      b.onclick = async () => {
        const k = b.dataset.keep, key = PCG_KEEP_KEYS[k];
        if (!key || b.disabled) return;
        const next = !pcgKeepState[k];
        b.disabled = true;
        const res = await pcgExtRequest('storage-set', { items: { [key]: next } });
        b.disabled = false;
        if (res?.ok) { pcgKeepState[k] = next; pcgRenderKeep(); }
        else showToast(T().keepSaveFail);
      };
    });
    const sideBtnUpload = panel.querySelector('[data-sidebtn-upload]');
    const sideBtnReset = panel.querySelector('[data-sidebtn-reset]');
    const sideBtnFile = panel.querySelector('[data-sidebtn-file]');
    if (sideBtnUpload && sideBtnFile) {
      sideBtnUpload.onclick = () => { sideBtnFile.value = ''; sideBtnFile.click(); };
      sideBtnFile.onchange = async () => {
        const file = sideBtnFile.files && sideBtnFile.files[0];
        sideBtnFile.value = '';
        if (!file) return;
        sideBtnUpload.disabled = true;
        try {
          const data = await pcgPrepareSideBtnImage(file);
          const res = await pcgExtRequest('storage-set', { items: { [PCG_SIDE_BTN_KEY]: data } });
          if (!res?.ok) throw new Error('save failed');
          pcgApplySideBtnImage(data);
          showToast(T().sideBtnUploaded);
        } catch (_) {
          showToast(T().sideBtnFail);
        } finally {
          sideBtnUpload.disabled = false;
        }
      };
    }
    if (sideBtnReset) sideBtnReset.onclick = async () => {
      sideBtnReset.disabled = true;
      const res = await pcgExtRequest('storage-set', { items: { [PCG_SIDE_BTN_KEY]: '' } });
      sideBtnReset.disabled = false;
      if (!res?.ok) { showToast(T().sideBtnFail); return; }
      pcgApplySideBtnImage('');
      showToast(T().sideBtnResetDone);
    };
    const sideBtnScaleInput = panel.querySelector('[data-sidebtn-scale]');
    if (sideBtnScaleInput) {
      pcgApplySideBtnScale(pcgSideBtnScale);
      sideBtnScaleInput.onchange = async () => {
        const raw = String(sideBtnScaleInput.value || '').trim();
        const pct = raw === '' ? pcgSideBtnScale : pcgNormalizeSideBtnScale(raw);
        pcgApplySideBtnScale(pct);
        const res = await pcgExtRequest('storage-set', { items: { [PCG_SIDE_BTN_SCALE_KEY]: pct } });
        if (!res?.ok) showToast(T().sideBtnFail);
      };
    }
    const sideBtnNameInput = panel.querySelector('[data-sidebtn-name]');
    if (sideBtnNameInput) {
      pcgApplySideBtnName(pcgSideBtnName);
      sideBtnNameInput.oninput = () => pcgApplySideBtnName(sideBtnNameInput.value);
      sideBtnNameInput.onchange = async () => {
        const clean = String(sideBtnNameInput.value || '').trim().slice(0, 12);
        sideBtnNameInput.value = clean;
        pcgApplySideBtnName(clean);
        const res = await pcgExtRequest('storage-set', { items: { [PCG_SIDE_BTN_NAME_KEY]: clean } });
        if (!res?.ok) showToast(T().sideBtnFail);
      };
    }
    const stopAllBtn = panel.querySelector('[data-stopall]');
    if (stopAllBtn) stopAllBtn.onclick = async () => {
      if (stopAllBtn.disabled) return;
      stopAllBtn.disabled = true;
      const res = await pcgExtRequest('storage-set', { items: { spiderStopAllTasksAt: Date.now() } });
      stopAllBtn.disabled = false;
      showToast(res?.ok ? T().stopAllDone : T().keepSaveFail);
    };
    if (els.report) els.report.onclick = async () => showToast(await copyText(reportText()) ? T().reportCopied : T().reportFail);
    // The 自动 card's step box only sets the step; an emptied box keeps the step it had
    body.addEventListener('change', (e) => {
      if (!e.target.matches?.('[data-stepat]')) return;
      if (e.target.value !== '') setStepAt(e.target.value);
      e.target.value = stepAt;
    });
    // 路闪策略：提前量、重开上限、清场上限，空值/越界按既有值修正后回填
    body.addEventListener('change', (e) => {
      const cfg = e.target.closest?.('[data-shcfg]');
      if (!cfg) return;
      const k = cfg.dataset.shcfg;
      if (k === 'lead') { if (cfg.value !== '') setShinyLead(cfg.value); cfg.value = shinyLead; }
      else if (k === 'tries') { if (cfg.value !== '') setShinyTries(cfg.value); cfg.value = shinyTries; }
      else if (k === 'cleanMax') { if (cfg.value !== '') setShinyCleanMax(cfg.value); cfg.value = shinyCleanMax; }
      else if (k === 'league') setIdle('idleLeague', cfg.value === '' ? null : +cfg.value);
    });
    // setExtra clamps; the inputs show what it kept
    const onExtra = () => { setExtra(els.min.value, els.max.value); els.min.value = extraMin; els.max.value = extraMax; };
    els.min.addEventListener('change', onExtra);
    els.max.addEventListener('change', onExtra);
    const dexInput = (sel, type, set) => panel.querySelector(sel).addEventListener(type, (e) => { set(e.target); dexPage = 0; dexOpen = null; body.scrollTop = 0; render(true); });
    dexInput('[data-dex-scope]', 'change', (el) => { dexScope = el.value; });
    dexInput('[data-dex-filter]', 'change', (el) => { dexFilter = el.value; });
    dexInput('[data-dex-forms]', 'change', (el) => { dexForms = el.checked; });
    dexInput('[data-dex-q]', 'input', (el) => { dexQuery = el.value; });
    const stoneInput = (sel, type, set) => panel.querySelector(sel).addEventListener(type, (e) => { set(e.target); stonePage = 0; stoneOpen = null; body.scrollTop = 0; render(true); });
    stoneInput('[data-stone-scope]', 'change', (el) => { stoneScope = el.value; });
    stoneInput('[data-stone-filter]', 'change', (el) => { stoneFilter = el.value; });
    stoneInput('[data-stone-way]', 'change', (el) => { stoneWay = el.value; });
    stoneInput('[data-stone-q]', 'input', (el) => { stoneQuery = el.value; });
    panel.querySelectorAll('[data-dexview]').forEach((b) => b.addEventListener('click', () => {
      setDexView(b.dataset.dexview); body.scrollTop = 0; render(true);
    }));
    // 图鉴顶部子模块（嵌在旧面板外层的筛选区，需直接绑定点击）
    panel.querySelectorAll('[data-pcg-dex-tab]').forEach((b) => b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation(); pcgSendDexTab(b.dataset.pcgDexTab);
    }));
    // The filters fold under the search row, one open state for both views
    panel.querySelectorAll('[data-dex-fold]').forEach((b) => b.addEventListener('click', () => {
      store.set('dexFiltersOpen', store.get('dexFiltersOpen', false) !== true); render(true);
    }));
    panel.querySelectorAll('[data-stonekind]').forEach((b) => b.addEventListener('click', () => {
      stoneKind = oneOf(b.dataset.stonekind, ['normal', 'shiny'], 'normal'); store.set('stoneKind', stoneKind); stonePage = 0; stoneOpen = null; body.scrollTop = 0; render(true);
    }));
    body.addEventListener('input', (e) => { const ask = e.target.dataset?.tryAsk; if (ask) tryAsk(ask, e.target.value); });
    const searchShinyOptions = (e) => {
      if (!e.target.matches('[data-shopt-q]')) return;
      shinyOptQuery = e.target.value;
      shinyOptPage = 0;
      if (!e.isComposing) render(true);
    };
    body.addEventListener('input', searchShinyOptions);
    body.addEventListener('compositionend', searchShinyOptions);
    body.addEventListener('change', (e) => {
      if (!e.target.matches('[data-shopt-sort]')) return;
      shinyOptView = e.target.value === 'all' ? 'all' : 'heat';
      store.set('shinyOptView', shinyOptView);
      shinyOptPage = 0;
      render(true);
    });
    // The Mega Raids' least share of wins; an emptied box keeps what it had
    body.addEventListener('change', (e) => {
      const min = e.target.closest?.('[data-raid-min]');
      if (!min) return;
      if (min.value !== '') setRaidMin(min.value);
      min.value = raidMin; tick(true);
    });
    body.addEventListener('change', (e) => {
      if (e.target.matches?.('[data-cast-cap]')) { setCastAutoCfg({ capOn: e.target.checked }); render(true); return; }
      if (e.target.matches?.('[data-cast-cut]')) { setCastAutoCfg({ cutMin: e.target.value }); render(true); return; }
      if (e.target.matches?.('[data-cast-rolls]')) { setCastAutoCfg({ rolls: e.target.value }); render(true); }
    });
    body.addEventListener('toggle', (e) => {
      const d = e.target;
      if (!d?.classList?.contains('cc-mine-score')) return;
      ugScoreOpen = !!d.open;
      store.set('mineScoreOpen', ugScoreOpen);
    }, true);
    body.addEventListener('change', (e) => {
      const scorePanel = e.target.closest?.('details.cc-mine-score');
      if (scorePanel?.open) { ugScoreOpen = true; store.set('mineScoreOpen', true); }
      const presetSel = e.target.closest?.('[data-mine-score-preset]');
      if (presetSel) {
        if (presetSel.value === 'custom') {
          const cur = window.PcgMineScore?.get?.();
          if (cur) window.PcgMineScore.save({ ...cur, preset: 'custom' });
        } else window.PcgMineScore?.preset?.(presetSel.value);
        ugMineScoreChanged();
        return;
      }
      const scoreInput = e.target.closest?.('[data-mine-score]');
      if (scoreInput) {
        const root = scoreInput.closest('.cc-mine-score') || body;
        const val = (key) => {
          const el = root.querySelector(`[data-mine-score="${key}"]`);
          const n = Number(el?.value);
          return Number.isFinite(n) && n >= 0 ? n : 0;
        };
        window.PcgMineScore?.save?.({
          preset: 'custom',
          geode: [0, 1, 2, 3, 4].map((i) => val('geode' + i)),
          candy: val('candy'), fossil: val('fossil'), shard: val('shard'),
          other: val('other'), money: val('money'), floor: val('floor'),
        });
        ugMineScoreChanged();
      }
    });

    // v4.4：地下推荐队伍每趟的「借出位」/「盒子位」下拉（切换借出位的单选框也走 change）
    body.addEventListener('change', (e) => {
      const pickRadio = e.target.closest?.('[data-ug-mpick]');
      if (pickRadio) {
        const stt = ugManualState.get(pickRadio.dataset.ugMkey);
        const k = +pickRadio.dataset.ugMpick;
        if (stt && stt.slot !== k) { stt.slot = k; stt.lent = '__auto__'; stt.res = null; stt.err = ''; stt.bestLent = null; render(true); }
        return;
      }
      const lentSel = e.target.closest?.('[data-ug-mlent]');
      if (lentSel) {
        const stt = ugManualState.get(lentSel.dataset.ugMlent);
        if (!stt) return;
        stt.lent = lentSel.value; stt.res = null; stt.err = ''; stt.bestLent = null;
        render(true); return;
      }
      const boxSel = e.target.closest?.('[data-ug-mbox]');
      if (boxSel) {
        const stt = ugManualState.get(boxSel.dataset.ugMkey);
        if (!stt) return;
        stt.box[+boxSel.dataset.ugMbox] = boxSel.value; stt.res = null; stt.err = ''; stt.bestLent = null;
        render(true);
        return;
      }
      if (e.target.matches?.('[data-ug-autoskip]')) {
        ugAutoSkipOpt = e.target.checked; store.set('ugAutoSkip', ugAutoSkipOpt); ugScopeChanged(); return;
      }
      if (e.target.matches?.('[data-ug-scan-depth]')) { ugSetScanDepth(e.target.value); return; }
      if (e.target.matches?.('[data-ug-search-trips]')) { ugSetSearchTrips(e.target.value); return; }
      if (e.target.matches?.('[data-ug-loot-depth]')) { ugLootDepth = Number(e.target.value) || 0; store.set('ugLootDepth', ugLootDepth); render(true); return; }
      if (e.target.matches?.('[data-ug-search-theme]')) { ugSearchTheme = e.target.value; render(true); return; }
      if (e.target.matches?.('[data-ug-search-start]')) { ugSearchStart = Number(e.target.value) || 1; render(true); return; }
      if (e.target.matches?.('[data-ug-search-runn]')) { const n = Number(e.target.value); ugSearchRunN = Number.isSafeInteger(n) && n >= 0 ? n : null; return; }
    });
    // The coins the pusher's drops keep; an emptied box keeps what it had
    body.addEventListener('change', (e) => {
      const keep = e.target.closest?.('[data-push-keep]');
      if (!keep) return;
      if (keep.value !== '') setPushKeep(keep.value);
      keep.value = pushKeep; render(true);
    });
    // A click may open the pusher (its table's first frame is watched), and its ×N button changes how fast the launcher
    // sweeps: seen before the game's own handler
    document.addEventListener('click', pushClick, true);
    document.addEventListener('pointerdown', pushPointer, true);
    body.addEventListener('click', (e) => {
      const pcgDexTab = e.target.closest?.('[data-pcg-dex-tab]');
      if (pcgDexTab) { e.preventDefault(); e.stopPropagation(); pcgSendDexTab(pcgDexTab.dataset.pcgDexTab); return; }
      const fold = e.target.closest('[data-fold-key]');
      if (fold) { e.preventDefault(); e.stopPropagation(); toggleFold(fold.dataset.foldKey); return; }
      const foldHead = e.target.closest('.cc-fold-head');
      if (foldHead && !e.target.closest('button, a, input, select, textarea, label')) {
        const btn = foldHead.querySelector('[data-fold-key]');
        if (btn) { e.preventDefault(); e.stopPropagation(); toggleFold(btn.dataset.foldKey); return; }
      }
      const go = e.target.closest('[data-goto]');
      if (go) { if (go.dataset.goview) setDexView(go.dataset.goview); goTab(go.dataset.goto); return; }
      // The 自动 card: 重玩本章 picks the replay condition last used; the paused choice resumes; 关 is a real off
      const mode = e.target.closest('[data-mode]');
      if (mode) {
        if (e.target.closest('[data-stepat]')) return;
        const paused = !autoMode() && lastMode?.mode;
        const m = mode.dataset.mode === 'replay' ? (replayModes.includes(paused) ? paused : replayMode) : mode.dataset.mode;
        if (paused && m === paused) resumeAll(); else setMode(m);
        return;
      }
      const add = e.target.closest('[data-queue-row]');
      if (add) { toggleQueueRow(+add.dataset.queueRow, +add.dataset.queueId); return; }
      const page = e.target.closest('[data-dex-page]');
      if (page) { dexPage = Math.max(0, dexPage + +page.dataset.dexPage); dexOpen = null; body.scrollTop = 0; render(true); return; }
      const card = e.target.closest('[data-dex-card]');
      // On a phone the sheet sits over the game's card, so it steps aside for it
      if (card) { if (matchMedia(PHONE).matches) setOpen(false); openDexCard(+card.dataset.dexCard); return; }
      const row = e.target.closest('.cc-dexrow[data-dex-id]');
      if (row && !e.target.closest('button, .cc-dexmore')) { const id = +row.dataset.dexId; dexOpen = dexOpen === id ? null : id; render(true); return; }
      const sreg = e.target.closest('[data-sdex-reg]');
      if (sreg) { sdexReg = sreg.dataset.sdexReg; store.set('sdexReg', sdexReg); sdexPage = 0; sdexOpen = null; render(true); return; }
      const sdexTargetAll = e.target.closest('[data-sdex-target-all]');
      if (sdexTargetAll) {
        const item = shinyDexes().find((r) => r.key === sdexTargetAll.dataset.sdexTargetAll);
        const ids = item ? shinyDexPlan(item.d).filter((r) => r.way === 'wild').map((r) => r.id) : [];
        const added = addShinyPicks(ids);
        showToast(added ? T().sdTargetAdded(added) : T().sdTargetAllDone);
        render(true); return;
      }
      const sPage = e.target.closest('[data-sdex-page]');
      if (sPage) { sdexPage = Math.max(0, sdexPage + +sPage.dataset.sdexPage); sdexOpen = null; render(true); body.querySelector('.cc-sdlist')?.scrollIntoView({ block: 'start' }); return; }
      const srow = e.target.closest('.cc-dexrow[data-sdex]');
      if (srow && !e.target.closest('button, .cc-dexmore')) { sdexOpen = sdexOpen === srow.dataset.sdex ? null : srow.dataset.sdex; render(true); return; }
      const stoneAdd = e.target.closest('[data-stone-add]');
      if (stoneAdd) { toggleStone(stoneAdd.dataset.stoneAdd, stoneAdd.dataset.stoneShiny === '1'); tick(true); return; }
      const stoneCatch = e.target.closest('[data-stone-catch]');
      if (stoneCatch) { stoneCatchGo(stoneCatch.dataset.stoneCatch, stoneCatch.dataset.stoneShiny === '1'); return; }
      const stonePg = e.target.closest('[data-stone-page]');
      if (stonePg) { stonePage = Math.max(0, stonePage + +stonePg.dataset.stonePage); stoneOpen = null; body.scrollTop = 0; render(true); return; }
      const stone = e.target.closest('.cc-dexrow[data-stone]');
      if (stone && !e.target.closest('button, .cc-dexmore')) { stoneOpen = stoneOpen === stone.dataset.stone ? null : stone.dataset.stone; render(true); return; }
      if (e.target.closest('[data-shadd]')) { shSearchOpen = !shSearchOpen; render(true); if (shSearchOpen) searchEl.focus(); return; }
      const shpick = e.target.closest('[data-shpick]');
      if (shpick) {
        if (Date.now() < suppressPickClickUntil || e.target.closest('.cc-chip-grip')) return;
        toggleShinyPick(+shpick.dataset.shpick); return;
      }
      const fastReg = e.target.closest('[data-fast-reg]');
      if (fastReg) { fastOpenReg = fastOpenReg === fastReg.dataset.fastReg ? '' : fastReg.dataset.fastReg; store.set('shinyFastOpen', fastOpenReg); render(true); return; }
      const fastPick = e.target.closest('[data-fast-pick]');
      if (fastPick) { setShinyFastCh(+fastPick.dataset.fastPick); return; }
      const choose = e.target.closest('[data-shchoose]');
      if (choose) { chooseShiny(+choose.dataset.shchoose, +choose.dataset.shn, (choose.dataset.shdraw || '').split(',').filter(Boolean)); return; }
      const optPage = e.target.closest('[data-shopt-page]');
      if (optPage) { shinyOptPage = Math.max(0, shinyOptPage + +optPage.dataset.shoptPage); render(true); return; }
      const optN = e.target.closest('[data-shopt-n]');
      if (optN) { shinyOptN = +optN.dataset.shoptN; shinyOptPage = 0; render(true); return; }
      // Where a held shiny passes battles (Stay put, or a region and then its chapter) and the League it waits in
      const idle = e.target.closest('[data-idle-reg],[data-idle-wild],[data-idle-league]');
      if (idle) {
        const d = idle.dataset;
        if (d.idleReg != null) setIdle('idleWild', d.idleReg === '' ? null : wildIn(d.idleReg));
        else if (d.idleWild != null) setIdle('idleWild', +d.idleWild);
        else setIdle('idleLeague', +d.idleLeague);
        return;
      }
      if (e.target.closest('[data-drops-toggle]')) { dropsOpen = !dropsOpen; store.set('dropsOpen', dropsOpen); render(true); return; }
      // What wipes or reorders can be taken back from its toast; a click without a pointer (detail 0) came from the keys
      const byKey = e.detail === 0;
      if (e.target.closest('[data-drops-reset]')) { const undo = resetDrops(); render(true); showToast(T().dropsCleared, undo, byKey); return; }
      const ugScoreReset = e.target.closest('[data-mine-score-reset]');
      if (ugScoreReset) {
        const scorePanel = ugScoreReset.closest('details.cc-mine-score');
        if (scorePanel?.open) { ugScoreOpen = true; store.set('mineScoreOpen', true); }
        try { window.PcgMineScore?.reset?.(); } catch {}
        ugMineScoreChanged(); return;
      }
      const ugTab = e.target.closest('[data-ug-tab]');
      if (ugTab) { ugSetTab(ugTab.dataset.ugTab); return; }
      const ugModeBtn = e.target.closest('[data-ug-planmode]');
      if (ugModeBtn) { ugSetPlanMode(ugModeBtn.dataset.ugPlanmode); return; }
      const ugExTheme = e.target.closest('[data-ug-exclude-theme]');
      if (ugExTheme) { ugToggleExcludedTheme(ugExTheme.dataset.ugExcludeTheme); return; }
      if (e.target.closest('[data-ug-clear]')) { void ugClearPlan(); return; }
      if (e.target.closest('[data-ug-refresh-snap]')) { ugSnapAt = 0; void ugLoadSnap(true); render(true); return; }
      if (e.target.closest('[data-ug-claim-all]')) { ugClaimAll(); return; }
      const ugXCell = e.target.closest('[data-ug-xcell]');
      if (ugXCell) {
        const [rn, st] = String(ugXCell.dataset.ugXcell || '').split(':');
        if (rn && st) { ugSearchPick = { runN: Number(rn), start: Number(st) }; render(true); }
        return;
      }
      if (e.target.closest('[data-ug-search-run]')) { void ugRunSearchRun(); return; }
      const ugScen = e.target.closest('[data-ug-scenario]');
      if (ugScen) { ugSetScenario(ugScen.dataset.ugScenario); return; }
      const ugExMon = e.target.closest('[data-ug-exclude-mon]');
      if (ugExMon) { ugToggleExcludedMon(ugExMon.dataset.ugExcludeMon); return; }
      const ugRec = e.target.closest('[data-ug-rec-apply]');
      if (ugRec) {
        const uids = String(ugRec.dataset.ugRecUids || '').split(',').filter(Boolean);
        void ugApplyTeamPreset(+ugRec.dataset.ugRecApply, uids, +ugRec.dataset.ugRecStart);
        return;
      }
      const ugLogApply = e.target.closest('[data-ug-logapply]');
      if (ugLogApply) {
        const [th, idx] = String(ugLogApply.dataset.ugLogapply || '').split('|');
        void ugApplyLogTeam(th, +idx);
        return;
      }
      const ugma = e.target.closest('[data-ug-mapply]');
      if (ugma) { ugManualApply(ugma.dataset.ugMapply); return; }
      const ugmr = e.target.closest('[data-ug-manual-run]');
      if (ugmr) { ugManualCalc(ugmr.dataset.ugManualRun); return; }
      const ugmauto = e.target.closest('[data-ug-manual-auto]');
      if (ugmauto) { ugManualCalc(ugmauto.dataset.ugManualAuto, true); return; }
      if (e.target.closest('[data-ug-eta]')) { ugEtaOn = !ugEtaOn; store.set('ugEta', ugEtaOn); ugEtaSent = null; ugEtaSync(); render(true); return; }
      const ugAutoBtn = e.target.closest('[data-ug-auto]');
      if (ugAutoBtn) { if (ugAutoBtn.dataset.ugAuto === 'start') ugAutoStart(); else ugAutoStop(); return; }
      const ugta = e.target.closest('[data-ug-ten-apply]');
      if (ugta) { ugTenApply(+ugta.dataset.ugTenApply, ugta.dataset.ugTenStart); return; }
      const ugtv = e.target.closest('[data-ug-ten]');
      if (ugtv) { if (ugtv.dataset.ugTen === 'verify') ugTenVerify(); render(true); return; }
      const uga = e.target.closest('[data-ug-apply]');
      if (uga) { ugApply(+uga.dataset.ugApply, uga.dataset.ugStart ? +uga.dataset.ugStart : undefined); render(true); return; }
      const ugp = e.target.closest('[data-uglog-page]');
      if (ugp) {
        // The latest day shown, unset, follows a new day as it comes
        const days = ugLogDays(trainerKey()), i = Math.max(0, days.findIndex((x) => x.d === ugLogAt)), j = Math.min(days.length - 1, Math.max(0, i + +ugp.dataset.uglogPage));
        ugLogAt = j > 0 ? days[j].d : null; render(true); return;
      }
      const ug = e.target.closest('[data-ug]');
      if (ug) { if (ug.dataset.ug === 'plan') ugFind(); else if (ugJob) ugJob.stop = true; render(true); return; }
      const cxAdd = e.target.closest('[data-cx-add]');
      if (cxAdd) { toggleCx(+cxAdd.dataset.cxAdd); tick(true); return; }
      const btx = e.target.closest('[data-bt-all]');
      if (btx) { btComputeAll(btx.dataset.btAll.split(' ').filter(Boolean), { autoOffline: true }); render(true); return; }
      const btc = e.target.closest('[data-bt-calc]');
      if (btc) { btCompute(btc.dataset.btCalc, { autoOffline: true }); render(true); return; }
      if (e.target.closest('[data-bt-stop]')) { if (btJob) btJob.stop = true; render(true); return; }
      const btg = e.target.closest('[data-bt-go]');
      if (btg && !btg.hasAttribute('data-bt-apply')) { void btStartFight(btg.dataset.btGo); return; }
      const bta = e.target.closest('[data-bt-apply]');
      if (bta) {
        btNotice = null;
        const ok = btApply(bta.dataset.btApply, bta.dataset.btWhich || 'best', bta.dataset.btBans === '1');
        render(true);
        if (ok && bta.dataset.btGo === '1') void btStartFight(bta.dataset.btApply);
        else if (ok) {
          const f = btFights().find((x) => x.key === bta.dataset.btApply);
          if (btCastAutoLive(f) && btCanStart(f) && !btBusy(f)) { btCastAutoClearOldRun(); void btStartFight(f.key); }
        }
        return;
      }
      const btw = e.target.closest('[data-tw-ban]');
      if (btw) { btTowerBan(btw.dataset.twBan); render(true); return; }
      const btu = e.target.closest('[data-bt-unban]');
      if (btu) { banUndo(btu.dataset.btUnban.split(' ').filter(Boolean)); render(true); return; }
      const btv = e.target.closest('[data-bt-view]');
      if (btv) { btView = oneOf(btv.dataset.btView, BT_VIEWS, 'raid'); store.set('btView', btView); render(true); return; }
      const btr = e.target.closest('[data-bt-reg]');
      if (btr) { btReg = btr.dataset.btReg; store.set('btReg', btReg); render(true); return; }
      // The hour of the catch is told on the title screen, once the game is left (castRowHTML): the panel shuts first, as
      // it would lie over it
      if (e.target.closest('[data-cast-see]')) { setOpen(false); location.reload(); return; }
      if (e.target.closest('[data-cast-auto-toggle]')) { castAutoToggle(); render(true); return; }
      if (e.target.closest('[data-cast-auto-start]')) { if (castAutoStartCurrent()) setOpen(false); else render(true); return; }
      if (e.target.closest('[data-cast-auto-stop]')) { castAutoStop(); render(true); return; }
      if (e.target.closest('[data-cast-auto-clear]')) { store.del('castAutoHistory'); render(true); return; }
      const autoJump = e.target.closest('[data-auto-jump]');
      if(autoJump){
        const id=autoJump.dataset.autoJump,card={breed:'cultivate',mine:'mine',candy:'daily',raid:'daily',bloc:'daily',road:'shiny',mega:'mega',speed:'optimize','ug-speed':'mine'}[id];
        const target=body.querySelector(`[data-auto-card="${card}"]`);
        if(target){body.scrollTop+=target.getBoundingClientRect().top-body.getBoundingClientRect().top;syncPcgEmbeds();}
        return;
      }
      if(e.target.closest('[data-auto-stopall]')){
        const btn=e.target.closest('[data-auto-stopall]');
        if(btn.disabled)return;
        btn.disabled=true;
        Promise.resolve(pcgExtRequest('storage-set',{items:{spiderStopAllTasksAt:Date.now()}})).then(res=>{
          if(res?.ok){if(shinyAuto)setShinyAuto(false);showToast(T().stopAllDone);}else showToast(T().keepSaveFail);
        }).catch(()=>showToast(T().keepSaveFail)).finally(()=>{btn.disabled=false;pcgAutoPlanNext=0;pcgAutoPlanTick();});
        return;
      }
      const autoConfig = e.target.closest('[data-auto-config]');
      if (autoConfig) {
        const target = autoConfig.dataset.autoConfig;
        tab = target === 'daily' ? 'battle' : target === 'mega' ? 'dex' : target;
        if (target === 'daily') { btView = 'daily'; store.set('btView', btView); }
        if (target === 'mega') { setDexView('automega'); pcgSendDexTab('automega'); }
        store.set('tab', tab); render(true); return;
      }
      const tryo = e.target.closest('[data-try-open]');
      if (tryo) { tryToggle(tryo.dataset.tryOpen); render(true); return; }
      const trb = e.target.closest('[data-try]');
      if (trb) {
        tryDo(trb.dataset.try, trb.dataset.tv);
        render(true);
        // The search shows what it now holds: a box kept from the place picked before still has what was typed for it
        const q = body.querySelector('[data-try-ask="q"]');
        if (q && btTry && q.value !== btTry.box.q) q.value = btTry.box.q;
        return;
      }
      const btm = e.target.closest('[data-bt-mstep]');
      if (btm) { const [id, step] = btm.dataset.btMstep.split(':').map(Number); btMegaPick[id] = step; render(true); return; }
      const bte = e.target.closest('[data-bt-etier]');
      if (bte) { const [id, tier] = bte.dataset.btEtier.split(':').map(Number); btElitePick[id] = tier; render(true); return; }
      if (e.target.closest('[data-bt-mining]')) { btToggleIgnoreMining(); return; }
      const casino = e.target.closest('[data-casino]');
      if (casino) { casinoView = oneOf(casino.dataset.casino, ['slots', 'pachi', 'push'], 'slots'); store.set('casinoView', casinoView); render(true); return; }
      if (e.target.closest('[data-push-qty]')) { cyclePushQty(); render(true); return; }
      if (e.target.closest('[data-push-odds]')) { pushOddsStart(); render(true); return; }
      const pgoal = e.target.closest('[data-push-goal]');
      if (pgoal) { pushGoalToggle(pgoal.dataset.pushGoal); render(true); return; }
      const rb = e.target.closest('[data-renew]');
      if (rb) { setRenew(rb.dataset.renew, !renewKeys.has(rb.dataset.renew)); return; }
      const shCopy = e.target.closest('[data-shlog-copy]');
      if (shCopy) { copyText(shinyLogText()).then((ok) => showToast(ok ? T().shLogCopied : T().shLogCopyFail)); return; }
      const shClear = e.target.closest('[data-shlog-clear]');
      if (shClear) { shinyLogClear(); render(true); return; }
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'shauto') setShinyAuto(!shinyAuto);
        else if (act.dataset.act === 'shberry') setBerryAuto(!berryAuto);
        else if (act.dataset.act === 'shautopick') setShinyAutoPick(!shinyAutoPick);
        else if (act.dataset.act === 'shfast') setShinyFast(!shinyFast);
        else if (act.dataset.act === 'shclean') setShinyClean(!shinyClean);
        else if (act.dataset.act === 'shsound') setShinySound(!shinySound);
        else if (act.dataset.act === 'shlist') { shListOpen = !shListOpen; store.set('shListOpen', shListOpen); render(true); }
        else if (act.dataset.act === 'shstatsclear') { shinyStatsClear(); render(true); }
        else if (act.dataset.act === 'shsigack') shinyFormulaAck();
        else if (act.dataset.act === 'shmodeoff') { setMode('off'); render(true); }
        else if (act.dataset.act === 'shlog') { shLogOpen = !shLogOpen; store.set('shLogOpen', shLogOpen); render(true); }
        else if (act.dataset.act === 'shhold') holdShiny(+act.dataset.shn);
        else if (act.dataset.act === 'qberry') setHuntBerry(!huntBerry);
        else if (act.dataset.act === 'pushauto') { setPushAuto(!pushAuto); render(true); }
        return;
      }
      const del = e.target.closest('[data-qdel]');
      if (del) {
        const name = qName(queue[+del.dataset.qdel]), undo = removeQueued(+del.dataset.qdel);
        tick(true); showToast(T().qRemoved(name), undo, byKey); return;
      }
      if (e.target.closest('[data-qsort]')) { const undo = sortQueue(); tick(true); showToast(T().qSorted, undo, byKey); return; }
      const mon = e.target.closest('.cc-mon[data-id]');
      if (mon) togglePick(+mon.dataset.id);
    });
    wireDrag();
    wirePickDrag();
    wireSearch();
    const pos = store.get('pos', null);
    if (pos) Object.assign(panel.style, { left: pos.x + 'px', top: pos.y + 'px', right: 'auto', bottom: 'auto' });
    const bpos = store.get('btnPos', null);
    if (bpos) place(btn, +bpos.x || 0, +bpos.y || 0);
    // The head drags the panel, by mouse or touch; on a phone it moves the sheet up and down instead (below)
    const head = panel.querySelector('.cc-head');
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button') || matchMedia(PHONE).matches) return;
      const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const move = (ev) => place(panel, ev.clientX - dx, ev.clientY - dy);
      const up = () => {
        head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
        const r2 = panel.getBoundingClientRect();
        store.set('pos', { x: r2.left, y: r2.top });
      };
      try { head.setPointerCapture(e.pointerId); } catch {}
      head.addEventListener('pointermove', move); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    // Heights you set, by the bottom edge: on a computer the panel's; on a phone the sheet's, its top staying put.
    // Without one the panel has its default height and the sheet two thirds of the screen; a tap on the grabber switches the
    // sheet to the full height and back. The sheet's grabber and head move it up and down: sheetLift is how far above
    // the game's bottom bar it sits.
    const grab = panel.querySelector('.cc-grab'), sizer = panel.querySelector('.cc-resize'), phoneQ = matchMedia(PHONE);
    let sheetFull = !!store.get('sheetFull', false), sheetH = +store.get('sheetH', 0) || 0, panelH = +store.get('panelH', 0) || 0;
    let sheetLift = Math.max(0, +store.get('sheetLift', 0) || 0), sheetMoved = false;
    const applyHeight = () => {
      const phone = phoneQ.matches, h = phone ? (sheetFull ? 0 : sheetH) : panelH;
      panel.classList.toggle('cc-full', phone && sheetFull);
      panel.style.height = h ? h + 'px' : '';
      panel.style.setProperty('--cc-lift', (phone && !sheetFull ? sheetLift : 0) + 'px');
    };
    applyHeight();
    phoneQ.addEventListener('change', applyHeight);
    sizer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (phoneQ.matches) { sheetSize(e); return; }
      // Pinned by its top, so the bottom edge follows the pointer
      const r = panel.getBoundingClientRect(), y0 = e.clientY, vh = document.documentElement.clientHeight || innerHeight;
      place(panel, r.left, r.top);
      const move = (ev) => { panel.style.height = Math.max(240, Math.min(vh - r.top - EDGE, r.height + ev.clientY - y0)) + 'px'; };
      const up = () => {
        sizer.removeEventListener('pointermove', move); sizer.removeEventListener('pointerup', up); sizer.removeEventListener('pointercancel', up);
        const r2 = panel.getBoundingClientRect();
        panelH = Math.round(r2.height); store.set('panelH', panelH); store.set('pos', { x: r2.left, y: r2.top });
      };
      try { sizer.setPointerCapture(e.pointerId); } catch {}
      sizer.addEventListener('pointermove', move); sizer.addEventListener('pointerup', up); sizer.addEventListener('pointercancel', up);
      e.preventDefault();
    });
    grab.onclick = () => { if (sheetMoved) sheetMoved = false; else { sheetFull = !sheetFull; store.set('sheetFull', sheetFull); applyHeight(); } };
    // The sheet's bottom edge: down as far as the game's bottom bar, up to 180px high
    const sheetSize = (e) => {
      const y0 = e.clientY, h0 = panel.offsetHeight, lift0 = sheetFull ? 0 : sheetLift;
      let moved = false;
      const move = (ev) => {
        if (!moved && Math.abs(ev.clientY - y0) < 6) return;
        moved = true;
        panel.classList.add('cc-drag');
        panel.classList.remove('cc-full');
        const h = Math.round(Math.max(180, Math.min(h0 + lift0, h0 + ev.clientY - y0)));
        panel.style.height = h + 'px';
        panel.style.setProperty('--cc-lift', lift0 + h0 - h + 'px');
      };
      const up = () => {
        sizer.removeEventListener('pointermove', move); sizer.removeEventListener('pointerup', up); sizer.removeEventListener('pointercancel', up);
        panel.classList.remove('cc-drag');
        if (!moved) return;
        sheetH = Math.round(parseFloat(panel.style.height)); sheetLift = Math.max(0, lift0 + h0 - sheetH); sheetFull = false;
        store.set('sheetFull', false); store.set('sheetH', sheetH); store.set('sheetLift', sheetLift);
        applyHeight();
      };
      try { sizer.setPointerCapture(e.pointerId); } catch {}
      sizer.addEventListener('pointermove', move); sizer.addEventListener('pointerup', up); sizer.addEventListener('pointercancel', up);
      e.preventDefault();
    };
    // The grabber and head move the sheet at its height, its top stopping where that height would start to shrink
    const sheetMove = (e) => {
      const b = e.target.closest('button');
      if (e.button !== 0 || (b && b !== grab) || !phoneQ.matches) return;
      sheetMoved = false;
      if (sheetFull) return;
      const el = e.currentTarget, y0 = e.clientY, lift0 = sheetLift;
      const room = Math.max(0, parseFloat(getComputedStyle(panel).maxHeight) + lift0 - panel.offsetHeight);
      const move = (ev) => {
        if (!sheetMoved && Math.abs(ev.clientY - y0) < 6) return;
        sheetMoved = true;
        panel.classList.add('cc-drag');
        sheetLift = Math.round(Math.max(0, Math.min(room, lift0 - (ev.clientY - y0))));
        panel.style.setProperty('--cc-lift', sheetLift + 'px');
      };
      const up = () => {
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
        panel.classList.remove('cc-drag');
        if (sheetMoved) store.set('sheetLift', sheetLift);
      };
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      e.preventDefault();
    };
    grab.addEventListener('pointerdown', sheetMove);
    head.addEventListener('pointerdown', sheetMove);
    if (store.get('open', false)) { panel.classList.add('cc-open'); requestAnimationFrame(keepOnScreen); }
    loadNames(lang);
    watchPage();
  }

  // The automatic mode: one at a time, so picking one turns the others off
  function setMode(m) {
    if (!MODES.includes(m)) return;
    if (lastMode) setLast(null);
    if (m !== 'off') setResting(false);
    if (replayModes.includes(m)) { replayMode = m; store.set('replayMode', m); }
    const next = { auto: m === 'chapter', itemAuto: m === 'items', stepAuto: m === 'steps', qauto: m === 'queue' };
    if (auto === next.auto && itemAuto === next.itemAuto && stepAuto === next.stepAuto && qauto === next.qauto) { tick(true); return; }
    ({ auto, itemAuto, stepAuto, qauto } = next);
    for (const k in next) store.set(k, next[k]);
    cancelQueued(); notice = ''; emptyRuns = 0; pausedByGuard = false; itemEmpty = null; queueEmpty = frontWait = null; zoneLost.clear(); raidSkip.clear(); raidGo = null; zoneGo = null; cxSkip.clear(); cxGo = null;
    syncControls();
    tick(true);
  }
  // A target of the chapter picked, or no longer. Picked while target replay is paused, it is for the chapter you are in:
  // the one steering took you from is let go
  function togglePick(id) {
    const on = !picks.delete(id);
    if (on) picks.add(id);
    if (on && lastMode?.mode === 'chapter' && homePaused()) setHome(null);
    cancelQueued(); emptyRuns = 0; pausedByGuard = false;
    store.set('picks', [...picks]);
    tick(true);
  }
  // What runs besides the hunt mode and steering: the berry switches ('berries') and the coin pusher's drops ('drops')
  const extrasOn = () => [...(berriesOn() && !resting ? ['berries'] : []), ...(pushAuto ? ['drops'] : [])];
  // Pause stops whatever runs: the hunt mode, shiny steering and the coin pusher's drops through their own setters, the
  // berry switches by a rest that leaves them as you set them. Resume brings all back. Merged with what an earlier pause
  // remembers, so steering turned on in between keeps the paused hunt mode. The chapter steering left (landHome) goes with
  // the replay paused or resumed: the switches' own ticks, one after the other, would let it go
  function pauseAll() {
    const mode = autoMode(), shiny = !!shinyAuto, push = pushAuto, prev = lastMode, home = landHome;
    if (!mode && !shiny && !extrasOn().length) return;
    if (mode) setMode('off');
    if (shiny) setShinyAuto(false);
    if (push) setPushAuto(false);
    setLast({ mode: mode || prev?.mode || null, shiny: shiny || !!prev?.shiny, ...((push || prev?.push) && { push: true }) });
    if (home) setHome(replayModes.includes(lastMode?.mode) ? { ...home, sw: lastMode.mode } : home);
    setResting(berriesOn());
    syncControls(); tick(true);
  }
  function resumeAll() {
    const was = lastMode, home = landHome;
    if (!was && !resting) return;
    setLast(null);
    setResting(false);
    if (was?.push) setPushAuto(true);
    if (was?.shiny) setShinyAuto(true);
    if (was?.mode) setMode(was.mode);
    if (home) setHome({ ...home, sw: chapterSwitch() });
    syncControls(); tick(true);
  }
  function syncControls() {
    if (btn) btn.classList.toggle('cc-on', rulesAccepted && !!(autoMode() || shinyAuto || extrasOn().length));
  }

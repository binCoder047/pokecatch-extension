(() => {
  'use strict';

  const KEY = 'spiderEggPredictEnabled';
  const COLS_KEY = 'spiderEggPredictCols';

  const DOCK_KEY = 'spiderEggPredictDocked';

  function setupAutoBreed(send) {
    const card = document.getElementById('auto-breed');
    const form = card.querySelector('form');
    const fields = [...card.querySelectorAll('[data-breed-slot]')].sort((a, b) => +a.dataset.breedSlot - +b.dataset.breedSlot);
    const parentFields = [...card.querySelectorAll('[data-breed-kind="parent"]')];
    const dialog = card.querySelector('dialog');
    const search = dialog.querySelector('[data-breed-search]');
    const shinyOnly = dialog.querySelector('[data-breed-shiny]');
    const choices = dialog.querySelector('[data-breed-choices]');
    const pick = dialog.querySelector('[data-breed-pick]');
    const clear = dialog.querySelector('[data-breed-clear]');
    const pickerNote = dialog.querySelector('[data-breed-picker-note]');
    const pickerError = dialog.querySelector('[data-breed-picker-error]');
    const status = card.querySelector('[data-breed-status]');
    const speedOn = card.querySelector('[data-breed-speed-on]');
    const speedFactor = card.querySelector('[data-breed-speed-factor]');
    const speedStatus = card.querySelector('[data-breed-speed-status]');
    const summary = card.querySelector('[data-breed-summary]');
    const count = card.querySelector('[data-breed-count]');
    const parentOrder = card.querySelector('[data-breed-parent-order]');
    const otherSupport = card.querySelector('[data-breed-other-support]');
    const supportName = card.querySelector('[data-breed-support-name]');
    const supportHint = card.querySelector('[data-breed-support-hint]');
    const buttons = Object.fromEntries([...card.querySelectorAll('[data-breed-action]')].map((el) => [el.dataset.breedAction, el]));
    let state = null, mons = [], byUid = new Map(), draft = fields.map(() => ''), active = null, candidate = '';
    let rolling = false, sending = false, generation = 0, error = '';
    const indexOf = (field) => Number(field.dataset.breedSlot);
    const nameOf = (mon) => `${mon.shiny ? '✦ ' : ''}${mon.name}`;
    const locked = (field) => field.dataset.breedKind === 'parent' && parentFields.indexOf(field) >= (state?.parentLimit ?? 4);

    function paintStatus() {
      const parents = parentFields.map((field) => draft[indexOf(field)]).filter(Boolean);
      const training = draft.slice(2, 6);
      const incompatible = parentFields.some((field) => locked(field) && draft[indexOf(field)]);
      buttons.start.hidden = !!state?.running;
      buttons.stop.hidden = !state?.running;
      buttons.start.disabled = sending || !state || state.running || state.busy || state.cap < 4 || state.slots < 4 ||
        !draft[0] || !parents.length || training.some((uid) => !uid) || incompatible;
      buttons.stop.disabled = sending || !state?.running;
      buttons.save.disabled = sending || !state;
      buttons.options.disabled = sending;
      const unconfigured = document.body.dataset.autoShortcut === 'breed' && state && !state.running && (!draft[0] || !parents.length || training.some((uid) => !uid));
      const text = error || (unconfigured ? '请先在培育模块保存百变怪、亲代和 4 只练级精灵' : incompatible ? '旧版培育屋最多支持 3 只亲代，请清空亲代 4' : state?.message) || '等待游戏存档载入';
      if (status.textContent !== text) status.textContent = text;
      speedOn.disabled = sending || !state;
      speedFactor.disabled = sending || !state;
      speedStatus.textContent = state?.speedMessage || '等待游戏存档载入';
      count.hidden = !state;
      if (state) count.textContent = `蛋位 ${state.eggs ?? 0} / ${state.cap}`;
      if (summary) {
        summary.hidden = document.body.dataset.autoShortcut !== 'breed' || !state;
        const names = parents.map((uid) => byUid.get(uid)?.name || '已保存亲代');
        summary.textContent = `亲代：${names.join('、') || '未配置'} · 练级 ${training.filter(Boolean).length}/4 · 蛋位 ${state?.eggs ?? 0}/${state?.cap ?? 0}`;
      }
      pickerError.hidden = !error;
      pickerError.textContent = error;
    }

    function paintRoster() {
      for (const field of fields) {
        const uid = draft[indexOf(field)], mon = byUid.get(uid), legacyLocked = locked(field);
        const label = mon ? nameOf(mon) : uid ? '已选精灵不可用' : legacyLocked ? '旧版不支持' : indexOf(field) === 0 ? '＋ 添加百变怪' : '＋ 添加';
        field.querySelector('[data-breed-name]').textContent = label;
        field.setAttribute('aria-label', `${field.dataset.breedLabel}：${label}`);
        field.dataset.empty = String(!uid);
        field.disabled = !state || sending || (legacyLocked && !uid);
      }
      const supports = state?.supports || [], ditto = state?.dittoSlot ? state.ditto : supports.find((mon) => mon.ditto);
      const others = state?.dittoSlot ? supports : supports.filter((mon) => !mon.ditto);
      supportHint.textContent = state?.dittoSlot ? ditto ? `专属位：${nameOf(ditto)}` : '百变怪专属位空置'
        : state?.parentLimit === 3 ? '旧版随亲代寄放' : ditto ? `驻场：${nameOf(ditto)}` : '专用辅助位';
      otherSupport.hidden = !others.length && !(state?.supportLimit > (state?.dittoSlot ? 0 : 1));
      supportName.textContent = others.length ? others.map(nameOf).join('、') : '辅助位空置';
      parentOrder.textContent = state?.parentLimit === 3 ? '1 → 2 → 3' : '1 → 2 → 3 → 4';
      paintStatus();
    }

    function paintChoice() {
      const confirmed = !!choices.selectedOptions[0] && !choices.selectedOptions[0].disabled;
      const mon = confirmed ? byUid.get(choices.value) : null;
      pick.disabled = sending || !active || !mon;
      clear.disabled = sending || !active || !draft[indexOf(active)];
      pickerNote.textContent = mon?.egg && active?.dataset.breedKind === 'parent' ? `通常产出：${mon.egg}` :
        choices.options.length ? '' : '没有符合条件的精灵';
    }

    function paintOptions() {
      if (!active || !dialog.open) return;
      const kind = active.dataset.breedKind, uid = draft[indexOf(active)];
      const query = search.value.trim().toLocaleLowerCase();
      const monLabel = (mon) => `${mon.fav ? '★ ' : ''}${nameOf(mon)} · Lv.${mon.level ?? '–'} · ${mon.reg || '未知地区'}${mon.dittoSlot ? ' · 专属位' : mon.support ? ' · 辅助位' : mon.daycare ? ' · 已寄放' : ''}${mon.team ? ' · 出战中' : ''}`;
      const counts = new Map();
      const eligible = locked(active) ? [] : mons.filter((mon) => kind === 'ditto' ? mon.ditto : !mon.ditto && (kind !== 'parent' || mon.egg));
      for (const mon of eligible) { const label = monLabel(mon); counts.set(label, (counts.get(label) || 0) + 1); }
      const visible = eligible.filter((mon) => (!shinyOnly.checked || mon.shiny || mon.uid === uid) &&
        (!query || `${mon.name} ${mon.reg}`.toLocaleLowerCase().includes(query)));
      choices.replaceChildren(...visible.map((mon) => {
        const label = monLabel(mon), option = new Option(counts.get(label) > 1 ? `${label} · ${mon.uid}` : label, mon.uid);
        option.disabled = !!mon.team;
        return option;
      }));
      choices.value = candidate;
      paintChoice();
    }

    function accept(result) {
      const switched = state?.who !== result.who;
      if (state && switched && dialog.open) dialog.close();
      state = result;
      speedOn.checked = result.speed?.on === true;
      if (document.activeElement !== speedFactor) speedFactor.value = String(result.speed?.factor || 10);
      if (switched || document.body.dataset.autoShortcut === 'breed') draft = fields.map((_, index) => result.ids[index] || '');
      if (result.mons) {
        mons = result.mons.slice().sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || a.name.localeCompare(b.name, 'zh-CN') || Number(b.shiny) - Number(a.shiny) || b.level - a.level);
        byUid = new Map(mons.map((mon) => [mon.uid, mon]));
        paintOptions();
      }
      paintRoster();
    }

    async function refresh() {
      if (rolling || sending || !card.open || card.closest('section').hidden) return;
      const current = generation;
      rolling = true;
      try {
        let result = await send('mega-auto-breed', { action: state ? 'state' : 'options' });
        if (result?.who && state && state.who !== result.who) result = await send('mega-auto-breed', { action: 'options' });
        if (current !== generation) return;
        if (result?.who) accept(result);
        else if (!state) { status.textContent = result?.error || '等待游戏存档载入'; }
      } finally { rolling = false; }
    }

    async function command(action) {
      if (sending) return;
      generation++;
      sending = true;
      error = '';
      paintRoster();
      paintChoice();
      try {
        // 快捷入口启动时让游戏侧直接读取已保存名单，避免旧面板草稿覆盖配置。
        const shortcut = document.body.dataset.autoShortcut === 'breed';
        const result = await send('mega-auto-breed', { action, ...(!shortcut && { ids: draft }), profile: state?.who });
        if (result?.who) accept(result);
        else error = result?.error || '游戏页未响应，请重试';
      } finally { sending = false; paintRoster(); paintChoice(); }
    }

    async function saveSpeed() {
      if (sending || !state) return;
      if (!speedFactor.checkValidity()) { speedFactor.reportValidity(); return; }
      generation++;
      sending = true;
      error = '';
      const speed = { on: speedOn.checked, factor: Number(speedFactor.value) };
      paintStatus();
      try {
        const result = await send('mega-auto-breed', { action: 'speed', speed, profile: state.who });
        if (result?.who) accept(result);
        else error = result?.error || '培育加速保存失败，请重试';
      } finally { sending = false; paintStatus(); }
    }
    speedOn.addEventListener('change', () => void saveSpeed());
    speedFactor.addEventListener('change', () => void saveSpeed());
    speedFactor.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); speedFactor.blur(); }
    });

    fields.forEach((field) => field.addEventListener('click', () => {
      active = field;
      candidate = draft[indexOf(field)];
      search.value = '';
      dialog.querySelector('[data-breed-picker-title]').textContent = `选择${field.dataset.breedLabel}`;
      error = '';
      dialog.showModal();
      paintOptions();
      void command('options');
    }));
    function setPick(uid) {
      draft[indexOf(active)] = uid;
      error = '';
      dialog.close();
      paintRoster();
    }
    dialog.addEventListener('close', () => { if (!dialog.open) active = null; });
    dialog.querySelector('[data-breed-cancel]').addEventListener('click', () => dialog.close());
    choices.addEventListener('change', () => { candidate = choices.value; paintChoice(); });
    choices.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !pick.disabled) { event.preventDefault(); setPick(choices.value); } });
    pick.addEventListener('click', () => { if (!pick.disabled) setPick(choices.value); });
    clear.addEventListener('click', () => { if (!clear.disabled) setPick(''); });
    search.addEventListener('input', paintOptions);
    shinyOnly.addEventListener('change', paintOptions);
    search.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.preventDefault(); });
    card.addEventListener('toggle', () => void refresh());
    window.addEventListener('pcg-auto-shortcut-change', () => void refresh());
    form.addEventListener('submit', (event) => { event.preventDefault(); if (!buttons.start.disabled) void command('start'); });
    for (const action of ['stop', 'save', 'options']) buttons[action].addEventListener('click', () => void command(action));
    return refresh;
  }

  function setup(send) {
    const refreshBreed = setupAutoBreed(send);
    const dock = document.getElementById('egg-predict-dock-toggle');
    const previews = [...document.querySelectorAll('.egg-option-preview')];
    const dockStatus = document.getElementById('egg-dock-status');
    let dockVisible = false;
    const details = document.getElementById('egg-predict-details');
    let lastHtml = null;
    let reading = false;
    let generation = 0;

    async function refreshDock() {
      if (reading || !dockVisible || !details.open || details.closest('section').hidden) return;
      reading = true;
      const current = generation;
      try {
        const result = await send('mega-egg-dock');
        if (!dockVisible || generation !== current) return;
        const html = result?.html || '';
        if (html && html === lastHtml) return;
        lastHtml = html;
        if (!html) {
          dockStatus.textContent = '等待游戏存档载入';
          dockStatus.hidden = false;
          return;
        }
        const body = new DOMParser().parseFromString(html, 'text/html').body;
        const allowed = new Set(['DIV', 'SPAN', 'B', 'STRONG', 'SMALL', 'BR']);
        function copy(source) {
          if (source.nodeType === Node.TEXT_NODE) return document.createTextNode(source.textContent);
          if (!allowed.has(source.tagName)) return document.createDocumentFragment();
          const node = document.createElement(source.tagName);
          node.className = source.className;
          if (source.title) node.title = source.title;
          node.append(...Array.from(source.childNodes, copy));
          return node;
        }
        dockStatus.hidden = true;
        previews.forEach((preview, index) => {
          const column = body.children[index];
          const shown = column?.classList.contains('segg-col') && colToggles[index].checked;
          const scrollTop = preview.scrollTop;
          const content = shown ? [...column.children].filter(node => !node.classList.contains('segg-pill')) : [];
          preview.replaceChildren(...content.map(copy));
          preview.hidden = !shown;
          if (shown) preview.scrollTop = scrollTop;
        });
      } finally {
        reading = false;
      }
    }

    dock.addEventListener('change', () => {
      void chrome.storage.local.set({[DOCK_KEY]:dock.checked});
    });
    details.addEventListener('toggle', () => void refreshDock());

    const toggle = document.getElementById('egg-predict-toggle');
    const subWrap = document.getElementById('egg-predict-sub');
    const colToggles = [...document.querySelectorAll('[data-egg-col]')];

    function render(on, cols, docked = false) {
      dock.checked = docked;
      const showDock = !!on && docked;
      if (dockVisible !== showDock) {
        generation++;
        lastHtml = null;
        dockVisible = showDock;
        dockStatus.hidden = true;
        if (!showDock) {
          for (const preview of previews) {
            preview.hidden = true;
            preview.replaceChildren();
          }
        }
      }
      if (toggle) toggle.checked = !!on;
      if (subWrap) subWrap.hidden = !on;
      const map = cols && typeof cols === 'object' ? cols : {};
      colToggles.forEach((el, index) => {
        el.checked = map[el.dataset.eggCol] !== false;
        previews[index].hidden = !dockVisible || !el.checked || !previews[index].firstElementChild;
      });
      void refreshDock();
    }

    function readColsFromDom() {
      const out = {};
      for (const el of colToggles) out[el.dataset.eggCol] = !!el.checked;
      return out;
    }

    async function refresh() {
      void refreshBreed();
      try {
        const data = await chrome.storage.local.get([KEY, COLS_KEY, DOCK_KEY]);
        render(data?.[KEY] === true, data?.[COLS_KEY], data?.[DOCK_KEY] === true);
      } catch {
        render(false, null);
      }
    }

    if (toggle) {
      toggle.addEventListener('change', async () => {
        const on = toggle.checked;
        render(on, readColsFromDom(), dock.checked);
        try {
          await chrome.storage.local.set({ [KEY]: on });
        } catch {}
      });
    }

    for (const el of colToggles) {
      el.addEventListener('change', async () => {
        const cols = readColsFromDom();
        try {
          await chrome.storage.local.set({ [COLS_KEY]: cols });
        } catch {}
      });
    }

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || (!changes[KEY] && !changes[COLS_KEY] && !changes[DOCK_KEY])) return;
      void refresh();
    });

    void refresh();
    return { refresh, refreshDock, refreshBreed };
  }

  window.SpiderEggPanel = { setup };
})();

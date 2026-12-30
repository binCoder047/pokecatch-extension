(() => {
  'use strict';

  const KEY = 'spiderEggPredictEnabled';
  const COLS_KEY = 'spiderEggPredictCols';

  const DOCK_KEY = 'spiderEggPredictDocked';

  function setupAutoBreed(send) {
    const card = document.getElementById('auto-breed');
    const form = card.querySelector('form');
    const fields = [...card.querySelectorAll('[data-breed-slot]')].sort((a, b) => +a.dataset.breedSlot - +b.dataset.breedSlot);
    const search = card.querySelector('[data-breed-search]');
    const previews = [...card.querySelectorAll('[data-breed-preview]')];
    const parentSlots = new Set(previews.map((preview) => +preview.dataset.breedPreview));
    const status = card.querySelector('[data-breed-status]');
    const buttons = Object.fromEntries([...card.querySelectorAll('[data-breed-action]')].map((el) => [el.dataset.breedAction, el]));
    let state = null, mons = [], draft = fields.map(() => ''), rolling = false, sending = false, generation = 0, error = '';

    function paintStatus() {
      const parents = [...parentSlots].map((index) => draft[index]).filter(Boolean);
      const training = draft.slice(2, 6);
      buttons.start.disabled = sending || !state || state.running || state.busy || state.cap < 4 || state.slots < 4 ||
        !draft[0] || !parents.length || training.some((uid) => !uid);
      buttons.stop.disabled = sending || !state?.running;
      buttons.save.disabled = sending || !state;
      buttons.options.disabled = sending;
      const text = error || state?.message || '等待游戏存档载入';
      if (status.textContent !== text) status.textContent = text;
    }

    function paintPreview() {
      for (const preview of previews) {
        const parent = mons.find((m) => m.uid === draft[+preview.dataset.breedPreview]);
        preview.hidden = !parent?.egg;
        preview.textContent = parent?.egg ? `通常产出：${parent.egg}` : '';
      }
    }

    function paintOptions() {
      const query = search.value.trim().toLocaleLowerCase();
      const monLabel = (mon) => `${mon.shiny ? '✦ ' : ''}${mon.name} · Lv.${mon.level ?? '–'} · ${mon.reg || '未知地区'}${mon.daycare ? ' · 已寄放' : ''}${mon.team ? ' · 出战中' : ''}`;
      const counts = new Map();
      for (const mon of mons) {
        const label = monLabel(mon);
        counts.set(label, (counts.get(label) || 0) + 1);
      }
      fields.forEach((field, index) => {
        const choices = mons.filter((m) => index === 0 ? m.ditto : !m.ditto && (!parentSlots.has(index) || m.egg));
        const options = [new Option('请选择', '')];
        for (const mon of choices) {
          if (mon.uid !== draft[index] && query && !`${mon.name} ${mon.reg}`.toLocaleLowerCase().includes(query)) continue;
          const label = monLabel(mon);
          const option = new Option(counts.get(label) > 1 ? `${label} · ${mon.uid}` : label, mon.uid);
          option.disabled = !!mon.team;
          options.push(option);
        }
        if (draft[index] && !options.some((option) => option.value === draft[index])) {
          options.push(new Option('已选精灵当前不可用', draft[index]));
        }
        field.replaceChildren(...options);
        field.value = draft[index];
      });
      paintPreview();
      paintStatus();
    }

    function accept(result) {
      const switched = state?.who !== result.who;
      state = result;
      if (switched) draft = fields.map((_, index) => result.ids[index] || '');
      if (result.mons) {
        mons = result.mons.slice().sort((a, b) => a.name.localeCompare(b.name, 'zh-CN') || Number(b.shiny) - Number(a.shiny) || b.level - a.level);
        paintOptions();
      } else paintStatus();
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
      paintStatus();
      try {
        const result = await send('mega-auto-breed', { action, ids: draft, profile: state?.who });
        if (result?.who) accept(result);
        else error = result?.error || '游戏页未响应，请重试';
      } finally { sending = false; paintStatus(); }
    }

    fields.forEach((field, index) => field.addEventListener('change', () => {
      draft[index] = field.value;
      error = '';
      paintPreview();
      paintStatus();
    }));
    search.addEventListener('input', paintOptions);
    search.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.preventDefault(); });
    card.addEventListener('toggle', () => void refresh());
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

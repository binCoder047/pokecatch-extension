(() => {
  'use strict';

  // ===== 配置区：所有可能因游戏更新而变动的点集中在这里 =====
  const CONFIG = {
    // 游戏内部命名空间的特征键：用于从 Proxy/freeze 钩子里认出 NS 对象
    NS_MARK_KEYS: ['STORY', 'Adventure', 'Game', 'Underground'],
    // 本地存档在 localStorage 里的键名
    SAVE_KEY: 'gachamon-save-v1',
    // 恢复存档前自动保留的当前存档键名（用于手动回退）
    RESTORE_BACKUP_KEY: 'gachamon-save-v1.before-restore',
    // 轮询等待游戏存档就绪的最长时间（毫秒）
    READY_TIMEOUT: 30000,
    // 轮询间隔（毫秒）
    POLL_INTERVAL: 200,
    // 日志前缀
    TAG: '[PokeCatch+拆石]',
    // 悬浮球默认停靠位置（右下角）
    BUTTON_STYLE: {
      right: '16px',
      bottom: '16px',
      width: '40px',
      height: '40px',
      borderRadius: '50%',
    },
  };

  // ===== 轻量日志 =====
  const log = (msg, level = 'info') => {
    try {
      if (level === 'debug') return; // 默认关闭 debug
      const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
      fn(CONFIG.TAG, msg);
    } catch (_) { /* 忽略 */ }
  };

  // ===== 捕获游戏内部命名空间 NS =====
  // 原理：游戏会用 Object.freeze() 冻结其模块命名空间对象，并用 Proxy 包裹它。
  // 我们照抄官方插件的做法，在 Proxy 构造与 Object.freeze 两个点各挂一个钩子，
  // 一旦看到带特征键（STORY/Adventure/Game/Underground）的对象就把它记为 NS。
  let NS = null;

  const isNsLike = (o) =>
    !!o && typeof o === 'object' &&
    CONFIG.NS_MARK_KEYS.every((k) => k in o);

  // 钩子 1：Proxy 构造
  const NativeProxy = window.Proxy;
  if (typeof NativeProxy === 'function') {
    const watch = new NativeProxy(NativeProxy, {
      construct(target, args, newTarget) {
        const result = Reflect.construct(target, args, newTarget);
        try {
          const [backing, handler] = args || [];
          const src = document.currentScript && document.currentScript.src;
          if (
            !NS && src && /^https:\/\/pokecatch-online\.app\/bundle\/app\.[a-f0-9]+\.js$/.test(src) &&
            backing && Object.getPrototypeOf(backing) === null &&
            ['get', 'set', 'has', 'deleteProperty'].every((n) => typeof (handler || {})[n] === 'function')
          ) {
            NS = result;
            if (window.Proxy === watch) window.Proxy = NativeProxy;
          }
        } catch (_) {}
        return result;
      },
    });
    try { window.Proxy = watch; } catch (_) {}
  }

  // 钩子 2：Object.freeze
  const nativeFreeze = Object.freeze;
  try {
    const freezeHook = new Proxy(nativeFreeze, {
      apply(target, receiver, args) {
        const value = Reflect.apply(target, receiver, args);
        if (!NS && value && isNsLike(value)) {
          NS = value;
          try { if (Object.freeze === freezeHook) Object.freeze = nativeFreeze; } catch (_) {}
        }
        return value;
      },
    });
    Object.freeze = freezeHook;
  } catch (_) {}

  // ===== 读取游戏的辅助 =====
  const gameReady = () =>
    !!NS && !!NS.Game && !!NS.Game.S && Array.isArray(NS.Game.S.mons) &&
    !!NS.Mega && !!NS.Mega.byMega && typeof NS.Mega.unmega === 'function';

  // 名称（优先图鉴名，其次编号）
  const dexName = (id) => {
    try { return (NS.Game.DEX && NS.Game.DEX[id] && NS.Game.DEX[id].name) || ('#' + id); }
    catch (_) { return '#' + id; }
  };
  const baseOf = (id) => {
    try { return (NS.FORMS && typeof NS.FORMS.baseOf === 'function') ? NS.FORMS.baseOf(id) : null; }
    catch (_) { return null; }
  };

  // 游戏 unwhy 返回的固定原因文案（默认法语）映射为中文；未命中则原样返回
  const WHY_ZH = {
    "Cette Méga n'a pas de Méga-Gemme à reprendre.": '没有可返还的超级石（不是用超级石 Mega 进化的）',
    "Il est à la Pension.": '它在寄养所，先取回后再拆',
    "Il est en expédition au Souterrain.": '它正在地下远征，等它回来后再拆',
    "Il est dans un échange en cours.": '它正在交易中，交易结束后再拆',
  };
  const localizeWhy = (why) => {
    if (!why) return '';
    const raw = String(why).trim();
    return WHY_ZH[raw] || raw;
  };

  // 列出当前存档里所有「已 Mega」的宝可梦（拥有可返还的超级石）
  const listMega = () => {
    const mons = NS.Game.S.mons || [];
    const out = [];
    for (const mon of mons) {
      if (!mon || mon.id == null) continue;
      const gem = NS.Mega.byMega[mon.id];
      if (!gem) continue; // 不是 Mega 形态
      out.push({ mon, gem });
    }
    return out;
  };

  // ===== 悬浮球 + 面板 UI（Shadow DOM 隔离样式）=====
  let host = null, shadow = null, panelEl = null, listEl = null, fileInput = null;

  function buildUI() {
    host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483000;' +
      'right:' + CONFIG.BUTTON_STYLE.right + ';bottom:' + CONFIG.BUTTON_STYLE.bottom + ';';
    (document.body || document.documentElement).appendChild(host);

    shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      .btn {
        position: fixed; right: 16px; bottom: 16px;
        width: 40px; height: 40px; border-radius: 50%;
        background: #7c3aed; color: #fff; border: none; cursor: pointer;
        font-size: 14px; line-height: 40px; text-align: center;
        box-shadow: 0 2px 8px rgba(0,0,0,.35); user-select: none;
      }
      .btn:hover { background: #6d28d9; }
      .panel {
        position: fixed; right: 16px; bottom: 64px; width: 320px; max-height: 60vh;
        background: #1e1b2e; color: #e5e7eb; border: 1px solid #3730a3;
        border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.45);
        display: none; flex-direction: column; overflow: hidden;
        font-family: system-ui, -apple-system, "Microsoft YaHei UI", sans-serif;
        font-size: 13px;
      }
      .panel.open { display: flex; }
      .head { padding: 10px 12px; border-bottom: 1px solid #3730a3; font-weight: 600;
        display: flex; justify-content: space-between; align-items: center; }
      .close { cursor: pointer; color: #9ca3af; background: none; border: none; font-size: 16px; }
      .list { overflow-y: auto; padding: 8px; }
      .row { display: flex; align-items: center; justify-content: space-between;
        gap: 8px; padding: 8px; border-radius: 6px; }
      .row:nth-child(odd) { background: rgba(255,255,255,.04); }
      .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .shiny { color: #fbbf24; }
      .sub { color: #9ca3af; font-size: 11px; }
      .why { color: #f59e0b; font-size: 11px; white-space: normal; margin-top: 2px; }
      .act { background: #7c3aed; color: #fff; border: none; border-radius: 6px;
        padding: 5px 10px; cursor: pointer; font-size: 12px; }
      .act:disabled { background: #4b5563; cursor: not-allowed; }
      .act.go { background: #dc2626; }
      .empty { color: #9ca3af; padding: 12px; text-align: center; }
      .tools { display: flex; gap: 6px; padding: 8px 8px 0; }
      .tool { flex: 1; background: #1f2937; color: #e5e7eb; border: 1px solid #374151;
        border-radius: 6px; padding: 6px 0; cursor: pointer; font-size: 12px; }
      .tool:hover { background: #374151; }
    `;
    shadow.appendChild(style);

    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.textContent = '⚙';
    btn.title = '拆超级石';
    btn.addEventListener('click', () => {
      panelEl.classList.toggle('open');
      if (panelEl.classList.contains('open')) renderList();
    });
    shadow.appendChild(btn);

    panelEl = document.createElement('div');
    panelEl.className = 'panel';
    panelEl.innerHTML = `
      <div class="head"><span>拆超级石（Mega 还原）</span><button class="close" title="关闭">×</button></div>
      <div class="tools">
        <button class="tool" data-tool="backup">⬇ 备份存档</button>
        <button class="tool" data-tool="restore">⬆ 恢复存档</button>
      </div>
      <div class="list"></div>
    `;
    panelEl.querySelector('.close').addEventListener('click', () => panelEl.classList.remove('open'));
    panelEl.querySelector('[data-tool="backup"]').addEventListener('click', backupSave);
    panelEl.querySelector('[data-tool="restore"]').addEventListener('click', () => fileInput && fileInput.click());
    shadow.appendChild(panelEl);
    listEl = panelEl.querySelector('.list');

    // 隐藏的文件选择框，用于恢复存档
    fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.style.display = 'none';
    fileInput.addEventListener('change', () => {
      const f = fileInput.files && fileInput.files[0];
      if (f) restoreSave(f);
      fileInput.value = '';
    });
    shadow.appendChild(fileInput);
  }

  function renderList() {
    const items = listMega();
    listEl.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '当前存档没有可拆下的 Mega 宝可梦。';
      listEl.appendChild(empty);
      return;
    }
    for (const { mon } of items) {
      const baseId = baseOf(mon.id);
      let why = null;
      try {
        if (typeof NS.Mega.unwhy === 'function') why = localizeWhy(NS.Mega.unwhy(mon));
      } catch (_) {}

      const row = document.createElement('div');
      row.className = 'row';

      const nm = document.createElement('div');
      nm.className = 'nm';
      const nameSpan = document.createElement('span');
      nameSpan.className = mon.shiny ? 'shiny' : '';
      nameSpan.textContent = (mon.shiny ? '✦ ' : '') + dexName(mon.id);
      const sub = document.createElement('div');
      sub.className = 'sub';
      sub.textContent = 'Lv.' + (mon.level ?? '?') + (mon.rank ? ' · 等阶' + mon.rank : '') +
        (baseId ? ' · 还原为 ' + dexName(baseId) : '');
      nm.appendChild(nameSpan);
      nm.appendChild(sub);
      if (why) {
        const whyEl = document.createElement('div');
        whyEl.className = 'why';
        whyEl.textContent = '不可拆：' + why;
        nm.appendChild(whyEl);
      }

      const act = document.createElement('button');
      act.className = 'act';
      if (why) {
        act.textContent = '不可拆';
        act.disabled = true;
        act.title = why;
      } else {
        act.textContent = '拆下';
        act.addEventListener('click', () => doUnmega(mon, act));
      }

      row.appendChild(nm);
      row.appendChild(act);
      listEl.appendChild(row);
    }
  }

  // 二次确认后执行还原
  function doUnmega(mon, btn) {
    if (typeof NS.Mega?.unmega !== 'function') {
      window.alert('游戏版本已变化：未找到拆超级石接口（NS.Mega.unmega），请等待插件更新。');
      return;
    }
    const baseId = baseOf(mon.id);
    const name = dexName(mon.id);
    const target = baseId ? dexName(baseId) : '普通形态';
    if (!window.confirm('确定要拆下 ' + name + ' 的超级石吗？\n它会变回「' + target + '」，超级石返还到「收藏 › 超级石」。')) {
      return;
    }
    btn.disabled = true;
    btn.textContent = '处理中…';
    try {
      const res = NS.Mega.unmega(mon.uid);
      if (res && res.to != null) {
        log('已还原：' + name + ' → ' + dexName(res.to) + '，返还超级石：' + res.gem);
        btn.textContent = '已拆下';
        btn.className = 'act';
        // 触发游戏自身界面刷新，让队伍/收藏等界面同步显示还原后的形态
        try { NS.App?.refresh?.(); } catch (_) {}
        setTimeout(renderList, 400);
      } else {
        // 拆不下时，尝试读取游戏给出的原因
        let why = '无法拆下（未知原因）';
        try {
          if (typeof NS.Mega.unwhy === 'function') {
            const r = NS.Mega.unwhy(mon);
            if (typeof r === 'string' && r) why = localizeWhy(r);
          }
        } catch (_) {}
        log(why, 'warn');
        btn.textContent = '失败';
        btn.className = 'act go';
        window.alert(why);
        setTimeout(() => { btn.textContent = '拆下'; btn.className = 'act'; }, 1200);
      }
    } catch (e) {
      log('还原出错：' + (e && e.message ? e.message : e), 'error');
      btn.textContent = '出错';
      window.alert('还原出错：' + (e && e.message ? e.message : e));
      setTimeout(() => { btn.textContent = '拆下'; btn.className = 'act'; }, 1500);
    }
  }

  // ===== 存档备份 / 恢复 =====
  function backupSave() {
    try {
      // 先让游戏把内存里的最新进度落盘，避免导出滞后的 localStorage 快照
      try { NS.Game?.save?.(); } catch (_) {}
      const raw = localStorage.getItem(CONFIG.SAVE_KEY);
      if (!raw) {
        window.alert('没有找到本地存档（' + CONFIG.SAVE_KEY + '）。\n请先进入游戏，让存档写入本地。');
        return;
      }
      try {
        JSON.parse(raw);
      } catch (_) {
        if (!window.confirm('本地存档内容不是合法 JSON（可能已损坏），仍要按原样导出吗？')) return;
      }
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const stamp = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        '_' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + '-' + pad(d.getSeconds());
      a.href = url;
      a.download = 'pokecatch-存档-' + stamp + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      log('已导出存档备份（' + CONFIG.SAVE_KEY + '）。');
    } catch (e) {
      log('备份失败：' + (e && e.message ? e.message : e), 'error');
      window.alert('备份失败：' + (e && e.message ? e.message : e));
    }
  }

  function restoreSave(file) {
    if (!file) return;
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
        if (!window.confirm('确定用这个备份覆盖当前存档吗？\n当前进度会被替换，并自动保留一份到本地键「' + CONFIG.RESTORE_BACKUP_KEY + '」。\n建议再点「备份存档」留一份文件，并确保只开了一个游戏标签页。' + cloudHint)) return;
        // 覆盖前自动保留当前存档，便于手动回退
        try {
          const prev = localStorage.getItem(CONFIG.SAVE_KEY);
          if (prev) localStorage.setItem(CONFIG.RESTORE_BACKUP_KEY, prev);
        } catch (_) {}
        localStorage.setItem(CONFIG.SAVE_KEY, text);
        // 关键：停掉游戏的保存逻辑，否则 location.reload() 触发的 beforeunload 会把内存里的旧存档写回并覆盖刚导入的存档
        try { NS.Game?.stopSaving?.(); NS.Game?.holdSave?.(true); } catch (_) {}
        log('已恢复存档，即将刷新页面。');
        location.reload();
      } catch (e2) {
        window.alert('恢复失败（文件可能不是有效的存档）：' + (e2 && e2.message ? e2.message : e2));
      }
    };
    reader.onerror = () => window.alert('读取文件失败。');
    reader.readAsText(file);
  }

  // ===== 启动：等 NS 与存档就绪后挂载 UI =====
  function start() {
    const t0 = Date.now();
    const timer = setInterval(() => {
      if (gameReady()) {
        clearInterval(timer);
        try { buildUI(); } catch (e) { log('UI 挂载失败：' + (e && e.message), 'error'); }
        log('就绪，已挂载「拆超级石」悬浮球。');
      } else if (Date.now() - t0 > CONFIG.READY_TIMEOUT) {
        clearInterval(timer);
        log('等待游戏就绪超时，本脚本未挂载（不会影响游戏本身）。', 'warn');
      }
    }, CONFIG.POLL_INTERVAL);
  }

  start();
})();

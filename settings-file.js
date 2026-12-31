// 设置导出成一个文件，再从文件导入：换设备、重装插件或留备份时用。
// 只带选项，不带存档、运行记录、登录信息和账号数据。导入的文件当成外来内容：只认下面列出的名字，逐个核对类型、去掉危险字符
(() => {
  'use strict';

  const MARK = 'pcg-settings', FORMAT = 1, BEFORE = 'pcgSettingsBeforeV1';

  // 来源：不带前缀的在 chrome.storage.local；# 在扩展面板页 localStorage；@ 在游戏页 localStorage（经 farm.js 的 mega-prefs 读写）
  // 类型：p 开关、数字、文字（localStorage 里只收字符串）；a 名单；o 一组设置（localStorage 里存 JSON）
  const GROUPS = [
    ['外观与侧边栏', `a:spiderRailOrderV1 a:spiderRailHiddenV1 p:megaFloatingLocked p:spiderSideBtnName p:spiderSideBtnScale o:spiderFilterFolds
      p:spiderMegaTeamScale p:spiderMegaPcScale p:spiderMegaAllyScale p:spiderMegaEnemyScale p:spiderMegaBoxScale p:spiderMegaBattleScale`],
    ['页面优化', `p:spiderPcFilterEnabled p:spiderPenFilterEnabled p:spiderPenXpEtaPerVisitEnabled o:spiderPcFilterItems o:spiderPenFilterItems
      p:spiderPcFilter p:spiderPenFilter p:spiderBattleOptEnabled p:spiderBerryEffectEnabled p:spiderSkipHealFxEnabled p:spiderSkipGeodeFxEnabled
      p:spiderSkipRankFxEnabled p:spiderSkipHatchFxEnabled p:spiderFamilyCaughtEnabled p:spiderPcStatTagsEnabled p:spiderFamilyJumpEnabled
      o:spiderBerryKeepV1 p:pcgBattleFastEnabled p:pcgBattleFastIdleSecs`],
    ['交换', `p:spiderTradeFilterEnabled p:spiderTradeRegionEnabled p:spiderTradeFavEnabled p:spiderTradeHeatEnabled p:spiderTradeUncollectedEnabled
      p:spiderTradeFirstStageEnabled p:spiderTradeVerdictEnabled p:spiderTradeMarketEnabled p:spiderTradeKeepEnabled p:spiderTradeRegion
      #p:spiderTradeHeatMode #p:spiderTradeHeatView #p:spiderTradeHeatScope #o:spiderTradeHeatFilters`],
    ['Mega 石刷取', 'a:megaBatchTargets o:megaQueueSort p:megaAutoConfirmReward p:megaAutoOptimizeRaid p:megaAutoEatBerry p:megaCompactView'],
    ['战斗与扫荡', `a:spiderEliteExclusions p:spiderEliteSweepCatchNormal
      p:spiderEliteSweepCatchShiny a:spiderEliteSweepLegends a:spiderEliteSweepLeagues p:spiderEliteActiveMode p:spiderEliteSweepRate
      p:spiderEliteAutoBan p:spiderEliteSkipGem a:spiderDailyTasks a:spiderDailyOrder`],
    ['异色与孵蛋', `p:spiderEggPredictEnabled o:spiderEggPredictCols p:spiderEggPredictDocked p:spiderRoadPredictEnabled o:spiderRoadCustomSort
      @p:pcgFriendSortMode`],
    ['地下通道', 'p:spiderMineReturnEta #o:pcgMinePanelStateV2 @o:cc-mineScoreCfg'],
    ['培育与背包', `p:spiderPokeblockAutoSelect p:spiderSellKeep10 #p:spiderCandyMode #p:spiderCandyPref #p:spiderCandyRareXp #p:spiderCandyRankedOnly
      #p:spiderCandyShinyOnly #p:spiderCandyLegendOnly @p:pcgPenAutoFeedOn @p:pcgPenFeedTarget @p:pcgCandyQuickTarget @p:pcgCandyQuickXp`],
    ['总计划与保活', 'p:spiderRefreshResume p:spiderKeepTabAlive p:spiderKeepSystemAwake p:spiderAutoTitleContinue p:spiderAutoSaveBackup'],
  ].map(([name, list]) => ({ name, items: list.trim().split(/\s+/).map(token => {
    let src = 'storage';
    if (token[0] === '#') { src = 'panel'; token = token.slice(1); }
    else if (token[0] === '@') { src = 'page'; token = token.slice(1); }
    const at = token.indexOf(':');
    return { kind: token.slice(0, at), key: token.slice(at + 1), src };
  }) }));

  const ITEMS = GROUPS.flatMap(group => group.items);
  const PAGE_KEYS = ITEMS.filter(item => item.src === 'page').map(item => item.key);

  // 面板 localStorage 里这一个整包状态只带公共设置，账号/界面/运行字段留在本机
  const MINE_STATE_FIELDS = ['planMode', 'excludedThemes', 'autoSkip', 'scanDepth', 'searchTrips', 'lootDepth'];
  const PICK = {
    pcgMinePanelStateV2: value => Object.fromEntries(MINE_STATE_FIELDS.filter(key => key in value).map(key => [key, value[key]])),
    spiderBerryKeepV1: value => ({
      on: value.on === true,
      keys: Array.isArray(value.keys) ? value.keys.filter(key => typeof key === 'string').slice(0, 200) : [],
      keep: Number.isFinite(Number(value.keep)) ? Math.min(9999, Math.max(0, Math.floor(Number(value.keep)))) : 5,
      note: typeof value.note === 'string' ? value.note.slice(0, 200) : '',
    }),
  };
  const MERGE = {
    pcgMinePanelStateV2: (now, value) => ({ ...(isPlain(now) ? now : {}), ...value }),
  };
  // 会自己跑、会花东西的，导入后一律先关着，由玩家自己打开
  const REST = {
    pcgBattleFastEnabled: { name: '战斗加速', on: value => value === true, off: false },
    pcgPenAutoFeedOn: { name: '培育屋自动喂果', on: value => value === '1' || value === 1 || value === true, off: '0' },
    spiderBerryKeepV1: { name: '树果保持', on: value => !!value && typeof value === 'object' && value.on === true,
      off: value => ({ ...(value && typeof value === 'object' ? value : {}), on: false, note: '' }) },
  };

  const isPlain = value => !!value && typeof value === 'object' && !Array.isArray(value);
  const fits = (kind, value, src = 'storage') => {
    if (kind === 'p') return src === 'storage' ? ['string', 'number', 'boolean'].includes(typeof value) : typeof value === 'string';
    return kind === 'a' ? Array.isArray(value) : kind === 'o' ? isPlain(value) : false;
  };
  // 去掉能拼成网页代码的字符，太深太长的不要
  function scrub(value, depth = 0) {
    if (typeof value === 'string') return value.replace(/[<>"`\u0000-\u001f]/g, '').slice(0, 2000);
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (typeof value === 'boolean' || value === null) return value;
    if (depth > 7) return null;
    if (Array.isArray(value)) return value.slice(0, 3000).map(item => scrub(item, depth + 1));
    if (isPlain(value)) return Object.fromEntries(Object.entries(value).slice(0, 3000)
      .filter(([key]) => !['__proto__', 'constructor', 'prototype'].includes(key))
      .map(([key, item]) => [scrub(key), scrub(item, depth + 1)]));
    return null;
  }
  const parse = text => { try { return JSON.parse(text); } catch { return undefined; } };

  // 导出：没改过的也记下名字（plain），导入时一起改回默认，两边才会一模一样
  async function build(send) {
    const stored = await chrome.storage.local.get(ITEMS.filter(item => item.src === 'storage').map(item => item.key));
    const local = {};
    for (const item of ITEMS) {
      if (item.src !== 'panel') continue;
      try { local[item.key] = localStorage.getItem(item.key); } catch { local[item.key] = undefined; }
    }
    let page = null, missed = [];
    if (PAGE_KEYS.length) {
      let reply = null;
      try { reply = await send('mega-prefs', { op: 'read' }); } catch {}
      if (reply && isPlain(reply.items)) page = reply.items;
      else missed = PAGE_KEYS.slice();
    }
    const set = {}, plain = [];
    for (const item of ITEMS) {
      const { key, kind, src } = item;
      if (src === 'page' && !page) continue;
      let value;
      if (src === 'storage') value = stored[key];
      else {
        const raw = src === 'page' ? page[key] : local[key];
        if (raw === undefined || raw === null) value = undefined;
        else if (kind === 'o') { try { value = JSON.parse(raw); } catch { value = undefined; } }
        else value = raw;
      }
      if (value === undefined || value === null || !fits(kind, value, src)) { plain.push(key); continue; }
      if (PICK[key]) value = PICK[key](value);
      if (!fits(kind, value, src)) { plain.push(key); continue; }
      if (isPlain(value) && 'account' in value) { const { account, ...rest } = value; value = rest; }
      set[key] = value;
    }
    const manifest = chrome.runtime.getManifest();
    return { data: { kind: MARK, format: FORMAT, version: manifest.version_name || manifest.version, at: Date.now(), set, plain }, missed };
  }

  function read(text) {
    if (typeof text !== 'string' || !text.trim()) return { error: '文件是空的。' };
    if (text.length > 4e6) return { error: '文件太大，不是设置文件。' };
    const data = parse(text.trim().replace(/^\ufeff/, ''));
    if (!isPlain(data) || data.kind !== MARK || !isPlain(data.set)) return { error: '这不是「导出设置」存下来的文件。' };
    if (data.format !== FORMAT) return { error: '这份设置是更新版本导出的，请先更新插件。' };
    const set = {}, plain = new Set(), bad = [];
    if (Array.isArray(data.plain)) for (const key of data.plain) if (typeof key === 'string') plain.add(key);
    for (const item of ITEMS) {
      if (!Object.hasOwn(data.set, item.key)) continue;
      const raw = data.set[item.key];
      if (!fits(item.kind, raw, item.src)) { bad.push(item.key); continue; }
      const value = scrub(raw);
      if (!fits(item.kind, value, item.src)) { bad.push(item.key); continue; }
      if (PICK[item.key]) {
        const picked = PICK[item.key](value);
        if (!fits(item.kind, picked, item.src)) { bad.push(item.key); continue; }
        set[item.key] = picked;
      } else set[item.key] = value;
    }
    const groups = GROUPS.map(({ name, items }) => ({
      name,
      n: items.filter(({ key }) => key in set).length,
      all: items.filter(({ key }) => key in set || plain.has(key)).length,
    })).filter(group => group.all);
    return { set, plain, bad, groups, at: Number(data.at) || 0, version: String(data.version || '').replace(/[^\w.一-龥 -]/g, '').slice(0, 30) };
  }

  async function apply(send, file, names) {
    const put = {}, drop = [], pageItems = {}, rested = [];
    let n = 0;
    for (const group of GROUPS) {
      if (!names.includes(group.name)) continue;
      for (const { key, kind, src } of group.items) {
        const has = Object.hasOwn(file.set, key);
        if (!has && !file.plain.has(key)) continue;
        if (PICK[key] && !has) continue; // 公共字段没带时不动整包，免得把账号字段清掉
        let value = has ? file.set[key] : null;
        if (has) {
          const rest = REST[key];
          if (rest && rest.on(value)) { rested.push(rest.name); value = typeof rest.off === 'function' ? rest.off(value) : rest.off; }
        }
        if (src === 'storage') {
          if (has) put[key] = value; else drop.push(key);
        } else if (src === 'panel') {
          if (!has) { try { localStorage.removeItem(key); } catch {} continue; }
          let text;
          if (kind === 'o') {
            if (MERGE[key]) {
              let now = null;
              try { now = JSON.parse(localStorage.getItem(key) || 'null'); } catch {}
              value = MERGE[key](now, value);
            }
            text = JSON.stringify(value);
          } else text = String(value);
          try { localStorage.setItem(key, text); } catch {}
        } else if (has) {
          pageItems[key] = kind === 'o' ? JSON.stringify(value) : String(value);
        } else pageItems[key] = null;
        if (has) n++;
      }
    }
    if (Object.keys(put).length) await chrome.storage.local.set(put);
    if (drop.length) await chrome.storage.local.remove(drop);
    let pageLost = false;
    if (Object.keys(pageItems).length) {
      let reply = null;
      try { reply = await send('mega-prefs', { op: 'write', items: pageItems }); } catch {}
      if (!reply || reply.ok !== true) pageLost = true;
    }
    return { n, rested, pageLost };
  }

  function save(text, name) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const area = document.createElement('textarea');
    area.value = text;
    area.style.cssText = 'position:fixed;inset:0;opacity:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    area.remove();
    return ok;
  }

  function setup(send) {
    const byId = id => document.getElementById(id);
    const status = byId('prefs-status'), card = byId('prefs-card'), picker = byId('prefs-file'), undo = byId('prefs-undo'), reload = byId('prefs-reload');
    if (!status || !card || !picker || !undo || !reload) return { refresh() {} };
    const pad = value => String(value).padStart(2, '0');
    const when = at => { const d = new Date(at); return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
    let file = null, off = new Set();
    const say = (text, tone = '') => { status.textContent = text; status.dataset.tone = tone; };
    const showUndo = async () => {
      let saved = null;
      try { saved = (await chrome.storage.local.get(BEFORE))[BEFORE]; } catch {}
      undo.hidden = !saved;
    };
    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    };
    const button = (text, className, click) => {
      const node = make('button', className, text);
      node.type = 'button';
      node.onclick = click;
      return node;
    };

    async function exportAll(toText) {
      say('正在整理设置…');
      try {
        const { data, missed } = await build(send), text = JSON.stringify(data), d = new Date();
        const name = `pokecatch设置-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
        const count = Object.keys(data.set).length;
        const lost = missed.length ? '游戏页没有回应，游戏页面里的几项设置没带上，请进入游戏后再导出一次。' : '';
        if (toText) say((await copy(text) ? `已复制 ${count} 项设置。到另一台设备的这里点「粘贴设置」。` : '复制失败，请用「导出设置」。') + lost, missed.length ? 'warn' : 'ok');
        else { save(text, name); say(`已导出 ${count} 项，文件名「${name}」。没看到文件时，点「复制成文字」。` + lost, missed.length ? 'warn' : 'ok'); }
      } catch (error) { say('导出失败：' + String(error?.message || error), 'warn'); }
    }
    function close() { file = null; card.hidden = true; card.replaceChildren(); picker.value = ''; }
    function open(text) {
      const found = read(text);
      if (found.error) { close(); say(found.error, 'warn'); return; }
      if (!found.groups.length) { close(); say('文件里没有可导入的设置。', 'warn'); return; }
      file = found;
      off = new Set();
      say('');
      const chips = make('div', 'prefs-chips');
      const go = button('', 'primary', () => void run());
      const draw = () => {
        const on = file.groups.filter(group => !off.has(group.name));
        go.disabled = !on.length;
        go.textContent = on.length === file.groups.length ? '全部导入' : `导入选中的 ${on.length} 类`;
      };
      chips.append(...file.groups.map(group => {
        const chip = button(group.name + ' ' + group.n, 'prefs-chip', () => {
          if (!off.delete(group.name)) off.add(group.name);
          chip.setAttribute('aria-pressed', String(!off.has(group.name)));
          draw();
        });
        chip.setAttribute('aria-pressed', 'true');
        chip.title = group.n ? `改过的 ${group.n} 项，其余 ${group.all - group.n} 项恢复默认` : '都是默认设置，导入后恢复默认';
        return chip;
      }));
      const line = make('div', 'prefs-line');
      line.append(go, button('取消', '', () => { close(); say(''); }));
      card.replaceChildren(
        make('p', '', (file.at ? when(file.at) + ' ' : '') + (file.version ? `从 v${file.version.replace(/^v/, '')} ` : '从别处 ') + '导出，点灭不想导入的分类：'),
        chips,
        make('p', 'quiet', '现在的设置会被换掉，换之前自动留一份，可以退回。培育屋自动喂果等自动任务导入后是关着的，要用时您自己打开。'),
        line
      );
      card.hidden = false;
      draw();
    }
    async function run() {
      if (!file) return;
      const names = file.groups.map(group => group.name).filter(name => !off.has(name)), chosen = file;
      card.querySelectorAll('button').forEach(node => { node.disabled = true; });
      try {
        say('正在导入设置…');
        const { data } = await build(send);
        await chrome.storage.local.set({ [BEFORE]: JSON.stringify(data) });
        await finish(chosen, names);
      } catch (error) { say('导入失败：' + String(error?.message || error), 'warn'); }
      close();
      void showUndo();
    }
    async function finish(chosen, names, back) {
      const { n, rested, pageLost } = await apply(send, chosen, names);
      say((back ? '已退回导入前的设置。' : `已导入 ${n} 项。`) + '刷新游戏页或面板后全部生效。'
        + (rested.length ? '这些原来开着，要您自己再打开：' + rested.join('、') + '。' : '')
        + (chosen.bad && chosen.bad.length ? `有 ${chosen.bad.length} 项内容不对，已跳过。` : '')
        + (pageLost ? '游戏页没有回应，游戏页面里的几项设置没导入。' : ''), 'ok');
      reload.hidden = false;
    }

    byId('prefs-export').onclick = () => void exportAll(false);
    byId('prefs-copy').onclick = () => void exportAll(true);
    byId('prefs-import').onclick = () => picker.click();
    picker.onchange = async () => {
      const chosen = picker.files?.[0];
      if (!chosen) return;
      if (chosen.size > 4e6) { say('文件太大，不是设置文件。', 'warn'); picker.value = ''; return; }
      try { open(await chosen.text()); } catch { say('文件读取失败。', 'warn'); }
    };
    byId('prefs-paste').onclick = async () => {
      let text = '';
      try { text = await navigator.clipboard.readText(); } catch {}
      if (text && text.includes(MARK)) { open(text); return; }
      const area = make('textarea', 'prefs-text');
      area.placeholder = '把复制的设置粘贴到这里';
      area.setAttribute('aria-label', '粘贴设置');
      area.rows = 3;
      area.oninput = () => { if (area.value.length > 20) open(area.value); };
      card.replaceChildren(area);
      card.hidden = false;
      area.focus();
      say('');
    };
    undo.onclick = async () => {
      let saved = null;
      try { saved = (await chrome.storage.local.get(BEFORE))[BEFORE]; } catch {}
      const found = saved && read(saved);
      if (!found || found.error) { say('没有可以退回的设置。', 'warn'); return; }
      undo.disabled = true;
      try {
        say('正在退回导入前的设置…');
        await finish(found, found.groups.map(group => group.name), true);
        await chrome.storage.local.remove(BEFORE);
      } catch (error) { say('退回失败：' + String(error?.message || error), 'warn'); }
      undo.disabled = false;
      void showUndo();
    };
    reload.onclick = () => location.reload();
    void showUndo();
    return { refresh: () => void showUndo() };
  }

  window.SpiderSettingsFile = { setup, build, read, apply, items: ITEMS, REST };
})();

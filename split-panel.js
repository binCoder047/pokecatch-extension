/* 拆超级石 / 存档备份恢复面板模块（从工具箱 410-pcg-extra.js 迁移到扩展面板） */
(() => {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
  const GAME_ORIGIN = (window.PcgEmbedUtil && window.PcgEmbedUtil.origin) || 'https://pokecatch-online.app';
  const RESTORE_KEY = 'gachamon-save-v1.before-restore';
  let send = null, moduleEl = null, rootEl = null;
  let info = null, infoErr = '', busy = false, note = '', noteBad = false, lastHtml = '';
  const AB_KEY = 'pcgAutoSaveBackupsV1', AB_ENABLED_KEY = 'spiderAutoSaveBackup';
  let autoBackupOn = true, backups = [], backupNote = '', backupNoteBad = false;

  function ensureStyle() {
    if (document.getElementById('pcg-split-style')) return;
    const st = document.createElement('style');
    st.id = 'pcg-split-style';
    st.textContent = `
.pcg-split-root{padding:8px 10px 14px;color:var(--text,#f5ead8);font-size:12px;line-height:1.45}
.sp-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.sp-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:28px;padding:0 10px;border:1px solid #6f5944;border-radius:8px;background:rgba(48,40,34,.92);color:inherit;cursor:pointer;font:inherit;font-size:12px}
.sp-btn:hover{border-color:#e2b94d}
.sp-btn.primary{background:linear-gradient(180deg,#d8a72f,#b98a22)!important;border-color:#f4d267!important;color:#21170c!important;font-weight:700}
.sp-btn:disabled{opacity:.45;cursor:default}
.sp-note{margin-top:6px;color:var(--muted,#cfc2ae);font-size:11.5px}
.sp-bad{color:#ff9b9b}
.sp-ok{color:#7ed957}
.sp-group{margin-top:8px;padding:5px 7px 7px;border:1px solid rgba(125,99,72,.55);border-radius:10px;background:rgba(18,22,29,.45)}
.sp-group>summary{cursor:pointer;color:#f4d267;font-weight:700;font-size:12.5px;padding:2px 0;user-select:none}
.sp-group>summary small{color:var(--muted,#cfc2ae);font-weight:400;margin-left:4px}
.sp-item{display:flex;align-items:center;gap:8px;margin-top:6px;padding:7px 8px;border:1px solid rgba(125,99,72,.5);border-radius:9px;background:rgba(20,25,32,.6)}
.sp-item .meta{display:flex;flex-direction:column;min-width:0;flex:1;gap:1px}
.sp-item .meta b{font-size:12.5px}
.sp-item .meta b.sw{color:#f4d267}
.sp-item .meta small{color:var(--muted,#cfc2ae);font-size:11px}
.sp-item .meta small.why{color:#f59e0b}
.sp-item .sp-actions{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;flex:none}
.sp-item .sp-actions .sp-btn{min-height:24px;padding:0 7px;font-size:11.5px}
.sp-spr{width:34px;height:30px;object-fit:contain;image-rendering:pixelated;flex:none}
.sp-empty{padding:16px 8px;text-align:center;color:var(--muted,#cfc2ae)}
body.pcg-mod-split .pcg-split-root{overflow-y:auto!important;max-height:100%!important;min-height:0}
`;
    try { (document.head || document.documentElement).appendChild(st); } catch (_) {}
  }
  function paint() {
    if (!rootEl) return;
    let h = '';
    const tools = `<div class="sp-row"><button type="button" class="sp-btn" data-act="backup">⬇ 备份存档</button><button type="button" class="sp-btn" data-act="restore">⬆ 恢复存档</button><button type="button" class="sp-btn" data-act="refresh">刷新</button></div>`
      + `<div class="sp-note">拆下后宝可梦变回普通形态，超级石返还到「收藏 › 超级石」。恢复存档会覆盖当前进度并刷新页面。</div>`;
    if (note) h += `<div class="sp-note ${noteBad ? 'sp-bad' : 'sp-ok'}">${esc(note)}</div>`;
    if (infoErr) h += `<div class="sp-empty sp-bad">${esc(infoErr)}</div>` + tools;
    else if (!info) h += `<div class="sp-empty">正在读取存档…</div>` + tools;
    else if (!info.loaded) h += `<div class="sp-empty">等待游戏加载…</div>` + tools;
    else if (!info.apiOk) h += `<div class="sp-empty">游戏版本已变化：未找到拆超级石接口（NS.Mega.unmega），请等待插件更新。</div>` + tools;
    else {
      const items = info.items || [];
      const normal = items.filter((it) => !it.shiny), shiny = items.filter((it) => it.shiny);
      h += `<div class="sp-note">可拆超级石：${items.length ? `${items.length} 只（普通 ${normal.length} · 闪光 ${shiny.length}）` : '当前存档没有可拆下的 Mega 宝可梦'}</div>` + tools;
      const row = (it) => {
        const sub = [`Lv.${it.level == null ? '?' : it.level}${it.rank ? ' · 等阶' + it.rank : ''}`, it.baseName ? `还原为 ${esc(it.baseName)}` : '', `返还 ${esc(it.gemName || '超级石')}`].filter(Boolean).join(' · ');
        const btn = it.why
          ? `<button type="button" class="sp-btn" disabled title="${esc(it.why)}">不可拆</button>`
          : `<button type="button" class="sp-btn primary" data-act="unmega" data-uid="${esc(it.uid)}"${busy ? ' disabled' : ''}>拆下</button>`;
        return `<div class="sp-item"><img class="sp-spr" src="${GAME_ORIGIN}/assets/pokemon/${it.shiny ? 'shiny/' : ''}${Number(it.id) || 0}.png" alt=""><span class="meta"><b class="${it.shiny ? 'sw' : ''}">${it.shiny ? '✦ ' : ''}${esc(it.name)}</b><small>${sub}</small>${it.why ? `<small class="why">不可拆：${esc(it.why)}</small>` : ''}</span>${btn}</div>`;
      };
      if (items.length) {
        const group = (title, list) => `<details class="sp-group" open><summary>${title}<small>${list.length} 只</small></summary>${list.length ? list.map(row).join('') : `<div class="sp-empty">暂无${title} Mega 宝可梦</div>`}</details>`;
        h += group('普通', normal) + group('闪光', shiny);
      }
    }
    h += backupHtml();
    if (h === lastHtml) return;
    lastHtml = h;
    rootEl.innerHTML = h;
  }
  function fmtBackupTime(ts) {
    try { return new Date(ts).toLocaleString('zh-CN', { hour12: false }); } catch (_) { return String(ts || ''); }
  }
  function fmtBackupSize(n) {
    const v = Number(n) || 0;
    return v >= 1024 * 1024 ? (v / 1024 / 1024).toFixed(2) + ' MB' : (v / 1024).toFixed(1) + ' KB';
  }
  function backupHtml() {
    let h = `<details class="sp-group" open><summary>存档自动备份<small>每小时 · 保留最近 10 份</small></summary>`;
    h += `<div class="sp-row"><label style="display:flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" data-ab-toggle${autoBackupOn ? ' checked' : ''}> 自动备份</label>`
      + `<button type="button" class="sp-btn" data-act="ab-now"${busy ? ' disabled' : ''}>立即备份</button>`
      + `<button type="button" class="sp-btn" data-act="ab-refresh">刷新列表</button>`
      + `<button type="button" class="sp-btn" data-act="ab-clear"${!backups.length || busy ? ' disabled' : ''}>清空</button></div>`;
    if (backupNote) h += `<div class="sp-note ${backupNoteBad ? 'sp-bad' : 'sp-ok'}">${esc(backupNote)}</div>`;
    if (!backups.length) h += `<div class="sp-empty">还没有自动备份快照</div>`;
    else {
      h += backups.map((b) => {
        const size = Number(b.size) || String(b.raw || '').length;
        return `<div class="sp-item"><span class="meta"><b>${esc(fmtBackupTime(b.at))}</b><small>精灵 ${Number(b.mons) || 0} · 图鉴 ${Number(b.dex) || 0} · ${esc(fmtBackupSize(size))}</small></span>`
          + `<span class="sp-actions"><button type="button" class="sp-btn" data-act="ab-restore" data-id="${esc(b.id)}"${busy ? ' disabled' : ''}>恢复</button>`
          + `<button type="button" class="sp-btn" data-act="ab-export" data-id="${esc(b.id)}">导出</button>`
          + `<button type="button" class="sp-btn" data-act="ab-del" data-id="${esc(b.id)}"${busy ? ' disabled' : ''}>删除</button></span></div>`;
      }).join('');
    }
    h += `<div class="sp-note">备份保存在扩展自己的存储里，清理网站数据不会丢；恢复会覆盖当前进度并刷新页面。</div></details>`;
    return h;
  }
  async function loadBackups(keepNote = false) {
    try {
      const o = await chrome.storage.local.get([AB_KEY, AB_ENABLED_KEY]);
      autoBackupOn = o?.[AB_ENABLED_KEY] !== false;
      backups = Array.isArray(o?.[AB_KEY]) ? o[AB_KEY] : [];
      if (!keepNote) backupNote = '';
    } catch (e) {
      backupNote = '读取自动备份列表失败：' + String(e?.message || e); backupNoteBad = true;
    }
    paint();
  }
  async function doAutoBackupNow() {
    if (busy) return;
    busy = true; backupNote = '正在备份…'; backupNoteBad = false; paint();
    try {
      const r = await new Promise((resolve) => {
        try {
          chrome.runtime.sendMessage({ type: 'pcg-auto-backup-now' }, (resp) => {
            void chrome.runtime.lastError;
            resolve(resp || { ok: false, error: '后台无响应' });
          });
        } catch (e) { resolve({ ok: false, error: String(e?.message || e) }); }
      });
      if (!r?.ok) { backupNote = r?.error || '备份失败。'; backupNoteBad = true; }
      else if (r.skipped) { backupNote = '存档没有变化，已跳过（保留原快照）。'; backupNoteBad = false; }
      else { backupNote = '已备份当前存档。'; backupNoteBad = false; }
      await loadBackups(true);
    } catch (e) { backupNote = '备份失败：' + String(e?.message || e); backupNoteBad = true; }
    finally { busy = false; paint(); }
  }
  function doExportBackup(id) {
    const b = backups.find((x) => String(x.id) === String(id));
    if (!b || !b.raw) return;
    try {
      const blob = new Blob([b.raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const d = new Date(Number(b.at) || Date.now()), pad = (n) => String(n).padStart(2, '0');
      const a = document.createElement('a');
      a.href = url;
      a.download = `pokecatch-存档-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 2000);
      backupNote = '已导出该快照文件。'; backupNoteBad = false; paint();
    } catch (e) { backupNote = '导出失败：' + String(e?.message || e); backupNoteBad = true; paint(); }
  }
  async function doDeleteBackup(id) {
    if (busy) return;
    const b = backups.find((x) => String(x.id) === String(id));
    if (!b) return;
    const ok = await askConfirm('删除备份', `确定删除 ${fmtBackupTime(b.at)} 的自动备份快照吗？`);
    if (!ok) return;
    backups = backups.filter((x) => String(x.id) !== String(id));
    try { await chrome.storage.local.set({ [AB_KEY]: backups }); } catch (_) {}
    backupNote = '已删除该快照。'; backupNoteBad = false; paint();
  }
  async function doRestoreBackup(id) {
    if (busy) return;
    const b = backups.find((x) => String(x.id) === String(id));
    if (!b || !b.raw) { backupNote = '该快照内容为空，无法恢复。'; backupNoteBad = true; paint(); return; }
    const cloudHint = info?.cloudLinked ? '\n\n注意：检测到云存档已关联。恢复旧备份后，游戏启动时可能被云端存档覆盖或弹出「两份存档」选择，建议先退出云存档登录或断网再操作。' : '';
    const ok = await askConfirm('恢复存档', `确定用 ${fmtBackupTime(b.at)} 的备份覆盖当前存档吗？\n当前进度会被替换，并自动保留一份到本地键「${RESTORE_KEY}」。\n建议再点「备份存档」留一份文件，并确保只开了一个游戏标签页。${cloudHint}`);
    if (!ok) return;
    busy = true; backupNote = '正在恢复存档…'; backupNoteBad = false; paint();
    try {
      const r = await send('mega-mine-save-restore', { options: { text: b.raw } });
      if (!r || r.error || r.ok === false) { backupNote = r?.error || '恢复失败。'; backupNoteBad = true; }
      else { backupNote = r.notice || '已恢复存档，页面即将刷新…'; backupNoteBad = false; }
    } catch (e) { backupNote = '恢复失败：' + String(e?.message || e); backupNoteBad = true; }
    finally { busy = false; paint(); }
  }
  async function fetchInfo(keepNote = false) {
    if (!send || !rootEl) return;
    try {
      infoErr = '';
      const r = await send('mega-mine-split-info');
      if (!r || r.error) { infoErr = String(r?.error || '读取拆石信息失败'); }
      else info = r;
      if (!keepNote) note = '';
    } catch (e) { infoErr = String(e?.message || e); }
    paint();
  }
  async function askConfirm(title, message) {
    try { if (typeof window.spiderConfirm === 'function') return await window.spiderConfirm(title, message); } catch (_) {}
    try { return window.confirm(message); } catch (_) { return false; }
  }
  async function doBackup() {
    if (busy) return;
    busy = true; note = ''; paint();
    try {
      const r = await send('mega-mine-save-backup');
      if (!r?.ok || !r.raw) { note = r?.error || '备份失败：没有读到本地存档。'; noteBad = true; return; }
      const blob = new Blob([r.raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const d = new Date(), pad = (n) => String(n).padStart(2, '0');
      const a = document.createElement('a');
      a.href = url;
      a.download = `pokecatch-存档-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 2000);
      note = '已导出存档备份文件。'; noteBad = false;
    } catch (e) { note = '备份失败：' + String(e?.message || e); noteBad = true; }
    finally { busy = false; paint(); }
  }
  function doRestore() {
    if (busy) return;
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json'; input.style.display = 'none';
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      input.remove();
      if (!f) return;
      let text = '';
      try { text = String(await f.text()).replace(/^\uFEFF/, ''); }
      catch (e) { note = '读取文件失败。'; noteBad = true; paint(); return; }
      let obj = null;
      try { obj = JSON.parse(text); } catch (_) { note = '恢复失败：文件不是有效的 JSON。'; noteBad = true; paint(); return; }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj) || !Array.isArray(obj.mons)) { note = '恢复失败：文件不是有效的 PokeCatch 存档（缺少 mons 列表）。'; noteBad = true; paint(); return; }
      const cloudHint = info?.cloudLinked ? '\n\n注意：检测到云存档已关联。恢复旧备份后，游戏启动时可能被云端存档覆盖或弹出「两份存档」选择，建议先退出云存档登录或断网再操作。' : '';
      const ok = await askConfirm('恢复存档', `确定用这个备份覆盖当前存档吗？\n当前进度会被替换，并自动保留一份到本地键「${RESTORE_KEY}」。\n建议再点「备份存档」留一份文件，并确保只开了一个游戏标签页。${cloudHint}`);
      if (!ok) return;
      busy = true; note = '正在恢复存档…'; noteBad = false; paint();
      try {
        const r = await send('mega-mine-save-restore', { options: { text } });
        if (!r || r.error || r.ok === false) { note = r?.error || '恢复失败。'; noteBad = true; }
        else { note = r.notice || '已恢复存档，页面即将刷新…'; noteBad = false; }
      } catch (e) { note = '恢复失败：' + String(e?.message || e); noteBad = true; }
      finally { busy = false; paint(); }
    }, { once: true });
    input.addEventListener('cancel', () => { try { input.remove(); } catch (_) {} }, { once: true });
    document.body.appendChild(input); input.click();
  }
  async function doUnmega(uid) {
    if (busy) return;
    const it = (info?.items || []).find((x) => String(x.uid) === String(uid));
    if (!it) return;
    const target = it.baseName || '普通形态';
    const ok = await askConfirm('拆超级石', `确定要拆下 ${it.name} 的超级石吗？\n它会变回「${target}」，超级石返还到「收藏 › 超级石」。`);
    if (!ok) return;
    busy = true; note = '处理中…'; noteBad = false; paint();
    try {
      const r = await send('mega-mine-split-unmega', { options: { uid } });
      if (r?.ok) { note = r.notice || '已拆下超级石。'; noteBad = false; }
      else { note = r?.error || '无法拆下。'; noteBad = true; }
    } catch (e) { note = '还原出错：' + String(e?.message || e); noteBad = true; }
    finally { busy = false; }
    await fetchInfo(true);
  }
  function bindEvents() {
    if (!rootEl || rootEl.dataset.spBound) return;
    rootEl.dataset.spBound = '1';
    rootEl.addEventListener('click', (ev) => {
      const el = ev.target.closest?.('[data-act]');
      if (!el) return;
      const act = el.dataset.act;
      if (act === 'backup') void doBackup();
      else if (act === 'restore') doRestore();
      else if (act === 'refresh') void fetchInfo();
      else if (act === 'unmega') void doUnmega(el.dataset.uid);
      else if (act === 'ab-now') void doAutoBackupNow();
      else if (act === 'ab-refresh') void loadBackups(false);
      else if (act === 'ab-del') void doDeleteBackup(el.dataset.id);
      else if (act === 'ab-export') doExportBackup(el.dataset.id);
      else if (act === 'ab-restore') void doRestoreBackup(el.dataset.id);
      else if (act === 'ab-clear') {
        void (async () => {
          if (busy || !backups.length) return;
          const ok = await askConfirm('清空自动备份', '确定清空全部自动备份快照吗？');
          if (!ok) return;
          backups = [];
          try { await chrome.storage.local.set({ [AB_KEY]: [] }); } catch (_) {}
          backupNote = '已清空自动备份。'; backupNoteBad = false; paint();
        })();
      }
    });
    rootEl.addEventListener('change', (ev) => {
      const cb = ev.target.closest?.('[data-ab-toggle]');
      if (!cb) return;
      autoBackupOn = cb.checked !== false;
      try { chrome.storage.local.set({ [AB_ENABLED_KEY]: autoBackupOn }); } catch (_) {}
      backupNote = autoBackupOn ? '已开启：每小时自动备份，保留最近 10 份。' : '已关闭自动备份。';
      backupNoteBad = false;
      paint();
    });
  }
  function setup(sendFn) {
    send = sendFn;
    moduleEl = document.getElementById('split-module');
    rootEl = document.getElementById('split-root');
    if (!rootEl) return { refresh() {}, poll() {} };
    ensureStyle();
    bindEvents();
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (changes[AB_KEY]) {
          backups = Array.isArray(changes[AB_KEY].newValue) ? changes[AB_KEY].newValue : [];
          paint();
        }
        if (changes[AB_ENABLED_KEY]) { autoBackupOn = changes[AB_ENABLED_KEY].newValue !== false; paint(); }
      });
    } catch (_) {}
    void loadBackups();
    paint();
    return {
      refresh() { if (moduleEl && !moduleEl.hidden) { void fetchInfo(); void loadBackups(true); } },
      poll() { /* 手动刷新即可 */ },
    };
  }
  window.PcgSplitPanel = { setup };
})();

/* 拆超级石 / 存档备份恢复面板模块（从工具箱 410-pcg-extra.js 迁移到扩展面板） */
(() => {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"'`]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
  const GAME_ORIGIN = (() => { try { return location.ancestorOrigins?.[0] || (document.referrer ? new URL(document.referrer).origin : ''); } catch (_) { return ''; } })() || 'https://pokecatch-online.app';
  const RESTORE_KEY = 'gachamon-save-v1.before-restore';
  let send = null, moduleEl = null, rootEl = null;
  let info = null, infoErr = '', busy = false, note = '', noteBad = false, lastHtml = '';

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
    if (h === lastHtml) return;
    lastHtml = h;
    rootEl.innerHTML = h;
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
    });
  }
  function setup(sendFn) {
    send = sendFn;
    moduleEl = document.getElementById('split-module');
    rootEl = document.getElementById('split-root');
    if (!rootEl) return { refresh() {}, poll() {} };
    ensureStyle();
    bindEvents();
    paint();
    return {
      refresh() { if (moduleEl && !moduleEl.hidden) void fetchInfo(); },
      poll() { /* 手动刷新即可 */ },
    };
  }
  window.PcgSplitPanel = { setup };
})();

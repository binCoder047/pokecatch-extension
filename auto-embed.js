// 自动页快捷卡片共享外层滚动，完整模块仍使用自身滚动。
(() => {
  if (window.parent === window || new URLSearchParams(location.search).get('pcg') !== '1') return;
  let referrerOrigin = '';
  try { referrerOrigin = document.referrer ? new URL(document.referrer).origin : ''; } catch (_) {}
  const hostOrigin = referrerOrigin === location.origin ? referrerOrigin : (location.ancestorOrigins?.[0] || referrerOrigin);
  if (!hostOrigin) return;
  const workspace = document.querySelector('.module-workspace');
  if (!workspace) return;
  let scheduled = false, last = '';
  const shortcut = () => document.body.classList.contains('pcg-auto-shortcut') && document.body.dataset.autoShortcut;
  const send = data => window.parent.postMessage(data, hostOrigin);
  function measure() {
    scheduled = false;
    const mode = shortcut();
    if (!['breed', 'mine', 'daily', 'mega'].includes(mode)) { last = ''; return; }
    const rect = workspace.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const style = getComputedStyle(document.body);
    const height = Math.ceil(rect.height + (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0));
    const key = mode + ':' + height;
    if (key === last) return;
    last = key;
    send({ type: 'pcg-auto-embed-size', shortcut: mode, height });
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(measure);
  }
  window.addEventListener('pcg-auto-shortcut-change', () => {
    last = '';
    if (shortcut()) window.scrollTo(0, 0);
    schedule();
  });
  window.addEventListener('resize', schedule);
  new ResizeObserver(schedule).observe(workspace);
  new MutationObserver(schedule).observe(workspace, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
  window.addEventListener('wheel', event => {
    const mode = shortcut();
    if (!mode || event.ctrlKey || event.metaKey || event.defaultPrevented || !event.cancelable) return;
    if (event.target?.closest?.('select,textarea,[contenteditable]:not([contenteditable="false"])')) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
    event.preventDefault();
    send({ type: 'pcg-auto-embed-wheel', shortcut: mode, deltaX: event.deltaX * unit, deltaY: event.deltaY * unit });
  }, { passive: false });
  schedule();
})();

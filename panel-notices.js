(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const GUIDE_KEY = 'spiderUndergroundGuideSeenV1';

  function setupRules(dialog, confirm) {
    const acknowledge = byId('risk-warning-acknowledge');
    let saving = false;

    function canConfirm() {
      return dialog.open && !saving && acknowledge.checked;
    }

    function render() {
      acknowledge.disabled = saving;
      confirm.disabled = !canConfirm();
      confirm.textContent = saving ? '正在保存…' : '确定';
    }

    acknowledge.addEventListener('change', render);

    return {
      canConfirm,
      open() {
        acknowledge.checked = false;
        dialog.showModal();
        render();
      },
      setSaving(value) {
        saving = value;
        render();
      }
    };
  }

  function setup({ isVisible, mineIsOpen }) {
    const guide = byId('mine-guide');
    const zoom = byId('mine-guide-zoom');
    let guideSeen = false;
    let checking = false;

    function openGuide() {
      zoom.setAttribute('aria-pressed', 'false');
      zoom.setAttribute('aria-label', '点击放大教程图片');
      byId('mine-guide-hint').textContent = '点击图片放大';
      guide.showModal();
      guide.querySelector('.mine-guide-scroll').scrollTo(0, 0);
    }

    zoom.onclick = () => {
      const enlarged = zoom.getAttribute('aria-pressed') !== 'true';
      zoom.setAttribute('aria-pressed', String(enlarged));
      zoom.setAttribute('aria-label', enlarged ? '点击缩小教程图片' : '点击放大教程图片');
      byId('mine-guide-hint').textContent = enlarged ? '点击图片缩小，可滚动查看' : '点击图片放大';
    };
    byId('mine-guide-close').onclick = () => guide.close();
    byId('mine-guide-open').onclick = openGuide;

    const canShow = () => isVisible() && !document.querySelector('dialog[open]');
    async function showDueNotice() {
      if (!canShow() || guideSeen || !mineIsOpen()) return;
      const saved = await chrome.storage.local.get(GUIDE_KEY);
      guideSeen = saved[GUIDE_KEY] === true;
      if (!canShow() || guideSeen || !mineIsOpen()) return;
      openGuide();
      guideSeen = true;
      await chrome.storage.local.set({ [GUIDE_KEY]: true });
    }

    async function check() {
      if (checking || !canShow() || guideSeen || !mineIsOpen()) return;
      checking = true;
      try {
        if (navigator.locks) await navigator.locks.request('spider-panel-notices', showDueNotice);
        else await showDueNotice();
      } catch (error) {
        console.warn('[蛛] 无法读取或保存弹窗状态', error);
      } finally {
        checking = false;
      }
    }

    setInterval(check, 1000);
    document.addEventListener('visibilitychange', check);
    return { check };
  }

  window.SpiderPanelNotices = { setup, setupRules };
})();

(() => {
  'use strict';

  const KEYS = {
    trade: 'spiderTradeFilterEnabled',
    tradeRegion: 'spiderTradeRegionEnabled',
    tradeFav: 'spiderTradeFavEnabled',
    tradeHeat: 'spiderTradeHeatEnabled',
    tradeUncollected: 'spiderTradeUncollectedEnabled',
    tradeFirstStage: 'spiderTradeFirstStageEnabled',
    tradeVerdict: 'spiderTradeVerdictEnabled',
    tradeMarket: 'spiderTradeMarketEnabled',
    tradeKeep: 'spiderTradeKeepEnabled',
    familyJump: 'spiderFamilyJumpEnabled',
    battle: 'spiderBattleOptEnabled',
    battleFast: 'pcgBattleFastEnabled',
    battleFastIdle: 'pcgBattleFastIdleSecs',
    pc: 'spiderPcFilterEnabled',
    pen: 'spiderPenFilterEnabled',
    penXpEta: 'spiderPenXpEtaPerVisitEnabled',
    pcItems: 'spiderPcFilterItems',
    penItems: 'spiderPenFilterItems',
    berry: 'spiderBerryEffectEnabled',
    berryKeep: 'spiderBerryKeepV1',
    skipHeal: 'spiderSkipHealFxEnabled',
    skipGeode: 'spiderSkipGeodeFxEnabled',
    skipRank: 'spiderSkipRankFxEnabled',
    skipHatch: 'spiderSkipHatchFxEnabled',
    familyCaught: 'spiderFamilyCaughtEnabled',
    pcStatTags: 'spiderPcStatTagsEnabled',
    megaTeamScale: 'spiderMegaTeamScale',
    megaPcScale: 'spiderMegaPcScale',
    megaAllyScale: 'spiderMegaAllyScale',
    megaEnemyScale: 'spiderMegaEnemyScale',
    legacyMegaBoxScale: 'spiderMegaBoxScale',
    legacyMegaBattleScale: 'spiderMegaBattleScale',
    folds: 'spiderFilterFolds',
  };

  const BERRY_FAMILY_LABEL = { capture: '捕获率', dex: '未抓', shiny: '异色', roam: '游走', horde: '群战' };
  const BERRY_TIER_LABEL = { common: '常见', uncommon: '少见', rare: '稀有' };
  const BERRY_WHAT = { capture: '抓到的机会', rare: '遇到这一档稀有度的机会', dex: '遇到没抓过的机会', xp: '得到的经验', money: '得到的金钱', shiny: '遇到异色的机会', roam: '游走神兽出现的机会', horde: '遇到群战的机会' };
  function tidyBerryKeep(value) {
    const v = value && typeof value === 'object' ? value : {};
    const raw = Number(v.keep);
    return {
      on: v.on === true,
      keys: Array.isArray(v.keys) ? [...new Set(v.keys.filter(key => typeof key === 'string' && key))] : [],
      keep: Number.isFinite(raw) ? Math.min(9999, Math.max(0, Math.floor(raw))) : 5,
      account: typeof v.account === 'string' ? v.account : '',
      note: typeof v.note === 'string' ? v.note : '',
    };
  }
  function berryEffectLabel(item) {
    const { family, mult, tier, only, name } = item || {};
    if (only) return '只出' + (BERRY_TIER_LABEL[only] || only);
    if (family === 'rare') return (BERRY_TIER_LABEL[tier] || tier || '') + '×' + mult;
    if (family === 'xp' || family === 'money') return (family === 'xp' ? '经验' : '钱') + '+' + Math.round((Number(mult || 1) - 1) * 100) + '%';
    return BERRY_FAMILY_LABEL[family] ? BERRY_FAMILY_LABEL[family] + '×' + mult : (name || '');
  }
  function berryTimeText(ms) {
    const minutes = Math.max(1, Math.ceil((Number(ms) || 0) / 60000));
    if (minutes < 60) return minutes + ' 分钟';
    return Math.floor(minutes / 60) + ' 小时 ' + (minutes % 60) + ' 分';
  }

  function setup(send) {
    const byId = id => document.getElementById(id);
    const tradeToggle = byId('filter-trade-toggle');
    const tradeSub = byId('filter-trade-sub');
    const tradeRegion = byId('filter-trade-region');
    const tradeFav = byId('filter-trade-fav');
    const tradeHeat = byId('filter-trade-heat');
    const tradeVerdict = byId('filter-trade-verdict');
    const tradeMarket = byId('filter-trade-market');
    const tradeKeep = byId('filter-trade-keep');
    const familyJump = byId('filter-family-jump');
    const wantedFilters = [
      [byId('filter-trade-uncollected'), KEYS.tradeUncollected, '未收集'],
      [byId('filter-trade-first-stage'), KEYS.tradeFirstStage, '初始形态'],
    ];
    const battleToggle = byId('filter-battle-toggle');
    const battleFast = byId('filter-battle-fast');
    const battleFastIdle = byId('filter-battle-fast-idle');
    const tidyFastIdle = value => {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 ? Math.max(1, Math.min(300, Math.floor(n))) : 30;
    };
    const battleFastStatus = byId('filter-battle-fast-status');
    let lastFastInput = 0;
    for (const type of ['pointerdown', 'keydown', 'wheel', 'input', 'touchstart']) document.addEventListener(type, event => {
      if (!event.isTrusted || !send || Date.now() - lastFastInput < 200) return;
      lastFastInput = Date.now();
      void send('mega-battle-fast-input').catch(() => {});
    }, { capture: true, passive: true });
    let fastFetching = false;
    async function refreshBattleFast() {
      if (!send || !battleFastStatus || fastFetching) return;
      fastFetching = true;
      try {
        const state = await send('mega-battle-fast-state');
        battleFastStatus.textContent = (state?.note || '等待游戏载入') + (state?.warmStep != null ? ' · 预热出招估值 ' + state.warmStep + ' 毫秒/步（' + (state.calibrated ? '已达标' : '未达标') + '）' : '') + (state?.recentStep != null ? ' · 整轮约 ' + state.recentStep + ' 毫秒/步' : '');
      } catch { battleFastStatus.textContent = '等待游戏载入'; }
      finally { fastFetching = false; }
    }
    if (battleFast) battleFast.onchange = async () => {
      await chrome.storage.local.set({ [KEYS.battleFast]: battleFast.checked });
      void refreshBattleFast();
    };
    if (battleFastIdle) battleFastIdle.onchange = async () => {
      const secs = tidyFastIdle(battleFastIdle.value);
      battleFastIdle.value = String(secs);
      await chrome.storage.local.set({ [KEYS.battleFastIdle]: secs });
      void refreshBattleFast();
    };
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[KEYS.battleFastIdle] && battleFastIdle) battleFastIdle.value = String(tidyFastIdle(changes[KEYS.battleFastIdle].newValue));
    });
    setInterval(() => {
      if (!byId('filter-module')?.hidden) void refreshBattleFast();
    }, 1000);
    const battleSub = byId('filter-battle-sub');
    const pcToggle = byId('filter-pc-toggle');
    const pcSubCard = byId('filter-pc-subcard');
    const penToggle = byId('filter-pen-toggle');
    const penSubCard = byId('filter-pen-subcard');
    const penXpEtaToggle = byId('filter-pen-xp-eta');
    const foldEls = [...document.querySelectorAll('[data-filter-fold]')];
    const pcItemToggles = [...document.querySelectorAll('[data-pc-item]')];
    const penItemToggles = [...document.querySelectorAll('[data-pen-item]')];
    const berryToggle = byId('filter-berry-toggle');
    const berryKeepEnabled = byId('filter-berry-keep-enabled');
    const berryKeepStock = byId('filter-berry-keep-stock');
    const berryKeepList = byId('berry-keep-list');
    const berryKeepNote = byId('berry-keep-note');
    let berryKeepSet = tidyBerryKeep(null);
    let berryKeepLive = null;
    let berryKeepSaving = false;
    let berryKeepFetching = false;
    let berryKeepTimer = null;
    const skipToggles = [
      [byId('filter-skip-heal'), KEYS.skipHeal, '跳过治疗动画'],
      [byId('filter-skip-geode'), KEYS.skipGeode, '跳过开晶洞动画'],
      [byId('filter-skip-rank'), KEYS.skipRank, '跳过升阶动画'],
      [byId('filter-skip-hatch'), KEYS.skipHatch, '跳过孵蛋动画'],
    ];
    const familyToggle = byId('filter-family-caught-toggle');
    const pcStatTagsToggle = byId('filter-pc-stat-tags-toggle');
    const megaTeamSel = byId('filter-mega-team-scale');
    const megaPcSel = byId('filter-mega-pc-scale');
    const megaAllySel = byId('filter-mega-ally-scale');
    const megaEnemySel = byId('filter-mega-enemy-scale');
    const note = byId('filter-status');

    // Prevent clicking switches inside <summary> from toggling fold
    for (const sw of [tradeToggle, battleToggle, pcToggle, penToggle, berryKeepEnabled]) {
      if (sw) sw.onclick = e => e.stopPropagation();
    }

    function makeEl(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    }
    function drawBerryKeep() {
      if (!berryKeepEnabled) return;
      berryKeepEnabled.checked = berryKeepSet.on;
      berryKeepEnabled.disabled = berryKeepSaving;
      if (berryKeepStock) {
        berryKeepStock.disabled = berryKeepSaving;
        if (document.activeElement !== berryKeepStock) berryKeepStock.value = String(berryKeepSet.keep);
      }
      const live = berryKeepLive;
      const list = Array.isArray(live?.list) ? live.list : [];
      if (berryKeepList) {
        const items = list.filter(item => item && (item.have > 0 || berryKeepSet.keys.includes(item.key)));
        if (!items.length) {
          berryKeepList.replaceChildren(makeEl('span', 'berry-keep-empty', live?.error || '打开游戏后可以设置。'));
        } else {
          berryKeepList.replaceChildren(...items.map(item => {
            const on = berryKeepSet.keys.includes(item.key);
            const chip = makeEl('button', 'berry-keep-chip' + (on ? ' is-on' : ''));
            chip.type = 'button';
            chip.disabled = berryKeepSaving;
            chip.setAttribute('aria-pressed', String(on));
            chip.dataset.key = item.key;
            chip.title = (BERRY_WHAT[item.family] || '') + '，背包有 ' + item.have + ' 个';
            chip.append(makeEl('span', '', berryEffectLabel(item)), makeEl('small', '', '剩 ' + item.have));
            chip.onclick = () => {
              if (berryKeepSaving) return;
              const fam = item.family;
              const keys = on ? berryKeepSet.keys.filter(key => key !== item.key) : [
                ...berryKeepSet.keys.filter(key => {
                  const other = list.find(x => x && x.key === key);
                  return (other?.family || '') !== fam;
                }),
                item.key,
              ];
              void saveBerryKeep({ keys });
            };
            return chip;
          }));
        }
      }
      if (berryKeepNote) {
        let text = '';
        if (!live || live.error) text = live?.error || berryKeepSet.note || '打开游戏页后可读取背包中的树果。';
        else if (berryKeepSet.on) {
          const active = list.filter(item => item && berryKeepSet.keys.includes(item.key));
          const parts = active.map(item => {
            const name = berryEffectLabel(item);
            if (item.left > 0) return name + ' 还有 ' + berryTimeText(item.left);
            if (item.busy) return name + ' 等同类树果结束';
            if (item.have <= berryKeepSet.keep) return name + ' 不够了，有了再吃';
            return name + ' 准备吃';
          });
          text = parts.length ? parts.join('，') : '先在下面点选要一直保持的树果效果。';
        } else if (berryKeepSet.note) text = '已停止：' + berryKeepSet.note;
        else if (berryKeepSet.keys.length) text = '已选好 ' + berryKeepSet.keys.length + ' 种效果，开启后自动保持。';
        berryKeepNote.textContent = text;
      }
    }
    async function refreshBerryKeep() {
      if (berryKeepSaving || berryKeepFetching) return;
      if (!send) { drawBerryKeep(); return; }
      berryKeepFetching = true;
      try {
        const reply = await send('mega-berry-keep-state');
        if (!berryKeepSaving && reply?.live) berryKeepLive = reply.live;
        if (!berryKeepSaving && reply?.set) berryKeepSet = tidyBerryKeep(reply.set);
      } catch (error) {
        berryKeepLive = { error: String(error?.message || error) };
      } finally {
        berryKeepFetching = false;
        drawBerryKeep();
      }
    }
    async function saveBerryKeep(patch) {
      if (berryKeepSaving) return;
      const next = tidyBerryKeep({ ...berryKeepSet, ...patch, note: '' });
      if (next.on && !next.keys.length) {
        next.on = false;
        if (berryKeepNote) berryKeepNote.textContent = '先在下面点选要一直保持的树果效果，再开启。';
      }
      if (next.on && !next.account && berryKeepLive?.account) next.account = berryKeepLive.account;
      berryKeepSaving = true;
      berryKeepSet = next;
      drawBerryKeep();
      try { await chrome.storage.local.set({ [KEYS.berryKeep]: next }); } catch {}
      berryKeepSaving = false;
      await refreshBerryKeep();
    }
    if (berryKeepEnabled) {
      berryKeepEnabled.onchange = () => {
        if (berryKeepEnabled.checked && !berryKeepSet.keys.length) {
          berryKeepEnabled.checked = false;
          if (berryKeepNote) berryKeepNote.textContent = '先在下面点选要一直保持的树果效果，再开启。';
          return;
        }
        void saveBerryKeep({ on: berryKeepEnabled.checked });
      };
    }
    if (berryKeepStock) {
      berryKeepStock.onchange = () => {
        const val = Math.min(9999, Math.max(0, Math.floor(Number(berryKeepStock.value) || 0)));
        berryKeepStock.value = String(val);
        void saveBerryKeep({ keep: val });
      };
    }

    for (const det of foldEls) {
      det.addEventListener('toggle', () => {
        const map = {};
        for (const el of foldEls) map[el.dataset.filterFold] = el.open;
        void chrome.storage.local.set({ [KEYS.folds]: map }).catch(() => {});
      });
    }

    function clampScale(v) {
      const n = Number(v);
      return [1, 2, 3, 4, 5].includes(n) ? n : 1;
    }

    function sync(data) {
      berryKeepSet = tidyBerryKeep(data?.[KEYS.berryKeep]);
      const tradeOn = data?.[KEYS.trade] !== false;
      tradeToggle.checked = tradeOn;
      if (tradeSub) tradeSub.hidden = !tradeOn;
      tradeRegion.checked = data?.[KEYS.tradeRegion] !== false;
      tradeFav.checked = data?.[KEYS.tradeFav] !== false;
      if (tradeHeat) tradeHeat.checked = data?.[KEYS.tradeHeat] !== false;
      tradeVerdict.checked = data?.[KEYS.tradeVerdict] !== false;
      tradeMarket.checked = data?.[KEYS.tradeMarket] !== false;
      if (tradeKeep) tradeKeep.checked = data?.[KEYS.tradeKeep] !== false;
      if (familyJump) familyJump.checked = data?.[KEYS.familyJump] !== false;
      for (const [toggle, key] of wantedFilters) toggle.checked = data?.[key] !== false;

      const battleOn = data?.[KEYS.battle] !== false;
      if (battleToggle) battleToggle.checked = battleOn;
      if (battleFast) battleFast.checked = data?.[KEYS.battleFast] === true;
      if (battleFastIdle) battleFastIdle.value = String(tidyFastIdle(data?.[KEYS.battleFastIdle]));
      if (battleSub) battleSub.hidden = !battleOn;

      const pcOn = data?.[KEYS.pc] !== false;
      pcToggle.checked = pcOn;
      if (pcSubCard) pcSubCard.hidden = !pcOn;

      const penOn = data?.[KEYS.pen] != null ? data[KEYS.pen] !== false : pcOn;
      if (penToggle) penToggle.checked = penOn;
      if (penSubCard) penSubCard.hidden = !penOn;
      if (penXpEtaToggle) penXpEtaToggle.checked = data?.[KEYS.penXpEta] !== false;

      const pcMap = data?.[KEYS.pcItems] && typeof data[KEYS.pcItems] === 'object' ? data[KEYS.pcItems] : {};
      for (const el of pcItemToggles) el.checked = pcMap[el.dataset.pcItem] !== false;

      const penMap = data?.[KEYS.penItems] && typeof data[KEYS.penItems] === 'object' ? data[KEYS.penItems] : {};
      for (const el of penItemToggles) el.checked = penMap[el.dataset.penItem] !== false;

      berryToggle.checked = data?.[KEYS.berry] !== false;
      for (const [toggle, key] of skipToggles) if (toggle) toggle.checked = data?.[key] === true;
      familyToggle.checked = data?.[KEYS.familyCaught] !== false;
      if (pcStatTagsToggle) pcStatTagsToggle.checked = data?.[KEYS.pcStatTags] !== false;
      const legacyBox = clampScale(data?.[KEYS.legacyMegaBoxScale]);
      const legacyBattle = clampScale(data?.[KEYS.legacyMegaBattleScale]);
      megaTeamSel.value = String(data?.[KEYS.megaTeamScale] != null ? clampScale(data[KEYS.megaTeamScale]) : legacyBox);
      megaPcSel.value = String(data?.[KEYS.megaPcScale] != null ? clampScale(data[KEYS.megaPcScale]) : legacyBox);
      megaAllySel.value = String(data?.[KEYS.megaAllyScale] != null ? clampScale(data[KEYS.megaAllyScale]) : legacyBattle);
      megaEnemySel.value = String(data?.[KEYS.megaEnemyScale] != null ? clampScale(data[KEYS.megaEnemyScale]) : legacyBattle);

      const foldMap = data?.[KEYS.folds] && typeof data[KEYS.folds] === 'object' ? data[KEYS.folds] : null;
      if (foldMap) {
        for (const el of foldEls) {
          const k = el.dataset.filterFold;
          if (k in foldMap) el.open = foldMap[k] === true;
        }
      }
      if (!berryKeepSaving) drawBerryKeep();
    }

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[KEYS.tradeVerdict]) {
        tradeVerdict.checked = changes[KEYS.tradeVerdict].newValue !== false;
      }
    });

    async function refresh() {
      try {
        const data = await chrome.storage.local.get(Object.values(KEYS));
        sync(data);
      } catch {}
      if (berryKeepEnabled) void refreshBerryKeep();
      void refreshBattleFast();
    }

    tradeToggle.onchange = async () => {
      const val = tradeToggle.checked;
      if (tradeSub) tradeSub.hidden = !val;
      await chrome.storage.local.set({ [KEYS.trade]: val }).catch(() => {});
      note.textContent = val ? '已开启交换界面优化。' : '已关闭交换界面优化。';
    };

    tradeRegion.onchange = async () => {
      await chrome.storage.local.set({ [KEYS.tradeRegion]: tradeRegion.checked }).catch(() => {});
      note.textContent = (tradeRegion.checked ? '已开启' : '已关闭') + '交换页地区筛选。';
    };

    tradeFav.onchange = async () => {
      await chrome.storage.local.set({ [KEYS.tradeFav]: tradeFav.checked }).catch(() => {});
      note.textContent = (tradeFav.checked ? '已开启' : '已关闭') + '交换页收藏置顶。';
    };

    if (tradeHeat) {
      tradeHeat.onchange = async () => {
        await chrome.storage.local.set({ [KEYS.tradeHeat]: tradeHeat.checked }).catch(() => {});
        note.textContent = (tradeHeat.checked ? '已开启' : '已关闭') + '交换页按热门程度排序。';
      };
    }

    tradeMarket.onchange = async () => {
      await chrome.storage.local.set({ [KEYS.tradeMarket]: tradeMarket.checked }).catch(() => {});
    };

    tradeVerdict.onchange = async () => {
      await chrome.storage.local.set({ [KEYS.tradeVerdict]: tradeVerdict.checked }).catch(() => {});
      note.textContent = (tradeVerdict.checked ? '已开启' : '已关闭') + '交换判定显示。';
    };

    if (tradeKeep) {
      tradeKeep.onchange = async () => {
        await chrome.storage.local.set({ [KEYS.tradeKeep]: tradeKeep.checked }).catch(() => {});
        note.textContent = (tradeKeep.checked ? '已开启' : '已关闭') + '交换时「存几限几」标记。';
      };
    }

    if (familyJump) {
      familyJump.onchange = async () => {
        await chrome.storage.local.set({ [KEYS.familyJump]: familyJump.checked }).catch(() => {});
        note.textContent = (familyJump.checked ? '已开启' : '已关闭') + '精灵详情家族跳转。';
      };
    }

    for (const [toggle, key, name] of wantedFilters) {
      toggle.onchange = async () => {
        await chrome.storage.local.set({ [key]: toggle.checked }).catch(() => {});
        note.textContent = (toggle.checked ? '已显示' : '已隐藏') + '交换页和「想要的异色」里的「' + name + '」按钮。';
      };
    }

    if (battleToggle) {
      battleToggle.onchange = async () => {
        const val = battleToggle.checked;
        if (battleSub) battleSub.hidden = !val;
        await chrome.storage.local.set({ [KEYS.battle]: val }).catch(() => {});
        note.textContent = val ? '已开启战斗页面优化。' : '已关闭战斗页面优化。';
      };
    }

    pcToggle.onchange = async () => {
      const val = pcToggle.checked;
      if (pcSubCard) pcSubCard.hidden = !val;
      await chrome.storage.local.set({ [KEYS.pc]: val }).catch(() => {});
      note.textContent = val ? '已开启电脑快捷筛选。' : '已关闭电脑快捷筛选。';
    };

    if (penToggle) {
      penToggle.onchange = async () => {
        const val = penToggle.checked;
        if (penSubCard) penSubCard.hidden = !val;
        await chrome.storage.local.set({ [KEYS.pen]: val }).catch(() => {});
        note.textContent = val ? '已开启培育屋快捷筛选。' : '已关闭培育屋快捷筛选。';
      };
    }

    if (penXpEtaToggle) {
      penXpEtaToggle.onchange = async () => {
        await chrome.storage.local.set({ [KEYS.penXpEta]: penXpEtaToggle.checked }).catch(() => {});
        note.textContent = (penXpEtaToggle.checked ? '已开启' : '已关闭') + '寄养中满级时间显示。';
      };
    }

    for (const el of pcItemToggles) {
      el.onchange = async () => {
        const map = {};
        for (const item of pcItemToggles) map[item.dataset.pcItem] = item.checked;
        await chrome.storage.local.set({ [KEYS.pcItems]: map }).catch(() => {});
        const name = el.closest('label')?.querySelector('span')?.textContent || el.dataset.pcItem;
        note.textContent = (el.checked ? '已显示' : '已隐藏') + '电脑筛选「' + name + '」。';
      };
    }

    for (const el of penItemToggles) {
      el.onchange = async () => {
        const map = {};
        for (const item of penItemToggles) map[item.dataset.penItem] = item.checked;
        await chrome.storage.local.set({ [KEYS.penItems]: map }).catch(() => {});
        const name = el.closest('label')?.querySelector('span')?.textContent || el.dataset.penItem;
        note.textContent = (el.checked ? '已显示' : '已隐藏') + '培育屋筛选「' + name + '」。';
      };
    }

    berryToggle.onchange = async () => {
      await chrome.storage.local.set({ [KEYS.berry]: berryToggle.checked }).catch(() => {});
      note.textContent = (berryToggle.checked ? '已开启' : '已关闭') + '树果效果显示。';
    };

    for (const [toggle, key, name] of skipToggles) {
      if (!toggle) continue;
      toggle.onchange = async () => {
        await chrome.storage.local.set({ [key]: toggle.checked }).catch(() => {});
        note.textContent = (toggle.checked ? '已开启' : '已关闭') + name + '。';
      };
    }

    familyToggle.onchange = async () => {
      await chrome.storage.local.set({ [KEYS.familyCaught]: familyToggle.checked }).catch(() => {});
      note.textContent = (familyToggle.checked ? '已开启' : '已关闭') + '精灵页面家族获得标记。';
    };

    if (pcStatTagsToggle) {
      pcStatTagsToggle.onchange = async () => {
        await chrome.storage.local.set({ [KEYS.pcStatTags]: pcStatTagsToggle.checked }).catch(() => {});
        note.textContent = (pcStatTagsToggle.checked ? '已开启' : '已关闭') + ' BOX 图标属性加减显示。';
      };
    }

    const bindMegaScale = (sel, key, label) => {
      sel.onchange = async () => {
        const v = clampScale(sel.value);
        await chrome.storage.local.set({ [key]: v }).catch(() => {});
        note.textContent = v > 1 ? `已设置${label}放大 ${v} 倍。` : `已恢复${label}默认大小。`;
      };
    };
    bindMegaScale(megaTeamSel, KEYS.megaTeamScale, 'box队伍图标');
    bindMegaScale(megaPcSel, KEYS.megaPcScale, 'box下方图标');
    bindMegaScale(megaAllySel, KEYS.megaAllyScale, '对战页面队友模型');
    bindMegaScale(megaEnemySel, KEYS.megaEnemyScale, '对战页面敌人模型');

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (Object.values(KEYS).some(k => k in changes)) void refresh();
    });

    if (berryKeepEnabled) {
      berryKeepTimer = setInterval(() => {
        const moduleEl = byId('filter-module');
        if (moduleEl && !moduleEl.hidden && !berryKeepSaving) void refreshBerryKeep();
      }, 5000);
    }
    void refresh();
    return { refresh };
  }

  window.SpiderFilterPanel = { setup };
})();

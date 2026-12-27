  // Underground, read only: nothing here sends, recalls or collects. Today's bays, each tunnel's teams and what each bay
  // sends (worked out on request), the expeditions out now, and the mining record.
  const ugGeodeSrc = (i) => `assets/ui/underground/geode-${UG_GEODES[i]}.png`;
  const ugGeodeName = (i) => tr(UGC().LOOT.GEODES?.[i] || '');
  let ugLootDepth = (() => { const v = Number(store.get('ugLootDepth', 0)); return [0, 50, 100, 150, 200, 250, 300, 350, 400].includes(v) ? v : 0; })();
  const ugThemeName = (key) => { const x = ugTheme(key); return x ? tr(x.name) : ''; };
  // Each tunnel's icon and colour as the game's Underground screen shows them on its tunnel tags: a tag for headings,
  // the icon before the name in running text
  const UG_THEME_LOOK = {
    flooded: ['🌊', '#3b8fe0'], volcanic: ['🌋', '#ff7a3a'], crystal: ['💎', '#7fd4ff'], dark: ['🌑', '#8a6ad8'],
    ancient: ['🏛️', '#c9a24a'], galleries: ['⛏️', '#c08a4a'], lush: ['🌿', '#57b85a'], industrial: ['⚙️', '#8f9aa8'],
    frozen: ['❄️', '#8fd8f0'], ossuary: ['🦴', '#b9b2a0'], hideout: ['🥷', '#b0684a'], meteor: ['☄️', '#e0664a'],
  };
  const ugThemeTag = (key) => { const look = UG_THEME_LOOK[key], name = esc(ugThemeName(key)); return look ? `<span class="cc-ugth" style="--th:${look[1]}"><i>${look[0]}</i>${name}</span>` : name; };
  const ugThemeText = (key) => { const look = UG_THEME_LOOK[key], name = esc(ugThemeName(key)); return look ? `${look[0]} ${name}` : name; };
  // A run's tunnel odds ([key, chance] each, the likeliest first) on a line of their own: each tunnel's icon, fainter the
  // less likely it is, its name and chance on hover
  const ugOddsHTML = (odds) => {
    const top = Math.max(...odds.map(([, p]) => p));
    return `<div class="cc-ugodds" title="${esc(T().ugLaterTip)}">${odds.map(([k, p]) => {
      const look = UG_THEME_LOOK[k], name = ugThemeName(k);
      return `<span class="cc-ugodd" style="--th:${look ? look[1] : 'var(--line2)'};opacity:${(0.35 + (0.65 * p) / top).toFixed(2)}" title="${esc(`${name} ${Math.round(p * 100)}%`)}">${look ? look[0] : esc(name)}</span>`;
    }).join('')}</div>`;
  };
  const ugHM = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return T().shHM(Math.floor(m / 60), m % 60); };
  // Loot as icons: geodes from the legendary down, plates, fossils and shards, then items by the game's price
  function ugChips(sum, max = 9) {
    const L = UGC().LOOT, chips = [];
    const add = (src, title, n) => chips.push(`<span class="cc-ugi" title="${esc(title)}"><img src="${esc(src)}" alt="">${n > 1 ? `<small>×${big(n)}</small>` : ''}</span>`);
    for (const i of [4, 3, 2, 1, 0]) if (sum.geodes[i]) add(ugGeodeSrc(i), ugGeodeName(i), sum.geodes[i]);
    for (const p of sum.plates) add(ugGeodeSrc(p.t), tr(L.PLATES?.[p.type] || ''), 1);
    const fossils = {};
    for (const id of sum.fossils) fossils[id] = (fossils[id] || 0) + 1;
    for (const [id, n] of Object.entries(fossils)) add(itemSrc(UG_FOSSIL_ITEM[id] || 'old-amber'), rawName(+id), n);
    if (sum.shards) add(itemSrc('event-shard'), itemName('event-shard'), sum.shards);
    for (const [id, n] of Object.entries(sum.items).sort((a, b) => ugItemPrice(b[0]) - ugItemPrice(a[0]))) add(itemSrc(id), itemName(id), n);
    const more = chips.length - max;
    return `<div class="cc-ugl">${chips.slice(0, max).join('')}${more > 0 ? `<span class="cc-ugi cc-dim">+${more}</span>` : ''}${sum.money ? `<span class="cc-ugm">${big(sum.money)} ₽</span>` : ''}</div>`;
  }
  // Several of one species among these: each with its level and stat total on hover (a shiny one shows by its sprite)
  function ugTwins(mons) {
    const G = NS.Game, t = T(), by = new Map(), out = new Map();
    const total = (m) => { try { return Object.values(G.statsOf(m)).reduce((s, v) => s + (+v || 0), 0); } catch { return 0; } };
    for (const m of mons) { if (!by.has(m.id)) by.set(m.id, new Map()); by.get(m.id).set(m.uid, m); }
    for (const set of by.values()) if (set.size > 1) for (const m of set.values()) out.set(m.uid, t.ugTwinTip(+m.level || 1, total(m)));
    return out;
  }
  // Why one of the teams cannot go now, '' when it can: it left your PC, went today since, or is on a Candy Factory run
  // (the teams take it as it will go once the run ends)
  function ugOut(st, m, candy) {
    const t = T();
    const there = (() => { if (m && m.lent) return true; try { if (NS.Game.getMon(m.uid)) return true; } catch {} try { return ugLentPool().some((x) => x && String(x.uid) === String(m.uid)); } catch { return false; } })();
    return !there ? t.ugOutGone : st.used[m.uid] ? t.ugOutUsed : candy.has(m.uid) ? t.ugOutCandy : '';
  }
  // A team as tiles: each one's sprite with its rank, name and level (slim: the level on hover only), marking who leaves
  // the party or the buddy spot (the game takes them out when sent) or is on a Candy Factory run; faded, who cannot go
  // now (why, as ugOut has it; else who is on a Candy Factory run), all of it on hover
  function ugTeamHTML(mons, twins, why = null, slim = false) {
    const t = T(), S = NS.Game.S, party = new Set(S.team || []), buddy = S.buddy?.uid, candy = ugCandy();
    return `<div class="cc-ugmems">${mons.map((m) => {
      const tag = candy.has(m.uid) ? t.ugInCandy : party.has(m.uid) ? t.ugInParty : buddy && m.uid === buddy ? t.ugBuddy : '', tw = twins?.get(m.uid), r = rankOf(m);
      const out = why ? why(m) : candy.has(m.uid) ? tag : '';
      // v4.3：好友借出的宝可梦在图标上标「借」，名字下方写向谁借的
      const lentTag = m.lent ? (typeof t.btLentTag === 'function' ? t.btLentTag(String(m.lent.name || '').split('#')[0]) : '借') : '';
      const tip = [rawName(m.id), tw || `Lv.${+m.level || 1}`, m.shiny && t.monShiny, r && t.rankTip(RANKS[r] || r), lentTag, out || tag].filter(Boolean).join(' · ');
      const sub = `${slim ? '' : `Lv.${+m.level || 1}`}${tag ? `<em>${tag}</em>` : ''}${lentTag ? `<em class="cc-lent-tag">${esc(lentTag)}</em>` : ''}`;
      return `<span class="cc-ugmem${out ? ' cc-ugout' : ''}" title="${esc(tip)}"><span class="cc-pic">${spr(m.id, 30, 26, !!m.shiny)}${shinyBadge(m)}${rankBadge(r)}${m.lent ? `<i class="cc-lent">借</i>` : ''}</span><span><b>${nameOf(m.id)}</b>${sub ? `<small>${sub}</small>` : ''}</span></span>`;
    }).join('')}</div>`;
  }
  // Each bay once: a free one as a line, with what its team as it stands gets on known seeds on the run it leaves on
  // (ugNextRun: the k-th of the plan's order, else the next); one out with its expedition (where it is, its team, what is
  // still to come, all of it once back), as the game settled it: the floors its result holds as collecting checks them
  // (ugTop)
  function ugTodayHTML(st) {
    const t = T(), now = NS.Game.time(), name = (key) => (key ? ugThemeText(key) : t.ugUnknownTheme);
    // Times on the game's clock, which may run off the device's
    const rows = ugBays(st).map((b) => {
      const s = b.slot;
      if (!s) {
        const run = ugNextRun(st, b), nth = run ? run.n - ugSeedNext(st) + 1 : 0;
        return `<div class="cc-kv"><span>${t.ugBay(b.bay + 1)} · ${name(b.next)}</span><b class="cc-okc">${t.ugFree}</b></div>${run
          ? `<div class="cc-ugfoot"><span class="cc-ugn" title="${esc(nth > 1 ? t.ugIfNthTip : t.ugIfNextTip)}">${nth > 1 ? t.ugIfNth(nth, run.floors) : t.ugIfNext(run.floors)}</span>${ugChips(run.sum)}</div>` : ''}`;
      }
      if (!s.res || !Array.isArray(s.mons)) {
        const state = b.prog?.done ? `<b class="cc-okc">${t.ugBack}</b>` : `<b>${t.ugIn(ugHM(s.end - now))}</b>`;
        return `<div class="cc-kv"><span>${t.ugBay(b.bay + 1)} · ${name(s.theme)}<small>${t.ugThen(name(b.next))}</small></span>${state}</div>`;
      }
      let p = null, floors = Math.max(0, Math.floor(+s.res.floors || 0));
      try { p = NS.Underground.progress(s); } catch {}
      try { const top = ugTop(s); if (Number.isInteger(top)) floors = top; } catch {}
      const at = p ? Math.min(p.floor, floors) : 0, loot = Array.isArray(s.res.loot) ? s.res.loot : [];
      const state = p?.done ? `<b class="cc-ugd cc-okc">${t.ugBack}</b>` : `<b class="cc-ugd">${t.ugFloor(at, floors)}</b>`;
      const legend = p?.done ? [] : loot.flatMap((list, i) => (i >= at && i < floors ? list.filter((x) => (x.k === 'geode' || x.k === 'plate') && x.t >= 3).map((x) => ({ f: i + 1, t: x.t })) : []));
      const sum = ugPaid(s, p?.done ? ugTally(loot, at) : ugTally(loot.map((list, i) => (i >= at ? list : [])), floors));
      const sub = [!p?.done && t.ugIn(ugHM(s.end - now)), t.ugThen(name(b.next))].filter(Boolean).join(' · ');
      return `<div class="cc-ugs"><div class="cc-ughd"><b>${t.ugBay(b.bay + 1)} · ${ugThemeTag(s.theme)}</b>${state}</div><small class="cc-ugsub">${sub}</small>${ugTeamHTML(s.mons)}${legend.length ? ugLegendHTML(legend) : ''}
<div class="cc-ugfoot"><span class="cc-ugn">${p?.done ? t.ugGot : t.ugStill}</span>${ugChips(sum)}</div></div>`;
    }).join('');
    const eta = `<button type="button" class="cc-radd cc-eta-btn${ugEtaOn ? ' cc-on' : ''}" data-ug-eta aria-pressed="${ugEtaOn}" title="${esc(t.ugEtaTip)}">${esc(t.ugEta)}：${esc(ugEtaOn ? t.ugEtaOn : t.ugEtaOff)}</button>`;
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugToday}</span><span class="cc-meta">${t.ugLeft(st.left, st.perDay)}</span>${eta}${helpBtn('ugToday')}</div>${rows}</div>`;
  }
  // ---- 十次排班（蛛核心）：今日最多十趟的派遣顺序与队伍；每趟显示队伍图标、预计掉落，并能一键应用 ----
  const ugTenRewardSum = (r) => {
    const w = Array.isArray(r?.rewards) ? r.rewards : [];
    const geodes = [w[4], w[3], w[2], w[1], w[0]].map((n) => Number(n) || 0);
    const items = { ...(r?.itemMap || {}) };
    if (Number(w[5]) > 0 && !items['rare-candy']) items['rare-candy'] = Number(w[5]);
    return {
      geodes, plates: [], fossils: (Array.isArray(r?.fossils) ? r.fossils : []).filter((id) => Number.isFinite(+id) && +id > 0),
      shards: Number(w[7]) || 0, items, money: Number(w[9]) || 0,
    };
  };
  const ugTenHolds = (st, a) => {
    const team = ugTeamOf(a.bay), uids = (a.mons || []).map((m) => m.uid);
    return team.length === uids.length && uids.every((u) => team.includes(u)) && ugFromOf(st, a.bay) === a.result?.start;
  };
  function ugTenHTML(st) {
    const t = T(), plan = ugBest.plan, scs = plan.schedules?.scenarios || [];
    const scIdx = Math.max(0, Math.min(Number(plan.scenario) || 0, Math.max(0, scs.length - 1)));
    if (plan.scenario !== scIdx) plan.scenario = scIdx;
    const sc = scs[scIdx];
    if (!sc) return `<div class="cc-empty">${ugBest.pool < 3 ? t.ugNoTeam : t.ugNoBay}</div>`;
    const bays = ugBays(st), candy = ugCandy(), why = (m) => ugOut(st, m, candy);
    // 当前趟的编号必须取实时存档里的下一个编号（出发后会变），不能沿用计划生成时缓存的 currentRunN
    const n0 = ugSeedNext(st);
    const sends = sc.actions.map((a, i) => ({ a, i })).filter(({ a }) => a.kind === 'send');
    if (!sends.length) return `<div class="cc-empty">${t.ugNoBay}</div>`;
    const twins = ugTwins(sends.flatMap(({ a }) => a.mons || [])), seeded = ugSeeded();
    let html = '';
    if (ugBest.day !== st.day) html += `<div class="cc-ugn cc-ugy cc-ugredo">${t.ugTeamsStale}</div>`;
    if (ugTenNote) html += `<div class="cc-ugn cc-ugy cc-ugredo">${esc(ugTenNote)}</div>`;
    for (const sk of plan.autoSkippedDeep || []) html += `<div class="cc-ugn cc-ugy">🤖 ${esc(t.ugTenSkip(sk.bay + 1, sk.theme, sk.reason || ''))}</div>`;
    if (plan.lentSwaps) { const ls = plan.lentSwaps; html += `<div class="cc-ugn${ls.lent ? '' : ' cc-ugy'}">${esc(ls.lent ? t.ugLentScan(ls.lent, ls.tried, ls.applied, ls.failed) : t.ugLentNoPool)}</div>`; }
    // 手工换人下拉：候选按战力排序，最多列出前 100 只（已选中的总会包含）
    const mpool = (() => { try { return ugManualPool(); } catch { return []; } })();
    const mlabel = (m) => `${rawName(m.id)} Lv.${+m.level || 1}${m.rank ? ` ${RANKS[+m.rank] || m.rank}阶` : ''}${m.lent ? ' 借' : ''}${m.shiny ? ' ✦' : ''}`;
    const mopt = (sel) => {
      const list = mpool.slice(0, 100), ids = new Set(list.map((m) => String(m.uid)));
      if (sel && !ids.has(String(sel))) { const extra = mpool.find((m) => String(m.uid) === String(sel)) || (() => { try { return ugManualFindMon(sel); } catch { return null; } })(); if (extra) list.push(extra); }
      return list.map((m) => `<option value="${esc(String(m.uid))}"${String(m.uid) === String(sel) ? ' selected' : ''}>${esc(mlabel(m))}</option>`).join('');
    };
    // 第三格「借出位」：只列好友借出的宝可梦，外加「自动遍历（收益最高）」
    // 盒子位：只列电脑里自己的精灵（不含好友借出的）
    const mownOpt = (sel) => {
      const own = mpool.filter((m) => m && !m.lent);
      const list = own.slice(0, 100), ids = new Set(list.map((m) => String(m.uid)));
      if (sel && !ids.has(String(sel))) { const extra = own.find((m) => String(m.uid) === String(sel)); if (extra) list.push(extra); }
      return list.map((m) => `<option value="${esc(String(m.uid))}"${String(m.uid) === String(sel) ? ' selected' : ''}>${esc(mlabel(m))}</option>`).join('');
    };
    const mlentOpt = (sel) => {
      const lentList = (() => { try { return ugLentPool().filter((m) => m && m.uid != null); } catch { return []; } })();
      const cur = sel && sel !== '__auto__' ? lentList.find((m) => String(m.uid) === String(sel)) : null;
      return `<option value="__auto__"${!sel || sel === '__auto__' ? ' selected' : ''}>${esc(t.ugManualAutoLent)}</option>`
        + lentList.map((m) => `<option value="${esc(String(m.uid))}"${String(m.uid) === String(sel) ? ' selected' : ''}>${esc(mlabel(m))}</option>`).join('')
        + (sel && sel !== '__auto__' && !cur ? `<option value="${esc(String(sel))}" selected>${esc(t.ugManualAutoLentOther || '借出精灵')}</option>` : '');
    };
    html += '<div class="cc-ugs">' + sends.map(({ a, i }) => {
      const r = a.result || {}, bay = bays.find((b) => b.bay === a.bay), runN = a.runN;
      // 当前空闲且下一矿道已定的栏位：直接显示游戏里实际看到的矿道主题（不显示过期计划里抽到的分支）
      const liveTh = bay && !bay.slot && bay.next ? bay.next : '';
      const showTh = liveTh || a.th;
      const cur = runN === n0, spent = runN < n0, team = a.mons || [], uids = team.map((m) => m.uid);
      const freeBay = !!bay && !bay.slot;
      const canTeam = team.length === 3 && new Set(uids).size === 3 && ugStepOk(st, { mons: team });
      let blocked = '';
      if (spent) blocked = t.ugTenSpent;
      else if (!cur) blocked = t.ugTenNext;
      else if (ugJob) blocked = t.ugTenRunning;
      else if (st.left <= 0) blocked = t.ugTenNoLeft;
      else if (!freeBay) blocked = t.ugTenCollect;
      else if (!canTeam) blocked = t.ugApplyStale;
      const applied = cur && !blocked && ugTenHolds(st, a);
      const stepOpt = (plan.steps || []).find((x) => x.runN === a.runN && x.mons && x.mons.length === team.length && x.mons.every((m, j) => m?.uid === team[j]?.uid));
      const startOpts = (a.startOptions || stepOpt?.startOptions || []).filter((o) => o && Number.isFinite(Number(o.start)));
      const sum = ugTenRewardSum(r);
      const hasLoot = sum.geodes.some(Boolean) || sum.shards || sum.money || sum.fossils.length || Object.keys(sum.items).length;
      const about = !seeded || !a.verified;
      const mins = Math.max(1, Math.ceil((Number(r.duration) || 0) / 60000));
      const sub = [`#${runN}`, !a.verified ? t.ugTenEst : '', t.ugTenDur(mins)].filter(Boolean).join(' · ');
      const apply = applied ? doneHTML(t.btApplied)
        : `<button type="button" class="cc-radd" data-ug-ten-apply="${i}" title="${esc(blocked || t.ugTenApplyTip(r.start))}"${blocked ? ' disabled' : ''}>${t.ugTenApply}</button>`;
      const state = cur ? (applied ? t.btApplied : t.ugNowTag) : spent ? t.ugTenSpent : t.ugTenNext;
      const swapNote = a.lentSwap && a.lentSwap.to ? `<div class="cc-ugn cc-ugy">${esc(t.ugLentSwap(a.lentSwap.from?.name || '', a.lentSwap.to?.name || '', a.lentSwap.gain))}</div>` : '';
      // 手工换人 + 重新计算这一趟收益（原计划结果保留在上面）
      const mkey = ugManualKeyOf(a), mst = ugManualGet(a);
      const mres = (() => {
        if (!mst.res) return '';
        const planSum = ugTenRewardSum(a.result || {}), planDepth = Math.max(0, Number(a.result?.depth) || 0);
        const { add: mAdd, sub: mSub } = ugSumDiff(planSum, mst.res.sum);
        const hasAdd = ugSumHas(mAdd), hasSub = ugSumHas(mSub), dF = mst.res.floors - planDepth;
        const fdiff = dF === 0 ? t.ugManualSameFloor : (dF > 0 ? `层数 +${dF}` : `层数 −${-dF}`);
        const bestNote = mst.bestLent ? ` · ${t.ugManualBest ? t.ugManualBest(mst.bestLent.name, mst.bestLent.count, mst.bestLent.slot) : ''}` : '';
        // 手工结果的一键应用：仅当前趟、栏位空闲、队伍还能派时可用
        const mt = (mst.res.team || []).map((u) => { try { return ugManualFindMon(u); } catch { return null; } });
        const mOk = mt.length === 3 && mt.every(Boolean) && ugStepOk(st, { mons: mt });
        let mBlocked = '';
        if (spent) mBlocked = t.ugTenSpent; else if (!cur) mBlocked = t.ugTenNext; else if (ugJob) mBlocked = t.ugTenRunning;
        else if (st.left <= 0) mBlocked = t.ugTenNoLeft; else if (!freeBay) mBlocked = t.ugTenCollect; else if (!mOk) mBlocked = t.ugApplyStale;
        const mApplied = cur && !mBlocked && (() => { try { const tm = ugTeamOf(a.bay), want = (mst.res.team || []).map(String); return tm.length === want.length && want.every((u) => tm.some((x) => String(x) === u)) && ugFromOf(st, a.bay) === mst.res.start; } catch { return false; } })();
        const mApply = mApplied ? doneHTML(t.btApplied) : `<button type="button" class="cc-radd" data-ug-mapply="${esc(mkey)}" title="${esc(mBlocked || t.ugManualApplyTip)}"${mBlocked ? ' disabled' : ''}>${esc(t.ugManualApply)}</button>`;
        return `<div class="cc-ugfoot cc-ugmres"><span class="cc-ugn cc-ugm-tag">${esc(t.ugManualLabel)}</span><b class="cc-ugd">${t.ugReach(mst.res.start, mst.res.floors)}</b><span class="cc-ugn">原 ${planDepth} 层 → 手工 ${mst.res.floors} 层（${fdiff}）${esc(bestNote)}</span></div>`
          + `<div class="cc-ugfoot cc-ugmdiff"><b class="cc-ugm-more">${esc(t.ugManualMore)}</b>${hasAdd ? ugChips(mAdd, 12) : `<span class="cc-ugn">${esc(t.ugManualNone)}</span>`}</div>`
          + `<div class="cc-ugfoot cc-ugmdiff"><b class="cc-ugm-less">${esc(t.ugManualLess)}</b>${hasSub ? ugChips(mSub, 12) : `<span class="cc-ugn">${esc(t.ugManualNone)}</span>`}</div>`
          + (!hasAdd && !hasSub && dF === 0 ? `<div class="cc-ugn">${esc(t.ugManualSame)}</div>` : '')
          + `<div class="cc-ugfoot cc-ugmact">${mApply}</div>`
          + (mBlocked && cur ? `<div class="cc-ugn cc-ugy">${esc(mBlocked)}</div>` : '');
      })();
      // 三格任意一格可自由切换为「借出位」（单选框）：借出位只选好友借出的（默认自动遍历最优），另外两格是盒子位（电脑里自己的精灵）
      const mslot = Math.min(2, Math.max(0, Number(mst.slot) | 0));
      const gname = `ugms-${esc(mkey)}`;
      const slotCell = (k) => {
        const isLent = k === mslot;
        return `<div class="cc-ugmslot${isLent ? ' is-lent' : ''}">`
          + `<label class="cc-ugmradio" title="${esc(t.ugManualPickTip(k + 1))}"><input type="radio" name="${gname}" data-ug-mpick="${k}" data-ug-mkey="${esc(mkey)}"${isLent ? ' checked' : ''}><span>${k + 1} ${esc(isLent ? t.ugManualSlotLent : t.ugManualSlotBox)}</span></label>`
          + (isLent
            ? `<select class="cc-ugmsel cc-ugmlent" data-ug-mlent="${esc(mkey)}" aria-label="${esc(t.ugManualLentCol)}" title="${esc(t.ugManualLentColTip || '')}">${mlentOpt(mst.lent)}</select>`
            : `<select class="cc-ugmsel cc-ugmbox" data-ug-mbox="${k}" data-ug-mkey="${esc(mkey)}" aria-label="${esc(t.ugManualBoxCol)} ${k + 1}" title="${esc(t.ugManualBoxColTip || '')}">${mownOpt(mst.box[k])}</select>`)
          + `</div>`;
      };
      const manual = `<div class="cc-ugmanual">`
        + `<div class="cc-ugmsels">`
        + [0, 1, 2].map(slotCell).join('')
        + `<button type="button" class="cc-radd cc-ugmrun" data-ug-manual-run="${esc(mkey)}"${mst.busy ? ' disabled' : ''}>${esc(mst.busy ? t.ugManualBusy : t.ugManualCalc)}</button>`
        + `<button type="button" class="cc-radd cc-ugmauto" data-ug-manual-auto="${esc(mkey)}"${mst.busy ? ' disabled' : ''} title="${esc(t.ugManualAutoTip || '')}">${esc(t.ugManualAutoAll || '自动遍历三格')}</button>`
        + `</div>`
        + (mst.err ? `<div class="cc-ugn cc-ugy">${esc(mst.err)}</div>` : '')
        + mres
        + (!mst.res && !mst.err && !mst.busy ? `<div class="cc-ugn">${esc(t.ugManualNote)}</div>` : '')
        + `</div>`;
      const startRow = startOpts.length > 1 ? `<div class="cc-ugstarts"><span class="cc-ugn">${esc(t.ugStartPick)}</span>${startOpts.map((o) => {
        const s = Math.max(1, Number(o.start) || 1), d = Math.max(0, Number(o.depth) || 0), sel = s === Math.max(1, Number(r.start) || 1);
        return `<button type="button" class="cc-radd cc-ugstart${sel ? ' cc-sel' : ''}" data-ug-ten-apply="${i}" data-ug-ten-start="${s}" title="${esc(t.ugStartPickTip(s, d))}"${blocked ? ' disabled' : ''}>${s}→${d}</button>`;
      }).join('')}</div>` : '';
      return `<div class="cc-uga${cur && !spent ? ' cc-ugnow' : ''}"><div class="cc-ugw">
<div class="cc-ughd"><b>${esc(t.ugTenTrip(a.tripNum || (runN - n0 + 1)))}</b><span class="cc-pill">${esc(t.ugBay(a.bay + 1))}</span>${ugThemeTag(showTh)}<span class="cc-pill${cur && !spent ? ' cc-gold' : ''}">${esc(state)}</span><b class="cc-ugd" title="${esc(about ? t.ugReachLaterTip : t.ugReachTip)}">${t.ugReach(Math.max(1, Number(r.start) || 1), Math.max(0, Number(r.depth) || 0), about)}</b></div>
<div class="cc-ugsub">${esc(sub)}</div>
${ugTeamHTML(team, twins, why, true)}
${startRow}
<div class="cc-ugfoot">${hasLoot ? ugChips(sum) : ''}${apply}</div>
${blocked && cur ? `<div class="cc-ugn cc-ugy">${esc(blocked)}</div>` : ''}
${swapNote}
${manual}
</div></div>`;
    }).join('') + '</div>';
    return html;
  }
  // What to send (ugPlanHTML): a team for each bay whose next tunnel is known. A Pokémon that cannot go now shows faded,
  // why on hover (ugOut). A bay that has drawn a tunnel since while runs are left today asks to work it out again, as
  // does an expedition leaving out of the plan's order on known seeds (the runs after it changed).
  function ugTeamsHTML(st) {
    const t = T();
    const btn = ugJob ? `<button type="button" class="cc-radd" data-ug="stop">${t.ugStop}</button>`
      : `<button type="button" class="cc-radd" data-ug="plan" title="${esc(t.ugTeamsNone)}"${st.left ? '' : ' disabled'}>${ugBest ? t.ugRecalc : t.ugCalc}</button>`;
    let body = '', bar = '';
    if (ugJob) {
      const p = (ugJob.shown = Math.max(ugJob.shown || 0, Math.min(99, Math.round((100 * ugJob.done) / Math.max(1, ugJob.total)))));
      bar = `<div class="cc-empty">${ugJob.waits ? t.simWaits : !ugJob.workers ? t.ugCalcing(p) : ugJob.workers > 1 ? t.ugTenWorkers(p, ugJob.workers) : t.ugCalcing(p)}</div><div class="cc-bar"><i style="width:${p}%"></i></div>`;
      // v4.3：重新计算期间保留上一次算出的推荐队伍，算完再替换
      if (ugBest?.plan?.ten && ugBest.day === st.day) body = `<div class="cc-empty">${t.ugTenKeep}</div>` + ugTenHTML(st);
    } else if (!ugBest) body = st.left ? '' : `<div class="cc-empty">${t.ugNoneLeft}</div>`;
    else if (ugBest.failed) body = `<div class="cc-empty">${t.ugPlanFail}</div>`;
    else if (ugBest.plan?.ten) body = ugTenHTML(st);
    else if (!ugBest.plan) body = `<div class="cc-empty">${ugBest.pool < 3 ? t.ugNoTeam : t.ugNoBay}</div>` + (ugTenNote ? `<div class="cc-ugn cc-ugy">${esc(ugTenNote)}</div>` : '');
    else {
      const bays = ugBays(st), live = ugLive(st), go = ugGoNow(st, bays, live), candy = ugCandy(), why = (m) => ugOut(st, m, candy);
      const twins = ugTwins([...ugBest.plan.steps, ...(ugBest.plan.later || [])].flatMap((x) => x.mons || [])), note = (s) => `<div class="cc-ugn cc-ugy cc-ugredo">${s}</div>`;
      // On known seeds the plan foresees each run leaving in its order, the tunnels they draw too: it asks to work it out
      // again once one leaves out of it, once one of its Pokémon is no longer as it was worked out, or once the round is
      // out (when every bay is back, its tunnels all known)
      const redo = ugBest.day !== st.day ? t.ugTeamsStale : !st.left ? '' : live.moved ? t.ugMoved : live.changed ? t.ugChanged
        : ugBest.n == null ? (live.since ? t.ugReplan : '') : live.steps.length ? '' : t.ugRoundOut;
      body = (redo ? note(redo) : '')
        + (st.left ? ugPlanHTML(st, bays, live, go, twins, why) : `<div class="cc-empty">${t.ugNoneLeft}</div>`);
    }
    const meta = ugBest?.plan?.ten ? `<span class="cc-meta">${esc(t.ugTenTag)} · ${esc(t.ugTenAuto)}</span>` : '';
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugPlan}</span>${meta}${helpBtn('ugPlan')}${btn}</div>${bar}${body}</div>`;
  }
  // What to send (ugLive): each planned bay with its tunnel and team, marked to send now or once back, numbered on known
  // seeds in the order to send them (gone once one leaves out of it), with its start floor and the floors it gets to and,
  // on its number, what it brings (exact while sent in that order, an estimate on server seeds). Then on known seeds the
  // day's later runs (ugDayPlan), numbered as they leave from now, round after round once every bay is back, each with
  // the bay likely to send it, its tunnel's odds and the floors it gets to on them (estimates) and its team; still there
  // once the plan's bays have all left. Any runs left today beyond these go to tunnels the bays draw as they leave, so
  // they are worked out then.
  function ugPlanHTML(st, bays, live, go, twins, why) {
    const t = T(), { steps } = live, exact = ugBest.n != null;
    const n = ugSeedNext(st), later = (ugBest.plan.later || []).filter((h) => h.seed >= n);
    if (!steps.length && !later.length) return '';
    // A row's floors at its right, from its start floor to those it gets to: exact on known seeds while sent in the plan's
    // order, with what the run brings by its number under its team; else an estimate; none once the order is broken
    const deep = (s, f, tip, about = false) => `<b class="cc-ugd" title="${esc(tip)}">${t.ugReach(s, f, about)}</b>`;
    const row = (head, tag, body, now, right = '') => `<div class="cc-uga${now ? ' cc-ugnow' : ''}"><div class="cc-ugw"><div class="cc-ughd"><b>${head}</b>${tag}${right}</div>${body}</div></div>`;
    let html = steps.map((x, i) => {
      const b = bays.find((y) => y.bay === x.bay), out = !!b?.slot && !b.prog?.done, bay = t.ugBay(x.bay + 1), first = go.includes(x);
      const tag = first ? `<span class="cc-pill cc-gold" title="${esc(t.ugSendTo(bay))}">${t.ugNowTag}</span>`
        : out ? `<span class="cc-pill" title="${esc(t.ugBackTo(bay))}">${t.ugBackTag}</span>` : '';
      const [apply, note] = x.mons ? ugApplyHTML(st, x, out) : ['', ''];
      const loot = exact && !live.moved && x.sum ? ugChips(x.sum) : '';
      const right = !x.mons || (exact && live.moved) ? '' : exact ? deep(x.start, x.floors, t.ugReachTip) : deep(x.start, x.floors, t.ugReachAboutTip, true);
      const body = x.mons ? `${ugTeamHTML(x.mons, twins, why, true)}${loot || apply ? `<div class="cc-ugfoot">${loot}${apply}</div>` : ''}${note}` : `<div class="cc-ugn">${t.ugAny}</div>`;
      return row([exact && t.ugNth(i + 1), bay, ugThemeTag(x.th)].filter(Boolean).join(' · '), tag, body, first, right);
    }).join('');
    // Each round under its line, but the first one left once the plan's bays have all left
    let round = steps.length ? 1 : later[0].round;
    for (const h of later) {
      if (h.round !== round) { round = h.round; html += `<div class="cc-ugh cc-uglater"><b>${t.ugRound}</b></div>`; }
      // A tunnel it surely goes to in the head, as for the plan's bays; else those it may go to on a line of their own
      const sure = h.odds.length === 1 ? h.odds[0][0] : null;
      html += row([t.ugNth(h.seed - n + 1), h.bay != null && t.ugBay(h.bay + 1), sure && ugThemeTag(sure)].filter(Boolean).join(' · '), '', `${sure ? '' : ugOddsHTML(h.odds)}${ugTeamHTML(h.mons, twins, why, true)}`, false, deep(h.start, h.floors, t.ugReachLaterTip, true));
    }
    const more = live.more - later.length;
    return `<div class="cc-ugs">${html}${more > 0 ? `<div class="cc-ugn">${t.ugMore(more)}</div>` : ''}</div>`;
  }
  // The floors of an expedition's legendary and Supreme geodes ({ f, t } each), by the game's icon for each tier
  const ugLegendHTML = (list) => [4, 3].map((i) => list.filter((x) => x.t === i).map((x) => x.f)).map((fs, j) => (fs.length
    ? `<div class="cc-ugleg" title="${esc(ugGeodeName(4 - j))}"><img src="${esc(ugGeodeSrc(4 - j))}" alt="">${esc(T().ugFloors(fs.join(lang === 'zh' ? '、' : ', '), fs.length))}</div>` : '')).join('');
  // ---- The runs left today, ahead: the geodes each brings (known seeds) ----
  // Each run left today leaves on its number (the k-th from now on S.under.n + k), which fixes its loot whatever the team
  // and tunnel (the port's ugLoot): its geodes by tier (a plate not had yet comes as the plate, so it is left out), the
  // legendary and Supreme ones by floor. A run the plan sends counts the floors its team gets there (exact while sent in
  // the plan's order), a later run of the day's plan the floors its team gets there on its tunnel's odds (ugDayPlan);
  // any other down to your deepest floor yet, UG_AHEAD floors at least, from its own best start: the one whose geodes
  // come to the most shards (ugGeodeW), the shallower of equals. Each row names the floor it starts from, one with no
  // team the floor it counts down to as well: a team's depth turns on its start (its foes and draws begin there, ugPlan),
  // so that start is a guess the plan's runs settle.
  const UG_AHEAD = 50;
  let ugAheadMemo = { stamp: '', map: new Map() };
  // A run's geodes on its number from a start floor to a floor: { g: the count by tier, top: the legendary and Supreme
  // ones by floor }, null without the port. Cached as ugExpect is.
  function ugAheadGeodes(n, start, to, themeKey) {
    const E = btEngine();
    if (!E?.ugLoot) return null;
    const U = NS.Game.S.under || {}, stamp = [Math.floor(Date.now() / 60000), ADV()?.unlocked, (U.slots || []).length, Object.keys(U.plates || {}).length, ugMegaOpen()].join('|');
    if (ugAheadMemo.stamp !== stamp) ugAheadMemo = { stamp, map: new Map() };
    const key = `${n}|${start}|${to}|${themeKey || ''}`;
    if (!ugAheadMemo.map.has(key)) {
      let out = null;
      try {
        const G = NS.Game, loot = E.ugLoot(to, NS.Underground.themeOf(themeKey || UGC().THEMES[0].key), start, n);
        const sum = ugTally(loot, Math.max(0, Math.floor(to))), keep = [];
        // 已经拥有的石板在领取时会折算成对应档位晶洞，先按游戏规则折算
        for (const p of sum.plates) {
          if (U.plates?.[p.type] || (NS.FORMS?.plateForm && G.owns?.(NS.FORMS.plateForm(p.type)))) { if (sum.geodes[p.t] != null) sum.geodes[p.t]++; }
          else keep.push(p);
        }
        sum.plates = keep;
        const g = [...sum.geodes], top = [];
        loot.forEach((list, i) => { for (const x of list) if (x.k === 'geode' && x.t >= 3) top.push({ f: i + 1, t: x.t }); });
        out = { g, top, sum };
      } catch {}
      ugAheadMemo.map.set(key, out);
    }
    return ugAheadMemo.map.get(key);
  }
  // ---- v4.3：今日收益统计（替换原「接下来的收益」）----
  // 预计今日总收益 = 今日已领取（记录里的已完成趟次）＋ 探险中/已回来待领取的队伍（掉落已由编号定好）＋ 计算结果里今天剩余的派遣计划
  // 今日已获取 = 今日已领取趟次的实际掉落；全部掉落按编号固定序列还原（与 ugAheadGeodes 同一套），还原不了时退回记录里的晶洞数
  const ugSumEmpty = () => ({ geodes: [0, 0, 0, 0, 0], plates: [], fossils: [], shards: 0, items: {}, money: 0 });
  const ugSumAdd = (a, b) => {
    if (!b) return a;
    for (let i = 0; i < 5; i++) a.geodes[i] += Number(b.geodes?.[i]) || 0;
    if (Array.isArray(b.plates)) a.plates.push(...b.plates);
    if (Array.isArray(b.fossils)) a.fossils.push(...b.fossils);
    a.shards += Number(b.shards) || 0;
    for (const [k, v] of Object.entries(b.items || {})) a.items[k] = (a.items[k] || 0) + v;
    a.money += Number(b.money) || 0;
    return a;
  };
  const ugSumHas = (s) => !!(s.money || s.shards || s.fossils.length || s.plates.length || Object.keys(s.items).length || s.geodes.some(Boolean));
  // 两组掉落和的差值：add 是多了什么、sub 是少了什么（同为 sum 结构，可直接 ugChips 显示）
  const ugSumDiff = (before, after) => {
    const add = ugSumEmpty(), sub = ugSumEmpty();
    for (let i = 0; i < 5; i++) {
      const d = (Number(after?.geodes?.[i]) || 0) - (Number(before?.geodes?.[i]) || 0);
      if (d > 0) add.geodes[i] = d; else if (d < 0) sub.geodes[i] = -d;
    }
    const cnt = (list, key) => { const m = new Map(); for (const x of list || []) { const k = key(x); m.set(k, [...(m.get(k) || []), x]); } return m; };
    // plates（按 type + 档位）
    const pk = (p) => `${p.type}:${p.t ?? ''}`;
    const pBefore = cnt(before?.plates, pk), pAfter = cnt(after?.plates, pk);
    for (const [k, xs] of pAfter) { const d = xs.length - (pBefore.get(k)?.length || 0); for (let i = 0; i < d; i++) add.plates.push(xs[i]); }
    for (const [k, xs] of pBefore) { const d = xs.length - (pAfter.get(k)?.length || 0); for (let i = 0; i < d; i++) sub.plates.push(xs[i]); }
    // fossils（按物种 id）
    const fBefore = cnt(before?.fossils, (x) => String(x)), fAfter = cnt(after?.fossils, (x) => String(x));
    for (const [k, xs] of fAfter) { const d = xs.length - (fBefore.get(k)?.length || 0); for (let i = 0; i < d; i++) add.fossils.push(xs[i]); }
    for (const [k, xs] of fBefore) { const d = xs.length - (fAfter.get(k)?.length || 0); for (let i = 0; i < d; i++) sub.fossils.push(xs[i]); }
    // shards / money
    const ds = (Number(after?.shards) || 0) - (Number(before?.shards) || 0);
    if (ds > 0) add.shards = ds; else if (ds < 0) sub.shards = -ds;
    const dm = Math.round(((Number(after?.money) || 0) - (Number(before?.money) || 0)) * 100) / 100;
    if (dm > 0) add.money = dm; else if (dm < 0) sub.money = -dm;
    // items（按 id）
    const iKeys = new Set([...Object.keys(before?.items || {}), ...Object.keys(after?.items || {})]);
    for (const k of iKeys) {
      const d = (Number(after?.items?.[k]) || 0) - (Number(before?.items?.[k]) || 0);
      if (d > 0) add.items[k] = d; else if (d < 0) sub.items[k] = -d;
    }
    return { add, sub };
  };
  // 一支已派出队伍（探险中或已回来待领取）的全部掉落：取已确定的全部层数，石板按领取规则折算成已有晶洞
  function ugIncomeOfSlot(s) {
    const floors = Math.max(0, Math.floor(+s?.res?.floors || 0));
    let top = floors;
    try { const v = ugTop(s); if (Number.isInteger(v)) top = Math.max(0, Math.min(v, floors)); } catch {}
    let sum = ugSumEmpty();
    try { sum = ugSumAdd(sum, ugPaid(s, ugTally(Array.isArray(s.res?.loot) ? s.res.loot : [], top))); } catch {}
    try {
      const U = NS.Game.S.under || {}, keep = [];
      for (const p of sum.plates) {
        if (U.plates?.[p.type] || (NS.FORMS?.plateForm && NS.Game.owns?.(NS.FORMS.plateForm(p.type)))) sum.geodes[p.t] = (sum.geodes[p.t] || 0) + 1;
        else keep.push(p);
      }
      sum.plates = keep;
    } catch {}
    if (!ugMegaOpen()) sum.geodes[4] = 0;
    return sum;
  }
  function ugIncomeHTML(st) {
    if (!ugSeeded()) return '';
    const t = T(), n = ugSeedNext(st), sent = Math.max(0, +st.sent || 0), base = n - sent;
    const days = ugLogDays(trainerKey()), today = days.find((x) => x.d === st.day), runs = today?.runs || [];
    // 今天已派出的趟次（记录里的已完成 + 仍在栏位里的），按出发时间先后对应编号 base .. base+sent-1
    const atOf = (v) => { const x = +v || 0; return x > 0 ? x : 0; };
    const sentList = [];
    for (const r of runs) sentList.push({ at: atOf(r.at), run: r, slot: null });
    for (const s of st.slots) if (s && s.res) {
      let d = '';
      try { d = ugDayOf(s.start || undefined); } catch {}
      if (!d || d === st.day) sentList.push({ at: atOf(s.start), run: null, slot: s });
    }
    sentList.sort((a, b) => a.at - b.at);
    const seedOf = new Map();
    sentList.forEach((x, i) => seedOf.set(x, base + i));
    const got = ugSumEmpty(), out = ugSumEmpty();
    let gotN = 0, outN = 0;
    for (const x of sentList) {
      if (x.run) {
        gotN++;
        const r = x.run;
        let restored = null;
        try {
          const seed = seedOf.get(x), th = r.th, from = Math.max(1, +r.from || 1), floors = Math.max(0, +r.floors || 0);
          if (seed != null && th && floors >= from) restored = ugAheadGeodes(seed, from, floors, th)?.sum || null;
        } catch {}
        if (restored) ugSumAdd(got, restored);
        else { const g = ugSumEmpty(); if (Array.isArray(r.g)) r.g.forEach((c, i) => { if (i < 5) g.geodes[i] += Number(c) || 0; }); ugSumAdd(got, g); }
      } else {
        outN++;
        ugSumAdd(out, ugIncomeOfSlot(x.slot));
      }
    }
    // 计算结果里今天剩余（还没派）的趟次
    const plan = ugSumEmpty();
    let planN = 0;
    if (ugBest?.day === st.day) {
      const sc = ugBest.plan?.ten && ugBest.plan.schedules?.scenarios?.[ugBest.plan.scenario || 0];
      if (sc) for (const a of sc.actions || []) {
        if (a.kind !== 'send' || !(a.runN >= n)) continue;
        planN++;
        ugSumAdd(plan, ugTenRewardSum(a.result || {}));
      }
    }
    const total = ugSumAdd(ugSumAdd(ugSumEmpty(), got), out);
    ugSumAdd(total, plan);
    let html = `<div class="cc-sec"><div class="cc-label"><span>${t.ugIncome}</span><span class="cc-meta">${esc(t.ugIncomeMeta(gotN, outN, planN))}</span>${helpBtn('ugIncome')}</div>`;
    html += `<div class="cc-uga"><div class="cc-ugw"><div class="cc-ughd"><b>${t.ugIncomeTotal}</b><span class="cc-pill cc-gold">${esc(t.ugIncomeRuns(gotN + outN + planN))}</span></div>${ugSumHas(total) ? ugChips(total, 12) : `<div class="cc-ugn">${t.ugIncomeNone}</div>`}<div class="cc-ugn">${esc(t.ugIncomeBreak(gotN, outN, planN))}</div></div></div>`;
    html += `<div class="cc-uga"><div class="cc-ugw"><div class="cc-ughd"><b>${t.ugIncomeGot}</b><span class="cc-pill">${esc(t.ugIncomeRuns(gotN))}</span></div>${ugSumHas(got) ? ugChips(got, 12) : `<div class="cc-ugn">${t.ugIncomeNone}</div>`}</div></div>`;
    html += '</div>';
    return html;
  }
  // A bay's Apply and what to say under it: the button while the bay is free or back, its three can still go and it is
  // not set as planned (its team, and the start floor the game sends it from, or that floor still to pick once the
  // Underground screen shows: ugFromWant; else what to pick there when the team is in but that floor is not); a bay
  // out waits for it to be back, a three one of which is on a Candy Factory run waits for it to end (why on hover), and
  // a three one of which went or left the PC asks to work it out again
  function ugApplyHTML(st, x, away) {
    const t = T();
    if (away) return [`<button type="button" class="cc-radd" disabled title="${esc(t.ugApplyAway)}">${t.btApply}</button>`, ''];
    if (!ugStepOk(st, x)) {
      const wait = ugStepOk(st, x, true), why = wait ? t.ugOutCandy : t.ugApplyStale;
      return [`<button type="button" class="cc-radd" disabled title="${esc(why)}">${t.btApply}</button>`, wait ? '' : `<div class="cc-ugn cc-ugy">${esc(why)}</div>`];
    }
    const held = ugHolds(x), from = ugFromOf(st, x.bay) === x.start, soon = held && !from && ugFromWant.get(x.bay) === x.start;
    const note = held && !from ? `<div class="cc-ugn${soon ? '' : ' cc-ugy'}">${esc(soon ? t.ugFromSoon(x.start) : t.ugFromPick(x.start))}</div>` : '';
    return [held && (from || soon) ? doneHTML(t.btApplied) : `<button type="button" class="cc-radd" data-ug-apply="${x.bay}" title="${esc(t.ugApplyTip)}">${t.btApply}</button>`, note];
  }
  // A team's names, each kept whole when they wrap
  const ugNames = (mons) => mons.map((m) => `<i>${nameOf(m.id)}</i>`).join(lang === 'zh' ? '、' : ', ');
  // Geodes by tier as icons, the legendary first, each count past one after its icon
  const ugGeodeIcons = (g) => g.map((n, i) => [i, n]).filter(([, n]) => n > 0).reverse().map(([i, n]) => `<span class="cc-ugi" title="${esc(ugGeodeName(i))}"><img src="${esc(ugGeodeSrc(i))}" alt="">${n > 1 ? `<small>×${big(n)}</small>` : ''}</span>`).join('');
  // This trainer's expeditions on one game day (ugLogDays), the deepest first: the day ugLogAt holds, else the latest.
  // Times are when each left. Above them, the geodes the day's runs brought, once each of its runs has its geodes (a
  // run recorded before they were kept has none).
  function ugLogHTML() {
    const t = T(), days = ugLogDays(trainerKey()), loc = lang === 'zh' ? 'zh-CN' : 'en-US';
    if (!days.length) return `<div class="cc-sec"><div class="cc-label"><span>${t.ugLog}</span></div><div class="cc-empty">${t.ugLogNone}</div></div>`;
    const i = Math.max(0, days.findIndex((x) => x.d === ugLogAt)), { d, runs } = days[i];
    let today = '';
    try { today = NS.Underground.dayKey(); } catch {}
    const [y, m, dd] = d.split('-').map(Number), year = y !== +today.slice(0, 4) ? 'numeric' : undefined;
    const date = Number.isInteger(dd) ? new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString(loc, { year, month: 'short', day: 'numeric', timeZone: 'UTC' }) : d;
    const pager = `<div class="cc-pages cc-ugdays"><button class="cc-radd" type="button" data-uglog-page="1"${i < days.length - 1 ? '' : ' disabled'} aria-label="${t.ugLogPrev}">${ico('left')}</button><span>${t.ugLogDay(date, d === today)}</span><button class="cc-radd" type="button" data-uglog-page="-1"${i ? '' : ' disabled'} aria-label="${t.ugLogNext}">${ico('right')}</button></div>`;
    const time = (ms) => (ms > 0 ? new Date(ms).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '');
    const day = runs.every((e) => e.g) ? runs.reduce((sum, e) => sum.map((n, k) => n + e.g[k]), UG_GEODES.map(() => 0)) : null;
    const total = day ? `<div class="cc-ugtm cc-uglog"><b>${t.ugLogGeodes(day.reduce((a, n) => a + n, 0))}</b>${day.some(Boolean) ? `<span class="cc-ugl cc-uglg">${ugGeodeIcons(day)}</span>` : ''}</div>` : '';
    const rows = runs.map((e) => {
      // Its tunnel, start floor and time, each kept whole: beside its geodes they wrap between them, the dot ending a line
      const meta = [e.th && ugThemeText(e.th), e.from > 1 && t.ugStart(e.from), time(e.at)].filter(Boolean).map((s) => `<span>${s}</span>`).join('\u00a0· ');
      // The geodes it brought; nothing else of its loot
      const geodes = ugGeodeIcons(e.g || []);
      return `<div class="cc-ugtm cc-uglog"><span class="cc-ugsp">${e.mons.map((m) => `<span class="cc-pic">${spr(m.id, 30, 26, m.s)}${shinyBadge({ shiny: m.s })}${rankBadge(m.r)}</span>`).join('')}</span><b class="cc-ugd">${t.ugDeep(e.floors)}</b><span class="cc-ugnm">${ugNames(e.mons)}</span>${meta ? `<small class="cc-ugst">${meta}</small>` : ''}${geodes ? `<span class="cc-ugl cc-uglg">${geodes}</span>` : ''}</div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugLog}</span><span class="cc-meta">${t.ugRuns(runs.length)}</span></div>${pager}${total}${rows}</div>`;
  }
  // The fossils' next shiny (fossilShiny), the highest rate first, its regions named when the rates differ, and whether
  // the expeditions out bring it back
  function ugFossilHTML(st) {
    const f = fossilShiny(st);
    if (!f) return '';
    const t = T(), sep = lang === 'zh' ? '、' : ', ';
    const rows = f.groups.map((x) => {
      const sub = [f.groups.length > 1 && esc(x.regs.map(regionName).join(sep)), x.k <= f.out && t.ugFossilOut(f.out)].filter(Boolean).join(' · ');
      return `<div class="cc-kv"><span>${t.ugFossilNext}${sub ? `<small>${sub}</small>` : ''}</span><b${x.k <= f.out ? ' class="cc-okc"' : ''}>${t.ugFossilAt(x.k)}</b></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${t.ugFossil}</span><span class="cc-meta">${t.ugFossilN(f.n)}</span>${helpBtn('ugFossil')}</div>${rows}</div>`;
  }
  // The next UG_GEODE_SHOW gems of each geode the game has (ugGeodeNext; the Supreme one while Mega Evolution is open):
  // those the geodes you hold give now marked, as are a gem a tier above its geode and a Mega Stone besides (shown for
  // it); what each gives on hover
  const UG_GEODE_SHOW = 8;
  function ugGeodeHTML() {
    const t = T(), X = NS.Game.S.under, names = UGC()?.LOOT?.GEODES || [];
    const rows = UG_GEODES.map((_, i) => {
      if (!names[i] || (i === 4 && !ugMegaOpen())) return '';
      const next = ugGeodeNext(i, UG_GEODE_SHOW), held = Math.max(0, Math.floor(+X?.geodes?.[i] || 0));
      if (!next.length) return '';
      const cells = next.map((g, k) => {
        const type = g.key.split(':')[0], gem = t.puGem(t.typeNames[type] || type, g.tier);
        const tip = g.stone ? `${gem} · ${g.stone.shiny ? t.stoneShinyName(itemName(g.stone.key)) : itemName(g.stone.key)}` : gem;
        const cls = [k < held && 'cc-have', g.stone ? 'cc-stone' : g.tier > i && 'cc-top'].filter(Boolean).map((c) => ' ' + c).join('');
        return `<span class="cc-cell${cls}" title="${esc(tip)}"><img src="${esc(itemSrc(g.stone ? g.stone.key : `gem-${type}`))}" width="24" height="24" alt=""><small>${k + 1}</small></span>`;
      }).join('');
      return `<div class="cc-kv"><span>${esc(ugGeodeName(i))}</span>${held ? `<b>${t.ugGeodeHeld(held)}</b>` : ''}</div><div class="cc-grid">${cells}</div>`;
    }).join('');
    return rows ? `<div class="cc-sec"><div class="cc-label"><span>${t.ugGeodeNext}</span>${helpBtn('ugGeode')}</div>${rows}</div>` : '';
  }
  function ugAutoHTML(st) {
    const t = T(), on = !!ugAuto?.on;
    const done = st && st.left <= 0 && !st.slots.length;
    const btn = on
      ? `<button type="button" class="cc-radd cc-auto-btn" data-ug-auto="stop">${esc(t.ugAutoStop)}</button>`
      : `<button type="button" class="cc-radd cc-auto-btn" data-ug-auto="start"${done ? ' disabled' : ''}>${esc(t.ugAutoStart)}</button>`;
    const line = ugAutoLine(st);
    return `<div class="cc-ugauto${on ? ' is-on' : ''}"><div class="cc-ugauto-hd"><b>${esc(t.ugAutoTitle)}</b>${btn}</div>`
      + (line ? `<div class="cc-ugn cc-ugauto-msg">${esc(line)}</div>` : '')
      + `<div class="cc-ugn">${esc(t.ugAutoHint)}</div></div>`;
  }
  function ugScoreCfgHTML() {
    const t = T(), cfg = ugScoreCfg(), presets = t.ugScorePresets || {}, tiers = t.ugScoreTiers || [];
    const val = (v) => esc(String(Number(v) || 0));
    const num = (key, label, v) => `<label class="cc-ugscore-item"><span>${esc(label)}</span><input class="cc-num cc-ugscore-num" type="number" min="0" step="any" data-mine-score="${key}" value="${val(v)}"></label>`;
    const opts = ['balanced', 'supreme', 'legend', 'rare', 'candy', 'fossil', 'custom']
      .map((id) => `<option value="${id}"${cfg.preset === id ? ' selected' : ''}>${esc(presets[id] || id)}</option>`).join('');
    return `<details class="cc-sec cc-mine-score"${ugScoreOpen ? ' open' : ''}><summary class="cc-label"><span>${esc(t.ugScoreTitle)}</span></summary>`
      + `<div class="cc-ugscore"><div class="cc-ugscore-row"><label>${esc(t.ugScorePreset)}<select class="cc-ugmsel" data-mine-score-preset>${opts}</select></label>`
      + `<button type="button" class="cc-radd" data-mine-score-reset>${esc(t.ugScoreReset)}</button></div>`
      + `<div class="cc-ugscore-grid">`
      + cfg.geode.map((v, i) => num('geode' + i, `${t.ugScoreGeode} · ${tiers[i] || i}`, v)).join('')
      + num('candy', t.ugScoreCandy, cfg.candy)
      + num('fossil', t.ugScoreFossil, cfg.fossil)
      + num('shard', t.ugScoreShard, cfg.shard)
      + num('other', t.ugScoreOther, cfg.other)
      + num('money', t.ugScoreMoney, cfg.money)
      + num('floor', t.ugScoreFloor, cfg.floor)
      + `</div><p class="cc-ugn">${esc(t.ugScoreHint)}</p></div></details>`;
  }
  // ---- 排班：多方案 / 起始层候选 / 时间线 / 模式切换与排除主题 ----
  function ugScenarioHTML(st) {
    const t = T(), scs = ugBest?.plan?.schedules?.scenarios || [];
    if (scs.length <= 1) return '';
    const cur = Math.max(0, Math.min(Number(ugBest.plan.scenario) || 0, scs.length - 1));
    return `<div class="cc-ugscens">${scs.map((s, i) => `<button type="button" class="cc-radd cc-ugscen${i === cur ? ' cc-sel' : ''}" data-ug-scenario="${i}" aria-pressed="${i === cur}">${esc(t.ugScenario(i + 1))} · ${esc(t.ugScenarioMeta(s.sent || 0, Math.round(s.worth || 0)))}</button>`).join('')}</div>`;
  }
  function ugTimelineHTML(st) {
    const t = T(), sc = ugBest?.plan?.ten && ugBest.plan.schedules?.scenarios?.[ugBest.plan.scenario || 0];
    if (!sc || !Array.isArray(sc.actions) || !sc.actions.length) return '';
    const now = NS.Game.time();
    const rows = sc.actions.map((a, i) => {
      const when = a.at ? `+${ugHM(Math.max(0, a.at - now))}` : '';
      const what = a.kind === 'send'
        ? `${t.ugTlSend} #${a.runN ?? '?'} · ${t.ugBay((a.bay ?? 0) + 1)} · ${ugThemeText(a.th || '')}`
        : `${t.ugTlCollect} · ${t.ugBay((a.bay ?? 0) + 1)} · ${ugThemeText(a.th || '')}`;
      const right = a.kind === 'send' && a.result ? t.ugReach(Math.max(1, Number(a.result.start) || 1), Math.max(0, Number(a.result.depth) || 0), true) : '';
      return `<div class="cc-kv"><span>${i + 1}. ${esc(what)}</span><b>${esc([right, when].filter(Boolean).join(' · '))}</b></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${esc(t.ugTimeline)}</span><span class="cc-meta">${esc(t.ugScenarioMeta(sc.sent || 0, Math.round(sc.worth || 0)))}</span></div>${rows}</div>`;
  }
  function ugFreePlanHTML(st) {
    const t = T(), plan = ugBest.plan, bays = ugBays(st), live = ugLive(st), go = ugGoNow(st, bays, live), candy = ugCandy(), why = (m) => ugOut(st, m, candy);
    const steps = (plan.steps || []).filter((x) => x.mons && x.mons.length === 3);
    if (!steps.length) return `<div class="cc-empty">${st.left ? t.ugTeamsNone : t.ugNoneLeft}</div>`;
    const twins = ugTwins(steps.flatMap((x) => x.mons || []));
    return `<div class="cc-ugs">${steps.map((x) => {
      const b = bays.find((y) => y.bay === x.bay), out = !!b?.slot && !b.prog?.done, first = go.includes(x);
      const tag = first ? `<span class="cc-pill cc-gold">${t.ugNowTag}</span>` : out ? `<span class="cc-pill">${t.ugBackTag}</span>` : '';
      const opts = (Array.isArray(x.startOptions) ? x.startOptions : []).filter((o) => o && Number.isFinite(Number(o.start)));
      const startRow = opts.length > 1 ? `<div class="cc-ugstarts"><span class="cc-ugn">${esc(t.ugStartPick)}</span>${opts.map((o) => {
        const s = Math.max(1, Number(o.start) || 1), d = Math.max(0, Number(o.depth) || 0), sel = s === x.start;
        return `<button type="button" class="cc-radd cc-ugstart${sel ? ' cc-sel' : ''}" data-ug-apply="${x.bay}" data-ug-start="${s}" title="${esc(t.ugStartPickTip(s, d))}">${s}→${d}</button>`;
      }).join('')}</div>` : '';
      const [apply, note] = x.mons ? ugApplyHTML(st, x, out) : ['', ''];
      return `<div class="cc-uga${first ? ' cc-ugnow' : ''}"><div class="cc-ugw"><div class="cc-ughd"><b>${esc(t.ugBay((x.bay ?? 0) + 1))}</b>${ugThemeTag(x.th)}${tag}<b class="cc-ugd" title="${esc(t.ugReachAboutTip)}">${t.ugReach(Math.max(1, Number(x.start) || 1), Math.max(0, Number(x.floors) || 0), true)}</b></div>${ugTeamHTML(x.mons, twins, why, true)}${startRow}<div class="cc-ugfoot">${apply}</div>${note}</div></div>`;
    }).join('')}</div>`;
  }
  function ugRecommendHTML(st) {
    const t = T(), snap = ugSnap;
    if (!snap) return `<div class="cc-empty">${esc(t.ugLoadingSnap)}</div>`;
    const rows = snap.teams || [];
    if (!rows.length) return `<div class="cc-empty">${st.left ? t.ugNoTeam : t.ugNoneLeft}</div>`;
    const bays = ugBays(st), freeBays = bays.filter((b) => !b.slot);
    const twins = ugTwins(rows.flatMap((r) => (r.groups || []).flatMap((g) => g.team || [])));
    return `<div class="cc-ugs">${rows.map((row) => {
      const freshBay = (row.assigned || []).find((b) => freeBays.some((f) => f.bay === b));
      const blocks = (row.groups || []).map((g) => {
        const mons = g.team || [], uids = mons.map((m) => String(m.uid));
        const bay = freshBay ?? freeBays[0]?.bay ?? null;
        const apply = bay == null ? `<span class="cc-ugn">${esc(t.ugTenCollect)}</span>`
          : `<button type="button" class="cc-radd" data-ug-rec-apply="${bay}" data-ug-rec-uids="${esc(uids.join(','))}" data-ug-rec-start="${Math.max(1, Number(g.start) || 1)}">${esc(t.ugRecApply)}</button>`;
        return `<div class="cc-uga"><div class="cc-ugw"><div class="cc-ughd"><b>${esc(t.ugStart(Math.max(1, Number(g.start) || 1)))}</b><b class="cc-ugd">${t.ugDeep(Math.max(0, Number(g.depth) || 0))}</b></div>${ugTeamHTML(mons, twins, null, true)}${(g.geodes || []).some(Boolean) ? `<div class="cc-ugfoot">${ugGeodeIcons((g.geodes || []).map((n) => Math.round(n)))}</div>` : ''}<div class="cc-ugfoot">${apply}</div></div></div>`;
      }).join('');
      const typeNames = (row.types || []).map((tp) => t.typeNames?.[tp] || tp).join('/');
      const assigned = (row.assigned || []).length ? t.ugBayList((row.assigned || []).map((b) => b + 1)) : '';
      return `<div class="cc-sec cc-ugrecrow"><div class="cc-label"><span>${row.themeKey ? ugThemeTag(row.themeKey) : esc(row.theme || '')}${typeNames ? `<span class="cc-ugsub">${esc(typeNames)}</span>` : ''}</span><span class="cc-meta">${esc(assigned)}</span></div>${blocks || `<div class="cc-empty">${t.ugNoTeam}</div>`}</div>`;
    }).join('')}</div>`;
  }
  function ugPlanPanelHTML(st) {
    const t = T(), modes = [['ten', t.ugModeTen], ['free', t.ugModeFree], ['recommend', t.ugModeRecommend]];
    const themes = UGC().THEMES || [];
    const themeBtns = themes.map((x) => {
      const look = UG_THEME_LOOK[x.key], off = ugExcludedThemeList.includes(x.key), color = look ? look[1] : 'var(--line2)';
      return `<button type="button" class="cc-radd cc-ugtheme${off ? ' cc-off' : ''}" data-ug-exclude-theme="${esc(x.key)}" aria-pressed="${off}" title="${esc(ugThemeName(x.key))}" style="--th:${color}">${look ? `<i>${look[0]}</i>` : ''}${esc(ugThemeName(x.key))}</button>`;
    }).join('');
    const depths = [200, 250, 300, 350, 400].map((d) => `<option value="${d}"${d === ugScanDepthOpt ? ' selected' : ''}>${d}</option>`).join('');
    const mode = ugPlanMode, busy = !!ugJob;
    const hasResult = mode === 'recommend' ? !!(ugSnap?.teams?.length) : !!ugBest?.plan;
    const btn = busy ? `<button type="button" class="cc-radd" data-ug="stop">${t.ugStop}</button>`
      : `<button type="button" class="cc-radd" data-ug="plan" title="${esc(t.ugTeamsNone)}"${st.left || mode === 'recommend' ? '' : ' disabled'}>${hasResult ? t.ugRecalc : t.ugCalc}</button>`;
    let bar = '';
    if (busy) {
      const p = (ugJob.shown = Math.max(ugJob.shown || 0, Math.min(99, Math.round((100 * ugJob.done) / Math.max(1, ugJob.total)))));
      bar = `<div class="cc-empty">${ugJob.waits ? t.simWaits : !ugJob.workers ? t.ugCalcing(p) : ugJob.workers > 1 ? t.ugTenWorkers(p, ugJob.workers) : t.ugCalcing(p)}</div><div class="cc-bar"><i style="width:${p}%"></i></div>`;
    }
    let body = '';
    if (mode === 'ten') {
      if (ugBest?.plan?.ten) body = ugScenarioHTML(st) + ugTenHTML(st) + ugTimelineHTML(st);
      else if (!st.left) body = `<div class="cc-empty">${t.ugNoneLeft}</div>`;
      else if (busy && ugBest?.plan) body = `<div class="cc-empty">${t.ugTenKeep}</div>` + ugTenHTML(st);
      else if (!busy) body = `<div class="cc-empty">${ugBest?.failed ? t.ugPlanFail : t.ugTeamsNone}</div>`;
    } else if (mode === 'free') {
      if (ugBest?.plan && !ugBest.plan.ten) body = ugFreePlanHTML(st);
      else if (!st.left) body = `<div class="cc-empty">${t.ugNoneLeft}</div>`;
      else if (busy && ugBest?.plan) body = `<div class="cc-empty">${t.ugTenKeep}</div>` + ugFreePlanHTML(st);
      else if (!busy) body = `<div class="cc-empty">${ugBest?.failed ? t.ugPlanFail : t.ugTeamsNone}</div>`;
    } else {
      body = ugRecommendHTML(st);
    }
    const notices = [
      ugBest?.day && ugBest.day !== st.day ? t.ugTeamsStale : '',
      ugTenNote || '',
      ...((ugBest?.plan?.autoSkippedDeep || []).map((sk) => t.ugTenSkip(sk.bay + 1, sk.theme, sk.reason || ''))),
    ].filter(Boolean).map((s) => `<div class="cc-ugn cc-ugy cc-ugredo">${esc(s)}</div>`).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${esc(t.ugPlan)}</span><span class="cc-meta">${esc((modes.find(([k]) => k === mode) || [])[1] || '')}</span></div>`
      + `<div class="cc-ugmodes">${modes.map(([k, label]) => `<button type="button" class="cc-radd cc-ugmode${mode === k ? ' cc-sel' : ''}" data-ug-planmode="${k}" aria-pressed="${mode === k}">${esc(label)}</button>`).join('')}</div>`
      + `<div class="cc-ugscope"><div class="cc-label"><span>${esc(t.ugExcludeThemes)}</span><span class="cc-meta">${esc(t.ugExcludeHint)}</span></div>`
      + `<div class="cc-ugthemes">${themeBtns}</div>`
      + `<div class="cc-ugscope-row"><label><input type="checkbox" data-ug-autoskip${ugAutoSkipOpt ? ' checked' : ''}><span>${esc(t.ugAutoSkip)}</span></label><label>${esc(t.ugScanDepth)}<select class="cc-ugmsel" data-ug-scan-depth>${depths}</select></label></div>`
      + `<div class="cc-ugn">${esc(t.ugAutoSkipHint)}</div></div>`
      + `<div class="cc-ugplanbar">${btn}<button type="button" class="cc-radd" data-ug-ten="verify" title="${esc(t.ugTenVerifyTip)}"${busy || !ugBest?.plan?.ten ? ' disabled' : ''}>${esc(t.ugTenVerify)}</button><button type="button" class="cc-radd" data-ug-clear title="${esc(t.ugClearTip)}"${busy ? ' disabled' : ''}>${esc(t.ugClear)}</button></div>`
      + bar + notices + body + `</div>`;
  }
  // ---- 预测 / 搜队 ----
  function ugSearchExactHTML(t) {
    if (!ugSearchPick) return '';
    const runN = Number(ugSearchPick.runN), start = Math.max(1, Number(ugSearchPick.start) || 1);
    const snap = ugSnap || {}, themes = (UGC().THEMES || []).map((x) => x.key).filter((k) => !ugExcludedThemeList.includes(k));
    const defaultDepth = Math.max(start, Math.min(400, Number(snap.xray?.scanDepth) || 400, Number(snap.deepest) || 100));
    const depth = ugLootDepth || defaultDepth;
    const bayTh = (snap.bays || []).find((b) => b.free && b.nextKey && themes.includes(b.nextKey))?.nextKey;
    const th = bayTh || themes[0] || (UGC().THEMES?.[0]?.key || 'flooded');
    let ex = null;
    try { ex = ugAheadGeodes(runN, start, Math.max(start, depth), th); } catch {}
    const depthSel = `<select class="cc-ugmsel" data-ug-loot-depth>${[0, 50, 100, 150, 200, 250, 300, 350, 400].map((d) => `<option value="${d}"${d === ugLootDepth ? ' selected' : ''}>${d === 0 ? esc(t.ugSearchDepthAuto(defaultDepth)) : esc(t.ugSearchDepth(d))}</option>`).join('')}</select>`;
    const top = ex?.top || [];
    const topHTML = top.length ? `<div class="cc-ugn">${esc(t.ugSearchTop)} ${esc(top.map((x) => `${x.t === 4 ? ugGeodeName(4) : ugGeodeName(3)} ${t.ugFloors(String(x.f), 1)}`).join(' · '))}</div>` : '';
    return `<div class="cc-sec"><div class="cc-label"><span>${esc(t.ugSearchExact)}</span><span class="cc-meta">#${runN} · ${esc(t.ugStart(start))} · ${esc(ugThemeText(th))}</span></div>`
      + `<div class="cc-ugsearchform"><label>${esc(t.ugSearchDepth)} ${depthSel}</label><span class="cc-ugn">${esc(t.ugSearchExactTip)}</span></div>`
      + (ex?.sum && ugSumHas(ex.sum) ? `<div class="cc-ugfoot">${ugChips(ex.sum, 14)}</div>${topHTML}` : `<div class="cc-ugn">${esc(t.ugIncomeNone)}</div>`)
      + `</div>`;
  }
  function ugSearchHTML(st) {
    const t = T(), snap = ugSnap;
    if (!snap) return `<div class="cc-sec cc-empty"><span>${esc(t.ugLoadingSnap)}</span><button type="button" class="cc-radd" data-ug-refresh-snap>${esc(t.ugRefresh)}</button></div>`;
    const xray = snap.xray || {}, trips = (xray.trips || []).slice(0, ugSearchTrips);
    const starts = Array.isArray(snap.starts) && snap.starts.length ? snap.starts : [1];
    const maxVal = Math.max(0, ...trips.map((x) => Number(x.value) || 0));
    if (!ugSearchPick || !trips.some((x) => (x.runN ?? ((xray.baseRunN || 0) + x.offset)) === ugSearchPick.runN)) {
      const first = trips[0];
      if (first) ugSearchPick = { runN: first.runN ?? ((xray.baseRunN || 0) + first.offset), start: first.bestStart || starts[0] };
    }
    const startSel = starts.includes(Number(ugSearchPick?.start)) ? Number(ugSearchPick.start) : starts[0];
    const tripSelect = `<select class="cc-ugmsel" data-ug-search-trips>${[3, 5, 10].map((n) => `<option value="${n}"${n === ugSearchTrips ? ' selected' : ''}>${esc(t.ugSearchTripsN(n))}</option>`).join('')}</select>`;
    const radarRows = trips.map((tr) => {
      const runN = tr.runN ?? ((xray.baseRunN || 0) + tr.offset);
      const low = !tr.value || (maxVal > 0 && tr.value < maxVal * 0.5);
      const byStart = new Map((tr.byStart || []).map((o) => [o.start, o]));
      const cells = starts.map((s) => {
        const o = byStart.get(s), sel = ugSearchPick && ugSearchPick.runN === runN && startSel === s, best = (tr.bestStart ?? null) === s;
        const val = o ? Number(o.value) || 0 : 0;
        const tip = o ? `${t.ugSearchBest} ${s} · ${t.ugSearchSupreme(o.supreme || 0)} · ${t.ugSearchLegend(o.legend || 0)} · ${Math.round(val)}` : '';
        return `<button type="button" class="cc-ugxcell${sel ? ' cc-sel' : ''}${best ? ' cc-best' : ''}" data-ug-xcell="${runN}:${s}" title="${esc(tip)}"><b>${Math.round(val)}</b>${o?.supreme ? `<small>${esc(t.ugSearchSupreme(o.supreme))}</small>` : ''}${o?.legend ? `<small>${esc(t.ugSearchLegend(o.legend))}</small>` : ''}</button>`;
      }).join('');
      const supFl = (tr.supremeFloors || []).join(lang === 'zh' ? '、' : ',');
      const legFl = (tr.legendFloors || []).join(lang === 'zh' ? '、' : ',');
      return `<div class="cc-uga cc-ugradar${low ? ' cc-low' : ''}"><div class="cc-ugw">`
        + `<div class="cc-ughd"><b>#${runN}</b>${tr.isToday ? `<span class="cc-pill cc-gold">${esc(t.ugToday)}</span>` : ''}${low ? `<span class="cc-pill cc-uglow">${esc(t.ugSearchLow)}</span>` : ''}<b class="cc-ugd">${Math.round(tr.value || 0)}</b></div>`
        + `<div class="cc-ugsub">${esc(t.ugSearchBest)} ${esc(String(tr.bestStart ?? '-'))} · ${esc(t.ugSearchSupreme(tr.supreme || 0))} · ${esc(t.ugSearchLegend(tr.legend || 0))}${supFl ? ` · ${esc(t.ugSearchSupFloor)} ${esc(supFl)}` : ''}${legFl ? ` · ${esc(t.ugSearchLegFloor)} ${esc(legFl)}` : ''}</div>`
        + `<div class="cc-ugxgrid" style="--cols:${starts.length}">${cells}</div>`
        + `</div></div>`;
    }).join('');
    const mons = snap.availableMons || [], exSet = new Set(ugExcludedUids), exCount = ugExcludedUids.length, shownMons = mons.slice(0, 150);
    const monBtns = shownMons.map((m) => {
      const off = exSet.has(String(m.uid));
      return `<button type="button" class="cc-radd cc-ugmon${off ? ' cc-off' : ''}" data-ug-exclude-mon="${esc(String(m.uid))}" aria-pressed="${off}" title="${esc(`Lv.${m.level}${m.rank ? ' · ' + t.rankTip(m.rank) : ''}`)}"><span class="cc-pic">${spr(m.id, 24, 22, !!m.shiny)}</span><span><b>${esc(nameOf(m.id))}</b><small>Lv.${m.level}${m.rank ? ` · ${esc(RANKS[m.rank] || m.rank)}` : ''}</small></span></button>`;
    }).join('');
    const exPanel = `<details class="cc-sec cc-ugmonsbox"${exCount ? ' open' : ''}><summary class="cc-label"><span>${esc(t.ugExcludeMons)}</span><span class="cc-meta">${esc(t.ugExcludeMonsCount(exCount))}</span></summary><div class="cc-ugn">${esc(t.ugExcludeMonsHint)}</div>${monBtns ? `<div class="cc-ugmons">${monBtns}</div>` : `<div class="cc-empty">${esc(t.ugNoTeam)}</div>`}${mons.length > shownMons.length ? `<div class="cc-ugn">…</div>` : ''}</details>`;
    const themes = (UGC().THEMES || []).map((x) => x.key).filter((k) => !ugExcludedThemeList.includes(k));
    const freeBays = (snap.bays || []).filter((b) => b.free);
    const defTheme = themes.includes(ugSearchTheme) ? ugSearchTheme : (freeBays.find((b) => b.nextKey && themes.includes(b.nextKey))?.nextKey || themes[0] || '');
    const defStart = starts.includes(Number(ugSearchStart)) ? Number(ugSearchStart) : starts[0];
    const defRunN = ugSearchRunN != null && Number.isSafeInteger(Number(ugSearchRunN)) ? Number(ugSearchRunN) : (Number(snap.currentRunN) || 0);
    const themeOpts = themes.map((k) => `<option value="${esc(k)}"${k === defTheme ? ' selected' : ''}>${esc(ugThemeText(k))}</option>`).join('');
    const startOpts = starts.map((s) => `<option value="${s}"${s === defStart ? ' selected' : ''}>${s}</option>`).join('');
    let runHTML = '';
    if (ugSearchRunBusy) runHTML = `<div class="cc-empty">${esc(t.ugSearchRunBusy)}</div>`;
    else if (ugSearchRunErr) runHTML = `<div class="cc-ugn cc-ugy">${esc(ugSearchRunErr)}</div>`;
    else if (ugSearchRunRes) {
      const r = ugSearchRunRes, team = r.team || [], uids = team.map((m) => String(m.uid));
      const bayBtns = freeBays.length
        ? freeBays.map((b) => `<button type="button" class="cc-radd" data-ug-rec-apply="${b.bay}" data-ug-rec-uids="${esc(uids.join(','))}" data-ug-rec-start="${Math.max(1, Number(r.start) || 1)}">${esc(t.ugBay(b.bay + 1))} ${esc(t.ugRecApply)}</button>`).join('')
        : `<span class="cc-ugn">${esc(t.ugSearchRunNoBay)}</span>`;
      runHTML = `<div class="cc-uga"><div class="cc-ugw"><div class="cc-ughd"><b>${ugThemeTag(r.themeKey || '')}</b><span class="cc-pill cc-gold">${esc(t.ugSearchRunResult(r.runN, r.start, r.depth))}</span><b class="cc-ugd">${Math.round(r.value || 0)}</b></div>${ugTeamHTML(team, new Map(), null, true)}${r.sum ? `<div class="cc-ugfoot">${ugChips(r.sum, 12)}</div>` : ''}<div class="cc-ugfoot">${bayBtns}</div>${(r.alts || []).length ? `<div class="cc-ugn">${esc(r.alts.map((a) => t.ugSearchRunAlt((a.team || []).map((m) => nameOf(m.id)).join('/'), Math.round(a.value || 0))).join(' · '))}</div>` : ''}</div></div>`;
    }
    const runPanel = `<div class="cc-sec"><div class="cc-label"><span>${esc(t.ugSearchRunTitle)}</span></div>`
      + `<div class="cc-ugsearchform"><label>${esc(t.ugSearchRunTheme)}<select class="cc-ugmsel" data-ug-search-theme>${themeOpts}</select></label>`
      + `<label>${esc(t.ugSearchRunStart)}<select class="cc-ugmsel" data-ug-search-start>${startOpts}</select></label>`
      + `<label>${esc(t.ugSearchRunN)}<input class="cc-num" type="number" min="0" step="1" data-ug-search-runn value="${defRunN}"></label>`
      + `<button type="button" class="cc-radd" data-ug-search-run${ugSearchRunBusy ? ' disabled' : ''}>${esc(ugSearchRunBusy ? t.ugSearchRunBusy : t.ugSearchRunBtn)}</button></div>${runHTML}</div>`;
    return `<div class="cc-sec"><div class="cc-label"><span>${esc(t.ugSearchRadar)}</span><span class="cc-meta">${esc(t.ugSearchScan(Number(xray.scanDepth) || ugScanDepthOpt))} ${tripSelect}<button type="button" class="cc-radd" data-ug-refresh-snap>${esc(t.ugRefresh)}</button></span></div><div class="cc-ugs">${radarRows || `<div class="cc-empty">${esc(t.unknown)}</div>`}</div></div>`
      + ugSearchExactHTML(t) + exPanel + runPanel;
  }
  // ---- 收益与记录 ----
  function ugSummaryHTML() {
    const t = T(), U = NS.Game.S.under || {}, C = UGC() || {}, ms = C.MILESTONES || [], miles = U.miles || {};
    const best = +(U.best || 0), top = +(U.top || 0), deepest = Math.max(best, top);
    const msRows = ms.map((m) => {
      const done = !!miles[m.floor] || deepest >= m.floor;
      const rewards = [];
      if (m.geode != null) rewards.push(t.ugMilestoneRewardGeode(m.geode, ugGeodeName(m.geode)));
      if (m.frame) rewards.push(`${t.ugMilestoneRewardFrame}：${m.frame}`);
      if (m.look) rewards.push(`${t.ugMilestoneRewardLook}：${m.look}`);
      return `<div class="cc-kv"><span>${esc(t.ugMilestone(m.floor))}<small>${esc(rewards.join(' · '))}</small></span><b${done ? ' class="cc-okc"' : ''}>${done ? esc(t.ugMilestoneDone) : esc(t.ugMilestoneNext(deepest, m.floor))}</b></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${esc(t.ugStatusTitle)}</span></div>`
      + `<div class="cc-kv"><span>${esc(t.ugBest(best))}</span><b>${esc(t.ugTop(top))}</b></div>`
      + msRows + `</div>`;
  }
  function ugActiveHTML(st) {
    const t = T(), snap = ugSnap;
    if (!snap) return `<div class="cc-sec cc-empty"><span>${esc(t.ugLoadingSnap)}</span><button type="button" class="cc-radd" data-ug-refresh-snap>${esc(t.ugRefresh)}</button></div>`;
    const active = snap.active || [], bays = ugBays(st), now = NS.Game.time();
    const doneBays = bays.filter((b) => b.slot && b.prog?.done).sort((a, b) => (+a.slot.end || 0) - (+b.slot.end || 0));
    const claimOrder = doneBays.length
      ? `<div class="cc-kv"><span>${esc(t.ugActiveOrder)}</span><b>${doneBays.map((b) => esc(t.ugBay(b.bay + 1))).join(' → ')}</b></div>`
      : `<div class="cc-ugn">${esc(t.ugActiveNoBack)}</div>`;
    const claimBtn = `<button type="button" class="cc-radd" data-ug-claim-all${doneBays.length ? '' : ' disabled'}>${esc(t.ugActiveClaim)}${doneBays.length ? `（${doneBays.length}）` : ''}</button>`;
    const rows = active.map((a) => {
      const b = bays.find((x) => x.bay === a.bay);
      const remaining = Math.max(0, (Number(a.depth) || 0) - (Number(a.current) || 0));
      const valuable = (a.valuable || []).map((v) => `${ugGeodeName(v.tier)}@${v.floor}`).join(' · ');
      const geodChips = ugGeodeIcons((a.loot?.geodes || [0, 0, 0, 0, 0]).map((n) => Number(n) || 0));
      const state = a.back ? `<span class="cc-pill cc-gold">${esc(t.ugBack)}</span>` : `<span class="cc-pill">${esc(t.ugFloor(a.current, a.depth))}</span>`;
      const end = !a.back && b?.slot ? t.ugIn(ugHM(b.slot.end - now)) : a.back ? t.ugBack : '';
      return `<div class="cc-uga"><div class="cc-ugw"><div class="cc-ughd"><b>${esc(t.ugBay(a.bay + 1))} · ${esc(a.theme || '')}</b>${state}<b class="cc-ugd">${esc(end)}</b></div>`
        + `<div class="cc-ugsub">${esc(t.ugActiveLeft(remaining))}${valuable ? ` · ${esc(t.ugActiveValuable)} ${esc(valuable)}` : ''}${a.loot?.shinyFossils ? ` · ${esc(t.ugActiveShinyFossils(a.loot.shinyFossils))}` : ''}</div>`
        + `${ugTeamHTML(a.team || [], null, null, true)}`
        + `${geodChips || a.loot?.money ? `<div class="cc-ugfoot"><span class="cc-ugn">${a.back ? esc(t.ugGot) : esc(t.ugStill)}</span>${geodChips}${a.loot?.money ? `<span class="cc-ugm">${big(a.loot.money)} ₽</span>` : ''}</div>` : ''}`
        + `</div></div>`;
    }).join('');
    return `<div class="cc-sec"><div class="cc-label"><span>${esc(t.ugActiveTitle)}</span><span class="cc-meta"><button type="button" class="cc-radd" data-ug-refresh-snap>${esc(t.ugRefresh)}</button></span></div>${claimOrder}<div class="cc-ugfoot">${claimBtn}</div>${rows || `<div class="cc-empty">${esc(t.ugActiveNone)}</div>`}</div>`;
  }
  function ugThemeRecordsHTML() {
    const t = T(), themes = UGC().THEMES || [];
    let freeBay = null;
    try { const st = ugState(); freeBay = st ? (ugBays(st).find((b) => !b.slot)?.bay ?? null) : null; } catch {}
    const blocks = [];
    for (const th of themes) {
      let log = null;
      try { log = NS.Underground.logOf(th.key); } catch {}
      if (!log || !log.n || !Array.isArray(log.t) || !log.t.length) continue;
      const rows = log.t.map((e, idx) => {
        if (!Array.isArray(e) || !Array.isArray(e[3])) return '';
        const floor = Math.max(0, Number(e[0]) || 0), from = Math.max(1, Number(e[1]) || 1), at = Number(e[2]) || 0;
        const time = at > 0 ? new Date(at).toLocaleTimeString(lang === 'zh' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '';
        const tiles = e[3].map((x) => { const id = +x?.[1] || 0; return id ? `<span class="cc-pic" title="${esc(nameOf(id))}">${spr(id, 30, 26, !!x?.[2])}${x?.[2] ? shinyBadge({ shiny: true }) : ''}</span>` : ''; }).join('');
        return `<div class="cc-ugtm cc-uglog"><span class="cc-ugsp">${tiles}</span><b class="cc-ugd">${esc(t.ugDeep(floor))}</b><span class="cc-ugnm">${esc(t.ugThemeRecordFloor(floor, from))}</span><small class="cc-ugst">${esc(time)}</small><button type="button" class="cc-radd" data-ug-logapply="${esc(th.key)}|${idx}"${freeBay != null ? '' : ' disabled'}>${esc(t.ugThemeRecordApply)}</button></div>`;
      }).join('');
      blocks.push(`<div class="cc-ugs"><div class="cc-ughd">${ugThemeTag(th.key)}<span class="cc-pill">${esc(t.ugRuns(log.n))}</span></div>${rows}</div>`);
    }
    if (!blocks.length) return `<div class="cc-sec"><div class="cc-label"><span>${esc(t.ugThemeRecords)}</span></div><div class="cc-empty">${esc(t.ugThemeRecordsNone)}</div></div>`;
    return `<div class="cc-sec"><div class="cc-label"><span>${esc(t.ugThemeRecords)}</span></div>${blocks.join('')}</div>`;
  }
  function mineHTML() {
    // 地下通道已迁移为扩展 panel.html 的独立模块，旧工具箱子系统只负责把这个模块嵌进来
    if (typeof pcgEmbedHTML === 'function') {
      return pcgEmbedHTML('mine', { group: 'single', fill: true, height: '640px', title: '地下通道' });
    }
    const t = T();
    if (!ugOpen()) {
      const b = UGC()?.OPEN_BADGE || '';
      let icon = '';
      try { icon = NS.STORY.badgeHtml(b, 1, 'cc-si') || ''; } catch {}
      return `<div class="cc-sec cc-empty">${icon}<span>${esc(t.ugLocked(tr('Badge ' + b)))}</span></div>`;
    }
    const st = ugState();
    if (!st) return `<div class="cc-sec cc-empty">${t.ugNoSave}</div>`;
    return `<div class="cc-sec cc-empty">地下通道面板未加载，请刷新页面。</div>`;
  }


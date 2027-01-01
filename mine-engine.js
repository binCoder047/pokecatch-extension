// PokeCatch Tools (PokeCatch 工具箱), original author SeaL773: https://github.com/SeaL773/pokecatch-tools
// You may use, copy, modify, share and sell this script under the MIT License below. Every copy and every modified
// version must keep the copyright notice and the license text; please also name the original author with a link to
// the repository above. If it helps you, a star on GitHub is appreciated.
// 原作者 SeaL773，原版见上方链接。本脚本按下面的 MIT 许可证开源，可以使用、复制、修改、转发和出售；任何副本和改版都
// 必须保留版权声明和许可证全文，也请注明原作者并附上原版链接。觉得好用的话，请到 GitHub 给原作者点个 Star。
//
// MIT License
//
// Copyright (c) 2026 SeaL773
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

(() => {
  'use strict';
  if(location.origin!=='https://pokecatch-online.app')return;
  // v4.3 共存：检测到独立蛛扩展的旧引擎已先占住 __SPIDER_ROAD_NS__（不可重定义）时，Misaka 的计算核心让路退出，
  // 地下计算请求由蛛的引擎处理（同一套 pc-ch:r 协议）；若 Misaka 先占位，蛛的引擎会因重定义失败自行退出，不会双引擎。
  let __spiderOwned = false;
  try { __spiderOwned = !!Object.getOwnPropertyDescriptor(window, "__SPIDER_ROAD_NS__"); } catch {}
  if (__spiderOwned) return;
  let NS;
  try { Object.defineProperty(window, "__SPIDER_ROAD_NS__", { get: () => NS || null }); } catch { return; }
  window.__PCG_MISAKA_ENGINE__ = true;
  window.__SPIDER_ROAD_GAME__ = () => NS?.Game || window.Game || null;
  const nativeFreeze=Object.freeze;
  const NativeProxy=window.Proxy;
  const isBundle=url=>url.origin===location.origin&&/^\/bundle\/app\.[a-f0-9]+\.js$/.test(url.pathname);
  if(typeof NativeProxy==='function'){
    const watch=new NativeProxy(NativeProxy,{
      construct(target,args,newTarget){
        const result=Reflect.construct(target,args,newTarget);
        const [backing,handler]=args;
        const src=document.currentScript?.src;
        if(!NS&&(window.__pcgSpeedLoading||src&&isBundle(new URL(src,location.href)))&&backing&&Object.getPrototypeOf(backing)===null&&
          ['get','set','has','deleteProperty'].every(name=>typeof handler?.[name]==='function')){
          NS=result;
          if(window.Proxy===watch)window.Proxy=NativeProxy;
        }
        return result;
      }
    });
    window.Proxy=watch;
  }
  let pcMegaFamily=null;
  function getMegaFamilySet(api){
    if(pcMegaFamily)return pcMegaFamily;
    const set=new Set();
    const byMega=api?.Mega?.byMega||{};
    const baseOf=api?.FORMS?.baseOf;
    const evos=api?.EVOLUTIONS||{};
    const adj=new Map();
    const link=(a,b)=>{
      a=Number(a);b=Number(b);
      if(!a||!b)return;
      if(!adj.has(a))adj.set(a,new Set());
      if(!adj.has(b))adj.set(b,new Set());
      adj.get(a).add(b);adj.get(b).add(a);
    };
    for(const [from,list] of Object.entries(evos)){
      for(const entry of Array.isArray(list)?list:[])link(from,entry?.to);
    }
    const queue=[];
    for(const megaKey of Object.keys(byMega)){
      const mid=Number(megaKey);
      if(!mid)continue;
      set.add(mid);
      const base=Number(baseOf?.(mid)||0);
      if(base){set.add(base);queue.push(base);}
    }
    while(queue.length){
      const cur=queue.shift();
      for(const nxt of adj.get(cur)||[]){
        if(!set.has(nxt)){set.add(nxt);queue.push(nxt);}
      }
    }
    pcMegaFamily=set;
    return set;
  }
  function getFamilyKey(api,rawId){
    const raw=Number(rawId);
    if(!raw)return 0;
    const base=Number(api?.FORMS?.baseOf?.(raw)||0)||(raw>=70000?Math.floor((raw-70000)/10):raw>=10000?Math.floor(raw/100):raw);
    try{
      const fam=api?.Game?.famIds?.(base);
      if(Array.isArray(fam)&&fam.length){
        let min=base;
        for(const id of fam){const n=Number(id);if(n>0&&n<min)min=n;}
        return min;
      }
    }catch{}
    return base;
  }
  function getShinyDupFamilySet(api){
    const counts=new Map();
    const seenUids=new Set();
    const save=api?.Game?.S;
    const add=mon=>{
      if(!mon||!mon.shiny)return;
      if(mon.uid){if(seenUids.has(mon.uid))return;seenUids.add(mon.uid);}
      const fk=getFamilyKey(api,mon.id);
      if(fk)counts.set(fk,(counts.get(fk)||0)+1);
    };
    for(const m of save?.mons||[])add(m);
    for(const p of save?.pension?.mons||[])add(p?.mon);
    for(const s of save?.under?.slots||[])for(const m of s?.mons||[])add(m);
    const dups=new Set();
    for(const [fk,n] of counts.entries())if(n>=2)dups.add(fk);
    return dups;
  }
  function hasNature(mon){
    const t=mon&&mon.taste;
    if(!t||!t.h)return false;
    if(t.up&&typeof t.up==='object')return Object.values(t.up).some(v=>Number(v)>0);
    return true;
  }
  function effectiveGemStock(gems,type,tier,fuseCount,fuseTop){
    const raw=g=>Math.max(0,Math.floor(Number(gems?.[type+':'+g])||0));
    const target=Math.max(0,Math.min(4,Math.floor(Number(tier)||0)));
    if(target===0||target>fuseTop)return raw(target);
    let acc=raw(0);
    for(let g=1;g<=target;g++)acc=raw(g)+Math.floor(acc/fuseCount);
    return acc;
  }
  function canRankUp(api,mon,rank){
    if((Number(mon?.level)||0)<100||rank<1||rank>4)return false;
    const keys=api?.Underground?.gemKeys?.(Number(mon.id));
    if(!Array.isArray(keys)||!keys.length)return false;
    const tier=Number(String(keys[0]).split(':')[1]);
    if(!Number.isInteger(tier)||tier<0)return false;
    const types=[...new Set(keys.map(k=>String(k).split(':')[0]).filter(Boolean))];
    if(!types.length)return false;
    const gems=api?.Game?.S?.under?.gems||{};
    const fuseCount=Math.max(1,Number(api?.CONFIG?.UNDERGROUND?.GEM_FUSE)||3);
    const fuseTop=Number.isFinite(Number(api?.CONFIG?.UNDERGROUND?.GEM_FUSE_TOP))?Number(api.CONFIG.UNDERGROUND.GEM_FUSE_TOP):2;
    let total=0;
    for(const type of types)total+=effectiveGemStock(gems,type,tier,fuseCount,fuseTop);
    return total>=rank+1;
  }
  function canRankToFive(api,mon,rank){
    if((Number(mon?.level)||0)<100||rank<1||rank>4)return false;
    const keys=api?.Underground?.gemKeys?.(Number(mon.id));
    if(!Array.isArray(keys)||!keys.length)return false;
    const tier=Number(String(keys[0]).split(':')[1]);
    if(!Number.isInteger(tier)||tier<0)return false;
    const types=[...new Set(keys.map(k=>String(k).split(':')[0]).filter(Boolean))];
    if(!types.length)return false;
    const gems=api?.Game?.S?.under?.gems||{};
    const gemOf=(type,t)=>Math.max(0,Math.floor(Number(gems[type+':'+t])||0));
    const eff=(type,t)=>{
      const g0=gemOf(type,0),g1=gemOf(type,1),g2=gemOf(type,2);
      if(t===0)return g0;
      if(t===1)return g1+Math.floor(g0/3);
      if(t===2){const t1=g1+Math.floor(g0/3);return g2+Math.floor(t1/3);}
      return gemOf(type,t);
    };
    let need=0;for(let r=rank+1;r<=5;r++)need+=r;
    let total=0;for(const tp of types)total+=eff(tp,tier);
    return total>=need;
  }
  const PC_FILTER_MODES=new Set(['rank5-no-block','shiny-mega','ranked-under-100','has-nature','rankable','rank5-upgrade','ranked-no-nature','ignore-max-lv','unfav-only']);
  let lastPcCountsSig='', lastPcCounts=null;
  const detailMonUids = new WeakMap();
  const openOwnedMonCard = () => document.querySelector('#modal-root.open .mon-modal .mon-card');
  function openOwnedMonUid(card,owned){
    if(!card)return '';
    const linked=detailMonUids.get(card);
    if(linked&&owned.some(mon=>mon.uid===linked))return linked;
    const textKey=text=>String(text||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    const title=textKey(card.querySelector('.dc-head h2')?.textContent);
    const dexNo=Number(card.querySelector('.dc-head .dc-sum span b')?.textContent?.match(/\d+/)?.[0])||0;
    const label=textKey((card.querySelector('.dc-id .genus')?.textContent||'').split('·').slice(1).join('·'));
    const level=Number(card.querySelector('.dc-facts .lvl')?.textContent?.match(/\d+/)?.[0])||0;
    const sprite=card.querySelector('.dc-hero .art')?.getAttribute('src')||'';
    const formId=Number(/\/pokemon\/(?:[\w-]+\/)*(\d+)\.[a-z]+(?:[?#]|$)/i.exec(sprite)?.[1])||0;
    const shiny=!!card.querySelector('.dc-head .shiny-mk, .dc-head .shiny-ico')||/\/shiny\//i.test(sprite);
    const baseOf=id=>Number(NS.FORMS?.baseOf?.(id))||Number(id);
    const eligible=owned.filter(mon=>!!mon.shiny===shiny&&(!level||Number(mon.level)===level));
    let candidates=formId?eligible.filter(mon=>Number(mon.id)===formId):[];
    if(label){
      const family=eligibility=>{
        const id=Number(eligibility.id), base=baseOf(id);
        const baseName=NS.Game.DEX?.[base]?.name;
        return (formId&&base===baseOf(formId))||(dexNo&&(id===dexNo||base===dexNo))||
          (title&&[baseName,NS._t?.(baseName||'')].some(name=>textKey(name)===title));
      };
      const named=eligible.filter(mon=>textKey(NS.FORMS?.label?.(mon.id))===label&&family(mon));
      if(named.length){
        if(formId&&baseOf(formId)!==formId)candidates=named.filter(mon=>Number(mon.id)===formId);
        else candidates=named;
      }else if(!formId||baseOf(formId)===formId)return '';
    }else if(!formId&&title){
      candidates=eligible.filter(mon=>{
        const id=Number(mon.id), name=NS.Game.DEX?.[id]?.name;
        return !!name&&[name,NS._t?.(name)].some(value=>textKey(value)===title);
      });
      // 原生详情标题可能把形态写成基础种名，缺少形态证据时不能拿它猜。
      if(dexNo&&owned.some(mon=>Number(mon.id)!==dexNo&&baseOf(mon.id)===dexNo))return '';
    }
    return candidates.length===1?candidates[0].uid:'';
  }
  function installPcGridFilter(api){
    if(api?.UI&&typeof api.UI.monDetail==='function'){
      const origDetail=api.UI.monDetail;
      api.UI.monDetail=function(uid){
        const before=openOwnedMonCard();
        const result=origDetail.apply(this,arguments);
        const card=openOwnedMonCard();
        const resolvedUid=typeof uid==='string'?uid:uid?.uid;
        if(typeof resolvedUid==='string'&&card&&card!==before)detailMonUids.set(card,resolvedUid);
        return result;
      };
    }
    if(!api||typeof api.VGrid!=='function')return;
    const original=api.VGrid;
    const grids=[];
    api.VGrid=function(element){
      const grid=original.apply(this,arguments);
      const id=element&&element.id;
      if(id!=='pc-grid'&&id!=='pen-grid')return grid;
      const isPen=id==='pen-grid';
      const set=grid.set,pin=grid.pin,rect=grid.rect,nearest=grid.nearest,offset=grid.offset,cells=grid.cells;
      let lastArgs=null,indices=[],filterActive=false;
      const toOriginal=index=>!filterActive||index==null||index<0?index:(indices[index]??-1);
      const toVisible=index=>{
        if(!filterActive||index==null||index<0)return index;
        const exact=indices.indexOf(index);
        if(exact>=0)return exact;
        if(!indices.length)return -1;
        let closest=0;
        indices.forEach((value,i)=>{if(Math.abs(value-index)<Math.abs(indices[closest]-index))closest=i;});
        return closest;
      };
      grid.set=function(rows){
        let mode='';
        try{mode=localStorage.getItem(isPen?'spiderPenFilter':'spiderPcFilter')||'';}catch{}
        lastArgs=Array.prototype.slice.call(arguments);
        indices=[];
        filterActive=Array.isArray(rows)&&(PC_FILTER_MODES.has(mode)||(isPen&&mode==='shiny-dup-family'));
        if(Array.isArray(rows)){
          const game=api.Game;
          const megaSet=getMegaFamilySet(api);
          const maxLv=Number(api?.CONFIG?.LEVEL_MAX)||100;
          const counts={'rank5-no-block':0,'shiny-mega':0,'ranked-under-100':0,'has-nature':0,'rankable':0,'rank5-upgrade':0,'ranked-no-nature':0,'ignore-max-lv':0,'unfav-only':0};
          for(const row of rows){
            const mon=row&&row.m;
            if(!mon)continue;
            const rank=Number(game?.rankOf?.(mon)??mon.rank)||0;
            const level=Number(mon.level)||0;
            const nat=hasNature(mon);
            if(rank>=5&&!nat)counts['rank5-no-block']++;
            if(mon.shiny&&megaSet.has(Number(mon.id)))counts['shiny-mega']++;
            if(rank>0&&level<maxLv)counts['ranked-under-100']++;
            if(nat)counts['has-nature']++;
            if(canRankUp(api,mon,rank))counts['rankable']++;
            if(canRankToFive(api,mon,rank))counts['rank5-upgrade']++;
            if(rank>0&&!nat)counts['ranked-no-nature']++;
            if(level<maxLv)counts['ignore-max-lv']++;
            if(!mon.fav)counts['unfav-only']++;
          }
          const sig=JSON.stringify(counts);
          lastPcCounts=counts;
          if(sig!==lastPcCountsSig){
            lastPcCountsSig=sig;
            document.dispatchEvent(new CustomEvent('spider-pc-filter-counts',{detail:counts}));
          }
        }
        if(!filterActive)return set.apply(grid,arguments);
        const game=api.Game;
        const megaSet=mode==='shiny-mega'?getMegaFamilySet(api):null;
        const dupFamilies=isPen&&mode==='shiny-dup-family'?getShinyDupFamilySet(api):null;
        let monIndex=0;
        const filtered=[];
        rows.forEach(row=>{
          const mon=row&&row.m;
          if(!mon)return;
          const idx=monIndex++;
          let match=false;
          if(isPen&&mode==='shiny-dup-family'){
            match=!!mon.shiny&&!mon.fav&&dupFamilies.has(getFamilyKey(api,mon.id));
          }else{
            const rank=Number(game?.rankOf?.(mon)??mon.rank)||0;
            const level=Number(mon.level)||0;
            const maxLv=Number(api?.CONFIG?.LEVEL_MAX)||100;
            if(mode==='rank5-no-block')match=rank>=5&&!hasNature(mon);
            else if(mode==='shiny-mega')match=!!mon.shiny&&megaSet.has(Number(mon.id));
            else if(mode==='ranked-under-100')match=rank>0&&level<maxLv;
            else if(mode==='has-nature')match=hasNature(mon);
            else if(mode==='rankable')match=canRankUp(api,mon,rank);
            else if(mode==='rank5-upgrade')match=canRankToFive(api,mon,rank);
            else if(mode==='ranked-no-nature')match=rank>0&&!hasNature(mon);
            else if(mode==='ignore-max-lv')match=level<maxLv;
            else if(mode==='unfav-only')match=!mon.fav;
          }
          if(match){indices.push(idx);filtered.push(row);}
        });
        const args=lastArgs.slice();
        args[0]=filtered;
        return set.apply(grid,args);
      };
      if(typeof pin==='function')grid.pin=function(index){return pin.call(grid,toVisible(index));};
      if(typeof rect==='function')grid.rect=function(index){return rect.call(grid,toVisible(index));};
      if(typeof nearest==='function')grid.nearest=function(){return toOriginal(nearest.apply(grid,arguments));};
      if(typeof offset==='function')grid.offset=function(from,to){return offset.call(grid,toVisible(from),toVisible(to));};
      if(typeof cells==='function')grid.cells=function(callback){return cells.call(grid,function(cell,index){callback(cell,toOriginal(index));});};
      let onadd=grid.onadd;
      Object.defineProperty(grid,'onadd',{configurable:true,enumerable:true,get:()=>onadd,set:cb=>{onadd=typeof cb==='function'?(cell,index)=>cb(cell,toOriginal(index)):cb;}});
      grids.push(()=>{if(lastArgs)grid.set.apply(grid,lastArgs);});
      return grid;
    };
    try{
      Object.defineProperties(api.VGrid,Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(original)).filter(([k])=>!['name','length','prototype','caller','arguments'].includes(k))));
    }catch{}
    let timer=0;
    document.addEventListener('spider-pc-filter-counts-request',()=>{
      if(lastPcCounts)document.dispatchEvent(new CustomEvent('spider-pc-filter-counts',{detail:lastPcCounts}));
    });
    document.addEventListener('spider-pc-filter-change',()=>{
      clearTimeout(timer);
      const refresh=()=>{
        if(document.body&&document.body.classList.contains('mon-sorting')){timer=setTimeout(refresh,150);return;}
        grids.forEach(fn=>{try{fn();}catch{}});
      };
      timer=setTimeout(refresh,0);
    });
  }
  const freezeHook=new Proxy(nativeFreeze,{
    apply(target,receiver,args){
      const candidate=args[0];
      if(candidate&&typeof candidate==='object'&&'STORY' in candidate&&'Adventure' in candidate&&'Game' in candidate&&'Underground' in candidate){
        try{installPcGridFilter(candidate);}catch{}
      }
      const value=Reflect.apply(target,receiver,args);
      if(value&&typeof value==='object'&&'STORY' in value&&'Adventure' in value&&'Game' in value&&'Underground' in value){
        NS=value;
        if(Object.freeze===freezeHook)Object.freeze=nativeFreeze;
        setTimeout(()=>{try{initCandyQuickOnce();}catch{}},0);
      }
      return value;
    }
  });
  Object.freeze=freezeHook;
  const ADV=()=>NS?.Game?.S?.adv;
  const trainerKey=()=>{const trainer=NS?.Game?.S?.trainer;return trainer?trainer.since+':'+trainer.id:'';};
  const shinyBase=region=>Math.max(0,Math.min(1,Number(NS.Game.shinyRate(region))||0));
  const pbSym=Symbol.for('pc.pb.m');
  const pokeblockModel=window[pbSym];
  try{delete window[pbSym];}catch{}
  const store={
    get(key,fallback){
      try{
        const cur=localStorage.getItem('pc_c_'+key);
        if(cur!==null)return JSON.parse(cur);
        const legacy=localStorage.getItem('spider-mine-'+key);
        if(legacy!==null){
          localStorage.setItem('pc_c_'+key,legacy);
          localStorage.removeItem('spider-mine-'+key);
          return JSON.parse(legacy);
        }
        return fallback;
      }catch{return fallback;}
    },
    set(key,value){
      try{
        localStorage.setItem('pc_c_'+key,JSON.stringify(value));
        localStorage.removeItem('spider-mine-'+key);
      }catch{}
    }
  };
  // ---------- Underground (game v0.6.1) ----------
  // An expedition is settled when it leaves: Underground.send asks the server for a seed (Cloud.underSeed: the number
  // and a secret; you must be signed in), plays simulate(team, tunnel, start, seed), keeps the result and moves the
  // number S.under.n on. Its fights run on awayDice('under|<seed>|…') and each floor's loot on fixedRoll('under',
  // '<seed>:<floor>'), so nothing of an expedition is known before it leaves. Here simulate runs on sample seeds of the
  // panel's own (ugSeeds), as sample runs of how deep a team gets (an estimate), and what a run brings is the game's
  // average loot by floor (ugExpect). simulate plays in the game's sandbox, where nothing is saved, and runs here only
  // when asked. A bay's next tunnel is drawn by chance (Math.random) when its expedition leaves, so one tunnel per bay
  // is known ahead.
  const UGC = () => NS.CONFIG?.UNDERGROUND;
  const UG_GEODES = ['common', 'uncommon', 'rare', 'legendary', 'mega'];
  const ugOpen = () => { try { return (ADV()?.badges || []).includes(UGC().OPEN_BADGE); } catch { return false; } };
  // 守卫使用独立权重；旧版本没有 g 时沿用普通表。
  const ugLootWeight = (item, band, guard) => (guard && item.g ? item.g : item.w)[band];
  const ugIsArceus = (mon) => !!mon && !!NS.Game.isArceus?.(mon.id);
  const ugMonUseKey = (mon) => ugIsArceus(mon) && !mon.lent ? `arceus:${!!mon.shiny}` : mon.uid;
  const ugTakenHas = (taken, mon) => taken.has(mon.uid) || taken.has(ugMonUseKey(mon));
  const ugArceusFormsKey = (mon) => !ugIsArceus(mon) ? '' : JSON.stringify((NS.Game.S.mons || [])
    .filter((m) => ugIsArceus(m) && !!m.shiny === !!mon.shiny)
    .map((m) => [m.uid, m.id, m.level, m.rank, m.xp, m.taste, m.sb, m.ban]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  function ugUnavailable(st, mon) {
    if (!mon || st.used[mon.uid]) return true;
    const G = NS.Game;
    try {
      if (G.can(mon, 'region', 'sinnoh')) return true;
      if (mon.lent) return !!(NS.FriendLend?.lock?.(mon) || NS.FriendLend?.hereLock?.('sinnoh'));
    } catch { return true; }
    if (!ugIsArceus(mon)) return false;
    const active = (st.slots || []).flatMap((slot) => slot.mons || []);
    const same = (other) => ugIsArceus(other) && !!other.shiny === !!mon.shiny;
    return active.some(same) || Object.keys(st.used).some((uid) => {
      let other; try { other = G.getMon(uid); } catch {}
      return same(other || active.find((m) => m.uid === uid));
    });
  }
  const ugBand = (floor) => { let band = 0; UGC().LOOT.BANDS.forEach((from, i) => { if (floor >= from) band = i; }); return band; };
  // The Supreme Geode (the Mega Geode before v0.6.2) drops only while Mega Evolution is open in the game (Mega.open, a pure getter)
  const ugMegaOpen = () => { try { return !!NS.Mega?.open?.(); } catch { return false; } };
  // What a start floor multiplies the loot by: its bonus times the game's LOOT_MULT
  const ugBonus = (start) => (+UGC().START_BONUS?.[start] || 1) * (+UGC().LOOT_MULT || 1);
  // S.under as the game reads it today: on a new day (midnight in Paris) the count and who went start over, which the
  // game writes only on its next look
  function ugState() {
    const C = UGC(), G = NS.Game, U = G?.S?.under;
    if (!C || !U || typeof U !== 'object' || Array.isArray(U)) return null;
    let day;
    try { day = NS.Underground.dayKey(G.time()); } catch { return null; }
    const fresh = U.day !== day, extra = Math.min(Math.max(0, Math.floor(+U.extra || 0)), C.SLOT_BUY.length);
    const slots = Array.isArray(U.slots) ? U.slots.filter((s) => s && typeof s === 'object') : [];
    const perDay = C.PER_BOUGHT.reduce((sum, x, i) => sum + (i < extra ? x : 0), C.PER_DAY), sent = fresh ? 0 : Math.max(0, +U.sent || 0);
    return {
      C, U, day, slots, perDay, sent, left: window.__pcgUgRuntime?.rolling() ? Math.min(10, window.__pcgUgRuntime.state().maxTrips - window.__pcgUgRuntime.state().sent) : Math.max(0, perDay - sent), used: fresh ? {} : U.used || {},
      best: +U.best || 0, top: +U.top || 0, deepest: Math.max(+U.top || 0, +U.best || 0), miles: U.miles || {},
      bayCount: Math.max(C.SLOTS + extra, slots.length, ...slots.map((s) => (Number.isInteger(s.bay) ? s.bay : -1) + 1)),
    };
  }
  // 新纪录（best）只统计 RECORD_FROM 之后；起始层解锁看 max(top, best)（游戏 Underground.deepest）
  const ugStarts = (st) => [1, ...(st.C.START_FLOORS || []).filter((f) => (st.deepest ?? Math.max(st.best || 0, st.top || 0)) >= f)];
  const UG_FIXED_START = 150;
  const ugTheme = (key) => UGC().THEMES.find((x) => x.key === key) || null;
  // Each bay with its expedition and the tunnel its next one gets when that is known: the game draws again a free bay's
  // tunnel that a busy bay, or a free one before it, already shows
  function ugBays(st) {
    const next = st.U.next || {}, at = (b) => st.slots.find((s) => s.bay === b) || null, shown = (b) => at(b)?.theme || next[b] || null;
    const all = Array.from({ length: st.bayCount }, (_, b) => b);
    return all.map((b) => {
      const slot = at(b), key = ugTheme(next[b]) ? next[b] : null;
      const redraw = !slot && key != null && all.some((m) => m !== b && shown(m) === key && (at(m) || m < b));
      let prog = null;
      if (slot?.res) { try { prog = NS.Underground.progress(slot); } catch {} }
      return { bay: b, slot, prog, next: redraw ? null : key };
    });
  }
  // What the game's loot draws from now, as Underground's own pool: items of opened regions, fossils (a region's after
  // its League only once its family is in your Pokédex), plates while Arceus is out and not had yet, the Supreme Geode
  // while Mega Evolution is open
  function ugLootPool() {
    const G = NS.Game, L = UGC().LOOT, S = G.S, U = S.under || {};
    const regionOk = (reg) => { try { return !!NS.STORY.regionUnlocked(reg, S.adv); } catch { return false; } };
    const itemOk = (id) => {
      if (id.endsWith('-stone') && !/^(fire|water|thunder|leaf|moon)-/.test(id)) return regionOk(id === 'sun-stone' ? 'johto' : 'sinnoh');
      const evos = Object.values(NS.EVOLUTIONS || {}).flatMap((list) => list.filter((e) => e.item === id));
      return !evos.length || evos.some((e) => regionOk(G.regionOfDex(e.to)));
    };
    const fam = (id) => G.famIds(id).some((m) => S.dex?.[m]);
    const fossils = Object.entries(L.FOSSILS).filter(([reg]) => regionOk(reg))
      .flatMap(([reg, list]) => list.filter(([id]) => !L.FOSSIL_AFTER?.includes(reg) || fam(id)).map(([id, lv]) => ({ id, lv, reg })));
    let arceus = false;
    try { arceus = !!NS.Underground.arceusOut(); } catch {}
    const mega = ugMegaOpen();
    const items = L.ITEMS.map((x) => ({ ...x, of: x.kind === 'item' ? (x.of || [x.id]).filter(itemOk) : x.kind === 'fossil' ? fossils : null }))
      .filter((x) => (!x.of || x.of.length) && (x.kind !== 'plate' || arceus) && (x.tier !== 4 || mega));
    const pending = new Set((Array.isArray(U.slots) ? U.slots : []).flatMap((s) => (s?.res?.loot || []).flat()).filter((x) => x?.k === 'plate').map((x) => x.type));
    const plates = Object.keys(L.PLATES).filter((p) => !U.plates?.[p] && !G.owns(NS.FORMS?.plateForm(p)) && !pending.has(p));
    return { items, plates };
  }
  // v4.6：统一评分配置（plugins 内可编辑 + 预设）；没有配置时退回游戏 GEM_PRICE/GEODE_UP 推导的默认权重。
  const UG_SCORE_DEFAULT = { preset: 'balanced', geode: [108.14, 181.39, 359.8, 1000, 5000], candy: 20, fossil: 40, shard: 1, other: 5, money: 1, floor: 0.0001 };
  const ugScoreCfg = () => {
    try { return window.PcgMineScore?.get?.() || UG_SCORE_DEFAULT; } catch { return UG_SCORE_DEFAULT; }
  };
  const ugScoreSig = (cfg) => {
    try { return window.PcgMineScore?.sig?.(cfg) || JSON.stringify(cfg || ugScoreCfg()); } catch { return JSON.stringify(cfg || UG_SCORE_DEFAULT); }
  };
  function ugDerivedGeodeW() {
    const U = UGC();
    return [0, 1, 2, 3, 4].map((t) => {
      if (t > 3) return +U.GEM_PRICE?.[4] || 0;
      let reach = 1, gems = 0;
      for (let k = t; k <= 3; k++) { const stay = k < 3 ? 1 - (+U.GEODE_UP?.[k] || 0) : 1; gems += reach * stay * (+U.GEM_PRICE?.[k] || 0); reach *= 1 - stay; }
      return gems;
    });
  }
  function ugGeodeW(cfg = ugScoreCfg()) {
    return Array.isArray(cfg?.geode) && cfg.geode.length === 5 ? cfg.geode.map((v) => Number(v) || 0) : ugDerivedGeodeW();
  }
  const ugItemPrice = (id) => {
    try {
      const C = NS.CONFIG || {};
      return +C.SELL?.VALUE?.[id] || +C.EXP_CANDIES?.[id]?.price || +(C.SHOP || []).find((x) => x.id === id && x.price > 0)?.price || 0;
    } catch { return 0; }
  };
  // rewards 数组（ug-sandbox 的 detail）：[至尊, 传说, 罕见, 少见, 常见, 神奇糖果, 化石, 碎片, 其他道具, 金币]
  const ugLootValue = (w, cfg = ugScoreCfg()) => {
    if (!Array.isArray(w)) return 0;
    const W = ugGeodeW(cfg), n = (i) => Number(w[i]) || 0;
    return n(0) * (W[4] || 0) + n(1) * (W[3] || 0) + n(2) * (W[2] || 0) + n(3) * (W[1] || 0) + n(4) * (W[0] || 0)
      + n(5) * (+cfg.candy || 0) + n(6) * (+cfg.fossil || 0) + n(7) * (+cfg.shard || 0) + n(8) * (+cfg.other || 0) + n(9) / 1000 * (+cfg.money || 0);
  };
  // 一次模拟的总分：全部掉落按同一套权重计分，层数只作平手兜底（默认 0.0001/层）
  const ugRunScore = (r, cfg = ugScoreCfg()) => {
    if (!r) return 0;
    const W = ugGeodeW(cfg);
    const worth = Array.isArray(r.rewards) ? ugLootValue(r.rewards, cfg)
      : (Number(r.supreme) || 0) * (W[4] || 0) + (Number(r.legend) || 0) * (W[3] || 0);
    const floors = Math.max(0, (Number(r.depth) || 0) - (Number(r.start) || 0) + 1);
    return worth + (+cfg.floor || 0) * floors;
  };
  // 透视估值：新透视结果直接带已按当前权重算好的 value；旧结构按同一套权重兜底。
  const ugXrayWorth = (o, cfg = ugScoreCfg()) => {
    if (!o) return 0;
    if (Number.isFinite(Number(o.value))) return Number(o.value);
    const W = ugGeodeW(cfg);
    return (Number(o.common) || 0) * (W[0] || 0) + (Number(o.uncommon) || 0) * (W[1] || 0) + (Number(o.rare) || 0) * (W[2] || 0)
      + (Number(o.legend) || 0) * (W[3] || 0) + (Number(o.supreme) || 0) * (W[4] || 0)
      + (Number(o.rareCandy) || 0) * (+cfg.candy || 0) + (Number(o.otherItems) || 0) * (+cfg.other || 0)
      + (Number(o.fossils) || 0) * (+cfg.fossil || 0) + (Number(o.shards) || 0) * (+cfg.shard || 0)
      + (Number(o.money) || 0) / 1000 * (+cfg.money || 0);
  };
  // An item's price in the game (sell value, else Exp. Candy or shop price), only to show the dearest loot first
  // The loot each floor brings on average from a start floor, by the game's own odds, added up by floor: geodes by
  // tier, their worth (ugGeodeW) and the legendary and Mega ones. Each roll draws once, and again by the loot multiplier's
  // chance (the game checks it before every pass: 1 + (multiplier − 1) draws on average); a plate, while one is left to
  // find, comes with a geode of its band, so it counts as one. Cached a minute (what the game can give follows the save
  // slowly).
  let ugCache = { stamp: '', map: new Map() };
  function ugExpect(start, cfg = ugScoreCfg()) {
    const U = NS.Game.S.under || {}, stamp = [Math.floor(Date.now() / 60000), ADV()?.unlocked, (U.slots || []).length, Object.keys(U.plates || {}).length, ugMegaOpen(), ugScoreSig(cfg)].join('|');
    if (ugCache.stamp !== stamp) ugCache = { stamp, map: new Map() };
    if (ugCache.map.has(start)) return ugCache.map.get(start);
    const C = UGC(), L = C.LOOT, { items, plates } = ugLootPool(), W = ugGeodeW(cfg), passes = 1 + Math.min(1, Math.max(0, ugBonus(start) - 1));
    const sum = [0, 0, 0, 0, 0], tiers = [], geodes = [], legend = [];
    let worth = 0, best = 0;
    const roll = (band, guard, count) => {
      const weight = (x) => ugLootWeight(x, band, guard);
      const pool = items.filter((x) => weight(x) > 0 && (!guard || x.guard)), all = pool.reduce((s, x) => s + weight(x), 0);
      if (!all) return;
      const geo = pool.filter((x) => x.kind === 'geode'), geoAll = geo.reduce((s, x) => s + weight(x), 0);
      const plate = plates.length ? pool.filter((x) => x.kind === 'plate').reduce((s, x) => s + weight(x), 0) / all : 0;
      for (const x of geo) {
        const p = count * passes * (weight(x) / all + (geoAll ? (plate * weight(x)) / geoAll : 0));
        sum[x.tier] += p; worth += p * (W[x.tier] || 0); if (x.tier >= 3) best += p;
      }
    };
    for (let f = 1; f <= (+C.FLOORS || 1000); f++) {
      if (f >= start) {
        const band = ugBand(f);
        roll(band, false, L.WALL_ROLLS);
        if (C.GUARD_EVERY && f % C.GUARD_EVERY === 0) roll(band, true, L.GUARD_ROLLS);
      }
      tiers.push([...sum]); geodes.push(worth); legend.push(best);
    }
    const e = { start, tiers, geodes, legend };
    ugCache.map.set(start, e);
    return e;
  }
  // What a run to a floor brings, on average: its legendary and Supreme geodes, the worth of all its geodes (ugGeodeW) and
  // the floors it clears
  function ugGain(start, floors) {
    if (floors < start) return { legend: 0, geodes: 0, floors: 0 };
    const e = ugExpect(start), i = Math.min(floors, e.legend.length) - 1;
    return { legend: e.legend[i], geodes: e.geodes[i], floors: floors - start + 1 };
  }
  // A start floor brings more than another: more legendary and Supreme geodes, but within UG_NEAR of as many, geodes worth
  // more (a hair more of the first is not worth far fewer geodes), then more floors
  const UG_NEAR = 0.05;
  const ugMore = (a, b, legendPriority = true) => (legendPriority && Math.abs(a.legend - b.legend) >= UG_NEAR ? a.legend > b.legend : a.geodes !== b.geodes ? a.geodes > b.geodes : a.floors > b.floors);
  const UG_LEGEND = 1e12, UG_GEODE = 1e4;
  const ugValue = (g, legendPriority = true) => { const c = ugScoreCfg(); return (legendPriority ? g.legend * UG_LEGEND : 0) + g.geodes + (+c.floor || 0) * g.floors; };
  // The loot of floors from..to added up as the game pays it out
  function ugTally(floors, to) {
    const sum = { money: 0, shards: 0, items: {}, geodes: [0, 0, 0, 0, 0], fossils: [], plates: [] };
    for (const list of floors.slice(0, Math.max(0, to))) {
      for (const x of list) {
        if (x.k === 'money') sum.money += x.n;
        else if (x.k === 'shards') sum.shards += x.n;
        else if (x.k === 'item') sum.items[x.id] = (sum.items[x.id] || 0) + 1;
        else if (x.k === 'geode') sum.geodes[x.t]++;
        else if (x.k === 'fossil') sum.fossils.push(x.id);
        else if (x.k === 'plate') sum.plates.push(x);
      }
    }
    return sum;
  }
  // Who is on a Candy Factory run now, by uid, read from the save as Underground.inCandy reads it (CandyRun.run() may
  // write it): the game keeps them from going
  const ugCandy = () => new Set((Array.isArray(NS.Game.S.candy?.run?.mons) ? NS.Game.S.candy.run.mons : []).map((m) => m?.src));
  // Who can go, as Underground.why has it: in your PC, party and buddy included, not on a Candy Factory run, allowed in
  // Sinnoh while the regions are apart, and not gone yet today. With their stats now and the sum of them, and how their
  // types fare in each tunnel (ugFit), which pick who goes alone first there.
  // v4.4：好友借出的宝可梦虚拟池——汇总 FriendLend.offers()（今日可借、未锁定的）、S.fl.copies、带 lent 标记的精灵、
  // 各地区的 Raids.lentOf()，按 uid 去重并保证带 lent 标记
  let ugLentMemo = { at: 0, list: [] };
  function ugLentPool() {
    const G = NS.Game;
    if (Date.now() - ugLentMemo.at < 1500) return ugLentMemo.list;
    const out = [], seen = new Set();
    const add = (m) => {
      if (!m || m.uid == null) return;
      const k = String(m.uid);
      if (seen.has(k)) return;
      seen.add(k);
      out.push(m.lent ? m : Object.assign({}, m, { lent: { from: m.from } }));
    };
    // FriendLend.offers() 要在游戏自己的沙盒副本里读（和战斗模块同一做法：getter 会在副本上补记录，直接读实时存档可能报错或被清空）
    let offers = [];
    try {
      if (NS.FriendLend && typeof NS.FriendLend.offers === 'function' && G && typeof G.sandbox === 'function') {
        offers = G.sandbox(JSON.parse(JSON.stringify(G.S)), () => {
          const FL = NS.FriendLend, out = [];
          if (!FL || typeof FL.offers !== 'function') return out;
          for (const m of FL.offers() || []) {
            if (!m || m.uid == null) continue;
            let locked = false;
            try { locked = !!(FL.lock && FL.lock(m)); } catch {}
            if (locked) continue;
            try { out.push({ ...m, lent: m.lent ? { ...m.lent } : { from: m.from } }); } catch {}
          }
          return out;
        }) || [];
      }
    } catch {}
    if (!offers.length) {
      try {
        const FL = NS.FriendLend;
        if (FL && typeof FL.offers === 'function') for (const m of FL.offers() || []) {
          let locked = false; try { locked = !!(FL.lock && FL.lock(m)); } catch {}
          if (!locked) offers.push(m);
        }
      } catch {}
    }
    for (const m of offers) add(m);
    try { for (const m of Object.values(G?.S?.fl?.copies || {})) add(m); } catch {}
    try { for (const m of G?.S?.mons || []) if (m && m.lent) add(m); } catch {}
    try {
      for (const reg of ['sinnoh', 'kanto', 'johto', 'hoenn', 'unova', 'kalos']) {
        const uids = NS.Raids?.lentOf?.(reg);
        if (!Array.isArray(uids)) continue;
        for (const u of uids) { let m = null; try { m = G.getMon(u); } catch {} if (m) add(m); }
      }
    } catch {}
    ugLentMemo = { at: Date.now(), list: out };
    return out;
  }
  // ---- 好友助战：出发前刷新并用最新名单复核属性 ----
  const ugLentStamp = (m) => [String(m?.uid), Number(m?.id), Number(m?.level), Number(m?.rank) || 0, m?.shiny ? 1 : 0].join('|');
  async function ugLentRefresh() {
    const friends = NS?.Cloud?.friends;
    if (typeof NS?.FriendLend?.offers !== 'function') return '';
    ugLentMemo = { at: 0, list: [] };
    if (!friends) return '';
    let timer = 0, ok = false;
    try {
      const res = await Promise.race([friends.refresh(), new Promise((resolve) => { timer = setTimeout(() => resolve(null), 8000); })]);
      ok = !!res && !res.error;
    } catch {}
    finally { if (timer) clearTimeout(timer); }
    ugLentMemo = { at: 0, list: [] };
    return ok ? '' : (friends.loaded ? '好友名单这次没有刷新成功，已沿用最近一次名单。' : '暂时读不到好友名单');
  }

  // ---- 地下通道自动禁招：派出前只禁掉会让队伍少走层数的变化招式，领取/没派出/换队时自动还原 ----
  const UG_BANS_KEY = 'pcgUgTempBans';
  let ugBans = null, ugBanTimer = 0;
  function ugBanBook() {
    if (!ugBans) {
      try { const raw = JSON.parse(localStorage.getItem(UG_BANS_KEY) || 'null'); ugBans = Array.isArray(raw) ? raw : []; } catch { ugBans = []; }
    }
    return ugBans;
  }
  function ugBanWrite(list) {
    ugBans = list;
    try { if (list.length) localStorage.setItem(UG_BANS_KEY, JSON.stringify(list)); else localStorage.removeItem(UG_BANS_KEY); } catch {}
  }
  function ugUsualBan(mon) {
    if (!mon) return undefined;
    if (mon.lent) return mon.ban;
    const trip = ugBanBook().find((t) => t && t.who === trainerKey() && Array.isArray(t.mons) && t.mons.some((m) => String(m.uid) === String(mon.uid)));
    const item = trip && trip.mons.find((m) => String(m.uid) === String(mon.uid));
    return item && String(item.set) === String(mon.ban) ? item.prev : mon.ban;
  }
  // 只挑变化招式（不造成伤害、且不是玩家原本就禁用的）
  function ugIdleMoves(mon) {
    if (!mon || mon.lent) return [];
    const G = NS.Game;
    if (typeof G?.learnOf !== 'function' || typeof G?.movePower !== 'function') return [];
    let known = [];
    try { known = [...new Set(G.learnOf({ ...mon, ban: undefined }).filter(([level]) => level <= mon.level).map(([, key]) => key))]; } catch { return []; }
    const usual = ugUsualBan(mon) || [];
    known = known.filter((key) => !usual.includes(key));
    let hasDamage = false;
    try { hasDamage = known.some((key) => G.movePower(key, mon) > 0); } catch {}
    if (!hasDamage) return [];
    return known.filter((key) => { try { return NS.STATUS?.MOVES?.[key] && NS.MOVES?.[key] && !(G.movePower(key, mon) > 0); } catch { return false; } });
  }
  function ugIdleOf(team, job) {
    const memo = (job && (job.idle ||= new Map())) || new Map();
    const list = (team || []).map((mon) => {
      if (!mon || mon.uid == null) return null;
      const key = String(mon.uid) + ':' + mon.id + ':' + mon.level;
      if (!memo.has(key)) memo.set(key, ugIdleMoves(mon));
      return [mon.uid, memo.get(key)];
    }).filter((x) => x && x[1] && x[1].length);
    return list.length ? Object.fromEntries(list) : null;
  }
  function ugIdleText(team, idle) {
    if (!idle) return '';
    return (team || []).filter((m) => m && (idle[m.uid] || idle[String(m.uid)])).map((m) => (NS.Game?.DEX?.[m.id]?.name || ('#' + m.id)) + '的' + (idle[m.uid] || idle[String(m.uid)]).map(moveLabel).join('、')).join('，');
  }
  const ugBanFind = (uid) => allOwnedMons(NS?.Game?.S).find((m) => m && String(m.uid) === String(uid));
  function ugBanOn(bay, runN, uids, idle) {
    ugBanOff((trip) => trip.bay === bay || trip.mons.some((m) => uids.some((u) => String(u) === String(m.uid))));
    if (!idle) return;
    const elite = readEliteTempBans()?.entries || [], mons = [];
    for (const uid of uids) {
      const moves = idle[uid] || idle[String(uid)];
      const mon = moves && ugBanFind(uid);
      if (!mon) continue;
      const other = elite.find((item) => String(item.uid) === String(uid));
      const prev = (other ? other.prevBan : mon.ban) || null;
      const set = [...new Set([...(prev || []), ...moves])];
      mons.push({ uid, prev: prev && prev.length ? [...prev] : null, set });
    }
    if (!mons.length) return;
    ugBanWrite([...ugBanBook(), { who: trainerKey(), bay, runN, uids: [...uids], sent: false, mons }]);
    let kept = null; try { kept = localStorage.getItem(UG_BANS_KEY); } catch {}
    if (kept !== JSON.stringify(ugBanBook())) { ugBans = ugBanBook().slice(0, -1); return; }
    for (const { uid, set } of mons) { const mon = ugBanFind(uid); if (mon) mon.ban = [...set]; }
    try { NS.Game.save?.(); } catch {}
    ugBanWatch();
  }
  function ugBanOff(which) {
    const book = ugBanBook(), who = trainerKey();
    const back = book.filter((trip) => trip && trip.who === who && which(trip));
    if (!back.length) return;
    for (const { mons } of back) for (const { uid, prev, set } of mons) {
      const mon = ugBanFind(uid);
      if (!mon || String(mon.ban) !== String(set)) continue;
      if (prev && prev.length) mon.ban = [...prev]; else delete mon.ban;
    }
    ugBanWrite(book.filter((trip) => !back.includes(trip)));
    try { NS.Game.save?.(); } catch {}
  }
  const ugTeamSig = (list) => (Array.isArray(list) ? list.map(String).sort().join('|') : '');
  function ugBanSync() {
    if (!NS?.Game?.S || NS.TabLock?.mine?.() === false) return;
    const who = trainerKey(), book = ugBanBook();
    if (!who || !book.some((trip) => trip && trip.who === who)) { clearInterval(ugBanTimer); ugBanTimer = 0; return; }
    const S = NS.Game.S, away = new Set((S.under?.slots || []).flatMap((slot) => (slot?.mons || []).map((m) => String(m?.uid))));
    let changed = false;
    for (const trip of book) if (trip && trip.who === who && !trip.sent && trip.uids.every((uid) => away.has(String(uid)))) { trip.sent = true; changed = true; }
    if (changed) ugBanWrite(book);
    ugBanOff((trip) => trip.sent
      ? !trip.mons.some(({ uid }) => away.has(String(uid)))
      : (Number(S.under?.n) || 0) > Number(trip.runN) || ugTeamSig(ugTeamOf(trip.bay)) !== ugTeamSig(trip.uids));
  }
  function ugBanWatch() {
    if (!ugBanTimer) ugBanTimer = setInterval(() => { try { ugBanSync(); } catch {} }, 1500);
  }
  try { if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('storage', (event) => { if (event.key === UG_BANS_KEY) { ugBans = null; if (ugBanBook().length) ugBanWatch(); } }); } catch {}
  try { if (ugBanBook().length) ugBanWatch(); } catch {}
  // v4.4：估算一只宝可梦的能力值（statsOf 不可用时，如好友借出的精灵）：
  // 种族值按等级折算，再乘性格（口味）加成与等阶加成（RANK_STAT^阶数）；不计算闪光加成
  function ugEstStats(G, mon) {
    const C = NS.CONFIG || {}, D = G.DEX?.[mon.id] || {};
    const keys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    const raw = D.stats || D.baseStats || D.base || {};
    const base = Array.isArray(raw) ? raw : keys.map((k) => +(raw[k] ?? raw[k.toUpperCase()] ?? 0) || 0);
    const lv = Math.max(1, Math.min(+C.MAX_LEVEL || 100, +mon.level || 100));
    let rank = 0;
    try { const r = G.rankOf?.(mon); rank = r != null ? +r || 0 : +(mon.rank) || 0; } catch { rank = +(mon.rank) || 0; }
    rank = Math.max(0, Math.min(9, Math.floor(rank)));
    const rankMult = Math.pow(+(C.UNDERGROUND?.RANK_STAT || 1.15), rank);
    const up = mon.taste?.up || {}, dn = mon.taste?.h || null;
    const eff = (n) => { try { return NS.TASTES && typeof NS.TASTES.eff === 'function' ? NS.TASTES.eff(n) : (+n || 0); } catch { return +n || 0; } };
    const dis = +(C.TASTES?.DIS0 || 0.1);
    const stats = {};
    keys.forEach((k, i) => {
      const b = +base[i] || 80;
      let v = Math.floor((2 * b * lv) / 100) + 5 + (k === 'hp' ? lv + 10 : 0);
      if (k !== 'hp') {
        if (dn === k) v *= 1 - dis;
        const u = eff(up[k]);
        if (u > 0) v *= 1 + u;
      }
      stats[k] = Math.max(1, Math.round(v * rankMult));
    });
    return stats;
  }
  function ugPool(st, scope) {
    const G = NS.Game, out = [], themes = st.C.THEMES.map((x) => x.key), candy = ugCandy(), seen = new Set();
    // v4.3：把所有可派的宝可梦放进候选池——电脑里的，以及好友借出的（S.fl.copies / 带 lent 标记，Game.getMon 按 uid 能找到）
    const add = (mon, fromCopies) => {
      if (!mon?.uid || seen.has(String(mon.uid)) || ugUnavailable(st, mon) || candy.has(mon.uid)) return;
      const lent = !!(fromCopies || mon.lent || NS.FriendLend?.isCopy?.(String(mon.uid)));
      if (scope?.noBorrow === true && lent) return;

      seen.add(String(mon.uid));
      let stats = {};
      try { stats = G.statsOf(mon) || {}; } catch {}
      // 好友借出的精灵（FriendLend.offers）若 statsOf 算不出能力值，按「种族值 + 性格加成 + 等阶加成」估算（不计闪光加成）
      if (!Object.values(stats).some((v) => +v > 0)) stats = ugEstStats(G, mon);
      const power = Object.values(stats).reduce((s, v) => s + (+v || 0), 0);
      out.push({ mon, stats, power, lent, fit: Object.fromEntries(themes.map((th) => [th, ugFit(mon, th)])) });
    };
    // 好友借出的（虚拟池）先加入候选池（同条件时排在前面）；再是自己的宝可梦
    if (scope?.noBorrow !== true) try { for (const mon of ugLentPool()) add(mon, true); } catch {}
    for (const mon of G.S.mons || []) add(mon, false);
    return out;
  }
  // Of some Pokémon, those worth a try: none that another of its kind the game's team picker keeps it from going with
  // (Game.holdsOne, a shiny one and a plain one counting apart) beats or matches in level and in every stat, as it goes
  // no deeper in its place, and a copy the simulation cannot tell apart would only be played for nothing. Of two alike,
  // the one with more experience, else the first.
  const UG_STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const ugRankOfMon = (m) => { try { const r = NS.Game.rankOf?.(m); if (r != null) return Math.max(0, Math.floor(+r) || 0); } catch {} return Math.max(0, Math.floor(+(m?.rank) || 0)); };
  // v4.4：同种同阶时优先保留好友借出的那一只（好友的盖过自己的同种同阶精灵；自己的即使略强也让位）
  const ugCovers = (q, p) => {
    if (!q?.mon || !p?.mon || q.mon.id !== p.mon.id) return false;
    const ql = !!q.mon.lent, pl = !!p.mon.lent;
    if (ql !== pl) return ql && ugRankOfMon(q.mon) === ugRankOfMon(p.mon) && !!NS.Game.holdsOne([q.mon.uid], p.mon);
    return (+q.mon.level || 0) >= (+p.mon.level || 0) && UG_STATS.every((k) => (+q.stats[k] || 0) >= (+p.stats[k] || 0)) && !!NS.Game.holdsOne([q.mon.uid], p.mon);
  };
  const ugField = (list) => list.filter((p, i) => !list.some((q, j) => j !== i && ugCovers(q, p)
    && (!ugCovers(p, q) || (!!q.mon.lent !== !!p.mon.lent ? !!q.mon.lent
      : (+q.mon.xp || 0) > (+p.mon.xp || 0) || ((+q.mon.xp || 0) === (+p.mon.xp || 0) && j < i)))));
  // How a Pokémon's types fare in a tunnel by the game's type chart: the wild Pokémon and guards there all share one of
  // the tunnel's types, and each side attacks with its best move, its own types getting a bonus. So: the best of its
  // types against the tunnel's, over what the tunnel's types do to it; 1 when either side's types are unknown.
  function ugFit(mon, th) {
    const chart = NS.TYPE_CHART || {}, mine = NS.Game.DEX?.[mon.id]?.types || [], theirs = ugTheme(th)?.types || [];
    if (!mine.length || !theirs.length) return 1;
    const eff = (a, d) => chart[a]?.[d] ?? 1;
    const hit = theirs.reduce((sum, d) => sum + Math.max(...mine.map((a) => eff(a, d))), 0) / theirs.length;
    const take = theirs.reduce((sum, a) => sum + mine.reduce((p, d) => p * eff(a, d), 1), 0) / theirs.length;
    return (hit + 0.5) / (take + 0.5);
  }
  // ---- Teams for each tunnel: the first team, and the second from the Pokémon left ----
  // Found by the game's own simulate, in the game's sandbox, which saves nothing. How deep three go together is no sum
  // of how deep each goes alone (alone, nearly all fall to the same guard): it turns on how their types meet the
  // tunnel's foes and on each run's dice, so threes are played, never guessed. Each is played on the same UG_NUMS sample
  // runs (ugSeeds), so how deep a team gets is an estimate. The candidates are the UG_CANDS strongest by stats and the
  // UG_CANDS strongest by stats and types (ugFit) of those with UG_FLOOR of the strongest one's stats at least (a weaker
  // one, however its types fare, goes down far sooner), less those not worth a try (ugField). A search starts from the
  // threes already played that those Pokémon can make and the UG_SEEDS threes of the candidates strongest by either
  // measure: the UG_KEEP deepest of them on the first sample go on the others too, and the deepest on average is where
  // it starts. Then, up to UG_ROUNDS times, each place of that three tries a shortlist ranked by strength and type fit.
  // The UG_KEEP deepest of those on the first sample go on the others too, and the deepest on
  // average takes over when it gets deeper by more than UG_STEP (a smaller step is well within one run's swing, and each
  // step plays a new set of threes). The UG_FINAL deepest threes on those runs then go on as many runs again, and the
  // deeper half of them on as many more; the deepest on average is the team: one run swings by 20 floors and more
  // (strong threes at Rank V: 15 to 30 from one run to the next), so of threes close on UG_NUMS runs, the one ahead is
  // often behind on more. The second team is found the same way among the Pokémon left, so both can leave together, and
  // the bays' plan (ugPlanBays) searches the same way among the Pokémon its other picks leave. Each team then starts
  // from the floor you have opened that brings the most on average: each is played on the first sample run, and the
  // UG_TRY bringing the most there on the search's others too; legendary and Supreme geodes count first, or within UG_NEAR
  // of as many, the geodes' worth, then floors (ugMore). From there it plays all UG_SURE. A team's Pokémon go strongest
  // first: the order hardly matters, as they fight one at a time.
  const UG_FLOOR = 0.6, UG_STEP = 0.01;
  const UG_PRESETS = {
    fast: { cands: 8, seeds: 6, keep: 2, rounds: 2, swaps: 4, nums: 2, final: 2, tryStarts: 1, sure: 6, twoWayRedo: false },
    precise: { cands: 10, seeds: 12, keep: 3, rounds: 3, swaps: 6, nums: 3, final: 4, tryStarts: 2, sure: 12, twoWayRedo: true },
  };
  const ugPresetOf = (fastMode) => (fastMode ? UG_PRESETS.fast : UG_PRESETS.precise);
  const ugOne = (starts, P) => {
    const pick = P.seeds + 3 * P.keep * (P.nums - 1) + P.rounds * 3 * P.swaps + (P.final + Math.max(1, Math.floor(P.final / 2))) * P.nums;
    return pick + starts.length - 1 + P.tryStarts * (P.nums - 1) + Math.max(0, P.sure - P.nums);
  };
  const ugResults = { plan: null, ten: null, recommend: null };
  let ugJob = null, ugCompleted = null;
  const ugSeeds = (day, sure = UG_PRESETS.precise.sure) => Array.from({ length: sure }, (_, k) => `cc.${day}.${k}`);
  // A team's floors in a tunnel from a start floor on a sample run, whatever order its Pokémon go in (the game's
  // simulate gets as deep in any), kept for the game day by what sets them: each one's species, level and rank
  let ugMemo = { day: null, map: new Map() };
  const ugMemoOf = (day) => (ugMemo.day === day ? ugMemo.map : (ugMemo = { day, map: new Map() }).map);
  // Isolated MV3 sandbox bridge: runs Underground.simulate() inside ug-sandbox.html where 0ms timers
  // execute as microtasks (30x-80x faster than main-page setTimeout throttling) without touching
  // window.setTimeout or changing any pairing logic, seeds, or ranking order. Automatically falls
  // back to main-page NS.Underground.simulate() if the sandbox is unavailable.
  const ugSbPending = new Map();
  let ugSbSeq = 0;
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('message', (event) => {
      if (event.source !== window || event.origin !== location.origin || !event.data) return;
      const msg = event.data;
      if (msg.type === 'pc-ch:sr' || msg.type === 'pc-ch:mr') {
        const cb = ugSbPending.get(msg.id);
        if (cb) {
          ugSbPending.delete(msg.id);
          cb(msg);
        }
      }
    });
  }
  function ugSbCall(type, payload, timeoutMs) {
    if (typeof window === 'undefined' || typeof window.postMessage !== 'function') return Promise.resolve({ ok: false });
    return new Promise((resolve) => {
      const id = ++ugSbSeq;
      const timer = setTimeout(() => { ugSbPending.delete(id); resolve({ ok: false, error: 'timeout' }); }, timeoutMs);
      ugSbPending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
      try {
        window.postMessage({ ...payload, type, id }, location.origin);
      } catch {
        clearTimeout(timer);
        ugSbPending.delete(id);
        resolve({ ok: false });
      }
    });
  }
  async function ugPrepareSandbox(job) {
    try {
      let saveObj = NS.Game.S;
      try {
        const lent = ugLentPool();
        if (lent.length) {
          const copies = { ...(NS.Game.S.fl?.copies || {}) };
          for (const m of lent) copies[String(m.uid)] = m;
          saveObj = { ...NS.Game.S, fl: { ...(NS.Game.S.fl || {}), copies } };
        }
      } catch {}
      const tempBook = ugBanBook().filter((trip) => trip && trip.who === trainerKey());
      if (tempBook.length) {
        // 计算用的存档副本里把临时禁招还原成玩家原来的禁招，避免影响其他队伍的模拟
        const prevByUid = new Map();
        for (const trip of tempBook) for (const m of trip.mons || []) prevByUid.set(String(m.uid), m.prev);
        const fixMon = (m) => {
          if (!m || !prevByUid.has(String(m.uid))) return m;
          const copy = { ...m }, prev = prevByUid.get(String(m.uid));
          if (Array.isArray(prev) && prev.length) copy.ban = [...prev]; else delete copy.ban;
          return copy;
        };
        const fixList = (list) => Array.isArray(list) ? list.map(fixMon) : list;
        saveObj = { ...saveObj, mons: fixList(saveObj.mons) };
        if (saveObj.pension) saveObj = { ...saveObj, pension: { ...saveObj.pension, mons: (saveObj.pension.mons || []).map((x) => x && x.mon ? { ...x, mon: fixMon(x.mon) } : x) } };
        if (saveObj.under) saveObj = { ...saveObj, under: { ...saveObj.under, slots: (saveObj.under.slots || []).map((s) => s && Array.isArray(s.mons) ? { ...s, mons: fixList(s.mons) } : s) } };
      }
      const saveJson = JSON.stringify(saveObj);
      const res = await ugSbCall('pc-ch:s', { saveJson, corePct: job.scope?.corePct ?? 100 }, 190000);
      job.useSandbox = !!res?.ok;
      job.workers = job.useSandbox ? Math.max(1, Number(res?.workers) || 1) : 0;
      job.sbErrors = 0;
    } catch {
      job.useSandbox = false;
      job.workers = 0;
    }
  }
  const UG_SLICE_MS = 12, UG_CONCURRENCY = 8;
  const ugPerfNow = () => (globalThis.performance && typeof performance.now === 'function' ? performance.now() : Date.now());
  let ugSliceAt = ugPerfNow();
  const ugBreatheQ = [];
  const ugBreatheCh = typeof MessageChannel === 'function' ? new MessageChannel() : null;
  if (ugBreatheCh) {
    ugBreatheCh.port1.onmessage = () => {
      ugSliceAt = ugPerfNow();
      const fns = ugBreatheQ.splice(0, ugBreatheQ.length);
      for (const fn of fns) fn();
    };
  }
  const ugBreathe = () => {
    const elapsed = ugPerfNow() - ugSliceAt;
    if (elapsed < UG_SLICE_MS) return Promise.resolve();
    if (!ugBreatheCh) return new Promise((resolve) => setTimeout(() => { ugSliceAt = ugPerfNow(); resolve(); }, 0));
    return new Promise((resolve) => {
      ugBreatheQ.push(resolve);
      if (ugBreatheQ.length === 1) ugBreatheCh.port2.postMessage(null);
    });
  };
  async function ugRunPool(items, fn, job, limit) {
    if (!items.length) return [];
    const effLimit = limit || (job?.useSandbox ? Math.max(4, (job.workers || 1) * 2) : UG_CONCURRENCY);
    const out = new Array(items.length);
    let nextIdx = 0;
    const workers = Math.min(effLimit, items.length);
    await Promise.all(Array.from({ length: workers }, async () => {
      while (nextIdx < items.length) {
        if (job?.stop) throw new Error('stopped');
        const idx = nextIdx++;
        out[idx] = await fn(items[idx], idx);
      }
    }));
    return out;
  }
  async function ugSim(team, themeKey, start, n, job) {
    const key = `${team.map((m) => `${m.uid}:${m.id}:${m.level}:${m.rank || 0}`).sort().join(',')}|${themeKey}|${start}|${n}`, memo = (job.memo ||= new Map());
    if (memo.has(key)) return memo.get(key);
    const inflight = (job.inflight ||= new Map());
    if (inflight.has(key)) return inflight.get(key);
    const run = (async () => {
      if (job.stop) throw new Error('stopped');
      const at = Date.now();
      let floors = null;
      if (job.useSandbox) {
        const res = await ugSbCall('pc-ch:m', { uids: team.map((m) => m.uid), themeKey, start, seed: n }, 60000);
        if (res?.ok && Number.isFinite(res.floors)) {
          floors = Math.max(0, Math.floor(res.floors));
          job.sbErrors = 0;
        } else if (!team.some((m) => m && m.lent) && ++job.sbErrors >= 5) {
          job.useSandbox = false;
          job.workers = 0;
        }
      }
      if (floors === null) {
        await ugBreathe();
        if (job.stop) throw new Error('stopped');
        let r = null;
        try { r = await NS.Underground.simulate(team, NS.Underground.themeOf(themeKey), start, n); } catch {}
        floors = Math.max(0, Math.floor(+r?.floors || 0));
      }
      job.last = Date.now() - at;
      job.done++;
      memo.set(key, floors);
      return floors;
    })();
    inflight.set(key, run);
    try { return await run; } finally { inflight.delete(key); }
  }
  const ugMean = (list) => list.reduce((sum, v) => sum + v, 0) / Math.max(1, list.length);
  function ugThrees(list) {
    const out = [];
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) for (let c = b + 1; c < list.length; c++) out.push([list[a], list[b], list[c]]);
    return out;
  }
  // A three the game's team picker lets go together, as Game.holdsOne has it: no two of one Pokémon (a shiny one and a
  // plain one of a kind count apart) and no pair it keeps apart (Reshiram with Kyurem or White Kyurem, Zekrom with
  // Kyurem or Black Kyurem)
  // v4.3：队伍里最多带一只好友借出的宝可梦（一个矿坑一只），其余仍按游戏选队限制
  const ugCanGo = (ps) => ps.every((p, i) => !NS.Game.holdsOne(ps.slice(0, i).map((q) => q.mon.uid), p.mon))
    && ps.filter((p) => p?.mon?.lent).length <= 1
    && ps.filter((p) => ugIsArceus(p?.mon)).length <= 1;
  async function ugTunnel(th, pool, starts, nums, job) {
    const P = job.preset;
    const firstStart = starts[0];
    const score = (p) => p.power * p.fit[th], power = (p) => p.power;
    const played = new Map(), found = [];
    const three = (ps) => {
      const key = ps.map((p) => p.mon.uid).sort().join('|');
      if (!played.has(key)) played.set(key, { ps, by: new Map() });
      return played.get(key);
    };
    const on = async (x, n) => { if (!x.by.has(n)) x.by.set(n, await ugSim(x.ps.map((p) => p.mon), th, firstStart, n, job)); return x.by.get(n); };
    const mean = (x, ns) => ugMean(ns.map((n) => x.by.get(n)));
    const deepest = async (list, ns) => {
      const few = [...new Set(list)];
      await ugRunPool(few, (x) => on(x, ns[0]), job);
      few.sort((a, b) => b.by.get(ns[0]) - a.by.get(ns[0])).splice(P.keep);
      const restTasks = [];
      for (const x of few) for (const n of ns.slice(1)) restTasks.push([x, n]);
      await ugRunPool(restTasks, ([x, n]) => on(x, n), job);
      return few.sort((a, b) => mean(b, ns) - mean(a, ns) || b.by.get(ns[0]) - a.by.get(ns[0]))[0] || null;
    };
    const look = nums.slice(0, P.nums);
    const pick = async (taken, ns = look) => {
      const free = pool.filter((p) => !ugTakenHas(taken, p.mon)), top = (list, f) => [...list].sort((a, b) => f(b) - f(a)).slice(0, P.cands);
      const floor = UG_FLOOR * Math.max(0, ...free.map(power)), sum = (f) => (ps) => ps.reduce((s, p) => s + f(p), 0);
      const cands = ugField([...new Set([...top(free, power), ...top(free.filter((p) => p.power >= floor), score)])]);
      const seeds = [...new Set([...found, ...played.values()])].filter((x) => x.ps.every((p) => !ugTakenHas(taken, p.mon)) && (found.includes(x) || x.by.has(ns[0])));
      const swapByFit = [...cands].sort((a, b) => score(b) - score(a));
      const swapByPower = [...cands].sort((a, b) => power(b) - power(a));
      const swapOrder = [...new Set(swapByFit.flatMap((p, i) => [p, swapByPower[i]]))];
      const seen = new Set(seeds), all = ugThrees(cands).filter(ugCanGo);
      const byScore = [...all].sort((a, b) => sum(score)(b) - sum(score)(a)), byPower = [...all].sort((a, b) => sum(power)(b) - sum(power)(a));
      for (let i = 0, fresh = 0; fresh < P.seeds && i < all.length; i++) {
        for (const ps of [byScore[i], byPower[i]]) {
          const x = fresh < P.seeds && three(ps);
          if (x && !seen.has(x)) { seen.add(x); seeds.push(x); fresh++; }
        }
      }
      let cur = await deepest(seeds, ns);
      for (let r = 0; cur && r < P.rounds; r++) {
        const next = [];
        for (let i = 0; i < 3; i++) {
          let tried = 0;
          for (const p of swapOrder) {
            if (cur.ps.includes(p)) continue;
            const ps = cur.ps.map((q, j) => (j === i ? p : q));
            if (!ugCanGo(ps)) continue;
            next.push(three(ps));
            if (++tried === P.swaps) break;
          }
        }
        const won = await deepest(next, ns);
        if (!won || mean(won, ns) <= mean(cur, ns) * (1 + UG_STEP)) break;
        cur = won;
      }
      const close = [...played.values()].filter((x) => x.ps.every((p) => !ugTakenHas(taken, p.mon)) && ns.every((n) => x.by.has(n)))
        .sort((a, b) => mean(b, ns) - mean(a, ns)).slice(0, P.final);
      const more = nums.slice(0, Math.min(nums.length, 2 * P.nums)), most = nums.slice(0, Math.min(nums.length, 3 * P.nums));
      const moreTasks = [];
      for (const x of close) for (const n of more) moreTasks.push([x, n]);
      await ugRunPool(moreTasks, ([x, n]) => on(x, n), job);
      const last = close.sort((a, b) => mean(b, more) - mean(a, more) || mean(b, ns) - mean(a, ns)).slice(0, Math.max(1, Math.floor(P.final / 2)));
      const mostTasks = [];
      for (const x of last) for (const n of most) mostTasks.push([x, n]);
      await ugRunPool(mostTasks, ([x, n]) => on(x, n), job);
      if (last.length) cur = last.sort((a, b) => mean(b, most) - mean(a, most) || mean(b, more) - mean(a, more))[0];
      if (cur && !found.includes(cur)) found.push(cur);
      return cur && { ps: [...cur.ps].sort((a, b) => b.power - a.power), at: nums.filter((n) => cur.by.has(n)).map((n) => cur.by.get(n)) };
    };
    const team = async (x) => {
      const mons = x.ps.map((p) => p.mon), gain = (s, at) => {
        const all = at.map((r) => ugGain(s, r)), mean = (k) => ugMean(all.map((g) => g[k]));
        return { legend: mean('legend'), geodes: mean('geodes'), floors: mean('floors') };
      };
      let best = { start: firstStart, at: x.at.slice(0, P.nums) };
      best.gain = gain(firstStart, best.at);
      const legendPri = job.scope?.legendPriority !== false;
      const tried = [];
      const minAdvance = 5;
      for (const s of starts.slice(1)) {
        const r = await ugSim(mons, th, s, look[0], job);
        if (r < s + minAdvance - 1) break;
        tried.push({ start: s, at: [r], gain: gain(s, [r]) });
      }
      tried.sort((a, b) => ugMore(b.gain, a.gain, legendPri) - ugMore(a.gain, b.gain, legendPri));
      const topTried = tried.slice(0, P.tryStarts);
      const tryTasks = [];
      for (const c of topTried) for (const [i, n] of look.slice(1).entries()) tryTasks.push([c, i, n]);
      const tryRes = await ugRunPool(tryTasks, ([c, , n]) => ugSim(mons, th, c.start, n, job), job);
      for (let i = 0; i < tryTasks.length; i++) tryTasks[i][0].at.push(tryRes[i]);
      for (const c of topTried) {
        c.gain = gain(c.start, c.at);
        const safe = c.at.every((r) => r >= c.start) && c.gain.floors >= minAdvance;
        if (safe && ugMore(c.gain, best.gain, legendPri)) best = c;
      }
      const at = best.start === firstStart ? [...x.at] : [...best.at];
      const remNums = nums.slice(at.length);
      const remVals = await ugRunPool(remNums, (n) => ugSim(mons, th, best.start, n, job), job);
      for (const v of remVals) at.push(v);
      const startMap = new Map();
      const addOpt = (s, samples) => {
        const depth = Math.round(ugMean(samples));
        if (depth < s) return;
        const g = expectedGeodes({ start: s, floors: depth });
        startMap.set(s, { start: s, depth, legend: g[3] || 0, supreme: g[4] || 0 });
      };
      addOpt(firstStart, x.at.slice(0, P.nums));
      for (const c of tried) addOpt(c.start, c.at);
      addOpt(best.start, at);
      const startOptions = [...startMap.values()].sort((a, b) => a.start - b.start);
      return { mons, start: best.start, nums, at, floors: Math.round(ugMean(at)), value: ugValue(gain(best.start, at), legendPri), startOptions };
    };
    const first = await pick(new Set()), second = first && await pick(new Set(first.ps.map((p) => ugMonUseKey(p.mon))));
    const teams = [];
    for (const x of [first, second].filter(Boolean)) teams.push(await team(x));
    teams.sort((a, b) => b.value - a.value);
    return { teams, pick, team };
  }
  // 规则签名：游戏版本/主题列表/纪录重置日/墙时间/掉落与敌人生成参数变化后，旧方案不再复用
  const ugRulesSig = () => {
    const C = UGC() || {};
    return [
      NS.CONFIG?.VERSION || '', C.RECORD_FROM || 0, (C.THEMES || []).map((x) => x.key).join(','),
      C.WALL_MS ?? '', JSON.stringify(C.WALL_FROM || {}), JSON.stringify(C.WALL_DEEP || {}), JSON.stringify(C.WALL_SLOW || []),
      C.FLOOR_EXTRA ?? '', C.STEP_MS ?? '', C.LOOT_MULT ?? '', C.GUARD_EVERY ?? '',
      JSON.stringify(C.EXTRA_FIGHTS || {}), JSON.stringify(C.FOE_RANKS || {}), JSON.stringify(C.LOOT || {}), 'arceus-forms-v1',
      C.DEEP_FROM ?? '', C.DEEP_OVER ?? '', C.DEEP2_FROM ?? '', C.DEEP2_OVER ?? '',
    ].join('|');
  };
  // 自动跳过只作用于用户勾选之外的主题：excludedThemes 由界面传入
  const ugExcludedThemes = (scope) => new Set((Array.isArray(scope?.excludedThemes) ? scope.excludedThemes : []).map(String));
  const ugAllowedTheme = (theme, scope) => !ugExcludedThemes(scope).has(theme);
  const ugMatches = (result, scope) => result?.rulesSig === ugRulesSig() && !!result?.scope && minePlanMode(result.scope) === minePlanMode(scope) && (Number(result.scope.scanDepth)||400) === (Number(scope.scanDepth)||400) && result.scope.start150 === scope.start150 && !!result.scope.fastMode === !!scope.fastMode && (result.scope.legendPriority !== false) === (scope.legendPriority !== false) && !!result.scope.autoSkip === !!scope.autoSkip && !!result.scope.noBorrow === !!scope.noBorrow && JSON.stringify([...(result.scope.excludedThemes || [])].sort()) === JSON.stringify([...(scope.excludedThemes || [])].sort()) && JSON.stringify([...(result.scope.excludedUids || [])].sort()) === JSON.stringify([...(scope.excludedUids || [])].sort()) && result?.scoreSig === ugScoreSig();
  let ugXrayCache = { key: '', data: null };
  const ugXrayFloorCaches = new Map();
  function ugXrayLoot(runN, start, maxFloor, lootPool, cfg = ugScoreCfg()) {
    const G = NS.Game, U = UGC(), L = U.LOOT;
    const items = lootPool.items;
    const plates = [...lootPool.plates];
    const bonus = (Number(U.START_BONUS?.[start]) || 1) * (Number(U.LOOT_MULT) || 1);
    const megaOpen = ugMegaOpen();
    const guardEvery = Number(U.GUARD_EVERY) || 10;
    const wallRolls = Number(L.WALL_ROLLS) || 0;
    const guardRolls = Number(L.GUARD_ROLLS) || 0;
    const bandOf = (f) => NS.Underground.bandOf(f);
    const W = ugGeodeW(cfg);
    const floorValues = new Array(Math.max(0, maxFloor)).fill(0);
    const supremeFloors = [];
    const legendFloors = [];
    let common = 0, uncommon = 0, rare = 0, rareCandy = 0, otherItems = 0, fossils = 0, shards = 0, money = 0, value = 0;
    const add = (v) => { value += v; };
    const q = (x, mult, roll) => { const z = Number(x) * mult; return Math.floor(z) + (roll < z % 1 ? 1 : 0); };
    for (let fl = 1; fl <= maxFloor; fl++) {
      if (fl < start) { floorValues[fl - 1] = 0; continue; }
      let seq = 0;
      const rng = () => G.fixedRoll('under', `${runN}:${fl}`, seq++);
      const pickW = (list, wFn) => {
        let r = rng() * list.reduce((s, x) => s + wFn(x), 0);
        for (const x of list) if ((r -= wFn(x)) < 0) return x;
        return list[list.length - 1];
      };
      const band = bandOf(fl);
      const mr = rng(); // fight money
      const m = q(L.FIGHT[band], bonus, mr);
      money += m;
      add(m / 1000 * (+cfg.money || 0));
      const doRolls = (isGuard, count) => {
        for (let i = 0; i < count; i++) {
          for (let rep = 0; rep < (rng() < bonus - 1 ? 2 : 1); rep++) {
            const weight = (x) => ugLootWeight(x, band, isGuard);
            const avail = items.filter((x) => weight(x) > 0 && (!isGuard || x.guard) && (x.tier !== 4 || megaOpen));
            if (!avail.length) continue;
            const picked = pickW(avail, weight);
            const guardMul = isGuard ? (Number(L.GUARD_MULT) || 1) : 1;
            if (picked.kind === 'money') {
              const raw = (Number(L.MONEY?.[band]) || 0) * guardMul;
              money += raw;
              add(raw / 1000 * (+cfg.money || 0));
            } else if (picked.kind === 'shards') {
              const raw = (Number(L.SHARDS?.[band]) || 0) * guardMul;
              shards += raw;
              add(raw * (+cfg.shard || 0));
            } else if (picked.kind === 'item' || picked.kind === 'fossil') {
              rng();
              if (picked.kind === 'fossil') { fossils++; add(+cfg.fossil || 0); }
              else if (picked.id === 'rare-candy') { rareCandy++; add(+cfg.candy || 0); }
              else { otherItems++; add(+cfg.other || 0); }
            } else if (picked.kind === 'geode') {
              const t = picked.tier;
              if (t === 4 && megaOpen) { supremeFloors.push(fl); add(W[4] || 0); }
              else if (t === 3) { legendFloors.push(fl); add(W[3] || 0); }
              else if (t === 2) { rare++; add(W[2] || 0); }
              else if (t === 1) { uncommon++; add(W[1] || 0); }
              else { common++; add(W[0] || 0); }
            } else if (picked.kind === 'plate') {
              if (!plates.length) continue;
              const pType = pickW(plates, () => 1);
              plates.splice(plates.indexOf(pType), 1);
              const geoAvail = avail.filter((x) => x.kind === 'geode');
              if (geoAvail.length) pickW(geoAvail, weight);
            }
          }
        }
      };
      doRolls(false, wallRolls);
      if (guardEvery && fl % guardEvery === 0) {
        const sr = rng(); // guard shards
        const gs = q(L.GUARD_SHARDS[band], bonus, sr);
        shards += gs;
        add(gs * (+cfg.shard || 0));
        doRolls(true, guardRolls);
      }
      floorValues[fl - 1] = value;
    }
    return { supremeFloors, legendFloors, common, uncommon, rare, rareCandy, otherItems, fossils, shards, money, value, floorValues };
  }
  function ugXray10(st, wantDepth) {
    const baseRunN = Number.isInteger(st.U?.n) && st.U.n >= 0 ? st.U.n : 0;
    const starts = ugStarts(st);
    const validDepths = [200, 250, 300, 350, 400];
    const scanDepth = validDepths.includes(Number(wantDepth)) ? Number(wantDepth) : 400;
    const megaOpen = ugMegaOpen() ? 1 : 0;
    const cfg = ugScoreCfg(), sig = ugScoreSig(cfg);
    const lootStamp = `${ADV()?.unlocked || ''}|${Object.keys(st.U?.plates || {}).length}`;
    const cacheKey = `${trainerKey()}|${baseRunN}|${scanDepth}|${starts.join(',')}|${megaOpen}|${st.left}|${sig}|${lootStamp}`;
    if (ugXrayCache.key === cacheKey && ugXrayCache.data) return ugXrayCache.data;
    const lootPool = ugLootPool();
    const trips = [];
    const floors = new Map();
    for (let offset = 0; offset < 10; offset++) {
      const runN = baseRunN + offset;
      const byStart = [];
      let bestOpt = null, bestScore = -Infinity;
      for (const s of starts) {
        const res = ugXrayLoot(runN, s, scanDepth, lootPool, cfg);
        floors.set(`${runN}|${s}`, res.floorValues);
        const opt = {
          start: s,
          supreme: res.supremeFloors.length,
          supremeFloors: res.supremeFloors,
          legend: res.legendFloors.length,
          legendFloors: res.legendFloors,
          rare: res.rare,
          uncommon: res.uncommon,
          rareCandy: res.rareCandy,
          common: res.common,
          otherItems: res.otherItems,
          fossils: res.fossils,
          shards: res.shards,
          money: res.money,
          value: res.value,
        };
        byStart.push(opt);
        const sc = Number(opt.value) || 0;
        if (sc > bestScore || (sc === bestScore && s > (bestOpt?.start || 0))) { bestScore = sc; bestOpt = opt; }
      }
      trips.push({
        offset,
        runN,
        isToday: offset < st.left,
        bestStart: bestOpt?.start ?? starts[0],
        supreme: bestOpt?.supreme || 0,
        supremeFloors: bestOpt?.supremeFloors || [],
        legend: bestOpt?.legend || 0,
        legendFloors: bestOpt?.legendFloors || [],
        rare: bestOpt?.rare || 0,
        uncommon: bestOpt?.uncommon || 0,
        rareCandy: bestOpt?.rareCandy || 0,
        value: bestOpt?.value || 0,
        byStart,
      });
    }
    const data = { baseRunN, scanDepth, scoreSig: sig, cacheKey, trips };
    ugXrayFloorCaches.set(cacheKey, floors);
    if (ugXrayFloorCaches.size > 4) ugXrayFloorCaches.delete(ugXrayFloorCaches.keys().next().value);
    ugXrayCache = { key: cacheKey, data };
    return data;
  }
  // 透视价值按队伍实际可到达层数截断：只统计 start..depth 的掉落，避免弱队被深层至尊误导。
  function ugXrayValueAt(xray, runN, opt, depth = null) {
    if (!opt) return 0;
    if (depth == null) return Number(opt.value) || 0;
    const floors = ugXrayFloorCaches.get(xray?.cacheKey);
    const arr = floors?.get(`${runN}|${opt.start}`);
    if (!Array.isArray(arr) || !arr.length) return Number(opt.value) || 0;
    const d = Math.min(arr.length, Math.max(0, Math.floor(Number(depth) || 0)));
    return d >= opt.start ? (Number(arr[d - 1]) || 0) : 0;
  }
  function ugXrayStartsAt(xray, stepIdx, starts, depth = null) {
    const trip = xray?.trips?.[stepIdx];
    if (!trip?.byStart?.length) return starts.slice();
    const runN = xray.baseRunN + stepIdx;
    const val = (o) => ugXrayValueAt(xray, runN, o, depth);
    let sorted = [...trip.byStart].sort((a, b) => val(b) - val(a) || b.start - a.start);
    if (depth != null) {
      const valid = sorted.filter((o) => o.start <= Math.max(1, Math.floor(Number(depth) || 0)));
      if (valid.length) sorted = valid;
    }
    const out = sorted.slice(0, 2).map((o) => o.start);
    if (depth != null && !out.includes(starts[0])) out.push(starts[0]);
    return [...new Set(out)];
  }
  async function ugSimExact(team, themeKey, start, runN, job, idle = null) {
    const idleKey = idle ? '|禁:' + Object.keys(idle).sort().map((u) => u + ':' + [...(idle[u] || [])].sort().join(',')).join(';') : '';
    const key = `${team.map((m) => `${m.uid}:${m.id}:${m.level}:${m.rank || 0}:${ugArceusFormsKey(m)}`).sort().join(',')}|${themeKey}|${start}|${runN}${idleKey}`;
    const memo = (job.exactMemo ||= new Map());
    if (memo.has(key)) return memo.get(key);
    const inflight = (job.exactInflight ||= new Map());
    if (inflight.has(key)) return inflight.get(key);
    const bans = idle ? Object.fromEntries(team.filter((m) => m && (idle[m.uid] || idle[String(m.uid)])?.length).map((m) => [String(m.uid), [...new Set([...(ugUsualBan(m) || []), ...(idle[m.uid] || idle[String(m.uid)])])]])) : null;
    const run = (async () => {
      if (job.stop) throw new Error('stopped');
      const at = Date.now();
      let result = null;
      const lentTeam = team.some((m) => m && m.lent);
      if (job.useSandbox) {
        const res = await ugSbCall('pc-ch:m', { uids: team.map((m) => m.uid), themeKey, start, seed: runN, withLoot: job.ten ? 'detail' : true, ...(bans ? { bans } : {}) }, 60000);
        if (res?.ok && Number.isFinite(res.floors)) {
          const depth = Math.max(0, Math.floor(res.floors));
          result = { start, depth, passed: depth >= start, supreme: Math.max(0, Math.floor(+res.supreme || 0)), legend: Math.max(0, Math.floor(+res.legend || 0)), duration: res.duration, supremeFloors: res.supremeFloors, rewards: res.rewards, items: res.items, fossils: Array.isArray(res.fossils) ? res.fossils : [] };
          job.sbErrors = 0;
        } else if (!lentTeam && ++job.sbErrors >= 5) {
          // 含好友借出精灵的队伍在沙盒里模拟失败时，不把整个沙盒判死；该队退回主页面模拟
          job.useSandbox = false;
          job.workers = 0;
        }
      }
      if (!result) {
        // 沙盒不可用/失败时退回游戏主页面的 simulate（较慢但保证能算完），并整理成与沙盒 detail 相同口径
        await ugBreathe();
        if (job.stop) throw new Error('stopped');
        const simTeam = team.some((m) => {
          const ban = bans && bans[String(m.uid)] ? bans[String(m.uid)] : ugUsualBan(m);
          return String(ban) !== String(m.ban);
        }) ? team.map((m) => {
          const ban = bans && bans[String(m.uid)] ? bans[String(m.uid)] : ugUsualBan(m);
          const copy = { ...m };
          if (Array.isArray(ban) && ban.length) copy.ban = [...ban]; else delete copy.ban;
          return copy;
        }) : team;
        let sim = null;
        try { sim = await NS.Underground.simulate(simTeam, NS.Underground.themeOf(themeKey), start, runN); } catch {}
        if (sim) {
          const det = ugDetailFromSim(sim, start, runN);
          result = { ...det, passed: det.depth >= start };
        } else {
          result = { start, depth: 0, passed: false, supreme: 0, legend: 0, duration: 0, rewards: null, items: {}, fossils: [] };
        }
      }
      if (idle) {
        result.idle = idle;
        result.idleText = ugIdleText(team, idle);
      }
      job.last = Date.now() - at;
      job.done++;
      memo.set(key, result);
      return result;
    })();
    inflight.set(key, run);
    try { return await run; } finally { inflight.delete(key); }
  }
  async function ugPlanLocal(st, job) {
    const { scope, ten } = job;
    const fillNow = !ten && mineAutoAccelerated() && window.__pcgUgRuntime?.rolling() && window.__pcgUgRuntime?.state().reuse;
    const excludedSet = new Set(Array.isArray(scope.excludedUids) ? scope.excludedUids.map(String) : []);
    const pool = ugPool(st, scope).filter((p) => !excludedSet.has(String(p.mon.uid)));
    const starts = ugStarts(st);
    const outEnd = (b) => (b.slot && !b.prog?.done ? +b.slot.end || 0 : 0);
    const maxToday = Math.min(st.left, 10);
    const excluded = ugExcludedThemes(scope);
    const autoSkip = scope.autoSkip === true || scope.deepMode === 'auto';
    let visibleBays = ugBays(st)
      .filter((b) => b.next && !excluded.has(b.next) && (!fillNow || !b.slot))
      .sort((a, b) => outEnd(a) - outEnd(b) || a.bay - b.bay)
      .slice(0, maxToday);
    const out = { day: st.day, ids: st.slots.map(ugSlotId).filter(Boolean), pool: pool.length, rows: [], plan: null, scope, scoreSig: ugScoreSig(), rulesSig: ugRulesSig() };
    if (!ten && (pool.length < 3 || !visibleBays.length)) return out;

    const allowedThemes = st.C.THEMES.map((x) => x.key).filter((k) => !excluded.has(k));
    const baseRunN = Number.isInteger(st.U?.n) && st.U.n >= 0 ? st.U.n : 0;
    const xray = ugXray10(st, scope.scanDepth);
    const scoreCfg = ugScoreCfg();

    // 透视剪枝：使用统一评分对象；传入 depth 时只按队伍实际可到达层数截断掉落，避免弱队被深层至尊误导
    const startValue = (o) => Number.isFinite(Number(o?.value)) ? Number(o.value) : ugXrayWorth(o, scoreCfg);
    const searchStartsOf = (stepIdx, depth = null) => ugXrayStartsAt(xray, stepIdx, starts, depth);

    // 收益最大化且「够用就好」：按统一评分对象的全部掉落价值＋层数评分，同等收益下再选总战力更省的队伍
    const scoreOpt = (r) => ugRunScore(r, scoreCfg);
    const compareEntry = (a, b) => {
      const oa = a.bestOpt, ob = b.bestOpt;
      if (!oa && !ob) return 0;
      if (!oa) return 1;
      if (!ob) return -1;
      const sa = scoreOpt(oa), sb = scoreOpt(ob);
      if (sb !== sa) return sb - sa;
      if (Math.abs(a.powerSum - b.powerSum) > 1e-6) return a.powerSum - b.powerSum;
      return (ob.depth - oa.depth) || (ob.start - oa.start);
    };

    const keyOf = (ps) => ps.map((p) => p.mon.uid).sort().join('|');
    const sum = (f) => (ps) => ps.reduce((s, p) => s + f(p), 0);
    const avgFitOf = (p) => allowedThemes.length
      ? allowedThemes.reduce((acc, th) => acc + (Number(p.fit?.[th]) || 1), 0) / allowedThemes.length
      : 1;

    const buildSeedTeams = (freeList, th, cfg, isFuture) => {
      // 未来虚拟趟次因为真实主题未抽，按「泛用平均克制 × 战力」选候选；当前可见栏位按真实主题克制选候选
      const scoreMon = isFuture ? ((p) => p.power * avgFitOf(p)) : ((p) => p.power * p.fit[th]);
      const powerMon = (p) => p.power;
      const top = (list, f, n = cfg.cands) => [...list].sort((a, b) => f(b) - f(a) || (b.mon.lent ? 1 : 0) - (a.mon.lent ? 1 : 0) || (b.mon.shiny ? 1 : 0) - (a.mon.shiny ? 1 : 0)).slice(0, n);
      // v4.4：候选里好友借出的精灵单独限量（每队最多 1 只），不能把候选位全占满——否则组不出多支队伍，
      // 后面的趟次就没有队伍可排了。自己的精灵按原规则选，借出的只取最靠前的几只。
      const ownList = freeList.filter((p) => !p.mon.lent), lentList = freeList.filter((p) => p.mon.lent);
      const floor = UG_FLOOR * Math.max(0, ...(ownList.length ? ownList : freeList).map(powerMon));
      const cands = ugField([...new Set([
        ...top(ownList, powerMon), ...top(ownList.filter((p) => p.power >= floor), scoreMon),
        ...top(lentList, powerMon, 2), ...top(lentList, scoreMon, 2),
      ])]);
      if (cands.length < 3) return { swapOrder: [], seedTeams: [] };
      const swapByFit = [...cands].sort((a, b) => scoreMon(b) - scoreMon(a));
      const swapByPower = [...cands].sort((a, b) => powerMon(b) - powerMon(a));
      const swapByLow = [...cands].sort((a, b) => powerMon(a) - powerMon(b));
      const baseOrder = [...new Set(swapByFit.flatMap((p, i) => [p, swapByPower[i], swapByLow[i]]))].filter(Boolean);
      // 好友借出的精灵放在替换顺序最前面，保证每轮换人都会尝试把它换进队伍
      const lentFirst = baseOrder.filter((p) => p.mon.lent);
      const swapOrder = [...lentFirst, ...baseOrder.filter((p) => !p.mon.lent)];
      const all = ugThrees(cands).filter(ugCanGo);
      const byScore = [...all].sort((a, b) => sum(scoreMon)(b) - sum(scoreMon)(a));
      const byPower = [...all].sort((a, b) => sum(powerMon)(b) - sum(powerMon)(a));
      const midStart = Math.floor(byScore.length * 0.35);
      const seedTeams = [];
      const seenKeys = new Set();
      // 先把含好友借出精灵的强队放进种子（按克制/战力各取前几），避免被纯自己的队伍挤掉评估机会
      const lentSeeds = [...new Set([...byScore.filter((ps) => ps.some((p) => p.mon.lent)), ...byPower.filter((ps) => ps.some((p) => p.mon.lent))])];
      for (const ps of lentSeeds) {
        if (seedTeams.length >= Math.min(6, cfg.seeds)) break;
        const k = keyOf(ps);
        if (!seenKeys.has(k)) { seenKeys.add(k); seedTeams.push(ps); }
      }
      for (let i = 0; seedTeams.length < cfg.seeds && i < all.length; i++) {
        for (const ps of [byScore[i], byPower[i], byScore[midStart + i]]) {
          if (!ps || seedTeams.length >= cfg.seeds) continue;
          const k = keyOf(ps);
          if (!seenKeys.has(k)) { seenKeys.add(k); seedTeams.push(ps); }
        }
      }
      return { swapOrder, seedTeams };
    };

    // 高效精准参数：结合透视剪枝 + 多核并发，单栏仅需极少场次即可达到无损精度
    const LVis = { cands: 12, seeds: 16, rounds: 2, swaps: 8 };
    const LFut = { cands: 10, seeds: 8, rounds: 1, swaps: 5 };
    job.exactMemo = new Map();
    if (pool.length >= 3) await ugPrepareSandbox(job);

    // 0-A. 通用「自动跳过」：所有主题一视同仁，探测每个栏位最佳候选能否吃下该趟的至尊（或半数以上传说）；
    // 有其它栏位可替代时跳过打不穿至尊或收益明显偏低的栏位。
    const autoSkippedDeep = [];
    if (autoSkip && visibleBays.length > 1) {
      const deepChecks = [];
      for (let i = 0; i < visibleBays.length; i++) {
        const b = visibleBays[i];
        const { seedTeams } = buildSeedTeams(pool, b.next, { cands: 10, seeds: 2 }, false);
        if (!seedTeams.length) continue;
        const t = xray.trips[i];
        const runN = baseRunN + i;
        const probeStarts = searchStartsOf(i);
        for (const ps of seedTeams) {
          const mons = [...ps].sort((a, b) => b.power - a.power).map((p) => p.mon);
          for (const s of probeStarts) deepChecks.push({ bayIdx: i, bay: b, mons, th: b.next, start: s, runN, targetSup: t?.supreme || 0, targetLeg: t?.legend || 0 });
        }
      }
      if (deepChecks.length) {
        job.total = deepChecks.length + visibleBays.length * 60;
        const resList = await ugRunPool(deepChecks, (c) => ugSimExact(c.mons, c.th, c.start, c.runN, job), job);
        const bestByBay = new Map();
        for (let i = 0; i < deepChecks.length; i++) {
          const c = deepChecks[i], r = resList[i];
          if (!r) continue;
          const prev = bestByBay.get(c.bay.bay);
          if (!prev || scoreOpt(r) > scoreOpt(prev.r)) bestByBay.set(c.bay.bay, { r, c });
        }
        const dropBays = new Set();
        for (const [bayId, { r, c }] of bestByBay.entries()) {
          if (c.targetSup > 0 && r.supreme < c.targetSup) {
            dropBays.add(bayId);
            autoSkippedDeep.push({ bay: bayId, theme: labelTheme(c.th), reason: `未能打穿本趟至尊（仅到 ${r.depth} 层）` });
          } else if (c.targetSup === 0 && c.targetLeg >= 3 && r.legend < Math.ceil(c.targetLeg * 0.5)) {
            dropBays.add(bayId);
            autoSkippedDeep.push({ bay: bayId, theme: labelTheme(c.th), reason: `收益偏低（传说 ×${r.legend}/${c.targetLeg}）` });
          }
        }
        if (dropBays.size && visibleBays.length - dropBays.size > 0) {
          visibleBays = visibleBays.filter((b) => !dropBays.has(b.bay));
        }
      }
    }

    // 0-B. 多空闲栏位自动择优排序：同时有多个空闲洞时，快速探测每个空闲洞打第 1..F 趟的收益，
    // 穷举 F! 种出发顺位（F <= 4 最多 24 种），把最容易吃满至尊/传说的空闲洞自动排到最前面先出发！
    const freeCount = visibleBays.filter((b) => outEnd(b) === 0).length;
    if (freeCount >= 2) {
      const freeSlice = visibleBays.slice(0, freeCount);
      const distinctThemes = new Set(freeSlice.map((b) => b.next));
      if (distinctThemes.size >= 2) {
        const probeTasks = [];
        const probeBest = Array.from({ length: freeCount }, () => new Array(freeCount).fill(0));
        for (let bi = 0; bi < freeCount; bi++) {
          const th = freeSlice[bi].next;
          const { seedTeams } = buildSeedTeams(pool, th, { cands: 10, seeds: 1 }, false);
          if (!seedTeams.length) continue;
          const mons = [...seedTeams[0]].sort((a, b) => b.power - a.power).map((p) => p.mon);
          for (let slot = 0; slot < freeCount; slot++) {
            const runN = baseRunN + slot;
            for (const s of searchStartsOf(slot)) {
              probeTasks.push({ bi, slot, mons, th, start: s, runN });
            }
          }
        }
        if (probeTasks.length) {
          job.total = probeTasks.length + visibleBays.length * 60;
          const probeRes = await ugRunPool(probeTasks, (t) => ugSimExact(t.mons, t.th, t.start, t.runN, job), job);
          for (let i = 0; i < probeTasks.length; i++) {
            const t = probeTasks[i], r = probeRes[i];
            if (!r) continue;
            const sc = scoreOpt(r);
            if (sc > probeBest[t.bi][t.slot]) probeBest[t.bi][t.slot] = sc;
          }
          let bestPerm = null, bestTotal = -1;
          const usedIdx = new Array(freeCount).fill(false);
          const curPerm = [];
          const dfsPerm = (slot, acc) => {
            if (slot === freeCount) {
              if (acc > bestTotal) { bestTotal = acc; bestPerm = [...curPerm]; }
              return;
            }
            for (let bi = 0; bi < freeCount; bi++) {
              if (usedIdx[bi]) continue;
              usedIdx[bi] = true;
              curPerm.push(bi);
              dfsPerm(slot + 1, acc + probeBest[bi][slot]);
              curPerm.pop();
              usedIdx[bi] = false;
            }
          };
          dfsPerm(0, 0);
          if (bestPerm) {
            for (let slot = 0; slot < freeCount; slot++) visibleBays[slot] = freeSlice[bestPerm[slot]];
          }
        }
      }
    }

    // 1. 构建「全日趟次表」：已择优排序的可见栏位 + 今日剩余的未来虚拟趟次（仅对含至尊的未来趟次做实体强队预留）
    const visThemes = new Set(visibleBays.map((b) => b.next));
    const futureThemePool = [...allowedThemes.filter((k) => !visThemes.has(k)), ...allowedThemes];
    const dayTrips = [];
    for (let i = 0; i < visibleBays.length; i++) {
      const t = xray.trips[i];
      dayTrips.push({
        stepIdx: i,
        bay: visibleBays[i].bay,
        th: visibleBays[i].next,
        runN: baseRunN + i,
        future: false,
        maxSup: t?.supreme || 0,
        maxSupFloor: t?.supremeFloors?.length ? Math.max(...t.supremeFloors) : 0,
        maxLeg: t?.legend || 0,
      });
    }
    for (let i = visibleBays.length; !fillNow && i < maxToday; i++) {
      const t = xray.trips[i];
      if (!t) continue;
      const th = futureThemePool.length ? futureThemePool[(i - visibleBays.length) % futureThemePool.length] : allowedThemes[0];
      if (!th) continue;
      dayTrips.push({
        stepIdx: i,
        bay: null,
        th,
        runN: baseRunN + i,
        future: true,
        maxSup: t.supreme,
        maxSupFloor: t.supremeFloors?.length ? Math.max(...t.supremeFloors) : 0,
        maxLeg: t.legend || 0,
      });
    }

    const estVis = (LVis.seeds + LVis.rounds * 3 * LVis.swaps) * 2 + starts.length;
    const estFut = (LFut.seeds + LFut.rounds * 3 * LFut.swaps) * 2;
    job.total = job.done + dayTrips.reduce((acc, tr) => acc + (tr.future ? estFut : estVis), 0) + dayTrips.length * 4;

    // 2. 分层优先级排序：
    //    Tier 0: 当前可见的含至尊栏位（马上要出发的至尊洞绝不被未知主题的未来虚拟趟次抢走主力）
    //    Tier 1: 未来虚拟含至尊趟次（用剩余主力为后续至尊趟次做预留）
    //    Tier 2: 当前可见的无至尊栏位（用剩余二队/三队打，不浪费主力）
    const allocTier = (tr) => tr.future ? 1 : 0;
    const allocOrder = [...dayTrips].sort((a, b) =>
      (allocTier(a) - allocTier(b))
      || (a.stepIdx - b.stepIdx)
    );

    const taken = new Set();
    const assigned = new Map();
    const jointCandidates = new Map();

    for (const trip of allocOrder) {
      if (job.stop) throw new Error('stopped');
      const free = pool.filter((p) => !ugTakenHas(taken, p.mon));
      if (free.length < 3) continue;
      const cfg = trip.future ? LFut : LVis;
      const baseSearchStarts = searchStartsOf(trip.stepIdx);
      const evaluatedStartSet = new Set([starts[0], ...baseSearchStarts]);
      const { swapOrder, seedTeams } = buildSeedTeams(free, trip.th, cfg, trip.future);
      if (!seedTeams.length) continue;

      const evaluated = new Map();
      const evalTeams = async (teamList) => {
        const fresh = [];
        for (const ps of teamList) {
          const k = keyOf(ps);
          if (!evaluated.has(k)) {
            const entry = {
              key: k,
              ps,
              mons: [...ps].sort((a, b) => b.power - a.power).map((p) => p.mon),
              powerSum: ps.reduce((s, p) => s + p.power, 0),
              startOptions: [],
              bestOpt: null,
              bestScore: -Infinity,
            };
            evaluated.set(k, entry);
            fresh.push(entry);
          }
        }
        if (fresh.length) {
          // 先测起始层 1 得到该队实际可到达层数，再用截断到该深度的透视选候选起始层，避免弱队被深层至尊误导
          const anchor = starts[0];
          const anchorRes = await ugRunPool(fresh, (entry) => ugSimExact(entry.mons, trip.th, anchor, trip.runN, job), job);
          for (let i = 0; i < fresh.length; i++) if (anchorRes[i]) fresh[i].startOptions.push(anchorRes[i]);
          const tasks = [];
          for (const entry of fresh) {
            const anchorOpt = entry.startOptions.find((o) => o?.start === anchor);
            const depthHint = anchorOpt ? Math.max(0, Math.floor(Number(anchorOpt.depth) || 0)) : 0;
            for (const s of searchStartsOf(trip.stepIdx, depthHint)) if (s !== anchor) tasks.push({ entry, start: s });
          }
          if (tasks.length) {
            const results = await ugRunPool(tasks, ({ entry, start }) => ugSimExact(entry.mons, trip.th, start, trip.runN, job), job);
            for (let i = 0; i < tasks.length; i++) if (results[i]) tasks[i].entry.startOptions.push(results[i]);
          }
          for (const entry of fresh) {
            entry.startOptions = entry.startOptions.filter(Boolean).sort((a, b) => (Number(a.start) || 0) - (Number(b.start) || 0));
            if (!entry.startOptions.length) continue;
            let bestOpt = entry.startOptions[0], bestScore = -Infinity;
            for (const opt of entry.startOptions) {
              const sc = scoreOpt(opt);
              if (sc > bestScore) { bestScore = sc; bestOpt = opt; }
            }
            entry.bestOpt = bestOpt;
            entry.bestScore = bestScore;
            for (const opt of entry.startOptions) if (Number.isInteger(opt?.start)) evaluatedStartSet.add(opt.start);
          }
        }
        return teamList.map((ps) => evaluated.get(keyOf(ps))).filter(Boolean);
      };

      const initRes = await evalTeams(seedTeams);
      initRes.sort(compareEntry);
      let cur = initRes[0] || null;

      for (let r = 0; cur && r < cfg.rounds; r++) {
        const neighbors = [];
        const nSeen = new Set([cur.key]);
        for (let slot = 0; slot < 3; slot++) {
          let tried = 0;
          for (const p of swapOrder) {
            if (cur.ps.includes(p)) continue;
            const ps = cur.ps.map((q, j) => (j === slot ? p : q));
            if (!ugCanGo(ps)) continue;
            const k = keyOf(ps);
            if (nSeen.has(k)) continue;
            nSeen.add(k);
            neighbors.push(ps);
            if (++tried >= cfg.swaps) break;
          }
        }
        if (!neighbors.length) break;
        const nRes = await evalTeams(neighbors);
        nRes.sort(compareEntry);
        const won = nRes[0];
        if (!won || compareEntry(won, cur) >= 0) break;
        cur = won;
      }

      if (ten) {
        const viable = [...evaluated.values()].filter(entry => entry.bestOpt?.passed);
        const byPower = [...viable].sort((a,b)=>a.powerSum-b.powerSum);
        const byReward = viable.sort(compareEntry);
        const different = byReward.find(entry => cur && entry.mons.every(mon => !cur.mons.some(m => m.uid === mon.uid)));
        jointCandidates.set(trip.runN, [cur, byPower[0], different, ...byReward.slice(0,3)].filter(Boolean));
      }
      if (cur && cur.bestOpt) {
        for (const m of cur.mons) taken.add(ugMonUseKey(m));
        assigned.set(trip, { ...cur, searchStarts: [...evaluatedStartSet] });
      }
    }

    // 3. 全日重排（DayPass 精英对调优化）：把所有「可见栏位 ↔ 其他可见/未来预留强队」两两对调，
    // 在单次并发批次里核验对调后全天总至尊/传说收益是否更高，若更优则直接互换！
    const assignedTrips = dayTrips.filter((tr) => assigned.has(tr));
    if (!ten && assignedTrips.length >= 2) {
      const swapPairs = [];
      const swapTasks = [];
      for (let i = 0; i < assignedTrips.length; i++) {
        for (let j = i + 1; j < assignedTrips.length; j++) {
          const A = assignedTrips[i], B = assignedTrips[j];
          if (A.future && B.future) continue;
          const teamA = assigned.get(A), teamB = assigned.get(B);
          const pair = { A, B, optsAWithB: [], optsBWithA: [] };
          swapPairs.push(pair);
          for (const s of teamA.searchStarts) swapTasks.push({ pair, side: 'A', mons: teamB.mons, th: A.th, start: s, runN: A.runN });
          for (const s of teamB.searchStarts) swapTasks.push({ pair, side: 'B', mons: teamA.mons, th: B.th, start: s, runN: B.runN });
        }
      }
      if (swapTasks.length) {
        job.total = Math.max(job.total, job.done + swapTasks.length + visibleBays.length * starts.length);
        const swapRes = await ugRunPool(swapTasks, (t) => ugSimExact(t.mons, t.th, t.start, t.runN, job), job);
        for (let i = 0; i < swapTasks.length; i++) {
          const t = swapTasks[i];
          if (t.side === 'A') t.pair.optsAWithB.push(swapRes[i]);
          else t.pair.optsBWithA.push(swapRes[i]);
        }
        const bestOf = (opts) => opts.reduce((best, o) => (!best || scoreOpt(o) > scoreOpt(best) ? o : best), null);
        // 贪心采纳带来最高全日总收益提升的互换
        let bestGain = 0, winPair = null, winBestA = null, winBestB = null;
        for (const p of swapPairs) {
          const curA = assigned.get(p.A), curB = assigned.get(p.B);
          const newBestA = bestOf(p.optsAWithB), newBestB = bestOf(p.optsBWithA);
          if (!newBestA || !newBestB) continue;
          const beforeSum = scoreOpt(curA.bestOpt) + scoreOpt(curB.bestOpt);
          const afterSum = scoreOpt(newBestA) + scoreOpt(newBestB);
          const gain = afterSum - beforeSum;
          if (gain > bestGain) { bestGain = gain; winPair = p; winBestA = newBestA; winBestB = newBestB; }
        }
        if (winPair) {
          const oldA = assigned.get(winPair.A), oldB = assigned.get(winPair.B);
          assigned.set(winPair.A, {
            ...oldB,
            startOptions: winPair.optsAWithB.sort((a, b) => a.start - b.start),
            bestOpt: winBestA,
            bestScore: scoreOpt(winBestA),
            searchStarts: oldA.searchStarts,
          });
          assigned.set(winPair.B, {
            ...oldA,
            startOptions: winPair.optsBWithA.sort((a, b) => a.start - b.start),
            bestOpt: winBestB,
            bestScore: scoreOpt(winBestB),
            searchStarts: oldB.searchStarts,
          });
        }
      }
    }

    // 4. 为所有可见栏位补齐全部 6 个起步层的精确模拟结果，并按原始出发顺位输出（与顺序锁严格一致）
    const fillTasks = [];
    const visTrips = dayTrips.filter((tr) => !tr.future && assigned.has(tr));
    for (const tr of visTrips) {
      const cur = assigned.get(tr);
      const missing = starts.filter((s) => !cur.startOptions.some((o) => o.start === s));
      for (const s of missing) fillTasks.push({ tr, cur, start: s });
    }
    if (!ten && fillTasks.length) {
      job.total = Math.max(job.total, job.done + fillTasks.length);
      const extra = await ugRunPool(fillTasks, ({ tr, cur, start }) => ugSimExact(cur.mons, tr.th, start, tr.runN, job), job);
      for (let i = 0; i < fillTasks.length; i++) fillTasks[i].cur.startOptions.push(extra[i]);
      for (const tr of visTrips) {
        const cur = assigned.get(tr);
        cur.startOptions.sort((a, b) => a.start - b.start);
        let bestOpt = cur.startOptions[0], bestScore = -1;
        for (const opt of cur.startOptions) {
          const sc = scoreOpt(opt);
          if (sc > bestScore) { bestScore = sc; bestOpt = opt; }
        }
        cur.bestOpt = bestOpt;
        cur.bestScore = bestScore;
      }
    }

    const steps = visTrips.map((tr) => {
      const cur = assigned.get(tr);
      return {
        bay: tr.bay,
        th: tr.th,
        runN: tr.runN,
        k: 0,
        mons: cur.mons,
        start: cur.bestOpt.start,
        floors: cur.bestOpt.depth,
        at: [cur.bestOpt.depth],
        startOptions: cur.startOptions,
      };
    });

    // 自动禁招：非十次排班对选中的可见趟次比较一次「禁变化招 / 不禁」，只在更好时替换该起始层结果
    if (!ten && steps.length && job.scope?.bans !== false) {
      const idleWork = [];
      for (const step of steps) {
        if (!Array.isArray(step.mons) || step.mons.length !== 3) continue;
        const idle = ugIdleOf(step.mons, job);
        if (idle) idleWork.push({ step, idle });
      }
      if (idleWork.length) {
        job.total = Math.max(job.total, job.done + idleWork.length);
        const quiet = await ugRunPool(idleWork, ({ step, idle }) => ugSimExact(step.mons, step.th, step.start, step.runN, job, idle), job);
        for (let i = 0; i < idleWork.length; i++) {
          const r = quiet[i], { step, idle } = idleWork[i];
          if (!r) continue;
          const curOpt = (step.startOptions || []).find((o) => o && Number(o.start) === Number(step.start));
          if (!curOpt || scoreOpt(r) <= scoreOpt(curOpt)) continue;
          Object.assign(curOpt, r, { idle });
          step.floors = r.depth;
          step.at = [r.depth];
        }
      }
    }

    if (ten) {
      const visibleSteps = new Map(steps.map(step => [step.bay, step]));
      const shared = [...assigned.values()].sort((a,b)=>a.powerSum-b.powerSum);
      const sharedTeams = [shared[0], shared[1], shared.at(-1), shared.at(-2)].filter(Boolean);
      out.candidates = new Map(dayTrips.map(tr => {
        const entries = [assigned.get(tr), ...(jointCandidates.get(tr.runN)||[]), ...sharedTeams].filter(Boolean);
        const unique = new Map(entries.map(entry => [keyOf(entry.ps), entry]));
        return [tr.runN,[...unique].slice(0,8).map(([key,entry])=>({key,mons:entry.mons,power:entry.powerSum}))];
      }));
      out.plan = { ten: true, autoSkippedDeep, steps: dayTrips.map(tr => {
        const cur = assigned.get(tr);
        const known = !tr.future && visibleSteps.get(tr.bay);
        return {
          bay: tr.bay, th: tr.th, runN: tr.runN, tripNum: st.sent + tr.stepIdx + 1,
          verified: !!known, mons: cur?.mons || null,
          start: cur?.bestOpt.start || starts[0], floors: cur?.bestOpt.depth || 0,
          at: cur ? [cur.bestOpt.depth] : [], startOptions: cur?.startOptions || [],
        };
      }) };
      return out;
    }

    const reservedTrips = dayTrips
      .filter((tr) => tr.future && assigned.has(tr))
      .sort((a, b) => a.stepIdx - b.stepIdx)
      .map((tr) => {
        const cur = assigned.get(tr);
        return {
          tripNum: tr.stepIdx + 1,
          mons: safeTeam(cur.mons),
          supreme: cur.bestOpt?.supreme || 0,
          legend: cur.bestOpt?.legend || 0,
        };
      });

    const laterTrips = dayTrips.filter((tr) => tr.future && assigned.has(tr)).map((tr) => {
      const cur = assigned.get(tr);
      return {
        seed: tr.runN,
        round: 1,
        bay: tr.bay,
        odds: [[tr.th, 1]],
        mons: cur.mons,
        start: cur.bestOpt.start,
        floors: cur.bestOpt.depth,
      };
    });
    out.plan = {
      steps,
      later: laterTrips,
      autoSkippedDeep,
      reserveInfo: reservedTrips.length
        ? {
            futureTrips: reservedTrips.map((r) => r.tripNum),
            reservedCount: reservedTrips.reduce((acc, r) => acc + r.mons.length, 0),
            mons: reservedTrips.flatMap((r) => r.mons),
            trips: reservedTrips,
          }
        : null,
    };
    return out;
  }
  async function ugFindTeams(st, job, show = () => {}) {
    if (job.mode === 'plan') return ugPlanLocal(st, job);
    const planning = job.mode === 'plan';
    const {scope}=job;
    const P = ugPresetOf(scope.fastMode);
    job.preset = P;
    const bays = planning ? ugBays(st).filter(b => b.next && ugAllowedTheme(b.next, scope)) : [];
    const themes = st.C.THEMES.map(x => x.key).filter(key => ugAllowedTheme(key, scope)
      && (!planning || bays.some(b => b.next === key)));
    const excludedSet = new Set((Array.isArray(scope.excludedUids) ? scope.excludedUids : []).map(String));
    const pool = ugPool(st, scope).filter(p => !excludedSet.has(String(p.mon.uid))), starts = scope.start150 ? [UG_FIXED_START] : ugStarts(st);
    const out = { day: st.day, ids: st.slots.map(ugSlotId).filter(Boolean), pool: pool.length, rows: [], plan: null, scope, scoreSig: ugScoreSig(), rulesSig: ugRulesSig() };
    if (pool.length < 3) return out;
    const one = ugOne(starts, P), per = 2 * one, seeds = ugSeeds(st.day, P.sure);
    job.total = themes.length * per + bays.length * one;
    job.memo = ugMemoOf(st.day);
    await ugPrepareSandbox(job);
    const searches = new Map();
    for (const th of themes) {
      const from = job.done, { teams, pick, team } = await ugTunnel(th, pool, starts, seeds, job);
      out.rows.push({ th, teams });
      job.done = Math.max(job.done, from + per);
      if (planning) searches.set(th, { pick, team });
      else show(out);
    }
    if (planning) out.plan = await ugPlanBays(st, out.rows, searches, starts, job);
    return out;
  }
  // ---- What to send: a team for each bay's known tunnel ----
  // No expedition is known before it leaves (the server draws its seed then), so no run is worth more than another and
  // no bay waits: each bay free now sends now, each bay out sends once back, and the runs after go as bays come back,
  // to tunnels drawn as they leave. Each bay whose next tunnel is known sends that tunnel's first or second team, from
  // its start floor, or (free now, so it goes either way) the best three the others leave. A run the plan leaves still
  // goes later today from a bay come back with a team like most, so a team counts for what it brings on average beyond
  // what most of these teams bring (ugValue). The plan is the choice counting the most in all (of two alike, the one
  // bringing more) with no Pokémon going twice, every free bay going and at most UG_HOLD bays, and no more than the
  // runs left today.
  const UG_HOLD = 6;
  async function ugPlanBays(st, rows, searches, starts, job) {
    const K = Math.min(st.left, UG_HOLD), teamsOf = (th) => rows.find((r) => r.th === th)?.teams || [];
    const out = (b) => (b.slot && !b.prog?.done ? +b.slot.end || 0 : 0);
    const bays = ugBays(st).filter(b => searches.has(b.next)).sort((a, b) => out(a) - out(b) || a.bay - b.bay)
      .map((b) => ({ bay: b.bay, th: b.next, free: !out(b), teams: teamsOf(b.next) }));
    if (!K || !bays.length) return null;
    // What a team like most of these brings: the lower middle of what they bring
    const vs = bays.flatMap((b) => b.teams.map((t) => t.value)).sort((a, b) => a - b), usual = vs.length ? vs[(vs.length - 1) >> 1] : 0;
    const taken = new Set(), picks = [];
    let best = null;
    const keep = (score, sum) => { if (!best || score > best.score + 0.5 || (score > best.score - 0.5 && sum > best.sum)) best = { score, sum, picks: [...picks] }; };
    // In turn: the bays free now (each goes), then the bays out (each may wait)
    const walk = (i, score, sum) => {
      if (i === bays.length) return keep(score, sum);
      const b = bays[i], full = picks.length >= K;
      if (!b.free || full) walk(i + 1, score, sum);
      if (full) return;
      if (b.free) { picks.push({ i, k: null, value: 0 }); walk(i + 1, score, sum); picks.pop(); }
      for (const [k, team] of b.teams.entries()) {
        const uids = team.mons.map(ugMonUseKey);
        if (uids.some((u) => taken.has(u))) continue;
        uids.forEach((u) => taken.add(u)); picks.push({ i, k, value: team.value, start: team.start, floors: team.floors, at: team.at, startOptions: team.startOptions || [] });
        walk(i + 1, score + team.value - usual, sum + team.value);
        picks.pop(); uids.forEach((u) => taken.delete(u));
      }
    };
    walk(0, 0, 0);
    // Then each pick but a tunnel's first team (which stays: it is the deepest three of all, and no other pick takes its
    // Pokémon) sends the three going deepest in its tunnel of the Pokémon the other picks leave, from the start floor
    // bringing the most, when they bring more than the team picked (a free bay picked with none, always). They choose in
    // turn. Compare the bay order and its reverse to give both ends first choice, then keep the better plan.
    // The same tunnel and set of unavailable Pokémon are searched only once.
    const chosen = best?.picks || [], one = ugOne(starts, job.preset), redo = chosen.filter((x) => x.k !== 0);
    const key = (ms) => ms.map((m) => m.uid).sort().join('|'), found = new Map();
    const find = (th, taken) => {
      const id = `${th}|${[...taken].sort().join(',')}`;
      if (!found.has(id)) found.set(id, (async () => { const s = searches.get(th), got = await s?.pick(taken); return got ? s.team(got) : null; })());
      return found.get(id);
    };
    const turns = job.preset.twoWayRedo && redo.length > 1 ? [redo, [...redo].reverse()] : redo.length ? [redo] : [];
    let sent = null;
    for (const [n, turn] of turns.entries()) {
      const alt = new Map(chosen.map((x) => [x, { ...x }]));
      const uidsOf = (x) => { const y = alt.get(x); return (y.k == null ? y.rest || [] : bays[y.i].teams[y.k].mons).map(ugMonUseKey); };
      for (const [j, x] of turn.entries()) {
        job.total = job.done + ((turns.length - n) * turn.length - j) * one;
        const y = alt.get(x), b = bays[x.i], top = await find(b.th, new Set(chosen.filter((z) => z !== x).flatMap(uidsOf)));
        if (!top || (y.k != null && y.value >= top.value)) continue;
        // Those three may be a team of its tunnel after all, named so
        const k = b.teams.findIndex((t) => key(t.mons) === key(top.mons));
        Object.assign(y, { value: top.value, start: top.start, floors: top.floors, at: top.at, startOptions: top.startOptions || [] }, k >= 0 ? { k, rest: null } : { k: null, rest: top.mons });
      }
      const sum = redo.reduce((s, x) => s + alt.get(x).value, 0);
      if (!sent || sum > sent.sum) sent = { sum, alt };
    }
    if (sent) for (const x of chosen) Object.assign(x, sent.alt.get(x));
    // Free bays first, then those out in the order they come back
    const baseRunN = Number.isInteger(st.U?.n) && st.U.n >= 0 ? st.U.n : 0;
    const allUnlockedStarts = ugStarts(st);
    const steps = chosen.map((x) => {
      const b = bays[x.i];
      const mons = x.k == null ? x.rest || null : b.teams[x.k].mons;
      const startOptions = x.startOptions || (x.k != null ? b.teams[x.k]?.startOptions || [] : []);
      return { bay: b.bay, th: b.th, k: x.k, mons, start: x.start || starts[0], floors: x.floors || 0, at: x.at || [], startOptions };
    });
    if (!job.scope.start150 && steps.length) {
      const tasks = [];
      for (const [stepIdx, step] of steps.entries()) {
        if (!step.mons || step.mons.length !== 3) continue;
        const runN = String(baseRunN + stepIdx);
        for (const s of allUnlockedStarts) tasks.push({ step, start: s, runN });
      }
      const simOneLocal = async ({ step, start: s, runN }) => {
        if (job.useSandbox) {
          const res = await ugSbCall('pc-ch:m', { uids: step.mons.map((m) => m.uid), themeKey: step.th, start: s, seed: runN, withLoot: true }, 60000);
          if (res?.ok && Number.isFinite(res.floors)) {
            const depth = Math.max(0, Math.floor(res.floors));
            return { start: s, depth, passed: depth >= s, supreme: Math.max(0, Math.floor(+res.supreme || 0)), legend: Math.max(0, Math.floor(+res.legend || 0)) };
          }
        }
        if (typeof NS.Underground?.simulate === 'function') {
          try {
            const sim = await NS.Underground.simulate(step.mons, ugTheme(step.th), s, runN);
            const depth = Math.max(0, Math.floor(Number(sim?.floors) || 0));
            const tally = ugTally(sim?.loot || [], depth);
            return { start: s, depth, passed: depth >= s, supreme: Math.max(0, Math.floor(Number(tally.geodes?.[4]) || 0)), legend: Math.max(0, Math.floor(Number(tally.geodes?.[3]) || 0)) };
          } catch {}
        }
        return null;
      };
      const results = await ugRunPool(tasks, simOneLocal, job);
      const byStep = new Map();
      for (let i = 0; i < tasks.length; i++) {
        const r = results[i];
        if (!r) continue;
        const list = byStep.get(tasks[i].step) || [];
        list.push(r);
        byStep.set(tasks[i].step, list);
      }
      for (const [step, list] of byStep.entries()) {
        list.sort((a, b) => a.start - b.start);
        step.startOptions = list;
      }
    }
    return { steps };
  }
  // The plan's bays still to send, at most as many as the runs left today. A bay leaves the plan once it has gone since
  // the plan was worked out (it holds an expedition it did not hold then, or its next tunnel is not the one planned);
  // since says an expedition has left since, and so a bay has drawn a tunnel the plan does not know.
  function ugLive(st, best = ugResults.plan) {
    const out = { steps: [], by: new Map(), more: 0, since: false }, plan = best?.plan;
    if (!plan || best.day !== st.day) return out;
    if (plan.ten) {
      const runN = Number.isInteger(st.U.n) ? st.U.n : 0;
      out.steps = plan.steps.filter(step => step.runN >= runN).slice(0, st.left);
      const current = out.steps[0];
      if (current?.runN === runN && current.verified) out.by.set(current.bay, current);
      out.more = Math.max(0, st.left - out.steps.length);
      return out;
    }
    const had = new Set(best.ids || []), next = new Map(ugBays(st).map((b) => [b.bay, b.next]));
    out.since = st.slots.some((s) => !had.has(ugSlotId(s)));
    const gone = (x) => next.get(x.bay) !== x.th || st.slots.some((s) => s.bay === x.bay && !had.has(ugSlotId(s)));
    for (const x of plan.steps) {
      if (out.steps.length >= st.left || gone(x)) continue;
      out.steps.push(x);
      out.by.set(x.bay, x);
    }
    out.more = Math.max(0, st.left - out.steps.length);
    return out;
  }
  // The plan's bays still to send, by bay
  // Whether a bay's three can still go together: in the PC, not gone today or on a Candy Factory run, allowed in
  // Sinnoh, kept apart by nothing (any three the plan leaves always can)
  function ugStepOk(st, x) {
    if (!x.mons) return true;
    const G = NS.Game, candy = ugCandy(), lp = ugLentPool();
    const mons = x.mons.map((m) => { let r = null; try { r = G.getMon(m.uid); } catch {} return r || lp.find((z) => String(z.uid) === String(m.uid)) || null; });
    return !mons.some((m) => ugUnavailable(st, m) || candy.has(m.uid)) && ugCanGo(mons.map((mon) => ({ mon })));
  }
  // The plan's bays that send now: each free now (or back) whose three can still go, whatever the others do
  const ugGoNow = (st, bays, live) => live.steps.filter((x) => {
    const b = bays.find((y) => y.bay === x.bay);
    if (Number.isInteger(x.runN)) return !!b && !b.slot && b.next === x.th && live.by.get(x.bay) === x && !!x.mons && ugStepOk(st, x);
    return !!b && !(b.slot && !b.prog?.done) && ugStepOk(st, x);
  });
  // ---- Apply: a bay's planned team put in it, as the Underground screen's team picker does; never sent ----
  // A bay's team lives in the save (S.eventTeams['under:<bay>']), a Pokémon in one bay's team at most. Only Apply goes
  // through Game.eventTeam, which makes the team in the save when missing; anything shown reads S.eventTeams. Its start
  // floor lives in that screen, which reads pc-ug-from as the game loads and keeps it in hand: so it is picked through
  // the screen's own start-floor picker, at once while the screen is on the page, else once it is (ugFromSync).
  const ugTeamKey = (bay) => `under:${bay}`;
  // A bay's team as the save holds it, read only
  const ugTeamOf = (bay) => { const team = NS.Game.S.eventTeams?.[ugTeamKey(bay)]; return Array.isArray(team) ? team : []; };
  // The start floor the game sends a bay from: the screen's pick for it, as saved, while still open to you
  function ugFromOf(st, bay) {
    let from = 1;
    try { from = +JSON.parse(localStorage.getItem('pc-ug-from'))?.[bay] || 1; } catch {}
    return ugStarts(st).includes(from) ? from : 1;
  }
  // Whether a bay's team is a step's three, in any order
  function ugHolds(x) {
    const team = ugTeamOf(x.bay);
    return team.length === x.mons.length && x.mons.every((m) => team.includes(m.uid));
  }
  // Start floors Apply could not pick yet, by bay (the Underground screen was not on the page): each is picked once, as
  // the screen shows, so a floor picked there after stays
  const ugFromWant = new Map();
  // Picks a bay's start floor through the screen's own picker, which saves it and draws the screen again (a floor it
  // does not offer is left); false while the screen is not on the page
  function ugPickFrom(st, bay, start) {
    const pick = document.querySelector(`#ug-root select[data-ug-from="${bay}"]`);
    if (ugFromOf(st, bay) === start) return true;
    if (!pick || ![...pick.options].some(o => +o.value === start)) return false;
    pick.value = String(start);
    pick.dispatchEvent(new Event('change', { bubbles: true }));
    return ugFromOf(st, bay) === start;
  }
  // Puts a bay's planned team in it when the bay is free or back and its three can still go together
  function ugApply(bay, scope, customStart, expectedRunN) {
    const saved = scope.ten ? ugResults.ten : ugResults.plan;
    const best = ugMatches(saved,scope) ? saved : null;
    const G = NS.Game, st = ugState(), live = st && ugLive(st,best), x = live?.by.get(bay);
    const b = x?.mons && ugBays(st).find((y) => y.bay === x.bay);
    if (best?.plan?.ten && x?.runN !== expectedRunN) return false;
    const allowedStarts = st ? ugStarts(st) : [];
    const targetStart = Number.isInteger(customStart) && allowedStarts.includes(customStart) ? customStart : x?.start;
    if (!b || !allowedStarts.includes(targetStart) || !ugGoNow(st, [b], {steps:[x],by:live.by}).includes(x)) return false;
    x.start = targetStart;
    const uids = x.mons.map((m) => m.uid);
    for (const y of ugBays(st)) {
      const team = y.bay === x.bay ? null : G.S.eventTeams?.[ugTeamKey(y.bay)];
      if (Array.isArray(team)) for (let i = team.length - 1; i >= 0; i--) if (uids.includes(team[i])) team.splice(i, 1);
    }
    const team = G.eventTeam(ugTeamKey(x.bay));
    team.splice(0, team.length, ...uids);
    G.save();
    const chosenOpt = (x.startOptions || []).find((o) => o && Number(o.start) === Number(targetStart));
    const tripRun = Number.isInteger(x.runN) ? x.runN : (Number.isInteger(expectedRunN) ? expectedRunN : (Number(st.U?.n) || 0));
    ugBanOn(x.bay, tripRun, uids, chosenOpt?.idle || null);
    if (best?.plan?.ten) ugSavePlan(owner,best);
    // Its start floor: now on the Underground screen, else once that is on the page
    ugFromWant.delete(x.bay);
    if (!ugPickFrom(st, x.bay, targetStart) && ugFromOf(st, x.bay) !== targetStart) ugFromWant.set(x.bay, targetStart);
    try { NS.App.refresh(); } catch {}
    return true;
  }
  // Each start floor Apply left to pick, as the Underground screen shows (on each look); dropped once its bay is out,
  // holds another team or is planned from another floor
  function ugFromSync() {
    if (!ugFromWant.size) return;
    const st = ugState(), live = st && ugLive(st), ten = st && ugLive(st,ugResults.ten);
    for (const [bay, start] of [...ugFromWant]) {
      const tenStep = ten?.by.get(bay);
      const x = tenStep && ugHolds(tenStep) ? tenStep : live?.by.get(bay), b = x?.mons && ugBays(st).find((y) => y.bay === bay);
      if (!b || (Number.isInteger(x.runN) ? b.slot || b.next !== x.th : b.slot && !b.prog?.done) ||
          x.start !== start || !ugHolds(x) || ugPickFrom(st, bay, start)) ugFromWant.delete(bay);
    }
  }
  // ---- Mining record: every expedition by the game day it left on, and each team's deepest ----
  // An expedition counts once it is over (back, or recalled), by its id, with the floors the game credits it as it is
  // collected (ugSettled). It is kept as a run under the game day it left on (Underground.dayKey: days turn at midnight
  // Paris time, as the day's expeditions do) with its Pokémon, floors, tunnel, start floor and time, the last
  // UG_LOG_RUNS of them; and its Pokémon as a team (by their uids, in any order, for this trainer) keep that team's
  // deepest floor, with the tunnel, start floor and day of that run, and how many times the team went. Collecting takes
  // it out of its bay, so it is read on each look and once more just before the game's Collect button acts. A record
  // from before runs were kept starts them from each team's deepest run.
  const UG_LOG_TEAMS = 40, UG_LOG_SEEN = 50, UG_LOG_RUNS = 300;
  // The game day of a time, '' while the game cannot tell
  const ugDayOf = (ms) => { try { const d = NS.Underground.dayKey(ms); return typeof d === 'string' ? d : ''; } catch { return ''; } };
  function ugLogOf(v) {
    const ok = !!v && typeof v === 'object' && Array.isArray(v.teams) && Array.isArray(v.seen), int = (x, min) => Number.isInteger(x) && x >= min;
    const str = (x) => (typeof x === 'string' ? x : ''), monsOk = (ms) => Array.isArray(ms) && ms.length > 0 && ms.every((m) => m && int(m.id, 1));
    const mons = (ms) => ms.slice(0, 3).map((m) => ({ id: m.id, s: m.s === true })), from = (x) => (int(x, 1) ? x : 1), at = (x) => (Number.isFinite(x) ? x : 0);
    // The geodes a run brought, by tier as UG_GEODES counts them; none kept for a run recorded before they were
    const geodes = (g) => (Array.isArray(g) && g.length === UG_GEODES.length && g.every((n) => int(n, 0)) ? [...g] : null);
    const teams = ok ? v.teams.filter((e) => e && typeof e.k === 'string' && monsOk(e.mons) && int(e.best, 0) && int(e.runs, 1)) : [];
    const out = {
      teams: teams.slice(0, UG_LOG_TEAMS).map((e) => ({ k: e.k, who: str(e.who), mons: mons(e.mons), best: e.best, runs: e.runs, th: str(e.th), from: from(e.from), at: at(e.at) })),
      seen: ok ? v.seen.filter((x) => typeof x === 'string').slice(-UG_LOG_SEEN) : [],
    };
    // A run read before the game is up may have no day yet: ugLogDays asks again
    const runs = !ok ? [] : Array.isArray(v.runs) ? v.runs.filter((r) => r && typeof r.k === 'string' && monsOk(r.mons) && int(r.floors, 0))
      : out.teams.filter((e) => e.at > 0).sort((a, b) => a.at - b.at).map((e) => ({ d: ugDayOf(e.at), who: e.who, k: e.k, mons: e.mons, floors: e.best, th: e.th, from: e.from, at: e.at }));
    out.runs = runs.slice(-UG_LOG_RUNS).map((r) => ({ d: str(r.d), who: str(r.who), k: r.k, mons: mons(r.mons), floors: r.floors, th: str(r.th), from: from(r.from), at: at(r.at), g: geodes(r.g) }));
    return out;
  }
  let ugLog = ugLogOf(store.get('ugLog', null));
  // A trainer's runs by the game day they left on, the latest day first, each day's deepest first
  function ugLogDays(who) {
    const by = new Map();
    for (const r of ugLog.runs) {
      const d = r.who === who && (r.d || ugDayOf(r.at));
      if (d) by.set(d, [...(by.get(d) || []), r]);
    }
    return [...by].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, runs]) => ({ d, runs: runs.sort((a, b) => b.floors - a.floors || a.at - b.at) }));
  }
  const ugSlotId = (s) => (s && (typeof s.id === 'string' || typeof s.id === 'number') ? String(s.id) : null);
  // How deep an expedition's result goes as Underground.collect checks it: its floors, within FLOORS and the floors it
  // has times for, cut at the first floor from its start one reached sooner after the one before than a wall allows.
  // 墙时间按层取（v0.6.35：250 层起 WALL_DEEP 5 秒，其余按出发层 WALL_FROM/WALL_MS）
  function ugWallGap(from, floor) {
    const C = UGC();
    const raw = NS.Underground.wallMs(0, from, floor);
    return Math.floor(C.FLOOR_EXTRA + (raw / C.WALL_SLOW[0]) * Math.min(...C.WALL_SLOW) / C.STEP_MS);
  }
  function ugTop(s) {
    const C = UGC(), r = s.res, at = Array.isArray(r.at) ? r.at : [], from = Math.max(1, s.from || 1);
    let top = Math.max(0, Math.min(Math.floor(+r.floors || 0), C.FLOORS, at.length));
    for (let f = from; f <= top; f++) if (!(at[f - 1] - (f > from ? at[f - 2] : 0) >= ugWallGap(from, f))) { top = f - 1; break; }
    return top;
  }
  // The floors the game credits an expedition with as it is collected: those reached by the time it was back or
  // recalled (Underground.progress), within its checked result (ugTop). null while it is under way, for a void result
  // (the game hands the day's expedition back) and when one of its Pokémon is in the PC already (collecting gives
  // nothing then).
  function ugSettled(s) {
    const r = s?.res;
    if (!r || !Array.isArray(s.mons) || (!r.floors && r.steps > 2e5)) return null;
    const p = NS.Underground.progress(s);
    if (!p?.done || s.mons.some((m) => NS.Game.getMon(m?.uid))) return null;
    const floors = Math.min(p.floor, ugTop(s));
    return Number.isInteger(floors) && floors >= 0 ? floors : null;
  }
  // The fossils' next shiny. An expedition's fossils are revived as it is collected, in the order of its floors, each
  // taking the next number of the save's fossil count (Game.nextFossil, which counts as it reads: S.fossilN from 0).
  // fixedRoll('fossil', n) under the shiny rate of the fossil's region (Game.shinyRate: doubled once that region's
  // Pokédex is complete; no berry counts) makes it shiny, so which revival from now is the next shiny is known: for
  // each rate among the regions whose fossils can come (the loot pool's and those of the expeditions out), the highest
  // first. What the expeditions out bring back comes first, in the order they are collected: all the floors they get
  // to, those the game credits once back (none when collecting gives nothing: ugSettled).
  const FOSSIL_SCAN = 50000, fossilCache = new Map();
  function fossilShiny(st) {
    const G = NS.Game;
    if (typeof G.fixedRoll !== 'function') return null;
    const out = st.slots.flatMap((s) => {
      if (!s.res || !Array.isArray(s.res.loot)) return [];
      let floors = 0;
      try { floors = NS.Underground.progress(s)?.done ? ugSettled(s) ?? 0 : ugTop(s); } catch {}
      return s.res.loot.slice(0, floors).flat().filter((x) => x?.k === 'fossil');
    });
    let pool = [];
    try { pool = ugLootPool().items.filter((x) => x.kind === 'fossil').flatMap((x) => x.of); } catch {}
    const byRate = new Map();
    for (const reg of new Set([...pool, ...out].map((x) => x.reg))) { const r = shinyBase(reg); if (r > 0) byRate.set(r, [...(byRate.get(r) || []), reg]); }
    const n = Number.isFinite(G.S.fossilN) ? G.S.fossilN : 0, who = trainerKey();
    const groups = [...byRate].sort((a, b) => b[0] - a[0]).map(([rate, regs]) => {
      const key = `${who}|${n}|${rate}`;
      if (!fossilCache.has(key)) {
        let k = null;
        try { for (let i = 0; i < FOSSIL_SCAN; i++) if (G.fixedRoll('fossil', n + i) < rate) { k = i + 1; break; } } catch {}
        if (fossilCache.size > 30) fossilCache.clear();
        fossilCache.set(key, k);
      }
      return { rate, regs, k: fossilCache.get(key) };
    }).filter((x) => x.k);
    return groups.length ? { n, out: out.length, groups } : null;
  }
  // The geodes an expedition pays out as collecting it does (Underground.collect): those of the floors it is credited
  // with, and each plate of a kind you have already as a geode of its tier; Mega ones only while Mega Evolution is open
  function ugGeodesOf(s, floors) {
    const G = NS.Game, U = G.S.under || {}, sum = ugTally(Array.isArray(s.res?.loot) ? s.res.loot : [], floors), g = [...sum.geodes];
    for (const p of sum.plates) if (U.plates?.[p.type] || G.owns(NS.FORMS?.plateForm(p.type))) g[p.t]++;
    if (!ugMegaOpen()) g[4] = 0;
    return g;
  }
  function ugRecord() {
    const slots = NS?.Game?.S?.under?.slots;
    if (!Array.isArray(slots)) return;
    const over = [];
    for (const s of slots) {
      const id = ugSlotId(s);
      if (!id || ugLog.seen.includes(id)) continue;
      let floors = null;
      try { floors = ugSettled(s); } catch {}
      if (floors != null) over.push({ s, id, floors });
    }
    if (!over.length) return;
    ugLog = ugLogOf(store.get('ugLog', null));   // another tab may have written it since
    const who = trainerKey();
    let changed = false;
    for (const { s, id, floors } of over) {
      const mons = s.mons.filter((m) => m && m.uid != null && Number.isInteger(m.id) && m.id > 0).slice(0, 3);
      if (ugLog.seen.includes(id) || !mons.length) continue;
      const k = mons.map((m) => String(m.uid)).sort().join('|');
      let e = ugLog.teams.find((x) => x.k === k && x.who === who);
      if (!e) ugLog.teams.push((e = { k, who, mons: [], best: -1, runs: 0, th: '', from: 1, at: 0 }));
      e.mons = mons.map((m) => ({ id: m.id, s: !!m.shiny }));
      e.runs++;
      const run = { th: typeof s.theme === 'string' ? s.theme : '', from: Math.max(1, Math.floor(+s.from || 1)), at: Number.isFinite(+s.start) && +s.start > 0 ? +s.start : 0 };
      if (floors > e.best) Object.assign(e, { best: floors, ...run });
      let g = null;
      try { g = ugGeodesOf(s, floors); } catch {}
      ugLog.runs.push({ d: ugDayOf(run.at || undefined), who, k, mons: e.mons, floors, ...run, g });
      ugLog.seen.push(id);
      changed = true;
    }
    if (!changed) return;
    ugLog.teams.sort((a, b) => b.best - a.best);
    ugLog = { teams: ugLog.teams.slice(0, UG_LOG_TEAMS), seen: ugLog.seen.slice(-UG_LOG_SEEN), runs: ugLog.runs.slice(-UG_LOG_RUNS) };
    store.set('ugLog', ugLog);
  }

  const themeLabels={flooded:'水淹洞窟',volcanic:'火山洞窟',crystal:'晶石洞窟',dark:'幽暗洞窟',ancient:'古代洞窟',galleries:'矿坑通道',lush:'茂盛洞窟',industrial:'工业洞窟',frozen:'冰封洞窟',ossuary:'骸骨洞窟',hideout:'藏身洞窟',meteor:'陨石洞窟'};
  const labelTheme=key=>{
    if(!key)return '待抽取';
    const name=ugTheme(key)?.name;
    const translated=name&&NS._t?.(name);
    return translated&&translated!==name?translated:themeLabels[key]||name||key;
  };
  const monInfo=mon=>({uid:mon?.uid,id:mon?.id,name:NS.Game.DEX?.[mon.id]?.name||'#'+mon.id,shiny:!!(mon.shiny??mon.s),level:mon.level,rank:mon.rank||0,lent:!!mon?.lent,lentFrom:mon?.lent?.name?String(mon.lent.name).split('#')[0]:''});
  const itemInfo=id=>NS._t?.(NS.ITEM_NAMES?.[id]||id)||id;
  const nativeReady=()=>!!NS?.Game?.S?.trainer;
  const safeTeam=team=>(team||[]).map(monInfo);
  let owner='',notice='';
  const UG_SAVED_PLAN_KEY='spiderUgSavedPlanV1';
  const UG_SAVED_TEN_KEY='spiderUgSavedTenV1';
  function clearSavedSchedule(ten){
    const key=ten?UG_SAVED_TEN_KEY:UG_SAVED_PLAN_KEY;
    const stored=JSON.parse(localStorage.getItem(key)||'null');
    if(stored?.who===owner)localStorage.removeItem(key);
    ugResults[ten?'ten':'plan']=null;
    if(ugCompleted && !!ugCompleted.scope?.ten===ten)ugCompleted=null;
  }
  function ugSavePlan(who,res){
    if(!who||!res?.plan?.steps?.length)return;
    try{
      const payload={
        who,
        day:res.day,
        savedAt:Date.now(),
        scoreSig:res.scoreSig||ugScoreSig(),
        rulesSig:res.rulesSig||ugRulesSig(),
        ids:Array.isArray(res.ids)?res.ids:[],
        pool:res.pool||0,
        scope:res.scope||{},
        plan:{
          ten:res.plan.ten===true,schedules:res.plan.schedules,scenario:Math.max(0,Number(res.plan.scenario)||0),
          steps:res.plan.steps.map(s=>({
            bay:s.bay,th:s.th,k:s.k||0,runN:s.runN,tripNum:s.tripNum,verified:s.verified,
            uids:(s.mons||[]).map(m=>m.uid),
            start:s.start,floors:s.floors,at:s.at||[],
            startOptions:s.startOptions||[]
          })),
          autoSkippedDeep:res.plan.autoSkippedDeep||[],
          reserveInfo:res.plan.reserveInfo||null
        }
      };
      localStorage.setItem(res.plan.ten?UG_SAVED_TEN_KEY:UG_SAVED_PLAN_KEY,JSON.stringify(payload));
    }catch{}
  }
  function ugLoadSavedPlan(who,ten=false){
    if(!who||!nativeReady())return null;
    try{
      const raw=JSON.parse(localStorage.getItem(ten?UG_SAVED_TEN_KEY:UG_SAVED_PLAN_KEY)||'null');
      if(!raw||raw.who!==who||!Array.isArray(raw.plan?.steps)||!raw.plan.steps.length)return null;
      if(raw.scoreSig!==ugScoreSig()||raw.rulesSig!==ugRulesSig())return null;
      const st=ugState();
      if(!st||raw.day!==st.day)return null;
      const G=NS.Game;
      const steps=raw.plan.steps.map(s=>{
        const mons=(s.uids||[]).map(u=>G.getMon(u)).filter(Boolean);
        if(mons.length!==3&&!raw.plan.ten)return null;
        return {bay:s.bay,th:s.th,k:s.k||0,runN:s.runN,tripNum:s.tripNum,verified:s.verified,
          mons:mons.length===3?mons:null,start:s.start,floors:s.floors,at:s.at||[],startOptions:s.startOptions||[]};
      }).filter(Boolean);
      if(!steps.length)return null;
      return {day:raw.day,savedAt:Number(raw.savedAt)||0,restored:true,scoreSig:raw.scoreSig||'',rulesSig:raw.rulesSig||'',ids:raw.ids||[],pool:raw.pool||0,rows:[],scope:raw.scope||{},plan:{steps,ten:raw.plan.ten===true,schedules:raw.plan.schedules,scenario:Math.max(0,Number(raw.plan.scenario)||0),autoSkippedDeep:raw.plan.autoSkippedDeep||[],reserveInfo:raw.plan.reserveInfo||null}};
    }catch{return null;}
  }
  function selectOwner(){
    const current=trainerKey();
    if(current===owner)return;
    if(ugJob){ugJob.stop=true;ugJob=null;rememberMine('mine',null);}
    owner=current;ugResults.plan=ugResults.ten=ugResults.recommend=ugCompleted=null;notice='';ugFromWant.clear();
    ugMemo={day:null,map:new Map()};
    ugCache={stamp:'',map:new Map()};
    ugLog=ugLogOf(store.get('ugLog',null));
    ugResults.plan=ugLoadSavedPlan(owner);
    ugResults.ten=ugLoadSavedPlan(owner,true);
  }
  function monitor(){
    if(!nativeReady())return;
    selectOwner();
    ugRecord();
    if(calculationActive)ugFromSync();
  }
  let mineMonitoringActive = false;
  let calculationActive = false;
  setInterval(()=>{if(mineMonitoringActive){try{monitor();}catch{}}
    try{legacyMine?.monitor();}catch{}
  },5000);
  document.addEventListener('click',event=>{
    if(mineMonitoringActive&&event.target instanceof Element&&event.target.closest('#ug-root [data-ug-take]')){
      try{monitor();}catch{}
    }
  },true);
  // v4.3：方案之间也按掉落实际价值比较（不再按至尊→传说的字典序）
  const compareScheduleLoot = (a,b) => ugLootValue(b) - ugLootValue(a);
  function scheduleThemePool(themes,groups){
    for(let size=groups.length;size>=0;size--){
      const blocked=new Set(groups.slice(0,size).flat());
      const allowed=themes.filter(theme=>!blocked.has(theme));
      if(allowed.length)return allowed;
    }
    return themes;
  }
  async function buildMineSchedules({steps,bays,themes,options,now,deadline},job){
    const branchLimit=96;
    const compare=(a,b)=>b.sent-a.sent||b.worth-a.worth||b.coverage-a.coverage||
      a.power-b.power||a.at-b.at;
    const initial={sent:0,at:now,bays,actions:[],rewards:new Array(10).fill(0),used:0n,power:0,coverage:0,worth:0};
    const upper=new Map(steps.map(step=>{
      const entries=[...(options.get(step.runN)?.values()||[])].flat();
      const teams=new Map();
      for(const result of entries){
        const best=teams.get(result.mask);
        const worth=ugRunScore(result.result);
        if(!best||worth>best.worth)teams.set(result.mask,{mask:result.mask,worth,coverage:result.coverage});
      }
      return [step.runN,[...teams.values()]];
    }));
    const bounds=new Map();
    const remaining=(sent,used)=>{
      const key=sent+':'+used;
      if(bounds.has(key))return bounds.get(key);
      let count=sent,coverage=0,worth=0;
      for(const step of steps.slice(sent)){
        const available=upper.get(step.runN).filter(team=>!(team.mask&used));
        if(!available.length)break;
        count++;
        coverage+=Math.max(...available.map(team=>team.coverage));
        worth+=Math.max(...available.map(team=>team.worth));
      }
      const bound={count,coverage,worth};
      bounds.set(key,bound);
      return bound;
    };
    const prioritize=(a,b)=>{
      const x=remaining(a.sent,a.used),y=remaining(b.sent,b.used);
      return y.count-x.count||(b.worth+y.worth)-(a.worth+x.worth)||
        (b.coverage+y.coverage)-(a.coverage+x.coverage)||compare(a,b);
    };
    let paths=[initial], explored=0, trimmed=false;
    const finished=new Map();
    for(let turn=0;paths.length&&turn<steps.length*2+bays.length+1;turn++){
      if(job.stop)throw new Error('stopped');
      const next=[];
      for(const state of paths){
        const {sent,at,bays,actions,rewards,used,power,coverage,worth}=state;
        const current=steps[sent];
        const busy=bays.filter(bay=>bay.end!=null);
        const nextEnd=busy.length?Math.max(at,Math.min(...busy.map(bay=>bay.end))):null;
        if(nextEnd!=null){
          for(const bay of busy.filter(b=>b.end<=nextEnd)){
            next.push({...state,at:nextEnd,bays:bays.map(b=>b===bay?{...b,end:null,theme:null,tripNum:null,team:null}:b),
              actions:[...actions,{kind:'collect',bay:bay.bay,tripNum:bay.tripNum,th:bay.theme,team:bay.team,at:nextEnd}]});
          }
        }
        let dispatched=false;
        if(current&&at<deadline){
          for(const bay of bays.filter(b=>b.end==null)){
            const siblings=bays.filter(b=>b!==bay);
            const shown=siblings.map(b=>b.theme||b.next).filter(Boolean);
            const upcoming=siblings.map(b=>b.next).filter(Boolean);
            const conflict=siblings.some(b=>(b.theme||b.next)===bay.next&&(b.end!=null||b.bay<bay.bay));
            const choices=bay.next&&!conflict?[bay.next]:scheduleThemePool(themes,[shown,upcoming]);
            for(const th of choices){
              for(const option of options.get(current.runN)?.get(th)||[]){
                if(option.mask&used)continue;
                const {mask,teamKey,coverage:teamCoverage,power:teamPower,result}=option;
                dispatched=true;
                const runWorth=ugRunScore(result);
                const draws=scheduleThemePool(themes,[[th],shown,upcoming]);
                const branches=sent+1<steps.length?draws:[draws[0]];
                for(const draw of branches){
                  const end=at+result.duration;
                  const action={kind:'send',bay:bay.bay,tripNum:current.tripNum,runN:current.runN,th,teamKey,
                    at,end,result,draws,next:branches.length>1?draw:null};
                  const knownNow=sent===0&&at===now&&bays.some(b=>b===bay&&b.next===th)&&!conflict;
                  const value=knownNow?runWorth:teamCoverage;
                  next.push({sent:sent+1,at,used:used|mask,power:power+teamPower,coverage:coverage+value,
                    worth:worth+runWorth,
                    bays:bays.map(b=>b===bay?{...b,next:draw,theme:th,end,tripNum:current.tripNum,team:null}:b),
                    actions:[...actions,action],rewards:rewards.map((v,i)=>v+(result.rewards[i]||0))});
                }
              }
            }
          }
        }
        if(nextEnd==null&&!dispatched){
          const key=JSON.stringify(actions.map(a=>[a.kind,a.bay,a.runN,a.th,a.teamKey,a.result?.start]));
          if(!finished.has(key))finished.set(key,state);
        }
      }
      explored+=next.length;
      next.sort(prioritize);
      if(next.length>branchLimit)trimmed=true;
      paths=next.slice(0,branchLimit);
      bounds.clear();
      await ugBreathe();
    }
    const ranked=[...finished.values()].sort(compare);
    return {explored,trimmed,scenarios:ranked.map(({sent,at,actions,rewards,power,coverage,worth})=>({sent,at,actions,rewards,power,coverage,worth}))};
  }

  async function ugSchedulePlan(st,result,job){
    const {steps}=result.plan;
    const starts=ugStarts(st);
    const themes=st.C.THEMES.map(t=>t.key);
    const allowed=themes.filter(th=>ugAllowedTheme(th,job.scope));
    const xray=ugXray10(st,job.scope.scanDepth);
    const baseRunN=Number.isInteger(st.U?.n)&&st.U.n>=0?st.U.n:0;
    const options=new Map(steps.map(step=>[step.runN,new Map()]));
    const candidateTeams=new Map();
    const uidBits=new Map();
    const anchor=starts[0];
    const anchorTasks=[];
    // 12 主题下剪枝：每趟只保留前 3 支候选队伍，主题取「该趟计划主题 + 已显示栏位主题 + 队伍克制最高的 3 个主题」，
    // 避免候选队伍 × 全部 12 主题的模拟量翻倍。
    const visibleThemes=[...new Set(steps.filter(s=>s.verified).map(s=>s.th).filter(Boolean))];
    const fitOfTeam=(mons,th)=>{try{return mons.reduce((s,m)=>s+(Number(ugFit(m,th))||1),0)/Math.max(1,mons.length);}catch{return 1;}};
    for(const step of steps){
      const teams=(result.candidates?.get(step.runN)||[]).slice(0,3);
      if(!teams.length)continue;
      const themeRank=allowed.map(th=>({th,fit:teams.reduce((s,t)=>s+fitOfTeam(t.mons||[],th),0)}))
        .sort((a,b)=>b.fit-a.fit).slice(0,3).map(x=>x.th);
      const themes=[...new Set([step.th,...visibleThemes,...themeRank])].filter(th=>allowed.includes(th));
      for(const team of teams){
        const mask=team.mons.reduce((bits,mon)=>{
          const key=ugMonUseKey(mon);
          if(!uidBits.has(key))uidBits.set(key,1n<<BigInt(uidBits.size));
          return bits|uidBits.get(key);
        },0n);
        candidateTeams.set(team.key,team.mons);
        for(const th of themes)anchorTasks.push({step,th,start:anchor,team,mask});
      }
    }
    job.total=Math.max(job.total,job.done+anchorTasks.length*2);
    const anchorOut=await ugRunPool(anchorTasks,({step,th,start,team})=>ugSimExact(team.mons,th,start,step.runN,job),job);
    const extraTasks=[];
    for(let i=0;i<anchorTasks.length;i++){
      const t=anchorTasks[i],r=anchorOut[i];
      const depth=Math.max(0,Math.floor(Number(r?.depth)||0));
      const stepIdx=Math.max(0,t.step.runN-baseRunN);
      for(const s of ugXrayStartsAt(xray,stepIdx,starts,depth).filter(s=>s!==anchor).slice(0,1))extraTasks.push({...t,start:s});
    }
    const extraOut=await ugRunPool(extraTasks,({step,th,start,team})=>ugSimExact(team.mons,th,start,step.runN,job),job);
    const tasks=[...anchorTasks,...extraTasks];
    const outcomes=[...anchorOut,...extraOut];
    const coverageByTrip=new Map();
    for(const [i,{step,th,team,mask}] of tasks.entries()){
      const outcome=outcomes[i], byTheme=options.get(step.runN);
      if(!outcome?.passed||!(outcome.duration>0)||!Array.isArray(outcome.rewards))continue;
      if(!byTheme.has(th))byTheme.set(th,[]);
      const detail={...outcome,itemMap:outcome.items||{},fossils:outcome.fossils||[],items:Object.entries(outcome.items||{}).map(([id,count])=>({name:itemInfo(id),count}))};
      byTheme.get(th).push({mask,teamKey:team.key,power:team.power,result:detail});
      if(!coverageByTrip.has(step.runN))coverageByTrip.set(step.runN,new Map());
      const byTeam=coverageByTrip.get(step.runN);
      if(!byTeam.has(team.key))byTeam.set(team.key,new Map());
      const byTeamTheme=byTeam.get(team.key);
      byTeamTheme.set(th,Math.max(byTeamTheme.get(th)||0,ugRunScore(outcome)));
    }
    for(const [runN,byTheme] of options)for(const [th,list] of byTheme){
      const bestByTeam=new Map();
      list.sort((a,b)=>a.result.duration-b.result.duration||compareScheduleLoot(a.result.rewards,b.result.rewards));
      byTheme.set(th,list.filter(option=>{
        const best=bestByTeam.get(option.teamKey);
        if(best&&ugLootValue(best)>=ugLootValue(option.result.rewards))return false;
        bestByTeam.set(option.teamKey,option.result.rewards);
        const byTeamTheme=coverageByTrip.get(runN).get(option.teamKey);
        const evaluatedThemes=[...byTheme.keys()];
        option.coverage=Math.min(...evaluatedThemes.map(theme=>byTeamTheme.get(theme)||0));
        return true;
      }));
    }
    const now=NS.Game.time();
    // v4.4 修复：这里必须用 ugBays 处理过重抽（redraw）的 next，不能直接拿原始 st.U.next；
    // 否则与 ugBays 判定不一致，会在槽位实际可派时仍按旧主题/冲突池抽到别的主题，核验后也一直显示错的主题
    const bays=ugBays(st).map(b=>({bay:b.bay,next:b.next,
      theme:b.slot?.theme||null,end:b.slot?(b.prog?.done?now:Math.max(now,b.slot.end||now)):null,
      tripNum:null,team:b.slot?safeTeam(b.slot.mons):null}));
    const agenda=await buildMineSchedules({
      steps,bays,themes,options,now,
      deadline:NS.Underground.dayEnds?.(now)||Infinity,
    },job);
    const teamLabels={};
    for(const scenario of agenda.scenarios)for(const action of scenario.actions){
      if(action.kind==='send'&&!teamLabels[action.teamKey])teamLabels[action.teamKey]=safeTeam(candidateTeams.get(action.teamKey));
    }
    result.plan.schedules={...agenda,teams:teamLabels};
    // 自动禁招：对排班里实际会用到的每支队伍/主题/起始层比较一次「禁变化招 / 不禁」，只在更好时记录禁招方案
    if (job.scope?.bans !== false) {
      const buckets = new Map();
      for (const scenario of agenda.scenarios) for (const action of scenario.actions || []) {
        if (action.kind !== 'send' || !action.result || typeof action.teamKey !== 'string') continue;
        const mons = candidateTeams.get(action.teamKey);
        if (!Array.isArray(mons) || mons.length !== 3) continue;
        const key = [action.runN, action.th, action.teamKey, action.result.start].join('|');
        if (!buckets.has(key)) buckets.set(key, { mons, th: action.th, start: action.result.start, runN: action.runN, ref: action.result, actions: [] });
        buckets.get(key).actions.push(action);
      }
      const tasks = [];
      for (const bucket of buckets.values()) {
        const idle = ugIdleOf(bucket.mons, job);
        if (idle) { bucket.idle = idle; tasks.push(bucket); }
      }
      if (tasks.length) {
        job.total = Math.max(job.total, job.done + tasks.length);
        const quiet = await ugRunPool(tasks, (t) => ugSimExact(t.mons, t.th, t.start, t.runN, job, t.idle), job);
        for (let i = 0; i < tasks.length; i++) {
          const r = quiet[i], bucket = tasks[i];
          if (!r || ugRunScore(r) <= ugRunScore(bucket.ref)) continue;
          for (const action of bucket.actions) if (action.result) action.result.idle = bucket.idle;
        }
      }
    }
    const sends=agenda.scenarios[0]?.actions.filter(action=>action.kind==='send')||[];
    for(const step of steps){
      step.verified=false;
      step.mons=null;
      // 保留初始排班算出的候选起始层网格（各起始层的模拟层数/收益），供界面选择应用
      step.startOptions=Array.isArray(step.startOptions)?step.startOptions:[];
      step.at=[];
      step.floors=0;
    }
    for(const [index,action] of sends.entries()){
      const step=steps.find(item=>item.runN===action.runN);
      if(!step)continue;
      const known=index===0&&bays.some(b=>b.bay===action.bay&&b.end==null&&b.next===action.th);
      const opts=(Array.isArray(step.startOptions)?step.startOptions:[]).slice();
      if(known&&action.result&&!opts.some(o=>o&&o.start===action.result.start))opts.unshift(action.result);
      if(!opts.some(o=>o&&o.start===action.result?.start)&&action.result)opts.push(action.result);
      Object.assign(step,{bay:action.bay,th:action.th,verified:known,mons:candidateTeams.get(action.teamKey),
        start:action.result.start,floors:action.result.depth,at:[action.result.depth],startOptions:opts});
    }
    // 保留候选队伍供自动挖矿在好友撤回助战时切换备用队（不写入存档、不发送给面板）
  }
  // 模拟搜队：指定趟次编号（已知种子）+ 主题 + 起始层，枚举候选三人组并逐一精确模拟，返回收益最高的队伍
  async function searchRunExact(scope, options) {
    if (ugJob || legacyMine?.busy()) return { error: '已有计算正在进行中，请等它结束。' };
    const st = ugState();
    if (!st) return { error: '请先打开一次游戏内的地下通道页面。' };
    const excluded = ugExcludedThemes(scope);
    const themes = st.C.THEMES.map((x) => x.key).filter((k) => !excluded.has(k));
    if (!themes.length) return { error: '已排除全部主题，请至少保留一个主题。' };
    const themeKey = themes.includes(options?.themeKey) ? options.themeKey : (ugTheme(options?.themeKey) ? options.themeKey : themes[0]);
    const starts = ugStarts(st);
    const start = starts.includes(Number(options?.start)) ? Number(options.start) : starts[0];
    const runNRaw = Number(options?.runN);
    const runN = Number.isSafeInteger(runNRaw) && runNRaw >= 0 ? runNRaw : (Number.isInteger(st.U.n) && st.U.n >= 0 ? st.U.n : 0);
    const excludedUids = new Set((Array.isArray(scope.excludedUids) ? scope.excludedUids : []).map(String));
    const pool = ugPool(st, scope).filter((p) => !excludedUids.has(String(p.mon.uid)));
    if (pool.length < 3) return { error: '可派的宝可梦不足 3 只。' };
    const job = { mode: 'search', scope, ten: false, done: 0, total: 1, stop: false, useSandbox: false, preset: ugPresetOf(scope.fastMode) };
    ugJob = job; notice = '';
    try {
      await ugPrepareSandbox(job);
      job.ten = !!job.useSandbox;
      const th = ugTheme(themeKey) ? themeKey : themes[0];
      // 候选池：战力前 12 与 克制/战力综合前 12，过滤被覆盖的个体后枚举三人组
      const topBy = (list, f, n) => [...list].sort((a, b) => f(b) - f(a) || (b.mon.shiny ? 1 : 0) - (a.mon.shiny ? 1 : 0) || (+b.mon.level || 0) - (+a.mon.level || 0)).slice(0, n);
      const maxPower = Math.max(0, ...pool.map((p) => p.power));
      const floor = UG_FLOOR * maxPower;
      const fitOf = (p) => Number(p.fit?.[th]) || 1;
      const cands = ugField([...new Set([...topBy(pool, (p) => p.power, 12), ...topBy(pool.filter((p) => p.power >= floor), (p) => p.power * fitOf(p), 12)])]);
      if (cands.length < 3) return { error: '候选宝可梦不足 3 只。' };
      const all = ugThrees(cands).filter(ugCanGo);
      if (!all.length) return { error: '没有符合选队限制的三人组。' };
      const byFit = [...all].sort((a, b) => b.reduce((s, p) => s + p.power * fitOf(p), 0) - a.reduce((s, p) => s + p.power * fitOf(p), 0));
      const byPower = [...all].sort((a, b) => b.reduce((s, p) => s + p.power, 0) - a.reduce((s, p) => s + p.power, 0));
      const picked = [], seen = new Set();
      for (let i = 0; picked.length < 18 && i < all.length; i++) {
        for (const ps of [byFit[i], byPower[i]]) {
          if (!ps || picked.length >= 18) continue;
          const key = ps.map((p) => p.mon.uid).sort().join('|');
          if (!seen.has(key)) { seen.add(key); picked.push(ps); }
        }
      }
      // 把该主题在游戏里的纪录队伍也作为候选种子（成员仍在可派池里才加入）
      try {
        const log = NS.Underground.logOf(th);
        for (const e of log?.t || []) {
          const uids = (Array.isArray(e?.[3]) ? e[3] : []).map((x) => String(x?.[0]));
          const ps = uids.map((u) => pool.find((p) => String(p.mon.uid) === u)).filter(Boolean);
          if (ps.length !== 3 || new Set(ps.map((p) => String(p.mon.uid))).size !== 3 || !ugCanGo(ps)) continue;
          const key = ps.map((p) => p.mon.uid).sort().join('|');
          if (!seen.has(key) && picked.length < 22) { seen.add(key); picked.push(ps); }
        }
      } catch {}
      job.total = picked.length;
      const tasks = picked.map((ps) => ({ ps, mons: [...ps].sort((a, b) => b.power - a.power).map((p) => p.mon) }));
      const outList = await ugRunPool(tasks, async (t) => {
        let res = null;
        try { res = await ugSwapSim(t.mons, th, start, runN, job); } catch {}
        if (!res) return null;
        const rewards = Array.isArray(res.rewards) ? res.rewards : null;
        if (!rewards) return null;
        const value = ugRunScore({ ...res, start, depth: res.depth });
        if (!(res.depth >= start)) return null;
        const items = { ...(res.itemMap || res.items || {}) };
        if (Number(rewards[5]) > 0 && !items['rare-candy']) items['rare-candy'] = Number(rewards[5]);
        const sum = {
          geodes: [rewards[4], rewards[3], rewards[2], rewards[1], rewards[0]].map((n) => Number(n) || 0),
          plates: [], fossils: (Array.isArray(res.fossils) ? res.fossils : []).slice(),
          shards: Number(rewards[7]) || 0, items, money: Number(rewards[9]) || 0,
        };
        return { mons: t.mons, team: safeTeam(t.mons), start, depth: Math.floor(res.depth), value, sum, duration: Number(res.duration) || 0 };
      }, job);
      const okList = outList.filter(Boolean).sort((a, b) => b.value - a.value || b.depth - a.depth);
      if (!okList.length) return { error: '所有候选队伍都模拟失败（可能缺少好友借出精灵或沙盒未就绪）。' };
      const best = okList[0];
      return {
        ok: true, runN, themeKey: th, theme: labelTheme(th), start, depth: best.depth, value: best.value,
        team: best.team, sum: best.sum, duration: best.duration,
        alts: okList.slice(1, 4).map((x) => ({ team: x.team, start: x.start, depth: x.depth, value: x.value })),
        tried: picked.length,
      };
    } finally {
      if (ugJob === job) ugJob = null;
    }
  }
  async function verifyTenTrip(scope){
    const st=ugState(), best=ugResults.ten;
    if(ugJob||legacyMine?.busy())return;
    if(!st||!best?.plan?.ten||best.day!==st.day||!ugMatches(best,scope)){
      notice='当前没有可核验的排班，请重新计算十趟。';
      return;
    }
    if(!ugBays(st).some(b=>!b.slot&&b.next&&ugAllowedTheme(b.next,scope))){
      notice='还没有符合条件的空闲矿位。请先领取归来的队伍，再核验本趟。';
      return;
    }
    return startSearch('plan',scope,true,true);
  }
  // v4.4：由一次主页面游戏的模拟结果（loot 数组）整理成与沙盒 detail 相同口径的结果
  function ugDetailFromSim(sim, start, runN) {
    const depth = Math.max(0, Math.floor(+sim?.floors || 0));
    const tally = ugTally(Array.isArray(sim?.loot) ? sim.loot : [], depth);
    const G = NS.Game, U = G.S?.under || {};
    const g = [...tally.geodes];
    for (const p of tally.plates) if (U.plates?.[p.type] || (NS.FORMS?.plateForm && G.owns?.(NS.FORMS.plateForm(p.type)))) g[p.t]++;
    if (!ugMegaOpen()) g[4] = 0;
    const items = {};
    for (const [k, n] of Object.entries(tally.items || {})) if (k !== 'rare-candy' && n > 0) items[k] = n;
    const rewards = [Math.max(0, g[4] || 0), Math.max(0, g[3] || 0), Math.max(0, g[2] || 0), Math.max(0, g[1] || 0), Math.max(0, g[0] || 0),
      tally.items?.['rare-candy'] || 0, tally.fossils.length, tally.shards || 0, Object.values(items).reduce((a, b) => a + b, 0), tally.money || 0];
    const steps = Math.max(+sim?.end || 0, Array.isArray(sim?.at) ? +sim.at[sim.at.length - 1] || 0 : 0, +sim?.steps || 0);
    const duration = (steps + 1) * (Number(NS.CONFIG?.UNDERGROUND?.STEP_MS) || 1000);
    return { start, depth, passed: depth >= start, supreme: rewards[0], legend: rewards[1], duration, supremeFloors: [], rewards, items, fossils: tally.fossils.slice(), itemMap: items };
  }
  let ugLiveSwapQueue = Promise.resolve();
  async function ugSwapSim(team, themeKey, startFloor, runN, job) {
    // 先走多核沙盒；沙盒不可用/失败时用主页面游戏自己的模拟（和工具箱手工换人同一路径）
    try {
      const o = await ugSimExact(team, themeKey, startFloor, runN, job);
      if (o && o.passed && Array.isArray(o.rewards) && Number(o.depth) >= startFloor) return o;
    } catch {}
    const run = async () => {
      try {
        const sim = await NS.Underground.simulate(team, NS.Underground.themeOf(themeKey), startFloor, runN);
        if (!sim || sim.floors == null) return null;
        const det = ugDetailFromSim(sim, startFloor, runN);
        return det.passed ? det : null;
      } catch { return null; }
    };
    const p = ugLiveSwapQueue.then(run, run);
    ugLiveSwapQueue = p.catch(() => {});
    return p;
  }
  // v4.4：十次排班算完后，逐趟遍历好友借出的宝可梦：把该趟三只中的一只换成借出的精灵（队里已有借出的只能替换那一只），
  // 按该趟的出发编号/矿道/起始层模拟，只有「多出来的掉落价值 > 0」才采用，取增值最多的一只作为最终推荐结果。
  async function ugTryLentSwaps(st, result, job) {
    if (job.scope?.noBorrow === true) return;
    const plan = result.plan, sc = plan.schedules?.scenarios?.[0];
    if (!plan || !sc) return;
    let lentAll = [];
    try { lentAll = ugLentPool().filter((m) => m && m.uid != null); } catch {}
    const summary = { lent: lentAll.length, tried: 0, applied: 0, failed: 0 };
    plan.lentSwaps = summary;
    if (!lentAll.length) return;
    const steps = plan.steps || [];
    const usedLent = new Set();
    for (const s of steps) for (const m of s.mons || []) if (m && m.lent) usedLent.add(String(m.uid));
    for (const action of sc.actions || []) {
      if (action.kind !== 'send' || !action.result || !Number.isInteger(action.runN)) continue;
      if (job.stop) throw new Error('stopped');
      try {
        const step = steps.find((x) => x.runN === action.runN);
        if (!step || !Array.isArray(step.mons) || step.mons.length !== 3) continue;
        const team = step.mons.slice();
        const baseGainV = ugLootValue(action.result.rewards), baseSc = ugRunScore(action.result);
        const theme = action.th || step.th, startFloor = Math.max(1, Math.floor(+action.result.start || step.start || 1));
        const lentHere = team.some((m) => m && m.lent);
        const tasks = [], seen = new Set();
        for (const L of lentAll) {
          if (usedLent.has(String(L.uid))) continue;
          if (team.some((m) => String(m.uid) === String(L.uid))) continue;
          for (let slot = 0; slot < 3; slot++) {
            if (lentHere && !(team[slot] && team[slot].lent)) continue;
            const t2 = team.slice(); t2[slot] = L;
            if (!ugCanGo(t2.map((m) => ({ mon: m })))) continue;
            const key = t2.map((m) => String(m.uid)).join('|');
            if (seen.has(key)) continue;
            seen.add(key);
            tasks.push({ team2: t2, slot, lent: L });
          }
        }
        if (!tasks.length) continue;
        summary.tried += tasks.length;
        job.total = Math.max(job.total, job.done + tasks.length);
        const outcomes = await ugRunPool(tasks, async (tk) => { try { return await ugSwapSim(tk.team2, theme, startFloor, action.runN, job); } catch { return null; } }, job);
        let best = null;
        for (let i = 0; i < tasks.length; i++) {
          const o = outcomes[i];
          if (!o || !o.passed || !Array.isArray(o.rewards)) { summary.failed++; continue; }
          const gain = ugLootValue(o.rewards) - baseGainV;
          if (gain <= 0) continue;                       // 少了/没多就不采用
          const sco = ugRunScore(o);
          if (!best || gain > best.gain || (gain === best.gain && sco > best.sc)) best = { i, o, gain, sc: sco };
        }
        if (!best) continue;
        const tk = tasks[best.i], o = best.o;
        const detail = { ...o, itemMap: o.items || {}, fossils: o.fossils || [], items: Object.entries(o.items || {}).map(([id, count]) => ({ name: itemInfo(id), count })) };
        const newKey = tk.team2.map((m) => String(m.uid)).join('|');
        plan.schedules.teams = plan.schedules.teams || {};
        plan.schedules.teams[newKey] = safeTeam(tk.team2);
        action.teamKey = newKey;
        action.result = detail;
        action.lentSwap = { slot: tk.slot, from: monInfo(team[tk.slot]), to: Object.assign(monInfo(tk.lent), { uid: tk.lent.uid }), gain: Math.round(best.gain * 10) / 10 };
        step.mons = tk.team2; step.start = o.start; step.floors = o.depth; step.at = [o.depth]; step.startOptions = [detail];
        if (team[tk.slot] && team[tk.slot].lent) usedLent.delete(String(team[tk.slot].uid));
        usedLent.add(String(tk.lent.uid));
        summary.applied++;
      } catch (e) {
        if (e && e.message === 'stopped') throw e;
        summary.failed++;
      }
    }
  }
  async function startSearch(mode,scope,ten=false,recheck=false){
    const st=ugState();
    if(ugJob||legacyMine?.busy()||!st||(mode==='plan'&&!st.left))return;
    if(scope.start150&&!ugStarts(st).includes(UG_FIXED_START))return;
    const runN=Number.isInteger(st.U.n)?st.U.n:0;
    const previous=ten?ugResults.ten:null;
    const job={done:0,total:1,stop:false,mode,ten,scope,startedAt:Date.now()};
    ugJob=job;if(mode!=='plan')ugResults[mode]=null;ugCompleted=null;notice='';
    rememberMine('mine',{mode,scope,ten,recheck});
    try{
      const result=await ugFindTeams(st,job,partial=>{
        if(ugJob===job)ugResults[mode]={...partial,rows:[...partial.rows],partial:true};
      });
      if(ugJob===job){
        if(ten&&result.plan)await ugSchedulePlan(st,result,job);
        // v4.4：不再在排班计算流程里逐趟遍历好友借出精灵（大量替换模拟会把进度卡在 99%）；
        // 借出位遍历改由工具箱每趟手工栏的「借出位 → 重新计算」执行。
        if(job.stop||ugJob!==job)return;
        const current=ten?ugState():null;
        if(ten&&(!current||current.day!==st.day||(current.U.n||0)!==runN)){
          notice='计算期间出发序号已变化，请按当前进度重新排班。';
          return;
        }
        if(recheck&&result.plan&&previous?.day===st.day){
          const used=(previous.plan?.steps||[]).filter(step=>step.runN<runN);
          result.plan.steps=[...used,...result.plan.steps];
        }
        ugResults[ten?"ten":mode]=result;
        if(mode==='plan')ugSavePlan(owner,result);
        ugCompleted={scope,scoreSig:ugScoreSig(),rulesSig:ugRulesSig(),elapsedMs:Math.max(0,Date.now()-job.startedAt)};
        if(result.pool<3)notice='目前凑不出三只可出发的宝可梦。';
        else if(recheck)notice='已按实际矿道重新安排剩余趟次。';
      }
    }catch(e){
      try{console.error('[地下排班] 计算失败', e);}catch{}
      if(ugJob===job)notice=job.stop?'已停止计算。':'模拟未完成：'+(String(e?.message||e)||'未知错误');
    }finally{if(ugJob===job){ugJob=null;rememberMine('mine',null);}}
  }
  function expectedGeodes(team){
    return (ugExpect(team.start).tiers[team.floors-1]||[]).map(n=>Math.round(n*100)/100);
  }
  function mineReports(bays,day){
    const active=bays.filter(b=>b.slot?.res).map(({bay,slot,prog})=>{
      const depth=ugTop(slot);
      const current=Math.min(prog?.floor??0,depth);
      const loot=(slot.res.loot||[]).slice(0,depth);
      const outstanding=prog?.done?loot.slice(0,current):loot.slice(current);
      const sum=ugTally(outstanding,outstanding.length);
      const valuable=[];
      if(!prog?.done)for(let i=current;i<loot.length;i++){
        for(const reward of loot[i])if((reward.k==='geode'||reward.k==='plate')&&reward.t>=3)valuable.push({floor:i+1,tier:reward.t});
      }
      // 按此队下一支领取计算。已经打过的楼层也占用化石复活序号。
      const game=NS.Game;
      let fossilN=Number.isFinite(game.S.fossilN)?game.S.fossilN:0;
      let shinyFossils=0;
      if(typeof game.fixedRoll==='function'&&typeof game.shinyRate==='function'){
        const end=prog?.done?current:loot.length;
        for(let i=0;i<end;i++)for(const reward of loot[i]){
          if(reward.k!=='fossil')continue;
          const index=fossilN++;
          if((prog?.done||i>=current)&&game.fixedRoll('fossil',index)<shinyBase(reward.reg))shinyFossils++;
        }
      }
      return {bay,theme:labelTheme(slot.theme),team:safeTeam(slot.mons),current,depth,back:!!prog?.done,valuable,
        loot:{geodes:sum.geodes,rareCandy:sum.items['rare-candy']||0,shinyFossils,money:sum.money}};
    });
    const days=ugLogDays(owner),selected=days.find(x=>x.d===day)||days[0];
    const log={days:days.map(x=>x.d),day:selected?.d||'',runs:(selected?.runs||[]).map(x=>({
      theme:labelTheme(x.th),from:x.from,at:x.at,depth:x.floors,team:safeTeam(x.mons),geodes:x.g
    }))};
    return {active,log};
  }
  function mineAvailableMons(st,scope){
    const availPool=ugPool(st,scope).map(({mon})=>({
      uid:mon.uid,id:mon.id,name:NS.Game.DEX?.[mon.id]?.name||'#'+mon.id,
      shiny:!!mon.shiny,level:Number(mon.level)||1,rank:Number(NS.Game.rankOf?.(mon)??mon.rank)||0
    })).sort((a,b)=>(b.rank-a.rank)||(b.level-a.level)||(b.shiny-a.shiny)||(a.id-b.id));
    return availPool;
  }
  function readMineReports(day){
    if(!ugOpen())return {error:'地下通道尚未开放。'};
    const st=ugState();
    if(!st)return {error:'请先打开一次游戏内的地下通道页面。'};
    return {...mineReports(ugBays(st),day),availableMons:mineAvailableMons(st)};
  }
  // ---- 扩展面板地下模块所需增量接口 ----
  // 精确掉落：按出发编号固定序列还原单趟全部掉落（与游戏 fixedRoll 规则一致）
  function ugExactLoot(opts){
    const runN=Number(opts?.runN), start=Math.max(1,Math.floor(Number(opts?.start)||1)), depth=Math.max(0,Math.min(+UGC().FLOORS||1000,Math.floor(Number(opts?.depth)||0)));
    const themeKey=ugTheme(opts?.themeKey)?opts.themeKey:(UGC().THEMES[0]?.key||'flooded'), theme=ugTheme(themeKey);
    if(!Number.isFinite(runN))return {error:'缺少出发编号'};
    const L=UGC().LOOT, pool=ugLootPool(), table=pool.items, plates=[...pool.plates], mega=ugMegaOpen();
    const mult=(+UGC().START_BONUS?.[start]||1)*(+UGC().LOOT_MULT||1);
    const sum={geodes:[0,0,0,0,0],plates:[],fossils:[],shards:0,items:{},money:0};
    const top=[], labels={}, fossilNames={};
    const addItem=(id)=>{sum.items[id]=(sum.items[id]||0)+1; try{labels[id]=itemInfo(id)}catch{labels[id]=id}};
    for(let f=1;f<=depth;f++){
      if(f<start)continue;
      let k=0; const r=()=>NS.Game.fixedRoll('under',`${runN}:${f}`,k++), band=NS.Underground.bandOf(f);
      const weigh=(list,w)=>{let v=r()*list.reduce((s,x)=>s+w(x),0); for(const x of list) if((v-=w(x))<0)return x; return list[list.length-1];};
      const count=(x)=>{const v=x*mult; return Math.floor(v)+(r()<v%1?1:0);};
      const draw=(guard)=>{
        const weight=(x)=>ugLootWeight(x,band,guard);
        const can=table.filter((x)=>weight(x)>0&&(!guard||x.guard)&&(x.tier!==4||mega));
        if(!can.length)return null;
        const got=weigh(can,weight), m=guard?(+L.GUARD_MULT||1):1, one=(list)=>list[Math.floor(r()*list.length)];
        if(got.kind==='money')return {k:'money',n:L.MONEY[band]*m};
        if(got.kind==='shards')return {k:'shards',n:L.SHARDS[band]*m};
        if(got.kind==='item')return {k:'item',id:one(got.of)};
        if(got.kind==='geode')return {k:'geode',t:got.tier};
        if(got.kind==='fossil'){const x=one(got.of); return {k:'fossil',id:x.id,lv:x.lv,reg:x.reg};}
        if(got.kind==='plate'){
          if(!plates.length)return null;
          const p=weigh(plates,(t)=>(theme?.types?.includes(t)?L.PLATE_THEME:1)); plates.splice(plates.indexOf(p),1);
          return {k:'plate',type:p,t:weigh(can.filter((x)=>x.kind==='geode'),weight)?.tier??0};
        }
        return null;
      };
      const rolls=(list,guard,times)=>{for(let i=0;i<times;i++)for(let t=0;t<(r()<mult-1?2:1);t++){const x=draw(guard); if(x)list.push(guard?{...x,guard:true}:x);}};
      const list=[{k:'money',n:count(L.FIGHT[band])}];
      rolls(list,false,L.WALL_ROLLS);
      if(UGC().GUARD_EVERY&&f%UGC().GUARD_EVERY===0){list.push({k:'shards',n:count(L.GUARD_SHARDS[band]),guard:true}); rolls(list,true,L.GUARD_ROLLS);}
      for(const x of list){
        if(x.k==='money')sum.money+=Number(x.n)||0;
        else if(x.k==='shards')sum.shards+=Number(x.n)||0;
        else if(x.k==='item')addItem(x.id);
        else if(x.k==='fossil'){sum.fossils.push(x.id); if(x.id!=null&&fossilNames[x.id]==null){try{fossilNames[x.id]=monInfo({id:x.id}).name}catch{fossilNames[x.id]='#'+x.id}}}
        else if(x.k==='geode'){sum.geodes[x.t]=(sum.geodes[x.t]||0)+1; if(x.t>=3)top.push({f,t:x.t});}
        else if(x.k==='plate')sum.plates.push(x);
      }
    }
    return {ok:true,sum,top,labels,fossilNames,runN,start,depth,themeKey};
  }
  function ugClaimAll(){
    const st=ugState(); if(!st)return {ok:false,error:'请先打开一次游戏内的地下通道页面。'};
    const U=NS?.Underground; if(!U||typeof U.collect!=='function')return {ok:false,error:'游戏地下接口暂不可用。'};
    const done=ugBays(st).filter((b)=>b.slot&&b.prog?.done).sort((a,b)=>(+a.slot.end||0)-(+b.slot.end||0));
    let n=0;
    for(const b of done){
      const id=b.slot.id;
      try{U.collect(id);}catch{}
      const after=ugState();
      if(after&&!after.slots.some((s)=>s.id===id))n++;
    }
    if(n){try{NS.Game.save?.()}catch{}; try{ugRecord();}catch{}; try{NS.App?.refresh?.();}catch{}}
    return {ok:true,count:n,notice:n?`已按归来顺序领取 ${n} 支队伍。`:'没有可领取的队伍。'};
  }
  function ugApplyThemeRecord(themeKey,idx,bay){
    const st=ugState(); if(!st)return {ok:false,error:'请先打开一次游戏内的地下通道页面。'};
    let entry=null; try{entry=NS.Underground.logOf(themeKey)?.t?.[Number(idx)];}catch{}
    if(!entry)return {ok:false,error:'找不到这条主题纪录。'};
    const ids=[...new Set((Array.isArray(entry[3])?entry[3]:[]).map((x)=>String(x?.[0])))].filter((u)=>{try{return !!NS.Game.getMon(u)}catch{return false}}).slice(0,3);
    if(ids.length!==3)return {ok:false,error:'这组纪录队伍有成员已不在电脑里，无法套用。'};
    const free=ugBays(st).filter((b)=>!b.slot);
    const target=Number.isInteger(bay)&&free.some((b)=>b.bay===bay)?bay:(free[0]?.bay??null);
    if(target==null)return {ok:false,error:'没有空闲栏位可套用。'};
    const ok=ugApplyCalculationPreset(target,ids,Math.max(1,Number(entry[1])||1));
    return {ok,notice:ok?'已应用该纪录队伍，出发仍由你确认。':'无法应用该纪录队伍。'};
  }
  function pityChance(rate,dry,from,step){return Math.min(1,rate+Math.max(0,dry+2-from)*step);}
  function ugGeodeNext(tier,n){
    const G=NS.Game, U=NS.Underground, C=UGC();
    if(!C||typeof G.fixedRoll!=='function'||typeof U?.gemKinds!=='function')return [];
    const kinds=U.gemKinds()||[], up=C.GEODE_UP||[], from=Math.max(0,Math.floor(+G.S.under?.opened?.[tier]||0));
    const M=NS.Mega, S=C.MEGA_STONES, got=new Set(), out=[];
    const stones=tier===4&&!!S&&!!M?.byKey&&ugMegaOpen()&&!!G.regionDone?.('kalos');
    const kept=G.S.under?.stoneDry;
    let dry=!stones?0:Number.isFinite(kept)?kept:(S.KEYS||[]).some((k)=>M.found(k,false)||M.found(k,true))?0:from;
    const has=(k,shiny)=>got.has(`${k}:${shiny}`)||!!M.found(k,shiny);
    for(let i=0;i<n;i++){
      const roll=(s)=>G.fixedRoll('geode'+tier,from+i,s);
      let q=tier;
      while(q<3&&roll(q)<(+up[q]||0))q++;
      while(q>0&&!kinds[q]?.length)q--;
      if(!kinds[q]?.length)break;
      const g={key:kinds[q][Math.floor(roll(9)*kinds[q].length)],tier:q,stone:null};
      const left=stones?(S.KEYS||[]).filter((k)=>M.byKey[k]&&!(has(k,false)&&has(k,true))):[];
      if(left.length&&roll(20)>=pityChance(S.RATE,dry,S.PITY.FROM,S.PITY.STEP))dry++;
      else if(left.length){
        dry=0;
        const k=left[Math.min(left.length-1,Math.floor(roll(21)*left.length))];
        g.stone={key:k,shiny:has(k,false)?true:has(k,true)?false:roll(22)<M.SHINY_FIRST};
        got.add(`${k}:${g.stone.shiny}`);
      }
      out.push(g);
    }
    return out;
  }
  // ---- 自动挖矿（引擎侧执行，面板关闭后仍可继续） ----
  let mineAuto=(()=>{try{const raw=JSON.parse(localStorage.getItem('pcgMineAuto')||'null');return raw&&typeof raw==='object'?{on:raw.on===true,day:raw.day||null,startedAt:+raw.startedAt||0,sent:+raw.sent||0,collected:+raw.collected||0,status:raw.status||'',fail:0,scope:raw.scope||null}:{on:false,day:null,startedAt:0,sent:0,collected:0,status:'',fail:0,scope:null};}catch{return {on:false,day:null,startedAt:0,sent:0,collected:0,status:'',fail:0,scope:null};}})();
  let mineAutoTimer=null,mineAutoBusy=false,mineDailyHeld=false;
  try{mineAuto.account=JSON.parse(localStorage.getItem('pcgMineAuto')||'null')?.account||'';}catch{}
  let mineAutoResumePending=!!mineAuto.on,mineAutoResumeChecking=false;
  let mineExtSeq=900000;
  function mineExtStorageGet(keys){
    return new Promise(resolve=>{
      let done=false;
      const id=mineExtSeq++;
      const finish=(ok,value)=>{if(done)return;done=true;try{window.removeEventListener('message',onMsg);}catch{}resolve({ok:!!ok,value});};
      const onMsg=(e)=>{try{if(e.origin!==location.origin)return;const d=e.data;if(!d||d.type!=='pcg-ext-response'||d.id!==id)return;finish(d.ok,d.ok?d.value:null);}catch{}};
      try{window.addEventListener('message',onMsg);window.postMessage({type:'pcg-ext-request',id,method:'storage-get',payload:{keys}},location.origin);}catch{finish(false,null);return;}
      setTimeout(()=>finish(false,null),1500);
    });
  }
  function minePlanMode(scope) { return ['ten','free','recommend'].includes(scope?.planMode) ? scope.planMode : scope?.ten === false ? 'free' : 'ten'; }
  function mineAutoAccelerated() { return (window.__pcgUgRuntime?.state().factor || 1) > 1 && window.__pcgUgRuntime?.allowed() === true; }
  function mineScope(scope, previous) {
    const merged={ten:true,scanDepth:400,excludedThemes:[],autoSkip:false,excludedUids:[],legendPriority:false,corePct:100,start150:false,fastMode:false,...previous,...scope};
    if(!scope?.planMode && typeof scope?.ten==='boolean')merged.planMode=scope.ten?'ten':'free';
    merged.planMode=minePlanMode(merged);merged.ten=merged.planMode==='ten';
    merged.noBorrow=typeof scope?.noBorrow==='boolean'?scope.noBorrow:previous?.noBorrow===true;
    return merged;
  }
  const mineAutoState=()=>({on:mineAuto.on,day:mineAuto.day,startedAt:mineAuto.startedAt,sent:mineAuto.sent,collected:mineAuto.collected,status:mineAuto.status,planMode:minePlanMode(mineAuto.scope),noBorrow:mineAuto.scope?.noBorrow===true,runtime:window.__pcgUgRuntime?.state()});
  function mineAutoChoice(st,result,scope) {
    const mode=minePlanMode(scope),bays=ugBays(st),runN=Number.isInteger(st.U.n)&&st.U.n>=0?st.U.n:0;
    if(mode==='ten') {
      const sc=result.plan.schedules?.scenarios?.[result.plan.scenario||0];
      const action=sc?.actions?.find(x=>x?.kind==='send'&&x.runN===runN);
      return action?{action,sc,team:(result.plan.schedules.teams?.[action.teamKey]||[]).map(m=>({...m}))}:null;
    }
    const valid=team=>team?.length===3&&ugStepOk(st,{mons:team})&&!(scope.noBorrow===true&&team.some(m=>m?.lent||NS.FriendLend?.isCopy?.(String(m?.uid))));
    if(mode==='free') {
      const step=ugLive(st,result).steps.find(x=>bays.some(b=>b.bay===x.bay&&!b.slot&&b.next===x.th)&&valid(x.mons));
      if(!step)return null;
      return {action:{kind:'send',bay:step.bay,th:step.th,runN,result:{start:step.start,idle:(step.startOptions||[]).find(o=>o.start===step.start)?.idle},step},sc:{actions:[]},team:step.mons.map(m=>({...m}))};
    }
    for(const bay of bays.filter(b=>!b.slot&&b.next&&ugAllowedTheme(b.next,scope))) {
      const team=result.rows?.find(r=>r.th===bay.next)?.teams?.find(t=>valid(t.mons));
      if(team)return {action:{kind:'send',bay:bay.bay,th:bay.next,runN,result:{start:team.start,idle:team.idle}},sc:{actions:[]},team:team.mons.map(m=>({...m}))};
    }
    return null;
  }
  function mineAutoPersist(){try{localStorage.setItem('pcgMineAuto',JSON.stringify({on:mineAuto.on,account:mineAuto.account,day:mineAuto.day,startedAt:mineAuto.startedAt,sent:mineAuto.sent,collected:mineAuto.collected,status:mineAuto.status,scope:mineAuto.scope}))}catch{}}
  function mineAutoSetTimer(on){
    if(!on){clearTimeout(mineAutoTimer);mineAutoTimer=null;return;}
    if(mineAutoTimer)return;
    const now=NS?.Game?.time?.(),factor=window.__pcgUgRuntime?.state().factor||1;
    const waits=(NS?.Game?.S?.under?.slots||[]).map(s=>(s.end-now)/factor).filter(n=>n>0&&Number.isFinite(n));
    const delay=Math.max(100,Math.min(800,...waits));
    mineAutoTimer=setTimeout(async()=>{mineAutoTimer=null;try{await mineAutoTick();}finally{if(mineAuto.on)mineAutoSetTimer(true);}},delay);
  }
  function mineDailyActive(){
    try{const at=Number(localStorage.getItem('ccDailyActive')||0);return at>0&&Date.now()-at<120000;}catch{return false;}
  }
  function mineAutoStart(scope){
    const st=ugState(); if(!st)return {ok:false,error:'请先打开一次游戏内的地下通道页面。'};
    if(scope&&typeof scope==='object')mineAuto.scope=mineScope(scope,mineAuto.scope);
    if(!mineAuto.scope)mineAuto.scope={ten:true,scanDepth:400,excludedThemes:[],autoSkip:false,excludedUids:[],legendPriority:false,corePct:100,start150:false,fastMode:false};
    mineAuto.scope=mineScope(mineAuto.scope,mineAuto.scope);
    if(mineAuto.on)return {ok:true,auto:mineAutoState()};
    if(st.left<=0&&!st.slots.length&&!window.__pcgUgRuntime?.rolling()){mineAuto.status='今日挖矿已完成';return {ok:false,error:mineAuto.status,auto:mineAutoState()};}
    if(NS?.TabLock?.mine?.()===false){mineAuto.status='当前标签不是主存档页';return {ok:false,error:mineAuto.status,auto:mineAutoState()};}
    const excludedAuto=new Set((Array.isArray(mineAuto.scope.excludedUids)?mineAuto.scope.excludedUids:[]).map(String));
    if(!mineDailyActive()&&ugPool(st,mineAuto.scope).filter((p)=>!excludedAuto.has(String(p.mon.uid))).length<3){mineAuto.status='目前凑不出三只可出发的宝可梦';return {ok:false,error:mineAuto.status,auto:mineAutoState()};}
    if(!window.__pcgUgRuntime?.begin('mine-engine'))return {ok:false,error:window.__pcgUgRuntime?.claimBlocked?.('mine-engine') || '地下控制器尚未加载，请刷新游戏'};
    mineAuto.account=trainerKey();
    mineAuto={...mineAuto,on:true,day:st.day,startedAt:Date.now(),sent:0,collected:0,status:'自动挖矿中',fail:0};
    mineAutoResumePending=false;
    mineAutoResumeChecking=false;
    mineAutoPersist(); mineAutoSetTimer(true); setTimeout(()=>{void mineAutoTick();},200);
    return {ok:true,auto:mineAutoState()};
  }
  function mineAutoStop(msg){mineAuto.on=false;mineAuto.status=msg||'已停止自动挖矿';window.__pcgUgRuntime?.release('mine-engine');mineAutoSetTimer(false);mineAutoPersist();return {ok:true,auto:mineAutoState()};}
  document.addEventListener('pcg-ug-plan-invalid',(event)=>{
    // 加速下归队/次数重置只改变可用资源，保留其余尚可执行的计划。
    if(mineAutoAccelerated()&&['return','count'].includes(event.detail?.reason))return;
    ugResults.ten=ugResults.plan=ugResults.recommend=null;
    if(ugJob&&!['return','count'].includes(event.detail?.reason))ugJob.stop=true;
  });
  document.addEventListener('pcg-ug-account-change',()=>{if(mineAuto.on)mineAutoStop('存档已更换，已停止自动挖矿');});
  document.addEventListener('pcg-stop-all',()=>{mineAutoStop('已全任务中止');});
  function mineAutoConfirmModals(){
    try{
      for(const modal of document.querySelectorAll('#modal-root .modal')){
        const btn=modal.querySelector('.modal-actions button.primary');
        if(!btn||btn.disabled)continue;
        const text=modal.textContent||'', label=btn.textContent||'';
        if(/正在战斗中|combat en ce moment|combattent en ce moment/i.test(text)||/仍然派出|Envoyer quand même/i.test(label))btn.click();
      }
      // 地下领回结算弹窗：点完领回会出现「太棒了 / Super !」确认按钮，点掉才能继续派遣下一队
      const paid=document.querySelector('#ug-root [data-ug-paid], #modal-root [data-ug-paid], .ug-rc [data-ug-paid]');
      if(paid&&!paid.disabled)paid.click();
    }catch{}
  }
  function mineAutoRefreshGame(){
    try{if(document.querySelector('#ug-root'))NS.App?.refresh?.();else NS.App?.refreshHeader?.();}catch{}
  }
  async function mineAutoTick(){
    if(!mineAuto.on||mineAutoBusy)return;
    if(!window.__pcgUgRuntime?.claim('mine-engine')){
      mineAuto.status=window.__pcgUgRuntime?.claimBlocked?.('mine-engine') || '等待地下控制器加载';mineAutoPersist();return;
    }
    if(!mineAuto.on){window.__pcgUgRuntime?.release('mine-engine');return;}
    if(mineAuto.account&&mineAuto.account!==trainerKey()){mineAutoStop('存档已更换，已停止自动挖矿');return;}
    mineAuto.account=trainerKey();
    window.__pcgUgRuntime.tick();
    if(mineAutoResumePending){
      if(mineAutoResumeChecking)return;
      mineAutoResumeChecking=true;
      let pref=null;
      for(let i=0;i<3;i++){
        const res=await mineExtStorageGet(['spiderRefreshResume']);
        if(res.ok){pref=!!(res.value&&res.value.spiderRefreshResume===true);break;}
        await new Promise((r)=>setTimeout(r,300));
      }
      mineAutoResumeChecking=false;
      mineAutoResumePending=false;
      if(pref===false){mineAutoStop('自动挖矿已停止：浏览器刷新后自动继续未开启');return;}
    }
    if(!mineAuto.on)return;
    if(mineAuto.account!==trainerKey()){mineAutoStop('存档已更换，已停止自动挖矿');return;}
    const st0=ugState(); if(!st0)return;
    // 页面刷新后先恢复训练家与本地保存的十次排班，避免首次自动计算出的方案随后被面板的首次快照覆盖
    try{if(nativeReady())selectOwner();}catch{}
    mineAutoConfirmModals();
    if(NS?.TabLock?.mine?.()===false){mineAutoStop('自动挖矿已停止：当前标签不是主存档页');return;}
    if(mineAuto.day&&mineAuto.day!==st0.day){mineAutoStop('自动挖矿已停止：日期已变化');return;}
    mineAutoBusy=true;
    try{
      const U=NS?.Underground,G=NS?.Game;
      if(!U||typeof U.collect!=='function'||typeof U.send!=='function')return;
      let st=st0,got=0;
      for(const b of ugBays(st).filter((x)=>x.slot&&x.prog?.done).sort((a,b)=>(+a.slot.end||0)-(+b.slot.end||0))){
        const id=b.slot.id;let result;try{result=U.collect(id);}catch{}
        const after=ugState(); if(after&&!after.slots.some((s)=>s.id===id)){if(result)window.__pcgUgRuntime?.onReturn(after.U,b.slot);got++;mineAuto.collected=(mineAuto.collected||0)+1;}
      }
      if(got){try{G.save?.()}catch{}; try{ugBanSync();}catch{}; mineAutoRefreshGame(); mineAuto.status=`已自动领取 ${got} 支队伍`; mineAuto.fail=0; mineAutoPersist(); if(!mineAutoAccelerated())return;}
      const accelerated=mineAutoAccelerated(),dispatchAccount=mineAuto.account,roundSave=G.S;
      const dispatchLimit=accelerated?ugBays(st0).length:1,dispatchAt=Date.now();
      for(let dispatched=0;dispatched<dispatchLimit;dispatched++){
      if(!mineAuto.on)return;
      if(G.S!==roundSave||dispatchAccount!==trainerKey()){mineAutoStop('存档已更换，已停止自动挖矿');return;}
      if(dispatched>0&&(!mineAutoAccelerated()||Date.now()-dispatchAt>=1000))return;
      if(NS?.TabLock?.mine?.()===false)return;
      st=ugState(); if(!st)return;
      if(st.day!==mineAuto.day){mineAutoStop('自动挖矿已停止：日期已变化');return;}
      if(window.__pcgUgRuntime?.capped()){if(!st.slots.length)mineAutoStop('已达到本轮趟数上限');else mineAuto.status='已达到趟数上限，等待领取';return;}
      if(st.left<=0&&!st.slots.length){mineAutoStop('今日挖矿已完成');return;}
      if(st.left<=0){if(mineAuto.status!=='今日次数已派完，等待领取…'){mineAuto.status='今日次数已派完，等待领取…';mineAutoPersist();}return;}
      // 日常共用同一批精灵：允许矿队归来领取，但整段日常期间不再占用新队员。
      if(mineDailyActive()){
        mineDailyHeld=true;
        if(mineAuto.status!=='等待一键日常结束，暂停新派遣'){mineAuto.status='等待一键日常结束，暂停新派遣';mineAutoPersist();}
        return;
      }
      if(mineDailyHeld){mineDailyHeld=false;ugResults.ten=ugResults.plan=ugResults.recommend=null;}
      const scope=mineAuto.scope;
      const mode=minePlanMode(scope),resultKey=mode==='ten'?'ten':mode==='free'?'plan':'recommend';
      const replan=()=>startSearch(mode==='recommend'?'recommend':'plan',scope,mode==='ten');
      const baysNow=ugBays(st);
      if(!baysNow.some((b)=>!b.slot)){if(!mineAuto.status){mineAuto.status='自动挖矿中';mineAutoPersist();}return;}
      if(ugJob){if(mineAuto.status!=='正在计算/重算排班…'){mineAuto.status='正在计算/重算排班…';mineAutoPersist();}return;}
      const n0=Number.isInteger(st.U.n)&&st.U.n>=0?st.U.n:0;
      const result=ugResults[resultKey];
      // 剩余次数用不完但已凑不齐三人组：还有队伍在外就等领取完再停，不触发无意义的计算/重排
      const stopIfNoPool=()=>{
        const excluded=new Set((Array.isArray(scope?.excludedUids)?scope.excludedUids:[]).map(String));
        if(ugPool(st,scope).filter((p)=>!excluded.has(String(p.mon.uid))).length>=3)return false;
        if(st.slots.length){if(!mineAuto.status){mineAuto.status='自动挖矿中';mineAutoPersist();}return true;}
        mineAutoStop('自动挖矿已停止：目前凑不出三只可出发的宝可梦');return true;
      };
      const planOk=result&&result.day===st.day&&!result.partial&&ugMatches(result,scope)&&
        (mode==='recommend'?Array.isArray(result.rows):!!result.plan&&!!result.plan.ten===(mode==='ten'));
      if(!planOk){
        if(stopIfNoPool())return;
        mineAuto.fail=(mineAuto.fail||0)+1;
        if(mineAuto.fail>=3){mineAutoStop('自动挖矿已停止：排班已失效');return;}
        mineAuto.status='正在计算/重算排班…'; mineAutoPersist();
        replan();
        return;
      }
      const choice=mineAutoChoice(st,result,scope);
      if(!choice){
        if(stopIfNoPool())return;
        if(mode!=='ten'&&st.slots.length&&!accelerated){mineAuto.status='等待矿队归来后继续排班';mineAutoPersist();return;}
        mineAuto.fail++;if(mineAuto.fail>=3){mineAutoStop('自动挖矿已停止：排班已失效');return;}replan();return;
      }
      const {action,sc}=choice;
      const bay=baysNow.find((b)=>b.bay===action.bay);
      let team=choice.team;
      let uids=team.map((m)=>m&&m.uid).filter((u)=>u!=null);
      const start=Math.max(1,Number(action.result?.start)||1);
      let usedBackup=false;
      // 方案时间线里这趟可能本就排在该栏位归来之后（多栏位时选择等它）：栏位还在探险就等待领取，不算失败、不重排
      if(bay&&bay.slot){if(!mineAuto.status){mineAuto.status='自动挖矿中';mineAutoPersist();}return;}
      if(!bay||!ugStarts(st).includes(start)){
        mineAuto.fail++;if(mineAuto.fail>=3){mineAutoStop('自动挖矿已停止：排班已失效');return;}replan();return;
      }
      // 借出的队员出发前复核：好友撤下或属性变了优先换备用队，没有备用队就重排
      if(scope.noBorrow !== true && team.some((m)=>m&&m.lent)){
        await ugLentRefresh();
        if(!mineAuto.on||mineDailyActive())return;
        const offers=new Map(ugLentPool().map((m)=>[String(m.uid),m]));
        const lentOk=team.every((m)=>{
          if(!m||!m.lent)return true;
          const now=offers.get(String(m.uid));
          if(!now||!now.lent)return false;
          return ugLentStamp({uid:m.uid,id:m.id,level:m.level,rank:m.rank||0,shiny:m.shiny})===ugLentStamp(now);
        });
        if(!lentOk){
          const later=new Set((sc.actions||[]).filter((a)=>a.kind==='send'&&a.runN>n0).flatMap((a)=>String(a.teamKey||'').split('|')).map(String));
          const backup=(result.candidates?.get?.(n0)||[]).find((c)=>{
            if(!Array.isArray(c.mons)||c.mons.length!==3)return false;
            if(c.mons.some((m)=>m.lent||later.has(String(m.uid))))return false;
            return new Set(c.mons.map((m)=>String(m.uid))).size===3&&ugStepOk(st,{mons:c.mons});
          });
          if(!backup){
            mineAuto.status='借出的队员已变化，正在重排…';mineAutoPersist();
            replan();return;
          }
          team=backup.mons.map((m)=>({...m}));uids=team.map((m)=>m.uid);usedBackup=true;
          mineAuto.status=`借出的队员已变化，已改用备用队 #${n0}`;mineAutoPersist();
        }
      }
      const teamOk=team.length===3&&new Set(uids.map(String)).size===3&&ugStepOk(st,{mons:team}) &&
        !(mineAuto.scope?.noBorrow === true && team.some(m=>m?.lent || NS.FriendLend?.isCopy?.(String(m?.uid))));
      if(!teamOk){
        mineAuto.fail++;if(mineAuto.fail>=3){mineAutoStop('自动挖矿已停止：排班已失效');return;}replan();return;
      }
      let actualTheme=bay.next||null;
      if(!actualTheme){try{actualTheme=U.theme?.(action.bay)?.key||null;}catch{}}
      if(actualTheme&&actualTheme!==action.th){
        mineAuto.fail++;if(mineAuto.fail>=3){mineAutoStop('自动挖矿已停止：矿道变化');return;}replan();return;
      }
      if(mineAuto.scope?.noBorrow !== true)try{const lent=ugLentPool();for(const u of uids){const m=lent.find((x)=>String(x.uid)===String(u));if(m){const c=G.S.fl?.copies||{};G.S.fl=G.S.fl||{};G.S.fl.copies=c;c[String(u)]=m;}}}catch{}
      if(!mineAuto.on||mineDailyActive())return;
      if(mineAuto.scope!==scope)return;
      if(!window.__pcgUgRuntime?.prepareSend('mine-engine'))return;
      if(mineAuto.scope?.noBorrow === true && team.some(m=>m?.lent || NS.FriendLend?.isCopy?.(String(m?.uid))))return;
      const dispatchSave=G.S;
      if(!mineAuto.on||mineAuto.account!==trainerKey())return;
      ugBanOn(action.bay, action.runN, uids, usedBackup ? null : (action.result?.idle || null));
      let sent=null; try{const sendP=U.send(uids,action.bay,start); setTimeout(mineAutoConfirmModals,120); sent=await sendP;}catch(e){sent={error:String(e?.message||e)};}
      if(!sent||sent.error)ugBanOff((trip)=>trip.bay===action.bay&&!trip.sent);
      if(!mineAuto.on)return;
      if(G.S!==dispatchSave||mineAuto.account!==trainerKey()){mineAutoStop('存档已更换，已停止自动挖矿');return;}
      if(!sent||sent.error){
        mineAuto.fail++; const msg=String(sent?.error||'出发失败');
        if(mineAuto.fail>=5){mineAutoStop('自动挖矿已停止：'+msg);return;}
        mineAuto.status='出发失败：'+msg; mineAutoPersist(); return;
      }
      try{G.save?.()}catch{}; mineAutoRefreshGame();
      mineAuto.sent=(mineAuto.sent||0)+1; mineAuto.fail=0;
      window.__pcgUgRuntime?.sent();
      if(mode==='free') {
        result.plan.steps=result.plan.steps.filter(step=>step!==action.step);
        if(ugResults[resultKey]===result&&mineAuto.scope===scope)ugSavePlan(owner,result);
      }
      if(!accelerated&&(mode==='recommend'||window.__pcgUgRuntime?.rolling()))ugResults[resultKey]=null;
      mineAuto.status=`已派出 #${n0} 到栏位 ${action.bay+1}`; mineAutoPersist();
      }
    }catch(e){
      mineAuto.fail=(mineAuto.fail||0)+1;
      if(mineAuto.fail>=5)mineAutoStop('自动挖矿已停止：'+String(e?.message||e));
      else{mineAuto.status='出发失败：'+String(e?.message||e);mineAutoPersist();}
    }finally{mineAutoBusy=false;}
  }
  try{if(mineAuto.on)mineAutoSetTimer(true);}catch{}
  // ---- 迁移自工具箱的公共小功能：拆超级石 / 存档备份恢复 / 弹珠台预测 ----
  const PCG_RESTORE_BACKUP_KEY='gachamon-save-v1.before-restore';
  const PCG_WHY_ZH={
    "Cette Méga n'a pas de Méga-Gemme à reprendre.":'没有可返还的超级石（不是用超级石 Mega 进化的）',
    'Il est à la Pension.':'它在寄养所，先取回后再拆',
    'Il est en expédition au Souterrain.':'它正在地下远征，等它回来后再拆',
    'Il est dans un échange en cours.':'它正在交易中，交易结束后再拆',
  };
  const pcgWhyZh=(why)=>{const raw=String(why||'').trim();return PCG_WHY_ZH[raw]||raw;};
  const pcgItemName=(id)=>{try{return NS._t?.(NS.ITEM_NAMES?.[id]||id)||id}catch{return id}};
  const pcgItemIcon=(id)=>{
    try{const src=NS.UI?.itemSrc?.(id);if(src)return new URL(src,location.origin).href;}catch{}
    try{return new URL(`assets/items/${id}.png`,location.origin).href}catch{return '';}
  };
  function ugSplitInfo(){
    let loaded=false,apiOk=false,hasUnwhy=false;
    try{
      loaded=!!(NS&&NS.Game&&NS.Game.S&&NS.Mega&&NS.Mega.byMega);
      apiOk=loaded&&typeof NS.Mega.unmega==='function';
      hasUnwhy=loaded&&typeof NS.Mega.unwhy==='function';
    }catch{}
    const items=[];
    if(loaded&&apiOk){
      try{
        for(const mon of NS.Game.S.mons||[]){
          if(!mon||mon.id==null)continue;
          const gem=NS.Mega.byMega[mon.id];
          if(!gem)continue;
          let name='#'+mon.id,baseId=null,baseName='';
          try{name=NS.Game.DEX?.[mon.id]?.name||name;}catch{}
          try{baseId=NS.FORMS?.baseOf?.(mon.id)||null;}catch{}
          if(baseId){try{baseName=NS.Game.DEX?.[baseId]?.name||('#'+baseId);}catch{baseName='#'+baseId;}}
          let why='';
          if(hasUnwhy){try{why=pcgWhyZh(NS.Mega.unwhy(mon));}catch{}}
          items.push({uid:String(mon.uid),id:Number(mon.id)||0,name,shiny:!!mon.shiny,level:mon.level==null?null:Number(mon.level),rank:Number(mon.rank)||0,
            baseId:baseId?Number(baseId):null,baseName,gemName:String(gem.z||gem.k||'超级石'),why});
        }
      }catch{}
    }
    let cloudLinked=false;
    try{cloudLinked=!!(NS.Cloud&&(NS.Cloud.user||NS.Cloud.linked?.()));}catch{}
    return {ok:true,loaded,apiOk,hasUnwhy,items,cloudLinked};
  }
  function ugSplitUnmega(options){
    if(typeof NS.Mega?.unmega!=='function')return {ok:false,error:'游戏版本已变化：未找到拆超级石接口（NS.Mega.unmega），请等待插件更新。'};
    const uid=String(options?.uid??'');
    let mon=null,baseId=null,name='';
    try{mon=(NS.Game.S.mons||[]).find((m)=>String(m&&m.uid)===uid);}catch{}
    if(!mon)return {ok:false,error:'找不到这只宝可梦，请刷新面板。'};
    try{name=NS.Game.DEX?.[mon.id]?.name||('#'+mon.id);}catch{name='#'+mon.id;}
    try{baseId=NS.FORMS?.baseOf?.(mon.id)||null;}catch{}
    try{
      const res=NS.Mega.unmega(mon.uid);
      if(res&&res.to!=null){
        try{NS.Game?.save?.();}catch{}
        try{NS.App?.refresh?.();}catch{}
        const baseName=baseId?(NS.Game.DEX?.[baseId]?.name||('#'+baseId)):'普通形态';
        return {ok:true,notice:`已拆下 ${name}，变回「${baseName}」，超级石已返还到「收藏 › 超级石」。`};
      }
      let why='无法拆下（未知原因）';
      try{if(typeof NS.Mega.unwhy==='function'){const r=NS.Mega.unwhy(mon);if(typeof r==='string'&&r)why=pcgWhyZh(r);}}catch{}
      return {ok:false,error:why};
    }catch(e){return {ok:false,error:'还原出错：'+String(e?.message||e)};}
  }
  function ugSaveBackup(){
    try{NS.Game?.save?.();}catch{}
    let raw=null;try{raw=localStorage.getItem('gachamon-save-v1');}catch{}
    if(!raw)return {ok:false,error:'没有找到本地存档（gachamon-save-v1）。请先进入游戏，让存档写入本地。'};
    let cloudLinked=false;
    try{cloudLinked=!!(NS.Cloud&&(NS.Cloud.user||NS.Cloud.linked?.()));}catch{}
    return {ok:true,raw,cloudLinked};
  }
  function ugSaveRestore(options){
    const text=String(options?.text||'').replace(/^\uFEFF/,'');
    if(!text.trim())return {ok:false,error:'文件内容为空'};
    let obj=null;try{obj=JSON.parse(text);}catch{return {ok:false,error:'文件不是有效的 JSON'};}
    if(!obj||typeof obj!=='object'||Array.isArray(obj)||!Array.isArray(obj.mons))return {ok:false,error:'文件不是有效的 PokeCatch 存档（缺少 mons 列表）'};
    try{const prev=localStorage.getItem('gachamon-save-v1');if(prev)localStorage.setItem(PCG_RESTORE_BACKUP_KEY,prev);}catch{}
    try{localStorage.setItem('gachamon-save-v1',text);}catch(e){return {ok:false,error:'写入本地存档失败：'+String(e?.message||e)};}
    try{NS.Game?.stopSaving?.();NS.Game?.holdSave?.(true);}catch{}
    setTimeout(()=>{try{location.reload();}catch{}},120);
    return {ok:true,notice:'已恢复存档，页面即将刷新…'};
  }
  const UG_PACHI_BOX=[
    [['exp-candy-s',19],['berry-oran',17],['berry-pecha',9],['cheri-berry',8.5]],
    [['exp-candy-m',10],['pinap-berry',5],['lansat-berry',5],['berry-sitrus',5]],
    [['stone',4],['golden-razz-berry',3],['nanab-berry',3],['enigma-berry',3],['rowap-berry',3]],
    [['rare-candy',1],['exp-candy-xl',0.5],['starf-berry',1.5],['belue-berry',2.5]],
  ];
  const UG_PACHI_TOP=new Set(UG_PACHI_BOX[3].map(([k])=>k));
  let ugPachiScan=null;
  function ugPachiForecast(){
    const G=NS.Game,C=NS.CONFIG;
    let boxes=0;try{boxes=Math.max(0,Math.floor(+G.S.casino?.n?.mys||0));}catch{}
    let stones=[];try{stones=(G.shopStones()||[]).filter((id)=>typeof id==='string');}catch{}
    const candies=Object.keys(C?.EXP_CANDIES||{});
    const candy=(k)=>{let c=candies.indexOf(k);if(c<0)return k;try{while(c>0&&!G.shopUnlocked({id:candies[c]}))c--;}catch{}return candies[c];};
    const pick=(u)=>{let z=u*100;for(const tier of UG_PACHI_BOX)for(const [k,w] of tier)if((z-=w)<0)return k;return 'exp-candy-s';};
    const sig=`${trainerKey()}|${boxes}|${stones.join()}|${candies.map(candy).join()}`;
    if(ugPachiScan?.sig!==sig){
      const next=[],top=[];
      for(let i=0;i<400&&(i<30||top.length<8);i++){
        const n=boxes+i,k=pick(G.fixedRoll('mys',n));
        const id=k==='stone'?(stones.length?stones[Math.floor(G.fixedRoll('mys',n,1)*stones.length)]??null:null):candy(k);
        const box={at:i+1,id,stone:k==='stone',top:UG_PACHI_TOP.has(id)};
        if(i<30)next.push(box);
        if(box.top&&top.length<8)top.push(box);
      }
      ugPachiScan={sig,boxes,next,top};
    }
    const info=(id)=>{if(id==null)return {id:null,name:'进化石',icon:''};return {id,name:pcgItemName(id),icon:pcgItemIcon(id)};};
    let wonRaw={};try{wonRaw=G.S.casino?.n?.items||{};}catch{}
    const tierOf=new Map(UG_PACHI_BOX.flatMap((tier,i)=>tier.map(([k])=>[k,i])));
    const tier=(id)=>tierOf.get(id)??(/-stone$/.test(id)?tierOf.get('stone'):/^exp-candy-/.test(id)?1:-1);
    const won=Object.entries(wonRaw).filter(([id,n])=>id&&+n>0)
      .sort(([a,x],[b,y])=>tier(b)-tier(a)||y-x).map(([id,n])=>({...info(id),n:+n||0}));
    return {ok:true,boxes,won,next:ugPachiScan.next.map((b)=>({...b,...info(b.id)})),top:ugPachiScan.top.map((b)=>({...b,...info(b.id)}))};
  }
  function snapshot(day,scope){
    if(!ugOpen())return {error:'地下通道尚未开放，需要先取得'+(UGC()?.OPEN_BADGE||'对应')+'徽章。'};
    const st=ugState();
    if(!st)return {error:'请先打开一次游戏内的地下通道页面。'};
    const start150Locked=scope.start150&&!ugStarts(st).includes(UG_FIXED_START);
    const saved=scope.ten?ugResults.ten:ugResults.plan;
    const best=!start150Locked&&ugMatches(saved,scope)?saved:null;
    const job=ugJob && !!ugJob.ten===scope.ten ? ugJob : null;
    const otherPlanRunning=!!ugJob&&!job;
    const recommendations=!start150Locked&&ugMatches(ugResults.recommend,scope)?ugResults.recommend:null;
    const bays=ugBays(st),live=ugLive(st,best),go=ugGoNow(st,bays,live),now=NS.Game.time();
    const summaries=bays.map(({bay,slot,prog,next})=>({
      bay,theme:labelTheme(slot?.theme||next),themeKey:slot?.theme||next||'',next:slot?labelTheme(next):null,nextKey:next||'',
      free:!slot||!!prog?.done,
      status:!slot?'空闲':prog?.done?'已归来':'探险中',
      floor:slot?prog?.floor??0:null,endFloor:slot?.res?.floors??null,mins:slot&&!prog?.done?Math.max(0,Math.ceil((slot.end-now)/60000)):null,
      end:slot&&!prog?.done&&Number.isFinite(+slot.end)?+slot.end:null
    }));
    const planTen=best?.day===st.day&&best?.plan?.ten===true;
    const planSteps=planTen?best.plan.steps:live.steps;
    const plans=planSteps.map(step=>{
      const bay=bays.find(b=>b.bay===step.bay),occupied=!!bay?.slot&&(best?.plan?.ten||!bay.prog?.done);
      const held=!!step.mons&&Number.isInteger(step.bay)&&ugHolds(step);
      const current=Number.isInteger(step.runN)&&step.runN===(st.U.n||0);
      const verify=current&&planTen&&bays.some(b=>!b.slot&&b.next&&ugAllowedTheme(b.next,scope));
      return {bay:step.bay,theme:labelTheme(step.th),themeKey:step.th,ready:go.includes(step),occupied,start:step.start,depth:step.floors,
        runN:step.runN,tripNum:step.tripNum,verified:step.verified,current,verify,spent:planTen&&step.runN<(st.U.n||0),
        team:safeTeam(step.mons),samples:step.at,geodes:step.mons?expectedGeodes(step):[],
        startOptions:step.startOptions||[],
        applied:held&&ugFromOf(st,step.bay)===step.start,floorPending:ugFromWant.has(step.bay)};
    });
    const teams=(recommendations?.rows||[]).map(row=>({theme:labelTheme(row.th),themeKey:row.th,types:ugTheme(row.th)?.types||[],
      assigned:bays.filter(b=>b.next===row.th).map(b=>b.bay),groups:row.teams.map(team=>({start:team.start,depth:team.floors,
        samples:team.at,team:safeTeam(team.mons),geodes:expectedGeodes(team)}))}));
    const fossils=fossilShiny(st);
    if(fossils)fossils.groups=fossils.groups.map(g=>({...g,regs:g.regs.map(r=>({kanto:'关都',johto:'城都',hoenn:'丰缘',sinnoh:'神奥',unova:'合众',kalos:'卡洛斯'})[r]||r)}));
    const {active,log}=mineReports(bays,day);
    const availPool=mineAvailableMons(st,scope);
    const usedUids=Object.keys(st.used||{}).filter(u=>st.used[u]);
    const xray=ugXray10(st,scope.scanDepth);
    const reserveInfo=best?.plan?.reserveInfo||null;
    const autoSkippedDeep=best?.plan?.autoSkippedDeep||[];
    const laterPlans=(best&&best.day===st.day&&Array.isArray(best.plan?.later)?best.plan.later:[]).map(h=>({
      seed:h.seed,round:h.round,bay:h.bay,odds:h.odds,start:h.start,floors:h.floors,team:safeTeam(h.mons||[]),themeKey:h.odds?.[0]?.[0]||''
    }));
    const themesInfo=(UGC().THEMES||[]).map((x)=>({key:x.key,name:labelTheme(x.key),types:x.types||[]}));
    const themeRecords=[];
    try{
      for(const th of UGC().THEMES||[]){
        const lg=NS.Underground.logOf(th.key);
        if(!lg||!lg.n||!Array.isArray(lg.t)||!lg.t.length)continue;
        themeRecords.push({themeKey:th.key,theme:labelTheme(th.key),n:lg.n,entries:lg.t.map((e)=>({
          floor:Math.max(0,Number(e?.[0])||0),from:Math.max(1,Number(e?.[1])||1),at:Number(e?.[2])||0,
          team:(Array.isArray(e?.[3])?e[3]:[]).map((x)=>({uid:String(x?.[0]??''),id:+x?.[1]||0,shiny:!!x?.[2],name:NS.Game.DEX?.[x?.[1]]?.name||('#'+(+x?.[1]||0)),lent:!!NS.FriendLend?.isCopy?.(String(x?.[0]??''))})),
        }))});
      }
    }catch{}
    const logDays=ugLogDays(owner).map((g)=>({d:g.d,runs:g.runs.map((x)=>({theme:labelTheme(x.th),themeKey:x.th,from:x.from,at:x.at,depth:x.floors,team:safeTeam(x.mons),geodes:x.g}))}));
    let geodeNextData=[];
    try{geodeNextData=UG_GEODES.map((_,tier)=>tier===4&&!ugMegaOpen()?[]:ugGeodeNext(tier,8));}catch{}
    const scoreCfgNow=ugScoreCfg();
    return {day:st.day,left:st.left,perDay:st.perDay,best:st.best,top:st.top,deepest:st.deepest,miles:st.miles||{},rulesSig:ugRulesSig(),now:NS.Game.time(),bays:summaries,plans,laterPlans,currentRunN:st.U.n||0,unplanned:live.more,teams,active,fossils,log,logDays,themeRecords,geodeNext:geodeNextData,auto:mineAutoState(),scoreCfg:scoreCfgNow,scorePresets:window.PcgMineScore?.PRESETS||null,scoreTierNames:UG_GEODES, themes:themesInfo, milestones:UGC().MILESTONES||[], notice,
      xray,reserveInfo,autoSkippedDeep,planTen,planScenario:planTen?Math.max(0,Number(best?.plan?.scenario)||0):0,schedules:planTen?best.plan.schedules:null,savedPlanAt:best?.restored&&best?.savedAt?best.savedAt:null,
      starts:ugStarts(st),availableMons:availPool,usedUids,
      partial:!!recommendations?.partial,stale:!!best&&(best.day!==st.day||live.since)||!!recommendations&&recommendations.day!==st.day,
      planCalculated:!!best,start150Locked,elapsedMs:!start150Locked&&!!ugCompleted?.scope?.ten===scope.ten&&ugMatches(ugCompleted,scope)?ugCompleted.elapsedMs:null,
      otherPlanRunning,startedAt:job?.startedAt??null,workers:job?.workers??0,runningFast:job?!!job.scope?.fastMode:null,
      progress:job?Math.max(0,Math.min(99,Math.round(100*job.done/Math.max(1,job.total)))):null};
  }
  const manualFromWant = new Map();
  let ugEtaEnabled = false;
  let ugEtaTimer = 0;

  function ugDuration(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const pad = value => String(value).padStart(2, '0');
    return (hours ? hours + ':' + pad(minutes) : pad(minutes)) + ':' + pad(seconds % 60);
  }

  function ugNativeReturnTimes() {
    if (!ugEtaEnabled && !manualFromWant.size) return;
    const root = document.getElementById('ug-root');
    const st = root && ugState();
    if (!st) return;
    const bays = ugBays(st);
    const activeButtons = new Set();
    const runN = Number.isInteger(st.U.n) ? st.U.n : 0;
    const now = NS.Game.time();
    for (const { bay, slot, next } of bays) {
      const pending = manualFromWant.get(bay);
      const currentIds = ugTeamOf(bay);
      const sameTeam = entry => entry.uids.length === currentIds.length &&
        entry.uids.every((uid, index) => uid === currentIds[index]);
      if (pending) {
        if (slot || !sameTeam(pending) || pending.trainer !== trainerKey() ||
            pending.runN !== runN || next !== pending.theme || ugPickFrom(st, bay, pending.start)) manualFromWant.delete(bay);
      }
      if (!ugEtaEnabled || !Number.isFinite(slot?.end)) continue;
      const anchor = root.querySelector('[data-ug-stop="' + bay + '"]')?.closest('.ug-btn');
      if (!anchor) continue;
      activeButtons.add(anchor);
      const remaining = ugDuration(slot.end - now);
      let badge = anchor.previousElementSibling;
      if (!badge?.hasAttribute('data-spider-ug-return')) {
        badge = document.createElement('span');
        badge.setAttribute('data-spider-ug-return', '');
        badge.style.cssText = 'box-sizing:border-box;display:inline-flex;align-items:center;justify-content:space-between;flex:0 1 auto;gap:6px;width:clamp(104px,16vw,164px);min-width:max-content;min-height:clamp(36px,4.4vw,48px);margin-inline:4px;padding:4px clamp(6px,1vw,12px);border:1px solid #6e91a0;border-radius:9px;background:linear-gradient(150deg,#245869,#173746);box-shadow:inset 0 1px #ffffff30,0 2px 4px #16374535;color:#edfafa;line-height:1.1;white-space:nowrap;pointer-events:none';
        const label = document.createElement('span');
        label.textContent = '归来';
        label.style.cssText = 'font:700 clamp(11px,1.22vw,17px)/1 sans-serif;color:#d4eeee';
        const time = document.createElement('time');
        time.style.cssText = 'font:800 clamp(16px,1.8vw,26px)/1 sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.015em';
        badge.append(label, time);
        anchor.before(badge);
      }
      const time = badge.lastElementChild;
      if (time.textContent !== remaining) time.textContent = remaining;
    }
    for (const badge of root.querySelectorAll('[data-spider-ug-return]')) {
      if (!activeButtons.has(badge.nextElementSibling)) badge.remove();
    }
  }

  function setUgReturnTime(enabled) {
    ugEtaEnabled = enabled;
    if (enabled) {
      if (!ugEtaTimer) ugEtaTimer = setInterval(() => { try { ugNativeReturnTimes(); } catch {} }, 1000);
      ugNativeReturnTimes();
    } else {
      clearInterval(ugEtaTimer);
      ugEtaTimer = 0;
      document.querySelectorAll('[data-spider-ug-return]').forEach(badge => badge.remove());
    }
  }

  setInterval(() => {
    if (!ugEtaEnabled && manualFromWant.size) {
      try { ugNativeReturnTimes(); } catch {}
    }
  }, 1500);

  function todayRaidShinies(){
    const raids=NS.Raids;
    if(!raids?.ready())return {error:'等待读取游戏的每日团体战名单'};
    const day=raids.dateKey();
    const mons=raids.REGIONS().flatMap(({key})=>{
      const boss=raids.bossOn(key,day);
      if(!boss)return [];
      const name=monInfo({id:raids.formOf(boss,key,day)}).name;
      return [{key,name}];
    });
    return {day,mons};
  }
  const MINE_RESUME_PREFIX='spider-mine-resume:';
  function rememberMine(kind,plan){
    try{
      const key=MINE_RESUME_PREFIX+kind;
      if(plan)sessionStorage.setItem(key,JSON.stringify({plan,account:trainerKey(),savedAt:Date.now()}));
      else sessionStorage.removeItem(key);
      return true;
    }catch{return false;}
  }
  function readMineResume(kind){
    try{return JSON.parse(sessionStorage.getItem(MINE_RESUME_PREFIX+kind));}
    catch{return null;}
  }
  let mineResumeTimer=null;
  function restoreMineTasks(enabled){
    clearTimeout(mineResumeTimer);
    const definitions=[
      ['blocks',()=>!!colorFeedJob,plan=>feedColorToMax(plan)],
      ['candy',()=>candyFeedBusy,plan=>candyFeed(plan,true)],
      ['mine',()=>!!ugJob,plan=>startSearch(plan.mode,plan.scope,plan.ten,plan.recheck)]
    ];
    if(!enabled)return;
    const pending=definitions.filter(([kind])=>readMineResume(kind));
    if(!pending.length)return;
    if(!nativeReady()||NS.TabLock?.mine?.()===false||NS.CatchUp?.held){
      mineResumeTimer=setTimeout(()=>restoreMineTasks(true),1200);
      return;
    }
    for(const [kind,busy,start] of pending){
      const record=readMineResume(kind);
      if(!record||busy())continue;
      rememberMine(kind,null);
      if(record.account===trainerKey())void start(record.plan).catch(()=>{});
    }
  }
  let colorFeedJob=null;

  function colorFeedState({uid,stat}) {
    const game=NS.Game,model=pokeblockModel;
    const mon=typeof uid==='string'&&uid ? game.getMon?.(uid) : null;
    if(!mon)return {error:'所选宝可梦当前不可用。'};
    if(!model.ORDER.includes(stat))return {error:'请选择要提升的属性。'};
    const plan=model.planFeed(mon.taste,stat);
    const {block,item}=model.META[stat];
    const stock=Math.max(0,Number(game.itemCount?.(item))||0);
    const warnings={'none':'这只宝可梦尚未开启口味。','hate':'这只宝可梦讨厌这个口味。'};
    const changesOther=model.ORDER.some(key=>key!==stat&&Number(mon.taste?.up?.[key])>0);
    const error=warnings[plan.no]||(game.tastesOpen?.()===false?'当前还没解锁宝可方块喂养。':'');
    return {plan:{
      block,stock,steps:plan.steps,pct:plan.startPct,changesOther,error
    }};
  }

  async function feedColorToMax({uid,stat}={}) {
    const game=NS.Game,model=pokeblockModel;
    const result={used:0};
    if(colorFeedJob)return {...result,error:'已有一项方块喂养正在进行。'};
    if(!model.ORDER.includes(stat))return {...result,error:'请选择要提升的属性。'};
    if(typeof game.feedTaste!=='function'||typeof game.itemCount!=='function'){
      return {...result,error:'游戏喂养接口暂不可用，请刷新游戏。'};
    }
    if(typeof uid!=='string'||!uid||!game.getMon?.(uid)){
      return {...result,error:'所选宝可梦当前不可用，请重新选择。'};
    }
    const {item}=model.META[stat];
    if(NS.TASTES?.ITEM?.[stat]!==item){
      return {...result,error:'游戏的彩色方块规则已变化，请更新插件。'};
    }
    const job=colorFeedJob={cancelled:false};
    rememberMine('blocks',{uid,stat});
    try {
      for(let step=0;step<=80;step++){
        if(job.cancelled){result.reason='stopped';break;}
        if(NS.TabLock?.mine?.()===false)throw new Error('请在负责存档的游戏标签页喂养。');
        if(NS.CatchUp?.held)throw new Error('游戏正在补算离线进度。');
        const live=game.getMon(uid);
        if(!live)throw new Error('宝可梦当前不可用。');
        const taste=live.taste;
        if(!taste?.h)throw new Error('这只宝可梦尚未开启口味。');
        if(taste.h===stat)throw new Error('这只宝可梦讨厌这个口味。');
        const level=Number(taste.up?.[stat])||0;
        result.pct=Math.round(model.eff(level)*10000)/100;
        if(level>=model.CFG.MAX-1e-9){result.reason='full';break;}
        if(step===80)throw new Error('已达到本次喂养上限。');
        const before=game.itemCount(item);
        if(before<=0){result.reason='stock';break;}
        const outcome=game.feedTaste(uid,stat);
        const spent=before-game.itemCount(item);
        if(spent>0)result.used+=spent;
        if(!outcome?.t||spent!==1)throw new Error('游戏没有确认这次喂养。');
        result.pct=Math.round(model.eff(outcome.t.up?.[stat])*10000)/100;
        await new Promise(resolve=>setTimeout(resolve,80));
      }
    } catch(error) {
      result.error=String(error?.message||error);
    } finally {
      colorFeedJob=null;
      rememberMine('blocks',null);
      if(result.used)try{NS.App?.refresh?.();}catch{}
    }
    return result;
  }

  function pokeblockRead(options){
    if(options?.op==='feed-state')return colorFeedState(options);
    if(options?.op==='feed-stop'){
      if(colorFeedJob)colorFeedJob.cancelled=true;
      rememberMine('blocks',null);
      return {stopped:!!colorFeedJob};
    }
    const model=pokeblockModel,game=NS.Game,save=game.S;
    const owned=[...(save.mons||[]),...(save.pension?.mons||[]).map(entry=>entry.mon),
      ...(save.under?.slots||[]).flatMap(entry=>entry?.mons||[])].filter(mon=>typeof mon?.uid==='string');
    const monName=mon=>({...monInfo(mon),uid:mon.uid,id:mon.id});
    const input={trainer:save.trainer,items:save.items,tower:save.tower,roll:(...args)=>game.fixedRoll(...args)};
    if(options?.op==='roster'){
      const card=openOwnedMonCard();
      const openMonUid=openOwnedMonUid(card,owned);
      return {
        mons:owned.map(mon=>({...monName(mon),tasteRevision:JSON.stringify([mon.td,mon.taste])})),inventory:model.inventory(input),stats:model.ORDER.map(key=>model.META[key]),
        openMonUid,openMonUncertain:!!card&&!openMonUid
      };
    }
    const like=model.ORDER.includes(options?.like)?options.like:'';
    const hates=Array.isArray(options.hates)?options.hates.filter(key=>model.ORDER.includes(key)&&(!like||key!==like)):[];
    const rule={like,hates,mode:options.mode==='exact'?'exact':'hate'};
    const prediction=row=>({step:row.step,taste:model.formatTaste(row.taste)});
    if(options.op==='scan'){
      const found=model.scanRoster(input,owned,{...rule,maxSteps:options.count,onlyUnopened:options.onlyUnopened===true});
      return {total:found.length,hits:found.slice(0,50).map(({mon,hit})=>({...monName(mon),...prediction(hit)}))};
    }
    if(options.followOpen&&openOwnedMonUid(openOwnedMonCard(),owned)!==options.uid){
      return {detailChanged:true,error:'游戏中的宝可梦详情已切换，请稍候重新识别。'};
    }
    const mon=owned.find(item=>item.uid===options.uid);
    if(!mon)return {error:'请先选择宝可梦。'};
    const limit=Math.max(1,Math.min(500,Math.floor(Number(options.count)||50)));
    const {rows,hits}=model.findMatches(input,mon,rule,limit,20);
    const plan=item=>item&&({rainbow:item.rainbow,color:item.color,bp:item.totalBp,milestones:item.milestones});
    const plans=like?(()=>{
      const {direct,bestBp,bestExact,bestFewRainbow}=model.comparePlans(input,mon,like,hates,limit);
      return [plan(direct),plan(bestBp),plan(bestExact),plan(bestFewRainbow)];
    })():[];
    return {current:model.formatTaste(mon.taste),used:Math.max(0,Math.floor(Number(mon.td)||0)),
      inventory:model.inventory(input),rows:rows.map(prediction),hits:hits.map(prediction),
      plans};
  }
  let eliteRoster=null;
  const ELITE_TEMP_BANS_KEY='spiderEliteTempBans';
  let eliteTempBanTimer=0;
  function readEliteTempBans(){
    try{
      const raw=localStorage.getItem(ELITE_TEMP_BANS_KEY);
      if(!raw)return null;
      const obj=JSON.parse(raw);
      return obj&&Array.isArray(obj.entries)?obj:null;
    }catch{return null;}
  }
  function writeEliteTempBans(snap){
    try{
      if(snap)localStorage.setItem(ELITE_TEMP_BANS_KEY,JSON.stringify(snap));
      else localStorage.removeItem(ELITE_TEMP_BANS_KEY);
    }catch{}
  }
  function restoreEliteTempBans(){
    clearInterval(eliteTempBanTimer);
    eliteTempBanTimer=0;
    const snap=readEliteTempBans();
    if(!snap)return {restored:0};
    const game=NS?.Game,save=game?.S;
    if(!game||!Array.isArray(save?.mons))return {restored:0};
    const byUid=new Map();
    for(const m of allOwnedMons(save))if(m?.uid)byUid.set(m.uid,m);
    let restored=0;
    for(const item of snap.entries){
      const mon=item?.uid?byUid.get(item.uid):null;
      if(!mon)continue;
      if(Array.isArray(item.prevBan)&&item.prevBan.length)mon.ban=[...item.prevBan];
      else delete mon.ban;
      restored++;
    }
    writeEliteTempBans(null);
    if(restored){
      try{game.save();}catch{}
      try{NS.App?.refresh?.();}catch{}
    }
    return {restored};
  }
  function watchEliteTempBans(){
    clearInterval(eliteTempBanTimer);
    eliteTempBanTimer=setInterval(()=>{
      const snap=readEliteTempBans();
      if(!snap||snap.manualRestore){clearInterval(eliteTempBanTimer);eliteTempBanTimer=0;return;}
      const adv=NS?.Game?.S?.adv;
      if(!adv)return;
      const inTarget=snap.mode==='league_elite'
        ?!!(adv.league&&(!snap.region||adv.league.reg===snap.region))
        :!!(adv.zone&&(!snap.zoneId||Number(adv.zone.id)===Number(snap.zoneId)));
      if(inTarget){
        if(!snap.started){snap.started=true;writeEliteTempBans(snap);}
        return;
      }
      if(snap.started){
        restoreEliteTempBans();
        return;
      }
      const inOtherFight=!!(adv.zone||adv.league||adv.event||adv.tower||adv.battle);
      if(inOtherFight){
        restoreEliteTempBans();
      }
    },1200);
  }
  setTimeout(()=>{
    const snap=readEliteTempBans();
    const adv=NS?.Game?.S?.adv;
    if(snap&&adv&&!adv.zone&&!adv.league&&!adv.battle&&!adv.pending)restoreEliteTempBans();
  },2500);
  function sweepUnavailable(game,target){
    const {mode,zoneId,region}=target;
    const inMining=new Set((game.S.under?.slots||[]).flatMap(slot=>(slot?.mons||[]).map(mon=>mon?.uid)));
    const inCandy=ugCandy();
    return mon=>{
      if(!mon.uid||inMining.has(mon.uid)||inCandy.has(mon.uid))return true;
      if(mode==='roam_team')return !!game.can(mon);
      if(mode==='league_elite')return !!game.can(mon,'region',region);
      return !!game.can(mon,'zone',zoneId);
    };
  }
  function eliteBox(options){
    const game=NS?.Game,save=game?.S;
    if(!Array.isArray(save?.mons)||!game.DEX)return {error:'等待游戏载入仓库。'};
    const regions=['kanto','johto','hoenn','sinnoh','unova','kalos'];
    const bonus=Object.fromEntries(regions.map(region=>[region,Number(game.shinyDex?.(region)?.bonus)||0]));
    const sweepTarget=options?.sweepTarget;
    if(sweepTarget){
      const {mode,zoneId,region}=sweepTarget;
      const valid=mode==='roam_team'||(mode==='league_elite'&&typeof region==='string'&&region)||
        (mode==='legend_elite'&&Number.isSafeInteger(zoneId)&&zoneId>0);
      if(!valid)return {error:'无法确认扫荡目标的上阵条件。'};
    }
    const unavailable=sweepTarget?sweepUnavailable(game,sweepTarget):null;
    const includeMining=!sweepTarget&&!!options?.includeMining;
    const seenUids=new Set();
    const pool=[];
    for(const mon of save.mons){
      if(!mon||!Number.isInteger(mon.id)||!game.DEX[mon.id]||unavailable?.(mon))continue;
      if(mon.uid)seenUids.add(mon.uid);
      pool.push({mon,mining:false});
    }
    if(includeMining){
      for(const slot of save.under?.slots||[]){
        for(const mon of slot?.mons||[]){
          if(!mon||!Number.isInteger(mon.id)||!game.DEX[mon.id])continue;
          if(mon.uid&&seenUids.has(mon.uid))continue;
          if(mon.uid)seenUids.add(mon.uid);
          pool.push({mon,mining:true});
        }
      }
    }
    const roster=pool.map(({mon,mining})=>({mon,id:mon.id,mining}));
    const mons=roster.map(({mon,id,mining})=>({
      uid:mon.uid,id,level:mon.level,rank:Number(game.rankOf?.(mon)??mon.rank)||0,shiny:!!mon.shiny,mining,
      taste:mon.taste?{h:mon.taste.h,up:mon.taste.up,n:mon.taste.n}:null
    }));
    const rosterId=crypto.randomUUID();
    eliteRoster={rosterId,trainer:trainerKey(),sweepTarget,entries:roster.map(({mon,id,mining})=>({uid:mon.uid,from:mon.id,id,mining,name:game.DEX[id]?.name||'#'+id}))};
    const choices=roster.map(({mon,id,mining})=>({key:mon.uid,name:game.DEX[id].name||'#'+id,mining}));
    let candy=null, bloc=null;
    try{
      const c=NS.CandyRun?.today?.();
      if(c?.type)candy={day:c.day||'',type:c.type};
      else void NS.CandyRun?.loadDay?.();
    }catch{}
    try{
      const b=NS.BlocBoss?.today?.();
      if(b?.boss&&b?.taste)bloc={day:b.day||'',boss:Number(b.boss),taste:String(b.taste),name:game.DEX?.[b.boss]?.name||''};
      else void NS.BlocBoss?.loadDay?.();
    }catch{}
    const clearedElite={};
    const shinyCaught={};
    const shinyFoes={};
    const openElite={};
    const openChroma={};
    const chromaStage={};
    const normalState={};
    const isRoam={};
    const openLeague={};
    for(const [zid,rec] of Object.entries(save.elite||{})){
      const idNum=Number(zid);
      const best=Number(NS.LegendZones?.eliteBest?.(idNum)??rec?.t)||0;
      if(best>0)clearedElite[String(zid)]=best;
    }
    try{
      const ownedShiny=new Set();
      for(const m of allOwnedMons(save)){
        if(!m?.shiny)continue;
        ownedShiny.add(Number(m.id));
      }
      for(const id of ownedShiny)shinyFoes[id]=true;
      for(const [id,entry] of Object.entries(save.dex||{}))if(entry?.shiny)shinyFoes[id]=true;
      const allZones=[...(NS.LegendZones?.ZONES||[]),...(NS.LegendZones?.ROAM_ZONES||[]),...(NS.LegendZones?.MEGA_ZONES||[])];
      for(const z of allZones){
        const zid=Number(z?.id);
        if(!zid)continue;
        const foe=Number(NS.LegendZones?.eliteFoe?.(z)||z.foe||zid);
        const stage=Number(NS.LegendZones?.chromaStage?.(zid))||0;
        if(stage>=3&&!(Array.isArray(z.forms)&&z.forms.length>1))shinyFoes[foe]=true;
        const hasShiny=!!shinyFoes[foe];
        if(hasShiny)shinyCaught[String(zid)]=true;
        chromaStage[String(zid)]=stage;
        const zState=String(NS.LegendZones?.state?.(z)||'locked');
        if(z.roam){
          isRoam[String(zid)]=true;
          if(zState==='done')normalState[String(zid)]='done';
          else if(NS.Roaming?.free?.(zid))normalState[String(zid)]='roam_open';
          else normalState[String(zid)]='locked';
        }else{
          normalState[String(zid)]=zState;
        }
        const isOpen=z.chromaOf?(stage===2&&!hasShiny):(NS.LegendZones?.eliteOpen?!!NS.LegendZones.eliteOpen(z):true);
        if(isOpen)openElite[String(zid)]=foe;
        if(isOpen&&(stage===1||stage===2)&&!hasShiny)openChroma[String(zid)]=true;
      }
    }catch{}
    const clearedLeague={};
    for(const [reg,rec] of Object.entries(save.eliteLeague||{})){
      const best=Number(rec?.t)||0;
      if(best>0)clearedLeague[reg]=best;
    }
    try{
      const regs=(NS.CONFIG?.REGIONS||[]).map(r=>r.key);
      for(const reg of regs){
        if(NS.LegendZones?.leagueOpen?!!NS.LegendZones.leagueOpen(reg):true)openLeague[reg]=true;
      }
    }catch{}
    return {mons,bonus,rosterId,choices,daily:{candy,bloc},cleared:{elite:clearedElite,league:clearedLeague,shinyCaught,shinyFoes,openElite,openChroma,chromaStage,normalState,isRoam,openLeague}};
  }
  function eliteBanPlan(game,mon,keys){
    const desired=Array.isArray(keys)?[...new Set(keys.map(String).filter(Boolean))]:[];
    const dex=game.DEX||NS.DEX||{};
    const sp=dex[mon.id]||dex[NS.FORMS?.baseOf?.(mon.id)];
    const all=game.learnAllOf?.(mon);
    const learn=Array.isArray(all)&&all.length?all:(Array.isArray(sp?.learnAll)?sp.learnAll:(Array.isArray(sp?.learn)?sp.learn:[]));
    const learned=learn.filter(e=>Array.isArray(e)&&Number(e[0])<=(Number(mon.level)||1)&&e[1]);
    const valid=learned.length?desired.filter(k=>learned.some(e=>e[1]===k)):desired;
    return valid.length&&learned.length&&!learned.some(e=>!valid.includes(e[1]))?null:valid;
  }
  async function applyEliteTeam(options){
    const game=NS.Game, save=game.S;
    if(NS.TabLock?.mine?.()===false)return {error:'请在负责存档的游戏标签页应用队伍。'};
    const {rosterId,slots,mode='legend_elite',zoneId,region,silent=false,autoBan=false,manualRestore=false}=options||{};
    let target=null, maxSize=6, checkZone=null, zone=null, label='专属队伍', checkElite=false;
    if(mode==='legend_elite'||mode==='mega_raid'||mode==='world_boss'){
      const zid=mode==='world_boss'?493:zoneId;
      zone=Number.isSafeInteger(zid)&&zid>0?NS.LegendZones?.get?.(zid):null;
      if(!zone)return {error:'游戏进度中找不到所选首领。'};
      if(!options.verify)target=game.zoneTeam(zid);
      checkZone=zid;
      label=mode==='world_boss'?'世界首领（阿尔宙斯）队伍':mode==='mega_raid'?'传说团体战专属队伍':'首领专属队伍';
    }else if(mode==='league_elite'){
      if(typeof region!=='string'||!region)return {error:'缺少精英联盟地区信息，请重新模拟。'};
      if(!options.verify)target=game.eventTeam('league:'+region);
      checkElite=true;
      label='精英联盟专属队伍';
    }else if(options?.verify){
      return {error:'当前模式暂不支持胜率复核。'};
    }else if(mode==='candy'){
      const teamKey=NS.CandyRun?.TEAM_KEY;
      if(!teamKey)return {error:'当前游戏版本无法读取糖果工厂队伍。'};
      target=game.eventTeam(teamKey);
      maxSize=Number(NS.CONFIG?.CANDY_RUN?.TEAM)||6;
      label='糖果工厂专属队伍';
    }else if(mode==='bloc'){
      const teamKey=NS.BlocBoss?.TEAM_KEY;
      if(!teamKey)return {error:'当前游戏版本无法读取宝可方块首领队伍。'};
      target=game.eventTeam(teamKey);
      maxSize=Number(NS.CONFIG?.BLOC_BOSS?.TEAM)||10;
      label='宝可方块首领专属队伍';
    }else if(mode==='roam_team'){
      const sets=save.teamSets??={list:[[...(save.team||[])]],on:0};
      while(sets.list.length<5)sets.list.push(null);
      if(sets.on!=null&&sets.on>=0&&sets.on<sets.list.length){
        sets.list[sets.on]=[...(save.team||[])];
      }
      if(!Array.isArray(sets.list[4]))sets.list[4]=[];
      target=sets.list[4];
      label='5号位预设队伍（游走捕捉）';
    }else{
      return {error:'当前模式暂不支持一键应用。'};
    }
    if(!options?.verify&&!Array.isArray(target))return {error:'未能定位游戏内对应队伍槽位。'};
    if(!eliteRoster||rosterId!==eliteRoster.rosterId||eliteRoster.trainer!==trainerKey()||
      !Array.isArray(slots)||!slots.length||slots.length>maxSize){
      return {error:'仓库快照已失效，请重新模拟。'};
    }
    const sweepTarget=eliteRoster.sweepTarget;
    if(sweepTarget&&(sweepTarget.mode!==mode||(checkZone&&sweepTarget.zoneId!==checkZone)||
        (checkElite&&sweepTarget.region!==region)))return {error:'扫荡目标已变化，请重新模拟。'};
    const unavailable=sweepTarget?sweepUnavailable(game,sweepTarget):null;
    const miningNames=[];
    for(const slot of slots){
      const entry=Number.isInteger(slot?.index)?eliteRoster.entries[slot.index]:null;
      if(entry?.mining)miningNames.push((slot.shiny?'异色 ':'')+(entry.name||'#'+slot.id));
    }
    if(miningNames.length){
      return {error:'推荐阵容包含正在挖矿的宝可梦（'+miningNames.join('、')+'），请先从矿洞领回后再一键应用。'};
    }
    const team=[];
    for(const slot of slots){
      const entry=Number.isInteger(slot?.index)?eliteRoster.entries[slot.index]:null;
      const uid=entry?.uid;
      const mon=uid&&save.mons.find(item=>item.uid===uid);
      if(!mon||entry.id!==slot.id||mon.id!==entry.from||!!mon.shiny!==slot.shiny||team.includes(uid)){
        return {error:'推荐的宝可梦已发生变动，请重新模拟。'};
      }
      if(unavailable?.(mon))return {error:'推荐的宝可梦当前无法上阵，请重新模拟。'};
      if(checkZone){
        const why=game.can(mon,'zone',checkZone);
        if(why)return {error:'推荐阵容中有宝可梦无法加入该区域队伍：'+String(why)};
      }else if(mode==='roam_team'){
        const why=game.can(mon);
        if(why)return {error:'推荐阵容中有宝可梦无法加入 5 号位主队：'+String(why)};
      }
      if(game.holdsOne(team,mon)){
        return {error:'推荐阵容中存在重复个体或同队互斥（如多只 Mega）宝可梦，请重新模拟。'};
      }
      team.push(uid);
    }
    if(checkElite&&typeof game.eliteTeam==='function'&&game.eliteTeam(team).length!==team.length){
      return {error:'推荐阵容不符合精英联盟上阵规则，请重新模拟。'};
    }
    if(options?.verify){
      const oldBans=readEliteTempBans();
      const members=team.map((uid,i)=>{
        const mon=game.getMon(uid);
        if(!autoBan)return mon;
        const original=oldBans?.entries?.find(e=>e.uid===uid);
        const planned=eliteBanPlan(game,mon,slots[i].banKeys);
        return {...mon,ban:planned??(original?original.prevBan:mon.ban)};
      });
      const result=await window.__pcgBattleBridge?.handle({
        op:'verify-sweep',mode,zoneId:checkZone,region,team:members,tier:options.verify.tier,threshold:options.verify.threshold
      });
      if(result?.waiting)return result;
      return result&&Number.isFinite(result.winRate)?{verified:true,...result}:{error:'无法用当前游戏规则复核胜率。'};
    }
    const previous=[...target];
    target.splice(0,target.length,...team);
    if(mode==='roam_team'){
      save.teamSets.on=4;
      save.team=[...team];
      save.road=[...team];
      try{game.healTeam?.();}catch{}
    }
    let autoBanCount=0;
    if(autoBan&&(mode==='legend_elite'||mode==='league_elite'||mode==='roam_team')){
      restoreEliteTempBans();
      const entries=[];
      for(let i=0;i<slots.length;i++){
        const uid=team[i];
        const mon=save.mons.find(item=>item.uid===uid);
        if(!mon)continue;
        const curBan=Array.isArray(mon.ban)?mon.ban.map(String):[];
        const validBan=eliteBanPlan(game,mon,slots[i]?.banKeys);
        if(!validBan||(validBan.length===curBan.length&&validBan.every((k,idx)=>k===curBan[idx])))continue;
        entries.push({uid:mon.uid,prevBan:curBan.length?[...curBan]:null});
        if(validBan.length)mon.ban=validBan;
        else delete mon.ban;
        autoBanCount++;
      }
      if(entries.length){
        writeEliteTempBans({mode,zoneId:checkZone||0,region:region||'',manualRestore:!!manualRestore,started:false,entries});
        if(!manualRestore)watchEliteTempBans();
      }
    }
    try{game.save();}
    catch(error){target.splice(0,target.length,...previous);throw error;}
    try{NS.App?.refresh?.();}catch{}
    const clickVisible=sel=>{
      const btn=document.querySelector(sel);
      if(btn&&!btn.disabled&&btn.getClientRects().length){btn.click();return true;}
      return false;
    };
    let opened=false;
    if(silent)return {applied:true,count:team.length,opened:false,label,autoBanCount};
    if(mode==='legend_elite'&&zone){
      try{
        NS.Screens?.map?.open?.(zone.region,'Z'+checkZone);
        const sel='#screen-map.active .mp-det [data-lz-team="'+checkZone+'"]';
        if(!document.querySelector(sel)?.getClientRects().length){
          document.querySelector('#screen-map.active .mp-row[data-ch="Z'+checkZone+'"]')?.click();
        }
        if(!document.querySelector(sel)?.getClientRects().length){
          document.querySelector('#screen-map.active .mp-det [data-lz-view="zone"]')?.click();
        }
        opened=clickVisible(sel);
      }catch{}
    }else if(mode==='league_elite'&&region){
      try{
        NS.Screens?.map?.open?.(region,'L');
        const sel='#screen-map.active .mp-det [data-lg-team="'+region+'"]';
        if(!document.querySelector(sel)?.getClientRects().length){
          document.querySelector('#screen-map.active .mp-row[data-ch="L"]')?.click();
        }
        if(!document.querySelector(sel)?.getClientRects().length){
          document.querySelector('#screen-map.active .mp-det [data-lg-view="elite"]')?.click();
        }
        opened=clickVisible(sel);
      }catch{}
    }else if(mode==='mega_raid'&&checkZone){
      try{
        NS.Screens?.raid?.open?.('mega');
        opened=clickVisible('[data-mr-team="'+checkZone+'"]');
      }catch{}
    }else if(mode==='world_boss'){
      try{
        NS.Screens?.raid?.open?.('wb');
        opened=clickVisible('[data-wbz-team]');
      }catch{}
    }else if(mode==='candy'){
      try{
        NS.Screens?.raid?.open?.('candy');
        opened=clickVisible('[data-cr-team]');
      }catch{}
    }else if(mode==='bloc'){
      try{
        NS.Screens?.raid?.open?.('bloc');
        opened=clickVisible('[data-bb-team]');
      }catch{}
    }
    return {applied:true,count:team.length,opened,label,autoBanCount};
  }
  let candyFeedBusy=false, candyFeedCancelled=false;
  function candyState(){
    const game=NS?.Game, save=game?.S, cfg=NS?.CONFIG;
    if(!game||!save?.mons||typeof game.xpForNext!=='function'||typeof game.expCandyXp!=='function'){
      return {error:'等待游戏载入糖果与经验规则。'};
    }
    const maxRank=Number(cfg?.UNDERGROUND?.RANK_MAX)||5;
    const maxLv=Number(cfg?.MAX_LEVEL)||100;
    const xp=[];
    for(let rank=0;rank<=maxRank;rank++){
      const row=[0];
      for(let lv=1;lv<maxLv;lv++)row[lv]=game.xpForNext(lv,{rank});
      xp.push(row);
    }
    const expKeys=['exp-candy-s','exp-candy-m','exp-candy-xl','exp-candy-big'];
    const values={};
    for(const k of expKeys)values[k]=game.expCandyXp(k);
    const items={};
    for(const k of [...expKeys,'rare-candy'])items[k]=Math.max(0,Math.floor(Number(game.itemCount?.(k)??save.items?.[k])||0));
    const mons=(save.mons||[]).filter(m=>m&&typeof m.uid==='string'&&Number(m.level||0)<maxLv).map(m=>{
      const dex=game.DEX?.[m.id];
      return {
        uid:m.uid,
        id:m.id,
        name:dex?.name||('#'+m.id),
        shiny:!!m.shiny,
        legendary:!!(dex?.legendary||dex?.mythical),
        level:Math.max(1,Math.floor(Number(m.level)||1)),
        xp:Math.max(0,Number(m.xp)||0),
        rank:Math.max(0,Math.floor(Number(game.rankOf?.(m)??m.rank)||0))
      };
    });
    return {xp,values,items,mons,busy:candyFeedBusy};
  }
  async function candyFeed(options,resuming=false){
    const game=NS?.Game;
    const result={used:{},level:null,error:null,cancelled:false};
    if(candyFeedBusy)return {...result,error:'已有喂糖操作正在进行，请稍后重试。'};
    if(NS.TabLock?.mine?.()===false)return {...result,error:'请在负责存档的游戏标签页执行喂糖。'};
    candyFeedBusy=true;
    candyFeedCancelled=false;
    try{
      if(!game||typeof game.useItem!=='function'||typeof game.itemCount!=='function'||typeof game.getMon!=='function'){
        throw new Error('游戏喂糖入口尚未就绪，请刷新游戏。');
      }
      const keys=['exp-candy-big','exp-candy-xl','exp-candy-m','exp-candy-s','rare-candy'];
      const counts={};
      let total=0;
      for(const key of keys){
        const n=Number(options?.items?.[key]||0);
        if(!Number.isSafeInteger(n)||n<0)throw new Error('糖果数量无效。');
        counts[key]=n;
        total+=n;
      }
      if(!total)throw new Error('没有可喂食的库存糖果。');
      const uid=String(options?.uid||'');
      const mon=game.getMon(uid);
      if(!mon)throw new Error('宝可梦当前不可用。');
      const snap=JSON.stringify([mon.id,Number(game.rankOf?.(mon)??mon.rank)||0]);
      if(options?.snapshot&&snap!==options.snapshot)throw new Error('宝可梦形态或阶数已变化，请刷新后再喂。');
      if(keys.some(k=>game.itemCount(k)<counts[k]))throw new Error('糖果库存已变化，请刷新后再喂。');
      const bagBlock=game.bagOk?.(mon);
      if(bagBlock)throw new Error(typeof bagBlock==='string'?bagBlock:'游戏当前限制对该宝可梦使用糖果。');

      const levelTarget=Math.max(1,Math.min(100,Math.floor(Number(options?.levelTarget)||100)));
      const maxUse=Math.max(1,Math.min(20000,Math.floor(Number(options?.maxUse)||1000)));
      const requestedTarget=Number(options?.expTarget);
      const expTarget=Number.isInteger(requestedTarget)&&requestedTarget>=(resuming?1:mon.level)&&requestedTarget<=levelTarget
        ?requestedTarget:Math.max(mon.level,Math.min(levelTarget,levelTarget-counts['rare-candy']));
      const remaining={...counts};
      const saveRemaining=()=>rememberMine('candy',{uid,items:remaining,snapshot:snap,expTarget});
      let used=0;
      saveRemaining();
      for(const key of keys){
        for(let n=0;n<counts[key];){
          if(NS.CatchUp?.held)throw new Error('游戏正在补算离线进度，请稍后重试。');
          const batchSave=NS.CatchUp?.held===false&&typeof game.holdSave==='function'&&typeof game.save==='function';
          const end=Math.min(counts[key],n+(batchSave?10:1));
          let attempted=false;
          if(batchSave)game.holdSave(true);
          try{
            for(;n<end;n++){
              if(candyFeedCancelled||used>=maxUse){result.cancelled=true;return result;}
              const live=game.getMon(uid);
              if(!live)throw new Error('宝可梦已不可用，喂食已停止。');
              if(live.level>=levelTarget||(game.capped&&game.capped(live)))return result;
              if(key!=='rare-candy'&&live.level>=expTarget){n=counts[key];remaining[key]=0;break;}
              if(key==='rare-candy'&&live.level<expTarget)throw new Error('实际升级低于方案预期，神奇糖果暂不使用，请重新计算。');
              const before=game.itemCount(key);
              attempted=true;
              const outcome=game.useItem(uid,key);
              const after=game.itemCount(key);
              if(after<before){result.used[key]=(result.used[key]||0)+(before-after);used+=before-after;remaining[key]=Math.max(0,remaining[key]-(before-after));}
              if(!outcome||after!==before-1)throw new Error('游戏未确认正常喂食，已停止。');
            }
          }finally{
            if(batchSave){
              game.holdSave(false);
              if(attempted)game.save();
            }
          }
          if(attempted){saveRemaining();await new Promise(resolve=>setTimeout(resolve,0));}
        }
      }
    }catch(error){
      result.error=String(error?.message||error);
    }finally{
      try{result.level=game?.getMon?.(String(options?.uid||''))?.level??null;}catch{}
      candyFeedBusy=false;
      rememberMine('candy',null);
      try{if(Object.keys(result.used).length)NS.App?.refresh?.();}catch{}
    }
    return result;
  }
  // ---- 宝可梦详情弹窗：一键喂经验（自定目标等级；某级升下一级所需经验超过阈值后改用神奇糖果 +1 Lv.） ----
  const CQ_EXP_KEYS=['exp-candy-big','exp-candy-xl','exp-candy-m','exp-candy-s'];
  const CQ_NAMES={'exp-candy-big':'超大经验糖果','exp-candy-xl':'经验糖果 XL','exp-candy-m':'经验糖果 M','exp-candy-s':'经验糖果 S','rare-candy':'神奇糖果'};
  const CQ_TARGET_KEY='pcgCandyQuickTarget', CQ_XP_KEY='pcgCandyQuickXp';
  const CQ_DEFAULT_TARGET=100, CQ_DEFAULT_XP=6000000;
  let cqInited=false, cqFeeding=false;
  const cqFmt=n=>{try{return Number(n).toLocaleString('zh-CN');}catch{return String(n);}};
  const cqSaved=(key,fallback)=>{try{const v=Math.floor(Number(localStorage.getItem(key)));if(Number.isFinite(v)&&v>=1&&v<=100)return v;}catch{}return fallback;};
  const cqSavedXp=(key,fallback)=>{try{const v=Math.floor(Number(localStorage.getItem(key)));if(Number.isFinite(v)&&v>=0)return v;}catch{}return fallback;};
  const cqParseXp=v=>{const n=Math.floor(Number(v));return Number.isFinite(n)&&n>=0?n:CQ_DEFAULT_XP;};
  // 经验糖果组合：在库存约束下求 ≥lo 的最小总经验（同溢出优先更少颗数）。
  // 4 种面额，按最大两种糖果在最优值附近开窗枚举，后两种（M/S）按差值补齐。
  function cqBestCover(lo,stock,values){
    const ks=CQ_EXP_KEYS.slice().sort((a,b)=>values[b]-values[a]);
    const v=ks.map(k=>values[k]||1), c=ks.map(k=>Math.max(0,Math.floor(stock[k]||0)));
    const need=Math.max(0,Math.ceil(lo));
    if(!need)return {use:{},xp:0,count:0,over:0};
    if(v.reduce((s,x,i)=>s+x*c[i],0)<need)return null;
    let best=null;
    const consider=(vals,xp,count)=>{
      if(xp<need)return;
      const over=xp-need;
      if(best&&(over>best.over||(over===best.over&&count>=best.count)))return;
      const use={};
      vals.forEach((n,i)=>{if(n>0)use[ks[i]]=n;});
      best={over,count,xp,use};
    };
    const [v0,v1,v2,v3]=v, [c0,c1,c2,c3]=c;
    const p0=Math.floor(need/v0);
    const n0lo=Math.max(0,Math.min(c0,p0-24)), n0hi=Math.min(c0,Math.ceil(need/v0));
    for(let n0=n0lo;n0<=n0hi;n0++){
      const x0=n0*v0, rem0=need-x0;
      if(rem0<=0){consider([n0,0,0,0],x0,n0);continue;}
      if(x0+c1*v1+c2*v2+c3*v3<need)continue;
      const p1=Math.floor(rem0/v1);
      const n1lo=Math.max(0,Math.min(c1,p1-16)), n1hi=Math.min(c1,Math.ceil(rem0/v1));
      for(let n1=n1lo;n1<=n1hi;n1++){
        const x1=x0+n1*v1, rem1=need-x1;
        if(rem1<=0){consider([n0,n1,0,0],x1,n0+n1);continue;}
        if(x1+c2*v2+c3*v3<need)continue;
        const n2lo=Math.max(0,Math.ceil((rem1-c3*v3)/v2)), n2hi=Math.min(c2,Math.ceil(rem1/v2));
        if(n2lo>n2hi)continue;
        const step=n2hi-n2lo>600?Math.ceil((n2hi-n2lo)/600):1;
        for(let n2=n2lo;n2<=n2hi;n2+=step){
          const x2=x1+n2*v2, rem2=need-x2;
          const n3=rem2<=0?0:Math.ceil(rem2/v3);
          if(n3>c3)continue;
          consider([n0,n1,n2,n3],x2+n3*v3,n0+n1+n2+n3);
        }
      }
    }
    return best;
  }
  function planCandyQuick(mon,targetIn,thresholdIn){
    const game=NS?.Game;
    if(!game||typeof game.xpForNext!=='function'||typeof game.expCandyXp!=='function')return {error:'等待游戏载入糖果与经验规则。'};
    const rank=Math.max(0,Math.floor(Number(game.rankOf?.(mon)??mon.rank)||0));
    const L=Math.max(1,Math.floor(Number(mon.level)||1));
    const xp0=Math.max(0,Math.floor(Number(mon.xp)||0));
    const cap=Math.max(L,Math.min(100,Math.floor(Number(game.capFor?.(mon))||100)));
    let target=Math.floor(Number(targetIn)); if(!Number.isFinite(target))target=CQ_DEFAULT_TARGET;
    target=Math.max(L,Math.min(cap,target));
    let thresholdXp=Math.floor(Number(thresholdIn)); if(!Number.isFinite(thresholdXp)||thresholdXp<0)thresholdXp=CQ_DEFAULT_XP;
    const values={}, items={};
    for(const k of CQ_EXP_KEYS){
      values[k]=Math.max(1,Math.round(Number(game.expCandyXp(k))||0)||1);
      items[k]=Math.max(0,Math.floor(Number(game.itemCount?.(k)??game.S?.items?.[k])||0));
    }
    const rareStock=Math.max(0,Math.floor(Number(game.itemCount?.('rare-candy')??game.S?.items?.['rare-candy'])||0));
    const need=lv=>Math.max(1,Math.floor(Number(game.xpForNext(lv,{rank}))||1));
    const base={ok:false,mon,uid:String(mon.uid||''),rank,cap,target,thresholdXp,thresholdSwitch:target,needAtSwitch:0,switchLevel:target,requiredXp:0,expUse:{},expXp:0,expCount:0,afterExp:{level:L,xp:xp0},rareUse:0,finalLevel:L,maxReach:L,values,items,rareStock,level:L,xp:xp0,needNow:L<cap?need(L):0};
    if(target<=L)return {...base,reason:'当前已是目标等级'};
    const xpTo=lv=>{if(lv<=L)return 0;let t=-xp0;for(let l=L;l<lv;l++)t+=need(l);return Math.max(0,t);};
    const sim=total=>{let lv=L,x=xp0+Math.max(0,Math.round(total));while(lv<cap){const n=need(lv);if(x<n)break;x-=n;lv++;}return {level:lv,xp:lv>=cap?0:Math.max(0,x)};};
    // 每级所需经验不同：升到下一级所需经验超过阈值的第一级起改用神奇糖果
    let thresholdSwitch=target;
    for(let lv=L;lv<target;lv++){if(need(lv)>thresholdXp){thresholdSwitch=lv;break;}}
    const needAtSwitch=thresholdSwitch<cap?need(thresholdSwitch):0;
    base.thresholdSwitch=thresholdSwitch; base.needAtSwitch=needAtSwitch;
    let switchLevel=thresholdSwitch;
    if(target-switchLevel>rareStock)switchLevel=Math.max(switchLevel,target-rareStock);
    switchLevel=Math.min(target,Math.max(L,switchLevel));
    const requiredXp=xpTo(switchLevel);
    let expUse={}, expXp=0, expCount=0;
    if(switchLevel>L){
      const maxExp=CQ_EXP_KEYS.reduce((s,k)=>s+items[k]*values[k],0);
      if(maxExp<requiredXp){
        const afterAll=sim(maxExp);
        const maxReach=Math.min(target,Math.min(cap,afterAll.level+rareStock));
        return {...base,switchLevel,requiredXp,expUse:{},expXp:0,expCount:0,afterExp:sim(0),rareUse:0,finalLevel:L,maxReach,reason:`经验糖果不足以升到 Lv.${switchLevel}`};
      }
      const picked=cqBestCover(requiredXp,items,values);
      if(!picked)return {...base,switchLevel,requiredXp,expUse:{},expXp:0,expCount:0,afterExp:sim(0),rareUse:0,finalLevel:L,maxReach:L,reason:'找不到可用的经验糖果组合'};
      expUse=picked.use; expXp=picked.xp; expCount=picked.count;
    }
    const afterExp=expXp>0?sim(expXp):{level:L,xp:xp0};
    const rareUse=afterExp.level<target?Math.min(rareStock,target-afterExp.level):0;
    const finalLevel=Math.min(cap,afterExp.level+rareUse);
    const ok=finalLevel>=target;
    return {...base,ok,switchLevel,requiredXp,expUse,expXp,expCount,afterExp,rareUse,finalLevel,maxReach:finalLevel,reason:ok?'':(rareStock<target-afterExp.level?'神奇糖果不足':'未知原因')};
  }
  function cqEnsureStyle(){
    if(document.getElementById('pcg-cq-style'))return;
    const st=document.createElement('style'); st.id='pcg-cq-style';
    st.textContent=`
.dc-candies .pcg-cq-open{flex:0 0 auto;min-width:92px;height:88px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:linear-gradient(180deg,#2a3557,#1a2137);color:#f4f6fb;font:700 12px/1.3 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;cursor:pointer;padding:6px 8px;box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.dc-candies .pcg-cq-open:hover{border-color:#f6c445;color:#f6c445}
.pcg-cq-mask{position:fixed;inset:0;z-index:99999;background:rgba(5,8,18,.62);display:flex;align-items:center;justify-content:center;font:13px/1.5 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#eef1f8}
.pcg-cq-panel{width:min(368px,92vw);max-height:88vh;overflow:auto;background:#161c30;border:1px solid #3a466b;border-radius:14px;box-shadow:0 18px 48px rgba(0,0,0,.55);padding:14px 16px}
.pcg-cq-title{font-size:15px;font-weight:800;margin:0 0 2px}
.pcg-cq-sub{color:#9aa6c4;font-size:12px;margin-bottom:10px}
.pcg-cq-row{display:flex;align-items:center;gap:8px;margin:8px 0}
.pcg-cq-row label{flex:0 0 74px;color:#c8d0e6}
.pcg-cq-row input{width:88px;background:#0f1424;border:1px solid #3a466b;border-radius:8px;color:#fff;padding:5px 8px;font:600 13px/1.2 inherit}
.pcg-cq-unit{color:#9aa6c4;font-size:12px}
.pcg-cq-hint{color:#8f9aba;font-size:11px;margin:-2px 0 8px}
.pcg-cq-preview{background:#0f1424;border:1px solid #2a3352;border-radius:10px;padding:9px 10px;margin:8px 0;font-size:12px;line-height:1.65}
.pcg-cq-preview b{color:#f6c445}
.pcg-cq-bad{color:#ff8080}
.pcg-cq-good{color:#7fe0a0}
.pcg-cq-status{min-height:18px;font-size:12px;color:#bfc8e0;margin:4px 0}
.pcg-cq-status.bad{color:#ff8080}
.pcg-cq-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}
.pcg-cq-btn{background:#222b44;border:1px solid #40507a;color:#eef1f8;border-radius:9px;padding:6px 12px;font:700 12px/1.2 inherit;cursor:pointer}
.pcg-cq-btn.primary{background:#f6c445;border-color:#f6c445;color:#231c04}
.pcg-cq-btn.danger{background:#5a2330;border-color:#8a3344;color:#ffd9df}
.pcg-cq-btn:disabled{opacity:.45;cursor:not-allowed}`;
    document.documentElement.appendChild(st);
  }
  const cqEl=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;};
  function cqRenderPreview(box,plan){
    const lines=[]; const add=(text,cls)=>{lines.push({text,cls});};
    if(plan.error){add(plan.error,'pcg-cq-bad');}
    else{
      const cur=plan.level<plan.cap?`（${cqFmt(plan.xp)} / ${cqFmt(plan.needNow)} XP）`:'';
      add(`当前 Lv.${plan.level}${cur} → 目标 Lv.${plan.target}`);
      if(plan.level<plan.target){
        if(plan.thresholdSwitch>=plan.target)add(`经验阈值 ${cqFmt(plan.thresholdXp)} XP：目标范围内每级所需经验未超过阈值，只用经验糖果`);
        else if(plan.thresholdSwitch<=plan.level)add(`经验阈值 ${cqFmt(plan.thresholdXp)} XP：当前 Lv.${plan.level} 升下一级需 ${cqFmt(plan.needAtSwitch)} XP，已超过阈值 → 直接用神奇糖果`);
        else add(`经验阈值 ${cqFmt(plan.thresholdXp)} XP：Lv.${plan.thresholdSwitch} 起改用神奇糖果（该级升下一级需 ${cqFmt(plan.needAtSwitch)} XP）`);
      }
      if(plan.expCount>0){
        const parts=CQ_EXP_KEYS.filter(k=>plan.expUse[k]>0).map(k=>`${CQ_NAMES[k]}×${plan.expUse[k]}`);
        add(`经验糖果：${parts.join('、')} = +${cqFmt(plan.expXp)} XP → Lv.${plan.afterExp.level}（余 ${cqFmt(plan.afterExp.xp)} XP）`);
      }else add('经验糖果：不使用');
      if(plan.switchLevel>plan.thresholdSwitch)add(`神奇糖果库存不足，经验糖阶段继续喂到 Lv.${plan.switchLevel}`,'pcg-cq-bad');
      if(plan.rareUse>0)add(`神奇糖果（+1 Lv.）：×${plan.rareUse} → Lv.${plan.finalLevel}`);
      else add('神奇糖果：不使用');
      if(plan.ok&&plan.switchLevel<plan.target&&plan.afterExp.level>plan.switchLevel)add(`经验糖果已超过切换点 Lv.${plan.switchLevel}，神奇糖果相应减少`);
      if(!plan.ok){
        if(plan.reason==='当前已是目标等级')add('当前已是目标等级，无需喂食');
        else add(`无法达到目标：${plan.reason}`+(plan.target>plan.level&&plan.maxReach>plan.level?`，最多可到 Lv.${plan.maxReach}`:''),'pcg-cq-bad');
      }
    }
    box.replaceChildren(...lines.map(x=>cqEl('div',x.cls,x.text)));
  }
  function cqCloseDialog(){
    const mask=document.querySelector('.pcg-cq-mask'); if(mask)mask.remove();
  }
  async function cqRunFeed(uid,targetStr,thresholdXp,ui){
    if(cqFeeding)return;
    const game=NS?.Game;
    const live=game?.getMon?.(uid);
    if(!live){ui.setStatus('宝可梦当前不可用。',true);return;}
    const plan=planCandyQuick(live,targetStr,thresholdXp);
    if(!plan.ok){ui.setStatus(plan.reason||'库存不足，无法开始喂食。',true);return;}
    if(!plan.expCount&&!plan.rareUse){ui.setStatus('没有需要喂食的糖果。',true);return;}
    const items={...plan.expUse};
    if(plan.rareUse>0)items['rare-candy']=plan.rareUse;
    const totalUse=plan.expCount+plan.rareUse;
    const snap=JSON.stringify([live.id,Number(game.rankOf?.(live)??live.rank)||0]);
    const startStock={};
    for(const k of [...CQ_EXP_KEYS,'rare-candy'])startStock[k]=Math.max(0,Math.floor(Number(game.itemCount?.(k))||0));
    cqFeeding=true; ui.setBusy(true);
    ui.setStatus('正在喂食…');
    const timer=setInterval(()=>{
      try{
        const m=game.getMon(uid);
        let used=0; for(const k of Object.keys(startStock))used+=Math.max(0,startStock[k]-Math.max(0,Math.floor(Number(game.itemCount?.(k))||0)));
        ui.setStatus(`正在喂食… 当前 Lv.${m?.level??'?'} · 已用 ${used} 颗`);
      }catch{}
    },250);
    let res=null;
    try{
      res=await candyFeed({uid,items,expTarget:plan.switchLevel,levelTarget:plan.target,snapshot:snap,maxUse:Math.max(1000,totalUse+10)});
    }catch(e){res={error:String(e?.message||e)};}
    clearInterval(timer);
    cqFeeding=false; candyFeedCancelled=false;
    const resLevel=Number(res?.level)||Number(game.getMon(uid)?.level)||null;
    const usedParts=[...CQ_EXP_KEYS,'rare-candy']
      .filter(k=>Number(res?.used?.[k]||0)>0)
      .map(k=>`${CQ_NAMES[k]}×${res.used[k]}`);
    const usedText=usedParts.join('、');
    const usedSuffix=usedText?` · 已用：${usedText}`:'';
    if(res?.error)ui.setStatus(`喂食失败：${res.error}`+usedSuffix,true);
    else if(res?.cancelled)ui.setStatus(`已停止`+usedSuffix+(resLevel?` · Lv.${resLevel}`:''),false);
    else if(resLevel!=null&&resLevel<plan.target)ui.setStatus(`喂食结束但未达目标`+usedSuffix+` · Lv.${resLevel}`,true);
    else ui.setStatus(`喂食完成`+usedSuffix+(resLevel?` · Lv.${resLevel}`:''),false);
    ui.setBusy(false); ui.refresh();
    // 重新打开详情面板以刷新等级与经验条（原面板自己不会重绘经验条）
    try{
      const openCard=openOwnedMonCard();
      if(openCard){
        const closeBtn=openCard.closest('.modal-root')?.querySelector('.dc-x');
        if(closeBtn)closeBtn.click();
        setTimeout(()=>{try{NS?.UI?.monDetail?.(uid);}catch{}},120);
      }
    }catch{}
  }
  function cqOpenDialog(uid){
    try{cqCloseDialog();}catch{}
    cqEnsureStyle();
    const game=NS?.Game, mon=game?.getMon?.(uid);
    if(!mon)return;
    const L=Math.max(1,Math.floor(Number(mon.level)||1));
    const cap=Math.max(L,Math.min(100,Math.floor(Number(game.capFor?.(mon))||100)));
    const defT=Math.min(cap,Math.max(L,cqSaved(CQ_TARGET_KEY,CQ_DEFAULT_TARGET)));
    const defXp0=cqSavedXp(CQ_XP_KEY,CQ_DEFAULT_XP);
    const defXp=defXp0>100000000?CQ_DEFAULT_XP:defXp0;
    const mask=cqEl('div','pcg-cq-mask');
    const panel=cqEl('div','pcg-cq-panel');
    const rawName=NS?.Game?.DEX?.[mon.id]?.name||('#'+mon.id);
    let dispName=rawName; try{dispName=NS?._t?.(rawName)||rawName;}catch{}
    const sub=cqEl('div','pcg-cq-sub',`${dispName} · Lv.${L} · 目标上限 Lv.${cap}`);
    const rowT=cqEl('div','pcg-cq-row');
    const labT=cqEl('label',null,'目标等级'); labT.htmlFor='pcg-cq-target';
    const targetInput=cqEl('input'); targetInput.id='pcg-cq-target'; targetInput.type='number'; targetInput.min=String(L); targetInput.max=String(cap); targetInput.step='1'; targetInput.value=String(defT);
    rowT.append(labT,targetInput);
    const rowS=cqEl('div','pcg-cq-row');
    const labS=cqEl('label',null,'经验阈值'); labS.htmlFor='pcg-cq-xp';
    const switchInput=cqEl('input'); switchInput.id='pcg-cq-xp'; switchInput.type='number'; switchInput.min='0'; switchInput.step='100000'; switchInput.value=String(defXp);
    switchInput.style.width='118px';
    rowS.append(labS,switchInput,cqEl('span','pcg-cq-unit','XP'));
    const hint=cqEl('div','pcg-cq-hint','每级所需经验不同：升到下一级所需经验超过该值时，改用神奇糖果（+1 Lv.）升到目标等级。默认 6,000,000（600 万）XP。');
    const preview=cqEl('div','pcg-cq-preview');
    const status=cqEl('div','pcg-cq-status');
    const actions=cqEl('div','pcg-cq-actions');
    const closeBtn=cqEl('button','pcg-cq-btn','关闭'); closeBtn.type='button';
    const stopBtn=cqEl('button','pcg-cq-btn danger','停止'); stopBtn.type='button'; stopBtn.hidden=true;
    const startBtn=cqEl('button','pcg-cq-btn primary','开始喂食'); startBtn.type='button';
    actions.append(closeBtn,stopBtn,startBtn);
    panel.append(cqEl('div','pcg-cq-title','一键喂经验'),sub,rowT,rowS,hint,preview,status,actions);
    mask.appendChild(panel); document.body.appendChild(mask);
    const refresh=()=>{
      const live=game.getMon(uid);
      if(!live){preview.replaceChildren(cqEl('div','pcg-cq-bad','宝可梦已不可用。')); if(!cqFeeding)startBtn.disabled=true; return;}
      const plan=planCandyQuick(live,targetInput.value,cqParseXp(switchInput.value));
      cqRenderPreview(preview,plan);
      if(!cqFeeding)startBtn.disabled=!(plan.ok&&(plan.expCount+plan.rareUse)>0);
    };
    const ui={
      setBusy(busy){
        targetInput.disabled=busy; switchInput.disabled=busy;
        startBtn.hidden=busy; stopBtn.hidden=!busy;
        if(busy)startBtn.disabled=true;
      },
      setStatus(text,bad){status.textContent=text||''; status.classList.toggle('bad',!!bad);},
      refresh,
    };
    const save=()=>{try{localStorage.setItem(CQ_TARGET_KEY,String(Math.max(1,Math.min(100,Math.floor(Number(targetInput.value))||0))));localStorage.setItem(CQ_XP_KEY,String(cqParseXp(switchInput.value)));}catch{}};
    targetInput.addEventListener('input',()=>{refresh();});
    switchInput.addEventListener('input',()=>{refresh();});
    targetInput.addEventListener('change',save);
    switchInput.addEventListener('change',save);
    startBtn.onclick=()=>{if(cqFeeding)return; save(); void cqRunFeed(uid,targetInput.value,cqParseXp(switchInput.value),ui);};
    stopBtn.onclick=()=>{if(cqFeeding){candyFeedCancelled=true; ui.setStatus('正在停止…');}};
    closeBtn.onclick=()=>{if(cqFeeding){candyFeedCancelled=true;}else cqCloseDialog();};
    mask.addEventListener('click',e=>{if(e.target===mask&&!cqFeeding)cqCloseDialog();});
    refresh();
  }
  function initCandyQuickOnce(){
    if(cqInited)return; cqInited=true;
    try{cqEnsureStyle();}catch{}
    let raf=0;
    const tick=()=>{
      try{
        if(!NS?.Game?.S)return;
        const card=openOwnedMonCard(); if(!card)return;
        const candies=card.querySelector('.dc-candies'); if(!candies)return;
        if(candies.querySelector('.pcg-cq-open'))return;
        const btn=document.createElement('button');
        btn.type='button'; btn.className='pcg-cq-open'; btn.textContent='一键喂经验';
        btn.title='设置目标等级与每级经验阈值，自动按最优糖果组合喂经验';
        btn.addEventListener('pointerdown',e=>e.stopPropagation());
        btn.addEventListener('click',e=>{
          e.preventDefault(); e.stopPropagation();
          const owned=typeof NS.Game.allMons==='function'?NS.Game.allMons():(NS.Game.S?.mons||[]);
          const uid=openOwnedMonUid(card,owned);
          if(!uid){btn.title='无法识别这只宝可梦，请重新打开详情面板';return;}
          cqOpenDialog(uid);
        });
        candies.appendChild(btn);
      }catch{}
    };
    const schedule=()=>{
      if(raf)return;
      raf=setTimeout(()=>{ raf=0; tick(); },60);
    };
    const watch=()=>{
      const modal=document.getElementById('modal-root');
      if(!modal)return false;
      new MutationObserver(schedule).observe(modal,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
      schedule();
      return true;
    };
    if(!watch()){
      const wait=new MutationObserver(()=>{ if(watch())wait.disconnect(); });
      setTimeout(()=>wait.disconnect(),30000);
      wait.observe(document.body,{childList:true,subtree:true});
    }
  }
  function moveLabel(key){
    const mv=NS?.Game?.MOVES?.[key]||NS?.MOVES?.[key];
    const raw=mv?.name||key;
    try{const tr=NS?._t?.(raw);return tr&&tr!==raw?tr:raw;}catch{return raw;}
  }
  function banList(){
    const game=NS?.Game,save=game?.S;
    if(!game||!Array.isArray(save?.mons))return {error:'等待游戏载入仓库。'};
    const seen=new Set();
    const mons=[];
    const push=(mon,where)=>{
      if(!mon||!Array.isArray(mon.ban)||!mon.ban.length)return;
      if(mon.uid){if(seen.has(mon.uid))return;seen.add(mon.uid);}
      const dex=game.DEX?.[mon.id];
      const rank=Number(game.rankOf?.(mon)??mon.rank)||0;
      mons.push({
        uid:mon.uid||'',
        id:Number(mon.id)||0,
        name:dex?.name||('#'+mon.id),
        shiny:!!mon.shiny,
        level:Number(mon.level)||1,
        rank,
        where,
        bans:mon.ban.map(k=>({key:String(k),name:moveLabel(String(k))}))
      });
    };
    for(const m of save.mons)push(m,'box');
    for(const p of save.pension?.mons||[])push(p?.mon,'pension');
    for(const s of save.under?.slots||[])for(const m of s?.mons||[])push(m,'mining');
    mons.sort((a,b)=>(b.shiny-a.shiny)||(b.rank-a.rank)||(b.level-a.level)||(a.id-b.id));
    return {total:mons.length,mons};
  }
  function banOpen(options){
    const uid=String(options?.uid||'');
    if(!uid)return {error:'缺少宝可梦标识。'};
    const game=NS?.Game;
    if(!game?.getMon?.(uid))return {error:'该宝可梦目前不在仓库（可能在培育屋或挖矿中），请先领回后再查看。'};
    if(typeof NS?.UI?.monDetail!=='function')return {error:'当前游戏界面暂不支持直接打开详情页。'};
    try{
      NS.UI.monDetail(uid,[uid]);
      return {opened:true};
    }catch(e){
      return {error:'打开精灵详情失败：'+String(e?.message||e)};
    }
  }
  function allOwnedMons(save){
    const seen=new Set(), list=[];
    const push=m=>{if(!m||!m.uid||seen.has(m.uid))return;seen.add(m.uid);list.push(m);};
    for(const m of save?.mons||[])push(m);
    for(const p of save?.pension?.mons||[])push(p?.mon);
    for(const s of save?.under?.slots||[])for(const m of s?.mons||[])push(m);
    return list;
  }
  function banClearAll(){
    const game=NS?.Game,save=game?.S;
    if(!game||!Array.isArray(save?.mons))return {error:'等待游戏载入仓库。'};
    if(NS.TabLock?.mine?.()===false)return {error:'请在负责存档的游戏标签页操作。'};
    let clearedMons=0,clearedMoves=0;
    for(const m of allOwnedMons(save)){
      if(Array.isArray(m.ban)&&m.ban.length){
        clearedMons++;
        clearedMoves+=m.ban.length;
        delete m.ban;
      }
    }
    if(clearedMons){
      try{game.save();}catch{}
      try{NS.App?.refresh?.();}catch{}
    }
    return {clearedMons,clearedMoves};
  }
  function banMoveAll(moveKey){
    const key=String(moveKey||'stun-spore');
    const game=NS?.Game,save=game?.S;
    if(!game||!Array.isArray(save?.mons))return {error:'等待游戏载入仓库。'};
    if(NS.TabLock?.mine?.()===false)return {error:'请在负责存档的游戏标签页操作。'};
    let affected=0,already=0,skippedOnly=0;
    const dex=game.DEX||NS.DEX||{};
    for(const m of allOwnedMons(save)){
      const baseId=NS.FORMS?.baseOf?.(m.id);
      const sp=dex[m.id]||(baseId?dex[baseId]:null);
      const rawLearn=typeof game.learnAllOf==='function'?game.learnAllOf(m):null;
      const learn=Array.isArray(rawLearn)&&rawLearn.length?rawLearn:(Array.isArray(sp?.learnAll)?sp.learnAll:(Array.isArray(sp?.learn)?sp.learn:[]));
      const lv=Number(m.level)||1;
      const learned=learn.filter(entry=>Array.isArray(entry)&&Number(entry[0])<=lv&&entry[1]);
      const knows=learned.some(entry=>entry[1]===key);
      if(!knows)continue;
      const curBan=Array.isArray(m.ban)?m.ban:[];
      if(curBan.includes(key)){already++;continue;}
      const nextBan=[...curBan,key];
      const hasOther=learned.some(entry=>!nextBan.includes(entry[1]));
      if(!hasOther){skippedOnly++;continue;}
      m.ban=nextBan;
      affected++;
    }
    if(affected){
      try{game.save();}catch{}
      try{NS.App?.refresh?.();}catch{}
    }
    return {affected,already,skippedOnly};
  }
  function banStatusMovesAll(statusType){
    const fallback={
      paralysis:['stun-spore','thunder-wave','glare'],
      poison:['poison-powder','poison-gas','toxic'],
      confusion:['confuse-ray','supersonic','sweet-kiss']
    };
    const game=NS?.Game,save=game?.S;
    if(!game||!Array.isArray(save?.mons))return {error:'等待游戏载入仓库。'};
    if(NS.TabLock?.mine?.()===false)return {error:'请在负责存档的游戏标签页操作。'};
    const movesDb=NS.MOVES||game.MOVES||{};
    const statusDb=NS.Status?.MOVES||null;
    const targetMoves=new Set();
    if(statusDb&&typeof statusDb==='object'){
      for(const [mKey,info] of Object.entries(statusDb)){
        if(!Array.isArray(info)||info[0]!==statusType)continue;
        const mv=movesDb[mKey];
        if(mv&&(Number(mv.power)>0||(mv.cat&&mv.cat!=='status')))continue;
        targetMoves.add(mKey);
      }
    }
    if(!targetMoves.size){
      for(const mKey of (fallback[statusType]||[]))targetMoves.add(mKey);
    }
    let affected=0,affectedMoves=0,already=0,skippedOnly=0;
    const dex=game.DEX||NS.DEX||{};
    for(const m of allOwnedMons(save)){
      const baseId=NS.FORMS?.baseOf?.(m.id);
      const sp=dex[m.id]||(baseId?dex[baseId]:null);
      const rawLearn=typeof game.learnAllOf==='function'?game.learnAllOf(m):null;
      const learn=Array.isArray(rawLearn)&&rawLearn.length?rawLearn:(Array.isArray(sp?.learnAll)?sp.learnAll:(Array.isArray(sp?.learn)?sp.learn:[]));
      const lv=Number(m.level)||1;
      const learned=learn.filter(entry=>Array.isArray(entry)&&Number(entry[0])<=lv&&entry[1]);
      const matching=[...new Set(learned.map(entry=>entry[1]).filter(k=>targetMoves.has(k)))];
      if(!matching.length)continue;
      const curBan=Array.isArray(m.ban)?[...m.ban]:[];
      let addedHere=0;
      let blockedHere=false;
      for(const k of matching){
        if(curBan.includes(k)){already++;continue;}
        const candidate=[...curBan,k];
        if(!learned.some(entry=>!candidate.includes(entry[1]))){
          blockedHere=true;
          continue;
        }
        curBan.push(k);
        addedHere++;
      }
      if(addedHere){
        m.ban=curBan;
        affected++;
        affectedMoves+=addedHere;
      }else if(blockedHere){
        skippedOnly++;
      }
    }
    if(affected){
      try{game.save();}catch{}
      try{NS.App?.refresh?.();}catch{}
    }
    return {affected,affectedMoves,already,skippedOnly};
  }
  function banStunSpore(options){
    if(options?.statusType)return banStatusMovesAll(String(options.statusType));
    return banMoveAll(options?.moveKey||'stun-spore');
  }
  function craftRankCheck(){
    const game=NS?.Game,save=game?.S,ug=NS?.Underground;
    if(!game||!Array.isArray(save?.mons)||!game.DEX)return {error:'等待游戏载入仓库。'};
    const gems=save.under?.gems||{};
    const seen=new Set();
    const mons=[];
    const maxRank=Number(NS.CONFIG?.UNDERGROUND?.RANK_MAX)||5;
    const gemOf=(type,tier)=>Math.max(0,Math.floor(Number(gems[type+':'+tier])||0));
    const effectiveOf=(type,tier)=>{
      const g0=gemOf(type,0),g1=gemOf(type,1),g2=gemOf(type,2);
      if(tier===0)return {direct:g0,total:g0,craftable:0,g0,g1,g2};
      if(tier===1){const c=Math.floor(g0/3);return {direct:g1,total:g1+c,craftable:c,g0,g1,g2};}
      if(tier===2){const t1=g1+Math.floor(g0/3);const c=Math.floor(t1/3);return {direct:g2,total:g2+c,craftable:c,g0,g1,g2};}
      const gx=gemOf(type,tier);
      return {direct:gx,total:gx,craftable:0,g0,g1,g2};
    };
    for(const m of allOwnedMons(save)){
      if(!m||!Number.isInteger(m.id)||!game.DEX[m.id]||seen.has(m.uid))continue;
      seen.add(m.uid);
      const dex=game.DEX[m.id];
      const rank=Math.max(0,Math.min(maxRank,Number(game.rankOf?.(m)??m.rank)||0));
      let tier=0;
      try{
        const rk=ug?.rankOf?.(m);
        const firstKey=rk?.kinds?.[0]?.key;
        if(typeof firstKey==='string'&&firstKey.includes(':'))tier=Number(firstKey.split(':')[1])||0;
        else if(typeof ug?.gemTier==='function'){
          const tVal=ug.gemTier(m.id);
          tier=typeof tVal==='number'?tVal:0;
        }
      }catch{}
      const types=Array.isArray(dex.types)?dex.types:[];
      let direct=0,total=0,craftable=0;
      const byType=[];
      for(const tp of types){
        const e=effectiveOf(tp,tier);
        direct+=e.direct;total+=e.total;craftable+=e.craftable;
        byType.push({type:tp,direct:e.direct,craftable:e.craftable,total:e.total,g0:e.g0,g1:e.g1,g2:e.g2});
      }
      let legend=false;
      try{legend=!!game.isLegend?.(m.id);}catch{}
      mons.push({
        uid:m.uid,id:m.id,name:dex.name||('#'+m.id),
        shiny:!!m.shiny,fav:!!m.fav,legend,level:Number(m.level)||1,rank,tier,types,
        direct,craftable,total,byType
      });
    }
    mons.sort((a,b)=>(b.fav-a.fav)||(b.shiny-a.shiny)||(b.legend-a.legend)||(b.rank-a.rank)||(b.level-a.level)||(a.id-b.id));
    return {mons,maxRank};
  }
  function zoneEnter(options){
    const id=Number(options?.id), tier=Math.max(0,Math.floor(Number(options?.tier)||0));
    if(!Number.isSafeInteger(id)||id<=0)return {error:'无效的区域编号'};
    if(typeof NS?.Screens?.adventure?.goZone!=='function')return {error:'游戏区域入口尚未就绪'};
    try{
      const ok=!!NS.Screens.adventure.goZone(id,tier);
      if(ok)try{NS.App?.show?.('adventure');}catch{}
      return {entered:ok,error:ok?null:'目标神兽区域当前无法进入'};
    }catch(e){
      return {error:'返回原区域失败：'+String(e?.message||e)};
    }
  }
  function ugApplyCalculationPreset(bay,uids,start,scope){
    const G=NS.Game, st=ugState();
    if(!st||!Array.isArray(uids)||uids.length!==3)return false;
    const b=ugBays(st).find(y=>y.bay===bay);
    const candy=ugCandy();
    const lp=scope?.noBorrow===true?[]:ugLentPool();
    // 面板通过 DOM 属性传来的 uid 可能是字符串，这里按存档里的实际 uid 类型还原
    const mons=uids.map(u=>{let m=null;try{m=G.getMon(u);}catch{} if(!m){try{m=(G.S.mons||[]).find(x=>String(x.uid)===String(u))||null}catch{}} if(!m)m=lp.find(z=>String(z.uid)===String(u))||null;return m;});
    uids=mons.map((m,i)=>m?.uid??uids[i]);
    if(scope?.noBorrow===true&&mons.some(m=>m?.lent||NS.FriendLend?.isCopy?.(String(m?.uid))))return false;
    // 好友借出的精灵若还不在存档副本里，写入 S.fl.copies 再进队伍，让游戏按 uid 找到它
    try{for(const m of mons)if(m&&m.lent){const c=G.S.fl?.copies||{};if(!c[String(m.uid)]){G.S.fl=G.S.fl||{};G.S.fl.copies=c;c[String(m.uid)]=m;}}}catch{}
    const effStart=ugStarts(st).includes(Number(start))?Number(start):1;
    if(!b||(b.slot&&!b.prog?.done)||mons.some(m=>!m||st.used[m.uid]||candy.has(m.uid)))return false;
    if(!ugCanGo(mons.map(mon=>({mon}))))return false;
    for(const y of ugBays(st)){
      const team=y.bay===bay?null:G.S.eventTeams?.[ugTeamKey(y.bay)];
      if(Array.isArray(team))for(let i=team.length-1;i>=0;i--)if(uids.includes(team[i]))team.splice(i,1);
    }
    const team=G.eventTeam(ugTeamKey(bay));
    team.splice(0,team.length,...uids);
    G.save();
    ugBanOff((trip) => !trip.sent && (trip.bay === bay || trip.mons.some((m) => uids.some((u) => String(u) === String(m.uid)))));
    ugFromWant.delete(bay);
    if(!ugPickFrom(st,bay,effStart)&&ugFromOf(st,bay)!==effStart) {
      const runN = Number.isInteger(st.U.n) ? st.U.n : 0;
      manualFromWant.set(bay,{trainer:trainerKey(),runN,theme:b.next,start:effStart,uids:uids.slice()});
    }
    try{NS.App.refresh();}catch{}
    return true;
  }
  function ugApplyTenAction(bay,scope,selection){
    const st=ugState(), result=ugResults.ten;
    if(!st||st.left<=0||result?.day!==st.day||!result.plan?.ten||!ugMatches(result,scope))return false;
    if(!Number.isSafeInteger(selection?.scenario)||!Number.isSafeInteger(selection?.action))return false;
    const action=result.plan?.schedules?.scenarios?.[selection.scenario]?.actions?.[selection.action];
    if(action?.kind!=='send'||action.bay!==bay||action.runN!==selection.runN||
        action.th!==selection.theme||action.teamKey!==selection.teamKey||
        typeof action.teamKey!=='string'||!Number.isInteger(action.result?.start))return false;
    // 允许使用该趟已评估过的其他起始层候选（默认是计划选择的那层）
    const start=Number.isSafeInteger(Number(selection?.start))?Number(selection.start):action.result.start;
    if(start!==action.result.start){
      const step=(result.plan.steps||[]).find((x)=>x.runN===action.runN);
      const starts=new Set((Array.isArray(step?.startOptions)?step.startOptions:[]).map((o)=>Number(o?.start)).filter((s)=>Number.isInteger(s)));
      if(!starts.has(start))return false;
    }
    const uids=action.teamKey.split('|');
    if(uids.length!==3||new Set(uids).size!==3)return false;
    const idle = Number(start) === Number(action.result.start) ? (action.result?.idle || null) : null;
    return ugApplyPreset(bay,uids,start,{runN:action.runN,theme:action.th,idle,noBorrow:scope.noBorrow===true});
  }
  function ugApplyPreset(bay,uids,start,expected){
    const G=NS.Game, st=ugState();
    if(!st||!Array.isArray(uids)||uids.length!==3||new Set(uids).size!==3)return false;
    if(expected?.day!==undefined&&(st.day!==expected.day||st.left<=0||ugJob))return false;
    const b=ugBays(st).find(y=>y.bay===bay);
    if(!Number.isInteger(expected?.runN)||typeof expected.theme!=='string')return false;
    {
      const runN=Number.isInteger(st.U.n)&&st.U.n>=0?st.U.n:0;
      if(runN!==expected.runN||b?.slot||b?.next!==expected.theme||!ugStarts(st).includes(Number(start)))return false;
    }
    const candy=ugCandy();
    const mons=uids.map(u=>G.getMon(u));
    if(expected?.noBorrow===true&&mons.some(m=>m?.lent||NS.FriendLend?.isCopy?.(String(m?.uid))))return false;
    const effStart=ugStarts(st).includes(Number(start))?Number(start):1;
    if(mons.some(m=>!m||st.used[m.uid]||candy.has(m.uid)||(!m.lent&&G.can(m,'region','sinnoh'))))return false;
    if(!ugCanGo(mons.map(mon=>({mon}))))return false;
    for(const y of ugBays(st)){
      const team=y.bay===bay?null:G.S.eventTeams?.[ugTeamKey(y.bay)];
      if(Array.isArray(team))for(let i=team.length-1;i>=0;i--)if(uids.includes(team[i]))team.splice(i,1);
    }
    const team=G.eventTeam(ugTeamKey(bay));
    team.splice(0,team.length,...uids);
    G.save();
    ugBanOn(bay, Number.isInteger(expected?.runN) ? expected.runN : (Number(st.U?.n) || 0), uids, expected?.idle || null);
    const applied = { trainer: trainerKey(), runN: expected.runN, theme: expected.theme,
      start: effStart, uids: uids.slice() };
    manualFromWant.delete(bay);
    if(!ugPickFrom(st,bay,effStart)&&ugFromOf(st,bay)!==effStart)manualFromWant.set(bay,applied);
    try{NS.App.refresh();}catch{}
    return true;
  }
  function eatBerryForFam(options){
    const game=NS?.Game, save=game?.S;
    const fam=Array.isArray(options?.fam)?options.fam:[];
    if(!game||!save||!fam.length)return {ate:false};
    const tier=typeof game.tierIndex==='function'?game.tierIndex(fam[0]):0;
    const berry=tier===0?'cheri-berry':tier===1?'bluk-berry':tier===2?'nanab-berry':'';
    if(!berry)return {ate:false};
    const have=Number(save.items?.[berry])||0;
    if(have<=0)return {ate:false,reason:'库存不足'};
    const cur=save.buffs?.rare;
    const now=typeof game.time==='function'?game.time():Date.now();
    const left=cur&&cur.key===berry?Math.max(0,Number(cur.until||0)-now):0;
    if(left>=30*60*1000)return {ate:false,berry,left};
    const btn=document.querySelector('.bag-cell.berry[data-k="'+berry+'"]');
    if(btn&&!btn.disabled&&btn.getClientRects().length){
      btn.click();
      return {ate:true,berry};
    }
    return {ate:false,berry};
  }
  function ensureRoamBerry(){
    const game=NS?.Game, save=game?.S;
    if(!game||!save)return {ate:false};
    const now=typeof game.time==='function'?game.time():Date.now();
    const cur=typeof game.buff==='function'?game.buff('roam',now):save.buffs?.roam;
    const left=cur?Math.max(0,Number(cur.until||0)-now):0;
    if(left>=60*60*1000)return {ate:false,left};
    const have=typeof game.itemCount==='function'?Number(game.itemCount('rowap-berry'))||0:(Number(save.items?.['rowap-berry'])||0);
    if(have<=0)return {ate:false,left,reason:'库存不足'};
    if(typeof game.useBuffBerry==='function'){
      const res=game.useBuffBerry('rowap-berry');
      if(res){
        try{game.save?.();}catch{}
        try{NS.App?.refresh?.();}catch{}
        return {ate:true,left:Math.max(0,Number(res.until||0)-now)};
      }
    }
    return {ate:false,left};
  }
  function eliteStartBattle(options){
    const mode=String(options?.mode||'');
    const adv=NS?.Screens?.adventure;
    if(!adv)return {error:'游戏冒险界面尚未就绪'};
    try{
      if(mode==='legend_normal'){
        const zid=Number(options?.zoneId);
        const z=NS.LegendZones?.get?.(zid);
        if(!z)return {error:'找不到目标传说神兽'};
        const st=String(NS.LegendZones?.state?.(z)||'locked');
        if(st==='done')return {caught:true};
        if(st!=='open')return {error:st==='sealed'?'该神兽需先解谜开门':(st==='closed'||st==='wait')?'该神兽当前时段/天气未开放':'该神兽尚未解锁'};
        adv.goZone(zid,0);
        const zone=NS.Game.S.adv?.zone;
        if(Number(zone?.id)!==zid||zone.elite||zone.chroma)return {error:'游戏未进入目标普通捕捉区域'};
        return {started:true,zoneId:zid};
      }
      if(mode==='roam_normal'){
        const zid=Number(options?.zoneId);
        const z=NS.LegendZones?.get?.(zid);
        if(!z||!z.roam)return {error:'找不到目标游走神兽'};
        const st=String(NS.LegendZones?.state?.(z)||'locked');
        if(st==='done')return {caught:true};
        const berry=ensureRoamBerry();
        const active=NS.Roaming?.update?.()||[];
        const loc=active.find(x=>Number(x.id)===zid);
        if(!loc){
          if(String(NS.LegendZones?.state?.(z)||'')==='done')return {caught:true};
          return {error:'该游走神兽暂未刷新或尚未解锁'};
        }
        const curAdv=NS?.Game?.S?.adv;
        const needGo=!curAdv||Number(curAdv.chapter)!==Number(loc.ch)||!!curAdv.zone||!!curAdv.event||!!curAdv.league||!!curAdv.tower;
        if(needGo){
          adv.goChapter(loc.ch);
          try{NS.App?.show?.('adventure');}catch{}
        }
        const chObj=NS.STORY?.CHAPTERS?.[loc.ch];
        const chName=chObj?.name?String(chObj.name):('章节 #'+loc.ch);
        return {started:true,chapter:loc.ch,chapterName:chName,until:loc.until,ateBerry:!!berry.ate,berryLeftMs:berry.left||0};
      }
      if(mode==='legend_elite'){
        const zid=Number(options?.zoneId), tier=Math.max(1,Math.floor(Number(options?.tier)||1));
        const z=NS.LegendZones?.get?.(zid);
        if(!z)return {error:'找不到目标传说首领'};
        if(Array.isArray(z.forms)&&z.forms.length>1&&Number.isInteger(options.foeId)&&
            Number(NS.LegendZones?.eliteFoe?.(z))!==options.foeId){
          return {error:'当前首领形态已变化，请重新模拟。'};
        }
        if(tier<=5&&NS.LegendZones?.eliteCan&&!NS.LegendZones.eliteCan(zid,tier))return {error:'该首领档位尚未开放'};
        if(tier===6&&NS.LegendZones?.chromaStage){
          const liveStage=Number(NS.LegendZones.chromaStage(zid))||0;
          if(liveStage<1)return {error:'该首领异色挑战尚未开放'};
          if(liveStage>=3)return {caught:true};
          if(options?.allowCatch===false&&liveStage===2)return {raidReady:true};
        }
        adv.goZone(zid,tier);
        const zone=NS.Game.S.adv?.zone;
        const actualTier=zone?.chroma?6:Number(zone?.elite);
        if(Number(zone?.id)!==zid||actualTier!==tier)return {error:'游戏未进入目标神兽战斗'};
        return {started:true,zoneId:zid};
      }
      if(mode==='league_elite'){
        const region=String(options?.region||''), tier=Math.max(1,Math.floor(Number(options?.tier)||1));
        if(!region)return {error:'缺少联盟地区'};
        if(NS.LegendZones?.leagueCan&&!NS.LegendZones.leagueCan(region,tier))return {error:'该联盟档位尚未开放'};
        adv.goLeague(region,tier);
        try{NS.App?.show?.('adventure');}catch{}
        return {started:true};
      }
      return {error:'该模式不支持一键出发'};
    }catch(e){
      return {error:'启动挑战失败：'+String(e?.message||e)};
    }
  }
  function eliteBattleState(){
    const adv=NS?.Game?.S?.adv;
    if(!adv)return {error:'游戏冒险界面尚未就绪'};
    const zone=adv.zone;
    const chroma=Number(zone?.chroma)||0;
    const throws=chroma?Number(NS.LegendZones?.cxOf?.(zone.id,zone.foe)?.tries)||0:0;
    return {inBattle:!!(zone||adv.league||adv.battle||adv.pending),zoneId:zone?.id||0,leagueReg:adv.league?.reg||'',chroma,throws};
  }
  function candyAutoState(){
    const cr=NS?.CandyRun, adv=NS?.Game?.S?.adv;
    if(!cr)return {error:'当前游戏版本无法读取糖果工厂。'};
    let today=null;
    try{today=cr.today?.()||null;}catch{}
    if(!today){try{void cr.loadDay?.();}catch{}}
    const run=cr.run?.()||null;
    const last=cr.last?.()||null;
    let dayKey='';try{dayKey=typeof cr.dayKey==='function'?String(cr.dayKey()||''):'';}catch{}
    let why=null;try{why=typeof cr.why==='function'?cr.why():null;}catch{}
    let unlocked=false;try{unlocked=!!cr.unlocked?.();}catch{}
    let perDay=1;try{perDay=Math.max(1,Number(cr.perDay?.())||1);}catch{}
    let runsToday=0;try{runsToday=Math.max(0,Number(cr.runsToday?.())||0);}catch{}
    let playedToday=false;try{playedToday=!!cr.playedToday?.();}catch{}
    let best=0;try{best=Number(cr.best?.())||0;}catch{}
    return {
      unlocked,
      day:today?.day||run?.day||(last?.day===dayKey?last.day:'')||dayKey||'',
      type:today?.type||run?.type||(last?.day===dayKey?last.type:'')||'',
      perDay,
      runsToday,
      playedToday,
      why:why||'',
      running:!!run,
      floor:Number(run?.floor)||0,
      best,
      lastFloor:last&&last.day===dayKey?Number(last.floor)||0:0,
      lastDay:last?.day||'',
      advTower:String(adv?.tower?.kind||''),
      inBattle:!!(adv?.zone||adv?.league||adv?.battle||adv?.pending||adv?.tower),
    };
  }
  function candyAutoStart(options){
    const game=NS?.Game, cr=NS?.CandyRun;
    if(!cr)return {error:'当前游戏版本无法读取糖果工厂。'};
    if(!game?.S)return {error:'暂未读到游戏运行数据，请刷新游戏页。'};
    if(NS.TabLock?.mine?.()===false)return {error:'请在负责存档的游戏标签页开始糖果工厂。'};
    let why=null;try{why=typeof cr.why==='function'?cr.why():null;}catch{}
    const run=cr.run?.();
    if(run)return {started:false,running:true,floor:Number(run.floor)||0,type:run.type,runsToday:Number(cr.runsToday?.())||1,perDay:Number(cr.perDay?.())||1};
    if(why==='played')return {done:true,runsToday:Number(cr.runsToday?.())||0,perDay:Number(cr.perDay?.())||1,error:'今日糖果工厂次数已用完'};
    if(why==='team')return {error:'糖果工厂专属队伍为空，请先应用推荐队伍。'};
    if(why==='locked')return {error:'尚未解锁糖果工厂（需先通关丰缘联盟）。'};
    if(why==='day')return {error:'今日糖果工厂数据尚未加载，请先在游戏内打开活动页。'};
    if(why)return {error:'当前无法开始糖果工厂：'+String(why)};
    const from=Math.max(1,Math.floor(Number(options?.from)||1));
    try{
      const advScreen=NS?.Screens?.adventure;
      if(advScreen?.goCandy){
        advScreen.goCandy(from);
      }else{
        try{NS.App?.show?.('adventure');}catch{}
        if(!NS.Adventure?.startTower?.(false,'candy',from))return {error:'无法开始糖果工厂：'+String(cr.why?.()||'未知原因')};
      }
    }catch(e){return {error:'开始糖果工厂失败：'+String(e?.message||e)};}
    const next=cr.run?.();
    if(!next)return {error:'未能开始糖果工厂：'+String(cr.why?.()||'未知原因')};
    try{game.save?.();}catch{}
    return {started:true,runsToday:Math.max(1,Number(cr.runsToday?.())||1),perDay:Math.max(1,Number(cr.perDay?.())||1),from,floor:Number(next.floor)||from,type:next.type};
  }
  async function prepareRaidLineup(region){
    const game=NS?.Game, raids=NS?.Raids, adv=NS?.Adventure, cfg=NS?.CONFIG?.RAID||{};
    if(!game?.S||!raids)return {error:'当前游戏版本无法读取异色团体战。'};
    const day=String(raids.dateKey?.()||'');
    const boss=Number(raids.bossOn?.(region,day));
    if(!boss)return {error:'找不到今日异色团体战首领。'};
    const size=Math.max(1,Number(cfg.MINE)||2);
    const maxLent=cfg.LENT==null?4:Math.max(0,Number(cfg.LENT)||0);
    const level=Number(cfg.LEVEL)||100;
    let uids=[], source='game', ownCount=0, lentCount=0;
    // 优先使用主面板模拟器算出的今日团战最优阵容（含己方与可借好友），失效时再回退游戏一键优化
    try{
      if(typeof window.__PCG_AUTO_RAID_TEAM__==='function'){
        const sim=await window.__PCG_AUTO_RAID_TEAM__(region,day);
        if(Array.isArray(sim)&&sim.length){
          const seen=new Set();let own=0,lent=0,valid=true;
          for(const uid of sim){
            const mon=game.getMon?.(uid);
            if(!uid||seen.has(uid)||!mon||!game.DEX?.[mon.id]){valid=false;break;}
            seen.add(uid);
            if(mon.lent||NS.FriendLend?.isCopy?.(uid))lent++;else own++;
          }
          if(valid&&own<=size&&lent<=maxLent){uids=sim.slice();source='sim';ownCount=own;lentCount=lent;}
        }
      }
    }catch{}
    if(!uids.length){
      if(typeof adv?.counterParts!=='function'||typeof adv?.counterTeam!=='function')return {error:'当前游戏版本无法进行一键优化配队。'};
      const all=typeof game.allMons==='function'?game.allMons():[];
      const scored=[];
      for(const mon of all){
        if(!mon||!game.DEX?.[mon.id]||typeof mon.uid!=='string')continue;
        let cp={};try{cp=adv.counterParts(mon,{id:boss,level,boss:true})||{};}catch{}
        scored.push({uid:mon.uid,value:Number(cp.value)||0,dot:Number(cp.dot)||0,para:Number(cp.para)||0,legend:!!game.isLegend?.(mon.id)});
      }
      scored.sort((a,b)=>b.value-a.value);
      const seenBeings=new Set();
      const candidates=scored.filter(entry=>{
        const mon=game.getMon?.(entry.uid);
        const being=mon?(game.beingOf?.(mon)??mon.id):null;
        if(being==null)return true;
        if(seenBeings.has(being))return false;
        seenBeings.add(being);
        return true;
      });
      let pool=candidates.slice();
      for(let attempt=0;attempt<4;attempt++){
        const picked=adv.counterTeam(pool,size,Infinity);
        if(!Array.isArray(picked)||!picked.length)break;
        const mons=picked.map(uid=>game.getMon?.(uid)).filter(Boolean);
        const bad=mons.find((mon,i)=>mons.slice(0,i).some(other=>game.teamApart?.(mon,other)));
        if(!bad){uids=picked.slice(0,size);break;}
        pool=pool.filter(entry=>entry.uid!==bad.uid);
      }
      if(uids.length<size){
        uids=[];
        for(const entry of candidates){
          if(uids.includes(entry.uid))continue;
          const mon=game.getMon?.(entry.uid);
          if(!mon)continue;
          if(uids.some(uid=>{const other=game.getMon?.(uid);return other&&game.teamApart?.(mon,other);}))continue;
          uids.push(entry.uid);
          if(uids.length>=size)break;
        }
      }
    }
    if(!uids.length)return {error:'没有可用于异色团体战的宝可梦。'};
    if(source!=='sim'){ownCount=uids.length;lentCount=0;}
    const teamKey=typeof raids.teamKey==='function'?raids.teamKey(region):('raid:'+region);
    const target=game.eventTeam?.(teamKey);
    if(!Array.isArray(target))return {error:'无法定位异色团体战队伍槽位。'};
    target.splice(0,target.length,...uids);
    const needAllies=Math.max(0,Number(cfg.ALLIES)||0);
    if(needAllies>0&&typeof raids.offers==='function'&&typeof raids.setPick==='function'){
      let picks=[];try{picks=(raids.picks?.(region)||[]).slice();}catch{}
      const offers=raids.offers(region)||[];
      const offerKeys=offers.map(item=>item?.key).filter(Boolean);
      const used=new Set(picks.filter(Boolean));
      let cursor=0;
      for(let slot=0;slot<needAllies;slot++){
        if(picks[slot]&&offerKeys.includes(picks[slot]))continue;
        while(cursor<offerKeys.length&&used.has(offerKeys[cursor]))cursor++;
        if(cursor>=offerKeys.length)break;
        const key=offerKeys[cursor++];
        used.add(key);
        raids.setPick(region,slot,key);
        picks[slot]=key;
      }
    }
    try{game.save?.();}catch{}
    const pickedAllies=typeof raids.picked==='function'?(raids.picked(region)||[]).length:0;
    if(pickedAllies<needAllies)return {error:'异色团体战助战不足（需要 '+needAllies+' 名），请添加好友或稍后重试。'};
    return {boss,team:uids,allies:pickedAllies,source,own:ownCount,lent:lentCount};
  }
  function raidAutoState(options){
    const R=NS?.Raids, game=NS?.Game, adv=game?.S?.adv;
    if(!R)return {error:'当前游戏版本无法读取异色团体战。'};
    let ready=false,unlocked=false;
    try{ready=!!R.ready?.();}catch{}
    if(!ready){try{void R.sync?.();}catch{}}
    try{unlocked=!!R.unlocked?.();}catch{}
    const day=String(R.dateKey?.()||'');
    const drawn=String(R.drawn?.()||'');
    const region=String(options?.region||drawn||'');
    let revealed=false;try{revealed=!!R.revealed?.();}catch{}
    let done=false;try{done=region?!!R.done?.(region,day):false;}catch{}
    const bossId=region?Number(R.bossOn?.(region,day))||0:0;
    const formId=bossId?Number(R.formOf?.(bossId,region,day))||bossId:0;
    let bossName='';
    if(formId||bossId){
      try{bossName=monInfo({id:formId||bossId}).name||'';}catch{}
      if(!bossName)bossName=game?.DEX?.[formId]?.name||game?.DEX?.[bossId]?.name||('#'+(formId||bossId));
    }
    let mine=0,allies=0,tries=0,pity=0,pityReady=false,loops=0;
    try{mine=(R.mine?.(region)||[]).length;}catch{}
    try{allies=(R.picked?.(region)||[]).length;}catch{}
    try{tries=Number(R.tried?.(region,day))||0;}catch{}
    try{pity=Number(R.pity?.(region,day))||0;}catch{}
    try{pityReady=!!R.pityReady?.(region,day);}catch{}
    try{loops=Number(adv?.event?.loops)||0;}catch{}
    const active=!!(adv?.event?.raid&&adv.event.reg===region&&adv.event.date===day);
    return {
      ready,unlocked,day,drawn,region,revealed,done,
      bossId,formId,bossName,mine,allies,
      mineNeed:Math.max(1,Number(NS.CONFIG?.RAID?.MINE)||2),
      alliesNeed:Math.max(0,Number(NS.CONFIG?.RAID?.ALLIES)||0),
      active,loops,tries,pity,pityReady,
      pityMax:Number(NS.CONFIG?.RAID?.PITY)||150,
      inAdventure:!!adv,eventRaid:!!adv?.event?.raid,eventReg:adv?.event?.reg||'',
    };
  }
  async function raidAutoStart(){
    const game=NS?.Game, R=NS?.Raids, advScreen=NS?.Screens?.adventure;
    if(!R)return {error:'当前游戏版本无法读取异色团体战。'};
    if(!game?.S)return {error:'暂未读到游戏运行数据，请刷新游戏页。'};
    if(NS.TabLock?.mine?.()===false)return {error:'请在负责存档的游戏标签页开始异色团体战。'};
    let ready=false;try{ready=!!R.ready?.();}catch{}
    if(!ready){try{void R.sync?.();}catch{} return {error:'异色团体战名单尚未加载完成，请打开游戏活动页后重试。'};}
    let unlocked=false;try{unlocked=!!R.unlocked?.();}catch{}
    if(!unlocked)return {error:'尚未解锁异色团体战。'};
    const drawn=String(R.drawn?.()||'');
    if(!drawn)return {error:'今日异色团体战尚未抽取：请先在游戏「活动 → 异色团体战」抽取今日目标并完成揭晓。'};
    if(typeof R.revealed==='function'&&!R.revealed())return {error:'今日异色团体战尚未完成揭晓：请先在游戏活动页点击抽取并完成揭晓。'};
    const day=String(R.dateKey?.()||'');
    if(R.done?.(drawn,day))return {done:true,captured:true,region:drawn,day};
    if(!advScreen)return {error:'游戏冒险界面尚未就绪'};
    const curAdv=game.S.adv;
    if(curAdv?.event?.raid&&curAdv.event.reg===drawn&&curAdv.event.date===day){
      try{NS.App?.show?.('adventure');}catch{}
      return {running:true,region:drawn,day};
    }
    if(curAdv?.event?.raid&&curAdv.event.reg!==drawn)return {error:'当前有其它团体战正在进行，请先结束后再试。'};
    const prep=await prepareRaidLineup(drawn);
    if(prep?.error)return prep;
    let blocked=null;try{blocked=R.block?.(drawn);}catch{}
    if(blocked)return {error:String(blocked)};
    try{
      if(advScreen?.goRaid)advScreen.goRaid(drawn);
      else{
        try{NS.App?.show?.('adventure');}catch{}
        if(!NS.Adventure?.startRaid?.(drawn))return {error:'无法开始异色团体战。'};
      }
    }catch(e){return {error:'开始异色团体战失败：'+String(e?.message||e)};}
    const ev=game.S.adv?.event;
    if(!ev?.raid||ev.reg!==drawn||ev.date!==day)return {error:'未能进入异色团体战：'+String(R.block?.(drawn)||'未知原因')};
    return {started:true,region:drawn,day,bossId:prep.boss,team:prep.team,allies:prep.allies,source:prep.source,own:prep.own,lent:prep.lent};
  }
  function eliteLeaveChromaCatch(options){
    const adv=NS?.Game?.S?.adv;
    if(!adv?.zone||Number(adv.zone.chroma)!==2||Number(adv.zone.id)!==Number(options?.zoneId))return {left:false};
    try{
      if(typeof NS.Adventure?.leaveZone==='function'){
        NS.Adventure.leaveZone();
        try{NS.App?.refresh?.();}catch{}
        return {left:true};
      }
    }catch{}
    return {left:false};
  }
  // 世界交换热度：按当前 Box 中可交出的精灵，计算每个合法目标的需求档位、成功率与推荐交换对象。
  function tradeScan(options){
    const G=NS?.Game,S=G?.S,W=NS?.WorldTrade,C=NS?.CONFIG?.WORLD_TRADE;
    if(!S?.mons||!W||typeof W.delayMin!=='function'||typeof W.shinyDemand!=='function'){
      return {error:'当前游戏未提供世界交换数据，请刷新游戏页后重试。'};
    }
    const mode=options?.mode==='shiny'?'shiny':'normal';
    const scope=options?.scope==='dex'?'dex':'box';
    const filterSrc=options?.filters&&typeof options.filters==='object'?options.filters:options||{};
    const excludeOwned=filterSrc.excludeOwned===true;
    const excludeFav=filterSrc.excludeFav===true;
    const excludeTeam=filterSrc.excludeTeam===true;
    const excludeRanked=filterSrc.excludeRanked===true;
    const firstStageOnly=filterSrc.firstStageOnly===true;
    const dailyExchanged=filterSrc.dailyExchanged===true;
    const excludeCommon=filterSrc.excludeCommon===true;
    const excludeUncommon=filterSrc.excludeUncommon===true;
    const now=Date.now(),HOUR=36e5,MIN=6e4;
    const tierLabels=['常见','少见','稀有'];
    const maxLevel=Number(NS?.CONFIG?.MAX_LEVEL)||100;
    const tierOf=(id)=>{ try{ const t=Number(G.tierIndex?.(id)); return t>=0&&t<=2?t:-1; }catch{ return -1; } };
    const openRegs=new Set();
    try{
      for(const reg of NS.STORY?.REGIONS||[]){
        if(!reg?.open||!Array.isArray(reg.dex)||!reg.dex.length)continue;
        const key=G.regionOfDex?.(reg.dex[0]);
        if(key)openRegs.add(key);
      }
    }catch{}
    const linkSide=S.link?.side;
    const checkProgress=scope==='box';
    let last=null;
    try{ if(typeof G.roadLastUid==='function')last=G.roadLastUid(); }catch{}
    const blocked=(mon)=>{
      if(!mon||mon.fav)return true;
      try{ return !!(G.tradeBlock&&G.tradeBlock(mon,{last})); }catch{ return false; }
    };
    const ivAvg=(mon)=>{
      try{
        const vals=Object.values(mon?.ivs||{}).map(Number).filter(Number.isFinite);
        return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:15.5;
      }catch{ return 15.5; }
    };
    const legalSpecies=(id,dex)=>{
      const row=G.DEX?.[id]||dex;
      if(!row||row.legendary||row.mythical||row.unique||row.mega)return false;
      if(checkProgress){
        let reg=null;
        try{ reg=G.regionOfDex?.(id); }catch{}
        if(!reg||!openRegs.has(reg))return false;
        if(linkSide&&typeof G.onSideWild==='function'){ try{ if(!G.onSideWild(id,linkSide))return false; }catch{} }
      }
      if(typeof G.questTrade==='function'){ try{ if(!G.questTrade(id,mode==='shiny'))return false; }catch{} }
      if(mode==='shiny'&&typeof G.shinyTradeOk==='function'){ try{ if(!G.shinyTradeOk(id))return false; }catch{} }
      return true;
    };
    const speciesName=(id,row)=>G.DEX?.[id]?.name||row?.name||('#'+id);
    const baseDexId=(raw)=>{
      const n=Number(raw);
      if(!Number.isFinite(n)||n<=0)return 0;
      if(n>=70000)return Math.floor((n-70000)/10);
      if(n>=10000)return Math.floor(n/100);
      return n;
    };
    const evolvedSpecies=new Set();
    try{
      for(const [from,list] of Object.entries(NS.EVOLUTIONS||{})){
        for(const edge of list||[]){
          const to=baseDexId(edge?.to),fromBase=baseDexId(from);
          if(to&&to!==fromBase)evolvedSpecies.add(to);
        }
      }
    }catch{}
    const isFirstStage=(id)=>!evolvedSpecies.has(baseDexId(id));
    const teamUids=new Set(Array.isArray(S.team)?S.team:[]);
    const favSpecies=new Set(),teamSpecies=new Set();
    for(const m of S.mons||[]){
      if(!m||m.id==null)continue;
      const id=+m.id;
      if(m.fav)favSpecies.add(id);
      if(teamUids.has(m.uid))teamSpecies.add(id);
    }
    try{
      for(const m of S.pension?.mons||[]){
        const id=+m?.mon?.id;
        if(Number.isInteger(id)&&id>0&&m.mon.fav)favSpecies.add(id);
      }
    }catch{}
    const extraFavs=options?.favoriteSpecies??filterSrc.favoriteSpecies;
    if(Array.isArray(extraFavs))for(const raw of extraFavs){
      const id=+raw;
      if(Number.isInteger(id)&&id>0)favSpecies.add(id);
    }
    const itemCount=(item)=>{
      try{ return typeof G.itemCount==='function'?Number(G.itemCount(item))||0:0; }catch{ return 0; }
    };
    const evolutionPlans=(mon)=>{
      const plans=[],visited=new Set(),startId=+mon.id,startLevel=Number(mon.level)||1;
      const visit=(id,level,path,used)=>{
        const key=id+'|'+path.join('>')+'|'+level;
        if(visited.has(key))return;
        visited.add(key);
        const names=path.map(x=>speciesName(x,G.DEX?.[x]));
        let usedTotal=0;for(const n of used.values())usedTotal+=n;
        plans.push({
          finalId:id,finalName:names[names.length-1],level,
          pathIds:path.slice(),pathNames:names,route:names.join('→'),
          steps:path.length-1,itemsUsed:usedTotal,
          originId:startId,originName:speciesName(startId,G.DEX?.[startId]),originLevel:startLevel,originUid:mon.uid??null,
          iv:ivAvg(mon),standard:false,
          offerMon:{...mon,id,level},
        });
        let branches=[];
        try{
          const clone={...mon,id,level};
          const cap=scope==='dex'?maxLevel:Math.max(level,Number(G.capFor?.(clone))||maxLevel);
          const raised={...clone,level:Math.max(level,cap)};
          if(typeof G.levelEvolutions==='function')branches.push(...(G.levelEvolutions(raised)||[]));
          if(typeof G.itemEvolutions==='function')branches.push(...(G.itemEvolutions(clone)||[]));
          if(typeof G.flipEvolution==='function'){const flip=G.flipEvolution(raised);if(flip)branches.push(flip);}
        }catch{}
        for(const edge of branches){
          if(!edge)continue;
          const to=Number(edge.to);
          if(!to||!G.DEX?.[to]||path.includes(to))continue;
          if((NS.FORMS?.baseOf?.(to)??to)===666)continue;
          if((NS.FORMS?.LIST||[]).some(f=>f?.female&&(f.base===to||f.id===to)))continue;
          const item=edge.item||null;
          if(item&&itemCount(item)<= (used.get(item)||0))continue;
          if(!legalSpecies(to,G.DEX?.[to]))continue;
          const nextUsed=new Map(used);
          if(item)nextUsed.set(item,(nextUsed.get(item)||0)+1);
          visit(to,Math.max(level,Number(edge.level)||0),[...path,to],nextUsed);
        }
      };
      visit(startId,startLevel,[startId],new Map());
      return plans;
    };
    const originSpecies=[new Set(),new Set(),new Set()];
    const planMaps=[new Map(),new Map(),new Map()];
    const planBetter=(a,b)=>{
      if(!b)return true;
      if(a.iv!==b.iv)return a.iv>b.iv;
      if(a.steps!==b.steps)return a.steps<b.steps;
      if(a.itemsUsed!==b.itemsUsed)return a.itemsUsed<b.itemsUsed;
      return (a.originId||0)<(b.originId||0);
    };
    const addPlan=(plan)=>{
      if(excludeFav&&favSpecies.has(plan.finalId))return;
      const pTier=tierOf(plan.finalId);
      if(pTier<0)return;
      const map=planMaps[pTier],prev=map.get(plan.finalId);
      if(planBetter(plan,prev))map.set(plan.finalId,plan);
    };
    if(scope==='dex'){
      const normalIvs={hp:15.5,atk:15.5,def:15.5,spa:15.5,spd:15.5,spe:15.5};
      const seen=new Set();
      for(const p of NS.POKEDEX||[]){
        const id=Number(p?.id);
        if(!Number.isInteger(id)||id<=0||id>=1e4||seen.has(id))continue;
        seen.add(id);
        if(!legalSpecies(id,p))continue;
        const tier=tierOf(id);
        if(tier<0)continue;
        if((excludeFav&&favSpecies.has(id))||(excludeTeam&&teamSpecies.has(id)))continue;
        originSpecies[tier].add(id);
        const mon={uid:'dex-'+id,id,level:50,shiny:mode==='shiny',ivs:{...normalIvs}};
        let plans=[];
        try{ plans=evolutionPlans(mon); }catch{ plans=[{finalId:id,finalName:speciesName(id,p),level:50,route:speciesName(id,p),pathIds:[id],pathNames:[speciesName(id,p)],steps:0,itemsUsed:0,originId:id,originName:speciesName(id,p),originLevel:50,iv:15.5,standard:true,offerMon:mon}]; }
        for(const plan of plans){
          plan.standard=true;
          addPlan(plan);
        }
      }
    }else{
      const originBest=new Map();
      for(const mon of S.mons||[]){
        if(!mon||mon.id==null)continue;
        if(!!mon.shiny!==(mode==='shiny'))continue;
        const tier=tierOf(mon.id);
        if(tier<0)continue;
        if(excludeTeam&&teamUids.has(mon.uid))continue;
        if(excludeFav&&(mon.fav||favSpecies.has(+mon.id)))continue;
        if(excludeRanked&&Number(mon.rank)>0)continue;
        if(blocked(mon))continue;
        if(!legalSpecies(mon.id,G.DEX?.[mon.id]))continue;
        const iv=ivAvg(mon),key=tier+':'+mon.id,prev=originBest.get(key);
        if(!prev||iv>prev.iv||(iv===prev.iv&&(Number(mon.level)||0)>(Number(prev.mon.level)||0)))originBest.set(key,{mon,tier,iv});
      }
      for(const item of originBest.values()){
        originSpecies[item.tier].add(+item.mon.id);
        let plans=[];
        try{ plans=evolutionPlans(item.mon); }catch{}
        for(const plan of plans)addPlan(plan);
      }
    }
    const plansByTier=planMaps.map(map=>[...map.values()]);
    const targetPools=[[],[],[]];
    const ownedTarget=(id)=>mode==='shiny'?(typeof G.shinyGot==='function'?!!G.shinyGot(id):false):!!S.dex?.[id];
    const seenTargets=new Set();
    for(const p of NS.POKEDEX||[]){
      const id=Number(p?.id);
      if(!Number.isInteger(id)||id<=0||id>=1e4||seenTargets.has(id))continue;
      seenTargets.add(id);
      if(!legalSpecies(id,p))continue;
      const tier=tierOf(id);
      if(tier<0)continue;
      targetPools[tier].push({id,name:speciesName(id,p),owned:ownedTarget(id)});
    }
    const jitter=Number.isFinite(+C?.JITTER)?+C.JITTER:.2;
    const maxDelay=Number.isFinite(+C?.MAX)?+C.MAX:60;
    const normalChance=(d)=>{
      if(d==null||!(d>0)||!(maxDelay>0))return 0;
      if(!(jitter>0))return d<=maxDelay?1:0;
      const threshold=maxDelay/d,lo=1-jitter,hi=1+jitter;
      return Math.max(0,Math.min(1,(threshold-lo)/(hi-lo)));
    };
    const takeChance=(n,d,at)=>{
      if(!C||!W||typeof W.speed!=='function')return 0;
      const tx=(C.SHINY_TICK?.[n]||0)*MIN;
      if(!tx)return 0;
      if(C.SHINY_SURE?.[n])return 1;
      const tp=(Array.isArray(C.SHINY_TICK_P)?C.SHINY_TICK_P[n]:C.SHINY_TICK_P)||0;
      const tf=C.SHINY_TICK_FIRST?.[n]??tp,tr=C.SHINY_TICK_DECAY||0;
      const end=at+(C.SHINY_LIFE-5)*MIN;
      const top=C.SHINY_TARGET?.[n]?at+C.SHINY_TARGET[n]*MIN:Infinity;
      const ta=C.SHINY_AFTER??1;
      const speeds=new Map();
      const speed=(t)=>{ const h=Math.floor(t/HOUR); if(!speeds.has(h))speeds.set(h,W.speed(h*HOUR)||1); return speeds.get(h); };
      const minD=Array.isArray(C.SHINY_MIN)?C.SHINY_MIN[n]:C.SHINY_MIN;
      const slowD=Array.isArray(C.SHINY_SLOW)?C.SHINY_SLOW[n]:C.SHINY_SLOW;
      const first=Math.max(Number(minD)||0,d*(Number(slowD)||1))*MIN/(speed(at)||1);
      if(!(first>0))return 0;
      const ticks=(j)=>{
        const ts=[];
        let t=at+first*j;
        for(let k=0;k<2000&&t<=end;k++){ ts.push(t); t+=tx/(speed(t)||1); }
        return ts;
      };
      const chance=(j)=>{
        let miss=1;
        for(const [k,t] of ticks(j).entries()){
          const p=Math.min(1,Math.max(tp,tf*Math.pow(tr,k))*(t>top?ta:1));
          miss*=1-p;
          if(miss<=1e-12)break;
        }
        return 1-miss;
      };
      if(!(jitter>0))return chance(1);
      let sum=0;
      for(let j=1-jitter;j<1+jitter;){
        let dt=Infinity;
        for(const t of ticks(j))for(const b of [(Math.floor(t/HOUR)+1)*HOUR,end,top])if(b>t)dt=Math.min(dt,b-t);
        const j2=Math.min(1+jitter,j+(Number.isFinite(dt)?dt/first:1));
        if(!(j2>j))break;
        sum+=(j2-j)*chance((j+j2)/2);
        j=j2;
      }
      return sum/(2*jitter);
    };
    const hourLabel=(at)=>`${String(new Date(at).getHours()).padStart(2,'0')}:00`;
    const betterOffer=(a,b)=>{
      if(!b)return true;
      if(a.sure!==b.sure)return a.sure;
      if(a.heat!==b.heat)return a.heat>b.heat;
      if(a.delay!==b.delay)return a.delay<b.delay;
      if(a.plan.steps!==b.plan.steps)return a.plan.steps<b.plan.steps;
      if(a.plan.itemsUsed!==b.plan.itemsUsed)return a.plan.itemsUsed<b.plan.itemsUsed;
      return a.plan.finalId<b.plan.finalId;
    };
    const market={};
    try{
      if(typeof W.mood==='function')market.mood=Number(W.mood(now))||0;
      if(typeof W.moodLevel==='function')market.moodLevel=Number(W.moodLevel(now))||0;
      if(typeof W.speed==='function')market.speed=Number(W.speed(now))||0;
    }catch{}
    let daily=null;
    if(mode==='shiny'){
      try{
        const capsRaw=typeof W.caps==='function'?W.caps():null;
        const dayInfo=typeof W.day==='function'?W.day():null;
        if(Array.isArray(capsRaw)&&dayInfo&&Array.isArray(dayInfo.ns)){
          const today=dayInfo.d||'';
          const outs=(Array.isArray(S.worldOuts)?S.worldOuts:[]).filter(o=>o?.mon?.shiny&&(o.day||today)===today);
          const caps=[0,1,2].map(t=>Math.max(0,Number(capsRaw[t])||0));
          const used=[0,1,2].map(t=>(Number(dayInfo.ns[t])||0)+outs.filter(o=>tierOf(o.mon.id)===t).length);
          const left=[0,1,2].map(t=>Math.max(0,caps[t]-used[t]));
          daily={caps,used,left,today};
        }
      }catch{daily=null;}
    }
    const outTiers=[];
    let offerTotal=0,missingTotal=0;
    for(let tier=0;tier<3;tier++){
      if((tier===0&&excludeCommon)||(tier===1&&excludeUncommon))continue;
      if(dailyExchanged&&daily&&daily.left[tier]<=0)continue;
      const tlist=targetPools[tier],plans=plansByTier[tier],rows=[];
      const offerCount=originSpecies[tier].size;
      const missingCount=tlist.filter(t=>!t.owned&&(!excludeFav||!favSpecies.has(t.id))&&(!firstStageOnly||isFirstStage(t.id))).length;
      for(const target of tlist){
        if(excludeOwned&&target.owned)continue;
        if(excludeFav&&favSpecies.has(target.id))continue;
        if(firstStageOnly&&!isFirstStage(target.id))continue;
        let best=null;
        for(const plan of plans){
          if(plan.finalId===target.id)continue;
          let heat=0,d=null,sure=false;
          try{
            if(mode==='shiny'){
              heat=Number(W.shinyDemand(plan.offerMon,target.id))||0;
              if(heat<=0)continue;
              d=Number(W.delayMin(plan.offerMon,target.id));
              if(!Number.isFinite(d))continue;
              sure=!!(C?.SHINY_SURE?.[heat]);
            }else{
              d=Number(W.delayMin(plan.offerMon,target.id));
              if(!Number.isFinite(d))continue;
              heat=d<=5?3:d<=20?2:1;
              sure=normalChance(d)>=0.9999;
            }
          }catch{continue}
          const cand={plan,heat,delay:d,sure};
          if(betterOffer(cand,best))best=cand;
        }
        if(!best)continue;
        let curChance=0;
        if(mode==='shiny')curChance=best.sure?1:takeChance(best.heat,best.delay,now);
        else curChance=normalChance(best.delay);
        if(!(curChance>0))continue;
        let timing=null;
        if(mode==='shiny'){
          if(best.sure){
            timing={sure:true,current:1,bestIndex:0,bestAt:now,bestLabel:'现在',bestChance:1,startHour:new Date(now).getHours(),hourly:null};
          }else{
            const hourStart=Math.floor(now/HOUR)*HOUR;
            const vals=[Math.round(curChance*1000)/10];
            let bestIdx=0,bestAt=now,bestP=curChance;
            for(let i=1;i<24;i++){
              const at=hourStart+i*HOUR;
              const p=takeChance(best.heat,best.delay,at);
              vals.push(Math.round(p*1000)/10);
              if(p>bestP+1e-9){bestP=p;bestAt=at;bestIdx=i;}
            }
            const improve=bestP>curChance+0.005;
            timing={
              sure:false,current:Math.round(curChance*10000)/10000,
              bestIndex:improve?bestIdx:0,
              bestAt:improve?bestAt:now,
              bestLabel:improve?hourLabel(bestAt):'现在',
              bestChance:Math.round((improve?bestP:curChance)*10000)/10000,
              startHour:new Date(now).getHours(),
              hourly:vals,
            };
          }
        }
        const plan=best.plan;
        rows.push({
          id:target.id,name:target.name,tier,owned:target.owned,
          give:{
            id:plan.finalId,name:plan.finalName,level:plan.level,shiny:mode==='shiny',standard:!!plan.standard,
            originId:plan.originId,originName:plan.originName,originLevel:plan.originLevel,originUid:plan.standard?null:plan.originUid,
            route:plan.route,steps:plan.steps,itemsUsed:plan.itemsUsed,
          },
          best:{heat:best.heat,delay:Math.round(best.delay*100)/100,chance:Math.round(curChance*10000)/10000,sure:best.sure},
          timing,
        });
      }
      offerTotal+=offerCount;
      missingTotal+=missingCount;
      outTiers.push({tier,label:tierLabels[tier],offerCount,missingCount,rows});
    }
    if(!outTiers.length){
      return {
        ok:true,mode,scope,standard:scope==='dex',
        filters:{excludeOwned,excludeFav,excludeTeam,excludeRanked,firstStageOnly,dailyExchanged,excludeCommon,excludeUncommon},
        now,market,daily,offerCount:0,missingCount:0,tiers:[],
        notice:mode==='shiny'&&dailyExchanged&&daily?'今日异色交换次数已用完，对应稀有度已跳过；可以关闭「已交换次数」筛选查看全部。':'当前筛选下没有可统计的结果，请放宽筛选。',
      };
    }
    return {
      ok:true,mode,scope,standard:scope==='dex',
      filters:{excludeOwned,excludeFav,excludeTeam,excludeRanked,firstStageOnly,dailyExchanged,excludeCommon,excludeUncommon},
      now,market,daily,offerCount:offerTotal,missingCount:missingTotal,tiers:outTiers,
    };
  }

  async function tradePrepare(options){
    const G=NS?.Game,S=G?.S,W=NS?.WorldTrade;
    if(!S?.mons)return {error:'暂未读到游戏运行数据，请刷新游戏页。'};
    const mode=options?.mode==='shiny'?'shiny':'normal';
    const shiny=mode==='shiny';
    const targetId=Number(options?.targetId);
    if(!Number.isInteger(targetId)||targetId<=0||!G.DEX?.[targetId])return {error:'目标精灵无效，请刷新后重试。'};
    const give=options?.give&&typeof options.give==='object'?options.give:{};
    const filters=options?.filters&&typeof options.filters==='object'?options.filters:{};
    const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
    const waitFor=async(fn,timeout=3500,step=60)=>{
      const until=Date.now()+timeout;
      while(Date.now()<until){
        try{const v=fn();if(v)return v;}catch{}
        await sleep(step);
      }
      try{return fn()||null;}catch{return null;}
    };
    const closePicker=()=>{
      try{
        const modal=document.querySelector('#modal-root.open .ot-pickdlg:not(.out)');
        const x=modal?.querySelector('.dc-x');
        if(x)x.click();
      }catch{}
    };
    const tierOf=(id)=>{try{const t=Number(G.tierIndex?.(id));return t>=0&&t<=2?t:-1;}catch{return -1;}};
    const finalId=Number(give.id)||0,originId=Number(give.originId)||finalId;
    if(!finalId||!G.DEX?.[finalId])return {error:'推荐方案缺少挂出精灵信息，请刷新后重试。'};
    if(tierOf(finalId)!==tierOf(targetId))return {error:'推荐方案与目标稀有度不一致，请刷新后重试。'};
    if(shiny){
      try{
        const capsRaw=typeof W?.caps==='function'?W.caps():null;
        const dayInfo=typeof W?.day==='function'?W.day():null;
        if(Array.isArray(capsRaw)&&dayInfo&&Array.isArray(dayInfo.ns)){
          const today=dayInfo.d||'';
          const tier=tierOf(targetId);
          if(tier>=0){
            const outs=(Array.isArray(S.worldOuts)?S.worldOuts:[]).filter(o=>o?.mon?.shiny&&(o.day||today)===today);
            const used=(Number(dayInfo.ns[tier])||0)+outs.filter(o=>tierOf(o.mon.id)===tier).length;
            const cap=Math.max(0,Number(capsRaw[tier])||0);
            if(used>=cap)return {error:'今日该稀有度异色交换次数已用完，今天不能再发起这个稀有度的交换。'};
          }
        }
      }catch{}
    }
    let last=null;
    try{last=typeof G.roadLastUid==='function'?G.roadLastUid():null;}catch{}
    const teamUids=new Set(Array.isArray(S.team)?S.team:[]);
    const okMon=(m)=>{
      if(!m||m.id==null)return false;
      if(!!m.shiny!==shiny)return false;
      if(m.fav)return false;
      if(filters.excludeTeam&&teamUids.has(m.uid))return false;
      if(filters.excludeRanked&&Number(m.rank)>0)return false;
      try{if(typeof G.tradeBlock==='function'&&G.tradeBlock(m,{last}))return false;}catch{}
      return true;
    };
    const mons=Array.isArray(S.mons)?S.mons:[];
    let mon=null;
    if(give.originUid!=null&&Number(give.steps||0)===0){
      const exact=mons.find(m=>m&&m.uid===give.originUid&&+m.id===finalId&&okMon(m));
      if(exact)mon=exact;
    }
    if(!mon){
      const list=mons.filter(m=>m&&+m.id===finalId&&okMon(m));
      list.sort((a,b)=>(Number(b.level)||0)-(Number(a.level)||0));
      mon=list[0]||null;
    }
    if(!mon){
      const evolved=Number(give.steps||0)>0||originId!==finalId;
      if(evolved){
        const route=String(give.route||`${give.originName||''}→${give.name||''}`).trim();
        return {error:`这个方案需要先把 ${route} 进化后再挂出；请先在游戏里完成进化，再回来点「去交换」。`};
      }
      return {error:`你的 Box 里没有可交出的 ${give.originName||give.name||G.DEX?.[finalId]?.name||'精灵'}（可能已收藏、在队伍或冷却中）。`};
    }
    try{
      if(document.querySelector('#modal-root.open .modal:not(.out)'))return {error:'请先关闭游戏当前弹窗，再点「去交换」。'};
    }catch{}
    try{NS.App?.show?.('trade');}catch{}
    let screen=await waitFor(()=>{
      const el=document.querySelector('#screen-trade');
      return el&&el.classList.contains('active')?el:null;
    },2500);
    if(!screen)return {error:'未能打开游戏交换页面，请刷新游戏页后重试。'};
    if(!screen.querySelector('.ot-box.add.give')){
      try{NS.Screens?.trade?.render?.();}catch{}
      await sleep(120);
      screen=document.querySelector('#screen-trade');
    }
    const tabFor=()=>[...document.querySelectorAll('#screen-trade [data-ot-tab]')].find(b=>String(b.dataset.otTab||'')===(shiny?'1':''));
    let tab=tabFor();
    if(shiny&&!tab)return {error:'当前游戏界面没有异色交换页签（可能未开启世界交换或未登录）。'};
    if(tab&&!tab.classList.contains('on')){
      tab.click();
      await waitFor(()=>{
        const nt=tabFor();
        return nt&&nt.classList.contains('on')&&document.querySelector('#screen-trade .ot-box.add.give');
      },3000);
    }
    const addGive=await waitFor(()=>document.querySelector('#screen-trade .ot-box.add.give'),3500);
    if(!addGive)return {error:'当前交换页没有可用的挂单表单（可能挂单已满、市场维护中或未登录世界交换）。'};
    addGive.click();
    const pickerModal=await waitFor(()=>{
      const mods=[...document.querySelectorAll('#modal-root .ot-pickdlg:not(.out)')];
      return mods.find(m=>m.querySelector('.ot-cell'))||null;
    },8000);
    if(!pickerModal)return {error:'未能打开交出精灵的选择窗口，请刷新游戏页后重试。'};
    const findGiveCell=()=>{
      const cells=[...pickerModal.querySelectorAll('.ot-cell')];
      const matched=cells.filter(c=>{
        if(c.classList.contains('ot-wait')||c.disabled)return false;
        const img=c.querySelector('img[data-id]');
        return img&&Number(img.dataset.id)===Number(mon.id);
      });
      if(!matched.length)return null;
      const lv=Number(mon.level)||0;
      if(lv>0){
        const re=new RegExp('(?:^|\\D)'+lv+'(?:\\D|$)');
        const exact=matched.find(c=>re.test((c.title||'')+' '+(c.textContent||'')));
        if(exact)return exact;
      }
      return matched[0];
    };
    const giveCell=findGiveCell();
    if(!giveCell){
      closePicker();
      return {error:`没有在交换选择框里找到可交出的 ${G.DEX?.[mon.id]?.name||give.name||'精灵'}（可能被收藏、在队伍或交换冷却中）。`};
    }
    giveCell.click();
    const targetModal=await waitFor(()=>{
      const mods=[...document.querySelectorAll('#modal-root .ot-pickdlg:not(.out)')];
      for(const m of mods){
        if(m===pickerModal)continue;
        const cell=m.querySelector(`.ot-cell img[data-id="${targetId}"]`)?.closest('.ot-cell');
        if(cell&&!cell.classList.contains('ot-wait')&&!cell.disabled)return m;
      }
      return null;
    },9000);
    if(!targetModal){
      closePicker();
      return {error:`没有在目标选择框里找到 ${G.DEX?.[targetId]?.name||options?.targetName||'目标精灵'}（可能被地区或交换条件限制）。`};
    }
    const targetCell=[...targetModal.querySelectorAll('.ot-cell')].find(c=>{
      const img=c.querySelector('img[data-id]');
      return img&&Number(img.dataset.id)===targetId&&!c.classList.contains('ot-wait')&&!c.disabled;
    });
    if(!targetCell){
      closePicker();
      return {error:'没有找到可点的目标精灵。'};
    }
    targetCell.click();
    const confirm=await waitFor(()=>{
      const mods=[...document.querySelectorAll('#modal-root .ot-dlg:not(.ot-pickdlg):not(.out)')];
      return mods.find(m=>m.querySelector('.ot-pair'))||mods[0]||null;
    },5000);
    if(!confirm){
      closePicker();
      return {error:'双方已经选好，但确认窗口没有出现，请查看游戏交换页面。'};
    }
    const confirmBtn=confirm.querySelector('.modal-actions .primary, .modal-actions button.primary');
    if(confirmBtn?.disabled){
      return {ok:false,opened:true,error:'已打开确认窗口，但当前条件还不能发起（例如费用不足或今日次数已满），请在弹窗里查看提示。'};
    }
    return {ok:true,opened:true,message:'已打开确认窗口，请点击最后的「发起交换」按钮。'};
  }

  let legacyMine;
  const legacyOperations = new Set(['status', 'plan', 'recommend', 'stop', 'apply']);
  const calculationOperations=new Set(['status','plan','plan-ten','verify-ten','recommend','search-run','stop','apply','apply-preset','apply-ten','scenario','clear-ten','clear-slots']);
  const operations=new Set(['apply-preset','reports','raid-shinies','pokeblock','elite-box','elite-apply','elite-restore-bans','elite-leave-catch','elite-start-battle','elite-battle-state','candy-state','candy-feed','candy-stop','candy-auto-state','candy-auto-start','raid-auto-state','raid-auto-start','ban-list','ban-open','ban-clear-all','ban-stun-spore','craft-rank-check','eat-berry','zone-enter','trade-scan','trade-prepare','exact-loot','claim-all','auto-start','auto-stop','theme-record-apply','score-preset','score-save','score-reset','split-info','split-unmega','save-backup','save-restore','pachi-forecast','train-op','battle-op','ui-op']);
  window.addEventListener('message',event=>{
    if(event.source!==window||event.origin!==location.origin)return;
    const {type,id,op,bay,options,enabled,day,calculation}=event.data||{};
    operations.add('runtime-config');
    operations.add('scope-config');
    if(type==='spider-mine-resume-settings'){restoreMineTasks(enabled===true);return;}
    if(type==='pc-ch:eta-setting'){
      try { setUgReturnTime(enabled === true); } catch {}
      return;
    }
    const isCalculation=calculation===true&&calculationOperations.has(op);
    const isLegacy = isCalculation && event.data.legacy === true;
    if(type!=='pc-ch:r'||typeof id!=='string'||(!isCalculation&&!operations.has(op)))return;
    if(op==='train-op'||op==='battle-op'||op==='ui-op'){
      (async()=>{
        let data;
        try{
          const bridge=op==='train-op'?window.__pcgTrainBridge:op==='battle-op'?window.__pcgBattleBridge:window.__pcgUiBridge;
          if(!bridge||typeof bridge.handle!=='function')throw Error('界面服务尚未加载，请刷新页面后重试。');
          if(!nativeReady()&&!(op==='ui-op'&&options?.op==='help'))throw Error('暂未读到游戏运行数据，请刷新游戏页。');
          data=await bridge.handle(options||{});
        }catch(e){data={ok:false,error:String(e?.message||e)};}
        window.postMessage({type:'pc-ch:d',id,data},location.origin);
      })();
      return;
    }
    if(isCalculation&&op==='search-run'){
      (async()=>{
        let data;
        try{
          mineMonitoringActive=true;calculationActive=true;
          monitor();
          const scanDepth=[200,250,300,350,400].includes(Number(event.data.scanDepth))?Number(event.data.scanDepth):400;
          const excludedThemes=Array.isArray(event.data.excludedThemes)?event.data.excludedThemes.map(String):[];
          const excludedUids=Array.isArray(event.data.excludedUids)?event.data.excludedUids.map(String):[];
          const scope={excludedThemes,autoSkip:event.data.autoSkip===true,noBorrow:event.data.noBorrow===true,planMode:event.data.planMode,start150:false,fastMode:event.data.fastMode===true,legendPriority:event.data.legendPriority!==false,corePct:100,scanDepth,excludedUids,ten:false};
          data=await searchRunExact(scope,options||{});
        }catch(e){data={error:'模拟搜队失败：'+String(e?.message||e)};}
        window.postMessage({type:'pc-ch:d',id,data},location.origin);
      })();
      return;
    }
    const colorFeed=op==='pokeblock'&&options?.op==='feed';
    if(op==='candy-feed'||op==='elite-apply'||colorFeed||op==='raid-auto-start'||op==='trade-prepare'){
      (async()=>{
        let data;
        try{
          if(!nativeReady())data={error:'暂未读到游戏运行数据，请刷新游戏页。'};
          else if(op==='raid-auto-start')data=await raidAutoStart(options);
          else if(op==='trade-prepare')data=await tradePrepare(options);
          else if(colorFeed)data=await feedColorToMax(options);
          else data=op==='candy-feed'?await candyFeed(options):await applyEliteTeam(options);
        }catch{
          data={error:colorFeed?'喂养失败，请刷新重试。':op==='elite-apply'?'游戏队伍接口暂不可用，请刷新后重新模拟。':op==='raid-auto-start'?'开始异色团体战失败，请刷新后重试。':op==='trade-prepare'?'打开交换页失败，请刷新游戏页后重试。':'喂糖失败，请刷新重试。'};
        }
        window.postMessage({type:'pc-ch:d',id,data},location.origin);
      })();
      return;
    }
    let data;
    try{
      if(op==='elite-box')data=eliteBox(options);
      else if(op==='candy-stop'){candyFeedCancelled=true;rememberMine('candy',null);data={cancelled:true};}
      else if(!nativeReady())data={error:isCalculation?'计算版尚未读到游戏数据，请刷新官网并打开游戏内的地下通道。':'暂未读到游戏运行数据，请刷新游戏页。'};
      else if(op==='candy-state')data=candyState();
      else if(op==='candy-auto-state')data=candyAutoState();
      else if(op==='candy-auto-start')data=candyAutoStart(options);
      else if(op==='raid-auto-state')data=raidAutoState(options);
      else if(op==='ban-list')data=banList();
      else if(op==='ban-open')data=banOpen(options);
      else if(op==='ban-clear-all')data=banClearAll();
      else if(op==='ban-stun-spore')data=banStunSpore(options);
      else if(op==='craft-rank-check')data=craftRankCheck();
      else if(op==='eat-berry')data=eatBerryForFam(options);
      else if(op==='elite-start-battle')data=eliteStartBattle(options);
      else if(op==='elite-battle-state')data=eliteBattleState();
      else if(op==='elite-restore-bans')data=restoreEliteTempBans();
      else if(op==='elite-leave-catch')data=eliteLeaveChromaCatch(options);
      else if(op==='zone-enter')data=zoneEnter(options);
      else if(op==='raid-shinies')data=todayRaidShinies();
      else if(op==='pokeblock')data=pokeblockRead(options);
      else if(op==='trade-scan')data=tradeScan(options);
      else if(op==='exact-loot')data=ugExactLoot(options||{});
      else if(op==='claim-all')data=ugClaimAll();
      else if(op==='auto-start')data=mineAutoStart(options?.scope||options||{});
      else if(op==='auto-stop')data=mineAutoStop();
      else if(op==='scope-config'){
        const noBorrow=options?.scope?.noBorrow===true;
        mineAuto.scope=mineScope({...options?.scope,noBorrow},mineAuto.scope);
        if(ugJob && !ugMatches({...ugJob,rulesSig:ugRulesSig(),scoreSig:ugScoreSig()},mineAuto.scope))ugJob.stop=true;
        mineAuto.fail=0;
        if(mineAuto.on)mineAuto.status='排班设置已更新，正在重排…';
        mineAutoPersist();data={ok:true,auto:mineAutoState()};
      }
      else if(op==='runtime-config')data=window.__pcgUgRuntime?.configure(options)||{error:'地下控制器尚未载入'};
      else if(op==='theme-record-apply')data=ugApplyThemeRecord(options?.themeKey,options?.idx,options?.bay);
      else if(op==='score-preset'){try{window.PcgMineScore?.preset?.(options?.name);}catch{}data={ok:true};}
      else if(op==='score-save'){try{window.PcgMineScore?.save?.(options?.cfg);}catch{}data={ok:true};}
      else if(op==='score-reset'){try{window.PcgMineScore?.reset?.();}catch{}data={ok:true};}
      else if(op==='split-info')data=ugSplitInfo();
      else if(op==='split-unmega')data=ugSplitUnmega(options);
      else if(op==='save-backup')data=ugSaveBackup();
      else if(op==='save-restore')data=ugSaveRestore(options);
      else if(op==='pachi-forecast')data=ugPachiForecast();
      else if(op==='reports'){
        mineMonitoringActive=true;
        monitor();
        data=readMineReports(typeof day==='string'?day:'');
      }
      else if (isLegacy) {
        if (!legacyOperations.has(op)) throw Error('旧版不支持此操作');
        legacyMine ||= window.SpiderCreateLegacyMine(NS, { ADV, trainerKey, shinyBase, store, ugSbCall });
        data = legacyMine.handle(event.data, !!ugJob);
      }
      else if(isCalculation){
        mineMonitoringActive=true;
        calculationActive=true;
        monitor();
        if(op==='stop' && (typeof event.data.ten!=='boolean' || (ugJob && !!ugJob.ten===event.data.ten))){
          if(ugJob)ugJob.stop=true;
          if(typeof event.data.ten!=='boolean')legacyMine?.stop();
          rememberMine('mine',null);
        }
        const corePct=100;
        const scanDepth=[200,250,300,350,400].includes(Number(event.data.scanDepth))?Number(event.data.scanDepth):400;
        const deepMode=['auto','allow','exclude'].includes(event.data.deepMode)?event.data.deepMode:'allow';
        const excludedThemes=Array.isArray(event.data.excludedThemes)?event.data.excludedThemes.map(String):[];
        const autoSkip=event.data.autoSkip===true||deepMode==='auto';
        const excludedUids=Array.isArray(event.data.excludedUids)?event.data.excludedUids.map(String):[];
        const scope={deepMode,excludedThemes,autoSkip,noBorrow:event.data.noBorrow===true,planMode:event.data.planMode,start150:false,fastMode:false,legendPriority:event.data.legendPriority!==false,corePct,scanDepth,excludedUids,ten:event.data.ten===true||op==="plan-ten"||op==="verify-ten"};
        let blocked='';
        if(['plan','plan-ten','recommend','verify-ten'].includes(op)){
          if(ugJob && !!ugJob.ten!==scope.ten)blocked='另一项排班正在计算，请等它结束后再开始。';
          else if(legacyMine?.busy())blocked='旧版地下通道正在计算，请等它结束。';
          else if(ugOpen()){
            if(op==='verify-ten')void verifyTenTrip(scope);
            else void startSearch(op==='plan-ten'?'plan':op,scope,op==='plan-ten');
          }
        }
        const clearing=op==='clear-ten'||op==='clear-slots';
        const clearBlocked=clearing&&ugJob&&!!ugJob.ten===(op==='clear-ten');
        if(clearing&&!clearBlocked)clearSavedSchedule(op==='clear-ten');
        if(op==='scenario'){
          const best=ugResults.ten, scs=best?.plan?.schedules?.scenarios, stNow=ugState();
          if(best&&stNow&&best.day===stNow.day&&best.plan?.ten&&Array.isArray(scs)&&scs.length&&ugMatches(best,scope)){
            const idx=Math.max(0,Math.min(scs.length-1,Math.floor(Number(options?.scenario)||0)));
            if(best.plan.scenario!==idx){best.plan.scenario=idx;ugSavePlan(owner,best);}
          }
        }
        if(op==='apply'||op==='apply-preset'||op==='apply-ten'){
          const allowed=Number.isInteger(bay)&&bay>=0&&bay<12&&NS.TabLock?.mine?.()!==false;
          const start=Number(event.data.start);
          const ok=allowed&&!ugJob&&(op==='apply'
            ? ugApply(bay,scope,Number.isInteger(start)&&start>0?start:null,event.data.runN)
            : op==='apply-ten'?ugApplyTenAction(bay,scope,options)
            : ugApplyCalculationPreset(bay,options?.uids,options?.start,scope));
          notice=ok?(op==='apply-ten'?'已应用该趟队伍和起始层，出发仍由你确认。':'已应用队伍，出发仍由你确认。')
            :(op==='apply-ten'?'无法应用：栏位、队伍、出发序号或矿道主题已变化，请点「核验本趟」或重新计算。':'无法应用，请刷新计划并检查栏位与精灵状态。');
        }
        data=snapshot(typeof day==='string'?day:'',scope);
        if(blocked)data.notice=blocked;
        if(clearing)data.notice=clearBlocked?'请先停止当前排班计算，再清空保存方案。':'';
      }
      else if(op==='apply-preset'){
        const allowed=Number.isInteger(bay)&&bay>=0&&bay<12&&NS.TabLock?.mine?.()!==false;
        const ok=allowed&&ugApplyPreset(bay,options?.uids,options?.start,options);
        data={ok,notice:ok?'已应用队伍与起始层，出发仍由你确认。':'无法应用。请检查趟次、主题、起始层、栏位和精灵状态。'};
      }
    }catch{
      const error=op==='elite-apply'?'游戏队伍接口暂不可用，请刷新后重新模拟。':
        op==='raid-shinies'?'团体战名单暂不可用':op==='pokeblock'?'宝可方块数据暂不可用。':'地下通道数据暂时不可用，请打开游戏内地下通道后重试。';
      data={error};
    }
    window.postMessage({type:'pc-ch:d',id,data},location.origin);
  });

  // ---- 培育屋「寄放中」满级经验时间显示（严格按游戏原版 pensionTick / feedFamily 规则推算） ----
  let penEtaObserver=null, penEtaScreen=null, penEtaSnapshot=null;
  function formatPenEta(ms){
    if(!Number.isFinite(ms)||ms<=0)return '距满级 00:00';
    const totalMin=Math.max(0,Math.ceil(ms/60000));
    const h=Math.floor(totalMin/60);
    const m=totalMin%60;
    return '距满级 '+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');
  }
  function calcPenMonEta(slot,allSlots){
    const G=NS?.Game, P=NS?.CONFIG?.PENSION;
    const mon=slot?.mon;
    if(!G||!P||!mon)return null;
    if(typeof G.eggMaker==='function'&&G.eggMaker(mon))return null;
    if(Number(mon.level)>=100)return {ms:0,max:true};
    if(typeof G.candyXp!=='function'||typeof G.xpForNext!=='function')return null;
    const famId=typeof G.candyFamily==='function'?G.candyFamily(mon.id):mon.id;
    const col=typeof G.collection==='function'?G.collection(mon.reg):(G.S?.mons||[]);
    const shinyMult=Number(P.SHINY_CANDY_MULT)||10;
    const tickMs=(Number(P.CANDY_MIN)||5)*60000;
    // 统计同家族同地区寄放在培育屋里的全部贡献者（闪光 ×10，普通 ×1）
    let totalVo=0;
    for(const s of allSlots){
      const m=s?.mon;
      if(!m||(typeof G.eggMaker==='function'&&G.eggMaker(m)))continue;
      const fId=typeof G.candyFamily==='function'?G.candyFamily(m.id):m.id;
      if(fId===famId&&m.reg===mon.reg)totalVo+=m.shiny?shinyMult:1;
    }
    if(totalVo<=0)totalVo=mon.shiny?shinyMult:1;

    // 逐轮模拟（每 5 分钟一轮）：candyXp 随当前等级动态增长，且同家族其他成员先满级后剩余成员平分比例自动提升
    const members=[];
    let target=null;
    for(const m of (Array.isArray(col)?col:[])){
      if(!m||Number(m.level)>=100)continue;
      const fId=typeof G.candyFamily==='function'?G.candyFamily(m.id):m.id;
      if(fId!==famId)continue;
      const rec={mon:m,lv:Math.max(1,Math.floor(Number(m.level)||1)),xp:Math.max(0,Number(m.xp)||0),isTarget:m.uid===mon.uid};
      members.push(rec);
      if(rec.isTarget)target=rec;
    }
    if(!target){
      target={mon,lv:Math.max(1,Math.floor(Number(mon.level)||1)),xp:Math.max(0,Number(mon.xp)||0),isTarget:true};
      members.push(target);
    }

    let ticks=0;
    const MAX_TICKS=10000;
    while(target.lv<100&&ticks<MAX_TICKS){
      const active=members.filter(m=>m.lv<100);
      if(!active.length)break;
      ticks++;
      const nActive=active.length;
      for(const m of active){
        const baseXp=Number(G.candyXp({...m.mon,level:m.lv}))||0;
        const gain=Math.round(baseXp*totalVo/nActive);
        if(gain<=0){
          if(m.isTarget)return null;
          continue;
        }
        m.xp+=gain;
        while(m.lv<100){
          const need=Number(G.xpForNext(m.lv,m.mon))||0;
          if(need<=0||m.xp<need)break;
          m.xp-=need;
          m.lv++;
        }
      }
    }
    if(target.lv<100)return null;
    const now=typeof G.time==='function'?G.time():Date.now();
    const lastTick=Number(G.S?.pension?.tick)||now;
    const liveDelta=Math.max(0,Math.min(tickMs,now-lastTick));
    const carried=Math.max(0,Math.min(tickMs,(Number(slot.candy)||0)+liveDelta));
    const totalMs=Math.max(0,ticks*tickMs-carried);
    return {ms:totalMs,max:false};
  }
  function updatePenXpEta(){
    if(document.hidden)return;
    const enabled=document.documentElement.dataset.spiderPenXpEta==='1';
    const screen=document.getElementById('screen-pension');
    if(screen!==penEtaScreen){ penEtaScreen=screen; penEtaSnapshot=null; }
    if(!enabled||!screen||!screen.classList.contains('active')){
      penEtaSnapshot=null;
      if(!enabled&&screen)screen.querySelectorAll('.spider-pen-eta').forEach(tag=>tag.remove());
      return;
    }
    const res=screen.querySelector('#pen-res');
    if(!res||!nativeReady())return;
    const now=Date.now();
    try{
      if(!penEtaSnapshot){
        if(NS.CatchUp?.held)return;
        const slots=Array.isArray(NS.Game.S.pension?.mons)?NS.Game.S.pension.mons:[];
        penEtaSnapshot=new Map();
        for(const slot of slots){
          const uid=slot?.mon?.uid;
          const info=uid?calcPenMonEta(slot,slots):null;
          if(info)penEtaSnapshot.set(String(uid),{end:now+info.ms,max:info.max});
        }
      }
      for(const card of res.querySelectorAll('.pen-res[data-uid]')){
        const name=card.querySelector('.meta > b');
        if(!name)continue;
        const info=penEtaSnapshot.get(card.dataset.uid);
        let tag=name.querySelector('.spider-pen-eta');
        if(!info){
          tag?.remove();
          continue;
        }
        const text=info.max?'已满级':formatPenEta(info.end-now);
        const cls='spider-pen-eta'+(info.max?' is-max':'');
        if(!tag){
          tag=document.createElement('span');
          tag.className=cls;
          tag.textContent=text;
          name.appendChild(tag);
        }else if(tag.textContent!==text){
          tag.textContent=text;
        }
      }
    }catch{}
  }
  window.addEventListener('spider-pen-eta-toggle',updatePenXpEta);
  setInterval(updatePenXpEta,1000);
})();

(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const pcgQuery = new URLSearchParams(location.search);
  const pcgEmbed = pcgQuery.has('pcg');
  const pcgGroup = pcgEmbed ? (pcgQuery.get('group') || 'single') : '';
  const pcgMod = pcgEmbed ? (pcgQuery.get('mod') || '') : '';
  const PCG_GROUPS = { cultivate: ['pokeblock','candy','craft','egg','trade','split','sell'], optimize: ['filter','ban'] };
  const pcgSub = pcgEmbed ? (pcgQuery.get('sub') || '') : '';
  const pcgAllowed = pcgEmbed ? (pcgGroup === 'single' ? [pcgMod || 'elite'] : (PCG_GROUPS[pcgGroup] || null)) : null;
  const list = byId('list');
  const search = byId('search');
  const rewardSwitch=byId('auto-confirm-reward');
  rewardSwitch.onchange=async()=>{
    rewardSwitch.disabled=true;
    try{await chrome.storage.local.set({megaAutoConfirmReward:rewardSwitch.checked});}
    catch{rewardSwitch.checked=!rewardSwitch.checked;}
    finally{rewardSwitch.disabled=false;}
  };
  const autoOptimizeBtn=byId('auto-optimize-raid');
  let autoOptimizeRaid=true;
  autoOptimizeBtn.onclick=async()=>{
    const next=!autoOptimizeRaid;
    autoOptimizeRaid=next;
    autoOptimizeBtn.setAttribute('aria-pressed',String(next));
    try{await chrome.storage.local.set({megaAutoOptimizeRaid:next});}
    catch{
      autoOptimizeRaid=!next;
      autoOptimizeBtn.setAttribute('aria-pressed',String(autoOptimizeRaid));
    }
  };
  const autoBerryBtn=byId('auto-eat-berry');
  let autoEatBerry=false;
  const compactToggleBtn=byId('mega-compact-toggle');
  let compactView=false;
  if(compactToggleBtn){
    compactToggleBtn.onclick=()=>{
      compactView=!compactView;
      compactToggleBtn.setAttribute('aria-pressed',String(compactView));
      list.classList.toggle('is-compact',compactView);
      fingerprint='';
      cardsFingerprint='';
      render();
      void chrome.storage.local.set({megaCompactView:compactView}).catch(()=>{});
    };
  }
  window.spiderConfirm=(title,message)=>new Promise(resolve=>{
    const dlg=document.getElementById('spider-confirm');
    const tEl=document.getElementById('spider-confirm-title');
    const mEl=document.getElementById('spider-confirm-msg');
    const cancelBtn=document.getElementById('spider-confirm-cancel');
    const goBtn=document.getElementById('spider-confirm-go');
    if(!dlg||!tEl||!mEl||!cancelBtn||!goBtn){resolve(true);return;}
    tEl.textContent=title||'请确认';
    mEl.textContent=message||'';
    const done=ok=>{
      cancelBtn.onclick=null;
      goBtn.onclick=null;
      dlg.oncancel=null;
      if(dlg.open)dlg.close();
      resolve(ok);
    };
    cancelBtn.onclick=()=>done(false);
    goBtn.onclick=()=>done(true);
    dlg.oncancel=e=>{e.preventDefault();done(false);};
    dlg.showModal();
  });
  if(autoBerryBtn){
    autoBerryBtn.onclick=async()=>{
      const next=!autoEatBerry;
      if(next&&!(await window.spiderConfirm('开启自动吃果', '此功能可能造成大量果子浪费，谨慎使用。')))return;
      autoEatBerry=next;
      autoBerryBtn.setAttribute('aria-pressed',String(next));
      try{await chrome.storage.local.set({megaAutoEatBerry:next});}
      catch{
        autoEatBerry=!next;
        autoBerryBtn.setAttribute('aria-pressed',String(autoEatBerry));
      }
    };
  }
  const sortButtons=document.querySelectorAll('[data-queue-sort]');
  const domain = /^https:\/\/pokecatch-online\.(app|pages\.dev|netlify\.app)\//;
  const sources=window.MegaSources;
  const {canQueue,orderQueue,matchesPrediction,geodeKeys:geodes}=window.MegaStoneRules;
  const geodeKeys=new Set(geodes);
  const eventVariants=new Map(sources.raids.map(event=>[event.key,event.shiny?['shiny']:['normal','shiny']]));
  for(const stone of window.MEGA_STONES){
    if(stone.s.some(source=>source.t==='raid'))eventVariants.set(stone.k,['normal','shiny']);
  }
  const names = new Map(window.MEGA_STONES.map(stone => [stone.k,stone.z]));
  const variantLabel={normal:'普通',shiny:'异色'};
  const targetId=target=>target.key+':'+target.variant;
  const labels = {fixed:'获取固定奖励',raid:'一键挑战',wild:'一键刷取',spot:'一键刷取',geode:'开启至尊晶洞',nursery:'开始孵化',pusher:'开启自动投币',weekly:'挑战本周 Mega',tower:'挑战对战塔'};
  const floating=window.parent!==window;
  const referrerOrigin=(()=>{try{return document.referrer?new URL(document.referrer).origin:''}catch{return ''}})();
  const hostOrigin=floating?((referrerOrigin&&referrerOrigin===location.origin)?referrerOrigin:(location.ancestorOrigins?.[0]||referrerOrigin)):'';
  const nestedPanel = pcgEmbed && !!referrerOrigin && referrerOrigin === location.origin;
  let embedVisible = !pcgEmbed || nestedPanel;
  window.pcgEmbedVisible = () => embedVisible;
  window.addEventListener('message', event => {
    if (event.source !== window.parent || !event.data || event.data.type !== 'pcg-embed-visibility') return;
    const vis = event.data.visible !== false;
    if (vis === embedVisible) return;
    embedVisible = vis;
    // 隐藏/显示嵌套子面板，避免隐藏模块继续轮询
    try { document.querySelectorAll('iframe').forEach(frame => { try { frame.contentWindow?.postMessage({ type: 'pcg-embed-visibility', visible: vis }, '*'); } catch (_) {} }); } catch (_) {}
    if (vis) {
      if (!chapterModule.hidden) chapterPanel?.refresh?.();
      if (!dexModule.hidden) {
        if (dexTab === 'shiny') shinyDexPanel?.refresh?.();
        else if (dexTab === 'automega') {
          void (async () => {
            const r = await send(filter === 'overview' ? 'mega-overview' : 'mega-status');
            if (!dexModule.hidden && dexTab === 'automega') sync(r);
          })();
        } else dexPanel?.refresh?.();
      }
      if (!shinyModule.hidden) shinyPanel?.refresh?.();
      if (!battleModule.hidden) battlePanel?.refresh?.();
      if (!trainModule.hidden) trainPanel?.refresh?.();
      if (!splitModule.hidden) splitPanel?.refresh?.();
      if (!sellModule.hidden) sellPanel?.refresh?.();
      if (!mineModule.hidden) mine?.refresh?.();
      void poll();
    }
  });
  const replies=new Map();
  let messageId=0;
  let tab;
  let filter='all';
  let variantFilter='both';
  let state;
  let fingerprint='';
  let cardsFingerprint='';
  let busy=false;
  let targets=[];
  let queueSort={interleave:false,cycleInterleave:false,giant:false,weather:false,shiny:false,direction:''};
  let overviewSort={col:'default',dir:'asc'};
  let dragTarget='';
  let renderedEntries=[];
  let visibleTargets=[];
  let allTargets=[];
  let savedView=null;
  let viewSaveTimer;
  let panelExposed=true;
  let lastActiveKey=null;
  const megaModule=byId('mega-module');
  const splitModule=byId('split-module');
  const casinoModule=byId('casino-module');
  const mineModule=byId('mine-module');
  const blockModule=byId('pokeblock-module');
  const eliteModule=byId('elite-module');
  const trainModule=byId('train-module');
  const battleModule=byId('battle-module');
  const chapterModule=byId('chapter-module');
  const dexModule=byId('dex-module');
  const shinyModule=byId('shiny-module');
  const craftModule=byId('craft-module');
  const loopModule=byId('loop-module');
  const candyModule=byId('candy-module');
  const filterModule=byId('filter-module');
  const banModule=byId('ban-module');
  const eggModule=byId('egg-module');
  const tradeModule=byId('trade-module');
  const sellModule=byId('sell-module');
  const railEditModule=byId('rail-edit-module');
  const craft=window.SpiderCraftPanel.setup(send);
  const loop=window.SpiderLoopPanel.setup(send);
  const candy=window.SpiderCandyPanel.setup(send);
  const filterPanel=window.SpiderFilterPanel.setup(send);
  const banPanel=window.SpiderBanPanel.setup(send);
  const eggPanel=window.SpiderEggPanel.setup(send);
  const tradePanel=window.SpiderTradePanel.setup(send);
  const sellPanel=window.SpiderSellPanel.setup(send);
  const elitePanel=window.PcgTaskPanel.setup(send,{resume:floating});
  const settingsFile=window.SpiderSettingsFile.setup(send);
  const resumeTasks=byId('total-plan-resume');
  const keepAliveTasks=byId('total-plan-keepalive');
  const keepAwakeTasks=byId('total-plan-keepawake');
  const stopTasks=byId('total-plan-stop');
  const planStatus=byId('total-plan-status');
  const resumeKey='spiderRefreshResume';
  const keepAliveKey='spiderKeepTabAlive';
  const keepAwakeKey='spiderKeepSystemAwake';
  const stopKey='spiderStopAllTasksAt';
  function showPlanStatus(text){
    planStatus.textContent=text;
  }
  void chrome.storage.local.get([resumeKey,keepAliveKey,keepAwakeKey]).then(values=>{
    resumeTasks.checked=values[resumeKey]===true;
    resumeTasks.disabled=false;
    keepAliveTasks.checked=values[keepAliveKey]===true;
    keepAliveTasks.disabled=false;
    keepAwakeTasks.checked=values[keepAwakeKey]===true;
    keepAwakeTasks.disabled=false;
  }).catch(()=>showPlanStatus('暂时无法读取总计划设置'));
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(changes[resumeKey])resumeTasks.checked=changes[resumeKey].newValue===true;
    if(changes[keepAliveKey])keepAliveTasks.checked=changes[keepAliveKey].newValue===true;
    if(changes[keepAwakeKey])keepAwakeTasks.checked=changes[keepAwakeKey].newValue===true;
  });
  const bindPlanSwitch=(input,key,label)=>{
    input.onchange=async()=>{
      try{await chrome.storage.local.set({[key]:input.checked});}
      catch{input.checked=!input.checked;showPlanStatus(label+'设置未保存');}
    };
  };
  bindPlanSwitch(resumeTasks,resumeKey,'刷新接续');
  bindPlanSwitch(keepAliveTasks,keepAliveKey,'标签页保活');
  bindPlanSwitch(keepAwakeTasks,keepAwakeKey,'系统唤醒');
  stopTasks.onclick=async()=>{
    stopTasks.animate(
      [{backgroundColor:'#f5c4bf'}, {backgroundColor:getComputedStyle(stopTasks).backgroundColor}],
      {duration:360,easing:'ease-out'}
    );
    stopTasks.disabled=true;
    showPlanStatus('正在中止自动化任务…');
    try{
      await chrome.storage.local.set({[stopKey]:Date.now()});
      showPlanStatus('已发出全任务中止指令');
    }catch{showPlanStatus('中止指令未发送，请重试');}
    finally{stopTasks.disabled=false;}
  };
  const block=window.MegaPokeblockPanel.setup(send);
  const splitPanel=window.PcgSplitPanel.setup(send);
  const trainPanel=window.PcgTrainPanel.setup(send);
  const battlePanel=window.PcgBattlePanel.setup(send);
  const chapterPanel=window.PcgLegacyPanel.mount(send,'chapter',byId('chapter-root'),chapterModule);
  const dexPanel=window.PcgLegacyPanel.mount(send,'dex',byId('dex-root'),dexModule);
  const shinyDexPanel=window.SpiderShinyDexPanel.setup(send);
  const dexTabButtons=[...document.querySelectorAll('[data-dex-tab]')];
  const shinyDexPage=byId('shiny-dex-page');
  const dexLegacyWrap=byId('dex-legacy-wrap');
  const dexMegaWrap=byId('dex-mega-wrap');
  const megaHome=megaModule.parentNode;
  const megaHomeNext=megaModule.nextSibling;
  let megaInDex=false;
  function setMegaInDex(on){
    if(on){
      if(dexMegaWrap&&megaModule.parentNode!==dexMegaWrap){dexMegaWrap.appendChild(megaModule);megaInDex=true;}
      megaModule.hidden=false;
      const title=byId('mega-title');if(title)title.textContent='Mega 石自动刷';
    }else if(megaInDex){
      if(megaHome){if(megaHomeNext&&megaHomeNext.parentNode===megaHome)megaHome.insertBefore(megaModule,megaHomeNext);else megaHome.appendChild(megaModule);}
      megaInDex=false;
      megaModule.hidden=true;
    }
  }
  let dexTab='shiny';
  try{dexTab=localStorage.getItem('pcgDexTab')||'shiny';}catch{}
  function showDexTab(tab){
    dexTab=['mons','shiny','stones','automega'].includes(tab)?tab:'shiny';
    try{localStorage.setItem('pcgDexTab',dexTab);}catch{}
    for(const b of dexTabButtons)b.setAttribute('aria-pressed',String(b.dataset.dexTab===dexTab));
    if(dexModule.hidden)return;
    const auto=dexTab==='automega';
    if(shinyDexPage)shinyDexPage.hidden=dexTab!=='shiny';
    if(dexLegacyWrap)dexLegacyWrap.hidden=dexTab==='shiny'||auto;
    if(dexMegaWrap)dexMegaWrap.hidden=!auto;
    setMegaInDex(auto);
    try{if(window.parent!==window)window.parent.postMessage({type:'pcg-dex-tab-state',tab:dexTab},hostOrigin||'*');}catch{}
    if(auto){
      fingerprint='';cardsFingerprint='';
      render();
      void send('mega-mine-ui-op',{options:{op:'setview',page:'dex',view:'automega'}}).catch(()=>{});
      void (async()=>{
        const r=await send(filter==='overview'?'mega-overview':'mega-status');
        if(!dexModule.hidden&&dexTab==='automega')sync(r);
      })();
      return;
    }
    const want=dexTab;
    const apply=async()=>{
      if(dexModule.hidden||dexTab!==want)return;
      const r=await send('mega-mine-ui-op',{options:{op:'setview',page:'dex',view:want}});
      if(dexModule.hidden||dexTab!==want)return;
      if(!r||r.ok===false){setTimeout(()=>void apply(),400);return;}
      if(want==='shiny'){void shinyDexPanel?.refresh?.();}
      else{void dexPanel?.refresh?.();}
    };
    void apply();
  }
  for(const b of dexTabButtons)b.onclick=()=>showDexTab(b.dataset.dexTab);
  window.addEventListener('message',event=>{
    if(event.source!==window.parent||!event.data||event.data.type!=='pcg-dex-tab')return;
    if(event.origin!==hostOrigin&&event.origin!==location.origin)return;
    const tab=String(event.data.tab||'');
    if(['mons','shiny','stones','automega'].includes(tab))showDexTab(tab);
  });
  showDexTab(dexTab);
  const shinyPanel=window.PcgLegacyPanel.mount(send,'shiny',byId('shiny-root'),shinyModule);
  const mine=window.PcgMinePanel.setup(send);
  let raidRequestedAt=-Infinity;
  async function refreshRaidShinies(){
    if(performance.now()-raidRequestedAt<15000)return;
    raidRequestedAt=performance.now();
    const response=await send('mega-raid-shinies');
    const message=response?.mons?.length?response.mons.map(mon=>mon.name).join(' '):
      response?.error|| (response?'今日暂无名单':'等待游戏载入');
    const strip=byId('today-raid-shinies');
    if(strip.textContent!==message)strip.textContent=message;
  }
  const casino=window.MegaCasinoPanel.setup(send);
  const modules=[
    {key:'mega',el:megaModule,button:byId('toggle-mega')},
    {key:'split',el:splitModule,button:byId('toggle-split')},
    {key:'chapter',el:chapterModule,button:byId('toggle-chapter')},
    {key:'dex',el:dexModule,button:byId('toggle-dex')},
    {key:'shiny',el:shinyModule,button:byId('toggle-shiny')},
    {key:'casino',el:casinoModule,button:byId('toggle-casino')},
    {key:'mine',el:mineModule,button:byId('toggle-mine')},
    {key:'pokeblock',el:blockModule,button:byId('toggle-pokeblock')},
    {key:'elite',el:eliteModule,button:byId('toggle-elite')},
    {key:'battle',el:battleModule,button:byId('toggle-battle')},
    {key:'train',el:trainModule,button:byId('toggle-train')},
    {key:'craft',el:craftModule,button:byId('toggle-craft')},
    {key:'loop',el:loopModule,button:byId('toggle-loop')},
    {key:'candy',el:candyModule,button:byId('toggle-candy')},
    {key:'filter',el:filterModule,button:byId('toggle-filter')},
    {key:'ban',el:banModule,button:byId('toggle-ban')},
    {key:'egg',el:eggModule,button:byId('toggle-egg')},
    {key:'trade',el:tradeModule,button:byId('toggle-trade')},
    {key:'sell',el:sellModule,button:byId('toggle-sell')},
    {key:'railEdit',el:railEditModule,button:byId('toggle-rail-edit')},
    {key:'totalPlan',el:byId('total-plan-module'),button:byId('toggle-total-plan')},
  ];
  const railCustom=window.SpiderRailCustom.setup(modules);
  if(pcgEmbed){
    document.documentElement.classList.add('pcg-embed');
    document.body.classList.add('pcg-embed');
    if(pcgSub) document.body.classList.add('pcg-sub-'+pcgSub.replace(/[^a-z0-9_-]/gi,''));
    if(pcgMod) document.body.classList.add('pcg-mod-'+pcgMod.replace(/[^a-z0-9_-]/gi,''));
    if(pcgAllowed){
      for(const m of modules){ if(!pcgAllowed.includes(m.key)){ m.button.style.display='none'; m.el.hidden=true; } }
      if(pcgGroup==='single'){ document.body.classList.add('pcg-single'); const rail=document.querySelector('.module-rail'); if(rail)rail.style.display='none'; }
    }
  }
  let modulePosition;
  let moduleChanged=false;
  function openModule(name){
    if(name!=='dex'&&megaInDex)setMegaInDex(false);
    const megaWasOpen=!megaModule.hidden;
    if(megaWasOpen&&name!=='mega'){
      modulePosition=readPosition();
      saveView();
    }
    for(const {key,el,button} of modules){
      el.hidden=key!==name;
      button.setAttribute('aria-expanded',String(!el.hidden));
    }
    railCustom.setEditing(name==='railEdit');
    if(name==='mega'&&!megaWasOpen){
      fingerprint='';
      render();
      if(modulePosition)applyPosition(modulePosition);
    }
    if(name==='elite')void elitePanel?.onOpen?.();
    if(name==='split')void splitPanel?.refresh?.();
    if(name==='chapter')void chapterPanel?.refresh?.();
    if(name==='dex')showDexTab(dexTab);
    if(name==='shiny')void shinyPanel?.refresh?.();
    if(name==='battle')void battlePanel?.refresh?.();
    if(name==='train')void trainPanel?.refresh?.();
    if(name==='casino')void casino.refresh();
    if(name==='mine')void mine?.refresh?.();
    if(name==='pokeblock')void block.refresh();
    if(name==='craft')void craft.refresh();
    if(name==='loop')void loop.refresh();
    if(name==='candy')void candy.refresh();
    if(name==='filter')void filterPanel.refresh();
    if(name==='ban')void banPanel.refresh();
    if(name==='egg')void eggPanel.refresh();
    if(name==='trade')void tradePanel.refresh();
    if(name==='sell')void sellPanel.refresh();
    if(name==='totalPlan')void settingsFile.refresh?.();
  }
  function chooseModule(name){
    moduleChanged=true;
    openModule(name);
    void chrome.storage.local.set({megaOpenModule:name});
  }
  // 同一常驻 iframe 在原模块与自动入口之间切换展示，执行任务不重建。
  // 总览查询不受 iframe 是否在滚动区域内影响，直接读取执行器。
  let autoPlanReading=false;
  window.addEventListener('message', async event => {
    const request=event.data;
    if(!pcgEmbed||event.source!==window.parent||event.origin!==hostOrigin||request?.type!=='pcg-auto-plan-read'||autoPlanReading)return;
    if(!['breed','mine','daily','mega'].includes(request.kind))return;
    autoPlanReading=true;
    let rows;
    try{
      if(request.kind==='daily')rows=await elitePanel.autoPlanState();
      else if(request.kind==='breed'){
        const s=await send('mega-auto-breed',{action:'state'});
        const text=s?.error||[s?.message,s?.speed?.on?s?.speedMessage:''].filter(Boolean).join(' · ')||'等待读取培育状态';
        rows=[{id:'breed',state:!s?.who?'unknown':s.running?(/等待|暂停|不足|没有/.test(s.message||'')?'waiting':'running'):'stopped',text}];
      }else if(request.kind==='mine'){
        const s=await send('mega-mine-calc-status',{}),a=s?.auto;
        rows=[{id:'mine',state:!a?'unknown':a.on?(/等待|暂停|不足|没有/.test(a.status||'')?'waiting':'running'):/今日.*完成/.test(a.status||'')?'done':'stopped',text:s?.error||a?.status||'等待读取挖矿状态'}];
      }else{
        const s=await send('mega-status');
        const running=!!(s?.job||s?.queue?.running);
        rows=[{id:'mega',state:!s?.connected?'unknown':running?(/等待|暂停/.test(s.message||'')?'waiting':'running'):/完成|刷齐/.test(s.message||'')?'done':'stopped',text:s?.error||s?.message||(running?'队列剩余 '+(s.queue?.remaining??'–')+' 项':'已勾选 '+targets.length+' 项')}];
      }
    }catch(e){rows=(request.kind==='daily'?['candy','raid','bloc']:[request.kind]).map(id=>({id,state:'unknown',text:'读取失败，请稍后重试'}));}
    finally{autoPlanReading=false;}
    window.parent.postMessage({type:'pcg-auto-plan-state',kind:request.kind,epoch:request.epoch,id:request.id,rows},hostOrigin);
  });
  window.addEventListener('message', event => {
    if (!pcgEmbed || event.source !== window.parent || event.origin !== hostOrigin || event.data?.type !== 'pcg-auto-shortcut') return;
    const shortcut = event.data.shortcut;
    if (!['', 'breed', 'mine', 'daily', 'mega'].includes(shortcut)) return;
    document.body.classList.toggle('pcg-auto-shortcut', !!shortcut);
    document.body.dataset.autoShortcut = shortcut;
    if (shortcut === 'breed') {
      document.getElementById('auto-breed').open = true;
      openModule('egg');
    }
    if (shortcut === 'mine') mine?.refresh?.();
    if (shortcut === 'daily') elitePanel?.onOpen?.();
    if (shortcut === 'mega') showDexTab('automega');
    window.dispatchEvent(new Event('pcg-auto-shortcut-change'));
  });
  for(const {key,el,button} of modules){
    button.onclick=()=>chooseModule(el.hidden?key:'');
  }
  if(floating){
    document.body.classList.add('embedded');
    window.addEventListener('message',event=>{
      if(event.origin!==hostOrigin||event.source!==window.parent)return;
      if(event.data?.type==='mega-frame-response')replies.get(event.data.id)?.(event.data.state);
      if(event.data?.type==='mega-sweep-resume-ready')elitePanel.resumeSweep();
      if(event.data?.type==='mega-frame-collapsed'){saveView();panelExposed=false;}
      if(event.data?.type==='mega-frame-opened'){panelExposed=true;void poll();}
    });
  }
  // 嵌套面板（例如对战模块内嵌精英/循环/训练模块）的请求转发：统一由外层面板转给页面桥
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||!event.data||event.data.type!=='mega-frame-request'||typeof event.data.id!=='number'||!event.data.request||typeof event.data.request.type!=='string')return;
    if(event.source===window.parent)return;
    const req=event.data.request,{type,...rest}=req;
    Promise.resolve(send(type,rest)).then(state=>{
      try{event.source?.postMessage({type:'mega-frame-response',id:event.data.id,state},event.origin);}catch(_){}
    });
  });

  async function send(type,data={}){
    const request={type,...data};
    if(floating)return new Promise(resolve=>{
      const id=++messageId;
      const deadline=setTimeout(()=>{replies.delete(id);resolve(null);},type==='mega-verify'?5000:type==='mega-elite-apply'?8000:type==='mega-raid-auto-start'?95000:type==='mega-trade-scan'?15000:type==='mega-trade-prepare'?32000:type==='mega-dex-read'?15000:type==='mega-dex-show'?8000:type==='mega-berry-keep-state'?8000:type==='mega-pokeblock'&&data.options?.op==='feed'?62000:type.startsWith('mega-mine-')?(type==='mega-mine-calc-search-run'?185000:(type==='mega-mine-train-op'||type==='mega-mine-battle-op'||type==='mega-mine-ui-op')?15000:8000):1800);
      replies.set(id,state=>{clearTimeout(deadline);replies.delete(id);resolve(state);});
      window.parent.postMessage({type:'mega-frame-request',id,request},hostOrigin);
    });
    if(!tab)return null;
    try{return await chrome.tabs.sendMessage(tab.id,request);}
    catch{return null;}
  }
  function node(tag,text,className){
    const item=document.createElement(tag);
    if(text)item.textContent=text;
    if(className)item.className=className;
    return item;
  }
  function displayedVariant(item){
    return filter==='fixed'?item.eventVariant:item.nextVariant;
  }
  function passesVariant(item,key){
    if(filter!=='all'&&geodeKeys.has(key)!==(filter==='geode'))return false;
    const allowed=filter==='fixed'?eventVariants.get(key)||[]:Object.keys(variantLabel);
    const next=displayedVariant(item);
    return (variantFilter==='both'||next===variantFilter)
      &&(next?allowed.includes(next)&&!item[next]:allowed.some(variant=>!item[variant]));
  }
  function decision(item){
    const variant=displayedVariant(item);
    return variant?item.variants?.[variant]||item:item;
  }
  function remainingAttempts(item){
    if(decision(item).mode==='fixed')return 1;
    const variant=displayedVariant(item);
    if(item.hatchProgress&&variant)return item.hatchProgress.goal-item.hatchProgress[variant];
    return Number.isFinite(item.prediction?.left)?item.prediction.left:Number.MAX_SAFE_INTEGER;
  }
  function editTargets(next){
    targets=sortTargets(next);
    void chrome.storage.local.set({megaBatchTargets:targets,megaQueueSort:queueSort});
    render();
    if(state?.queue?.running)void send('mega-queue-edit',{targets,queueSort,weatherFirst:queueSort.weather}).then(sync);
  }
  function rememberView(){
    if(!floating||!state?.connected||savedView||megaModule.hidden)return;
    clearTimeout(viewSaveTimer);
    viewSaveTimer=setTimeout(saveView,160);
  }
  function readPosition(){
    const edge=list.getBoundingClientRect().top;
    const first=[...list.children].find(card=>card.dataset.key&&card.getBoundingClientRect().bottom>edge);
    return {pageScroll:document.scrollingElement.scrollTop,listScroll:list.scrollTop,
      card:first?.dataset.key,offset:first?first.getBoundingClientRect().top-edge:0};
  }
  function saveView(){
    if(!floating||!state?.connected||savedView||megaModule.hidden)return;
    void chrome.storage.local.set({megaFloatingView:{filter,variantFilter,query:search.value,
      expanded:byId('queue-details').open,...readPosition()}});
  }
  function applyPosition(view){
    document.scrollingElement.scrollTop=Number(view.pageScroll)||0;
    list.scrollTop=Number(view.listScroll)||0;
    const card=[...list.children].find(item=>item.dataset.key===view.card);
    if(card)list.scrollTop+=card.getBoundingClientRect().top-list.getBoundingClientRect().top-(Number(view.offset)||0);
  }
  function addTargets(additions){
    const selected=new Set(targets.map(targetId));
    return [...targets,...additions.filter(target=>!selected.has(targetId(target)))];
  }
  function moveTarget(fromId,toId){
    const copy=[...sortTargets(targets)];
    const from=copy.findIndex(target=>targetId(target)===fromId);
    const to=copy.findIndex(target=>targetId(target)===toId);
    if(from===to||from<0||to<0||to>=copy.length)return;
    copy.splice(to,0,copy.splice(from,1)[0]);
    queueSort={...queueSort,shiny:false,direction:''};
    editTargets(copy);
  }
  function queueAttempts(item,variant){
    if(item?.[variant])return {left:0,unit:'次'};
    if((item?.variants?.[variant]||item)?.mode==='fixed'&&variant==='normal')return {left:1,unit:'次领取'};
    const next=item?.prediction;
    if(item&&matchesPrediction(next,item.key,variant))return next;
    return null;
  }
  function sortTargets(entries,statuses=new Map((state?.stones||[]).map(item=>[item.key,item]))){
    return orderQueue(entries,queueSort,({key,variant})=>queueAttempts(statuses.get(key),variant)?.left??null);
  }
  function renderOrder(statuses){
    const list=byId('queue-order');
    const cycle=state?.queue?.mode==='spot';
    const rows=(cycle?state.queue.targets:sortTargets(targets,statuses)).map(target=>{
      const item=statuses.get(target.key);
      const count=queueAttempts(item,target.variant);
      const variant=item?.variants?.[target.variant];
      const done=!!item?.[target.variant];
      const active=state?.job===target.key&&state?.jobVariant===target.variant;
      const reason=variant?.queueReason??(variant&&!variant.ready?variant.reason:'');
      const next=variant?.queueNextVariant;
      const prediction=item?.prediction;
      const nextCount=matchesPrediction(prediction,target.key,next)?prediction:!item?.[next]?queueAttempts(item,next):null;
      const other=next&&next!==target.variant?{variant:next,count:nextCount}:null;
      const priority=done?4:reason&&!active?3:variant?.queuePriority===0?0:
        queueSort.weather&&variant?.queuePriority===1?1:2;
      return {target,done,active,count,other,reason,priority,autoTeam:variant?.autoTeam,cool:prediction?.cool};
    }).sort((a,b)=>{
      if(cycle)return Number(b.active)-Number(a.active)||Number(a.done)-Number(b.done);
      if(a.priority!==b.priority)return a.priority-b.priority;
      if(a.priority!==0)return 0;
      return Number(b.target.variant==='shiny')-Number(a.target.variant==='shiny')
        ||(a.count?.left??Number.MAX_SAFE_INTEGER)-(b.count?.left??Number.MAX_SAFE_INTEGER);
    });
    const signature=JSON.stringify([cycle,rows]);
    if(signature===list.dataset.signature||dragTarget)return;
    list.dataset.signature=signature;
    const scroll=list.scrollTop;
    list.replaceChildren();
    for(const [index,{target,done,active,count,other,reason,priority,autoTeam,cool}] of rows.entries()){
      const row=node('li','',cycle?'queue-entry cycle':'queue-entry');
      row.dataset.target=targetId(target);
      row.draggable=!cycle;
      const description=node('span',names.get(target.key)+' · 目标 '+variantLabel[target.variant]);
      if(other&&!done&&!active){
        const otherCount=other.count?'（'+other.count.left+' '+(other.count.unit||'次')+'）':'';
        description.append(node('span',' · 下一颗 '+variantLabel[other.variant]+otherCount,'queue-attempts'));
      }else description.append(node('span',' · '+(count?count.left+' '+(count.unit||'次'):'次数待确认'),'queue-attempts'));
      if(active||done)description.append(active?' · 刷取中':' · 已取得');
      else if(reason){
        const label=other&&reason==='下一颗进化石的版本暂不匹配'?'等待'+variantLabel[target.variant]:
          reason.includes('未开放')?'限时事件未开放':'当前不可刷';
        const unavailable=node('span',' · '+label,'queue-unavailable');
        unavailable.title=reason;
        description.append(unavailable);
      }else if(cycle&&cool>0)description.append(node('span',' · 冷却还差 '+cool+' 场','queue-attempts'));
      else if(autoTeam)description.append(node('span',' · 轮到时自动配队','queue-attempts'));
      if(cycle){row.append(description);list.append(row);continue;}
      row.append(node('span','⠿','grip'),description);
      for(const [caption,offset,help] of [['↑',-1,'提高优先级'],['↓',1,'降低优先级']]){
        const neighbor=rows[index+offset];
        const arrow=node('button',caption,'queue-arrow');
        arrow.type='button';arrow.disabled=neighbor?.priority!==priority;
        arrow.setAttribute('aria-label',help+' '+names.get(target.key));
        arrow.onclick=()=>moveTarget(targetId(target),targetId(neighbor.target));
        row.append(arrow);
      }
      const remove=node('button','×','queue-arrow');
      remove.type='button';remove.setAttribute('aria-label','移除 '+names.get(target.key));
      remove.onclick=()=>editTargets(targets.filter(entry=>targetId(entry)!==targetId(target)));
      row.append(remove);
      list.append(row);
    }
    list.scrollTop=scroll;
  }
  function hatchBars(progress){
    const group=node('div','','hatch-progress');
    group.setAttribute('role','group');
    group.setAttribute('aria-label','差不多娃娃进化石孵蛋进度');
    for(const [variant,label] of Object.entries(variantLabel)){
      const entry=node('div','','hatch-meter '+variant);
      const caption=node('div','','hatch-caption');
      caption.append(node('span',label),node('span',`${progress[variant]} / ${progress.goal} 颗`));
      const bar=node('progress');
      bar.max=progress.goal;
      bar.value=progress[variant];
      bar.setAttribute('aria-label',label+'差不多娃娃已计入的孵蛋数量');
      entry.append(caption,bar);
      group.append(entry);
    }
    return group;
  }
  const overviewTopUnits=new Set(['场有效击败','次地点判定','场胜利']);
  function overviewCell(item,variant){
    const rem=item.remaining?.[variant];
    if(!rem||rem.owned||!Number.isFinite(rem.left)||rem.left<=0)return null;
    return {left:rem.left,top:overviewTopUnits.has(rem.unit)};
  }
  function sortOverviewEntries(entries){
    const indexed=entries.map((entry,index)=>({
      entry,index,
      normal:overviewCell(entry.item,'normal'),
      shiny:overviewCell(entry.item,'shiny')
    }));
    const col=overviewSort.col;
    const dir=overviewSort.dir==='desc'?-1:1;
    const otherCol=col==='normal'?'shiny':'normal';
    indexed.sort((a,b)=>{
      if(col==='default'){
        const aTier=(a.normal?.top||a.shiny?.top)?0:(a.normal||a.shiny?1:2);
        const bTier=(b.normal?.top||b.shiny?.top)?0:(b.normal||b.shiny?1:2);
        if(aTier!==bTier)return aTier-bTier;
        return a.index-b.index;
      }
      const ac=a[col], bc=b[col];
      const ao=a[otherCol], bo=b[otherCol];
      const aBucket=ac?(ac.top?0:1):(ao?(ao.top?2:3):4);
      const bBucket=bc?(bc.top?0:1):(bo?(bo.top?2:3):4);
      if(aBucket!==bBucket)return aBucket-bBucket;
      if((aBucket===0||aBucket===1)&&ac.left!==bc.left)return (ac.left-bc.left)*dir;
      return a.index-b.index;
    });
    return indexed;
  }
  function progressTable(entries){
    const table=node('table','','completed-table');
    table.classList.add('overview-table');
    table.setAttribute('aria-label','进化石剩余次数');
    const heading=table.createTHead().insertRow();
    const cols=[
      {key:'default',label:'进化石',title:'点击恢复默认排序（已完成与不可完成沉底）'},
      {key:'normal',label:'普通剩余',title:'点击按普通剩余次数排序（再次点击切换升序/降序）'},
      {key:'shiny',label:'异色剩余',title:'点击按异色剩余次数排序（再次点击切换升序/降序）'}
    ];
    for(const col of cols){
      const cell=node('th');
      cell.scope='col';
      const active=overviewSort.col===col.key;
      const btn=node('button','','overview-sort-btn');
      btn.type='button';
      btn.title=col.title;
      if(active)btn.classList.add('active');
      const arrow=col.key==='default'?'':(active?(overviewSort.dir==='desc'?' ↓':' ↑'):' ↕');
      btn.textContent=col.label+arrow;
      if(active&&col.key!=='default')cell.setAttribute('aria-sort',overviewSort.dir==='desc'?'descending':'ascending');
      btn.onclick=()=>{
        if(col.key==='default'){
          overviewSort={col:'default',dir:'asc'};
        }else if(overviewSort.col===col.key){
          overviewSort={col:col.key,dir:overviewSort.dir==='asc'?'desc':'asc'};
        }else{
          overviewSort={col:col.key,dir:'asc'};
        }
        render();
      };
      cell.append(btn);
      heading.append(cell);
    }
    const body=table.createTBody();
    for(const {entry:{stone,item},normal,shiny} of sortOverviewEntries(entries)){
      const row=body.insertRow();
      if(normal===null&&shiny===null)row.classList.add('overview-done');
      const name=node('th',stone.z);
      name.scope='row';
      row.append(name);
      for(const variant of Object.keys(variantLabel)){
        const remaining=item.remaining?.[variant];
        const cell=node('td',remaining?String(remaining.left):'—');
        {
          if(remaining?.owned)cell.title='已取得';
          else if(remaining){
            if(remaining.left===0)cell.title='已满足条件，等待领取或结算';
            cell.append(node('small',remaining.unit));
            if(remaining.afterGift)cell.append(node('small','领普通奖励后','via-gift'));
          }else cell.title='当前没有可确认的剩余次数';
        }
        row.append(cell);
      }
    }
    return table;
  }
  function render(){
    const query=search.value.trim().toLowerCase();
    const stamp=JSON.stringify([state,filter,variantFilter,query,busy,targets,queueSort,overviewSort,compactView]);
    if(stamp===fingerprint)return;
    fingerprint=stamp;
    const statuses=new Map((state?.stones||[]).map(item=>[item.key,item]));
    const activeKey=state?.job||'';
    const active=window.MEGA_STONES.find(stone=>stone.k===activeKey);
    const activeVariant=state?.jobVariant||statuses.get(activeKey)?.nextVariant;
    const overview=filter==='overview';
    const autoScroll=!overview&&!!active&&lastActiveKey!==null&&lastActiveKey!==activeKey;
    lastActiveKey=activeKey;
    const count=[...statuses.values()].filter(item=>passesVariant(item,item.key)&&decision(item).ready).length;
    byId('summary').textContent=!state?.connected?'打开游戏页。首次安装后刷新一次。'
      :!state.build?'等待游戏载入'
      :overview?'总览 · 0 已取得或待领取，— 次数待确认'
      :!state.gate?(count+' 个剧情目标可领取 · 其他途径通关后开放'):count+' 个目标当前可刷';
    renderBuildWarning();
    byId('task').textContent=active?`${variantLabel[activeVariant]||'版本待确认'} ${active.p||active.z}刷取中`:state?.message||'待机';
    byId('task').dataset.variant=active?activeVariant||'':'';
    byId('task-step').textContent=active&&state.message&&!state.message.startsWith('开始刷取 ')?state.message:'';
    const running=!!state?.queue?.running;
    const cycle=state?.queue?.mode==='spot';
    byId('task-note').textContent=running?(cycle?'地点循环剩余 ':'队列剩余 ')+state.queue.remaining+' 项'+(state?.job?' · 操作 '+state.turns+' 次':'')
      :state?.job?'保持游戏标签页可见 · 操作计数 '+state.turns:'';
    byId('stop').hidden=!state?.job&&!running;
    if(megaModule.hidden)return;
    byId('queue-count').textContent=cycle?'地点循环 · '+state.queue.remaining+' 项待取得':
      '已勾选 '+targets.length+' 项'+(targets.length?' · 限时事件优先异色，再按剩余次数':'');
    renderOrder(statuses);
    document.querySelector('.variants').hidden=overview;
    const matches=window.MEGA_STONES.map(stone=>({stone,item:statuses.get(stone.k)||{}}))
      .filter(({stone})=>!query||(stone.z+stone.p+stone.k).toLowerCase().includes(query));
    renderedEntries=overview?(state?.connected?matches:[]):matches
      .filter(({stone,item})=>!(item.normal&&item.shiny)
        &&passesVariant(item,stone.k)
        &&(filter!=='ready'||decision(item).ready)&&(filter!=='missing'||!item.done))
      .sort((a,b)=>Number(!!decision(b.item).ready)-Number(!!decision(a.item).ready)
        ||remainingAttempts(a.item)-remainingAttempts(b.item));
    visibleTargets=overview?[]:renderedEntries.flatMap(({stone,item})=>{
      const variant=displayedVariant(item);
      return variant&&canQueue(stone.k)?[{key:stone.k,variant}]:[];
    });
    if(active&&!overview){
      renderedEntries=[{stone:active,item:statuses.get(activeKey)||{}},
        ...renderedEntries.filter(({stone})=>stone.k!==activeKey)];
    }
    byId('start-all').disabled=busy||running||!!state?.job||!state?.connected||!state.build||!targets.length;
    byId('select-all').disabled=busy||cycle||!state?.connected||!visibleTargets.length;
    allTargets=[...statuses.values()].flatMap(item=>canQueue(item.key)
      ?Object.keys(variantLabel).filter(variant=>!item[variant]).map(variant=>({key:item.key,variant})):[]);
    byId('select-both').disabled=busy||cycle||!state?.connected||!allTargets.length;
    byId('clear-selection').disabled=busy||cycle||!targets.length;
    for(const button of sortButtons){
      const mode=button.dataset.queueSort;
      button.disabled=busy||(cycle&&mode!=='giant');
      button.setAttribute('aria-pressed',String(mode==='asc'?mode===queueSort.direction:queueSort[mode]));
    }
    const cardsStamp=JSON.stringify([filter,variantFilter,compactView,targets,activeKey,running,busy,state?.connected,
      overview?overviewSort:null,renderedEntries.map(({stone,item})=>[stone.k,item])]);
    if(cardsStamp===cardsFingerprint)return;
    cardsFingerprint=cardsStamp;
    const previous=floating?readPosition():null;
    const scroll=list.scrollTop;
    list.replaceChildren();
    if(!renderedEntries.length)list.append(node('p','当前筛选没有结果。'));
    if(overview&&renderedEntries.length)list.append(progressTable(renderedEntries));
    for(const {stone,item} of overview?[]:renderedEntries){
      const selectedDecision=decision(item);
      const variant=displayedVariant(item);
      const activeCard=stone.k===activeKey;
      if(compactView){
        const row=node('div','','compact-card'+(selectedDecision.ready?' ready':'')+(activeCard?' is-running':''));
        row.dataset.key=stone.k;
        const cb=document.createElement('input');
        cb.type='checkbox';
        cb.className='compact-check';
        if(variant){
          const target={key:stone.k,variant};
          cb.checked=targets.some(entry=>targetId(entry)===targetId(target));
          cb.disabled=!!item[variant]||!canQueue(stone.k)||!state?.connected;
          cb.onchange=()=>editTargets(cb.checked?[...targets,target]:targets.filter(entry=>targetId(entry)!==targetId(target)));
        }else cb.disabled=true;
        const nameEl=node('strong',stone.z+(variant==='shiny'?' (异色)':''),'compact-name');
        const pred=item.prediction;
        let infoText='';
        if(selectedDecision.mode==='fixed')infoText='固定奖励';
        else if(item.hatchProgress&&variant)infoText='差 '+(item.hatchProgress.goal-item.hatchProgress[variant])+' 蛋';
        else if(pred&&pred.left!=null)infoText=pred.left===0?'已生成':'差 '+pred.left+' '+pred.unit;
        else if(item.done)infoText='已集齐';
        else infoText=selectedDecision.reason||'待确认';
        const infoEl=node('span',infoText,'compact-info');
        const action=node('button','刷取','farm compact-farm');
        action.disabled=!selectedDecision.ready||!!state?.job||running||busy;
        action.onclick=async()=>{
          busy=true;render();
          const result=await send('mega-start',{key:stone.k,variant:variant||'both'});
          busy=false;sync(result);
        };
        row.append(cb,nameEl,infoEl,action);
        list.append(row);
        continue;
      }
      const card=node('article','',selectedDecision.ready?'ready':'');
      card.dataset.key=stone.k;
      const portrait=node('img','','card-portrait');
      portrait.alt='';
      portrait.loading='lazy';
      portrait.decoding='async';
      portrait.src='portraits/'+stone.k+'.png';
      card.append(portrait);
      card.classList.toggle('is-running',activeCard);
      const top=node('div','','top');
      const guide=window.MEGA_GUIDE[stone.k]||{};
      const route=stone.s.find(source=>source.t==='chapter');
      top.append(node('strong',stone.z),node('span',activeCard?'刷取中':selectedDecision.ready?(selectedDecision.mode==='fixed'?'固定奖励':selectedDecision.mode==='wild'?'野外':'固定事件'):item.done?'已集齐':'未就绪','tag'));
      card.append(top);
      const selectors=node('div','','card-variants');
      if(variant){
        const target={key:stone.k,variant};
        const label=node('label','','card-variant '+variant);
        const input=node('input');input.type='checkbox';
        input.checked=targets.some(entry=>targetId(entry)===targetId(target));
        input.disabled=!!item[variant]||!canQueue(stone.k)||!state?.connected;
        if(!canQueue(stone.k))label.title='此来源不加入一键刷取队列';
        input.setAttribute('aria-label',stone.z+' '+variantLabel[variant]);
        input.onchange=()=>editTargets(input.checked?[...targets,target]:targets.filter(entry=>targetId(entry)!==targetId(target)));
        label.append(input,document.createTextNode('下一颗 · '+variantLabel[variant]));
        selectors.append(label);
      }else if(state?.connected)selectors.append(node('small','下一颗版本待确认'));
      card.append(selectors);
      const details=node('div','','stone-details');
      const where=(filter!=='fixed'&&item.location)||(route?[route.chapterZh,route.atz?.join('／'),guide.cond].filter(Boolean).join(' · '):[guide.where||guide.way||stone.s[0]?.text||stone.h,guide.cond,guide.team].filter(Boolean).join(' · '));
      if(guide.emphasis){
        const [before,after]=guide.way.split(guide.emphasis);
        const instruction=node('small');
        instruction.append(before,node('strong',guide.emphasis),after);
        details.append(instruction,node('small',guide.cond));
      }else if(where)details.append(node('small',where));
      if(guide.foe&&item.mode!=='fixed')details.append(node('small','目标 '+guide.foe));
      if(guide.note&&item.mode!=='fixed'&&!(filter==='fixed'&&sources.fixed[stone.k]))details.append(node('small',guide.note));
      if(selectedDecision.reason)details.append(node('small',selectedDecision.reason,'status-line'));
      if(item.next)details.append(node('small',(item.nextLabel||'下次检查')+' '+new Date(item.next).toLocaleString()));
      if(state?.connected)details.append(node('small','已获得  普通 '+(item.normal||0)+' · 异色 '+(item.shiny||0),'count'));
      const prediction=item.prediction;
      if(prediction&&selectedDecision.mode!=='fixed'){
        const expected=prediction.left==null?'未来 6000 次有效判定未检出'
          :(prediction.left===0?'已生成在目标地点':('再 '+prediction.left+' '+prediction.unit))
            +' · '+(prediction.shiny?'异色':'普通')+(prediction.pick!==stone.k?' '+(names.get(prediction.pick)||prediction.pick):'');
        details.append(node('small',expected,'prediction'));
        if(prediction.firstOther){
          const other=prediction.firstOther;
          details.append(node('small','共用奖池会先出 '+(other.shiny?'异色':'普通')+(names.get(other.pick)||other.pick)+'（第 '+other.left+' 次）'));
        }
        if(prediction.cool>0)details.append(node('small','定点冷却剩 '+prediction.cool+' 场战斗'));
      }
      const action=node('button',labels[selectedDecision.mode]||'刷取','farm');
      action.disabled=!selectedDecision.ready||!!state?.job||running||busy;
      action.title=action.disabled?(selectedDecision.reason||'等待可刷条件'):'开始后自动执行，获得所选石头后停止';
      action.addEventListener('click',async()=>{
        busy=true;render();
        const result=await send('mega-start',{key:stone.k,variant:variant||'both'});
        busy=false;sync(result);
      });
      card.append(details);
      if(item.hatchProgress)card.append(hatchBars(item.hatchProgress));
      card.append(action);
      list.append(card);
    }
    list.scrollTop=scroll;
    if(floating&&state?.connected){
      if(!autoScroll)applyPosition(savedView||previous);
      savedView=null;
    }
    if(autoScroll)list.scrollTop=0;
  }
  const buildLabels={mega:'Mega 石',casino:'游戏城'};
  const verifiedBuildKey='megaVerifiedStaticBuild';
  let verifiedBuild=null,verifying=false,verifyError='',autoVerifiedBuild='';
  async function runVerify(silent){
    const targetBuild=state?.actualBuild;
    if(verifying||!targetBuild)return;
    verifying=true;
    if(!silent){verifyError='';renderBuildWarning();}
    try{
      const result=await send('mega-verify');
      if(!result?.modules||result.bundle!==state?.actualBuild){
        if(!silent)verifyError=result?.error||'本地适配未完成，请重试。';
        return;
      }
      await chrome.storage.local.set({[verifiedBuildKey]:result});
      verifiedBuild=result;
      verifyError='';
    }catch{
      if(!silent)verifyError='无法保存适配结果，请重试。';
    }finally{
      verifying=false;
      renderBuildWarning();
    }
  }
  function renderBuildWarning(){
    const actual=state?.actualBuild||'';
    const checked=!!actual&&verifiedBuild?.bundle===actual;
    const remaining=Object.keys(buildLabels).filter(key=>!checked||verifiedBuild.modules?.[key]!==true);
    const warning=byId('build-warning');
    if(state?.unadapted&&actual&&!checked&&autoVerifiedBuild!==actual&&!verifying){
      autoVerifiedBuild=actual;
      void runVerify(true);
    }
    const showWarning=!!state?.unadapted&&((checked&&remaining.length>0)||!!verifyError);
    warning.hidden=!showWarning;
    warning.title=showWarning?actual:'';
    const failed=remaining.map(key=>{
      const reason=checked&&(key==='mega'||key==='casino')?verifiedBuild[key+'Reason']:'';
      return buildLabels[key]+(reason?'（'+reason+'）':'');
    });
    byId('build-note').textContent=verifying?'正在本地校验…':verifyError||
      (checked?'规则已变动：'+failed.join('、')+'，自己先更新再问怎么回事，如无新版本则是token用光了！':'当前游戏版本未适配，可能出错，自己先更新再问怎么回事，如无新版本则是token用光了！');
    byId('verify-build').disabled=verifying;
  }
  byId('verify-build').onclick=()=>{void runVerify(false);};
  async function poll(){
    if(window.pcgEmbedVisible&&!window.pcgEmbedVisible())return;
    if(busy||document.hidden||!panelExposed)return;
    if(!eggModule.hidden){void eggPanel.refreshDock();void eggPanel.refreshBreed();}
    if(!casinoModule.hidden)void casino.refresh();
    if(!splitModule.hidden)void splitPanel?.poll?.();
    if(!chapterModule.hidden)void chapterPanel?.poll?.();
    if(!dexModule.hidden&&dexTab!=='shiny'&&dexTab!=='automega')void dexPanel?.poll?.();
    if(!shinyModule.hidden)void shinyPanel?.poll?.();
    if(!battleModule.hidden)void battlePanel?.poll?.();
    if(!trainModule.hidden)void trainPanel?.poll?.();
    if(!mineModule.hidden)void mine?.poll?.();
    if(!blockModule.hidden)void block.refresh();
    if(!craftModule.hidden)void craft.refresh();
    if(!loopModule.hidden)void loop.refresh();
    if(!candyModule.hidden)void candy.refresh();
    if(!banModule.hidden)void banPanel.refresh();
    void refreshRaidShinies();
    const requestedOverview=filter==='overview';
    const result=await send(requestedOverview?'mega-overview':'mega-status');
    if(!busy&&requestedOverview===(filter==='overview'))sync(result);
  }
  function sync(result){state=result;render();}
  byId('stop').addEventListener('click',async()=>sync(await send('mega-stop')));
  byId('select-all').onclick=()=>{editTargets(addTargets(visibleTargets));byId('queue-details').open=true;};
  byId('select-both').onclick=()=>{editTargets(addTargets(allTargets));byId('queue-details').open=true;};
  byId('clear-selection').onclick=()=>editTargets([]);
  for(const button of sortButtons)button.onclick=()=>{
    const mode=button.dataset.queueSort;
    if(mode==='asc')queueSort={...queueSort,direction:mode===queueSort.direction?'':mode};
    else if(mode==='interleave')queueSort={...queueSort,interleave:!queueSort.interleave,cycleInterleave:false};
    else if(mode==='cycleInterleave')queueSort={...queueSort,cycleInterleave:!queueSort.cycleInterleave,interleave:false};
    else queueSort={...queueSort,[mode]:!queueSort[mode]};
    editTargets(targets);
  };
  byId('start-all').onclick=async()=>{
    if(!targets.length)return;
    busy=true;editTargets(targets);
    const result=await send('mega-queue-start',{targets,queueSort,weatherFirst:queueSort.weather});
    busy=false;sync(result);
  };
  const order=byId('queue-order');
  order.addEventListener('dragstart',event=>{
    dragTarget=event.target.closest('[data-target]')?.dataset.target||'';
    if(dragTarget){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',dragTarget);}
  });
  order.addEventListener('dragover',event=>{if(dragTarget&&event.target.closest('[data-target]'))event.preventDefault();});
  order.addEventListener('dragend',()=>{dragTarget='';fingerprint='';render();});
  order.addEventListener('drop',event=>{
    const target=event.target.closest('[data-target]')?.dataset.target;
    if(!dragTarget||!target)return;
    event.preventDefault();
    const from=dragTarget;
    dragTarget='';
    moveTarget(from,target);
  });
  search.addEventListener('input',()=>{render();rememberView();});
  for(const button of document.querySelectorAll('[data-filter]'))button.addEventListener('click',()=>{
    filter=button.dataset.filter;
    for(const item of document.querySelectorAll('[data-filter]'))item.setAttribute('aria-pressed',String(item===button));
    render();rememberView();
    if(filter==='overview')void poll();
  });
  for(const button of document.querySelectorAll('[data-variant]'))button.addEventListener('click',()=>{
    variantFilter=button.dataset.variant;
    for(const item of document.querySelectorAll('[data-variant]'))item.setAttribute('aria-pressed',String(item===button));
    render();rememberView();
  });
  function storedTargets(data){
    return Array.isArray(data)?data.filter(target=>names.has(target?.key)&&canQueue(target.key)&&Object.hasOwn(variantLabel,target.variant)):[];
  }
  function storedSort(data){
    const cycleInterleave=data?.cycleInterleave===true;
    return {interleave:!cycleInterleave&&data?.interleave===true,cycleInterleave,giant:data?.giant===true,
      weather:data?.weather===true,shiny:data?.shiny===true,direction:data?.direction==='asc'?'asc':''};
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(changes[verifiedBuildKey]){
      verifiedBuild=changes[verifiedBuildKey].newValue;
      renderBuildWarning();
    }
    if(changes.megaAutoConfirmReward)rewardSwitch.checked=changes.megaAutoConfirmReward.newValue!==false;
    if(changes.megaAutoOptimizeRaid){
      autoOptimizeRaid=changes.megaAutoOptimizeRaid.newValue!==false;
      autoOptimizeBtn.setAttribute('aria-pressed',String(autoOptimizeRaid));
    }
    if(changes.megaAutoEatBerry&&autoBerryBtn){
      autoEatBerry=changes.megaAutoEatBerry.newValue===true;
      autoBerryBtn.setAttribute('aria-pressed',String(autoEatBerry));
    }
    if(!(changes.megaBatchTargets||changes.megaQueueSort))return;
    if(changes.megaBatchTargets)targets=storedTargets(changes.megaBatchTargets.newValue);
    if(changes.megaQueueSort)queueSort=storedSort(changes.megaQueueSort.newValue);
    render();
  });
  async function init(){
    const data=await chrome.storage.local.get(['megaBatchTargets','megaFloatingView','megaQueueSort','megaOpenModule','megaAutoConfirmReward','megaAutoOptimizeRaid','megaAutoEatBerry','megaCompactView',verifiedBuildKey]);
    verifiedBuild=data[verifiedBuildKey]||null;
    rewardSwitch.checked=data.megaAutoConfirmReward!==false;
    if(autoBerryBtn){
      autoEatBerry=data.megaAutoEatBerry===true;
      autoBerryBtn.setAttribute('aria-pressed',String(autoEatBerry));
    }
    if(compactToggleBtn){
      compactView=data.megaCompactView===true;
      compactToggleBtn.setAttribute('aria-pressed',String(compactView));
      list.classList.toggle('is-compact',compactView);
    }
    rewardSwitch.disabled=false;
    autoOptimizeRaid=data.megaAutoOptimizeRaid!==false;
    autoOptimizeBtn.setAttribute('aria-pressed',String(autoOptimizeRaid));
    targets=storedTargets(data.megaBatchTargets);
    queueSort=storedSort(data.megaQueueSort);
    if(Array.isArray(data.megaBatchTargets)&&targets.length!==data.megaBatchTargets.length){
      await chrome.storage.local.set({megaBatchTargets:targets});
    }
    if(floating){
      savedView=data.megaFloatingView||null;
      if(savedView){
        if(['all','ready','fixed','geode','missing','overview'].includes(savedView.filter))filter=savedView.filter;
        if(['both','normal','shiny'].includes(savedView.variantFilter))variantFilter=savedView.variantFilter;
        search.value=String(savedView.query||'');
        byId('queue-details').open=!!savedView.expanded;
        for(const button of document.querySelectorAll('[data-filter]'))button.setAttribute('aria-pressed',String(button.dataset.filter===filter));
        for(const button of document.querySelectorAll('[data-variant]'))button.setAttribute('aria-pressed',String(button.dataset.variant===variantFilter));
      }
      list.addEventListener('scroll',rememberView,{passive:true});
      window.addEventListener('scroll',rememberView,{passive:true});
      window.addEventListener('pagehide',saveView);
      byId('queue-details').addEventListener('toggle',rememberView);
    }else{
      const tabs=await chrome.tabs.query({currentWindow:true});
      tab=tabs.find(item=>item.active&&domain.test(item.url||''))||tabs.find(item=>domain.test(item.url||''));
    }
    if(pcgEmbed){
      openModule(document.body.dataset.autoShortcut === 'breed' ? 'egg' : pcgMod || (pcgAllowed && pcgAllowed[0]) || 'filter');
      if(pcgMod==='mega'){
        const title=byId('mega-title'); if(title) title.textContent='Mega 石自动刷';
      }
      if(pcgMod==='casino'){
        const title=byId('casino-title'); if(title) title.textContent=pcgSub==='pachi'?'弹珠台':pcgSub==='pusher'?'推币机':'老虎机';
        if(pcgSub==='pachi'||pcgSub==='pusher')requestAnimationFrame(()=>{const tab=byId('casino-'+pcgSub+'-tab');if(tab)tab.click();});
      }
      if(pcgSub==='sweep'||pcgSub==='daily'){
        const isDaily=pcgSub==='daily';
        const title=byId('elite-title'); if(title) title.textContent=isDaily?'一键日常':'一键扫荡';
        requestAnimationFrame(()=>{ const tab=document.querySelector(`.elite-mode-tab[data-mode="${pcgSub}"]`); if(tab&&tab.getAttribute('aria-pressed')!=='true') tab.click(); });
      }
    }
    else if(!moduleChanged&&modules.some(m=>m.key===data.megaOpenModule))openModule(data.megaOpenModule);
    void poll();
    setInterval(poll,2500);
  }
  // 迁移页面的「?」帮助按钮：旧工具箱的提示层在页面外，iframe 内点击会无反应；改为在面板内显示浮层说明
  let pcgHelpTip = null, pcgHelpTimer = 0, pcgHelpSeq = 0;
  function hidePcgHelp() { pcgHelpSeq++; if (pcgHelpTip) pcgHelpTip.hidden = true; }
  async function showPcgHelp(anchor) {
    const seq = ++pcgHelpSeq;
    let text = anchor.getAttribute('data-text') || '';
    if (!text && anchor.hasAttribute('data-help')) {
      try {
        const r = await send('mega-mine-ui-op', { options: { op: 'help', key: anchor.getAttribute('data-help') || '' } });
        if (r && r.ok !== false) text = String(r.text || '');
      } catch (_) {}
      if (seq !== pcgHelpSeq) return;
    }
    if (!text) text = anchor.title || anchor.getAttribute('aria-label') || '';
    if (!text) return;
    if (!pcgHelpTip) {
      if (!document.getElementById('pcg-help-tip-style')) {
        const st = document.createElement('style');
        st.id = 'pcg-help-tip-style';
        st.textContent = '.pcg-help-tip{position:fixed;z-index:99999;max-width:280px;padding:9px 11px;border:1px solid #6f5944;border-radius:10px;background:#1b1722;color:#f5ead8;font:12px/1.55 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.55);white-space:pre-wrap;word-break:break-word;pointer-events:none}';
        (document.head || document.documentElement).appendChild(st);
      }
      pcgHelpTip = document.createElement('div');
      pcgHelpTip.className = 'pcg-help-tip';
      pcgHelpTip.hidden = true;
      document.body.appendChild(pcgHelpTip);
    }
    pcgHelpTip.textContent = text;
    pcgHelpTip.hidden = false;
    const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 16, top: 16, right: 16, bottom: 16 };
    const w = pcgHelpTip.offsetWidth || 220, h = pcgHelpTip.offsetHeight || 60;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    let top = r.bottom + 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
    pcgHelpTip.style.left = left + 'px';
    pcgHelpTip.style.top = top + 'px';
    clearTimeout(pcgHelpTimer);
    pcgHelpTimer = setTimeout(hidePcgHelp, 6500);
  }
  document.addEventListener('click', (ev) => {
    const h = ev.target.closest?.('[data-help], .cc-n[title]');
    if (!h) return;
    ev.preventDefault();
    ev.stopPropagation();
    void showPcgHelp(h);
  }, true);
  document.addEventListener('pointerover', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    const h = ev.target.closest?.('[data-help]');
    if (h) void showPcgHelp(h);
  }, true);
  document.addEventListener('pointerout', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    const h = ev.target.closest?.('[data-help]');
    if (!h) return;
    if (ev.relatedTarget instanceof Node && h.contains(ev.relatedTarget)) return;
    hidePcgHelp();
  }, true);
  document.addEventListener('pointerdown', (ev) => {
    if (!ev.target.closest?.('[data-help]')) hidePcgHelp();
  }, true);
  void init();
})();

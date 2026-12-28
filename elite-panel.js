(() => {
  'use strict';
  const site=new URL(chrome.runtime.getURL('elite-engine/host.html?spiderElite=1'));
  const regions={kanto:'关都',johto:'城都',hoenn:'丰缘',sinnoh:'神奥',unova:'合众',kalos:'卡洛斯'};
  const pctFmt=new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:1});
  const numFmt=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:0});

  function setup(send,{resume=false}={}) {
    const byId=id=>document.getElementById(id);
    const form=byId('elite-form'),load=byId('elite-load'),launch=byId('elite-launch'),status=byId('elite-status');
    const result=byId('elite-result');
    const grid=byId('elite-grid'),dailyInfo=byId('elite-daily-info'),actionRow=byId('elite-action-row');
    const leftCol=byId('elite-left-col');
    const boss=byId('elite-boss'),tier=byId('elite-tier');
    const leagueRegion=byId('elite-league-region'),leagueTier=byId('elite-league-tier');
    const megaBoss=byId('elite-mega-boss'),megaTier=byId('elite-mega-tier');
    const towerSubmode=byId('elite-tower-submode');
    const towerFloor=byId('elite-tower-floor'),towerFloorLabel=byId('elite-tower-floor-label');
    const towerMaxFloor=byId('elite-tower-maxfloor'),towerMaxFloorLabel=byId('elite-tower-maxfloor-label');
    const towerTheme1=byId('elite-tower-theme1'),towerTheme1Label=byId('elite-tower-theme1-label');
    const towerTheme2=byId('elite-tower-theme2'),towerTheme2Label=byId('elite-tower-theme2-label');
    const runs=byId('elite-runs'),runsLabel=byId('elite-runs-label');
    const ignoreMining=byId('elite-ignore-mining');
    const hideCleared=byId('elite-hide-cleared'),hideClearedWrap=byId('elite-hide-cleared-wrap');
    const hideTiers=byId('elite-hide-tiers');
    const autoBanToggle=byId('elite-auto-ban');
    const skipGemToggle=byId('elite-skip-gem');
    const submitRow=byId('elite-submit-row'),applyBtn=byId('elite-apply-btn'),applyMsg=byId('elite-apply-msg');
    const autoGoWrap=byId('elite-autogo-wrap'),autoGoBtn=byId('elite-autogo-btn');
    const autoGoRateBtns=[...document.querySelectorAll('[data-autogo-rate]')];
    const sweepCatchNormal=byId('elite-sweep-catch-normal');
    const sweepCatchShiny=byId('elite-sweep-catch-shiny'),sweepShinyHint=byId('elite-sweep-shiny-hint');
    const sweepLegendList=byId('elite-sweep-legend-list'),sweepLeagueList=byId('elite-sweep-league-list');
    const sweepLegendAll=byId('elite-sweep-legend-all'),sweepLegendClear=byId('elite-sweep-legend-clear');
    const sweepLeagueAll=byId('elite-sweep-league-all'),sweepLeagueClear=byId('elite-sweep-league-clear');
    const dailyPanel=byId('elite-daily-panel'),dailyBtn=byId('elite-daily-btn'),dailyStatus=byId('elite-daily-status');
    const dailyInfoBox=byId('elite-daily-candy-info'),dailyLog=byId('elite-daily-log');
    const dailyTaskCandy=byId('elite-daily-task-candy'),dailyTaskRaid=byId('elite-daily-task-raid');
    const dailyBriefCandy=byId('elite-daily-brief-candy'),dailyBriefRaid=byId('elite-daily-brief-raid');
    const dailyTaskBox=byId('elite-daily-tasks');
    const dailyAllBtn=byId('elite-daily-all'),dailyClearBtn=byId('elite-daily-clear');
    const simboxPanel=byId('elite-simbox-panel');
    const simboxImport=byId('elite-simbox-import'),simboxClear=byId('elite-simbox-clear');
    const simboxActive=byId('elite-simbox-active'),simboxStatus=byId('elite-simbox-status');
    const simboxSearch=byId('elite-simbox-search');
    const simboxAddSpecies=byId('elite-simbox-add-species'),simboxAddBtn=byId('elite-simbox-add');
    const simboxList=byId('elite-simbox-list'),simboxGlobal=byId('elite-simbox-global');
    const simboxIgnoreLegality=byId('elite-simbox-ignore-legality');
    const simboxLv100=byId('elite-simbox-lv100'),simboxUnequipMega=byId('elite-simbox-unequip-mega');
    const exclusionsWrap=byId('elite-exclusions-wrap');
    const search=byId('elite-exclusion-search'),refresh=byId('elite-exclusion-refresh');
    const list=byId('elite-exclusion-list'),count=byId('elite-exclusion-count'),exclusions=byId('elite-exclusions');
    const modeTabs=[...form.querySelectorAll('.elite-mode-tab')];
    const modeFields=[...form.querySelectorAll('[data-modes]')];
    const exclusionKey='spiderEliteExclusions';
    const ignoreMiningKey='spiderEliteIgnoreMining';
    const hideClearedKey='spiderEliteHideCleared';
    const hideTiersKey='spiderEliteHideTiers';
    const sweepCatchNormalKey='spiderEliteSweepCatchNormal';
    const sweepCatchShinyKey='spiderEliteSweepCatchShiny';
    const sweepLegendsKey='spiderEliteSweepLegends';
    const sweepLeaguesKey='spiderEliteSweepLeagues';
    const activeModeKey='spiderEliteActiveMode';
    const sweepRateKey='spiderEliteSweepRate';
    const runsKey='spiderEliteRuns';
    const autoBanKey='spiderEliteAutoBan';
    const skipGemKey='spiderEliteSkipGem';
    const dailyTasksKey='spiderDailyTasks';
    const dailyOrderKey='spiderDailyOrder';
    const simBoxKey='spiderSimBoxV1';
    const excluded=new Set();
    const sweepSelectedLegends=new Set();
    const sweepSelectedLeagues=new Set();
    const dailyTasks=new Set(['candy','raid']);
    let dailyOrder=['candy','raid'];
    const forceSub=new URLSearchParams(location.search).get('sub')||'';
    const forcedMode=forceSub==='sweep'?'sweep':forceSub==='daily'?'daily':forceSub==='all'?'legend_elite':'';
    const hiddenModes=forceSub==='all'?new Set(['sweep','daily']):new Set();
  let activeMode=forcedMode||'legend_elite';
    let catalog=null;
    let cleared={elite:{},league:{},shinyCaught:{},openElite:{},openChroma:{},chromaStage:{},normalState:{},isRoam:{},openLeague:{}};
    let pendingApply=null;
    let daily={candy:null,bloc:null};
    let dailyRetryTimer=null;
    let choices=[], rosterBusy=false, simulating=false;
    let autoGoRunning=false, autoGoStop=false, autoGoThreshold=0.75;
    let dailyRunning=false, dailyStop=false, dailyState=null, dailyRaidState=null, dailyRefreshTimer=null, dailyDragKey=null, dailyActiveTimer=null, sweepActiveTimer=null;
    let simBox={entries:[],nextId:1,bonus:{kanto:0,johto:0,hoenn:0,sinnoh:0,unova:0,kalos:0},active:false,ignoreLegality:false,autoTeamLv100:false,autoTeamAllowUnequipMega:false,autoTeamSearchMode:'standard'};
    const simExpandedTastes=new Set();
    const DAILY_WAIT_TIMEOUT_MS=30*60*1000;
    const DAILY_POLL_MS=3*60*1000;
    const DAILY_RESUME_KEY='pcgDailyResumeV1';
    function dailyDayKey(){try{return new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Paris'});}catch{return new Date().toISOString().slice(0,10);}}
    function saveDailyJob(job){try{return chrome.storage.local.set({[DAILY_RESUME_KEY]:job});}catch{return Promise.resolve();}}
    function clearDailyJob(){try{return chrome.storage.local.remove(DAILY_RESUME_KEY);}catch{return Promise.resolve();}}
    let searchTimer=null;
    const saved=chrome.storage.local.get([exclusionKey,ignoreMiningKey,hideClearedKey,hideTiersKey,sweepCatchNormalKey,sweepCatchShinyKey,sweepLegendsKey,sweepLeaguesKey,activeModeKey,sweepRateKey,runsKey,autoBanKey,skipGemKey,dailyTasksKey,dailyOrderKey,simBoxKey]).then(data=>{
      if(Array.isArray(data[exclusionKey])){
        for(const key of data[exclusionKey])if(typeof key==='string')excluded.add(key);
      }
      if(Array.isArray(data[sweepLegendsKey])){
        for(const key of data[sweepLegendsKey])if(typeof key==='string')sweepSelectedLegends.add(key);
      }
      if(Array.isArray(data[sweepLeaguesKey])){
        for(const key of data[sweepLeaguesKey])if(typeof key==='string')sweepSelectedLeagues.add(key);
      }
      if(Array.isArray(data[dailyTasksKey])){
        const picked=data[dailyTasksKey].filter(key=>key==='candy'||key==='raid');
        dailyTasks.clear();
        for(const key of picked)dailyTasks.add(key);
      }
      if(Array.isArray(data[dailyOrderKey])){
        const seen=new Set();
        const order=[];
        for(const key of data[dailyOrderKey]){
          if((key==='candy'||key==='raid')&&!seen.has(key)){seen.add(key);order.push(key);}
        }
        for(const key of ['candy','raid'])if(!seen.has(key))order.push(key);
        if(order.length)dailyOrder=order;
      }
      if(data[simBoxKey]&&typeof data[simBoxKey]==='object'){
        const raw=data[simBoxKey];
        const entries=Array.isArray(raw.entries)?raw.entries.flatMap((item,index)=>{
          const id=Math.trunc(Number(item?.id));
          if(!Number.isFinite(id)||id<=0)return [];
          return [{
            uid:typeof item.uid==='string'&&item.uid?item.uid:'sim-'+(index+1),
            id,
            name:typeof item.name==='string'&&item.name?item.name:('#'+id),
            level:Math.max(1,Math.min(100,Math.trunc(Number(item.level)||100))),
            rank:Math.max(0,Math.min(5,Math.trunc(Number(item.rank)||0))),
            shiny:!!item.shiny,
            taste:normalizeSimTaste(item.taste),
            enabled:item.enabled!==false,
          }];
        }):[];
        simBox={
          entries,
          nextId:Math.max(entries.length+1,Math.trunc(Number(raw.nextId)||1)),
          bonus:normalizeSimBonus(raw.bonus),
          active:raw.active===true,
          ignoreLegality:raw.ignoreLegality===true,
          autoTeamLv100:raw.autoTeamLv100===true,
          autoTeamAllowUnequipMega:raw.autoTeamAllowUnequipMega===true,
          autoTeamSearchMode:raw.autoTeamSearchMode==='deep'?'deep':'standard',
        };
      }
      ignoreMining.checked=!!data[ignoreMiningKey];
      hideCleared.checked=!!data[hideClearedKey];
      if(hideTiers)hideTiers.checked=!!data[hideTiersKey];
      if(sweepCatchNormal)sweepCatchNormal.checked=!!data[sweepCatchNormalKey];
      if(sweepCatchShiny)sweepCatchShiny.checked=!!data[sweepCatchShinyKey];
      if(autoBanToggle)autoBanToggle.checked=!!data[autoBanKey];
      if(skipGemToggle)skipGemToggle.checked=!!data[skipGemKey];
      if(!forcedMode&&typeof data[activeModeKey]==='string'&&!hiddenModes.has(data[activeModeKey])&&modeTabs.some(t=>t.dataset.mode===data[activeModeKey])){
        activeMode=data[activeModeKey];
      }
      if([50,75,90].includes(Number(data[sweepRateKey]))){
        const pct=Number(data[sweepRateKey]);
        autoGoThreshold=pct/100;
        for(const b of autoGoRateBtns)b.setAttribute('aria-pressed',String(Number(b.dataset.autogoRate)===pct));
      }
      if(['100','300','1000'].includes(String(data[runsKey]))){
        runs.value=String(data[runsKey]);
      }
      updateSweepHint();
      applyDailyTaskOrder();
      syncDailyTaskChecks();
      renderSimBox();
    }).catch(()=>{});
    let frame;
    const pending=new Map();

    function node(tag,text,className){
      const el=document.createElement(tag);
      if(text!==undefined&&text!==null)el.textContent=text;
      if(className)el.className=className;
      return el;
    }

    function setApplyMsg(text,tone=''){
      if(!applyMsg)return;
      applyMsg.textContent=text||'';
      applyMsg.hidden=!text;
      applyMsg.dataset.tone=tone||'';
    }

    function resetApplyBtn(){
      pendingApply=null;
      applyBtn.textContent='一键应用';
      applyBtn.disabled=true;
      applyBtn.title='请先点击「模拟配队」生成推荐阵容';
      setApplyMsg('');
    }

    function bossBestTier(item){
      const zid=String(item?.key||'').split(':')[0];
      return Number(cleared.elite?.[zid])||0;
    }

    function bossShinyCaught(item){
      const [zid,foeId]=String(item?.key||'').split(':');
      if(cleared.shinyFoes)return !!cleared.shinyFoes[foeId||zid];
      return (!cleared.openElite?.[zid]||Number(foeId||zid)===Number(cleared.openElite[zid]))&&!!cleared.shinyCaught?.[zid];
    }

    function bossMaxTier(item){
      return item?.chroma&&!bossShinyCaught(item)?6:5;
    }

    function leagueBestTier(regKey){
      return Number(cleared.league?.[regKey])||0;
    }

    function fillGroupedBosses(select,items,shinyOnly=false){
      const prev=select.value;
      const base=items||[];
      const filtered=hideCleared.checked
        ?base.filter(item=>shinyOnly?!bossShinyCaught(item):bossBestTier(item)<bossMaxTier(item))
        :base;
      select.replaceChildren();
      if(!filtered.length){
        const opt=new Option(shinyOnly?'已全部拥有闪光':'已全部通关','');
        opt.disabled=true;
        select.append(opt);
        return;
      }
      for(const reg of new Set(filtered.map(item=>item.region))){
        const group=document.createElement('optgroup');
        group.label=regions[reg]||reg;
        for(const item of filtered.filter(entry=>entry.region===reg))group.append(new Option(item.name,item.key));
        select.append(group);
      }
      if(prev&&[...select.options].some(o=>o.value===prev))select.value=prev;
    }

    function fillLeagueRegions(items){
      const prev=leagueRegion.value;
      const filtered=hideCleared.checked
        ?(items||[]).filter(item=>leagueBestTier(item.key)<5)
        :(items||[]);
      leagueRegion.replaceChildren();
      if(!filtered.length){
        const opt=new Option('已全部通关','');
        opt.disabled=true;
        leagueRegion.append(opt);
        return;
      }
      leagueRegion.append(...filtered.map(item=>new Option(item.name+'（'+item.rooms+'连战）',item.key)));
      if(prev&&[...leagueRegion.options].some(o=>o.value===prev))leagueRegion.value=prev;
      else if(leagueRegion.querySelector('[value="sinnoh"]'))leagueRegion.value='sinnoh';
    }

    function updateChromaTier(selectBoss,selectTier,items,shinyOnly=true){
      const selected=(items||[]).find(item=>item.key===selectBoss.value);
      const isLegend=selectBoss===boss;
      const hidePassedTiers=isLegend?!!hideTiers?.checked:(!shinyOnly&&hideCleared.checked);
      const best=hidePassedTiers&&selected?bossBestTier(selected):0;
      const shinyDone=!isLegend&&hideCleared.checked&&selected?bossShinyCaught(selected):false;
      let firstAvail=null;
      for(const opt of selectTier.options){
        const v=Number(opt.value);
        const noChroma=v===6&&!selected?.chroma;
        const unavailable=v===0?!selected?.noElite:!!selected?.noElite&&v<=5;
        const alreadyCleared=(v>=1&&v<=5&&hidePassedTiers&&v<=best)||(v===6&&shinyDone);
        opt.disabled=!selected||unavailable||noChroma||alreadyCleared;
        opt.hidden=unavailable||alreadyCleared;
        if(!opt.disabled&&!firstAvail)firstAvail=opt;
      }
      const curOpt=selectTier.selectedOptions[0];
      if((!curOpt||curOpt.disabled)&&firstAvail)selectTier.value=firstAvail.value;
    }

    function updateLeagueTier(){
      const reg=leagueRegion.value;
      const best=hideCleared.checked&&reg?leagueBestTier(reg):0;
      let firstAvail=null;
      for(const opt of leagueTier.options){
        const v=Number(opt.value);
        const alreadyCleared=hideCleared.checked&&v<=best;
        opt.disabled=!reg||alreadyCleared;
        opt.hidden=alreadyCleared;
        if(!opt.disabled&&!firstAvail)firstAvail=opt;
      }
      const curOpt=leagueTier.selectedOptions[0];
      if((!curOpt||curOpt.disabled)&&firstAvail)leagueTier.value=firstAvail.value;
    }

    function updateSweepHint(){
      if(!sweepShinyHint||!sweepCatchShiny)return;
      const normalOn=!!sweepCatchNormal?.checked;
      const shinyOn=sweepCatchShiny.checked;
      const parts=[];
      if(normalOn){
        parts.push('已开启捕捉普通传说：先捕获勾选的未捉普通神兽（游走神兽剩余游走果 <1 小时自动补吃），再进行精英挑战');
      }
      parts.push(shinyOn
        ?'已开启捕捉异色：扫荡完精英 1–6 阶后，将继续重复捕捉该神兽异色精灵直到捕获'
        :'关闭捕捉异色：仅扫荡精英 1–5 阶与第 6 阶闪光挑战，不继续抓异色精灵');
      const base=parts.join('；')+'。';
      sweepShinyHint.textContent=base+'（扫荡过程中请保持 Pokémon 面板和游戏页打开）';
      sweepShinyHint.classList.toggle('is-on',shinyOn||normalOn);
    }

    function getSweepLegendEntries(){
      if(!catalog?.legendBosses)return [];
      const byZone=new Map();
      const hasOpen=Object.keys(cleared.openElite||{}).length>0;
      const hasNormal=Object.keys(cleared.normalState||{}).length>0;
      const catchNormalOn=!!sweepCatchNormal?.checked;
      for(const item of catalog.legendBosses){
        const [zid,fid]=String(item.key||'').split(':');
        if(!zid)continue;
        const activeFoe=cleared.openElite?.[zid];
        if(activeFoe&&Number(fid||zid)!==Number(activeFoe))continue;
        if(bossShinyCaught(item))continue;
        const eliteOpen=hasOpen?!!activeFoe:true;
        const normSt=hasNormal?(cleared.normalState?.[zid]||'locked'):'done';
        const normalOpen=normSt==='open'||normSt==='roam_open';
        const isOpen=catchNormalOn?(normSt==='done'?eliteOpen:normalOpen):eliteOpen;
        const matchesActive=activeFoe&&(fid?Number(fid)===Number(activeFoe):Number(zid)===Number(activeFoe));
        const prev=byZone.get(zid);
        if(!prev||(matchesActive&&!prev.matchesActive)){
          byZone.set(zid,{zid,item,isOpen,eliteOpen,normSt,normalOpen,isRoam:!!cleared.isRoam?.[zid],matchesActive});
        }
      }
      return [...byZone.values()].sort((a,b)=>Number(b.isOpen)-Number(a.isOpen));
    }

    function getSweepLeagueEntries(){
      if(!catalog?.leagueRegions)return [];
      const hasOpen=Object.keys(cleared.openLeague||{}).length>0;
      return catalog.leagueRegions
        .filter(reg=>leagueBestTier(reg.key)<5)
        .map(reg=>({reg,key:reg.key,isOpen:hasOpen?!!cleared.openLeague?.[reg.key]:true}))
        .sort((a,b)=>Number(b.isOpen)-Number(a.isOpen));
    }

    function updateSweepStartLabel(){
      if(!autoGoBtn||autoGoRunning)return;
      const lEntries=getSweepLegendEntries();
      const gEntries=getSweepLeagueEntries();
      const nL=lEntries.filter(e=>sweepSelectedLegends.has(e.zid)).length;
      const nG=gEntries.filter(e=>sweepSelectedLeagues.has(e.key)).length;
      const total=nL+nG;
      const pct=Math.round(autoGoThreshold*100);
      autoGoBtn.textContent=total
        ?`开始一键扫荡（已选 ${total} 项 · 胜率 ≥ ${pct}%）`
        :'请先勾选至少一个扫荡目标';
      autoGoBtn.disabled=!total;
    }

    function renderSweepLists(){
      if(!sweepLegendList||!sweepLeagueList)return;
      const lEntries=getSweepLegendEntries();
      const gEntries=getSweepLeagueEntries();
      const lFrag=document.createDocumentFragment();
      const regOrder=['kanto','johto','hoenn','sinnoh','unova','kalos'];
      const byReg=new Map();
      for(const entry of lEntries){
        const r=entry.item.region||'other';
        if(!byReg.has(r))byReg.set(r,[]);
        byReg.get(r).push(entry);
      }
      const sortedRegs=[...byReg.keys()].sort((a,b)=>{
        const ia=regOrder.indexOf(a), ib=regOrder.indexOf(b);
        return (ia<0?99:ia)-(ib<0?99:ib);
      });
      for(const regKey of sortedRegs){
        const listInReg=byReg.get(regKey);
        const box=node('div','','elite-sweep-reg-box');
        const head=node('div','','elite-sweep-reg-head');
        const allChecked=listInReg.every(e=>sweepSelectedLegends.has(e.zid));
        const toggleBtn=node('button',allChecked?'取消本区':'全选本区');
        toggleBtn.type='button';
        toggleBtn.onclick=()=>{
          for(const e of listInReg){
            if(allChecked)sweepSelectedLegends.delete(e.zid);
            else sweepSelectedLegends.add(e.zid);
          }
          void chrome.storage.local.set({[sweepLegendsKey]:[...sweepSelectedLegends]}).catch(()=>{});
          renderSweepLists();
        };
        head.append(node('span',(regions[regKey]||regKey)+'（'+listInReg.length+'）'),toggleBtn);
        const chips=node('div','','elite-sweep-chips');
        for(const entry of listInReg){
          const checked=sweepSelectedLegends.has(entry.zid);
          const label=document.createElement('label');
          label.className='elite-sweep-chip'+(checked?' is-checked':'')+(entry.isOpen?'':' is-locked');
          const cb=document.createElement('input');
          cb.type='checkbox';
          cb.checked=checked;
          cb.onchange=()=>{
            if(cb.checked)sweepSelectedLegends.add(entry.zid);
            else sweepSelectedLegends.delete(entry.zid);
            void chrome.storage.local.set({[sweepLegendsKey]:[...sweepSelectedLegends]}).catch(()=>{});
            renderSweepLists();
          };
          const shortName=entry.item.name.replace(/\s*\(Lv\.\d+\).*$/,'').trim();
          const best=bossBestTier(entry.item);
          const stg=Number(cleared.chromaStage?.[entry.zid])||0;
          const maxTier=entry.item.chroma?6:5;
          let badge;
          if(sweepCatchNormal?.checked&&entry.normSt&&entry.normSt!=='done'){
            if(entry.normalOpen)badge=entry.item.noElite?'普通→异色':`普通→精英${maxTier}`;
            else if(entry.normSt==='closed'||entry.normSt==='wait')badge='普通(待开放)';
            else if(entry.normSt==='sealed')badge='需解谜';
            else badge='未解锁';
          }else if(entry.item.noElite){
            badge=entry.isOpen&&stg>=2?'可捉异色':'暂不可打';
          }else{
            badge=!entry.isOpen
              ?'暂不可打'
              :(best<5?`精英${best+1}→${maxTier}`:(stg===2?'异色团体战':stg===1?'闪光挑战':'已通关'));
          }
          label.append(cb,node('span',shortName),node('small',badge));
          chips.append(label);
        }
        box.append(head,chips);
        lFrag.append(box);
      }
      if(!lEntries.length)lFrag.append(node('span','所有神兽均已捕获异色','elite-sweep-hint'));
      sweepLegendList.replaceChildren(lFrag);

      const gFrag=document.createDocumentFragment();
      for(const entry of gEntries){
        const checked=sweepSelectedLeagues.has(entry.key);
        const label=document.createElement('label');
        label.className='elite-sweep-chip'+(checked?' is-checked':'')+(entry.isOpen?'':' is-locked');
        const cb=document.createElement('input');
        cb.type='checkbox';
        cb.checked=checked;
        cb.onchange=()=>{
          if(cb.checked)sweepSelectedLeagues.add(entry.key);
          else sweepSelectedLeagues.delete(entry.key);
          void chrome.storage.local.set({[sweepLeaguesKey]:[...sweepSelectedLeagues]}).catch(()=>{});
          renderSweepLists();
        };
        const best=leagueBestTier(entry.key);
        const badge=!entry.isOpen?'未开放':`精英${best+1}→5`;
        label.append(cb,node('span',entry.reg.name),node('small',badge));
        gFrag.append(label);
      }
      if(!gEntries.length)gFrag.append(node('span','所有精英联盟均已通关 5 阶','elite-sweep-hint'));
      sweepLeagueList.replaceChildren(gFrag);
      updateSweepStartLabel();
    }

    function rebuildClearedDropdowns(){
      if(!catalog)return;
      fillGroupedBosses(boss,catalog.legendBosses,true);
      updateChromaTier(boss,tier,catalog.legendBosses,true);
      fillLeagueRegions(catalog.leagueRegions||[]);
      updateLeagueTier();
      fillGroupedBosses(megaBoss,catalog.megaZoneBosses||[],true);
      updateChromaTier(megaBoss,megaTier,catalog.megaZoneBosses||[],true);
      renderSweepLists();
    }

    function renderDailyInfo(){
      if(activeMode==='candy'){
        const c=daily.candy;
        if(c?.type){
          const typeZh=catalog?.typeNames?.[c.type]||c.type;
          dailyInfo.replaceChildren(
            node('strong','今日糖果工厂 · '+typeZh+'属性日'),
            node('span',(c.day?'日期 '+c.day+' · ':'')+'自动按当日属性模拟（F1 → F120）')
          );
        }else{
          dailyInfo.replaceChildren(
            node('strong','今日糖果工厂'),
            node('span','正在读取游戏今日属性日…（如长期未显示，请在游戏中打开一次活动页）')
          );
        }
        dailyInfo.hidden=false;
        return;
      }
      if(activeMode==='bloc'){
        const b=daily.bloc;
        if(b?.boss&&b?.taste){
          const bossName=catalog?.blocNames?.[b.boss]||b.name||('#'+b.boss);
          const tasteZh=catalog?.tasteNames?.[b.taste]||b.taste;
          dailyInfo.replaceChildren(
            node('strong','今日宝可方块首领 · #'+b.boss+' '+bossName),
            node('span',(b.day?'日期 '+b.day+' · ':'')+'今日口味：'+tasteZh+'（10 只实时输出队）')
          );
        }else{
          dailyInfo.replaceChildren(
            node('strong','今日宝可方块首领'),
            node('span','正在读取游戏今日首领与口味…（如长期未显示，请在游戏中打开一次活动页）')
          );
        }
        dailyInfo.hidden=false;
        return;
      }
      if(activeMode==='world_boss'){
        dailyInfo.replaceChildren(
          node('strong','世界首领 · 阿尔宙斯 #493 正式战'),
          node('span','6 只主力捕获战模拟（起始之间 · Lv.100）')
        );
        dailyInfo.hidden=false;
        return;
      }
      dailyInfo.hidden=true;
    }

    function syncVisibility(){
      const isSimple=activeMode==='candy'||activeMode==='bloc';
      const isTowerClimb=activeMode==='tower'&&towerSubmode.value==='climb';
      const isDaily=activeMode==='daily';
      const isSimbox=activeMode==='simbox';
      for(const field of modeFields){
        const modes=field.dataset.modes.split(/\s+/);
        field.hidden=!modes.includes(activeMode);
      }
      if(activeMode==='tower'){
        towerFloorLabel.hidden=isTowerClimb;
        towerTheme1Label.hidden=isTowerClimb;
        towerTheme2Label.hidden=isTowerClimb;
        towerMaxFloorLabel.hidden=!isTowerClimb;
      }
      grid.hidden=isSimple||activeMode==='world_boss'||activeMode==='sweep'||isDaily||isSimbox;
      exclusionsWrap.hidden=isSimple||isDaily||isSimbox||(simBox.active&&activeMode!=='sweep');
      actionRow.hidden=isDaily||isSimbox;
      actionRow.classList.toggle('is-simple',isSimple);
      runsLabel.hidden=isSimple||isTowerClimb;
      const leftHidden=runsLabel.hidden&&hideClearedWrap.hidden&&activeMode!=='sweep'&&!isDaily&&!isSimbox;
      leftCol.hidden=leftHidden;
      actionRow.classList.toggle('is-single-col',leftHidden);
      const isTower=activeMode==='tower';
      const isSweep=activeMode==='sweep';
      ignoreMining.closest('label').hidden=isSweep||isDaily||isSimbox;
      submitRow.hidden=isSweep||isDaily||isSimbox;
      applyBtn.hidden=isTower||isSimbox;
      submitRow.classList.toggle('is-single',isTower);
      if(isSweep)renderSweepLists();
      if(isDaily)renderDailyPanel();
      if(isSimbox)renderSimBox();
      renderDailyInfo();
    }

    function setMode(mode){
      activeMode=mode;
      void chrome.storage.local.set({[activeModeKey]:mode}).catch(()=>{});
      for(const tab of modeTabs)tab.setAttribute('aria-pressed',String(tab.dataset.mode===mode));
      const hideLabel=byId('elite-hide-cleared-label');
      if(hideLabel)hideLabel.textContent=mode==='league_elite'?'隐藏已挑战过的精英':'隐藏已有闪光';
      syncVisibility();
      result.replaceChildren();
      resetApplyBtn();
      if((mode==='candy'&&!daily.candy?.type)||(mode==='bloc'&&(!daily.bloc?.boss||!daily.bloc?.taste))){
        void refreshChoices();
      }
      if(mode==='daily'){
        void refreshDailyStatus(true);
        if(!daily.candy?.type)void refreshChoices();
      }
      if(mode==='simbox'){
        populateSimboxSpecies();
        renderSimBox();
      }
    }

    function renderChoices(focusKey){
      const query=search.value.trim().toLowerCase();
      const selected=choices.filter(choice=>excluded.has(choice.key));
      const allAvail=choices.filter(choice=>!excluded.has(choice.key)&&choice.searchText.includes(query));
      const MAX_SHOW=60;
      const available=allAvail.slice(0,MAX_SHOW);
      count.textContent='已禁用 '+selected.length+' 只';
      const rows=document.createDocumentFragment();
      let focus;
      for(const choice of [...selected,...available]){
        const label=document.createElement('label');
        const input=document.createElement('input');
        input.type='checkbox';
        input.checked=excluded.has(choice.key);
        input.dataset.key=choice.key;
        if(choice.key===focusKey)focus=input;
        label.append(input,node('span',choice.label));
        rows.append(label);
      }
      if(allAvail.length>MAX_SHOW){
        rows.append(node('span','还有 '+(allAvail.length-MAX_SHOW)+' 只未展开，请输入关键字筛选。'));
      }
      if(!selected.length&&!available.length)rows.append(node('span',query?'没有匹配的宝可梦。':'暂无可选宝可梦。'));
      list.replaceChildren(rows);
      if(focus){
        if(excluded.has(focusKey))list.scrollTop=0;
        try{focus.focus({preventScroll:true});}catch{}
      }
    }

    async function readBox(sweepTarget){
      await saved;
      const box=await send('mega-elite-box',{options:{includeMining:activeMode!=='sweep'&&!autoGoRunning&&!dailyRunning&&ignoreMining.checked,sweepTarget}});
      const useSimBox=!sweepTarget&&simBox.active&&activeMode!=='sweep'&&activeMode!=='daily'&&activeMode!=='simbox';
      if(!useSimBox&&(!Array.isArray(box?.mons)||(!autoGoRunning&&!box.mons.length))){
        const error=Error(box?.error||'请打开游戏页，确认队伍或仓库有宝可梦。');
        error.retryable=!box||/暂未读到游戏数据|等待游戏载入仓库|游戏仓库暂不可用/.test(box.error||'');
        throw error;
      }
      if(box?.daily){
        if(box.daily.candy?.type)daily.candy=box.daily.candy;
        if(box.daily.bloc?.boss&&box.daily.bloc?.taste)daily.bloc=box.daily.bloc;
        renderDailyInfo();
      }
      if(box?.cleared){
        cleared={
          elite:box.cleared.elite||{},
          league:box.cleared.league||{},
          shinyCaught:box.cleared.shinyCaught||{},
          shinyFoes:box.cleared.shinyFoes||null,
          openElite:box.cleared.openElite||{},
          openChroma:box.cleared.openChroma||{},
          chromaStage:box.cleared.chromaStage||{},
          normalState:box.cleared.normalState||{},
          isRoam:box.cleared.isRoam||{},
          openLeague:box.cleared.openLeague||{}
        };
        rebuildClearedDropdowns();
      }
      if(sweepTarget)return box;
      if(useSimBox)return buildSimBoxBox();
      const seen=new Set();
      choices=(box.choices||[]).flatMap(({key,name,mining},index)=>{
        const mon=box.mons[index];
        if(typeof key!=='string'||!mon||seen.has(key))return [];
        seen.add(key);
        const label=(mon.shiny?'异色 ':'')+name+(mining?'（挖矿中）':'')+' · Lv.'+mon.level+'／'+mon.rank+' 阶';
        return [{key,label,searchText:(label+' #'+mon.id).toLowerCase()}];
      });
      renderChoices();
      return box;
    }

    async function refreshChoices(allowRetry=true){
      if(rosterBusy||simulating||(!allowRetry&&pendingApply))return;
      rosterBusy=true;
      exclusions.disabled=true;
      result.replaceChildren();
      resetApplyBtn();
      count.textContent='正在读取仓库…';
      try{
        const box=await readBox();
        if(box?.custom)count.textContent='使用模拟BOX（'+box.mons.length+' 只）';
        if(allowRetry&&!simBox.active&&(!daily.candy?.type||!daily.bloc?.boss)){
          clearTimeout(dailyRetryTimer);
          dailyRetryTimer=setTimeout(()=>{void refreshChoices(false);},1600);
        }
      }
      catch(error){count.textContent=error.message;}
      finally{rosterBusy=false;exclusions.disabled=false;}
    }

    refresh.onclick=()=>void refreshChoices();
    ignoreMining.onchange=()=>{
      void chrome.storage.local.set({[ignoreMiningKey]:ignoreMining.checked}).catch(()=>{});
      void refreshChoices();
    };
    hideCleared.onchange=()=>{
      void chrome.storage.local.set({[hideClearedKey]:hideCleared.checked}).catch(()=>{});
      rebuildClearedDropdowns();
    };
    if(hideTiers){
      hideTiers.onchange=()=>{
        void chrome.storage.local.set({[hideTiersKey]:hideTiers.checked}).catch(()=>{});
        rebuildClearedDropdowns();
      };
    }
    applyBtn.onclick=async()=>{
      if(!pendingApply||simulating)return;
      const job=pendingApply;
      applyBtn.disabled=true;
      applyBtn.textContent='应用中…';
      setApplyMsg('正在写入游戏队伍…');
      try{
        const useAutoBan=!!autoBanToggle?.checked&&(job.mode==='legend_elite'||job.mode==='league_elite');
        const applied=await send('mega-elite-apply',{options:{...job,autoBan:useAutoBan,manualRestore:false}});
        if(!applied?.applied)throw Error(applied?.error||'应用队伍失败，请重试。');
        applyBtn.textContent='已应用';
        const banNote=applied.autoBanCount?'已自动同步 '+applied.autoBanCount+' 只宝可梦的推荐禁招，挑战结束后自动复原。':'';
        const okText='已将 '+applied.count+' 只宝可梦按推荐顺序放入'+(applied.label||'专属队伍')+'。'+banNote+
          (applied.opened?'':'可在游戏对应界面查看已应用的配队。');
        status.textContent=okText;
        setApplyMsg(okText,'ok');
      }catch(error){
        status.textContent=error.message;
        setApplyMsg(error.message,'err');
        applyBtn.textContent='一键应用';
        applyBtn.disabled=false;
      }
    };
    towerSubmode.onchange=()=>syncVisibility();
    search.oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{list.scrollTop=0;renderChoices();},120);};
    list.addEventListener('change',event=>{
      const {key}=event.target.dataset;
      if(!key)return;
      if(event.target.checked)excluded.add(key);
      else excluded.delete(key);
      void chrome.storage.local.set({[exclusionKey]:[...excluded]}).catch(()=>{});
      renderChoices(key);
    });
    for(const tab of modeTabs){
      tab.onclick=()=>{if(!simulating)setMode(tab.dataset.mode);};
    }

    function request(op,options){
      if(!window.SpiderEliteLocalEngine?.call)return Promise.reject(Error('本地模拟引擎未就绪，请刷新重试。'));
      return window.SpiderEliteLocalEngine.call(op,options,msg=>{status.textContent=msg;});
    }

    function buildTeamTable(team,box,indices){
      const table=document.createElement('table');
      table.className='completed-table block-table elite-team-table';
      const head=table.createTHead().insertRow();
      for(const name of ['宝可梦','等级/阶数','禁用招式'])head.append(node('th',name));
      const body=table.createTBody();
      for(const mon of team){
        const rawIdx=Number.isInteger(mon.boxIndex)?indices?.[mon.boxIndex]:undefined;
        const isMining=Number.isInteger(rawIdx)&&!!box?.mons?.[rawIdx]?.mining;
        const row=body.insertRow();
        const tdName=node('td',(mon.shiny?'异色 ':'')+mon.name+(isMining?'（挖矿中）':''),'elite-col-name');
        const tdLv=node('td','Lv.'+mon.level+'·'+mon.rank+'阶','elite-col-lv');
        const hasBan=Array.isArray(mon.ban)&&mon.ban.length>0;
        const tdBan=node('td',hasBan?mon.ban.join('、'):'—',hasBan?'elite-col-ban is-ban':'elite-col-ban');
        row.append(tdName,tdLv,tdBan);
      }
      return table;
    }

    function renderResult(value,box,indices){
      const card=node('div','','elite-result-card');
      card.append(node('h3',value.title));
      const metrics=node('div','','elite-metrics');
      const s=value.summary||{};
      const isTowerClimb=value.mode==='tower'&&value.towerSubMode==='climb';
      if(value.mode==='candy'||isTowerClimb){
        metrics.append(node('span','平均通关 F'+Number(s.avgFloor||0).toFixed(1),'elite-metric is-accent'));
        if(Number.isFinite(s.maxFloor))metrics.append(node('span','最高 F'+s.maxFloor,'elite-metric'));
        if(s.milestones){
          for(const [k,v] of Object.entries(s.milestones)){
            if(typeof v==='number')metrics.append(node('span',k+' 达标 '+pctFmt.format(v),'elite-metric'));
          }
        }
        metrics.append(node('span','模拟 '+(s.runs||0)+' 场','elite-metric'));
      }else if(value.mode==='bloc'){
        metrics.append(
          node('span','平均进度 '+Number(s.avgProgressSteps||0).toFixed(2)+' 档','elite-metric is-accent'),
          node('span','平均总伤 '+numFmt.format(s.avgTotalDamage||0),'elite-metric'),
          node('span','模拟 '+(s.runs||0)+' 场','elite-metric')
        );
      }else{
        metrics.append(
          node('span','估算胜率 '+pctFmt.format(s.winRate||0),'elite-metric is-accent'),
          node('span','模拟 '+(s.runs||0)+' 场','elite-metric')
        );
        if(typeof s.avgSurvivors==='number'){
          metrics.append(node('span','平均存活 '+s.avgSurvivors.toFixed(1)+' 只','elite-metric'));
        }
      }
      card.append(metrics);
      const alertInfo=value.banOptAlert;
      const bannedMons=(value.team||[]).filter(m=>Array.isArray(m.ban)&&m.ban.length>0);
      if(alertInfo||bannedMons.length){
        const boxEl=node('div','','elite-ban-alert');
        const gainText=alertInfo&&alertInfo.beforeText&&alertInfo.afterText
          ?`（${alertInfo.comparedLabel||'较不禁用变化技'}：${alertInfo.beforeText} → ${alertInfo.afterText}${alertInfo.deltaText?'，'+alertInfo.deltaText:''}）`
          :'';
        boxEl.append(node('div','⚡ 变化技优化提醒'+gainText,'elite-ban-alert-title'));
        const list=alertInfo?.items?.length
          ?alertInfo.items.map(it=>it.text).filter(Boolean)
          :bannedMons.map(m=>`${m.name} 禁用 ${m.ban.join('、')}`);
        if(list.length)boxEl.append(node('div',list.join('；'),'elite-ban-alert-body'));
        card.append(boxEl);
      }
      if(isTowerClimb){
        card.append(node('p',s.bannedCount?'以下为全盒冲层中建议禁用变化技的前排宝可梦（共 '+s.fullBoxCount+' 只入塔）：':'全盒共 '+s.fullBoxCount+' 只入塔，前排无需额外禁用变化技（以下为前排主力参考）：','elite-result-note'));
      }
      card.append(buildTeamTable(value.team,box,indices));

      card.append(node('p',(isTowerClimb?'对战塔全盒自动接力。':'')+'搜索候选 '+value.count+' 项'+(value.omitted?' · 模拟站暂未收录 '+value.omitted+' 项':'')+(box.custom?' · 使用模拟BOX（仅内部模拟）':(ignoreMining.checked?' · 已含挖矿中宝可梦':''))+'。','elite-result-note'));

      if(value.mode!=='tower'){
        const maxSlots=value.mode==='bloc'?10:6;
        const slots=value.team.map(mon=>({index:Number.isInteger(mon.boxIndex)?indices[mon.boxIndex]:undefined,id:mon.id,shiny:!!mon.shiny,banKeys:Array.isArray(mon.banKeys)?mon.banKeys:[]}));
        const matched=!box.custom&&!!box.rosterId&&slots.length>0&&slots.length<=maxSlots&&new Set(slots.map(slot=>box.choices?.[slot.index]?.key??slot.index)).size===slots.length
          &&slots.every(slot=>Number.isInteger(slot.index)&&box.mons[slot.index]?.id===slot.id&&box.mons[slot.index]?.shiny===slot.shiny);
        if(matched){
          pendingApply={rosterId:box.rosterId,slots,mode:value.mode==='legend_capture'?'legend_elite':value.mode,zoneId:value.zoneId,region:value.region};
          applyBtn.textContent='一键应用';
          applyBtn.disabled=false;
          applyBtn.title='用推荐阵容替换该模式的专属队伍';
        }else{
          resetApplyBtn();
          applyBtn.title=box.custom?'模拟BOX仅用于内部模拟，不支持一键应用到游戏。':'无法定位推荐个体，请重新模拟。';
        }
      }else{
        resetApplyBtn();
      }

      result.replaceChildren(card);
    }

    load.onclick=async()=>{
      load.disabled=true;
      status.textContent='正在初始化本地引擎…';
      try{
        const data=await request('list');
        if(!data?.legendBosses?.length)throw Error('本地引擎没有提供有效的配队数据。');
        catalog=data;

        rebuildClearedDropdowns();
        populateSimboxSpecies();
        renderSimBox();

        const typeEntries=Object.entries(data.typeNames||{});
        towerTheme1.replaceChildren(...typeEntries.map(([k,v])=>new Option(v,k)));
        towerTheme2.replaceChildren(...typeEntries.map(([k,v])=>new Option(v,k)));
        if(towerTheme1.querySelector('[value="dragon"]'))towerTheme1.value='dragon';
        if(towerTheme2.querySelector('[value="ice"]'))towerTheme2.value='ice';

        setMode(activeMode);
        form.hidden=false;
        launch.hidden=true;
        status.textContent='';
        void refreshChoices();
      }catch(error){
        frame?.remove();
        status.textContent=error.message;
      }finally{
        load.disabled=false;
      }
    };

    boss.onchange=()=>updateChromaTier(boss,tier,catalog?.legendBosses);
    leagueRegion.onchange=()=>updateLeagueTier();
    megaBoss.onchange=()=>updateChromaTier(megaBoss,megaTier,catalog?.megaZoneBosses);
    form.addEventListener('change',event=>{
      if(event.target===autoBanToggle||event.target===skipGemToggle||event.target===sweepCatchNormal||event.target===sweepCatchShiny)return;
      result.replaceChildren();resetApplyBtn();
    });

    const SIM_REGIONS=[['kanto','关都'],['johto','城都'],['hoenn','丰缘'],['sinnoh','神奥'],['unova','合众'],['kalos','卡洛斯']];
    const SIM_TASTE_STATS=[['atk','物攻'],['def','物防'],['spa','特攻'],['spd','特防'],['spe','速度']];
    const SIM_TASTE_KEYS=new Set(SIM_TASTE_STATS.map(([key])=>key));
    function normalizeSimBonus(raw){
      const out={};
      for(const [key] of SIM_REGIONS){
        const value=Number(raw?.[key]);
        out[key]=Number.isFinite(value)?Math.max(0,Math.min(0.2,value)):0;
      }
      return out;
    }
    function normalizeSimTaste(raw){
      if(!raw||typeof raw!=='object')return null;
      const h=String(raw.h||'');
      if(!SIM_TASTE_KEYS.has(h))return null;
      const up={};
      if(raw.up&&typeof raw.up==='object'){
        for(const [key,value] of Object.entries(raw.up)){
          if(key===h||!SIM_TASTE_KEYS.has(key))continue;
          const n=Number(value);
          if(Number.isFinite(n)&&n>0)up[key]=Math.min(25,Math.max(0.1,Math.round(n*10)/10));
        }
      }
      return {h,up,n:Math.max(0,Math.trunc(Number(raw.n)||0))};
    }
    function saveSimBox(){
      const payload={
        entries:simBox.entries,
        bonus:simBox.bonus,
        active:simBox.active,
        ignoreLegality:simBox.ignoreLegality,
        autoTeamLv100:simBox.autoTeamLv100,
        autoTeamAllowUnequipMega:simBox.autoTeamAllowUnequipMega,
        autoTeamSearchMode:simBox.autoTeamSearchMode,
        nextId:simBox.nextId,
      };
      void chrome.storage.local.set({[simBoxKey]:payload}).catch(()=>{});
    }
    function simSpeciesName(id,name){
      if(name)return name;
      const sp=catalog?.species?.find(item=>item.id===Number(id));
      return sp?.name||('#'+id);
    }
    function simTasteSummary(taste){
      if(!taste||!taste.h)return '无口味';
      const hLabel=(SIM_TASTE_STATS.find(([key])=>key===taste.h)||['',taste.h])[1];
      const ups=SIM_TASTE_STATS.filter(([key])=>key!==taste.h&&Number(taste.up?.[key])>0).map(([key,label])=>label+'+'+Number(taste.up[key]));
      return '↓'+hLabel+(ups.length?' ↑'+ups.join('/'):' 未设提升');
    }
    function populateSimboxSpecies(){
      if(!simboxAddSpecies)return;
      const prev=simboxAddSpecies.value;
      const species=Array.isArray(catalog?.species)?catalog.species:[];
      simboxAddSpecies.replaceChildren(new Option('添加宝可梦…',''));
      for(const sp of species)simboxAddSpecies.append(new Option('#'+sp.id+' '+sp.name,String(sp.id)));
      if(prev&&[...simboxAddSpecies.options].some(opt=>opt.value===prev))simboxAddSpecies.value=prev;
      if(simboxAddBtn)simboxAddBtn.disabled=!simboxAddSpecies.value;
    }
    function renderSimboxStatus(){
      if(simboxStatus){
        const total=simBox.entries.length;
        const enabled=simBox.entries.filter(entry=>entry.enabled!==false).length;
        simboxStatus.textContent=total
          ?'模拟BOX：'+total+' 只（参与 '+enabled+' 只） · '+(simBox.active?'已启用（上方模式模拟会使用模拟BOX）':'未启用')+'。仅内部模拟，不改游戏存档。'
          :'模拟BOX为空。点「从游戏BOX导入」生成初始阵容，或从下方添加宝可梦。';
      }
      if(simboxActive)simboxActive.checked=simBox.active;
      if(simboxIgnoreLegality)simboxIgnoreLegality.checked=!!simBox.ignoreLegality;
      if(simboxLv100)simboxLv100.checked=!!simBox.autoTeamLv100;
      if(simboxUnequipMega)simboxUnequipMega.checked=!!simBox.autoTeamAllowUnequipMega;
    }
    function renderSimboxGlobal(){
      if(!simboxGlobal)return;
      const frag=document.createDocumentFragment();
      for(const [key,label] of SIM_REGIONS){
        const wrap=document.createElement('label');
        wrap.append(node('span',label+'异色加成 %'));
        const input=document.createElement('input');
        input.type='number';input.min='0';input.max='20';input.step='1';
        input.value=String(Math.round((Number(simBox.bonus?.[key])||0)*1000)/10);
        input.onchange=()=>{
          const pct=Number(input.value);
          simBox.bonus={...simBox.bonus,[key]:Number.isFinite(pct)?Math.max(0,Math.min(20,pct))/100:0};
          input.value=String(Math.round((Number(simBox.bonus[key])||0)*1000)/10);
          saveSimBox();
        };
        wrap.append(input);
        frag.append(wrap);
      }
      simboxGlobal.replaceChildren(frag);
    }
    function buildSimboxRow(entry){
      const row=document.createElement('div');
      row.className='simbox-row';row.dataset.uid=entry.uid;
      const enabled=document.createElement('input');
      enabled.type='checkbox';enabled.checked=entry.enabled!==false;enabled.dataset.field='enabled';enabled.title='参与模拟';
      row.append(enabled);
      const name=node('span',simSpeciesName(entry.id,entry.name),'simbox-name');
      name.append(node('small','#'+entry.id));
      row.append(name);
      const lvWrap=document.createElement('label');lvWrap.className='simbox-mini';
      lvWrap.append(node('span','Lv'));
      const lv=document.createElement('input');
      lv.type='number';lv.min='1';lv.max='100';lv.value=String(entry.level);lv.dataset.field='level';
      lvWrap.append(lv);row.append(lvWrap);
      const rankWrap=document.createElement('label');rankWrap.className='simbox-mini';
      rankWrap.append(node('span','阶'));
      const rank=document.createElement('select');rank.dataset.field='rank';
      for(let i=0;i<=5;i++)rank.append(new Option(String(i),String(i)));
      rank.value=String(entry.rank);
      rankWrap.append(rank);row.append(rankWrap);
      const shinyWrap=document.createElement('label');shinyWrap.className='simbox-mini';
      const shiny=document.createElement('input');
      shiny.type='checkbox';shiny.checked=!!entry.shiny;shiny.dataset.field='shiny';
      shinyWrap.append(shiny,node('span','闪'));row.append(shinyWrap);
      const tasteBtn=node('button','口味：'+simTasteSummary(entry.taste),'is-taste');
      tasteBtn.type='button';tasteBtn.dataset.action='taste';tasteBtn.title='编辑宝可方块口味（影响五项能力）';
      row.append(tasteBtn);
      const del=node('button','✕');del.type='button';del.dataset.action='remove';del.title='从模拟BOX移除';
      row.append(del);
      return row;
    }
    function buildSimboxTasteEditor(entry){
      const box=document.createElement('div');
      box.className='simbox-taste-editor';box.dataset.uid=entry.uid;
      const hWrap=document.createElement('label');
      hWrap.append(node('span','降能力'));
      const hSel=document.createElement('select');hSel.dataset.tasteH='1';
      hSel.append(new Option('—',''));
      for(const [key,label] of SIM_TASTE_STATS)hSel.append(new Option(label,key));
      hSel.value=entry.taste?.h||'';
      hWrap.append(hSel);box.append(hWrap);
      const current=entry.taste?.up||{};
      for(const [key,label] of SIM_TASTE_STATS){
        const wrap=document.createElement('label');
        wrap.append(node('span',label));
        const input=document.createElement('input');
        input.type='number';input.min='0';input.max='25';input.step='1';
        input.value=String(Number(current[key])||0);
        input.dataset.tasteUp=key;
        input.disabled=!entry.taste?.h||entry.taste.h===key;
        input.title='该属性口味加成点数 0–25（最多约 +20% 能力）';
        wrap.append(input);box.append(wrap);
      }
      const clear=node('button','清空口味');clear.type='button';clear.dataset.action='taste-clear';
      box.append(clear);
      return box;
    }
    function renderSimboxList(){
      if(!simboxList)return;
      const scrollTop=simboxList.scrollTop;
      const query=(simboxSearch?.value||'').trim().toLowerCase();
      const all=simBox.entries;
      const filtered=all.filter(entry=>{
        if(!query)return true;
        return ((entry.name||'')+' #'+entry.id).toLowerCase().includes(query);
      });
      const MAX_SHOW=100;
      const shown=filtered.slice(0,MAX_SHOW);
      const frag=document.createDocumentFragment();
      if(!all.length){
        frag.append(node('div','模拟BOX为空：点上方「从游戏BOX导入」，或从上方选择宝可梦点「＋添加」。','elite-simbox-empty'));
      }else if(!shown.length){
        frag.append(node('div','没有匹配的宝可梦。','elite-simbox-empty'));
      }else{
        for(const entry of shown){
          frag.append(buildSimboxRow(entry));
          if(simExpandedTastes.has(entry.uid))frag.append(buildSimboxTasteEditor(entry));
        }
        if(filtered.length>MAX_SHOW)frag.append(node('div','还有 '+(filtered.length-MAX_SHOW)+' 只未显示，请输入关键字筛选。','elite-simbox-empty'));
      }
      simboxList.replaceChildren(frag);
      simboxList.scrollTop=scrollTop;
    }
    function renderSimBox(){
      renderSimboxStatus();
      renderSimboxGlobal();
      renderSimboxList();
      if(simboxAddBtn)simboxAddBtn.disabled=!(simboxAddSpecies&&simboxAddSpecies.value);
    }
    function buildSimBoxBox(){
      const entries=simBox.entries.filter(entry=>entry.enabled!==false);
      if(!entries.length)throw Error('模拟BOX为空或没有勾选参与的宝可梦，请先在「模拟BOX」页导入或添加。');
      const mons=entries.map(entry=>({
        id:entry.id,
        level:Math.max(1,Math.min(100,Number(entry.level)||100)),
        rank:Math.max(0,Math.min(5,Number(entry.rank)||0)),
        shiny:!!entry.shiny,
        taste:entry.taste?{...entry.taste,up:{...(entry.taste.up||{})}}:null,
        mining:false,
      }));
      const choices=entries.map(entry=>({key:entry.uid,name:simSpeciesName(entry.id,entry.name),mining:false}));
      return {mons,choices,bonus:{...simBox.bonus},rosterId:null,custom:true};
    }
    if(simboxImport)simboxImport.onclick=async()=>{
      simboxImport.disabled=true;
      if(simboxStatus)simboxStatus.textContent='正在读取游戏BOX…';
      try{
        const box=await send('mega-elite-box',{options:{includeMining:false}});
        if(!Array.isArray(box?.mons)||!box.mons.length)throw Error(box?.error||'未读到游戏BOX，请确认已打开游戏页并有宝可梦。');
        const base=Math.max(1,Number(simBox.nextId)||1);
        const entries=box.mons.map((mon,index)=>({
          uid:'sim-'+(base+index),
          id:Number(mon.id),
          name:box.choices?.[index]?.name||simSpeciesName(Number(mon.id)),
          level:Math.max(1,Math.min(100,Math.trunc(Number(mon.level)||100))),
          rank:Math.max(0,Math.min(5,Math.trunc(Number(mon.rank)||0))),
          shiny:!!mon.shiny,
          taste:normalizeSimTaste(mon.taste),
          enabled:true,
        }));
        simBox.entries=entries;
        simBox.nextId=base+entries.length;
        simBox.bonus=normalizeSimBonus(box.bonus);
        simBox.active=true;
        simExpandedTastes.clear();
        saveSimBox();
        renderSimBox();
        if(simboxStatus)simboxStatus.textContent='已从游戏BOX导入 '+entries.length+' 只（仅内部副本，不改游戏存档），已自动启用模拟BOX。';
      }catch(err){
        if(simboxStatus)simboxStatus.textContent='导入失败：'+((err&&err.message)||String(err));
      }finally{simboxImport.disabled=false;}
    };
    if(simboxClear)simboxClear.onclick=async()=>{
      if(!simBox.entries.length)return;
      if(window.spiderConfirm){
        const ok=await window.spiderConfirm('清空模拟BOX','将清空所有模拟BOX条目并关闭「启用模拟BOX」，不影响游戏存档。');
        if(!ok)return;
      }
      simBox.entries=[];simBox.active=false;simBox.nextId=1;simExpandedTastes.clear();
      saveSimBox();renderSimBox();
      if(catalog)void refreshChoices();
    };
    if(simboxActive)simboxActive.onchange=()=>{
      simBox.active=simboxActive.checked;
      saveSimBox();renderSimboxStatus();
      if(!simBox.active&&catalog)void refreshChoices();
    };
    if(simboxIgnoreLegality)simboxIgnoreLegality.onchange=()=>{
      simBox.ignoreLegality=simboxIgnoreLegality.checked;saveSimBox();
    };
    if(simboxLv100)simboxLv100.onchange=()=>{
      simBox.autoTeamLv100=simboxLv100.checked;saveSimBox();
    };
    if(simboxUnequipMega)simboxUnequipMega.onchange=()=>{
      simBox.autoTeamAllowUnequipMega=simboxUnequipMega.checked;saveSimBox();
    };
    if(simboxSearch)simboxSearch.oninput=()=>renderSimboxList();
    if(simboxAddSpecies)simboxAddSpecies.onchange=()=>{
      if(simboxAddBtn)simboxAddBtn.disabled=!simboxAddSpecies.value;
    };
    if(simboxAddBtn)simboxAddBtn.onclick=()=>{
      const id=Number(simboxAddSpecies?.value);
      if(!id)return;
      const sp=catalog?.species?.find(item=>item.id===id);
      simBox.entries.push({uid:'sim-'+(simBox.nextId++),id,name:sp?.name||('#'+id),level:100,rank:0,shiny:false,taste:null,enabled:true});
      saveSimBox();
      if(simboxSearch)simboxSearch.value='';
      renderSimBox();
      if(simboxList)simboxList.scrollTop=simboxList.scrollHeight;
    };
    if(simboxList){
      simboxList.addEventListener('change',event=>{
        const target=event.target;
        if(target.dataset?.tasteH!==undefined){
          const editor=target.closest('[data-uid]');
          const entry=simBox.entries.find(item=>item.uid===editor?.dataset.uid);
          if(!entry)return;
          const h=String(target.value||'');
          if(!h)entry.taste=null;
          else{
            const up={...(entry.taste?.up||{})};
            delete up[h];
            if(!Object.keys(up).length){
              const first=SIM_TASTE_STATS.map(([key])=>key).find(key=>key!==h);
              if(first)up[first]=25;
            }
            entry.taste={h,up,n:entry.taste?.n||0};
          }
          saveSimBox();renderSimboxList();return;
        }
        if(target.dataset?.tasteUp){
          const editor=target.closest('[data-uid]');
          const entry=simBox.entries.find(item=>item.uid===editor?.dataset.uid);
          if(!entry||!entry.taste?.h)return;
          const stat=target.dataset.tasteUp;
          const value=Math.max(0,Math.min(25,Number(target.value)||0));
          const up={...(entry.taste.up||{})};
          if(value>0)up[stat]=value;else delete up[stat];
          entry.taste={h:entry.taste.h,up,n:entry.taste.n||0};
          saveSimBox();renderSimboxList();return;
        }
        const row=target.closest('.simbox-row');
        const entry=simBox.entries.find(item=>item.uid===row?.dataset.uid);
        if(!entry)return;
        const field=target.dataset?.field;
        if(field==='enabled')entry.enabled=target.checked;
        else if(field==='shiny')entry.shiny=target.checked;
        else if(field==='level'){
          entry.level=Math.max(1,Math.min(100,Math.trunc(Number(target.value)||100)));
          target.value=String(entry.level);
        }else if(field==='rank')entry.rank=Math.max(0,Math.min(5,Math.trunc(Number(target.value)||0)));
        else return;
        saveSimBox();
        renderSimboxStatus();
      });
      simboxList.addEventListener('click',event=>{
        const btn=event.target.closest?.('[data-action]');
        if(!btn)return;
        const action=btn.dataset.action;
        const row=btn.closest('.simbox-row');
        const editor=btn.closest('.simbox-taste-editor');
        const uid=row?.dataset.uid||editor?.dataset.uid;
        const entry=simBox.entries.find(item=>item.uid===uid);
        if(!entry)return;
        if(action==='taste'){
          if(simExpandedTastes.has(uid))simExpandedTastes.delete(uid);else simExpandedTastes.add(uid);
          renderSimboxList();return;
        }
        if(action==='taste-clear'){
          entry.taste=null;saveSimBox();renderSimboxList();return;
        }
        if(action==='remove'){
          const index=simBox.entries.indexOf(entry);
          if(index>=0)simBox.entries.splice(index,1);
          simExpandedTastes.delete(uid);
          saveSimBox();renderSimBox();return;
        }
      });
    }

    function collectOptions(){
      const base={mode:activeMode,runs:Number(runs.value)||300};
      if(activeMode==='legend_elite'){
        if(!tier.value||tier.selectedOptions[0]?.disabled)throw Error('请选择有效的传说挑战难度。');
        return {...base,mode:tier.value==='0'?'legend_capture':'legend_elite',boss:boss.value,tier:Number(tier.value)};
      }
      if(activeMode==='league_elite')return {...base,region:leagueRegion.value,tier:Number(leagueTier.value)};
      if(activeMode==='mega_raid')return {...base,boss:megaBoss.value,tier:Number(megaTier.value)};
      if(activeMode==='world_boss')return {mode:'world_boss',runs:Number(runs.value)||300};
      if(activeMode==='candy')return {mode:'candy',candyType:daily.candy?.type||''};
      if(activeMode==='bloc')return {mode:'bloc',blocBossId:daily.bloc?.boss||0,blocTaste:daily.bloc?.taste||''};
      if(activeMode==='tower')return {
        mode:'tower',towerSubMode:towerSubmode.value,
        towerFloor:Number(towerFloor.value)||80,towerMaxFloor:Number(towerMaxFloor.value)||200,
        towerTheme1:towerTheme1.value||'dragon',towerTheme2:towerTheme2.value||'ice',
        runs:Number(runs.value)||300
      };
      return base;
    }

    form.onsubmit=async event=>{
      event.preventDefault();
      if(rosterBusy||simulating||dailyRunning)return;
      clearTimeout(dailyRetryTimer);
      simulating=true;
      const controls=[...form.querySelectorAll('button,select,input,fieldset')];
      controls.forEach(el=>{el.disabled=true;});
      status.textContent='正在读取当前游戏仓库…';
      result.replaceChildren();
      resetApplyBtn();
      try{
        const box=await readBox();
        const options=collectOptions();
        const useExclusions=!box.custom&&activeMode!=='candy'&&activeMode!=='bloc';
        const indices=box.mons.flatMap((_,index)=>useExclusions&&excluded.has(box.choices?.[index]?.key)?[]:[index]);
        if(!indices.length)throw Error(box.custom?'模拟BOX里没有勾选参与的宝可梦，请到「模拟BOX」页调整。':'当前仓库的宝可梦已全部禁用，请取消一部分勾选。');
        status.textContent='正在搜索 '+indices.length+' 只宝可梦的最优阵容…';
        const groupMap=new Map();
        const groups=indices.map(index=>{
          const key=box.choices?.[index]?.key??index;
          if(!groupMap.has(key))groupMap.set(key,groupMap.size);
          return groupMap.get(key);
        });
        const customOptions=box.custom?{
          allyShinyBonus:0.2,
          ignoreLegality:simBox.ignoreLegality===true,
          autoTeamLv100:simBox.autoTeamLv100===true,
          autoTeamAllowUnequipMega:simBox.autoTeamAllowUnequipMega===true,
          autoTeamSearchMode:simBox.autoTeamSearchMode==='deep'?'deep':'standard',
        }:{};
        const value=await request('run',{...options,...customOptions,mons:indices.map(index=>box.mons[index]),groups,bonus:box.bonus});
        renderResult(value,box,indices);
        status.textContent='';
      }catch(error){
        status.textContent=error.message;
        if(error.message.startsWith('模拟超时')){
          form.hidden=true;
          launch.hidden=false;
        }
      }finally{
        simulating=false;
        controls.forEach(el=>{el.disabled=false;});
        if(simboxAddBtn)simboxAddBtn.disabled=!(simboxAddSpecies&&simboxAddSpecies.value);
        if(!pendingApply)applyBtn.disabled=true;
        updateChromaTier(boss,tier,catalog?.legendBosses);
        updateLeagueTier();
        updateChromaTier(megaBoss,megaTier,catalog?.megaZoneBosses);
      }
    };

    for(const btn of autoGoRateBtns){
      btn.onclick=()=>{
        if(autoGoRunning)return;
        const pct=Number(btn.dataset.autogoRate)||75;
        autoGoThreshold=pct/100;
        for(const b of autoGoRateBtns)b.setAttribute('aria-pressed',String(b===btn));
        void chrome.storage.local.set({[sweepRateKey]:pct}).catch(()=>{});
        updateSweepStartLabel();
      };
    }
    runs.onchange=()=>{
      void chrome.storage.local.set({[runsKey]:runs.value}).catch(()=>{});
    };

    if(sweepCatchNormal){
      sweepCatchNormal.onchange=()=>{
        updateSweepHint();
        void chrome.storage.local.set({[sweepCatchNormalKey]:sweepCatchNormal.checked}).catch(()=>{});
        renderSweepLists();
      };
    }
    if(sweepCatchShiny){
      sweepCatchShiny.onchange=()=>{
        updateSweepHint();
        void chrome.storage.local.set({[sweepCatchShinyKey]:sweepCatchShiny.checked}).catch(()=>{});
      };
    }
    if(autoBanToggle){
      autoBanToggle.onchange=()=>{
        void chrome.storage.local.set({[autoBanKey]:autoBanToggle.checked}).catch(()=>{});
      };
    }
    if(skipGemToggle){
      skipGemToggle.onchange=()=>{
        void chrome.storage.local.set({[skipGemKey]:skipGemToggle.checked}).catch(()=>{});
      };
    }
    if(sweepLegendAll){
      sweepLegendAll.onclick=()=>{
        for(const e of getSweepLegendEntries())sweepSelectedLegends.add(e.zid);
        void chrome.storage.local.set({[sweepLegendsKey]:[...sweepSelectedLegends]}).catch(()=>{});
        renderSweepLists();
      };
    }
    if(sweepLegendClear){
      sweepLegendClear.onclick=()=>{
        sweepSelectedLegends.clear();
        void chrome.storage.local.set({[sweepLegendsKey]:[]}).catch(()=>{});
        renderSweepLists();
      };
    }
    if(sweepLeagueAll){
      sweepLeagueAll.onclick=()=>{
        for(const e of getSweepLeagueEntries())sweepSelectedLeagues.add(e.key);
        void chrome.storage.local.set({[sweepLeaguesKey]:[...sweepSelectedLeagues]}).catch(()=>{});
        renderSweepLists();
      };
    }
    if(sweepLeagueClear){
      sweepLeagueClear.onclick=()=>{
        sweepSelectedLeagues.clear();
        void chrome.storage.local.set({[sweepLeaguesKey]:[]}).catch(()=>{});
        renderSweepLists();
      };
    }

    async function waitBattleDone(stopWhenCatchOff=false,sendBattle=send,zoneId,onProgress){
      while(!autoGoStop){
        if(stopWhenCatchOff&&!sweepCatchShiny?.checked)return false;
        await new Promise(r=>setTimeout(r,2000));
        if(stopWhenCatchOff&&!sweepCatchShiny?.checked)return false;
        const st=await sendBattle('mega-elite-battle-state');
        if(!st||st.error)continue;
        if(zoneId!=null?Number(st.zoneId)!==Number(zoneId):!st.inBattle)return true;
        onProgress?.(st);
      }
      return false;
    }

    function setDailyStatus(text,tone=''){
      if(!dailyStatus)return;
      dailyStatus.textContent=text||'';
      if(tone)dailyStatus.dataset.tone=tone;
      else delete dailyStatus.dataset.tone;
    }
    function appendDailyLog(text,tone=''){
      if(!dailyLog||!text)return;
      const line=node('p',text,tone==='ok'?'is-ok':tone==='err'?'is-err':'');
      dailyLog.append(line);
      dailyLog.scrollTop=dailyLog.scrollHeight;
    }
    function candyBrief(st){
      if(!st)return '读取中…';
      if(st.error)return '暂不可用';
      if(st.unlocked===false||st.why==='locked')return '未解锁';
      const perDay=Math.max(1,Number(st.perDay)||1);
      const runs=Math.max(0,Number(st.runsToday)||0);
      if(st.running)return '进行中 F'+(Number(st.floor)||0);
      if(st.playedToday||runs>=perDay)return '今日已完成 '+runs+'/'+perDay;
      return '剩余 '+(perDay-runs)+'/'+perDay+' 次';
    }
    function raidBrief(st){
      if(!st)return '读取中…';
      if(st.error)return '暂不可用';
      if(st.ready===false)return '名单读取中…';
      if(st.unlocked===false)return '未解锁';
      if(!st.drawn)return '未抽取（先到活动页抽取）';
      if(!st.revealed)return '未揭晓（先点击抽取）';
      if(st.done)return '今日已捕获'+(st.bossName?' '+st.bossName:'');
      if(st.active)return '进行中 '+(st.bossName||'')+' · 已试 '+(Number(st.tries)||0)+' 次';
      return '目标 '+(st.bossName||'')+' · 待出发';
    }
    function syncDailyTaskChecks(){
      for(const [key,cb] of [['candy',dailyTaskCandy],['raid',dailyTaskRaid]]){
        if(!cb)continue;
        const on=dailyTasks.has(key);
        cb.checked=on;
        cb.closest('.elite-sweep-chip')?.classList.toggle('is-checked',on);
      }
      updateDailyButton();
    }
    function updateDailyButton(){
      if(!dailyBtn||dailyRunning)return;
      const n=dailyTasks.size;
      dailyBtn.textContent=n?'开始一键扫荡（已选 '+n+' 项）':'请先勾选要完成的项目';
      dailyBtn.disabled=n===0;
    }
    function dailyTaskRow(key){
      const cb=key==='candy'?dailyTaskCandy:key==='raid'?dailyTaskRaid:null;
      return cb?.closest('[data-daily-task]')||null;
    }
    function applyDailyTaskOrder(){
      if(!dailyTaskBox)return;
      for(const key of dailyOrder){
        const row=dailyTaskRow(key);
        if(row)dailyTaskBox.append(row);
      }
    }
    function saveDailyOrder(){
      if(!dailyOrder.length)return;
      void chrome.storage.local.set({[dailyOrderKey]:[...dailyOrder]}).catch(()=>{});
    }
    function syncDailyOrderFromDom(){
      if(!dailyTaskBox)return;
      const order=[...dailyTaskBox.querySelectorAll('[data-daily-task]')].map(row=>row.dataset.dailyTask).filter(key=>key==='candy'||key==='raid');
      if(order.length===dailyOrder.length){
        dailyOrder=order;
        saveDailyOrder();
      }
    }
    function renderDailyPanel(){
      if(!dailyPanel)return;
      const st=dailyState||{};
      const type=st.type||daily.candy?.type||'';
      const typeZh=type&&catalog?.typeNames?.[type]?catalog.typeNames[type]:type;
      const candyText=candyBrief(dailyState);
      const raidText=raidBrief(dailyRaidState);
      if(dailyBriefCandy)dailyBriefCandy.textContent=candyText;
      if(dailyBriefRaid)dailyBriefRaid.textContent=raidText;
      if(dailyInfoBox){
        dailyInfoBox.replaceChildren(
          node('strong','今日任务状态'),
          node('span','糖果工厂：'+(type?typeZh+'属性日 · ':'')+candyText),
          node('span','异色团体战：'+raidText)
        );
        dailyInfoBox.hidden=false;
      }
      updateDailyButton();
    }
    async function refreshDailyStatus(allowRetry=true){
      if(dailyRunning)return;
      const [candySt,raidSt]=await Promise.all([send('mega-candy-auto-state'),send('mega-raid-auto-state')]);
      if(dailyRunning)return;
      dailyState=candySt||{};
      dailyRaidState=raidSt||{};
      if(candySt?.type&&!daily.candy?.type){
        daily.candy={day:candySt.day||'',type:candySt.type};
        renderDailyInfo();
      }
      renderDailyPanel();
      const candyLoading=!candySt||(candySt.error&&/暂未读到|等待游戏载入|无法读取/.test(candySt.error||''));
      const raidLoading=raidSt&&raidSt.ready===false&&!raidSt.error;
      if(candyLoading||raidLoading){
        if(candyLoading&&candySt?.error)setDailyStatus(candySt.error,'err');
        else setDailyStatus(raidLoading?'正在读取今日异色团体战名单…':'正在读取今日任务状态…');
        if(allowRetry){
          clearTimeout(dailyRefreshTimer);
          dailyRefreshTimer=setTimeout(()=>{void refreshDailyStatus(false);},1600);
        }
        return;
      }
      if(!dailyTasks.size){setDailyStatus('请先勾选要完成的项目。');return;}
      const parts=[];
      for(const key of dailyOrder){
        if(!dailyTasks.has(key))continue;
        if(key==='candy')parts.push('糖果工厂：'+candyBrief(candySt));
        else if(key==='raid')parts.push('异色团体战：'+raidBrief(raidSt));
      }
      let text=parts.join(' ｜ ');
      if(dailyTasks.has('raid')&&raidSt?.ready!==false&&raidSt?.unlocked!==false&&(!raidSt?.drawn||!raidSt?.revealed)){
        text+='。请先在游戏「活动 → 异色团体战」抽取今日目标并完成揭晓。';
      }
      setDailyStatus(text);
    }
    async function waitDailyDelay(ms){
      const end=Date.now()+ms;
      while(!dailyStop&&Date.now()<end){
        await new Promise(r=>setTimeout(r,Math.min(1000,end-Date.now())));
      }
    }
    async function waitDailyCandyDone(){
      const startedAt=Date.now();
      while(!dailyStop){
        await waitDailyDelay(DAILY_POLL_MS);
        if(dailyStop)return {stopped:true};
        const st=await send('mega-candy-auto-state');
        if(dailyStop)return {stopped:true};
        if(!st||st.error){
          if(Date.now()-startedAt>DAILY_WAIT_TIMEOUT_MS)return {timeout:true,error:(st&&st.error)||'连续 30 分钟无法读取糖果工厂状态，请保持游戏页面在前台后重试。'};
          continue;
        }
        dailyState=st;
        renderDailyPanel();
        if(st.running){
          setDailyStatus('糖果工厂进行中 · F'+(Number(st.floor)||0)+'（每 3 分钟检查一次，直到本轮结束）');
        }
        // 单轮持续时间可能超过 30 分钟：只在活动轮次真正结束时才结束等待，不再按固定时长判超时
        if(!st.running)return {finished:true,state:st};
      }
      return {stopped:true};
    }
    async function ensureRaidPrereq(){
      const st=await send('mega-raid-auto-state');
      if(!st||st.error)throw Error(st?.error||'无法读取异色团体战状态，请刷新游戏页后重试。');
      dailyRaidState=st;
      renderDailyPanel();
      if(st.ready===false)throw Error('今日异色团体战名单尚未加载完成，请先在游戏内打开活动页后重试。');
      if(st.unlocked===false)throw Error('尚未解锁异色团体战。');
      if(st.done)return st;
      if(!st.drawn)throw Error('今日异色团体战尚未抽取：请先在游戏「活动 → 异色团体战」抽取今日目标并完成揭晓，再回来扫荡；不需要时请取消勾选异色团体战。');
      if(!st.revealed)throw Error('今日异色团体战尚未完成揭晓：请先在游戏活动页点击抽取并完成揭晓，再回来扫荡。');
      return st;
    }
    async function runDailyRaidTask(){
      let st=await ensureRaidPrereq();
      if(dailyStop)return;
      const startDay=String(st.day||'');
      const region=String(st.drawn||'');
      if(st.done){appendDailyLog('异色团体战：今日已捕获'+(st.bossName?'（'+st.bossName+'）':'')+'。','ok');return;}
      appendDailyLog('异色团体战：今日目标 '+(st.bossName||'#'+st.bossId)+'（'+region+'）');
      if(st.active){
        appendDailyLog('异色团体战：检测到已在进行的今日团体战，等待捕获…');
      }else{
        setDailyStatus('异色团体战 · 正在计算最优阵容并出发…');
        const started=await send('mega-raid-auto-start',{options:{}});
        if(dailyStop)return;
        if(!started||started.error)throw Error(started?.error||'无法开始异色团体战。');
        if(started.done){appendDailyLog('异色团体战：今日已捕获。','ok');return;}
        if(started.running){appendDailyLog('异色团体战：当前团战已在运行中，等待捕获…');}
        else if(started.source==='sim')appendDailyLog('异色团体战：已按模拟器最优阵容配队并出发（己方 '+(Number(started.own)||0)+' 只'+(Number(started.lent)?'，借出 '+started.lent+' 只':'')+'，助战 '+(started.allies||0)+' 人），等待捕获…','ok');
        else appendDailyLog('异色团体战：已按游戏「一键优化」配队并出发（己方 '+((started.team||[]).length)+' 只，助战 '+(started.allies||0)+' 人），等待捕获…','ok');
      }
      setDailyStatus('异色团体战进行中 · 每 3 分钟检查一次，直到捕获完成或手动停止…','ok');
      let lastTries=-1, restarts=0, errorPolls=0;
      while(!dailyStop){
        await waitDailyDelay(DAILY_POLL_MS);
        if(dailyStop)return;
        const cur=await send('mega-raid-auto-state');
        if(dailyStop)return;
        if(!cur||cur.error){
          errorPolls++;
          if(errorPolls>=2)throw Error(cur?.error||'读取异色团体战状态失败，请检查游戏页面后重试。');
          continue;
        }
        errorPolls=0;
        dailyRaidState=cur;
        renderDailyPanel();
        if(cur.done){appendDailyLog('异色团体战：捕获成功！'+(cur.bossName?'（'+cur.bossName+'）':''),'ok');setDailyStatus('异色团体战捕获成功！','ok');return;}
        if(startDay&&cur.day&&cur.day!==startDay)throw Error('异色团体战已跨日，今日目标结束；明天请重新抽取。');
        if(!cur.active){
          if(restarts>=3)throw Error('异色团体战已中断且无法重新进入。');
          restarts++;
          setDailyStatus('异色团体战已中断，正在重新计算阵容并出发…');
          const retry=await send('mega-raid-auto-start',{options:{}});
          if(dailyStop)return;
          if(retry?.done){appendDailyLog('异色团体战：捕获成功！','ok');return;}
          if(retry?.error)throw Error('异色团体战中断后重进失败：'+retry.error);
          appendDailyLog('异色团体战已中断，已重新按'+(retry?.source==='sim'?'模拟器最优阵容':'游戏「一键优化」阵容')+'配队并出发（第 '+restarts+' 次重进）。');
          continue;
        }
        const tries=Number(cur.tries)||0;
        if(tries!==lastTries){
          lastTries=tries;
          const pMax=Number(cur.pityMax)||150;
          setDailyStatus('异色团体战进行中 · '+(cur.bossName||'')+' · 已尝试 '+tries+' 次 · 大师球保底 '+(Number(cur.pity)||0)+'/'+pMax+'（每 3 分钟检查一次，直到捕获完成或手动停止）','ok');
        }
      }
    }
    function setAutoBusy(kind,active){
      try{
        const key=kind==='daily'?'ccExtDailyBusy':'ccExtSweepBusy';
        if(active)localStorage.setItem(key,String(Date.now()));else localStorage.removeItem(key);
      }catch(_){}
    }
    function otherAutoBusy(kind){
      try{
        const key=kind==='daily'?'ccExtSweepBusy':'ccExtDailyBusy';
        const at=Number(localStorage.getItem(key)||0);
        return at>0&&Date.now()-at<120000;
      }catch(_){return false;}
    }
    function markDailyActive(active){
      setAutoBusy('daily',!!active);
      void Promise.resolve(send('mega-daily-active',{active})).catch(()=>{});
    }
    function markSweepActive(active){
      setAutoBusy('sweep',!!active);
      return Promise.resolve(send('mega-sweep-active',{active})).catch(()=>{});
    }
    async function startSweepHeartbeat(){
      clearInterval(sweepActiveTimer);
      await markSweepActive(true);
      sweepActiveTimer=setInterval(()=>void markSweepActive(true),30000);
    }
    function stopSweepHeartbeat(){
      clearInterval(sweepActiveTimer);
      sweepActiveTimer=null;
      void markSweepActive(false);
    }
    async function castAutoBlocksSweep(){
      const st=await send('mega-cast-auto-state');
      return !!(st&&(st.on===true||st.active===true));
    }
    function startDailyHeartbeat(){
      markDailyActive(true);
      clearInterval(dailyActiveTimer);
      dailyActiveTimer=setInterval(()=>markDailyActive(true),60000);
    }
    function stopDailyHeartbeat(){
      clearInterval(dailyActiveTimer);
      dailyActiveTimer=null;
      markDailyActive(false);
    }
    async function startDailySweep(opts={}){
      if(dailyRunning)return;
      if(simulating||autoGoRunning||rosterBusy){
        setDailyStatus('请先等待当前模拟或扫荡结束。','err');
        return;
      }
      const tasks=new Set(dailyTasks);
      if(!tasks.size){
        setDailyStatus('请先勾选要完成的项目。','err');
        return;
      }
      if(otherAutoBusy('daily')){
        setDailyStatus('一键扫荡正在进行中，请先停止后再开始一键日常。','err');
        return;
      }
      dailyRunning=true;
      dailyStop=false;
      startDailyHeartbeat();
      dailyLog?.replaceChildren();
      if(dailyBtn){
        dailyBtn.classList.add('is-running');
        dailyBtn.textContent='停止一键扫荡';
        dailyBtn.disabled=false;
      }
      setDailyStatus('正在检查今日任务状态…');
      renderDailyPanel();
      try{
        if(await castAutoBlocksSweep())throw Error('自动离线已开启，请先关闭自动离线再开始一键扫荡。');
        await saved;
        if(!catalog&&load&&!load.disabled)await load.onclick();
        if(!catalog)throw Error('本地模拟引擎尚未初始化，请稍后重试。');
        if(dailyStop)return;
        const order=dailyOrder.filter(key=>tasks.has(key));
        await saveDailyJob({day:dailyDayKey(),tasks:[...tasks],order:[...order],active:true,startedAt:Date.now()});
        const raidFirst=order.indexOf('raid')>=0&&(order.indexOf('candy')<0||order.indexOf('raid')<order.indexOf('candy'));
        if(raidFirst)await runDailyRaidTask();
        if(tasks.has('candy')&&!dailyStop){
        while(!dailyStop){
          let st=await send('mega-candy-auto-state');
          if(dailyStop)break;
          if(!st||st.error)throw Error(st?.error||'无法读取糖果工厂状态，请刷新游戏页后重试。');
          dailyState=st;
          renderDailyPanel();
          if(st.unlocked===false||st.why==='locked')throw Error('尚未解锁糖果工厂（需先通关丰缘联盟）。');
          if(st.running){
            setDailyStatus('检测到糖果工厂正在进行中（F'+(Number(st.floor)||0)+'），等待本轮结束…');
            appendDailyLog('接续当前进行中的糖果工厂本轮运行…');
            const waited=await waitDailyCandyDone();
            if(waited.stopped){appendDailyLog('已停止等待（当前这轮仍会在游戏里继续跑完）。');break;}
            if(waited.timeout)throw Error(waited.error);
            st=waited.state;
            dailyState=st;
            renderDailyPanel();
            appendDailyLog('当前轮完成：结算 F'+(Number(st.lastFloor)||0)+'（今日 '+st.runsToday+'/'+st.perDay+'）','ok');
            continue;
          }
          if(st.playedToday||Number(st.runsToday)>=Number(st.perDay)){
            appendDailyLog('今日糖果工厂已完成 '+st.runsToday+'/'+st.perDay+' 次。','ok');
            setDailyStatus('今日糖果工厂已完成 '+st.runsToday+'/'+st.perDay+' 次。','ok');
            break;
          }
          let box=await readBox();
          if(dailyStop)break;
          let candyType=box.daily?.candy?.type||daily.candy?.type||st.type||'';
          for(let tryRead=0;!candyType&&tryRead<5&&!dailyStop;tryRead++){
            await new Promise(r=>setTimeout(r,1200));
            if(dailyStop)break;
            box=await readBox();
            candyType=box.daily?.candy?.type||daily.candy?.type||'';
          }
          if(!candyType)throw Error('尚未读到今日糖果工厂属性日，请先在游戏内打开活动页后重试。');
          const attempt=(Number(st.runsToday)||0)+1;
          const total=Math.max(1,Number(st.perDay)||1);
          setDailyStatus('第 '+attempt+'/'+total+' 次 · 正在模拟糖果工厂配队…');
          const indices=box.mons.map((_,index)=>index);
          if(!indices.length)throw Error('当前仓库没有可用于模拟的宝可梦。');
          const groupMap=new Map();
          const groups=indices.map(index=>{
            const key=box.choices?.[index]?.key??index;
            if(!groupMap.has(key))groupMap.set(key,groupMap.size);
            return groupMap.get(key);
          });
          const value=await request('run',{mode:'candy',runs:100,candyType,mons:indices.map(index=>box.mons[index]),groups,bonus:box.bonus});
          if(dailyStop)break;
          const avgFloor=Number(value?.summary?.avgFloor)||0;
          const teamNames=(value?.team||[]).map(mon=>(mon.shiny?'异色 ':'')+mon.name);
          appendDailyLog('第 '+attempt+' 次模拟：平均通关 F'+avgFloor.toFixed(1)+'，队伍：'+(teamNames.join('、')||'—'));
          const slots=(value?.team||[]).map(mon=>({index:Number.isInteger(mon.boxIndex)?indices[mon.boxIndex]:undefined,id:mon.id,shiny:!!mon.shiny,banKeys:Array.isArray(mon.banKeys)?mon.banKeys:[]}));
          const uniqueKeys=new Set(slots.map(slot=>box.choices?.[slot.index]?.key??slot.index));
          const matched=slots.length>0&&slots.length<=6&&uniqueKeys.size===slots.length&&slots.every(slot=>Number.isInteger(slot.index)&&box.mons[slot.index]?.id===slot.id&&box.mons[slot.index]?.shiny===slot.shiny);
          if(!matched)throw Error('无法定位推荐队伍对应的仓库个体，请重试。');
          setDailyStatus('第 '+attempt+'/'+total+' 次 · 正在写入糖果工厂队伍…');
          const applied=await send('mega-elite-apply',{options:{rosterId:box.rosterId,slots,mode:'candy',silent:true,autoBan:false,manualRestore:true}});
          if(dailyStop)break;
          if(!applied?.applied)throw Error(applied?.error||'写入糖果工厂队伍失败。');
          setDailyStatus('第 '+attempt+'/'+total+' 次 · 正在出发…');
          const started=await send('mega-candy-auto-start',{options:{from:1}});
          if(dailyStop)break;
          if(started?.done){appendDailyLog('游戏提示今日糖果工厂次数已用完。');setDailyStatus('今日糖果工厂次数已用完。','ok');break;}
          if(started?.running)appendDailyLog('检测到第 '+attempt+' 次已在运行中（F'+(Number(started.floor)||0)+'）。');
          else if(started?.started)appendDailyLog('第 '+attempt+' 次已出发（今日 '+started.runsToday+'/'+started.perDay+'）。');
          else throw Error(started?.error||'未能开始糖果工厂。');
          setDailyStatus('第 '+attempt+'/'+total+' 次 · 已出发，等待本轮完成（每 3 分钟检查一次，直到本轮结束）…','ok');
          const waited=await waitDailyCandyDone();
          if(dailyStop){appendDailyLog('已停止等待（当前这轮仍会在游戏里继续跑完）。');break;}
          if(waited.stopped)break;
          if(waited.timeout)throw Error(waited.error);
          const done=waited.state||{};
          dailyState=done;
          renderDailyPanel();
          appendDailyLog('第 '+attempt+' 次完成：结算 F'+(Number(done.lastFloor)||0)+'（今日 '+done.runsToday+'/'+done.perDay+'）','ok');
          setDailyStatus('第 '+attempt+' 次完成（F'+(Number(done.lastFloor)||0)+'）','ok');
        }
        }
        if(!raidFirst&&tasks.has('raid')&&!dailyStop)await runDailyRaidTask();
      }catch(err){
        const message=(err&&err.message)||String(err);
        appendDailyLog(message,'err');
        setDailyStatus(message,'err');
      }finally{
        void clearDailyJob();
        dailyRunning=false;
        dailyStop=false;
        stopDailyHeartbeat();
        if(dailyBtn)dailyBtn.classList.remove('is-running');
        updateDailyButton();
        void refreshDailyStatus(true);
      }
    }
    if(dailyBtn){
      dailyBtn.onclick=()=>{
        if(dailyRunning){
          dailyStop=true;
          void clearDailyJob();
          dailyBtn.textContent='正在停止…';
          dailyBtn.disabled=true;
          setDailyStatus('已请求停止：当前这轮仍会在游戏里继续跑完，不再自动开始下一次。');
        }else void startDailySweep();
      };
    }
    function bindDailyTask(key,cb){
      if(!cb)return;
      cb.onchange=()=>{
        if(cb.checked)dailyTasks.add(key);
        else dailyTasks.delete(key);
        syncDailyTaskChecks();
        void chrome.storage.local.set({[dailyTasksKey]:[...dailyTasks]}).catch(()=>{});
        if(!dailyRunning)void refreshDailyStatus(false);
      };
    }
    bindDailyTask('candy',dailyTaskCandy);
    bindDailyTask('raid',dailyTaskRaid);
    if(dailyAllBtn)dailyAllBtn.onclick=()=>{
      dailyTasks.add('candy');
      dailyTasks.add('raid');
      syncDailyTaskChecks();
      void chrome.storage.local.set({[dailyTasksKey]:[...dailyTasks]}).catch(()=>{});
      if(!dailyRunning)void refreshDailyStatus(false);
    };
    if(dailyClearBtn)dailyClearBtn.onclick=()=>{
      dailyTasks.clear();
      syncDailyTaskChecks();
      void chrome.storage.local.set({[dailyTasksKey]:[...dailyTasks]}).catch(()=>{});
      if(!dailyRunning)void refreshDailyStatus(false);
    };
    if(dailyTaskBox){
      dailyTaskBox.addEventListener('dragstart',event=>{
        const row=event.target.closest?.('[data-daily-task]');
        if(!row)return;
        dailyDragKey=row.dataset.dailyTask||'';
        row.classList.add('is-dragging');
        try{event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',dailyDragKey);}catch{}
      });
      dailyTaskBox.addEventListener('dragover',event=>{
        if(!dailyDragKey)return;
        const target=event.target.closest?.('[data-daily-task]');
        if(!target||target.parentElement!==dailyTaskBox)return;
        event.preventDefault();
        try{event.dataTransfer.dropEffect='move';}catch{}
        const row=dailyTaskRow(dailyDragKey);
        if(!row||row===target)return;
        const rect=target.getBoundingClientRect();
        const after=event.clientY>rect.top+rect.height/2;
        dailyTaskBox.insertBefore(row,after?target.nextSibling:target);
      });
      dailyTaskBox.addEventListener('drop',event=>{if(dailyDragKey)event.preventDefault();});
      dailyTaskBox.addEventListener('dragend',()=>{
        if(!dailyDragKey)return;
        const row=dailyTaskRow(dailyDragKey);
        row?.classList.remove('is-dragging');
        dailyDragKey=null;
        syncDailyOrderFromDom();
        if(!dailyRunning)void refreshDailyStatus(false);
      });
    }

    let sweepLease=null;
    let startingSweep=false;
    const checkpoint=(op,data={})=>send('mega-sweep-resume',{op,...data});
    function currentSweepPlan(){
      return {
        legends:[...sweepSelectedLegends],leagues:[...sweepSelectedLeagues],
        runs:runs.value,threshold:autoGoThreshold,excluded:[...excluded],
        catchNormal:!!sweepCatchNormal?.checked,catchShiny:!!sweepCatchShiny?.checked,
        autoBan:!!autoBanToggle?.checked,skipGem:!!skipGemToggle?.checked
      };
    }
    async function startSweep(restored){
        if(startingSweep||autoGoRunning||simulating||dailyRunning||!catalog)return;
        if(!restored&&(rosterBusy||activeMode!=='sweep'))return;
        if(otherAutoBusy('sweep')){
          if(restored)await checkpoint('release',{lease:restored.lease}).catch(()=>{});
          setApplyMsg('一键日常正在进行中，请先停止后再开始一键扫荡','err');
          return;
        }
        startingSweep=true;
        let checkpointState;
        try{
          if(await castAutoBlocksSweep()){
            if(restored)await checkpoint('release',{lease:restored.lease}).catch(()=>{});
            setApplyMsg('自动离线已开启，请先关闭自动离线再开始一键扫荡','err');
            return;
          }
          checkpointState=restored||await checkpoint('start',{plan:currentSweepPlan()});
        }finally{startingSweep=false;}
        if(!checkpointState?.lease){
          setApplyMsg(checkpointState?.error||'等待游戏载入后再启动扫荡','err');
          return;
        }
        sweepLease=checkpointState.lease;
        const plan=checkpointState.plan;
        const sweepSend=async(type,data={})=>{
          const state=await send(type,{...data,sweepLease:checkpointState.lease});
          if(state?.error==='原扫荡已停止或页面已刷新')throw Error(state.error);
          if(!state||/暂未读到游戏数据|游戏冒险界面尚未就绪/.test(state.error||'')){
            const error=Error('扫荡暂时断开，等待游戏恢复');
            error.retryable=true;
            throw error;
          }
          return state;
        };
        const runCount=Number(plan.runs)||300;
        const isCatchShinyOn=()=>!!sweepCatchShiny?.checked;
        const initialLegends=getSweepLegendEntries().filter(e=>plan.legends.includes(e.zid));
        const initialLeagues=getSweepLeagueEntries().filter(e=>plan.leagues.includes(e.key));
        if(!initialLegends.length&&!initialLeagues.length){
          await checkpoint('finish',{lease:sweepLease});
          sweepLease=null;
          setApplyMsg('没有剩余的扫荡目标。','ok');
          return;
        }
        autoGoRunning=true;
        autoGoStop=false;
        simulating=true;
        autoGoBtn.textContent='停止扫荡';
        autoGoBtn.disabled=false;
        autoGoBtn.classList.add('is-running');
        await startSweepHeartbeat();
        let clearedCount=0, skippedCount=0, retry=false;

        async function simulateAndApply(reqPayload,progressPrefix,opts={}){
          status.textContent=progressPrefix+' · 正在模拟配队…';
          setApplyMsg(progressPrefix+' · 计算胜率中…');
          const mode=opts.applyMode||reqPayload.mode;
          const zoneId=Number(reqPayload.boss?.split(':')[0])||null;
          const box=await readBox({mode,zoneId,region:reqPayload.region});
          if(autoGoStop)return {stopped:true};
          const indices=box.mons.flatMap((_,index)=>excluded.has(box.choices?.[index]?.key)?[]:[index]);
          if(!indices.length){
            skippedCount++;
            setApplyMsg(`${progressPrefix} · 没有可上阵的宝可梦，跳过`,'err');
            return {skip:true};
          }
          const groupMap=new Map();
          const groups=indices.map(index=>{
            const key=box.choices?.[index]?.key??index;
            if(!groupMap.has(key))groupMap.set(key,groupMap.size);
            return groupMap.get(key);
          });
          const value=await request('run',{...reqPayload,runs:runCount,mons:indices.map(index=>box.mons[index]),groups,bonus:box.bonus});
          if(autoGoStop)return {stopped:true};
          const winRate=Number(value?.summary?.winRate)||0;
          if(!opts.ignoreWinRate&&winRate<autoGoThreshold){
            skippedCount++;
            setApplyMsg(`${progressPrefix} · 胜率 ${pctFmt.format(winRate)} < ${Math.round(autoGoThreshold*100)}%，跳过后续档位`);
            return {skip:true};
          }
          const slots=value.team.map(mon=>({index:Number.isInteger(mon.boxIndex)?indices[mon.boxIndex]:undefined,id:mon.id,shiny:!!mon.shiny,banKeys:Array.isArray(mon.banKeys)?mon.banKeys:[]}));
          const applied=await sweepSend('mega-elite-apply',{options:{rosterId:box.rosterId,slots,mode:opts.applyMode||value.mode,zoneId:value.zoneId,region:value.region,silent:true,autoBan:!!autoBanToggle?.checked,manualRestore:true}});
          if(!applied?.applied){
            skippedCount++;
            setApplyMsg(`${progressPrefix} · 配队失败：${applied?.error||'跳过'}`,'err');
            return {skip:true};
          }
          return {ok:true,value,winRate};
        }

        async function runOneNormalLegend(entry,posText){
          const zid=entry.zid;
          const shortName=entry.item.name.replace(/\s*\(Lv\.\d+\).*$/,'').trim();
          await readBox();
          const st=cleared.normalState?.[zid];
          if(st==='done')return;
          if(cleared.isRoam?.[zid]){
            const prepPrefix=`${posText} ${shortName} · 游走配队（5号位）`;
            const prep=await simulateAndApply({mode:'legend_elite',boss:entry.item.key,tier:1},prepPrefix,{ignoreWinRate:true,applyMode:'roam_team'});
            if(!prep.ok||autoGoStop)return;
            let lastCh=null;
            while(!autoGoStop){
              const res=await sweepSend('mega-elite-start-battle',{options:{mode:'roam_normal',zoneId:Number(zid)}});
              if(res?.caught){
                setApplyMsg(`${shortName}（游走）已成功捕获！`,'ok');
                await readBox();
                return;
              }
              if(!res?.started){
                skippedCount++;
                setApplyMsg(`${posText} ${shortName} · 游走捕捉跳过：${res?.error||'暂未开放'}`);
                return;
              }
              const movedNote=lastCh!==null&&lastCh!==res.chapter?'（已追踪切换章节）':'';
              lastCh=res.chapter;
              const berryNote=res.ateBerry?' · 已自动补吃游走果子':'';
              const minLeft=res.berryLeftMs?`（游走果剩 ${Math.ceil(res.berryLeftMs/60000)} 分钟）`:'';
              status.textContent=`${posText} ${shortName} · 追踪游走捕捉中 · ${res.chapterName}${movedNote}`;
              setApplyMsg(`${posText} ${shortName} · 在「${res.chapterName}」自动遇敌捕捉中${berryNote}${minLeft}…`,'ok');
              for(let i=0;i<5&&!autoGoStop;i++){
                await new Promise(r=>setTimeout(r,500));
              }
            }
            return;
          }

          // Static normal legendary zone
          if(st!=='open'){
            skippedCount++;
            setApplyMsg(`${posText} ${shortName} · 普通传说暂不可捉（${st==='sealed'?'需解谜':(st==='closed'||st==='wait')?'时段/天气未开放':'未解锁'}）`);
            return;
          }
          const prefix=`${posText} ${shortName} · 捕捉普通传说`;
          const simPayload=entry.item.noElite
            ?{mode:'legend_capture',boss:entry.item.key}
            :{mode:'legend_elite',boss:entry.item.key,tier:1};
          const prep=await simulateAndApply(simPayload,prefix,{ignoreWinRate:true,applyMode:'legend_elite'});
          if(!prep.ok||autoGoStop)return;
          let tries=0;
          while(!autoGoStop){
            tries++;
            const trySuffix=tries>1?`（第 ${tries} 次）`:'';
            const launched=await sweepSend('mega-elite-start-battle',{options:{mode:'legend_normal',zoneId:Number(zid)}});
            if(launched?.caught){
              setApplyMsg(`${shortName}（普通）已成功捕获！`,'ok');
              await readBox();
              return;
            }
            if(!launched?.started){
              skippedCount++;
              setApplyMsg(`${prefix}${trySuffix} · 未能进入普通捕捉：${launched?.error||'跳过'}`);
              return;
            }
            status.textContent=`${prefix}${trySuffix} · 战斗捕捉中…`;
            setApplyMsg(`${prefix}${trySuffix} · 正在挑战捕捉普通传说，等待结算…`,'ok');
            await waitBattleDone(false,sweepSend,zid);
            clearedCount++;
            await new Promise(r=>setTimeout(r,800));
            await readBox();
            if(cleared.normalState?.[zid]==='done'){
              setApplyMsg(`${shortName}（普通）已成功捕获！`,'ok');
              return;
            }
            setApplyMsg(`${prefix} · 第 ${tries} 次未捕获，继续自动重试…`);
          }
        }

        async function runOneLegend(entry,posText){
          const zid=entry.zid;
          const shortName=entry.item.name.replace(/\s*\(Lv\.\d+\).*$/,'').trim();
          const activeFoe=cleared.openElite?.[zid];
          // Pick catalog item matching active form if available
          const activeItem=(catalog.legendBosses||[]).find(it=>{
            const [z,f]=String(it.key||'').split(':');
            return z===zid&&(f?Number(f)===Number(activeFoe):Number(z)===Number(activeFoe));
          })||entry.item;

          const foeId=Number(activeItem.key.split(':')[1]);
          // Phase 1: Elites 1..5 (retry indefinitely until cleared; skip for noElite Drive forms)
          let curBest=bossBestTier(activeItem);
          if(!activeItem.noElite){
            for(let tierNum=curBest+1;tierNum<=5;tierNum++){
              if(autoGoStop)return;
              const prefix=`${posText} ${shortName} · 精英 ${tierNum}`;
              const prep=await simulateAndApply({mode:'legend_elite',boss:activeItem.key,tier:tierNum},prefix);
              if(!prep.ok)return;
              let tries=0;
              while(!autoGoStop){
                tries++;
                const trySuffix=tries>1?`（第 ${tries} 次）`:'';
                const launched=await sweepSend('mega-elite-start-battle',{options:{mode:'legend_elite',zoneId:prep.value.zoneId,foeId,tier:tierNum}});
                if(!launched?.started){
                  skippedCount++;
                  setApplyMsg(`${prefix}${trySuffix} · 未能进入战斗：${launched?.error||'跳过'}`);
                  return;
                }
                status.textContent=`${prefix}${trySuffix} · 胜率 ${pctFmt.format(prep.winRate)} · 战斗进行中…`;
                setApplyMsg(`${prefix}${trySuffix} · 胜率 ${pctFmt.format(prep.winRate)} · 正在挑战，等待结算…`,'ok');
                await waitBattleDone(false,sweepSend,zid);
                clearedCount++;
                await new Promise(r=>setTimeout(r,800));
                await readBox();
                if(bossBestTier(activeItem)>=tierNum)break;
                setApplyMsg(`${prefix} · 第 ${tries} 次未通关，继续自动重打…`);
              }
            }
          }

          // Older game builds can report a separate stage 1 challenge.
          if(autoGoStop)return;
          await readBox();
          let stg=Number(cleared.chromaStage?.[zid])||0;
          let cachedChromaPrep=null;
          if(stg===1&&!bossShinyCaught(activeItem)){
            const prefix=`${posText} ${shortName} · ✦ 闪光挑战`;
            const prep=await simulateAndApply({mode:'legend_elite',boss:activeItem.key,tier:6},prefix);
            if(!prep.ok)return;
            cachedChromaPrep=prep;
            let tries=0;
            while(!autoGoStop){
              tries++;
              const trySuffix=tries>1?`（第 ${tries} 次）`:'';
              const launched=await sweepSend('mega-elite-start-battle',{options:{mode:'legend_elite',zoneId:prep.value.zoneId,foeId,tier:6,allowCatch:false}});
              if(launched?.caught){await readBox();return;}
              if(launched?.raidReady){stg=2;break;}
              if(!launched?.started){
                skippedCount++;
                setApplyMsg(`${prefix}${trySuffix} · 未能进入闪光挑战：${launched?.error||'跳过'}`);
                return;
              }
              status.textContent=`${prefix}${trySuffix} · 胜率 ${pctFmt.format(prep.winRate)} · 战斗进行中…`;
              setApplyMsg(`${prefix}${trySuffix} · 胜率 ${pctFmt.format(prep.winRate)} · 正在挑战第 6 阶闪光，等待结算…`,'ok');
              await waitBattleDone(false,sweepSend,zid);
              clearedCount++;
              await new Promise(r=>setTimeout(r,800));
              await readBox();
              stg=Number(cleared.chromaStage?.[zid])||0;
              if(stg!==1||bossShinyCaught(activeItem))break;
              setApplyMsg(`${prefix} · 第 ${tries} 次未通关，继续自动重打…`);
            }
          }

          // The game handles repeated wins and throws within the shiny raid.
          if(isCatchShinyOn()&&!autoGoStop&&stg===2&&!bossShinyCaught(activeItem)){
            let attempt=0;
            while(!autoGoStop&&isCatchShinyOn()&&!bossShinyCaught(activeItem)){
              attempt++;
              const prefix=`${posText} ${shortName} · ✦ 异色团体战 #${attempt}`;
              let prep=cachedChromaPrep;
              if(!prep){
                prep=await simulateAndApply({mode:'legend_elite',boss:activeItem.key,tier:6},prefix);
                if(!prep.ok)return;
                cachedChromaPrep=prep;
              }
              if(autoGoStop||!isCatchShinyOn())break;
              const launched=await sweepSend('mega-elite-start-battle',{options:{mode:'legend_elite',zoneId:prep.value.zoneId,foeId,tier:6,allowCatch:true}});
              if(launched?.caught){await readBox();return;}
              if(!launched?.started){
                setApplyMsg(`${prefix} · 未能进入捕捉战：${launched?.error||'跳过'}`);
                return;
              }
              const winRateText=`胜率 ${pctFmt.format(prep.winRate)}`;
              status.textContent=`${prefix} · 捕捉中… · ${winRateText}`;
              setApplyMsg(`${prefix} · 每场胜利后由游戏自动投球，等待结算…`,'ok');
              const done=await waitBattleDone(true,sweepSend,zid,st=>{
                if(st.chroma===2&&st.throws>0)status.textContent=`${prefix} · 累计已投 ${st.throws} 球 · ${winRateText}`;
              });
              if(!done){
                await sweepSend('mega-elite-leave-catch',{options:{zoneId:Number(zid)}}).catch(()=>{});
                break;
              }
              clearedCount++;
              await new Promise(r=>setTimeout(r,800));
              await readBox();
              stg=Number(cleared.chromaStage?.[zid])||0;
              if(bossShinyCaught(activeItem)||(stg===3&&Number(cleared.openElite?.[zid])===Number(activeFoe))){
                setApplyMsg(`${shortName} 异色已成功捕获！`,'ok');
                break;
              }
              if(stg!==2)break;
            }
          }
        }

        async function runOneLeague(entry,posText){
          let curBest=leagueBestTier(entry.key);
          for(let tierNum=curBest+1;tierNum<=5;tierNum++){
            if(autoGoStop)return;
            const prefix=`${posText} ${entry.reg.name} · 精英 ${tierNum}`;
            const prep=await simulateAndApply({mode:'league_elite',region:entry.key,tier:tierNum},prefix);
            if(!prep.ok)return;
            let tries=0;
            while(!autoGoStop){
              tries++;
              const trySuffix=tries>1?`（第 ${tries} 次）`:'';
              const launched=await sweepSend('mega-elite-start-battle',{options:{mode:'league_elite',region:entry.key,tier:tierNum}});
              if(!launched?.started){
                skippedCount++;
                setApplyMsg(`${prefix}${trySuffix} · 未能进入联盟战：${launched?.error||'跳过'}`);
                return;
              }
              status.textContent=`${prefix}${trySuffix} · 胜率 ${pctFmt.format(prep.winRate)} · 战斗进行中…`;
              setApplyMsg(`${prefix}${trySuffix} · 胜率 ${pctFmt.format(prep.winRate)} · 正在挑战，等待结算…`,'ok');
              await waitBattleDone(false,sweepSend);
              clearedCount++;
              await new Promise(r=>setTimeout(r,800));
              await readBox();
              if(leagueBestTier(entry.key)>=tierNum)break;
              setApplyMsg(`${prefix} · 第 ${tries} 次未通关，继续自动重打…`);
            }
          }
        }

        try{
          await readBox();
          // Stage 0: Catch all uncaught normal legendaries first if 捕捉普通传说 is ON
          if(sweepCatchNormal?.checked&&initialLegends.length){
            const normalTargets=initialLegends.filter(e=>cleared.normalState?.[e.zid]&&cleared.normalState[e.zid]!=='done');
            for(let i=0;i<normalTargets.length;i++){
              if(autoGoStop)break;
              const entry=normalTargets[i];
              const posText=`[普通 ${i+1}/${normalTargets.length}]`;
              try{
                await runOneNormalLegend(entry,posText);
              }finally{
                if(autoBanToggle?.checked)await sweepSend('mega-elite-restore-bans').catch(()=>{});
              }
            }
            if(!autoGoStop)await readBox();
          }

          const pendingPool=[
            ...initialLegends.map(e=>({kind:'legend',zid:e.zid,entry:e})),
            ...initialLeagues.map(e=>({kind:'league',key:e.key,entry:e}))
          ];
          const doneKeys=new Set(checkpointState.done);
          while(!autoGoStop){
            await readBox();
            const hasOpenElite=Object.keys(cleared.openElite||{}).length>0;
            const hasOpenLeague=Object.keys(cleared.openLeague||{}).length>0;
            const remaining=pendingPool.filter(t=>!doneKeys.has(t.kind+':'+(t.zid||t.key)));
            if(!remaining.length)break;

            const readyNow=[];
            const deferred=[];
            for(const t of remaining){
              const open=t.kind==='legend'
                ?(!hasOpenElite||!!cleared.openElite[t.zid])
                :(!hasOpenLeague||!!cleared.openLeague[t.key]);
              if(open)readyNow.push(t);
              else deferred.push(t);
            }

            if(readyNow.length){
              for(let i=0;i<readyNow.length;i++){
                if(autoGoStop)break;
                const t=readyNow[i];
                const posText=`[${doneKeys.size+1}/${pendingPool.length}]`;
                try{
                  if(t.kind==='legend')await runOneLegend(t.entry,posText);
                  else await runOneLeague(t.entry,posText);
                }finally{
                  if(autoBanToggle?.checked)await sweepSend('mega-elite-restore-bans').catch(()=>{});
                }
                if(autoGoStop)break;
                const completed=t.kind+':'+(t.zid||t.key);
                doneKeys.add(completed);
                await checkpoint('progress',{lease:sweepLease,key:completed});
              }
              continue;
            }

            // All remaining selected targets are currently unavailable -> wait & re-check every 10s
            status.textContent=`当前可打目标已全部扫荡完，等待剩余 ${deferred.length} 个暂不可打目标开放…`;
            setApplyMsg(`等待 ${deferred.length} 个暂不可打目标开放（每 10 秒自动检测，可随时点「停止扫荡」）`);
            for(let s=0;s<10&&!autoGoStop;s++){
              await new Promise(r=>setTimeout(r,1000));
            }
          }
          const doneMsg=autoGoStop
            ?`已手动停止一键扫荡（已挑战 ${clearedCount} 场，跳过 ${skippedCount} 项）。`
            :`一键扫荡全部完成！共挑战 ${clearedCount} 场，未达标/跳过 ${skippedCount} 项。`;
          status.textContent=doneMsg;
          setApplyMsg(doneMsg,'ok');
        }catch(err){
          retry=!!err.retryable&&!autoGoStop;
          status.textContent=err.message;
          setApplyMsg(err.message,retry?'':'err');
        }finally{
          if(autoBanToggle?.checked)await sweepSend('mega-elite-restore-bans').catch(()=>{});
          autoGoRunning=false;
          autoGoStop=false;
          simulating=false;
          stopSweepHeartbeat();
          autoGoBtn.disabled=false;
          autoGoBtn.classList.remove('is-running');
          updateSweepStartLabel();
          void refreshChoices(false);
          await checkpoint(retry?'release':'finish',{lease:sweepLease}).catch(()=>{});
          sweepLease=null;
          if(retry&&resume)queueSweepResume();
        }
    }

    if(autoGoBtn){
      autoGoBtn.onclick=()=>{
        if(autoGoRunning){
          autoGoStop=true;
          autoGoBtn.textContent='正在停止…';
          autoGoBtn.disabled=true;
          void checkpoint('stop',{lease:sweepLease});
        }else void startSweep();
      };
    }
    let resumeTimer;
    let resumingSweep=false;
    function queueSweepResume(delay=1000){
      if(resumeTimer||!resume)return;
      resumeTimer=setTimeout(()=>{
        resumeTimer=null;
        void resumeSweep().catch(error=>setApplyMsg(error.message,'err'));
      },delay);
    }
    async function resumeSweep(){
      if(resumingSweep||startingSweep||autoGoRunning)return;
      resumingSweep=true;
      try{await resumeSavedSweep();}
      finally{resumingSweep=false;}
    }
    async function resumeSavedSweep(){
      const state=await checkpoint('state');
      if(!state||(state.ready===false&&state.pending!==false)){queueSweepResume();return;}
      if(!state.plan)return;
      if(await castAutoBlocksSweep())return;
      setApplyMsg('正在接续上次扫荡…');
      await saved;
      if(!catalog&&!load.disabled)await load.onclick();
      if(!catalog){queueSweepResume(2000);return;}
      const restored=await checkpoint('claim');
      if(!restored?.lease){
        if(!restored||restored.ready===false)queueSweepResume();
        return;
      }
      const {plan}=restored;
      sweepSelectedLegends.clear();
      sweepSelectedLeagues.clear();
      for(const key of plan.legends)sweepSelectedLegends.add(key);
      for(const key of plan.leagues)sweepSelectedLeagues.add(key);
      excluded.clear();
      for(const key of plan.excluded)excluded.add(key);
      if(sweepCatchNormal)sweepCatchNormal.checked=plan.catchNormal;
      if(sweepCatchShiny)sweepCatchShiny.checked=plan.catchShiny;
      if(autoBanToggle)autoBanToggle.checked=plan.autoBan;
      if(skipGemToggle)skipGemToggle.checked=plan.skipGem;
      runs.value=plan.runs;
      autoGoThreshold=plan.threshold;
      for(const button of autoGoRateBtns)button.setAttribute('aria-pressed',String(Number(button.dataset.autogoRate)===plan.threshold*100));
      setMode('sweep');
      try{await readBox();}catch{
        await checkpoint('release',{lease:restored.lease});
        queueSweepResume(2000);
        return;
      }
      await startSweep(restored);
    }
    form.addEventListener('change',()=>{
      if(autoGoRunning&&!autoGoStop&&sweepLease)void checkpoint('settings',{lease:sweepLease,plan:currentSweepPlan()});
    });
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area==='local'&&changes.spiderStopAllTasksAt?.newValue&&autoGoRunning){
        autoGoStop=true;
        autoGoBtn.textContent='正在停止…';
        autoGoBtn.disabled=true;
      }
      if(area==='local'&&changes.spiderStopAllTasksAt?.newValue&&dailyRunning){
        dailyStop=true;
        void clearDailyJob();
        if(dailyBtn){
          dailyBtn.textContent='正在停止…';
          dailyBtn.disabled=true;
        }
      }
    });
    let dailyResumeTrying=false;
    async function maybeResumeDaily(){
      if(dailyResumeTrying||dailyRunning)return;
      dailyResumeTrying=true;
      try{
        let data=null;
        try{data=await chrome.storage.local.get([DAILY_RESUME_KEY,'spiderRefreshResume']);}catch{return;}
        const job=data?.[DAILY_RESUME_KEY];
        if(!job||job.active!==true)return;
        if(data.spiderRefreshResume!==true)return;
        if(job.day!==dailyDayKey()){await clearDailyJob();return;}
        if(!catalog&&load&&!load.disabled)await load.onclick();
        if(!catalog){setTimeout(()=>{dailyResumeTrying=false;void maybeResumeDaily();},4000);return;}
        if(otherAutoBusy('daily')){setTimeout(()=>{dailyResumeTrying=false;void maybeResumeDaily();},3000);return;}
        let castBlocks=false;
        try{castBlocks=await castAutoBlocksSweep();}catch{}
        if(castBlocks){setTimeout(()=>{dailyResumeTrying=false;void maybeResumeDaily();},15000);return;}
        dailyTasks.clear();
        for(const key of job.tasks||[])if(key==='candy'||key==='raid')dailyTasks.add(key);
        if(Array.isArray(job.order)&&job.order.length){
          const order=job.order.filter(key=>key==='candy'||key==='raid');
          if(order.length)dailyOrder=order;
        }
        syncDailyTaskChecks();
        renderDailyPanel();
        setDailyStatus('正在接续上次未完成的一键日常…');
        dailyResumeTrying=false;
        void startDailySweep({resumed:true});
      }finally{dailyResumeTrying=false;}
    }
    if(resume&&autoGoBtn)queueSweepResume(0);
    setTimeout(()=>void maybeResumeDaily(),1200);

    async function onOpen(){
      if(!catalog&&!load.disabled){
        await load.onclick();
      }
      if(activeMode==='daily')void refreshDailyStatus(true);
      if(resume)queueSweepResume(0);
      setTimeout(()=>void maybeResumeDaily(),700);
    }
    return { onOpen, resumeSweep:()=>queueSweepResume(0) };
  }

  window.SpiderElitePanel={setup};
})();

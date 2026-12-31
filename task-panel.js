/* 扫荡与日常：配队统一使用游戏原生引擎。 */
(() => {
  'use strict';
  const regions={kanto:'关都',johto:'城都',hoenn:'丰缘',sinnoh:'神奥',unova:'合众',kalos:'卡洛斯'};
  const pctFmt=new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:1});

  function setup(send,{resume=false}={}) {
    const byId=id=>document.getElementById(id);
    const form=byId('elite-form'),load=byId('elite-load'),launch=byId('elite-launch'),status=byId('elite-status');
    const autoBanToggle=byId('elite-auto-ban'),skipGemToggle=byId('elite-skip-gem');
    const applyMsg=byId('elite-apply-msg');
    const autoGoBtn=byId('elite-autogo-btn'),autoGoRateBtns=[...document.querySelectorAll('[data-autogo-rate]')];
    const sweepCatchNormal=byId('elite-sweep-catch-normal'),sweepCatchShiny=byId('elite-sweep-catch-shiny'),sweepShinyHint=byId('elite-sweep-shiny-hint');
    const sweepLegendList=byId('elite-sweep-legend-list'),sweepLeagueList=byId('elite-sweep-league-list');
    const sweepLegendAll=byId('elite-sweep-legend-all'),sweepLegendClear=byId('elite-sweep-legend-clear');
    const sweepLeagueAll=byId('elite-sweep-league-all'),sweepLeagueClear=byId('elite-sweep-league-clear');
    const dailyPanel=byId('elite-daily-panel'),dailyBtn=byId('elite-daily-btn'),dailyStatus=byId('elite-daily-status');
    const dailyInfoBox=byId('elite-daily-candy-info'),dailyLog=byId('elite-daily-log');
    const dailyTaskCandy=byId('elite-daily-task-candy'),dailyTaskRaid=byId('elite-daily-task-raid');
    const dailyTaskBloc=byId('elite-daily-task-bloc'),dailyBriefBloc=byId('elite-daily-brief-bloc');
    let dailyBlocState=null, dailyBlocToken=null;
    let dailyPlanTasks=null, dailyPlanOrder=null;
    const dailyBriefCandy=byId('elite-daily-brief-candy'),dailyBriefRaid=byId('elite-daily-brief-raid');
    const dailyTaskBox=byId('elite-daily-tasks'),dailyAllBtn=byId('elite-daily-all'),dailyClearBtn=byId('elite-daily-clear');
    const search=byId('elite-exclusion-search'),refresh=byId('elite-exclusion-refresh');
    const list=byId('elite-exclusion-list'),count=byId('elite-exclusion-count'),exclusions=byId('elite-exclusions');
    const modeTabs=[...form.querySelectorAll('.elite-mode-tab')],modeFields=[...form.querySelectorAll('[data-modes]')];
    form.addEventListener('submit',event=>event.preventDefault());
    const exclusionKey='spiderEliteExclusions';
    const sweepCatchNormalKey='spiderEliteSweepCatchNormal';
    const sweepCatchShinyKey='spiderEliteSweepCatchShiny';
    const sweepLegendsKey='spiderEliteSweepLegends';
    const sweepLeaguesKey='spiderEliteSweepLeagues';
    const activeModeKey='spiderEliteActiveMode';
    const sweepRateKey='spiderEliteSweepRate';
    const autoBanKey='spiderEliteAutoBan';
    const skipGemKey='spiderEliteSkipGem';
    const dailyTasksKey='spiderDailyTasks';
    const dailyOrderKey='spiderDailyOrder';
    const excluded=new Set();
    const sweepSelectedLegends=new Set();
    const sweepSelectedLeagues=new Set();
    const dailyTasks=new Set(['candy','raid','bloc']);
    let dailyOrder=['candy','raid'];
    const forceSub=new URLSearchParams(location.search).get('sub')||'';
    const forcedMode=forceSub==='daily'?'daily':forceSub==='sweep'?'sweep':'';
    let activeMode=forcedMode||'sweep';
    let catalog=null;
    let cleared={elite:{},league:{},shinyCaught:{},openElite:{},openChroma:{},chromaStage:{},normalState:{},isRoam:{},openLeague:{}};
    let daily={candy:null,bloc:null};
    let dailyRetryTimer=null;
    let choices=[], rosterBusy=false, simulating=false;
    let autoGoRunning=false, autoGoStop=false, autoGoThreshold=0.75;
    let dailyRunning=false, dailyStop=false, dailyState=null, dailyRaidState=null, dailyRefreshTimer=null, dailyDragKey=null, dailyActiveTimer=null, sweepActiveTimer=null;
    const DAILY_WAIT_TIMEOUT_MS=30*60*1000;
    const DAILY_POLL_MS=3*60*1000;
    const DAILY_RESUME_KEY='pcgDailyResumeV1';
    function dailyDayKey(){try{return new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Paris'});}catch{return new Date().toISOString().slice(0,10);}}
    function saveDailyJob(job){try{return chrome.storage.local.set({[DAILY_RESUME_KEY]:job});}catch{return Promise.resolve();}}
    function clearDailyJob(){try{return chrome.storage.local.remove(DAILY_RESUME_KEY);}catch{return Promise.resolve();}}
    let searchTimer=null;
    const saved=chrome.storage.local.get([exclusionKey,sweepCatchNormalKey,sweepCatchShinyKey,sweepLegendsKey,sweepLeaguesKey,activeModeKey,sweepRateKey,autoBanKey,skipGemKey,dailyTasksKey,dailyOrderKey]).then(data=>{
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
        const picked=data[dailyTasksKey].filter(key=>['candy','raid','bloc'].includes(key));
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
      if(sweepCatchNormal)sweepCatchNormal.checked=!!data[sweepCatchNormalKey];
      if(sweepCatchShiny)sweepCatchShiny.checked=!!data[sweepCatchShinyKey];
      if(autoBanToggle)autoBanToggle.checked=!!data[autoBanKey];
      if(skipGemToggle)skipGemToggle.checked=!!data[skipGemKey];
      if(!forcedMode&&typeof data[activeModeKey]==='string'&&modeTabs.some(t=>t.dataset.mode===data[activeModeKey])){
        activeMode=data[activeModeKey];
      }
      if([50,75,90].includes(Number(data[sweepRateKey]))){
        const pct=Number(data[sweepRateKey]);
        autoGoThreshold=pct/100;
        for(const b of autoGoRateBtns)b.setAttribute('aria-pressed',String(Number(b.dataset.autogoRate)===pct));
      }
      updateSweepHint();
      applyDailyTaskOrder();
      syncDailyTaskChecks();
    }).catch(()=>{});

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



    function bossBestTier(item){
      const zid=String(item?.key||'').split(':')[0];
      return Number(cleared.elite?.[zid])||0;
    }

    function bossShinyCaught(item){
      const [zid,foeId]=String(item?.key||'').split(':');
      if(cleared.shinyFoes)return !!cleared.shinyFoes[foeId||zid];
      return (!cleared.openElite?.[zid]||Number(foeId||zid)===Number(cleared.openElite[zid]))&&!!cleared.shinyCaught?.[zid];
    }



    function leagueBestTier(regKey){
      return Number(cleared.league?.[regKey])||0;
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

    function refreshSweepTargets(){
      if(!catalog)return;
      renderSweepLists();
    }



    function syncVisibility(){
      for(const field of modeFields)field.hidden=!field.dataset.modes.split(' ').includes(activeMode);
      const title=byId('elite-title');if(title)title.textContent=activeMode==='daily'?'一键日常':'一键扫荡';
      if(activeMode==='daily')renderDailyPanel();else renderSweepLists();
    }
    function setMode(mode){
      activeMode=mode==='daily'?'daily':'sweep';
      void chrome.storage.local.set({[activeModeKey]:activeMode}).catch(()=>{});
      for(const tab of modeTabs)tab.setAttribute('aria-pressed',String(tab.dataset.mode===activeMode));
      syncVisibility();
      if(activeMode==='daily')void refreshDailyStatus(true);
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
      const box=await send('mega-elite-box',{options:{includeMining:false,sweepTarget}});
      if((!Array.isArray(box?.mons)||(!autoGoRunning&&!box.mons.length))){
        const error=Error(box?.error||'请打开游戏页，确认队伍或仓库有宝可梦。');
        error.retryable=!box||/暂未读到游戏数据|等待游戏载入仓库|游戏仓库暂不可用/.test(box.error||'');
        throw error;
      }
      if(box?.daily){
        if(box.daily.candy?.type)daily.candy=box.daily.candy;
        if(box.daily.bloc?.boss&&box.daily.bloc?.taste)daily.bloc=box.daily.bloc;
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
        refreshSweepTargets();
      }
      if(sweepTarget)return box;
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
      if(rosterBusy||simulating)return;
      rosterBusy=true;
      exclusions.disabled=true;
      count.textContent='正在读取仓库…';
      try{
        const box=await readBox();
        if(allowRetry&&activeMode==='daily'&&!daily.candy?.type){
          clearTimeout(dailyRetryTimer);
          dailyRetryTimer=setTimeout(()=>{void refreshChoices(false);},1600);
        }
      }
      catch(error){count.textContent=error.message;}
      finally{rosterBusy=false;exclusions.disabled=false;}
    }

    refresh.onclick=()=>void refreshChoices();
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







    let nativeToken=null;
    async function stopNativeSearch(){
      const token=nativeToken;nativeToken=null;
      if(token)await send('mega-mine-battle-op',{options:{op:'task-search-stop',token}});
    }
    async function request(op,options={}){
      const call=(payload)=>send('mega-mine-battle-op',{options:payload,sweepLease:autoGoRunning?sweepLease:undefined});
      if(op==='list'){
        const value=await call({op:'task-catalog'});
        if(!value||value.error)throw Error(value?.error||'游戏配队服务尚未加载。');
        return value;
      }
      if(op!=='run')throw Error('未知配队操作。');
      const {mode,boss,region,tier,roam,autoBan,verify,threshold,candyType}=options;
      const started=await call({op:'task-search-start',mode,boss,region,tier,roam,autoBan,verify,threshold,candyType,uids:(options.mons||[]).map(m=>m.uid)});
      if(!started?.token)throw Object.assign(Error(started?.error||'无法启动原生配队计算。'),{retryable:!started||/尚未加载|尚未就绪|暂未读到/.test(started.error||'')});
      nativeToken=started.token;
      try{
        for(;;){
          if(autoGoStop||dailyStop||nativeToken!==started.token)throw Error('配队计算已停止。');
          await new Promise(resolve=>setTimeout(resolve,500));
          const st=await call({op:'task-search-state',token:started.token});
          if(!st||st.error)throw Object.assign(Error(st?.error||'原生配队服务断开，请重试。'),{retryable:!st||!!st.retryable||/尚未加载|尚未就绪|暂未读到/.test(st.error||'')});
          if(st.stopped)throw Error('配队计算已停止或存档已变化。');
          const p=st.progress;
          if(p?.waits)status.textContent='配队暂停：请回到游戏冒险页，完成离线结算后自动继续。';
          else if(p?.done)status.textContent='原生配队计算中 · 已模拟 '+p.done+' 场';
          if(!st.running){
            if(!st.result)throw Error('原生引擎未返回有效队伍。');
            const byUid=new Map((options.mons||[]).map((m,i)=>[m.uid,i]));
            return {...st.result,team:st.result.team.map(m=>({...m,boxIndex:byUid.get(m.uid)}))};
          }
        }
      }finally{if(nativeToken===started.token)await stopNativeSearch();}
    }
    window.addEventListener('pagehide',()=>{void stopNativeSearch();void stopDailyBloc();});

    load.onclick=async()=>{
      load.disabled=true;
      status.textContent='正在读取游戏配队服务…';
      try{
        const data=await request('list');
        if(!data?.legendBosses?.length)throw Error('游戏尚未提供可用的扫荡目标。');
        catalog=data;

        refreshSweepTargets();
        setMode(activeMode);
        form.hidden=false;
        launch.hidden=true;
        status.textContent='';
        void refreshChoices();
      }catch(error){
        status.textContent=error.message;
        launch.hidden=false;
      }finally{
        load.disabled=false;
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
      for(const [key,cb] of [['candy',dailyTaskCandy],['raid',dailyTaskRaid],['bloc',dailyTaskBloc]]){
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
      dailyBtn.textContent=n?'开始一键日常（已选 '+n+' 项）':'请先勾选要完成的项目';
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
      if(dailyBriefBloc)dailyBriefBloc.textContent=blocBrief(dailyBlocState);
      if(dailyInfoBox){
        dailyInfoBox.replaceChildren(
          node('strong','今日任务状态'),
          node('span','糖果工厂：'+(type?typeZh+'属性日 · ':'')+candyText),
          node('span','异色团体战：'+raidText),
          node('span','宝可方块首领：'+blocBrief(dailyBlocState))
        );
        dailyInfoBox.hidden=false;
      }
      updateDailyButton();
    }
    async function refreshDailyStatus(allowRetry=true){
      if(dailyRunning)return;
      const [candySt,raidSt,blocSt]=await Promise.all([send('mega-candy-auto-state'),send('mega-raid-auto-state'),blocOp('state')]);
      if(dailyRunning)return;
      dailyState=candySt||{};
      dailyRaidState=raidSt||{};
      dailyBlocState=blocSt;
      if(candySt?.type&&!daily.candy?.type){
        daily.candy={day:candySt.day||'',type:candySt.type};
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
      if(dailyTasks.has('bloc'))text+=(text?' ｜ ':'')+'宝可方块首领：'+blocBrief(blocSt);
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
    function blocOp(op,extra={}){return send('mega-mine-battle-op',{options:{op:'daily-bloc-'+op,...extra}});}
    function blocBrief(st){
      if(!st)return '读取中…';
      if(st.error)return st.error;
      if(st.unlocked===false)return '未解锁';
      if(!st.ready)return '请先打开活动页加载';
      return (st.running?'并行执行 · ':st.done?'今日已完成 · ':'待执行 · ')+(st.bossName||'')+' '+(st.runsToday||0)+'/'+(st.perDay||1);
    }
    async function stopDailyBloc(){
      if(dailyBlocToken)await blocOp('stop',{token:dailyBlocToken});
    }
    async function runDailyBloc(){
      try{
        await saved;
        if(dailyStop)return;
        const started=await blocOp('start',{excluded:[...excluded]});
        if(started?.error)throw Error(started.error);
        if(!started?.token&&!started?.done)throw Error('首领任务未连接，请刷新游戏页面。');
        dailyBlocToken=started.token;
        let last='';
        while(!dailyStop){
          const st=await blocOp('state');
          if(!st)throw Error('无法读取首领任务状态。');
          dailyBlocState=st;renderDailyPanel();
          if(st.error)throw Error(st.error);
          if(started.token&&st.token!==started.token)throw Error('首领任务已失效，请重新启动。');
          const text=blocBrief(st);
          if(text!==last){appendDailyLog('宝可方块首领：'+text);last=text;}
          if(!st.running){if(!st.done)throw Error('首领任务未完成，请检查活动状态。');break;}
          await waitDailyDelay(1000);
        }
      }catch(e){appendDailyLog('宝可方块首领：'+e.message,'err');setDailyStatus('宝可方块首领：'+e.message,'err');}
      finally{await stopDailyBloc();dailyBlocToken=null;}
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
      return Promise.resolve(send('mega-daily-active',{active})).catch(()=>null);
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
      clearInterval(dailyActiveTimer);
      dailyActiveTimer=setInterval(()=>void markDailyActive(true),30000);
      return markDailyActive(true);
    }
    function stopDailyHeartbeat(){
      clearInterval(dailyActiveTimer);
      dailyActiveTimer=null;
      markDailyActive(false);
    }
    async function startDailySweep(opts={}){
      await saved;
      if(dailyRunning)return;
      const needsTeam=dailyTasks.has('candy')||dailyTasks.has('raid');
      if(needsTeam&&(simulating||autoGoRunning||rosterBusy)){
        setDailyStatus('请先等待当前模拟或扫荡结束。','err');
        return;
      }
      const tasks=new Set(dailyTasks);
      if(!tasks.size){
        setDailyStatus('请先勾选要完成的项目。','err');
        return;
      }
      if(needsTeam&&otherAutoBusy('daily')){
        setDailyStatus('一键扫荡正在进行中，请先停止后再开始一键日常。','err');
        return;
      }
      dailyRunning=true;
      dailyPlanTasks=tasks;dailyPlanOrder=[...dailyOrder];
      dailyStop=false;
      dailyLog?.replaceChildren();
      const blocRun=tasks.has('bloc')?runDailyBloc():Promise.resolve();
      const dailyLock=needsTeam?startDailyHeartbeat():Promise.resolve({ok:true});
      if(dailyBtn){
        dailyBtn.classList.add('is-running');
        dailyBtn.textContent='停止一键日常';
        dailyBtn.disabled=false;
      }
      setDailyStatus('正在检查今日任务状态…');
      renderDailyPanel();
      try{
        const locked = await dailyLock;
        if (!locked?.ok) throw Error('未能暂停挖矿新派遣，请重试一键日常。');
        if (dailyStop) return;
        if(needsTeam&&await castAutoBlocksSweep())throw Error('自动离线已开启，请先关闭自动离线再开始一键日常。');
        await saved;
        if(needsTeam&&!catalog&&load&&!load.disabled)await load.onclick();
        if(needsTeam&&!catalog)throw Error('游戏配队服务尚未就绪，请稍后重试。');
        if(dailyStop)return;
        const order=dailyPlanOrder.filter(key=>tasks.has(key));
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
          const value=await request('run',{mode:'candy',candyType,mons:indices.map(index=>box.mons[index])});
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
        if(needsTeam)stopDailyHeartbeat();
        await blocRun;
        void clearDailyJob();
        dailyRunning=false;
        dailyPlanTasks=null;dailyPlanOrder=null;
        dailyStop=false;
        if(dailyBtn)dailyBtn.classList.remove('is-running');
        updateDailyButton();
        void refreshDailyStatus(true);
      }
    }
    if(dailyBtn){
      dailyBtn.onclick=()=>{
        if(dailyRunning){
          dailyStop=true;
          void stopDailyBloc();
          void stopNativeSearch();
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
    bindDailyTask('bloc',dailyTaskBloc);
    if(dailyAllBtn)dailyAllBtn.onclick=()=>{
      dailyTasks.add('candy');
      dailyTasks.add('raid');
      dailyTasks.add('bloc');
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
        threshold:autoGoThreshold,excluded:[...excluded],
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
          const value=await request('run',{...reqPayload,roam:opts.applyMode==='roam_team',autoBan:!!autoBanToggle?.checked,verify:!opts.ignoreWinRate,threshold:autoGoThreshold,mons:indices.map(index=>box.mons[index])});
          if(autoGoStop)return {stopped:true};
          const slots=value.team.map(mon=>({index:Number.isInteger(mon.boxIndex)?indices[mon.boxIndex]:undefined,id:mon.id,shiny:!!mon.shiny,banKeys:Array.isArray(mon.banKeys)?mon.banKeys:[]}));
          if(slots.some(slot=>!Number.isInteger(slot.index)||excluded.has(box.choices?.[slot.index]?.key)))throw Error('禁用名单已变化，请重新计算。');
          const options={rosterId:box.rosterId,slots,mode:opts.applyMode||value.mode,zoneId:value.zoneId,region:value.region,silent:true,autoBan:!!autoBanToggle?.checked,manualRestore:true};
          let winRate=Number(value?.summary?.winRate)||0;
          if(!opts.ignoreWinRate){
            if(!value.nativeVerified)throw Error('原生胜率复核失败。');
            if(winRate<autoGoThreshold){
              skippedCount++;
              setApplyMsg(`${progressPrefix} · 胜率 ${pctFmt.format(winRate)} < ${Math.round(autoGoThreshold*100)}%，跳过后续档位`);
              return {skip:true};
            }
          }
          const applied=await sweepSend('mega-elite-apply',{options});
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
            const prep=await simulateAndApply({mode:'legend_capture',boss:entry.item.key},prepPrefix,{ignoreWinRate:true,applyMode:'roam_team'});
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
          const simPayload={mode:'legend_capture',boss:entry.item.key};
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
          void stopNativeSearch();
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
        void stopNativeSearch();
        autoGoBtn.textContent='正在停止…';
        autoGoBtn.disabled=true;
      }
      if(area==='local'&&changes.spiderStopAllTasksAt?.newValue&&dailyRunning){
        dailyStop=true;
        void stopDailyBloc();
        void stopNativeSearch();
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
        const needsTeam=(job.tasks||[]).some(key=>key==='candy'||key==='raid');
        if(needsTeam&&!catalog&&load&&!load.disabled)await load.onclick();
        if(needsTeam&&!catalog){setTimeout(()=>{dailyResumeTrying=false;void maybeResumeDaily();},4000);return;}
        if(needsTeam&&otherAutoBusy('daily')){setTimeout(()=>{dailyResumeTrying=false;void maybeResumeDaily();},3000);return;}
        let castBlocks=false;
        try{if(needsTeam)castBlocks=await castAutoBlocksSweep();}catch{}
        if(castBlocks){setTimeout(()=>{dailyResumeTrying=false;void maybeResumeDaily();},15000);return;}
        dailyTasks.clear();
        for(const key of job.tasks||[])if(['candy','raid','bloc'].includes(key))dailyTasks.add(key);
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
    async function autoPlanState(){
      const [candy,raid,bloc]=await Promise.all([send('mega-candy-auto-state'),send('mega-raid-auto-state'),blocOp('state')]);
      const completed={candy:candy?.playedToday||Number(candy?.runsToday)>=Number(candy?.perDay),raid:raid?.done,bloc:bloc?.done};
      const active={candy:candy?.running,raid:raid?.active,bloc:bloc?.running};
      const selected=dailyRunning&&dailyPlanTasks?dailyPlanTasks:dailyTasks;
      const waiting=(dailyRunning&&dailyPlanOrder?dailyPlanOrder:dailyOrder).filter(key=>selected.has(key)&&!completed[key]);
      return [['candy',candy,candyBrief],['raid',raid,raidBrief],['bloc',bloc,blocBrief]].map(([id,st,brief])=>({
        id,state:!st||st.error?'unknown':active[id]?'running':completed[id]?'done':dailyRunning&&selected.has(id)?'waiting':'stopped',
        text:active[id]||completed[id]||st?.error?brief(st):dailyRunning&&selected.has(id)?
          (id==='bloc'?'独立并行 · '+brief(st):'顺序执行 · '+brief(st)+(waiting[0]&&waiting[0]!==id?' · 等待前项结束':'')):
          selected.has(id)?brief(st):'本次未勾选',
      }));
    }
    return { onOpen, autoPlanState, resumeSweep:()=>queueSweepResume(0) };
  }

  window.PcgTaskPanel={setup};
})();

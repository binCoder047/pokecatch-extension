(() => {
  'use strict';
  const pending=new Map();
  const ops=new Set(['apply-preset','reports','raid-shinies','pokeblock','elite-box','elite-apply','elite-restore-bans','elite-leave-catch','elite-start-battle','elite-battle-state','candy-state','candy-feed','candy-stop','candy-auto-state','candy-auto-start','raid-auto-state','raid-auto-start','ban-list','ban-open','ban-clear-all','ban-stun-spore','craft-rank-check','eat-berry','zone-enter','trade-scan','trade-prepare','exact-loot','claim-all','auto-start','auto-stop','theme-record-apply','score-preset','score-save','score-reset','split-info','split-unmega','save-backup','save-restore','pachi-forecast','train-op','battle-op','ui-op']);

  const BUNDLE_RE=/\/bundle\/(app\.[0-9a-f]+\.js)(?:[?#]|$)/;
  ops.add('runtime-config');
  ops.add('scope-config');
  const LANG_RE=/\/bundle\/(lang-zh-Hans\.[0-9a-f]+\.js)(?:[?#]|$)/;
  let sbFrame=null,sbPort=null,sbOpening=null,sbBooting=null,sbBundle='',sbCorePct=0,sbSeq=0;
  let replayBundle=null;
  const sbPending=new Map();

  // v4.4：地下「显示归来时间」——默认开启（工具箱 localStorage 的 cc-ugEta 或本扩展存储里为 false 时关闭；
  // 工具箱地下面板的开关通过 window message pcg-eta-toggle 同步过来）。
  // 与独立蛛扩展共存时，两个扩展的桥都会向页面引擎发 pc-ch:eta-setting（蛛那边默认关闭），这里在开启状态下
  // 通过检查游戏里是否已有归来时间标签来持续校正，保证两边同时启用时本扩展开启的设置不会被蛛的默认值顶掉。
  const returnTimeKey = 'spiderMineReturnEta';
  let etaDesired = true;
  const sendReturnSetting = enabled => {
    try { window.postMessage({ type: 'pc-ch:eta-setting', enabled: enabled === true }, location.origin); } catch (_) {}
  };
  const etaToolDefault = () => {
    try { const v = localStorage.getItem('cc-ugEta'); return v == null ? null : JSON.parse(v) !== false; } catch (_) { return null; }
  };
  if (location.hostname === 'pokecatch-online.app') {
    etaDesired = etaToolDefault() !== false;
    chrome.storage.local.get(returnTimeKey).then(value => {
      const stored = value[returnTimeKey];
      if (stored !== undefined) etaDesired = stored !== false;
      sendReturnSetting(etaDesired);
    }).catch(() => { sendReturnSetting(etaDesired); });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[returnTimeKey]) {
        etaDesired = changes[returnTimeKey].newValue !== false;
        sendReturnSetting(etaDesired);
      }
    });
    window.addEventListener('message', event => {
      if (event.source !== window || event.origin !== location.origin || !event.data) return;
      if (event.data.type === 'pcg-eta-toggle') {
        etaDesired = event.data.enabled !== false;
        sendReturnSetting(etaDesired);
        try { chrome.storage.local.set({ [returnTimeKey]: etaDesired }).catch(() => {}); } catch (_) {}
      }
    });
    // 开启状态下若游戏地下通道还在但归来时间标签不在（例如被蛛扩展默认的关闭消息顶掉），重新发一次开启
    try {
      setInterval(() => {
        try {
          if (!etaDesired || document.hidden) return;
          const root = document.getElementById('ug-root');
          if (!root) return;
          const hasRecall = root.querySelector('[data-ug-stop]');
          if (hasRecall && !root.querySelector('[data-spider-ug-return]')) sendReturnSetting(true);
        } catch (_) {}
      }, 1500);
    } catch (_) {}
  }

  function activeScriptUrl(re){
    let last='';
    for(const s of Array.from(document.scripts||[]))if(re.test(s.src||''))last=s.src;
    if(last)return last;
    try{
      const entries=performance.getEntriesByType('resource');
      for(let i=entries.length-1;i>=0;i--)if(re.test(entries[i].name))return entries[i].name;
    }catch{}
    return '';
  }
  const activeBundleUrl=()=>activeScriptUrl(BUNDLE_RE);
  const activeLangUrl=()=>activeScriptUrl(LANG_RE);

  function openSandbox(){
    if(sbPort)return Promise.resolve(sbPort);
    if(sbOpening)return sbOpening;
    sbOpening=new Promise((resolve,reject)=>{
      const url=chrome?.runtime?.getURL?.('ug-sandbox.html');
      if(!url)return reject(new Error('no sandbox url'));
      if(sbFrame){try{sbFrame.remove();}catch{}sbFrame=null;}
      const iframe=document.createElement('iframe');
      iframe.src=url;
      iframe.style.cssText='position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none;left:-9999px;top:-9999px;';
      const timer=setTimeout(()=>{try{iframe.remove();}catch{}sbFrame=null;reject(new Error('sandbox timeout'));},15000);
      iframe.addEventListener('load',()=>{
        try{
          const ch=new MessageChannel();
          const port=ch.port1;
          port.onmessage=e=>{
            const msg=e.data;
            if(!msg)return;
            if(msg.type==='ready'){
              clearTimeout(timer);
              sbPort=port;
              resolve(port);
              return;
            }
            const cb=sbPending.get(msg.id);
            if(cb){
              sbPending.delete(msg.id);
              if(msg.ok)cb.resolve(msg.data);
              else cb.reject(new Error(msg.error||'sandbox error'));
            }
          };
          iframe.contentWindow.postMessage({type:'spider-ug-sandbox:connect'},'*',[ch.port2]);
        }catch(err){
          clearTimeout(timer);
          try{iframe.remove();}catch{}
          sbFrame=null;
          reject(err);
        }
      },{once:true});
      iframe.addEventListener('error',()=>{clearTimeout(timer);try{iframe.remove();}catch{}sbFrame=null;reject(new Error('sandbox load error'));},{once:true});
      (document.documentElement||document.body).appendChild(iframe);
      sbFrame=iframe;
    }).finally(()=>{sbOpening=null;});
    return sbOpening;
  }

  function sbCall(payload,timeoutMs=25000){
    return new Promise((resolve,reject)=>{
      if(!sbPort)return reject(new Error('sandbox disconnected'));
      const id=++sbSeq;
      const timer=setTimeout(()=>{sbPending.delete(id);reject(new Error('sandbox call timeout'));},timeoutMs);
      sbPending.set(id,{
        resolve:data=>{clearTimeout(timer);resolve(data);},
        reject:err=>{clearTimeout(timer);reject(err);}
      });
      sbPort.postMessage({...payload,id});
    });
  }

  async function ensureSandbox(corePct=100){
    const appUrl=activeBundleUrl();
    const m=BUNDLE_RE.exec(appUrl);
    if(!appUrl||!m)throw new Error('bundle not found');
    const bundle=m[1];
    const pct=[100,75,50,25].includes(Number(corePct))?Number(corePct):100;
    if(sbPort&&sbBundle===bundle&&sbCorePct===pct)return true;
    if(sbBooting)return sbBooting;
    sbBooting=(async()=>{
      const res=await fetch(appUrl,{credentials:'same-origin'});
      if(!res.ok)throw new Error('fetch bundle failed');
      const src=await res.text();
      if(!/__seal/.test(src))throw new Error('invalid bundle');
      await openSandbox();
      await sbCall({type:'boot',src,bundle,corePct:pct},180000);
      sbBundle=bundle;
      sbCorePct=pct;
      return true;
    })().finally(()=>{sbBooting=null;});
    return sbBooting;
  }

  async function replayArceus(request){
    const url=activeBundleUrl();
    if(!url||new URL(url).origin!==location.origin)throw new Error('game bundle not found');
    if(replayBundle?.url!==url){
      const bundle={url};
      bundle.source=fetch(url,{credentials:'same-origin',mode:'same-origin'}).then(async res=>{
        if(!res.ok)throw new Error('fetch bundle failed');
        return res.text();
      }).catch(err=>{
        if(replayBundle===bundle)replayBundle=null;
        throw err;
      });
      replayBundle=bundle;
    }
    const src=await replayBundle.source;
    await openSandbox();
    return sbCall({type:'arceus-replay',src,request},8000);
  }

  window.addEventListener('message',event=>{
    if(event.source!==window||event.origin!==location.origin||!event.data)return;
    const msg=event.data;
    if(msg.type==='pcg-arceus-replay'){
      replayArceus(msg.request).then(
        result=>window.postMessage({type:'pcg-arceus-replay-result',id:msg.id,result},location.origin),
        ()=>window.postMessage({type:'pcg-arceus-replay-result',id:msg.id,result:{end:'failed'}},location.origin)
      );
      return;
    }
    if(msg.type==='pc-ch:d'){
      pending.get(msg.id)?.(msg.data);
      return;
    }
    if(msg.type==='pc-ch:s'){
      // v4.3 共存：独立蛛扩展在场时，沙盒请求让蛛的桥处理（只保留 pc-ch:d / MegaMineRequest）
      if(document.documentElement?.dataset?.pcgSpider === '1')return;
      (async()=>{
        try{
          await ensureSandbox(msg.corePct);
          const syncRes=await sbCall({type:'sync',saveJson:msg.saveJson},40000);
          window.postMessage({type:'pc-ch:sr',id:msg.id,ok:true,workers:syncRes?.workers||1},location.origin);
        }catch(err){
          window.postMessage({type:'pc-ch:sr',id:msg.id,ok:false,error:String(err?.message||err)},location.origin);
        }
      })();
      return;
    }
    if(msg.type==='pc-ch:m'){
      if(document.documentElement?.dataset?.pcgSpider === '1')return;
      (async()=>{
        try{
          if(!sbPort)throw new Error('sandbox not ready');
          const res=await sbCall({type:'sim',uids:msg.uids,themeKey:msg.themeKey,start:msg.start,seed:msg.seed,withLoot:msg.withLoot,...(msg.bans?{bans:msg.bans}:{})},60000);
          window.postMessage({type:'pc-ch:mr',id:msg.id,ok:true,floors:res.floors,supreme:res.supreme,legend:res.legend,rewards:res.rewards,items:res.items,supremeFloors:res.supremeFloors,fossils:res.fossils,duration:res.duration},location.origin);
        }catch(err){
          window.postMessage({type:'pc-ch:mr',id:msg.id,ok:false,error:String(err?.message||err)},location.origin);
        }
      })();
    }
  });

  window.MegaMineRequest=(request,compatible)=>{
    if(request.type==='mega-mine-pcc-info'){
      let saveJson='';
      try{saveJson=localStorage.getItem('gachamon-save-v1')||'';}catch{}
      return {ok:true,origin:location.origin,appUrl:activeBundleUrl(),langUrl:activeLangUrl(),saveJson};
    }
    const localRead=['mega-raid-shinies','mega-pokeblock','mega-elite-box','mega-elite-apply','mega-elite-restore-bans','mega-elite-leave-catch','mega-elite-start-battle','mega-elite-battle-state','mega-candy-state','mega-candy-feed','mega-candy-stop','mega-candy-auto-state','mega-candy-auto-start','mega-raid-auto-state','mega-raid-auto-start','mega-ban-list','mega-ban-open','mega-ban-clear-all','mega-ban-stun-spore','mega-craft-rank-check','mega-eat-berry','mega-zone-enter','mega-trade-scan','mega-trade-prepare'].includes(request.type);
    const calculation = request.type.startsWith('mega-mine-calc-');
    const op = request.type.slice(calculation ? 'mega-mine-calc-'.length : localRead ? 'mega-'.length : 'mega-mine-'.length);
    const allowed = calculation ? ['status','plan','plan-ten','verify-ten','recommend','search-run','stop','apply','apply-preset','apply-ten','scenario','clear-ten','clear-slots'].includes(op) : ops.has(op);
    if(calculation&&location.origin!=='https://pokecatch-online.app'){
      return {error:'计算版仅支持 pokecatch-online.app，请在该官网打开地下通道。'};
    }
    if(calculation&&!allowed)return {error:'当前插件不支持这项地下通道操作。'};
    if(!allowed||(!calculation&&!compatible)||location.hostname!=='pokecatch-online.app'){
      return {error:localRead?'请打开已适配的游戏官网。':'请在已适配的游戏官网中打开地下通道。'};
    }
    return new Promise(resolve=>{
      const id=crypto.randomUUID();
      function settle(data){clearTimeout(timeout);pending.delete(id);resolve(data);}
      const verifySweep=op==='elite-apply'&&request.options?.verify;
      const timeout=setTimeout(()=>settle({error:verifySweep?'胜率复核超时。':op==='trade-scan'?'读取交换热度超时，请刷新游戏页后重试。':op==='trade-prepare'?'打开交换页面超时，请刷新游戏页后重试。':op==='raid-auto-start'?'异色团体战配队计算超时，请保持游戏页面在前台后重试。':localRead?'暂未读到游戏数据。':'未能连接地下通道，请刷新游戏页。'}),verifySweep?8000:calculation?(op==='search-run'?185000:8000):(op==='train-op'||op==='battle-op'||op==='ui-op')?20000:op==='candy-feed'||op==='raid-auto-start'||(op==='pokeblock'&&request.options?.op==='feed')?90000:op==='trade-scan'?15000:op==='trade-prepare'?30000:1400);
      pending.set(id,settle);
      const details = calculation ? {
        day:request.day,start:request.start,runN:request.runN,ten:request.ten,deepMode:request.deepMode,
        legacy:request.legacy===true,corePct:request.corePct,scanDepth:request.scanDepth,excludedUids:request.excludedUids,noBorrow:request.noBorrow===true,planMode:request.planMode,
        excludedThemes:request.excludedThemes,autoSkip:request.autoSkip,
        start150:request.start150,fastMode:request.fastMode,legendPriority:request.legendPriority
      } : op==='reports' ? {day:request.day} : {};
      window.postMessage({type:'pc-ch:r',id,op,bay:request.bay,options:request.options,calculation,...details},location.origin);
    });
  };
})();

  // Read-only live route forecast for the extension's Mega and material loops.
  // Keep this in the toolbox scope: use the same pool/order/rolls as its wild forecast.
  (function () {
    function farmProgress(options = {}) {
      if (!NS?.Game?.S?.trainer) throw new Error('等待游戏接口加载');
      const S = NS.Game.S, adv = S.adv;
      if (!Array.isArray(adv?.nodes) || !adv.nodes.length) throw new Error('等待地图节点生成');
      if (NS.CatchUp?.held || NS.TabLock?.mine?.() === false) throw new Error('等待当前游戏标签页完成存档同步');
      const out = JSON.parse(JSON.stringify({
        account: JSON.stringify([S.trainer.id, S.trainer.since]),
        chapter: adv.chapter, node: adv.node, nodes: adv.nodes, battle: adv.battle || null,
        pending: adv.pending || null, zone: adv.zone || null, league: adv.league || null,
        tower: adv.tower || null, event: adv.event || null,
      }));
      if (Array.isArray(options.family) && options.family.length) {
        const rootOf = (id) => NS.Game.famRoot(NS.FORMS?.baseOf?.(id) ?? id);
        const family = new Set(options.family.map(rootOf));
        const numbers = new Map(numberedAhead(adv).map(({ i, n }) => [i, n]));
        out.hits = []; out.forecastComplete = true;
        for (let i = Math.max(0, adv.node | 0); i < adv.nodes.length; i++) {
          const node = adv.nodes[i];
          if (node?.type !== 'wild' || node.megaRaid || (options.place && node.name !== options.place)) continue;
          try {
            let ids;
            if (i === adv.node && adv.battle) ids = adv.battle.enemies?.map((m) => m.id);
            else if (node.roamer && roamFree(node.roamer)) ids = [node.roamer];
            else if (numbers.has(i)) ids = previewWild(node, adv.chapter, numbers.get(i)).entries.map((m) => m.id);
            if (!ids?.length) { out.forecastComplete = false; continue; }
            if (ids.some((id) => family.has(rootOf(id)))) out.hits.push({ index: i, ids });
          } catch { out.forecastComplete = false; }
        }
      }
      if (Array.isArray(options.materials)) {
        out.materialHits = []; out.materialComplete = true; out.materialBlocked = [];
        const steps = NS.STORY.CHAPTERS[adv.chapter]?.steps || [];
        for (const { key, stepName } of options.materials) {
          const step = steps.find((s) => s.name === stepName);
          const quest = step?.questFind?.item === key;
          const battleDrop = key === 'soul' || key === 'zygarde-cell';
          const loot = step?.loot?.[key];
          if (!quest && !battleDrop && loot == null) { out.materialComplete = false; continue; }
          if (stepWhen(step).length || (loot != null && !lootOk(key, loot, step, adv.chapter))) {
            out.materialBlocked.push(key); continue;
          }
          for (let i = Math.max(0, adv.node | 0); i < adv.nodes.length; i++) {
            const node = adv.nodes[i];
            if (node?.name !== stepName) continue;
            if (battleDrop ? node.type === 'wild' : quest
              ? node.type === 'item' && node.find?.item === key
              : node.type === 'item' && !node.find) out.materialHits.push({ index: i, key });
          }
        }
      }
      return out;
    }
    document.addEventListener('pcg-farm-request', (event) => {
      let req;
      try { req = JSON.parse(event.detail); } catch { return; }
      if (typeof req?.rid !== 'string') return;
      let reply;
      try { reply = { rid: req.rid, ok: true, data: farmProgress(req.options) }; }
      catch (e) { reply = { rid: req.rid, ok: false, error: String(e.message || e) }; }
      document.dispatchEvent(new CustomEvent('pcg-farm-result', { detail: JSON.stringify(reply) }));
    });
  })();

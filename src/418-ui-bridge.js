  // ---- 章节 / 图鉴 / 异色 / 推币机：扩展到 MAIN world 的通用 UI 桥 ----
  // 页面 HTML 仍由工具箱原有渲染函数生成；面板把点击/输入通过「DOM 路径」回放到隐藏代理节点，
  // 让工具箱原有的事件处理逻辑继续生效，从而在扩展面板内完整复用这些页面。
  (function () {
    const lastHtml = {};
    function applyPage(page) {
      if (page === 'push') { tab = 'slots'; casinoView = 'push'; }
      else if (page === 'chapter') tab = 'chapter';
      else if (page === 'dex') tab = 'dex';
      else if (page === 'shiny') tab = 'shiny';
    }
    function buildPage(page) {
      // 只读渲染：不在轮询时改全局 tab / casinoView，避免隐藏的旧页面轮询把工具箱当前页签抢回去
      if (page === 'chapter') return { ok: true, html: chapterHTML() };
      if (page === 'shiny') return { ok: true, html: shinyTabHTML() };
      if (page === 'dex') {
        if (dexView === 'automega') return { ok: true, embed: 'mega' };
        return { ok: true, html: dexView === 'stones' ? stoneHTML() : dexView === 'shiny' ? shinyDexHTML() : dexHTML() };
      }
      if (page === 'push') return { ok: true, html: pushHTML() };
      return { ok: false, error: '未知页面：' + page };
    }
    function stateOf(page) {
      try {
        const r = buildPage(page);
        if (r.ok && r.html != null) lastHtml[page] = r.html;
        return r;
      } catch (e) { return { ok: false, error: '渲染失败：' + String(e?.message || e) }; }
    }
    function replay(page, type, path, value) {
      try {
        applyPage(page);
        if (!lastHtml[page]) {
          const r = stateOf(page);
          if (!r.ok) return r;
        }
        const container = document.createElement('div');
        container.style.cssText = 'position:fixed;left:-99999px;top:0;width:8px;height:8px;overflow:hidden;opacity:0;pointer-events:none';
        container.innerHTML = lastHtml[page];
        let el = container;
        for (const i of Array.isArray(path) ? path : []) {
          if (!el || !el.childNodes) { el = null; break; }
          let count = 0, next = null;
          for (const c of el.childNodes) {
            // 面板自己插入的折叠按钮不在原始 HTML 里，按路径计数时跳过
            if (c.nodeType === 1 && c.hasAttribute && c.hasAttribute('data-pcg-fui')) continue;
            if (count === i) { next = c; break; }
            count++;
          }
          el = next;
        }
        if (!el || el === container || el.nodeType !== 1) return { ok: false, error: '界面元素已变化，请重试。' };
        // 旧页面的搜索建议下拉在工具箱外壳里，点击 iframe 内其它位置时收起来（等价于原来点页面其它地方）
        if (page === 'shiny' && type === 'click' && !el.closest('[data-shadd]')) { try { if (sugEl) sugEl.hidden = true; } catch (_) {} }
        const host = (typeof body !== 'undefined' && body) ? body : document.body;
        host.appendChild(container);
        try {
          if (type === 'click') {
            if (el.disabled) return stateOf(page);
            if (typeof el.click === 'function') el.click();
            else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
          } else {
            if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!value;
            else el.value = value == null ? '' : String(value);
            el.dispatchEvent(new Event(type, { bubbles: true }));
          }
        } finally {
          try { container.remove(); } catch (_) {}
        }
        return stateOf(page);
      } catch (e) { return { ok: false, error: '操作失败：' + String(e?.message || e) }; }
    }
    function setView(page, view) {
      if (page === 'dex' && ['mons', 'stones', 'shiny', 'automega'].includes(view)) {
        // 嵌入卡片初始化只设置内部视图；主面板页签由导航入口决定。
        dexView = view;
        try { store.set('dexView', view); } catch (_) {}
        try { render(true); } catch (_) {}
        return stateOf(page);
      }
      return { ok: false, error: '未知视图' };
    }
    window.__pcgUiBridge = {
      handle(options) {
        const op = options?.op, page = String(options?.page || '');
        try {
          if (op === 'state') return stateOf(page);
          if (op === 'click') return replay(page, 'click', options.path);
          if (op === 'input') return replay(page, 'input', options.path, options.value);
          if (op === 'change') return replay(page, 'change', options.path, options.value);
          if (op === 'setview') return setView(page, options.view);
          if (op === 'setfold') {
            const key = String(options?.key || '');
            if (key) {
              try {
                const state = foldOpenState();
                if (options?.open === true) state[key] = true; else delete state[key];
                try { store.set('foldOpenSections', state); } catch (_) {}
              } catch (_) {}
            }
            return stateOf(page);
          }
          if (op === 'setpickorder') {
            try { setShinyPickOrder(Array.isArray(options?.ids) ? options.ids : []); } catch (_) {}
            return stateOf('shiny');
          }
          if (op === 'help') return { ok: true, text: String((typeof T === 'function' ? T().help?.[String(options?.key || '')] : '') || '') };
          return { ok: false, error: '未知操作：' + op };
        } catch (e) { return { ok: false, error: String(e?.message || e) }; }
      },
    };
  })();

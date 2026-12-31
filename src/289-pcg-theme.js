  // ---- misaka 版界面风格覆盖（金棕暗色 + back2 背景 + 侧边皮卡丘按钮）与蛛模块嵌入容器 ----
  const PCG_EXTRA_CSS = `
#cc-panel{--bg:rgba(18,15,24,.94);--head:rgba(40,31,27,.92);--card:rgba(27,33,42,.9);--card2:rgba(45,38,32,.92);--line:#4a3c2c;--line2:#7d6348;--text:#f5ead8;--soft:#e2d3bb;--dim:#cfc0a6;--faint:#b79d7a;--acc:#f2c653;--ink:#21170c;--good:#7ed957;--shiny:#ffb648;--bad:#ff7b7b;width:480px;right:96px;bottom:76px;background:linear-gradient(180deg,rgba(16,12,17,.78),rgba(12,10,14,.9)),var(--pcg-panel-bg,linear-gradient(transparent,transparent));background-position:30% center;background-size:cover;background-repeat:no-repeat;border-color:#7d6348;color:#f5ead8;box-shadow:0 18px 50px #000c,0 0 0 1px #e7bd5b18}
#cc-panel .cc-head{background:linear-gradient(90deg,rgba(51,37,31,.92),rgba(32,27,27,.86));border-bottom:2px solid #e6b83f;color:#fff4d2;letter-spacing:.3px}
#cc-panel .cc-status{background:transparent}
#cc-panel .cc-statebar{background:rgba(28,34,43,.92);border-color:#343b45}
#cc-panel .cc-tabs{background:rgba(40,32,28,.9);border-right:1px solid #51402c;border-bottom:0;gap:2px;padding:6px 4px 8px}
#cc-panel .cc-tabs button{height:54px;font-size:10.5px;border-radius:9px}
#cc-panel .cc-tabs button.cc-sel{background:linear-gradient(180deg,#d8a72f,#b98a22);border-color:#f4d267;color:#21170c;font-weight:800}
#cc-panel .cc-sec{background:linear-gradient(145deg,rgba(27,33,42,.9),rgba(20,25,32,.86));border-color:#51483d;box-shadow:inset 0 1px #ffffff08}
#cc-panel .cc-risk{border-color:#e6b83f;background:rgba(230,184,63,.08)}
#cc-panel input,#cc-panel select,#cc-panel .cc-search{background:rgba(20,16,22,.6);color:#f5ead8;border-color:#51483d}
#cc-panel .cc-radd{background:linear-gradient(180deg,#d8a72f,#b98a22);color:#21170c;border:1px solid #f4d267;font-weight:700}
#cc-panel .cc-radd:hover{filter:brightness(1.08)}
#cc-panel .cc-tryh>.cc-radd,#cc-panel .cc-trybox .cc-radd{background:linear-gradient(180deg,#d8a72f,#b98a22);color:#21170c;border:1px solid #f4d267}
/* v4.3：侧边浮动按钮改成 misaka v3.3 的 back1 竖牌样式（去掉文字），整张竖牌图片做背景 */
#cc-btn{right:var(--pcg-btn-right,6px);top:var(--pcg-btn-top,calc(50% - 108px));bottom:auto;width:var(--pcg-btn-w,86px);height:var(--pcg-btn-h,216px);padding:0;border:0;border-radius:0;background:transparent var(--pcg-btn-image,linear-gradient(180deg,#1d2335,#131826)) center/100% 100% no-repeat;box-shadow:none;filter:drop-shadow(-4px 7px 8px #0008);transition:filter .15s,transform .15s}
#cc-btn:hover{border-color:transparent;filter:drop-shadow(-5px 8px 10px #0009) brightness(1.06);transform:translateX(-2px)}
#cc-btn>img{display:none}
#cc-btn::before{content:attr(data-pcg-name);position:absolute;left:50%;top:15%;transform:translate(-50%,-50%);max-width:calc(100% - 12px);box-sizing:border-box;padding:1px 6px;border-radius:7px;background:rgba(10,12,18,.78);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12);color:#fff4d2;font:800 var(--pcg-btn-name-size,13px)/1.25 system-ui,"Microsoft YaHei UI",sans-serif;letter-spacing:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;z-index:2;text-align:center;text-shadow:0 1px 2px #000}
#cc-btn[data-pcg-name=""]::before,#cc-btn:not([data-pcg-name])::before{display:none}
#cc-btn.cc-on{border-color:transparent;box-shadow:none;filter:drop-shadow(-4px 7px 8px #0008) brightness(1.05)}
#cc-btn.cc-on::after{top:10px;right:12px}
html[data-pcg-btn-custom="1"] #cc-btn{background-size:cover;background-position:center;border-radius:18px;overflow:hidden;border:2px solid #c8a63c;box-sizing:border-box;background-color:#12101a}
.pcg-embed{position:relative;width:100%;min-height:180px;flex:none;border-radius:12px;overflow:hidden;background:rgba(13,17,24,.35);border:1px solid #51483d;box-sizing:border-box}
#cc-panel .cc-ugapply-row{display:flex;gap:8px;margin:0 0 8px}
#cc-panel .cc-ugapply-row .cc-radd{height:28px}
#cc-panel .cc-ugs .cc-ughd{flex-wrap:wrap;row-gap:4px}
#cc-panel .cc-ugs .cc-ughd>.cc-ugd{margin-left:auto}
#cc-panel .cc-eta-btn{flex:none;height:22px;padding:0 8px;font-size:11px;line-height:1}
#cc-panel .cc-ugmanual{margin-top:6px;padding:6px 8px;border:1px dashed #51483d;border-radius:8px;background:rgba(0,0,0,.18);display:flex;flex-direction:column;gap:5px}
#cc-panel .cc-ugmsels{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
#cc-panel .cc-ugmsel{flex:1 1 86px;min-width:0;max-width:140px;height:26px;padding:0 4px;border:1px solid #51483d;border-radius:7px;background:rgba(20,16,22,.6);color:#f5ead8;font-size:11px}
#cc-panel .cc-ugmlent{border-color:#4f86b0;background:rgba(16,38,58,.72);color:#bfe8ff}
#cc-panel .cc-uglock{display:inline-flex;align-items:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-style:dashed;color:#b8ab97;background:rgba(20,16,22,.35);cursor:not-allowed}
#cc-panel .cc-ugmbox{border-color:#51483d;background:rgba(20,16,22,.6);color:#f5ead8}
#cc-panel .cc-ugmact>.cc-radd{height:26px;padding:0 12px;font-size:11px}
#cc-panel .cc-ugmsels{align-items:stretch}
#cc-panel .cc-ugmslot{flex:1 1 92px;min-width:0;max-width:46%;display:flex;flex-direction:column;gap:3px;padding:4px 5px;border:1px solid #51483d;border-radius:8px;background:rgba(20,16,22,.45)}
#cc-panel .cc-ugmslot.is-lent{border-color:#4f86b0;background:rgba(16,38,58,.5)}
#cc-panel .cc-ugmslot .cc-ugmsel{max-width:none;flex:none;width:100%}
#cc-panel .cc-ugmradio{display:flex;align-items:center;gap:4px;font-size:11px;color:#e2d3bb;cursor:pointer;white-space:nowrap}
#cc-panel .cc-ugmradio input{accent-color:#5fa8e0;margin:0}
#cc-panel .cc-ugmslot.is-lent .cc-ugmradio{color:#bfe8ff;font-weight:700}
#cc-panel .cc-ugmsels>.cc-ugmrun{flex:none;align-self:center;height:28px;padding:0 10px;font-size:11px}
#cc-panel .cc-ugmsels>.cc-radd{flex:none;height:26px;padding:0 9px;font-size:11px}
#cc-panel .cc-ugmres{flex-wrap:wrap}
#cc-panel .cc-ugm-tag{flex:none;font-weight:700;color:#f4d267}
#cc-panel .cc-ugmdiff{align-items:center}
#cc-panel .cc-ugmdiff>.cc-ugm-more,#cc-panel .cc-ugmdiff>.cc-ugm-less{flex:none;min-width:22px;text-align:center;padding:0 5px;border-radius:4px;font-size:11px;line-height:18px}
#cc-panel .cc-ugmdiff>.cc-ugm-more{color:#7ed957;background:rgba(126,217,87,.14)}
#cc-panel .cc-ugmdiff>.cc-ugm-less{color:#ff7b7b;background:rgba(255,123,123,.14)}
#cc-panel .cc-eta-btn.cc-on{background:linear-gradient(180deg,#d8a72f,#b98a22);color:#21170c;border-color:#f4d267}
#cc-panel .cc-lent{position:absolute;left:-2px;bottom:-3px;padding:0 3px;border-radius:4px;background:rgba(14,18,28,.92);box-shadow:inset 0 0 0 1px rgba(127,211,255,.55);color:#9fd8ff;font:700 9.5px/13px system-ui,sans-serif;font-style:normal;pointer-events:none;z-index:2}
#cc-panel .cc-ugmem em.cc-lent-tag{color:#9fd8ff}

.pcg-embed-tab{border-radius:12px}
#cc-panel .cc-body:has(>.pcg-embed-tab){overflow:hidden;padding:0!important;gap:8px!important}
#cc-panel .cc-body>.pcg-embed-tab{flex:1 1 auto!important;height:auto!important;min-height:220px}
.pcg-embed iframe{display:block;width:100%;height:100%;min-height:180px;border:0;background:transparent;color-scheme:normal}
#cc-panel .pcg-embed-live{position:fixed;margin:0;z-index:6;pointer-events:auto;box-sizing:border-box}
#cc-panel .cc-pcg-embed-layer{position:fixed;inset:0;z-index:6;pointer-events:none}
/* 设置弹层/提示/搜索建议要浮在嵌入式面板 iframe 之上，否则会被挡住 */
#cc-panel .cc-pop,#cc-panel .cc-tip{z-index:30!important}
#cc-panel .cc-qtop{z-index:31;position:relative}
#cc-panel .cc-sugs{z-index:32!important}
#cc-panel .pcg-embed-slot{background:rgba(13,17,24,.35)}
#cc-panel .pcg-embed-slot[data-pcg-shortcut]:not([data-pcg-shortcut=""]),
#cc-panel .pcg-embed-live.pcg-embed-shortcut{min-height:0;background:transparent;border:0}
#cc-panel .pcg-embed-live.pcg-embed-shortcut iframe{min-height:0}
.pcg-split-details>summary{display:flex;align-items:center;gap:6px;cursor:pointer;font-size:12px;font-weight:600;color:#f4d267;outline:none;list-style:none}
.pcg-split-details>summary::-webkit-details-marker{display:none}
.pcg-split-details>summary::before{content:"▸";color:#c9a978;transition:transform .15s}
.pcg-split-details[open]>summary::before{transform:rotate(90deg)}
.pcg-split-details>summary .cc-meta{margin-left:auto}
.pcg-split-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 4px;border-bottom:1px solid rgba(230,184,63,.14)}
.pcg-split-row:last-child{border-bottom:0}
/* 自动页签 */
#cc-panel .pcg-auto-wrap{display:flex;flex-direction:column;gap:6px;min-height:0}
#cc-panel .pcg-auto-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
#cc-panel .pcg-auto-field{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#e2d3bb;white-space:nowrap}
#cc-panel .pcg-auto-input{width:108px;height:28px;padding:0 7px;border:1px solid #51483d;border-radius:7px;font-size:12px}
#cc-panel .pcg-auto-note{font-size:11.5px;line-height:1.5;color:#cfc0a6}
#cc-panel .pcg-plan-list{display:grid;gap:5px}
#cc-panel .pcg-plan-row{display:flex;flex-direction:column;align-items:stretch;text-align:left;gap:3px;width:100%;padding:8px 10px;border:1px solid #51483d;border-radius:8px;background:#241f1b;color:#eee0c5;cursor:pointer}
#cc-panel .pcg-plan-row:hover{border-color:#c9a978}
#cc-panel .pcg-plan-name{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px}
#cc-panel .pcg-plan-text{font-size:11px;color:#cfc0a6;line-height:1.45;overflow-wrap:anywhere}
#cc-panel .pcg-plan-state{white-space:nowrap;color:#b6aa99}
#cc-panel .pcg-plan-state[data-state="running"]{color:#b7f0c6}
#cc-panel .pcg-plan-state[data-state="waiting"]{color:#f2cf87}
#cc-panel [data-auto-inactive]>summary{cursor:pointer;font-size:11px;color:#cfc0a6;margin:5px 0}
#cc-panel .pcg-auto-note.pcg-auto-ok{color:#b7f0c6}
#cc-panel .pcg-auto-note.pcg-auto-bad{color:#ffb4b4}
#cc-panel .pcg-auto-wrap .cc-label small{margin-left:auto;color:#c9a978;font-size:11px;font-weight:500}
.pcg-split-row .nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#f5ead8}
.pcg-split-row .nm small{display:block;color:#c9a978;font-size:11px}
.pcg-split-row .nm .sw{color:#ffb648}
.pcg-split-tools{display:flex;gap:6px;margin:4px 0 8px}
.pcg-split-tools button{flex:1;height:30px;border:1px solid #6f5944;border-radius:8px;background:rgba(40,35,31,.92);color:#f6e9d4;cursor:pointer;font:12px system-ui,sans-serif}
.pcg-split-tools button:hover{border-color:#e2b94d;background:#3a3024}
@media(max-width:600px){#cc-panel{right:8px;left:8px;width:auto}#cc-panel .cc-tabs{flex-direction:row;width:auto;padding:0 6px 6px;border-right:0;border-bottom:1px solid #51402c}#cc-panel .cc-tabs button{height:44px;font-size:10.5px}#cc-btn{right:var(--pcg-btn-right,4px);top:var(--pcg-btn-top,calc(50% - 99px));width:var(--pcg-btn-w,79px);height:var(--pcg-btn-h,198px);border-radius:0}}
/* v4.3 游戏「队伍/电脑」BOX：宝可梦图标上的性格加成与进阶宝石 */
.pc-cell.pcg-has-tags{position:relative}
/* v4.6：性格加减分左右两列竖排在卡片两侧，避让图标中间与底部等级；借出角标仍在左下角 */
.pcg-box-tags{position:absolute;inset:0;pointer-events:none;z-index:4;line-height:1.1;font-family:system-ui,"Microsoft YaHei UI",sans-serif}
.pcg-tt-taste{position:absolute;inset:0;pointer-events:none}
.pcg-tt-up,.pcg-tt-dn{position:absolute;top:50%;transform:translateY(-50%);display:block;padding:2px 1px;border-radius:3px;background:rgba(10,12,18,.78);font:700 9px/1.05 system-ui,"Microsoft YaHei UI",sans-serif!important;font-size:9px!important;line-height:1.05!important;white-space:nowrap;letter-spacing:0;writing-mode:vertical-rl;text-orientation:upright;text-align:center;pointer-events:none}
.pcg-tt-up{left:1px;color:rgba(255,123,123,.9)}
.pcg-tt-dn{right:1px;color:rgba(126,217,87,.9)}
.pcg-tt-lent{position:absolute;left:1px;bottom:1px;display:inline-flex;align-items:center;padding:0 4px;border-radius:4px;background:rgba(18,56,86,.88);box-shadow:inset 0 0 0 1px rgba(127,211,255,.55);color:#bfe8ff;font-size:11px;font-weight:800;line-height:1.35;white-space:nowrap}
html[data-pcg-pc-stat-tags="0"] .pcg-tt-taste{display:none!important}
/* 宝石列表图标左上角显示属性（龙 / 电 / 火…） */
.pcg-gem-type{position:absolute;left:1px;top:1px;z-index:2;display:block;padding:0 2px;border-radius:3px;background:rgba(10,12,18,.88);box-shadow:inset 0 0 0 1px var(--pcg-gem-color,rgba(255,255,255,.18));color:#fff;font:700 8px/1.35 system-ui,"Microsoft YaHei UI",sans-serif;white-space:nowrap;letter-spacing:0;pointer-events:none}
@media(max-width:640px){#cc-panel .cc-tabs{flex-direction:row;width:auto;padding:0 6px 6px;border-right:0;border-bottom:1px solid #51402c;overflow:visible}#cc-panel .cc-tabs button{height:44px}}
/* v4.6：满级宝可梦详情弹窗底部：升阶宝石可合成并选择数量 */
.pcg-rk-craft{grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;margin-top:2px;padding:5px 8px;border-radius:8px;background:rgba(126,217,87,.12);box-shadow:inset 0 0 0 1px rgba(126,217,87,.42);color:#b9f59b;font:700 12px/1.45 system-ui,"Microsoft YaHei UI",sans-serif!important;font-size:12px!important;line-height:1.45!important;text-align:center;white-space:normal;word-break:break-word;letter-spacing:0}
.pcg-rk-craft.is-lack{background:rgba(255,123,123,.1);box-shadow:inset 0 0 0 1px rgba(255,123,123,.38);color:#ffb3b3}
.pcg-rk-craft .pcg-rk-txt{min-width:0}
.pcg-rk-craft .pcg-rk-n{height:26px;padding:0 6px;border:1px solid #9bea7b;border-radius:7px;background:#1d2a18;color:#e9ffe0;font:700 12px/1 system-ui,"Microsoft YaHei UI",sans-serif!important;font-size:12px!important;outline:none;cursor:pointer}
.pcg-rk-craft .pcg-rk-go{flex:none;height:26px;padding:0 10px;border:1px solid #9bea7b;border-radius:7px;background:linear-gradient(180deg,#6fce57,#49a53a);box-shadow:inset 0 1px 0 #ffffff40;color:#10240b;font:800 12px/1 system-ui,"Microsoft YaHei UI",sans-serif!important;font-size:12px!important;line-height:1!important;letter-spacing:0;cursor:pointer;pointer-events:auto;white-space:nowrap;text-shadow:none}
.pcg-rk-craft .pcg-rk-go:hover{filter:brightness(1.08)}
.pcg-rk-craft .pcg-rk-go:active{transform:translateY(1px)}
.pcg-rk-craft .pcg-rk-go:disabled{opacity:.6;cursor:default;filter:none}
.pcg-rk-craft .pcg-rk-more{flex:1 1 100%;font-size:11px;font-weight:500;color:#cfe9c2;line-height:1.35}
.pcg-rk-craft.is-lack .pcg-rk-more{color:#ffd1d1}
`;

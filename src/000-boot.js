// ==UserScript==
// @name         PokeCatch Tools
// @name:zh-CN   PokeCatch 工具箱
// @namespace    seal.pokecatch.catchcompass
// @version      6.14.2
// @builds       6.14.2 3d4b31f6fd
// @description  Poke'Catch toolbox: what each chapter lets you catch, every Pokémon and Mega Stone with its sources, a hunting queue that replays on its own, the next wild shiny and steering it, the next daycare eggs, Game Corner slots, pachinko and Coin Pusher prizes ahead, Underground teams and the next geode gems, your odds in legend, Elite, gym and Mega Raid fights with the best team and moves worth banning, and today's raid, Arceus, the Pokéblock boss, the Candy Factory and the Battle Tower worked out.
// @description:zh-CN  Poke'Catch 工具箱：本章能抓什么、挂图拿到了什么、完整图鉴和全部超级石的获取途径、自动跑图的捕捉队列、下一只野生异色和卡异色、培育屋接下来的蛋、游戏城老虎机结果、弹珠台中间洞的奖品预测、推币机接下来的奖品和推奖品的投币位置、地下通道每个栏位该派的队伍、挖矿记录和晶洞接下来开出的宝石、传说/精英/道馆/超级团体战的胜率、PC 里的最佳队伍和值得禁用的招式，以及今日团体战（连同同伴）、阿尔宙斯、宝可方块首领、糖果工厂和对战塔的模拟。
// @license      MIT
// @author       SeaL773
// @copyright    2026, SeaL773 (https://github.com/SeaL773)
// @match        https://pokecatch-online.app/*
// @icon         https://pokecatch-online.app/assets/items/poke-ball.png
// @grant        none
// @run-at       document-start
// @noframes
// @homepageURL  https://github.com/SeaL773/pokecatch-tools
// @supportURL   https://github.com/SeaL773/pokecatch-tools/issues
// @downloadURL  https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js
// @updateURL    https://raw.githubusercontent.com/SeaL773/pokecatch-tools/main/pokecatch-catch-compass.user.js
// ==/UserScript==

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

// ---- misaka版 v4.0：扩展注入版启动 ----
// 不再按游戏构建号锁死（游戏更新后不会停用）；扩展以 MAIN world 在 document-start 注入，
// 直接由 010-handle.js 的 Object.freeze 钩子读取游戏模块表。工具自带更新检查已关闭，统一随扩展版本发布。
(function (gate) {

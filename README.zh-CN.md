<div align="center">

<img src="https://pokecatch-online.app/assets/items/poke-ball.png" width="72" alt="精灵球">

# Pokémon · PokeCatch 助手扩展

**在 [Poke'Catch](https://pokecatch-online.app/) 页面中提供图鉴、路闪、游戏城、地下、对战、培育与优化等功能的 Chrome / Edge 扩展。**

[![下载 Pokémon v0.0.14](https://img.shields.io/badge/%E4%B8%8B%E8%BD%BD-Pok%C3%A9mon%20v0.0.14-f4c430?style=for-the-badge&logo=github&logoColor=f4c430&labelColor=1c2030)](https://github.com/binCoder047/pokecatch-extension/releases/download/v0.0.14/Pokemon-v0.0.14.zip)

[直接下载 v0.0.14 安装包](https://github.com/binCoder047/pokecatch-extension/releases/download/v0.0.14/Pokemon-v0.0.14.zip) · [查看全部 Releases](https://github.com/binCoder047/pokecatch-extension/releases)

</div>

> [!WARNING]
> 按游戏规则，本工具属于作弊工具。使用风险自负，请先备份存档；游戏版本更新后部分功能可能需要适配。

## 安装

1. 点击上方的 **[下载 Pokémon v0.0.14](https://github.com/binCoder047/pokecatch-extension/releases/download/v0.0.14/Pokemon-v0.0.14.zip)**，得到 `Pokemon-v0.0.14.zip` 并解压。
2. Chrome / Edge 打开 `chrome://extensions`，开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择解压后的 `Pokemon-v0.0.14` 文件夹。
4. 打开或刷新 [Poke'Catch](https://pokecatch-online.app/)，页面右侧会出现 Pokémon 竖牌按钮，点击即可打开面板。

## 更新

- **插件内更新（推荐）**：插件会每 30 分钟自动检查更新并提示 `新版本 x.x.x`（只检测，不会自动覆盖文件）。有新版本时点击顶部提示，或打开 **设置 → 版本 → 更新**；首次使用在更新页选择一次 `chrome://extensions` 中**当前加载的扩展根目录**（目录版本必须与当前加载版本一致），之后点击 **一键覆盖安装** 即可下载、校验、覆盖并重载扩展；重载后会自动核对新版本是否真正生效。
- **手动更新**：在 [Releases](https://github.com/binCoder047/pokecatch-extension/releases) 下载新版 ZIP，解压覆盖原目录，再到 `chrome://extensions` 点刷新并刷新游戏页面。

## 主要功能

- **自动面板**：左侧首个入口，顶部「总计划」实时汇总执行中、等待、已完成与已停止任务，可跳到对应卡片并全部停止。集中启停培育、挖矿、一键日常、路闪与刷石，详细配置留在原模块。一键日常包含糖果工厂、异色团体战和独立并行的宝可方块首领；世界首领自行完成。糖果工厂／团体战运行时挖矿暂停新派遣，仍继续领取，结束后重新排班。
- **图鉴 / 路闪**：宝可梦分布、目标与异色定位、自动刷 Mega 石。
- **Mega 野怪预报**：野外刷石按目标进化家族预报本轮节点；没有目标就重开，有目标则推进并打完最后一个目标节点后重开。
- **游戏城**：老虎机、弹珠台、推币机预测，老虎机支持预算连转。
- **地下**：队伍推荐、芯片/宝石与十次排班计算、多核计算、一键应用、自动挖矿。
- **对战**：胜率与最优队伍模拟、基于游戏原生引擎配队的扫荡、一键日常、定点循环；自动离线支持原生回放预测、结果复核与等待上限，新版游戏不提供换种子。
- **材料刷取**：在「对战 → 循环 → 材料刷取」选择断牙等任务材料，自动规划路线并在刷齐后停止。地图道具本轮未生成时立即重开；战斗掉落材料按对应野外节点刷取。
- **培育 / 优化**：拆 Mega 石、宝可方块、自动喂糖、孵蛋，以及电脑/培育屋快捷筛选与禁用技能管理。
- **战斗加速**：在「优化 → 战斗页面」开启，默认关闭。使用游戏动画设置和预热切页加速实时战斗；玩家操作后等待 30 秒自动恢复，仅切换战斗／地图页。已捕获提示、Mega 石获得提示和唯一奖励自动确认；多选奖励、交换和神兽门谜题由对应任务或玩家处理，处理完成自动恢复；离线结算或其他任务切页时让路。关闭或全任务中止时恢复原动画设置，游戏已记住的平均速度会自然回归。
  开启后游戏顶部显示「预热中／加速中／让路倒计时／等待中」，悬停可看具体原因。速度有至少 6 个步进采样后才显示，使用最近一分钟的实际步进平均；760 毫秒/步为预热经验目标，降低目标不保证提高实际速度。
- **自动培育**：在「培育 → 孵蛋 → 自动培育」配置辅助位百变怪、1～4 只亲代和 4 只练级精灵。百变怪需驻场 6 小时；按配置顺序选择安全亲代、按蛋闪预测喂果，计入果汁加成，蛋位满后切回练级；双蛋分别预测与保护，自动收取前检查闪光是否会转为经验。需要解锁 4 个蛋位和 4 个寄放位。
- **额外增强**：BOX 性格加减显示与开关、BOX 宝石列表属性标注、好友页签按异色数量/上次上线排序、侧边按钮自定义图片/大小/名字、主面板顶部更新状态等。

## 许可与致谢

基于 [SeaL773/pokecatch-tools](https://github.com/SeaL773/pokecatch-tools) 与相关上游模块整合。本项目使用 [MIT](LICENSE) 许可；与 Poke'Catch、任天堂、Game Freak 及 The Pokémon Company 无关。

# 键盘探险 · Typing Quest

打字闯关：从 F、J 基准键练到十字母长词，10 章 50 关，每章第 5 关是本行四课的总结战。

## 三种玩法

| 玩法 | 消耗 | 内容来源 | 目标 | 记录 |
| --- | --- | --- | --- | --- |
| 练习 | 无 | 当前关卡的键位 / 词库 | 正确率达到本关要求，换 1 张练习券 | `practiceCount` / `practiceBestAcc` |
| 闯关 | 1 张练习券 | 当前关卡 | 限时内达到目标分；掉块到底扣 1 命，3 命用完结束 | `gameBest` / `stars` / `completed` |
| 60 秒冲刺 | 无 | 地图上当前选中关卡（跟着选关走） | 只比分数，60 秒或 3 命 | `sprintBest` / `sprintCount` |

冲刺是为了解决「想玩一局，得先练一遍」的摩擦：地图上的冲刺卡随时能开，不花券，用当前这一关的键位或词库打一分钟。
它照样是一局完整游戏，结束就 `GameLimit.count("typing")`，所以也占每轮 5 次的名额。

## 冲刺的连击倍率

| 连击 | 倍率 | 档名 |
| --- | --- | --- |
| 0–4 | ×1 | 慢热 |
| 5–11 | ×2 | 热手 |
| 12–23 | ×3 | 火焰手 |
| 24+ | ×4 | 闪电手 |

- 打错、掉块都会断连击，倍率回落到 ×1 —— 这是冲刺最主要的取舍：宁可慢半拍，不要断。
- 冲刺里约 14% 的目标是金色（`SPRINT.goldChance`），分数再翻一倍。
- 速度从 0.92 倍起手，60 秒内爬到 1.75 倍；出现间隔同时缩短 40%（`SPRINT.speedStart/speedEnd/spawnShrink`）。
- 倍率只在冲刺里生效，闯关的目标分按原来的口径，不受影响。

## 弱键特训

- 练习和游戏里每次打错，都会把「本来该按的键」记进 `st.keyErr`。
- 成长档案的「最常打错的键」按错次排前 6 个，点「特训这几个键」会临时拼一节练习课（虚拟关卡 id `weak`）。
- 虚拟关卡不在地图上、不解锁新内容，成绩存在 `st.levels.weak`，只用来计数与 XP。

## 文件

| 文件 | 作用 |
| --- | --- |
| `typing.html` | 四个视图：关卡地图 / 练习 / 游戏 / 成长档案 |
| `js/config.js` | 50 关数据、段位、成就、键盘布局、冲刺参数与倍率表 |
| `js/game.js` | 下落、判定、结算（闯关与冲刺共用，靠 `gm.sprint` 分支） |
| `js/practice.js` | 练习出题与判定，含弱键特训的虚拟关卡 |
| `js/map.js` | 关卡地图与冲刺卡 |
| `js/growth.js` | 成长档案：统计、弱键、七天、成就、每关成绩 |
| `js/core.js` | 存档（`shutu_typing_quest_v1`）、错键统计、工具函数 |
| `tools/validate-levels.js` | 50 关结构校验（`node typing-game/tools/validate-levels.js`） |

## 改数值前

- 冲刺参数集中在 `js/config.js` 的 `SPRINT`；改倍率档位时注意 `comboMult` / `nextTier` / `tierProgress` 都读同一张表。
- 闯关参数在每关的 `g: [target, time, speed, spawn, ramp]`，改完跑 `validate-levels.js`（会校验章内难度单调、总结关不超纲）。
- 存档字段向后兼容：`load()` 会给老存档补 `sprintBest` / `sprintCount` / `keyErr`。
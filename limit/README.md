# 分轮次限次

全站按「轮」推进，规则三条：

1. 一轮里**每个游戏最多完整玩 5 次**；
2. **每个游戏都至少玩过 1 次，这一轮才算结束**；
3. 一轮里某个游戏玩满 5 次就**当场禁用**，提示先去玩还没玩过的游戏；等这一轮凑齐（16 个游戏都玩过），次数全部清零、所有游戏一起重新开放，进入下一轮。

只有「一局真正结束」才计 1 次：**全站统一胜负都算**，中途退出、刷新、点「已打满」的关卡都不计。

## 目录

```
limit/
├── limit.js     轮次计数、存档、首页进度面板与卡片状态、游戏页徽标、禁用锁屏与弹层
├── limit.css    进度面板、卡片角标、徽标、锁屏与弹层样式
└── README.md
```

## 接入

游戏页在 `</body>` 前加样式与脚本，`data-game` 必须是该游戏 id：

```html
<link rel="stylesheet" href="../limit/limit.css">
...
<script src="../limit/limit.js" data-game="tetris"></script>
```

首页用固定 id `index`（只负责展示，不计数）：

```html
<script src="limit/limit.js" data-game="index"></script>
```

已接入：俄罗斯方块、枪战、键盘探险、草坪守卫战、24 点、唐诗小状元、穿云战机、霓虹狂飙、钢铁防线、英语小勇士、1024 陶片牌局、碧海扬帆、成语接龙、星球吞噬、风铃岛、万物修理铺、合集首页。

## 规则与存档

- 单游戏单轮上限：`5 次`（`LIMIT`）
- 解锁条件：**本轮 16 个游戏每个至少玩 1 次**（`GAMES` 里登记的全部游戏）
- 存储键：`shutu.limit.v2`
- 存档结构：`{ v: 2, round, games: { "<id>": plays } }`
- 这一轮结束时 `round + 1`、所有 `plays` 归零，无需手动清理
- 旧版 `shutu.limit.v1`（5 次 / 15 分钟冷却）在新版第一次写入时自动删除
- 多标签页通过 `storage` 事件同步，首页与游戏页状态一致

## 对外接口

```js
window.GameLimit.status('tetris');
// { id, name, plays, limit, remaining, locked, inRound, round, played, total, missing, full }

window.GameLimit.round();             // { round, total, played, done, missing, full }
window.GameLimit.all();               // 全部游戏状态
window.GameLimit.count('tetris');     // 记一次完整对局（省略参数用当前页 data-game）
window.GameLimit.limit;               // 单轮上限 5
```

`count()` 只在真正走完一局的地方调用（胜负都算），开局和中途退出不计；已禁用（本轮满 5 次）后再调用不会累加。返回值带 `roundDone`：本轮由这一次凑齐时，它等于刚结束的轮号，否则为 0。

## 界面

- **首页进度面板**：标题下方显示「第 N 轮 · 已玩 x / 16 个游戏」、进度条，以及「还差哪几个没玩」和「哪几个本轮已玩满；等这一轮结束才开放」。
- **首页卡片**：右上角角标为「本轮待玩」/「剩 N 次」/「本轮已满」。已满的卡片压暗加锁，点击不进游戏，改为弹出说明并列出还没玩过的游戏名。
- **游戏页**：右下角徽标显示「第 N 轮 · 还能玩 N 次」；本轮已满时立即弹提示，并由锁屏接管，锁屏里给出「回首页挑还没玩的游戏」入口。
- **本轮完成**：凑齐 16 个游戏的那一次，弹出「第 N 轮，全部玩过啦！」的庆祝弹层，并标明现在是第 N+1 轮。
- 新增游戏必须把 id 与中文名登记到 `limit.js` 的 `GAMES`，漏登记的游戏不参与统计。登记后缺少入口会影响换轮。

在仓库根目录运行 `node tools/test-shared.js` 检查限次、存档和换轮。

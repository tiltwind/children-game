# 架构与目录

> 上层索引见 [../AGENTS.md](../AGENTS.md)。本文说明「东西放在哪、谁依赖谁、页面怎么装起来」。

## 1. 分层

```
index.html / index.css                 ← 索引层：只做导航与规则展示
covers/*.jpg                           ← 索引资源：卡片封面
gate/  limit/  playclock/              ← 共享层：横向被所有游戏引用
<game>/                                 ← 游戏层：每个游戏自成一个独立单元
tools/          <game>/tools/          ← 开发层：全站检查与游戏专项工具
```

依赖方向是**单向**的：

- 游戏页 → 共享模块（`../gate/`、`../limit/`、`../playclock/`）
- 共享模块 →（尽量）不反向依赖具体游戏；唯一例外是题型：`gate/challenges/twenty-four.js` 依赖 `twenty-four/js/core.js`、`board.js`，`gate/challenges/poem.js` 依赖 `poem/poem-data.js`，`gate/challenges/english.js` 依赖 `english/english-data.js`。
- 索引页 → 只引样式与 `playclock`/`limit`，不引任何游戏脚本。

新增游戏时不要从共享模块里 import 游戏逻辑；要让共享模块复用你的数据，就**把数据文件抽成独立脚本**（参考 `poem/poem-data.js` 被独立页与门禁共用）。

## 2. 游戏单元的两种形态

| 形态 | 代表 | 特征 |
| --- | --- | --- |
| 单脚本 | `1024/`、`english/` | HTML 负责装配，CSS 负责样式，JS 通过立即执行函数隔离游戏状态 |
| 分模块 | `pvz/`、`gun-game/`、`racing/`、`sailing/` 等 | 按页面底部的脚本顺序加载，用各自的全局命名空间连接模块 |

万物修理铺使用 DOM 和内联 SVG，共享模块后依次加载 `config.js`、`art.js`、`audio.js`、`game.js`，共享命名空间 `window.Town`。

风铃岛使用 DOM 和内联 SVG，加载共享模块后依次加载 `config.js`、`art.js`、`audio.js`、`game.js`，共享命名空间 `window.Island`。

### 画布游戏的模块边界

| 目录 | 命名空间 | 启动脚本 |
| --- | --- | --- |
| `zombie-defense/` | `window.Defense` | `zombie-defense.js` |
| `racing/` | `window.Racing` | `racing.js` |
| `plane/` | `window.Plane` | `plane.js` |
| `sailing/` | `window.SAIL` | `game.js` |
| `planet-merge/` | `window.PLANET` | `game.js` |

这些页面的游戏脚本按以下顺序加载，使用普通脚本和严格模式，不用 `async`、`defer` 或 ESM。

1. `config.js` 给出尺寸、数值与关卡或配色数据。碧海扬帆和星球吞噬的离线校验器也读取此文件。
2. `util.js` 提供计算和辅助函数。钢铁防线的少量公共函数放在 `state.js`，省略此层。
3. `state.js` 持有运行状态、存档和查询方法。重开时会替换的数组和世界对象通过 `State` 访问，避免保留旧引用。
4. `audio.js` 管理合成音效与音频设备。
5. `render.js` 暴露 `Render.canvas` 和 `Render.render()`，读取游戏状态并维护绘制缓存。胜负、得分和计时由游戏逻辑更新。
6. `input.js` 暴露 `Input.bindEvents(actions)`，绑定键鼠、指针和按钮。启动脚本传入开局、暂停等回调。
7. 启动脚本组织关卡流程、模拟更新、HUD、共享模块接入与主循环。调试接口沿用各自游戏的约定。

其他已有游戏按各自页面和 README 组织模块。开发工具放在 `tools/`，不进入游戏页面。

## 3. 页面装配顺序（以游戏页为准）

```html
<head>
  <link rel="stylesheet" href="../playclock/playclock.css">  <!-- 全站计时 -->
  <link rel="stylesheet" href="../limit/limit.css">          <!-- 轮次进度/徽标/锁屏 -->
  <link rel="stylesheet" href="../gate/gate.css">            <!-- 门禁遮罩 -->
  <link rel="stylesheet" href="../gate/challenges.css">      <!-- 题面通用样式 -->
  <!-- 游戏自己的样式 -->
</head>
<body>
  ...游戏界面...
  <script src="../playclock/playclock.js"></script>
  <script src="../gate/gate.js"></script>
  <script src="../gate/challenges/quick-math.js"></script>
  <script src="../gate/challenges/poem.js"></script>
  <script src="../poem/poem-data.js"></script>
  <script src="../limit/limit.js" data-game="<game-id>"></script>
  <!-- 游戏自己的脚本 -->
</body>
```

- `limit.js` 必须带 `data-game`，否则无法按游戏分档；首页用 `data-game="index"`。
- `playclock.js` 在首页带 `data-count="off"`（只显示休息状态，不计入游戏时长）。
- 门禁只加载实际要用的题型脚本，不必全量引入。

## 4. 存档分层

所有持久化都走 `localStorage`，禁用存储时各模块退化为内存态，不影响游玩。

| 键 | 归属 | 内容 |
| --- | --- | --- |
| `shutu.playclock.v1` | 共享 | `day`、`playedMs`、`breakUntil` |
| `shutu.limit.v2` | 共享 | `round`、`games.<id>`（本轮次数） |
| `shutu.gate.v1` | 共享 | 按页面路径分档的计时 / `passed` / `pending`，以及全站 `pending` |
| `shutu.gun-game.v2`(+`.mute`) | 游戏 | 信用点、评级、解锁、强化 |
| `shutu.racing.v1`(+`.mute.v1`) | 游戏 | `best`、`stars`、`unlocked`、`car`、`surface` |
| `shutu.plane.best.v1` / `shutu.plane.mute.v1` | 游戏 | 最高分 / 静音 |
| `shutu.tetris.sound` | 游戏 | 音效开关 |
| `tf24.mode.v1` / `tf24.music.v1` / `tf24.stats.v1` | 游戏 | 模式、音乐、战绩 |
| `poem.best.v1` / `poem.sound.v1` | 游戏 | 最高连对 / 音效 |
| `shutu.english.v1` | 游戏 | 八关进度：`levels.<id>.{best, stars, plays}` |
| `shutu.sailing.v1` / `.mute.v1` / `.music.v1` | 游戏 | `stars`、`best`（各关最佳用时）、`assist`（帆角提示开关）/ 音效 / BGM |
| `shutu.idiom.v1` / `shutu.idiom.settings.v1` | 游戏 | 100 关进度、星级、已学成语、1/3/7 天错题复习、徽章、冲刺最好成绩 / 音效与朗读开关 |
| `t1024-best` / `t1024-mute` | 游戏 | 最高分 / 静音 |
| `steelline_cleared` | 游戏 | 钢铁防线已通关关卡 |
| `shutu.science-town.v1` | 游戏 | 万物修理铺实验记录、草稿、星级、回访与声音偏好 |
| `shutu.math-island.v1` | 游戏 | 风铃岛星级、关内进度、发现卡、音效偏好 |
| `shutu.planet-merge.v1` | 游戏 | 星球吞噬进度 |

约定：共享键用 `shutu.<模块>.v1`；游戏键用 `shutu.<game-id>.v<N>`；早期小游戏用 `<game>.<field>.v1`（如 `poem.*`、`tf24.*`）属历史遗留，**新游戏统一走 `shutu.<id>.vN`**。

## 5. 索引页结构

`index.html` 由两块组成，改卡片时两块都要照顾到：

1. **页头**：标题、副标题、两条规则文案（必须与实际参数一致：30/10、每轮每游戏 5 次且 16 个游戏都玩过才算一轮）。
2. **卡片网格**（`main.grid`）：默认每行 4 列紧凑卡片（≤1080px 三列、≤780px 双列、≤520px 单列），每张卡 `a.card[data-game]`，含封面、`card-index` 编号、名称、描述、标签、进入提示；封面固定取自 `covers/<id>.jpg`。网格下方是页脚，硬编码「共 N 个游戏」，新增游戏时需手动改。

`limit.js` 在首页会插入「第 N 轮 · 已玩 x / 16」进度面板，并扫描所有 `a.card` 挂角标与锁屏，因此**卡片必须带 `data-game`，且 id 与 `limit/limit.js` 的 `GAMES` 表一致**，未登记的卡片不参与本轮统计，登记后缺少入口则可能导致整轮无法完成。

## 6. 开发层文件

`tools/check.js` 从首页读取入口，用 `GameLimit.all()` 核对登记信息，检查页面资源后运行根目录和各游戏的专项测试。检查工具不会被网页加载，也不生成运行时文件。用法和覆盖范围见 [quality.md](quality.md)。

`tools/browser/chrome.js` 负责启动独立的无头 Chrome，通过子进程管道发送浏览器指令。`tools/browser/run.js` 按游戏选择按钮、读取状态并校验流程。浏览器测试直接打开正式页面，页面不引用测试脚本，测试数据只存在于临时浏览器配置中。

保留已有页面路径，门禁按路径区分进度。键盘探险沿用 `typing-game/typing.html`，限次 ID 和封面名使用 `typing`。

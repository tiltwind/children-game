# 自检、调试与验收

> 上层索引见 [../AGENTS.md](../AGENTS.md)。改完任何游戏或共享模块，至少跑一遍对应的最低档自检。

## 1. 最低档：语法检查

```bash
cd /Users/tiltwind/workspace/shutu

node --check gate/gate.js
node --check limit/limit.js
node --check playclock/playclock.js
node --check racing/racing.js
node --check plane/plane.js
node --check poem/poem.js
node --check tetris/tetris-script.js
```

分模块的游戏逐个 `node --check` 对应 `js/*.js`；单文件 HTML（`zombie-defense`）用 `node --check` 跑不了，改用 `node _build_zombie/check.js` 或无头浏览器渲染。

## 2. 专项校验脚本

| 命令 | 覆盖 |
| --- | --- |
| `node gun-game/tools/validate-levels.js` | 8 关房间/走廊连通、敌人与终端是否落在可行走格、撤离点与波次点存在 |
| `node twenty-four/tools/test-core.js` | 24 点求解、判重、六模式出题约束、种子复现、算式校验、提示 |
| `node typing-game/tools/validate-levels.js` | 键盘探险 10 章 50 关的关卡表合法性 |
| `node _build_zombie/check.js` | 钢铁防线单文件构建产物的渲染 / 结构自检 |
| `node sailing/tools/validate-levels.js` | 碧海扬帆八关：用与 `game.js` 同构的物理模型自动航行，校验可达性、0 撞礁与星级余量（改 `SAIL.TUNE` / `par` 后必跑） |
| `node idiom-chain/tools/validate-levels.js` | 成语接龙 100 关 800 题：题型配额、800 答案唯一、补字无第二解、缺口/长龙恰好 1 个双接、长龙每环相接 |
| `node planet-merge/tools/validate-levels.js` | 星球吞噬八关：星核在域内且不重叠、航道连通、每家 AI 有老家、驻军不超上限、par/par2 关系 |
| `node planet-merge/tools/simulate.js` | 星球吞噬八关：星核经济离线模拟（产兵 / 舰队 / 多路合围 / 星潮 / 进攻优势），输出每关胜率与中位用时（定星级线、判断能不能赢的可信手段；不建模本体，结果偏保守） |

浏览器自检页（直接打开）：

- `twenty-four/tools/ui-test.html`：棋盘、自动排列、题型注册、随机换题、两种题型通过流程，53 项断言。
- `_test-gate-persist.html`：3 秒自动弹门禁，**不答题直接刷新**，门禁应立刻重新出现（验证防绕过）。

## 3. 调试参数

| 参数 | 适用 | 作用 |
| --- | --- | --- |
| `?tf24demo=1` | 所有接门禁的游戏 | 进入立即弹门禁，不用等 5 分钟 |
| `?gate=poem` / `?gate=twenty-four` / `?gate=quick-math` / `?gate=english` | 同上 | 强制只用某题型 |
| `?nogate=1` | gun-game | 关闭门禁，方便连续测试 |
| `?mission=m1&start=1` | gun-game | 直接进入指定关卡 |
| `?unlock=1` | gun-game | 临时解锁全部关卡（不写存档） |
| `?level=N` | racing | 直接选中第 N 关，可越过解锁限制 |
| `?autostart=1` | racing | 700ms 后自动开赛 |
| `?warp=秒数` | racing | 跳过倒计时并快进赛道，用于验收结算 / 冠军页 |
| `?god=1` | racing | 免伤，只用于验收流程 |
| `?level=N` / `?practice=1` | english | 跳过锁进第 N 关 / 直接开一轮混合练习 |
| `?level=N` / `?autostart=1` / `?debug=1` | sailing | 直接进第 N 关（1–8）/ 跳菜单开航 / 左下角打印航向、AWA、drive、eff、横倾等读数 |
| `?level=N` / `?auto=1` / `?debug=1` | planet-merge | 直接进第 N 关（1–8）/ 自动试玩（跑数值用）/ 把状态、质量、用时写进页面标题，便于无头验收 |

组合示例：`racing/racing.html?level=6&autostart=1&god=1&warp=130` 直接跑到冠军赛终点。

控制台接口（gun-game）：`GG.Game.start(id)`、`GG.Game.world()`、`GG.Game.profile()`、`GG.Game.state()`、`GG.Game.debug()`。
控制台接口（sailing）：`SAIL.checkLevels()` 返回关卡静态检查问题列表（起点压岛 / 目标压礁 / 星级时间非法）。

## 4. 验收清单

**共享模块改动**

- [ ] 弹门禁时宿主游戏真停住（背景不动、计时不走）
- [ ] 答对后恢复，首帧不跳步
- [ ] 未答对刷新页面 → 门禁立刻重弹
- [ ] A 游戏未答对 → 切到 B 游戏 → B 同样被拦；答对一次全站放行
- [ ] 门禁打开时 `Esc` 无效
- [ ] 计时跨关卡累计，菜单 / 暂停 / 结算不计时
- [ ] 满 30 分钟 → 全站遮罩 10 分钟，输入全被拦截，结束后自动恢复
- [ ] 某个游戏本轮满 5 次 → 该游戏禁用（首页卡片压暗、游戏页锁屏），提示先去玩还没玩过的游戏
- [ ] 14 个游戏各玩 1 次 → 弹「本轮完成」，次数归零、全部重新开放，首页轮号 +1
- [ ] 隐私模式（禁用 localStorage）下不报错、可正常玩

**关卡 / 目标引导（gun-game 这类有抽象目标的地图关）**

- [ ] 目标本体在场景里有可视化：降落圈（虚线环 + 进度弧 + 圈内剩余秒数）、终端、撤离点
- [ ] 撤离点未开放时是锁定态（锁图标 + 「未开放」），踩上去会有一句原因提示且不刷屏
- [ ] 屏幕下方常驻「现在该做什么」，目标在画面外时屏幕边缘有箭头与米数
- [ ] HUD 能直接看到场上敌人数与波次进度，不必靠猜
- [ ] 防守关：圈外不累计、清空后回圈有加速；波次跟随圈内坚守时间而不是真实耗时
- [ ] 无头验证：全程站圈 → 到点 `extractionOpen`；圈外拖延 → 不开放但提示「回圈」
- [ ] 出口与目标区合并的关卡（OP.04 撤离点=降落圈）：守满后原地结算，圈心停机坪有锁定态与开放态，不再需要跑去第二个地点
- [ ] 只剩最后一名敌人时：场上有标记环 + 「最后一个」，HUD 提示带方位与米数，且标记与边缘箭头不会叠在同一处

**新游戏**

- [ ] 双击 `html` 可运行；`python3 -m http.server 8123` 下同样正常
- [ ] 键盘可玩、触屏可玩；390px 宽度下布局不溢出
- [ ] 背景标签不累计游玩时间；多标签同时开不出双倍计时
- [ ] 封面在首页正确显示，编号与顺序正确，页脚总数正确
- [ ] 某个游戏本轮满 5 次后回首页能看到「本轮已满」，本轮进度面板里的「还差哪几个」正确
- [ ] 静音开关生效且刷新后保留
- [ ] 按 [../AGENTS.md](../AGENTS.md)「文档同步规则」核对：受影响的文档已同批更新，无过期参数 / 清单

## 5. 无头验收（可选但推荐）

对画布类游戏，用无头 Chrome 跑一遍关键流程，比人肉点更可靠：

```bash
# 示例：截一张帧，确认渲染与 HUD 位置
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless --disable-gpu --screenshot=/tmp/shot.png \
  --window-size=1280,720 "http://127.0.0.1:8123/racing/racing.html?autostart=1&warp=20"
```

`_build_zombie/shot*.html` 里保留了可直接复用的截图宿主页写法。

## 6. 已知缺口

| 位置 | 现状 | 建议 |
| --- | --- | --- |
| `zombie-defense/zombie-defense.html` | 已接 gate + limit，**未接 playclock** | 按 [shared-modules.md](shared-modules.md) 第 3 节补齐，并监听休息事件暂停 |
| `tetris/README.md`、`limit/README.md` | 空文件 | 补玩法 / API 说明，或删除避免误导 |
| `https:/github.com/...` | URL 被当路径误建的目录 | 确认无用后删除（`https:/*` 已被忽略） |
| `_build_zombie/` | 生成工作区，含 700KB+ 截图 | 可整体移出仓库或保留但确认被忽略 |
| 首页页脚 | 硬编码「共 13 个游戏」 | 新增游戏时手动改，或改为由卡片数量生成 |
| `idiom-chain/data/core.js` | 1,000 条核心释义为字典清洗 + 儿童版修补，尚未逐条人工复核 | 正式发行前抽审 / 全审，重点看成语典故与成人化表述 |

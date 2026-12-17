# 成语接龙 · 一条龙读到一百关

第 13 款合集游戏。10 章、100 关、800 道题，主线 1,000 条核心成语，扩展词库 12,000 条。
纯静态、零依赖，双击 `idiom-chain.html` 即可玩，断网也能玩。

## 怎么玩

| 题型 | 题面 | 要做的事 |
| --- | --- | --- |
| 补字 | 成语里挖 1–2 个空，下面散落 4 个字块 | 把字块放回空格；点已填的格子可把字拿回来 |
| 双向缺口 | 上一句 → ？ → 下一句 | 选出同时接住上句尾字、下句首字的成语 |
| 识义 | 给一句儿童版释义 | 从 4 个成语里选出对应的那一个 |
| 长龙 | 4 环真实接龙，中间少一环 | 选出能同时接住前后两环的成语 |

- 每关 8 题，答对后弹出一张「成语卡」：成语、拼音、释义，可点「听一遍」朗读。
- 错 3 次会直接给答案并收进温故册，不扣关、不失败。
- 每题可点「提示」给首字或缩小范围；点「我不会」直接看答案。
- 键盘 `1`–`4` 选选项；填字题先点字块再点空格，也可点空格取回。
- 星级：首答正确 ≥7 且提示 ≤1 得 3 星；首答 ≥5 或提示 ≤3 得 2 星；完成为 1 星。满星 300。

## 关卡结构

- 10 章 × 10 关 × 8 题 = 100 关 / 800 题。
- 题型配额：补字 280、双向缺口 380、识义 100、长龙 40。
- 每章 80 个答案，全局 800 个答案互不重复。
- 第 10 关是章末「长龙关」，首次通关会放 15 秒章末典故小剧场，并把书房升一阶。
- 章节：数字谷、动物林、山水间、心情屋、读书堂、英雄谱、四季歌、家园城、色彩坊、龙脊峰。
- 龙脊峰使用扩展词库，难度最高；前面九章优先核心池。

## 奖励与复习

- 每题成语卡 + 连击称号（3 / 5 / 8 连对）。
- 墨龙随总星数成长，首页从「墨点」长到「金龙」。
- 每关结算卷轴 + 三星朱印；每章末书房升级（蒙学馆 → … → 文渊阁·藏龙）。
- 18 枚徽章、每日一成语（同一天固定）、60 秒冲刺（同屏连答，答错直接过）。
- 错题按 1 / 3 / 7 天进入温故册；温故答对会销账。
- 无倒计时关卡、无排行榜、无失败、无体力。

## 操作与适配

- 字号 ≥ 32px，触控目标 ≥ 44px；支持鼠标、触屏、键盘。
- 手机 390px 宽实测无横向溢出；桌面 1280px 宽四列布局。
- `prefers-reduced-motion` 下关闭纸屑、粒子和抖动，保留文字与颜色反馈。
- 音效为 WebAudio 现场合成，朗读用 `SpeechSynthesis`；右上角可分别开关，状态存在 `shutu.idiom.settings.v1`。

## 存档

| 键 | 内容 |
| --- | --- |
| `shutu.idiom.v1` | 进度、星级、已学成语、错题与复习时间、徽章、连击、冲刺最好成绩 |
| `shutu.idiom.settings.v1` | 音效 / 朗读开关 |
| `shutu.gate.v1` | 局间门禁（共享模块） |
| `shutu.limit.v2` | 分轮次限次（共享模块） |
| `shutu.playclock.v1` | 全站计时休息（共享模块） |

刷新不会丢进度；中途退出会保存已完成题目和已收成语卡。

## 目录

```
idiom-chain/
  idiom-chain.html        页面入口
  css/theme.css           深咖啡 + 宣纸 + 朱砂 + 鎏金版式
  css/board.css           题面、字块、选项、接龙节点
  css/fx.css              墨点、金屑、朱印、抖动与动效降级
  js/config.js            章节、书房、连击、徽章、典故文案
  js/state.js             存档、星级、徽章、1-3-7 天复习
  js/audio.js             WebAudio 音效 + 中文朗读
  js/fx.js                墨龙、闪屏、纸屑、朱印
  js/corpus.js            核心池查询、每日成语、词库懒加载
  js/levels.js            按章懒加载关卡
  js/board.js             五种题面与判定
  js/flow.js              关卡、结算、章末剧场、每日、温故、冲刺
  js/app.js               首页、地图、成语册、徽章、共享模块接入
  data/core.js            1,000 条核心池
  data/pool.js            12,000 条扩展词库（打开成语册时加载）
  data/manifest.js        10 章元数据
  data/levels/ch01..10.js 100 关 800 题
  data/stats.json         语料统计口径
  tools/build-corpus.js   语料清洗 / 主题分级 / 核心池 + 扩展池
  tools/build-levels.js   100 关生成器
  tools/validate-levels.js 独立校验
  tools/cache/            构建期原始语料与中间文件（不进仓库）
```

## 数据来源与许可

- 成语条目：`pwxcoo/chinese-xinhua` 的 `idiom.json`（MIT），30,895 条。
- 词频：清华 THUOCL `THUOCL_chengyu.txt`（8,519 条，新浪新闻 DF；项目页注明研究与商业可用）。
- 已做四字、全汉字、四音节拼音、释义可用、内容安全（暴力 / 犯罪 / 成人 / 恐怖字眼）过滤；释义经过错字修复与儿童版改写。
- 底层字典内容的商用授权仍需在正式发行前复核；仓库 MIT 许可不自动覆盖第三方语料。

## 重新生成

```bash
node tools/build-corpus.js     # 生成 data/core.js / data/pool.js / data/stats.json
node tools/build-levels.js     # 生成 data/levels/ch01..10.js 与 data/manifest.js
node tools/validate-levels.js  # 独立校验；无 tools/cache 时自动回退读取 data/pool.js
```

原始语料缓存丢失时重新下载：

```bash
curl -L -o tools/cache/idiom.json https://cdn.jsdelivr.net/gh/pwxcoo/chinese-xinhua@master/data/idiom.json
curl -L -o tools/cache/thuocl-chengyu.txt https://cdn.jsdelivr.net/gh/thunlp/THUOCL@master/data/THUOCL_chengyu.txt
```

## 调试

```bash
python3 -m http.server 8123
# http://127.0.0.1:8123/idiom-chain/idiom-chain.html
```

没有内置跳关参数；调试某一关可在浏览器控制台执行：

```js
IDIOM.Flow.startLevel(3, 10)   // 第 3 章第 10 关
IDIOM.Flow.startSprint()       // 60 秒冲刺
IDIOM.App.showScreen("collection")
```

## 验收清单

- [x] 100 关 / 800 题，题型 280 / 380 / 100 / 40，800 个答案唯一
- [x] 补字题穷举无第二解；缺口 / 长龙恰好 1 个选项双接
- [x] 长龙每环真实相接，挖空处答案可全局去重
- [x] 首页 → 关卡 → 成语卡 → 结算 → 下一关 / 地图全流程
- [x] 章末小剧场、书房升级、徽章 toast
- [x] 成语册「已学会 / 主线 1000 / 全部词库 12000」分页加载
- [x] 每日一成语、60 秒冲刺、温故册
- [x] 手机 390px 宽无横向溢出；桌面 1280px 正常
- [x] 断网双击可玩（无 CDN、无 npm、无构建链）
- [x] 真实仓库共享模块联调：门禁 4:59 弹出唐诗题并锁住输入；单游戏次数 5→4；强制休息 29:59 弹全屏遮罩
- [ ] 1,000 条核心释义人工逐条复核（当前为字典清洗 + 儿童版修补）
- [ ] 同音接龙（第 9 章原设计）尚未实现，当前全部为同字接龙

/* 成语接龙 · 全局配置与文案 */
(function (global) {
  "use strict";

  var IDIOM = global.IDIOM = global.IDIOM || {};

  IDIOM.CFG = {
    gameId: "idiom-chain",
    storageKey: "shutu.idiom.v1",
    settingsKey: "shutu.idiom.settings.v1",
    totalLevels: 100,
    levelsPerChapter: 10,
    questionsPerLevel: 8,
    gateEveryMinutes: 5,
    inkPerCorrect: 1,
    inkPerNewWord: 1,
    sprintSeconds: 60
  };

  // 章节清单优先用生成器写出的 data/manifest.js；没有时用内置兜底，保证页面不会白屏
  IDIOM.CHAPTERS = global.IDIOM_MANIFEST || [
    { no: 1, id: "number", name: "数字谷", file: "data/levels/ch01.js", color: "#D9A441",
      levels: ["一二三四", "四面八方", "五光十色", "六六大顺", "七上八下", "八面玲珑", "九牛一毛", "十全十美", "百发百中", "万马奔腾"] },
    { no: 2, id: "animal", name: "动物林", file: "data/levels/ch02.js", color: "#7FA36B",
      levels: ["龙腾虎跃", "马到成功", "鸡犬相闻", "鱼跃龙门", "鹤立鸡群", "羊肠小道", "猴年马月", "蜂拥而至", "鹰击长空", "百鸟朝凤"] },
    { no: 3, id: "nature", name: "山水间", file: "data/levels/ch03.js", color: "#6E9FB8",
      levels: ["山清水秀", "开门见山", "水到渠成", "川流不息", "湖光山色", "海阔天空", "云开雾散", "雨过天晴", "峰回路转", "万水千山"] },
    { no: 4, id: "mood", name: "心情屋", file: "data/levels/ch04.js", color: "#C97B72",
      levels: ["心花怒放", "喜出望外", "兴高采烈", "乐在其中", "愁眉苦脸", "心急如焚", "心安理得", "心旷神怡", "悲喜交加", "心平气和"] },
    { no: 5, id: "study", name: "读书堂", file: "data/levels/ch05.js", color: "#B08A5A",
      levels: ["一心一意", "学而不厌", "温故知新", "书声琅琅", "笔走龙蛇", "出口成章", "博览群书", "学以致用", "融会贯通", "金榜题名"] },
    { no: 6, id: "hero", name: "英雄谱", file: "data/levels/ch06.js", color: "#B65C4A",
      levels: ["勇往直前", "见义勇为", "坚强不屈", "志在四方", "顶天立地", "足智多谋", "一身是胆", "力挽狂澜", "精忠报国", "名垂青史"] },
    { no: 7, id: "season", name: "四季歌", file: "data/levels/ch07.js", color: "#8FAE8B",
      levels: ["春暖花开", "春风化雨", "夏日炎炎", "秋高气爽", "冬雪皑皑", "寒来暑往", "日月如梭", "光阴似箭", "岁寒三友", "四季轮回"] },
    { no: 8, id: "home", name: "家园城", file: "data/levels/ch08.js", color: "#C08B62",
      levels: ["安居乐业", "邻里和睦", "窗明几净", "门庭若市", "大街小巷", "田园风光", "落叶归根", "同心协力", "守望相助", "万家灯火"] },
    { no: 9, id: "color", name: "色彩坊", file: "data/levels/ch09.js", color: "#9B7FB0",
      levels: ["五颜六色", "万紫千红", "青山绿水", "白纸黑字", "金碧辉煌", "姹紫嫣红", "灯红酒绿", "五彩缤纷", "银装素裹", "流光溢彩"] },
    { no: 10, id: "peak", name: "龙脊峰", file: "data/levels/ch10.js", color: "#C9A227",
      levels: ["龙马精神", "画龙点睛", "龙飞凤舞", "藏龙卧虎", "生龙活虎", "龙争虎斗", "鱼龙混杂", "车水马龙", "龙潭虎穴", "龙腾四海"] }
  ];

  IDIOM.STUDY = [
    { at: 0, name: "蒙学馆", note: "一张桌、一盏灯，故事从这里开始。" },
    { at: 2, name: "书斋", note: "书架有了第一排，墨龙也长出了小角。" },
    { at: 4, name: "书院", note: "窗外有读书声，你已经能给别人讲成语了。" },
    { at: 6, name: "藏书楼", note: "一层层木梯通向书海，墨龙绕梁而飞。" },
    { at: 8, name: "文渊阁", note: "满室墨香。你成了真正的小小成语家。" },
    { at: 10, name: "文渊阁 · 藏龙", note: "第一百关的龙脊，已经被你点亮。" }
  ];

  IDIOM.COMBOS = [
    { at: 3, name: "小书童", line: "连对三题，书页自己翻起来了。" },
    { at: 5, name: "小秀才", line: "连对五题，墨龙抬头啦。" },
    { at: 8, name: "小状元", line: "连对八题，整条街都听见你的读书声。" }
  ];

  IDIOM.BADGES = [
    { id: "first", name: "初出茅庐", note: "完成第一关", test: function (s) { return s.progress >= 1; } },
    { id: "perfect", name: "百发百中", note: "单关 8 题首次全对", test: function (s) { return s.perfectLevels >= 1; } },
    { id: "combo3", name: "连中三元", note: "连续答对 3 题", test: function (s) { return s.streakBest >= 3; } },
    { id: "combo8", name: "才高八斗", note: "连续答对 8 题", test: function (s) { return s.streakBest >= 8; } },
    { id: "ch1", name: "数字小达人", note: "数字谷集满 30 星", test: function (s) { return s.chStars[1] >= 30; } },
    { id: "ch2", name: "动物好朋友", note: "动物林集满 30 星", test: function (s) { return s.chStars[2] >= 30; } },
    { id: "ch3", name: "山水小画家", note: "山水间集满 30 星", test: function (s) { return s.chStars[3] >= 30; } },
    { id: "ch4", name: "知心小友", note: "心情屋集满 30 星", test: function (s) { return s.chStars[4] >= 30; } },
    { id: "ch5", name: "小书虫", note: "读书堂集满 30 星", test: function (s) { return s.chStars[5] >= 30; } },
    { id: "ch6", name: "小英雄", note: "英雄谱集满 30 星", test: function (s) { return s.chStars[6] >= 30; } },
    { id: "ch7", name: "四季使者", note: "四季歌集满 30 星", test: function (s) { return s.chStars[7] >= 30; } },
    { id: "ch8", name: "家园守护者", note: "家园城集满 30 星", test: function (s) { return s.chStars[8] >= 30; } },
    { id: "ch9", name: "色彩魔法师", note: "色彩坊集满 30 星", test: function (s) { return s.chStars[9] >= 30; } },
    { id: "ch10", name: "龙脊登顶", note: "走完龙脊峰", test: function (s) { return s.progress >= 100; } },
    { id: "learn300", name: "成语满堂", note: "学会 300 个成语", test: function (s) { return s.learnedCount >= 300; } },
    { id: "learn600", name: "学富五车", note: "学会 600 个成语", test: function (s) { return s.learnedCount >= 600; } },
    { id: "review20", name: "温故知新", note: "温故答对 20 次", test: function (s) { return s.reviewPass >= 20; } },
    { id: "daily7", name: "七日之约", note: "完成 7 次每日一成语", test: function (s) { return s.dailyDone >= 7; } }
  ];

  // 章末典故小剧场：只用真实出处或公认说法，不编造情节
  IDIOM.STORIES = {
    1: { title: "一鸣惊人", lines: ["楚庄王三年不理朝政，大臣急得直问。", "他说：这鸟三年不飞，一飞冲天；三年不鸣，一鸣惊人。", "后来他真的把楚国带成了强国。"] },
    2: { title: "画龙点睛", lines: ["张僧繇在墙上画了两条龙，却一直不点眼睛。", "他说：一点眼睛，龙就会飞走。", "众人不信，他刚点上，龙真的破壁飞上了天。"] },
    3: { title: "愚公移山", lines: ["九十岁的愚公带着全家挖山，想把路打通。", "智叟笑他傻，他说：子子孙孙没有穷尽，山却不会再长高。", "最后，山真的被移走了。"] },
    4: { title: "心旷神怡", lines: ["范仲淹登上岳阳楼，眼前是浩浩荡荡的洞庭湖。", "天光水色一起铺开，人的心胸也跟着宽了。", "他把这份开阔写进了《岳阳楼记》。"] },
    5: { title: "凿壁偷光", lines: ["匡衡家里穷，晚上连灯都点不起。", "他在墙上凿了一个小洞，借邻居家的灯光读书。", "后来，他成了很有学问的人。"] },
    6: { title: "精忠报国", lines: ["岳飞少年时就想保家卫国。", "母亲在他背上刺下“精忠报国”四个字。", "这四个字，后来成了他一生的选择。"] },
    7: { title: "春华秋实", lines: ["春天开花，秋天结果，这是庄稼的节气。", "读书也一样：今天种下的字，秋天会变成故事。", "慢慢来，四季会替你记住。"] },
    8: { title: "孟母三迁", lines: ["孟母第一次把家搬到墓地旁，孟子学起了哭丧。", "第二次搬到集市旁，孟子学起了叫卖。", "第三次搬到学堂旁，孟子终于安心读书了。"] },
    9: { title: "万紫千红", lines: ["朱熹写诗：等闲识得东风面，万紫千红总是春。", "东风一吹，花一朵接一朵地开。", "颜色多了，春天才热闹。"] },
    10: { title: "龙腾四海", lines: ["龙在中华文化里，代表奋发向上。", "你从一个小墨点开始，一关一关把它养成金龙。", "现在，它要带着你飞过最后一道龙脊。"] }
  };

  IDIOM.MEANING_HINTS = [
    "先看上一句的最后一个字，再看下一句的第一个字。",
    "只接住一边的选项，都是陷阱。",
    "把选项读一遍，尾字对不上，就一定不对。"
  ];

})(window);

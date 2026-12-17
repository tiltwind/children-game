/**
 * 成语语料清洗与分级
 * 输入：tools/cache/idiom.json（中华新华字典数据库 30,895 条）
 *      tools/cache/thuocl-chengyu.txt（清华 THUOCL 成语词频 8,519 条，DF 值）
 * 输出：data/core.js（1,000 条主线核心池，含儿童可读释义）
 *      data/pool.js（12,000 条扩展词库，供图鉴与关卡干扰项）
 *      data/stats.json（统计口径，便于复核）
 *      tools/cache/pool.json（构建期完整字段，不进仓库）
 *
 * 为什么不用「字频」直接排序：实测「意气自如」「地平天成」这类字面常用的冷僻成语
 * 会被排到前面。词频必须来自真实语料（THUOCL 的新浪新闻 DF），再用主题与人工规则兜底。
 */
"use strict";

var fs = require("fs");
var path = require("path");

var ROOT = path.resolve(__dirname, "..");
var CACHE = path.join(__dirname, "cache");

var THEMES = [
  { id: "number", name: "数字谷", chars: "一二三四五六七八九十百千万亿两半双单" },
  { id: "animal", name: "动物林", chars: "龙虎马牛鸡犬狗猫鸟鱼蛇鼠兔羊猪狼鹰鹤燕蚁蜂蝶蝉龟猴象鹿雁鹏雀鹊鲤" },
  { id: "nature", name: "山水间", chars: "山水江河湖海川峰岭泉溪谷云雨风雪林森石岩洞波涛浪烟霞" },
  { id: "mood", name: "心情屋", chars: "心喜怒哀乐愁忧思悲欢惊惧恐慌恼恨爱惜怜和气神" },
  { id: "study", name: "读书堂", chars: "书学文诗笔墨纸砚读诵习字词章句典师才知" },
  { id: "hero", name: "英雄谱", chars: "英豪雄勇壮刚毅坚强志气义忠孝仁德贤圣杰" },
  { id: "season", name: "四季歌", chars: "春夏秋冬寒暑冷暖热温霜露晨昏昼夜年月日" },
  { id: "home", name: "家园城", chars: "家国城乡邻里屋门窗院街市井田园乡土亲" },
  { id: "color", name: "色彩坊", chars: "红黄蓝白黑青绿紫金银彩赤朱墨丹碧粉灰" },
  { id: "peak", name: "龙脊峰", chars: "" }
];

// 内容安全：面向 2–4 年级，宁可错杀，不可放过。命中字面或释义即剔除。
var BLACK_WORDS = (
  "死杀血尸妓娼嫖淫赌毒枪爆葬棺奸盗匪刑狱斩戮屠邪咒冥魂魄丧祸灾病癌疯癫" +
  "傻蠢屁尿屎粪蛆鬼妖魔魅煞厄柩殡夭亡毙弑猥亵裸乳性欲孕胎堕鸨"
).split("");
var BLACK_MEANING = /死|杀|血|尸体|棺材|妓|娼|嫖|淫|赌博|毒品|自杀|强奸|色情|裸体|性交|怀孕|堕胎|地狱|诅咒|鬼怪|妖魔|勒索|敲诈|谋财|害命|行贿|受贿|贪污|绑架|抢劫|盗窃|死刑|枪毙/;
// 词面本身就属于成人世界或犯罪题材的成语，整条不收（不靠释义碰运气）
var KID_BLOCK_WORD = /鳏寡|待字闺中|地主之谊|达官贵人|敲诈|勒索|谋财|害命|行贿|受贿|贪污|绑架|抢劫|盗窃|强奸|猥亵|自杀|死刑|枪毙|男盗女娼/;

function isHan(ch) {
  return /[\u4e00-\u9fff]/.test(ch);
}

function cleanText(s) {
  return String(s || "")
    .replace(/\s+/g, "")
    .replace(/[“”"『』]/g, "")
    .replace(/[。；;]+$/g, "")
    .trim();
}

function kidMeaning(raw, w) {
  var t = cleanText(raw);
  if (!t || t === "无" || t.length < 6) return "";
  // 字典释义常先逐字训诂（「移改变，变动。稳定坚强…」），对小学生没用，丢掉第一句
  var parts = t.split("。").filter(function (x) { return x.length >= 4; });
  if (parts.length >= 2) {
    var first = parts[0];
    var isGloss = /^[\u4e00-\u9fa5]{1,2}[^，。]{0,8}[，；]/.test(first) && first.length <= 18;
    if (isGloss) parts.shift();
  }
  if (parts.length >= 2) {
    var lead = parts[0].slice(0, 2);
    if ((w.indexOf(lead) >= 0 || w.indexOf(lead[0]) >= 0) && parts[0].length <= 12) parts.shift();
  }
  var out = parts.slice(0, 2).join("。")
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩]/g, "")
    .replace(/[；◇◆]/g, "，");
  if (out.length > 56) out = out.slice(0, 54).replace(/[，、,]$/, "") + "…";
  out = out.replace(/…$/,"").replace(/[。；;]+$/,"");
  out = polishMeaning(out).replace(/[，；、]+$/,"");
  // 少量字典条目本身残缺或过度成人化，直接给儿童版口径
  var KID_FIX = {
    "息息相关": "呼吸时进出的气相互关联。形容关系非常密切。",
    "一视同仁": "对人不分厚薄，一样看待。",
    "一分为二": "指看问题要看到互相对立的两方面。",
    "一厢情愿": "指单方面的愿望，没有考虑对方愿不愿意。",
    "五湖四海": "指全国各地，有时也指世界各地。",
    "天马行空": "形容想象力丰富，不受拘束。",
    "如火如荼": "形容气势旺盛，气氛热烈。"
  };
  if (KID_FIX[w]) out = KID_FIX[w].replace(/。$/,"");
  return out ? out + "。" : "";
}


// 字典文本里的常见错字与 OCR 噪声。目标不是改写，而是把明显错字修回通顺中文。
function polishMeaning(s) {
  // 「象」在成语释义里九成是「像」，但下列词里的「象」是正确用法，先保护
  var legit = ["景象", "气象", "现象", "印象", "形象", "对象", "象征", "迹象", "表象",
    "假象", "万象", "具象", "抽象", "想象", "象形", "天象", "星象", "大象", "象牙", "象棋", "象群"];
  var marks = [];
  legit.forEach(function (w, i) {
    var mark = "@@" + i + "@@";
    if (s.indexOf(w) >= 0) { marks.push([mark, w]); s = s.split(w).join(mark); }
  });
  s = s.replace(/象/g, "像");
  marks.forEach(function (x) { s = s.split(x[0]).join(x[1]); });

  s = s.replace(/非趁看/g, "非常好看")
    .replace(/比喻困情意/g, "比喻因情意")
    .replace(/辙车轮碾轧的痕迹/g, "车轮碾轧的痕迹")
    .replace(/同一相情愿/g, "同“一厢情愿”")
    .replace(/现有时/g, "现在有时")
    .replace(/引伸/g, "引申")
    .replace(/的的/g, "的")
    .replace(/∶/g, "，")
    .replace(/现常比喻革命.*$/g, "")
    .replace(/也说.*?革命.*$/g, "");
  if (s.indexOf("五彩缤纷") >= 0) s = s.replace(/指颜色繁多，非常好看。?/, "指颜色繁多，非常好看。");
  return s;
}

function loadCorpus() {
  var raw = JSON.parse(fs.readFileSync(path.join(CACHE, "idiom.json"), "utf8"));
  var seen = {};
  var list = [];
  raw.forEach(function (it) {
    var w = cleanText(it.word);
    if (w.length !== 4) return;
    if (Array.prototype.some.call(w, function (ch) { return !isHan(ch); })) return;
    if (seen[w]) return;
    if (KID_BLOCK_WORD.test(w)) return;
    if (BLACK_WORDS.some(function (ch) { return w.indexOf(ch) >= 0; })) {
      // 「笨鸟先飞」这类带负面字但本身是正向劝学的，单独放行
      if (!/笨鸟先飞|亡羊补牢|塞翁失马/.test(w)) return;
    }
    var m = kidMeaning(it.explanation, w);
    if (!m || BLACK_MEANING.test(m) || /野心|权术|权谋|官场|帝王|朝廷|男女|爱情|相思|妾室|奴才/.test(m)) return;
    if (m.indexOf("形容") < 0 && m.indexOf("比喻") < 0 && m.indexOf("指") < 0 && m.length < 10) return;
    var p = String(it.pinyin || "").trim().replace(/\s+/g, " ");
    var parts = p.split(" ").filter(Boolean);
    if (parts.length !== 4) return;
    seen[w] = true;
    list.push({ w: w, p: parts.join(" "), m: m, py: parts });
  });
  return list;
}

function loadFreq() {
  var map = {};
  var txt = fs.readFileSync(path.join(CACHE, "thuocl-chengyu.txt"), "utf8");
  txt.split(/\r?\n/).forEach(function (line) {
    var m = line.split(/\t/);
    if (m.length >= 2) {
      var w = cleanText(m[0]);
      var f = parseInt(m[1], 10);
      if (w && !isNaN(f)) map[w] = f;
    }
  });
  return map;
}

function themeOf(w) {
  // 一个成语可能命中多个主题，取命中字数最多的；「龙脊峰」只收综合高频
  var best = null;
  var bestN = 0;
  THEMES.forEach(function (t) {
    if (!t.chars) return;
    var n = 0;
    Array.prototype.forEach.call(w, function (ch) { if (t.chars.indexOf(ch) >= 0) n++; });
    if (n > bestN) { bestN = n; best = t.id; }
  });
  return best || "peak";
}

function difficultyOf(freq, rank) {
  // 综合词频与全库排名，1 最常用、5 最生僻
  var byFreq = freq ? Math.min(4, Math.floor((1 - Math.min(1, Math.log10(freq + 1) / 5)) * 5)) : 4;
  var byRank = rank < 1000 ? 0 : rank < 3000 ? 1 : rank < 6000 ? 2 : 3;
  return Math.max(1, Math.min(5, Math.round((byFreq * 0.6 + byRank * 0.4)) + 1));
}

function main() {
  var corpus = loadCorpus();
  var freq = loadFreq();

  // 按词频排序，没进 THUOCL 的排后面；同频按释义短、字面常见优先
  corpus.sort(function (a, b) {
    var fa = freq[a.w] || 0;
    var fb = freq[b.w] || 0;
    if (fa !== fb) return fb - fa;
    return a.m.length - b.m.length;
  });

  corpus.forEach(function (it, i) {
    it.f = freq[it.w] || 0;
    it.r = i + 1;
    it.t = themeOf(it.w);
    it.d = difficultyOf(it.f, i + 1);
  });

  // 扩展池 12,000：先保主题覆盖（每章至少 900 条），再按词频补足
  var pool = [];
  var picked = {};
  var perTheme = {};
  THEMES.forEach(function (t) {
    perTheme[t.id] = [];
    corpus.forEach(function (it) {
      if (it.t === t.id) perTheme[t.id].push(it);
    });
  });
  THEMES.forEach(function (t) {
    var want = t.id === "peak" ? 2600 : 940;
    perTheme[t.id].slice(0, want).forEach(function (it) {
      if (!picked[it.w]) { picked[it.w] = true; pool.push(it); }
    });
  });
  corpus.forEach(function (it) {
    if (pool.length >= 12000) return;
    if (!picked[it.w]) { picked[it.w] = true; pool.push(it); }
  });
  pool = pool.slice(0, 12000);

  // 核心池 1,000：每主题 100 条，按「词频 + 难度适中」挑，保证 10 章都能出 80 题
  var core = [];
  var inCore = {};
  THEMES.forEach(function (t) {
    var cand = pool.filter(function (it) { return it.t === t.id; });
    cand.sort(function (a, b) {
      var fa = a.f || 0, fb = b.f || 0;
      if (fa !== fb) return fb - fa;
      return a.m.length - b.m.length;
    });
    var quota = t.id === "peak" ? 100 : 100;
    cand.slice(0, quota).forEach(function (it) {
      if (!inCore[it.w]) { inCore[it.w] = true; core.push(it); }
    });
  });
  // 主题候选不足时用全库高频补满
  corpus.forEach(function (it) {
    if (core.length >= 1000) return;
    if (!inCore[it.w]) { inCore[it.w] = true; core.push(it); }
  });
  core = core.slice(0, 1000).sort(function (a, b) { return (b.f || 0) - (a.f || 0); });

  // 核心池按主题重排，方便章节配额检查
  var coreByTheme = {};
  THEMES.forEach(function (t) { coreByTheme[t.id] = 0; });
  core.forEach(function (it) { coreByTheme[it.t]++; });

  // 输出 data/core.js（紧凑字段，减小首屏）
  var coreOut = core.map(function (it) {
    return { w: it.w, p: it.p, m: it.m, t: it.t, f: it.f, d: it.d };
  });
  var coreJs = "/* 成语接龙 · 1,000 条主线核心池（自动生成，勿手改） */\n" +
    "window.IDIOM_CORE = " + JSON.stringify(coreOut) + ";\n";
  fs.writeFileSync(path.join(ROOT, "data", "core.js"), coreJs);

  // 输出 data/pool.js（12,000 条扩展词库，打开图鉴时才加载）
  var poolOut = pool.map(function (it) {
    return [it.w, it.p, it.m, it.t, it.f, it.d];
  });
  var poolJs = "/* 成语接龙 · 12,000 条扩展词库（自动生成，勿手改） */\n" +
    "window.IDIOM_POOL = " + JSON.stringify(poolOut) + ";\n";
  fs.writeFileSync(path.join(ROOT, "data", "pool.js"), poolJs);

  fs.writeFileSync(path.join(CACHE, "pool.json"), JSON.stringify(pool));
  fs.writeFileSync(path.join(CACHE, "core.json"), JSON.stringify(core));

  var stats = {
    generatedAt: new Date().toISOString(),
    source: {
      corpus: "pwxcoo/chinese-xinhua idiom.json (MIT)",
      freq: "THUOCL_chengyu.txt (Tsinghua, 新浪新闻 DF, 可商用)"
    },
    rawTotal: 30895,
    fourCharClean: corpus.length,
    freqCovered: corpus.filter(function (x) { return x.f > 0; }).length,
    pool: pool.length,
    core: core.length,
    coreByTheme: coreByTheme,
    poolByTheme: THEMES.reduce(function (o, t) {
      o[t.id] = pool.filter(function (x) { return x.t === t.id; }).length;
      return o;
    }, {}),
    meaningMedian: median(corpus.map(function (x) { return x.m.length; })),
    difficulty: core.reduce(function (o, x) { o[x.d] = (o[x.d] || 0) + 1; return o; }, {})
  };
  fs.writeFileSync(path.join(ROOT, "data", "stats.json"), JSON.stringify(stats, null, 2) + "\n");

  console.log(JSON.stringify(stats, null, 2));
  console.log("\n核心池样例：");
  core.slice(0, 8).forEach(function (x) { console.log(x.w, "|", x.t, "|", x.f, "|", x.m); });
  console.log("\n各主题核心数：", coreByTheme);
}

function median(nums) {
  nums.sort(function (a, b) { return a - b; });
  return nums[Math.floor(nums.length / 2)];
}

main();

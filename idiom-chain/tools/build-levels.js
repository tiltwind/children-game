/**
 * 100 关关卡生成器
 * 结构：10 章 × 10 关 × 8 题 = 800 题
 * 题型：补字 280 / 双向缺口 380 / 识义 100 / 长龙 40
 *
 * 三条硬规则（生成时校验，validate-levels.js 会再独立验一遍）：
 * 1. 补字题：字块任意填入后，只能拼出目标成语，不能拼出第二个合法成语。
 * 2. 双向缺口：4 个选项里恰好 1 个同时满足「首字接上句尾、尾字接住下句首」。
 * 3. 长龙：每一步首尾都真接得上，挖空处恰好 1 个选项能同时接住前后。
 */
"use strict";

var fs = require("fs");
var path = require("path");

var ROOT = path.resolve(__dirname, "..");
var CACHE = path.join(__dirname, "cache");
var core = JSON.parse(fs.readFileSync(path.join(CACHE, "core.json"), "utf8"));
var pool = JSON.parse(fs.readFileSync(path.join(CACHE, "pool.json"), "utf8"));
var wordSet = new Set(pool.map(function (x) { return x.w; }));
var coreSet = new Set(core.map(function (x) { return x.w; }));

var CHAPTERS = [
  { id: "number", no: 1, name: "数字谷", sub: "从一二三出发，把数字接成一条龙", color: "#D9A441",
    levels: ["一二三四", "四面八方", "五光十色", "六六大顺", "七上八下", "八面玲珑", "九牛一毛", "十全十美", "百发百中", "万马奔腾"] },
  { id: "animal", no: 2, name: "动物林", sub: "龙虎鸡犬都有自己的成语", color: "#7FA36B",
    levels: ["龙腾虎跃", "马到成功", "鸡犬相闻", "鱼跃龙门", "鹤立鸡群", "羊肠小道", "猴年马月", "蜂拥而至", "鹰击长空", "百鸟朝凤"] },
  { id: "nature", no: 3, name: "山水间", sub: "山、水、云、雨都在等你接龙", color: "#6E9FB8",
    levels: ["山清水秀", "开门见山", "水到渠成", "川流不息", "湖光山色", "海阔天空", "云开雾散", "雨过天晴", "峰回路转", "万水千山"] },
  { id: "mood", no: 4, name: "心情屋", sub: "把心里的滋味，说成一个成语", color: "#C97B72",
    levels: ["心花怒放", "喜出望外", "兴高采烈", "乐在其中", "愁眉苦脸", "心急如焚", "心安理得", "心旷神怡", "悲喜交加", "心平气和"] },
  { id: "study", no: 5, name: "读书堂", sub: "读书写字，也有自己的接龙", color: "#B08A5A",
    levels: ["一心一意", "学而不厌", "温故知新", "书声琅琅", "笔走龙蛇", "出口成章", "博览群书", "学以致用", "融会贯通", "金榜题名"] },
  { id: "hero", no: 6, name: "英雄谱", sub: "勇气、志气、义气，都在成语里", color: "#B65C4A",
    levels: ["勇往直前", "见义勇为", "坚强不屈", "志在四方", "顶天立地", "足智多谋", "一身是胆", "力挽狂澜", "精忠报国", "名垂青史"] },
  { id: "season", no: 7, name: "四季歌", sub: "春夏秋冬，一年到头都能接", color: "#8FAE8B",
    levels: ["春暖花开", "春风化雨", "夏日炎炎", "秋高气爽", "冬雪皑皑", "寒来暑往", "日月如梭", "光阴似箭", "岁寒三友", "四季轮回"] },
  { id: "home", no: 8, name: "家园城", sub: "家、邻居、街巷，都是熟悉的词", color: "#C08B62",
    levels: ["安居乐业", "邻里和睦", "窗明几净", "门庭若市", "大街小巷", "田园风光", "落叶归根", "同心协力", "守望相助", "万家灯火"] },
  { id: "color", no: 9, name: "色彩坊", sub: "红黄蓝绿，把颜色接起来", color: "#9B7FB0",
    levels: ["五颜六色", "万紫千红", "青山绿水", "白纸黑字", "金碧辉煌", "姹紫嫣红", "灯红酒绿", "五彩缤纷", "银装素裹", "流光溢彩"] },
  { id: "peak", no: 10, name: "龙脊峰", sub: "全库最难的一段，长龙从这里起飞", color: "#C9A227",
    levels: ["龙马精神", "画龙点睛", "龙飞凤舞", "藏龙卧虎", "生龙活虎", "龙争虎斗", "鱼龙混杂", "车水马龙", "龙潭虎穴", "龙腾四海"] }
];

/* ---------- 基础索引 ---------- */

var starts = {};
var ends = {};
var charStat = {};
// 上下文用「常见池」：只让词频靠前的成语出现在缺口前后与长龙里，
// 避免小学生面对「鳏寡孤独」「语四言三」这类连大人都少见的词。
var familiar = pool.filter(function (it) { return (it.f || 0) >= 300; });
var famStarts = {};
var famEnds = {};
familiar.forEach(function (it) {
  (famStarts[it.w[0]] = famStarts[it.w[0]] || []).push(it);
  (famEnds[it.w[3]] = famEnds[it.w[3]] || []).push(it);
});
// 长龙链路更长，放宽到词频 300，否则数字谷尾部会走不通
var chainPool = pool.filter(function (it) { return (it.f || 0) >= 300; });
var chStarts = {};
var chEnds = {};
chainPool.forEach(function (it) {
  (chStarts[it.w[0]] = chStarts[it.w[0]] || []).push(it);
  (chEnds[it.w[3]] = chEnds[it.w[3]] || []).push(it);
});
pool.forEach(function (it) {
  (starts[it.w[0]] = starts[it.w[0]] || []).push(it);
  (ends[it.w[3]] = ends[it.w[3]] || []).push(it);
  var py = it.p.split(" ");
  Array.prototype.forEach.call(it.w, function (ch, i) {
    var st = charStat[ch] = charStat[ch] || { n: 0, piny: {} };
    st.n++;
    if (py[i]) st.piny[py[i]] = true;
  });
});

function byFreq(a, b) { return (b.f || 0) - (a.f || 0); }

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var rand = mulberry32(20261126);

function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(rand() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function bridges(w, prev, next) {
  return w[0] === prev[3] && w[3] === next[0];
}

function xorSide(w, prev, next) {
  var a = w[0] === prev[3];
  var b = w[3] === next[0];
  return a !== b;
}

/* ---------- 补字题 ---------- */

function canFill(x) {
  for (var i = 1; i < 4; i++) {
    var py = x.p.split(" ")[i];
    var n = 0;
    for (var ch in charStat) {
      if (ch !== x.w[i] && charStat[ch].piny[py]) n++;
    }
    if (n < 2) return false;
  }
  return true;
}

function homophones(ch, py, limit) {
  var list = [];
  for (var c in charStat) {
    if (c !== ch && charStat[c].piny[py]) list.push({ c: c, n: charStat[c].n });
  }
  list.sort(function (a, b) { return b.n - a.n; });
  return list.slice(0, limit).map(function (x) { return x.c; });
}

function fillAlternates(word, blanks, tiles) {
  // 把字块填进空位，若拼出别的合法成语则说明题目有第二解
  var out = [];
  var used = {};
  function dfs(pos, cur) {
    if (pos === blanks.length) {
      var s = cur.join("");
      if (s !== word && wordSet.has(s) && out.indexOf(s) < 0) out.push(s);
      return;
    }
    for (var i = 0; i < tiles.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      cur[blanks[pos]] = tiles[i];
      dfs(pos + 1, cur);
      cur[blanks[pos]] = "";
      used[i] = false;
    }
  }
  dfs(0, word.split(""));
  return out;
}

function buildFill(x, lv) {
  var blankCount = lv <= 3 ? 1 : 2;
  var blanks;
  if (blankCount === 1) {
    blanks = [1 + Math.floor(rand() * 3)];
  } else {
    var pos = shuffle([1, 2, 3]).slice(0, 2).sort(function (a, b) { return a - b; });
    blanks = pos;
  }
  var right = blanks.map(function (i) { return x.w[i]; });

  for (var attempt = 0; attempt < 40; attempt++) {
    var distract = [];
    blanks.forEach(function (i) {
      var py = x.p.split(" ")[i];
      var hs = homophones(x.w[i], py, 10);
      if (hs.length) distract.push(hs[Math.floor(rand() * hs.length)]);
    });
    // 单空题补到 3 个干扰，双空题补到 2 个
    var need = blankCount === 1 ? 3 : 2;
    var guard = 0;
    while (distract.length < need && guard++ < 20) {
      var pick = pool[Math.floor(rand() * Math.min(1200, pool.length))];
      var ch = pick.w[Math.floor(rand() * 4)];
      if (right.indexOf(ch) < 0 && distract.indexOf(ch) < 0) distract.push(ch);
    }
    distract = distract.slice(0, need);
    var tiles = shuffle(right.concat(distract));
    if (!fillAlternates(x.w, blanks, tiles).length) {
      return {
        type: "fill", answer: x.w, blanks: blanks, tiles: tiles,
        meaning: x.m, pinyin: x.p, theme: x.t
      };
    }
  }
  // 兜底：有些成语自带异形（鼻青眼肿 / 鼻肿眼青），挖两空必然双解，降为挖一空
  var positions = [1, 2, 3, 0];
  for (var p = 0; p < positions.length; p++) {
    var bi = positions[p];
    var one = [x.w[bi]];
    var tiles1 = shuffle(one.concat(["〇", "丨", "丿"]));
    if (!fillAlternates(x.w, [bi], tiles1).length) {
      return {
        type: "fill", answer: x.w, blanks: [bi], tiles: tiles1,
        meaning: x.m, pinyin: x.p, theme: x.t
      };
    }
  }
  // 理论上走不到这里；真到了就换一个同主题成语
  return buildFill(core.filter(function (y) { return y.t === x.t && y.w !== x.w; })[0], lv);
}

/* ---------- 双向缺口题 ---------- */

function gapDecoys(x, prev, next, need) {
  var out = [];
  pool.forEach(function (d) {
    if (d.w === x.w || d.w === prev.w || d.w === next.w) return;
    if (xorSide(d.w, prev.w, next.w)) out.push(d);
  });
  out.sort(function (a, b) {
    var ca = a.t === x.t ? 1 : 0, cb = b.t === x.t ? 1 : 0;
    if (ca !== cb) return cb - ca;
    return (b.f || 0) - (a.f || 0);
  });
  // 优先常见词，再掺一点同主题的，避免四个选项都像生僻字
  var familiar = out.slice(0, 24);
  var chosen = shuffle(familiar).slice(0, need);
  if (chosen.length < need) {
    out.forEach(function (d) { if (chosen.length < need && chosen.indexOf(d) < 0) chosen.push(d); });
  }
  // 单边干扰不够时，补「两边都接不上」的常见词；仍然只有一个正确答案
  var guard = 0;
  while (chosen.length < need && guard++ < 40) {
    var d = pool[Math.floor(rand() * Math.min(900, pool.length))];
    if (d.w === x.w || d.w === prev.w || d.w === next.w) continue;
    if (bridges(d.w, prev.w, next.w)) continue;
    if (chosen.indexOf(d) < 0) chosen.push(d);
  }
  return chosen;
}

function pickGap(x, lv) {
  var P = (famEnds[x.w[0]] || []).filter(function (y) { return y.w !== x.w; }).sort(byFreq);
  var N = (famStarts[x.w[3]] || []).filter(function (y) { return y.w !== x.w; }).sort(byFreq);
  if (!P.length || !N.length) return null;
  for (var attempt = 0; attempt < 12; attempt++) {
    var prev = P[Math.floor(rand() * Math.min(6, P.length))];
    var next = N[Math.floor(rand() * Math.min(6, N.length))];
    if (!prev || !next || prev.w === next.w) continue;
    var need = lv <= 3 ? 2 : 3;
    var decoys = gapDecoys(x, prev, next, need);
    if (decoys.length < need) continue;
    var options = shuffle([x].concat(decoys.map(function (d) { return d; })));
    var good = options.filter(function (d) { return bridges(d.w, prev.w, next.w); });
    if (good.length !== 1 || good[0].w !== x.w) continue;
    return {
      type: "gap", prev: prev.w, next: next.w, answer: x.w,
      options: options.map(function (d) { return d.w; }),
      meaning: x.m, pinyin: x.p, theme: x.t
    };
  }
  return null;
}

/* ---------- 长龙题 ---------- */

function buildPath(start, len) {
  for (var attempt = 0; attempt < 120; attempt++) {
    var path = [start.w];
    var seen = {}; seen[start.w] = true;
    var cur = start.w;
    while (path.length < len) {
      var cands = (chStarts[cur[3]] || []).filter(function (y) { return !seen[y.w]; }).sort(byFreq).slice(0, 10);
      if (!cands.length) break;
      var pick = cands[Math.floor(rand() * cands.length)];
      path.push(pick.w); seen[pick.w] = true; cur = pick.w;
    }
    if (path.length >= len) return path;
  }
  return null;
}


// 指定的核心词走不通时，从常见起点另起一条真链，再把第二环作为答案。
// 这样长龙永远是真接龙，不会为了凑答案硬塞一个接不上的词。
var autoChainAnswers = {};
function pickChainAny(lv, used) {
  // 指定的核心词走不通时，从常见起点另起一条真链，再把第二环作为答案。
  // 答案避开核心池，避免和后续章节的主题答案撞车；成语册打开时会加载词库补齐释义。
  var seeds = familiar.slice(0, Math.min(500, familiar.length));
  for (var attempt = 0; attempt < 160; attempt++) {
    var seed = seeds[Math.floor(rand() * seeds.length)];
    var path = buildPath(seed, 4);
    if (!path) continue;
    var answer = path[1], prev = path[0], next = path[2];
    if (used[answer] || path.indexOf(prev, 1) >= 0) continue;
    if (coreSet.has(answer) || autoChainAnswers[answer]) continue;
    if (typeof globalAnswers !== "undefined" && globalAnswers[answer]) continue;
    var out = [];
    pool.forEach(function (d) {
      if (path.indexOf(d.w) >= 0) return;
      if (xorSide(d.w, prev, next)) out.push(d);
    });
    out.sort(byFreq);
    var decoys = shuffle(out.slice(0, 30)).slice(0, 3);
    if (decoys.length < 3) continue;
    var options = shuffle([answer].concat(decoys.map(function (d) { return d.w; })));
    var good = options.filter(function (w) { return bridges(w, prev, next); });
    if (good.length !== 1 || good[0] !== answer) continue;
    var info = null;
    pool.forEach(function (d) { if (d.w === answer) info = d; });
    if (!info) continue;
    autoChainAnswers[answer] = true;
    return {
      type: "chain", steps: path, blankIndex: 1, answer: answer,
      options: options, meaning: info.m, pinyin: info.p, theme: info.t
    };
  }
  return null;
}

function pickChain(x, lv) {
  // 四环起步：prev → 挖空 → 两环收尾。真实相接优先于长度，避免为了凑 6 环挑生僻词。
  var len = 4;
  var preds = (chEnds[x.w[0]] || []).filter(function (y) { return y.w !== x.w; }).sort(byFreq);
  if (!preds.length) return null;
  for (var attempt = 0; attempt < 12; attempt++) {
    var prev = preds[Math.floor(rand() * Math.min(6, preds.length))];
    var tail = buildPath(x, len - 1);
    if (!tail) { len--; if (len < 4) return null; continue; }
    var path = [prev.w].concat(tail);
    if (path.indexOf(prev.w, 1) >= 0) continue;
    prev = path[0];
    var bi = 1;
    var next = path[bi + 1], answer = path[bi];
    var out = [];
    pool.forEach(function (d) {
      if (path.indexOf(d.w) >= 0) return;
      if (xorSide(d.w, prev, next)) out.push(d);
    });
    out.sort(byFreq);
    var need = 3;
    var decoys = shuffle(out.slice(0, 30)).slice(0, need);
    var guard = 0;
    while (decoys.length < need && guard++ < 40) {
      var d = pool[Math.floor(rand() * Math.min(900, pool.length))];
      if (path.indexOf(d.w) >= 0 || decoys.indexOf(d) >= 0) continue;
      if (bridges(d.w, prev, next)) continue;
      decoys.push(d);
    }
    if (decoys.length < need) continue;
    var options = shuffle([answer].concat(decoys.map(function (d) { return d.w; })));
    var good = options.filter(function (w) { return bridges(w, prev, next); });
    if (good.length !== 1) continue;
    return {
      type: "chain", steps: path, blankIndex: bi, answer: answer,
      options: options, meaning: x.m, pinyin: x.p, theme: x.t
    };
  }
  return null;
}

/* ---------- 识义题 ---------- */

function meaningScore(x) {
  var s = 0;
  if (/形容|比喻|指|表示/.test(x.m)) s += 3;
  if (x.m.length >= 10 && x.m.length <= 34) s += 2;
  if (/旧指|原指|语出|典出|科举|朝廷|帝王/.test(x.m)) s -= 4;
  return s;
}

function buildMeaning(x) {
  var same = core.filter(function (y) { return y.t === x.t && y.w !== x.w; });
  same.sort(function (a, b) {
    return Math.abs(a.m.length - x.m.length) - Math.abs(b.m.length - x.m.length);
  });
  var picks = shuffle(same.slice(0, 18)).slice(0, 3);
  return {
    type: "meaning", meaning: x.m, answer: x.w,
    options: shuffle([x.w].concat(picks.map(function (p) { return p.w; }))),
    pinyin: x.p, theme: x.t
  };
}

/* ---------- 配额与装配 ---------- */

function canGap(x) {
  return !!((famEnds[x.w[0]] || []).filter(function (y) { return y.w !== x.w; }).length &&
    (famStarts[x.w[3]] || []).filter(function (y) { return y.w !== x.w; }).length);
}
function canChain(x) {
  if (!(chEnds[x.w[0]] || []).filter(function (y) { return y.w !== x.w; }).length) return false;
  return !!buildPath(x, 4);
}

function chainReady(x) {
  var preds = (ends[x.w[0]] || []).filter(function (y) { return y.w !== x.w; }).sort(byFreq);
  if (!preds.length) return false;
  for (var attempt = 0; attempt < 6; attempt++) {
    var prev = preds[Math.floor(rand() * Math.min(6, preds.length))];
    var tail = buildPath(x, 4);
    if (!tail) continue;
    var next = tail[1];
    var n = 0;
    for (var i = 0; i < pool.length; i++) {
      var d = pool[i];
      if (tail.indexOf(d.w) >= 0 || d.w === prev.w) continue;
      if (xorSide(d.w, prev.w, next)) n++;
    }
    if (n >= 3) return true;
  }
  return false;
}

function allocate(ch) {
  var list = core.filter(function (x) { return x.t === ch.id; }).sort(byFreq);
  var gapCand = list.filter(canGap);
  var gapNonFill = gapCand.filter(function (x) { return !canFill(x); });
  var fillCand = list.filter(canFill);
  var chainCand = list.filter(function (x) { return chainReady(x); });
  var used = {};

  function take(arr, n) {
    var out = [];
    for (var i = 0; i < arr.length && out.length < n; i++) {
      if (!used[arr[i].w]) { used[arr[i].w] = true; out.push(arr[i]); }
    }
    return out;
  }

  // 缺口题先吃「不会补字」的候选，把会补字的留给补字题
  var gaps = take(gapNonFill, 38);
  if (gaps.length < 38) gaps = gaps.concat(take(gapCand, 38 - gaps.length));
  var chains = take(chainCand, 4);
  var meanings = take(list.filter(function (x) { return meaningScore(x) > 0; }).sort(function (a, b) {
    return meaningScore(b) - meaningScore(a);
  }), 10);
  if (meanings.length < 10) meanings = meanings.concat(take(list, 10 - meanings.length));
  var fills = take(fillCand, 28);

  if (fills.length < 28) {
    // 极少数主题兜底：允许「补字 + 缺口」共用成语，但不允许同章重复答案
    var spare = list.filter(function (x) { return !used[x.w]; });
    fills = fills.concat(take(spare, 28 - fills.length));
  }

  if (gaps.length !== 38 || chains.length !== 4 || meanings.length !== 10 || fills.length !== 28) {
    throw new Error("章节 " + ch.name + " 配额不足: gap=" + gaps.length + " chain=" + chains.length +
      " meaning=" + meanings.length + " fill=" + fills.length);
  }

  // 按难度递增：高频、短释义在前
  [gaps, chains, meanings, fills].forEach(function (arr) {
    arr.sort(function (a, b) { return (b.f || 0) - (a.f || 0); });
  });

  return { gaps: gaps, chains: chains, meanings: meanings, fills: fills };
}

function levelTip(ch, n) {
  if (n === 10) return "长龙关：每一步都要接住上一句的尾巴，接满整条龙。";
  if (n <= 3) return "接龙只看一个地方：上一个成语的最后一个字，就是下一个成语的第一个字。";
  if (n <= 6) return "先看头，再看尾；两个都对，才算真的接上。";
  return "有的选项只接得住一边，别被骗了。";
}

function buildChapter(ch) {
  var alloc = allocate(ch);
  var usedAnswers = {};
  var levels = [];
  var gapList = alloc.gaps, fillList = alloc.fills, meaningList = alloc.meanings, chainList = alloc.chains;

  for (var n = 1; n <= 10; n++) {
    var qs = [];
    var isFinal = n === 10;

    function addFill() {
      var x = fillList.shift();
      var q = buildFill(x, n);
      qs.push(q); usedAnswers[x.w] = true;
    }
    function addGap() {
      var tries = 0, q = null;
      while (tries++ < 10 && gapList.length) {
        var x = gapList[0];
        q = pickGap(x, n);
        if (q) { gapList.shift(); usedAnswers[x.w] = true; break; }
        gapList.push(gapList.shift());
      }
      if (!q) throw new Error(ch.name + " 第 " + n + " 关缺口题生成失败");
      qs.push(q);
    }
    function addMeaning() {
      var x = meaningList.shift();
      qs.push(buildMeaning(x)); usedAnswers[x.w] = true;
    }
    function addChain() {
      var q = null, x = null;
      for (var k = 0; k < 10 && !q; k++) {
        x = chainList.shift();
        q = pickChain(x, n);
        if (!q) chainList.push(x);
      }
      if (!q) q = pickChainAny(n, usedAnswers);
      if (!q) throw new Error(ch.name + " 第 " + n + " 关长龙题生成失败：" + (x && x.w));
      qs.push(q); usedAnswers[q.answer] = true;
    }

    if (!isFinal) {
      addFill(); addGap(); addMeaning();
      addGap(); addFill();
      addGap(); addFill(); addGap();
    } else {
      addFill(); addGap(); addChain();
      addGap(); addChain(); addMeaning(); addChain(); addChain();
    }

    // 同关内答案不能重复
    var seen = {};
    qs.forEach(function (q) {
      if (seen[q.answer]) throw new Error(ch.name + " 第 " + n + " 关答案重复：" + q.answer);
      seen[q.answer] = true;
    });

    levels.push({
      id: ch.no + "-" + n, n: n, name: ch.levels[n - 1],
      tip: levelTip(ch, n), questions: qs
    });
  }

  if (Object.keys(usedAnswers).length !== 80) throw new Error(ch.name + " 答案数不是 80");
  return {
    no: ch.no, id: ch.id, name: ch.name, sub: ch.sub, color: ch.color,
    levels: levels
  };
}

/* ---------- 输出 ---------- */

var globalAnswers = {};
var manifest = [];
CHAPTERS.forEach(function (ch) {
  var data = buildChapter(ch);
  data.levels.forEach(function (lv) {
    lv.questions.forEach(function (q) {
      if (globalAnswers[q.answer]) throw new Error("全局答案重复：" + q.answer + " @ " + ch.name + " " + lv.id + " " + q.type + " prev=" + (q.prev||"") + " next=" + (q.next||""));
      globalAnswers[q.answer] = true;
    });
  });
  var varName = "IDIOM_LEVELS_CH" + (ch.no < 10 ? "0" + ch.no : ch.no);
  var js = "/* 成语接龙 · 第" + ch.no + "章 " + ch.name + "（自动生成，勿手改） */\n" +
    "window." + varName + " = " + JSON.stringify(data) + ";\n";
  fs.writeFileSync(path.join(ROOT, "data", "levels", "ch" + (ch.no < 10 ? "0" + ch.no : ch.no) + ".js"), js);
  manifest.push({ no: ch.no, id: ch.id, name: ch.name, sub: ch.sub, color: ch.color, varName: varName,
    file: "data/levels/ch" + (ch.no < 10 ? "0" + ch.no : ch.no) + ".js",
    levels: ch.levels });
});

fs.writeFileSync(path.join(ROOT, "data", "manifest.js"),
  "/* 成语接龙 · 章节清单（自动生成） */\nwindow.IDIOM_MANIFEST = " + JSON.stringify(manifest) + ";\n");

var counts = { fill: 0, gap: 0, meaning: 0, chain: 0 };
CHAPTERS.forEach(function (ch) {
  // 只为打印，重新读文件
  var no = ch.no < 10 ? "0" + ch.no : ch.no;
  var src = fs.readFileSync(path.join(ROOT, "data", "levels", "ch" + no + ".js"), "utf8");
  var data = JSON.parse(src.slice(src.indexOf("=") + 1).replace(/;\s*$/, ""));
  data.levels.forEach(function (lv) { lv.questions.forEach(function (q) { counts[q.type]++; }); });
});
console.log("关卡生成完成：100 关，800 题", counts);
console.log("全局唯一答案：", Object.keys(globalAnswers).length);

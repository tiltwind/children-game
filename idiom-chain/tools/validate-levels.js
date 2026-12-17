/**
 * 关卡独立校验（不信任生成器，全部重算）
 * 运行：node idiom-chain/tools/validate-levels.js
 */
"use strict";

var fs = require("fs");
var path = require("path");
var vm = require("vm");

var ROOT = path.resolve(__dirname, "..");
// 优先用构建期完整字段；仓库里没有 cache 时，退回已生成的 data/pool.js（只需要词面）
var pool = null;
try {
  pool = JSON.parse(fs.readFileSync(path.join(__dirname, "cache", "pool.json"), "utf8"));
} catch (e) {
  var sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "data", "pool.js"), "utf8"), sandbox);
  pool = (sandbox.window.IDIOM_POOL || []).map(function (a) { return { w: a[0] }; });
}
var wordSet = new Set(pool.map(function (x) { return x.w; }));
var errors = [];
var counts = { fill: 0, gap: 0, meaning: 0, chain: 0 };
var allAnswers = {};
var totalQ = 0;

var BAD = "死杀血尸妓娼嫖淫赌毒枪爆葬棺奸盗匪刑狱斩戮屠邪咒冥魂魄丧祸灾病癌疯癫傻蠢屁尿屎粪蛆鬼妖魔煞".split("");

function fail(msg) { errors.push(msg); }

function bridges(w, prev, next) {
  return typeof w === "string" && typeof prev === "string" && typeof next === "string" &&
    w[0] === prev[3] && w[3] === next[0];
}

function fillAlternates(word, blanks, tiles) {
  var out = [];
  var used = {};
  function dfs(pos, cur) {
    if (pos === blanks.length) {
      var s = cur.join("");
      if (s !== word && wordSet.has(s)) out.push(s);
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

function readChapter(file) {
  var src = fs.readFileSync(path.join(ROOT, file), "utf8");
  var sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  var key = Object.keys(sandbox.window)[0];
  return sandbox.window[key];
}

var manifestSrc = fs.readFileSync(path.join(ROOT, "data", "manifest.js"), "utf8");
var manifestBox = { window: {} };
vm.createContext(manifestBox);
vm.runInContext(manifestSrc, manifestBox);
var manifest = manifestBox.window.IDIOM_MANIFEST;

if (manifest.length !== 10) fail("章节数不是 10");

manifest.forEach(function (ch) {
  var data = readChapter(ch.file);
  if (data.name !== ch.name) fail("章节名不一致 " + ch.name);
  if (data.levels.length !== 10) fail(ch.name + " 关数不是 10");

  var chapterAnswers = {};
  data.levels.forEach(function (lv) {
    if (lv.questions.length !== 8) fail(lv.id + " 题数不是 8");
    var levelAnswers = {};
    lv.questions.forEach(function (q, qi) {
      totalQ++; counts[q.type]++;
      var tag = lv.id + " 第" + (qi + 1) + "题(" + q.type + ")";

      if (!q.answer || !wordSet.has(q.answer)) fail(tag + " 答案不在语料池：" + q.answer);
      if (q.answer && Array.prototype.some.call(q.answer, function (c) { return BAD.indexOf(c) >= 0; })) fail(tag + " 命中内容黑名单");
      if (!q.meaning || q.meaning.length < 5) fail(tag + " 释义过短");
      if (levelAnswers[q.answer]) fail(tag + " 关内答案重复：" + q.answer);
      levelAnswers[q.answer] = true;
      if (chapterAnswers[q.answer]) fail(tag + " 章内答案重复：" + q.answer);
      chapterAnswers[q.answer] = true;
      if (allAnswers[q.answer]) fail(tag + " 全局答案重复：" + q.answer);
      allAnswers[q.answer] = true;

      if (q.type === "fill") {
        if (q.blanks.length < 1 || q.blanks.length > 2) fail(tag + " 空位数异常");
        if (q.tiles.length !== 4) fail(tag + " 字块数量异常");
        var needChar = {};
        q.blanks.forEach(function (bi) { needChar[q.answer[bi]] = (needChar[q.answer[bi]] || 0) + 1; });
        Object.keys(needChar).forEach(function (ch) {
          var n = q.tiles.filter(function (t) { return t === ch; }).length;
          if (n < needChar[ch]) fail(tag + " 字块里缺少正确字：" + ch);
        });
        var alt = fillAlternates(q.answer, q.blanks, q.tiles);
        if (alt.length) fail(tag + " 可拼出第二解：" + alt.join("、"));
      } else if (q.type === "gap") {
        if (!wordSet.has(q.prev) || !wordSet.has(q.next)) fail(tag + " 前后成语不在池中");
        if (!bridges(q.answer, q.prev, q.next)) fail(tag + " 正确答案首尾接不上");
        if (!q.options || new Set(q.options).size !== q.options.length) fail(tag + " 选项重复");
        if (q.options.indexOf(q.answer) < 0) fail(tag + " 正确选项不在选项里");
        var good = q.options.filter(function (w) { return bridges(w, q.prev, q.next); });
        if (good.length !== 1) fail(tag + " 双向缺口解不唯一：" + good.join("、"));
      } else if (q.type === "chain") {
        if (!q.steps || q.steps.length < 4) fail(tag + " 长龙太短");
        for (var i = 0; i < q.steps.length - 1; i++) {
          if (!wordSet.has(q.steps[i])) fail(tag + " 龙身成语不在池中：" + q.steps[i]);
          if (!bridges(q.steps[i + 1], q.steps[i], q.steps[i + 1])) {
            // 下一环的首必须等于上一环的尾
            if (q.steps[i + 1][0] !== q.steps[i][3]) fail(tag + " 第" + (i + 1) + "环接不上");
          }
        }
        if (q.blankIndex < 1 || q.blankIndex > q.steps.length - 2) fail(tag + " 挖空位置异常");
        if (q.steps[q.blankIndex] !== q.answer) fail(tag + " 长龙答案与空位不符");
        if (q.options.indexOf(q.answer) < 0) fail(tag + " 长龙答案不在选项");
        var good2 = q.options.filter(function (w) { return bridges(w, q.steps[q.blankIndex - 1], q.steps[q.blankIndex + 1]); });
        if (good2.length !== 1) fail(tag + " 长龙解不唯一：" + good2.join("、"));
      } else if (q.type === "meaning") {
        if (!q.options || new Set(q.options).size !== 4) fail(tag + " 识义选项不是 4 个");
        if (q.options.indexOf(q.answer) < 0) fail(tag + " 识义答案不在选项");
        q.options.forEach(function (w) { if (!wordSet.has(w)) fail(tag + " 识义选项不在池中"); });
      } else {
        fail(tag + " 未知题型");
      }
    });
  });
});

if (totalQ !== 800) fail("总题数不是 800：" + totalQ);
if (Object.keys(allAnswers).length !== 800) fail("唯一答案不是 800：" + Object.keys(allAnswers).length);
if (counts.fill !== 280 || counts.gap !== 380 || counts.meaning !== 100 || counts.chain !== 40) {
  fail("题型配比异常：" + JSON.stringify(counts));
}

if (errors.length) {
  console.error("校验失败 " + errors.length + " 项：");
  errors.slice(0, 40).forEach(function (e) { console.error(" - " + e); });
  process.exit(1);
} else {
  console.log("✓ 100 关 / 800 题全部通过");
  console.log("✓ 题型：" + JSON.stringify(counts));
  console.log("✓ 全局唯一答案 800 条，无重复");
  console.log("✓ 补字题无第二解；缺口/长龙恰好 1 个选项首尾都接得上");
}

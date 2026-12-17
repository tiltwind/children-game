/* 星球吞噬 · 关卡静态校验（星域经营模式）
   只检查「表本身是否自洽」，不进浏览器：
     node planet-merge/tools/validate-levels.js
   退出码非 0 表示有硬错误，必须改表。
   检查项：节点在星域内、互不重叠、航道合法且连通、每家 AI 都有老家、
           玩家有起手星核、驻军不超上限、par / par2 关系合理。 */
"use strict";

var path = require("path");
var fs = require("fs");

var root = path.join(__dirname, "..");
var code = fs.readFileSync(path.join(root, "config.js"), "utf8");

/* 在 Node 里用假的 window 跑一遍 config.js，拿到同一份数据 */
var P = new Function("window", code + "\nreturn window.PLANET;")({});
var T = P.TUNE;
var LEVELS = P.LEVELS;

var errors = [];
var warns = [];
function err(msg) { errors.push(msg); }
function warn(msg) { warns.push(msg); }

/* ---------- 全局参数 ---------- */
if (T.eatRatio <= 1) err("eatRatio 必须大于 1，否则同质量就能互吞");
if (T.minMass < 1) err("minMass 过小");
if (T.fleetSpeed < 80) err("fleetSpeed 太小，舰队会慢到没法当战术手段");
if (T.fleetMin < 1) err("fleetMin 至少为 1");
if (!(T.atkEdge > 0 && T.atkEdge <= 1)) err("atkEdge 必须在 (0,1] 之间");
if (!(T.tideGain > 0 && T.tideGain < 0.5)) err("tideGain 建议在 (0,0.5) 之间");
if (T.tideMax < 0) err("tideMax 不能为负");
if (T.tideEvery < 20) warn("tideEvery 太短，星潮会来得太密");
if (T.nodeCap.length !== 4 || T.nodeRate.length !== 4) err("nodeCap / nodeRate 必须覆盖 Lv0~Lv3");
if (T.upgradeCost.length !== 3) err("upgradeCost 应该是 [Lv1→2, Lv2→3] 两档（首项占位）");
for (var lv = 1; lv <= 3; lv++) {
    if (T.nodeCap[lv] <= T.nodeCap[lv - 1]) err("nodeCap 必须随等级递增（Lv" + lv + "）");
    if (T.nodeRate[lv] <= T.nodeRate[lv - 1]) err("nodeRate 必须随等级递增（Lv" + lv + "）");
}
if (T.absorbRange < 120) warn("absorbRange 太小，本体回自家星核收兵会很麻烦");

/* ---------- 逐关 ---------- */
if (LEVELS.length !== 8) warn("当前不是 8 关（共 " + LEVELS.length + " 关）");

var prevNo = 0;
var seenNames = {};

function ownerIndex(v) {
    if (v === "me") return 0;
    if (typeof v === "string" && v.indexOf("ai") === 0) return parseInt(v.slice(2), 10) + 1;
    return -1;
}

LEVELS.forEach(function (lv, i) {
    var tag = "第 " + (lv.no || "?") + " 关「" + (lv.name || "无名") + "」";

    if (!lv.no) err(tag + " 缺少编号");
    if (lv.no !== i + 1) err(tag + " 编号不连续（应为 " + (i + 1) + "）");
    if (lv.no <= prevNo) err(tag + " 编号必须递增");
    prevNo = lv.no || prevNo;
    if (!lv.name) err(tag + " 缺少名字");
    if (seenNames[lv.name]) err(tag + " 名字与前面重复");
    seenNames[lv.name] = true;
    if (!lv.sub) err(tag + " 缺少副标题 sub");
    if (!lv.tip) warn(tag + " 没有教学提示 tip");

    if (!(lv.par2 < lv.par)) err(tag + " 必须 par2 < par（三星更快）");
    if (lv.par2 < 20) warn(tag + " 三星目标只有 " + lv.par2 + " 秒，可能过于苛刻");
    if (lv.playerMass && lv.playerMass < T.minMass) err(tag + " playerMass 低于 minMass");

    var ns = lv.nodes || [];
    if (ns.length < 3) err(tag + " 星核少于 3 颗，经营不起来");

    /* 星核：位置、重叠、归属、驻军 */
    var xs = [], ys = [];
    ns.forEach(function (n, k) {
        var r = T.nodeRadius + ((n.level || 1) - 1) * 5;
        if (n.x < r || n.x > T.worldW - r) err(tag + " 第 " + (k + 1) + " 颗星核越出星域（x=" + n.x + "）");
        if (n.y < r || n.y > T.worldH - r) err(tag + " 第 " + (k + 1) + " 颗星核越出星域（y=" + n.y + "）");
        xs.push(n.x); ys.push(n.y);

        var cap = T.nodeCap[Math.min(3, n.level || 1)];
        if (n.garrison > cap) err(tag + " 第 " + (k + 1) + " 颗星核驻军 " + n.garrison + " 超过上限 " + cap);
        if (n.garrison < 0) err(tag + " 第 " + (k + 1) + " 颗星核驻军为负");
        if (n.owner === null && n.garrison < 4) warn(tag + " 第 " + (k + 1) + " 颗无主星核几乎没兵，随手就拿下了");

        for (var j = 0; j < k; j++) {
            var d = Math.hypot(n.x - ns[j].x, n.y - ns[j].y);
            var rr = T.nodeRadius + ((ns[j].level || 1) - 1) * 5;
            if (d < r + rr + 90) {
                err(tag + " 星核 " + (j + 1) + " 与 " + (k + 1) + " 太近（" + d.toFixed(0) +
                    "px），航道会糊在一起");
            }
        }
    });

    /* 星域利用率：太挤或太空都要提醒 */
    var spanX = Math.max.apply(null, xs) - Math.min.apply(null, xs);
    var spanY = Math.max.apply(null, ys) - Math.min.apply(null, ys);
    if (spanX > T.worldW * 0.8 || spanY > T.worldH * 0.8) {
        warn(tag + " 星核横跨 " + spanX.toFixed(0) + "×" + spanY.toFixed(0) + "px，跑图时间可能偏长");
    }

    /* 航道：下标合法、不自连、不重复、整体连通 */
    var links = lv.links || [];
    if (!links.length) err(tag + " 没有任何航道，舰队无处可去");
    var adj = ns.map(function () { return []; });
    var seen = {};
    links.forEach(function (l) {
        if (!Array.isArray(l) || l.length !== 2) { err(tag + " 航道格式应为 [a,b]"); return; }
        var a = l[0], b = l[1];
        if (a === b) err(tag + " 星核 " + a + " 自己连自己");
        if (!(a >= 0 && a < ns.length) || !(b >= 0 && b < ns.length)) {
            err(tag + " 航道 [" + a + "," + b + "] 下标越界（共 " + ns.length + " 颗）");
            return;
        }
        var key = Math.min(a, b) + "-" + Math.max(a, b);
        if (seen[key]) warn(tag + " 航道 [" + a + "," + b + "] 重复定义");
        seen[key] = true;
        adj[a].push(b);
        adj[b].push(a);
    });

    /* 连通性：所有星核必须能互相到达，否则永远打不完 */
    var mark = ns.map(function () { return false; });
    var stack = [0];
    mark[0] = true;
    while (stack.length) {
        var cur = stack.pop();
        adj[cur].forEach(function (nx) {
            if (!mark[nx]) { mark[nx] = true; stack.push(nx); }
        });
    }
    var isolated = [];
    mark.forEach(function (m, k) { if (!m) isolated.push(k + 1); });
    if (isolated.length) err(tag + " 这些星核与主网不连通：" + isolated.join("、"));

    /* 归属：玩家要有老家，每家 AI 都要有出生星核 */
    var owners = {};
    ns.forEach(function (n) { owners[n.owner === null ? "-" : n.owner] = true; });
    if (!owners["me"]) err(tag + " 玩家没有起手星核");
    var ais = lv.ais || [];
    if (ais.length > 3) err(tag + " 一关最多 3 个 AI（配色只到第 4 方）");
    ais.forEach(function (a, k) {
        var key = "ai" + k;
        if (!owners[key]) err(tag + " AI「" + (a.name || key) + "」没有出生星核");
        if (!a.mass || a.mass < 20) err(tag + " AI「" + (a.name || key) + "」起始质量过小");
        if (!(a.skill >= 0 && a.skill <= 1)) err(tag + " AI「" + (a.name || key) + "」skill 应在 0~1");
        if (!a.color) err(tag + " AI「" + (a.name || key) + "」缺少配色");
    });

    /* 缩圈参数（只有终局关用） */
    if (lv.shrink) {
        var sh = lv.shrink;
        if (!(sh.from > sh.min)) err(tag + " shrink.from 必须大于 shrink.min");
        if (sh.min < 300) warn(tag + " 缩圈半径太小（" + sh.min + "），最后会挤成一个点");
        if (sh.speed < 0) err(tag + " shrink.speed 不能为负");
    }
});

/* ---------- 输出 ---------- */
if (warns.length) {
    console.log("提醒（不影响运行）：");
    warns.forEach(function (w) { console.log("  · " + w); });
    console.log("");
}

if (errors.length) {
    console.log("发现 " + errors.length + " 个硬错误：");
    errors.forEach(function (e) { console.log("  ✕ " + e); });
    process.exit(1);
}

console.log("✓ " + LEVELS.length + " 关星域经营表校验通过（星核 / 航道 / 归属 / 上限 / 目标时间）");
/* 星球吞噬 · 星域经营离线模拟
   只跑「星核 + 驻军 + 舰队 + 核心」这套经营骨架，不跑画面与物理：
     node planet-merge/tools/simulate.js            八关各跑 20 局
     node planet-merge/tools/simulate.js 8          只跑第 8 关
     node planet-merge/tools/simulate.js 8 60       第 8 关跑 60 局
   输出每关胜率与用时中位数，用来校准 par / par2，并检查某一关是不是必输。
   退出码 1 = 有硬问题（某关胜率为 0，或大量超时）。

   说明：模拟里的玩家策略是「稳健运营」——先培育，够兵才投送，本体用来
   补刀弱星核。真人可以更激进，所以这里的胜率偏保守，当作下限参考。 */
"use strict";

var path = require("path");
var fs = require("fs");

var root = path.join(__dirname, "..");
var code = fs.readFileSync(path.join(root, "config.js"), "utf8");
var P = new Function("window", code + "\nreturn window.PLANET;")({});
var T = P.TUNE;
var LEVELS = P.LEVELS;

var DT = 1 / 20;          // 20Hz 逻辑步长
var CAP = T.nodeCap;
var RATE = T.nodeRate;
var UP = T.upgradeCost;

function clone(lv) {
    var nodes = lv.nodes.map(function (d, i) {
        var owner = d.owner === "me" ? 0 :
            (typeof d.owner === "string" && d.owner.indexOf("ai") === 0 ? parseInt(d.owner.slice(2), 10) + 1 : -1);
        return { id: i, x: d.x, y: d.y, owner: owner, garrison: d.garrison, level: d.level || 1, links: [] };
    });
    (lv.links || []).forEach(function (l) {
        nodes[l[0]].links.push(l[1]);
        nodes[l[1]].links.push(l[0]);
    });
    return nodes;
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function createState(lv) {
    var nodes = clone(lv);
    var st = {
        nodes: nodes,
        fleets: [],
        t: 0,
        over: null,          // "win" | "lose"
        body: { mass: lv.playerMass || 36, at: 0, travel: null, owner: 0, dead: 0 },
        tideScale: 1, tideT: 0, tideN: 0,
        ais: lv.ais || [],
        cores: [],
        cool: [0, 0, 0, 0]
    };
    return st;
}

function send(st, from, to, mass, owner, force) {
    to = typeof to === "object" ? to : st.nodes[to];
    from = typeof from === "object" ? from : st.nodes[from];
    if (!from || !to) return false;
    mass = Math.floor(mass);
    if (mass < T.fleetMin || from.garrison < mass) return false;
    /* 打下来必须留得下人手，否则抢来抢去只是抖动 */
    if (!force && mass < to.garrison * T.atkEdge + 10) return false;
    from.garrison -= mass;
    var d = dist(from, to);
    st.fleets.push({ owner: owner, mass: mass, from: from.id, to: to.id, t: 0, dur: Math.max(0.55, d / T.fleetSpeed) });
    return true;
}

function capOf(n, st) { return Math.round(CAP[n.level] * st.tideScale); }

function capture(n, owner, leftover) {
    n.owner = owner;
    n.garrison = Math.max(0, leftover || 0);
}

/* ---------- AI：与 game.js 的 aiStrategy 同一套优先级 ---------- */
function aiThink(st, faction, skill) {
    var own = st.nodes.filter(function (n) { return n.owner === faction; });
    if (!own.length) return;

    /* ① 打相邻最划算的 */
    var best = null, bestScore = -1e9;
    own.forEach(function (s) {
        s.links.forEach(function (id) {
            var t = st.nodes[id];
            if (t.owner === faction) return;
            var need = Math.max(4, t.garrison + 2);
            if (s.garrison / need < 1.05) return;
            var score = (s.garrison / need) * (t.owner < 0 ? 1.15 : 1.4) + t.level * 0.15;
            if (score > bestScore) { bestScore = score; best = [s, t]; }
        });
    });
    if (best) {
        send(st, best[0], best[1], best[0].garrison * T.aiSendRatio * (0.8 + skill * 0.8), faction);
        return;
    }

    /* ② 培育 */
    for (var i = 0; i < own.length; i++) {
        var n = own[i];
        var cost = n.level < UP.length ? UP[n.level] : null;
        if (cost !== null && n.garrison >= cost * 1.05) {
            n.garrison -= cost;
            n.level += 1;
            return;
        }
    }

    /* ③ 富余驻军往前线推 */
    own.forEach(function (n) {
        if (n.garrison <= capOf(n, st) * 0.85) return;
        var target = null, weakest = 1e9;
        n.links.forEach(function (id) {
            var t = st.nodes[id];
            if (t.owner !== faction) return;
            if (t.garrison < weakest) { weakest = t.garrison; target = t; }
        });
        if (target) send(st, n, target, n.garrison * 0.35, faction);
    });
}

/* ---------- 玩家：稳健运营 + 本体补刀 ---------- */
function playerThink(st) {
    var own = st.nodes.filter(function (n) { return n.owner === 0; });
    if (!own.length) return;

    /* 培育：产能是复利，等级低且攒够了就升 */
    var bestUp = null, bestUpScore = -1e9;
    own.forEach(function (n) {
        var cost = n.level < UP.length ? UP[n.level] : null;
        if (cost === null || n.garrison < cost) return;
        var score = n.garrison - cost + (3 - n.level) * 10;
        if (score > bestUpScore) { bestUpScore = score; bestUp = n; }
    });
    if (bestUp && bestUpScore > 6) {
        bestUp.garrison -= UP[bestUp.level];
        bestUp.level += 1;
        return;
    }

    /* 投送：多路合围——单点打不动就几颗星核一起上（这是本作的核心战术） */
    var best = null, bestScore = -1e9;
    st.nodes.forEach(function (tgt) {
        if (tgt.owner === 0) return;
        var srcs = [], sum = 0;
        /* 出兵前先看家门口有没有敌人：贴脸的星核至少要留 45% 守家 */
        var danger = tgt.links.some(function (id) { return st.nodes[id].owner > 0; });
        tgt.links.forEach(function (id) {
            var s = st.nodes[id];
            if (s.owner !== 0) return;
            var sendable = danger ? s.garrison * 0.55 : s.garrison * 0.85;
            if (sendable < T.fleetMin) return;
            srcs.push({ node: s, mass: Math.floor(sendable) });
            sum += Math.floor(sendable);
        });
        if (sum < tgt.garrison * T.atkEdge + 12) return;
        if (srcs.length === 0) return;
        var score = (sum - tgt.garrison) * 0.6 - tgt.garrison * (tgt.owner < 0 ? 0.2 : 0.5) + tgt.level * 6;
        if (score > bestScore) { bestScore = score; best = { srcs: srcs, tgt: tgt, sum: sum }; }
    });
    if (best) {
        best.srcs.forEach(function (s) {
            send(st, s.node, best.tgt, s.mass, 0, true);
        });
    }
}

function step(st) {
    st.t += DT;

    /* 星潮：定期抬升上限，打破「都卡在上限」的僵局 */
    if (st.tideN < T.tideMax) {
        st.tideT += DT;
        if (st.tideT >= T.tideEvery) {
            st.tideT -= T.tideEvery;
            st.tideN += 1;
            st.tideScale *= 1 + T.tideGain;
        }
    }

    /* 产出 */
    st.nodes.forEach(function (n) {
        if (n.owner < 0) return;
        n.garrison = Math.min(capOf(n, st), n.garrison + RATE[n.level] * DT);
    });

    /* 舰队 */
    for (var i = st.fleets.length - 1; i >= 0; i--) {
        var f = st.fleets[i];
        f.t += DT;
        if (f.t < f.dur) continue;
        var n = st.nodes[f.to];
        var def = n.garrison * T.atkEdge;
        if (n.owner === f.owner) {
            n.garrison = Math.min(capOf(n, st), n.garrison + f.mass);
        } else if (f.mass >= def) {
            capture(n, f.owner, f.mass - def);
        } else {
            n.garrison = Math.max(0, n.garrison - f.mass * T.fleetWear);
        }
        st.fleets.splice(i, 1);
    }

    /* 决策节奏：0 号是玩家，1..3 是 AI */
    for (var f2 = 0; f2 < 4; f2++) {
        st.cool[f2] -= DT;
        if (st.cool[f2] > 0) continue;
        var sk = f2 > 0 && st.ais[f2 - 1] ? (st.ais[f2 - 1].skill || 0.3) : 0;
        st.cool[f2] = T.aiThink * (1.4 - sk * 1.2);
        if (f2 === 0) playerThink(st);
        else if (st.nodes.some(function (n) { return n.owner === f2; })) aiThink(st, f2, sk);
    }

    /* 胜负：玩家占满全部星核，或玩家一颗都没有了 */
    var mine = 0;
    st.nodes.forEach(function (n) { if (n.owner === 0) mine++; });
    if (mine === st.nodes.length) st.over = "win";
    else if (mine === 0) st.over = "lose";
}

function run(lv, maxSec) {
    var st = createState(lv);
    while (!st.over && st.t < maxSec) step(st);
    if (process.env.PM_VERBOSE) {
        console.log("  [" + lv.no + "] " + (st.over || "timeout") + " t=" + st.t.toFixed(0) +

            " nodes=" + st.nodes.map(function (n) {
                return n.owner + ":" + Math.round(n.garrison) + "/" + n.level;
            }).join(" "));
    }
    return { over: st.over || "timeout", t: st.t };
}

function median(arr) {
    if (!arr.length) return 0;
    var a = arr.slice().sort(function (x, y) { return x - y; });
    return a[Math.floor(a.length / 2)];
}

function main() {
    var only = process.argv[2] ? parseInt(process.argv[2], 10) : 0;
    var runs = process.argv[3] ? parseInt(process.argv[3], 10) : 20;
    var list = only ? LEVELS.filter(function (l) { return l.no === only; }) : LEVELS;
    var bad = 0;

    console.log("星球吞噬 · 星域经营模拟（玩家=稳健运营，每关 " + runs + " 局）\n");
    console.log("关卡            胜率   用时中位   2★/3★目标   备注");

    list.forEach(function (lv) {
        var wins = 0, times = [], timeouts = 0;
        for (var i = 0; i < runs; i++) {
            var r = run(lv, 600);
            if (r.over === "win") { wins++; times.push(r.t); }
            if (r.over === "timeout") timeouts++;
        }
        var rate = Math.round(wins / runs * 100);
        var med = median(times);
        var flag = [];
        if (rate === 0) { flag.push("必输 · 数值要重调"); bad++; }
        else if (rate < 55) flag.push("偏难");
        else if (rate > 97) flag.push("偏简单");
        if (timeouts) { flag.push(timeouts + " 局超时"); bad++; }
        if (med && lv.par2 && med > lv.par2 * 1.25) flag.push("三星偏紧");
        console.log(
            ("0" + lv.no + " " + lv.name).padEnd(12) +
            (rate + "%").padStart(6) +
            (med ? med.toFixed(0) + "s" : "—").padStart(10) +
            ("   " + lv.par + " / " + lv.par2).padStart(14) +
            "   " + flag.join(" · ")
        );
    });

    console.log("\n判读：胜率 0 必须改数值；<55% 说明开局给得太紧；>97% 可以再加压力。");
    process.exit(bad ? 1 : 0);
}

main();
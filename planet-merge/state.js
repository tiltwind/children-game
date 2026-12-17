/* 星球吞噬 · 运行状态、存档与共享计算 */
(function (global) {
    "use strict";

    var app = global.PLANET;
    var State = app.State = {};
    var clamp = app.Util.clamp;

    var T = app.TUNE;
    var LEVELS = app.LEVELS;
    var TAU = Math.PI * 2;

    var STORE_KEY = "shutu.planet-merge.v1";
    var W = T.viewW;
    var H = T.viewH;

    var els = {};
    State.mode = "menu";            // menu | play | pause | ending | over
    State.world = null;
    State.level = null;
    State.levelIndex = 0;
    var cam = { x: 0, y: 0, z: 1 };
    State.shake = 0;
    State.elapsed = 0;
    State.last = 0;
    State.combo = 0;
    State.comboT = 0;
    State.comboShown = 0;
    State.hintClock = 0;
    State.rankCache = "";
    State.mathCacheA = "";
    State.mathCacheB = "";
    State.toastTimer = 0;
    State.resultTimer = 0;
    State.locked = false;            // 门禁
    State.breakPaused = false;       // 强制休息
    State.gate = null;
    State.stats = { absorbed: 0, eaten: 0, absorbMass: 0, sent: 0, sentMass: 0, up: 0 };
    var save = loadSave();
    var debug = /[?&]debug=1/.test(location.search);
    var selQuery = (location.search.match(/[?&]sel=(\d+)/) || [])[1];   /* 验收用：预选星核 */
    var AUTO = /[?&]auto=1/.test(location.search);   // 开发用：自动试玩，配合 ?level=N 跑数值
    if (debug) {
        /* ?debug=1 时把脚本错误也写进标题，方便无头验收定位 */
        global.addEventListener("error", function (e) {
            document.title = "ERR " + (e.message || "?") + " @" + (e.lineno || 0);
        });
    }

    var input = {
        pointer: false,     // 指针是否在画布内（鼠标按住离开也算）
        touch: false,       // 当前是触屏按住拖动
        sx: 0,
        sy: 0,
        keys: {},
        dirX: 0,
        dirY: 0
    };

    /* ================= 存档 ================= */

    function loadSave() {
        var def = { v: 1, stars: {}, unlocked: 1, sfx: true, music: true, math: true };
        try {
            var raw = global.localStorage.getItem(STORE_KEY);
            if (!raw) return def;
            var o = JSON.parse(raw);
            return {
                v: 1,
                stars: o.stars || {},
                unlocked: clamp(o.unlocked || 1, 1, LEVELS.length),
                sfx: o.sfx !== false,
                music: o.music !== false,
                math: o.math !== false
            };
        } catch (e) {
            return def;
        }
    }

    function persist() {
        try {
            global.localStorage.setItem(STORE_KEY, JSON.stringify(save));
        } catch (e) { /* 隐私模式：只保留内存态 */ }
    }

    function getPlayer() {
        return State.world ? State.world.planets[0] : null;
    }

    function aliveAIs() {
        var n = 0;
        State.world.planets.forEach(function (p) { if (!p.isPlayer && p.alive) n++; });
        return n;
    }

    function nodeRadius(lv) { return global.PLANET.nodeRadius(lv); }

    function factionColor(owner) {
        return owner < 0 ? "#8b8177" : global.PLANET.FACTION[owner];
    }

    function nodeCapOf(n) {
        return Math.round(T.nodeCap[Math.min(3, n.level)] * (State.world && State.world.tideScale ? State.world.tideScale : 1));
    }

    State.save = save;
    State.els = els;
    State.W = W;
    State.H = H;
    State.input = input;
    State.getPlayer = getPlayer;
    State.cam = cam;
    State.persist = persist;
    State.debug = debug;
    State.TAU = TAU;
    State.selQuery = selQuery;
    State.aliveAIs = aliveAIs;
    State.AUTO = AUTO;
    State.nodeRadius = nodeRadius;
    State.factionColor = factionColor;
    State.nodeCapOf = nodeCapOf;
})(window);

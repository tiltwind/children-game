/* 星球吞噬 · 主逻辑
   世界状态、玩家与 AI、吞噬判定、渲染、关卡流程、共享模块接入都在这一个文件里。
   约定：render 只读状态；world 是唯一权威状态源。 */
(function (global) {
    "use strict";

    var T = global.PLANET.TUNE;
    var MATH = global.PLANET.MATH;
    var LEVELS = global.PLANET.LEVELS;
    var Audio = global.PLANET.Audio;
    var radiusOf = global.PLANET.radiusOf;
    var speedOf = global.PLANET.speedOf;
    var TAU = Math.PI * 2;

    var STORE_KEY = "shutu.planet-merge.v1";
    var W = T.viewW;
    var H = T.viewH;

    var canvas, ctx, dpr = 1;
    var els = {};
    var state = "menu";            // menu | play | pause | ending | over
    var world = null;
    var level = null;
    var levelIndex = 0;
    var cam = { x: 0, y: 0, z: 1 };
    var shake = 0;
    var elapsed = 0;
    var last = 0;
    var combo = 0;
    var comboT = 0;
    var comboShown = 0;
    var hintClock = 0;
    var rankCache = "";
    var mathCacheA = "";
    var mathCacheB = "";
    var toastTimer = 0;
    var resultTimer = 0;
    var locked = false;            // 门禁
    var breakPaused = false;       // 强制休息
    var gate = null;
    var stats = { absorbed: 0, eaten: 0, absorbMass: 0, sent: 0, sentMass: 0, up: 0 };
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

    /* ================= 工具 ================= */

    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

    function dist(ax, ay, bx, by) {
        var dx = ax - bx, dy = ay - by;
        return Math.sqrt(dx * dx + dy * dy);
    }

    function hexToRgb(hex) {
        var h = hex.replace("#", "");
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        var n = parseInt(h, 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    function rgba(c, a) {
        return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
    }

    /* 与白 / 黑混合，用于球体的受光面与背光面 */
    function mix(c, target, t) {
        var r = Math.round(c.r + (target.r - c.r) * t);
        var g = Math.round(c.g + (target.g - c.g) * t);
        var b = Math.round(c.b + (target.b - c.b) * t);
        return "rgb(" + r + "," + g + "," + b + ")";
    }

    var WHITE = { r: 255, g: 255, b: 255 };
    var BLACK = { r: 8, g: 5, b: 4 };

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

    /* ================= 初始化 ================= */

    function init() {
        canvas = document.getElementById("game");
        ctx = canvas.getContext("2d");
        cacheEls();
        resizeCanvas();
        bindEvents();
        buildLevelGrid();
        setupGate();
        Audio.setSfx(save.sfx);
        Audio.setMusic(save.music);
        syncAudioButtons();
        updateMenuMeta();

        var m = /[?&]level=(\d+)/.exec(location.search);
        if (m) {
            var n = clamp(parseInt(m[1], 10), 1, LEVELS.length);
            startLevel(n - 1);
        } else {
            showMenu();
        }
        requestAnimationFrame(loop);
    }

    function cacheEls() {
        ["hud", "hudMass", "massFill", "hudGoal", "hudLevel", "hudSub",
            "rankBox", "comboBar", "toastBar", "hintBar", "pulseBtn", "pulseRing",
            "sfxBtn", "musicBtn", "pauseBtn", "menuOv", "levelGrid", "starTotal",
            "clearNote", "resultOv", "resultKicker", "resultTitle", "resultSub",
            "resStars", "resStats", "nextBtn", "retryBtn", "levelsBtn",
            "pauseOv", "resumeBtn", "restartBtn", "pauseLevelsBtn", "boundaryWarn",
            "mathBtn", "nodePanel", "npTitle", "npStat", "npUp", "npUpCost", "npSend", "npRatio",
            "npClose", "npTip", "npMath", "npMathA", "npMathB", "resMath"
        ].forEach(function (id) {
            els[id] = document.getElementById(id);
        });
    }

    function resizeCanvas() {
        dpr = Math.min(global.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /* ================= 输入 ================= */

    function bindEvents() {
        global.addEventListener("resize", resizeCanvas);

        /* 指针只记位置，真正的方向在 updatePlayer 里按「玩家 → 指针」算 */
        function trackPointer(e) {
            var r = canvas.getBoundingClientRect();
            input.sx = (e.clientX - r.left) / r.width * W;
            input.sy = (e.clientY - r.top) / r.height * H;
        }
        /* 鼠标位置在窗口层监听：画布上方压着 HUD，只挂 canvas 的话
           指针一划过顶栏就会触发 pointerleave，推进被莫名中断 */
        global.addEventListener("pointermove", function (e) {
            if (e.pointerType === "touch" && !input.touch) return;
            var r = canvas.getBoundingClientRect();
            var inside = e.clientX >= r.left && e.clientX <= r.right &&
                         e.clientY >= r.top && e.clientY <= r.bottom;
            if (!inside) {
                if (e.pointerType !== "touch") input.pointer = false;
                return;
            }
            trackPointer(e);
            input.pointer = true;
        });
        canvas.addEventListener("pointerdown", function (e) {
            Audio.resume();
            trackPointer(e);
            input.pointer = true;
            /* 触屏必须按住才推进：松手就滑行停下 */
            input.touch = e.pointerType === "touch";
            if (input.touch && canvas.setPointerCapture) {
                try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 老浏览器忽略 */ }
            }
        });
        function endPointer(e) {
            if (e && e.pointerType === "touch") {
                input.touch = false;
                input.pointer = false;
            }
        }
        canvas.addEventListener("pointerup", endPointer);
        canvas.addEventListener("pointercancel", endPointer);
        canvas.addEventListener("pointerleave", function () {
            input.pointer = false;
            input.touch = false;
        });

        global.addEventListener("keydown", function (e) {
            var k = e.key;
            if (k === " " || k === "Spacebar") {
                e.preventDefault();
                if (state === "play") usePulse(getPlayer());
                return;
            }
            if (k === "p" || k === "P" || k === "Escape") {
                if (state === "play") pauseGame();
                else if (state === "pause") resumeGame();
                return;
            }
            if (k === "m" || k === "M") { toggleSfx(); return; }
            if ((k === "e" || k === "E") && state === "play") {
                var sn = world && world.selected !== null ? world.nodes[world.selected] : null;
                if (sn && sn.owner === 0) upgradeNode(sn, 0);
                return;
            }
            if ((k === "q" || k === "Q") && state === "play") {
                cycleRatio();
                return;
            }
            input.keys[k] = true;
            if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown") e.preventDefault();
        });
        global.addEventListener("keyup", function (e) {
            input.keys[e.key] = false;
            input.keys[e.key.toLowerCase()] = false;
        });
        global.addEventListener("blur", function () {
            input.keys = {};
        });

        /* 点星核：第一次选中，进入投送模式后点相邻星核就出兵 */
        function handleTap(e) {
            if (state !== "play") return;
            var r = canvas.getBoundingClientRect();
            var sx = (e.clientX - r.left) / r.width * W;
            var sy = (e.clientY - r.top) / r.height * H;
            var wx = cam.x + (sx - W / 2) / cam.z;
            var wy = cam.y + (sy - H / 2) / cam.z;
            var n = nodeAt(wx, wy, 30);
            if (!n) {
                world.selected = null;
                world.sendMode = false;
                return;
            }
            if (world.sendMode && world.selected !== null) {
                var from = world.nodes[world.selected];
                if (from && from.owner === 0 && from.id !== n.id && from.links.indexOf(n.id) >= 0) {
                    doSend(from, n);
                    world.sendMode = false;
                    return;
                }
                toast("只能打相邻的星核 · 或点「取消」", 1500);
                return;
            }
            world.selected = (world.selected === n.id) ? null : n.id;
            world.sendMode = false;
            Audio.play("click");
        }

        var tapX = 0, tapY = 0, tapT = 0;
        canvas.addEventListener("pointerdown", function (e) {
            tapX = e.clientX; tapY = e.clientY; tapT = Date.now();
        });
        canvas.addEventListener("pointerup", function (e) {
            if (Date.now() - tapT > 600) return;
            if (Math.abs(e.clientX - tapX) > 12 || Math.abs(e.clientY - tapY) > 12) return;
            handleTap(e);
        });

        if (els.npUp) els.npUp.addEventListener("click", function () {
            var n = world && world.selected !== null ? world.nodes[world.selected] : null;
            if (n && n.owner === 0) upgradeNode(n, 0);
        });
        if (els.npSend) els.npSend.addEventListener("click", function () {
            var n = world && world.selected !== null ? world.nodes[world.selected] : null;
            if (!n || n.owner !== 0) return;
            world.sendMode = !world.sendMode;
            if (world.sendMode) toast("点相邻星核决定投送目标", 1600);
            Audio.play("click");
        });
        if (els.npClose) els.npClose.addEventListener("click", function () {
            if (world) { world.selected = null; world.sendMode = false; }
        });

        els.pulseBtn.addEventListener("click", function () {
            Audio.resume();
            if (state === "play") usePulse(getPlayer());
        });
        els.mathBtn.addEventListener("click", function () {
            save.math = !save.math;
            syncAudioButtons();
            persist();
            toast(save.math ? "数学提示：开 · 看算式算给你听" : "数学提示：关", 1400);
        });
        els.sfxBtn.addEventListener("click", toggleSfx);
        els.musicBtn.addEventListener("click", function () {
            save.music = !save.music;
            Audio.setMusic(save.music);
            syncAudioButtons();
            persist();
        });
        els.pauseBtn.addEventListener("click", function () {
            if (state === "play") pauseGame();
        });
        els.resumeBtn.addEventListener("click", resumeGame);
        els.restartBtn.addEventListener("click", function () { startLevel(levelIndex); });
        els.pauseLevelsBtn.addEventListener("click", showMenu);
        els.retryBtn.addEventListener("click", function () { startLevel(levelIndex); });
        els.levelsBtn.addEventListener("click", showMenu);
        els.nextBtn.addEventListener("click", function () {
            if (levelIndex + 1 < LEVELS.length) startLevel(levelIndex + 1);
            else showMenu();
        });

        document.addEventListener("playclock:breakstart", function () {
            breakPaused = true;
        });
        document.addEventListener("playclock:breakend", function () {
            breakPaused = false;
            last = performance.now();
        });
    }

    function toggleSfx() {
        save.sfx = !save.sfx;
        Audio.setSfx(save.sfx);
        if (save.sfx) Audio.play("click");
        syncAudioButtons();
        persist();
    }

    function syncAudioButtons() {
        els.sfxBtn.textContent = save.sfx ? "🔊" : "🔇";
        els.sfxBtn.classList.toggle("is-off", !save.sfx);
        els.musicBtn.classList.toggle("is-off", !save.music);
        els.mathBtn.classList.toggle("is-off", !save.math);
    }

    /* ================= 门禁 ================= */

    function setupGate() {
        if (!global.Gate) return;
        gate = global.Gate.create({
            everyMinutes: 5,
            challenges: ["quick-math", "poem"],
            kicker: "局间门禁 · 星球吞噬",
            title: "先过一道关卡",
            onLock: function () { locked = true; },
            onUnlock: function () { locked = false; last = performance.now(); }
        });
    }

    /* ================= 关卡菜单 ================= */

    function buildLevelGrid() {
        var html = "";
        LEVELS.forEach(function (lv, i) {
            var stars = save.stars[lv.no] || 0;
            var lock = lv.no > save.unlocked;
            var starHtml = "";
            for (var s = 0; s < 3; s++) {
                starHtml += '<i class="' + (s < stars ? "on" : "") + '">★</i>';
            }
            html += '<button type="button" class="level-card' + (lock ? " is-lock" : "") +
                '" data-level="' + i + '">' +
                '<span class="lv-no">STAGE ' + (lv.no < 10 ? "0" : "") + lv.no + "</span>" +
                '<span class="lv-name">' + lv.name + "</span>" +
                '<span class="lv-sub">' + lv.sub + "</span>" +
                '<span class="lv-stars">' + starHtml + "</span>" +
                "</button>";
        });
        els.levelGrid.innerHTML = html;
        Array.prototype.forEach.call(els.levelGrid.querySelectorAll(".level-card"), function (btn) {
            btn.addEventListener("click", function () {
                if (btn.classList.contains("is-lock")) return;
                Audio.resume();
                Audio.play("click");
                startLevel(parseInt(btn.getAttribute("data-level"), 10));
            });
        });
    }

    function updateMenuMeta() {
        var total = 0;
        Object.keys(save.stars).forEach(function (k) { total += save.stars[k] || 0; });
        els.starTotal.textContent = total;
        var done = 0;
        LEVELS.forEach(function (lv) { if ((save.stars[lv.no] || 0) > 0) done++; });
        els.clearNote.textContent = done >= LEVELS.length
            ? "八片星域全部点亮，随便挑一关重打。"
            : "已通关 " + done + " / " + LEVELS.length + " 片星域";
    }

    function showMenu() {
        state = "menu";
        els.menuOv.hidden = false;
        els.hud.hidden = true;
        els.resultOv.hidden = true;
        els.pauseOv.hidden = true;
        els.boundaryWarn.hidden = true;
        buildLevelGrid();
        updateMenuMeta();
    }

    /* ================= 创建一局 ================= */

    function startLevel(i) {
        levelIndex = i;
        level = LEVELS[i];
        world = createWorld(level);
        state = "play";
        if (debug) document.title = "PM L" + level.no + " | play";
        elapsed = 0;
        stats = { absorbed: 0, eaten: 0, absorbMass: 0, sent: 0, sentMass: 0, up: 0 };
        combo = 0;
        comboT = 0;
        comboShown = 0;
        shake = 0;
        rankCache = "";
        mathCacheA = "";
        mathCacheB = "";
        last = performance.now();

        els.menuOv.hidden = true;
        els.resultOv.hidden = true;
        els.pauseOv.hidden = true;
        els.hud.hidden = false;
        els.boundaryWarn.hidden = true;
        els.comboBar.classList.remove("on");
        els.hudLevel.textContent = (level.no < 10 ? "0" : "") + level.no + " · " + level.name;
        els.hudSub.textContent = level.sub;
        toast(level.name + " · " + level.sub);
        if (level.tip) {
            setTimeout(function () {
                if (state === "play" && levelIndex === i) toast(level.tip, 2600);
            }, 2200);
        }
    }

    function makeStars() {
        var arr = [];
        for (var i = 0; i < 300; i++) {
            arr.push({
                x: Math.random() * T.worldW,
                y: Math.random() * T.worldH,
                r: 0.5 + Math.random() * 1.5,
                a: 0.16 + Math.random() * 0.5,
                tw: Math.random() * TAU
            });
        }
        return arr;
    }

    function makeNebulas() {
        var arr = [];
        var tones = ["#8a5a2b", "#3f6f66", "#7a4a3a", "#5a5570"];
        for (var i = 0; i < 6; i++) {
            var hex = tones[i % tones.length];
            arr.push({
                x: (0.15 + Math.random() * 0.7) * T.worldW,
                y: (0.15 + Math.random() * 0.7) * T.worldH,
                r: 320 + Math.random() * 360,
                color: hex,
                rgb: hexToRgb(hex),
                phase: Math.random() * TAU
            });
        }
        return arr;
    }

    function makePlanet(o) {
        var rgb = hexToRgb(o.color);
        var spots = [];
        for (var i = 0; i < 6; i++) {
            spots.push({
                a: Math.random() * TAU,
                d: Math.random() * 0.72,
                s: 0.10 + Math.random() * 0.16
            });
        }
        return {
            id: o.id,
            name: o.name,
            color: o.color,
            rgb: rgb,
            isPlayer: !!o.isPlayer,
            mass: o.mass,
            x: o.x,
            y: o.y,
            vx: 0,
            vy: 0,
            r: radiusOf(o.mass),
            alive: true,
            ai: o.ai || null,
            pulseCd: 0,
            bumpCd: 0,
            eatP: 0,
            eatId: null,
            beingEaten: null,
            wobble: 0,
            flash: 0,
            shield: 0,          // 重生后的短暂无敌
            faction: typeof o.faction === "number" ? o.faction : -1,
            spots: spots,
            thrust: 0
        };
    }

    /* 归属写法："me" → 0，其余 ai0/ai1… → 1/2/3，null → -1（中立） */
    function ownerIndex(v) {
        if (v === "me") return 0;
        if (typeof v === "string" && v.indexOf("ai") === 0) {
            return parseInt(v.slice(2), 10) + 1;
        }
        return -1;
    }

    function makeNode(def, i) {
        return {
            id: i,
            x: def.x,
            y: def.y,
            owner: ownerIndex(def.owner),
            level: def.level || 1,
            garrison: def.garrison || 0,
            links: [],
            capT: 0,        // 本体压制进度 0~1
            capBy: -1,
            flash: 0,
            pulse: 0,
            spawn: 0
        };
    }

    function nodeCap(n) { return T.nodeCap[Math.min(3, n.level)]; }

    function createWorld(lv) {
        var w = {
            planets: [],
            nodes: [],
            fleets: [],
            bubbles: [],
            parts: [],
            rings: [],
            floats: [],
            stars: makeStars(),
            nebulas: makeNebulas(),
            time: 0,
            spawnAcc: 0,
            boundary: null,
            pulse: null,
            overKind: null,
            selected: null,     // 选中的星核 id
            sendMode: false,    // 正在为选中星核挑目标
            hoverId: null,      // 投送模式下指针悬停的相邻目标（算算式用）
            sendRatio: 0.5,
            tideScale: 1,       // 星潮带来的驻军上限倍率
            tideT: 0,           // 距离下一次星潮
            tideN: 0            // 已经来过几波
        };

        var cx = T.worldW / 2;
        var cy = T.worldH / 2;

        /* 星核先建：玩家与 AI 的出生点都挂在自家星核上 */
        (lv.nodes || []).forEach(function (def, i) {
            w.nodes.push(makeNode(def, i));
        });
        if (lv.links) {
            lv.links.forEach(function (pair) {
                var a = w.nodes[pair[0]], b = w.nodes[pair[1]];
                if (!a || !b) return;
                if (a.links.indexOf(b.id) < 0) a.links.push(b.id);
                if (b.links.indexOf(a.id) < 0) b.links.push(a.id);
            });
        }
        var home = null;
        for (var hi = 0; hi < w.nodes.length; hi++) {
            if (w.nodes[hi].owner === 0) { home = w.nodes[hi]; break; }
        }
        var px0 = home ? home.x : cx;
        var py0 = home ? home.y - 110 : cy;

        var player = makePlanet({
            id: "player",
            name: "你",
            color: global.PLANET.COLORS.player,
            mass: lv.playerMass,
            x: px0,
            y: py0,
            isPlayer: true
        });
        player.faction = 0;
        w.planets.push(player);

        lv.ais.forEach(function (a, i) {
            /* AI 的核心就守在自己的星核旁：丢光星核就出局 */
            var own = null;
            for (var ni = 0; ni < w.nodes.length; ni++) {
                if (w.nodes[ni].owner === i + 1) { own = w.nodes[ni]; break; }
            }
            var px = own ? own.x + (i % 2 ? 90 : -90) : cx + (i + 1) * 300;
            var py = own ? own.y - 110 : cy;
            px = clamp(px, 220, T.worldW - 220);
            py = clamp(py, 220, T.worldH - 220);
            w.planets.push(makePlanet({
                id: "ai" + i,
                name: a.name,
                color: a.color,
                mass: a.mass,
                x: px,
                y: py,
                ai: {
                    persona: a.persona || "grazer",
                    skill: a.skill || 0.3,
                    pulse: !!a.pulse,
                    think: Math.random() * 0.3,
                    tx: px,
                    ty: py,
                    mode: "grazer",
                    ang: Math.random() * TAU,
                    grace: 4.5,
                    rest: 0,        // 追累了歇一会儿
                    chaseT: 0,
                    econ: Math.random() * T.aiThink,
                    role: "grow"
                },
                faction: i + 1
            }));
        });

        if (lv.shrink) {
            w.boundary = {
                x: cx, y: cy,
                r: lv.shrink.from,
                min: lv.shrink.min,
                speed: lv.shrink.speed,
                delay: lv.shrink.delay,
                t: 0
            };
        }

        /* 开局先铺一层气泡，玩家一进场就有东西吃 */
        var pre = Math.floor(Math.min(lv.cap || T.bubbleCap, T.maxBubbles) * 0.7);
        for (var i = 0; i < pre; i++) w.bubbles.push(makeBubble(w, lv));

        cam.x = player.x;
        cam.y = player.y;
        cam.z = 1;
        return w;
    }

    /* 气泡刷在玩家周围：距离 180~740 的环上，保证「抬头就能看见吃的」 */
    function bubbleSpot(w) {
        var p = w.planets[0];
        for (var tries = 0; tries < 4; tries++) {
            var ang = Math.random() * TAU;
            var rad = 180 + Math.random() * 560;
            var x = clamp(p.x + Math.cos(ang) * rad, 70, T.worldW - 70);
            var y = clamp(p.y + Math.sin(ang) * rad, 70, T.worldH - 70);
            var bad = false;
            for (var i = 0; i < w.planets.length; i++) {
                var o = w.planets[i];
                if (o.alive && dist(x, y, o.x, o.y) < o.r * 2.2) { bad = true; break; }
            }
            if (!bad) return { x: x, y: y };
        }
        return { x: 80 + Math.random() * (T.worldW - 160), y: 80 + Math.random() * (T.worldH - 160) };
    }

    function makeBubble(w, lv) {
        var mass = T.bubbleMin + Math.random() * (T.bubbleMax - T.bubbleMin);
        var palette = ["#ffd27a", "#ffab5e", "#7fe3c0", "#8fc8ff"];
        var spot = bubbleSpot(w);
        var b = {
            x: spot.x,
            y: spot.y,
            vx: (Math.random() - 0.5) * T.bubbleDrift * 2,
            vy: (Math.random() - 0.5) * T.bubbleDrift * 2,
            mass: mass,
            r: 3 + mass * 0.72,
            color: palette[Math.floor(Math.random() * palette.length)],
            phase: Math.random() * TAU,
            dead: false
        };
        b.rgb = hexToRgb(b.color);
        return b;
    }

    /* ================= 主循环 ================= */

    function loop(ts) {
        if (!last) last = ts;
        var dt = Math.min((ts - last) / 1000, 0.05);
        last = ts;

        if (state === "play" && !locked && !breakPaused && !document.hidden) {
            update(dt);
            elapsed += dt;
            if (gate) gate.tick(dt);
            Audio.tickMusic(dt);
        } else if (state === "ending") {
            updateEffects(dt);
            updateCamera(dt);
        }

        render(ts / 1000);
        updateHud(dt);
        if (selQuery && world && world.selected === null && world.nodes[+selQuery]) {
            world.selected = +selQuery;
        }
        if (debug && world && level) {
            /* ?debug=1 时把关键读数写进标题，方便无头验收直接读 DOM */
            var dp = getPlayer();
            document.title = "PM L" + level.no + " | " + state +
                " | m" + Math.round(dp.mass) +
                " | t" + elapsed.toFixed(1) +
                " | ai" + aliveAIs();
        }
        requestAnimationFrame(loop);
    }

    function getPlayer() {
        return world ? world.planets[0] : null;
    }

    function aliveAIs() {
        var n = 0;
        world.planets.forEach(function (p) { if (!p.isPlayer && p.alive) n++; });
        return n;
    }

    /* ================= 更新：世界 ================= */

    function update(dt) {
        var w = world;
        w.time += dt;
        shake = Math.max(0, shake - dt * 3);
        if (w.pulse) {
            w.pulse.t += dt;
            if (w.pulse.t > 0.55) w.pulse = null;
        }

        updateBoundary(dt);
        updateBoost();
        updatePlayer(dt);
        updateAI(dt);
        integrate(dt);
        separatePairs(dt);
        updateBubbles(dt);
        updateFleets(dt);
        updateNodes(dt);
        updateEffects(dt);
        updateCamera(dt);
        updateCombo(dt);
        updateSpawn(dt);

        var p = getPlayer();
        if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
        if (!p.alive) {
            /* 有星核就在最大的那座重生，丢光才算输 */
            if (!tryRebirth(p)) {
                lose();
                return;
            }
        }
        if (checkVictory() === "win") win();
    }

    function updateBoundary(dt) {
        var b = world.boundary;
        if (!b) return;
        b.t += dt;
        if (b.t > b.delay && b.r > b.min) {
            b.r = Math.max(b.min, b.r - b.speed * dt);
        }
        var outside = false;
        world.planets.forEach(function (p) {
            if (!p.alive) return;
            var d = dist(p.x, p.y, b.x, b.y);
            if (d > b.r - p.r * 0.4) {
                p.mass = Math.max(T.minMass, p.mass * (1 - 0.025 * dt));
                p.flash = Math.max(p.flash, 0.55);
                if (p.isPlayer) outside = true;
            }
        });
        if (getPlayer() && getPlayer().alive) {
            els.boundaryWarn.hidden = !outside;
        }
    }

    function updateSpawn(dt) {
        var cap = Math.min(level.cap, T.maxBubbles);
        world.spawnAcc += dt * (level.rate || T.bubbleRate);
        while (world.spawnAcc >= 1) {
            world.spawnAcc -= 1;
            if (world.bubbles.length < cap) world.bubbles.push(makeBubble(world, level));
        }
    }

    function updatePlayer(dt) {
        var p = getPlayer();
        if (!p.alive) return;
        var dx = 0, dy = 0;
        var k = input.keys;

        if (AUTO) {
            var t = autoTarget(p);
            var ax2 = t.x - p.x, ay2 = t.y - p.y;
            var ad = Math.sqrt(ax2 * ax2 + ay2 * ay2);
            if (ad > 20) { input.dirX = ax2 / ad; input.dirY = ay2 / ad; }
            thrust(p, input.dirX, input.dirY, dt);
            if (world.autoPulse) { world.autoPulse = false; usePulse(p); }
            return;
        }
        if (k.ArrowLeft || k.a || k.A) dx -= 1;
        if (k.ArrowRight || k.d || k.D) dx += 1;
        if (k.ArrowUp || k.w || k.W) dy -= 1;
        if (k.ArrowDown || k.s || k.S) dy += 1;

        if (dx || dy) {
            var l = Math.sqrt(dx * dx + dy * dy);
            dx /= l; dy /= l;
        } else if (input.pointer) {
            /* 指针给的是「方向」不是「目的地」：
               以玩家在屏幕上的位置为原点，指针偏哪边就往哪边走，
               所以把鼠标放到左边就一直往左推，不会走到光标处就停。 */
            var psx = (p.x - cam.x) * cam.z + W / 2;
            var psy = (p.y - cam.y) * cam.z + H / 2;
            var ax = input.sx - psx, ay = input.sy - psy;
            var d = Math.sqrt(ax * ax + ay * ay);
            if (d > T.deadzone) { dx = ax / d; dy = ay / d; }
        }
        input.dirX = dx;
        input.dirY = dy;
        thrust(p, dx, dy, dt);
    }

    /* 自动试玩：优先躲开吃人的、其次追能吃的、最后吃气泡 */
    function autoTarget(p) {
        var threat = null, tD = 1e9, prey = null, pD = 1e9;
        world.planets.forEach(function (o) {
            if (o === p || !o.alive) return;
            var d = dist(p.x, p.y, o.x, o.y);
            if (o.mass >= p.mass * T.eatRatio && d < tD) { threat = o; tD = d; }
            if (p.mass >= o.mass * T.eatRatio && d < pD) { prey = o; pD = d; }
        });
        if (threat && tD < 340) {
            world.autoPulse = p.pulseCd <= 0 && tD < 160;
            var fx = p.x * 2 - threat.x, fy = p.y * 2 - threat.y;
            /* 真人边跑边吃：逃跑方向附近有气泡就顺路贴一下 */
            var near = null, nD = 300;
            world.bubbles.forEach(function (b) {
                var d = dist(p.x, p.y, b.x, b.y);
                if (d < nD) { nD = d; near = b; }
            });
            if (near) { fx = fx * 0.55 + near.x * 0.45; fy = fy * 0.55 + near.y * 0.45; }
            return { x: fx, y: fy };
        }
        if (prey && pD < 900) return { x: prey.x, y: prey.y };
        var best = null, bD = 1e9;
        world.bubbles.forEach(function (b) {
            var d = dist(p.x, p.y, b.x, b.y);
            if (d < bD) { bD = d; best = b; }
        });
        if (best) return { x: best.x, y: best.y };
        return { x: T.worldW / 2, y: T.worldH / 2 };
    }

    /* 附近有能吞的星球时进入「锁定」：短时间提速，否则大星球永远追不上小星球 */
    function updateBoost() {
        world.planets.forEach(function (p) {
            p.boost = false;
            if (!p.alive) return;
            for (var i = 0; i < world.planets.length; i++) {
                var o = world.planets[i];
                if (o === p || !o.alive) continue;
                if (p.mass < o.mass * T.eatRatio) continue;
                if (dist(p.x, p.y, o.x, o.y) < T.chaseRange + p.r) { p.boost = true; return; }
            }
        });
    }

    function thrust(p, dx, dy, dt) {
        var sp = speedOf(p.mass) * (p.boost ? T.chaseBoost : 1);
        var moving = dx !== 0 || dy !== 0;
        var k = Math.min(1, dt * T.steer);
        p.vx += (dx * sp - p.vx) * k;
        p.vy += (dy * sp - p.vy) * k;
        if (!moving) {
            /* 松手滑行：缓慢停下，不是急刹 */
            var drag = Math.exp(-2.4 * dt);
            p.vx *= drag;
            p.vy *= drag;
        } else {
            p.mass = Math.max(T.minMass, p.mass * (1 - T.drain * dt));
        }
        p.thrust = moving ? 1 : Math.max(0, p.thrust - dt * 4);
    }

    function integrate(dt) {
        world.planets.forEach(function (p) {
            if (!p.alive) return;
            p.r = radiusOf(p.mass);
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.wobble = Math.max(0, p.wobble - dt * 2.2);
            p.flash = Math.max(0, p.flash - dt * 2);
            if (p.pulseCd > 0) p.pulseCd = Math.max(0, p.pulseCd - dt);
            if (p.bumpCd > 0) p.bumpCd = Math.max(0, p.bumpCd - dt);

            /* 星域边缘软反弹，不至于飞出去 */
            var m = p.r;
            if (p.x < m) { p.x = m; p.vx = Math.abs(p.vx) * 0.35; }
            if (p.x > T.worldW - m) { p.x = T.worldW - m; p.vx = -Math.abs(p.vx) * 0.35; }
            if (p.y < m) { p.y = m; p.vy = Math.abs(p.vy) * 0.35; }
            if (p.y > T.worldH - m) { p.y = T.worldH - m; p.vy = -Math.abs(p.vy) * 0.35; }
        });
    }

    /* ================= 吞噬与碰撞 ================= */

    function separatePairs(dt) {
        var ps = world.planets;
        var i, j;
        for (i = 0; i < ps.length; i++) ps[i].beingEaten = null;

        for (i = 0; i < ps.length; i++) {
            var a = ps[i];
            if (!a.alive) continue;
            for (j = i + 1; j < ps.length; j++) {
                var b = ps[j];
                if (!b.alive) continue;
                var dx = b.x - a.x, dy = b.y - a.y;
                var d = Math.sqrt(dx * dx + dy * dy);
                if (d > a.r + b.r) continue;

                var big = a.mass >= b.mass ? a : b;
                var small = big === a ? b : a;
                var sdx = small.x - big.x, sdy = small.y - big.y;
                var sd = Math.sqrt(sdx * sdx + sdy * sdy) || 0.001;
                var nx = sdx / sd, ny = sdy / sd;

                var canBite = !big.shield && !small.shield;
                if (canBite && big.mass >= small.mass * T.eatRatio && d < big.r * T.eatDepth) {
                    /* 咬住：持续 0.6 秒完成吞噬，中途被拉开就重置 */
                    if (big.eatId !== small.id) {
                        big.eatId = small.id;
                        big.eatP = 0;
                    }
                    big.eatP += dt / T.eatSeconds;
                    small.beingEaten = big;
                    /* 把猎物缓缓拉进嘴里 */
                    small.x -= nx * Math.min(sd * 0.5, 80 * dt);
                    small.y -= ny * Math.min(sd * 0.5, 80 * dt);
                    if (big.eatP >= 1) devour(big, small);
                } else if (canBite && big.mass >= small.mass * T.eatRatio) {
                    /* 够大但还没咬到深处：像引力一样把对方吸过来 */
                    small.vx -= nx * 60 * dt * 8;
                    small.vy -= ny * 60 * dt * 8;
                } else {
                    /* 质量接近：互相弹开并掉一点质量 */
                    var overlap = a.r + b.r - d;
                    if (overlap > 0) {
                        a.x -= nx * overlap * 0.5;
                        a.y -= ny * overlap * 0.5;
                        b.x += nx * overlap * 0.5;
                        b.y += ny * overlap * 0.5;
                    }
                    var massK = clamp(6000 / (a.mass + b.mass), 0.6, 6);
                    a.vx -= nx * 46 * massK * dt * 10;
                    a.vy -= ny * 46 * massK * dt * 10;
                    b.vx += nx * 46 * massK * dt * 10;
                    b.vy += ny * 46 * massK * dt * 10;
                    if (a.bumpCd <= 0 && b.bumpCd <= 0) {
                        a.bumpCd = b.bumpCd = T.bumpCd;
                        a.mass = Math.max(T.minMass, a.mass * (1 - T.bumpLoss));
                        b.mass = Math.max(T.minMass, b.mass * (1 - T.bumpLoss));
                        sparks((a.x + b.x) / 2, (a.y + b.y) / 2, "#ffd9a0", 10, 120);
                        if (a.isPlayer || b.isPlayer) {
                            shake = Math.max(shake, 0.28);
                            Audio.play("bump");
                        }
                    }
                }
            }
        }

        /* 咬合进度过期：这一帧没接触，就清零 */
        world.planets.forEach(function (p) {
            if (!p.alive) return;
            if (p.eatId) {
                var t = null;
                for (var k = 0; k < world.planets.length; k++) {
                    if (world.planets[k].id === p.eatId) { t = world.planets[k]; break; }
                }
                if (!t || !t.alive || t.beingEaten !== p) {
                    p.eatId = null;
                    p.eatP = 0;
                }
            }
        });
    }

    function devour(big, small) {
        small.alive = false;
        small.beingEaten = null;
        big.mass += small.mass * 0.9;
        big.eatP = 0;
        big.eatId = null;
        big.wobble = 1;
        big.flash = 0.8;

        burst(small.x, small.y, small.color, 26 + Math.min(38, small.r * 0.35), small.r);
        ring(small.x, small.y, small.r * 0.8, small.color, small.r * 3.4);
        float(small.x, small.y - small.r, "+" + Math.round(small.mass * 0.9), small.color, 1.5);
        shake = Math.min(1, shake + 0.55);
        Audio.play("devour");

        /* 核心被吞不等于出局：只要还有星核，就在最大的那座重生 */
        if (small.isPlayer) {
            stats.eaten = stats.eaten;
            if (!tryRebirth(small)) {
                world.overKind = "lose";
            }
        } else if (typeof small.faction === "number" && small.faction >= 0) {
            if (big.isPlayer) stats.eaten++;
            if (!tryRebirth(small)) {
                if (big.isPlayer) toast(small.name + " 的星核全丢，出局", 2000);
            } else if (big.isPlayer) {
                toast(small.name + " 在别处重建了核心", 1700);
            }
        } else if (big.isPlayer) {
            stats.eaten++;
            toast(small.name + " 已吞并", 1500);
        }
    }


    /* ================= 星核与舰队 ================= */

    function nodeRadius(lv) { return global.PLANET.nodeRadius(lv); }

    function factionColor(owner) {
        return owner < 0 ? "#8b8177" : global.PLANET.FACTION[owner];
    }

    function nodeAt(x, y, pad) {
        for (var i = 0; i < world.nodes.length; i++) {
            var n = world.nodes[i];
            if (dist(x, y, n.x, n.y) < nodeRadius(n.level) + (pad || 0)) return n;
        }
        return null;
    }

    function nodeCapOf(n) {
        return Math.round(T.nodeCap[Math.min(3, n.level)] * (world && world.tideScale ? world.tideScale : 1));
    }

    function captureNode(n, owner, leftover) {
        var before = n.owner;
        n.owner = owner;
        n.garrison = Math.max(0, leftover || 0);
        n.capT = 0;
        n.capBy = -1;
        n.flash = 1;
        n.pulse = 1;
        ring(n.x, n.y, nodeRadius(n.level) * 0.6, factionColor(owner), nodeRadius(n.level) * 3.2);
        burst(n.x, n.y, factionColor(owner), 20, 26);
        Audio.play("devour");
        if (owner === 0) {
            toast("接管星核 · Lv" + n.level + "，产能 +" + T.nodeRate[n.level].toFixed(1) + "/秒", 1600);
        } else if (before === 0) {
            toast("失去一座星核", 1500);
            shake = Math.min(1, shake + 0.4);
        }
    }

    /* 培育：把驻军换成产能，之后每一秒都更值钱 */
    function upgradeNode(n, owner) {
        if (!n || n.owner !== owner || n.level >= 3) return false;
        var cost = T.upgradeCost[n.level];
        if (n.garrison < cost) return false;
        n.garrison -= cost;
        n.level++;
        n.flash = 1;
        ring(n.x, n.y, nodeRadius(n.level) * 0.5, factionColor(owner), nodeRadius(n.level) * 2.8);
        burst(n.x, n.y, factionColor(owner), 14, 20);
        Audio.play("grow");
        float(n.x, n.y - 46, "Lv" + n.level, factionColor(owner), 1.6);
        if (owner === 0) {
            stats.up++;
            toast("星核升到 " + n.level + " 级 · 产能 " + T.nodeRate[n.level].toFixed(1) + "/秒", 1800);
        }
        return true;
    }

    function sendFleet(from, to, mass, owner) {
        mass = Math.floor(mass);
        if (!from || !to || mass < T.fleetMin || from.garrison < mass) return false;
        from.garrison -= mass;
        var d = dist(from.x, from.y, to.x, to.y);
        world.fleets.push({
            x: from.x, y: from.y,
            fx: from.x, fy: from.y,
            tx: to.x, ty: to.y,
            from: from.id, to: to.id,
            owner: owner, mass: mass,
            t: 0, dur: Math.max(0.55, d / T.fleetSpeed),
            color: factionColor(owner)
        });
        Audio.play("send");
        if (owner === 0) {
            stats.sent++;
            stats.sentMass += mass;
            float(from.x, from.y - 44, "-" + mass, "#ffd9a0", 1.2);
        }
        return true;
    }

    /* 玩家投送：按当前比例抽兵 */
    function doSend(from, to) {
        var mass = Math.floor(from.garrison * world.sendRatio);
        if (mass < T.fleetMin) {
            toast("驻军不够编队（至少 " + T.fleetMin + "）", 1400);
            return;
        }
        sendFleet(from, to, mass, 0);
    }

    var RATIOS = [0.25, 0.5, 0.75, 1];
    function cycleRatio() {
        if (!world) return;
        var i = RATIOS.indexOf(world.sendRatio);
        world.sendRatio = RATIOS[(i + 1) % RATIOS.length];
        toast("投送比例 " + Math.round(world.sendRatio * 100) + "%", 1000);
        Audio.play("click");
    }

    function resolveFleet(f) {
        var n = world.nodes[f.to];
        if (!n) return;
        if (n.owner === f.owner) {
            var room = nodeCapOf(n) - n.garrison;
            var add = Math.min(room, f.mass);
            n.garrison += add;
            n.flash = 0.5;
            if (f.owner === 0) float(n.x, n.y - 40, "+" + Math.floor(add), "#ffd9a0", 1.2);
            return;
        }
        var def = n.garrison * T.atkEdge;      /* 进攻方占优：守军按 85% 折算 */
        if (f.mass >= def) {
            captureNode(n, f.owner, f.mass - def);
        } else {
            /* 兵对兵一对一消耗：守住了也会伤筋动骨 */
            n.garrison -= f.mass;
            n.flash = 0.7;
            burst(n.x, n.y, "#ffffff", 10, 18);
            Audio.play("bump");
        }
    }

    function updateFleets(dt) {
        var fs = world.fleets;
        for (var i = fs.length - 1; i >= 0; i--) {
            var f = fs[i];
            f.t += dt / f.dur;
            if (f.t >= 1) {
                resolveFleet(f);
                fs.splice(i, 1);
                continue;
            }
            f.x = f.fx + (f.tx - f.fx) * f.t;
            f.y = f.fy + (f.ty - f.fy) * f.t;
        }
        /* 同一航道相向而行就互相抵消：这才有「拦截」 */
        for (var a = 0; a < fs.length; a++) {
            for (var b = a + 1; b < fs.length; b++) {
                var A = fs[a], B = fs[b];
                if (A.owner === B.owner) continue;
                var same = (A.from === B.from && A.to === B.to) || (A.from === B.to && A.to === B.from);
                if (!same) continue;
                if (dist(A.x, A.y, B.x, B.y) > 26) continue;
                var cut = Math.min(A.mass, B.mass);
                A.mass -= cut;
                B.mass -= cut;
                sparks((A.x + B.x) / 2, (A.y + B.y) / 2, "#ffe9c0", 12, 140);
                Audio.play("bump");
                if (A.mass < 1) fs.splice(a, 1);
                if (B.mass < 1) fs.splice(b, 1);
                a = -1;
                break;
            }
        }
    }

    /* 每个星球每秒从「自己的星核」汲取驻军：位置因此有了价值 */
    function updateNodes(dt) {
        var ps = world.planets;

        /* 星潮：定期抬升全场驻军上限，防止双方都卡在上限上打成僵局 */
        if (world.tideN < T.tideMax) {
            world.tideT += dt;
            if (world.tideT >= T.tideEvery) {
                world.tideT -= T.tideEvery;
                world.tideN += 1;
                world.tideScale *= 1 + T.tideGain;
                world.nodes.forEach(function (n) {
                    n.pulse = Math.max(n.pulse || 0, 0.9);
                });
                toast("星潮 · 驻军上限 +" + Math.round(T.tideGain * 100) + "%", 2400);
                Audio.play("unlock");
                shake = Math.max(shake, 0.35);
            }
        }

        for (var i = 0; i < world.nodes.length; i++) {
            var n = world.nodes[i];
            if (n.flash > 0) n.flash = Math.max(0, n.flash - dt * 2.2);
            if (n.pulse > 0) n.pulse = Math.max(0, n.pulse - dt * 1.6);

            /* 产出 */
            if (n.owner >= 0 && n.garrison < nodeCapOf(n)) {
                n.garrison = Math.min(nodeCapOf(n), n.garrison + T.nodeRate[Math.min(3, n.level)] * dt);
            }
            /* 圈外掉驻军 */
            var b = world.boundary;
            if (b && n.owner >= 0 && dist(n.x, n.y, b.x, b.y) > b.r - 20) {
                n.garrison = Math.max(0, n.garrison - 2.4 * dt);
            }
            n.capT = Math.max(0, n.capT - dt * 0.6);
        }

        /* 本体压制：质量够就压上去接管，是「带兵压境」的正解 */
        for (var k = 0; k < ps.length; k++) {
            var p = ps[k];
            if (!p.alive || p.shield > 0) continue;
            var t = nodeAt(p.x, p.y, p.r * 0.9);
            if (!t || t.owner === p.faction) continue;
            if (p.mass < Math.max(8, t.garrison * T.bodyCapture)) {
                if (t.capBy === p.id) { t.capBy = -1; t.capT = 0; }
                continue;
            }
            if (t.capBy !== p.id) { t.capBy = p.id; t.capT = 0; }
            t.capT += dt / T.bodyCaptureTime;
            if (t.capT >= 1) {
                var toll = t.garrison * T.bodyCaptureCost;
                captureNode(t, p.faction, 0);
                p.mass = Math.max(T.minMass, p.mass - toll);
                float(p.x, p.y - p.r - 18, "接管", "#ffe9b8", 1.4);
            }
        }

        /* 汲取：站在自家星核旁边自动收兵 */
        for (var m = 0; m < ps.length; m++) {
            var q = ps[m];
            if (!q.alive || q.shield > 0) continue;
            var best = null, bd = T.absorbRange;
            for (var j = 0; j < world.nodes.length; j++) {
                var hn = world.nodes[j];
                if (hn.owner !== q.faction || hn.garrison <= 1) continue;
                var dd = dist(q.x, q.y, hn.x, hn.y);
                if (dd < bd) { bd = dd; best = hn; }
            }
            if (!best) continue;
            var take = Math.min(best.garrison, T.absorbRate * dt);
            best.garrison -= take;
            q.mass += take;
        }
    }

    /* 核心被吞：还有星核就在最大的一座重生，丢光才算输 */
    function tryRebirth(p) {
        var mine = [];
        for (var i = 0; i < world.nodes.length; i++) {
            if (world.nodes[i].owner === p.faction) mine.push(world.nodes[i]);
        }
        if (!mine.length) return false;
        mine.sort(function (a, b) { return b.garrison - a.garrison; });
        var n = mine[0];
        p.alive = true;
        p.mass = T.rebirthMass + Math.min(40, n.garrison * 0.3);
        n.garrison *= (1 - T.rebirthCost);
        p.x = n.x;
        p.y = n.y - nodeRadius(n.level) - p.r - 16;
        p.vx = 0; p.vy = 0;
        p.shield = T.rebirthShield;
        p.eatP = 0; p.eatId = null;
        p.beingEaten = null;
        if (p.ai) { p.ai.grace = 2.5; p.ai.think = 0.1; }
        ring(p.x, p.y, p.r, factionColor(p.faction), p.r * 3.6);
        burst(p.x, p.y, factionColor(p.faction), 26, 30);
        if (p.isPlayer) toast("核心被吞，在 " + Math.round(p.mass) + " 质量下重生", 1800);
        return true;
    }

    function checkVictory() {
        var total = world.nodes.length;
        var mine = 0;
        for (var i = 0; i < total; i++) if (world.nodes[i].owner === 0) mine++;
        if (mine === total) return "win";
        var enemyCore = false, enemyNode = false;
        for (var k = 0; k < world.planets.length; k++) {
            var p = world.planets[k];
            if (!p.isPlayer && p.alive) enemyCore = true;
        }
        for (var j = 0; j < total; j++) if (world.nodes[j].owner > 0) enemyNode = true;
        /* 只有「本来就有对手」的关卡才吃这个速胜：教学关必须把无主星核也占完 */
        var hasRival = level.ais && level.ais.length > 0;
        if (hasRival && !enemyCore && !enemyNode) return "win";
        return null;
    }

    /* ================= 气泡 ================= */

    function updateBubbles(dt) {
        var w = world;
        var ps = w.planets;
        for (var i = w.bubbles.length - 1; i >= 0; i--) {
            var b = w.bubbles[i];
            b.phase += dt * 1.6;

            /* 找最近的引力源：玩家与 AI 一视同仁 */
            var best = null, bestD = 1e9;
            for (var j = 0; j < ps.length; j++) {
                var p = ps[j];
                if (!p.alive) continue;
                var d = dist(b.x, b.y, p.x, p.y);
                if (d < p.r * T.gravity && d < bestD) { best = p; bestD = d; }
            }
            if (best) {
                var nx = (best.x - b.x) / (bestD || 1);
                var ny = (best.y - b.y) / (bestD || 1);
                var pull = T.bubblePull * (1 - bestD / (best.r * T.gravity)) + 120;
                b.vx += nx * pull * dt;
                b.vy += ny * pull * dt;
                if (bestD < best.r * T.bubbleGravity) {
                    absorbBubble(best, b);
                    w.bubbles.splice(i, 1);
                    continue;
                }
            }

            /* 脉冲会把范围内的气泡朝中心兜 */
            if (w.pulse) {
                var pd = dist(b.x, b.y, w.pulse.x, w.pulse.y);
                if (pd < w.pulse.r) {
                    var pnx = (w.pulse.x - b.x) / (pd || 1);
                    var pny = (w.pulse.y - b.y) / (pd || 1);
                    b.vx += pnx * 520 * dt;
                    b.vy += pny * 520 * dt;
                }
            }

            var damp = Math.exp(-1.6 * dt);
            b.vx *= damp;
            b.vy *= damp;
            b.x += b.vx * dt;
            b.y += b.vy * dt;

            if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); }
            if (b.x > T.worldW - b.r) { b.x = T.worldW - b.r; b.vx = -Math.abs(b.vx); }
            if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); }
            if (b.y > T.worldH - b.r) { b.y = T.worldH - b.r; b.vy = -Math.abs(b.vy); }
        }
    }

    function absorbBubble(p, b) {
        p.mass += b.mass;
        p.wobble = Math.min(1, p.wobble + 0.18);
        if (p.isPlayer) {
            combo++;
            comboT = 1.1;
            stats.absorbed++;
            stats.absorbMass += b.mass;
            Audio.play("absorb", { step: Math.min(combo - 1, 7) });
            float(b.x, b.y, "+" + Math.round(b.mass), "#ffe9b8", 0.8);
            for (var i = 0; i < 4; i++) {
                world.parts.push({
                    x: b.x, y: b.y,
                    vx: (Math.random() - 0.5) * 90,
                    vy: (Math.random() - 0.5) * 90,
                    life: 0.4, max: 0.4, size: 2, color: "#ffe9b8"
                });
            }
        } else {
            p.wobble = Math.min(1, p.wobble + 0.1);
        }
    }

    /* ================= 引力脉冲 ================= */

    function usePulse(p) {
        if (!p || !p.alive || p.pulseCd > 0 || p.mass <= T.minMass * 1.4) return;
        p.mass *= (1 - T.pulseCost);
        p.pulseCd = T.pulseCd;
        var R = p.r * T.pulseRange;
        world.pulse = { x: p.x, y: p.y, r: R, t: 0 };
        ring(p.x, p.y, p.r * 0.7, "#5fe0c4", R, 0.6);
        burst(p.x, p.y, "#5fe0c4", 18, p.r);

        world.planets.forEach(function (o) {
            if (o === p || !o.alive) return;
            var d = dist(o.x, o.y, p.x, p.y);
            if (d > R || d < 0.001) return;
            var f = (1 - d / R) * T.pulseForce;
            /* 越大的星球越推不动：这招是保命，不是反杀 */
            f *= clamp(Math.pow(p.mass / o.mass, 0.55), 0.18, 2.2);
            o.vx += (o.x - p.x) / d * f;
            o.vy += (o.y - p.y) / d * f;
            o.flash = Math.max(o.flash, 0.5);
        });
        Audio.play("pulse");
        shake = Math.max(shake, 0.3);
    }

    /* ================= AI ================= */

    function updateAI(dt) {
        world.planets.forEach(function (p) {
            if (!p.alive || p.isPlayer || !p.ai) return;
            if (p.ai.grace > 0) p.ai.grace = Math.max(0, p.ai.grace - dt);
            if (p.ai.rest > 0) p.ai.rest = Math.max(0, p.ai.rest - dt);
            /* 战略层：每 2.2 秒决定一次「扩张 / 培育 / 突袭」 */
            p.ai.econ -= dt;
            if (p.ai.econ <= 0) {
                /* 越老练的 AI 决策越频繁：skill 0.25 → 2.4s，skill 0.55 → 1.6s */
                p.ai.econ = T.aiThink * (1.4 - p.ai.skill * 1.2);
                aiStrategy(p);
            }
            p.ai.think -= dt;
            if (p.ai.think <= 0) {
                p.ai.think = 0.55 - p.ai.skill * 0.3;
                decideAI(p);
            }
            var dx = p.ai.tx - p.x, dy = p.ai.ty - p.y;
            var d = Math.sqrt(dx * dx + dy * dy);
            if (d > 26) thrust(p, dx / d, dy / d, dt);
            else thrust(p, 0, 0, dt);
        });
    }

    /* AI 的战略层：先看能不能打，再看值不值得养，最后才是补给 */
    function aiStrategy(p) {
        var f = p.faction;
        var mine = [];
        for (var i = 0; i < world.nodes.length; i++) {
            if (world.nodes[i].owner === f) mine.push(world.nodes[i]);
        }
        if (!mine.length) { p.ai.role = "wander"; return; }

        /* 1) 有便宜可占：相邻且守军明显少于自己 */
        var plan = null, best = 0;
        mine.forEach(function (n) {
            n.links.forEach(function (id) {
                var t = world.nodes[id];
                if (!t || t.owner === f) return;
                var ratio = n.garrison / Math.max(4, t.garrison + 2);
                if (ratio < 1.05) return;
                var score = ratio * (t.owner < 0 ? 1.15 : 1.4) + t.level * 0.15;
                if (score > best) { best = score; plan = { from: n, to: t }; }
            });
        });
        if (plan) {
            var mass = Math.floor(plan.from.garrison * T.aiSendRatio * (0.8 + p.ai.skill * 0.8));
            if (mass >= T.fleetMin && sendFleet(plan.from, plan.to, mass, f)) {
                p.ai.role = "attack";
                return;
            }
        }

        /* 2) 打不动就先培育：等级越低越该升 */
        var up = null, upGain = -1e9;
        mine.forEach(function (n) {
            if (n.level >= 3) return;
            var cost = T.upgradeCost[n.level];
            if (n.garrison < cost * 1.05) return;
            var gain = n.garrison - cost + (3 - n.level) * 10;
            if (gain > upGain) { upGain = gain; up = n; }
        });
        if (up && Math.random() < 0.8) {
            if (upgradeNode(up, f)) { p.ai.role = "grow"; return; }
        }

        /* 3) 后方补给：把堆满的驻军送往前线最虚的一座 */
        var rich = null;
        mine.forEach(function (n) {
            if (n.garrison > nodeCapOf(n) * 0.85 && (!rich || n.garrison > rich.garrison)) rich = n;
        });
        if (rich) {
            var weak = null;
            mine.forEach(function (n) {
                if (n.id === rich.id) return;
                if (rich.links.indexOf(n.id) < 0) return;
                if (!weak || n.garrison < weak.garrison) weak = n;
            });
            if (weak) {
                sendFleet(rich, weak, Math.floor(rich.garrison * 0.5), f);
                p.ai.role = "supply";
            }
        }
    }

    function decideAI(p) {
        var b = world.boundary;
        var threat = null, tD = 1e9;
        var prey = null, pD = 1e9, pScore = 1e9;

        world.planets.forEach(function (o) {
            if (o === p || !o.alive) return;
            var d = dist(p.x, p.y, o.x, o.y);
            if (o.mass >= p.mass * T.eatRatio && d < tD) { threat = o; tD = d; }
            if (p.mass >= o.mass * T.eatRatio) {
                /* 不只看远近：越弱的猎物越值得绕一点路，避免所有 AI 都死盯玩家 */
                var score = d * (0.55 + o.mass / p.mass);
                if (score < pScore) { prey = o; pD = d; pScore = score; }
            }
        });

        var persona = p.ai.persona;
        var fleeRange = persona === "lazy" ? 300 : 240 + p.ai.skill * 200;
        var grace = p.ai.grace > 0;

        /* 边界外优先回中心 */
        if (b && dist(p.x, p.y, b.x, b.y) > b.r - p.r * 2) {
            p.ai.mode = "return";
            /* 每个 AI 回到中心附近的不同位置，避免所有星球挤成一点 */
            p.ai.tx = b.x + Math.cos(p.ai.ang) * b.r * 0.42;
            p.ai.ty = b.y + Math.sin(p.ai.ang) * b.r * 0.42;
            return;
        }

        if (!grace && threat && tD < fleeRange && persona !== "lazy") {
            p.ai.mode = "flee";
            var ax = p.x - threat.x, ay = p.y - threat.y;
            var l = Math.sqrt(ax * ax + ay * ay) || 1;
            ax /= l; ay /= l;
            /* 斜着逃，别直线被追尾 */
            var side = (p.id.charCodeAt(p.id.length - 1) % 2 === 0) ? 1 : -1;
            p.ai.tx = p.x + (ax - ay * 0.45 * side) * 320;
            p.ai.ty = p.y + (ay + ax * 0.45 * side) * 320;
            if (p.ai.pulse && p.pulseCd <= 0 && tD < p.r * 3.4) usePulse(p);
            return;
        }

        /* 自家星核攒了兵就去收：AI 也要运营，不能只会追人 */
        if (!grace) {
            var rich = null, rd = 1e9;
            for (var ni = 0; ni < world.nodes.length; ni++) {
                var nn = world.nodes[ni];
                if (nn.owner !== p.faction || nn.garrison < 26) continue;
                var nd = dist(p.x, p.y, nn.x, nn.y);
                if (nd < rd) { rd = nd; rich = nn; }
            }
            if (rich && rd > nodeRadius(rich.level) + 40) {
                p.ai.mode = "collect";
                p.ai.tx = rich.x;
                p.ai.ty = rich.y - nodeRadius(rich.level) - p.r * 0.6;
                return;
            }
        }

        if (prey && !grace) {
            /* 猎手也不会横穿整张星图死追：给玩家留出喘息和发育的空间 */
            var chase = ((persona === "hunter" && pD < 420) || (persona === "grazer" && pD < 300)) && p.ai.rest <= 0;
            /* 追了 7 秒还没吃到就放弃、转去吃东西——玩家能看见「它走了」，也有发育窗口 */
            if (chase) p.ai.chaseT += 0.45;
            else p.ai.chaseT = Math.max(0, p.ai.chaseT - 0.45);
            if (p.ai.chaseT > 4.5) { p.ai.chaseT = 0; p.ai.rest = 5; }
            if (chase) {
                p.ai.mode = "hunt";
                /* 按技巧做一点预判，低技巧的 AI 会扑空 */
                var lead = p.ai.skill * 0.5;
                p.ai.tx = prey.x + prey.vx * lead;
                p.ai.ty = prey.y + prey.vy * lead;
                return;
            }
        }

        /* 吃气泡：懒人只在嘴边吃 */
        var target = null, bD = 1e9;
        for (var i = 0; i < world.bubbles.length; i++) {
            var bb = world.bubbles[i];
            var d2 = dist(p.x, p.y, bb.x, bb.y);
            if (d2 < bD) { bD = d2; target = bb; }
        }
        if (target && (persona !== "lazy" || bD < 420)) {
            p.ai.mode = "grazer";
            p.ai.tx = target.x;
            p.ai.ty = target.y;
        } else if (persona === "lazy") {
            p.ai.mode = "idle";
            p.ai.tx = p.x;
            p.ai.ty = p.y;
        } else {
            p.ai.mode = "wander";
            p.ai.tx = 200 + Math.random() * (T.worldW - 400);
            p.ai.ty = 200 + Math.random() * (T.worldH - 400);
        }
    }

    /* ================= 相机与特效 ================= */

    function updateCamera(dt) {
        var p = getPlayer();
        if (!p) return;
        var z = clamp(1.06 - (p.r - 34) / 820, 0.6, 1.06);
        cam.z += (z - cam.z) * Math.min(1, dt * 2.2);
        var tx = p.x + p.vx * 0.22;
        var ty = p.y + p.vy * 0.22;
        cam.x += (tx - cam.x) * Math.min(1, dt * 4.2);
        cam.y += (ty - cam.y) * Math.min(1, dt * 4.2);

        var hw = W / (2 * cam.z);
        var hh = H / (2 * cam.z);
        cam.x = T.worldW > hw * 2 ? clamp(cam.x, hw, T.worldW - hw) : T.worldW / 2;
        cam.y = T.worldH > hh * 2 ? clamp(cam.y, hh, T.worldH - hh) : T.worldH / 2;
    }

    function updateCombo(dt) {
        if (comboT > 0) {
            comboT -= dt;
            if (combo >= 3) {
                els.comboBar.textContent = "连吸 ×" + combo;
                els.comboBar.classList.add("on");
                comboShown = combo;
            }
            if (comboT <= 0) {
                els.comboBar.classList.remove("on");
                combo = 0;
                comboShown = 0;
            }
        }
    }

    function burst(x, y, color, n, spread) {
        var sp = spread || 30;
        for (var i = 0; i < n; i++) {
            var a = Math.random() * TAU;
            var v = 40 + Math.random() * 220;
            world.parts.push({
                x: x + (Math.random() - 0.5) * sp,
                y: y + (Math.random() - 0.5) * sp,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v,
                life: 0.5 + Math.random() * 0.6,
                max: 1.1,
                size: 1.5 + Math.random() * 3,
                color: color
            });
        }
    }

    function sparks(x, y, color, n, sp) {
        for (var i = 0; i < n; i++) {
            var a = Math.random() * TAU;
            var v = 40 + Math.random() * sp;
            world.parts.push({
                x: x, y: y,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v,
                life: 0.28, max: 0.28,
                size: 1.4, color: color
            });
        }
    }

    function ring(x, y, r0, color, r1, life) {
        world.rings.push({
            x: x, y: y,
            r: r0,
            to: r1 || r0 * 3,
            color: color,
            life: life || 0.5,
            max: life || 0.5
        });
    }

    function float(x, y, text, color, life) {
        world.floats.push({
            x: x, y: y, text: text, color: color,
            life: life || 1, max: life || 1
        });
    }

    function updateEffects(dt) {
        var i;
        for (i = world.parts.length - 1; i >= 0; i--) {
            var p = world.parts[i];
            p.life -= dt;
            if (p.life <= 0) { world.parts.splice(i, 1); continue; }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            var drag = Math.exp(-2.8 * dt);
            p.vx *= drag;
            p.vy *= drag;
        }
        for (i = world.rings.length - 1; i >= 0; i--) {
            var r = world.rings[i];
            r.life -= dt;
            if (r.life <= 0) { world.rings.splice(i, 1); continue; }
            r.r += (r.to - r.r) * Math.min(1, dt * 7);
        }
        for (i = world.floats.length - 1; i >= 0; i--) {
            var f = world.floats[i];
            f.life -= dt;
            if (f.life <= 0) { world.floats.splice(i, 1); continue; }
            f.y -= 34 * dt;
        }
        if (els.toastBar.classList.contains("on")) {
            toastTimer -= dt;
            if (toastTimer <= 0) els.toastBar.classList.remove("on");
        }
        if (resultTimer > 0) {
            resultTimer -= dt;
            if (resultTimer <= 0) showResult();
        }
    }

    /* ================= 渲染 ================= */

    function render(t) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#1c1410");
        bg.addColorStop(0.55, "#130e0a");
        bg.addColorStop(1, "#0b0806");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        if (!world) return;

        var sx = 0, sy = 0;
        if (shake > 0.01) {
            sx = (Math.random() - 0.5) * shake * 16;
            sy = (Math.random() - 0.5) * shake * 16;
        }

        ctx.save();
        ctx.translate(W / 2 + sx, H / 2 + sy);
        ctx.scale(cam.z, cam.z);
        ctx.translate(-cam.x, -cam.y);

        drawNebula(t);
        drawStars(t);
        drawWorldBounds();
        drawBoundary();
        /* 气泡先画：星核的驻军与算式永远压在最上层，才读得清 */
        drawBubbles(t);
        drawLinks(t);
        drawNodes(t);
        drawPlanets(t);
        drawFleets(t);
        drawEffects();

        ctx.restore();

        drawEdgeHints();
    }

    function visible(x, y, pad) {
        var hw = W / (2 * cam.z) + (pad || 0);
        var hh = H / (2 * cam.z) + (pad || 0);
        return Math.abs(x - cam.x) < hw && Math.abs(y - cam.y) < hh;
    }

    function drawStars(t) {
        var s = world.stars;
        for (var i = 0; i < s.length; i++) {
            var st = s[i];
            if (!visible(st.x, st.y, 20)) continue;
            var a = st.a * (0.7 + 0.3 * Math.sin(t * 1.4 + st.tw));
            ctx.fillStyle = "rgba(242,235,226," + a.toFixed(3) + ")";
            ctx.fillRect(st.x, st.y, st.r, st.r);
        }
    }

    function drawNebula(t) {
        var n = world.nebulas;
        for (var i = 0; i < n.length; i++) {
            var b = n[i];
            if (!visible(b.x, b.y, b.r)) continue;
            var alpha = 0.13 + 0.05 * Math.sin(t * 0.3 + b.phase);
            var g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
            g.addColorStop(0, rgba(b.rgb, alpha));
            g.addColorStop(0.55, rgba(b.rgb, alpha * 0.45));
            g.addColorStop(1, rgba(b.rgb, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, TAU);
            ctx.fill();
        }
    }

    /* 星域边缘：淡淡一圈虚线，告诉玩家「跑不出去了」 */
    function drawWorldBounds() {
        ctx.save();
        ctx.setLineDash([10, 16]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(201,165,107,0.16)";
        ctx.strokeRect(2, 2, T.worldW - 4, T.worldH - 4);
        ctx.restore();
    }

    function drawBoundary() {
        var b = world.boundary;
        if (!b) return;
        var hw = W / (2 * cam.z) + 60;
        var hh = H / (2 * cam.z) + 60;
        ctx.save();
        ctx.beginPath();
        ctx.rect(cam.x - hw, cam.y - hh, hw * 2, hh * 2);
        ctx.arc(b.x, b.y, b.r, 0, TAU, true);
        ctx.fillStyle = "rgba(120,34,18,0.30)";
        ctx.fill("evenodd");

        var pulse = 0.5 + 0.5 * Math.sin(world.time * 2);
        ctx.setLineDash([14, 12]);
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(255,120,80," + (0.35 + pulse * 0.3).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
    }

    /* ---------------- 星核与航道 ---------------- */

    function drawLinks(t) {
        var ns = world.nodes;
        for (var i = 0; i < ns.length; i++) {
            var a = ns[i];
            for (var k = 0; k < a.links.length; k++) {
                var bid = a.links[k];
                if (bid < a.id) continue;      /* 每条航道只画一次 */
                var b = ns[bid];
                var hot = world.selected === a.id || world.selected === b.id;
                ctx.save();
                ctx.setLineDash([7, 9]);
                ctx.lineDashOffset = hot ? -t * 26 : 0;
                ctx.lineWidth = hot ? 2.4 : 1.4;
                ctx.strokeStyle = hot ? "rgba(255,210,122,0.6)" : "rgba(255,236,205,0.2)";
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
                ctx.restore();
            }
        }
    }

    function drawNodes(t) {
        world.nodes.forEach(function (n) {
            var r = nodeRadius(n.level);
            if (!visible(n.x, n.y, r * 3)) return;
            var col = factionColor(n.owner);
            var rgb = hexToRgb(col);
            var white = { r: 255, g: 255, b: 255 };
            var dark = { r: 26, g: 18, b: 12 };
            var isSel = world.selected === n.id;
            var pulse = n.pulse || 0;

            ctx.save();
            ctx.translate(n.x, n.y);

            /* 外圈：归属色光晕，等级越高越亮 */
            var glow = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * (2.1 + pulse * 1.6));
            glow.addColorStop(0, rgba(rgb, 0.26 + pulse * 0.3));
            glow.addColorStop(1, rgba(rgb, 0));
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(0, 0, r * (2.1 + pulse * 1.6), 0, TAU);
            ctx.fill();

            /* 星核本体 */
            var body = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.15, 0, 0, r);
            body.addColorStop(0, mix(rgb, white, 0.55));
            body.addColorStop(0.65, col);
            body.addColorStop(1, mix(rgb, dark, 0.55));
            ctx.fillStyle = body;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, TAU);
            ctx.fill();

            /* 等级刻度：外圈几段弧 = 几级 */
            ctx.lineWidth = 3;
            ctx.strokeStyle = rgba(rgb, 0.85);
            for (var lv = 0; lv < n.level; lv++) {
                var a0 = -Math.PI / 2 + lv * (TAU / 3) + t * 0.35;
                ctx.beginPath();
                ctx.arc(0, 0, r + 8, a0, a0 + TAU / 3 - 0.35);
                ctx.stroke();
            }

            /* 选中：金色虚线圈 */
            if (isSel) {
                ctx.setLineDash([6, 7]);
                ctx.lineDashOffset = -t * 30;
                ctx.lineWidth = 2;
                ctx.strokeStyle = "rgba(255,210,122,0.9)";
                ctx.beginPath();
                ctx.arc(0, 0, r + 15, 0, TAU);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            /* 本体压制进度 */
            if (n.capT > 0) {
                ctx.lineWidth = 4;
                ctx.strokeStyle = "rgba(255,255,255,0.92)";
                ctx.beginPath();
                ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, n.capT));
                ctx.stroke();
            }
            ctx.restore();

            /* 驻军数字 + 产能（字号按小学生可读性放大） */
            ctx.save();
            ctx.textAlign = "center";
            var g = Math.floor(n.garrison);
            ctx.font = "800 19px system-ui, sans-serif";
            ctx.fillStyle = "rgba(18,12,8,0.75)";
            ctx.fillText(g, n.x + 1, n.y + 6);
            ctx.fillStyle = "#fff6e6";
            ctx.fillText(g, n.x, n.y + 5);

            if (n.owner >= 0) {
                var cap = nodeCapOf(n);
                /* 深色底板：数字压在气泡上也读得清 */
                ctx.fillStyle = "rgba(16,11,8,0.46)";
                ctx.fillRect(n.x - r - 12, n.y + r + 17, r * 2 + 24, save.math ? 41 : 23);
                ctx.font = "600 10.5px system-ui, sans-serif";
                ctx.fillStyle = "rgba(255,240,220,0.62)";
                ctx.fillText("Lv" + n.level + " · 每秒 " + T.nodeRate[n.level].toFixed(1), n.x, n.y + r + 29);

                /* 上限条切成 10 格：一格就是上限的十分之一，剩下几格一眼数得出来 */
                var segs = MATH.capSegments;
                var bw = r * 2.0, gapPx = 2;
                var cw = (bw - gapPx * (segs - 1)) / segs;
                var filled = clamp(n.garrison / cap, 0, 1) * segs;
                for (var si = 0; si < segs; si++) {
                    var bx = n.x - bw / 2 + si * (cw + gapPx);
                    ctx.fillStyle = "rgba(255,240,220,0.16)";
                    ctx.fillRect(bx, n.y + r + 36, cw, 5);
                    var part = clamp(filled - si, 0, 1);
                    if (part > 0) {
                        ctx.fillStyle = rgba(rgb, 0.92);
                        ctx.fillRect(bx, n.y + r + 36, cw * part, 5);
                    }
                }

                /* 数学层：还差多少才满（减法），满了一句话收尾 */
                if (save.math) {
                    var left = Math.max(0, cap - n.garrison);
                    ctx.font = "700 10.5px system-ui, sans-serif";
                    ctx.fillStyle = left <= 0 ? "rgba(255,226,160,0.95)" : "rgba(255,240,220,0.6)";
                    ctx.fillText(left <= 0 ? "满了 " + cap : "还差 " + Math.ceil(left) + " 到 " + cap,
                        n.x, n.y + r + 53);
                }
            } else {
                ctx.font = "600 10.5px system-ui, sans-serif";
                ctx.fillStyle = "rgba(255,240,220,0.42)";
                ctx.fillText("无主 · 不产兵", n.x, n.y + r + 29);
            }
            ctx.restore();

            /* 数学层：本体压上去要多少质量（守军 × 1.15），直接写成不等式 */
            if (save.math && state === "play" && n.owner !== 0 && n.garrison > 0 && n.capT <= 0) {
                var me = getPlayer();
                if (me && me.alive && dist(me.x, me.y, n.x, n.y) < 520) {
                    var need = Math.ceil(n.garrison * T.bodyCapture);
                    var ok = me.mass >= need;
                    ctx.save();
                    ctx.textAlign = "center";
                    ctx.font = "700 11px 'SF Mono', Menlo, Consolas, monospace";
                    ctx.fillStyle = ok ? "rgba(158,255,196,0.95)" : "rgba(255,176,146,0.92)";
                    ctx.fillText("我 " + Math.round(me.mass) + (ok ? " ≥ " : " < ") + need,
                        n.x, n.y - r - 36);
                    ctx.font = "600 9.5px 'SF Mono', Menlo, Consolas, monospace";
                    ctx.fillStyle = "rgba(255,240,220,0.5)";
                    ctx.fillText(Math.floor(n.garrison) + " × " + T.bodyCapture,
                        n.x, n.y - r - 24);
                    ctx.restore();
                }
            }
        });
    }

    function drawFleets(t) {
        world.fleets.forEach(function (f) {
            if (!visible(f.x, f.y, 40)) return;
            var r = clamp(Math.sqrt(f.mass) * 3.2, 5, 18);
            var frgb = hexToRgb(f.color);
            ctx.save();
            var g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 2.4);
            g.addColorStop(0, rgba(frgb, 0.95));
            g.addColorStop(1, rgba(frgb, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(f.x, f.y, r * 2.4, 0, TAU);
            ctx.fill();
            ctx.fillStyle = mix(frgb, { r: 255, g: 255, b: 255 }, 0.55);
            ctx.beginPath();
            ctx.arc(f.x, f.y, r, 0, TAU);
            ctx.fill();
            ctx.fillStyle = "rgba(20,12,8,0.8)";
            ctx.font = "700 11px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(Math.floor(f.mass), f.x, f.y + 4);
            ctx.restore();
        });
    }

    function drawBubbles(t) {
        var bs = world.bubbles;
        for (var i = 0; i < bs.length; i++) {
            var b = bs[i];
            if (!visible(b.x, b.y, 24)) continue;
            var bob = Math.sin(t * 1.8 + b.phase) * 1.6;
            var x = b.x, y = b.y + bob;

            /* 外层柔光：只负责「这里有个会发光的小东西」 */
            var glow = ctx.createRadialGradient(x, y, b.r * 0.4, x, y, b.r * 2.3);
            glow.addColorStop(0, rgba(b.rgb, 0.24));
            glow.addColorStop(1, rgba(b.rgb, 0));
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(x, y, b.r * 2.3, 0, TAU);
            ctx.fill();

            /* 本体必须是实心的，否则边缘会被背景压暗成黑洞 */
            var g = ctx.createRadialGradient(x - b.r * 0.35, y - b.r * 0.4, b.r * 0.08, x, y, b.r);
            g.addColorStop(0, "#fffdf4");
            g.addColorStop(0.3, b.color);
            g.addColorStop(1, mix(b.rgb, WHITE, 0.45));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, b.r, 0, TAU);
            ctx.fill();

            ctx.strokeStyle = "rgba(255,255,255,0.55)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(x, y, b.r * 0.92, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = "rgba(255,255,255,0.9)";
            ctx.beginPath();
            ctx.arc(x - b.r * 0.3, y - b.r * 0.34, b.r * 0.2, 0, TAU);
            ctx.fill();
        }
    }

    function drawPlanets(t) {
        var ps = world.planets.filter(function (p) { return p.alive; });
        ps.sort(function (a, b) {
            /* 玩家永远画在最上层：被大星球盖住会直接玩不下去 */
            if (a.isPlayer) return 1;
            if (b.isPlayer) return -1;
            return a.mass - b.mass;
        });
        var me = getPlayer();

        for (var i = 0; i < ps.length; i++) {
            if (!visible(ps[i].x, ps[i].y, ps[i].r * 3)) continue;
            var p = ps[i];
            var shrink = p.beingEaten ? (1 - 0.32 * p.beingEaten.eatP) : 1;
            var r = p.r * shrink * (1 + p.wobble * 0.13);
            var c = p.rgb;

            /* 光晕 */
            var glow = ctx.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r * 2.1);
            glow.addColorStop(0, rgba(c, 0.26 + p.flash * 0.18));
            glow.addColorStop(1, rgba(c, 0));
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 2.1, 0, TAU);
            ctx.fill();

            /* 本体 */
            var body = ctx.createRadialGradient(
                p.x - r * 0.36, p.y - r * 0.4, r * 0.12,
                p.x, p.y, r
            );
            body.addColorStop(0, mix(c, WHITE, 0.55));
            body.addColorStop(0.45, mix(c, WHITE, 0.08));
            body.addColorStop(1, mix(c, BLACK, 0.55));
            ctx.fillStyle = body;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, TAU);
            ctx.fill();

            /* 表面斑块：让球体看起来是转的 */
            ctx.save();
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, TAU);
            ctx.clip();
            var rot = t * 0.18 * (p.isPlayer ? 1 : 0.7);
            for (var s = 0; s < p.spots.length; s++) {
                var sp = p.spots[s];
                var ang = sp.a + rot;
                var px = p.x + Math.cos(ang) * sp.d * r;
                var py = p.y + Math.sin(ang) * sp.d * r * 0.9;
                ctx.fillStyle = "rgba(24,14,8,0.10)";
                ctx.beginPath();
                ctx.ellipse(px, py, r * sp.s, r * sp.s * 0.72, ang, 0, TAU);
                ctx.fill();
            }
            ctx.restore();

            /* 亮边 + 高光，像个气泡 */
            ctx.strokeStyle = "rgba(255,255,255,0.40)";
            ctx.lineWidth = Math.max(1, r * 0.035);
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 0.97, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = "rgba(255,255,255,0.22)";
            ctx.beginPath();
            ctx.ellipse(p.x - r * 0.34, p.y - r * 0.42, r * 0.26, r * 0.15, -0.6, 0, TAU);
            ctx.fill();

            /* 状态环：能吞的金环，危险的暗红虚线环 */
            if (!p.isPlayer && me && me.alive) {
                if (p.mass >= me.mass * T.eatRatio) {
                    ctx.save();
                    ctx.setLineDash([6, 8]);
                    ctx.lineWidth = 2;
                    ctx.strokeStyle = "rgba(255,107,74," + (0.35 + 0.25 * Math.sin(t * 3 + p.mass)) + ")";
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, r + 7, 0, TAU);
                    ctx.stroke();
                    ctx.restore();
                } else if (me.mass >= p.mass * T.eatRatio) {
                    ctx.save();
                    ctx.lineWidth = 1.6;
                    ctx.strokeStyle = "rgba(224,199,155,0.55)";
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, r + 6, 0, TAU);
                    ctx.stroke();
                    ctx.restore();
                }
            }

            /* 玩家：指针给出的推进方向（画在星球外侧，一眼看出「现在往哪推」） */
            if (p.isPlayer && (input.dirX || input.dirY)) {
                var ix = p.x + input.dirX * (r + 22);
                var iy = p.y + input.dirY * (r + 22);
                ctx.save();
                ctx.strokeStyle = "rgba(127,227,192,0.85)";
                ctx.lineWidth = 3;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(p.x + input.dirX * (r + 12), p.y + input.dirY * (r + 12));
                ctx.lineTo(ix, iy);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(ix, iy, 3.4, 0, TAU);
                ctx.fillStyle = "rgba(127,227,192,0.95)";
                ctx.fill();
                ctx.restore();
            }

            /* 玩家：旋转的虚线金环 */
            if (p.isPlayer) {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(t * 0.6);
                ctx.setLineDash([10, 12]);
                ctx.lineWidth = 2;
                ctx.strokeStyle = "rgba(255,210,122,0.55)";
                ctx.beginPath();
                ctx.arc(0, 0, r + 9, 0, TAU);
                ctx.stroke();
                ctx.restore();
            }

            /* 吞噬进度弧 */
            if (!p.isPlayer && p.eatP > 0 && p.beingEaten) {
                ctx.save();
                ctx.lineWidth = 3;
                ctx.strokeStyle = "rgba(255,210,122,0.9)";
                ctx.beginPath();
                ctx.arc(p.x, p.y, r + 10, -Math.PI / 2, -Math.PI / 2 + TAU * p.eatP);
                ctx.stroke();
                ctx.restore();
            }
            if (p.isPlayer && p.eatP > 0 && p.eatId) {
                ctx.save();
                ctx.lineWidth = 3;
                ctx.strokeStyle = "rgba(255,210,122,0.9)";
                ctx.beginPath();
                ctx.arc(p.x, p.y, r + 10, -Math.PI / 2, -Math.PI / 2 + TAU * p.eatP);
                ctx.stroke();
                ctx.restore();
            }

            drawLabel(p, r);
        }
    }

    function drawLabel(p, r) {
        var inv = 1 / cam.z;
        ctx.save();
        ctx.translate(p.x, p.y - (r + 16) * inv);
        ctx.scale(inv, inv);
        ctx.textAlign = "center";
        ctx.font = "600 13px 'PingFang SC', 'Helvetica Neue', sans-serif";
        ctx.fillStyle = p.isPlayer ? "#ffe9b8" : "rgba(242,235,226,0.9)";
        ctx.fillText(p.name, 0, 0);
        ctx.font = "11px 'SF Mono', Menlo, Consolas, monospace";
        ctx.fillStyle = "rgba(179,160,145,0.9)";
        ctx.fillText(Math.round(p.mass), 0, 14);
        ctx.restore();
    }

    function drawEffects() {
        var i;
        ctx.globalCompositeOperation = "lighter";
        for (i = 0; i < world.parts.length; i++) {
            var p = world.parts[i];
            var a = clamp(p.life / p.max, 0, 1);
            ctx.globalAlpha = a;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.9), 0, TAU);
            ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;

        for (i = 0; i < world.rings.length; i++) {
            var r = world.rings[i];
            var ra = clamp(r.life / r.max, 0, 1);
            ctx.globalAlpha = ra * 0.85;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = 2 + ra * 3;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.r, 0, TAU);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        for (i = 0; i < world.floats.length; i++) {
            var f = world.floats[i];
            var fa = clamp(f.life / f.max, 0, 1);
            var inv = 1 / cam.z;
            ctx.save();
            ctx.translate(f.x, f.y);
            ctx.scale(inv, inv);
            ctx.globalAlpha = fa;
            ctx.font = "700 16px 'SF Mono', Menlo, Consolas, monospace";
            ctx.textAlign = "center";
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, 0, 0);
            ctx.restore();
        }
        ctx.globalAlpha = 1;
    }

    /* 屏幕边缘箭头：告诉玩家「大的在哪、能吃的在哪」 */
    function drawEdgeHints() {
        var me = getPlayer();
        if (!me || !me.alive) return;
        var threat = null, tD = 1e9;
        var prey = null, pD = 1e9;
        world.planets.forEach(function (p) {
            if (p === me || !p.alive) return;
            var d = dist(p.x, p.y, me.x, me.y);
            if (p.mass >= me.mass * T.eatRatio && d < tD) { threat = p; tD = d; }
            if (me.mass >= p.mass * T.eatRatio && d < pD) { prey = p; pD = d; }
        });
        if (threat) edgeArrow(threat, "rgba(255,107,74,0.9)");
        if (prey) edgeArrow(prey, "rgba(224,199,155,0.85)");

        /* 自家星核跑出画面时，在边缘标个点：星域名多了不能靠记忆 */
        world.nodes.forEach(function (n) {
            if (n.owner !== 0) return;
            var sx = (n.x - cam.x) * cam.z + W / 2;
            var sy = (n.y - cam.y) * cam.z + H / 2;
            var m = 46;
            if (sx > m && sx < W - m && sy > m && sy < H - m) return;
            var ang = Math.atan2(sy - H / 2, sx - W / 2);
            var t = Math.min(
                Math.abs(Math.cos(ang)) > 0.0001 ? Math.abs((W / 2 - m) / Math.cos(ang)) : 1e9,
                Math.abs(Math.sin(ang)) > 0.0001 ? Math.abs((H / 2 - m) / Math.sin(ang)) : 1e9
            );
            var ax = W / 2 + Math.cos(ang) * t, ay = H / 2 + Math.sin(ang) * t;
            ctx.save();
            ctx.globalAlpha = 0.82;
            ctx.fillStyle = "#ffd27a";
            ctx.beginPath();
            ctx.arc(ax, ay, 9, 0, TAU);
            ctx.fill();
            ctx.fillStyle = "rgba(26,18,12,0.9)";
            ctx.font = "700 10px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(Math.floor(n.garrison), ax, ay + 3.4);
            ctx.restore();
        });
    }

    function edgeArrow(target, color) {
        var sx = (target.x - cam.x) * cam.z + W / 2;
        var sy = (target.y - cam.y) * cam.z + H / 2;
        var m = 54;
        if (sx > m && sx < W - m && sy > m && sy < H - m) return;

        var cx = W / 2, cy = H / 2;
        var ang = Math.atan2(sy - cy, sx - cx);
        var hw = W / 2 - m, hh = H / 2 - m;
        var cos = Math.cos(ang), sin = Math.sin(ang);
        var t = Math.min(
            Math.abs(cos) > 0.0001 ? Math.abs(hw / cos) : 1e9,
            Math.abs(sin) > 0.0001 ? Math.abs(hh / sin) : 1e9
        );
        var ax = cx + cos * t, ay = cy + sin * t;

        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-7, 7);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-7, -7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        var d = Math.round(dist(target.x, target.y, cam.x, cam.y) / 10);
        ctx.save();
        ctx.textAlign = "center";
        ctx.font = "11px 'SF Mono', Menlo, Consolas, monospace";
        ctx.fillStyle = color;
        ctx.fillText(d + "m", ax - cos * 20, ay - sin * 20 + 4);
        ctx.restore();
    }

    /* ================= HUD ================= */

    function updateHud(dt) {
        if (state !== "play" && state !== "pause" && state !== "ending") return;
        var p = getPlayer();
        if (!p) return;

        els.hudMass.textContent = Math.round(p.mass);
        var ref = level.target || Math.max(p.mass, p.mass * 1.4, maxMass() * 1.1);
        var pct = clamp(p.mass / ref, 0, 1) * 100;
        els.massFill.style.width = pct.toFixed(1) + "%";

        var mine = 0;
        world.nodes.forEach(function (n) { if (n.owner === 0) mine++; });
        els.hudGoal.textContent = "星核 " + mine + " / " + world.nodes.length
            + (mine === world.nodes.length ? " · 全境掌控" : "");

        if (world.sendMode && input.pointer) {
            var wx = cam.x + (input.sx - W / 2) / cam.z;
            var wy = cam.y + (input.sy - H / 2) / cam.z;
            var from = world.selected !== null ? world.nodes[world.selected] : null;
            var hov = nodeAt(wx, wy, 30);
            world.hoverId = (hov && from && hov.id !== from.id && from.links.indexOf(hov.id) >= 0 && hov.owner !== 0)
                ? hov.id : null;
        } else {
            world.hoverId = null;
        }

        syncNodePanel();

        updateRank();

        var cd = p.pulseCd;
        var deg = cd <= 0 ? 360 : (1 - cd / T.pulseCd) * 360;
        els.pulseRing.style.setProperty("--deg", deg.toFixed(0) + "deg");
        els.pulseBtn.classList.toggle("is-cool", cd > 0 || p.mass <= T.minMass * 1.4);

        if (state === "play") {
            hintClock -= dt;
            if (hintClock <= 0) {
                hintClock = 0.25;
                updateHint(p);
            }
        }
    }

    /* 星核面板：跟随选中对象刷新 */
    function syncNodePanel() {
        if (!els.nodePanel) return;
        var n = world && world.selected !== null ? world.nodes[world.selected] : null;
        if (!n || state !== "play") {
            els.nodePanel.hidden = true;
            return;
        }
        els.nodePanel.hidden = false;
        var own = n.owner === 0;
        var col = factionColor(n.owner);
        els.npTitle.textContent = (own ? "我的星核" : n.owner < 0 ? "无主星核" : "敌方星核") + " Lv" + n.level;
        els.npTitle.style.color = col;
        els.npStat.textContent = "驻军 " + Math.floor(n.garrison) + " / " + nodeCapOf(n)
            + " · 每秒 " + T.nodeRate[n.level].toFixed(1);

        var cost = n.level < T.upgradeCost.length ? T.upgradeCost[n.level] : null;
        if (!own) {
            els.npUp.textContent = "培育";
            els.npUp.disabled = true;
            els.npSend.textContent = "投送";
            els.npSend.disabled = true;
            els.npTip.textContent = "夺下它才能经营";
        } else {
            els.npUp.innerHTML = cost === null
                ? "已满级"
                : "培育 <em>" + cost + "</em>";
            els.npUp.disabled = cost === null || n.garrison < cost;
            els.npUp.classList.toggle("is-cant", !!cost && n.garrison < cost);

            var mass = Math.floor(n.garrison * world.sendRatio);
            els.npSend.innerHTML = world.sendMode
                ? "选目标… <em>取消</em>"
                : "投送 <em>" + Math.round(world.sendRatio * 100) + "%</em>";
            els.npSend.disabled = mass < T.fleetMin;
            els.npTip.textContent = world.sendMode
                ? "点相邻星核出兵，路上会被拦截"
                : "Q 换比例 · 点「投送」再点相邻星核";
        }

        /* 算一算：把面板上的百分比、上限、产能直接写成算式 */
        var ma = "", mb = "";
        if (save.math && own) {
            var take = Math.floor(n.garrison * world.sendRatio);
            var pct = Math.round(world.sendRatio * 100);
            var hold = Math.floor(n.garrison) - take;
            ma = "<b>" + Math.floor(n.garrison) + "</b> × <b>" + pct + "%</b> = <b>" + take + "</b> 兵";
            if (hold > 0) ma += "，留 " + hold + " 守家";

            var tgt = world.hoverId !== null ? world.nodes[world.hoverId] : null;
            if (world.sendMode && tgt && tgt.id !== n.id) {
                var def = Math.ceil(tgt.garrison * T.atkEdge);
                var short = def - take;
                ma += "<br>目标 " + Math.ceil(tgt.garrison) + " × " + T.atkEdge + " = " + def;
                ma += short > 0
                    ? "，<i class='np-bad'>还差 " + short + "</i>"
                    : "，<i class='np-ok'>够打</i>";
            }

            if (n.level < 3) {
                var cost = T.upgradeCost[n.level];
                var gain = T.nodeRate[n.level + 1] - T.nodeRate[n.level];
                var back = Math.ceil(cost / gain);
                mb = "培育 <b>" + cost + "</b> 兵 → 每秒 <b>+" + fmtNum(gain) + "</b>"
                    + " · " + cost + " ÷ " + fmtNum(gain) + " ≈ <b>" + back + "</b> 秒回本";
                if (n.garrison < cost) mb += "（还差 " + Math.ceil(cost - n.garrison) + "）";
            } else {
                mb = "已满级 · 每秒 <b>" + T.nodeRate[3].toFixed(1) + "</b>，不再涨";
            }
        }
        els.npMath.hidden = !ma;
        if (ma !== mathCacheA) { els.npMathA.innerHTML = ma; mathCacheA = ma; }
        if (mb !== mathCacheB) { els.npMathB.innerHTML = mb; mathCacheB = mb; }
    }

    /* 去掉多余的小数零：0.80 → 0.8，1.15 保留 */
    function fmtNum(v) {
        return String(Math.round(v * 100) / 100);
    }

    function maxMass() {
        var m = 0;
        world.planets.forEach(function (p) { if (p.alive) m = Math.max(m, p.mass); });
        return m;
    }

    function updateRank() {
        var alive = world.planets.filter(function (p) { return p.alive; });
        alive.sort(function (a, b) { return b.mass - a.mass; });
        var html = "";
        for (var i = 0; i < alive.length; i++) {
            var p = alive[i];
            html += '<li class="' + (p.isPlayer ? "is-me" : "") + '" style="color:' + p.color + '">' +
                "<i></i><span>" + p.name + "</span><em>" + Math.round(p.mass) + "</em></li>";
        }
        if (html !== rankCache) {
            els.rankBox.innerHTML = html;
            rankCache = html;
        }
    }

    function updateHint(p) {
        var threat = null, tD = 1e9;
        var prey = null, pD = 1e9;
        world.planets.forEach(function (o) {
            if (o === p || !o.alive) return;
            var d = dist(p.x, p.y, o.x, o.y);
            if (o.mass >= p.mass * T.eatRatio && d < tD) { threat = o; tD = d; }
            if (p.mass >= o.mass * T.eatRatio && d < pD) { prey = o; pD = d; }
        });

        var txt, cls = "";
        var own = [], best = null, bd = 1e9;
        world.nodes.forEach(function (n) {
            if (n.owner === 0) {
                own.push(n);
                if (n.garrison >= 26) {
                    var d = dist(p.x, p.y, n.x, n.y);
                    if (d < bd) { bd = d; best = n; }
                }
            }
        });

        if (own.length === 0) {
            txt = "把本体压到最近的无主星核上，接管它才有产能";
            cls = "is-warn";
        } else if (threat && tD < 420) {
            txt = save.math
                ? "「" + threat.name + "」" + Math.round(threat.mass) + " ≥ 我 " + Math.round(p.mass)
                    + " × 1.3 = " + Math.ceil(p.mass * T.eatRatio) + "，快跑"
                : "「" + threat.name + "」压过来了，脱身回自家星核收兵";
            cls = "is-warn";
        } else if (best && bd > 260) {
            txt = "星核攒到 " + Math.floor(best.garrison) + " 了，飞回去把它收进本体";
            cls = "is-good";
        } else if (prey && pD < 380 && p.mass > 60) {
            txt = save.math
                ? "「" + prey.name + "」" + Math.round(prey.mass) + " × 1.3 = " + Math.ceil(prey.mass * T.eatRatio)
                    + "，我 " + Math.round(p.mass) + "，能吞"
                : "「" + prey.name + "」可以吞，但先想清楚：吞它值不值得空出星核";
        } else if (world.boundary && dist(p.x, p.y, world.boundary.x, world.boundary.y) > world.boundary.r - p.r * 3) {
            txt = "星云在收缩，圈外每秒都在掉质量";
            cls = "is-warn";
        } else if (p.mass <= T.minMass * 1.6) {
            txt = "质量见底了，先吃气泡补本体，别硬碰";
            cls = "is-warn";
        } else {
            txt = "点星核：培育提产能，投送打相邻 —— 攒和打要轮着来";
            cls = "is-good";
        }
        if (els.hintBar.textContent !== txt) els.hintBar.textContent = txt;
        els.hintBar.classList.toggle("is-warn", cls === "is-warn");
        els.hintBar.classList.toggle("is-good", cls === "is-good");
    }

    function toast(text, ms) {
        els.toastBar.textContent = text;
        els.toastBar.classList.add("on");
        toastTimer = (ms || 2200) / 1000;
    }

    /* ================= 流程 ================= */

    function pauseGame() {
        if (state !== "play") return;
        state = "pause";
        els.pauseOv.hidden = false;
    }

    function resumeGame() {
        if (state !== "pause") return;
        state = "play";
        els.pauseOv.hidden = true;
        last = performance.now();
    }

    function win() {
        if (state !== "play") return;
        state = "ending";
        var secs = elapsed;
        var stars = secs <= level.par2 ? 3 : (secs <= level.par ? 2 : 1);
        save.stars[level.no] = Math.max(save.stars[level.no] || 0, stars);
        save.unlocked = clamp(Math.max(save.unlocked, levelIndex + 2), 1, LEVELS.length);
        persist();
        if (global.GameLimit) global.GameLimit.count("planet-merge");
        Audio.play("win");
        burst(getPlayer().x, getPlayer().y, "#ffd27a", 46, getPlayer().r);
        ring(getPlayer().x, getPlayer().y, getPlayer().r, "#ffd27a", getPlayer().r * 5, 0.9);
        resultTimer = 0.85;
        resultData = {
            win: true,
            title: "星域已清空",
            sub: "全部星核归你，这片星域的经营权到手了。",
            stars: stars,
            secs: secs
        };
        if (gate) { /* 门禁计时保留，不因结算清零 */ }
    }

    function lose() {
        if (state !== "play") return;
        state = "ending";
        Audio.play("lose");
        /* 被吞并也算玩过一局：一局结束就计一次，胜负都算 */
        if (global.GameLimit) global.GameLimit.count("planet-merge");
        resultTimer = 0.75;
        resultData = {
            win: false,
            title: "被吞并了",
            sub: "质量差到 1.3 倍就会被整个吃掉。下一局先躲开大星球，把气泡吃回来。",
            stars: 0,
            secs: elapsed
        };
    }

    var resultData = null;

    function showResult() {
        state = "over";
        els.resultOv.hidden = false;
        els.boundaryWarn.hidden = true;
        els.resultKicker.textContent = resultData.win ? "STAGE CLEAR" : "GAME OVER";
        els.resultTitle.textContent = resultData.title;
        els.resultSub.textContent = resultData.sub;

        var starEls = els.resStars.querySelectorAll("i");
        for (var i = 0; i < starEls.length; i++) {
            starEls[i].classList.toggle("on", i < resultData.stars);
        }

        var mm = Math.floor(resultData.secs / 60);
        var ss = Math.floor(resultData.secs % 60);
        els.resStats.innerHTML =
            "<div>用时<b>" + mm + ":" + (ss < 10 ? "0" : "") + ss + "</b></div>" +
            "<div>吞并星球<b>" + stats.eaten + "</b></div>" +
            "<div>吸收气泡<b>" + stats.absorbed + "</b></div>" +
            "<div>最终质量<b>" + Math.round(getPlayer() ? getPlayer().mass : 0) + "</b></div>";

        if (save.math) {
            var avg = stats.absorbed ? Math.round(stats.absorbMass / stats.absorbed) : 0;
            els.resMath.hidden = false;
            els.resMath.innerHTML =
                "<span>本局数学</span>气泡 " + stats.absorbed + " 个 × 平均 " + avg + " = <b>"
                + Math.round(stats.absorbMass) + "</b> 兵　投送 <b>" + stats.sent + "</b> 次（共 <b>"
                + Math.round(stats.sentMass) + "</b> 兵）　培育 <b>" + stats.up + "</b> 次";
        } else {
            els.resMath.hidden = true;
        }

        els.nextBtn.hidden = !resultData.win || levelIndex >= LEVELS.length - 1;
        els.nextBtn.textContent = levelIndex >= LEVELS.length - 1 ? "回到选关" : "下一片星域 →";
    }

    /* ================= 对外调试接口 ================= */

    global.PM = {
        state: function () { return state; },
        start: function (n) { startLevel(clamp(n - 1, 0, LEVELS.length - 1)); },
        world: function () { return world; },
        player: function () { return getPlayer(); },
        save: function () { return save; },
        win: function () { win(); },
        lose: function () { lose(); }
    };

    function safeInit() {
        try { init(); } catch (err) {
            if (debug) document.title = "ERR " + err.message;
            else throw err;
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", safeInit);
    } else {
        safeInit();
    }
})(window);
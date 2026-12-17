/* 星球吞噬 · 游戏流程、模拟更新与启动 */
(function (global) {
    "use strict";

    var app = global.PLANET;
    var resizeCanvas = app.Render.resizeCanvas;
    var Audio = app.Audio;
    var save = app.State.save;
    var clamp = app.Util.clamp;
    var LEVELS = app.LEVELS;
    var els = app.State.els;
    var persist = app.State.persist;
    var State = app.State;
    var debug = app.State.debug;
    var T = app.TUNE;
    var TAU = app.State.TAU;
    var hexToRgb = app.Util.hexToRgb;
    var radiusOf = app.radiusOf;
    var AUTO = app.State.AUTO;
    var H = app.State.H;
    var W = app.State.W;
    var aliveAIs = app.State.aliveAIs;
    var cam = app.State.cam;
    var getPlayer = app.State.getPlayer;
    var input = app.State.input;
    var selQuery = app.State.selQuery;
    var dist = app.Util.dist;
    var render = app.Render.render;
    var speedOf = app.speedOf;
    var factionColor = app.State.factionColor;
    var nodeCapOf = app.State.nodeCapOf;
    var nodeRadius = app.State.nodeRadius;

    /* ================= 初始化 ================= */

    function init() {
        cacheEls();
        resizeCanvas();
        app.Input.bindEvents({
            usePulse: usePulse,
            pauseGame: pauseGame,
            resumeGame: resumeGame,
            toggleSfx: toggleSfx,
            upgradeNode: upgradeNode,
            cycleRatio: cycleRatio,
            nodeAt: nodeAt,
            doSend: doSend,
            toast: toast,
            syncAudioButtons: syncAudioButtons,
            startLevel: startLevel,
            showMenu: showMenu
        });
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
        State.gate = global.Gate.create({
            everyMinutes: 5,
            challenges: ["quick-math", "poem"],
            kicker: "局间门禁 · 星球吞噬",
            title: "先过一道关卡",
            onLock: function () { State.locked = true; },
            onUnlock: function () { State.locked = false; State.last = performance.now(); }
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
        State.mode = "menu";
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
        State.levelIndex = i;
        State.level = LEVELS[i];
        State.world = createWorld(State.level);
        State.mode = "play";
        if (debug) document.title = "PM L" + State.level.no + " | play";
        State.elapsed = 0;
        State.stats = { absorbed: 0, eaten: 0, absorbMass: 0, sent: 0, sentMass: 0, up: 0 };
        State.combo = 0;
        State.comboT = 0;
        State.comboShown = 0;
        State.shake = 0;
        State.rankCache = "";
        State.mathCacheA = "";
        State.mathCacheB = "";
        State.last = performance.now();

        els.menuOv.hidden = true;
        els.resultOv.hidden = true;
        els.pauseOv.hidden = true;
        els.hud.hidden = false;
        els.boundaryWarn.hidden = true;
        els.comboBar.classList.remove("on");
        els.hudLevel.textContent = (State.level.no < 10 ? "0" : "") + State.level.no + " · " + State.level.name;
        els.hudSub.textContent = State.level.sub;
        toast(State.level.name + " · " + State.level.sub);
        if (State.level.tip) {
            setTimeout(function () {
                if (State.mode === "play" && State.levelIndex === i) toast(State.level.tip, 2600);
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
        if (!State.last) State.last = ts;
        var dt = Math.min((ts - State.last) / 1000, 0.05);
        State.last = ts;

        if (State.mode === "play" && !State.locked && !State.breakPaused && !document.hidden) {
            update(dt);
            State.elapsed += dt;
            if (State.gate) State.gate.tick(dt);
            Audio.tickMusic(dt);
        } else if (State.mode === "ending") {
            updateEffects(dt);
            updateCamera(dt);
        }

        render(ts / 1000);
        updateHud(dt);
        if (selQuery && State.world && State.world.selected === null && State.world.nodes[+selQuery]) {
            State.world.selected = +selQuery;
        }
        if (debug && State.world && State.level) {
            /* ?debug=1 时把关键读数写进标题，方便无头验收直接读 DOM */
            var dp = getPlayer();
            document.title = "PM L" + State.level.no + " | " + State.mode +
                " | m" + Math.round(dp.mass) +
                " | t" + State.elapsed.toFixed(1) +
                " | ai" + aliveAIs();
        }
        requestAnimationFrame(loop);
    }

    /* ================= 更新：世界 ================= */

    function update(dt) {
        var w = State.world;
        w.time += dt;
        State.shake = Math.max(0, State.shake - dt * 3);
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
        var b = State.world.boundary;
        if (!b) return;
        b.t += dt;
        if (b.t > b.delay && b.r > b.min) {
            b.r = Math.max(b.min, b.r - b.speed * dt);
        }
        var outside = false;
        State.world.planets.forEach(function (p) {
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
        var cap = Math.min(State.level.cap, T.maxBubbles);
        State.world.spawnAcc += dt * (State.level.rate || T.bubbleRate);
        while (State.world.spawnAcc >= 1) {
            State.world.spawnAcc -= 1;
            if (State.world.bubbles.length < cap) State.world.bubbles.push(makeBubble(State.world, State.level));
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
            if (State.world.autoPulse) { State.world.autoPulse = false; usePulse(p); }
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
        State.world.planets.forEach(function (o) {
            if (o === p || !o.alive) return;
            var d = dist(p.x, p.y, o.x, o.y);
            if (o.mass >= p.mass * T.eatRatio && d < tD) { threat = o; tD = d; }
            if (p.mass >= o.mass * T.eatRatio && d < pD) { prey = o; pD = d; }
        });
        if (threat && tD < 340) {
            State.world.autoPulse = p.pulseCd <= 0 && tD < 160;
            var fx = p.x * 2 - threat.x, fy = p.y * 2 - threat.y;
            /* 真人边跑边吃：逃跑方向附近有气泡就顺路贴一下 */
            var near = null, nD = 300;
            State.world.bubbles.forEach(function (b) {
                var d = dist(p.x, p.y, b.x, b.y);
                if (d < nD) { nD = d; near = b; }
            });
            if (near) { fx = fx * 0.55 + near.x * 0.45; fy = fy * 0.55 + near.y * 0.45; }
            return { x: fx, y: fy };
        }
        if (prey && pD < 900) return { x: prey.x, y: prey.y };
        var best = null, bD = 1e9;
        State.world.bubbles.forEach(function (b) {
            var d = dist(p.x, p.y, b.x, b.y);
            if (d < bD) { bD = d; best = b; }
        });
        if (best) return { x: best.x, y: best.y };
        return { x: T.worldW / 2, y: T.worldH / 2 };
    }

    /* 附近有能吞的星球时进入「锁定」：短时间提速，否则大星球永远追不上小星球 */
    function updateBoost() {
        State.world.planets.forEach(function (p) {
            p.boost = false;
            if (!p.alive) return;
            for (var i = 0; i < State.world.planets.length; i++) {
                var o = State.world.planets[i];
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
        State.world.planets.forEach(function (p) {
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
        var ps = State.world.planets;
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
                            State.shake = Math.max(State.shake, 0.28);
                            Audio.play("bump");
                        }
                    }
                }
            }
        }

        /* 咬合进度过期：这一帧没接触，就清零 */
        State.world.planets.forEach(function (p) {
            if (!p.alive) return;
            if (p.eatId) {
                var t = null;
                for (var k = 0; k < State.world.planets.length; k++) {
                    if (State.world.planets[k].id === p.eatId) { t = State.world.planets[k]; break; }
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
        State.shake = Math.min(1, State.shake + 0.55);
        Audio.play("devour");

        /* 核心被吞不等于出局：只要还有星核，就在最大的那座重生 */
        if (small.isPlayer) {
            State.stats.eaten = State.stats.eaten;
            if (!tryRebirth(small)) {
                State.world.overKind = "lose";
            }
        } else if (typeof small.faction === "number" && small.faction >= 0) {
            if (big.isPlayer) State.stats.eaten++;
            if (!tryRebirth(small)) {
                if (big.isPlayer) toast(small.name + " 的星核全丢，出局", 2000);
            } else if (big.isPlayer) {
                toast(small.name + " 在别处重建了核心", 1700);
            }
        } else if (big.isPlayer) {
            State.stats.eaten++;
            toast(small.name + " 已吞并", 1500);
        }
    }

    /* ================= 星核与舰队 ================= */

    function nodeAt(x, y, pad) {
        for (var i = 0; i < State.world.nodes.length; i++) {
            var n = State.world.nodes[i];
            if (dist(x, y, n.x, n.y) < nodeRadius(n.level) + (pad || 0)) return n;
        }
        return null;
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
            State.shake = Math.min(1, State.shake + 0.4);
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
            State.stats.up++;
            toast("星核升到 " + n.level + " 级 · 产能 " + T.nodeRate[n.level].toFixed(1) + "/秒", 1800);
        }
        return true;
    }

    function sendFleet(from, to, mass, owner) {
        mass = Math.floor(mass);
        if (!from || !to || mass < T.fleetMin || from.garrison < mass) return false;
        from.garrison -= mass;
        var d = dist(from.x, from.y, to.x, to.y);
        State.world.fleets.push({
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
            State.stats.sent++;
            State.stats.sentMass += mass;
            float(from.x, from.y - 44, "-" + mass, "#ffd9a0", 1.2);
        }
        return true;
    }

    /* 玩家投送：按当前比例抽兵 */
    function doSend(from, to) {
        var mass = Math.floor(from.garrison * State.world.sendRatio);
        if (mass < T.fleetMin) {
            toast("驻军不够编队（至少 " + T.fleetMin + "）", 1400);
            return;
        }
        sendFleet(from, to, mass, 0);
    }

    var RATIOS = [0.25, 0.5, 0.75, 1];
    function cycleRatio() {
        if (!State.world) return;
        var i = RATIOS.indexOf(State.world.sendRatio);
        State.world.sendRatio = RATIOS[(i + 1) % RATIOS.length];
        toast("投送比例 " + Math.round(State.world.sendRatio * 100) + "%", 1000);
        Audio.play("click");
    }

    function resolveFleet(f) {
        var n = State.world.nodes[f.to];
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
        var fs = State.world.fleets;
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
        var ps = State.world.planets;

        /* 星潮：定期抬升全场驻军上限，防止双方都卡在上限上打成僵局 */
        if (State.world.tideN < T.tideMax) {
            State.world.tideT += dt;
            if (State.world.tideT >= T.tideEvery) {
                State.world.tideT -= T.tideEvery;
                State.world.tideN += 1;
                State.world.tideScale *= 1 + T.tideGain;
                State.world.nodes.forEach(function (n) {
                    n.pulse = Math.max(n.pulse || 0, 0.9);
                });
                toast("星潮 · 驻军上限 +" + Math.round(T.tideGain * 100) + "%", 2400);
                Audio.play("unlock");
                State.shake = Math.max(State.shake, 0.35);
            }
        }

        for (var i = 0; i < State.world.nodes.length; i++) {
            var n = State.world.nodes[i];
            if (n.flash > 0) n.flash = Math.max(0, n.flash - dt * 2.2);
            if (n.pulse > 0) n.pulse = Math.max(0, n.pulse - dt * 1.6);

            /* 产出 */
            if (n.owner >= 0 && n.garrison < nodeCapOf(n)) {
                n.garrison = Math.min(nodeCapOf(n), n.garrison + T.nodeRate[Math.min(3, n.level)] * dt);
            }
            /* 圈外掉驻军 */
            var b = State.world.boundary;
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
            for (var j = 0; j < State.world.nodes.length; j++) {
                var hn = State.world.nodes[j];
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
        for (var i = 0; i < State.world.nodes.length; i++) {
            if (State.world.nodes[i].owner === p.faction) mine.push(State.world.nodes[i]);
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
        var total = State.world.nodes.length;
        var mine = 0;
        for (var i = 0; i < total; i++) if (State.world.nodes[i].owner === 0) mine++;
        if (mine === total) return "win";
        var enemyCore = false, enemyNode = false;
        for (var k = 0; k < State.world.planets.length; k++) {
            var p = State.world.planets[k];
            if (!p.isPlayer && p.alive) enemyCore = true;
        }
        for (var j = 0; j < total; j++) if (State.world.nodes[j].owner > 0) enemyNode = true;
        /* 只有「本来就有对手」的关卡才吃这个速胜：教学关必须把无主星核也占完 */
        var hasRival = State.level.ais && State.level.ais.length > 0;
        if (hasRival && !enemyCore && !enemyNode) return "win";
        return null;
    }

    /* ================= 气泡 ================= */

    function updateBubbles(dt) {
        var w = State.world;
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
            State.combo++;
            State.comboT = 1.1;
            State.stats.absorbed++;
            State.stats.absorbMass += b.mass;
            Audio.play("absorb", { step: Math.min(State.combo - 1, 7) });
            float(b.x, b.y, "+" + Math.round(b.mass), "#ffe9b8", 0.8);
            for (var i = 0; i < 4; i++) {
                State.world.parts.push({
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
        State.world.pulse = { x: p.x, y: p.y, r: R, t: 0 };
        ring(p.x, p.y, p.r * 0.7, "#5fe0c4", R, 0.6);
        burst(p.x, p.y, "#5fe0c4", 18, p.r);

        State.world.planets.forEach(function (o) {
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
        State.shake = Math.max(State.shake, 0.3);
    }

    /* ================= AI ================= */

    function updateAI(dt) {
        State.world.planets.forEach(function (p) {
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
        for (var i = 0; i < State.world.nodes.length; i++) {
            if (State.world.nodes[i].owner === f) mine.push(State.world.nodes[i]);
        }
        if (!mine.length) { p.ai.role = "wander"; return; }

        /* 1) 有便宜可占：相邻且守军明显少于自己 */
        var plan = null, best = 0;
        mine.forEach(function (n) {
            n.links.forEach(function (id) {
                var t = State.world.nodes[id];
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
        var b = State.world.boundary;
        var threat = null, tD = 1e9;
        var prey = null, pD = 1e9, pScore = 1e9;

        State.world.planets.forEach(function (o) {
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
            for (var ni = 0; ni < State.world.nodes.length; ni++) {
                var nn = State.world.nodes[ni];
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
        for (var i = 0; i < State.world.bubbles.length; i++) {
            var bb = State.world.bubbles[i];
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
        if (State.comboT > 0) {
            State.comboT -= dt;
            if (State.combo >= 3) {
                els.comboBar.textContent = "连吸 ×" + State.combo;
                els.comboBar.classList.add("on");
                State.comboShown = State.combo;
            }
            if (State.comboT <= 0) {
                els.comboBar.classList.remove("on");
                State.combo = 0;
                State.comboShown = 0;
            }
        }
    }

    function burst(x, y, color, n, spread) {
        var sp = spread || 30;
        for (var i = 0; i < n; i++) {
            var a = Math.random() * TAU;
            var v = 40 + Math.random() * 220;
            State.world.parts.push({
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
            State.world.parts.push({
                x: x, y: y,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v,
                life: 0.28, max: 0.28,
                size: 1.4, color: color
            });
        }
    }

    function ring(x, y, r0, color, r1, life) {
        State.world.rings.push({
            x: x, y: y,
            r: r0,
            to: r1 || r0 * 3,
            color: color,
            life: life || 0.5,
            max: life || 0.5
        });
    }

    function float(x, y, text, color, life) {
        State.world.floats.push({
            x: x, y: y, text: text, color: color,
            life: life || 1, max: life || 1
        });
    }

    function updateEffects(dt) {
        var i;
        for (i = State.world.parts.length - 1; i >= 0; i--) {
            var p = State.world.parts[i];
            p.life -= dt;
            if (p.life <= 0) { State.world.parts.splice(i, 1); continue; }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            var drag = Math.exp(-2.8 * dt);
            p.vx *= drag;
            p.vy *= drag;
        }
        for (i = State.world.rings.length - 1; i >= 0; i--) {
            var r = State.world.rings[i];
            r.life -= dt;
            if (r.life <= 0) { State.world.rings.splice(i, 1); continue; }
            r.r += (r.to - r.r) * Math.min(1, dt * 7);
        }
        for (i = State.world.floats.length - 1; i >= 0; i--) {
            var f = State.world.floats[i];
            f.life -= dt;
            if (f.life <= 0) { State.world.floats.splice(i, 1); continue; }
            f.y -= 34 * dt;
        }
        if (els.toastBar.classList.contains("on")) {
            State.toastTimer -= dt;
            if (State.toastTimer <= 0) els.toastBar.classList.remove("on");
        }
        if (State.resultTimer > 0) {
            State.resultTimer -= dt;
            if (State.resultTimer <= 0) showResult();
        }
    }

    /* ================= HUD ================= */

    function updateHud(dt) {
        if (State.mode !== "play" && State.mode !== "pause" && State.mode !== "ending") return;
        var p = getPlayer();
        if (!p) return;

        els.hudMass.textContent = Math.round(p.mass);
        var ref = State.level.target || Math.max(p.mass, p.mass * 1.4, maxMass() * 1.1);
        var pct = clamp(p.mass / ref, 0, 1) * 100;
        els.massFill.style.width = pct.toFixed(1) + "%";

        var mine = 0;
        State.world.nodes.forEach(function (n) { if (n.owner === 0) mine++; });
        els.hudGoal.textContent = "星核 " + mine + " / " + State.world.nodes.length
            + (mine === State.world.nodes.length ? " · 全境掌控" : "");

        if (State.world.sendMode && input.pointer) {
            var wx = cam.x + (input.sx - W / 2) / cam.z;
            var wy = cam.y + (input.sy - H / 2) / cam.z;
            var from = State.world.selected !== null ? State.world.nodes[State.world.selected] : null;
            var hov = nodeAt(wx, wy, 30);
            State.world.hoverId = (hov && from && hov.id !== from.id && from.links.indexOf(hov.id) >= 0 && hov.owner !== 0)
                ? hov.id : null;
        } else {
            State.world.hoverId = null;
        }

        syncNodePanel();

        updateRank();

        var cd = p.pulseCd;
        var deg = cd <= 0 ? 360 : (1 - cd / T.pulseCd) * 360;
        els.pulseRing.style.setProperty("--deg", deg.toFixed(0) + "deg");
        els.pulseBtn.classList.toggle("is-cool", cd > 0 || p.mass <= T.minMass * 1.4);

        if (State.mode === "play") {
            State.hintClock -= dt;
            if (State.hintClock <= 0) {
                State.hintClock = 0.25;
                updateHint(p);
            }
        }
    }

    /* 星核面板：跟随选中对象刷新 */
    function syncNodePanel() {
        if (!els.nodePanel) return;
        var n = State.world && State.world.selected !== null ? State.world.nodes[State.world.selected] : null;
        if (!n || State.mode !== "play") {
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

            var mass = Math.floor(n.garrison * State.world.sendRatio);
            els.npSend.innerHTML = State.world.sendMode
                ? "选目标… <em>取消</em>"
                : "投送 <em>" + Math.round(State.world.sendRatio * 100) + "%</em>";
            els.npSend.disabled = mass < T.fleetMin;
            els.npTip.textContent = State.world.sendMode
                ? "点相邻星核出兵，路上会被拦截"
                : "Q 换比例 · 点「投送」再点相邻星核";
        }

        /* 算一算：把面板上的百分比、上限、产能直接写成算式 */
        var ma = "", mb = "";
        if (save.math && own) {
            var take = Math.floor(n.garrison * State.world.sendRatio);
            var pct = Math.round(State.world.sendRatio * 100);
            var hold = Math.floor(n.garrison) - take;
            ma = "<b>" + Math.floor(n.garrison) + "</b> × <b>" + pct + "%</b> = <b>" + take + "</b> 兵";
            if (hold > 0) ma += "，留 " + hold + " 守家";

            var tgt = State.world.hoverId !== null ? State.world.nodes[State.world.hoverId] : null;
            if (State.world.sendMode && tgt && tgt.id !== n.id) {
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
        if (ma !== State.mathCacheA) { els.npMathA.innerHTML = ma; State.mathCacheA = ma; }
        if (mb !== State.mathCacheB) { els.npMathB.innerHTML = mb; State.mathCacheB = mb; }
    }

    /* 去掉多余的小数零：0.80 → 0.8，1.15 保留 */
    function fmtNum(v) {
        return String(Math.round(v * 100) / 100);
    }

    function maxMass() {
        var m = 0;
        State.world.planets.forEach(function (p) { if (p.alive) m = Math.max(m, p.mass); });
        return m;
    }

    function updateRank() {
        var alive = State.world.planets.filter(function (p) { return p.alive; });
        alive.sort(function (a, b) { return b.mass - a.mass; });
        var html = "";
        for (var i = 0; i < alive.length; i++) {
            var p = alive[i];
            html += '<li class="' + (p.isPlayer ? "is-me" : "") + '" style="color:' + p.color + '">' +
                "<i></i><span>" + p.name + "</span><em>" + Math.round(p.mass) + "</em></li>";
        }
        if (html !== State.rankCache) {
            els.rankBox.innerHTML = html;
            State.rankCache = html;
        }
    }

    function updateHint(p) {
        var threat = null, tD = 1e9;
        var prey = null, pD = 1e9;
        State.world.planets.forEach(function (o) {
            if (o === p || !o.alive) return;
            var d = dist(p.x, p.y, o.x, o.y);
            if (o.mass >= p.mass * T.eatRatio && d < tD) { threat = o; tD = d; }
            if (p.mass >= o.mass * T.eatRatio && d < pD) { prey = o; pD = d; }
        });

        var txt, cls = "";
        var own = [], best = null, bd = 1e9;
        State.world.nodes.forEach(function (n) {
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
        } else if (State.world.boundary && dist(p.x, p.y, State.world.boundary.x, State.world.boundary.y) > State.world.boundary.r - p.r * 3) {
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
        State.toastTimer = (ms || 2200) / 1000;
    }

    /* ================= 流程 ================= */

    function pauseGame() {
        if (State.mode !== "play") return;
        State.mode = "pause";
        els.pauseOv.hidden = false;
    }

    function resumeGame() {
        if (State.mode !== "pause") return;
        State.mode = "play";
        els.pauseOv.hidden = true;
        State.last = performance.now();
    }

    function win() {
        if (State.mode !== "play") return;
        State.mode = "ending";
        var secs = State.elapsed;
        var stars = secs <= State.level.par2 ? 3 : (secs <= State.level.par ? 2 : 1);
        save.stars[State.level.no] = Math.max(save.stars[State.level.no] || 0, stars);
        save.unlocked = clamp(Math.max(save.unlocked, State.levelIndex + 2), 1, LEVELS.length);
        persist();
        if (global.GameLimit) global.GameLimit.count("planet-merge");
        Audio.play("win");
        burst(getPlayer().x, getPlayer().y, "#ffd27a", 46, getPlayer().r);
        ring(getPlayer().x, getPlayer().y, getPlayer().r, "#ffd27a", getPlayer().r * 5, 0.9);
        State.resultTimer = 0.85;
        resultData = {
            win: true,
            title: "星域已清空",
            sub: "全部星核归你，这片星域的经营权到手了。",
            stars: stars,
            secs: secs
        };
        if (State.gate) { /* 门禁计时保留，不因结算清零 */ }
    }

    function lose() {
        if (State.mode !== "play") return;
        State.mode = "ending";
        Audio.play("lose");
        /* 被吞并也算玩过一局：一局结束就计一次，胜负都算 */
        if (global.GameLimit) global.GameLimit.count("planet-merge");
        State.resultTimer = 0.75;
        resultData = {
            win: false,
            title: "被吞并了",
            sub: "质量差到 1.3 倍就会被整个吃掉。下一局先躲开大星球，把气泡吃回来。",
            stars: 0,
            secs: State.elapsed
        };
    }

    var resultData = null;

    function showResult() {
        State.mode = "over";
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
            "<div>吞并星球<b>" + State.stats.eaten + "</b></div>" +
            "<div>吸收气泡<b>" + State.stats.absorbed + "</b></div>" +
            "<div>最终质量<b>" + Math.round(getPlayer() ? getPlayer().mass : 0) + "</b></div>";

        if (save.math) {
            var avg = State.stats.absorbed ? Math.round(State.stats.absorbMass / State.stats.absorbed) : 0;
            els.resMath.hidden = false;
            els.resMath.innerHTML =
                "<span>本局数学</span>气泡 " + State.stats.absorbed + " 个 × 平均 " + avg + " = <b>"
                + Math.round(State.stats.absorbMass) + "</b> 兵　投送 <b>" + State.stats.sent + "</b> 次（共 <b>"
                + Math.round(State.stats.sentMass) + "</b> 兵）　培育 <b>" + State.stats.up + "</b> 次";
        } else {
            els.resMath.hidden = true;
        }

        els.nextBtn.hidden = !resultData.win || State.levelIndex >= LEVELS.length - 1;
        els.nextBtn.textContent = State.levelIndex >= LEVELS.length - 1 ? "回到选关" : "下一片星域 →";
    }

    /* ================= 对外调试接口 ================= */

    global.PM = {
        state: function () { return State.mode; },
        start: function (n) { startLevel(clamp(n - 1, 0, LEVELS.length - 1)); },
        world: function () { return State.world; },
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

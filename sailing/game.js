/* 碧海扬帆 · 游戏流程、模拟更新与启动 */
(function (global) {
    "use strict";

    var app = global.SAIL;
    var G = app.State.G;
    var T = app.TUNE;
    var Audio = app.Audio;
    var clamp = app.Util.clamp;
    var deg2rad = app.Util.deg2rad;
    var dist = app.Util.dist;
    var headingVec = app.Util.headingVec;
    var normDeg = app.Util.normDeg;
    var rad2deg = app.Util.rad2deg;
    var rightVec = app.Util.rightVec;
    var LEVELS = app.LEVELS;
    var H = app.State.H;
    var W = app.State.W;
    var driveNorm = app.State.driveNorm;
    var keys = app.State.keys;
    var save = app.State.save;
    var writeSave = app.State.writeSave;
    var bearingTo = app.Util.bearingTo;
    var lerp = app.Util.lerp;
    var normRad = app.Util.normRad;
    var turnToward = app.Util.turnToward;
    var State = app.State;
    var MUSIC_KEY = app.State.MUSIC_KEY;
    var MUTE_KEY = app.State.MUTE_KEY;
    var isFrozen = app.State.isFrozen;
    var loadFlag = app.State.loadFlag;
    var loadSave = app.State.loadSave;
    var pointer = app.State.pointer;
    var saveFlag = app.State.saveFlag;
    var buildSea = app.Render.buildSea;
    var drawRose = app.Render.drawRose;
    var render = app.Render.render;
    var setupCanvas = app.Render.setupCanvas;

    /* ---------------- 风 ---------------- */

    function createWindState(cfg) {
        return {
            cfg: cfg,
            fromDeg: cfg.from,
            speed: cfg.speed,
            clock: 0,
            gustFactor: 1,
            gustStage: "calm",     // calm / warn / gust
            warnDone: false,
            gustDone: false,
            toX: 0,
            toY: 0,
            _lastStage: "calm"
        };
    }

    function updateWind(dt) {
        var w = G.wind;
        var cfg = w.cfg;
        w.clock += dt;

        var from = cfg.from;
        if (cfg.shift) {
            from += Math.sin(w.clock / cfg.shiftPeriod * Math.PI * 2) * cfg.shift;
        }
        w.fromDeg = from;

        /* 阵风：周期末尾 dur 秒为阵风，阵风前预警告 */
        var factor = 1;
        var stage = "calm";
        if (cfg.gust) {
            var phase = w.clock % cfg.gust.period;
            var gustStart = cfg.gust.period - cfg.gust.dur;
            var warnStart = gustStart - T.gustWarnSeconds;
            if (phase >= gustStart) {
                var p = (phase - gustStart) / cfg.gust.dur;
                factor = 1 + (cfg.gust.mult - 1) * Math.sin(Math.min(1, p) * Math.PI);
                stage = "gust";
            } else if (phase >= warnStart) {
                stage = "warn";
            }
        }
        w.gustFactor = factor;
        w.gustStage = stage;

        if (stage !== w._lastStage) {
            if (stage === "warn") {
                Audio.play("gust");
                toast("阵风将至，往船尾坐、把帆松一点", 2.6, "warn");
            } else if (stage === "gust") {
                toast("阵风来了！压住船", 1.8, "warn");
            }
            w._lastStage = stage;
        }

        w.speed = cfg.speed * factor;
    }

    /* 船所在位置的实际风速倍率：岛屿下风向会形成风影 */
    function windAt(x, y) {
        var w = G.wind;
        var mult = 1;
        var islands = (G.level && G.level.islands) || [];
        var to = deg2rad(w.fromDeg + 180);       // 风吹去的方向
        var tx = Math.sin(to), ty = -Math.cos(to);

        for (var i = 0; i < islands.length; i++) {
            var s = islands[i];
            var dx = x - s.x, dy = y - s.y;
            var proj = dx * tx + dy * ty;                    // 下风侧为正
            if (proj <= 0) continue;
            var perp = Math.abs(dx * (-ty) + dy * tx);
            var coneLen = s.r * 2.6;
            var coneWide = s.r * 1.05 + proj * 0.28;
            if (proj < coneLen && perp < coneWide) {
                var k = (1 - proj / coneLen) * (1 - perp / coneWide);
                mult = Math.min(mult, 1 - 0.68 * k);
            }
        }

        var calm = (G.level && G.level.calm) || [];
        for (var j = 0; j < calm.length; j++) {
            var c = calm[j];
            var cd = dist(x, y, c.x, c.y);
            if (cd < c.r) {
                var ck = 1 - cd / c.r;
                mult = Math.min(mult, 1 - 0.5 * ck);
            }
        }

        var speed = w.speed * mult;
        return {
            speed: speed,
            x: tx * speed,
            y: ty * speed,
            mult: mult
        };
    }

    /* ---------------- 帆与船体的物理 ----------------
     * 返回当前这一帧的帆况：
     *   awaDeg    视风来向（相对船首，0 = 正前，正 = 右舷来风）
     *   appSpeed  视风速度（节）
     *   alpha     帆的攻角（0..90，90 = 完全兜风）
     *   drive     驱动系数（乘上力系数才是推力）
     *   reverse   帆放到了错误的一侧
     *   luffing   攻角太小，帆在抖
     *   noGo      落在顶风死区
     *   lateral   横向分量（0..1），决定横倾与侧漂
     *   toSide    风吹向的右舷分量方向 -1 / 0 / 1
     * ---------------------------------------------------------- */
    function sailState(heading, speed, boomDeg, windX, windY) {
        var h = headingVec(heading);
        var r = rightVec(heading);

        var vx = h.x * speed, vy = h.y * speed;
        var ax = windX - vx, ay = windY - vy;

        var appSpeed = Math.sqrt(ax * ax + ay * ay);
        var awx = ax * h.x + ay * h.y;      // 前向分量（正 = 顺风）
        var awy = ax * r.x + ay * r.y;      // 右舷分量

        var downDeg = rad2deg(Math.atan2(awy, awx)); // 风吹去的方向（船坐标）
        var awaDeg = normDeg(downDeg + 180);         // 风来的方向（相对船首）

        var delta = normDeg(downDeg - boomDeg);
        var alpha = Math.abs(delta);
        var reverse = false;
        /* 帆被吹到「上风侧」才算背风：攻角超过 90° 说明帆面兜的是背面。
         * 顺风 / 顶风时风吹向几乎与船中线平行，横向分量接近 0，此时左右摆帆
         * 是对称的，不能再拿它的符号去判反向 —— 否则顺风一走就把整片帆判成背风。 */
        if (alpha > 90) { alpha = 180 - alpha; reverse = true; }

        var arad = deg2rad(alpha);
        /* 帆的受力 = 薄翼升力 + 兜风阻力。
         * 但视风从正后方来时（顺风），升力在船首方向上没有分量，只剩兜风 ——
         * 这正是「顺风要把帆放横」的原因，也让横风比顺风更快的常识成立。 */
        var runK = clamp((Math.abs(awaDeg) - 140) / 25, 0, 1);
        var lift = Math.sin(2 * arad) / 2 * (1 - runK);
        var drag = Math.sin(arad);
        var drive = T.liftK * lift + T.dragK * drag;

        if (reverse) drive *= 0.12;

        var luffing = false;
        if (alpha < T.luffDeg) {
            luffing = true;
            drive *= Math.pow(Math.max(0.02, alpha / T.luffDeg), 1.6);
        }

        var awaAbs = Math.abs(awaDeg);
        var noGo = awaAbs < T.noGo;
        if (noGo) {
            var ng = awaAbs / T.noGo;
            drive *= ng * ng * 0.9;
        }

        var lateral = Math.abs(Math.sin(deg2rad(awaDeg)));

        return {
            awaDeg: awaDeg,
            awaAbs: awaAbs,
            appSpeed: appSpeed,
            alpha: alpha,
            drive: drive,
            reverse: reverse,
            luffing: luffing,
            noGo: noGo,
            lateral: lateral,
            toSide: awy > 0.4 ? 1 : (awy < -0.4 ? -1 : 0),
            speed: speed
        };
    }

    /* 在给定航向下搜索力度最大的帆角（用于提示与 AI） */
    function bestBoomFor(heading, speed, wx, wy) {
        var best = 0, bestDrive = -1;
        for (var b = -T.sailMax; b <= T.sailMax; b += 3) {
            var st = sailState(heading, speed, b, wx, wy);
            if (st.drive > bestDrive) { bestDrive = st.drive; best = b; }
        }
        return { boom: best, drive: bestDrive };
    }

    /* ---------------- 关卡装载 ---------------- */

    function makeShip(cfg, wind) {
        var h = deg2rad(cfg.heading);
        var st = sailState(h, 0, 45, 0, 0);
        return {
            x: cfg.x, y: cfg.y,
            heading: h,
            speed: 3,
            boom: 40,
            boomTarget: 40,
            crew: 0,
            heel: 0,
            heelDir: 1,
            flip: 0,
            tack: 0,
            tackSide: 0,
            sailSoundTimer: 0,
            luffSoundTimer: 0,
            trailTimer: 0,
            lastAwaSign: 0,
            finished: false
        };
    }

    function loadLevel(index) {
        var lv = LEVELS[index];
        G.levelIndex = index;
        G.level = lv;
        G.wind = createWindState(lv.wind);
        G.ship = makeShip({ x: lv.start.x, y: lv.start.y, heading: lv.start.heading }, G.wind);
        G.ship.speed = 2;
        /* 开局把帆摆到当前航向好用的角度，但只给七成 —— 玩家一上手就该有速度，
         * 同时帆效环还没满，正好有「再调一点」的动力 */
        var wv0 = windAt(G.ship.x, G.ship.y);
        var bs0 = bestBoomFor(G.ship.heading, G.ship.speed, wv0.x, wv0.y);
        G.ship.boom = G.ship.boomTarget = bs0.boom * 0.7;
        G.elapsed = 0;
        G.trimTime = 0;
        G.bumps = 0;
        G.flipTimer = 0;
        G.particles.length = 0;
        G.goalPulse = 0;
        G.finishedBy = "";
        G.toastText = "";
        G.toastTimer = 0;
        G.hintTimer = 9;
        G.shake = 0;
        G.rival = null;
        G.liveTip = null;
        G.tipCool = {};
        G.coach = null;
        G.coachHide = 0;
        G.rudder = 0;
        G.spdPrev = G.ship.speed;
        G.spdDelta = 0;
        G.snapPulse = 0;
        G.trimEff = 0;
        G.assistBest = bs0;
        G.assistTick = 0.25;
        G.assistState = null;

        if (lv.rival) {
            G.rival = {
                x: lv.start.x - 90,
                y: lv.start.y + 70,
                heading: deg2rad(lv.start.heading),
                speed: 3,
                boom: 30,
                boomBest: 30,
                crew: 0,
                tack: 0,
                think: 0,
                heel: 0,
                trailTimer: 0,
                finished: false
            };
        }

        /* 相机先对准船，避免开局从左上角滑过来 */
        var s = G.ship;
        G.cam.x = clamp(s.x - W / 2, 0, Math.max(0, lv.world.w - W));
        G.cam.y = clamp(s.y - H / 2, 0, Math.max(0, lv.world.h - H));

        G.mode = "countdown";
        G.countdown = 3.2;
        G.countdownN = 4;

        showHud(true);
        updateLevelLabel();
        initCoach(lv);
        hidePanels();
        refreshHud(true);
    }

    /* ---------------- 上手任务（只在该关第一次玩时出现） ----------------
     * 不弹窗、不打断，用一张小卡片列三个动作；做到就打勾。
     * 检查函数签名 (st, ship, eff)，每帧跑一次，成本可以忽略。
     * ------------------------------------------------------------ */

    var COACH_TASKS = {
        1: [
            {
                text: "拖动画面把帆摆进金色扇区（或按 ← →）",
                check: function (st, s) {
                    return alignedToBest(T.trimBand);
                }
            },
            {
                text: "保持帆效 85% 以上 2 秒",
                check: function (st, s, eff) { return eff >= 0.85; },
                hold: 2
            }
        ],
        2: [
            {
                text: "横风更快：把帆收到 60° 以内",
                check: function (st, s, eff) { return Math.abs(s.boom) <= 60 && eff >= 0.82; }
            }
        ],
        3: [
            {
                text: "目标在顶风死区，按 T 抢风",
                check: function (st, s) { return s.tack !== 0; }
            },
            {
                text: "抢风后把帆效保持 80% 以上 1.5 秒",
                check: function (st, s, eff) { return s.tack !== 0 && eff >= 0.8; },
                hold: 1.5
            }
        ],
        4: [
            {
                text: "风摆过来了：跟着风玫瑰把帆往偏的一侧放",
                check: function (st, s, eff) { return eff >= 0.85; }
            }
        ],
        7: [
            {
                text: "阵风来了：按 S 坐船尾，帆松一点卸力",
                check: function (st, s) { return G.wind.gustStage === "gust" && s.crew < -0.5; }
            }
        ]
    };

    function initCoach(lv) {
        var tasks = COACH_TASKS[lv.id];
        if (!tasks || save.coach["l" + lv.id]) {
            paintCoach();
            return;
        }
        G.coach = { list: tasks, index: 0, done: false };
        paintCoach();
    }

    function updateCoach(dt) {
        var c = G.coach;
        if (!c) return;
        if (c.done) {
            G.coachHide -= dt;
            if (G.coachHide <= 0) { G.coach = null; paintCoach(); }
            return;
        }
        var task = c.list[c.index];
        if (!task) return;
        if (!task.check(G.assistState, G.ship, G.trimEff)) {
            c.hold = 0;
            return;
        }
        if (task.hold) {
            c.hold = (c.hold || 0) + dt;
            if (c.hold < task.hold) return;
        }
        c.hold = 0;
        c.index++;
            if (c.index >= c.list.length) {
                c.done = true;
                G.coachHide = 4.5;
                save.coach["l" + G.level.id] = 1;
                writeSave();
                Audio.play("sailFill");
                toast("上手完成：帆的脾气摸清了", 2.2, "ok");
            } else {
            Audio.play("click");
            toast("好，下一步", 1.2, "ok");
        }
        paintCoach();
    }

    function paintCoach() {
        var box = document.getElementById("coachCard");
        var list = document.getElementById("coachList");
        var title = document.getElementById("coachTitle");
        if (!box || !list) return;
        if (!G.coach) { box.hidden = true; return; }

        box.hidden = false;
        if (title) title.textContent = G.coach.done ? "上手完成" : "上手 " + (G.coach.index + 1) + "/" + G.coach.list.length;

        list.innerHTML = "";
        G.coach.list.forEach(function (task, i) {
            var li = document.createElement("li");
            var done = G.coach.done || i < G.coach.index;
            li.className = done ? "is-done" : (i === G.coach.index ? "is-now" : "");
            var mark = document.createElement("i");
            mark.textContent = done ? "✓" : String(i + 1);
            li.appendChild(mark);
            var span = document.createElement("span");
            span.textContent = task.text;
            li.appendChild(span);
            list.appendChild(li);
        });
    }

    /* ---------------- 更新 ---------------- */

    function update(dt) {
        G.clock += dt;
        G.elapsed += dt;
        G.goalPulse += dt;
        if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);
        if (G.hintTimer > 0) G.hintTimer -= dt;
        if (G.toastTimer > 0) {
            G.toastTimer -= dt;
            if (G.toastTimer <= 0) { G.toastText = ""; paintToast(); }
        }

        updateWind(dt);
        updateInput(dt);
        updateShip(dt);
        if (G.rival) updateRival(dt);

        /* 最佳帆角提示：每 0.25 秒重算一次就够，玩家看不出来 */
        G.assistTick -= dt;
        if (G.assistTick <= 0) {
            G.assistTick = 0.25;
            var wa = windAt(G.ship.x, G.ship.y);
            G.assistBest = bestBoomFor(G.ship.heading, G.ship.speed, wa.x, wa.y);
        }

        /* 速度趋势：给玩家「刚才这一手调对了」的即时反馈 */
        G.spdTick -= dt;
        if (G.spdTick <= 0) {
            G.spdTick = 0.3;
            G.spdDelta = G.ship.speed - G.spdPrev;
            G.spdPrev = G.ship.speed;
        }
        if (G.snapPulse > 0) G.snapPulse = Math.max(0, G.snapPulse - dt * 2.2);

        updateLiveTip(dt);
        updateCoach(dt);

        updateParticles(dt);
        updateCamera(dt);
        checkGoal();
        refreshHud(false);
    }

    function updateInput(dt) {
        var s = G.ship;

        /* 键盘调帆：按住 ← → 连续改变目标角 */
        if (keys.left || keys.right) {
            var dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
            s.boomTarget = clamp(s.boomTarget + dir * T.sailKeyRate * dt, -T.sailMax, T.sailMax);
        }

        /* 人位：前后移动 */
        if (keys.fwd || keys.back) {
            var cdir = (keys.fwd ? 1 : 0) - (keys.back ? 1 : 0);
            s.crew = clamp(s.crew + cdir * T.crewRate * dt, -1, 1);
        }

        /* 手动微调舵：按住 Q / E 在自动航向上偏一点，松开自动回正 */
        var rdir = (keys.star ? 1 : 0) - (keys.port ? 1 : 0);
        if (rdir) {
            G.rudder = clamp(G.rudder + rdir * T.rudderRate * dt, -T.rudderBias, T.rudderBias);
        } else if (G.rudder) {
            var back = T.rudderRate * 1.6 * dt;
            G.rudder = Math.abs(G.rudder) <= back ? 0 : G.rudder - (G.rudder > 0 ? back : -back);
        }

        /* 帆的实际角度追随目标角，换舷时自然会慢一拍 */
        var rate = T.sailFollowRate * dt;
        var d = s.boomTarget - s.boom;
        if (Math.abs(d) <= rate) s.boom = s.boomTarget;
        else s.boom += (d > 0 ? rate : -rate);

        /* 帆过中线 = 换舷，给一声响 */
        var signNow = s.boom > 2 ? 1 : (s.boom < -2 ? -1 : 0);
        if (signNow && s.lastAwaSign && signNow !== s.lastAwaSign) {
            Audio.play("tack");
        }
        if (signNow) s.lastAwaSign = signNow;
    }

    /* ---------------- 实时教练 ----------------
     * 只在玩家「明显卡住」时说话，同类提示有冷却，避免刷屏。
     * 正面反馈（满帆）也会给一条，让玩家知道刚才做对了。
     * ------------------------------------------------------------ */

    function nearReef() {
        var s = G.ship, lv = G.level;
        if (!s || !lv || !lv.reefs) return false;
        var hv = headingVec(s.heading);
        for (var i = 0; i < lv.reefs.length; i++) {
            var r = lv.reefs[i];
            var dx = r.x - s.x, dy = r.y - s.y;
            var d = Math.sqrt(dx * dx + dy * dy);
            if (d > r.r + 140 || d < 0.5) continue;
            if ((dx * hv.x + dy * hv.y) / d > 0.5) return true;   // 前方 ±60°
        }
        return false;
    }

    function updateLiveTip(dt) {
        if (G.mode !== "playing") return;
        if (G.hintTimer > 0) { G.liveTip = null; return; }

        var now = G.clock;
        if (G.liveTip && now > G.liveTip.until) G.liveTip = null;

        G.tipTick -= dt;
        if (G.tipTick > 0) return;
        G.tipTick = 0.6;

        var st = G.assistState, s = G.ship, eff = G.trimEff;
        if (!st || !s) return;

        var cand = null;
        if (s.heel > T.heelWarn + 2) {
            cand = { id: "heel", text: "横倾太大：按 S 往船尾坐，帆再松一点卸力", tone: "warn" };
        } else if (st.noGo && s.speed < 1.6) {
            cand = { id: "nogo", text: "顶风走不动：按 T 抢风，沿斜线前进", tone: "warn" };
        } else if (st.reverse) {
            cand = { id: "reverse", text: "帆兜到背面了：往另一边拖，或按 T 换舷", tone: "warn" };
        } else if (st.luffing && s.speed > 0.4) {
            cand = { id: "luff", text: "帆在抖，风从帆边溜走：微调到金色扇区", tone: "warn" };
        } else if (nearReef()) {
            cand = { id: "reef", text: "前头有礁石：提前打舵绕开（Q / E）", tone: "warn" };
        } else if (eff < 0.5 && G.assistBest && Math.abs(s.boom - G.assistBest.boom) > 20) {
            cand = { id: "off", text: "帆位偏得多：拖到船边的金色扇区里", tone: "warn" };
        } else if (eff > 0.9 && alignedToBest(T.trimBand + 2)) {
            cand = { id: "full", text: "满帆！帆效 " + Math.round(eff * 100) + "%，保持住", tone: "ok" };
        }

        if (!cand) return;
        if (G.liveTip && G.liveTip.id === cand.id) {
            G.liveTip.until = now + 3.5;
            return;
        }
        if (now < (G.tipCool[cand.id] || 0)) return;
        G.tipCool[cand.id] = now + (cand.id === "full" ? 18 : T.tipCooldown);
        G.liveTip = { id: cand.id, text: cand.text, tone: cand.tone, until: now + 5.5 };
    }

    /* 帆位仪表的一行判定：告诉玩家「现在怎么样、下一步怎么调」。
     * 注意帆角是有符号的（正 = 右舷）：比较时要看「离中线的距离」，
     * 不能直接相减，否则左舷的帆会把「放」说成「收」。 */
    function trimAdvice() {
        var st = G.assistState, s = G.ship, best = G.assistBest;
        if (!st || !s) return { cls: "", text: "调帆找金色区" };
        var eff = driveNorm(st);

        if (st.noGo && s.speed < 1.6) return { cls: "is-bad", text: "顶风死区 · 按 T 抢风" };
        if (st.reverse) return { cls: "is-bad", text: "帆兜反面 · 往另一侧摆" };
        if (s.heel > T.heelWarn + 3) return { cls: "is-warn", text: "横倾过大 · 按 S 坐船尾" };
        if (Math.abs(s.boom) < 6) return { cls: "is-warn", text: "帆在中线 · 往两侧摆开" };

        if (best) {
            var mag = Math.abs(s.boom), bmag = Math.abs(best.boom);
            var symmetric = st.awaAbs >= 150;
            var wrongSide = !symmetric && (s.boom >= 0) !== (best.boom >= 0);
            var gap = bmag - mag;                 // 正 = 还要往外放，负 = 还要往里收

            if (wrongSide) return { cls: "is-warn", text: "帆在另一侧 · 摆到金色区" };
            if (gap > T.trimBand) return { cls: "is-warn", text: "再放 " + Math.round(gap) + "° 到金色区" };
            if (gap < -T.trimBand) return { cls: "is-warn", text: "再收 " + Math.round(-gap) + "° 到金色区" };
        }
        if (st.luffing) return { cls: "is-warn", text: "帆在抖 · 微调到金色区" };
        if (eff >= 0.86) return { cls: "is-good", text: "帆位正好 · 吃满风" };
        if (best && Math.abs(Math.abs(best.boom) - Math.abs(s.boom)) > 4) {
            var d2 = Math.abs(best.boom) - Math.abs(s.boom);
            return { cls: "", text: (d2 > 0 ? "再放 " : "再收 ") + Math.round(Math.abs(d2)) + "° 更满" };
        }
        return { cls: "", text: "差一点 · 再微调" };
    }

    /* 帆角是否落在最佳帆角的容差内（顺风时两侧对称，只看张开程度） */
    function alignedToBest(tol) {
        var s = G.ship, best = G.assistBest;
        if (!s || !best) return true;
        var symmetric = G.assistState && G.assistState.awaAbs >= 150;
        if (symmetric) return Math.abs(Math.abs(s.boom) - Math.abs(best.boom)) <= tol;
        return (s.boom >= 0) === (best.boom >= 0) && Math.abs(s.boom - best.boom) <= tol;
    }

    function updateShip(dt) {
        var s = G.ship;
        var w = windAt(s.x, s.y);
        var st = sailState(s.heading, s.speed, s.boom, w.x, w.y);
        G.assistState = st;

        /* 自动舵：默认朝目标，抢风模式则沿风来向 ±48° */
        var tgtHeading = desiredHeading(s);
        var turn = T.turnRate * (1 - s.crew * 0.2);
        s.heading = turnToward(s.heading, tgtHeading, turn * dt);
        s.heading = normRad(s.heading);

        /* 横倾：横风最狠；人站船尾能压住，站船头压不住 */
        var resist = 1 - s.crew * 0.35;            // 船尾 crew=-1 → 1.35
        var heelTarget = st.drive * Math.pow(st.appSpeed, 1.5) * T.heelK * st.lateral / Math.max(0.5, resist);
        heelTarget *= (G.flipTimer > 0 ? 0.4 : 1);
        s.heel = lerp(s.heel, Math.min(60, heelTarget), Math.min(1, dt * 2.2));
        if (st.toSide !== 0) s.heelDir = st.toSide;

        /* 效率上限：横倾太大要掉力 */
        var heelPenalty = 1;
        if (s.heel > T.heelWarn) {
            heelPenalty = 1 - (s.heel - T.heelWarn) / (T.heelFlip - T.heelWarn) * 0.55;
        }

        /* 完美配帆：连续高效 2 秒，给一点速度奖励。要求帆角真的在金色区里，
         * 不能靠「帆效曲线顶部很平」蒙过去 */
        var eff = driveNorm(st);
        G.trimEff = eff;
        var aligned = alignedToBest(T.trimBand);
        if (eff > 0.88 && aligned && s.speed > 1) G.trimTime += dt;
        else G.trimTime = Math.max(0, G.trimTime - dt * 2);
        var trimBonus = G.trimTime > 2 ? 1.06 : 1;

        /* 推力与阻力 */
        var thrust = st.drive * T.forceK * Math.pow(st.appSpeed / 10, 1.6) *
            heelPenalty * trimBonus * (1 + s.crew * 0.07);
        if (G.flipTimer > 0) thrust *= 0.15;

        var drag = s.speed * s.speed / T.hullDrag + T.baseDrag;
        s.speed = Math.max(0, s.speed + (thrust - drag) * dt);

        /* 侧漂：横风时被推到下风侧，人站船头能顶住一点 */
        var leeway = st.lateral * st.drive * T.leewayK * (1 - s.crew * 0.3) * s.speed;
        var hv = headingVec(s.heading);
        var rv = rightVec(s.heading);
        var latSign = st.toSide;
        var mul = T.pxPerKnot;

        s.x += (hv.x * s.speed + rv.x * latSign * leeway) * dt * mul;
        s.y += (hv.y * s.speed + rv.y * latSign * leeway) * dt * mul;

        /* 压不住船：横倾冲破阈值 */
        if (s.heel > T.heelFlip && G.flipTimer <= 0) {
            triggerFlip();
        }
        if (G.flipTimer > 0) {
            G.flipTimer -= dt;
            if (G.flipTimer <= 0) {
                G.flipTimer = 0;
                toast("船稳住了，继续走", 1.4, "ok");
            }
        }

        /* 撞岸、撞礁、擦边 */
        handleCollisions(dt);

        /* 帆的反馈音 */
        s.sailSoundTimer -= dt;
        s.luffSoundTimer -= dt;
        if (st.luffing && s.luffSoundTimer <= 0 && s.speed > 0.5) {
            s.luffSoundTimer = 0.55;
            Audio.play("sailLuff");
        }
        if (!st.luffing && eff > 0.9 && s.sailSoundTimer <= 0) {
            s.sailSoundTimer = 2.4;
            Audio.play("sailFill");
        }

        /* 横倾警报 */
        if (s.heel > T.heelWarn && G.warnTimer <= 0) {
            G.warnTimer = 1.6;
            Audio.play("heelWarn");
            toast("横倾过大！按 S 往船尾坐", 1.6, "warn");
        }
        G.warnTimer -= dt;

        /* 顶风死区不再弹 toast：顶部教练条会持续给出「按 T 抢风」，
         * 两处同时说话反而互相打架。 */

        /* 尾迹 */
        s.trailTimer -= dt;
        if (s.speed > 1.5 && s.trailTimer <= 0) {
            s.trailTimer = 0.045;
            spawnTrail(s.x, s.y, s.heading, s.speed, st);
        }
    }

    function triggerFlip() {
        var s = G.ship;
        G.flipTimer = 2.2;
        s.speed *= 0.3;
        s.heel = T.heelFlip * 0.55;
        // 帆被吹到顺风侧松掉，玩家得重新调
        s.boomTarget = clamp(s.boom + (s.heelDir > 0 ? 34 : -34), -T.sailMax, T.sailMax);
        G.shake = 14;
        spawnBurst(s.x, s.y, 26, "rgba(224,199,155,0.8)", 90);
        Audio.play("flip");
        toast("被阵风压翻了！2 秒后重新起航", 2.2, "bad");
    }

    function desiredHeading(s) {
        var lv = G.level;
        var goalB = bearingTo(s.x, s.y, lv.goal.x, lv.goal.y);

        /* 已经很近了就直接冲，不再斜着走 */
        if (s.tack !== 0 && dist(s.x, s.y, lv.goal.x, lv.goal.y) < 260) {
            s.tack = 0;
        }
        /* 目标已经脱离死区，自动切回直航 */
        if (s.tack !== 0 && Math.abs(normDeg(goalB - G.wind.fromDeg)) > T.noGo + 26) {
            s.tack = 0;
        }

        if (s.tack === 0) return deg2rad(goalB + G.rudder);
        return deg2rad(G.wind.fromDeg + s.tack * T.tackOffset + G.rudder * 0.6);
    }

    /* 抢风按钮：0 → 贴近目标那一侧 → 另一侧 → 回直航 */
    function pressTack() {
        var s = G.ship;
        if (G.mode !== "playing" || !s) return;
        var lv = G.level;
        var goalB = bearingTo(s.x, s.y, lv.goal.x, lv.goal.y);
        var toGoalSide = normDeg(goalB - G.wind.fromDeg) >= 0 ? 1 : -1;

        if (s.tack === 0) {
            s.tack = toGoalSide;
        } else if (s.tack === toGoalSide) {
            s.tack = -toGoalSide;
        } else {
            s.tack = 0;
        }

        /* 换舷的同时把帆摆到当前航向的吃风角，代价是帆要扫过中线 */
        var nextHeading = deg2rad(s.tack === 0 ? goalB : G.wind.fromDeg + s.tack * T.tackOffset);
        var wa = windAt(s.x, s.y);
        var best = bestBoomFor(nextHeading, s.speed, wa.x, wa.y);
        s.boomTarget = best.boom;

        Audio.play("tack");
        var label = s.tack === 0 ? "回到直航" : (s.tack > 0 ? "右舷抢风" : "左舷抢风");
        toast("换舷：" + label, 1.6, "ok");
    }

    /* ---------------- 碰撞 ---------------- */

    function handleCollisions(dt) {
        var s = G.ship;
        var lv = G.level;
        var changed = false;

        /* 岛/沙滩：软一点，只是蹭掉速度 */
        for (var i = 0; i < lv.islands.length; i++) {
            var isl = lv.islands[i];
            var d = dist(s.x, s.y, isl.x, isl.y);
            var need = isl.r + 18;
            if (d < need) {
                var nx = (s.x - isl.x) / (d || 1);
                var ny = (s.y - isl.y) / (d || 1);
                s.x = isl.x + nx * need;
                s.y = isl.y + ny * need;
                s.speed *= 0.55;
                G.shake = 8;
                toast("蹭上沙滩了，速度掉了一半", 1.6, "warn");
                spawnBurst(s.x, s.y, 12, "rgba(224,206,170,0.7)", 60);
                changed = true;
            }
        }

        /* 礁石：硬一点，水花 + 画面震 */
        for (var j = 0; j < lv.reefs.length; j++) {
            var rf = lv.reefs[j];
            var rd = dist(s.x, s.y, rf.x, rf.y);
            var rneed = rf.r + 14;
            if (rd < rneed) {
                var rx = (s.x - rf.x) / (rd || 1);
                var ry = (s.y - rf.y) / (rd || 1);
                s.x = rf.x + rx * rneed;
                s.y = rf.y + ry * rneed;
                if (G.bumpTimer > 0) return;
                G.bumpTimer = 0.7;
                s.speed *= T.reefHit;
                G.shake = 12;
                G.bumps++;
                Audio.play("reef");
                toast("撞上礁石！速度掉了七成", 1.8, "bad");
                spawnBurst(s.x, s.y, 22, "rgba(240,232,214,0.85)", 110);
                changed = true;
            }
        }
        G.bumpTimer = Math.max(0, (G.bumpTimer || 0) - dt);

        /* 世界边界：外面是岸 */
        var pad = 16;
        if (s.x < pad) { s.x = pad; s.speed *= 0.8; changed = true; }
        if (s.y < pad) { s.y = pad; s.speed *= 0.8; changed = true; }
        if (s.x > lv.world.w - pad) { s.x = lv.world.w - pad; s.speed *= 0.8; changed = true; }
        if (s.y > lv.world.h - pad) { s.y = lv.world.h - pad; s.speed *= 0.8; changed = true; }
        if (changed && G.warnTimer <= -1) {
            G.warnTimer = 2;
            toast("前面是海岸线，调头", 1.4, "warn");
        }
    }

    /* ---------------- 对手 ---------------- */

    function updateRival(dt) {
        var r = G.rival;
        var lv = G.level;
        var w = windAt(r.x, r.y);

        r.think -= dt;
        if (r.think <= 0) {
            r.think = 0.35;
            var goalB = bearingTo(r.x, r.y, lv.goal.x, lv.goal.y);
            var away = Math.abs(normDeg(goalB - G.wind.fromDeg));
            if (away < T.noGo + 10 && dist(r.x, r.y, lv.goal.x, lv.goal.y) > 300) {
                r.tack = normDeg(goalB - G.wind.fromDeg) >= 0 ? 1 : -1;
            } else {
                r.tack = 0;
            }
            r.crew = G.wind.gustFactor > 1.2 ? -1 : 0.2;
            var probeHeading = r.tack === 0 ? deg2rad(goalB) : deg2rad(G.wind.fromDeg + r.tack * T.tackOffset);
            r.boomBest = bestBoomFor(probeHeading, r.speed, w.x, w.y).boom;
        }

        var tgt = r.tack === 0
            ? deg2rad(bearingTo(r.x, r.y, lv.goal.x, lv.goal.y))
            : deg2rad(G.wind.fromDeg + r.tack * T.tackOffset);
        r.heading = turnToward(r.heading, tgt, T.turnRate * dt);
        r.heading = normRad(r.heading);

        var d = r.boomBest - r.boom;
        var rate = T.sailFollowRate * dt * 1.5;
        r.boom = Math.abs(d) <= rate ? r.boomBest : r.boom + (d > 0 ? rate : -rate);

        var st = sailState(r.heading, r.speed, r.boom, w.x, w.y);
        var thrust = st.drive * T.forceK * Math.pow(st.appSpeed / 10, 1.6) * T.rivalRate;
        var drag = r.speed * r.speed / T.hullDrag + T.baseDrag;
        r.speed = Math.max(0, r.speed + (thrust - drag) * dt);

        var hv = headingVec(r.heading);
        var rv = rightVec(r.heading);
        var leeway = st.lateral * st.drive * T.leewayK * r.speed;
        r.x += (hv.x * r.speed + rv.x * st.toSide * leeway) * dt * T.pxPerKnot;
        r.y += (hv.y * r.speed + rv.y * st.toSide * leeway) * dt * T.pxPerKnot;
        r.heel = lerp(r.heel, Math.min(40, st.drive * Math.pow(st.appSpeed, 1.5) * T.heelK * st.lateral), dt * 2);

        r.trailTimer -= dt;
        if (r.speed > 1.5 && r.trailTimer <= 0) {
            r.trailTimer = 0.08;
            spawnTrail(r.x, r.y, r.heading, r.speed, st, true);
        }

        if (!r.finished && dist(r.x, r.y, lv.goal.x, lv.goal.y) < lv.goal.r + T.finishR) {
            r.finished = true;
            if (G.mode === "playing") {
                G.finishedBy = "rival";
                toast("对手先到终点了！", 2.4, "warn");
            }
        }
    }

    /* ---------------- 粒子 ---------------- */

    function spawn(x, y, vx, vy, life, r, color, kind) {
        if (G.particles.length > 340) G.particles.shift();
        G.particles.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, r: r, c: color, k: kind || "dot" });
    }

    function spawnTrail(x, y, heading, speed, st, isRival) {
        var hv = headingVec(heading);
        var bx = x - hv.x * 24;
        var by = y - hv.y * 24;
        var rv = rightVec(heading);
        var spread = (Math.random() - 0.5) * 14;
        var drifts = st ? st.toSide : 0;
        var col = isRival ? "rgba(160,206,190,0.42)" : "rgba(232,246,238,0.44)";
        spawn(bx + rv.x * spread, by + rv.y * spread,
            -hv.x * speed * 0.6 + (Math.random() - 0.5) * 8 + rv.x * drifts * 6,
            -hv.y * speed * 0.6 + (Math.random() - 0.5) * 8 + rv.y * drifts * 6,
            1.0 + Math.random() * 0.6, 1.4 + Math.random() * 2.2, col, "foam");
    }

    function spawnBurst(x, y, n, color, force) {
        for (var i = 0; i < n; i++) {
            var a = Math.random() * Math.PI * 2;
            var sp = force * (0.3 + Math.random() * 0.8);
            spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp,
                0.6 + Math.random() * 0.7, 2 + Math.random() * 4, color, "spray");
        }
    }

    function updateParticles(dt) {
        for (var i = G.particles.length - 1; i >= 0; i--) {
            var p = G.particles[i];
            p.life -= dt;
            if (p.life <= 0) { G.particles.splice(i, 1); continue; }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vx *= 0.965;
            p.vy *= 0.965;
            if (p.k === "foam") p.r += dt * 0.9;
        }
    }

    /* ---------------- 相机 ---------------- */

    function updateCamera(dt) {
        var s = G.ship;
        var lv = G.level;
        var lead = headingVec(s.heading);
        var tx = s.x + lead.x * 30 - W / 2;
        var ty = s.y + lead.y * 30 - H / 2;
        var k = Math.min(1, dt * 3.2);
        G.cam.x = lerp(G.cam.x, tx, k);
        G.cam.y = lerp(G.cam.y, ty, k);
        G.cam.x = clamp(G.cam.x, 0, Math.max(0, lv.world.w - W));
        G.cam.y = clamp(G.cam.y, 0, Math.max(0, lv.world.h - H));
    }

    /* ---------------- 终点 ---------------- */

    function checkGoal() {
        if (G.mode !== "playing") return;
        var s = G.ship;
        var lv = G.level;
        if (dist(s.x, s.y, lv.goal.x, lv.goal.y) < lv.goal.r + T.finishR) {
            finishLevel();
        }
    }

    function finishLevel() {
        var lv = G.level;
        var s = G.ship;
        var t = G.elapsed;
        var stars = t <= lv.par ? 3 : (t <= lv.par2 ? 2 : 1);
        var key = String(lv.id);

        var prevStars = save.stars[key] || 0;
        var prevBest = save.best[key] || 0;
        var isBest = !prevBest || t < prevBest;
        if (stars > prevStars) save.stars[key] = stars;
        if (isBest) save.best[key] = Math.round(t * 10) / 10;
        writeSave();

        G.mode = "result";
        G.finishedBy = G.finishedBy || "player";

        G.shake = 10;
        spawnBurst(s.x, s.y, 70, "rgba(224,199,155,0.95)", 150);
        spawnBurst(s.x, s.y, 30, "rgba(255,245,220,0.95)", 90);
        Audio.play("finish");

        try { if (window.GameLimit) window.GameLimit.count("sailing"); } catch (e) { /* 存档异常不影响游戏 */ }

        showResult({ stars: stars, time: t, isBest: isBest, prevBest: prevBest, finishedBy: G.finishedBy });
        refreshLevelGrid();
    }

    /* ---------------- HUD ---------------- */

    var hud = {};
    var hudTimer = 0;

    function cacheHud() {
        hud.panel = document.getElementById("hud");
        hud.levelName = document.getElementById("hudLevel");
        hud.levelSub = document.getElementById("hudSub");
        hud.time = document.getElementById("hudTime");
        hud.dist = document.getElementById("hudDist");
        hud.speed = document.getElementById("hudSpeed");
        hud.effNum = document.getElementById("effNum");
        hud.effRing = document.getElementById("effRing");
        hud.heelFill = document.getElementById("heelFill");
        hud.heelNum = document.getElementById("heelNum");
        hud.windTxt = document.getElementById("windTxt");
        hud.crewDots = document.querySelectorAll(".crew-dot");
        hud.toast = document.getElementById("toastBar");
        hud.hint = document.getElementById("hintBar");
        hud.trim = document.getElementById("trimChip");
        hud.rivalRow = document.getElementById("rivalRow");
        hud.rivalTxt = document.getElementById("rivalTxt");
        hud.tackChip = document.getElementById("tackChip");
        hud.dbg = document.getElementById("dbgOut");
        hud.trimBox = document.getElementById("trimBox");
        hud.trimDeg = document.getElementById("trimDeg");
        hud.trimBest = document.getElementById("trimBest");
        hud.trimNow = document.getElementById("trimNow");
        hud.trimMsg = document.getElementById("trimMsg");
        hud.spdTrend = document.getElementById("spdTrend");
        hud.rudderChip = document.getElementById("rudderChip");
        hud.coachCard = document.getElementById("coachCard");
    }

    function showHud(on) {
        if (hud.panel) hud.panel.hidden = !on;
    }

    function fmtTime(t) {
        var m = Math.floor(t / 60);
        var s = Math.floor(t % 60);
        var ds = Math.floor((t * 10) % 10);
        return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s + "." + ds;
    }

    function updateLevelLabel() {
        if (!hud.levelName) return;
        var lv = G.level;
        hud.levelName.textContent = lv.id + " · " + lv.name;
        hud.levelSub.textContent = lv.sub;
        /* 开头几秒显示本关目标，之后提示条交给实时教练 */
        if (hud.hint) {
            hud.hint.textContent = lv.hint || "";
            hud.hint.classList.remove("is-warn");
            hud.hint.classList.add("is-on");
        }
    }

    function refreshHud(force) {
        hudTimer -= 0.016;
        if (!force && hudTimer > 0) return;
        hudTimer = 0.08;

        var s = G.ship;
        if (!s || !G.level) return;
        var st = G.assistState || { drive: 0, appSpeed: 0 };

        if (hud.time) {
            if (G.mode === "playing" || G.mode === "countdown") {
                hud.time.textContent = fmtTime(G.elapsed);
                hud.time.classList.toggle("is-over", G.elapsed > G.level.par2);
            }
        }
        if (hud.dist) {
            hud.dist.textContent = Math.round(dist(s.x, s.y, G.level.goal.x, G.level.goal.y)) + "";
        }
        if (hud.speed) hud.speed.textContent = s.speed.toFixed(1);

        var eff = driveNorm(st);
        if (hud.effNum) hud.effNum.textContent = Math.round(eff * 100) + "%";
        if (hud.effRing) {
            hud.effRing.style.setProperty("--pct", (eff * 100).toFixed(0) + "%");
            hud.effRing.classList.toggle("is-good", eff > 0.85);
            hud.effRing.classList.toggle("is-bad", eff < 0.25);
        }
        if (hud.heelFill) {
            var hp = clamp(s.heel / 60, 0, 1);
            hud.heelFill.style.width = (hp * 100).toFixed(1) + "%";
            hud.heelFill.classList.toggle("is-warn", s.heel > T.heelWarn);
            hud.heelFill.classList.toggle("is-danger", s.heel > T.heelFlip - 6);
        }
        if (hud.heelNum) hud.heelNum.textContent = Math.round(s.heel) + "°";
        if (hud.windTxt) {
            var knots = Math.round(G.wind.speed);
            hud.windTxt.textContent = windName(G.wind.fromDeg) + " " + knots + " 节";
        }
        if (hud.crewDots && hud.crewDots.length === 5) {
            var active = Math.round((s.crew + 1) / 2 * 4);
            for (var i = 0; i < 5; i++) {
                hud.crewDots[i].classList.toggle("is-on", i === active);
            }
        }
        if (hud.trim) {
            var onTrim = G.trimTime > 2;
            hud.trim.classList.toggle("is-on", onTrim);
        }
        if (hud.tackChip) {
            var label = s.tack === 0 ? "直航" : (s.tack > 0 ? "右舷抢风" : "左舷抢风");
            hud.tackChip.textContent = label;
            hud.tackChip.classList.toggle("is-tack", s.tack !== 0);
        }
        if (hud.rudderChip) {
            var onR = Math.abs(G.rudder) > 2;
            hud.rudderChip.hidden = !onR;
            if (onR) {
                hud.rudderChip.textContent = "舵 " + (G.rudder > 0 ? "右 " : "左 ") + Math.round(Math.abs(G.rudder)) + "°";
            }
        }

        /* 帆位仪表：金色带 = 最佳帆角，白针 = 现在的帆角，一行字说明该往哪调 */
        if (hud.trimNow && G.assistBest) {
            var span = T.sailMax * 2;
            hud.trimNow.style.left = ((s.boom + T.sailMax) / span * 100).toFixed(1) + "%";
            var b0 = (G.assistBest.boom - T.trimBand + T.sailMax) / span * 100;
            hud.trimBest.style.left = b0.toFixed(1) + "%";
            hud.trimBest.style.width = (T.trimBand * 2 / span * 100).toFixed(1) + "%";
            if (hud.trimDeg) {
                hud.trimDeg.textContent = Math.round(Math.abs(s.boom)) + "°" +
                    (s.boom > 1 ? "右" : (s.boom < -1 ? "左" : ""));
            }
            var adv = trimAdvice();
            if (hud.trimMsg) hud.trimMsg.textContent = adv.text;
            if (hud.trimBox) hud.trimBox.className = "trim-box" + (adv.cls ? " " + adv.cls : "");
        }

        if (hud.spdTrend) {
            var d = G.spdDelta;
            var up = d > 0.12, down = d < -0.12;
            hud.spdTrend.textContent = up ? "▲" : (down ? "▼" : "–");
            hud.spdTrend.className = "spd-trend" + (up ? " is-up" : (down ? " is-down" : ""));
        }

        if (hud.rivalRow && G.rival) {
            hud.rivalRow.hidden = false;
            var rd = Math.round(dist(G.rival.x, G.rival.y, G.level.goal.x, G.level.goal.y));
            hud.rivalTxt.textContent = G.rival.finished ? "已到达" : rd + "";
        } else if (hud.rivalRow) {
            hud.rivalRow.hidden = true;
        }

        if (hud.hint) {
            var hintTxt = "";
            var hintWarn = false;
            if (G.hintTimer > 0 && G.level) {
                hintTxt = G.level.hint || "";
            } else if (G.liveTip) {
                hintTxt = G.liveTip.text;
                hintWarn = G.liveTip.tone === "warn";
            }
            if (hud.hint.textContent !== hintTxt) hud.hint.textContent = hintTxt;
            hud.hint.classList.toggle("is-on", !!hintTxt);
            hud.hint.classList.toggle("is-warn", hintWarn);
        }

        /* 调试读数：?debug=1 时把关键物理量写进画面左下角 */
        if (G.debug && hud.dbg) {
            var wv = windAt(s.x, s.y);
            hud.dbg.hidden = false;
            hud.dbg.textContent =
                "航向 " + Math.round(rad2deg(s.heading)) + "°  帆角 " + Math.round(s.boom) + "°\n" +
                "AWA " + Math.round(st.awaDeg) + "°  攻角 " + Math.round(st.alpha) + "°  视风 " +
                st.appSpeed.toFixed(1) + " 节  实风 " + wv.speed.toFixed(1) + "\n" +
                "drive " + st.drive.toFixed(2) + "  eff " + Math.round(eff * 100) + "%  船速 " +
                s.speed.toFixed(1) + " 节  横倾 " + Math.round(s.heel) + "°";
        }
    }

    function windName(fromDeg) {
        var d = ((fromDeg % 360) + 360) % 360;
        var names = ["北风", "东北风", "东风", "东南风", "南风", "西南风", "西风", "西北风"];
        var idx = Math.round(d / 45) % 8;
        return names[idx];
    }

    function paintToast() {
        if (!hud.toast) return;
        hud.toast.textContent = G.toastText;
        hud.toast.classList.toggle("is-on", !!G.toastText);
    }

    function toast(text, seconds, tone) {
        G.toastText = text;
        G.toastTimer = seconds || 2;
        if (hud.toast) {
            hud.toast.className = "toast-bar is-on" + (tone ? " is-" + tone : "");
            hud.toast.textContent = text;
        }
    }

    /* ---------------- 菜单 / 结算面板 ---------------- */

    function hidePanels() {
        ["menuOv", "pauseOv", "resultOv", "cupOv"].forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.hidden = true;
        });
    }

    function buildLevelGrid() {
        var grid = document.getElementById("levelGrid");
        if (!grid) return;
        grid.innerHTML = "";
        LEVELS.forEach(function (lv, i) {
            var card = document.createElement("button");
            card.type = "button";
            card.className = "level-card";
            card.dataset.level = String(i);
            card.innerHTML =
                '<span class="lv-no">' + (lv.id < 10 ? "0" + lv.id : lv.id) + '</span>' +
                '<span class="lv-name">' + lv.name + '</span>' +
                '<span class="lv-sub">' + lv.sub + '</span>' +
                '<span class="lv-stars"></span>' +
                '<span class="lv-best"></span>';
            card.addEventListener("click", function () {
                Audio.init();
                Audio.play("click");
                loadLevel(i);
            });
            grid.appendChild(card);
        });
        refreshLevelGrid();
    }

    function refreshLevelGrid() {
        var grid = document.getElementById("levelGrid");
        if (!grid) return;
        Array.prototype.forEach.call(grid.children, function (card, i) {
            var lv = LEVELS[i];
            var stars = save.stars[String(lv.id)] || 0;
            var best = save.best[String(lv.id)];
            var starEl = card.querySelector(".lv-stars");
            starEl.innerHTML = "";
            for (var k = 0; k < 3; k++) {
                var s = document.createElement("span");
                s.textContent = "★";
                s.className = k < stars ? "on" : "";
                starEl.appendChild(s);
            }
            card.querySelector(".lv-best").textContent = best ? "最佳 " + fmtTime(best) : "未通关";
        });
        var total = 0;
        LEVELS.forEach(function (lv) { total += save.stars[String(lv.id)] || 0; });
        var totalEl = document.getElementById("menuStars");
        if (totalEl) totalEl.textContent = total + " / " + (LEVELS.length * 3);
    }

    function showResult(r) {
        var ov = document.getElementById("resultOv");
        if (!ov) return;
        document.getElementById("resTitle").textContent =
            r.finishedBy === "rival" ? "晚了一步" : (r.stars === 3 ? "完美航行" : "顺利抵达");
        document.getElementById("resKicker").textContent =
            r.finishedBy === "rival" ? "RIVAL FIRST · 对手先到" : "STAGE CLEAR · 抵达终点";

        var starWrap = document.getElementById("resStars");
        starWrap.innerHTML = "";
        for (var i = 0; i < 3; i++) {
            var sp = document.createElement("span");
            sp.textContent = "★";
            sp.className = i < r.stars ? "on" : "";
            starWrap.appendChild(sp);
        }

        var lv = G.level;
        document.getElementById("resTime").textContent = fmtTime(r.time);
        document.getElementById("resPar").textContent = fmtTime(lv.par);
        document.getElementById("resPar2").textContent = fmtTime(lv.par2);
        document.getElementById("resBump").textContent = G.bumps + " 次";
        document.getElementById("resRecord").hidden = !r.isBest;
        document.getElementById("resHint").textContent =
            r.stars === 3 ? "三星到手！要不要试试关掉「最佳帆角提示」再快一点？"
                : (r.stars === 2 ? "差 " + (r.time - lv.par).toFixed(1) + " 秒就是三星。抢风切得早一点、阵风里别松太多帆。"
                    : "三星时间 " + fmtTime(lv.par) + "。多利用横风，别一直顺着风直跑。");

        var nextBtn = document.getElementById("nextBtn");
        nextBtn.textContent = G.levelIndex + 1 < LEVELS.length ? "下一关" : "查看总成绩";

        var starsOn = 0;
        LEVELS.forEach(function (l) { starsOn += save.stars[String(l.id)] || 0; });
        var allDone = LEVELS.every(function (l) { return (save.stars[String(l.id)] || 0) > 0; });
        document.getElementById("resAllDone").hidden = !allDone;

        showHud(false);
        ov.hidden = false;
        refreshLevelGrid();
    }

    function showCup() {
        G.mode = "cup";
        var total = 0;
        LEVELS.forEach(function (lv) { total += save.stars[String(lv.id)] || 0; });
        var el = document.getElementById("cupStars");
        if (el) el.textContent = total + " / " + (LEVELS.length * 3);
        var bestSum = 0;
        LEVELS.forEach(function (lv) { bestSum += save.best[String(lv.id)] || 0; });
        var bEl = document.getElementById("cupTime");
        if (bEl) bEl.textContent = fmtTime(bestSum);
        document.getElementById("resultOv").hidden = true;
        document.getElementById("cupOv").hidden = false;
        showHud(false);
    }

    function pauseGame() {
        if (G.mode !== "playing" && G.mode !== "countdown") return;
        G.manualPaused = true;
        keys.left = keys.right = keys.fwd = keys.back = keys.port = keys.star = false;
        document.getElementById("pauseOv").hidden = false;
        showHud(false);
    }

    function resumeGame() {
        G.manualPaused = false;
        document.getElementById("pauseOv").hidden = true;
        showHud(true);
        State.lastTs = performance.now();
        if (G.mode === "menu") return;
        if (G.mode === "result" || G.mode === "cup") return;
        G.mode = "playing";
    }

    function toggleMute() {
        Audio.init();
        toggleSfx();
    }

    function toggleSfx() {
        Audio.setSfx(Audio.muted);
        saveFlag(MUTE_KEY, !Audio.muted);
        refreshToggles();
    }

    function toggleMusic() {
        Audio.setMusic(!Audio.musicOn);
        saveFlag(MUSIC_KEY, Audio.musicOn);
        refreshToggles();
    }

    function refreshToggles() {
        var sfxBtn = document.getElementById("sfxBtn");
        var musicBtn = document.getElementById("musicBtn");
        var assistBtn = document.getElementById("assistBtn");
        if (sfxBtn) {
            sfxBtn.textContent = Audio.muted ? "🔇" : "🔊";
            sfxBtn.classList.toggle("is-off", Audio.muted);
        }
        if (musicBtn) {
            musicBtn.textContent = Audio.musicOn ? "♪" : "♪̶";
            musicBtn.classList.toggle("is-off", !Audio.musicOn);
        }
        if (assistBtn) {
            assistBtn.classList.toggle("is-off", !save.assist);
            assistBtn.textContent = save.assist ? "提示开" : "提示关";
        }
    }

    /* ---------------- 菜单 / 结算流转 ---------------- */

    function firstUnfinished() {
        for (var i = 0; i < LEVELS.length; i++) {
            if (!(save.stars[String(LEVELS[i].id)] > 0)) return i;
        }
        return 0;
    }

    function nextLevelOrCup() {
        document.getElementById("resultOv").hidden = true;
        if (G.levelIndex + 1 < LEVELS.length) {
            loadLevel(G.levelIndex + 1);
        } else {
            showCup();
        }
    }

    function toMenu() {
        hidePanels();
        G.mode = "menu";
        G.ship = null;
        G.rival = null;
        G.particles.length = 0;
        /* 菜单背后用第一关的海图当背景，不摆船 */
        G.level = LEVELS[0];
        G.wind = createWindState({ from: 270, speed: 13 });
        G.cam.x = clamp(LEVELS[0].start.x - W / 2, 0, LEVELS[0].world.w - W);
        G.cam.y = clamp(LEVELS[0].start.y - H / 2, 0, LEVELS[0].world.h - H);
        G.shake = 0;
        showHud(false);
        var menu = document.getElementById("menuOv");
        if (menu) menu.hidden = false;
        refreshLevelGrid();
        refreshToggles();
    }

    /* ---------------- 主循环 ---------------- */

    function frame(ts) {
        var dt = (ts - State.lastTs) / 1000;
        if (!(dt > 0)) dt = 0.016;
        if (dt > 0.05) dt = 0.05;
        State.lastTs = ts;
        G.clock += dt;
        G.dt = dt;

        if (G.mode === "countdown" && !isFrozen()) {
            G.countdown -= dt;
            var n = G.countdown > 0.2 ? Math.ceil(G.countdown - 0.2) : 0;
            if (n !== G.countdownN) {
                G.countdownN = n;
                Audio.play(n === 0 ? "go" : "count");
            }
            if (G.countdown <= 0) {
                G.mode = "playing";
                State.lastTs = ts;
            }
        } else if (G.mode === "playing" && !isFrozen()) {
            update(dt);
            if (State.gate) State.gate.tick(dt);
        }

        if (G.mode === "playing" || G.mode === "countdown") {
            Audio.setEnvironment(
                G.wind ? G.wind.speed : 0,
                G.ship ? G.ship.speed : 0,
                G.mode === "playing" && !isFrozen()
            );
        } else {
            Audio.setEnvironment(12, 0, false);
        }

        render();
        G.roseTick -= dt;
        if (G.roseTick <= 0) {
            G.roseTick = 0.16;
            drawRose();
        }

        requestAnimationFrame(frame);
    }

    /* ---------------- 门禁 ---------------- */

    function ensureGate() {
        if (!window.Gate || State.gate) return;
        State.gate = window.Gate.create({
            everyMinutes: 5,
            challenges: ["quick-math", "poem"],
            showBadge: true,
            badgePosition: "bottom-left",
            kicker: "局间门禁 · 碧海扬帆",
            title: "先过一道关卡",
            note: "已经航行了 5 分钟，答完这道题才能回到船上。",
            onLock: function () {
                G.gatePaused = true;
                keys.left = keys.right = keys.fwd = keys.back = keys.port = keys.star = false;
                pointer.down = false;
            },
            onUnlock: function () {
                G.gatePaused = false;
                State.lastTs = performance.now();
            }
        });
    }

    /* ---------------- 启动 ---------------- */

    function boot() {
        if (!app.Render.canvas) return;

        setupCanvas();
        loadSave();
        buildSea();
        cacheHud();
        buildLevelGrid();
        ensureGate();
        app.Input.bindEvents({
            pressTack: pressTack,
            resumeGame: resumeGame,
            pauseGame: pauseGame,
            toggleMute: toggleMute,
            nextLevelOrCup: nextLevelOrCup,
            toMenu: toMenu,
            loadLevel: loadLevel,
            showCup: showCup,
            firstUnfinished: firstUnfinished,
            toggleSfx: toggleSfx,
            toggleMusic: toggleMusic,
            refreshToggles: refreshToggles
        });

        Audio.muted = !loadFlag(MUTE_KEY, true);
        Audio.musicOn = loadFlag(MUSIC_KEY, true);
        if (Audio.muted) Audio.setSfx(false);
        if (!Audio.musicOn) Audio.setMusic(false);

        G.wind = createWindState({ from: 270, speed: 13 });
        toMenu();

        State.lastTs = performance.now();
        requestAnimationFrame(frame);

        /* 调试：?level=3 直接开某关，?autostart=1 开第一关，?debug=1 显示物理读数 */
        var m = /[?&]level=(\d+)/.exec(location.search);
        var auto = /[?&]autostart=1/.test(location.search);
        G.debug = /[?&]debug=1/.test(location.search);
        if (hud.dbg && !G.debug) hud.dbg.hidden = true;
        if (m) {
            var idx = clamp(Number(m[1]) - 1, 0, LEVELS.length - 1);
            loadLevel(idx);
        } else if (auto) {
            loadLevel(0);
        }

        /* 控制台自检：打开页面可执行 SAIL.checkLevels() */
        window.SAIL.checkLevels = function () {
            var p = app.validateLevels();
            if (!p.length) console.log("%c关卡数据全部通过", "color:#7fd6a0");
            else p.forEach(function (s) { console.warn(s); });
            return p;
        };

        /* 首次交互解锁音频 */
        var unlockAudio = function () {
            Audio.init();
            window.removeEventListener("pointerdown", unlockAudio);
            window.removeEventListener("keydown", unlockAudio);
        };
        window.addEventListener("pointerdown", unlockAudio);
        window.addEventListener("keydown", unlockAudio);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})(window);

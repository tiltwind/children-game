/* 碧海扬帆 · 键鼠、触屏与页面事件 */
(function (global) {
    "use strict";

    var app = global.SAIL;
    var G = app.State.G;
    var H = app.State.H;
    var W = app.State.W;
    var normDeg = app.Util.normDeg;
    var normRad = app.Util.normRad;
    var rad2deg = app.Util.rad2deg;
    var T = app.TUNE;
    var isFrozen = app.State.isFrozen;
    var keys = app.State.keys;
    var pointer = app.State.pointer;
    var clamp = app.Util.clamp;
    var Audio = app.Audio;
    var State = app.State;
    var save = app.State.save;
    var writeSave = app.State.writeSave;
    var setupCanvas = app.Render.setupCanvas;

    /* ---------------- 输入 ---------------- */

    function canvasPos(ev) {
        var rect = app.Render.canvas.getBoundingClientRect();
        return {
            x: (ev.clientX - rect.left) / rect.width * W,
            y: (ev.clientY - rect.top) / rect.height * H
        };
    }

    /* 鼠标/触屏拖拽：帆杆指向指针，直接改目标帆角 */
    function setBoomFromPointer(p) {
        if (!G.ship) return;
        var sx = G.ship.x - G.cam.x;
        var sy = G.ship.y - G.cam.y;
        var dx = p.x - sx, dy = p.y - sy;
        if (Math.sqrt(dx * dx + dy * dy) < 12) return;

        var screenAng = Math.atan2(dy, dx);
        var hullAng = G.ship.heading - Math.PI / 2;
        var rel = normRad(screenAng - hullAng);
        /* 帆杆从桅杆向船尾摆：指针在船尾正后方 = 帆在中线，指针偏右舷 = 帆摆向右舷 */
        var deg = normDeg(180 - rad2deg(rel));
        if (deg > 0 && deg > T.sailMax) deg = T.sailMax;
        if (deg < 0 && deg < -T.sailMax) deg = -T.sailMax;
        G.ship.boomTarget = deg;
    }

    function bindEvents(actions) {
        window.addEventListener("keydown", function (e) {
            var k = e.key;
            if (k === "ArrowLeft" || k === "a" || k === "A") {
                keys.left = true;
                if (G.mode === "playing") {
                    e.preventDefault();
                    /* 点一下也有 4° 的最小步进，不用一直按住 */
                    if (!e.repeat && G.ship) {
                        G.ship.boomTarget = clamp(G.ship.boomTarget - 4, -T.sailMax, T.sailMax);
                    }
                }
            } else if (k === "ArrowRight" || k === "d" || k === "D") {
                keys.right = true;
                if (G.mode === "playing") {
                    e.preventDefault();
                    if (!e.repeat && G.ship) {
                        G.ship.boomTarget = clamp(G.ship.boomTarget + 4, -T.sailMax, T.sailMax);
                    }
                }
            } else if (k === "ArrowUp" || k === "w" || k === "W") {
                keys.fwd = true;
                if (G.mode === "playing") {
                    e.preventDefault();
                    if (!e.repeat && G.ship) G.ship.crew = clamp(G.ship.crew + 0.1, -1, 1);
                }
            } else if (k === "ArrowDown" || k === "s" || k === "S") {
                keys.back = true;
                if (G.mode === "playing") {
                    e.preventDefault();
                    if (!e.repeat && G.ship) G.ship.crew = clamp(G.ship.crew - 0.1, -1, 1);
                }
            } else if (k === "q" || k === "Q") {
                keys.port = true;
                if (G.mode === "playing") e.preventDefault();
            } else if (k === "e" || k === "E") {
                keys.star = true;
                if (G.mode === "playing") e.preventDefault();
            } else if (k === "t" || k === "T") {
                if (G.mode === "playing") { e.preventDefault(); actions.pressTack(); }
            } else if (k === "p" || k === "P" || k === "Escape") {
                if (G.mode === "playing" || G.mode === "countdown") {
                    e.preventDefault();
                    if (G.manualPaused) actions.resumeGame(); else actions.pauseGame();
                }
            } else if (k === "m" || k === "M") {
                actions.toggleMute();
            } else if (k === "Enter") {
                if (G.mode === "result") actions.nextLevelOrCup();
                else if (G.mode === "cup") { document.getElementById("cupOv").hidden = true; actions.toMenu(); }
            }
        });

        window.addEventListener("keyup", function (e) {
            var k = e.key;
            if (k === "ArrowLeft" || k === "a" || k === "A") keys.left = false;
            else if (k === "ArrowRight" || k === "d" || k === "D") keys.right = false;
            else if (k === "ArrowUp" || k === "w" || k === "W") keys.fwd = false;
            else if (k === "ArrowDown" || k === "s" || k === "S") keys.back = false;
            else if (k === "q" || k === "Q") keys.port = false;
            else if (k === "e" || k === "E") keys.star = false;
        });

        app.Render.canvas.addEventListener("pointerdown", function (e) {
            if (G.mode !== "playing" || isFrozen()) return;
            if (e.cancelable) e.preventDefault();
            app.Render.canvas.setPointerCapture && app.Render.canvas.setPointerCapture(e.pointerId);
            var p0 = canvasPos(e);
            pointer.down = true;
            pointer.dragging = false;
            pointer.sx = p0.x;
            pointer.sy = p0.y;
        });

        app.Render.canvas.addEventListener("pointermove", function (e) {
            if (!pointer.down || G.mode !== "playing" || isFrozen()) return;
            if (e.cancelable) e.preventDefault();
            var p = canvasPos(e);
            /* 先要走够 10px 才开始接管帆角，否则随手点一下画面就会把帆甩走 */
            if (!pointer.dragging) {
                if (Math.abs(p.x - pointer.sx) + Math.abs(p.y - pointer.sy) < 10) return;
                pointer.dragging = true;
            }
            setBoomFromPointer(p);
        });

        app.Render.canvas.addEventListener("pointerup", function () {
            /* 松手时如果已经离最佳帆角很近，轻轻吸过去 —— 给一点「档位」的手感 */
            if (pointer.dragging) snapBoomToBest();
            pointer.down = false;
            pointer.dragging = false;
        });
        app.Render.canvas.addEventListener("pointercancel", function () { pointer.down = false; pointer.dragging = false; });

        /* 帆角磁吸：只在 trimBand 以内生效，且不是每次都吸（避免抢控制权） */
        function snapBoomToBest() {
            var s = G.ship;
            if (!s || !G.assistBest) return;
            var target = G.assistBest.boom;
            /* 顺风两侧对称：保留玩家当前那一侧，别把帆甩到另一边 */
            if (G.assistState && G.assistState.awaAbs >= 150) {
                target = (s.boomTarget >= 0 ? 1 : -1) * Math.abs(target);
            }
            var d = s.boomTarget - target;
            if (Math.abs(d) > 0.5 && Math.abs(d) <= T.trimBand) {
                s.boomTarget = target;
                G.snapPulse = 1;
                Audio.play("click");
            }
        }

        var tb = document.getElementById("tackBtn");
        if (tb) {
            tb.addEventListener("click", function () {
                Audio.init();
                actions.pressTack();
            });
        }

        bindHoldButton("crewFwd", function () { keys.fwd = true; }, function () { keys.fwd = false; });
        bindHoldButton("crewAft", function () { keys.back = true; }, function () { keys.back = false; });
        bindHoldButton("rudderPort", function () { keys.port = true; }, function () { keys.port = false; });
        bindHoldButton("rudderStar", function () { keys.star = true; }, function () { keys.star = false; });

        window.addEventListener("blur", function () {
            keys.left = keys.right = keys.fwd = keys.back = false;
            keys.port = keys.star = false;
            pointer.down = false;
            if (G.mode === "playing" && !isFrozen() && !(State.gate && State.gate.locked)) actions.pauseGame();
        });

        document.addEventListener("visibilitychange", function () {
            if (document.hidden && G.mode === "playing" && !isFrozen()) actions.pauseGame();
        });

        document.addEventListener("playclock:breakstart", function () {
            G.breakPaused = true;
            keys.left = keys.right = keys.fwd = keys.back = false;
        });
        document.addEventListener("playclock:breakend", function () {
            G.breakPaused = false;
            State.lastTs = performance.now();
        });

        window.addEventListener("resize", setupCanvas);

        /* 按钮 */
        document.getElementById("resumeBtn").addEventListener("click", actions.resumeGame);
        document.getElementById("pauseRestartBtn").addEventListener("click", function () {
            document.getElementById("pauseOv").hidden = true;
            G.manualPaused = false;
            actions.loadLevel(G.levelIndex);
        });
        document.getElementById("pauseMenuBtn").addEventListener("click", function () {
            document.getElementById("pauseOv").hidden = true;
            G.manualPaused = false;
            actions.toMenu();
        });
        document.getElementById("nextBtn").addEventListener("click", actions.nextLevelOrCup);
        document.getElementById("retryBtn").addEventListener("click", function () { actions.loadLevel(G.levelIndex); });
        document.getElementById("resultMenuBtn").addEventListener("click", actions.toMenu);
        document.getElementById("cupAgainBtn").addEventListener("click", function () { actions.loadLevel(0); });
        document.getElementById("cupMenuBtn").addEventListener("click", actions.toMenu);
        document.getElementById("allDoneBtn").addEventListener("click", actions.showCup);

        document.getElementById("menuStart").addEventListener("click", function () {
            Audio.init();
            Audio.play("click");
            var next = actions.firstUnfinished();
            actions.loadLevel(next);
        });

        /* 开关 */
        var sfxBtn = document.getElementById("sfxBtn");
        var musicBtn = document.getElementById("musicBtn");
        var assistBtn = document.getElementById("assistBtn");
        var pauseBtn = document.getElementById("pauseBtn");

        sfxBtn.addEventListener("click", function () { Audio.init(); actions.toggleSfx(); });
        musicBtn.addEventListener("click", function () { Audio.init(); actions.toggleMusic(); });
        assistBtn.addEventListener("click", function () {
            save.assist = save.assist ? 0 : 1;
            writeSave();
            actions.refreshToggles();
            Audio.play("click");
        });
        pauseBtn.addEventListener("click", function () {
            if (G.manualPaused) actions.resumeGame(); else actions.pauseGame();
        });

        actions.refreshToggles();
    }

    function bindHoldButton(id, onDown, onUp) {
        var el = document.getElementById(id);
        if (!el) return;
        var stop = function (e) {
            e.preventDefault();
            onUp();
        };
        el.addEventListener("pointerdown", function (e) {
            e.preventDefault();
            Audio.init();
            onDown();
        });
        el.addEventListener("pointerup", stop);
        el.addEventListener("pointerleave", stop);
        el.addEventListener("pointercancel", stop);
    }

    app.Input = {
        bindEvents: bindEvents
    };
})(window);

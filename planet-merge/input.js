/* 星球吞噬 · 键鼠、触屏与页面事件 */
(function (global) {
    "use strict";

    var app = global.PLANET;
    var H = app.State.H;
    var W = app.State.W;
    var input = app.State.input;
    var resizeCanvas = app.Render.resizeCanvas;
    var Audio = app.Audio;
    var State = app.State;
    var cam = app.State.cam;
    var els = app.State.els;
    var getPlayer = app.State.getPlayer;
    var persist = app.State.persist;
    var save = app.State.save;
    var LEVELS = app.LEVELS;

    /* ================= 输入 ================= */

    function bindEvents(actions) {
        global.addEventListener("resize", resizeCanvas);

        /* 指针只记位置，真正的方向在 updatePlayer 里按「玩家 → 指针」算 */
        function trackPointer(e) {
            var r = app.Render.canvas.getBoundingClientRect();
            input.sx = (e.clientX - r.left) / r.width * W;
            input.sy = (e.clientY - r.top) / r.height * H;
        }
        /* 鼠标位置在窗口层监听：画布上方压着 HUD，只挂 canvas 的话
           指针一划过顶栏就会触发 pointerleave，推进被莫名中断 */
        global.addEventListener("pointermove", function (e) {
            if (e.pointerType === "touch" && !input.touch) return;
            var r = app.Render.canvas.getBoundingClientRect();
            var inside = e.clientX >= r.left && e.clientX <= r.right &&
                         e.clientY >= r.top && e.clientY <= r.bottom;
            if (!inside) {
                if (e.pointerType !== "touch") input.pointer = false;
                return;
            }
            trackPointer(e);
            input.pointer = true;
        });
        app.Render.canvas.addEventListener("pointerdown", function (e) {
            Audio.resume();
            trackPointer(e);
            input.pointer = true;
            /* 触屏必须按住才推进：松手就滑行停下 */
            input.touch = e.pointerType === "touch";
            if (input.touch && app.Render.canvas.setPointerCapture) {
                try { app.Render.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 老浏览器忽略 */ }
            }
        });
        function endPointer(e) {
            if (e && e.pointerType === "touch") {
                input.touch = false;
                input.pointer = false;
            }
        }
        app.Render.canvas.addEventListener("pointerup", endPointer);
        app.Render.canvas.addEventListener("pointercancel", endPointer);
        app.Render.canvas.addEventListener("pointerleave", function () {
            input.pointer = false;
            input.touch = false;
        });

        global.addEventListener("keydown", function (e) {
            var k = e.key;
            if (k === " " || k === "Spacebar") {
                e.preventDefault();
                if (State.mode === "play") actions.usePulse(getPlayer());
                return;
            }
            if (k === "p" || k === "P" || k === "Escape") {
                if (State.mode === "play") actions.pauseGame();
                else if (State.mode === "pause") actions.resumeGame();
                return;
            }
            if (k === "m" || k === "M") { actions.toggleSfx(); return; }
            if ((k === "e" || k === "E") && State.mode === "play") {
                var sn = State.world && State.world.selected !== null ? State.world.nodes[State.world.selected] : null;
                if (sn && sn.owner === 0) actions.upgradeNode(sn, 0);
                return;
            }
            if ((k === "q" || k === "Q") && State.mode === "play") {
                actions.cycleRatio();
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
            if (State.mode !== "play") return;
            var r = app.Render.canvas.getBoundingClientRect();
            var sx = (e.clientX - r.left) / r.width * W;
            var sy = (e.clientY - r.top) / r.height * H;
            var wx = cam.x + (sx - W / 2) / cam.z;
            var wy = cam.y + (sy - H / 2) / cam.z;
            var n = actions.nodeAt(wx, wy, 30);
            if (!n) {
                State.world.selected = null;
                State.world.sendMode = false;
                return;
            }
            if (State.world.sendMode && State.world.selected !== null) {
                var from = State.world.nodes[State.world.selected];
                if (from && from.owner === 0 && from.id !== n.id && from.links.indexOf(n.id) >= 0) {
                    actions.doSend(from, n);
                    State.world.sendMode = false;
                    return;
                }
                actions.toast("只能打相邻的星核 · 或点「取消」", 1500);
                return;
            }
            State.world.selected = (State.world.selected === n.id) ? null : n.id;
            State.world.sendMode = false;
            Audio.play("click");
        }

        var tapX = 0, tapY = 0, tapT = 0;
        app.Render.canvas.addEventListener("pointerdown", function (e) {
            tapX = e.clientX; tapY = e.clientY; tapT = Date.now();
        });
        app.Render.canvas.addEventListener("pointerup", function (e) {
            if (Date.now() - tapT > 600) return;
            if (Math.abs(e.clientX - tapX) > 12 || Math.abs(e.clientY - tapY) > 12) return;
            handleTap(e);
        });

        if (els.npUp) els.npUp.addEventListener("click", function () {
            var n = State.world && State.world.selected !== null ? State.world.nodes[State.world.selected] : null;
            if (n && n.owner === 0) actions.upgradeNode(n, 0);
        });
        if (els.npSend) els.npSend.addEventListener("click", function () {
            var n = State.world && State.world.selected !== null ? State.world.nodes[State.world.selected] : null;
            if (!n || n.owner !== 0) return;
            State.world.sendMode = !State.world.sendMode;
            if (State.world.sendMode) actions.toast("点相邻星核决定投送目标", 1600);
            Audio.play("click");
        });
        if (els.npClose) els.npClose.addEventListener("click", function () {
            if (State.world) { State.world.selected = null; State.world.sendMode = false; }
        });

        els.pulseBtn.addEventListener("click", function () {
            Audio.resume();
            if (State.mode === "play") actions.usePulse(getPlayer());
        });
        els.mathBtn.addEventListener("click", function () {
            save.math = !save.math;
            actions.syncAudioButtons();
            persist();
            actions.toast(save.math ? "数学提示：开 · 看算式算给你听" : "数学提示：关", 1400);
        });
        els.sfxBtn.addEventListener("click", actions.toggleSfx);
        els.musicBtn.addEventListener("click", function () {
            save.music = !save.music;
            Audio.setMusic(save.music);
            actions.syncAudioButtons();
            persist();
        });
        els.pauseBtn.addEventListener("click", function () {
            if (State.mode === "play") actions.pauseGame();
        });
        els.resumeBtn.addEventListener("click", actions.resumeGame);
        els.restartBtn.addEventListener("click", function () { actions.startLevel(State.levelIndex); });
        els.pauseLevelsBtn.addEventListener("click", actions.showMenu);
        els.retryBtn.addEventListener("click", function () { actions.startLevel(State.levelIndex); });
        els.levelsBtn.addEventListener("click", actions.showMenu);
        els.nextBtn.addEventListener("click", function () {
            if (State.levelIndex + 1 < LEVELS.length) actions.startLevel(State.levelIndex + 1);
            else actions.showMenu();
        });

        document.addEventListener("playclock:breakstart", function () {
            State.breakPaused = true;
        });
        document.addEventListener("playclock:breakend", function () {
            State.breakPaused = false;
            State.last = performance.now();
        });
    }

    app.Input = {
        bindEvents: bindEvents
    };
})(window);

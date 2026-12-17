/* 碧海扬帆 · 运行状态、存档与共享计算 */
(function (global) {
    "use strict";

    var app = global.SAIL;
    var State = app.State = {};
    var clamp = app.Util.clamp;

    var T = app.TUNE;
    var LEVELS = app.LEVELS;

    var W = T.viewW;
    var H = T.viewH;

    var SAVE_KEY = "shutu.sailing.v1";
    var MUTE_KEY = "shutu.sailing.mute.v1";
    var MUSIC_KEY = "shutu.sailing.music.v1";

    var MAX_DRIVE = T.liftK * 0.5 + T.dragK * 1.0; // 通用驱动上限，只在最佳帆角还没算出来时兜底
    /* ---------------- 存档 ---------------- */

    var save = { v: 1, stars: {}, best: {}, assist: 1, coach: {} };

    function loadSave() {
        try {
            var raw = localStorage.getItem(SAVE_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && typeof parsed === "object") {
                    save.stars = parsed.stars || {};
                    save.best = parsed.best || {};
                    save.assist = parsed.assist === 0 ? 0 : 1;
                    save.coach = parsed.coach || {};
                }
            }
        } catch (e) { /* 存档损坏就按新档来 */ }
    }

    function writeSave() {
        try {
            localStorage.setItem(SAVE_KEY, JSON.stringify({
                v: 1, stars: save.stars, best: save.best, assist: save.assist, coach: save.coach
            }));
        } catch (e) { /* 无存储时静默降级 */ }
    }

    function loadFlag(key, dflt) {
        try {
            var v = localStorage.getItem(key);
            if (v === null) return dflt;
            return Number(v) === 1;
        } catch (e) { return dflt; }
    }

    function saveFlag(key, val) {
        try { localStorage.setItem(key, val ? "1" : "0"); } catch (e) { /* ignore */ }
    }

    /* ---------------- 游戏状态 ---------------- */

    var G = {
        mode: "menu",              // menu / countdown / playing / paused / result / cup
        levelIndex: 0,
        level: null,
        clock: 0,
        elapsed: 0,
        countdown: 0,
        gatePaused: false,
        breakPaused: false,
        manualPaused: false,
        finishedBy: "",            // player / rival
        trimTime: 0,
        bumps: 0,
        cam: { x: 0, y: 0 },
        shake: 0,
        flipTimer: 0,
        hintTimer: 0,
        toastText: "",
        toastTimer: 0,
        warnTimer: 0,
        wind: null,
        ship: null,
        rival: null,
        particles: [],
        goalPulse: 0,
        bumpTimer: 0,
        warnTimer: 0,
        assistState: null,     // 本帧的帆况，渲染用
        assistBest: null,      // 最佳帆角提示
        assistTick: 0,
        trimEff: 0,            // 本帧帆效（0..1），教练提示与 HUD 共用
        liveTip: null,         // 实时教练提示 {id, text, tone, until}
        tipCool: {},           // 各条提示的冷却时间
        tipTick: 0,
        coach: null,           // 上手任务 {list, index, done}
        coachHide: 0,
        rudder: 0,             // 手动微调舵（度，相对自动航向）
        spdPrev: 0,
        spdDelta: 0,
        spdTick: 0,
        snapPulse: 0,          // 帆角磁吸成功时的一次性光晕
        roseTick: 0,
        debug: false               // ?debug=1 时在画面左下角显示物理读数
    };

    var keys = { left: false, right: false, fwd: false, back: false, port: false, star: false };

    function isFrozen() {
        return G.gatePaused || G.breakPaused || G.manualPaused ||
            (typeof document !== "undefined" && document.hidden);
    }
    /* 帆效 = 当前力度 ÷ 这个航向上船手能达到的最好力度。
     * 顺风只有兜风可用，理论最大值本来就比横风小；用固定上限会让顺风的环永远填不满，
     * 玩家怎么调都看不到金色，反而以为调错了。 */
    function driveNorm(st) {
        if (!st) return 0;
        var best = G.assistBest ? G.assistBest.drive : MAX_DRIVE;
        var den = Math.max(0.55, best);
        return clamp(st.drive / den, 0, 1);
    }
    State.lastTs = 0;
    var pointer = { down: false, x: 0, y: 0, sx: 0, sy: 0, dragging: false };
    State.gate = null;

    State.G = G;
    State.W = W;
    State.H = H;
    State.save = save;
    State.writeSave = writeSave;
    State.keys = keys;
    State.driveNorm = driveNorm;
    State.pointer = pointer;
    State.isFrozen = isFrozen;
    State.saveFlag = saveFlag;
    State.MUTE_KEY = MUTE_KEY;
    State.MUSIC_KEY = MUSIC_KEY;
    State.loadSave = loadSave;
    State.loadFlag = loadFlag;
})(window);

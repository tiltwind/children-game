/* ============================================================
 * tetris-script.js —— 俄罗斯方块
 *
 * 五种模式：经典 / 冲刺 / 上升 / 挖洞 / 隐形
 * 主循环由 requestAnimationFrame 常驻驱动：只要没暂停、没结束，
 * 方块就会按当前模式的「重力速度」自动往下掉。
 *
 * 手感层（这一版新增）：
 *   - 消行不再瞬间消失：定格 320ms，白光扫过 + 碎块飞溅 + 屏幕震动
 *   - 分数飘字、HUD 数字弹跳，让「得了多少分」看得见
 *   - 连击 / 四消 / 完美清除 的大字横幅
 *   - 暂存（Hold）、危险区呼吸、消行后连击奖励
 * 对外衔接：window.Gate（局间门禁）、window.GameLimit（局数上限）、
 *          playclock:breakstart / breakend（全站休息）。
 * ============================================================ */
document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    /* ---------------- DOM ---------------- */
    var canvas = document.getElementById('gameCanvas');
    var ctx = canvas.getContext('2d');
    var nextCanvas = document.getElementById('nextCanvas');
    var nextCtx = nextCanvas.getContext('2d');
    var holdCanvas = document.getElementById('holdCanvas');
    var holdCtx = holdCanvas.getContext('2d');
    var scoreEl = document.getElementById('score');
    var bestEl = document.getElementById('bestValue');
    var comboEl = document.getElementById('comboValue');
    var goalLabelEl = document.getElementById('goalLabel');
    var goalValueEl = document.getElementById('goalValue');
    var timeEl = document.getElementById('timeValue');
    var tipEl = document.getElementById('modeTip');
    var pauseBtn = document.getElementById('pauseBtn');
    var restartBtn = document.getElementById('restartBtn');
    var soundBtn = document.getElementById('soundBtn');
    var toastEl = document.getElementById('toast');
    var bannerEl = document.getElementById('banner');
    var pad = document.getElementById('pad');
    var modeTabs = Array.prototype.slice.call(document.querySelectorAll('.mode-tab'));

    /* ---------------- 常量 ---------------- */
    var BLOCK_SIZE = 30;
    var BOARD_WIDTH = 10;
    var BOARD_HEIGHT = 20;
    var GARBAGE_COLOR = '#8d8478';
    var BEST_KEY = 'shutu.tetris.best.v1';

    // 消行表演时长：这段时间里场上暂停（不重力、不吃输入），
    // 专门用来放闪光 / 碎块 / 飘字，反馈才不会一闪而过
    var CLEAR_DURATION = 320;

    // 触底缓冲：方块贴地后先停这么久再落定，给玩家挪位 / 转块的余地。
    // 没有它时，按着 ↓ 的连发会在贴地那一帧直接砸死方块，一块接一块来不及看。
    var LOCK_DELAY = 480;
    // 贴地后每次成功挪位 / 转块都能重置缓冲，但最多重置这么多次，防止无限拖延
    var MAX_LOCK_RESETS = 15;

    // 方块形状（统一用方阵，保证旋转中心正确）
    var SHAPES = [
        [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], // I
        [[1, 1], [1, 1]],                                          // O
        [[0, 1, 0], [1, 1, 1], [0, 0, 0]],                          // T
        [[0, 0, 1], [1, 1, 1], [0, 0, 0]],                          // L
        [[1, 0, 0], [1, 1, 1], [0, 0, 0]],                          // J
        [[0, 1, 1], [1, 1, 0], [0, 0, 0]],                          // S
        [[1, 1, 0], [0, 1, 1], [0, 0, 0]]                           // Z
    ];

    var COLORS = [
        '#5ec8d8', // I 青
        '#f0c05a', // O 黄
        '#b07ad9', // T 紫
        '#ef9a4d', // L 橙
        '#5b8ee6', // J 蓝
        '#6ec77a', // S 绿
        '#e9665c'  // Z 红
    ];

    var LINE_SCORE = [0, 100, 300, 500, 800];
    var LINE_NAME = ['', '单行', '双行', '三行', '四行'];

    /* ---------------- 模式定义 ---------------- */
    var MODES = {
        classic: {
            name: '经典',
            tip: '经典玩法：消行升级，下落越来越快，堆到顶就结束。',
            goal: '等级',
            gravity: function (level) { return Math.max(90, 820 - (level - 1) * 70); }
        },
        sprint: {
            name: '冲刺',
            tip: '40 行竞速：从空场开始，最快清满 40 行，比的是用时。',
            goal: '行数',
            target: 40,
            gravity: function (level) { return Math.max(110, 540 - (level - 1) * 45); }
        },
        riser: {
            name: '上升',
            tip: '垃圾上升：每 8 秒从底部顶上一行带洞垃圾，撑得越久分数越高。',
            goal: '等级',
            riseEvery: 8000,
            gravity: function (level) { return Math.max(120, 700 - (level - 1) * 55); }
        },
        dig: {
            name: '挖洞',
            tip: '清理垃圾：开局铺 6 行带洞垃圾，全部清干净就算通关。',
            goal: '垃圾',
            gravity: function (level) { return Math.max(100, 640 - (level - 1) * 50); }
        },
        invisible: {
            name: '隐形',
            tip: '记忆模式：方块落定立刻隐去，只短暂显形，靠记忆继续堆。',
            goal: '等级',
            revealMs: 900,
            gravity: function (level) { return Math.max(160, 880 - (level - 1) * 80); }
        }
    };

    /* ---------------- 游戏状态 ---------------- */
    var modeId = 'classic';
    var board = createEmptyBoard();
    var score = 0;
    var lines = 0;
    var level = 1;
    var elapsed = 0;
    var dropCounter = 0;
    var riseClock = 0;
    var combo = 0;
    var currentPiece = null;
    var nextPiece = null;
    var holdType = null;
    var canHold = true;
    var bag = [];

    var gameOver = false;
    var win = false;
    var isPaused = false;
    var playRecorded = false;
    var revealUntil = 0;

    // 消行动画状态
    var clearing = false;
    var clearRows = [];
    var clearTimer = 0;

    // 落定缓冲状态
    var lockTimer = 0;
    var lockResets = 0;
    // 下键是否按住 / 落地后是否已锁定（必须松手才能继续按 ↓）
    var downHeld = false;
    var downLatched = false;

    // 特效池
    var particles = [];
    var floats = [];
    var shakeMag = 0;
    var shakeDur = 1;
    var shakeLeft = 0;

    var rafId = 0;
    var lastTime = 0;
    var hudSecond = -1;

    var gate = null;
    var gateResume = false;
    var pcResume = false;

    var toastTimer = 0;
    var bannerTimer = 0;

    var bestScores = readBest();

    /* ---------------- 音效 ---------------- */
    var audioCtx = null;
    var soundOn = readSoundPref();

    function readSoundPref() {
        try {
            return localStorage.getItem('shutu.tetris.sound') !== 'off';
        } catch (e) {
            return true;
        }
    }

    function readBest() {
        try {
            var raw = localStorage.getItem(BEST_KEY);
            var obj = raw ? JSON.parse(raw) : null;
            return obj && typeof obj === 'object' ? obj : {};
        } catch (e) {
            return {};
        }
    }

    function saveBest() {
        var cur = bestScores[modeId] || 0;
        if (score <= cur) return;
        bestScores[modeId] = score;
        try {
            localStorage.setItem(BEST_KEY, JSON.stringify(bestScores));
        } catch (e) {}
    }

    function ensureAudio() {
        if (audioCtx) return;
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
            audioCtx = new AC();
        } catch (e) {
            audioCtx = null;
        }
    }

    function tone(freq, dur, type, vol) {
        if (!soundOn) return;
        ensureAudio();
        if (!audioCtx) return;
        if (audioCtx.state === 'suspended' && audioCtx.resume) {
            audioCtx.resume();
        }
        var t = audioCtx.currentTime;
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = type || 'square';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(vol || 0.05, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
    }

    function sfx(kind, extra) {
        if (!soundOn) return;
        var i;
        switch (kind) {
            case 'move':
                tone(240, 0.04, 'square', 0.025);
                break;
            case 'rotate':
                tone(360, 0.05, 'square', 0.035);
                break;
            case 'hold':
                tone(300, 0.06, 'triangle', 0.04);
                window.setTimeout(function () { tone(450, 0.07, 'triangle', 0.035); }, 55);
                break;
            case 'lock':
                tone(130, 0.08, 'triangle', 0.05);
                break;
            case 'clear':
                // 连击越高，音阶越往上顶，耳朵也能听出「打起来了」
                var lift = Math.min(3, (extra || 1) - 1);
                [520, 690, 880].forEach(function (f, k) {
                    window.setTimeout(function () {
                        tone(f * Math.pow(1.06, lift), 0.11, 'sine', 0.055);
                    }, k * 60);
                });
                break;
            case 'tetris':
                [523, 659, 784, 988, 1175].forEach(function (f, k) {
                    window.setTimeout(function () { tone(f, 0.18, 'sine', 0.06); }, k * 70);
                });
                break;
            case 'perfect':
                [784, 988, 1175, 1568].forEach(function (f, k) {
                    window.setTimeout(function () { tone(f, 0.24, 'triangle', 0.06); }, k * 90);
                });
                break;
            case 'levelup':
                [660, 880].forEach(function (f, k) {
                    window.setTimeout(function () { tone(f, 0.16, 'square', 0.04); }, k * 90);
                });
                break;
            case 'rise':
                tone(95, 0.16, 'sawtooth', 0.045);
                break;
            case 'over':
                [440, 330, 262].forEach(function (f, k) {
                    window.setTimeout(function () { tone(f, 0.22, 'triangle', 0.055); }, k * 140);
                });
                break;
            case 'win':
                [523, 659, 784, 1046].forEach(function (f, k) {
                    window.setTimeout(function () { tone(f, 0.2, 'triangle', 0.06); }, k * 120);
                });
                break;
        }
    }

    /* ---------------- 棋盘 / 方块 ---------------- */
    function createEmptyBoard() {
        return Array(BOARD_HEIGHT).fill().map(function () {
            return Array(BOARD_WIDTH).fill(0);
        });
    }

    function nextType() {
        if (!bag || bag.length === 0) {
            bag = [0, 1, 2, 3, 4, 5, 6];
            for (var i = bag.length - 1; i > 0; i--) {
                var j = Math.floor(Math.random() * (i + 1));
                var tmp = bag[i];
                bag[i] = bag[j];
                bag[j] = tmp;
            }
        }
        return bag.pop();
    }

    function makePieceOf(type) {
        var matrix = SHAPES[type].map(function (row) { return row.slice(); });
        var n = matrix.length;
        return {
            type: type,
            matrix: matrix,
            color: COLORS[type],
            x: Math.floor((BOARD_WIDTH - n) / 2),
            y: 0
        };
    }

    function makePiece() {
        return makePieceOf(nextType());
    }

    function collidesAt(matrix, px, py) {
        for (var y = 0; y < matrix.length; y++) {
            for (var x = 0; x < matrix[y].length; x++) {
                if (!matrix[y][x]) continue;
                var nx = px + x;
                var ny = py + y;
                if (nx < 0 || nx >= BOARD_WIDTH || ny >= BOARD_HEIGHT) return true;
                if (ny >= 0 && board[ny][nx]) return true;
            }
        }
        return false;
    }

    function checkCollision(piece, moveX, moveY) {
        if (!piece) return false;
        return collidesAt(piece.matrix, piece.x + (moveX || 0), piece.y + (moveY || 0));
    }

    function canPlay() {
        return !!currentPiece && !isPaused && !gameOver && !clearing;
    }

    function countGarbage() {
        var n = 0;
        for (var y = 0; y < BOARD_HEIGHT; y++) {
            for (var x = 0; x < BOARD_WIDTH; x++) {
                if (board[y][x] === GARBAGE_COLOR) n++;
            }
        }
        return n;
    }

    function isBoardEmpty() {
        for (var y = 0; y < BOARD_HEIGHT; y++) {
            for (var x = 0; x < BOARD_WIDTH; x++) {
                if (board[y][x]) return false;
            }
        }
        return true;
    }

    /* ---------------- 操作 ---------------- */
    function movePiece(direction) {
        if (!canPlay()) return;
        var dx = direction === 'left' ? -1 : 1;
        if (!checkCollision(currentPiece, dx, 0)) {
            currentPiece.x += dx;
            sfx('move');
            notePlayerMoved();
        }
    }

    function rotatePiece() {
        if (!canPlay()) return;
        var m = currentPiece.matrix;
        var n = m.length;
        var rotated = [];
        for (var y = 0; y < n; y++) {
            rotated.push([]);
            for (var x = 0; x < n; x++) {
                rotated[y][x] = m[n - 1 - x][y];
            }
        }
        var kicks = [0, -1, 1, -2, 2];
        var oldMatrix = currentPiece.matrix;
        for (var i = 0; i < kicks.length; i++) {
            var testX = currentPiece.x + kicks[i];
            currentPiece.matrix = rotated;
            if (!collidesAt(rotated, testX, currentPiece.y)) {
                currentPiece.x = testX;
                sfx('rotate');
                notePlayerMoved();
                return;
            }
        }
        currentPiece.matrix = oldMatrix;
    }

    // 贴地后挪位 / 转块可以重置落定缓冲，但次数有上限
    function notePlayerMoved() {
        if (lockTimer <= 0) return;
        if (lockResets >= MAX_LOCK_RESETS) return;
        lockResets += 1;
        lockTimer = 0;
    }

    // isPlayer = 玩家主动软降（加 1 分）
    // 注意：撞到地面时不再立刻落定，交给 lockTimer 兜底，
    // 否则按住 ↓ 的连发会在贴地那一帧把方块砸死，一块接一块来不及反应
    function softDrop(isPlayer) {
        if (!canPlay()) return;
        if (isPlayer && downLatched) return;
        if (!checkCollision(currentPiece, 0, 1)) {
            currentPiece.y += 1;
            lockTimer = 0;
            if (isPlayer) score += 1;
            dropCounter = 0;
        }
    }

    function hardDrop() {
        if (!canPlay()) return;
        var dist = 0;
        while (dist < BOARD_HEIGHT && !checkCollision(currentPiece, 0, 1)) {
            currentPiece.y += 1;
            dist += 1;
        }
        if (dist > 0) {
            score += dist * 2;
            pulse(scoreEl);
            shake(2.5, 130);
        }
        // 按住 ↓ 时空格速降过一次，也要等松手再继续
        if (downHeld) downLatched = true;
        lockPiece();
        dropCounter = 0;
    }

    // 暂存：第一次把当前块存起来，之后是交换。每块只能用一次。
    function holdPiece() {
        if (!canPlay() || !canHold) return;
        var t = currentPiece.type;
        if (holdType === null || holdType === undefined) {
            holdType = t;
            currentPiece = nextPiece;
            nextPiece = makePiece();
        } else {
            var swap = holdType;
            holdType = t;
            currentPiece = makePieceOf(swap);
        }
        canHold = false;
        sfx('hold');
        flashSlot(holdCanvas);

        drawMini(holdCtx, holdCanvas, holdType);
        drawMini(nextCtx, nextCanvas, nextPiece ? nextPiece.type : null);

        if (checkCollision(currentPiece)) {
            currentPiece = null;
            endRound(false);
        }
    }

    /* ---------------- 落定 / 消行 ---------------- */
    function lockPiece() {
        if (!currentPiece) return;
        var piece = currentPiece;
        var overflow = false;

        for (var y = 0; y < piece.matrix.length; y++) {
            for (var x = 0; x < piece.matrix[y].length; x++) {
                if (!piece.matrix[y][x]) continue;
                var ny = piece.y + y;
                var nx = piece.x + x;
                if (ny < 0) { overflow = true; continue; }
                if (nx < 0 || nx >= BOARD_WIDTH) continue;
                board[ny][nx] = piece.color;
            }
        }

        if (MODES[modeId].revealMs) {
            revealUntil = performance.now() + MODES[modeId].revealMs;
        }

        currentPiece = null;
        canHold = true;
        lockTimer = 0;
        lockResets = 0;
        // 落地这一刻如果还按着 ↓，下一块必须松手后才会继续响应软降
        if (downHeld) downLatched = true;
        sfx('lock');

        if (overflow) {
            endRound(false);
            return;
        }

        var fullRows = findFullRows();
        if (fullRows.length) {
            // 先别急着删：进入定格表演，320ms 后再真正塌下来
            startClear(fullRows);
            updateHud();
            return;
        }

        combo = 0;
        updateHud();
        afterLock();
    }

    function afterLock() {
        if (modeId === 'sprint' && lines >= MODES.sprint.target) {
            endRound(true);
            return;
        }
        if (modeId === 'dig' && countGarbage() === 0) {
            endRound(true);
            return;
        }
        spawnPiece();
    }

    function findFullRows() {
        var rows = [];
        for (var y = 0; y < BOARD_HEIGHT; y++) {
            var full = true;
            for (var x = 0; x < BOARD_WIDTH; x++) {
                if (!board[y][x]) { full = false; break; }
            }
            if (full) rows.push(y);
        }
        return rows;
    }

    function startClear(rows) {
        clearing = true;
        clearRows = rows;
        clearTimer = 0;

        for (var i = 0; i < rows.length; i++) burstRow(rows[i]);
        shake(rows.length >= 4 ? 9 : 2 + rows.length * 1.6, rows.length >= 4 ? 320 : 200);
    }

    function finishClear() {
        var rows = clearRows.slice();
        var count = rows.length;
        var topRow = rows[0];

        for (var i = rows.length - 1; i >= 0; i--) {
            board.splice(rows[i], 1);
            board.unshift(Array(BOARD_WIDTH).fill(0));
        }
        clearing = false;
        clearRows = [];
        clearTimer = 0;

        var prevLevel = level;
        lines += count;
        level = 1 + Math.floor(lines / 10);

        combo += 1;

        var base = LINE_SCORE[count] || 800;
        var gain = base * level;
        if (combo > 1) gain += (combo - 1) * 50 * level;

        // 完美清除：一次把整个场地清空，给一笔重奖
        var perfect = isBoardEmpty();
        if (perfect) gain += 1000 * level;

        score += gain;

        // 分数飘字落在刚消掉的位置上，让「加了多少」有落点
        addFloat('+' + gain, canvas.width / 2, topRow * BLOCK_SIZE + BLOCK_SIZE, perfect ? '#fff3c4' : '#ffd98a', perfect ? 26 : 22);

        if (perfect) {
            banner('PERFECT', '完美清除 · 全场清空');
            sfx('perfect');
        } else if (count === 4) {
            banner('TETRIS', '四行消除' + (combo > 1 ? ' · 连击 ×' + combo : ''));
            sfx('tetris');
        } else if (count === 3) {
            banner('TRIPLE', '三行消除' + (combo > 1 ? ' · 连击 ×' + combo : ''));
            sfx('clear', combo);
        } else if (combo >= 2) {
            banner('连击 ×' + combo, LINE_NAME[count] + '消除');
            sfx('clear', combo);
        } else {
            sfx('clear', combo);
        }

        if (level > prevLevel) {
            showToast('等级提升 · ' + level + ' 级', 'is-good');
            sfx('levelup');
        }

        pulse(scoreEl);
        updateHud();
        afterLock();

        // 消完可能已经判定结束，别再去碰新块
        if (!gameOver) render();
    }

    // 把某一行打成碎块：按格子的颜色各飞几片
    function burstRow(row) {
        for (var x = 0; x < BOARD_WIDTH; x++) {
            var color = board[row][x];
            if (!color) continue;
            for (var n = 0; n < 2; n++) {
                particles.push({
                    x: x * BLOCK_SIZE + BLOCK_SIZE / 2,
                    y: row * BLOCK_SIZE + BLOCK_SIZE / 2,
                    vx: (Math.random() - 0.5) * 8,
                    vy: (Math.random() - 1.6) * 6.5,
                    life: 340 + Math.random() * 280,
                    size: BLOCK_SIZE * (0.2 + Math.random() * 0.34),
                    color: color === GARBAGE_COLOR ? '#b9ae9c' : color,
                    rot: Math.random() * 6.28,
                    spin: (Math.random() - 0.5) * 0.42
                });
            }
        }
    }

    function addFloat(text, x, y, color, size) {
        floats.push({ text: text, x: x, y: y, color: color, size: size, life: 760 });
    }

    function shake(mag, dur) {
        shakeMag = mag;
        shakeDur = dur;
        shakeLeft = dur;
    }

    function spawnPiece() {
        currentPiece = nextPiece || makePiece();
        nextPiece = makePiece();
        lockTimer = 0;
        lockResets = 0;
        drawMini(nextCtx, nextCanvas, nextPiece.type);
        if (checkCollision(currentPiece)) {
            currentPiece = null;
            endRound(false);
        }
    }

    /* ---------------- 上升模式的垃圾行 ---------------- */
    function pushGarbageRow() {
        if (gameOver) return;

        // 顶行已经被占，再顶就出界
        var topUsed = false;
        for (var x = 0; x < BOARD_WIDTH; x++) {
            if (board[0][x]) { topUsed = true; break; }
        }
        if (topUsed) {
            endRound(false);
            return;
        }

        var holes = Math.random() < 0.62 ? 1 : 2;
        var row = Array(BOARD_WIDTH).fill(GARBAGE_COLOR);
        var holeSet = {};
        while (Object.keys(holeSet).length < holes) {
            holeSet[Math.floor(Math.random() * BOARD_WIDTH)] = true;
        }
        Object.keys(holeSet).forEach(function (k) {
            row[Number(k)] = 0;
        });

        board.shift();
        board.push(row);

        // 正在下落的方块被顶起来
        var guard = 0;
        while (currentPiece && checkCollision(currentPiece) && guard < 25) {
            currentPiece.y -= 1;
            guard += 1;
        }
        if (currentPiece && (currentPiece.y < 0 || checkCollision(currentPiece))) {
            endRound(false);
            return;
        }

        sfx('rise');
        showToast('垃圾上升 +1 行', 'is-warn');
        shake(5, 220);
        updateHud();
    }

    /* ---------------- 一局结束 ---------------- */
    function endRound(isWin) {
        if (gameOver) return;
        gameOver = true;
        win = !!isWin;
        clearing = false;
        clearRows = [];
        stopGate();
        sfx(win ? 'win' : 'over');

        var prevBest = bestScores[modeId] || 0;
        saveBest();

        if (!playRecorded && window.GameLimit) {
            playRecorded = true;
            try {
                window.GameLimit.count('tetris');
            } catch (e) {}
        }

        if (score > prevBest && score > 0) {
            showToast('新纪录 · ' + score, 'is-good');
        }

        updateHud();
        render();
    }

    /* ---------------- 新开一局 ---------------- */
    function newGame(id) {
        stopGate();

        modeId = MODES[id] ? id : 'classic';
        modeTabs.forEach(function (tab) {
            var active = tab.getAttribute('data-mode') === modeId;
            tab.classList.toggle('is-active', active);
            tab.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        tipEl.textContent = MODES[modeId].tip;

        // 清掉上一局残留的提示条 / 横幅
        if (toastEl) {
            window.clearTimeout(toastTimer);
            toastEl.className = 'toast';
            toastEl.textContent = '';
        }
        if (bannerEl) {
            window.clearTimeout(bannerTimer);
            bannerEl.className = 'banner';
            bannerEl.textContent = '';
        }

        board = createEmptyBoard();
        score = 0;
        lines = 0;
        level = 1;
        elapsed = 0;
        dropCounter = 0;
        riseClock = 0;
        combo = 0;
        revealUntil = 0;
        hudSecond = -1;

        clearing = false;
        clearRows = [];
        clearTimer = 0;
        particles = [];
        floats = [];
        shakeLeft = 0;
        canvas.style.transform = '';

        holdType = null;
        canHold = true;

        lockTimer = 0;
        lockResets = 0;
        downHeld = false;
        downLatched = false;

        gameOver = false;
        win = false;
        isPaused = false;
        playRecorded = false;
        bag = [];
        currentPiece = null;
        nextPiece = makePiece();
        pauseBtn.textContent = '暂停';

        if (modeId === 'dig') seedDigBoard();

        spawnPiece();
        updateHud();
        drawMini(holdCtx, holdCanvas, null);
        render();

        createGate();

        // 局数上限锁定中：先停着，等遮罩上的倒计时结束
        if (isLimitLocked()) {
            isPaused = true;
            pauseBtn.textContent = '继续';
        }

        lastTime = performance.now();
        startLoop();
    }

    function seedDigBoard() {
        for (var y = BOARD_HEIGHT - 6; y < BOARD_HEIGHT; y++) {
            var holes = Math.random() < 0.6 ? 1 : 2;
            var holeSet = {};
            while (Object.keys(holeSet).length < holes) {
                holeSet[Math.floor(Math.random() * BOARD_WIDTH)] = true;
            }
            for (var x = 0; x < BOARD_WIDTH; x++) {
                board[y][x] = holeSet[x] ? 0 : GARBAGE_COLOR;
            }
        }
    }

    function isLimitLocked() {
        if (!window.GameLimit || typeof window.GameLimit.status !== 'function') return false;
        try {
            return !!window.GameLimit.status().locked;
        } catch (e) {
            return false;
        }
    }

    /* ---------------- 主循环 ---------------- */
    function startLoop() {
        if (rafId) return;
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(frame);
    }

    function frame(t) {
        rafId = window.requestAnimationFrame(frame);

        var dt = t - lastTime;
        lastTime = t;
        if (!(dt > 0)) dt = 0;
        if (dt > 120) dt = 120;

        if (!isPaused && !gameOver) update(dt);
        render();
    }

    function update(dt) {
        elapsed += dt;

        var sec = Math.floor(elapsed / 1000);
        if (sec !== hudSecond) {
            hudSecond = sec;
            updateHud();
        }

        // 特效不跟着暂停逻辑走，始终按真实时间衰减
        updateEffects(dt);

        if (clearing) {
            // 消行定格：这段时间不重力、不吃输入，专心表演
            clearTimer += dt;
            if (clearTimer >= CLEAR_DURATION) finishClear();
        } else {
            // 自动下落：不同模式不同重力
            var interval = MODES[modeId].gravity(level);
            dropCounter += dt;
            if (dropCounter >= interval) {
                dropCounter = 0;
                softDrop(false);
            }
            if (gameOver) return;

            // 贴地缓落定：落不下去就先开始计时，到点才真正固定，
            // 中途还能左右挪 / 转块（次数有上限）
            if (currentPiece) {
                if (checkCollision(currentPiece, 0, 1)) {
                    lockTimer += dt;
                    if (lockTimer >= LOCK_DELAY) {
                        lockPiece();
                        if (gameOver) return;
                    }
                } else {
                    lockTimer = 0;
                }
            }

            // 上升模式：定时顶垃圾行
            if (modeId === 'riser') {
                riseClock += dt;
                if (riseClock >= MODES.riser.riseEvery) {
                    riseClock = 0;
                    pushGarbageRow();
                    if (gameOver) return;
                }
            }
        }

        // 局间门禁计时（只在实际游玩时走）
        if (gate && dt > 0) {
            gate.tick(Math.min(dt, 1000) / 1000);
        }
    }

    function updateEffects(dt) {
        var i;
        for (i = particles.length - 1; i >= 0; i--) {
            var p = particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            p.vy += 0.05 * dt / 16;
            p.x += p.vx * dt / 16;
            p.y += p.vy * dt / 16;
            p.vx *= 0.994;
            p.rot += p.spin * dt / 16;
        }

        for (i = floats.length - 1; i >= 0; i--) {
            var f = floats[i];
            f.life -= dt;
            f.y -= 0.05 * dt;
            if (f.life <= 0) floats.splice(i, 1);
        }

        if (shakeLeft > 0) {
            shakeLeft -= dt;
            if (shakeLeft <= 0) {
                shakeLeft = 0;
                canvas.style.transform = '';
            } else {
                var k = shakeLeft / shakeDur;
                var m = shakeMag * k * k;
                canvas.style.transform = 'translate3d(' +
                    ((Math.random() * 2 - 1) * m).toFixed(2) + 'px,' +
                    ((Math.random() * 2 - 1) * m).toFixed(2) + 'px,0)';
            }
        }
    }

    /* ---------------- 绘制 ---------------- */
    function drawBlock(context, x, y, color, size) {
        context.fillStyle = color;
        context.fillRect(x, y, size - 1, size - 1);
        context.fillStyle = 'rgba(255,255,255,0.24)';
        context.fillRect(x + 2, y + 2, size - 5, Math.max(1, size * 0.14));
        context.strokeStyle = 'rgba(0,0,0,0.32)';
        context.lineWidth = 1;
        context.strokeRect(x + 0.5, y + 0.5, size - 2, size - 2);
    }

    function drawPiece(context, piece, size) {
        for (var y = 0; y < piece.matrix.length; y++) {
            for (var x = 0; x < piece.matrix[y].length; x++) {
                if (!piece.matrix[y][x]) continue;
                if (piece.y + y < 0) continue;
                drawBlock(context, (piece.x + x) * size, (piece.y + y) * size, piece.color, size);
            }
        }
    }

    function drawGhost() {
        if (!currentPiece) return;
        var matrix = currentPiece.matrix;
        var gy = currentPiece.y;
        while (gy < BOARD_HEIGHT && !collidesAt(matrix, currentPiece.x, gy + 1)) gy += 1;
        if (gy === currentPiece.y) return;

        ctx.save();
        // 只描边不填实：比半透明填充更容易一眼看到落点
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = currentPiece.color;
        ctx.lineWidth = 2;
        for (var y = 0; y < matrix.length; y++) {
            for (var x = 0; x < matrix[y].length; x++) {
                if (!matrix[y][x]) continue;
                if (gy + y < 0) continue;
                ctx.globalAlpha = 0.08;
                ctx.fillStyle = currentPiece.color;
                ctx.fillRect((currentPiece.x + x) * BLOCK_SIZE + 1, (gy + y) * BLOCK_SIZE + 1, BLOCK_SIZE - 3, BLOCK_SIZE - 3);
                ctx.globalAlpha = 0.5;
                ctx.strokeRect((currentPiece.x + x) * BLOCK_SIZE + 1.5, (gy + y) * BLOCK_SIZE + 1.5, BLOCK_SIZE - 4, BLOCK_SIZE - 4);
            }
        }
        ctx.restore();
    }

    function drawGrid() {
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        for (var x = 1; x < BOARD_WIDTH; x++) {
            ctx.beginPath();
            ctx.moveTo(x * BLOCK_SIZE + 0.5, 0);
            ctx.lineTo(x * BLOCK_SIZE + 0.5, canvas.height);
            ctx.stroke();
        }
        for (var y = 1; y < BOARD_HEIGHT; y++) {
            ctx.beginPath();
            ctx.moveTo(0, y * BLOCK_SIZE + 0.5);
            ctx.lineTo(canvas.width, y * BLOCK_SIZE + 0.5);
            ctx.stroke();
        }
    }

    // 侧栏里的小预览（暂存 / 下一个）共用一套画法
    function drawMini(context, cvs, type) {
        context.clearRect(0, 0, cvs.width, cvs.height);
        if (type === null || type === undefined || !SHAPES[type]) return;

        var m = SHAPES[type];
        var minX = 9, maxX = -1, minY = 9, maxY = -1;
        for (var y = 0; y < m.length; y++) {
            for (var x = 0; x < m[y].length; x++) {
                if (!m[y][x]) continue;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
        if (maxX < 0) return;

        var w = maxX - minX + 1;
        var h = maxY - minY + 1;
        var cell = Math.min(16, Math.floor(Math.min(cvs.width, cvs.height) / Math.max(w, h)) - 2);
        var offsetX = (cvs.width - w * cell) / 2;
        var offsetY = (cvs.height - h * cell) / 2;

        for (var y2 = minY; y2 <= maxY; y2++) {
            for (var x2 = minX; x2 <= maxX; x2++) {
                if (!m[y2][x2]) continue;
                drawBlock(
                    context,
                    offsetX + (x2 - minX) * cell,
                    offsetY + (y2 - minY) * cell,
                    COLORS[type],
                    cell
                );
            }
        }
    }

    function drawBoard(now) {
        var p = clearing ? Math.min(1, clearTimer / CLEAR_DURATION) : 0;

        // 隐形模式：只有落定后的一小段时间显示已堆叠的方块
        var showLocked = modeId !== 'invisible' || now < revealUntil;
        if (!showLocked) return;

        for (var y = 0; y < BOARD_HEIGHT; y++) {
            var isClearRow = clearing && clearRows.indexOf(y) !== -1;
            for (var x = 0; x < BOARD_WIDTH; x++) {
                if (!board[y][x]) continue;
                if (!isClearRow) {
                    drawBlock(ctx, x * BLOCK_SIZE, y * BLOCK_SIZE, board[y][x], BLOCK_SIZE);
                    continue;
                }
                // 正在消的行：整行被白光吞掉，并向中线收缩
                ctx.save();
                ctx.globalAlpha = Math.max(0, 1 - p * 0.95);
                ctx.translate(x * BLOCK_SIZE + BLOCK_SIZE / 2, y * BLOCK_SIZE + BLOCK_SIZE / 2);
                ctx.scale(1 - p * 0.72, 1 - p * 0.5);
                drawBlock(ctx, -BLOCK_SIZE / 2, -BLOCK_SIZE / 2, board[y][x], BLOCK_SIZE);
                ctx.restore();
            }
        }

        // 白色光带扫过整行
        if (clearing) {
            for (var r = 0; r < clearRows.length; r++) {
                var ry = clearRows[r] * BLOCK_SIZE;
                var fade = Math.max(0, 1 - p);
                var grd = ctx.createLinearGradient(0, ry, 0, ry + BLOCK_SIZE);
                grd.addColorStop(0, 'rgba(255,244,214,0)');
                grd.addColorStop(0.5, 'rgba(255,249,228,' + (0.92 * fade).toFixed(3) + ')');
                grd.addColorStop(1, 'rgba(255,244,214,0)');
                ctx.fillStyle = grd;
                ctx.fillRect(0, ry, canvas.width, BLOCK_SIZE);
            }
        }
    }

    function drawEffects() {
        var i;
        for (i = 0; i < particles.length; i++) {
            var p = particles[i];
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 420));
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
            ctx.restore();
        }

        for (i = 0; i < floats.length; i++) {
            var f = floats[i];
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 700));
            ctx.fillStyle = f.color;
            ctx.font = '700 ' + f.size + 'px "SF Mono", Menlo, Consolas, monospace';
            ctx.textAlign = 'center';
            ctx.shadowColor = 'rgba(0,0,0,0.6)';
            ctx.shadowBlur = 8;
            ctx.fillText(f.text, f.x, f.y);
            ctx.restore();
        }
        ctx.textAlign = 'left';
    }

    // 堆到接近顶部时，顶端泛起红光，提示「快撑不住了」
    function drawDanger(now) {
        if (gameOver || isPaused) return;
        var danger = false;
        for (var y = 0; y < 4 && !danger; y++) {
            for (var x = 0; x < BOARD_WIDTH; x++) {
                if (board[y][x]) { danger = true; break; }
            }
        }
        if (!danger) return;

        var pulseA = 0.12 + 0.1 * Math.sin(now / 200);
        var g = ctx.createLinearGradient(0, 0, 0, canvas.height * 0.42);
        g.addColorStop(0, 'rgba(233,102,92,' + pulseA.toFixed(3) + ')');
        g.addColorStop(1, 'rgba(233,102,92,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, canvas.width, canvas.height * 0.42);
    }

    function render() {
        var now = performance.now();

        ctx.fillStyle = '#120d09';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        drawBoard(now);
        drawGrid();
        drawDanger(now);

        if (currentPiece && !gameOver) {
            if (modeId !== 'invisible') drawGhost();
            drawPiece(ctx, currentPiece, BLOCK_SIZE);
        }

        drawEffects();

        if (isPaused && !gameOver) {
            overlay('已暂停', ['按 P 或点「继续」接着玩']);
        } else if (gameOver) {
            if (win) {
                overlay(winTitle(), winLines());
            } else {
                overlay('游戏结束', [
                    '分数 ' + score + ' · ' + fmtTime(elapsed),
                    '点「再来一局」或按 R 重开'
                ]);
            }
        }

        if (modeId === 'invisible' && !gameOver && !isPaused && now > revealUntil) {
            ctx.fillStyle = 'rgba(224,199,155,0.55)';
            ctx.font = '12px "PingFang SC", Arial';
            ctx.textAlign = 'center';
            ctx.fillText('记忆模式 · 堆叠已隐去', canvas.width / 2, 18);
            ctx.textAlign = 'left';
        }
    }

    function overlay(title, subtitleLines) {
        ctx.fillStyle = 'rgba(10, 7, 4, 0.82)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#e0c79b';
        ctx.font = '600 34px "PingFang SC", "Helvetica Neue", Arial';
        ctx.fillText(title, canvas.width / 2, canvas.height / 2 - 30);

        ctx.fillStyle = 'rgba(224, 199, 155, 0.78)';
        ctx.font = '14px "PingFang SC", "Helvetica Neue", Arial';
        (subtitleLines || []).forEach(function (line, i) {
            ctx.fillText(line, canvas.width / 2, canvas.height / 2 + 10 + i * 26);
        });
        ctx.textAlign = 'left';
    }

    function winTitle() {
        if (modeId === 'sprint') return '冲刺完成';
        if (modeId === 'dig') return '垃圾清空';
        return '过关';
    }

    function winLines() {
        if (modeId === 'sprint') {
            return ['40 行 · 用时 ' + fmtTime(elapsed), '分数 ' + score, '点「再来一局」或按 R'];
        }
        if (modeId === 'dig') {
            return ['用时 ' + fmtTime(elapsed), '分数 ' + score, '点「再来一局」或按 R'];
        }
        return ['分数 ' + score];
    }

    /* ---------------- HUD ---------------- */
    function fmtTime(ms) {
        var total = Math.max(0, Math.floor(ms / 1000));
        var m = Math.floor(total / 60);
        var s = total % 60;
        return m + ':' + (s < 10 ? '0' + s : s);
    }

    function updateHud() {
        scoreEl.textContent = score;

        if (modeId === 'sprint') {
            goalLabelEl.textContent = '行数';
            goalValueEl.textContent = Math.min(lines, MODES.sprint.target) + '/' + MODES.sprint.target;
        } else if (modeId === 'dig') {
            goalLabelEl.textContent = '垃圾';
            goalValueEl.textContent = countGarbage();
        } else {
            goalLabelEl.textContent = '等级';
            goalValueEl.textContent = level;
        }

        comboEl.textContent = combo > 1 ? '×' + combo : '－';
        timeEl.textContent = fmtTime(elapsed);

        var best = bestScores[modeId] || 0;
        bestEl.textContent = '最高 ' + Math.max(best, score);
    }

    // 数字跳一下：分数变化时的即时反馈
    function pulse(el) {
        if (!el || !el.classList) return;
        el.classList.remove('is-pop');
        void el.offsetWidth;
        el.classList.add('is-pop');
    }

    function flashSlot(cvs) {
        if (!cvs || !cvs.classList) return;
        cvs.classList.remove('is-flash');
        void cvs.offsetWidth;
        cvs.classList.add('is-flash');
    }

    function banner(title, sub) {
        if (!bannerEl) return;
        bannerEl.innerHTML = '';
        bannerEl.appendChild(document.createTextNode(title));
        if (sub) {
            var small = document.createElement('small');
            small.textContent = sub;
            bannerEl.appendChild(small);
        }
        bannerEl.classList.remove('is-on');
        void bannerEl.offsetWidth;
        bannerEl.classList.add('is-on');
        window.clearTimeout(bannerTimer);
        bannerTimer = window.setTimeout(function () {
            bannerEl.className = 'banner';
        }, 1000);
    }

    function showToast(text, cls) {
        if (!toastEl) return;
        toastEl.textContent = text;
        toastEl.className = 'toast is-show' + (cls ? ' ' + cls : '');
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () {
            toastEl.className = 'toast';
        }, 1400);
    }

    /* ---------------- 暂停 ---------------- */
    function togglePause() {
        if (gameOver) return;
        if (gate && gate.locked) return; // 门禁答题中，由门禁自己控制节奏
        isPaused = !isPaused;
        pauseBtn.textContent = isPaused ? '继续' : '暂停';
        if (!isPaused) lastTime = performance.now();
        render();
        updateHud();
    }

    /* ---------------- 局间门禁 ---------------- */
    function isTouchDevice() {
        try {
            return !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
        } catch (e) {
            return false;
        }
    }

    function createGate() {
        if (!window.Gate) return;
        gate = window.Gate.create({
            everyMinutes: 5,
            challenges: ['twenty-four', 'poem', 'english'],
            // 触屏上徽标会压住底部触控键，交给门禁弹层本身提示即可
            showBadge: !isTouchDevice(),
            badgePosition: 'bottom-left',
            openOnStart: /[?&]tf24demo=1/.test(location.search),
            kicker: '局间门禁 · 俄罗斯方块',
            title: '先过一道关卡',
            note: '方块已经堆了 5 分钟。完成这道题，节奏接着走。',
            onLock: function () {
                if (gameOver) return;
                gateResume = !isPaused;
                isPaused = true;
                pauseBtn.textContent = '继续';
                render();
            },
            onUnlock: function () {
                if (!gateResume || gameOver) return;
                gateResume = false;
                isPaused = false;
                pauseBtn.textContent = '暂停';
                lastTime = performance.now();
                render();
            }
        });
    }

    function stopGate() {
        if (gate) {
            var g = gate;
            gate = null;
            g.destroy();
        }
        gateResume = false;
    }

    /* ---------------- 事件 ---------------- */
    modeTabs.forEach(function (tab) {
        tab.addEventListener('click', function () {
            ensureAudio();
            newGame(tab.getAttribute('data-mode'));
        });
    });

    pauseBtn.addEventListener('click', function () {
        ensureAudio();
        togglePause();
    });

    restartBtn.addEventListener('click', function () {
        ensureAudio();
        newGame(modeId);
    });

    soundBtn.addEventListener('click', function () {
        soundOn = !soundOn;
        try {
            localStorage.setItem('shutu.tetris.sound', soundOn ? 'on' : 'off');
        } catch (e) {}
        soundBtn.textContent = soundOn ? '🔊' : '🔇';
        soundBtn.setAttribute('aria-label', soundOn ? '关闭音效' : '开启音效');
        if (soundOn) sfx('rotate');
    });

    /* 触屏：按下即响应，左右 / 下移支持长按连发 */
    var padDelay = 0;
    var padRepeat = 0;
    var padBtn = null;

    function stopPadRepeat() {
        if (padDelay) { window.clearTimeout(padDelay); padDelay = 0; }
        if (padRepeat) { window.clearInterval(padRepeat); padRepeat = 0; }
        if (padBtn) {
            padBtn.classList.remove('is-down');
            padBtn = null;
        }
        // 松手就解除「落地后必须重新按下」的锁
        downHeld = false;
        downLatched = false;
    }

    function padAction(act) {
        if (act === 'left') movePiece('left');
        else if (act === 'right') movePiece('right');
        else if (act === 'rotate') rotatePiece();
        else if (act === 'down') softDrop(true);
        else if (act === 'drop') hardDrop();
        else if (act === 'hold') holdPiece();
    }

    if (pad) {
        pad.addEventListener('pointerdown', function (e) {
            var btn = e.target.closest ? e.target.closest('button') : null;
            if (!btn) return;
            e.preventDefault();
            ensureAudio();
            stopPadRepeat();

            var act = btn.getAttribute('data-act');
            padBtn = btn;
            btn.classList.add('is-down');
            if (act === 'down') downHeld = true;
            padAction(act);

            // 长按 160ms 后进入连发，手机上不用一下一下点
            if (act === 'left' || act === 'right' || act === 'down') {
                padDelay = window.setTimeout(function () {
                    padRepeat = window.setInterval(function () {
                        padAction(act);
                    }, act === 'down' ? 45 : 65);
                }, 160);
            }
        });

        ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (evt) {
            pad.addEventListener(evt, stopPadRepeat);
        });
    }

    document.addEventListener('keydown', function (e) {
        var key = e.key;

        if (key === 'p' || key === 'P') {
            if (e.repeat) return;
            e.preventDefault();
            togglePause();
            return;
        }
        if (key === 'r' || key === 'R') {
            if (e.repeat) return;
            e.preventDefault();
            newGame(modeId);
            return;
        }
        if (key === 'c' || key === 'C') {
            if (e.repeat) return;
            e.preventDefault();
            ensureAudio();
            holdPiece();
            return;
        }
        if (gameOver || isPaused) return;

        switch (key) {
            // 左右允许系统连发，挪位不会砸块，连发反而顺手
            case 'ArrowLeft':
                e.preventDefault();
                movePiece('left');
                break;
            case 'ArrowRight':
                e.preventDefault();
                movePiece('right');
                break;
            case 'ArrowDown':
                e.preventDefault();
                downHeld = true;
                softDrop(true);
                break;
            case 'ArrowUp':
                // 转块只认第一次按下，否则按住 ↑ 会疯狂旋转
                if (e.repeat) { e.preventDefault(); return; }
                e.preventDefault();
                rotatePiece();
                break;
            case ' ':
            case 'Spacebar':
                // 速降只认第一次按下：按住空格不再一块接一块往下砸
                if (e.repeat) { e.preventDefault(); return; }
                e.preventDefault();
                hardDrop();
                break;
            default:
                return;
        }
        ensureAudio();
    });

    document.addEventListener('keyup', function (e) {
        if (e.key === 'ArrowDown') {
            downHeld = false;
            downLatched = false;
        }
    });

    // 切走窗口时收不到 keyup，回来必须把按住状态清干净，否则 ↓ 会一直失效
    window.addEventListener('blur', function () {
        downHeld = false;
        downLatched = false;
        stopPadRepeat();
    });

    // 全站强制休息：暂停游戏，休息结束后自动接着玩
    document.addEventListener('playclock:breakstart', function () {
        if (gameOver || isPaused) {
            pcResume = false;
            return;
        }
        pcResume = true;
        isPaused = true;
        pauseBtn.textContent = '继续';
        render();
    });

    document.addEventListener('playclock:breakend', function () {
        if (!pcResume || gameOver) return;
        pcResume = false;
        isPaused = false;
        pauseBtn.textContent = '暂停';
        lastTime = performance.now();
        render();
    });

    /* ---------------- 调试钩子（仅 ?debug=1 时挂载，正常游玩不暴露） ---------------- */
    if (/[?&]debug=1/.test(location.search)) {
        window.__tetris = {
            snapshot: function () {
                return {
                    modeId: modeId,
                    score: score,
                    lines: lines,
                    level: level,
                    elapsed: elapsed,
                    combo: combo,
                    hold: holdType,
                    clearing: clearing,
                    gameOver: gameOver,
                    win: win,
                    isPaused: isPaused,
                    board: board.map(function (row) { return row.slice(); }),
                    current: currentPiece
                        ? { x: currentPiece.x, y: currentPiece.y, type: currentPiece.type }
                        : null
                };
            },
            newGame: newGame,
            hardDrop: hardDrop,
            move: movePiece,
            rotate: rotatePiece,
            hold: holdPiece,
            endRound: endRound,
            setLines: function (v) { lines = v; },
            setBoard: function (rows) { board = rows; },
            // 手动推一帧：给自动化测试用（无头浏览器里 rAF 会被限流）
            step: function (ms) {
                if (!isPaused && !gameOver) update(ms || 16);
                render();
            },
            openGate: function () { if (gate) gate.openNow(); },
            closeGate: function () { if (gate) gate.close(); }
        };
    }

    /* ---------------- 启动 ---------------- */
    soundBtn.textContent = soundOn ? '🔊' : '🔇';
    soundBtn.setAttribute('aria-label', soundOn ? '关闭音效' : '开启音效');
    newGame('classic');
});
/* 霓虹狂飙 · 运行状态、存档与共享计算 */
(function (global) {
  "use strict";

  var app = global.Racing;
  var State = app.State = {};
  var CARS = app.Config.CARS;
  var CAR_Y = app.Config.CAR_Y;
  var LEVELS = app.Config.LEVELS;
  var SURFACES = app.Config.SURFACES;
  var W = app.Config.W;
  var clamp = app.Util.clamp;
  var randInt = app.Util.randInt;

  /* ---------------- 存档 ---------------- */
  var SAVE_KEY = 'shutu.racing.v1';
  var save = { v: 1, best: {}, stars: {}, unlocked: 1, car: 'gt', surface: 'asphalt' };

  function loadSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return;
      save.best = obj.best && typeof obj.best === 'object' ? obj.best : {};
      save.stars = obj.stars && typeof obj.stars === 'object' ? obj.stars : {};
      save.unlocked = clamp(Number(obj.unlocked) || 1, 1, LEVELS.length);
      save.car = CARS.some(function (c) { return c.id === obj.car; }) ? obj.car : 'gt';
      save.surface = SURFACES.some(function (s) { return s.id === obj.surface; }) ? obj.surface : 'asphalt';
    } catch (e) {
      /* 隐私模式或损坏存档：退回默认 */
    }
  }

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
  }
  var MUTE_KEY = 'shutu.racing.mute.v1';
  function loadNumber(key, fallback) {
    try {
      var v = Number(localStorage.getItem(key));
      return isFinite(v) ? v : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function saveNumber(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) { /* ignore */ }
  }
  /* ---------------- 运行时状态 ---------------- */
  // 调试免伤：?god=1，仅用于检查关卡结算
  var GOD = /[?&]god=1/.test(location.search);

  var G = {
    mode: 'menu',
    levelIndex: 0,
    surface: 'asphalt',
    carId: 'gt',
    travelled: 0,
    totalPx: 1,
    phase: 1.2,
    amp: 150,
    carX: W / 2,
    carVX: 0,
    carAngle: 0,
    speed: 0,
    hearts: 3,
    maxHearts: 3,
    nitro: 0.25,
    nitroTime: 0,
    score: 0,
    coins: 0,
    nearCount: 0,
    combo: 0,
    comboTimer: 0,
    maxCombo: 0,
    driftScore: 0,
    driftTime: 0,
    drifting: false,
    iceT: 0,
    slowMul: 1,
    offRoad: false,
    invuln: 0,
    shield: 0,
    time: 0,
    clock: 0,
    countdown: 0,
    pointerX: null,
    pointerActive: false,
    shake: 0,
    flash: 0,
    entities: [],
    particles: [],
    floats: [],
    nextSpawn: 0,
    par: 1,
    manualPaused: false,
    gatePaused: false,
    breakPaused: false,
    banner: null,
    lastHud: {},
    chaseX: W / 2,
    chaseWarn: 0,
    finishBonus: 0,
    newBest: false
  };

  var keys = { left: false, right: false, up: false, down: false };
  State.lastTs = performance.now();
  State.gate = null;
  function level() { return LEVELS[G.levelIndex] || LEVELS[0]; }
  function surf() {
    for (var i = 0; i < SURFACES.length; i++) if (SURFACES[i].id === G.surface) return SURFACES[i];
    return SURFACES[0];
  }
  function car() {
    for (var i = 0; i < CARS.length; i++) if (CARS[i].id === G.carId) return CARS[i];
    return CARS[0];
  }
  /* ---------------- 弯道与投影 ---------------- */
  function curveAt(d) {
    var ph = G.phase;
    return W / 2 +
      Math.sin(d / 2700 + ph) * G.amp +
      Math.sin(d / 980 + ph * 1.7) * G.amp * 0.28 +
      Math.sin(d / 5200 + ph * 0.6) * G.amp * 0.55;
  }

  function proj(d) {
    var delta = d - G.travelled;
    var y, s;
    if (delta >= 0) {
      y = CAR_Y - (delta * 0.62) / (1 + delta / 3000);
      s = 1 / (1 + delta / 2600);
    } else {
      y = CAR_Y - delta * 0.62;
      s = 1;
    }
    return { y: y, s: s, delta: delta };
  }

  function laneOff(i) { return [-186, -62, 62, 186][i]; }
  function randLane() { return randInt(0, 3); }

  State.G = G;
  State.save = save;
  State.surf = surf;
  State.car = car;
  State.level = level;
  State.persist = persist;
  State.curveAt = curveAt;
  State.keys = keys;
  State.randLane = randLane;
  State.laneOff = laneOff;
  State.proj = proj;
  State.GOD = GOD;
  State.saveNumber = saveNumber;
  State.MUTE_KEY = MUTE_KEY;
  State.loadSave = loadSave;
  State.loadNumber = loadNumber;
})(window);

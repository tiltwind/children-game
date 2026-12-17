/* 穿云战机 · 运行状态、存档与共享计算 */
(function (global) {
  "use strict";

  var app = global.Plane;
  var State = app.State = {};
  var H = app.Config.H;
  var ZONES = app.Config.ZONES;

  var BEST_KEY = 'shutu.plane.best.v1';
  var MUTE_KEY = 'shutu.plane.mute.v1';
  /* ---------------- 存档 ---------------- */
  function loadNumber(key, fallback) {
    try {
      var v = Number(localStorage.getItem(key));
      return isFinite(v) && v > 0 ? v : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function saveNumber(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) { /* 隐私模式忽略 */ }
  }

  /* ---------------- 游戏状态 ---------------- */
  var G = {
    mode: 'menu',            // menu / playing / over
    clock: 0,
    bgScroll: 0,
    menuT: 0,
    time: 0,
    dist: 0,
    speed: 300,
    score: 0,
    best: loadNumber(BEST_KEY, 0),
    lives: 3,
    energy: 100,
    combo: 0,
    mult: 1,
    comboTimer: 0,
    maxCombo: 0,
    shield: 0,
    slow: 0,
    inv: 0,
    dashT: 0,
    dashCd: 0,
    zone: 0,
    pal: ZONES[0],
    lastGap: null,
    gateIn: 1200,
    rockIn: 2200,
    droneIn: 99999,
    powerIn: 3400,
    shake: 0,
    flash: 0,
    hitFlash: 0,
    manualPaused: false,
    gatePaused: false,
    breakPaused: false,
    endingAt: 0
  };

  var player = { x: 250, y: H / 2, vy: 0, angle: 0, trailT: 0, exT: 0 };
  State.targetY = H / 2;
  var keys = { up: false, down: false };
  State.gates = [];
  State.asteroids = [];
  State.drones = [];
  State.orbs = [];
  State.powers = [];
  State.particles = [];
  State.floats = [];
  State.trail = [];
  var nebulas = [
    { x: 0.12, y: 0.24, r: 0.6, p: 0.035, ph: 0 },
    { x: 0.55, y: 0.78, r: 0.52, p: 0.06, ph: 1.7 },
    { x: 0.95, y: 0.32, r: 0.45, p: 0.09, ph: 3.1 }
  ];
  State.last = 0;
  State.gate = null;

  State.loadNumber = loadNumber;
  State.MUTE_KEY = MUTE_KEY;
  State.G = G;
  State.nebulas = nebulas;
  State.keys = keys;
  State.player = player;
  State.saveNumber = saveNumber;
  State.BEST_KEY = BEST_KEY;
})(window);

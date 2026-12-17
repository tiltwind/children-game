/* 穿云战机 · 键鼠、触屏与页面事件 */
(function (global) {
  "use strict";

  var app = global.Plane;
  var G = app.State.G;
  var H = app.Config.H;
  var canvas = app.Render.canvas;
  var State = app.State;
  var MUTE_KEY = app.State.MUTE_KEY;
  var keys = app.State.keys;
  var saveNumber = app.State.saveNumber;
  var clamp = app.Util.clamp;
  var SFX = app.Audio.SFX;
  var setupCanvas = app.Render.setupCanvas;

  function bindEvents(actions) {
    var $ = app.Util.$;
    var overOv = $('overOv');
    var startBtn = $('startBtn');
    var retryBtn = $('retryBtn');
    var resumeBtn = $('resumeBtn');
    var pauseBtn = $('pauseBtn');
    var soundBtn = $('soundBtn');
    var dashBtn = $('dashBtn');
    var pauseOv = $('pauseOv');

    /* ---------------- 输入 ---------------- */
    function pointerY(e) {
      var r = canvas.getBoundingClientRect();
      return (e.clientY - r.top) / r.height * H;
    }

    canvas.addEventListener('pointermove', function (e) {
      if (G.mode !== 'playing' || actions.isPaused()) return;
      State.targetY = clamp(pointerY(e), 50, H - 52);
    });

    canvas.addEventListener('pointerdown', function (e) {
      if (G.mode !== 'playing' || actions.isPaused()) return;
      if (e.cancelable) e.preventDefault();
      State.targetY = clamp(pointerY(e), 50, H - 52);
      if (e.pointerType === 'mouse') actions.tryDash();
    });

    canvas.addEventListener('contextmenu', function (e) {
      if (G.mode === 'playing') e.preventDefault();
    });

    window.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        keys.up = true;
        if (G.mode === 'playing') e.preventDefault();
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        keys.down = true;
        if (G.mode === 'playing') e.preventDefault();
      } else if (k === ' ' || k === 'Spacebar') {
        if (G.mode === 'playing') {
          e.preventDefault();
          actions.tryDash();
        } else if (G.mode === 'menu') {
          e.preventDefault();
          actions.startGame();
        }
      } else if (k === 'Enter') {
        if (G.mode === 'menu') actions.startGame();
        else if (G.mode === 'over' && !overOv.hidden) actions.startGame();
      } else if (k === 'p' || k === 'P' || k === 'Escape') {
        if (State.gate && State.gate.locked) return;
        actions.togglePause();
      }
    });

    window.addEventListener('keyup', function (e) {
      var k = e.key;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = false;
      if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = false;
    });

    window.addEventListener('blur', function () {
      keys.up = false;
      keys.down = false;
    });
    if (startBtn) startBtn.addEventListener('click', actions.startGame);
    if (retryBtn) retryBtn.addEventListener('click', actions.startGame);
    if (resumeBtn) resumeBtn.addEventListener('click', actions.togglePause);
    if (pauseBtn) pauseBtn.addEventListener('click', function () {
      if (G.mode === 'playing') actions.togglePause();
    });
    if (soundBtn) {
      soundBtn.addEventListener('click', function () {
        SFX.muted = !SFX.muted;
        saveNumber(MUTE_KEY, SFX.muted ? 1 : 0);
        actions.refreshSoundBtn();
        if (!SFX.muted) { SFX.init(); SFX.pickup(700); }
      });
    }
    if (dashBtn) {
      dashBtn.addEventListener('pointerdown', function (e) {
        e.stopPropagation();
        e.preventDefault();
        actions.tryDash();
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.mode === 'playing' && !actions.isPaused()) {
        G.manualPaused = true;
        pauseOv.hidden = false;
      }
    });

    document.addEventListener('playclock:breakstart', function () {
      G.breakPaused = true;
      keys.up = false;
      keys.down = false;
    });
    document.addEventListener('playclock:breakend', function () {
      G.breakPaused = false;
      State.last = performance.now();
    });

    window.addEventListener('resize', function () {
      // 只更新 DPR 相关缓存，逻辑坐标不变
      setupCanvas();
    });
  }

  app.Input = {
    bindEvents: bindEvents
  };
})(window);

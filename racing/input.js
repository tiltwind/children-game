/* 霓虹狂飙 · 键鼠、触屏与页面事件 */
(function (global) {
  "use strict";

  var app = global.Racing;
  var G = app.State.G;
  var keys = app.State.keys;
  var W = app.Config.W;
  var canvas = app.Render.canvas;
  var State = app.State;
  var save = app.State.save;
  var clamp = app.Util.clamp;
  var SFX = app.Audio.SFX;
  var setupCanvas = app.Render.setupCanvas;

  /* ---------------- 输入 ---------------- */
  function canvasWorldX(e) {
    var rect = canvas.getBoundingClientRect();
    return (e.clientX - rect.left) / rect.width * W;
  }

  function bindEvents(actions) {
    var $ = app.Util.$;
    var pauseOv = $('pauseOv');
    var startBtn = $('startBtn');
    var resumeBtn = $('resumeBtn');
    var pauseRestartBtn = $('pauseRestartBtn');
    var pauseMenuBtn = $('pauseMenuBtn');
    var nextBtn = $('nextBtn');
    var retryBtn = $('retryBtn');
    var resultMenuBtn = $('resultMenuBtn');
    var crashRetryBtn = $('crashRetryBtn');
    var crashMenuBtn = $('crashMenuBtn');
    var cupAgainBtn = $('cupAgainBtn');
    var cupMenuBtn = $('cupMenuBtn');
    var pauseBtn = $('pauseBtn');
    var soundBtn = $('soundBtn');
    var nitroBtn = $('nitroBtn');

    window.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        keys.left = true;
        if (G.mode === 'playing') e.preventDefault();
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        keys.right = true;
        if (G.mode === 'playing') e.preventDefault();
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        keys.up = true;
        if (G.mode === 'playing') e.preventDefault();
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        keys.down = true;
        if (G.mode === 'playing') e.preventDefault();
      } else if (k === ' ' || k === 'Spacebar') {
        if (G.mode === 'playing') {
          e.preventDefault();
          actions.useNitro();
        } else if (G.mode === 'menu') {
          e.preventDefault();
          actions.startLevel(G.levelIndex);
        }
      } else if (k === 'Enter') {
        if (G.mode === 'menu') {
          actions.startLevel(G.levelIndex);
        } else if (G.mode === 'result') {
          actions.nextLevelOrCup();
        } else if (G.mode === 'crash') {
          actions.startLevel(G.levelIndex);
        } else if (G.mode === 'cup') {
          actions.startLevel(0);
        }
      } else if (k === 'p' || k === 'P' || k === 'Escape') {
        if (G.mode === 'playing') {
          e.preventDefault();
          actions.togglePause();
        }
      } else if (k === 'm' || k === 'M') {
        actions.toggleMute();
      }
    });

    window.addEventListener('keyup', function (e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = false;
      else if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = false;
    });

    window.addEventListener('blur', function () {
      keys.left = keys.right = keys.up = keys.down = false;
      if (G.mode === 'playing' && !actions.isPaused() && !(State.gate && State.gate.locked)) {
        G.manualPaused = true;
        pauseOv.hidden = false;
      }
    });

    canvas.addEventListener('pointerdown', function (e) {
      if (G.mode !== 'playing' || actions.isPaused()) return;
      if (State.gate && State.gate.locked) return;
      if (e.cancelable) e.preventDefault();
      G.pointerActive = true;
      G.pointerX = clamp(canvasWorldX(e), 30, W - 30);
      if (e.pointerType === 'mouse') actions.useNitro();
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!G.pointerActive || G.mode !== 'playing' || actions.isPaused()) return;
      G.pointerX = clamp(canvasWorldX(e), 30, W - 30);
    });

    function endPointer() {
      G.pointerActive = false;
      G.pointerX = null;
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('pointerleave', endPointer);

    canvas.addEventListener('contextmenu', function (e) {
      if (G.mode === 'playing') e.preventDefault();
    });

    startBtn.addEventListener('click', function () {
      SFX.init();
      SFX.ui();
      if (G.levelIndex + 1 > save.unlocked) G.levelIndex = 0;
      actions.startLevel(G.levelIndex);
    });

    resumeBtn.addEventListener('click', function () {
      SFX.ui();
      actions.togglePause();
    });

    pauseRestartBtn.addEventListener('click', function () {
      SFX.ui();
      actions.startLevel(G.levelIndex);
    });

    pauseMenuBtn.addEventListener('click', function () {
      SFX.ui();
      actions.backToMenu();
    });

    nextBtn.addEventListener('click', function () {
      SFX.ui();
      actions.nextLevelOrCup();
    });

    retryBtn.addEventListener('click', function () {
      SFX.ui();
      actions.startLevel(G.levelIndex);
    });

    resultMenuBtn.addEventListener('click', function () {
      SFX.ui();
      actions.backToMenu();
    });

    crashRetryBtn.addEventListener('click', function () {
      SFX.ui();
      actions.startLevel(G.levelIndex);
    });

    crashMenuBtn.addEventListener('click', function () {
      SFX.ui();
      actions.backToMenu();
    });

    cupAgainBtn.addEventListener('click', function () { SFX.ui(); actions.startLevel(0); });
    cupMenuBtn.addEventListener('click', function () { SFX.ui(); actions.backToMenu(); });

    pauseBtn.addEventListener('click', function () {
      actions.togglePause();
    });

    soundBtn.addEventListener('click', function () {
      SFX.init();
      actions.toggleMute();
    });

    if (nitroBtn) {
      nitroBtn.addEventListener('pointerdown', function (e) {
        e.stopPropagation();
        e.preventDefault();
        actions.useNitro();
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.mode === 'playing' && !actions.isPaused()) {
        G.manualPaused = true;
        pauseOv.hidden = false;
        SFX.setEngine(0, false);
      }
    });

    document.addEventListener('playclock:breakstart', function () {
      G.breakPaused = true;
      keys.left = keys.right = keys.up = keys.down = false;
      SFX.setEngine(0, false);
    });
    document.addEventListener('playclock:breakend', function () {
      G.breakPaused = false;
      State.lastTs = performance.now();
    });

    window.addEventListener('resize', setupCanvas);
  }

  app.Input = {
    bindEvents: bindEvents
  };
})(window);

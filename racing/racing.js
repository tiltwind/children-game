/* 霓虹狂飙 · 游戏流程、模拟更新与启动 */
(function (global) {
  "use strict";

  var app = global.Racing;
  var G = app.State.G;
  var car = app.State.car;
  var level = app.State.level;
  var persist = app.State.persist;
  var save = app.State.save;
  var surf = app.State.surf;
  var CARS = app.Config.CARS;
  var LEVELS = app.Config.LEVELS;
  var SURFACES = app.Config.SURFACES;
  var $ = app.Util.$;
  var clamp = app.Util.clamp;
  var pad = app.Util.pad;
  var SFX = app.Audio.SFX;
  var State = app.State;
  var GOD = app.State.GOD;
  var MUTE_KEY = app.State.MUTE_KEY;
  var curveAt = app.State.curveAt;
  var keys = app.State.keys;
  var laneOff = app.State.laneOff;
  var loadNumber = app.State.loadNumber;
  var loadSave = app.State.loadSave;
  var proj = app.State.proj;
  var randLane = app.State.randLane;
  var saveNumber = app.State.saveNumber;
  var CAR_Y = app.Config.CAR_Y;
  var H = app.Config.H;
  var KINDS = app.Config.KINDS;
  var KMH = app.Config.KMH;
  var M_PER_PX = app.Config.M_PER_PX;
  var ROAD_HALF = app.Config.ROAD_HALF;
  var VIEW_AHEAD = app.Config.VIEW_AHEAD;
  var W = app.Config.W;
  var lerp = app.Util.lerp;
  var rand = app.Util.rand;
  var randInt = app.Util.randInt;
  var draw = app.Render.render;
  var setupCanvas = app.Render.setupCanvas;

  /* ---------------- DOM ---------------- */
  var hud = $('hud');
  var hudScore = $('hudScore');
  var hudBest = $('hudBest');
  var hudCoins = $('hudCoins');
  var hudCombo = $('hudCombo');
  var hudComboNum = $('hudComboNum');
  var hudLevel = $('hudLevel');
  var hudDist = $('hudDist');
  var hudTime = $('hudTime');
  var levelFill = $('levelFill');
  var levelMark = $('levelMark');
  var hudSpeed = $('hudSpeed');
  var nitroFill = $('nitroFill');
  var nitroPct = $('nitroPct');
  var nitroHead = $('nitroHead');
  var heartsEl = $('hearts');
  var driftTag = $('driftTag');

  var menuOv = $('menuOv');
  var pauseOv = $('pauseOv');
  var resultOv = $('resultOv');
  var crashOv = $('crashOv');
  var cupOv = $('cupOv');

  var surfaceGrid = $('surfaceGrid');
  var surfaceNote = $('surfaceNote');
  var carList = $('carList');
  var levelList = $('levelList');
  var menuBest = $('menuBest');

  var soundBtn = $('soundBtn');
  var startBtn = $('startBtn');
  var nextBtn = $('nextBtn');
  var nitroBtn = $('nitroBtn');

  var heartEls = [];

  /* ---------------- 菜单 ---------------- */
  function bar(label, value) {
    return '<div class="stat-pill"><span>' + label + '</span><i><b style="width:' +
      Math.round(clamp(value, 0.08, 1) * 100) + '%"></b></i></div>';
  }

  function starHtml(n) {
    var out = '';
    for (var i = 0; i < 3; i++) out += i < n ? '★' : '<span class="off">☆</span>';
    return out;
  }

  function buildMenu() {
    surfaceGrid.innerHTML = SURFACES.map(function (s) {
      return '<button type="button" class="surface-btn" data-id="' + s.id + '">' +
        '<span class="swatch sw-' + s.id + '"></span>' +
        '<span class="surface-name">' + s.name + '<i>' + s.tag + '</i></span>' +
        '<span class="surface-meta">抓地 ' + Math.round(s.grip * 100) + '% · 极速 ' +
        Math.round(s.speed * 100) + '%</span>' +
        '</button>';
    }).join('');

    carList.innerHTML = CARS.map(function (c) {
      return '<button type="button" class="car-btn" data-id="' + c.id + '">' +
        '<span class="car-dot" style="background:' + c.color + ';color:' + c.accent + '"></span>' +
        '<span class="car-name">' + c.name + '<i>' + c.tag + '</i></span>' +
        '<span class="car-tag">耐久 ' + c.armor + '</span>' +
        '<span class="car-stats">' +
        bar('极速', c.speed / 1.2) +
        bar('加速', c.accel / 1.2) +
        bar('操控', c.grip / 1.4) +
        bar('耐久', c.armor / 4) +
        '</span>' +
        '</button>';
    }).join('');

    renderLevelList();

    Array.prototype.forEach.call(surfaceGrid.querySelectorAll('.surface-btn'), function (btn) {
      btn.addEventListener('click', function () {
        G.surface = btn.getAttribute('data-id');
        SFX.ui();
        updateMenuUI();
      });
    });

    Array.prototype.forEach.call(carList.querySelectorAll('.car-btn'), function (btn) {
      btn.addEventListener('click', function () {
        G.carId = btn.getAttribute('data-id');
        SFX.ui();
        updateMenuUI();
      });
    });

    updateMenuUI();
  }

  /* 赛段列表会随着解锁状态变化，单独抽出来以便结算后重绘 */
  function renderLevelList() {
    levelList.innerHTML = LEVELS.map(function (lv, i) {
      var locked = i + 1 > save.unlocked;
      var stars = Number(save.stars[String(i + 1)]) || 0;
      return '<button type="button" class="level-row" data-index="' + i + '"' +
        (locked ? ' disabled' : '') + '>' +
        '<span class="level-no">' + pad(i + 1, 2) + '</span>' +
        '<span class="level-info"><b>' + lv.name + '</b>' +
        '<span>' + lv.sub + ' · ' + lv.dist + ' m</span></span>' +
        '<span class="level-stars">' + (locked ? '<span class="lock">🔒</span>' : starHtml(stars)) + '</span>' +
        '</button>';
    }).join('');

    Array.prototype.forEach.call(levelList.querySelectorAll('.level-row'), function (btn) {
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        G.levelIndex = Number(btn.getAttribute('data-index')) || 0;
        SFX.ui();
        updateMenuUI();
      });
    });
  }

  function updateMenuUI() {
    Array.prototype.forEach.call(surfaceGrid.querySelectorAll('.surface-btn'), function (btn) {
      btn.classList.toggle('is-on', btn.getAttribute('data-id') === G.surface);
    });
    Array.prototype.forEach.call(carList.querySelectorAll('.car-btn'), function (btn) {
      btn.classList.toggle('is-on', btn.getAttribute('data-id') === G.carId);
    });
    Array.prototype.forEach.call(levelList.querySelectorAll('.level-row'), function (btn) {
      btn.classList.toggle('is-on', Number(btn.getAttribute('data-index')) === G.levelIndex);
    });

    var s = surf();
    surfaceNote.textContent = s.note;

    var c = car();
    var total = 0;
    Object.keys(save.best).forEach(function (k) { total += Number(save.best[k]) || 0; });
    menuBest.textContent = String(Math.floor(total));

    var lv = level();
    startBtn.innerHTML = '<span>开 赛</span><em>' + pad(G.levelIndex + 1, 2) + ' · ' + lv.name + '</em>';

    save.surface = G.surface;
    save.car = G.carId;
    persist();
  }

  /* ---------------- 关卡流程 ---------------- */
  function hideOverlays() {
    menuOv.hidden = true;
    pauseOv.hidden = true;
    resultOv.hidden = true;
    crashOv.hidden = true;
    cupOv.hidden = true;
  }

  function startLevel(index) {
    if (window.GameLimit) {
      var st = window.GameLimit.status('racing');
      if (st && st.locked) return;
    }
    G.levelIndex = clamp(Number(index) || 0, 0, LEVELS.length - 1);
    hideOverlays();
    resetLevel();
    hud.classList.add('is-live');
    hud.setAttribute('aria-hidden', 'false');
    G.mode = 'countdown';
    G.countdown = 3.7;
    ensureGate();
    SFX.init();
    SFX.setEngine(0, true);
    showBanner(level().name, level().sub);
    State.lastTs = performance.now();

    // 调试：?warp=秒数 直接推进赛道，方便检查障碍、道具与结算
    var warpMatch = /[?&]warp=(\d+(?:\.\d+)?)/.exec(location.search);
    if (warpMatch) {
      G.countdown = 0;
      G.mode = 'playing';
      var steps = Math.min(24000, Math.round(Number(warpMatch[1]) * 60));
      for (var wi = 0; wi < steps && G.mode === 'playing'; wi++) update(1 / 60);
      State.lastTs = performance.now();
    }
  }

  function resetLevel() {
    var lv = level();
    var c = car();
    G.travelled = 0;
    G.totalPx = lv.dist * M_PER_PX;
    G.phase = rand(0, Math.PI * 2);
    G.amp = lv.amp;
    G.carX = curveAt(0);
    G.carVX = 0;
    G.carAngle = 0;
    G.speed = 0;
    G.maxHearts = c.armor;
    G.hearts = c.armor;
    G.nitro = 0.25;
    G.nitroTime = 0;
    G.score = 0;
    G.coins = 0;
    G.nearCount = 0;
    G.combo = 0;
    G.comboTimer = 0;
    G.maxCombo = 0;
    G.driftScore = 0;
    G.driftTime = 0;
    G.drifting = false;
    G.iceT = 0;
    G.slowMul = 1;
    G.offRoad = false;
    G.invuln = 0;
    G.shield = 0;
    G.time = 0;
    G.countdown = 0;
    G.shake = 0;
    G.flash = 0;
    G.entities = [];
    G.particles = [];
    G.floats = [];
    G.nextSpawn = 1000;
    G.par = lv.par;
    G.pointerX = null;
    G.pointerActive = false;
    G.manualPaused = false;
    G.gatePaused = false;
    G.breakPaused = false;
    G.banner = null;
    G.chaseX = W / 2;
    G.chaseWarn = 0;
    G.halfShown = false;
    G.lastCount = null;
    G.finishBonus = 0;
    G.newBest = false;
    G.lastHud = {};
    keys.left = keys.right = keys.up = keys.down = false;
    buildHearts();
    paintHearts();
    initWeather();
    syncHUD(true);
  }

  function backToMenu() {
    G.mode = 'menu';
    hideOverlays();
    menuOv.hidden = false;
    hud.classList.remove('is-live');
    hud.setAttribute('aria-hidden', 'true');
    SFX.setEngine(0, false);
    G.amp = LEVELS[0].amp;
    G.travelled = 0;
    G.carVX = 0;
    G.carAngle = 0;
    renderLevelList();
    updateMenuUI();
    State.lastTs = performance.now();
  }

  function finishLevel() {
    if (G.mode !== 'playing') return;
    G.mode = 'result';
    SFX.setEngine(0, false);
    SFX.finish();

    G.finishBonus = 1000 + G.hearts * 250;
    G.score += G.finishBonus;

    var stars = 1;
    if (G.score >= G.par) stars = 2;
    if (G.score >= G.par * 1.15) stars = 3;

    var key = String(G.levelIndex + 1);
    var oldBest = Number(save.best[key]) || 0;
    G.newBest = Math.floor(G.score) > oldBest;
    save.best[key] = Math.max(oldBest, Math.floor(G.score));
    save.stars[key] = Math.max(Number(save.stars[key]) || 0, stars);
    save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, G.levelIndex + 2));
    persist();
    renderLevelList();
    updateMenuUI();

    if (window.GameLimit) {
      try { window.GameLimit.count('racing'); } catch (e) { /* 存档异常不影响游戏 */ }
    }

    showResult(stars);
  }

  function showResult(stars) {
    var lv = level();
    $('resultKicker').textContent = 'STAGE ' + pad(G.levelIndex + 1, 2) + ' CLEAR';
    $('resultTitle').textContent = lv.name + ' 完成';
    $('resScore').textContent = Math.floor(G.score).toLocaleString('en-US');
    $('resTime').textContent = G.time.toFixed(1) + 's';
    $('resCoins').textContent = String(G.coins);
    $('resCombo').textContent = '×' + (G.maxCombo || 0);
    $('starNote').textContent = '2★ ' + G.par + ' 分 · 3★ ' + Math.round(G.par * 1.15) + ' 分';

    var starEls = $('resultStars').querySelectorAll('span');
    Array.prototype.forEach.call(starEls, function (el, i) {
      el.classList.remove('on');
      if (i < stars) {
        setTimeout(function () { el.classList.add('on'); }, 80 + i * 110);
      }
    });

    var record = $('resRecord');
    record.hidden = !G.newBest;
    record.textContent = '✦ 刷新了本关最佳';

    var hint = $('resHint');
    if (stars >= 3) {
      hint.innerHTML = '三星达成，可以换更快的车去冲纪录了。';
    } else if (stars === 2) {
      hint.innerHTML = '再贴车擦身几次、多跑一段漂移，就能摸到 <b>3★</b>。';
    } else {
      hint.innerHTML = '完成即 1★；想拿 <b>2★</b> 就多收集星币、少撞车。';
    }

    $('nextBtn').innerHTML = G.levelIndex + 1 < LEVELS.length
      ? '<span>下一关</span><em>ENTER</em>'
      : '<span>查看总成绩</span><em>ENTER</em>';

    resultOv.hidden = false;
    syncHUD(true);
  }

  function crashLevel() {
    if (G.mode !== 'playing') return;
    G.mode = 'crash';
    SFX.setEngine(0, false);
    SFX.fail();
    /* 撞毁也算玩过一局：一局结束就计一次，胜负都算 */
    if (window.GameLimit) {
      try { window.GameLimit.count('racing'); } catch (e) { /* 存档异常不影响游戏 */ }
    }
    $('crashText').textContent = '「' + level().name + '」跑到 ' +
      Math.floor(G.travelled / M_PER_PX) + ' 米时耐久耗尽。换个更耐撞的车，或者先降速避开卡车。';
    $('crashDist').textContent = Math.floor(G.travelled / M_PER_PX) + ' m';
    $('crashScore').textContent = Math.floor(G.score).toLocaleString('en-US');
    $('crashCoins').textContent = String(G.coins);
    $('crashCombo').textContent = '×' + (G.maxCombo || 0);
    crashOv.hidden = false;
  }

  function showCup() {
    var totalStars = 0;
    var totalScore = 0;
    var bestOne = 0;
    Object.keys(save.stars).forEach(function (k) { totalStars += Number(save.stars[k]) || 0; });
    Object.keys(save.best).forEach(function (k) {
      var v = Number(save.best[k]) || 0;
      totalScore += v;
      if (v > bestOne) bestOne = v;
    });
    $('cupStarCount').textContent = totalStars + ' / ' + (LEVELS.length * 3);
    $('cupScore').textContent = Math.floor(totalScore).toLocaleString('en-US');
    $('cupBest').textContent = Math.floor(bestOne).toLocaleString('en-US');
    $('cupCar').textContent = car().name;
    $('cupNote').textContent = totalStars >= LEVELS.length * 3 ? '满星通关，霓虹之王' : '六个赛段全部通过，还可以回去刷满星';
    var el = $('cupStars').querySelectorAll('span');
    var lit = totalStars >= 12 ? 3 : totalStars >= 6 ? 2 : 1;
    Array.prototype.forEach.call(el, function (s, i) {
      s.classList.toggle('on', i < lit);
    });
    cupOv.hidden = false;
  }

  function addEntity(kind, d, off) {
    var def = KINDS[kind];
    if (!def) return;
    G.entities.push({
      kind: kind, d: d, off: off, w: def.w, h: def.h,
      vs: def.vs || 0, dead: false, passed: false, hitDone: false,
      seed: rand(0, 10), sy: 0, ss: 1
    });
  }

  function coinChain(d) {
    var lane = randLane();
    var n = randInt(4, 7);
    for (var i = 0; i < n; i++) {
      var off = laneOff(lane) + Math.sin(i / Math.max(1, n - 1) * Math.PI) * 34 * (i % 2 === 0 ? 1 : -1);
      addEntity('coin', d + i * 62, off);
    }
  }

  function powerup(d) {
    var r = Math.random();
    var kind = r < 0.5 ? 'nitro' : r < 0.82 ? 'heart' : 'shield';
    addEntity(kind, d, laneOff(randLane()));
  }

  function pickObstacleKind() {
    var w = level().weather;
    var r = Math.random();
    if (w === 'wind') {
      if (r < 0.22) return 'rock';
      if (r < 0.45) return 'barrel';
      if (r < 0.72) return 'cone';
      return 'barrier';
    }
    if (w === 'frost') {
      if (r < 0.2) return 'ice';
      if (r < 0.4) return 'snow';
      if (r < 0.7) return 'cone';
      return 'barrier';
    }
    if (w === 'rain') {
      if (r < 0.22) return 'puddle';
      if (r < 0.55) return 'cone';
      if (r < 0.82) return 'barrel';
      return 'barrier';
    }
    if (w === 'speed') {
      if (r < 0.3) return 'truck';
      if (r < 0.57) return 'cone';
      if (r < 0.82) return 'barrel';
      return 'barrier';
    }
    if (w === 'champion') {
      if (r < 0.16) return 'truck';
      if (r < 0.34) return 'puddle';
      if (r < 0.55) return 'barrel';
      if (r < 0.76) return 'cone';
      return 'barrier';
    }
    if (r < 0.16) return 'truck';
    if (r < 0.46) return 'cone';
    if (r < 0.76) return 'barrel';
    return 'barrier';
  }

  function spawnPattern(d) {
    var r = Math.random();
    if (r < 0.2) { coinChain(d); return; }
    if (r < 0.26) { powerup(d + 60); return; }
    if (r < 0.33) { addEntity('boost', d, laneOff(randLane())); return; }
    if (r < 0.37 && d > 1200) { addEntity('gate', d, laneOff(randLane())); return; }

    var diff = clamp(0.25 + G.levelIndex * 0.11, 0.25, 0.9);
    var lanes = [0, 1, 2, 3];
    for (var i = lanes.length - 1; i > 0; i--) {
      var j = randInt(0, i);
      var t = lanes[i]; lanes[i] = lanes[j]; lanes[j] = t;
    }

    var count = 1;
    if (Math.random() < diff) count++;
    if (Math.random() < diff * 0.55) count++;
    count = Math.min(count, 3);

    for (var k = 0; k < count; k++) {
      var lane = lanes[k];
      var kind = pickObstacleKind();
      addEntity(kind, d + rand(-22, 22), laneOff(lane) + rand(-8, 8));
    }
  }

  function spawnAhead() {
    var limit = G.travelled + VIEW_AHEAD;
    while (G.nextSpawn < limit && G.nextSpawn < G.totalPx - 320) {
      spawnPattern(G.nextSpawn);
      G.nextSpawn += level().gap * rand(0.8, 1.2);
    }
  }

  /* ---------------- 更新 ---------------- */
  function isPaused() {
    return G.manualPaused || G.gatePaused || G.breakPaused;
  }

  function updateSpeed(dt) {
    var lv = level();
    var c = car();
    var s = surf();
    var base = 600 * c.speed * s.speed * (1 + G.levelIndex * 0.035);
    if (lv.weather === 'speed') base *= 1.06;
    if (G.nitroTime > 0) base *= 1.3;

    var target = keys.down ? base * 0.42 : (keys.up ? base : base * 0.9);
    if (G.offRoad) target *= 0.62;
    target *= G.slowMul;

    var rate = target > G.speed ? 1.9 : 2.8;
    G.speed += (target - G.speed) * Math.min(1, dt * rate);
    G.speed = Math.max(0, G.speed);
  }

  function updateSteer(dt) {
    var c = car();
    var s = surf();
    var off = Math.abs(G.carX - curveAt(G.travelled));
    G.offRoad = off > ROAD_HALF - 26;

    var grip = s.grip * c.grip * (G.offRoad ? 0.52 : 1) * (G.iceT > 0 ? 0.55 : 1);
    grip = clamp(grip, 0.3, 1.6);

    if (G.pointerActive && G.pointerX != null) {
      var want = clamp((G.pointerX - G.carX) * 5.4, -470, 470);
      G.carVX = lerp(G.carVX, want, Math.min(1, dt * 7.5));
    } else {
      var steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      G.carVX += steer * 780 * grip * dt;
      G.carVX *= Math.pow(G.offRoad ? 0.5 : 0.19, dt);
    }

    G.carVX = clamp(G.carVX, -520, 520);
    G.carX += G.carVX * dt;

    var maxOff = ROAD_HALF + 12;
    var center = curveAt(G.travelled);
    if (G.carX < center - maxOff) { G.carX = center - maxOff; G.carVX = Math.max(0, G.carVX * 0.4); }
    if (G.carX > center + maxOff) { G.carX = center + maxOff; G.carVX = Math.min(0, G.carVX * 0.4); }

    G.carAngle = clamp(G.carVX / 470, -1, 1) * 0.34;

    G.drifting = Math.abs(G.carVX) > 165 && !G.offRoad && G.speed > 280;
    if (G.drifting) {
      G.driftTime += dt;
      G.driftScore += 20 * c.drift * dt * (G.speed / 600);
      G.nitro = Math.min(1, G.nitro + 0.05 * dt);
      if (Math.random() < dt * 26) {
        addParticle(G.carX + (G.carVX > 0 ? -22 : 22) + rand(-6, 6), CAR_Y + 34,
          rand(-40, 40) - G.carVX * 0.12, rand(20, 60), rand(0.25, 0.6),
          rand(4, 10), 'smoke', 'rgba(228,214,196,0.32)');
      }
    }

    if (G.offRoad && G.speed > 120 && Math.random() < dt * 40) {
      addParticle(G.carX + rand(-24, 24), CAR_Y + 40, -G.carVX * 0.2 + rand(-30, 30),
        rand(30, 80), rand(0.3, 0.7), rand(3, 8), 'dust', 'rgba(190,160,120,0.4)');
    }
  }

  function updateEntities(dt) {
    var pickupReach = 36;
    G.iceT = 0;
    var slowTarget = 1;

    for (var i = G.entities.length - 1; i >= 0; i--) {
      var e = G.entities[i];
      if (e.dead) { G.entities.splice(i, 1); continue; }
      if (e.vs) e.d += e.vs * dt;

      var p = proj(e.d);
      e.sy = p.y;
      e.ss = p.s;
      if (p.y > H + 140) { G.entities.splice(i, 1); continue; }
      if (p.y < -260) continue;

      var center = curveAt(e.d);
      var ex = center + e.off * p.s;
      var dy = Math.abs(p.y - CAR_Y);
      var scaledH = e.h * p.s;

      if (e.kind === 'coin' || e.kind === 'nitro' || e.kind === 'heart' || e.kind === 'shield') {
        if (dy < scaledH * 0.5 + 46 && Math.abs(ex - G.carX) < pickupReach) {
          collect(e);
          continue;
        }
        continue;
      }

      if (e.kind === 'boost') {
        if (dy < scaledH * 0.55 + 30 && Math.abs(ex - G.carX) < e.w * p.s * 0.5) {
          G.speed = Math.min(G.speed * 1.26 + 60, 1200);
          G.nitro = Math.min(1, G.nitro + 0.1);
          G.score += 80;
          boom(ex, p.y, '#ffb03a', 12);
          addFloat(ex, p.y - 20, '加速带 +80', '#ffd48a');
          SFX.star();
          e.dead = true;
          continue;
        }
        continue;
      }

      if (e.kind === 'gate') {
        var through = Math.abs(ex - G.carX) < e.w * 0.5 * p.s * 0.6;
        if (!e.passed && p.y > CAR_Y - 40) {
          e.passed = true;
          if (through) {
            G.score += 150;
            G.nitro = Math.min(1, G.nitro + 0.14);
            addFloat(ex, p.y - 30, '星门 +150', '#ffd48a');
            boom(ex, p.y, '#ffb03a', 10);
            SFX.star();
          } else {
            SFX.tone(260, 0.1, 'triangle', 0.05, 200);
          }
        }
        continue;
      }

      // 障碍与路面危险
      if (dy < scaledH * 0.5 + 46) {
        var gapX = Math.abs(ex - G.carX);
        var hitW = e.w * 0.5 * p.s + 24;

        if (e.kind === 'puddle') {
          if (gapX < hitW && !e.hitDone) {
            e.hitDone = true;
            G.speed *= 0.82;
            slowTarget = Math.min(slowTarget, KINDS[e.kind].slow || 0.8);
            splash(ex, p.y);
            addFloat(ex, p.y - 20, '积水 · 打滑', '#bfe9ff');
            SFX.noise(0.18, 0.12, 900);
          }
        } else if (e.kind === 'ice') {
          if (gapX < hitW) {
            G.iceT = Math.max(G.iceT, 0.6);
            if (!e.hitDone) {
              e.hitDone = true;
              addFloat(ex, p.y - 20, '冰面 · 抓地下降', '#bfe9ff');
              SFX.tone(420, 0.16, 'sine', 0.07, 320);
            }
          }
        } else if (e.kind === 'snow') {
          if (gapX < hitW && !e.hitDone) {
            e.hitDone = true;
            G.speed *= 0.72;
            slowTarget = Math.min(slowTarget, KINDS[e.kind].slow || 0.7);
            snowPuff(ex, p.y);
            addFloat(ex, p.y - 20, '雪堆 · 减速', '#eaf6fa');
            SFX.noise(0.2, 0.12, 500);
          }
        } else if (gapX < hitW && !e.hitDone) {
          hitObstacle(e, ex, p.y);
          continue;
        }
      }

      if (!e.passed && p.y > CAR_Y + 50) {
        e.passed = true;
        if (!e.hitDone && e.damage !== 0) {
          var nearGap = Math.abs(ex - G.carX) - e.w * 0.5 * p.s;
          if (nearGap > -10 && nearGap < 46) addCombo(ex, p.y);
        }
      }
    }

    G.slowMul = slowTarget < G.slowMul
      ? slowTarget
      : Math.min(1, G.slowMul + dt * 0.55);
    G.iceT = Math.max(0, G.iceT - dt);
  }

  function collect(e) {
    e.dead = true;
    if (e.kind === 'coin') {
      G.coins++;
      G.score += 35;
      G.nitro = Math.min(1, G.nitro + 0.035);
      addFloat(e.off ? curveAt(e.d) + e.off * e.ss : G.carX, e.sy - 16, '+35', '#ffd48a');
      coinSpark(e);
      SFX.coin();
    } else if (e.kind === 'nitro') {
      G.nitro = Math.min(1, G.nitro + 0.45);
      addFloat(curveAt(e.d) + e.off * e.ss, e.sy - 16, '氮气 +45%', '#7ef0d0');
      boom(curveAt(e.d) + e.off * e.ss, e.sy, '#5fe0c0', 10);
      SFX.star();
    } else if (e.kind === 'heart') {
      if (G.hearts < G.maxHearts) G.hearts++;
      paintHearts();
      addFloat(curveAt(e.d) + e.off * e.ss, e.sy - 16, '耐久 +1', '#ff9aa2');
      boom(curveAt(e.d) + e.off * e.ss, e.sy, '#ff6b74', 10);
      SFX.star();
    } else if (e.kind === 'shield') {
      G.shield = 7;
      addFloat(curveAt(e.d) + e.off * e.ss, e.sy - 16, '护盾 7 秒', '#9fe6ff');
      boom(curveAt(e.d) + e.off * e.ss, e.sy, '#bfe9ff', 12);
      SFX.shield();
    }
  }

  function addCombo(x, y) {
    G.combo = Math.min(9, G.combo + 1);
    G.comboTimer = 3.2;
    G.nearCount++;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    var mult = 1 + G.combo * 0.35;
    var gain = Math.round(30 * mult);
    G.score += gain;
    G.nitro = Math.min(1, G.nitro + 0.06);
    addFloat(x, y - 24, '擦身 +' + gain, '#fff0cf');
    addFloat(x, y - 52, '×' + G.combo, '#ffb03a');
    SFX.near(G.combo);
  }

  function hitObstacle(e, ex, y) {
    e.hitDone = true;

    if (GOD) {
      e.dead = true;
      boom(ex, y, '#ffd48a', 10);
      return;
    }

    if (G.nitroTime > 0) {
      e.dead = true;
      boom(ex, y, '#ffd48a', 16);
      addFloat(ex, y - 20, '氮气撞碎', '#ffd48a');
      G.score += 20;
      SFX.crash();
      return;
    }
    if (G.invuln > 0) {
      e.dead = true;
      boom(ex, y, '#ffd48a', 8);
      return;
    }
    if (G.shield > 0) {
      G.shield = 0;
      e.dead = true;
      boom(ex, y, '#9fe6ff', 18);
      addFloat(ex, y - 20, '护盾挡下', '#bfe9ff');
      SFX.shield();
      G.shake = 8;
      return;
    }

    e.dead = true;
    G.hearts--;
    G.combo = 0;
    G.comboTimer = 0;
    G.speed *= 0.5;
    G.invuln = 1.25;
    G.shake = 14;
    G.flash = 0.55;
    paintHearts();
    boom(ex, y, '#ff8a66', 20);
    addFloat(ex, y - 24, '撞击！', '#ff9c8c');
    SFX.crash();

    if (G.hearts <= 0) {
      G.hearts = 0;
      crashLevel();
    }
  }

  function update(dt) {
    if (G.mode !== 'playing') return;
    G.time += dt;

    updateSpeed(dt);
    var adv = G.speed * dt;
    G.travelled += adv;
    G.score += adv / M_PER_PX;

    updateSteer(dt);

    var w = level().weather;
    if (w === 'wind' || w === 'champion') {
      var gust = Math.sin(G.time * 0.85) * 62 + Math.sin(G.time * 2.4) * 26;
      G.carX += gust * dt * (w === 'champion' ? 1.35 : 1);
    }

    spawnAhead();
    updateEntities(dt);

    if (G.comboTimer > 0) {
      G.comboTimer -= dt;
      if (G.comboTimer <= 0) {
        G.combo = 0;
        G.comboTimer = 0;
      }
    }

    if (G.nitroTime > 0) {
      G.nitroTime -= dt;
      if (G.nitroTime <= 0) {
        G.nitroTime = 0;
        G.nitro = 0;
      }
      if (Math.random() < dt * 60) {
        addParticle(G.carX + rand(-14, 14), CAR_Y + 48, rand(-30, 30), rand(80, 200),
          rand(0.12, 0.3), rand(3, 7), 'flame', 'rgba(255,176,58,0.8)');
      }
    }

    if (G.invuln > 0) G.invuln -= dt;
    if (G.shield > 0) G.shield -= dt;
    if (G.flash > 0) G.flash -= dt * 2;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 60);

    // 冠军赛：后方追兵抛油桶
    if (w === 'champion') {
      G.chaseX = lerp(G.chaseX, G.carX, Math.min(1, dt * 2.2));
      if (Math.random() < dt * 0.22 && G.travelled > 800) {
        addEntity('barrel', G.travelled + 260, G.carX - curveAt(G.travelled + 260));
        G.chaseWarn = 1.4;
        addFloat(G.carX, CAR_Y - 120, '后方追击 · 油桶！', '#ff9c8c');
        SFX.tone(180, 0.22, 'sawtooth', 0.1, 120);
      }
    }
    if (G.chaseWarn > 0) G.chaseWarn -= dt;

    if (G.travelled >= G.totalPx * 0.5 && !G.halfShown) {
      G.halfShown = true;
      showBanner('最后冲刺', '赛程过半 · 终点就在前面', 1.8);
    }

    if (State.gate) State.gate.tick(dt);

    syncHUD();

    if (G.travelled >= G.totalPx) finishLevel();
  }
  /* ---------------- 特效对象 ---------------- */
  function addParticle(x, y, vx, vy, life, size, kind, color) {
    if (G.particles.length > 220) G.particles.shift();
    G.particles.push({
      x: x, y: y, vx: vx, vy: vy, life: life, max: life,
      size: size, kind: kind, color: color
    });
  }

  function boom(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = rand(0, Math.PI * 2);
      var sp = rand(60, 260);
      addParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp,
        rand(0.2, 0.55), rand(2, 5), 'spark', color);
    }
  }

  function splash(x, y) {
    for (var i = 0; i < 12; i++) {
      addParticle(x + rand(-50, 50), y + rand(-10, 10), rand(-90, 90), rand(-140, -40),
        rand(0.25, 0.6), rand(2, 5), 'spark', 'rgba(190,236,255,0.75)');
    }
  }

  function snowPuff(x, y) {
    for (var i = 0; i < 10; i++) {
      addParticle(x + rand(-40, 40), y + rand(-8, 8), rand(-70, 70), rand(-100, -20),
        rand(0.3, 0.7), rand(3, 7), 'smoke', 'rgba(234,246,250,0.4)');
    }
  }

  function coinSpark(e) {
    var x = curveAt(e.d) + e.off * e.ss;
    for (var i = 0; i < 6; i++) {
      var a = rand(0, Math.PI * 2);
      addParticle(x, e.sy, Math.cos(a) * rand(30, 90), Math.sin(a) * rand(30, 90),
        rand(0.2, 0.4), rand(2, 4), 'spark', '#ffd48a');
    }
  }

  function addFloat(x, y, text, color) {
    G.floats.push({ x: x, y: y, text: text, color: color || '#fff3d6', life: 1.1, max: 1.1 });
    if (G.floats.length > 30) G.floats.shift();
  }

  function updateParticles(dt) {
    for (var i = G.particles.length - 1; i >= 0; i--) {
      var p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) { G.particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke') {
        p.vy -= 30 * dt;
        p.size += 8 * dt;
      } else if (p.kind === 'spark') {
        p.vy += 80 * dt;
        p.vx *= 0.985;
      }
    }
  }

  function updateFloats(dt) {
    for (var i = G.floats.length - 1; i >= 0; i--) {
      var f = G.floats[i];
      f.life -= dt;
      f.y -= 54 * dt;
      if (f.life <= 0) G.floats.splice(i, 1);
    }
  }

  function initWeather() {
    G.weather = level().weather;
  }

  function showBanner(title, sub, dur) {
    G.banner = { title: title, sub: sub || '', life: dur || 2.2, max: dur || 2.2 };
  }

  /* ---------------- HUD ---------------- */
  function buildHearts() {
    heartsEl.innerHTML = '';
    heartEls = [];
    for (var i = 0; i < G.maxHearts; i++) {
      var el = document.createElement('span');
      el.className = 'heart';
      el.textContent = '♥';
      el.setAttribute('aria-hidden', 'true');
      heartsEl.appendChild(el);
      heartEls.push(el);
    }
  }

  function paintHearts() {
    for (var i = 0; i < heartEls.length; i++) {
      heartEls[i].classList.toggle('is-off', i >= G.hearts);
    }
  }

  function syncHUD(force) {
    var lv = level();
    var last = G.lastHud;
    var score = Math.floor(G.score);
    var key = String(G.levelIndex + 1);
    var best = Number(save.best[key]) || 0;
    var pct = clamp(G.travelled / G.totalPx, 0, 1) * 100;
    var dist = Math.floor(G.travelled / M_PER_PX);
    var spd = Math.floor(G.speed * KMH);
    var np = Math.floor(G.nitro * 100);

    if (force || score !== last.score) {
      hudScore.textContent = pad(score, 6);
      last.score = score;
    }
    if (force || best !== last.best || score > best) {
      hudBest.textContent = 'BEST ' + pad(Math.max(best, score), 6);
      last.best = best;
    }
    if (force || G.coins !== last.coins) {
      hudCoins.textContent = '★ ' + G.coins;
      last.coins = G.coins;
    }
    if (force || lv.name !== last.level) {
      hudLevel.textContent = pad(G.levelIndex + 1, 2) + ' · ' + lv.name + ' · ' + lv.sub;
      last.level = lv.name;
    }
    if (force || Math.round(pct) !== last.pct) {
      levelFill.style.width = pct + '%';
      levelMark.style.left = pct + '%';
      last.pct = Math.round(pct);
    }
    if (force || dist !== last.dist) {
      hudDist.textContent = dist + ' / ' + lv.dist + ' m';
      last.dist = dist;
    }
    var timeText = G.time.toFixed(1) + 's';
    if (force || timeText !== last.time) {
      hudTime.textContent = timeText;
      last.time = timeText;
    }
    if (force || spd !== last.speed) {
      hudSpeed.textContent = String(spd);
      last.speed = spd;
    }
    if (force || np !== last.nitro) {
      nitroPct.textContent = np + '%';
      nitroFill.style.width = np + '%';
      last.nitro = np;
    }
    var burning = G.nitroTime > 0;
    if (force || burning !== last.burning) {
      nitroFill.classList.toggle('is-burning', burning);
      nitroHead.classList.toggle('is-ready', !burning && G.nitro >= 0.35);
      nitroHead.firstElementChild.textContent = burning ? '氮气 · 冲刺中' : '氮气 · SPACE';
      nitroBtn.classList.toggle('is-ready', !burning && G.nitro >= 0.35);
      last.burning = burning;
    }

    var comboOn = G.combo > 1;
    if (force || comboOn !== last.comboOn) {
      hudCombo.classList.toggle('is-on', comboOn);
      last.comboOn = comboOn;
    }
    if (comboOn) hudComboNum.textContent = '×' + G.combo;

    driftTag.classList.toggle('is-on', G.drifting && G.mode === 'playing');
  }

  function refreshSoundBtn() {
    soundBtn.classList.toggle('is-muted', SFX.muted);
    soundBtn.textContent = SFX.muted ? '♪̸' : '♪';
    soundBtn.title = SFX.muted ? '音效已关闭' : '音效开启';
  }

  function toggleMute() {
    SFX.muted = !SFX.muted;
    saveNumber(MUTE_KEY, SFX.muted ? 1 : 0);
    if (SFX.master && SFX.ac) {
      SFX.master.gain.setTargetAtTime(SFX.muted ? 0 : 0.9, SFX.ac.currentTime, 0.1);
    }
    refreshSoundBtn();
    if (!SFX.muted) { SFX.init(); SFX.ui(); }
  }

  /* ---------------- 氮气与暂停 ---------------- */
  function useNitro() {
    if (G.mode !== 'playing' || isPaused()) return;
    if (State.gate && State.gate.locked) return;
    if (G.nitroTime > 0) return;
    if (G.nitro < 0.35) {
      SFX.tone(220, 0.08, 'square', 0.05, 170);
      return;
    }
    G.nitroTime = 2.4;
    G.nitro = 1;
    G.speed = Math.max(G.speed, 720);
    G.shake = 6;
    SFX.nitro();
    boom(G.carX, CAR_Y + 40, '#ffb03a', 18);
    addFloat(G.carX, CAR_Y - 70, 'NITRO!', '#ffd48a');
  }

  function togglePause() {
    if (G.mode !== 'playing') return;
    if (State.gate && State.gate.locked) return;
    G.manualPaused = !G.manualPaused;
    pauseOv.hidden = !G.manualPaused;
    if (G.manualPaused) {
      keys.left = keys.right = keys.up = keys.down = false;
      G.pointerActive = false;
      G.pointerX = null;
      SFX.setEngine(0, false);
    } else {
      State.lastTs = performance.now();
      SFX.setEngine(G.speed, true);
    }
  }

  /* ---------------- 菜单巡航 ---------------- */
  function updateMenu(dt) {
    G.travelled += 240 * dt;
    var cx = curveAt(G.travelled);
    G.carX = cx + Math.sin(G.clock * 0.9) * 30;
    G.carAngle = Math.cos(G.clock * 0.9) * 0.06;
    if (Math.random() < dt * 9) {
      addParticle(G.carX + rand(-12, 12), CAR_Y + 48, rand(-26, 26), rand(30, 90),
        rand(0.25, 0.55), rand(2, 5), 'smoke', 'rgba(228,214,196,0.22)');
    }
  }

  /* ---------------- 主循环 ---------------- */
  function frame(ts) {
    var dt = (ts - State.lastTs) / 1000;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    State.lastTs = ts;
    G.clock += dt;

    if (G.mode === 'menu') {
      updateMenu(dt);
    } else if (G.mode === 'countdown' && !G.gatePaused) {
      G.countdown -= dt;
      var n = G.countdown > 0.65 ? Math.ceil(G.countdown - 0.65) : 0;
      if (n !== G.lastCount) {
        G.lastCount = n;
        SFX.beep(n === 0);
      }
      if (G.countdown <= 0) {
        G.countdown = 0;
        G.mode = 'playing';
        State.lastTs = ts;
      }
    } else if (G.mode === 'playing' && !isPaused()) {
      update(dt);
    }

    updateParticles(dt);
    updateFloats(dt);

    if (G.banner) {
      G.banner.life -= dt;
      if (G.banner.life <= 0) G.banner = null;
    }

    if (G.mode === 'playing' && !isPaused()) SFX.setEngine(G.speed, true);

    draw();
    requestAnimationFrame(frame);
  }

  function nextLevelOrCup() {
    if (G.levelIndex + 1 < LEVELS.length) {
      startLevel(G.levelIndex + 1);
    } else {
      G.mode = 'cup';
      resultOv.hidden = true;
      showCup();
    }
  }

  /* ---------------- 局间门禁 ---------------- */
  function ensureGate() {
    if (!window.Gate || State.gate) return;
    State.gate = window.Gate.create({
      everyMinutes: 5,
      challenges: ['quick-math', 'poem', 'english'],
      showBadge: true,
      badgePosition: 'bottom-left',
      kicker: '局间门禁 · 霓虹狂飙',
      title: '先过一道关卡',
      note: '已经飙了 5 分钟，答完这道题才能回到赛道。',
      onLock: function () {
        if (G.mode !== 'playing' && G.mode !== 'countdown') return;
        G.gatePaused = true;
        G.pointerActive = false;
        G.pointerX = null;
        keys.left = keys.right = keys.up = keys.down = false;
        SFX.setEngine(0, false);
      },
      onUnlock: function () {
        if (G.mode !== 'playing' && G.mode !== 'countdown') return;
        G.gatePaused = false;
        State.lastTs = performance.now();
        SFX.setEngine(G.speed, true);
      }
    });
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    setupCanvas();
    loadSave();
    SFX.muted = loadNumber(MUTE_KEY, 0) === 1;

    G.surface = save.surface;
    G.carId = save.car;
    G.levelIndex = 0;
    G.mode = 'menu';
    G.amp = LEVELS[0].amp;
    G.phase = rand(0, Math.PI * 2);
    G.travelled = 0;
    G.maxHearts = car().armor;
    G.hearts = G.maxHearts;

    buildMenu();
    buildHearts();
    paintHearts();
    refreshSoundBtn();
    syncHUD(true);
    app.Input.bindEvents({
      useNitro: useNitro,
      startLevel: startLevel,
      nextLevelOrCup: nextLevelOrCup,
      togglePause: togglePause,
      toggleMute: toggleMute,
      isPaused: isPaused,
      backToMenu: backToMenu
    });

    State.lastTs = performance.now();
    requestAnimationFrame(frame);

    // 调试：?level=3 选择赛段，?autostart=1 直接开赛
    var lvMatch = /[?&]level=(\d+)/.exec(location.search);
    if (lvMatch) {
      var wanted = clamp(Number(lvMatch[1]), 1, LEVELS.length) - 1;
      G.levelIndex = wanted;
      updateMenuUI();
    }
    if (/[?&]autostart=1/.test(location.search)) {
      setTimeout(function () {
        startLevel(G.levelIndex);
      }, 700);
    }
  }

  boot();

  // 调试探针：便于外部脚本读取运行态
  window.__racingDebug = function () {
    return {
      mode: G.mode,
      level: G.levelIndex + 1,
      travelled: Math.round(G.travelled),
      totalPx: Math.round(G.totalPx),
      speed: Math.round(G.speed),
      score: Math.round(G.score),
      hearts: G.hearts,
      nitro: Math.round(G.nitro),
      combo: G.combo,
      entities: G.entities.length,
      gatePaused: !!G.gatePaused,
      countdown: Number(G.countdown.toFixed(2))
    };
  };
})(window);

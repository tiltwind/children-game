/* 穿云战机 · 游戏流程、模拟更新与启动 */
(function (global) {
  "use strict";

  var app = global.Plane;
  var keys = app.State.keys;
  var $ = app.Util.$;
  var State = app.State;
  var BEST_KEY = app.State.BEST_KEY;
  var G = app.State.G;
  var player = app.State.player;
  var saveNumber = app.State.saveNumber;
  var H = app.Config.H;
  var W = app.Config.W;
  var ZONES = app.Config.ZONES;
  var clamp = app.Util.clamp;
  var lerp = app.Util.lerp;
  var pad = app.Util.pad;
  var rand = app.Util.rand;
  var randInt = app.Util.randInt;
  var rectHit = app.Util.rectHit;
  var SFX = app.Audio.SFX;
  var buildBackdrop = app.Render.buildBackdrop;
  var canvas = app.Render.canvas;
  var draw = app.Render.render;
  var initStars = app.Render.initStars;
  var setupCanvas = app.Render.setupCanvas;

  /* ---------------- 界面元素 ---------------- */
  var hudScore = $('hudScore');
  var hudEl = $('hud');
  var hudBest = $('hudBest');
  var hudDist = $('hudDist');
  var hudSector = $('hudSector');
  var hudCombo = $('hudCombo');
  var hudMult = $('hudMult');
  var hudComboNum = $('hudComboNum');
  var heartsEl = $('hearts');
  var energyFill = $('energyFill');
  var dashLabel = $('dashLabel');
  var menuOv = $('menuOv');
  var pauseOv = $('pauseOv');
  var overOv = $('overOv');
  var zoneBanner = $('zoneBanner');
  var menuBest = $('menuBest');
  var overScore = $('overScore');
  var overDist = $('overDist');
  var overCombo = $('overCombo');
  var overBest = $('overBest');
  var overRecord = $('overRecord');
  var overTitle = $('overTitle');
  var overKicker = $('overKicker');
  var overFocus = $('overFocus');
  var soundBtn = $('soundBtn');

  var heartEls = [];

  var rafId = null;

  /* ---------------- 玩家操控 ---------------- */
  function updatePlayer(dt) {
    if (keys.up) State.targetY -= 470 * dt;
    if (keys.down) State.targetY += 470 * dt;
    State.targetY = clamp(State.targetY, 46, H - 48);

    var desired = clamp((State.targetY - player.y) * 8, -560, 560);
    player.vy = lerp(player.vy, desired, 1 - Math.exp(-dt * 10));
    player.y += player.vy * dt;

    if (player.y < 46) { player.y = 46; player.vy = Math.max(0, player.vy * -0.3); }
    if (player.y > H - 48) { player.y = H - 48; player.vy = Math.min(0, player.vy * -0.3); }

    player.angle = -clamp(player.vy / 560, -1, 1) * 0.36 + (G.dashT > 0 ? 0.05 : 0);

    // 尾迹采样
    player.trailT -= dt;
    if (player.trailT <= 0) {
      player.trailT = 0.016;
      State.trail.push({ x: player.x - 52, y: player.y + rand(-3, 3), life: 0.55 });
      if (State.trail.length > 80) State.trail.shift();
    }

    // 引擎余烬
    player.exT -= dt;
    if (player.exT <= 0) {
      player.exT = 0.04;
      State.particles.push({
        type: 'spark',
        x: player.x - 62 + rand(-5, 5),
        y: player.y + rand(-9, 9),
        vx: -rand(140, 280),
        vy: rand(-34, 34),
        life: rand(0.12, 0.3),
        max: 0.3,
        size: rand(1, 2.2),
        color: '#ffb066'
      });
    }
  }

  /* ---------------- 关卡生成 ---------------- */
  function spawnGate() {
    var gapH = clamp(300 - G.dist * 0.045 - G.zone * 6, 166, 300);
    var minY = gapH / 2 + 88;
    var maxY = H - gapH / 2 - 88;

    var base = G.lastGap == null
      ? rand(minY, maxY)
      : clamp(G.lastGap + rand(-210, 210), minY, maxY);
    G.lastGap = base;

    var osc = G.zone >= 2 && Math.random() < 0.32;
    var g = {
      x: W + 120,
      w: 84,
      gapY: base,
      baseY: base,
      gapH: gapH,
      osc: osc,
      amp: osc ? clamp(gapH * 0.24, 30, 62) : 0,
      phase: rand(0, Math.PI * 2),
      speedOsc: rand(1.7, 2.5),
      color: Math.random() < 0.24 ? G.pal.warm : G.pal.accent,
      seed: rand(0, 10),
      near: false
    };
    State.gates.push(g);

    // 闸门里的能量球：贴着缺口中心，奖励“从中间穿过去”
    if (Math.random() < 0.62) {
      var count = randInt(2, 4);
      for (var i = 0; i < count; i++) {
        State.orbs.push({
          x: g.x + 150 + i * 46,
          y: base + rand(-22, 22),
          seed: rand(0, 10)
        });
      }
    }

    // 闸门后面偶尔放一个道具
    if (Math.random() < 0.26) {
      spawnPower(g.x + rand(320, 460), base + rand(-70, 70), null);
    }
  }

  function spawnAsteroid(x, y, r, vy) {
    var pts = [];
    var count = randInt(8, 11);
    for (var i = 0; i < count; i++) {
      pts.push({
        a: (i / count) * Math.PI * 2 + rand(-0.14, 0.14),
        r: rand(0.8, 1.08)
      });
    }
    State.asteroids.push({
      x: x,
      y: y,
      r: r,
      vy: vy == null ? rand(-60, 60) : vy,
      rot: rand(0, Math.PI * 2),
      spin: rand(-1.2, 1.2),
      points: pts,
      seed: rand(0, 9),
      dead: false
    });
  }

  function spawnDrone() {
    State.drones.push({
      x: W + 70,
      y: rand(120, H - 120),
      seed: rand(0, 9),
      dead: false
    });
  }

  function spawnPower(x, y, type) {
    var t = type || (Math.random() < 0.55 ? 'shield' : 'slow');
    State.powers.push({
      x: x,
      y: clamp(y, 100, H - 100),
      type: t,
      seed: rand(0, 10),
      dead: false
    });
  }

  /* ---------------- 生成节奏 ---------------- */
  function spawnLogic(adv) {
    G.gateIn -= adv;
    if (G.gateIn <= 0) {
      spawnGate();
      G.gateIn = Math.max(440, rand(600, 880) - Math.min(150, G.zone * 34));
    }

    G.rockIn -= adv;
    if (G.rockIn <= 0) {
      if (G.zone >= 1) {
        spawnAsteroid(W + 90, rand(90, H - 90), rand(24, 46), rand(-80, 80));
      }
      G.rockIn = rand(720, 1280);
    }

    G.droneIn -= adv;
    if (G.zone >= 2 && G.droneIn <= 0) {
      if (State.drones.length < 2) {
        spawnDrone();
        G.droneIn = rand(1500, 2400);
      } else {
        G.droneIn = 400;
      }
    }

    G.powerIn -= adv;
    if (G.powerIn <= 0) {
      if (State.powers.length < 1) spawnPower(W + 90, rand(110, H - 110), null);
      G.powerIn = rand(2800, 4400);
    }
  }

  /* ---------------- 世界更新 ---------------- */
  function updateWorld(adv, wdt) {
    var i;

    // 闸门
    for (i = State.gates.length - 1; i >= 0; i--) {
      var g = State.gates[i];
      g.x -= adv;
      if (g.osc) {
        g.phase += g.speedOsc * wdt;
        g.gapY = g.baseY + Math.sin(g.phase) * g.amp;
      }
      if (g.x + g.w < -60) State.gates.splice(i, 1);
    }

    // 陨石
    for (i = State.asteroids.length - 1; i >= 0; i--) {
      var a = State.asteroids[i];
      a.x -= adv * 1.04;
      a.y += a.vy * wdt;
      a.rot += a.spin * wdt;
      if (a.y < 40 || a.y > H - 40) a.vy *= -0.8;
      if (a.x < -90 || a.dead) State.asteroids.splice(i, 1);
    }

    // 无人机
    for (i = State.drones.length - 1; i >= 0; i--) {
      var d = State.drones[i];
      d.x -= adv * 1.2;
      var dy = clamp((player.y - d.y) / 160, -1, 1);
      d.y += dy * 150 * wdt + Math.sin(G.clock * 2 + d.seed) * 26 * wdt;
      d.y = clamp(d.y, 54, H - 54);
      if (d.x < -70 || d.dead) State.drones.splice(i, 1);
    }

    // 能量球
    for (i = State.orbs.length - 1; i >= 0; i--) {
      var o = State.orbs[i];
      o.x -= adv;
      if (o.x < -40) State.orbs.splice(i, 1);
    }

    // 道具
    for (i = State.powers.length - 1; i >= 0; i--) {
      var p = State.powers[i];
      p.x -= adv * 0.92;
      if (p.x < -50 || p.dead) State.powers.splice(i, 1);
    }
  }

  /* ---------------- 计时器 ---------------- */
  function timers(dt) {
    if (G.inv > 0) G.inv -= dt;
    if (G.dashCd > 0) G.dashCd -= dt;
    if (G.dashT > 0) G.dashT -= dt;

    if (G.shield > 0) {
      G.shield -= dt;
      if (G.shield <= 0) {
        G.shield = 0;
        addFloat(player.x, player.y - 46, '护盾结束', '#8fdcff', 16);
      }
    }

    if (G.slow > 0) {
      G.slow -= dt;
      if (G.slow <= 0) {
        G.slow = 0;
        canvas.classList.remove('is-slow');
      }
    }

    if (G.comboTimer > 0) {
      G.comboTimer -= dt;
      if (G.comboTimer <= 0 && G.combo > 0) {
        G.combo = 0;
        G.mult = 1;
      }
    }

    G.energy = clamp(G.energy + 9 * dt, 0, 100);
  }

  /* ---------------- 碰撞 ---------------- */
  function playerRect() {
    return { x: player.x - 42, y: player.y - 19, w: 84, h: 38 };
  }

  function collisions() {
    var i;
    var pr = playerRect();

    // 闸门
    for (i = 0; i < State.gates.length; i++) {
      var g = State.gates[i];
      var top = g.gapY - g.gapH / 2;
      var bot = g.gapY + g.gapH / 2;
      var overlapX = g.x < pr.x + pr.w && g.x + g.w > pr.x;
      if (!overlapX) continue;

      var hitTop = rectHit(pr, { x: g.x, y: -40, w: g.w, h: top + 40 });
      var hitBot = rectHit(pr, { x: g.x, y: bot, w: g.w, h: H - bot + 40 });

      if (hitTop || hitBot) {
        applyHit();
        continue;
      }

      if (!g.near) {
        var clearTop = pr.y - top;
        var clearBot = bot - (pr.y + pr.h);
        var clear = Math.min(clearTop, clearBot);
        if (clear > 0 && clear < 24) {
          g.near = true;
          nearMiss(g);
        }
      }
    }

    // 陨石
    for (i = State.asteroids.length - 1; i >= 0; i--) {
      var a = State.asteroids[i];
      var distSq = (a.x - player.x) * (a.x - player.x) + (a.y - player.y) * (a.y - player.y);
      var reach = a.r + 28;
      if (distSq < reach * reach) {
        if (G.dashT > 0 && G.inv > 0) {
          a.dead = true;
          smash(a.x, a.y, a.r, G.pal.warm, 60);
          State.asteroids.splice(i, 1);
        } else {
          applyHit();
        }
      }
    }

    // 无人机
    for (i = State.drones.length - 1; i >= 0; i--) {
      var d = State.drones[i];
      var dd = (d.x - player.x) * (d.x - player.x) + (d.y - player.y) * (d.y - player.y);
      if (dd < 46 * 46) {
        if (G.dashT > 0 && G.inv > 0) {
          d.dead = true;
          smash(d.x, d.y, 20, '#ff6b5f', 70);
          State.drones.splice(i, 1);
        } else {
          applyHit();
        }
      }
    }

    // 能量球
    for (i = State.orbs.length - 1; i >= 0; i--) {
      var o = State.orbs[i];
      var ox = o.x - player.x;
      var oy = o.y - player.y;
      if (ox * ox + oy * oy < 52 * 52) {
        State.orbs.splice(i, 1);
        collectOrb(o);
      }
    }

    // 道具
    for (i = State.powers.length - 1; i >= 0; i--) {
      var p = State.powers[i];
      var px = p.x - player.x;
      var py = p.y - player.y;
      if (px * px + py * py < 46 * 46) {
        State.powers.splice(i, 1);
        collectPower(p);
      }
    }
  }

  function nearMiss(g) {
    G.combo++;
    G.comboTimer = 3.6;
    G.mult = 1 + Math.min(4, Math.floor(G.combo / 5));
    var gain = 20 * G.mult;
    G.score += gain;
    G.maxCombo = Math.max(G.maxCombo, G.combo);

    addFloat(player.x + 96, player.y - 26, '擦身 +' + gain, G.pal.warm, 17);
    for (var i = 0; i < 6; i++) {
      State.particles.push({
        type: 'spark',
        x: player.x + 20 + rand(-10, 30),
        y: player.y + rand(-24, 24),
        vx: rand(40, 160),
        vy: rand(-90, 90),
        life: rand(0.18, 0.42),
        max: 0.42,
        size: rand(1.4, 3),
        color: G.pal.warm
      });
    }
    SFX.tick(G.combo);
  }

  function collectOrb(o) {
    G.energy = clamp(G.energy + 18, 0, 100);
    G.combo++;
    G.comboTimer = 3.6;
    G.mult = 1 + Math.min(4, Math.floor(G.combo / 5));
    var gain = 60 * G.mult;
    G.score += gain;
    G.maxCombo = Math.max(G.maxCombo, G.combo);
    addFloat(o.x, o.y - 18, '+' + gain, '#fff2cc', 16);
    boom(o.x, o.y, 0.45, G.pal.accent, true);
    SFX.pickup(760 + Math.min(240, G.combo * 18));
  }

  function collectPower(p) {
    if (p.type === 'shield') {
      G.shield = Math.max(G.shield, 6);
      addFloat(p.x, p.y - 22, '护盾 6s', '#8fdcff', 18);
      SFX.shield();
      boom(p.x, p.y, 0.5, '#8fdcff', true);
    } else {
      G.slow = 4.5;
      canvas.classList.add('is-slow');
      addFloat(p.x, p.y - 22, '时缓 4.5s', '#c8a6ff', 18);
      SFX.slowmo();
      boom(p.x, p.y, 0.5, '#c8a6ff', true);
    }
    G.score += 30;
  }

  /* ---------------- 受伤 / 坠机 ---------------- */
  function applyHit() {
    if (G.inv > 0 || G.dashT > 0) return;

    if (G.shield > 0) {
      G.shield = 0;
      G.inv = 1.3;
      G.shake = 14;
      G.combo = 0;
      G.mult = 1;
      addFloat(player.x, player.y - 52, '护盾吸收', '#8fdcff', 18);
      boom(player.x, player.y, 0.8, '#8fdcff');
      SFX.shield();
      return;
    }

    G.lives -= 1;
    G.inv = 1.8;
    G.combo = 0;
    G.mult = 1;
    G.comboTimer = 0;
    G.shake = 22;
    G.hitFlash = 1;
    boom(player.x, player.y, 1, '#ff8a50');
    SFX.hit();
    updateHearts();

    if (G.lives <= 0) {
      gameOver();
    } else {
      addFloat(player.x, player.y - 54, '机体受损 · 剩 ' + G.lives, '#ffb066', 17);
    }
  }

  function gameOver() {
    if (G.mode !== 'playing') return;
    G.mode = 'over';
    G.endingAt = G.clock;
    G.shake = 30;
    G.flash = 0.9;
    boom(player.x, player.y, 1.9, '#ffb066');
    boom(player.x, player.y, 1.2, '#ffe2b0');
    stopGate();
    SFX.gameover();

    if (window.GameLimit) {
      try { window.GameLimit.count('plane'); } catch (e) { /* 存档异常不影响游戏 */ }
    }

    var finalScore = Math.floor(G.score);
    var isRecord = finalScore > G.best;
    if (isRecord) {
      G.best = finalScore;
      saveNumber(BEST_KEY, G.best);
    }

    setTimeout(function () { showOver(finalScore, isRecord); }, 700);
  }

  function showOver(finalScore, isRecord) {
    if (G.mode !== 'over') return;
    overScore.textContent = pad(finalScore, 1);
    overDist.textContent = Math.floor(G.dist) + ' m';
    overCombo.textContent = String(G.maxCombo);
    overBest.textContent = pad(G.best, 1);
    overRecord.hidden = !isRecord;
    overKicker.textContent = isRecord ? 'NEW RECORD · 新纪录' : 'FLIGHT RECORD · 航程报告';
    overTitle.textContent = isRecord ? '刷新纪录' : '本次航程结束';
    overOv.hidden = false;
    menuBest.textContent = String(G.best);
    if (overFocus) overFocus.textContent = '护盾、时缓、冲刺：三个按钮一样重要';
  }

  function updateHearts() {
    for (var i = 0; i < heartEls.length; i++) {
      heartEls[i].classList.toggle('is-off', i >= G.lives);
    }
  }

  /* ---------------- 冲刺 ---------------- */
  function tryDash() {
    if (G.mode !== 'playing' || isPaused()) return;
    if (G.dashCd > 0) return;
    if (G.energy < 25) {
      addFloat(player.x, player.y - 46, '能量不足', '#ff9a3c', 15);
      return;
    }
    G.energy -= 25;
    G.dashCd = 1.15;
    G.dashT = 0.4;
    G.inv = Math.max(G.inv, 0.55);
    G.shake = 9;
    SFX.dash();
    boom(player.x - 26, player.y, 0.55, G.pal.accent, true);

    for (var i = 0; i < 18; i++) {
      State.particles.push({
        type: 'streak',
        x: player.x - 30 + rand(-14, 14),
        y: player.y + rand(-28, 28),
        vx: -rand(460, 900),
        vy: rand(-40, 40),
        life: rand(0.16, 0.42),
        max: 0.42,
        size: rand(18, 62),
        color: G.pal.accent
      });
    }
  }

  /* ---------------- 粒子 / 飘字 ---------------- */
  function boom(x, y, scale, color, soft) {
    var n = soft ? 8 : 22;
    for (var i = 0; i < n; i++) {
      var a = rand(0, Math.PI * 2);
      var sp = rand(60, 330) * scale;
      State.particles.push({
        type: 'spark',
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: rand(0.25, 0.62) * (soft ? 0.8 : 1),
        max: 0.7,
        size: rand(1.5, 4.2),
        color: color || G.pal.warm
      });
    }
    State.particles.push({
      type: 'ring',
      x: x,
      y: y,
      r: 6,
      vr: 300 * scale,
      life: 0.5,
      max: 0.5,
      w: 3,
      color: color || G.pal.warm
    });
    if (!soft) {
      for (var j = 0; j < 6; j++) {
        State.particles.push({
          type: 'smoke',
          x: x + rand(-22, 22),
          y: y + rand(-22, 22),
          vx: rand(-50, 50),
          vy: rand(-50, 50),
          life: rand(0.5, 1.2),
          max: 1.2,
          size: rand(12, 28),
          color: '#3a2a22'
        });
      }
    }
  }

  function smash(x, y, r, color, points) {
    G.score += points * G.mult;
    addFloat(x, y - r - 8, '+' + (points * G.mult), color, 16);
    boom(x, y, 1.1, color);
    G.shake = Math.max(G.shake, 10);
  }

  function addFloat(x, y, text, color, size) {
    State.floats.push({ x: x, y: y, text: text, color: color || '#ffe9c9', size: size || 16, life: 1.1, max: 1.1 });
    if (State.floats.length > 24) State.floats.shift();
  }

  function updateParticles(dt) {
    var i;
    for (i = State.particles.length - 1; i >= 0; i--) {
      var p = State.particles[i];
      p.life -= dt;
      if (p.life <= 0) { State.particles.splice(i, 1); continue; }
      if (p.type === 'ring') {
        p.r += p.vr * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 1.4;
        p.vy *= 1 - dt * 1.4;
      }
      if (p.type === 'smoke') p.size += dt * 26;
    }
    if (State.particles.length > 460) State.particles.splice(0, State.particles.length - 460);

    for (i = State.trail.length - 1; i >= 0; i--) {
      State.trail[i].x -= 8 * dt;
      State.trail[i].life -= dt;
      if (State.trail[i].life <= 0) State.trail.splice(i, 1);
    }
  }

  function updateFloats(dt) {
    for (var i = State.floats.length - 1; i >= 0; i--) {
      var f = State.floats[i];
      f.life -= dt;
      f.y -= 42 * dt;
      if (f.life <= 0) State.floats.splice(i, 1);
    }
  }

  /* ---------------- 航段切换 ---------------- */
  function zoneCheck() {
    var z = Math.min(ZONES.length - 1, Math.floor(G.dist / 380));
    if (z === G.zone) return;
    G.zone = z;
    G.pal = ZONES[z];
    buildBackdrop();
    hudSector.textContent = G.pal.label;
    showBanner(G.pal.label, '进入新航段 · 速度与障碍同步升级');
    G.flash = 0.5;
    SFX.zone();

    if (z >= 1) meteorShower();
  }

  function meteorShower() {
    var count = 6 + G.zone + randInt(0, 2);
    for (var i = 0; i < count; i++) {
      spawnAsteroid(W + 160 + i * 96, rand(90, H - 90), rand(20, 34), rand(-50, 50));
    }
    addFloat(W - 200, 140, '陨石雨', G.pal.warm, 22);
  }

  function showBanner(text, sub) {
    if (!zoneBanner) return;
    zoneBanner.innerHTML = '<span class="zb-sub">' + sub + '</span><span class="zb-text">' + text + '</span>';
    zoneBanner.classList.remove('is-show');
    // 强制重排以重启动画
    void zoneBanner.offsetWidth;
    zoneBanner.classList.add('is-show');
  }

  /* ---------------- HUD ---------------- */
  var lastHUD = { score: -1, best: -1, dist: -1, lives: -1, energy: -1, mult: -1, combo: -1, dash: '', sector: '' };

  function syncHUD() {
    var s = Math.floor(G.score);
    if (s !== lastHUD.score) {
      hudScore.textContent = pad(s, 6);
      lastHUD.score = s;
    }
    if (G.best !== lastHUD.best) {
      hudBest.textContent = 'BEST ' + pad(G.best, 6);
      lastHUD.best = G.best;
    }
    var d = Math.floor(G.dist);
    if (d !== lastHUD.dist) {
      hudDist.textContent = d + ' m';
      lastHUD.dist = d;
    }
    if (G.mult !== lastHUD.mult || G.combo !== lastHUD.combo) {
      lastHUD.mult = G.mult;
      lastHUD.combo = G.combo;
      if (G.mult > 1) {
        hudCombo.hidden = false;
        hudMult.textContent = '×' + G.mult;
        hudComboNum.textContent = '连击 ' + G.combo;
        hudCombo.classList.toggle('is-hot', G.mult >= 3);
      } else {
        hudCombo.hidden = true;
      }
    }
    if (G.lives !== lastHUD.lives) {
      lastHUD.lives = G.lives;
      updateHearts();
    }
    var e = Math.round(G.energy);
    if (e !== lastHUD.energy) {
      lastHUD.energy = e;
      energyFill.style.width = e + '%';
      energyFill.classList.toggle('is-full', e >= 100);
    }
    var dashText;
    if (G.dashCd > 0) dashText = '冲刺冷却 ' + G.dashCd.toFixed(1) + 's';
    else if (G.energy < 25) dashText = '能量不足 · 收集能量球';
    else dashText = 'SPACE · 冲刺就绪';
    if (dashText !== lastHUD.dash) {
      lastHUD.dash = dashText;
      dashLabel.textContent = dashText;
      dashLabel.classList.toggle('is-ready', G.dashCd <= 0 && G.energy >= 25);
    }
    if (G.pal.label !== lastHUD.sector) {
      lastHUD.sector = G.pal.label;
      hudSector.textContent = G.pal.label;
    }
  }

  /* ---------------- 更新入口 ---------------- */
  function update(dt) {
    var slowScale = G.slow > 0 ? 0.52 : 1;
    var adv = G.speed * slowScale * dt;
    G.bgScroll += adv;
    G.time += dt;

    updatePlayer(dt);

    G.speed = Math.min(560, 300 + G.dist * 0.22);
    var gain = (G.speed * slowScale * dt) / 10;
    G.dist += gain;
    G.score += gain * 8 * G.mult;
    G.maxCombo = Math.max(G.maxCombo, G.combo);

    updateWorld(adv, dt * slowScale);
    spawnLogic(adv);
    collisions();
    timers(dt);
    zoneCheck();
    syncHUD();

    if (State.gate) State.gate.tick(dt);
  }

  function updateMenu(dt) {
    G.menuT += dt;
    G.bgScroll += 140 * dt;
    player.y = H * 0.56 + Math.sin(G.menuT * 1.1) * 36;
    player.x = 250 + Math.sin(G.menuT * 0.5) * 12;
    player.angle = Math.cos(G.menuT * 1.1) * 0.06;
    player.trailT -= dt;
    if (player.trailT <= 0) {
      player.trailT = 0.03;
      State.trail.push({ x: player.x - 44, y: player.y + rand(-3, 3), life: 0.55 });
      if (State.trail.length > 60) State.trail.shift();
    }
  }

  function isPaused() {
    return G.manualPaused || G.gatePaused || G.breakPaused;
  }

  /* ---------------- 主循环 ---------------- */
  function frame(ts) {
    var dt = (ts - State.last) / 1000;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    State.last = ts;
    G.clock += dt;

    G.shake = Math.max(0, G.shake - dt * 70);
    G.flash = Math.max(0, G.flash - dt * 2.2);
    G.hitFlash = Math.max(0, G.hitFlash - dt * 2.2);

    if (G.mode === 'playing' && !isPaused()) update(dt);
    else if (G.mode === 'menu') updateMenu(dt);

    updateParticles(dt);
    updateFloats(dt);
    draw();

    rafId = requestAnimationFrame(frame);
  }

  /* ---------------- 开局 / 重置 ---------------- */
  function resetGame() {
    State.gates = [];
    State.asteroids = [];
    State.drones = [];
    State.orbs = [];
    State.powers = [];
    State.particles = [];
    State.floats = [];
    State.trail = [];

    G.mode = 'playing';
    G.time = 0;
    G.dist = 0;
    G.score = 0;
    G.speed = 300;
    G.lives = 3;
    G.energy = 100;
    G.combo = 0;
    G.mult = 1;
    G.comboTimer = 0;
    G.maxCombo = 0;
    G.shield = 0;
    G.slow = 0;
    G.inv = 1.4;
    G.dashT = 0;
    G.dashCd = 0;
    G.zone = 0;
    G.pal = ZONES[0];
    G.lastGap = null;
    G.gateIn = 1150;
    G.rockIn = 2400;
    G.droneIn = 2600;
    G.powerIn = 3000;
    G.shake = 0;
    G.flash = 0;
    G.hitFlash = 0;
    G.manualPaused = false;
    G.gatePaused = false;
    G.breakPaused = false;
    G.endingAt = 0;

    player.x = 250;
    player.y = H / 2;
    player.vy = 0;
    player.angle = 0;
    player.trailT = 0;
    player.exT = 0;
    State.targetY = H / 2;

    canvas.classList.remove('is-slow');

    lastHUD = { score: -1, best: -1, dist: -1, lives: -1, energy: -1, mult: -1, combo: -1, dash: '', sector: '' };
    hudScore.textContent = '000000';
    hudDist.textContent = '0 m';
    hudSector.textContent = G.pal.label;
    hudCombo.hidden = true;
    lastHUD.sector = G.pal.label;
    updateHearts();
    syncHUD();
    buildBackdrop();
  }

  function startGame() {
    SFX.init();
    if (window.GameLimit) {
      var st = window.GameLimit.status('plane');
      if (st && st.locked) {
        // 冷却中：让 limit.js 自己的锁定层接管
        return;
      }
    }
    resetGame();
    if (hudEl) hudEl.classList.add('is-live');
    menuOv.hidden = true;
    pauseOv.hidden = true;
    overOv.hidden = true;
    G.manualPaused = false;
    createGate();
    showBanner('起飞', '穿云战机 · SKYBORNE · 收集能量，贴着闸门飞');
    State.last = performance.now();

    // 调试：?warp=秒数 快进世界，方便检查障碍与特效
    var warp = /[?&]warp=(\d+(?:\.\d+)?)/.exec(location.search);
    if (warp) {
      var steps = Math.min(2400, Math.round(Number(warp[1]) * 60));
      for (var wi = 0; wi < steps; wi++) update(1 / 60);
      State.last = performance.now();
    }
  }

  function togglePause() {
    if (G.mode !== 'playing') return;
    if (State.gate && State.gate.locked) return;
    G.manualPaused = !G.manualPaused;
    pauseOv.hidden = !G.manualPaused;
    if (G.manualPaused) {
      keys.up = false;
      keys.down = false;
    } else {
      State.last = performance.now();
    }
  }

  /* ---------------- 局间门禁 ---------------- */
  function createGate() {
    if (!window.Gate) return;
    if (State.gate) {
      State.gate.destroy();
      State.gate = null;
    }
    State.gate = window.Gate.create({
      everyMinutes: 5,
      challenges: ['twenty-four', 'poem', 'english'],
      showBadge: true,
      badgePosition: 'bottom-left',
      openOnStart: /[?&]tf24demo=1/.test(location.search),
      kicker: '局间门禁 · 穿云战机',
      title: '先过一道关卡',
      note: '已经飞了 5 分钟。答完这道题，再回到航线。',
      onLock: function () {
        if (G.mode !== 'playing') return;
        G.gatePaused = true;
        keys.up = false;
        keys.down = false;
      },
      onUnlock: function () {
        if (G.mode !== 'playing') return;
        G.gatePaused = false;
        State.last = performance.now();
      }
    });
  }

  function stopGate() {
    if (State.gate) {
      State.gate.destroy();
      State.gate = null;
    }
    G.gatePaused = false;
  }

  /* ---------------- 界面按钮 ---------------- */
  function buildHearts() {
    if (!heartsEl) return;
    heartsEl.innerHTML = '';
    heartEls = [];
    for (var i = 0; i < 3; i++) {
      var el = document.createElement('span');
      el.className = 'heart';
      heartsEl.appendChild(el);
      heartEls.push(el);
    }
  }

  function refreshSoundBtn() {
    if (!soundBtn) return;
    soundBtn.classList.toggle('is-muted', SFX.muted);
    soundBtn.textContent = '♪';
    soundBtn.title = SFX.muted ? '开启音效' : '关闭音效';
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    setupCanvas();
    initStars();
    buildBackdrop();
    buildHearts();
    G.pal = ZONES[0];
    hudSector.textContent = G.pal.label;
    hudBest.textContent = 'BEST ' + pad(G.best, 6);
    menuBest.textContent = String(G.best);
    refreshSoundBtn();
    syncHUD();
    State.last = performance.now();
    rafId = requestAnimationFrame(frame);

    // 调试：?autostart=1 直接起飞，方便截屏与自测
    if (/[?&]autostart=1/.test(location.search)) {
      setTimeout(startGame, 800);
    }
  }

  app.Input.bindEvents({
    isPaused: isPaused,
    tryDash: tryDash,
    startGame: startGame,
    togglePause: togglePause,
    refreshSoundBtn: refreshSoundBtn
  });
  boot();
})(window);

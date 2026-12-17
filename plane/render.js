/* 穿云战机 · 画布与场景绘制 */
(function (global) {
  "use strict";

  var app = global.Plane;
  var H = app.Config.H;
  var W = app.Config.W;
  var State = app.State;
  var G = app.State.G;
  var nebulas = app.State.nebulas;
  var player = app.State.player;
  var clamp = app.Util.clamp;
  var mod = app.Util.mod;
  var rand = app.Util.rand;
  var rgba = app.Util.rgba;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d', { alpha: false });
  var DPR = Math.min(2, window.devicePixelRatio || 1);
  function roundRectPath(x, y, w, h, r) {
    var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }
  /* ---------------- 画布尺寸 ---------------- */
  function setupCanvas() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;
    buildBackdrop();
  }

  /* ---------------- 背景 ---------------- */
  var stars = [], bgGrad, vignette;

  function initStars() {
    stars = [];
    for (var i = 0; i < 230; i++) {
      stars.push({
        x: rand(0, W),
        y: rand(0, H),
        s: rand(0.6, 2.3),
        p: rand(0.08, 0.62),
        tw: rand(0.6, 2.2),
        ph: rand(0, Math.PI * 2)
      });
    }
  }

  function buildBackdrop() {
    var pal = G.pal;
    bgGrad = ctx.createLinearGradient(0, 0, W * 0.25, H);
    bgGrad.addColorStop(0, '#0b0706');
    bgGrad.addColorStop(0.45, pal.deep);
    bgGrad.addColorStop(1, '#060403');

    vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.92);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(0.7, 'rgba(0,0,0,0.18)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.62)');
  }

  function drawBackground() {
    var pal = G.pal;
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 星云团（缓慢视差）
    for (var i = 0; i < nebulas.length; i++) {
      var n = nebulas[i];
      var r = n.r * W;
      var nx = mod(n.x * W - G.bgScroll * n.p, W + r * 2) - r;
      var ny = n.y * H + Math.sin(G.clock * 0.12 + n.ph) * 26;
      var color = i % 2 === 0 ? pal.nebA : pal.nebB;
      var g = ctx.createRadialGradient(nx, ny, 8, nx, ny, r);
      g.addColorStop(0, rgba(color, 0.62));
      g.addColorStop(0.45, rgba(color, 0.26));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(nx, ny, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 星点
    for (var s = 0; s < stars.length; s++) {
      var st = stars[s];
      var sx = mod(st.x - G.bgScroll * st.p, W + 8) - 4;
      var alpha = 0.22 + 0.65 * Math.abs(Math.sin(G.clock * st.tw + st.ph));
      ctx.fillStyle = rgba('#ffe9c9', alpha);
      ctx.fillRect(sx, st.y, st.s, st.s);
    }

    // 快速掠过的小尘埃（速度感）
    for (var d = 0; d < 30; d++) {
      var dx = mod(d * 173 - G.bgScroll * 0.62, W + 160) - 80;
      var dy = (d * 97 % H) + Math.sin(d * 2.1 + G.clock * 0.5) * 10;
      var len = 18 + (d % 6) * 12;
      ctx.fillStyle = rgba(pal.warm, 0.05 + (d % 3) * 0.022);
      ctx.fillRect(dx, dy, len, 1);
    }

    // 底部地平线余晖
    var hg = ctx.createLinearGradient(0, H - 210, 0, H);
    hg.addColorStop(0, 'rgba(0,0,0,0)');
    hg.addColorStop(1, rgba(pal.nebA, 0.22));
    ctx.fillStyle = hg;
    ctx.fillRect(0, H - 210, W, 210);
  }

  function drawPlanet() {
    var pal = G.pal;
    var x = W * 0.85 + Math.sin(G.clock * 0.06) * 16;
    var y = H * 0.23 + Math.cos(G.clock * 0.05) * 8;
    var r = 122;

    ctx.save();
    ctx.translate(x, y);

    // 行星外光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var halo = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.6);
    halo.addColorStop(0, rgba(pal.warm, 0.12));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 行星环
    ctx.save();
    ctx.rotate(-0.34);
    ctx.strokeStyle = rgba(pal.planet, 0.3);
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.95, r * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = rgba(pal.warm, 0.16);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.62, r * 0.33, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 行星球体
    var g = ctx.createRadialGradient(-r * 0.38, -r * 0.4, 8, 0, 0, r);
    g.addColorStop(0, rgba(pal.planet, 0.9));
    g.addColorStop(0.55, rgba(pal.planet, 0.45));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 大气边缘
    ctx.strokeStyle = rgba(pal.warm, 0.22);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /* ---------------- 绘制：闸门 ---------------- */
  function drawGateBar(x, y, w, h, acc, pulse, capSide) {
    if (h <= 0) return;
    var i;

    // 背板
    var g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, '#17100c');
    g.addColorStop(0.35, '#31231a');
    g.addColorStop(0.65, '#241813');
    g.addColorStop(1, '#120c09');
    ctx.fillStyle = g;
    roundRectPath(x, y, w, h, 10);
    ctx.fill();

    // 内侧色染
    var tint = ctx.createLinearGradient(x, 0, x + w, 0);
    tint.addColorStop(0, rgba(acc, 0.03));
    tint.addColorStop(0.5, rgba(acc, 0.1));
    tint.addColorStop(1, rgba(acc, 0.03));
    ctx.fillStyle = tint;
    roundRectPath(x, y, w, h, 10);
    ctx.fill();

    // 内部电路纹
    ctx.save();
    ctx.strokeStyle = 'rgba(255,224,190,0.09)';
    ctx.lineWidth = 1;
    for (i = x + 12; i < x + w; i += 13) {
      ctx.beginPath();
      ctx.moveTo(i, Math.max(y, 0));
      ctx.lineTo(i, Math.min(y + h, H));
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,224,190,0.055)';
    for (i = Math.max(y, -20); i < y + h; i += 46) {
      ctx.beginPath();
      ctx.moveTo(x + 6, i);
      ctx.lineTo(x + w - 6, i);
      ctx.stroke();
    }

    // 缓慢下移的扫描光带（裁进闸门内部，避免漏到缺口外）
    roundRectPath(x, y, w, h, 10);
    ctx.clip();
    var span = Math.max(40, h);
    var scanY = y + mod(G.clock * 130 + x * 0.7, span + 220) - 110;
    var sg = ctx.createLinearGradient(0, scanY - 26, 0, scanY + 26);
    sg.addColorStop(0, 'rgba(0,0,0,0)');
    sg.addColorStop(0.5, rgba(acc, 0.22 * pulse));
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(x + 2, scanY - 26, w - 4, 52);
    ctx.restore();

    // 外框发光
    ctx.save();
    ctx.shadowColor = acc;
    ctx.shadowBlur = 18 * pulse;
    ctx.strokeStyle = rgba(acc, 0.62 * pulse);
    ctx.lineWidth = 2;
    roundRectPath(x, y, w, h, 10);
    ctx.stroke();
    ctx.restore();

    // 缺口侧的高亮边 + 柔和光晕
    var capY = capSide === 'bottom' ? y + h - 6 : y + 2;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var cxp = x + w / 2;
    var gg = ctx.createRadialGradient(cxp, capY, 2, cxp, capY, Math.max(64, w));
    gg.addColorStop(0, rgba(acc, 0.2 * pulse));
    gg.addColorStop(0.45, rgba(acc, 0.07 * pulse));
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.ellipse(cxp, capY, w * 1.1, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.shadowColor = acc;
    ctx.shadowBlur = 26;
    ctx.fillStyle = rgba(acc, 0.95);
    roundRectPath(x + 3, capY, w - 6, 4, 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    roundRectPath(x + 12, capY + 1, w - 24, 1.4, 1);
    ctx.fill();
    ctx.restore();

    // 两侧角标
    ctx.save();
    ctx.strokeStyle = rgba(acc, 0.8);
    ctx.lineWidth = 1.6;
    var bracketY = capSide === 'bottom' ? capY - 12 : capY + 12;
    var by = capSide === 'bottom' ? bracketY : capY;
    for (i = 0; i < 2; i++) {
      var bx = i === 0 ? x + 4 : x + w - 4;
      var sgn = i === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(bx + sgn * 8, by);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx, by + (capSide === 'bottom' ? -9 : 9));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGates() {
    for (var i = 0; i < State.gates.length; i++) {
      var g = State.gates[i];
      var top = g.gapY - g.gapH / 2;
      var bot = g.gapY + g.gapH / 2;
      var pulse = 0.75 + 0.25 * Math.sin(G.clock * 3 + g.seed);

      drawGateBar(g.x, -80, g.w, top + 80, g.color, pulse, 'bottom');
      drawGateBar(g.x, bot, g.w, H - bot + 80, g.color, pulse, 'top');

      // 缺口里飘动的能量丝
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var k = 0; k < 2; k++) {
        var yy = top + (k + 1) * (g.gapH / 3);
        var wob = Math.sin(G.clock * 2.4 + g.seed + k) * 4;
        var a = 0.1 * pulse;
        var lg = ctx.createLinearGradient(g.x, 0, g.x + g.w, 0);
        lg.addColorStop(0, 'rgba(0,0,0,0)');
        lg.addColorStop(0.5, rgba(g.color, a));
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(g.x + 4, yy + wob);
        ctx.lineTo(g.x + g.w - 4, yy - wob);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ---------------- 绘制：陨石 / 无人机 ---------------- */
  function drawAsteroids() {
    for (var i = 0; i < State.asteroids.length; i++) {
      var a = State.asteroids[i];
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var glow = ctx.createRadialGradient(0, 0, a.r * 0.3, 0, 0, a.r * 2.1);
      glow.addColorStop(0, rgba(G.pal.warm, 0.12));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, a.r * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      var g = ctx.createRadialGradient(-a.r * 0.4, -a.r * 0.5, a.r * 0.15, 0, 0, a.r);
      g.addColorStop(0, '#82614a');
      g.addColorStop(0.55, '#41302a');
      g.addColorStop(1, '#1b1310');

      ctx.beginPath();
      for (var k = 0; k < a.points.length; k++) {
        var pt = a.points[k];
        var px = Math.cos(pt.a) * a.r * pt.r;
        var py = Math.sin(pt.a) * a.r * pt.r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = rgba(G.pal.warm, 0.4);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 坑洞
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(-a.r * 0.22, a.r * 0.1, a.r * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(a.r * 0.28, -a.r * 0.24, a.r * 0.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawDrones() {
    for (var i = 0; i < State.drones.length; i++) {
      var d = State.drones[i];
      var wob = Math.sin(G.clock * 4 + d.seed) * 0.1;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(wob);

      // 红色警示光
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
      glow.addColorStop(0, 'rgba(255,74,58,0.35)');
      glow.addColorStop(1, 'rgba(255,74,58,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 机体
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(-10, -15);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-10, 15);
      ctx.closePath();
      ctx.fillStyle = '#2b1a18';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,107,95,0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 红色感应眼
      ctx.save();
      ctx.shadowColor = '#ff4438';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#ff5a4a';
      ctx.beginPath();
      ctx.arc(7, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }
  }

  /* ---------------- 绘制：能量球 / 道具 ---------------- */
  function drawOrbs() {
    for (var i = 0; i < State.orbs.length; i++) {
      var o = State.orbs[i];
      var bob = Math.sin(G.clock * 3 + o.seed) * 5;
      var pulse = 1 + Math.sin(G.clock * 4 + o.seed) * 0.12;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(o.x, o.y + bob, 2, o.x, o.y + bob, 24 * pulse);
      g.addColorStop(0, 'rgba(255,248,224,1)');
      g.addColorStop(0.35, rgba(G.pal.accent, 0.9));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(o.x, o.y + bob, 24 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#fff8e2';
      ctx.beginPath();
      ctx.arc(o.x, o.y + bob, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba(G.pal.accent, 0.75);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(o.x, o.y + bob, 9 + pulse * 2, G.clock * 2, G.clock * 2 + 4.4);
      ctx.stroke();
    }
  }

  function drawPowers() {
    for (var i = 0; i < State.powers.length; i++) {
      var p = State.powers[i];
      var bob = Math.sin(G.clock * 3 + p.seed) * 4;
      var color = p.type === 'shield' ? '#8fdcff' : '#c8a6ff';

      ctx.save();
      ctx.translate(p.x, p.y + bob);

      // 外光
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 52);
      halo.addColorStop(0, rgba(color, 0.4));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 菱形底
      ctx.rotate(Math.sin(G.clock * 2 + p.seed) * 0.16);
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(24, 0);
      ctx.lineTo(0, 24);
      ctx.lineTo(-24, 0);
      ctx.closePath();
      var g = ctx.createLinearGradient(-20, -20, 20, 20);
      g.addColorStop(0, rgba(color, 0.9));
      g.addColorStop(1, rgba(color, 0.35));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = rgba('#ffffff', 0.55);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 图标
      ctx.strokeStyle = '#1c1210';
      ctx.fillStyle = '#1c1210';
      ctx.lineWidth = 2.2;
      if (p.type === 'shield') {
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(9, -6);
        ctx.lineTo(7, 5);
        ctx.lineTo(0, 12);
        ctx.lineTo(-7, 5);
        ctx.lineTo(-9, -6);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(0, 7);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(4, 3);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /* ---------------- 绘制：尾迹与飞机 ---------------- */
  function drawTrail() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < State.trail.length; i++) {
      var t = State.trail[i];
      var a = (t.life / 0.55) * 0.16;
      var r = 3 + (1 - t.life / 0.55) * 7;
      ctx.fillStyle = rgba('#ffb066', a);
      ctx.beginPath();
      ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFlame(boost) {
    var len = (boost ? 86 : 40) + Math.sin(G.clock * 32) * 7 + Math.random() * 10;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createLinearGradient(-42, 0, -44 - len, 0);
    g.addColorStop(0, 'rgba(255,255,240,0.95)');
    g.addColorStop(0.22, 'rgba(255,204,120,0.85)');
    g.addColorStop(0.65, 'rgba(255,110,40,0.4)');
    g.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-42, -6.5);
    ctx.quadraticCurveTo(-46 - len * 0.6, -4.4, -46 - len, 0);
    ctx.quadraticCurveTo(-46 - len * 0.6, 4.4, -42, 6.5);
    ctx.closePath();
    ctx.fill();

    // 亮芯
    ctx.fillStyle = 'rgba(255,255,235,0.8)';
    ctx.beginPath();
    ctx.moveTo(-42, -3);
    ctx.quadraticCurveTo(-46 - len * 0.38, 0, -42, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawShipShape(x, y, angle, ghost, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ghost ? 'rgba(120,220,255,0.5)' : '#c8ab84';
    ctx.beginPath();
    ctx.moveTo(46, 0);
    ctx.quadraticCurveTo(30, -12, 4, -12);
    ctx.lineTo(-30, -12);
    ctx.quadraticCurveTo(-44, -9, -46, 0);
    ctx.quadraticCurveTo(-44, 9, -30, 12);
    ctx.lineTo(4, 12);
    ctx.quadraticCurveTo(30, 12, 46, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPlayer() {
    if (G.mode === 'over') return;
    var p = player;

    // 机身环境光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var halo = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, 150);
    halo.addColorStop(0, rgba('#ff9a3c', 0.16));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 冲刺残影
    if (G.dashT > 0) {
      for (var i = 1; i <= 3; i++) {
        drawShipShape(p.x - i * 34, p.y, p.angle, true, 0.22 / i);
      }
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.scale(1.2, 1.2);
    if (G.inv > 0 && G.mode === 'playing' && Math.sin(G.clock * 28) > 0) {
      ctx.globalAlpha = 0.55;
    }

    // 机翼（上下对称，带金属渐变与前缘高光）
    for (var w = -1; w <= 1; w += 2) {
      var wg2 = ctx.createLinearGradient(-2, 11 * w, -42, 38 * w);
      wg2.addColorStop(0, '#57402f');
      wg2.addColorStop(0.55, '#3a2a22');
      wg2.addColorStop(1, '#211612');
      ctx.beginPath();
      ctx.moveTo(-2, 11 * w);
      ctx.lineTo(-24, 40 * w);
      ctx.lineTo(-42, 38 * w);
      ctx.lineTo(-32, 10 * w);
      ctx.closePath();
      ctx.fillStyle = wg2;
      ctx.fill();
      ctx.strokeStyle = rgba('#d8b073', 0.3);
      ctx.lineWidth = 1;
      ctx.stroke();

      // 前缘高光
      ctx.beginPath();
      ctx.moveTo(-2, 11 * w);
      ctx.lineTo(-24, 40 * w);
      ctx.strokeStyle = 'rgba(255,214,160,0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 翼面分割线
      ctx.beginPath();
      ctx.moveTo(-9, 15 * w);
      ctx.lineTo(-30, 34 * w);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 翼尖灯
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var wl = -1; wl <= 1; wl += 2) {
      var wx = -40;
      var wy = 38 * wl;
      var navCol = wl < 0 ? '#8fe8ff' : '#ffb26b';
      var wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, 13);
      wg.addColorStop(0, rgba(navCol, 0.5));
      wg.addColorStop(1, rgba(navCol, 0));
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wx, wy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(navCol, 0.95);
      ctx.beginPath();
      ctx.arc(wx, wy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 尾翼
    ctx.fillStyle = '#4a3527';
    ctx.beginPath();
    ctx.moveTo(-30, -4);
    ctx.lineTo(-58, -20);
    ctx.lineTo(-60, -14);
    ctx.lineTo(-38, 0);
    ctx.closePath();
    ctx.fill();

    // 机身
    var body = ctx.createLinearGradient(0, -14, 0, 16);
    body.addColorStop(0, '#f7e9d1');
    body.addColorStop(0.4, '#d3b58c');
    body.addColorStop(1, '#6d523c');
    ctx.beginPath();
    ctx.moveTo(48, 0);
    ctx.quadraticCurveTo(30, -12, 4, -13);
    ctx.lineTo(-28, -13);
    ctx.quadraticCurveTo(-45, -10, -47, -2);
    ctx.lineTo(-47, 2);
    ctx.quadraticCurveTo(-45, 10, -28, 13);
    ctx.lineTo(4, 13);
    ctx.quadraticCurveTo(30, 12, 48, 0);
    ctx.closePath();
    ctx.fillStyle = body;
    ctx.fill();

    // 边缘描光
    ctx.strokeStyle = 'rgba(255,238,200,0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(48, 0);
    ctx.quadraticCurveTo(30, -12, 4, -13);
    ctx.lineTo(-28, -13);
    ctx.quadraticCurveTo(-45, -10, -47, -2);
    ctx.stroke();

    // 机腹暗线
    ctx.strokeStyle = 'rgba(60,40,26,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(44, 3);
    ctx.lineTo(-30, 4);
    ctx.stroke();

    // 驾驶舱
    var cockpit = ctx.createLinearGradient(2, -8, 26, 8);
    cockpit.addColorStop(0, '#bff4ff');
    cockpit.addColorStop(0.5, '#5ec8e6');
    cockpit.addColorStop(1, '#1f6079');
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(16, -1.5, 13, 7.4, -0.08, 0, Math.PI * 2);
    ctx.fillStyle = cockpit;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // 座舱高光
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(9, -3.5);
    ctx.quadraticCurveTo(15, -6.5, 21, -3.4);
    ctx.stroke();

    // 引擎口
    ctx.fillStyle = '#1a1210';
    ctx.beginPath();
    ctx.arc(-46, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,110,0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(-46, 0, 6.5, 0, Math.PI * 2);
    ctx.stroke();

    // 尾焰（画在最上层，避免被尾翼遮挡）
    drawFlame(G.dashT > 0);

    ctx.restore();

    // 护盾
    if (G.shield > 0) drawShield(p.x, p.y);
  }

  function drawShield(x, y) {
    var a = 0.4 + 0.2 * Math.sin(G.clock * 6);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(0, 0, 42, 0, 0, 78);
    g.addColorStop(0, 'rgba(120,220,255,0)');
    g.addColorStop(0.72, rgba('#78dcff', 0.16));
    g.addColorStop(1, 'rgba(120,220,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 78, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = rgba('#8fdcff', a);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1;
    for (var i = 0; i < 8; i++) {
      var ang = G.clock * 0.8 + i * Math.PI / 4;
      var ax = Math.cos(ang) * 68;
      var ay = Math.sin(ang) * 68;
      ctx.strokeStyle = rgba('#8fdcff', 0.5);
      ctx.beginPath();
      ctx.moveTo(ax * 0.94, ay * 0.94);
      ctx.lineTo(ax, ay);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------------- 绘制：粒子与飘字 ---------------- */
  function drawParticles() {
    for (var i = 0; i < State.particles.length; i++) {
      var p = State.particles[i];
      var t = clamp(p.life / p.max, 0, 1);
      if (p.type === 'ring') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(p.color, t * 0.7);
        ctx.lineWidth = p.w * t;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (p.type === 'smoke') {
        ctx.fillStyle = rgba(p.color, t * 0.35);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'streak') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(p.color, t * 0.55);
        ctx.lineWidth = 2 * t + 0.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.size, p.y - p.vy * 0.04);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba(p.color, t);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + t * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawFloats() {
    ctx.save();
    ctx.textAlign = 'center';
    for (var i = 0; i < State.floats.length; i++) {
      var f = State.floats[i];
      var t = clamp(f.life / f.max, 0, 1);
      ctx.globalAlpha = t;
      ctx.font = '600 ' + f.size + 'px "PingFang SC","Helvetica Neue",sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  /* ---------------- 主绘制 ---------------- */
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.save();

    if (G.shake > 0.4) {
      ctx.translate(rand(-1, 1) * G.shake * 0.55, rand(-1, 1) * G.shake * 0.45);
    }

    drawBackground();
    drawPlanet();
    drawGates();
    drawPowers();
    drawOrbs();
    drawAsteroids();
    drawDrones();
    drawTrail();
    drawPlayer();
    drawParticles();
    drawFloats();

    ctx.restore();

    // 屏幕后处理
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);

    if (G.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255,64,48,' + (G.hitFlash * 0.22) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(255,245,225,' + (G.flash * 0.5) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // 时缓提示环
    if (G.slow > 0) {
      var a = 0.12 + 0.08 * Math.sin(G.clock * 4);
      ctx.fillStyle = 'rgba(150,120,255,' + a + ')';
      ctx.fillRect(0, 0, W, 8);
      ctx.fillRect(0, H - 8, W, 8);
    }
  }

  app.Render = {
    canvas: canvas,
    buildBackdrop: buildBackdrop,
    render: draw,
    setupCanvas: setupCanvas,
    initStars: initStars
  };
})(window);

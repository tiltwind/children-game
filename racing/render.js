/* 霓虹狂飙 · 画布与场景绘制 */
(function (global) {
  "use strict";

  var app = global.Racing;
  var G = app.State.G;
  var car = app.State.car;
  var curveAt = app.State.curveAt;
  var level = app.State.level;
  var proj = app.State.proj;
  var surf = app.State.surf;
  var CAR_Y = app.Config.CAR_Y;
  var H = app.Config.H;
  var ROAD_HALF = app.Config.ROAD_HALF;
  var VIEW_AHEAD = app.Config.VIEW_AHEAD;
  var W = app.Config.W;
  var clamp = app.Util.clamp;
  var hash = app.Util.hash;
  var rand = app.Util.rand;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d', { alpha: false });
  var DPR = Math.min(2, window.devicePixelRatio || 1);
  function rgba(hex, a) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    var n = parseInt(h, 16);
    if (isNaN(n)) return 'rgba(255,255,255,' + a + ')';
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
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
  /* ---------------- 视觉：地形与路侧 ---------------- */
  function drawTerrain() {
    var c = surf().colors;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, c.terrainFar);
    g.addColorStop(0.55, c.terrain);
    g.addColorStop(1, c.terrainNear);
    ctx.fillStyle = g;
    ctx.fillRect(-60, -60, W + 120, H + 120);

    // 两侧地面流光，用来传递速度感
    ctx.save();
    ctx.globalAlpha = 0.09;
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 1.4;
    var span = 150;
    var offset = (G.travelled * 0.55) % span;
    for (var i = -1; i < 10; i++) {
      var y = i * span - offset;
      if (y < -30 || y > H + 30) continue;
      var len = 44 + clamp(G.speed * 0.12, 0, 60);
      ctx.beginPath();
      ctx.moveTo(0, y); ctx.lineTo(len, y);
      ctx.moveTo(W, y + span / 2); ctx.lineTo(W - len, y + span / 2);
      ctx.stroke();
    }
    ctx.restore();

    // 路面外侧压暗
    var side = ctx.createLinearGradient(0, 0, W, 0);
    side.addColorStop(0, 'rgba(0,0,0,0.34)');
    side.addColorStop(0.24, 'rgba(0,0,0,0)');
    side.addColorStop(0.76, 'rgba(0,0,0,0)');
    side.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, W, H);
  }

  function drawProps() {
    var c = surf().colors;
    var items = [];
    var step = 138;
    var fromK = Math.ceil((G.travelled - 140) / step);
    var toK = Math.ceil((G.travelled + VIEW_AHEAD) / step);

    for (var k = fromK; k <= toK; k++) {
      var d = k * step;
      var p = proj(d);
      if (p.y < -110 || p.y > H + 110) continue;
      for (var side = -1; side <= 1; side += 2) {
        var h1 = hash(k * 2.7 + (side > 0 ? 11 : 3));
        var h2 = hash(k * 5.1 + (side > 0 ? 7 : 19));
        var type = h1 < 0.34 ? 'lamp' : h1 < 0.58 ? 'tower' : h1 < 0.84 ? 'board' : 'tree';
        var off = ROAD_HALF + 38 + h2 * 160;
        items.push({
          x: curveAt(d) + side * off * p.s,
          y: p.y,
          s: p.s,
          type: type,
          seed: h1,
          side: side
        });
      }
    }

    items.sort(function (a, b) { return a.y - b.y; });

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var s = it.s;
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.scale(s, s);

      if (it.type === 'lamp') {
        ctx.fillStyle = c.prop;
        ctx.fillRect(-2, -74, 4, 74);
        var lg = ctx.createRadialGradient(0, -78, 1, 0, -78, 20);
        lg.addColorStop(0, rgba(c.accent, 0.85));
        lg.addColorStop(1, rgba(c.accent, 0));
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(0, -78, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba(c.accent, 0.85);
        ctx.beginPath();
        ctx.arc(0, -78, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (it.type === 'tower') {
        var hgt = 60 + it.seed * 90;
        ctx.fillStyle = c.prop;
        ctx.fillRect(-22, -hgt, 44, hgt);
        ctx.fillStyle = rgba(c.accent, 0.22);
        for (var wy = -hgt + 8; wy < -8; wy += 12) {
          for (var wx = -14; wx <= 8; wx += 12) {
            if (hash(it.seed * 31 + wy + wx) > 0.55) ctx.fillRect(wx, wy, 5, 4);
          }
        }
      } else if (it.type === 'board') {
        ctx.fillStyle = '#1d140f';
        ctx.fillRect(-2, -44, 4, 44);
        var bw = 52;
        var bh = 32;
        ctx.fillStyle = rgba(c.accent, 0.16);
        ctx.fillRect(-bw / 2, -78, bw, bh);
        ctx.strokeStyle = rgba(c.accent, 0.55);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-bw / 2, -78, bw, bh);
        ctx.fillStyle = rgba(c.accent, 0.75);
        ctx.fillRect(-bw / 2 + 6, -70, bw * (0.28 + it.seed * 0.4), 3);
        ctx.fillRect(-bw / 2 + 6, -61, bw * (0.2 + it.seed * 0.3), 2);
      } else {
        ctx.fillStyle = c.prop;
        ctx.beginPath();
        ctx.moveTo(0, -46);
        ctx.quadraticCurveTo(-26, -24, -12, 0);
        ctx.lineTo(12, 0);
        ctx.quadraticCurveTo(26, -24, 0, -46);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = rgba(c.accent, 0.3);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -4); ctx.lineTo(0, -40);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ---------------- 视觉：公路 ---------------- */
  function drawRoad() {
    var c = surf().colors;
    var left = [];
    var right = [];
    var d, p, hw, cx;
    for (var delta = -140; delta <= VIEW_AHEAD; delta += 10) {
      d = G.travelled + delta;
      p = proj(d);
      cx = curveAt(d);
      hw = ROAD_HALF * p.s;
      left.push({ x: cx - hw, y: p.y });
      right.push({ x: cx + hw, y: p.y });
    }

    // 路肩暗影
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.moveTo(left[0].x - 16, left[0].y);
    for (var i = 1; i < left.length; i++) ctx.lineTo(left[i].x - 16 * (i < 10 ? 1 : 0.7), left[i].y);
    ctx.lineTo(left[left.length - 1].x, left[left.length - 1].y);
    for (var j = left.length - 1; j >= 0; j--) ctx.lineTo(left[j].x, left[j].y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 路面
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (var k = 1; k < left.length; k++) ctx.lineTo(left[k].x, left[k].y);
    for (var m = right.length - 1; m >= 0; m--) ctx.lineTo(right[m].x, right[m].y);
    ctx.closePath();

    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, c.roadFar);
    g.addColorStop(0.42, c.road);
    g.addColorStop(1, c.roadNear);
    ctx.fillStyle = g;
    ctx.fill();

    // 中央柔光
    ctx.save();
    ctx.globalAlpha = 0.35;
    var lg = ctx.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.62, 'rgba(255,255,255,0.045)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(left[0].x + 80, left[0].y);
    for (var n = 1; n < left.length; n++) ctx.lineTo(left[n].x + ROAD_HALF * 0.62, left[n].y);
    for (var q = right.length - 1; q >= 0; q--) ctx.lineTo(right[q].x - ROAD_HALF * 0.62, right[q].y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 边缘霓虹
    ctx.save();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = c.glow;
    ctx.shadowColor = c.glow;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (var a = 1; a < left.length; a++) ctx.lineTo(left[a].x, left[a].y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(right[0].x, right[0].y);
    for (var b = 1; b < right.length; b++) ctx.lineTo(right[b].x, right[b].y);
    ctx.stroke();
    ctx.restore();

    drawRumble(-1);
    drawRumble(1);

    drawLaneDash(0, 0, 3.6, 0.55);
    drawLaneDash(-124, 0, 3.6, 0.4);
    drawLaneDash(124, 0, 3.6, 0.4);

    if (level().weather === 'rain') {
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = '#9fd8ff';
      ctx.beginPath();
      ctx.moveTo(left[0].x, left[0].y);
      for (var r1 = 1; r1 < left.length; r1++) ctx.lineTo(left[r1].x, left[r1].y);
      for (var r2 = right.length - 1; r2 >= 0; r2--) ctx.lineTo(right[r2].x, right[r2].y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawRumble(side) {
    var c = surf().colors;
    var chunk = 72;
    var w = 12;
    var start = Math.floor((G.travelled - 150) / chunk) * chunk;
    for (var d = start; d < G.travelled + VIEW_AHEAD; d += chunk) {
      var p1 = proj(d);
      var p2 = proj(d + chunk);
      if (p2.y < -40 || p1.y > H + 40) continue;
      var idx = Math.floor(d / chunk);
      ctx.fillStyle = idx % 2 === 0 ? c.stripe1 : c.stripe2;
      ctx.beginPath();
      ctx.moveTo(curveAt(d) + side * ROAD_HALF * p1.s, p1.y);
      ctx.lineTo(curveAt(d) + side * (ROAD_HALF - w) * p1.s, p1.y);
      ctx.lineTo(curveAt(d + chunk) + side * (ROAD_HALF - w) * p2.s, p2.y);
      ctx.lineTo(curveAt(d + chunk) + side * ROAD_HALF * p2.s, p2.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawLaneDash(off, extra, width, alpha) {
    var c = surf().colors;
    var chunk = 104;
    var on = 58;
    var start = Math.floor((G.travelled - 150) / chunk) * chunk;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = c.lane;
    for (var d = start; d < G.travelled + VIEW_AHEAD; d += chunk) {
      var p1 = proj(d);
      var p2 = proj(d + on);
      if (p2.y < -40 || p1.y > H + 40) continue;
      ctx.lineWidth = width * ((p1.s + p2.s) / 2);
      ctx.beginPath();
      ctx.moveTo(curveAt(d) + (off + extra) * p1.s, p1.y);
      ctx.lineTo(curveAt(d + on) + (off + extra) * p2.s, p2.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------------- 视觉：实体 ---------------- */
  function drawEntities() {
    var list = G.entities.slice().sort(function (a, b) { return a.sy - b.sy; });
    for (var i = 0; i < list.length; i++) drawEntity(list[i]);
  }

  function drawEntity(e) {
    if (e.dead) return;
    var ground = (e.kind === 'puddle' || e.kind === 'ice' || e.kind === 'snow' || e.kind === 'boost');
    if (ground && e.sy < 6) return;
    if (e.sy < -90 || e.sy > H + 90) return;
    var x = curveAt(e.d) + e.off * e.ss;
    var s = e.ss;
    var kind = e.kind;

    ctx.save();
    ctx.translate(x, e.sy);
    ctx.scale(s, s);

    // 地面投影
    if (kind !== 'coin' && kind !== 'boost' && kind !== 'puddle' && kind !== 'ice' && kind !== 'gate') {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, e.h * 0.32, e.w * 0.55, e.h * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (kind === 'coin') {
      var spin = Math.abs(Math.cos(G.clock * 3 + e.seed));
      var wob = 0.45 + spin * 0.55;
      ctx.save();
      ctx.scale(wob, 1);
      ctx.rotate(Math.sin(G.clock * 2 + e.seed) * 0.3);
      var cg = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
      cg.addColorStop(0, 'rgba(255,243,214,0.95)');
      cg.addColorStop(0.6, 'rgba(255,176,58,0.85)');
      cg.addColorStop(1, 'rgba(255,176,58,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffe9bd';
      ctx.beginPath();
      ctx.moveTo(0, -14); ctx.lineTo(9, 0); ctx.lineTo(0, 14); ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,176,58,0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    } else if (kind === 'nitro') {
      var ng = ctx.createLinearGradient(-16, -20, 16, 20);
      ng.addColorStop(0, '#a9fff0');
      ng.addColorStop(1, '#31b79a');
      ctx.fillStyle = ng;
      roundRectPath(-13, -21, 26, 42, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,255,247,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#0b2b24';
      ctx.font = 'bold 20px "SF Mono", Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', 0, 1);
      ctx.shadowColor = '#5fe0c0';
      ctx.shadowBlur = 18;
      ctx.fillRect(-13, -21, 26, 6);
      ctx.shadowBlur = 0;
    } else if (kind === 'heart') {
      ctx.fillStyle = '#ff8a92';
      ctx.shadowColor = '#ff6b74';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.bezierCurveTo(-20, -2, -12, -18, 0, -8);
      ctx.bezierCurveTo(12, -18, 20, -2, 0, 12);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
    } else if (kind === 'shield') {
      ctx.fillStyle = 'rgba(159,230,255,0.9)';
      ctx.shadowColor = '#9fe6ff';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      for (var si = 0; si < 6; si++) {
        var ang = si * Math.PI / 3 - Math.PI / 6;
        var px = Math.cos(ang) * 17;
        var py = Math.sin(ang) * 17;
        if (si === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(12,26,30,0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'boost') {
      var pulse = 0.5 + 0.5 * Math.sin(G.clock * 5 + e.seed);
      ctx.globalAlpha = 0.42 + pulse * 0.4;
      for (var bi = 0; bi < 3; bi++) {
        ctx.fillStyle = bi === 2 ? '#ffe7b0' : '#ffb03a';
        ctx.beginPath();
        ctx.moveTo(-34, 22 - bi * 16);
        ctx.lineTo(0, -6 - bi * 16);
        ctx.lineTo(34, 22 - bi * 16);
        ctx.lineTo(22, 22 - bi * 16);
        ctx.lineTo(0, 6 - bi * 16);
        ctx.lineTo(-22, 22 - bi * 16);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (kind === 'gate') {
      var gp = 0.5 + 0.5 * Math.sin(G.clock * 3 + e.seed);
      ctx.shadowColor = '#ffb03a';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#ffcf6a';
      ctx.fillRect(-e.w / 2 - 5, 30, 8, 62);
      ctx.fillRect(e.w / 2 - 3, 30, 8, 62);
      ctx.strokeStyle = 'rgba(255,208,120,' + (0.55 + gp * 0.35) + ')';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-e.w / 2, 32);
      ctx.quadraticCurveTo(0, -22, e.w / 2, 32);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,240,214,' + (0.5 + gp * 0.3) + ')';
      ctx.font = 'bold 13px "SF Mono", Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('★', 0, -2);
    } else if (kind === 'puddle') {
      ctx.fillStyle = 'rgba(22,40,54,0.62)';
      ctx.beginPath();
      ctx.ellipse(0, 0, e.w / 2, e.h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,220,255,0.34)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(190,236,255,0.24)';
      ctx.beginPath();
      ctx.ellipse(-e.w * 0.12, -e.h * 0.1, e.w * 0.26, e.h * 0.12, -0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'ice') {
      ctx.fillStyle = 'rgba(170,225,250,0.5)';
      ctx.beginPath();
      ctx.moveTo(-e.w / 2, 10);
      ctx.lineTo(-e.w * 0.24, -e.h / 2);
      ctx.lineTo(e.w * 0.18, -e.h * 0.36);
      ctx.lineTo(e.w / 2, 6);
      ctx.lineTo(e.w * 0.2, e.h / 2);
      ctx.lineTo(-e.w * 0.3, e.h * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(230,248,255,0.6)';
      ctx.lineWidth = 1.6;
      for (var ci = 0; ci < 4; ci++) {
        ctx.beginPath();
        var sx = -e.w / 2 + ci * e.w / 5 + 8;
        ctx.moveTo(sx, -e.h / 3);
        ctx.lineTo(sx + 12, e.h / 3);
        ctx.stroke();
      }
    } else if (kind === 'snow') {
      ctx.fillStyle = 'rgba(238,248,252,0.92)';
      ctx.beginPath();
      ctx.moveTo(-e.w / 2, 8);
      ctx.quadraticCurveTo(-e.w * 0.2, -e.h / 2, 0, -e.h * 0.36);
      ctx.quadraticCurveTo(e.w * 0.24, -e.h / 2, e.w / 2, 8);
      ctx.quadraticCurveTo(0, e.h * 0.34, -e.w / 2, 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(150,190,210,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, e.h * 0.16, e.w * 0.34, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'cone') {
      ctx.fillStyle = '#e06a2b';
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(17, 20);
      ctx.lineTo(-17, 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f3e7d3';
      ctx.fillRect(-10, 2, 20, 6);
      ctx.fillStyle = '#2a211a';
      ctx.fillRect(-19, 20, 38, 5);
    } else if (kind === 'barrel') {
      var bg = ctx.createLinearGradient(-22, 0, 22, 0);
      bg.addColorStop(0, '#7a2c18');
      bg.addColorStop(0.45, '#e0752f');
      bg.addColorStop(1, '#8a3418');
      ctx.fillStyle = bg;
      roundRectPath(-22, -26, 44, 52, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,235,200,0.55)';
      ctx.fillRect(-22, -12, 44, 7);
      ctx.fillRect(-22, 10, 44, 6);
      ctx.fillStyle = '#2a1510';
      ctx.beginPath();
      ctx.ellipse(0, -26, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'barrier') {
      ctx.fillStyle = '#2b1b12';
      ctx.fillRect(-e.w / 2, -8, e.w, 22);
      var bw = e.w / 8;
      for (var bj = 0; bj < 8; bj++) {
        ctx.fillStyle = bj % 2 === 0 ? '#ffcf6a' : '#3a1410';
        ctx.beginPath();
        ctx.moveTo(-e.w / 2 + bj * bw, -8);
        ctx.lineTo(-e.w / 2 + (bj + 1) * bw, -8);
        ctx.lineTo(-e.w / 2 + bj * bw, 14);
        ctx.lineTo(-e.w / 2 + (bj - 1) * bw, 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = G.clock % 1 < 0.5 ? '#ff6b74' : '#5a1f22';
      ctx.beginPath();
      ctx.arc(-e.w / 2 + 8, -16, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a1210';
      ctx.fillRect(-e.w / 2 + 8, 14, 6, 10);
      ctx.fillRect(e.w / 2 - 14, 14, 6, 10);
    } else if (kind === 'rock') {
      ctx.fillStyle = '#4a3526';
      ctx.beginPath();
      ctx.moveTo(-38, 12);
      ctx.lineTo(-26, -22);
      ctx.lineTo(-4, -32);
      ctx.lineTo(22, -22);
      ctx.lineTo(38, 4);
      ctx.lineTo(24, 26);
      ctx.lineTo(-16, 28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,220,180,0.18)';
      ctx.beginPath();
      ctx.moveTo(-26, -10); ctx.lineTo(-6, -26); ctx.lineTo(4, -10); ctx.closePath();
      ctx.fill();
    } else if (kind === 'truck') {
      // 车厢
      var tg = ctx.createLinearGradient(-58, 0, 58, 0);
      tg.addColorStop(0, '#3a2a20');
      tg.addColorStop(0.5, '#6b4d33');
      tg.addColorStop(1, '#2f2118');
      ctx.fillStyle = tg;
      roundRectPath(-56, -76, 112, 120, 8);
      ctx.fill();
      // 驾驶室
      ctx.fillStyle = '#2b2018';
      roundRectPath(-44, -76, 88, 34, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(120,200,230,0.4)';
      ctx.fillRect(-38, -70, 76, 16);
      // 车灯
      ctx.fillStyle = '#ffd48a';
      ctx.shadowColor = '#ffb03a';
      ctx.shadowBlur = 18;
      ctx.fillRect(-44, -78, 12, 5);
      ctx.fillRect(32, -78, 12, 5);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff6b74';
      ctx.fillRect(-46, 40, 16, 6);
      ctx.fillRect(30, 40, 16, 6);
      // 轮子
      ctx.fillStyle = '#120d0a';
      ctx.fillRect(-64, -40, 10, 30);
      ctx.fillRect(54, -40, 10, 30);
      ctx.fillRect(-64, 16, 10, 30);
      ctx.fillRect(54, 16, 10, 30);
    }

    ctx.restore();
  }

  /* ---------------- 视觉：车 ---------------- */
  function shade(hex, amt) {
    var h = hex.replace('#', '');
    var n = parseInt(h, 16);
    var r = clamp(((n >> 16) & 255) + amt, 0, 255);
    var g = clamp(((n >> 8) & 255) + amt, 0, 255);
    var b = clamp((n & 255) + amt, 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawCar(x, y, angle, c, opts) {
    opts = opts || {};
    var scale = opts.scale || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // 影子
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 32, 50, 0, 0, Math.PI * 2);
    ctx.fill();

    // 底盘霓虹
    var ug = ctx.createRadialGradient(0, 16, 4, 0, 16, 58);
    ug.addColorStop(0, rgba(c.accent, 0.45));
    ug.addColorStop(1, rgba(c.accent, 0));
    ctx.fillStyle = ug;
    ctx.beginPath();
    ctx.ellipse(0, 16, 52, 62, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(angle);

    if (opts.shield) {
      ctx.strokeStyle = 'rgba(159,230,255,0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 40, 62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(159,230,255,0.12)';
      ctx.fill();
    }

    // 轮胎
    ctx.fillStyle = '#15100d';
    roundRectPath(-33, -38, 11, 28, 4);
    ctx.fill();
    roundRectPath(22, -38, 11, 28, 4);
    ctx.fill();
    roundRectPath(-33, 18, 11, 30, 4);
    ctx.fill();
    roundRectPath(22, 18, 11, 30, 4);
    ctx.fill();

    // 尾焰
    if (opts.nitro) {
      var fl = 26 + Math.random() * 30;
      var fg = ctx.createLinearGradient(0, 46, 0, 46 + fl);
      fg.addColorStop(0, 'rgba(255,240,200,0.95)');
      fg.addColorStop(0.45, 'rgba(255,150,50,0.8)');
      fg.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-14, 46);
      ctx.lineTo(0, 46 + fl);
      ctx.lineTo(14, 46);
      ctx.closePath();
      ctx.fill();
    }

    // 车身
    var bodyG = ctx.createLinearGradient(-28, 0, 28, 0);
    bodyG.addColorStop(0, shade(c.color, -58));
    bodyG.addColorStop(0.42, c.color);
    bodyG.addColorStop(1, shade(c.color, -34));
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(-20, -52);
    ctx.quadraticCurveTo(-26, -44, -27, -24);
    ctx.lineTo(-29, 28);
    ctx.quadraticCurveTo(-29, 46, -19, 50);
    ctx.lineTo(19, 50);
    ctx.quadraticCurveTo(29, 46, 29, 28);
    ctx.lineTo(27, -24);
    ctx.quadraticCurveTo(26, -44, 20, -52);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba('#ffffff', 0.2);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 车顶座舱
    var glass = ctx.createLinearGradient(-16, -20, 16, 26);
    glass.addColorStop(0, 'rgba(24,32,40,0.95)');
    glass.addColorStop(0.5, 'rgba(58,80,92,0.9)');
    glass.addColorStop(1, 'rgba(14,18,22,0.95)');
    ctx.fillStyle = glass;
    roundRectPath(-15, -30, 30, 46, 9);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(-12, -24);
    ctx.lineTo(6, -24);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-12, -4);
    ctx.closePath();
    ctx.fill();

    // 中线条纹
    ctx.fillStyle = rgba(c.accent, 0.75);
    ctx.fillRect(-3, -50, 6, 16);
    ctx.fillRect(-3, 30, 6, 14);

    // 前灯
    ctx.shadowColor = '#ffe7b0';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#fff3d6';
    ctx.fillRect(-19, -50, 10, 4);
    ctx.fillRect(9, -50, 10, 4);
    ctx.shadowBlur = 0;

    // 尾灯
    ctx.fillStyle = '#ff6b74';
    ctx.shadowColor = '#ff6b74';
    ctx.shadowBlur = 12;
    ctx.fillRect(-22, 47, 12, 4);
    ctx.fillRect(10, 47, 12, 4);
    ctx.shadowBlur = 0;

    // 尾翼
    ctx.fillStyle = shade(c.color, -70);
    ctx.fillRect(-24, 42, 48, 5);
    ctx.fillRect(-20, 38, 4, 8);
    ctx.fillRect(16, 38, 4, 8);

    // 前灯光束
    var beam = ctx.createLinearGradient(0, -52, 0, -160);
    beam.addColorStop(0, 'rgba(255,236,190,0.22)');
    beam.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-22, -52);
    ctx.lineTo(-34, -150);
    ctx.lineTo(34, -150);
    ctx.lineTo(22, -52);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawChase() {
    if (level().weather !== 'champion' || G.mode === 'menu') return;

    // 后视镜：把追兵放进右上角的镜面里，避免被底部 HUD 挡住
    var mw = 236, mh = 78;
    var mx = W - mw - 44, my = 58;
    var warn = G.chaseWarn > 0;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 7, 6, 0.84)';
    roundRectPath(mx, my, mw, mh, 14);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = warn
      ? 'rgba(255,107,116,' + (0.55 + 0.4 * Math.sin(G.clock * 10)) + ')'
      : 'rgba(216,176,115,0.3)';
    roundRectPath(mx, my, mw, mh, 14);
    ctx.stroke();

    // 镜内车道与地平线
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(mx + 10, my + 30, mw - 20, 34);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mx + mw / 2, my + 30);
    ctx.lineTo(mx + mw / 2, my + 64);
    ctx.stroke();

    ctx.fillStyle = warn ? 'rgba(255,140,140,0.95)' : 'rgba(216,176,115,0.75)';
    ctx.font = '600 10px "SF Mono", Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('REAR · 追兵', mx + 14, my + 10);

    var cx = mx + mw / 2 + clamp((G.chaseX - W / 2) / ROAD_HALF, -1, 1) * 58;
    var cy = my + mh - 26;
    ctx.translate(cx, cy);
    ctx.scale(0.46, 0.46);

    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 34, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5b1f27';
    roundRectPath(-30, -34, 60, 64, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,140,150,0.85)';
    ctx.lineWidth = 2;
    roundRectPath(-30, -34, 60, 64, 10);
    ctx.stroke();
    ctx.shadowColor = '#ff6b74';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ff6b74';
    ctx.fillRect(-22, -32, 13, 6);
    ctx.fillRect(9, -32, 13, 6);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,220,190,0.2)';
    ctx.beginPath();
    ctx.moveTo(-16, -36);
    ctx.lineTo(-42, -120);
    ctx.lineTo(42, -120);
    ctx.lineTo(16, -36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (warn) {
      ctx.save();
      ctx.globalAlpha = clamp(G.chaseWarn, 0, 1) * 0.5;
      ctx.strokeStyle = '#ff6b74';
      ctx.lineWidth = 3;
      ctx.strokeRect(6, 6, W - 12, H - 12);
      ctx.restore();
    }
  }

  /* ---------------- 视觉：粒子与文字 ---------------- */
  function drawParticles() {
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      var a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.size * 0.6);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawFloats() {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < G.floats.length; i++) {
      var f = G.floats[i];
      var a = clamp(f.life / f.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = '600 16px "SF Mono", Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText(f.text, f.x + 1, f.y + 2);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------- 视觉：天气与速度 ---------------- */
  function drawWeather() {
    var w = level().weather;
    if (w === 'rain' || w === 'champion') {
      ctx.save();
      ctx.strokeStyle = 'rgba(190,230,255,0.3)';
      ctx.lineWidth = 1.2;
      for (var ri = 0; ri < 70; ri++) {
        var rx = hash(ri * 3.1) * W + Math.sin(G.clock * 0.6 + ri) * 6;
        var ry = (G.clock * 1050 + hash(ri * 7.7) * 900) % (H + 120) - 60;
        var len = 14 + hash(ri * 11.3) * 20;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + len);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (w === 'frost' || w === 'champion') {
      ctx.save();
      for (var fi = 0; fi < 60; fi++) {
        var fx = (hash(fi * 5.3) * W + Math.sin(G.clock * 0.8 + fi) * 22) % W;
        var fy = (G.clock * 46 + hash(fi * 9.1) * H) % H;
        ctx.globalAlpha = 0.22 + hash(fi * 3.7) * 0.3;
        ctx.fillStyle = '#eaf6fa';
        ctx.beginPath();
        ctx.arc(fx, fy, 1.4 + hash(fi * 2.3) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    if (w === 'wind' || w === 'champion') {
      ctx.save();
      var gust = Math.sin(G.time * 0.85) * 62 + Math.sin(G.time * 2.4) * 26;
      ctx.strokeStyle = 'rgba(255,214,160,0.22)';
      ctx.lineWidth = 1.4;
      for (var wi = 0; wi < 30; wi++) {
        var wx = (G.clock * (gust + 240) + hash(wi * 4.7) * W * 2) % (W + 300) - 150;
        var wy = 40 + hash(wi * 8.3) * (H - 80);
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + 46 + hash(wi) * 60, wy);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (w === 'rain' || w === 'frost' || w === 'champion') {
      var vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.24, W / 2, H / 2, H * 0.86);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, w === 'frost' ? 'rgba(150,210,235,0.22)' : 'rgba(0,0,0,0.34)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawSpeedFX() {
    var intensity = clamp((G.speed - 360) / 420, 0, 1);
    if (G.nitroTime > 0) intensity = 1;
    if (intensity <= 0.02) return;

    ctx.save();
    ctx.strokeStyle = G.nitroTime > 0 ? 'rgba(255,214,150,0.55)' : 'rgba(255,255,255,0.22)';
    for (var i = 0; i < 26; i++) {
      var x = hash(i * 3.9 + 1) * W;
      if (x > W * 0.34 && x < W * 0.66) x = x < W / 2 ? x - W * 0.18 : x + W * 0.18;
      var y = ((G.clock * 2400 + hash(i * 7.1) * H * 2) % (H + 220)) - 110;
      var len = 34 + intensity * 120;
      var drift = (x - W / 2) * 0.14;
      ctx.globalAlpha = 0.1 + intensity * 0.3;
      ctx.lineWidth = 1 + intensity * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + drift, y + len);
      ctx.stroke();
    }
    ctx.restore();

    if (G.nitroTime > 0) {
      var ng = ctx.createRadialGradient(W / 2, CAR_Y, 80, W / 2, CAR_Y, 520);
      ng.addColorStop(0, 'rgba(255,176,58,0.28)');
      ng.addColorStop(1, 'rgba(255,176,58,0)');
      ctx.fillStyle = ng;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawBanner() {
    if (!G.banner || G.mode === 'menu') return;
    var b = G.banner;
    var t = 1 - b.life / b.max;
    var alpha = b.life > b.max - 0.25 ? (b.max - b.life) / 0.25 : Math.min(1, b.life / 0.5);
    var pop = 1 + (1 - Math.min(1, t * 4)) * 0.18;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(W / 2, 132);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.font = '700 30px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(b.title, 2, 3);
    ctx.fillStyle = '#ffe7bd';
    ctx.fillText(b.title, 0, 0);

    if (b.sub) {
      ctx.font = '11px "SF Mono", Menlo, monospace';
      ctx.letterSpacing = '3px';
      ctx.fillStyle = 'rgba(216,176,115,0.9)';
      ctx.fillText(b.sub, 0, 26);
    }
    ctx.restore();
  }

  function drawOverlayFX() {
    // 撞车红闪
    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(255,90,70,' + clamp(G.flash, 0, 1) * 0.32 + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // 暗角
    var vg = ctx.createRadialGradient(W / 2, H * 0.56, H * 0.3, W / 2, H * 0.56, H * 0.9);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    drawBanner();

    if (G.mode === 'countdown') {
      var n = G.countdown > 0.65 ? Math.ceil(G.countdown - 0.65) : 0;
      var label = n > 0 ? String(n) : 'GO!';
      var t = G.countdown > 0.65 ? 1 - (G.countdown - 0.65 - (n - 1)) : (0.65 - G.countdown) / 0.65;
      var scale = 1 + (1 - Math.min(1, t)) * 0.25;
      ctx.save();
      ctx.translate(W / 2, H * 0.44);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 96px "SF Mono", Menlo, Consolas, monospace';
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillText(label, 4, 6);
      ctx.fillStyle = n > 0 ? '#ffe7bd' : '#7ef0d0';
      ctx.shadowColor = n > 0 ? '#ffb03a' : '#3ef0c0';
      ctx.shadowBlur = 38;
      ctx.fillText(label, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '12px "SF Mono", Menlo, monospace';
      ctx.fillStyle = 'rgba(216,176,115,0.85)';
      ctx.fillText('按 ← → 转向 · ↑ 加速 · SPACE 氮气', W / 2, H * 0.44 + 92);
      ctx.restore();
    }
  }

  function draw() {
    ctx.save();
    if (G.shake > 0) {
      ctx.translate(rand(-1, 1) * G.shake * 0.4, rand(-1, 1) * G.shake * 0.3);
    }
    drawTerrain();
    drawProps();
    drawRoad();
    if (G.mode !== 'menu') {
      drawEntities();
      drawChase();
    }
    drawCar(G.carX, CAR_Y, G.carAngle, car(), {
      nitro: G.nitroTime > 0,
      shield: G.shield > 0,
      drift: G.drifting,
      scale: 1
    });
    drawParticles();
    drawFloats();
    if (G.mode !== 'menu') drawWeather();
    drawSpeedFX();
    ctx.restore();
    drawOverlayFX();
  }
  function setupCanvas() {
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  app.Render = {
    render: draw,
    canvas: canvas,
    setupCanvas: setupCanvas
  };
})(window);

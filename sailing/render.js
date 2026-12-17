/* 碧海扬帆 · 画布与场景绘制 */
(function (global) {
    "use strict";

    var app = global.SAIL;
    var G = app.State.G;
    var H = app.State.H;
    var W = app.State.W;
    var deg2rad = app.Util.deg2rad;
    var T = app.TUNE;
    var driveNorm = app.State.driveNorm;
    var pointer = app.State.pointer;
    var save = app.State.save;
    var clamp = app.Util.clamp;
    var dist = app.Util.dist;

    var canvas = document.getElementById("game");
    var ctx = canvas && canvas.getContext("2d");
    var roseCanvas = document.getElementById("rose");
    var roseCtx = roseCanvas && roseCanvas.getContext("2d");
    var DPR = 1;
    var sea = null;
    var windLines = [];
    /* ---------------- 渲染 ---------------- */

    function makeSeaTile(size, seed, alpha) {
        var c = document.createElement("canvas");
        c.width = c.height = size;
        var g = c.getContext("2d");
        var rand = mulberry(seed);
        g.clearRect(0, 0, size, size);

        for (var i = 0; i < 90; i++) {
            var x = rand() * size;
            var y = rand() * size;
            var len = 6 + rand() * 22;
            var tilt = (rand() - 0.5) * 8;
            g.beginPath();
            g.strokeStyle = "rgba(214,190,146," + (alpha * (0.25 + rand() * 0.75)).toFixed(3) + ")";
            g.lineWidth = 0.6 + rand() * 1.4;
            g.moveTo(x, y);
            g.quadraticCurveTo(x + len * 0.5, y + tilt * 0.5, x + len, y + tilt);
            g.stroke();
        }
        return c;
    }

    function mulberry(a) {
        return function () {
            a |= 0; a = a + 0x6D2B79F5 | 0;
            var t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    function buildSea() {
        if (sea) return;
        sea = {
            tiles: [
                { img: makeSeaTile(512, 7, 0.16), size: 512, par: 0.35, drift: 0.22, pat: null },
                { img: makeSeaTile(384, 23, 0.12), size: 384, par: 0.62, drift: 0.42, pat: null },
                { img: makeSeaTile(256, 91, 0.10), size: 256, par: 0.9, drift: 0.7, pat: null }
            ]
        };
        for (var i = 0; i < sea.tiles.length; i++) {
            sea.tiles[i].pat = ctx.createPattern(sea.tiles[i].img, "repeat");
        }
    }

    function drawSea() {
        /* 深海底色：中间稍亮，四周压暗，像傍晚的金色海面 */
        var grd = ctx.createRadialGradient(W * 0.5, H * 0.42, 80, W * 0.5, H * 0.5, W * 0.78);
        grd.addColorStop(0, "#1e3733");
        grd.addColorStop(0.52, "#162a28");
        grd.addColorStop(1, "#0a1413");
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, W, H);

        var to = deg2rad((G.wind ? G.wind.fromDeg : 0) + 180);
        var driftX = Math.sin(to), driftY = -Math.cos(to);

        for (var i = 0; i < sea.tiles.length; i++) {
            var L = sea.tiles[i];
            if (!L.pat) continue;
            var ox = -G.cam.x * L.par + G.clock * driftX * L.drift * 10;
            var oy = -G.cam.y * L.par + G.clock * driftY * L.drift * 10;
            ctx.save();
            ctx.translate(ox % L.size, oy % L.size);
            ctx.fillStyle = L.pat;
            ctx.fillRect(-L.size, -L.size, W + L.size * 2, H + L.size * 2);
            ctx.restore();
        }

        /* 涌浪：几条缓慢横过的长波，给海面「呼吸感」 */
        ctx.save();
        ctx.lineWidth = 2;
        for (var k = 0; k < 7; k++) {
            var yy = ((k * 128 + G.clock * 12 + G.cam.y * 0.1) % (H + 200)) - 100;
            var amp = 10 + k * 2;
            ctx.beginPath();
            ctx.strokeStyle = "rgba(226,199,155," + (0.045 + k * 0.004) + ")";
            for (var x = -40; x <= W + 40; x += 24) {
                var y2 = yy + Math.sin(x * 0.012 + G.clock * 0.5 + k) * amp;
                if (x === -40) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
            }
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawWindShadows() {
        if (!G.level || !G.level.islands.length) return;
        var to = deg2rad(G.wind.fromDeg + 180);
        var tx = Math.sin(to), ty = -Math.cos(to);
        ctx.save();
        for (var i = 0; i < G.level.islands.length; i++) {
            var s = G.level.islands[i];
            var sx = s.x - G.cam.x, sy = s.y - G.cam.y;
            var len = s.r * 2.6;
            ctx.beginPath();
            var nx = -ty, ny = tx;
            ctx.moveTo(sx + nx * s.r * 0.9, sy + ny * s.r * 0.9);
            ctx.lineTo(sx + tx * len + nx * s.r * 1.7, sy + ty * len + ny * s.r * 1.7);
            ctx.lineTo(sx + tx * len - nx * s.r * 1.7, sy + ty * len - ny * s.r * 1.7);
            ctx.lineTo(sx - nx * s.r * 0.9, sy - ny * s.r * 0.9);
            var g = ctx.createLinearGradient(sx, sy, sx + tx * len, sy + ty * len);
            g.addColorStop(0, "rgba(8,14,12,0.34)");
            g.addColorStop(1, "rgba(8,14,12,0)");
            ctx.fillStyle = g;
            ctx.fill();
        }
        ctx.restore();
    }

    function islandShape(isl) {
        if (isl._pts) return isl._pts;
        var pts = [];
        var n = 20;
        var seed = isl.x * 0.13 + isl.y * 0.07;
        for (var i = 0; i < n; i++) {
            var a = i / n * Math.PI * 2;
            var jitter = Math.sin(i * 12.9898 + seed) * 43758.5453;
            jitter = (jitter - Math.floor(jitter)) * 0.34 - 0.17;
            var r = isl.r * (1 + jitter);
            pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
        }
        isl._pts = pts;
        return pts;
    }

    /* 用二次贝塞尔把海岸线顶点平滑连起来，避免出现生硬的多边形折角 */
    function pathIsland(pts, sx, sy, k) {
        var n = pts.length;
        var mid = function (i) {
            var a = pts[i % n], b = pts[(i + 1) % n];
            return {
                x: sx + (a.x + b.x) * 0.5 * k,
                y: sy + (a.y + b.y) * 0.5 * k
            };
        };
        var m0 = mid(0);
        ctx.beginPath();
        ctx.moveTo(m0.x, m0.y);
        for (var i = 1; i <= n; i++) {
            var p = pts[i % n];
            var m1 = mid(i);
            ctx.quadraticCurveTo(sx + p.x * k, sy + p.y * k, m1.x, m1.y);
        }
        ctx.closePath();
    }

    function drawIslands() {
        var list = G.level.islands || [];
        ctx.save();
        for (var i = 0; i < list.length; i++) {
            var isl = list[i];
            var sx = isl.x - G.cam.x, sy = isl.y - G.cam.y;
            if (sx < -isl.r * 2 || sx > W + isl.r * 2 || sy < -isl.r * 2 || sy > H + isl.r * 2) continue;
            var pts = islandShape(isl);

            /* 浅滩光晕 */
            pathIsland(pts, sx, sy, 1.16);
            ctx.fillStyle = "rgba(207,181,133,0.12)";
            ctx.fill();

            /* 环形浪：浅滩外圈的一道白边 */
            ctx.strokeStyle = "rgba(232,246,238,0.16)";
            ctx.lineWidth = 2;
            pathIsland(pts, sx, sy, 1.1);
            ctx.stroke();

            /* 沙岸 */
            pathIsland(pts, sx, sy, 1.06);
            ctx.fillStyle = "#c2a273";
            ctx.fill();

            /* 陆地 */
            pathIsland(pts, sx, sy, 1);
            var g = ctx.createRadialGradient(sx - isl.r * 0.3, sy - isl.r * 0.35, 8, sx, sy, isl.r * 1.05);
            g.addColorStop(0, "#6f5436");
            g.addColorStop(0.55, "#4f3d28");
            g.addColorStop(1, "#33261a");
            ctx.fillStyle = g;
            ctx.fill();
            ctx.strokeStyle = "rgba(20,14,10,0.55)";
            ctx.lineWidth = 2;
            ctx.stroke();

            /* 植被层：往中心收一圈的深色，让岛有高低差 */
            pathIsland(pts, sx, sy, 0.74);
            var veg = ctx.createRadialGradient(sx - isl.r * 0.2, sy - isl.r * 0.25, 4, sx, sy, isl.r * 0.8);
            veg.addColorStop(0, "rgba(76,96,60,0.5)");
            veg.addColorStop(1, "rgba(52,66,42,0.22)");
            ctx.fillStyle = veg;
            ctx.fill();

            /* 岛上的几丛草木 */
            var rand = mulberry(Math.floor(isl.x + isl.y));
            for (var d = 0; d < 9; d++) {
                var ang = rand() * Math.PI * 2;
                var rr = rand() * isl.r * 0.62;
                var bx = sx + Math.cos(ang) * rr;
                var by = sy + Math.sin(ang) * rr;
                ctx.beginPath();
                ctx.arc(bx, by, 5 + rand() * 11, 0, Math.PI * 2);
                ctx.fillStyle = "rgba(40,62,44," + (0.45 + rand() * 0.3).toFixed(2) + ")";
                ctx.fill();
            }
        }
        ctx.restore();
    }

    function drawReefs() {
        var list = G.level.reefs || [];
        ctx.save();
        for (var i = 0; i < list.length; i++) {
            var rf = list[i];
            var sx = rf.x - G.cam.x, sy = rf.y - G.cam.y;
            if (sx < -rf.r * 2 || sx > W + rf.r * 2 || sy < -rf.r * 2 || sy > H + rf.r * 2) continue;

            /* 礁石周围的碎浪：两圈，外圈更大更淡，随时间轻轻起伏 */
            var waveK = Math.sin(G.clock * 2 + i);
            ctx.beginPath();
            ctx.arc(sx, sy, rf.r + 16 + waveK * 5, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(226,212,184,0.10)";
            ctx.lineWidth = 4;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(sx, sy, rf.r + 8 + waveK * 3, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(238,246,240,0.24)";
            ctx.lineWidth = 2.5;
            ctx.stroke();

            var pts = [];
            var n = 11;
            var rand = mulberry(i * 37 + rf.x);
            for (var k = 0; k < n; k++) {
                var a = k / n * Math.PI * 2;
                pts.push({
                    x: sx + Math.cos(a) * rf.r * (0.72 + rand() * 0.4),
                    y: sy + Math.sin(a) * rf.r * (0.72 + rand() * 0.4)
                });
            }
            ctx.beginPath();
            for (var j = 0; j < pts.length; j++) {
                if (j === 0) ctx.moveTo(pts[j].x, pts[j].y); else ctx.lineTo(pts[j].x, pts[j].y);
            }
            ctx.closePath();
            var g2 = ctx.createRadialGradient(sx - 6, sy - 8, 4, sx, sy, rf.r);
            g2.addColorStop(0, "#6b6154");
            g2.addColorStop(1, "#2a2721");
            ctx.fillStyle = g2;
            ctx.fill();
            ctx.strokeStyle = "rgba(12,10,8,0.6)";
            ctx.lineWidth = 2;
            ctx.stroke();

            /* 岩石的亮面与裂纹，让它像块石头而不是一块色板 */
            ctx.beginPath();
            ctx.arc(sx - rf.r * 0.28, sy - rf.r * 0.3, rf.r * 0.32, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(176,160,138,0.16)";
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(sx - rf.r * 0.48, sy - rf.r * 0.06);
            ctx.lineTo(sx + rf.r * 0.08, sy + rf.r * 0.08);
            ctx.lineTo(sx + rf.r * 0.4, sy - rf.r * 0.32);
            ctx.strokeStyle = "rgba(16,14,12,0.42)";
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawGoal() {
        var lv = G.level;
        var sx = lv.goal.x - G.cam.x, sy = lv.goal.y - G.cam.y;
        var r = lv.goal.r;
        var pulse = 1 + Math.sin(G.clock * 2.4) * 0.06;

        ctx.save();
        var g = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, r * 2.1);
        g.addColorStop(0, "rgba(224,199,155,0.30)");
        g.addColorStop(0.5, "rgba(201,165,107,0.10)");
        g.addColorStop(1, "rgba(201,165,107,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 2.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sx, sy, r * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(240,220,180,0.85)";
        ctx.lineWidth = 3;
        ctx.stroke();

        /* 内侧的虚线，暗示「进圈即到」 */
        ctx.setLineDash([10, 12]);
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.62 * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(224,199,155,0.55)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);

        /* 浮标 */
        var bob = Math.sin(G.clock * 2.2) * 2;
        ctx.beginPath();
        ctx.arc(sx, sy + bob, 9, 0, Math.PI * 2);
        ctx.fillStyle = "#e0c79b";
        ctx.fill();
        ctx.strokeStyle = "#8a6a3c";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sx, sy + bob - 8);
        ctx.lineTo(sx, sy + bob - 30);
        ctx.strokeStyle = "#e0c79b";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sx, sy + bob - 30);
        ctx.lineTo(sx + 18, sy + bob - 24);
        ctx.lineTo(sx, sy + bob - 17);
        ctx.closePath();
        ctx.fillStyle = "rgba(224,199,155,0.85)";
        ctx.fill();
        ctx.restore();
    }

    function drawDots() {
        for (var i = 0; i < G.particles.length; i++) {
            var p = G.particles[i];
            var sx = p.x - G.cam.x, sy = p.y - G.cam.y;
            if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
            var lifeK = p.life / p.max;
            ctx.globalAlpha = Math.min(1, lifeK * 1.2);
            ctx.fillStyle = p.c;
            ctx.beginPath();
            ctx.arc(sx, sy, p.r * (p.k === "foam" ? 1 : lifeK), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    function drawWindLines() {
        var lines = windLines;

        /* 生成 / 回收风痕：屏幕范围内随机撒 */
        var target = 34 + Math.round(Math.min(26, G.wind.speed * 1.2));
        while (lines.length < target) {
            lines.push({
                x: G.cam.x + Math.random() * W - 300,
                y: G.cam.y + Math.random() * H - 300,
                len: 20 + Math.random() * 40,
                a: 0.10 + Math.random() * 0.22,
                sp: 0.7 + Math.random() * 0.6
            });
        }

        var to = deg2rad(G.wind.fromDeg + 180);
        var tx = Math.sin(to), ty = -Math.cos(to);
        var spd = G.wind.speed * 5.5;
        var dt = G.dt || 0.016;

        ctx.save();
        ctx.lineCap = "round";
        for (var i = 0; i < lines.length; i++) {
            var L = lines[i];
            L.x += tx * spd * L.sp * dt;
            L.y += ty * spd * L.sp * dt;

            /* 离开相机范围就从上风侧重生 */
            var sx = L.x - G.cam.x, sy = L.y - G.cam.y;
            if (sx < -320 || sx > W + 320 || sy < -320 || sy > H + 320) {
                L.x = G.cam.x + Math.random() * W - tx * 260;
                L.y = G.cam.y + Math.random() * H - ty * 260;
                continue;
            }
            ctx.beginPath();
            ctx.strokeStyle = "rgba(224,199,155," + L.a + ")";
            ctx.lineWidth = 1.1;
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + tx * L.len, sy + ty * L.len);
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawAssist(sx, sy, heading, boomDeg) {
        /* 船边的「帆角度盘」：把抽象的帆效百分比变成看得见的扇区。
         *   - 淡弧：帆杆能摆到的全部范围（船尾方向左右各 85°）
         *   - 金弧：最佳帆角 ±trimBand，帆杆停在里面就是吃满风
         *   - 虚线 + 小点：当前帆杆指向
         *   - 拖动时在端点显示角度读数
         */
        if (!G.ship) return;
        var best = G.assistBest;
        var hullAng = heading - Math.PI / 2;
        var maxR = deg2rad(T.sailMax);
        var mastX = 4;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(hullAng);

        ctx.beginPath();
        ctx.arc(mastX, 0, 84, Math.PI - maxR, Math.PI + maxR);
        ctx.strokeStyle = "rgba(224,199,155,0.15)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        if (best) {
            var bandR = deg2rad(T.trimBand);
            var bMid = Math.PI - deg2rad(best.boom);
            var good = G.assistState && driveNorm(G.assistState) > 0.86;
            ctx.beginPath();
            ctx.arc(mastX, 0, 84, bMid - bandR, bMid + bandR);
            ctx.strokeStyle = good
                ? "rgba(255,232,168," + (0.85 + Math.sin(G.clock * 5) * 0.15).toFixed(2) + ")"
                : "rgba(255,226,150,0.62)";
            ctx.lineWidth = good ? 5 : 3.5;
            ctx.lineCap = "round";
            ctx.stroke();

            /* 磁吸成功时金弧向外扩散一圈 */
            if (G.snapPulse > 0) {
                ctx.beginPath();
                ctx.arc(mastX, 0, 84 + (1 - G.snapPulse) * 18, bMid - bandR, bMid + bandR);
                ctx.strokeStyle = "rgba(255,236,190," + (G.snapPulse * 0.5).toFixed(2) + ")";
                ctx.lineWidth = 6;
                ctx.stroke();
            }
        }
        ctx.restore();

        /* 当前帆杆的延长虚线 */
        var ang = hullAng + Math.PI - deg2rad(boomDeg);
        var tipR = 92;
        var tipX = sx + Math.cos(ang) * tipR;
        var tipY = sy + Math.sin(ang) * tipR;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(ang) * 30, sy + Math.sin(ang) * 30);
        ctx.lineTo(tipX, tipY);
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = "rgba(255,226,170,0.45)";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(tipX, tipY, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,226,170,0.85)";
        ctx.fill();

        /* 拖拽时显示角度，边拖边知道自己摆到多少度 */
        if (pointer.dragging) {
            var label = Math.round(Math.abs(boomDeg)) + "°";
            ctx.font = "600 12px 'SF Mono', Menlo, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            var tw = ctx.measureText(label).width + 14;
            var bx = clamp(tipX, 24, W - 24);
            var by = clamp(tipY, 24, H - 24);
            ctx.fillStyle = "rgba(12,22,20,0.82)";
            if (ctx.roundRect) {
                ctx.beginPath();
                ctx.roundRect(bx - tw / 2, by - 11, tw, 22, 7);
                ctx.fill();
            } else {
                ctx.fillRect(bx - tw / 2, by - 11, tw, 22);
            }
            ctx.fillStyle = "#fff4df";
            ctx.fillText(label, bx, by + 0.5);
        }
        ctx.restore();
    }

    /* 船按 1.55 倍绘制：物理世界不变，只是让船在画面上更大、帆看得清 */
    var SHIP_SCALE = 1.55;

    function drawBoat(s, isRival) {
        var sx = s.x - G.cam.x, sy = s.y - G.cam.y;
        if (sx < -120 || sx > W + 120 || sy < -120 || sy > H + 120) return;

        var spd = s.speed || 0;
        var speedK = clamp(spd / 9, 0, 1);

        /* 船影 + 尾流：先在未缩放的船坐标里画，避免和船体一起被放大 */
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(s.heading - Math.PI / 2);

        ctx.beginPath();
        ctx.ellipse(0, 4, 44, 16, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(6,20,18,0.32)";
        ctx.fill();

        if (spd > 1.2) {
            var wakeLen = 26 + speedK * 46;
            ctx.beginPath();
            ctx.moveTo(-30, -7);
            ctx.lineTo(-30 - wakeLen, -9 - wakeLen * 0.36);
            ctx.moveTo(-30, 7);
            ctx.lineTo(-30 - wakeLen, 9 + wakeLen * 0.36);
            ctx.strokeStyle = "rgba(226,242,234," + (0.10 + speedK * 0.2).toFixed(3) + ")";
            ctx.lineWidth = 2.2;
            ctx.stroke();
        }
        ctx.restore();

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(s.heading - Math.PI / 2);

        /* 横倾：船身稍微倾斜一点（俯视图里表现为整体旋转 + 帆偏移） */
        var heelRoll = deg2rad(s.heel) * 0.16 * (s.heelDir || 1);
        ctx.rotate(heelRoll);
        ctx.scale(SHIP_SCALE, SHIP_SCALE);

        var hullGrad = ctx.createLinearGradient(-26, -10, 26, 10);
        if (isRival) {
            hullGrad.addColorStop(0, "#3c5a52");
            hullGrad.addColorStop(1, "#22332f");
        } else {
            hullGrad.addColorStop(0, "#d8c3a5");
            hullGrad.addColorStop(0.55, "#bfa27c");
            hullGrad.addColorStop(1, "#8a6a48");
        }
        ctx.beginPath();
        ctx.moveTo(27, 0);
        ctx.quadraticCurveTo(12, -10, -12, -8.5);
        ctx.lineTo(-24, -6.5);
        ctx.quadraticCurveTo(-27, 0, -24, 6.5);
        ctx.lineTo(-12, 8.5);
        ctx.quadraticCurveTo(12, 10, 27, 0);
        ctx.closePath();
        ctx.fillStyle = hullGrad;
        ctx.fill();
        ctx.strokeStyle = isRival ? "rgba(10,18,16,0.8)" : "rgba(58,36,20,0.85)";
        ctx.lineWidth = 2.2;
        ctx.stroke();

        /* 甲板木纹：三条横板，给船体一点厚度 */
        ctx.strokeStyle = isRival ? "rgba(20,34,30,0.4)" : "rgba(110,78,48,0.32)";
        ctx.lineWidth = 1;
        for (var board = -1; board <= 1; board++) {
            if (board === 0) continue;
            ctx.beginPath();
            ctx.moveTo(-16, board * 4.4);
            ctx.lineTo(18, board * 3.2);
            ctx.stroke();
        }

        /* 船首浪：速度越快，船头两侧荡开的水花越明显 */
        if (spd > 2) {
            var sprayA = (0.16 + speedK * 0.3).toFixed(3);
            ctx.strokeStyle = "rgba(244,252,247," + sprayA + ")";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(23, -5);
            ctx.quadraticCurveTo(28, -8, 31 + speedK * 5, -11 - speedK * 5);
            ctx.moveTo(23, 5);
            ctx.quadraticCurveTo(28, 8, 31 + speedK * 5, 11 + speedK * 5);
            ctx.stroke();
        }

        /* 甲板中线与座位 */
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(-19, 0);
        ctx.strokeStyle = "rgba(60,40,22,0.35)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        /* 帆：帆杆从桅杆向船尾摆，boom 为正表示摆向右舷 */
        var boomRad = deg2rad(s.boom);
        var mx = 4, my = 0;
        var sailLen = 42;
        var ex = mx - Math.cos(boomRad) * sailLen;
        var ey = my + Math.sin(boomRad) * sailLen;

        var bulge = 0;
        if (G.assistState && !isRival) {
            bulge = driveNorm(G.assistState);
        } else {
            bulge = 0.6;
        }
        var luff = (!isRival && G.assistState && G.assistState.luffing) ? Math.sin(G.clock * 34) * 3 : 0;
        var windSide = (!isRival && G.assistState && G.assistState.toSide) || 1;
        /* 帆弦方向是 (-cos, +sin)，它的法线是 (sin, cos)，别再用朝船首时的旧公式 */
        var perpX = Math.sin(boomRad) * windSide;
        var perpY = Math.cos(boomRad) * windSide;
        var cx = mx + (ex - mx) * 0.5 + perpX * (15 * bulge + luff);
        var cy = my + (ey - my) * 0.5 + perpY * (15 * bulge + luff);

        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.lineTo(mx, my);
        var sg = ctx.createLinearGradient(mx, my, ex, ey);
        if (isRival) {
            sg.addColorStop(0, "#c3e0d4");
            sg.addColorStop(1, "#7fa99a");
        } else {
            sg.addColorStop(0, "#fffaf0");
            sg.addColorStop(1, "#ecd6ae");
        }
        ctx.fillStyle = sg;
        ctx.fill();
        ctx.strokeStyle = "rgba(120,92,58,0.72)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        /* 帆骨：三条沿帆面斜拉的线，让帆看起来是有骨架的布 */
        ctx.strokeStyle = isRival ? "rgba(60,90,82,0.32)" : "rgba(158,124,78,0.3)";
        ctx.lineWidth = 0.9;
        for (var rib = 1; rib <= 3; rib++) {
            var rk = rib / 4;
            var rx = mx + (ex - mx) * rk + perpX * 15 * bulge * 0.8 * rk;
            var ry = my + (ey - my) * rk + perpY * 15 * bulge * 0.8 * rk;
            ctx.beginPath();
            ctx.moveTo(mx, my);
            ctx.lineTo(rx, ry);
            ctx.stroke();
        }

        /* 帆杆 */
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(ex, ey);
        ctx.strokeStyle = "rgba(90,64,40,0.9)";
        ctx.lineWidth = 2;
        ctx.stroke();

        /* 桅杆：小圆 + 一圈亮边，方便一眼找到转帆的支点 */
        ctx.beginPath();
        ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = "#5d4227";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(mx, my, 1.4, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,238,206,0.7)";
        ctx.fill();

        /* 完美配帆的金色光晕 */
        if (!isRival && G.trimTime > 2) {
            ctx.beginPath();
            ctx.arc(mx + (ex - mx) * 0.5, my + (ey - my) * 0.5, 14, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(255,226,150," + (0.35 + Math.sin(G.clock * 8) * 0.15) + ")";
            ctx.lineWidth = 1.6;
            ctx.stroke();
        }

        /* 船员：沿中线前后移动 —— 往前站压低船头，往后坐压住横倾 */
        var px = 2 + (s.crew || 0) * 13;
        ctx.beginPath();
        ctx.ellipse(px, 0, 5.2, 3.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = isRival ? "#a8c9bd" : "#e9cf9f";
        ctx.fill();
        ctx.strokeStyle = isRival ? "rgba(30,54,46,0.6)" : "rgba(96,64,34,0.65)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, 0, 2.1, 0, Math.PI * 2);
        ctx.fillStyle = isRival ? "#39544c" : "#8a5f38";
        ctx.fill();

        ctx.restore();

        if (!isRival && save.assist) drawAssist(sx, sy, s.heading, s.boom);
    }

    function drawGoalPointer() {
        var lv = G.level;
        var sx = lv.goal.x - G.cam.x, sy = lv.goal.y - G.cam.y;
        if (sx > 40 && sx < W - 40 && sy > 40 && sy < H - 40) return;

        var cx = W / 2, cy = H / 2;
        var ang = Math.atan2(sy - cy, sx - cx);
        var pad = 92;
        /* 沿方向推到屏幕边缘内侧 */
        var halfW = W / 2 - pad, halfH = H / 2 - pad;
        var t = Math.min(halfW / Math.abs(Math.cos(ang)), halfH / Math.abs(Math.sin(ang)));
        var px = cx + Math.cos(ang) * t;
        var py = cy + Math.sin(ang) * t;

        /* 让指示器躲开三块 HUD：顶部提示条、右侧仪表、左下角门禁徽标 */
        if (py < 84) py = 84;
        if (px > W - 205 && py < H - 210) px = W - 205;
        if (px < 210 && py > H - 150) py = H - 150;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-8, -9);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-8, 9);
        ctx.closePath();
        ctx.fillStyle = "rgba(224,199,155,0.9)";
        ctx.fill();
        ctx.restore();

        var s = G.ship;
        var d = Math.round(dist(s.x, s.y, lv.goal.x, lv.goal.y));
        ctx.save();
        ctx.font = "600 13px 'SF Mono', Menlo, monospace";
        ctx.fillStyle = "rgba(240,228,206,0.85)";
        ctx.textAlign = "center";
        ctx.fillText(d + "", px, py + 30);
        ctx.restore();
    }

    function render() {
        var shakeX = 0, shakeY = 0;
        if (G.shake > 0.2) {
            shakeX = (Math.random() - 0.5) * G.shake;
            shakeY = (Math.random() - 0.5) * G.shake;
        }

        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        if (G.level) {
            ctx.save();
            ctx.translate(shakeX, shakeY);
            drawSea();
            drawWindShadows();
            drawIslands();
            drawReefs();
            drawGoal();
            drawDots();
            drawWindLines();
            if (G.rival) drawBoat(G.rival, true);
            if (G.ship) drawBoat(G.ship, false);
            if (G.ship) drawGoalPointer();
            ctx.restore();

            /* 阵风时的整体暖色压光 */
            if (G.wind && G.wind.gustFactor > 1.05) {
                var k = Math.min(1, (G.wind.gustFactor - 1) / 0.6);
                ctx.fillStyle = "rgba(255,214,160," + (0.035 + k * 0.05) + ")";
                ctx.fillRect(0, 0, W, H);
            }
        } else {
            ctx.fillStyle = "#0e1a18";
            ctx.fillRect(0, 0, W, H);
        }

        /* 边框暗角 */
        var vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
        vg.addColorStop(0, "rgba(0,0,0,0)");
        vg.addColorStop(1, "rgba(0,0,0,0.45)");
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);
    }

    /* ---------------- 风玫瑰 ---------------- */

    function drawRose() {
        if (!roseCtx) return;
        var size = 116, dpr = 2;
        if (roseCanvas.width !== size * dpr) {
            roseCanvas.width = size * dpr;
            roseCanvas.height = size * dpr;
        }
        roseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        roseCtx.clearRect(0, 0, size, size);

        var cx = size / 2, cy = size / 2, R = 44;
        roseCtx.beginPath();
        roseCtx.arc(cx, cy, R, 0, Math.PI * 2);
        roseCtx.fillStyle = "rgba(18,30,28,0.55)";
        roseCtx.fill();
        roseCtx.strokeStyle = "rgba(201,165,107,0.45)";
        roseCtx.lineWidth = 1.2;
        roseCtx.stroke();

        /* 四个方位刻度 */
        roseCtx.font = "600 9px 'SF Mono', Menlo, monospace";
        roseCtx.fillStyle = "rgba(240,228,206,0.55)";
        roseCtx.textAlign = "center";
        roseCtx.fillText("N", cx, cy - R + 10);
        roseCtx.fillText("S", cx, cy + R - 2);
        roseCtx.fillText("E", cx + R - 6, cy + 3);
        roseCtx.fillText("W", cx - R + 6, cy + 3);

        var from = G.wind ? G.wind.fromDeg : 0;
        var a = deg2rad(from - 90);   // 屏幕角度：0° 方位 = 正上

        /* 风的来向：从外圈指向中心 */
        var tipX = cx + Math.cos(a) * 26;
        var tipY = cy + Math.sin(a) * 26;
        var baseX = cx + Math.cos(a) * (R - 6);
        var baseY = cy + Math.sin(a) * (R - 6);

        roseCtx.beginPath();
        roseCtx.moveTo(tipX, tipY);
        roseCtx.lineTo(baseX + Math.cos(a + 2.4) * 9, baseY + Math.sin(a + 2.4) * 9);
        roseCtx.lineTo(baseX + Math.cos(a - 2.4) * 9, baseY + Math.sin(a - 2.4) * 9);
        roseCtx.closePath();
        roseCtx.fillStyle = G.wind && G.wind.gustFactor > 1.05 ? "#ffb677" : "rgba(224,199,155,0.95)";
        roseCtx.fill();

        /* 船首朝向的小三角（相对世界） */
        if (G.ship) {
            var b = G.ship.heading;
            var bx = cx + Math.sin(b) * 14;
            var by = cy - Math.cos(b) * 14;
            roseCtx.beginPath();
            roseCtx.arc(bx, by, 3.4, 0, Math.PI * 2);
            roseCtx.fillStyle = "rgba(148,196,178,0.95)";
            roseCtx.fill();
        }
    }
    function setupCanvas() {
        DPR = Math.min(T.maxDpr, window.devicePixelRatio || 1);
        canvas.width = Math.round(W * DPR);
        canvas.height = Math.round(H * DPR);
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.imageSmoothingEnabled = true;
        drawRose();
    }

    app.Render = {
        setupCanvas: setupCanvas,
        render: render,
        drawRose: drawRose,
        buildSea: buildSea,
        canvas: canvas
    };
})(window);

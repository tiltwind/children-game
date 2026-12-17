/* 星球吞噬 · 画布与场景绘制 */
(function (global) {
    "use strict";

    var app = global.PLANET;
    var H = app.State.H;
    var W = app.State.W;
    var State = app.State;
    var TAU = app.State.TAU;
    var cam = app.State.cam;
    var rgba = app.Util.rgba;
    var T = app.TUNE;
    var factionColor = app.State.factionColor;
    var nodeCapOf = app.State.nodeCapOf;
    var nodeRadius = app.State.nodeRadius;
    var save = app.State.save;
    var hexToRgb = app.Util.hexToRgb;
    var mix = app.Util.mix;
    var MATH = app.MATH;
    var getPlayer = app.State.getPlayer;
    var input = app.State.input;
    var BLACK = app.Util.BLACK;
    var WHITE = app.Util.WHITE;
    var clamp = app.Util.clamp;
    var dist = app.Util.dist;

    var canvas = document.getElementById("game");
    var ctx = canvas.getContext("2d");
    var dpr = 1;
    function resizeCanvas() {
        dpr = Math.min(global.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    /* ================= 渲染 ================= */

    function render(t) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#1c1410");
        bg.addColorStop(0.55, "#130e0a");
        bg.addColorStop(1, "#0b0806");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        if (!State.world) return;

        var sx = 0, sy = 0;
        if (State.shake > 0.01) {
            sx = (Math.random() - 0.5) * State.shake * 16;
            sy = (Math.random() - 0.5) * State.shake * 16;
        }

        ctx.save();
        ctx.translate(W / 2 + sx, H / 2 + sy);
        ctx.scale(cam.z, cam.z);
        ctx.translate(-cam.x, -cam.y);

        drawNebula(t);
        drawStars(t);
        drawWorldBounds();
        drawBoundary();
        /* 气泡先画：星核的驻军与算式永远压在最上层，才读得清 */
        drawBubbles(t);
        drawLinks(t);
        drawNodes(t);
        drawPlanets(t);
        drawFleets(t);
        drawEffects();

        ctx.restore();

        drawEdgeHints();
    }

    function visible(x, y, pad) {
        var hw = W / (2 * cam.z) + (pad || 0);
        var hh = H / (2 * cam.z) + (pad || 0);
        return Math.abs(x - cam.x) < hw && Math.abs(y - cam.y) < hh;
    }

    function drawStars(t) {
        var s = State.world.stars;
        for (var i = 0; i < s.length; i++) {
            var st = s[i];
            if (!visible(st.x, st.y, 20)) continue;
            var a = st.a * (0.7 + 0.3 * Math.sin(t * 1.4 + st.tw));
            ctx.fillStyle = "rgba(242,235,226," + a.toFixed(3) + ")";
            ctx.fillRect(st.x, st.y, st.r, st.r);
        }
    }

    function drawNebula(t) {
        var n = State.world.nebulas;
        for (var i = 0; i < n.length; i++) {
            var b = n[i];
            if (!visible(b.x, b.y, b.r)) continue;
            var alpha = 0.13 + 0.05 * Math.sin(t * 0.3 + b.phase);
            var g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
            g.addColorStop(0, rgba(b.rgb, alpha));
            g.addColorStop(0.55, rgba(b.rgb, alpha * 0.45));
            g.addColorStop(1, rgba(b.rgb, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, TAU);
            ctx.fill();
        }
    }

    /* 星域边缘：淡淡一圈虚线，告诉玩家「跑不出去了」 */
    function drawWorldBounds() {
        ctx.save();
        ctx.setLineDash([10, 16]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(201,165,107,0.16)";
        ctx.strokeRect(2, 2, T.worldW - 4, T.worldH - 4);
        ctx.restore();
    }

    function drawBoundary() {
        var b = State.world.boundary;
        if (!b) return;
        var hw = W / (2 * cam.z) + 60;
        var hh = H / (2 * cam.z) + 60;
        ctx.save();
        ctx.beginPath();
        ctx.rect(cam.x - hw, cam.y - hh, hw * 2, hh * 2);
        ctx.arc(b.x, b.y, b.r, 0, TAU, true);
        ctx.fillStyle = "rgba(120,34,18,0.30)";
        ctx.fill("evenodd");

        var pulse = 0.5 + 0.5 * Math.sin(State.world.time * 2);
        ctx.setLineDash([14, 12]);
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(255,120,80," + (0.35 + pulse * 0.3).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
    }

    /* ---------------- 星核与航道 ---------------- */

    function drawLinks(t) {
        var ns = State.world.nodes;
        for (var i = 0; i < ns.length; i++) {
            var a = ns[i];
            for (var k = 0; k < a.links.length; k++) {
                var bid = a.links[k];
                if (bid < a.id) continue;      /* 每条航道只画一次 */
                var b = ns[bid];
                var hot = State.world.selected === a.id || State.world.selected === b.id;
                ctx.save();
                ctx.setLineDash([7, 9]);
                ctx.lineDashOffset = hot ? -t * 26 : 0;
                ctx.lineWidth = hot ? 2.4 : 1.4;
                ctx.strokeStyle = hot ? "rgba(255,210,122,0.6)" : "rgba(255,236,205,0.2)";
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
                ctx.restore();
            }
        }
    }

    function drawNodes(t) {
        State.world.nodes.forEach(function (n) {
            var r = nodeRadius(n.level);
            if (!visible(n.x, n.y, r * 3)) return;
            var col = factionColor(n.owner);
            var rgb = hexToRgb(col);
            var white = { r: 255, g: 255, b: 255 };
            var dark = { r: 26, g: 18, b: 12 };
            var isSel = State.world.selected === n.id;
            var pulse = n.pulse || 0;

            ctx.save();
            ctx.translate(n.x, n.y);

            /* 外圈：归属色光晕，等级越高越亮 */
            var glow = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * (2.1 + pulse * 1.6));
            glow.addColorStop(0, rgba(rgb, 0.26 + pulse * 0.3));
            glow.addColorStop(1, rgba(rgb, 0));
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(0, 0, r * (2.1 + pulse * 1.6), 0, TAU);
            ctx.fill();

            /* 星核本体 */
            var body = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.15, 0, 0, r);
            body.addColorStop(0, mix(rgb, white, 0.55));
            body.addColorStop(0.65, col);
            body.addColorStop(1, mix(rgb, dark, 0.55));
            ctx.fillStyle = body;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, TAU);
            ctx.fill();

            /* 等级刻度：外圈几段弧 = 几级 */
            ctx.lineWidth = 3;
            ctx.strokeStyle = rgba(rgb, 0.85);
            for (var lv = 0; lv < n.level; lv++) {
                var a0 = -Math.PI / 2 + lv * (TAU / 3) + t * 0.35;
                ctx.beginPath();
                ctx.arc(0, 0, r + 8, a0, a0 + TAU / 3 - 0.35);
                ctx.stroke();
            }

            /* 选中：金色虚线圈 */
            if (isSel) {
                ctx.setLineDash([6, 7]);
                ctx.lineDashOffset = -t * 30;
                ctx.lineWidth = 2;
                ctx.strokeStyle = "rgba(255,210,122,0.9)";
                ctx.beginPath();
                ctx.arc(0, 0, r + 15, 0, TAU);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            /* 本体压制进度 */
            if (n.capT > 0) {
                ctx.lineWidth = 4;
                ctx.strokeStyle = "rgba(255,255,255,0.92)";
                ctx.beginPath();
                ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, n.capT));
                ctx.stroke();
            }
            ctx.restore();

            /* 驻军数字 + 产能（字号按小学生可读性放大） */
            ctx.save();
            ctx.textAlign = "center";
            var g = Math.floor(n.garrison);
            ctx.font = "800 19px system-ui, sans-serif";
            ctx.fillStyle = "rgba(18,12,8,0.75)";
            ctx.fillText(g, n.x + 1, n.y + 6);
            ctx.fillStyle = "#fff6e6";
            ctx.fillText(g, n.x, n.y + 5);

            if (n.owner >= 0) {
                var cap = nodeCapOf(n);
                /* 深色底板：数字压在气泡上也读得清 */
                ctx.fillStyle = "rgba(16,11,8,0.46)";
                ctx.fillRect(n.x - r - 12, n.y + r + 17, r * 2 + 24, save.math ? 41 : 23);
                ctx.font = "600 10.5px system-ui, sans-serif";
                ctx.fillStyle = "rgba(255,240,220,0.62)";
                ctx.fillText("Lv" + n.level + " · 每秒 " + T.nodeRate[n.level].toFixed(1), n.x, n.y + r + 29);

                /* 上限条切成 10 格：一格就是上限的十分之一，剩下几格一眼数得出来 */
                var segs = MATH.capSegments;
                var bw = r * 2.0, gapPx = 2;
                var cw = (bw - gapPx * (segs - 1)) / segs;
                var filled = clamp(n.garrison / cap, 0, 1) * segs;
                for (var si = 0; si < segs; si++) {
                    var bx = n.x - bw / 2 + si * (cw + gapPx);
                    ctx.fillStyle = "rgba(255,240,220,0.16)";
                    ctx.fillRect(bx, n.y + r + 36, cw, 5);
                    var part = clamp(filled - si, 0, 1);
                    if (part > 0) {
                        ctx.fillStyle = rgba(rgb, 0.92);
                        ctx.fillRect(bx, n.y + r + 36, cw * part, 5);
                    }
                }

                /* 数学层：还差多少才满（减法），满了一句话收尾 */
                if (save.math) {
                    var left = Math.max(0, cap - n.garrison);
                    ctx.font = "700 10.5px system-ui, sans-serif";
                    ctx.fillStyle = left <= 0 ? "rgba(255,226,160,0.95)" : "rgba(255,240,220,0.6)";
                    ctx.fillText(left <= 0 ? "满了 " + cap : "还差 " + Math.ceil(left) + " 到 " + cap,
                        n.x, n.y + r + 53);
                }
            } else {
                ctx.font = "600 10.5px system-ui, sans-serif";
                ctx.fillStyle = "rgba(255,240,220,0.42)";
                ctx.fillText("无主 · 不产兵", n.x, n.y + r + 29);
            }
            ctx.restore();

            /* 数学层：本体压上去要多少质量（守军 × 1.15），直接写成不等式 */
            if (save.math && State.mode === "play" && n.owner !== 0 && n.garrison > 0 && n.capT <= 0) {
                var me = getPlayer();
                if (me && me.alive && dist(me.x, me.y, n.x, n.y) < 520) {
                    var need = Math.ceil(n.garrison * T.bodyCapture);
                    var ok = me.mass >= need;
                    ctx.save();
                    ctx.textAlign = "center";
                    ctx.font = "700 11px 'SF Mono', Menlo, Consolas, monospace";
                    ctx.fillStyle = ok ? "rgba(158,255,196,0.95)" : "rgba(255,176,146,0.92)";
                    ctx.fillText("我 " + Math.round(me.mass) + (ok ? " ≥ " : " < ") + need,
                        n.x, n.y - r - 36);
                    ctx.font = "600 9.5px 'SF Mono', Menlo, Consolas, monospace";
                    ctx.fillStyle = "rgba(255,240,220,0.5)";
                    ctx.fillText(Math.floor(n.garrison) + " × " + T.bodyCapture,
                        n.x, n.y - r - 24);
                    ctx.restore();
                }
            }
        });
    }

    function drawFleets(t) {
        State.world.fleets.forEach(function (f) {
            if (!visible(f.x, f.y, 40)) return;
            var r = clamp(Math.sqrt(f.mass) * 3.2, 5, 18);
            var frgb = hexToRgb(f.color);
            ctx.save();
            var g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 2.4);
            g.addColorStop(0, rgba(frgb, 0.95));
            g.addColorStop(1, rgba(frgb, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(f.x, f.y, r * 2.4, 0, TAU);
            ctx.fill();
            ctx.fillStyle = mix(frgb, { r: 255, g: 255, b: 255 }, 0.55);
            ctx.beginPath();
            ctx.arc(f.x, f.y, r, 0, TAU);
            ctx.fill();
            ctx.fillStyle = "rgba(20,12,8,0.8)";
            ctx.font = "700 11px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(Math.floor(f.mass), f.x, f.y + 4);
            ctx.restore();
        });
    }

    function drawBubbles(t) {
        var bs = State.world.bubbles;
        for (var i = 0; i < bs.length; i++) {
            var b = bs[i];
            if (!visible(b.x, b.y, 24)) continue;
            var bob = Math.sin(t * 1.8 + b.phase) * 1.6;
            var x = b.x, y = b.y + bob;

            /* 外层柔光：只负责「这里有个会发光的小东西」 */
            var glow = ctx.createRadialGradient(x, y, b.r * 0.4, x, y, b.r * 2.3);
            glow.addColorStop(0, rgba(b.rgb, 0.24));
            glow.addColorStop(1, rgba(b.rgb, 0));
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(x, y, b.r * 2.3, 0, TAU);
            ctx.fill();

            /* 本体必须是实心的，否则边缘会被背景压暗成黑洞 */
            var g = ctx.createRadialGradient(x - b.r * 0.35, y - b.r * 0.4, b.r * 0.08, x, y, b.r);
            g.addColorStop(0, "#fffdf4");
            g.addColorStop(0.3, b.color);
            g.addColorStop(1, mix(b.rgb, WHITE, 0.45));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, b.r, 0, TAU);
            ctx.fill();

            ctx.strokeStyle = "rgba(255,255,255,0.55)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(x, y, b.r * 0.92, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = "rgba(255,255,255,0.9)";
            ctx.beginPath();
            ctx.arc(x - b.r * 0.3, y - b.r * 0.34, b.r * 0.2, 0, TAU);
            ctx.fill();
        }
    }

    function drawPlanets(t) {
        var ps = State.world.planets.filter(function (p) { return p.alive; });
        ps.sort(function (a, b) {
            /* 玩家永远画在最上层：被大星球盖住会直接玩不下去 */
            if (a.isPlayer) return 1;
            if (b.isPlayer) return -1;
            return a.mass - b.mass;
        });
        var me = getPlayer();

        for (var i = 0; i < ps.length; i++) {
            if (!visible(ps[i].x, ps[i].y, ps[i].r * 3)) continue;
            var p = ps[i];
            var shrink = p.beingEaten ? (1 - 0.32 * p.beingEaten.eatP) : 1;
            var r = p.r * shrink * (1 + p.wobble * 0.13);
            var c = p.rgb;

            /* 光晕 */
            var glow = ctx.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r * 2.1);
            glow.addColorStop(0, rgba(c, 0.26 + p.flash * 0.18));
            glow.addColorStop(1, rgba(c, 0));
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 2.1, 0, TAU);
            ctx.fill();

            /* 本体 */
            var body = ctx.createRadialGradient(
                p.x - r * 0.36, p.y - r * 0.4, r * 0.12,
                p.x, p.y, r
            );
            body.addColorStop(0, mix(c, WHITE, 0.55));
            body.addColorStop(0.45, mix(c, WHITE, 0.08));
            body.addColorStop(1, mix(c, BLACK, 0.55));
            ctx.fillStyle = body;
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, TAU);
            ctx.fill();

            /* 表面斑块：让球体看起来是转的 */
            ctx.save();
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, TAU);
            ctx.clip();
            var rot = t * 0.18 * (p.isPlayer ? 1 : 0.7);
            for (var s = 0; s < p.spots.length; s++) {
                var sp = p.spots[s];
                var ang = sp.a + rot;
                var px = p.x + Math.cos(ang) * sp.d * r;
                var py = p.y + Math.sin(ang) * sp.d * r * 0.9;
                ctx.fillStyle = "rgba(24,14,8,0.10)";
                ctx.beginPath();
                ctx.ellipse(px, py, r * sp.s, r * sp.s * 0.72, ang, 0, TAU);
                ctx.fill();
            }
            ctx.restore();

            /* 亮边 + 高光，像个气泡 */
            ctx.strokeStyle = "rgba(255,255,255,0.40)";
            ctx.lineWidth = Math.max(1, r * 0.035);
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * 0.97, 0, TAU);
            ctx.stroke();

            ctx.fillStyle = "rgba(255,255,255,0.22)";
            ctx.beginPath();
            ctx.ellipse(p.x - r * 0.34, p.y - r * 0.42, r * 0.26, r * 0.15, -0.6, 0, TAU);
            ctx.fill();

            /* 状态环：能吞的金环，危险的暗红虚线环 */
            if (!p.isPlayer && me && me.alive) {
                if (p.mass >= me.mass * T.eatRatio) {
                    ctx.save();
                    ctx.setLineDash([6, 8]);
                    ctx.lineWidth = 2;
                    ctx.strokeStyle = "rgba(255,107,74," + (0.35 + 0.25 * Math.sin(t * 3 + p.mass)) + ")";
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, r + 7, 0, TAU);
                    ctx.stroke();
                    ctx.restore();
                } else if (me.mass >= p.mass * T.eatRatio) {
                    ctx.save();
                    ctx.lineWidth = 1.6;
                    ctx.strokeStyle = "rgba(224,199,155,0.55)";
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, r + 6, 0, TAU);
                    ctx.stroke();
                    ctx.restore();
                }
            }

            /* 玩家：指针给出的推进方向（画在星球外侧，一眼看出「现在往哪推」） */
            if (p.isPlayer && (input.dirX || input.dirY)) {
                var ix = p.x + input.dirX * (r + 22);
                var iy = p.y + input.dirY * (r + 22);
                ctx.save();
                ctx.strokeStyle = "rgba(127,227,192,0.85)";
                ctx.lineWidth = 3;
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(p.x + input.dirX * (r + 12), p.y + input.dirY * (r + 12));
                ctx.lineTo(ix, iy);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(ix, iy, 3.4, 0, TAU);
                ctx.fillStyle = "rgba(127,227,192,0.95)";
                ctx.fill();
                ctx.restore();
            }

            /* 玩家：旋转的虚线金环 */
            if (p.isPlayer) {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(t * 0.6);
                ctx.setLineDash([10, 12]);
                ctx.lineWidth = 2;
                ctx.strokeStyle = "rgba(255,210,122,0.55)";
                ctx.beginPath();
                ctx.arc(0, 0, r + 9, 0, TAU);
                ctx.stroke();
                ctx.restore();
            }

            /* 吞噬进度弧 */
            if (!p.isPlayer && p.eatP > 0 && p.beingEaten) {
                ctx.save();
                ctx.lineWidth = 3;
                ctx.strokeStyle = "rgba(255,210,122,0.9)";
                ctx.beginPath();
                ctx.arc(p.x, p.y, r + 10, -Math.PI / 2, -Math.PI / 2 + TAU * p.eatP);
                ctx.stroke();
                ctx.restore();
            }
            if (p.isPlayer && p.eatP > 0 && p.eatId) {
                ctx.save();
                ctx.lineWidth = 3;
                ctx.strokeStyle = "rgba(255,210,122,0.9)";
                ctx.beginPath();
                ctx.arc(p.x, p.y, r + 10, -Math.PI / 2, -Math.PI / 2 + TAU * p.eatP);
                ctx.stroke();
                ctx.restore();
            }

            drawLabel(p, r);
        }
    }

    function drawLabel(p, r) {
        var inv = 1 / cam.z;
        ctx.save();
        ctx.translate(p.x, p.y - (r + 16) * inv);
        ctx.scale(inv, inv);
        ctx.textAlign = "center";
        ctx.font = "600 13px 'PingFang SC', 'Helvetica Neue', sans-serif";
        ctx.fillStyle = p.isPlayer ? "#ffe9b8" : "rgba(242,235,226,0.9)";
        ctx.fillText(p.name, 0, 0);
        ctx.font = "11px 'SF Mono', Menlo, Consolas, monospace";
        ctx.fillStyle = "rgba(179,160,145,0.9)";
        ctx.fillText(Math.round(p.mass), 0, 14);
        ctx.restore();
    }

    function drawEffects() {
        var i;
        ctx.globalCompositeOperation = "lighter";
        for (i = 0; i < State.world.parts.length; i++) {
            var p = State.world.parts[i];
            var a = clamp(p.life / p.max, 0, 1);
            ctx.globalAlpha = a;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.9), 0, TAU);
            ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;

        for (i = 0; i < State.world.rings.length; i++) {
            var r = State.world.rings[i];
            var ra = clamp(r.life / r.max, 0, 1);
            ctx.globalAlpha = ra * 0.85;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = 2 + ra * 3;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.r, 0, TAU);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;

        for (i = 0; i < State.world.floats.length; i++) {
            var f = State.world.floats[i];
            var fa = clamp(f.life / f.max, 0, 1);
            var inv = 1 / cam.z;
            ctx.save();
            ctx.translate(f.x, f.y);
            ctx.scale(inv, inv);
            ctx.globalAlpha = fa;
            ctx.font = "700 16px 'SF Mono', Menlo, Consolas, monospace";
            ctx.textAlign = "center";
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, 0, 0);
            ctx.restore();
        }
        ctx.globalAlpha = 1;
    }

    /* 屏幕边缘箭头：告诉玩家「大的在哪、能吃的在哪」 */
    function drawEdgeHints() {
        var me = getPlayer();
        if (!me || !me.alive) return;
        var threat = null, tD = 1e9;
        var prey = null, pD = 1e9;
        State.world.planets.forEach(function (p) {
            if (p === me || !p.alive) return;
            var d = dist(p.x, p.y, me.x, me.y);
            if (p.mass >= me.mass * T.eatRatio && d < tD) { threat = p; tD = d; }
            if (me.mass >= p.mass * T.eatRatio && d < pD) { prey = p; pD = d; }
        });
        if (threat) edgeArrow(threat, "rgba(255,107,74,0.9)");
        if (prey) edgeArrow(prey, "rgba(224,199,155,0.85)");

        /* 自家星核跑出画面时，在边缘标个点：星域名多了不能靠记忆 */
        State.world.nodes.forEach(function (n) {
            if (n.owner !== 0) return;
            var sx = (n.x - cam.x) * cam.z + W / 2;
            var sy = (n.y - cam.y) * cam.z + H / 2;
            var m = 46;
            if (sx > m && sx < W - m && sy > m && sy < H - m) return;
            var ang = Math.atan2(sy - H / 2, sx - W / 2);
            var t = Math.min(
                Math.abs(Math.cos(ang)) > 0.0001 ? Math.abs((W / 2 - m) / Math.cos(ang)) : 1e9,
                Math.abs(Math.sin(ang)) > 0.0001 ? Math.abs((H / 2 - m) / Math.sin(ang)) : 1e9
            );
            var ax = W / 2 + Math.cos(ang) * t, ay = H / 2 + Math.sin(ang) * t;
            ctx.save();
            ctx.globalAlpha = 0.82;
            ctx.fillStyle = "#ffd27a";
            ctx.beginPath();
            ctx.arc(ax, ay, 9, 0, TAU);
            ctx.fill();
            ctx.fillStyle = "rgba(26,18,12,0.9)";
            ctx.font = "700 10px system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(Math.floor(n.garrison), ax, ay + 3.4);
            ctx.restore();
        });
    }

    function edgeArrow(target, color) {
        var sx = (target.x - cam.x) * cam.z + W / 2;
        var sy = (target.y - cam.y) * cam.z + H / 2;
        var m = 54;
        if (sx > m && sx < W - m && sy > m && sy < H - m) return;

        var cx = W / 2, cy = H / 2;
        var ang = Math.atan2(sy - cy, sx - cx);
        var hw = W / 2 - m, hh = H / 2 - m;
        var cos = Math.cos(ang), sin = Math.sin(ang);
        var t = Math.min(
            Math.abs(cos) > 0.0001 ? Math.abs(hw / cos) : 1e9,
            Math.abs(sin) > 0.0001 ? Math.abs(hh / sin) : 1e9
        );
        var ax = cx + cos * t, ay = cy + sin * t;

        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-7, 7);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-7, -7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        var d = Math.round(dist(target.x, target.y, cam.x, cam.y) / 10);
        ctx.save();
        ctx.textAlign = "center";
        ctx.font = "11px 'SF Mono', Menlo, Consolas, monospace";
        ctx.fillStyle = color;
        ctx.fillText(d + "m", ax - cos * 20, ay - sin * 20 + 4);
        ctx.restore();
    }

    app.Render = {
        resizeCanvas: resizeCanvas,
        render: render,
        canvas: canvas
    };
})(window);

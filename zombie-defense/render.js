/* 钢铁防线 · 画布与场景绘制 */
(function (global) {
  "use strict";

  const app = global.Defense;
  const G = app.State.G;
  const clamp = app.State.clamp;
  const rand = app.State.rand;
  const BREACH_LINE_X = app.Config.BREACH_LINE_X;
  const H = app.Config.H;
  const LANES = app.Config.LANES;
  const LANE_H = app.Config.LANE_H;
  const LANE_TOP = app.Config.LANE_TOP;
  const LANE_Y = app.Config.LANE_Y;
  const SLOTS = app.Config.SLOTS;
  const SOLDIERS = app.Config.SOLDIERS;
  const THEMES = app.Config.THEMES;
  const W = app.Config.W;
  const WALL_X0 = app.Config.WALL_X0;

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * DPR; cv.height = H * DPR;
  ctx.scale(DPR, DPR);
  /* =========================================================
     绘制工具
     ========================================================= */
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = W * DPR; bgCanvas.height = H * DPR;
  const bgc = bgCanvas.getContext('2d');
  bgc.scale(DPR, DPR);

  function hexA(hex, a){
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function mixHex(a, b, k){ return a; }

  function pathRR(c, x, y, w, h, r){
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y); c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad); c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad); c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  /* =========================================================
     背景（每关预渲染一次）
     ========================================================= */
  const bgCache = {};
  function buildBackdrop(key){
    if(bgCache[key]){
      bgc.clearRect(0, 0, W, H);
      bgc.drawImage(bgCache[key], 0, 0, W, H);
      return;
    }
    const th = THEMES[key];
    bgc.clearRect(0, 0, W, H);

    // 天空
    const sky = bgc.createLinearGradient(0, 0, 0, 215);
    sky.addColorStop(0, th.sky[0]); sky.addColorStop(0.55, th.sky[1]); sky.addColorStop(1, th.sky[2]);
    bgc.fillStyle = sky; bgc.fillRect(0, 0, W, 215);

    // 地面
    const gr = bgc.createLinearGradient(0, 150, 0, H);
    gr.addColorStop(0, th.ground[0]); gr.addColorStop(1, th.ground[1]);
    bgc.fillStyle = gr; bgc.fillRect(0, 150, W, H - 150);

    // 地平线光晕
    const hg = bgc.createRadialGradient(W * 0.74, 168, 0, W * 0.74, 168, 760);
    hg.addColorStop(0, hexA(th.accent, 0.20)); hg.addColorStop(0.5, hexA(th.accent, 0.06)); hg.addColorStop(1, 'rgba(0,0,0,0)');
    bgc.fillStyle = hg; bgc.fillRect(0, 0, W, 560);

    if(key === 'city') bgCity(th);
    else if(key === 'desert') bgDesert(th);
    else if(key === 'snow') bgSnow(th);
    else if(key === 'factory') bgFactory(th);
    else if(key === 'metro') bgMetro(th);
    else if(key === 'swamp') bgSwamp(th);
    else if(key === 'steel') bgSteel(th);
    else bgFortress(th);

    drawField(th);

    const snap = document.createElement('canvas');
    snap.width = W * DPR; snap.height = H * DPR;
    snap.getContext('2d').drawImage(bgCanvas, 0, 0);
    bgCache[key] = snap;
  }

  /* ------- 城市废墟 ------- */
  function bgCity(th){
    // 远景楼群
    let x = -30;
    while(x < W + 40){
      const w = rand(40, 96), h = rand(40, 110);
      bgc.fillStyle = 'rgba(8,16,24,0.92)';
      bgc.fillRect(x, 150 - h, w, h + 60);
      // 窗户
      for(let yy = 150 - h + 8; yy < 146; yy += 9){
        for(let xx = x + 5; xx < x + w - 5; xx += 8){
          if(Math.random() < 0.32){
            bgc.fillStyle = Math.random() < 0.5 ? 'rgba(255,181,69,0.55)' : 'rgba(95,240,255,0.35)';
            bgc.fillRect(xx, yy, 3, 4);
          }
        }
      }
      x += w + rand(6, 22);
    }
    // 霓虹条
    const neon = th.neon;
    for(let i = 0; i < 7; i++){
      const nx = rand(240, W - 160), ny = rand(40, 130), w = rand(40, 110);
      bgc.fillStyle = hexA(neon[i % neon.length], 0.85);
      bgc.fillRect(nx, ny, w, 3);
      bgc.fillStyle = hexA(neon[i % neon.length], 0.16);
      bgc.fillRect(nx - 6, ny - 6, w + 12, 15);
    }
    // 近景立柱 + 天线
    bgc.fillStyle = 'rgba(6,12,18,0.95)';
    bgc.fillRect(120, 40, 26, 120); bgc.fillRect(W - 240, 22, 18, 138);
    bgc.fillRect(112, 34, 42, 8);
    bgc.strokeStyle = 'rgba(255,181,69,0.5)'; bgc.lineWidth = 1;
    bgc.beginPath(); bgc.moveTo(133, 34); bgc.lineTo(133, 10); bgc.stroke();
    bgc.fillStyle = 'rgba(255,92,77,0.9)';
    bgc.beginPath(); bgc.arc(133, 8, 3, 0, 6.3); bgc.fill();
    // 挂月
    const mg = bgc.createRadialGradient(960, 60, 0, 960, 60, 70);
    mg.addColorStop(0, 'rgba(200,225,240,0.35)'); mg.addColorStop(1, 'rgba(200,225,240,0)');
    bgc.fillStyle = mg; bgc.fillRect(880, 0, 170, 140);
    bgc.fillStyle = 'rgba(214,233,243,0.55)';
    bgc.beginPath(); bgc.arc(960, 60, 20, 0, 6.3); bgc.fill();
  }

  /* ------- 沙暴公路 ------- */
  function bgDesert(th){
    // 太阳
    const sg = bgc.createRadialGradient(880, 108, 0, 880, 108, 150);
    sg.addColorStop(0, 'rgba(255,208,120,0.55)'); sg.addColorStop(0.4, 'rgba(255,160,70,0.18)'); sg.addColorStop(1, 'rgba(255,140,60,0)');
    bgc.fillStyle = sg; bgc.fillRect(720, 0, 340, 220);
    bgc.fillStyle = 'rgba(255,226,168,0.75)';
    bgc.beginPath(); bgc.arc(880, 108, 30, 0, 6.3); bgc.fill();
    // 远山
    bgc.fillStyle = 'rgba(70,45,28,0.9)';
    bgc.beginPath();
    bgc.moveTo(160, 150); bgc.lineTo(300, 88); bgc.lineTo(400, 132); bgc.lineTo(520, 92);
    bgc.lineTo(660, 138); bgc.lineTo(820, 104); bgc.lineTo(980, 150);
    bgc.lineTo(980, 175); bgc.lineTo(160, 175); bgc.closePath(); bgc.fill();
    // 平顶山
    bgc.fillStyle = 'rgba(48,31,20,0.92)';
    bgc.fillRect(190, 118, 90, 40); bgc.fillRect(196, 108, 26, 14); bgc.fillRect(250, 104, 20, 18);
    bgc.fillRect(1030, 128, 110, 30); bgc.fillRect(1062, 116, 24, 16);
    // 公路
    bgc.fillStyle = 'rgba(28,20,14,0.55)';
    bgc.fillRect(0, 470, W, 120);
    bgc.strokeStyle = 'rgba(255,207,116,0.18)'; bgc.lineWidth = 2; bgc.setLineDash([24, 26]);
    bgc.beginPath(); bgc.moveTo(0, 530); bgc.lineTo(W, 530); bgc.stroke(); bgc.setLineDash([]);
    // 油桶
    for(let i = 0; i < 3; i++){
      const bx = rand(560, 1150);
      bgc.fillStyle = 'rgba(120,50,30,0.75)'; bgc.fillRect(bx, 132, 22, 20);
      bgc.fillStyle = 'rgba(30,18,12,0.6)'; bgc.fillRect(bx, 145, 22, 3);
    }
  }

  /* ------- 极寒雪原 ------- */
  function bgSnow(th){
    // 极光
    const ag = bgc.createLinearGradient(300, 0, 900, 160);
    ag.addColorStop(0, 'rgba(120,255,220,0)'); ag.addColorStop(0.35, 'rgba(120,255,220,0.18)');
    ag.addColorStop(0.65, 'rgba(140,190,255,0.15)'); ag.addColorStop(1, 'rgba(120,255,220,0)');
    bgc.fillStyle = ag;
    bgc.beginPath();
    bgc.moveTo(280, 20); bgc.bezierCurveTo(500, 120, 700, -10, 920, 90);
    bgc.lineTo(920, 150); bgc.bezierCurveTo(700, 60, 500, 170, 280, 90);
    bgc.closePath(); bgc.fill();
    // 雪山
    bgc.fillStyle = 'rgba(28,44,60,0.9)';
    bgc.beginPath();
    bgc.moveTo(120, 152); bgc.lineTo(300, 40); bgc.lineTo(400, 108); bgc.lineTo(540, 22);
    bgc.lineTo(690, 118); bgc.lineTo(820, 56); bgc.lineTo(1000, 152);
    bgc.lineTo(1000, 180); bgc.lineTo(120, 180); bgc.closePath(); bgc.fill();
    // 雪顶
    bgc.fillStyle = 'rgba(210,235,250,0.7)';
    bgc.beginPath(); bgc.moveTo(286, 50); bgc.lineTo(300, 40); bgc.lineTo(316, 56); bgc.lineTo(300, 62); bgc.closePath(); bgc.fill();
    bgc.beginPath(); bgc.moveTo(526, 32); bgc.lineTo(540, 22); bgc.lineTo(556, 40); bgc.lineTo(538, 44); bgc.closePath(); bgc.fill();
    // 松树
    for(const px of [170, 210, 900, 950, 1010]){
      const h = rand(34, 54);
      bgc.fillStyle = 'rgba(16,30,38,0.92)';
      bgc.beginPath(); bgc.moveTo(px, 148 - h); bgc.lineTo(px + 16, 148); bgc.lineTo(px - 16, 148); bgc.closePath(); bgc.fill();
    }
    // 冰面反光
    bgc.fillStyle = 'rgba(190,235,255,0.06)';
    bgc.fillRect(0, 155, W, 90);
  }

  /* ------- 生化工厂 ------- */
  function bgFactory(th){
    // 烟囱 + 罐体
    bgc.fillStyle = 'rgba(14,26,18,0.95)';
    bgc.fillRect(140, 44, 30, 110); bgc.fillRect(196, 70, 22, 84);
    bgc.fillRect(880, 40, 26, 114); bgc.fillRect(930, 66, 34, 88);
    bgc.fillStyle = 'rgba(166,255,107,0.35)';
    bgc.fillRect(146, 60, 4, 80); bgc.fillRect(886, 56, 4, 90);
    // 毒气罐
    bgc.fillStyle = 'rgba(20,34,24,0.95)';
    bgc.beginPath(); bgc.ellipse(560, 108, 62, 42, 0, 0, 6.3); bgc.fill();
    bgc.fillRect(498, 108, 124, 44);
    bgc.strokeStyle = 'rgba(166,255,107,0.4)'; bgc.lineWidth = 2;
    bgc.beginPath(); bgc.moveTo(498, 120); bgc.lineTo(622, 120); bgc.stroke();
    // 管道
    bgc.strokeStyle = 'rgba(40,60,44,0.9)'; bgc.lineWidth = 12;
    bgc.beginPath(); bgc.moveTo(0, 150); bgc.lineTo(320, 150); bgc.stroke();
    bgc.beginPath(); bgc.moveTo(1000, 150); bgc.lineTo(W, 150); bgc.stroke();
    // 危险条纹
    for(let i = 0; i < 26; i++){
      bgc.fillStyle = i % 2 ? 'rgba(166,255,107,0.18)' : 'rgba(0,0,0,0.25)';
      bgc.fillRect(320 + i * 26, 142, 26, 10);
    }
  }

  /* ------- 极夜要塞 ------- */
  function bgFortress(th){
    // 要塞城墙
    bgc.fillStyle = 'rgba(18,8,11,0.95)';
    bgc.fillRect(0, 62, W, 96);
    bgc.fillStyle = 'rgba(34,14,18,0.95)';
    for(let x = 0; x < W; x += 64) bgc.fillRect(x + 4, 118, 56, 40);
    // 塔楼
    for(const tx of [250, 640, 1010]){
      bgc.fillStyle = 'rgba(24,10,14,0.96)';
      bgc.fillRect(tx, 30, 54, 128);
      bgc.beginPath(); bgc.moveTo(tx - 8, 30); bgc.lineTo(tx + 27, 0); bgc.lineTo(tx + 62, 30); bgc.closePath(); bgc.fill();
      bgc.fillStyle = hexA('#ff5c4d', 0.5);
      bgc.fillRect(tx + 22, 74, 10, 16);
    }
    // 火光
    const fg = bgc.createRadialGradient(W * 0.5, 300, 0, W * 0.5, 300, 620);
    fg.addColorStop(0, 'rgba(255,122,77,0.18)'); fg.addColorStop(1, 'rgba(255,122,77,0)');
    bgc.fillStyle = fg; bgc.fillRect(0, 100, W, 500);
    // 旗帜
    bgc.fillStyle = 'rgba(120,20,30,0.9)';
    bgc.fillRect(276, 30, 4, 100);
    bgc.beginPath(); bgc.moveTo(280, 32); bgc.lineTo(330, 46); bgc.lineTo(280, 62); bgc.closePath(); bgc.fill();
  }

  /* ------- 地下隧道 ------- */
  function bgMetro(th){
    // 拱顶
    bgc.fillStyle = 'rgba(4,8,12,0.95)';
    bgc.beginPath();
    bgc.moveTo(0, 0); bgc.lineTo(W, 0); bgc.lineTo(W, 132);
    bgc.bezierCurveTo(1000, 38, 280, 38, 0, 132);
    bgc.closePath(); bgc.fill();
    // 拱肋
    bgc.strokeStyle = 'rgba(90,120,140,0.16)'; bgc.lineWidth = 3;
    for(let x = 110; x < W; x += 180){
      bgc.beginPath(); bgc.moveTo(x, 6); bgc.quadraticCurveTo(x + 22, 64, x, 122); bgc.stroke();
    }
    // 顶灯
    for(let x = 220; x < W - 60; x += 260){
      const lg = bgc.createRadialGradient(x, 116, 0, x, 116, 130);
      lg.addColorStop(0, 'rgba(160,220,255,0.32)'); lg.addColorStop(1, 'rgba(160,220,255,0)');
      bgc.fillStyle = lg; bgc.fillRect(x - 130, 30, 260, 200);
      bgc.fillStyle = 'rgba(215,240,255,0.85)'; bgc.fillRect(x - 18, 110, 36, 4);
      bgc.fillStyle = 'rgba(30,44,56,0.9)'; bgc.fillRect(x - 8, 96, 16, 14);
    }
    // 电缆
    bgc.strokeStyle = 'rgba(70,95,115,0.5)'; bgc.lineWidth = 5;
    bgc.beginPath(); bgc.moveTo(0, 134); bgc.bezierCurveTo(400, 152, 900, 120, W, 142); bgc.stroke();
    // 轨道
    bgc.fillStyle = 'rgba(70,88,102,0.4)';
    bgc.fillRect(0, 474, W, 4); bgc.fillRect(0, 546, W, 4);
    for(let x = 0; x < W; x += 64){
      bgc.fillStyle = 'rgba(40,54,66,0.45)';
      bgc.fillRect(x, 462, 8, 100);
    }
    bgc.fillStyle = hexA(th.accent, 0.08); bgc.fillRect(0, 150, W, 320);
  }

  /* ------- 腐蚀沼泽 ------- */
  function bgSwamp(th){
    // 沼气雾
    const fog = bgc.createLinearGradient(0, 150, 0, 340);
    fog.addColorStop(0, 'rgba(120,220,120,0.20)'); fog.addColorStop(1, 'rgba(120,220,120,0)');
    bgc.fillStyle = fog; bgc.fillRect(0, 150, W, 200);
    // 枯树
    for(const t of [[120, 96], [430, 72], [880, 104], [1130, 84]]){
      const tx = t[0], h = t[1];
      bgc.strokeStyle = 'rgba(8,16,10,0.95)'; bgc.lineWidth = 8;
      bgc.beginPath(); bgc.moveTo(tx, 154); bgc.quadraticCurveTo(tx - 12, 154 - h / 2, tx + 8, 154 - h); bgc.stroke();
      bgc.lineWidth = 3;
      bgc.beginPath(); bgc.moveTo(tx + 2, 154 - h * 0.58); bgc.lineTo(tx - 30, 154 - h * 0.84); bgc.stroke();
      bgc.beginPath(); bgc.moveTo(tx + 5, 154 - h * 0.74); bgc.lineTo(tx + 34, 154 - h * 0.94); bgc.stroke();
    }
    // 沼气泡
    for(let i = 0; i < 6; i++){
      const bx = rand(300, 1160), by = rand(168, 300);
      bgc.fillStyle = 'rgba(110,190,80,' + rand(0.10, 0.20).toFixed(2) + ')';
      bgc.beginPath(); bgc.ellipse(bx, by, rand(38, 92), rand(7, 15), 0, 0, 6.3); bgc.fill();
    }
    // 水面反光
    const wg = bgc.createLinearGradient(0, 156, 0, 240);
    wg.addColorStop(0, 'rgba(160,255,170,0.10)'); wg.addColorStop(1, 'rgba(160,255,170,0)');
    bgc.fillStyle = wg; bgc.fillRect(0, 156, W, 90);
    // 岸边的蘑菇
    for(let i = 0; i < 7; i++){
      const mx = rand(160, 1200), my = rand(150, 186);
      bgc.fillStyle = 'rgba(150,255,140,0.35)';
      bgc.beginPath(); bgc.ellipse(mx, my, rand(8, 16), rand(4, 7), 0, Math.PI, 0); bgc.fill();
      bgc.fillStyle = 'rgba(60,90,60,0.6)'; bgc.fillRect(mx - 1.5, my, 3, 8);
    }
  }

  /* ------- 熔钢绝境 ------- */
  function bgSteel(th){
    // 高炉
    bgc.fillStyle = 'rgba(18,11,7,0.95)';
    bgc.fillRect(80, 44, 96, 108); bgc.fillRect(1070, 30, 130, 122);
    bgc.fillRect(300, 96, 40, 56);
    // 炉口熔光
    bgc.fillStyle = 'rgba(255,170,80,0.75)';
    bgc.fillRect(100, 92, 56, 4); bgc.fillRect(1096, 84, 78, 4);
    const fg = bgc.createRadialGradient(128, 96, 0, 128, 96, 130);
    fg.addColorStop(0, 'rgba(255,160,70,0.35)'); fg.addColorStop(1, 'rgba(255,120,40,0)');
    bgc.fillStyle = fg; bgc.fillRect(0, 0, 300, 240);
    // 钢架
    bgc.strokeStyle = 'rgba(80,56,40,0.85)'; bgc.lineWidth = 4;
    for(const cx of [240, 520, 800, 1010]){
      bgc.beginPath(); bgc.moveTo(cx, 40); bgc.lineTo(cx, 154); bgc.stroke();
      bgc.beginPath(); bgc.moveTo(cx - 40, 154); bgc.lineTo(cx + 40, 100); bgc.stroke();
    }
    // 横梁
    bgc.fillStyle = 'rgba(40,25,18,0.9)'; bgc.fillRect(0, 30, W, 8);
    // 管道
    bgc.strokeStyle = 'rgba(90,60,42,0.7)'; bgc.lineWidth = 10;
    bgc.beginPath(); bgc.moveTo(0, 140); bgc.lineTo(320, 140); bgc.stroke();
    bgc.beginPath(); bgc.moveTo(960, 132); bgc.lineTo(W, 132); bgc.stroke();
    // 熔岩光带
    const lg = bgc.createLinearGradient(0, 250, 0, 470);
    lg.addColorStop(0, 'rgba(255,110,40,0.16)'); lg.addColorStop(1, 'rgba(255,110,40,0)');
    bgc.fillStyle = lg; bgc.fillRect(0, 250, W, 220);
    // 火花
    for(let i = 0; i < 40; i++){
      bgc.fillStyle = 'rgba(255,190,90,' + rand(0.15, 0.5).toFixed(2) + ')';
      bgc.fillRect(rand(0, W), rand(150, 300), 2, 2);
    }
  }

  /* ------- 通用赛道 ------- */
  function drawField(th){
    const fieldTop = LANE_TOP, fieldH = LANE_H * LANES;
    // 环境光（斜向光柱）
    for(let i = 0; i < 6; i++){
      const sx = 260 + i * 190;
      bgc.save();
      bgc.globalCompositeOperation = 'lighter';
      const lsh = bgc.createLinearGradient(sx, 0, sx + 120, fieldTop + fieldH);
      lsh.addColorStop(0, hexA(th.accent, 0.10));
      lsh.addColorStop(1, 'rgba(0,0,0,0)');
      bgc.fillStyle = lsh;
      bgc.beginPath();
      bgc.moveTo(sx, fieldTop); bgc.lineTo(sx + 60, fieldTop);
      bgc.lineTo(sx + 150, fieldTop + fieldH); bgc.lineTo(sx + 20, fieldTop + fieldH);
      bgc.closePath(); bgc.fill();
      bgc.restore();
    }
    // 中心暖光
    const amb = bgc.createRadialGradient(W * 0.6, fieldTop + fieldH * 0.5, 30, W * 0.6, fieldTop + fieldH * 0.5, 760);
    amb.addColorStop(0, hexA(th.accent, 0.14));
    amb.addColorStop(0.5, hexA(th.accent, 0.05));
    amb.addColorStop(1, 'rgba(0,0,0,0)');
    bgc.fillStyle = amb; bgc.fillRect(0, fieldTop, W, fieldH);
    // 赛道底色 + 分隔
    for(let i = 0; i < LANES; i++){
      const y0 = LANE_TOP + i * LANE_H, y1 = y0 + LANE_H;
      const g = bgc.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, 'rgba(255,255,255,0.075)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.022)');
      g.addColorStop(1, 'rgba(255,255,255,0.075)');
      bgc.fillStyle = g; bgc.fillRect(0, y0, W, LANE_H);
    }
    bgc.strokeStyle = 'rgba(255,255,255,0.12)';
    bgc.lineWidth = 1;
    for(let i = 1; i < LANES; i++){
      const y = LANE_TOP + i * LANE_H;
      bgc.beginPath(); bgc.moveTo(0, y); bgc.lineTo(W, y); bgc.stroke();
    }
    // 路面虚线（每条赛道中线）
    bgc.setLineDash([30, 34]);
    bgc.strokeStyle = hexA(th.accent, 0.17);
    bgc.lineWidth = 2;
    for(let i = 0; i < LANES; i++){
      const y = LANE_Y[i];
      bgc.beginPath(); bgc.moveTo(150, y + 2); bgc.lineTo(W, y + 2); bgc.stroke();
    }
    bgc.setLineDash([]);

    // 地面碎屑
    for(let i = 0; i < 70; i++){
      const x = rand(140, W), y = rand(LANE_TOP + 6, LANE_TOP + LANE_H * LANES - 6);
      bgc.fillStyle = 'rgba(255,255,255,' + rand(0.02, 0.07).toFixed(3) + ')';
      bgc.fillRect(x, y, rand(2, 9), rand(1, 3));
    }
    // 右侧"外面"的裂口
    const rg = bgc.createLinearGradient(W - 250, 0, W, 0);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(4,2,4,0.92)');
    bgc.fillStyle = rg; bgc.fillRect(W - 250, LANE_TOP, 250, LANE_H * LANES);
    for(let i = 0; i < LANES; i++){
      const y = LANE_TOP + i * LANE_H;
      for(let k = 0; k < 4; k++){
        bgc.fillStyle = 'rgba(255,92,77,' + (0.35 - k * 0.07) + ')';
        bgc.fillRect(W - 30 - k * 12, y + 6, 6, LANE_H - 12);
      }
    }
    // 顶部与底部渐隐
    const tg = bgc.createLinearGradient(0, LANE_TOP - 10, 0, LANE_TOP + 16);
    tg.addColorStop(0, 'rgba(0,0,0,0.55)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
    bgc.fillStyle = tg; bgc.fillRect(0, LANE_TOP - 10, W, 26);
    const bg2 = bgc.createLinearGradient(0, H - 130, 0, H);
    bg2.addColorStop(0, 'rgba(0,0,0,0)'); bg2.addColorStop(1, 'rgba(0,0,0,0.72)');
    bgc.fillStyle = bg2; bgc.fillRect(0, H - 130, W, 130);
  }

  /* =========================================================
     主渲染
     ========================================================= */
  function render(){
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if(G.shake > 0.5) ctx.translate(rand(-G.shake, G.shake) * 0.6, rand(-G.shake, G.shake) * 0.4);

    if(G.theme) ctx.drawImage(bgCanvas, 0, 0, W, H);
    else { ctx.fillStyle = '#080d12'; ctx.fillRect(0, 0, W, H); }

    drawLaneGlow();
    drawInnerZone();
    drawWall();
    if(G.wallBroken) drawBreachLine();
    drawSpawnZone();

    if(G.phase !== 'menu'){
      const sorted = G.zombies.slice().sort((a, b) => a.lane - b.lane);
      for(const s of G.soldiers) drawSoldier(s);
      for(const z of sorted) drawZombie(z);
      drawSpits();
      for(const b of G.bullets) drawBullet(b);
    }
    drawParticles();
    drawWeather();
    drawDeployGhost();
    drawOverlayFx();
    ctx.restore();
  }

  /* ------- 赛道动态光 ------- */
  function drawLaneGlow(){
    const t = G.time;
    for(let i = 0; i < LANES; i++){
      if(G.hoverLane === i && G.sel){
        ctx.fillStyle = 'rgba(255,181,69,' + (0.05 + 0.02 * Math.sin(t * 6)) + ')';
        ctx.fillRect(140, LANE_TOP + i * LANE_H, W - 140, LANE_H);
      }
      const y = LANE_Y[i] + 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(140, 0, W, 0);
      g.addColorStop(0, 'rgba(127,227,255,0.10)');
      g.addColorStop(0.35, 'rgba(127,227,255,0.03)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(140, y - 1.5, W - 140, 3);
      ctx.restore();
    }
  }

  /* ------- 内圈（我方阵地，防线以内） ------- */
  function drawInnerZone(){
    const x = G.wallX;
    const fieldTop = LANE_TOP, fieldBot = LANE_TOP + LANE_H * LANES;
    // 内圈地面冷色
    const g = ctx.createLinearGradient(0, 0, x - 26, 0);
    g.addColorStop(0, 'rgba(24,64,86,0.26)');
    g.addColorStop(0.6, 'rgba(24,64,86,0.10)');
    g.addColorStop(1, 'rgba(24,64,86,0)');
    ctx.fillStyle = g; ctx.fillRect(0, fieldTop, x - 26, fieldBot - fieldTop);

    // 指挥所（内圈左侧的监控台）
    const cy = fieldTop + (fieldBot - fieldTop) / 2;
    // 底座阴影
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(84, cy + 82, 58, 7, 0, 0, 6.3); ctx.fill();
    // 机身：竖向金属渐变 + 冷光边缘
    const bodyG = ctx.createLinearGradient(0, cy - 80, 0, cy + 78);
    bodyG.addColorStop(0, 'rgba(32,52,63,0.95)');
    bodyG.addColorStop(0.55, 'rgba(18,30,38,0.95)');
    bodyG.addColorStop(1, 'rgba(10,18,24,0.95)');
    ctx.fillStyle = bodyG;
    pathRR(ctx, 30, cy - 76, 106, 152, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(127,227,255,0.30)'; ctx.lineWidth = 1; ctx.stroke();
    // 顶部散热条
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for(let i = 0; i < 5; i++) ctx.fillRect(48 + i * 12, cy - 68, 6, 3);
    // 屏幕外框
    ctx.fillStyle = 'rgba(6,14,19,0.95)';
    pathRR(ctx, 42, cy - 56, 82, 58, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(127,227,255,0.45)'; ctx.stroke();
    // 雷达圈 + 扫描线
    const rcx = 83, rcy = cy - 27, rr = 20;
    ctx.strokeStyle = 'rgba(127,227,255,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(rcx, rcy, rr, 0, 6.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(rcx, rcy, rr * 0.55, 0, 6.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rcx - rr, rcy); ctx.lineTo(rcx + rr, rcy); ctx.moveTo(rcx, rcy - rr); ctx.lineTo(rcx, rcy + rr); ctx.stroke();
    const sweep = G.time * 2.2 % 6.283;
    const sg = ctx.createLinearGradient(rcx, rcy, rcx + Math.cos(sweep) * rr, rcy + Math.sin(sweep) * rr);
    sg.addColorStop(0, 'rgba(127,227,255,0.55)');
    sg.addColorStop(1, 'rgba(127,227,255,0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.moveTo(rcx, rcy);
    ctx.arc(rcx, rcy, rr, sweep, sweep + 0.7); ctx.lineTo(rcx, rcy); ctx.fill();
    // 目标点
    for(let i = 0; i < 3; i++){
      const a = i * 2.1 + 0.6, d = 6 + i * 5;
      ctx.fillStyle = 'rgba(255,150,90,' + (0.45 + 0.45 * Math.abs(Math.sin(G.time * 2.4 + i))) + ')';
      ctx.beginPath(); ctx.arc(rcx + Math.cos(a) * d, rcy + Math.sin(a) * d * 0.8, 1.8, 0, 6.3); ctx.fill();
    }
    // 状态灯
    for(let i = 0; i < 3; i++){
      const on = (Math.sin(G.time * 4 + i * 1.6) > 0);
      ctx.fillStyle = on ? ['#ffb545', '#7fe3ff', '#8ee06a'][i] : 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.arc(50 + i * 13, cy + 12, 2.4, 0, 6.3); ctx.fill();
    }
    // 铭牌
    ctx.fillStyle = 'rgba(127,227,255,0.16)';
    pathRR(ctx, 40, cy + 24, 84, 18, 3); ctx.fill();
    ctx.fillStyle = 'rgba(178,226,240,0.85)';
    ctx.font = 'bold 11px "Noto Sans SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('内圈 · 指挥所', 82, cy + 37);
    ctx.textAlign = 'left';
    // 天线
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(124, cy - 76); ctx.lineTo(124, cy - 112); ctx.stroke();
    ctx.fillStyle = 'rgba(255,92,77,' + (0.4 + 0.5 * Math.abs(Math.sin(G.time * 2))) + ')';
    ctx.beginPath(); ctx.arc(124, cy - 114, 3, 0, 6.3); ctx.fill();
  }

  /* ------- 防线（画在最外侧，枪手都在它内侧） ------- */
  function drawWall(){
    if(G.wallBroken){ drawBrokenWall(); return; }
    const t = G.time;
    const pct = G.baseMax ? clamp(G.baseHp / G.baseMax, 0, 1) : 1;
    const x = G.wallX;
    const top = LANE_TOP, bot = LANE_TOP + LANE_H * LANES;
    const danger = pct < 0.32;
    const gc = danger ? '255,92,77' : '127,227,255';

    // 地面投影
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(x - 22, top + 8, 66, bot - top - 12);

    // 后方能量屏障
    const glow = ctx.createLinearGradient(x - 48, 0, x - 6, 0);
    glow.addColorStop(0, 'rgba(' + gc + ',0)');
    glow.addColorStop(0.55, 'rgba(' + gc + ',' + (0.05 + 0.08 * pct) + ')');
    glow.addColorStop(1, 'rgba(' + gc + ',' + (0.14 + 0.18 * pct) + ')');
    ctx.fillStyle = glow; ctx.fillRect(x - 48, top, 42, bot - top);

    for(let i = 0; i < LANES; i++){
      const y0 = LANE_TOP + i * LANE_H + 6;
      const h = LANE_H - 12;

      // 钢板主体
      const g = ctx.createLinearGradient(x - 18, 0, x + 18, 0);
      g.addColorStop(0, '#4c5e69'); g.addColorStop(0.38, '#33444e'); g.addColorStop(1, '#1a242b');
      ctx.fillStyle = g;
      pathRR(ctx, x - 18, y0, 36, h, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();

      // 铆钉
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      for(let yy = y0 + 12; yy < y0 + h - 6; yy += 16){
        ctx.beginPath(); ctx.arc(x - 11, yy, 1.5, 0, 6.3); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 11, yy, 1.5, 0, 6.3); ctx.fill();
      }

      // 顶部警示条
      ctx.fillStyle = danger ? 'rgba(255,92,77,0.9)' : 'rgba(255,181,69,0.85)';
      ctx.fillRect(x - 20, y0 - 3, 40, 4);

      // 朝外的尖刺
      ctx.fillStyle = '#93a6b1';
      for(let k = 0; k < 2; k++){
        const sy = y0 + 20 + k * (h - 40);
        ctx.beginPath();
        ctx.moveTo(x + 17, sy - 8); ctx.lineTo(x + 35, sy); ctx.lineTo(x + 17, sy + 8);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 1; ctx.stroke();
      }

      // 损伤裂缝
      const crack = 1 - pct;
      if(crack > 0.25){
        ctx.save();
        ctx.globalAlpha = clamp((crack - 0.16) * 1.6, 0, 1);
        ctx.strokeStyle = danger ? 'rgba(255,120,90,0.85)' : 'rgba(8,12,15,0.85)';
        ctx.lineWidth = 1.6;
        const cr = [[0.06, -8], [0.22, 7], [0.42, -5], [0.6, 8], [0.78, -6], [0.92, 3]];
        ctx.beginPath();
        ctx.moveTo(x + cr[0][1], y0 + h * cr[0][0]);
        for(let k = 1; k < cr.length; k++) ctx.lineTo(x + cr[k][1], y0 + h * cr[k][0]);
        ctx.stroke();
        ctx.restore();
      }
      // 破损缺口
      if(pct < 0.22){
        ctx.fillStyle = 'rgba(3,5,7,' + clamp(0.35 + (0.22 - pct) * 2.4, 0, 0.85) + ')';
        ctx.fillRect(x - 9, y0 + h * 0.42, 18, h * 0.28);
      }

      // 状态灯
      const blink = 0.5 + 0.5 * Math.sin(t * 6 + i * 1.1);
      ctx.save();
      ctx.shadowColor = danger ? 'rgba(255,92,77,0.9)' : 'rgba(127,227,255,0.9)';
      ctx.shadowBlur = 12 * blink;
      ctx.fillStyle = danger ? 'rgba(255,92,77,' + (0.5 + 0.5 * blink) + ')' : 'rgba(127,227,255,0.9)';
      ctx.beginPath(); ctx.arc(x, y0 + 8, 3, 0, 6.3); ctx.fill();
      ctx.restore();
    }

    // 推进刻度：显示防线已经前推了几格
    if(G.pushUsed > 0){
      ctx.fillStyle = 'rgba(255,181,69,0.5)';
      for(let i = 0; i < G.pushUsed; i++){
        ctx.fillRect(WALL_X0 + 62 * i + 18, bot + 4, 30, 2);
      }
    }
  }

  /* ------- 崩塌后的防线：只剩断墙、残骸与余火 ------- */
  function drawBrokenWall(){
    const t = G.time;
    const x = G.wallX;
    const top = LANE_TOP, bot = LANE_TOP + LANE_H * LANES;
    // 焦黑地面（比墙体稍宽一点，像被炸开过）
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(x - 30, top + 4, 78, bot - top - 8);

    for(let i = 0; i < LANES; i++){
      const y0 = LANE_TOP + i * LANE_H + 6;
      const h = LANE_H - 12;
      const upH = 18 + (i % 2) * 7;                 // 上半截残墙
      const loH = 16 + (i % 3) * 6;                 // 下半截残墙

      // 上半截：金属渐变 + 断口
      const gu = ctx.createLinearGradient(x - 18, 0, x + 18, 0);
      gu.addColorStop(0, '#465863'); gu.addColorStop(0.4, '#2f3a42'); gu.addColorStop(1, '#1d252b');
      ctx.fillStyle = gu;
      ctx.beginPath();
      ctx.moveTo(x - 18, y0 + upH - 6);
      ctx.lineTo(x - 9, y0 + upH); ctx.lineTo(x - 2, y0 + upH - 7);
      ctx.lineTo(x + 6, y0 + upH + 1); ctx.lineTo(x + 18, y0 + upH - 6);
      ctx.lineTo(x + 18, y0); ctx.lineTo(x - 18, y0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();

      // 下半截
      const gl = ctx.createLinearGradient(x - 18, 0, x + 18, 0);
      gl.addColorStop(0, '#3c4a54'); gl.addColorStop(0.5, '#273137'); gl.addColorStop(1, '#181f24');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.moveTo(x - 18, y0 + h);
      ctx.lineTo(x - 18, y0 + h - loH + 5);
      ctx.lineTo(x - 7, y0 + h - loH); ctx.lineTo(x + 2, y0 + h - loH + 6);
      ctx.lineTo(x + 18, y0 + h - loH + 3);
      ctx.lineTo(x + 18, y0 + h);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();

      // 裸露的钢筋
      ctx.strokeStyle = 'rgba(150,164,174,0.55)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 6, y0 + upH);
      ctx.lineTo(x - 9, y0 + upH + 9 + (i % 2) * 3);
      ctx.moveTo(x + 5, y0 + h - loH);
      ctx.lineTo(x + 8, y0 + h - loH - 7);
      ctx.stroke();

      // 断口余火
      const fl = 0.5 + 0.5 * Math.abs(Math.sin(t * 4 + i * 1.7));
      ctx.save();
      ctx.shadowColor = 'rgba(255,120,60,0.85)'; ctx.shadowBlur = 12 * fl;
      ctx.fillStyle = 'rgba(255,146,64,' + (0.4 + 0.45 * fl) + ')';
      ctx.beginPath(); ctx.arc(x + (i % 2 ? 9 : -9), y0 + upH - 2, 2.2 + fl * 1.6, 0, 6.3); ctx.fill();
      ctx.restore();

      // 落在地上的碎块
      ctx.fillStyle = 'rgba(78,92,101,0.6)';
      ctx.fillRect(x - 38 + i * 4, y0 + h - 5, 14 + (i % 3) * 8, 3);
    }
  }

  /* ------- 失守线：防线崩塌后提示「走到这里就输了」 ------- */
  function drawBreachLine(){
    const t = G.time;
    const top = LANE_TOP, bot = LANE_TOP + LANE_H * LANES;
    const pulse = 0.45 + 0.35 * Math.abs(Math.sin(t * 2.4));
    const g = ctx.createLinearGradient(BREACH_LINE_X - 28, 0, BREACH_LINE_X + 28, 0);
    g.addColorStop(0, 'rgba(255,92,77,0)');
    g.addColorStop(0.5, 'rgba(255,92,77,' + (0.12 * pulse) + ')');
    g.addColorStop(1, 'rgba(255,92,77,0)');
    ctx.fillStyle = g; ctx.fillRect(BREACH_LINE_X - 28, top, 56, bot - top);

    ctx.save();
    ctx.strokeStyle = 'rgba(255,92,77,' + (0.32 + 0.3 * pulse) + ')';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(BREACH_LINE_X, top); ctx.lineTo(BREACH_LINE_X, bot); ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(255,138,118,' + (0.55 + 0.4 * pulse) + ')';
    ctx.font = 'bold 12px "Noto Sans SC",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('失 守 线', BREACH_LINE_X, bot + 16);
    ctx.textAlign = 'left';
  }

  /* ------- 右端出怪区 ------- */
  function drawSpawnZone(){
    const t = G.time;
    const top = LANE_TOP, bot = LANE_TOP + LANE_H * LANES;
    ctx.save();
    const g = ctx.createLinearGradient(W - 120, 0, W, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g; ctx.fillRect(W - 120, top, 120, bot - top);
    for(let i = 0; i < LANES; i++){
      const y = LANE_Y[i];
      const a = 0.18 + 0.12 * Math.sin(t * 3 + i);
      ctx.fillStyle = 'rgba(255,92,77,' + a + ')';
      for(let k = 0; k < 3; k++){
        const px = W - 16 - k * 9;
        ctx.beginPath();
        ctx.moveTo(px, y - 8); ctx.lineTo(px - 6, y); ctx.lineTo(px, y + 8);
        ctx.strokeStyle = 'rgba(255,92,77,' + a + ')'; ctx.lineWidth = 2; ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* =========================================================
     实体绘制：士兵
     ========================================================= */
  const OUT = 'rgba(4,8,10,0.88)';
  function ol(w){ ctx.strokeStyle = OUT; ctx.lineWidth = w || 1.6; ctx.stroke(); }

  function drawSoldier(s){
    const t = G.time;
    const bob = s.born > 0 ? Math.sin(t * 22) * 2 : Math.sin(t * 2.0 + s.id) * 1.4;
    const yb = s.y + 36 + bob;
    const x = s.x - s.recoil * 1.8;
    const acc = s.def.accent;

    // 地面聚光
    const lg = ctx.createRadialGradient(s.x, s.y + 30, 2, s.x, s.y + 30, 46);
    lg.addColorStop(0, hexA(acc, 0.18)); lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.ellipse(s.x, s.y + 30, 46, 16, 0, 0, 6.3); ctx.fill();
    // 影子
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(s.x + 3, s.y + 33, 23, 7, 0, 0, 6.3); ctx.fill();

    // 换防模式：标出可替换的位置
    if(G.swapArmed){
      const hit = (G.hoverSoldier === s.id);
      ctx.save();
      ctx.strokeStyle = hit ? '#ffb545' : 'rgba(255,181,69,0.32)';
      ctx.lineWidth = hit ? 2.2 : 1.2;
      ctx.setLineDash([6, 4]);
      pathRR(ctx, s.x - 30, s.y - 54, 60, 94, 6);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(x, yb);
    ctx.scale(1.12, 1.12);
    if(s.key === 'pistol') drawPistolSoldier(0, 0, acc, s);
    else if(s.key === 'gatling') drawGatlingSoldier(0, 0, acc, s);
    else if(s.key === 'heavy') drawHeavySoldier(0, 0, acc, s);
    else drawTankSoldier(0, 0, acc, s);
    ctx.restore();

    // 命中闪白
    if(s.flash > 0.2){
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,140,110,' + (s.flash * 0.22) + ')';
      ctx.beginPath(); ctx.ellipse(x, yb - 24, 24, 34, 0, 0, 6.3); ctx.fill();
      ctx.restore();
    }
    // 血条
    if(s.hp < s.maxHp){
      const w = 44, h = 4, bx = x - w / 2, by = yb - 90;
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
      ctx.fillStyle = s.hp / s.maxHp > 0.4 ? '#7fe3ff' : '#ff7a5c';
      ctx.fillRect(bx, by, w * clamp(s.hp / s.maxHp, 0, 1), h);
    }
  }

  /* ------- 手枪兵 ------- */
  function drawPistolSoldier(x, yb, acc, s){
    // 腿
    ctx.fillStyle = '#22323d';
    pathRR(ctx, x - 12, yb - 36, 10, 32, 2); ctx.fill(); ol(1.4);
    pathRR(ctx, x + 2, yb - 36, 10, 32, 2); ctx.fill(); ol(1.4);
    ctx.fillStyle = '#0d151b';
    pathRR(ctx, x - 14, yb - 7, 13, 7, 2); ctx.fill();
    pathRR(ctx, x + 1, yb - 7, 13, 7, 2); ctx.fill();

    // 躯干
    const tg = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
    tg.addColorStop(0, '#4d8095'); tg.addColorStop(0.55, '#36606f'); tg.addColorStop(1, '#22323c');
    ctx.fillStyle = tg;
    pathRR(ctx, x - 15, yb - 64, 30, 31, 6); ctx.fill(); ol(1.8);
    // 胸甲
    ctx.fillStyle = hexA(acc, 0.30);
    pathRR(ctx, x - 12, yb - 56, 24, 14, 3); ctx.fill();
    ctx.strokeStyle = hexA(acc, 0.75); ctx.lineWidth = 1;
    pathRR(ctx, x - 12, yb - 56, 24, 14, 3); ctx.stroke();
    // 腰带
    ctx.fillStyle = '#131c22';
    ctx.fillRect(x - 15, yb - 30, 30, 4);
    // 顶部轮廓光
    ctx.strokeStyle = hexA(acc, 0.55); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - 13, yb - 60); ctx.quadraticCurveTo(x, yb - 65, x + 13, yb - 60); ctx.stroke();
    // 肩甲
    ctx.fillStyle = '#2c4653';
    ctx.beginPath(); ctx.arc(x - 15, yb - 58, 7, 0, 6.3); ctx.fill(); ol(1.3);
    // 手臂 + 手枪
    ctx.fillStyle = '#3a6172';
    pathRR(ctx, x + 6, yb - 55, 16, 8, 3); ctx.fill(); ol(1.3);
    ctx.fillStyle = '#0c1318';
    pathRR(ctx, x + 18, yb - 53, 16, 8, 2); ctx.fill(); ol(1.3);
    ctx.fillRect(x + 28, yb - 52, 5, 3);
    ctx.fillStyle = hexA(acc, 0.9);
    ctx.fillRect(x + 22, yb - 51, 2, 2);
    // 头
    ctx.fillStyle = '#cba27c';
    ctx.beginPath(); ctx.arc(x + 1, yb - 70, 10, 0, 6.3); ctx.fill(); ol(1.5);
    // 头盔
    ctx.fillStyle = '#1a2630';
    ctx.beginPath(); ctx.arc(x + 1, yb - 72, 10.5, Math.PI * 1.00, Math.PI * 2.08); ctx.fill(); ol(1.5);
    pathRR(ctx, x - 12, yb - 74, 26, 4, 2); ctx.fill(); ol(1.2);
    // 护目镜
    ctx.save();
    ctx.shadowColor = acc; ctx.shadowBlur = 12;
    ctx.fillStyle = acc;
    pathRR(ctx, x + 1, yb - 73, 9, 5, 2); ctx.fill();
    ctx.restore();
  }

  /* ------- 加特林兵 ------- */
  function drawGatlingSoldier(x, yb, acc, s){
    // 腿
    ctx.fillStyle = '#3b3427';
    pathRR(ctx, x - 14, yb - 36, 11, 32, 2); ctx.fill(); ol(1.4);
    pathRR(ctx, x + 1, yb - 36, 11, 32, 2); ctx.fill(); ol(1.4);
    ctx.fillStyle = '#14110c';
    pathRR(ctx, x - 16, yb - 7, 14, 7, 2); ctx.fill();
    pathRR(ctx, x + 1, yb - 7, 14, 7, 2); ctx.fill();
    // 背包
    ctx.fillStyle = '#4a4130';
    pathRR(ctx, x - 26, yb - 60, 14, 28, 3); ctx.fill(); ol(1.4);
    ctx.fillStyle = '#26211a';
    ctx.fillRect(x - 24, yb - 56, 10, 5);
    // 躯干
    const tg = ctx.createLinearGradient(x - 18, 0, x + 18, 0);
    tg.addColorStop(0, '#7b6a45'); tg.addColorStop(0.55, '#57492f'); tg.addColorStop(1, '#2f2819');
    ctx.fillStyle = tg;
    pathRR(ctx, x - 17, yb - 64, 34, 31, 6); ctx.fill(); ol(1.8);
    // 护甲带
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(x - 17, yb - 46, 34, 5);
    ctx.fillStyle = hexA(acc, 0.45);
    ctx.fillRect(x - 17, yb - 54, 34, 3);
    // 弹链
    ctx.fillStyle = '#8b7a4f';
    for(let i = 0; i < 6; i++){
      const bx = x - 15 + i * 4, by = yb - 50 + Math.sin(i * 0.9 + G.time * 7) * 2.4;
      ctx.fillRect(bx, by, 3, 5);
    }
    // 顶部轮廓光
    ctx.strokeStyle = hexA(acc, 0.5); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - 15, yb - 60); ctx.quadraticCurveTo(x, yb - 66, x + 15, yb - 60); ctx.stroke();
    // 加特林
    const spinA = Math.sin(s.spin) * 3;
    ctx.fillStyle = '#4a4f45';
    pathRR(ctx, x + 8, yb - 58, 7, 22, 2); ctx.fill(); ol(1.3);
    ctx.fillStyle = '#171b1b';
    pathRR(ctx, x + 12, yb - 56, 26, 13, 3); ctx.fill(); ol(1.5);
    ctx.fillStyle = '#0a0d0e';
    for(let i = 0; i < 3; i++){
      ctx.fillRect(x + 32, yb - 55 + i * 4 + spinA * 0.4, 15, 2.6);
    }
    ctx.fillStyle = '#2c3130';
    ctx.fillRect(x + 30, yb - 57, 3, 15);
    // 头
    ctx.fillStyle = '#cba27c';
    ctx.beginPath(); ctx.arc(x + 2, yb - 72, 10, 0, 6.3); ctx.fill(); ol(1.5);
    ctx.fillStyle = '#2b261c';
    ctx.beginPath(); ctx.arc(x + 2, yb - 74, 10.5, Math.PI * 1.0, Math.PI * 2.06); ctx.fill(); ol(1.5);
    pathRR(ctx, x - 11, yb - 76, 26, 4, 2); ctx.fill(); ol(1.2);
    ctx.save();
    ctx.shadowColor = acc; ctx.shadowBlur = 14;
    ctx.fillStyle = acc;
    pathRR(ctx, x + 2, yb - 75, 9, 4.5, 2); ctx.fill();
    ctx.restore();
  }

  /* ------- 重甲兵 ------- */
  function drawHeavySoldier(x, yb, acc, s){
    // 腿
    ctx.fillStyle = '#4a2a20';
    pathRR(ctx, x - 17, yb - 36, 14, 32, 2); ctx.fill(); ol(1.4);
    pathRR(ctx, x + 2, yb - 36, 14, 32, 2); ctx.fill(); ol(1.4);
    ctx.fillStyle = '#1b0f0b';
    pathRR(ctx, x - 19, yb - 7, 17, 7, 2); ctx.fill();
    pathRR(ctx, x + 2, yb - 7, 17, 7, 2); ctx.fill();
    // 躯干
    const tg = ctx.createLinearGradient(x - 22, 0, x + 22, 0);
    tg.addColorStop(0, '#9a6248'); tg.addColorStop(0.5, '#6d4030'); tg.addColorStop(1, '#3a201a');
    ctx.fillStyle = tg;
    pathRR(ctx, x - 21, yb - 66, 42, 33, 7); ctx.fill(); ol(1.9);
    // 两块装甲板
    for(const dx of [-19, 1]){
      ctx.fillStyle = '#84513a';
      pathRR(ctx, x + dx, yb - 62, 18, 15, 3); ctx.fill();
      ctx.strokeStyle = hexA(acc, 0.65); ctx.lineWidth = 1.1;
      pathRR(ctx, x + dx, yb - 62, 18, 15, 3); ctx.stroke();
      // 铆钉
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(x + dx + 4, yb - 56, 1.2, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(x + dx + 14, yb - 56, 1.2, 0, 6.3); ctx.fill();
    }
    // 顶部轮廓光
    ctx.strokeStyle = hexA(acc, 0.55); ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x - 19, yb - 62); ctx.quadraticCurveTo(x, yb - 68, x + 19, yb - 62); ctx.stroke();
    // 大护盾
    ctx.fillStyle = '#4a3226';
    pathRR(ctx, x + 15, yb - 66, 13, 50, 6); ctx.fill(); ol(1.6);
    ctx.fillStyle = hexA(acc, 0.3);
    pathRR(ctx, x + 17, yb - 63, 9, 44, 4); ctx.fill();
    ctx.strokeStyle = hexA(acc, 0.85); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 17, yb - 58); ctx.lineTo(x + 26, yb - 46); ctx.lineTo(x + 17, yb - 34); ctx.stroke();
    // 霰弹枪
    ctx.fillStyle = '#100c09';
    pathRR(ctx, x + 17, yb - 50, 28, 8, 2); ctx.fill(); ol(1.4);
    ctx.fillStyle = '#4b423a';
    ctx.fillRect(x + 14, yb - 52, 8, 13);
    // 头盔
    ctx.fillStyle = '#6a4a36';
    ctx.beginPath(); ctx.arc(x + 2, yb - 72, 11.5, 0, 6.3); ctx.fill(); ol(1.6);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(x + 2, yb - 71, 11.5, 0.1, Math.PI - 0.1); ctx.fill();
    ctx.save();
    ctx.shadowColor = acc; ctx.shadowBlur = 14;
    ctx.fillStyle = acc;
    pathRR(ctx, x - 4, yb - 73, 13, 4, 2); ctx.fill();
    ctx.restore();
  }

  /* ------- 坦克兵 ------- */
  function drawTankSoldier(x, yb, acc, s){
    // 履带
    ctx.fillStyle = '#161b1e';
    pathRR(ctx, x - 28, yb - 18, 68, 20, 8); ctx.fill(); ol(1.8);
    ctx.fillStyle = '#384247';
    for(let i = 0; i < 5; i++){
      ctx.beginPath(); ctx.arc(x - 17 + i * 13, yb - 8, 5.5, 0, 6.3); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x - 17 + i * 13, yb - 8, 3.2, 0, 6.3); ctx.stroke();
    }
    // 车体
    const hg = ctx.createLinearGradient(0, yb - 38, 0, yb - 14);
    hg.addColorStop(0, '#6a7d78'); hg.addColorStop(0.5, '#46585a'); hg.addColorStop(1, '#26302f');
    ctx.fillStyle = hg;
    pathRR(ctx, x - 26, yb - 38, 62, 24, 5); ctx.fill(); ol(1.9);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - 26, yb - 22, 62, 4);
    // 炮塔
    ctx.fillStyle = '#4d5f5e';
    ctx.beginPath(); ctx.ellipse(x - 2, yb - 42, 19, 13, 0, Math.PI, 0); ctx.fill(); ol(1.7);
    ctx.fillStyle = '#2b3634';
    ctx.beginPath(); ctx.ellipse(x - 2, yb - 40, 19, 7, 0, 0, 6.3); ctx.fill();
    // 炮管
    ctx.fillStyle = '#1c2426';
    pathRR(ctx, x + 14, yb - 46, 32, 7, 2); ctx.fill(); ol(1.5);
    ctx.fillStyle = '#42514f';
    pathRR(ctx, x + 40, yb - 49, 9, 12, 2); ctx.fill(); ol(1.4);
    // 顶部轮廓光
    ctx.strokeStyle = hexA(acc, 0.5); ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x - 22, yb - 36); ctx.lineTo(x + 30, yb - 36); ctx.stroke();
    // 车灯
    ctx.save();
    ctx.shadowColor = acc; ctx.shadowBlur = 14;
    ctx.fillStyle = acc;
    ctx.fillRect(x - 24, yb - 30, 5, 3);
    ctx.fillRect(x - 24, yb - 22, 5, 3);
    ctx.restore();
    // 天线
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - 20, yb - 44); ctx.lineTo(x - 26, yb - 64); ctx.stroke();
    ctx.fillStyle = hexA(acc, 0.95);
    ctx.beginPath(); ctx.arc(x - 26, yb - 65, 2.2, 0, 6.3); ctx.fill();
  }

  /* =========================================================
     实体绘制：僵尸
     ========================================================= */
  function drawZombie(z){
    const base = z.y + 33;
    const s = z.size * 1.10;
    const sw = Math.sin(z.walk) * (z.moving ? 1 : 0.2);
    const hit = z.flash > 0.35;
    const skinA = hit ? (z.isBoss ? '#c68ea4' : '#bcd79b') : (z.isBoss ? '#b4819a' : '#8fb072');
    const skinB = hit ? (z.isBoss ? '#a06f85' : '#7c9c63') : (z.isBoss ? '#7d4b60' : '#5c7d4b');
    const cloth = hit ? (z.isBoss ? '#5e3140' : '#42533a') : (z.isBoss ? '#451a26' : '#2b3a24');
    const eye = z.isBoss ? '#ff7a4d' : '#ff4438';

    ctx.save();
    ctx.translate(z.x, base);
    ctx.scale(s, s);

    // 地面阴影
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.ellipse(3, 1, 21, 6.5, 0, 0, 6.3); ctx.fill();

    // BOSS 披风（垫在最底层）
    if(z.isBoss){
      ctx.fillStyle = 'rgba(48,12,22,0.92)';
      ctx.beginPath();
      ctx.moveTo(-14, -54); ctx.lineTo(-30, -16); ctx.lineTo(-20, -22); ctx.lineTo(-14, -4);
      ctx.lineTo(-4, -24); ctx.lineTo(6, -6); ctx.lineTo(10, -26);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,122,77,0.25)'; ctx.lineWidth = 1.2; ctx.stroke();

      // 头冠（向后倾斜，垫在头后面）
      for(let i = 0; i < 5; i++){
        ctx.fillStyle = '#2c121b';
        ctx.beginPath();
        ctx.moveTo(-18 + i * 5, -70 - i);
        ctx.lineTo(-27 + i * 5, -92 - i * 3);
        ctx.lineTo(-11 + i * 5, -70 - i);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,122,77,0.45)'; ctx.lineWidth = 1; ctx.stroke();
      }
      // 头冠底座的暖光
      ctx.save();
      ctx.shadowColor = 'rgba(255,110,70,0.7)'; ctx.shadowBlur = 10;
      ctx.strokeStyle = 'rgba(255,150,90,0.55)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-20, -71); ctx.lineTo(6, -76); ctx.stroke();
      ctx.restore();
    }

    // 腿
    ctx.save(); ctx.rotate(sw * 0.16);
    ctx.fillStyle = cloth;
    pathRR(ctx, -12, -28, 9, 28, 2); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.rotate(-sw * 0.16);
    ctx.fillStyle = cloth;
    pathRR(ctx, 1, -28, 9, 28, 2); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#15190f';
    ctx.fillRect(-13, -5, 11, 5); ctx.fillRect(1, -5, 11, 5);

    // 躯干（前倾梯形）
    ctx.save();
    ctx.rotate(-0.10 + sw * 0.05);
    const bg = ctx.createLinearGradient(-16, 0, 16, 0);
    bg.addColorStop(0, skinB); bg.addColorStop(0.6, skinA); bg.addColorStop(1, skinB);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(-13, -26); ctx.lineTo(11, -26); ctx.lineTo(16, -58); ctx.lineTo(-17, -55);
    ctx.closePath(); ctx.fill(); ol(1.8);
    if(z.isBoss){
      ctx.save();
      ctx.shadowColor = 'rgba(255,110,70,0.55)'; ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255,140,95,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-13, -26); ctx.lineTo(11, -26); ctx.lineTo(16, -58); ctx.lineTo(-17, -55);
      ctx.closePath(); ctx.stroke();
      ctx.restore();
    }
    // 破烂衣服
    ctx.fillStyle = cloth;
    ctx.fillRect(-14, -38, 27, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-7, -34, 3, 10); ctx.fillRect(5, -37, 2, 12);
    // 肋骨高光
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-6, -50); ctx.lineTo(-4, -46); ctx.moveTo(2, -50); ctx.lineTo(4, -46); ctx.stroke();

    // 手臂前伸
    const armY = -50 + sw * 3;
    ctx.strokeStyle = skinB; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(9, -54); ctx.quadraticCurveTo(20, armY - 4, 27, armY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, -50); ctx.quadraticCurveTo(15, armY + 2, 24, armY + 8); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(9, -54); ctx.quadraticCurveTo(20, armY - 4, 27, armY); ctx.stroke();
    // 爪子
    ctx.fillStyle = skinA;
    for(let i = 0; i < 3; i++){
      ctx.beginPath(); ctx.ellipse(28 + i * 0.6, armY + i * 2 - 2, 2.2, 3.4, 0.4, 0, 6.3); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(24, armY + 8, 3.6, 0, 6.3); ctx.fill();

    // 头（前伸，小一点）
    const hr = z.isBoss ? 11 : 9.5;
    ctx.fillStyle = skinA;
    ctx.beginPath(); ctx.arc(-8, -64, hr, 0, 6.3); ctx.fill(); ol(1.6);
    // 下颚
    ctx.fillStyle = skinB;
    ctx.beginPath(); ctx.ellipse(-3, -58, 5, 4, -0.2, 0, 6.3); ctx.fill();
    // 眼睛
    ctx.save();
    ctx.shadowColor = eye; ctx.shadowBlur = 14;
    ctx.fillStyle = eye;
    const er = z.isBoss ? 3.2 : 2.6;
    ctx.beginPath(); ctx.arc(-12.5, -67, er, 0, 6.3); ctx.fill();
    ctx.beginPath(); ctx.arc(-4.5, -68, er, 0, 6.3); ctx.fill();
    ctx.restore();
    // 嘴 + 牙
    ctx.fillStyle = '#20100d';
    pathRR(ctx, -14, -59, 10, 3.6, 2); ctx.fill();
    ctx.fillStyle = '#e8e2cb';
    ctx.fillRect(-12, -59, 2, 2.6); ctx.fillRect(-8, -59, 2, 2.6); ctx.fillRect(-4, -59, 2, 2.6);
    // 头顶轮廓光
    ctx.strokeStyle = 'rgba(200,255,170,0.35)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(-8, -65, 9, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.restore();

    // 类型装饰
    if(z.key === 'tiny'){
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.arc(-8, -66, 4.5, 0.2, 1.6); ctx.fill();
    }
    if(z.key === 'runner'){
      ctx.strokeStyle = 'rgba(170,255,120,0.55)'; ctx.lineWidth = 1.5;
      for(let i = 0; i < 3; i++){
        ctx.beginPath(); ctx.moveTo(-26 - i * 7, -38 + i * 7); ctx.lineTo(-40 - i * 9, -38 + i * 7); ctx.stroke();
      }
    }
    if(z.key === 'armor'){
      // 铁头盔 + 肩甲
      ctx.fillStyle = '#55605a';
      ctx.beginPath(); ctx.arc(-8, -66, 11.5, Math.PI * 1.02, Math.PI * 2.05); ctx.fill(); ol(1.5);
      pathRR(ctx, -21, -68, 26, 4, 2); ctx.fill(); ol(1.2);
      ctx.fillStyle = 'rgba(255,92,77,0.7)';
      ctx.fillRect(-16, -69, 7, 2);
      ctx.fillStyle = '#48534d';
      pathRR(ctx, -15, -54, 9, 9, 3); ctx.fill(); ol(1.3);
      pathRR(ctx, 4, -56, 9, 9, 3); ctx.fill(); ol(1.3);
      ctx.fillStyle = '#3e4943';
      pathRR(ctx, -12, -50, 22, 15, 3); ctx.fill(); ol(1.4);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1;
      pathRR(ctx, -12, -50, 22, 15, 3); ctx.stroke();
    }
    if(z.key === 'brute'){
      // 暴君巨尸：厚重肩甲 + 骨刺 + 铁箍
      ctx.fillStyle = '#3b3340';
      pathRR(ctx, -20, -56, 14, 14, 3); ctx.fill(); ol(1.4);
      pathRR(ctx, 7, -58, 14, 14, 3); ctx.fill(); ol(1.4);
      ctx.fillStyle = '#2a232e';
      pathRR(ctx, -15, -34, 31, 12, 3); ctx.fill(); ol(1.3);
      ctx.strokeStyle = 'rgba(220,210,240,0.55)';
      ctx.lineWidth = 2;
      for(let i = 0; i < 3; i++){
        const bx = -14 + i * 11;
        ctx.beginPath(); ctx.moveTo(bx, -58); ctx.lineTo(bx + 3, -74); ctx.lineTo(bx + 7, -58); ctx.closePath();
        ctx.stroke();
      }
      // 胸口熔光
      const bp = 0.6 + 0.4 * Math.sin(G.time * 3);
      ctx.save();
      ctx.shadowColor = '#ff7a4d'; ctx.shadowBlur = 18 * bp;
      ctx.fillStyle = 'rgba(255,140,90,' + (0.45 + 0.4 * bp) + ')';
      ctx.beginPath(); ctx.arc(-1, -45, 6.5, 0, 6.3); ctx.fill();
      ctx.restore();
    }
    if(z.key === 'spitter'){
      // 喷毒僵尸：背上鼓包 + 口部毒液
      ctx.fillStyle = '#3f5b2e';
      ctx.beginPath(); ctx.ellipse(-14, -44, 9, 13, -0.3, 0, 6.3); ctx.fill(); ol(1.3);
      const sg = ctx.createRadialGradient(-14, -46, 1, -14, -46, 10);
      sg.addColorStop(0, 'rgba(190,255,120,0.75)'); sg.addColorStop(1, 'rgba(120,200,70,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(-14, -46, 10, 0, 6.3); ctx.fill();
      const mouthGlow = 0.4 + 0.6 * Math.abs(Math.sin(G.time * 4 + z.id));
      ctx.save();
      ctx.shadowColor = '#9dff70'; ctx.shadowBlur = 10 * mouthGlow;
      ctx.fillStyle = 'rgba(180,255,120,' + (0.35 + 0.45 * mouthGlow) + ')';
      ctx.beginPath(); ctx.arc(-12, -59, 3.4, 0, 6.3); ctx.fill();
      ctx.restore();
    }
    if(z.isBoss){
      // 肩甲尖刺
      ctx.fillStyle = '#3a1a24';
      for(const sx of [-16, 10]){
        ctx.beginPath(); ctx.moveTo(sx, -56); ctx.lineTo(sx + 6, -74); ctx.lineTo(sx + 12, -56); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      // 胸口核心
      const pulse = 0.6 + 0.4 * Math.sin(G.time * 4);
      ctx.save();
      ctx.shadowColor = '#ff3b3b'; ctx.shadowBlur = 24 * pulse;
      ctx.fillStyle = 'rgba(255,70,60,' + (0.65 + 0.3 * pulse) + ')';
      ctx.beginPath(); ctx.arc(-1, -44, 9.5, 0, 6.3); ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 血条
    if(z.hp < z.maxHp && !z.isBoss){
      const w = 46 * s, h = 4;
      const bx = z.x - w / 2, by = z.y + 16 - 92 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
      ctx.fillStyle = z.hp / z.maxHp > 0.45 ? '#8ee06a' : '#ffb545';
      ctx.fillRect(bx, by, w * clamp(z.hp / z.maxHp, 0, 1), h);
    }
  }

  /* ------- 酸液弹（喷毒僵尸隔墙攻击） ------- */
  function drawSpits(){
    for(const sp of G.spits){
      const k = clamp(sp.t / sp.dur, 0, 1);
      const px = sp.x + (sp.tx - sp.x) * k;
      const py = sp.y + (sp.ty - sp.y) * k - Math.sin(k * Math.PI) * 54;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // 拖尾
      for(let i = 1; i <= 4; i++){
        const kk = Math.max(0, k - i * 0.055);
        const tx2 = sp.x + (sp.tx - sp.x) * kk;
        const ty2 = sp.y + (sp.ty - sp.y) * kk - Math.sin(kk * Math.PI) * 54;
        ctx.fillStyle = 'rgba(150,255,110,' + (0.28 - i * 0.055) + ')';
        ctx.beginPath(); ctx.arc(tx2, ty2, 5.2 - i * 0.9, 0, 6.3); ctx.fill();
      }
      // 酸液球
      const g = ctx.createRadialGradient(px, py, 0, px, py, 11);
      g.addColorStop(0, 'rgba(225,255,185,0.95)');
      g.addColorStop(0.45, 'rgba(140,235,85,0.7)');
      g.addColorStop(1, 'rgba(80,170,45,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, 11, 0, 6.3); ctx.fill();
      ctx.restore();
    }
  }

  /* =========================================================
     子弹 / 粒子 / 天气
     ========================================================= */
  function drawBullet(b){
    if(b.type === 'tracer'){
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(b.x - 34, 0, b.x + 4, 0);
      g.addColorStop(0, 'rgba(127,227,255,0)'); g.addColorStop(1, 'rgba(200,250,255,0.95)');
      ctx.strokeStyle = g; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(b.x - 34, b.y); ctx.lineTo(b.x + 2, b.y); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(b.x + 2, b.y, 2.2, 0, 6.3); ctx.fill();
      ctx.restore();
    } else if(b.type === 'gatling'){
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(b.x - 20, 0, b.x + 2, 0);
      g.addColorStop(0, 'rgba(255,181,69,0)'); g.addColorStop(1, 'rgba(255,232,160,0.95)');
      ctx.strokeStyle = g; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(b.x - 20, b.y); ctx.lineTo(b.x + 2, b.y); ctx.stroke();
      ctx.restore();
    } else if(b.type === 'pellet'){
      ctx.fillStyle = 'rgba(255,180,130,0.9)';
      ctx.beginPath(); ctx.arc(b.x, b.y, 2.4, 0, 6.3); ctx.fill();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,140,90,0.35)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    } else if(b.type === 'shell'){
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,181,69,0.55)';
      ctx.beginPath(); ctx.arc(b.x - 10, b.y, 9, 0, 6.3); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffe9b0';
      pathRR(ctx, b.x - 8, b.y - 3.5, 16, 7, 3); ctx.fill();
      ctx.fillStyle = '#8a5a20';
      ctx.fillRect(b.x - 2, b.y - 2, 6, 4);
    }
  }

  function drawParticles(){
    for(const p of G.parts){
      const a = clamp(p.life / p.maxLife, 0, 1);
      if(p.type === 'spark'){
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color || '#ffd166';
        ctx.globalAlpha = a;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.8), 0, 6.3); ctx.fill();
        ctx.restore();
      } else if(p.type === 'goo'){
        ctx.fillStyle = p.color || '#7da35a';
        ctx.globalAlpha = a * 0.9;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size, p.size * 0.8, 0, 0, 6.3); ctx.fill();
        ctx.globalAlpha = 1;
      } else if(p.type === 'ring'){
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color || '#ffffff';
        ctx.globalAlpha = a * 0.6;
        ctx.lineWidth = 1.6 + a * 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - a) + 4, 0, 6.3); ctx.stroke();
        ctx.restore();
      } else if(p.type === 'flash'){
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 2.6);
        g.addColorStop(0, hexA('#ffffff', 0.9 * a));
        g.addColorStop(0.4, hexA(p.color || '#ffb545', 0.55 * a));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 2.6, 0, 6.3); ctx.fill();
        ctx.restore();
      } else if(p.type === 'smoke'){
        ctx.save();
        ctx.globalAlpha = a * 0.55;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        g.addColorStop(0, p.color || 'rgba(70,70,70,0.7)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.3); ctx.fill();
        ctx.restore();
      } else if(p.type === 'text'){
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = '700 ' + (p.size || 14) + 'px "Barlow Condensed","Noto Sans SC",sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color || '#fff';
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }
    }
  }

  function drawWeather(){
    const th = G.theme; if(!th) return;
    ctx.save();
    if(th.weather === 'rain'){
      ctx.strokeStyle = 'rgba(170,215,240,0.32)'; ctx.lineWidth = 1;
      for(const p of G.weather){
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 5, p.y + p.len); ctx.stroke();
      }
    } else if(th.weather === 'snow'){
      for(const p of G.weather){
        ctx.fillStyle = 'rgba(230,246,255,' + (0.4 + 0.4 * Math.abs(Math.sin(p.sw))) + ')';
        ctx.beginPath(); ctx.arc(p.x + Math.sin(p.sw) * 4, p.y, p.r, 0, 6.3); ctx.fill();
      }
    } else if(th.weather === 'dust'){
      ctx.strokeStyle = 'rgba(255,207,116,0.16)'; ctx.lineWidth = 2;
      for(const p of G.weather){
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + p.len, p.y + 3); ctx.stroke();
      }
    } else if(th.weather === 'toxic'){
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for(const p of G.weather){
        ctx.fillStyle = 'rgba(166,255,107,0.22)';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.3); ctx.fill();
      }
      ctx.restore();
    } else {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for(const p of G.weather){
        const a = 0.3 + 0.5 * Math.abs(Math.sin(p.seed + G.time * 2));
        ctx.fillStyle = 'rgba(255,122,77,' + a + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.3); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /* ------- 投放预览 ------- */
  function drawDeployGhost(){
    if(G.phase !== 'playing' || !G.sel || G.hoverLane < 0 || G.swapArmed) return;
    const def = SOLDIERS[G.sel];
    const lane = G.hoverLane;
    const used = G.soldiers.filter(s => s.lane === lane).map(s => s.slot);
    let slot = -1;
    for(let i = 0; i < SLOTS.length; i++){ if(used.indexOf(i) < 0){ slot = i; break; } }
    const y = LANE_Y[lane];
    const can = slot >= 0 && G.energy >= def.cost;

    // 投放位标记
    for(let i = 0; i < SLOTS.length; i++){
      const x = SLOTS[i], occupied = used.indexOf(i) >= 0;
      ctx.save();
      ctx.translate(x, y + 3);
      ctx.strokeStyle = occupied ? 'rgba(255,255,255,0.15)' : hexA(def.accent, 0.7);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-9, 0); ctx.lineTo(0, -6); ctx.lineTo(9, 0); ctx.lineTo(0, 6); ctx.closePath();
      ctx.stroke();
      if(i === slot && can){
        ctx.fillStyle = hexA(def.accent, 0.3);
        ctx.fill();
      }
      ctx.restore();
    }
    // 幽灵轮廓
    if(slot >= 0 && can){
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = def.accent;
      ctx.lineWidth = 1.5;
      pathRR(ctx, SLOTS[slot] - 26, y - 58, 52, 90, 6);
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ------- 屏幕特效 ------- */
  function drawOverlayFx(){
    // 暗角
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.72)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    // 顶部渐变（HUD 底衬）
    const tg = ctx.createLinearGradient(0, 0, 0, 150);
    tg.addColorStop(0, 'rgba(4,8,11,0.9)'); tg.addColorStop(1, 'rgba(4,8,11,0)');
    ctx.fillStyle = tg; ctx.fillRect(0, 0, W, 150);

    // 基地危险红边
    if(G.phase === 'playing' || G.phase === 'result'){
      const pct = G.baseMax ? G.baseHp / G.baseMax : 1;
      if(pct < 0.4){
        const a = (0.35 - pct * 0.4) + 0.18 * Math.sin(G.time * 5);
        const rg = ctx.createLinearGradient(0, 0, 220, 0);
        rg.addColorStop(0, 'rgba(255,60,45,' + Math.max(0, 0.34 + a) + ')');
        rg.addColorStop(1, 'rgba(255,60,45,0)');
        ctx.fillStyle = rg; ctx.fillRect(0, 0, 220, H);
      }
    }

    // 白闪
    if(G.whiteFlash > 0){
      ctx.fillStyle = 'rgba(255,255,255,' + (G.whiteFlash * 0.55) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    // 爆炸橙闪
    if(G.flash > 0){
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,120,60,' + (G.flash * 0.3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // 扫描线
    ctx.save();
    ctx.globalAlpha = 0.045;
    ctx.fillStyle = '#000';
    for(let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    ctx.restore();
  }

  app.Render = {
    buildBackdrop: buildBackdrop,
    bgCanvas: bgCanvas,
    DPR: DPR,
    canvas: cv,
    render: render
  };
})(window);

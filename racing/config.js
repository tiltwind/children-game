/* 霓虹狂飙 · 尺寸、规则参数与关卡数据 */
(function (global) {
  "use strict";

  var app = global.Racing = {};

  /* ---------------- 基础常量 ---------------- */
  var W = 1280;
  var H = 720;
  var CAR_Y = 556;
  var ROAD_HALF = 248;
  var VIEW_AHEAD = 1250;
  var M_PER_PX = 4;      // 世界像素 → 显示米数
  var KMH = 0.85;        // 世界像素/秒 → 显示 km/h
  /* ---------------- 数据：路面 ---------------- */
  var SURFACES = [
    {
      id: 'asphalt', name: '沥青高架', tag: '均衡',
      grip: 1.0, speed: 1.0,
      note: '标准的城市高架：抓地稳、弯道好读，第一次跑就从这里开始。',
      colors: {
        terrain: '#1b120c', terrainFar: '#251811', terrainNear: '#100a07',
        road: '#2c221a', roadFar: '#3a2a20', roadNear: '#221a14',
        lane: '#e9c98d', edge: '#ffc25a', glow: '#ff9a2e',
        stripe1: '#cfa976', stripe2: '#7f3a1e',
        prop: '#33231a', accent: '#ffb03a'
      }
    },
    {
      id: 'sand', name: '赤沙公路', tag: '低抓地',
      grip: 0.8, speed: 0.96,
      note: '沙面咬不住胎：转向会往外滑，路肩也更黏，适合练反打方向。',
      colors: {
        terrain: '#2b1a0f', terrainFar: '#3a2413', terrainNear: '#1a0f08',
        road: '#6a4728', roadFar: '#7d5733', roadNear: '#5a3b21',
        lane: '#ffe2a8', edge: '#ffcf6a', glow: '#ff9a3c',
        stripe1: '#dcb98a', stripe2: '#74401f',
        prop: '#3d2715', accent: '#ffb75e'
      }
    },
    {
      id: 'snow', name: '霜峰雪道', tag: '最滑',
      grip: 0.66, speed: 0.94,
      note: '雪面像抹了油：车尾会飘出去，靠漂移反而更稳，也更容易叠加分。',
      colors: {
        terrain: '#182028', terrainFar: '#222b34', terrainNear: '#101820',
        road: '#3e4750', roadFar: '#4c5862', roadNear: '#333c45',
        lane: '#eaf6fa', edge: '#bfe9ff', glow: '#7fd8ff',
        stripe1: '#e8f6fb', stripe2: '#476270',
        prop: '#243039', accent: '#9fe6ff'
      }
    },
    {
      id: 'metal', name: '霓虹钢板', tag: '最强抓地',
      grip: 1.12, speed: 1.06,
      note: '赛道拼钢板，胎一咬就住：转向最灵、速度上限最高，适合冲纪录。',
      colors: {
        terrain: '#140d0f', terrainFar: '#1e1416', terrainNear: '#0c0708',
        road: '#261b1d', roadFar: '#332426', roadNear: '#1d1415',
        lane: '#7ef0c0', edge: '#3ef0c0', glow: '#3ef0c0',
        stripe1: '#8ff5cf', stripe2: '#1d3c37',
        prop: '#2a1a1d', accent: '#5fe0c0'
      }
    }
  ];

  /* ---------------- 数据：赛车 ---------------- */
  var CARS = [
    {
      id: 'gt', name: '疾风 GT', tag: '均衡', color: '#f0c070', accent: '#ff8a3c',
      speed: 1.0, accel: 1.0, grip: 1.0, armor: 3, drift: 1.0,
      desc: '起步就有好手感，容错最高。'
    },
    {
      id: 'v12', name: '闪电 V12', tag: '极速', color: '#7ef0d0', accent: '#3ef0c0',
      speed: 1.16, accel: 1.14, grip: 0.86, armor: 2, drift: 1.1,
      desc: '最快也最脆，靠躲不靠撞。'
    },
    {
      id: 't9', name: '铁壁 T-9', tag: '耐撞', color: '#d98c4a', accent: '#ffb03a',
      speed: 0.92, accel: 0.88, grip: 1.05, armor: 4, drift: 0.95,
      desc: '慢半拍，但能多扛一次撞击。'
    },
    {
      id: 'rx', name: '漂移王 RX', tag: '操控', color: '#ff6b74', accent: '#ff9aa2',
      speed: 0.98, accel: 0.94, grip: 1.28, armor: 3, drift: 1.5,
      desc: '转向最灵，漂移分数 1.5 倍。'
    }
  ];

  /* ---------------- 数据：赛段 ---------------- */
  var LEVELS = [
    { name: '热身赛', sub: 'NIGHT CITY · 城市霓虹', dist: 6000, weather: 'none', amp: 150, gap: 820, par: 10200,
      desc: '熟悉弯道、星币和氮气。' },
    { name: '逆风赛', sub: 'SANDSTORM · 赤沙风口', dist: 7000, weather: 'wind', amp: 168, gap: 760, par: 11300,
      desc: '侧风会把车推向路肩，记得反打方向。' },
    { name: '结霜赛', sub: 'FROST PASS · 霜峰山道', dist: 8000, weather: 'frost', amp: 178, gap: 710, par: 12400,
      desc: '路面结霜，冰斑会让车轮打滑。' },
    { name: '雨战', sub: 'RAIN OVERPASS · 雨夜高架', dist: 9000, weather: 'rain', amp: 176, gap: 670, par: 13500,
      desc: '雨幕压视野，水坑会拖慢车速。' },
    { name: '极速赛', sub: 'REDLINE · 限速解除', dist: 10000, weather: 'speed', amp: 188, gap: 610, par: 14600,
      desc: '限速解除，路更窄，卡车也更快。' },
    { name: '冠军赛', sub: 'CHAMPION · 终局追击', dist: 11000, weather: 'champion', amp: 200, gap: 560, par: 15700,
      desc: '全机制叠加，后方追兵还会抛油桶。' }
  ];
  /* ---------------- 实体 ---------------- */
  var KINDS = {
    cone: { w: 38, h: 44, damage: 1 },
    barrel: { w: 46, h: 54, damage: 1 },
    barrier: { w: 190, h: 38, damage: 1 },
    truck: { w: 116, h: 150, damage: 1, vs: 150 },
    rock: { w: 76, h: 64, damage: 1 },
    snow: { w: 104, h: 48, damage: 0, slow: 0.5 },
    puddle: { w: 150, h: 96, damage: 0, slow: 0.34, slip: 1 },
    ice: { w: 150, h: 100, damage: 0, slip: 1 },
    boost: { w: 84, h: 64, damage: 0, pad: 1 },
    coin: { w: 26, h: 26, damage: 0 },
    nitro: { w: 34, h: 44, damage: 0 },
    heart: { w: 30, h: 30, damage: 0 },
    shield: { w: 34, h: 34, damage: 0 },
    gate: { w: 110, h: 60, damage: 0, gate: 1 }
  };

  app.Config = {
    LEVELS: LEVELS,
    CARS: CARS,
    SURFACES: SURFACES,
    W: W,
    M_PER_PX: M_PER_PX,
    CAR_Y: CAR_Y,
    KINDS: KINDS,
    VIEW_AHEAD: VIEW_AHEAD,
    ROAD_HALF: ROAD_HALF,
    H: H,
    KMH: KMH
  };
})(window);

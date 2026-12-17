/* 钢铁防线 · 尺寸、规则参数与关卡数据 */
(function (global) {
  "use strict";

  const app = global.Defense = {};

  /* =========================================================
     钢铁防线 · 士兵打僵尸
     ========================================================= */
  const W = 1280, H = 720;
  const LANES = 5, LANE_TOP = 150, LANE_H = 92;
  const WALL_X0 = 760;           // 防线初始位置：枪手在它内侧（左侧），僵尸在它外侧（右侧）
  const WALL_STEP = 62;          // 每次推进的距离
  const WALL_STEP_MAX = 3;       // 一局最多推进三次
  const PUSH_COSTS = [70, 100, 130];   // 三次推进分别消耗的能量
  const SLOW_PER_PX = 0.0013;    // 推进距离每 1px，僵尸减速约 0.13%（三次共约 -24%）
  const SPAWN_X = 1195;          // 僵尸出生点（画面右端）
  const BREACH_LINE_X = 150;     // 失守线：防线崩塌后，僵尸走到这里（最左侧指挥所前沿）才算真的输
  const SLOTS = [200, 300, 400, 500, 590]; // 每条赛道五个投放位，全部在防线内侧（越靠右离墙越近）
  const LANE_Y = Array.from({length: LANES}, (_, i) => LANE_TOP + LANE_H * i + LANE_H / 2);
  /* ---------------- 士兵数据（全部守在防线内侧） ---------------- */
  const SOLDIERS = {
    pistol: {key:'pistol', name:'手枪兵', en:'PISTOL', cost:30, hp:110, rate:0.34, dmg:20, range:900,
             accent:'#7fe3ff', desc:'便宜灵活，前中期主力'},
    gatling:{key:'gatling', name:'加特林兵', en:'GATLING', cost:110, hp:150, rate:0.05, dmg:14, range:900,
             accent:'#ffb845', desc:'高射速弹幕，专清小不点'},
    heavy:  {key:'heavy', name:'重甲兵', en:'HEAVY', cost:150, hp:700, rate:0.58, dmg:52, pellets:4, range:780,
             accent:'#ff7a5c', desc:'霰弹近防，扛住墙前血线'},
    tank:   {key:'tank', name:'坦克兵', en:'TANK', cost:240, hp:900, rate:1.7, dmg:300, range:950, splash:160,
             accent:'#ffd166', desc:'炮弹溅射，成片杀伤'}
  };
  const ORDER = ['pistol','gatling','heavy','tank'];

  /* ---------------- 僵尸数据（整体加强，新增暴君与喷毒） ---------------- */
  const ZOMBIES = {
    tiny:   {name:'小不点',   hp:120,  speed:96,  dps:6, size:0.72, score:15,  color:'#4e6f42'},
    walker: {name:'普通僵尸', hp:330,  speed:74,  dps:10, size:1.0,  score:25,  color:'#43603c'},
    runner: {name:'疾走僵尸', hp:240,  speed:158, dps:8, size:0.98, score:30,  color:'#5b7245'},
    armor:  {name:'重甲僵尸', hp:1050, speed:58,  dps:16, size:1.2,  score:60,  color:'#3a5040'},
    brute:  {name:'暴君巨尸', hp:2600, speed:46,  dps:30, size:1.75, score:150, color:'#4a3b52'},
    spitter:{name:'喷毒僵尸', hp:520,  speed:70,  dps:8,  size:1.0,  score:70,  color:'#4f6b3a',
             ranged:300, spitDmg:28, spitCd:3.2},
    boss:   {name:'尸王',     hp:12000, speed:50, dps:45, size:2.30, score:500, color:'#5a3a4a'}
  };

  /* ---------------- 场景主题 ---------------- */
  const THEMES = {
    city:      {sky:['#0a1420','#182b3d','#2b4459'], ground:['#1a232b','#0b1015'], accent:'#ffb545',
                neon:['#ff5fa2','#5ff0ff','#ffd166'], weather:'rain', name:'夜雨霓虹'},
    desert:    {sky:['#3a2417','#6d4726','#b07a3c'], ground:['#33241a','#170f0a'], accent:'#ffcf74',
                neon:['#ff9a3c','#ffd166'], weather:'dust', name:'沙暴公路'},
    snow:      {sky:['#0d1a28','#22405c','#5d809f'], ground:['#28394a','#131b25'], accent:'#bfe9ff',
                neon:['#9fe4ff','#dff3ff'], weather:'snow', name:'极寒雪原'},
    factory:   {sky:['#0e1712','#193022','#2f4a2c'], ground:['#1c2418','#0c100a'], accent:'#a6ff6b',
                neon:['#a6ff6b','#ffd166'], weather:'toxic', name:'生化工厂'},
    fortress:  {sky:['#1c0a11','#3b1320','#6b1e28'], ground:['#231016','#0e0609'], accent:'#ff7a4d',
                neon:['#ff5c4d','#ffb545'], weather:'ember', name:'极夜要塞'},
    metro:     {sky:['#05080d','#0c131b','#182533'], ground:['#131a22','#080c11'], accent:'#8fe0ff',
                neon:['#8fe0ff','#ffd166','#ff5c4d'], weather:'dust', name:'地下隧道'},
    swamp:     {sky:['#0a1410','#16301f','#2f5334'], ground:['#16241a','#080e0a'], accent:'#9dff70',
                neon:['#9dff70','#c8ff9a'], weather:'toxic', name:'腐蚀沼泽'},
    steel:     {sky:['#160c08','#3a1a0d','#7a3412'], ground:['#24150e','#0c0705'], accent:'#ffc266',
                neon:['#ffb545','#ff6a2a'], weather:'ember', name:'熔钢绝境'}
  };

  /* ---------------- 关卡（8 个战场，强度逐关爬升） ---------------- */
  const LEVELS = [
    { id:1, name:'城市废墟', theme:'city', tag:'SECTOR 01', energy:420, rate:18, baseHp:4300, hpMul:1.00, spdMul:1.00,
      waves:[
        {gap:8, groups:[{type:'tiny', count:12, span:10}]},
        {gap:8, groups:[{type:'tiny', count:16, span:10},{type:'walker', count:4, span:6}]},
        {gap:8, groups:[{type:'walker', count:10, span:9},{type:'tiny', count:16, span:9}]},
        {gap:6, groups:[{type:'walker', count:12, span:10},{type:'tiny', count:20, span:8},{type:'armor', count:1, span:1}]}
      ]},
    { id:2, name:'沙暴公路', theme:'desert', tag:'SECTOR 02', energy:460, rate:20, baseHp:4800, hpMul:1.12, spdMul:1.04,
      waves:[
        {gap:9, groups:[{type:'tiny', count:18, span:9},{type:'walker', count:6, span:6}]},
        {gap:9, groups:[{type:'walker', count:12, span:9},{type:'runner', count:8, span:6},{type:'spitter', count:1, span:1}]},
        {gap:9, groups:[{type:'tiny', count:24, span:8},{type:'walker', count:12, span:9},{type:'spitter', count:2, span:6}]},
        {gap:8, groups:[{type:'runner', count:12, span:7},{type:'armor', count:2, span:3},{type:'tiny', count:16, span:8}]},
        {gap:6, groups:[{type:'walker', count:20, span:11},{type:'armor', count:3, span:4},{type:'runner', count:12, span:7},{type:'spitter', count:3, span:6}]}
      ]},
    { id:3, name:'极寒雪原', theme:'snow', tag:'SECTOR 03', energy:500, rate:22, baseHp:5300, hpMul:1.24, spdMul:1.07,
      waves:[
        {gap:9, groups:[{type:'walker', count:14, span:9}]},
        {gap:9, groups:[{type:'tiny', count:28, span:9},{type:'spitter', count:2, span:6},{type:'walker', count:8, span:6}]},
        {gap:9, groups:[{type:'runner', count:14, span:7},{type:'armor', count:3, span:4},{type:'spitter', count:2, span:2}]},
        {gap:9, groups:[{type:'brute', count:1, span:1},{type:'walker', count:20, span:11},{type:'tiny', count:20, span:9}]},
        {gap:9, groups:[{type:'armor', count:5, span:6},{type:'runner', count:16, span:9},{type:'spitter', count:3, span:6}]},
        {gap:6, groups:[{type:'walker', count:26, span:12},{type:'brute', count:2, span:8},{type:'armor', count:4, span:5}]}
      ]},
    { id:4, name:'生化工厂', theme:'factory', tag:'SECTOR 04', energy:540, rate:24, baseHp:5750, hpMul:1.38, spdMul:1.10,
      waves:[
        {gap:9, groups:[{type:'tiny', count:26, span:8},{type:'spitter', count:2, span:2}]},
        {gap:9, groups:[{type:'walker', count:16, span:10},{type:'runner', count:12, span:7},{type:'spitter', count:3, span:7}]},
        {gap:9, groups:[{type:'armor', count:4, span:5},{type:'brute', count:1, span:1},{type:'walker', count:18, span:10}]},
        {gap:9, groups:[{type:'runner', count:20, span:9},{type:'tiny', count:26, span:10},{type:'spitter', count:3, span:5}]},
        {gap:9, groups:[{type:'armor', count:6, span:7},{type:'walker', count:24, span:12},{type:'brute', count:2, span:8}]},
        {gap:9, groups:[{type:'runner', count:22, span:10},{type:'armor', count:5, span:6},{type:'spitter', count:4, span:7}]},
        {gap:6, groups:[{type:'brute', count:3, span:9},{type:'walker', count:28, span:12},{type:'runner', count:16, span:9},{type:'armor', count:5, span:5}]}
      ]},
    { id:5, name:'极夜要塞', theme:'fortress', tag:'SECTOR 05', energy:600, rate:26, baseHp:6900, hpMul:1.55, spdMul:1.13,
      waves:[
        {gap:9, groups:[{type:'tiny', count:26, span:9},{type:'walker', count:10, span:7}]},
        {gap:9, groups:[{type:'runner', count:18, span:9},{type:'walker', count:14, span:10},{type:'spitter', count:2, span:2}]},
        {gap:9, groups:[{type:'armor', count:5, span:6},{type:'tiny', count:24, span:9},{type:'brute', count:1, span:1}]},
        {gap:9, groups:[{type:'walker', count:22, span:12},{type:'runner', count:16, span:9},{type:'armor', count:5, span:4, lane:'rand', focus:true}]},
        {gap:9, groups:[{type:'brute', count:2, span:8},{type:'armor', count:6, span:9},{type:'spitter', count:3, span:8}]},
        {gap:9, groups:[{type:'walker', count:26, span:12},{type:'armor', count:5, span:7},{type:'tiny', count:24, span:10},{type:'runner', count:18, span:7, lane:'rand', focus:true}]},
        {gap:7, boss:true, groups:[{type:'boss', count:1, span:1},{type:'brute', count:2, span:10},{type:'tiny', count:24, span:10},{type:'spitter', count:3, span:8}]}
      ]},
    { id:6, name:'地下隧道', theme:'metro', tag:'SECTOR 06', energy:620, rate:28, baseHp:7100, hpMul:1.70, spdMul:1.16,
      waves:[
        {gap:9, groups:[{type:'runner', count:18, span:9}]},
        {gap:9, groups:[{type:'walker', count:16, span:10},{type:'spitter', count:3, span:6}]},
        {gap:9, groups:[{type:'armor', count:5, span:7},{type:'tiny', count:24, span:9},{type:'brute', count:1, span:1}]},
        {gap:9, groups:[{type:'runner', count:20, span:10},{type:'walker', count:18, span:12},{type:'armor', count:4, span:5}]},
        {gap:9, groups:[{type:'brute', count:2, span:9},{type:'spitter', count:4, span:9},{type:'armor', count:6, span:10}]},
        {gap:9, groups:[{type:'walker', count:26, span:12},{type:'runner', count:20, span:9},{type:'tiny', count:26, span:10},{type:'brute', count:2, span:8}]},
        {gap:9, groups:[{type:'armor', count:8, span:11},{type:'runner', count:22, span:10},{type:'spitter', count:4, span:8}]},
        {gap:6, groups:[{type:'brute', count:3, span:10},{type:'walker', count:28, span:12},{type:'armor', count:6, span:8},{type:'runner', count:18, span:8}]}
      ]},
    { id:7, name:'腐蚀沼泽', theme:'swamp', tag:'SECTOR 07', energy:660, rate:30, baseHp:8600, hpMul:1.85, spdMul:1.18,
      waves:[
        {gap:9, groups:[{type:'tiny', count:26, span:9},{type:'spitter', count:3, span:3}]},
        {gap:9, groups:[{type:'walker', count:18, span:10},{type:'brute', count:1, span:1},{type:'spitter', count:3, span:5}]},
        {gap:9, groups:[{type:'runner', count:20, span:9},{type:'armor', count:5, span:7}]},
        {gap:9, groups:[{type:'brute', count:2, span:8},{type:'walker', count:20, span:12},{type:'spitter', count:3, span:9}]},
        {gap:9, groups:[{type:'armor', count:8, span:10},{type:'tiny', count:28, span:10},{type:'runner', count:20, span:9}]},
        {gap:9, groups:[{type:'brute', count:3, span:10},{type:'walker', count:25, span:12},{type:'armor', count:7, span:8}]},
        {gap:9, groups:[{type:'runner', count:22, span:10},{type:'spitter', count:4, span:10},{type:'armor', count:8, span:9},{type:'brute', count:2, span:8}]},
        {gap:6, boss:true, groups:[{type:'boss', count:1, span:1},{type:'brute', count:4, span:12},{type:'tiny', count:28, span:11},{type:'armor', count:8, span:9},{type:'spitter', count:4, span:9}]}
      ]},
    { id:8, name:'熔钢绝境', theme:'steel', tag:'SECTOR 08 · FINAL', energy:720, rate:34, baseHp:10400, hpMul:2.00, spdMul:1.22,
      waves:[
        {gap:9, groups:[{type:'walker', count:20, span:10},{type:'spitter', count:3, span:6}]},
        {gap:9, groups:[{type:'runner', count:22, span:9},{type:'armor', count:5, span:8}]},
        {gap:9, groups:[{type:'tiny', count:28, span:10},{type:'armor', count:7, span:9},{type:'spitter', count:4, span:10}]},
        {gap:9, groups:[{type:'brute', count:3, span:10},{type:'walker', count:26, span:12},{type:'runner', count:22, span:10}]},
        {gap:9, groups:[{type:'armor', count:9, span:11},{type:'spitter', count:4, span:10},{type:'brute', count:3, span:9}]},
        {gap:9, groups:[{type:'walker', count:28, span:12},{type:'runner', count:26, span:10},{type:'tiny', count:32, span:11},{type:'armor', count:7, span:7}]},
        {gap:9, groups:[{type:'brute', count:3, span:12},{type:'armor', count:9, span:10},{type:'spitter', count:4, span:9}]},
        {gap:9, groups:[{type:'runner', count:28, span:11},{type:'armor', count:10, span:11},{type:'brute', count:4, span:10},{type:'walker', count:24, span:11}]},
        {gap:6, boss:true, groups:[{type:'boss', count:1, span:1},{type:'brute', count:5, span:12},{type:'tiny', count:32, span:11},{type:'armor', count:8, span:10},{type:'spitter', count:4, span:10}]}
      ]}
  ];

  app.Config = {
    W: W,
    H: H,
    WALL_X0: WALL_X0,
    LEVELS: LEVELS,
    LANES: LANES,
    THEMES: THEMES,
    SOLDIERS: SOLDIERS,
    SLOTS: SLOTS,
    LANE_Y: LANE_Y,
    WALL_STEP_MAX: WALL_STEP_MAX,
    PUSH_COSTS: PUSH_COSTS,
    WALL_STEP: WALL_STEP,
    ZOMBIES: ZOMBIES,
    SPAWN_X: SPAWN_X,
    BREACH_LINE_X: BREACH_LINE_X,
    SLOW_PER_PX: SLOW_PER_PX,
    ORDER: ORDER,
    LANE_TOP: LANE_TOP,
    LANE_H: LANE_H
  };
})(window);

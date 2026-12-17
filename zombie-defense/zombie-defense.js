(function(){
"use strict";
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

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const DPR = Math.min(2, window.devicePixelRatio || 1);
cv.width = W * DPR; cv.height = H * DPR;
ctx.scale(DPR, DPR);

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

/* =========================================================
   全局状态
   ========================================================= */
const G = {
  phase:'menu', lvIdx:0, level:null, theme:null,
  energy:0, baseHp:0, baseMax:0,
  soldiers:[], zombies:[], bullets:[], parts:[], queue:[], qi:0,
  t:0, shake:0, flash:0, whiteFlash:0, gatePaused:false,
  kills:0, score:0, sel:null, boss:null,
  waveNow:1, waveTotal:1, winTimer:0, loseTimer:0,
  weather:[], uid:1, hoverLane:-1, hoverSoldier:null, time:0,
  wallX:WALL_X0, pushUsed:0, items:{swap:3, repair:3}, swapArmed:false, spits:[],
  wallBroken:false
};

const rand  = (a, b) => a + Math.random() * (b - a);
const randi = n => Math.floor(Math.random() * n);
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const dist  = (a, b) => Math.abs(a - b);

/* =========================================================
   音效（默认静音，点击按钮后开启）
   ========================================================= */
let actx = null, muted = true;
function AC(){
  if(!actx){
    try{ actx = new (window.AudioContext || window.webkitAudioContext)(); }catch(e){ actx = null; }
  }
  return actx;
}
function sfx(kind){
  if(muted) return;
  const a = AC(); if(!a) return;
  const t = a.currentTime;
  if(kind === 'pistol' || kind === 'gatling' || kind === 'heavy'){
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(kind === 'heavy' ? 180 : 320, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.07);
    g.gain.setValueAtTime(kind === 'gatling' ? 0.045 : 0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.09);
  } else if(kind === 'boom'){
    const buf = a.createBuffer(1, a.sampleRate * 0.28, a.sampleRate);
    const d = buf.getChannelData(0);
    for(let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const src = a.createBufferSource(), g = a.createGain();
    src.buffer = buf; g.gain.value = 0.22;
    src.connect(g).connect(a.destination); src.start(t);
  } else if(kind === 'deploy'){
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(260, t);
    o.frequency.exponentialRampToValueAtTime(560, t + 0.12);
    g.gain.setValueAtTime(0.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.19);
  } else if(kind === 'die'){
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.2);
    g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.25);
  } else if(kind === 'win' || kind === 'lose'){
    const seq = kind === 'win' ? [523, 659, 784, 1046] : [330, 262, 196];
    seq.forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const st = t + i * 0.16;
      g.gain.setValueAtTime(0.001, st); g.gain.linearRampToValueAtTime(0.12, st + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.30);
      o.connect(g).connect(a.destination); o.start(st); o.stop(st + 0.31);
    });
  }
}


/* =========================================================
   背景音乐：WebAudio 程序化军乐循环（无需外部音频文件）
   ========================================================= */
const BGM = { step:0, nextT:0, timer:null, bpm:92, baseBpm:92, theme:'city', boss:false, master:null, noise:null };
let manualMute = null;

const BGM_SCALES = {
  city:     [0, 3, 5, 7, 10],
  desert:   [0, 2, 5, 7, 9],
  snow:     [0, 2, 3, 7, 8],
  factory:  [0, 1, 4, 6, 7],
  fortress: [0, 1, 3, 6, 8],
  metro:    [0, 2, 4, 7, 9],
  swamp:    [0, 1, 3, 5, 8],
  steel:    [0, 1, 2, 5, 7]
};

function bgmNoiseBuffer(a){
  if(!BGM.noise){
    const n = Math.floor(a.sampleRate * 0.5);
    const buf = a.createBuffer(1, n, a.sampleRate);
    const d = buf.getChannelData(0);
    for(let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    BGM.noise = buf;
  }
  return BGM.noise;
}

function bgmMaster(a){
  if(!BGM.master){
    const g = a.createGain();
    g.gain.value = 0;
    let node = g;
    try{
      const comp = a.createDynamicsCompressor();
      comp.threshold.value = -12; comp.knee.value = 12;
      comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25;
      g.connect(comp); node = comp;
    }catch(e){}
    node.connect(a.destination);
    BGM.master = g;
  }
  return BGM.master;
}

function bgmTone(a, type, freq, t, dur, vol){
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bgmMaster(a));
  o.start(t); o.stop(t + dur + 0.03);
}

function bgmHit(a, t, vol, freq, dur){
  const src = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  src.buffer = bgmNoiseBuffer(a);
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.15;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bgmMaster(a));
  src.start(t); src.stop(t + dur + 0.02);
}

function bgmStepPlay(step, t){
  const a = actx; if(!a) return;
  const dt = 60 / BGM.bpm / 2;
  const s = step % 16, bar = Math.floor(step / 16);
  const sc = BGM_SCALES[BGM.theme] || BGM_SCALES.city;
  const root = 110;
  const hz = n => root * Math.pow(2, n / 12);

  // 鼓组：底鼓、军鼓、踩镲
  if(s === 0 || s === 8) bgmHit(a, t, BGM.boss ? 1.05 : 0.85, 90, 0.17);
  if(s === 4 || s === 12) bgmHit(a, t, 0.32, 320, 0.10);
  if(s % 2 === 1) bgmHit(a, t, 0.1, 1500, 0.045);
  if(BGM.boss && (s === 2 || s === 10 || s === 14)) bgmHit(a, t, 0.2, 210, 0.1);

  // 低音行进
  if(s % 4 === 0){
    const bassSeq = [0, 7, 0, sc[2] || 4];
    const n = bassSeq[(s / 4 + bar) % 4];
    bgmTone(a, 'sawtooth', hz(n), t, dt * 1.6, 0.22);
  }

  // 铜管和声：每两小节垫一次
  if(s === 0 && bar % 2 === 0){
    bgmTone(a, 'triangle', hz(sc[1]), t, dt * 6, 0.11);
    bgmTone(a, 'triangle', hz(sc[3]), t, dt * 6, 0.085);
  }

  // 动机旋律
  if(bar % 4 === 1 && (s === 2 || s === 6 || s === 10)){
    bgmTone(a, 'square', hz(sc[(s / 2 + bar) % sc.length] + 12), t, 0.16, 0.09);
  }

  // BOSS 段：急促警报
  if(BGM.boss && bar % 2 === 1 && s === 12){
    bgmTone(a, 'sawtooth', hz(sc[4] + 19), t, 0.28, 0.1);
  }
}

function bgmTick(){
  const a = actx;
  if(!a || muted){ BGM.timer = null; return; }
  const dt = 60 / BGM.bpm / 2;
  if(!BGM.nextT) BGM.nextT = a.currentTime + 0.08;
  let guard = 0;
  while(BGM.nextT < a.currentTime + 0.32 && guard++ < 32){
    bgmStepPlay(BGM.step++, BGM.nextT);
    BGM.nextT += dt;
  }
  BGM.timer = setTimeout(bgmTick, 160);
}

function bgmApplyGain(){
  const a = actx;
  if(!a || !BGM.master) return;
  const v = (muted || resting) ? 0 : ((G.phase === 'paused' || G.gatePaused) ? 0.4 : 1);
  BGM.master.gain.setTargetAtTime(v, a.currentTime, 0.28);
}

function bgmStart(){
  const a = AC(); if(!a) return;
  bgmMaster(a);
  if(a.state === 'suspended'){ try{ a.resume(); }catch(e){} }
  bgmApplyGain();
  if(muted) return;
  if(!BGM.timer){ BGM.nextT = 0; bgmTick(); }
}

function bgmStop(){
  if(BGM.timer){ clearTimeout(BGM.timer); BGM.timer = null; }
  BGM.nextT = 0;
}

function bgmTheme(idx){
  const key = (LEVELS[idx] && LEVELS[idx].theme) || 'city';
  BGM.theme = key;
  BGM.baseBpm = 92 + idx * 5;
  BGM.bpm = BGM.baseBpm;
  BGM.boss = false;
}

function bgmBoss(on){
  BGM.boss = on;
  BGM.bpm = on ? BGM.baseBpm + 34 : BGM.baseBpm;
}

function setMuted(m){
  muted = m;
  const b = document.getElementById('btnMute');
  if(b){ b.classList.toggle('on', !m); b.style.opacity = m ? '0.55' : '1'; }
  bgmApplyGain();
  if(m) bgmStop(); else bgmStart();
}

function toggleMute(){
  manualMute = !muted;
  setMuted(manualMute);
}

function autoSound(){
  if(muted && manualMute === null) setMuted(false);
}

/* =========================================================
   关卡与波次
   ========================================================= */
function buildSchedule(lv){
  const ev = []; let t = 3.2;
  lv.waves.forEach((w, wi) => {
    let end = 0;
    w.groups.forEach(g => {
      const step = g.count > 1 ? g.span / (g.count - 1) : 0;
      for(let i = 0; i < g.count; i++){
        const at = t + i * step + (i === 0 ? 0 : rand(-0.3, 0.3));
        const fixed = (g.lane === 'rand') ? randi(LANES) : g.lane;
        const lane = (fixed === undefined || fixed === null) ? randi(LANES) : fixed;
        ev.push({t:Math.max(t + 0.4, at), type:g.type, lane, wave:wi, focus:!!g.focus});
        end = Math.max(end, at - t);
      }
    });
    t += end + (w.gap || 8);
  });
  ev.sort((a, b) => a.t - b.t);
  return ev;
}

function startLevel(idx){
  const lv = LEVELS[idx];
  G.lvIdx = idx; G.level = lv; G.theme = THEMES[lv.theme];
  G.phase = 'playing';
  G.t = 0; G.time = 0;
  G.energy = lv.energy; G.baseHp = lv.baseHp; G.baseMax = lv.baseHp;
  G.soldiers = []; G.zombies = []; G.bullets = []; G.parts = []; G.spits = [];
  G.wallX = WALL_X0; G.pushUsed = 0; G.items = {swap:3, repair:3}; G.swapArmed = false;
  G.wallBroken = false;
  G.queue = buildSchedule(lv); G.qi = 0;
  G.kills = 0; G.score = 0; G.sel = null; G.boss = null;
  G.shake = 0; G.flash = 0; G.whiteFlash = 0;
  G.waveTotal = lv.waves.length; G.waveNow = 1;
  G.winTimer = 0; G.loseTimer = 0; G.hoverLane = -1; G.hoverSoldier = null;
  buildBackdrop(lv.theme);
  initWeather(lv.theme);
  buildDock();
  syncHUD();
  syncTools();
  hideOv('menu'); hideOv('result'); hideOv('pause');
  document.getElementById('bossbar').classList.remove('show');
  document.getElementById('hint').style.opacity = 1;
  setTimeout(() => { const h = document.getElementById('hint'); if(h) h.style.opacity = 0; }, 9000);
  bgmTheme(G.lvIdx);
  autoSound();
  bgmStart();
}

/* =========================================================
   投放士兵
   ========================================================= */
function deploy(lane){
  if(G.phase !== 'playing') return;
  if(G.sel === null){ toast('先在下面选一个士兵'); return; }
  const def = SOLDIERS[G.sel];
  if(G.energy < def.cost){ toast('能量不够，等一等'); return; }

  const used = G.soldiers.filter(s => s.lane === lane).map(s => s.slot);
  let slot = -1;
  for(let i = 0; i < SLOTS.length; i++){ if(used.indexOf(i) < 0){ slot = i; break; } }
  if(slot < 0){ toast('这条赛道已经满了'); return; }

  G.energy -= def.cost;
  const s = {
    id:G.uid++, key:def.key, def, lane, slot,
    x:SLOTS[slot], y:LANE_Y[lane],
    hp:def.hp, maxHp:def.hp, cd:0.15, spin:0, recoil:0, flash:0, born:0.6
  };
  G.soldiers.push(s);
  ringParticles(s.x, s.y);
  sfx('deploy');
  syncHUD();
}

/* =========================================================
   战术道具：推进防线 / 换防令 / 修墙包
   ========================================================= */
function pushLine(){
  if(G.phase !== 'playing') return;
  if(G.wallBroken){ toast('防线已经崩塌，没得推了'); return; }
  if(G.pushUsed >= WALL_STEP_MAX){ toast('防线已经推到最前，不能再推了'); return; }
  const cost = PUSH_COSTS[G.pushUsed];
  if(G.energy < cost){ toast('能量不足，推进需要 ' + cost); return; }

  G.energy -= cost;
  G.pushUsed++;
  const oldX = G.wallX;
  G.wallX += WALL_STEP;

  // 贴在墙前的僵尸被防线顶回去
  for(const z of G.zombies){
    if(z.dead) continue;
    const frontX = G.wallX + 22 + z.size * 10;
    if(z.x < frontX) z.x = frontX + rand(0, 16);
  }
  // 推进特效
  for(let i = 0; i < LANES; i++){
    for(let k = 0; k < 8; k++)
      addPart({type:'spark', x:rand(oldX, G.wallX + 10), y:LANE_Y[i] + rand(-26, 26),
               vx:rand(-40, 60), vy:rand(-40, 20), g:80, life:rand(0.2, 0.5), maxLife:0.5,
               size:rand(1.5, 3.2), color:'#ffb545'});
    addPart({type:'ring', x:G.wallX + 10, y:LANE_Y[i], life:0.4, maxLife:0.4, size:64, color:'#ffd166'});
  }
  G.shake = 9;
  sfx('boom');
  const pct = Math.round((1 - slowMul()) * 100);
  toast('防线推进！僵尸减速 -' + pct + '%');
  syncTools();
  syncHUD();
}

function useRepair(){
  if(G.phase !== 'playing') return;
  if(G.wallBroken){ toast('防线已经崩塌，修墙包救不回来了'); return; }
  if(G.items.repair <= 0){ toast('修墙包已经用完了'); return; }
  if(G.baseHp >= G.baseMax){ toast('防线还完好，不需要修'); return; }
  G.items.repair--;
  G.baseHp = Math.min(G.baseMax, G.baseHp + G.baseMax * 0.22);
  G.whiteFlash = 0.18;
  for(let i = 0; i < LANES; i++)
    addPart({type:'ring', x:G.wallX + 6, y:LANE_Y[i], life:0.5, maxLife:0.5, size:70, color:'#7fe3ff'});
  sfx('deploy');
  toast('抢修完成，防线耐久 +22%');
  syncTools();
  syncHUD();
  syncUI();
}

function armSwap(){
  if(G.phase !== 'playing') return;
  if(G.items.swap <= 0){ toast('换防令已经用完了'); return; }
  if(!G.sel){ toast('先在下面选一个想换上的兵种'); return; }
  G.swapArmed = !G.swapArmed;
  toast(G.swapArmed ? '换防已就绪：点击场上士兵，换成 ' + SOLDIERS[G.sel].name : '已取消换防');
  syncTools();
  syncDock();
}

function trySwap(lane, x){
  if(!G.swapArmed) return false;
  let target = null;
  for(const s of G.soldiers){
    if(s.lane !== lane || s.hp <= 0) continue;
    if(Math.abs(s.x - x) < 38){ target = s; break; }
  }
  if(!target){
    toast('这里没有可换的士兵，点在有士兵的位置上');
    return true;
  }
  if(!G.sel){ toast('先在下面选一个想换上的兵种'); return true; }
  const def = SOLDIERS[G.sel];
  if(target.key === def.key){ toast('这个位置已经是' + def.name + '了'); return true; }

  G.items.swap--;
  G.swapArmed = false;
  target.key = def.key;
  target.def = def;
  target.hp = def.hp; target.maxHp = def.hp;
  target.cd = 0.15; target.spin = 0; target.recoil = 0;
  target.born = 0.6; target.flash = 1;
  ringParticles(target.x, target.y);
  sfx('deploy');
  toast('换防完成：' + def.name + ' 已就位');
  syncTools();
  syncDock();
  syncHUD();
  return true;
}

function syncTools(){
  const remainPush = WALL_STEP_MAX - G.pushUsed;
  const cost = PUSH_COSTS[Math.min(G.pushUsed, PUSH_COSTS.length - 1)];
  const push = document.getElementById('toolPush');
  const sw = document.getElementById('toolSwap');
  const rp = document.getElementById('toolRepair');
  if(!push || !sw || !rp) return;
  document.getElementById('pushBadge').textContent = remainPush > 0 ? cost : '0';
  document.getElementById('swapBadge').textContent = G.items.swap;
  document.getElementById('repairBadge').textContent = G.items.repair;
  push.classList.toggle('no', G.wallBroken || remainPush <= 0 || G.energy < cost);
  push.classList.toggle('on', false);
  sw.classList.toggle('no', G.items.swap <= 0);
  sw.classList.toggle('on', G.swapArmed);
  rp.classList.toggle('no', G.wallBroken || G.items.repair <= 0 || G.baseHp >= G.baseMax);
}

/* =========================================================
   僵尸
   ========================================================= */
function spawnZombie(ev){
  const def = ZOMBIES[ev.type];
  const isBoss = ev.type === 'boss';
  if(isBoss) ev.lane = 2;   // 尸王只走中路，避免顶到 HUD
  const lv = G.level || {};
  const hpMul = lv.hpMul || 1, spdMul = lv.spdMul || 1;
  const dmgMul = 1 + ((lv.hpMul || 1) - 1) * 0.7;
  const hp = Math.round(def.hp * hpMul);
  const z = {
    id:G.uid++, key:ev.type, def, lane:ev.lane,
    x:SPAWN_X + rand(0, 40), y:LANE_Y[ev.lane],
    hp:hp, maxHp:hp, size:def.size,
    speed:def.speed * spdMul,
    dps:(def.dps || 0) * dmgMul,
    flash:0, walk:rand(0, 6.28), moving:true, dead:false,
    spitCd:def.ranged ? rand(0.8, 2.0) : 0,
    isBoss
  };
  G.zombies.push(z);
  // 出怪爆闪：营造“外面”撕开裂口的动势
  for(let i = 0; i < 6; i++)
    addPart({type:'spark', x:SPAWN_X + rand(-8, 20), y:LANE_Y[ev.lane] + rand(-26, 26),
             vx:rand(-320, -80), vy:rand(-60, 60), g:0,
             life:rand(0.18, 0.4), maxLife:0.4, size:rand(1.2, 3.2),
             color: isBoss ? '#ff9a5a' : '#ff5a48'});
  if(isBoss){
    G.boss = z;
    document.getElementById('bossbar').classList.add('show');
    G.shake = 12;
    toast('尸王出现了！');
    bgmBoss(true);
  }
}

/* =========================================================
   伤害与特效
   ========================================================= */
function damageZ(z, dmg){
  if(z.dead || z.hp <= 0) return;
  z.hp -= dmg;
  z.flash = 1;
  addPart({type:'text', x:z.x + rand(-8, 8), y:z.y - z.size * 40 - 14, vy:-46, life:0.7,
           maxLife:0.7, text:Math.round(dmg), color:dmg >= 60 ? '#ffd166' : '#ffffff', size:15});
  if(z.hp <= 0) killZ(z);
}

function killZ(z){
  if(z.dead) return;
  z.dead = true;
  G.kills++;
  G.score += z.def.score;
  const n = z.isBoss ? 44 : 9;
  for(let i = 0; i < n; i++){
    addPart({type:'goo', x:z.x + rand(-10, 10), y:z.y - rand(4, 30), vx:rand(-150, 90), vy:rand(-190, -40),
             g:340, life:rand(0.42, 0.9), maxLife:0.9, size:rand(2, 5), color:'#7da35a'});
  }
  addPart({type:'ring', x:z.x, y:z.y - 20, life:0.4, maxLife:0.4, size:z.isBoss ? 160 : 34, color:'#c9f5a0'});
  if(z.isBoss){
    G.boss = null;
    G.whiteFlash = 1; G.shake = 26; G.flash = 1;
    document.getElementById('bossbar').classList.remove('show');
    addPart({type:'ring', x:z.x, y:z.y - 40, life:0.9, maxLife:0.9, size:420, color:'#ff7a4d'});
    toast('尸王被击倒！');
    bgmBoss(false);
    sfx('boom');
  } else {
    sfx('die');
  }
  syncHUD();
}

function explode(x, lane, dmg, r){
  for(const z of G.zombies){
    if(z.dead || z.lane !== lane) continue;
    if(dist(z.x, x) <= r) damageZ(z, dmg * (dist(z.x, x) < r * 0.45 ? 1.25 : 0.85));
  }
  for(let i = 0; i < 22; i++){
    addPart({type:'spark', x:x + rand(-14, 14), y:LANE_Y[lane] + rand(-20, 10),
             vx:rand(-240, 240), vy:rand(-260, 60), g:420, life:rand(0.2, 0.6), maxLife:0.6, size:rand(1.5, 4), color:'#ffb545'});
  }
  addPart({type:'ring', x, y:LANE_Y[lane] - 10, life:0.4, maxLife:0.4, size:r * 1.15, color:'#ffd166'});
  addPart({type:'smoke', x, y:LANE_Y[lane] - 12, vx:0, vy:-20, life:0.8, maxLife:0.8, size:r * 0.5, color:'rgba(60,55,50,0.7)'});
  G.shake = Math.max(G.shake, 9);
  sfx('boom');
}

/* =========================================================
   粒子
   ========================================================= */
function addPart(p){
  p.vx = p.vx || 0; p.vy = p.vy || 0; p.g = p.g || 0;
  G.parts.push(p);
  if(G.parts.length > 460) G.parts.splice(0, G.parts.length - 460);
}

function ringParticles(x, y){
  addPart({type:'ring', x, y, life:0.5, maxLife:0.5, size:70, color:'#7fe3ff'});
  for(let i = 0; i < 12; i++){
    const a = (i / 12) * Math.PI * 2;
    addPart({type:'spark', x, y, vx:Math.cos(a) * 110, vy:Math.sin(a) * 60, g:0,
             life:0.45, maxLife:0.45, size:2.5, color:'#7fe3ff'});
  }
}

/* =========================================================
   士兵开火
   ========================================================= */
function fire(s){
  const def = s.def;
  const mx = s.x + 26, my = s.y - (def.key === 'tank' ? 14 : 10);
  if(def.key === 'pistol'){
    G.bullets.push({lane:s.lane, x:mx, y:my, vx:820, vy:0, dmg:def.dmg, life:1.4, type:'tracer'});
    muzzle(mx, my, 7, '#7fe3ff');
    sfx('pistol');
  } else if(def.key === 'gatling'){
    G.bullets.push({lane:s.lane, x:mx, y:my + rand(-5, 5), vx:900, vy:rand(-8, 8),
                    dmg:def.dmg, life:1.2, type:'gatling'});
    muzzle(mx, my, 9, '#ffb845');
    if(Math.random() < 0.35) sfx('gatling');
  } else if(def.key === 'heavy'){
    // 子弹寿命必须够飞满声明射程（最短初速 760），否则“射程 780”只是摆设，远一点的僵尸永远打不到
    const pelletLife = (def.range + 30) / 760;
    for(let i = 0; i < def.pellets; i++){
      G.bullets.push({lane:s.lane, x:mx, y:my + rand(-4, 4), vx:rand(760, 900),
                      vy:rand(-70, 70), dmg:def.dmg, life:pelletLife, type:'pellet'});
    }
    muzzle(mx, my, 13, '#ff7a5c');
    s.recoil = 1.2;
    sfx('heavy');
  } else if(def.key === 'tank'){
    G.bullets.push({lane:s.lane, x:mx + 6, y:my, vx:520, vy:0, dmg:def.dmg,
                    life:2.6, type:'shell', splash:def.splash});
    muzzle(mx + 6, my, 18, '#ffd166');
    s.recoil = 2;
    G.shake = Math.max(G.shake, 4);
    sfx('heavy');
  }
}

function muzzle(x, y, r, color){
  addPart({type:'flash', x, y, life:0.09, maxLife:0.09, size:r, color});
  for(let i = 0; i < 3; i++)
    addPart({type:'spark', x, y, vx:rand(60, 260), vy:rand(-40, 40), g:0,
             life:rand(0.08, 0.2), maxLife:0.2, size:rand(1, 2.5), color});
}

/* =========================================================
   更新主逻辑
   ========================================================= */
function update(dt){
  G.time += dt;
  if(G.phase !== 'playing'){
    updateParts(dt);
    updateWeather(dt);
    return;
  }
  G.t += dt;
  G.energy = Math.min(999, G.energy + G.level.rate * dt);
  G.shake = Math.max(0, G.shake - dt * 46);
  G.flash = Math.max(0, G.flash - dt * 1.8);
  G.whiteFlash = Math.max(0, G.whiteFlash - dt * 2.4);

  // 出怪
  while(G.qi < G.queue.length && G.queue[G.qi].t <= G.t){
    spawnZombie(G.queue[G.qi]);
    G.qi++;
  }
  G.waveNow = Math.min(G.waveTotal, (G.queue[Math.min(G.qi, G.queue.length - 1)] || {wave:0}).wave + 1);

  updateSoldiers(dt);
  updateBullets(dt);
  updateZombies(dt);
  updateSpits(dt);
  updateParts(dt);
  updateWeather(dt);

  G.zombies = G.zombies.filter(z => !z.dead);
  G.bullets = G.bullets.filter(b => !b.dead);
  G.soldiers = G.soldiers.filter(s => s.hp > 0);
  G.spits = G.spits.filter(s => !s.dead);
  if(G.boss && G.boss.dead) G.boss = null;

  // 防线耐久归零：不是立刻失败，而是防线崩塌，僵尸冲进内圈继续打
  if(G.baseHp <= 0 && !G.wallBroken) triggerBreach();

  // 输赢判定
  const cleared = G.qi >= G.queue.length && G.zombies.length === 0 && !G.boss;
  if(G.wallBroken){
    // 崩塌之后：只有僵尸越过最左端「失守线」才算失败
    let crossed = false;
    for(const z of G.zombies){
      if(!z.dead && z.x <= BREACH_LINE_X){ crossed = true; break; }
    }
    if(crossed){
      G.loseTimer += dt;
      G.shake = Math.max(G.shake, 14);
      if(G.loseTimer > 0.45) endGame(false);
    } else if(cleared){
      G.winTimer += dt;
      if(G.winTimer > 1.1) endGame(true);
    } else {
      G.loseTimer = 0;
    }
  } else if(cleared){
    G.winTimer += dt;
    if(G.winTimer > 1.1) endGame(true);
  }
}

function updateSoldiers(dt){
  for(const s of G.soldiers){
    s.cd -= dt;
    s.recoil = Math.max(0, s.recoil - dt * 6);
    s.flash = Math.max(0, s.flash - dt * 4);
    s.born = Math.max(0, s.born - dt);
    if(s.key === 'gatling') s.spin *= Math.exp(-6 * dt);

    // 找目标：同赛道、射程内、最靠前（最接近基地）
    let target = null;
    for(const z of G.zombies){
      if(z.dead || z.lane !== s.lane) continue;
      if(z.x < s.x - 16) continue;
      if(z.x > s.x + s.def.range) continue;
      if(!target || z.x < target.x) target = z;
    }
    s.aiming = !!target;
    if(target && s.cd <= 0){
      fire(s);
      s.cd = s.def.rate;
      if(s.key === 'gatling') s.spin = Math.min(10, s.spin + 2.2);
      s.flash = 1;
    }
  }
}

function updateBullets(dt){
  for(const b of G.bullets){
    b.life -= dt;
    const px = b.x;
    b.x += b.vx * dt;
    if(b.vy) b.y += b.vy * dt;
    if(b.x > W + 60 || b.life <= 0){ b.dead = true; continue; }
    const lo = Math.min(px, b.x), hi = Math.max(px, b.x);

    for(const z of G.zombies){
      if(z.dead || z.lane !== b.lane) continue;
      const thit = 14 + z.size * 11;
      if(Math.abs(z.x - b.x) < thit || (z.x > lo - thit * 0.5 && z.x < hi + thit * 0.5)){
        if(b.splash) explode(b.x, b.lane, b.dmg, b.splash);
        else damageZ(z, b.dmg);
        b.dead = true;
        for(let i = 0; i < 3; i++)
          addPart({type:'spark', x:b.x, y:b.y, vx:rand(-70, 40), vy:rand(-60, 40), g:120,
                   life:rand(0.15, 0.35), maxLife:0.35, size:rand(1, 2.4), color:'#ffe9b0'});
        break;
      }
    }
  }
}

/* 推进距离越远，僵尸越慢：减速量与前推距离成正比 */
function slowMul(){
  const adv = Math.max(0, G.wallX - WALL_X0);
  return Math.max(0.6, 1 - adv * SLOW_PER_PX);
}

function wallSpark(z, n){
  for(let i = 0; i < n; i++)
    addPart({type:'spark', x:G.wallX + rand(2, 20), y:z.y - rand(0, 24) + 20,
             vx:rand(-20, 60), vy:rand(-50, 10), g:120,
             life:rand(0.16, 0.36), maxLife:0.36, size:rand(1, 2.8), color:'#ffbe6a'});
}

/* 喷毒僵尸：隔墙吐酸，专打墙后最近的士兵；没士兵就打墙 */
function spitAcid(z){
  let target = null, bestX = -1e9;
  for(const s of G.soldiers){
    if(s.lane !== z.lane || s.hp <= 0) continue;
    if(s.x > bestX && s.x <= G.wallX){ bestX = s.x; target = s; }
  }
  const tx = target ? target.x + rand(-5, 5) : G.wallX - 8;
  const ty = target ? target.y - 30 : LANE_Y[z.lane] - 12;
  G.spits.push({
    x:z.x - 16, y:z.y - 54, tx, ty, lane:z.lane,
    t:0, dur:0.52, dmg:z.def.spitDmg * (z.isBoss ? 1.4 : 1) * (G.level ? (1 + (G.level.hpMul - 1) * 0.5) : 1),
    soldier:target, dead:false, seed:rand(0, 6.28)
  });
  for(let i = 0; i < 5; i++)
    addPart({type:'spark', x:z.x - 16, y:z.y - 52, vx:rand(-120, -20), vy:rand(-60, 20), g:200,
             life:rand(0.2, 0.4), maxLife:0.4, size:rand(1.5, 3), color:'#a6ff6b'});
  sfx('heavy');
}

function updateSpits(dt){
  for(const sp of G.spits){
    if(sp.dead) continue;
    sp.t += dt;
    if(sp.t >= sp.dur){
      sp.dead = true;
      if(sp.soldier && sp.soldier.hp > 0){
        sp.soldier.hp -= sp.dmg;
        sp.soldier.flash = 1;
        addPart({type:'text', x:sp.soldier.x, y:sp.soldier.y - 80 - rand(0, 6), vy:-40, life:0.6,
                 maxLife:0.6, text:Math.round(sp.dmg), color:'#a6ff6b', size:14});
        for(let i = 0; i < 12; i++)
          addPart({type:'spark', x:sp.soldier.x + rand(-10, 10), y:sp.soldier.y - rand(10, 60),
                   vx:rand(-120, 120), vy:rand(-120, 40), g:220, life:rand(0.2, 0.5), maxLife:0.5,
                   size:rand(1.5, 3.2), color:'#a6ff6b'});
        if(sp.soldier.hp <= 0){
          addPart({type:'ring', x:sp.soldier.x, y:sp.soldier.y - 12, life:0.4, maxLife:0.4, size:62,
                   color:sp.soldier.def.accent});
          sfx('die');
        }
      } else {
        G.baseHp -= sp.dmg;
        wallSpark({y:LANE_Y[sp.lane]}, 6);
        addPart({type:'ring', x:G.wallX, y:LANE_Y[sp.lane] - 8, life:0.35, maxLife:0.35, size:44, color:'#9dff70'});
      }
    }
  }
}

/* 防线崩塌后，僵尸能够到的士兵（同赛道、贴着身位） */
function soldierInReach(z){
  const reach = 22 + z.size * 8;
  let best = null;
  for(const s of G.soldiers){
    if(s.hp <= 0 || s.lane !== z.lane) continue;
    const d = z.x - s.x;
    if(d <= reach && d >= -(reach + 8)){ if(!best || s.x > best.x) best = s; }
  }
  return best;
}

function updateZombies(dt){
  const slow = slowMul();
  for(const z of G.zombies){
    if(z.dead) continue;
    z.flash = Math.max(0, z.flash - dt * 3.2);
    const walkAdd = dt * (z.speed / 34) * (z.isBoss ? 0.7 : 1);

    // 防线崩塌后：不再被墙挡住，冲进内圈，沿途撕咬遇到的士兵
    if(G.wallBroken){
      const prey = soldierInReach(z);
      if(prey){
        z.moving = false;
        prey.hp -= z.dps * 1.5 * dt;
        prey.flash = Math.max(prey.flash, 0.5);
        G.shake = Math.max(G.shake, 2);
        if(Math.random() < 0.16)
          addPart({type:'spark', x:prey.x + rand(-8, 8), y:prey.y - rand(6, 46),
                   vx:rand(-90, 20), vy:rand(-70, 10), g:160,
                   life:rand(0.15, 0.35), maxLife:0.35, size:rand(1.2, 2.6), color:'#ff5c4d'});
        if(prey.hp <= 0 && !prey.routed){
          prey.routed = true;
          addPart({type:'ring', x:prey.x, y:prey.y - 12, life:0.45, maxLife:0.45, size:64, color:prey.def.accent});
          addPart({type:'text', x:prey.x, y:prey.y - 82, vy:-46, life:1.0, maxLife:1.0,
                   text:'阵亡', color:'#ff8a76', size:15});
          sfx('die');
          if(G.soldiers.filter(s => s.hp > 0 && s !== prey).length === 0)
            toast('内圈没人了！绝不能让僵尸走到最左端');
        }
      } else {
        z.moving = true;
        z.x -= z.speed * slow * dt;
        z.walk += walkAdd * slow;
      }
      continue;
    }

    // 喷毒僵尸：停在防线外一段距离隔墙吐毒
    // 驻守必须满足「本行有士兵的射程够得到它」，否则它会永远停在这一行打不到的位置：
    // 士兵打不到它 → 它不会被消灭；它又死站着不退 → 这一行永远清不掉，局面彻底锁死。
    // 所以只要没人够得到它，就继续往前走，直到进入某个士兵的射程，或者直接贴到墙前。
    if(z.def.ranged){
      const stopX = G.wallX + z.def.ranged;
      const frontX = G.wallX + 20 + z.size * 8;
      const canBeShot = G.soldiers.some(s => s.lane === z.lane && s.hp > 0 && s.x + s.def.range >= z.x);
      if(z.x <= frontX){
        // 已经贴到防线：近距离吐酸（墙后有兵就打兵，没兵就腐蚀墙）
        z.moving = false;
        z.x = Math.max(z.x, frontX);
        z.spitCd -= dt;
        if(z.spitCd <= 0){
          z.spitCd = z.def.spitCd;
          spitAcid(z);
        }
        continue;
      }
      if(z.x > stopX || !canBeShot){
        z.moving = true;
        z.x -= z.speed * slow * dt;
        z.walk += walkAdd * slow;
      } else {
        z.moving = false;
        z.spitCd -= dt;
        if(z.spitCd <= 0){
          z.spitCd = z.def.spitCd;
          spitAcid(z);
        }
      }
      continue;
    }

    const frontX = G.wallX + 20 + z.size * 8;
    if(z.x <= frontX){
      // 撞上防线：停下来啃墙
      z.moving = false;
      z.x = Math.max(z.x, frontX);
      G.baseHp -= z.dps * dt;
      G.shake = Math.max(G.shake, z.isBoss ? 7 : 2.5);
      if(Math.random() < (z.isBoss ? 0.5 : 0.25)) wallSpark(z, 2);
      if(Math.random() < 0.08) addPart({type:'ring', x:frontX - 10, y:z.y - 6, life:0.3, maxLife:0.3,
                                        size:rand(26, 46), color:'#ff8a5a'});
      if(Math.random() < 0.02) toast(G.baseHp / G.baseMax < 0.35 ? '防线快撑不住了！' : '防线正在被啃咬！');
    } else {
      z.moving = true;
      z.x -= z.speed * slow * dt;
      z.walk += walkAdd * slow;
    }
  }
}

function updateParts(dt){
  for(const p of G.parts){
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.g * dt;
  }
  G.parts = G.parts.filter(p => p.life > 0);
}

function updateWeather(dt){
  const th = G.theme; if(!th) return;
  for(const p of G.weather){
    if(th.weather === 'rain'){ p.x -= 620 * dt; p.y += 1100 * dt; }
    else if(th.weather === 'snow'){ p.x -= 60 * dt; p.y += p.spd * dt; p.sw += dt * 1.6; }
    else if(th.weather === 'dust'){ p.x -= p.spd * 3 * dt; }
    else if(th.weather === 'toxic'){ p.y -= p.spd * dt; p.x += Math.sin(G.time + p.seed) * 8 * dt; }
    else if(th.weather === 'ember'){ p.y -= p.spd * 1.6 * dt; p.x += Math.sin(G.time + p.seed) * 20 * dt; }
    if(p.y > 720 + 20 || p.y < -20 || p.x < -30) resetWeatherP(p, true);
  }
}

/* 防线耐久归零：防线崩塌，僵尸冲进内圈，进入「死守指挥所」阶段 */
function triggerBreach(){
  if(G.wallBroken) return;
  G.wallBroken = true;
  G.baseHp = 0;
  G.loseTimer = 0;
  G.shake = 28;
  G.flash = 0.7;
  G.whiteFlash = 0.35;
  sfx('boom');
  toast('防线被突破了！僵尸冲进内圈，走到最左端指挥所才算失守');
  for(let i = 0; i < LANES; i++){
    for(let k = 0; k < 14; k++)
      addPart({type:'spark', x:G.wallX + rand(-18, 24), y:LANE_Y[i] + rand(-34, 34),
               vx:rand(-180, 120), vy:rand(-150, 40), g:200,
               life:rand(0.3, 0.9), maxLife:0.9, size:rand(1.5, 3.6),
               color: k % 3 ? '#ffbe6a' : '#ff5c4d'});
    addPart({type:'ring', x:G.wallX, y:LANE_Y[i], life:0.6, maxLife:0.6, size:112, color:'#ff5c4d'});
    addPart({type:'smoke', x:G.wallX + rand(-10, 10), y:LANE_Y[i] - 10, vx:rand(-20, 20), vy:-40,
             life:1.6, maxLife:1.6, size:rand(26, 44), color:'rgba(40,34,30,0.75)'});
  }
  syncHUD();
  syncTools();
}

/* =========================================================
   结束与结算
   ========================================================= */
function endGame(win){
  if(G.phase !== 'playing') return;
  G.phase = 'result';
  G.gatePaused = false;
  if(window.GameLimit){
    try{ window.GameLimit.count('zombie-defense'); }catch(e){}
  }
  if(win){
    G.whiteFlash = 0.7;
    markCleared(G.lvIdx);
    sfx('win');
  } else {
    G.flash = 1; G.shake = 24;
    sfx('lose');
  }
  setTimeout(() => showResult(win), 620);
}

function showResult(win){
  const lv = G.level;
  document.getElementById('resTitle').innerHTML = win
    ? '防线守住了<span class="thin">SECTOR CLEARED · ' + lv.tag + '</span>'
    : '防线失守<span class="thin">DEFENSE COLLAPSED · 再来一次</span>';
  document.getElementById('resKills').textContent = G.kills;
  document.getElementById('resScore').textContent = G.score;
  document.getElementById('resAlive').textContent = G.soldiers.length;
  document.getElementById('resHp').textContent = G.wallBroken ? '已破' : Math.max(0, Math.round(G.baseHp));
  document.getElementById('resTips').innerHTML = win
    ? (G.lvIdx < LEVELS.length - 1
        ? '下一关：<span>' + LEVELS[G.lvIdx + 1].name + '</span>，僵尸会更凶。'
        : '八个战场全部清空，你就是这条防线。')
    : '提示：<span>重甲兵</span>守住靠墙的位置，<span>坦克兵</span>放后排炸一片；墙前堆满僵尸时用<span>推进</span>减速，快破了就用<span>修墙</span>。防线被突破后先拦住冲进内圈的僵尸，别让它们走到最左端的指挥所。';
  const nextBtn = document.getElementById('btnNext');
  nextBtn.style.display = win && G.lvIdx < LEVELS.length - 1 ? '' : 'none';
  document.getElementById('btnRetry').textContent = win ? '再打一次' : '重打本关';
  showOv('result');
  syncHUD();
}

/* =========================================================
   存档 / 界面
   ========================================================= */
function clearedList(){
  try{ return JSON.parse(localStorage.getItem('steelline_cleared') || '[]'); }catch(e){ return []; }
}
function markCleared(i){
  const list = clearedList();
  if(list.indexOf(i) < 0){ list.push(i); }
  try{ localStorage.setItem('steelline_cleared', JSON.stringify(list)); }catch(e){}
  buildLevelGrid();
}

function showOv(id){
  document.getElementById(id).classList.add('show');
  document.body.classList.add('in-menu');
}
function hideOv(id){
  document.getElementById(id).classList.remove('show');
  const anyOn = ['menu', 'result', 'pause'].some(k => document.getElementById(k).classList.contains('show'));
  if(!anyOn) document.body.classList.remove('in-menu');
}

let toastTimer = null;
function toast(msg){
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = 0; }, 1600);
}

function buildDock(){
  const dock = document.getElementById('dock');
  dock.innerHTML = '';
  ORDER.forEach((key, i) => {
    const d = SOLDIERS[key];
    const el = document.createElement('div');
    el.className = 'card';
    el.style.setProperty('--ac', d.accent);
    el.dataset.key = key;
    el.innerHTML =
      '<div class="card-top">' +
        '<div class="card-ico">' + iconSVG(key, d.accent) + '</div>' +
        '<div><div class="card-name">' + d.name + '</div><div class="card-en">' + d.en + '</div></div>' +
      '</div>' +
      '<div class="card-desc">' + d.desc + '</div>' +
      '<div class="card-key">' + (i + 1) + '</div>' +
      '<div class="cost">' + d.cost + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg></div>';
    el.addEventListener('click', () => {
      if(G.phase !== 'playing') return;
      selectSoldier(key);
    });
    dock.appendChild(el);
  });
}

function selectSoldier(key){
  if(G.sel === key){ G.sel = null; }
  else {
    G.sel = key;
    if(G.energy < SOLDIERS[key].cost) toast('能量不够，先攒一会儿');
  }
  syncDock();
}

function syncDock(){
  const cards = document.querySelectorAll('#dock .card');
  cards.forEach(el => {
    const key = el.dataset.key;
    const def = SOLDIERS[key];
    el.classList.toggle('sel', G.sel === key);
    el.classList.toggle('no', G.energy < def.cost);
  });
}

function syncHUD(){
  if(!G.level) return;
  document.getElementById('lvNum').textContent = G.level.id;
  document.getElementById('lvName').textContent = G.level.name;
  document.getElementById('lvSub').textContent = G.level.tag + ' / ' + G.theme.name;
  const pips = document.getElementById('pips');
  let html = '';
  for(let i = 0; i < G.waveTotal; i++){
    html += '<div class="pip' + (i < G.waveNow - 1 ? ' done' : '') + '"></div>';
  }
  pips.innerHTML = html;
  document.getElementById('hpNum').textContent = G.wallBroken ? '已破' : Math.max(0, Math.round(G.baseHp));
  const hpLabel = document.getElementById('hpLabel');
  if(hpLabel) hpLabel.textContent = G.wallBroken ? '防线状态' : '防线耐久';
  const hpPct = G.wallBroken ? 0 : clamp(G.baseHp / G.baseMax * 100, 0, 100);
  const hf = document.getElementById('hpFill');
  hf.style.width = hpPct + '%';
  hf.style.filter = hpPct < 35 ? 'saturate(1.5) hue-rotate(-12deg)' : '';
  const banner = document.getElementById('breachBanner');
  if(banner) banner.classList.toggle('show', G.wallBroken);
  if(G.boss){
    const pct = Math.max(0, G.boss.hp / G.boss.maxHp * 100);
    document.getElementById('bossFill').style.width = pct + '%';
    document.getElementById('bossHpTxt').textContent = Math.ceil(pct) + '%';
  }
}

function buildLevelGrid(){
  const grid = document.getElementById('levelGrid');
  const cleared = clearedList();
  grid.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const th = THEMES[lv.theme];
    const el = document.createElement('div');
    el.className = 'lcard' + (lv.waves.some(w => w.boss) ? ' boss' : '');
    el.innerHTML =
      '<div class="lc-shade"></div>' +
      '<div class="lc-idx num">' + lv.tag + '</div>' +
      (cleared.indexOf(i) >= 0 ? '<div class="lc-clear">已通关</div>' : '') +
      '<div class="lc-name">' + lv.name + '</div>' +
      '<div class="lc-sub">' + lv.waves.length + ' 波 · ' + seenTypes(lv) + '</div>';

    // 场景缩略图：直接用当前场景预渲染结果
    buildBackdrop(lv.theme);
    const pv = document.createElement('canvas');
    pv.className = 'lc-pv';
    pv.width = 380; pv.height = 340;
    pv.getContext('2d').drawImage(bgCanvas,
      380 * DPR, 40 * DPR, 520 * DPR, 470 * DPR,
      0, 0, 380, 340);
    el.insertBefore(pv, el.firstChild);

    el.addEventListener('click', () => {
      G.lvIdx = i;
      startLevel(i);
    });
    grid.appendChild(el);
  });
  buildBackdrop(G.level ? G.level.theme : 'city');
}

function seenTypes(lv){
  const set = {};
  lv.waves.forEach(w => w.groups.forEach(g => { set[g.type] = 1; }));
  const out = [];
  Object.keys(set).forEach(k => { if(k !== 'boss') out.push(ZOMBIES[k].name); });
  if(set.boss) out.push('尸王');
  return out.join('/');
}

/* =========================================================
   环境天气粒子
   ========================================================= */
function initWeather(themeKey){
  const th = THEMES[themeKey];
  const n = th.weather === 'rain' ? 150 : th.weather === 'snow' ? 110 : th.weather === 'ember' ? 60 : 90;
  G.weather = [];
  for(let i = 0; i < n; i++){
    const p = {seed:rand(0, 10), sw:0};
    resetWeatherP(p, false, true);
    G.weather.push(p);
  }
}

function resetWeatherP(p, anywhere){
  const th = G.theme;
  p.seed = p.seed || rand(0, 10);
  p.x = rand(-40, W + 40);
  p.y = anywhere ? rand(-40, H) : (th.weather === 'toxic' || th.weather === 'ember' ? rand(H * 0.5, H + 40) : rand(-60, H * 0.6));
  if(th.weather === 'rain'){ p.spd = rand(0, 1); p.len = rand(12, 30); }
  else if(th.weather === 'snow'){ p.spd = rand(28, 70); p.r = rand(1, 2.8); p.sw = rand(0, 6.28); }
  else if(th.weather === 'dust'){ p.spd = rand(60, 180); p.len = rand(20, 70); }
  else if(th.weather === 'toxic'){ p.spd = rand(18, 46); p.r = rand(1, 3.4); }
  else { p.spd = rand(30, 80); p.r = rand(1, 2.6); }
}

/* =========================================================
   图标（内联 SVG）
   ========================================================= */
function iconSVG(key, color){
  const s = 'fill="none" stroke="' + color + '" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"';
  if(key === 'pistol')
    return '<svg width="34" height="34" viewBox="0 0 40 40">' +
      '<path d="M8 14h20v6H19l-2 5h-5l2-5H8z" ' + s + ' fill="' + color + '" fill-opacity="0.14"/>' +
      '<path d="M19 20h9M14 22l-2 6" ' + s + '/><circle cx="26" cy="11" r="2" fill="' + color + '"/></svg>';
  if(key === 'gatling')
    return '<svg width="34" height="34" viewBox="0 0 40 40">' +
      '<rect x="6" y="16" width="10" height="9" rx="1.5" ' + s + '/>' +
      '<path d="M16 17h16M16 20.5h16M16 24h16" ' + s + '/>' +
      '<path d="M7 25l-2 7h5l2-7" ' + s + '/><circle cx="11" cy="14" r="2.6" ' + s + '/></svg>';
  if(key === 'heavy')
    return '<svg width="34" height="34" viewBox="0 0 40 40">' +
      '<path d="M20 6l11 4v11c0 7-5 11-11 13-6-2-11-6-11-13V10z" ' + s + ' fill="' + color + '" fill-opacity="0.16"/>' +
      '<path d="M20 12v14M15 17h10" ' + s + '/>' +
      '<path d="M24 15h12M24 19h12" ' + s + ' stroke-opacity="0.6"/></svg>';
  if(key === 'tank')
    return '<svg width="34" height="34" viewBox="0 0 40 40">' +
      '<rect x="6" y="24" width="26" height="8" rx="4" ' + s + ' fill="' + color + '" fill-opacity="0.14"/>' +
      '<path d="M11 24v-6h12v6" ' + s + '/><path d="M23 21h13" ' + s + ' stroke-width="3"/>' +
      '<circle cx="12" cy="28" r="2" fill="' + color + '"/><circle cx="20" cy="28" r="2" fill="' + color + '"/><circle cx="28" cy="28" r="2" fill="' + color + '"/></svg>';
  return '';
}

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
/* =========================================================
   交互与启动
   ========================================================= */
function fit(){
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  const frame = document.getElementById('frame');
  frame.style.transform = 'translate(-50%,-50%) scale(' + s + ')';
}
window.addEventListener('resize', fit);

function evtPos(e){
  const r = cv.getBoundingClientRect();
  const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
  const cy = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
  return {x: cx / r.width * W, y: cy / r.height * H};
}

function laneAt(y){
  const i = Math.floor((y - LANE_TOP) / LANE_H);
  return (i >= 0 && i < LANES) ? i : -1;
}

cv.addEventListener('mousemove', e => {
  if(G.phase !== 'playing'){ G.hoverLane = -1; G.hoverSoldier = null; return; }
  const p = evtPos(e);
  G.hoverLane = laneAt(p.y);
  G.hoverSoldier = null;
  if(G.swapArmed && G.hoverLane >= 0){
    for(const s of G.soldiers){
      if(s.lane !== G.hoverLane) continue;
      if(Math.abs(s.x - p.x) < 38){ G.hoverSoldier = s.id; break; }
    }
  }
});
cv.addEventListener('mouseleave', () => { G.hoverLane = -1; G.hoverSoldier = null; });

cv.addEventListener('click', e => {
  if(G.phase !== 'playing') return;
  const p = evtPos(e);
  const lane = laneAt(p.y);
  if(lane >= 0){
    if(G.swapArmed) trySwap(lane, p.x);
    else deploy(lane);
  }
  if(!muted) bgmStart();
});

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if(e.key >= '1' && e.key <= '4'){
    if(G.phase === 'playing') selectSoldier(ORDER[parseInt(e.key, 10) - 1]);
    e.preventDefault();
  } else if(k === 'q'){
    if(G.phase === 'playing') pushLine();
    e.preventDefault();
  } else if(k === 'w'){
    if(G.phase === 'playing') armSwap();
    e.preventDefault();
  } else if(k === 'e'){
    if(G.phase === 'playing') useRepair();
    e.preventDefault();
  } else if(e.key === ' ' || k === 'p'){
    if(G.phase === 'playing') doPause();
    else if(G.phase === 'paused') doResume();
    e.preventDefault();
  } else if(e.key === 'Escape'){
    if(G.swapArmed){ G.swapArmed = false; syncTools(); }
    else if(G.phase === 'playing') doPause();
    else if(G.phase === 'paused') doResume();
  }
});

function doPause(){
  if(G.phase !== 'playing') return;
  G.phase = 'paused';
  showOv('pause');
  bgmApplyGain();
  sfx('deploy');
}
function doResume(){
  if(G.phase !== 'paused') return;
  G.phase = 'playing';
  hideOv('pause');
  bgmApplyGain();
}

/* ------- 按钮 ------- */
document.getElementById('btnPause').addEventListener('click', doPause);
document.getElementById('btnResume').addEventListener('click', doResume);
document.getElementById('btnMute').addEventListener('click', function(){
  toggleMute();
  if(!muted) sfx('deploy');
});
document.getElementById('toolPush').addEventListener('click', function(){ pushLine(); });
document.getElementById('toolSwap').addEventListener('click', function(){ armSwap(); });
document.getElementById('toolRepair').addEventListener('click', function(){ useRepair(); });
document.getElementById('btnStart').addEventListener('click', () => {
  AC();
  bgmStart();
  const cleared = clearedList();
  let idx = 0;
  for(let i = 0; i < LEVELS.length; i++){
    if(cleared.indexOf(i) < 0){ idx = i; break; }
    idx = Math.min(i + 1, LEVELS.length - 1);
  }
  startLevel(idx);
});
document.getElementById('btnRetry').addEventListener('click', () => startLevel(G.lvIdx));
document.getElementById('btnNext').addEventListener('click', () => {
  const next = Math.min(G.lvIdx + 1, LEVELS.length - 1);
  startLevel(next);
});
document.getElementById('btnBack').addEventListener('click', () => {
  G.phase = 'menu';
  hideOv('result');
  showOv('menu');
  document.getElementById('bossbar').classList.remove('show');
});

/* ------- 每帧 UI 同步 ------- */
const hudCache = {hp:-1, en:-1, wave:-1, boss:-1, slow:-1};
function syncUI(){
  if(!G.level || G.phase === 'menu') return;
  const hp = Math.max(0, Math.round(G.baseHp));
  const hpKey = G.wallBroken ? 'broken' : hp;
  if(hpKey !== hudCache.hp){
    hudCache.hp = hpKey;
    document.getElementById('hpNum').textContent = G.wallBroken ? '已破' : hp;
    const pct = G.wallBroken ? 0 : clamp(G.baseHp / G.baseMax * 100, 0, 100);
    const el = document.getElementById('hpFill');
    el.style.width = pct + '%';
    el.style.filter = pct < 35 ? 'saturate(1.6) brightness(1.05)' : '';
  }
  const slowPct = Math.round((1 - slowMul()) * 100);
  if(slowPct !== hudCache.slow){
    hudCache.slow = slowPct;
    document.getElementById('slowNum').textContent = slowPct + '%';
  }
  const en = Math.floor(G.energy);
  if(en !== hudCache.en){
    hudCache.en = en;
    document.getElementById('enNum').textContent = en;
    document.getElementById('enFill').style.width = clamp(en / 3, 0, 100) + '%';
  }
  if(G.waveNow !== hudCache.wave){
    hudCache.wave = G.waveNow;
    const pips = document.getElementById('pips');
    let html = '';
    for(let i = 0; i < G.waveTotal; i++)
      html += '<div class="pip' + (i < G.waveNow - 1 ? ' done' : '') + '"></div>';
    pips.innerHTML = html;
  }
  if(G.boss){
    const pct = Math.max(0, G.boss.hp / G.boss.maxHp * 100);
    if(Math.abs(pct - hudCache.boss) > 0.5){
      hudCache.boss = pct;
      document.getElementById('bossFill').style.width = pct + '%';
      document.getElementById('bossHpTxt').textContent = Math.ceil(pct) + '%';
    }
  }
  syncDock();
  syncTools();
}

/* ------- 局间门禁：每玩 5 分钟答一题 ------- */
let gate = null;
function createGate(){
  if(!window.Gate) return;
  gate = window.Gate.create({
    everyMinutes: 5,
    challenges: ['quick-math', 'poem', 'english'],
    kicker: '局间门禁 · 钢铁防线',
    title: '先过一道关卡',
    note: '防线已经守了 5 分钟。答对这道题，才能接着打。',
    onLock: function(){
      G.gatePaused = true;
      bgmApplyGain();
    },
    onUnlock: function(){
      G.gatePaused = false;
      lastT = performance.now();
      bgmApplyGain();
    }
  });
}

/* ------- 主循环 ------- */
// 休息不改关卡状态，结束时保留手动暂停和未答完的门禁。
let resting = window.PlayClock && window.PlayClock.status().breaking;
let lastT = performance.now();
document.addEventListener('playclock:breakstart', () => {
  resting = true;
  bgmApplyGain();
});
document.addEventListener('playclock:breakend', () => {
  resting = false;
  lastT = performance.now();
  bgmApplyGain();
});
function loop(now){
  const dt = Math.max(0, Math.min(0.045, (now - lastT) / 1000));
  lastT = now;
  if(resting){ requestAnimationFrame(loop); return; }
  if(gate && gate.locked){ render(); syncUI(); requestAnimationFrame(loop); return; }
  update(dt);
  if(gate && G.phase === 'playing') gate.tick(dt);
  render();
  syncUI();
  requestAnimationFrame(loop);
}

/* ------- 启动 ------- */
fit();
document.body.classList.add('in-menu');
setMuted(true);
G.theme = THEMES.city;
G.baseMax = 1; G.baseHp = 1;
buildBackdrop('city');
initWeather('city');
buildLevelGrid();
buildDock();
createGate();
syncHUD();
requestAnimationFrame(loop);
})();

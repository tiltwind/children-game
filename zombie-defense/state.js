/* 钢铁防线 · 运行状态、存档与共享计算 */
(function (global) {
  "use strict";

  const app = global.Defense;
  const State = app.State = {};
  const WALL_X0 = app.Config.WALL_X0;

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
     存档
     ========================================================= */
  function clearedList(){
    try{ return JSON.parse(localStorage.getItem('steelline_cleared') || '[]'); }catch(e){ return []; }
  }
  function markCleared(i){
    const list = clearedList();
    if(list.indexOf(i) < 0){ list.push(i); }
    try{ localStorage.setItem('steelline_cleared', JSON.stringify(list)); }catch(e){}
  }

  // 休息独立于手动暂停和未答完的门禁。
  State.resting = window.PlayClock && window.PlayClock.status().breaking;

  State.G = G;
  State.rand = rand;
  State.randi = randi;
  State.dist = dist;
  State.markCleared = markCleared;
  State.clamp = clamp;
  State.clearedList = clearedList;
})(window);

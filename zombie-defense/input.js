/* 钢铁防线 · 键鼠、触屏与页面事件 */
(function (global) {
  "use strict";

  const app = global.Defense;
  const G = app.State.G;
  const clearedList = app.State.clearedList;
  const H = app.Config.H;
  const LANES = app.Config.LANES;
  const LANE_H = app.Config.LANE_H;
  const LANE_TOP = app.Config.LANE_TOP;
  const LEVELS = app.Config.LEVELS;
  const ORDER = app.Config.ORDER;
  const W = app.Config.W;
  const AC = app.Audio.AC;
  const bgmApplyGain = app.Audio.bgmApplyGain;
  const bgmStart = app.Audio.bgmStart;
  const sfx = app.Audio.sfx;
  const toggleMute = app.Audio.toggleMute;
  const cv = app.Render.canvas;

  /* =========================================================
     交互
     ========================================================= */
  function fit(){
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    const frame = document.getElementById('frame');
    frame.style.transform = 'translate(-50%,-50%) scale(' + s + ')';
  }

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

  function bindEvents(actions) {
    window.addEventListener('resize', fit);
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
        if(G.swapArmed) actions.trySwap(lane, p.x);
        else actions.deploy(lane);
      }
      if(!app.Audio.isMuted()) bgmStart();
    });

    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if(e.key >= '1' && e.key <= '4'){
        if(G.phase === 'playing') actions.selectSoldier(ORDER[parseInt(e.key, 10) - 1]);
        e.preventDefault();
      } else if(k === 'q'){
        if(G.phase === 'playing') actions.pushLine();
        e.preventDefault();
      } else if(k === 'w'){
        if(G.phase === 'playing') actions.armSwap();
        e.preventDefault();
      } else if(k === 'e'){
        if(G.phase === 'playing') actions.useRepair();
        e.preventDefault();
      } else if(e.key === ' ' || k === 'p'){
        if(G.phase === 'playing') doPause();
        else if(G.phase === 'paused') doResume();
        e.preventDefault();
      } else if(e.key === 'Escape'){
        if(G.swapArmed){ G.swapArmed = false; actions.syncTools(); }
        else if(G.phase === 'playing') doPause();
        else if(G.phase === 'paused') doResume();
      }
    });

    function doPause(){
      if(G.phase !== 'playing') return;
      G.phase = 'paused';
      actions.showOv('pause');
      bgmApplyGain();
      sfx('deploy');
    }
    function doResume(){
      if(G.phase !== 'paused') return;
      G.phase = 'playing';
      actions.hideOv('pause');
      bgmApplyGain();
    }

    /* ------- 按钮 ------- */
    document.getElementById('btnPause').addEventListener('click', doPause);
    document.getElementById('btnResume').addEventListener('click', doResume);
    document.getElementById('btnMute').addEventListener('click', function(){
      toggleMute();
      if(!app.Audio.isMuted()) sfx('deploy');
    });
    document.getElementById('toolPush').addEventListener('click', function(){ actions.pushLine(); });
    document.getElementById('toolSwap').addEventListener('click', function(){ actions.armSwap(); });
    document.getElementById('toolRepair').addEventListener('click', function(){ actions.useRepair(); });
    document.getElementById('btnStart').addEventListener('click', () => {
      AC();
      bgmStart();
      const cleared = clearedList();
      let idx = 0;
      for(let i = 0; i < LEVELS.length; i++){
        if(cleared.indexOf(i) < 0){ idx = i; break; }
        idx = Math.min(i + 1, LEVELS.length - 1);
      }
      actions.startLevel(idx);
    });
    document.getElementById('btnRetry').addEventListener('click', () => actions.startLevel(G.lvIdx));
    document.getElementById('btnNext').addEventListener('click', () => {
      const next = Math.min(G.lvIdx + 1, LEVELS.length - 1);
      actions.startLevel(next);
    });
    document.getElementById('btnBack').addEventListener('click', () => {
      G.phase = 'menu';
      actions.hideOv('result');
      actions.showOv('menu');
      document.getElementById('bossbar').classList.remove('show');
    });
  }

  app.Input = {
    fit: fit,
    bindEvents: bindEvents
  };
})(window);

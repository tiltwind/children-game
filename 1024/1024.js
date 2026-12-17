(function(){
  "use strict";
  const S = 4, GOAL = 1024;
  const boardEl = document.getElementById('board');
  const tilesEl = document.getElementById('tiles');
  const fxEl    = document.getElementById('fx');
  const wrapEl  = document.getElementById('wrap');
  const cellsEl = document.getElementById('cells');
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 禁用本地存储时，最高分和静音状态仍由本页变量保存。
  function readSetting(key){
    try{ return localStorage.getItem(key); }catch(e){ return null; }
  }
  function saveSetting(key, value){
    try{ localStorage.setItem(key, value); }catch(e){ /* 仅本页生效 */ }
  }

  const TILE_COLORS = {
    2:'#efe1cb',4:'#e9d6b8',8:'#e7c98e',16:'#e2b96f',32:'#d79f52',
    64:'#cf8740',128:'#c46f36',256:'#ad5530',512:'#97402c',1024:'#396e5c',2048:'#27503f'
  };
  const colorOf = v => TILE_COLORS[v] || '#2f5c4d';

  /* ===================== 音效（Web Audio 现场合成） ===================== */
  const Sound = (function(){
    let ctx = null, master = null, noiseBuf = null;
    let muted = readSetting('t1024-mute') === '1';
    function ensure(){
      if(ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.32;
      master.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for(let i=0;i<len;i++) ch[i] = Math.random()*2-1;
    }
    function gate(){ ensure(); if(!ctx) return false; if(ctx.state === 'suspended') ctx.resume(); return !muted; }
    function burst(t, dur, f1, f2, q, vol){
      const src = ctx.createBufferSource(); src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f1, t); bp.frequency.exponentialRampToValueAtTime(f2, t+dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur*0.4));
      g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
      src.connect(bp).connect(g).connect(master);
      src.start(t); src.stop(t+dur+0.02);
    }
    function tone(t, freq, dur, vol, type){
      const o = ctx.createOscillator(); o.type = type || 'triangle';
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t+0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
      o.frequency.setValueAtTime(freq, t);
      o.connect(g).connect(master);
      o.start(t); o.stop(t+dur+0.02);
    }
    return {
      isMuted(){ return muted; },
      setMuted(m){
        muted = m; saveSetting('t1024-mute', m ? '1' : '0');
        if(ctx && master){
          const t = ctx.currentTime;
          master.gain.cancelScheduledValues(t);
          master.gain.linearRampToValueAtTime(m ? 0 : 0.32, t + 0.06);
        }
      },
      play(kind, lvl){
        if(!gate()) return;
        const t = ctx.currentTime;
        switch(kind){
          case 'move':
            burst(t, 0.13, 760, 240, 1.1, 0.10);
            break;
          case 'invalid':
            burst(t, 0.11, 260, 120, 1.4, 0.06);
            tone(t, 92, 0.13, 0.05, 'sine');
            break;
          case 'spawn':
            burst(t, 0.045, 3400, 2100, 3.2, 0.035);
            break;
          case 'merge': {
            const n = Math.max(0, (lvl||1) - 1);           // 0 → 2, 1 → 4 …
            const base = 232 + n * 34;
            tone(t, base, 0.19, 0.11, 'triangle');
            tone(t, base * 2.02, 0.13, 0.035, 'sine');
            burst(t, 0.05, 2600 + n*80, 1500, 5.5, 0.055);
            if(n >= 4){                                     // 32 以上加一声木鱼般的低频
              tone(t+0.02, base * 0.5, 0.3, 0.05, 'sine');
            }
            break;
          }
          case 'combo':
            tone(t, 720, 0.12, 0.06, 'sine');
            tone(t+0.09, 940, 0.14, 0.055, 'sine');
            break;
          case 'power':
            burst(t, 0.15, 900, 380, 1.6, 0.07);
            tone(t+0.02, 420, 0.2, 0.06, 'sine');
            break;
          case 'win':
            [523, 659, 784, 988, 1319].forEach((f,i)=>{
              tone(t + i*0.085, f, 0.32, 0.07, 'triangle');
            });
            break;
          case 'lose':
            [262, 220, 175, 131].forEach((f,i)=>{
              tone(t + i*0.11, f, 0.3, 0.06, 'sine');
            });
            break;
        }
      }
    };
  })();

  /* ===================== 几何 ===================== */
  let CELL = 100;
  function layout(){
    const W = boardEl.clientWidth;
    const pad = Math.max(9, W * 0.033);
    const gap = Math.max(7, W * 0.026);
    const cell = (W - 2*pad - 3*gap) / 4;
    CELL = cell;
    boardEl.style.setProperty('--pad', pad + 'px');
    boardEl.style.setProperty('--gap', gap + 'px');
    boardEl.style.setProperty('--cell', cell + 'px');
    tiles.forEach(t => sizeTile(t));
  }
  function sizeTile(t){
    if(!t.el) return;
    const v = t.v;
    const k = v < 10 ? 0.46 : v < 100 ? 0.40 : v < 1000 ? 0.315 : 0.285;
    t.num.style.fontSize = Math.round(CELL * k) + 'px';
  }
  function centerOf(r, c){
    const pad = parseFloat(boardEl.style.getPropertyValue('--pad')) || 0;
    const gap = parseFloat(boardEl.style.getPropertyValue('--gap')) || 0;
    return { x: pad + c*(CELL+gap) + CELL/2, y: pad + r*(CELL+gap) + CELL/2 };
  }

  /* ===================== 状态 ===================== */
  let tiles = [], idc = 1;
  let score = 0, best = Number(readSetting('t1024-best') || 0);
  let moves = 0, combo = 0, maxTile = 2;
  let over = false, won = false, keepGoing = false, locked = false, queued = null;
  let broke = false, counted = false;   // 全站休息中 / 本局是否已记入「玩满 5 次」

  // 全站强制休息：休息期间不接受任何操作
  document.addEventListener('playclock:breakstart', () => { broke = true; });
  document.addEventListener('playclock:breakend',  () => { broke = false; });

  // 一局真正走完（达成或推不动）才计一次，接着冲 2048 不重复计
  function countOnce(){
    if(counted) return;
    counted = true;
    if(window.GameLimit) window.GameLimit.count('1024');
  }
  let history = null, hammer = false;
  const powers = { undo:3, hammer:1, shuffle:1 };

  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), bestEl = $('best'), maxEl = $('maxTile'), movesEl = $('moves'),
        barEl = $('bar'), comboEl = $('combo');

  function occupancy(){
    const g = Array.from({length:S}, () => Array(S).fill(null));
    for(const t of tiles){ if(!t.dead) g[t.r][t.c] = t; }
    return g;
  }

  /* ===================== 渲染 ===================== */
  function createEl(t){
    const el = document.createElement('div');
    el.className = 'tile';
    el.dataset.v = t.v;
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = t.v;
    el.appendChild(num);
    el.style.setProperty('--r', t.r);
    el.style.setProperty('--c', t.c);
    t.el = el; t.num = num;
    tilesEl.appendChild(el);
    sizeTile(t);
  }
  function place(t){
    if(!t.el) return;
    t.el.style.setProperty('--r', t.r);
    t.el.style.setProperty('--c', t.c);
  }
  function repaint(t){
    t.el.dataset.v = t.v;
    t.num.textContent = t.v;
    sizeTile(t);
  }
  function addTile(v, r, c){
    const t = { id: idc++, v, r, c, dead:false };
    tiles.push(t);
    createEl(t);
    return t;
  }
  function emptyCells(){
    const g = occupancy(), out = [];
    for(let r=0;r<S;r++) for(let c=0;c<S;c++) if(!g[r][c]) out.push([r,c]);
    return out;
  }
  function addRandom(announce){
    const cells = emptyCells();
    if(!cells.length) return null;
    const [r,c] = cells[Math.floor(Math.random()*cells.length)];
    const v = Math.random() < 0.9 ? 2 : 4;
    const t = addTile(v, r, c);
    if(announce){ t.el.classList.add('pop'); Sound.play('spawn'); }
    return t;
  }

  /* ===================== 特效 ===================== */
  function shake(){
    if(RM) return;
    wrapEl.classList.remove('shake');
    void wrapEl.offsetWidth;
    wrapEl.classList.add('shake');
    setTimeout(() => wrapEl.classList.remove('shake'), 340);
  }
  function burst(r, c, v){
    if(RM) return;
    const {x, y} = centerOf(r, c);
    const base = colorOf(v);
    const n = v >= 128 ? 9 : 6;
    for(let i=0;i<n;i++){
      const s = document.createElement('div');
      s.className = 'shard';
      const ang = (Math.PI*2*i)/n + Math.random()*0.6;
      const dist = CELL*0.28 + Math.random()*CELL*0.32;
      s.style.setProperty('--tx', Math.cos(ang)*dist + 'px');
      s.style.setProperty('--ty', Math.sin(ang)*dist + 'px');
      s.style.setProperty('--rot', (Math.random()*220-110) + 'deg');
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      const size = Math.max(4, CELL * (0.045 + Math.random()*0.04));
      s.style.width = s.style.height = size + 'px';
      s.style.background = base;
      s.style.boxShadow = '0 0 12px rgba(0,0,0,.35)';
      const life = 560 + Math.random()*160;
      s.style.animationDuration = life + 'ms';
      fxEl.appendChild(s);
      setTimeout(() => s.remove(), life + 60);
    }
    if(v >= 128){
      const ring = document.createElement('div');
      ring.className = 'ring';
      ring.style.left = x + 'px'; ring.style.top = y + 'px';
      fxEl.appendChild(ring);
      setTimeout(() => ring.remove(), 560);
    }
  }
  function floatText(r, c, text){
    if(RM) return;
    const {x, y} = centerOf(r, c);
    const el = document.createElement('div');
    el.className = 'float';
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = (y - CELL*0.58) + 'px';
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }
  function comboTag(text){
    if(RM) return;
    const el = document.createElement('div');
    el.className = 'combo-tag';
    el.textContent = text;
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 600);
  }

  /* ===================== 计分与 HUD ===================== */
  function updateHUD(){
    scoreEl.textContent = score.toLocaleString();
    bestEl.textContent = best.toLocaleString();
    maxEl.textContent = maxTile;
    movesEl.textContent = moves;
    comboEl.textContent = combo;
    const lo = Math.log2(2), hi = Math.log2(GOAL);
    const p = Math.min(1, Math.max(0, (Math.log2(maxTile) - lo) / (hi - lo)));
    barEl.style.width = (6 + p*94) + '%';
    barEl.style.background = maxTile >= GOAL
      ? 'linear-gradient(90deg,#7fbf9d,#f2d18a)'
      : 'linear-gradient(90deg,#bb8244,#e0a95c)';
    if(score > best){
      best = score;
      saveSetting('t1024-best', String(best));
      bestEl.textContent = best.toLocaleString();
    }
    ['undo','hammer','shuffle'].forEach(k => {
      const btn = $('p-' + k);
      $('n-' + k).textContent = powers[k];
      btn.disabled = powers[k] <= 0 || over || locked || (k === 'undo' && !history);
      if(k === 'hammer') btn.classList.toggle('on', hammer);
    });
    tiles.forEach(t => t.el && t.el.classList.toggle('pick', hammer));
  }

  /* ===================== 移动 ===================== */
  function buildLines(dir){
    const fwd = [0,1,2,3], back = [3,2,1,0];
    const rr = dir === 'down' ? back : fwd;
    const cc = dir === 'right' ? back : fwd;
    const lines = [];
    if(dir === 'left' || dir === 'right'){
      for(let r=0;r<S;r++) lines.push(cc.map(c => [r,c]));
    } else {
      for(let c=0;c<S;c++) lines.push(rr.map(r => [r,c]));
    }
    return lines;
  }

  function snapshot(){
    return {
      tiles: tiles.map(t => ({id:t.id, v:t.v, r:t.r, c:t.c})),
      score, moves, combo, maxTile
    };
  }

  function doMove(dir){
    if(over || locked || broke) return;
    if(hammer) return;                       // 敲除模式下不响应方向
    const occ = occupancy();
    const lines = buildLines(dir);
    const before = snapshot();
    let moved = false;
    const merges = [];

    for(const line of lines){
      const seq = [];
      for(const [r,c] of line){ const t = occ[r][c]; if(t) seq.push(t); }
      let k = 0, prev = null;
      for(const t of seq){
        if(prev && prev.v === t.v){
          prev.v *= 2;
          t.dead = true;
          t.r = prev.r; t.c = prev.c;
          moved = true;
          merges.push({ v: prev.v, r: prev.r, c: prev.c, tile: prev });
          prev = null;
        } else {
          const [r,c] = line[k];
          if(t.r !== r || t.c !== c) moved = true;
          t.r = r; t.c = c;
          k++; prev = t;
        }
      }
    }

    if(!moved){
      Sound.play('invalid');
      combo = 0;
      wrapEl.animate
        ? (!RM && wrapEl.animate(
            [{transform:'translateX(0)'},{transform:'translateX(-3px)'},{transform:'translateX(3px)'},{transform:'translateX(0)'}],
            {duration:160, easing:'ease-out'})
          )
        : null;
      updateHUD();
      return;
    }

    history = before;
    moves++;

    if(merges.length){
      combo = combo + 1;
    } else {
      combo = 0;
    }
    const mult = 1 + Math.min(Math.max(combo - 1, 0), 5) * 0.2;
    const mergedSum = merges.reduce((a,m) => a + m.v, 0);
    const gained = Math.round(mergedSum * mult);
    score += gained;

    tiles.forEach(place);
    Sound.play('move');
    updateHUD();

    locked = true;
    setTimeout(() => settle(merges, gained, mult), 140);
  }

  function settle(merges, gained, mult){
    tiles = tiles.filter(t => {
      if(t.dead){ t.el && t.el.remove(); return false; }
      return true;
    });

    for(const m of merges){
      const t = m.tile;
      if(!t.el) continue;
      repaint(t);
      t.el.classList.remove('pop');
      if(!RM){
        void t.el.offsetWidth;
        t.el.classList.add('pop');
      }
      burst(m.r, m.c, t.v);
    }

    if(merges.length){
      const top = merges.reduce((a,b) => b.v > a.v ? b : a);
      Sound.play('merge', Math.log2(top.v));
      floatText(top.r, top.c, '+' + gained);
      if(top.v >= 128) shake();
      if(combo >= 2){
        comboTag('连击 ' + combo + ' ×' + mult.toFixed(1).replace('.0',''));
        Sound.play('combo');
      }
    }

    maxTile = tiles.reduce((a,t) => Math.max(a, t.v), maxTile);
    addRandom(true);
    locked = false;
    updateHUD();
    checkState();

    if(queued && !over){
      const q = queued; queued = null;
      doMove(q);
    }
  }

  /* ===================== 结束判定 ===================== */
  function hasMove(){
    const g = occupancy();
    for(let r=0;r<S;r++) for(let c=0;c<S;c++){
      if(!g[r][c]) return true;
      const v = g[r][c].v;
      if(r+1<S && g[r+1][c] && g[r+1][c].v === v) return true;
      if(c+1<S && g[r][c+1] && g[r][c+1].v === v) return true;
    }
    return false;
  }

  function checkState(){
    if(!won && maxTile >= GOAL){
      showWin();
      return;
    }
    if(!hasMove()){
      endGame();
    }
  }

  const overlay = $('overlay');
  const resultEl = $('result');
  const stageEl = document.querySelector('.stage');

  function hideOverlay(){
    overlay.classList.remove('on');
    resultEl.classList.remove('on');
    stageEl.classList.remove('finished');
  }

  function showResult(kind){
    stageEl.classList.add('finished');
    overlay.classList.add('on');
    $('r-kicker').textContent = kind === 'win' ? '达成 · 深青釉' : '终局 · 四面都推不动';
    $('r-score').textContent = score.toLocaleString();
    $('r-meta').innerHTML = '最大牌 <b>' + maxTile + '</b> · <b>' + moves + '</b> 步 · 连击 <b>' + combo + '</b>';
    const acts = $('r-actions');
    acts.innerHTML = '';
    const save = document.createElement('button');
    save.className = 'btn primary';
    save.textContent = '保存战果';
    save.onclick = () => savePoster(kind);
    acts.appendChild(save);
    if(kind === 'win'){
      const go = document.createElement('button');
      go.className = 'btn';
      go.textContent = '接着冲 2048';
      go.onclick = () => { keepGoing = true; hideOverlay(); };
      acts.appendChild(go);
    }
    const again = document.createElement('button');
    again.className = 'btn';
    again.textContent = kind === 'win' ? '重开一局' : '再来一局';
    again.onclick = reset;
    acts.appendChild(again);
    resultEl.classList.add('on');
  }

  function showWin(){
    won = true;
    countOnce();
    Sound.play('win');
    showResult('win');
  }
  function endGame(){
    over = true;
    countOnce();
    Sound.play('lose');
    showResult('lose');
  }

  /* ---------- 战果图：把最终布局画成一张横图 ---------- */
  function roundRect(c, x, y, w, h, r){
    if(c.roundRect){ c.beginPath(); c.roundRect(x, y, w, h, r); return; }
    c.beginPath();
    c.moveTo(x+r, y); c.lineTo(x+w-r, y); c.quadraticCurveTo(x+w, y, x+w, y+r);
    c.lineTo(x+w, y+h-r); c.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
    c.lineTo(x+r, y+h); c.quadraticCurveTo(x, y+h, x, y+h-r);
    c.lineTo(x, y+r); c.quadraticCurveTo(x, y, x+r, y);
    c.closePath();
  }
  function savePoster(kind){
    const W = 1200, H = 800;
    const cv = document.createElement('canvas');
    cv.width = W*2; cv.height = H*2;
    const c = cv.getContext('2d');
    c.scale(2, 2);

    // 底色
    const bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#241811'); bg.addColorStop(.55, '#170f0b'); bg.addColorStop(1, '#110b08');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    const glow = c.createRadialGradient(880, 60, 0, 880, 60, 620);
    glow.addColorStop(0, 'rgba(224,169,92,.14)'); glow.addColorStop(1, 'rgba(224,169,92,0)');
    c.fillStyle = glow; c.fillRect(0, 0, W, H);
    const vig = c.createRadialGradient(W/2, H/2, H*0.3, W/2, H/2, H*0.95);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,.55)');
    c.fillStyle = vig; c.fillRect(0, 0, W, H);

    // 木框 + 棋盘
    const BX = 70, BY = 108, BW = 640;
    const wood = c.createLinearGradient(BX, BY, BX+BW, BY+BW);
    wood.addColorStop(0, '#6a4834'); wood.addColorStop(.5, '#402a1c'); wood.addColorStop(1, '#543724');
    c.fillStyle = wood;
    roundRect(c, BX, BY, BW, BW, 26); c.fill();
    c.strokeStyle = 'rgba(255,226,196,.16)'; c.lineWidth = 1;
    roundRect(c, BX+0.5, BY+0.5, BW-1, BW-1, 26); c.stroke();

    const IP = 16;              // 框内边距
    const IX = BX + IP, IY = BY + IP, IW = BW - IP*2;
    c.fillStyle = '#1a110d';
    roundRect(c, IX, IY, IW, IW, 16); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 2;
    roundRect(c, IX, IY, IW, IW, 16); c.stroke();

    const pad = IW * 0.033, gap = IW * 0.026;
    const cell = (IW - pad*2 - gap*3) / 4;

    // 空格
    for(let r=0;r<4;r++) for(let cc=0;cc<4;cc++){
      const x = IX + pad + cc*(cell+gap), y = IY + pad + r*(cell+gap);
      c.fillStyle = 'rgba(255,220,186,.055)';
      roundRect(c, x, y, cell, cell, 8); c.fill();
      c.fillStyle = 'rgba(0,0,0,.3)';
      roundRect(c, x, y+cell-3, cell, 3, 0); c.fill();
    }

    // 牌
    const dark = v => v >= 128;
    tiles.forEach(t => {
      const v = t.v;
      const x = IX + pad + t.c*(cell+gap), y = IY + pad + t.r*(cell+gap);
      const base = colorOf(v);
      c.save();
      c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 14; c.shadowOffsetY = 6;
      const g = c.createLinearGradient(x, y, x, y+cell);
      g.addColorStop(0, '#fff'); g.addColorStop(0.08, base);
      g.addColorStop(1, base);
      c.fillStyle = base;
      roundRect(c, x, y, cell, cell, 9); c.fill();
      c.restore();

      // 釉面高光
      const hi = c.createLinearGradient(x, y, x, y+cell*0.62);
      hi.addColorStop(0, v >= 128 ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.42)');
      hi.addColorStop(1, 'rgba(255,255,255,0)');
      roundRect(c, x, y, cell, cell*0.62, 9); c.fillStyle = hi; c.fill();
      c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1;
      roundRect(c, x+0.5, y+0.5, cell-1, cell-1, 9); c.stroke();

      // 数字
      const k = v < 10 ? .46 : v < 100 ? .40 : v < 1000 ? .315 : .285;
      c.fillStyle = dark(v) ? '#fff4e5' : '#3c2b20';
      c.font = '700 ' + Math.round(cell*k) + 'px "PingFang SC", "Helvetica Neue", sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(v), x + cell/2, y + cell/2 - 1);
    });

    // 右侧文字
    const RX = 772;
    if('letterSpacing' in c) c.letterSpacing = '1.6px';
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = 'rgba(224,169,92,.9)';
    c.font = '400 13px "Noto Sans SC", "PingFang SC", sans-serif';
    c.fillText(kind === 'win' ? '达成 · 深青釉' : '终局 · 四面都推不动', RX, 190);
    if('letterSpacing' in c) c.letterSpacing = '0px';

    c.fillStyle = '#f8ecda';
    c.font = '800 ' + (kind === 'win' ? 74 : 54) + 'px "Bricolage Grotesque", "PingFang SC", "Noto Sans SC", sans-serif';
    c.fillText(kind === 'win' ? '1024' : '牌面卡住了', RX, 272);

    c.fillStyle = '#9b8c80';
    c.font = '400 13px "Noto Sans SC", "PingFang SC", sans-serif';
    c.fillText('得分', RX, 332);

    c.fillStyle = '#e0a95c';
    c.font = '800 76px "Bricolage Grotesque", "PingFang SC", "Noto Sans SC", sans-serif';
    c.fillText(score.toLocaleString(), RX, 412);

    c.strokeStyle = 'rgba(240,222,198,.2)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(RX, 450); c.lineTo(RX+356, 450); c.stroke();

    const rows = [['最大牌', maxTile], ['步数', moves], ['连击', combo]];
    rows.forEach((row, i) => {
      const y = 488 + i*42;
      c.fillStyle = '#9b8c80';
      c.font = '400 15px "Noto Sans SC", "PingFang SC", sans-serif';
      c.fillText(row[0], RX, y);
      c.fillStyle = '#ecdcc8';
      c.font = '600 20px "Bricolage Grotesque", "PingFang SC", sans-serif';
      c.textAlign = 'right';
      c.fillText(String(row[1]), RX+356, y);
      c.textAlign = 'left';
    });

    // 页脚
    const d = new Date();
    const pad2 = n => String(n).padStart(2, '0');
    c.fillStyle = '#7d6f66';
    c.font = '400 12px "Noto Sans SC", "PingFang SC", sans-serif';
    c.fillText('1024 陶片牌局 · ' + (kind === 'win' ? '炼成深青釉' : '这一局到此为止'), BX, BY+BW+30);
    // 右栏落款
    c.strokeStyle = 'rgba(240,222,198,.16)';
    c.beginPath(); c.moveTo(RX, 640); c.lineTo(RX+356, 640); c.stroke();
    c.fillStyle = '#7d6f66';
    c.font = '400 12px "Noto Sans SC", "PingFang SC", sans-serif';
    c.fillText('记录于 ' + d.getFullYear() + '.' + pad2(d.getMonth()+1) + '.' + pad2(d.getDate()) + '  ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()), RX, 668);

    const stamp = d.getFullYear() + pad2(d.getMonth()+1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
    cv.toBlob(blob => {
      if(!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '1024战果-' + stamp + '.png';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
    }, 'image/png');
  }

  /* ===================== 道具 ===================== */
  function restore(snap){
    tiles.forEach(t => t.el && t.el.remove());
    tiles = [];
    snap.tiles.forEach(s => {
      const t = { id:s.id, v:s.v, r:s.r, c:s.c, dead:false };
      tiles.push(t);
      createEl(t);
      t.el.style.animation = 'none';
    });
    score = snap.score; moves = snap.moves; combo = snap.combo; maxTile = snap.maxTile;
    over = false; locked = false; queued = null;
    hideOverlay();
    updateHUD();
  }

  function useUndo(){
    if(powers.undo <= 0 || locked || over || !history) return;
    powers.undo--;
    Sound.play('power');
    const h = history;
    history = null;
    restore(h);
  }

  function useHammer(){
    if(powers.hammer <= 0 || locked || over) return;
    hammer = !hammer;
    if(hammer) Sound.play('power');
    updateHUD();
  }

  function useShuffle(){
    if(powers.shuffle <= 0 || locked || over) return;
    powers.shuffle--;
    history = snapshot();
    const pos = tiles.map(t => [t.r, t.c]);
    for(let i=pos.length-1;i>0;i--){
      const j = Math.floor(Math.random()*(i+1));
      [pos[i], pos[j]] = [pos[j], pos[i]];
    }
    tiles.forEach((t,i) => { t.r = pos[i][0]; t.c = pos[i][1]; place(t); });
    Sound.play('power');
    updateHUD();
  }

  function hitCell(e){
    const el = e.target.closest ? e.target.closest('.tile') : null;
    if(!el) return;
    const t = tiles.find(x => x.el === el);
    if(!t) return;
    hammer = false;
    powers.hammer--;
    Sound.play('power');
    burst(t.r, t.c, t.v);
    const dying = t;
    t.el.classList.add('dying');
    setTimeout(() => {
      dying.el && dying.el.remove();
      tiles = tiles.filter(x => x !== dying);
      maxTile = tiles.reduce((a,x) => Math.max(a, x.v), 2);
      if(!hasMove()) addRandom(true);
      updateHUD();
      checkState();
    }, 260);
  }

  /* ===================== 重开 ===================== */
  function reset(){
    tiles.forEach(t => t.el && t.el.remove());
    tiles = [];
    score = 0; moves = 0; combo = 0; maxTile = 2;
    over = false; won = false; keepGoing = false;
    locked = false; queued = null; history = null; hammer = false; counted = false;
    powers.undo = 3; powers.hammer = 1; powers.shuffle = 1;
    fxEl.innerHTML = '';
    hideOverlay();
    layout();
    addRandom(false);
    addRandom(false);
    updateHUD();
  }

  /* ===================== 输入 ===================== */
  const KEYMAP = {
    ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down',
    a:'left', d:'right', w:'up', s:'down', A:'left', D:'right', W:'up', S:'down'
  };
  window.addEventListener('keydown', e => {
    if(e.metaKey || e.ctrlKey || e.altKey) return;
    const dir = KEYMAP[e.key];
    if(dir){
      e.preventDefault();
      if(locked && !over) { queued = dir; return; }
      doMove(dir);
      return;
    }
    if(e.key === 'z' || e.key === 'Z'){ e.preventDefault(); useUndo(); }
  });

  let down = null;
  boardEl.addEventListener('pointerdown', e => {
    if(hammer){ return; }
    down = { x:e.clientX, y:e.clientY, t:Date.now() };
  });
  boardEl.addEventListener('pointerup', e => {
    if(hammer){ hitCell(e); down = null; return; }
    if(!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down = null;
    if(Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    const dir = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up');
    if(locked && !over){ queued = dir; return; }
    doMove(dir);
  });
  boardEl.addEventListener('pointercancel', () => { down = null; });

  $('p-undo').addEventListener('click', useUndo);
  $('p-hammer').addEventListener('click', useHammer);
  $('p-shuffle').addEventListener('click', useShuffle);
  $('restart').addEventListener('click', reset);

  const muteBtn = $('mute');
  muteBtn.setAttribute('aria-checked', String(!Sound.isMuted()));
  muteBtn.addEventListener('click', () => {
    Sound.setMuted(!Sound.isMuted());
    muteBtn.setAttribute('aria-checked', String(!Sound.isMuted()));
    if(!Sound.isMuted()) Sound.play('spawn');
  });

  /* ===================== 启动 ===================== */
  for(let i=0;i<S*S;i++){
    const c = document.createElement('div');
    c.className = 'cell';
    cellsEl.appendChild(c);
  }
  window.addEventListener('resize', () => { layout(); });
  if(window.ResizeObserver){
    new ResizeObserver(() => layout()).observe(boardEl);
  }
  layout();
  addRandom(false);
  addRandom(false);
  updateHUD();
})();

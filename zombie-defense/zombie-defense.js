/* 钢铁防线 · 游戏流程、模拟更新与启动 */
(function (global) {
  "use strict";

  const app = global.Defense;
  const G = app.State.G;
  const clamp = app.State.clamp;
  const clearedList = app.State.clearedList;
  const dist = app.State.dist;
  const markCleared = app.State.markCleared;
  const rand = app.State.rand;
  const randi = app.State.randi;
  const BREACH_LINE_X = app.Config.BREACH_LINE_X;
  const H = app.Config.H;
  const LANES = app.Config.LANES;
  const LANE_Y = app.Config.LANE_Y;
  const LEVELS = app.Config.LEVELS;
  const ORDER = app.Config.ORDER;
  const PUSH_COSTS = app.Config.PUSH_COSTS;
  const SLOTS = app.Config.SLOTS;
  const SLOW_PER_PX = app.Config.SLOW_PER_PX;
  const SOLDIERS = app.Config.SOLDIERS;
  const SPAWN_X = app.Config.SPAWN_X;
  const THEMES = app.Config.THEMES;
  const W = app.Config.W;
  const WALL_STEP = app.Config.WALL_STEP;
  const WALL_STEP_MAX = app.Config.WALL_STEP_MAX;
  const WALL_X0 = app.Config.WALL_X0;
  const ZOMBIES = app.Config.ZOMBIES;
  const autoSound = app.Audio.autoSound;
  const bgmApplyGain = app.Audio.bgmApplyGain;
  const bgmBoss = app.Audio.bgmBoss;
  const bgmStart = app.Audio.bgmStart;
  const bgmTheme = app.Audio.bgmTheme;
  const sfx = app.Audio.sfx;
  const DPR = app.Render.DPR;
  const bgCanvas = app.Render.bgCanvas;
  const buildBackdrop = app.Render.buildBackdrop;
  const State = app.State;
  const setMuted = app.Audio.setMuted;
  const render = app.Render.render;
  const fit = app.Input.fit;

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
      buildLevelGrid();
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
      resetWeatherP(p, false);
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
  let lastT = performance.now();
  document.addEventListener('playclock:breakstart', () => {
    State.resting = true;
    bgmApplyGain();
  });
  document.addEventListener('playclock:breakend', () => {
    State.resting = false;
    lastT = performance.now();
    bgmApplyGain();
  });
  function loop(now){
    const dt = Math.max(0, Math.min(0.045, (now - lastT) / 1000));
    lastT = now;
    if(State.resting){ requestAnimationFrame(loop); return; }
    if(gate && gate.locked){ render(); syncUI(); requestAnimationFrame(loop); return; }
    update(dt);
    if(gate && G.phase === 'playing') gate.tick(dt);
    render();
    syncUI();
    requestAnimationFrame(loop);
  }

  /* ------- 启动 ------- */
  fit();
  app.Input.bindEvents({
    trySwap: trySwap,
    deploy: deploy,
    selectSoldier: selectSoldier,
    pushLine: pushLine,
    armSwap: armSwap,
    useRepair: useRepair,
    syncTools: syncTools,
    showOv: showOv,
    hideOv: hideOv,
    startLevel: startLevel
  });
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
})(window);

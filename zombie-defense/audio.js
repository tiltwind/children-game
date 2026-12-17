/* 钢铁防线 · 合成音效与音乐 */
(function (global) {
  "use strict";

  const app = global.Defense;
  const State = app.State;
  const G = app.State.G;
  const LEVELS = app.Config.LEVELS;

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
    const v = (muted || State.resting) ? 0 : ((G.phase === 'paused' || G.gatePaused) ? 0.4 : 1);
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

  app.Audio = {
    isMuted: function () { return muted; },
    bgmTheme: bgmTheme,
    autoSound: autoSound,
    bgmStart: bgmStart,
    sfx: sfx,
    bgmBoss: bgmBoss,
    bgmApplyGain: bgmApplyGain,
    toggleMute: toggleMute,
    AC: AC,
    setMuted: setMuted
  };
})(window);

/* 穿云战机 · 合成音效与音乐 */
(function (global) {
  "use strict";

  var app = global.Plane;
  var MUTE_KEY = app.State.MUTE_KEY;
  var loadNumber = app.State.loadNumber;

  /* ---------------- 音效（WebAudio 合成，无外部资源） ---------------- */
  var SFX = {
    ctx: null,
    muted: false,
    init: function () {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!this.ctx) this.ctx = new AC();
        if (this.ctx.state === 'suspended') this.ctx.resume();
      } catch (e) { /* 不支持音频时静默 */ }
    },
    tone: function (freq, dur, type, gain, slideTo) {
      if (this.muted) return;
      this.init();
      var c = this.ctx;
      if (!c) return;
      try {
        var o = c.createOscillator();
        var g = c.createGain();
        o.type = type || 'sine';
        o.frequency.value = freq;
        var now = c.currentTime;
        if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gain || 0.1, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        o.connect(g).connect(c.destination);
        o.start(now);
        o.stop(now + dur + 0.03);
      } catch (e) { /* 音频节点异常忽略 */ }
    },
    noise: function (dur, gain, cutoff) {
      if (this.muted) return;
      this.init();
      var c = this.ctx;
      if (!c) return;
      try {
        var len = Math.max(1, Math.floor(c.sampleRate * dur));
        var buf = c.createBuffer(1, len, c.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        var src = c.createBufferSource();
        src.buffer = buf;
        var f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = cutoff || 900;
        var g = c.createGain();
        g.gain.value = gain || 0.18;
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
        src.connect(f).connect(g).connect(c.destination);
        src.start();
      } catch (e) { /* ignore */ }
    },
    pickup: function (pitch) {
      var p = pitch || 880;
      this.tone(p, 0.09, 'triangle', 0.09);
      var self = this;
      setTimeout(function () { self.tone(p * 1.5, 0.1, 'triangle', 0.07); }, 55);
    },
    tick: function (combo) {
      var f = 520 + Math.min(360, (combo || 0) * 26);
      this.tone(f, 0.06, 'square', 0.05);
    },
    dash: function () {
      this.noise(0.3, 0.22, 1600);
      this.tone(220, 0.24, 'sawtooth', 0.09, 90);
    },
    hit: function () {
      this.noise(0.45, 0.32, 700);
      this.tone(120, 0.35, 'sawtooth', 0.12, 55);
    },
    shield: function () {
      this.tone(660, 0.18, 'sine', 0.1, 990);
    },
    slowmo: function () {
      this.tone(300, 0.5, 'sine', 0.08, 900);
    },
    zone: function () {
      this.tone(440, 0.3, 'triangle', 0.08, 660);
      this.tone(880, 0.4, 'sine', 0.05, 1320);
    },
    gameover: function () {
      this.noise(0.8, 0.35, 520);
      this.tone(180, 0.9, 'sawtooth', 0.16, 40);
    }
  };
  SFX.muted = loadNumber(MUTE_KEY, 0) === 1;

  app.Audio = {
    SFX: SFX
  };
})(window);

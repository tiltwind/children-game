/* 霓虹狂飙 · 合成音效与音乐 */
(function (global) {
  "use strict";

  var app = global.Racing;

  /* ---------------- 音效（WebAudio 合成） ---------------- */
  var SFX = {
    ac: null, master: null, engine: null, filter: null, engineGain: null,
    muted: false,

    init: function () {
      if (this.ac) {
        if (this.ac.state === 'suspended') { try { this.ac.resume(); } catch (e) {} }
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ac = new AC();
      this.ac = ac;
      this.master = ac.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(ac.destination);

      var osc = ac.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 62;
      var filt = ac.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 420;
      filt.Q.value = 3;
      var gain = ac.createGain();
      gain.gain.value = 0;
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.master);
      osc.start();
      this.engine = osc;
      this.filter = filt;
      this.engineGain = gain;
    },

    setEngine: function (speed, active) {
      if (!this.ac || !this.engine) return;
      var t = this.ac.currentTime;
      var f = 58 + Math.min(190, speed * 0.17);
      this.engine.frequency.setTargetAtTime(active ? f : 50, t, 0.09);
      this.filter.frequency.setTargetAtTime(active ? 420 + speed * 0.55 : 260, t, 0.09);
      this.engineGain.gain.setTargetAtTime(active ? 0.052 : 0, t, 0.06);
    },

    tone: function (freq, dur, type, vol, slideTo) {
      if (!this.ac || this.muted) return;
      var t = this.ac.currentTime;
      var osc = this.ac.createOscillator();
      var g = this.ac.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    },

    noise: function (dur, vol, freq) {
      if (!this.ac || this.muted) return;
      var ac = this.ac;
      var t = ac.currentTime;
      var len = Math.floor(ac.sampleRate * dur);
      var buf = ac.createBuffer(1, len, ac.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ac.createBufferSource();
      src.buffer = buf;
      var bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq || 700;
      bp.Q.value = 1.2;
      var g = ac.createGain();
      g.gain.value = vol || 0.2;
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start(t);
    },

    ui: function () { this.tone(520, 0.06, 'square', 0.07, 660); },
    coin: function () { this.tone(980, 0.09, 'square', 0.08, 1420); },
    star: function () { this.tone(1180, 0.14, 'triangle', 0.1, 1760); },
    near: function (n) { this.tone(360 + n * 40, 0.07, 'sawtooth', 0.07, 520 + n * 50); },
    crash: function () { this.noise(0.32, 0.3, 320); this.tone(120, 0.28, 'sawtooth', 0.16, 44); },
    shield: function () { this.tone(440, 0.24, 'triangle', 0.12, 880); },
    nitro: function () { this.noise(0.5, 0.22, 1600); this.tone(240, 0.5, 'sawtooth', 0.12, 900); },
    beep: function (high) { this.tone(high ? 880 : 520, 0.12, 'square', 0.1); },
    finish: function () {
      var list = [660, 880, 1100, 1320];
      for (var i = 0; i < list.length; i++) {
        (function (self, f, d) {
          setTimeout(function () { self.tone(f, 0.22, 'triangle', 0.12, f * 1.1); }, d);
        })(this, list[i], i * 110);
      }
    },
    fail: function () { this.tone(220, 0.4, 'sawtooth', 0.12, 90); }
  };

  app.Audio = {
    SFX: SFX
  };
})(window);

/* WebAudio 合成音效，零音频文件 */
(function (global) {
  "use strict";

  var IDIOM = global.IDIOM;
  var Ctx = global.AudioContext || global.webkitAudioContext;
  var ctx = null;
  var enabled = true;
  var master = null;

  function ensure() {
    if (!Ctx) return null;
    if (!ctx) {
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, delay, slideTo) {
    var c = ensure();
    if (!c || !enabled) return;
    var t0 = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain == null ? 0.18 : gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, delay, lp) {
    var c = ensure();
    if (!c || !enabled) return;
    var t0 = c.currentTime + (delay || 0);
    var len = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    var g = c.createGain();
    var filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = lp || 1400;
    g.gain.value = gain == null ? 0.12 : gain;
    src.buffer = buf;
    src.connect(filter); filter.connect(g); g.connect(master);
    src.start(t0);
  }

  var bank = {
    tap: function () { tone(520, 0.055, "triangle", 0.1); },
    place: function () { tone(680, 0.07, "triangle", 0.13); tone(920, 0.06, "sine", 0.06, 0.03); },
    remove: function () { tone(420, 0.06, "triangle", 0.08); },
    correct: function () {
      tone(523, 0.16, "sine", 0.16);
      tone(659, 0.16, "sine", 0.15, 0.09);
      tone(784, 0.22, "sine", 0.14, 0.18);
    },
    wrong: function () {
      tone(220, 0.18, "sawtooth", 0.09, 0, 160);
      tone(170, 0.16, "triangle", 0.07, 0.08, 120);
    },
    card: function () {
      noise(0.16, 0.07, 0, 900);
      tone(880, 0.1, "sine", 0.08, 0.06);
      tone(1174, 0.1, "sine", 0.06, 0.14);
    },
    stamp: function () {
      noise(0.1, 0.16, 0, 600);
      tone(140, 0.14, "square", 0.1, 0.03, 90);
    },
    level: function () {
      tone(523, 0.18, "sine", 0.14);
      tone(659, 0.18, "sine", 0.14, 0.12);
      tone(784, 0.18, "sine", 0.14, 0.24);
      tone(1046, 0.32, "sine", 0.12, 0.36);
    },
    combo: function (n) {
      var base = 660 + Math.min(4, n) * 60;
      tone(base, 0.12, "triangle", 0.1);
      tone(base * 1.5, 0.18, "sine", 0.09, 0.08);
      noise(0.12, 0.04, 0.02, 2000);
    },
    unlock: function () {
      tone(392, 0.14, "sine", 0.1);
      tone(523, 0.14, "sine", 0.1, 0.1);
      tone(698, 0.2, "sine", 0.1, 0.2);
    },
    tick: function () { tone(1000, 0.03, "square", 0.03); },
    whoosh: function () { noise(0.34, 0.08, 0, 700); },
    dragon: function () {
      noise(0.5, 0.1, 0, 500);
      tone(180, 0.5, "sine", 0.07, 0.1, 260);
    }
  };

  function play(name, arg) {
    if (!enabled) return;
    try {
      var fn = bank[name];
      if (fn) fn(arg);
    } catch (e) { /* 音频失败不影响答题 */ }
  }

  var voiceOn = true;
  function speak(text) {
    if (!voiceOn || !text || !global.speechSynthesis) return;
    try {
      global.speechSynthesis.cancel();
      var u = new global.SpeechSynthesisUtterance(text.replace(/[^\u4e00-\u9fff]/g, ""));
      u.lang = "zh-CN";
      u.rate = 0.82;
      u.pitch = 1.02;
      global.speechSynthesis.speak(u);
    } catch (e) { /* 语音不可用时静默降级 */ }
  }

  IDIOM.Audio = {
    play: play,
    speak: speak,
    setEnabled: function (v) { enabled = !!v; },
    setVoice: function (v) { voiceOn = !!v; },
    resume: ensure
  };

})(window);

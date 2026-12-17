/* 霓虹狂飙 · 通用计算与辅助函数 */
(function (global) {
  "use strict";

  var app = global.Racing;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function $(id) { return document.getElementById(id); }
  function pad(n, len) {
    var s = String(Math.max(0, Math.floor(n)));
    while (s.length < len) s = '0' + s;
    return s;
  }
  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  app.Util = {
    clamp: clamp,
    $: $,
    pad: pad,
    rand: rand,
    randInt: randInt,
    lerp: lerp,
    hash: hash
  };
})(window);

/* 核心词库、扩展词库懒加载、每日成语 */
(function (global) {
  "use strict";

  var IDIOM = global.IDIOM;
  var core = global.IDIOM_CORE || [];
  var map = {};
  core.forEach(function (x) { map[x.w] = x; });
  var poolLoading = false;
  var poolCallbacks = [];
  var pool = null;

  function get(word) { return map[word] || null; }

  function byTheme(t) {
    return core.filter(function (x) { return x.t === t; });
  }

  function hashDate() {
    var d = new Date();
    var n = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    // 简单散列，保证同一天固定、跨天变化
    return (n * 2654435761) % 2147483647;
  }

  function dailyIdiom() {
    if (!core.length) return null;
    var idx = Math.abs(hashDate()) % core.length;
    return core[idx];
  }

  function loadPool(cb) {
    if (pool) { cb(pool); return; }
    poolCallbacks.push(cb);
    if (poolLoading) return;
    poolLoading = true;
    var s = document.createElement("script");
    s.src = "data/pool.js";
    s.onload = function () {
      pool = (global.IDIOM_POOL || []).map(function (a) {
        return { w: a[0], p: a[1], m: a[2], t: a[3], f: a[4], d: a[5] };
      });
      pool.forEach(function (x) { if (!map[x.w]) map[x.w] = x; });
      poolLoading = false;
      poolCallbacks.splice(0).forEach(function (fn) { try { fn(pool); } catch (e) {} });
    };
    s.onerror = function () {
      poolLoading = false;
      poolCallbacks.splice(0).forEach(function (fn) { try { fn([]); } catch (e) {} });
    };
    document.body.appendChild(s);
  }

  function randomN(arr, n, exclude) {
    var out = [];
    var used = {};
    (exclude || []).forEach(function (w) { used[w] = true; });
    var guard = 0;
    while (out.length < n && guard++ < 400) {
      var x = arr[Math.floor(Math.random() * arr.length)];
      if (!x || used[x.w]) continue;
      used[x.w] = true;
      out.push(x);
    }
    return out;
  }

  IDIOM.Corpus = {
    core: core,
    map: map,
    get: get,
    byTheme: byTheme,
    dailyIdiom: dailyIdiom,
    loadPool: loadPool,
    randomN: randomN
  };

})(window);

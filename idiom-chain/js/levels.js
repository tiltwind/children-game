/* 章节关卡数据懒加载：首屏只加载核心池，进章节才取对应 js */
(function (global) {
  "use strict";

  var IDIOM = global.IDIOM;
  var cache = {};
  var loading = {};
  var waiting = {};

  function varName(no) { return "IDIOM_LEVELS_CH" + (no < 10 ? "0" + no : no); }

  function load(no, cb, err) {
    if (cache[no]) { cb(cache[no]); return; }
    if (loading[no]) { waiting[no].push(cb); return; }
    var meta = IDIOM.CHAPTERS.filter(function (c) { return c.no === no; })[0];
    if (!meta) { if (err) err(); return; }
    loading[no] = true;
    waiting[no] = [cb];
    var s = document.createElement("script");
    s.src = meta.file;
    s.onload = function () {
      var data = global[varName(no)];
      loading[no] = false;
      if (data) cache[no] = data;
      var q = waiting[no] || [];
      delete waiting[no];
      if (data) q.forEach(function (fn) { fn(data); });
      else if (err) err();
    };
    s.onerror = function () {
      loading[no] = false;
      delete waiting[no];
      if (err) err();
    };
    document.body.appendChild(s);
  }

  function getLevel(no, n, cb, err) {
    load(no, function (data) {
      var lv = data.levels.filter(function (x) { return x.n === n; })[0];
      if (lv) cb(lv, data);
      else if (err) err();
    }, err);
  }

  function loaded(no) { return cache[no]; }

  IDIOM.Levels = { load: load, getLevel: getLevel, loaded: loaded };

})(window);

/* 应用外壳：首页、章节地图、成语册、徽章、每日入口、共享模块接入 */
(function (global) {
  "use strict";

  var IDIOM = global.IDIOM;
  var S = IDIOM.State;
  var FX = IDIOM.FX;
  var A = IDIOM.Audio;
  var CFG = IDIOM.CFG;

  var current = "home";
  var gate = null;
  var mapChapter = 1;
  var collection = { tab: "learned", q: "", limit: 80, pool: null, loadingPool: false };
  var settings = S.getSettings();

  function $(id) { return document.getElementById(id); }
  function setText(id, text) { var e = $(id); if (e) e.textContent = text; }
  function setHTML(id, html) { var e = $(id); if (e) e.innerHTML = html; }

  function boot() {
    applySettings();
    IDIOM.Board.init();
    IDIOM.Flow.init();
    FX.init();
    setDragon();
    refreshHome();
    renderDaily();
    bindUI();
    showScreen("home");
    initGate();
    initPlayclock();
    // 首次触摸后再启动 AudioContext，符合浏览器自动播放策略
    document.addEventListener("pointerdown", function () { A.resume(); }, { once: true });
    // 点击空白处关闭详情
    var detail = $("detail");
    if (detail) detail.addEventListener("click", function (e) { if (e.target === detail) hideDetail(); });
  }

  function bindUI() {
    bind("btnStart", function () { startNext(); });
    bind("btnMap", function () { showScreen("map"); });
    bind("btnCollection", function () { showScreen("collection"); });
    bind("btnReview", function () { IDIOM.Flow.startReview(); });
    bind("btnDaily", function () { showScreen("daily"); });
    bind("btnSprint", function () { IDIOM.Flow.startSprint(); });
    bind("btnBadges", function () { showScreen("badges"); });
    bind("navBack", function () {
      if (current === "play") IDIOM.Flow.leave();
      else if (current === "result") showScreen("home");
      else showScreen("home");
    });
    bind("toggleSound", function () {
      settings.sound = !settings.sound;
      S.setSettings(settings);
      A.setEnabled(settings.sound);
      applySettings();
      FX.toast(settings.sound ? "音效打开" : "音效关闭", "", 1200);
    });
    bind("toggleVoice", function () {
      settings.voice = !settings.voice;
      S.setSettings(settings);
      A.setVoice(settings.voice);
      applySettings();
      FX.toast(settings.voice ? "朗读打开" : "朗读关闭", "", 1200);
    });
    bind("btnNext", onResultNext);
    bind("btnReplay", onResultReplay);
    bind("btnMapAfter", function () { showScreen("map"); });
    bind("btnDailyStart", function () { IDIOM.Flow.startDaily(); });
    bind("btnCollectionFromDaily", function () { showScreen("collection"); });
    bind("btnHomeFromDaily", function () { showScreen("home"); });
    bind("detailClose", hideDetail);
    bind("detailSpeak", function () {
      var w = $("detailWord");
      if (w) A.speak(w.textContent);
    });
    bind("dailySpeak", function () {
      var d = IDIOM.Corpus.dailyIdiom();
      if (d) A.speak(d.w);
    });
    var search = $("collectionSearch");
    if (search) {
      search.addEventListener("input", function () {
        collection.q = search.value.trim();
        collection.limit = 80;
        renderCollectionList();
      });
    }
  }

  function bind(id, fn) {
    var e = $(id);
    if (e) e.addEventListener("click", fn);
  }

  function applySettings() {
    A.setEnabled(settings.sound);
    A.setVoice(settings.voice);
    var s = $("toggleSound"), v = $("toggleVoice");
    if (s) { s.textContent = settings.sound ? "音效 开" : "音效 关"; s.classList.toggle("off", !settings.sound); }
    if (v) { v.textContent = settings.voice ? "朗读 开" : "朗读 关"; v.classList.toggle("off", !settings.voice); }
  }

  /* ---------- 屏幕 ---------- */

  function showScreen(name) {
    current = name;
    Array.prototype.forEach.call(document.querySelectorAll(".screen"), function (s) {
      s.classList.toggle("active", s.id === "screen-" + name);
    });
    var back = $("navBack");
    if (back) back.style.visibility = name === "home" ? "hidden" : "visible";
    if (name === "home") refreshHome();
    if (name === "map") {
      mapChapter = Math.min(10, Math.floor(S.data.progress / 10) + 1);
      renderMap();
    }
    if (name === "collection") renderCollection();
    if (name === "badges") renderBadges();
    if (name === "daily") renderDaily();
    if (name === "result") setDragon();
  }

  function currentScreen() { return current; }

  /* ---------- 首页 ---------- */

  function startNext() {
    var idx = Math.min(100, S.data.progress + 1);
    if (idx >= 100 && S.data.progress >= 100) { showScreen("map"); return; }
    startIndex(idx);
  }

  function startIndex(idx) {
    var ch = Math.floor((idx - 1) / 10) + 1;
    var n = (idx - 1) % 10 + 1;
    IDIOM.Flow.startLevel(ch, n);
  }

  function refreshHome() {
    var st = S.stats();
    setText("homeProgress", st.progress + " / 100");
    setText("homeProgress2", String(st.progress));
    setText("homeLearned", S.coreLearnedCount() + " / 1000");
    setText("homeStars", st.stars + " / 300");
    setText("homeCombo", st.streakBest + " 题");
    setText("homeAccuracy", st.accuracy + "%");
    setText("homeDue", st.due ? (st.due + " 个到期") : "今天没有到期");
    setText("homeBadges", st.badges + " / 18");
    setText("homeStudy", IDIOM.STUDY[IDIOM.Flow.studyStage()].name);
    setText("homeInk", st.ink + " 滴墨");
    var bar = $("homeProgressBar");
    if (bar) bar.style.width = Math.min(100, st.progress) + "%";
    var next = $("btnStart");
    if (next) next.textContent = st.progress >= 100 ? "全部通关 · 去看章节" : "继续 · 第 " + Math.min(100, st.progress + 1) + " 关";
    var label = $("homeNextName");
    if (label) {
      if (st.progress >= 100) label.textContent = "100 关全部完成，墨龙已经化成金龙。";
      else {
        var idx = st.progress + 1;
        var ch = Math.floor((idx - 1) / 10) + 1;
        var n = (idx - 1) % 10 + 1;
        var c = IDIOM.CHAPTERS[ch - 1];
        label.textContent = "下一站：" + c.name + " · 第 " + n + " 关「" + c.levels[n - 1] + "」";
      }
    }
    var daily = S.dailyState();
    setText("homeDaily", daily.done ? "今天已完成" : "今天还没做");
    var chapterDots = $("homeChapters");
    if (chapterDots) {
      chapterDots.innerHTML = "";
      IDIOM.CHAPTERS.forEach(function (c) {
        var d = document.createElement("i");
        var done = S.chStars(c.no);
        d.className = "chapter-dot" + (done > 0 ? " lit" : "") + (S.chapterUnlocked(c.no) ? "" : " locked");
        d.title = c.name + " · " + done + "/30";
        chapterDots.appendChild(d);
      });
    }
    setDragon();
  }

  function setDragon() {
    var st = S.stats();
    var ratio = Math.min(1, st.stars / 300);
    var form = st.stars >= 200 ? 2 : st.stars >= 80 ? 1 : 0;
    FX.setDragon(ratio, form);
    setText("dragonCaption", "墨龙 " + st.stars + " / 300 星");
    setText("playStudy", IDIOM.STUDY[IDIOM.Flow.studyStage()].name);
  }

  /* ---------- 章节地图 ---------- */

  function renderMap() {
    var rail = $("chapterRail");
    if (rail) {
      rail.innerHTML = "";
      IDIOM.CHAPTERS.forEach(function (c) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "chapter-tab" + (c.no === mapChapter ? " active" : "") + (S.chapterUnlocked(c.no) ? "" : " locked");
        b.style.setProperty("--ch", c.color);
        b.innerHTML = '<b>' + c.no + "</b><span>" + c.name + "</span><em>" + S.chStars(c.no) + "/30</em>";
        b.addEventListener("click", function () {
          if (!S.chapterUnlocked(c.no)) { FX.toast("这一章还没解锁", "先把前面的龙接完"); A.play("wrong"); return; }
          mapChapter = c.no;
          renderMap();
          A.play("tap");
        });
        rail.appendChild(b);
      });
    }
    var c = IDIOM.CHAPTERS[mapChapter - 1];
    if (!c) return;
    var head = $("mapChapterHead");
    if (head) {
      head.innerHTML = '<div><b>' + c.name + '</b><span>' + c.sub + '</span></div><em>' +
        S.chStars(c.no) + ' / 30 星</em>';
      head.style.setProperty("--ch", c.color);
    }
    var grid = $("levelGrid");
    if (!grid) return;
    grid.innerHTML = "";
    for (var n = 1; n <= 10; n++) {
      var unlocked = S.levelUnlocked(c.no, n);
      var stars = S.data.stars[S.levelId(c.no, n)] || 0;
      var node = document.createElement("button");
      node.type = "button";
      node.className = "level-node" + (unlocked ? "" : " locked") +
        (stars ? " cleared" : "") + (S.levelIndex(c.no, n) === S.data.progress + 1 ? " current" : "");
      var starHtml = "";
      for (var i = 0; i < 3; i++) starHtml += '<i class="mini-star' + (i < stars ? " on" : "") + '">★</i>';
      node.innerHTML = '<span class="lv-no">' + (c.no < 10 ? "0" + c.no : c.no) + " · " + (n < 10 ? "0" + n : n) +
        '</span><b class="lv-name">' + c.levels[n - 1] + "</b>" +
        '<span class="lv-stars">' + starHtml + "</span>" +
        (unlocked ? "" : '<span class="lv-lock">未解锁</span>');
      node.addEventListener("click", function (nn) {
        return function () {
          if (!S.levelUnlocked(c.no, nn)) { FX.toast("先通过前一关", "龙要一环一环接"); A.play("wrong"); return; }
          IDIOM.Flow.startLevel(c.no, nn, stars > 0);
        };
      }(n));
      grid.appendChild(node);
    }
    var foot = $("mapFoot");
    if (foot) foot.textContent = "本章 " + S.chStars(c.no) + " / 30 星 · 全部章节 " + S.totalStars() + " / 300 星";
  }

  /* ---------- 成语册 ---------- */

  function renderCollection() {
    var tabs = $("collectionTabs");
    if (tabs) {
      tabs.innerHTML = "";
      [["learned", "已学会", S.learnedCount()], ["all", "主线 1000", 1000], ["pool", "全部词库", 12000]].forEach(function (t) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "tab-btn" + (collection.tab === t[0] ? " active" : "");
        b.innerHTML = t[1] + "<em>" + t[2] + "</em>";
        b.addEventListener("click", function () {
          collection.tab = t[0];
          collection.limit = 80;
          renderCollection();
        });
        tabs.appendChild(b);
      });
    }
    var search = $("collectionSearch");
    if (search) search.value = collection.q;
    if (!collection.pool && !collection.loadingPool) {
      collection.loadingPool = true;
      IDIOM.Corpus.loadPool(function (pool) {
        collection.pool = pool;
        collection.loadingPool = false;
        if (current === "collection") renderCollectionList();
      });
    }
    renderCollectionList();
  }

  function collectionWords() {
    if (collection.tab === "learned") {
      return Object.keys(S.data.learned).map(function (w) {
        var x = IDIOM.Corpus.get(w);
        if (!x) x = { w: w, p: "", m: "", t: "peak", f: 0 };
        x._ts = S.data.learned[w];
        return x;
      }).sort(function (a, b) { return b._ts - a._ts; });
    }
    if (collection.tab === "all") return IDIOM.Corpus.core.slice();
    return collection.pool || [];
  }

  function renderCollectionList() {
    var list = $("collectionList");
    if (!list) return;
    if (collection.tab === "pool" && !collection.pool && !collection.loadingPool) {
      collection.loadingPool = true;
      list.innerHTML = '<p class="empty-note">正在打开 12,000 条词库…</p>';
      IDIOM.Corpus.loadPool(function (pool) {
        collection.pool = pool;
        collection.loadingPool = false;
        renderCollectionList();
      });
      return;
    }
    var words = collectionWords();
    var q = collection.q;
    if (q) {
      words = words.filter(function (x) {
        return x.w.indexOf(q) >= 0 || (x.p && x.p.indexOf(q) >= 0) || (x.m && x.m.indexOf(q) >= 0);
      });
    }
    var total = words.length;
    words = words.slice(0, collection.limit);
    if (!total) {
      list.innerHTML = '<p class="empty-note">' +
        (collection.tab === "learned" ? "还没学会成语。去闯一关，第一张成语卡就会飞进来。" : "没有找到匹配的成语。") + "</p>";
      setText("collectionCount", "0 条");
      return;
    }
    setText("collectionCount", total + " 条" + (q ? "（搜索）" : ""));
    list.innerHTML = "";
    words.forEach(function (x) {
      var learned = !!S.data.learned[x.w];
      var row = document.createElement("button");
      row.type = "button";
      row.className = "word-row" + (learned ? " learned" : "");
      row.innerHTML = '<span class="word-main"><b>' + x.w + '</b><em>' + (x.p || "") + "</em></span>" +
        '<span class="word-mean">' + (x.m || "点击查看释义") + "</span>" +
        (learned ? '<span class="word-seal">已学</span>' : '<span class="word-seal dim">未学</span>');
      row.addEventListener("click", function () { showDetail(x.w); });
      list.appendChild(row);
    });
    if (total > words.length) {
      var more = document.createElement("button");
      more.type = "button";
      more.className = "more-btn";
      more.textContent = "再看 80 条（已显示 " + words.length + " / " + total + "）";
      more.addEventListener("click", function () { collection.limit += 80; renderCollectionList(); });
      list.appendChild(more);
    }
  }

  function showDetail(word) {
    var x = IDIOM.Corpus.get(word) || { w: word, p: "", m: "释义暂缺", t: "peak" };
    setText("detailWord", x.w);
    setText("detailPinyin", x.p || "");
    setText("detailMeaning", x.m || "释义暂缺");
    setText("detailSeal", S.data.learned[word] ? "已收入成语册" : "还没学会 · 在关卡里遇见它");
    var box = $("detail");
    if (box) box.classList.add("show");
    A.play("card");
    A.speak(word);
  }

  function hideDetail() {
    var box = $("detail");
    if (box) box.classList.remove("show");
  }

  /* ---------- 徽章 ---------- */

  function renderBadges() {
    var st = S.stats();
    setText("badgeCount", st.badges + " / 18");
    setText("badgeStats", "学会 " + st.learnedCount + " 个成语 · 总答题 " + st.totalAnswered + " 题 · 正确率 " + st.accuracy + "%");
    var grid = $("badgeGrid");
    if (!grid) return;
    grid.innerHTML = "";
    IDIOM.BADGES.forEach(function (b) {
      var got = !!S.data.badges[b.id];
      var card = document.createElement("div");
      card.className = "badge-card" + (got ? " got" : "");
      card.innerHTML = '<span class="badge-seal">' + (got ? "印" : "？") + '</span><b>' + b.name + "</b><em>" + b.note + "</em>";
      grid.appendChild(card);
    });
  }

  /* ---------- 每日 ---------- */

  function renderDaily() {
    var x = IDIOM.Corpus.dailyIdiom();
    if (!x) return;
    setText("dailyWord", x.w);
    setText("dailyPinyin", x.p);
    setText("dailyMeaning", x.m);
    setText("dailyTheme", (IDIOM.CHAPTERS.filter(function (c) { return c.id === x.t; })[0] || { name: "综合" }).name);
    var d = S.dailyState();
    setText("dailyState", d.done ? "今天已完成 · 想再练也可以" : "今天的 3 道小题");
    var b = $("btnDailyStart");
    if (b) b.textContent = d.done ? "再练一次" : "开始 3 道小题";
    setText("dailyLearnState", S.data.learned[x.w] ? "已经在你的成语册里" : "完成后收入成语册");
  }

  /* ---------- 结算按钮 ---------- */

  function onResultNext() {
    var s = IDIOM.Flow.getSession();
    if (!s) { showScreen("home"); return; }
    if (s.mode === "daily") { IDIOM.Flow.startDaily(); return; }
    if (s.mode === "review") { IDIOM.Flow.startReview(); return; }
    if (s.mode === "sprint") { IDIOM.Flow.startSprint(); return; }
    if (s.ch === 10 && s.n === 10) { showScreen("map"); return; }
    if (s.n === 10) IDIOM.Flow.startLevel(s.ch + 1, 1);
    else IDIOM.Flow.startLevel(s.ch, s.n + 1);
  }

  function onResultReplay() {
    var s = IDIOM.Flow.getSession();
    if (!s) { showScreen("home"); return; }
    if (s.mode === "daily") { showScreen("home"); return; }
    if (s.mode === "review") { IDIOM.Flow.startReview(); return; }
    if (s.mode === "sprint") { IDIOM.Flow.startSprint(); return; }
    IDIOM.Flow.startLevel(s.ch, s.n, true);
  }

  /* ---------- 共享模块 ---------- */

  function initGate() {
    if (!global.Gate) return;
    gate = global.Gate.create({
      everyMinutes: CFG.gateEveryMinutes,
      challenges: ["quick-math", "poem"],
      showBadge: true,
      badgePosition: "bottom-left",
      kicker: "局间门禁 · 成语接龙",
      title: "先答一道小题",
      note: "已经读了 5 分钟成语，答完这道题才能继续接龙。",
      onLock: function () { IDIOM.Flow.pause(); },
      onUnlock: function () { IDIOM.Flow.resume(); }
    });
    setInterval(function () {
      if (!gate) return;
      if (IDIOM.Flow.isPlaying()) gate.tick(1);
    }, 1000);
  }

  function initPlayclock() {
    document.addEventListener("playclock:breakstart", function () {
      IDIOM.Flow.pause();
      FX.toast("全站休息 10 分钟", "墨龙也要打个盹，休息完再回来", 3000);
    });
    document.addEventListener("playclock:breakend", function () {
      IDIOM.Flow.resume();
    });
  }

  function onExternalSave() {
    if (current === "home") refreshHome();
    if (current === "collection") renderCollection();
    if (current === "badges") renderBadges();
    setDragon();
  }

  global.IDIOM.App = {
    boot: boot,
    showScreen: showScreen,
    currentScreen: currentScreen,
    refreshHome: refreshHome,
    setDragon: setDragon,
    onExternalSave: onExternalSave
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

})(window);

/* 存档、进度、错题与徽章 */
(function (global) {
  "use strict";

  var IDIOM = global.IDIOM;
  var CFG = IDIOM.CFG;
  var memory = {};

  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  IDIOM.todayKey = todayKey;

  function storageGet(key) {
    try { return global.localStorage.getItem(key); }
    catch (e) { return memory[key] || null; }
  }
  function storageSet(key, val) {
    try { global.localStorage.setItem(key, val); return true; }
    catch (e) { memory[key] = val; return false; }
  }

  var DEFAULTS = {
    v: 1,
    progress: 0,          // 已完成到第几关（1..100），0 表示还没开始
    stars: {},            // "1-1": 0..3
    learned: {},          // 成语 -> 首次学会时间
    wrong: {},            // 成语 -> { stage:0..3, due:时间戳, ts }
    ink: 0,
    streakBest: 0,
    perfectLevels: 0,
    totalAnswered: 0,
    totalCorrect: 0,
    reviewPass: 0,
    dailyDone: 0,
    dailyDates: {},
    daily: { date: "", done: 0, total: 0 },
    sprintBest: 0,
    badges: {},
    lastLevel: 1
  };

  function load() {
    var raw = storageGet(CFG.storageKey);
    var data = {};
    if (raw) { try { data = JSON.parse(raw) || {}; } catch (e) { data = {}; } }
    var s = {};
    Object.keys(DEFAULTS).forEach(function (k) {
      s[k] = (data[k] === undefined) ? JSON.parse(JSON.stringify(DEFAULTS[k])) : data[k];
    });
    s.v = 1;
    // 旧版本字段兜底，不清空玩家进度
    if (!s.learned || typeof s.learned !== "object") s.learned = {};
    if (!s.wrong || typeof s.wrong !== "object") s.wrong = {};
    if (!s.stars || typeof s.stars !== "object") s.stars = {};
    if (!s.daily || typeof s.daily !== "object") s.daily = { date: "", done: 0, total: 0 };
    return s;
  }

  var S = load();
  var timer = null;

  function save(now) {
    if (now) {
      if (timer) { clearTimeout(timer); timer = null; }
      storageSet(CFG.storageKey, JSON.stringify(S));
      return;
    }
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      storageSet(CFG.storageKey, JSON.stringify(S));
    }, 500);
  }

  function levelIndex(ch, n) { return (ch - 1) * CFG.levelsPerChapter + n; }
  function levelId(ch, n) { return ch + "-" + n; }

  function chStars(ch) {
    var total = 0;
    for (var n = 1; n <= CFG.levelsPerChapter; n++) total += (S.stars[levelId(ch, n)] || 0);
    return total;
  }

  function totalStars() {
    var total = 0;
    Object.keys(S.stars).forEach(function (k) { total += S.stars[k] || 0; });
    return total;
  }

  function learnedCount() { return Object.keys(S.learned).length; }
  // 首页「学会成语 x / 1000」只算主线核心池；扩展池另在成语册「全部词库」看
  function coreLearnedCount() {
    var core = global.IDIOM_CORE || [];
    var inCore = {};
    core.forEach(function (x) { inCore[x.w] = true; });
    return Object.keys(S.learned).filter(function (w) { return inCore[w]; }).length;
  }

  function chapterUnlocked(ch) { return levelIndex(ch, 1) <= S.progress + 1; }
  function levelUnlocked(ch, n) { return levelIndex(ch, n) <= S.progress + 1; }

  function completeLevel(ch, n, stars, meta) {
    var idx = levelIndex(ch, n);
    var id = levelId(ch, n);
    if (S.stars[id] === undefined || stars > S.stars[id]) S.stars[id] = stars;
    if (idx > S.progress) S.progress = idx;
    S.lastLevel = idx;
    if (meta && meta.perfect) S.perfectLevels++;
    save();
    return idx;
  }

  function learn(word) {
    if (!word) return false;
    if (S.learned[word]) return false;
    S.learned[word] = Date.now();
    save();
    return true;
  }

  function addWrong(word) {
    if (!word) return;
    var cur = S.wrong[word];
    if (cur) {
      cur.stage = 0;
      cur.due = Date.now() + 24 * 3600 * 1000;
      cur.ts = Date.now();
    } else {
      S.wrong[word] = { stage: 0, due: Date.now() + 24 * 3600 * 1000, ts: Date.now() };
    }
    save();
  }

  function reviewAnswer(word, ok) {
    var cur = S.wrong[word];
    if (!cur) return;
    if (ok) {
      cur.stage = (cur.stage || 0) + 1;
      S.reviewPass++;
      if (cur.stage >= 3) {
        delete S.wrong[word];
      } else {
        var days = cur.stage === 1 ? 3 : 7;
        cur.due = Date.now() + days * 24 * 3600 * 1000;
      }
    } else {
      cur.stage = 0;
      cur.due = Date.now() + 24 * 3600 * 1000;
    }
    save();
  }

  function dueWords() {
    var now = Date.now();
    return Object.keys(S.wrong).filter(function (w) {
      return (S.wrong[w].due || 0) <= now;
    });
  }

  function dailyState() {
    if (S.daily.date !== todayKey()) S.daily = { date: todayKey(), done: 0, total: 0 };
    return S.daily;
  }

  function markDaily() {
    var d = dailyState();
    d.done++;
    d.total++;
    if (!S.dailyDates[todayKey()]) {
      S.dailyDates[todayKey()] = true;
      S.dailyDone++;
    }
    save();
  }

  function stats() {
    var chs = {};
    IDIOM.CHAPTERS.forEach(function (c) { chs[c.no] = chStars(c.no); });
    return {
      progress: S.progress,
      stars: totalStars(),
      learnedCount: learnedCount(),
      streakBest: S.streakBest,
      perfectLevels: S.perfectLevels,
      totalAnswered: S.totalAnswered,
      totalCorrect: S.totalCorrect,
      accuracy: S.totalAnswered ? Math.round(S.totalCorrect / S.totalAnswered * 100) : 0,
      reviewPass: S.reviewPass,
      due: dueWords().length,
      wrongCount: Object.keys(S.wrong).length,
      dailyDone: S.dailyDone,
      dailyToday: dailyState().done,
      sprintBest: S.sprintBest,
      ink: S.ink,
      chStars: chs,
      badges: Object.keys(S.badges).length
    };
  }

  function checkBadges() {
    var st = stats();
    var got = [];
    IDIOM.BADGES.forEach(function (b) {
      if (S.badges[b.id]) return;
      var ok = false;
      try { ok = b.test(st); } catch (e) { ok = false; }
      if (ok) {
        S.badges[b.id] = Date.now();
        got.push(b);
      }
    });
    if (got.length) save();
    return got;
  }

  IDIOM.State = {
    data: S,
    save: save,
    todayKey: todayKey,
    levelIndex: levelIndex,
    levelId: levelId,
    chStars: chStars,
    totalStars: totalStars,
    learnedCount: learnedCount,
    chapterUnlocked: chapterUnlocked,
    levelUnlocked: levelUnlocked,
    completeLevel: completeLevel,
    learn: learn,
    coreLearnedCount: coreLearnedCount,
    addWrong: addWrong,
    reviewAnswer: reviewAnswer,
    dueWords: dueWords,
    dailyState: dailyState,
    markDaily: markDaily,
    stats: stats,
    checkBadges: checkBadges,
    getSettings: function () {
      var raw = storageGet(CFG.settingsKey);
      var def = { sound: true, voice: true };
      if (!raw) return def;
      try {
        var o = JSON.parse(raw);
        return { sound: o.sound !== false, voice: o.voice !== false };
      } catch (e) { return def; }
    },
    setSettings: function (o) { storageSet(CFG.settingsKey, JSON.stringify(o)); }
  };

  // 多标签页同步：别的页面完成关卡后，这里只刷新界面，不覆盖当前内存状态
  global.addEventListener("storage", function (e) {
    if (e.key !== CFG.storageKey || !e.newValue) return;
    var next;
    try { next = JSON.parse(e.newValue); } catch (err) { return; }
    Object.keys(next).forEach(function (k) { S[k] = next[k]; });
    if (IDIOM.App && IDIOM.App.onExternalSave) IDIOM.App.onExternalSave();
  });

})(window);

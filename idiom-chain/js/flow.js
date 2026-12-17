/* 关卡流程、结算、每日、温故、60 秒挑战 */
(function (global) {
  "use strict";

  var IDIOM = global.IDIOM;
  var S = IDIOM.State;
  var Board = IDIOM.Board;
  var A = IDIOM.Audio;
  var FX = IDIOM.FX;
  var CFG = IDIOM.CFG;

  var session = null;
  var cardAction = null;
  var sprintTimer = null;
  var lastTick = 0;
  var paused = false;

  function $(id) { return document.getElementById(id); }
  function screen() { return IDIOM.App ? IDIOM.App.currentScreen() : "home"; }

  function init() {
    Board.init();
    bind("btnHint", function () { Board.hint(); });
    bind("btnGiveUp", function () {
      if (session && !session.curSolved) {
        session.gaveUp = true;
        session.wrong++;
        if (!session.curAddedWrong) {
          markWrong(session.currentQ.answer);
          session.curAddedWrong = true;
        }
        Board.giveUp();
      }
    });
    bind("btnSpeak", function () { speakPrompt(); });
    bind("btnExit", function () { leavePlay(); });
    bind("cardContinue", continueCard);
    bind("cardSpeak", function () {
      if (session && session.currentQ) A.speak(session.currentQ.answer);
    });

    document.addEventListener("keydown", function (e) {
      if (!session || screen() !== "play") return;
      if (document.getElementById("wordCard").classList.contains("show")) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); continueCard(); }
        return;
      }
      if (e.key >= "1" && e.key <= "4") {
        var i = parseInt(e.key, 10) - 1;
        if (session.currentQ.type === "fill") Board.pressTile(i);
        else Board.pressOption(i);
        e.preventDefault();
      }
      if (e.key === "Enter") {
        if (Board.isSolved() && session.nextReady) advance();
      }
    });
  }

  function bind(id, fn) {
    var el = $(id);
    if (el) el.addEventListener("click", fn);
  }

  function showScreen(name) {
    if (IDIOM.App) IDIOM.App.showScreen(name);
  }

  /* ---------- 关卡 ---------- */

  function startLevel(no, n, replay) {
    IDIOM.Levels.getLevel(no, n, function (lv, ch) {
      session = {
        mode: "level", ch: no, n: n, chapter: ch, level: lv,
        qs: lv.questions, qi: 0, currentQ: null,
        firstTry: 0, wrong: 0, hints: 0, combo: 0, maxCombo: 0,
        newWords: [], stars: 0, answered: 0, correct: 0,
        revealed: false, gaveUp: false, curSolved: false, curAddedWrong: false,
        nextReady: false, ended: false, paused: false, progressBefore: S.data.progress,
        studyBefore: Math.min(5, Math.floor(Math.floor(S.data.progress / 10) / 2))
      };
      showScreen("play");
      setChrome("level");
      renderQuestion();
      if (replay) FX.toast("再练一次", "这一次争取三颗朱印");
    }, function () {
      FX.toast("关卡没加载出来", "请检查 data/levels 文件是否存在");
    });
  }

  function renderQuestion() {
    var q = session.qs[session.qi];
    session.currentQ = q;
    session.curSolved = false;
    session.revealed = false;
    session.gaveUp = false;
    session.curAddedWrong = false;
    session.nextReady = false;

    updatePlayHeader();
    Board.render(q, {
      onSolved: onSolved,
      onAttempt: onAttempt,
      onHint: function () { session.hints++; },
      onGiveUp: function () { session.gaveUp = true; },
      onReveal: onReveal
    });
    var give = $("btnGiveUp");
    if (give) give.disabled = false;
  }

  function updatePlayHeader() {
    if (!session) return;
    var chName = session.mode === "level" ? session.chapter.name : "每日一成语";
    var setName = session.mode === "level" ? ("第 " + session.n + " 关 · " + session.level.name) : "三题小练习";
    if (session.mode === "review") { chName = "温故册"; setName = "错题回访"; }
    if (session.mode === "sprint") { chName = "60 秒挑战"; setName = "墨龙冲刺"; }
    var a = $("playChapter"), b = $("playLevelName");
    if (a) a.textContent = chName;
    if (b) b.textContent = setName;

    var dots = $("playDots");
    if (dots) {
      dots.innerHTML = "";
      for (var i = 0; i < session.qs.length; i++) {
        var d = document.createElement("i");
        d.className = "dot" + (i < session.qi ? " done" : i === session.qi ? " now" : "");
        dots.appendChild(d);
      }
    }
    var meta = $("playMeta");
    if (meta) {
      if (session.mode === "level") meta.textContent = "首答 " + session.firstTry + " · 提示 " + session.hints;
      else if (session.mode === "review") meta.textContent = "答对 " + session.correct + " / " + session.qs.length;
      else meta.textContent = "";
    }
    var combo = $("comboBadge");
    if (combo) {
      if (session.combo >= 3) {
        combo.textContent = "连对 " + session.combo + " · " + comboName(session.combo);
        combo.classList.add("show");
      } else combo.classList.remove("show");
    }
    var hintBtn = $("btnHint");
    if (hintBtn) hintBtn.disabled = false;
    var giveBtn = $("btnGiveUp");
    if (giveBtn) giveBtn.disabled = false;
  }

  function comboName(n) {
    var name = "读书声";
    IDIOM.COMBOS.forEach(function (c) { if (n >= c.at) name = c.name; });
    return name;
  }

  function onSolved(meta) {
    if (!session || session.curSolved || session.revealed) return;
    session.curSolved = true;
    session.correct++;
    session.answered++;
    S.data.totalAnswered++;
    S.data.totalCorrect++;
    if (meta.firstTry) session.firstTry++;
    session.combo++;
    session.maxCombo = Math.max(session.maxCombo, session.combo);
    S.data.streakBest = Math.max(S.data.streakBest || 0, session.combo);

    var word = session.currentQ.answer;
    var isNew = S.learn(word);
    if (isNew) session.newWords.push(word);
    S.data.ink += CFG.inkPerCorrect + (isNew ? CFG.inkPerNewWord : 0);

    if (session.mode === "review") S.reviewAnswer(word, true);
    if (session.mode === "level" || session.mode === "daily" || session.mode === "sprint") {
      if (session.mode === "sprint") session.score = (session.score || 0) + 1 + (session.combo % 5 === 0 ? 2 : 0);
    }
    S.save();

    if (session.combo >= 3) checkCombo();
    if (session.mode === "sprint") {
      updateSprintHud();
      setTimeout(nextSprintQuestion, 460);
      return;
    }
    showWordCard(word, isNew);
  }

  function checkCombo() {
    var hit = IDIOM.COMBOS.filter(function (c) { return c.at === session.combo; })[0];
    if (!hit) return;
    A.play("combo", session.combo);
    FX.toast(hit.name, hit.line, 1800);
    FX.confetti();
  }

  function onAttempt(info) {
    if (!session) return;
    session.wrong++;
    if (!session.curAddedWrong) {
      markWrong(session.currentQ.answer);
      session.curAddedWrong = true;
    }
    if (session.mode === "sprint") {
      // 冲刺模式不让孩子卡在同一题：直接给答案，继续下一题
      setTimeout(function () {
        if (session && !session.revealed && !session.curSolved) Board.giveUp();
      }, 420);
    }
  }

  function markWrong(word) {
    S.addWrong(word);
    if (session && session.mode === "review") S.reviewAnswer(word, false);
  }

  function onReveal(info) {
    if (!session) return;
    if (!session.curSolved && !session.revealed) {
      session.revealed = true;
      session.answered++;
      S.data.totalAnswered++;
      if (!session.curAddedWrong) {
        markWrong(session.currentQ.answer);
        session.curAddedWrong = true;
      }
      S.save();
    }
    if (session.mode === "sprint") {
      setTimeout(nextSprintQuestion, 620);
      return;
    }
    showWordCard(session.currentQ.answer, false, true);
  }

  function showWordCard(word, isNew, missed) {
    var x = IDIOM.Corpus.get(word);
    var card = $("wordCard");
    if (!card) { advance(); return; }
    var t = $("cardTitle"), w = $("cardWord"), p = $("cardPinyin"), m = $("cardMeaning"), n = $("cardNote");
    if (t) t.textContent = missed ? "先交个朋友" : isNew ? "新成语 +1" : "又见面了";
    if (w) w.textContent = word;
    if (p) p.textContent = x ? x.p : "";
    if (m) m.textContent = x ? x.m : "";
    if (n) {
      n.textContent = missed
        ? "它已经进了温故册，过几天会再来找你。"
        : "已收入成语册 " + S.learnedCount() + " 个成语";
    }
    session.nextReady = true;
    session.curSolved = true;
    card.classList.add("show");
    A.play("card");
    A.speak(word);
    if (IDIOM.App) IDIOM.App.setDragon();
  }

  function continueCard() {
    var card = $("wordCard");
    if (card) card.classList.remove("show");
    A.play("tap");
    advance();
  }

  function advance() {
    if (!session || session.ended) return;
    var card = $("wordCard");
    if (card && card.classList.contains("show")) card.classList.remove("show");
    if (session.qi + 1 < session.qs.length) {
      session.qi++;
      renderQuestion();
      return;
    }
    if (session.mode === "level") finishLevel();
    else if (session.mode === "daily") finishDaily();
    else if (session.mode === "review") finishReview();
    else if (session.mode === "sprint") nextSprintQuestion();
  }

  function computeStars() {
    if (session.firstTry >= 7 && session.hints <= 1) return 3;
    if (session.firstTry >= 5 || session.hints <= 3) return 2;
    return 1;
  }

  function finishLevel() {
    session.ended = true;
    var stars = computeStars();
    session.stars = stars;
    var idx = S.completeLevel(session.ch, session.n, stars, { perfect: session.firstTry === 8 });
    try { if (window.GameLimit) window.GameLimit.count(CFG.gameId); } catch (e) {}

    var firstClear = session.progressBefore < session.ch * CFG.levelsPerChapter;
    showScreen("result");
    renderResult(stars);
    A.play("level");
    FX.confetti();
    if (firstClear && session.n === CFG.levelsPerChapter) {
      setTimeout(function () { showTheater(session.ch); }, 500);
    }
    awardBadges();
    S.save(true);
    IDIOM.App && IDIOM.App.refreshHome();
    IDIOM.App && IDIOM.App.setDragon();
  }

  function renderResult(stars) {
    var chapterComplete = session.n === 10;
    var title = chapterComplete ? session.chapter.name + " · 章末长龙" : "第 " + session.n + " 关 · " + session.level.name;
    setText("resultTitle", title);
    setText("resultKicker", "第 " + session.ch + " 章 · " + session.chapter.name);
    var starBox = $("resultStars");
    if (starBox) {
      starBox.innerHTML = "";
      for (var i = 0; i < 3; i++) {
        var s = document.createElement("i");
        s.className = "seal-star" + (i < stars ? " on" : "");
        s.textContent = "★";
        starBox.appendChild(s);
        if (i < stars) {
          (function (node, delay) { setTimeout(function () { FX.stamp(node); A.play("stamp"); }, 260 + delay); })(s, i * 260);
        }
      }
    }
    setText("resultLine", "首答正确 " + session.firstTry + " / 8 · 提示 " + session.hints + " 次 · 连对最高 " + session.maxCombo);
    var newBox = $("resultNew");
    if (newBox) {
      if (session.newWords.length) {
        newBox.innerHTML = "<b>又学到了 " + session.newWords.length + " 个新成语</b><span>" +
          session.newWords.slice(0, 8).join(" · ") + "</span>";
      } else if (session.correct === 0) {
        newBox.innerHTML = "<b>这一关先认了个脸熟</b><span>8 个成语都进了温故册，过几天它们会再来找你。</span>";
      } else {
        newBox.innerHTML = "<b>这一关没有新成语</b><span>答对的都是以前见过的，去下一关认识新朋友吧。</span>";
      }
    }
    var next = $("btnNext");
    if (next) {
      if (session.ch === 10 && session.n === 10) next.textContent = "回章节地图";
      else if (session.n === 10) next.textContent = "去下一章 · " + chapterName(session.ch + 1);
      else next.textContent = "下一关 →";
    }
    if (IDIOM.App) IDIOM.App.setDragon();
  }

  function chapterName(no) {
    var c = IDIOM.CHAPTERS.filter(function (x) { return x.no === no; })[0];
    return c ? c.name : "下一章";
  }

  function awardBadges() {
    var got = S.checkBadges();
    got.forEach(function (b, i) {
      setTimeout(function () {
        FX.toast("徽章 · " + b.name, b.note, 2400);
        A.play("unlock");
      }, 900 + i * 1600);
    });
  }

  /* ---------- 章末小剧场 ---------- */

  function showTheater(ch) {
    var story = IDIOM.STORIES[ch];
    if (!story) return;
    var box = $("theater");
    if (!box) return;
    setText("theaterTitle", "典故 · " + story.title);
    var lines = $("theaterLines");
    lines.innerHTML = "";
    story.lines.forEach(function (t) { lines.appendChild(document.createElement("p")); });
    box.classList.add("show");
    var i = 0;
    var timer = null;
    function nextLine() {
      if (i < story.lines.length) {
        lines.children[i].textContent = story.lines[i];
        lines.children[i].classList.add("in");
        A.play("whoosh");
        i++;
        if (i === story.lines.length) {
          clearInterval(timer);
          setTimeout(function () { closeTheater(ch); }, 2600);
        }
      }
    }
    nextLine();
    timer = setInterval(nextLine, 1500);
    var skip = $("theaterSkip");
    if (skip) {
      skip.onclick = function () {
        clearInterval(timer);
        Array.prototype.forEach.call(lines.children, function (p, j) { p.textContent = story.lines[j]; p.classList.add("in"); });
        closeTheater(ch);
      };
    }
  }

  function closeTheater(ch) {
    var box = $("theater");
    if (!box || !box.classList.contains("show")) return;
    box.classList.remove("show");
    updateStudy(ch);
  }

  function updateStudy(ch) {
    var completed = Math.floor(S.data.progress / 10);
    var stage = Math.min(5, Math.floor(completed / 2));
    var old = session.studyBefore === undefined ? stage : session.studyBefore;
    var info = IDIOM.STUDY[stage];
    if (info && stage > old) {
      A.play("unlock");
      FX.toast("书房升级 · " + info.name, info.note, 2600);
      var s = $("studyName");
      if (s) s.textContent = info.name;
    }
  }

  /* ---------- 每日 ---------- */

  function startDaily() {
    var idiom = IDIOM.Corpus.dailyIdiom();
    if (!idiom) { FX.toast("词库还没准备好", "请检查 data/core.js"); return; }
    var qs = buildDailyQuestions(idiom);
    session = {
      mode: "daily", ch: 0, n: 0, chapter: { name: "每日一成语" }, level: { name: "三题小练习" },
      qs: qs, qi: 0, currentQ: null,
      firstTry: 0, wrong: 0, hints: 0, combo: 0, maxCombo: 0,
      newWords: [], answered: 0, correct: 0, revealed: false, gaveUp: false,
      curSolved: false, curAddedWrong: false, nextReady: false, ended: false, paused: false,
      dailyIdiom: idiom, progressBefore: S.data.progress
    };
    showScreen("play");
    setChrome("daily");
    renderQuestion();
  }

  function buildDailyQuestions(idiom) {
    var qs = [];
    qs.push(makeMeaning(idiom));
    var next = makeNext(idiom);
    if (next) qs.push(next); else qs.push(makeFill(idiom));
    qs.push(makeFill(idiom));
    return qs;
  }

  function makeMeaning(x) {
    var same = IDIOM.Corpus.byTheme(x.t).filter(function (y) { return y.w !== x.w; });
    var picks = IDIOM.Corpus.randomN(same, 3, [x.w]);
    if (picks.length < 3) picks = IDIOM.Corpus.randomN(IDIOM.Corpus.core, 3, [x.w].concat(picks.map(function (p) { return p.w; })));
    var opts = [x.w].concat(picks.map(function (p) { return p.w; }));
    opts.sort(function () { return Math.random() - 0.5; });
    return { type: "meaning", meaning: x.m, answer: x.w, options: opts, pinyin: x.p, theme: x.t };
  }

  function makeFill(x) {
    var blank = 1 + Math.floor(Math.random() * 3);
    var tiles = [x.w[blank], "龘", "靐", "齉"];
    tiles.sort(function () { return Math.random() - 0.5; });
    return { type: "fill", answer: x.w, blanks: [blank], tiles: tiles, meaning: x.m, pinyin: x.p, theme: x.t };
  }

  function makeNext(x) {
    var tail = x.w[x.w.length - 1];
    var starts = IDIOM.Corpus.core.filter(function (y) { return y.w[0] === tail && y.w !== x.w; });
    if (!starts.length) return null;
    var answer = starts[Math.floor(Math.random() * starts.length)];
    var decoys = IDIOM.Corpus.core.filter(function (y) { return y.w[0] !== tail; });
    var wrong = IDIOM.Corpus.randomN(decoys, 3, [x.w, answer.w]);
    var opts = [answer.w].concat(wrong.map(function (p) { return p.w; }));
    opts.sort(function () { return Math.random() - 0.5; });
    return { type: "next", prev: x.w, answer: answer.w, options: opts, meaning: answer.m, pinyin: answer.p, theme: x.t };
  }

  function finishDaily() {
    session.ended = true;
    var d = S.dailyState();
    if (d.done === 0) S.markDaily();
    var first = d.done === 1;
    S.save(true);
    showScreen("result");
    setText("resultKicker", "每日一成语 · " + S.todayKey());
    setText("resultTitle", "今天认识了「" + session.dailyIdiom.w + "」");
    var starBox = $("resultStars");
    if (starBox) starBox.innerHTML = '<i class="seal-star on">★</i>';
    setText("resultLine", "答对 " + session.correct + " / " + session.qs.length + " · 连对最高 " + session.maxCombo);
    var newBox = $("resultNew");
    if (newBox) newBox.innerHTML = "<b>" + session.dailyIdiom.w + "</b><span>" + session.dailyIdiom.m + "</span>";
    var next = $("btnNext");
    if (next) next.textContent = "再练一次";
    var replay = $("btnReplay");
    if (replay) replay.textContent = "回首页";
    awardBadges();
    if (first) A.play("level");
    IDIOM.App && IDIOM.App.refreshHome();
    IDIOM.App && IDIOM.App.setDragon();
  }

  /* ---------- 温故 ---------- */

  function startReview() {
    var words = S.dueWords();
    if (!words.length) {
      var all = Object.keys(S.data.wrong);
      if (!all.length) { FX.toast("温故册是空的", "先去闯几关，错题会自己跑进来"); return; }
      words = all;
    }
    words = words.slice(0, 8);
    var qs = [];
    words.forEach(function (w, i) {
      var x = IDIOM.Corpus.get(w);
      if (!x) return;
      qs.push(i % 2 === 0 ? makeMeaning(x) : (makeNext(x) || makeFill(x)));
    });
    if (!qs.length) { FX.toast("没有可复习的题", "稍后再来"); return; }
    session = {
      mode: "review", ch: 0, n: 0, chapter: { name: "温故册" }, level: { name: "错题回访" },
      qs: qs, qi: 0, currentQ: null, words: words,
      firstTry: 0, wrong: 0, hints: 0, combo: 0, maxCombo: 0,
      newWords: [], answered: 0, correct: 0, revealed: false, gaveUp: false,
      curSolved: false, curAddedWrong: false, nextReady: false, ended: false, paused: false,
      progressBefore: S.data.progress
    };
    showScreen("play");
    setChrome("review");
    renderQuestion();
  }

  function finishReview() {
    session.ended = true;
    try { if (window.GameLimit) window.GameLimit.count(CFG.gameId); } catch (e) {}
    S.save(true);
    showScreen("result");
    setText("resultKicker", "温故册 · 错题回访");
    setText("resultTitle", "温故完成，答对 " + session.correct + " / " + session.qs.length);
    var starBox = $("resultStars");
    if (starBox) {
      var star = session.correct === session.qs.length ? 3 : session.correct >= session.qs.length / 2 ? 2 : 1;
      starBox.innerHTML = "";
      for (var i = 0; i < 3; i++) starBox.innerHTML += '<i class="seal-star' + (i < star ? " on" : "") + '">★</i>';
    }
    setText("resultLine", "答对的成语会隔 1、3、7 天再回来；答错就重新排队。");
    var newBox = $("resultNew");
    if (newBox) newBox.innerHTML = "<b>温故知新</b><span>错题不是惩罚，是下一次还记得的线索。</span>";
    var next = $("btnNext");
    if (next) next.textContent = "再温故一次";
    var replay = $("btnReplay");
    if (replay) replay.textContent = "回首页";
    awardBadges();
    IDIOM.App && IDIOM.App.refreshHome();
  }

  /* ---------- 60 秒挑战 ---------- */

  function startSprint() {
    session = {
      mode: "sprint", ch: 0, n: 0, chapter: { name: "60 秒挑战" }, level: { name: "墨龙冲刺" },
      qs: new Array(60), qi: 0, currentQ: null,
      firstTry: 0, wrong: 0, hints: 0, combo: 0, maxCombo: 0,
      newWords: [], answered: 0, correct: 0, revealed: false, gaveUp: false,
      curSolved: false, curAddedWrong: false, nextReady: false, ended: false, paused: false,
      score: 0, timeLeft: CFG.sprintSeconds, progressBefore: S.data.progress
    };
    showScreen("play");
    setChrome("sprint");
    nextSprintQuestion();
    updateSprintHud();
    startSprintTimer();
  }

  function nextSprintQuestion() {
    var x = IDIOM.Corpus.core[Math.floor(Math.random() * IDIOM.Corpus.core.length)];
    var kind = Math.random();
    var q = kind < 0.4 ? makeMeaning(x) : kind < 0.75 ? makeFill(x) : (makeNext(x) || makeMeaning(x));
    session.currentQ = q;
    session.curSolved = false;
    session.revealed = false;
    session.curAddedWrong = false;
    Board.render(q, {
      onSolved: onSolved,
      onAttempt: onAttempt,
      onHint: function () { session.hints++; },
      onGiveUp: function () { session.gaveUp = true; },
      onReveal: onReveal,
      rapid: true
    });
    updatePlayHeader();
  }

  function startSprintTimer() {
    stopSprintTimer();
    lastTick = Date.now();
    sprintTimer = setInterval(function () {
      if (!session || session.mode !== "sprint" || session.ended || session.paused) {
        lastTick = Date.now();
        return;
      }
      var now = Date.now();
      var dt = (now - lastTick) / 1000;
      lastTick = now;
      session.timeLeft -= dt;
      if (session.timeLeft <= 0) {
        session.timeLeft = 0;
        updateSprintHud();
        finishSprint();
        return;
      }
      updateSprintHud();
    }, 500);
  }

  function stopSprintTimer() {
    if (sprintTimer) { clearInterval(sprintTimer); sprintTimer = null; }
  }

  function updateSprintHud() {
    if (!session || session.mode !== "sprint") return;
    setText("sprintTime", Math.ceil(session.timeLeft) + "s");
    setText("sprintScore", String(session.score || 0));
    setText("sprintStreak", session.combo >= 2 ? "连对 " + session.combo : "");
    var bar = $("sprintBar");
    if (bar) bar.style.width = (session.timeLeft / CFG.sprintSeconds * 100) + "%";
    setText("playLevelName", "墨龙冲刺 · 得分 " + (session.score || 0));
  }

  function finishSprint() {
    if (!session || session.ended) return;
    session.ended = true;
    stopSprintTimer();
    if ((session.score || 0) > (S.data.sprintBest || 0)) S.data.sprintBest = session.score;
    try { if (window.GameLimit) window.GameLimit.count(CFG.gameId); } catch (e) {}
    S.save(true);
    showScreen("result");
    setText("resultKicker", "60 秒挑战 · 墨龙冲刺");
    setText("resultTitle", "60 秒答对 " + (session.score || 0) + " 题");
    var starBox = $("resultStars");
    if (starBox) starBox.innerHTML = '<i class="seal-star on">★</i>';
    setText("resultLine", "最高连对 " + session.maxCombo + " · 历史最好 " + S.data.sprintBest + " 题");
    var newBox = $("resultNew");
    if (newBox) newBox.innerHTML = "<b>再来一次？</b><span>手越快，墨龙跑得越远。</span>";
    var next = $("btnNext");
    if (next) next.textContent = "再来一局";
    awardBadges();
    IDIOM.App && IDIOM.App.refreshHome();
  }

  /* ---------- 暂停 / 退出 ---------- */

  function leavePlay() {
    if (!session) { showScreen("home"); return; }
    if (session.mode === "level" && !session.ended) {
      // 中途退出不记一次完整游玩，但已学会的成语保留
      S.save(true);
      FX.toast("先歇一歇", "进度已经存好，下次从这一关重来");
    }
    session = null;
    Board.destroy();
    showScreen("home");
    IDIOM.App && IDIOM.App.refreshHome();
  }

  function pause() {
    paused = true;
    if (session) session.paused = true;
    // 不销毁题面：门禁结束后还能接着答
  }

  function resume() {
    paused = false;
    if (session) session.paused = false;
    lastTick = Date.now();
  }

  function isPlaying() {
    return !!session && !session.ended && !session.paused && screen() === "play";
  }

  /* ---------- 工具 ---------- */

  function setText(id, text) {
    var el = $(id);
    if (el) el.textContent = text;
  }

  function setChrome(mode) {
    var dots = $("playDots"), meta = $("playMeta"), combo = $("comboBadge"), sprint = $("sprintHud");
    var normal = mode === "level" || mode === "daily" || mode === "review";
    if (dots) dots.style.display = normal ? "" : "none";
    if (meta) meta.style.display = normal ? "" : "none";
    if (combo) combo.style.display = normal ? "" : "none";
    if (sprint) sprint.style.display = mode === "sprint" ? "" : "none";
    var hint = $("btnHint");
    if (hint) hint.style.display = mode === "sprint" ? "none" : "";
    var give = $("btnGiveUp");
    if (give) give.style.display = mode === "sprint" ? "none" : "";
  }

  function speakPrompt() {
    if (!session || !session.currentQ) return;
    var q = session.currentQ;
    if (q.type === "gap") A.speak(q.prev + "，中间少了一句，" + q.next);
    else if (q.type === "chain") A.speak("长龙第" + (q.blankIndex + 1) + "环，少了一句");
    else if (q.type === "next") A.speak(q.prev + "，下一句");
    else if (q.type === "meaning") A.speak(q.meaning);
    else A.speak("请补全这个四字成语");
  }

  IDIOM.Flow = {
    init: init,
    startLevel: startLevel,
    startDaily: startDaily,
    startReview: startReview,
    startSprint: startSprint,
    continueCard: continueCard,
    pause: pause, resume: resume,
    isPlaying: isPlaying,
    leave: leavePlay,
    getSession: function () { return session; },
    studyStage: function () { return Math.min(5, Math.floor(Math.floor(S.data.progress / 10) / 2)); }
  };

})(window);

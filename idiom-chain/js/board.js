/* 答题面板：四种题型的渲染、交互与判定 */
(function (global) {
  "use strict";

  var IDIOM = global.IDIOM;
  var A = IDIOM.Audio;
  var FX = IDIOM.FX;

  var area = null;
  var opts = null;
  var q = null;
  var solved = false;
  var wrong = 0;
  var hintUsed = false;
  var filled = {};       // 补字：空位 -> 字块序号
  var tiles = [];
  var checkTimer = null;
  var clearTimer = null;
  var locked = false;

  function init() { area = document.getElementById("questionArea"); }

  function el(tag, cls, text) {
    var x = document.createElement(tag);
    if (cls) x.className = cls;
    if (text != null) x.textContent = text;
    return x;
  }

  function clearTimers() {
    if (checkTimer) { clearTimeout(checkTimer); checkTimer = null; }
    if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
  }

  function render(question, options) {
    q = question;
    opts = options || {};
    solved = false;
    wrong = 0;
    hintUsed = false;
    filled = {};
    locked = false;
    clearTimers();
    area.innerHTML = "";

    if (q.type === "fill") renderFill();
    else if (q.type === "gap") renderGap();
    else if (q.type === "chain") renderChain();
    else if (q.type === "meaning") renderMeaning();
    else if (q.type === "next") renderNext();
    else renderMeaning();
  }

  /* ---------- 通用 ---------- */

  function kicker(text) {
    return el("p", "q-kicker", text);
  }

  function feedback(text, tone) {
    var f = document.getElementById("qFeedback");
    if (!f) { f = el("div", "q-feedback"); f.id = "qFeedback"; area.appendChild(f); }
    f.className = "q-feedback" + (tone ? " " + tone : "");
    f.innerHTML = text;
  }

  function hintBar(text) {
    var h = document.getElementById("hintBar");
    if (!h) { h = el("div", "hint-bar"); h.id = "hintBar"; area.appendChild(h); }
    h.innerHTML = text;
    h.classList.add("show");
  }

  function onSolved(firstTry) {
    if (solved) return;
    solved = true;
    locked = true;
    A.play("correct");
    FX.flash("rgba(201,162,39,.16)");
    if (opts.onSolved) opts.onSolved({ firstTry: firstTry, word: q.answer });
  }

  function onWrong(reason) {
    wrong++;
    A.play("wrong");
    FX.shake(area.querySelector(".q-card") || area);
    if (opts.onAttempt) opts.onAttempt({ count: wrong, reason: reason });
    if (reason && !opts.rapid && wrong < 3) feedback("<b>差一点，再看看。</b><span>" + reason + "</span>", "warn");
    if (opts.rapid) {
      feedback("<b>正确答案是「" + q.answer + "」</b><span>" + q.meaning + "</span>", "info");
      setTimeout(function () { reveal(true); }, 520);
      return true;
    }
    if (wrong >= 3) {
      feedback("<b>第三次啦。</b>正确答案是「" + q.answer + "」，先记住它，稍后温故会再遇到。", "warn");
      setTimeout(function () { reveal(true); }, 900);
      return true;
    }
    return false;
  }

  function reveal(auto) {
    if (solved) return;
    solved = true;
    locked = true;
    if (opts.onReveal) opts.onReveal({ word: q.answer, auto: !!auto });
    A.play("stamp");
    if (q.type === "fill") {
      q.blanks.forEach(function (bi) {
        var slot = area.querySelector('[data-blank="' + bi + '"]');
        if (slot) { slot.textContent = q.answer[bi]; slot.className = "slot blank filled reveal"; }
      });
      feedback("<b>答案是「" + q.answer + "」</b><span>" + q.meaning + "</span>", "info");
    } else {
      Array.prototype.forEach.call(area.querySelectorAll(".option"), function (btn) {
        if (btn.getAttribute("data-word") === q.answer) btn.classList.add("correct");
        btn.disabled = true;
      });
      feedback("<b>答案是「" + q.answer + "」</b><span>" + q.meaning + "</span>", "info");
    }
    if (opts.onSpeak) opts.onSpeak(q.answer);
  }

  /* ---------- 补字题 ---------- */

  function renderFill() {
    var card = el("div", "q-card fill-card");
    card.appendChild(kicker("补字 · 把散落的字放回空格"));

    var slots = el("div", "idiom-slots");
    Array.prototype.forEach.call(q.answer, function (ch, i) {
      var isBlank = q.blanks.indexOf(i) >= 0;
      var s = el("span", "slot " + (isBlank ? "blank" : "given"));
      if (isBlank) {
        s.setAttribute("data-blank", i);
        s.addEventListener("click", function () { takeBack(i); });
      } else {
        s.textContent = ch;
      }
      slots.appendChild(s);
    });
    card.appendChild(slots);

    var bank = el("div", "tile-bank");
    bank.id = "tileBank";
    q.tiles.forEach(function (ch, i) {
      var t = el("button", "tile", ch);
      t.type = "button";
      t.setAttribute("data-tile", i);
      t.addEventListener("click", function () { placeTile(i); });
      bank.appendChild(t);
    });
    card.appendChild(bank);

    var tip = el("p", "q-note", "点字块放进空格；点空格可以把字拿回来。");
    card.appendChild(tip);
    card.appendChild(el("div", "q-feedback")).id = "qFeedback";
    area.appendChild(card);
  }

  function placeTile(i) {
    if (solved || locked) return;
    var btn = area.querySelector('[data-tile="' + i + '"]');
    if (!btn || btn.disabled) return;
    var empty = q.blanks.filter(function (b) { return filled[b] === undefined; });
    if (!empty.length) return;
    var bi = empty[0];
    filled[bi] = i;
    btn.disabled = true;
    var slot = area.querySelector('[data-blank="' + bi + '"]');
    slot.textContent = q.tiles[i];
    slot.classList.add("filled");
    A.play("place");
    if (q.blanks.every(function (b) { return filled[b] !== undefined; })) {
      if (checkTimer) clearTimeout(checkTimer);
      checkTimer = setTimeout(checkFill, 380);
    }
  }

  function takeBack(bi) {
    if (solved || locked) return;
    var ti = filled[bi];
    if (ti === undefined) return;
    delete filled[bi];
    var slot = area.querySelector('[data-blank="' + bi + '"]');
    slot.textContent = "";
    slot.classList.remove("filled", "bad");
    var btn = area.querySelector('[data-tile="' + ti + '"]');
    if (btn) btn.disabled = false;
    A.play("remove");
  }

  function assembled() {
    var chars = q.answer.split("");
    q.blanks.forEach(function (bi) { chars[bi] = q.tiles[filled[bi]]; });
    return chars.join("");
  }

  function checkFill() {
    if (solved || locked) return;
    if (!q.blanks.every(function (b) { return filled[b] !== undefined; })) return;
    var word = assembled();
    if (word === q.answer) {
      q.blanks.forEach(function (bi) {
        var slot = area.querySelector('[data-blank="' + bi + '"]');
        slot.classList.add("correct");
      });
      Array.prototype.forEach.call(area.querySelectorAll(".tile"), function (t) { t.disabled = true; });
      feedback("<b>「" + q.answer + "」</b><span>" + q.pinyin + "</span><span>" + q.meaning + "</span>", "ok");
      FX.burstAt(area.querySelector(".idiom-slots"), ["墨", "金", "·"]);
      onSolved(wrong === 0);
      return;
    }
    var third = onWrong("拼出来的是「" + word + "」，再想想哪个字放错了。");
    q.blanks.forEach(function (bi) {
      var slot = area.querySelector('[data-blank="' + bi + '"]');
      if (slot) slot.classList.add("bad");
    });
    if (third) return;
    clearTimer = setTimeout(function () {
      q.blanks.forEach(function (bi) {
        var ti = filled[bi];
        if (ti !== undefined) {
          var btn = area.querySelector('[data-tile="' + ti + '"]');
          if (btn) btn.disabled = false;
        }
        var slot = area.querySelector('[data-blank="' + bi + '"]');
        if (slot) { slot.textContent = ""; slot.classList.remove("filled", "bad"); }
      });
      filled = {};
    }, 700);
  }

  /* ---------- 选项类通用 ---------- */

  function optionGrid(words, onPick) {
    var grid = el("div", "options" + (words.length === 4 ? " four" : ""));
    words.forEach(function (w) {
      var b = el("button", "option", w);
      b.type = "button";
      b.setAttribute("data-word", w);
      b.addEventListener("click", function () { onPick(w, b); });
      grid.appendChild(b);
    });
    return grid;
  }

  function markChars(word, prev, next) {
    var a = prev ? prev[prev.length - 1] : "";
    var n = next ? next[0] : "";
    var spans = "";
    Array.prototype.forEach.call(word, function (ch, i) {
      var cls = "";
      if (i === 0 && a && ch === a) cls = "hit";
      if (i === word.length - 1 && n && ch === n) cls = "hit";
      spans += '<i class="' + cls + '">' + ch + "</i>";
    });
    return spans;
  }

  function pickOption(word, btn, prev, next) {
    if (solved || locked) return;
    var ok = true;
    var reason = "";
    if (prev && next) {
      var head = word[0] === prev[prev.length - 1];
      var tail = word[word.length - 1] === next[0];
      ok = head && tail;
      if (!head && !tail) reason = "开头接不住「" + prev[prev.length - 1] + "」，尾巴也接不住「" + next[0] + "」。";
      else if (!head) reason = "尾巴接住了，但开头「" + word[0] + "」接不住上一句的「" + prev[prev.length - 1] + "」。";
      else if (!tail) reason = "开头接住了，但尾巴「" + word[word.length - 1] + "」接不住下一句的「" + next[0] + "」。";
    } else if (prev) {
      ok = word[0] === prev[prev.length - 1];
      if (!ok) reason = "这个成语开头是「" + word[0] + "」，接不住上一句的「" + prev[prev.length - 1] + "」。";
    }
    if (ok) {
      btn.classList.add("correct");
      Array.prototype.forEach.call(area.querySelectorAll(".option"), function (b) { b.disabled = true; });
      A.play("card");
      feedback("<b>「" + word + "」接上啦</b><span>" + q.pinyin + "</span><span>" + q.meaning + "</span>", "ok");
      FX.burstAt(btn, ["墨", "金", "·"]);
      onSolved(wrong === 0);
    } else {
      btn.classList.add("bad");
      var third = onWrong(reason);
      if (third) return;
      setTimeout(function () { btn.classList.remove("bad"); }, 620);
    }
  }

  /* ---------- 双向缺口 ---------- */

  function renderGap() {
    var card = el("div", "q-card gap-card");
    card.appendChild(kicker("双向缺口 · 中间缺了哪一句？"));
    var stack = el("div", "chain-stack");

    stack.appendChild(nodeRow(q.prev, "上一句", "尾字 " + q.prev[q.prev.length - 1], "tail"));
    stack.appendChild(linkRow("要接住「" + q.prev[q.prev.length - 1] + "」"));
    var blank = el("div", "chain-node blank-node");
    blank.innerHTML = '<span class="q-mark">？</span><small>中间这一句</small>';
    stack.appendChild(blank);
    stack.appendChild(linkRow("还要接住「" + q.next[0] + "」"));
    stack.appendChild(nodeRow(q.next, "下一句", "首字 " + q.next[0], "head"));
    card.appendChild(stack);

    card.appendChild(optionGrid(q.options, function (w, b) { pickOption(w, b, q.prev, q.next); }));
    card.appendChild(el("div", "q-feedback")).id = "qFeedback";
    area.appendChild(card);
  }

  function nodeRow(word, label, sub, cls) {
    var n = el("div", "chain-node " + (cls || ""));
    var html = "";
    Array.prototype.forEach.call(word, function (ch, i) {
      var hit = (cls === "tail" && i === word.length - 1) || (cls === "head" && i === 0);
      html += hit ? '<i class="hit">' + ch + "</i>" : ch;
    });
    n.innerHTML = "<small>" + label + '</small><span class="chain-word">' + html + "</span><em>" + sub + "</em>";
    return n;
  }

  function linkRow(text) {
    var l = el("div", "chain-link");
    l.innerHTML = '<span>↓</span><em>' + text + "</em>";
    return l;
  }

  /* ---------- 长龙 ---------- */

  function renderChain() {
    var card = el("div", "q-card chain-card");
    card.appendChild(kicker("长龙 · 中间少了一环"));
    var list = el("div", "chain-list");

    q.steps.forEach(function (w, i) {
      var row = el("div", "chain-step" + (i === q.blankIndex ? " blank-step" : ""));
      var num = el("b", "step-no", String(i + 1));
      var body;
      if (i === q.blankIndex) {
        body = el("span", "step-word q-mark", "？");
      } else {
        body = el("span", "step-word", w);
        if (i === q.blankIndex - 1 || i === q.blankIndex + 1) body.classList.add("near");
      }
      row.appendChild(num); row.appendChild(body);
      if (i < q.steps.length - 1) {
        var arrow = el("span", "step-arrow", "↓");
        row.appendChild(arrow);
      }
      list.appendChild(row);
    });
    card.appendChild(list);

    card.appendChild(optionGrid(q.options, function (w, b) {
      pickOption(w, b, q.steps[q.blankIndex - 1], q.steps[q.blankIndex + 1]);
    }));
    card.appendChild(el("div", "q-feedback")).id = "qFeedback";
    area.appendChild(card);
  }

  /* ---------- 识义 ---------- */

  function renderMeaning() {
    var card = el("div", "q-card meaning-card");
    card.appendChild(kicker("识义 · 这句话说的是哪个成语？"));
    var quote = el("blockquote", "meaning-quote");
    quote.innerHTML = '<span class="quote-mark">“</span>' + q.meaning + '<span class="quote-mark end">”</span>';
    card.appendChild(quote);
    card.appendChild(optionGrid(q.options, function (w, b) { pickOption(w, b, null, null); }));
    card.appendChild(el("div", "q-note", "提示会告诉你答案的第一个字。"));
    card.appendChild(el("div", "q-feedback")).id = "qFeedback";
    area.appendChild(card);
  }

  /* ---------- 每日接一句 ---------- */

  function renderNext() {
    var card = el("div", "q-card gap-card");
    card.appendChild(kicker("每日接一句 · 下一句该是谁？"));
    var stack = el("div", "chain-stack");
    stack.appendChild(nodeRow(q.prev, "今天这一句", "尾字 " + q.prev[q.prev.length - 1], "tail"));
    stack.appendChild(linkRow("下一个成语要以「" + q.prev[q.prev.length - 1] + "」开头"));
    var blank = el("div", "chain-node blank-node");
    blank.innerHTML = '<span class="q-mark">？</span><small>接下去</small>';
    stack.appendChild(blank);
    card.appendChild(stack);
    card.appendChild(optionGrid(q.options, function (w, b) { pickOption(w, b, q.prev, null); }));
    card.appendChild(el("div", "q-feedback")).id = "qFeedback";
    area.appendChild(card);
  }

  /* ---------- 提示 / 我不会 ---------- */

  function hint() {
    if (solved || !q) return;
    if (!hintUsed && opts.onHint) opts.onHint();
    hintUsed = true;
    if (q.type === "fill") {
      hintBar("读音是 <b>" + q.pinyin + "</b>。先想第一个缺的字，再把字块放进去。");
    } else if (q.type === "gap") {
      hintBar("上一句尾字是 <b>「" + q.prev[q.prev.length - 1] + "」</b>，下一句首字是 <b>「" + q.next[0] +
        "」</b>。答案第一个字是「" + q.answer[0] + "」。");
    } else if (q.type === "chain") {
      hintBar("答案要同时接住 <b>「" + q.steps[q.blankIndex - 1][q.steps[q.blankIndex - 1].length - 1] +
        "」</b> 和 <b>「" + q.steps[q.blankIndex + 1][0] + "」</b>。答案第一个字是「" + q.answer[0] + "」。");
    } else if (q.type === "next") {
      hintBar("要以 <b>「" + q.prev[q.prev.length - 1] + "」</b> 开头。答案第一个字是「" + q.answer[0] + "」。");
    } else {
      hintBar("答案第一个字是 <b>「" + q.answer[0] + "」</b>，读音是 " + q.pinyin + "。");
    }
    A.play("tap");
  }

  function giveUp() {
    if (solved) return;
    wrong = Math.max(wrong, 1);
    if (opts.onGiveUp) opts.onGiveUp();
    reveal(false);
  }

  function destroy() {
    clearTimers();
    solved = true;
    if (area) area.innerHTML = "";
  }

  IDIOM.Board = {
    init: init, render: render, hint: hint, giveUp: giveUp,
    destroy: destroy,
    isSolved: function () { return solved; },
    pressOption: function (i) {
      var b = area.querySelectorAll(".option")[i];
      if (b && !b.disabled) b.click();
    },
    pressTile: function (i) {
      var b = area.querySelector('[data-tile="' + i + '"]');
      if (b && !b.disabled) b.click();
    },
    state: function () { return { wrong: wrong, hint: hintUsed }; }
  };

})(window);

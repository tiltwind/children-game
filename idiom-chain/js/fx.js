/* 动效：墨点粒子、朱印、卷轴、墨龙 */
(function (global) {
  "use strict";

  var IDIOM = global.IDIOM;
  var toastTimer = null;
  var els = {};

  function init(opts) {
    els.toast = document.getElementById("toast");
    els.dragon = document.getElementById("dragonPath");
    els.dragonLabel = document.getElementById("dragonLabel");
    els.flash = document.getElementById("flash");
    if (els.dragon) {
      try {
        var len = els.dragon.getTotalLength();
        els.dragon.style.strokeDasharray = len;
        els.dragon.style.strokeDashoffset = len;
        els.dragonLen = len;
      } catch (e) { els.dragonLen = 1; }
    }
  }

  function toast(title, sub, ms) {
    if (!els.toast) return;
    els.toast.innerHTML = '<b>' + title + '</b>' + (sub ? '<span>' + sub + '</span>' : "");
    els.toast.classList.remove("show");
    void els.toast.offsetWidth;
    els.toast.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove("show"); }, ms || 2200);
  }

  function burst(x, y, chars, count) {
    count = count || 10;
    var box = document.createElement("div");
    box.className = "fx-burst";
    box.style.left = x + "px";
    box.style.top = y + "px";
    for (var i = 0; i < count; i++) {
      var p = document.createElement("span");
      p.textContent = chars ? chars[Math.floor(Math.random() * chars.length)] : "·";
      var ang = Math.random() * Math.PI * 2;
      var dist = 30 + Math.random() * 70;
      p.style.setProperty("--tx", Math.cos(ang) * dist + "px");
      p.style.setProperty("--ty", Math.sin(ang) * dist + "px");
      p.style.setProperty("--rot", (Math.random() * 240 - 120) + "deg");
      p.style.animationDelay = (Math.random() * 0.1) + "s";
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 900);
  }

  function burstAt(el, chars) {
    if (!el) return;
    var r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, chars || ["墨", "金", "·"], 12);
  }

  function shake(el) {
    if (!el) return;
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
    setTimeout(function () { el.classList.remove("shake"); }, 500);
  }

  function flash(color) {
    if (!els.flash) return;
    els.flash.style.background = color || "rgba(201,162,39,.18)";
    els.flash.classList.remove("on");
    void els.flash.offsetWidth;
    els.flash.classList.add("on");
  }

  function confetti() {
    var box = document.createElement("div");
    box.className = "fx-confetti";
    var colors = ["#C9A227", "#B23A2E", "#F3E7CF", "#7FA36B", "#D9A441"];
    for (var i = 0; i < 36; i++) {
      var p = document.createElement("i");
      p.style.left = Math.random() * 100 + "%";
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.5) + "s";
      p.style.setProperty("--drift", (Math.random() * 120 - 60) + "px");
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 2400);
  }

  function setDragon(ratio, form) {
    if (!els.dragon || !els.dragonLen) return;
    var r = Math.max(0, Math.min(1, ratio));
    els.dragon.style.strokeDashoffset = els.dragonLen * (1 - r);
    var forms = ["墨点", "小墨龙", "金龙"];
    if (els.dragonLabel) els.dragonLabel.textContent = forms[form] || forms[0];
    var head = document.getElementById("dragonHead");
    if (head) {
      // 龙头跟着已点亮的笔画走；0 星时收起，只留起笔的墨点
      var total = els.dragon.getTotalLength ? els.dragon.getTotalLength() : els.dragonLen;
      var at = total * r;
      var p1 = els.dragon.getPointAtLength(Math.max(0, at - 2));
      var p2 = els.dragon.getPointAtLength(Math.min(total, at + 2));
      var angle = Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI;
      head.setAttribute("transform", "translate(" + p2.x + " " + p2.y + ") rotate(" + angle + ")");
      head.style.opacity = r < 0.02 ? "0" : String(0.25 + 0.75 * r);
    }
  }

  function stamp(el) {
    if (!el) return;
    el.classList.remove("stamp-in");
    void el.offsetWidth;
    el.classList.add("stamp-in");
  }

  IDIOM.FX = {
    init: init, toast: toast, burst: burst, burstAt: burstAt,
    shake: shake, flash: flash, confetti: confetti,
    setDragon: setDragon, stamp: stamp
  };

})(window);

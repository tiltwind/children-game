/* ============================================================
 * limit.js —— 分轮次的单游戏限次
 *
 * 规则（一轮之内）：
 *   1. 每个游戏最多完整玩 5 次；
 *   2. 每个游戏都至少玩过 1 次，这一轮才算结束；
 *   3. 某个游戏玩满 5 次后当场禁用，提示先去把还没玩过的游戏玩一遍；
 *   4. 这一轮结束（全部游戏都玩过）后，次数清零、全部游戏一起重新开放，
 *      进入下一轮。
 *
 * 状态存在 localStorage，所有页面共享。
 *
 * 对外：
 *   GameLimit.count(id)     记一次完整游戏（省略 id 用当前页游戏）
 *   GameLimit.status(id)    查询某个游戏在当前轮的状态
 *   GameLimit.all()         查询全部游戏状态
 *   GameLimit.round()       查询当前轮的整体进度
 *
 * 页面接入：
 *   首页： <script src="limit/limit.js" data-game="index"></script>
 *   游戏： <script src="../limit/limit.js" data-game="tetris"></script>
 * ============================================================ */
(function (global) {
    "use strict";

    /* 一轮里每个游戏最多玩几次 */
    var LIMIT = 5;
    var KEY = "shutu.limit.v2";
    var LEGACY_KEY = "shutu.limit.v1";

    var GAMES = {
        tetris: { name: "俄罗斯方块" },
        "gun-game": { name: "枪战游戏" },
        typing: { name: "键盘探险" },
        pvz: { name: "草坪守卫战" },
        "twenty-four": { name: "24 点" },
        poem: { name: "唐诗小状元" },
        plane: { name: "穿云战机" },
        racing: { name: "霓虹狂飙" },
        "zombie-defense": { name: "钢铁防线" },
        english: { name: "英语小勇士" },
        "1024": { name: "1024 陶片牌局" },
        sailing: { name: "碧海扬帆" },
        "idiom-chain": { name: "成语接龙" },
        "planet-merge": { name: "星球吞噬" },
        "math-island": { name: "风铃岛" },
        "science-town": { name: "万物修理铺" }
    };

    var ORDER = Object.keys(GAMES);
    var TOTAL = ORDER.length;

    var script = document.currentScript;
    var currentId = (script && script.getAttribute("data-game")) || "";
    var isIndex = currentId === "index";
    var scriptSrc = (script && script.getAttribute("src")) || "";
    var homeHref = /^\.\.\//.test(scriptSrc) ? "../index.html" : "index.html";

    var badgeEl = null;
    var lockScreen = null;
    var modal = null;
    var modalId = "";
    var doneModal = null;
    var roundPanel = null;

    /* ---------------- 存档 ---------------- */

    function blankGames() {
        var games = {};
        ORDER.forEach(function (id) {
            games[id] = 0;
        });
        return games;
    }

    function readState() {
        var round = 1;
        var games = blankGames();
        try {
            var raw = localStorage.getItem(KEY);
            var parsed = raw ? JSON.parse(raw) : null;
            if (parsed && parsed.games && typeof parsed.games === "object") {
                round = Math.floor(Number(parsed.round) || 1);
                if (round < 1) round = 1;
                ORDER.forEach(function (id) {
                    var n = Math.floor(Number(parsed.games[id]) || 0);
                    if (n < 0) n = 0;
                    if (n > LIMIT) n = LIMIT;
                    games[id] = n;
                });
            }
        } catch (e) {
            round = 1;
            games = blankGames();
        }
        return { round: round, games: games };
    }

    function writeState(state) {
        try {
            localStorage.setItem(
                KEY,
                JSON.stringify({ v: 2, round: state.round, games: state.games })
            );
            /* 旧版「5 次 / 15 分钟冷却」存档不再使用，顺手清掉 */
            if (localStorage.getItem(LEGACY_KEY)) localStorage.removeItem(LEGACY_KEY);
        } catch (e) {
            /* 存储失败时静默 */
        }
    }

    /* ---------------- 轮次进度 ---------------- */

    function summarize(state) {
        var played = 0;
        var missing = [];
        var full = [];
        ORDER.forEach(function (id) {
            var n = state.games[id] || 0;
            if (n > 0) played += 1;
            else missing.push({ id: id, name: GAMES[id].name });
            if (n >= LIMIT) full.push({ id: id, name: GAMES[id].name });
        });
        return {
            round: state.round,
            total: TOTAL,
            played: played,
            done: played === TOTAL,
            missing: missing,
            full: full
        };
    }

    function names(list, max) {
        var limit = max || list.length;
        var out = list.slice(0, limit).map(function (item) {
            return "「" + item.name + "」";
        });
        return out.join("、") + (list.length > limit ? " 等 " + list.length + " 个" : "");
    }

    /* ---------------- 对外查询 ---------------- */

    function status(id, state) {
        id = id || currentId;
        var snap = state || readState();
        var plays = snap.games[id] || 0;
        var info = summarize(snap);
        return {
            id: id,
            name: GAMES[id] ? GAMES[id].name : id,
            plays: plays,
            limit: LIMIT,
            remaining: Math.max(0, LIMIT - plays),
            /* 本轮玩满 5 次即禁用，直到这一轮结束 */
            locked: plays >= LIMIT,
            inRound: plays > 0,
            round: info.round,
            played: info.played,
            total: info.total,
            missing: info.missing,
            full: info.full
        };
    }

    function all() {
        var snap = readState();
        return ORDER.map(function (id) {
            return status(id, snap);
        });
    }

    function round() {
        return summarize(readState());
    }

    /* ---------------- 计数 ---------------- */

    function count(id) {
        id = id || currentId;
        if (!GAMES[id]) return null;

        var snap = readState();
        if ((snap.games[id] || 0) >= LIMIT) {
            refresh();
            return status(id, snap);
        }

        snap.games[id] = Math.min(LIMIT, (snap.games[id] || 0) + 1);

        var finishedRound = 0;
        if (summarize(snap).done) {
            /* 这一轮凑齐了：记下轮号，清零进入下一轮 */
            finishedRound = snap.round;
            snap.round = snap.round + 1;
            snap.games = blankGames();
        }
        writeState(snap);
        refresh();

        var st = status(id, snap);
        st.roundDone = finishedRound;

        if (finishedRound) {
            showRoundDone(finishedRound, snap.round);
        } else if (st.locked && id === currentId && !isIndex) {
            setTimeout(function () {
                openLockedModal(id);
            }, 700);
        }
        return st;
    }

    /* ---------------- 小工具 ---------------- */

    function make(tag, className, text) {
        var el = document.createElement(tag);
        if (className) el.className = className;
        if (text != null) el.textContent = text;
        return el;
    }

    /* ---------------- 首页：本轮进度面板 ---------------- */

    function buildRoundPanel() {
        if (roundPanel) return;
        var host = document.querySelector(".wrap");
        if (!host) return;

        roundPanel = make("div", "round-panel");
        roundPanel.setAttribute("role", "status");
        roundPanel.innerHTML =
            '<div class="round-line">' +
            '  <span class="round-badge"></span>' +
            '  <span class="round-count"></span>' +
            "</div>" +
            '<div class="round-bar"><i></i></div>' +
            '<p class="round-note"></p>';

        var anchor = host.querySelector(".rule") || host.querySelector("header");
        if (anchor && anchor.parentNode === host) {
            host.insertBefore(roundPanel, anchor.nextSibling);
        } else {
            host.insertBefore(roundPanel, host.firstChild);
        }

        roundPanel.__badge = roundPanel.querySelector(".round-badge");
        roundPanel.__count = roundPanel.querySelector(".round-count");
        roundPanel.__bar = roundPanel.querySelector(".round-bar i");
        roundPanel.__note = roundPanel.querySelector(".round-note");
    }

    function refreshRoundPanel(state) {
        if (!roundPanel) return;
        var info = summarize(state);
        roundPanel.__badge.innerHTML = "第 <b>" + info.round + "</b> 轮";
        roundPanel.__count.innerHTML =
            "已玩 <b>" + info.played + "</b> / " + info.total + " 个游戏";
        roundPanel.__bar.style.width = Math.round((info.played / info.total) * 100) + "%";

        var text;
        if (info.done) {
            text = "这一轮凑齐啦，马上进入下一轮。";
        } else if (info.played === 0) {
            text = "新一轮开始：" + TOTAL + " 个游戏每个至少玩 1 次，这一轮才算结束。";
        } else {
            text =
                "还差 " + info.missing.length + " 个：" + names(info.missing) +
                "。每个游戏至少玩 1 次，这一轮才算结束。";
        }
        if (info.full.length && !info.done) {
            text +=
                "　" + names(info.full) + " 本轮已玩满 " + LIMIT +
                " 次，等这一轮结束才会重新开放。";
        }
        if (roundPanel.__note.textContent !== text) roundPanel.__note.textContent = text;
    }

    /* ---------------- 首页：卡片状态 ---------------- */

    function buildIndex() {
        var cards = document.querySelectorAll(".card[data-game]");
        Array.prototype.forEach.call(cards, function (card) {
            var id = card.getAttribute("data-game");
            if (!GAMES[id]) return;

            var cover = card.querySelector(".card-cover");
            if (!cover) return;

            var chip = make("span", "limit-chip");
            cover.appendChild(chip);
            card.__limitChip = chip;

            var lock = make("div", "limit-lock");
            lock.innerHTML = "🔒<span>本轮已满</span>";
            cover.appendChild(lock);

            card.addEventListener("click", function (ev) {
                if (status(id).locked) {
                    ev.preventDefault();
                    openLockedModal(id);
                }
            });
        });
    }

    function refreshIndex(state) {
        refreshRoundPanel(state);
        var cards = document.querySelectorAll(".card[data-game]");
        Array.prototype.forEach.call(cards, function (card) {
            var id = card.getAttribute("data-game");
            if (!GAMES[id] || !card.__limitChip) return;

            var st = status(id, state);
            card.classList.toggle("is-locked", st.locked);
            card.classList.toggle("is-unplayed", !st.locked && st.plays === 0);
            card.__limitChip.classList.toggle("is-locked", st.locked);
            card.__limitChip.classList.toggle("is-unplayed", !st.locked && st.plays === 0);

            card.__limitChip.textContent = st.locked
                ? "本轮已满"
                : st.plays === 0
                    ? "本轮待玩"
                    : "剩 " + st.remaining + " 次";

            var label = (st.name || "游戏");
            if (st.locked) label += "，本轮已玩满 5 次，等这一轮结束才会开放";
            else if (st.plays === 0) label += "，本轮还没玩过，还可以玩 5 次";
            else label += "，本轮还可以玩 " + st.remaining + " 次";
            card.setAttribute("aria-label", label);
        });
    }

    /* ---------------- 游戏页：本轮徽标 ---------------- */

    function buildBadge() {
        if (isIndex || !GAMES[currentId] || badgeEl) return;
        badgeEl = make("div", "limit-badge");
        badgeEl.setAttribute("role", "status");
        badgeEl.innerHTML =
            '<span class="limit-badge-icon" aria-hidden="true">🎯</span>' +
            '<span class="limit-badge-text"></span>';
        document.body.appendChild(badgeEl);
        badgeEl.__text = badgeEl.querySelector(".limit-badge-text");
    }

    function refreshBadge(state) {
        if (!badgeEl) return;
        var st = status(currentId, state);
        badgeEl.classList.toggle("is-locked", st.locked);
        badgeEl.__text.textContent = st.locked
            ? "第 " + st.round + " 轮 · 本游戏已玩满 5 次"
            : "第 " + st.round + " 轮 · 还能玩 " + st.remaining + " 次";
    }

    /* ---------------- 游戏页：禁用拦截 ---------------- */

    function buildLockScreen(state) {
        var st = status(currentId, state);
        if (!st.locked || lockScreen) return;

        var tip = st.missing.length
            ? "先去把还没玩过的 " + names(st.missing, 4) +
              " 玩一遍。等这一轮 " + TOTAL + " 个游戏都玩过，全部游戏会一起重新开放。"
            : "等这一轮结束，全部游戏会一起重新开放。";

        lockScreen = make("div", "limit-screen");
        lockScreen.innerHTML =
            '<div class="limit-panel" role="dialog" aria-modal="true">' +
            '  <div class="limit-icon" aria-hidden="true">🔒</div>' +
            '  <p class="limit-kicker">ROUND LOCK · 本轮已满</p>' +
            '  <h2 class="limit-title">「' + st.name + "」本轮已经玩满 5 次</h2>" +
            '  <p class="limit-text">' + tip + "</p>" +
            '  <div class="limit-round">第 ' + st.round + " 轮 · 已玩 " +
            st.played + " / " + st.total + " 个游戏</div>" +
            '  <p class="limit-tip">这一轮里它不会解锁，换别的游戏玩吧。</p>' +
            '  <div class="limit-actions">' +
            '    <a class="limit-btn is-primary" href="' + homeHref + '">回首页挑还没玩的游戏</a>' +
            "  </div>" +
            "</div>";
        document.body.appendChild(lockScreen);
    }

    function refreshLockScreen(state) {
        if (!lockScreen) return;
        if (!status(currentId, state).locked) {
            lockScreen.remove();
            lockScreen = null;
        }
    }

    /* ---------------- 弹层：首页点到已禁用的游戏 ---------------- */

    function buildModal() {
        if (modal) return modal;
        modal = make("div", "limit-modal");
        modal.hidden = true;
        var actions = isIndex
            ? '    <button type="button" class="limit-btn is-primary" data-act="stay">知道了，去玩别的</button>'
            : '    <a class="limit-btn is-primary" href="' + homeHref + '">回首页挑还没玩的游戏</a>' +
              '    <button type="button" class="limit-btn" data-act="stay">留在这里</button>';
        modal.innerHTML =
            '<div class="limit-panel" role="dialog" aria-modal="true">' +
            '  <div class="limit-icon" aria-hidden="true">🔒</div>' +
            '  <p class="limit-kicker">ROUND LOCK · 本轮已满</p>' +
            '  <h2 class="limit-title"></h2>' +
            '  <p class="limit-text"></p>' +
            '  <div class="limit-round"></div>' +
            '  <p class="limit-tip">这一轮里它不会解锁；等 ' + TOTAL + ' 个游戏都玩过一遍，全部游戏一起重新开放。</p>' +
            '  <div class="limit-actions">' +
            actions +
            "  </div>" +
            "</div>";
        document.body.appendChild(modal);
        modal.querySelector("[data-act=stay]").addEventListener("click", closeModal);
        modal.addEventListener("click", function (ev) {
            if (ev.target === modal) closeModal();
        });
        modal.__title = modal.querySelector(".limit-title");
        modal.__text = modal.querySelector(".limit-text");
        modal.__round = modal.querySelector(".limit-round");
        return modal;
    }

    function openLockedModal(id) {
        var m = buildModal();
        var st = status(id);
        modalId = id;

        m.__title.textContent = "「" + st.name + "」本轮已经玩满 5 次";
        if (st.missing.length) {
            m.__text.textContent =
                "先玩一下还没玩过的游戏：" + names(st.missing, 5) +
                "。等这一轮 " + TOTAL + " 个游戏每个都至少玩过 1 次，全部游戏就一起重新开放。";
        } else {
            m.__text.textContent = "这一轮的游戏都玩过了，下一轮全部重新开放。";
        }
        m.__round.textContent =
            "第 " + st.round + " 轮 · 已玩 " + st.played + " / " + st.total + " 个游戏";
        m.hidden = false;
    }

    function closeModal() {
        if (modal) modal.hidden = true;
        modalId = "";
    }

    function refreshModal(state) {
        if (!modal || modal.hidden || !modalId) return;
        if (!status(modalId, state).locked) closeModal();
    }

    /* ---------------- 弹层：这一轮完成 ---------------- */

    function showRoundDone(finishedRound, nextRound) {
        if (!doneModal) {
            doneModal = make("div", "limit-modal limit-modal-done");
            doneModal.hidden = true;
            doneModal.innerHTML =
                '<div class="limit-panel" role="dialog" aria-modal="true">' +
                '  <div class="limit-icon" aria-hidden="true">🎉</div>' +
                '  <p class="limit-kicker">ROUND CLEAR · 本轮完成</p>' +
                '  <h2 class="limit-title"></h2>' +
                '  <p class="limit-text">' + TOTAL + ' 个游戏都至少玩过一次，这一轮结束了。所有游戏重新开放，次数全部回到 5 次。</p>' +
                '  <div class="limit-round"></div>' +
                '  <div class="limit-actions">' +
                '    <button type="button" class="limit-btn is-primary" data-act="stay">接着玩</button>' +
                '    <a class="limit-btn" href="' + homeHref + '">回首页看看</a>' +
                "  </div>" +
                "</div>";
            document.body.appendChild(doneModal);
            doneModal.querySelector("[data-act=stay]").addEventListener("click", function () {
                doneModal.hidden = true;
            });
            doneModal.addEventListener("click", function (ev) {
                if (ev.target === doneModal) doneModal.hidden = true;
            });
            doneModal.__title = doneModal.querySelector(".limit-title");
            doneModal.__round = doneModal.querySelector(".limit-round");
        }
        doneModal.__title.textContent = "第 " + finishedRound + " 轮，全部玩过啦！";
        doneModal.__round.textContent = "现在是第 " + nextRound + " 轮";
        doneModal.hidden = false;
    }

    /* ---------------- 刷新 ---------------- */

    function refresh() {
        var state = readState();
        if (isIndex) {
            refreshIndex(state);
        } else {
            refreshBadge(state);
            refreshLockScreen(state);
            if (!lockScreen) buildLockScreen(state);
        }
        refreshModal(state);
    }

    /* ---------------- 初始化 ---------------- */

    function init() {
        if (isIndex) {
            buildRoundPanel();
            buildIndex();
        } else {
            buildBadge();
            buildLockScreen(readState());
        }
        refresh();
        setInterval(refresh, 1000);
    }

    window.addEventListener("storage", function (e) {
        if (e.key !== KEY) return;
        refresh();
    });

    window.addEventListener("pageshow", refresh);

    global.GameLimit = {
        count: count,
        status: status,
        all: all,
        round: round,
        limit: LIMIT,
        currentGame: currentId
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})(typeof window !== "undefined" ? window : globalThis);
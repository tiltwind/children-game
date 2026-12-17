"use strict";

// 用隔离页面运行生产脚本。仅显式传入同一份存储的页面共享数据。
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function storage() {
    const data = new Map();
    return {
        getItem: key => data.get(key) || null,
        setItem: (key, value) => data.set(key, String(value)),
        removeItem: key => data.delete(key)
    };
}

// 只模拟三个模块需要的 DOM 操作，不依赖浏览器或真实时间。
function element() {
    const classes = new Set();
    const children = new Map();
    return Object.assign(new EventTarget(), {
        style: {},
        classList: {
            add: name => classes.add(name),
            remove: name => classes.delete(name),
            toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name),
            contains: name => classes.has(name)
        },
        querySelector(selector) {
            if (!children.has(selector)) children.set(selector, element());
            return children.get(selector);
        },
        appendChild() {}, setAttribute() {}, remove() {}, focus() {}
    });
}

function page(name, store = storage(), id = "tetris") {
    let now = new Date(2026, 0, 1, 12).getTime();
    const timers = new Set();
    function schedule(fn, delay, repeat) {
        const timer = { fn, at: now + delay, repeat };
        timers.add(timer);
        return timer;
    }
    function advance(ms) {
        const until = now + ms;
        while (true) {
            let next;
            for (const timer of timers) {
                if (timer.at <= until && (!next || timer.at < next.at)) next = timer;
            }
            if (!next) break;
            now = next.at;
            if (next.repeat) next.at += next.repeat;
            else timers.delete(next);
            next.fn();
        }
        now = until;
    }
    const document = Object.assign(new EventTarget(), {
        body: element(), createElement: element, hidden: false, hasFocus: () => true,
        currentScript: { getAttribute: key => ({
            "data-game": id, "data-count": id === "index" ? "off" : null, src: "../" + name + "/" + name + ".js"
        })[key] }
    });
    const window = Object.assign(new EventTarget(), {
        document, localStorage: store, location: { pathname: "/" + id + ".html", search: "" }
    });
    const file = path.join(__dirname, "..", name, name + ".js");
    vm.runInNewContext(fs.readFileSync(file, "utf8"), {
        window, document, localStorage: store,
        Date: class extends Date {
            constructor() { super(now); }
            static now() { return now; }
        },
        CustomEvent: class extends Event {
            constructor(type, options) { super(type); this.detail = options && options.detail; }
        },
        requestAnimationFrame: fn => schedule(fn, 16),
        setTimeout: (fn, delay = 0) => schedule(fn, delay),
        setInterval: (fn, delay) => schedule(fn, delay, delay),
        clearInterval: timer => timers.delete(timer),
        clearTimeout: timer => timers.delete(timer)
    }, { filename: file });
    return { window, document, advance };
}

test("限次：第五局锁定，刷新保持，最后一个游戏结算后整轮重置", () => {
    const store = storage();
    const limit = page("limit", store).window.GameLimit;
    assert.equal(limit.count("missing"), null);
    for (let i = 1; i <= 5; i++) {
        const status = limit.count();
        assert.equal(status.remaining, 5 - i);
        assert.equal(status.locked, i === 5);
    }
    assert.equal(limit.count().plays, 5);
    const fresh = page("limit", store).window.GameLimit;
    assert.equal(fresh.status().locked, true);
    assert.equal(fresh.round().played, 1);
    const rest = fresh.round().missing;
    for (const game of rest.slice(0, -1)) assert.equal(fresh.count(game.id).roundDone, 0);
    assert.equal(fresh.count(rest.at(-1).id).roundDone, 1);
    assert.equal(limit.round().round, 2);
    assert.ok(limit.all().every(s => !s.locked && s.plays === 0));
});

test("限次：旧存档里的异常数字不会突破上限或产生负次数", () => {
    const store = storage();
    store.setItem("shutu.limit.v2", JSON.stringify({ round: -1, games: { tetris: 99, plane: -2 } }));
    const limit = page("limit", store).window.GameLimit;
    assert.equal(limit.round().round, 1);
    assert.equal(limit.status().plays, 5);
    assert.equal(limit.status("plane").plays, 0);
});

test("计时：首页、失焦、隐藏时不累计", () => {
    const home = page("playclock", storage(), "index");
    home.advance(5000);
    assert.equal(home.window.PlayClock.status().playedMs, 0);
    const game = page("playclock");
    game.advance(1000);
    game.document.hidden = true;
    game.advance(5000);
    game.document.hidden = false;
    game.document.hasFocus = () => false;
    game.advance(5000);
    assert.equal(game.window.PlayClock.status().playedMs, 1000);
});

test("计时：30 分钟触发一次休息，跨页拦截输入，10 分钟后恢复", () => {
    const store = storage();
    const game = page("playclock", store);
    const events = [];
    for (const type of ["playclock:breakstart", "playclock:breakend"]) {
        game.document.addEventListener(type, () => events.push(type));
    }
    const click = p => p.document.dispatchEvent(new Event("click", { cancelable: true }));
    game.advance(1800000 - 500);
    assert.ok(click(game));
    assert.deepEqual(events, []);
    game.advance(500);
    assert.equal(game.window.PlayClock.status().breakRemainingMs, 600000);
    const home = page("playclock", store, "index");
    assert.equal(click(home), false);
    game.advance(599500);
    assert.equal(click(game), false);
    game.advance(500);
    assert.ok(click(game));
    assert.deepEqual(events, ["playclock:breakstart", "playclock:breakend"]);
    assert.equal(game.window.PlayClock.status().breaking, false);
});

function challenge(store, id) {
    const p = page("gate", store, id);
    let answer;
    const events = [];
    p.window.Gate.register("demo", {
        name: "测试题",
        create(api) {
            answer = api;
            return { el: element() };
        }
    });
    const gate = p.window.Gate.create({
        onLock: () => events.push("暂停"),
        onUnlock: () => events.push("恢复")
    });
    p.advance(0);
    return { ...p, gate, events, answer: () => answer };
}

test("门禁：计时跨刷新累积，满 5 分钟锁定，答错和跳题均不放行", () => {
    const store = storage();
    const a = challenge(store, "plane");
    a.gate.tick(60);
    assert.equal(a.gate.seconds, 2);
    a.gate.tick(1);
    a.window.dispatchEvent(new Event("pagehide"));
    const b = challenge(store, "plane");
    assert.equal(b.gate.seconds, 3);
    for (let i = 3; i < 299; i++) b.gate.tick(1);
    assert.equal(b.gate.locked, false);
    b.gate.tick(1);
    assert.deepEqual(b.events, ["暂停"]);
    b.answer().fail("再试试");
    b.gate.skipPuzzle();
    b.gate.tick(1);
    assert.equal(b.gate.seconds, 0);
    assert.equal(b.gate.locked, true);
    assert.equal(b.gate.passed, 0);
});

test("门禁：未答题刷新和换页仍锁定，答对只计一次且延时恢复", () => {
    const store = storage();
    challenge(store, "plane").gate.openNow();
    assert.equal(challenge(store, "plane").gate.locked, true);
    const other = challenge(store, "racing");
    assert.equal(other.gate.locked, true);
    other.answer().pass();
    other.answer().pass();
    other.advance(999);
    assert.equal(other.gate.locked, true);
    other.advance(1);
    assert.deepEqual(other.events, ["暂停", "恢复"]);
    assert.equal(challenge(store, "plane").gate.locked, false);
    assert.equal(challenge(store, "racing").gate.passed, 1);
});

test("门禁：其他已打开的页面保存普通进度不能清除待答题标记", () => {
    const store = storage();
    const background = challenge(store, "plane");
    challenge(store, "racing").gate.openNow();
    background.window.dispatchEvent(new Event("pagehide"));
    assert.equal(challenge(store, "sailing").gate.locked, true);
});

test("门禁：同游戏旧标签页保存时不能覆盖未完成的题目", () => {
    const store = storage();
    const old = challenge(store, "plane");
    challenge(store, "plane").gate.openNow();
    old.gate.tick(2);
    const fresh = challenge(store, "plane");
    assert.equal(fresh.gate.locked, true);
    fresh.answer().pass();
    fresh.advance(1000);
    assert.equal(challenge(store, "plane").gate.locked, false);
});

test("门禁：前一道题的延迟关闭不能清除刚打开的新题", () => {
    const store = storage();
    const a = challenge(store, "plane");
    a.gate.openNow();
    a.answer().pass();
    challenge(store, "racing").gate.openNow();
    a.advance(1000);
    assert.equal(challenge(store, "sailing").gate.locked, true);
});

test("计时：其他标签页的休息事件即时同步，重复通知不重复暂停", () => {
    const store = storage();
    const home = page("playclock", store, "index");
    const key = "shutu.playclock.v1";
    const sync = () => home.window.dispatchEvent(Object.assign(new Event("storage"), { key }));
    let starts = 0;
    home.document.addEventListener("playclock:breakstart", () => starts++);
    store.setItem(key, JSON.stringify({ breakUntil: new Date(2026, 0, 1, 12, 10).getTime() }));
    sync();
    sync();
    assert.equal(starts, 1);
    assert.equal(home.window.PlayClock.status().breaking, true);
    store.setItem(key, JSON.stringify({ breakUntil: 0, playedMs: 0 }));
    sync();
    assert.equal(home.window.PlayClock.status().breaking, false);
});

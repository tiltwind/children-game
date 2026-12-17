"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { setTimeout: delay } = require("node:timers/promises");
const withChrome = require("./chrome");

const games = {
    plane: { namespace: "Plane", clock: "time", result: "#overOv" },
    racing: { namespace: "Racing", clock: "time" },
    sailing: { namespace: "SAIL", clock: "elapsed", start: "#menuStart" },
    "planet-merge": { namespace: "PLANET", clock: "elapsed", start: '#levelGrid [data-level="0"]' },
    "zombie-defense": {
        namespace: "Defense", clock: "t", start: "#btnStart", pause: "#btnPause",
        resume: "#btnResume", overlay: "#pause.show", result: "#result.show", retry: "#btnRetry"
    }
};

// 以下函数在游戏页面内执行，读取实际模拟时间，不用界面动画或墙钟代替。
function snapshot({ namespace, clock, overlay = "#pauseOv", result = "#resultOv" }) {
    const state = window[namespace].State;
    const game = state.G || state;
    const visible = selector => {
        const node = document.querySelector(selector);
        return !!node && node.getClientRects().length > 0;
    };
    return {
        mode: game.mode || game.phase,
        time: game[clock],
        paused: visible(overlay),
        locked: document.body.classList.contains("gate-locked"),
        result: visible(result),
        gateSeconds: state.gate && state.gate.seconds,
        plays: window.GameLimit.status().plays
    };
}

// 用正式计时接口模拟已玩时长，最后一段必须由游戏循环推进才能锁定。
function approachGate(namespace) {
    const gate = window[namespace].State.gate;
    if (!(gate.seconds > 0 && gate.seconds < 299)) throw new Error("开局后门禁计时异常");
    const remaining = 299.6 - gate.seconds;
    for (let i = 0; i < remaining; i += 2) gate.tick(Math.min(2, remaining - i));
    if (gate.locked) throw new Error("未满五分钟已触发门禁");
}

// 构造临近胜负的局面，下一帧仍由正式碰撞、胜负判定与结算流程处理。
function nearFinish(id) {
    if (id === "plane") {
        const state = window.Plane.State;
        state.G.lives = 1;
        state.G.inv = 0;
        state.drones.push({ x: state.player.x, y: state.player.y, seed: 0, dead: false });
    } else if (id === "racing") {
        const game = window.Racing.State.G;
        game.travelled = game.totalPx - 1;
        game.nextSpawn = game.totalPx;
    } else if (id === "sailing") {
        const game = window.SAIL.State.G;
        game.ship.x = game.level.goal.x;
        game.ship.y = game.level.goal.y;
    } else if (id === "planet-merge") {
        for (const node of window.PLANET.State.world.nodes) node.owner = 0;
    } else if (id === "zombie-defense") {
        const game = window.Defense.State.G;
        game.qi = game.queue.length;
        game.zombies.length = 0;
    }
}

function buttonCenter(selector) {
    const button = document.querySelector(selector);
    if (!button || button.disabled) return null;
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    return button.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
}

async function exercise(page, id) {
    const game = games[id];
    const url = pathToFileURL(path.resolve(__dirname, "../..", id, id + ".html"));
    url.search = "?gate=poem";
    let stage = "加载";
    async function evaluate(fn, arg) {
        const { result, exceptionDetails } = await page("Runtime.evaluate", {
            expression: "(" + fn.toString() + ")(" + JSON.stringify(arg) + ")",
            returnByValue: true, awaitPromise: true
        });
        if (exceptionDetails) throw new Error(result.description || exceptionDetails.text);
        return result.value;
    }
    const read = () => evaluate(snapshot, game);
    async function wait(label, check) {
        const deadline = Date.now() + 15000;
        do {
            const value = await check();
            if (value) return value;
            await delay(50);
        } while (Date.now() < deadline);
        throw new Error("等待超时 " + label + "，当前状态 " + JSON.stringify(await read()));
    }
    async function click(selector) {
        const point = await wait(selector, () => evaluate(buttonCenter, selector));
        for (const type of ["mousePressed", "mouseReleased"]) {
            await page("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
        }
    }
    async function advancing(after) {
        return wait("对局时间增长", async () => {
            const s = await read();
            return ["playing", "play"].includes(s.mode) && !s.paused && !s.locked &&
                !s.result && s.time > after && s;
        });
    }
    async function frozen(flag) {
        const before = await read();
        assert.ok(before[flag], flag + " 遮罩未出现");
        await delay(300);
        const after = await read();
        assert.ok(after[flag], flag + " 遮罩意外消失");
        assert.equal(after.time, before.time, "遮罩期间游戏仍在推进");
        assert.equal(after.gateSeconds, before.gateSeconds, "遮罩期间门禁仍在计时");
        assert.equal(after.plays, 0, "对局未结束就计次");
        return after.time;
    }

    try {
        const navigation = await page("Page.navigate", { url: url.href });
        if (navigation.errorText) throw new Error(navigation.errorText);
        await wait("页面就绪", () => evaluate(href =>
            location.href === href && document.readyState === "complete", url.href));
        assert.equal((await read()).mode, "menu");
        stage = "开局";
        await click(game.start || "#startBtn");
        assert.equal((await advancing(0.25)).plays, 0);
        stage = "暂停";
        await click(game.pause || "#pauseBtn");
        const pausedAt = await frozen("paused");
        stage = "恢复";
        await click(game.resume || "#resumeBtn");
        await advancing(pausedAt + 0.2);

        stage = "门禁";
        // 钢铁防线的门禁实例封装在入口闭包内，走玩家可见的徽标入口。
        if (id === "zombie-defense") await click(".gate-badge");
        else await evaluate(approachGate, game.namespace);
        await wait("门禁锁定", async () => (await read()).locked);
        const lockedAt = await frozen("locked");
        if (id === "racing") {
            await click('.chpoem-opt[data-right="0"]');
            await wait("错题反馈", () => evaluate(() => !!document.querySelector(".chpoem-opt.is-wrong")));
            await frozen("locked");
        }
        await click('.chpoem-opt[data-right="1"]');
        await wait("答题通过", () => evaluate(() => !!document.querySelector(".gate-panel.is-passed")));
        const resumed = await advancing(lockedAt + 0.2);
        assert.equal(resumed.plays, 0);
        if (id !== "zombie-defense") assert.ok(resumed.gateSeconds < 2, "答对后门禁计时没有重置");

        stage = "结算";
        await evaluate(nearFinish, id);
        await wait("结算面板", async () => (await read()).result);
        assert.equal((await read()).plays, 1, "结算应只计一次");
        stage = "重开";
        await click(game.retry || "#retryBtn");
        const restarted = await advancing(0.1);
        assert.ok(restarted.time < resumed.time, "对局时间没有重置");
        assert.equal(restarted.plays, 1, "重开不应重复计次");
        console.log("通过 " + id + " · 开局、暂停、恢复、门禁、结算、重开");
    } catch (error) {
        throw new Error(id + " · " + stage + "失败", { cause: error });
    }
}

async function main() {
    const ids = process.argv.slice(2);
    if (!ids.length) ids.push(...Object.keys(games));
    for (const id of ids) assert.ok(Object.hasOwn(games, id), "未知游戏 " + id);
    await withChrome(async page => {
        for (const id of new Set(ids)) await exercise(page, id);
    });
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});

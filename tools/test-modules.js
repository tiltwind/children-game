"use strict";

// 按正式页面顺序加载各游戏模块，不启动主循环或创建真实音频设备。
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const games = {
    "zombie-defense": "Defense",
    racing: "Racing",
    plane: "Plane",
    sailing: "SAIL",
    "planet-merge": "PLANET"
};

for (const [id, namespace] of Object.entries(games)) {
    test(id + "：依赖顺序、模块接口和初始状态", () => {
        const read = file => fs.readFileSync(path.join(__dirname, "..", id, file), "utf8");
        const html = read(id + ".html").replace(/<!--[\s\S]*?-->/g, "");
        const files = Array.from(html.matchAll(/<script\b[^>]*\bsrc=["']([\w-]+\.js)["']/g), m => m[1]);
        const entry = id === "sailing" || id === "planet-merge" ? "game.js" : id + ".js";
        const order = ["config.js"];
        if (id !== "zombie-defense") order.push("util.js");
        assert.deepEqual(files, [...order, "state.js", "audio.js", "render.js", "input.js", entry]);
        const canvas = () => ({ getContext: () => ({ scale() {} }) });
        const window = { location: { search: "" } };
        const context = vm.createContext({
            window, location: window.location, performance,
            document: { getElementById: canvas, createElement: canvas }
        });
        for (const file of files) {
            const source = read(file);
            // 跨模块引用必须由前面的脚本提供。入口绑定事件并开局，只核对接口。
            for (const [, group, key] of source.matchAll(/\bapp\.(\w+)\.(\w+)/g)) {
                const app = window[namespace];
                assert.ok(app && app[group] && key in app[group], file + " 缺少 " + group + "." + key);
            }
            if (file === entry) assert.match(source, /app\.Input\.bindEvents\(/);
            else vm.runInContext(source, context, { filename: id + "/" + file });
        }
        const app = window[namespace];
        assert.ok(app.Config || app.TUNE);
        assert.ok(app.Audio);
        assert.equal(typeof app.Render.render, "function");
        assert.ok(app.Render.canvas);
        assert.equal(typeof app.Input.bindEvents, "function");
        const state = app.State.G || app.State;
        assert.equal(state.mode || state.phase, "menu");
    });
}

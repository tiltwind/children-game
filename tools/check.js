"use strict";

// 从任意目录执行。只读取源码、运行测试，不生成页面或修改存档。
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
process.chdir(root);
const read = file => fs.readFileSync(file, "utf8");
const scripts = [];

function scan(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (/^[._]/.test(entry.name)) continue;
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) scan(file);
        if (entry.isFile() && file.endsWith(".js")) {
            // 只编译，不在 Node 中执行游戏脚本。
            new vm.Script(read(file), { filename: file });
            scripts.push(file);
        }
    }
}

// 通过公开接口读取实际登记表。保持页面加载中，避免启动界面与定时器。
function registeredGames() {
    const window = { addEventListener() {} };
    const document = { readyState: "loading", addEventListener() {} };
    vm.runInNewContext(read("limit/limit.js"), { window, document }, { filename: "limit/limit.js" });
    return new Map(window.GameLimit.all().map(game => [game.id, game.name]));
}

// 仓库静态模板使用带引号的属性，忽略注释和属性顺序。
function attr(tag, name) {
    const match = tag.match(new RegExp("\\s" + name + "\\s*=\\s*([\"'])(.*?)\\1", "i"));
    return match ? match[2] : "";
}

function page(file, id) {
    const html = read(file).replace(/<!--[\s\S]*?-->/g, "");
    const refs = new Map();
    for (const [tag, type] of html.matchAll(/<(script|img|audio|link|a)\b[^>]*>/gi)) {
        const url = attr(tag, /^(link|a)$/i.test(type) ? "href" : "src");
        if (!url || /^(data:|#|https?:)/i.test(url)) continue;
        const target = path.join(path.dirname(file), url.split(/[?#]/)[0]);
        const stat = fs.statSync(target, { throwIfNoEntry: false });
        assert.ok(stat && stat.isFile(), file + " 缺少资源 " + url);
        if (!refs.has(target)) refs.set(target, []);
        refs.get(target).push(tag);
    }
    for (const name of ["limit", "playclock"]) {
        for (const ext of ["js", "css"]) {
            const key = path.join(name, name + "." + ext);
            const tags = refs.get(key) || [];
            assert.equal(tags.length, 1, file + " 应引用一次 " + key);
            const tag = tags[0];
            if (ext === "css") {
                assert.equal(attr(tag, "rel"), "stylesheet", file);
            } else {
                assert.match(tag, /^<script\b/i, file);
                if (name === "limit") assert.equal(attr(tag, "data-game"), id, file);
                else assert.equal(attr(tag, "data-count") === "off", id === "index", file);
            }
        }
    }
    const paths = Array.from(refs.keys(), key => key.split(path.sep).join("/"));
    const challenges = paths.filter(key => key.startsWith("gate/challenges/"));
    if (challenges.length || paths.includes("gate/gate.js")) {
        assert.ok(challenges.length, file + " 缺少门禁题型");
        const required = ["gate/gate.js", "gate/gate.css", "gate/challenges.css"];
        if (challenges.includes("gate/challenges/poem.js")) required.push("poem/poem-data.js");
        if (challenges.includes("gate/challenges/english.js")) required.push("english/english-data.js");
        if (challenges.includes("gate/challenges/twenty-four.js")) {
            required.push("twenty-four/js/core.js", "twenty-four/js/board.js", "twenty-four/css/board.css");
        }
        for (const key of required) assert.ok(paths.includes(key), file + " 缺少 " + key);
        assert.ok(paths.indexOf("gate/gate.js") < paths.indexOf(challenges[0]), file + " 门禁加载顺序错误");
    }
    return html;
}

function field(html, pattern, label) {
    const match = html.match(pattern);
    assert.ok(match, "首页缺少 " + label);
    return match[1].trim();
}

function checkIndex() {
    const games = registeredGames();
    const html = page("index.html", "index");
    const cards = Array.from(html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi), m => m[0])
        .filter(card => attr(card, "class").split(/\s+/).includes("card"));
    assert.ok(cards.length, "首页没有游戏卡片");
    for (const [i, card] of cards.entries()) {
        const id = attr(card, "data-game");
        assert.ok(games.has(id), "重复或未登记的游戏 " + id);
        const dir = id === "typing" ? "typing-game" : id;
        const file = dir + "/" + id + ".html";
        assert.equal(attr(card, "href"), file, id);
        assert.equal(attr(field(card, /(<img\b[^>]*>)/i, id), "src"), "covers/" + id + ".jpg", id);
        assert.equal(field(card, /class="card-name">([^<]+)/, id), games.get(id), id);
        assert.equal(field(card, /class="card-index">(\d+)/, id), String(i + 1).padStart(2, "0"), id);
        page(file, id);
        games.delete(id);
    }
    assert.equal(games.size, 0, "首页漏列 " + Array.from(games.keys()).join("、"));
    const rule = field(html, /class="limit-rule">([^<]+)/, "限次规则");
    const footer = field(html, /<footer\b[^>]*>([\s\S]*?)<\/footer>/, "页脚");
    for (const section of [rule, footer]) {
        assert.equal(Number(field(section, /(\d+) 个游戏/, "游戏总数")), cards.length, section);
    }
    console.log("首页与 " + cards.length + " 个游戏的入口、资源及共享模块登记一致");
}

const args = process.argv.slice(2);
assert.ok(args.every(arg => arg === "--browser"), "用法：node tools/check.js [--browser]");
scan(".");
console.log(scripts.length + " 个脚本语法通过");
checkIndex();
const tests = scripts.filter(file => /(?:^|[\\/])tools[\\/](validate-levels|test-[\w-]+)\.js$/.test(file));
if (args.includes("--browser")) tests.push("tools/browser/run.js");
for (const file of tests) {
    console.log("\n运行 " + file);
    const result = spawnSync(process.execPath, [file], { stdio: "inherit" });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status || 1);
}
console.log("\n全部通过，共 " + tests.length + " 个专项脚本");

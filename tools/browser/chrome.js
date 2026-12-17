"use strict";

// Chrome 通过子进程管道接收 DevTools 指令，不开放调试端口，也不连接用户浏览器。
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

function executable() {
    const candidates = process.env.CHROME_PATH ? [process.env.CHROME_PATH] : [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
        ...[process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean)
            .map(dir => path.join(dir, "Google/Chrome/Application/chrome.exe"))
    ];
    const file = candidates.find(name => fs.existsSync(name));
    if (!file) throw new Error("未找到 Chrome 或 Chromium，请设置 CHROME_PATH 指向浏览器可执行文件");
    return file;
}

async function withChrome(run) {
    const binary = executable();
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "shutu-chrome-"));
    const browser = spawn(binary, [
        "--headless", "--no-first-run", "--no-default-browser-check", "--disable-background-networking",
        "--remote-debugging-pipe", "--user-data-dir=" + profile, "about:blank"
    ], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
    const closed = new Promise(resolve => browser.once("close", resolve));
    const pending = new Map();
    let nextId = 0;
    let buffer = "";
    let failure;

    function abort(error) {
        failure = error;
        for (const request of pending.values()) request.reject(error);
        pending.clear();
    }
    browser.on("error", abort);
    browser.on("exit", code => abort(new Error("浏览器退出，状态码 " + code)));
    browser.stdio[3].on("error", abort);
    browser.stdio[4].setEncoding("utf8");
    browser.stdio[4].on("data", chunk => {
        const messages = (buffer + chunk).split("\0");
        buffer = messages.pop();
        for (const message of messages) {
            const { id, result, error, method, params } = JSON.parse(message);
            if (method === "Runtime.exceptionThrown") {
                const info = params.exceptionDetails;
                abort(new Error(info.exception ? info.exception.description : info.text));
            }
            const request = pending.get(id);
            if (!request) continue;
            if (error) request.reject(new Error(error.message));
            else request.resolve(result);
            pending.delete(id);
        }
    });

    async function send(method, params = {}, sessionId) {
        if (failure) throw failure;
        const id = ++nextId;
        const timer = setTimeout(() => abort(new Error(method + " 等待超时")), 30000);
        try {
            return await new Promise((resolve, reject) => {
                pending.set(id, { resolve, reject });
                browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
            });
        } finally {
            clearTimeout(timer);
        }
    }

    try {
        const { targetId } = await send("Target.createTarget", { url: "about:blank" });
        const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
        const page = (method, params) => send(method, params, sessionId);
        await page("Runtime.enable");
        await page("Emulation.setDeviceMetricsOverride", {
            width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
        });
        await run(page);
        if (failure) throw failure;
    } finally {
        if (!failure) await send("Browser.close").catch(() => browser.kill());
        else browser.kill();
        const force = setTimeout(() => browser.kill("SIGKILL"), 3000);
        await closed;
        clearTimeout(force);
        fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    }
}

module.exports = withChrome;

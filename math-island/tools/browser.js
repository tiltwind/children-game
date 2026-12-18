"use strict";
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
const {setTimeout:delay} = require("node:timers/promises");
const withChrome = require("../../tools/browser/chrome");

// 使用产品的按钮和滑块，不直接写游戏存档。每个学段使用独立临时浏览器。
function exercise(n) {
    const select = q=>document.querySelector(q);
    function press(q) {
        const el = select(q);
        if (!el || el.disabled) throw Error(q+" 不可用 "+document.body.innerText);
        el.click();
    }
    const action = name=>press('[data-action="'+name+'"]');
    const step = axis=>press('[data-move="'+axis+'+"]');
    const answers = [
        [[4,0],[7,0]],[[2,0],[3,0]],[[1,0],[4,0]],
        [[3,2],[4,3]],[[3,0],[3,0]],[[1,0],[2,0]],
        [[2,0],[3,0]],[[6,3],[9,6]],[[8,4],[5,15]]
    ];
    const initial = GameLimit.status().plays;
    press('[data-level="'+n+'"]');
    if (select(".work").scrollWidth>innerWidth) throw Error("画面过宽");
    for (const [x,y] of answers[n]) {
        if (n===6) {
            for (let j=0;j<x;j++) action("copy");
        } else if (n>6) {
            for (const axis of ["x","y"]) {
                const range = select('[data-axis="'+axis+'"]');
                range.value = axis==="x"?x:y;
                range.dispatchEvent(new Event("input",{bubbles:true}));
                range.dispatchEvent(new Event("change",{bubbles:true}));
            }
        } else {
            for (let j=0;j<x;j++) step("x");
            for (let j=0;j<y;j++) step("y");
        }
        action("test");
        action("next");
    }
    if (n%2===0) action("answer1");
    if (GameLimit.status().plays!==initial) throw Error("错误尝试扣次");
    action("answer0");
    const reward = select(".reward strong").textContent;
    if (!GameLimit.status().locked) {
        action("collection");
        action("ring"+n);
        press("#home");
    }
    return [reward,GameLimit.status().plays];
}

async function group(page,first) {
    async function run(expression) {
        const {result,exceptionDetails} = await page("Runtime.evaluate",{expression,returnByValue:true});
        if (exceptionDetails) throw Error(result.description);
        return result.value;
    }
    async function wait(expression) {
        for (let i=0;i<100;i++) {
            if (await run(expression)) return;
            await delay(60);
        }
        throw Error("等待超时 "+expression);
    }
    const url = pathToFileURL(__dirname+"/../math-island.html").href+"?gate=poem";
    await page("Emulation.setDeviceMetricsOverride",{width:390,height:844,mobile:true,deviceScaleFactor:1});
    await page("Page.navigate",{url});
    await wait("!!document.querySelector('.hero')");
    if (first===3) {
        await page("Emulation.setTouchEmulationEnabled",{enabled:true});
        await run(`document.querySelector('[data-level="3"]').click()`);
        const rect = await run("document.getElementById('board').getBoundingClientRect().toJSON()");
        const touch = (type,u,v)=>page("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[
            {x:rect.x+u*rect.width/640,y:rect.y+v*rect.height/420}
        ]});
        await touch("touchStart",245,168);
        await touch("touchMove",395,243);
        await touch("touchMove",470,318);
        await touch("touchEnd");
        await wait("document.getElementById('x').textContent==='4' && document.getElementById('y').textContent==='3'");
        await run(`document.querySelector('[data-action="undo"]').click()`);
        assert.equal(await run("document.getElementById('x').textContent"),"1");
        await page("Input.dispatchKeyEvent",{type:"keyDown",key:"ArrowRight"});
        assert.equal(await run("document.getElementById('x').textContent"),"2");
        await run(`document.querySelector('[data-action="undo"]').click();document.querySelector('#home').click()`);
    }
    if (first===0) {
        await run(`document.querySelector('[data-level="0"]').click();
            document.querySelector('[data-move="x+"]').click();
            document.querySelector('[data-action="test"]').click();
            document.querySelector('.gate-badge').click()`);
        await wait("document.getElementById('island').inert");
        await page("Page.reload");
        await wait("!!document.querySelector('.hero') && !!document.querySelector('.chpoem-opt') && document.getElementById('island').inert");
        await run(`document.querySelector('.chpoem-opt[data-right="1"]').click()`);
        await wait("!document.getElementById('island').inert");
        await run(`document.querySelector('[data-level="0"]').click()`);
        assert.equal(await run("document.getElementById('x').textContent"),"1");
        await run(`document.dispatchEvent(new CustomEvent("playclock:breakstart"));
            document.querySelector('[data-move="x+"]').click()`);
        assert.equal(await run("document.getElementById('x').textContent"),"1");
        await run(`document.dispatchEvent(new CustomEvent("playclock:breakend"));
            document.querySelector('[data-move="x-"]').click();
            document.querySelector('#home').click()`);
    }
    for (let i=0;i<(first===0?5:3);i++) {
        const n = first+i;
        assert.deepEqual(await run("("+exercise.toString()+")("+n+")"),[n%2===0?"★★☆":"★★★",i+1]);
        console.log("风铃岛通过第 "+(n+1)+" 关");
    }
    if (first===0) assert.equal(await run("GameLimit.status().locked"),true);
}
(async ()=>{
    for (const first of [0,3,6]) await withChrome(page=>group(page,first));
})().catch(error=>{ console.error(error); process.exitCode=1; });

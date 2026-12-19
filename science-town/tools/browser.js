"use strict";
const assert=require("node:assert/strict");
const {pathToFileURL}=require("node:url");
const {setTimeout:delay}=require("node:timers/promises");
const chrome=require("../../tools/browser/chrome");

// 各区使用临时浏览器，实验通过页面控件完成，盲袋只按实际观察选择。
function play(i,mode) {
    const find=q=>document.querySelector(q);
    const cmd=k=>find('[data-cmd="'+k+'"]');
    function click(k) {
        const el=cmd(k);
        if(!el || el.disabled) throw Error("无法操作 "+k+" "+document.body.innerText);
        el.click();
        if(document.documentElement.scrollWidth>innerWidth) throw Error("超宽 "+k);
    }
    const paths=[
        "scan0 scan1 scan2","scan0 scan1 scan2","scan0 scan1 scan2",
        "test off test","x3 test x2 test x4 test","x3 test",
        "test a2 test force3 test force2 test","test test test a2 test test test","test b2 test"
    ];
    const before=GameLimit.status().plays;
    click("go"+i);
    if(cmd("answer0")) click("answer0");
    paths[i].split(" ").forEach(click);
    if(i<2) {
        click("back");
        for(let j=0;j<3;j++) {
            const title=find(".work h2").textContent;
            const magnetic=title.includes("铁");
            if(mode===1 && j===0) {
                click(magnetic?"box0":"box1");
                const name=title.slice(1,title.indexOf("放进"));
                click("scan"+Town.items[i].indexOf(name));
                click("back");
            }
            click(magnetic?"box1":"box0");
        }
    }
    if(i===6 && find(".logs").innerText.includes("1 牛")) throw Error("减速数据混入匀速记录");
    click("next");
    const records=Array.from(document.querySelectorAll(".logs button"));
    const rows=[[records.findIndex(el=>el.innerText.includes("铁钉"))],[records.findIndex(el=>el.innerText.includes("铝片"))],[records.findIndex(el=>el.innerText.includes("↑"))],[1],[1,2],[0,2],[1],
        [records.findIndex(el=>el.innerText.includes("两箱"))],[1]];
    if(mode===1) {
        const bad=records.map((_,j)=>j).find(j=>!rows[i].includes(j));
        click("row"+bad);
        if(rows[i].length===2) click("row"+rows[i][0]);
        click("check");
        if(!cmd("check") || find(".talk").textContent.includes("不够合适")) throw Error("缺少针对性反馈");
        click("row"+bad);
        if(rows[i].length===2) click("row"+rows[i][0]);
    }
    rows[i].forEach(j=>click("row"+j));
    click("check");
    if(i===7 && !["0.9 牛","1.1 牛","1.9 牛","2.1 牛"].every(t=>find("#board").textContent.includes(t))) throw Error("图中遗漏实验读数");
    if(mode===1) click("answer2");
    click("answer1");
    if(mode===2) click("answer2");
    if(GameLimit.status().plays!==before) throw Error("提前计次");
    if(i===4) {click("place2");click("reveal");click("collect");}
    else click("answer1");
    return [find(".reward strong").textContent,GameLimit.status().plays];
}
async function group(page,start) {
    async function run(expression) {
        const {result,exceptionDetails}=await page("Runtime.evaluate",{expression,returnByValue:true});
        if(exceptionDetails) throw Error(result.description);
        return result.value;
    }
    async function wait(expr) {
        for(let j=0;j<100;j++) {
            if(await run(expr)) return;
            await delay(60);
        }
        throw Error(expr);
    }
    const url=pathToFileURL(__dirname+"/../science-town.html").href+"?gate=poem";
    await page("Emulation.setDeviceMetricsOverride",{width:390,height:844,mobile:true,deviceScaleFactor:1});
    await page("Page.navigate",{url});
    await wait("!!document.querySelector('.hero')");
    if(!start) {
        await run(`window.tap=k=>document.querySelector('[data-cmd="'+k+'"]').click();tap("go0");tap("answer1")`);
        await page("Emulation.setTouchEmulationEnabled",{enabled:true});
        const r=await run("document.querySelector('#board').getBoundingClientRect().toJSON()");
        for(const [type,x] of [["touchStart",.5],["touchMove",.2],["touchEnd",0]]) {
            await page("Input.dispatchTouchEvent",{type,touchPoints:x?[{x:r.x+x*r.width,y:r.y+r.height/2}]:[]});
        }
        await wait("document.querySelector('.logs').innerText.includes('铁钉')");
        await run('document.dispatchEvent(new CustomEvent("playclock:breakstart"));tap("scan1")');
        assert.equal(await run("document.querySelectorAll('.logs span').length"),1);
        await run('document.dispatchEvent(new CustomEvent("playclock:breakend"))');
        await page("Input.dispatchKeyEvent",{type:"keyDown",key:"ArrowRight"});
        assert.equal(await run("document.querySelectorAll('.logs span').length"),2);
        await run("document.querySelector('.gate-badge').click()");
        await wait("document.querySelector('#town').inert");
        await page("Page.reload");
        await wait("!window.tap && !!document.querySelector('.hero') && !!document.querySelector('.chpoem-opt') && document.querySelector('#town').inert");
        await run(`document.querySelector('.chpoem-opt[data-right="1"]').click()`);
        await wait("!document.querySelector('#town').inert");
        await run(`document.querySelector('[data-cmd="go0"]').click()`);
        assert.equal(await run("document.querySelectorAll('.logs span').length"),2);
        await run("document.querySelector('#home').click()");
    }
    if(start===3) {
        await page("Emulation.setTouchEmulationEnabled",{enabled:true});
        await run(`window.press=k=>document.querySelector('[data-cmd="'+k+'"]').click();press("go3");press("answer1")`);
        const r=await run("document.querySelector('#board').getBoundingClientRect().toJSON()");
        for(const [from,to,expect] of [[.8,.45,"影高"],[.45,.8,"没有影子"]]) {
            for(const [type,y] of [["touchStart",from],["touchMove",to],["touchEnd",0]]) {
                await page("Input.dispatchTouchEvent",{type,touchPoints:y?[{x:r.x+.48*r.width,y:r.y+y*r.height}]:[]});
            }
            await wait("document.querySelector('#board').textContent.includes('"+expect+"')");
        }
        await run("document.querySelector('#home').click()");
    }
    for(let j=0;j<(start?3:5);j++) {
        const i=start+j%3,mode=j>=3?j-2:0;
        const result=await run("("+play.toString()+")("+i+","+mode+")");
        assert.deepEqual(result,[["★★★","★☆☆","★★☆"][mode],j+1]);
        console.log("万物修理铺通过第 "+(i+1)+" 关 "+result[0]);
        if(j!==4) await run("document.querySelector('#home').click()");
    }
    if(!start) {
        assert.equal(await run("GameLimit.status().locked"),true);
        // 仅在临时配置中模拟其余游戏各完成一局，检查真实换轮后能否接续同一份科学手册。
        await run(`GameLimit.all().filter(g=>!g.plays).forEach(g=>GameLimit.count(g.id)); window.oldPage=true`);
        await page("Page.reload");
        await wait("!window.oldPage && !!document.querySelector('.hero')");
        assert.equal(await run("GameLimit.status().round"),2);
        for(let i=3;i<9;i++) {
            if(i===7) {
                await run(`GameLimit.all().filter(g=>!g.plays).forEach(g=>GameLimit.count(g.id)); window.oldPage=true`);
                await page("Page.reload");
                await wait("!window.oldPage && !!document.querySelector('.hero')");
            }
            const result=await run("("+play.toString()+")("+i+",1)");
            assert.equal(result[0],"★☆☆");
            await run("document.querySelector('#home').click()");
        }
        await run(`for(const k of [0,1,2]) document.querySelector('[data-cmd="festival'+k+'"]').click()`);
        assert.equal(await run('document.body.innerText.includes("影子节开演啦")'),true);
        assert.equal(await run("GameLimit.status().plays"),2);
        console.log("通过跨轮通关与影子节重演");
    }
    if(start===3) {
        // 只替换本页日历显示，验证隔天出现的不同站位任务，不改共享存档。
        await run(`Date.prototype.toDateString=()=>"明天";
            window.tap=k=>document.querySelector('[data-cmd="'+k+'"]').click();
            document.querySelector('#book').click();
            tap("review4");tap("place4");tap("reveal");tap("collect");document.querySelector('#book').click()`);
        assert.equal(await run('document.body.innerText.includes("回访成功")'),true);
        assert.equal(await run("GameLimit.status().plays"),3);
    }
}
(async()=>{
    for(const start of [0,3,6]) await chrome(page=>group(page,start));
})().catch(e=>{console.error(e);process.exitCode=1;});

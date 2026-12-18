(function (I) {
    "use strict";
    const {levels, zones, art, audio, plots, check} = I;
    const $ = id => document.getElementById(id);
    const key = "shutu.math-island.v1";
    const data = {stars:Array(9).fill(0), music:true, sound:true, drafts:{}, cards:{}};
    try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (saved && Array.isArray(saved.stars) && saved.stars.length === levels.length) Object.assign(data,saved);
    } catch (e) { /* 隐私模式下保留本页进度 */ }
    let id = -1, level, state, history, drag, message = "", gateLocked = false;
    let resting = PlayClock.status().breaking, last = performance.now(), writable = true;
    function save() {
        try { localStorage.setItem(key, JSON.stringify(data)); }
        catch (e) { writable = false; }
    }
    function freeze() {
        drag = null;
        last = performance.now();
        $("island").inert = gateLocked || resting;
        $("island").classList.toggle("frozen", gateLocked || resting);
    }
    const gate = Gate.create({
        everyMinutes:5, challenges:["quick-math","poem"], kicker:"局间门禁 · 风铃岛",
        onLock() { gateLocked = true; freeze(); },
        onUnlock() { gateLocked = false; freeze(); }
    });
    document.addEventListener("playclock:breakstart",()=>{ resting=true; freeze(); });
    document.addEventListener("playclock:breakend",()=>{ resting=false; freeze(); });
    document.addEventListener("visibilitychange",freeze);
    const blocked = () => gateLocked || resting || GameLimit.status().locked;
    const playing = () => id >= 0 && !document.hidden && !blocked();
    setInterval(()=>{
        const now = performance.now();
        if (playing()) gate.tick((now-last)/1000);
        last = now;
    },200);
    setInterval(()=>{ if (playing() && data.music) audio.beat(); },680);

    const sound = name => { if (data.sound) audio.play(name); };
    const stars = n => "★".repeat(n)+"☆".repeat(3-n);
    const button = (action,label,cls="") => `<button data-action="${action}" class="${cls}">${label}</button>`;
    const available = n => n%3===0 || data.stars[n-1]>0;
    function header() {
        $("score").textContent = "★ "+data.stars.reduce((a,b)=>a+b,0)+" / 27";
        $("music").textContent = "音乐 "+(data.music?"开":"关");
        $("sound").textContent = "音效 "+(data.sound?"开":"关");
    }
    function mount(html) {
        header();
        $("screen").innerHTML = html;
        window.scrollTo(0,0);
    }
    function map() {
        id = -1;
        drag = null;
        const cards = zones.map(([name,grade,topic],z)=>{
            const list = levels.slice(z*3,z*3+3).map((l,j)=>{
                const n = z*3+j, score = data.stars[n], open = available(n);
                return `<button data-level="${n}" ${open?"":"disabled"}>
                    <b>0${n+1}</b>${l.name}<small>${!open?"待解锁":data.drafts[n]?"继续":score?stars(score):"出发 ›"}</small></button>`;
            }).join("");
            return `<section class="zone">${art.banner(z)}<div><h2>${name}<small>${grade}</small></h2>
                <p>${topic}</p>${list}</div></section>`;
        }).join("");
        const won = data.stars.filter(Boolean).length;
        mount(`<section class="hero"><div><strong>数 学 大 冒 险　 ·　 ${won} / 9 关</strong>
            <h1>风铃岛</h1><p>${won===9?"九件宝物齐了，听听全岛的风铃！":"点亮小船，种满花田，让彩帆迎风出航。"}</p>
            ${button("collection","我的发现　"+won+" / 9","primary")}</div>${art.panorama(data.stars)}</section>
            <div class="zones">${cards}</div>
            <p class="rules">每区从第一关出发，过关解锁下一关。每轮最多完成 5 关，全合集都玩过进入下一轮。<br>
            累计玩 5 分钟答题，玩 30 分钟歇 10 分钟。${writable?"":"浏览器无法保存，退出后进度会丢失。"}</p>`);
    }
    function collection() {
        id = -1;
        mount(`<div class="title"><h2>我的发现</h2>${button("map","返回地图")}</div>
            <p>点收集到的宝物奏响风铃。修好场景得一星，第二步不用提示、一次讲对各加一星。</p>
            <div class="album">${levels.map((l,n)=>`<section class="${data.stars[n]?"":"empty"}">
            ${data.stars[n]?button("ring"+n,art.badge(n)+"敲一敲","chime"):art.badge(n)}<h3>${l.prize}　${stars(data.stars[n])}</h3>
            <p>完成「${l.name}」收集</p></section>`).join("")}</div>`);
        document.querySelectorAll(".album p").forEach((p,n)=>{
            if (data.cards[n]) p.textContent = data.cards[n];
        });
        if (data.sound && data.stars.every(Boolean)) [0,2,4,7,6,5,3,1,4,8].forEach((n,i)=>audio.chime(n,i*0.18));
    }

    function begin(n) {
        if (!levels[n] || !available(n)) return;
        id = n;
        level = levels[n];
        last = performance.now();
        state = data.drafts[n] || {phase:0, independent:true, explained:true};
        if (!data.drafts[n]) setup();
        show();
    }
    function setup() {
        const phase = state.phase;
        if (phase===2) {
            state.order = [0,1,2];
            for (let i=2;i>0;i--) {
                const j = Math.floor(Math.random()*(i+1));
                [state.order[i],state.order[j]] = [state.order[j],state.order[i]];
            }
        } else {
            const type = level.kind;
            const grid = plots(type,level.tasks[phase]);
            const initial = grid[0] || (type==="tile"?[1,1]:[0,0]);
            Object.assign(state,{x:initial[0],y:initial[1],index:0});
        }
        Object.assign(state,{solved:false,tried:false,attempts:0,hinted:false,records:[]});
        store();
    }
    function store() {
        data.drafts[id] = state;
        save();
    }
    function current() {
        const {x,y,phase,index} = state;
        const task = level.tasks[Math.min(phase,1)];
        const kind = level.kind;
        return {kind,x,y,index,task,phase,grid:plots(kind,task),route:kind==="voyage" && phase>0};
    }
    function goal() {
        const {kind,task:[a,b,c,d],route,phase} = current();
        if (phase===2) return level.question;
        if (route) return "海图上 2 格是 6 千米。往前走 5 格，要航行多少千米？";
        switch (kind) {
            case "light": return `船上已有 ${a} 盏，点亮空位，凑满 10 盏。`;
            case "split": case "nest": return `左边已有 ${a} ${kind==="nest"?"只":"盏"}，又来 ${b} ${kind==="nest"?"只":"盏"}。`+level.intro;
            case "tile": return `铺一块 ${a} 米 × ${b} 米的花田，每格种一株。`;
            case "fence": return `用完 ${a} 米围栏，种下 ${b} 株花。每格一株。`;
            case "save": return `保留 ${a} 株花，只用 ${b} 米或更短的围栏。`;
            case "copy": return `每份 ${a} 蓝 ${b} 黄。照样布调 ${c} 份。`;
            case "mix": return `蓝和黄按 ${a}∶${b} 调色，一共要 ${c} 杯。`;
            case "voyage": return `库存 ${c} 蓝 ${d} 黄。每份 ${a} 蓝 ${b} 黄，尽量多做整份。`;
        }
    }
    function instruction() {
        const {kind,route,phase} = current();
        if (phase===2) return "看看刚才的作品，选一张发现卡。";
        if (route) return "把船开到目标格，再选航程。";
        if (kind==="light") return "点船上的空位，或用下方按钮加灯。";
        if (kind==="split" || kind==="nest") return "拖动下方白线，把队伍分成两边。";
        if (kind==="tile") return "拖动花毯右下角，铺满虚线框。";
        if (kind==="fence" || kind==="save") return "左右滑动花田换形状，比较两种排法。";
        return level.intro;
    }
    function hint() {
        if (current().route) return "先看一格代表多少千米，再把它重复五次。";
        return level.hint;
    }
    function row(label,value,axis) {
        const {route, task, kind} = current();
        const max = route?(axis==="x"?5:30):kind==="voyage"?task[axis==="x"?2:3]:
            kind==="copy"?(task[0]+task[1])*task[2]:task[2];
        const slide = id<6?"":`<input type="range" data-axis="${axis}" min="0" max="${max}" value="${value}" aria-label="${label}">`;
        return `<div class="stepper"><b>${label}</b><button data-move="${axis}-" aria-label="减少${label}">−</button>
            <output id="${axis}">${value}</output><button data-move="${axis}+" aria-label="增加${label}">＋</button></div>${slide}`;
    }
    function controls() {
        const {kind,x,y,grid,route,phase} = current();
        if (state.solved) return button("next",phase?"讲讲发现 ›":"换个条件 ›","primary");
        if (phase===2) return state.order.map(i=>button("answer"+i,level.answers[i],"choice")).join("");
        let rows;
        if (id<3) rows = row(kind==="light"?"加灯":"分给左边",x,"x");
        else if (grid.length) rows = row("换个排法",state.index+1,"x");
        else if (kind==="tile") rows = row("每行格数",x,"x")+row("行数",y,"y");
        else if (route) rows = row("前进格数",x,"x")+row("航程 (千米)",y,"y");
        else rows = row("蓝色杯数",x,"x")+row("黄色杯数",y,"y");
        return rows+`<div class="tools">${kind==="copy"?button("copy","倒一份"):""}${button("undo","撤销")}${button("hint","看提示")}</div>`+
            button("test",["开船","试着开船","送鸟回家","试种","试种","搭蜂房","染帆","染帆",route?"出航":"装货"][id],"primary");
    }
    function show() {
        history = [];
        drag = null;
        message = state.solved?discovery():state.hinted?hint():"";
        mount(`<div class="title"><h2>0${id+1}　${level.name}</h2><strong>
            ${["动动手","换条件","讲发现"][state.phase]}　${state.phase+1} / 3</strong></div>
            <div class="work"><section class="scene"><div id="board" aria-hidden="true"></div>
            <div id="caption"></div><div id="records"></div></section>
            <section class="panel"><h3>${goal()}</h3><div id="controls">${controls()}</div>
            <div id="feedback" role="status"></div></section></div>
            <p class="rules">方向键调整数量，回车试一试。点岛屿地图自动保留这一步。</p>`);
        draw();
    }
    function draw() {
        const {x,y,grid,phase} = current();
        $("board").innerHTML = art.scene(level,phase,x,y,state.solved || (level.kind==="fence" && state.tried) || phase===2);
        $("board").classList.toggle("direct",!state.solved && phase<2 && id<6);
        $("caption").textContent = state.solved?"成功啦！看看刚才的变化。":instruction();
        $("records").textContent = state.records.slice(-3).join("　·　");
        $("feedback").textContent = message || (phase===2?"想一想，是哪条规律帮了你？":"放心试，随时可以撤销。");
        if ($("x")) $("x").textContent = grid.length?state.index+1:x;
        if ($("y")) $("y").textContent = y;
        document.querySelectorAll("#controls input").forEach(el=>{ el.value = state[el.dataset.axis]; });
        const undo = document.querySelector('[data-action="undo"]');
        if (undo) undo.disabled = !history.length;
    }
    function discovery() {
        const {kind,task:[a,b,c,d],x,y,route} = current();
        if (id<3) return kind==="light"?`${a} ＋ ${x} ＝ 10，两排五个正好。`:
            `${b} 拆成 ${x} 和 ${b-x}，${a} ＋ ${b} ＝ 10 ＋ ${b-x} ＝ ${a+b}。`;
        if (kind==="tile") return `每行 ${x} 格，${y} 行就是 ${x} × ${y} ＝ ${x*y} 平方米。`;
        if (kind==="fence") return `围栏仍是 ${a} 米，${x} × ${y} 能种 ${x*y} 株！`;
        if (kind==="save") return `仍是 ${x*y} 格，沿边走 2 × (${x} ＋ ${y}) ＝ ${2*(x+y)} 米，省下 2 米！`;
        if (route) return "每格 6 ÷ 2 ＝ 3 千米，5 格就是 15 千米！";
        if (d) return `能做 ${x/a} 份，还剩 ${d-y} 杯黄，缺蓝色做不出下一份。`;
        return `每种都乘 ${x/a}，${a}∶${b} 变成 ${x}∶${y}，颜色不变。`;
    }
    function reason() {
        const {x,y,task:[a,b,c,d],kind,route} = current();
        if (id<3) return a+x>10?`左边多了 ${a+x-10} 个，往右送回一点。`:`还差 ${10-a-x} 个，看看左边的空位。`;
        if (kind==="tile") return x<a?"一行还没铺满，看看右边。":"每行够了，再往下铺几行。";
        if (kind==="fence") return `${x} × ${y} 只有 ${x*y} 格，还差 ${b-x*y} 格。`;
        if (kind==="save") return `花都在，但围栏多用了 ${2*(x+y)-b} 米。`;
        if (route) return x!==c?"看航线，先走到第 5 格。":`每格 3 千米，这个航程太${y<15?"短":"长"}啦。`;
        if (x*b!==y*a) return x*b>y*a?"蓝色占得太多，看看样布中每份有几杯黄。":"黄色占得太多，看看样布中每份有几杯蓝。";
        if (d) return "还能再配一份！看看两种库存。";
        return `比例还要配合总量，目标是 ${kind==="copy"?(a+b)*c:c} 杯。`;
    }

    function change(x,y,index,remember=true) {
        const {kind,task:[a,b,c,d],grid,route} = current();
        if (grid.length) {
            if (!grid[index]) return;
            [x,y] = grid[index];
        }
        const min = kind==="tile"?1:0;
        const cap = kind==="copy"?(a+b)*c:c;
        const max = id<3?[b,0]:kind==="tile"?[a,b]:route?[5,30]:d?[c,d]:[cap,cap];
        if (!grid.length && (x<min || y<min || x>max[0] || y>max[1])) {
            message = "到边界啦，换个方向试试。";
            draw();
            return;
        }
        if (x===state.x && y===state.y) return;
        if (remember) history.push([state.x,state.y,state.index]);
        Object.assign(state,{x,y,index,tried:false});
        message = "";
        sound("move");
        store();
        draw();
    }
    function move(axis,dir) {
        const {x,y,index,grid} = current();
        if (grid.length && axis==="y") return;
        change(x+(axis==="x"?dir:0), y+(axis==="y"?dir:0),grid.length?index+dir:index);
    }
    function test() {
        const {kind,task,x,y,phase} = current();
        state.tried = true;
        if (id>=3 && id<6) {
            const record = kind==="save"?`${x}×${y} 用${2*(x+y)}米`:`${x}×${y} 有${x*y}格`;
            if (!state.records.includes(record)) state.records.push(record);
        }
        if (check(kind,task,x,y)) {
            state.solved = true;
            message = discovery();
            sound("good");
            $("controls").innerHTML = controls();
            $("controls").firstChild.focus({preventScroll:true});
        } else {
            state.attempts++;
            message = reason();
            if (state.attempts>=2) { message += " "+hint(); state.hinted=true; }
            if (state.attempts>=2 && phase===1) state.independent=false;
            sound("try");
        }
        store();
        draw();
    }
    function finish() {
        const n = id;
        id = -1;
        const rating = 1+Number(state.independent)+Number(state.explained);
        data.stars[n] = Math.max(data.stars[n],rating);
        data.cards[n] = discovery()+" "+level.question+" "+level.answers[0]+"。";
        delete data.drafts[n];
        save();
        const next = n+1;
        sound("win");
        mount(`<section class="reward">${Array.from({length:24},(_,i)=>`<i style="left:${i*37%100}%;animation-delay:${i%7*0.1}s"></i>`).join("")}
            ${art.badge(n)}<strong>${stars(rating)}</strong><h2>${level.prize} 来到风铃岛！</h2>
            <p>${data.cards[n]}</p><p>修好啦！${state.independent?"　★ 独立变通":"　再试不看提示"}${state.explained?"　★ 一次讲对":"　再试一次讲对"}</p>
            ${button("collection","发现册")}${next<9?button("map","回岛看看"):""}
            ${next<9?button("start"+next,"下一关 ›","primary"):button("map","返回地图","primary")}</section>`);
        GameLimit.count("math-island");
    }
    function action(cmd) {
        if (cmd==="map") return map();
        if (cmd==="collection") return collection();
        if (cmd.startsWith("ring")) {
            if (data.sound) audio.chime(Number(cmd.slice(4)));
            return;
        }
        if (cmd.startsWith("start")) return begin(Number(cmd.slice(5)));
        if (id<0) return;
        if (cmd==="next" && state.solved) {
            state.phase++;
            setup();
            show();
            return;
        }
        if (state.solved) return;
        if (state.phase===2) {
            if (!cmd.startsWith("answer")) return;
            const i = Number(cmd.slice(6));
            if (i===0) return finish();
            state.explained = false;
            message = level.why[i];
            sound("try");
            store();
            draw();
            return;
        }
        if (cmd==="test") test();
        if (cmd==="undo" && history.length) change(...history.pop(),false);
        if (cmd==="hint") {
            if (state.phase===1) state.independent=false;
            state.hinted=true;
            message=hint();
            store();
            draw();
        }
        if (cmd==="copy") {
            const {x,y,task:[a,b]} = current();
            change(x+a,y+b,0);
        }
    }
    $("island").addEventListener("click",e=>{
        const btn = e.target.closest("button");
        if (!btn || blocked()) return;
        audio.start();
        const {action:cmd,level:n,move:step} = btn.dataset;
        if (btn.id==="home") map();
        if (btn.id==="sound" || btn.id==="music") {
            data[btn.id]=!data[btn.id];
            if (btn.id==="sound") sound("move");
            save();
            header();
        }
        if (n!==undefined) begin(Number(n));
        if (cmd) action(cmd);
        if (step) move(step[0],step[1]==="+"?1:-1);
    });
    document.addEventListener("keydown",e=>{
        if (!playing() || e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key==="Escape") return map();
        if (state.solved || state.phase===2) return;
        const dir = {ArrowLeft:["x",-1],ArrowRight:["x",1],ArrowUp:["y",1],ArrowDown:["y",-1]}[e.key];
        if (e.target.type==="range") return;
        if (dir) {
            e.preventDefault();
            audio.start();
            move(...dir);
        } else if (e.key==="Enter" && !e.target.closest("button,a")) test();
    });
    let sliding = false;
    $("screen").addEventListener("input",e=>{
        if (!playing() || e.target.type!=="range" || state.solved || state.phase===2) return;
        const xAxis = e.target.dataset.axis==="x";
        const value = Number(e.target.value);
        audio.start();
        change(xAxis?value:state.x,xAxis?state.y:value,0,!sliding);
        sliding = true;
    });
    $("screen").addEventListener("change",()=>{sliding=false;});
    function point(e) {
        if (!drag || drag.pointer!==e.pointerId || !playing() || state.solved || state.phase===2) return;
        const r = $("board").getBoundingClientRect();
        const u = (e.clientX-r.left)*640/r.width, v=(e.clientY-r.top)*420/r.height;
        const {x,y,index,grid,task:[a,b],kind} = current();
        const clamp = (n,min,max)=>Math.max(min,Math.min(n,max));
        const old = history.length;
        if (kind==="light") {
            if (e.type==="pointerdown") change(x+1,0,index);
        } else if (id<3) {
            change(clamp(Math.round((u-88)*b/464),0,b),0,index,!drag.changed);
        } else if (kind==="tile") {
            const k = Math.min(75,510/a,274/b);
            change(clamp(Math.round((u-320)/k+a/2),1,a),clamp(Math.round((v-205)/k+b/2),1,b),index,!drag.changed);
        } else {
            change(x,y,clamp(drag.index+Math.round((e.clientX-drag.start)/(r.width/5)),0,grid.length-1),!drag.changed);
        }
        if (history.length!==old) drag.changed=true;
    }
    $("screen").addEventListener("pointerdown",e=>{
        if (!e.target.closest("#board.direct") || !playing() || drag || e.button!==0) return;
        audio.start();
        $("board").setPointerCapture(e.pointerId);
        drag={pointer:e.pointerId,start:e.clientX,index:state.index};
        point(e);
    });
    $("screen").addEventListener("pointermove",point);
    $("screen").addEventListener("lostpointercapture",()=>{drag=null;});
    map();
})(window.Island);

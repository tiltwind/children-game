(function (T) {
    "use strict";
    const {levels,zones,items,audio}=T, $=id=>document.getElementById(id);
    const key="shutu.science-town.v1", day=()=>new Date().toDateString();
    const data={v:1,stars:Array(9).fill(0),drafts:{},notes:{},music:true,sound:true};
    let writable=true;
    try {
        const old=JSON.parse(localStorage.getItem(key));
        if(old && old.v===1 && old.stars.length===9) Object.assign(data,old);
    } catch(e) { /* 旧记录损坏时仍可进入游戏 */ }
    function save() {
        try { localStorage.setItem(key,JSON.stringify(data)); }
        catch(e) { writable=false; }
    }
    let n=-1,s,level,drag,review=false,message="",locked=false,rest=PlayClock.status().breaking,last=performance.now();
    const blocked=()=>locked || rest || GameLimit.status().locked;
    function silence() {
        if(window.speechSynthesis) window.speechSynthesis.cancel();
    }
    function readAloud() {
        const voice=window.speechSynthesis.getVoices().find(v=>v.localService && /^zh/i.test(v.lang));
        if(!voice) {
            $("listen").textContent="暂无本地中文语音";
            return;
        }
        const words=Array.from(document.querySelectorAll(".work h2,.talk,.choice,.controls button,.logs")).map(el=>el.innerText).join("。");
        const line=new SpeechSynthesisUtterance(words);
        line.voice=voice; line.lang=voice.lang; line.rate=0.85;
        window.speechSynthesis.speak(line);
    }
    function freeze() {
        silence();
        drag=null;
        last=performance.now();
        $("town").inert=locked || rest;
        $("town").classList.toggle("frozen",locked || rest || document.hidden);
    }
    const gate=Gate.create({
        everyMinutes:5,challenges:["quick-math","poem"],kicker:"局间门禁 · 万物修理铺",
        onLock(){locked=true;freeze();},onUnlock(){locked=false;freeze();}
    });
    document.addEventListener("playclock:breakstart",()=>{rest=true;freeze();});
    document.addEventListener("playclock:breakend",()=>{rest=false;freeze();});
    document.addEventListener("visibilitychange",freeze);
    const active=()=>n>=0 && !document.hidden && !blocked();
    setInterval(()=>{
        const now=performance.now();
        if(active()) gate.tick((now-last)/1000);
        last=now;
    },200);
    setInterval(()=>{if(active() && data.music) audio.beat();},740);
    const sound=k=>{if(data.sound) audio.play(k);};
    const stars=k=>"★".repeat(k)+"☆".repeat(3-k);
    const random=k=>Math.floor(Math.random()*k);
    const button=(cmd,text,cls="",disable=false)=>`<button data-cmd="${cmd}" class="${cls}" ${disable?"disabled":""}>${text}</button>`;
    const art=z=>`<div class="illustration z${z}"></div>`;
    const open=i=>i%3===0 || data.stars[i-1]>0;
    const due=i=>data.notes[i] && !data.notes[i].stamp && data.notes[i].date!==day();
    function header() {
        $("score").textContent="★ "+data.stars.reduce((a,b)=>a+b,0)+" / 27";
        for(const k of ["music","sound"]) $(k).textContent=(k==="music"?"音乐":"音效")+(data[k]?"开":"关");
    }
    function mount(html,reset=true) {
        header();
        const focus=document.activeElement.dataset.cmd;
        $("screen").innerHTML=html;
        if(reset) window.scrollTo(0,0);
        else if(focus) {
            const el=document.querySelector('[data-cmd="'+focus+'"]');
            if(el) el.focus({preventScroll:true});
        }
    }
    function home() {
        silence();
        n=-1; drag=null; review=false;
        const count=data.stars.filter(Boolean).length, revisit=levels.findIndex((_,i)=>due(i));
        mount(`<div class="hero"><div><b>✦　小小科学家　 /　${count} 关已修好</b><h1>万物修理铺</h1>
            <p>${count===9?"九件委托都完成啦！带上你修好的道具开演吧。":"小镇要办影子节啦！挑一张委托，帮小熊猫修好道具。"}</p>
            ${count===9?button("festival0","影子节开演　✦","primary"):""} ${revisit>=0?button("review"+revisit,"隔天再试 · "+levels[revisit].name,"primary"):button("book","翻开实验手册　→","primary")}</div></div>
            <div class="grid">${zones.map(([zone,grade],z)=>`<section>${art(z)}
            <h2>${zone}<small>${grade}</small></h2>
            ${levels.slice(z*3,z*3+3).map((l,j)=>{
                const i=z*3+j;
                return button("go"+i,`<b>0${i+1}</b>${l.name}<span>${!open(i)?"待解锁":data.drafts[i]?"继续 ›":data.stars[i]?stars(data.stars[i]):"出发 ›"}</span>`,"level",!open(i));
            }).join("")}</section>`).join("")}</div>
            <footer>每区从第一关开始，修好就能解锁下一关。每轮最多完成 5 关，全合集都玩过后进入下一轮。<br>累计玩 5 分钟答题，玩 30 分钟歇 10 分钟。${writable?"":"浏览器无法保存，退出后进度会丢失。"}</footer>`);
    }
    function book() {
        n=-1; review=false;
        mount(`<h1>实验手册</h1><p>修好得一星，独立选证据、讲原理得二星，再一次用对新情境得三星。隔天回来可以盖回访章。</p>
        <div class="grid">${levels.map((l,i)=>{
            const r=data.notes[i];
            return `<section>${art(Math.floor(i/3))}<h3>0${i+1}　${l.name}</h3>${r?
                `<b>${stars(data.stars[i])}　${r.stamp?"✓ 回访成功":""}</b>
                <p>上次猜想 · ${r.guess?l.guess[r.guess]:"还拿不准"}</p>
                <p>我的证据 · ${r.evidence.join("，")}</p>
                <details><summary>查看全部记录</summary><div class="logs">${r.logs.map(v=>"<span>"+v.text+"</span>").join("")}</div></details>
                <p>${l.fact}</p><small>${r.help?"用过提示　":""}${r.score<2?"再练选证据和解释":r.score<3?"换情境再试试":"能独立应用"}</small>
                ${due(i)?button("review"+i,"隔天再试","primary"):""}`:"<p>完成委托后，证据会留在这里。</p>"}</section>`;
        }).join("")}</div>`);
    }
    // 集齐委托后按孩子留下的证据重演，不另开一局。
    function festival(step) {
        if(!data.stars.every(Boolean)) return;
        const i=[2,8,4][step],r=data.notes[i],records=r.logs.filter(v=>r.evidence.includes(v.text));
        const show={logs:r.logs,iron:records[0].i,x:records[0].i,deliver:true};
        if(i===8) Object.assign(show,{a:records[0].force,b:2/records[0].distance,ran:true});
        if(i===4) Object.assign(show,records.find(v=>v.x===4));
        const line=["吊车找到了铁钉，舞台搭好了！","送票车稳稳停在门口，观众入场啦！","耳朵刚好装进框，影子节开演啦！"];
        sound("win");
        mount(`<section class="reward"><h2>影子节　✦　${step+1} / 3</h2>
            <div id="board">${T.art(i,show)}</div><p>${line[step]}</p>
            ${step<2?button("festival"+(step+1),step?"开灯演出":"出发送票","primary"):button("home","谢幕　★","primary")}</section>`);
    }
    function photo(x,size,off=false) {
        return {x,size,off,text:off?"移开 · 无影":(size===2?"大偶":"小偶")+"距灯 "+x+" 格 · 影高 "+Number(T.height(size,x).toFixed(1))+" 格"};
    }
    function begin(i,again=false) {
        if(!levels[i] || !open(i) || (again && !due(i))) return;
        n=i; level=levels[n]; review=again; message="";
        const previous=data.notes[n];
        s=(!again && data.drafts[n]) || {
            phase:again?4:0,iron:n===2?random(3):0,x:n<3?1:3,off:n===3,size:2,a:1,b:1,ran:false,
            logs:n===5?[photo(2,2),photo(4,1)]:[],chosen:[],miss:0,help:false,proof:true,transfer:true,
            variant:previous?1-previous.variant:0,seed:random(6)
        };
        // 旧草稿可直接续玩。盲袋里另外两件的顺序独立于铁钉的位置。
        if(!s.sorted) {
            s.sorted=[];
            s.order=[0,1,2];
            for(let i=2;i>0;i--) {
                const j=random(i+1);
                [s.order[i],s.order[j]]=[s.order[j],s.order[i]];
            }
            const rest=random(2)?[1,2]:[2,1];
            s.contents=[0,1,2].map(i=>i===s.iron?0:rest.pop());
            s.force=1;
        }
        if(!again) data.drafts[n]=s;
        else {
            if(previous.reviewing) s.transfer=false;
            previous.reviewing=true;
        }
        save(); draw(true);
    }
    function ready() {
        if(n<2) return s.sorted.length===3;
        if(n===2) return s.logs.length===3;
        if(n===3) return s.logs.length===2;
        if(n===4) return [2,4].every(x=>s.logs.some(r=>r.x===x));
        if(n===5) return s.logs.length>2;
        if(n===6) return s.logs.length===2;
        if(n===7) return s.logs.length===6;
        return s.logs.some(r=>r.force===1 && r.distance===2) && s.logs.some(T.pass);
    }
    function valid(rows) {
        if(n===1) return rows[0].i===1;
        if(n<3) return rows[0].i===s.iron;
        if(n===3) return !rows[0].off;
        if(n===4) return rows.every(r=>r.x!==3);
        if(n===5) return rows[0].size===rows[1].size && rows[0].x!==rows[1].x;
        if(n===6) return rows[0].a===2;
        if(n===7) return !!rows[0].extra;
        return T.pass(rows[0]);
    }
    const road=k=>k===1?"甲":"乙";
    function controls() {
        const pick=(key,k,t)=>button(key+k,t,s[key]===k?"selected":"");
        const roads=k=>pick(k,1,"甲路")+pick(k,2,"乙路");
        let html="";
        if(s.replayed) return button("back","回去分箱","primary");
        if(s.sorting) return ready()?"":button("box1","↑ 磁力箱")+button("box0","— 普通箱");
        if(n<3) html=items[n].map((v,i)=>button("scan"+i,"试"+v,s.logs.some(r=>r.i===i)?"selected":"")).join("");
        if(n===3) html=button("off",s.off?"放进光束":"移开纸偶")+button("test","拍照","primary");
        if(n===4 || n===5) html=(n===5?button("size",s.size===2?"换小偶":"换大偶"):"")+
            [2,3,4].map(x=>pick("x",x,x+" 格")).join("")+button("test","拍照","primary");
        if(n===6) html=pick("a",1,"起步")+pick("a",2,"滑动")+
            (s.a===2?'<div class="force">拉力 '+[1,2,3].map(v=>pick("force",v,v+" 牛")).join("")+'</div>':"")+
            button("test",s.a===1?"记录峰值":"试拉并记录","primary");
        if(n===7) html=roads("a")+button("test","匀速拉一次","primary");
        if(n===8) html='<div class="paving"><div>拉动 '+roads("a")+'</div><div>停车 '+roads("b")+'</div></div>'+button("test","试车","primary");
        if(n<2 && s.logs.length===3) html+=button("back","开始分箱","primary");
        return html;
    }
    function question() {
        const q=s.phase===0?level.guess:s.phase===3?level.why:level.quiz[s.variant];
        if(n===4 && s.phase===4) {
            if(s.done) return button("collect","收下星星　★","primary");
            const distances=s.variant?[2,3,4]:[2,4,6];
            return `<h2>${q[0]}</h2><div class="controls">${distances.map(x=>button("place"+x,x+" 格",s.place===x?"selected":"")).join("")}
                ${button("reveal","拉开幕布","primary",!s.place)}</div>`;
        }
        const order=q.slice(1).map((_,i)=>i+1);
        if(s.phase===0) order.push(0);
        const k=(s.seed+s.phase)%order.length;
        return `<h2>${q[0]}</h2>`+order.slice(k).concat(order.slice(0,k)).map(i=>
            button("answer"+i,i?q[i]:"还拿不准","choice")).join("");
    }
    function draw(reset=false) {
        const p=s.phase,lab=p===1,evidence=p===2,steps=["先猜猜","动手试","找证据","讲发现","换场景"];
        const sorting=lab && s.sorting;
        const task=lab && s.replayed?"看清它动没动，再回去分箱。":lab && s.retest!==undefined?"再试"+items[n][s.retest]+"，看它有没有跳起来。":sorting?(ready()?"三件都送对啦！找出你分箱的证据。":"把"+items[n][s.order[s.sorted.length]]+"放进哪一箱？能吸起的进磁力箱。"):level.task;
        const records=s.logs.map((r,i)=>{
            const text=(n>=3 && n<6?T.snapshot(r):"")+r.text;
            return evidence?button("row"+i,text,s.chosen.includes(i)?"selected":""):`<span>${text}</span>`;
        }).join("");
        const preview=Object.assign({},s);
        preview.sorting=sorting;
        if((evidence || p===3) && s.chosen.length) {
            const r=s.logs[s.chosen[s.chosen.length-1]];
            if(n<3) {preview.x=r.i;preview.deliver=p===3 && n===2;}
            else if(n===8) Object.assign(preview,{a:r.force,b:2/r.distance,ran:true});
            else if(n===7) Object.assign(preview,{a:r.a,ran:true,extra:r.extra,reading:r.value});
            else Object.assign(preview,r);
            if(n===6 && preview.a===2) preview.force=2;
        }
        const board=p===4 && n===2?T.art(n,{...s,unpacked:true}):p===4 && n===4?T.stage(s.variant,s.place,s.show):
            p===0 || p===4?art(Math.floor(n/3)):`<div id="board" class="${lab && !sorting && !s.replayed && n<=5?"direct":""}">${T.art(n,preview)}</div>`;
        const compare=s.guess?(s.guess===T.predictions[n]?"你猜「"+level.guess[s.guess]+"」，记录支持你的猜想！":"你猜「"+level.guess[s.guess]+"」。看看实验里有什么意外？"):"你用实验找到了线索！";
        const note=message || (p===0?"放心猜，猜错也不扣星。":lab?"小熊猫在等你的实验记录。":evidence?"点记录来选证据，选错可以再点一次。":p===3?compare:"这次先想好再选，试试你能不能独立完成！");
        mount(`<div class="title"><h2>0${n+1}　${level.name}</h2>
            ${window.speechSynthesis?'<button id="listen">听一听</button>':""}
            <b>${review?"隔天回访":(p+1)+" / 5　"+steps[p]}</b></div>
            <div class="work"><div>${board}
            ${lab?`<div class="controls">${controls()}</div>`:""}
            ${p===3 && n!==7?`<p>我的证据　${s.chosen.map(i=>(n>=3 && n<6?T.snapshot(s.logs[i]):"")+s.logs[i].text).join("，")}</p>`:""}
            ${p===3 && n===7?'<p>已划掉　<del>甲 · 两箱 · 3 牛</del></p>':""}
            ${n===5 && evidence && s.chosen.length===2?`<p class="diff">${differences()}</p>`:""}
            </div><section>
            ${lab || evidence?`<h2>${lab?task:level.pick}</h2>`+(n===8 && lab?"<small>甲路 1 牛，乙路 2 牛。每隔 0.25 秒标一个黄点。</small>":""):""}
            <div class="talk" role="status">${note}</div>
            ${lab || evidence?`<div class="logs">${sorting?"":records}</div>${lab?button("next","选证据　→","primary",!ready()):button("check","交给小熊猫","primary")}`:question()}
            ${p>0 && !review && !s.done?button("hint","给我一点提示","hint"):""}
            </section></div>`,reset);
    }
    function differences() {
        const [a,b]=s.chosen.map(i=>s.logs[i]);
        return "纸偶"+(a.size===b.size?"一样大":"大小变了")+"　·　站位"+(a.x===b.x?"没变":"变了");
    }
    function explainPick(rows) {
        const r=rows[0];
        if(n===1) return r.i===2?"木片没被吸起，可它是金属吗？":"铁片吸起来了。要让喜鹊改主意，得找没吸起来的金属。";
        if(n<3) return items[n][r.i]+"留在桌上了。看看哪一件跟着磁铁升高。";
        if(n===3) return "光一直跑到幕上，中途遇到纸偶了吗？";
        if(n===4) return "这两张里有一张影高 4 格。还有更高或更矮的吗？";
        if(n===5) return "想单独研究站位，纸偶应该怎样选？对照一下上面的两项变化。";
        if(n===6) return "你取了曲线的尖顶。刚起步时速度正在变，哪一段速度不变？";
        if(n===7) return "这一车装了一箱。找找装货数量不同的那一次。";
        return r.force>=1.5?"你选的拉力有 "+r.force+" 牛，超过了 1.5 牛。":"滑了 "+r.distance+" 米，已经冲出了停车框。";
    }
    function record() {
        const rows=s.logs;
        s.ran=true;
        let r;
        if(n<3) {
            r={i:s.x,text:items[n][s.x]+(s.x===s.iron?" ↑ 吸起来了":" — 没吸起")};
            message=s.x===s.iron?"看，它跟着磁铁跳起来了！":"它留在桌上。把这个结果也记下来。";
        } else if(n<6) {
            r=photo(s.x,s.size,s.off);
            message="拍到了！"+r.text;
        } else if(n===6) {
            if(s.a===2 && s.force!==2) {
                message=s.force<2?"拉力小，车会慢下来。往右的箭头要再长一点。":"拉力大，车会加速。把向右的箭头调短些。";
                sound("try");
                return;
            }
            r={a:s.a,text:s.a===1?"起步 · 3 牛":"匀速 · 2 牛"};
            message=s.a===1?"刚拉动车，曲线冲上去了！":"速度不变了，红点落在平坦的一段。";
        } else if(n===7) {
            const j=rows.filter(v=>v.a===s.a).length;
            if(j===3) {s.ran=false;message="这段路已经测了三次，看看另一组。";return;}
            const value=Number((s.a+[-0.1,0.1,0][j]).toFixed(1));
            r={a:s.a,value,text:road(s.a)+" · 一箱 · "+value+" 牛"};
            message="第 "+(j+1)+" 次测到 "+value+" 牛。";
        } else {
            r=T.run(s.a,s.b);
            r.text=road(s.a)+" → "+road(s.b)+"　"+r.force+" 牛 / "+r.distance+" 米";
            message=r.force>=1.5?"前段拉力太大，先改前段。":r.distance>1.2?"冲过停车框啦！试试另一种停车路面。":"正好停进框里！看看两段路各帮了什么忙。";
        }
        if(!rows.some(v=>v.text===r.text)) rows.push(r);
        else message+=" 这条已有，换个条件试试。";
        if(s.retest!==undefined && s.retest===s.x) {
            delete s.retest;
            s.replayed=true;
            message+=" 看清楚了吗？点「回去分箱」。";
        } else if(n<2 && rows.length===3 && !s.replayed) {
            message+=" 试齐啦！看清结果，再点「开始分箱」。";
        }
        if(n===4) message+=" 挪动兔偶，红虚线会留下这张影子。";
        if(n===7) message+=" 甲 "+rows.filter(v=>v.a===1).length+"/3，乙 "+rows.filter(v=>v.a===2).length+"/3。";
        if(n===8 && s.a===1 && s.b===1 && !ready()) message="拉动省力，可滑了 2 米。只换停车路，再试一次。";
        if(n===8 && T.pass(r) && !ready()) message="停准了！保持前段甲路，换停车路面再比一次。";
        if(n===8 && ready()) message+=" 黄点越挤，车滑得越慢。";
        sound("move");
    }
    function finish() {
        const i=n, score=s.proof?(s.transfer?3:2):1, r=data.notes[i];
        n=-1;
        if(review) {
            r.reviewing=false;
            r.stamp=s.transfer;
            r.date=day();
            r.variant=s.variant;
        } else {
            data.stars[i]=Math.max(data.stars[i],score);
            data.notes[i]={guess:s.guess,evidence:s.chosen.map(j=>s.logs[j].text),logs:s.logs,
                help:s.help,first:s.first,score,date:day(),variant:s.variant,stamp:!!(r && r.stamp)};
            delete data.drafts[i];
        }
        save();
        sound("win");
        const prize=review?(r.stamp?"回访成功！":"练习完成，明天再试！"):stars(score);
        mount(`<section class="reward">${art(Math.floor(i/3))}<h2>${level.name} · ${review?"回访":"修好啦"}</h2>
            <strong>${prize}</strong><p>${level.fact}</p>
            <p>${review?"谢谢你回来验证自己的发现。":score===3?"换了情境，你还能用上自己的发现！":score===2?"证据找得准！下次试试独立解决新问题。":"你坚持做完了实验！下次试试独立找证据、讲原因。"}</p>
            ${!review && i%3!==2?button("go"+(i+1),"下一关 →","primary"):""}
            ${button("home","回修理铺")} ${button("book","看实验手册")}</section>`);
        if(!review) GameLimit.count("science-town");
    }
    function advance(msg) {
        s.phase++; s.miss=0; message=msg; sound("good"); save(); draw(true);
    }
    function retry(msg) {
        if(s.phase===4) s.transfer=false;
        else if(s.phase>=2) s.proof=false;
        s.miss++; message=msg;
        if(s.miss>=2 && s.phase!==4) message+=" "+level.hint;
        sound("try");
    }
    function act(cmd) {
        if(blocked()) return;
        silence();
        if(cmd==="listen") return readAloud();
        audio.start();
        if(cmd==="home") return home();
        if(cmd==="book") return book();
        if(cmd==="music" || cmd==="sound") {
            data[cmd]=!data[cmd];header();save();if(cmd==="sound") sound("move");return;
        }
        const [,keyName,num]=cmd.match(/^([a-z]+)(\d*)$/), k=Number(num);
        if(keyName==="festival") return festival(k);
        if(keyName==="go" || keyName==="review") return begin(k,keyName==="review");
        if(n<0) return;
        if(keyName==="place") {
            s.place=k;s.show=false;message="纸偶站在距灯 "+k+" 格。拉幕看看吧！";
        } else if(cmd==="reveal") {
            s.show=true;
            if(!s.first) s.first=s.place;
            if(s.place===(s.variant?4:2)) {
                s.done=true;message="成功！虚线是原来的影子，实线是新影子。";
                sound("good");
            } else retry("虚线是原来的影子，换个站位再试。");
        } else if(cmd==="collect" && s.done) return finish();
        else if(keyName==="answer") {
            if(!s.phase) {
                s.guess=k;
                return advance(k?"你猜「"+level.guess[k]+"」。动手验证吧！":"带着问题试试看！");
            }
            if(!s.first && s.phase===4) s.first=k;
            if(k===1) {
                if(s.phase===4) return finish();
                return advance(n===2?"拆袋验证！木片和铝片都没吸起，刚才确实分不清。":"你用记录讲清了原因！再帮一位新客人。");
            }
            retry(s.phase===3?level.clue:level.fact);
        } else if(cmd==="hint") {
            s.help=true;
            if(s.phase===4) s.transfer=false;
            else s.proof=false;
            message=s.phase===4?level.fact:level.hint;
        } else if(s.phase===1) {
            if(cmd==="next" && ready()) {
                if(n===7) {s.ran=false;s.logs.splice(random(7),0,{a:1,value:3,text:"甲 · 两箱 · 3 牛",extra:true});}
                return advance("记录齐了！请用你的证据说话。");
            }
            if(cmd==="back") {
                message=s.replayed?"再送一次，想想刚才看到了什么。":"我盖住了标签。按刚才看到的结果分箱吧！";
                s.sorting=true;s.replayed=false;
            } else if(s.sorting) {
                if(keyName!=="box" || ready()) return;
                const i=s.order[s.sorted.length];
                if((i===s.iron)===Boolean(k)) {
                    s.sorted.push(i);
                    message=items[n][i]+(k?"跟着磁铁走，送对了！":"留在桌上，送对了！");
                    sound("good");
                } else {
                    s.proof=false;
                    s.sorting=false;
                    s.x=i;
                    s.retest=i;
                    s.logs=s.logs.filter(r=>r.i!==i);
                    message="再试一次"+items[n][i]+"，看它有没有离开桌面。已放好的不用重来。";
                    sound("try");
                }
            } else if(keyName==="scan") {s.x=k;record();}
            else if(cmd==="test") record();
            else {
                s.ran=false;message="";
                if(cmd==="off") s.off=!s.off;
                if(cmd==="size") s.size=3-s.size;
                if(["x","a","b","force"].includes(keyName)) s[keyName]=k;
                if(n===3) message=s.off?"光点一路跑到了幕上。":"中间的光点碰到兔偶，停下来了。";
                if(n===4 && s.logs.length) message="比一比，兔影比红虚线高还是矮？";
                if(n===5) message="现在用"+(s.size===2?"大偶":"小偶")+"，距灯 "+s.x+" 格。和哪张旧照只差一个条件？";
                if(n===6 && s.a===2) message="滑板正向右滑。调调拉力，怎样让黄点的间隔保持一样？";
                sound("move");
            }
        } else if(s.phase===2) {
            const count=n===4 || n===5?2:1;
            if(keyName==="row") {
                if(s.chosen.includes(k)) s.chosen=s.chosen.filter(i=>i!==k);
                else s.chosen=s.chosen.concat(k).slice(-count);
                message="已选 "+s.chosen.length+" / "+count;
            }
            if(cmd==="check") {
                if(s.chosen.length!==count) message="请选 "+count+" 条记录。";
                else if(valid(s.chosen.map(i=>s.logs[i]))) return advance("");
                else retry(explainPick(s.chosen.map(i=>s.logs[i])));
            }
        }
        save(); draw();
        if(s.miss || cmd==="hint") document.querySelector(".talk").scrollIntoView({block:"nearest"});
        else if(cmd==="back" || keyName==="box") $("board").scrollIntoView({block:"nearest"});
    }
    $("town").addEventListener("click",e=>{
        const el=e.target.closest("button");
        if(el && !el.disabled) act(el.dataset.cmd || el.id);
    });
    document.addEventListener("keydown",e=>{
        if(blocked() || e.altKey || e.ctrlKey || e.metaKey) return;
        if(e.key==="Escape") return home();
        if(n<0 || s.sorting || s.replayed || s.phase!==1 || !["ArrowLeft","ArrowRight"].includes(e.key)) return;
        const d=e.key==="ArrowLeft"?-1:1;
        e.preventDefault();
        if(n<3) act("scan"+Math.max(0,Math.min(2,s.x+d)));
        else if(n===4 || n===5) act("x"+Math.max(2,Math.min(4,s.x+d)));
        else if(n===3) act("off");
        else act("a"+(d===1?2:1));
    });
    function point(e) {
        if(!drag || e.pointerId!==drag.id || !active()) return;
        const box=drag.el.getBoundingClientRect(),x=640*(e.clientX-box.left)/box.width;
        if(n===3) {
            s.off=(e.clientY-box.top)/box.height>.66;
            drag.el.innerHTML=T.art(n,s);
            return;
        }
        const pos=n<3?Math.round((x-120)/200):Math.round((x-65)/80);
        const min=n<3?0:2;
        s.x=Math.max(min,Math.min(min+2,pos));
        drag.el.innerHTML=T.art(n,s);
    }
    $("screen").addEventListener("pointerdown",e=>{
        const el=e.target.closest(".direct");
        if(!el || drag || !active() || e.button!==0) return;
        el.setPointerCapture(e.pointerId);drag={id:e.pointerId,el};point(e);
    });
    $("screen").addEventListener("pointermove",point);
    $("screen").addEventListener("lostpointercapture",()=>{drag=null;});
    $("screen").addEventListener("pointerup",e=>{
        if(!drag || drag.id!==e.pointerId || !active()) return;
        point(e);drag=null;if(n===3) {save();message=s.off?"光点一直跑到幕上。":"兔偶挡住了光点。";draw();return;}act((n<3?"scan":"x")+s.x);
    });
    home();
})(window.Town);

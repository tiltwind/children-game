(function (T) {
    "use strict";
    const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join("");
    const rect=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
    const label=(x,y,t,c="#fff6d9",size=25)=>`<text x="${x}" y="${y}" font-size="${size}" fill="${c}" text-anchor="middle" font-weight="bold">${t}</text>`;
    const metal="url(#steel)", gold="#ffca5b", ink="#412719";
    const defs=`<defs>
        <linearGradient id="steel" x2="0" y2="1"><stop stop-color="#fff"/><stop offset=".38" stop-color="#bad9e1"/><stop offset="1" stop-color="#61809a"/></linearGradient>
        <linearGradient id="wall" x2="0" y2="1"><stop stop-color="#16484a"/><stop offset="1" stop-color="#4a9990"/></linearGradient>
        <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#5ec4db"/><stop offset="1" stop-color="#fff0ba"/></linearGradient>
        <radialGradient id="lamp"><stop stop-color="#fffbe2"/><stop offset="1" stop-color="#ffd382"/></radialGradient>
        <path id="bunny" d="M-21 50 Q-36 44 -26 32 Q-20 27 -16 34 Q-21 13 -8 8 Q-31 -2 -15 -19 Q-29 -50 -18 -50 Q-10 -50 -5 -24 L1 -24 Q3 -49 13 -50 Q23 -46 10 -18 Q30 -5 10 7 Q22 22 12 40 Q31 42 21 50Z"/>
        </defs>`;
    function item(n,i) {
        if(n===2) return `<path fill="#d88a42" d="M-46 -44H45L51 40H-51Z"/>${rect(-49,-48,97,16,5,"#ffdb90")}${rect(-42,-32,79,68,4,"#edb366")}${label(0,19,"?",ink,46)}`;
        if(n===1 && i<2) return rect(-51,-6,102,30,6,"#526675")+rect(-51,-14,102,30,6,metal);
        if(!i) return `<g transform="rotate(-25)"><path fill="${metal}" d="M-43 -23H-28V-8H34L57 0L34 8H-28V23H-43Z"/></g>`;
        if(n===0 && i===2) return `<circle r="33" fill="#97392a"/><circle cy="-6" r="32" fill="#fa7553"/><circle cy="-6" r="21" stroke="#ffe4af" fill="none" stroke-width="3"/><circle cx="-9" cy="-6" r="5"/><circle cx="9" cy="-6" r="5"/>`;
        return rect(-50,-19,100,43,6,"#a45529")+rect(-50,-25,100,39,5,"#ffbf6a")+rect(-38,-13,64,4,2,"#df893f")+rect(-18,-3,58,4,2,"#df893f");
    }
    // 把试过的零件交给孩子归类。这里不再显示吸起标记。
    function trays(n,s) {
        const bag=n===2;
        return rect(0,0,640,360,0,"url(#wall)")+
            label(320,48,bag?"拆开看，原来装的是这些！":s.sorted.length===3?"零件归位，干得好！":"把亮框里的零件送回箱子",gold,29)+
            seq(3,i=>{
                const active=!bag && i===s.order[s.sorted.length];
                const j=bag?s.contents[i]:i;
                const name=bag?["铁钉","铝片","木片"][j]:T.items[n][i];
                const sorted=s.sorted.includes(i);
                return `<g transform="translate(${120+200*i} 0)">
                    ${rect(-91,78,182,250,19,active?gold:"#1e423e")}
                    ${rect(-85,84,170,238,15,"#70412b")}
                    ${label(0,126,bag?T.items[2][i]:name)}
                    ${rect(-78,147,156,96,13,"#b87642")}
                    <g transform="translate(0 199)">${item(bag?(j===0?0:1):n,j)}</g>
                    ${label(0,296,bag?name:sorted?(i===s.iron?"磁力箱":"普通箱"):active?"轮到我":"？",gold)}
                </g>`;
            });
    }
    function magnet(n,s) {
        if(s.sorting || s.unpacked) return trays(n,s);
        const x=120+s.x*200;
        return rect(0,0,640,360,0,"url(#wall)")+
            seq(9,i=>rect(i*80,0,4,200,0,"#183f4144"))+
            seq(3,i=>rect(0,183+i*58,640,55,2,["#ba713c","#d88b47","#a96539"][i]))+
            rect(0,12,640,16,0,metal)+rect(x-9,19,18,49,3,ink)+
            `<g transform="translate(${x} 61)"><path d="M-39 82V39a39 39 0 0 1 78 0V82" fill="none" stroke="#8b3726" stroke-width="32"/>
            <path d="M-39 75V34a39 39 0 0 1 78 0V75" fill="none" stroke="#fe5f44" stroke-width="30"/>
            <path d="M-40 32Q-39 -7 2 -5" stroke="#ffa383" stroke-width="6" fill="none" stroke-linecap="round"/>
            ${rect(-55,59,32,25,3,metal)}${rect(23,59,32,25,3,metal)}</g>`+
            seq(3,i=>{
                const tried=s.logs.some(r=>r.i===i), lift=tried && i===s.iron && i===s.x;
                return `<g transform="translate(${120+i*200} 0)">
                    <ellipse cy="259" rx="66" ry="11" fill="#53281050"/>
                    ${lift && s.deliver?rect(-68,218,136,23,6,"#b3341f")+'<circle cx="-40" cy="248" r="15"/><circle cx="40" cy="248" r="15"/>':""}
                    <g style="transform:translateY(${lift?176:224}px)" class="${lift?"lift":""}">${item(n,i)}</g>
                    ${rect(-85,278,170,63,13,tried?"#17544d":"#613822")}
                    ${label(0,tried?304:319,T.items[n][i])}
                    ${tried?label(0,331,i===s.iron?"↑ 吸起":"— 没吸起",gold,22):""}</g>`;
            });
    }
    function light(n,s) {
        const x=65+80*s.x, h=T.height(s.size,s.x)*46, y=s.off?285:165;
        return rect(0,0,640,360,0,"#15334a")+
            seq(34,i=>`<circle cx="${i*79%640}" cy="${i*i*39%280}" r="2" fill="#ffe7a1"/>`)+
            `<path d="M0 0Q80 79 170 0Q320 90 470 0Q560 79 640 0" stroke="#b76a36" stroke-width="3" fill="none"/>`+
            seq(13,i=>`<circle cx="${i*50+20}" cy="${17+25*Math.abs(Math.sin(i*.785))}" r="6" fill="${gold}"/>`)+
            rect(452,42,186,246,8,"#a6582d")+rect(460,50,170,230,4,"url(#lamp)")+
            `<path fill="#fff4a755" d="M65 165L460 50V280Z"/>
            <path fill="#e68438" d="M4 143H36L65 125V205L36 187H4Z"/><ellipse cx="65" cy="165" rx="9" ry="40" fill="#fff6b2"/>
            ${n===3?seq(5,i=>{
                const hit=!s.off && Math.abs(i-2)<=1;
                const end=hit?x:545,dy=(i-2)*54*(end-65)/480;
                return `<g transform="translate(65 165) rotate(${Math.atan2(dy,end-65)*180/Math.PI})">
                    <path d="M0 0h${Math.hypot(end-65,dy)}" class="ray" stroke="#fff29d" stroke-width="6" stroke-dasharray="12 18"/></g>`;
            }):""}
            ${s.off?"":`<path d="M${x} ${165-s.size*23}L545 ${165-h/2}v${h}L${x} ${165+s.size*23}Z" fill="#22182c88"/>
            <path d="M65 165L545 ${165-h/2}M65 165L545 ${165+h/2}" stroke="#ffae41" stroke-width="2" stroke-dasharray="7 5"/>
            <use href="#bunny" transform="translate(545 165) scale(${h/100})" fill="#442e36"/>`}
            ${seq(6,i=>rect(607,50+i*46,23,2,1,"#9b633d"))}
            ${n===4 && s.logs.length && s.phase===1?`<use href="#bunny" transform="translate(545 165) scale(${T.height(2,s.logs[s.logs.length-1].x)*.46})" fill="none" stroke="#cc523a" stroke-width="2" stroke-dasharray="5 4"/>`:""}
            ${n===4?'<rect x="482" y="96" width="126" height="138" rx="5" stroke="#198470" stroke-width="4" stroke-dasharray="7 4" fill="none"/>':""}
            ${rect(x-4,y,8,Math.max(6,299-y),3,"#dc9653")}
            <use href="#bunny" transform="translate(${x} ${y}) scale(${s.size*.46})" fill="#fff1d0" stroke="#bd6748" stroke-width="3"/>
            <circle cx="${x+4}" cy="${y-6}" r="3" fill="${ink}"/>
            ${rect(102,286,322,10,4,metal)}
            ${s.off?"":seq(3,i=>label(225+i*80,333,(i+2)+"格",s.x===i+2?gold:"#fff"))}
            ${label(545,331,s.off?"没有影子":"影高 "+Number((h/46).toFixed(1))+" 格",gold)}
            ${s.off?"":label(76,331,"距灯")}`;
    }
    function plot(rows) {
        // 横轴共用零点，三次读数分别画出，不让离群的旧记录掩盖组间差别。
        return rect(0,0,640,360,0,"#fff4d7")+label(320,42,"同一箱货 · 每条路测三次",ink,29)+
            seq(2,i=>rect(120+160*i,56,2,264,0,"#d4bb95"))+rect(440,56,2,264,0,"#d4bb95")+
            seq(2,i=>label(63,131+135*i,["甲路","乙路"][i],ink)+
                rows.filter(r=>!r.extra && r.a===i+1).map((r,j)=>{
                    const y=62+i*135+j*38;
                    return rect(120,y,r.value*160,27,7,i?"#bc5b29":"#16786b")+
                        label(174+r.value*160,y+23,r.value+" 牛",ink,24);
                }).join(""))+
            seq(3,i=>label(120+i*160,345,i+" 牛",ink,23));
    }
    // 同一辆已经滑动的车，从同一初速出发，展示一秒内不同拉力的结果。
    function balanceBoard(s) {
        const force=s.force, end=320+100*(force-2);
        const path=["cubic-bezier(.333,.5,.667,.833)","linear","cubic-bezier(.333,.25,.667,.583)"][force-1];
        const start=20;
        const cart=s.ran?end:start;
        return rect(0,0,640,360,0,"url(#sky)")+
            rect(15,12,610,80,15,"#fffae7")+
            '<path d="M39 77L85 21L137 52H287" stroke="#14766d" fill="none" stroke-width="6"/><circle cx="215" cy="52" r="9" fill="#e4592f"/>'+
            label(450,63,s.ran && force===2?"匀速段 · 2 牛":"目标 · 速度不变",ink,28)+
            rect(0,151,640,44,0,"#aa6634")+
            seq(12,i=>rect(20+50*i,161,21,6,2,"#f1ad63"))+
            `<g transform="translate(${cart+30} 149)"><g class="${s.ran?"pull":""}" style="--start:${start-cart}px;animation-timing-function:${path};animation-duration:1s">
            ${rect(-22,-47,44,34,3,"#f4a11b")}${rect(-5,-47,10,34,0,"#ffeebd")}${rect(-34,-13,68,15,5,"#ad3620")}
            </g></g>`+
            (s.ran?seq(5,i=>{
                const t=i/4;
                return `<circle class="trail" style="animation-delay:${t}s" cx="${50+300*t+(force-2)*100*t*t}" cy="181" r="6" fill="#ffdf6a"/>`;
            }):"")+
            arrows(force);
    }
    function arrows(force) {
        const arrow=(x,d,color)=>`<path d="M${x} 263h${d}l${-Math.sign(d)*14} -10m${Math.sign(d)*14} 10l${-Math.sign(d)*14} 10" stroke="${color}" stroke-width="8" stroke-linejoin="round" fill="none"/>`;
        return rect(0,195,640,165,0,"#fff9ea")+
            label(149,234,"摩擦力 2 牛","#984225")+label(487,234,"拉力 "+force+" 牛","#116858")+
            arrow(287,-146,"#c45935")+arrow(353,73*force,"#15796b")+
            label(320,327,force===2?"两边一样大 · 速度不变":force>2?"向右滑得越来越快":"向右滑得越来越慢",ink,27);
    }
    function sled(n,s) {
        if(n===7 && s.phase===3) return plot(s.logs);
        const dual=n===8, result=T.run(s.a,s.b), r=s.logs[s.logs.length-1];
        if(n===6 && s.a===2) return balanceBoard(s);
        const end=dual?250+result.distance*150:480;
        // 150 像素代表一米。前段匀速，松手后按恒定减速度滑到终点。
        const motion=dual?"ride":"pull";
        const road=(x,w,k)=>rect(x,241,w,49,0,k===1?"#548e98":"#955937")+
            seq(Math.floor(w/20),i=>rect(x+i*20,250,12,k===1?3:13,2,k===1?"#a9e4dc":"#edb368"));
        return rect(0,0,640,360,0,"url(#sky)")+
            `<circle cx="560" cy="62" r="32" fill="#fff2a7"/>
            <path d="M0 151L99 48L271 201L409 70L575 176L640 89V244H0" fill="#69b2a3"/>
            <path d="M0 166Q149 97 303 190Q440 98 640 169V269H0" fill="#57905e"/>`+
            seq(8,i=>`<path d="M${20+i*90} 218l25 -86 25 86Z" fill="#297061"/>`)+
            road(0,dual?250:640,s.a)+(dual?road(250,390,s.b):"")+
            rect(0,290,640,70,0,ink)+
            (dual?rect(370,147,60,143,0,"#ffec6a88")+rect(370,147,4,143,0,gold)+rect(430,147,4,143,0,gold)+
                label(400,132,"停车框",ink)+label(126,330,"拉动 · "+(s.a===1?"甲":"乙"))+
                seq(3,i=>label(250+i*150,330,i===0?"松手":i+"米")):
                label(320,332,n===6?"起步　→　匀速直线滑动":(s.a===1?"甲":"乙")+("路   ·   "+(s.extra?"两箱货":"一箱货")+"   ·   水平匀速拉")))+
            `<g transform="translate(${s.ran?end:66} 238)">
            ${s.ran?`<g class="${motion}" style="--start:${66-end}px;--release:${250-end}px;--time:${result.distance}s">`:"<g>"}
            ${s.extra?rect(-30,-117,60,49,6,"#f67635")+rect(-6,-117,12,49,0,"#fff3ae"):""}
            ${rect(-30,-67,60,49,6,"#faad39")}${rect(-6,-67,12,49,0,"#fff3ae")}
            ${rect(-46,-19,92,19,6,"#b93926")}${rect(-48,-23,96,10,4,"#ff7251")}
            ${dual?"":rect(46,-15,108,5,2,ink)+rect(60,-29,72,31,7,"#ffdc85")+seq(7,i=>rect(66+9*i,-27,2,12,0,ink))}
            </g></g>`+
            (dual && s.ran?seq(result.distance*4+1,i=>{
                // 松手后每 0.25 秒留下一个点，位移遵循匀减速运动。
                const t=i/4;
                return `<circle class="trail" style="animation-delay:${.61333+t}s" cx="${250+150*(2*t-s.b*t*t/2)}" cy="275" r="5" stroke="#442417" stroke-width="2" fill="#ffe678"/>`;
            }):"")+
            rect(17,12,606,88,14,"#fff9e6ef")+
            (n===6?`<path d="M39 83L85 27L137 58H294" stroke="#14766d" fill="none" stroke-width="6"/><circle cx="${85}" cy="${27}" r="9" fill="#e4592f"/>`+
                label(450,66,"起步  3 牛",ink,30):
                label(320,66,!s.ran?(dual?"松手速度固定为 2 米 / 秒":"选择铺面，开始测量"):dual?
                    "拉力 "+result.force+" 牛　滑行 "+result.distance+" 米":"测力计　"+(s.reading || r.value)+" 牛",ink,30));
    }
    // 换舞台时先遮住结果，拉幕后对比原轮廓与新影子。
    T.stage=(boat,place,show)=>{
        const distance=boat?6:8, initial=distance/2;
        const shape=boat?"M-58 18H58L38 48H-38Z M-2 12V-50L-49 12Z M5 -38V12H40Z":
            "M-55 3Q-33 7 -19 0Q-63 -58 -24 -45Q-7 -44 10 -14Q40 -44 48 -14L62 -9L45 -5Q36 32 -3 25L-37 48L-31 24Z";
        const x=65+375*(place || initial)/distance;
        const scale=distance/(place || initial)*.47;
        return `<svg viewBox="0 0 640 360" role="img" aria-label="新舞台">
            ${rect(0,0,640,360,20,"#163748")}${rect(440,27,184,267,8,"#ffdfa1")}
            <path d="M65 155L440 27V294Z" fill="#fff4a733"/>
            <circle cx="65" cy="155" r="22" fill="#ffcd5c"/>
            <path d="${shape}" transform="translate(${x} 155) scale(.47)" fill="#fff7dc"/>
            <path d="${shape}" transform="translate(530 155) scale(.94)" stroke="#b55830" stroke-width="4" stroke-dasharray="6 5" fill="none"/>
            ${show?`<path d="${shape}" transform="translate(530 155) scale(${scale})" fill="#282339bf"/>`:label(530,258,"待拉幕",ink)}
            ${rect(65,230,360,5,2,gold)}${rect(x-3,180,6,55,2,gold)}
            ${(boat?[2,3,4]:[2,4,6]).map(d=>label(65+375*d/distance,271,d,d===place?gold:"#fff")).join("")}
            ${label(320,333,"距灯 "+(place || initial)+" 格　·　虚线是原来的影子",gold)}
        </svg>`;
    };
    T.snapshot=r=>{
        const h=r.off?0:T.height(r.size,r.x)*9;
        return `<svg class="photo" viewBox="0 0 106 66" aria-hidden="true">
            ${rect(0,0,106,66,8,"#183c4d")}${rect(62,9,41,48,3,"#ffe2a0")}
            <path d="M6 33L62 9V57Z" fill="#fff0aa77"/>
            ${r.off?"":`<use href="#bunny" transform="translate(${6+12*r.x} 33) scale(${r.size*.09})" fill="#fff4d5"/>
            <use href="#bunny" transform="translate(82 33) scale(${h/100})" fill="#43293b"/>`}
            </svg>`;
    };
    T.art=(n,s)=>`<svg viewBox="0 0 640 360" role="img" aria-label="${T.levels[n].name}实验台">${defs}${n<3?magnet(n,s):n<6?light(n,s):sled(n,s)}</svg>`;
})(window.Town);

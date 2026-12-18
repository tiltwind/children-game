(function (I) {
    "use strict";
    const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
    const at = (x, y, s, body, cls = "") => `<g class="${cls}" transform="translate(${x} ${y}) scale(${s})">${body}</g>`;
    const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
    const box = (x, y, w, h, fill, r = 8) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" rx="${r}"/>`;
    const line = (d, color, w = 4) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`;
    const shape = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
    const text = (x, y, label, size = 25, color = "#fff6d9") =>
        `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="bold" fill="${color}">${label}</text>`;
    const cream = "#fff4c6", ink = "#492e27", gold = "#ffbc37", teal = "#16565a";
    const eyes = dot(-8, 0, 3, ink) + dot(8, 0, 3, ink) + line("M-3 5q3 4 6 0", ink, 2);
    const flower = many(6, i => `<g transform="rotate(${60*i})">${dot(0,-9,7,"#fff6c7")}</g>`) + dot(0,0,7,gold);
    const bird = shape("M-9 0l-21 -8 9 18Z", "#dd732a") + dot(0,0,19,"#ffbe44") +
        dot(0,6,13,cream) + eyes + shape("M-4 2H4L0 7Z","#e3752d");
    const bee = dot(-11,-14,10,"#dcfffa") + dot(11,-14,10,"#dcfffa") +
        box(-26,-12,52,31,gold,16) + box(-14,-12,7,31,ink,2) + at(9,1,0.8,eyes);
    const lamp = line("M-6 -11v-6q6 -9 12 0v6",cream,3) + dot(0,0,18,"#ffc243") +
        dot(-3,-3,12,"#ffef8e") + box(-9,-17,18,5,"#ad5529") + box(-9,13,18,5,"#ad5529");
    const tree = box(-6,-15,12,43,"#915330") + dot(0,-27,25,"#208266") +
        dot(-10,-23,17,"#4ab673") + dot(6,-43,17,"#8bcc65") + dot(-4,-46,9,"#bae068");
    const mill = shape("M-34 0L-21 -102H21L34 0Z",cream) +
        shape("M-33 -95L0 -131 33 -95Z","#ed6638") + box(-10,-32,20,33,"#8c4934",10) +
        at(0,-89,1,`<g class="spin">${many(4,i=>`<g transform="rotate(${90*i+15})">${line("M0 0V-82",ink,5)}${box(0,-82,19,62,"#fffcdb",3)}${box(0,-82,19,11,"#f57639",1)}</g>`)}</g>` + dot(0,0,11,ink) + dot(0,0,6,gold));
    const boat = color => line("M0 0V-139",ink,6) + shape("M-5 -125Q-63 -83 -75 -20H-5Z",color) +
        shape("M6 -105L66 -20H6Z",cream) + shape("M0 -140l40 9 -40 12Z","#ff7950") +
        shape("M-91 -12H92L64 19H-56Z","#964626") + box(-93,-14,186,10,"#ffb849") +
        many(4,i=>dot(i*29-41,6,4,cream));
    const bell = line("M-8 -21v-8a8 8 0 1 1 16 0v8",gold,5) + dot(0,22,9,"#ed7037") +
        shape("M-29 20Q-20 10 -20 -4C-20 -34 20 -34 20 -4Q20 10 29 20Z",gold) +
        box(-29,15,58,7,"#ffdf79") + dot(-10,-12,5,cream) + eyes;
    const hive = box(-33,9,66,17,"#e58127") + box(-29,-3,58,16,gold) + box(-23,-15,46,16,"#ffcd51") +
        box(-15,-27,30,15,"#ffde83") + box(-9,6,18,20,ink);
    const bottle = box(-10,-30,20,25,cream) + dot(0,6,23,cream) + dot(0,7,18,"#42c6ab") + eyes + box(-12,-31,24,9,"#bd6434");
    const prizes = [lamp,boat("#ffe257"),bird,flower,bee,hive,bottle,boat("#54cfb8"),boat("#ff8351")];
    function badge(i) {
        const ship = [1,7,8].includes(i);
        return `<svg viewBox="-42 -42 84 84" aria-hidden="true">${at(0,ship?23:0,ship?0.42:i===3?2:1.12,prizes[i])}</svg>`;
    }
    function svg(body, view = "0 0 640 420", label = "") {
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" role="img" aria-label="${label}">${body}</svg>`;
    }

    function sky(night) {
        return box(0,0,640,420,night?"#163e53":"#80dbdf",0) +
            dot(491,78,62,"#ffffff26") + dot(491,78,44,night?"#ffedb0":"#fff6b0") +
            (night ? many(44,i=>dot(i*151%640,i*53%205,1+i%3,"#ffedb0")) :
                many(4,i=>at(50+i*160,46+i%2*56,1,box(-60,0,120,19,"#ffffffaa",10)+dot(-21,-3,19,"#ffffffaa")+dot(8,-5,26,"#ffffffaa")))) +
            many(7,i=>dot(i*111,238,79+i%3*19,night?"#205868":"#53bda5")) +
            box(0,207,640,213,night?"#0e5869":"#219da9",0) +
            many(62,i=>box(i*137%640-21,218+i*53%191,10+i%6*9,4,i%3?"#9bf6db66":"#034f6d44",2));
    }

    function panorama(stars, cover) {
        const body = sky(false) + at(128,205,0.58,tree) + at(173,202,0.8,tree) +
            shape("M-10 212Q130 162 270 211T683 208V244H-10Z","#148b76") +
            box(235,269,367,28,"#fff0b0",18) + box(247,252,342,31,"#e09845",16) +
            shape("M225 259Q271 200 354 217Q459 133 606 259Z","#7cc653") +
            at(443,221,1.04,mill) + at(530,228,1,tree) + at(560,246,0.65,tree) + at(328,237,0.82,tree) +
            many(12,i=>at(300+i*21,241+Math.sin(i)*9,0.32,flower)) +
            at(159,328,1.03,boat("#fc7646"),"bob") + at(339,121,1.25,bee,"bob") +
            shape("M0 377Q74 322 196 403Q430 318 640 359V420H0Z","#18785c") +
            many(17,i=>at(20+i*39,389+Math.cos(i)*16,0.6+i%3*0.22,flower)) +
            (cover ? at(145,112,2.2,bell) + box(178,321,284,76,"#124646",34)+text(320,378,"风 铃 岛",55) :
                stars.map((s,i)=>s?at(60+i*65,346, [1,7,8].includes(i)?0.29:0.74,prizes[i]):"").join(""));
        return svg(body,cover?"40 0 560 420":"0 0 640 390","风车、帆船和你的收藏")
            .replace("<svg ", '<svg preserveAspectRatio="xMaxYMid meet" ');
    }
    function banner(z) {
        const body = sky(!z) + [
            at(293,251,1,boat("#ffc248")) + many(5,i=>at(145+i*81,140+Math.sin(i)*31,1.12,lamp,"bob")),
            box(0,219,640,80,"#78ba46",0)+many(12,i=>at(25+i*55,237+i%3*13,1.14,flower))+at(216,163,2.2,bee,"bob")+at(388,211,1.9,hive),
            at(220,238,1.11,boat("#ff7c44"))+at(404,243,1.36,boat("#11ac94"),"bob")
        ][z];
        return svg(body,"0 76 640 203",I.zones[z][0]);
    }

    // 两排五格的位置固定，换成树屋后也能直接对照。
    function lights(kind, task, x, reveal, explain) {
        const [a,b] = task;
        const nest = kind === "nest", single = kind === "light";
        const item = nest ? bird : lamp;
        function deck(n, added) {
            const total = Math.min(10,n+added);
            return (nest ? shape("M-150 -49L0 -107 150 -49Z","#ef8643")+box(-19,62,38,117,"#85482d") :
                shape("M-153 44H153L117 87H-117Z","#b85c32")+box(-157,43,314,12,gold)) +
                box(-139,-58,278,114,"#673f35") +
                many(10,i=>at(i%5*54-108,Math.floor(i/5)*52-27,1,
                    box(-24,-24,48,48,i<n?"#382f30":i<total?"#258578":"#a3714c")+
                    (i<total?at(0,0,1,item,i>=n?"pop":""):dot(0,0,5,cream)))) +
                text(0,80,`${total} / 10`,24) + (n+added>10?text(0,-71,`多出 ${n+added-10}`):"");
        }
        if (nest && explain) return sky(true)+at(170,188,2,tree)+at(466,188,2,tree)+text(320,303,"6 ＋ 8 ＝ 10 ＋ ？",40);
        const gap = 464/b;
        return sky(true)+at(single?320:160,151,single?1.35:0.96,deck(a,x),reveal?"launch":"")+
            (single?"":at(480,151,0.96,deck(0,b-x),reveal?"launch":""))+
            box(34,273,572,125,"#103843",24) +
            many(b,i=>at(88+gap*(i+0.5),310,1.05,box(-22,-23,44,46,i<x?"#288976":"#925132")+
                (single&&i<x?"":item))) +
            (single?"":at(88+x*gap,310,1,line("M0 -32V31",cream,5)+shape("M-11 -35h22l-11 13Z",gold))) +
            text(320,375,reveal?(single?`${a} ＋ ${b} ＝ 10`:`${a} ＋ ${b} ＝ 10 ＋ ${b-x} ＝ ${a+b}`):
                single?`已有 ${a} 盏　再点亮 ${x} 盏`:`${b} ${nest?"只":"盏"}分两边　左 ${x}　右 ${b-x}`,28);
    }

    function garden(kind, task, x, y, reveal) {
        const tile = kind==="tile", fixed = kind==="fence";
        const [a,b] = task;
        const w = tile?a:x, h = tile?b:y;
        const k = Math.min(75,510/w,274/h), px = 320-w*k/2, py = 205-h*k/2;
        const frame = `<rect x="${px}" y="${py}" width="${w*k}" height="${h*k}" rx="5" stroke="#ffd580" stroke-width="8" fill="none" stroke-dasharray="${tile?"10 8":(k-4)+" 4"}"/>`;
        return box(0,0,640,420,"#225f4a",0)+many(65,i=>at(i*97%640,i*113%420,0.6,line("M-4 -6L0 0 6 -9","#387c57")))+
            at(56,53,1.26,bee,reveal?"gather":"bob")+at(593,360,1.12,hive)+
            many(w*h,i=> {
                const u=i%w,v=Math.floor(i/w), on=u<x&&v<y;
                return at(px+(u+0.5)*k,py+(v+0.5)*k,k/64,
                    box(-30,-30,60,60,on?"#86bb46":"#163f35")+
                    (on?at(0,0,1.35,flower,"pop"):""));
            }) + frame + (tile?dot(px+x*k,py+y*k,13,gold):"") +
            text(320,40,`${x} 米 × ${y} 米`,29) +
            text(320,393,tile?`已铺 ${x*y} 平方米`:`围栏 ${2*(x+y)} 米　花位 ${fixed&&!reveal?"？":x*y} 格`,28);
    }

    function dye(x,y) {
        if (!x&&!y) return "#ddd6bb";
        const t = y/(x+y);
        return `hsl(${210-160*t},76%,${49+7*t}%)`;
    }
    function port(task,x,y,route,reveal) {
        const [a,b,c,d]=task;
        if (route) {
            return sky(false)+at(537,197,1.25,tree)+at(83+x*93,227,0.77,boat("#ff8247"),reveal?"launch":"bob")+
                box(57,263,526,130,teal,22)+many(5,i=>box(83+i*93,282,89,32,i<x?gold:"#8ac5b7"))+
                text(320,366,`${x} 格　航行 ${y} 千米`,30)+text(210,65,"2 格 ＝ 6 千米",29,ink);
        }
        // 成比例时把混合液重新排成一份份小样，颜色之外还可看文字、数杯子。
        const grouped = x>0 && x*b===y*a;
        const total = x+y, unit = a+b;
        const space = grouped ? 10 : 0;
        const gaps = grouped ? x/a-1 : 0;
        const step = Math.min(35,(564-gaps*space)/Math.max(total,1));
        const cups = many(total,i=>{
            const blue = grouped ? i%unit<a : i<x;
            const left = 320+(i-total/2)*step+(Math.floor(i/unit)-gaps/2)*space;
            return box(left,300,step-3,34,blue?"#469cff":"#ffda50",5)+
                text(left+(step-3)/2,324,blue?"蓝":"黄",Math.min(20,step-3),ink);
        });
        return sky(false)+at(170,213,1.1,boat(dye(a,b)))+at(463,213,1.1,boat(dye(x,y)),reveal?"launch":"bob")+
            box(18,240,604,164,"#123f47",23)+text(166,281,`样布　${a}∶${b}`)+text(465,281,y?`我的　${x}∶${y}`:x?"只有蓝色":"还没倒入")+
            cups+
            text(320,378,d?`库存还剩　蓝 ${c-x}　黄 ${d-y}`:`蓝 ${x} 杯 ＋ 黄 ${y} 杯 ＝ ${x+y} 杯`,27);
    }
    // 同一比例尺并排回看两种摆法，分别数格子和数边。
    function compare(fixed) {
        const left = fixed?[7,2]:[8,3], right = fixed?[5,4]:[6,4];
        function plot([w,h],cx) {
            const grid = many(w*h,i=>at((i%w)*35,Math.floor(i/w)*35,1,
                box(1,1,33,33,"#8dc35a",4)+at(17,17,0.82,flower)));
            return text(cx,100,w+" 米 × "+h+" 米",26)+
                at(cx-w*17.5,195-h*17.5,1,grid+
                    `<rect width="${35*w}" height="${35*h}" stroke="#ffca65" stroke-dasharray="31 4" stroke-width="6" fill="none"/>`)+
                text(cx,314,"围栏 "+(2*(w+h))+" 米",28,gold)+text(cx,361,"花位 "+(w*h)+" 格",28);
        }
        return box(0,0,640,420,"#225f4a",0)+text(320,48,"沿边走一圈　·　数里面的格",28)+
            plot(left,161)+plot(right,479);
    }
    function scene(level,phase,x,y,reveal) {
        const {kind,tasks}=level, task=tasks[Math.min(phase,1)];
        if (phase===2 && (kind==="save" || kind==="fence")) return svg(compare(kind==="fence"));
        if (["nest","light","split"].includes(kind)) return svg(lights(kind,task,x,reveal,phase===2));
        if (["tile","save","fence"].includes(kind)) return svg(garden(kind,task,x,y,reveal));
        return svg(port(task,x,y,kind==="voyage"&&phase>0,reveal));
    }
    I.art = { panorama, banner, scene, badge };
})(window.Island);

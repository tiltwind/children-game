"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const scope = {window:{}};
vm.runInNewContext(fs.readFileSync(__dirname+"/../config.js","utf8"),scope);
const {levels,plots,check} = scope.window.Island;

// 列举所有允许的操作结果，保留旋转后同样省料的解。
const expected = [
    ["4,0","7,0"], ["2,0","3,0"], ["1,0","4,0"],
    ["4,3","5,4"], ["4,4","5,4"], ["3,4|4,3","4,6|6,4"],
    ["4,2","3,6"], ["6,3","9,6"], ["8,4","5,15"]
];
assert.equal(levels.length,9);
levels.forEach(({name,kind,tasks,answers,why},i)=>{
    assert.equal(tasks.length,2);
    assert.equal(new Set(answers).size,3);
    assert.equal(why.length,3);
    tasks.forEach((task,j)=>{
        const pairs = plots(kind,task);
        const results = [];
        for (let x=0;x<=30;x++) for (let y=0;y<=30;y++) {
            if (i<3 && (y || x>task[1])) continue;
            if (pairs.length && !pairs.some(([u,v])=>x===u && y===v)) continue;
            if (check(kind,task,x,y)) results.push(x+","+y);
        }
        assert.equal(results.join("|"),expected[i][j],name);
        for (const [x,y] of pairs) {
            assert.equal(kind==="save"?x*y:2*(x+y),task[0]);
        }
    });
});
console.log("风铃岛九关通过，18 个操作任务解集、花田守恒和发现卡结构正确。");

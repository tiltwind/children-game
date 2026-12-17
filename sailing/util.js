/* 碧海扬帆 · 通用计算与辅助函数 */
(function (global) {
    "use strict";

    var app = global.SAIL;

    /* ---------------- 数学 ---------------- */

    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function deg2rad(d) { return d * Math.PI / 180; }
    function rad2deg(r) { return r * 180 / Math.PI; }

    function normDeg(d) {
        d = d % 360;
        if (d > 180) d -= 360;
        if (d < -180) d += 360;
        return d;
    }

    function normRad(r) {
        r = r % (Math.PI * 2);
        if (r > Math.PI) r -= Math.PI * 2;
        if (r < -Math.PI) r += Math.PI * 2;
        return r;
    }

    function dist(ax, ay, bx, by) {
        var dx = ax - bx, dy = ay - by;
        return Math.sqrt(dx * dx + dy * dy);
    }

    /* 世界方位角（0 = 北，顺时针）*/
    function bearingTo(fromX, fromY, toX, toY) {
        return rad2deg(Math.atan2(toX - fromX, -(toY - fromY)));
    }

    /* 航向单位向量与右舷单位向量 */
    function headingVec(h) { return { x: Math.sin(h), y: -Math.cos(h) }; }
    function rightVec(h) { return { x: Math.cos(h), y: Math.sin(h) }; }

    /* 按最大角速度把当前朝向转向目标 */
    function turnToward(cur, target, maxDelta) {
        var diff = normRad(target - cur);
        if (Math.abs(diff) <= maxDelta) return cur + diff;
        return cur + (diff > 0 ? maxDelta : -maxDelta);
    }

    app.Util = {
        deg2rad: deg2rad,
        dist: dist,
        headingVec: headingVec,
        rightVec: rightVec,
        rad2deg: rad2deg,
        normDeg: normDeg,
        clamp: clamp,
        turnToward: turnToward,
        normRad: normRad,
        lerp: lerp,
        bearingTo: bearingTo
    };
})(window);

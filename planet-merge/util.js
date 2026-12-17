/* 星球吞噬 · 通用计算与辅助函数 */
(function (global) {
    "use strict";

    var app = global.PLANET;

    /* ================= 工具 ================= */

    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

    function dist(ax, ay, bx, by) {
        var dx = ax - bx, dy = ay - by;
        return Math.sqrt(dx * dx + dy * dy);
    }

    function hexToRgb(hex) {
        var h = hex.replace("#", "");
        if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
        var n = parseInt(h, 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    function rgba(c, a) {
        return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
    }

    /* 与白 / 黑混合，用于球体的受光面与背光面 */
    function mix(c, target, t) {
        var r = Math.round(c.r + (target.r - c.r) * t);
        var g = Math.round(c.g + (target.g - c.g) * t);
        var b = Math.round(c.b + (target.b - c.b) * t);
        return "rgb(" + r + "," + g + "," + b + ")";
    }

    var WHITE = { r: 255, g: 255, b: 255 };
    var BLACK = { r: 8, g: 5, b: 4 };

    app.Util = {
        clamp: clamp,
        hexToRgb: hexToRgb,
        dist: dist,
        rgba: rgba,
        mix: mix,
        WHITE: WHITE,
        BLACK: BLACK
    };
})(window);

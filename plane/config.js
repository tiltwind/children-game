/* 穿云战机 · 尺寸、规则参数与关卡数据 */
(function (global) {
  "use strict";

  var app = global.Plane = {};

  /* ---------------- 基础常量 ---------------- */
  var W = 1280;
  var H = 720;
  /* ---------------- 航段配色 ---------------- */
  var ZONES = [
    { label: 'SECTOR 01 · 琥珀星云', accent: '#5fd8ff', warm: '#ffb066', planet: '#9a6a3f',
      deep: '#171009', nebA: '#6b3d1f', nebB: '#2a1a2e' },
    { label: 'SECTOR 02 · 熔金磁场', accent: '#ff9a3c', warm: '#ffd9a0', planet: '#c9873c',
      deep: '#1a0f08', nebA: '#8a4412', nebB: '#3a1410' },
    { label: 'SECTOR 03 · 紫电风暴', accent: '#b479ff', warm: '#ffa6d2', planet: '#6d5590',
      deep: '#140b18', nebA: '#3f2156', nebB: '#1a1430' },
    { label: 'SECTOR 04 · 极光深井', accent: '#3ef0c0', warm: '#a8fff0', planet: '#317f6b',
      deep: '#08130f', nebA: '#0f4438', nebB: '#0a2a3a' },
    { label: 'SECTOR 05 · 无尽航线', accent: '#ff6b74', warm: '#ffc9a8', planet: '#9a3a3a',
      deep: '#160808', nebA: '#5a1a1c', nebB: '#2a0e18' }
  ];

  app.Config = {
    ZONES: ZONES,
    H: H,
    W: W
  };
})(window);

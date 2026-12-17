/* 星球吞噬 · 数值与关卡表
   手感参数、关卡数据、质量换算全部集中在这里，逻辑代码不写死数字。
   改完关卡或 TUNE 后跑：
     node planet-merge/tools/validate-levels.js   静态校验
     node planet-merge/tools/simulate.js          离线对局，看胜率与用时 */
(function (global) {
    "use strict";

    var TUNE = {
        viewW: 1280,            // 逻辑分辨率（渲染与相机）
        viewH: 720,
        worldW: 2300,           // 星域大小，比视口大，靠相机跟随
        worldH: 1500,

        baseMass: 20,           // 半径换算基准质量
        baseRadius: 20,         // 基准质量对应的半径（像素）
        minMass: 12,            // 质量下限：饿不死，但会被越拉越开

        maxSpeed: 250,          // 基准质量的最高速（像素/秒）
        speedPow: 0.20,         // 质量越大越慢：v = maxSpeed * (baseMass/mass)^pow
        steer: 3.8,             // 速度趋近系数，越大越跟手

        drain: 0.007,           // 推进时每秒消耗自身质量的比例（大星球更费）
        gravity: 3.2,           // 引力半径 = 自身半径 × 该值
        bubblePull: 560,        // 气泡被吸引的加速度（越大吸得越干脆）

        deadzone: 26,           // 指针离玩家小于这个像素就不推进（避免原地抖）
        chaseRange: 300,        // 视野内出现可吞目标时的「锁定」半径
        chaseBoost: 1.18,       // 锁定时的最高速加成（大星球才追得上小星球）
        eatRatio: 1.3,          // 质量达到对方 1.3 倍才能吞噬
        eatDepth: 0.88,         // 对方中心要进入自己半径的多少比例才咬得住
        eatSeconds: 0.62,       // 咬住后维持多久完成吞噬（中途脱离会重置）
        bumpLoss: 0.012,        // 势均力敌硬碰硬时双方各损失的质量比例
        bumpCd: 0.8,            // 碰撞损耗的冷却

        pulseCost: 0.09,        // 引力脉冲消耗当前质量的 9%
        pulseCd: 5,             // 脉冲冷却（秒）
        pulseRange: 3.8,        // 脉冲范围 = 自身半径 × 该值
        pulseForce: 820,        // 脉冲对星球施加的速度增量基准

        bubbleMin: 5,           // 单颗气泡的质量区间
        bubbleMax: 11,
        bubbleDrift: 14,        // 气泡自然漂移速度
        maxBubbles: 70,         // 场上气泡上限（防止后期卡顿）
        bubbleGravity: 0.92,    // 气泡进入半径 92% 即被吸收
        bubbleRate: 2.0,        // 每秒新气泡数（关卡可用 rate 覆盖）
        bubbleCap: 46,          // 场上气泡上限

        /* ---- 星核（据点）---- */
        nodeRadius: 38,         // Lv1 节点的视觉半径，每升一级 +5
        nodeCap: [0, 60, 100, 150],     // 各等级驻军上限
        nodeRate: [0, 1.05, 1.85, 3.0], // 各等级每秒产出（Lv1 起步就比吃气泡稳定）
        upgradeCost: [0, 45, 95],       // 升到下一级需要消耗的驻军
        absorbRange: 205,       // 本体在这个距离内自动汲取驻军
        absorbRate: 9,          // 每秒汲取多少质量
        bodyCapture: 1.15,      // 本体压上节点：质量需达到守军的 1.15 倍
        bodyCaptureTime: 0.85,  // 压制多久完成占领
        bodyCaptureCost: 0.55,  // 占领时本体要消耗守军质量的这个比例

        /* ---- 舰队（投送）---- */
        fleetSpeed: 330,        // 舰队飞行速度（像素/秒），有飞行时间才有拦截与偷家
        fleetMin: 6,            // 少于这个数派不出去
        fleetWear: 0.75,        // 进攻失败时，守军损失的（进攻方质量 × 该系数）

        /* ---- 重生与失败 ---- */
        rebirthMass: 50,        // 核心被吞后，在自家最大节点重生的质量
        rebirthCost: 0.6,       // 重生要从该节点抽走的驻军比例
        rebirthShield: 2.2,     // 重生后无敌时间（秒）

        /* ---- 星潮：让后期「上限卡死」的僵局总能被打破 ---- */
        tideEvery: 45,          // 每 45 秒来一次星潮
        tideGain: 0.22,         // 每次全场驻军上限 +22%
        tideMax: 3,             // 最多三波
        atkEdge: 0.85,          // 进攻方有备而来：守军按 85% 计入防御

        /* ---- AI ---- */
        aiThink: 2.2,           // 战略层决策间隔
        aiSendRatio: 0.7        // AI 出兵时抽走驻军的比例
    };

    /* ---- 数学层：把游戏里本来就存在的数字关系，直接写成算式给小朋友看 ----
       这里只放「显示口径」，不参与任何战斗与产出计算。 */
    var MATH = {
        capSegments: 10     // 星核上限条切成 10 格，一格 = 上限的十分之一
    };

    /* 五方的固定配色：玩家金，其余青 / 珊瑚 / 冰蓝 / 玫瑰 */
    var COLORS = {
        player: "#ffd27a",
        teal: "#5fe0c4",
        coral: "#ff8d6b",
        ice: "#9dc4ff",
        rose: "#f2a0b5"
    };

    var FACTION = [COLORS.player, COLORS.teal, COLORS.coral, COLORS.ice];

    /* 节点速记：N(x, y, 归属, 驻军, 等级)
       归属：null 中立 / "me" 玩家 / "ai0" 第一个 AI / "ai1" 第二个 … */
    function N(x, y, owner, garrison, level) {
        return { x: x, y: y, owner: owner, garrison: garrison || 0, level: level || 1 };
    }

    /* 八关：全部是「星域经营」，从占点到培育到多方混战逐层加码
       - 第 1~3 关各教一个动作：占点 / 投送 / 培育
       - 第 4 关起出现双线压力，第 5 关教偷家
       - 第 6 关比产能，第 7 关三方制衡，第 8 关四家全开 + 收缩星云 */
    var LEVELS = [
        {
            no: 1, name: "立足", sub: "先占下两颗无主星核，星域就是你的",
            tip: "带着本体压上去，质量够就能接管星核；星核会一直给你产兵。",
            playerMass: 36,
            nodes: [
                N(640, 760, "me", 30),
                N(1180, 540, null, 14),
                N(1180, 980, null, 14)
            ],
            links: [[0, 1], [0, 2], [1, 2]],
            ais: [],
            par: 60, par2: 40
        },
        {
            no: 2, name: "投送", sub: "隔着一大片虚空，把兵送过去",
            tip: "点自己的星核 → 点「投送」→ 点相邻的目标星核，舰队会沿航道飞过去。",
            playerMass: 40,
            nodes: [
                N(560, 520, "me", 34),
                N(1020, 760, null, 16),
                N(1480, 520, null, 16),
                N(1880, 820, "ai0", 26)
            ],
            links: [[0, 1], [1, 2], [2, 3], [1, 3]],
            ais: [
                { mass: 45, skill: 0.25, persona: "grazer", name: "青岚", color: COLORS.teal }
            ],
            par: 95, par2: 65
        },
        {
            no: 3, name: "培育", sub: "硬啃啃不动，得先把星核养起来",
            tip: "两颗守卫星要 46 兵，先按空格旁按钮或 E 把母星升到 2 级，产能翻倍再推。",
            playerMass: 42,
            nodes: [
                N(580, 760, "me", 32),
                N(1080, 460, null, 46),
                N(1080, 1060, null, 46),
                N(1760, 760, "ai0", 26)
            ],
            links: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3]],
            ais: [
                { mass: 50, skill: 0.3, persona: "hunter", name: "赤砂", color: COLORS.coral }
            ],
            par: 125, par2: 88
        },
        {
            no: 4, name: "双线", sub: "两头都要顾，去哪边都是取舍",
            tip: "别把兵全压在一侧，另一边空了就会被顺手拿走。",
            playerMass: 46,
            nodes: [
                N(560, 460, "me", 30),
                N(980, 900, "me", 18),
                N(1420, 460, null, 24),
                N(1880, 940, "ai0", 24),
                N(1180, 1240, null, 22)
            ],
            links: [[0, 1], [1, 2], [2, 3], [1, 4], [4, 3], [0, 2]],
            ais: [
                { mass: 52, skill: 0.28, persona: "grazer", name: "青岚", color: COLORS.teal }
            ],
            par: 125, par2: 90
        },
        {
            no: 5, name: "偷家", sub: "它把兵全派出去了，家里是空的",
            tip: "对手出兵后母星驻军会掉一大截——那才是压上去的时候。",
            playerMass: 46,
            nodes: [
                N(620, 900, "me", 32),
                N(1100, 520, "me", 16),
                N(1100, 1280, null, 18),
                N(1620, 900, "ai0", 26),
                N(2060, 540, null, 20)
            ],
            links: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [1, 2]],
            ais: [
                { mass: 52, skill: 0.30, persona: "hunter", name: "赤砂", color: COLORS.coral }
            ],
            par: 100, par2: 70
        },
        {
            no: 6, name: "产能", sub: "谁先攒出第二条产线，谁后半场就赢",
            tip: "中立星核不产兵，多占一颗就多一条产线，别只盯着打仗。",
            playerMass: 50,
            nodes: [
                N(600, 760, "me", 30),
                N(1050, 380, null, 20),
                N(1050, 1140, null, 20),
                N(1500, 760, "ai0", 26),
                N(1950, 380, "ai1", 26),
                N(1950, 1140, null, 24)
            ],
            links: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 5], [1, 2]],
            ais: [
                { mass: 50, skill: 0.35, persona: "grazer", name: "青岚", color: COLORS.teal },
                { mass: 55, skill: 0.4, persona: "hunter", name: "冰蓝", color: COLORS.ice }
            ],
            par: 320, par2: 240
        },
        {
            no: 7, name: "三方", sub: "谁先动手，谁就被另外两家吃掉",
            tip: "让两家先互相消耗。你打得越早，越容易被剩下那家收走。",
            playerMass: 54,
            nodes: [
                N(500, 760, "me", 30),
                N(960, 400, "me", 22),
                N(960, 1120, null, 20),
                N(1450, 760, null, 30),
                N(1900, 400, "ai0", 26),
                N(1900, 1120, "ai1", 26)
            ],
            links: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [1, 2], [4, 5]],
            ais: [
                { mass: 55, skill: 0.4, persona: "grazer", name: "青岚", color: COLORS.teal },
                { mass: 60, skill: 0.45, persona: "hunter", name: "赤砂", color: COLORS.coral }
            ],
            par: 280, par2: 200
        },
        {
            no: 8, name: "终局", sub: "四家争一片正在收缩的星域",
            tip: "星云在缩，外圈的星核会掉驻军。别守边角，往中心挤。",
            playerMass: 58,
            nodes: [
                N(480, 760, "me", 34),
                N(900, 360, "me", 24),
                N(900, 1160, "me", 16),
                N(1330, 760, null, 34),
                N(1760, 360, "ai0", 26),
                N(1760, 1160, "ai1", 26),
                N(2120, 760, "ai2", 30)
            ],
            links: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [1, 2]],
            shrink: { delay: 45, speed: 9, from: 780, min: 640 },
            ais: [
                { mass: 55, skill: 0.4, persona: "grazer", name: "青岚", color: COLORS.teal },
                { mass: 65, skill: 0.5, persona: "hunter", name: "赤砂", color: COLORS.coral },
                { mass: 70, skill: 0.55, persona: "hunter", name: "冰蓝", color: COLORS.ice }
            ],
            par: 285, par2: 205
        }
    ];

    /* 质量 → 半径：视觉上先长得快、后长得慢，但质量始终线性可比 */
    function radiusOf(mass) {
        return TUNE.baseRadius * Math.sqrt(Math.max(mass, 1) / TUNE.baseMass);
    }

    /* 质量 → 最高速：小星球灵活，大星球笨重 */
    function speedOf(mass) {
        if (mass <= TUNE.baseMass) return TUNE.maxSpeed;
        return TUNE.maxSpeed * Math.pow(TUNE.baseMass / mass, TUNE.speedPow);
    }

    function nodeRadius(level) {
        return TUNE.nodeRadius + (level - 1) * 5;
    }

    global.PLANET = global.PLANET || {};
    global.PLANET.TUNE = TUNE;
    global.PLANET.MATH = MATH;
    global.PLANET.COLORS = COLORS;
    global.PLANET.FACTION = FACTION;
    global.PLANET.LEVELS = LEVELS;
    global.PLANET.radiusOf = radiusOf;
    global.PLANET.speedOf = speedOf;
    global.PLANET.nodeRadius = nodeRadius;
})(window);
/* 游戏：下落块、判定、结算 */
/* ---------- 游戏 ---------- */
/* sprint = true 时进 60 秒冲刺：不消耗练习券、没有目标分、速度一路加快 */
function startGame(levelId, sprint) {
    var level = LEVELS.filter(function (l) { return l.id === levelId; })[0];
    if (!level) return;
    sprint = !!sprint;
    if (!sprint) {
        if (st.tokens < 1) { toast('还没有练习券，先完成一遍练习再来。', true); return; }
        st.tokens -= 1;
    }
    if (sprint) {
        if (window.GameLimit && window.GameLimit.status && window.GameLimit.status('typing').locked) {
            toast('本轮已经玩满 5 次了，先去别的游戏转一圈。', true);
            return;
        }
    }
    save();
    S.selected = level.id;
    renderMap();

    S.level = level;
    var g = level.game;
    gm = {
        level: level, mode: g.mode, sprint: sprint,
        target: sprint ? 0 : g.target,
        score: 0, combo: 0, maxCombo: 0, maxMult: 1,
        lives: sprint ? SPRINT.lives : g.lives,
        maxLives: sprint ? SPRINT.lives : g.lives,
        time: sprint ? SPRINT.time : g.time, elapsed: 0, active: true, paused: false,
        objects: [], spawnTimer: 0.5, hits: 0, errors: 0, misses: 0, chars: 0,
        lockedId: null, fieldW: 0, fieldH: 0, nextId: 1, maxObjs: g.mode === 'words' ? 3 : 4
    };
    els.gameOverlay.hidden = true;
    els.gameOverlay.innerHTML = '';
    els.pracOverlay.hidden = true;
    els.pracOverlay.innerHTML = '';
    els.field.classList.remove('is-shake', 'is-warn', 'is-fire');
    els.fieldTip.hidden = false;
    els.fieldTip.textContent = sprint
        ? '60 秒冲刺：连击别断，5 连击就双倍'
        : (g.mode === 'words' ? '看清楚整个单词，连着敲' : '看清字母，按对应的键');
    Array.prototype.forEach.call(els.field.querySelectorAll('.fall-obj, .fall-word, .float-score'), function (n) { n.remove(); });
    buildGameKeys();
    showScreen('game');
    measureField();
    updateGameHud(true);
}

function measureField() {
    if (!gm) return;
    gm.fieldW = els.field.clientWidth;
    gm.fieldH = els.field.clientHeight;
}

function buildGameKeys() {
    var uniq = [];
    S.level.keys.forEach(function (k) { var n = S.level.caps ? k : lv(k); if (uniq.indexOf(n) < 0) uniq.push(n); });
    /* 按真实键盘的左右顺序排，两只手的键不会混在一起 */
    uniq.sort(function (a, b) {
        var ia = KB_ORDER.hasOwnProperty(lv(a)) ? KB_ORDER[lv(a)] : 999;
        var ib = KB_ORDER.hasOwnProperty(lv(b)) ? KB_ORDER[lv(b)] : 999;
        return ia - ib;
    });
    els.gameKeys.innerHTML = uniq.map(function (k) {
        var hand = HAND[lv(k)] || ['左手', '食指'];
        return '<button class="kb-key ' + (hand[0] === '左手' ? 'is-left' : 'is-right') + '" type="button" data-gkey="' + k + '">' + k.toUpperCase() + '</button>';
    }).join('');
    Array.prototype.forEach.call(els.gameKeys.querySelectorAll('[data-gkey]'), function (b) {
        b.addEventListener('click', function () { inputGame(b.getAttribute('data-gkey')); });
    });
}

function spawnObject() {
    var g = gm.level.game;
    var lanes = gm.mode === 'words' ? 3 : 5;
    var lane = Math.floor(Math.random() * lanes);
    var text;
    if (gm.mode === 'words') {
        var onScreen = gm.objects.map(function (o) { return o.text; });
        var pool = S.level.words.filter(function (w) { return onScreen.indexOf(w) < 0; });
        text = pick(pool.length ? pool : S.level.words);
    } else {
        var used = gm.objects.map(function (o) { return lv(o.text); });
        var free = S.level.keys.filter(function (k) { return used.indexOf(lv(k)) < 0; });
        text = pick(free.length ? free : S.level.keys);
    }

    var el = document.createElement('div');
    var gold = gm.sprint && Math.random() < SPRINT.goldChance;
    el.className = gm.mode === 'words' ? 'fall-word' + (text.length > 7 ? ' is-long' : '') : 'fall-obj';
    if (gold) el.className += ' is-gold';
    el.textContent = text;
    els.field.appendChild(el);

    var o = {
        id: gm.nextId++,
        text: text,
        typed: 0,
        gold: gold,
        el: el,
        x: gm.fieldW * (lane + 0.5) / lanes,
        y: -50,
        dead: false
    };
    gm.objects.push(o);
    paintObj(o);
}

function moveObj(o) {
    o.el.style.transform = 'translate(' + o.x + 'px, ' + o.y + 'px) translateX(-50%)';
}

function paintObj(o) {
    if (gm.mode === 'words') {
        o.el.innerHTML = '<span class="done">' + o.text.slice(0, o.typed).toUpperCase() + '</span>' + o.text.slice(o.typed).toUpperCase();
    }
    moveObj(o);
}

function updateGame(dt) {
    var g = gm.level.game;
    gm.elapsed += dt;
    gm.time -= dt;
    gm.spawnTimer -= dt;

    if (gm.time <= 0) {
        gm.time = 0;
        updateGameHud();
        endGame(gm.sprint ? false : gm.score >= gm.target);
        return;
    }

    var speed, spawnGap;
    if (gm.sprint) {
        /* 冲刺：速度从 0.92 倍爬升到 1.75 倍，出现间隔一路缩短，越到后面越密 */
        var p = Math.min(1, gm.elapsed / SPRINT.time);
        speed = g.speed * (SPRINT.speedStart + (SPRINT.speedEnd - SPRINT.speedStart) * p);
        spawnGap = g.spawn * (1 - SPRINT.spawnShrink * p);
    } else {
        speed = g.speed + g.ramp * gm.elapsed;
        spawnGap = g.spawn;
    }
    if (gm.spawnTimer <= 0 && gm.objects.length < gm.maxObjs) {
        spawnObject();
        gm.spawnTimer = spawnGap;
    }

    for (var i = 0; i < gm.objects.length; i++) {
        var o = gm.objects[i];
        if (o.dead) continue;
        o.y += speed * dt;
        if (o.y > gm.fieldH - 30) {
            missObject(o);
            if (!gm.active) return;
        } else {
            moveObj(o);
        }
    }
    gm.objects = gm.objects.filter(function (o) { return !o.dead; });

    els.field.classList.toggle('is-warn', gm.time < 10);
    els.field.classList.toggle('is-fire', gm.sprint && comboMult(gm.combo) >= 3);
    updateGameHud();
}

function missObject(o) {
    o.dead = true;
    o.el.remove();
    /* 漏掉的字母也算一次弱键：说明这个键还没形成肌肉记忆 */
    trackKeyError(o.text.charAt(o.typed));
    gm.lives--;
    gm.combo = 0;
    gm.misses++;
    if (gm.lockedId === o.id) gm.lockedId = null;
    sfx('error');
    els.field.classList.remove('is-shake');
    void els.field.offsetWidth;
    els.field.classList.add('is-shake');
    updateGameHud();
    if (gm.lives <= 0) endGame(false);
}

function hitObject(o, points) {
    o.dead = true;
    o.el.classList.add('is-hit');
    setTimeout(function () { o.el.remove(); }, 280);
    gm.hits++;
    gm.combo++;
    /* 冲刺模式：连击倍率 × 金块加倍，分数滚得比闯关快得多 */
    var mult = 1;
    if (gm.sprint) {
        mult = comboMult(gm.combo);
        if (mult > gm.maxMult) gm.maxMult = mult;
    }
    if (o.gold) mult *= SPRINT.goldMult;
    points = Math.round(points * mult);
    gm.score += points;
    if (gm.combo > gm.maxCombo) gm.maxCombo = gm.combo;
    gm.chars += o.text.length;
    sfx('hit');
    var rect = els.field.getBoundingClientRect();
    var colors = o.gold
        ? ['#f6d27a', '#fff1c9', '#e3a95c']
        : ['#f2dcb4', '#7fbfa1', '#d9b477'];
    burst(rect.left + o.x, rect.top + o.y + 20, o.gold ? 16 : 8, o.gold ? 130 : 90, colors);
    floatScore(o.x, o.y, '+' + points + (mult > 1 ? ' ×' + mult : ''));
    updateGameHud();
    if (!gm.sprint && gm.score >= gm.target) endGame(true);
}

function floatScore(x, y, text) {
    var el = document.createElement('span');
    el.className = 'float-score';
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    els.field.appendChild(el);
    setTimeout(function () { el.remove(); }, 750);
}

function comboPoints() {
    return 10 + Math.min(gm.combo, 8) * 2;
}

function inputGame(ch) {
    if (!gm || !gm.active || gm.paused) return;
    var key = S.level.caps ? ch : lv(ch);
    trackKeys(1);

    if (gm.mode === 'words') {
        var locked = null;
        if (gm.lockedId != null) {
            locked = gm.objects.filter(function (o) { return o.id === gm.lockedId && !o.dead; })[0] || null;
        }
        if (!locked) {
            var cands = gm.objects.filter(function (o) { return !o.dead && o.text.charAt(0) === key; });
            if (cands.length) {
                cands.sort(function (a, b) { return b.y - a.y; });
                locked = cands[0];
                gm.lockedId = locked.id;
            }
        }
        if (!locked) { gameError(); return; }
        var want = locked.text.charAt(locked.typed);
        if (want !== key) { gameError(); return; }

        locked.typed++;
        sfx('key');
        if (locked.typed >= locked.text.length) {
            var pts = 20 + locked.text.length * 8 + Math.min(gm.combo, 6) * 4;
            gm.lockedId = null;
            hitObject(locked, pts);
        } else {
            paintObj(locked);
            gm.hits++;
            var partMult = gm.sprint ? comboMult(gm.combo + 1) : 1;
            if (partMult > gm.maxMult) gm.maxMult = partMult;
            gm.score += Math.round(comboPoints() * partMult);
            gm.combo++;
            if (gm.combo > gm.maxCombo) gm.maxCombo = gm.combo;
            updateGameHud();
            if (!gm.sprint && gm.score >= gm.target) endGame(true);
        }
        return;
    }

    var target = gm.objects.filter(function (o) {
        if (o.dead) return false;
        return S.level.caps ? o.text === key : lv(o.text) === key;
    });
    if (!target.length) { gameError(); return; }
    target.sort(function (a, b) { return b.y - a.y; });
    hitObject(target[0], comboPoints());
}

function gameError() {
    gm.errors++;
    gm.combo = 0;
    sfx('error');
    /* 记下「本来该按的键」：攒够次数就能在成长档案里开弱键特训 */
    var intended = null;
    if (gm.mode === 'words') {
        var locked = gm.objects.filter(function (o) { return o.id === gm.lockedId && !o.dead; })[0];
        if (locked) intended = locked.text.charAt(locked.typed);
    } else {
        var live = gm.objects.filter(function (o) { return !o.dead; });
        live.sort(function (a, b) { return b.y - a.y; });
        if (live.length) intended = live[0].text;
    }
    if (intended) trackKeyError(intended);
    els.fieldTip.hidden = false;
    els.fieldTip.textContent = S.level.caps ? '打错了，大写要按住 Shift' : (gm.sprint ? '连击断了，慢半拍再追' : '打错了，看清字母再按');
    clearTimeout(gm.tipTimer);
    gm.tipTimer = setTimeout(function () {
        if (gm && gm.active) {
            els.fieldTip.hidden = true;
        }
    }, 1200);
    updateGameHud();
}

var hudAt = 0;
function updateGameHud(force) {
    if (!gm) return;
    var now = performance.now();
    if (!force && now - hudAt < 120) return;
    hudAt = now;
    els.gScore.textContent = gm.score;
    els.gCombo.textContent = gm.combo;
    els.gTime.textContent = Math.ceil(gm.time) + 's';
    if (gm.sprint) {
        /* 冲刺模式没有目标分，进度条改成「离下一档倍率还有多远」 */
        var mult = comboMult(gm.combo);
        els.gGoalBar.style.width = (tierProgress(gm.combo) * 100) + '%';
        els.gGoalText.textContent = '×' + mult + ' 倍 · 连击 ' + gm.combo;
    } else {
        els.gGoalBar.style.width = Math.min(100, gm.score / gm.target * 100) + '%';
        els.gGoalText.textContent = gm.score + ' / ' + gm.target;
    }
    var hearts = '';
    for (var i = 0; i < gm.maxLives; i++) {
        hearts += '<span' + (i < gm.lives ? '' : ' class="off"') + '>' + HEART + '</span>';
    }
    els.gLives.innerHTML = hearts;
}

function endGame(success) {
    if (!gm || !gm.active) return;
    gm.active = false;
    /* 一关结束就记一次完整游戏（通关或没达标都算）：一轮里满 5 次后本游戏本轮禁用。
       60 秒冲刺也是一局，同样计入限次。 */
    if (window.GameLimit) window.GameLimit.count('typing');
    els.fieldTip.hidden = true;
    els.field.classList.remove('is-warn', 'is-fire');
    var level = gm.level;
    var sprint = !!gm.sprint;
    var score = gm.score;
    var acc = gm.hits + gm.errors ? Math.round(gm.hits / (gm.hits + gm.errors) * 100) : 100;
    var cpm = Math.round(gm.chars / Math.max(0.6, gm.elapsed / 60000));

    gm.objects.forEach(function (o) { if (o.el) o.el.remove(); });
    gm.objects = [];

    var lvSt = st.levels[level.id];
    var prevBest = lvSt.gameBest;
    var prevSprint = lvSt.sprintBest || 0;
    var isBest = !sprint && score > prevBest;
    var sprintBest = sprint && score > prevSprint;
    var stars = (!sprint && success) ? (score >= gm.target * 2 ? 3 : (score >= gm.target * 1.5 ? 2 : 1)) : 0;

    st.totalScore += score;
    st.totalGames++;
    daily().score += score;
    daily().game++;
    lvSt.gameCount++;
    if (sprint) {
        lvSt.sprintCount = (lvSt.sprintCount || 0) + 1;
        lvSt.sprintBest = Math.max(prevSprint, score);
    } else {
        lvSt.gameBest = Math.max(prevBest, score);
        if (stars > lvSt.stars) lvSt.stars = stars;
    }
    var firstClear = !sprint && success && !lvSt.completed;
    if (!sprint && success) lvSt.completed = true;
    st.bestCombo = Math.max(st.bestCombo, gm.maxCombo);
    st.bestMult = Math.max(st.bestMult || 1, gm.maxMult || 1);
    st.bestCpm = Math.max(st.bestCpm, cpm);

    var gainedXp = Math.max(8, Math.floor(score / 10)) + (!sprint && success ? 40 : 0) + (!sprint && success && level.review ? 30 : 0);
    addXp(gainedXp);

    save();
    renderMap();
    checkBadges({
        perfect: !sprint && success && gm.errors === 0,
        sprint: sprint,
        maxMult: gm.maxMult || 1,
        sprintScore: sprint ? score : 0
    });

    if (sprint) {
        var spPraise = pick(sprintBest ? PRAISE.sprintBest : PRAISE.sprint);
        els.gameOverlay.hidden = false;
        els.gameOverlay.innerHTML =
            '<div class="result-body">' +
            '<span class="result-kicker">60 秒冲刺 · 第 ' + level.no + ' 关内容</span>' +
            '<h3 class="result-title">' + (sprintBest ? '新纪录 ' + score + ' 分！' : score + ' 分') + '</h3>' +
            '<p class="result-praise">' + spPraise + '</p>' +
            '<div class="result-grid">' +
            '<div><b>' + score + '</b><span>本局得分</span></div>' +
            '<div><b>×' + (gm.maxMult || 1) + '</b><span>最高倍率</span></div>' +
            '<div><b>' + acc + '%</b><span>准确率</span></div>' +
            '</div>' +
            '<p class="result-best">本关冲刺最佳 ' + lvSt.sprintBest + ' 分 · 第 ' + lvSt.sprintCount + ' 次冲刺</p>' +
            '<div class="result-actions">' +
            '<button class="btn is-primary" type="button" data-action="sprint" data-level="' + level.id + '">再来 60 秒</button>' +
            '<button class="btn" type="button" data-action="practice" data-level="' + level.id + '">按这关的内容练一遍</button>' +
            '<button class="btn" type="button" data-action="map">返回地图</button>' +
            '</div>' +
            '</div>';
        return;
    }

    if (success) {
        sfx('win');
        setTimeout(celebrate, 120);
    }

    var praise = success
        ? pick(level.review ? PRAISE.boss.concat(isBest ? PRAISE.best : []) : (isBest ? PRAISE.win.concat(PRAISE.best) : PRAISE.win))
        : pick(PRAISE.fail);
    var starHtml = '';
    if (success) {
        starHtml = '<div class="stars-row">' + [0, 1, 2].map(function (i) {
            return starSvg(i < stars);
        }).join('') + '</div>';
    }

    var nextLevel = LEVELS[LEVELS.indexOf(level) + 1];
    els.gameOverlay.hidden = false;
    els.gameOverlay.innerHTML =
        '<div class="result-body">' +
        '<span class="result-kicker">' + (success ? '第 ' + level.no + ' 关 · ' + (level.review ? '总结关通关' : '通关') : '第 ' + level.no + ' 关 · 差一点') + '</span>' +
        '<h3 class="result-title">' + (success ? (level.review ? '总结关拿下！' : (isBest ? '新纪录！' : '这一关过了')) : '就差这一点点') + '</h3>' +
        starHtml +
        '<p class="result-praise">' + praise + '</p>' +
        '<div class="result-grid">' +
        '<div><b>' + score + '</b><span>本局得分</span></div>' +
        '<div><b>' + acc + '%</b><span>准确率</span></div>' +
        '<div><b>' + gm.maxCombo + '</b><span>最长连击</span></div>' +
        '</div>' +
        '<div class="result-actions">' +
        (success && nextLevel && st.levels[level.id].completed ? '<button class="btn is-primary" type="button" data-action="nextLevel" data-level="' + nextLevel.id + '">去第 ' + nextLevel.no + ' 关</button>' : '') +
        '<button class="btn' + (success ? '' : ' is-primary') + '" type="button" data-action="practice" data-level="' + level.id + '">' + (success ? '再练一遍' : '去练习换券') + '</button>' +
        '<button class="btn" type="button" data-action="map">返回地图</button>' +
        '</div>' +
        '</div>';

    if (firstClear && nextLevel) {
        setTimeout(function () { toast('第 ' + nextLevel.no + ' 关已解锁：' + nextLevel.name); }, 280);
    }
}

function togglePause() {
    if (!gm || !gm.active) return;
    gm.paused = !gm.paused;
    if (gm.paused) {
        els.gameOverlay.hidden = false;
        els.gameOverlay.innerHTML =
            '<div class="result-body">' +
            '<span class="result-kicker">暂停</span>' +
            '<h3 class="result-title">手先歇一下</h3>' +
            '<p class="result-praise">继续的话，字母会从刚才的位置接着往下走。</p>' +
            '<div class="result-actions">' +
            '<button class="btn is-primary" type="button" data-action="resume">继续</button>' +
            '<button class="btn" type="button" data-action="quitGame">放弃这一局</button>' +
            '</div></div>';
    } else {
        els.gameOverlay.hidden = true;
        els.gameOverlay.innerHTML = '';
    }
}

/* ---------- 全站强制休息 ---------- */
var pcPausedGame = false;
var pcPracticeAt = 0;

document.addEventListener('playclock:breakstart', function () {
    if (S.screen === 'game' && gm && gm.active && !gm.paused) {
        pcPausedGame = true;
        togglePause();
    }
    if (S.screen === 'practice' && pr && !pr.done) {
        pcPracticeAt = Date.now();
    }
});

document.addEventListener('playclock:breakend', function () {
    if (pcPausedGame) {
        pcPausedGame = false;
        if (gm && gm.active && gm.paused) togglePause();
    }
    if (pcPracticeAt) {
        if (pr && pr.start) pr.start += Date.now() - pcPracticeAt;
        pcPracticeAt = 0;
    }
});


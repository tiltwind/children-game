/* 星球吞噬 · 音效与背景音（全部 WebAudio 现场合成，不依赖音频文件）
   首次用户交互后才能启动 AudioContext（浏览器自动播放策略）。 */
(function (global) {
    "use strict";

    var AC = null;
    var master = null;
    var sfxGain = null;
    var musicGain = null;
    var sfxOn = true;
    var musicOn = true;
    var bellStep = 0;
    var musicClock = 0;

    /* 五声音阶：吸收气泡时按连击数往上爬，越吃越亮 */
    var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    var PAD = [130.81, 146.83, 174.61, 196.0];   // C3 D3 F3 G3，低调铺底

    function ensure() {
        if (AC) return true;
        var Ctor = global.AudioContext || global.webkitAudioContext;
        if (!Ctor) return false;
        try {
            AC = new Ctor();
            master = AC.createGain();
            master.gain.value = 0.9;
            master.connect(AC.destination);
            sfxGain = AC.createGain();
            sfxGain.gain.value = 0.5;
            sfxGain.connect(master);
            musicGain = AC.createGain();
            musicGain.gain.value = 0.22;
            musicGain.connect(master);
        } catch (e) {
            AC = null;
            return false;
        }
        return true;
    }

    function resume() {
        if (!ensure()) return;
        if (AC.state === "suspended") AC.resume();
    }

    function now() {
        return AC ? AC.currentTime : 0;
    }

    /* 单个振荡器音符：slideTo 用于滑音，dur 秒后自然衰减 */
    function tone(freq, dur, type, gain, delay, slideTo, dest) {
        if (!AC || !sfxOn) return;
        var t0 = now() + (delay || 0);
        var osc = AC.createOscillator();
        var g = AC.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, t0);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(slideTo, 1), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(gain || 0.1, 0.0002), t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g);
        g.connect(dest || sfxGain);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
    }

    /* 噪声：用于吞噬爆裂、脉冲、碰撞 */
    function noise(dur, gain, freq, q, delay) {
        if (!AC || !sfxOn) return;
        var t0 = now() + (delay || 0);
        var len = Math.max(1, Math.floor(AC.sampleRate * dur));
        var buf = AC.createBuffer(1, len, AC.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) {
            data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        }
        var src = AC.createBufferSource();
        src.buffer = buf;
        var bp = AC.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = freq || 700;
        bp.Q.value = q || 1.1;
        var g = AC.createGain();
        g.gain.setValueAtTime(gain || 0.12, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(bp);
        bp.connect(g);
        g.connect(sfxGain);
        src.start(t0);
    }

    function play(name, opt) {
        if (!ensure()) return;
        if (AC.state === "suspended") AC.resume();
        var k = opt || {};
        switch (name) {
            case "absorb":
                /* 连击越高音越高，第八级封顶，避免刺耳 */
                var idx = Math.min(k.step || 0, PENTA.length - 1);
                tone(PENTA[idx], 0.16, "sine", 0.10);
                tone(PENTA[idx] * 2, 0.09, "triangle", 0.028, 0.01);
                break;
            case "grow":
                tone(180, 0.34, "sine", 0.13, 0, 96);
                noise(0.18, 0.05, 420, 0.8);
                break;
            case "devour":
                tone(240, 0.5, "sine", 0.16, 0, 62);
                tone(120, 0.55, "triangle", 0.10, 0.02, 48);
                noise(0.45, 0.16, 520, 0.7);
                noise(0.28, 0.10, 1800, 1.4, 0.04);
                break;
            case "bump":
                noise(0.16, 0.10, 260, 0.9);
                tone(96, 0.14, "square", 0.05, 0, 70);
                break;
            case "pulse":
                noise(0.42, 0.14, 900, 0.6);
                tone(320, 0.42, "sine", 0.10, 0, 60);
                break;
            case "danger":
                tone(440, 0.12, "square", 0.035);
                tone(440, 0.12, "square", 0.035, 0.16);
                break;
            case "send":
                tone(480, 0.2, "triangle", 0.06, 0, 940);
                noise(0.18, 0.05, 1500, 0.6);
                break;
            case "capture":
                [392, 587.33, 784].forEach(function (f, i) {
                    tone(f, 0.24, "triangle", 0.08, i * 0.05);
                });
                noise(0.22, 0.06, 900, 0.7);
                break;
            case "upgrade":
                tone(660, 0.14, "sine", 0.09);
                tone(990, 0.22, "sine", 0.07, 0.08);
                break;
            case "click":
                tone(720, 0.07, "triangle", 0.06);
                break;
            case "win":
                [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
                    tone(f, 0.5, "triangle", 0.11, i * 0.11);
                });
                tone(261.63, 1.2, "sine", 0.10, 0.1);
                break;
            case "lose":
                [440, 392, 330, 262].forEach(function (f, i) {
                    tone(f, 0.42, "sine", 0.10, i * 0.13, f * 0.94);
                });
                break;
            case "unlock":
                tone(660, 0.18, "triangle", 0.09);
                tone(990, 0.28, "triangle", 0.08, 0.1);
                break;
        }
    }

    /* 背景音：低频铺底 + 偶尔一声钟琴，每 2.4 秒推进一步。
       由主循环调用，暂停 / 结算时自然不再推进。 */
    function tickMusic(dt) {
        if (!AC || !musicOn || AC.state !== "running") return;
        musicClock += dt;
        if (musicClock < 2.4) return;
        musicClock = 0;
        var chord = PAD[bellStep % PAD.length];
        var t0 = now();
        var osc = AC.createOscillator();
        var g = AC.createGain();
        osc.type = "sine";
        osc.frequency.value = chord;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);
        osc.connect(g);
        g.connect(musicGain);
        osc.start(t0);
        osc.stop(t0 + 2.7);
        /* 每两拍点一声高音，像远处的星尘 */
        if (bellStep % 4 === 0) {
            var b = AC.createOscillator();
            var bg = AC.createGain();
            b.type = "triangle";
            b.frequency.value = 1046.5;
            bg.gain.setValueAtTime(0.0001, t0 + 0.5);
            bg.gain.exponentialRampToValueAtTime(0.045, t0 + 0.56);
            bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);
            b.connect(bg);
            bg.connect(musicGain);
            b.start(t0 + 0.5);
            b.stop(t0 + 2);
        }
        bellStep++;
    }

    global.PLANET = global.PLANET || {};
    global.PLANET.Audio = {
        resume: resume,
        play: play,
        tickMusic: tickMusic,
        setSfx: function (on) { sfxOn = !!on; },
        setMusic: function (on) { musicOn = !!on; },
        isSfxOn: function () { return sfxOn; },
        isMusicOn: function () { return musicOn; }
    };
})(window);
(function (I) {
    "use strict";
    let context, beat = 0;
    const tune = [392,494,587,740,659,587,494,440,330,392,494,587,523,494,440,330];
    function start() {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        if (!context) context = new Audio();
        if (context.state === "suspended") context.resume();
    }
    function note(f, delay, volume) {
        if (!context) return;
        const t = context.currentTime + delay;
        const o = context.createOscillator(), g = context.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(volume, t+0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, t+0.68);
        o.connect(g).connect(context.destination);
        o.start(t);
        o.stop(t+0.7);
    }
    function play(name) {
        const sounds = { move:[660], try:[392,330], good:[523,659,784], win:[523,659,784,1047,1318] };
        sounds[name].forEach((f,i)=>note(f,i*0.12,0.105));
    }
    function chime(i,delay=0) {
        const f = [392,440,494,523,587,659,740,784,988][i];
        note(f,delay,0.11);
        note(2*f,delay,0.028);
    }
    I.audio = { start, play, chime, beat:()=>note(tune[beat++%tune.length],0,0.028) };
})(window.Island);

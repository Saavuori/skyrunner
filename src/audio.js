// ---------- sound ----------
export let ac = null, eng, eng2, engGain, horn, hornGain, rainGain = null, windGain = null, windF = null, surfGain = null, hullGain = null, skiGain = null, skiF = null, roarGain = null;
export function startAudio() {
    try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        ac.resume();
        if (!eng) {
            eng = ac.createOscillator(); eng.type = "sawtooth";
            const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 380;
            engGain = ac.createGain(); engGain.gain.value = 0;
            eng.connect(f).connect(engGain).connect(ac.destination); eng.start();
            // a second voice an octave and a fifth up gives the engine its bark
            eng2 = ac.createOscillator(); eng2.type = "square"; const g2 = ac.createGain(); g2.gain.value = 0.25;
            eng2.connect(g2).connect(f); eng2.start();
            horn = ac.createOscillator(); horn.type = "square"; horn.frequency.value = 640;
            hornGain = ac.createGain(); hornGain.gain.value = 0;
            horn.connect(hornGain).connect(ac.destination); horn.start();
            // rain on the windscreen: looped hiss, silent until you fly into a shower
            const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
            for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
            const src = ac.createBufferSource(), hp = ac.createBiquadFilter(); src.buffer = b; src.loop = true; hp.type = "highpass"; hp.frequency.value = 1800;
            rainGain = ac.createGain(); rainGain.gain.value = 0;
            src.connect(hp).connect(rainGain).connect(ac.destination); src.start();
            // the wind over the airframe: the same hiss, low-passed, rising with airspeed
            const ws = ac.createBufferSource(); ws.buffer = b; ws.loop = true; ws.playbackRate.value = 0.6;
            windF = ac.createBiquadFilter(); windF.type = "lowpass"; windF.frequency.value = 600;
            windGain = ac.createGain(); windGain.gain.value = 0;
            ws.connect(windF).connect(windGain).connect(ac.destination); ws.start();
            // the sea: surf and the wash of waves (the hiss slowed and low-passed to a roar), and the rush of water
            // along the floats; both silent until seaSound() hears the sea (main.js, from the simulated sea state)
            const ss = ac.createBufferSource(), sf = ac.createBiquadFilter(); ss.buffer = b; ss.loop = true; ss.playbackRate.value = 0.45; sf.type = "lowpass"; sf.frequency.value = 520;
            surfGain = ac.createGain(); surfGain.gain.value = 0;
            ss.connect(sf).connect(surfGain).connect(ac.destination); ss.start();
            const hs = ac.createBufferSource(), hf = ac.createBiquadFilter(); hs.buffer = b; hs.loop = true; hs.playbackRate.value = 0.8; hf.type = "bandpass"; hf.frequency.value = 1100; hf.Q.value = 0.6;
            hullGain = ac.createGain(); hullGain.gain.value = 0;
            hs.connect(hf).connect(hullGain).connect(ac.destination); hs.start();
            // the water torn by skiing tyres: a high hiss that comes down to a roar as they go deeper (skiSound)
            const ks = ac.createBufferSource(); ks.buffer = b; ks.loop = true; ks.playbackRate.value = 1.13;
            skiF = ac.createBiquadFilter(); skiF.type = "bandpass"; skiF.frequency.value = 3000; skiF.Q.value = 0.5;
            skiGain = ac.createGain(); skiGain.gain.value = 0;
            ks.connect(skiF).connect(skiGain).connect(ac.destination); ks.start();
            // and under it, deep in, the water's roar
            const rs = ac.createBufferSource(), rf = ac.createBiquadFilter(); rs.buffer = b; rs.loop = true; rs.playbackRate.value = 0.37; rf.type = "lowpass"; rf.frequency.value = 340;
            roarGain = ac.createGain(); roarGain.gain.value = 0;
            rs.connect(rf).connect(roarGain).connect(ac.destination); rs.start();
        }
    } catch (e) { ac = null; }
}
// for tests/listen.js, which plays the sounds into an OfflineAudioContext and writes them down: the context everything made
// from now on belongs to; returns the one before
export function useContext(c) { const was = ac; ac = c; return was; }
// a bed of noise that doesn't give away its loop: the buffer d is of, turned round by two players at speeds that never come
// back into step (rate, and `apart` times it), as loud together as one was. Returns the gain they play into
export function noiseBed(buffer, rate = 1, apart = 1.31) {
    const g = ac.createGain(); g.gain.value = Math.SQRT1_2;
    for (const [r, from] of [[rate, 0], [rate * apart, 0.43]]) { const s = ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = r; s.connect(g); s.start(0, from * buffer.duration); }
    return g;
}
// ---------- the turbine ----------
// Made here: a whine (two near sines, the fan and its overtone, sliding up with the engine's speed), a roar of noise that
// grows with the thrust, and under it a low rumble. rpm 0..1 (the share of full thrust), -1 for no jet; inside: from the cabin
let jet = null;
export function jetSound(rpm, V, inside) {
    if (!ac || (rpm < 0 && !jet)) return;
    if (!jet) {
        const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        const out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination);
        const voice = type => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; g.gain.value = 0; o.connect(g).connect(out); o.start(); return { o, g }; };
        const band = (type, rate) => { const f = ac.createBiquadFilter(), g = ac.createGain(); f.type = type; g.gain.value = 0; noiseBed(b, rate).connect(f).connect(g).connect(out); return { f, g }; };
        jet = { out, fan: voice("sine"), over: voice("triangle"), roar: band("lowpass", 1), rumble: band("lowpass", 0.35) };
        jet.rumble.f.frequency.value = 130;
    }
    const t = ac.currentTime, set = (p, v, k = 0.12) => p.setTargetAtTime(v, t, k), on = rpm >= 0, r = Math.max(0, rpm), N = Math.sqrt(0.2 + 0.8 * r);   // N: how fast it turns
    set(jet.out.gain, on ? (inside ? 0.55 : 1) : 0, 0.2);
    if (!on) return;
    set(jet.fan.o.frequency, 900 + 2300 * N); set(jet.fan.g.gain, 0.010 + 0.008 * r);
    set(jet.over.o.frequency, (900 + 2300 * N) * 1.503); set(jet.over.g.gain, 0.0035 + 0.003 * r);
    set(jet.roar.f.frequency, 260 + 1500 * r + 3 * V); set(jet.roar.g.gain, 0.012 + 0.11 * r);
    set(jet.rumble.g.gain, 0.02 + 0.16 * r);
}
export function noiseBurst(len, gain, freq) {
    if (!ac) return;
    const n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = "bandpass"; f.frequency.value = freq; g.gain.value = gain;
    s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start();
}
export function chime(freqs) {
    if (!ac) return;
    freqs.forEach((fr, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.12;
        o.type = "triangle"; o.frequency.value = fr;
        g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        o.connect(g).connect(ac.destination); o.start(); o.stop(t + 0.55);
    });
}
// the tyres on the water: how loud (0: none), how high, and how much roar under it
export function skiSound(gain, freq, roar = 0) {
    if (!ac || !skiGain) return;
    skiGain.gain.setTargetAtTime(gain, ac.currentTime, 0.07);
    skiF.frequency.setTargetAtTime(freq, ac.currentTime, 0.1);
    roarGain.gain.setTargetAtTime(roar, ac.currentTime, 0.1);
}
// the sea's sound: surf (0..1: how loud the surf and the waves' wash are where the listener is) and hull (0..1: the
// water rushing along the floats)
export function seaSound(surf, hull) {
    if (!ac || !surfGain) return;
    surfGain.gain.setTargetAtTime(0.16 * surf, ac.currentTime, 0.35);
    hullGain.gain.setTargetAtTime(0.11 * hull, ac.currentTime, 0.12);
}

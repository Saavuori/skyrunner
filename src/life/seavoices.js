import { ac } from "../audio.js";
import { VOICES, line, live, mouth, noise, thump } from "./voices.js";

// ---------- what the dolphins and the whales sound like ----------
// Made here, as all the game's sounds: the breath (out in a burst, then in), water thrown and falling back, a dolphin's whistles
// and clicks, and a whale's song: those two faint, and only for someone low over the water or on it.
// a breath: `secs` out, then a shorter one in; deep: how low the pipe it comes through sounds (Hz)
function breath(dx, dy, dz, hear, loud, secs, deep) {
    const o = mouth(dx, dy, dz, hear, loud); if (!o) return;
    const t0 = ac.currentTime + 0.01 + Math.min(4, o.d / 340);
    for (const [at, T, k, hz] of [[0, secs, 1, deep * 5], [secs * 1.15, secs * 0.55, 0.45, deep * 9]]) {
        const n = ac.createBufferSource(), f = ac.createBiquadFilter(), b = ac.createBiquadFilter(), bg = ac.createGain(), g = ac.createGain(), t = t0 + at;
        n.buffer = noise(); n.loop = true; f.type = "lowpass"; f.Q.value = 0.8; line(f.frequency, [[0, hz * 1.6], [0.2, hz], [1, hz * 0.45]], t, T, 1); b.type = "bandpass"; b.frequency.value = deep; b.Q.value = 4; bg.gain.value = 1.6;
        line(g.gain, [[0, 0], [0.06, 1], [0.35, 0.7], [1, 0]], t, T, 0.95 * k); n.connect(f).connect(g); n.connect(b).connect(bg).connect(g); g.connect(o.g); n.start(t, Math.random()); n.stop(t + T + 0.05);
    }
    VOICES.calls++;
}
function note(o, t, secs, hz, wave, gain, open) {
    const s = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain();
    s.type = wave; line(s.frequency, hz.map((h, i) => [i / (hz.length - 1), h]), t, secs, 1); v.frequency.value = 5.2; vg.gain.value = hz[0] * 0.012; v.connect(vg).connect(s.frequency); f.type = "lowpass"; f.frequency.value = open;
    line(g.gain, [[0, 0], [0.16, 1], [0.7, 0.8], [1, 0]], t, secs, gain); s.connect(f).connect(g).connect(o.g); for (const q of [s, v]) { q.start(t); q.stop(t + secs + 0.05); }
}
function whistle(dx, dy, dz, loud) {
    const o = mouth(dx, dy, dz, 110, loud); if (!o) return; let t = ac.currentTime + 0.02; const n = 1 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) { const a = 5200 + Math.random() * 2600; note(o, t, 0.34 + Math.random() * 0.3, Math.random() < 0.6 ? [a, a * 1.7, a * 1.25] : [a * 1.5, a, a * 1.6], "sine", 0.1, 14000); t += 0.42 + Math.random() * 0.3; }
    // a run of clicks, faster and faster
    if (Math.random() < 0.6) for (let i = 0, d = 0.06; i < 22; i++, d *= 0.93) { const c = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); c.buffer = noise(); f.type = "highpass"; f.frequency.value = 5200; g.gain.value = 0.16; c.connect(f).connect(g).connect(o.g); c.start(t, Math.random()); c.stop(t + 0.004); t += Math.max(0.012, d); }
    VOICES.calls++;
}
// a phrase: a groan, a rising cry, a creak, a falling one; said twice
function song(dx, dy, dz, loud) {
    const o = mouth(dx, dy, dz, 340, loud); if (!o) return; let t = ac.currentTime + 0.05; const b = 120 + Math.random() * 60, P = [[1.6, [b, b * 0.8]], [1.1, [b * 2.2, b * 3.6, b * 3.1]], [0.7, [b * 0.7, b * 0.62]], [1.4, [b * 3.2, b * 2.1]]].slice(0, 2 + (Math.random() * 3 | 0));
    for (let k = 0; k < 2; k++) for (const [T, hz] of P) { note(o, t, T, hz, "triangle", 0.5, 900); t += T * 1.25; }
    VOICES.calls++;
}
// the blue whale's: one long low note, falling
function drone(dx, dy, dz, loud) { const o = mouth(dx, dy, dz, 380, loud); if (!o) return; const t = ac.currentTime + 0.05; for (const [m, g] of [[1, 0.9], [2, 0.5], [3, 0.22]]) note(o, t, 6.5, [41 * m, 39.5 * m, 36 * m], "triangle", g, 260); VOICES.calls++; }
export function seaHeard(V, W, eye, events) {
    if (!live()) return;
    // under the surface sound carries, but only a little of it comes out into the air
    const near = Math.max(0, 1 - Math.max(0, eye.y) / 45);
    for (const e of events) {
        const a = e.a, dx = a.x - eye.x, dy = Math.max(0, a.y) - eye.y, dz = a.z - eye.z, w = a.k.whale, blue = a.id === "bluewhale", s = a.size;
        if (e.kind === "blow") w ? breath(dx, dy, dz, blue ? 1500 : 1200, 0.7 * (0.5 + 0.5 * s), (blue ? 1.5 : 1.1) * (0.6 + 0.4 * s), (blue ? 95 : 150) / (0.55 + 0.45 * s)) : breath(dx, dy, dz, 200, 0.42, 0.17, 620);
        else if (e.kind === "in") thump(dx, dy, dz, 220, 0.4, 1700, 0.5);
        else if (e.kind === "land" || e.kind === "slap") { const big = w && e.kind === "land"; thump(dx, dy, dz, w ? 1800 : 320, w ? 0.9 : 0.55, w ? 900 : 1500, w ? 2.6 : 0.8); if (w) thump(dx, dy, dz, big ? 1800 : 900, big ? 0.9 : 0.5, 95, big ? 1.1 : 0.5); }
        else if (e.kind === "out") thump(dx, dy, dz, w ? 900 : 150, w ? 0.6 : 0.25, 1500, w ? 1.6 : 0.4);
        else if (e.kind === "slip" || e.kind === "flukes") thump(dx, dy, dz, w ? 260 : 45, w ? 0.3 : 0.14, 1900, w ? 2.2 : 0.4);
        else if (e.kind === "call" && near > 0) (w ? blue ? drone : song : whistle)(dx, dy, dz, (w ? 0.22 : 0.4) * near);
    }
}

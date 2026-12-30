import { ac, noiseBed } from "../audio.js";
import { camera } from "../render/graphics.js";
import { state } from "../game.js";
import { clock } from "../world/daytime.js";
import { toneAt, woodsAt } from "../world/epic.js";
import { SPECIES } from "../data/creatures.js";

// ---------- what an authored island sounds like ----------
// All of it made here, like the engine (src/audio.js): the animals' calls (a throat of two or three oscillators through a
// filter that opens and closes), their footfalls and wingbeats, timed by the very clips that move them, and the forest:
// insects that swell and fade, birds by day, frogs and crickets by night. As loud as they are near, dulled by distance,
// from the side they are on. Sounds never stop the game: without an AudioContext there are none.
export const VOICES = { calls: 0, steps: 0, beats: 0, birds: 0, forest: 0, choir: 0 };
export const live = () => ac && (state === "fly" || state === "crashed" || state === "replay");
const pan = (x, z) => { const e = camera.matrixWorld.elements, d = Math.hypot(x, z) || 1; return Math.max(-0.8, Math.min(0.8, (x * e[0] + z * e[2]) / d * 0.8)); };
// out: a gain into a filter (the air takes the high notes first) and a side
export function mouth(dx, dy, dz, hear, loud) {
    const d = Math.hypot(dx, dy, dz), k = loud * Math.min(1, (hear * 0.05) / (d + hear * 0.03)) * Math.max(0, 1 - d / hear);
    if (k < 0.003) return null;
    const g = ac.createGain(), f = ac.createBiquadFilter(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    g.gain.value = k; f.type = "lowpass"; f.frequency.value = 500 + 7000 * Math.exp(-d / 500);
    if (p) { p.pan.value = pan(dx, dz); g.connect(f).connect(p).connect(ac.destination); } else g.connect(f).connect(ac.destination);
    return { g, d };
}
// kind: how the note goes: [time share, pitch ×] and [time share, loudness], the filter's opening, its wave, the flutter
const NOTE = {
    low: { pitch: [[0, 0.82], [0.2, 1], [0.7, 1.05], [1, 0.76]], amp: [[0, 0], [0.18, 1], [0.7, 0.8], [1, 0]], open: [160, 420], wave: "sawtooth", flutter: [5.5, 0.03], rough: 0.05, gain: 0.9 },
    horn: { pitch: [[0, 0.7], [0.25, 1], [0.75, 1.36], [1, 1.2]], amp: [[0, 0], [0.12, 0.8], [0.7, 1], [1, 0]], open: [420, 1100], wave: "triangle", flutter: [7, 0.012], rough: 0.02, gain: 0.8 },
    grunt: { pitch: [[0, 1.2], [0.3, 0.9], [0.4, 1.15], [0.7, 0.85], [1, 0.7]], amp: [[0, 0], [0.08, 1], [0.32, 0.1], [0.42, 1], [0.66, 0.1], [0.74, 0.8], [1, 0]], open: [260, 700], wave: "sawtooth", flutter: [23, 0.05], rough: 0.16, gain: 0.8 },
    roar: { pitch: [[0, 0.7], [0.3, 0.95], [0.5, 1.5], [0.8, 1.3], [1, 0.7]], amp: [[0, 0], [0.25, 0.6], [0.45, 1], [0.8, 0.8], [1, 0]], open: [150, 1300], wave: "sawtooth", flutter: [31, 0.09], rough: 0.5, gain: 1 },
    bark: { pitch: [[0, 0.8], [0.12, 1.2], [0.3, 0.9], [0.42, 1.35], [0.6, 1], [0.72, 1.5], [1, 1.1]], amp: [[0, 0], [0.08, 1], [0.25, 0], [0.38, 1], [0.55, 0], [0.7, 1], [1, 0]], open: [900, 2600], wave: "square", flutter: [40, 0.04], rough: 0.1, gain: 0.35 },
    croak: { pitch: [[0, 1.1], [0.35, 0.8], [0.5, 1.15], [1, 0.72]], amp: [[0, 0], [0.06, 1], [0.38, 0], [0.52, 1], [1, 0]], open: [700, 1900], wave: "sawtooth", flutter: [52, 0.14], rough: 0.3, gain: 0.5 },
    moan: { pitch: [[0, 0.9], [0.4, 1.25], [1, 0.8]], amp: [[0, 0], [0.3, 1], [0.7, 0.8], [1, 0]], open: [240, 620], wave: "triangle", flutter: [3.6, 0.03], rough: 0.02, gain: 0.8 },
    // (breath, not voice: air 1, and no throat in it)
    hiss: { pitch: [[0, 1], [1, 0.8]], amp: [[0, 0], [0.12, 0.7], [0.35, 1], [0.8, 0.7], [1, 0]], open: [900, 5200], wave: "sawtooth", flutter: [27, 0.1], rough: 1.5, throat: 0.05, gain: 0.8 },
    huff: { pitch: [[0, 1], [1, 0.7]], amp: [[0, 0], [0.1, 1], [0.5, 0.3], [1, 0]], open: [700, 3600], wave: "triangle", flutter: [20, 0.05], rough: 1.0, throat: 0.04, gain: 0.45 },
};
let hiss = null;
export function noise() { if (!hiss) { const n = ac.sampleRate * 2, d = (hiss = ac.createBuffer(1, n, ac.sampleRate)).getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } return hiss; }
export const line = (p, L, t, T, k) => { p.setValueAtTime(L[0][1] * k + (k > 1 ? 0 : 0.0001), t); for (const [a, v] of L.slice(1)) p.linearRampToValueAtTime(v * k + 0.0001, t + a * T); };
export function call(kind, hz, secs, dx, dy, dz, hear, loud = 0.5) {
    if (!live()) return;
    const o = mouth(dx, dy, dz, hear, loud), S = NOTE[kind]; if (!o || !S) return;
    // sound takes its time over a valley
    const t = ac.currentTime + 0.02 + Math.min(4, o.d / 340), f = ac.createBiquadFilter(), env = ac.createGain(), fl = ac.createOscillator(), fg = ac.createGain(), pitch = hz * (0.92 + Math.random() * 0.16);
    f.type = "lowpass"; f.Q.value = 3; line(f.frequency, S.amp.map(([a, v]) => [a, S.open[0] + (S.open[1] - S.open[0]) * v]), t, secs, 1); line(env.gain, S.amp, t, secs, S.gain); env.gain.linearRampToValueAtTime(0, t + secs + 0.02);
    fl.frequency.value = S.flutter[0]; fg.gain.value = pitch * S.flutter[1]; fl.connect(fg); fl.start(t); fl.stop(t + secs + 0.1);
    for (const [m, g] of [[1, 0.6], [1.006, 0.4], [2.01, 0.18]]) { const s = ac.createOscillator(), sg = ac.createGain(); s.type = S.wave; sg.gain.value = g * (S.throat || 1); line(s.frequency, S.pitch, t, secs, pitch * m); fg.connect(s.frequency); s.connect(sg).connect(f); s.start(t); s.stop(t + secs + 0.1); }
    if (S.rough) { const n = ac.createBufferSource(), ng = ac.createGain(); n.buffer = noise(); n.loop = true; n.playbackRate.value = S.throat ? 1 : 0.5; ng.gain.value = S.rough; n.connect(ng).connect(f); n.start(t); n.stop(t + secs + 0.1); }
    f.connect(env).connect(o.g); VOICES.calls++;
}
// a dull thud, or the whoosh of a wing: noise through a low filter, quickly up and slowly away. The filter lets only a sliver
// of the noise through, the less the lower it is: made up for, so a heavy tread is heard and not only sent
export function thump(dx, dy, dz, hear, loud, hz, secs) {
    if (!live()) return false;
    const o = mouth(dx, dy, dz, hear, loud); if (!o) return false;
    const t = ac.currentTime + 0.005, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = noise(); f.type = "lowpass"; f.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.min(5, Math.sqrt(3000 / hz)), t + secs * 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + secs);
    n.connect(f).connect(g).connect(o.g); n.start(t, Math.random()); n.stop(t + secs + 0.05);
    return true;
}
// how loud each kind calls (the hunter's roar fills the room the engine leaves, no more)
export const LOUD = id => id === "hunter" ? 0.6 : 0.5;
let budget = 0;
export function voicesFrame(V, W, eye, events, dt) {
    if (!live()) return;
    for (const e of events) {
        const a = e.a; if (!a || (a.herd.q.hours && (clock < a.herd.q.hours[0] || clock > a.herd.q.hours[1]))) continue;
        const dx = a.x - eye.x, dy = a.y - eye.y, dz = a.z - eye.z, s = SPECIES[a.id].voice, hear = a.k.sounds.find(q => q.id === "call");
        if (e.kind === "call") call(s.kind, s.hz, s.secs, dx, dy, dz, hear ? hear.hear_m : 1000, LOUD(a.id));
        else if (e.kind === "slip") thump(dx, dy, dz, 70, 0.35, 1900, 0.45);
        else if (e.kind === "splash" || e.kind === "blow") thump(dx, dy, dz, 260, 0.5, e.kind === "blow" ? 2600 : 1200, e.kind === "blow" ? 0.7 : 1.1);
    }
    // the feet and the wings, by the clip's own time; no more than a dozen a second
    budget = Math.min(6, budget + dt * 12);
    for (const a of W.agents) { if (a.gone) continue;
        const F = SPECIES[a.id].feet, air = a.herd.state === "air"; if (!(a.v > 0) || a.herd.state === "water" || a.clip.name === "swim") continue;
        const n = air ? 1 : F, ph = Math.floor(a.frame / a.clip.frames * n); if (ph === a.ph) continue; a.ph = ph;
        if (budget < 1 || (air && a.clip.name !== "flap" && a.clip.name !== "climb")) continue;
        const dx = a.x - eye.x, dy = a.y - eye.y, dz = a.z - eye.z, m = a.k.mass_kg, hear = air ? 90 : Math.min(320, 20 + Math.sqrt(m) * 1.7); if (dx * dx + dy * dy + dz * dz > hear * hear) continue;
        if (air ? thump(dx, dy, dz, hear, 0.8, 620, 0.5) : thump(dx, dy, dz, hear, Math.min(0.9, 0.12 + Math.sqrt(m) / 200) * (a.clip.name === "run" ? 1.2 : 0.8), m > 1000 ? 120 : 900, m > 1000 ? 0.32 : 0.06)) { budget -= 1; VOICES[air ? "beats" : "steps"]++; }
    }
}

// ---------- the stones that hum ----------
// An island's `tones` (src/data/epic.js): what the wind draws from its rock. Each is a low note and the ones that go with it, swelling and
// fading by itself, as loud as it is near; so what you hear is a chord, and a different one on each side of the bay
let choir = null;
export function choirFrame(V, cam) {
    const T = V.isle.D.tones; if (!T || !ac) return;
    const on = live() && V.near < 1500;
    if (!choir && on) choir = { key: V.isle.key, at: -1, list: T.map((q, i) => {
        const g = ac.createGain(), p = ac.createStereoPanner(), f = ac.createBiquadFilter(), sw = ac.createOscillator(), sg = ac.createGain(), body = ac.createGain(); g.gain.value = 0; f.type = "lowpass"; f.frequency.value = q.hz * 7; body.gain.value = 0.7; sw.frequency.value = 0.05 + 0.013 * i; sg.gain.value = 0.3;
        sw.connect(sg).connect(body.gain); sw.start();
        // two of each note, not quite together, so they beat slowly like breath; and the air going past
        [q.hz, ...q.with].forEach((hz, k) => { for (const [d, w] of [[1, 1], [1.0035, 0.7]]) { const o = ac.createOscillator(), og = ac.createGain(); o.type = k ? "sine" : "triangle"; o.frequency.value = hz * d; og.gain.value = w * (k ? 0.22 / k : 0.4); o.connect(og).connect(f); o.start(); } });
        const n = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain(); n.buffer = noise(); n.loop = true; nf.type = "bandpass"; nf.frequency.value = q.hz * 4; nf.Q.value = 9; ng.gain.value = 0.9; n.connect(nf).connect(ng).connect(f); n.start(0, i * 0.2);
        f.connect(body).connect(g).connect(p).connect(ac.destination); return { q, g, p };
    }) };
    if (!choir || choir.key !== V.isle.key || Math.abs(ac.currentTime - choir.at) < 0.1) return;
    choir.at = ac.currentTime; let sum = 0;
    for (const { q, g, p } of choir.list) { const dx = V.isle.X + q.at[0] - cam.x, dy = q.at[1] - cam.y, dz = V.isle.Z + q.at[2] - cam.z, d = Math.hypot(dx, dy, dz), k = on ? toneAt(q, d) : 0; sum += k; g.gain.setTargetAtTime(k * 0.3, ac.currentTime, 0.3); p.pan.setTargetAtTime(pan(dx, dz), ac.currentTime, 0.3); }
    VOICES.choir = sum;
}

// ---------- the forest ----------
let bed = null, birdT = 2, look = 0, green = 0;
function forest() {
    if (bed || !ac) return bed;
    // insects: a thin high shimmer that comes and goes in waves; and by night the crickets' pulse
    const sr = ac.sampleRate, long = ac.createBuffer(1, sr * 7, sr), d = long.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const mk = (hz, q, lfo, depth) => { const f = ac.createBiquadFilter(), am = ac.createGain(), g = ac.createGain(), o = ac.createOscillator(), og = ac.createGain(); f.type = "bandpass"; f.frequency.value = hz; f.Q.value = q; am.gain.value = 1 - depth; o.frequency.value = lfo; og.gain.value = depth; o.connect(og).connect(am.gain); g.gain.value = 0; noiseBed(long, 0.9 + hz % 7 * 0.03).connect(f).connect(am).connect(g).connect(ac.destination); o.start(); return g; };
    return bed = { day: mk(5200, 6, 0.13, 0.5), shrill: mk(7400, 18, 11, 0.45), night: mk(4300, 26, 17, 0.5), leaves: mk(700, 0.6, 0.21, 0.4) };
}
function bird() {
    // one of a few made-up songs: a run of short whistles
    const a = Math.random() * 6.283, d = 25 + Math.random() * 120, o = mouth(Math.cos(a) * d, 0, Math.sin(a) * d, 260, 0.16 * green); if (!o) return;
    const kind = Math.random() * 4 | 0, base = [2300, 1350, 3100, 820][kind], n = [5, 2, 9, 3][kind], len = [0.09, 0.32, 0.045, 0.24][kind], gap = [0.06, 0.12, 0.03, 0.2][kind]; let t = ac.currentTime + 0.05;
    for (let i = 0; i < n; i++) { const s = ac.createOscillator(), g = ac.createGain(), f = base * (1 + (Math.random() - 0.5) * 0.18 + (kind === 0 ? i * 0.06 : 0)); s.type = "sine"; s.frequency.setValueAtTime(f, t); s.frequency.linearRampToValueAtTime(f * [1.25, 0.72, 1.1, 1.3][kind], t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + len * 0.25); g.gain.linearRampToValueAtTime(0, t + len); s.connect(g).connect(o.g); s.start(t); s.stop(t + len + 0.02); t += len + gap; }
    VOICES.birds++;
}
// once a frame for an island that is near: louder over and in the trees, quieter with height
export function forestFrame(V, cam, dt) {
    if ((look -= dt) > 0) return;
    look = 0.2;
    let want = 0;
    if (V.near < 0) {
        const x = cam.x - V.isle.X, z = cam.z - V.isle.Z, C = V.isle.C; let w = 0; for (const [a, b] of [[0, 0], [70, 0], [-70, 0], [0, 70], [0, -70]]) w += woodsAt(C, x + a, z + b, C.ground(x + a, z + b), 0.95) / 5;
        const up = Math.max(0, cam.y - Math.max(0, C.ground(x, z))); want = (0.25 + 0.75 * w) * Math.max(0, 1 - up / 420) ** 1.6;
    }
    green += (want - green) * 0.25; VOICES.forest = green;
    if (!ac || (green < 0.004 && !bed)) return;
    const b = forest(), on = live() ? green : 0, night = clock > 19.5 || clock < 5 ? 1 : clock > 18.5 ? clock - 18.5 : clock < 6 ? 6 - clock : 0, set = (g, v) => g.gain.setTargetAtTime(v, ac.currentTime, 0.5);
    set(b.day, 0.075 * on * (1 - night)); set(b.shrill, 0.042 * on * (1 - night)); set(b.night, 0.11 * on * night); set(b.leaves, 0.09 * on);
    if (on > 0.03 && (birdT -= 0.2) <= 0) { const dawn = clock > 4.8 && clock < 8 ? 0.4 : 1; birdT = (0.5 + Math.random() * 3.5) * dawn * (1 + night * 4); bird(); }
}
// the noise, the forest and the stones' notes belong to the context they were made in (src/audio.js useContext)
export function freshVoices() { hiss = bed = choir = null; look = birdT = green = 0; }
export function hushVoices() { if (choir && ac) for (const q of choir.list) q.g.gain.setTargetAtTime(0, ac.currentTime, 0.2); if (bed && ac) for (const g of Object.values(bed)) g.gain.setTargetAtTime(0, ac.currentTime, 0.2); }

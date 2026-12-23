// ---------- how the dolphins and the whales live ----------
// The behaviour, with no drawing and no DOM (as src/life/herds.js for the animals ashore): src/life/opensea.js brings it into
// the world, src/life/creatures.js draws it, src/life/seavoices.js makes it heard, and the tests run it in Node.
//   Dolphins go about in a school round their home, up to breathe one after another, and now and then a few leap. They come to
// whatever floats, and under an aircraft low and slow over the water: beside the hull, at the bow while it moves, leaping
// beside it. Shallow water turns them, and they never go where they would strand.
//   Whales come up, breathe some four times with a plume each, then lift the tail and are gone for minutes; they come up a few hundred
// metres off. Now and then a humpback rolls with a flipper up, and rarely it leaps. A calf keeps to its mother's side.
//   Whatever comes low and fast sends them down out of its way.
// Every animal rides the real waves (C.wave); its clips carry it up out of the depth it swims at (cruise_m under the
// surface) and back, so its place here is that depth's. Positions are metres from the view's middle (opensea.js moves it),
// x east, z south, y up from the sea's rest; headings turn from south (+z) towards east (+x), as the models face.
import { rng } from "../world/dmath.js";
import { SEA_LIFE } from "../data/creatures.js";

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (p, u) => p[0] + (p[1] - p[0]) * u;
const wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
const ease = (u, a, b) => { const t = clamp((u - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

// C: ground(x, z), the bottom (m, the sea's rest 0); wave(x, z), the surface now; lane(x, z), is this water kept for landing;
// homes(x, z), what lives near ([{ id, species, x, z, n, calf, seed }]); max: how many of each kind at most
export function makePods(art, C, { max = SEA_LIFE.tiers.high } = {}) {
    const K = SEA_LIFE.kinds, kinds = new Map(art.creatures.filter(c => K[c.id]).map(c => [c.id, { ...c, clip: Object.fromEntries(c.clips.map(k => [k.name, k])), ways: K[c.id], whale: c.id !== "dolphin" }]));
    const W = { agents: [], groups: [], events: [], t: 0, kinds, owed: 0, called: 0 }, pools = new Map(), look = { t: 0 };
    // a fixed number of animals of each kind, used again as schools come and go (the drawing makes its buffers once)
    for (const [id, k] of kinds) {
        const L = []; pools.set(id, L);
        for (let i = 0; i < (max[id] || 0); i++) { const a = { id, k, herd: { q: {}, state: "water" }, x: 0, y: -99, z: 0, hd: 0, pitch: 0, roll: 0, size: 1, tone: 1, clip: k.clip.swim, frame: 0, rate: 1, last: null, fade: 1, fadeS: 1, gaze: 0, foot: null, gone: true, v: 0, deep: 0, want: 0, sea: 0, mode: "swim" }; L.push(a); W.agents.push(a); }
    }

    // ---------- the clips ----------
    function setClip(a, name, rate = 1, from = null) {
        const c = a.k.clip[name]; a.rate = rate; if (a.clip === c && from === null) return;
        a.last = { clip: a.clip, frame: a.frame, rate: a.rate }; a.fade = 0; a.fadeS = c.fade_s || 0.4; a.clip = c; a.frame = from !== null ? from : c.loop ? a.R() * c.frames : 0; a.done = false;
    }
    function shot(a, name) { a.shot = name; a.from = a.deep; setClip(a, name, 1, 0); }
    // what a clip marks as happening between two of its frames
    function marks(a, f0, f1) { const M = a.clip.marks, n = a.clip.frames; for (const m in M || {}) { const at = M[m]; if (typeof at !== "number") continue; const f = at * n; if (f0 < f && f1 >= f) W.events.push({ a, kind: m }); } }
    // where a clip has the nose, the middle and the flukes now (metres over its place), and its lean
    const now = { nose: 0, mid: 0, tail: 0, lean: 0 };
    function pose(a) {
        const P = a.clip.path; if (!P) { now.nose = now.mid = now.tail = now.lean = 0; return now; }
        const u = a.frame / a.clip.frames, i = Math.min(P.length - 2, Math.floor(u * (P.length - 1))), p = P[i], q = P[i + 1], t = clamp((u - p[0]) / Math.max(1e-6, q[0] - p[0]), 0, 1), s = a.size;
        now.nose = (p[1] + (q[1] - p[1]) * t) * s; now.mid = (p[2] + (q[2] - p[2]) * t) * s; now.tail = (p[3] + (q[3] - p[3]) * t) * s; now.lean = p[4] + (q[4] - p[4]) * t; return now;
    }
    W.pose = pose;
    // is its back out of the water, or nearly?
    const top = a => a.y + pose(a).mid + a.k.height_m * 0.32 * a.size - a.sea;
    W.up = a => !a.gone && top(a) > -0.6 * a.size;
    const air = a => a.shot && /^leap/.test(a.shot);

    // ---------- groups ----------
    function wakeGroup(h) {
        const free = pools.get(h.species); if (!free) return null;
        const left = free.filter(a => a.gone && !a.group), k = kinds.get(h.species), whale = k.whale, n = Math.min(h.n + (whale && h.calf ? 1 : 0), left.length); if (n < (whale ? 1 : 3)) return null;
        const R = rng(h.seed ^ 0x5ea11fe), g = { id: h.id, species: h.species, k, R, home: { x: h.x, z: h.z }, x: h.x, z: h.z, hd: R() * TAU, all: [], whale, state: "roam", t: 0, tired: 0, leapT: lerp(K.dolphin.leap.every, R()), callT: 2 + R() * 6, to: null, warned: 0 };
        const small = h.calf && n > 1 ? n - 1 : -1;
        for (let i = 0; i < n; i++) {
            const a = left[i], young = i === small, r = k.herd.spacing_m; Object.assign(a, { group: g, R: rng((h.seed + i * 7919) | 0), i, gone: false, young, mother: null, shot: null, done: false, last: null, fade: 1, roll: 0, pitch: 0, deep: 0, want: 0, flee: 0, v: k.speeds.swim, next: 1 + R() * 14, breaths: 0 });
            a.size = young ? (whale ? 0.42 : 0.62) : 0.9 + a.R() * 0.18; a.tone = 0.92 + a.R() * 0.16; a.lag = a.R();
            const s = slotOf(g, a); a.x = g.x + s.x; a.z = g.z + s.z; a.hd = g.hd; a.clip = k.clip.swim; a.frame = a.R() * a.clip.frames; a.sea = C.wave(a.x, a.z); a.herd.state = "water"; g.all.push(a);
            if (whale) { a.phase = "down"; a.deep = a.want = K[h.species].depth; }
            a.y = a.sea - (k.cruise_m + a.deep) * a.size * (r ? 1 : 1);
        }
        if (small >= 0) g.all[small].mother = g.all[0];
        if (whale) { g.state = "down"; g.t = lerp([4, 90], R()); }
        W.groups.push(g); return g;
    }
    function dropGroup(g) { for (const a of g.all) { a.gone = true; a.group = null; a.y = -99; a.shot = null; } W.groups.splice(W.groups.indexOf(g), 1); }
    // each one's place in the school: a loose lens, the fourth or so behind the first, never in rows
    function slotOf(g, a) {
        const sp = g.k.herd.spacing_m, i = a.i, side = i % 2 ? 1 : -1, row = Math.ceil(i / 2), wob = a.lag || 0, along = -row * sp * (0.55 + 0.5 * wob), off = side * (row * 0.62 + 0.4 * wob) * sp * (g.whale ? 0.8 : 1);
        const s = Math.sin(g.hd), c = Math.cos(g.hd); return { x: s * along + c * off, z: c * along - s * off };
    }

    // ---------- the water ----------
    const okay = (g, x, z, more = 0) => C.ground(x, z) < -(g.k.ways.floor + more) && !C.lane(x, z);
    // is the whole way from a to b deep enough?
    function open(g, x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 40)); for (let i = 1; i <= n; i++) if (!okay(g, x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, 0.6)) return false; return true; }
    function pickWay(g, near, far) {
        const w = g.k.ways; for (let i = 0; i < 14; i++) {
            const home = Math.hypot(g.x - g.home.x, g.z - g.home.z) > w.roam || i > 9, a = home ? Math.atan2(g.home.x - g.x, g.home.z - g.z) + (g.R() - 0.5) * 1.6 : g.hd + (g.R() - 0.5) * (1.4 + i * 0.5), d = near + (far - near) * g.R();
            const x = g.x + Math.sin(a) * d, z = g.z + Math.cos(a) * d; if (open(g, g.x, g.z, x, z)) return { x, z };
        }
        return null;
    }
    // how near something moving comes to (x, z), and when (s), if it holds its course
    function passes(P, x, z) { const rx = x - P.x, rz = z - P.z, v2 = P.vx * P.vx + P.vz * P.vz, t = v2 > 1 ? clamp((rx * P.vx + rz * P.vz) / v2, 0, 6) : 0; return { d: Math.hypot(rx - P.vx * t, rz - P.vz * t), t }; }
    const low = P => P && P.speed > SEA_LIFE.clear.fast && P.y < SEA_LIFE.clear.low + Math.max(0, -P.vy) * 3;

    // ---------- moving one animal ----------
    // towards (tx, tz), at speed v: a turn no tighter than its own, and away from water too shallow for it
    function swim(a, tx, tz, v, dt) {
        const k = a.k, rad = k.turn_radius_m * a.size * (a.v > k.speeds.swim * 1.6 ? 1.6 : 1), most = Math.max(0.5, a.v) / rad * dt * (a.shot ? 0.25 : 1);
        a.v += clamp(v - a.v, -dt * k.speeds.swim * 0.7, dt * k.speeds.swim * 0.9);
        let want = wrap(Math.atan2(tx - a.x, tz - a.z) - a.hd);
        // the bottom ahead: turn to the deeper side in time
        const s = Math.sin(a.hd), c = Math.cos(a.hd), ahead = Math.max(3 * a.k.length_m, a.v * 3), fl = k.ways.floor;
        if (C.ground(a.x + s * ahead, a.z + c * ahead) > -fl) { const q = h => C.ground(a.x + Math.sin(a.hd + h) * ahead, a.z + Math.cos(a.hd + h) * ahead), l = Math.min(q(0.9), q(1.7)), r = Math.min(q(-0.9), q(-1.7)); want = l < r ? 1.8 : -1.8; a.v = Math.min(a.v, Math.max(1, v * 0.7)); }
        const turn = clamp(want, -most, most); a.hd = wrap(a.hd + turn);
        a.roll += (clamp(-turn / Math.max(dt, 1e-4) * 0.35, -0.4, 0.4) - a.roll) * Math.min(1, dt * 2);
        const nx = a.x + Math.sin(a.hd) * a.v * dt, nz = a.z + Math.cos(a.hd) * a.v * dt, here = C.ground(a.x, a.z), there = C.ground(nx, nz);
        // never on to a shore: it may only go where it is deep enough, or deeper than where it is
        if (there < -fl * 0.62 || there <= here) { a.x = nx; a.z = nz; } else a.hd = wrap(a.hd + (want > 0 ? 1 : -1) * most * 2);
    }
    // its height: the sea over it less its depth, its own body long (a whale lies across the waves), clear of the bottom
    function float(a, dt) {
        const k = a.k, half = k.length_m * a.size * 0.3, s = Math.sin(a.hd) * half, c = Math.cos(a.hd) * half, w = k.whale ? (C.wave(a.x, a.z) + C.wave(a.x + s, a.z + c) + C.wave(a.x - s, a.z - c)) / 3 : C.wave(a.x, a.z);
        a.sea += (w - a.sea) * Math.min(1, dt * 9);
        // up at the pace of a rise, down as fast as it is frightened; in a dive the clip's `sink` takes it
        const M = a.shot && a.clip.marks && a.clip.marks.sink;
        if (M) a.deep = a.from + M[2] * ease(a.frame / a.clip.frames, M[0], M[1]);
        else { const up = k.whale ? 1.5 : 1.1, down = a.flee > 0 ? (k.whale ? 4.2 : 3.4) : up; a.deep += clamp((a.flee > 0 ? Math.max(a.want, k.whale ? 9 : 4) : a.want) - a.deep, -up * dt, down * dt); }
        const bottom = C.ground(a.x, a.z) + k.height_m * 0.62 * a.size, y = a.sea - k.cruise_m * a.size - a.deep;
        a.y = Math.max(y, Math.min(bottom, a.sea - k.height_m * 0.45 * a.size)); a.gaze = a.sea; a.depth = a.deep;
        // it leans with its way down or up between the clips
        const lean = a.shot ? 0 : clamp((a.deep - (a.deep0 ?? a.deep)) / Math.max(dt, 1e-4) / Math.max(1.2, a.v), -0.6, 0.6); a.deep0 = a.deep; a.pitch += (lean - a.pitch) * Math.min(1, dt * 1.6);
    }
    function play(a, dt) {
        const c = a.clip, f0 = a.frame; a.frame += dt * c.fps * a.rate; marks(a, f0, a.frame);
        if (c.loop) { if (a.frame >= c.frames) a.frame %= c.frames; } else if (a.frame >= c.frames - 1) { a.frame = c.frames - 1.001; a.done = true; }
        if (a.fade < 1) { a.fade = Math.min(1, a.fade + dt / a.fadeS); const l = a.last; if (l) { l.frame += dt * l.clip.fps * l.rate; l.frame = l.clip.loop ? l.frame % l.clip.frames : Math.min(l.frame, l.clip.frames - 1.001); } if (a.fade >= 1) a.last = null; }
    }

    // ---------- dolphins ----------
    // what they would come to: something afloat, or an aircraft low and slow over the water
    function company(P, g) {
        const V = K.dolphin.visit; if (!P || P.y > V.low || P.speed > V.slow) return false;
        const d = Math.hypot(P.x - g.x, P.z - g.z); return d < V.near * (g.state === "visit" ? 1.5 : 1) && okay(g, P.x, P.z);
    }
    function dolphins(g, P, dt) {
        const V = K.dolphin.visit, sp = g.k.speeds; g.t += dt; g.tired -= dt; g.leapT -= dt;
        const near = company(P, g), fast = P ? Math.hypot(P.vx, P.vz) : 0;
        if (g.state === "roam" && near && g.tired <= 0) { g.state = "visit"; g.t = 0; g.stay = lerp(V.stay, g.R()) * (P.afloat ? 1.6 : 1); }
        else if (g.state === "visit" && (!near || g.t > g.stay)) { g.state = "roam"; g.tired = near ? lerp(V.rest, g.R()) : 12; g.to = null; }
        let tx, tz, v;
        if (g.state === "visit") {
            // ahead of it: where it will be when they get there, so far as they can
            const d = Math.hypot(P.x - g.x, P.z - g.z), t = fast > V.ride ? clamp(d / sp.fast * 0.5, 0, 9) : 0; tx = P.x + P.vx * t; tz = P.z + P.vz * t; v = d > 60 ? sp.fast : Math.max(sp.glide, fast);
            if (!okay(g, tx, tz)) { tx = P.x; tz = P.z; }
        } else {
            if (!g.to || Math.hypot(g.to.x - g.x, g.to.z - g.z) < 25 || (g.look = (g.look || 0) - dt) < 0) { if (!g.to || g.look >= 0 || !open(g, g.x, g.z, g.to.x, g.to.z)) g.to = pickWay(g, 120, 420) || { x: g.home.x, z: g.home.z }; g.look = 4; }
            tx = g.to.x; tz = g.to.z; v = sp.swim * 0.9;
        }
        // the middle of the school, which the slots hang from
        const off = wrap(Math.atan2(tx - g.x, tz - g.z) - g.hd); g.hd = wrap(g.hd + clamp(off, -0.35 * dt, 0.35 * dt) * (g.state === "visit" ? 4 : 1));
        const gd = Math.hypot(tx - g.x, tz - g.z), gv = Math.min(v, gd / Math.max(dt, 0.02)), gx = g.x + Math.sin(g.hd) * gv * dt, gz = g.z + Math.cos(g.hd) * gv * dt; if (C.ground(gx, gz) < -g.k.ways.floor || g.state === "visit") { g.x = gx; g.z = gz; } else { g.to = null; g.hd = wrap(g.hd + 1.2 * dt); }
        // a bout of leaps
        if (g.leapT <= 0) { g.leapT = lerp(K.dolphin.leap.every, g.R()) * (g.state === "visit" ? 0.4 : 1); g.leaps = Math.round(lerp(K.dolphin.leap.n, g.R())); g.bout = 12; g.nextLeap = 0; }
        g.bout = (g.bout || 0) - dt; g.nextLeap = (g.nextLeap || 0) - dt; if (g.bout <= 0) g.leaps = 0; let leap = g.leaps && g.nextLeap <= 0 ? 1 : 0;
        const busy = g.all.filter(a => a.shot).length, danger = low(P);
        for (const a of g.all) {
            a.next -= dt; a.flee = Math.max(0, a.flee - dt); a.lookT = (a.lookT || 8) - dt;
            const pass = danger ? passes(P, a.x, a.z) : null, risk = pass && pass.t < 5 && pass.d < SEA_LIFE.clear.dolphin * (P.y > 9 ? 0.7 : 1);
            if (risk) a.flee = 2.2;
            // ----- where it wants to be -----
            let x, z, vv, clip = null;
            if (g.state === "visit" && fast < V.ride && Math.hypot(P.x - a.x, P.z - a.z) < 90) {
                if (fast < 1.6) {
                    // round and round whatever lies still, near enough to look up at whoever is in it
                    const r = 5.5 + (a.i % 4) * 2.6 + a.lag * 2, way = a.i % 3 ? 1 : -1, an = Math.atan2(a.x - P.x, a.z - P.z) + way * 5 / r; x = P.x + Math.sin(an) * r; z = P.z + Math.cos(an) * r; vv = sp.glide * (1.05 + 0.35 * a.lag);
                    if (a.lookT < 0 && !a.shot && a.deep < 0.3 && busy < 3) { a.lookT = 14 + a.R() * 26; shot(a, "look"); }
                } else {
                    // at the bow and along the sides
                    const h = Math.atan2(P.vx, P.vz), side = a.i % 2 ? 1 : -1, row = a.i >> 1, on = 5.5 - row * 2.7 + 1.2 * Math.sin(W.t * 0.3 + a.lag * 6), o = side * (2.6 + 0.8 * (row % 3) + 0.5 * a.lag), s = Math.sin(h), c = Math.cos(h), lead = 1.2;
                    x = P.x + s * (on + fast * lead) + c * o; z = P.z + c * (on + fast * lead) - s * o; const err = (x - fast * lead * s - a.x) * s + (z - fast * lead * c - a.z) * c; vv = clamp(fast + err * 0.6, 1, sp.fast * 1.4); clip = fast > 2.6 && fast < 6.4 ? "ride" : null;
                }
            } else { const s = slotOf(g, a), h = a.mother; x = g.x + s.x; z = g.z + s.z; if (h) { x = h.x + Math.cos(h.hd) * 1.1; z = h.z - Math.sin(h.hd) * 1.1; } const d = Math.hypot(x - a.x, z - a.z), lead = 6; const on = (x - a.x) * Math.sin(g.hd) + (z - a.z) * Math.cos(g.hd); x += Math.sin(g.hd) * lead; z += Math.cos(g.hd) * lead; vv = clamp(gv + on * 0.35 + (d > 12 ? 2 : 0), 1.1, sp.fast * 1.35); }
            // room for one another, and for the hull
            for (const b of g.all) if (b !== a) { const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz); if (d < 1.7 && d > 1e-3) { x += dx / d * 5 * (1.7 - d); z += dz / d * 5 * (1.7 - d); } }
            if (P && P.y < 6) { const dx = a.x - P.x, dz = a.z - P.z, d = Math.hypot(dx, dz), r = 4.2 + a.size; if (d < r && d > 1e-3) { x = a.x + dx / d * 8; z = a.z + dz / d * 8; } }
            // ----- what it does -----
            if (a.shot && a.done) { if (a.shot === "surface" || air(a)) a.next = lerp(K.dolphin.breath, a.R()) * (a.young ? 0.6 : 1) * (g.state === "visit" ? 0.8 : 1); a.shot = null; }
            const c = a.shot ? a.clip.speed_mps : 0;
            swim(a, x, z, a.shot ? Math.max(c * 0.8, Math.min(vv, c * 1.3)) : vv, dt);
            if (!a.shot) {
                const wantsUp = a.next <= 0, water = -C.ground(a.x, a.z); a.want = wantsUp || g.leaps > 0 ? 0 : 0.25 + 1.1 * a.lag + 0.5 * Math.sin(W.t * 0.35 + a.lag * 9); if (water < 5) a.want = Math.min(a.want, 0.2);
                if (!a.flee && a.deep < 0.12) {
                    // leaps want deep water, room, and nothing coming
                    const clear = water > 6 && !(danger && passes(P, a.x, a.z).d < 26) && !(P && Math.hypot(P.x - a.x, P.z - a.z) < 7);
                    if (leap > 0 && clear && !a.young && a.v > 2) { leap = 0; g.leaps--; g.nextLeap = 0.25 + 1.6 * a.R(); a.next = 6; shot(a, a.v > 5 ? "leap_low" : a.R() < 0.3 ? "leap_turn" : "leap"); }
                    else if (g.state === "visit" && danger && clear && a.v > 3 && Math.hypot(P.x - a.x, P.z - a.z) < 170 && g.all.filter(air).length < 3 && a.R() < dt * 0.5) shot(a, a.R() < 0.5 ? "leap" : "leap_low");
                    else if (wantsUp && busy < Math.max(2, Math.ceil(g.all.length / 3))) shot(a, "surface");
                }
                if (!a.shot) { const name = clip || (a.v < 1.9 ? "glide" : a.v < 4.9 ? "swim" : "fast"); setClip(a, name, clamp(a.v / a.k.clip[name].speed_mps, 0.6, 1.6)); }
            }
            float(a, dt); play(a, dt);
        }
        g.callT -= dt; if (g.callT <= 0) { g.callT = lerp(K.dolphin.call.every, g.R()); W.events.push({ a: g.all[Math.floor(g.R() * g.all.length)], kind: "call" }); }
    }

    // ---------- whales ----------
    function rise(g) { g.state = "up"; g.t = 0; g.sent = false; for (const a of g.all) { a.phase = "up"; a.breaths = 0; a.count = Math.round(lerp(g.k.ways.breaths, g.R())); a.want = 0; a.next = a.i * (2 + 3 * g.R()); a.trick = null; const u = g.R() * 10, w = g.k.ways; if (!a.young && a.i === 0) a.trick = u < w.breach ? "breach" : u < w.breach + w.roll ? "roll" : null; } }
    function whales(g, P, dt) {
        const w = g.k.ways, sp = g.k.speeds; g.t -= dt;
        if (g.state === "down") { if (g.t <= 0 && okay(g, g.x, g.z)) rise(g); }
        else if (g.all.every(a => a.phase === "down")) { g.state = "down"; g.t = lerp(w.under, g.R()); g.to = pickWay(g, w.off[0], w.off[1]); }
        if (!g.to || Math.hypot(g.to.x - g.x, g.to.z - g.z) < 60) g.to = pickWay(g, 300, 900) || { x: g.home.x, z: g.home.z };
        const off = wrap(Math.atan2(g.to.x - g.x, g.to.z - g.z) - g.hd); g.hd = wrap(g.hd + clamp(off, -0.05 * dt, 0.05 * dt));
        // (under, they go a little faster than they show; the middle never leaves water deep enough)
        const gv = sp.swim * (g.state === "down" ? 1.15 : 0.8), gx = g.x + Math.sin(g.hd) * gv * dt, gz = g.z + Math.cos(g.hd) * gv * dt; if (okay(g, gx, gz)) { g.x = gx; g.z = gz; } else { g.to = { x: g.home.x, z: g.home.z }; g.hd = wrap(g.hd + 0.3 * dt); }
        const danger = low(P);
        for (const a of g.all) {
            a.next -= dt; a.flee = Math.max(0, a.flee - dt);
            if (danger && a.phase === "up") { const q = passes(P, a.x, a.z); if (q.t < 6 && q.d < SEA_LIFE.clear.whale * (P.y > 9 ? 0.6 : 1)) { a.flee = 9; a.count = Math.min(a.count, a.breaths + 1); } }
            const m = a.mother, s = slotOf(g, a); let x = g.x + s.x, z = g.z + s.z;
            if (m) { const o = m.k.length_m * m.size * 0.24; x = m.x + Math.cos(m.hd) * o + Math.sin(m.hd) * 1.5; z = m.z - Math.sin(m.hd) * o + Math.cos(m.hd) * 1.5; }
            const hd = m ? m.hd : g.hd, on = (x - a.x) * Math.sin(hd) + (z - a.z) * Math.cos(hd), base = m ? m.v : gv, lead = g.k.length_m * 1.4;
            if (a.shot && a.done) {
                if (a.shot === "dive") { a.phase = "down"; a.want = w.depth; }
                a.shot = null; a.next = lerp(w.gap, a.R()) * (a.young ? 0.6 : 1);
            }
            swim(a, x + Math.sin(hd) * lead, z + Math.cos(hd) * lead, a.shot ? a.clip.speed_mps : clamp(base + on * 0.08, 0.6, sp.swim * 1.6), dt);
            if (!a.shot) {
                if (a.phase === "up" && a.deep < 0.25 && a.next <= 0 && !a.flee) {
                    const last = a.breaths >= a.count, water = -C.ground(a.x, a.z);
                    if (a.trick && a.breaths >= 1 && !danger && water > a.k.length_m * 1.6) { shot(a, a.trick); a.trick = null; }
                    // the young one goes down with its mother, with no tail lifted
                    else if (m && m.phase === "down") { a.phase = "down"; a.want = w.depth; }
                    else if (last && !m && water > 24) { shot(a, "dive"); a.breaths++; }
                    else { shot(a, "blow"); a.breaths++; }
                } else if (a.phase === "up" && a.flee && a.breaths >= a.count) { a.phase = "down"; a.want = w.depth; }
                if (!a.shot) { const name = a.v < sp.swim * 0.62 ? "glide" : "swim"; setClip(a, name, clamp(a.v / a.k.clip[name].speed_mps, 0.7, 1.4)); }
            }
            float(a, dt); play(a, dt);
        }
        g.callT -= dt; if (g.callT <= 0) { g.callT = lerp(w.call.every, g.R()); W.events.push({ a: g.all[0], kind: "call" }); }
    }
    // a group that is down may come up elsewhere: ahead of someone who has flown long over whales' water and seen none
    function owe(P, eye, dt) {
        const O = SEA_LIFE.owed; if (!P || !eye || P.y > 900) return;
        const G = W.groups.filter(g => g.whale); if (!G.length) return;
        if (G.some(g => g.state === "up" && Math.hypot(g.x - P.x, g.z - P.z) < 1600)) { W.owed = 0; return; }
        W.owed += dt; if (W.owed < O.secs) return;
        const v = Math.hypot(P.vx, P.vz), h0 = v > 3 ? Math.atan2(P.vx, P.vz) : W.t; W.owed = O.secs - 5;
        const g = G.filter(q => q.state === "down" && q.all.every(a => a.deep > SEA_LIFE.sight)).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (!g) return;
        // (they take some fifteen seconds to rise: so much further ahead)
        for (let i = 0; i < 8; i++) {
            const h = h0 + (g.R() - 0.5) * 0.9, d = lerp(O.near, g.R()) + v * 17, x = P.x + Math.sin(h) * d, z = P.z + Math.cos(h) * d; if (!okay(g, x, z, 20) || C.home && !C.home(g.species, x, z)) continue;
            const dx = x - g.x, dz = z - g.z; g.x = x; g.z = z; g.to = null; for (const a of g.all) { a.x += dx; a.z += dz; } g.t = 0; W.owed = 0; W.called++; return;
        }
    }

    // ---------- a step ----------
    // P: the aircraft, { x, y, z, vx, vy, vz, speed, afloat }, or null; eye: where it is watched from
    W.step = (dt, P, eye) => {
        W.t += dt; W.events.length = 0;
        if (eye && (look.t -= dt) <= 0) {
            look.t = 1; const at = C.homes(eye.x, eye.z);
            for (const g of [...W.groups]) if (Math.hypot(g.x - eye.x, g.z - eye.z) > g.k.ways.wake * 1.35 + 400) dropGroup(g);
            // the nearest first: when all of a kind are out, one further off gives way
            for (const h of at) {
                if (W.groups.some(g => g.id === h.id) || Math.hypot(h.x - eye.x, h.z - eye.z) > K[h.species].wake) continue;
                if (!wakeGroup(h)) { const far = W.groups.filter(g => g.species === h.species).sort((a, b) => Math.hypot(b.x - eye.x, b.z - eye.z) - Math.hypot(a.x - eye.x, a.z - eye.z))[0]; if (far && Math.hypot(far.x - eye.x, far.z - eye.z) > Math.max(2200, Math.hypot(h.x - eye.x, h.z - eye.z) * 1.6)) { dropGroup(far); wakeGroup(h); } }
            }
        }
        for (const g of W.groups) (g.whale ? whales : dolphins)(g, P, dt);
        owe(P, eye, dt);
        return W.events;
    };
    // everything moved: the view's middle (opensea.js), or a new flat frame, turned by `turn`
    W.move = (mp, turn = 0) => { const go = o => { const p = mp(o.x, o.z); o.x = p.x; o.z = p.z; }; for (const g of W.groups) { go(g); go(g.home); if (g.to) go(g.to); g.hd = wrap(g.hd + turn); for (const a of g.all) { go(a); a.hd = wrap(a.hd + turn); } } look.t = 0; };
    // the kinds an aircraft at p has now seen: near enough and at the surface
    W.seen = p => { const out = new Set(); for (const a of W.agents) if (!a.gone && !out.has(a.id) && Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) < a.k.ways.see && W.up(a)) out.add(a.id); return out; };
    // the animal met at (x, y, z) within r metres, or null: a line from the nose to the flukes, as the clip has them now, and
    // as thick as the body
    W.hit = (x, y, z, r = 0) => {
        for (const a of W.agents) {
            if (a.gone) continue; const L = a.k.length_m * a.size, B = a.k.ways.body, dx = x - a.x, dz = z - a.z; if (dx * dx + dz * dz > L * L * 0.4 + 60) continue;
            const q = pose(a), s = Math.sin(a.hd), c = Math.cos(a.hd), cl = Math.cos(q.lean * Math.PI / 180), h = L * B[0] * cl, on = clamp(dx * s + dz * c, -h, h), u = h > 0.01 ? on / h : 0, y0 = a.y + q.mid + (u > 0 ? (q.nose - q.mid) * u : (q.tail - q.mid) * -u), ex = dx - s * on, ez = dz - c * on, ey = y - y0;
            if (ex * ex + ey * ey + ez * ez < (L * B[1] + r) ** 2) return a;
        }
        return null;
    };
    W.wake = wakeGroup; W.drop = dropGroup; W.rise = rise; W.shot = shot; W.okay = okay;
    return W;
}

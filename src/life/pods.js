// ---------- how the dolphins and the whales live ----------
// The behaviour, with no drawing and no DOM (as src/life/herds.js for the animals ashore): src/life/opensea.js brings it into
// the world, src/life/creatures.js draws it, src/life/seavoices.js makes it heard, and the tests run it in Node.
//   Dolphins go about in a school round their home, up to breathe one after another, and now and then a few leap. They come to
// whatever floats, and under an aircraft low and slow over the water: beside the hull and at the bow while it moves, never touching
// it or coming up under it, and leaping only well away from it. They clear out of the way of one that takes off or alights.
// Shallow water turns them, and they never go where they would strand.
//   Whales come up, breathe some four times with a plume each, then lift the tail and are gone for minutes; they come up a few hundred
// metres off. Now and then a humpback rolls with a flipper up, and rarely it leaps. A calf keeps to its mother's side.
//   Whatever comes low and fast sends them down out of its way, and no part of a whale comes up near an aircraft or a boat
// on the water (SEA_LIFE.clear).
// Every animal rides the real waves (C.wave); its clips carry it up out of the depth it swims at (cruise_m under the
// surface) and back, so its place here is that depth's. Positions are metres from the view's middle (opensea.js moves it),
// x east, z south, y up from the sea's rest; headings turn from south (+z) towards east (+x), as the models face.
import { rng } from "../world/dmath.js";
import { SEA_LIFE } from "../data/creatures.js";

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (p, u) => p[0] + (p[1] - p[0]) * u;
const wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
const ease = (u, a, b) => { const t = clamp((u - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

// C: ground(x, z), the bottom (m, the sea's rest 0); wave(x, z), the surface now; lane(x, z), is this water kept for landing;
// boats(x, z), the boats at anchor near ([{ x, z, hd, half, wide }]); homes(x, z), what lives near ([{ id, species, x, z, n, calf, seed }]); max: how many of each kind at most
export function makePods(art, C, { max = SEA_LIFE.tiers.high } = {}) {
    const K = SEA_LIFE.kinds, kinds = new Map(art.creatures.filter(c => K[c.id]).map(c => [c.id, { ...c, clip: Object.fromEntries(c.clips.map(k => [k.name, k])), ways: K[c.id], whale: c.id !== "dolphin", cruise_m: K[c.id].cruise ?? c.cruise_m }]));
    const W = { agents: [], groups: [], events: [], t: 0, kinds, owed: 0, owedD: 0, called: 0 }, pools = new Map(), look = { t: 0 };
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
    function shot(a, name) { a.shot = name; if (/^leap/.test(name)) a.turn = 0; a.from = a.deep; setClip(a, name, 1, 0); }
    // what a clip marks as happening between two of its frames
    function marks(a, f0, f1) { const M = a.clip.marks, n = a.clip.frames; for (const m in M || {}) { const at = M[m]; if (typeof at !== "number") continue; const f = at * n; if (f0 < f && f1 >= f) W.events.push({ a, kind: m }); } }
    // where a clip has the nose, the middle and the flukes now (metres over its place), and its lean
    const now = { nose: 0, mid: 0, tail: 0, lean: 0 };
    function pose(a) {
        const P = a.clip.path; if (!P) { const h = a.peek > 0 ? -Math.sin(a.pitch) * a.k.length_m * 0.47 * a.size : 0; now.nose = h; now.tail = -h; now.mid = now.lean = 0; return now; }
        const u = a.frame / a.clip.frames, i = Math.min(P.length - 2, Math.floor(u * (P.length - 1))), p = P[i], q = P[i + 1], t = clamp((u - p[0]) / Math.max(1e-6, q[0] - p[0]), 0, 1), s = a.size;
        now.nose = (p[1] + (q[1] - p[1]) * t) * s; now.mid = (p[2] + (q[2] - p[2]) * t) * s; now.tail = (p[3] + (q[3] - p[3]) * t) * s; now.lean = p[4] + (q[4] - p[4]) * t; return now;
    }
    W.pose = pose;
    // is its back out of the water, or nearly?
    const top = a => a.y + pose(a).mid + a.k.height_m * 0.32 * a.size - a.sea;
    // which draws can show one: 1, some of it is out of the water; 2, some of it is under (with room for the waves along it)
    W.parts = a => { const q = pose(a), h = a.k.height_m * 0.6 * a.size + (a.k.whale ? 0.7 : 0.3); return (a.y + Math.max(q.nose, q.mid, q.tail) + h > a.sea ? 1 : 0) | (a.y + Math.min(q.nose, q.mid, q.tail) - h < a.sea ? 2 : 0); };
    W.up = a => !a.gone && top(a) > -0.6 * a.size;
    const air = a => a.shot && /^leap/.test(a.shot);

    // ---------- groups ----------
    function wakeGroup(h) {
        const free = pools.get(h.species), k = kinds.get(h.species); if (!free || !k) return null;
        let left = free.filter(a => a.gone && !a.group); const whale = k.whale, mate = k.ways.mate;
        // (the orcas: one old male, and the rest of the pod of the other shape)
        if (mate) left = left.slice(0, 1).concat((pools.get(mate) || []).filter(a => a.gone && !a.group));
        const n = Math.min(h.n + (whale && h.calf ? 1 : 0), left.length); if (n < (whale ? 1 : 3)) return null;
        const R = rng(h.seed ^ 0x5ea11fe), g = { id: h.id, species: h.species, k, R, home: { x: h.x, z: h.z }, x: h.x, z: h.z, hd: R() * TAU, all: [], whale, patrol: h.patrol || null, way: 0, lureT: 0, show: 4, state: "roam", t: 0, tired: 0, leapT: lerp(K.dolphin.leap.every, R()), callT: 2 + R() * 6, to: null, warned: 0 };
        const small = h.calf && n > 1 ? n - 1 : -1;
        for (let i = 0; i < n; i++) {
            const a = left[i], young = i === small, r = k.herd.spacing_m; Object.assign(a, { group: g, R: rng((h.seed + i * 7919) | 0), i, gone: false, young, mother: null, shot: null, after: 0, done: false, last: null, fade: 1, roll: 0, pitch: 0, turn: 0, deep: 0, peek: 0, peekT: 0, want: 0, flee: 0, v: k.speeds.swim, next: 1 + R() * 14, breaths: 0 });
            a.size = (young ? (whale ? 0.42 : 0.62) : 0.9 + a.R() * 0.18) * (a.k.ways.scale || 1); a.tone = 0.92 + a.R() * 0.16; a.lag = a.R();
            const s = slotOf(g, a); a.x = g.x + s.x; a.z = g.z + s.z; a.hd = g.hd; a.clip = a.k.clip.swim; a.frame = a.R() * a.clip.frames; a.sea = C.wave(a.x, a.z); a.herd.state = "water"; g.all.push(a);
            if (whale) { a.phase = "down"; a.deep = a.want = K[h.species].depth; }
            a.y = a.sea - (a.k.cruise_m + a.deep) * a.size * (r ? 1 : 1);
        }
        if (small >= 0) g.all[small].mother = g.all[0];
        if (whale) { g.state = "down"; g.t = lerp([4, 90], R()); }
        W.groups.push(g); if (g.patrol) { for (const a of g.all) { a.deep = a.want = 0.3; a.y = a.sea - (a.k.cruise_m + a.deep) * a.size; } rise(g); } return g;
    }
    function dropGroup(g) { for (const a of g.all) { a.gone = true; a.group = null; a.y = -99; a.shot = null; } W.groups.splice(W.groups.indexOf(g), 1); }
    // each one's place in the school: a loose lens, the fourth or so behind the first, never in rows
    function slotOf(g, a) {
        const sp = g.k.herd.spacing_m * (g.k.ways.scale || 1) * 1.15, i = a.i, side = i % 2 ? 1 : -1, row = Math.ceil(i / 2), wob = a.lag || 0, along = -row * sp * (0.55 + 0.5 * wob), off = side * (row * 0.62 + 0.4 * wob) * sp * (g.whale ? 0.8 : 1);
        const s = Math.sin(g.hd), c = Math.cos(g.hd); return { x: s * along + c * off, z: c * along - s * off };
    }

    // ---------- the water ----------
    const okay = (g, x, z, more = 0) => C.ground(x, z) < -(g.k.ways.floor + more) && (!!g.patrol || !C.lane(x, z));
    // is the whole way from a to b deep enough?
    function open(g, x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 40)); for (let i = 1; i <= n; i++) if (!okay(g, x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, 0.6)) return false; return true; }
    function pickWay(g, near, far) {
        const w = g.k.ways; for (let i = 0; i < 14; i++) {
            const home = Math.hypot(g.x - g.home.x, g.z - g.home.z) > w.roam || i > 9, a = home ? Math.atan2(g.home.x - g.x, g.home.z - g.z) + (g.R() - 0.5) * 1.6 : g.hd + (g.R() - 0.5) * (1.4 + i * 0.5), d = near + (far - near) * g.R();
            const x = g.x + Math.sin(a) * d, z = g.z + Math.cos(a) * d; if (open(g, g.x, g.z, x, z)) return { x, z };
        }
        return null;
    }
    // ----- keeping clear of aircraft and boats on the water -----
    // what floats near, once a step: the aircraft (P.hd: the way it points) and the boats, each a line `half` metres either way,
    // and `wide`, how much further than a small aircraft's hull its sides are from that line
    const afloat = []; let boatT = 0, boats = [];
    function floats(P, eye, dt) {
        if (C.boats && (boatT -= dt) <= 0) { boatT = 2; const at = eye || P; boats = at ? C.boats(at.x, at.z) : []; }
        afloat.length = 0; for (const b of boats) afloat.push({ x: b.x, z: b.z, hd: b.hd, half: b.half, wide: b.wide || 0, vx: 0, vz: 0 });
        if (P && (P.afloat || P.y < 6 && P.speed < 16)) afloat.push({ x: P.x, z: P.z, hd: P.hd !== undefined ? P.hd : Math.atan2(P.vx, P.vz), half: 5, wide: 0, vx: P.vx, vz: P.vz, craft: true });
    }
    // how near two lines on the water come (each: middle, way it points, half its length)
    function apart(ax, az, ah, al, bx, bz, bh, bl) {
        const ux = Math.sin(ah), uz = Math.cos(ah), vx = Math.sin(bh), vz = Math.cos(bh), rx = ax - bx, rz = az - bz, b = ux * vx + uz * vz, c = ux * rx + uz * rz, f = vx * rx + vz * rz, D = 1 - b * b;
        let s = D > 1e-6 ? clamp((b * f - c) / D, -al, al) : 0, t = clamp(b * s + f, -bl, bl); s = clamp(b * t - c, -al, al);
        return Math.hypot(rx + ux * s - vx * t, rz + uz * s - vz * t);
    }
    // from the nearest part of an animal, its flippers and flukes included, to the nearest thing afloat, `t` seconds from now
    function clearance(a, t = 0) {
        let d = 1e9; const h = a.k.length_m * a.size * 0.5, x = a.x + Math.sin(a.hd) * a.v * t, z = a.z + Math.cos(a.hd) * a.v * t;
        for (const b of afloat) d = Math.min(d, apart(x, z, a.hd, h, b.x + b.vx * t, b.z + b.vz * t, b.hd, b.half) - b.wide - a.k.ways.reach * a.size);
        return d;
    }
    W.clearance = clearance;
    const soon = a => { let d = 1e9; for (let t = 0; t <= 9; t += 1.5) d = Math.min(d, clearance(a, t)); return d; };
    const crowded = (x, z, r) => afloat.some(b => Math.hypot(b.x + b.vx * 8 - x, b.z + b.vz * 8 - z) < r || Math.hypot(b.x - x, b.z - z) < r);
    // taking off from the water, or coming down on to it
    const running = P => P && Math.hypot(P.vx, P.vz) > K.dolphin.visit.ride && (P.afloat || P.y < 14 && P.vy < 1.5);
    // how near something moving comes to (x, z), and when (s), if it holds its course
    function passes(P, x, z, most = 6) { const rx = x - P.x, rz = z - P.z, v2 = P.vx * P.vx + P.vz * P.vz, t = v2 > 1 ? clamp((rx * P.vx + rz * P.vz) / v2, 0, most) : 0; return { d: Math.hypot(rx - P.vx * t, rz - P.vz * t), t }; }
    const low = P => P && P.speed > SEA_LIFE.clear.fast && P.y < SEA_LIFE.clear.low + Math.max(0, -P.vy) * 3;

    // ---------- moving one animal ----------
    // towards (tx, tz), at speed v: a turn no tighter than its own, and away from water too shallow for it
    function swim(a, tx, tz, v, dt) {
        const k = a.k, rad = k.turn_radius_m * a.size * (a.v > k.speeds.swim * 1.6 ? 1.6 : 1), most = Math.max(0.5, a.v) / rad * dt * (a.shot ? 0.25 : 1);
        a.v += air(a) ? clamp(v - a.v, -dt * 8, dt * 8) : clamp(v - a.v, -dt * k.speeds.swim * 0.7, dt * k.speeds.swim * 0.9);
        let want = air(a) ? 0 : wrap(Math.atan2(tx - a.x, tz - a.z) - a.hd);      // (a leap holds its line)
        // the bottom ahead: turn to the deeper side in time
        const s = Math.sin(a.hd), c = Math.cos(a.hd), ahead = Math.max(3 * a.k.length_m, a.v * 3), fl = k.ways.floor;
        if (!air(a) && C.ground(a.x + s * ahead, a.z + c * ahead) > -fl) { const q = h => C.ground(a.x + Math.sin(a.hd + h) * ahead, a.z + Math.cos(a.hd + h) * ahead), l = Math.min(q(0.9), q(1.7)), r = Math.min(q(-0.9), q(-1.7)); want = l < r ? 1.8 : -1.8; a.v = Math.min(a.v, Math.max(1, v * 0.7)); }
        // (a body in water: it takes a moment to begin a turn and to end one, or a crowd's pushing would shake its head)
        a.turn += (clamp(want * dt * 3, -most, most) / Math.max(dt, 1e-4) - a.turn) * Math.min(1, dt * 5); const turn = a.turn * dt; a.hd = wrap(a.hd + turn);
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
        if (M) { if (a.flee > 0) a.from += Math.min(4.2 * dt, Math.max(0, 9 - a.from)); a.deep = a.from + M[2] * ease(a.frame / a.clip.frames, M[0], M[1]); }
        else { const up = k.whale ? 1.5 : 1.1, down = a.flee > 0 ? (k.whale ? 4.2 : 3.4) : up; a.deep += clamp((a.flee > 0 ? Math.max(a.want, k.whale ? 9 : 4) : a.want) - a.deep, -up * dt, down * dt); }
        const bottom = C.ground(a.x, a.z) + k.height_m * 0.62 * a.size, y = a.sea - k.cruise_m * a.size - a.deep;
        const p = a.peek > 0 ? ease(a.peek, 0, 1) : 0; a.y = Math.max(y, Math.min(bottom, a.sea - k.height_m * 0.45 * a.size)) + 1.05 * a.size * p; a.gaze = a.sea; a.depth = a.deep;
        // it leans with its way down or up between the clips
        const lean = a.shot ? 0 : clamp((a.deep - (a.deep0 ?? a.deep)) / Math.max(dt, 1e-4) / Math.max(1.2, a.v), -0.6, 0.6); a.deep0 = a.deep; a.pitch += (lean * (1 - p) - 0.95 * p - a.pitch) * Math.min(1, dt * (p > 0 ? 5 : 1.6));
    }
    function play(a, dt) {
        const c = a.clip, f0 = a.frame; a.frame += dt * c.fps * a.rate; marks(a, f0, a.frame);
        if (c.loop) { if (a.frame >= c.frames) a.frame %= c.frames; } else if (a.frame >= c.frames - 1) { a.frame = c.frames - 1.001; a.done = true; }
        if (a.fade < 1) { a.fade = Math.min(1, a.fade + dt / a.fadeS); const l = a.last; if (l) { l.frame += dt * l.clip.fps * l.rate; l.frame = l.clip.loop ? l.frame % l.clip.frames : Math.min(l.frame, l.clip.frames - 1.001); } if (a.fade >= 1) a.last = null; }
    }

    // ---------- dolphins ----------
    // no two in one place: where two bodies (each a line from head to tail) come nearer than their girth, both give way sideways by half, and the lower one down
    function elbow(g, dt) {
        const L = g.all, k = Math.min(1, dt * 9); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
            const a = L[i], b = L[j], rx = a.x - b.x, rz = a.z - b.z; if (rx * rx + rz * rz > 9 || (air(a) && air(b))) continue;
            const ax = Math.sin(a.hd), az = Math.cos(a.hd), bx = Math.sin(b.hd), bz = Math.cos(b.hd), size = (a.size + b.size) / 2, h = 0.95 * size, room = 0.85 * size, u = ax * bx + az * bz, c = ax * rx + az * rz, f = bx * rx + bz * rz, n = 1 - u * u;
            let s = n > 1e-3 ? clamp((u * f - c) / n, -h, h) : 0; const e = clamp(u * s + f, -h, h); s = clamp(u * e - c, -h, h);
            let dx = rx + ax * s - bx * e, dz = rz + az * s - bz * e; const dy = a.y - b.y, flat = Math.hypot(dx, dz), d = Math.hypot(flat, dy); if (d >= room) continue;
            // (one right over the other: to a's right hand)
            if (flat < 0.05) { dx = az; dz = -ax; } else { dx /= flat; dz /= flat; }
            const q = (room - d) * k, wa = air(a) ? 0 : air(b) ? 1 : 0.5, wb = 1 - wa; a.x += dx * q * wa; a.z += dz * q * wa; b.x -= dx * q * wb; b.z -= dz * q * wb;      // (one that leaps holds its line)
            const low = dy < 0 ? a : b; if (!air(low) && -C.ground(low.x, low.z) > 5) low.deep += q * (u > 0.8 ? 0.5 : 1); offHull(a); offHull(b);
        }
    }
    // how near one is to one thing afloat, `t` seconds from now
    const clearance1 = (a, b, t) => apart(a.x + Math.sin(a.hd) * a.v * t, a.z + Math.cos(a.hd) * a.v * t, a.hd, a.k.length_m * a.size * 0.5, b.x + b.vx * t, b.z + b.vz * t, b.hd, b.half) - b.wide - 0.3;
    // would a leap begun now stay clear of all that floats, from the way up to the splash?
    const leapClear = a => { for (const b of afloat) for (let t = 0; t <= 4.2; t += 0.35) { const v = Math.max(a.v, 5.6); if (apart(a.x + Math.sin(a.hd) * v * t, a.z + Math.cos(a.hd) * v * t, a.hd, 1.4, b.x + b.vx * t, b.z + b.vz * t, b.hd, b.half) - b.wide < SEA_LIFE.clear.leap + 2.6) return false; } return true; };
    // the last word: none is ever in the hull's own water, however it is thrown about (a rounded line round it, so it slides off)
    function offHull(a) {
        for (const b of afloat) {
            const s = Math.sin(b.hd), c = Math.cos(b.hd), on = clamp((a.x - b.x) * s + (a.z - b.z) * c, -b.half, b.half), dx = a.x - b.x - s * on, dz = a.z - b.z - c * on, d = Math.hypot(dx, dz), r = SEA_LIFE.clear.hull + b.wide + 0.9 * a.size;
            if (d < r) { const k = d > 1e-3 ? (r - d) / d : 0; a.x += dx * k; a.z += dz * k; }
        }
    }
    // a boat at anchor near enough to look at
    function boatBy(g) { let best = null, d = SEA_LIFE.kinds.dolphin.visit.boat * (g.state === "visit" ? 1.5 : 1); for (const b of afloat) { if (b.craft) continue; const q = Math.hypot(b.x - g.x, b.z - g.z); if (q < d && okay(g, b.x, b.z)) { d = q; best = b; } } return best && { ...best, y: 0, vy: 0, speed: 0, afloat: true }; }
    // what they would come to: something afloat, or an aircraft low and slow over the water
    function company(P, g) {
        const V = K.dolphin.visit; if (!P || P.y > V.low || P.speed > V.slow) return false;
        const d = Math.hypot(P.x - g.x, P.z - g.z); return d < V.near * (g.state === "visit" ? 1.5 : 1) && okay(g, P.x, P.z);
    }
    function dolphins(g, P, dt) {
        const V = K.dolphin.visit, sp = g.k.speeds; g.t += dt; g.tired -= dt; g.leapT -= dt;
        // Q: what they keep company with, the aircraft before any boat
        const Q = company(P, g) ? P : boatBy(g), near = !!Q, fast = Q ? Math.hypot(Q.vx, Q.vz) : 0;
        if (g.state === "roam" && near && g.tired <= 0) { g.state = "visit"; g.t = 0; g.stay = lerp(V.stay, g.R()) * (Q.afloat ? 1.6 : 1); }
        else if (g.state === "visit" && (!near || g.t > g.stay)) { g.state = "roam"; g.tired = near ? lerp(V.rest, g.R()) : 12; g.to = null; }
        let tx, tz, v;
        if (g.state === "visit") {
            // ahead of it: where it will be when they get there, so far as they can
            const d = Math.hypot(Q.x - g.x, Q.z - g.z), t = fast > V.ride ? clamp(d / sp.fast * 0.5, 0, 9) : 0; tx = Q.x + Q.vx * t; tz = Q.z + Q.vz * t; v = d > 60 ? sp.fast : Math.max(sp.glide, fast);
            if (!okay(g, tx, tz)) { tx = Q.x; tz = Q.z; }
        } else {
            if (!g.to || Math.hypot(g.to.x - g.x, g.to.z - g.z) < 25 || (g.look = (g.look || 0) - dt) < 0) { if (!g.to || g.look >= 0 || !open(g, g.x, g.z, g.to.x, g.to.z)) g.to = pickWay(g, 120, 420) || { x: g.home.x, z: g.home.z }; g.look = 4; }
            tx = g.to.x; tz = g.to.z; v = sp.swim * 0.9;
        }
        // the middle of the school, which the slots hang from (close to what it visits it goes straight in and rests there, not round and round it)
        const gd = Math.hypot(tx - g.x, tz - g.z), come = g.state === "visit" && gd < 12, off = !come ? wrap(Math.atan2(tx - g.x, tz - g.z) - g.hd) : 0; g.hd = wrap(g.hd + clamp(off, -0.35 * dt, 0.35 * dt) * (g.state === "visit" ? 4 : 1));
        const gv = Math.min(v, gd / Math.max(dt, 0.02)), on = come ? (gd > 1e-6 ? gv * dt / gd : 0) : gv * dt, gx = g.x + (come ? tx - g.x : Math.sin(g.hd)) * on, gz = g.z + (come ? tz - g.z : Math.cos(g.hd)) * on; if (C.ground(gx, gz) < -g.k.ways.floor || g.state === "visit") { g.x = gx; g.z = gz; } else { g.to = null; g.hd = wrap(g.hd + 1.2 * dt); }
        // a bout of leaps
        if (g.leapT <= 0) { g.leapT = lerp(K.dolphin.leap.every, g.R()) * (g.state === "visit" ? 0.4 : 1); g.leaps = Math.round(lerp(K.dolphin.leap.n, g.R())); g.bout = 12; g.nextLeap = 0; }
        g.bout = (g.bout || 0) - dt; g.nextLeap = (g.nextLeap || 0) - dt; if (g.bout <= 0) g.leaps = 0; let leap = g.leaps && g.nextLeap <= 0 ? 1 : 0;
        // by an aircraft at rest one of them now and then comes to where its pilot looks, ahead and to his open side (the left), lifts its head and looks at him
        const rest = !!P && Q === P && P.afloat && fast < 1.6 && g.state === "visit", ps = rest ? Math.sin(P.hd) : 0, pc = rest ? Math.cos(P.hd) : 0, px = rest ? P.x + ps * 3.4 + pc * 5.6 : 0, pz = rest ? P.z + pc * 3.4 - ps * 5.6 : 0;
        if (!rest) { g.guest = null; g.guestT = 3; }
        else if ((g.guestT = (g.guestT ?? 3) - dt) < 0 && !(g.guest && g.guest.peek > 0)) { let best = 24; if (g.guest) { g.guest = null; g.guestT = 2; } else for (const a of g.all) { const d = Math.hypot(a.x - px, a.z - pz) + 3 * Math.abs(wrap(Math.atan2(px - a.x, pz - a.z) - a.hd)); if (!a.young && !a.shot && !a.flee && d < best) { best = d; g.guest = a; g.guestT = 16; } } }
        const busy = g.all.filter(a => a.shot).length, danger = low(P), run = running(P);
        for (const a of g.all) {
            a.next -= dt; a.flee = Math.max(0, a.flee - dt); a.lookT = (a.lookT || 8) - dt;
            const pass = danger ? passes(P, a.x, a.z) : null, risk = pass && pass.t < 5 && pass.d < SEA_LIFE.clear.dolphin * (P.y > 9 ? 0.7 : 1);
            if (risk) a.flee = 2.2;
            // one that takes off or alights has its way clear, on both sides of it
            const way = run ? passes(P, a.x, a.z) : null, aside = way && way.d < SEA_LIFE.clear.run; if (aside) a.flee = Math.max(a.flee, 1.5);
            // ----- where it wants to be -----
            let x, z, vv, clip = null;
            // by an aircraft at rest on the water it comes up where the pilot sees it, ahead or to the side; one that has long held its breath comes up where it is
            const shown = !P || Q !== P || !P.afloat || fast >= 1.6 || g.state !== "visit" || a.next < -14 || (a.x - P.x) * Math.sin(P.hd) + (a.z - P.z) * Math.cos(P.hd) > 1;
            if (g.state === "visit" && fast < V.ride && Math.hypot(Q.x - a.x, Q.z - a.z) < 90) {
                if (fast < 1.6) {
                    // round and round whatever lies still, near enough to look up at whoever is in it
                    const B = afloat.find(b => Q === P ? b.craft : b.x === Q.x && b.z === Q.z) || { x: Q.x, z: Q.z, hd: 0, half: 0, wide: 0 }, s = Math.sin(B.hd), c = Math.cos(B.hd), on = clamp((a.x - B.x) * s + (a.z - B.z) * c, -B.half, B.half), qx = B.x + s * on, qz = B.z + c * on, r = 3.6 + B.wide + (a.i % 4) * 2.4 + a.lag * 1.6, way = a.i % 3 ? 1 : -1, an = Math.atan2(a.x - qx, a.z - qz) + way * Math.min(1.1, 4 / r); x = qx + Math.sin(an) * r + s * Math.cos(an - B.hd + way * 1.57) * 2; z = qz + Math.cos(an) * r + c * Math.cos(an - B.hd + way * 1.57) * 2; vv = sp.glide * (1.05 + 0.35 * a.lag);
                    if (a === g.guest) { x = px; z = pz; vv = Math.hypot(px - a.x, pz - a.z) > 7 ? sp.swim : sp.glide; if (!a.shot && !(a.peek > 0) && a.deep < 0.3 && Math.hypot(px - a.x, pz - a.z) < 1.6) { g.guestT = 10 + 7 * g.R(); a.peekT = 6; } }
                    else if (a.lookT < 0 && shown && !a.shot && a.deep < 0.3 && busy < 3) { a.lookT = 14 + a.R() * 26; shot(a, "look"); }
                } else {
                    // at the bow and along the sides
                    const h = Math.atan2(Q.vx, Q.vz), side = a.i % 2 ? 1 : -1, row = a.i >> 1, on = 5.5 - row * 2.9 + 0.6 * Math.sin(W.t * 0.3 + a.lag * 6), o = side * (3.3 + 1.1 * (row % 3) + 0.3 * a.lag), s = Math.sin(h), c = Math.cos(h), lead = 1.2;
                    x = Q.x + s * (on + fast * lead) + c * o; z = Q.z + c * (on + fast * lead) - s * o; const err = (x - fast * lead * s - a.x) * s + (z - fast * lead * c - a.z) * c; vv = clamp(fast + err * 0.6, 1, sp.fast * 1.4); clip = fast > 2.6 && fast < 6.4 ? "ride" : null;
                }
            } else { const s = slotOf(g, a), h = a.mother; x = g.x + s.x; z = g.z + s.z; if (h) { x = h.x + Math.cos(h.hd) * 1.1; z = h.z - Math.sin(h.hd) * 1.1; } const d = Math.hypot(x - a.x, z - a.z), lead = 6; const on = (x - a.x) * Math.sin(g.hd) + (z - a.z) * Math.cos(g.hd); x += Math.sin(g.hd) * lead; z += Math.cos(g.hd) * lead; vv = clamp(gv + on * 0.35 + (d > 12 ? 2 : 0), 1.1, sp.fast * 1.35); }
            // room for one another, and for the hull
            let duck = 0;       // (of two that meet the later goes under the other)
            for (const b of g.all) if (b !== a) { const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz); if (d < 2) { if (b.i < a.i) duck = Math.max(duck, b.deep + 0.8); const c = Math.cos(a.hd), s = Math.sin(a.hd), q = (dx * c - dz * s || a.i - b.i) >= 0 ? 4 * (2 - d) : -4 * (2 - d); x += c * q; z -= s * q; } }
            let hull = 1e9; for (const b of afloat) {
                const s = Math.sin(b.hd), c = Math.cos(b.hd), side = (a.x - b.x) * c - (a.z - b.z) * s >= 0 ? 1 : -1, d = clearance1(a, b, 0.7); hull = Math.min(hull, clearance1(a, b, 0));
                // too near: away from its side, and down
                if (Math.min(hull, d) < 3) { x = a.x + c * side * 8 + b.vx * 0.5; z = a.z - s * side * 8 + b.vz * 0.5; }
            }
            if (aside) { const h = Math.atan2(P.vx, P.vz), s = Math.sin(h), c = Math.cos(h), side = (a.x - P.x) * c - (a.z - P.z) * s >= 0 ? 1 : -1; x = a.x + c * side * 30; z = a.z - s * side * 30; vv = sp.fast * 1.3; }
            // ----- what it does -----
            if (a.shot && a.done) { if (a.shot === "surface" || air(a)) a.next = lerp(K.dolphin.breath, a.R()) * (a.young ? 0.6 : 1) * (g.state === "visit" ? 0.8 : 1); if (air(a)) { a.pace = a.clip.speed_mps; a.after = 3; } a.shot = null; }
            // (the one that looks at the pilot stands in the water with its head out for some seconds, and turns to him)
            if (a.peekT > 0) { a.peekT -= dt; if (a !== g.guest || a.flee > 0) a.peekT = 0; }
            if (a.peekT > 0 || a.peek > 0) { a.peek = clamp((a.peek || 0) + (a.peekT > 0 ? dt : -dt) * 0.8, 0, 1); if (!(a.peek > 0) && a === g.guest) g.guest = null; }
            const c = a.shot ? a.clip.speed_mps : 0;
            // (out of a leap it goes on at the speed it leapt with, for a while)
            if (!a.shot && a.after > 0) { a.after -= dt; vv = Math.max(vv, a.pace); }
            swim(a, x, z, a.peek > 0 ? 0.25 : air(a) ? c : a.shot ? Math.max(c * 0.8, Math.min(vv, c * 1.3)) : vv, dt);
            if (a.peek > 0 && P) a.hd = wrap(a.hd + clamp(wrap(Math.atan2(P.x - a.x, P.z - a.z) - a.hd), -0.9 * dt, 0.9 * dt));
            offHull(a);
            if (!a.shot) {
                const wantsUp = a.next <= 0, water = -C.ground(a.x, a.z); a.want = wantsUp || g.leaps > 0 ? 0 : 0.25 + 1.1 * a.lag + 0.5 * Math.sin(W.t * 0.35 + a.lag * 9); if (water < 5) a.want = Math.min(a.want, 0.2);
                if (a === g.guest) a.want = 0; else if (duck > 0 && water > 5 && a.next > -5) a.want = Math.max(a.want, duck);
                // close under a side it stays down till it is out from there
                if (hull < 2.6 && water > 4) a.want = Math.max(a.want, 1.2);
                if (!a.flee && !(a.peek > 0) && a.deep < 0.12 && hull > 2.6) {
                    // leaps want deep water, room, and nothing coming
                    // (and it goes the way the school goes, with deep water where it will come down)
                    const clear = water > 6 && Math.abs(wrap(a.hd - g.hd)) < 0.4 && C.ground(a.x + Math.sin(a.hd) * 14, a.z + Math.cos(a.hd) * 14) < -6 && !(danger && passes(P, a.x, a.z).d < 26) && !run && leapClear(a);
                    if (leap > 0 && clear && !a.young && a.v > 2.1) { leap = 0; g.leaps--; g.nextLeap = 0.45 + 0.7 * a.R(); a.next = 6; const u = a.R(); shot(a, u < 0.2 ? "leap_low" : u > 0.9 ? "leap_turn" : "leap"); }
                    else if (g.state === "visit" && danger && clear && a.v > 3 && Math.hypot(P.x - a.x, P.z - a.z) < 170 && g.all.filter(air).length < 3 && a.R() < dt * 0.5) shot(a, a.R() < 0.5 ? "leap" : "leap_low");
                    else if (wantsUp && shown && busy < Math.max(2, Math.ceil(g.all.length / 3))) shot(a, "surface");
                }
                if (!a.shot) { const name = clip || (a.v < 1.9 ? "glide" : a.v < 4.9 ? "swim" : "fast"); setClip(a, name, clamp(a.v / a.k.clip[name].speed_mps, 0.6, 1.6)); }
            }
            float(a, dt); play(a, dt);
        }
        elbow(g, dt);
        g.callT -= dt; if (g.callT <= 0) { g.callT = lerp(K.dolphin.call.every, g.R()); W.events.push({ a: g.all[Math.floor(g.R() * g.all.length)], kind: "call" }); }
    }

    // ---------- whales ----------
    function rise(g) { g.state = "up"; g.t = 0; g.sent = false; for (const a of g.all) { a.phase = "up"; a.breaths = 0; a.count = Math.round(lerp(g.k.ways.breaths, g.R())); a.want = 0; a.next = a.i * (2 + 3 * g.R()); a.trick = null; const u = g.R() * 10, w = g.k.ways; if (!a.young && a.i === 0) a.trick = u < w.breach ? "breach" : u < w.breach + w.roll ? "roll" : null; } }
    function whales(g, P, dt) {
        const w = g.k.ways, sp = g.k.speeds; g.t -= dt;
        const watched = w.show && P && Math.hypot(g.x - P.x, g.z - P.z) < w.show.near;
        // (whoever comes flying finds them up)
        if (watched && g.state === "down") g.t = Math.min(g.t, 1);
        if (g.state === "down") { if (g.t <= 0 && okay(g, g.x, g.z) && !crowded(g.x, g.z, SEA_LIFE.clear.rise)) rise(g); }
        else if (g.all.every(a => a.phase === "down")) { g.state = "down"; g.t = lerp(w.under, g.R()); g.to = pickWay(g, w.off[0], w.off[1]); }
        // a pod on patrol goes from mark to mark, or to where something stirs (W.lure)
        if (g.patrol) {
            g.lureT -= dt;
            if (g.lureT <= 0) {
                if (!g.to || Math.hypot(g.to.x - g.x, g.to.z - g.z) < 60) g.way = (g.way + 1) % g.patrol.length;
                const q = g.patrol[g.way]; g.to = { x: g.home.x + q[0], z: g.home.z + q[1] };
            }
        }
        if (!g.to || (!g.patrol && Math.hypot(g.to.x - g.x, g.to.z - g.z) < 60)) g.to = pickWay(g, 300, 900) || { x: g.home.x, z: g.home.z };
        const off = wrap(Math.atan2(g.to.x - g.x, g.to.z - g.z) - g.hd), rate = w.turn || 0.05; g.hd = wrap(g.hd + clamp(off, -rate * dt, rate * dt));
        // one of them leaps every so often while there is somebody to see it
        if (watched && (g.show -= dt) <= 0) {
            const can = g.all.filter(a => !a.shot && !a.young && !a.flee && a.phase === "up" && a.deep < 0.6 && -C.ground(a.x, a.z) > a.k.length_m * 1.6);
            if (can.length) { const a = can[Math.floor(g.R() * can.length)]; shot(a, "breach"); g.show = lerp(w.show.every, g.R()); } else g.show = 2;
        }
        // (under, they go a little faster than they show; the middle never leaves water deep enough)
        const gv = sp.swim * (g.state === "down" ? 1.15 : 0.8), gx = g.x + Math.sin(g.hd) * gv * dt, gz = g.z + Math.cos(g.hd) * gv * dt; if (okay(g, gx, gz)) { g.x = gx; g.z = gz; } else { g.to = { x: g.home.x, z: g.home.z }; g.hd = wrap(g.hd + 0.3 * dt); }
        const danger = low(P);
        for (const a of g.all) {
            a.next -= dt; a.flee = Math.max(0, a.flee - dt);
            if (danger && a.phase === "up") { const down = P.vy < -0.5 || P.afloat, q = passes(P, a.x, a.z, 14); if (down ? q.t < 14 && q.d < SEA_LIFE.clear.boat + 10 + a.k.length_m * a.size * 0.5 + a.k.ways.reach : q.t < 6 && q.d < SEA_LIFE.clear.whale * (P.y > 9 ? 0.6 : 1)) { a.flee = 9; a.count = Math.min(a.count, a.breaths + 1); } }
            // nothing of it comes up, or stays up, near what floats
            if (afloat.length && a.deep < 9 && soon(a) < SEA_LIFE.clear.boat + 25) { a.flee = Math.max(a.flee, 4); a.count = Math.min(a.count, a.breaths + 1); }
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
        const G = W.groups.filter(g => g.whale && !g.patrol); if (!G.length) return;
        if (G.some(g => g.state === "up" && Math.hypot(g.x - P.x, g.z - P.z) < 1600)) { W.owed = 0; return; }
        W.owed += dt; if (W.owed < O.secs) return;
        const v = Math.hypot(P.vx, P.vz), h0 = v > 3 ? Math.atan2(P.vx, P.vz) : W.t; W.owed = O.secs - 5;
        const g = G.filter(q => q.state === "down" && q.all.every(a => a.deep > SEA_LIFE.sight)).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (!g) return;
        // (they take some fifteen seconds to rise: so much further ahead)
        for (let i = 0; i < 8; i++) {
            const h = h0 + (g.R() - 0.5) * 0.9, d = lerp(O.near, g.R()) + v * 17, x = P.x + Math.sin(h) * d, z = P.z + Math.cos(h) * d; if (!okay(g, x, z, 20) || crowded(x, z, SEA_LIFE.clear.rise) || C.home && !C.home(g.species, x, z)) continue;
            const dx = x - g.x, dz = z - g.z; g.x = x; g.z = z; g.to = null; for (const a of g.all) { a.x += dx; a.z += dz; } g.t = 0; W.owed = 0; W.called++; return;
        }
    }

    // and a school of dolphins, too far off to be seen, is met on the way by someone who flies out low and has seen none
    function oweD(P, eye, dt) {
        const O = SEA_LIFE.owed.dolphin; if (!P || !eye || P.afloat || P.y > O.low) return;
        const v = Math.hypot(P.vx, P.vz), G = W.groups.filter(g => !g.whale), off = g => Math.hypot(g.x - P.x, g.z - P.z); if (v < 12 || !G.length) return;
        if (G.some(g => off(g) < 450)) { W.owedD = 0; return; }
        W.owedD += dt; if (W.owedD < O.secs) return;
        W.owedD = O.secs - 3; const h0 = Math.atan2(P.vx, P.vz); let g = null, best = 1e18; for (const q of G) if (off(q) < best && q.all.every(a => Math.hypot(a.x - P.x, a.z - P.z) > O.from)) { best = off(q); g = q; } if (!g) return;
        for (let i = 0; i < 8; i++) {
            const h = h0 + (g.R() - 0.5) * 0.3, d = lerp(O.near, g.R()) + v * 4, x = P.x + Math.sin(h) * d, z = P.z + Math.cos(h) * d; if (!okay(g, x, z, 3)) continue;
            const dx = x - g.x, dz = z - g.z; g.x = x; g.z = z; g.to = null; for (const a of g.all) { a.x += dx; a.z += dz; } W.owedD = 0; W.called++; return;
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
        floats(P, eye, dt);
        for (const g of W.groups) (g.whale ? whales : dolphins)(g, P, dt);
        // how long some of it has been out of the water: the film on its skin runs off with that (wetskin.js)
        for (const a of W.agents) if (!a.gone) a.dry = top(a) > 0 ? Math.min(11.5, (a.dry || 0) + dt) : 0;
        owe(P, eye, dt); oweD(P, eye, dt);
        return W.events;
    };
    // everything moved: the view's middle (opensea.js), or a new flat frame, turned by `turn`
    W.move = (mp, turn = 0) => { boatT = 0; const go = o => { const p = mp(o.x, o.z); o.x = p.x; o.z = p.z; }; for (const g of W.groups) { go(g); go(g.home); if (g.to) go(g.to); g.hd = wrap(g.hd + turn); for (const a of g.all) { go(a); a.hd = wrap(a.hd + turn); } } look.t = 0; };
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
    // something stirs at (x, z): pods on patrol within `far` m go and look, for `secs` s
    W.lure = (x, z, secs = 30, far = 900) => { for (const g of W.groups) if (g.patrol && Math.hypot(g.x - x, g.z - z) < far && okay(g, x, z)) { g.to = { x, z }; g.lureT = secs; } };
    W.wake = wakeGroup; W.drop = dropGroup; W.rise = rise; W.shot = shot; W.okay = okay;
    return W;
}

// ---------- how a reef's animals live ----------
// The behaviour, with no drawing and no DOM (as src/life/pods.js): src/life/reefview.js draws it and makes it splash, and the tests run
// it in Node. Mantas circle slowly just under the surface, and now and then one rolls, shows its wingtips or leaps clear; spotted rays
// fly in squadrons over the sand; turtles graze, come up to breathe and go down again; sharks patrol inside the reef; the shoals
// turn and shimmer and open under an aircraft that passes over; birds wheel over them and dive. Nothing goes away from the
// aircraft altogether: it moves over, dives a little or leaps.
//   Places are metres from the island's middle (x east, z south), y up from the sea's rest; hd: the heading, 0 looks along +z,
// turning towards +x; pitch: nose up positive; roll: right side down positive. Each animal has its own stream of chance from the
// island's seed, and time goes in fixed steps, so the same flight finds the same reef.
import { PI, TAU, clamp, datan2, dcos, dsin, hypot, rng } from "../world/dmath.js";
import { KINDS, REEFS } from "../data/reeflife.js";

export const STEP = 1 / 30;
const CELL = 6, FAR = 900;
const wrap = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const lerp = (p, u) => p[0] + (p[1] - p[0]) * u;

// key: the island's; seed: its seed; ground(x, z): the ground from the island's middle; low: the lower tier's numbers
// lazy: the groups are made one at each call of R.more() (finding water for them takes 0.1 s of asking the ground in all)
export function makeReef(key, seed, land, { low = false, lazy = false } = {}) {
    const D = REEFS[key]; if (!D) return null;
    // the ground is asked for hundreds of times a step: kept at the corners of CELL m squares, and read between them
    const kept = new Map();
    const at = (i, j) => { const k = i * 65536 + j; let h = kept.get(k); if (h === undefined) kept.set(k, h = land(i * CELL, j * CELL)); return h; };
    const ground = (x, z) => { const fx = x / CELL, fz = z / CELL, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j, a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); return (a + (b - a) * u) * (1 - w) + (c + (d - c) * u) * w; };
    const R = { key, D, ground, t: 0, left: 0, animals: [], groups: [], shoals: [], events: [], kinds: {} };
    const col = low ? 1 : 0, deep = (x, z, need) => ground(x, z) < -need;
    const animal = (kind, g, r) => {
        const K = KINDS[kind], a = { kind, g, x: 0, y: -1, z: 0, hd: r() * TAU - PI, pitch: 0, roll: 0, size: lerp(K.size, r()), ph: r() * TAU, amp: 1, fold: 0, v: K.speed, t: r() * 20, state: "", k: 0, a: r(), b: r(), c: r(), dry: 0, vy: 0, r };
        R.animals.push(a); (R.kinds[kind] || (R.kinds[kind] = [])).push(a); return a;
    };
    // a ring a group goes round, drawn in until all of it is in water deep enough; the middle moved to such water first
    function ringAt(at, r, need) {
        let [x, z] = at;
        for (let i = 1; i <= 160 && !deep(x, z, need); i++) { const a = i * 2.4, d = 12 * Math.sqrt(i); x = at[0] + dcos(a) * d; z = at[1] + dsin(a) * d; }
        const fits = q => { for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; if (!deep(x + dcos(a) * q, z + dsin(a) * q, need)) return false; } return true; };
        // (where the ring asked for does not fit, the nearest middle round which most of it does)
        const x0 = x, z0 = z;
        for (let i = 1; i <= 120 && !fits(r * 0.6); i++) { const a = i * 2.4, d = 16 * Math.sqrt(i); x = x0 + dcos(a) * d; z = z0 + dsin(a) * d; }
        if (!fits(r * 0.6)) { x = x0; z = z0; }
        let q = r; while (q > 15 && !fits(q)) q *= 0.85;
        return { x, z, r: q };
    }
    let n = 0;
    const group = (kind, G) => { const r = rng(seed + 4100 + ++n * 131), g = { kind, G, r, all: [], a: r() * TAU, way: r() < 0.5 ? -1 : 1, x: 0, z: 0, hd: 0 }; R.groups.push(g); return g; };
    function* populate() {
    for (const kind of ["manta", "ray", "turtle", "fish", "whaleshark", "hammerhead"]) for (const G of D[kind] || []) {
        const count = G.n[col]; if (!count) { if (kind === "fish") R.shoals.push(null); continue; }
        const g = group(kind, G), r = g.r, K = KINDS[kind]; g.ring = G.oval ? { x: G.at[0], z: G.at[1], r: G.r, oval: G.oval } : ringAt(G.at, G.r, K.need);
        g.x = g.ring.x + dcos(g.a) * g.ring.r; g.z = g.ring.z + dsin(g.a) * g.ring.r; g.leap = 8 + r() * 25; g.act = 4 + r() * 10;
        if (kind === "fish") { g.x = g.ring.x; g.z = g.ring.z; R.shoals.push(g); }
        for (let i = 0; i < count; i++) {
            const a = animal(kind, g, rng(seed + 9000 + n * 977 + i * 7919)); g.all.push(a); a.i = i;
            // (its place in the group: rays in a loose V, the others scattered)
            if (kind === "ray") { const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1; a.ox = side * row * 4.4 + (a.b - 0.5) * 1.6; a.oz = -row * 3.8 + (a.c - 0.5) * 1.8; }
            else if (kind === "manta") { const q = i * 2.4 + a.b, d = 7 + 6 * Math.sqrt(i) + a.c * 5; a.ox = dcos(q) * d * (i ? 1 : 0.2); a.oz = dsin(q) * d * (i ? 1 : 0.2); }
            // (each in the school at its own distance from the middle, its own depth)
            else if (kind === "hammerhead") { a.q = i * 2.399963; a.d = g.ring.r * (0.22 + 0.55 * Math.sqrt((i + 0.5) / count) + 0.33 * a.c); a.ox = dcos(a.q) * a.d; a.oz = dsin(a.q) * a.d; }
            else if (kind === "turtle") { const q = a.b * TAU, d = Math.sqrt(a.c) * G.r; a.hx = g.ring.x + dcos(q) * d; a.hz = g.ring.z + dsin(q) * d; if (!deep(a.hx, a.hz, K.need)) { a.hx = g.ring.x; a.hz = g.ring.z; } a.tx = a.hx; a.tz = a.hz; }
            else if (kind === "fish") { const q = a.b * TAU, d = Math.sqrt(a.c) * 8 * Math.cbrt(count / 110); a.q = q; a.d = d; a.px = 0; a.pz = 0; }
            if (kind === "manta") {
                const q = a.r(), abreast = i && a.r() < 0.28;
                // (how far behind the leader, in mean gaps, and how far to one side of the train's line)
                a.back = i ? g.all[i - 1].back + (abreast ? 0.15 + a.r() * 0.25 : 0.55 + a.r() * a.r() * 1.9) : 0;
                a.side = abreast ? (a.r() < 0.5 ? -1 : 1) * (8 + a.r() * 7) : (a.r() - 0.5) * 9;
                if (q < 0.34) a.size = K.small[0] + (K.small[1] - K.small[0]) * a.r();
                a.ph = i * 0.9 + a.r() * 0.8;
            }
            a.x = kind === "turtle" ? a.hx : kind === "fish" ? g.x + dcos(a.q) * a.d : g.x + (a.ox || 0); a.z = kind === "turtle" ? a.hz : kind === "fish" ? g.z + dsin(a.q) * a.d : g.z + (a.oz || 0);
            if (kind === "manta") { const o = g.ring.oval, size = o ? hypot(o[2], o[3]) * 0.72 : Math.max(30, g.ring.r), Q = round(g, g.a - g.way * a.back * Math.min(13, size * 4.4 / count) / size); a.x = Q[0] - Q[3] * a.side; a.z = Q[1] + Q[2] * a.side; a.hd = datan2(Q[2], Q[3]); }
            if (!deep(a.x, a.z, K.need)) { a.x = g.x; a.z = g.z; }
            if (kind === "turtle") { a.state = a.a < 0.45 ? "up" : "down"; a.t = a.r() * (a.state === "up" ? 14 : 30); a.y = a.state === "up" ? -0.12 : ground(a.x, a.z) + 0.5; }
            else if (kind === "whaleshark") { a.state = "up"; a.t = a.r() * G.up * 0.5; a.y = -1.4; }
            else a.y = Math.max(ground(a.x, a.z) + 0.6, -0.8 - a.a);
            if (kind === "hammerhead") a.hd = datan2(-dsin(a.q) * g.way, dcos(a.q) * g.way);
        }
        yield;
    }
    // turtles lying out on the wet sand: each where the ground is a hand or a metre over the sea, its head to the water
    for (const G of D.hauled || []) {
        const count = G.n[col], g = group("turtle", G); g.ring = { x: G.at[0], z: G.at[1], r: G.r }; g.x = G.at[0]; g.z = G.at[1]; g.beach = true;
        for (let i = 0, k = 0; i < count && k < 400; k++) {
            const q = k * 2.399963, d = Math.sqrt((k % 61) / 61) * G.r, x = G.at[0] + dcos(q) * d, z = G.at[1] + dsin(q) * d, h = ground(x, z);
            if (h < 0.12 || h > 1.4 || g.all.some(o => hypot(o.x - x, o.z - z) < 3)) continue;
            const a = animal("turtle", g, rng(seed + 9000 + n * 977 + i * 7919)); g.all.push(a); a.i = i++; a.x = x; a.z = z; a.y = h + 0.05; a.state = "beach";
            const gx = ground(x + 6, z) - ground(x - 6, z), gz = ground(x, z + 6) - ground(x, z - 6); a.hd = datan2(-gx, -gz) + (a.a - 0.5) * 1.2; a.amp = 0;
        }
        yield;
    }
    // sharks: each to and fro along its arc, at a point found inside the reef
    for (const G of D.shark || []) {
        const count = G.n[col]; if (!count) continue;
        const g = group("shark", G); g.path = [];
        for (let b = G.from; b <= G.to + 0.1; b += 5) {
            const a = b * PI / 180, sx = dsin(a), cz = -dcos(a); let d = G.r;
            while (d > 1500 && !(deep(sx * d, cz * d, KINDS.shark.need + 0.4) && deep(sx * (d + 25), cz * (d + 25), KINDS.shark.need))) d -= 20;
            g.path.push([sx * d, cz * d]);
        }
        for (let i = 0; i < count; i++) { const a = animal("shark", g, rng(seed + 9000 + n * 977 + i * 7919)); g.all.push(a); a.i = i; a.k = (i + a.b * 0.7) / count * (g.path.length - 1); a.way = a.c < 0.5 ? -1 : 1; const p = along(g.path, a.k); a.x = p[0]; a.z = p[1]; a.y = -1.2; }
        yield;
    }
    for (const G of D.booby || []) {
        const count = G.n[col], s = G.manta !== undefined ? R.groups.find(g => g.kind === "manta" && g.G === D.manta[G.manta]) : G.hammer !== undefined ? R.groups.find(g => g.kind === "hammerhead" && g.G === D.hammerhead[G.hammer]) : R.shoals[G.shoal]; if (!count || !s) continue;
        const g = group("booby", G); g.shoal = s;
        for (let i = 0; i < count; i++) {
            const a = animal("booby", g, rng(seed + 9000 + n * 977 + i * 7919)); g.all.push(a); a.i = i;
            a.rad = 12 + a.b * 34; a.alt = 14 + a.c * 26 + (G.high || 0); a.q = a.a * TAU; a.state = "wheel"; a.t = 1 + a.r() * 14;
            a.x = s.x + dcos(a.q) * a.rad; a.z = s.z + dsin(a.q) * a.rad; a.y = a.alt;
        }
    }
    }

    // where a train's ring is at angle a (rad): [x, z, the way it runs x, z]
    function round(g, a) {
        const q = g.ring, o = q.oval, c = dcos(a), s = dsin(a);
        if (!o) return [q.x + c * q.r, q.z + s * q.r, -s * g.way, c * g.way];
        const [ux, uz, A, B] = o, dx = (-ux * A * s - uz * B * c) * g.way, dz = (-uz * A * s + ux * B * c) * g.way, l = hypot(dx, dz) || 1;
        return [q.x + ux * A * c - uz * B * s, q.z + uz * A * c + ux * B * s, dx / l, dz / l];
    }
    function along(path, k) { const i = clamp(Math.floor(k), 0, path.length - 2), u = clamp(k - i, 0, 1), p = path[i], q = path[i + 1]; return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; }
    const splash = (a, size, kind = "splash") => R.events.push({ kind, x: a.x, z: a.z, size, who: a.kind });
    // towards (tx, tz) at v m/s, turning no faster than its kind, and never into water too shallow for it
    function swim(a, tx, tz, v, dt) {
        const K = KINDS[a.kind], dx = tx - a.x, dz = tz - a.z, want = datan2(dx, dz), turn = clamp(wrap(want - a.hd), -K.turn * dt, K.turn * dt);
        a.hd = wrap(a.hd + turn); a.v += (v - a.v) * Math.min(1, dt * 1.5);
        const x = a.x + dsin(a.hd) * a.v * dt, z = a.z + dcos(a.hd) * a.v * dt;
        if (deep(x + dsin(a.hd) * 3, z + dcos(a.hd) * 3, K.need * 0.8)) { a.x = x; a.z = z; }
        else {
            // the shallows ahead: round towards the group's water, and on if that way is open
            const g = a.g, back = datan2(g.x - a.x, g.z - a.z); a.hd = wrap(a.hd + clamp(wrap(back - a.hd), -2.5 * dt, 2.5 * dt));
            const X = a.x + dsin(a.hd) * a.v * 0.5 * dt, Z = a.z + dcos(a.hd) * a.v * 0.5 * dt; if (deep(X, Z, K.need * 0.6)) { a.x = X; a.z = Z; }
        }
        return turn / Math.max(dt, 1e-4);
    }
    // how hard an aircraft presses on (x, z): 0 none, 1 right over it and low
    const press = (c, x, z, high, wide) => !c || c.y > high ? 0 : clamp(1 - hypot(c.x - x, c.z - z) / wide, 0, 1);

    const MOVE = {
        manta(g, dt, c) {
            const K = KINDS.manta, ring = g.ring, o = ring.oval;
            // (the train's length along its ring, and how far round that is)
            const size = o ? hypot(o[2], o[3]) * 0.72 : Math.max(30, ring.r);
            g.a += g.way * K.speed / size * dt;
            const L = round(g, g.a); g.x = L[0]; g.z = L[1];
            // now and then one of them does something; often when an aircraft comes by low
            g.leap -= dt;
            if (g.leap <= 0) {
                const near = press(c, g.x, g.z, 120, 450) > 0, a = g.all[Math.floor(g.r() * g.all.length)];
                if (!a.state && press(c, a.x, a.z, 14, 45) === 0) { const q = g.r(); a.state = q < (near ? 0.45 : 0.22) ? "leap" : q < 0.6 ? "roll" : "show"; a.k = 0; }
                g.leap = (near ? 4 : 7) + g.r() * (near ? 6 : 12);
            }
            for (const a of g.all) {
                const shy = press(c, a.x, a.z, 9, 40);
                // each at its place behind the leader, weaving a little to one side and the other: a train in slow curves
                const gap = Math.min(13, size * 4.4 / g.all.length), back = a.back * gap / size, Q = round(g, g.a - g.way * back), weave = dsin(R.t * 0.21 - a.back * 0.55) * 10 + a.side + dsin(R.t * 0.11 + a.c * 20) * 3;
                let tx = Q[0] - Q[3] * weave + Q[2] * 16, tz = Q[1] + Q[2] * weave + Q[3] * 16;
                if (shy > 0) { tx += (a.x - c.x) * 2; tz += (a.z - c.z) * 2; }
                const behind = hypot(tx - a.x - Q[2] * 16, tz - a.z - Q[3] * 16), turning = swim(a, tx, tz, K.speed * clamp(0.6 + behind / 25, 0.6, 2) * (1 + shy), dt);
                const floor = ground(a.x, a.z) + 0.9;
                // (wings mostly flat; a gentle lean into its turns. The white belly shows when one rolls right over, now and then)
                let y = -0.55 - a.a * 0.4 - 0.15 * dsin(R.t * 0.21 + a.ph) - shy * 1.2, pitch = 0, roll = clamp(turning * 0.5, -0.22, 0.22), beat = 1.7 + a.b * 0.25, amp = 0.75;
                if (a.state === "leap") {
                    // down a little, up and clear of the water, and in again flat
                    const T = 2.8; a.k += dt / T; const k = a.k;
                    y = k < 0.25 ? -0.8 - dsin(k / 0.25 * PI) * 0.8 : k < 0.85 ? -0.8 + dsin((k - 0.25) / 0.6 * PI) * (2.6 + a.c * 1.4) : -0.8;
                    pitch = k > 0.2 && k < 0.85 ? dcos((k - 0.25) / 0.6 * PI) * 0.75 : 0; amp = k > 0.35 && k < 0.8 ? 1.25 : 0.9; beat = 6; a.v = K.speed * 2.4;
                    if (!a.out && y > -0.1 && k > 0.25) { a.out = true; splash(a, 1.2); }
                    if (a.out && y < -0.2 && k > 0.6) { a.out = false; splash(a, 2.6, "slap"); }
                    if (k >= 1) { a.state = ""; a.out = false; }
                } else if (a.state === "roll") {
                    a.k += dt / 7; y = -0.5 - 0.4 * (1 - dsin(a.k * PI)); roll = a.k * TAU * (a.i % 2 ? 1 : -1); amp = 0.4;
                    if (a.k >= 1) a.state = ""; else if (!a.out && a.k > 0.25) { a.out = true; splash(a, 0.7, "ring"); } if (a.k >= 1) a.out = false;
                } else if (a.state === "show") {
                    // at the surface, the wingtips breaking it at the top of each beat
                    a.k += dt / 12; y = -0.3 - 0.45 * (1 - clamp(dsin(a.k * PI) * 2, 0, 1)); amp = 1;
                    if (dsin(a.ph) > 0.95 && !a.out) { a.out = true; splash(a, 0.5, "ring"); } else if (dsin(a.ph) < 0) a.out = false;
                    if (a.k >= 1) a.state = "";
                }
                a.y = a.state === "leap" ? y : Math.max(floor, a.y + clamp(y - a.y, -1.2 * dt, 1.2 * dt));
                a.pitch += (pitch - a.pitch) * Math.min(1, dt * 6); a.roll = roll; a.ph += dt * beat; a.amp = amp;
            }
        },
        ray(g, dt, c) {
            const K = KINDS.ray, ring = g.ring, shy = press(c, g.x, g.z, 35, 90);
            g.a += g.way * K.speed * (1 + shy) / Math.max(25, ring.r) * dt;
            g.x = ring.x + dcos(g.a) * ring.r; g.z = ring.z + dsin(g.a) * ring.r;
            const hd = datan2(-dsin(g.a) * g.way, dcos(g.a) * g.way), s = dsin(hd), co = dcos(hd);
            g.leap -= dt;
            if (g.leap <= 0) { const a = g.all[Math.floor(g.r() * g.all.length)]; if (!a.state && press(c, a.x, a.z, 10, 30) === 0) { a.state = "leap"; a.k = 0; } g.leap = 14 + g.r() * 30; }
            for (const a of g.all) {
                const tx = g.x + co * a.ox + s * (a.oz + 9) + dsin(R.t * 0.5 + a.ph) * 1.2, tz = g.z - s * a.ox + co * (a.oz + 9) + dcos(R.t * 0.43 + a.c * 9) * 1.2, behind = hypot(tx - a.x - s * 9, tz - a.z - co * 9);
                const turning = swim(a, tx, tz, K.speed * clamp(0.5 + behind / 7, 0.5, 2.4) * (1 + shy), dt);
                if (a.state === "leap") {
                    a.k += dt / 1.8; const k = a.k; a.y = k < 0.8 ? -0.6 + dsin(k / 0.8 * PI) * 2.3 : -0.6; a.pitch = k < 0.8 ? dcos(k / 0.8 * PI) * 0.7 : 0; a.ph += dt * 9; a.roll = 0;
                    if (!a.out && a.y > 0) { a.out = true; splash(a, 0.6); } if (a.out && a.y < -0.1 && k > 0.4) { a.out = false; splash(a, 1.1, "slap"); }
                    if (k >= 1) { a.state = ""; a.out = false; }
                } else {
                    const g0 = ground(a.x, a.z), y = Math.min(-0.45, Math.max(g0 + 0.35, -1.5 + (a.a - 0.5) * 0.5));
                    a.y += clamp(y - a.y, -dt, dt); a.pitch *= Math.max(0, 1 - dt * 4); a.roll = clamp(turning * 0.4, -0.4, 0.4); a.ph += dt * (2.6 + a.b * 0.8 + shy * 2);
                }
                a.amp = 0.85;
            }
        },
        turtle(g, dt, c) {
            const K = KINDS.turtle;
            for (const a of g.all) {
                // (on the sand: now and then a heave with the flippers, and a little on its way)
                if (g.beach) { const heave = Math.max(0, dsin(R.t * 0.25 + a.a * 40) - 0.7) * 3; a.amp = heave * 0.5; a.ph += dt * 2.5 * heave; continue; }
                a.t -= dt; const shy = press(c, a.x, a.z, 12, 35);
                if (shy > 0.3 && a.state === "up") { a.state = "down"; a.t = 8 + a.r() * 10; splash(a, 0.4, "ring"); }
                else if (a.t <= 0) {
                    if (a.state === "up") { a.state = "down"; a.t = 14 + a.r() * 26; splash(a, 0.35, "ring"); }
                    else { a.state = "up"; a.t = 9 + a.r() * 14; }
                    const q = a.r() * TAU, d = 4 + a.r() * 30; a.tx = a.hx + dcos(q) * d; a.tz = a.hz + dsin(q) * d; if (!deep(a.tx, a.tz, K.need)) { a.tx = a.hx; a.tz = a.hz; }
                }
                if (hypot(a.tx - a.x, a.tz - a.z) < 3) { const q = a.r() * TAU, d = 4 + a.r() * 25; a.tx = a.hx + dcos(q) * d; a.tz = a.hz + dsin(q) * d; if (!deep(a.tx, a.tz, K.need)) { a.tx = a.hx; a.tz = a.hz; } }
                swim(a, a.tx, a.tz, K.speed * (a.state === "up" ? 0.45 : 1) * (1 + 2 * shy), dt);
                const y = a.state === "up" ? -0.1 + 0.07 * dsin(R.t * 1.3 + a.ph) : Math.max(ground(a.x, a.z) + 0.4, -2.2 - a.a), was = a.y;
                a.y += clamp(y - a.y, -0.5 * dt, 0.4 * dt);
                if (was < -0.22 && a.y >= -0.22) splash(a, 0.3, "ring");
                a.pitch = clamp((a.y - was) / Math.max(dt, 1e-4) * 0.9, -0.45, 0.45) + (a.state === "up" ? 0.08 : 0);
                a.ph += dt * (a.state === "up" ? 1.1 : 2.1); a.amp = a.state === "up" ? 0.45 : 1;
            }
        },
        shark(g, dt, c) {
            const K = KINDS.shark, n = g.path.length - 1;
            for (const a of g.all) {
                const shy = press(c, a.x, a.z, 10, 40), p = along(g.path, a.k), q = along(g.path, clamp(a.k + a.way * 0.3, 0, n));
                // (it weaves across its beat)
                const dx = q[0] - p[0], dz = q[1] - p[1], l = hypot(dx, dz) || 1, weave = dsin(R.t * (0.13 + a.b * 0.1) + a.ph * 0.3) * 18;
                const tx = q[0] + dz / l * weave, tz = q[1] - dx / l * weave;
                if (hypot(tx - a.x, tz - a.z) < 45) { a.k += a.way * dt * K.speed * 2 / 250; if (a.k <= 0 || a.k >= n) { a.way = -a.way; a.k = clamp(a.k, 0, n); } }
                const turning = swim(a, tx, tz, K.speed * (0.8 + a.c * 0.4) * (1 + shy * 1.5), dt);
                // (now and then up, its fin through the surface)
                const fin = dsin(R.t * 0.05 + a.a * 40) > 0.86, y = Math.max(ground(a.x, a.z) + 0.5, fin ? -0.32 : -1.2 - a.a - shy);
                a.y += clamp(y - a.y, -0.5 * dt, 0.35 * dt); a.roll = clamp(turning * 0.5, -0.35, 0.35); a.ph += dt * (3 + a.b + shy * 4); a.amp = 1;
            }
        },
        hammerhead(g, dt, c) {
            const K = KINDS.hammerhead, ring = g.ring;
            g.x = ring.x; g.z = ring.z;
            for (const a of g.all) {
                const shy = press(c, a.x, a.z, 11, 45);
                // round the middle at its own pace, breathing in and out a little; low overhead they go wider and down
                a.q += g.way * K.speed * (0.85 + a.b * 0.3) * (1 + shy) / Math.max(20, a.d) * dt;
                const d = a.d * (1 + 0.12 * dsin(R.t * 0.07 + a.c * 9)) + shy * 14, ahead = a.q + g.way * 9 / d;
                const turning = swim(a, ring.x + dcos(ahead) * d, ring.z + dsin(ahead) * d, K.speed * (0.9 + a.b * 0.25) * (1 + shy), dt);
                const y = Math.max(ground(a.x, a.z) + 0.8, -0.8 - a.a * 1.7 - shy * 1.2 + 0.25 * dsin(R.t * 0.17 + a.ph));
                a.y += clamp(y - a.y, -0.6 * dt, 0.45 * dt); a.roll = clamp(turning * 0.5, -0.3, 0.3); a.ph += dt * (2.4 + a.b * 0.8 + shy * 3); a.amp = 1;
            }
        },
        fish(g, dt, c) {
            const ring = g.ring;
            g.x = ring.x + dsin(R.t * 0.021 + g.a) * ring.r * 0.8; g.z = ring.z + dcos(R.t * 0.017 + g.a * 2) * ring.r * 0.8;
            const turn = dsin(R.t * 0.07 + g.a) * 1.4 + R.t * 0.05 * g.way;
            const over = c && c.y < 130 && hypot(c.x - g.x, c.z - g.z) < 90;
            const thick = Math.max(0.6, Math.min(2.4, -ground(g.x, g.z) - 1));
            for (const a of g.all) {
                // each on its own round in the cloud, the whole cloud slowly turning
                const q = a.q + turn * (0.6 + a.a * 0.8) + dsin(R.t * (0.4 + a.b * 0.5) + a.ph) * 0.35, d = a.d * (1 + 0.22 * dsin(R.t * 0.33 + a.c * 20));
                let x = g.x + dcos(q) * d, z = g.z + dsin(q) * d * 0.75;
                // and out of the way of what passes over
                let wx = 0, wz = 0;
                if (over) { const dx = x - c.x, dz = z - c.z, l = hypot(dx, dz); if (l < 17) { const k = (17 - l) / Math.max(0.5, l); wx = dx * k; wz = dz * k; } }
                const k = Math.min(1, dt * (hypot(wx, wz) > hypot(a.px, a.pz) ? 4 : 0.5)); a.px += (wx - a.px) * k; a.pz += (wz - a.pz) * k;
                x += a.px; z += a.pz;
                // (a fish heads the way it goes: easing after it, it was carried tail first one step in six)
                const mx = x - a.x, mz = z - a.z, go = mx * mx + mz * mz;
                if (go > 0.01 * dt * dt) a.hd = datan2(mx, mz); else if (go > 1e-6) a.hd += wrap(datan2(mx, mz) - a.hd) * Math.min(1, dt * 5);
                a.x = x; a.z = z; a.y = Math.min(-0.12, Math.max(ground(x, z) + 0.2, -0.45 - a.c * thick - 0.15 * dsin(R.t * 0.8 + a.ph))); a.ph += dt * (9 + a.b * 5); a.amp = 1; a.roll = dsin(R.t * 0.9 + a.ph * 0.1) * 0.6;
            }
        },
        booby(g, dt) {
            const s = g.shoal;
            for (const a of g.all) {
                a.t -= dt;
                if (a.state === "wheel") {
                    a.q += g.way * KINDS.booby.speed / a.rad * dt;
                    const x = s.x + dcos(a.q) * a.rad, z = s.z + dsin(a.q) * a.rad, k = Math.min(1, dt * 1.5);
                    a.hd = wrap(a.hd + wrap(datan2(-dsin(a.q) * g.way, dcos(a.q) * g.way) - a.hd) * Math.min(1, dt * 4)); a.x += (x - a.x) * k; a.z += (z - a.z) * k;
                    const y = a.alt + 3 * dsin(R.t * 0.4 + a.ph * 0.1); a.y += clamp(y - a.y, -6 * dt, 4 * dt);
                    a.pitch = 0; a.roll = -0.35 * g.way; a.fold = Math.max(0, a.fold - dt * 4);
                    // (it beats, then glides)
                    a.ph += dt * 9; a.amp = clamp(dsin(R.t * 0.9 + a.a * 20) * 2, 0.08, 1);
                    if (a.t <= 0 && a.y > a.alt - 4) { a.state = "dive"; a.vy = -2; }
                } else if (a.state === "dive") {
                    a.vy -= 14 * dt; a.y += a.vy * dt; a.x += dsin(a.hd) * 4 * dt; a.z += dcos(a.hd) * 4 * dt;
                    a.fold = Math.min(1, a.fold + dt * (a.y < a.alt * 0.75 ? 3 : 0.8)); a.pitch += (-1.3 - a.pitch) * Math.min(1, dt * 3); a.amp = 0;
                    if (a.y <= 0) { splash(a, 0.8, "plunge"); a.state = "under"; a.t = 1 + a.r() * 1.5; a.y = -1.5; }
                } else if (a.state === "under") {
                    if (a.t <= 0) { a.state = "sit"; a.t = 1.5 + a.r() * 3; a.y = 0.1; }
                } else if (a.state === "sit") {
                    a.y = 0.12; a.pitch = 0; a.roll = 0; a.fold = 1; a.amp = 0;
                    if (a.t <= 0) { a.state = "climb"; splash(a, 0.3, "ring"); }
                } else {
                    a.fold = Math.max(0, a.fold - dt * 3); a.y += 4.5 * dt; a.hd = wrap(a.hd + 0.6 * g.way * dt); a.x += dsin(a.hd) * 9 * dt; a.z += dcos(a.hd) * 9 * dt; a.pitch = 0.3; a.ph += dt * 13; a.amp = 1;
                    if (a.y >= a.alt - 2) { a.state = "wheel"; a.t = 4 + a.r() * 16; a.q = datan2(a.z - s.z, a.x - s.x); }
                }
            }
        },
        whaleshark(g, dt, c) {
            const K = KINDS.whaleshark, G = g.G, ring = g.ring;
            g.a += g.way * K.speed / Math.max(30, ring.r) * dt; g.x = ring.x + dcos(g.a) * ring.r; g.z = ring.z + dsin(g.a) * ring.r;
            for (const a of g.all) {
                a.t -= dt;
                // (an aircraft over the hole brings it up sooner)
                if (a.state === "down" && press(c, ring.x, ring.z, 250, 600) > 0) a.t -= dt * 6;
                if (a.t <= 0) { a.state = a.state === "up" ? "down" : "up"; a.t = a.state === "up" ? G.up : G.under; if (a.state === "down") splash(a, 1.5, "ring"); }
                const ah = g.a + g.way * 0.25, turning = swim(a, ring.x + dcos(ah) * ring.r, ring.z + dsin(ah) * ring.r, K.speed, dt), y = a.state === "up" ? -0.9 : -16, was = a.y;
                a.y += clamp(y - a.y, -1.1 * dt, 1.1 * dt); a.pitch = clamp((a.y - was) / Math.max(dt, 1e-4) * 0.35, -0.35, 0.35); a.roll = turning * 0.3; a.ph += dt * 1.1; a.amp = 0.8;
                if (was < -2 && a.y >= -2) splash(a, 2.5, "ring");
            }
        },
    };

    // one fixed step; craft: the aircraft from the island's middle { x, y, z }, or null
    function step(craft) {
        R.t += STEP; R.n = (R.n || 0) + 1;
        let i = 0;
        for (const g of R.groups) {
            i++;
            // (a group out of everybody's sight waits)
            if (R.eye && hypot(g.x - R.eye.x, g.z - R.eye.z) > KINDS[g.kind].far + 500) continue;
            // (and one far off moves at a third of the rate, in steps three times as long: nobody can tell)
            const far = R.eye && hypot(g.x - R.eye.x, g.z - R.eye.z) > FAR;
            if (far && (R.n + i) % 3) continue;
            MOVE[g.kind](g, far ? STEP * 3 : STEP, craft);
        }
    }
    // dt: the frame's; eye: where it is watched from, or null for everything. The events of this call are left in R.events
    R.step = (dt, craft, eye = null) => {
        R.events.length = 0; R.eye = eye;
        R.left = Math.min(0.25, R.left + dt);
        while (R.left >= STEP) { step(craft); R.left -= STEP; }
    };
    // the animals within r m of p (from the island's middle), as src/life/near.js tells of them: a shoal is one; fleeing: an
    // aircraft low and close is pressing it. craft: the aircraft from the island's middle, or null
    R.near = (p, r, craft) => {
        const out = [], add = (kind, x, y, z, length) => { if ((x - p.x) * (x - p.x) + (y - p.y) * (y - p.y) + (z - p.z) * (z - p.z) < r * r) out.push({ kind, name: KINDS[kind].name, pos: { x, y, z }, length, fleeing: !!craft && craft.y < 20 && hypot(craft.x - x, craft.z - z) < 45 }); };
        for (const a of R.animals) if (a.kind !== "fish" && a.y > -3.6) add(a.kind, a.x, a.y, a.z, a.size * KINDS[a.kind].long);
        for (const g of R.shoals) if (g) add("fish", g.x, -0.8, g.z, 18);
        return out;
    };
    // the kinds met from p (from the island's middle): near enough, and where it can be seen (not far under the water)
    R.met = p => {
        const out = new Set();
        for (const a of R.animals) if (!out.has(a.kind) && a.y > -3.6 && (a.x - p.x) * (a.x - p.x) + (a.y - p.y) * (a.y - p.y) + (a.z - p.z) * (a.z - p.z) < KINDS[a.kind].see * KINDS[a.kind].see) out.add(a.kind);
        return out;
    };
    const making = populate();
    R.ready = false;
    R.more = () => {
        if (R.ready || !making.next().done) return R.ready;
        // (the groups move on their rings from the first step)
        step(null); R.events.length = 0; return R.ready = true;
    };
    if (!lazy) while (!R.more());
    return R;
}

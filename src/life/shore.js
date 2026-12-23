import { TAU, dcos, dsin, hypot, clamp } from "../world/dmath.js";
import { homes } from "../world/sights.js";
import { LIFE } from "../data/sights.js";

// ---------- the shores' small life ----------
// Crabs, waders, turtles, fish, rays, butterflies and fireflies (src/data/sights.js SHORE): where each is and what it does, a
// few dozen at a time and only near the viewer. Positions are from the island's middle. No three.js here: world/sightland.js
// draws what this moves, and the headset's game does the same in C#.
//   makeShore(L, ground) → S; shoreStep(S, dt, who, craft): who { x, y, z } the viewer, craft { x, y, z, v } the aircraft or null
// each animal: x, y, z, hd (its heading, as a turn about y: 0 looks along +z), ph (its steps' phase), go (how hard it moves,
// 0..1), pitch, size, up (0 on the ground, 1 on the wing), out (0 hidden in its hole or under the sand, 1 all out)
const turnTo = (a, b, k) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * Math.min(1, k); };
// each animal's own stream of chance, stepped by integers so that no two games differ in kind
const chance = A => { A.seed = Math.imul(A.seed ^ (A.seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((A.seed ^ (A.seed >>> 13)) >>> 0) / 4294967296; };

export function makeShore(L, ground) {
    const K = LIFE[L.kind], H = homes(L), S = { L, K, ground, all: [], t: 0, still: 0, seen: null };
    H.forEach(([x, , z, a, b], i) => {
        const size = K.size.length ? K.size[0] + (K.size[1] - K.size[0]) * a : K.size;
        S.all.push({ i, x, y: ground(x, z), z, hx: x, hz: z, tx: x, tz: z, a, b, seed: (a * 4294967296) | 0, hd: b * TAU, ph: a * 50, go: 0, pitch: 0, size, up: 0, out: 1, wait: b * 5, act: "feed", k: 0 });
    });
    // where a flock may come down: spots along the water, more than it has birds
    if (L.kind === "wader") { S.spots = homes({ ...L, n: 36 }).map(q => [q[0], q[2]]); S.spot = 0; settle(S, 0); for (const A of S.all) { A.x = A.hx; A.z = A.hz; A.y = ground(A.x, A.z); } }
    return S;
}
// the flock's new homes, the free places nearest a spot
function settle(S, k) {
    S.spot = k; const [cx, cz] = S.spots[k], near = S.spots.slice().sort((p, q) => hypot(p[0] - cx, p[1] - cz) - hypot(q[0] - cx, q[1] - cz));
    S.all.forEach((A, i) => { const p = near[i % near.length], o = i >= near.length ? 0.6 : 0; A.nx = p[0] + o; A.nz = p[1]; if (A.act === "feed" && !A.up) { A.hx = A.nx; A.hz = A.nz; } });
}
export function shoreStep(S, dt, who, craft) {
    S.t += dt;
    // somebody who stands still is forgotten after a while
    const v = S.seen && dt > 0 ? hypot(who.x - S.seen[0], who.z - S.seen[1]) / dt : 0; S.seen = [who.x, who.z];
    S.still = v < 0.3 ? S.still + dt : 0;
    STEP[S.L.kind](S, dt, who, craft);
}
const from = (A, w, ground) => w.y - A.y > 25 ? 1e9 : hypot(A.x - w.x, A.z - w.z);
// a step along the ground towards (tx, tz) at speed v: how far was left
function go(S, A, tx, tz, v, dt) {
    const dx = tx - A.x, dz = tz - A.z, d = hypot(dx, dz), s = Math.min(d, v * dt);
    if (d > 1e-6) { A.x += dx / d * s; A.z += dz / d * s; }
    A.y = S.ground(A.x, A.z); A.ph += s * 1;
    return d - s;
}
const STEP = {
    crab(S, dt, who, craft) {
        const K = S.K, shy = S.still > 7 ? 0.35 : K.shy;
        for (const A of S.all) {
            const d = Math.min(from(A, who), craft && craft.v > 1 ? from(A, craft) - 6 : 1e9);
            if (d < shy && A.act !== "in") A.act = "home";
            if (A.act === "in") { A.out = Math.max(0, A.out - dt * 4); A.go = 0; A.wait -= dt; if (A.wait < 0 && d > (S.still > 7 ? 0.5 : K.bold)) { A.act = "feed"; A.wait = 1.2 + chance(A) * 2; A.tx = A.hx; A.tz = A.hz; } continue; }
            A.out = Math.min(1, A.out + dt * 1.2);
            const run = A.act === "home", left = hypot(A.tx - A.x, A.tz - A.z);
            if (run) { A.tx = A.hx; A.tz = A.hz; }
            else if (left < 0.02) { A.go = Math.max(0, A.go - dt * 6); A.wait -= dt; if (A.wait < 0) { const a = chance(A) * TAU, r = 0.3 + chance(A) * K.roam; A.tx = A.hx + dcos(a) * r; A.tz = A.hz + dsin(a) * r; A.wait = 1.5 + chance(A) * 6; if (S.ground(A.tx, A.tz) < 0.15) { A.tx = A.hx; A.tz = A.hz; } } continue; }
            // sideways: it turns its flank to where it goes, whichever is nearer
            const way = Math.atan2(A.tx - A.x, A.tz - A.z), h1 = way + Math.PI / 2, h2 = way - Math.PI / 2, near = Math.cos(A.hd - h1) > Math.cos(A.hd - h2) ? h1 : h2;
            A.hd = turnTo(A.hd, near, dt * (run ? 14 : 7)); A.go = Math.min(1, A.go + dt * 8) * (run ? 1 : 0.6);
            if (go(S, A, A.tx, A.tz, run ? K.run : K.walk, dt) < 0.02 && run) { A.act = "in"; A.wait = K.hide[0] + (K.hide[1] - K.hide[0]) * chance(A); }
        }
    },
    wader(S, dt, who, craft) {
        const K = S.K; let alarm = false, chased = false;
        for (const A of S.all) {
            const dw = from(A, who), dc = craft && craft.v > 8 && craft.y - A.y < 60 ? hypot(A.x - craft.x, A.z - craft.z) : 1e9;
            if (!A.up && (dw < (S.still > 7 ? 1.2 : K.rise) || dc < K.loud)) alarm = true;
            if (A.act === "rise" || A.act === "fly") {
                if (A.act === "rise") { A.wait -= dt; if (A.wait > 0) continue; A.act = "fly"; A.k = 0; A.x0 = A.x; A.z0 = A.z; A.hx = A.nx; A.hz = A.nz; A.len = Math.max(6, hypot(A.hx - A.x, A.hz - A.z)); }
                // out over the water and round to the new place
                A.k = Math.min(1, A.k + dt * K.fly / (A.len * 1.25)); const k = A.k, dx = A.hx - A.x0, dz = A.hz - A.z0, bow = dsin(k * Math.PI) * A.len * 0.28 * S.side, nx = A.x0 + dx * k + dz / A.len * bow, nz = A.z0 + dz * k - dx / A.len * bow;
                A.hd = turnTo(A.hd, Math.atan2(nx - A.x, nz - A.z), dt * 9); A.x = nx; A.z = nz; const g = Math.max(0, S.ground(nx, nz));
                A.up = Math.min(1, k * 14, (1 - k) * 14); A.y = g + clamp(k * 6, 0, 1) * clamp((1 - k) * 4, 0, 1) * (K.up * (0.7 + 0.6 * A.b)) + 0.1 * A.up; A.ph += dt * (k < 0.8 ? 1 : 0.6); A.go = 1; A.pitch = 0;
                if (k >= 1) { A.up = 0; A.act = "feed"; A.y = S.ground(A.x, A.z); A.wait = chance(A); A.tx = A.x; A.tz = A.z; }
                continue;
            }
            // runs from somebody, along the beach and never into the sea
            if (dw < (S.still > 7 ? 2 : K.shy)) { chased = true; const d = dw || 1; let tx = A.x + (A.x - who.x) / d * 3, tz = A.z + (A.z - who.z) / d * 3; const g = S.ground(tx, tz); if (g < 0.08 || g > 1.8) { const s = A.b < 0.5 ? 1 : -1; tx = A.x + (A.z - who.z) / d * 3 * s; tz = A.z - (A.x - who.x) / d * 3 * s; } A.tx = tx; A.tz = tz; A.run = 1; A.wait = 0.5; }
            const left = hypot(A.tx - A.x, A.tz - A.z);
            if (left < 0.04) {
                A.go = Math.max(0, A.go - dt * 6); A.run = 0; A.wait -= dt; const peck = A.wait * 2.2 % 1; A.pitch = A.wait > 0.4 && peck < 0.35 ? dsin(peck / 0.35 * Math.PI) * 0.75 : 0;
                if (A.wait < 0) { const a = chance(A) * TAU, r = 0.4 + chance(A) * 2.4, x = A.hx + dcos(a) * r, z = A.hz + dsin(a) * r, g = S.ground(x, z); if (g > 0.05 && g < 1.6) { A.tx = x; A.tz = z; } A.wait = 0.8 + chance(A) * 3; }
                continue;
            }
            A.pitch = 0; A.hd = turnTo(A.hd, Math.atan2(A.tx - A.x, A.tz - A.z), dt * 12); A.go = Math.min(1, A.go + dt * 7);
            go(S, A, A.tx, A.tz, A.run ? K.run : K.walk, dt);
        }
        S.tired = chased ? (S.tired || 0) + dt : Math.max(0, (S.tired || 0) - dt * 0.5); if (S.tired > K.tire) alarm = true;
        if (alarm && !S.all.some(A => A.act !== "feed")) {
            // to the spot farthest from what startled them, each a little after the next
            let best = 0, far = -1; S.spots.forEach((p, k) => { const w = craft && craft.v > 8 && hypot(p[0] - craft.x, p[1] - craft.z) < 200 ? craft : who, d = hypot(p[0] - w.x, p[1] - w.z); if (d > far) { far = d; best = k; } });
            S.tired = 0; const A = S.all[0]; settle(S, best); const mx = (A.x + A.nx) / 2, mz = (A.z + A.nz) / 2, l = hypot(A.nx - A.x, A.nz - A.z) || 1, qx = (A.nz - A.z) / l * 8, qz = -(A.nx - A.x) / l * 8; S.side = S.ground(mx + qx, mz + qz) < S.ground(mx - qx, mz - qz) ? 1 : -1;
            for (const B of S.all) { B.act = "rise"; B.wait = 0.05 + B.a * 0.5; B.pitch = 0; B.go = 0; }
        }
    },
    turtle(S, dt) {
        // a long narrow round up the beach and down again, with rests
        for (const A of S.all) {
            const K = S.K; if (A.gx === undefined) { const e = 1.5, gx = S.ground(A.hx + e, A.hz) - S.ground(A.hx - e, A.hz), gz = S.ground(A.hx, A.hz + e) - S.ground(A.hx, A.hz - e), l = hypot(gx, gz) || 1; A.gx = gx / l; A.gz = gz / l; A.k = A.a * TAU; }
            A.go = clamp(dsin((S.t * 0.09 + A.b) * TAU) * 4 + 2.2, 0, 1); A.k += dt * A.go * K.walk / (K.reach * 0.6);
            const u = dcos(A.k) * K.reach, w = dsin(A.k) * K.reach * 0.35, x = A.hx + A.gx * u - A.gz * w, z = A.hz + A.gz * u + A.gx * w;
            if (A.go > 0.02 && hypot(x - A.x, z - A.z) > 1e-6) A.hd = turnTo(A.hd, Math.atan2(x - A.x, z - A.z), S.t < 0.3 ? 1 : dt * 2);
            A.x = x; A.z = z; A.y = S.ground(x, z); A.ph += dt * A.go; const f = 0.35, fx = dsin(A.hd) * f, fz = dcos(A.hd) * f; A.pitch = Math.atan2(S.ground(x - fx, z - fz) - S.ground(x + fx, z + fz), 2 * f);
        }
    },
    fish(S, dt) { ringSwim(S, dt, A => { const g = S.ground(A.x, A.z); return Math.min(-0.2, g + Math.max(0.15, -g * (0.35 + 0.3 * A.b))); }); },
    ray(S, dt) { ringSwim(S, dt, A => Math.min(-0.2, S.ground(A.x, A.z) + 0.28 + 0.12 * dsin(S.t * 0.6 + A.a * 9))); },
    butterfly(S, dt) {
        for (const A of S.all) { const t = S.t, p = A.a * 40; A.x = A.hx + dsin(t * 0.5 + p) * 2 + dsin(t * 2.3 + p * 4) * 0.4; A.z = A.hz + dcos(t * 0.43 + p * 2) * 2; A.y = S.ground(A.x, A.z) + 0.9 + 0.5 * dsin(t * 1.7 + p * 3) + A.b * 0.8; A.hd = t * 0.5 + p * 3; A.ph += dt; A.up = 1; A.go = 1; }
    },
    firefly(S) {
        for (const A of S.all) { const t = S.t * 0.35, p = A.a * 40; A.x = A.hx + dsin(t + p) * 1.6; A.z = A.hz + dcos(t * 0.8 + p * 2) * 1.6; A.y = S.ground(A.x, A.z) + 0.5 + A.b * 1.6 + 0.3 * dsin(t * 1.9 + p); A.go = Math.max(0, dsin(S.t * (0.8 + A.b * 0.7) + p * 7)); A.go *= A.go; }
    },
};
function ringSwim(S, dt, depth) {
    const K = S.K;
    for (const A of S.all) {
        const r = K.ring[0] + (K.ring[1] - K.ring[0]) * A.b, s = A.i % 2 ? 1 : -1; A.k += dt * K.speed / r * s * (0.7 + 0.5 * dsin(S.t * 0.4 + A.a * 9) * 0.5);
        const q = A.k + A.a * TAU, x = A.hx + dcos(q) * r, z = A.hz + dsin(q) * r;
        // (where the ring runs aground it is drawn in)
        const f = clamp((-S.ground(x, z) - 0.25) / 0.4, 0, 1), X = A.hx + (x - A.hx) * f, Z = A.hz + (z - A.hz) * f; A.hd = Math.atan2(-dsin(q) * s, dcos(q) * s); A.x = X; A.z = Z; A.y = depth(A); A.ph += dt; A.go = 1;
    }
}

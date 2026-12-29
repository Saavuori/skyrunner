// ---------- the aircraft against the trees and the great animals ----------
// Pure: no drawing, no DOM. The headset game's core has the same (Runtime/Hit/Hitter.cs): keep them alike. The numbers and
// the measured shapes are in src/data/solids.js; src/solids.js finds what is near and src/tick.js steps this after each of the
// flight model's steps. The way the aircraft moved in that step is followed in pieces shorter than any trunk is thick,
// so nothing is passed through at any speed, and all of it is in the fixed steps, so it goes the same way at any frame rate.
// Where nothing is touched the state is not written to: the flight is the flight model's to the last bit.
//   a trunk, a crown's thick heart, a large animal: at speed a crash (hit.what says into what); slowly it stops the
//     aircraft and eases it off, along the ground and never upwards, so that no back is a place to land on;
//   the outer leaves: they only slow it and shake it (hit.leaves: how deep in them, 0..1).
import { ANIMALS, CRAFT, PLANTS, RULES as R, WING } from "../data/solids.js";

// A plant's shape made ready: how far it reaches from its foot, at size 1
const shaped = new Map();
export function plantShape(name) {
    if (!shaped.has(name)) {
        const P = PLANTS[name]; let reach = 0;
        if (P) P.x.forEach((x, i) => { reach = Math.max(reach, Math.hypot(x, P.z[i]) + P.trunk[i], Math.hypot(P.cx[i], P.cz[i]) + Math.max(P.core[i], P.leaf[i])); });
        shaped.set(name, P ? { ...P, name, reach, n: P.x.length - 1 } : null);
    }
    return shaped.get(name);
}
export const animalShape = id => ANIMALS[id] || null;
// An aircraft's capsules, ax ay az bx by bz r each in its own axes; span: how much longer its wings are than they were built
export function craftShape(id, span = 1) {
    const parts = (CRAFT[id] || CRAFT.runner).map(p => Math.max(Math.abs(p[0]), Math.abs(p[3])) > WING ? [p[0] * span, p[1], p[2], p[3] * span, p[4], p[5], p[6]] : p);
    return { parts, reach: Math.max(...parts.map(p => Math.max(Math.hypot(p[0], p[1], p[2]), Math.hypot(p[3], p[4], p[5])) + p[6])) };
}

const PIECE = 0.15;
// craft: craftShape(). near: { plants: [{ x, y, z, s (size), c, sn (its turn), kx, kz (its lean, m a metre up), k: plantShape() }], np,
// parts: [{ ax … bz, r, who }], na }, filled between frames with everything that can be reached in the next one
export function makeHitter(craft, near) {
    let S = craft.parts; const pa = [], hit = { what: null, leaves: 0, touched: null };
    let ox = 0, oz = 0, vx = 0, vz = 0, stopped = false;
    // (a leaning trunk's middle, a height up: the node below, and how far on to the next)
    let d = 0, nx = 0, nz = 0, hard = 0, leaf = 0, t = 0;
    // where the capsule's line comes nearest the plant's trunk (or its crown), level with it; false over or under the plant
    function round(P, ax, ay, az, bx, by, bz, crown) {
        const K = P.k, X = crown ? K.cx : K.x, Z = crown ? K.cz : K.z, ex = bx - ax, ey = by - ay, ez = bz - az, l2 = ex * ex + ez * ez; let mx = 0, mz = 0, k = 0, f = 0;
        for (let i = 0; i < 4; i++) {
            const up = ay + ey * t - P.y, u = up / P.s / K.top * K.n; if (!(u >= 0 && u < K.n)) return false;
            k = Math.floor(u); f = u - k;
            const px = X[k] + (X[k + 1] - X[k]) * f, pz = Z[k] + (Z[k + 1] - Z[k]) * f;
            mx = P.x + (px * P.c + pz * P.sn) * P.s + P.kx * up; mz = P.z + (pz * P.c - px * P.sn) * P.s + P.kz * up;
            if (i === 3 || l2 < 1e-9) break;
            const q = ((mx - ax) * ex + (mz - az) * ez) / l2, to = q < 0 ? 0 : q > 1 ? 1 : q, same = Math.abs(to - t) < 1e-4; t = to; if (same) break;
        }
        const dx = ax + ex * t - mx, dz = az + ez * t - mz, H = crown ? K.core : K.trunk; d = Math.hypot(dx, dz);
        if (d > 1e-6) { nx = dx / d; nz = dz / d; } else { nx = 1; nz = 0; }
        hard = (H[k] + (H[k + 1] - H[k]) * f) * P.s; leaf = crown ? (K.leaf[k] + (K.leaf[k + 1] - K.leaf[k]) * f) * P.s : 0;
        return true;
    }
    // something solid: a crash (false), or stopped and eased off along (nx, nz)
    function solid(what, dist, reach, x, z, into, speed, ease) {
        if (Math.max(into, R.scrape * speed) > R.crash) { hit.what = what; return false; }
        stopped = true; hit.touched = what;
        const out = Math.min(reach - dist, ease), was = ox * x + oz * z; if (was < out) { ox += x * (out - was); oz += z * (out - was); }
        const v = vx * x + vz * z; if (v < 0) { vx -= x * v; vz -= z * v; }
        return true;
    }
    function plant(P, x, y, z, vel, h, speed) {
        const K = P.k, all = craft.reach + (K.reach + 0.1 * K.top) * P.s; if ((P.x - x) ** 2 + (P.z - z) ** 2 > all * all) return true;
        for (let i = 0; i < S.length; i++) {
            const o = i * 6, r = S[i][6], ax = x + pa[o], ay = y + pa[o + 1], az = z + pa[o + 2], bx = x + pa[o + 3], by = y + pa[o + 4], bz = z + pa[o + 5];
            if (Math.max(ay, by) + r < P.y || Math.min(ay, by) - r > P.y + K.top * P.s) continue;
            t = 0.5;
            if (round(P, ax, ay, az, bx, by, bz, false) && hard > 0 && d < hard + r && !solid(P, d, hard + r, nx, nz, -(vel.x * nx + vel.z * nz), speed, R.ease * 4 * h)) return false;
            if (!round(P, ax, ay, az, bx, by, bz, true)) continue;
            if (hard > 0 && d < hard + r && !solid(P, d, hard + r, nx, nz, Math.max(-(vel.x * nx + vel.z * nz), -vel.y), speed, R.ease * h)) return false;
            if (leaf > 0 && d < leaf + r * 0.5) hit.leaves = Math.max(hit.leaves, Math.min(1, 0.25 + 1.5 * (leaf - d) / leaf));
        }
        return true;
    }
    function animal(P, x, y, z, vel, h, speed) {
        const vx1 = P.bx - P.ax, vy1 = P.by - P.ay, vz1 = P.bz - P.az, E = vx1 * vx1 + vy1 * vy1 + vz1 * vz1;
        for (let i = 0; i < S.length; i++) {
            // the nearest points of the two capsules' lines
            const o = i * 6, reach = S[i][6] + P.r, ax = x + pa[o], ay = y + pa[o + 1], az = z + pa[o + 2], ux = pa[o + 3] - pa[o], uy = pa[o + 4] - pa[o + 1], uz = pa[o + 5] - pa[o + 2], wx = ax - P.ax, wy = ay - P.ay, wz = az - P.az;
            const A = ux * ux + uy * uy + uz * uz, B = ux * vx1 + uy * vy1 + uz * vz1, C = ux * wx + uy * wy + uz * wz, F = vx1 * wx + vy1 * wy + vz1 * wz, c01 = q => q < 0 ? 0 : q > 1 ? 1 : q; let s, q;
            if (E < 1e-12) { q = 0; s = c01(-C / A); }
            else { const den = A * E - B * B; s = den > 1e-9 ? c01((B * F - C * E) / den) : 0; q = (B * s + F) / E; if (q < 0) { q = 0; s = c01(-C / A); } else if (q > 1) { q = 1; s = c01((B - C) / A); } }
            let gx = wx + ux * s - vx1 * q, gy = wy + uy * s - vy1 * q, gz = wz + uz * s - vz1 * q; const l = Math.hypot(gx, gy, gz); if (l >= reach) continue;
            if (l > 1e-6) { gx /= l; gy /= l; gz /= l; } else { gx = gz = 0; gy = 1; }
            const into = -(vel.x * gx + vel.y * gy + vel.z * gz); let lx = gx, lz = gz, ll = Math.hypot(lx, lz);
            if (ll < 0.05) { lx = -vz1; lz = vx1; ll = Math.hypot(lx, lz); if (ll < 1e-6) { lx = 1; lz = 0; ll = 1; } }   // (right on top of it: off its side)
            if (!solid(P.who, l, reach, lx / ll, lz / ll, into, speed, speed < 0.2 ? 0 : R.ease * h)) return false;
        }
        return true;
    }
    hit.craft = c => { craft = c; S = c.parts; };
    hit.clear = () => { hit.what = hit.touched = null; hit.leaves = 0; };
    // After a step of h s from (wx, wy, wz) to pos: false when that was into something (hit.what). w: the turn rates in the
    // body's own axes, which only leaves touch; time: the flight's own clock. hit.touched: what it was stopped by in this step
    hit.step = (h, wx, wy, wz, pos, vel, q, w, time) => {
        hit.leaves = 0; hit.touched = null; if (near.np + near.na === 0) return true;
        for (let i = 0; i < S.length; i++) for (let e = 0; e < 2; e++) {
            const p = S[i], x = p[e * 3], y = p[e * 3 + 1], z = p[e * 3 + 2], tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x), o = i * 6 + e * 3;
            pa[o] = x + q.w * tx + q.y * tz - q.z * ty; pa[o + 1] = y + q.w * ty + q.z * tx - q.x * tz; pa[o + 2] = z + q.w * tz + q.x * ty - q.y * tx;
        }
        const mx = pos.x - wx, my = pos.y - wy, mz = pos.z - wz, n = Math.max(1, Math.min(64, Math.ceil(Math.hypot(mx, my, mz) / PIECE))), speed = Math.hypot(vel.x, vel.y, vel.z);
        for (let i = 1; i <= n; i++) {
            const f = i / n, x = wx + mx * f, y = wy + my * f, z = wz + mz * f; ox = oz = 0; vx = vel.x; vz = vel.z; stopped = false;
            for (let k = 0; k < near.np; k++) if (!plant(near.plants[k], x, y, z, vel, h, speed)) return false;
            for (let k = 0; k < near.na; k++) if (!animal(near.parts[k], x, y, z, vel, h, speed)) return false;
            if (!stopped) continue;
            pos.x = x + ox; pos.z = z + oz; vel.x = vx; vel.z = vz; break;
        }
        if (hit.leaves > 0) {
            const k = Math.max(0, 1 - R.drag * hit.leaves * h), j = R.shake * hit.leaves * Math.min(1, speed / 12) * h;
            vel.x *= k; vel.y *= k; vel.z *= k; w.x += j * Math.sin(time * 31); w.y += j * 0.4 * Math.sin(time * 23 + 1); w.z += j * 1.4 * Math.sin(time * 41 + 2);
        }
        return true;
    };
    return hit;
}

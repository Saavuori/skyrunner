// ---------- where each of a `life` entry's animals is ----------
// Pure (no three.js): world/wildlife.js draws them, tests/names.test.js counts them.
// isle: its C, X, Z; L: the entry; each animal: [x, y, z, heading, reach, phase, speed, size] in the frame of the island's X, Z
import { dcos, dsin, hypot, rng } from "./dmath.js";
import { lakeOut, onStrip, woodsAt } from "./epic.js";
import { landKind } from "./land.js";
const LA = {};
// where each of an entry's animals is: on the ground it asks for, in the air, or on the water
export function placeLife(isle, L, seed) {
    const C = isle.C, r = rng(seed), out = [], W = L.where;
    // (things that never move: one so far from the one before, or strewn about)
    if (L.move === "still" && (L.line || L.n === 1)) { for (let i = 0; i < L.n; i++) { const x = L.at[0] + (L.line ? L.line[0] * i : 0), z = L.at[1] + (L.line ? L.line[1] * i : 0); out.push([x + isle.X, C.ground(x, z) - 0.05, z + isle.Z, L.line ? r() * 0.5 : 0, 1, 0, 1, L.size || 1]); } return out; }
    // (a standing flock in one long band, shoulder to shoulder: band is the line it lies along, [x, z] points, wide across it)
    if (L.band) {
        const P = L.band, len = P.slice(1).map((q, i) => hypot(q[0] - P[i][0], q[1] - P[i][1])), all = len.reduce((a, b) => a + b, 0), face = r() * 6.28;
        for (let tries = 0; out.length < L.n && tries < L.n * 6; tries++) {
            let u = r() * all, i = 0; while (i < len.length - 1 && u > len[i]) u -= len[i++];
            // (thickest along its middle, thinning to its ends)
            const t = u / len[i], dx = (P[i + 1][0] - P[i][0]) / len[i], dz = (P[i + 1][1] - P[i][1]) / len[i], off = (r() + r() - 1) * L.wide, x = P[i][0] + dx * len[i] * t - dz * off, z = P[i][1] + dz * len[i] * t + dx * off;
            if (out.some(q => Math.abs(q[0] - isle.X - x) < 1.6 && Math.abs(q[2] - isle.Z - z) < 1.6)) continue;
            out.push([x + isle.X, C.ground(x, z) - 0.05, z + isle.Z, face + (r() - 0.5) * 1.4, L.ring ? L.ring[0] + r() * (L.ring[1] - L.ring[0]) : 1, r() * 6.2832, (L.speed || 1) * (0.85 + r() * 0.3), (L.size || 1) * (0.85 + r() * 0.3)]);
        }
        return out;
    }
    // (wading: in the shallows of lake rim within r of at, in clumps that run together along the water's edge)
    if (L.wade) {
        const l = C.lakes.find(q => q.id === L.rim), wet = h => h > l.level - 1.0 && h < l.level - 0.12;
        for (let tries = 0; out.length < L.n && tries < L.n * 30; tries++) {
            const a = r() * 6.2832, d = Math.sqrt(r()) * L.r, x = L.at[0] + dcos(a) * d, z = L.at[1] + dsin(a) * d;
            if (!wet(C.ground(x, z))) continue;
            for (let k = 0; k < 9 && out.length < L.n; k++) { const u = x + (r() - 0.5) * 11, v = z + (r() - 0.5) * 11, h = C.ground(u, v); if (wet(h)) out.push([u + isle.X, h - 0.05, v + isle.Z, r() * 6.2832, 1, r() * 6.2832, 1, (L.size || 1) * (0.85 + r() * 0.3)]); }
        }
        return out;
    }
    // (along a winding water's edge, in clumps: rim is the id of a lake with a path, or of a river)
    if (L.rim) {
        const l = C.lakes.find(q => q.id === L.rim) || C.rivers.find(q => q.id === L.rim), B = l.P.box, m = (l.rmax || 40) * 1.4 + 10;
        const outBy = (x, z) => { if (l.rmax !== undefined) return lakeOut(l, x, z, 40); const q = C.riverAt(l, x, z); return q.d - q.w; };
        for (let tries = 0; out.length < L.n && tries < L.n * 90; tries++) {
            const x = B[0] - m + r() * (B[2] - B[0] + 2 * m), z = B[1] - m + r() * (B[3] - B[1] + 2 * m), s = outBy(x, z), g = C.ground(x, z), level = l.rmax !== undefined ? l.level : C.riverAt(l, x, z).level;
            if (s < -4 || s > 5 || g < level - 1.1 || g > level + 0.9) continue;
            for (let k = 0; k < 7 && out.length < L.n; k++) { const a = x + (r() - 0.5) * 9, b = z + (r() - 0.5) * 9, h = C.ground(a, b); if (h > level - 1.1 && h < level + 0.9) out.push([a + isle.X, h - 0.05, b + isle.Z, r() * 6.28, 1, r() * 6.28, 1, (L.size || 1) * (0.7 + r() * 0.7)]); }
        }
        return out;
    }
    // (tufts in patches on flat ground: r m round at)
    if (L.move === "still" && L.patch) {
        for (let tries = 0; out.length < L.n && tries < L.n * 8; tries++) {
            const a = r() * 6.2832, d = Math.sqrt(r()) * L.r, x = L.at[0] + dcos(a) * d, z = L.at[1] + dsin(a) * d;
            for (let k = 0, n = 2 + (r() * L.patch | 0); k < n && out.length < L.n; k++) { const u = x + (r() - 0.5) * 16, v = z + (r() - 0.5) * 16, h = C.ground(u, v); if (C.water(u, v) !== null || h < 2.5 || h > 24 || onStrip(C, u, v) || Math.abs(C.ground(u + 3, v) - h) > 0.5 || Math.abs(C.ground(u, v + 3) - h) > 0.5) continue; out.push([u + isle.X, h - 0.03, v + isle.Z, r() * 6.28, 1, r() * 6.28, 1, (L.size || 1) * (0.6 + r() * 0.8)]); }
        }
        return out;
    }
    // (in a ring: n of them r m round at, unevenly)
    if (L.move === "still" && L.circle) {
        for (let i = 0; i < L.n; i++) { const a = (i + 0.35 * r()) / L.n * 6.2832, d = L.r * (0.9 + 0.22 * r()), x = L.at[0] + dcos(a) * d, z = L.at[1] + dsin(a) * d; out.push([x + isle.X, C.ground(x, z) - 0.15, z + isle.Z, a + 1.57 + (r() - 0.5), 1, 0, 1, (L.size || 1) * (0.6 + r() * 0.9)]); }
        return out;
    }
    // (skeins: flocks of uneven size, each going round its own ring; the fourth number is the place in the skein)
    if (L.move === "v" || L.move === "line") {
        while (out.length < L.n) {
            const u = r(), size = Math.min(L.n - out.length, L.of[0] + Math.floor(u * u * (L.of[1] - L.of[0] + 1))), a = r() * 6.2832, d = Math.sqrt(r()) * L.r, x = L.at[0] + dcos(a) * d, z = L.at[1] + dsin(a) * d;
            const y = Math.max(0, C.ground(x, z)) + L.y[0] + r() * (L.y[1] - L.y[0]), ring = L.ring[0] + r() * (L.ring[1] - L.ring[0]), ph = r() * 6.2832, speed = L.speed * (0.9 + r() * 0.2);
            for (let k = 0; k < size; k++) out.push([x + isle.X, y, z + isle.Z, k, ring, ph, speed, L.size * (0.9 + r() * 0.2)]);
        }
        return out;
    }
    // (flocks at given places [x, y, z, how many]: each a little otherwise every flight, never inside the hill)
    if (L.spots) {
        const skein = L.move === "v" || L.move === "line";
        for (const [sx, sy, sz, many] of L.spots) {
            const x = sx + (r() - 0.5) * 50, z = sz + (r() - 0.5) * 50, y = sy + (r() - 0.5) * 12, count = many < 4 ? many : Math.round(many * (0.7 + 0.6 * r())), ph = r() * 6.2832;
            const wide = L.ring[0] + r() * (L.ring[1] - L.ring[0]), loose = Math.min(34, 3 + Math.sqrt(count) * 3);
            for (let i = 0; i < count; i++) {
                const ring = skein ? wide : L.ring[0] + r() * loose, g = Math.max(C.ground(x, z), C.ground(x + ring, z), C.ground(x - ring, z), C.ground(x, z + ring), C.ground(x, z - ring));
                out.push([x + isle.X, Math.max(y, g + 12) + (skein ? 0 : L.y[0] + r() * (L.y[1] - L.y[0])), z + isle.Z, skein ? i : 0, ring, skein ? ph : ph + r() * 2.4, L.speed * (skein ? 1 : 0.85 + r() * 0.3), L.size * (0.85 + r() * 0.3)]);
            }
        }
        return out;
    }
    // (skeins: flocks of uneven size, each going round its own ring; the fourth number is the place in the skein)
    if (L.move === "v" || L.move === "line") {
        while (out.length < L.n) {
            const u = r(), size = Math.min(L.n - out.length, L.of[0] + Math.floor(u * u * (L.of[1] - L.of[0] + 1))), a = r() * 6.2832, d = Math.sqrt(r()) * L.r, x = L.at[0] + dcos(a) * d, z = L.at[1] + dsin(a) * d;
            const y = Math.max(0, C.ground(x, z)) + L.y[0] + r() * (L.y[1] - L.y[0]), ring = L.ring[0] + r() * (L.ring[1] - L.ring[0]), ph = r() * 6.2832, speed = L.speed * (0.9 + r() * 0.2);
            for (let k = 0; k < size; k++) out.push([x + isle.X, y, z + isle.Z, k, ring, ph, speed, L.size * (0.9 + r() * 0.2)]);
        }
        return out;
    }
    // (small flocks at given places [x, y, z]: an equal share at each, round its own ring, never inside the hill)
    if (L.spots) {
        for (let i = 0; i < L.n; i++) {
            const [x, y, z] = L.spots[i % L.spots.length], ring = L.ring[0] + r() * (L.ring[1] - L.ring[0]), g = Math.max(C.ground(x, z), C.ground(x + ring, z), C.ground(x - ring, z), C.ground(x, z + ring), C.ground(x, z - ring));
            out.push([x + isle.X, Math.max(y, g + 12) + L.y[0] + r() * (L.y[1] - L.y[0]), z + isle.Z, 0, ring, r() * 6.2832, L.speed * (0.85 + r() * 0.3), L.size * (0.85 + r() * 0.3)]);
        }
        return out;
    }
    // (a tower in warm air, a cloud, and the one that keeps the aircraft company)
    if (L.move === "escort" || L.move === "pace") {
        for (let i = 0; i < L.n; i++) out.push([isle.X, 0, isle.Z, i, 1, r() * 6.2832, 1, (L.size || 1) * (0.85 + r() * 0.3)]);
        return out;
    }
    if (L.move === "column" || L.move === "murmur") {
        const foot = Math.max(0, C.ground(L.at[0], L.at[1]));
        for (let i = 0; i < L.n; i++) {
            const x = L.at[0] + (r() - 0.5) * L.r, z = L.at[1] + (r() - 0.5) * L.r, ring = L.ring ? L.ring[0] + r() * (L.ring[1] - L.ring[0]) : 1;
            out.push([x + isle.X, foot + (L.y ? L.y[0] : 0), z + isle.Z, L.y ? L.y[1] - L.y[0] : 0, ring, r() * 6.2832, (L.speed || 1) * (0.85 + r() * 0.3), (L.size || 1) * (0.85 + r() * 0.3)]);
        }
        return out;
    }
    for (let tries = 0; out.length < L.n && tries < L.n * 260; tries++) {
        const a = r() * 6.2832, d = Math.sqrt(r()) * L.r, x = L.at[0] + dcos(a) * d, z = L.at[1] + dsin(a) * d, ph = r() * 6.2832, size = (L.size || 1) * (0.85 + r() * 0.3), wl = C.water(x, z);
        let y = Math.max(0, C.ground(x, z)), hd = r() * 6.2832, reach = 1;
        if (L.move === "plunge") {
            if (L.wet && C.ground(x, z) > -0.8) continue;
            reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]); y = L.y[0] + r() * (L.y[1] - L.y[0]);
        }
        else if (L.move === "flush") {
            reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]);
            // (in the trees, or wading: where there is a tree's height to sit at, or water shallow enough to stand in)
            if (L.roost === "water") { if (wl === null || wl - C.ground(x, z) > 0.9) continue; y = wl - 0.15; }
            else { if (wl !== null) continue; y += L.roost[0] + r() * (L.roost[1] - L.roost[0]); }
        }
        else if (L.move === "circle" || L.move === "stream") { reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]); y = (L.abs ? 0 : y) + L.y[0] + r() * (L.y[1] - L.y[0]); }
        else if (L.move === "leap" || (L.move === "swim" && L.sea)) { const h = C.ground(x, z); if (h > (L.sea || -5) || (L.move === "swim" && h < (L.floor || -7))) continue; y = L.move === "leap" ? 0 : -0.35; reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]); }
        // out in the shallows, in water one can see down into
        else if (L.move === "swim" && W === "sea") { const h = C.ground(x, z); if (h > -1.2 || wl !== null) continue; y = -0.45; reach = 6 + r() * 22; }
        else if (L.move === "still") { if (wl !== null || y < 0.5) continue; }
        else if (L.move === "swim") { if (wl === null || wl - C.ground(x, z) < 1) continue; y = wl; reach = 3 + r() * 9; }
        else if (L.move === "flutter") { if (wl !== null) continue; y += L.y[0] + r() * (L.y[1] - L.y[0]); reach = 1 + r() * 4; }
        else {
            const gx = (C.ground(x + 2, z) - C.ground(x - 2, z)) / 4, gz = (C.ground(x, z + 2) - C.ground(x, z - 2)) / 4, up = 1 / Math.sqrt(1 + gx * gx + gz * gz), h = C.ground(x, z);
            if (W === "shore") { if (wl === null || wl - h > 0.32 || wl - h < 0.02) continue; }
            else if (W === "beach") { if (h < 0.15 || h > 1.9) continue; }
            else if (wl !== null || h < 2 || up < 0.93 || woodsAt(C, x, z, h, up) > 0.35 || (C.D.look && landKind(C.land.at(x, z, LA)) !== "grass")) continue;
            reach = 1.5;
        }
        out.push([x + isle.X, y, z + isle.Z, hd, reach, ph, (L.speed || 1) * (0.85 + r() * 0.3), size]);
    }
    return out;
}

// ---------- the tests' pilots ----------
// Fly the challenges as four players would, from clumsy to good, named for the computer pilots they are on the board, in the physics steps, so that a
// flight is the same at any frame rate: PILOTS[challenge](skill) -> pilot(t, st, ctl), for window.__sky.challenges.run.pilot.
// What they score is what the computer pilots on the board have (src/data/rivals.js): tests/challenges.test.js holds the two
// together.
// (the rudder is worked in the steps too, as Arcade's turn coordinator would: what a player's input does is read once a frame,
// and the flight must come out the same at any frame rate)
const RUDDER = (st, ctl) => { if (st.wheels === 0) ctl.r = Math.max(-0.8, Math.min(0.8, 8 * (st.beta || 0))); };
window.PILOTS = {
    // spot landing: a glide path to an aim point, speed held with the throttle, a flare
    spot(skill) {
        const K = { pip: { aim: 90, flare: 0.2, cross: 9, v: 33 }, tansy: { aim: 40, flare: 0, cross: 6, v: 33 }, bram: { aim: -60, flare: 0.6, cross: 2.5, v: 30 }, ottilie: { aim: -162, flare: 1, cross: 0, v: 27 } }[skill];
        const c = v => Math.max(-1, Math.min(1, v));
        return (t, st, ctl) => {
            const R = window.__sky.challenges.run, G = R.G, d = (st.pos.x - G.mark.x) * G.dir.x + (st.pos.z - G.mark.z) * G.dir.z, x = -(st.pos.x - G.mark.x) * G.dir.z + (st.pos.z - G.mark.z) * G.dir.x;
            const h = st.pos.y - 1.55 - G.mark.y, V = Math.hypot(st.vel.x, st.vel.z), path = Math.max(0, -(d - K.aim)) * 0.065;
            let vy = -V * 0.065 + c((path - h) / 12) * 2.5;
            const flaring = h < (skill === 'ottilie' ? 2.6 : 3.5) && d - K.aim > -150;
            if (flaring && K.flare) vy = -((skill === 'ottilie' ? 0.45 : 0.35) + (1 - K.flare) * 1.6 + Math.max(0, h - 0.3) * 0.28);
            ctl.e = c((vy - st.vel.y) * 0.16 + (flaring && K.flare ? 0.1 : 0));
            // bank towards the runway's line
            const f = new st.pos.constructor(0, 0, -1).applyQuaternion(st.q), r = new st.pos.constructor(1, 0, 0).applyQuaternion(st.q);
            const vx = -st.vel.x * G.dir.z + st.vel.z * G.dir.x, off = x - K.cross * Math.min(1, t / 8);
            const bank = c(-(off * 0.012 + vx * 0.09)) * 0.3, now = Math.asin(c(-r.y));
            RUDDER(st, ctl);
            if (st.wheels === 0) ctl.a = c((bank - now) * 2.2);
            else { ctl.a = c(-(off * 0.08 + vx * 0.2)); ctl.e = K.flare ? 0.15 : 0; ctl.r = c(-(off * 0.06 + vx * 0.2)); }
            // (the brakes are the player's: the good ones use them as the wheels touch, through the game's own auto.foot)
            window.__sky.auto.foot = st.wheels > 0 && K.flare > 0;
            st.thr = st.wheels > 0 || (flaring && d > -40) ? 0 : Math.max(0, Math.min(1, 0.28 + (K.v - V) * 0.08 + (path - h) * 0.012));
        };
    },
};
// steer towards a point (x, z) at height y, at speed v: bank for the heading, stick for the climb, throttle for the speed
const FLY = (M, st, ctl, x, y, z, v, o = {}) => {
    const c = a => Math.max(-1, Math.min(1, a)), V3 = st.pos.constructor, f = new V3(0, 0, -1).applyQuaternion(st.q), r = new V3(1, 0, 0).applyQuaternion(st.q);
    const V = Math.hypot(st.vel.x, st.vel.z), dx = x - st.pos.x, dz = z - st.pos.z, D = Math.hypot(dx, dz) || 1;
    // the angle from the way it moves to the way to the point, + to the right
    const err = Math.atan2(st.vel.x * dz - st.vel.z * dx, st.vel.x * dx + st.vel.z * dz);
    const most = o.most || 0.7, bank = Math.max(-most, Math.min(most, Math.atan(V * V * 2 * Math.sin(err) / (D * 9.81)) * (o.turn || 2.2) / 2)), now = Math.asin(c(-r.y));
    const rate = (now - (M.b ?? now)) * 240; M.b = now;
    ctl.a = c((bank - now) * 3 - rate * 0.6);
    RUDDER(st, ctl);
    const vy = Math.max(-10, Math.min(5, (y - st.pos.y) * (o.kh || 0.6) * Math.min(1, 60 / D * 1) + (y - st.pos.y) * (V / Math.max(D, 40))));
    const ay = (vy - st.vel.y) - (st.vel.y - (M.vy ?? st.vel.y)) * 240 * 0.5; M.vy = st.vel.y;
    ctl.e = Math.max(-0.5, Math.min(0.7, ay * (o.ke || 0.07) + (1 / Math.cos(now) - 1) * 0.8));
    st.thr = Math.max(0, Math.min(1, (o.thr || 0.35) + (v - V) * 0.08 + Math.max(0, vy) * 0.08 + Math.min(0, vy) * 0.02));
};
PILOTS.gates = skill => {
    const K = { pip: { miss: 2, high: 1, v: 32.5, turn: 3, look: 62, lead: 0.6, k1: 1, k2: 0.008 }, tansy: { miss: 2, high: 1, v: 35, turn: 3, look: 62, lead: 0.9, k1: 1.2, k2: 0.012 }, bram: { miss: 1, high: 1, v: 38, turn: 3, look: 62, lead: 0.9, k1: 1.2, k2: 0.012 }, ottilie: { miss: 0.3, high: 0, v: 41, turn: 3, look: 62, lead: 1.2, k1: 1.6, k2: 0.02 } }[skill];
    const M = {};
    let line = null, k = 0;
    return (t, st, ctl) => {
        const R = window.__sky.challenges.run, G = R.G;
        // the course winds: a smooth line through the start and the gates, followed by the way along it
        if (!line || t < 0.01) {
            const P = [[G.start.x, G.start.z, G.start.y], ...G.gates.map(g => [g.x, g.z, (g.y[0] + g.y[1]) / 2])], n = P.length - 1;
            P.push([2 * P[n][0] - P[n - 1][0], 2 * P[n][1] - P[n - 1][1], P[n][2]]);
            line = []; k = 0;
            for (let i = 0; i + 1 < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let u = 0; u < 1; u += 0.04) line.push([0, 1, 2].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u * u * u))); }
        }
        const far = i => Math.hypot(line[i][0] - st.pos.x, line[i][1] - st.pos.z);
        while (k + 1 < line.length && far(k + 1) <= far(k)) k++;
        let j = k; while (j + 1 < line.length && far(j) < K.look) j++;
        const [x, z, y] = line[j], wob = Math.sin(t * 0.9) * K.miss, dx = line[j][0] - line[Math.max(0, j - 3)][0], dz = line[j][1] - line[Math.max(0, j - 3)][1], l = Math.hypot(dx, dz) || 1;
        FLY(M, st, ctl, x - dz / l * wob, y + Math.cos(t * 0.7) * K.high, z + dx / l * wob, K.v, { turn: K.turn, kh: 0.8, most: 0.95 });
        // and across, along the line itself: the bank its bend asks for, a little before it comes, and a correction towards it (a winding course
        // flown by aiming at a point ahead alone swings wide)
        const V = Math.hypot(st.vel.x, st.vel.z), dir = i => { const p = line[Math.max(0, i - 2)], q = line[Math.min(line.length - 1, i + 2)]; return Math.atan2(q[1] - p[1], q[0] - p[0]); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
        let ahead = k, run = 0; while (ahead + 1 < line.length && run < V * (K.lead || 0.9)) { run += Math.hypot(line[ahead + 1][0] - line[ahead][0], line[ahead + 1][1] - line[ahead][1]); ahead++; }
        const i0 = Math.max(0, ahead - 4), i1 = Math.min(line.length - 1, ahead + 4), turned = wrap(dir(i1) - dir(i0)) / (Math.hypot(line[i1][0] - line[i0][0], line[i1][1] - line[i0][1]) || 1);
        const th = dir(k), e = Math.cos(th) * (line[k][1] - st.pos.z) - Math.sin(th) * (line[k][0] - st.pos.x) + wob, off = wrap(th - Math.atan2(st.vel.z, st.vel.x));
        const want = Math.max(-0.95, Math.min(0.95, Math.atan(V * V * turned / 9.81) + off * (K.k1 || 1.2) + e * (K.k2 || 0.012)));
        const r = new st.pos.constructor(1, 0, 0).applyQuaternion(st.q), now = Math.asin(Math.max(-1, Math.min(1, -r.y))), rate = (now - (M.n ?? now)) * 240; M.n = now;
        ctl.a = Math.max(-1, Math.min(1, (want - now) * 3.4 - rate * 0.55));
    };
};
PILOTS.skim = skill => {
    const M = {};
    // h: the height flown; on, of: the wheels are put to the water for the first `on` of every `of` seconds (deep: this far
    // under it in the middle stretch)
    const K = { pip: { h: 2, off: 10, v: 33, amp: 1, on: 5, of: 8 }, tansy: { h: 1.5, off: 8, v: 32, amp: 0.6, on: 7, of: 9 }, bram: { h: 1.5, off: 3, v: 32, amp: 0.3, on: 10, of: 11 }, ottilie: { h: 1.5, off: 1, v: 31, amp: 0, on: 1, of: 1, deep: 0.1 } }[skill];
    return (t, st, ctl) => {
        const R = window.__sky.challenges.run, G = R.G, L = G.line;
        let best = 1e18, k = 0; for (let i = 0; i < L.length; i++) { const d = (L[i].x - st.pos.x) ** 2 + (L[i].z - st.pos.z) ** 2; if (d < best) { best = d; k = i; } }
        let j = k; while (j < L.length - 1 && L[j].s < L[k].s + 100) j++;
        const a = L[j], b = L[Math.min(L.length - 1, j + 1)], before = L[Math.max(0, j - 1)], dx = b.x - before.x, dz = b.z - before.z, l = Math.hypot(dx, dz) || 1, w = Math.sin(t * 0.7) * K.off;
        const c = a => Math.max(-1, Math.min(1, a));
        FLY(M, st, ctl, a.x - dz / l * w, 30, a.z + dx / l * w, K.v, { turn: 2.6 });
        // the height held by the stick; to the water at a metre a second, and then held there with a steady hand
        const ski = K.on > 0 && t % K.of < K.on, deep = ski && K.deep && L[k].s > 420 && L[k].s < 560;
        const want = ski ? deep ? 1.55 - K.deep : 1.45 : 1.55 + K.h + Math.sin(t * 1.1) * K.amp;
        if (ski && st.pos.y < 2.4 && st.vel.y > -1) ctl.e = Math.max(-0.12, Math.min(0.5, (want - st.pos.y) * 0.8 - st.vel.y * 0.5));
        else {
            const vy = Math.max(-1.2, Math.min(2.5, (want - st.pos.y) * (ski ? 0.8 : 0.4))), acc = (st.vel.y - (M.sy ?? st.vel.y)) * 240;
            ctl.e = Math.max(-0.4, Math.min(0.6, (vy - st.vel.y) * (ski ? 0.3 : 0.12) - acc * (ski ? 0.04 : 0.05) + 0.02));
        }
        M.sy = st.vel.y;
        // (the water drags: more throttle while on it, and the wings kept near level)
        if (ski && st.pos.y < 2.2) { const tilt = -new st.pos.constructor(1, 0, 0).applyQuaternion(st.q).y; if (Math.abs(tilt) > 0.3) ctl.a = c(ctl.a - 2.5 * (tilt - 0.3 * Math.sign(tilt))); }
        st.thr = c(Math.max(0, (ski ? 0.7 : 0.45) + (K.v - Math.hypot(st.vel.x, st.vel.z)) * (ski ? 0.2 : 0.08)));
    };
};

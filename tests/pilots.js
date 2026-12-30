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
    const bank = Math.max(-0.7, Math.min(0.7, Math.atan(V * V * 2 * Math.sin(err) / (D * 9.81)) * (o.turn || 2.2) / 2)), now = Math.asin(c(-r.y));
    const rate = (now - (M.b ?? now)) * 240; M.b = now;
    ctl.a = c((bank - now) * 3 - rate * 0.6);
    RUDDER(st, ctl);
    const vy = Math.max(-10, Math.min(5, (y - st.pos.y) * (o.kh || 0.6) * Math.min(1, 60 / D * 1) + (y - st.pos.y) * (V / Math.max(D, 40))));
    const ay = (vy - st.vel.y) - (st.vel.y - (M.vy ?? st.vel.y)) * 240 * 0.5; M.vy = st.vel.y;
    ctl.e = Math.max(-0.5, Math.min(0.7, ay * (o.ke || 0.07) + (1 / Math.cos(now) - 1) * 0.8));
    st.thr = Math.max(0, Math.min(1, (o.thr || 0.35) + (v - V) * 0.08 + Math.max(0, vy) * 0.08 + Math.min(0, vy) * 0.02));
};
PILOTS.gates = skill => {
    const K = { pip: { miss: 13, high: 9, v: 34, turn: 1.8, look: 100 }, tansy: { miss: 8, high: 5, v: 35.5, turn: 2.2, look: 90 }, bram: { miss: 6, high: 4, v: 39, turn: 2.4, look: 95 }, ottilie: { miss: 0.5, high: 0, v: 46, turn: 3, look: 90 } }[skill];
    const M = {};
    return (t, st, ctl) => {
        const R = window.__sky.challenges.run, G = R.G, P = [[G.start.x, G.start.z, G.start.y], ...G.gates.map(g => [g.x, g.z, (g.y[0] + g.y[1]) / 2])];
        P.push([P[P.length - 1][0] + 300, P[P.length - 1][1], P[P.length - 1][2] + 15]);
        const at = x => { let i = 0; while (i < P.length - 2 && P[i + 1][0] < x) i++; const a = P[i], b = P[i + 1], k = (x - a[0]) / (b[0] - a[0]); return [x, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
        const [x, z, y] = at(st.pos.x + K.look), wob = Math.sin(t * 0.9) * K.miss;
        FLY(M, st, ctl, x, y + Math.cos(t * 0.7) * K.high, z + wob, K.v, { turn: K.turn, kh: 0.8 });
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

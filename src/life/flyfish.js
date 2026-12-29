// ---------- how the flying fish go ----------
// The behaviour, with no drawing and no DOM (as src/life/pods.js): src/life/flyfishview.js draws it, the tests run it in Node.
// Skim the sea low and fast and they burst out of it ahead and beside: they come up out of the water, spread their fins and
// glide on a metre or two over the waves, touch once or twice with the tail to drive on, and drop back in.
//   Positions are metres in the frame the game is in (x east, z south, y up from the sea's rest); hd: heading, 0 looks along +z.
import { PI, clamp, datan2, dcos, dsin, hypot, rng } from "../world/dmath.js";
import { FLYFISH as F } from "../data/flyfish.js";

const lerp = (p, u) => p[0] + (p[1] - p[0]) * u;

// ground(x, z): the sea's bottom; wave(x, z): the surface now
export function makeFlyfish(seed, ground, wave, { low = false } = {}) {
    const most = low ? F.most.balanced : F.most.high, r = rng(seed);
    const W = { fish: [], events: [], held: 0, next: F.first, bouts: 0 };
    for (let i = 0; i < most; i++) W.fish.push({ gone: true, x: 0, y: -3, z: 0, hd: 0, pitch: 0, roll: 0, size: 1, ph: 0, fold: 1, v: 0, t: 0 });
    const event = (kind, f) => W.events.push({ kind, x: f.x, y: f.y, z: f.z, size: f.size });
    function bout(P) {
        const v = hypot(P.vx, P.vz), ux = P.vx / v, uz = P.vz / v, side = r() < 0.5 ? -1 : 1;
        const ahead = lerp(F.lead, r()) * v, off = lerp(F.side, r()) * side;
        const cx = P.x + ux * ahead - uz * off, cz = P.z + uz * ahead + ux * off;
        if (ground(cx, cz) > -F.deep) return false;
        const free = W.fish.filter(f => f.gone), n = Math.min(free.length, Math.round(lerp(F.n, r()) * (low ? 0.6 : 1)));
        if (n < 4) return false;
        const base = datan2(ux, uz) - side * 0.18;
        for (let i = 0; i < n; i++) {
            const f = free[i], a = r() * 2 * PI, d = Math.sqrt(r()) * 9;
            Object.assign(f, { gone: false, x: cx + dcos(a) * d, z: cz + dsin(a) * d, y: -1.4 - r(), hd: base + (r() - 0.5) * 0.55, v: lerp(F.speed, r()), high: lerp(F.height, r()), air: lerp(F.air, r()),
                wait: r() * 0.9, t: 0, state: "rise", skips: 1 + (r() < 0.45 ? 1 : 0), size: lerp(F.size, r()), ph: r() * 2 * PI, pitch: 0.6, roll: 0, fold: 1, vy: 0 });
        }
        W.bouts++; return true;
    }
    // P: the aircraft { x, y, z, vx, vy, vz }, or null
    W.step = (dt, P) => {
        W.events.length = 0;
        const v = P ? hypot(P.vx, P.vz) : 0, skim = !!P && P.y < F.low && v > F.fast && ground(P.x, P.z) < -F.deep;
        // (skimming is remembered a moment, so that a bounce over the top of the band does not start the wait again)
        W.held = skim ? 1 : Math.max(0, W.held - dt);
        if (W.held > 0) { W.next -= dt; if (W.next <= 0) W.next = skim && bout(P) ? lerp(F.every, r()) : 0.4; }
        else W.next = F.first;
        for (const f of W.fish) {
            if (f.gone) continue;
            if (f.wait > 0) { f.wait -= dt; if (f.wait > 0) continue; }
            f.t += dt; f.ph += dt * 24;
            const sea = wave(f.x, f.z), sx = dsin(f.hd), sz = dcos(f.hd);
            f.x += sx * f.v * dt; f.z += sz * f.v * dt;
            if (ground(f.x, f.z) > -0.8) { f.state = "dive"; }
            if (f.state === "rise") {
                f.vy = 6.5; f.y += f.vy * dt; f.pitch = 0.55; f.fold = 1;
                if (f.y >= sea) { f.state = "glide"; f.t = 0; event("out", f); }
            } else if (f.state === "glide") {
                // up quickly to its height, then slowly down
                const want = sea + f.high * clamp(f.t * 2.2, 0, 1) * clamp((f.air - f.t) / (f.air * 0.45), 0, 1), was = f.y;
                f.y += clamp(want - f.y, -4 * dt, 6 * dt); f.pitch = clamp((f.y - was) / Math.max(dt, 1e-4) / f.v * 2.5, -0.35, 0.45); f.fold = Math.max(0, f.fold - dt * 6); f.roll = 0.14 * dsin(f.t * 3 + f.ph * 0.07);
                // (low over it the tail drags: a line of little splashes, which is what one sees from the air)
                if (f.y < sea + 0.6) { f.tip = (f.tip || 0) - dt; if (f.tip <= 0) { f.tip = 0.09; event("tip", f); } }
                if (f.y <= sea + 0.12 && f.t > 0.8) {
                    if (f.skips > 0) { f.skips--; event("skip", f); f.t = 0.25; f.air *= 0.75; f.high *= 0.8; f.y = sea + 0.15; }
                    else { f.state = "dive"; event("in", f); }
                }
            } else {
                f.y -= 4 * dt; f.pitch = -0.5; f.fold = Math.min(1, f.fold + dt * 6);
                if (f.y < sea - 1.6) f.gone = true;
            }
        }
        return W.events;
    };
    // everything moved into a new flat frame
    W.move = (mp, turn = 0) => { for (const f of W.fish) { if (f.gone) continue; const p = mp(f.x, f.z); f.x = p.x; f.z = p.z; f.hd += turn; } };
    return W;
}

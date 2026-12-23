// ---------- the big lizards: what they make of the sun and of you ----------
// Part of src/life/herds.js, which makes the animals and steps them; here is what the kinds with a `lizard` in
// src/data/creatures.js do. No drawing and no DOM, and the same in both games (the native one has this as LizardHerds.cs).
// They lie in the sun, on the ground or on a perch (a heap of rocks, a log: D.perches, their tops in the art's grids), each
// at a spot of its own. Someone near, on foot or in an aircraft, is watched. Nearer than that
//   "slip"   the iguanas: one after another they run for the water by the way that leads past nobody, swim out, go under, and
//            come back when it is quiet; with no water near they run off and wait
//   "hold"   the dragon: it stays. It turns to face you, swells and hisses; come nearer still and it may rush you, and stops
//            short; walk on at it and it backs off
// How near is measured in metres to someone on foot; an aircraft counts from further off (LIZARD.craft).
import { LIZARD } from "../data/creatures.js";

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (p, u) => p[0] + (p[1] - p[0]) * u;
const wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };

// the things lain on, and the ground with them: { list, height(x, z) }
export function makePerches(D, C, art) {
    const kinds = new Map((art.perches || []).map(p => [p.id, p])), list = [];
    for (const q of D.perches || []) {
        const k = kinds.get(q.id); if (!k) continue;
        // it lies as the ground does under it, along and across
        const [x, z] = q.at, hd = q.hd || 0, e = k.length_m * 0.3, s = Math.sin(hd), c = Math.cos(hd), h = (a, b) => C.ground(x + a, z + b), flat = v => clamp(v, -0.3, 0.3);
        const up = flat((h(s * e, c * e) - h(-s * e, -c * e)) / (2 * e)), side = flat((h(c * e, -s * e) - h(-c * e, s * e)) / (2 * e));
        list.push({ k, id: q.id, x, z, y: h(0, 0) + (q.up || 0), hd, up, side, s, c, r: k.length_m * 0.6, pitch: -Math.atan(up), roll: Math.atan(side), size: 1, tone: 1 });
    }
    const top = (P, x, z) => {
        const dx = x - P.x, dz = z - P.z; if (dx * dx + dz * dz > P.r * P.r) return null;
        const lx = dx * P.c - dz * P.s, lz = dx * P.s + dz * P.c, T = P.k.top, u = (lx - T.x0) / T.step, v = (lz - T.z0) / T.step, i = Math.floor(u), j = Math.floor(v);
        if (i < 0 || j < 0 || i + 1 >= T.nx || j + 1 >= T.nz) return null;
        const a = T.cm[j * T.nx + i], b = T.cm[j * T.nx + i + 1], d = T.cm[(j + 1) * T.nx + i], e = T.cm[(j + 1) * T.nx + i + 1]; if (a < -900 || b < -900 || d < -900 || e < -900) return null;
        const fu = u - i, fv = v - j; return P.y + P.up * lz + P.side * lx + ((a * (1 - fu) + b * fu) * (1 - fv) + (d * (1 - fu) + e * fu) * fv) / 100;
    };
    const height = (x, z) => { let h = C.ground(x, z); for (const P of list) { const t = top(P, x, z); if (t !== null && t > h) h = t; } return h; };
    return { list, top, height };
}

// T: what herds.js lends: R, W, C, art, setClip, say, animal, footing, stand, hx
export function makeLizards(D, T) {
    const { R, W, C, setClip, say } = T, L = LIZARD, P0 = makePerches(D, C, T.art);
    const len = a => a.k.length_m * a.size, water = (x, z) => { const w = C.water(x, z); return w === null ? 0 : w - C.ground(x, z); };
    // somewhere it can lie: dry, not steep, and nobody there
    function lies(x, z, low, e) { const h = P0.height(x, z); if (h < low || water(x, z) > 0) return false; const a = P0.height(x + e, z) - P0.height(x - e, z), b = P0.height(x, z + e) - P0.height(x, z - e); return a * a + b * b < (2 * e * L.steep) ** 2; }
    const free = (H, a, x, z) => H.all.every(o => { if (o === a) return true; const p = o.home || o; return Math.hypot(p.x - x, p.z - z) > (len(a) + len(o)) * L.room; });
    // the ways out: places where the water is deep enough to be gone in, one or none in each direction
    function outs(a, x, z) {
        const out = [];
        for (let i = 0; i < 12; i++) { const q = i / 12 * TAU, s = Math.sin(q), c = Math.cos(q); for (let r = 1.5; r <= L.reach; r += 1.5) { const d = water(x + s * r, z + c * r); if (d > L.deep * len(a)) { out.push({ x: x + s * r, z: z + c * r, r }); break; } } }
        return out;
    }

    // ---------- a group ----------
    function makeGroup(q, share) {
        const S = T.species(q.species), n = Math.max(q.least || 1, Math.round(q.n * share)), H = { q, id: q.species, all: [], at: q.haunts[0], here: T.hx(q.haunts[0]), state: "rest", t: 0, rest: 1e9, x: 0, z: 0, v: 0, hd: 0, stay: true, alarm: 0, looked: -99, lizard: true };
        H.x = H.here.x; H.z = H.here.z;
        // the spots on what stands within the haunt, each an animal long at least from the next, then the ground round them
        const spots = []; for (const P of P0.list) if (Math.hypot(P.x - H.x, P.z - H.z) < H.here.r + P.r) for (const [lx, lz, d] of P.k.spots) { const x = P.x + lx * P.c + lz * P.s, z = P.z + lz * P.c - lx * P.s; const hd = wrap(P.hd + d * Math.PI / 180), s = Math.sin(hd) * 0.4, c = Math.cos(hd) * 0.4; if (P0.height(x, z) - (C.water(x, z) || 0) > S.lizard.low && Math.abs(P0.height(x + s, z + c) - P0.height(x - s, z - c)) < 0.36) spots.push({ x, z, hd, perch: true }); }
        H.spots = spots;
        for (let i = 0; i < n; i++) {
            const a = T.animal(q.species, H, H.x, H.z); a.home = null; a.on = P0.height; const s = (q.spots && q.spots[i] && { x: q.spots[i][0], z: q.spots[i][1], hd: q.spots[i][2] }) || spotFor(H, a, S);
            Object.assign(a, { x: s.x, z: s.z, hd: s.hd, home: s, mode: "rest", hot: 0, cool: 0, lunge: 0, hissed: 99, hissD: 0, closing: 0, fx: null, fz: 0, stuck: 0, depth: 0, bend: 0, turned: 0, calm: 0, seek: 0, threat: null, lead: i === 0, out: null }); T.footing(a, true); a.y = a.foot.h; T.stand(a, 1); setClip(a, R() < 0.8 ? "bask" : "idle"); a.fade = 1; a.last = null; a.wait = lerp(S.still, R());
        }
        W.herds.push(H); return H;
    }
    function spotFor(H, a, S) {
        const open = H.spots.filter(s => free(H, a, s.x, s.z)); if (open.length && (H.spots.length > 2 || R() < 0.8)) return open[Math.floor(R() * open.length)];
        for (let i = 0; i < 60; i++) { const q = R() * TAU, d = Math.sqrt(R()) * Math.min(H.here.r, a.k.length_m * (1.2 + 1.1 * Math.sqrt(H.q.n)) + i * 0.2), x = H.here.x + Math.sin(q) * d, z = H.here.z + Math.cos(q) * d; if (lies(x, z, S.lizard.low, S.lizard.span) && free(H, a, x, z)) return { x, z, hd: R() * TAU - Math.PI, perch: false }; }
        return { x: H.here.x, z: H.here.z, hd: R() * TAU - Math.PI, perch: false };
    }

    // ---------- going ----------
    // walk or run to (tx, tz). A walking lizard turns only in its turning walks, by as much a metre as those turn, so that no
    // foot slides; running it swings round as fast as it can. Returns true once there, or as near as it can come
    function crawl(a, tx, tz, dt, run, near) {
        const K = a.k.clip, dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), off = wrap(Math.atan2(dx, dz) - a.hd), tight = a.k.turn_radius_m * a.size;
        if (d < near || (d < tight * 1.7 && Math.abs(off) > 1.1 && !run)) { a.bend = 0; return true; }
        // (now and then a look at the ground ahead: it does not walk into water, nor up what it could not lie on)
        if (!run && !a.climbs && (a.seek -= K.walk.speed_mps * a.size * dt) <= 0) { a.seek = 0.4; const r = len(a) * 0.5; if (!lies(a.x + Math.sin(a.hd) * r, a.z + Math.cos(a.hd) * r, a.k.ways.lizard.low, a.k.ways.lizard.span)) { a.bend = 0; return true; } }
        let c = K.walk;
        if (run) { c = K.run; a.bend = 0; a.hd = wrap(a.hd + clamp(off, -1, 1) * Math.min(1, c.speed_mps * a.size / (tight * 0.8) * dt * 1.6)); }
        else {
            if (Math.abs(off) > 0.32) a.bend = off > 0 ? 1 : -1; else if (Math.abs(off) < 0.06 || off * a.bend < 0) a.bend = 0;
            if (a.bend) { c = K[a.bend > 0 ? "walk_l" : "walk_r"]; a.hd = wrap(a.hd + c.turn_per_m / a.size * c.speed_mps * a.size * dt); }
            else a.hd = wrap(a.hd + clamp(off, -1, 1) * Math.min(1, c.speed_mps * dt * 0.5));
        }
        // (from one walk into another at the same point of the stride)
        const was = a.clip; if (was !== c) setClip(a, c.name, { from: was.speed_mps && !run && was.name !== "run" ? a.frame : null });
        const v = c.speed_mps * a.size * (a.fade < 1 && a.last && !a.last.clip.speed_mps ? a.fade : 1); a.v = v; a.x += Math.sin(a.hd) * v * dt; a.z += Math.cos(a.hd) * v * dt;
        return false;
    }
    // back to its spot; on a perch from behind it, so that it lies along it
    function goHome(a, dt, near) {
        const h = a.home; a.climbs = h.perch || a.climbs && P0.height(a.x, a.z) < 0.6;
        if (h.perch && !a.lined) { const x = h.x - Math.sin(h.hd) * len(a), z = h.z - Math.cos(h.hd) * len(a); if (Math.hypot(h.x - a.x, h.z - a.z) < len(a) * 0.5 || crawl(a, x, z, dt, false, 0.4)) a.lined = true; return false; }
        if (!crawl(a, h.x, h.z, dt, false, near)) return false;
        a.lined = a.climbs = false; return true;
    }
    const rest = (a, clip = null) => { a.mode = "rest"; a.v = 0; a.bend = 0; a.threat = null; setClip(a, clip || (R() < 0.75 ? "bask" : "idle")); a.wait = lerp(a.k.ways.still, R()); };
    function linger(H, a, dt) {
        a.v = 0; a.wait -= dt; if (a.wait > 0 && !(a.clip.loop === false && a.done)) return;
        const S = a.k.ways, r = R(); a.wait = lerp(S.still, R());
        if (r < 0.6) setClip(a, "bask"); else if (r < 0.72) setClip(a, "idle"); else if (r < 0.80) setClip(a, "graze"); else if (r < 0.88) { setClip(a, "look"); a.wait = 5 + R() * 5; }
        else if (r < 0.94) { if (S.nerve === "slip") bob(a); else setClip(a, "idle"); }
        else { const s = spotFor(H, a, S); if (Math.hypot(s.x - a.x, s.z - a.z) < (S.nerve === "slip" ? 7 : 40)) { a.home = s; a.outs = null; a.lined = false; a.mode = "go"; } }
    }
    const bob = a => { setClip(a, "call", { from: 0 }); a.wait = a.clip.seconds; };

    // ---------- who is there ----------
    // the nearest of someone on foot and the aircraft: { x, z, e: how near it counts as, d: how near it is }
    function threat(a, P, foot) {
        let t = null;
        if (foot) { const d = Math.hypot(foot.x - a.x, foot.z - a.z); t = { x: foot.x, z: foot.z, d, e: d, gap: L.rush.short, foot: true }; }
        if (P) {
            const flat = Math.hypot(P.x - a.x, P.z - a.z), up = Math.max(0, P.y - a.y - 2), d = Math.hypot(flat, up), F = L.craft, by = P.parked ? (P.power > 0.05 ? F.idling : F.parked) : up < 6 ? F.taxi : F.flying * clamp(P.speed / 45, 0.6, 1.2), e = d / by;
            if (!t || e < t.e) t = { x: P.x, z: P.z, d: flat, e, gap: L.rush.craft };
        }
        return t;
    }

    // ---------- the iguanas ----------
    function slip(a, t) {
        // the way out furthest from who is there, for the running it takes
        const O = a.outs || (a.outs = outs(a, a.x, a.z)); let best = null, bs = -1e9;
        for (const o of O) { const u = clamp(((t.x - a.x) * (o.x - a.x) + (t.z - a.z) * (o.z - a.z)) / (o.r * o.r), 0, 1), pass = Math.hypot(a.x + (o.x - a.x) * u - t.x, a.z + (o.z - a.z) * u - t.z), s = Math.min(pass, 6) * 2 - o.r * 0.5; if (s > bs) { bs = s; best = o; } }
        if (best) a.out = { x: best.x, z: best.z, wet: true };
        else { const away = Math.atan2(a.x - t.x, a.z - t.z); a.out = { x: a.x, z: a.z, wet: false }; for (const q of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) { const r = 11 + R() * 5, x = a.x + Math.sin(away + q) * r, z = a.z + Math.cos(away + q) * r; if (lies(x, z, a.k.ways.lizard.low, 1)) { a.out = { x, z, wet: false }; break; } } }
        a.mode = "slip"; a.t = 0;
    }
    function slippery(H, a, t, dt) {
        const S = a.k.senses, near = S.foot_notice_m, go = S.foot_flee_m * (0.75 + 0.6 * a.lag), level = C.water(a.x, a.z);
        if (a.mode === "rest" || a.mode === "go") {
            if (t && t.e < near) { a.hot += dt; if (a.hot > 0.15 + a.lag * 1.3) { a.mode = "watch"; a.v = 0; a.bend = 0; a.cool = 3 + a.lag * 4; setClip(a, "look"); } } else a.hot = 0;
            if (a.mode === "go") { if (goHome(a, dt, 0.25)) rest(a); return; }
            if (a.mode === "rest") return linger(H, a, dt);
        }
        if (a.mode === "watch") {
            a.v = 0; if (a.clip.name !== "look") setClip(a, "look");
            if (t && t.e < near * 1.35) a.cool = 3 + a.lag * 4; else if ((a.cool -= dt) < 0) { a.hot = 0; rest(a); }
            // one goes, and those beside it go after it
            if (t && t.e < go) slip(a, t); else if (t && t.e < near && H.all.some(o => o !== a && (o.mode === "slip" || o.mode === "swim" || o.mode === "under" && o.t < 12) && o.t > 0.3 + a.lag * 1.5 && Math.hypot(o.home.x - a.x, o.home.z - a.z) < 9)) slip(a, t);
            return;
        }
        a.t += dt;
        if (a.mode === "slip") {
            const wet = level !== null && level - P0.height(a.x, a.z) > L.afloat * len(a);
            if (wet) { a.mode = "swim"; a.t = 0; a.turnTo = a.hd; a.under = L.swim[0] + R() * (L.swim[1] - L.swim[0]); setClip(a, "swim"); W.events.push({ kind: "slip", a }); return; }
            if (crawl(a, a.out.x, a.out.z, dt, true, a.out.wet ? 0.05 : 0.5) || a.t > 14) { a.mode = "hide"; a.v = 0; a.t = 0; a.under = lerp(L.hide, R()); setClip(a, "look"); }
            return;
        }
        if (a.mode === "hide") { a.v = 0; if (a.t > 4 && a.clip.name === "look") setClip(a, "idle"); if (a.t > a.under && (!t || t.e > near * 1.25)) { a.mode = "go"; a.hot = 0; a.lined = false; } return; }
        // out into the water, then under; up again later where it went in
        const v = a.k.clip.swim.speed_mps * a.size, deep = (x, z) => water(x, z) > L.deep * len(a) * 0.8;
        if (a.mode === "swim") {
            a.probe = (a.probe || 0) - dt;
            if (a.probe <= 0) { a.probe = 0.4; const s = 2.5; if (!deep(a.x + Math.sin(a.turnTo) * s, a.z + Math.cos(a.turnTo) * s)) { let b = null; for (const q of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, 3.1]) if (deep(a.x + Math.sin(a.hd + q) * s, a.z + Math.cos(a.hd + q) * s)) { b = a.hd + q; break; } if (b !== null) a.turnTo = b; } }
            if (a.t > a.under) { a.mode = "under"; a.t = 0; a.under = lerp(L.hide, R()); }
        }
        if (a.mode === "under") {
            a.depth = Math.min(1, a.depth + dt / 1.6); a.gone = a.depth >= 1;
            if (a.gone) { a.v = 0; if (a.t > a.under && (!t || t.e > near * 1.25)) { a.mode = "back"; a.gone = a.inshore = false; a.t = 0; } return; }
        }
        if (a.mode === "back") {
            a.depth = Math.max(0, a.depth - dt / 1.6); const h = a.home, o = a.out, deepness = level === null ? 0 : level - P0.height(a.x, a.z);
            // (to where it went in, and from there straight for its spot)
            if (Math.hypot(o.x - a.x, o.z - a.z) < 1.6 || a.t > 40) a.inshore = true;
            a.turnTo = a.inshore ? Math.atan2(h.x - a.x, h.z - a.z) : Math.atan2(o.x - a.x, o.z - a.z);
            if (deepness < L.afloat * len(a) * 0.6) { a.mode = "go"; a.hot = 0; a.depth = 0; a.climbs = true; a.lined = false; T.footing(a, true); return; }
            if (t && t.e < near * 0.8 && a.t > 3) { a.mode = "under"; a.t = 0; a.under = lerp(L.hide, R()); }
        }
        setClip(a, "swim"); a.v = v; a.hd = wrap(a.hd + clamp(wrap(a.turnTo - a.hd), -1, 1) * Math.min(1, dt * 1.6)); a.x += Math.sin(a.hd) * v * dt; a.z += Math.cos(a.hd) * v * dt;
    }
    const AFLOAT = { swim: 1, under: 1, back: 1 };
    // in the water it lies as deep as it swims, and goes down nose first
    function float(a, dt) {
        const w = C.water(a.x, a.z), g = C.ground(a.x, a.z), lev = w === null ? g : w, want = Math.max(lev - a.k.swim_draft_m * a.size - a.depth * L.under, g - 0.05), k = Math.min(1, dt * 5);
        a.y += (want - a.y) * Math.min(1, dt * 7); a.pitch += ((a.mode === "under" && !a.gone ? 0.28 : a.mode === "back" && a.depth > 0 ? -0.2 : 0) - a.pitch) * k; a.roll += -a.roll * k;
    }

    // ---------- the dragon ----------
    // it backs away from someone in front of it, its walk played backwards, or walks on away from someone behind it. False
    // where it cannot: water, a steep place, another one, or too far from its spot
    function away(H, a, b, dt) {
        const fore = Math.abs(b) > 1.5, w = a.k.clip.walk, side = fore ? 1 : -1; if (Math.hypot(a.home.x - a.x, a.home.z - a.z) > L.rush.leash) return false;
        const r = len(a) * 0.5 * side, x = a.x + Math.sin(a.hd) * r, z = a.z + Math.cos(a.hd) * r; if (!lies(x, z, a.k.ways.lizard.low, a.k.ways.lizard.span) || H.all.some(o => o !== a && Math.hypot(o.x - x, o.z - z) < len(o) * 0.45)) return false;
        const rate = fore ? 1 : -L.rush.back; if (a.clip !== w) { setClip(a, "walk", { rate }); if (a.last) a.last.rate = 1; } a.rate = rate; a.bend = 0;
        const v = w.speed_mps * a.size * rate * (a.fade < 1 && a.last && !a.last.clip.speed_mps ? a.fade : 1); a.v = Math.abs(v); a.x += Math.sin(a.hd) * v * dt; a.z += Math.cos(a.hd) * v * dt; return true;
    }
    function hiss(a, fd) { a.mode = "warn"; a.v = 0; a.bend = 0; say(a); a.cool = a.clip.seconds + lerp(L.hiss, R()); a.hissed = 0; a.hissD = fd; }
    function holding(H, a, t, foot, dt) {
        // fd: how far someone on foot is, from its middle; nd: from its nose, as if it faced them; closing: how fast they come nearer
        const S = a.k.senses, near = S.foot_notice_m, warn = S.foot_warn_m, nose = len(a) * 0.36, J = L.rush, fd = foot ? Math.hypot(foot.x - a.x, foot.z - a.z) : 1e9, nd = fd - nose;
        a.cool -= dt; a.lunge -= dt; a.hissed += dt; a.stuck -= dt;
        if (foot) { a.closing += ((a.fx === null ? 0 : (Math.hypot(a.fx - a.x, a.fz - a.z) - fd) / dt) - a.closing) * Math.min(1, dt * 3); a.fx = foot.x; a.fz = foot.z; } else { a.closing = 0; a.fx = null; }
        if (a.mode === "rest" || a.mode === "go") {
            if (t && t.e < near) { a.hot += dt; if (a.hot > 0.4 + a.lag) { a.mode = "watch"; a.v = 0; a.bend = 0; a.wait = 0; a.calm = 0; setClip(a, "look"); return; } } else a.hot = 0;
            if (a.mode === "go") { if (goHome(a, dt, 0.5)) rest(a); return; }
            return linger(H, a, dt);
        }
        const b = t ? wrap(Math.atan2(t.x - a.x, t.z - a.z) - a.hd) : 0, watch = a.mode === "watch";
        if (watch || a.mode === "warn") {
            if (nd < J.short && a.stuck <= 0) { a.mode = "yield"; a.bend = 0; return; }
            // a rush: only at someone on foot, who has heard it hiss and has come on, and comes on still; never near where they stepped out
            if (foot && t.foot && a.lunge <= 0 && a.hissed >= J.hiss && a.hissed < 9 && fd < a.hissD - J.closer && a.closing > 0.2 && fd < warn * J.at && Math.abs(b) < 0.6 && !(W.out && (Math.hypot(a.x - W.out.x, a.z - W.out.z) < J.out || Math.hypot(foot.x - W.out.x, foot.z - W.out.z) < J.out))) {
                const room = Math.min(J.most, nd - J.short - 0.35);
                if (room > 0.7 && lies(a.x + Math.sin(a.hd) * (nose + room), a.z + Math.cos(a.hd) * (nose + room), a.k.ways.lizard.low, 1)) { a.mode = "rush"; a.left = room; a.bend = 0; const again = lerp(J.again, R()); for (const o of H.all) o.lunge = again; return; }
            }
        }
        if (watch) {
            if (!t || t.e > near * 1.3) { a.calm += dt; if (a.calm > 6) { a.hot = 0; if (Math.hypot(a.home.x - a.x, a.home.z - a.z) > 2) a.mode = "go"; else rest(a); return; } } else a.calm = 0;
            if (t && t.e < warn) {
                // it comes round to face you, a walking turn, never on the spot, and not when it has just rushed you
                if (a.lunge <= 0 && Math.abs(b) > (a.bend ? 0.35 : 0.95) && a.turned < 7 && Math.hypot(t.x - a.x - Math.sin(a.hd) * nose, t.z - a.z - Math.cos(a.hd) * nose) > t.gap + 0.5) { const x0 = a.x, z0 = a.z, q = a.hd + b; if (!crawl(a, a.x + Math.sin(q) * 9, a.z + Math.cos(q) * 9, dt, false, 0.1)) { a.turned += Math.hypot(a.x - x0, a.z - z0); return; } }
                if (a.cool <= 0 && (a.lunge <= 0 || nd < J.short + 0.6)) return hiss(a, fd);
            } else a.turned = 0;
            a.v = 0; a.bend = 0; if (a.clip.name !== "look") setClip(a, "look"); return;
        }
        if (a.mode === "warn") { a.v = 0; if (a.done || a.clip.name !== "call") { a.mode = "watch"; a.turned = 0; setClip(a, "look"); } return; }
        if (a.mode === "yield") { if (nd > J.short + 1 || !away(H, a, wrap(Math.atan2(foot.x - a.x, foot.z - a.z) - a.hd), dt)) { if (nd < J.short + 1) a.stuck = 4; a.mode = "watch"; a.v = 0; setClip(a, "look"); } return; }
        if (a.mode === "rush") {
            // a few steps, the last one slow, and it stops short of you whatever you do, also when you come to meet it
            const x0 = a.x, z0 = a.z; if (a.left <= 0 || !foot || nd < J.short + 0.35 || t.d - nose < t.gap) { a.mode = "warn"; a.v = 0; setClip(a, "call", { from: a.k.clip.call.frames * 0.16 }); W.events.push({ kind: "call", a }); a.cool = a.clip.seconds + lerp(L.hiss, R()); a.hissed = 99; return; }
            crawl(a, a.x + Math.sin(a.hd + b) * 9, a.z + Math.cos(a.hd + b) * 9, dt, a.left > 0.55, 0.1); a.left -= Math.hypot(a.x - x0, a.z - z0);
        }
    }

    // the head turns to who is there, as far as it goes
    function gaze(a, t, dt) {
        const [most, rate] = a.k.ways.neck, c = a.clip.name; let want = 0;
        if (t && (c === "look" || a.mode === "yield" || (c === "call" && a.k.ways.nerve === "hold")) && a.mode !== "rest") { const b = wrap(Math.atan2(t.x - a.x, t.z - a.z) - a.hd); want = Math.abs(b) > 2.6 && a.gaze ? Math.sign(a.gaze) * most : clamp(b, -most, most); }
        const to = want - a.gaze; a.gaze += clamp(to * Math.min(1, dt * 3.5), -rate * dt, rate * dt); if (!want && Math.abs(a.gaze) < 1e-3) a.gaze = 0;
    }
    function step(H, P, foot, dt) {
        H.t += dt; const hold = H.all[0].k.ways.nerve === "hold";
        for (const a of H.all) {
            const t = threat(a, P, foot); a.threat = t;
            if (hold) holding(H, a, t, foot, dt); else slippery(H, a, t, dt);
            if (AFLOAT[a.mode]) float(a, dt); else { a.gone = false; T.stand(a, dt); }
            gaze(a, t, dt);
        }
    }
    return { perches: P0, makeGroup, step, crawl };
}

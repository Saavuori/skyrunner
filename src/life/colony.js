// ---------- how the penguins of a colony live ----------
// The behaviour, with no drawing and no DOM (src/life/iceview.js brings it into the world, src/life/creatures.js draws it,
// the tests run it in Node). Numbers: src/data/icelife.js.
//   Most stand in a crowd, thick at its heart and ragged at its edge, shuffling a few steps now and then; a part walk to
// the water and back in single file, a few toboggan. The grey young stand in tight huddles. Off the colony lines of them
// porpoise all the time.
//   An aircraft that comes low and fast sends a wave through them, from the side it comes from: up go the flippers, then
// they stream to the edge, on their bellies most of them, pour into the sea and porpoise out. The chicks bunch up and
// stay. When it has been quiet a while they hop back on to the ice and walk home. Nothing ever catches one.
// Positions are the island's own (metres from its middle), y from the sea's rest; headings turn from south (+z) to east.
// C: { ground(x, z) (m), sea(x, z) (the water's height) }.
import { dcos, dpow, dsin, hypot, rng } from "../world/dmath.js";

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };

export function makeColony(art, C, spec, { tier = "high" } = {}) {
    const kinds = new Map(art.creatures.filter(c => spec.scale[c.id]).map(c => [c.id, { ...c, clip: Object.fromEntries(c.clips.map(k => [k.name, k])), ways: {} }]));
    const W = { agents: [], events: [], t: 0, kinds, groups: [], herds: [], alarm: null, lure: null };
    if (!kinds.has("penguin")) return Object.assign(W, { step: () => W.events, seen: () => new Set(), perches: [] });
    const R = rng(spec.seed), K = spec.keep, low = tier !== "high";

    // ----- the ground, remembered every 2 m -----
    const cells = new Map();
    const height = (x, z) => {
        const i = Math.round(x / 2), j = Math.round(z / 2), k = i * 100003 + j;
        let h = cells.get(k); if (h === undefined) cells.set(k, h = C.ground(i * 2, j * 2)); return h;
    };
    // the ice or land under (x, z) of group g; null: water there
    const floor = (g, x, z) => {
        if (g.floe) { const u = (x - g.x) / g.rx, v = (z - g.z) / g.rz; return u * u + v * v < 1 ? g.floe : null; }
        const h = height(x, z); return h > 0.25 ? h : null;
    };
    const offStrip = (x, z) => {
        const dx = K.b[0] - K.a[0], dz = K.b[1] - K.a[1], u = clamp(((x - K.a[0]) * dx + (z - K.a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
        return hypot(x - K.a[0] - dx * u, z - K.a[1] - dz * u) > K.off;
    };
    const stands = (g, x, z) => floor(g, x, z) !== null && offStrip(x, z);

    // ----- the places of each group: where the edge is -----
    for (const q of spec.groups) {
        const g = { ...q, edges: [], all: [], young: [], space: q.animal && kinds.has(q.animal) ? kinds.get(q.animal).length_m * spec.scale[q.animal] * 0.55 : 0.95 };
        // out from the heart in 48 directions to the first water: the places to go in at
        for (let k = 0; k < 48; k++) {
            const a = k / 48 * TAU, sx = dsin(a), sz = dcos(a);
            for (let d = 4; d < 170; d += 2) {
                const x = g.x + sx * d, z = g.z + sz * d;
                if (!offStrip(x, z)) break;
                if (floor(g, x, z) === null) { const bx = x - sx * 2.5, bz = z - sz * 2.5; if (floor(g, bx, bz) !== null) g.edges.push({ x: bx, z: bz, sx, sz }); break; }
            }
        }
        if (!g.edges.length) continue;
        // (they do not go in anywhere: at a few worn places, well apart, so that a fright makes streams)
        g.exits = [g.edges[Math.floor(R() * g.edges.length)]];
        while (g.exits.length < 6) {
            let best = null, far = 12;
            for (const e of g.edges) { const d = Math.min(...g.exits.map(o => hypot(o.x - e.x, o.z - e.z))) - 0.35 * hypot(e.x - g.x, e.z - g.z) / 4; if (d > far) { far = d; best = e; } }
            if (!best) break;
            g.exits.push(best);
        }
        // knots in the crowd, thickest towards the heart
        g.knots = [];
        for (let i = 0; i < 40 && g.knots.length < Math.ceil(g.n / 45); i++) { const a = R() * TAU, d = R() * 0.85, x = g.x + dsin(a) * g.rx * d, z = g.z + dcos(a) * g.rz * d; if (stands(g, x, z)) g.knots.push({ x, z, r: 4 + R() * 6 }); }
        W.groups.push(g);
    }

    function setClip(a, name, rate = 1) {
        const c = a.k.clip[name]; a.rate = rate; if (a.clip === c) return;
        a.last = { clip: a.clip, frame: a.frame, rate: 1 }; a.fade = 0; a.fadeS = c.fade_s || 0.3; a.clip = c; a.frame = c.loop ? a.R() * c.frames : 0;
    }
    function make(g, id, x, z, mode) {
        const k = kinds.get(id), n = W.agents.length, a = { id, k, herd: { q: {}, state: "ground" }, x, z, y: 0, hd: R() * TAU, pitch: 0, roll: 0, size: spec.scale[id] * (0.9 + R() * 0.2), tone: 0.95 + R() * 0.1, clip: k.clip.idle, frame: R() * k.clip.idle.frames, rate: 1, last: null, fade: 1, fadeS: 0.3, gaze: 0, foot: { gx: 0, gz: 0 }, gone: false, v: 0, mode, g, home: { x, z }, t: R() * 9, R: rng((spec.seed + n * 7919) | 0), lag: R() };
        const h = g ? floor(g, x, z) : null; a.y = h === null ? 0 : h; W.agents.push(a); if (g) g.all.push(a); return a;
    }
    // a place in a crowd: nearer the middle more often than not, the rim uneven
    function place(g, tries = 40) {
        for (let i = 0; i < tries; i++) {
            const a = R() * TAU, ragged = 1 + 0.35 * dsin(a * 3 + g.rx) + 0.2 * dsin(a * 7 + g.rz), d = dpow(R(), 0.72) * ragged * (R() < 0.06 ? 1.5 : 1);
            let x = g.x + dsin(a) * g.rx * d, z = g.z + dcos(a) * g.rz * d;
            if (g.knots.length && R() < 0.55) { const k = g.knots[Math.floor(R() * g.knots.length)], r = k.r * Math.sqrt(R()) * (R() < 0.5 ? 0.6 : 1); x = k.x + dsin(a) * r; z = k.z + dcos(a) * r; }
            if (stands(g, x, z) && stands(g, x + 1.5, z) && stands(g, x - 1.5, z) && !g.all.some(o => Math.abs(o.x - x) < g.space && Math.abs(o.z - z) < g.space)) return { x, z };
        }
        return null;
    }
    const nearest = (g, x, z, R2) => {
        let best = g.exits[0], d = 1e9;
        for (const e of g.exits) { const q = hypot(e.x - x, e.z - z) * (R2 ? 0.75 + 0.5 * R2() : 1); if (q < d) { d = q; best = e; } }
        return best;
    };

    for (const g of W.groups) {
        const n = low ? g.low : g.n, chicks = Math.round(n * g.chicks / g.n), adults = n - chicks;
        // the young, in their huddles
        const huddles = [];
        for (let i = 0; i < g.creches && chicks; i++) { const p = place(g); if (p) huddles.push(p); }
        for (let i = 0; i < chicks && huddles.length; i++) {
            const h = huddles[i % huddles.length], a = R() * TAU, d = Math.sqrt(R()) * 4.5, x = h.x + dsin(a) * d, z = h.z + dcos(a) * d;
            if (kinds.has("penguinchick") && stands(g, x, z)) g.young.push(Object.assign(make(g, "penguinchick", x, z, "stand"), { huddle: h }));
        }
        // the files: paths from places in the crowd down to the water
        const walkers = Math.round(adults * (g.files ?? spec.files)), paths = [];
        // (penguins, unless the group is of another: seals, walruses)
        const who = g.animal || "penguin";
        for (let i = 0; i < 24 && paths.length < Math.max(2, Math.round(walkers / 16)); i++) {
            const e = g.edges[Math.floor(R() * g.edges.length)];
            if (paths.some(p => hypot(p.e.x - e.x, p.e.z - e.z) < 14)) continue;
            const p = place(g); if (p && hypot(p.x - e.x, p.z - e.z) > 10) paths.push({ p, e, len: hypot(e.x - p.x, e.z - p.z) });
        }
        for (let i = 0; i < walkers && paths.length; i++) {
            const path = paths[i % paths.length], u = R(), a = make(g, who, 0, 0, "file");
            Object.assign(a, { path, u, dir: R() < 0.5 ? 1 : -1, slide: R() < spec.slide / spec.files * 0.6 });
            a.home = { x: path.p.x, z: path.p.z }; along(a);
        }
        for (let i = walkers; i < adults; i++) {
            const p = place(g); if (!p || !kinds.has(who)) continue;
            const a = make(g, who, p.x, p.z, "stand");
            // (some of the heavy ones hold their heads up)
            if (g.stay && R() < 0.3) { a.up = true; setClip(a, "flap", 0.2 + 0.15 * R()); a.frame = R() * a.clip.frames; }
        }
        // and a few lie out in the surf off the crowd
        for (let i = 0, n = 0; i < 400 && n < (g.surf || 0) && kinds.has(who); i++) {
            const x = g.x + (R() - 0.5) * g.rx * 5, z = g.z + (R() - 0.5) * g.rz * 1.4, h = height(x, z);
            if (h > -0.3 || h < -0.9 || g.all.some(o => Math.abs(o.x - x) < g.space && Math.abs(o.z - z) < g.space)) continue;
            const a = make(g, who, x, z, "stand"); a.y = h; a.up = true; a.wet = true; setClip(a, "flap", 0.2 + 0.2 * R()); n++;
        }
    }
    // the lines in the water
    for (const [j, L] of spec.porpoise.entries()) {
        const n = low ? L.low : L.n, len = hypot(L.b[0] - L.a[0], L.b[1] - L.a[1]);
        for (let i = 0; i < n; i++) {
            const a = make(null, "penguin", L.a[0], L.a[1], "line");
            Object.assign(a, { line: L, len, u: (i / n * 1.3 + 0.12 * R() + j * 0.37) % 2, off: (R() - 0.5) * 7, phase: R() * 0.35 + (i % 7) * 0.09, foot: null });
            a.herd.state = "water";
        }
    }

    // where one of a file stands: a share u of the way from the crowd to the edge, a little to one side
    function along(a) {
        const { p, e } = a.path, dx = e.x - p.x, dz = e.z - p.z, l = Math.max(1, a.path.len), side = (a.lag - 0.5) * 1.3 + dsin(a.u * 9) * 1.2;
        a.x = p.x + dx * a.u + dz / l * side; a.z = p.z + dz * a.u - dx / l * side;
        const h = floor(a.g, a.x, a.z); if (h !== null) a.y = h;
    }
    function play(a, dt) {
        const c = a.clip; a.frame += dt * c.fps * a.rate;
        if (c.loop) { if (a.frame >= c.frames) a.frame %= c.frames; } else if (a.frame >= c.frames - 1) { a.frame = c.frames - 1.001; a.done = true; }
        if (a.fade < 1) { a.fade = Math.min(1, a.fade + dt / a.fadeS); const l = a.last; if (l) { l.frame += dt * l.clip.fps * l.rate; l.frame = l.clip.loop ? l.frame % l.clip.frames : Math.min(l.frame, l.clip.frames - 1.001); } if (a.fade >= 1) a.last = null; }
    }
    const turnTo = (a, hd, dt, most = 4) => { a.hd = wrap(a.hd + clamp(wrap(hd - a.hd), -most * dt, most * dt)); };
    // a step over the ground towards (x, z); true when there
    function go(a, x, z, v, dt) {
        const dx = x - a.x, dz = z - a.z, d = hypot(dx, dz);
        if (d < Math.max(0.4, v * dt)) return true;
        turnTo(a, Math.atan2(dx, dz), dt, 6);
        a.x += dx / d * v * dt; a.z += dz / d * v * dt; a.v = v;
        const h = floor(a.g, a.x, a.z); if (h !== null) a.y = h;
        return false;
    }
    // porpoising: out of the water over part of each bound, under it for the rest
    function bound(a, dt, speed, x, z) {
        const before = a.phase % 1; a.phase += dt * speed / 6.5; const u = a.phase % 1, sea = C.sea(x, z), UP = 0.5;
        const up = u < UP, y = up ? dsin(Math.PI * u / UP) * 1.7 - 0.5 : -0.5 - dsin(Math.PI * (u - UP) / (1 - UP)) * 0.8;
        const slope = up ? dcos(Math.PI * u / UP) * 1.7 * Math.PI / (UP * 6.5) : -dcos(Math.PI * (u - UP) / (1 - UP)) * 0.8 * Math.PI / ((1 - UP) * 6.5);
        a.x = x; a.z = z; a.y = sea + y; a.pitch = -Math.atan(slope); a.v = speed;
        if (before < UP && u >= UP) W.events.push({ kind: "in", x, y: sea, z, size: a.size });
        else if (u < before) W.events.push({ kind: "out", x, y: sea, z, size: a.size });
    }

    // ----- the fright -----
    function frighten(P, dt) {
        const S = spec.scare;
        let worst = null;
        if (P && P.speed > S.speed) for (const g of W.groups) {
            if (P.y - (g.floe || 4) > S.high) continue;
            // (where it is and where it will be in three seconds)
            for (const t of [0, 1.5, 3]) { const x = P.x + P.vx * t, z = P.z + P.vz * t, d = hypot((x - g.x) * S.near / (S.near + g.rx), (z - g.z) * S.near / (S.near + g.rz)); if (d < S.near && (!worst || d < worst.d)) worst = { d, g, x: P.x, z: P.z }; }
        }
        for (const g of W.groups) g.quiet = (g.quiet || 0) + dt;
        if (!worst) return;
        const g = worst.g, fresh = g.quiet > 4;
        g.quiet = 0;
        if (!fresh) return;
        W.alarm = { g, t: W.t };
        // where most of them will go in: for whoever else wants to know (the orcas)
        const e = nearest(g, g.x + 60, g.z - 40); W.lure = { x: e.x + e.sx * 45, z: e.z + e.sz * 45, t: W.t };
        let first = 1e9;
        for (const a of g.all) first = Math.min(first, a.near = hypot(a.x - worst.x, a.z - worst.z));
        for (const a of g.all) if (a.mode === "stand" || a.mode === "file" || a.mode === "home") {
            a.wake = W.t + (a.near - first) / S.wave + a.R() * 0.35;
            a.fright = true;
        }
    }

    function live(a, dt) {
        const g = a.g;
        if (a.mode === "line") {
            const L = a.line; a.u = (a.u + dt * 4.6 / a.len) % 2;
            const u = a.u < 1 ? a.u : 2 - a.u, way = a.u < 1 ? 1 : -1, dx = L.b[0] - L.a[0], dz = L.b[1] - L.a[1], side = a.off * way + 4 * way;
            a.hd = Math.atan2(dx * way, dz * way);
            bound(a, dt, 4.6, L.a[0] + dx * u + dz / a.len * side, L.a[1] + dz * u - dx / a.len * side);
            if (a.clip !== a.k.clip.swim) setClip(a, "swim");
            return;
        }
        if (a.fright && W.t >= a.wake) {
            a.fright = false;
            // (the heavy ones only rear up and stare)
            if (g.stay) { a.mode = "stare"; a.to = null; setClip(a, "flap", 0.6 + 0.4 * a.R()); }
            else if (a.id === "penguinchick") { a.mode = "bunch"; a.t = 0; }
            else { a.mode = "alarm"; a.t = 0.5 + a.R() * 0.8; a.edge = nearest(g, a.x, a.z, a.R); a.slide = a.R() < 0.7; a.side = (a.R() - 0.5) * 5; setClip(a, "flap", 0.8 + 0.5 * a.R()); }
        }
        a.v = 0;
        switch (a.mode) {
        case "stare":
            if (g.quiet > spec.scare.calm) { a.mode = "stand"; setClip(a, a.up ? "flap" : "idle", a.up ? 0.25 : 1); a.t = a.R() * 9; }
            break;
        case "stand": {
            a.t -= dt; a.pitch = 0;
            if (a.up) break;
            if (a.to) { setClip(a, "walk"); if (go(a, a.to.x, a.to.z, 0.55 * a.size, dt)) { a.to = null; a.t = 4 + a.R() * 22; setClip(a, "idle"); } break; }
            if (a.clip === a.k.clip.call && !a.done) break;
            if (a.clip !== a.k.clip.idle) setClip(a, "idle");
            if (a.t < 0) {
                const u = a.R(); a.t = 5 + a.R() * 20;
                if (u < 0.45) { const x = a.home.x + (a.R() - 0.5) * 5, z = a.home.z + (a.R() - 0.5) * 5; if (stands(g, x, z)) a.to = { x, z }; }
                else if (u < 0.58 && a.id !== "penguinchick") { a.done = false; setClip(a, "call"); a.t = a.k.clip.call.seconds; }
                else turnTo(a, a.hd + (a.R() - 0.5) * 2, 1, 2);
            }
            break;
        }
        case "file": {
            const v = a.slide ? 1.9 * a.size : 0.5 * a.size;
            a.u += a.dir * v * dt / a.path.len;
            if (a.u > 0.97) { a.u = 0.97; a.dir = -1; } else if (a.u < 0) { a.u = 0; a.dir = 1; }
            const x = a.x, z = a.z; along(a); a.v = v; a.pitch = 0;
            turnTo(a, Math.atan2(a.x - x, a.z - z), dt, 3);
            setClip(a, a.slide ? "toboggan" : "walk", a.slide ? 1 : v / (a.k.clip.walk.speed_mps * a.size));
            break;
        }
        case "bunch": {
            a.t += dt; const h = a.huddle;
            if (go(a, h.x + (a.home.x - h.x) * 0.45, h.z + (a.home.z - h.z) * 0.45, 0.8 * a.size, dt)) setClip(a, "flap", 0.6); else setClip(a, "walk", 1.6);
            if (g.quiet > spec.scare.calm) { a.mode = "stand"; a.to = { x: a.home.x, z: a.home.z }; }
            break;
        }
        case "alarm":
            a.t -= dt; if (a.t <= 0) a.mode = "flee";
            break;
        case "flee": {
            const e = a.edge, x = e.x + e.sz * a.side, z = e.z - e.sx * a.side, slide = a.slide, v = (slide ? 2.7 + a.lag : 1.5 + a.lag) * a.size;
            setClip(a, slide ? "toboggan" : "walk", slide ? 1.3 : v / (a.k.clip.walk.speed_mps * a.size) * 0.8);
            const there = go(a, x, z, v, dt), d = hypot(e.x - a.x, e.z - a.z);
            // (at the edge, or past the last of the ice)
            if (there || d < 2.2 + Math.abs(a.side) * 0.6 || floor(g, a.x + e.sx * 1.2, a.z + e.sz * 1.2) === null) {
                a.mode = "leap"; a.t = 0; a.foot = null; a.herd.state = "water"; a.y0 = a.y; a.x0 = a.x; a.z0 = a.z; a.hd = Math.atan2(e.sx, e.sz) + (a.R() - 0.5) * 0.5; a.reach = 4 + a.R() * 4;
                setClip(a, "swim");
            }
            break;
        }
        case "leap": {
            a.t += dt; const T = 0.75, u = Math.min(1, a.t / T), x = a.x0 + dsin(a.hd) * a.reach * u, z = a.z0 + dcos(a.hd) * a.reach * u, sea = C.sea(x, z), rise = 1.1;
            const y = a.y0 + (sea - 0.7 - a.y0) * u + rise * dsin(Math.PI * u);
            a.pitch = -Math.atan(((sea - 0.7 - a.y0) + rise * Math.PI * dcos(Math.PI * u)) / a.reach); a.x = x; a.z = z; a.y = y;
            if (u >= 1) { W.events.push({ kind: "splash", x, y: sea, z, size: a.size }); a.mode = "sea"; a.t = 0; a.phase = 0.6 + a.R() * 0.3; a.turnWay = a.R() < 0.5 ? 1 : -1; a.out = 14 + a.R() * 30; }
            break;
        }
        case "sea": {
            a.t += dt;
            const calm = g.quiet > spec.scare.calm, e = a.edge;
            // out from where it went in, then round and round off there
            const cx = e.x + e.sx * a.out, cz = e.z + e.sz * a.out, to = calm ? Math.atan2(e.x + e.sx * 3 - a.x, e.z + e.sz * 3 - a.z) : hypot(a.x - cx, a.z - cz) > 9 + a.lag * 8 ? Math.atan2(cx - a.x, cz - a.z) : a.hd + a.turnWay * 0.9;
            turnTo(a, to, dt, 2.2);
            bound(a, dt, 3.4 + a.lag * 1.6, a.x + dsin(a.hd) * (3.4 + a.lag * 1.6) * dt, a.z + dcos(a.hd) * (3.4 + a.lag * 1.6) * dt);
            if (calm && hypot(a.x - e.x - e.sx * 3, a.z - e.z - e.sz * 3) < 3.5) { a.mode = "hop"; a.t = 0; a.x0 = a.x; a.z0 = a.z; a.y0 = a.y; }
            break;
        }
        case "hop": {
            a.t += dt; const e = a.edge, u = Math.min(1, a.t / 0.7), top = floor(g, e.x, e.z) ?? 1;
            a.x = a.x0 + (e.x - a.x0) * u; a.z = a.z0 + (e.z - a.z0) * u; a.y = a.y0 + (top - a.y0) * u + 1.2 * dsin(Math.PI * u); a.pitch = -(1 - u) * 0.9; a.hd = Math.atan2(e.x - a.x0, e.z - a.z0);
            if (u >= 1) { a.mode = "home"; a.pitch = 0; a.herd.state = "ground"; a.foot = { gx: 0, gz: 0 }; setClip(a, "walk"); }
            break;
        }
        case "home": {
            const h = a.path ? { x: a.path.p.x, z: a.path.p.z } : a.home;
            setClip(a, "walk", 1.4);
            if (go(a, h.x, h.z, 0.7 * a.size, dt)) { if (a.path) { a.mode = "file"; a.u = 0; a.dir = 1; } else a.mode = "stand"; a.t = a.R() * 12; setClip(a, a.path ? "walk" : "idle"); }
            break;
        }
        }
    }

    W.perches = [];
    let turn = 0;
    W.step = (dt, P, eye) => {
        W.t += dt; W.events.length = 0; turn++;
        frighten(P, dt);
        // (those far from the eye live every fourth step, four steps at once: they are specks, and there are hundreds)
        for (let i = 0; i < W.agents.length; i++) {
            const a = W.agents[i], dx = eye ? a.x - eye.x : 0, dz = eye ? a.z - eye.z : 0;
            if (dx * dx + dz * dz > 32400 && (turn + i) % 4) { a.owed = (a.owed || 0) + dt; continue; }
            const d = dt + (a.owed || 0); a.owed = 0; live(a, d); play(a, d);
        }
        return W.events;
    };
    W.seen = p => { const out = new Set(); for (const a of W.agents) if (!out.has(a.id) && hypot(a.x - p.x, a.y - p.y, a.z - p.z) < spec.see) out.add(a.id); return out; };
    W.stands = stands; W.floor = floor;
    return W;
}

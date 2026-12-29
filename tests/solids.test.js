// The trees and the great animals are solid (src/flight/hit.js, src/solids.js, src/data/solids.js): tests/flight.test.js runs
// these with the rest; on their own, quicker:   node tests/solids.test.js [--gpu | --node | --only=models]     (--node: only what
// needs no browser; --only: models, trees, land or animals, only that part of what does)
const fs = require("fs");
const path = require("path");
const url = require("url");
const ROOT = path.join(__dirname, ".."), load = f => import(url.pathToFileURL(path.join(ROOT, "src", f)).href);
const H = 1 / 240, LEVEL = { x: 0, y: 0, z: 0, w: 1 };

async function pure(check) {
    const { makeHitter, craftShape, plantShape, animalShape } = await load("flight/hit.js"), D = await load("data/solids.js"), crafts = Object.keys(D.CRAFT);
    const tree = (name, x, z, s = 1, yaw = 0, y = 0) => ({ x, y, z, s, c: Math.cos(yaw), sn: Math.sin(yaw), kx: 0, kz: 0, k: plantShape(name) });
    const beast = (id, x, z) => animalShape(id).map(p => ({ ax: x + p[1], ay: p[2], az: z + p[3], bx: x + p[4], by: p[5], bz: z + p[6], r: p[7], who: id }));
    // straight on, to the north, from (x, y, 0) at v m/s for `far` metres
    const go = (id, near, { x = 0, y = 3, v = 45, far = 60, span = 1 }) => {
        const N = { plants: [], np: 0, parts: [], na: 0, ...near }; N.np = N.plants.length; N.na = N.parts.length;
        const h = makeHitter(craftShape(id, span), N), pos = { x, y, z: 0 }, vel = { x: 0, y: 0, z: -v }, w = { x: 0, y: 0, z: 0 }, o = { leaves: 0, touched: false, ok: true };
        for (let i = 0; i < far / v / H && o.ok; i++) { const a = [pos.x, pos.y, pos.z]; pos.x += vel.x * H; pos.y += vel.y * H; pos.z += vel.z * H; o.ok = h.step(H, ...a, pos, vel, LEVEL, w, i * H); o.leaves = Math.max(o.leaves, h.leaves); o.touched = o.touched || !!h.touched; }
        return Object.assign(o, { pos, vel, w, what: h.what });
    };
    {
        const bad = []; let n = 0;
        for (const id of crafts) for (const v of [25, 60, 150]) {
            const half = Math.max(...D.CRAFT[id].map(p => Math.max(Math.abs(p[0]), Math.abs(p[3])))) - 0.1;
            // the thinnest trunk there is, met by every part of the span: never slipped between nose and wing tip, nor jumped over in a step
            const K = D.PLANTS.palm_a; for (let x = -half; x <= half; x += 0.13) { n++; const r = go(id, { plants: [tree("palm_a", x - K.x[4] * 0.7, -30, 0.7)] }, { v, far: 50 }); if (r.ok || Math.abs(r.pos.z + 30) > 12) bad.push(`${id} at ${v} m/s, ${x.toFixed(2)} m off: ${r.ok ? "through it" : r.pos.z}`); }
        }
        check("no aircraft passes through the thinnest trunk, whatever part of it meets it and however fast", !bad.length, bad.length ? `${bad.length} of ${n}: ${bad.slice(0, 5).join("; ")}` : `${n} passes by ${crafts.length} aircraft at 25, 60 and 150 m/s`);
    }
    {
        const bad = [], said = [];
        for (const id of crafts) {
            const half = Math.max(...D.CRAFT[id].map(p => Math.max(Math.abs(p[0]), Math.abs(p[3])) + p[6]));
            for (const side of [1, -1]) { const r = go(id, { plants: [tree("palm_c", side * (half + 1.5), -30)] }, {}); if (!r.ok || r.touched || r.leaves || r.vel.z !== -45 || r.pos.x !== 0 || r.w.x) bad.push(`${id}: touched in passing`); }
            // the outer leaves of an oak: slowed and shaken a little, no more
            const K = D.PLANTS.tree_oak, k = 7, r = go(id, { plants: [tree("tree_oak", -(K.cx[k] + K.leaf[k] * 0.75 + half - 0.2), -30)] }, { y: K.top * k / 12 - D.CRAFT[id].reduce((b, p) => Math.min(p[0], p[3]) < b[0] ? [Math.min(p[0], p[3]), p[0] < p[3] ? p[1] : p[4]] : b, [0, 0])[1] });
            const lost = 45 - Math.hypot(r.vel.x, r.vel.y, r.vel.z); said.push(`${id} ${lost.toFixed(1)}`); if (!r.ok || r.touched || !(r.leaves > 0.2) || !(lost > 0.02 && lost < 8)) bad.push(`${id} in the leaves: ${JSON.stringify({ ok: r.ok, touched: r.touched, leaves: r.leaves, lost })}`);
        }
        check("a trunk passed with room is not felt, and the outer leaves only brush the wing", !bad.length, bad.length ? bad.join("; ") : `m/s lost in an oak's leaves: ${said.join(", ")}`);
    }
    {
        const bad = [];
        for (const id of crafts) for (const x of [0, 2.5]) { const r = go(id, { plants: [tree("tree_pine", x, -16)] }, { y: 1.4, v: 2.5, far: 30 }); if (!r.ok || !r.touched || r.pos.z < -17 || Math.hypot(r.vel.x, r.vel.z) > 2.5) bad.push(`${id}, ${x} m off its nose: ${r.ok ? "" : "crashed "}${r.touched ? "" : "not touched "}${r.pos.z.toFixed(1)}`); }
        check("met at a walking pace a trunk stops the aircraft and does it no harm", !bad.length, bad.length ? bad.join("; ") : `${crafts.length} aircraft`);
    }
    {
        const bad = []; let n = 0;
        for (const beastId of Object.keys(D.ANIMALS)) {
            const P = beast(beastId, 0, -30), top = Math.max(...P.map(p => Math.max(p.ay, p.by) + p.r)), body = P.reduce((a, b) => b.r > a.r ? b : a), y = (body.ay + body.by) / 2;
            for (const id of crafts) {
                n++; const into = go(id, { parts: P }, { y, v: 60 }), over = go(id, { parts: P }, { y: top + 4, v: 60 }), still = go(id, { parts: P }, { y, v: 0.0001, far: 0.0001 });
                if (into.ok || into.what !== beastId) bad.push(`${id} through a ${beastId}`); if (!over.ok || over.touched) bad.push(`${id} over a ${beastId}: hit`); if (!still.ok) bad.push(`${id} standing by a ${beastId}`);
            }
        }
        check("a great animal flown into ends the flight, and flown over it does not", !bad.length, bad.length ? bad.slice(0, 6).join("; ") : `${n} pairs`);
    }
    // every way in and out of the authored islands' strips, with the biggest aircraft: nothing solid in it
    {
        const E = await load("world/epic.js"), G = await load("world/epicgen.js"), { PLANT_NAMES } = await load("world/scatter.js"), bad = []; let strips = 0, trees = 0;
        for (const { D: I, C } of E.epicIsles) for (const rw of C.strips || []) {
            strips++; const X = rw.x - (C.X || 0), Z = rw.z - (C.Z || 0), L = rw.len / 2 + 250, box = [Math.min(X - rw.dx * L, X + rw.dx * L) - 30, Math.min(Z - rw.dz * L, Z + rw.dz * L) - 30, Math.max(X - rw.dx * L, X + rw.dx * L) + 30, Math.max(Z - rw.dz * L, Z + rw.dz * L) + 30], plants = [];
            for (let z0 = Math.floor(box[1] / 256) * 256; z0 < box[3]; z0 += 256) for (let x0 = Math.floor(box[0] / 256) * 256; x0 < box[2]; x0 += 256) { const w = G.buildWoods(I.key, x0, z0, 256, false); for (let i = 0; i < w.n; i++) { const k = plantShape(PLANT_NAMES[w.kind[i]]); if (k) plants.push({ x: w.x[i], y: w.y[i], z: w.z[i], s: w.s[i], c: Math.cos(w.yaw[i]), sn: Math.sin(w.yaw[i]), kx: -w.lz[i], kz: w.lx[i], k }); } }
            trees += plants.length;
            if (rw.unmarked) continue;
            for (const sense of [1, -1]) {
                if (rw.oneWay && sense === rw.oneWay) continue;
                const dx = rw.dx * sense, dz = rw.dz * sense, a = Math.atan2(-dx, -dz), q = { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, N = { plants: [], np: 0, parts: [], na: 0 }, h = makeHitter(craftShape("haul"), N);
                for (let s = -rw.len / 2; s < L; s += 0.5) {
                    // along the runway, then away from its end at 4 degrees
                    const at = t => ({ x: X + dx * t, y: rw.elev + (rw.slope || 0) * Math.max(-rw.len / 2, Math.min(rw.len / 2, t * sense)) + 2.3 + Math.max(0, t - rw.len / 2) * 0.07, z: Z + dz * t }), p = at(s), o = at(s - 0.5);
                    N.plants = plants.filter(P => (P.x - p.x) ** 2 + (P.z - p.z) ** 2 < 3600); N.np = N.plants.length; if (!h.step(H, o.x, o.y, o.z, p, { x: dx * 40, y: 0, z: dz * 40 }, q, { x: 0, y: 0, z: 0 }, 0) || h.touched) { bad.push(`${I.key} ${rw.key} (${rw.len} m, one-way ${rw.oneWay || 0}, sense ${sense}): a ${(h.what || h.touched).k.name} ${s.toFixed(0)} m along`); break; }
                }
            }
        }
        check("no tree stands in the way of a take-off or a landing on the authored islands", !bad.length && strips > 8, bad.length ? bad.slice(0, 6).join("; ") : `${strips} strips, both ways, the widest aircraft; ${trees} trees round them`);
    }
}

// only: "models", "trees", "land" or "animals", one of the four parts on a page of its own (they lean on nothing of each other)
async function inGame(browser, at, check, openGame, only = null) {
    const runs = part => !only || only === part;
    const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: "block" }), p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
    await p.addInitScript(() => { window.__skyMode = "full"; window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
    const why = await openGame(p, at);
    if (!why) await p.evaluate(async () => {
        const s = window.__sky, st = s.st, C = st.pos.constructor, Q = st.q.constructor; await s.ready; let now = performance.now(); const nap = ms => new Promise(ok => setTimeout(ok, ms));
        window.SO = {
            frames(n, hz = 60) { for (let i = 0; i < n; i++) window.__raf(now += 1000 / hz); },
            // the view at (x, y, z), nobody flying, until `ok` or 4 minutes (a computer with no graphics card)
            async wait(x, y, z, ok) { s.freeCam = { pos: new C(x, y, z), at: new C(x + 30, y - 5, z), fov: 60 }; for (const t0 = performance.now(); performance.now() - t0 < 240000;) { st.pos.set(x, y + 900, z); st.vel.set(0, 0, 0); st.w.set(0, 0, 0); s.state = "pinned"; this.frames(1); if (ok()) return true; await nap(25); } return false; },
            // flown straight and level to the north from (x, y, z), what became of it
            fly(x, y, z, v, secs, hz = 60, F = null) {
                s.freeCam = null; if (!F) s.respawn(); s.setWeather("calm"); s.setWind(0, 0); st.pos.set(x, y, z); st.q.set(0, 0, 0, 1); st.vel.set(0, 0, -v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = 0.6; st.ias = v; st.t = 0; s.state = "fly";
                for (let i = 0; i < secs * hz && s.state === "fly"; i++) s.tick(1 / hz);
                return { state: s.state, why: s.state === "crashed" ? document.getElementById("crashWhy").textContent : "", x: st.pos.x, y: st.pos.y, z: st.pos.z };
            },
        };
        s.setCam("chase", true); window.SO.frames(2);
    });
    // the shapes lie on the models as they are drawn (x mirrored, or a model made anew, would show here)
    if (runs("models")) {
    const m = why ? null : await p.evaluate(async () => {
        const K = await import("/src/world/envkit.js"), D = await import("/src/data/solids.js"), out = []; await Promise.all(Object.keys(D.PLANTS).map(n => K.wantKit(n)));
        for (const [name, P] of Object.entries(D.PLANTS)) {
            const kit = K.kit(name); if (!kit) { out.push([name, null]); continue; } const cuts = [];
            for (const [mk, g] of kit.lods[0]) { if (kit.mats.get(mk).alphaTest > 0) continue; const A = g.attributes.position, I = g.index; for (let i = 0; i < I.count; i += 3) for (let e = 0; e < 3; e++) { const a = I.getX(i + e), b = I.getX(i + (e + 1) % 3); for (let k = 1; k < 5; k++) { const y = P.top * k / 12, ya = A.getY(a), yb = A.getY(b); if ((ya - y) * (yb - y) < 0) { const f = (y - ya) / (yb - ya); cuts.push([k, A.getX(a) + (A.getX(b) - A.getX(a)) * f, A.getZ(a) + (A.getZ(b) - A.getZ(a)) * f]); } } } }
            // how far (m) the nearest of the wood is from where the trunk's skin should be, looked for in 12 directions
            const off = (sx, to) => { let t = 0, n = 0; for (let k = 1; k <= to; k++) { const c = cuts.filter(q => q[0] === k); if (!c.length || !P.trunk[k]) continue; for (let i = 0; i < 12; i++) { const x = sx * P.x[k] + Math.cos(i / 1.91) * P.trunk[k], z = P.z[k] + Math.sin(i / 1.91) * P.trunk[k]; t += Math.min(...c.map(q => Math.hypot(q[1] - x, q[2] - z))); n++; } } return n ? t / n : null; };
            const leans = Math.hypot(P.x[4] - P.x[1], P.z[4] - P.z[1]) > 0.3 && Math.abs(P.x[4]) > 0.3; out.push([name, off(1, 1), leans ? off(1, 4) : null, leans ? off(-1, 4) : null, Math.max(...P.trunk)]);
        }
        return out;
    });
    const wrong = m && m.filter(q => q[1] === null || (q[1] > 0.1 + 0.3 * q[4] && q[0] !== "tree_stilt"))   // (that one stands on a ring of roots, not on a trunk)
        , lean = m && m.filter(q => q[2] !== null), sum = i => lean.reduce((a, q) => a + q[i], 0) / lean.length;
    check("the trees' solid shapes lie on the trees as drawn", m && !wrong.length && m.length > 30 && lean.length > 5 && sum(2) < 0.5 * sum(3), why || `${m.length} kinds, at the foot ${(100 * m.reduce((a, q) => a + q[1], 0) / m.length).toFixed(1)} cm off on average; the ${lean.length} that lean ${(100 * sum(2)).toFixed(1)} cm higher up (mirrored they would be ${(100 * sum(3)).toFixed(1)})${wrong.length ? "; " + wrong.map(q => `${q[0]} ${q[1] === null ? "not there" : `${(q[1] * 100).toFixed(0)} cm off, trunk ${q[4]} m`}`).join("; ") : ""}`);
    }
    // into a real tree of Home Key, the same at any frame rate; and over it
    if (runs("trees")) {
    const t = why ? null : await p.evaluate(async () => {
        const s = __sky, F = await import("/src/world/flora.js"); await SO.wait(s.island(0).x, 60, s.island(0).z, () => F.FL.on && [...F.FL.islands].some(i => i === s.island(0) || i.flora)); const { PLANTS } = await import("/src/data/solids.js"), all = []; F.floraNear(s.island(0).x, s.island(0).z, 600, (n, x, y, z, k) => all.push({ n, x, y, z, s: k }));
        const T = all.filter(q => PLANTS[q.n]); let far = null;
        // one with nothing before it to the south, over level ground
        for (const q of T) { const top = PLANTS[q.n].top * q.s; if (top < 9 || T.some(o => o !== q && Math.abs(o.x - q.x) < 14 && o.z > q.z - 5 && o.z < q.z + 70)) continue; let ok = true; for (let d = 5; d < 60; d += 5) if (s.groundAt(q.x, q.z + d) > q.y + 1.5) ok = false; if (ok) { far = q; break; } }
        if (!far) return { none: T.length }; const top = PLANTS[far.n].top * far.s, y = far.y + top * 0.4;
        return { tree: far.n, top, z: far.z, trees: T.length, into: [60, 30, 144].map(hz => SO.fly(far.x, y, far.z + 45, 42, 1.6, hz)), over: SO.fly(far.x, far.y + top + 8, far.z + 45, 42, 1.6) };
    });
    check("flown into, a tree on Home Key ends the flight, at the same place at 30, 60 and 144 fps", t && t.into && t.into.every(r => r.state === "crashed" && /^Flew into a (tree|palm)/.test(r.why) && Math.hypot(r.x - t.into[0].x, r.y - t.into[0].y, r.z - t.into[0].z) < 1e-3 && Math.abs(r.z - t.z) < 14) && t.over.state === "fly", why || JSON.stringify(t));
    }
    // the generated land's trees, in a frame of its own far from home: a list of their own (world/biomeflora.js)
    if (runs("land")) {
    const g = why ? null : await p.evaluate(async () => {
        const s = __sky, W = s.world, st = s.st, b = W.findBiome("boreal"), u = W.along(b.km, b.deg), F = W.localFrame(u); s.respawn(); s.setWeather("calm"); s.setWind(0, 0); W.setFrame(F); const o = F.fromUnit(u), y = Math.max(0, W.streamedAt(u)), B = await import("/src/world/biomeflora.js"), { PLANTS } = await import("/src/data/solids.js");
        const all = [], look = () => { all.length = 0; B.biomeFloraNear(o.x, o.z, 500, (n, x, h, z, k) => { if (PLANTS[n]) all.push({ n, x, y: h, z, s: k }); }); return all.length > 30; }, came = await SO.wait(o.x, y + 60, o.z, look); if (!came) return { came, flora: W.flora.state };
        let q = null; for (const t of all) { const top = PLANTS[t.n].top * t.s; if (top < 9 || all.some(e => e !== t && Math.abs(e.x - t.x) < 13 && e.z > t.z - 5 && e.z < t.z + 48)) continue; let ok = true; for (let d = 4; d < 44; d += 4) if (s.groundAt(t.x, t.z + d) > t.y + top * 0.4 - 3) ok = false; if (ok) { q = t; break; } }
        if (!q) return { came, none: all.length }; const top = PLANTS[q.n].top * q.s, no = W.frameNo, out = { tree: q.n, trees: all.length, z: q.z, home: W.home() };
        out.into = SO.fly(q.x, q.y + top * 0.4, q.z + 40, 42, 1.4, 60, F); out.over = SO.fly(q.x, q.y + top + 25, q.z + 40, 42, 1.4, 60, F); W.setFrame(W.localFrame(u)); s.solids.near(5 / 240); out.stale = s.solids.NEAR.np; out.frames = W.frameNo - no; s.respawn(); return out;
    });
    check("flown into, a tree on the generated land ends the flight, and none is met where the last frame had one", g && g.into && !g.home && g.into.state === "crashed" && /^Flew into a tree/.test(g.into.why) && Math.abs(g.into.z - g.z) < 14 && g.over.state === "fly" && g.stale === 0, why || JSON.stringify(g));
    }
    // The Blank's animals: the shapes on the animals as drawn, one flown into, and one the aircraft stands beside
    if (runs("animals")) {
    const b = why ? null : await p.evaluate(async () => {
        const s = __sky, E = s.epic.epicIsle("blank"), V = () => s.epic.EL.views.get("blank"), L = () => V() && V().creatures;
        const ready = await SO.wait(E.X + 1050, 200, E.Z + 400, () => L() && L().state === "on" && [...L().kinds.values()].every(k => k.kit)); if (!ready) return { state: L() && L().state };
        const { ANIMALS } = await import("/src/data/solids.js"), out = { fit: {} };
        for (const [id, S] of Object.entries(ANIMALS)) {
            const k = L().kinds.get(id), a = L().W.agents.find(q => q.id === id); if (!k || !k.kit || !a) continue; const G = k.kit.lods[1] || k.kit.lods[2], P = G.position, B = G.aBone, pa = [0, 0, 0], pb = [0, 0, 0], pv = [0, 0, 0]; let near = 0, n = 0, in0 = 0;
            for (const q of S) { s.solids.pointOf(V(), a, k.kit, q[0], q[1], q[2], q[3], q[8], pa); s.solids.pointOf(V(), a, k.kit, q[0], q[4], q[5], q[6], q[8], pb); const e = pb.map((v, i) => v - pa[i]), l = e.reduce((t, v) => t + v * v, 0) || 1;
                for (let i = 0; i < P.count; i += 3) { if (Math.round(B.getX(i)) !== q[0]) continue; s.solids.pointOf(V(), a, k.kit, q[0], P.getX(i), P.getY(i), P.getZ(i), q[8], pv); const u = Math.max(0, Math.min(1, pv.reduce((t, v, j) => t + (v - pa[j]) * e[j], 0) / l)), d = Math.hypot(...pv.map((v, j) => v - pa[j] - e[j] * u)); n++; near += d / (q[7] * a.size); if (d < q[7] * a.size * 0.6) in0++; } }
            out.fit[id] = [+(near / n).toFixed(2), +(in0 / n).toFixed(2)];
        }
        // the longneck farthest from the rest: the aircraft comes at the thick of it from the south
        const W = L().W, a = W.agents.filter(q => q.id === "sauropod" && !q.gone).sort((p, q) => Math.min(...W.agents.filter(o => o !== q).map(o => Math.hypot(o.x - q.x, o.z - q.z))) - Math.min(...W.agents.filter(o => o !== p).map(o => Math.hypot(o.x - p.x, o.z - p.z))))[0], x = E.X + a.x, z = E.Z + a.z;
        await SO.wait(x, a.y + 60, z, () => true); s.solids.NEAR.on = false; out.before = SO.fly(x, a.y + 5, z + 25, 42, 0.9); s.solids.NEAR.on = true; out.into = SO.fly(x, a.y + 5, z + 25, 42, 0.9); out.over = SO.fly(x, a.y + 24, z + 25, 42, 0.9); out.z = z;
        // what it costs, low over the forest
        const N = s.solids.NEAR, G = []; let most = 0; for (let i = 0; i < 280; i++) G[i] = s.groundAt(x + (i % 40) * 8 - 160, z + (i % 7) * 40 - 120) + 8; s.respawn(); s.st.vel.set(0, 0, -60); const t0 = performance.now(); for (let i = 0; i < 2000; i++) { const px = x + (i % 40) * 8 - 160, pz = z + (i % 7) * 40 - 120; s.st.pos.set(px, G[i % 280] ??= s.groundAt(px, pz) + 8, pz); s.solids.near(5 / 240); most = Math.max(most, N.np + N.na); } out.ms = +((performance.now() - t0) / 2000).toFixed(4); out.most = most; s.respawn(); return out;
    });
    const fits = b && b.fit && Object.entries(b.fit);
    check("the animals' solid shapes lie on the animals as drawn", fits && fits.length >= 5 && fits.every(([, f]) => f[0] > 0.8 && f[0] < 1.7), why || JSON.stringify(b && (b.fit || b)));
    check("flown into, a longneck ends the flight; flown over, it does not", b && b.into && b.before.state === "fly" && b.into.state === "crashed" && b.into.why === "Flew into a longneck" && b.over.state === "fly", why || JSON.stringify(b && { into: b.into, before: b.before, over: b.over, z: b.z }));
    check("finding what is solid near the aircraft takes well under a millisecond", b && b.ms < 0.5 && b.most > 20, why || `${b && b.ms} ms a frame, ${b && b.most} things near at most`);
    }
    check("no page errors with the trees and animals solid", !errs.length, errs.join(" | ") || "none");
    await ctx.close();
}
async function solidsTest(browser, at, check, openGame) { await pure(check); await inGame(browser, at, check, openGame); }
module.exports = { solidsTest };

if (require.main === module) (async () => {
    const res = [], check = (n, ok, d) => { res.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}: ${d}`); }, done = () => { const bad = res.filter(r => !r).length; console.log(bad ? `${bad} of ${res.length} failed` : `all ${res.length} passed`); process.exit(bad ? 1 : 0); };
    if (process.argv.includes("--node")) { await pure(check); return done(); }
    const http = require("http"), TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".webp": "image/webp", ".glb": "model/gltf-binary" };
    const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    await new Promise(ok => srv.listen(0, ok));
    const { browser } = await require("./browser.js").gpuBrowser();
    const openGame = async (p, u) => { await p.route(/^https:\/\/fonts\./, r => r.abort()); await p.goto(u, { waitUntil: "commit" }); const broke = new Promise(ok => p.once("pageerror", e => ok(`the page broke: ${e.message}`))); return Promise.race([broke, p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 60000, polling: 250 }).then(() => "", e => e.message.split("\n")[0])]); };
    const only = (process.argv.find(a => a.startsWith("--only=")) || "").slice(7) || null;
    try { if (!only) await pure(check); await inGame(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame, only); } catch (e) { check("the tests ran", false, e.stack); }
    await browser.close(); srv.close(); done();
})();

// Wheeled aeroplanes in shallow water (src/flight/ditch.js, src/world/shelf.js, src/data/shallows.js): tests/flight.test.js runs
// these with the rest; on their own, quicker:   node tests/shallows.test.js [--gpu] [--try] [--only=shelf|flight|game|picture]
// (--try: print how the landings come out, checking nothing)
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const { holdFrames, drawWhenFree } = require("./frames.js");

// runs in the page: water of one depth all round Home Key, and a landing on it
function driver() {
    const s = __sky, st = s.st;
    let D, kept;
    window.SW = {
        async open() { D = await import("/src/data/shallows.js"); this.S = await import("/src/world/shelf.js"); kept = JSON.parse(JSON.stringify(D.SHELF)); s.auto.on = false; s.autoReset(); this.beach(); },
        // a flat bottom `d` m under the water off the beach (null: the game's own shelf)
        pool(d) { Object.assign(D.SHELF, JSON.parse(JSON.stringify(kept))); if (d != null) Object.assign(D.SHELF, { end: d, inside: d, drop: 0, far: 3000, wide: [kept.wide[0], 3000] }); },
        // a bearing off Home Key with a beach a long way both sides of it, and the shore's distance there
        beach() {
            if (this.at) return this.at;
            const is = s.island(0), g = this.S.ringsOf(is)[0]; this.S.measureRings([is], is.x, is.z, 1e9);
            let best = 0, score = -1;
            for (let i = 0; i < g.W.length; i++) { let m = 1e9; for (let k = -8; k <= 8; k++) m = Math.min(m, g.W[(i + k + g.W.length) % g.W.length]); if (m > score) { score = m; best = i; } }
            const a = best / g.W.length * Math.PI * 2;
            return this.at = { a, R: g.shore[best], W: g.W[best], x: is.x, z: is.z };
        },
        // put the aircraft `out` m off the shore, its wheels `high` m over the water, flying in at kt knots
        start({ plane = "runner", rel = 0, kt = 45, pitch = 7, sink = 0.6, thr = 0.3, flaps = 2, out = 140, high = 0.15, floats = false }) {
            s.save.plane = plane; s.save.up.floats = floats ? 1 : 0; s.spec(); s.refreshLand(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0);   // (the full game builds its islands when asked)
            // (rel: the speed as a share of this aircraft's own stall with these flaps)
            if (rel) kt = rel * Math.sqrt((s.AC[plane].mass) * 9.81 / (0.6125 * s.SP.S * (1.6 + s.SP.flap * flaps))) * 1.944;
            const B = this.beach(), ux = Math.cos(B.a), uz = Math.sin(B.a), v = kt / 1.944, r = B.R + out, low = -Math.min(...[0, 1, 2].map(i => s.wheelAt(i)?.y ?? 0));
            st.pos.set(B.x + ux * r, low + high, B.z + uz * r);
            const yaw = Math.atan2(ux, uz), q = st.q.constructor, x = { x: 1, y: 0, z: 0 }, y = { x: 0, y: 1, z: 0 };
            st.q.setFromAxisAngle(y, yaw).multiply(new q().setFromAxisAngle(x, pitch * Math.PI / 180));
            st.vel.set(-ux * v, -sink, -uz * v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.t = 0; st.impact = 0;
            st.flaps = st.flapPos = flaps; st.thr = st.rpm = thr; st.gear = st.gearTo = 1;
            for (const k in s.keys) delete s.keys[k];
            s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0;
        },
        // hold the wheels `under` m below the surface at speed for `secs`, with the stick
        skim({ under, kt = 60, secs = 1.5, d = 1.5, thr = 0.75, plane = "runner", hz = 60, most = 1 }) {
            this.pool(d); this.start({ plane, kt, thr, flaps: 1, pitch: 3, sink: 0, high: -under });
            const want = st.pos.y, v0 = st.vel.length(); let t = 0, wet = 0, deep = 0;
            for (; t < secs - 1e-9 && s.state === "fly"; t += 1 / hz) { s.stick.y = Math.max(-most, Math.min(1, (want - st.pos.y) * 6 - st.vel.y * 1.5)); s.tick(1 / hz); this.n = (this.n || 0) + 1; this.dr = (this.dr || 0) + (s.WHEELS[0].drag || 0) + (s.WHEELS[1].drag || 0); this.h = (this.h || 0) + st.wade; if (st.wade > 0) wet += 1 / hz; deep = Math.max(deep, st.wade); }
            const r = { drag: +(this.dr / this.n).toFixed(0), meanH: +(this.h / this.n).toFixed(3), state: s.state, why: s.state === "crashed" ? document.getElementById("crashWhy").textContent : null, t: +t.toFixed(2), lost: +(v0 - st.vel.length()).toFixed(2), wet: +wet.toFixed(2), deep: +deep.toFixed(2), y: +(st.pos.y - want).toFixed(2), down: st.dug };
            this.pool(null); this.n = this.dr = this.h = 0; return r;
        },
        // fly it: hold `stick` back until the wheels touch, then `after` (and power `thr` until slower than 9 m/s)
        land(o = {}) {
            const { water = null, profile = null, d = null, stick = 0.2, after = 1, hz = 60, secs = 25, thr = 0.3, power = thr, trace = false } = o;
            this.pool(d); const was = s.save.profile; if (profile) s.save.profile = profile; if (water) { const W = D.WATER, K = JSON.parse(JSON.stringify(W)); this.wk = K; Object.assign(W, { fold: water.fold ?? K.fold, hold: water.hold ?? K.hold, impact: water.impact ?? K.impact, noseDrag: water.noseDrag ?? K.noseDrag }); W.tyre.cd = water.cd ?? K.tyre.cd; } this.start(o);
            const dt = 1 / hz, from = st.pos.clone(), log = [], P = st.pos.constructor;
            let t = 0, touched = null, grabbed = null, down = 0, deep = 0, over = null, still = 0, maxUp = 0, last = st.vel.length(), worst = 0;
            s.ctl.e = stick;
            // (counted in frames: the same time flown at any rate)
            for (let n = Math.round(secs * hz), i = 0; i < n && s.state === "fly"; i++, t = i * dt) {
                if (touched === null && (st.wheels > 0 || st.wade > 0)) touched = t;
                s.stick.y = touched === null ? stick : after; st.thr = touched === null ? thr : o.held || st.vel.length() > 9 ? power : 0;
                s.tick(dt);
                const f = new P(0, 0, -1).applyQuaternion(st.q), V = st.vel.length();
                down = Math.min(down, Math.asin(Math.max(-1, Math.min(1, f.y))) * 180 / Math.PI); deep = Math.max(deep, st.wade); maxUp = Math.max(maxUp, st.vel.y);
                worst = Math.max(worst, Math.abs(V - last) / dt); last = V;
                if (grabbed === null && st.wade > 0.03) grabbed = t;
                if (trace && Math.floor(t * 10) !== Math.floor((t - dt) * 10) && touched !== null) log.push(`${t.toFixed(2)} v${V.toFixed(1)} y${st.pos.y.toFixed(2)} p${(Math.asin(f.y) * 180 / Math.PI).toFixed(0)} wade${st.wade.toFixed(2)} w${st.wheels} d${st.dug?1:0} c${s.WHEELS.slice(0,3).map(w=>Math.round((w.drag||0)/100)/10+":"+w.comp.toFixed(2)).join(",")}`);
                if (V < 0.6 && touched !== null && !o.on) { still += dt; if (still > 0.5) break; } else still = 0;
            }
            const B = this.beach(), why = s.state === "crashed" ? document.getElementById("crashWhy").textContent : null;
            const r = { state: s.state, why, t: +t.toFixed(3), v: +st.vel.length().toFixed(2), rolled: +Math.hypot(st.pos.x - from.x, st.pos.z - from.z).toFixed(2), out: +(Math.hypot(st.pos.x - B.x, st.pos.z - B.z) - B.R).toFixed(1),
                down: +down.toFixed(1), deep: +deep.toFixed(2), upw: +maxUp.toFixed(2), after: grabbed === null ? null : +(t - grabbed).toFixed(2), x: st.pos.x, y: +st.pos.y.toFixed(3), z: st.pos.z, standing: document.getElementById("msg")?.textContent || "", engine: !!st.engineOut, g: +(worst / 9.81).toFixed(1) };
            if (trace) r.log = log;
            s.save.profile = was;
            if (water) Object.assign(D.WATER, this.wk);
            this.pool(null);
            return r;
        },
    };
}

async function inPage(browser, at, check, openGame, only, trial) {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } }), p = await ctx.newPage(), errs = [];
    await p.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
    p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/ERR_FAILED|fonts/.test(m.text())) errs.push(m.text()); });
    const broke = await openGame(p, at);
    if (broke) { check("the game opens for the shallow water checks", false, broke); await ctx.close(); return; }
    await p.evaluate(() => window.__sky.ready);
    await p.evaluate(driver); await p.evaluate(() => SW.open());
    if (trial) await trial(p);
    else {
        const runs = k => !only || only === k;
        if (runs("flight")) await flightChecks(p, check);
        if (runs("game")) await gameChecks(p, check);
        // (each tier on a page of its own, started on it: switching tiers throws away pictures still being drawn)
        if (runs("picture")) for (const gfx of ["high", "low"]) {
            const q = await ctx.newPage(); await q.addInitScript(holdFrames); await q.addInitScript(g => { window.__skyGfx = g; localStorage.setItem("skyrunner-v2", JSON.stringify({ version: 13, slot: 0, gfx: g })); }, gfx);
            q.on("pageerror", e => errs.push(e.message)); q.on("console", m => { if (m.type() === "error" && !/ERR_FAILED|fonts/.test(m.text())) errs.push(m.text()); });
            const no = await openGame(q, at);
            if (no) check("the game opens for the shallow water's picture", false, no);
            else { await q.evaluate(() => window.__sky.ready);
                // (every shader waited for, as tests/shots.js does, so that nothing is missing from a picture)
                await q.evaluate(async () => { (await import(new URL("src/render/engine.js", location.href).href)).PIPES.on = false; }); await q.evaluate(driver); await q.evaluate(() => SW.open()); await q.evaluate(drawWhenFree); await q.addStyleTag({ content: "#hud, #msg { display: none !important; }" }); await pictureChecks(q, check, gfx); }
            await q.close();
        }
    }
    check("no page errors in shallow water", !errs.length, errs.slice(0, 5).join(" | ") || "none");
    await ctx.close();
}
// the rule itself (no browser needed): the same numbers the wheels and the picture read
async function pure(check) {
    const url = require("url"), load = f => import(url.pathToFileURL(path.join(ROOT, "src", f)).href);
    const I = await load("world/islands.js"), S = await load("world/shelf.js"), { SHELF } = await load("data/shallows.js");
    const isles = []; for (let n = 0; n < 8; n++) { const is = I.island(n); isles.push(is, ...is.islets, I.island(I.EASY + n)); }
    const rings = S.measureRings(isles, 0, 0, 1e9), bad = []; let beaches = 0, cliffs = 0;
    for (const g of rings.filter(q => q.out > 0)) for (let i = 0; i < SHELF.bearings; i += 7) {
        if (!(g.shore[i] > 0)) continue;
        const a = i / SHELF.bearings * Math.PI * 2, at = d => S.shelfDepth([g.is], g.cx + Math.cos(a) * (g.shore[i] + d), g.cz + Math.sin(a) * (g.shore[i] + d));
        if (!(at(0) < 0.2)) bad.push(`${g.id} ${i}: ${at(0).toFixed(2)} m at the shore`);
        if (g.W[i] > 30) { beaches++; if (!(at(12) < 0.8)) bad.push(`${g.id} ${i}: ${at(12).toFixed(2)} m, 12 m off a beach`); }
        if (g.W[i] < 8) { cliffs++; if (!(at(8) > 0.3)) bad.push(`${g.id} ${i}: ${at(8).toFixed(2)} m, 8 m off a cliff`); }
    }
    check("the wading shelf deepens evenly from the beach, deeper than a wheel stands in before it ends, and only a step under cliffs", !bad.length && beaches > 100, bad.slice(0, 5).join("; ") || `${rings.length} shores, ${beaches} beach bearings, ${cliffs} under cliffs`);
    // no wall anywhere in the bed: round four islands and an atoll, out to sea and inland of the shore alike, never more
    // than half a metre in a metre (unless the ground itself falls so steeply)
    let atoll = 4; while (!I.island(atoll).lagoon) atoll++;
    const walls = []; let n = 0, worst = 0;
    for (const k of [0, 1, 2, 3, atoll]) {
        const is = I.island(k), near = [is, ...is.islets, I.island(I.EASY + k)], ground = (x, z) => near.reduce((h, i) => Math.max(h, I.landH(i, x, z)), -25), bed = (x, z) => S.shelfBottom(near, x, z, ground(x, z)), L = is.R * 1.4 + 150;
        for (let x = is.x - L; x <= is.x + L; x += 7) for (let z = is.z - L; z <= is.z + L; z += 7) {
            const a = bed(x, z), g = ground(x, z);
            for (const [u, v] of [[1, 0], [0, 1]]) { const d = Math.abs(a - bed(x + u, z + v)); if (d > 0.5 && d > Math.abs(g - ground(x + u, z + v)) + 0.02) walls.push(`${is.id} ${x.toFixed(0)},${z.toFixed(0)}: ${d.toFixed(2)} m`); else if (a < 0) worst = Math.max(worst, Math.abs(g - ground(x + u, z + v)) < d ? d : 0); n++; }
        }
    }
    check("the bed has no wall in it, off the shore or inland of it", !walls.length, walls.slice(0, 5).join("; ") || `${n} steps of a metre round four islands and an atoll, the shelf's steepest ${worst.toFixed(2)} m`);
}
// what is drawn agrees with it: from straight above, pale sand where it is shallow and turquoise or darker where it is not
async function pictureChecks(p, check, gfx) {
    const out = [];
    for (const n of [0, 1, 2, "atoll"]) {
        const spots = await p.evaluate(async ([n, gfx]) => {
            const s = __sky, st = s.st, P = st.pos.constructor, S = SW.S;
            let k0 = 4; while (!s.island(k0).lagoon) k0++;
            const pool = n === "atoll", is = s.island(pool ? k0 : n), g = S.ringsOf(is)[pool ? 1 : 0]; S.measureRings([is], is.x, is.z, 1e9);
            s.clock = 9.3; s.save.at = is.rw.id; s.refreshLand(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0);
            // the middle of the longest beach, seen from straight above
            let best = 0, score = -1; const N = g.W.length;
            for (let i = 0; i < N; i++) { let m = 1e9; for (let k = -6; k <= 6; k++) m = Math.min(m, g.W[(i + k + N) % N]); if (m > score) { score = m; best = i; } }
            const a = best / N * Math.PI * 2, r = g.shore[best], cx = g.cx + Math.cos(a) * (r + 30 * g.out), cz = g.cz + Math.sin(a) * (r + 30 * g.out);
            st.pos.set(cx + 600, 300, cz + 600);
            s.freeCam = { pos: new P(cx, 260, cz + 0.5), at: new P(cx, 0, cz), fov: 55 };
            window.__raf(SW.now = (SW.now || performance.now()) + 1000 / 60); (await import("/src/render/shelf.js")).shelfFrame(cx, cz, true);
            for (let i = 0; i < 420; i++) window.__raf(SW.now = (SW.now || performance.now()) + 1000 / 60);
            // (those were drawn only when the card had nothing to do, tests/frames.js; these are the ones looked at)
            for (let i = 0; i < 3; i++) window.__raf(SW.now += 1000 / 60, true);
            const spots = [];
            for (let k = -5; k <= 5; k++) {
                const i = (best + k + N) % N, b = i / N * Math.PI * 2;
                for (const [want, d] of [["pale", g.W[i] * 0.2], ["deep", g.W[i] + 14]]) {
                    const x = g.cx + Math.cos(b) * (g.shore[i] + d * g.out), z = g.cz + Math.sin(b) * (g.shore[i] + d * g.out), v = new P(x, 0, z).project(s.camera), depth = S.shelfDepth([is], x, z);
                    // (a spot counts by what the rule says there: off a wavy shore a bearing is not the shortest way to it)
                    if (Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.75 && (want === "pale" ? depth < 0.7 : depth > 1.5) && s.groundAt(x, z) < -0.5) spots.push({ want, depth, x: (v.x + 1) / 2, y: (1 - v.y) / 2, pool });
                }
            }
            return spots;
        }, [n, gfx]);
        const png = (await p.screenshot({ timeout: 180000 })).toString("base64");
        if (process.env.SPOTS) require("fs").writeFileSync(`${process.env.SPOTS}/top-${gfx}-${n}.png`, Buffer.from(png, "base64"));
        const seen = await p.evaluate(async ([png, spots]) => {
            const img = await createImageBitmap(await (await fetch("data:image/png;base64," + png)).blob()), c = new OffscreenCanvas(img.width, img.height).getContext("2d");
            c.drawImage(img, 0, 0);
            return spots.map(q => { const D = c.getImageData(Math.round(q.x * img.width) - 3, Math.round(q.y * img.height) - 3, 7, 7).data; let r = 0, g = 0, b = 0; for (let i = 0; i < D.length; i += 4) { r += D[i]; g += D[i + 1]; b += D[i + 2]; } return { luma: (0.2126 * r + 0.7152 * g + 0.0722 * b) / (D.length / 4), want: q.want, depth: q.depth, pool: q.pool, red: r / Math.max(b, 1), x: Math.round(q.x * img.width), y: Math.round(q.y * img.height) }; });
        }, [png, spots]);
        out.push(...seen.map(q => Object.assign(q, { view: n })));
        await p.evaluate(() => { __sky.freeCam = null; __sky.state = "fly"; });
    }
    if (process.env.SPOTS) console.log(gfx, out.filter(q => q.want === "pale" ? q.red < 0.6 : q.red > 0.3).map(q => `${q.want} ${q.depth.toFixed(2)} ${q.red.toFixed(2)} @${q.x},${q.y}`).join("; "));
    // lighter, view by view (each under its own clouds): the middle pale spot against the middle deep one
    const mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1], views = [...new Set(out.map(q => q.view))].map(v => {
        const of = w => out.filter(q => q.view === v && q.want === w).map(q => q.luma);
        return { view: v, pale: of("pale").length, deep: of("deep").length, ratio: mid(of("pale")) / mid(of("deep")) };
    });
    check(`on ${gfx}, the drawn sand is pale where an aeroplane can stand and not where it cannot`, views.length === 4 && views.every(v => v.pale > 2 && (v.view === "atoll" || v.deep > 2 && v.ratio > 1.25))
        // (an atoll's small lagoon has no spot clear of its far shore: its pale sand against the other views' deep water)
        && mid(out.filter(q => q.view === "atoll" && q.want === "pale").map(q => q.luma)) > 1.25 * mid(out.filter(q => q.want === "deep").map(q => q.luma)) && out.every(q => q.want === "pale" ? q.depth < 0.7 : q.depth > 1.5),
        `brightness of the water under 0.7 m against over 1.5 m, view by view: ${views.map(v => `${v.view} ${v.deep ? v.ratio.toFixed(2) : "-"} (${v.pale}/${v.deep} spots)`).join(", ")}`);
}
async function flightChecks(p, check) {
    const run = o => p.evaluate(o => SW.land(o), o), flat = o => ({ out: 320, ...o });
    const say = r => `${r.state === "fly" ? "upright" : r.why}, ${r.v} m/s after ${r.rolled} m`;
    {
        const sand = await run(flat({ d: 0.001, kt: 45, secs: 6, after: 0 })), film = await run(flat({ d: 0.05, kt: 45, secs: 6, after: 0 })), lost = r => 45 / 1.944 - r.v;
        check("through 5 cm of water at 45 knots: upright, and slowed clearly more than on wet sand", sand.state === "fly" && film.state === "fly" && lost(film) > 1.5 * lost(sand) && film.down > -5, `wet sand ${say(sand)}; water ${say(film)}`);
    }
    {
        const good = [];
        for (const [rel, pitch] of [[1, 9], [1.08, 8], [1.08, 3]]) good.push(await run(flat({ d: 0.3, rel, pitch })));
        check("30 cm of water, slow, nose high, held off with a little power: stops upright standing in it", good.every(r => r.state === "fly" && r.v < 0.7 && r.deep > 0.25), good.map(say).join("; "));
        const nose = await run(flat({ d: 0.3, rel: 1.08, pitch: -2, sink: 1.2, stick: -0.4, after: -0.5, thr: 0 }));
        check("the same with the nose let down: over it goes, soon after the wheels grab", nose.state === "crashed" && nose.why === "Nosed over" && nose.after < 3, `nose down ${say(nose)} (${nose.after} s)`);
    }
    {
        const bad = [], said = [];
        for (const plane of ["runner", "bush", "twin", "jet", "loop", "swift", "wind", "haul"]) {
            const hi = await run(flat({ plane, out: 900, d: 0.3, rel: 1.08, pitch: 8 }));
            said.push(`${plane} ${hi.rolled} m`); if (hi.state !== "fly") bad.push(`${plane} at 30 cm: ${say(hi)}`);
        }
        check("every wheeled aeroplane can do it", !bad.length, bad.join("; ") || said.join(", "));
    }
    {
        // flat at flying speed nothing ends it, however hard it comes down (to 3 m/s), in any wheeled aeroplane
        const t = await p.evaluate(async () => {
            const s = __sky, st = s.st, bad = [], J = await import("/src/world/jobs.js"), P = await import("/src/progress.js"); let n = 0, deepest = 0;
            // (from the speed it carries wholly: data/shallows.js ski.stall)
            const fast = plane => { s.save.plane = plane; s.spec(); const vs = J.stallV(P.MASS, 0); return [1.16 * vs, 1.3 * vs, ...[25, 30, 35, 45].filter(v => v >= 1.16 * vs)]; };
            for (const plane of ["runner", "bush", "twin", "jet", "loop", "swift", "wind", "haul"]) for (const v of fast(plane)) for (const sink of [0.5, 1, 2, 3]) {
                s.save.profile = "arcade"; s.save.plane = plane; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0); SW.pool(1.5); SW.start({ plane, kt: v * 1.944, thr: 0.6, flaps: 1, pitch: 3, sink, high: 0.1, out: 1800 });
                for (let i = 0; i < 8 * 60 && s.state === "fly"; i++) { st.thr = 0.6; s.tick(1 / 60); deepest = Math.max(deepest, st.wade); }
                n++; if (s.state !== "fly") bad.push(`${plane} ${v.toFixed(1)} m/s ${sink} m/s: ${document.getElementById("crashWhy").textContent}`);
                SW.pool(null);
            }
            return { bad, n, deepest: +deepest.toFixed(2) };
        });
        check("touching flat at skiing speed, up to 45 m/s, with a sink of up to 3 m/s never ends the flight, hands off", !t.bad.length, t.bad.slice(0, 5).join("; ") || `${t.n} touches, deepest ${t.deepest} m`);
    }
    {
        // a steady hand skims for as long as there is power, a second's letting go does not end it, and a dive still does
        const t = await p.evaluate(() => {
            const s = __sky, st = s.st, P = st.pos.constructor;
            const go = ({ kt = 55, flaps = 1, secs = 20, off = null, push = null, dive = false, hz = 60, stick = null }) => {
                s.save.profile = "arcade"; if (hz !== 60 || stick !== null) s.save.profile = "pilot"; s.save.plane = "runner"; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0); SW.pool(1.5);
                SW.start(dive ? { kt: 135, pitch: -20, sink: 9, high: 3, thr: 0.6, out: 1800 } : { kt, thr: 0.6, flaps, pitch: 3, sink: 0.5, high: 0.1, out: 1800 });
                let wet = 0, i = 0;
                for (; i < secs * hz && s.state === "fly"; i++) {
                    const u = i / hz, V = Math.hypot(st.vel.x, st.vel.z);
                    st.thr = dive || stick !== null ? 0.6 : Math.max(0, Math.min(1, 0.6 + (kt / 1.944 - V) * 0.2));
                    s.stick.y = stick !== null ? stick : dive ? -0.3 : off && u >= off[0] && u < off[1] ? 0 : push && u >= push[0] && u < push[1] ? -0.25 : Math.max(-0.5, Math.min(0.5, (1.5 - st.pos.y) * 0.8 - st.vel.y * 0.5));
                    s.tick(1 / hz); if (st.wade > 0) wet += 1 / hz;
                }
                SW.pool(null);
                return { state: s.state, secs: +(i / hz).toFixed(2), wet: +wet.toFixed(1), v: +st.vel.length().toFixed(1), at: [st.pos.x, st.pos.y, st.pos.z] };
            };
            return { steady: go({}), slow: go({ kt: 60.6, flaps: 0 }), hands: go({ off: [8, 9] }), nudge: go({ push: [8, 8.7] }), dive: go({ dive: true, secs: 5 }), rates: [30, 60, 144].map(hz => go({ hz, stick: 0.05, secs: 8 })) };
        });
        check("a steady hand skims for 20 s, at 55 knots and at a quarter over the stall, and a second with the stick let go, or a nudge forward on it, is saved", [t.steady, t.slow, t.hands, t.nudge].every(r => r.state === "fly" && r.wet > 18), JSON.stringify([t.steady, t.slow, t.hands, t.nudge].map(r => ({ state: r.state, wet: r.wet, v: r.v }))));
        check("a steep dive into it still ends the flight", t.dive.state === "crashed" && t.dive.secs < 2, JSON.stringify({ state: t.dive.state, secs: t.dive.secs }));
        check("skimming comes out the same at 30, 60 and 144 frames a second", t.rates.every(r => r.state === "fly" && r.wet > 2 && Math.hypot(...r.at.map((x, k) => x - t.rates[0].at[k])) < 1e-6), t.rates.map(r => r.at.map(x => x.toFixed(4)).join(" ")).join(" | "));
    }
    {
        // too slow the water no longer carries: she settles, nose about level, and goes under
        const t = await p.evaluate(async () => {
            const s = __sky, st = s.st, P3 = st.pos.constructor, J = await import("/src/world/jobs.js"), P = await import("/src/progress.js"), out = [];
            for (const plane of ["runner", "bush", "wind"]) for (const rel of [0.8, 0.93]) {
                s.save.profile = "arcade"; s.save.plane = plane; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0); SW.pool(1.5);
                SW.start({ plane, kt: rel * J.stallV(P.MASS, 0) * 1.944, thr: 0, flaps: 1, pitch: 4, sink: 0.6, high: 0.1, out: 1800 });
                let t0 = null, i = 0, nose = 0, up = 1;
                for (; i < 20 * 60 && s.state === "fly"; i++) { st.thr = 0; s.tick(1 / 60); if (t0 === null && st.wade > 0) t0 = i; nose = Math.min(nose, Math.asin(new P3(0, 0, -1).applyQuaternion(st.q).y) * 57.3); up = Math.min(up, new P3(0, 1, 0).applyQuaternion(st.q).y); }
                out.push({ plane, rel, secs: +((i - t0) / 60).toFixed(1), nose: +nose.toFixed(0), up: +up.toFixed(2), why: s.state === "crashed" ? document.getElementById("crashWhy").textContent : null });
                SW.pool(null);
            }
            return out;
        });
        check("too slow for the water to carry, she settles nose level and goes under within seconds", t.every(r => r.why === "Ditched in the water" && r.secs > 2 && r.secs < 5.5 && r.nose > -22 && r.up > 0.9), JSON.stringify(t));
    }
    {
        const r = await run(flat({ d: 1.5, rel: 0.98, pitch: 7, after: 0.6, thr: 0, secs: 45, on: 1, trace: true }));
        const t = await p.evaluate(async () => {
            const o = { d: 1.5, rel: 0.98, pitch: 7, after: 0.6, thr: 0, out: 320 }, s = __sky, st = s.st; SW.pool(o.d); SW.start(o); const ys = []; let up = 0;
            for (let i = 0; i < 45 * 60 && s.state === "fly"; i++) { s.stick.y = 0.6; st.thr = 0; s.tick(1 / 60); if (st.floatT > 0) { up = Math.max(up, st.vel.y); if (i % 15 === 0) ys.push([+st.floatT.toFixed(1), +st.pos.y.toFixed(2)]); } }
            SW.pool(null); return { up, ys, state: s.state };
        });
        const rest = t.ys.filter(([a]) => a > 0.4 && a < 1.1).map(q => q[1]), end = t.ys.at(-1);
        check("in 1.5 m it is a ditching: it comes to rest floating, then fills and sinks, without a bounce off the bottom", r.state === "crashed" && /^Ditched/.test(r.why) && r.engine && rest.length > 1 && Math.max(...rest) - Math.min(...rest) < 0.15 && end[1] < rest[0] - 0.25 && t.up < 0.8 && r.t > 3,
            `${say(r)} in ${r.t} s; floating at ${rest[0]} m, ${end[1]} at the end; rose at most ${t.up.toFixed(2)} m/s`);
    }
    {
        const skim = await p.evaluate(() => SW.skim({ under: 0.03, kt: 60, thr: 0, secs: 1.5 })), grab = await p.evaluate(() => SW.skim({ under: 0.25, kt: 60, thr: 0.75, secs: 1.5, most: 0.2 }));
        check("at 60 knots the tyres just in the water skim, at a price; pushed down deeper they are pushed back up", skim.state === "fly" && !skim.down && skim.wet > 1 && skim.drag > 500 && skim.lost > 1.5 && grab.state === "fly" && !grab.down && grab.y > 0.1 && grab.drag > skim.drag, JSON.stringify({ skim, grab }));
    }
    {
        const o = flat({ d: 0.3, rel: 1.08, pitch: 6, stick: 0.5, after: 0.5, thr: 0.3, power: 0.3, held: 1, secs: 6, on: 1 }), at = [];
        // (in the Pilot profile: Arcade's own rudder help looks at the flight once a frame, in water as anywhere)
        for (const hz of [30, 60, 144]) at.push(await run({ ...o, hz, profile: "pilot" }));
        check("the same landing in water at 30, 60 and 144 frames a second", at.every(r => r.state === at[0].state && Math.hypot(r.x - at[0].x, r.y - at[0].y, r.z - at[0].z) < 1e-6), at.map(r => `${r.x.toFixed(4)} ${r.y} ${r.z.toFixed(4)}`).join(" | "));
    }
    {
        // on a gentle beach of an authored island: down it into the sea and up it out again, waves and all; and a landing
        // through the last of the water that rolls up it
        const t = await p.evaluate(async () => {
            const s = __sky, st = s.st, E = await import("/src/world/epic.js"), J = await import("/src/world/jobs.js"), kept = J.land.slice();
            const e = E.epicIsle("veilcrown"); J.setLand([e.main]); SW.pool(null);
            const ground = (a, r) => s.groundAt(e.X + Math.cos(a) * r, e.Z + Math.sin(a) * r);
            // a bearing with an even beach: 40 m of it each side of the shore
            let best = null;
            for (let k = 0; k < 360; k++) { const a = k / 360 * Math.PI * 2; let r = e.D.R; while (r > 0 && ground(a, r) < 0) r -= 1; let rough = 0; for (let d = -30; d <= 30; d += 3) rough = Math.max(rough, Math.abs(ground(a, r + d) - 2 * ground(a, r + d + 1.5) + ground(a, r + d + 3))); const rise = ground(a, r - 25) - ground(a, r + 12); if (rise > 0.4 && rise < 2.2 && (!best || rough < best.rough)) best = { a, r, rough }; }
            const { a, r } = best, ux = Math.cos(a), uz = Math.sin(a);
            const go = (from, dir, v, thr, secs, wind) => {
                s.save.plane = "runner"; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(wind, 0); J.setLand([e.main]);
                const x = e.X + ux * (r + from), z = e.Z + uz * (r + from), Q = st.q.constructor;
                st.pos.set(x, Math.max(0, s.groundAt(x, z)) + 1.45, z); if (s.groundAt(x, z) < 0) st.pos.y = s.groundAt(x, z) + 1.45;
                st.q.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-ux * dir, -uz * dir)); st.vel.set(ux * dir * v, 0, uz * dir * v); st.w.set(0, 0, 0); st.parked = false; st.airT = 0; st.t = 0;
                let jump = 0, last = st.pos.y, wet = 0, dry = 0;
                for (let i = 0; i < secs * 60 && s.state === "fly"; i++) { st.thr = st.vel.length() > 5 && thr < 0.9 ? 0.1 : thr; s.stick.x = 0; s.tick(1 / 60); jump = Math.max(jump, Math.abs(st.pos.y - last)); last = st.pos.y; wet = Math.max(wet, st.wade); }
                const d = (st.pos.x - e.X) * ux + (st.pos.z - e.Z) * uz - r;
                return { state: s.state, jump: +jump.toFixed(3), wet: +wet.toFixed(2), end: +d.toFixed(1), v: +st.vel.length().toFixed(1), ground: +s.groundAt(st.pos.x, st.pos.z).toFixed(2), wade: st.wade };
            };
            const out = { beach: best.rough, down: go(-14, 1, 3, 0.35, 10, 5), up: go(9, -1, 3, 0.55, 12, 5), roll: go(4, -1, 19, 0.3, 6, 0) };
            J.setLand(kept); s.respawn(); return out;
        });
        check("taxiing down a beach into the sea and up out of it again is smooth, waves and all", t.down.state === "fly" && t.up.state === "fly" && t.down.wet > 0.15 && t.down.end > 3 && t.up.wet > 0.1 && t.up.end < -2 && t.down.jump < 0.04 && t.up.jump < 0.04, JSON.stringify(t));
        check("a landing through the last of the shallows splashes through and rolls up the beach", t.roll.state === "fly" && t.roll.wet > 0.03 && t.roll.end < -15 && t.roll.ground > 0, JSON.stringify(t.roll));
    }
}
// what the game makes of it (tick.js): take-offs, landings and records; the ends a flight must have
async function gameChecks(p, check) {
    const t = await p.evaluate(async () => {
        const s = __sky, st = s.st, B = SW.beach(), P = st.pos.constructor, ux = Math.cos(B.a), uz = Math.sin(B.a);
        const msg = () => document.getElementById("msg").textContent, what = () => ({ to: s.save.best.to, coins: s.save.coins, visited: s.save.visited.join(), state: s.state });
        const set = (out, y, v, heading, roll = 0) => {
            const r = B.R + out; st.pos.set(B.x + ux * r, y, B.z + uz * r);
            st.q.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-ux * heading, -uz * heading)).multiply(new st.q.constructor().setFromAxisAngle({ x: 0, y: 0, z: 1 }, roll));
            st.vel.set(ux * heading * v, 0, uz * heading * v); st.w.set(0, 0, 0); st.parked = false;
        };
        // driven out from the beach, standing in the shallows, on into water too deep to stand in
        s.save.plane = "runner"; s.spec(); s.refreshLand(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0); s.save.best.to = 0; SW.pool(null);
        set(5, 1.45 - 0.2, 2.5, 1);
        const before = what(); let said = "", air = 0, floated = 0;
        for (let i = 0; i < 90 * 60 && s.state === "fly"; i++) { const V = st.vel.length(); st.thr = V < 3 ? 0.35 : 0; st.brake = V > 3.5; if (st.engineOut && !st.floatT) { st.vel.x = ux * 2; st.vel.z = uz * 2; }   // (drowned on the way: pushed on, until it floats
            s.tick(1 / 60); if (/take-off|Airborne/i.test(msg())) said = msg(); air = Math.max(air, st.airT); floated = Math.max(floated, st.floatT); }
        st.brake = false;
        const drive = { before, after: what(), kind: s.meas.kind, said, air: +air.toFixed(2), floated: +floated.toFixed(1), why: s.state === "crashed" ? document.getElementById("crashWhy").textContent : null };
        // on its back into deep water, slowly
        const back = [];
        for (const [v, roll] of [[5, 2.0], [0.5, 3.0], [2, -2.4]]) {
            s.refreshLand(); s.respawn(); s.setWind(0, 0); set(200, 1.8, v, 1, roll); st.airT = 5; st.wheels = 0; let n = 0;
            for (; n < 30 * 60 && s.state === "fly"; n++) { st.thr = 0; s.tick(1 / 60); }
            back.push({ state: s.state, secs: +(n / 60).toFixed(1) });
        }
        // a landing in the shallows, come to rest: no arrival, nothing paid, nothing recorded
        s.save.best.to = 0; SW.pool(0.25);
        SW.start({ rel: 1.08, pitch: 8, out: 320 }); const was = what(); s.ctl.e = 0.2;
        for (let i = 0; i < 30 * 60 && s.state === "fly"; i++) { s.stick.y = st.wade > 0 ? 1 : 0.2; st.thr = st.vel.length() > 9 ? 0.3 : 0; s.tick(1 / 60); if (st.vel.length() < 0.3 && st.wade > 0) break; }
        for (let i = 0; i < 120; i++) s.tick(1 / 60);
        const land = { was, now: what(), kind: s.meas.kind, v: +st.vel.length().toFixed(2), said: msg().slice(0, 40), sink: +st.lastSink.toFixed(2) };
        // and dry again, a half flooded aeroplane does not go on filling
        st.flood = 0.3; st.floatT = 8; SW.pool(null); s.respawn(); st.flood = 0.3; st.floatT = 8;
        for (let i = 0; i < 20 * 60 && s.state === "fly"; i++) { st.thr = 0; s.tick(1 / 60); }
        const dry = { state: s.state, flood: st.flood, floatT: st.floatT };
        return { drive, back, land, dry };
    });
    const D = t.drive;
    check("driven off the shallows into deep water: no take-off, no record, and the flight ends", D.kind === "takeoff" && !D.said && D.air < 1.5 && D.floated > 1 && D.after.to === D.before.to && D.after.coins === D.before.coins && D.after.state === "crashed" && /^Ditched/.test(D.why), JSON.stringify(D));
    check("on its back in deep water the flight ends within seconds, however slowly it got there", t.back.every(r => r.state === "crashed" && r.secs < 8), t.back.map(r => `${r.state} after ${r.secs} s`).join(", "));
    const L = t.land;
    check("a landing in the water is a landing, and no arrival: nothing paid, recorded or charted by it", L.now.state === "fly" && L.kind === "landing" && L.v < 0.5 && L.now.coins === L.was.coins && L.now.to === L.was.to && L.now.visited === L.was.visited, JSON.stringify(L));
    check("out of the water the flooding stops and drains away", t.dry.state === "fly" && t.dry.flood === 0 && t.dry.floatT === 0, JSON.stringify(t.dry));
}
async function shallowsTest(browser, at, check, openGame) { await pure(check); await inPage(browser, at, check, openGame); }
module.exports = { shallowsTest };

if (require.main === module) (async () => {
    const res = [], check = (n, ok, d) => { res.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}: ${d}`); };
    const http = require("http"), TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".webp": "image/webp", ".glb": "model/gltf-binary" };
    const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    await new Promise(ok => srv.listen(0, ok));
    const { browser } = await require("./browser.js").gpuBrowser();
    const openGame = async (p, u) => { await p.route(/^https:\/\/fonts\./, r => r.abort()); await p.goto(u, { waitUntil: "commit" }); const broke = new Promise(ok => p.once("pageerror", e => ok(`the page broke: ${e.message}`))); return Promise.race([broke, p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 60000, polling: 250 }).then(() => "", e => e.message.split("\n")[0])]); };
    // (the game's own loop held, as tests/flight.test.js does)
    const only = (process.argv.find(a => a.startsWith("--only=")) || "").slice(7) || null;
    let trial = null;
    const t = process.argv.find(a => a.startsWith("--try"));
    if (t) trial = require(t.includes("=") ? path.resolve(t.slice(6)) : "./shallows.test.js").trial;
    try { if (!trial && (!only || only === "shelf")) await pure(check); if (only !== "shelf") await inPage(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame, only, trial); } catch (e) { check("the tests ran", false, e.stack); }
    await browser.close(); srv.close();
    const bad = res.filter(r => !r).length; console.log(bad ? `${bad} of ${res.length} failed` : `all ${res.length} passed`); process.exit(bad ? 1 : 0);
})();

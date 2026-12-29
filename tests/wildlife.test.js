// Veilcrown's animals (src/life/herds.js, src/life/flocks.js, src/data/epic.js), all in Node: flown over by tests with simple
// flights from its strips. node tests/wildlife.test.js runs it alone; tests/flight.test.js runs it with the rest.
const fs = require("fs"), path = require("path"), url = require("url"), ROOT = path.join(__dirname, "..");
const load = f => import(url.pathToFileURL(path.join(ROOT, "src", f)).href);

async function wildlifeTest(check) {
    const E = await load("world/epic.js"), { makeHerds } = await load("life/herds.js"), F = await load("life/flocks.js");
    const art = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/creatures/creatures.json"), "utf8")), I = E.epicIsle("veilcrown"), D = I.D, C = I.C;
    const HOOFED = ["stag", "buffalo"], mine = D.herds.filter(h => HOOFED.includes(h.species)), flush = D.life.filter(l => l.move === "flush");
    const deep = a => { const w = C.water(a.x, a.z); return w === null ? 0 : w - C.ground(a.x, a.z); };
    {
        // the flocks: up when the aircraft is near, down again after it has gone, up again if it comes back; the same every time
        const spec = flush[0], run = () => {
            const f = F.makeFlock(), out = [];
            for (let i = 0; i < 2400; i++) { const t = i / 20, d = t < 5 ? 2000 : t < 20 ? 100 : t < 70 ? 2000 : 100; F.stepFlock(f, spec, d, 0.05); if (i % 100 === 99) out.push(f.state + ":" + F.aloft(f, 0.5).toFixed(2)); }
            return out;
        };
        const a = run(), ok = a[0] === "roost:0.00" && a[2] === "up:1.00" && a.some((s, i) => i > 6 && i < 14 && s === "roost:0.00") && a[a.length - 1] === "up:1.00" && a.join() === run().join();
        check("the egrets rise as the aircraft comes, settle when it has gone and rise again", ok, a.filter((_, i) => i % 2 === 0).join(" "));
    }
    for (const share of [1, 0.55]) {
        const w = makeHerds(D, C, art, { share, seed: D.seed + 77, herds: mine });
        const bad = w.herds.filter((h, i) => h.all.length !== Math.round(mine[i].n * share) || h.all.some(a => deep(a) > 1.4 || C.ground(a.x, a.z) < 1)).map(h => h.id + " " + h.q.haunts[0]);
        const n = w.agents.length, t0 = performance.now();
        for (let i = 0; i < 1200; i++) w.step(0.05, null, null);
        check(`every herd of Veilcrown is placed, on land or in the shallows, at share ${share}`, !bad.length && n >= 300 * share && w.agents.every(a => deep(a) < 2.8), bad.join(", ") || `${n} animals in ${w.herds.length} herds, ${((performance.now() - t0) / 1200).toFixed(2)} ms a step`);
    }
    // ----- the promise: from each strip a simple flight meets animals -----
    const strip = k => D.places.find(p => p.key === k);
    // take off along hd from the strip's far end, up to `up` m over the strip, then on through the way points
    function flight(rw, hd, way, secs, up = 80) {
        const dx = Math.sin(hd * Math.PI / 180), dz = -Math.cos(hd * Math.PI / 180), base = C.ground(rw.x, rw.z) + 1.2, pts = [];
        const p = { x: rw.x - dx * rw.len / 2, y: base, z: rw.z - dz * rw.len / 2, hx: dx, hz: dz }; let v = 0, leg = 0;
        for (let i = 0; i < secs * 20; i++) {
            v = Math.min(32, v + 3 * 0.05);
            const off = i / 20 > 12;
            if (off && leg < way.length) {
                const [tx, tz] = way[leg], want = Math.atan2(tx - p.x, tz - p.z), now = Math.atan2(p.hx, p.hz); let turn = want - now; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
                const h = now + Math.max(-0.2 * 0.05, Math.min(0.2 * 0.05, turn)); p.hx = Math.sin(h); p.hz = Math.cos(h); if (Math.hypot(tx - p.x, tz - p.z) < 180) leg++;
            }
            p.x += p.hx * v * 0.05; p.z += p.hz * v * 0.05;
            const ground = Math.max(0, C.ground(p.x, p.z), C.water(p.x, p.z) ?? 0), target = i / 20 > 9 ? Math.max(base + up, ground + up) : base;
            p.y += Math.max(-4 * 0.05, Math.min(5 * 0.05, target - p.y));
            pts.push({ x: p.x, y: p.y, z: p.z, vx: p.hx * v, vy: 0, vz: p.hz * v, speed: v, power: 1, bank: 0, parked: v < 1, hd: Math.atan2(p.hx, p.hz) });
        }
        return pts;
    }
    // pixels of something `m` metres long at distance d on a 1280×720 picture, the chase camera's 62°
    const px = (m, d) => m * 599 / Math.max(d, 1);
    function fly(pts) {
        const w = makeHerds(D, C, art, { seed: D.seed + 77, herds: mine }), flocks = flush.map(spec => ({ spec, F: F.makeFlock() }));
        const met = {}, ran = []; let first = null;
        pts.forEach((P, i) => {
            const t = i / 20;
            for (const e of w.step(0.05, P, P)) if (e.kind === "stampede") ran.push(t);
            for (const f of flocks) {
                const at = f.spec.at, y = Math.max(0, C.ground(at[0], at[1])) + 10, d = Math.hypot(P.x - at[0], P.y - y, P.z - at[1]);
                F.stepFlock(f.F, f.spec, d, 0.05);
                if (f.F.state === "up" && d < 300) met[f.spec.model === "heron" ? "heron" : "egret"] ??= t;
            }
            if (i % 10) return;
            for (const H of w.herds) {
                if (Math.hypot(H.x - P.x, H.z - P.z) > 400) continue;
                // five or more of them within 300 m, each 12 px or more long (a stag of 3 m at 150 m)
                let n = 0; for (const a of H.all) { const d = Math.hypot(a.x - P.x, a.y - P.y, a.z - P.z); if (d < 300 && px(a.k.length_m * a.size, d) >= 12) n++; }
                if (n >= 5) { met[H.id] ??= t; first ??= t; }
            }
            for (const l of D.life) if (l.model === "eagle_soaring" && Math.hypot(P.x - l.at[0], P.z - l.at[1], P.y - (l.y[0] + l.y[1]) / 2) < 300) met.eagle ??= t;
        });
        return { met, ran, first, w };
    }
    const L = strip("landfall"), M = strip("mere");
    const flights = {
        "Landfall, southwards": flight(L, L.hdg, [[-3500, 1300], [-3900, 1000], [-3200, 830], [-2650, 790], [-2200, 730], [-1960, 560], [-1400, 380], [-900, 250], [-500, -100], [950, -80], [1300, 600]], 300),
        "Landfall, northwards": flight(L, L.hdg + 180, [[-3640, -640], [-3950, 200], [-3600, 900], [-3200, 830], [-2650, 790], [-2200, 730], [-1960, 560], [-1400, 380], [-900, 250], [-500, -100], [950, -80]], 300),
        "Mere Strip, over the lake": flight(M, M.hdg + 180, [[950, -100], [950, 200], [1300, 640], [400, 900], [-560, -250], [-760, -420], [-1100, 300], [-1800, 520], [-2200, 730]], 300),
    };
    for (const [name, pts] of Object.entries(flights)) {
        const r = fly(pts), in60 = Object.entries(r.met).filter(([k, t]) => t <= 60 && k !== "eagle").map(([k]) => k), all = Object.keys(r.met);
        const said = Object.entries(r.met).map(([k, t]) => `${k} at ${t | 0} s`).join(", ") + `; first herd ${r.first === null ? "never" : (r.first | 0) + " s"}, first run ${r.ran.length ? (r.ran[0] | 0) + " s" : "never"}`;
        check(`${name}: a herd in sight within a minute, and three kinds within five`, r.first !== null && r.first <= 60 && all.length >= 3, said);
        if (name === "Landfall, southwards") check("climbing out of Landfall a herd runs and the egrets go up within twenty seconds or so", r.ran[0] <= 24 && (r.met.egret ?? 1e9) <= 30, said);
    }
    {
        // a herd chased off comes back to its meadow and does not stay in the forest
        const w = makeHerds(D, C, art, { seed: D.seed + 77, herds: mine }), home = w.herds.map(h => [h.x, h.z]);
        const pass = t => ({ x: -3535, y: C.ground(-3535, 735) + 25, z: 300 + t * 40, vx: 0, vy: 0, vz: 40, speed: 40, power: 1, bank: 0, parked: false, hd: 0 });
        let ran = 0; for (let i = 0; i < 400; i++) for (const e of w.step(0.05, pass(i / 20), null)) if (e.kind === "stampede") ran++;
        for (let i = 0; i < 20 * 240; i++) w.step(0.05, null, null);
        const far = w.herds.filter((h, i) => h.q.haunts.every(id => Math.hypot(h.x - D.haunts[id].at[0], h.z - D.haunts[id].at[1]) > D.haunts[id].r + 140)).map(h => `${h.id} ${h.q.haunts[0]} at ${h.x | 0},${h.z | 0}`);
        check("a herd chased off is back at its meadows within four minutes", ran > 0 && !far.length, `${ran} ran; ${far.join(", ") || "all home"}`);
    }
}
module.exports = { wildlifeTest };

if (require.main === module) (async () => {
    let bad = 0, n = 0;
    await wildlifeTest((name, ok, d) => { n++; if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${d}`); });
    console.log(bad ? `${bad} of ${n} failed` : `all ${n} passed`); process.exit(bad ? 1 : 0);
})();

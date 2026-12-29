// The places to come upon and the shores' small life (src/data/sights.js): tests/flight.test.js runs these with the rest;
// on their own, quicker:   node tests/sights.test.js [--gpu | --node]     (--node: only what needs no browser)
const fs = require("fs");
const path = require("path");
const url = require("url");
const ROOT = path.join(__dirname, ".."), load = f => import(url.pathToFileURL(path.join(ROOT, "src", f)).href);

async function pure(check) {
    const S = await load("world/sights.js"), D = await load("data/sights.js"), { SHAPES } = await load("data/sightshapes.js"), I = await load("world/islands.js"), Sc = await load("world/scatter.js"), E = await load("world/epic.js"), G = await load("world/epicgen.js"), Sh = await load("life/shore.js");
    const D0 = D.DRAW, B = D.BUDGET;
    // where they stand
    {
        const bad = []; let pieces = 0;
        for (const T of S.sightPlaces()) for (const q of T.pieces) {
            pieces++; const w = `${T.P.id} ${q.model}`, s = q.shape, F = s.floors, k = s.r * 0.6, at = (a, b) => T.I.ground(q.x + a * q.c + b * q.s, q.z - a * q.s + b * q.c) - q.y;
            for (const f of F.length ? F : [[-k, -k, k, k]]) for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
                const a = f[0] + (f[2] - f[0]) * i / 4, b = f[1] + (f[3] - f[1]) * j / 4, g = at(a, b);
                // a floor is over the ground and its posts reach down to it; what lies on the ground lies on it
                if (F.length) { const y = f[4] + (f[5] - f[4]) * (f[6] ? j : i) / 4; if (f[4] === f[5] && g > y - 0.05) bad.push(`${w}: ground ${(g - y).toFixed(2)} m through its floor`); if (g < s.foot - 0.05) bad.push(`${w}: ${(s.foot - g).toFixed(2)} m of air under its posts`); }
                else if (Math.abs(g) > 0.62) bad.push(`${w}: ${g.toFixed(2)} m off the ground`);
            }
            const top = q.y + s.top, X = T.I.X + q.x, Z = T.I.Z + q.z;
            if (T.I.is) { const rw = T.I.is.rw, [a, c] = I.rwLocal(rw, X, Z); if (Sc.inApproach(T.I.is, X, Z, top)) bad.push(`${w}: in an approach`); if (Math.abs(a) < rw.len / 2 + 60 && Math.abs(c) < rw.hw + 60) bad.push(`${w}: by the strip`); }
            else {
                const C = T.I.epic.C, H = T.I.epic.D.haunts || {}; if (!E.clearOfStrips(C, q.x, q.z, top) || E.onStrip(C, q.x, q.z)) bad.push(`${w}: in a strip's way`);
                for (const [k2, h] of Object.entries(H)) if (Math.hypot(h.at[0] - q.x, h.at[1] - q.z) < h.r) bad.push(`${w}: where the ${k2} live`);
            }
        }
        check("the places to come upon stand on their ground, clear of the strips, the ways in and the herds", !bad.length, bad.length ? [...new Set(bad)].slice(0, 8).join("; ") : `${pieces} pieces at ${D.PLACES.length} places`);
    }
    // somebody on foot (0.28 m round, a step of 0.6 m at most: the headset's walker) gets from the middle of every room to the open and
    // from every spot of the floor they can reach
    {
        const bad = [], said = [], st = 0.1, R = 0.28;
        for (const T of S.sightPlaces()) for (const q of T.pieces) {
            if (!/^bungalow/.test(q.model)) continue;
            const at = (i, j) => [q.x + i * st, q.z + j * st], foot = (i, j) => { const [x, z] = at(i, j); return Math.max(S.placeFloor(T, x, z, q.y + 3) ?? -99, T.I.ground(x, z)); }, walls = { pieces: T.pieces.map(p => ({ ...p, shape: { ...p.shape, floors: [] } })) };
            const memo = new Map(), free = (i, j) => { const k = i * 1000 + j; if (!memo.has(k)) { const [x, z] = at(i, j), y = foot(i, j); memo.set(k, [0.65, 1.1, 1.7].every(h => !S.placeSolid(walls, x, y + h, z, R))); } return memo.get(k); };
            const step = (a, b, c, d) => free(c, d) && Math.abs(foot(a, b) - foot(c, d)) <= 0.6, flood = from => { const seen = new Set([from.join()]), Q = [from]; while (Q.length) { const [i, j] = Q.pop(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = [i + x, j + y]; if (Math.hypot(...k) * st < T.P.r + 4 && !seen.has(k.join()) && step(i, j, ...k)) { seen.add(k.join()); Q.push(k); } } } return seen; };
            // from outside, where the path or the ground is open, in
            let out = null; for (let r = 60; r < (T.P.r + 3) / st && !out; r++) for (let a = 0; a < 64 && !out; a++) { const p = [Math.round(Math.cos(a / 10.2) * r), Math.round(Math.sin(a / 10.2) * r)]; if (free(...p) && S.placeFloor(T, ...at(...p)) === null && T.I.water(...at(...p)) === null && T.I.ground(...at(...p)) > 0.5) out = p; }
            const seen = out ? flood(out) : new Set(), f = q.shape.floors[0]; let room = 0, shut = 0;
            for (let a = f[0] + 0.4; a < f[2] - 0.4; a += 0.2) for (let b = f[1] + 0.4; b < f[3] - 0.4; b += 0.2) { const i = Math.round((a * q.c + b * q.s) / st), j = Math.round((-a * q.s + b * q.c) / st); if (!free(i, j)) continue; room++; if (!seen.has([i, j].join())) shut++; }
            if (!out || !room || shut > room * 0.12) bad.push(`${T.P.id}: ${shut} of ${room} spots out of reach`); said.push(`${T.P.id} ${room - shut}/${room}`);
        }
        check("nobody is shut in or out of an old house", !bad.length && said.length >= 6, (bad.length ? bad.join("; ") + " | " : "") + said.join(", "));
    }
    // The Blank's plants with the places and without: the same but for those in the way and the trees through a roof
    {
        const bad = []; let cut = 0, trees = 0, low = 0;
        for (const P of D.PLACES.filter(p => typeof p.island === "string")) {
            const size = 1056, x0 = Math.floor(P.at[0] / size) * size, z0 = Math.floor(P.at[1] / size) * size, now = G.buildWoods(P.island, x0, z0, size, true), all = D.PLACES.splice(0); let was; try { was = G.buildWoods(P.island, x0, z0, size, true); } finally { D.PLACES.push(...all); }
            const key = (W, i) => [W.kind[i], W.x[i], W.z[i], W.s[i]].join(), set = W => new Set(Array.from({ length: W.n || 0 }, (_, i) => key(W, i))), a = set(now), b = set(was);
            for (const k of b) if (!a.has(k)) { cut++; const [, x, z] = k.split(",").map(Number); if (!S.inSight(P.island, x, z, 1.65)) bad.push(`${P.id}: a plant at ${x.toFixed()}, ${z.toFixed()} is gone`); }
            for (const k of a) if (!b.has(k)) { trees++; const t = S.sightTree(P), [, x, z] = k.split(",").map(Number); if (!t || Math.hypot(t.x - x, t.z - z) > 0.01) bad.push(`${P.id}: a new plant at ${x.toFixed()}, ${z.toFixed()}`); }
            const U = now.under || { x: [] }, U0 = was.under || { x: [] }; for (let i = 0; i < U.x.length; i++) if (S.inSight(P.island, U.x[i], U.z[i], 0.6)) bad.push(`${P.id}: undergrowth in it`); low += U0.x.length - U.x.length;
            for (let i = 0; i < (now.n || 0); i++) { const t = S.sightTree(P); if (S.inSight(P.island, now.x[i], now.z[i], 1.5) && !(t && Math.hypot(t.x - now.x[i], t.z - now.z[i]) < 0.01)) bad.push(`${P.id}: a plant stands in it`); }
        }
        let grown = 0; for (const P of D.PLACES) for (const g of S.growth(P)) { grown++; if (S.inSight(P.island, g.x, g.z, 0.3)) bad.push(`${P.id}: a bush in the way`); if (S.sightIsle(P.island).ground(g.x, g.z) < 0.9) bad.push(`${P.id}: a bush in the water`); }
        check("the plants make way for the places, and nothing else on the islands moves", !bad.length && trees === D.PLACES.filter(P => P.tree).length, bad.length ? bad.slice(0, 6).join("; ") : `${cut} of The Blank's trees and ${low} of its bushes left out, ${trees} put through a roof, ${grown} bushes round the places`);
    }
    // the animals, with somebody walking after them for a minute and a half, and an aircraft over them
    {
        const bad = [], did = new Set(); let n = 0;
        for (const L of D.SHORE) {
            const I0 = S.sightIsle(L.island), s = Sh.makeShore(L, I0.ground), K = D.LIFE[L.kind], w = { x: L.at[0] + 25, y: 3, z: L.at[1] }; n += s.all.length; if (s.all.length < L.n * 0.7) bad.push(`${L.id}: only ${s.all.length} of ${L.n} find a place`);
            let last = null;
            for (let k = 0; k < 90 * 30; k++) {
                const A0 = s.all[0], d = Math.hypot(A0.x - w.x, A0.z - w.z) || 1; if (k < 1800) { w.x += (A0.x - w.x) / d * 1.5 / 30; w.z += (A0.z - w.z) / d * 1.5 / 30; w.y = I0.ground(w.x, w.z) + 1.7; }
                Sh.shoreStep(s, 1 / 30, w, k > 1500 && k < 1560 ? { x: L.at[0] + (k - 1530) * 2, y: 25, z: L.at[1], v: 60 } : null);
                for (const [i, A] of s.all.entries()) {
                    const g = I0.ground(A.x, A.z), say = t => bad.push(`${L.id}: ${t}`); if (A.act !== "feed") did.add(`${L.kind} ${A.act}`);
                    if (![A.x, A.y, A.z, A.hd, A.ph, A.go, A.pitch, A.size, A.up, A.out].every(Number.isFinite)) { say("not a number"); break; }
                    if (["crab", "wader", "turtle"].includes(L.kind) && !A.up && A.act !== "fly" && Math.abs(A.y - g) > 0.02) say(`${(A.y - g).toFixed(2)} m off the ground`);
                    if (["crab", "turtle"].includes(L.kind) && g < 0) say("in the sea"); if (["fish", "ray"].includes(L.kind) && A.y > -0.15) say("out of the water"); if (L.kind === "fish" && A.y < g) say("in the sand");
                    if (last && k > 5 && Math.hypot(A.x - last[i][0], A.z - last[i][1]) * 30 > (K.fly || K.run || 3) * 1.8) say(`jumped ${Math.hypot(A.x - last[i][0], A.z - last[i][1]).toFixed(2)} m`);
                }
                last = s.all.map(A => [A.x, A.z]);
            }
        }
        for (const t of ["crab home", "crab in", "wader fly"]) if (!did.has(t)) bad.push(`no ${t}`);
        check("the shores' animals keep to the shore and to the ground", !bad.length, bad.length ? [...new Set(bad)].slice(0, 8).join("; ") : `${n} animals, ${D.SHORE.length} kinds of place; seen: ${[...did].join(", ")}`);
    }
    // the most that can be in view, counted from everywhere round the places: every place at the level of detail of its distance, every animal within its range
    {
        const tris = (m, l) => { const t = SHAPES[m].tris; return t[Math.min(l, t.length - 1)]; }, PM = { crab: L => [L.model, "crab_hole"], wader: () => ["wader_standing"], turtle: () => ["turtle_beach"], fish: () => ["fish_reef"], ray: () => ["ray_spotted"], butterfly: () => ["butterfly_a"], firefly: () => null };
        let worst = { t: 0 }, wl = { t: 0 }, wd = { d: 0 }; const life = new Map(D.SHORE.map(L => [L, S.homes(L)]));
        for (const P0 of D.PLACES) for (let a = 0; a < 16; a++) for (const r of [2, 6, 12, 25, 50, 120, 250]) {
            const x = P0.at[0] + Math.cos(a / 2.55) * r, z = P0.at[1] + Math.sin(a / 2.55) * r; let t = 0, d = 0, lt = 0, ld = 0;
            for (const T of S.placesOf(P0.island)) { const q = Math.min(...T.pieces.map(p => Math.hypot(p.x - x, p.z - z))); if (q > D0.far.high) continue; const l = q < D0.lod[0] ? 0 : q < D0.lod[1] ? 1 : 2; t += T.pieces.reduce((s, p) => s + tris(p.model, l), 0) + (T.P.path && q < D0.path ? 300 : 0); d += T.P.path && q < D0.path ? 2 : 1; }
            for (const L of S.shoreOf(P0.island)) { if (Math.hypot(L.at[0] - x, L.at[1] - z) - L.r > D0.life[L.kind]) continue; const m = PM[L.kind](L), H = life.get(L), n = H.length; if (!m) { lt += 2 * n; ld++; continue; } if (L.kind === "butterfly") { lt += 14 * n; ld += 2; continue; } const f = Math.min(H.filter(h => Math.hypot(h[0] - x, h[2] - z) < D0.near).length, D0.most[L.kind] || 0); for (const k of m) { const e = k === "crab_hole" ? Math.min(f, D0.most.hole) : f; lt += e * tris(k, 0) + (n - e) * tris(k, 1); ld += e ? 2 : 1; } if (L.kind === "wader") ld += 1; }
            if (lt > wl.t) wl = { t: lt, at: P0.id }; if (d + ld > wd.d) wd = { d: d + ld, at: P0.id }; if (t + lt > worst.t) worst = { t: t + lt, at: P0.id };
        }
        check("the places and animals keep to their triangles and draws", wl.t <= B.life && worst.t <= B.view && wd.d <= B.viewDraws, `most in view ${worst.t} triangles (${worst.at}; at most ${B.view}), of them animals ${wl.t} (${wl.at}; ${B.life}); ${wd.d} draws (${wd.at}; ${B.viewDraws})`);
    }
}

async function inGame(browser, at, check, openGame) {
    const open = async (query, block) => {
        const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: "block" }), p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
        await p.addInitScript(() => { window.__skyMode = "full"; window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        if (block) await ctx.route(block, r => r.abort());
        const why = await openGame(p, at + query);
        if (!why) await p.evaluate(async () => {
            const s = window.__sky; await s.ready; let now = performance.now(); window.SI = { frames(n) { for (let i = 0; i < n; i++) window.__raf(now += 1000 / 60); },
                // the camera at a point of an island (from its middle, over the ground), nobody flying
                look(key, x, z, up) { const S = s.world.sights, I = S.sightIsle(key), C = s.st.pos.constructor, y = Math.max(0, I.ground(x, z)) + up; s.freeCam = { pos: new C(I.X + x, y, I.Z + z), at: new C(I.X + x + 1, y - 0.2, I.Z + z), fov: 60 }; s.st.pos.set(I.X + x, y + 900, I.Z + z); s.st.vel.set(0, 0, 0); s.state = "pinned"; this.frames(4); return S.info(); },
                // the aircraft flown level at 40 m/s through a point of the bungalow's wall, over the low sand on both sides of it (dunes stand 28 m off)
                into() { const S = s.world.sights, T = S.placesOf(0)[0], q = T.pieces[0], C = s.st.pos.constructor; s.freeCam = null; s.respawn(); s.setWeather("fair"); s.setWind(0, 0); const st = s.st; st.parked = false; st.airT = 10; st.wheels = 0; st.pos.set(T.I.X + q.x + 22, q.y + 2.2, T.I.Z + q.z); st.q.setFromAxisAngle(new C(0, 1, 0), Math.PI / 2); st.vel.set(-40, 0, 0); st.w.set(0, 0, 0); s.state = "fly"; let n = 0; while (s.state === "fly" && n++ < 80 && st.pos.x - T.I.X - q.x > -7) { st.pos.y = q.y + 2.2; st.vel.y = 0; st.q.setFromAxisAngle(new C(0, 1, 0), Math.PI / 2); s.tick(1 / 60); } return { state: s.state, why: s.state === "crashed" ? document.getElementById("crashWhy").textContent : "", x: st.pos.x - T.I.X - q.x, text: document.body.innerText.includes("bungalow") }; } };
            window.SI.frames(2); s.respawn(); window.SI.frames(2);
        });
        return { ctx, p, errs, why };
    };
    {
        const G = await open("?noepic"), why = G.why;
        const r = why ? null : await G.p.evaluate(async () => {
            const S = window.__sky.world.sights, on = await S.ready(60000), near = SI.look(0, 78, -446, 1.7), mid = SI.look(0, 160, -440, 20), far = SI.look(0, 74, 100, 120), gone = SI.look(0, 2400, 0, 200);
            const back = SI.look(0, 78, -446, 1.7); return { on, near, mid, far, gone, back, B: S.info().budget };
        });
        const n = r && r.near, ok = r && r.on && n.lods.keepers === 0 && r.mid.lods.keepers === 1 && r.far.lods.keepers === 2 && r.gone.lods.keepers === -1 && n.life > 5 && n.animals["keepers.crabs"].length > 9 && n.tris <= r.B.view && n.draws + n.lifeDraws <= r.B.viewDraws && r.back.lods.keepers === 0;
        check("the places are drawn: fine only near, and the crabs are out", ok && !G.errs.length, why || `at the bungalow ${n.tris} triangles in ${n.draws} draws, ${n.life} animals of ${n.lifeTris} in ${n.lifeDraws}; its level of detail near, at 80 m, at 550 m: ${[n, r.mid, r.far].map(q => q.lods.keepers).join(", ")}; from 2.4 km ${r.gone.lods.keepers}${G.errs.length ? "; " + G.errs.join(" | ") : ""}`);
        const c = why ? null : await G.p.evaluate(() => SI.into());
        check("an aircraft that flies into an old house crashes", c && c.state === "crashed" && c.x > 1 && c.x < 12, why || JSON.stringify(c));
        await G.ctx.close();
    }
    {
        const G = await open("?noepic", /\/assets\/sights\//), r = G.why ? null : await G.p.evaluate(async () => { const S = window.__sky.world.sights, on = await S.ready(60000), i = SI.look(0, 78, -446, 1.7); return { on, failed: i.failed, places: i.places, life: i.life, into: SI.into() }; });
        // (through where the house would stand and out behind it, where a palm may stop it: that is solid whether or not the house is)
        check("without their file the places are neither seen nor solid", r && !r.on && r.failed && !r.places && !r.life && (r.into.state === "fly" || /^Flew into a (palm|tree)$/.test(r.into.why)) && r.into.x < -5 && !G.errs.length, G.why || JSON.stringify(r) + (G.errs.length ? " " + G.errs.join(" | ") : ""));
        await G.ctx.close();
    }
}
async function sightsTest(browser, at, check, openGame) { await pure(check); await inGame(browser, at, check, openGame); }
module.exports = { sightsTest };

if (require.main === module) (async () => {
    const res = [], check = (n, ok, d) => { res.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}: ${d}`); }, done = () => { const bad = res.filter(r => !r).length; console.log(bad ? `${bad} of ${res.length} failed` : `all ${res.length} passed`); process.exit(bad ? 1 : 0); };
    if (process.argv.includes("--node")) { await pure(check); return done(); }
    const http = require("http"), TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".webp": "image/webp", ".glb": "model/gltf-binary" };
    const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    await new Promise(ok => srv.listen(0, ok));
    const { browser } = await require("./browser.js").gpuBrowser();
    const openGame = async (p, u) => { await p.route(/^https:\/\/fonts\./, r => r.abort()); await p.goto(u, { waitUntil: "commit" }); return p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 240000, polling: 250 }).then(() => "", e => e.message.split("\n")[0]); };
    try { await sightsTest(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame); } catch (e) { check("the tests ran", false, e.stack); }
    await browser.close(); srv.close(); done();
})();

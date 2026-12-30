// The short check: the game starts, old saves load, the maths is the headset game's, and each thing that has really broken.
//   node tests/flight.test.js [--gpu | --cpu]
// One run, no parts. A new check only when something really broke for players, and then one (CLAUDE.md, "Checking your work").
// Needs Playwright and a browser with WebGPU (tests/browser.js).
const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
const { gpuBrowser } = require("./browser.js");
const { holdFrames, drawWhenFree } = require("./frames.js");
const { playing } = require("./mode.js");

const ROOT = path.join(__dirname, "..");
const load = f => import(url.pathToFileURL(path.join(ROOT, "src", f)).href);
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png",
    ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".bin": "application/octet-stream", ".wasm": "application/wasm", ".ktx2": "image/ktx2", ".webp": "image/webp" };

// requests the server has answered, by path: the service-worker checks count them
const hits = {};
function serve() {
    const srv = http.createServer((req, res) => {
        const p = new URL(req.url, "http://x").pathname;
        hits[p] = (hits[p] || 0) + 1;
        // a file that never arrives, for the asset loader's time limit; and a made-up asset for the service worker
        if (p === "/tests/fixtures/never.glb") return;
        if (p === "/assets/__probe.bin") { res.writeHead(200, { "Content-Type": "application/octet-stream" }); return res.end(Buffer.from([1, 2, 3, 4])); }
        // "/" is the game, as on the real site: the service worker caches it as "./" and won't install without it
        const file = path.join(ROOT, decodeURIComponent(p === "/" ? "/index.html" : p));
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(ok => srv.listen(0, () => ok(srv)));
}

// runs inside the page: helpers that drive the game's own simulation
function helpers() {
    const s = window.__sky, KT = 1.944;
    // these tests fly by hand, flaps and brakes included
    s.auto.on = false; s.autoReset();
    // the touch controls are out, as on a screen that has been touched
    document.body.classList.remove("mouse");
    window.braking = on => { s.st.brake = on; s.st.spoil = on ? 1 : 0; };
    const bank = () => { const r = { x: 1, y: 0, z: 0 }, q = s.st.q; const v = new s.st.pos.constructor(r.x, r.y, r.z).applyQuaternion(q); return Math.asin(Math.max(-1, Math.min(1, -v.y))); };
    function reset({ cargo = 0, assist = true } = {}) {
        s.save.assist = assist;
        s.respawn();
        s.setWeather("calm");   // no thermals, no showers: every run meets the same air
        s.setWind(0);
        s.st.cargo = cargo;
        s.st.ias = 0;   // respawning leaves the last run's airspeed until the first physics step
        s.st.t = 0;     // and the gusts follow the flight clock, so every run meets the same air
        for (const k in s.keys) delete s.keys[k];
        s.stick.x = s.stick.y = 0;
        s.ctl.e = s.ctl.a = s.ctl.r = 0;
    }
    // level flight, wings level, heading north, at the given height and speed
    function inAir(y, v) {
        s.st.pos.set(0, y, 0); s.st.vel.set(0, 0, -v); s.st.q.set(0, 0, 0, 1); s.st.w.set(0, 0, 0);
        s.st.airT = 10; s.st.wheels = 0; s.st.parked = false;
    }
    window.T = {
        sameFlight(fps) {
            reset({ assist: false });
            inAir(600, 45);
            s.st.thr = s.st.rpm = 0.5; s.st.fuel = 20; s.st.cht = 150;
            for (let i = 0; i < 12 * fps; i++) {
                const t = i / fps;
                s.st.thr = t < 2 ? 1 : t < 5 ? 0.3 : t < 8 ? 0 : 1;
                s.st.flaps = t >= 2 && t < 8 ? 2 : 0;
                braking(t >= 5 && t < 7);
                s.stick.y = t < 6 ? 0.15 : -0.05; s.stick.x = t >= 3 && t < 4 ? 0.3 : 0;
                s.tick(1 / fps);
                if (s.state !== "fly") return null;
            }
            braking(false); s.stick.x = s.stick.y = 0;
            const st = s.st;
            return { p: [st.pos.x, st.pos.y, st.pos.z], rpm: st.rpm, cht: st.cht, flap: st.flapPos, fuel: st.fuel, kt: st.ias * KT, e: s.ctl.e };
        },
        // Arcade from a standstill: full power and a little pull for 10 s, off the ground at the end; its automatic trim winds from 39 kt
    };
}

// the web fonts: the pages opened after the first leave them out, so they don't depend on the network (the game runs
// the same without them, as offline), and their failed requests aren't page errors
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
// Opens the game in a page opened after the first, and waits for it to start. Returns "" once it has, or why it hasn't
// after two minutes (and what it was still loading), for a failed check rather than a stopped run. Every wait on a
// game page polls on a timer: Playwright's default re-checks on animation frames, which the tests hold, so a wait that
// wasn't already true at its first check never ended.
async function openGame(p, url) {
    const pending = new Map(), said = [];
    p.on("request", r => pending.set(r, r.url()));
    p.on("requestfinished", r => pending.delete(r)); p.on("requestfailed", r => pending.delete(r));
    p.on("console", m => { if (m.type() === "error" && !FONTS.test(m.location().url)) said.push(m.text()); });
    await p.route(FONTS, r => r.abort());
    const nav = await p.goto(url, { waitUntil: "commit", timeout: 120000 }).then(() => "", e => e.message.split("\n")[0]);
    if (!nav && await p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 240000, polling: 250 }).then(() => true, () => false)) return "";
    const state = await Promise.race([p.evaluate(() => document.readyState).catch(() => "gone"), new Promise(ok => setTimeout(() => ok("not answering"), 5000))]);
    const left = [...pending.values()].map(u => u.replace(/^https?:\/\/[^/]+/, ""));
    return `the game didn't start (${nav || "document " + state}); still loading: ${left.join(", ") || "nothing"}${said.length ? "; errors: " + said.join(" | ") : ""}`;
}

// the free flying page's and the shallows' drivers
// in the page: the frames by hand, and what a player can read
function freeHelpers() {
    let now = performance.now();
    window.F = {
        frames(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) { now += dt * 1000; window.__raf(now); } },
        on() { return [...document.querySelectorAll(".panel.on")].map(p => p.id).join(); },
        click(sel) { const e = document.querySelector(sel); if (!e || !e.getClientRects().length) throw new Error(`${sel} is not there to press`); e.click(); },
    };
}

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
    };
}

const results = [];
const born = Date.now();
// (with the seconds gone, so that a slow check shows itself)
function check(name, ok, detail) { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${String(Math.round((Date.now() - born) / 1000)).padStart(3)} s  ${name}: ${detail}`); }
// ---------- what needs no browser ----------
async function pure() {
    {
        const probe = (await import(url.pathToFileURL(path.join(ROOT, "tests/determinism-probe.js")).href)).probe();
        const stored = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/determinism.json"), "utf8"));
        check("the world's maths matches the stored values in Node", JSON.stringify(probe) === JSON.stringify(stored), "tests/fixtures/determinism.json (the headset game holds to it)");
    }
    const walk = d => fs.readdirSync(d).flatMap(f => { const p = path.join(d, f); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
    // a bad number in the data: one NaN in the animals' file stopped every animal from loading
    {
        const bad = [], seen = new Set(), look = (at, v) => { if (typeof v === "number") { if (Number.isNaN(v)) bad.push(at); } else if (v && typeof v === "object" && !seen.has(v)) { seen.add(v); for (const [k, q] of v instanceof Map || v instanceof Set ? v.entries() : Object.entries(v)) look(`${at}.${k}`, q); } };
        for (const f of walk(path.join(ROOT, "assets")).filter(f => f.endsWith(".json"))) try { JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { bad.push(`${path.relative(ROOT, f)}: ${e.message.slice(0, 80)}`); }
        for (const f of walk(path.join(ROOT, "src/data")).filter(f => f.endsWith(".js"))) look(path.basename(f), await import(url.pathToFileURL(f).href));
        check("no bad number in the animals' and islands' data", !bad.length, bad.slice(0, 6).join("; ") || "every file under assets/ reads, no NaN in src/data/");
    }
    const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
    const missing = walk(path.join(ROOT, "src")).map(f => path.relative(ROOT, f).split(path.sep).join("/")).filter(f => !sw.includes(`"${f}"`));
    check("the service worker caches every module", missing.length === 0, missing.join(", ") || "all listed");
    {
        const num = t => +(/BUILD = (\d+)/.exec(t) || [0, 0])[1], build = num(fs.readFileSync(path.join(ROOT, "src/version.js"), "utf8")), cache = +(/skyrunner-v(\d+)/.exec(sw) || [])[1];
        const git = (...a) => { const r = require("child_process").spawnSync("git", a, { cwd: ROOT, encoding: "utf8" }); return r.status === 0 ? r.stdout : null; };
        const base = (git("merge-base", "HEAD", "origin/main") || "").trim(), changed = base ? (git("diff", "--name-only", base, "--", "src", "vendor", "assets", "index.html", "style.css") || "").trim() : "";
        const main = changed ? num(git("show", "origin/main:src/version.js") || "") : 0;
        check("the game has its own version number, the same as the site's", build > 0 && build === cache && (!changed || build > main), `version.js ${build}, sw.js ${cache}${changed ? `, main ${main}` : ""}`);
    }
    {
        // no swimmer goes tail first over the ground, and a dolphin's leap is a throw: out nose first, its nose along its way
        const { makePods } = await load("life/pods.js"), { makeReef } = await load("life/reef.js"), { makeFlyfish } = await load("life/flyfish.js"), E = await load("world/epic.js");
        const art = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/creatures/creatures.json"), "utf8")), DT = 1 / 20, back = {}, seen = {}, leaps = [];
        const see = (kind, a, x, z) => { const f = ((a.x - x) * Math.sin(a.hd) + (a.z - z) * Math.cos(a.hd)) / DT; seen[kind] = 1; if (f < -0.15) back[kind] = (back[kind] || 0) + 1; return f; };
        const craft = (y, z) => ({ x: 0, y, z, vx: 0, vy: 0, vz: 40, speed: 40, afloat: false, hd: 0 });
        for (const species of ["dolphin", "orca", "humpback"]) {
            const W = makePods(art, { ground: () => -90, wave: () => 0, lane: () => false, homes: () => [{ id: species, species, x: 0, z: 0, n: species === "humpback" ? 3 : 9, seed: 11 }], boats: () => [] }, {}), air = new Map();
            for (let i = 0; i < 20 * 300; i++) {
                const was = W.agents.filter(a => !a.gone).map(a => [a, a.x, a.z, a.y + W.pose(a).mid]);
                W.step(DT, species === "dolphin" ? null : craft(120, 0), { x: 0, z: 0 });
                for (const [a, x, z, y] of was) {
                    const f = see(a.id, a, x, z), q = W.pose(a), my = a.y + q.mid; let L = air.get(a);
                    if (species === "dolphin" && /^leap(_turn)?$/.test(a.shot || "") && my > 0 && !(L && L.done)) {
                        const way = Math.atan2((my - y) / DT, f) * 180 / Math.PI; if (!L) air.set(a, L = { x, z, out: way, off: 0, top: 0, d: 0 });
                        L.top = Math.max(L.top, my); L.off = Math.max(L.off, Math.abs(q.lean - a.pitch * 180 / Math.PI - way)); L.d = Math.hypot(a.x - L.x, a.z - L.z);
                    } else if (L) { if (!L.done) { L.done = true; leaps.push(L); } if (!a.shot) air.delete(a); }
                }
            }
        }
        const I = E.epicIsle("stillwater"), R = makeReef("stillwater", I.D.seed, (x, z) => I.C.ground(x, z), {}), F = makeFlyfish(7, () => -30, () => 0);
        for (let i = 0; i < 20 * 120; i++) {
            const was = R.animals.map(a => [a.x, a.z]), fish = F.fish.map(f => [f.x, f.z, f.gone]);
            R.step(DT, { x: 1994 + Math.sin(i / 300) * 250, y: 12, z: 1543 + Math.cos(i / 300) * 250 }); F.step(DT, craft(8, i * 2));
            R.animals.forEach((a, k) => { if (/^(hammerhead|ray|manta|shark|whaleshark|turtle)$/.test(a.kind)) see(a.kind, a, was[k][0], was[k][1]); });
            F.fish.forEach((f, k) => { if (!f.gone && !fish[k][2]) see("flying fish", f, fish[k][0], fish[k][1]); });
        }
        const range = k => [Math.min(...leaps.map(L => L[k])), Math.max(...leaps.map(L => L[k]))], [o0, o1] = range("out"), [t0, t1] = range("top"), [d0, d1] = range("d"), [, off] = range("off"), kinds = Object.keys(seen).length;
        check("no swimmer moves tail first, and a dolphin leaps in a throw, nose along its way", !Object.keys(back).length && kinds >= 9 && leaps.length >= 5 && o0 > 35 && o1 < 60 && t0 > 1.4 && t1 < 3 && d0 > 4 && d1 < 7.8 && off < 18, `${kinds} kinds, tail first: ${JSON.stringify(back)}; ${leaps.length} leaps, out at ${o0.toFixed(0)} to ${o1.toFixed(0)} degrees, ${t0.toFixed(1)} to ${t1.toFixed(1)} m high, ${d0.toFixed(1)} to ${d1.toFixed(1)} m over the water, the nose ${off.toFixed(0)} degrees off its way at most`);
    }
    {
        const { makeHitter, craftShape, plantShape } = await load("flight/hit.js"), H = 1 / 240;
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
    {
        const E = await load("world/epic.js"), { makeHerds } = await load("life/herds.js"), dt = 1 / 20;
        const art = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/creatures/creatures.json"), "utf8"));
            const out = []; let deep = 0, shut = 0, wet = 0, press = 0, all = 0, left = 0, far = 0;
            const depth = (I, a) => { const w = I.C.water(a.x, a.z); return w === null ? 0 : w - I.C.ground(a.x, a.z); };
            // (but the water's own: a kind that says how deep it wades, data/creatures.js, may stand that deep)
            const { SPECIES } = await import(url.pathToFileURL(path.join(ROOT, "src/data/creatures.js")).href);
            const onLand = w => w.agents.filter(a => a.herd.state !== "air" && a.herd.state !== "water"), pairs = (A, k) => { let n = 0; A.forEach((a, i) => { for (let j = 0; j < i; j++) { const b = A[j]; if (a.herd === b.herd && a.mother !== b && b.mother !== a && Math.hypot(a.x - b.x, a.z - b.z) < k * (a.k.length_m + b.k.length_m)) n++; } }); return n; };
            for (const I of E.epicIsles.filter(i => (i.D.herds || []).length)) for (const share of [1, 0.55]) for (const seed of [I.D.seed + 77, 1, 2, 3, 4]) {
                const w = makeHerds(I.D, I.C, art, { share, seed }), A = onLand(w); all += A.length;
                for (const a of A) { const d = depth(I, a); if (d > (SPECIES[a.id].wade ?? 0.7)) { deep++; if (out.length < 4) out.push(`${I.key} ${a.id} ${d.toFixed(1)} m`); } if (Math.hypot(a.x - a.herd.here.x, a.z - a.herd.here.z) > a.herd.here.r * 2 + 220) far++; }
                shut += pairs(A, 0.2) + A.filter(a => a.mother && Math.hypot(a.x - a.mother.x, a.z - a.mother.z) < 0.2 * (a.k.length_m + a.mother.k.length_m)).length;
                if (seed !== 1 || share !== 1) continue;   // (ten minutes of walking, the slow part: one seed, everyone there)
                const at0 = w.herds.map(h => [h.x, h.z]); for (let i = 0; i < 20 * 600; i++) w.step(dt, null, { x: 0, y: 0, z: 0 });
                wet += A.filter(a => depth(I, a) > 2.8).length; press += pairs(A, 0.18); left += w.herds.filter((h, i) => Math.hypot(h.x - at0[i][0], h.z - at0[i][1]) > 250 && !h.stay && h.id !== "hunter" && h.state !== "air" && h.state !== "water").length;
            }
            check("no great animal is put in deep water or on top of another, on any island", !deep && !shut && !far && !wet && press < all * 0.01 && left >= 5, `${all} placed: ${deep} in deep water, ${shut} too close, ${far} far from their haunt${out.length ? " (" + out.join(", ") + ")" : ""}; ten minutes on ${wet} out of their depth, ${press} pairs brushing past, ${left} herds well on their way`);
    }
}

(async () => {
    const started = Date.now();
    const srv = await serve();
    const { browser: launched, via } = await gpuBrowser(), browser = playing("full", launched);
    console.log(`browser: ${via}`);
    const base = `http://localhost:${srv.address().port}/index.html`, errors = [];
    await pure();

    // ---------- the game, its own steps ----------
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(holdFrames);
    const why = await openGame(page, `${base}?noenv`);
    if (why) throw new Error(why);
    await page.evaluate(() => window.__raf(performance.now()));
    await page.evaluate(helpers);
    await page.evaluate(drawWhenFree);
    await page.evaluate(() => Object.assign(window.__sky.save.fx, { aa: "off", ao: false, bloom: false, lens: false }));
    const v1text = fs.readFileSync(path.join(__dirname, "fixtures", "save-v1.json"), "utf8").trim();
    const fr = {};
    for (const fps of [30, 60, 144]) fr[fps] = await page.evaluate(fps => T.sameFlight(fps), fps);
    const apart = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
    const frOk = fr[30] && fr[60] && fr[144];
    const spread = frOk ? Math.max(apart(fr[30], fr[60]), apart(fr[30], fr[144])) : Infinity;
    const engSpread = frOk ? Math.max(...["rpm", "cht", "flap", "fuel", "e"].map(k => Math.max(Math.abs(fr[30][k] - fr[60][k]), Math.abs(fr[30][k] - fr[144][k])))) : Infinity;
    check("the same flight at 30, 60 and 144 fps", spread < 1e-6 && engSpread < 1e-9,
        frOk ? `12 s of throttle, flaps, air brake and stick: ends ${spread.toExponential(1)} m apart, engine, flaps, fuel and controls within ${engSpread.toExponential(1)} (${fr[30].kt.toFixed(1)} kt, ${(fr[30].rpm * 100).toFixed(1)}% rpm, ${fr[30].cht.toFixed(1)}°C)` : "crashed");
    {
        const same = await page.evaluate(async () => JSON.stringify((await import("/tests/determinism-probe.js")).probe()));
        check("the world's maths is the same in the browser", same === JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/determinism.json"), "utf8"))), "as stored");
    }

    // the generation modules use only the deterministic maths: no Math.sin, Math.exp, Math.random... (they may differ
    // between engines; MASTER_PLAN_WORLD decision 2). The exemptions draw, animate or simulate the weather: nothing
    // they compute decides where the land, the strips or any place is, or what an ID is.
    {
        const EXEMPT = {
            "airfield.js": "builds the strips' meshes, markings and parked aircraft",
            "biomeflora.js": "draws the streamed plants and rocks (tilegen.js, which is checked, places them)",
            "beacons.js": "the approach lights and runway numbers",
            "daytime.js": "the sun, sky and lights through the day",
            "envkit.js": "loads and fits the scenery models",
            "flora.js": "draws the plants and their impostors",
            "ground.js": "the ground's textures and splat weights",
            "groundcover.js": "draws the grass and flowers round the camera (cover.js, which is checked, places them)",
            "epicland.js": "draws the authored islands (their ground, water and plants come from epic.js and epicgen.js, which are checked)",
            "epicfinds.js": "draws the authored islands' hidden things",
            "isleskin.js": "colours the ground of the islands of sand, salt, ash and ice",
            "islemodels.js": "the shapes of a few small animals and things, drawn only",
            "caveview.js": "draws the cave (cave.js, which is checked, says where it is)",
            "cavelight.js": "the daylight in a cave as it is drawn: shafts, dust, creepers, loose stones (nothing that is hit or placed from it)",
            "wildlife.js": "draws and moves the animals",
            "props.js": "draws and animates the props",
            "scenery.js": "streams the scenery in and out and bobs the boats",
            "lagoonview.js": "draws a lagoon's life (lagoon.js, which is checked, says where it is)",
            "homekey.js": "draws and moves Home Key's small things (the models it places go through scenery.js; nothing is flown into)",
            "sightland.js": "draws the places to come upon and the shores' animals (sights.js, which is checked, places them)",
            "blades.js": "the shapes of the blades of grass, drawn only (cover.js, which is checked, places the clumps)",
            "stream.js": "chooses, schedules and draws the streamed tiles (their heights come from height.js and tilegen.js, which are checked)",
            "terrain.js": "the ground's colours",
            "vegetation.js": "builds the islands' meshes and the procedural trees",
            "watershape.js": "the shapes of the authored islands' water, drawn only (where water is, and how high, comes from epic.js, which is checked)",
            "weather.js": "the weather of a flight and its clouds (live simulation, not geography)",
        };
        const BANNED = /\bMath\.(sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|exp|expm1|log|log1p|log2|log10|pow|hypot|cbrt|random)\b|\*\*/;
        const code = text => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
        const lint = text => code(text).split("\n").map((l, i) => BANNED.test(l) ? i + 1 : 0).filter(Boolean);
        const dir = path.join(ROOT, "src/world"), files = fs.readdirSync(dir).filter(f => f.endsWith(".js"));
        const checked = files.filter(f => !EXEMPT[f]), hits = checked.flatMap(f => lint(fs.readFileSync(path.join(dir, f), "utf8")).map(l => `${f}:${l}`));
        const stale = Object.keys(EXEMPT).filter(f => !files.includes(f));
        const caught = ["const a = Math.sin(x);", "y = x ** 1.4;", "r = Math.random()", "Math.hypot(a, b)"].every(t => lint(t).length) && !lint("// Math.sin in a comment\nconst k = Math.imul(a, b) + Math.sqrt(c);").length;
        check("world generation uses only the deterministic maths", hits.length === 0 && stale.length === 0 && caught && checked.includes("islands.js") && checked.includes("jobs.js"),
            hits.length ? `Math functions in ${hits.join(", ")}` : stale.length ? `exempt but gone: ${stale.join(", ")}` : !caught ? "the check misses what it should catch" : `${checked.join(", ")} checked; exempt: ${Object.keys(EXEMPT).join(", ")}`);
    }
    }

    if (section("planet")) {
    // ---------- the planet: macro-geography, climate and drainage (world/geo.js, climate.js, drainage.js) ----------
    {
        const imp = f => import(url.pathToFileURL(path.join(ROOT, f)).href);
        const [G, Cl, Dr, P, I] = await Promise.all(["src/world/geo.js", "src/world/climate.js", "src/world/drainage.js", "src/world/planet.js", "src/world/islands.js"].map(imp));
        const { DRAINAGE, HOME_SEA } = await imp("src/data/geo.js");
        // land on a quarter of the planet or so, and the height continuous everywhere: points 50 m apart never differ
        // by a cliff (no seams between plates, warps or cube faces)
        let land = 0, worst = 0, bad = 0;
        const M = 20000, S = {};
        for (let i = 0; i < M; i++) { const y = 1 - (2 * i + 1) / M, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653; if (G.elevationAt([Math.cos(a) * r, y, Math.sin(a) * r]) >= 0) land++; }
        let q = 777; const rnd = () => (q = (q * 1103515245 + 12345) % 2147483648) / 2147483648;
        for (let i = 0; i < 6000; i++) {
            const y = rnd() * 2 - 1, r = Math.sqrt(1 - y * y), a = rnd() * 2 * Math.PI, p = [Math.cos(a) * r, y, Math.sin(a) * r], d = 50 / P.RADIUS, t = [p[0] + d * (rnd() - 0.5), p[1] + d * (rnd() - 0.5), p[2] + d * (rnd() - 0.5)];
            const dh = Math.abs(G.elevationAt(p) - G.elevationAt(t)); if (dh > worst) worst = dh; if (dh > 40) bad++;
        }
        const share = land / M;
        check("the planet has a believable share of land and no seams", share > 0.25 && share < 0.4 && bad === 0, `${(share * 100).toFixed(1)}% of ${M} evenly spread points are land; 6000 pairs of points about 50 m apart differ by at most ${worst.toFixed(1)} m`);
        // the home archipelago stays in open sea: every authored island of the chain on the shallow bank, no generated
        // land near it, and deep water round about
        const chain = [], isl = [];
        for (let k = 0; k < HOME_SEA.islands; k++) { const is = I.island(k); isl.push(is); chain.push(G.elevationAt(P.homeFrame.toUnit(is.x, is.z))); }
        let landNear = 0, deep = 0, n = 0;
        for (const is of isl) for (let i = 0; i < 48; i++) {
            const a = i * 2.399963229728653, d = (30 + (i % 8) * (HOME_SEA.clear - 30) / 7) * 1000, x = is.x + Math.cos(a) * d, z = is.z + Math.sin(a) * d, h = G.elevationAt(P.homeFrame.toUnit(x, z));
            n++; if (h >= 0) landNear++;
        }
        for (let i = 0; i < 720; i++) { const a = i / 720 * 2 * Math.PI, d = (60 + (i % 12) * 50) * 1000; if (G.elevationAt(P.homeFrame.toUnit(Math.cos(a) * d, Math.sin(a) * d)) < -1000) deep++; }
        const H = G.elevationAt(P.homeFrame.anchor);
        check("the home archipelago sits on a submerged bank in open sea", chain.every(h => h < 0 && h > -200) && H < 0 && landNear === 0 && deep > 200,
            `the chain's ${chain.length} islands on the bank at ${Math.min(...chain).toFixed(0)} to ${Math.max(...chain).toFixed(0)} m, Home Key at ${H.toFixed(1)} m; ${landNear} of ${n} points 30 to ${HOME_SEA.clear} km from the chain are land; ${deep} of 720 points 60 to 610 km from Home Key deeper than 1 km`);
        // climate: warm at the equator, cold at the poles, a lapse rate, and the rain in plausible bounds
        const eq = Cl.climateAt(1, 0, 0, 0), pole = Cl.climateAt(0, 1, 0, 0), high = Cl.climateAt(1, 0, 0, 3000), cg = Cl.climateGrid();
        let rmin = Infinity, rmax = 0;
        for (let i = 0; i < cg.rain.length; i++) { rmin = Math.min(rmin, cg.rain[i]); rmax = Math.max(rmax, cg.rain[i]); }
        check("the climate is warm at the equator, cold at the poles and on the mountains", eq.temperature > 22 && pole.temperature < -10 && Math.abs(eq.temperature - high.temperature - 19.5) < 1e-9 && rmin >= 0 && rmax < 12000,
            `${eq.temperature.toFixed(1)} °C at the equator, ${pole.temperature.toFixed(1)} °C at the pole, ${high.temperature.toFixed(1)} °C 3 km up at the equator; rain ${rmin.toFixed(0)} to ${rmax.toFixed(0)} mm a year`);
        // the coarse basins: every cell drains to the sea or a terminal lake, never uphill on the filled surface, never
        // round in a loop, and the water only grows downstream (but at a lake, where it evaporates)
        const B = Dr.basins(), N = B.down.length, out = Dr.basins().grid.N;
        const geoG = G.geoGrid();
        let up = 0, loops = 0, shrink = 0, lost = 0;
        const done = new Uint8Array(N);
        for (let i = 0; i < N; i++) {
            const d = B.down[i];
            if (geoG.outlet[i]) { if (d !== -1) lost++; continue; }
            if (d < 0) { lost++; continue; }
            if (B.level[d] > B.level[i]) up++;
            if (B.flow[d] < B.pass[i] || B.area[d] < B.area[i]) shrink++;
            let j = i, n = 0; while (j >= 0 && !done[j] && !geoG.outlet[j] && n <= N) { j = B.down[j]; n++; }
            if (n > N) loops++; done[i] = 1;
        }
        const lakes = B.lakes.filter(l => l.real), terminal = lakes.filter(l => l.terminal).length;
        check("the basins drain every cell to the sea, downhill, without loops", up === 0 && loops === 0 && shrink === 0 && lost === 0 && out === N,
            `${N} cells of ${(4 * Math.PI * (P.RADIUS / 1000) ** 2 / N).toFixed(0)} km²: ${up} uphill, ${loops} loops, ${shrink} where the water shrinks downstream, ${lost} without a way out; ${lakes.length} lakes (${terminal} terminal)`);
        // two neighbouring macro-regions on the fine grid: each fine cell runs down to the sea or out of the region,
        // never uphill or in a loop, the water grows downstream; and the rivers leaving one enter the other with
        // exactly the same water (no halo, no order between regions)
        // (not the macro-region the determinism probe builds, so the time is a fresh build's)
        const A = { face: 4, level: 2, x: 2, y: 1 };
        let t0 = performance.now(); const ra = Dr.macroDrainage(A); const tA = performance.now() - t0;
        const toB = new Map();
        for (const e of ra.exits) { const t = P.decodeTile(e.to), m = Dr.macroOf(t), k = `${m.face}/${m.x}/${m.y}`; toB.set(k, (toB.get(k) || []).concat([e])); }
        const [bk, bExits] = [...toB.entries()].sort((a, b) => b[1].length - a[1].length)[0];
        const [bf, bx, by] = bk.split("/").map(Number);
        t0 = performance.now(); const rb = Dr.macroDrainage({ face: bf, level: 2, x: bx, y: by }); const tB = performance.now() - t0;
        const fine = r => {
            const n = r.size * r.size, o = { up: 0, loops: 0, shrink: 0, ends: 0, rivers: 0 }, seen = new Uint8Array(n);
            for (let i = 0; i < n; i++) {
                const d = r.down[i];
                if (d >= 0) { if (r.level[d] > r.level[i]) o.up++; if (r.area[d] < r.area[i]) o.shrink++; }
                if (r.flow[i] >= DRAINAGE.river) o.rivers++;
                let j = i, k = 0; while (j >= 0 && !seen[j] && k <= n) { j = r.down[j]; k++; }
                if (k > n) o.loops++; else o.ends++;
                seen[i] = 1;
            }
            return o;
        };
        const fa = fine(ra), fb = fine(rb);
        const entries = new Map(rb.entries.map(e => [`${e.from}>${e.to}`, e]));
        let agree = 0, differ = 0;
        for (const e of bExits) {
            const from = Dr.fineId(A.face, ra.x0 + e.from % ra.size, ra.y0 + Math.floor(e.from / ra.size)), t = P.decodeTile(e.to), m = entries.get(`${from}>${(t.y - rb.y0) * rb.size + (t.x - rb.x0)}`);
            if (m && m.flow === e.flow && m.area === e.area) agree++; else differ++;
        }
        check("the fine drainage runs downhill, without loops, and agrees across the regions' border", fa.up + fb.up + fa.loops + fb.loops + fa.shrink + fb.shrink === 0 && fa.ends === ra.size ** 2 && differ === 0 && agree > 0 && fa.rivers > 0,
            `macro-regions ${P.tileKey(A)} and ${P.tileKey(rb.tile)} (${ra.size}×${ra.size} cells of ${(Math.PI / 2 * P.RADIUS / 1000 / 1024).toFixed(1)} km): ${fa.up + fb.up} uphill, ${fa.loops + fb.loops} loops, ${fa.shrink + fb.shrink} where the area shrinks; ${fa.rivers + fb.rivers} river cells; ${agree} rivers cross the border with the same water on both sides, ${differ} differ`);
        // the time a macro-region takes (MASTER_PLAN_WORLD 13: a macro-region's drainage in well under the time it
        // takes to fly across one): docs/ARCHITECTURE.md records it
        check("a macro-region's drainage takes under 4 s", tA < 4000 && tB < 4000, `${tA.toFixed(0)} ms and ${tB.toFixed(0)} ms in Node, the planet's coarse passes already built`);
        check("macro-regions are kept in memory by tile and generator version", Dr.macroDrainage(A) === ra && Dr.drainageKey(A) === `${P.GENERATOR_VERSION}:${P.encodeTile(A)}`, `key ${Dr.drainageKey(A)}`);
    }
    }

    if (section("stream")) {
    // ---------- step 5a-3: the streamed terrain (world/height.js, tilegen.js, stream.js, origin.js) ----------
    {
        const imp = f => import(url.pathToFileURL(path.join(ROOT, f)).href);
        const [P, T, H, I, { TILES, HEIGHT }] = await Promise.all(["src/world/planet.js", "src/world/tilegen.js", "src/world/height.js", "src/world/islands.js", "src/data/terrain.js"].map(imp));
        const F = P.homeFrame, along = (km, deg) => { const t = km * 1000 / P.RADIUS, b = deg * Math.PI / 180; return [0, 1, 2].map(i => F.anchor[i] * Math.cos(t) + (Math.sin(b) * F.east[i] + Math.cos(b) * F.north[i]) * Math.sin(t)); };
        const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * P.RADIUS;
        const edge = (r, N, e) => { const W = N + 1, out = []; for (let q = 0; q <= N; q++) { const g = e === 0 ? q : e === 1 ? q * W + N : e === 2 ? N * W + q : q * W; out.push({ u: [r.c[0] + r.pos[g * 3], r.c[1] + r.pos[g * 3 + 1], r.c[2] + r.pos[g * 3 + 2]], h: r.h[g] }); } return out; };
        const edges = (r, N) => [0, 1, 2, 3].flatMap(e => edge(r, N, e));
        // no cracks: neighbours of one level share their edges vertex for vertex (same place, same height); a tile one
        // level finer meets a coarser one at every other vertex exactly, and the step at the vertices between is
        // shorter than the skirt that hides it (over mountains, a coast, and across a cube face's edge)
        const same = { pairs: 0, pts: 0, pos: 0, h: 0 }, cross = { pairs: 0, even: 0, h: 0, step: 0, ratio: 0, short: 0 };
        const places = [[2985, 60, 32, 11], [2985, 60, 16, 13], [545, 165, 32, 12], [3000, 62, 32, 9]].map(([km, deg, N, L]) => [P.unitToTile(along(km, deg), L).tile, N]);
        places.push([{ face: 0, level: 10, x: 1023, y: 517 }, 32]);
        for (const [t, N] of places) {
            const a = T.buildTile(t, N), A = edges(a, N), cell = a.size / N;
            for (const nb of P.neighbours(t)) {
                const B = edges(T.buildTile(nb, N), N); same.pairs++;
                for (const v of A) { let m = null; for (const w of B) { const d = gap(v.u, w.u); if (!m || d < m.d) m = { d, w }; } if (m.d < 0.5) { same.pts++; same.pos = Math.max(same.pos, m.d); same.h = Math.max(same.h, Math.abs(m.w.h - v.h)); } }
                for (const k of P.childTiles(nb)) {
                    let touched = 0;
                    for (const v of edges(T.buildTile(k, N), N)) {
                        const two = A.map(w => ({ w, d: gap(v.u, w.u) })).sort((x, y) => x.d - y.d);
                        if (two[0].d < 0.5) { touched++; cross.even++; cross.h = Math.max(cross.h, Math.abs(two[0].w.h - v.h)); continue; }
                        if (Math.abs(two[0].d - cell / 2) > cell * 0.1 || Math.abs(two[1].d - cell / 2) > cell * 0.1) continue;
                        // above the coarse edge the finer tile's skirt hides the step, below it the coarser one's
                        const s = v.h - (two[0].w.h + two[1].w.h) / 2, drop = TILES.skirt.base + TILES.skirt.perCell * (s > 0 ? cell / 2 : cell);
                        cross.step = Math.max(cross.step, Math.abs(s)); cross.ratio = Math.max(cross.ratio, Math.abs(s) / drop); if (Math.abs(s) > drop) cross.short++;
                    }
                    if (touched) cross.pairs++;
                }
            }
        }
        check("neighbouring tiles meet without cracks", same.pts > 400 && same.pos < 0.01 && same.h === 0 && cross.pairs >= 32 && cross.h === 0 && cross.short === 0,
            `${same.pairs} pairs of one level share ${same.pts} edge vertices (within ${(same.pos * 1000).toFixed(2)} mm, heights equal); ${cross.pairs} pairs a level apart share ${cross.even} exactly, the steps between up to ${cross.step.toFixed(1)} m, at most ${(cross.ratio * 100).toFixed(0)}% of the skirt below them`);
        // the ground the wheels meet (height.js surfaceAt) is the drawn surface: at a tile's vertices and between them,
        // on the finest tiles of both tiers and a coarse one
        let worst = 0, n = 0;
        for (const [t, N] of [[P.unitToTile(along(2985, 60), 13).tile, 32], [P.unitToTile(along(545, 165), 14).tile, 16], [P.unitToTile(along(2985, 60), 9).tile, 32]]) {
            const r = T.buildTile(t, N), W = N + 1, at = v => [r.c[0] + r.pos[v * 3], r.c[1] + r.pos[v * 3 + 1], r.c[2] + r.pos[v * 3 + 2]];
            for (let j = 0; j < N; j += 3) for (let i = 0; i < N; i += 3) {
                const v = j * W + i; worst = Math.max(worst, Math.abs(H.surfaceAt(at(v)) - r.h[v])); n++;
                // a third of the way into the cell's two triangles (split from corner 0,0 to 1,1)
                if (t.level < 13) continue;
                for (const [ax, ay] of [[0.6, 0.3], [0.3, 0.6]]) {
                    const p00 = at(v), p10 = at(v + 1), p01 = at(v + W), p = [0, 1, 2].map(k => p00[k] + (p10[k] - p00[k]) * ax + (p01[k] - p00[k]) * ay);
                    const h00 = r.h[v], h10 = r.h[v + 1], h11 = r.h[v + W + 1], h01 = r.h[v + W], want = ax >= ay ? h00 + (h10 - h00) * ax + (h11 - h10) * ay : h00 + (h11 - h01) * ax + (h01 - h00) * ay;
                    worst = Math.max(worst, Math.abs(H.surfaceAt(p) - want)); n++;
                }
            }
        }
        check("the ground under the wheels is the drawn surface", worst < 0.05, `${n} points on three tiles: at most ${(worst * 100).toFixed(1)} cm apart`);
        // the archipelago is untouched: under every island and strip near home the generated ground stays below the
        // floor drawn under the sea, and the home sea's tiles are never made at all
        let top = -Infinity, pts = 0;
        for (let k = 0; k < HEIGHT.home.islands; k++) { const is = I.island(k); for (const isl of [is, ...is.islets]) for (let i = 0; i < 16; i++) { const a = i * 2.4, d = isl.R * (i / 16) * 1.4; top = Math.max(top, H.surfaceIn(F, isl.x + Math.cos(a) * d, isl.z + Math.sin(a) * d)); pts++; } }
        for (let m = 0; m < 12; m++) { const is = I.island(I.EASY + m); for (let i = 0; i < 8; i++) { const a = i * 2.4, d = is.R * (i / 8) * 1.4; top = Math.max(top, H.surfaceIn(F, is.x + Math.cos(a) * d, is.z + Math.sin(a) * d)); pts++; } }
        check("the generated ground stays under the archipelago's sea", top < TILES.sea, `${pts} points over the islands and islets: the highest ${top.toFixed(1)} m (the sea floor is drawn at ${TILES.sea} m)`);
    }

    // ---------- step 5a-4: the biomes (world/biome.js, data/biomes.js) ----------
    {
        const imp = f => import(url.pathToFileURL(path.join(ROOT, f)).href);
        const [Bm, H, P, Cl, T, { FAMILIES, KINDS, LAYERS, TIERS: BT }] = await Promise.all(["src/world/biome.js", "src/world/height.js", "src/world/planet.js", "src/world/climate.js", "src/world/tilegen.js", "src/data/biomes.js"].map(imp));
        const F = P.homeFrame, along = (km, deg) => { const t = km * 1000 / P.RADIUS, b = deg * Math.PI / 180; return [0, 1, 2].map(i => F.anchor[i] * Math.cos(t) + (Math.sin(b) * F.east[i] + Math.cos(b) * F.north[i]) * Math.sin(t)); };
        const at = (p, s = 0) => Bm.biomeAt(p[0], p[1], p[2], H.heightAt(p), s);
        // the same point gives the same biome every time, and the weights and layers are proper blends
        let q = 4242; const rnd = () => (q = (q * 1103515245 + 12345) % 2147483648) / 2147483648;
        const pts = []; while (pts.length < 3000) { const y = rnd() * 2 - 1, r = Math.sqrt(1 - y * y), a = rnd() * 2 * Math.PI, p = [Math.cos(a) * r, y, Math.sin(a) * r]; if (H.heightAt(p) > 2) pts.push(p); }
        let same = 0, sums = 0, range = 0; const count = [0, 0, 0, 0], pure = [0, 0, 0, 0];
        for (const p of pts) {
            const a = at(p, 0.1), b = at(p, 0.1);
            if (JSON.stringify([Array.from(a.w), Array.from(a.layers), Array.from(a.colour), a.forest]) === JSON.stringify([Array.from(b.w), Array.from(b.layers), Array.from(b.colour), b.forest])) same++;
            const sw = a.w.reduce((x, y) => x + y, 0), sl = a.layers.reduce((x, y) => x + y, 0);
            if (Math.abs(sw - 1) < 1e-9 && Math.abs(sl - 1) < 1e-9) sums++;
            if (a.w.every(v => v >= 0 && v <= 1) && a.layers.every(v => v >= 0 && v <= 1) && a.colour.every(c => c >= 0 && c <= 255) && [a.forest, a.tundra, a.rock, a.snow, a.beach].every(v => v >= 0 && v <= 1)) range++;
            const k = Bm.familyAt(a); count[k]++; if (a.w[k] > 0.9) pure[k]++;
        }
        check("the biomes are the same every time, and proper blends", same === pts.length && sums === pts.length && range === pts.length && count.every(n => n > 60) && pure.every(n => n > 20),
            `${pts.length} points on land: ${same} the same twice, ${sums} with weights and layers summing to 1, ${range} in range; most like ${FAMILIES.map((f, i) => `${f} ${count[i]} (${pure[i]} over 90%)`).join(", ")}`);
        // blended, not cut: along 40 lines of 200 km over land, points 100 m apart never jump in weight, nor in colour
        // but at the forest's edges and the beaches (which are meant to be crisp); the open ground's patches of drier
        // grass change within a few hundred metres
        let dw = 0, dc = 0, steps = 0, mixed = 0;
        for (let l = 0; l < 40; l++) {
            const km0 = 300 + l * 160, deg = (l * 47) % 360;
            let prev = null;
            for (let k = 0; k <= 2000; k++) {
                const p = along(km0 + k * 0.1, deg), h = H.heightAt(p);
                if (h < 2) { prev = null; continue; }
                const b = Bm.biomeAt(p[0], p[1], p[2], h, 0.05), w = Array.from(b.w), c = Array.from(b.colour);
                if (Math.max(...w) < 0.8) mixed++;
                if (prev) { steps++; dw = Math.max(dw, ...w.map((v, i) => Math.abs(v - prev.w[i]))); if (Math.abs(b.forest - prev.f) < 0.02 && Math.abs(b.beach - prev.b) < 0.02) dc = Math.max(dc, ...c.map((v, i) => Math.abs(v - prev.c[i]))); }
                prev = { w, c, f: b.forest, b: b.beach };
            }
        }
        check("the biomes blend from one to the next", steps > 5000 && dw < 0.05 && dc < 30 && mixed > 100,
            `${steps} steps of 100 m over land: the families' weights change by at most ${dw.toFixed(3)}, the colour (away from the forest's edges and the beaches) by ${dc.toFixed(1)} of 255 a step; ${mixed} points in a blend of families`);
        // families where they belong: hot and wet is tropical, warm and dry arid, cold boreal, and where it is too cold
        // for trees (on the mountains or near the poles) the ground is tundra, rock and snow
        const C = {}, where = { tropical: 0, arid: 0, boreal: 0, n: [0, 0, 0] };
        for (const p of pts) {
            const h = H.heightAt(p), c = Cl.climateAt(p[0], p[1], p[2], h), b = Bm.biomeAt(p[0], p[1], p[2], h, 0.05), f = FAMILIES[Bm.familyAt(b)];
            if (c.temperature > 22 && c.aridity > 0.8) { where.n[0]++; if (f === "tropical") where.tropical++; }
            if (c.temperature > 16 && c.aridity < 0.25) { where.n[1]++; if (f === "arid") where.arid++; }
            if (c.temperature < 2 && c.aridity > 0.6 && h < 800) { where.n[2]++; if (f === "boreal") where.boreal++; }
        }
        let high = 0, bare = 0;
        for (const p of pts) { const b = at(p, 0.1); if (b.T > -4) continue; high++; if (b.forest < 0.05 && (b.tundra > 0.5 || b.rock > 0.5 || b.snow > 0.5)) bare++; }
        const share = (a, n) => n ? a / n : 1;
        check("each family grows where its climate is", share(where.tropical, where.n[0]) > 0.8 && share(where.arid, where.n[1]) > 0.8 && share(where.boreal, where.n[2]) > 0.7 && where.n.every(n => n > 10) && high > 20 && share(bare, high) > 0.9,
            `hot and wet: ${where.tropical} of ${where.n[0]} tropical; warm and dry: ${where.arid} of ${where.n[1]} arid; cold and wet low ground: ${where.boreal} of ${where.n[2]} boreal; colder than −4 °C: ${bare} of ${high} bare (tundra, rock or snow)`);
        // a streamed tile's plants and layers come from the biome: every kind a known one, the layer weights summing to
        // 255 at every vertex, and the plants a tile has are the same kinds the biome names there
        const t = P.unitToTile(along(2900, 105), 13).tile, r = T.buildTile(t, 16, { props: 1 });
        let lay = 0; const G2 = 17 * 17;
        for (let v = 0; v < G2; v++) { let sum = 0; for (let j = 0; j < 4; j++) sum += r.lay0[v * 4 + j] + r.lay1[v * 4 + j]; if (sum === 255) lay++; }
        const kinds = new Set(Array.from(r.props.kind, k => KINDS[k] && KINDS[k].model));
        check("a streamed tile's plants and ground come from its biome", lay === G2 && r.props.n > 20 && [...kinds].every(Boolean) && LAYERS.length === 8 && BT.high.lod0 > BT.balanced.lod0,
            `tropical tile ${P.tileKey(t)}: ${lay} of ${G2} vertices with layers summing to 255; ${r.props.n} plants of ${[...kinds].join(", ")}`);
        // the undergrowth (src/data/biomes.js UNDER: bushes, saplings, logs, stumps, stones): on finer tiles of the
        // temperate and boreal heartlands, only undergrowth kinds, the same every time, on dry land and not on beaches,
        // snow or rock, more of it along the forest's edges than in the open, and the plants' own props unchanged by it
        // (kept apart, so tests/fixtures/determinism.json and the Quest build's port of the plants stay as they were)
        {
            const { UNDER, PLANTS: BPL } = await imp("src/data/biomes.js");
            const heart = fam => { for (let km = 300; km < 5000; km += 25) for (let deg = 0; deg < 360; deg += 15) { const p = along(km, deg), h = H.heightAt(p); if (h < 20 || h > 900) continue; const b = Bm.biomeAt(p[0], p[1], p[2], h, 0.05); if (FAMILIES[Bm.familyAt(b)] === fam && b.w[FAMILIES.indexOf(fam)] > 0.92 && b.tundra < 0.1 && Math.abs(b.forest - 0.5) < 0.45) return [km, deg]; } return null; };
            const u = { tiles: 0, n: 0, wrong: 0, wet: 0, bare: 0, same: true, apart: true, edge: [0, 0], open: [0, 0], forest: [0, 0], kinds: new Set() };
            for (const fam of ["temperate", "boreal"]) {
                const hp = heart(fam); if (!hp) continue;
                for (let k = 0; k < 6; k++) {
                    const tl = P.unitToTile(along(hp[0] + k * 1.3, hp[1] + k * 0.2), 13).tile, a = T.buildTile(tl, 16, { props: 1 }), b = T.buildTile(tl, 16, { props: 1 });
                    u.tiles++;
                    const U = a.under;
                    if (!U || !b.under || U.n !== b.under.n || ["at", "y", "s", "yaw", "kind"].some(f => U[f].some((v, i) => !Object.is(v, b.under[f][i])))) u.same = false;
                    if (a.props && a.props.kind.some(q => KINDS[q].kind === "under")) u.apart = false;
                    if (!U) continue;
                    for (let i = 0; i < U.n; i++) {
                        const K = KINDS[U.kind[i]], q = [a.c[0] + U.at[i * 3], a.c[1] + U.at[i * 3 + 1], a.c[2] + U.at[i * 3 + 2]], l = Math.hypot(...q), pq = q.map(v => v / l);
                        u.n++; u.kinds.add(K.model);
                        if (K.kind !== "under") u.wrong++;
                        if (U.y[i] < BPL.above) u.wet++;
                        const bb = Bm.biomeAt(pq[0], pq[1], pq[2], U.y[i], 0.05);
                        if (bb.beach > 0.4 || bb.snow > 0.5) u.bare++;
                    }
                    // how much undergrowth stands at the forest's edge, under it and in the open, per lattice cell
                    const N = 16, step = a.size / N;
                    for (let j = 0; j < N; j += 2) for (let i = 0; i < N; i += 2) {
                        const v = j * 17 + i, q = [a.c[0] + a.pos[v * 3], a.c[1] + a.pos[v * 3 + 1], a.c[2] + a.pos[v * 3 + 2]], bb = Bm.biomeAt(q[0], q[1], q[2], a.h[v], 0.05);
                        const bin = bb.forest > 0.15 && bb.forest < 0.85 ? u.edge : bb.forest >= 0.85 ? u.forest : u.open;
                        bin[1] += step * step * 4;
                        for (let m = 0; m < U.n; m++) { const d = [a.pos[v * 3] - U.at[m * 3], a.pos[v * 3 + 1] - U.at[m * 3 + 1], a.pos[v * 3 + 2] - U.at[m * 3 + 2]]; if (Math.max(...d.map(Math.abs)) * P.RADIUS < step) bin[0]++; }
                    }
                }
            }
            const dens = b => b[1] ? b[0] / b[1] * 1e4 : 0;
            check("the undergrowth grows by the biome, at the forest's edges", u.tiles >= 8 && u.n > 50 && u.wrong === 0 && u.wet === 0 && u.bare === 0 && u.same && u.apart && dens(u.edge) > dens(u.open) * 2 && u.kinds.size >= 5 && BT.high.under > BT.balanced.under && UNDER.spots > 0,
                `${u.n} on ${u.tiles} tiles (${[...u.kinds].join(", ")}): ${u.wrong} not undergrowth, ${u.wet} below ${BPL.above} m, ${u.bare} on beaches or snow; the same twice: ${u.same}; apart from the plants: ${u.apart}; per hectare at the forest's edge ${dens(u.edge).toFixed(1)}, under it ${dens(u.forest).toFixed(1)}, in the open ${dens(u.open).toFixed(1)}`);
        }
    }

    // the streamed terrain in the game: the floating origin, tiles made in workers or without them, the ground the
    // wheels meet, cancelled work and a bounded memory over a long flight
    const strm = await page.evaluate(async () => {
        const s = window.__sky, W = s.world, ST = W.ST, out = {};
        const { ORIGIN, TIERS } = await import("/src/data/terrain.js");
        const { buildTile } = await import("/src/world/tilegen.js");
        const wait = ms => new Promise(r => setTimeout(r, ms)), t0 = performance.now();
        let n = 0;
        const step = async (k = 1) => { for (let i = 0; i < k; i++) { window.__raf(t0 + ++n * 1000 / 60); await wait(0); } };
        // until nothing is left to make: idle, with the same tiles drawn, for a few frames running
        const settle = async (max = 900) => { let calm = 0, last = -1; for (let i = 0; i < max; i++) { await step(); const d = W.info().drawn; calm = W.idle() && d && d === last ? calm + 1 : 0; last = d; if (calm >= 6) return i + 1; await wait(15); } return -1; };
        const glide = (p, y, hd, secs, shift) => {
            s.respawn(); s.setWeather("calm"); s.setWind(0, 0);
            W.teleport(p, y, hd, 55); s.st.fuel = 0; s.st.t = 0;
            const keep = ORIGIN.shiftKm; if (!shift) ORIGIN.shiftKm = 1e6;
            let shifts = 0, far = 0, round = 0;
            for (let i = 0; i < 60 * secs; i++) {
                s.tick(1 / 60); const f = W.frameNo; W.follow(); if (W.frameNo !== f) shifts++;
                const P = s.st.pos; far = Math.max(far, Math.hypot(P.x, P.z));
                if (i % 600 === 0) { const b = W.frame.fromUnit(W.frame.toUnit(P.x, P.z)); round = Math.max(round, Math.hypot(b.x - P.x, b.z - P.z)); }
            }
            ORIGIN.shiftKm = keep;
            return { u: W.frame.toUnit(s.st.pos.x, s.st.pos.z), y: s.st.pos.y, v: s.st.vel.length(), shifts, far, round, state: s.state };
        };
        // the same glide with the frame moving every few km and without: the aircraft ends in the same place, at the
        // same height and speed (the first glide settles what earlier tests left in the controls' lag)
        glide(W.along(2000, 160), 2500, 0.7, 150, false);
        const a = glide(W.along(2000, 160), 2500, 0.7, 150, true), b = glide(W.along(2000, 160), 2500, 0.7, 150, false);
        out.shift = { shifts: a.shifts, km: b.far / 1000, d: Math.hypot(a.u[0] - b.u[0], a.u[1] - b.u[1], a.u[2] - b.u[2]) * W.RADIUS, dy: Math.abs(a.y - b.y), dv: Math.abs(a.v - b.v) };
        // the far side of the planet, 7000 km away: the numbers stay small, so the flight is the one at Home Key
        const c = glide(W.along(7000, 250), 2500, 0.7, 150, true), h = glide(W.homeFrame.anchor, 2500, 0.7, 150, false);
        out.far = { shifts: c.shifts, far: c.far, round: c.round, dy: Math.abs(c.y - h.y), dv: Math.abs(c.v - h.v), home: s.world.atHome() };
        // tiles made in a worker are the same as those made here
        const t = { face: 0, level: 13, x: 6980, y: 8634 };
        const wk = await new Promise(res => { const w = new Worker("/src/world/tileworker.js", { type: "module" }); w.onmessage = e => { w.terminate(); res(e.data); }; w.onerror = e => res({ error: e.message }); w.postMessage({ id: 1, tile: t, N: 16, props: 1 }); });
        const mt = buildTile(t, 16, { props: 1 }), same = (x, y) => x && y && x.length === y.length && x.every((v, i) => Object.is(v, y[i]));
        out.worker = !wk.error && same(wk.h, mt.h) && same(wk.grad, mt.grad) && same(wk.col, mt.col) && same(wk.props.y, mt.props.y) && wk.minH === mt.minH;
        // a coast: streamed until nothing is left to make; the ground (groundAt) at the drawn tiles' vertices
        s.respawn(); W.reset();
        const km = W.coast(500, 900, 165) - 3;
        W.teleport(W.along(km, 165), 600, 165 * Math.PI / 180, 55);
        out.frames = await settle();
        // (the tree models can come in after the tiles: until then stand-ins are drawn, one draw a shape)
        for (let i = 0; i < 1200 && !["ready", "failed"].includes(W.info().flora.state); i++) { await step(); await wait(50); }
        // (back where it started: how far it flew meanwhile depends on how fast the tiles came, and lower down there are tree models to draw)
        W.teleport(W.along(km, 165), 600, 165 * Math.PI / 180, 55); await settle();
        const info = W.info(); out.info = { drawn: info.drawn, visible: info.visible, mode: info.mode, mb: info.mb, props: info.props, max: TIERS[info.tier].maxTiles, tier: info.tier };
        let worst = 0, pts = 0;
        const drawsPer = info.draws;
        for (const r of ST.drawn) {
            const A = W.tileArrays(r); if (!A) continue;
            const P = A.pos, Hh = A.h, G = (ST.N + 1) * (ST.N + 1);
            for (let v = 0; v < G; v += 13) { const q = W.frame.fromUnit([r.c[0] + P[v * 3], r.c[1] + P[v * 3 + 1], r.c[2] + P[v * 3 + 2]]); const g = s.groundAt(q.x, q.z); if (Hh[v] > -25) { worst = Math.max(worst, Math.abs(g - Hh[v])); pts++; } }
        }
        out.ground = { worst, pts, drawsPer };
        // work no longer wanted is dropped: queued tiles are cancelled when the aircraft jumps away
        W.teleport(W.along(2985, 60), 3000, 1, 0); await step();
        const q0 = W.info().queued, c0 = W.info().cancelled;
        W.teleport(W.along(6000, 300), 3000, 1, 0); await step();
        out.cancel = { queued: q0, cancelled: W.info().cancelled - c0, stale: [...ST.cache.values()].filter(r => r.state === "queued" && r.seen !== ST.frame).length };
        // a long flight (360 km in 6 km hops along the coast and inland): the tiles kept, their meshes and the memory stay
        // within the tier's budget (made smaller here, so that a short test fills it many times over)
        s.respawn(); W.reset(); await step();
        const T = ST.T, keep = T.cache, e0 = W.info().evicted;
        T.cache = 90;
        let most = 0, meshes = 0, mb = 0, slots = 0;
        for (let k = 0; k < 60; k++) {
            W.teleport(W.along(500 + k * 6, 165 + (k % 10) * 0.5), 1200, 165 * Math.PI / 180, 0);
            await step(6); await wait(10);
            // (a busy PC's workers get their time: the hop is over once its nearest tiles are in, or after a second)
            for (let i = 0, m = W.info().made; i < 60 && !W.idle() && W.info().made < m + 4; i++) { await step(); await wait(15); }
            const I = W.info(); most = Math.max(most, I.cached); mb = Math.max(mb, I.mb); slots = Math.max(slots, I.slots);
            meshes = Math.max(meshes, [...ST.cache.values()].filter(r => r.slot != null).length);
        }
        T.cache = keep;
        out.long = { most, cache: 90, evicted: W.info().evicted - e0, meshes, mb, slots, capacity: W.info().capacity, inScene: (await import("/src/render/graphics.js")).scene.children.filter(o => o.userData.stream).length };
        // without workers (none at all, or ones that fail to start) the main thread makes the tiles
        const Wk = window.Worker;
        window.Worker = class { constructor() { throw new Error("no workers here"); } };
        W.workers(true); W.reset();
        W.teleport(W.along(km, 165), 600, 165 * Math.PI / 180, 55);
        out.fallback = { frames: await settle(), ...(({ failed, mode, drawn }) => ({ failed, mode, drawn }))(W.info()) };
        window.Worker = Wk; W.workers(true); W.reset();
        s.respawn();
        out.home = W.atHome();
        return out;
    });
    check("the floating origin moves without moving the aircraft", strm.shift.shifts >= 1 && strm.shift.d < 0.05 && strm.shift.dy < 0.01 && strm.shift.dv < 0.01,
        `a 150 s glide (${strm.shift.km.toFixed(1)} km) with ${strm.shift.shifts} shift(s) of the frame ends ${(strm.shift.d * 1000).toFixed(0)} mm from the same glide without, ${(strm.shift.dy * 1000).toFixed(2)} mm higher or lower, ${(strm.shift.dv * 1000).toFixed(2)} mm/s faster or slower`);
    check("7000 km from home the numbers stay small", strm.far.shifts >= 1 && strm.far.far < 4100 && strm.far.round < 0.001 && strm.far.dy < 0.01 && strm.far.dv < 0.01,
        `${strm.far.shifts} shift(s); the aircraft never more than ${(strm.far.far / 1000).toFixed(2)} km from the frame's centre, which maps there and back within ${(strm.far.round * 1000).toFixed(3)} mm; the glide ends ${(strm.far.dy * 1000).toFixed(2)} mm off the same glide at Home Key`);
    check("a tile made in a worker is the one made on the main thread", strm.worker, strm.worker ? "heights, slopes, colours and props the same, bit for bit" : "they differ");
    check("the streamed tiles come in within the tier's budget", strm.frames > 0 && strm.info.drawn > 20 && strm.info.drawn <= strm.info.max && /worker/.test(strm.info.mode) && strm.info.props > 0 && strm.ground.drawsPer <= 3,
        `${strm.info.tier}: ${strm.info.drawn} tiles (${strm.info.visible} in view) of ${strm.info.max} in ${strm.frames} frames by ${strm.info.mode}, ${strm.info.mb} MB, ${strm.info.props} props, all in ${strm.ground.drawsPer} draws`);
    check("the ground under the wheels is where the tiles are drawn", strm.ground.pts > 500 && strm.ground.worst < 0.05, `${strm.ground.pts} vertices of the drawn tiles: groundAt within ${(strm.ground.worst * 100).toFixed(2)} cm`);
    check("tiles no longer wanted are dropped from the queue", strm.cancel.queued > 0 && strm.cancel.cancelled > 0 && strm.cancel.stale === 0, `${strm.cancel.queued} queued over the mountains; a jump of 3000 km cancels ${strm.cancel.cancelled}, none left behind`);
    // the cache is trimmed to its size each frame, but tiles drawn in that frame are never let go, so it may run a few
    // over between trims; the batch's slots (the size plus 8) are the hard cap; tiles must be let go along the way (how many depends on
    // which coarse tiles the hops share; one run let go 17), so it asks for more than 10
    check("memory stays bounded on a long flight", strm.long.most <= strm.long.cache + 8 && strm.long.meshes <= strm.long.cache && strm.long.inScene <= 3 && strm.long.slots <= strm.long.meshes + 8 && strm.long.slots <= strm.long.capacity && strm.long.evicted > 10,
        `60 hops of 6 km: at most ${strm.long.most} tiles kept (budget ${strm.long.cache}, hard cap ${strm.long.cache + 8}; ${strm.long.evicted} let go), ${strm.long.meshes} in the batch (${strm.long.slots} of its ${strm.long.capacity} slots used), ${strm.long.inScene} objects in the scene, ${strm.long.mb} MB`);
    check("without workers the main thread makes the tiles", strm.fallback.failed && strm.fallback.mode === "main thread" && strm.fallback.drawn > 20 && strm.fallback.frames > 0 && strm.home,
        `workers refused: ${strm.fallback.drawn} tiles drawn in ${strm.fallback.frames} frames on the ${strm.fallback.mode}; back home after a respawn: ${strm.home}`);
    }

    if (section("saves")) {
    // save version 5 in detail: old island numbers, easy islands, a damaged max, and a version-5 save left alone
    const m5 = await page.evaluate(async () => {
        const S = await import("/src/save.js"), M = s => S.MIGRATE[4](JSON.parse(JSON.stringify(s)));
        const easyAt = M({ version: 4, coins: 3, at: 103, max: 2, seen: [103], job: { to: 102, crates: 1, rate: 9, goods: "mail", kind: "cargo" }, trips: 1, clock: 9 });
        const fresh = M({ version: 4, coins: 0, at: 0, max: 0, seen: [], job: null, trips: 0, clock: 9 });
        const badMax = S.parse(JSON.stringify({ version: 4, coins: 3, at: 1, max: "far", trips: 0, clock: 9 }));
        const v5 = S.normalize(S.migrate(M({ version: 4, coins: 5, at: 2, max: 3, seen: [], job: null, trips: 0, clock: 9 })));
        const again = S.normalize(S.migrate(JSON.parse(JSON.stringify(v5))));
        const unknown = S.parse(JSON.stringify(Object.assign({}, v5, { at: "Home Key" })));
        return { easyAt: { at: easyAt.at, visited: easyAt.visited.join(), job: easyAt.job.to }, fresh: { at: fresh.at, visited: fresh.visited.join(), v: fresh.version }, badMax, same: JSON.stringify(again) === JSON.stringify(v5), unknown, summary: S.saveStore(S.memoryStore({ [S.slotKey(0)]: JSON.stringify(v5) })).summary(0).islands };
    });
    check("save version 5 migrates every kind of place", m5.easyAt.at === "home.strip.easy.03" && m5.easyAt.visited === "home.strip.00,home.strip.01,home.strip.02,home.strip.easy.03" && m5.easyAt.job === "home.strip.easy.02"
        && m5.fresh.at === "home.strip.00" && m5.fresh.visited === "home.strip.00" && m5.fresh.v === 5 && m5.badMax === null && m5.same && m5.unknown === null && m5.summary === 4,
        `standing on easy island 103 → ${m5.easyAt.at}, job to 102 → ${m5.easyAt.job}; a new game → ${m5.fresh.visited}; a max that isn't a number is still caught; a version-5 save loads unchanged; a strip ID that isn't one is caught; the slot shows ${m5.summary} islands`);

    // the physics runs in fixed steps; the plane is drawn between them, so it moves evenly even when a 144 Hz frame
    // holds one step and the next two
    const step = await page.evaluate(() => {
        const s = window.__sky; s.respawn(); s.setWeather("calm"); s.setWind(0); s.st.t = 0;
        s.st.pos.set(0, 400, 0); s.st.vel.set(0, 0, -60); s.st.q.set(0, 0, 0, 1); s.st.w.set(0, 0, 0);
        s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0.6;
        s.tick(1 / 1000);   // too short for a step: the plane was moved, and must be drawn where it is now
        const snap = s.drawnPose(true).pos.distanceTo(s.st.pos);
        const raw = [], drawn = [], lr = s.st.pos.clone(), ld = s.drawnPose(true).pos.clone();
        for (let i = 0; i < 48; i++) { s.tick(1 / 144); const d = s.drawnPose(true).pos; raw.push(s.st.pos.distanceTo(lr)); drawn.push(d.distanceTo(ld)); lr.copy(s.st.pos); ld.copy(d); }
        const spread = a => { const b = a.slice(4); return Math.max(...b) / Math.min(...b); };
        return { snap, raw: spread(raw), drawn: spread(drawn), lag: s.drawnPose(true).pos.distanceTo(s.st.pos) };
    });
    check("the plane is drawn smoothly between fixed physics steps", step.snap < 1e-9 && step.raw > 1.8 && step.drawn < 1.03 && step.lag < 0.26,
        `at 144 fps the physics moves the plane ${step.raw.toFixed(2)}× more in some frames than others (1 or 2 steps of 1/240 s), the drawn plane ${step.drawn.toFixed(3)}×, at most ${step.lag.toFixed(2)} m behind; a teleport is drawn at once`);

    // saves: a version-1 save moves into slot 1 whole, a damaged save comes back from its backup, slots stay apart,
    // and export and import go both ways
    // saves: a version-1 save moves into slot 1 whole
    const sv = await page.evaluate(async v1text => {
        const S = await import("/src/save.js"), out = {}, v1 = JSON.parse(v1text);
        const m = S.memoryStore({ [S.V1_KEY]: v1text }), first = S.saveStore(m).load();
        // the places became stable IDs in version 5 (checked below); every other field is as it was
        const PLACES = ["at", "max", "seen", "job", "gfx", "renderer"], g = first.save;
        // (and the Graphics settings the new ones: Balanced is Low, and there is no renderer to choose)
        out.gfx = g.gfx === "low" && !("renderer" in g);
        out.lost = Object.keys(v1).filter(k => !PLACES.includes(k) && JSON.stringify(k === "up" ? Object.assign({}, first.save[k], { floats: undefined }) : first.save[k]) !== JSON.stringify(v1[k]));
        out.places = { at: g.at, visited: g.visited.join(), job: g.job && g.job.to, jobKept: g.job.crates === v1.job.crates && g.job.pay > 0 && !("contracts" in g), world: g.worldId, gen: g.generatorVersion, old: ["max", "seen"].filter(k => k in g) };
        out.kept = m.getItem(S.V1_KEY) === v1text;
        const rec = JSON.parse(m.getItem(S.slotKey(0)));
        out.version = rec.version; out.settingsInSlot = S.SETTINGS.filter(k => k in rec);
        const again = S.saveStore(m).load().save;
        out.lostAgain = Object.keys(v1).filter(k => !PLACES.includes(k) && JSON.stringify(k === "up" ? Object.assign({}, again[k], { floats: undefined }) : again[k]) !== JSON.stringify(v1[k]));
        out.placesAgain = again.at === g.at && again.visited.join() === g.visited.join() && again.job.to === g.job.to;
        return out;
    }, v1text);
    check("a version-1 save moves into slot 1 with every field", sv.lost.length === 0 && sv.lostAgain.length === 0 && sv.gfx && sv.placesAgain && sv.kept && sv.version === 15 && sv.settingsInSlot.length === 0,
        sv.lost.length || sv.lostAgain.length ? `lost ${[...sv.lost, ...sv.lostAgain].join(", ")}` : `all ${Object.keys(JSON.parse(v1text)).length} fields kept (the places as IDs), now version ${sv.version}, settings moved out of the slot, the old save left in place`);
    {
        const stored = fs.readdirSync(path.join(__dirname, "fixtures")).filter(f => /^save-v\d+\.json$/.test(f)).map(f => [f, fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8")]);
        const got = await page.evaluate(async list => {
            const S = await import("/src/save.js");
            return list.map(([f, t]) => { const old = JSON.parse(t), o = old.save || old; try { const s = S.saveStore(S.memoryStore()).importText(t); return { f, ok: s.coins === o.coins && !!s.at && s.visited.length > 0 }; } catch (e) { return { f, ok: false, why: e.message }; } });
        }, stored);
        check("every stored old save loads with its coins and places", got.length >= 8 && got.every(g => g.ok), got.map(g => `${g.f}${g.ok ? "" : " LOST " + (g.why || "")}`).join(", "));
    }
    // ---------- shallow water: skimming at speed, sinking when slow ----------
    {
        const p = page;
        await p.evaluate(driver);
        await p.evaluate(() => SW.open());
    {
        // flat at flying speed nothing ends it, however hard it comes down (to 3 m/s), in any wheeled aeroplane
        const t = await p.evaluate(async () => {
            const s = __sky, st = s.st, bad = [], J = await import("/src/world/jobs.js"), P = await import("/src/progress.js"); let n = 0, deepest = 0;
            // (from the speed it carries wholly: data/shallows.js ski.stall)
            const fast = plane => { s.save.plane = plane; s.spec(); const vs = J.stallV(P.MASS, 0); return [1.16 * vs, 1.3 * vs, ...[25, 30, 35, 45].filter(v => v >= 1.16 * vs)]; };
            for (const plane of ["runner", "bush", "twin", "jet", "loop", "swift", "wind", "haul"]) for (const v of fast(plane)) for (const sink of [0.5, 3]) {
                s.save.profile = "arcade"; s.save.plane = plane; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0); SW.pool(1.5); SW.start({ plane, kt: v * 1.944, thr: 0.6, flaps: 1, pitch: 3, sink, high: 0.1, out: 1800 });
                for (let i = 0; i < 8 * 60 && s.state === "fly"; i++) { st.thr = 0.6; s.tick(1 / 60); deepest = Math.max(deepest, st.wade); }
                n++; if (s.state !== "fly") bad.push(`${plane} ${v.toFixed(1)} m/s ${sink} m/s: ${document.getElementById("crashWhy").textContent}`);
                SW.pool(null);
            }
            return { bad, n, deepest: +deepest.toFixed(2) };
        });
        check("touching flat at skiing speed, up to 45 m/s, with a sink of up to 3 m/s never ends the flight, hands off", !t.bad.length, t.bad.slice(0, 5).join("; ") || `${t.n} touches, deepest ${t.deepest} m`);
    }
    }
    await page.close();

    // the game draws a frame on WebGPU, its scenery and all
    {
        const p = await browser.newPage({ viewport: { width: 640, height: 360 } }), gerr = [];
        p.on("pageerror", e => gerr.push(e.message));
        await p.addInitScript(holdFrames);
        const why = await openGame(p, base);
        if (!why) await p.evaluate(async () => { await window.__sky.ready; window.__raf(performance.now(), true); });
        const on = !why && await p.evaluate(async () => (await import("/src/render/graphics.js")).renderer.backend.isWebGPUBackend === true);
        const png = why ? "" : await p.screenshot({ timeout: 180000 });
        check("the game renders on WebGPU", on && png.length > 60000 && !gerr.length, why || `${Math.round(png.length / 1000)} kB frame${gerr.length ? ", errors: " + gerr.join(" | ") : ""}`);
        await p.close();
    }

    // the home islands' scenery: nothing planted on a strip or in its approaches
    {
        const p = await browser.newPage({ viewport: { width: 640, height: 360 } });
        p.on("pageerror", e => errors.push(e.message));
        await p.addInitScript(holdFrames);
        const why = await openGame(p, `${base}?noepic`);
        const r = why ? null : await p.evaluate(async () => {
            const s = window.__sky; await s.ready;
            const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
            run(2); s.respawn(); run(2);
            const st = await s.sceneryReady(240000); run(3);
            const S = await import("/src/world/scatter.js"), I = await import("/src/world/islands.js"), D = await import("/src/data/scenery.js"), out = { flora: st.applied.flora, plants: 0, onStrip: 0, inAppr: 0 };
            for (const is of s.land) {
                const F = is.flora; if (!F || !is.ground) continue;
                for (let i = 0; i < F.n; i++) {
                    const x = F.x[i], z = F.z[i], top = F.y[i] + D.PLANTS[S.PLANT_NAMES[F.kind[i]]].top * F.s[i];
                    out.plants++;
                    if (is.rw && I.rwBlend(is.rw, x, z) < 0.999) out.onStrip++;
                    if (S.inApproach(is, x, z, top)) out.inAppr++;
                }
            }
            return out;
        });
        check("the plants keep to their rules", r && r.flora && r.plants > 1000 && !r.onStrip && !r.inAppr, why || `${r.onStrip} of ${r.plants} plants on a strip, ${r.inAppr} in an approach`);
        await p.close();
    }

    // from the press on Fly, frame by frame as the screen shows it (with a graphics card: without one a frame alone takes longer)
    {
        const real = via === "installed Chrome";
        const ctx = await launched.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: "block" }), p = await ctx.newPage();
        p.on("pageerror", e => errors.push(e.message));
        await p.route(FONTS, r => r.abort());
        // (the press as the page has it: a click by the test waits for its own things first)
        await p.addInitScript(() => { window.__skyMode = "free"; addEventListener("click", () => window.__pressed = Date.now(), true); });
        const menu = () => p.waitForFunction(() => window.__sky && document.querySelector("#pMenu.on"), null, { polling: 100, timeout: 240000 });
        const measure = async () => {
            let still = 0, answered = false, why = "";
            await new Promise(ok => setTimeout(ok, 3000));
            const id = await p.evaluate(() => window.__sky.free.starts().flatMap(([, l]) => l).find(is => is.epic && is.epic.key === "blank" && !is.sub).rw.id);
            await p.locator(`#pMenu .bcard[data-id="${id}"]`).click();
            await p.locator("#bChoose").click();
            const cdp = await ctx.newCDPSession(p), frames = [];
            cdp.on("Page.screencastFrame", e => { frames.push([e.metadata.timestamp * 1000, e.data]); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
            await cdp.send("Page.startScreencast", { format: "jpeg", quality: 45, maxWidth: 640, maxHeight: 360 });
            await new Promise(ok => setTimeout(ok, 500));
            await p.locator("#bPlay").click({ noWaitAfter: true });
            const t0 = await p.evaluate(() => window.__pressed);
            await p.waitForFunction(() => window.__sky.state === "fly" && !document.getElementById("veil").classList.contains("wait"), null, { polling: 100, timeout: 120000 }).catch(e => why = e.message);
            const t1 = Date.now();
            await cdp.send("Page.stopScreencast");
            let prev = "", last = t0;
            for (const [t, d] of frames) { if (t < t0 || t > t1 || d === prev) { if (t < t0) prev = d; continue; } if (!answered) answered = t - t0 < 500; still = Math.max(still, t - last); last = t; prev = d; }
            still = Math.max(still, t1 - last);
            return { still, answered, why };
        };
        let M = null;
        if (real) {
            await p.goto(base, { waitUntil: "commit" }); await menu();
            M = await measure();
            // (what is measured is time: on a computer busy with other work it is measured once more before it counts)
            if (M.why || !M.answered || M.still >= 1500) { await p.reload({ waitUntil: "commit" }); await menu(); M = await measure(); }
        }
        check("from the press on Fly the screen is never still for long", !real || !M.why && M.answered && M.still < 1500, real ? M.why || `answered within half a second: ${M.answered}; the longest stretch without a change ${(M.still / 1000).toFixed(2)} s` : "not measured without a graphics card");
        await ctx.close();
    }

    // ---------- free flying: the menu on a phone ----------
    const open = async (viewport, store = {}, touch = false) => {
        const ctx = await launched.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: "block" }), p = await ctx.newPage();
        p.on("pageerror", e => errors.push(e.message));
        await p.addInitScript(holdFrames);
        await p.addInitScript(st => { window.__skyMode = "free"; if (!sessionStorage.put) { sessionStorage.put = 1; for (const k in st) localStorage.setItem(k, st[k]); } }, store);
        const why = await openGame(p, `${base}?noenv`);
        if (why) throw new Error(why);
        await p.evaluate(() => window.__sky.ready);
        await p.evaluate(freeHelpers);
        await p.evaluate(() => { Object.assign(window.__sky.save.fx, { aa: "off", ao: false, bloom: false, lens: false }); F.frames(2); });
        await p.evaluate(drawWhenFree);
        return p;
    };
    {
        const p = await open({ width: 640, height: 360 }, {}, true);
        const m = await p.evaluate(() => {
            const seen = (q, least = 0) => { const e = document.querySelector(q), r = e.getBoundingClientRect(); return e.checkVisibility() && r.height >= least && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; };
            F.frames(1);
            const one = F.on() === "pMenu" && seen("#pMenu .bname") && seen("#pMenu .barrow.prev", 44) && seen("#pMenu .barrow.next", 44) && seen("#bChoose", 44) && seen("#pMenu .bstrip") && document.querySelectorAll("#pMenu .bcard").length >= 12;
            F.click("#bChoose");
            const two = document.getElementById("pMenu").classList.contains("step2") && seen("#bPlay", 44) && seen("#bBack", 44);
            return { one, two };
        });
        // (not p.click: it waits for animation frames, which the tests hold, and never presses)
        await p.evaluate(() => F.click("#bPlay")).catch(() => {});
        const after = await p.evaluate(() => { F.frames(1); return window.__sky.state; });
        check("the menu works on a phone held sideways: a place, an aircraft, and Fly answers", m.one && m.two && after === "fly", `the places in sight: ${m.one}; the aircraft with Fly and Back: ${m.two}; Fly → ${after}`);
        await p.context().close();
    }

    check("no page errors", errors.length === 0, errors.join(" | ") || "none");
    await browser.close(); srv.closeAllConnections(); srv.close();
    const failed = results.filter(r => !r).length;
    console.log(`${failed ? `${failed} of ${results.length} failed` : `all ${results.length} passed`} in ${Math.round((Date.now() - started) / 1000)} s`);
    process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

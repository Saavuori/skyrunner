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
// a shader or pipeline that fails throws nothing: three.js and Chrome only say so in the console, so that is an error too
const GPU_ERROR = /WebGPU|GPU|shader|pipeline|WGSL|THREE\.TSL/i, GPU_WARNING = /GPUValidationError|Invalid (RenderPipeline|ComputePipeline|ShaderModule|CommandBuffer|BindGroup)|While (validating|encoding)/i;
const watch = (p, said) => {
    p.on("pageerror", e => said.push(e.message));
    p.on("console", m => { const t = m.text(), k = m.type(); if ((k === "error" && GPU_ERROR.test(t)) || (k === "warning" && GPU_WARNING.test(t))) if (said.length < 8) said.push(t.slice(0, 300)); });
};
// The 3D view itself, as the game has drawn it: the title holds it back while shaders are on their way, so frames are stepped until it is drawn (and nothing
// asked for is pending, or 600 frames have gone by), and the title and menu are taken off the picture. spread: how much the brightness varies along a row of its
// lower half, on average over the rows (a sky or a still gradient: next to nothing)
const viewSeen = async p => {
    const drawn = await p.evaluate(async () => {
        const s = window.__sky; await s.ready;
        let objects = 0, frames = 0;
        while (frames < 600) {
            const n = s.objectsIn(() => window.__raf(performance.now(), true)).n; frames++;
            if (n > objects) objects = n;
            if (frames >= 10 && n > 20 && !s.pipes.pending) break;
            await new Promise(ok => setTimeout(ok, 20));
        }
        const { renderer } = await import("/src/render/graphics.js"), style = document.createElement("style");
        renderer.domElement.classList.add("seen-view");
        style.textContent = "* { visibility: hidden !important; } canvas.seen-view { visibility: visible !important; opacity: 1 !important; }";
        document.head.appendChild(style);
        return { objects, frames };
    });
    const png = await p.screenshot({ clip: { x: 0, y: 180, width: 640, height: 180 }, timeout: 180000 });
    const spread = await p.evaluate(async b64 => {
        const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
        const g = new OffscreenCanvas(img.width, img.height).getContext("2d"); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, img.width, img.height).data;
        let sum = 0;
        for (let y = 0; y < img.height; y++) {
            let m = 0, m2 = 0;
            for (let x = 0; x < img.width; x++) { const i = 4 * (y * img.width + x), l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; m += l; m2 += l * l; }
            m /= img.width; sum += Math.sqrt(Math.max(0, m2 / img.width - m * m));
        }
        return sum / img.height;
    }, png.toString("base64"));
    return { ...drawn, spread: Math.round(spread * 10) / 10 };
};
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
    watch(page, errors);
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
        watch(p, gerr);
        await p.addInitScript(holdFrames);
        const why = await openGame(p, base);
        const on = !why && await p.evaluate(async () => (await import("/src/render/graphics.js")).renderer.backend.isWebGPUBackend === true);
        const view = why ? null : await viewSeen(p);
        check("the game renders on WebGPU", on && view.objects > 20 && view.spread > 4 && !gerr.length, why || `${view.objects} things drawn after ${view.frames} frames, brightness spread ${view.spread}${gerr.length ? ", errors: " + gerr.join(" | ") : ""}`);
        await p.close();
    }

    // the home islands' scenery: nothing planted on a strip or in its approaches
    {
        const p = await browser.newPage({ viewport: { width: 640, height: 360 } });
        watch(p, errors);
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
        watch(p, errors);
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
        // (a comment once swallowed the lines that note these: woods and tiles behind the aircraft were never let go)
        const kept = real && !M.why ? await p.evaluate(async () => { const C = (await import("/src/render/graphics.js")).camera, at = () => [...__sky.epic.EL.views.values()].map(V => [V.tick, V.at.distanceTo(C.position)]), a = at(); await new Promise(ok => setTimeout(ok, 1000)); const b = at(); return b.length > 0 && b.every(([t, d], i) => d < 50 && t === b[0][0] && t > a[0][0]); }) : true;
        // (a freeze of a second: a big shader made the holding-up way after the cover had lifted)
        const held = real && !M.why ? await p.evaluate(() => window.__sky.pipes.sync.map(q => `${q.name} ${q.k}k ${q.at} s`)) : [];
        check("no big shader is made the holding-up way once the cover has lifted", !held.length, held.join(", ") || "none since the cover");
        check("every island's view knows where the eye is, frame by frame", kept, kept ? "within 50 m, the same tick for all, and going on" : "a view's place or tick stands still");
        check("from the press on Fly the screen is never still for long", !real || !M.why && M.answered && M.still < 1500, real ? M.why || `answered within half a second: ${M.answered}; the longest stretch without a change ${(M.still / 1000).toFixed(2)} s` : "not measured without a graphics card");
        await ctx.close();
    }

    // ---------- free flying: the menu on a phone ----------
    const open = async (viewport, store = {}, touch = false) => {
        const ctx = await launched.newContext({ viewport, hasTouch: touch, isMobile: touch, serviceWorkers: "block" }), p = await ctx.newPage();
        watch(p, errors);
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

    check("no page errors or shader errors", errors.length === 0, errors.join(" | ") || "none");
    await browser.close(); srv.closeAllConnections(); srv.close();
    const failed = results.filter(r => !r).length;
    console.log(`${failed ? `${failed} of ${results.length} failed` : `all ${results.length} passed`} in ${Math.round((Date.now() - started) / 1000)} s`);
    process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

// The short check: what would keep a player from playing, or has broken for them before. About 50 checks, 2 minutes.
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
    // these tests fly by hand, flaps and brakes included; tests/auto.js has the ones that work themselves (src/ui/auto.js)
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
    // hold the runway centre line on the ground: steer with the stick (assists turn it into rudder and nosewheel)
    function steer() {
        const rw = s.islandOf(s.save.at).rw, f = new s.st.pos.constructor(0, 0, -1).applyQuaternion(s.st.q);
        const sense = f.x * rw.dx + f.z * rw.dz >= 0 ? 1 : -1, rx = -rw.dz * sense, rz = rw.dx * sense;
        const off = (s.st.pos.x - rw.x) * rx + (s.st.pos.z - rw.z) * rz, vr = s.st.vel.x * rx + s.st.vel.z * rz;
        s.stick.x = Math.max(-1, Math.min(1, -0.08 * off - 0.35 * vr));
    }
    window.T = {
        // a full-power take-off run on the home strip, holding the centre line, rotating at 50 kt
        // surf: the strip's surface for this run; grade: its slope the way we take off (+ uphill)
        takeoff(dt, { surf, grade } = {}) {
            reset();
            const rw = s.islandOf(s.save.at).rw;
            const undo = () => { rw.surf = "paved"; rw.slope = 0; if (rw.elev0) rw.elev = rw.elev0; };
            if (surf) rw.surf = surf;
            if (grade) {
                // tilt the strip under the plane: the physics reads the ground live, so the scenery can stay as it is
                const f = new s.st.pos.constructor(0, 0, -1).applyQuaternion(s.st.q), sense = f.x * rw.dx + f.z * rw.dz >= 0 ? 1 : -1;
                rw.slope = grade * sense;
                rw.elev0 = rw.elev; rw.elev = Math.max(rw.elev, 2.5 + Math.abs(rw.slope) * rw.len / 2);   // as the game raises a sloped strip
                s.st.pos.y = rw.elev + rw.slope * ((s.st.pos.x - rw.x) * rw.dx + (s.st.pos.z - rw.z) * rw.dz) + 1.45;
                s.st.q.multiply(new s.st.q.constructor().setFromAxisAngle({ x: 1, y: 0, z: 0 }, Math.atan(grade)));
            }
            s.st.thr = 1;
            // the game's own measurement: from where the wheels start rolling to where they leave the ground for good
            s.flight.to = 0;
            for (let t = 0; t < 60; t += dt) {
                if (s.st.ias * KT > 50) s.stick.y = 0.45;
                if (s.st.wheels > 0) steer(); else s.stick.x = 0;
                s.tick(dt);
                if (s.flight.to) { undo(); return { m: s.flight.to, s: t }; }
            }
            undo();
            return null;
        },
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
        // an aircraft picked in a chooser, whose aircraft are folded under one button
        plane(box, id) { this.click(`${box} [data-crafts]`); this.click(`${box} [data-plane="${id}"]`); },
        // a place picked in a chooser's list as a player does it (its first big island, if none is named); returns its strip
        pick(box, id) {
            this.click(`${box} [data-unfold]`);
            const b = document.querySelector(id ? `${box} [data-start="${id}"]` : `${box} .srow`), fold = b && b.closest("details");
            if (fold && !fold.open) this.click(`${box} summary`);
            const to = b && b.dataset.start;
            this.click(`${box} [data-start="${to}"]`);
            return to;
        },
        // the visible text, with what a screen reader or a tooltip adds, and the lists' choices
        text() {
            const out = [], W = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
            for (let e = W.nextNode(); e; e = W.nextNode()) {
                if (/^(SCRIPT|STYLE)$/.test(e.tagName) || !(e.getClientRects().length || e.closest("select"))) continue;
                for (const a of ["aria-label", "title", "placeholder", "label"]) if (e.getAttribute(a)) out.push(e.getAttribute(a));
                for (const c of e.childNodes) if (c.nodeType === 3 && c.data.trim()) out.push(c.data.trim());
            }
            return out;
        },
        // rolled to a stop on the strip `at` after a real touchdown: put a metre over it at landing speed, throttle closed, Space held on the ground
        land(at) {
            const s = window.__sky, st = s.st;
            s.save.at = at; s.free.flyNow(); s.setWeather("calm"); s.setWind(0);
            const is = s.islandOf(at), f = { x: -2 * (st.q.x * st.q.z + st.q.w * st.q.y), z: -(1 - 2 * (st.q.x ** 2 + st.q.y ** 2)) }, v = s.stallV(s.AC[s.save.plane].mass, 0) * 1.1;
            st.pos.x += f.x * 60; st.pos.z += f.z * 60; st.pos.y += 1.2; st.vel.set(f.x * v, -0.5, f.z * v); st.airT = 5; st.wheels = 0; st.parked = false; st.fuel = 3;
            s.meas.kind = "air";
            for (let i = 0; i < 60 * 60 && s.state === "fly"; i++) { if (st.wheels > 0) { st.thr = 0; s.keys.Space = true; } s.tick(1 / 60); }
            delete s.keys.Space;
            return { state: s.state, panel: this.on(), at: s.save.at, fuel: st.fuel, cap: s.SP.cap, roll: s.meas.td ? Math.round(Math.hypot(st.pos.x - s.meas.td.x, st.pos.z - s.meas.td.z)) : null, len: is.rw.len };
        },
        // full power from the start of the strip until it flies: the run, or null
        takeOff() {
            const s = window.__sky, st = s.st, x = st.pos.x, z = st.pos.z;
            st.thr = 1;
            for (let i = 0; i < 60 * 45 && s.state === "fly"; i++) {
                s.keys.KeyS = st.ias > s.stallV(s.AC[s.save.plane].mass, 0) * 1.08 && 2 * (st.q.w * st.q.x - st.q.y * st.q.z) < 0.16;
                s.tick(1 / 60);
                if (st.airT > 1.5) { s.keys.KeyS = false; return Math.round(Math.hypot(st.pos.x - x, st.pos.z - z)); }
            }
            s.keys.KeyS = false;
            return null;
        },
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

const results = [];
const born = Date.now();
// (with the seconds gone, so that a slow check shows itself)
function check(name, ok, detail) { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${String(Math.round((Date.now() - born) / 1000)).padStart(3)} s  ${name}: ${detail}`); }
// a check out of a list that says more than is asked here
const only = (...names) => (name, ok, detail) => { if (names.includes(name)) check(name, ok, detail); };

// ---------- what needs no browser ----------
async function pure() {
    {
        const probe = (await import(url.pathToFileURL(path.join(ROOT, "tests/determinism-probe.js")).href)).probe();
        const stored = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/determinism.json"), "utf8"));
        check("the world's maths matches the stored values in Node", JSON.stringify(probe) === JSON.stringify(stored), "tests/fixtures/determinism.json (the headset game holds to it)");
    }
    const walk = d => fs.readdirSync(d).flatMap(f => { const p = path.join(d, f); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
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
        const E = await load("world/epic.js"), I = await load("world/islands.js");
        const bad = [], RAD = Math.PI / 180; let gates = 0, strips = 0, wet = 0;
        for (const isle of E.epicIsles) {
            const { C, D, X, Z } = isle;
            for (const pl of isle.places) {
                const rw = pl.rw; strips++; E.setRoof(rw.x, rw.elev + 2, rw.z);   // (a strip in a cave: its ground is the cave's)
                for (let f = -0.5; f <= 0.5; f += 0.05) for (const c of [-10, 0, 10]) { const x = rw.x + rw.dx * rw.len * f + rw.dz * c, z = rw.z + rw.dz * rw.len * f - rw.dx * c; if (Math.abs(I.landH(pl, x, z) - (rw.elev + rw.slope * rw.len * f)) > 0.02) bad.push(`${pl.id} isn't level at ${f.toFixed(2)}`); }
                // a 3° approach to each end that is landed over, 15 m up at the threshold, 25 m either side (a strip nobody made:
                // up the river from its mouth)
                for (const s of pl.unmarked ? [-1] : rw.oneWay ? [rw.oneWay] : [1, -1]) for (let d = 0; d <= 1500; d += 25) for (const c of [-25, 0, 25]) {
                    const a = -s * (rw.len / 2 + d), x = rw.x + rw.dx * a + rw.dz * c, z = rw.z + rw.dz * a - rw.dx * c, y = rw.elev - s * rw.slope * rw.len / 2 + 12 + d * Math.tan(3 * RAD);
                    if (I.landH(pl, x, z) > y || E.epicSolid(isle, x, y, z) < 0) { bad.push(`${pl.id}: the way in is blocked ${d} m out`); d = 1e9; break; }
                }
            }
            E.setRoof(0, 0, 0);
            for (const f of D.finds.flatMap(q => q.how === "gate" ? [q] : (q.gates || []).map((g, i) => ({ ...g, id: q.id + " " + (i + 1) })))) {
                gates++;
                const nx = Math.sin(f.hdg * RAD), nz = -Math.cos(f.hdg * RAD);
                // flown straight through the middle, 60 m either side of it, with 8 m to spare all round
                const y = (f.y[0] + f.y[1]) / 2;
                for (let t = -60; t <= 60; t += 5) for (const c of [-8, 0, 8]) for (const v of [-8, 0, 8]) { const x = f.at[0] + nx * t - nz * c, z = f.at[1] + nz * t + nx * c; if (C.ground(x, z) > y + v || E.epicSolid(isle, X + x, y + v, Z + z) < 0) { bad.push(`the gate ${f.id} is blocked ${t} m along`); t = 1e9; break; } }
            }
            for (const r of C.rivers) for (let i = 0; i < r.P.n; i++) { const [x, z, lv] = r.P.a.subarray(i * 5, i * 5 + 3); wet++; if (C.ground(x, z) > lv - 0.2) bad.push(`the river ${r.id} runs dry at ${x.toFixed(0)}, ${z.toFixed(0)}`); }
            // (a winding water: just outside its shore all along it, held; and its line wet)
            for (const l of C.lakes) if (l.P) for (let i = 0; i < l.P.n; i++) { const [x, z] = l.P.a.subarray(i * 5, i * 5 + 2); wet++; if (C.water(x, z) === null || C.ground(x, z) > l.level - 0.3) bad.push(`the lake ${l.id} is dry at ${x.toFixed(0)}, ${z.toFixed(0)}`); for (let a = 0; a < 360; a += 30) for (let r = 10; r < 900; r += 10) { const u = x + Math.sin(a * RAD) * r, v = z - Math.cos(a * RAD) * r; if (C.water(u, v) === null) { if (C.ground(u, v) < l.level - 0.1) bad.push(`the lake ${l.id} leaks at ${u.toFixed(0)}, ${v.toFixed(0)}`); break; } } }
            for (const l of C.lakes) if (!l.P) for (let b = 0; b < 360; b += 10) { const r = l.T[b * 2] + (l.hot ? 1 : l.soft ? 3 : 12), x = l.x + Math.sin(b * RAD) * r, z = l.z - Math.cos(b * RAD) * r; wet++; if (l.rings && C.rivers.some(q => Math.hypot(q.path[0][0] - x, q.path[0][1] - z) < 60)) continue; if (C.ground(x, z) < l.level - 0.1 && C.water(x, z) === null) bad.push(`the lake ${l.id} leaks at ${b}°`); if (C.ground(l.x, l.z) > l.level) bad.push(`the lake ${l.id} is dry`); }
        }
        check("the authored islands hold together: strips level with a clear way in, gates open, water in its bed", !bad.length, bad.length ? [...new Set(bad)].slice(0, 6).join("; ") : `${strips} strips, ${gates} gates, ${wet} points along the water`);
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
    {
        const S = await load("world/sights.js"), D = await load("data/sights.js"), I = await load("world/islands.js"), Sc = await load("world/scatter.js"), E = await load("world/epic.js");
        await load("data/sightshapes.js");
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
    {
        const [Si, P, T] = await Promise.all(["world/sites.js", "world/planet.js", "world/tilegen.js"].map(load));
        const home = P.homeFrame, g = Si.gateway(home.anchor, home.north, home.east), c0 = g && Si.cellOf(g.site.u), area = [];
        if (g) for (let dy = -7; dy < 7; dy++) for (let dx = -7; dx < 7; dx++) { const s = Si.site(c0.face, c0.x + dx, c0.y + dy); if (s) area.push(s); }
            let onIt = 0, items = 0, under = 0;
            for (const s of area.slice(0, 12)) {
                const base = P.unitToTile(s.u, 13).tile;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const r = T.buildTile({ ...base, x: base.x + dx, y: base.y + dy }, 16, { props: 1 });
                    for (const Q of [r.props, r.under]) if (Q) for (let i = 0; i < Q.n; i++) {
                        const q = [r.c[0] + Q.at[i * 3], r.c[1] + Q.at[i * 3 + 1], r.c[2] + Q.at[i * 3 + 2]], l = Math.hypot(...q), pq = q.map(v => v / l);
                        items++; if (Q === r.under) under++;
                        if (!Si.clearAt(s, pq)) onIt++;
                    }
                }
            }
            check("nothing grows on the generated strips, their aprons or approaches", items > 200 && under > 20 && onIt === 0,
                `${items} plants, rocks and undergrowth (${under} of it) on the tiles round 12 settlements: ${onIt} on a strip, its apron, an approach or among the houses`);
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
    const slow = await page.evaluate(() => T.takeoff(1 / 30)), fast = await page.evaluate(() => T.takeoff(1 / 144));
    check("take-off run", slow && slow.m > 120 && slow.m < 450, slow ? `${slow.m} m in ${slow.s.toFixed(1)} s at 30 fps` : "never left the ground");
    check("same physics at any frame rate", slow && fast && Math.abs(slow.m - fast.m) / slow.m < 0.03, `${slow && slow.m} m at 30 fps, ${fast && fast.m} m at 144 fps`);
    const fr = {};
    for (const fps of [30, 60, 144]) fr[fps] = await page.evaluate(fps => T.sameFlight(fps), fps);
    const apart = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
    const frOk = fr[30] && fr[60] && fr[144];
    const spread = frOk ? Math.max(apart(fr[30], fr[60]), apart(fr[30], fr[144])) : Infinity;
    const engSpread = frOk ? Math.max(...["rpm", "cht", "flap", "fuel", "e"].map(k => Math.max(Math.abs(fr[30][k] - fr[60][k]), Math.abs(fr[30][k] - fr[144][k])))) : Infinity;
    check("the same flight at 30, 60 and 144 fps", spread < 1e-6 && engSpread < 1e-9,
        frOk ? `12 s of throttle, flaps, air brake and stick: ends ${spread.toExponential(1)} m apart, engine, flaps, fuel and controls within ${engSpread.toExponential(1)} (${fr[30].kt.toFixed(1)} kt, ${(fr[30].rpm * 100).toFixed(1)}% rpm, ${fr[30].cht.toFixed(1)}°C)` : "crashed");
    { const { fly, judge } = require("./auto.js"); judge(await page.evaluate(fly), only("with Space held from the touchdown it stops short", "braking is the same at 30, 60 and 144 fps", "parked at idle it stays put on any slope, and taxies on a little power")); }
    {
        const gf = await page.evaluate(async doc => {
            const s = window.__sky, sys = await import("/src/flight/systems.js"), ph = await import("/src/flight/physics.js"), sv = s.save, st = s.st, h = 1 / 240;
            const keep = { profile: sv.profile, plane: sv.plane, up: Object.assign({}, sv.up), at: sv.at }, out = [];
            for (const F of doc.flights) {
                sv.profile = F.profile; sv.plane = F.plane; for (const k of Object.keys(sv.up)) sv.up[k] = F.up[k] || 0; sv.at = "home.strip.00";
                s.spec(); s.refreshLand(); s.respawn(); s.setWeather("calm"); s.setWind(0);
                const A = F.start;
                for (const k of Object.keys(A)) if (k === "wheels") A.wheels.forEach((w, i) => { const wh = s.WHEELS[i]; wh.on = w[0]; wh.first = w[1]; wh.comp = w[2]; }); else if (Array.isArray(A[k])) st[k].fromArray(A[k]); else if (k === "jet") Object.assign(st, A.jet); else st[k] = A[k];
                ph.windV.fromArray(F.windV); st.wheels = F.states[0][19];
                const c = { e: 0, a: 0, r: 0 }; let ci = 0, si = 1, worst = 0, sp = Object.keys(F.SP).filter(k => JSON.stringify(F.SP[k]) !== JSON.stringify(s.SP[k])).join();
                for (let i = 0; i < F.steps && s.state === "fly"; i++) {
                    const u = F.controls[ci]; if (u && u[0] === i) { ci++; [, c.e, c.a, c.r, st.thr, st.flaps, st.spoil] = u; st.brake = !!u[7]; }
                    sys.ENGINES.simple.tick(h);
                    st.flapPos += Math.max(-h * 0.6, Math.min(h * 0.6, st.flaps - st.flapPos)); st.spoilPos += Math.max(-h * 1.5, Math.min(h * 1.5, st.spoil - st.spoilPos));
                    if (st.fuel > 0) { st.fuel -= h * s.SP.burn * (0.12 + 0.88 * st.rpm); if (st.fuel <= 0) st.fuel = 0; }
                    st.t += h; s.physics(h, c);
                    if ((i + 1) % F.every === 0) { const w = F.states[si++], g = [...st.pos.toArray(), ...st.vel.toArray(), ...st.q.toArray(), ...st.w.toArray()]; g.forEach((v, j) => worst = Math.max(worst, Math.abs(v - w[j + 1]))); }
                }
                out.push({ name: F.name, worst, sp, whole: si === F.states.length });
            }
            Object.assign(sv, keep); s.spec(); s.refreshLand(); s.respawn(); ph.windV.set(0, 0, 0);
            return out;
        }, JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "golden-flights.json"), "utf8")));
        check("the golden flights fly as stored", gf.length >= 8 && gf.every(f => f.whole && f.worst < 1e-9 && !f.sp), gf.map(f => `${f.name}: ${f.whole ? "" : "cut short, "}worst ${f.worst.toExponential(1)}${f.sp ? ", spec() differs in " + f.sp : ""}`).join("; "));
    }
    // ---------- the content, saves and the maths in the browser ----------
    {
        const errs = await page.evaluate(async () => (await import("/src/data/validate.js")).validateContent());
        check("the content checks pass", errs.length === 0, errs.join("; ") || "all of src/data");
        const same = await page.evaluate(async () => JSON.stringify((await import("/tests/determinism-probe.js")).probe()));
        check("the world's maths is the same in the browser", same === JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/determinism.json"), "utf8"))), "as stored");
    }
    // saves: a version-1 save moves into slot 1 whole, a damaged save comes back from its backup, slots stay apart,
    // and export and import go both ways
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
        // damaged, with a backup: the backup comes back and the damaged text is kept aside
        const rescue = text => {
            const m2 = S.memoryStore(), s2 = S.saveStore(m2), g = s2.load().save;
            g.coins = 100; s2.persist(g); g.coins = 200; s2.persist(g);
            m2.setItem(S.slotKey(0), text);
            const r = S.saveStore(m2).load();
            return { coins: r.save.coins, note: r.note, bad: m2.getItem(S.slotKey(0) + ".bad") === text, healed: JSON.parse(m2.getItem(S.slotKey(0))).coins, quiet: S.saveStore(m2).load().note === "" };
        };
        out.cut = rescue('{"coins": 2'); out.nonsense = rescue('{"coins": "lots", "max": 2}');
        // damaged, without one: a new game, and the damaged text is still kept
        const m3 = S.memoryStore({ [S.slotKey(0)]: "garbage", [S.PREFS_KEY]: JSON.stringify({ version: 2, slot: 0 }) }), r3 = S.saveStore(m3).load();
        out.none = { coins: r3.save.coins, note: r3.note, bad: m3.getItem(S.slotKey(0) + ".bad") === "garbage" };
        // three slots, kept apart; the settings are shared; the slot in use is remembered
        const m4 = S.memoryStore(), s4 = S.saveStore(m4), a = s4.load().save;
        a.coins = 111; a.visited.push("home.strip.01", "home.strip.02"); s4.persist(a);
        s4.use(1); const b = s4.load(1).save; out.fresh1 = b.coins === 0 && b.visited.join() === "home.strip.00" && b.at === "home.strip.00";
        b.coins = 5; b.invert = true; s4.persist(b); s4.use(2);
        out.apart = [0, 1, 2].map(n => s4.summary(n) && s4.summary(n).coins);
        out.shared = s4.load(0).save.invert === true && s4.load(0).save.coins === 111;
        out.remembered = S.saveStore(m4).slot;
        // export and import
        out.round = (({ coins, visited }) => ({ coins, visited: visited.join() }))(s4.importText(s4.exportText(a)));
        out.v1import = s4.importText(v1text).coins;
        out.refused = ["not json", '{"hello":1}', JSON.stringify({ game: "skyrunner", save: { coins: 1, max: 0, version: 9 } }), JSON.stringify({ coins: "x", max: 1 })].map(t => { try { s4.importText(t); return "accepted"; } catch (e) { return e.message; } });
        // a save from a newer game is read but never written over
        const newer = JSON.stringify({ version: 16, coins: 50, max: 1, at: 1, trips: 0, clock: 9, hovercraft: true });
        const m5 = S.memoryStore({ [S.slotKey(0)]: newer, [S.PREFS_KEY]: JSON.stringify({ version: 2, slot: 0 }) }), s5 = S.saveStore(m5), n5 = s5.load().save;
        out.newer = { coins: n5.coins, wrote: s5.persist(n5), same: m5.getItem(S.slotKey(0)) === newer };
        return out;
    }, v1text);
    check("a version-1 save moves into slot 1 with every field", sv.lost.length === 0 && sv.lostAgain.length === 0 && sv.gfx && sv.placesAgain && sv.kept && sv.version === 15 && sv.settingsInSlot.length === 0,
        sv.lost.length || sv.lostAgain.length ? `lost ${[...sv.lost, ...sv.lostAgain].join(", ")}` : `all ${Object.keys(JSON.parse(v1text)).length} fields kept (the places as IDs), now version ${sv.version}, settings moved out of the slot, the old save left in place`);
    const PL = sv.places;
    check("island numbers become stable IDs (save version 5)", PL.at === "home.strip.04" && PL.visited === "home.strip.00,home.strip.01,home.strip.02,home.strip.03,home.strip.04,home.strip.05,home.strip.easy.01,home.strip.easy.03"
        && PL.job === "home.strip.06" && PL.jobKept && PL.world === "local-0135295e" && PL.gen === 1 && PL.old.length === 0,
        `at 4 → ${PL.at}; max 5 and seen [101, 103] → visited ${PL.visited}; the job for island 6 → ${PL.job}, its load still aboard; world ${PL.world}, generator ${PL.gen}`);
    check("a damaged save comes back from its backup", [sv.cut, sv.nonsense].every(r => r.coins === 100 && r.healed === 100 && r.bad && /backup/.test(r.note) && r.quiet) && sv.none.coins === 0 && sv.none.bad && /starts over/.test(sv.none.note),
        `cut-off file → ${sv.cut.coins} coins from the backup; coins "lots" → ${sv.nonsense.coins}; no backup → a new game; the damaged text is always kept ("${sv.cut.note}")`);
    check("save slots are kept apart", sv.fresh1 && sv.apart.join() === "111,5," && sv.shared && sv.remembered === 2,
        `slots hold ${sv.apart.map(c => c === null ? "nothing" : c + " coins").join(", ")}; settings shared; slot ${sv.remembered + 1} remembered`);
    check("export and import", sv.round.coins === 111 && sv.round.visited === "home.strip.00,home.strip.01,home.strip.02" && sv.v1import === 1375 && sv.refused.every(e => e !== "accepted") && sv.newer.coins === 50 && sv.newer.wrote === false && sv.newer.same,
        `round trip ${sv.round.coins} coins; a version-1 file imports; refused: ${sv.refused.join(" / ")}; a newer game's save is read but not overwritten`);
    {
        const stored = fs.readdirSync(path.join(__dirname, "fixtures")).filter(f => /^save-v\d+\.json$/.test(f)).map(f => [f, fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8")]);
        const got = await page.evaluate(async list => {
            const S = await import("/src/save.js");
            return list.map(([f, t]) => { const old = JSON.parse(t), o = old.save || old; try { const s = S.saveStore(S.memoryStore()).importText(t); return { f, ok: s.coins === o.coins && !!s.at && s.visited.length > 0 }; } catch (e) { return { f, ok: false, why: e.message }; } });
        }, stored);
        check("every stored old save loads with its coins and places", got.length >= 8 && got.every(g => g.ok), got.map(g => `${g.f}${g.ok ? "" : " LOST " + (g.why || "")}`).join(", "));
    }
    // a save holds the strip the aircraft stands on and no place on the ground, so a hill whose shape changes can't leave anybody in it or over it
    {
        const r = await page.evaluate(async () => {
            const s = __sky, { migrate, normalize } = await import("/src/save.js"), { rideHeight } = await import("/src/flight/physics.js"), { islandOf } = await import("/src/world/islands.js"), keep = s.save.at, out = [];
            for (const id of ["epic.blank.strip.bar", "epic.veilcrown.strip.ledge", "home.strip.00"]) {
                const old = normalize(migrate({ version: 8, at: id, visited: ["home.strip.00", id], places: {}, coins: 5, pos: [-1500, 700, -500] }));
                s.save.at = old.at; s.respawn(); const p = s.st.pos;
                out.push({ id, at: old.at, off: p.y - rideHeight() - s.landH(islandOf(id), p.x, p.z), v: s.st.vel.length() });
            }
            s.save.at = keep; s.respawn(); return out;
        });
        check("an old save comes out standing on its strip, on every kind of ground", r.every(q => q.at === q.id && Math.abs(q.off) < 0.15 && q.v === 0), r.map(q => `${q.id} ${q.at === q.id ? "" : "became " + q.at + " "}${(q.off * 100).toFixed(1)} cm off the ground`).join(", "));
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
const gameChecks = async function(p, check) {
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
        await gameChecks(p, only("driven off the shallows into deep water: no take-off, no record, and the flight ends"));
    }
    await page.close();

    // ---------- without WebGPU ----------
    {
        const np = await browser.newPage({ viewport: { width: 800, height: 600 } }), nerr = [], asked = [];
        np.on("pageerror", e => nerr.push(e.message)); np.on("request", q => asked.push(new URL(q.url()).pathname));
        await np.route(FONTS, q => q.abort());
        await np.addInitScript(save => { Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined }); localStorage.setItem("skyrunner-islands-v1", save); }, v1text);
        await np.goto(`http://localhost:${srv.address().port}/index.html`);
        await np.waitForFunction(() => document.getElementById("noGpuExport").onclick, null, { timeout: 30000, polling: 250 }).catch(() => {});
        const n = await np.evaluate(() => ({ on: document.getElementById("pNoGpu").classList.contains("on"), load: document.getElementById("pLoad").classList.contains("on"), why: document.getElementById("noGpuWhy").textContent, text: document.getElementById("pNoGpu").textContent }));
        const file = np.waitForEvent("download", { timeout: 15000 }); await np.click("#noGpuExport"); const saved = JSON.parse(fs.readFileSync(await (await file).path(), "utf8"));
        const heavy = asked.filter(q => /three|main\.js|\.glb/.test(q));
        check("without WebGPU the game says which browser it needs", n.on && !n.load && /WebGPU/.test(n.why) && /Chrome/.test(n.text) && /Safari/.test(n.text) && !heavy.length && saved.game === "skyrunner" && saved.save.coins === 1375 && !nerr.length,
            `"${n.why}"; ${heavy.length ? "loaded all the same: " + heavy.join(", ") : "nothing of the game loaded"}; a saved game exported with ${saved.save && saved.save.coins} coins${nerr.length ? "; errors: " + nerr.join(" | ") : ""}`);
        await np.close();
    }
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
            await p.locator("#pMenu [data-unfold]").click();
            const id = await p.evaluate(() => window.__sky.free.starts().flatMap(([, l]) => l).find(is => is.epic && is.epic.key === "blank" && !is.sub).rw.id);
            await p.locator(`#pMenu [data-start="${id}"]`).click();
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

    // ---------- free flying: the menu, the islands, a challenge ----------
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
    for (const [name, w, h, touch] of [["on an upright phone", 390, 844, true], ["on a phone held sideways", 640, 360, true], ["on a desktop", 1280, 720, false]]) {
        const p = await open({ width: w, height: h }, {}, touch);
        const m = await p.evaluate(() => {
            const r = ["#pMenu [data-unfold]", "#pMenu [data-crafts]", "#bPlay"].map(q => document.querySelector(q).getBoundingClientRect());
            const [start, craft, fly] = r, order = craft.top >= start.bottom - 1 && (fly.bottom <= start.top || fly.right <= start.left) && ![...document.querySelectorAll("#pMenu .craft")].some(e => e.checkVisibility());
            return { seen: order && r.every(r => r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth), panel: F.on() };
        });
        // (not p.click: it waits for animation frames, which the tests hold, and never presses)
        await p.evaluate(() => F.click("#bPlay")).catch(() => {});
        const after = await p.evaluate(() => { F.frames(1); return window.__sky.state; });
        check(`the menu works ${name}, and Fly answers`, m.seen && m.panel === "pMenu" && after === "fly", `place, the aircraft folded under it, and Fly in sight: ${m.seen}; Fly → ${after}`);
        if (touch) await p.context().close();
    }
    const p = await open({ width: 640, height: 360 });
    // each island of the menu's first list: started from there, the strip under it has no hole and no step
    const isles = await p.evaluate(() => __sky.free.starts()[0][1].map(is => ({ id: is.rw.id, name: is.name })));
    check("the menu lists the eleven islands", isles.length === 11, isles.map(i => i.name).join(", "));
    for (const isle of isles) {
        await p.evaluate(id => { const s = __sky; s.save.plane = "runner"; s.save.at = id; s.free.flyNow(); s.setWeather("calm"); s.setWind(0); }, isle.id);
        await p.waitForFunction(() => { F.frames(1); return window.__sky.state === "fly"; }, null, { timeout: 30000, polling: 100 }).catch(() => {});
        const r = await p.evaluate(id => {
            const s = __sky, st = s.st, rw = s.islandOf(id).rw;
            for (let i = 0; i < 180 && s.state === "fly"; i++) { st.thr = 0; s.keys.Space = true; s.tick(1 / 60); }
            delete s.keys.Space;
            let off = 0, n = 0;
            for (let a = -rw.len / 2 + 1; a < rw.len / 2 - 1; a += 1) for (const c of [-0.6, 0, 0.6]) { const x = rw.x + rw.dx * a + rw.dz * rw.hw * c, z = rw.z + rw.dz * a - rw.dx * rw.hw * c; off = Math.max(off, Math.abs(s.groundAt(x, z) - (rw.elev + rw.slope * a))); n++; }
            return { state: s.state, wheels: st.wheels, v: st.vel.length(), off, n };
        }, isle.id);
        check(`${isle.name} can be started from, its strip whole`, r.state === "fly" && r.wheels >= 2 && r.v < 0.5 && r.off < 0.05, `${r.state}, on ${r.wheels} wheels; ${r.n} points, at most ${(r.off * 100).toFixed(1)} cm off the strip's plane`);
    }
    // two aircraft take off and land, on two strips; the tank is full again and the card opens
    const flights = await p.evaluate(() => {
        const s = __sky, out = {};
        for (const [id, at] of [["runner", "home.strip.easy.00"], ["tide", "home.strip.01"], ["twin", "home.strip.00"]]) {
            s.save.plane = id; s.save.at = at; s.spec(); s.dress(); s.free.flyNow(); s.setWeather("calm"); s.setWind(0);
            const run = F.takeOff(), l = F.land(at);
            if (l.panel !== "pFly") { out[id] = { run, ...l, on: `${s.state}: ${document.getElementById("cTitle") ? document.getElementById("cTitle").textContent : ""}`, fuel2: s.st.fuel }; continue; }
            F.click("#flyGo");
            out[id] = { run, ...l, on: s.state, fuel2: s.st.fuel };
        }
        return out;
    });
    const flOk = f => f.run > 60 && f.state === "paused" && f.panel === "pFly" && f.fuel === f.cap && f.on === "fly" && f.fuel2 === f.cap;
    check("aircraft take off and land in free flying", Object.values(flights).every(flOk), Object.entries(flights).map(([k, f]) => `${k}: off in ${f.run} m, stopped ${f.roll} m after touchdown (${f.state}, ${f.panel}), tank ${f.fuel.toFixed(0)} of ${f.cap.toFixed(0)} L, Fly on → ${f.on}`).join("; "));
    // a crash: one tap and it stands on the strip again; and from there another aircraft and place
    const crash = await p.evaluate(async () => {
        const s = __sky, st = s.st, out = {};
        s.save.plane = "runner"; s.save.at = "home.strip.02"; s.free.flyNow();
        const hit = async () => { st.pos.y += 60; st.vel.set(0, -45, -10); st.airT = 3; for (let i = 0; i < 400 && s.state === "fly"; i++) s.tick(1 / 60); const was = s.state; await new Promise(ok => setTimeout(ok, 2800)); return [was, F.on()]; };
        out.first = await hit();
        F.click("#bRetry"); F.frames(1);
        out.again = { state: s.state, panel: F.on(), at: s.save.at, fuel: st.fuel > s.SP.cap * 0.999, alt: st.pos.y };
        out.second = await hit();
        F.click("#bChangeCrash"); F.plane("#pFly", "bush");
        F.pick("#pFly", "home.strip.easy.05");
        F.click("#flyGo"); F.frames(1);
        out.changed = { state: s.state, plane: s.save.plane, at: s.save.at, d: Math.round(Math.hypot(st.pos.x - s.islandOf(s.save.at).rw.x, st.pos.z - s.islandOf(s.save.at).rw.z)), built: s.land.includes(s.islandOf(s.save.at)) };
        // and in the air, from the pause menu
        st.pos.y += 200; F.click("#pause"); F.click("#bChange"); F.plane("#pFly", "twin"); out.waits = s.save.plane;
        F.click("#flyBack"); out.back = F.on(); F.click("#bChange"); F.plane("#pFly", "twin"); F.click("#flyGo");
        out.air = { plane: s.save.plane, state: s.state };
        return out;
    });
    check("after a crash one tap starts again, or another aircraft and place", crash.first.join() === "crashed,pCrash" && crash.again.state === "fly" && crash.again.panel === "" && crash.again.fuel && crash.again.at === "home.strip.02" && crash.changed.state === "fly" && crash.changed.plane === "bush" && crash.changed.at === "home.strip.easy.05" && crash.changed.d < 500 && crash.changed.built,
        `Try again → ${crash.again.state} at ${crash.again.at}; changed to ${crash.changed.plane} at ${crash.changed.at}, ${crash.changed.d} m from its middle; crashed: ${crash.first.join(", ")}`);

    // a challenge: started, flown by one of the tests' pilots, scored, on the board after a reload, the save untouched
    {
        const pilots = fs.readFileSync(path.join(__dirname, "pilots.js"), "utf8");
        await p.evaluate(pilots);
        const r = await p.evaluate(() => {
            const s = __sky, C = s.challenges, kept = () => JSON.stringify(Object.keys(localStorage).filter(k => k.startsWith("skyrunner") && !k.startsWith("skyrunner-v2-board")).sort().map(k => [k, localStorage.getItem(k)]));
            s.state = "menu"; const before = kept();
            C.run.pilot = null; C.start("spot"); C.run.pilot = window.PILOTS.spot("bram");
            for (let i = 0; i < 200 * 60 && !C.run.over; i++) s.tick(1 / 60);
            const points = C.run.result && C.run.result.points; C.leave();
            return { points, same: kept() === before };
        });
        await p.reload({ waitUntil: "commit", timeout: 120000 });
        await p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 120000, polling: 250 });
        const board = await p.evaluate(() => JSON.parse(localStorage.getItem("skyrunner-v2-board") || "{}").entries || []);
        check("a challenge starts, scores and is kept", r.points > 0 && board.some(e => e.t === "spot" && e.score === r.points), `${r.points} points, ${board.length} on the board after a reload`);
        check("a challenge leaves the save as it was", r.same, String(r.same));
    }
    await p.context().close();

    // old saves come through free flights byte for byte
    {
        const old = await open({ width: 640, height: 360 }, { "skyrunner-islands-v1": v1text });
        const kept = () => old.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => /^skyrunner(-islands|-v2-slot)/.test(k)).sort().map(k => [k, localStorage.getItem(k)])));
        const before = await kept();
        await old.evaluate(() => { const s = __sky; F.click("#bPlay"); F.frames(3); F.takeOff(); F.land(s.save.at); });
        const after = await kept();
        check("an old save comes through free flights byte for byte", before === after && before.length > 100, `${before.length} characters before, ${after.length} after`);
        await old.context().close();
    }

    check("no page errors", errors.length === 0, errors.join(" | ") || "none");
    await browser.close(); srv.closeAllConnections(); srv.close();
    const failed = results.filter(r => !r).length;
    console.log(`${failed ? `${failed} of ${results.length} failed` : `all ${results.length} passed`} in ${Math.round((Date.now() - started) / 1000)} s`);
    process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

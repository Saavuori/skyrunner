// Records the golden flights: tests/fixtures/golden-flights.json, the web build's flight model flown by a scripted
// pilot, for the C# port's replay test (quest/Tests/Core.Tests/GoldenFlightTests.cs).
//   export NODE_PATH="C:/Users/samps/AppData/Local/skyrunner-tools/node_modules"   # Playwright, as for tests/
//   node quest/tools/record-flights.js
// Loads the game headless (SwiftShader, the render loop held as tests/flight.test.js holds it) and steps the flight
// model itself at 240 Hz: the simple engine, the flaps and spoilers, a steady wind, the fuel, then physics(), as
// tick.js's flightStep does without the pilot's input shaping, the assists, systems and weather, which are not part
// of the port. The pilot is a small autopilot in the page; its outputs are rounded to 1e-4, change every 6 steps
// and are stored, so the replay feeds the C# model the same inputs. Stored for each flight: the aircraft (save.plane,
// save.up, and the SP and MASS spec() made of them), the control profile, the land the ground is made of, the wind,
// the full starting state (the wheels' contact state too), the inputs, and the state every 24 steps (0.1 s).
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(ROOT, "tests", "fixtures", "golden-flights.json");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png",
    ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".bin": "application/octet-stream", ".wasm": "application/wasm", ".ktx2": "image/ktx2", ".webp": "image/webp" };

function serve() {
    const srv = http.createServer((req, res) => {
        const p = new URL(req.url, "http://x").pathname;
        const file = path.join(ROOT, decodeURIComponent(p === "/" ? "/index.html" : p));
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(ok => srv.listen(0, () => ok(srv)));
}

// the flights: [name, profile, plane, upgrade levels, seconds, setup, pilot] (setup and pilot run in the page)
const FLIGHTS = [
    { name: "takeoff-climb", profile: "arcade", plane: "runner", up: {}, seconds: 45, kind: "takeoff", wind: [0, 0, 0] },
    { name: "turn", profile: "pilot", plane: "bush", up: { engine: 2, wing: 1, gear: 1 }, seconds: 45, kind: "turn", wind: [0, 0, 0] },
    { name: "glide-landing", profile: "arcade", plane: "runner", up: { wing: 2 }, seconds: 80, kind: "landing", wind: [0, 0, 0] },
    { name: "crosswind-takeoff", profile: "pilot", plane: "twin", up: { engine: 3 }, seconds: 40, kind: "takeoff", cross: 5, cargo: 50 },
];

// runs in the page: one flight, returned as plain data
async function fly(F) {
    const s = window.__sky, sys = await import("/src/flight/systems.js"), ph = await import("/src/flight/physics.js"), jobs = await import("/src/world/jobs.js");
    const sv = s.save;
    sv.profile = F.profile; sv.plane = F.plane;
    for (const k of Object.keys(sv.up)) sv.up[k] = F.up[k] || 0;
    sv.at = "home.strip.00";
    s.spec();
    s.refreshLand();
    s.respawn();
    s.setWeather("calm"); s.setWind(0);
    const st = s.st, V3 = st.pos.constructor, Q = st.q.constructor, h = 1 / 240;
    const rw = s.island(0).rw;
    // the runway's direction the way we go (+1 along dx, dz), its right and its centre
    let dir = new V3(0, 0, -1).applyQuaternion(st.q); const sense = dir.x * rw.dx + dir.z * rw.dz >= 0 ? 1 : -1;
    const d = new V3(rw.dx * sense, 0, rw.dz * sense), right = new V3(-d.z, 0, d.x);
    st.t = 0; st.cargo = F.cargo || 0; st.thr = 0; st.rpm = 0; st.flaps = 0; st.flapPos = 0; st.spoil = 0; st.spoilPos = 0; st.brake = false; st.trim = 0;
    st.fuel = s.SP.cap; st.cht = 90; st.hot = 1; st.feed = 1; st.gz = 1; st.airT = 0; st.tdT = 0; st.impact = 0; st.drift = 0; st.ias = 0;
    for (const wh of s.WHEELS) { wh.on = false; wh.first = false; wh.comp = 0; }
    if (F.kind === "turn") {
        st.pos.set(rw.x, 600, rw.z); st.vel.set(0, 0, -48); st.q.set(0, 0, 0, 1); st.w.set(0, 0, 0);
        st.thr = st.rpm = 0.7; st.airT = 10;
    } else if (F.kind === "landing") {
        // on the extended centre line 1600 m out, on a 3° slope down to 120 m past the threshold, at 31 m/s, flaps down
        const td = new V3(rw.x, 0, rw.z).addScaledVector(d, -(rw.len / 2 - 120)), D = 1600;
        st.pos.copy(td).addScaledVector(d, -D); st.pos.y = rw.elev + 1.45 + D * 0.0524;
        st.vel.copy(d).multiplyScalar(31); st.vel.y = -31 * 0.0524;
        st.q.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-d.x, -d.z)); st.w.set(0, 0, 0);
        st.flaps = 2; st.flapPos = 2; st.thr = st.rpm = 0.25; st.airT = 10;
    }
    if (F.cross) ph.windV.set(right.x * -F.cross, 0, right.z * -F.cross);   // from the right
    else ph.windV.set(F.wind[0], F.wind[1], F.wind[2]);
    st.wheels = F.kind === "takeoff" ? 3 : 0; st.alpha = st.beta = 0;   // what the pilot reads before the first step
    const land = s.land.map(is => is.id), genRw = jobs.genRw.length;
    const W = () => s.WHEELS.map(wh => [!!wh.on, !!wh.first, wh.comp]);
    const start = { pos: st.pos.toArray(), vel: st.vel.toArray(), q: st.q.toArray(), w: st.w.toArray(), thr: st.thr, rpm: st.rpm, feed: st.feed, cht: st.cht, hot: st.hot, fuel: st.fuel,
        flaps: st.flaps, flapPos: st.flapPos, spoil: st.spoil, spoilPos: st.spoilPos, brake: st.brake, t: st.t, gz: st.gz, cargo: st.cargo, trim: st.trim, airT: st.airT, tdT: st.tdT,
        impact: st.impact, drift: st.drift, ias: st.ias, wheels: W() };
    const SP = JSON.parse(JSON.stringify(s.SP)), MASS = s.AC[F.plane].mass;

    const c = { e: 0, a: 0, r: 0 }, q4 = v => Math.round(Math.max(-1, Math.min(1, v)) * 1e4) / 1e4;
    const controls = [], states = [];
    const N = Math.round(F.seconds * 240);
    let onGround = 0, flare = false, done = null;
    const rec = i => states.push([i, ...st.pos.toArray(), ...st.vel.toArray(), ...st.q.toArray(), ...st.w.toArray(), st.rpm, st.fuel, st.cht, st.feed, st.gz, st.wheels, st.impact, st.drift]);
    rec(0);
    for (let i = 0; i < N; i++) {
        if (i % 6 === 0) {
            const f = new V3(0, 0, -1).applyQuaternion(st.q), r = new V3(1, 0, 0).applyQuaternion(st.q);
            const pitch = Math.asin(Math.max(-1, Math.min(1, f.y))), bank = Math.asin(Math.max(-1, Math.min(1, -r.y)));
            const he = Math.atan2(d.x * f.z - d.z * f.x, d.x * f.x + d.z * f.z), off = (st.pos.x - rw.x) * right.x + (st.pos.z - rw.z) * right.z;
            const vlat = st.vel.x * right.x + st.vel.z * right.z, t = i * h;
            let e = 0, a = 0, rr = 0, thr = st.thr, flaps = st.flaps, brake = false;
            const hold = (pitchT, bankT) => { e = 3 * (pitchT - pitch) - 1.2 * st.w.x; a = 2 * (bankT - bank) + 0.5 * st.w.z; };
            if (F.kind === "takeoff") {
                thr = 1; flaps = t < 18 ? 1 : 0;
                const heD = Math.max(-0.25, Math.min(0.25, -0.004 * off - 0.02 * vlat));
                if (st.wheels > 0 && st.ias < 26) { e = -0.1; a = F.cross ? 0.15 : 0; rr = -3 * (he - heD) + 0.8 * st.w.y; }
                else { hold(st.ias < 30 ? 0.10 : 0.13, st.wheels > 0 || st.pos.y - s.groundAt(st.pos.x, st.pos.z) < 15 ? 0 : Math.max(-0.3, Math.min(0.3, 2 * (heD - he)))); rr = st.wheels > 0 ? -3 * (he - heD) + 0.8 * st.w.y : -1.5 * st.beta; }
            } else if (F.kind === "turn") {
                thr = 0.75;
                hold(0.04 + 0.01 * (600 - st.pos.y) - 0.03 * st.vel.y, t < 3 ? 0.17 * t : 0.5);
                rr = -1.2 * st.beta;
            } else {
                const dist = (st.pos.x - (rw.x - d.x * (rw.len / 2 - 120))) * -d.x + (st.pos.z - (rw.z - d.z * (rw.len / 2 - 120))) * -d.z;   // to the aiming point, + before it
                const gh = st.pos.y - 1.45 - s.groundAt(st.pos.x, st.pos.z), glide = rw.elev + 1.45 + Math.max(0, dist) * 0.0524;
                const heD = Math.max(-0.25, Math.min(0.25, -0.004 * off - 0.03 * vlat));
                if (st.wheels > 0) onGround++;
                if (!flare && gh < 6) flare = true;
                if (onGround > 0) {
                    thr = 0; flaps = 2; brake = onGround > 60; hold(0.02, 0); rr = -3 * (he - heD) + 0.8 * st.w.y;
                    if (st.ias < 1) done = done ?? i;
                } else if (flare) {
                    thr = 0; hold(Math.min(0.10, 0.02 + 0.02 * (6 - gh)), Math.max(-0.15, Math.min(0.15, 2 * (heD - he)))); rr = -1.2 * st.beta;
                } else {
                    thr = Math.max(0, Math.min(1, 0.3 + 0.05 * (glide - st.pos.y) - 0.15 * (st.vel.y + 31 * 0.0524)));
                    hold(-0.02 + 0.03 * (st.ias - 31), Math.max(-0.3, Math.min(0.3, 2 * (heD - he)))); rr = -1.2 * st.beta;
                }
            }
            c.e = q4(e); c.a = q4(a); c.r = q4(rr); st.thr = Math.max(0, Math.min(1, Math.round(thr * 1e4) / 1e4)); st.flaps = flaps; st.brake = brake;
            controls.push([i, c.e, c.a, c.r, st.thr, st.flaps, st.spoil, st.brake ? 1 : 0]);
        }
        // tick.js flightStep, without the input shaping, assists, systems and weather
        sys.ENGINES.simple.tick(h);
        st.flapPos += Math.max(-h * 0.6, Math.min(h * 0.6, st.flaps - st.flapPos));
        st.spoilPos += Math.max(-h * 1.5, Math.min(h * 1.5, st.spoil - st.spoilPos));
        if (st.fuel > 0) { st.fuel -= h * s.SP.burn * (0.12 + 0.88 * st.rpm); if (st.fuel <= 0) st.fuel = 0; }
        st.t += h;
        s.physics(h, c);
        if (s.state !== "fly") return { name: F.name, trace: states.slice(-12).map(x => [x[0], x[2].toFixed(2), Math.hypot(x[4], x[5], x[6]).toFixed(1), x[20], controls[controls.length - 1].slice(1, 4).join(" ")]).join("\n"), crashed: s.state + ": " + document.getElementById("crashWhy").textContent + " " + document.getElementById("crashTxt").textContent, at: i };
        if ((i + 1) % 24 === 0) rec(i + 1);
    }
    return { name: F.name, profile: F.profile, plane: F.plane, up: Object.assign({}, sv.up), SP, MASS, land, genRw, windV: ph.windV.toArray(), steps: N, every: 24, start, controls, states,
        stopped: done, end: { pos: st.pos.toArray(), ias: st.ias, wheels: st.wheels, impact: st.impact, drift: st.drift } };
}

(async () => {
    const srv = await serve();
    const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
    const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
    await page.goto(`http://localhost:${srv.address().port}/index.html?noenv`);
    await page.waitForFunction(() => window.__raf && window.__sky, null, { polling: 250, timeout: 120000 });
    await page.evaluate(() => window.__raf(performance.now()));
    await page.evaluate(() => window.__sky.ready);
    const flights = [];
    for (const F of FLIGHTS) {
        const r = await page.evaluate(fly, F);
        if (r.crashed) { console.error(`${F.name}: crashed (${r.crashed}) at step ${r.at}\n${r.trace}`); process.exitCode = 1; continue; }
        const e = r.end;
        console.log(`${F.name}: ${r.steps} steps, ${r.controls.length} inputs, end at y ${e.pos[1].toFixed(1)} m, ${e.ias.toFixed(1)} m/s, ${e.wheels} wheels down${r.stopped != null ? `, stopped at step ${r.stopped}` : ""}; land ${r.land.length}, genRw ${r.genRw}`);
        flights.push(r);
    }
    await browser.close(); srv.close();
    if (errors.length) { console.error("page errors:\n" + errors.join("\n")); process.exitCode = 1; }
    if (process.exitCode) return;
    const doc = { note: "Written by quest/tools/record-flights.js: the web build's flight model flown by a scripted pilot, for the C# port's replay (quest/Tests/Core.Tests/GoldenFlightTests.cs). states: [step, pos xyz, vel xyz, q xyzw, w xyz, rpm, fuel, cht, feed, gz, wheels, impact, drift]; controls: [step, e, a, r, thr, flaps, spoil, brake].",
        h: 1 / 240, flights };
    fs.writeFileSync(OUT, JSON.stringify(doc) + "\n");
    console.log("wrote", path.relative(ROOT, OUT));
})();

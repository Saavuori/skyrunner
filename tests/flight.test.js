// Flight-model checks: run the real game in headless Chromium and step its simulation directly.
//   node tests/flight.test.js
// Needs Playwright (with its Chromium). three.js is in vendor/, so no network is needed apart from the fonts.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png" };

function serve() {
    const srv = http.createServer((req, res) => {
        const file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(ok => srv.listen(0, () => ok(srv)));
}

// runs inside the page: helpers that drive the game's own simulation
function helpers() {
    const s = window.__sky, KT = 1.944;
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
        const rw = s.island(s.save.at).rw, f = new s.st.pos.constructor(0, 0, -1).applyQuaternion(s.st.q);
        const sense = f.x * rw.dx + f.z * rw.dz >= 0 ? 1 : -1, rx = -rw.dz * sense, rz = rw.dx * sense;
        const off = (s.st.pos.x - rw.x) * rx + (s.st.pos.z - rw.z) * rz, vr = s.st.vel.x * rx + s.st.vel.z * rz;
        s.stick.x = Math.max(-1, Math.min(1, -0.08 * off - 0.35 * vr));
    }
    window.T = {
        // a full-power take-off run on the home strip, holding the centre line, rotating at 50 kt
        // surf: the strip's surface for this run; grade: its slope the way we take off (+ uphill)
        takeoff(dt, { surf, grade } = {}) {
            reset();
            const rw = s.island(s.save.at).rw;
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
        // rolling down the home strip at 25 m/s, idle, brakes held from the start: metres to a stop, and how much
        // the left main leg jittered on the way
        stop(surf) {
            reset();
            const rw = s.island(s.save.at).rw, f = new s.st.pos.constructor(0, 0, -1).applyQuaternion(s.st.q);
            rw.surf = surf;
            s.st.vel.set(f.x * 25, 0, f.z * 25);
            s.keys.Space = true;
            const dt = 1 / 60, from = s.st.pos.clone(), comp = [];
            for (let t = 0; t < 30; t += dt) {
                steer();
                s.tick(dt);
                comp.push(s.WHEELS[0].comp);
                if (s.st.vel.length() < 0.5 || s.state !== "fly") break;
            }
            delete s.keys.Space; rw.surf = "paved";
            // jitter: the leg's movement from one frame to the next, so the slow settle as the brakes load the gear doesn't count
            let j = 0; for (let i = 1; i < comp.length; i++) j += (comp[i] - comp[i - 1]) ** 2;
            return { m: Math.hypot(s.st.pos.x - from.x, s.st.pos.z - from.z), shake: Math.sqrt(j / (comp.length - 1)) * 1000 };
        },
        // idle power, hold the height with the elevator until the wing stalls; returns the speed in knots
        stall({ cargo = 0 } = {}) {
            reset({ cargo });
            inAir(500, 45);
            s.st.thr = s.st.rpm = 0;
            const dt = 1 / 60;
            for (let t = 0; t < 120; t += dt) {
                // a gentle pilot: hold the height, and damp the pitch rate so no gust or overshoot stalls the wing early
                s.stick.y = Math.max(-1, Math.min(1, -0.15 * s.st.vel.y + 0.01 * (500 - s.st.pos.y) - 1.2 * s.st.w.x + 0.2));
                s.stick.x = Math.max(-1, Math.min(1, -3 * bank() + 0.8 * s.st.w.z));
                s.tick(dt);
                if (s.st.alpha > 0.27) return s.st.ias * KT;
            }
            return null;
        },
        // stick held back with hands off the ailerons for `secs`: the largest bank reached, in degrees
        pullAndHold({ v, pull, secs = 3, assist = false }) {
            reset({ assist });
            inAir(600, v);
            s.st.thr = s.st.rpm = 0;
            const dt = 1 / 60;
            let worst = 0;
            for (let t = 0; t < secs; t += dt) {
                s.stick.y = pull; s.stick.x = 0;
                s.tick(dt);
                worst = Math.max(worst, Math.abs(bank()));
            }
            return worst * 180 / Math.PI;
        },
        // stall with the stick fully back, then recover: stick forward and level the wings with the ailerons
        recover() {
            reset({ assist: false });
            inAir(600, 30);
            s.st.thr = s.st.rpm = 0;
            const dt = 1 / 60;
            for (let t = 0; t < 2.5; t += dt) { s.stick.y = 1; s.tick(dt); }
            const lost = s.st.pos.y;
            for (let t = 0; t < 6; t += dt) {
                s.stick.y = s.st.alpha > 0.12 ? -0.4 : Math.max(-1, Math.min(1, 0.3 - 0.2 * s.st.vel.y));
                s.stick.x = Math.max(-1, Math.min(1, -2 * bank() + 0.6 * s.st.w.z));
                s.st.thr = 1;
                s.tick(dt);
            }
            return { alpha: s.st.alpha * 180 / Math.PI, bank: bank() * 180 / Math.PI, lost: 600 - Math.min(lost, s.st.pos.y) };
        },
        // a crabbed approach to the home runway in a crosswind from the right (m/s), from 6 m: hold a gentle sink,
        // the wings level and the speed, and touch down without any rudder of our own. Returns the measured drift.
        crosswind({ cross, assist }) {
            reset({ assist });
            const rw = s.island(s.save.at).rw, fx = rw.dx, fz = rw.dz;
            s.setWind(cross, Math.atan2(-fz, -fx));
            const gs = 31;
            s.st.pos.set(rw.x - fx * (rw.len / 2 - 60), rw.elev + 1.55 + 6, rw.z - fz * (rw.len / 2 - 60));
            s.st.vel.set(fx * gs, -1, fz * gs);
            // nose into the wind: heading along the air's motion past the plane, so the track runs down the runway
            const shear = 0.45 + 6 / 60, ax = fx * gs - fz * cross * shear, az = fz * gs + fx * cross * shear;
            s.st.q.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-ax, -az));
            s.st.w.set(0, 0, 0); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false;
            s.st.flaps = 2; s.st.flapPos = 2; s.st.thr = s.st.rpm = 0.3;
            const dt = 1 / 60;
            let touched = false;
            for (let t = 0; t < 15; t += dt) {
                if (s.st.wheels === 0) {
                    s.stick.y = Math.max(-1, Math.min(1, -0.5 * (s.st.vel.y + 1.1) - 1.2 * s.st.w.x + 0.1));
                    s.stick.x = Math.max(-1, Math.min(1, -3 * bank() + 0.8 * s.st.w.z));
                    s.st.thr = Math.max(0, Math.min(1, 0.3 + 0.08 * (gs - Math.hypot(s.st.vel.x, s.st.vel.z))));
                } else { s.stick.y = 0; s.stick.x = 0; s.st.thr = 0; }
                s.tick(dt);
                if (s.state !== "fly") return { crashed: true, drift: s.st.drift };
                if (s.st.wheels > 0) touched = true;
                if (touched && s.st.tdT <= 0) return { crashed: false, drift: s.st.lastDrift, heavy: s.st.lastHeavy };
            }
            return null;
        },
        // hands-off cruise with assists off: the airspeed the plane settles at for a given trim
        trimmedSpeed(trim) {
            reset({ assist: false });
            inAir(600, 45);
            s.st.thr = s.st.rpm = 0.6; s.st.trim = trim;
            const dt = 1 / 60;
            let sum = 0, n = 0;
            for (let t = 0; t < 50; t += dt) {
                s.stick.x = Math.max(-1, Math.min(1, -3 * bank() + 0.8 * s.st.w.z));   // wings level only: pitch is left to the trim
                s.tick(dt);
                if (s.state !== "fly") return null;
                if (t > 35) { sum += s.st.ias; n++; }
            }
            return { kt: sum / n * KT, trim: s.st.trim };
        },
        // the trim keys wind the trim, and without assists it stays put on the ground
        trimKeys() {
            reset({ assist: false });
            s.keys.BracketRight = true;
            for (let t = 0; t < 1; t += 1 / 60) s.tick(1 / 60);
            s.keys.BracketRight = false;
            const wound = s.st.trim;
            for (let t = 0; t < 3; t += 1 / 60) s.tick(1 / 60);
            return { wound, kept: s.st.trim };
        },
        // a long full-power run-up against the brakes: the engine heats past the red line and loses power
        runUp(secs) {
            reset();
            s.keys.Space = true; s.st.thr = 1; s.st.fuel = 999;   // a full tank burns out in about two minutes at full power
            for (let t = 0; t < secs; t += 1 / 30) s.tick(1 / 30);
            s.keys.Space = false;
            return { cht: s.st.cht, hot: s.st.hot };
        },
        // hands-off level flight at 250 m for 40 s, straight at a shower or in calm air: height lost and how much
        // the wings were rocked
        shower(on) {
            reset();
            inAir(250, 50);
            s.st.thr = s.st.rpm = 0.65;
            if (on) { s.setWeather("showers", 7, s.st.pos, s.st.pos); const c = s.wx.cells[0]; c.x = 0; c.z = -1100; c.R = 700; s.wx.cells.length = 1; s.wx.therm = 0; }   // the shower alone: the cumulus around it sit at random
            s.setWind(0);
            const dt = 1 / 60;
            let rock = 0, n = 0, low = 1e9;
            for (let t = 0; t < 40; t += dt) {
                s.stick.x = Math.max(-1, Math.min(1, -1.5 * bank()));
                s.tick(dt);
                if (s.state !== "fly") return { crashed: true };
                rock += s.st.w.z * s.st.w.z; n++; low = Math.min(low, s.st.pos.y);
            }
            const out = { lost: 250 - low, rock: Math.sqrt(rock / n) * 57.3 };
            s.setWeather("calm");
            return out;
        },
        // pitch acceleration from one physics step with no stick input, at 6° angle of attack
        pitchKick(cargo) {
            reset({ cargo, assist: false });
            inAir(500, 40);
            s.st.vel.set(0, -40 * Math.sin(0.1), -40 * Math.cos(0.1));
            s.st.thr = s.st.rpm = 0.5;
            s.physics(1 / 240, { e: 0, a: 0, r: 0 });
            return s.st.w.x * 240;
        },
    };
}

const results = [];
function check(name, ok, detail) { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`); }

(async () => {
    const srv = await serve();
    const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    // hold the render loop: run one frame to build the world, then step the simulation by hand
    await page.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
    await page.goto(`http://localhost:${srv.address().port}/index.html`);
    await page.waitForFunction(() => window.__raf && window.__sky);
    await page.evaluate(() => window.__raf(performance.now()));
    await page.evaluate(helpers);

    const slow = await page.evaluate(() => T.takeoff(1 / 30)), fast = await page.evaluate(() => T.takeoff(1 / 144));
    check("take-off run", slow && slow.m > 120 && slow.m < 450, slow ? `${slow.m} m in ${slow.s.toFixed(1)} s at 30 fps` : "never left the ground");
    check("same physics at any frame rate", slow && fast && Math.abs(slow.m - fast.m) / slow.m < 0.03, `${slow && slow.m} m at 30 fps, ${fast && fast.m} m at 144 fps`);

    const runs = {};
    for (const surf of ["paved", "gravel", "grass"]) runs[surf] = await page.evaluate(surf => T.takeoff(1 / 60, { surf }), surf);
    check("grass and gravel lengthen the take-off run", runs.grass && runs.gravel && runs.grass.m > runs.gravel.m && runs.gravel.m > runs.paved.m && runs.grass.m > runs.paved.m * 1.15,
        `paved ${runs.paved.m} m, gravel ${runs.gravel && runs.gravel.m} m, grass ${runs.grass && runs.grass.m} m`);
    const stops = {};
    for (const surf of ["paved", "gravel", "grass"]) stops[surf] = await page.evaluate(surf => T.stop(surf), surf);
    check("brakes stop you sooner on asphalt", stops.grass.m > stops.gravel.m && stops.gravel.m > stops.paved.m * 1.15,
        `from 49 kt: paved ${stops.paved.m.toFixed(0)} m, gravel ${stops.gravel.m.toFixed(0)} m, grass ${stops.grass.m.toFixed(0)} m`);
    check("unpaved strips are bumpy", stops.gravel.shake > stops.paved.shake * 3 && stops.grass.shake > stops.paved.shake * 3,
        `gear leg jitter ${stops.paved.shake.toFixed(2)} mm a frame paved, ${stops.gravel.shake.toFixed(2)} gravel, ${stops.grass.shake.toFixed(2)} grass`);
    const up = await page.evaluate(() => T.takeoff(1 / 60, { grade: 0.02 })), down = await page.evaluate(() => T.takeoff(1 / 60, { grade: -0.02 }));
    check("taking off uphill takes more runway", up && down && up.m > runs.paved.m * 1.05 && down.m < runs.paved.m * 0.95, `2% uphill ${up && up.m} m, level ${runs.paved.m} m, 2% downhill ${down && down.m} m`);

    const vs = await page.evaluate(() => T.stall()), vsLoaded = await page.evaluate(() => T.stall({ cargo: 400 }));
    check("clean stall speed", vs && vs > 35 && vs < 60, `${vs && vs.toFixed(1)} kt`);
    check("cargo raises the stall speed", vs && vsLoaded && vsLoaded / vs > 1.08 && vsLoaded / vs < 1.3, `${vsLoaded && vsLoaded.toFixed(1)} kt with 400 kg (${(vsLoaded / vs).toFixed(2)}×)`);

    const calm = await page.evaluate(() => T.pullAndHold({ v: 45, pull: 0.25 }));
    const drop = await page.evaluate(() => T.pullAndHold({ v: 30, pull: 1, secs: 4 }));
    const dropAssist = await page.evaluate(() => T.pullAndHold({ v: 30, pull: 1, secs: 4, assist: true }));
    check("wings stay level in an unstalled pull", calm < 5, `${calm.toFixed(1)}° of bank`);
    check("a wing drops in a full stall", drop > 15, `${drop.toFixed(1)}° of bank`);
    check("assists soften the wing drop", dropAssist < drop, `${dropAssist.toFixed(1)}° with assists on`);

    const rec = await page.evaluate(() => T.recover());
    check("a stall is recoverable", rec.alpha < 12 && Math.abs(rec.bank) < 15, `${rec.alpha.toFixed(1)}° angle of attack and ${rec.bank.toFixed(1)}° of bank 6 s into the recovery, ${rec.lost.toFixed(0)} m of height lost`);

    const calmLand = await page.evaluate(() => T.crosswind({ cross: 0, assist: false }));
    const crabLand = await page.evaluate(() => T.crosswind({ cross: 6, assist: false }));
    const kickLand = await page.evaluate(() => T.crosswind({ cross: 6, assist: true }));
    const say = r => !r ? "never touched down" : `${r.drift.toFixed(2)} m/s of drift${r.crashed ? ", gear collapsed" : r.heavy ? ", heavy" : ""}`;
    check("a straight touchdown in calm air counts as straight", calmLand && !calmLand.crashed && !calmLand.heavy && calmLand.drift < 1, `${say(calmLand)} (engine torque yaws the nose a little with no rudder)`);
    check("touching down in a crab slides the wheels sideways", crabLand && crabLand.drift >= 1, `12 kt crosswind, no rudder: ${say(crabLand)}`);
    check("assists straighten the nose before touchdown", kickLand && !kickLand.crashed && crabLand && kickLand.drift < crabLand.drift && kickLand.drift < 1.5, `same approach with assists: ${say(kickLand)}`);

    const k0 = await page.evaluate(() => T.pitchKick(0)), k1 = await page.evaluate(() => T.pitchKick(400));
    check("a loaded hold pitches the nose up", k1 > k0 + 0.05, `pitch acceleration ${k0.toFixed(3)} → ${k1.toFixed(3)} rad/s² with 400 kg`);

    const tUp = await page.evaluate(() => T.trimmedSpeed(0.15)), t0 = await page.evaluate(() => T.trimmedSpeed(0)), tDn = await page.evaluate(() => T.trimmedSpeed(-0.15));
    check("trim sets the hands-off speed", tUp && t0 && tDn && tUp.kt < t0.kt - 4 && tDn.kt > t0.kt + 4,
        `hands-off with assists off: ${tUp && tUp.kt.toFixed(0)} kt trimmed nose up, ${t0 && t0.kt.toFixed(0)} kt neutral, ${tDn && tDn.kt.toFixed(0)} kt nose down`);
    const tk = await page.evaluate(() => T.trimKeys());
    check("manual trim winds and stays", tk.wound > 0.2 && Math.abs(tk.kept - tk.wound) < 1e-6, `] held 1 s: trim ${tk.wound.toFixed(2)}, ${tk.kept.toFixed(2)} after 3 s on the ground`);
    const ct = await page.evaluate(() => ({ climb: __sky.chtTarget(1, 35), cruise: __sky.chtTarget(0.7, 55), still: __sky.chtTarget(1, 0), red: __sky.CHT.red }));
    check("full-power climb runs in the green", ct.climb < ct.red - 10 && ct.cruise < ct.climb && ct.still > ct.red, `settles at ${ct.climb.toFixed(0)}°C climbing at 68 kt, ${ct.cruise.toFixed(0)}°C cruising at 70%, ${ct.still.toFixed(0)}°C standing still at full power (red line ${ct.red})`);
    const ru = await page.evaluate(() => T.runUp(15)), ruLong = await page.evaluate(() => T.runUp(150));
    check("a long run-up overheats the engine", ru.hot === 1 && ruLong.cht > ct.red && ruLong.hot < 0.95, `15 s: ${ru.cht.toFixed(0)}°C, 150 s: ${ruLong.cht.toFixed(0)}°C and ${(100 - ruLong.hot * 100).toFixed(0)}% of the power gone`);

    const fcs = await page.evaluate(() => {
        const s = __sky, t = s.island(5), kinds = {}, trips = s.save.trips;
        for (let i = 0; i < 60; i++) { s.save.trips = i; const k = s.forecast(t).kind; kinds[k] = (kinds[k] || 0) + 1; }
        s.save.trips = 3; const a = JSON.stringify(s.forecast(t)), b = JSON.stringify(s.forecast(t));
        s.save.trips = trips;
        return { kinds, same: a === b };
    });
    check("the weather changes between flights", fcs.same && Object.keys(fcs.kinds).length >= 4 && (fcs.kinds.fair || 0) > 10, `60 flights to island 6: ${Object.entries(fcs.kinds).map(([k, v]) => `${v} ${k}`).join(", ")}; the same flight always gets the same forecast`);
    const air = await page.evaluate(() => {
        const s = __sky; s.setWeather("showers", 7, { x: 0, z: 0 }, { x: 0, z: 0 });
        const c = s.wx.cells[0], P = s.st.pos.constructor;
        const inside = Object.assign({}, s.airAt(new P(c.x + 50, 200, c.z))), outside = Object.assign({}, s.airAt(new P(c.x + 5000, 200, c.z + 5000)));
        const low = Object.assign({}, s.airAt(new P(c.x + c.R * 0.5, 30, c.z)));
        s.setWeather("calm");
        return { inside, outside, low };
    });
    check("air sinks under a shower", air.inside.up < -2 && air.inside.turb > 1 && Math.abs(air.outside.up) < 0.01 && Math.hypot(air.low.ox, air.low.oz) > 2,
        `${air.inside.up.toFixed(1)} m/s in the heart of it, ${Math.hypot(air.low.ox, air.low.oz).toFixed(1)} m/s blowing out of it near the ground, ${air.outside.up.toFixed(1)} m/s outside`);
    const calmRun = await page.evaluate(() => T.shower(false)), wetRun = await page.evaluate(() => T.shower(true));
    check("flying through a shower costs height and is bumpy", !wetRun.crashed && wetRun.lost > calmRun.lost + 15 && wetRun.rock > calmRun.rock * 2,
        `hands-off for 40 s: ${calmRun.lost.toFixed(0)} m lost and ${calmRun.rock.toFixed(1)}°/s of rocking in calm air, ${wetRun.lost.toFixed(0)} m and ${wetRun.rock.toFixed(1)}°/s through a shower`);

    const tod = await page.evaluate(() => {
        const s = __sky, lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, out = {};
        for (const h of [12, 18.2, 0]) { s.clock = h; out[h] = { sun: s.sunAt(h).y, sky: lum(s.SKY.zenith), lamp: s.landLight.intensity, glow: s.rwGlowMat.uniforms.uK.value }; }
        s.clock = 10; s.respawn(); s.st.thr = 0; const c0 = s.clock;
        for (let t = 0; t < 60; t += 1 / 30) s.tick(1 / 30);
        out.ran = s.clock - c0;
        s.clock = 9;
        return out;
    });
    check("the sun crosses the sky and sets", tod[12].sun > 0.8 && Math.abs(tod[18.2].sun) < 0.1 && tod[0].sun < -0.8 && tod[0].sky < tod[12].sky * 0.2,
        `sun height ${tod[12].sun.toFixed(2)} at noon, ${tod[18.2].sun.toFixed(2)} at 18:12, ${tod[0].sun.toFixed(2)} at midnight; the sky ${(tod[0].sky / tod[12].sky * 100).toFixed(0)}% as bright at night`);
    check("lights come on at night", tod[0].lamp > 1 && tod[0].glow > 0.9 && tod[12].lamp === 0 && tod[12].glow === 0, `landing light ${tod[12].lamp} by day, ${tod[0].lamp} at night; runway glow ${tod[12].glow} by day, ${tod[0].glow.toFixed(1)} at night`);
    check("the clock runs in flight", Math.abs(tod.ran - 0.2) < 0.01, `a minute on the runway moves the clock on ${(tod.ran * 60).toFixed(0)} minutes`);
    // the night sky, the runway glows and the landing light render
    await page.evaluate(() => { __sky.clock = 22; __sky.respawn(); for (let i = 0; i < 3; i++) window.__raf(performance.now() + i * 100); __sky.clock = 9; });

    const easy = await page.evaluate(() => {
        const s = __sky, out = { bad: [], dists: [] }, all = [];
        for (let m = 0; m < 14; m++) { const b = s.island(m); all.push(b, ...b.islets); }
        for (let m = 0; m < 12; m++) {
            const e = s.island(s.EASY + m), b = s.island(m), d = Math.hypot(e.x - b.x, e.z - b.z);
            out.dists.push(d);
            const w = e.wind0, cross = Math.abs(-Math.sin(w.from) * e.rw.dz + Math.cos(w.from) * e.rw.dx) * w.spd;
            if (e.rw.surf !== "paved" || e.rw.slope || e.rw.len < 650 || w.spd > 3 || cross > 1) out.bad.push(`${e.name}: strip or wind`);
            for (const o of all) if (Math.hypot(o.x - e.x, o.z - e.z) < (o.R + e.R) * 1.2) out.bad.push(`${e.name} overlaps an island`);
            for (let j = 0; j < m; j++) { const f = s.island(s.EASY + j); if (Math.hypot(f.x - e.x, f.z - e.z) < (f.R + e.R) * 1.5) out.bad.push(`${e.name} overlaps ${f.name}`); }
            for (let t = 0; t < 30; t++) { s.save.trips = t; if (s.forecast(e).kind !== "fair" && s.forecast(e).kind !== "hazy") { out.bad.push(`${e.name} gets showers`); break; } }
        }
        s.save.trips = 0;
        const max = s.save.max; s.save.max = 0;
        out.jobs = s.jobsAt(s.island(0)).map(j => s.island(j.to).name + (s.island(j.to).easy ? " (easy)" : ""));
        s.save.max = max;
        return out;
    });
    check("an easy island beside every main island", easy.bad.length === 0 && Math.min(...easy.dists) > 1400 && Math.max(...easy.dists) < 2500,
        easy.bad.join("; ") || `12 islands ${(Math.min(...easy.dists) / 1000).toFixed(1)} to ${(Math.max(...easy.dists) / 1000).toFixed(1)} km from their main island, paved, level, into a light wind, never showers`);
    check("easy islands get cargo jobs", easy.jobs.some(j => j.includes("(easy)")), `jobs from Home Key: ${easy.jobs.join(", ")}`);

    const types = await page.evaluate(() => {
        const s = __sky, count = {}, bad = [], high = [];
        for (let n = 0; n < 40; n++) {
            const is = s.island(n), rw = is.rw;
            count[is.type] = (count[is.type] || 0) + 1;
            if (n < 4 && is.type !== "tropical") bad.push(`${is.name} is ${is.type}`);
            if (is.type === "rocky") high.push(rw.elev);
            // the strip is flat land at its own height, and both approaches are clear: on a 3° path from 1.5 km out
            // to the threshold the ground stays well below it: half the path's height, and at least 15 m once that is reached
            for (const f of [-0.45, 0, 0.45]) for (const c of [-rw.hw + 2, 0, rw.hw - 2]) {
                const x = rw.x + rw.dx * f * rw.len + rw.dz * c, z = rw.z + rw.dz * f * rw.len - rw.dx * c;
                if (Math.abs(s.landH(is, x, z) - s.rwElevAt(rw, x, z)) > 0.3) { bad.push(`${is.name}: strip not flat`); break; }
            }
            for (const e of [-1, 1]) for (let d = 200; d <= 1500; d += 50) {
                const x = rw.x + rw.dx * e * (rw.len / 2 + d), z = rw.z + rw.dz * e * (rw.len / 2 + d);
                if (Math.max(s.landH(is, x, z), ...is.islets.map(t => s.landH(t, x, z))) > rw.elev + d * 0.0524 - Math.min(15, d * 0.0262)) { bad.push(`${is.name} (${is.type}): ground in the approach ${d} m out`); break; }
            }
            if (is.type === "atoll") for (let k = 0; k < 200; k++) { const a = k * 2.4, d = (k % 20) / 20 * is.R * 1.3; if (s.landH(is, is.x + Math.cos(a) * d, is.z + Math.sin(a) * d) > 6) { bad.push(`${is.name}: atoll too high`); break; } }
        }
        return { count, bad, high };
    });
    check("island types", Object.keys(types.count).length === 4 && types.bad.length === 0 && types.high.every(h => h > 30),
        types.bad.join("; ") || `40 islands: ${Object.entries(types.count).map(([k, v]) => `${v} ${k}`).join(", ")}; clifftop strips at ${types.high.map(h => Math.round(h)).join(", ")} m; every strip flat and both approaches clear`);

    const planes = {};
    for (const id of ["runner", "bush", "twin"]) planes[id] = await page.evaluate(id => {
        const s = __sky; s.save.plane = id; s.spec();
        const out = { paved: T.takeoff(1 / 60), grass: T.takeoff(1 / 60, { surf: "grass" }), vs: T.stall(), side: s.sideLimit(), crates: s.SP.crates, cap: s.SP.cap };
        s.save.plane = "runner"; s.spec();
        return out;
    }, id);
    const P = planes, m = r => r ? r.m : 9999;
    check("the bush plane is the short-field one", m(P.bush.grass) < m(P.runner.grass) * 0.85 && m(P.bush.paved) < m(P.runner.paved) && P.bush.vs < P.runner.vs - 3 && P.bush.side < P.runner.side,
        `grass take-off ${m(P.bush.grass)} m vs ${m(P.runner.grass)} m, stall ${P.bush.vs.toFixed(0)} vs ${P.runner.vs.toFixed(0)} kt, crosswind limit ${P.bush.side.toFixed(2)} vs ${P.runner.side.toFixed(2)} m/s`);
    check("the twin carries more and takes more crosswind", P.twin.paved && P.twin.crates === P.runner.crates + 4 && P.twin.cap > P.runner.cap * 1.5 && P.twin.side > P.runner.side * 1.3 && P.twin.vs > P.runner.vs,
        `paved take-off ${m(P.twin.paved)} m, ${P.twin.crates} crates, ${P.twin.cap.toFixed(0)} L, crosswind limit ${P.twin.side.toFixed(2)} m/s, stall ${P.twin.vs.toFixed(0)} kt`);

    const mi = await page.evaluate(() => {
        const s = __sky, out = {}, max = s.save.max, at = s.save.at, kinds = {};
        s.save.max = 5;
        for (let t = 0; t < 40; t++) { s.save.trips = t; for (const j of s.jobsAt(s.island(3))) kinds[j.kind] = (kinds[j.kind] || 0) + 1; }
        s.save.trips = 0; out.kinds = kinds;
        const fly = (job, setup, secs, steer) => {
            s.save.at = 0; s.save.job = job; T.reset ? 0 : 0; s.respawn(); s.setWeather("calm"); s.setWind(0);
            setup(); const dt = 1 / 60;
            for (let t = 0; t < secs; t += dt) { if (steer) steer(); s.tick(dt); if (s.state !== "fly") break; }
        };
        const to = 1, tgt = s.island(to);
        // the examiner cuts the engine once the strip is within an easy glide
        fly({ to, crates: 1, rate: 10, kind: "glide", bonus: 150, goods: "an examiner" }, () => {
            const dx = tgt.rw.x - s.st.pos.x, dz = tgt.rw.z - s.st.pos.z, L = Math.hypot(dx, dz);
            s.st.pos.set(tgt.rw.x - dx / L * 2000, 420, tgt.rw.z - dz / L * 2000); s.st.vel.set(dx / L * 45, 0, dz / L * 45);
            s.st.q.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-dx, -dz)); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0.7;
        }, 8);
        out.glide = { out: s.st.engineOut, rpm: s.st.rpm };
        // passengers: a 60° bank for six seconds costs comfort, level flight does not
        const pax = bankTo => fly({ to, crates: 2, rate: 10, kind: "passengers", goods: "passengers" }, () => {
            s.st.pos.set(0, 500, 0); s.st.vel.set(0, 0, -50); s.st.q.set(0, 0, 0, 1); s.st.w.set(0, 0, 0); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0.7;
        }, 8, () => { const r = new s.st.pos.constructor(1, 0, 0).applyQuaternion(s.st.q), b = Math.asin(Math.max(-1, Math.min(1, -r.y))); s.stick.x = Math.max(-1, Math.min(1, -3 * (b - bankTo))); s.stick.y = bankTo ? 0.25 : 0; });
        pax(0); out.calm = s.mis.comfort; pax(1.05); out.steep = s.mis.comfort; s.stick.x = s.stick.y = 0;
        // medicine: in time pays a bonus, late costs
        const pay = t => { s.save.job = { to, crates: 2, rate: 20, kind: "medical", limit: 150, goods: "medicine" }; s.mis.t = t; s.st.vel.set(0, 0, 0); const c = s.save.coins; s.arrive(to); return s.save.coins - c; };
        out.inTime = pay(100); out.late = pay(260);
        s.save.max = max; s.save.at = at; s.save.job = null;
        return out;
    });
    check("missions come up among the jobs", ["cargo", "passengers", "medical", "glide"].every(k => mi.kinds[k] > 0), Object.entries(mi.kinds).map(([k, v]) => `${v} ${k}`).join(", "));
    check("the examiner cuts the engine on the way in", mi.glide.out && mi.glide.rpm < 0.2, `engine out: ${mi.glide.out}, rpm ${(mi.glide.rpm * 100).toFixed(0)}% after the cut`);
    check("passengers mind steep banks", mi.calm > 99 && mi.steep < 90, `comfort ${mi.calm.toFixed(0)}% flying level, ${mi.steep.toFixed(0)}% after a 60° bank`);
    check("medicine pays for being on time", mi.inTime > mi.late + 20, `${mi.inTime} coins in time, ${mi.late} late`);

    // a replay of the last seconds plays from beside the strip and hands back to where it started
    const rpl = await page.evaluate(() => {
        const s = __sky; s.respawn(); s.setWeather("calm"); s.setWind(0);
        s.st.thr = 1; const dt = 1 / 20;
        for (let t = 0; t < 12; t += dt) { s.tick(dt); s.recTick(dt); }
        const len = s.REC.len; s.state = "crash";
        s.startReplay("crash"); const on = s.state === "replay", ghost = !!s.rp.ghost;
        let n = 0; const t0 = performance.now();
        for (; n < 400 && s.rp.on; n++) window.__raf(t0 + n * 50);
        return { len, on, ghost, n, after: s.state, done: !s.rp.on, ghostGone: !s.rp.ghost, crash: document.getElementById("pCrash").classList.contains("on") };
    });
    check("replays play back and return", rpl.len > 200 && rpl.on && rpl.ghost && rpl.done && rpl.ghostGone && rpl.after === "crash" && rpl.crash,
        `${rpl.len} samples recorded, played for ${rpl.n} frames, back to "${rpl.after}"`);
    const aq = await page.evaluate(() => {
        const s = __sky; s.AQ.pr = 0; s.AQ.t = 0; s.AQ.ema = 1 / 60;
        const top = s.adaptQuality(1 / 60); let low = top;
        for (let i = 0; i < 600; i++) low = s.adaptQuality(1 / 20);
        let back = low; for (let i = 0; i < 2400; i++) back = s.adaptQuality(1 / 60);
        return { top, low, back };
    });
    check("slow frames lower the resolution", aq.low < aq.top && aq.back === aq.top, `pixel ratio ${aq.top} → ${aq.low.toFixed(2)} at 20 fps → ${aq.back.toFixed(2)} at 60 fps`);

    // the cockpit view draws the full panel
    await page.evaluate(() => { __sky.respawn(); dispatchEvent(new KeyboardEvent("keydown", { code: "KeyC" })); dispatchEvent(new KeyboardEvent("keyup", { code: "KeyC" })); for (let i = 0; i < 3; i++) window.__raf(performance.now() + i * 100); });

    // the service worker caches every module, so the game starts offline
    const walk = d => fs.readdirSync(d).flatMap(f => { const p = path.join(d, f); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
    const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
    const missing = walk(path.join(ROOT, "src")).map(f => path.relative(ROOT, f).split(path.sep).join("/")).filter(f => !sw.includes(`"${f}"`));
    check("the service worker caches every module", missing.length === 0, missing.join(", ") || "all listed");

    // forests thin out with distance: all trees on the island you stand on, fewer (but some) on far ones
    const veg = await page.evaluate(() => {
        const s = window.__sky; s.respawn();
        const t0 = performance.now(); for (let i = 0; i < 3; i++) window.__raf(t0 + (i + 1) * 20);
        const here = s.island(s.save.at), cam = s.st.pos;
        const isl = s.land.filter(is => is.veg && is.veg[2].userData.n > 10).map(is => ({ d: Math.hypot(cam.x - is.x, cam.z - is.z) - is.R * 1.2, f: is.veg[2].count / is.veg[2].userData.n, here: is === here }));
        const far = isl.filter(i => i.d > 4500);
        return { home: isl.find(i => i.here)?.f, far: far.map(i => i.f), n: isl.length };
    });
    check("far forests are thinned, near ones are not", veg.home === 1 && veg.far.length > 0 && veg.far.every(f => f > 0.35 && f < 0.45),
        `home island ${veg.home}, ${veg.far.length} islands beyond 4.5 km at ${veg.far.map(f => Math.round(f * 100) + "%").join(", ")}`);

    // the frame-stats readout: off by default, and once on it reports the frame rate and draw calls every second
    const stats = await page.evaluate(() => {
        const s = window.__sky, el = document.getElementById("stats");
        s.respawn();
        const t0 = performance.now(), run = n => { for (let i = 0; i < n; i++) window.__raf(t0 + (i + 1) * 20); };
        run(3);
        const hidden = getComputedStyle(el).display === "none";
        document.getElementById("bStat2").click();
        run(60);
        const text = el.textContent, shown = getComputedStyle(el).display !== "none";
        document.getElementById("bStat2").click();
        return { hidden, shown, text, off: !s.save.stats };
    });
    const sm = /^(\d+) fps[\s\S]*?(\d+) draws/.exec(stats.text);
    check("the frame-stats readout reports fps and draw calls", stats.hidden && stats.shown && stats.off && !!sm && Math.abs(+sm[1] - 50) <= 1 && +sm[2] > 10, stats.text.replace(/\n/g, " | "));

    // this browser has no WebGPU, so the renderer must have fallen back to WebGL2
    const backend = await page.evaluate(async () => (await import("/src/render/graphics.js")).usingWebGPU);
    check("without WebGPU the game falls back to WebGL2", backend === false, backend ? "WebGPU" : "WebGL2");

    // the real WebGPU backend: SwiftShader's Vulkan driver gives headless Chromium a working adapter
    {
        const gpuBrowser = await chromium.launch({ args: ["--enable-unsafe-webgpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--use-vulkan=swiftshader", "--disable-vulkan-surface"] });
        const gp = await gpuBrowser.newPage({ viewport: { width: 480, height: 270 } });
        const gerr = [];
        gp.on("pageerror", e => gerr.push(e.message));
        gp.on("console", m => { if (m.type() === "error") gerr.push(m.text()); });
        await gp.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        await gp.goto(`http://localhost:${srv.address().port}/index.html`);
        const hasAdapter = await gp.evaluate(async () => !!(navigator.gpu && await navigator.gpu.requestAdapter()));
        if (!hasAdapter) console.log("SKIP  the game renders on WebGPU: this Chromium offers no WebGPU adapter");
        else {
            await gp.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 120000 });
            const on = await gp.evaluate(async () => {
                const s = window.__sky; s.respawn(); s.setWeather("fair", 5); s.clock = 10;
                for (let i = 0; i < 5; i++) window.__raf(performance.now() + i * 16);
                return (await import("/src/render/graphics.js")).usingWebGPU;
            });
            // a blank or single-colour frame compresses to almost nothing; the runway scene does not
            const png = await gp.screenshot({ timeout: 120000 });
            check("the game renders on WebGPU", on === true && png.length > 60000 && gerr.length === 0, `${on ? "WebGPU" : "WebGL2"} backend, ${Math.round(png.length / 1000)} kB frame${gerr.length ? ", errors: " + gerr.join(" | ") : ""}`);
        }
        await gpuBrowser.close();
    }

    check("no page errors", errors.length === 0, errors.join(" | ") || "none");
    await browser.close();
    srv.close();
    const failed = results.filter(r => !r).length;
    console.log(failed ? `${failed} of ${results.length} failed` : `all ${results.length} passed`);
    process.exit(failed ? 1 : 0);
})();

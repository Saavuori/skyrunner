// Flight-model checks: run the real game in headless Chromium and step its simulation directly.
//   node tests/flight.test.js
//   node tests/flight.test.js --part 2/7 [--out part-2.json]   one part of them, on a page of its own (tests/parts.js)
//   node tests/flight.test.js --only cover,webgpu            these sections alone, while working on them
// What has passed on exactly the same files is not run again (tests/guard.js); --again runs it anyway.
// Needs Playwright and a browser with WebGPU (tests/browser.js: --gpu and --cpu pick one). three.js is in vendor/, so no network is needed apart from the fonts.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { gpuBrowser } = require("./browser.js");
const { holdFrames, drawWhenFree } = require("./frames.js");
const url = require("url");
const { PARTS, partFrom } = require("./parts.js");
const { guard } = require("./guard.js");
const { playing } = require("./mode.js");
const { freeTest } = require("./free.test.js");
const { sightsTest } = require("./sights.test.js");
const { seaLifeTest } = require("./sealife.test.js");
const { namesTest } = require("./names.test.js");
const { reefTest } = require("./reef.test.js");
const { flyfishTest } = require("./flyfish.test.js");
const { solidsTest } = require("./solids.test.js");
const { wildlifeTest } = require("./wildlife.test.js");
const { iceLifeTest } = require("./icelife.test.js");
const { challengesTest } = require("./challenges.test.js");
const { recordsTest } = require("./records.test.js");
const { loadingTest } = require("./loading.test.js");

const ROOT = path.join(__dirname, "..");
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
    // every island of the chain and its easy island charted (Release 2: deliveries go only to charted strips), as a
    // copy of the save's places to put in for a count of jobs
    window.chartChain = s => { const p = Object.assign({}, s.save.places); for (let m = 0; m < 14; m++) { p[s.island(m).id] = Math.max(p[s.island(m).id] || 0, 2); p[s.island(s.EASY + m).id] = Math.max(p[s.island(s.EASY + m).id] || 0, 2); } return p; };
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
        // rolling down the home strip at 25 m/s, idle, brakes held from the start: metres to a stop, and how much
        // the left main leg jittered on the way
        stop(surf) {
            reset();
            const rw = s.islandOf(s.save.at).rw, f = new s.st.pos.constructor(0, 0, -1).applyQuaternion(s.st.q);
            rw.surf = surf;
            s.st.vel.set(f.x * 25, 0, f.z * 25);
            braking(true);
            const dt = 1 / 60, from = s.st.pos.clone(), comp = [];
            for (let t = 0; t < 30; t += dt) {
                steer();
                s.tick(dt);
                comp.push(s.WHEELS[0].comp);
                if (s.st.vel.length() < 0.5 || s.state !== "fly") break;
            }
            braking(false); rw.surf = "paved";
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
            const rw = s.islandOf(s.save.at).rw, fx = rw.dx, fz = rw.dz;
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
        // one scripted flight at a given frame rate: full power, then flaps 30 with a little power and a roll, then idle with
        // the air brake out, then full power with the flaps up; the stick a little back, then a little forward. Every
        // change falls on a whole physics step at 30, 60 and 144 fps, so the same steps see the same inputs.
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
        sameTrim(fps) {
            reset();
            for (let i = 0; i < 10 * fps; i++) { s.st.thr = 1; s.stick.x = 0; s.stick.y = 0.4; s.tick(1 / fps); if (s.state !== "fly") return null; }
            s.stick.y = 0; const st = s.st;
            return { p: [st.pos.x, st.pos.y, st.pos.z], trim: st.trim, kt: st.ias * KT };
        },
        // engine idling, flaps up: hold a speed with the elevator, and after 30 s to settle, measure the glide over 30 s
        idleGlide(kt) {
            reset({ assist: false });
            inAir(1500, kt / KT);
            s.st.thr = s.st.rpm = 0;
            const dt = 1 / 60;
            let x0 = 0, y0 = 0, ias = 0, n = 0;
            for (let t = 0; t < 60; t += dt) {
                s.stick.y = Math.max(-1, Math.min(1, 0.08 * (s.st.ias - kt / KT) - 1.2 * s.st.w.x));
                s.stick.x = Math.max(-1, Math.min(1, -3 * bank() + 0.8 * s.st.w.z));
                s.tick(dt);
                if (s.state !== "fly") return null;
                if (t < 30) { x0 = Math.hypot(s.st.pos.x, s.st.pos.z); y0 = s.st.pos.y; } else { ias += s.st.ias; n++; }
            }
            return { ratio: (Math.hypot(s.st.pos.x, s.st.pos.z) - x0) / (y0 - s.st.pos.y), kt: ias / n * KT };
        },
        // one physics step, wings level, the air meeting the wing at 4° and 50 m/s with a sideslip (degrees): the upward
        // acceleration the air gives the plane (m/s²)
        slipLift(deg) {
            reset({ assist: false });
            inAir(800, 50);
            s.st.thr = s.st.rpm = 0;
            const b = deg * Math.PI / 180, a = 4 * Math.PI / 180;
            s.st.vel.set(50 * Math.sin(b), -50 * Math.cos(b) * Math.sin(a), -50 * Math.cos(b) * Math.cos(a));
            const vy = s.st.vel.y;
            s.physics(1 / 240, { e: 0, a: 0, r: 0 });
            return (s.st.vel.y - vy) * 240 + 9.81;
        },
        // upside down at 100 kt and full power, pushing to hold the height for 8 s, then rolled upright and flown level
        // for 8 s more: the engine, the load on the seat, the elevator the push took and the trim, upside down and after
        inverted(assist) {
            reset({ assist });
            inAir(800, 100 / KT);
            s.st.q.set(0, 0, 1, 0);   // rolled 180°
            s.st.thr = s.st.rpm = 1; s.st.fuel = 999;
            const V3 = s.st.pos.constructor, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = v => Math.max(-1, Math.min(1, v));
            const roll = () => { const r = new V3(1, 0, 0).applyQuaternion(s.st.q), u = new V3(0, 1, 0).applyQuaternion(s.st.q); return Math.atan2(-r.y, u.y); };
            const out = { minG: 9, push: 0, caught: null }, fps = 60;
            let n = 0;
            for (let i = 0; i < 16 * fps; i++) {
                const t = i / fps, upright = new V3(0, 1, 0).applyQuaternion(s.st.q).y >= 0 ? 1 : -1;
                s.stick.y = clamp(upright * (-0.3 * s.st.vel.y + 0.02 * (800 - s.st.pos.y)) - s.st.w.x);
                s.stick.x = clamp(-2.5 * wrap(roll() - (t < 8 ? Math.PI : 0)) + 0.8 * s.st.w.z);
                s.tick(1 / fps);
                if (s.state !== "fly") return null;
                if (t < 8) out.minG = Math.min(out.minG, s.st.gz);
                if (t >= 6 && t < 8) { out.push += s.ctl.e + s.st.trim; n++; }
                if (i === 8 * fps - 1) Object.assign(out, { rpm8: s.st.rpm, trim8: s.st.trim, kt8: s.st.ias * KT, dh8: s.st.pos.y - 800 });
                if (t >= 8 && out.caught === null && s.st.rpm > 0.5) out.caught = t - 8;
            }
            out.push /= n; out.rpm16 = s.st.rpm; out.roll16 = roll() * 180 / Math.PI;
            return out;
        },
        // wings vertical (right wing down) at 110 kt and full power, held there with the ailerons, the stick neither
        // pushed nor pulled, and full top rudder: the height lost in 10 s
        knifeEdge() {
            reset({ assist: false });
            inAir(800, 110 / KT);
            s.st.q.set(0, 0, -Math.SQRT1_2, Math.SQRT1_2);
            s.st.thr = s.st.rpm = 1; s.st.fuel = 999;
            const V3 = s.st.pos.constructor, clamp = v => Math.max(-1, Math.min(1, v));
            const roll = () => { const r = new V3(1, 0, 0).applyQuaternion(s.st.q), u = new V3(0, 1, 0).applyQuaternion(s.st.q); return Math.atan2(-r.y, u.y); };
            for (let i = 0; i < 600; i++) {
                s.keys.KeyQ = true;
                s.stick.x = clamp(-2.5 * (roll() - Math.PI / 2) + 0.8 * s.st.w.z); s.stick.y = 0;
                s.tick(1 / 60);
                if (s.state !== "fly") { delete s.keys.KeyQ; return null; }
            }
            delete s.keys.KeyQ;
            return { lost: 800 - s.st.pos.y, beta: s.st.beta * 180 / Math.PI, kt: s.st.ias * KT };
        },
        // full left rudder from kt at power pw with the flaps at notch flaps, the wings held level with the ailerons and
        // the height with the elevator: the mean sideslip (°) and airspeed over seconds 5 to 8
        rudderSlip(kt, pw, flaps = 0) {
            reset({ assist: false });
            inAir(800, kt / KT);
            s.st.thr = s.st.rpm = pw; s.st.flaps = s.st.flapPos = flaps; s.st.fuel = 999;
            const V3 = s.st.pos.constructor, clamp = v => Math.max(-1, Math.min(1, v));
            const roll = () => { const r = new V3(1, 0, 0).applyQuaternion(s.st.q), u = new V3(0, 1, 0).applyQuaternion(s.st.q); return Math.atan2(-r.y, u.y); };
            let beta = 0, ias = 0, n = 0;
            for (let i = 0; i < 480; i++) {
                s.keys.KeyQ = true;
                s.stick.y = clamp(-0.3 * s.st.vel.y + 0.02 * (800 - s.st.pos.y) - s.st.w.x);
                s.stick.x = clamp(-2.5 * roll() + 0.8 * s.st.w.z);
                s.tick(1 / 60);
                if (s.state !== "fly") { delete s.keys.KeyQ; return null; }
                if (i >= 300) { beta += Math.abs(s.st.beta) * 180 / Math.PI; ias += s.st.ias * KT; n++; }
            }
            delete s.keys.KeyQ;
            return { beta: beta / n, kt: ias / n };
        },
        // close the throttle at 110 kt and hold the height: the seconds until the plane has slowed to 80 and 65 kt
        idleDecel() {
            reset({ assist: false });
            inAir(800, 110 / KT);
            s.st.ias = 110 / KT; s.st.thr = s.st.rpm = 0;
            const dt = 1 / 60, out = { to80: null, to65: null };
            for (let t = 0; t < 90 && out.to65 === null; t += dt) {
                s.stick.y = Math.max(-1, Math.min(1, -0.15 * s.st.vel.y + 0.01 * (800 - s.st.pos.y) - 1.2 * s.st.w.x));
                s.stick.x = Math.max(-1, Math.min(1, -3 * bank() + 0.8 * s.st.w.z));
                s.tick(dt);
                if (s.state !== "fly") return null;
                if (out.to80 === null && s.st.ias * KT < 80) out.to80 = t;
                if (s.st.ias * KT < 65) out.to65 = t;
            }
            out.dh = s.st.pos.y - 800;
            return out;
        },
        // full power, holding the height (about: the elevator alone, with no integral term): the speed it settles at
        topSpeed() {
            reset({ assist: false });
            inAir(800, 58);
            s.st.thr = s.st.rpm = 1; s.st.fuel = 999;
            const dt = 1 / 30;
            for (let t = 0; t < 150; t += dt) {
                s.stick.y = Math.max(-1, Math.min(1, -0.15 * s.st.vel.y + 0.01 * (800 - s.st.pos.y) - 1.2 * s.st.w.x));
                s.stick.x = Math.max(-1, Math.min(1, -3 * bank() + 0.8 * s.st.w.z));
                s.tick(dt);
                if (s.state !== "fly") return null;
            }
            return { kt: s.st.ias * KT, dh: s.st.pos.y - 800, vs: s.st.vel.y * 196.85 };
        },
        // a steady climb at full power and the airspeed kt with the flaps at a notch, held with the elevator by a gentle
        // pilot: ft/min over the last 15 s of 75, and where the engine's heat settles
        climb(kt, flaps = 0, secs = 75) {
            reset({ assist: false });
            inAir(600, kt / KT);
            s.st.thr = s.st.rpm = 1; s.st.fuel = 999; s.st.flaps = s.st.flapPos = flaps;
            const dt = 1 / 60, f = new s.st.pos.constructor();
            let want = 0.15, y = 0, v = 0, n = 0;
            for (let i = 0; i < secs * 60; i++) {
                const e = s.st.ias - kt / KT, p = Math.asin(f.set(0, 0, -1).applyQuaternion(s.st.q).y);
                want = Math.max(-0.2, Math.min(0.7, want + 0.012 * e * dt));
                s.stick.y = Math.max(-1, Math.min(1, 5 * (want + 0.03 * e - p) - s.st.w.x));
                s.stick.x = Math.max(-1, Math.min(1, -3 * bank() + 0.8 * s.st.w.z));
                s.tick(dt);
                if (s.state !== "fly") return null;
                if (i === (secs - 15) * 60) y = s.st.pos.y;
                if (i >= (secs - 15) * 60) { v += s.st.ias; n++; }
            }
            return { fpm: (s.st.pos.y - y) / 15 * 196.85, kt: v / n * KT, cht: s.st.cht, hot: s.st.hot };
        },
        // an approach with full flaps and a little power, then full power with the stick left where it was: how far the
        // nose rises in 15 s, the slowest it gets, and how near the wing comes to its stall
        goAround(kt) {
            reset({ assist: false });
            inAir(600, kt / KT);
            s.st.thr = s.st.rpm = 0.35; s.st.fuel = 999; s.st.flaps = s.st.flapPos = 2;
            const dt = 1 / 60, f = new s.st.pos.constructor(), out = { pitch: -90, kt: 999, alpha: -90 };
            for (let i = 0; i < 55 * 60; i++) {
                const p = Math.asin(f.set(0, 0, -1).applyQuaternion(s.st.q).y);
                if (i < 40 * 60) s.stick.y = Math.max(-1, Math.min(1, 5 * (Math.max(-0.2, Math.min(0.2, -0.06 + 0.03 * (s.st.ias - kt / KT))) - p) - s.st.w.x));
                else s.st.thr = 1;
                s.stick.x = Math.max(-1, Math.min(1, -3 * bank() + 0.8 * s.st.w.z));
                s.tick(dt);
                if (s.state !== "fly") return null;
                if (i >= 40 * 60) { out.pitch = Math.max(out.pitch, p * 180 / Math.PI); out.kt = Math.min(out.kt, s.st.ias * KT); out.alpha = Math.max(out.alpha, s.st.alpha * 180 / Math.PI); }
            }
            return out;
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
            braking(true); s.st.thr = 1; s.st.fuel = 999;   // a full tank burns out in about two minutes at full power
            for (let t = 0; t < secs; t += 1 / 30) s.tick(1 / 30);
            braking(false);
            return { cht: s.st.cht, hot: s.st.hot };
        },
        // hands-off level flight at 250 m for 40 s, straight at a shower or in calm air: height lost and how much
        // the wings were rocked
        shower(on) {
            reset();
            inAir(250, 50);
            s.st.thr = s.st.rpm = 0.5;   // (about level flight: more would climb out of what the shower costs)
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

// runs inside a page: every vendored add-on imports, and the post-processing nodes later steps will use compile and
// render a frame of the game on this backend
async function addonCheck() {
    const mods = ["loaders/GLTFLoader.js", "loaders/DRACOLoader.js", "loaders/KTX2Loader.js", "libs/meshopt_decoder.module.js", "utils/BufferGeometryUtils.js", "utils/SkeletonUtils.js",
        "tsl/display/GTAONode.js", "tsl/display/BloomNode.js", "tsl/display/FXAANode.js", "tsl/display/SMAANode.js", "tsl/display/TAAUNode.js", "tsl/display/SharpenNode.js", "tsl/display/SSGINode.js", "tsl/display/SSSNode.js"];
    const out = { bad: [], n: mods.length, post: {} }, M = {};
    for (const m of mods) { try { M[m] = await import("three/addons/" + m); if (!Object.keys(M[m]).length) out.bad.push(m + ": no exports"); } catch (e) { out.bad.push(m + ": " + e.message); } }
    const THREE = await import("three"), TSL = await import("three/tsl"), g = await import("/src/render/graphics.js");
    const s = window.__sky; s.respawn(); s.setWeather("fair"); s.clock = 10;
    for (let i = 0; i < 3; i++) window.__raf(performance.now() + i * 16, true);
    const run = (name, make) => {
        try { const pp = new THREE.RenderPipeline(g.renderer); pp.outputNode = make(TSL.pass(g.scene, g.camera)); pp.render(); if (pp.dispose) pp.dispose(); out.post[name] = "ok"; }
        catch (e) { out.post[name] = e.message; }
    };
    const D = k => M["tsl/display/" + k + "Node.js"];
    run("bloom", p => D("Bloom").bloom(p.getTextureNode(), 0.4, 0.2, 0.8));
    run("fxaa", p => D("FXAA").fxaa(p.getTextureNode()));
    run("smaa", p => D("SMAA").smaa(p.getTextureNode()));
    run("gtao", p => { p.setMRT(TSL.mrt({ output: TSL.output, normal: TSL.normalView })); return p.getTextureNode().mul(D("GTAO").ao(p.getTextureNode("depth"), p.getTextureNode("normal"), g.camera).getTextureNode().r); });
    window.__raf(performance.now() + 100, true);
    // the game's own chain (render/post.js) in each setting, and in the hangar: it draws, and doesn't fall back
    out.chain = {};
    const keep = { gfx: s.save.gfx, fx: { ...s.save.fx } };
    for (const [name, gfx, fx] of [["ultra", "ultra", {}], ["high", "high", {}], ["medium", "medium", {}], ["low", "low", {}], ["smaa+ao", "low", { aa: "smaa", ao: true, bloom: true }], ["off", "low", { aa: "off", lens: false }]]) {
        s.save.gfx = gfx; Object.assign(s.save.fx, { aa: null, ao: null, bloom: null, lens: null }, fx); s.applyGfx();
        const f0 = s.POST.frames;
        for (let i = 0; i < 3; i++) window.__raf(performance.now() + 200 + i * 16, true);
        out.chain[name] = s.POST.on && !s.POST.failed && s.POST.frames >= f0 + 3 ? "ok" : (s.POST.failed || "not drawn");
    }
    s.save.gfx = keep.gfx; Object.assign(s.save.fx, keep.fx); s.applyGfx();
    s.arrive(); const f1 = s.POST.frames;
    for (let i = 0; i < 3; i++) window.__raf(performance.now() + 300 + i * 16, true);
    out.chain.hangar = s.state === "hangar" && s.POST.on && s.POST.frames >= f1 + 3 && s.POST.hangar ? "ok" : (s.POST.failed || "not drawn in the hangar");
    s.respawn();
    out.webgpu = !!g.renderer.backend.isWebGPUBackend;
    return out;
}
// runs inside a page opened with ?assets=tests/fixtures/manifest.json, once the loading screen is done: what came in,
// and one frame drawn with both crates in front of the plane
async function assetCheck() {
    const s = window.__sky, $ = id => document.getElementById(id);
    const menuWasShown = $("pMenu").classList.contains("on") && !$("pLoad").classList.contains("on");
    const crate = id => {
        const g = s.getAsset(id); if (!g) return null;
        let mesh = null; g.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
        const t = mesh && mesh.material.map;
        return { verts: mesh.geometry.attributes.position.count, tris: mesh.geometry.index.count / 3, tex: !!t && !!(t.image || t.mipmaps), compressed: !!(t && t.isCompressedTexture), ext: g.parser.json.extensionsUsed };
    };
    const later = await s.whenAsset("crate.later");
    s.respawn();
    const here = [], f = s.st.pos.clone().add(new s.st.pos.constructor(0, 0, -6).applyQuaternion(s.st.q));
    for (const id of ["crate.draco", "crate.meshopt"]) { const g = s.getAsset(id); if (g) { const c = g.scene.clone(); c.position.copy(f); c.position.x += here.length * 2; (await import("/src/render/graphics.js")).scene.add(c); here.push(c); } }
    for (let i = 0; i < 3; i++) window.__raf(performance.now() + i * 16);
    here.forEach(c => c.removeFromParent());
    const L = s.loading;
    return { draco: crate("crate.draco"), meshopt: crate("crate.meshopt"), later: !!later, failed: L.failed.slice().sort(), late: L.late, done: L.done, total: L.total,
        menuWasShown, webgpu: !!(await import("/src/render/graphics.js")).renderer.backend.isWebGPUBackend };
}
const sayAssets = a => `Draco crate ${a.draco ? `${a.draco.tris} triangles, WebP texture ${a.draco.tex ? "in" : "missing"}` : "missing"}; meshopt crate ${a.meshopt ? `${a.meshopt.tris} triangles, KTX2 texture ${a.meshopt.tex ? (a.meshopt.compressed ? "in (GPU-compressed)" : "in (transcoded to RGBA)") : "missing"}` : "missing"}; failed: ${a.failed.join(", ")}; late: ${a.late.join(", ")}; background file ${a.later ? "in" : "missing"}`;
const assetsOk = a => a.draco && a.draco.tris === 12 && a.draco.tex && a.draco.ext.includes("KHR_draco_mesh_compression") && a.meshopt && a.meshopt.tris === 12 && a.meshopt.tex && a.meshopt.ext.includes("EXT_meshopt_compression") && a.meshopt.ext.includes("KHR_texture_basisu")
    && a.failed.join() === "broken,missing" && a.late.join() === "slow" && a.later && a.menuWasShown;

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

// the whole suite, or with --part one part of it: only that part's sections run, on a freshly opened page. A section's
// body is a block of its own (not indented, to keep the history readable), so nothing can lean on a section before it
// by a variable; what sections share stands before the first one
const PART = partFrom(process.argv.slice(2)), met = [], started = Date.now();
const ONLY = process.argv.includes("--only") ? (process.argv[process.argv.indexOf("--only") + 1] || "").split(",") : null;
if (ONLY && (PART || !ONLY.every(n => PARTS.flat().includes(n)))) { console.error(`--only takes sections of tests/parts.js, without --part: ${PARTS.flat().join(",")}`); process.exit(2); }
function section(name) {
    if (met.includes(name) || !PARTS.some(p => p.includes(name))) throw new Error(`section "${name}" must be in tests/parts.js, and here once`);
    met.push(name);
    if (ONLY) return ONLY.includes(name);
    if (!PART) return true;
    const runs = PART.sections.includes(name);
    if (runs) console.log(`----  ${name} (${Math.round((Date.now() - started) / 1000)} s)`);
    return runs;
}

const results = [], named = [];
function check(name, ok, detail) { results.push(ok); named.push({ name, ok: !!ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`); }

(async () => {
    const srv = await serve();
    const { browser: launched, via } = await gpuBrowser(), browser = playing("full", launched);
    console.log(`browser: ${via}`);
    const earlier = guard([PART ? `part ${PART.k}/${PART.n}` : ONLY ? `only ${[...ONLY].sort()}` : "all", via, launched.version()]);
    if (earlier.passed) {
        const { when, result } = earlier.passed;
        if (PART && PART.out) fs.writeFileSync(PART.out, JSON.stringify(result, null, 1));
        console.log(`SKIPPED: all ${result.checks.length} checks passed ${when}, and nothing that could change the result has changed since (--again runs them anyway).`);
        await launched.close(); srv.closeAllConnections(); srv.close();
        process.exit(0);
    }
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    // hold the render loop: run one frame to build the world, then step the simulation by hand
    // ?noenv: the island scenery (assets/env/) stays off in the pages that test other things: drawing it in SwiftShader
    // would slow every frame they step by many times; the scenery has its own tests below, on pages of their own
    await page.addInitScript(holdFrames);
    await page.goto(`http://localhost:${srv.address().port}/index.html?noenv`);
    await page.waitForFunction(() => window.__raf && window.__sky, null, { polling: 250 });
    await page.evaluate(() => window.__raf(performance.now()));
    await page.evaluate(helpers);
    await page.evaluate(drawWhenFree);
    // the post effects cost SwiftShader a lot per frame: off for the game's tests (addonCheck draws each chain)
    await page.evaluate(() => Object.assign(window.__sky.save.fx, { aa: "off", ao: false, bloom: false, lens: false }));

    // an old player's save (version 1), for the save checks and the menu's
    const v1text = fs.readFileSync(path.join(__dirname, "fixtures", "save-v1.json"), "utf8").trim();
    // the world's maths as stored, for the checks of it in Node, here and on WebGPU
    const golden = fs.readFileSync(path.join(ROOT, "tests/fixtures/determinism.json"), "utf8"), goldenObj = JSON.parse(golden);
    // the first place two probes differ, for the report
    const differ = (a, b, at = "") => { if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return Object.is(a, b) ? null : `${at || "value"}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = differ(a[k], b[k], at ? `${at}.${k}` : k); if (d) return d; } return null; };
    // JSON writes every number so that it reads back to the same bits: equal text is equal numbers
    const sameAs = (a, b) => JSON.stringify(a) === JSON.stringify(b), J = o => JSON.parse(JSON.stringify(o));

    if (section("flight")) {
    const slow = await page.evaluate(() => T.takeoff(1 / 30)), fast = await page.evaluate(() => T.takeoff(1 / 144));
    check("take-off run", slow && slow.m > 120 && slow.m < 450, slow ? `${slow.m} m in ${slow.s.toFixed(1)} s at 30 fps` : "never left the ground");
    check("same physics at any frame rate", slow && fast && Math.abs(slow.m - fast.m) / slow.m < 0.03, `${slow && slow.m} m at 30 fps, ${fast && fast.m} m at 144 fps`);

    // what the wheels throw up (plane/touch.js): a burst from each as it meets the ground, of what lies there, a trail on gravel and
    // none on tarmac, nothing for an aircraft put down on the strip (no pictures drawn: only what is thrown is looked at)
    const du = await page.evaluate(async () => {
        const { renderer } = await import("./src/render/graphics.js"), s = window.__sky, st = s.st, rw = s.islandOf(s.save.at).rw, was = rw.surf, draw = renderer.render, out = {};
        let now = performance.now(); const step = n => { for (let i = 0; i < n; i++) { st.thr = 0; now += 1000 / 60; window.__raf(now); } };
        renderer.render = () => {};
        try {
            s.setWeather("fair"); s.respawn(); s.setWind(0); let b = s.touch.TOUCH.bursts; step(30); out.parked = s.touch.TOUCH.bursts - b;
            for (const surf of ["paved", "gravel"]) {
                s.respawn(); rw.surf = surf; step(2); st.pos.x += rw.dx * 0; st.pos.y += 1.2; const f = new st.pos.constructor(0, 0, -1).applyQuaternion(st.q); st.vel.copy(f).multiplyScalar(28); st.vel.y = -0.8; st.w.set(0, 0, 0); st.parked = false; st.wheels = 0; st.airT = 5; st.ias = 28;
                b = s.touch.TOUCH.bursts; let n = 0; while (s.touch.TOUCH.bursts === b && n++ < 180) step(1);
                const at = s.touch.now(); step(200); out[surf] = { kind: s.touch.TOUCH.kind, at, later: s.touch.now(), state: s.state };
            }
        } finally { renderer.render = draw; rw.surf = was; s.respawn(); }
        return out;
    });
    check("the wheels throw up dust as they meet the ground", du.parked === 0 && du.paved.kind === "paved" && du.paved.at >= 5 && du.paved.later < 5 && du.gravel.kind === "gravel" && du.gravel.at >= 5 && du.gravel.later > 20, JSON.stringify(du));

    // the engine spooling, the flaps and air brake moving, the controls' lag, the gusts and the fuel all run in the fixed
    // steps, so the same flight at 30, 60 and 144 fps ends in the same place with the same engine
    const fr = {};
    for (const fps of [30, 60, 144]) fr[fps] = await page.evaluate(fps => T.sameFlight(fps), fps);
    const apart = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
    const frOk = fr[30] && fr[60] && fr[144];
    const spread = frOk ? Math.max(apart(fr[30], fr[60]), apart(fr[30], fr[144])) : Infinity;
    const engSpread = frOk ? Math.max(...["rpm", "cht", "flap", "fuel", "e"].map(k => Math.max(Math.abs(fr[30][k] - fr[60][k]), Math.abs(fr[30][k] - fr[144][k])))) : Infinity;
    check("the same flight at 30, 60 and 144 fps", spread < 1e-6 && engSpread < 1e-9,
        frOk ? `12 s of throttle, flaps, air brake and stick: ends ${spread.toExponential(1)} m apart, engine, flaps, fuel and controls within ${engSpread.toExponential(1)} (${fr[30].kt.toFixed(1)} kt, ${(fr[30].rpm * 100).toFixed(1)}% rpm, ${fr[30].cht.toFixed(1)}°C)` : "crashed");

    // the flaps and the brakes that work themselves (tests/auto.js)
    { const { fly, judge } = require("./auto.js"); judge(await page.evaluate(fly), check); }

    const tr = {};
    for (const fps of [30, 60, 144]) tr[fps] = await page.evaluate(fps => T.sameTrim(fps), fps);
    const trOk = tr[30] && tr[60] && tr[144], trSpread = trOk ? Math.max(...[60, 144].flatMap(k => [apart(tr[30], tr[k]), Math.abs(tr[30].trim - tr[k].trim)])) : Infinity;
    check("the automatic trim winds the same at 30, 60 and 144 fps", trOk && tr[30].trim > 0.005 && trSpread < 1e-6,
        trOk ? `10 s of take-off with a little pull: trim ${tr[30].trim.toFixed(4)} at ${tr[30].kt.toFixed(0)} kt, places and trims within ${trSpread.toExponential(1)}` : "crashed");

    // only the air flowing across the wing lifts it: in a sideslip the lift falls away with cos² of the slip
    const sl = {};
    for (const deg of [0, 40, 80]) sl[deg] = await page.evaluate(d => T.slipLift(d), deg);
    const cos2 = d => Math.cos(d * Math.PI / 180) ** 2;
    check("a sideslip takes the wing's lift away", Math.abs(sl[40] / sl[0] - cos2(40)) < 0.05 && sl[80] / sl[0] < 0.06,
        `4° angle of attack, 50 m/s: ${sl[0].toFixed(2)} m/s² of lift straight, ${(sl[40] / sl[0] * 100).toFixed(0)}% of it in a 40° slip (cos² ${(cos2(40) * 100).toFixed(0)}%), ${(sl[80] / sl[0] * 100).toFixed(0)}% at 80°`);
    const ke = await page.evaluate(() => T.knifeEdge());
    check("a knife edge can't be held", ke && ke.lost > 100,
        ke ? `wings vertical, full power and full top rudder at 110 kt: ${ke.lost.toFixed(0)} m lost in 10 s, ${ke.beta.toFixed(0)}° of slip, ${ke.kt.toFixed(0)} kt` : "crashed");
    // full rudder against the fin holds about 15° of sideslip, as a light plane's does; slow at full power the
    // propeller's slipstream over the rudder gives it a little more, and the slipstream fades as the speed builds
    const rs = { idle: await page.evaluate(() => T.rudderSlip(60, 0, 2)), slow: await page.evaluate(() => T.rudderSlip(55, 1)), cruise: await page.evaluate(() => T.rudderSlip(110, 1)) };
    const rsOk = rs.idle && rs.slow && rs.cruise, rsSay = r => `${r.beta.toFixed(1)}° at ${r.kt.toFixed(0)} kt`;
    check("full rudder holds about 15° of sideslip", rsOk && [rs.idle, rs.slow, rs.cruise].every(r => r.beta > 9 && r.beta < 20),
        rsOk ? `wings level, height held: idle with flaps ${rsSay(rs.idle)}, full power slow ${rsSay(rs.slow)}, full power fast ${rsSay(rs.cruise)}` : "crashed");
    check("the slipstream strengthens the rudder slow at full power", rsOk && rs.slow.beta > rs.idle.beta + 3 && rs.slow.beta > rs.cruise.beta,
        rsOk ? `full power slow ${rs.slow.beta.toFixed(1)}°, idle ${rs.idle.beta.toFixed(1)}°, full power fast ${rs.cruise.beta.toFixed(1)}°` : "crashed");

    // upside down the cambered wing lifts less and the elevator pushes less far, so it takes nearly all the forward
    // stick; the float carburettor starves under negative g and the engine quits, and catches again once upright
    const inv = await page.evaluate(() => T.inverted(false)), invA = await page.evaluate(() => T.inverted(true));
    check("upside down the engine starves and the push takes most of the stick", inv && inv.minG < -0.5 && inv.rpm8 < 0.15 && inv.push < -0.7 && inv.caught !== null && inv.caught < 6 && inv.rpm16 > 0.6 && Math.abs(inv.roll16) < 10,
        inv ? `full power from 100 kt: ${inv.minG.toFixed(1)} g, rpm ${(inv.rpm8 * 100).toFixed(0)}% after 8 s at ${inv.kt8.toFixed(0)} kt (${inv.dh8.toFixed(0)} m), stick ${inv.push.toFixed(2)}; rolled upright the engine passes 50% in ${inv.caught === null ? "never" : inv.caught.toFixed(1) + " s"}, ${(inv.rpm16 * 100).toFixed(0)}% after 8 s` : "crashed");
    check("Arcade's auto-trim doesn't trim for flying upside down", invA && Math.abs(invA.trim8) < 0.02,
        invA ? `trim ${invA.trim8.toFixed(2)} after 8 s upside down` : "crashed");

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
    const slope = {};
    for (const g of [0.04, 0.02, -0.02, -0.04]) slope[g] = await page.evaluate(grade => T.takeoff(1 / 60, { grade }), g);
    const up = slope[0.04], down = slope[-0.04], up2 = slope[0.02], down2 = slope[-0.02];
    check("taking off uphill takes more runway", up && down && up2 && down2 && up.m > runs.paved.m * 1.05 && down.m < runs.paved.m * 0.95 && up2.m > runs.paved.m * 1.02 && down2.m < runs.paved.m * 0.98,
        `uphill 4% ${up && up.m} m, 2% ${up2 && up2.m} m, level ${runs.paved.m} m, downhill 2% ${down2 && down2.m} m, 4% ${down && down.m} m`);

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
    // drag: a fixed-gear high wing glides about 10 to 1 with the engine idling, the windmilling propeller slows it as
    // soon as the throttle closes, and full power still tops out where it did before the propeller dragged
    const gl = await page.evaluate(() => T.idleGlide(62)), dc = await page.evaluate(() => T.idleDecel()), top = await page.evaluate(() => T.topSpeed());
    check("an idling engine glides about 10 to 1", gl && gl.ratio > 8.5 && gl.ratio < 11, gl ? `${gl.ratio.toFixed(1)} to 1 at ${gl.kt.toFixed(0)} kt, flaps up` : "crashed");
    check("closing the throttle slows the plane", dc && dc.to65 !== null && dc.to65 > 12 && dc.to65 < 28 && Math.abs(dc.dh) < 40,
        dc ? `holding the height at idle: 110 to 80 kt in ${dc.to80 === null ? "never" : dc.to80.toFixed(1) + " s"}, to 65 kt in ${dc.to65 === null ? "never" : dc.to65.toFixed(1) + " s"} (${dc.dh.toFixed(0)} m off the height)` : "crashed");
    check("full power tops out near 120 kt", top && top.kt > 112 && top.kt < 128, top ? `${top.kt.toFixed(1)} kt level at full power (${top.dh.toFixed(0)} m off the height, ${top.vs.toFixed(0)} ft/min)` : "crashed");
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
    const still = await page.evaluate(() => {
        const s = __sky, at = s.save.at, trips = s.save.trips, I = s.island, out = { home: 0, easyFrom: 0, easyTo: 0, open: 0, openMax: 0 };
        for (let i = 0; i < 40; i++) {
            s.save.trips = i;
            s.save.at = I(0).rw.id; out.home = Math.max(out.home, s.forecast(I(1)).wind.spd, s.forecast(I(s.EASY)).wind.spd);
            s.save.at = I(s.EASY + 2).rw.id; out.easyFrom = Math.max(out.easyFrom, s.forecast(I(3)).wind.spd);
            s.save.at = I(3).rw.id; out.easyTo = Math.max(out.easyTo, s.forecast(I(s.EASY + 3)).wind.spd);
            const w = s.forecast(I(4)).wind.spd; out.open += w > 0.5; out.openMax = Math.max(out.openMax, w);
        }
        s.save.at = at; s.save.trips = trips;
        return out;
    });
    check("still air from Home Key and to or from the easy islands", still.home === 0 && still.easyFrom === 0 && still.easyTo === 0 && still.open > 30,
        `40 flights each: from Home Key at most ${still.home} m/s, from an easy island ${still.easyFrom}, to one ${still.easyTo}; island 4 to 5 still windy (${still.open} of 40, up to ${still.openMax.toFixed(1)} m/s)`);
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
    // the atmosphere (render/atmosphere.js, render/sky.js): a blue sky at noon brighter towards the horizon, the sun's
    // light reddening as it sets, the stratus out on a fair day and in for showers, and the clouds placed the same way
    // each time for a weather and seed
    const atm = await page.evaluate(() => {
        const s = __sky, out = {}, col = c => ({ r: c.r, g: c.g, b: c.b });
        for (const h of [12, 17.7]) { s.clock = h; out[h] = { zen: col(s.SKY.zenith), hor: col(s.SKY.horizon), sun: col(s.SKYLIGHT.sun), sunK: s.SKYLIGHT.sunK, light: col(s.sun.color) }; }
        s.clock = 12; s.respawn();
        s.setWeather("fair", 7); const a = s.clouds.map(c => c.position.toArray().join()); out.deckFair = s.deck.visible;
        s.setWeather("showers", 7); out.deckShowers = s.deck.visible;
        s.setWeather("fair", 7); out.same = s.clouds.every((c, i) => c.position.toArray().join() === a[i]);
        s.setWeather("calm"); s.clock = 9;
        return out;
    });
    const nz = atm[12].zen, nh = atm[12].hor, ss = atm[17.7].sun;
    check("the sky is blue at noon and paler at the horizon", nz.b > nz.r * 1.8 && nh.r + nh.g + nh.b > nz.r + nz.g + nz.b && nh.b >= nh.r,
        `zenith ${[nz.r, nz.g, nz.b].map(v => v.toFixed(2))}, horizon ${[nh.r, nh.g, nh.b].map(v => v.toFixed(2))}`);
    check("the sunlight reddens and weakens as the sun sets", ss.b < ss.r * 0.4 && atm[17.7].sunK < atm[12].sunK * 0.5 && atm[12].sun.b > 0.8 && atm[17.7].light.b < atm[12].light.b * 0.5,
        `sun colour at noon ${[atm[12].sun.r, atm[12].sun.g, atm[12].sun.b].map(v => v.toFixed(2))} (strength ${atm[12].sunK.toFixed(2)}), at 17:42 ${[ss.r, ss.g, ss.b].map(v => v.toFixed(2))} (${atm[17.7].sunK.toFixed(2)})`);
    check("stratus with showers, none on a fair day; clouds repeat for a seed", !atm.deckFair && atm.deckShowers && atm.same, `deck fair ${atm.deckFair}, showers ${atm.deckShowers}; same placement ${atm.same}`);
    check("lights come on at night", tod[0].lamp > 1 && tod[0].glow > 0.9 && tod[12].lamp === 0 && tod[12].glow === 0, `landing light ${tod[12].lamp} by day, ${tod[0].lamp} at night; runway glow ${tod[12].glow} by day, ${tod[0].glow.toFixed(1)} at night`);
    check("the clock runs in flight", Math.abs(tod.ran - 0.2) < 0.01, `a minute on the runway moves the clock on ${(tod.ran * 60).toFixed(0)} minutes`);
    // the night sky, the runway glows and the landing light render
    await page.evaluate(() => { __sky.clock = 22; __sky.respawn(); for (let i = 0; i < 3; i++) window.__raf(performance.now() + i * 100); __sky.clock = 9; });
    }

    if (section("islands")) {
    const easy = await page.evaluate(async () => {
        const { STEPPING } = await import("/src/data/islands.js"), s = __sky, out = { bad: [], dists: [], stones: 0 }, all = [];
        for (let m = 0; m < 14; m++) { const b = s.island(m); all.push(b, ...b.islets); }
        for (let m = 0; m < 12; m++) {
            const e = s.island(s.EASY + m), b = s.island(m), d = Math.hypot(e.x - b.x, e.z - b.z);
            // (a stepping stone stands where the table says, on a way between big islands, not beside its main island)
            if (!STEPPING[m]) out.dists.push(d);
            else if (e.x === STEPPING[m][0] && e.z === STEPPING[m][1]) out.stones++;
            else out.bad.push(`${e.name} is not where STEPPING puts it`);
            const w = e.wind0, cross = Math.abs(-Math.sin(w.from) * e.rw.dz + Math.cos(w.from) * e.rw.dx) * w.spd;
            if (e.rw.surf !== "paved" || e.rw.slope || e.rw.len < 650 || w.spd > 3 || cross > 1) out.bad.push(`${e.name}: strip or wind`);
            for (const o of all) if (Math.hypot(o.x - e.x, o.z - e.z) < (o.R + e.R) * 1.2) out.bad.push(`${e.name} overlaps an island`);
            for (let j = 0; j < m; j++) { const f = s.island(s.EASY + j); if (Math.hypot(f.x - e.x, f.z - e.z) < (f.R + e.R) * 1.5) out.bad.push(`${e.name} overlaps ${f.name}`); }
            for (let t = 0; t < 30; t++) { s.save.trips = t; if (s.forecast(e).kind !== "fair" && s.forecast(e).kind !== "hazy") { out.bad.push(`${e.name} gets showers`); break; } }
        }
        s.save.trips = 0;
        // deliveries go only to charted strips (Release 2): chart the chain for the count
        const vis = s.save.visited, pl = s.save.places; s.save.visited = ["home.strip.00"]; s.save.places = chartChain(s);
        out.jobs = s.delivery.destinations(s.save, s.island(0)).paid.slice(0, 8).map(d => d.is.name + (d.is.easy ? " (easy)" : ""));
        s.save.visited = vis; s.save.places = pl;
        return out;
    });
    check("an easy island beside every main island, or on a way between the big ones", easy.bad.length === 0 && easy.dists.length + easy.stones === 12 && easy.stones === 8 && Math.min(...easy.dists) > 1400 && Math.max(...easy.dists) < 2500,
        easy.bad.join("; ") || `${easy.dists.length} islands ${(Math.min(...easy.dists) / 1000).toFixed(1)} to ${(Math.max(...easy.dists) / 1000).toFixed(1)} km from their main island and ${easy.stones} stepping stones, paved, level, into a light wind, never showers`);
    check("easy islands are destinations", easy.jobs.some(j => j.includes("(easy)")), `the nearest destinations from Home Key: ${easy.jobs.join(", ")}`);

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
    for (const id of ["runner", "bush", "twin", "tide"]) planes[id] = await page.evaluate(id => {
        const s = __sky; s.save.plane = id; s.spec();
        const out = { paved: T.takeoff(1 / 60), grass: T.takeoff(1 / 60, { surf: "grass" }), vs: T.stall(), side: s.sideLimit(), crates: s.SP.crates, cap: s.SP.cap, glide: T.idleGlide(65), top: T.topSpeed() };
        s.save.plane = "runner"; s.spec();
        return out;
    }, id);
    const P = planes, m = r => r ? r.m : 9999;
    // off the strips of an authored island: bare rock rolls easily, loose stones hold the wheels and brake badly
    const off = await page.evaluate(async () => {
        const I = await import("/src/data/islands.js"), out = {}; for (const k of Object.keys(I.GROUNDS)) I.SURFACES[k] = I.GROUNDS[k];
        for (const k of ["grass", "rock", "scree"]) out[k] = { run: T.takeoff(1 / 60, { surf: k }), slow: T.takeoff(1 / 30, { surf: k }), stop: T.stop(k) }; for (const k of Object.keys(I.GROUNDS)) delete I.SURFACES[k]; return out;
    });
    check("loose stones make for a longer take-off than rock or grass, at any frame rate", m(off.rock.run) < m(off.scree.run) * 0.95 && m(off.grass.run) < m(off.scree.run) && ["rock", "scree"].every(k => !off[k].run === !off[k].slow && (!off[k].run || Math.abs(off[k].run.m - off[k].slow.m) < 12)),
        Object.entries(off).map(([k, r]) => `${k}: ${r.run ? r.run.m.toFixed(0) : "none"} m (30 fps ${r.slow ? r.slow.m.toFixed(0) : "none"}), stop ${JSON.stringify(r.stop).slice(0, 60)}`).join("; "));
    check("the bush plane is the short-field one", m(P.bush.grass) < m(P.runner.grass) * 0.85 && m(P.bush.paved) < m(P.runner.paved) && P.bush.vs < P.runner.vs - 3 && P.bush.side < P.runner.side,
        `grass take-off ${m(P.bush.grass)} m vs ${m(P.runner.grass)} m, stall ${P.bush.vs.toFixed(0)} vs ${P.runner.vs.toFixed(0)} kt, crosswind limit ${P.bush.side.toFixed(2)} vs ${P.runner.side.toFixed(2)} m/s`);
    const glideOf = p => p.glide ? p.glide.ratio : 0, topOf = p => p.top ? p.top.kt : 0;
    check("every aircraft glides like a light plane, the bush plane slowest in the cruise", ["runner", "bush", "twin"].every(id => glideOf(P[id]) > 8 && glideOf(P[id]) < 11) && topOf(P.bush) < topOf(P.runner) - 5 && topOf(P.twin) > topOf(P.runner),
        ["runner", "bush", "twin"].map(id => `${id}: ${glideOf(P[id]).toFixed(1)} to 1 idling, ${topOf(P[id]).toFixed(0)} kt flat out`).join("; "));
    check("the flying boat is slow, carries less, and mushes where the others stall", P.tide.paved && m(P.tide.paved) < m(P.runner.paved) * 1.15 && P.tide.vs === null && topOf(P.tide) < topOf(P.runner) && topOf(P.tide) > 85 && glideOf(P.tide) > 8 && glideOf(P.tide) < 11 && P.tide.crates === P.runner.crates - 2,
        `paved take-off ${m(P.tide.paved)} m, held up at idle it never reaches the angle where the others let go, ${topOf(P.tide).toFixed(0)} kt flat out, ${glideOf(P.tide).toFixed(1)} to 1 idling, ${P.tide.crates} crates`);
    check("the twin carries more and takes more crosswind", P.twin.paved && P.twin.crates === P.runner.crates + 4 && P.twin.cap > P.runner.cap * 1.5 && P.twin.side > P.runner.side * 1.3 && P.twin.vs > P.runner.vs,
        `paved take-off ${m(P.twin.paved)} m, ${P.twin.crates} crates, ${P.twin.cap.toFixed(0)} L, crosswind limit ${P.twin.side.toFixed(2)} m/s, stall ${P.twin.vs.toFixed(0)} kt`);
    // the climb: strong enough to be fun, at best speed and slow with a notch of flap. The heat depends on the rpm and the
    // airspeed alone, and settles in about 3 minutes of climb: Sky Runner 227°C at 71 kt, Bush 231 at 65, Tide 234 at 62,
    // Twin 224 at 74. That stays under the game's own "Engine hot" warning (238). At 55 kt it settles at 239: the warning
    // is right to come there (lower the nose), but it stays under the red line (245)
    const BEST = { runner: 71, bush: 65, tide: 62, twin: 74 }, LEAST = { runner: 1500, bush: 1650, tide: 1400, twin: 1900 }, SLOW = { runner: 56, bush: 47, tide: 51, twin: 60 }, up = {};
    for (const id of Object.keys(BEST)) up[id] = await page.evaluate(({ id, best, slow }) => {
        const s = __sky, had = s.save.up.engine; s.save.plane = id; s.save.up.engine = 0; s.spec();
        const out = { best: T.climb(best, 0, 195), notch: T.climb(55, 1, 195), around: T.goAround(slow) };
        s.save.up.engine = 5; s.spec(); out.full = T.climb(best);
        s.save.up.engine = had; s.save.plane = "runner"; s.spec();
        return out;
    }, { id, best: BEST[id], slow: SLOW[id] });
    const ids = Object.keys(BEST), fpm = r => r ? Math.round(r.fpm) : 0;
    check("every aeroplane climbs hard at full power, slow with a notch of flap too, and stays cool", ids.every(id => { const u = up[id]; return u.best && u.notch && Math.abs(u.best.kt - BEST[id]) < 2 && Math.abs(u.notch.kt - 55) < 2
        && u.best.fpm > LEAST[id] && u.best.fpm < LEAST[id] * 1.3 && u.notch.fpm > LEAST[id] * 0.85 && u.best.cht < 238 && u.notch.cht < 245 && u.best.hot === 1 && u.notch.hot === 1; }),
        ids.map(id => `${id}: ${fpm(up[id].best)} ft/min at ${BEST[id]} kt, ${fpm(up[id].notch)} at 55 kt with a notch, ${up[id].best ? up[id].best.cht.toFixed(0) : "?"} and ${up[id].notch ? up[id].notch.cht.toFixed(0) : "?"}°C after 3 minutes`).join("; "));
    check("an old save's engine upgrades add to the climb without doubling it", ids.every(id => up[id].full && up[id].full.fpm > up[id].best.fpm * 1.2 && up[id].full.fpm < up[id].best.fpm * 1.5),
        ids.map(id => `${id}: ${fpm(up[id].full)} ft/min with all five steps`).join("; "));
    check("full power with full flaps never carries the nose to the stall", ids.every(id => { const g = up[id].around; return g && g.pitch < 30 && g.alpha < 8 && g.kt > SLOW[id] - 8; }),
        ids.map(id => { const g = up[id].around; return g ? `${id}: hands off from ${SLOW[id]} kt the nose rises to ${g.pitch.toFixed(0)}°, ${g.kt.toFixed(0)} kt at the slowest, ${g.alpha.toFixed(0)}° to the air` : `${id}: crashed`; }).join("; "));
    }


    if (section("replay")) {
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
    // a crash (plane/wreck.js): the aircraft comes apart by how hard it hit, the pieces come to rest on the ground, and nothing
    // about it makes the world's materials anew (a light more or less in the scene does: seconds of standing still)
    const wr = await page.evaluate(async () => {
        const s = __sky, st = s.st, scene = s.plane.parent, was = s.save.plane, out = { all: {} };
        const lights = () => { const L = []; scene.traverseVisible(o => { if (o.isLight) L.push(o.id); }); return L.sort().join(); };
        const run = secs => { for (let i = 0; i < secs * 60; i++) s.crash.frame(1 / 60, true, 0); }, draw = n => { for (let i = 0; i < n; i++) window.__raf(performance.now() + i * 16); };
        // (over the grass beside the strip at home; or far out over the sea)
        // how far from where it hit the farthest of the pieces asked for came to rest: the airframe's, or the loose wheels and propellers (ks 5 and up)
        const far = (I, at, which) => Math.max(0, ...I.pieces.filter(which).map(p => Math.hypot(p.p[0] - at.x, p.p[2] - at.z)));
        const hit = (v, sink, sea) => {
            s.respawn(); s.setWeather("calm"); s.setWind(0); draw(2); const before = lights();
            const f = new st.pos.constructor(0, 0, -1).applyQuaternion(st.q); f.y = 0; f.normalize(); st.pos.addScaledVector(f, sea ? 3000 : 250); if (sea) st.pos.y = 1;
            st.vel.copy(f).multiplyScalar(v); st.vel.y = -sink; st.airT = 5; st.wheels = 0; st.parked = false;
            for (let i = 0; i < 120 && s.state === "fly"; i++) { st.vel.copy(f).multiplyScalar(v); st.vel.y = -sink; s.tick(1 / 60); }
            draw(2); const at = st.pos.clone(), same = lights() === before; run(14); const I = s.crash.info();
            return { state: s.state, same, hard: I.hard, broken: I.broken, water: I.water, fire: I.fire, n: I.pieces.length, whole: Math.max(...I.pieces.map(p => p.ks.length)), v: Math.max(...I.pieces.map(p => p.v)), low: Math.min(...I.pieces.map(p => p.over)), high: Math.max(...I.pieces.map(p => p.over)), far: far(I, at, p => p.ks[0] < 5), loose: far(I, at, p => p.ks[0] >= 5), nan: I.pieces.some(p => p.p.some(x => !Number.isFinite(x))) };
        };
        for (const id of ["runner", ...Object.keys(s.AC).filter(k => k !== "runner")]) { await s.wantModels(id); s.save.plane = id; s.spec(); s.dress(); out.all[id] = hit(42, 16); }
        s.save.plane = "runner"; s.spec(); s.dress();
        out.soft = hit(20, 4.6); out.sea = hit(40, 12, true);
        // (into a tree, 12 m up: it falls to the ground, which bears no mark)
        { const G = await import("/src/game.js"); s.respawn(); draw(2); const f = new st.pos.constructor(0, 0, -1).applyQuaternion(st.q); f.y = 0; f.normalize(); st.pos.addScaledVector(f, 250); st.pos.y += 12; st.vel.copy(f).multiplyScalar(45); G.crash("Flew into a tree", ""); draw(2); run(14); const I = s.crash.info();
          out.tree = { state: s.state, broken: I.broken, marked: I.marked, n: I.pieces.length, high: Math.max(...I.pieces.map(p => p.over)), low: Math.min(...I.pieces.map(p => p.over)), v: Math.max(...I.pieces.map(p => p.v)) }; }
        const L = lights(); s.respawn(); draw(2); out.again = { on: s.crash.info().on, same: lights() === L, plane: s.plane.visible, n: s.crash.info().pieces.length };
        s.save.plane = was; s.spec(); s.dress(); s.respawn(); return out;
    });
    // (a wheel torn off at this speed rolls on: the haul's passed 140 m in 3 of 150 crashes, to 150 m; no airframe piece was
    // seen past 99 m, in 150 crashes of each of the nine aircraft)
    const W = Object.entries(wr.all), brk = ([, r]) => r.state === "crashed" && r.broken && r.fire > 0 && r.n >= 7 && !r.nan && r.v < 1.5 && r.low > -1 && r.high < 5 && r.far < 140 && r.loose < 200;
    check("a hard crash breaks every aircraft into pieces that come to rest on the ground", W.length > 6 && W.every(brk) && wr.tree.state === "crashed" && wr.tree.broken && !wr.tree.marked && wr.tree.n >= 7 && wr.tree.high < 5 && wr.tree.low > -1 && wr.tree.v < 1.5, "into a tree: " + JSON.stringify(wr.tree) + "; " + W.map(([k, r]) => `${k}: ${r.n} pieces to ${r.far.toFixed(0)} m, loose ${r.loose.toFixed(0)} m${brk([k, r]) ? "" : " " + JSON.stringify(r)}`).join("; "));
    check("a gentle one leaves it whole, and the sea puts no fire on it", wr.soft.state === "crashed" && !wr.soft.broken && !wr.soft.fire && wr.soft.whole === 5 && wr.sea.water && !wr.sea.fire && wr.sea.broken, JSON.stringify([wr.soft, wr.sea]));
    check("a crash and a new start change no light in the scene", W.every(([, r]) => r.same) && wr.soft.same && wr.sea.same && wr.again.same && !wr.again.on && wr.again.plane && !wr.again.n, JSON.stringify(wr.again));
    const aq = await page.evaluate(() => {
        const s = __sky; s.AQ.pr = 0; s.AQ.t = 0; s.AQ.ema = 1 / 60;
        const top = s.adaptQuality(1 / 60, null); let low = top;
        for (let i = 0; i < 600; i++) low = s.adaptQuality(1 / 20, null);
        let back = low; for (let i = 0; i < 2400; i++) back = s.adaptQuality(1 / 60, null);
        // with the GPU's own times: a slow GPU lowers it, slow frames that are the processor's doing don't, and a rate of 30 leaves it time
        const run = (dt, gpu) => { s.AQ.pr = 0; s.AQ.t = 0; s.AQ.ema = 1 / 60; let v; for (let i = 0; i < 600; i++) v = s.adaptQuality(dt, gpu); return v; }, was = s.save.fps;
        const gpu = run(1 / 40, 25), cpu = run(1 / 20, 6); s.save.fps = 30; const at30 = run(1 / 30, 25); s.save.fps = was; s.applyGfx();
        return { top, low, back, gpu, cpu, at30 };
    });
    check("slow frames lower the resolution", aq.low < aq.top && aq.back === aq.top && aq.gpu < aq.top && aq.cpu === aq.top && aq.at30 === aq.top, `pixel ratio ${aq.top} → ${aq.low.toFixed(2)} at 20 fps → ${aq.back.toFixed(2)} at 60 fps; the GPU taking 25 ms: ${aq.gpu.toFixed(2)}, with 30 fps to hold ${aq.at30.toFixed(2)}; 6 ms while the frames are slow: ${aq.cpu.toFixed(2)}`);
    }

    if (section("scene")) {
    // the cockpit view draws the full panel
    await page.evaluate(() => { __sky.respawn(); __sky.setCam("cockpit", true); for (let i = 0; i < 3; i++) window.__raf(performance.now() + i * 100); __sky.setCam("chase", true); });

    // the service worker caches every module, so the game starts offline
    const walk = d => fs.readdirSync(d).flatMap(f => { const p = path.join(d, f); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
    const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
    const missing = walk(path.join(ROOT, "src")).map(f => path.relative(ROOT, f).split(path.sep).join("/")).filter(f => !sw.includes(`"${f}"`));
    check("the service worker caches every module", missing.length === 0, missing.join(", ") || "all listed");

    // the version on screen (src/version.js) is the one the site's sw.js names, and a change since main has a higher one
    {
        const num = t => +(/BUILD = (\d+)/.exec(t) || [0, 0])[1], build = num(fs.readFileSync(path.join(ROOT, "src/version.js"), "utf8")), cache = +(/skyrunner-v(\d+)/.exec(sw) || [])[1];
        const git = (...a) => { const r = require("child_process").spawnSync("git", a, { cwd: ROOT, encoding: "utf8" }); return r.status === 0 ? r.stdout : null; };
        const base = (git("merge-base", "HEAD", "origin/main") || "").trim(), changed = base ? (git("diff", "--name-only", base, "--", "src", "vendor", "assets", "index.html", "style.css") || "").trim() : "";
        const main = changed ? num(git("show", "origin/main:src/version.js") || "") : 0;
        check("the game has its own version number, the same as the site's", build > 0 && build === cache && (!changed || build > main), `version.js ${build}, sw.js ${cache}${changed ? `, main ${main}` : ""}`);
        const seen = await page.evaluate(async () => { const v = await import("./src/version.js"), t = s => [...document.querySelectorAll(s)].map(e => e.textContent); return { build: v.BUILD, cards: ["pLoad", "pMenu", "pPause"].map(p => t(`#${p} .ver`).join()), fly: t("#verFly").join(), newer: [...document.querySelectorAll(".newer")].map(e => e.hidden) }; });
        check("the version can be read on the loading screen, the menu, the pause card and in flight", seen.build === build && seen.cards.every(c => c.startsWith(`Version ${build} `)) && seen.fly === `v${build}` && seen.newer.length === 2 && seen.newer.every(Boolean), JSON.stringify(seen));
    }

    // no buffer is marked DynamicDrawUsage: three.js sends such a one whole in every frame, changed or not (docs/PERFORMANCE.md)
    const resent = walk(path.join(ROOT, "src")).filter(f => f.endsWith(".js") && /setUsage\([^)]*(Dynamic|Stream)DrawUsage/.test(fs.readFileSync(f, "utf8"))).map(f => path.basename(f));
    check("no buffer is sent to the graphics card in every frame", resent.length === 0, resent.join(", ") || "none");

    // the values the shaders share come from render/uniforms.js, sent once a pass; three.js's own are looked at again for every object.
    // (precise.js: each object's own place; uniforms.js itself) And never renderer.highPrecision (docs/SPEED_AND_QUALITY.md)
    const loose = walk(path.join(ROOT, "src")).filter(f => f.endsWith(".js") && !/[\\/](uniforms|precise)\.js$/.test(f)).filter(f => { const t = fs.readFileSync(f, "utf8"); return /import\s*{[^}]*\buniform(Array)?\b[^}]*}\s*from\s*"three\/tsl"/.test(t) || /^[^/\n]*highPrecision\s*=\s*true/m.test(t); }).map(f => path.basename(f));
    check("the shaders' shared values are sent once a pass", loose.length === 0, loose.join(", ") || "every module takes them from render/uniforms.js");

    // forests thin out with distance: all trees on the island you stand on, fewer (but some) on far ones
    const veg = await page.evaluate(() => {
        const s = window.__sky; s.respawn();
        const t0 = performance.now(); for (let i = 0; i < 3; i++) window.__raf(t0 + (i + 1) * 20);
        const here = s.islandOf(s.save.at), cam = s.st.pos;
        const isl = s.land.filter(is => is.veg && is.veg[2].userData.n > 10).map(is => ({ d: Math.hypot(cam.x - is.x, cam.z - is.z) - is.R * 1.2, f: is.veg[2].count / is.veg[2].userData.n, here: is === here }));
        const far = isl.filter(i => i.d > 4500);
        return { home: isl.find(i => i.here)?.f, far: far.map(i => i.f), n: isl.length, at: s.save.at, state: s.state, land: s.land.map(is => is.id + (is.veg ? ":" + is.veg[2].userData.n : "")).join(" ") };
    });
    check("far forests are thinned, near ones are not", veg.home === 1 && veg.far.length > 0 && veg.far.every(f => f > 0.35 && f < 0.45),
        `home island ${veg.home}, ${veg.far.length} islands beyond 4.5 km at ${veg.far.map(f => Math.round(f * 100) + "%").join(", ")}${veg.home === 1 ? "" : ` (at ${veg.at}, ${veg.state}; built: ${veg.land})`}`);

    // the frame-stats readout: off by default, and once on it reports the frame rate and draw calls every second
    const stats = await page.evaluate(() => {
        const s = window.__sky, el = document.getElementById("stats");
        s.respawn();
        const t0 = performance.now(), run = n => { for (let i = 0; i < n; i++) window.__raf(t0 + (i + 1) * 20); };
        run(3);
        const hidden = getComputedStyle(el).display === "none";
        // the switch is on the settings screen's Graphics tab now
        s.openSettings("pPause"); s.settingsTab("gfx");
        document.getElementById("sStat").click(); document.getElementById("sBack").click();
        // (it takes its draws from the frame a second after the first: that one is drawn, and its neighbours)
        for (let i = 0; i < 60; i++) window.__raf(t0 + (i + 1) * 20, i >= 49 && i <= 52);
        const text = el.textContent, shown = getComputedStyle(el).display !== "none";
        s.openSettings("pPause"); s.settingsTab("gfx");
        document.getElementById("sStat").click(); document.getElementById("sBack").click();
        s.state = "fly"; s.respawn();
        return { hidden, shown, text, off: !s.save.stats };
    });
    const sm = /^(\d+) fps[\s\S]*?(\d+) draws/.exec(stats.text);
    check("the frame-stats readout reports fps and draw calls", stats.hidden && stats.shown && stats.off && !!sm && Math.abs(+sm[1] - 50) <= 1 && +sm[2] > 10, stats.text.replace(/\n/g, " | "));
    }

    if (section("hub")) {
    // developer mode (Settings, Flying): upgrades and aircraft cost nothing and the coins stay as they are; switched
    // off, the prices are back and what was bought is kept
    const dev = await page.evaluate(() => {
        const s = window.__sky, sv = s.save, $ = id => document.getElementById(id), el = sel => $("hangarCard").querySelector(sel);
        const keep = JSON.parse(JSON.stringify({ coins: sv.coins, up: sv.up, owned: sv.owned, plane: sv.plane, clock: s.clock }));
        const toggle = () => { s.openSettings("pMenu"); s.settingsTab("flying"); $("sDev").click(); $("sBack").click(); };
        const upTab = () => el('[data-tab="up"]').click(), fleetTab = () => el('[data-tab="fleet"]').click();
        sv.coins = 0; sv.up.engine = 0; sv.owned = ["runner"]; sv.plane = "runner"; s.spec();
        s.arrive(); upTab();
        const off = { eng: el('[data-up="engine"]').disabled, note: !!el(".note.dev") };
        fleetTab(); off.ac = el('[data-ac="bush"]').disabled;
        toggle();
        const menu = $("progress").textContent;
        fleetTab(); const ac = el('[data-ac="bush"]').textContent;
        upTab(); el('[data-focus="wing"]').click();
        const on = { dev: sv.dev, eng: el('[data-up="engine"]').textContent, ac, note: !!el(".note.dev"), chip: $("hPrev").textContent, menu };
        el('[data-up="engine"]').click(); el('[data-up="engine"]').click(); fleetTab(); el('[data-ac="bush"]').click();
        const bought = { engine: sv.up.engine, owned: sv.owned.join(), plane: sv.plane, coins: sv.coins };
        toggle(); upTab();
        const back = { dev: sv.dev, eng: el('[data-up="engine"]').textContent, disabled: el('[data-up="engine"]').disabled, note: !!el(".note.dev"), engine: sv.up.engine };
        Object.assign(sv.up, keep.up); Object.assign(sv, { coins: keep.coins, owned: keep.owned, plane: keep.plane });
        s.clock = keep.clock; s.spec(); s.dress(sv.up); s.respawn(); s.saves.persist(sv);
        return { off, on, bought, back };
    });
    check("developer mode makes upgrades and aircraft free", dev.off.eng && dev.off.ac && !dev.off.note
        && dev.on.dev === true && dev.on.eng === "Upgrade · free" && dev.on.ac === "Buy · free" && dev.on.note && /free in developer mode/.test(dev.on.chip) && /developer mode/.test(dev.on.menu)
        && dev.bought.engine === 2 && dev.bought.owned === "runner,bush" && dev.bought.plane === "bush" && dev.bought.coins === 0
        && dev.back.dev === false && /^Needs \d+ coins$/.test(dev.back.eng) && dev.back.disabled && !dev.back.note && dev.back.engine === 2,
        `with 0 coins: engine "${dev.on.eng}", Bush Runner "${dev.on.ac}"; bought engine level ${dev.bought.engine} and the ${dev.bought.plane} for ${dev.bought.coins} coins; switched off: "${dev.back.eng}", level ${dev.back.engine} kept`);

    // the ground operations hub (ui/hub.js, ops.js): every area renders; the destination picked takes its load aboard on
    // the way back to the parked aircraft, which stays where it stopped; taxiing to a stop is not an arrival; the pause menu opens the hub
    // again only while parked, and nothing is paid twice; purchases take a confirming tap; an overload blocks the
    // take-off with a reason; a strip without a facility shows the service as unavailable, with why
    const hub = await page.evaluate(async () => {
        const s = window.__sky, sv = s.save, $ = id => document.getElementById(id), el = q => $("hangarCard").querySelector(q), out = {};
        const keep = JSON.parse(JSON.stringify({ coins: sv.coins, up: sv.up, job: sv.job, clock: s.clock, dest: sv.dest }));
        s.respawn(); sv.job = null; sv.dest = null; sv.coins = 1000; s.discovery.raise(sv, "home.island.01", s.discovery.CHARTED); s.arrive();
        out.areas = s.hub.AREAS.map(a => { el(`[data-tab="${a.id}"]`).click(); if (a.id === "map") out.map = !!el("#hmapc") && el("#hmapc").width > 0; return { id: a.id, ok: s.hub.tab === a.id && $("harea").textContent.length > 0 && $("hbody").textContent.length > 20 }; });
        out.footer = !!$("bTakeoff") && !!$("bPark") && /Next: /.test($("hfoot").textContent);
        const c0 = sv.coins;
        el('[data-tab="missions"]').click(); el('[data-go="home.strip.01"]').click();
        const pos0 = s.st.pos.clone();
        $("bPark").click();
        out.park = { state: s.state, job: !!sv.job, moved: s.st.pos.distanceTo(pos0), cargo: s.st.cargo };
        for (let i = 0; i < 240; i++) s.tick(1 / 60);
        out.still = { state: s.state, paid: sv.coins - c0 };
        $("pause").click(); out.offered = getComputedStyle($("bHub")).display !== "none";
        $("bHub").click();
        out.reopen = { state: s.state, tab: s.hub.tab, paid: sv.coins - c0, aboard: !!el('.drow.sel[data-go="home.strip.01"]') && !!sv.job };
        el('[data-tab="up"]').click();
        const lv = sv.up.engine; el('[data-up="engine"]').click();
        out.armed = { lv: sv.up.engine - lv, text: el('[data-up="engine"]').textContent };
        el('[data-up="engine"]').click(); out.bought = sv.up.engine - lv;
        sv.job.crates = 9; s.hub.open(sv.at, "cargo");
        out.block = { disabled: $("bTakeoff").disabled, text: (el(".block") || {}).textContent || "" };
        sv.job = null; sv.dest = null;
        const { STRIPS } = await import("/src/data/services.js"), main = STRIPS.main.slice(), here = s.islandOf(sv.at);
        STRIPS[here.easy ? "easy" : "main"] = ["fuel", "workshop", "cargo"];
        s.hub.open(sv.at, "up");
        out.noHangar = { nav: el('[data-tab="up"]').classList.contains("off"), why: (el(".note.off") || {}).textContent || "", button: el('[data-up="wing"]').disabled };
        STRIPS.main = main; STRIPS.easy = main.slice();
        s.respawn(); s.st.vel.set(10, 0, 0); $("pause").click();
        out.moving = getComputedStyle($("bHub")).display === "none"; $("bResume").click();
        Object.assign(sv.up, keep.up); Object.assign(sv, { coins: keep.coins, job: keep.job, dest: keep.dest }); s.clock = keep.clock; s.spec(); s.dress(sv.up); s.respawn(); s.saves.persist(sv);
        return out;
    });
    check("the hub's areas all render", hub.areas.every(a => a.ok) && hub.map && hub.footer, hub.areas.filter(a => !a.ok).map(a => a.id).join(", ") || (!hub.map ? "map not drawn" : !hub.footer ? "no departure summary" : "") || `${hub.areas.map(a => a.id).join(", ")}, the map drawn, the departure summary with Take off and Back to the aircraft`);
    check("the destination picked takes its load aboard, and the plane stays where it stopped", hub.park.state === "fly" && hub.park.job && hub.park.moved < 0.01 && hub.park.cargo > 0 && hub.still.state === "fly" && hub.still.paid === 0,
        `state ${hub.park.state}, ${hub.park.cargo} kg aboard, moved ${hub.park.moved.toFixed(3)} m; after 4 s parked: ${hub.still.state}, ${hub.still.paid} coins paid`);
    check("the pause menu reopens the hub while parked, and pays nothing twice", hub.offered && hub.reopen.state === "hangar" && hub.reopen.tab === "missions" && hub.reopen.paid === 0 && hub.reopen.aboard && hub.moving,
        `offered ${hub.offered}, reopened in ${hub.reopen.state} on ${hub.reopen.tab}, ${hub.reopen.paid} coins paid, not offered while moving: ${hub.moving}`);
    check("a purchase takes a confirming tap", hub.armed.lv === 0 && /^Confirm · \d+ coins$/.test(hub.armed.text) && hub.bought === 1, `first tap "${hub.armed.text}", second tap bought ${hub.bought} level`);
    check("an overload blocks the take-off and says why", hub.block.disabled && /Overloaded: 9 crates/.test(hub.block.text), hub.block.text);
    check("a strip without a hangar shows upgrades as unavailable", hub.noHangar.nav && /no hangar/.test(hub.noHangar.why) && hub.noHangar.button, hub.noHangar.why);
    }

    if (section("map")) {
    // ---------- Release 2: the exploration map (discovery.js, tracks.js, ui/atlas.js) ----------
    // a new game knows its home strip and the leads to the next islands, nothing else; scripted positions sight, chart
    // and visit a place, in that order, and the states never go back; the real flight loop charts a place flown low over
    const disc = await page.evaluate(async () => {
        const s = __sky, sv = s.save, D = s.discovery, S = await import("/src/save.js"), DD = await import("/src/data/discovery.js"), out = {};
        const fr = S.normalize(S.fresh());
        out.fresh = { places: JSON.stringify(fr.places), leads: fr.leads.map(l => l.id).join(), tracks: fr.tracks.length, dest: fr.dest, tally: D.tally(fr) };
        const t = { places: { "home.island.00": 3 }, leads: [], visited: ["home.strip.00"] }, is1 = s.island(1), live = D.newSurvey(), seq = [];
        const look = (dx, y, n = 1, cond = {}) => { for (let i = 0; i < n; i++) D.survey(t, live, { x: is1.x + is1.R + dx, y, z: is1.z }, cond, DD.CADENCE); seq.push(D.level(t, is1.id)); };
        look(9000, 300);                                       // far out at sea: nothing
        look(3000, 300, 1, { visKm: 3 });                      // within range, but in murk that shows only 1.8 km: nothing
        look(3000, 300);                                       // sighted
        look(300, 1500, 30);                                   // close but high, for 15 s: still only sighted
        look(300, 200, Math.round(DD.CHART.hold / DD.CADENCE) - 2); look(2000, 200);   // low, then away before the hold is done
        look(300, 200, Math.round(DD.CHART.hold / DD.CADENCE) - 2);                     // low again: the hold starts over
        look(300, 200, 2);                                     // the hold done: charted
        out.seq = seq.join();
        out.back = [D.raise(t, is1.id, D.SIGHTED), D.raise(t, is1.id, D.UNKNOWN), D.level(t, is1.id)];
        const v = D.visit(t, is1.rw.id);
        out.visit = { lv: D.level(t, is1.id), first: v.first, leads: v.leads.join(), visited: t.visited.includes(is1.rw.id), again: D.visit(t, is1.rw.id).first };
        out.after = [D.raise(t, is1.id, D.CHARTED), D.level(t, is1.id)];
        // islets are charted but never visited (no strip); an ID that isn't a place is refused
        const islet = is1.islets[0].id;
        out.islet = [D.raise(t, islet, D.CHARTED), D.raise(t, islet, D.VISITED), D.level(t, islet), D.raise(t, "home.island.zz", 1)];
        // the real flight: over Gull Rock, low, for a few seconds, from a save that has only sighted it
        const keep = JSON.parse(JSON.stringify({ places: sv.places, leads: sv.leads, visited: sv.visited, at: sv.at, job: sv.job, tracks: sv.tracks, dest: sv.dest }));
        Object.assign(sv, { places: { "home.island.00": 3, [is1.id]: D.SIGHTED }, leads: [], visited: ["home.strip.00"], at: "home.strip.00", job: null, dest: null });
        s.respawn(); s.setWeather("calm"); s.setWind(0);
        const y = s.landH(is1, is1.x, is1.z) + 250;
        s.st.pos.set(is1.x, y, is1.z + 150); s.st.vel.set(0, 0, -45); s.st.q.set(0, 0, 0, 1); s.st.w.set(0, 0, 0); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0.6;
        for (let i = 0; i < 60 * (DD.CHART.hold + 1.5); i++) s.tick(1 / 60);
        out.flown = { lv: D.level(sv, is1.id), found: (s.tracks.live || { found: [] }).found.join(), msg: document.getElementById("msg").textContent, y: Math.round(s.st.pos.y) };
        out.saved = JSON.parse(localStorage.getItem("skyrunner-v2-slot0") || "{}").places;
        s.tracks.dropTrack(); Object.assign(sv, keep); s.respawn(); s.saves.persist(sv);
        return out;
    });
    check("a new game reveals only its home strip and the leads to the next islands", disc.fresh.places === '{"home.island.00":3}' && disc.fresh.leads === "home.island.01,home.easy.00" && disc.fresh.tracks === 0 && disc.fresh.dest === null && disc.fresh.tally.sighted + disc.fresh.tally.charted === 0,
        `places ${disc.fresh.places}, leads ${disc.fresh.leads}, ${disc.fresh.tracks} tracks`);
    check("sighting, charting and visiting take their actions, in order", disc.seq === "0,0,1,1,1,1,1,2" && disc.visit.lv === 3 && disc.visit.first && disc.visit.visited && !disc.visit.again,
        `far, in murk, in sight, high over it, low but not long enough (twice), low for ${5} s → ${disc.seq}; landing → state ${disc.visit.lv}, new leads ${disc.visit.leads || "none (all nearby already sighted)"}`);
    check("discovery states never go back", disc.back.join() === "false,false,2" && disc.after.join() === "false,3" && disc.islet.join() === "true,false,2,false",
        `charted, then asked to be sighted or unknown: ${disc.back.join()}; visited, then charted: ${disc.after.join()}; an islet charts but is never visited: ${disc.islet.join()}`);
    check("flying low over a place charts it in the real flight loop", disc.flown.lv === 2 && disc.flown.found.includes("home.island.01") && /Charted/.test(disc.flown.msg) && disc.saved && disc.saved["home.island.01"] === 2,
        `state ${disc.flown.lv} at ${disc.flown.y} m, found on this flight: ${disc.flown.found}; "${disc.flown.msg}"; saved as ${disc.saved && disc.saved["home.island.01"]}`);
    // charting the island you are heading for also starts the approach to it: both messages are shown, one after the other.
    // In a new game on a page of its own: the approach's message comes only the first time near a strip
    const nw = await browser.newPage({ viewport: { width: 640, height: 360 } });
    nw.on("pageerror", e => errors.push(e.message));
    await nw.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
    await openGame(nw, `http://localhost:${srv.address().port}/index.html?noenv`);
    const both = await nw.evaluate(() => {
        window.__raf(performance.now());
        const s = __sky, is1 = s.island(1), msg = document.getElementById("msg"), seen = [];
        s.respawn(); s.setWeather("calm"); s.setWind(0);
        s.st.pos.set(is1.x, s.landH(is1, is1.x, is1.z) + 250, is1.z + 150); s.st.vel.set(0, 0, -45); s.st.q.set(0, 0, 0, 1); s.st.w.set(0, 0, 0); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0.6;
        const t0 = s.st.t;
        for (let i = 0; i < 60 * 12; i++) { s.tick(1 / 60); const b = msg.querySelector("b"), m = b ? b.textContent : ""; if (m && (!seen.length || seen[seen.length - 1].m !== m)) seen.push({ m, t: s.st.t - t0 }); }
        return { seen, state: s.state };
    });
    await nw.context().close();
    const ch = both.seen.findIndex(e => e.m === "Charted: Gull Rock"), fin = both.seen[ch + 1];
    check("charting the island you are heading for says so before the approach's message", ch >= 0 && !!fin && fin.m === "On final" && Math.abs(fin.t - both.seen[ch].t - 5) < 0.1 && both.seen.filter(e => e.m === "On final").length === 1,
        `${both.seen.map(e => `"${e.m}" at ${e.t.toFixed(1)} s`).join(", ")}; ${both.state}`);

    // the map: opens from the hub (its area's button, the small copy, a place in the list) and from the pause menu in
    // flight; Escape and ✕ close it; the destination panel shows only what is known; a destination can be picked
    const amap = await page.evaluate(async () => {
        const s = __sky, sv = s.save, D = s.discovery, $ = id => document.getElementById(id), el = q => $("hangarCard").querySelector(q), out = {};
        const keep = JSON.parse(JSON.stringify({ places: sv.places, leads: sv.leads, visited: sv.visited, at: sv.at, job: sv.job, tracks: sv.tracks, dest: sv.dest }));
        const is1 = s.island(1), is2 = s.island(2), e0 = s.island(s.EASY);
        Object.assign(sv, { places: { "home.island.00": 3, [is1.id]: D.CHARTED, [is2.id]: D.SIGHTED }, leads: [{ id: e0.id, from: "home.strip.00" }], visited: ["home.strip.00"], at: "home.strip.00", job: null, dest: null });
        s.respawn(); s.arrive();
        const on = () => s.atlas.open && getComputedStyle($("pMap")).display !== "none";
        el('[data-tab="map"]').click();
        out.area = { canvas: !!el("#hmapc") && el("#hmapc").width > 0, list: [...el(".places").querySelectorAll(".job")].map(b => b.textContent) };
        el('[data-atlas="1"]').click(); out.button = on();
        $("mapClose").click(); out.closed = !on() && s.state === "hangar" && s.hub.tab === "map";
        el("#hmapc").click(); out.preview = on();
        dispatchEvent(new KeyboardEvent("keydown", { code: "Escape" })); out.escape = !on() && s.state === "hangar";
        el(`[data-atlas-sel="${is2.id}"]`).click(); out.listSel = on() && s.atlas.sel === is2.id;
        // the panels: a lead, a sighted island, a charted one
        const txt = id => { s.map.select(id); return $("mapSheet").textContent; };
        const secret = is => [is.name, String(Math.round(is.rw.len)) + " m"];
        const lead = txt(e0.id), sighted = txt(is2.id), charted = txt(is1.id);
        out.panel = { lead: secret(e0).filter(w => lead.includes(w)), sighted: secret(is2).filter(w => sighted.includes(w)), charted: secret(is1).filter(w => charted.includes(w)).length, leadSays: /Rumour/.test(lead) && /unknown/.test(lead), sightedSays: /Sighted/.test(sighted) && /not charted/.test(sighted) };
        // the map itself names neither: what it labels is listed in the canvas's picks, and the names are not drawn
        out.labels = { lead: s.legText(e0, 0, 0).name, sighted: s.legText(is2, 0, 0).name, charted: s.legText(is1, 0, 0).name, name: is1.name };
        // pick the sighted island as the next destination, then clear it
        s.map.select(is2.id); $("mapSheet").querySelector('[data-act="dest"]').click();
        out.dest = { save: sv.dest, target: s.target().id };
        s.map.close(); out.dest.foot = $("hfoot").textContent;
        s.map.hub(); s.map.select(is2.id); $("mapSheet").querySelector('[data-act="clear"]').click(); out.cleared = sv.dest === null && s.target().id === is1.id;
        s.map.close();
        // from the pause menu in flight: read only, the flight so far drawn; closing it leaves the game paused
        s.respawn(); s.tick(1 / 60);
        $("pause").click(); out.pauseOffers = getComputedStyle($("bMap")).display !== "none";
        $("bMap").click(); out.flight = { open: on(), state: s.state, mode: s.atlas.opts.mode, acts: (s.map.select(is1.id), $("mapSheet").querySelectorAll('[data-act="dest"]').length) };
        $("mapClose").click(); out.flight.after = s.state;
        $("bResume").click();
        dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM" })); out.keyM = on() && s.state === "paused";
        dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM" })); out.keyM = out.keyM && !on();
        $("bResume").click();
        Object.assign(sv, keep); s.respawn(); s.saves.persist(sv);
        return out;
    });
    // developer mode's map: every place shown, found or not, with nothing written to the save; and teleporting from it:
    // to an island's strip far down the chain, over the hidden island's hills, over the sea, and round the planet
    const dmap = await page.evaluate(async () => {
        const s = __sky, sv = s.save, D = s.discovery, $ = id => document.getElementById(id), st = s.st, out = {};
        const keep = JSON.parse(JSON.stringify({ places: sv.places, leads: sv.leads, visited: sv.visited, at: sv.at, job: sv.job, tracks: sv.tracks, dest: sv.dest, finds: sv.finds || [], dev: !!sv.dev }));
        const blank = s.epic.epicIsle("blank"), far = s.island(12), what = () => JSON.stringify([sv.places, sv.leads, sv.visited, sv.finds, sv.at]);
        // no flights in the log either (put back at the end): the map picks a flight's path within a finger's reach before the
        // bare ground, and the paths left by the checks before this one, such as the 3-minute climbs, cross the spots tapped here
        Object.assign(sv, { places: { "home.island.00": 3 }, leads: [], visited: ["home.strip.00"], at: "home.strip.00", job: null, dest: null, finds: [], tracks: [], dev: false });
        s.refreshLand(); s.respawn(); s.arrive();
        const ids = () => s.atlas.model.places.map(p => p.id), act = a => $("mapSheet").querySelector(`[data-act="${a}"]`);
        s.map.hub();
        out.off = { n: ids().length, far: ids().includes(far.id), blank: ids().includes(blank.main.id), fog: !!s.atlas.model.fog, world: !$("mapWorld").hidden, sheet: s.map.sheetHtml(blank.main.id) };
        s.map.tap(5, 300); out.off.spot = s.atlas.spot; out.off.refuses = !s.teleportStrip(far) && !s.teleportAir(blank.main.u || s.devmode.unitOf(0, 9000)) && s.state === "hangar";
        s.map.close(); sv.dev = true;
        const before = what();
        s.map.hub();
        const all = ids(), want = s.devmode.homePlaces().map(p => p.id);
        out.on = { n: all.length, missing: want.filter(id => !all.includes(id)), hidden: s.epic.epicPlaces().filter(p => p.hidden && all.includes(p.id)).length, fog: !!s.atlas.model.fog, world: !$("mapWorld").hidden };
        s.map.select(blank.main.id);
        out.on.sheet = [/Not found yet/.test($("mapSheet").textContent), $("mapSheet").textContent.includes(blank.main.name), !!act("tpair"), !act("dest")];
        s.map.select(far.id); out.on.same = what() === before;
        const pose = () => ({ state: s.state, atlas: s.atlas.open, x: st.pos.x, y: st.pos.y, z: st.pos.z, g: s.groundAt(st.pos.x, st.pos.z), v: st.vel.length(), at: sv.at, same: what() === before });
        const settle = secs => { for (let i = 0; i < secs * 60; i++) s.tick(1 / 60); };
        // to the strip: parked there, on an island built for it, and still there after the wheels have settled
        act("tpstrip").click(); settle(2);
        out.strip = Object.assign(pose(), { on: (s.parkedOn ? s.parkedOn() : s.hub.parkedOn()) === far, up: st.pos.y - s.groundAt(st.pos.x, st.pos.z) });
        // over the hidden island's highest ground, from a tapped point, in flight
        let top = [0, 0, -1]; for (let x = -4000; x <= 4000; x += 400) for (let z = -4000; z <= 4000; z += 400) { const h = blank.C.ground(x, z); if (h > top[2]) top = [x, z, h]; }
        s.map.flight(); s.map.select(null, { spot: { x: blank.X + top[0], z: blank.Z + top[1] } });
        out.spotText = $("mapSheet").textContent; act("tpair").click();
        out.hill = Object.assign(pose(), { top: top[2], off: Math.hypot(st.pos.x - blank.X - top[0], st.pos.z - blank.Z - top[1]) });
        settle(3); out.hill.later = { state: s.state, clear: st.pos.y - s.groundAt(st.pos.x, st.pos.z), v: st.vel.length() };
        // the Stone Choir: on the map with its strips, and over its stones, clear of everything within 1.5 km, wherever it is asked for
        const ch = s.epic.epicIsle("choir"), cp = s.epic.epicPlaces().filter(p => ch.D.places.some(q => q.name === p.name)); let least = 1e9, slow = 0, tried = 0;
        const G = []; for (let x = -4500; x <= 4500; x += 50) for (let z = -4500; z <= 4500; z += 50) { const g = ch.C.ground(x, z); if (g > 40) G.push([x, z, g]); }
        for (let x = -4000; x <= 4000; x += 800) for (let z = -4000; z <= 4000; z += 800) {
            const t0 = performance.now(), y = s.devmode.safeHeight(s.world.homeFrame, ch.X + x, ch.Z + z); slow = Math.max(slow, performance.now() - t0); tried++;
            for (const q of G) if (Math.hypot(q[0] - x, q[1] - z) < 1400) least = Math.min(least, y - q[2]);
        }
        const org = ch.D.finds.find(f => f.id === "organist"); s.teleportAir(s.devmode.unitOf(ch.X + org.at[0], ch.Z + org.at[1]));
        out.choir = Object.assign(pose(), { mapped: cp.length > 0 && cp.every(p => all.includes(p.id)), places: cp.length, least, slow, tried }); settle(3); out.choir.later = { state: s.state, clear: st.pos.y - s.groundAt(st.pos.x, st.pos.z) };
        // open sea, then the far side of the planet and back to the last airstrip
        s.teleportAir(s.devmode.unitOf(-30000, 30000)); out.sea = pose();
        const a = s.devmode.unitOf(0, 0), anti = [-a[0], -a[1], -a[2]];
        s.teleportAir(anti); out.anti = pose(); settle(1); s.frame && 0;
        out.anti.fine = [st.pos.x, st.pos.y, st.pos.z, st.vel.x].every(Number.isFinite) && s.state === "fly";
        s.map.flight(); out.anti.map = s.atlas.open; s.map.tap(200, 200); out.anti.spot = $("mapSheet").textContent; s.map.close(); $("bRespawn").click();
        out.back = pose();
        sv.dev = false; Object.assign(sv, keep); s.refreshLand(); s.respawn(); s.saves.persist(sv);
        out.dropped = !s.land.includes(far);
        return out;
    });
    check("developer mode's map shows every place and changes nothing", !dmap.off.far && !dmap.off.blank && dmap.off.fog && !dmap.off.world && dmap.off.sheet === "" && !dmap.off.spot && dmap.off.refuses
        && dmap.on.n > dmap.off.n && !dmap.on.missing.length && dmap.on.hidden > 0 && !dmap.on.fog && dmap.on.world && dmap.on.sheet.every(Boolean) && dmap.on.same,
        `${dmap.off.n} places without it, ${dmap.on.n} with it (${dmap.on.hidden} hidden strips), missing ${dmap.on.missing.join() || "none"}; the save the same ${dmap.on.same}; ${JSON.stringify(dmap.off.spot)} ${dmap.on.sheet}`);
    const aloft = p => p.state === "fly" && !p.atlas && p.v > 40 && p.y >= Math.max(0, p.g) + 190;
    check("developer mode teleports to a strip and into the air anywhere", dmap.strip.state === "fly" && dmap.strip.on && dmap.strip.up > 0 && dmap.strip.up < 4 && dmap.strip.at === "home.strip.00" && dmap.strip.same
        && aloft(dmap.hill) && dmap.hill.off < 5 && dmap.hill.later.state === "fly" && dmap.hill.later.clear > 100 && aloft(dmap.sea) && aloft(dmap.anti) && dmap.anti.fine && dmap.anti.map && /Teleport here/.test(dmap.anti.spot) && dmap.back.at === "home.strip.00" && Math.abs(dmap.back.x) < 1500 && dmap.dropped,
        JSON.stringify({ strip: dmap.strip, hill: dmap.hill, sea: dmap.sea, anti: dmap.anti, back: dmap.back, dropped: dmap.dropped }));
    check("developer mode shows the Stone Choir and teleports over it clear of the stones", dmap.choir.mapped && aloft(dmap.choir) && dmap.choir.later.state === "fly" && dmap.choir.later.clear > 100 && dmap.choir.least > 150,
        `${dmap.choir.places} places on the map ${dmap.choir.mapped}; from ${dmap.choir.tried} spots at least ${Math.round(dmap.choir.least)} m over everything within 1.4 km (${dmap.choir.slow.toFixed(0)} ms at most); ${JSON.stringify(dmap.choir.later)}`);
    check("the map opens from the hub and from the pause menu", amap.area.canvas && amap.button && amap.closed && amap.preview && amap.escape && amap.listSel && amap.pauseOffers && amap.flight.open && amap.flight.state === "paused" && amap.flight.mode === "flight" && amap.flight.after === "paused" && amap.keyM,
        `hub: the button ${amap.button}, ✕ back to the hub ${amap.closed}, the small copy ${amap.preview}, Escape ${amap.escape}, a place in the list ${amap.listSel}; in flight: the pause menu's Map ${amap.flight.open} (${amap.flight.state}), M ${amap.keyM}`);
    check("the destination panel hides what isn't known", amap.panel.lead.length === 0 && amap.panel.sighted.length === 0 && amap.panel.charted === 2 && amap.panel.leadSays && amap.panel.sightedSays && amap.flight.acts === 0
        && amap.labels.lead === "Rumoured islet" && amap.labels.sighted === "Uncharted island" && amap.labels.charted === amap.labels.name,
        `a lead shows ${amap.panel.lead.join(", ") || "no name or runway"}; a sighted island ${amap.panel.sighted.join(", ") || "no name or runway"}; a charted one its name and runway; legs to them are called "${amap.labels.lead}", "${amap.labels.sighted}", "${amap.labels.charted}"; read only in flight`);
    check("a destination picked on the map becomes the next leg", amap.dest.save === "home.strip.02" && amap.dest.target === "home.island.02" && /Uncharted island/.test(amap.dest.foot) && !/Palmera/.test(amap.dest.foot) && amap.cleared,
        `picked ${amap.dest.save}, the target is ${amap.dest.target}; the departure summary: "${amap.dest.foot.slice(0, 90)}…"; cleared back to the chain ${amap.cleared}`);

    // flight tracks: points are thinned to a bound, the log keeps the latest flights, a flight that never left the
    // ground is not kept, and the tracks are saved
    const trk = await page.evaluate(async () => {
        const s = __sky, T = s.tracks, DD = await import("/src/data/discovery.js"), S = await import("/src/save.js"), t = { places: {}, leads: [], visited: ["home.strip.00"], tracks: [] }, out = {};
        T.startTrack("home.strip.00", { ac: "runner", wx: "fair", hr: 9, job: null });
        for (let i = 0; i < 4000; i++) T.trackPoint(i * 40, 300, (i % 7) * 300, i, true);
        out.pts = T.live.pts.length / 4; out.max = DD.TRACKS.points; out.span = T.points(T.live).slice(-1)[0].x;
        T.endTrack(t, "landed", "home.strip.01");
        out.rec = { kind: t.tracks[0].kind, out: t.tracks[0].out, km: t.tracks[0].km, to: t.tracks[0].to };
        for (let n = 0; n < DD.TRACKS.max + 10; n++) { T.startTrack("home.strip.00", {}); T.trackPoint(0, 200, 0, 0, true, true); T.trackPoint(0, 200, -2000, 40, true, true); T.endTrack(t, "abandoned", null); }
        out.count = t.tracks.length; out.nos = t.tracks[0].no < t.tracks[t.tracks.length - 1].no;
        T.startTrack("home.strip.00", {}); T.trackPoint(0, 0, 0, 0, false, true); T.trackPoint(0, 0, -500, 20, false, true); out.ground = T.endTrack(t, "abandoned", null);
        const sv = Object.assign(S.fresh(), { tracks: t.tracks }), back = S.parse(JSON.stringify(Object.assign({ version: S.VERSION }, sv)));
        out.saved = back && back.tracks.length === t.tracks.length && JSON.stringify(back.tracks[3].pts) === JSON.stringify(t.tracks[3].pts);
        out.bytes = JSON.stringify(t.tracks).length;
        // a damaged track is dropped, the rest kept
        const bad = S.parse(JSON.stringify(Object.assign({ version: S.VERSION }, S.fresh(), { tracks: [t.tracks[0], { no: "x", pts: "nonsense" }] })));
        out.cleaned = bad && bad.tracks.length === 1;
        return out;
    });
    check("flight tracks are thinned, bounded and saved", trk.pts <= trk.max && trk.span > 150000 && trk.rec.kind === "piloted" && trk.rec.out === "landed" && trk.count <= 24 && trk.nos && trk.ground === null && trk.saved && trk.cleaned,
        `4000 points of a 160 km flight kept as ${trk.pts}, to its end; ${trk.count} flights kept of 35, the latest; a flight on the ground not kept; saved and loaded the same (${(trk.bytes / 1024).toFixed(0)} KB for all); a damaged track dropped`);

    // the islands moved in version 14: a track drawn through where one now stands, or to a strip that moved, is put by
    const moved = await page.evaluate(async () => {
        const S = await import("/src/save.js"), track = (no, from, to, ...at) => ({ no, kind: "piloted", from, to, pts: at.flatMap(([x, z], i) => [x / 10, z / 10, 300, i * 10]) });
        const v13 = Object.assign(S.fresh(), { version: 13, tracks: [
            track(1, "home.strip.00", "home.strip.01", [0, 0], [0, -1500], [0, -3000]),
            track(2, "home.strip.00", null, [0, 0], [8000, 17000], [9000, 18000]),
            track(3, "epic.blank.strip.blank", "epic.blank.strip.blank", [58000, -14000], [60000, -14000]),
            track(4, "home.strip.00", "home.strip.easy.04", [0, 0], [500, -900]),
        ] }), sv = S.parse(JSON.stringify(v13));
        return { version: sv.version, kept: sv.tracks.map(t => t.pts.length / 4), was: sv.tracks.map(t => (t.was || []).length / 4), again: S.parse(JSON.stringify(sv)).tracks.map(t => t.pts.length / 4) };
    });
    check("a version-13 save keeps every flight, without the paths that cross where an island now stands", moved.version === 15 && String(moved.kept) === "3,1,1,1" && String(moved.was) === "0,3,2,2" && String(moved.again) === "3,1,1,1",
        `points on the map ${moved.kept}, points put by ${moved.was}`);

    // an old save (version 5, mid-game) migrates with every field kept, and its discoveries come from where it has been
    const m6 = await page.evaluate(async text => {
        const S = await import("/src/save.js"), D = __sky.discovery, old = JSON.parse(text), sv = S.parse(text), out = {};
        // the load aboard is kept (where to, how much) and paid by the rules of version 8; every other field as it was
        out.lost = Object.keys(old).filter(k => k !== "version" && (k === "job" ? !(sv.job && sv.job.to === old.job.to && sv.job.crates === old.job.crates && sv.job.pay > 0) : JSON.stringify(old[k]) !== JSON.stringify(k === "leads" ? sv[k].filter(l => !/^epic/.test(l.id)) : k === "up" ? Object.assign({}, sv[k], { floats: undefined }) : sv[k])));
        out.version = sv.version;
        out.lv = ["home.island.00", "home.island.04", "home.easy.01", "home.island.05", "home.island.06", "home.easy.02", "home.island.07"].map(id => D.level(sv, id)).join();
        out.leads = sv.leads.map(l => l.id).join(); out.tracks = sv.tracks.length; out.dest = sv.dest;
        out.problems = S.problems(sv);
        out.again = JSON.stringify(S.normalize(S.migrate(JSON.parse(JSON.stringify(sv))))) === JSON.stringify(sv);
        return out;
    }, fs.readFileSync(path.join(__dirname, "fixtures", "save-v5.json"), "utf8"));
    check("a version-5 save migrates with all its progress, and its discoveries earned", m6.lost.length === 0 && m6.version === 15 && m6.lv === "3,3,3,0,2,1,0" && /home\.island\.05/.test(m6.leads) && m6.tracks === 0 && m6.dest === "home.strip.06" && m6.problems.length === 0 && m6.again,
        m6.lost.length ? `lost ${m6.lost.join(", ")}` : `every field kept, version ${m6.version}; home, island 4 and easy 1 visited, island 5 a lead, island 6 (the job's) charted, easy 2 sighted, island 7 unknown: ${m6.lv}; leads ${m6.leads}`);
    }

    if (section("epic")) {
    // ---------- the authored islands (data/epic.js, world/epic.js, finds.js) ----------
    // the ground agrees with what stands on it: every strip level and with a clear way in, every gate open (no ground and
    // no solid rock in it), the rivers running downhill in their beds and the lakes held by their shores
    {
        const E = await import(url.pathToFileURL(path.join(ROOT, "src/world/epic.js")).href), FI = await import(url.pathToFileURL(path.join(ROOT, "src/finds.js")).href), I = await import(url.pathToFileURL(path.join(ROOT, "src/world/islands.js")).href);
        {
            // the numbers (900 to 1099, held islands too) give each place its own name and ID (what grows and stands on it is drawn from the number; two islands may be shaped with the same seed), none of them the home chain's (0 to 199)
            const all = [...E.epicIsles, ...E.heldIsles()].flatMap(i => i.places), home = Array.from({ length: 200 }, (_, k) => I.island(k)), wrong = [];
            for (const k of ["n", "id", "name"]) { const had = new Set(home.map(h => h[k])); for (const p of all) { if (had.has(p[k])) wrong.push(`${p.id}: ${k} ${p[k]} twice`); had.add(p[k]); } }
            for (const p of all) if (p.n < 900 || p.n > 1099) wrong.push(`${p.id}: ${p.n}`);
            check("every authored island has its own numbers, names and IDs, 1000 and over too", !wrong.length && all.some(p => p.n === 1000), wrong.slice(0, 6).join("; ") || `${all.length} places`);
        }
        {
            // sea between them all: the authored ones, the home chain, its practice islands and islets
            const ids = await import(url.pathToFileURL(path.join(ROOT, "src/world/ids.js")).href), chain = Array.from({ length: 24 }, (_, k) => [I.island(k), I.island(ids.LEGACY_EASY + k)]).flat().flatMap(i => [i, ...(i.islets || [])]), close = []; let least = 1e9;
            E.epicIsles.forEach((e, k) => { for (const o of [...chain.map(i => [i.name || i.id, i.x, i.z, i.R || 300]), ...E.epicIsles.slice(k + 1).map(q => [q.key, q.X, q.Z, q.D.R])]) { const d = Math.hypot(o[1] - e.X, o[2] - e.Z) - o[3] - e.D.R; least = Math.min(least, d); if (d < 5000) close.push(`${e.key} and ${o[0]}: ${(d / 1000).toFixed(1)} km`); } });
            check("there is open sea between any two islands", !close.length, close.join("; ") || `${E.epicIsles.length} authored islands and ${chain.length} others, at least ${(least / 1000).toFixed(1)} km apart`);
        }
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
        // Lanternwell's cave: down the well, along the hall and out by the sea gate with room on every side; the ground asked for is the cave's floor while
        // the aircraft is in there, and the table over it when it is not; and the walls are where the hollow ends
        {
            const L = E.epicIsle("lanternwell"), H = L.D.cave.hall, at = (x, y, z) => E.epicSolid(L, L.X + x, y, L.Z + z), main = L.main; let least = 1e9, worst = "", roofs = 0, n = 0, steps = 0;
            const way = [[-700, 380, -450], [-690, 150, -440], ...H.slice(1).map(([x, z]) => [x, 48, z]), [1900, 60, 30]];
            for (let i = 0; i + 1 < way.length; i++) for (let k = 0; k < 25; k++) { const p = way[i].map((v, c) => v + (way[i + 1][c] - v) * k / 25), d = at(...p); n++; if (d < least) { least = d; worst = p.map(v => v.toFixed(0)).join(","); } if (E.setRoof(L.X + p[0], p[1], L.Z + p[2])) { roofs++; const g = E.epicH(main, L.X + p[0], L.Z + p[2]); if (!(g < p[1] - 5 && g > -30)) steps++; } }
            const mid = [L.X - 90, L.Z - 10]; E.setRoof(mid[0], 45, mid[1]); const low = E.epicH(main, ...mid); E.setRoof(mid[0], 420, mid[1]); const high = E.epicH(main, ...mid), rock = at(-90, 250, -10), bar = L.places.find(p => p.sub); E.setRoof(0, 0, 0);
            check("the cave can be flown through, and its floor is the ground in there", least > 20 && roofs > n * 0.5 && !steps && low < 20 && high > 280 && rock < -5 && !!bar, `${n} points from the well to the sea, at least ${least.toFixed(0)} m from the rock (at ${worst}), ${roofs} of them under the roof; at the bend the ground is ${low.toFixed(0)} m up in the cave and ${high.toFixed(0)} m over it`);
        }
        // Hacklestone: what is drawn of a rock is what is hit (its mesh lies within a metre or so of the surface the collision goes by), and the two long lanes are clear
        {
            const N = E.epicIsle("hacklestone"), M = await import(url.pathToFileURL(path.join(ROOT, "src/world/needles.js")).href), some = N.needles.list.filter((_, i) => i % 23 === 0), g = M.needleMesh(some, N.D.seed, true); let off = 0, n = 0, most = 0;
            for (let i = 0; i < g.pos.length; i += 33) { const d = M.needleDist(N.needles, g.pos[i], g.pos[i + 1], g.pos[i + 2]); n++; if (d > 3.5) off++; most = Math.max(most, d); }
            const run = N.D.finds.filter(f => f.gates).flatMap(f => f.gates.map(q => q.at)), hit = run.filter(([x, z], i) => E.epicSolid(N, N.X + x, 172, N.Z + z) < 6).length;
            check("the standing rocks are as solid as they look, and the lanes between them are clear", N.needles.list.length > 700 && off < n * 0.01 && !hit, `${N.needles.list.length} rocks; ${off} of ${n} drawn points stand out over 3.5 m from what is hit (at most ${most.toFixed(1)} m); ${hit} of ${run.length} places along the lanes blocked`);
        }
        {
            const V = E.epicIsle("emberhorn"), { fireAir, isLava } = await import(url.pathToFileURL(path.join(ROOT, "src/world/fire.js")).href), q = (x, y, z) => { const r = fireAir(V, x, y, z); return [r.up, r.ash]; }, a = V.D.wind.from * RAD, h = 900;
            const lake = q(0, 1200, 0), out = q(3000, 300, 3000), smoke = q(-Math.sin(a) * V.D.fire.plume.lean * h, 1120 + h, Math.cos(a) * V.D.fire.plume.lean * h), vent = q(-1870, 900, -700);
            check("lava lifts, smoke chokes, and neither reaches past its island", lake[0] > 2 && lake[0] < 6 && !out[0] && !out[1] && smoke[1] > 0.9 && vent[0] > 4 && vent[0] < 14 && isLava(V, 0, 0) && !isLava(V, -2150, 1250), `over the lake ${lake[0].toFixed(1)} m/s, over the vent ${vent[0].toFixed(1)}, in the smoke ${(smoke[1] * 100).toFixed(0)}% ash, nothing on the plain; the warm spring is no lava`);
        }
        // finds: through a gate at any speed and any cadence, in either direction; not beside it or over it; the grove only at
        // night; each pays once, and the last one the island's bonus
        const isle = E.epicIsle("veilcrown"), by = k => isle.D.finds.find(f => f.id === k), s = { coins: 0, finds: [] }, g = by("eyelet"), nx = Math.sin(g.hdg * RAD), nz = -Math.cos(g.hdg * RAD);
        const P = (f, along, across, y) => ({ x: isle.X + f.at[0] + nx * along - nz * across, y, z: isle.Z + f.at[1] + nz * along + nx * across });
        const steps = [3, 25, 90].map(d => { let n = 0; for (let a = -200; a < 200; a += d) if (FI.passes(isle, g, P(g, a, 10, 50), P(g, a + d, 10, 50))) n++; return n; }), back = FI.passes(isle, g, P(g, 20, 0, 40), P(g, -20, 0, 40)), beside = FI.passes(isle, g, P(g, -20, 60, 50), P(g, 20, 60, 50)), over = FI.passes(isle, g, P(g, -20, 0, 130), P(g, 20, 0, 130));
        const lan = by("lanterns"), spot = { x: isle.X + lan.at[0] + 40, y: 420, z: isle.Z + lan.at[1] };
        const day = FI.look(s, spot, spot, { night: false }).length, night = FI.look(s, spot, spot, { night: true }).map(r => r.f.id).join(), again = FI.look(s, spot, spot, { night: true }).length;
        const h0 = FI.hints({ finds: [] }, isle).length, h1 = FI.hints({ finds: isle.D.finds.slice(0, 6).map(f => FI.findId(isle, f)) }, isle).length;
        const paid = s.coins; let last = null; for (const f of isle.D.finds) last = FI.record(s, isle, f) || last;
        const sum = isle.D.finds.reduce((n, f) => n + f.coins, 0) + isle.D.complete.coins;
        check("hidden things are found by flying through, near or at night, and pay once", steps.join() === "1,1,1" && back && !beside && !over && day === 0 && night === "lanterns" && again === 0 && paid === lan.coins && last.all && s.coins === sum && FI.complete(s, isle) && h0 === 2 && h1 === 4,
            `the arch counted once at every cadence and both ways, not beside or over it; the grove by day ${day}, by night ${night}, again ${again}; all ${isle.D.finds.length} pay ${s.coins} coins; ${h0} hints at first, ${h1} half way`);
        // the Stone Choir: a row of arches counts when flown one after another, either way, at any cadence, and in time; what is
        // there only at an hour of the day is found only then; and its notes make a chord that differs from place to place
        const ch = E.epicIsle("choir"), row = ch.D.finds.find(f => f.id === "nave"), hour = (id, h) => { const f = ch.D.finds.find(q => q.id === id), p = { x: ch.X + f.at[0] + 20, y: 90, z: ch.Z + f.at[1] }; return FI.passes(ch, f, p, p, { clock: h }); };
        // along the row's gates in the order given, v m/s, a look every `step` s
        const fly = (order, v, step) => { const runs = {}, way = order.map(i => row.gates[i].at); let n = 0, t = 0; const a = way[0], b = way[1], L0 = Math.hypot(b[0] - a[0], b[1] - a[1]), pts = [[a[0] - (b[0] - a[0]) / L0 * 80, a[1] - (b[1] - a[1]) / L0 * 80], ...way]; const y = way[way.length - 1], x = way[way.length - 2], L1 = Math.hypot(y[0] - x[0], y[1] - x[1]); pts.push([y[0] + (y[0] - x[0]) / L1 * 80, y[1] + (y[1] - x[1]) / L1 * 80]);
            let last = null; for (let k = 0; k + 1 < pts.length; k++) { const [p, q] = [pts[k], pts[k + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.ceil(L / (v * step)); for (let i = 0; i < m; i++) { const w = { x: ch.X + p[0] + (q[0] - p[0]) * i / m, y: 50, z: ch.Z + p[1] + (q[1] - p[1]) * i / m }; if (last && FI.passes(ch, row, last, w, { runs, t })) n++; last = w; t += step; } } return n; };
        const flown = [fly([0, 1, 2, 3], 45, 0.05), fly([0, 1, 2, 3], 45, 0.5), fly([3, 2, 1, 0], 45, 0.1), fly([0, 1, 2, 3], 12, 0.5), fly([1, 2, 3], 45, 0.1)], stateless = FI.passes(ch, row, spot, spot, {});
        const noon = [hour("junk", 9), hour("junk", 12), hour("junk", 14), hour("well", 12), hour("well", 18)].map(Number).join("");
        const heard = (x, z) => ch.D.tones.filter(q => E.toneAt(q, Math.hypot(q.at[0] - x, q.at[1] - 60, q.at[2] - z)) > 0.02).map(q => Math.round(q.hz)).join("+");
        const chords = [heard(-300, -300), heard(1800, 700), heard(600, 2600), heard(9000, 0)];
        check("the Stone Choir's rows, hours and notes", flown.join() === "1,1,1,0,0" && !stateless && noon === "01001" && new Set(chords).size === 4 && chords[0] && chords[1].includes("49") && !chords[3],
            `the Nave end to end, at two cadences and backwards ${flown.slice(0, 3).join()}, too slowly ${flown[3]}, joined half way ${flown[4]}; the junk at 9, 12 and 14 h and the swifts at 12 and 18 h: ${noon}; chords ${chords.map(c => c || "silence").join(" / ")} Hz`);
    }
    // every animal's models, the furthest too, have the whole animal: nose, tail and feet (the furthest horned one once had no body)
    {
        const ids = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/creatures/creatures.json"), "utf8")).creatures.map(c => c.id), bad = []; let n = 0, least = 1;
        for (const id of ids) {
            const b = fs.readFileSync(path.join(ROOT, `assets/creatures/${id}_herd.glb`)), g = JSON.parse(b.toString("utf8", 20, 20 + b.readUInt32LE(12)));
            const box = g.meshes.map(m => g.accessors[m.primitives[0].attributes.POSITION]), size = (a, k) => a.max[k] - a.min[k];
            box.forEach((a, i) => { n++; for (let k = 0; k < 3; k++) { const s = size(a, k) / size(box[0], k); least = Math.min(least, s); if (s < 0.7) bad.push(`${g.meshes[i].name} ${"xyz"[k]} ${s.toFixed(2)}`); } });
        }
        check("an animal far off is still a whole animal", !bad.length && n === ids.length * 3, bad.join(", ") || `${n} models of ${ids.length} animals, at least ${(least * 100).toFixed(0)}% of the finest one's length, width and height`);
    }
    // the big lizards (life/lizards.js) on Home Key and the two authored islands they live on: someone walks up to each group,
    // stands there and leaves. The iguanas make off to the water and come back to their spots; the dragons stay, hiss and stop
    // short; no foot slides, nobody lies in the water or on a strip, and a whole group costs what it may
    {
        const mod = f => import(url.pathToFileURL(path.join(ROOT, f)).href), E = await mod("src/world/epic.js"), { makeHerds } = await mod("src/life/herds.js"), K = await mod("src/data/creatures.js"), I0 = await mod("src/world/islands.js");
        const art = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/creatures/creatures.json"), "utf8")), dt = 1 / 20, bad = [], said = [], cost = [], wrap = v => Math.atan2(Math.sin(v), Math.cos(v));
        const near = K.NEARBY.map(q => { const is = I0.island(q.island), ground = (x, z) => I0.landH(is, x, z); return { key: "isle " + q.island, D: { ...q, R: is.R }, C: { ground, water: (x, z) => ground(x, z) < 0 ? 0 : null }, strips: [{ x: is.rw.x - is.x, z: is.rw.z - is.z, dx: is.rw.dx, dz: is.rw.dz, len: is.rw.len }] }; });
        const far = ["blank", "veilcrown"].map(k => { const e = E.epicIsle(k); return { key: k, D: { ...e.D, herds: e.D.herds.filter(h => K.SPECIES[h.species].lizard) }, C: e.C, strips: e.D.places.map(p => ({ x: p.x, z: p.z, dx: Math.sin(p.hdg * Math.PI / 180), dz: -Math.cos(p.hdg * Math.PI / 180), len: p.len })), trails: e.D.trails }; });
        let slid = 0, steps = 0, spun = 0, groups = 0, fled = 0, iguanas = 0, home = 0, hisses = 0, dragons = 0, closest = 9, alike = 0, rushes = 0, yields = 0; const visits = [], few = [];
        for (const I of [...near, ...far]) {
            const w = makeHerds(I.D, I.C, art, { seed: I.D.seed + 77 }), twin = makeHerds(I.D, I.C, art, { seed: I.D.seed + 77 }), was = new Map();
            if (JSON.stringify(w.agents.map(a => [a.x, a.z, a.size])) !== JSON.stringify(twin.agents.map(a => [a.x, a.z, a.size]))) bad.push(`${I.key}: not the same start`);
            for (const a of w.agents) {
                const water = I.C.water(a.x, a.z), lying = w.surface(a.x, a.z); if (lying < (water === null ? 0 : water) + 0.2) bad.push(`${I.key} ${a.id} lies in the water`); if (Math.abs(a.y - lying) > 0.12) bad.push(`${I.key} ${a.id} ${(a.y - lying).toFixed(2)} m off what it lies on`);
                for (const s of I.strips) { const dx = a.x - s.x, dz = a.z - s.z, on = dx * s.dx + dz * s.dz, off = dx * s.dz - dz * s.dx; if (Math.abs(on) < s.len / 2 + 60 && Math.abs(off) < 45) bad.push(`${I.key} ${a.id} on the strip`); }
                for (const b of a.herd.all) if (b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 5 && Math.abs(a.size - b.size) < 0.005 && Math.abs(a.lag - b.lag) < 0.02) alike++;
            }
            for (const H of w.herds) {
                const mx = H.all.reduce((s, a) => s + a.x, 0) / H.all.length, mz = H.all.reduce((s, a) => s + a.z, 0) / H.all.length, dragon = H.id === "dragon", gone = new Set(), start = H.all.map(a => [a.x, a.z]); groups++;
                if (dragon) dragons += 1; else iguanas += H.all.length;
                for (let i = 0; i < 20 * 330; i++) {
                    // from 24 m to the middle of the group in 40 s, a minute there, and away
                    const t = i * dt, d = t < 20 ? 1e3 : t < 60 ? 24 - (t - 20) * 0.58 : t < 120 ? 0.8 : t < 150 ? 0.8 + (t - 120) * 2 : 1e3; w.foot = d < 900 ? { x: mx + Math.sin(0.6) * d, z: mz + Math.cos(0.6) * d } : null;
                    for (const e of w.step(dt, null)) if (e.kind === "call" && e.a.herd === H && dragon) hisses++;
                    for (const a of H.all) {
                        if (!Number.isFinite(a.x + a.y + a.z + a.hd + a.frame + a.pitch + a.roll + a.gaze)) { bad.push(`${I.key} ${a.id}: a number lost`); i = 1e9; break; }
                        const p = was.get(a), v = p ? Math.hypot(a.x - p.x, a.z - p.z) / dt : 0, c = a.clip;
                        if (a.mode === "slip" || a.mode === "swim" || a.mode === "under" || a.mode === "hide") gone.add(a);
                        if (p && p.c === c && p.f >= 1 && !["swim", "under", "back"].includes(a.mode)) { steps++; if (Math.abs(v - c.speed_mps * a.size * Math.abs(a.rate)) > 0.04) slid++; if (!c.speed_mps && Math.abs(wrap(a.hd - p.hd)) > 1e-6) spun++; if (/^walk_/.test(c.name) && Math.abs(Math.abs(wrap(a.hd - p.hd)) / dt - Math.abs(c.turn_per_m) * c.speed_mps) > 0.02) slid++; }
                        // (its nose, from someone who stands still)
                        if (dragon && w.foot && t > 60 && t < 120 && a.mode === "rush") closest = Math.min(closest, Math.hypot(a.x - w.foot.x, a.z - w.foot.z) - a.k.length_m * a.size * 0.36);
                        was.set(a, { x: a.x, z: a.z, hd: a.hd, c, f: a.fade });
                    }
                }
                // four visits to a dragon: someone steps out of an aircraft 24 m before it and walks straight at it, and goes on
                // when it has rushed; the same at a run; steps out and stands still in its reach; steps out 11 m off and walks at it
                if (dragon) for (const [how, from, pace] of [["walks", 24, 1.4], ["runs", 24, 3], ["stands", 4, 0], ["near", 11, 1.4]]) {
                    const v = makeHerds(I.D, I.C, art, { seed: I.D.seed + 77 }), G = v.herds[w.herds.indexOf(H)], a = G.all[0], len = a.k.length_m * a.size, F = { x: a.x + Math.sin(a.hd) * (len * 0.36 + from), z: a.z + Math.cos(a.hd) * (len * 0.36 + from) }, out = { ...F }, T = new Map(G.all.map(q => [q, { hiss: 0, last: -1e9, mode: "" }]));
                    const nd = q => Math.hypot(q.x - F.x, q.z - F.z) - q.k.length_m * q.size * 0.36; let any = -1e9, x0 = null, z0 = 0, gave = 0, n = 0;
                    for (let i = 0; i < 20 * 100; i++) {
                        const t = i * dt; if (pace && nd(a) > 0.9) { const d = Math.hypot(a.x - F.x, a.z - F.z); F.x += (a.x - F.x) / d * pace * dt; F.z += (a.z - F.z) / d * pace * dt; }
                        v.foot = { x: F.x, z: F.z }; v.step(dt, null);
                        for (const q of G.all) {
                            const Q = T.get(q), who = `${I.key} dragon, one ${how}:`;
                            if (q.mode === "rush") {
                                if (Q.mode !== "rush") { n++; if (Q.hiss < 1.5) bad.push(`${who} rushed after ${Q.hiss.toFixed(1)} s of hissing`); if (t - any < 60) bad.push(`${who} rushed again after ${(t - any).toFixed(0)} s`); any = t; if (!pace) bad.push(`${who} rushed at someone standing still`); if (Math.min(Math.hypot(q.x - out.x, q.z - out.z), Math.hypot(F.x - out.x, F.z - out.z)) < 15) bad.push(`${who} rushed by the aircraft`); }
                                closest = Math.min(closest, nd(q));
                            } else if (Q.mode === "rush") { closest = Math.min(closest, nd(q)); if (q === a) { x0 = a.x; z0 = a.z; } }
                            if (q.mode === "yield") yields++; if (q === a && x0 !== null) gave = Math.max(gave, Math.hypot(a.x - x0, a.z - z0));
                            Q.hiss = q.clip.name === "call" && q.frame > q.clip.frames * 0.24 ? Q.hiss + dt : 0; Q.mode = q.mode;
                            const p = Q.p; if (p && p.c === q.clip && p.f >= 1) { steps++; if (Math.abs(Math.hypot(q.x - p.x, q.z - p.z) / dt - q.clip.speed_mps * q.size * Math.abs(q.rate)) > 0.04) slid++; } Q.p = { x: q.x, z: q.z, c: q.clip, f: q.fade };
                        }
                    }
                    rushes += n; if (how === "walks" && (!n || gave < 1)) bad.push(`${I.key} dragon, one walks: ${n} rushes, gave ${gave.toFixed(1)} m`); visits.push(`${I.key} ${how} ${n}${n ? `, gave ${gave.toFixed(1)} m` : ""}`);
                }
                w.foot = null; if (!dragon) { fled += gone.size; home += H.all.filter(a => ["rest", "go"].includes(a.mode) && Math.hypot(a.x - a.home.x, a.z - a.home.z) < 6).length; } else for (const [i, a] of H.all.entries()) if (Math.hypot(a.x - start[i][0], a.z - start[i][1]) > 45) bad.push(`${I.key} a dragon left`);
                // the worst it can cost: three whole ones, the rest and what they lie on one step down
                const c = art.creatures.find(q => q.id === H.id), P = w.perches.filter(p => Math.hypot(p.x - H.x, p.z - H.z) < 30), T = K.TIERS.high, n = H.all.length, tris = Math.min(n, T.skinned) * c.lods[0].triangles + Math.max(0, n - T.skinned) * c.lods[1].triangles + P.reduce((s, p) => s + p.k.lods[0].triangles, 0);
                cost.push(`${I.key} ${H.id} ${tris}`); if (tris > K.LIZARD.budget.triangles) bad.push(`${I.key} ${H.id}: ${tris} triangles`);
            }
        }
        check("the big lizards: iguanas slip into the water and come home, dragons stay, hiss and stop short, and no foot slides", !bad.length && slid < steps * 0.002 && !spun && fled > iguanas * 0.6 && home > iguanas * 0.9 && hisses >= dragons * 2 && rushes >= dragons && yields > 0 && closest >= 1.9 && !alike,
            `${groups} groups; ${fled} of ${iguanas} iguanas made off, ${home} are back; ${hisses} hisses from ${dragons} places of dragons, ${rushes} rushes, never nearer than ${closest.toFixed(2)} m in one (${visits.join("; ")}); ${slid} of ${steps} steps slid${bad.length ? "; " + bad.slice(0, 5).join(", ") : ""}`);
        // the dragons are few and what one comes to see: a lighter tier's share thins the iguanas, never a pair of dragons
        for (const I of [...near, ...far]) for (const share of [0.7, 0.55]) {
            const w = makeHerds(I.D, I.C, art, { seed: I.D.seed + 77, share });
            I.D.herds.forEach((q, i) => { if (q.n <= 2 && w.herds[i].all.length !== q.n) few.push(`${I.key} ${q.species}: ${w.herds[i].all.length} of ${q.n} at ${share}`); });
            for (const a of w.agents) { const water = I.C.water(a.x, a.z); if (w.surface(a.x, a.z) < (water === null ? 0 : water) + 0.2) few.push(`${I.key} ${a.id} lies in the water at ${share}`); }
        }
        check("no tier's share thins a pair of dragons", !few.length, few.slice(0, 4).join(", ") || "whole at 0.7 and at 0.55 (Balanced)");
        // the heaps and logs of the authored islands touch the ground as it is drawn there (triangles of 5.5 m, cut along the shorter
        // diagonal): on a ledge's edge the exact ground under a heap's middle says nothing of the drop beside it
        const hang = []; for (const I of far) {
            const s = 5.5, node = (i, j) => I.C.ground(i * s, j * s), drawn = (x, z) => { let u = x / s, v = z / s; const i = Math.floor(u), j = Math.floor(v); u -= i; v -= j; const a = node(i, j), b = node(i + 1, j), c = node(i, j + 1), d = node(i + 1, j + 1); return Math.abs(a - d) < Math.abs(b - c) ? (u >= v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v) : u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
            for (const p of I.D.perches) for (let a = 0; a < 8; a++) { const x = p.at[0] + Math.sin(a * Math.PI / 4) * 2, z = p.at[1] + Math.cos(a * Math.PI / 4) * 2, gap = I.C.ground(p.at[0], p.at[1]) - drawn(x, z); if (gap > 1.2) hang.push(`${I.key} ${p.id} ${p.at}: ${gap.toFixed(1)} m of air`); }
        }
        check("no heap of rocks or log hangs over an authored island's drawn ground", !hang.length, hang.slice(0, 4).join(", ") || "all of them lie on it");
        const lost = [], { trodden } = await import(url.pathToFileURL(path.join(ROOT, "src/world/epicgen.js")).href); for (const I of far) {
            const w = makeHerds(I.D, I.C, art, { seed: I.D.seed + 77 }); for (let i = 0; i < 2400; i++) { w.step(0.5, null); if (i % 60 === 0) for (const a of w.agents) if (a.id === "dragon") { const t = trodden(I.C, a.x, a.z); if (t < 0.5) lost.push(`${I.key} ${a.x.toFixed(0)}, ${a.z.toFixed(0)}: ${t.toFixed(2)}`); } }
        }
        check("the authored islands' dragons lie on trodden ground, not hidden in the grass", !lost.length, lost.slice(0, 4).join(", ") || "through twenty minutes");
        check("a group of lizards costs no more than its budget", !cost.some(c => +c.split(" ").pop() > K.LIZARD.budget.triangles), `${K.LIZARD.budget.triangles} triangles allowed: ${cost.join(", ")}`);
    }
    // what an authored island's ground is made of (world/land.js), one answer for the picture, the plants, the wheels and the animals
    {
        const mod = f => import(url.pathToFileURL(path.join(ROOT, f)).href), E = await mod("src/world/epic.js"), { makeLand, landKind, LN, BLOCK } = await mod("src/world/land.js"), G = await mod("src/world/epicgen.js"), { gnoise } = await mod("src/world/dmath.js"), names = Object.keys((await mod("src/data/scenery.js")).PLANTS), low = (await mod("src/data/biomes.js")).KINDS, B = E.epicIsle("blank"), C = B.C, o = {};
        const other = makeLand(B.D, C.ground), a = C.land.rows(448, 512), b = new Uint8Array(a.length); for (const j of [480, 448]) b.set(other.rows(j, j + BLOCK), (j - 448) * LN * 4);
        const got = makeLand(B.D, () => { throw new Error("asked for a height"); }), all = new Uint8Array(LN * LN * 4); all.set(a, 448 * LN * 4); got.take(all); let off = 0; for (let k = 0; k < 400; k++) { const x = (gnoise(k * 1.7, 0.3, 5)) * 5000, z = ((450 + k % 60) + 0.5) * C.land.step - B.D.R, p = C.land.at(x, z, {}), q = got.at(x, z, {}); if (JSON.stringify(p) !== JSON.stringify(q)) off++; }
        check("the land map is the same in whatever order it is asked for, and handed over whole", Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0 && !off, `${a.length} bytes, ${off} of 400 places differ`);
        const n = { rock: 0, scree: 0, earth: 0, wood: 0, grass: 0 }; let land = 0, sheer = 0, bare = 0, flat = 0, soft = 0;
        for (let x = -5000; x < 5000; x += 83) for (let z = -5000; z < 5000; z += 83) {
            const h = C.ground(x, z); if (h < 6) continue; const gx = (C.ground(x + 12, z) - C.ground(x - 12, z)) / 24, gz = (C.ground(x, z + 12) - C.ground(x, z - 12)) / 24, g = Math.hypot(gx, gz);
            land++; n[landKind(C.land.at(x, z, o), E.woodsAt(C, x, z, h, 1 / Math.hypot(1, g)))]++; if (g > 3) { sheer++; if (o.rock > 0.5) bare++; } if (g < 0.1) { flat++; if (o.rock < 0.5) soft++; }
        }
        const share = k => n[k] / land; check("the Blank has rock, scree, grass and forest, walls of rock and soft flats", share("rock") > 0.33 && share("rock") < 0.44 && share("grass") > 0.2 && share("wood") > 0.2 && share("scree") > 0.03 && bare / sheer > 0.97 && soft / flat > 0.97,
            Object.keys(n).map(k => `${k} ${(share(k) * 100).toFixed(1)}%`).join(", ") + `; walls ${(bare / sheer * 100).toFixed(0)}% rock, flats ${(soft / flat * 100).toFixed(0)}% soft`);
        // a cliff may be steep, but the ground is never broken: nowhere on the island a step of over 2 m within 2 cm, which one would fall through on foot
        {
            const R = B.D.R, bad = []; let steep = 0;
            for (const f of [(u, v) => C.ground(u, v), (u, v) => C.ground(v, u)]) for (let v = -R + 7; v < R; v += 40) for (let u = -R + 4, h0 = f(-R, v); u <= R; u += 4) {
                const h1 = f(u, v), was = h0; h0 = h1; if (Math.abs(h1 - was) < 5) continue; steep++;
                let a = u - 4, b = u, ha = was, hb = h1; while (b - a > 0.02) { const m = (a + b) / 2, h = f(m, v); if (Math.abs(h - ha) > Math.abs(hb - h)) { b = m; hb = h; } else { a = m; ha = h; } }
                if (Math.abs(hb - ha) > 2) bad.push(`${Math.abs(hb - ha).toFixed(1)} m at ${Math.round(a)}, ${v}`);
            }
            check("the Blank's ground is nowhere broken", !bad.length && steep > 1000, bad.slice(0, 5).join("; ") || `${steep} steep places looked at closely, no step of over 2 m`);
        }
        // no tree on bare rock, no fallen stone on a strip, a path or where the herds stand
        let trees = 0, onRock = 0, stones = 0; const bad = [], STONE = new Set(["boulder_granite_a", "boulder_granite_b"]);
        for (const [x, z] of [[-2112, 704], [704, -1408], [2112, 0], [2816, -2816], [704, 2112], [-704, -2816]]) {
            const w = G.buildWoods("blank", x, z, 704, true); for (let i = 0; i < w.n; i++) if (/^(tree|palm)/.test(names[w.kind[i]])) { trees++; if (C.land.at(w.x[i], w.z[i], o).rock > 0.6) onRock++; }
            const u = w.under; if (u) for (let i = 0; i < u.kind.length; i++) if (STONE.has(low[u.kind[i]].model)) { stones++; for (const [k, p] of Object.entries(B.D.haunts)) if (Math.hypot(u.x[i] - p.at[0], u.z[i] - p.at[1]) < p.r) bad.push(k); if (E.onStrip(C, u.x[i], u.z[i])) bad.push("strip"); }
        }
        check("trees keep off the rock, and fallen stones off the strips and the herds' places", trees > 500 && onRock === 0 && stones > 100 && !bad.length, `${trees} trees, ${onRock} on rock; ${stones} boulders, ${[...new Set(bad)].join(", ") || "none in the way"}`);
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
    // the high meadow on The Blank's tilted block, by the game's own physics: uphill on to it, stopped, and away again downhill, on
    // three lines beside each other in the two lightest wheeled aircraft
    {
        const r = await page.evaluate(async()=>{const s=__sky,st=s.st,{islandOf}=await import("/src/world/islands.js"),{rideHeight}=await import("/src/flight/physics.js"),{refreshLand}=await import("/src/world/airfield.js"),E=s.epic.epicIsle("blank"),keep=s.save.at,kp=s.save.plane,ku={...s.save.up},out=[];
            for(const k in s.save.up)s.save.up[k]=0;   // (the aircraft as bought, whatever the checks before left fitted)
            const B=158*Math.PI/180,dn=[Math.sin(B),-Math.cos(B)],V=st.pos.constructor;const clampN=(v,a)=>Math.max(-a,Math.min(a,v));
            for(const plane of ["bush","runner"])for(const q0 of [-15,0,15]){s.freeCam=null;s.save.plane=plane;s.spec();s.save.assist=true;s.save.at="epic.blank.strip.bar";refreshLand();s.respawn();s.setWeather("calm");s.setWind(0);for(const k in s.keys)delete s.keys[k];s.stick.x=s.stick.y=0;s.state="fly";
            const wx=(a,q)=>E.X-1330+dn[0]*a-dn[1]*q,wz=(a,q)=>E.Z+40+dn[1]*a+dn[0]*q,g=(x,z)=>s.landH(islandOf("epic.blank.strip.bar"),x,z);
            const along=()=>(st.pos.x-E.X+1330)*dn[0]+(st.pos.z-E.Z-40)*dn[1],across=()=>-(st.pos.x-E.X+1330)*dn[1]+(st.pos.z-E.Z-40)*dn[0];
            const f=new V(),r=new V();const face=(d,pitch)=>{const e=new V(wx(along()+d*10,q0),0,wz(along()+d*10,q0)),p=new V(st.pos.x,0,st.pos.z);e.y=pitch*10;st.q.setFromRotationMatrix(new s.camera.matrix.constructor().lookAt(p,e,new V(0,1,0)));};
            st.pos.set(wx(620,q0),g(wx(430,q0),wz(430,q0))+8,wz(620,q0));face(-1,0.02);st.vel.set(-dn[0]*27,0,-dn[1]*27);st.w.set(0,0,0);st.airT=10;st.wheels=0;st.parked=false;st.flaps=2;st.flapPos=2;st.thr=st.rpm=0.5;st.fuel=40;
            let td=null,why="",cut=false;const dt=1/60;
            for(let t=0;t<60&&s.state==="fly";t+=dt){const a=along(),agl=st.pos.y-g(st.pos.x,st.pos.z)-rideHeight(),sp=st.vel.length();f.set(0,0,-1).applyQuaternion(st.q);r.set(1,0,0).applyQuaternion(st.q);
            const vt=plane==="bush"?23:26,vq=(across()-q0),rate=st.vel.x*-dn[1]+st.vel.z*dn[0];
            if(st.wheels<1&&!td){const h1=g(st.pos.x+st.vel.x,st.pos.z+st.vel.z),grade=(h1-g(st.pos.x,st.pos.z));const wantV=a>470?clampN((g(wx(430,q0),wz(430,q0))+7-(st.pos.y-rideHeight()))*0.6,1.2):Math.max(0,grade)-clampN(agl*0.35,2.6)-0.35;if(a<450&&agl<2.5)cut=true;
            s.stick.y=clampN((agl<8?0.22:0.12)*(wantV-st.vel.y)-1.2*st.w.x+0.1,1);st.thr=cut?0.05:clampN(0.42+0.12*(vt-sp)+0.03*(wantV-st.vel.y),1);if(st.thr<0)st.thr=0;}
            else{if(!td)td={a:a,sink:0,v:sp};st.thr=0;s.stick.y=0.15;braking(true);}
            s.stick.x=clampN((st.wheels?0:0.05*vq+0.12*rate)-3*Math.asin(clampN(-r.y,1))+0.8*st.w.z,1);
            s.tick(dt);if(td&&st.vel.length()<0.3){break;}}
            const stop={a:along(),state:s.state,v:st.vel.length()};why=s.state!=="fly"?document.querySelector("#crashWhy").textContent:"";
            let off=null,low=99;const drift0=st.pos.clone();
            if(s.state==="fly"){for(let i=0;i<300;i++)s.tick(dt);const creep=st.pos.distanceTo(drift0);braking(false);
            for(const k in s.keys)delete s.keys[k];const y=st.pos.y;face(1,-0.17);st.vel.set(0,0,0);st.w.set(0,0,0);st.thr=1;const a0=along();for(let t=0;t<30&&s.state==="fly";t+=dt){const sp=st.vel.length();s.stick.y=sp>24?0.35:0.1;r.set(1,0,0).applyQuaternion(st.q);{const o=across()-q0,vo=st.vel.x*-dn[1]+st.vel.z*dn[0];s.stick.x=clampN(st.wheels?-0.08*o-0.35*vo:-3*Math.asin(clampN(-r.y,1))+0.8*st.w.z,1);}s.tick(dt);const agl=st.pos.y-g(st.pos.x,st.pos.z);if(!off&&st.wheels===0&&agl>rideHeight()+2)off={run:+(along()-a0).toFixed(0),v:+sp.toFixed(1)};if(off)low=Math.min(low,agl);if(along()>1200)break;}
            off=Object.assign(off||{},{creep:+creep.toFixed(2),end:s.state+(s.state==="fly"?"":" "+(document.querySelector("#crashWhy")||{}).textContent+" at "+along().toFixed(0)+"/"+across().toFixed(0)),low:+low.toFixed(1)});}
            out.push({plane,q0,touch:td&&{a:+td.a.toFixed(0),v:+td.v.toFixed(1)},roll:td&&+(td.a-stop.a).toFixed(0),stop:stop.state,why,off});braking(false);}
            s.save.at=keep;s.save.plane=kp;Object.assign(s.save.up,ku);s.spec();refreshLand();s.respawn();return out;});
        const good = q => q.touch && q.stop === "fly" && q.roll < 90 && q.off.creep < 1.5 && q.off.end === "fly" && q.off.run < 200;
        check("the Blank's high meadow can be landed on and left again", r.length === 6 && r.every(good), r.map(q => `${q.plane} ${q.touch ? `${q.roll} m to a stop` : "never down"}${q.off && q.off.run ? `, off in ${q.off.run} m` : `, ${q.why || (q.off && q.off.end)}`}`).join("; "));
    }
    await seaLifeTest(check);
    await namesTest(check);
    await reefTest(check);
    await flyfishTest(check);
    // the great animals (life/herds.js), an hour of them in Node: none of it needs a page. Feet never slide, nobody drowns or climbs a wall,
    // the hunter's prey runs, a low aircraft scares the nervous ones and a slow one is joined by a pterosaur
    {
        const mod = f => import(url.pathToFileURL(path.join(ROOT, f)).href), E = await mod("src/world/epic.js"), { makeHerds } = await mod("src/life/herds.js"), FI = await mod("src/finds.js"), D = await mod("src/discovery.js");
        const art = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/creatures/creatures.json"), "utf8")), B = E.epicIsle("blank"), dt = 1 / 20, bad = {}, miss = k => { bad[k] = (bad[k] || 0) + 1; };
        const W = makeHerds(B.D, B.C, art, { seed: 5 }), was = new Map(), start = JSON.stringify(W.agents.slice(0, 40).map(a => [a.x, a.z])), moved = new Set(); let walked = 0, slid = 0, calls = 0;
        for (let i = 0; i < 20 * 900; i++) {
            for (const e of W.step(dt, null)) if (e.kind === "call") calls++;
            for (const a of W.agents) {
                if (!Number.isFinite(a.x + a.y + a.z + a.hd + a.frame + a.pitch + a.roll)) miss("a number lost");
                if (a.herd.state === "air" || a.herd.state === "water") { if (a.herd.state === "air" && a.y < B.C.ground(a.x, a.z) + 5) miss("a wing in the ground"); continue; }
                const p = was.get(a), v = p ? Math.hypot(a.x - p.x, a.z - p.z) / dt : 0, want = a.clip.speed_mps * a.rate * a.size;
                // (settled in one clip, before and now)
                if (p && p.c === a.clip && p.r === a.rate && a.fade >= 1 && p.f >= 1) { walked++; if (Math.abs(v - want) > 0.05 + 0.03 * want) slid++; }
                if (i % 200 === 0) { const w = B.C.water(a.x, a.z); if (w !== null && w - B.C.ground(a.x, a.z) > 2.8) miss("one out of its depth"); if (Math.hypot(a.foot.gx, a.foot.gz) > 1) miss("one on a wall"); if (a.mother && Math.hypot(a.x - a.mother.x, a.z - a.mother.z) > 60) miss("a young one lost"); }
                if (v > 0.3) moved.add(a); was.set(a, { x: a.x, z: a.z, c: a.clip, r: a.rate, f: a.fade });
            }
        }
        check("the great animals keep their feet: no sliding, drowning or climbing in a quarter of an hour", !Object.keys(bad).length && slid < walked * 0.002 && calls > 10 && moved.size > W.agents.length * 0.6, `${W.agents.length} animals, ${slid} of ${walked} steps slid, ${calls} calls, ${moved.size} went somewhere${Object.keys(bad).length ? "; " + JSON.stringify(bad) : ""}`);
        const again = makeHerds(B.D, B.C, art, { seed: 5 }), few = makeHerds(B.D, B.C, art, { seed: 5, share: 0.55 });
        const run = (o, secs, at) => { const w = makeHerds(B.D, B.C, art, { seed: 5 }), ev = []; for (let i = 0; i < secs * 20; i++) for (const e of w.step(dt, at(i / 20))) ev.push(e.kind + ":" + (e.herd ? e.herd.id : e.a.id)); return { w, ev }; };
        const craft = (x, y, z, vx, vz, parked = false) => ({ x, y, z, vx, vy: 0, vz, speed: Math.hypot(vx, vz), power: parked ? 0 : 0.7, bank: 0, parked });
        const q = again.herds.find(h => h.id === "duckbill"), low = run(0, 25, t => craft(q.x - 600 + 45 * t, 90, q.z, 45, 0)), high = run(0, 25, t => craft(q.x - 600 + 45 * t, 700, q.z, 45, 0)), wing = run(0, 45, t => craft(2900 - 36 * t, 330, -1350, -36, 0)), stop = run(0, 150, () => craft(2672, 48, 196, 0, 0, true));
        const beside = Math.max(...wing.w.agents.map(a => a.formed || 0)), seenW = wing.w.seen(craft(2900 - 36 * 45, 330, -1350, -36, 0)), look = Math.min(...stop.w.agents.filter(a => a.id === "runner").map(a => Math.hypot(a.x - 2672, a.z - 196)));
        check("the herds mind an aircraft: a low pass scatters them, a slow one is joined, a parked one is visited", JSON.stringify(again.agents.slice(0, 40).map(a => [a.x, a.z])) === start && few.agents.length < again.agents.length * 0.75 && low.ev.includes("stampede:duckbill") && !high.ev.some(e => /^stampede/.test(e)) && beside > 5 && seenW.has("skysail") && look < 45,
            `the same start each time, ${few.agents.length} on Balanced for ${again.agents.length}; at 100 ft ${[...new Set(low.ev.filter(e => /^stampede/.test(e)))].join()}, at 2,300 ft none; a pterosaur ${beside.toFixed(0)} s off the wing; the curious ones came within ${look.toFixed(0)} m`);
        // where they stand: on every island with herds, whatever the seed and the tier's share, none starts in water over its
        // ankles or on top of another (a haunt's middle may be in a lake), and ten minutes on none has waded in, hardly two
        // are too close, and the herds have set off for other haunts
        {
            const out = []; let deep = 0, shut = 0, wet = 0, press = 0, all = 0, left = 0, far = 0;
            const depth = (I, a) => { const w = I.C.water(a.x, a.z); return w === null ? 0 : w - I.C.ground(a.x, a.z); };
            // (but the water's own: a kind that says how deep it wades, data/creatures.js, may stand that deep)
            const { SPECIES } = await import(url.pathToFileURL(path.join(ROOT, "src/data/creatures.js")).href);
            const onLand = w => w.agents.filter(a => a.herd.state !== "air" && a.herd.state !== "water"), pairs = (A, k) => { let n = 0; A.forEach((a, i) => { for (let j = 0; j < i; j++) { const b = A[j]; if (a.herd === b.herd && a.mother !== b && b.mother !== a && Math.hypot(a.x - b.x, a.z - b.z) < k * (a.k.length_m + b.k.length_m)) n++; } }); return n; };
            for (const I of E.epicIsles.filter(i => (i.D.herds || []).length)) for (const share of [1, 0.55]) for (const seed of [I.D.seed + 77, 1, 2, 3, 4]) {
                const w = makeHerds(I.D, I.C, art, { share, seed }), A = onLand(w); all += A.length;
                for (const a of A) { const d = depth(I, a); if (d > (SPECIES[a.id].wade ?? 0.7)) { deep++; if (out.length < 4) out.push(`${I.key} ${a.id} ${d.toFixed(1)} m`); } if (Math.hypot(a.x - a.herd.here.x, a.z - a.herd.here.z) > a.herd.here.r * 2 + 220) far++; }
                shut += pairs(A, 0.2) + A.filter(a => a.mother && Math.hypot(a.x - a.mother.x, a.z - a.mother.z) < 0.2 * (a.k.length_m + a.mother.k.length_m)).length;
                if (seed > 1) continue;
                const at0 = w.herds.map(h => [h.x, h.z]); for (let i = 0; i < 20 * 600; i++) w.step(dt, null, { x: 0, y: 0, z: 0 });
                wet += A.filter(a => depth(I, a) > 2.8).length; press += pairs(A, 0.18); left += w.herds.filter((h, i) => Math.hypot(h.x - at0[i][0], h.z - at0[i][1]) > 250 && !h.stay && h.id !== "hunter" && h.state !== "air" && h.state !== "water").length;
            }
            // the plains: thickets and lone trees, none in the water, on a trail or over a herd's head, and the forest's own trees where they were
            {
                const G = await import(url.pathToFileURL(path.join(ROOT, "src/world/epicgen.js")).href), P = B.D.woods.plains, keep = B.D.woods, bad = []; let added = 0, tall = 0;
                for (const [x0, z0] of [[1056, -1056], [2112, 0], [0, 2112]]) {
                    const now = G.buildWoods("blank", x0, z0, 1056, false); B.D.woods = Object.assign({}, keep, { plains: [] }); const was = G.buildWoods("blank", x0, z0, 1056, false); B.D.woods = keep;
                    const at = new Set(Array.from(was.x, (x, i) => x + "," + was.z[i])), now_ = new Set(Array.from(now.x, (x, i) => x + "," + now.z[i]));
                    if ([...at].some(k => !now_.has(k))) bad.push("a tree of the forest has gone");
                    for (let i = 0; i < now.n; i++) if (!at.has(now.x[i] + "," + now.z[i])) {
                        added++; const x = now.x[i], z = now.z[i]; if (now.s[i] > 0.7) tall++;
                        if (!P.some(p => Math.hypot(x - p[0], z - p[1]) <= p[2] + 0.1)) bad.push("one outside the plains");
                        const w = B.C.water(x, z); if (w !== null && B.C.ground(x, z) < w) bad.push("one in the water"); if (G.trodden(B.C, x, z) > 0.06) bad.push("one on a trail");
                        if (now.s[i] > 0.7 && Object.values(B.D.haunts).some(h => Math.hypot(x - h.at[0], z - h.at[1]) < h.r - 0.1)) bad.push("a tall one where a herd stands");
                    }
                }
                check("the plains have thickets and lone trees, off the trails and out of the herds' way", !bad.length && added > 150 && tall > 40, `${added} plants added on three square kilometres, ${tall} of them tall; ${[...new Set(bad)].join(", ") || "nothing wrong"}`);
            }
            check("no great animal is put in deep water or on top of another, on any island", !deep && !shut && !far && !wet && press < all * 0.01 && left >= 5, `${all} placed: ${deep} in deep water, ${shut} too close, ${far} far from their haunt${out.length ? " (" + out.join(", ") + ")" : ""}; ten minutes on ${wet} out of their depth, ${press} pairs brushing past, ${left} herds well on their way`);
        }
        // a head comes up and turns to the aircraft, no further than the neck goes, and back when it has gone
        {
            const w = makeHerds(B.D, B.C, art, { seed: 5 }), h = w.herds.find(o => o.id === "sauropod"), N = h.all.filter(a => !a.mother), p = craft(h.x + 180, 90, h.z + 120, 0, 0.1), wrap = v => Math.atan2(Math.sin(v), Math.cos(v)); let most = 0, quick = 0;
            for (const a of h.all) { a.startle = 0; a.watch = 14; }
            for (let i = 0; i < 20 * 10; i++) { const g = h.all.map(a => a.gaze); w.step(dt, p); h.all.forEach((a, j) => { most = Math.max(most, Math.abs(a.gaze) / a.k.ways.neck[0]); quick = Math.max(quick, Math.abs(a.gaze - g[j]) / dt / a.k.ways.neck[1]); }); }
            const L = N.filter(a => a.clip.name === "look"), on = L.filter(a => { const b = wrap(Math.atan2(p.x - a.x, p.z - a.z) - a.hd); return Math.abs(b) > 2.5 || Math.abs(a.gaze - Math.max(-a.k.ways.neck[0], Math.min(a.k.ways.neck[0], b))) < 0.12; }).length, turned = L.filter(a => Math.abs(a.gaze) > 0.2).length;
            for (let i = 0; i < 20 * 40; i++) w.step(dt, null);
            check("animals that look up turn their heads towards the aircraft, and back", L.length > 3 && on === L.length && turned > 0 && most <= 1.001 && quick <= 1.001 && h.all.every(a => Math.abs(a.gaze) < 0.02), `${on} of ${L.length} that looked were turned to it, ${turned} well round; at most ${(most * 100).toFixed(0)}% of the neck's reach and ${(quick * 100).toFixed(0)}% of its speed; all straight again`);
        }
        // its finds: seen or flown to; and the clues: Veilcrown's last secret points to the Stone Choir, which is there for all to see but
        // is talked of nowhere before; the Stone Choir's to The Blank, which nobody sights until then
        const V = E.epicIsle("veilcrown"), K = E.epicIsle("choir"), s = { places: {}, leads: [], visited: ["home.strip.00", "home.strip.01"], finds: [], coins: 0, at: "home.strip.01" };
        D.visit(s, "home.strip.01"); const before = s.leads.some(l => l.id === "epic.blank" || l.id === "epic.choir"), live = D.newSurvey(), past = D.survey(s, live, { x: B.X + 5000, y: 300, z: B.Z }, { visKm: 20 }, 9).some(f => /blank/.test(f.id));
        for (const f of V.D.finds) FI.record(s, V, f); const first = D.followClue(s, "veilcrown").join(), sees = D.survey({ places: {}, leads: [], visited: [], finds: [] }, D.newSurvey(), { x: K.X + 12000, y: 300, z: K.Z }, { visKm: 20 }, 0.5).map(f => f.id).join();
        for (const f of K.D.finds) FI.record(s, K, f); const led = D.followClue(s, "choir").join(), twice = D.followClue(s, "choir").length, after = D.survey(s, live, { x: B.X + 5000, y: 300, z: B.Z }, { visKm: 20 }, 0.5).map(f => f.id).join();
        const here = { x: B.X + 1400, y: 120, z: B.Z - 200 }, saw = FI.look(s, here, here, { seen: new Set(["sauropod"]) }).map(r => r.f.id).join(), none = FI.look(s, here, here, { seen: null }).length;
        // someone who lands there unled has found it
        const u = { places: {}, leads: [], visited: ["home.strip.00", "home.strip.01"], finds: [], coins: 0 }; D.visit(u, "epic.blank.strip.bar");
        // a save from before the Stone Choir: Veilcrown done and The Blank led to: The Blank stays known, and word of the Choir comes
        // with the next landing
        const w = { places: {}, leads: [{ id: "epic.blank", from: null }], visited: ["home.strip.00", "home.strip.01"], finds: V.D.finds.map(f => FI.findId(V, f)), coins: 0, at: "home.strip.01" }; D.visit(w, "home.strip.02");
        const kept = D.clued(w, E.epicPlaces().find(p => p.id === "epic.blank")) && w.leads.some(l => l.id === "epic.choir");
        check("Veilcrown's last secret points to the Stone Choir, and the Stone Choir's to The Blank, which is on no chart before", first === "epic.choir" && /epic\.choir/.test(sees) && kept && !before && !past && led === "epic.blank" && twice === 0 && after === "epic.blank" && saw === "longnecks" && none === 0 && D.level(u, "epic.blank") === D.VISITED, `rumoured ${before}, The Blank seen in passing ${past}; the first clue leads to ${first}, the second to ${led}; an older save keeps its way ${kept}; then sighted: ${after}; a longneck seen: ${saw}; landed on unled: visited`);
    }
    // in the game: sighted from far off for its height, charted, landed on; the hidden strip a find; one way in and out; the
    // rock and the lake are solid
    const ep = await page.evaluate(async () => {
        const s = __sky, sv = s.save, D = s.discovery, V = s.epic, isle = V.epicIsle("veilcrown"), out = {}, st = s.st, V3 = st.pos.constructor;
        const keep = JSON.parse(JSON.stringify({ places: sv.places, leads: sv.leads, visited: sv.visited, at: sv.at, job: sv.job, tracks: sv.tracks, dest: sv.dest, coins: sv.coins, trips: sv.trips, finds: sv.finds }));
        Object.assign(sv, { places: { "home.island.00": 3 }, leads: [], visited: ["home.strip.00"], at: "home.strip.00", job: null, dest: null, finds: [] });
        const live = D.newSurvey(), look = (x, y, z, dt = 0.5) => D.survey(sv, live, { x: isle.X + x, y, z: isle.Z + z }, { visKm: 17 }, dt).filter(f => /^epic/.test(f.id)).map(f => f.id + ":" + f.lv).join();
        out.home = look(-17500, 60, 5500); out.climb = look(-17000, 320, 5300); out.low = look(-5100, 200, 500, 6); out.inside = look(1475, 700, -498, 6);
        // word of it: none from Home Key alone, some from the next strip
        const t = { places: {}, leads: [], visited: [] }; D.visit(t, "home.strip.00"); out.rumour0 = t.leads.some(l => l.id === "epic.veilcrown"); D.visit(t, "home.strip.01"); out.rumour1 = t.leads.some(l => l.id === "epic.veilcrown");
        // landings
        const land = pl => { sv.at = pl.rw.id; s.refreshLand(); s.respawn(); const c = sv.coins; s.arrive(pl.rw.id); const a = s.arrival; return { state: s.state, paid: sv.coins - c, lines: a.lines.map(l => l[0]), wheels: Math.abs(st.pos.y - s.groundAt(st.pos.x, st.pos.z)) < 2 }; };
        const [main, mere, ledge] = isle.places;
        out.main = land(main); out.mere = land(mere); out.ledge = land(ledge); out.ledge2 = land(ledge); out.finds = sv.finds.slice(); out.reach = s.reach ? s.reach() : null;
        const B = await import("/src/world/beacons.js");
        out.sense = [270, 90].map(d => { const w = { from: d * Math.PI / 180, spd: 6 }, tt = Object.assign(Object.create(mere), { wind: w }); return [B.landingSense(tt, 0, 0), B.takeoffSense(mere.rw, main, w)].join(); }).join("|");
        out.diff = s.delivery.difficulty(mere).level;
        // the rock and the water: into the arch, through its opening, into the lake
        const { gameTick } = await import("/src/tick.js"), fly = (x, y, z, hd, secs, v = 45) => { sv.at = main.rw.id; s.refreshLand(); s.respawn(); s.state = "fly"; const a = -hd * Math.PI / 180; st.pos.set(isle.X + x, y, isle.Z + z); st.q.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)); st.vel.set(-Math.sin(a) * v, 0, -Math.cos(a) * v); st.w.set(0, 0, 0); st.parked = false; st.wheels = 0; st.airT = 5; st.thr = st.rpm = 0.7; let n = 0; for (; n < secs * 60 && s.state === "fly"; n++) gameTick(1 / 60); return s.state + (s.state === "crashed" ? ":" + document.getElementById("crashWhy").textContent : ""); };
        const eye = isle.D.finds.find(f => f.id === "eyelet"), nx = Math.sin(eye.hdg * Math.PI / 180), nz = -Math.cos(eye.hdg * Math.PI / 180);
        sv.finds = [];
        out.through = fly(eye.at[0] - nx * 90, 55, eye.at[1] - nz * 90, eye.hdg, 4) + " " + sv.finds.join();
        out.leg = fly(eye.at[0] - nx * 90, 104, eye.at[1] - nz * 90, eye.hdg, 4);
        // (too slow for the water to carry her: at speed she skims it, data/shallows.js ski)
        out.lake = fly(250, 291.5, 60, 0, 5, 20);
        // on floats the same lake is a place to land: let down onto it at 1 m/s, then left to settle
        const up0 = JSON.stringify(sv.up); sv.up.floats = 1; s.spec();
        out.floats = fly(250, 293.2, 200, 0, 0.01); st.vel.set(0, -1, -26); st.thr = st.rpm = 0;
        for (let n = 0; n < 1500 && s.state === "fly"; n++) gameTick(1 / 60);
        out.floats = { state: s.state, why: document.getElementById("crashWhy").textContent, afloat: st.afloat, y: +(st.pos.y - 290).toFixed(2), v: +Math.hypot(st.vel.x, st.vel.z).toFixed(1) };
        sv.up = JSON.parse(up0); s.spec();
        s.state = "fly"; Object.assign(sv, keep); s.refreshLand(); s.respawn();
        return out;
    });
    check("Veilcrown is found like any island, only from further off", ep.home === "" && ep.climb === "epic.veilcrown:1" && /epic\.veilcrown:2/.test(ep.low) && /epic\.veilcrown\.mere:[12]/.test(ep.inside) && !ep.rumour0 && ep.rumour1, `at Home Key's strip ${ep.home || "nothing"}, climbing out ${ep.climb}, along its coast ${ep.low}, inside ${ep.inside}; talked of at Home Key ${ep.rumour0}, at Gull Rock ${ep.rumour1}`);
    check("landing on its strips: the first pays, the hidden one is a find", ep.main.state === "hangar" && ep.main.wheels && ep.main.lines.some(l => /First landing on Veilcrown/.test(l)) && ep.mere.lines.some(l => /Mere Strip/.test(l)) && ep.ledge.lines.some(l => /Found: Widow's Ledge/.test(l)) && ep.ledge.paid === 200 && ep.ledge2.paid === 0 && ep.finds.join() === "epic.veilcrown.find.ledge" && ep.sense === "1,-1|1,-1" && ep.diff >= 3,
        `${ep.main.lines.join(", ")} (+${ep.main.paid}); ${ep.mere.lines.join(", ")} (+${ep.mere.paid}); ${ep.ledge.lines.join(", ")} (+${ep.ledge.paid}), again +${ep.ledge2.paid}; Mere Strip one way in any wind (${ep.sense}), difficulty ${ep.diff}`);
    check("arches are solid, their openings aren't, and lakes are water", /^fly .*find\.eyelet/.test(ep.through) && /^crashed:Flew into the rock/.test(ep.leg) && /^crashed:Ditched/.test(ep.lake), `through the Eyelet: ${ep.through}; into its arch: ${ep.leg}; onto the Mere: ${ep.lake}`);
    check("a floatplane can alight on the crater lake", ep.floats.state === "fly" && ep.floats.afloat >= 4 && ep.floats.y > 0.5 && ep.floats.y < 3 && ep.floats.v < 6, JSON.stringify(ep.floats));
    // the haze over something tall, out of the real shader (tallHaze): a wall 5 km off, seen level from three heights, has no
    // step in its haze anywhere up it. (Level with the eye it was once full haze: a bright line across every mountain)
    const hz = await page.evaluate(async () => {
        const T = await import("three"), N = await import("three/tsl"), G = await import("/src/render/graphics.js"), S = await import("/src/render/sky.js"), { tallHaze } = await import("/src/world/epicland.js");
        const w = 4, h = 600, rt = new T.RenderTarget(w, h, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), was = S.fogDensity.value, out = [];
        rt.texture.generateMipmaps = false;
        const m = new T.MeshBasicNodeMaterial({ side: T.DoubleSide }); m.fragmentNode = N.vec4(tallHaze, N.positionWorld.y, 0, 1); m.userData.flat = true;
        const q = new T.Mesh(new T.PlaneGeometry(4000, 6000), m), sc = new T.Scene(), cam = new T.PerspectiveCamera(10, w / h, 1, 20000); q.position.z = -5000; q.frustumCulled = false; sc.add(q);
        const held = window.requestAnimationFrame;
        try {
            S.fogDensity.value = 0.0001;
            for (const y of [160, 450, 1100]) {
                cam.position.set(0, y, 0); cam.updateMatrixWorld();
                G.renderer.setRenderTarget(rt); G.renderer.render(sc, cam); G.renderer.setRenderTarget(null);
                window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 5);
                const a = await G.renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h); window.requestAnimationFrame = held;
                let step = 0, at = 0, near = 1e9, lo = 1, hi = 0;
                for (let j = 0; j < h; j++) { const v = a[j * w * 4], Y = a[j * w * 4 + 1]; near = Math.min(near, Math.abs(Y - y)); lo = Math.min(lo, v); hi = Math.max(hi, v); if (j) { const d = Math.abs(v - a[(j - 1) * w * 4]); if (d > step) { step = d; at = Y; } } }
                out.push({ y, step, at, near, lo, hi });
            }
        } finally { window.requestAnimationFrame = held; S.fogDensity.value = was; rt.dispose(); m.dispose(); q.geometry.dispose(); }
        return out;
    });
    check("the haze has no line level with the eye, from three heights", hz.length === 3 && hz.every(r => r.near < 2 && r.lo > 0.02 && r.hi < 0.4 && r.step < 0.003), hz.map(r => `${r.y} m up: haze ${r.lo.toFixed(3)} to ${r.hi.toFixed(3)}, largest step ${r.step.toFixed(4)} at ${r.at.toFixed(0)} m`).join("; "));
    // a version-11 save (before the finds) keeps everything and starts with none found, and hears of the islands
    const m10 = await page.evaluate(async text => {
        const S = await import("/src/save.js"), old = JSON.parse(text), sv = S.parse(text);
        return { lost: Object.keys(old).filter(k => k !== "version" && k !== "leads" && JSON.stringify(old[k]) !== JSON.stringify(sv[k])), version: sv.version, finds: JSON.stringify(sv.finds), lead: sv.leads.some(l => l.id === "epic.veilcrown"), kept: old.leads.every(l => sv.leads.some(m => m.id === l.id)), problems: S.problems(sv) };
    }, fs.readFileSync(path.join(__dirname, "fixtures", "save-v11.json"), "utf8"));
    check("a version-11 save migrates with all its progress and no finds yet", !m10.lost.length && m10.version === 15 && m10.finds === "[]" && m10.lead && m10.kept && !m10.problems.length, m10.lost.length ? `lost ${m10.lost.join(", ")}` : `every field kept, version ${m10.version}, Veilcrown rumoured`);
    }

    if (section("deliveries")) {
    // ---------- deliveries: a destination, a load, and what it pays (world/delivery.js, data/pay.js, the hub) ----------
    // the pay grows with the distance, the load and the strip's difficulty, and nothing is paid without a load; every
    // strip's difficulty is a level from 1 to 5, the practice strips the easiest
    const dv = await page.evaluate(() => {
        const s = __sky, D = s.delivery, out = {};
        const strip = (x, o = {}) => ({ id: "t", x, z: 0, rw: Object.assign({ x, z: 0, dx: 1, dz: 0, len: 700, surf: "paved", slope: 0, elev: 3 }, o), wind0: { from: 0, spd: 0 } });
        const home = strip(0), pay = (km, crates, o) => D.payFor(home, strip(km * 1000, o), crates).total;
        const rising = a => a.every((v, i) => !i || v > a[i - 1]);
        out.byKm = [1, 2, 4, 8, 16].map(k => pay(k, 2)); out.byLoad = [1, 2, 3, 4, 6].map(n => pay(5, n));
        const harder = [{}, { len: 520 }, { len: 430, surf: "gravel" }, { len: 380, surf: "grass" }, { len: 330, surf: "grass", slope: 0.02 }];
        out.levels = harder.map(o => D.difficulty(strip(5000, o)).level); out.byLevel = harder.map(o => pay(5, 2, o));
        out.empty = pay(5, 0);
        out.rising = rising(out.byKm) && rising(out.byLoad) && rising(out.byLevel) && rising(out.levels);
        const lv = {}, bad = [];
        for (let n = 0; n < 40; n++) for (const k of [n, s.EASY + n]) {
            const is = s.island(k); if (!is.rw) continue;
            const d = D.difficulty(is);
            if (!Number.isInteger(d.level) || d.level < 1 || d.level > 5 || !(d.mult >= 1)) bad.push(`${is.name}: ${d.level}`);
            if (is.easy && d.level > 2) bad.push(`${is.name}: a practice strip at ${d.level}`);
            lv[d.level] = (lv[d.level] || 0) + 1;
        }
        out.lv = lv; out.bad = bad;
        // some pays, for the record: Home Key to Gull Rock and Palmera, Windward to Lantern Key
        const I = n => s.island(n);
        out.samples = [[0, 1, 2], [0, 1, 4], [0, 2, 4], [1, 4, 3], [7, 8, 4], [8, 9, 4]].map(([a, b, n]) => `${I(a).name}→${I(b).name} ${n * 50} kg: ${D.payFor(I(a), I(b), n).total} (level ${D.difficulty(I(b)).level})`);
        return out;
    });
    check("pay grows with distance, load and difficulty", dv.rising && dv.empty === 0,
        `by km ${dv.byKm.join(", ")}; by crates ${dv.byLoad.join(", ")}; strips of level ${dv.levels.join(", ")} pay ${dv.byLevel.join(", ")}; empty ${dv.empty}`);
    check("every strip's landing difficulty is a level from 1 to 5", dv.bad.length === 0 && dv.lv[1] > 0 && (dv.lv[4] || 0) + (dv.lv[5] || 0) > 0,
        dv.bad.join("; ") || `80 strips: ${Object.entries(dv.lv).map(([k, v]) => `${v} at ${k}`).join(", ")}; ${dv.samples.join("; ")}`);

    // the hub: Fly to lists every charted or visited strip (not this one) with distance, dots and pay, nearest first or
    // best pay first, and the places to explore after them; a row picks the destination and loads the suggested load;
    // the Cargo stepper changes the load up to what the aircraft lifts, and the pay with it; the map's Fly here picks the
    // same destination with the same load and pay; a place not charted is flown to for no pay
    const fly = await page.evaluate(() => {
        const s = __sky, sv = s.save, D = s.discovery, $ = id => document.getElementById(id), el = q => $("hangarCard").querySelector(q), all = q => [...$("hangarCard").querySelectorAll(q)], out = {};
        const keep = JSON.parse(JSON.stringify({ places: sv.places, leads: sv.leads, visited: sv.visited, at: sv.at, job: sv.job, dest: sv.dest, coins: sv.coins, trips: sv.trips }));
        Object.assign(sv, { at: "home.strip.00", job: null, dest: null, visited: ["home.strip.00", "home.strip.01"], leads: [{ id: "home.island.03", from: "home.strip.01" }],
            places: { "home.island.00": 3, "home.island.01": 3, "home.island.02": 2, "home.easy.00": 2, "home.easy.01": 2, "home.island.04": 1 } });
        s.respawn(); s.hub.open("home.strip.00", "missions");
        const rows = () => all(".drow[data-go]").map(b => ({ id: b.dataset.go, dots: b.querySelectorAll(".dots i.f").length, pay: b.lastElementChild.textContent, km: parseFloat(b.querySelector(".km").textContent.replace("~", "")) }));
        out.rows = rows(); out.head = (el(".flyhead") || {}).textContent || "";
        el("[data-sort]").click(); out.byPay = rows().filter(r => r.dots).map(r => +r.pay);
        el("[data-sort]").click();
        const paid = out.rows.filter(r => r.dots);
        out.near = paid.every((r, i) => !i || r.km >= paid[i - 1].km); out.payDesc = out.byPay.every((p, i) => !i || p <= out.byPay[i - 1]);
        out.explore = out.rows.filter(r => !r.dots).map(r => r.id + " " + r.pay);
        out.here = out.rows.some(r => r.id === "home.strip.00");
        // pick Palmera from the list: its load goes aboard (the suggested one), the footer heads there
        el('[data-go="home.strip.02"]').click();
        out.list = { dest: sv.dest, job: JSON.parse(JSON.stringify(sv.job)), sel: !!el('.drow.sel[data-go="home.strip.02"]'), foot: $("hfoot").textContent, suggest: s.delivery.suggest() };
        // the cargo stepper: one less, the pay falls; to the top and past it, capped at what the aircraft lifts
        el('[data-tab="cargo"]').click();
        const payText = () => (el(".facts b") || {}).textContent || "";
        out.cargo = { stepper: all(".loadctl .step").length === 2, pay0: payText() };
        el('[data-load]:not([disabled])').click(); out.cargo.minus = { crates: sv.job.crates, pay: payText() };
        out.cargo.over = s.delivery.load(99) && sv.job.crates === s.delivery.max(); s.hub.open("home.strip.00", "cargo"); out.cargo.top = el('.step[aria-label="One crate more"]').disabled;
        s.delivery.load(0); out.cargo.zero = sv.job === null && sv.dest === "home.strip.02";
        s.delivery.load(2); out.cargo.two = sv.job && sv.job.crates === 2 && sv.job.pay === s.delivery.payFor(s.island(0), s.island(2), 2).total;
        // the same pick on the map: the same destination, load and pay
        s.delivery.clear(); s.delivery.load(2); out.noDest = sv.job === null;
        s.hub.open("home.strip.00", "missions");
        s.map.hub({ sel: "home.island.02" }); out.mapSays = $("mapSheet").textContent;
        $("mapSheet").querySelector('[data-act="dest"]').click(); s.map.close();
        out.map = { dest: sv.dest, job: JSON.parse(JSON.stringify(sv.job)) };
        // a place only sighted: flown to for no pay, nothing loaded; the cargo area says why
        s.hub.open("home.strip.00", "missions"); el('[data-go="home.strip.04"]').click();
        out.explored = { dest: sv.dest, job: sv.job, target: s.target().id };
        el('[data-tab="cargo"]').click(); out.explored.cargo = $("hbody").textContent;
        Object.assign(sv, keep); s.respawn(); s.saves.persist(sv);
        return out;
    });
    const fl = fly.list, fm = fly.map;
    check("Fly to lists the charted strips with distance, difficulty and pay, then the places to explore", fly.rows.length >= 4 && !fly.here && fly.near && fly.payDesc && fly.byPay.length >= 3 && fly.rows.filter(r => r.dots).every(r => r.dots >= 1 && r.dots <= 5 && +r.pay > 0)
        && fly.explore.length === 2 && fly.explore.every(e => / no pay$/.test(e)) && /^Pay for \d+ kg/.test(fly.head),
        `${fly.rows.map(r => `${r.id.replace("home.strip.", "")} ${r.km} km ${r.dots ? "●".repeat(r.dots) : "?"} ${r.pay}`).join("; ")}; best pay first: ${fly.byPay.join(", ")}`);
    check("a destination picked on the list loads the suggested load and heads there", fl.dest === "home.strip.02" && fl.job && fl.job.to === "home.strip.02" && fl.job.crates === fl.suggest && fl.job.from === "home.strip.00" && fl.job.pay > 0 && fl.sel && /Next: Palmera/.test(fl.foot),
        `${fl.job && fl.job.crates} crates aboard for ${fl.dest}, ${fl.job && fl.job.pay} coins; "${fl.foot.slice(0, 50)}"`);
    check("the load is set by the crate, capped at what the aircraft lifts, and the pay follows it", fly.cargo.stepper && fly.cargo.minus.crates === fl.job.crates - 1 && fly.cargo.minus.pay !== fly.cargo.pay0 && fly.cargo.over && fly.cargo.top && fly.cargo.zero && fly.cargo.two && fly.noDest,
        `pays "${fly.cargo.pay0}", one crate less "${fly.cargo.minus.pay}"; 99 asked → the most it lifts (${fly.cargo.over}); unloaded keeps the destination; no load without a destination`);
    check("the map's Fly here picks the same destination, load and pay as the list", fm.dest === fl.dest && fm.job && fm.job.crates === fl.job.crates && fm.job.pay === fl.job.pay && /Fly here/.test(fly.mapSays) && /Landing\s*\d of 5/.test(fly.mapSays) && /Pays\s*\d+ coins/.test(fly.mapSays),
        `map: ${fm.dest}, ${fm.job && fm.job.crates} crates, ${fm.job && fm.job.pay} coins; list: ${fl.job.crates} crates, ${fl.job.pay} coins`);
    check("a place not charted is flown to for no pay", fly.explored.dest === "home.strip.04" && fly.explored.job === null && fly.explored.target === "home.island.04" && /charted/.test(fly.explored.cargo),
        `destination ${fly.explored.dest}, nothing aboard; cargo says "${fly.explored.cargo.slice(0, 80)}"`);

    // a delivery on the live game: the HUD shows where and what; landing there pays the quote, with its breakdown on the
    // receipt (distance, load, difficulty, the landing); landing elsewhere pays nothing and keeps the load
    const pd = await page.evaluate(() => {
        const s = __sky, sv = s.save, $ = id => document.getElementById(id), out = {};
        const keep = JSON.parse(JSON.stringify({ places: sv.places, visited: sv.visited, at: sv.at, job: sv.job, dest: sv.dest, coins: sv.coins, trips: sv.trips }));
        Object.assign(sv, { at: "home.strip.00", job: null, dest: null, coins: 0, visited: ["home.strip.00", "home.strip.01"] });
        sv.places = Object.assign({}, sv.places, { "home.island.01": 3, "home.island.02": 2 });
        s.respawn(); s.hub.open("home.strip.00", "missions"); s.delivery.go("home.strip.02"); s.delivery.load(3);
        const quote = sv.job.pay; s.hub.park(); s.tick(1 / 60); s.hud(0.2);   // (the HUD redraws its text every 0.1 s)
        out.hud = $("tname").textContent;
        // landing somewhere else first: nothing paid for the load, which stays aboard
        s.st.vel.set(0, 0, 0); s.arrive("home.strip.01");
        out.elsewhere = { kept: !!sv.job && sv.job.to === "home.strip.02", lines: s.arrival.lines.map(l => l[0]).join("; ") };
        sv.at = "home.strip.00"; s.delivery.load(3); s.respawn(); const quote2 = sv.job.pay;
        const c0 = sv.coins, t0 = sv.trips; s.st.vel.set(0, 0, 0); s.st.lastSink = 0.5; s.st.lastDrift = 0; s.st.lastHeavy = false; s.arrive("home.strip.02");
        const L = s.arrival.lines;
        out.paid = sv.coins - c0; out.sum = L.reduce((a, l) => a + l[1], 0); out.trips = sv.trips - t0; out.job = sv.job; out.quote = quote; out.quote2 = quote2;
        out.lines = L.map(l => `${l[0]} ${l[1]}`);
        const at = L.findIndex(l => /^Delivery to/.test(l[0])); out.parts = L.slice(at, at + 3).reduce((a, l) => a + l[1], 0); out.lines = out.lines.slice(at);
        out.receipt = $("hbody").textContent;
        Object.assign(sv, keep); s.refreshLand(); s.respawn(); s.saves.persist(sv);
        return out;
    });
    check("the HUD shows the destination and the load", pd.hud === "Palmera · 150 kg", `"${pd.hud}"`);
    check("a delivery pays its quote on landing, with the breakdown on the receipt", pd.elsewhere.kept && !/Delivery/.test(pd.elsewhere.lines) && pd.quote2 === pd.quote && pd.parts === pd.quote && pd.paid === pd.sum && pd.paid > pd.quote && pd.trips === 1 && pd.job === null
        && /Delivery to Palmera/.test(pd.lines[0]) && /Load: 150 kg/.test(pd.lines[1]) && /Difficulty \d of 5/.test(pd.lines[2]) && pd.lines.some(l => /Gentle touchdown/.test(l)) && /Difficulty/.test(pd.receipt) && /Total/.test(pd.receipt),
        `quoted ${pd.quote}; ${pd.lines.join("; ")}; paid ${pd.paid}`);

    // an old save (version 7) holding a two-leg contract half flown, with its second load aboard, and another contract
    // waiting: it becomes the plain delivery of that load, paid by the new rules; the contracts and the pilot's record go,
    // everything else stays. A contract whose load waits elsewhere sends the plane there; one that only explores sets
    // the destination
    const m8 = await page.evaluate(async text => {
        const S = await import("/src/save.js"), s = __sky, old = JSON.parse(text), sv = S.parse(text), out = {};
        out.lost = Object.keys(old).filter(k => !["version", "savedAt", "contracts", "pilot", "job", "dest"].includes(k) && JSON.stringify(old[k]) !== JSON.stringify(k === "leads" ? sv[k].filter(l => !/^epic/.test(l.id)) : k === "up" ? Object.assign({}, sv[k], { floats: undefined }) : sv[k]));
        out.version = sv.version; out.gone = !("contracts" in sv) && !("pilot" in sv); out.job = sv.job; out.dest = sv.dest; out.problems = S.problems(sv);
        out.pay = s.delivery.payFor(s.island(2), s.island(3), 3).total;
        out.again = JSON.stringify(S.normalize(S.migrate(JSON.parse(JSON.stringify(sv))))) === JSON.stringify(sv);
        const variant = f => { const o = JSON.parse(text); f(o); const v = S.parse(JSON.stringify(o)); return v && { job: v.job, dest: v.dest }; };
        out.waits = variant(o => { o.job = null; o.contracts[0].leg = 0; o.contracts[0].legs[0].from = "home.strip.01"; });
        out.here = variant(o => { o.job = null; });
        out.scout = variant(o => { o.job = null; o.contracts.shift(); });
        out.loose = variant(o => { o.contracts = []; o.job = { to: "home.strip.01", crates: 2, rate: 30, goods: "mail", kind: "cargo" }; });
        return out;
    }, fs.readFileSync(path.join(__dirname, "fixtures", "save-v7.json"), "utf8"));
    check("a version-7 save's contract becomes a plain delivery", m8.lost.length === 0 && m8.version === 15 && m8.gone && m8.job && m8.job.to === "home.strip.03" && m8.job.crates === 3 && m8.job.from === "home.strip.02" && m8.job.pay === m8.pay && m8.dest === "home.strip.03"
        && m8.problems.length === 0 && m8.again && m8.waits.job === null && m8.waits.dest === "home.strip.01" && m8.here.job && m8.here.job.crates === 3 && m8.scout.job === null && m8.scout.dest === "home.strip.easy.02" && m8.loose.job && m8.loose.job.to === "home.strip.01" && m8.loose.dest === "home.strip.01",
        m8.lost.length ? `lost ${m8.lost.join(", ")}` : `the mail aboard: ${m8.job && m8.job.crates} crates for ${m8.dest}, ${m8.job && m8.job.pay} coins (was 230); a load waiting elsewhere → fly to ${m8.waits.dest}; waiting here → loaded; a scouting contract → ${m8.scout.dest}; a load without a contract kept`);
    }

    if (section("bases")) {
    // ---------- Releases 5 and 6, simplified: owning airstrips and repositioning between them (src/bases.js) ----------
    // the rules on plain saves: a strip you have landed at can be bought once, for its price, if you can pay; a
    // practice strip, a hub or a port can't, each with a reason; selling gives back a share and never Home Key; at most
    // two upgrades, each once; what the strips bring a delivery, a remote strip less than its upkeep and a town more
    const own = await page.evaluate(async () => {
        const s = __sky, B = s.bases, I = n => s.island(n), out = {};
        const save = (o = {}) => Object.assign({ coins: 0, visited: ["home.strip.00", "home.strip.01", "home.strip.easy.01"], places: {}, leads: [], job: null, at: "home.strip.01", dest: null, plane: "runner" }, B.newBases(), o);
        const a = save({ coins: 100 }), price = B.priceOf(I(1));
        out.poor = { ok: B.buy(a, I(1)), coins: a.coins, why: B.assess(a, I(1)).why };
        const b = save({ coins: price + 50 });
        out.notVisited = { ok: B.buy(b, I(3)), why: B.assess(b, I(3)).why };
        out.first = B.buy(b, I(1)); out.coins = b.coins; out.twice = B.buy(b, I(1)); out.coins2 = b.coins; out.owned = Object.keys(b.bases).join();
        out.practice = B.assess(save({ coins: 1e6 }), I(s.EASY + 1)); out.practiceBuy = B.buy(save({ coins: 1e6 }), I(s.EASY + 1));
        const fake = tier => ({ gen: true, tier, n: 1e6, rw: { id: `gen.0.1.${tier.length}.strip`, len: 500 }, facilities: ["fuel"] });
        out.hub = B.assess(save({ coins: 1e6 }), fake("hub")).why; out.port = B.assess(save({ coins: 1e6 }), fake("port")).why;
        // selling: a share back, the upgrades with it; Home Key stays; a home base sold leaves Home Key home
        const c = save({ coins: 1e5 }); B.buy(c, I(1)); B.setHome(c, I(1).rw.id); const before = c.coins, sell = B.assess(c, I(1)).sell;
        out.sell = { ok: B.sell(c, I(1)), got: c.coins - before, sell, home: c.home, owned: Object.keys(c.bases).join(), again: B.sell(c, I(1)), homeKey: B.sell(c, I(0)), why: B.assess(c, I(0)).why };
        // upgrades: a home island has every facility and lights, so only the fuel depot; at most two at a strip, each once
        const d = save({ coins: 1e5 }); B.buy(d, I(1));
        out.homeOffer = B.fixOffer(d, I(1)).map(f => f.id).join();
        out.depot = [B.buyFix(d, I(1), "depot"), B.buyFix(d, I(1), "depot"), B.buyFix(d, I(1), "hangar")];
        const g = save({ coins: 1e5, bases: { "home.strip.00": [], [fake("homestead").rw.id]: [] } }), gh = fake("homestead");
        out.genOffer = B.fixOffer(g, gh).map(f => f.id).join();
        out.genFix = [B.buyFix(g, gh, "hangar"), B.buyFix(g, gh, "lights"), B.buyFix(g, gh, "depot")]; out.genFacilities = B.facilities(g, gh).join(); out.genLit = B.lit(g, gh);
        // what the strips bring: per strip and in all; the trade-off
        const y = t => B.yieldOf(fake(t)).net;
        out.nets = { homestead: y("homestead"), outpost: y("outpost"), village: y("village"), town: y("town"), near: B.yieldOf(I(1)).net, far: B.yieldOf(I(14)).net };
        const e = save({ bases: { "home.strip.00": [], "home.strip.01": ["depot"], "home.strip.14": [] } }), L = B.ledger(e);
        out.ledger = { n: L.rows.length, net: L.net, sum: L.rows.reduce((a, r) => a + r.income - r.upkeep, 0), depot: L.rows[1].income - B.yieldOf(I(1)).income };
        out.bonus = [B.bonus(e, "home.strip.00", "home.strip.03", 400), B.bonus(e, "home.strip.03", "home.strip.01", 400), B.bonus(e, "home.strip.03", "home.strip.04", 400)];
        // the prices, for the record
        out.prices = [0, 1, 5, 14].map(n => `${I(n).name} ${B.priceOf(I(n))} (${B.yieldOf(I(n)).net > 0 ? "+" : ""}${B.yieldOf(I(n)).net})`).concat(["homestead", "village", "town"].map(t => `${t} ${B.priceOf(fake(t))}`));
        return out;
    });
    check("a visited strip is bought once, for its price, only with the coins for it", !own.poor.ok && own.poor.coins === 100 && /Needs/.test(own.poor.why) && !own.notVisited.ok && /Land here/.test(own.notVisited.why)
        && own.first && own.coins === 50 && !own.twice && own.coins2 === 50 && own.owned === "home.strip.00,home.strip.01",
        `100 coins: refused ("${own.poor.why}"); not landed at: refused; bought for its price, ${own.coins} coins left; bought again: refused, still ${own.coins2}; prices ${own.prices.join(", ")}`);
    check("practice strips, hubs and ports aren't for sale, each with a reason", !own.practice.sale && !own.practiceBuy && /flying school/.test(own.practice.why) && /town/.test(own.hub) && /port/.test(own.port),
        `"${own.practice.why}" "${own.hub}" "${own.port}"`);
    check("a strip is sold at a disclosed share, never Home Key", own.sell.ok && own.sell.got === own.sell.sell && own.sell.sell > 0 && own.sell.home === "home.strip.00" && own.sell.owned === "home.strip.00" && !own.sell.again && !own.sell.homeKey && /stays yours/.test(own.sell.why),
        `sold for ${own.sell.got} (shown ${own.sell.sell}); the home base went back to Home Key; selling again or Home Key refused`);
    check("an owned strip takes at most two upgrades, each once, where they make sense", own.homeOffer === "depot" && own.depot.join() === "true,false,false" && own.genOffer === "hangar,cargo,lights,depot"
        && own.genFix.join() === "true,true,false" && /hangar/.test(own.genFacilities) && own.genLit,
        `a home island: ${own.homeOffer}; a homestead: ${own.genOffer}, two built (hangar and lights: its facilities ${own.genFacilities}, lit), a third refused`);
    check("what the strips bring a delivery: a trade-off, and the owner's bonus", own.nets.homestead < 0 && own.nets.town > own.nets.village && own.nets.village > 0 && own.nets.near > own.nets.far && own.nets.far < 0
        && own.ledger.n === 3 && own.ledger.net === own.ledger.sum && own.ledger.depot === 12 && own.bonus.join() === "40,40,0",
        `net a delivery: homestead ${own.nets.homestead}, outpost ${own.nets.outpost}, village ${own.nets.village}, town ${own.nets.town}, Gull Rock ${own.nets.near}, the last island ${own.nets.far}; three strips ${own.ledger.net}; bonus on 400 to or from yours ${own.bonus[0]}, elsewhere ${own.bonus[2]}`);

    // in the game: a delivery pays the bonus and one "Your strips" line (income less upkeep), the receipt adds up; a
    // landing without a delivery earns nothing from the strips; gear repairs are free at your own strip; coins never go
    // below zero; the hub's card buys once however fast it is tapped, and its breakdown opens
    const og = await page.evaluate(async () => {
        const calm = () => new Promise(r => setTimeout(r, 450));   // the hub ignores taps for a moment after a purchase
        const s = __sky, sv = s.save, B = s.bases, $ = id => document.getElementById(id), out = {};
        const keep = JSON.parse(JSON.stringify({ places: sv.places, visited: sv.visited, at: sv.at, job: sv.job, dest: sv.dest, coins: sv.coins, trips: sv.trips, bases: sv.bases, home: sv.home, moves: sv.moves, tracks: sv.tracks }));
        Object.assign(sv, { at: "home.strip.00", job: null, dest: null, coins: 0, visited: ["home.strip.00", "home.strip.01", "home.strip.02"], bases: { "home.strip.00": [], "home.strip.01": ["depot"] } });
        sv.places = Object.assign({}, sv.places, { "home.island.01": 3, "home.island.02": 3 });
        s.respawn(); s.delivery.go("home.strip.02"); s.delivery.load(3); s.respawn();
        const quote = sv.job.pay, L = B.ledger(sv);
        s.st.vel.set(0, 0, 0); s.st.lastSink = 0.5; s.st.lastDrift = 0; s.st.lastHeavy = false; s.arrive("home.strip.02");
        const lines = s.arrival.lines;
        out.d = { lines: lines.map(l => `${l[0]} ${l[1]}`), coins: sv.coins, sum: lines.reduce((a, l) => a + l[1], 0), net: L.net, bonus: Math.round(quote * 0.1), receipt: $("hbody").textContent };
        // a landing without a load: no income
        const c0 = sv.coins; s.st.vel.set(0, 0, 0); s.arrive("home.strip.01"); out.empty = { lines: s.arrival.lines.map(l => l[0]).join(), got: sv.coins - c0 };
        // a heavy landing at your own strip: the gear mended free
        const landed = n => Object.assign(s.meas, { kind: "landing", strip: s.island(n), td: s.st.pos.clone(), past: 60 });
        const c1 = sv.coins; s.respawn(); s.st.vel.set(0, 0, 0); s.st.lastHeavy = true; s.st.lastSink = 4; landed(1); s.arrive("home.strip.01");
        out.heavy = { lines: s.arrival.lines.map(l => l[0]).join(), notes: s.arrival.notes.join(), got: sv.coins - c1 }; s.st.lastHeavy = false;
        // far strips that cost more than they earn, a small delivery and no coins: never below zero
        sv.bases = { "home.strip.00": [], "home.strip.10": [], "home.strip.11": [], "home.strip.12": [], "home.strip.13": [], "home.strip.14": [] };
        sv.at = "home.strip.01"; sv.coins = 0; s.respawn(); s.delivery.go("home.strip.02"); s.delivery.load(1); sv.job.pay = 1; s.respawn(); sv.job.pay = 1;
        s.st.vel.set(0, 0, 0); s.st.lastHeavy = true; s.st.lastSink = 4; landed(2); s.arrive("home.strip.02"); s.st.lastHeavy = false;
        out.floor = { coins: sv.coins, net: B.ledger(sv).net, sum: s.arrival.lines.reduce((a, l) => a + l[1], 0) };
        // the hub's card: Buy, Confirm, and a third tap straight after: bought once; the breakdown line opens
        Object.assign(sv, { bases: { "home.strip.00": [] }, home: "home.strip.00", coins: 5000, at: "home.strip.01", job: null, dest: null });
        s.respawn(); s.hub.open("home.strip.01", "services");
        const card = () => $("hbody").querySelector(".base"), btn = q => $("hbody").querySelector(q);
        out.card = card().textContent.replace(/\s+/g, " ").trim();
        const price = B.priceOf(s.island(1));
        btn('[data-base="buy"]').click(); out.armed = btn('[data-base="buy"]').textContent;
        btn('[data-base="buy"]').click(); const after = sv.coins;
        const again = btn('[data-base="buy"],[data-base="sell"]'); if (again) again.click();
        out.buy = { paid: 5000 - after, price, then: sv.coins, owned: B.owns(sv, "home.strip.01"), card: card().textContent.replace(/\s+/g, " ").trim(), sub: $("hSub").textContent };
        await calm(); btn("[data-ledger]").click(); out.ledger = $("hbody").querySelector(".ledger") ? $("hbody").querySelector(".ledger").textContent.replace(/\s+/g, " ").trim() : "";
        Object.assign(sv, keep); s.refreshLand(); s.respawn(); s.saves.persist(sv);
        return out;
    });
    check("a delivery pays the owner's bonus and one line for your strips, and the receipt adds up", og.d.lines.includes(`Your strip at Home Key: +10% ${og.d.bonus}`) && og.d.lines.includes(`Your strips (2) ${og.d.net}`) && og.d.coins === og.d.sum && /Your strips/.test(og.d.receipt)
        && og.empty.got === 0 && !/Your strips/.test(og.empty.lines),
        `${og.d.lines.join("; ")}; a landing with nothing to deliver: ${og.empty.got} coins`);
    check("gear repairs are free at your own strip, and coins never go below zero", !/Gear repairs/.test(og.heavy.lines) && /free/.test(og.heavy.notes) && og.floor.coins === 0 && og.floor.net < 0 && og.floor.sum < 0,
        `a heavy landing at Gull Rock (yours): "${og.heavy.notes}"; five far strips (${og.floor.net} a delivery) and a 1-coin delivery with no coins: ${og.floor.coins}`);
    check("the hub's card buys a strip once, however fast it is tapped", /For sale/.test(og.card) && /a delivery/.test(og.card) && /Confirm/.test(og.armed) && og.buy.paid === og.buy.price && og.buy.then === 5000 - og.buy.price && og.buy.owned && /Your airstrip/.test(og.buy.card) && /Your strip/.test(og.buy.sub) && /Home Key/.test(og.ledger) && /Gull Rock/.test(og.ledger),
        `"${og.card.slice(0, 90)}"; tapped three times: paid ${og.buy.paid} once (price ${og.buy.price}); then "${og.buy.card.slice(0, 80)}"; breakdown "${og.ledger.slice(0, 80)}"`);

    // repositioning: only parked, with nothing aboard, from a strip you own to another; it costs coins and game time and
    // is logged apart; no landing, discovery, flight, delivery or income. From the map's card too, and the map flags
    // your strips
    const rp = await page.evaluate(async () => {
        const calm = () => new Promise(r => setTimeout(r, 450));
        const s = __sky, sv = s.save, B = s.bases, $ = id => document.getElementById(id), out = {};
        const keep = JSON.parse(JSON.stringify({ places: sv.places, visited: sv.visited, at: sv.at, job: sv.job, dest: sv.dest, coins: sv.coins, trips: sv.trips, bases: sv.bases, home: sv.home, moves: sv.moves, tracks: sv.tracks, clock: sv.clock }));
        Object.assign(sv, { at: "home.strip.00", job: null, dest: null, coins: 3000, visited: ["home.strip.00", "home.strip.01", "home.strip.02", "home.strip.03"], bases: { "home.strip.00": [], "home.strip.03": [] }, moves: [] });
        sv.places = Object.assign({}, sv.places, { "home.island.01": 3, "home.island.02": 3, "home.island.03": 3 });
        s.respawn();
        // in flight: refused
        out.flying = { rec: B.move("home.strip.03"), state: s.state, coins: sv.coins };
        s.hub.open("home.strip.00", "services");
        // not owned: refused; a load aboard: refused
        out.unowned = B.move("home.strip.02"); out.unownedWhy = B.canMove(sv, s.island(0), "home.strip.02", true).why;
        s.delivery.go("home.strip.02"); s.delivery.load(2); out.withLoad = { rec: B.move("home.strip.03"), why: B.canMove(sv, s.island(0), "home.strip.03", true).why }; s.delivery.clear();
        // from a strip not yours: refused
        out.notFrom = B.canMove(sv, s.island(1), "home.strip.03", true).why;
        // the preview, then Reposition
        s.hub.open("home.strip.00", "services"); await calm();
        $("hbody").querySelector('[data-move="home.strip.03"]').click();
        out.preview = $("hbody").querySelector(".move").textContent.replace(/\s+/g, " ").trim();
        const q = B.moveQuote(s.island(0), s.island(3), "runner"), before = { coins: sv.coins, clock: s.clock, tracks: sv.tracks.length, visited: sv.visited.join(), places: JSON.stringify(sv.places), trips: sv.trips, leads: sv.leads.length, best: JSON.stringify(sv.best) };
        $("hbody").querySelector('[data-moveok="home.strip.03"]').click();
        // (a second tap at once does nothing)
        const again = $("hbody").querySelector("[data-moveok],[data-move]"); if (again) again.click();
        out.moved = { at: sv.at, state: s.state, paid: before.coins - sv.coins, cost: q.cost, h: q.h, clock: s.clock, clock0: before.clock, saveClock: sv.clock, tracks: sv.tracks.length - before.tracks, visited: sv.visited.join() === before.visited, places: JSON.stringify(sv.places) === before.places, trips: sv.trips - before.trips, leads: sv.leads.length - before.leads, best: JSON.stringify(sv.best) === before.best,
            moves: JSON.parse(JSON.stringify(sv.moves)), lines: s.arrival.at === "home.strip.03" ? s.arrival.lines.length : 0, sub: $("hSub").textContent };
        // the flight log lists it apart
        await calm(); s.hub.open("home.strip.03", "log"); out.log = $("hbody").textContent.replace(/\s+/g, " ");
        // the map: the place card of a strip you own offers Reposition from the hub; the flags drawn; from flight, none
        s.map.hub({ sel: "home.island.00" }); out.card = $("mapSheet").textContent.replace(/\s+/g, " ").trim(); out.btn = !!$("mapSheet").querySelector('[data-act="move"]');
        $("mapSheet").querySelector('[data-act="move"]').click(); out.fromMap = { open: s.atlas.open, tab: s.hub.tab, preview: !!$("hbody").querySelector(".move") };
        s.respawn(); s.map.flight(); s.map.select("home.island.03"); out.flightBtn = !!$("mapSheet").querySelector('[data-act="move"]'); out.flightNote = $("mapSheet").textContent; s.map.close();
        // home base: a choice that moves nothing
        s.hub.open("home.strip.03", "services"); const at0 = sv.at; $("hbody").querySelector('[data-base="home"]').click(); out.home = { home: sv.home, at: sv.at === at0 };
        // saved and loaded: the same
        s.saves.persist(sv); const L = s.saves.load().save; out.loaded = { at: L.at, home: L.home, moves: L.moves.length, bases: JSON.stringify(L.bases) === JSON.stringify(sv.bases), coins: L.coins === sv.coins, clock: L.clock === sv.clock };
        Object.assign(sv, keep); s.clock = keep.clock; s.refreshLand(); s.respawn(); s.saves.persist(sv);
        return out;
    });
    const rm = rp.moved, wrap = h => ((h % 24) + 24) % 24;
    check("repositioning needs the aircraft parked at a strip you own, nothing aboard, and a strip you own to go to", rp.flying.rec === null && rp.flying.coins === 3000 && rp.unowned === null && /own/.test(rp.unownedWhy) && rp.withLoad.rec === null && /Unload/.test(rp.withLoad.why) && /from a strip you own/.test(rp.notFrom),
        `in flight: refused; to a strip not yours: "${rp.unownedWhy}"; with a load: "${rp.withLoad.why}"; from Gull Rock (not yours): "${rp.notFrom}"`);
    check("the reposition preview shows distance, cost, time and arrival, then moves for coins and game time", /Distance/.test(rp.preview) && new RegExp(`${rm.cost} coins`).test(rp.preview) && /Takes/.test(rp.preview) && /On arrival/.test(rp.preview) && /arrive \d\d:\d\d/.test(rp.preview)
        && rm.at === "home.strip.03" && rm.state === "hangar" && rm.paid === rm.cost && rm.moves.length === 1 && Math.abs(rm.clock - wrap(rm.clock0 + rm.moves[0].h)) < 1e-6 && Math.abs(rm.moves[0].h - rm.h) < 0.01 && rm.saveClock === rm.clock && /Your strip/.test(rm.sub),
        `"${rp.preview.slice(0, 140)}"; paid ${rm.paid} once, clock ${rm.clock0.toFixed(2)} → ${rm.clock.toFixed(2)} (${rm.h.toFixed(2)} h)`);
    check("a reposition awards nothing and is logged apart from the flights", rm.tracks === 0 && rm.visited && rm.places && rm.trips === 0 && rm.leads === 0 && rm.best && rm.lines === 0 && rm.moves.length === 1 && rm.moves[0].from === "home.strip.00" && rm.moves[0].to === "home.strip.03" && rm.moves[0].cost === rm.cost
        && /Repositions/.test(rp.log) && /Home Key → Coral Cay/.test(rp.log),
        `no track, landing, discovery, lead, delivery or receipt; the log: ${JSON.stringify(rm.moves[0])}`);
    check("the map flags your strips and offers Reposition from the hub, not in flight", rp.btn && /Yours/.test(rp.card) && !rp.fromMap.open && rp.fromMap.tab === "services" && rp.fromMap.preview && !rp.flightBtn && /reposition/i.test(rp.flightNote),
        `Home Key's card: "${rp.card.slice(0, 100)}"; its Reposition opens the preview in the hub; in flight no button`);
    check("a home base is chosen without moving, and everything survives a save and load", rp.home.home === "home.strip.03" && rp.home.at && rp.loaded.at === "home.strip.03" && rp.loaded.home === "home.strip.03" && rp.loaded.moves === 1 && rp.loaded.bases && rp.loaded.coins && rp.loaded.clock,
        `home ${rp.home.home}, still at the same strip; loaded at ${rp.loaded.at} with the strips, the move, the coins and the clock`);
    }

    if (section("controls")) {
    // ---------- step 1b: control profiles, input, cameras, batching ----------
    // the profiles: Arcade flies balanced turns by itself, Pilot leaves the rudder to you; Simulation runs its systems
    const prof = await page.evaluate(() => {
        const s = window.__sky, out = {};
        const slip = profile => {
            s.save.profile = profile; s.respawn(); s.setWeather("calm"); s.setWind(0);
            for (const k in s.keys) delete s.keys[k];
            s.st.pos.set(0, 500, 0); s.st.vel.set(0, 0, -45); s.st.q.set(0, 0, 0, 1); s.st.w.set(0, 0, 0);
            s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0.7; s.st.t = 0;
            s.stick.x = 0.5; s.stick.y = 0.15;
            let sum = 0, n = 0;
            for (let t = 0; t < 4; t += 1 / 60) { s.tick(1 / 60); if (t > 1) { sum += Math.abs(s.st.beta); n++; } }
            s.stick.x = s.stick.y = 0;
            return sum / n * 57.3;
        };
        out.arcade = slip("arcade"); out.pilot = slip("pilot");
        // a system registered for Simulation runs only under Simulation
        let ran = 0;
        s.registerSystem({ id: "engine", reset() {}, tick() { ran++; } });
        s.save.profile = "pilot"; s.respawn(); for (let i = 0; i < 30; i++) s.tick(1 / 60); out.pilotRan = ran;
        s.save.profile = "simulation"; s.respawn(); for (let i = 0; i < 30; i++) s.tick(1 / 60); out.simRan = ran;
        s.SYSTEMS.length = 0;
        // save.assist still reads and sets the profile
        s.save.profile = "arcade"; out.a1 = s.save.assist;
        s.save.assist = false; out.p1 = s.save.profile;
        s.save.profile = "simulation"; s.save.assist = false; out.p2 = s.save.profile;
        s.save.assist = true; out.p3 = s.save.profile;
        s.respawn();
        return out;
    });
    check("Arcade coordinates turns, Pilot doesn't", prof.arcade < prof.pilot * 0.6 && prof.pilot > 1, `mean sideslip in a banked turn with no rudder: Arcade ${prof.arcade.toFixed(2)}°, Pilot ${prof.pilot.toFixed(2)}°`);
    // the yaw bar (the touch rudder) is on the screen in every profile, and in Arcade, whose turn coordinator would hold the
    // nose against it, it still turns the nose: a thumb slides it right for 2 s, holds, and lets go
    const yaw = await page.evaluate(() => {
        const s = window.__sky, bar = document.getElementById("rud"), out = {}, hud = document.getElementById("hud");
        const ev = (type, x, y) => bar.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
        const cap = bar.setPointerCapture; bar.setPointerCapture = () => {};
        for (const profile of ["arcade", "pilot"]) {
            s.save.profile = profile; s.respawn(); s.syncToggles(); s.setWeather("calm"); s.setWind(0);
            for (const k in s.keys) delete s.keys[k];
            s.st.pos.set(0, 500, 0); s.st.vel.set(0, 0, -45); s.st.q.set(0, 0, 0, 1); s.st.w.set(0, 0, 0);
            s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0.6; s.st.t = 0;
            const b = bar.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, hit = document.elementFromPoint(x, y);
            const run = sec => { for (let t = 0; t < sec; t += 1 / 60) s.tick(1 / 60); }, nose = () => { const f = new s.st.pos.constructor(0, 0, -1).applyQuaternion(s.st.q); return Math.atan2(f.x, -f.z) * 57.3; };
            const o = out[profile] = { shown: hud.classList.contains("on") && b.width >= 140 && b.height >= 40 && !!hit && bar.contains(hit) };
            run(1); const n0 = nose(); ev("pointerdown", x, y); ev("pointermove", x + 60, y); run(2);
            o.turned = nose() - n0; o.slip = Math.abs(s.st.beta) * 57.3;
            ev("pointerup", x + 60, y); run(4); o.after = Math.abs(s.st.beta) * 57.3;
        }
        bar.setPointerCapture = cap; s.save.profile = "arcade"; s.respawn(); s.syncToggles();
        return out;
    });
    check("the yaw bar is there in every profile and turns the nose", ["arcade", "pilot"].every(k => yaw[k].shown && yaw[k].turned > 8) && yaw.arcade.slip > 6 && yaw.arcade.after < 2,
        ["arcade", "pilot"].map(k => `${k}: ${yaw[k].shown ? "on the screen" : "NOT on the screen"}, held right for 2 s the nose turns ${yaw[k].turned.toFixed(0)}° with ${yaw[k].slip.toFixed(1)}° of slip, ${yaw[k].after.toFixed(1)}° 4 s after letting go`).join("; "));
    check("Simulation runs its systems, Pilot doesn't", prof.pilotRan === 0 && prof.simRan >= 30, `a registered engine system ticked ${prof.pilotRan} times under Pilot, ${prof.simRan} under Simulation`);
    check("save.assist maps onto the profiles", prof.a1 === true && prof.p1 === "pilot" && prof.p2 === "simulation" && prof.p3 === "arcade", `Arcade reads assist ${prof.a1}; assist off → ${prof.p1}; off under Simulation keeps ${prof.p2}; on → ${prof.p3}`);

    // saves from before the profiles: the assists switch becomes Arcade or Pilot, in the slot and in the settings
    const mig = await page.evaluate(async () => {
        const S = await import("/src/save.js"), out = {};
        const v2 = { version: 2, coins: 7, max: 1, at: 1, assist: false };
        const m = S.MIGRATE[2](JSON.parse(JSON.stringify(v2)));
        out.slot = { profile: m.profile, assist: "assist" in m, version: m.version };
        const p = S.migratePrefs({ version: 2, slot: 0, assist: false, hand: "left" });
        out.prefs = { profile: p.profile, assist: "assist" in p, version: p.version, hand: p.hand };
        const store = S.memoryStore({ [S.slotKey(0)]: JSON.stringify({ version: 2, coins: 7, max: 1, at: 1, trips: 0, clock: 9 }), [S.PREFS_KEY]: JSON.stringify({ version: 2, slot: 0, assist: false, invert: true }) });
        const g = S.saveStore(store).load().save;
        out.loaded = { profile: g.profile, assist: g.assist, invert: g.invert, coins: g.coins, sens: g.input.sens, motion: g.camera.motion };
        out.stored = JSON.parse(store.getItem(S.PREFS_KEY));
        const on = S.saveStore(S.memoryStore({ [S.PREFS_KEY]: JSON.stringify({ version: 2, slot: 0, assist: true }) })).load().save;
        out.on = on.profile;
        return out;
    });
    check("assists become control profiles (save version 3)", mig.slot.profile === "pilot" && !mig.slot.assist && mig.slot.version === 3 && mig.prefs.profile === "pilot" && !mig.prefs.assist && mig.prefs.version === 13 && mig.prefs.hand === "left"
        && mig.loaded.profile === "pilot" && mig.loaded.assist === false && mig.loaded.invert === true && mig.loaded.coins === 7 && mig.loaded.sens === 1 && mig.loaded.motion === 1 && mig.stored.version === 13 && mig.stored.profile === "pilot" && !("assist" in mig.stored) && mig.on === "arcade",
        `assists off → ${mig.loaded.profile}, on → ${mig.on}; the settings file is rewritten as version ${mig.stored.version}; new input settings filled from the defaults`);

    // version 4: the graphics effects (render/post.js) are settings of the device, filled in for an older one
    const fxm = await page.evaluate(async () => {
        const S = await import("/src/save.js");
        const p = S.migratePrefs({ version: 3, slot: 0, gfx: "high", hand: "left" });
        const store = S.memoryStore({ [S.slotKey(0)]: JSON.stringify({ version: 3, coins: 9, max: 1, at: 1, trips: 0, clock: 9, profile: "pilot" }), [S.PREFS_KEY]: JSON.stringify({ version: 3, slot: 0, gfx: "balanced" }) });
        const s3 = S.saveStore(store), g = s3.load().save;
        g.fx.bloom = true; s3.persist(g);
        return { none: S.FX, prefs: p, slot: S.MIGRATE[3]({ version: 3, coins: 1 }), loaded: { coins: g.coins, gfx: g.gfx, fx: g.fx }, stored: JSON.parse(store.getItem(S.PREFS_KEY)), slotHasFx: "fx" in JSON.parse(store.getItem(S.slotKey(0))) };
    });
    check("graphics effects become settings (save version 4)", fxm.prefs.version === 13 && JSON.stringify(fxm.prefs.fx) === JSON.stringify(fxm.none) && fxm.prefs.hand === "left" && fxm.slot.version === 4 && fxm.slot.coins === 1
        && fxm.loaded.coins === 9 && fxm.loaded.gfx === "low" && fxm.stored.version === 13 && fxm.stored.fx.bloom === true && fxm.stored.fx.aa === null && !fxm.slotHasFx,
        `version-3 settings gain fx ${JSON.stringify(fxm.prefs.fx)}; a version-3 slot loads (${fxm.loaded.coins} coins); a changed effect is kept with the settings (bloom ${fxm.stored.fx.bloom}), not in the slot`);

    // version 13: Balanced and High become Low and Auto, the choice of renderer goes, and everything else stays
    const gm = await page.evaluate(async () => {
        const S = await import("/src/save.js"), P = o => S.migratePrefs({ version: 12, slot: 1, hand: "left", ...o }), slot = S.MIGRATE[12]({ version: 12, coins: 7, renderer: "webgl" });
        const b = P({ gfx: "balanced", renderer: "webgl", fx: { ao: true } }), h = P({ gfx: "high", renderer: "auto" }), again = S.migratePrefs(JSON.parse(JSON.stringify(P({ gfx: "high" }))));
        return { b, h, slot, again: JSON.stringify(again) === JSON.stringify(P({ gfx: "high" })) };
    });
    check("the old Graphics settings become the new ones (save version 13)", gm.b.gfx === "low" && gm.b.fx.ao === true && gm.b.fx.trees === null && gm.h.gfx === "auto" && gm.h.gfxAuto.tier === "high" && ![gm.b, gm.h, gm.slot].some(o => "renderer" in o) && gm.b.hand === "left" && gm.b.slot === 1 && gm.b.version === 13 && gm.slot.version === 13 && gm.slot.coins === 7 && gm.again,
        `Balanced → ${gm.b.gfx}, its own effects kept; High → ${gm.h.gfx}, on ${gm.h.gfxAuto && gm.h.gfxAuto.tier} until this device is tested; no renderer kept`);

    // the stick's curve: dead zone, softer centre, sensitivity
    const cv = await page.evaluate(() => {
        const { shape, shape2 } = window.__sky;
        return { inDead: shape(0.08, { dead: 0.1 }), edge: shape(0.1001, { dead: 0.1 }), full: shape(1, { dead: 0.1 }), lin: shape(0.5, { expo: 0 }), soft: shape(0.5, { expo: 0.6 }), neg: shape(-0.5, { expo: 0.6 }),
            hot: shape(0.75, { expo: 0.6, sens: 2 }), round: shape2(0.06, 0.06, { dead: 0.1 }), diag: shape2(0.5, 0.5, { dead: 0, expo: 0.6 }) };
    });
    check("input curves", cv.inDead === 0 && cv.edge < 0.01 && cv.full === 1 && Math.abs(cv.lin - 0.5) < 1e-9 && Math.abs(cv.soft - 0.5 ** 1.6) < 1e-9 && cv.neg === -cv.soft && cv.hot === 1 && cv.round.join() === "0,0" && Math.abs(cv.diag[0] - 0.5 ** 1.6) < 1e-9,
        `dead zone ${cv.inDead}, full travel ${cv.full}, half travel ${cv.lin} linear / ${cv.soft.toFixed(3)} soft, 75% at double sensitivity ${cv.hot}; a small diagonal inside the round dead zone gives ${cv.round.join(", ")}`);

    // input settings and the touch layout are saved with the settings, shared by every slot, and survive a reload
    const sp1 = await page.evaluate(() => {
        const s = window.__sky, I = s.save.input, keep = JSON.stringify(I);
        I.sens = 1.4; I.expo = 0.3; I.dead = 0.08; s.save.camera.motion = 0.5;
        // drag the throttle 60 px up in the layout editor, then reset
        s.startEdit(null);
        const el = document.getElementById("thr"), b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        const ev = (t, yy) => el.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: yy, bubbles: true, cancelable: true }));
        ev("pointerdown", y); ev("pointermove", y - 60); ev("pointerup", y - 60);
        s.stopEdit();
        const moved = el.getBoundingClientRect().top - b.top, lay = s.currentLayout().thr;
        const back = s.saves.load().save, other = s.saves.load((s.saves.slot + 1) % 3).save;
        const out = { moved, lay: !!lay, sens: back.input.sens, expo: back.input.expo, dead: back.input.dead, motion: back.camera.motion, other: other.input.sens, layout: !!(back.input.layout && Object.values(back.input.layout).some(l => l.thr)),
            inSlot: Object.keys(JSON.parse(localStorage.getItem("skyrunner-v2-slot" + s.saves.slot) || "{}")).filter(k => ["input", "camera", "profile"].includes(k)) };
        Object.assign(I, JSON.parse(keep)); I.layout = {}; s.save.camera.motion = 1; s.applyLayout(); s.saves.persist(s.save);
        out.reset = Math.abs(el.getBoundingClientRect().top - b.top) < 1;
        return out;
    });
    check("input settings and the touch layout persist", Math.abs(sp1.moved + 60) < 2 && sp1.lay && sp1.sens === 1.4 && sp1.expo === 0.3 && sp1.dead === 0.08 && sp1.motion === 0.5 && sp1.other === 1.4 && sp1.layout && sp1.inSlot.length === 0 && sp1.reset,
        `throttle dragged ${sp1.moved.toFixed(0)} px; after a reload sensitivity ${sp1.sens}, curve ${sp1.expo}, dead zone ${sp1.dead}, camera motion ${sp1.motion}, the layout kept; the other slots share them; none of it in the slot`);

    // a gamepad (a fake navigator.getGamepads): sticks fly, triggers are the throttle, buttons change camera, pause
    const gp = await page.evaluate(() => {
        const s = window.__sky, btns = () => Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
        const g = { id: "Test pad (standard)", index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: btns() };
        Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [g] });
        const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
        const press = (b, on = true) => { g.buttons[b] = { pressed: on, value: on ? 1 : 0 }; };
        s.save.profile = "pilot"; s.respawn(); s.setCam("chase", true);
        s.st.pos.y += 300; s.st.vel.set(0, 0, -40).applyQuaternion(s.st.q); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0.3;
        g.axes = [0.8, -0.6, 0, 0]; press(7); run(30);
        const out = { connected: s.pad.connected, a: s.ctl.a, e: s.ctl.e, thr: s.st.thr };
        g.axes = [0, 0, 0, 0]; press(7, false); run(2);
        press(3); run(2); press(3, false); run(2); out.cam = s.cam.mode;
        press(8); run(2); press(8, false); run(2); out.camBack = s.cam.mode;
        press(9); run(2); press(9, false); run(2); out.paused = s.state;
        press(9); run(2); press(9, false); run(2); out.resumed = s.state;
        s.st.thr = 0.5; press(6); run(120); out.down = s.st.thr; press(6, false);
        // A: the wheel brakes for as long as it is held; in the pause menu it presses nothing, and leaves no brake behind
        s.auto.on = true; s.respawn(); run(30); s.st.thr = 0.5; press(0); run(10); out.brake = s.st.brake; press(0, false); run(10); out.off = !s.st.brake;
        press(0); run(2); press(9); run(2); press(9, false); run(2); out.menu = s.state; press(0, false); run(2); out.stillMenu = s.state; press(9); run(2); press(9, false); run(10); out.after = !s.st.brake && s.state === "fly";
        // A on Resume, marked with the d-pad: it presses the button, and held on into the flight it is no brake until pressed again
        s.auto.pedal = false; press(9); run(2); press(9, false); run(2); document.getElementById("bResume").focus(); press(0); run(20); out.byA = s.state === "fly" && !s.st.brake; press(0, false); run(2); press(0); run(10); out.again = s.st.brake; press(0, false); run(2);
        s.st.thr = 0; s.auto.on = false; s.autoReset();
        Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [] });
        run(2); out.gone = !s.pad.connected;
        s.save.profile = "arcade"; s.setCam("chase", true); s.respawn();
        return out;
    });
    check("gamepad controls", gp.connected && gp.a > 0.3 && gp.e < -0.2 && gp.thr > 0.5 && gp.cam === "cockpit" && gp.camBack === "chase" && gp.paused === "paused" && gp.resumed === "fly" && gp.down === 0 && gp.brake && gp.off && gp.menu === "paused" && gp.stillMenu === "paused" && gp.after && gp.byA && gp.again && gp.gone,
        `left stick → aileron ${gp.a.toFixed(2)}, elevator ${gp.e.toFixed(2)}; RT → throttle ${Math.round(gp.thr * 100)}%; Y ${gp.cam}, View ${gp.camBack}; Start ${gp.paused}, again ${gp.resumed}; LT closes the throttle: ${gp.down}; A brakes ${gp.brake}, let go ${gp.off}, nothing left on after the menu ${gp.after}; A on Resume resumes without braking ${gp.byA}, then brakes ${gp.again}`);
    // Space is the brake in flight and nothing anywhere else: it presses no button that has the focus, in flight or in a menu,
    // and a text field keeps it
    await page.evaluate(() => { const s = window.__sky; s.auto.on = true; s.respawn(); s.setCam("chase", true); window.__spN = 0; window.__spT = performance.now(); window.__spRun = k => { for (let i = 0; i < k; i++) window.__raf(window.__spT + ++window.__spN * 1000 / 60); }; window.__spRun(30); s.st.thr = 0.5; window.__spRun(5); });
    const sp = {};
    for (const [id, k] of [["bCam", "cam"], ["strip", "strip"]]) {
        await page.evaluate(id => document.getElementById(id).focus(), id);
        const was = await page.evaluate(() => [window.__sky.cam.mode, document.body.classList.contains("hudmore")]);
        await page.keyboard.down("Space"); await page.evaluate(() => window.__spRun(5)); sp[k + "Brake"] = await page.evaluate(() => window.__sky.st.brake);
        await page.keyboard.up("Space"); await page.evaluate(() => window.__spRun(5));
        sp[k] = await page.evaluate(was => window.__sky.cam.mode === was[0] && document.body.classList.contains("hudmore") === was[1] && !window.__sky.st.brake, was);
    }
    await page.keyboard.press("p"); await page.evaluate(() => window.__spRun(2));
    await page.evaluate(() => [...document.querySelectorAll(".panel.on button")][0].focus());
    await page.keyboard.press("Space"); await page.evaluate(() => window.__spRun(5));
    sp.menu = await page.evaluate(() => window.__sky.state === "paused" && !window.__sky.st.brake);
    Object.assign(sp, await page.evaluate(() => {
        const i = document.createElement("input"); document.body.appendChild(i);
        const e = new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true, cancelable: true }); i.dispatchEvent(e); i.remove();
        const s = window.__sky, out = { text: !e.defaultPrevented && !s.keys.Space };
        s.auto.on = false; s.respawn(); return out;
    }));
    check("Space brakes in flight and presses nothing", Object.values(sp).every(Boolean), JSON.stringify(sp));

    // vibration: a buzz at touchdown (a stubbed navigator.vibrate), none when the setting is off
    const hp = await page.evaluate(() => {
        const s = window.__sky, calls = [];
        const had = Object.getOwnPropertyDescriptor(navigator, "vibrate");
        Object.defineProperty(navigator, "vibrate", { configurable: true, value: p => { calls.push(p); return true; } });
        const land = () => {
            s.respawn(); s.setWeather("calm"); s.setWind(0);
            const f = new s.st.pos.constructor(0, 0, -1).applyQuaternion(s.st.q);
            s.st.pos.y += 1.5; s.st.vel.set(f.x * 28, -1.5, f.z * 28); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0;
            for (let t = 0; t < 2; t += 1 / 60) s.tick(1 / 60);
        };
        land(); const on = calls.length;
        s.save.input.haptics = false; land(); const off = calls.length - on; s.save.input.haptics = true;
        const gear = s.haptics.buzzGear();
        if (had) Object.defineProperty(navigator, "vibrate", had); else delete navigator.vibrate;
        s.respawn();
        return { on, off, first: calls[0], gear };
    });
    check("vibration on touchdown", hp.on >= 1 && hp.off === 0 && typeof hp.first === "number" && hp.gear, `${hp.on} buzz at touchdown (${hp.first} ms), ${hp.off} with vibration off; gear damage buzzes too`);
    }

    if (section("cameras")) {
    // every camera draws without errors; C cycles them; dragging looks round and springs back; the landing camera
    // takes over near the destination
    const cams = await page.evaluate(() => {
        const s = window.__sky, out = { modes: {} };
        const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
        s.respawn(); s.st.pos.y += 200; s.st.vel.set(0, 0, -40).applyQuaternion(s.st.q); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false;
        for (const m of s.CAM_ORDER) { s.setCam(m, true); run(3); window.__raf(t0 + ++n * 1000 / 60, true); out.modes[m] = { cockpit: s.AIR.cockpitView, landing: s.cam.landing }; }
        s.setCam("chase", true);
        const seen = [];
        for (let i = 0; i < s.CAM_ORDER.length; i++) { dispatchEvent(new KeyboardEvent("keydown", { code: "KeyC" })); dispatchEvent(new KeyboardEvent("keyup", { code: "KeyC" })); seen.push(s.cam.mode); }
        out.cycle = seen;
        s.setCam("cockpit", true); s.lookBy(-150, 0); run(20); out.looked = s.cam.look.yaw; s.lookRelease(); run(90); out.back = s.cam.look.yaw;
        // on final for the destination strip
        const tg = s.target(), rw = tg.rw, sg = s.appr.s, a = -rw.len / 2 - 800;
        s.st.pos.set(rw.x + rw.dx * sg * a, 60, rw.z + rw.dz * sg * a); s.st.vel.set(rw.dx * sg * 33, -2, rw.dz * sg * 33);
        s.st.q.set(0, Math.sin(Math.atan2(-rw.dx * sg, -rw.dz * sg) / 2), 0, Math.cos(Math.atan2(-rw.dx * sg, -rw.dz * sg) / 2));
        s.setCam("landing", true); run(3); out.landingNear = s.cam.landing;
        s.st.pos.x += rw.dx * sg * -9000; s.st.pos.z += rw.dz * sg * -9000; run(3); out.landingFar = s.cam.landing;
        s.setCam("chase", true); s.respawn();
        return out;
    });
    const allCams = Object.keys(cams.modes);
    check("every camera view draws", allCams.length === 7 && cams.modes.cockpit.cockpit && !cams.modes.chase.cockpit && !cams.landingFar && cams.landingNear,
        `${allCams.join(", ")}; the cockpit shows only in the cockpit view; the landing camera falls back to the chase camera far out and takes over on final`);
    check("C cycles the cameras, free-look springs back", cams.cycle.join() === "cockpit,wing,tail,nose,orbit,landing,chase" && cams.looked > 0.5 && Math.abs(cams.back) < 0.02,
        `C: ${cams.cycle.join(" → ")}; dragged the head round ${(cams.looked * 57.3).toFixed(0)}°, ${(cams.back * 57.3).toFixed(1)}° 1.5 s after letting go`);
    // the throttle's keys keep clear of the browser's shortcuts (Ctrl+W closes the page), and leaving in mid-flight asks first
    const thr = await page.evaluate(() => {
        const s = window.__sky, t0 = performance.now(), out = {}; let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
        const hold = code => { s.st.thr = 0.5; dispatchEvent(new KeyboardEvent("keydown", { code })); run(20); dispatchEvent(new KeyboardEvent("keyup", { code })); return s.st.thr - 0.5; };
        const leave = () => !dispatchEvent(new Event("beforeunload", { cancelable: true }));
        s.respawn(); out.parked = leave();
        s.st.pos.y += 200; s.st.vel.set(0, 0, -40).applyQuaternion(s.st.q); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false;
        out.up = hold("KeyR"); out.down = hold("KeyF"); out.ctrl = hold("ControlLeft"); out.flying = leave();
        s.respawn(); return out;
    });
    check("the throttle's keys are safe in a browser", thr.up > 0.1 && thr.down < -0.1 && Math.abs(thr.ctrl) < 0.001 && thr.flying && !thr.parked,
        `R ${thr.up.toFixed(2)}, F ${thr.down.toFixed(2)}, Ctrl ${thr.ctrl.toFixed(2)}; leaving asks first in the air (${thr.flying}), not when parked (${!thr.parked})`);
    }

    if (section("director")) {
    // the replay director cuts between angles, and C moves it on
    const dir = await page.evaluate(() => {
        const s = window.__sky; s.respawn(); s.setWeather("calm"); s.setWind(0);
        s.st.pos.y += 150; s.st.vel.set(0, 0, -40).applyQuaternion(s.st.q); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.thr = s.st.rpm = 0.7;
        for (let t = 0; t < 25; t += 1 / 20) { s.tick(1 / 20); s.recTick(1 / 20); }
        s.state = "crash"; s.startReplay("crash");
        const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k && s.rp.on; i++) window.__raf(t0 + ++n * 50); };
        run(40); const k0 = s.director.kind;
        dispatchEvent(new KeyboardEvent("keydown", { code: "KeyC" })); run(1); const k1 = s.director.kind;
        run(600);
        return { shots: s.director.shots.map(x => x.kind), seen: [...new Set(s.director.seen)], k0, k1, done: !s.rp.on, fov: s.cam.base };
    });
    check("the replay director cuts between angles", dir.seen.length >= 3 && dir.k0 !== dir.k1 && dir.done,
        `${dir.shots.length} shots planned (${dir.shots.join(", ")}); seen ${dir.seen.join(", ")}; C cut from ${dir.k0} to ${dir.k1}`);
    }

    if (section("aircraft")) {
    // the plane flown wears its authored model by now: it is fetched in the background, and until it is in the procedural
    // one stands in for it, merged another way (in the whole run it came in long ago; a part may start here)
    await page.evaluate(() => window.__sky.wantModels(window.__sky.save.plane));
    // static batching: the plane's fixed parts are merged, which cuts its draw calls, and it looks the same
    const bat = await page.evaluate(() => {
        const s = window.__sky, P = s.plane;
        // (a part merged into the plane's skinned meshes stays visible, for its children, but leaves every layer)
        const count = () => { let n = 0; P.traverse(o => { if (!o.isMesh || o.layers.mask === 0) return; for (let q = o; q; q = q.parent) if (!q.visible) return; n++; }); return n; };
        const R = s.modelRoot(), baked = count(); s.unbake(R); const ms = []; R.traverse(o => { if (o.userData.moves) ms.push(o); }); ms.forEach(o => s.unbake(o)); const loose = count(); s.dress();
        return { baked, loose, again: count(), rig: !!s.AIR.rig };
    });
    // (an authored model comes merged by material already: batching must not add to it)
    check("the plane's static parts are batched", (bat.rig ? bat.baked <= bat.loose && bat.baked <= 40 : bat.baked < bat.loose * 0.75) && bat.again === bat.baked, `${bat.loose} meshes drawn separately → ${bat.baked} batched (dressing the plane again gives ${bat.again})`);

    // the plane is merged per material into skinned meshes whose bones are the parts that move: every moving part is a
    // bone, and turning it moves the bone matrices the GPU draws its share of the mesh with
    const sk = await page.evaluate(() => {
        const s = window.__sky, R = s.modelRoot(), meshes = [], moves = [];
        R.traverse(o => { if (o.isSkinnedMesh && o.userData.baked) meshes.push(o); if (o.userData.moves) moves.push(o); });
        const bones = new Set(meshes.flatMap(m => m.skeleton.bones));
        const notBone = moves.filter(o => !bones.has(o)).map(o => o.name || o.type), dead = [];
        R.updateMatrixWorld(true);
        for (const o of moves) {
            const ms = meshes.filter(m => m.skeleton.bones.includes(o));
            const before = ms.map(m => { m.skeleton.update(); return Array.from(m.skeleton.boneMatrices); });
            const q = o.quaternion.clone(); o.rotateX(0.3); o.rotateY(0.2); R.updateMatrixWorld(true);
            const moved = ms.some((m, i) => { m.skeleton.update(); return m.skeleton.boneMatrices.some((v, j) => Math.abs(v - before[i][j]) > 1e-4); });
            o.quaternion.copy(q); R.updateMatrixWorld(true); ms.forEach(m => m.skeleton.update());
            if (!moved) dead.push(o.name || o.type);
        }
        let merged = 0; R.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.layers.mask === 0) merged++; });
        return { meshes: meshes.length, moves: moves.length, notBone, dead, merged };
    });
    check("the merged plane keeps every moving part moving", sk.meshes > 0 && sk.moves > 0 && !sk.notBone.length && !sk.dead.length,
        `${sk.merged} parts merged into ${sk.meshes} skinned meshes; ${sk.moves} moving parts, ${sk.moves - sk.notBone.length} of them bones${sk.notBone.length ? " (not: " + sk.notBone.join(", ") + ")" : ""}${sk.dead.length ? "; turning these moved nothing: " + sk.dead.join(", ") : ", each moving its share when turned"}`);

    // the authored aircraft (assets/aircraft/*.glb, plane/rig.js): every part the game moves is found in each model and
    // its far copy, moves, and the upgrade parts follow the levels
    const ac = await page.evaluate(async () => {
        const s = window.__sky, out = {}, keep = s.save.plane, V = s.st.pos.constructor;
        const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
        for (const id of ["runner", "bush", "twin", "tide", "jet", "loop", "swift", "wind", "haul"]) {
            await s.wantModels(id);
            const R = s.rigFor(id), F = s.lodFor(id), o = out[id] = {};
            if (!R) { o.loaded = false; continue; }
            o.loaded = true; o.missing = R.missing; o.farMissing = F ? F.missing : ["(no far model)"];
            o.counts = { surfaces: Object.values(R.surf).filter(Boolean).length, props: R.props.length, gear: R.gear.length, lights: Object.values(R.lights).filter(Boolean).length, ups: R.ups.length };
            // fly it: dress it, and pose every part
            s.save.plane = id; s.dress(s.save.up);
            o.flown = s.AIR.rig === R && R.root.parent === s.plane && !s.plane.children.find(c => c !== R.root && c.visible && c.isGroup && c.children.length > 20);
            const before = { ail: R.surf.ailL.rotation.x, elev: R.surf.elev.rotation.x, rud: R.surf.rud.rotation.y, flap: R.surf.flapL.rotation.x, leg: R.gear[0].node.position.y, wheel: R.gear[0].wheel.rotation.x, props: R.props.map(p => p.node.rotation.z) };
            const P = { ...s.REST, flap: 0.28, ailL: 0.3, ailR: -0.3, elev: -0.2, rud: 0.3, spoil: -0.5, comp: [0.2, 0.2, 0.2], roll: 10, spin: 40, blur: 1, strobe: true, beacon: true, lamps: 1 };
            for (let i = 0; i < 5; i++) s.poseAircraft(P, 1 / 60);
            o.moved = { ail: R.surf.ailL.rotation.x !== before.ail && R.surf.ailR.rotation.x === -R.surf.ailL.rotation.x, elev: R.surf.elev.rotation.x !== before.elev, rud: R.surf.rud.rotation.y !== before.rud, flap: R.surf.flapL.rotation.x !== before.flap,
                spoil: R.surf.spL.rotation.x === -0.5, leg: Math.abs(R.gear[0].node.position.y - R.gear[0].y0 - 0.2) < 1e-6, wheel: R.gear[0].wheel.rotation.x < before.wheel, blur: R.bladeMats.every(m => m.opacity < 0.2),
                props: R.props.map((p, i) => Math.sign(p.node.rotation.z - before.props[i])), strobes: R.glow.strobes.every(g => g.visible) && R.glow.strobes.length === 2, beacon: R.glow.beacon.visible, lamps: R.glow.land.visible };
            s.poseAircraft(s.REST, 0);
            // the instruments are drawn on the panel, which is lit by nothing but itself
            o.panel = !!(R.panel && R.panel.material.map && R.panel.material.map.isCanvasTexture);
            // upgrade parts: none at level 0, some at full, the floats never; the wing tips carry the nav lights out
            const vis = () => R.ups.filter(u => u.node.visible).length, navX = () => Math.abs(R.lights.NavL.position.x);
            const zero = { engine: 0, tank: 0, eff: 0, wing: 0, gear: 0, hold: 0 }, full = { engine: 5, tank: 3, eff: 5, wing: 5, gear: 5, hold: 5 };
            s.dressRig(R, zero); o.ups0 = vis(); const nav0 = navX();
            s.dressRig(R, full); o.upsFull = vis(); o.navOut = navX() > nav0 + 0.1; o.floats = R.n.Floats ? R.n.Floats.visible : false;
            o.bigWheels = R.gear[0].wheel.scale.x > 1.1;
            s.dressRig(R, { ...zero, tank: 1 }); o.tank1 = R.ups.filter(u => u.node.visible).map(u => u.node.name).sort();
            s.dress(s.save.up);
        }
        // on the strip at rest, the tyres touch the ground, and the cockpit view sits behind the panel
        // (with each leg pushed up as far as its spring is at rest, each tyre's bottom is where the physics puts that
        // wheel's contact with the ground, in the plane's frame)
        const box = new (await import("three")).Box3();
        out.tyres = {};
        for (const id of ["runner", "bush", "twin", "tide", "jet", "loop", "swift", "wind", "haul"]) {
            s.save.plane = id; s.spec(); s.dress(s.save.up);
            const R = s.AIR.rig, P = s.plane, keepP = P.position.clone(), keepQ = P.quaternion.clone();
            P.position.set(0, 0, 0); P.quaternion.identity();
            const comp = s.WHEELS.slice(0, 3).map(w => w.comp);
            s.poseAircraft({ ...s.REST, comp }, 0); P.updateMatrixWorld(true);
            out.tyres[id] = R.gear.map((x, i) => { box.setFromObject(x.wheel, true); return +(box.min.y - (s.wheelAt(i).y + comp[i])).toFixed(3); });
            P.position.copy(keepP); P.quaternion.copy(keepQ);
        }
        s.save.plane = "runner"; s.spec(); s.dress(s.save.up); s.respawn(); s.setCam("chase", true);
        run(2);
        const R = s.AIR.rig;
        s.setCam("cockpit", true); run(3);
        const cam = (await import("/src/render/graphics.js")).camera, panel = R.panel, pw = new V(); panel.getWorldPosition(pw);
        const local = R.root.worldToLocal(cam.getWorldPosition(new V())), pl = R.root.worldToLocal(pw.clone());
        out.eye = { behindPanel: local.z > pl.z + 0.2, abovePanel: local.y > pl.y, z: +local.z.toFixed(2), y: +local.y.toFixed(2), panelZ: +pl.z.toFixed(2) };
        // from the seat, in each aircraft: the nose propeller's spinner is behind the cowling and the panel (rays from
        // the eye to points over it meet something else drawn first), the propeller's blur disc isn't drawn, and nor is
        // the procedural cockpit
        out.seat = {};
        const T = await import("three"), rc = new T.Raycaster();
        const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
        for (const id of ["runner", "bush", "twin", "tide", "jet", "loop", "swift", "wind", "haul"]) {
            s.save.plane = id; s.spec(); s.dress(s.save.up); s.respawn(); s.setCam("cockpit", true); run(3);
            const R = s.AIR.rig, e = cam.getWorldPosition(new V()), o = { discs: R.props.every(p => !p.disc.visible), proc: !s.cockpit.visible, seen: [] };
            const meshes = []; R.root.traverse(m => { if (m.isMesh && shown(m) && !m.material.transparent) meshes.push(m); });
            if (R.props[0]?.side === "") {
                const sp = R.props[0].spinner, box = new T.Box3().setFromObject(sp, true), c = box.getCenter(new V());
                const pts = [c, ...[[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, -1, 0]].map(([x, y, z]) => c.clone().add(box.getSize(new V()).multiply(new V(x * 0.45, y * 0.45, z))))];
                for (const p of pts) {
                    const d = p.clone().sub(e).normalize(); rc.set(e, d); rc.far = e.distanceTo(p) + 0.5;
                    const first = rc.intersectObjects(meshes, false).find(h => h.object.material.side === T.DoubleSide || h.face.normal.clone().transformDirection(h.object.matrixWorld).dot(d) < 0);
                    if (first && (first.object === sp || first.object.parent === sp || /^(Spinner|Blades)/.test(first.object.name))) o.seen.push(first.object.name);
                    o.first = o.first || (first ? first.object.name : "nothing");
                }
            }
            out.seat[id] = o;
            // the Tide Runner's and the Jet Runner's cabins hold a 180 cm pilot (they are flown in VR too): rays from the eye to everything drawn, glass and all
            if (id === "tide" || id === "jet") {
                s.unbake(R.root);   // (the separate parts: rays against the merged, skinned ones take minutes)
                const all = [], side = new Map(); R.root.updateWorldMatrix(true, true);
                R.root.traverse(m => { if (m.isMesh && shown(m)) { all.push(m); if (!side.has(m.material)) { side.set(m.material, m.material.side); m.material.side = T.DoubleSide; } } });
                const E = R.root.worldToLocal(e.clone()), Q = R.root.getWorldQuaternion(new T.Quaternion());
                const gap = (p, d) => { rc.set(R.root.localToWorld(new V(...p)), new V(...d).normalize().applyQuaternion(Q)); rc.far = 30; const h = rc.intersectObjects(all, false)[0]; return h ? h.distance : 99; };
                const room = (dx, dz) => { let g = 9; for (let a = 0; a < 6.28; a += 0.4) for (let b = 0; b < 2; b += 0.25) { const d = [0.08 * Math.cos(a) * Math.sin(b), 0.12 * Math.cos(b), 0.125 * Math.sin(a) * Math.sin(b)]; g = Math.min(g, gap([E.x + dx, E.y, E.z + 0.045 + dz], d) - Math.hypot(...d)); } return g; };
                // (past the windscreen's glass: from the eye the first thing met that isn't glass)
                const solid = all.filter(m => !m.material.transparent); let down = 0;
                for (; down < 40; down += 0.5) { rc.set(R.root.localToWorld(E.clone()), new V(0, -Math.tan(down / 57.3), -1).normalize().applyQuaternion(Q)); rc.far = 30; if (rc.intersectObjects(solid, false).length) break; }
                (out.cabins = out.cabins || {})[id] = { roof: gap([E.x, E.y, E.z], [0, 1, 0]), side: gap([E.x, E.y, E.z], [-1, 0, 0]), elbow: gap([0, -0.05, -1], [1, 0, 0]) + gap([0, -0.05, -1], [-1, 0, 0]), upright: room(0, 0), left: room(-0.15, 0), right: room(0.15, 0), ahead: room(0, -0.15), down, stick: E.z - R.root.worldToLocal(new T.Box3().setFromObject(R.root.getObjectByName("StickL"), true).getCenter(new V())).z };
                side.forEach((v, m) => { m.side = v; });
                s.dress(s.save.up);
            }
        }
        s.setCam("chase", true);
        s.save.plane = keep; s.spec(); s.dress(s.save.up);
        return out;
    });
    for (const id of ["runner", "bush", "twin", "tide", "jet", "loop", "swift", "wind", "haul"]) {
        const o = ac[id], m = o.moved || {};
        check(`the ${id} model loads with every part`, o.loaded && o.missing.length === 0 && o.farMissing.length === 0 && o.counts.surfaces === 8 && o.counts.gear === 3 && o.counts.lights === 8 && o.counts.props === (id === "haul" ? 4 : id === "twin" ? 2 : id === "jet" ? 0 : 1) && o.panel && o.flown,
            o.loaded ? `${o.counts.surfaces} control surfaces, ${o.counts.props} propeller(s), ${o.counts.gear} gear legs, ${o.counts.lights} light anchors, ${o.counts.ups} upgrade parts; missing: ${[...o.missing, ...o.farMissing.map(x => "far " + x)].join(", ") || "none"}; instruments on the panel: ${o.panel}` : "didn't load");
        check(`the ${id} model's parts move`, o.loaded && m.ail && m.elev && m.rud && m.flap && m.spoil && m.leg && m.wheel && m.blur && m.strobes && m.beacon && m.lamps && m.props.join() === (id === "haul" ? "1,-1,1,-1" : id === "twin" ? "1,-1" : id === "jet" ? "" : "1"),
            `${JSON.stringify(m)}`);
        if (!["jet", "loop", "swift", "wind", "haul"].includes(id)) check(`the ${id} model's upgrade parts follow the levels`, o.loaded && o.ups0 === 0 && o.upsFull > 4 && !o.floats && o.bigWheels && o.navOut && o.tank1.length >= 1 && o.tank1.every(n => /^up_tank_1_/.test(n)),
            `${o.ups0} upgrade parts at level 0, ${o.upsFull} at full (floats hidden: ${!o.floats}, nav lights out at the new wing tips: ${o.navOut}); tanks level 1 shows ${o.tank1.join(", ")}`);
    }
    check("the models' tyres sit on the ground at rest", Object.values(ac.tyres).every(t => t.length === 3 && t.every(d => Math.abs(d) < 0.06)), Object.entries(ac.tyres).map(([k, t]) => `${k} ${t.join(", ")}`).join("; ") + " m from the physics' wheel contacts (right, left, nose)");
    for (const [id, name] of [["tide", "Tide"], ["jet", "Jet"]]) { const c = ac.cabins && ac.cabins[id], cm = v => (v * 100).toFixed(0);
        check(`a 180 cm pilot fits the ${name} Runner's cabin`, c && c.roof > 0.17 && c.side > 0.25 && c.elbow > 1.1 && c.down >= 13 && c.stick > (id === "jet" ? 0.3 : 0.45) && c.stick < 0.65 && [c.upright, c.left, c.right, c.ahead].every(g => g > 0.02),
            c && `over the eye ${cm(c.roof)} cm, beside it ${cm(c.side)}, ${cm(c.elbow)} between the sides at the elbows, stick ${cm(c.stick)} ahead; round the head ${cm(c.upright)} upright, ${cm(c.left)}, ${cm(c.right)} and ${cm(c.ahead)} leaning 15 cm left, right and ahead; clear view to ${c.down}° below the horizon`); }
    check("from the seat the spinner is hidden and no propeller disc hangs in the windscreen", Object.values(ac.seat).every(o => o.seen.length === 0 && o.discs && o.proc),
        Object.entries(ac.seat).map(([k, o]) => `${k}: ${o.seen.length ? "spinner seen" : o.first ? `spinner behind ${o.first}` : "propellers on the wings"}, disc ${o.discs ? "hidden" : "drawn"}, procedural cockpit ${o.proc ? "hidden" : "drawn"}`).join("; "));
    check("the cockpit camera sits behind the panel", ac.eye.behindPanel && ac.eye.abovePanel, `eye at y ${ac.eye.y}, z ${ac.eye.z} in the model; the panel at z ${ac.eye.panelZ}`);
    }

    if (section("content")) {
    // ---------- content, the fixed step, saves, assets and add-ons ----------
    // all the content in src/data/ passes its checks, and the checks do catch mistakes
    const content = await page.evaluate(async () => {
        const { validateContent, CONTENT, VERSIONS } = await import("/src/data/validate.js");
        const bad = JSON.parse(JSON.stringify(CONTENT));
        bad.aircraft.AIRCRAFT.bush.mass = -5; bad.upgrades.UPGRADES[0].looks.pop(); bad.weather.FORECAST.open[3][1] = 0.9;
        bad.missions.CRATE = 0; bad.pay.PAY.perKgKm = -1; bad.pay.LEVELS[4].mult = 1.2; bad.pay.LEVELS[1].mult = 1.1; bad.pay.DIFFICULTY.surface.grass = "lots"; bad.pay.LANDING.heavy = 2; bad.islands.TYPES.rocky.palette.lava = "#ff0000"; bad.scenery.FLORA[0].plants.palm_z = 1; bad.geo.DRAINAGE.fine = 6; bad.services.SERVICES.upgrades.needs = "spaceport"; bad.terrain.TIERS.balanced.cells = 24; bad.terrain.HEIGHT.home.cap = -10;
        bad.bases.FIXES[0].adds = "spaceport"; bad.bases.KINDS.hub = { demand: 1 }; bad.bases.REPOSITION.perKm = -1;
        bad.hull.HULLS.tide.hump = -1; bad.aircraft.AIRCRAFT.tide.without = ["wheels"];
        return { errs: validateContent(), caught: validateContent(bad), versions: VERSIONS };
    });
    check("the content checks pass", content.errs.length === 0, content.errs.join("; ") || `aircraft, upgrades, missions, pay, islands, weather, control profiles, services and the planet's geography all valid (versions ${Object.entries(content.versions).map(([k, v]) => k + " " + v).join(", ")})`);
    const want = ["aircraft.bush.mass", "hull.tide.hump", "aircraft.tide.without", "upgrades.engine.looks", "weather.FORECAST.open", "missions.CRATE", "pay.PAY.perKgKm", "pay.LEVELS.4.mult", "pay.LEVELS.1.mult", "pay.DIFFICULTY.surface.grass", "pay.LANDING.heavy", "islands.TYPES.rocky.palette.lava", "scenery.FLORA.beach palms.plants.palm_z", "geo.DRAINAGE.fine", "services.SERVICES.upgrades.needs", "terrain.TIERS.balanced.cells", "terrain.HEIGHT.home.cap", "bases.FIXES.hangar.adds", "bases.KINDS.hub.price", "bases.REPOSITION.perKm"];
    const missed = want.filter(w => !content.caught.some(e => e.startsWith(w)));
    check("the content checks catch mistakes", missed.length === 0, missed.length ? "missed " + missed.join(", ") : `${content.caught.length} problems found in a copy with twenty mistakes, six of them in the pay table and the crate, three in the airstrips' table`);
    }

    if (section("world")) {
    // ---------- the world's deterministic foundation (world/dmath.js, world/planet.js, world/ids.js) ----------
    // the maths, hashes, noise, streams, tile IDs and the home archipelago at known inputs: the same numbers in Node
    // and in the browser, and the same as the stored ones (tests/fixtures/determinism.json)
    const nodeProbe = (await import(url.pathToFileURL(path.join(ROOT, "tests/determinism-probe.js")).href)).probe();
    const pageProbe = await page.evaluate(async () => (await import("/tests/determinism-probe.js")).probe());
    check("the world's maths matches the stored values in Node", sameAs(nodeProbe, goldenObj), differ(J(nodeProbe), goldenObj) || `${golden.length} bytes of heights, hashes, noise, streams, tile IDs and strips, every bit the same`);
    check("the world's maths is the same in the browser as in Node", sameAs(pageProbe, nodeProbe) && sameAs(pageProbe, goldenObj), differ(J(pageProbe), J(nodeProbe)) || differ(J(pageProbe), goldenObj) || "Chromium and Node agree on every number, and with the stored values");
    // the strips: groundAt (what the wheels meet) is exactly the strip's own height all along every strip near home.
    // The islands loaded are those around the farthest one reached: reach the sixth for this, then go back
    const flat = await page.evaluate(() => {
        const s = window.__sky, bad = [], vis = s.save.visited; let n = 0;
        s.save.visited = [0, 1, 2, 3, 4, 5].map(k => s.island(k).rw.id); s.refreshLand();
        for (const is of s.land) { const rw = is.rw; if (!rw) continue;
            for (let i = 0; i <= 40; i++) for (const c of [-1, 0, 1]) { const f = i / 40 - 0.5, x = rw.x + rw.dx * rw.len * f + rw.dz * rw.hw * c, z = rw.z + rw.dz * rw.len * f - rw.dx * rw.hw * c; n++; if (s.groundAt(x, z) !== s.rwElevAt(rw, x, z)) { bad.push(`${rw.id} at ${f.toFixed(2)}`); break; } } }
        const ids = s.land.filter(is => is.rw).map(is => is.rw.id);
        s.save.visited = vis; s.refreshLand();
        return { n, bad, ids };
    });
    check("the strips are exactly flat under the wheels", flat.bad.length === 0 && flat.ids.length >= 8, flat.bad.join(", ") || `${flat.n} points on ${flat.ids.length} strips (${flat.ids.join(", ")}): groundAt is the strip's own height at every one`);

    // tiles: every neighbour's neighbour is the tile again, and the two meet at exactly the same points along their
    // shared edge, across the cube's edges too (all tiles to level 4, a sample at the levels the world uses)
    {
        const P = await import(url.pathToFileURL(path.join(ROOT, "src/world/planet.js")).href);
        const same = (a, b) => a.face === b.face && a.level === b.level && a.x === b.x && a.y === b.y;
        const EDGE = [[[1, 0], [1, 0.5], [1, 1]], [[0, 1], [0.5, 1], [1, 1]], [[0, 0], [0, 0.5], [0, 1]], [[0, 0], [0.5, 0], [1, 0]]];
        const RIM = [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]];
        const tiles = [];
        for (let L = 0; L <= 4; L++) for (let f = 0; f < 6; f++) for (let x = 0; x < 2 ** L; x++) for (let y = 0; y < 2 ** L; y++) tiles.push({ face: f, level: L, x, y });
        let q = 12345; const rnd = n => (q = (q * 1103515245 + 12345) % 2147483648) % n;
        for (const L of [9, 12, 22]) for (let i = 0; i < 600; i++) { const n = 2 ** L, edge = rnd(4), along = rnd(n), t = { face: rnd(6), level: L, x: rnd(n), y: rnd(n) }; if (i % 2) { if (edge < 2) t.x = edge ? n - 1 : 0; else t.y = edge === 3 ? n - 1 : 0; t[edge < 2 ? "y" : "x"] = along; } tiles.push(t); }
        const bad = []; let edges = 0, cross = 0;
        for (const t of tiles) {
            if (!same(P.decodeTile(P.encodeTile(t)), t) || !same(P.parseTileKey(P.tileKey(t)), t)) bad.push(`${P.tileKey(t)} does not round-trip`);
            P.neighbours(t).forEach((nb, d) => {
                edges++; if (nb.face !== t.face) cross++;
                if (!P.validTile(nb) || !P.neighbours(nb).some(b => same(b, t))) { bad.push(`${P.tileKey(t)} → ${P.tileKey(nb)} is one-way`); return; }
                const theirs = RIM.map(([fx, fy]) => P.tileToUnit(nb, fx, fy).join());
                for (const [fx, fy] of EDGE[d]) if (!theirs.includes(P.tileToUnit(t, fx, fy).join())) { bad.push(`${P.tileKey(t)} and ${P.tileKey(nb)} part at (${fx}, ${fy})`); break; }
            });
        }
        check("neighbouring tiles agree on their shared edges", bad.length === 0, bad.slice(0, 5).join("; ") || `${tiles.length} tiles, ${edges} edges (${cross} across cube edges): every neighbour points back and every shared corner and midpoint is the same point`);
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
    }

    if (section("menu")) {
    // the same in the real menu: an old player's save on first start, the slot buttons, Export and Import
    {
        const ctx = await browser.newContext({ acceptDownloads: true }), sp = await ctx.newPage(), perr = [];
        sp.on("pageerror", e => perr.push(e.message));
        await sp.addInitScript(t => {
            if (!sessionStorage.getItem("seeded")) { localStorage.setItem("skyrunner-islands-v1", t); sessionStorage.setItem("seeded", "1"); }
            window.requestAnimationFrame = cb => { window.__raf = cb; return 1; };
        }, v1text);
        const why = await openGame(sp, `http://localhost:${srv.address().port}/index.html?noenv`);
        if (why) { check("the menu's save slots", false, why); check("an old save resumes in the same place", false, why); check("Export and Import in the menu", false, why); }
        else {
            await sp.evaluate(() => window.__sky.ready);
            const ui = await sp.evaluate(() => {
                const s = () => window.__sky.save, $ = id => document.getElementById(id), sel = () => document.querySelector(".slot.sel").id;
                const out = { coins: s().coins, plane: s().plane, hand: s().hand, label: $("bSlot0").textContent, menu: $("pMenu").classList.contains("on") && !$("pLoad").classList.contains("on") };
                // the old save's island 4, with its cargo for island 6: the plane waits on the same strip, bound for the same one
                window.__raf(performance.now());
                const S = window.__sky, here = S.islandOf(s().at), rw = here.rw;
                out.place = { n: here.n, name: here.name, on: Math.hypot(S.st.pos.x - rw.x, S.st.pos.z - rw.z) < rw.len / 2, target: S.appr.n, reach: S.reach() };
                $("bSlot1").click(); out.other = { coins: s().coins, sel: sel(), hand: s().hand, label: $("bSlot1").textContent };
                $("bSlot0").click(); out.back = { coins: s().coins, sel: sel() };
                out.keys = Object.keys(localStorage).sort();
                return out;
            });
            const [dl] = await Promise.all([sp.waitForEvent("download"), sp.click("#bExport")]);
            const file = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
            file.save.coins = 4242;
            await sp.setInputFiles("#fImport", { name: "mine.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
            await sp.waitForFunction(() => document.getElementById("bImport").textContent.startsWith("Replace"), null, { polling: 100 });
            const asked = await sp.evaluate(() => window.__sky.save.coins);
            await sp.click("#bImport");
            const imp = await sp.evaluate(() => ({ coins: window.__sky.save.coins, label: document.getElementById("bSlot0").textContent, bak: JSON.parse(localStorage.getItem("skyrunner-v2-slot0.bak")).coins }));
            check("the menu's save slots", ui.coins === 1375 && ui.plane === "bush" && ui.menu && /6 islands · 1375 coins/.test(ui.label) && ui.other.coins === 0 && ui.other.sel === "bSlot1" && ui.other.hand === "left" && ui.back.coins === 1375 && ui.back.sel === "bSlot0" && ui.keys.includes("skyrunner-islands-v1") && ui.keys.includes("skyrunner-v2-slot0") && perr.length === 0,
                `an old save opens in slot 1 ("${ui.label}"); slot 2 is a new game with the same settings; back to slot 1 → ${ui.back.coins} coins${perr.length ? "; errors: " + perr.join(" | ") : ""}`);
            check("an old save resumes in the same place", ui.place.n === 4 && ui.place.on && ui.place.target === 6 && ui.place.reach === 5,
                `on ${ui.place.name}'s strip (island ${ui.place.n}), bound for island ${ui.place.target}, ${ui.place.reach + 1} islands reached`);
            check("Export and Import in the menu", file.game === "skyrunner" && file.version === 15 && file.save.at === "home.strip.04" && file.save.visited.includes("home.strip.05") && !("max" in file.save) && asked === 1375 && imp.coins === 4242 && imp.bak === 1375 && /4242/.test(imp.label),
                `exported ${dl.suggestedFilename()}; importing over a game asks first, then slot 1 has ${imp.coins} coins and its old game is the backup`);
        }
        await ctx.close();
    }
    }

    if (section("phone")) {
    // the map on a phone: discoveries survive a reload; in portrait the map pans with a finger, zooms with a pinch, and a
    // tap opens a place's panel as a bottom sheet; every control is a 44 px target inside the screen; in landscape the
    // panel moves to the side
    {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), mp = await ctx.newPage(), merr = [];
        mp.on("pageerror", e => merr.push(e.message));
        await mp.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        const url = `http://localhost:${srv.address().port}/index.html?noenv`;
        let why = await openGame(mp, url);
        if (!why) {
            await mp.evaluate(() => window.__sky.ready);
            await mp.evaluate(() => { const s = __sky, D = s.discovery; window.__raf(performance.now()); D.raise(s.save, "home.island.01", D.CHARTED); D.raise(s.save, "home.easy.00", D.SIGHTED); s.saves.persist(s.save); });
            await mp.reload({ waitUntil: "commit" });
            why = await openGame(mp, url) ;
        }
        if (why) { check("discoveries survive a reload", false, why); check("the map works by touch on a phone", false, why); }
        else {
            await mp.evaluate(() => window.__sky.ready);
            const ph = await mp.evaluate(() => {
                const s = __sky, sv = s.save, D = s.discovery, $ = id => document.getElementById(id), out = {};
                window.__raf(performance.now());
                out.kept = [D.level(sv, "home.island.01"), D.level(sv, "home.easy.00"), D.level(sv, "home.island.02")].join();
                s.respawn(); s.arrive(); s.map.hub();
                const cv = $("mapc"), r = cv.getBoundingClientRect(), A = s.atlas;
                const fire = (type, id, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", isPrimary: id === 1, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true }));
                const v0 = { ...A.view };
                // one finger drags the map 120 px right and 80 px down: the world under it follows
                fire("pointerdown", 1, 200, 400); for (let i = 1; i <= 6; i++) fire("pointermove", 1, 200 + i * 20, 400 + i * 80 / 6); fire("pointerup", 1, 320, 480);
                out.pan = { dx: Math.round((v0.cx - A.view.cx) * A.view.k), dz: Math.round((v0.cz - A.view.cz) * A.view.k), sel: A.sel };
                // two fingers spread from 100 to 250 px apart: zoomed in 2.5 times
                const k0 = A.view.k;
                fire("pointerdown", 1, 145, 420); fire("pointerdown", 2, 245, 420);
                for (let i = 1; i <= 5; i++) { fire("pointermove", 1, 145 - i * 15, 420); fire("pointermove", 2, 245 + i * 15, 420); }
                fire("pointerup", 2, 320, 420); fire("pointerup", 1, 70, 420);
                out.pinch = A.view.k / k0;
                // a tap on Gull Rock opens its panel as a bottom sheet
                s.map.close(); s.map.hub();
                const pk = A.picks.find(q => q.id === "home.island.01");
                fire("pointerdown", 1, pk.x, pk.y); fire("pointerup", 1, pk.x, pk.y);
                const sh = $("mapSheet").getBoundingClientRect();
                out.tap = { sel: A.sel, sheet: !$("mapSheet").hidden, bottom: Math.round(sh.bottom), top: Math.round(sh.top), width: Math.round(sh.width), text: $("mapSheet").textContent.slice(0, 40) };
                // every visible control: at least 44 px each way and inside the screen
                const small = [], outside = [];
                for (const b of $("pMap").querySelectorAll("button, input, label")) {
                    const q = b.getBoundingClientRect(); if (!q.width || getComputedStyle(b).visibility === "hidden") continue;
                    if (b.tagName === "INPUT") continue;
                    if (q.width < 44 || q.height < 44) small.push(`${b.id || b.textContent.trim().slice(0, 16)} ${Math.round(q.width)}×${Math.round(q.height)}`);
                    if (q.left < 0 || q.top < 0 || q.right > innerWidth + 0.5 || q.bottom > innerHeight + 0.5) outside.push(b.id || b.textContent.trim().slice(0, 16));
                }
                $("mapLayersBtn").click();
                for (const b of $("mapLayers").querySelectorAll("label")) { const q = b.getBoundingClientRect(); if (q.height < 44) small.push(`layer ${b.textContent.slice(0, 12)} ${Math.round(q.height)}`); }
                $("mapLayersBtn").click();
                out.small = small; out.outside = outside;
                return out;
            });
            await mp.setViewportSize({ width: 844, height: 390 });
            const land = await mp.evaluate(() => { const $ = id => document.getElementById(id), sh = $("mapSheet").getBoundingClientRect(), z = $("mapZoom").getBoundingClientRect(); return { width: Math.round(sh.width), right: Math.round(sh.right), height: Math.round(sh.height), overlap: z.right > sh.left && z.left < sh.right && z.bottom > sh.top, open: __sky.atlas.open }; });
            await mp.evaluate(() => __sky.map.close());
            // the phone's flight UI, on its side: the few numbers, the rest a tap away; every control a 44 px target
            // inside the screen; an old custom layout (its keys: thr, btns, rud, pad) still places the new controls; on
            // final a short line of cues, not a paragraph
            const ui = await mp.evaluate(() => {
                const s = __sky, sv = s.save, st = s.st, $ = id => document.getElementById(id), out = {}, shown = el => getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden";
                const frame = () => window.__raf(performance.now() + (out.f = (out.f || 0) + 1) * 16);
                s.respawn(); for (let i = 0; i < 12; i++) frame();
                out.more = shown($("more")); $("strip").click(); out.moreOpen = shown($("more")); $("strip").click();
                out.warn = shown($("warn"));
                const small = [], outside = [];
                for (const id of ["thr", "rud", "pause", "bCam", "strip"]) {
                    const q = $(id).getBoundingClientRect();
                    if (q.width < 44 || q.height < 44) small.push(`${id} ${Math.round(q.width)}×${Math.round(q.height)}`);
                    if (q.left < 0 || q.top < 0 || q.right > innerWidth + 0.5 || q.bottom > innerHeight + 0.5) outside.push(id);
                }
                out.small = small; out.outside = outside;
                // the brake button: on the wheels a round target of 60 px or more clear of the throttle and the yaw bar, on for as
                // long as it is held; gone up high; placed by the touch layout like the others
                const bb = $("bBrake"), box = () => bb.getBoundingClientRect(), over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
                const press = t => bb.dispatchEvent(new PointerEvent(t, { pointerId: 9, bubbles: true, cancelable: true }));
                const q = box(); out.brake = { shown: shown(bb), w: q.width, h: q.height, clear: !over(q, $("thr").getBoundingClientRect()) && !over(q, $("rud").getBoundingClientRect()), in: q.left >= 0 && q.right <= innerWidth && q.bottom <= innerHeight };
                st.thr = 0.5; for (let i = 0; i < 10; i++) frame(); press("pointerdown"); for (let i = 0; i < 10; i++) frame(); out.brake.on = st.brake; press("pointerup"); for (let i = 0; i < 10; i++) frame(); out.brake.off = !st.brake;
                st.pos.y += 200; st.airT = 10; st.wheels = 0; st.parked = false; for (let i = 0; i < 8; i++) frame(); out.brake.high = !shown(bb);
                const k0 = `${innerWidth >= innerHeight ? "landscape" : "portrait"}-${sv.hand === "left" ? "left" : "right"}`, was = JSON.stringify(sv.input.layout || {});
                s.respawn(); for (let i = 0; i < 10; i++) frame(); const at = box().left; sv.input.layout = { [k0]: { bBrake: { dx: 0.05, dy: 0, s: 1 } } }; s.applyLayout(); out.brake.moved = Math.round(box().left - at) === Math.round(0.05 * innerWidth);
                sv.input.layout = JSON.parse(was); s.applyLayout(); s.respawn(); for (let i = 0; i < 10; i++) frame();
                // Arcade: a throttle, the yaw bar and the stick, no flaps or brakes anywhere; Pilot adds the trim
                out.arcade = !$("bFlap") && shown($("rud")) && !shown($("btns")) && !!$("brklab");
                const prof = sv.profile; sv.profile = "pilot"; document.body.classList.add("manual");
                out.pilot = ["rud", "bTrimUp", "bTrimDn"].every(id => { const q = $(id).getBoundingClientRect(); return q.width >= 44 && q.height >= 44 && q.left >= 0 && q.bottom <= innerHeight; });
                const key = `${innerWidth >= innerHeight ? "landscape" : "portrait"}-${sv.hand === "left" ? "left" : "right"}`, keep = JSON.stringify(sv.input.layout || {});
                const r0 = { btns: $("btns").getBoundingClientRect(), rud: $("rud").getBoundingClientRect() };
                sv.input.layout = { [key]: { btns: { dx: 0.05, dy: -0.1, s: 1.2 }, rud: { dx: 0.02, dy: 0, s: 1 }, pad: { x: 0.55, y: 0.3, w: 0.4, h: 0.6 } } };
                s.applyLayout();
                const r1 = { btns: $("btns").getBoundingClientRect(), rud: $("rud").getBoundingClientRect(), pad: $("pad").getBoundingClientRect() };
                out.layout = { btns: Math.round(r1.btns.left - r0.btns.left) === Math.round(0.05 * innerWidth) && r1.btns.width > r0.btns.width * 1.15, rud: Math.round(r1.rud.left - r0.rud.left) === Math.round(0.02 * innerWidth), pad: Math.abs(r1.pad.left - 0.55 * innerWidth) < 1 };
                sv.input.layout = JSON.parse(keep); s.applyLayout(); sv.profile = prof; document.body.classList.remove("manual");
                // on final for the next strip, 1.5 km out: the cue line, short
                const tg = s.target(), rw = tg.rw, sg = s.appr.s, Lx = rw.dx * sg, Lz = rw.dz * sg, a = -rw.len / 2 - 1400, h = Math.atan2(-Lx, -Lz);
                st.pos.set(rw.x + Lx * a, Math.max(0, s.groundAt(rw.x, rw.z)) + 80, rw.z + Lz * a); st.q.set(0, Math.sin(h / 2), 0, Math.cos(h / 2));
                st.vel.set(Lx, -0.07, Lz).setLength(34); st.w.set(0, 0, 0); st.thr = st.rpm = 0.35; st.parked = false; st.wheels = 0; st.ias = 34;
                for (let i = 0; i < 260; i++) s.tick(1 / 60);
                for (let i = 0; i < 10; i++) frame();
                out.cue = { on: shown($("cue")), text: $("cue").textContent, near: document.body.classList.contains("near") };
                s.respawn(); for (let i = 0; i < 10; i++) frame();
                out.cue.after = shown($("cue"));
                return out;
            });
            { const b = ui.brake; check("the phone's brake button is there on the ground, held to brake, and clear of the other controls", b.shown && b.w >= 60 && b.h >= 60 && b.clear && b.in && b.on && b.off && b.high && b.moved, JSON.stringify(b)); }
            check("discoveries survive a reload", ph.kept === "2,1,0", `after a reload Gull Rock is charted, the first easy island sighted, Palmera unknown: ${ph.kept}`);
            check("the map works by touch on a phone", Math.abs(ph.pan.dx - 120) <= 2 && Math.abs(ph.pan.dz - 80) <= 2 && !ph.pan.sel && Math.abs(ph.pinch - 2.5) < 0.05 && ph.tap.sel === "home.island.01" && ph.tap.sheet && ph.tap.bottom <= 844 && ph.tap.top > 844 * 0.4 && ph.tap.width === 390
                && ph.small.length === 0 && ph.outside.length === 0 && land.open && land.width < 844 * 0.5 && land.right <= 844 && !land.overlap && merr.length === 0,
                `drag moved the map ${ph.pan.dx}, ${ph.pan.dz} px (no tap); pinch zoomed ${ph.pinch.toFixed(2)}×; a tap opened "${ph.tap.text}…" as a sheet from ${ph.tap.top} to ${ph.tap.bottom} px; ${ph.small.length ? "small: " + ph.small.join(", ") : "every control 44 px or more"}${ph.outside.length ? "; off screen: " + ph.outside.join(", ") : ""}; landscape: a ${land.width} px side panel, zoom buttons clear of it${merr.length ? "; errors: " + merr.join(" | ") : ""}`);
            check("the phone's flight UI is short, a tap opens the rest, and old layouts still fit", !ui.more && ui.moreOpen && !ui.warn && ui.small.length === 0 && ui.outside.length === 0 && ui.arcade && ui.pilot && ui.layout.btns && ui.layout.rud && ui.layout.pad
                && ui.cue.on && /^RWY \d\d/.test(ui.cue.text) && /fly \d+ kt/.test(ui.cue.text) && ui.cue.text.length < 110 && ui.cue.near && !ui.cue.after,
                `instruments ${ui.more ? "open" : "closed"}, open on a tap ${ui.moreOpen}; no warning ${!ui.warn}; ${ui.small.length ? "small: " + ui.small.join(", ") : "every control 44 px or more"}${ui.outside.length ? "; off screen: " + ui.outside.join(", ") : ""}; throttle, yaw bar and stick alone in Arcade ${ui.arcade}, yaw bar and trim in Pilot ${ui.pilot}; an old layout moves the trim ${ui.layout.btns}, the yaw bar ${ui.layout.rud}, the stick zone ${ui.layout.pad}; on final "${ui.cue.text}", the approach map shown ${ui.cue.near}; gone after a respawn ${!ui.cue.after}`);
        }
        await ctx.close();
    }
    }

    if (section("nomodels")) {
    // the aircraft models fail to download: the game starts with the procedural plane, which flies and is dressed
    {
        // no service worker here: on a busy PC it had the page before the models were asked for, and its own fetches get past
        // the page's route
        const fctx = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: "block" }), fp = await fctx.newPage(), ferr = [];
        fp.on("pageerror", e => ferr.push(e.message));
        await fp.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        await fp.route(/\/assets\/aircraft\/.*\.glb(\?|$)/, r => r.abort());
        // (what the pages before asked of the graphics card is done first: without a card this page once did not open in its two minutes)
        await page.evaluate(async () => { await (await import("/src/render/graphics.js")).renderer.backend.device.queue.onSubmittedWorkDone(); });
        const why = await openGame(fp, `http://localhost:${srv.address().port}/index.html?noenv`);
        if (why) check("without the aircraft models the procedural plane flies", false, why);
        else {
            const fb = await fp.evaluate(async () => {
                const s = window.__sky; await s.ready;
                const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
                const LV = { engine: 2, tank: 1, eff: 1, wing: 2, gear: 1, hold: 1 };
                run(2); s.respawn(); s.dress(LV); run(3);
                let meshes = 0; s.modelRoot().traverse(o => { if (o.isMesh) meshes++; });
                s.setCam("cockpit", true); run(2); const cockpit = s.cockpit.visible; s.setCam("chase", true);
                for (let i = 0; i < 60; i++) s.tick(1 / 60);
                run(2);
                // the flying boat has a likeness of its own: shown, batched, flown, with its wheels, wings and water rudder moving
                const keepP = s.save.plane; s.save.plane = "tide"; s.spec(); s.dress(); s.respawn(); run(3);
                const B = s.boat, q = () => { const o = []; B.traverse(x => { if (x.userData.fold) o.push(x.quaternion.toArray()); }); return JSON.stringify(o); }; let draws = 0;
                B.traverse(o => { if (o.isMesh && o.layers.mask) { for (let q = o; q; q = q.parent) if (!q.visible) return; draws++; } });
                s.poseAircraft(s.REST, 0); const q0 = q(); s.poseAircraft({ ...s.REST, gear: 0, fold: 1 }, 0); const q1 = q(); s.poseAircraft(s.REST, 0);
                s.setCam("cockpit", true); run(2); const seat = B.visible && !s.cockpit.visible; s.setCam("chase", true); run(2);
                const tide = { shown: s.modelRoot() === B && B.visible, moves: q0 !== q1, draws, seat, state: s.state };
                // and so has the jet
                s.save.plane = "jet"; s.spec(); s.dress(); s.respawn(); run(3); const JB = s.jetBody, jq = () => { const o = []; JB.traverse(x => { if (x.userData.fold) o.push(x.quaternion.toArray()); }); return JSON.stringify(o); };
                s.poseAircraft(s.REST, 0); const j0 = jq(); s.poseAircraft({ ...s.REST, gear: 0 }, 0); const jet = { shown: s.modelRoot() === JB && JB.visible, moves: j0 !== jq(), draws: 0, state: s.state };
                JB.traverse(o => { if (o.isMesh && o.layers.mask) { for (let q = o; q; q = q.parent) if (!q.visible) return; jet.draws++; } }); s.setCam("cockpit", true); run(2); jet.seat = JB.visible && !s.cockpit.visible && !s.boat.visible; s.setCam("chase", true); run(2);
                // and the Loop Runner
                s.save.plane = "loop"; s.spec(); s.dress(); s.respawn(); run(3); const LB = s.likeness, loop = { shown: s.modelRoot() === LB && LB.visible, draws: 0, state: s.state }; LB.traverse(o => { if (o.isMesh && o.layers.mask) { for (let q = o; q; q = q.parent) if (!q.visible) return; loop.draws++; } });
                // and the Swift Runner, its wheels folding
                s.save.plane = "swift"; s.spec(); s.dress(); s.respawn(); run(3); const swift = { shown: s.modelRoot() === LB && LB.visible, state: s.state }, lq = () => { const o = []; LB.traverse(x => { if (x.userData.fold) o.push(x.quaternion.toArray()); }); return JSON.stringify(o); };
                s.poseAircraft(s.REST, 0); const l0 = lq(); s.poseAircraft({ ...s.REST, gear: 0 }, 0); swift.moves = l0 !== lq();
                // and the Wind Runner, its propeller folding
                s.save.plane = "wind"; s.spec(); s.dress(); s.respawn(); run(3); const wind = { shown: s.modelRoot() === LB && LB.visible, state: s.state }, wq = () => { const o = []; LB.traverse(x => { if (x.userData.turn) o.push(x.quaternion.toArray()); }); return JSON.stringify(o); };
                s.poseAircraft(s.REST, 0); const w0 = wq(); s.poseAircraft({ ...s.REST, furl: 1 }, 0); wind.moves = w0 !== wq();
                s.save.plane = "haul"; s.spec(); s.dress(); s.respawn(); run(3); const haul = { shown: s.modelRoot() === LB && LB.visible, state: s.state };
                s.save.plane = keepP; s.spec(); s.dress(); s.respawn(); run(1); tide.gone = !B.visible; jet.gone = !JB.visible; loop.gone = !LB.visible;
                return { tide, jet, loop, swift, wind, haul, rig: !!s.AIR.rig, failed: s.loading.failed.slice(), root: s.modelRoot() !== s.plane && s.modelRoot().visible, meshes, cockpit, state: s.state, post: s.POST.on && !s.POST.failed };
            });
            check("without its model the flying boat has a likeness made in code", fb.tide.shown && fb.tide.moves && fb.tide.seat && fb.tide.gone && fb.tide.draws < 60 && fb.tide.state === "fly", JSON.stringify(fb.tide));
            check("without its model the jet has a likeness made in code", fb.jet.shown && fb.jet.moves && fb.jet.seat && fb.jet.gone && fb.jet.draws < 60 && fb.jet.state === "fly", JSON.stringify(fb.jet));
            check("without its model the Loop Runner has a likeness made in code", fb.loop.shown && fb.loop.gone && fb.loop.draws < 60 && fb.loop.state === "fly", JSON.stringify(fb.loop));
            check("without its model the Swift Runner has a likeness made in code", fb.swift.shown && fb.swift.moves && fb.swift.state === "fly", JSON.stringify(fb.swift));
            check("without its model the Wind Runner has a likeness made in code", fb.wind.shown && fb.wind.moves && fb.wind.state === "fly", JSON.stringify(fb.wind));
            check("without its model the Haul Runner has a likeness made in code", fb.haul.shown && fb.haul.state === "fly", JSON.stringify(fb.haul));
            check("without the aircraft models the procedural plane flies", !fb.rig && fb.root && fb.meshes > 20 && fb.cockpit && fb.state === "fly" && fb.post && ferr.length === 0,
                `models: ${fb.rig ? "loaded?" : "none"} (failed: ${fb.failed.join(", ") || "none listed"}); the procedural plane shows with ${fb.meshes} meshes, its cockpit in the cockpit view; ${fb.state}${ferr.length ? "; errors: " + ferr.join(" | ") : ""}`);
        }
        await fctx.close();
    }
    }

    if (section("settlements")) {
    // ---------- step 5a-5: settlements and airfields on generated land (world/sites.js, world/fields.js) ----------
    {
        const imp = f => import(url.pathToFileURL(path.join(ROOT, f)).href);
        const [Si, H, P, Ids, T, { TIERS: STT, STRIP: SS }] = await Promise.all(["src/world/sites.js", "src/world/height.js", "src/world/planet.js", "src/world/ids.js", "src/world/tilegen.js", "src/data/settlements.js"].map(imp));
        // the mainland's gateway (the ferry's strip from Home Key) and the settlements in the 14 × 14 cells round it
        const F = P.homeFrame, g = Si.gateway(F.anchor, F.north, F.east), c0 = g && Si.cellOf(g.site.u), area = [];
        if (g) for (let dy = -7; dy < 7; dy++) for (let dx = -7; dx < 7; dx++) { const s = Si.site(c0.face, c0.x + dx, c0.y + dy); if (s) area.push(s); }
        const sig = s => [s.key, s.id, s.strip, s.name, s.tier, s.family, s.rw.len, s.rw.surf, s.rw.elev, s.rw.slope, +s.rw.dx.toFixed(9), s.houses];
        const tiers = {}; area.forEach(s => tiers[s.tier] = (tiers[s.tier] || 0) + 1);
        // the same settlements, in the same places with the same strips, in Node and in the browser, worked out here or in
        // a worker; their IDs are the cell's and resolve to the place in the game
        const br = await page.evaluate(async ([face, x0, y0]) => {
            const S = await import("/src/world/sites.js"), out = { main: [], worker: [] }, s = __sky;
            const sig = s => [s.key, s.id, s.strip, s.name, s.tier, s.family, s.rw.len, s.rw.surf, s.rw.elev, s.rw.slope, +s.rw.dx.toFixed(9), s.houses];
            for (let dy = -7; dy < 7; dy++) for (let dx = -7; dx < 7; dx++) { const r = S.site(face, x0 + dx, y0 + dy); if (r) out.main.push(sig(r)); }
            const w = new Worker("/src/world/tileworker.js", { type: "module" });
            const m = await new Promise(ok => { w.onmessage = e => ok(e.data); w.postMessage({ id: 1, near: [S.site(face, x0, y0).u, 85] }); });
            w.terminate();
            const got = new Map(m.sites.filter(([, r]) => r).map(([k, r]) => [k, r]));
            for (let dy = -7; dy < 7; dy++) for (let dx = -7; dx < 7; dx++) { const r = got.get(S.cellKey(face, x0 + dx, y0 + dy)); if (r) out.worker.push(sig(r)); }
            out.resolve = out.main.every(r => { const is = s.islandOf(r[2]); return is.id === r[1] && is.rw.id === r[2] && is.gen; });
            return out;
        }, [c0 ? c0.face : 0, c0 ? c0.x : 0, c0 ? c0.y : 0]);
        const node = area.map(sig), idsOk = area.every(s => s.id === `gen.${s.face}.${s.x}.${s.y}` && s.strip === s.id + ".strip" && Ids.ID_RE.test(s.strip) && (p => p && p.face === s.face && p.x === s.x && p.y === s.y)(Ids.parseGen(s.strip)));
        const sameMain = JSON.stringify(node) === JSON.stringify(br.main), sameWorker = JSON.stringify(node) === JSON.stringify(br.worker);
        check("settlements are placed the same everywhere", g && area.length > 40 && Object.keys(tiers).length >= 4 && sameMain && sameWorker && idsOk && br.resolve,
            g ? `the gateway ${g.site.name} (${g.site.tier}) ${g.km.toFixed(0)} km from Home Key; ${area.length} settlements in 196 cells round it (${Object.entries(tiers).map(([k, v]) => `${v} ${k}`).join(", ")}); the same in the browser: ${sameMain} (${br.main.length}), in a worker: ${sameWorker} (${br.worker.length}); IDs gen.F.X.Y: ${idsOk}, resolve in the game: ${br.resolve}` : "no gateway");
        // the strip is flat where the wheels meet it: the ground under it is its plane, in Node and in a tile made by the
        // worker and on the main thread, vertex for vertex
        let worst = 0, n = 0;
        for (const s of area) {
            const Fr = Si.frameOf(s), rw = s.rw;
            for (let i = 0; i <= 10; i++) for (const c of [-1, -0.5, 0, 0.5, 1]) {
                const a = (i / 10 - 0.5) * rw.len, cc = c * rw.hw, p = Fr.toUnit(a * rw.dx + cc * rw.dz, a * rw.dz - cc * rw.dx);
                worst = Math.max(worst, Math.abs(H.surfaceAt(p) - (rw.elev + rw.slope * a)), Math.abs(H.groundHeight(p) - (rw.elev + rw.slope * a))); n++;
            }
        }
        const big = area.find(s => s.tier === "town" || s.tier === "port" || s.tier === "hub") || area[0], tl = P.unitToTile(big.u, 13).tile;
        const nodeTile = T.buildTile(tl, 32), inStrip = [];
        for (let v = 0; v < 33 * 33; v++) { const p = [nodeTile.c[0] + nodeTile.pos[v * 3], nodeTile.c[1] + nodeTile.pos[v * 3 + 1], nodeTile.c[2] + nodeTile.pos[v * 3 + 2]], [a, c] = Si.onStrip(big, p); if (Math.abs(a) < big.rw.len / 2 && Math.abs(c) < big.rw.hw) inStrip.push(Math.abs(nodeTile.h[v] - (big.rw.elev + big.rw.slope * a))); }
        const tb = await page.evaluate(async t => {
            const T = await import("/src/world/tilegen.js"), main = T.buildTile(t, 32);
            const w = new Worker("/src/world/tileworker.js", { type: "module" });
            const m = await new Promise(ok => { w.onmessage = e => ok(e.data); w.postMessage({ id: 1, tile: t, N: 32, props: false }); });
            w.terminate();
            return { main: Array.from(main.h), worker: Array.from(m.h) };
        }, tl);
        const tileSame = JSON.stringify(tb.main) === JSON.stringify(tb.worker) && JSON.stringify(tb.main) === JSON.stringify(Array.from(nodeTile.h));
        // nothing grows on a generated strip, its apron and margins, in its approaches or among its houses: not the
        // plants, rocks or undergrowth of the settlement's tiles round it (world/tilegen.js, sites.js clearAt)
        {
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
        check("generated strips are flat where the wheels meet them", worst < 0.01 && inStrip.length > 4 && Math.max(...inStrip) < 0.01 && tileSame,
            `${n} points on ${area.length} strips: the ground at most ${(worst * 1000).toFixed(2)} mm off the strip's plane; ${big.name}'s tile: ${inStrip.length} vertices on the strip within ${(Math.max(...inStrip) * 1000).toFixed(2)} mm; the tile made by the worker, the page and Node the same: ${tileSame}`);
        // every strip can be flown from by the starting aircraft, light, either way (uphill the worse), with a margin
        const lf = await page.evaluate(sites => {
            // the starting aircraft with no upgrades
            const s = __sky, out = { worst: 0, bad: [] }, keep = { up: { ...s.save.up }, plane: s.save.plane };
            for (const k in s.save.up) s.save.up[k] = 0;
            s.save.plane = "runner"; s.spec();
            const mass = s.AC[s.save.plane].mass;
            for (const [id, len, surf, slope] of sites) {
                const roll = (s.SURF[surf] || s.SURF.paved).roll, run = s.runEstimate(mass, roll, Math.abs(slope));
                const r = run / len; out.worst = Math.max(out.worst, r);
                if (run * 1.5 > len) out.bad.push(`${id} ${len} m ${surf}: ${Math.round(run)} m`);
            }
            Object.assign(s.save.up, keep.up); s.save.plane = keep.plane; s.spec();
            return out;
        }, area.map(s => [s.id, s.rw.len, s.rw.surf, s.rw.slope]));
        check("every generated strip suits the starting aircraft, light", lf.bad.length === 0 && lf.worst > 0,
            lf.bad.length ? lf.bad.join("; ") : `${area.length} strips: the longest take-off run light is ${(lf.worst * 100).toFixed(0)}% of the strip's length (a 1.5× margin wanted); the shortest strip ${Math.min(...area.map(s => s.rw.len))} m`);
        check("the strips' surfaces and sizes follow the settlement", area.every(s => STT[s.tier].surfaces[s.family] === s.rw.surf && s.rw.len >= STT[s.tier].strip.len[0] && s.rw.len <= STT[s.tier].strip.len[1] && Math.abs(s.rw.slope) <= SS.maxSlope + 1e-9),
            [...new Set(area.map(s => `${s.tier}/${s.family}: ${s.rw.surf}`))].slice(0, 8).join(", "));

        // the ferry, the generated strip as a real landing place, discovery's four states there, and a delivery's pay
        const gf = await page.evaluate(async () => {
            const s = __sky, W = s.world, sv = s.save, D = s.discovery, out = {}, $ = id => document.getElementById(id);
            const keep = JSON.parse(JSON.stringify({ places: sv.places, leads: sv.leads, visited: sv.visited, at: sv.at, job: sv.job, dest: sv.dest, coins: sv.coins, trips: sv.trips }));
            const gw = await W.fields.gateway();
            s.hub.open("home.strip.00", "missions");
            out.ferryRow = !!document.querySelector(`[data-ferry="${gw.rw.id}"]`);
            document.querySelector(`[data-ferry="${gw.rw.id}"]`).click();
            out.after = { at: sv.at, state: s.state, visited: D.level(sv, gw.id), sub: $("hSub").textContent, leads: sv.leads.filter(l => /^gen\./.test(l.id)).length, home: !!document.querySelector('[data-ferry="home.strip.00"]'), noHome: !document.querySelector('[data-go="home.strip.00"]') };
            // on the strip: the plane stands on it in the strip's own frame, the ground and the surface the generated one's
            s.respawn();
            for (let i = 0; i < 120; i++) s.tick(1 / 60);
            const L = W.fields.live(gw), rw = L.rw;
            out.stand = { home: W.atHome(), y: s.st.pos.y - rw.elev, under: s.hub.parkedOn() && s.hub.parkedOn().id, surf: s.surfaceAt(s.st.pos.x, s.st.pos.z).name, built: W.fields.info().near.map(n => n.id).includes(gw.id) };
            // land on it: from 6 m over the threshold, a gentle sink, wings level, speed held; then stop and open the hub
            const bank = () => { const q = s.st.q, r = { x: 1 - 2 * (q.y * q.y + q.z * q.z), y: 2 * (q.x * q.y + q.w * q.z) }; return Math.asin(Math.max(-1, Math.min(1, r.y))); };
            s.setWind(0); s.setWeather("calm");
            const fx = rw.dx, fz = rw.dz, gs = 31;
            s.st.pos.set(rw.x - fx * (rw.len / 2 - 60), rw.elev + 1.55 + 6, rw.z - fz * (rw.len / 2 - 60));
            s.st.vel.set(fx * gs, -1, fz * gs); s.st.q.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-fx, -fz));
            s.st.w.set(0, 0, 0); s.st.airT = 10; s.st.wheels = 0; s.st.parked = false; s.st.flaps = 2; s.st.flapPos = 2; s.st.thr = s.st.rpm = 0.3;
            let touched = false, land = null;
            for (let t = 0; t < 40; t += 1 / 60) {
                if (s.st.wheels === 0) {
                    s.stick.y = Math.max(-1, Math.min(1, -0.5 * (s.st.vel.y + 1.1) - 1.2 * s.st.w.x + 0.1));
                    s.stick.x = Math.max(-1, Math.min(1, -3 * bank() + 0.8 * s.st.w.z));
                    s.st.thr = Math.max(0, Math.min(1, 0.3 + 0.08 * (gs - Math.hypot(s.st.vel.x, s.st.vel.z))));
                } else { s.stick.y = 0; s.stick.x = 0; s.st.thr = 0; braking(true); }
                s.tick(1 / 60);
                if (s.state !== "fly") break;
                if (s.st.wheels > 0 && !touched) { touched = true; land = { heavy: s.st.lastHeavy, under: !!s.hub.parkedOn || true }; }
                if (touched && s.st.vel.length() < 0.5) break;
            }
            braking(false); s.stick.x = s.stick.y = 0;
            out.land = { state: s.state, touched, heavy: land && land.heavy, stopped: s.st.vel.length() < 0.5 || s.state === "hangar", speed: s.st.vel.length(), on: (s.hub.parkedOn() || {}).id || null };
            // discovery there: an unknown settlement nearby is sighted from the air, charted by a low pass, visited by landing
            const near = W.fields.FD.list.find(p => p !== gw && D.level(sv, p.id) === D.UNKNOWN) || W.fields.FD.list.find(p => p !== gw);
            out.near = near && near.id;
            if (near) {
                delete sv.places[near.id]; sv.leads = sv.leads.filter(l => l.id !== near.id);
                const seq = [D.level(sv, near.id)], live = {};
                D.survey(sv, live, { x: near.x + near.R + 2500, y: 600, z: near.z }, {}, D.CADENCE || 0.5); seq.push(D.level(sv, near.id));
                for (let i = 0; i < 40; i++) D.survey(sv, live, { x: near.rw.x, y: 80, z: near.rw.z }, {}, 0.5);
                seq.push(D.level(sv, near.id));
                s.arrive(near.rw.id); seq.push(D.level(sv, near.id));
                out.seq = seq; out.arrivedAt = sv.at; out.lines = s.arrival.lines.map(l => l[0]);
                // a delivery from the gateway to it: on the Fly to list with distance, difficulty and pay; the pay by the
                // great circle between them
                sv.at = gw.rw.id; s.hub.open(gw.rw.id, "missions");
                const row = document.querySelector(`[data-go="${near.rw.id}"]`);
                out.row = row && row.textContent;
                s.delivery.go(near.rw.id); s.delivery.load(2);
                const q = s.delivery.payFor(gw, near, 2), gc = Math.acos(Math.min(1, gw.u[0] * near.u[0] + gw.u[1] * near.u[1] + gw.u[2] * near.u[2])) * W.RADIUS / 1000;
                out.pay = { total: q.total, km: q.km, gc, job: sv.job && sv.job.pay, diff: s.delivery.difficulty(near).level };
                out.target = s.target().id;
            }
            // back home by the ferry
            s.hub.open(sv.at, "missions"); document.querySelector('[data-ferry="home.strip.00"]').click();
            out.home = { at: sv.at, frame: W.atHome() };
            Object.assign(sv, keep); s.respawn();
            return out;
        });
        check("the ferry carries the aircraft to the mainland and back", gf.ferryRow && gf.after.at.startsWith("gen.") && gf.after.state === "hangar" && gf.after.visited === 3 && gf.after.leads > 0 && gf.after.home && gf.after.noHome && gf.home.at === "home.strip.00",
            `Home Key's Fly to offers it; at ${gf.after.at}: "${gf.after.sub}", visited, ${gf.after.leads} settlements rumoured, Home Key not a delivery, the ferry back offered; back at ${gf.home.at}`);
        check("the aircraft stands and lands on a generated strip", !gf.stand.home && Math.abs(gf.stand.y - 1.55) < 0.6 && gf.stand.under && gf.stand.built && ["fly", "hangar"].includes(gf.land.state) && gf.land.touched && !gf.land.heavy && gf.land.stopped && gf.land.on === gf.stand.under,
            `state after landing ${gf.land.state}, on the strip at the start ${gf.stand.under}; parked ${gf.stand.y.toFixed(2)} m over the strip's plane on its ${gf.stand.surf} (frame not home: ${!gf.stand.home}), its buildings built: ${gf.stand.built}; landed from 6 m: ${gf.land.touched ? (gf.land.heavy ? "heavy" : "gentle") : "never touched"}, ${gf.land.stopped ? "stopped" : `still at ${gf.land.speed.toFixed(1)} m/s`} on ${gf.land.on}`);
        check("discovery's four states work at generated places", gf.seq && gf.seq.join() === "0,1,2,3" && gf.arrivedAt === gf.near + ".strip" && gf.lines.includes("New airstrip"),
            `${gf.near}: ${gf.seq && gf.seq.join(" → ")} (unknown, sighted from 2.5 km, charted by a low pass, visited on landing); arrival: ${gf.lines && gf.lines.join(", ")}`);
        check("a delivery to a generated airfield pays by distance and difficulty", gf.pay && gf.pay.total > 0 && Math.abs(gf.pay.km - gf.pay.gc) < gf.pay.gc * 0.01 && gf.pay.job === gf.pay.total && gf.pay.diff >= 1 && gf.pay.diff <= 5 && /km/.test(gf.row || "") && gf.target === gf.near,
            gf.pay ? `${gf.pay.km.toFixed(2)} km (great circle ${gf.pay.gc.toFixed(2)}), difficulty ${gf.pay.diff}, 2 crates pay ${gf.pay.total}; the Fly to row "${gf.row}"` : "no settlement near");

        // a version-8 save: everything kept, the settlements' version added
        const m9 = await page.evaluate(async text => {
            const S = await import("/src/save.js"), Dv = await import("/src/data/settlements.js"), old = JSON.parse(text), sv = S.parse(text);
            return { lost: Object.keys(old).filter(k => !["version", "savedAt"].includes(k) && JSON.stringify(old[k]) !== JSON.stringify(k === "leads" ? sv[k].filter(l => !/^epic/.test(l.id)) : k === "up" ? Object.assign({}, sv[k], { floats: undefined }) : sv[k])), version: sv.version, settlements: sv.settlements, want: Dv.VERSION, problems: S.problems(sv), again: JSON.stringify(S.normalize(S.migrate(JSON.parse(JSON.stringify(sv))))) === JSON.stringify(sv) };
        }, fs.readFileSync(path.join(__dirname, "fixtures", "save-v8.json"), "utf8"));
        check("a version-8 save loads with the settlements' version (save version 15)", m9.lost.length === 0 && m9.version === 15 && m9.settlements === m9.want && m9.problems.length === 0 && m9.again,
            m9.lost.length ? `lost ${m9.lost.join(", ")}` : `every field kept, version ${m9.version}, settlements ${m9.settlements}`);

        // repositioning across the frames: from Home Key to a generated airfield you own (lit by its new lights), the
        // aircraft parked on it in its own frame, a save that loads there, and back home again
        const gr = await page.evaluate(async () => {
            const s = __sky, W = s.world, sv = s.save, B = s.bases, D = s.discovery, out = {};
            const keep = JSON.parse(JSON.stringify({ places: sv.places, leads: sv.leads, visited: sv.visited, at: sv.at, job: sv.job, dest: sv.dest, coins: sv.coins, trips: sv.trips, bases: sv.bases, home: sv.home, moves: sv.moves, tracks: sv.tracks }));
            const gw = await W.fields.gateway(), v = W.fields.find(gw.u, 60, p => ["village", "outpost", "fishing", "homestead"].includes(p.tier));
            Object.assign(sv, { at: "home.strip.00", job: null, dest: null, coins: 20000, moves: [] });
            D.visit(sv, v.rw.id);
            out.v = `${v.name} (${v.tier}), ${B.priceOf(v)} coins, ${B.yieldOf(v).net} a delivery`;
            out.bought = B.buy(sv, v) && B.buyFix(sv, v, "lights"); W.fields.rebuild(v.rw.id);
            s.respawn(); s.hub.open("home.strip.00", "services");
            const before = { coins: sv.coins, visited: sv.visited.join(), tracks: sv.tracks.length }, q = B.moveQuote(s.island(0), v, sv.plane);
            out.rec = B.move(v.rw.id);
            out.after = { at: sv.at, state: s.state, paid: before.coins - sv.coins, cost: q.cost, km: q.km, visited: sv.visited.join() === before.visited, tracks: sv.tracks.length - before.tracks };
            s.hub.park();
            for (let i = 0; i < 90; i++) s.tick(1 / 60);
            const F = [...W.fields.FD.near.values()].find(f => f.pl.id === v.id);
            out.stand = { on: (s.hub.parkedOn() || {}).id, home: W.atHome(), state: s.state, built: !!F, lit: !!(F && F.isL.glow) };
            // saved and loaded there: the same strip, and the aircraft put back on it
            s.saves.persist(sv); const L = s.saves.load().save;
            out.loaded = { at: L.at, bases: JSON.stringify(L.bases) === JSON.stringify(sv.bases), moves: L.moves.length };
            s.respawn(); for (let i = 0; i < 30; i++) s.tick(1 / 60); out.respawned = (s.hub.parkedOn() || {}).id;
            // and back to Home Key
            s.hub.open(v.rw.id, "services"); out.back = !!B.move("home.strip.00"); s.hub.park(); for (let i = 0; i < 30; i++) s.tick(1 / 60);
            out.home = { at: sv.at, frame: W.atHome(), on: (s.hub.parkedOn() || {}).id, moves: sv.moves.length };
            Object.assign(sv, keep); s.refreshLand(); s.respawn(); s.saves.persist(sv);
            return out;
        });
        check("repositioning reaches a generated airfield you own, across the frames, and back", gr.bought && gr.rec && gr.after.at === gr.rec.to && gr.after.state === "hangar" && gr.after.paid === gr.after.cost && gr.after.visited && gr.after.tracks === 0
            && gr.stand.on === gr.rec.to.replace(/\.strip$/, "") && !gr.stand.home && gr.stand.built && gr.stand.lit && gr.loaded.at === gr.rec.to && gr.loaded.bases && gr.loaded.moves === 1 && gr.respawned === gr.stand.on
            && gr.back && gr.home.at === "home.strip.00" && gr.home.frame && gr.home.on === "home.island.00" && gr.home.moves === 2,
            `${gr.v}: ${gr.after.km && gr.after.km.toFixed(0)} km for ${gr.after.cost} coins; parked on ${gr.stand.on} (its own frame: ${!gr.stand.home}), its new lights built: ${gr.stand.lit}; loaded at ${gr.loaded.at}; back on ${gr.home.on}`);

        // a version-9 save: everything kept; Home Key owned and home, no repositions yet; and ownership a hand-edited save
        // got wrong is put right
        const m10 = await page.evaluate(async text => {
            const S = await import("/src/save.js"), old = JSON.parse(text), sv = S.parse(text), out = {};
            out.lost = Object.keys(old).filter(k => !["version", "savedAt"].includes(k) && JSON.stringify(old[k]) !== JSON.stringify(k === "leads" ? sv[k].filter(l => !/^epic/.test(l.id)) : k === "up" ? Object.assign({}, sv[k], { floats: undefined }) : sv[k]));
            Object.assign(out, { version: sv.version, bases: JSON.stringify(sv.bases), home: sv.home, moves: JSON.stringify(sv.moves), problems: S.problems(sv), again: JSON.stringify(S.normalize(S.migrate(JSON.parse(JSON.stringify(sv))))) === JSON.stringify(sv) });
            const odd = S.parse(JSON.stringify(Object.assign({}, sv, { bases: { "home.strip.01": ["depot", "depot", "spaceport", "hangar", "lights"], "Not An ID": [] }, home: "home.strip.07", moves: [{ from: "x" }, { from: "home.strip.00", to: "home.strip.01", km: 3, cost: 45, h: 0.5, hr: 9, ac: "runner" }] })));
            out.odd = odd && { bases: JSON.stringify(odd.bases), home: odd.home, moves: odd.moves.length };
            return out;
        }, fs.readFileSync(path.join(__dirname, "fixtures", "save-v9.json"), "utf8"));
        check("a version-9 save loads with Home Key owned (save version 15)", m10.lost.length === 0 && m10.version === 15 && m10.bases === '{"home.strip.00":[]}' && m10.home === "home.strip.00" && m10.moves === "[]" && m10.problems.length === 0 && m10.again
            && m10.odd && m10.odd.bases === '{"home.strip.01":["depot","hangar"],"home.strip.00":[]}' && m10.odd.home === "home.strip.00" && m10.odd.moves === 1,
            m10.lost.length ? `lost ${m10.lost.join(", ")}` : `every field kept; bases ${m10.bases}, home ${m10.home}; a hand-edited one becomes ${m10.odd && m10.odd.bases}, home ${m10.odd && m10.odd.home}, ${m10.odd && m10.odd.moves} move`);
        // a version-10 save: everything kept, and the Floats upgrade there, not fitted
        const m11 = await page.evaluate(async text => {
            const S = await import("/src/save.js"), old = JSON.parse(text), sv = S.parse(text);
            return { lost: Object.keys(old).filter(k => !["version", "savedAt", "up"].includes(k) && JSON.stringify(old[k]) !== JSON.stringify(k === "leads" ? sv[k].filter(l => !/^epic/.test(l.id)) : k === "fx" ? Object.fromEntries(Object.keys(old.fx).map(q => [q, sv.fx[q]])) : sv[k])), version: sv.version, up: JSON.stringify(sv.up), was: JSON.stringify(old.up), problems: S.problems(sv),
                again: JSON.stringify(S.normalize(S.migrate(JSON.parse(JSON.stringify(sv))))) === JSON.stringify(sv) };
        }, fs.readFileSync(path.join(__dirname, "fixtures", "save-v10.json"), "utf8"));
        check("a version-10 save loads with its upgrades and no floats (save version 15)", m11.lost.length === 0 && m11.version === 15 && m11.up === m11.was.replace("}", ',"floats":0}') && m11.problems.length === 0 && m11.again,
            m11.lost.length ? `lost ${m11.lost.join(", ")}` : `every field kept; upgrades ${m11.up}`);
    }
    }

    if (section("sea")) {
    // The flights here look at numbers, and each sets the weather, which bakes the sky's light into pictures again: thousands of small jobs for the
    // graphics card that nobody looks at. Without a card they were 25 minutes of waiting at the first answer asked of it, so nothing is drawn meanwhile
    await page.evaluate(async () => { const { renderer } = await import("/src/render/graphics.js"), draw = renderer.render; window.__unseen = on => { renderer.render = on ? () => {} : draw; }; window.__unseen(true); });
    // ---------- rocks standing in it (world/reefmask.js): the sea that floats ride is calm round them ----------
    const calm = await page.evaluate(async () => {
        const W = await import("/src/world/waves.js"), J = await import("/src/world/jobs.js"), E = await import("/src/world/epic.js"), R = await import("/src/world/reefmask.js");
        const I = E.epicIsles.find(i => i.key === "stillwater"), s = I.made3d.find(s => s.id === "i17"), [cx, cz] = s.islet.at, S = W.setSea(W.makeSea(), 0, 6, "fair");
        let d = 90; while (d > 0 && R.rockDist(I, cx + d, cz) > 1) d -= 0.5;
        const at = x => W.localSea(S, J.groundAt, I.X + x, I.Z + cz, {}), foot = at(cx + d), off = at(cx + d + 30);
        return { foot: foot.ks, off: off.ks, d, dist: R.rockDist(I, cx + d, cz) };
    });
    check("the waves lose their height at a rock's foot, and only near it (the floats ride what is drawn)", calm.dist <= 1 && calm.off > 0.3 && calm.foot < calm.off * 0.35, `the swell's scale at the foot ${calm.foot.toFixed(2)}, 30 m off ${calm.off.toFixed(2)}`);
    // ---------- the sea as one wave model (data/sea.js, world/waves.js): drawn, ridden and heard from the same numbers ----------
    {
        const sea = await page.evaluate(async () => {
            const { renderer } = await import("/src/render/graphics.js");
            const s = window.__sky, st = s.st, KT = 1.944, W = s.sea.waves, SEAS = s.sea.SEAS, V3 = st.pos.constructor, out = {};
            const why = () => document.getElementById("crashWhy").textContent;
            function setup({ wind = 0, wx = "calm", from = 0.6, floats = 1 } = {}) {
                s.save.up.floats = floats; s.save.assist = true; s.spec(); s.respawn(); s.setWeather(wx); s.setWind(wind, from);
                st.cargo = 0; st.ias = 0; st.t = 0; for (const k in s.keys) delete s.keys[k]; s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0;
                s.sea.sync(); s.sea.forget();
            }
            // open sea: nothing within 1.5 km shallower than 20 m
            const at = (() => { const is = s.island(0); for (let r = 2500; r < 8000; r += 250) for (let a = 0; a < 6.3; a += 0.4) { const x = is.x + Math.sin(a) * r, z = is.z + Math.cos(a) * r; let ok = true; for (let d = -1500; d <= 1500 && ok; d += 250) for (let e = -1500; e <= 1500 && ok; e += 250) if (s.groundAt(x + d, z + e) > -20) ok = false; if (ok) return { x, z }; } })();
            function onSea(y, v, yaw = 0) { st.pos.set(at.x, y, at.z); st.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); st.vel.set(-Math.sin(yaw) * v, 0, -Math.cos(yaw) * v); st.w.set(0, 0, 0); st.airT = v > 5 ? 10 : 0; st.wheels = 0; st.parked = false; st.thr = st.rpm = 0; st.impact = 0; }
            const pitch = () => Math.asin(Math.max(-1, Math.min(1, new V3(0, 0, -1).applyQuaternion(st.q).y)));
            const roll = () => Math.asin(Math.max(-1, Math.min(1, -new V3(1, 0, 0).applyQuaternion(st.q).y)));
            // --- the model itself
            // the sea state of each kind of day
            out.states = [["calm", 0], ["fair", 5], ["showers", 10]].map(([wx, wind]) => { setup({ wx, wind, floats: 0 }); let steep = 0; for (let i = 0; i < SEAS.n; i++) steep += SEAS.q[i] * SEAS.a[i] * SEAS.k[i]; return { wx, hs: SEAS.hs, steep, top: SEAS.top, cap: SEAS.cap }; });
            // the surface physics reads against the one the shader is sent (its uniforms, summed here with Math.sin): a point
            // of still water p is drawn at p + its displacement; the model's height there must be the height drawn
            setup({ wx: "showers", wind: 10, floats: 0 }); s.sea.sync(); st.t = 37.25;
            { const U = s.sea.seaU, O = U.uOrigin.value, o = {}; let worst = 0, slope = 0, high = 0;
                s.sea.frame(37.25);
                for (let j = 0; j < 400; j++) {
                    const x = at.x + ((j * 7919) % 400) - 200, z = at.z + ((j * 104729) % 400) - 200; let h = 0, dx = 0, dz = 0, sx = 0, sz = 0, pin = 0;
                    for (let i = 0; i < SEAS.n; i++) { const A = U.WA[i], B = U.WB[i], th = A.x * (x - O.x) + A.y * (z - O.y) + A.z, c = Math.cos(th), sn = Math.sin(th); h += A.w * c; dx -= B.x * sn; dz -= B.y * sn; sx -= A.w * A.x * sn; sz -= A.w * A.y * sn; pin += B.w * c; }
                    W.waveAt(SEAS, x + dx, z + dz, 37.25, o);
                    worst = Math.max(worst, Math.abs(o.h - h)); high = Math.max(high, Math.abs(h));
                    slope = Math.max(slope, Math.abs(o.sx - sx / (1 - pin)), Math.abs(o.sz - sz / (1 - pin)));
                }
                out.agree = { worst, slope, high };
            }
            // golden values: the same sea in every browser (integer hashes and the project's own sine)
            { const o = {}, G = W.setSea(W.makeSea(), 0.6, 10, "showers", 0.7); W.waveAt(G, 1234.5, -987.25, 100, o); out.golden = [G.hs, G.len[0], G.len[G.n - 1], o.h, o.sx, o.vy]; }
            // --- the shore: shoaling, and the lee of an island
            { setup({ wx: "fair", wind: 8, from: 0.6, floats: 0 }); const is = s.island(0), ux = Math.sin(0.6), uz = -Math.cos(0.6); // (ux, uz): where the wind comes from
                const edge = (sx, sz) => { let r = is.R * 0.2; while (r < is.R * 3 && s.groundAt(is.x + sx * r, is.z + sz * r) > -3) r += 5; return { x: is.x + sx * r, z: is.z + sz * r }; };
                const wd = edge(ux, uz), le = edge(-ux, -uz);
                out.shore = { windward: W.localSea(SEAS, s.groundAt, wd.x, wd.z, {}), lee: W.localSea(SEAS, s.groundAt, le.x, le.z, {}), open: W.localSea(SEAS, s.groundAt, at.x, at.z, {}),
                    shoal: [25, 4, 2, SEAS.db, SEAS.db / 2, 0].map(d => W.shoal(SEAS, d)) };
            }
            // --- floats
            // the waves where the run starts are the same whatever ran before (the frame's origin may have moved to anywhere), and it starts
            // on the water there, not in the middle of a crest or over a trough
            const waves = () => { W.reframeSea(SEAS, Float64Array.from({ length: SEAS.n }, (_, i) => 0.7 * i), at.x, at.z); s.sea.forget(); return s.sea.height(at.x, at.z, 0); };
            function rest(o) { setup(o); onSea(1.2 + waves(), 0); let ymin = 9, ymax = -9, pmax = 0, rmax = 0; for (let i = 0; i < 60 * 20; i++) { s.tick(1 / 60); if (s.state !== "fly") return { crashed: why() }; if (i > 480) { ymin = Math.min(ymin, st.pos.y); ymax = Math.max(ymax, st.pos.y); pmax = Math.max(pmax, Math.abs(pitch() - 0.07)); rmax = Math.max(rmax, Math.abs(roll())); } } return { heave: ymax - ymin, pitch: pmax, roll: rmax, afloat: st.afloat, v: st.vel.length() }; }
            function takeoff(o, yaw = 0) {
                setup(o); onSea(1.2 + waves(), 0, yaw); for (let i = 0; i < 360; i++) s.tick(1 / 60);
                const p0 = st.pos.clone(); st.flaps = 1;
                for (let i = 0; i < 60 * 90; i++) {
                    st.thr = 1; const V = st.ias, want = V < 9 ? 0.12 : V * KT < 50 ? 0.05 : 0.14;
                    s.stick.y = Math.max(-1, Math.min(1, (want - pitch()) * 6)); s.stick.x = Math.max(-1, Math.min(1, -roll() * 2));
                    s.tick(1 / 60);
                    if (s.state !== "fly") return { crashed: why(), kt: V * KT };
                    if (!st.afloat && st.pos.y > 4) return { s: i / 60, m: Math.hypot(st.pos.x - p0.x, st.pos.z - p0.z), kt: V * KT };
                }
                return { stuck: st.ias * KT };
            }
            function landing(o, yaw = 0) {
                setup(o); waves(); onSea(25, 62 / KT, yaw); st.flaps = 2; st.flapPos = 2; st.thr = st.rpm = 0.35; let td = null, peak = 0, slaps = 0, n = 0;
                for (let i = 0; i < 60 * 120; i++) {
                    const h = st.pos.y - 1.3, wantVs = st.afloat ? 0 : h > 6 ? -2.2 : -0.5, V = st.ias;
                    const wantPitch = st.afloat ? 0.1 : Math.max(-0.12, Math.min(0.16, 0.03 + (wantVs - st.vel.y) * 0.06 + (55 / KT - V) * -0.01));
                    s.stick.y = Math.max(-1, Math.min(1, (wantPitch - pitch()) * 6)); s.stick.x = Math.max(-1, Math.min(1, -roll() * 2));
                    st.thr = st.afloat || td ? 0 : h > 6 ? 0.3 : 0.22;
                    s.tick(1 / 60);
                    if (s.state !== "fly") return { crashed: why(), kt: V * KT };
                    if (st.afloat && !td) td = { kt: V * KT, at: st.pos.clone() };
                    if (td) { peak = Math.max(peak, st.impact); slaps += st.slap || 0; n++; } st.slap = 0;
                    if (td && st.vel.length() < 2.5) return { kt: td.kt, peak, slap: slaps / n, run: st.pos.distanceTo(td.at) };
                }
                return { stuck: true };
            }
            out.rest = { calm: rest({}), rough: rest({ wind: 9, wx: "showers" }) };
            out.to = { calm: takeoff({}), breeze: takeoff({ wind: 5, wx: "fair" }, 0.6), rough: [0.6, 2.17, 3.74].map(y => takeoff({ wind: 9, wx: "showers" }, y)) };
            out.ld = { calm: landing({}), breeze: landing({ wind: 5, wx: "fair" }, 0.6), rough: [0.6, 2.17, 3.74].map(y => landing({ wind: 9, wx: "showers" }, y)) };
            // the same run on the water at 30, 60 and 144 fps: a planing run across a breeze's waves with fixed controls,
            // every change on a whole physics step
            out.fps = [30, 60, 144].map(fps => { setup({ wind: 6, wx: "fair" }); waves(); onSea(1.35, 36 / KT, 1.1); st.airT = 0;
                for (let i = 0; i < 10 * fps; i++) { const t = i / fps; st.thr = t < 4 ? 0.8 : t < 7 ? 0.2 : 0; s.stick.y = t < 5 ? 0.1 : 0.3; s.stick.x = t >= 2 && t < 3 ? 0.2 : 0; s.tick(1 / fps); if (s.state !== "fly") return { crashed: why() }; }
                return { p: [st.pos.x - at.x, st.pos.y, st.pos.z - at.z], q: [st.q.x, st.q.y, st.q.z, st.q.w], v: [st.vel.x, st.vel.y, st.vel.z], afloat: st.afloat }; });
            // on its side on the water: over it goes
            out.capsize = (() => { setup({ wind: 3, wx: "fair" }); onSea(1.6, 3); st.q.set(0, 0, Math.sin(0.8), Math.cos(0.8)); for (let i = 0; i < 600; i++) { s.tick(1 / 60); if (s.state !== "fly") return why(); } return "afloat"; })();
            // dropped onto the water from height
            out.drop = (() => { setup({}); onSea(9, 20); st.vel.y = -7; for (let i = 0; i < 600; i++) { s.tick(1 / 60); if (s.state !== "fly") return why(); } return "afloat"; })();
            // a wheeled aircraft meets the same surface: it ditches where the wave is, not at height zero
            // a low turn, 45 degrees over with the low (right) tip a hand above the water, sinking at vy: held, it goes deep in; rolled
            // out when the tip touches, it flies on, slower and pulled round to the right. In showers the waves come up to meet it: held
            // at a height that is clear of a still sea, the tip touches
            const low = (fps, wx, y, vy, hold, t) => { setup({ floats: 0, wind: wx === "calm" ? 0 : 10, wx }); s.setWind(0, 0.6); st.t = t; onSea(y, 46); st.q.set(0, 0, -Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)); st.vel.y = -vy; st.thr = 0.6; st.tipT = 0;
                const pull = want => Math.max(-0.2, Math.min(0.9, 0.3 + (want - st.vel.y) * 0.4));
                let deep = 0, wet = 0, t0 = -1, v0 = 0, r0 = 0, lost = 0, tug = 0; if (wx !== "calm") { W.setSea(SEAS, 0.6, 10, wx, 0.7); s.sea.forget(); }
                for (let i = 0; i < fps * 4; i++) {
                    if (!hold && t0 >= 0) { s.stick.x = -1; s.stick.y = pull(3); st.thr = 1; } else { s.stick.x = 0; s.stick.y = pull(vy ? -vy : (y - st.pos.y) * 2 - 0.8); } const v = st.vel.length(), r = st.w.y; s.tick(1 / fps); if (s.state !== "fly") return { crashed: why(), deep, wet };
                    if (st.tip) { if (t0 < 0) { t0 = i; v0 = v; r0 = r; } deep = Math.max(deep, Math.abs(st.tip)); wet = st.tipT; lost = v0 - st.vel.length(); tug = Math.max(tug, r0 - st.w.y); }
                }
                return { deep, wet, lost, tug: tug * 57.3, y: st.pos.y }; };
            out.brush = [30, 60, 144].map(fps => [low(fps, "calm", 3.3, 0.5, false, 0), low(fps, "calm", 3.3, 3, true, 0)]);
            out.brushRough = Array.from({ length: 12 }, (_, i) => low(60, "showers", 4.45, 0, false, i * 1.7)); out.brushClear = low(60, "calm", 4.45, 0, false, 0);
            // (how low she is when the water first has her: she skims and settles before she goes under)
            out.ditch = (() => { setup({ floats: 0, wind: 9, wx: "showers" }); onSea(6, 30); st.thr = 0; let low = null;
                for (let i = 0; i < 60 * 30; i++) { s.tick(1 / 60); if (low === null && st.wade > 0) { low = 9; for (const d of [-2.5, -1.5, -0.5, 0.5, 1.5]) for (const e of [-1.2, 0, 1.2]) low = Math.min(low, st.pos.y - 1.6 - s.sea.height(st.pos.x + e, st.pos.z + d, st.t)); } if (s.state !== "fly") return { why: why(), y: st.pos.y, low }; } return { why: "flying", low }; })();
            // the wake and the ring it leaves, drawn from the same place
            out.fx = (() => { setup({ wind: 3, wx: "fair" }); onSea(1.35, 30 / KT); st.airT = 0; st.thr = 0.6;
                // (two seconds of whole frames; only the first two, with the shore's map, and the last three are drawn: with no graphics card a
                // picture takes about 20 s, and the next answer from the GPU waits for them all)
                const t0 = performance.now();
                window.__unseen(false);   // (the wake's frames are drawn as ever)
                for (let i = 0; i < 120; i++) window.__raf(t0 + i * 1000 / 60, i < 2 || i > 116);
                window.__unseen(true);
                return Object.assign({ state: s.state, detail: s.sea.detail(), lines: s.sea.seaU.lines.filter(l => l.x === s.sea.FLOATS.x && l.z > 0.2).length }, s.sea.fx()); })();
            s.save.up.floats = 0; s.spec(); s.respawn(); s.setWeather("fair"); s.setWind(0, 0);
            return out;
        });
        const f = (v, n = 2) => v == null ? "?" : (+v).toFixed(n), [cs, fs2, rs2] = sea.states;
        check("the sea state follows the wind and the weather", cs.hs > 0.08 && cs.hs < 0.25 && fs2.hs > 0.8 && fs2.hs < 1.2 && rs2.hs > 1.7 && rs2.hs < 2.4 && sea.states.every(x => x.steep <= 0.8201 && x.top > x.hs / 2) && cs.cap === 0 && rs2.cap > 0.4,
            sea.states.map(x => `${x.wx}: Hs ${f(x.hs)} m, steepness ${f(x.steep)}, whitecaps ${f(x.cap)}`).join("; "));
        check("physics rides the surface the shader is sent", sea.agree.worst < 0.02 && sea.agree.slope < 0.05 && sea.agree.high > 0.8,
            `400 points of a rough sea (to ±${f(sea.agree.high)} m): height within ${sea.agree.worst.toExponential(1)} m, slope within ${sea.agree.slope.toExponential(1)}`);
        const GOLD = [2.039246053038182, 142.6, 10.550640632914675, 0.03493820407026161, -0.03886583022349263, -0.6533654368594928];
        check("the sea's golden values", sea.golden.every((v, i) => Math.abs(v - GOLD[i]) < 1e-9), sea.golden.map(v => v.toPrecision(12)).join(", "));
        const sh = sea.shore;
        check("waves shoal on a beach and die on it", sh.shoal[0] === 1 && sh.shoal[1] > 1 && sh.shoal[2] > sh.shoal[1] && sh.shoal[3] >= sh.shoal[2] && sh.shoal[4] < sh.shoal[3] && sh.shoal[5] === 0,
            `factor at 25, 4, 2 m, the breaking depth, half of it and the waterline: ${sh.shoal.map(v => f(v)).join(", ")}`);
        check("calm in an island's lee, surf on its windward shore", sh.open.kw === 1 && sh.open.ks === 1 && sh.lee.kw < 0.5 * sh.windward.kw && sh.lee.ks < sh.windward.ks && sh.windward.surf > sh.lee.surf * 1.5,
            `wind sea ×${f(sh.windward.kw)} windward, ×${f(sh.lee.kw)} in the lee, ×1 offshore; surf ${f(sh.windward.surf)} against ${f(sh.lee.surf)}`);
        const R = sea.rest;
        check("floats: at rest on a calm sea, riding a rough one", !R.calm.crashed && R.calm.afloat >= 6 && R.calm.heave < 0.3 && R.calm.roll < 0.03 && !R.rough.crashed && R.rough.heave > 3 * R.calm.heave && R.rough.heave < 3,
            R.calm.crashed || R.rough.crashed || `calm: heaving ${f(R.calm.heave)} m, rolling ${f(R.calm.roll * 57.3, 1)}°; rough: heaving ${f(R.rough.heave)} m, rolling ${f(R.rough.roll * 57.3, 1)}°`);
        // (a calm day has a low swell: where in it the run starts moves the take-off by a few metres either way)
        const TO = sea.to, okTo = r => r.m > 0;
        check("floats: a take-off from calm water, and from a breeze", okTo(TO.calm) && TO.calm.m > 235 && TO.calm.m < 700 && okTo(TO.breeze) && TO.breeze.m < 800,
            `calm ${TO.calm.m ? f(TO.calm.m, 0) + " m in " + f(TO.calm.s, 0) + " s" : JSON.stringify(TO.calm)}; breeze ${TO.breeze.m ? f(TO.breeze.m, 0) + " m" : JSON.stringify(TO.breeze)}`);
        const LD = sea.ld, okLd = r => r.run > 0;
        check("floats: a calm-water landing is as easy as a runway's", okLd(LD.calm) && LD.calm.peak < 2.5 && LD.calm.run > 100 && LD.calm.run < 450 && okLd(LD.breeze),
            okLd(LD.calm) ? `on at ${f(LD.calm.kt, 0)} kt, worst knock ${f(LD.calm.peak)} m/s, stopped in ${f(LD.calm.run, 0)} m; breeze ${okLd(LD.breeze) ? "down, worst " + f(LD.breeze.peak) : JSON.stringify(LD.breeze)}` : JSON.stringify(LD.calm));
        const roughLd = LD.rough.filter(okLd), roughTo = TO.rough, worst = Math.max(...roughLd.map(r => r.peak), 0);
        check("floats: a rough sea is harder", roughLd.length >= 2 && (worst > LD.calm.peak * 1.25 || LD.rough.some(r => r.crashed)) && R.rough.pitch > 3 * R.calm.pitch && (roughTo.some(r => r.crashed) || Math.max(...roughTo.map(r => r.m || 0)) > TO.calm.m * 1.2),
            `three headings: landings ${LD.rough.map(r => r.crashed || "worst " + f(r.peak)).join(", ")} (calm ${f(LD.calm.peak)}); pitching ${f(R.rough.pitch * 57.3, 1)}° at rest against ${f(R.calm.pitch * 57.3, 1)}°; take-offs ${roughTo.map(r => r.crashed || (r.m ? f(r.m, 0) + " m" : "stuck")).join(", ")} (calm ${f(TO.calm.m, 0)} m)`);
        const F = sea.fps, spreadW = F.some(r => r.crashed) ? 1 : Math.max(...["p", "q", "v"].flatMap(k => F[0][k].map((v, i) => Math.max(Math.abs(v - F[1][k][i]), Math.abs(v - F[2][k][i])))));
        check("the same run on the water at 30, 60 and 144 fps", spreadW < 1e-6, F.some(r => r.crashed) ? JSON.stringify(F) : `largest difference ${spreadW.toExponential(1)} after 10 s across waves (${F[1].afloat} points wet at the end)`);
        const RUN = [-140.9178, 1.7067, -85.6801, 0.0288, 0.4246, -0.0018, 0.9049, -10.3179, -0.1819, -8.1153];
        check("the water run's golden values", !F[1].crashed && [...F[1].p, ...F[1].q, ...F[1].v].every((v, i) => Math.abs(v - RUN[i]) < 1e-3), F[1].crashed || [...F[1].p, ...F[1].q, ...F[1].v].map(v => v.toFixed(4)).join(", "));
        check("floats: on its side it capsizes, dropped hard it breaks", sea.capsize === "Capsized" && sea.drop === "Floats broken", `${sea.capsize}; ${sea.drop}`);
        const flew = sea.brushRough.filter(r => !r.crashed && r.deep > 0), felt = r => !r.crashed && r.deep > 0.01 && r.deep < 0.5 && r.wet > 0 && r.wet <= 0.605 && r.lost > 0.2 && r.tug > 2;
        check("a wing tip that brushes the water flies on, one deep in it does not", sea.brush.every(([a, b]) => felt(a) && b.crashed === "Ditched in the sea"), JSON.stringify(sea.brush));
        check("in showers it is the wave's own height that the wing tip meets", sea.brushClear.deep === 0 && !sea.brushClear.crashed && flew.length >= 3 && flew.every(r => r.deep < 0.5 && r.lost > 0), `12 turns that clear a still sea: ${sea.brushRough.map(r => r.crashed ? "in" : r.deep ? `${f(r.deep)} m` : "clear").join(", ")}`);
        check("a wheeled aircraft ditches on the wave, not at height zero", /^Ditched/.test(sea.ditch.why) && sea.ditch.low !== null && Math.abs(sea.ditch.low) < 0.6, `${sea.ditch.why}: at first touch the lowest point ${f(sea.ditch.low)} m from the surface there`);
        check("a wake behind the floats", sea.fx.state === "fly" && sea.fx.trail >= 2 && sea.fx.lines >= 2, `${sea.fx.trail} points of wake, ${sea.fx.lines} with the floats' own lines, ${sea.fx.rings} rings; ${sea.fx.detail.triangles} triangles of sea, ${sea.fx.detail.moved ? "moved" : "flat"}`);
        // the flying boat's hull, wheels, water rudder and stall (tests/tide.js)
        { const { fly, judge } = require("./tide.js"); await page.evaluate(async () => { await window.__sky.wantModels("tide"); }); judge(await page.evaluate(fly), check); }
        // the jet: its warning low and slow, its stick, turbine, brakes and folding wheels (tests/jet.js)
        { const { fly, judge } = require("./jet.js"); judge(await page.evaluate(fly), check); }
        // the Loop Runner: its rolls, loops and spins (tests/loop.js)
        { const { fly, judge } = require("./loop.js"); judge(await page.evaluate(fly), check); }
        // the Swift Runner: its speed, its wheels (tests/swift.js)
        { const { fly, judge } = require("./swift.js"); judge(await page.evaluate(fly), check); }
        // the Wind Runner: its glide, its folding propeller, the rising air (tests/wind.js)
        { const { fly, judge } = require("./wind.js"); judge(await page.evaluate(fly), check); }
        // the Haul Runner: heavy, slow to roll, and strong in the climb (tests/haul.js)
        { const { fly, judge } = require("./haul.js"); judge(await page.evaluate(fly), check); }
        // the same surface out of the real shader: the nodes the sea's material is made of (waveNodes, surfOf), drawn into
        // a float target at 1,024 points and read back, against the model the floats ride
        await page.evaluate(() => window.__unseen(false));
        const gpu = await page.evaluate(async () => {
            const s = window.__sky, R = await import("/src/render/sea.js"), G = await import("/src/render/graphics.js"), T = await import("three"), N = await import("three/tsl"), W = s.sea.waves, S = s.sea.SEAS, B = s.sea.SEA.surf;
            s.respawn(); s.setWeather("showers"); s.setWind(10, 0.6); s.sea.sync(); const t = 512.375; s.sea.frame(t);
            const w = 64, h = 16, rt = new T.RenderTarget(w, h, { type: T.FloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
            rt.texture.generateMipmaps = false;
            const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), O = s.sea.seaU.uOrigin.value.clone(), kw = 0.7, ks = 0.9, expo = 0.6;
            const p = N.uv().mul(N.vec2(1700, 900)).add(N.vec2(-650, 240)), depth = N.uv().x.mul(5.5).sub(0.6);
            const wv = R.waveNodes(p, R.ALL_WAVES, () => N.float(1), N.float(kw), N.float(ks), true), sf = R.surfOf(p.add(s.sea.seaU.uOrigin), depth, N.float(expo));
            const read = async v => {
                const m = new T.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false }); m.fragmentNode = v; m.userData.flat = true;
                const q = new T.Mesh(new T.PlaneGeometry(2, 2), m), sc = new T.Scene(); q.frustumCulled = false; sc.add(q);
                G.renderer.setRenderTarget(rt); G.renderer.render(sc, cam); G.renderer.setRenderTarget(null);
                // (three.js waits for the GPU on animation frames, which these tests hold: a timer meanwhile)
                const held = window.requestAnimationFrame; window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 5);
                try { return await G.renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h); } finally { window.requestAnimationFrame = held; m.dispose(); q.geometry.dispose(); }
            };
            const a = await read(N.vec4(p, wv.h, depth)), b = await read(N.vec4(wv.d, wv.pin, sf.h)), c = await read(N.vec4(wv.sl, 0, 1));
            rt.dispose();
            const out = { at: 0, h: 0, d: 0, surf: 0, slope: 0, high: 0, surfHigh: 0, n: w * h }, o = {};
            const surf = S.surfH * (B.lee + (1 - B.lee) * expo);
            for (let i = 0; i < w * h; i++) {
                const j = i * 4, x = a[j] + O.x, z = a[j + 1] + O.y, f = W.waveFrom(S, x, z, t, kw, ks), e = W.surfAt(x, z, t, a[j + 3], surf);
                out.h = Math.max(out.h, Math.abs(f[1] - a[j + 2])); out.high = Math.max(out.high, Math.abs(f[1]));
                out.d = Math.max(out.d, Math.abs(f[0] - x - b[j]), Math.abs(f[2] - z - b[j + 1]));
                // (a crest's steep front may fall between the two roundings of the phase: the 99th percentile counts)
                (out.sf = out.sf || []).push(Math.abs(e - b[j + 3])); out.surfHigh = Math.max(out.surfHigh, e);
                // the surface physics meets where that water has gone: its height, and its slope out of the shader's
                W.waveAt(S, x + b[j], z + b[j + 1], t, o, kw, ks);
                out.at = Math.max(out.at, Math.abs(o.h - a[j + 2]));
                out.slope = Math.max(out.slope, Math.abs(o.sx - c[j]), Math.abs(o.sz - c[j + 1]));
            }
            out.surf = out.sf.sort((x, y) => x - y)[Math.floor(out.sf.length * 0.99)]; delete out.sf;
            s.setWeather("fair"); s.setWind(0, 0); s.respawn();
            return out;
        });
        check("the shader draws the surface physics rides", gpu.high > 0.6 && gpu.h < 0.003 && gpu.d < 0.003 && gpu.at < 0.02 && gpu.slope < 0.03 && gpu.surfHigh > 0.2 && gpu.surf < 0.003,
            `${gpu.n} points read back from the GPU (waves to ±${gpu.high.toFixed(2)} m, breakers to ${gpu.surfHigh.toFixed(2)} m): height within ${gpu.h.toExponential(1)} m, sideways ${gpu.d.toExponential(1)} m, breakers ${gpu.surf.toExponential(1)} m; the floats' look-up of it within ${gpu.at.toExponential(1)} m, slope ${gpu.slope.toExponential(1)}`);
        // the golden flights the VR build's C# model is held to (tests/fixtures/golden-flights.json): the stored inputs
        // flown again give the stored states, bit for bit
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
        // floats on a runway: they stand on their wheels where they are put, roll, and fly off
        const amph = await page.evaluate(() => {
            const s = window.__sky, st = s.st; s.save.up.floats = 1; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0); st.brake = false;
            const y0 = st.pos.y, p0 = st.pos.clone(); let hop = 0, sink = 0;
            for (let i = 0; i < 180; i++) { s.tick(1 / 60); hop = Math.max(hop, st.pos.y - y0); sink = Math.max(sink, y0 - st.pos.y); }
            const wheels = st.wheels, moved = Math.hypot(st.pos.x - p0.x, st.pos.z - p0.z), state = s.state;
            const run = T.takeoff(1 / 60), off = run ? run.m : 0;
            const r = { hop, sink, wheels, moved, off, state }; s.stick.y = 0; s.save.up.floats = 0; s.spec(); s.respawn(); return r;
        });
        check("floats: they stand on a runway on their own wheels, and fly off it", amph.state === "fly" && amph.hop < 0.1 && amph.sink < 0.2 && amph.wheels >= 2 && amph.moved < 1 && amph.off > 60 && amph.off < 450,
            `rising ${amph.hop.toFixed(2)} m and settling ${amph.sink.toFixed(2)} m where they are put, ${amph.wheels} wheels down; airborne after ${amph.off.toFixed(0)} m`);
        // the hangar has a view for every upgrade, and stands the aircraft on its floats
        const hang = await page.evaluate(async () => { const H = await import("/src/ui/hangar.js"), U = await import("/src/data/upgrades.js"); return { missing: U.UPGRADES.filter(u => !H.FOCUS[u.id]).map(u => u.id) }; });
        check("the hangar has a view of every upgrade", hang.missing.length === 0, hang.missing.join(", ") || "all of them");
    }
    }

    if (section("scenery")) {
    // ---------- step 4b: the island scenery from assets/env/ ----------
    // every model the scenery data names is in the manifest, and every env model in the manifest is named there
    {
        const man = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "manifest.json"), "utf8"));
        const { MODELS } = await import(url.pathToFileURL(path.join(ROOT, "src", "data", "scenery.js")).href);
        const listed = new Set(man.assets.filter(a => a.kind === "gltf" && a.id.startsWith("env.")).map(a => a.id.slice(4)));
        // the ground cover's models (src/data/groundcover.js) are named there
        const { KINDS: GK } = await import(url.pathToFileURL(path.join(ROOT, "src", "data", "groundcover.js")).href);
        const named = [...Object.values(MODELS).flat(), ...Object.values(GK).filter(k => k.model).map(k => k.model)], missing = named.filter(n => !listed.has(n)), extra = [...listed].filter(n => !named.includes(n));
        const files = man.assets.filter(a => a.id.startsWith("env.")).filter(a => !fs.existsSync(path.join(ROOT, "assets", a.path)));
        const lazy = man.assets.filter(a => a.id.startsWith("env.")).every(a => a.lazy && !a.required);
        // the biomes' plants and rocks: each model's impostor pictures and the detail textures are listed too
        const { KINDS: BK } = await import(url.pathToFileURL(path.join(ROOT, "src", "data", "biomes.js")).href);
        const ids = new Set(man.assets.map(a => a.id)), imps = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "env", "impostors", "impostors.json"), "utf8"));
        const plants = [...new Set(BK.filter(k => k.kind !== "rock").map(k => k.model))];
        const need = [...new Set(BK.map(k => `env.${k.model}`))].concat(plants.flatMap(m => [`env.imp.${m}`, `env.imp.${m}.normal`]), ["env.tex.biome_detail_a", "env.tex.biome_detail_b", "env.tex.biome_detail_a_512", "env.tex.biome_detail_b_512"]);
        const lost = need.filter(id => !ids.has(id)).concat(plants.filter(m => !imps[m]).map(m => `impostors.json ${m}`));
        missing.push(...lost);
        check("the scenery models and the manifest agree", !missing.length && !extra.length && !files.length && lazy,
            `${named.length} models named in src/data/scenery.js, all listed, all lazy; the biomes' ${need.length} models, impostors and detail textures listed${missing.length ? "; not listed: " + missing.join(", ") : ""}${extra.length ? "; listed but unnamed: " + extra.join(", ") : ""}${files.length ? "; files missing: " + files.map(a => a.path).join(", ") : ""}`);
    }
    // the scanned surfaces (step: photorealism): every surface's files are listed, credited, and small enough for a phone
    {
        const man = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "manifest.json"), "utf8")), at = new Map(man.assets.map(a => [a.id, a]));
        const D = await import(url.pathToFileURL(path.join(ROOT, "src", "data", "surfaces.js")).href), credits = fs.readFileSync(path.join(ROOT, "assets", "CREDITS.md"), "utf8");
        const names = Object.keys(D.SURFACES), lost = names.flatMap(n => (D.SURFACES[n].big ? ["a", "n", "h", "m"] : ["a", "a_512", "n", "h", "m"]).map(m => `env.surf.${n}_${m}`)).filter(id => !at.has(id) || at.get(id).size !== fs.statSync(path.join(ROOT, "assets", at.get(id).path)).size);
        const uncredited = names.filter(n => !credits.includes("`" + n + "`"));
        const used = [...new Set([...Object.values(D.ISLE_LAYERS).flatMap(t => Object.values(t).map(l => l[0])), ...D.LAND_LAYERS.map(l => l.scan).filter(Boolean), ...Object.values(D.STRIP_LAYERS), ...Object.values(D.BARKS)])], phone = used.reduce((s, n) => s + at.get(`env.surf.${n}_a_512`).size + at.get(`env.surf.${n}_h`).size, 0);
        check("the scanned surfaces are listed, credited and light on a phone", !lost.length && !uncredited.length && phone < 1.5e6, `${names.length} surfaces; the ${used.length} in use are ${(phone / 1e6).toFixed(2)} MB on Balanced${lost.length ? "; missing or changed: " + lost.join(", ") : ""}${uncredited.length ? "; not in assets/CREDITS.md: " + uncredited.join(", ") : ""}`);
    }
    // the land's own shade (world/landshade.js): the horizons against a search of the whole line, the sun's weights, and
    // the shade under a tree; the grade (render/grade.js): greys stay in order and near grey, white stays white
    {
        const L = await import(url.pathToFileURL(path.join(ROOT, "src", "world", "landshade.js")).href), n = 41, step = 7.5, h = new Float32Array(n * n);
        for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) h[z * n + x] = 60 * Math.exp(-((x - 14) ** 2 + (z - 20) ** 2) / 40) + 25 * Math.sin(x * 0.7) * Math.cos(z * 0.5) + 4 * Math.sin(x * 2.1 + z * 3.3);
        const before = h.slice(), H = L.horizons(h, n, step);
        let worst = 0;
        L.DIRS.forEach(([dx, dz], d) => { for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
            const y = Math.max(0, h[z * n + x]); let best = 0;
            for (let i = 1, X = x + dx, Z = z + dz; X >= 0 && X < n && Z >= 0 && Z < n; i++, X += dx, Z += dz) { const up = Math.max(0, h[Z * n + X]) - y; best = Math.max(best, up / Math.hypot(up, i * step * Math.hypot(dx, dz))); }
            worst = Math.max(worst, Math.abs(best * 255 - (d < 4 ? H.a : H.b)[(z * n + x) * 4 + (d & 3)]));
        } });
        const w = [0, 0.4, 1.9, 3.5, -2.2].map(a => L.sunWeights(Math.cos(a), Math.sin(a))), sums = w.every(v => Math.abs(v.reduce((a, b) => a + b) - 1) < 1e-6 && v.filter(k => k > 0).length <= 2), east = L.sunWeights(1, 0)[0] === 1 && L.sunWeights(0, 1)[2] === 1;
        const c = L.canopy([{ x: 20 * step, z: 20 * step, r: 5 }], n, step), under = c[20 * n + 20], away = c[20 * n + 24];
        check("the land's horizons are the highest ground in each direction", worst <= 0.51 && sums && east && h.every((v, i) => v === before[i]) && under > 150 && away === 0, `off by at most ${worst.toFixed(2)} of 255 from a search along every line; the sun's weights add up to 1; under a tree ${under}, 30 m away ${away}`);
        const G = await import(url.pathToFileURL(path.join(ROOT, "src", "render", "grade.js")).href), greys = Array.from({ length: 33 }, (_, i) => G.gradeColor(i / 32, i / 32, i / 32)), lum = v => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
        const rising = greys.every((v, i) => !i || lum(v) > lum(greys[i - 1])), tint = Math.max(...greys.map(v => Math.max(...v) - Math.min(...v))), leaf = G.gradeColor(0.2, 0.75, 0.2), white = greys[32];
        const t = G.gradeTable(), s = G.gradeStrip(), N = 32, same = [[3, 9, 20], [31, 0, 5]].every(([r, g, b]) => [0, 1, 2].every(k => t[((b * N + g) * N + r) * 4 + k] === s[((N - 1 - g) * N * N + b * N + r) * 4 + k]));
        check("the grade keeps greys in order and whites white, and calms screen greens", rising && tint < 0.06 && Math.max(...white) - Math.min(...white) < 0.005 && white[0] > 0.95 && leaf[1] - leaf[0] < 0.45 && same, `greys tinted by at most ${tint.toFixed(3)}, white ${white.map(v => v.toFixed(3)).join(" ")}, a screen green ${leaf.map(v => v.toFixed(2)).join(" ")}; the strip for Unity is the same table`);
    }
    // the aircraft in a hill's shadow (world/scanground.js sunPast): a ridge 100 m high along z, the sun low in the east
    {
        const o = await page.evaluate(() => {
            const n = 101, G = { h: new Float32Array(n * n), n, step: 10, x0: 0, z0: 0 }, d = { x: Math.cos(0.1), y: Math.sin(0.1), z: 0 }, at = (x, y) => window.__sky.sunPast({ x, y, z: 500 }, d, G);
            for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) G.h[z * n + x] = Math.max(0, 100 - Math.abs(x - 60) * 10);
            return { low: at(300, 5), over: at(300, 140), east: at(800, 5), noon: window.__sky.sunPast({ x: 300, y: 5, z: 500 }, { x: 0.2, y: 0.98, z: 0 }, G) };
        });
        check("a hill's shadow falls on the aircraft behind it, not on one above it", o.low < 0.01 && o.over > 0.99 && o.east > 0.99 && o.noon > 0.99, `of the sun, ${o.low.toFixed(2)} low behind the ridge, ${o.over.toFixed(2)} 140 m up, ${o.east.toFixed(2)} on its sunny side, ${o.noon.toFixed(2)} at noon`);
    }
    // the plants' heights in the data (the approaches keep clear of them) are those assets/env/README.md gives, and
    // never under the models' own tops (impostors.json measures them)
    {
        const { PLANTS } = await import(url.pathToFileURL(path.join(ROOT, "src", "data", "scenery.js")).href);
        const imp = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "env", "impostors", "impostors.json"), "utf8"));
        const readme = fs.readFileSync(path.join(ROOT, "assets", "env", "README.md"), "utf8"), said = {};
        for (const m of readme.matchAll(/^\| (\w+)\.glb \| ([\d.]+) m/gm)) said[m[1]] = +m[2];
        const off = Object.entries(PLANTS).filter(([p, P]) => !imp[p] || !said[p] || P.top < imp[p].plant_top_m || P.top > Math.max(said[p], imp[p].plant_top_m) + 0.5);
        check("the plants' heights match their models", off.length === 0,
            off.length ? off.map(([p, P]) => `${p}: ${P.top} m in the data, ${said[p]} m in the README, ${imp[p] ? imp[p].plant_top_m : "?"} m measured`).join("; ") : `${Object.keys(PLANTS).length} plants as the README gives them, none under its measured top (${Object.entries(PLANTS).map(([p, P]) => `${p} ${P.top}`).join(", ")})`);
    }
    // the scenery loads on the islands, by its rules: no tree on a strip or in an approach, palms by the shore, rocks
    // on the steep ground; it comes out the same every time; and it draws in a fixed number of batches
    {
        const sp = await browser.newPage({ viewport: { width: 640, height: 360 } }), serr = [];
        sp.on("pageerror", e => serr.push(e.message));
        await sp.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        const why = await openGame(sp, `http://localhost:${srv.address().port}/index.html?noepic`);
        if (why) ["the scenery loads and replaces the procedural plants", "the plants keep to their rules", "the home islands have undergrowth by their ground, clear of strips, beaches and water", "the bushes and saplings sway by their wind channel", "every trunk has its bark", "the scenery is the same every time", "the scenery draws in a fixed number of batches", "the impostors look like their models"].forEach(n => check(n, false, why));
        else {
            const sc = await sp.evaluate(async () => {
                const s = window.__sky; await s.ready;
                const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
                run(2); s.respawn(); run(2);
                const st = await s.sceneryReady(240000); run(3);
                const S = await import("/src/world/scatter.js"), I = await import("/src/world/islands.js"), D = await import("/src/data/scenery.js"), W = await import("/src/world/sights.js");
                const out = { st, islands: 0, plants: 0, onStrip: 0, inAppr: 0, palms: 0, palmsShore: 0, rocks: 0, cliffs: 0, cliffsSteep: 0, same: true, procHidden: true, envAirfields: 0, airfields: 0 };
                for (const is of s.land) {
                    if (!is.flora || !is.ground) continue;
                    out.islands++;
                    const g = is.ground.geometry, P = g.parameters, G = S.makeGrid(is, P.width, P.widthSegments, g.attributes.position, g.attributes.normal), F = is.flora;
                    for (let i = 0; i < F.n; i++) {
                        const x = F.x[i], z = F.z[i], name = S.PLANT_NAMES[F.kind[i]], top = F.y[i] + D.PLANTS[name].top * F.s[i];
                        out.plants++;
                        if (is.rw && I.rwBlend(is.rw, x, z) < 0.999) out.onStrip++;
                        if (S.inApproach(is, x, z, top)) out.inAppr++;
                        if (D.PLANTS[name].kind === "palm") { out.palms++; if (S.sample(G, G.shore, x, z) < 420) out.palmsShore++; }
                    }
                    // the same island placed again comes out the same
                    // (less what would stand in a place to come upon, as world/scenery.js leaves it out)
                    const again = S.scatterPlants(is, G, S.placeSettlements(is, G).keep), mine = W.placesOf(is.n);
                    if (mine.length) { const ok = again.x.map((x, i) => !W.inSight(mine[0].P.island, x - is.x, again.z[i] - is.z, 1.6)); again.x = again.x.filter((_, i) => ok[i]); }
                    if (again.x.length !== F.n || again.x.some((v, i) => Math.abs(v - F.x[i]) > 1e-3)) out.same = false;
                    const R = S.scatterRocks(is, G, S.placeSettlements(is, G).keep);
                    R.kind.forEach((k, i) => { out.rocks++; if (/cliff/.test(S.ROCK_NAMES[k])) { out.cliffs++; if (S.sample(G, G.ny, R.x[i], R.z[i]) < Math.cos(30 * Math.PI / 180)) out.cliffsSteep++; } });
                    if (is.veg && is.veg.some(m => m.visible)) out.procHidden = false;
                    if (is.rw) { out.airfields++; if (is.rwEnv) out.envAirfields++; }
                }
                // the undergrowth: off the strips, their ends and aprons, out of the water, off sand and rock, out of
                // the approaches, the same when placed again; and the bushes and saplings carry their wind channel
                const G2 = await import("/src/world/ground.js"), w6 = new Float64Array(6), U = s.world.under(), UD = D.UNDERGROWTH;
                out.under = { n: U.length, islands: new Set(U.map(u => u.island)).size, strip: 0, wet: 0, bare: 0, appr: 0, same: true, models: {} };
                const byIs = new Map(s.land.map(is => [is.id || is.name || "", is]));
                // (the bushes round an old beach house are put there on purpose: tests/sights.test.js sees to their ground)
                const put = new Set(s.land.flatMap(is => W.placesOf(is.n).flatMap(T => W.growth(T.P).map(g => `${(g.x + is.x).toFixed(1)} ${(g.z + is.z).toFixed(1)}`))));
                for (const u of U) {
                    const is = byIs.get(u.island);
                    out.under.models[u.model] = (out.under.models[u.model] || 0) + 1;
                    if (!is) continue;
                    if (!S.underClear(is, u.x, u.z)) out.under.strip++;
                    const own = put.has(`${u.x.toFixed(1)} ${u.z.toFixed(1)}`);
                    if (u.y < UD.above && !own) out.under.wet++;
                    G2.splatWeights(is, u.y, 1, u.x, u.z, w6);
                    const tot = w6[0] + w6[1] + w6[2] + w6[3] + w6[4] + w6[5];
                    if ((w6[0] + w6[1]) / tot > 0.5 && !own) out.under.bare++;
                    if (S.inApproach(is, u.x, u.z, u.y + 1)) out.under.appr++;
                }
                for (const is of s.land.filter(q => q.flora && q.ground && q.rw).slice(0, 3)) {
                    const g = is.ground.geometry, P = g.parameters, G = S.makeGrid(is, P.width, P.widthSegments, g.attributes.position, g.attributes.normal), sp = (h, ny, x, z, o) => G2.splatWeights(is, h, ny, x, z, o);
                    const a = S.scatterUnder(is, G, S.placeSettlements(is, G).keep, sp), b = S.scatterUnder(is, G, S.placeSettlements(is, G).keep, sp);
                    if (a.x.length !== b.x.length || a.x.some((v, i) => v !== b.x[i] || a.kind[i] !== b.kind[i])) out.under.same = false;
                }
                for (let i = 0; i < 1200 && !["ready", "failed"].includes(s.world.flora.state); i++) { run(1); await new Promise(ok => setTimeout(ok, 50)); }
                const E = await import("/src/world/envkit.js"), K = E.kit("bush_berry");
                out.sway = K ? [...K.mats.entries()].filter(([, m]) => m.userData.wind).map(([k]) => ({ k, uv1: !!(K.lods[0].get(k) && K.lods[0].get(k).attributes.uv1), tips: K.lods[0].get(k) ? Math.max(...K.lods[0].get(k).attributes.uv1.array.filter((_, i) => i % 2 === 0)) : 0 })) : null;
                {
                    const Q = await import("/src/render/tier.js"), SF = await import("/src/data/surfaces.js"), t0 = Q.tierOf(SF.TIERS, "surfaces").relief > 0, bad = [], seen = [];
                    for (const n of [...new Set([...E.KITS.keys()])].filter(n => /^(tree_|palm_|mangrove)/.test(n))) for (const L of [0, 1]) for (const [k, g] of E.kit(n).lods[L] || []) {
                        if (!SF.TRUNKS.of[k]) continue;
                        const a = g.attributes.aBark, at = `${n} ${L} ${k}`; seen.push(at);
                        if (!!a !== t0) { bad.push(`${at}: ${a ? "drawn again" : "as in its file"}`); continue; }
                        if (Object.values(g.attributes).some(b => b.array.some(v => !Number.isFinite(v))) || g.index.array.some(i => i >= g.attributes.position.count)) bad.push(`${at}: broken`);
                        else if (a && a.array.some((v, i) => i % 4 === 2 && !SF.TRUNKS.kinds[v])) bad.push(`${at}: no such bark`);
                    }
                    out.trunks = { real: t0, n: seen.length, bad };
                }
                const r = (await import("/src/render/graphics.js")).renderer;
                run(1); out.drawn = r.info.render.drawCalls; out.state = s.sceneryState();
                return out;
            });
            const A = sc.st;
            check("the scenery loads and replaces the procedural plants", A.applied.ground && A.applied.flora && A.applied.airfield && !A.failed.length && sc.procHidden && sc.envAirfields === sc.airfields && sc.airfields > 0 && serr.length === 0,
                `ground ${A.ground}; ${sc.plants} plants on ${sc.islands} islands (${A.plants.near} full models, ${A.plants.mid} decimated, ${A.plants.imp} impostors), ${A.props.items} props; the procedural palms ${sc.procHidden ? "hidden" : "still shown"}; ${sc.envAirfields} of ${sc.airfields} airfields with the Blender buildings${A.failed.length ? "; failed: " + A.failed.join(", ") : ""}${serr.length ? "; errors: " + serr.join(" | ") : ""}`);
            check("the plants keep to their rules", sc.plants > 1000 && sc.onStrip === 0 && sc.inAppr === 0 && sc.palmsShore >= sc.palms * 0.97 && sc.cliffs > 0 && sc.cliffsSteep >= sc.cliffs * 0.9,
                `${sc.onStrip} of ${sc.plants} plants on a strip, ${sc.inAppr} in an approach; ${sc.palmsShore} of ${sc.palms} palms within 420 m of the shore; ${sc.cliffsSteep} of ${sc.cliffs} cliff rocks on ground steeper than 30°`);
            const un = sc.under;
            check("the home islands have undergrowth by their ground, clear of strips, beaches and water", un.n > 500 && un.islands >= 3 && un.strip === 0 && un.wet === 0 && un.bare === 0 && un.appr === 0 && un.same,
                `${un.n} bushes, logs, stumps, stones and saplings on ${un.islands} islands (${Object.entries(un.models).map(([k, v]) => `${v} ${k}`).join(", ")}): ${un.strip} by a strip or on an apron, ${un.wet} in the water, ${un.bare} on sand, ${un.appr} in an approach; placed again: ${un.same ? "the same" : "different"}`);
            check("the bushes and saplings sway by their wind channel", !!sc.sway && sc.sway.length > 0 && sc.sway.every(m => m.uv1) && sc.sway.some(m => m.tips > 0.5),
                sc.sway ? sc.sway.map(m => `${m.k}: wind channel ${m.uv1 ? "kept" : "missing"}, tips weighted ${m.tips.toFixed(2)}`).join("; ") : "bush_berry never loaded");
            check("every trunk has its bark", sc.trunks.n > 20 && !sc.trunks.bad.length, `${sc.trunks.n} trunk meshes, ${sc.trunks.real ? "in scanned bark, with roots" : "with their painted bark (this tier)"}${sc.trunks.bad.length ? "; wrong: " + sc.trunks.bad.slice(0, 5).join(", ") : ""}`);
            check("the scenery is the same every time", sc.same, sc.same ? "every island's plants placed again land on the same spots" : "a second placement differed");
            const d = sc.state.draws, budget = 12 + 40;
            check("the scenery draws in a fixed number of batches", d.flora <= 12 && d.flora + d.props <= budget && !sc.state.full,
                `plants ${d.flora} draws (one per material and band, and the impostors), props ${d.props} (one per material of each model in sight); the whole frame ${sc.drawn} draws${sc.state.full ? "; a plant pool filled up" : ""}`);
            // our changes to three.js (docs/SPEED_AND_QUALITY.md): in place, and the picture is the same with and without them
            const en = await sp.evaluate(async () => {
                const s = window.__sky, m = f => import("/src/" + f), T = await import("three"), GR = await m("render/graphics.js"), { ENGINE } = await m("render/engine.js"), { STILL } = await m("render/still.js"), { CULL } = await m("render/culled.js"), { KEEP } = await m("render/shadowkeep.js"), { SHAPES, shapesFrame } = await m("render/shapes.js"), { SHADOWS } = await m("render/sky.js"), R = GR.renderer;
                const step = async n => { for (let i = 0; i < n; i++) { window.__raf(performance.now()); await new Promise(r => setTimeout(r, 4)); } }, out = { rev: T.REVISION, mips: ENGINE.layerMips, precise: !!R.contextNode.value.modelViewMatrix && !R.highPrecision };
                await step(8);
                STILL.check = true; await step(4); STILL.missed.clear(); await step(20); STILL.check = false; out.missed = [...STILL.missed].slice(0, 6);
                STILL.none = STILL.full = 0; await step(10); out.still = STILL.none / 10; out.full = STILL.full / 10;
                // a map kept keeps the matrix it was drawn with
                const L = SHADOWS.csm ? SHADOWS.csm.lights.map(l => l.shadow) : [], own = R.render, drawn = new Set(); let kept = 0, moved = 0;
                R.render = function (sc, cam) { const i = L.findIndex(q => q.camera === cam); if (i >= 0) drawn.add(i); return own.apply(this, arguments); };
                for (let k = 0; k < 24; k++) { const was = L.map(q => q.matrix.elements.join()); drawn.clear(); await step(1); L.forEach((q, i) => { if (drawn.has(i)) return; kept++; if (q.matrix.elements.join() !== was[i]) moved++; }); }
                delete R.render; if (R.render !== own) R.render = own;
                Object.assign(out, { maps: L.length, kept, moved });
                // only what each view sees, against all of it in every pass
                const W = 480, H = 270, rt = new T.RenderTarget(W, H), shot = async (o, v) => { KEEP.on = o === "keep" ? v : true; SHAPES.on = o === "shapes" ? v : true; shapesFrame(); ENGINE.squares = o === "squares" ? v : true; CULL.on = o === "cull" ? v : true; ENGINE.hidden = o === "hidden" ? v : true; STILL.on = o === "still" ? v : true; L.forEach(q => { q.needsUpdate = true; }); for (let i = 0; i < 2; i++) { R.setRenderTarget(rt); R.render(GR.scene, GR.camera); R.setRenderTarget(null); } return R.readRenderTargetPixelsAsync(rt, 0, 0, W, H); };
                const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1) n++; return n; };
                out.pic = {}; for (const o of ["cull", "hidden", "still", "keep", "shapes", "squares"]) { const a = await shot(o, true), b = await shot(o, false), c = await shot(o, true); out.pic[o] = [differ(a, b), differ(a, c), a.length]; }
                CULL.on = ENGINE.hidden = STILL.on = KEEP.on = SHAPES.on = true;
                // the batches' tables: moved about so that trees come and go, only the rows that changed are sent; then all of every table, and the picture is the same
                { const p0 = s.st.pos.clone(), sent = ENGINE.sent; for (let i = 0; i < 24; i++) { s.st.pos.x = p0.x + Math.sin(i / 24 * 6.2832) * 240; await step(1); } s.st.pos.copy(p0); await step(12); out.rows = ENGINE.sent - sent;
                  await shot("", true); const a = await shot("", true); ENGINE.rows = false; let n = 0; GR.scene.traverse(o => { if (o.isBatchedMesh) for (const t of [o._matricesTexture, o._colorsTexture]) if (t) { t.needsUpdate = true; n++; } }); await shot("", true); const b = await shot("", true); ENGINE.rows = true; out.tables = [n, differ(a, b), a.length]; }
                rt.dispose();
                ENGINE.squares = true; out.copies = [...ENGINE.copies];
                // a picture gone through in a worker is what the main thread makes of it; each model picture is unpacked once
                { const { pix, PIX } = await m("render/pixels.js"), { work } = await m("render/pixelwork.js"), A = await m("assets.js"), u = async i => A.assetUrl("env.surf.sand_dry_" + i), job = { what: "scan", urls: { a: await u("a"), h: await u("h"), m: await u("m"), n: await u("n") }, S: 256 }, a = await pix(job), b = await work(job, (w, h) => new OffscreenCanvas(w, h));
                  let d = 0; for (const k of ["color", "data"]) for (let i = 0; i < a[k].length; i++) if (a[k][i] !== b[k][i]) d++; out.pictures = { d, n: a.color.length + a.data.length, made: PIX.made, off: PIX.off, shared: A.PICTURES.shared, kept: A.PICTURES.of.size }; }
                // the view has its own list of trees in every frame, also where a shadow map is drawn in the middle of it
                { const B = R.backend, draw = B.draw, lists = new Map(), s0 = KEEP.still, c0 = KEEP.copies; B.draw = function (ro) { const o = ro.object; if (o.isBatchedMesh && o._indirectTexture && !ro.camera.isOrthographicCamera && ro.camera === GR.camera) { const k = o.name; if (!lists.has(k)) lists.set(k, new Set()); lists.get(k).add(o._indirectTexture.id); } return draw.apply(this, arguments); };
                  await step(40); B.draw = draw; out.lists = [...lists].map(([k, v]) => [k, v.size]); out.keep = [KEEP.still - s0, KEEP.copies - c0]; out.shapes = SHAPES.list.filter(q => q.bm.visible).map(q => [q.bm.name, q.bm.material === q.light, q.o.visible]); }
                return out;
            });
            check("our changes to three.js are in place", en.rev === "188" && en.mips && en.precise, `three.js r${en.rev}; the pictures' levels ${en.mips ? "sent" : "NOT sent"}, exact positions ${en.precise ? "on" : "OFF"}`);
            check("what stands still goes straight to its draw, and nothing is missed by it", en.missed.length === 0 && en.still > 5, `${en.still.toFixed(0)} draws a frame with nothing to work out, ${en.full.toFixed(0)} in full; missed: ${en.missed.map(([k, n]) => `${k} ×${n}`).join("; ") || "nothing"}`);
            check("a shadow map kept a while is read where it was drawn", en.maps === 4 && en.kept > 10 && en.moved === 0, `${en.maps} maps; ${en.kept} times one was kept for a frame, ${en.moved} times its matrix moved all the same`);
            check("the view draws its own trees, whatever shadow map is drawn meanwhile", en.lists.length > 2 && en.lists.every(([, n]) => n === 1), en.lists.map(([k, n]) => `${k}: ${n}`).join("; "));
            check("what stands still in a shadow map is drawn now and then, what moves every frame", en.keep[0] > 2 && en.keep[0] < 24 && en.keep[1] >= 78, `in 40 frames ${en.keep[0]} drawings of what stands still, ${en.keep[1]} copies with what moves on top`);
            check("only the changed rows of the trees' tables are sent, and nothing is missed by it", en.rows > 0 && en.tables[0] > 10 && en.tables[1] <= en.tables[2] * 0.0002, `${(en.rows / 1024).toFixed(0)} KB in rows; against all ${en.tables[0]} tables sent whole ${en.tables[1]} of ${en.tables[2]} values differ`);
            check("only the grass in view is drawn", en.copies[0] > 0 && en.copies[1] > 0, `${en.copies[0]} clumps drawn, ${en.copies[1]} behind the camera or beside it left out`);
            check("pictures gone through in a worker are the same, and each in the models is unpacked once", en.pictures.d === 0 && en.pictures.made > 10 && !en.pictures.off && en.pictures.shared > 5, JSON.stringify(en.pictures));
            check("leaves are drawn as shapes, then lit", en.shapes.length > 0 && en.shapes.every(q => q[1] && q[2]), en.shapes.map(q => q[0]).join(", "));
            check("drawing only what is seen changes nothing in the picture", Object.values(en.pic).every(([d, again, n]) => d <= again + n * 0.0002), Object.entries(en.pic).map(([k, [d, again, n]]) => `${k}: ${d} of ${n} values differ (${again} between two the same)`).join("; "));
            // a still mesh given new buffers in the old ones' place, as the far trees are when a tile of ground comes or goes: they must be sent
            const nb = await sp.evaluate(async () => {
                const m = f => import("/src/" + f), T = await import("three"), GR = await m("render/graphics.js"), { FL } = await m("world/flora.js"), { STILL } = await m("render/still.js"), dev = GR.renderer.backend.device, errs = [], on = e => errs.push(e.error.message.split("\n")[0]);
                const step = async n => { for (let i = 0; i < n; i++) { window.__raf(performance.now()); await new Promise(r => setTimeout(r, 4)); } }, g = FL.imp.geo;
                dev.addEventListener("uncapturederror", on); await step(8); const none = STILL.none; await step(2); const still = STILL.none - none;
                for (const k of ["aP", "aQ", "aL", "aN"]) { const a = g.attributes[k]; g.setAttribute(k, new T.InstancedBufferAttribute(a.array.slice(), a.itemSize)); }
                await step(4); await dev.queue.onSubmittedWorkDone(); await step(2); dev.removeEventListener("uncapturederror", on);
                return { still, errs, n: g.instanceCount, shown: FL.imp.mesh.visible };
            });
            check("a still thing's new buffers are sent", nb.still > 0 && nb.n > 0 && nb.shown && nb.errs.length === 0, nb.errs.length ? `${nb.errs.length} errors: ${nb.errs[0]}` : `${nb.n} far trees given new lists while still, no error from the graphics card`);
            // render/leaves.js: every card is still there once, in the order it goes; what is drawn at a distance holds every card that
            // is not yet shrunk away there; and each kind has its own measured widening
            const lv = await sp.evaluate(async () => {
                const m = f => import("/src/" + f), L = await m("render/leaves.js"), E = await m("world/envkit.js"), F = await m("world/flora.js"), { LEAF_WIDE } = await m("data/surfaces.js"), bad = []; let n = 0, least = 1;

                for (const [name, K] of E.KITS) for (const [k, g] of F.thinned(K)) {
                    n++; const C = g.userData.cards, w = g.attributes.aCard.array, ix = g.index.array, cut = L.cuts(g), N = C.ends.length, say = t => bad.push(`${name} ${k}: ${t}`);
                    if (C.least < 1 && !(name in LEAF_WIDE)) say("no widening of its own");
                    if (C.ends[N - 1] !== ix.length || cut[0] !== ix.length) say("cards missing from the index");
                    const seen = new Set(); for (const v of ix) seen.add(v); if (seen.size !== g.attributes.position.count) say(`${g.attributes.position.count - seen.size} points in no card`);
                    let was = -1; for (let i = 0; i < ix.length; i++) { const r = w[ix[i] * 4 + 3] % 1; if (r < was) { say("out of order"); break; } was = r; }
                    for (let l = 1; l < L.LEVELS; l++) {
                        // (from the nearest place this level is drawn at, taken from levelAt itself)
                        let d = 1; while (L.levelAt(d * d) < l && d < 5000) d++;
                        const s = Math.min(1, Math.max(C.least, (L.LEAF.at / Math.max(1, d - 17)) ** L.LEAF.fall)); for (let i = cut[l]; i < ix.length; i++) if (s * (1 + L.LEAF.soft) - w[ix[i] * 4 + 3] % 1 > 1e-4) { say(`level ${l} leaves out a card that shows at ${d} m`); break; }
                        least = Math.min(least, cut[l] / ix.length);
                    }
                }
                const { tierOf } = await m("render/tier.js"), { TIERS: SC } = await m("data/scenery.js"); return { on: L.LEAF.on, n, bad, least, whole: L.LEAF.at, lod0: tierOf(SC, "scenery", "trees").lod0 };
            });
            check("a crown loses its leaves in order, and draws every one that shows", lv.on && lv.n > 10 && lv.whole >= Math.min(lv.lod0, 150) && lv.bad.length === 0, lv.bad.slice(0, 5).join("; ") || `${lv.n} crowns, whole to ${lv.whole.toFixed(0)} m; the furthest draw ${(lv.least * 100).toFixed(0)}% of their leaves`);
            // each plant drawn as the model you see just before the switch and as its impostor, side by side under
            // the game's light: the same colour (each channel within 20%) and about the same size (the model 0.7–1.8
            // times the impostor's cover, so a palm can't go bare before its impostor takes over)
            const pm = await sp.evaluate(() => Promise.race([window.__sky.plantMatch(), new Promise(ok => setTimeout(() => ok({ plants: {}, late: true }), 180000))]));
            const bad = [], say = [];
            for (const [p, v] of Object.entries(pm.plants)) {
                const [m, i, dist] = v, ratio = [0, 1, 2].map(c => i.rgb[c] / Math.max(1e-4, m.rgb[c])), cover = m.cover / Math.max(1e-6, i.cover);
                const lum = x => 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2];
                say.push(`${p} ${(lum(i.rgb) / lum(m.rgb)).toFixed(2)}× bright, cover ${cover.toFixed(2)} at ${dist} m`);
                if (ratio.some(r => r < 0.8 || r > 1.25) || cover < 0.7 || cover > 1.8 || !(m.cover > 0) || !(i.cover > 0)) bad.push(`${p}: model ${m.rgb.join("/")} (cover ${m.cover}), impostor ${i.rgb.join("/")} (cover ${i.cover})`);
            }
            if (pm.late) bad.push("plantMatch() took over 3 minutes");
            check("the impostors look like their models", bad.length === 0 && serr.length === 0, bad.length ? bad.join("; ") : `impostor against model: ${say.join("; ")}`);
            // and against the full model, plain and in the colours of a tree in flower (which once glowed white far away): each
            // kind's far picture within 20% of its near model's mean brightness (the bare and the needled trees are the furthest off,
            // 15%, and which side of it they fall differs from one graphics card to another)
            const lum = x => 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2], far = {}, off = [];
            for (const [what, tint] of [["plain", null], ["in flower", 0.999]]) {
                const near = await sp.evaluate(t => Promise.race([window.__sky.plantMatch(null, 0, t), new Promise(ok => setTimeout(() => ok({ plants: {}, late: true }), 180000))]), tint);
                if (near.late) off.push("plantMatch() took over 3 minutes");
                for (const [p, [m, i]] of Object.entries(near.plants)) { const r = far[`${p}${tint ? " in flower" : ""}`] = lum(i.rgb) / lum(m.rgb); if (!(r > 0.8 && r < 1.2)) off.push(`${p} ${what}: ${r.toFixed(2)}×`); }
            }
            check("a tree far away is as bright as it is near", off.length === 0 && Object.keys(far).some(p => p.includes("flower")), off.length ? off.join("; ") : Object.entries(far).map(([p, r]) => `${p} ${r.toFixed(2)}×`).join("; "));
        }
        await sp.close();
    }
    }
    if (section("cover")) {
    // (?noepic here and on the pages below that test the chain islands: Veilcrown has its own test, on the GPU)
    // the ground cover (world/cover.js, world/groundcover.js): grass and flowers round the camera, by the ground's rules
    // (nothing on or beside a strip, on its apron, in the sea, on sand or rock), the same clumps in the same spots
    // every time, at home and on the generated land, and within the tier's caps
    {
        const gp = await browser.newPage({ viewport: { width: 480, height: 270 } }), gerr = [];
        gp.on("pageerror", e => gerr.push(e.message));
        await gp.addInitScript(holdFrames);
        const why = await openGame(gp, `http://localhost:${srv.address().port}/index.html?noepic`);
        if (!why) await gp.evaluate(drawWhenFree);
        const names = ["the ground cover keeps to its rules", "the ground cover is the same every time", "the lagoons lie round their islands", "in low flight the grass is there before the aircraft, each patch made once", "the meadow's flowers stand in drifts of one kind, the reeds by the water", "the flowers' heads have their shapes, and the boreal ferns keep under the trees", "the ground cover grows on the generated land and stays within its caps"];
        const D_SHORE = (await import(url.pathToFileURL(path.join(ROOT, "src", "data", "groundcover.js")).href)).RULES.shore[1];
        if (why) names.forEach(n => check(n, false, why));
        else {
            // the lagoons' map (render/lagoon.js), read back: at each home island's middle it says land, and land and
            // water agree with the ground all over its middle; the same picture turned over would not
            const lg = await gp.evaluate(async () => {
                const s = window.__sky; await s.ready;
                const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
                run(2); s.clock = 10; s.respawn(); run(150);   // (the first frame builds the world; the map follows it within 2 s)
                const G = await import("/src/render/lagoon.js"), R = (await import("/src/render/graphics.js")).renderer, D = (await import("/src/data/graphics.js")).SEALOOK.lagoon, { LAGOON } = G;
                // (its map is read back: drawn again, in a frame that is drawn)
                LAGOON.frameNo = -1; window.__raf(t0 + ++n * 1000 / 60, true);
                if (!LAGOON.drawn) return { drawn: 0 };
                const N = D.map, px = await R.readRenderTargetPixelsAsync(LAGOON.map, 0, 0, N, N);
                const half = v => { const e = v >> 10 & 31, m = v & 1023; return e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24; };
                const at = (x, z) => { const i = Math.floor(((x - LAGOON.at.x) / D.size + 0.5) * N), j = Math.floor(((z - LAGOON.at.y) / D.size + 0.5) * N); return i < 0 || j < 0 || i >= N || j >= N ? null : half(px[(j * N + i) * 4]); };
                const out = { drawn: LAGOON.drawn, isles: 0, dry: 0, water: 0, right: 0 };
                const { groundAt } = await import("/src/world/jobs.js");
                for (const is of s.land) {   // (those built so far)
                    if (is.sub || is.epic) continue; const c = at(is.x, is.z); if (c === null) continue;
                    out.isles++; if (c < 0.05) out.dry++;
                }
                // every texel's word for land against the ground's own height, over the middle of the map
                for (let k = 0; k < 4000; k++) {
                    const x = LAGOON.at.x + (k * 0.618034 % 1 - 0.5) * 9000, z = LAGOON.at.y + (k * 0.754878 % 1 - 0.5) * 9000, h = groundAt(x, z);
                    if (Math.abs(h - D.land) < 1.5) continue;
                    out.water++; if ((at(x, z) < 0.02) === (h > D.land)) out.right++;
                }
                return out;
            });
            check("the lagoons lie round their islands", lg.drawn > 0 && lg.isles > 2 && lg.dry === lg.isles && lg.right > lg.water * 0.985,
                `drawn ${lg.drawn} times; ${lg.dry} of ${lg.isles} islands' middles are land on it; land and water right at ${lg.right} of ${lg.water} places`);
            const gc = await gp.evaluate(async () => {
                const s = window.__sky; await s.ready;
                const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
                run(2); s.clock = 10; s.respawn(); run(2);
                const C = await import("/src/world/cover.js"), I = await import("/src/world/islands.js"), G = await import("/src/world/ground.js"), D = await import("/src/data/groundcover.js");
                const T = s.tierOf(D.TIERS, "groundcover", "grass");
                for (let i = 0; i < 400 && s.world.cover.info().cells < 40; i++) run(1);
                run(60);
                const is = s.land.find(q => q.rw && q.rw.id === s.save.at) || s.island(0), rw = is.rw;
                const out = { home: 0, onStrip: 0, onApron: 0, wet: 0, bare: 0, kinds: {}, same: true, sameAgain: true };
                const w = new Float64Array(6);
                for (const c of s.world.cover.clumps()) {
                    out.home++; out.kinds[c.kind] = (out.kinds[c.kind] || 0) + 1;
                    const [a, cc] = I.rwLocal(rw, c.x, c.z);
                    if (Math.abs(a) < rw.len / 2 + 5 && Math.abs(cc) < rw.hw + 1) out.onStrip++;
                    if (cc - rw.hw > 5 && cc - rw.hw < 50 && Math.abs(a) < 30) out.onApron++;
                    const h = I.landH(is, c.x, c.z);
                    if (h < 0.5) out.wet++;
                    G.splatWeights(is, h, 1, c.x, c.z, w);
                    const tot = w[0] + w[1] + w[2] + w[3] + w[4] + w[5];
                    if ((w[0] + w[1] + w[4]) / tot > 0.6) out.bare++;
                }
                // a cell made twice comes out the same, to the bit
                const c0 = C.cellAt(s.st.pos.x + 60, s.st.pos.z + 40), nn = Math.round(15.6 / T.spacing);
                for (let k = 0; k < 6; k++) { const A = C.cellCover(c0.face, c0.x + k, c0.y - k, nn), B = C.cellCover(c0.face, c0.x + k, c0.y - k, nn); if (A.length !== B.length || A.some((v, i) => v !== B[i] && !(Number.isNaN(v) && Number.isNaN(B[i])))) out.same = false; if (A.some(v => Number.isNaN(v))) out.sameAgain = false; }
                out.clumps = s.world.cover.info().clumps; out.max = T.max;
                // far from home: the generated land's meadows (the temperate heartland), low over the ground
                const W = s.world, b = W.findBiome("temperate"), p = W.along(b.km, b.deg);
                s.auto.on = false; s.autoReset(true);   // (nobody flies: the flaps as they were left, so it looks at the same meadow)
                W.teleport(p, Math.max(0, W.streamedAt(p)) + 5, 0, 30);
                for (let i = 0; i < 300; i++) { run(1); await new Promise(r => setTimeout(r, 5)); }
                for (let i = 0; i < 400 && s.world.cover.info().cells < 40; i++) run(1);
                run(30);
                const away = s.world.cover.clumps(), info = s.world.cover.info();
                out.away = away.length; out.awayDrawn = info.clumps; out.under = 0;
                for (const c of away.slice(0, 400)) { const g = W.streamedAt(W.frame ? W.frame.toUnit(c.x, c.z) : null); if (Number.isFinite(g) && (c.y > g + 0.05 || c.y < g - 0.3)) out.under++; }
                out.awayKinds = [...new Set(away.map(c => c.kind))];
                // the flowers stand in drifts by kind: a flower's nearest flower is of its own kind far more often than
                // an even mix of the same flowers would give; the reeds only by the shore
                const fl = away.filter(c => D.SETS.meadow.bloom[c.kind]).slice(0, 1500), cnt = {};
                fl.forEach(c => cnt[c.kind] = (cnt[c.kind] || 0) + 1);
                let sameNb = 0;
                for (const c of fl) { let best = null, bd = 1e9; for (const o of fl) { if (o === c) continue; const d = (o.x - c.x) ** 2 + (o.z - c.z) ** 2; if (d < bd) { bd = d; best = o; } } if (best && best.kind === c.kind) sameNb++; }
                out.drift = { flowers: fl.length, same: fl.length ? sameNb / fl.length : 0, even: Object.values(cnt).reduce((a, n) => a + (n / fl.length) ** 2, 0) };
                out.reedsHigh = away.filter(c => c.kind === "reeds" && c.y > D.RULES.shore[1] + 0.1).length;
                out.models = s.world.cover.info().models;
                // where there is more grass than the tier draws at once, all of it is thinner: it never stops short in a line
                {
                    const G = await import("/src/world/groundcover.js"), T = G.GC.T, max = T.max, cam = { x: G.GC.at.x, y: G.GC.at.y, z: G.GC.at.z };
                    G.groundCoverFrame(cam, null, 1e4); const own = { ...G.GC.stats };
                    T.max = Math.round(own.clumps / 4); G.GC.dirty = true; G.groundCoverFrame(cam, null, 1e4); const few = { ...G.GC.stats };
                    T.max = max; G.GC.dirty = true; G.groundCoverFrame(cam, null, 1e4);
                    out.edge = { own: own.reach, few: few.reach, radius: T.radius, clumps: few.clumps, max: Math.round(own.clumps / 4) };
                }
                // flown low over it at 35 m/s, the cover is there before the camera is, each cell made once (the frame's own
                // time doesn't count here: the budget is wide)
                {
                    const G = await import("/src/world/groundcover.js"), T = G.GC.T, X0 = G.GC.at.x, Z0 = G.GC.at.z, y = Math.max(0, s.groundAt(X0, Z0)) + 12, v = { x: 35, y: 0, z: 0 }, cam = { x: X0, y, z: Z0 };
                    G.groundCoverFrame(cam, null, 1e4, v);
                    const ids = new Set(G.GC.cells.keys()), made = G.GC.stats.made; let fresh = 0, late = 0;
                    for (let k = 0; k < 40; k++) {
                        // (before this step's cells are made: is what has come within the radius ahead already there?)
                        cam.x += 5; cam.y = Math.max(0, s.groundAt(cam.x, Z0)) + 12;
                        for (let d = 0; d < T.radius - 25; d += 8) { const c = C.cellAt(cam.x + d, Z0); if (!G.GC.cells.has(`${c.face}/${c.x}/${c.y}`)) late++; }
                        G.groundCoverFrame(cam, null, 1e4, v);
                        for (const id of G.GC.cells.keys()) if (!ids.has(id)) { ids.add(id); fresh++; }
                    }
                    out.ahead = { late, fresh, made: G.GC.stats.made - made, radius: T.radius };
                }
                // the clouds' cover map is worked out over several frames in flight: the same map as drawn at once
                {
                    const F = await import("/src/render/cloudfield.js"), CF = F.CF, fill = CF.fill;
                    const L = [[0, 700, 0], [2600, 760, -900], [-3100, 720, 1800]].map(([x, y, z], i) => ({ x, y, z, sy: 1, k: 1, dark: i === 2 ? 1 : 0, puffs: [[0, 60, 0, 500], [220, 90, 60, 340], [-260, 40, -80, 300]] }));
                    CF.fill = 0.4;
                    F.drawCloudField(L, 0, 0);
                    const whole = ["cov", "hgt", "lift", "dark"].map(k => CF[k].slice()), was = CF.cov;
                    CF.frames = CF.every;
                    let n = 0;
                    while (CF.cov === was && n < 400) { F.cloudFieldFrame(L, 0, 0, 0, 0, 0); n++; }
                    out.map = { frames: n, off: ["cov", "hgt", "lift", "dark"].reduce((s, k, i) => s + CF[k].reduce((q, v, j) => q + (v !== whole[i][j] ? 1 : 0), 0), 0), cloud: whole[0].reduce((s, v) => s + (v > 0.1 ? 1 : 0), 0) };
                    CF.fill = fill; CF.dirty = true;
                }
                // high up, none is drawn
                W.teleport(p, Math.max(0, W.streamedAt(p)) + 600, 0, 50); run(3);
                out.hiddenHigh = s.world.cover.info().hidden;
                // every clump with heads carries its kind's head shape (the blades cut them to it)
                out.shapes = { checked: 0, wrong: 0 };
                const H = await import("/src/world/height.js"), P = await import("/src/world/planet.js"), KN = C.KIND_NAMES;
                const cellOf = q => P.unitToTile(q, H.LATTICE).tile;
                { const c1 = cellOf(p); for (let k = 0; k < 8; k++) { const A = C.cellCover(c1.face, c1.x + k, c1.y, nn); for (let o = 0; o < A.length; o += C.STRIDE) { const K = D.KINDS[KN[A[o + 19]]]; if (!K.head) continue; out.shapes.checked++; if (A[o + 27] !== D.HEADS.indexOf(K.head.shape)) out.shapes.wrong++; } } }
                // the boreal forest's ferns stay under the trees: none in a cell whose forest share is under half
                const bb = W.findBiome("boreal"), out2 = { open: 0, openFern: 0, forest: 0, forestFern: 0 };
                for (let k = -40; k <= 40; k++) {
                    const q = W.along(bb.km + k * 0.06, bb.deg), c2 = cellOf(q), bi = W.biome(q);
                    if (bi.family !== "boreal" || bi.tundra > 0.05) continue;
                    const A = C.cellCover(c2.face, c2.x, c2.y, nn), f = bi.forest < 0.5 ? "open" : bi.forest > 0.97 ? "forest" : null;
                    if (!f) continue;
                    for (let o = 0; o < A.length; o += C.STRIDE) { out2[f]++; if (KN[A[o + 19]] === "fern") out2[f + "Fern"]++; }
                }
                out.boreal = out2;
                return out;
            });
            check("the ground cover keeps to its rules", gc.home > 1000 && gc.onStrip === 0 && gc.onApron === 0 && gc.wet === 0 && gc.bare === 0 && gerr.length === 0,
                `${gc.home} clumps round the strip (${Object.entries(gc.kinds).map(([k, v]) => `${v} ${k}`).join(", ")}): ${gc.onStrip} on the strip, ${gc.onApron} on the apron, ${gc.wet} in the water, ${gc.bare} on sand or rock${gerr.length ? "; errors: " + gerr.join(" | ") : ""}`);
            check("the ground cover is the same every time", gc.same && gc.sameAgain, gc.same ? "six cells made twice: the same clumps to the bit, no NaN in them" : "a cell made twice differed");
            // (world/coverworker.js: cells made off the main thread)
            const cw = await gp.evaluate(async () => {
                const s = window.__sky; s.world.reset(); s.respawn(); window.__raf(performance.now());   // (home: elsewhere the cells are made here)
                const C = await import("/src/world/cover.js"), J = await import("/src/world/jobs.js"), W = new Worker("/src/world/coverworker.js", { type: "module" }), at = s.st.pos, c = C.cellAt(at.x, at.z), out = { n: 0, clumps: 0, off: 0, error: null };
                const ask = m => new Promise(ok => { W.onerror = e => ok({ error: e.message }); W.onmessage = e => ok(e.data); W.postMessage(m); });
                W.postMessage({ land: J.land.filter(i => !i.gen).map(i => i.id), gen: J.genRw.map(r => ({ x: r.x, z: r.z, dx: r.dx, dz: r.dz, len: r.len, hw: r.hw })) });
                for (let dx = -3; dx <= 3; dx += 2) for (let dy = -3; dy <= 3; dy += 2) { const here = C.cellCover(c.face, c.x + dx, c.y + dy, 14), r = await ask({ id: 1, face: c.face, X: c.x + dx, Y: c.y + dy, n: 14 }); out.n++; out.clumps += here.length / C.STRIDE; if (r.error || r.data.length !== here.length || r.data.some((v, i) => !Object.is(v, here[i]))) { out.off++; out.error = r.error || out.error; } }
                W.terminate(); return out;
            });
            check("the grass made in a worker is the same as made here", cw.off === 0 && cw.clumps > 100, `${cw.n} cells, ${cw.clumps} clumps, ${cw.off} cells that differ${cw.error ? ": " + cw.error : ""}`);
            check("the meadow's flowers stand in drifts of one kind, the reeds by the water", gc.drift.flowers > 100 && gc.drift.same > gc.drift.even * 1.8 && gc.reedsHigh === 0,
                `${gc.drift.flowers} flowers in the temperate meadow: ${(gc.drift.same * 100).toFixed(0)}% have a nearest flower of their own kind (an even mix: ${(gc.drift.even * 100).toFixed(0)}%); ${gc.reedsHigh} reeds above ${D_SHORE} m; the models drawn: ${(gc.models || []).join(", ")}`);
            check("the flowers' heads have their shapes, and the boreal ferns keep under the trees", gc.shapes.checked > 50 && gc.shapes.wrong === 0 && gc.boreal.open > 200 && gc.boreal.openFern === 0,
                `${gc.shapes.checked} clumps with heads, ${gc.shapes.wrong} with the wrong shape; in the boreal open ${gc.boreal.openFern} ferns among ${gc.boreal.open} clumps, under the boreal forest ${gc.boreal.forestFern} among ${gc.boreal.forest}`);
            check("the grass thins out to its edge, never stopping short in a line", gc.edge.own >= gc.edge.radius * 0.9 && gc.edge.few >= gc.edge.radius * 0.9 && gc.edge.clumps <= gc.edge.max,
                `reaches ${gc.edge.own.toFixed(0)} of ${gc.edge.radius} m; with room for a quarter of it (${gc.edge.max} clumps) ${gc.edge.few.toFixed(0)} m, ${gc.edge.clumps} drawn`);
            check("in low flight the grass is there before the aircraft, each patch made once", gc.ahead.late === 0 && gc.ahead.fresh > 50 && gc.ahead.made === gc.ahead.fresh,
                `200 m flown at 35 m/s: ${gc.ahead.late} places ahead without their cover within ${gc.ahead.radius} m; ${gc.ahead.fresh} new cells, ${gc.ahead.made} made`);
            check("the clouds' map drawn a slice a frame is the one drawn at once", gc.map.off === 0 && gc.map.frames > 2 && gc.map.frames < 60 && gc.map.cloud > 50,
                `${gc.map.frames} frames, ${gc.map.off} numbers of four maps differ; cloud over ${gc.map.cloud} texels`);
            check("the ground cover grows on the generated land and stays within its caps", gc.away > 500 && gc.under === 0 && gc.awayDrawn <= gc.max && gc.clumps <= gc.max && gc.hiddenHigh,
                `${gc.away} clumps in the temperate heartland (${gc.awayKinds.join(", ")}), ${gc.under} of the first 400 off the drawn ground; ${gc.clumps} and ${gc.awayDrawn} drawn (at most ${gc.max}); none drawn 600 m up: ${gc.hiddenHigh}`);
        }
        await gp.close();
    }
    }
    if (section("balanced")) {
    // Balanced (a phone) at the strip with the scenery in: the frame draws few enough objects (the CPU cost of a frame
    // on a phone is per object drawn), the ground takes the half-size textures, the props share one atlas
    {
        const bp = await browser.newPage({ viewport: { width: 640, height: 360 } }), berr = [];
        bp.on("pageerror", e => berr.push(e.message));
        await bp.addInitScript(() => { localStorage.setItem("skyrunner-v2", JSON.stringify({ version: 13, slot: 0, gfx: "low" })); });
        await bp.addInitScript(holdFrames);
        const why = await openGame(bp, `http://localhost:${srv.address().port}/index.html?noepic`);
        if (why) ["a phone's frame stays within its object budget", "Balanced fetches the small ground textures", "Balanced draws the test area with the small scans", "the generated land gets its scans too", "on Balanced too the impostors look like their models, morning and evening", "a phone's ground settles over the mainland, and leaves nothing behind"].forEach(n => check(n, false, why));
        else {
            const b = await bp.evaluate(async () => {
                const s = window.__sky; await s.ready;
                const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
                run(2); s.respawn(); run(2); await s.sceneryReady(240000); run(30);
                // (counted in a frame with the blinking wing lights dark, always the same moment of their blink (main.js: every 1.3 and 1.1 s,
                // together every 14.3 s): lit, they are one or two sprites more, so 90 is not the most a frame may show)
                const dark = (Math.ceil((t0 + (n + 1) * 1000 / 60) / 14300) * 14300) + 500;
                const o = s.objectsIn(() => window.__raf(dark));
                const files = s.groundFiles(), want = (await (await fetch("/assets/manifest.json")).json()).assets.filter(a => /^env\.tex\..*_512$/.test(a.id)).length;
                // (unpacked in workers: the files themselves are looked at)
                const { assetUrl } = await import("/src/assets.js"), loaded = await Promise.all(files.map(async id => { const u = await assetUrl(id), b = u && await createImageBitmap(await (await fetch(u)).blob()); return b ? b.width : 0; }));
                // the generated land's scans, on its way or in
                for (let i = 0; i < 600 && s.world.info().scans === "loading"; i++) await new Promise(ok => setTimeout(ok, 100));
                return { land: s.world.info().scans, gfx: s.save.gfx, o, scans: [...s.SCANS.files], scanned: s.island(0).ground.material.userData.ground, files, loaded, want, atlas: s.propsAtlas(), st: s.sceneryState() };
            });
            // (frames are drawn only when looked at from here on: the frame counted above has every one before it drawn, or without a
            // graphics card it showed three meshes more)
            await bp.evaluate(drawWhenFree);
            const BUDGET = 90;   // (80 until Low saw further, on 29 December 2026: three draws more; and since the leaves are drawn in two passes, which halves the graphics card's time there, two to four more)
            check("a phone's frame stays within its object budget", b.gfx === "low" && b.o.n > 20 && b.o.n <= BUDGET && b.st.flora && b.atlas.layers > 0 && berr.length === 0,
                `${b.o.n} objects drawn at the strip on Balanced (budget ${BUDGET}: ${Object.entries(b.o.by).map(([k, v]) => `${v} ${k}`).join(", ")}); the props' maps in ${b.atlas.layers} atlas layers of ${b.atlas.size}² shared by ${b.atlas.batches} batches${berr.length ? "; errors: " + berr.join(" | ") : ""}`);
            const heavy = b.scans.filter(id => !/_(a_512|h)$/.test(id));
            check("Balanced draws the test area with the small scans", b.scanned === "scanned" && b.scans.length > 0 && !heavy.length, `${b.scanned}; ${b.scans.length} pictures of the library asked for${heavy.length ? ", too large: " + heavy.join(", ") : ""}`);
            check("the generated land gets its scans too", b.land === "ready", `they are ${b.land}`);
            const big = b.files.filter(id => !/_512$/.test(id));
            check("Balanced fetches the small ground textures", b.files.length > 0 && b.want > 0 && big.length === 0 && b.loaded.every(w => w === 512),
                `${b.files.length} ground and strip maps asked for, ${b.files.length - big.length} of them the _512 files${big.length ? " (full-size: " + big.join(", ") + ")" : ""}, loaded at ${[...new Set(b.loaded)].join("/")} px`);
            // Balanced's impostors have a light of their own (world/flora.js impostorMaterial): each in its model's colour in the
            // forenoon (a little short of blue, never over it: that would turn the trunks mauve), and with the sun low on either side as bright as the models, all together and none far off
            const lum = x => 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2], bad = [], say = [];
            for (const hour of [10, 7, 17.3]) {
                const pm = await bp.evaluate(h => { const s = window.__sky; s.clock = h; for (let i = 0; i < 40; i++) window.__raf(window.__at = Math.max(window.__at || 0, performance.now()) + 1000 / 60, i >= 37);
                    return Promise.race([s.plantMatch(), new Promise(ok => setTimeout(() => ok({ plants: {} }), 180000))]); }, hour);
                const all = Object.entries(pm.plants), L = all.map(([, [m, i]]) => lum(i.rgb) / lum(m.rgb)), mean = L.reduce((a, r) => a + r, 0) / L.length;
                if (all.length < 20 || !(mean > 0.85 && mean < 1.15)) bad.push(`at ${hour} h ${mean.toFixed(2)}× as bright, ${all.length} plants`);
                all.forEach(([p, [m, i]], q) => { if (hour === 10 ? m.rgb.some((v, c) => !(i.rgb[c] / v > (c === 2 ? 0.5 : 0.75) && i.rgb[c] / v < 1.33)) : !(L[q] > 0.6 && L[q] < 1.6)) bad.push(`${p} at ${hour} h: model ${m.rgb.join("/")}, impostor ${i.rgb.join("/")}`); });
                say.push(`${hour} h ${mean.toFixed(2)}× (${Math.min(...L).toFixed(2)} to ${Math.max(...L).toFixed(2)})`);
            }
            check("on Balanced too the impostors look like their models, morning and evening", bad.length === 0 && berr.length === 0, bad.length ? bad.join("; ") : `as bright as the models: ${say.join(", ")}`);
            // over the mainland: the ground's tiles come, and then stay (once, the coarse ones above those drawn were thrown away and made again for
            // ever: Low's cache is small), and the far trees' old lists don't stay on the graphics card when new ones take their place
            // (each wait ends as soon as the ground is still; 400 s is for a computer without a graphics card, at 0.4 s a frame and more)
            const ti = await bp.evaluate(async () => {
                const s = window.__sky, W = s.world, st = s.st, mem = (await import("/src/render/graphics.js")).renderer.info.memory, b = W.findBiome("tropical");
                let now = window.__at = Math.max(window.__at || 0, performance.now());
                const go = km => { const p = W.along(km, b.deg); W.teleport(p, Math.max(0, W.streamedAt(p)) + 70, (b.deg + 40) * Math.PI / 180, 41); st.parked = false; st.wheels = 0; return [st.pos.clone(), st.vel.clone(), st.q.clone()]; };
                const settle = async at => { let calm = 0, n = 0, last = -1; for (const t0 = performance.now(); calm < 8 && performance.now() - t0 < 400000; n++) { window.__raf(now += 16.7); st.pos.copy(at[0]); st.vel.copy(at[1]); st.q.copy(at[2]); const i = W.info(); calm = W.idle() && i.drawn === last && ["ready", "failed"].includes(i.flora.state) ? calm + 1 : 0; last = i.drawn; await new Promise(r => setTimeout(r, 8)); } window.__raf(now += 16.7, true); st.pos.copy(at[0]); st.vel.copy(at[1]); st.q.copy(at[2]); return { calm, n }; };
                let at = go(b.km); const first = await settle(at), i0 = W.info(); let lo = i0.drawn, hi = i0.drawn;
                for (let k = 0; k < 120; k++) { window.__raf(now += 16.7); st.pos.copy(at[0]); st.vel.copy(at[1]); st.q.copy(at[2]); const d = W.info().drawn; lo = Math.min(lo, d); hi = Math.max(hi, d); if (k % 4 === 0) await new Promise(r => setTimeout(r, 4)); }
                const i1 = W.info(), size = []; for (let k = 1; k <= 3; k++) { size.push(mem.attributesSize / 1e6); await settle(at = go(b.km + k)); } size.push(mem.attributesSize / 1e6);
                window.__at = now; return { ...first, lo, hi, made: i1.made - i0.made, gone: i1.evicted, cached: i1.cached, trees: i1.flora.imp, grew: size[3] - size[1] };
            });
            check("a phone's ground settles over the mainland, and leaves nothing behind", ti.calm >= 8 && ti.lo > 100 && ti.lo === ti.hi && ti.made === 0 && ti.trees > 100 && ti.grew < 0.5,
                `${ti.calm >= 8 ? "still" : "NOT still"} after ${ti.n} frames; then ${ti.lo} to ${ti.hi} tiles drawn and ${ti.made} made in 120 frames, ${ti.cached} kept; ${ti.trees} far trees, their lists ${ti.grew.toFixed(1)} MB larger two places further on`);
        }
        await bp.close();
    }
    }
    if (section("noscenery")) {
    // the scenery fails to download: the islands keep their procedural ground, palms and buildings, and the game flies
    {
        // no service worker here: its own fetches would get past the page's route and download the files anyway
        const nctx = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: "block" }), np = await nctx.newPage(), nerr = [];
        np.on("pageerror", e => nerr.push(e.message));
        await np.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        await nctx.route(/\/assets\/env\//, r => r.abort());
        const why = await openGame(np, `http://localhost:${srv.address().port}/index.html?noepic`);
        if (why) check("without the scenery files the procedural islands stay", false, why);
        else {
            const nb = await np.evaluate(async () => {
                const s = window.__sky; await s.ready;
                const t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); };
                run(2); s.respawn(); run(2);
                const st = await s.sceneryReady(300000);
                for (let i = 0; i < 60; i++) s.tick(1 / 60);
                run(3);
                const home = s.islandOf(s.save.at);
                return { st, veg: !!(home.veg && home.veg.some(m => m.visible && m.count > 0)), env: !!home.rwEnv, ground: home.ground && home.ground.material.type, state: s.state };
            });
            check("without the scenery files the procedural islands stay", !nb.st.applied.ground && !nb.st.applied.flora && !nb.st.applied.airfield && nb.st.failed.length > 0 && nb.veg && !nb.env && nb.state === "fly" && nerr.length === 0,
                `${nb.st.failed.length} files failed (${nb.st.pending} still loading); applied: ${Object.entries(nb.st.applied).filter(([, v]) => v).map(([k]) => k).join(", ") || "nothing"}; the procedural palms ${nb.veg ? "drawn" : "missing"}, the procedural airfield ${nb.env ? "replaced?" : "kept"}, ground material ${nb.ground}; ${nb.state}${nerr.length ? "; errors: " + nerr.join(" | ") : ""}`);
        }
        await np.close();
        // a game opened again where it was left, on the dinosaur island, with no ordinary island near: its trees' files are asked for
        const dp = await nctx.newPage(); dp.on("pageerror", e => nerr.push(e.message));
        await dp.addInitScript(() => { window.__skyMode = "free"; window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        const addr = `http://localhost:${srv.address().port}/index.html`, no = await openGame(dp, addr);
        if (no) check("a game opened on the dinosaur island asks for its trees", false, no);
        else {
            await dp.evaluate(async () => { await __sky.ready; document.querySelector("#pMenu [data-unfold]").click(); document.querySelector("#pMenu .srow").click(); });
            await dp.goto("about:blank"); const again = await openGame(dp, addr);
            const da = again ? { again } : await dp.evaluate(async () => { const s = __sky; await s.ready; const t0 = performance.now(); for (let i = 0; i < 3; i++) window.__raf(t0 + i * 16); const c = s.sceneryState(); return { at: s.save.at, asked: c.pending + c.failed.length, far: s.epic.EL.views.has("blank") }; });
            check("a game opened on the dinosaur island asks for its trees", /^epic\.blank/.test(da.at) && da.far && da.asked > 20 && nerr.length === 0, `${JSON.stringify(da)}${nerr.length ? "; errors: " + nerr.join(" | ") : ""}`);
        }
        await nctx.close();
    }
    }

    if (section("assets")) {
    // assets: the loading screen waits for the required files, but never for ever and never for a broken one
    {
        const ap = await browser.newPage({ viewport: { width: 800, height: 600 }, serviceWorkers: "block" }), aerr = [];
        ap.on("pageerror", e => aerr.push(e.message));
        await ap.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        // (the first try for the file that can come later is cut off, as a line that drops for a moment would)
        let cut = 0; await ap.route(/crate-meshopt\.glb\?v=2/, r => !cut++ ? r.abort() : r.continue());
        const t0 = Date.now(), why = await openGame(ap, `http://localhost:${srv.address().port}/index.html?assets=tests/fixtures/manifest.json`);
        if (why) { check("models load on WebGPU (Draco, meshopt, KTX2, WebP)", false, why); check("the loading screen gives up on late and broken files", false, why); }
        else {
            const shown = await ap.evaluate(() => document.getElementById("pLoad").classList.contains("on"));
            await ap.evaluate(() => window.__sky.ready);
            const secs = (Date.now() - t0) / 1000, a = await ap.evaluate(assetCheck);
            check("models load on WebGPU (Draco, meshopt, KTX2, WebP)", a.webgpu && assetsOk(a) && cut === 2 && aerr.length === 0, sayAssets(a) + `, the late one at its second try (${cut} asked)` + (aerr.length ? "; errors: " + aerr.join(" | ") : ""));
            check("the loading screen gives up on late and broken files", shown && a.menuWasShown && a.late.join() === "slow" && secs < 40, `loading screen first, then the menu after ${secs.toFixed(1)} s with ${a.done} of ${a.total} required files (the manifest waits 4 s)`);
        }
        await ap.close();
        const real = await page.evaluate(() => ({ L: window.__sky.loading }));
        check("the game's own manifest loads", real.L.manifest && real.L.failed.length === 0, `assets/manifest.json version ${real.L.manifest && real.L.manifest.version}, ${real.L.manifest && real.L.manifest.n} files, none failed`);
    }

    // the service worker keeps assets/ files cache-first by version, and still fetches the manifest fresh
    {
        const ctx = await browser.newContext(), sp = await ctx.newPage();
        await sp.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        const why = await openGame(sp, `http://localhost:${srv.address().port}/index.html?noenv`);
        const on = !why && await sp.evaluate(() => Promise.race([new Promise(ok => setTimeout(() => ok(false), 30000)), (async () => {
            await navigator.serviceWorker.ready;
            if (!navigator.serviceWorker.controller) await new Promise(ok => navigator.serviceWorker.addEventListener("controllerchange", ok, { once: true }));
            return true;
        })()]));
        if (!on) check("the service worker caches assets by version", false, why || "the service worker never took control of the page");
        else {
            const keys = () => sp.evaluate(async () => (await (await caches.open("skyrunner-assets-v1")).keys()).map(r => new URL(r.url).pathname + new URL(r.url).search).filter(k => k.startsWith("/assets/__probe")));   // the probe's (the game caches its own models too)
            const get = u => sp.evaluate(async u => (await (await fetch(u)).arrayBuffer()).byteLength, u);
            const h0 = hits["/assets/__probe.bin"] || 0;
            await get("assets/__probe.bin?v=1"); await get("assets/__probe.bin?v=1");
            const once = (hits["/assets/__probe.bin"] || 0) - h0, k1 = await keys();
            await get("assets/__probe.bin?v=2");
            const twice = (hits["/assets/__probe.bin"] || 0) - h0, k2 = await keys();
            const m0 = hits["/assets/manifest.json"] || 0;
            await get("assets/manifest.json"); await get("assets/manifest.json");
            const man = (hits["/assets/manifest.json"] || 0) - m0;
            check("the service worker caches assets by version", once === 1 && twice === 2 && k1.join() === "/assets/__probe.bin?v=1" && k2.join() === "/assets/__probe.bin?v=2" && man === 2,
                `same version twice: ${once} download; a new version: downloaded, the old one dropped (cache holds ${k2.join(", ")}); the manifest is fetched fresh (${man} of 2)`);
        }
        await ctx.close();
    }
    }

    if (section("addons")) {
    // without WebGPU: a page that says so, before any of the game is loaded, and the way to take a saved game elsewhere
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

    // the four tiers, a part set by itself, and what Auto picks from the GPU's time
    const gt = await page.evaluate(async () => {
        const s = window.__sky, G = await import("/src/data/graphics.js"), T = await import("/src/render/tier.js"), { renderer } = await import("/src/render/graphics.js"), { sun } = await import("/src/render/sky.js"), V = await import("/src/data/scenery.js"), was = JSON.parse(JSON.stringify({ gfx: s.save.gfx, fx: s.save.fx }));
        const none = Object.fromEntries(Object.keys(s.save.fx).map(k => [k, null])), out = { set: {} };
        for (const t of G.TIERS) { s.save.gfx = t; s.save.fx = { ...none }; s.applyGfx(); const D = G.DRAW[t]; out.set[t] = T.tier() === t && renderer.getPixelRatio() === Math.min(devicePixelRatio, D.pixels) && sun.shadow.mapSize.x === D.shadow && T.tierOf(V.TIERS, "scenery").lod0 === (G.OVER[t].scenery || V.TIERS[G.BASE[t]]).lod0; }
        s.save.gfx = "low"; s.save.fx = { ...none, shadows: "ultra", trees: "high" }; s.applyGfx();
        out.parts = T.mainTier() === "low" && T.tier("trees") === "high" && T.tier("grass") === "low" && sun.shadow.mapSize.x === G.DRAW.ultra.shadow;
        const px = t => G.DRAW[t].pixels > 1.4 ? 1 : Math.min(1, G.DRAW[t].pixels); out.auto = [1, 7, 14, 60].map(ms => s.pickTier(ms, "high", 1, 60, px)); out.fps = s.pickTier(7, "high", 1, 144, px); out.slow = [8, 14.5, 18].map(cpu => s.pickTier(1, "high", 1, 60, px, cpu));
        const { busy } = await import("/src/render/gputime.js"), P = (a, b) => ({ begin: BigInt(a * 1e6), finish: BigInt(b * 1e6) });
        out.busy = [busy([P(10, 11), P(0, 2), P(1, 3), P(20, 21.5)]), busy([]), busy([{ begin: null, finish: null }, { lost: true, begin: 1n, finish: 9n }])];
        s.save.gfx = was.gfx; s.save.fx = was.fx; s.applyGfx(); return out;
    });
    check("the graphics tiers draw what they say, and a part can have its own", ["low", "medium", "high", "ultra"].every(t => gt.set[t] === true) && gt.parts, `${JSON.stringify(gt.set)}; Low with Ultra's shadows and High's trees: ${gt.parts}`);
    check("Auto picks the highest tier that fits the frame rate", gt.auto.join() === "ultra,ultra,medium,low" && gt.fps === "low" && gt.slow.join() === "ultra,medium,low",
        `High taking 1, 7, 14 and 60 ms → ${gt.auto.join(", ")}; 7 ms with 144 fps to hold → ${gt.fps}; a fast GPU with the game itself taking 8, 14.5 and 18 ms → ${gt.slow.join(", ")}`);
    check("the GPU's time leaves out its waits between passes", Math.abs(gt.busy[0] - 5.5) < 1e-6 && gt.busy[1] === 0 && gt.busy[2] === 0, `passes at 0–2, 1–3, 10–11 and 20–21.5 ms → ${gt.busy[0]} ms`);

    // the settings: a tier, a part, the beams; the touch controls hidden until the screen is touched
    const gs = await page.evaluate(() => {
        const s = window.__sky, $ = id => document.getElementById(id), was = JSON.parse(JSON.stringify({ gfx: s.save.gfx, fx: s.save.fx, fps: s.save.fps, beams: s.save.beams })), out = {}, tap = q => document.querySelector(q).click(), head = () => document.querySelector("#setCard h3").textContent;
        s.openSettings("pPause"); s.settingsTab("gfx"); for (const k in s.save.fx) s.save.fx[k] = null;
        tap("[data-tier=medium]"); out.tier = s.save.gfx === "medium" && s.tier() === "medium" && head() === "Quality"; tap("[data-fps='30']"); out.fps = s.save.fps === 30;
        tap("#sPart_trees"); out.custom = /custom, based on Medium/.test(head()); tap("#sFxReset"); out.follows = head() === "Quality"; tap("#sBeams"); out.beams = s.save.beams === false; out.webgl = /webgl|renderer/i.test($("setCard").textContent); tap("#sBack");
        document.body.classList.add("mouse"); out.hid = getComputedStyle($("ring")).opacity === "0" && getComputedStyle($("rud")).visibility === "hidden"; out.kept = getComputedStyle($("thr")).display !== "none"; document.body.classList.remove("mouse"); out.back = getComputedStyle($("rud")).visibility !== "hidden";
        Object.assign(s.save, was); s.applyGfx(); return out;
    });
    check("the Graphics settings set a tier, a part, a frame rate and the beams", gs.tier && gs.fps && gs.custom && gs.follows && gs.beams && !gs.webgl, JSON.stringify(gs));
    check("the touch controls hide while a mouse is used", gs.hid && gs.kept && gs.back, "the stick's ring and the yaw bar go, the throttle stays");
    }

    if (section("webgpu")) {
    // the whole game, islands and all, on a page of its own
    {
        const gerr = [], gp = await browser.newPage({ viewport: { width: 480, height: 270 } }), order = [];
        gp.on("request", r => { const m = /\/assets\/([^?]+)/.exec(r.url()); if (m) order.push("ask " + m[1]); }); gp.on("requestfinished", r => { const m = /\/assets\/([^?]+)/.exec(r.url()); if (m) order.push("got " + m[1]); });
        gp.on("pageerror", e => gerr.push(e.message));
        gp.on("console", m => { if (m.type() === "error" && !FONTS.test(m.location().url)) gerr.push(m.text()); });
        await gp.addInitScript(holdFrames);
        await gp.route(FONTS, r => r.abort());
        // (the aircraft first, however long a computer without a graphics card takes over it: the game's own limit is 15 s)
        await gp.addInitScript(() => { window.__skyFirstMs = 180000; });
        await gp.goto(`http://localhost:${srv.address().port}/index.html`, { waitUntil: "commit", timeout: 120000 }).catch(() => {});
        // a game that never starts is a failure to report, not a reason to stop the tests
        if (!await gp.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 240000, polling: 250 }).then(() => true, () => false))
            check("the game renders on WebGPU", false, `the game didn't start in 2 minutes (${via})${gerr.length ? "; errors: " + gerr.join(" | ") : ""}`);
        else {
            await gp.evaluate(drawWhenFree);
            const on = await gp.evaluate(async () => {
                const s = window.__sky; s.respawn(); s.setWeather("fair", 5); s.clock = 10;
                // (what isn't drawn yet waits for its shader, put together beside the game: until none is on its way)
                const { PIPES } = await import("/src/render/engine.js"); let quiet = 0;
                for (let i = 0; i < 9000 && quiet < 5; i++) { const drawn = window.__raf(performance.now() + i * 16); await new Promise(ok => setTimeout(ok, 20)); quiet = PIPES.pending ? 0 : quiet + drawn; }
                window.__raf(performance.now(), true);   // (the picture of it is looked at)
                return !!(await import("/src/render/graphics.js")).renderer.backend.isWebGPUBackend;
            });
            // (what the menu waits for: over an ordinary line it took 17 s among all the scenery)
            // (loading/first.webp is the loading screen's own picture, asked for by the page itself: not the scenery)
            { const other = order.findIndex(q => /^ask (?!manifest|aircraft\/runner|loading\/first)/.test(q)), got = order.indexOf("got aircraft/runner.glb"); check("the aircraft comes before the scenery, and the menu with it", got >= 0 && other > got, `${order.slice(0, Math.max(6, other + 1)).join(", ").slice(0, 400)}`); }
            // a blank or single-colour frame compresses to almost nothing; the runway scene does not
            const png = await gp.screenshot({ timeout: 120000 });
            check("the game renders on WebGPU", on === true && png.length > 60000 && gerr.length === 0, `${on ? "WebGPU" : "WebGL2"} backend (${via}), ${Math.round(png.length / 1000)} kB frame${gerr.length ? ", errors: " + gerr.join(" | ") : ""}`);
            // the drawing resolution is lowered and raised as the game does (render/quality.js): the effects' pictures are made anew, and what shows the
            // last of them must take the new one (render/still.js), or that frame is lost: "Destroyed texture used in a submit"
            const lost = await gp.evaluate(async () => {
                const { renderer } = await import("/src/render/graphics.js"), { STILL } = await import("/src/render/still.js"), d = renderer.backend.device, errs = [], on = e => errs.push(e.error.message.split("\n")[0]);
                const was = renderer.getPixelRatio(), before = STILL.anew; let now = performance.now(); d.addEventListener("uncapturederror", on);
                for (const pr of [was * 0.8, was]) { renderer.setPixelRatio(pr); for (let i = 0; i < 3; i++) window.__raf(now += 16, true); await d.queue.onSubmittedWorkDone(); }
                await new Promise(ok => setTimeout(ok, 100)); d.removeEventListener("uncapturederror", on);
                return { errs, anew: STILL.anew - before };
            });
            check("a new drawing resolution loses no frame", lost.errs.length === 0 && lost.anew > 0, lost.errs.length ? `${lost.errs.length} errors: ${lost.errs[0]}` : `${lost.anew} draws took the new picture`);
            // the deterministic maths in this browser too (installed Chrome when there is one)
            const gpuProbe = await gp.evaluate(async () => (await import("/tests/determinism-probe.js")).probe());
            check("the world's maths is the same in the WebGPU page", sameAs(gpuProbe, goldenObj), differ(J(gpuProbe), goldenObj) || `every number the same as the stored values (${via})`);
            // Veilcrown drawn, on the GPU: from Home Key one mesh, as the Stone Choir behind it is; over its lake the tiles, the relief and light maps, the
            // forest, the water, the rock and the animals, and all of it let go of again
            // __whole(frame): draws until every piece of the islands is in, for as long as the number left keeps falling (a computer
            // without a graphics card needs minutes), but not 90 s without a fall, nor more than 400 s in all. Returns how many
            // are left, and in words how long it took and which of the two limits ran out
            await gp.evaluate(() => { window.__whole = async frame => {
                const s = window.__sky, left = () => { const i = s.epic.info(); return i.queue + i.ready; }, t0 = performance.now(); let t = t0, fell = t0, was = left(), quiet = 0, most = was;
                while (quiet < 4 && t - fell < 90000 && t - t0 < 400000) { frame(); await new Promise(ok => setTimeout(ok, 15)); t = performance.now(); const n = left(); if (n < was) fell = t; was = n; most = Math.max(most, n); quiet = n ? 0 : quiet + 1; }
                return { queue: was, wait: `${((t - t0) / 1000).toFixed(0)} s, ${was} of at most ${most} pieces left${quiet >= 4 ? "" : t - fell >= 90000 ? ": 90 s went by without one coming in" : ": the 400 s ran out"}` };
            }; });
            const isle = await gp.evaluate(async () => {
                const s = window.__sky, E = s.epic.epicIsle("veilcrown"), V3 = s.st.pos.constructor, out = {}; let now = performance.now();
                const frame = () => window.__raf(now += 16);
                await s.sceneryReady(60000);
                s.respawn(); const w0 = await window.__whole(frame); out.home = s.epic.info(); const V = s.epic.EL.views.get("veilcrown"); out.farShown = [...s.epic.EL.views.values()].every(v => v.far && v.far.visible && !v.drawn.size); out.strips = s.land.filter(l => l.epic).length; out.trees0 = out.home.impostors;
                // (the strips of every island near enough from Home Key, by their places: src/data/epic.js BUILD)
                { const { BUILD } = await import("/src/data/epic.js"), { VIEW } = await import("/src/data/isleview.js"); out.near = [...s.epic.EL.views.values()].filter(v => Math.hypot(v.isle.X, v.isle.Z) - v.isle.D.R < ((VIEW[v.isle.key] || {}).near || BUILD.near)).reduce((n, v) => n + v.isle.places.length, 0); }
                s.state = "pinned"; s.freeCam = { pos: new V3(E.X - 300, 420, E.Z + 250), at: new V3(E.X + 1500, 400, E.Z - 500), fov: 62 };
                const w1 = await window.__whole(frame); out.in = s.epic.info(); out.wait = `from home ${w0.wait}; at the lake ${w1.wait}`; frame();
                out.water = V.waters.meshes.length + V.waters.falls.length; out.waters = E.D.lakes.length + E.D.rivers.length + E.D.falls.length; out.life = V.life.groups.length; out.trees = [...V.chunks.values()].filter(c => c.mesh).length; out.farHid = !V.far.visible; out.solids = V.solids.length;
                { const near = [...V.chunks.values()].filter(c => c.flora); out.share = { pictures: V.wu.density.value, near: near.length, off: near.filter(c => c.flora.density !== V.wu.density.value).length }; }
                s.freeCam = null; s.state = "fly";
                return out;
            });
            check("an island keeps as many trees as models as it does as pictures", isle.share.near > 0 && isle.share.off === 0, `${isle.share.pictures} of them as pictures; ${isle.share.off} of ${isle.share.near} pieces of forest near by keep another share`);
            // the lizards of a start island stand on its ground as it is drawn (flat triangles), not on the exact height between their corners
            const stand = await gp.evaluate(async () => {
                const THREE = await import("three"), { island, landH } = await import("/src/world/islands.js"), { drawnH } = await import("/src/world/vegetation.js"), is = island(0), me = is.mesh.children.find(o => o.isMesh), ray = new THREE.Raycaster(); me.updateWorldMatrix(true, false);
                const out = { n: 0, off: 0, exact: 0 };
                for (let i = 0; i < 60; i++) { const t = i * 2.4, r = is.R * Math.sqrt((i + 0.5) / 60) * 0.9, x = is.x + Math.cos(t) * r, z = is.z + Math.sin(t) * r; ray.set(new THREE.Vector3(x, 900, z), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObject(me, false)[0]; if (!hit) continue; out.n++; out.off = Math.max(out.off, Math.abs(hit.point.y - drawnH(is, x, z))); out.exact = Math.max(out.exact, Math.abs(hit.point.y - landH(is, x, z))); }
                return out;
            });
            check("a start island's lizards stand on its ground as it is drawn", stand.n > 50 && stand.off < 0.01, `${stand.n} places: at most ${(stand.off * 100).toFixed(1)} cm off the drawn ground (the exact height: ${stand.exact.toFixed(2)} m)`);
            // The Blank: nothing of the animals fetched from out at sea; over its lake the herds drawn, the full model close by
            const bl = await gp.evaluate(async () => {
                const s = window.__sky, E = s.epic.epicIsle("blank"), V3 = s.st.pos.constructor, out = {}; let now = performance.now(); const frame = () => window.__raf(now += 16), wait = ms => new Promise(ok => setTimeout(ok, ms));
                const far = () => performance.getEntriesByType("resource").filter(r => /assets\/creatures\//.test(r.name)).length, n0 = far();
                s.state = "pinned"; s.freeCam = { pos: new V3(E.X + 14000, 300, E.Z), at: new V3(E.X, 300, E.Z), fov: 62 }; for (let i = 0; i < 30; i++) { frame(); await wait(10); } out.far = far() - n0;
                s.freeCam.pos.set(E.X + 1500, 100, E.Z - 330); s.freeCam.at.set(E.X + 1300, 60, E.Z - 150); out.wait = (await window.__whole(frame)).wait;
                const V = s.epic.EL.views.get("blank"), L = V.creatures; for (let i = 0; i < 1200 && (L.state !== "on" || [...L.kinds.values()].some(k => !k.kit)); i++) { frame(); await wait(20); }
                for (let i = 0; i < 20; i++) frame(); out.state = L.state; out.kinds = L.kinds.size; { const want = new Set([...E.D.herds.flatMap(h => h.young ? [h.species, h.species + "_young"] : [h.species]), ...(E.D.perches || []).map(p => p.id)]); out.want = want.size; out.same = want.size === L.kinds.size && [...want].every(k => L.kinds.has(k)); } out.drawn = s.life.drawn; out.draws = s.life.draws;
                const a = L.W.agents.find(q => q.id === "sauropod"); s.freeCam.pos.set(E.X + a.x + 14, a.y + 5, E.Z + a.z + 14); for (let i = 0; i < 300 && !(L.kinds.get("sauropod").sets[0] || {}).n; i++) { s.freeCam.at.set(E.X + a.x, a.y + 5, E.Z + a.z); frame(); await wait(15); }
                out.whole = (L.kinds.get("sauropod").sets[0] || {}).n || 0; out.relics = !!V.finds.relics; s.freeCam = null; s.state = "fly";
                return out;
            });
            const woods = await gp.evaluate(() => {
                const E = __sky.epic.epicIsle("blank"), V = __sky.epic.EL.views.get("blank"), c = [...V.chunks.values()].filter(c => c.used === V.tick).sort((a, b) => a.d - b.d)[0], w = () => __sky.epic.wooded(E), out = { all: w() }, was = c.state;
                c.state = "asked"; out.waits = !w(); c.state = was; out.again = w(); return out;
            });
            check("the cover over an island waits for its trees", woods.all && woods.waits && woods.again, JSON.stringify(woods));
            check("The Blank's herds are fetched only when near, and drawn", bl.far === 0 && bl.state === "on" && bl.same && bl.drawn > 8 && bl.draws >= 1 && bl.draws < 24 && bl.whole >= 1 && bl.relics && gerr.length === 0, `${JSON.stringify(bl)}${gerr.length ? "; errors: " + gerr.join(" | ") : ""}`);
            // the Stone Choir: its arches (not the bridge's, which is drawn as a bridge), its scanned rock, its animals and hidden things
            // (the frames of The Blank still waiting to be drawn come first: without a graphics card they are a minute's
            // work, which would come off the time the Choir's pieces have to come in)
            await gp.evaluate(async () => { await (await import("/src/render/graphics.js")).renderer.backend.device.queue.onSubmittedWorkDone(); });
            const cho = await gp.evaluate(async () => {
                const s = window.__sky, E = s.epic.epicIsle("choir"), V3 = s.st.pos.constructor, out = {}; let now = performance.now(); const frame = () => window.__raf(now += 16), wait = ms => new Promise(ok => setTimeout(ok, ms));
                s.state = "pinned"; s.freeCam = { pos: new V3(E.X - 330, 58, E.Z - 285), at: new V3(E.X + 1014, 62, E.Z + 844), fov: 62 };
                Object.assign(out, await window.__whole(frame));
                const V = s.epic.EL.views.get("choir"); for (let i = 0; i < 600 && !(V.look && V.life.on && V.finds.camp); i++) { frame(); await wait(20); }
                out.look = !!V.look; let solids = 0; V.group.traverse(o => { if (o.isMesh && o.material === V.rock) solids++; }); out.solids = solids; out.life = V.life.groups.length; out.of = E.D.life.length; out.glow = !!V.finds.glow; out.relics = !!V.finds.relics; s.freeCam = null; s.state = "fly";
                return out;
            });
            check("The Stone Choir is drawn: the arches, the scanned stone, the animals, the hidden things", cho.look && cho.solids === 10 && cho.life === cho.of && cho.glow && cho.relics && cho.queue === 0 && gerr.length === 0, `${JSON.stringify(cho)}${gerr.length ? "; errors: " + gerr.join(" | ") : ""}`);
            const iv = isle.in.views.find(v => v.key === "veilcrown") || {};
            check("Veilcrown is drawn: a silhouette from home, the whole island close by", ["veilcrown", "choir"].every(k => isle.home.views.some(v => v.key === k)) && new Set(isle.home.views.map(v => v.key)).size === isle.home.views.length && isle.farShown && isle.trees0 === 0 && isle.strips === isle.near && isle.strips >= 6 && isle.farHid && iv.tiles > 12 && iv.relief >= 512 && iv.lit && isle.solids === 4 && isle.water === isle.waters && isle.life > 12 && isle.trees > 14 && isle.in.impostors > 5000 && isle.in.queue === 0 && gerr.length === 0,
                `from Home Key ${isle.home.views.map(v => v.key).join(" and ")}, one mesh each${isle.farShown ? "" : " (NOT all far meshes alone)"}, ${isle.strips} strips up of ${isle.near}; at the lake ${iv.tiles} tiles, a ${iv.relief}² relief map, ${isle.in.impostors} trees in ${isle.trees} chunks, ${isle.water} waters, ${isle.solids} solids, ${isle.life} kinds of animal groups; ${isle.in.queue} jobs left (${isle.wait})${gerr.length ? "; errors: " + gerr.join(" | ") : ""}`);
            const addGPU = await gp.evaluate(addonCheck);
            check("the add-ons load and the post effects render on WebGPU", addGPU.webgpu && addGPU.bad.length === 0 && Object.values(addGPU.post).every(v => v === "ok") && Object.values(addGPU.chain).every(v => v === "ok") && gerr.length === 0,
                `${addGPU.n - addGPU.bad.length} of ${addGPU.n} modules; ${Object.entries(addGPU.post).map(([k, v]) => `${k} ${v}`).join(", ")}; the game's chain: ${Object.entries(addGPU.chain).map(([k, v]) => `${k} ${v}`).join(", ")}${addGPU.bad.length ? "; " + addGPU.bad.join(" | ") : ""}${gerr.length ? "; errors: " + gerr.join(" | ") : ""}`);
        }
        await gp.close();
    }
    }

    if (section("sights")) {
    // the places to come upon and the shores' small life: tests/sights.test.js
    await sightsTest(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame);
    }

    if (section("solids")) {
    // the trees and the great animals are solid: tests/solids.test.js
    await solidsTest(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame);
    }
    if (section("wildlife")) {
    // Veilcrown's herds and flocks, in Node: tests/wildlife.test.js
    await wildlifeTest(check);
    }
    if (section("icelife")) {
    // Winterhark's penguins and orcas, in Node: tests/icelife.test.js
    await iceLifeTest(check);
    }

    if (section("challenges")) {
    // the challenges and the scoreboard: tests/challenges.test.js
    await challengesTest(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame);
    }

    if (section("records")) {
    // the records that count by themselves: tests/records.test.js
    await recordsTest(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame);
    }

    if (section("loading")) {
    // the loading screen and the cover before a flight: tests/loading.test.js
    await loadingTest(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame, via === "installed Chrome");
    }

    if (section("free")) {
    // free flying (src/mode.js), on pages of its own: tests/free.test.js
    await freeTest(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame);
    }

    if (!PART || PART.k === PART.n) await require("./shallows.test.js").shallowsTest(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame);   // wheels in shallow water
    const unmet = PARTS.flat().filter(n => !met.includes(n));
    if (unmet.length) throw new Error(`sections in tests/parts.js that are not here: ${unmet.join(", ")}`);
    // every part must be free of page errors; the check by that name is the last part's, so that it is counted once
    if (!PART || PART.k === PART.n) check("no page errors", errors.length === 0, errors.join(" | ") || "none");
    else if (errors.length) { results.push(false); console.log(`FAIL  page errors in this part: ${errors.join(" | ")}`); }
    await browser.close();
    srv.closeAllConnections(); srv.close();
    const failed = results.filter(r => !r).length;
    console.log(failed ? `${failed} of ${results.length} failed` : `all ${results.length} passed`);
    // written last: a part that stopped half-way leaves no file, and tests/parts.js then fails for it
    const result = { part: PART ? PART.k : 0, of: PART ? PART.n : 0, seconds: Math.round((Date.now() - started) / 1000), pageErrors: errors, checks: named };
    if (PART && PART.out) fs.writeFileSync(PART.out, JSON.stringify(result, null, 1));
    earlier.done(result, !failed && !errors.length);
    process.exit(failed ? 1 : 0);
})();

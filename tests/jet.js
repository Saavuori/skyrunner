// The jet's flight tests (the Jet Runner, src/data/aircraft.js `jet`, src/flight/jet.js): run in the game's page by
// tests/flight.test.js. fly() is evaluated in the page and returns numbers; judge() checks them.
function fly() {
    const s = window.__sky, st = s.st, KT = 1.944, V3 = st.pos.constructor, out = {}, keep = JSON.stringify([s.save.plane, s.save.up, s.save.assist, s.save.profile]);
    const why = () => document.getElementById("crashWhy").textContent, cl = v => Math.max(-1, Math.min(1, v));
    function setup(profile = "arcade") {
        s.save.plane = "jet"; for (const k in s.save.up) s.save.up[k] = 0; s.save.assist = profile === "arcade"; s.save.profile = profile; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0); st.t = 0;   // (the air's small bumps follow st.t: from 0 they are the same in every run)
        st.cargo = 0; for (const k in s.keys) delete s.keys[k]; s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0; st.trim = 0;
    }
    // open sea with nothing standing in it, for heights that mean something
    const at = (() => { const is = s.island(0); for (let r = 2500; r < 9000; r += 250) for (let a = 0; a < 6.3; a += 0.4) { const x = is.x + Math.sin(a) * r, z = is.z + Math.cos(a) * r; let ok = true; for (let d = -1500; d <= 1500 && ok; d += 250) for (let e = -1500; e <= 1500 && ok; e += 250) if (s.groundAt(x + d, z + e) > -5) ok = false; if (ok) return { x, z }; } throw new Error("no open sea"); })();
    const RIDE = s.SP.jet ? s.SP.jet.ride : 1.2;
    function put(h, kt, thr = 0, vs = 0) { const v = kt / KT; st.pos.set(at.x, h + RIDE, at.z); st.q.set(0, 0, 0, 1); st.vel.set(0, vs, -v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = thr; st.ias = st.was = v; st.law = 1; st.warn = false; st.appr = 0; st.fall = 0; st.sinks = -vs; st.impact = 0; st.fuel = s.SP.cap; }
    const ax = (x, y, z) => new V3(x, y, z).applyQuaternion(st.q), pitch = () => Math.asin(cl(ax(0, 0, -1).y)), roll = () => Math.atan2(-ax(1, 0, 0).y, ax(0, 1, 0).y);
    const level = () => { s.stick.x = cl(-2 * roll()); }, height = () => st.pos.y - RIDE;
    // an approach that goes wrong, over the home runway: engine idling, flaps 30. The glide is first settled high up until it
    // really sinks at vs at kt knots (a hand that swings the sink about tests the hand), then the jet is put `from` m over
    // the runway. The throttle is opened 1.5 s after the warning, with the stick let go or hard back. How low does it get?
    function save(profile, how, kt, vs, from) {
        const rw = () => s.islandOf(s.save.at).rw; let v0 = kt - 1, was = 0, ay = 0;
        const glide = () => { ay += ((st.vel.y - was) * 60 - ay) * 0.13; was = st.vel.y; level(); s.stick.y = cl((vs - st.vel.y) * 0.1 - ay * 0.09); };
        for (let n = 0; n < 9; n++) {
            setup(profile); const q = rw(), y0 = st.pos.y, x0 = q.x - q.dx * (q.len / 2 - 30), z0 = q.z - q.dz * (q.len / 2 - 30), yaw = Math.atan2(-q.dx, -q.dz), v = v0 / KT;
            st.pos.set(x0, y0 + 600, z0); st.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); st.vel.set(q.dx * v, vs, q.dz * v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.law = 1; st.ias = st.was = v; st.fall = 0; st.sinks = -vs; st.flaps = st.flapPos = 2; st.thr = 0; st.rpm = s.SP.jet.appr.rpm; st.appr = 1; was = vs; ay = 0;
            for (let i = 0; i < 480 || i < 900 && Math.abs(st.vel.y - vs) > 0.1; i++) { glide(); s.tick(1 / 60); }   // (not in the middle of a bump)
            const e = kt - st.ias * KT; if (Math.abs(e) > 0.5 && n < 8) { v0 += e; continue; }
            const r = { from, kt: st.ias * KT, vs: st.vel.y, profile, how, lo: from }; st.pos.set(x0, y0 + from, z0); st.warn = false; let tw = null;
            for (let i = 0; i < 60 * 40; i++) {
                const go = tw !== null && i / 60 >= tw + 1.5, vy = -st.vel.y; if (go) { if (r.at === undefined) r.at = vy; st.thr = 1; level(); s.stick.y = how === "back" ? 1 : 0; } else glide();
                s.tick(1 / 60); const h = st.pos.y - y0; r.lo = Math.min(r.lo, h); if (tw === null && st.warn) { tw = i / 60; r.warnH = h; }
                if (s.state !== "fly") { r.crashed = why(); r.hit = vy; return r; } if (st.wheels) { r.hit = vy; return r; } if (go && st.vel.y > 0.5) { r.saved = true; return r; }
            }
            return r;
        }
    }
    out.save = []; for (const profile of ["arcade", "pilot"]) for (const how of ["off", "back"]) for (const [k, v, h] of [[65, -5, 45], [60, -5, 45], [65, -3, 45], [60, -3, 45], [65, -5, 15], [60, -5, 15], [60, -3, 15]]) out.save.push(save(profile, how, k, v, h));
    // a proper approach, 65 kt and 2.5 m/s down on some engine, and level flight at 65 kt with the engine holding it: no warning
    out.quiet = [-2.5, 0].map(vs => { setup("arcade"); st.flaps = st.flapPos = 2; put(110, 65, 0.35, vs); let n = 0; for (let i = 0; i < 60 * 30 && s.state === "fly" && height() > 12; i++) { level(); s.stick.y = cl((vs - st.vel.y) * 0.15 - st.w.x); st.thr = Math.max(0, cl((vs ? 0.1 : 0.27) + (65 / KT - st.ias) * 0.04)); s.tick(1 / 60); if (st.warn) n++; } return { n, kt: st.ias * KT, h: height() }; });
    // flat out, and the climb (the height it gains, with the speed gained counted as height)
    setup("pilot"); put(300, 250, 1); for (let i = 0; i < 60 * 70; i++) { level(); s.stick.y = cl(-st.vel.y * 0.05 + (300 - height()) * 0.002); s.tick(1 / 60); } out.top = { kt: st.ias * KT, h: height(), state: s.state };
    setup("pilot"); put(200, 178, 1); { const E = () => height() + st.vel.lengthSq() / 2 / 9.81; let e = 0; for (let i = 0; i < 60 * 20; i++) { level(); s.stick.y = cl((25.5 - st.vel.y) * 0.05 - st.w.x); s.tick(1 / 60); if (i === 299) e = E(); } out.climb = { fpm: (E() - e) / 15 * 196.85, kt: st.ias * KT }; }
    // the stick hard back at speed: held to its limit in g, and nothing lets go
    out.pull = [180, 280].map(kt => { setup("pilot"); put(600, kt, 1); let n = 0; const u = new V3(); for (let i = 0; i < 90; i++) { const v0 = st.vel.clone(); s.stick.y = 1; s.stick.x = cl(-2 * roll()); s.tick(1 / 60); u.copy(st.vel).sub(v0).multiplyScalar(60 / 9.81); u.y += 1; n = Math.max(n, u.dot(ax(0, 1, 0))); } return { g: n, bank: Math.abs(roll()) }; });
    // power off and the stick held hard back: it mushes, wings level
    out.stall = [0, 2].map(fl => { setup("pilot"); st.flaps = st.flapPos = fl; put(900, 110); let min = 999, r = 0; for (let i = 0; i < 60 * 40; i++) { s.stick.y = Math.min(1, i / 300); s.stick.x = 0; s.tick(1 / 60); if (i > 900) { min = Math.min(min, st.ias * KT); r = Math.max(r, Math.abs(roll())); } } return { min, roll: r, sink: -st.vel.y, state: s.state }; });
    // from idle the turbine takes its time
    setup("pilot"); put(500, 150); { let t = 0; st.thr = 1; while (st.rpm < 0.9 && t < 20) { s.tick(1 / 60); t += 1 / 60; } out.spool = t; }
    // with the flaps at landing it idles faster in the air, and drops to ground idle on the wheels
    setup("pilot"); put(500, 65); st.flaps = st.flapPos = 2; for (let i = 0; i < 180; i++) s.tick(1 / 60); out.appr = st.rpm; { let t = 0; st.thr = 1; while (st.rpm < 0.9 && t < 20) { s.tick(1 / 60); t += 1 / 60; } out.spoolA = t; }
    setup("pilot"); st.flaps = st.flapPos = 2; for (let i = 0; i < 180; i++) s.tick(1 / 60); out.ground = { rpm: st.rpm };
    // air brakes
    setup("pilot"); put(600, 270); s.keys.Space = 1; { let t = 0; while (st.ias * KT > 150 && t < 60) { level(); s.stick.y = cl(-st.vel.y * 0.1); s.tick(1 / 60); t += 1 / 60; } out.brakes = t; } delete s.keys.Space;
    // the same flight at 30, 60 and 144 frames a second, every change on a whole physics step
    out.fps = [30, 60, 144].map(fps => { setup("pilot"); st.t = 0; put(500, 160, 0.4); for (let i = 0; i < 12 * fps; i++) { const t = i / fps; st.thr = t < 5 ? 1 : 0.2; s.stick.y = t < 3 ? 0.3 : t < 6 ? -0.1 : 0.6; s.stick.x = t >= 2 && t < 4 ? 0.5 : 0; s.keys.Space = t >= 8 ? 1 : 0; s.tick(1 / fps); } delete s.keys.Space; return [st.pos.x - at.x, st.pos.y, st.pos.z - at.z, st.q.x, st.q.y, st.q.z, st.q.w, st.vel.x, st.vel.y, st.vel.z, st.rpm, st.law]; });
    // off the home strip and the wheels away, which are only drawn: slow again they are out
    { setup("arcade"); const S = out.strip = {}, rw = s.islandOf(s.save.at).rw, p0 = st.pos.clone(); st.flaps = 1; const steer = () => { const f = ax(0, 0, -1), se = f.x * rw.dx + f.z * rw.dz >= 0 ? 1 : -1, rx = -rw.dz * se, rz = rw.dx * se; s.stick.x = cl(-0.08 * ((st.pos.x - rw.x) * rx + (st.pos.z - rw.z) * rz) - 0.35 * (st.vel.x * rx + st.vel.z * rz)); };
        for (let i = 0; i < 60 * 60; i++) { st.thr = 1; if (st.wheels) steer(); else level(); s.stick.y = st.ias * KT > 62 ? cl((0.17 - pitch()) * 6) : 0; s.tick(1 / 60); if (s.state !== "fly") { S.crashed = why(); break; } if (!st.wheels && !S.m && st.pos.y - s.groundAt(p0.x, p0.z) > 3) S.m = Math.hypot(st.pos.x - p0.x, st.pos.z - p0.z); if (S.m && st.flaps && st.ias * KT > 100) st.flaps = 0; if (st.ias * KT > 160) break; }
        for (let i = 0; i < 180 && s.state === "fly"; i++) { level(); s.stick.y = 0; s.tick(1 / 60); } S.up = st.gear; S.kt = st.ias * KT; st.thr = 0; s.keys.Space = 1; for (let i = 0; i < 60 * 40 && s.state === "fly" && st.ias * KT > 100; i++) { level(); s.stick.y = cl(-st.vel.y * 0.1); s.tick(1 / 60); } for (let i = 0; i < 150 && s.state === "fly"; i++) { level(); s.tick(1 / 60); } S.down = st.gear; delete s.keys.Space; }
    { const [p, u, as, pr] = JSON.parse(keep); s.save.plane = p; for (const k in s.save.up) delete s.save.up[k]; Object.assign(s.save.up, u); s.save.assist = as; s.save.profile = pr; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setWind(0, 0); }
    return out;
}
function judge(o, check) {
    const f = (v, n = 1) => v == null || Number.isNaN(+v) ? "?" : (+v).toFixed(n), name = r => `${r.profile} stick ${r.how} ${f(r.kt, 0)} kt ${f(r.vs)} m/s: ` + (r.warnH === undefined ? "no warning" : `warned ${f(r.warnH, 0)} m, `) + (r.saved ? `lowest ${f(r.lo)} m` : `${r.crashed ? "crashed" : "touched down"} at ${f(r.hit)} m/s`);
    const high = o.save.filter(r => r.from === 45), low = o.save.filter(r => r.from === 15), real = o.save.every(r => Math.abs(r.vs - Math.round(r.vs)) < 0.2 && Math.abs(r.kt - 5 * Math.round(r.kt / 5)) < 2.5);
    // (6.6 m and more in still air; calm weather's bumps, a different few in every run, take up to 4 m of it)
    check("the jet's low and slow warning: full power 1.5 s later saves it from 45 m, whatever the stick does", real && high.length === 16 && high.every(r => r.saved && r.lo > 2), (real ? "" : "a start was not as asked: " + o.save.map(r => `${f(r.kt)} kt ${f(r.vs, 2)}`).join(", ")) + high.filter(r => !r.saved || r.lo <= 2).map(name).join("; ") || `least height left ${f(Math.min(...high.map(r => r.lo)))} m`);
    check("from 15 m sinking 5 m/s it is saved, or at worst lands hard on its wheels", low.length === 12 && low.every(r => r.warnH !== undefined && !r.crashed && (r.saved || r.hit < 5)), low.map(name).join("; "));
    check("a proper approach is not warned about", o.quiet.every(q => q.n === 0 && Math.abs(q.kt - 65) < 6), o.quiet.map(q => `${q.n} frames warned, ${f(q.kt, 0)} kt`).join("; "));
    check("the jet is fast and climbs", o.top.state === "fly" && o.top.kt > 270 && o.top.kt < 300 && o.climb.fpm > 4500 && o.climb.fpm < 6500, `${f(o.top.kt, 0)} kt flat out, ${f(o.climb.fpm, 0)} ft/min at ${f(o.climb.kt, 0)} kt`);
    check("the stick hard back is held to four g", o.pull.every(p => p.g > 3 && p.g < 4.4 && p.bank < 0.1), o.pull.map(p => `${f(p.g, 2)} g`).join(", "));
    check("the jet's stall is a level mush", o.stall.every(q => q.state === "fly" && q.roll < 0.1 && q.sink < 14) && o.stall[1].min < o.stall[0].min, o.stall.map((q, i) => `${i ? "flaps 30" : "clean"} ${f(q.min, 0)} kt, sinking ${f(q.sink)} m/s, wings within ${f(q.roll * 57.3)}°`).join("; "));
    check("the turbine takes seconds from idle, half that from its approach idle; the air brakes slow it", o.spool > 2.5 && o.spool < 8 && o.spoolA < 0.65 * o.spool && o.ground.rpm < 0.01 && o.brakes > 4 && o.brakes < 14, `idle to 90% in ${f(o.spool)} s, from approach idle (${f(o.appr * 100, 0)}%) in ${f(o.spoolA)} s, on the wheels it idles at ${f(o.ground.rpm * 100, 0)}%; 270 to 150 kt in ${f(o.brakes)} s`);
    const w = Math.max(...o.fps[0].map((v, i) => Math.max(Math.abs(v - o.fps[1][i]), Math.abs(v - o.fps[2][i]))));
    check("the jet flies the same at 30, 60 and 144 fps", w < 1e-6, `largest difference ${w.toExponential(1)} after 12 s`);
    check("the jet leaves its strip and folds its wheels, and has them out again when slow", !o.strip.crashed && o.strip.m > 100 && o.strip.m < 420 && o.strip.up === 0 && o.strip.down === 1, o.strip.crashed || `3 m high after ${f(o.strip.m, 0)} m; wheels ${o.strip.up} at ${f(o.strip.kt, 0)} kt, ${o.strip.down} when slow`);
}
// one aircraft's checks alone, in the game's page: node tests/jet.js [--gpu] (the whole suite runs them too)
const alone = async (id, fly, judge) => {
    const http = require("http"), fs = require("fs"), path = require("path"), { chromium } = require("playwright"), ROOT = path.join(__dirname, "..");
    const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm", ".glb": "model/gltf-binary" };
    const srv = http.createServer((q, r) => { const p = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(r); });
    await new Promise(ok => srv.listen(0, ok));
    const gpu = process.argv.includes("--gpu"), b = await chromium.launch(gpu ? { channel: "chrome", headless: true, args: ["--mute-audio"] } : { args: ["--mute-audio", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
    const p = await b.newPage({ viewport: { width: 800, height: 600 } }), errors = []; let bad = 0; p.on("pageerror", e => errors.push(e.message));
    await p.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; }); await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    try {
        await p.goto(`http://localhost:${srv.address().port}/index.html?noenv`, { waitUntil: "commit", timeout: 120000 }); await p.waitForFunction(() => window.__sky && window.__raf, null, { timeout: 240000, polling: 250 }); await p.evaluate(() => window.__sky.ready);
        const check = (n, ok, d) => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${n}: ${d}`); };
        const wrong = await p.evaluate(async () => (await import("/src/data/validate.js")).validateContent()); check("the content passes its checks", wrong.length === 0, wrong.join("; ") || "all of it");
        // (each frame drawn once with the jet in it, outside and from the seat: the panel, the wheels and the sound run)
        const drawn = await p.evaluate(async id => { const s = window.__sky, t0 = performance.now(); let n = 0; const run = k => { for (let i = 0; i < k; i++) window.__raf(t0 + ++n * 1000 / 60); }; const keep = s.save.plane; await s.wantModels(id); s.save.plane = id; s.spec(); s.dress(); s.respawn(); run(3); const o = { rig: !!s.AIR.rig, missing: s.AIR.rig ? s.AIR.rig.missing : null, shown: s.modelRoot().visible }; s.setCam("cockpit", true); run(3); o.eye = s.state; s.setCam("chase", true); run(1); s.save.plane = keep; s.spec(); s.dress(); return o; }, id);
        check("the " + id + " is drawn, outside and from the seat", drawn.shown && drawn.eye === "fly" && !(drawn.missing || []).length, JSON.stringify(drawn));
        await p.evaluate(() => { const s = window.__sky; s.auto.on = false; s.autoReset(); });   // (flown by hand, flaps and brakes included)
        judge(await p.evaluate(fly), check); check("no page errors", errors.length === 0, errors.join(" | ") || "none");
    } catch (e) { bad++; console.log("FAIL", e.message, errors.join(" | ")); }
    console.log(bad ? `${bad} failed` : "all passed"); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
};
module.exports = { fly, judge, alone };
if (require.main === module) alone("jet", fly, judge);

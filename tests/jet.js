// The jet's flight tests (the Jet Runner, src/data/aircraft.js `jet`, src/flight/jet.js): run in the game's page by
// tests/flight.test.js. fly() is evaluated in the page and returns numbers; judge() checks them.
function fly() {
    const s = window.__sky, st = s.st, KT = 1.944, V3 = st.pos.constructor, out = {}, keep = JSON.stringify([s.save.plane, s.save.up, s.save.assist, s.save.profile]);
    const why = () => document.getElementById("crashWhy").textContent, cl = v => Math.max(-1, Math.min(1, v));
    function setup(profile = "arcade") {
        s.save.plane = "jet"; for (const k in s.save.up) s.save.up[k] = 0; s.save.assist = profile === "arcade"; s.save.profile = profile; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0);
        st.cargo = 0; for (const k in s.keys) delete s.keys[k]; s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0; st.trim = 0;
    }
    // open sea with nothing standing in it, for heights that mean something
    const at = (() => { const is = s.island(0); for (let r = 2500; r < 9000; r += 250) for (let a = 0; a < 6.3; a += 0.4) { const x = is.x + Math.sin(a) * r, z = is.z + Math.cos(a) * r; let ok = true; for (let d = -1500; d <= 1500 && ok; d += 250) for (let e = -1500; e <= 1500 && ok; e += 250) if (s.groundAt(x + d, z + e) > -5) ok = false; if (ok) return { x, z }; } throw new Error("no open sea"); })();
    const RIDE = s.SP.jet ? s.SP.jet.ride : 1.2;
    function put(h, kt, thr = 0, vs = 0) { const v = kt / KT; st.pos.set(at.x, h + RIDE, at.z); st.q.set(0, 0, 0, 1); st.vel.set(0, vs, -v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = thr; st.ias = st.was = v; st.law = 1; st.warn = false; st.fall = 0; st.sinks = -vs; st.impact = 0; st.fuel = s.SP.cap; }
    const ax = (x, y, z) => new V3(x, y, z).applyQuaternion(st.q), pitch = () => Math.asin(cl(ax(0, 0, -1).y)), roll = () => Math.atan2(-ax(1, 0, 0).y, ax(0, 1, 0).y);
    const level = () => { s.stick.x = cl(-2 * roll()); }, height = () => st.pos.y - RIDE;
    // the game's own approach that goes wrong: engine idling, flaps 30, held to a sink of vs; the throttle is opened `react`
    // seconds after the warning, with the stick let go or hard back. How low does it get?
    function save(profile, how, kt, vs, from, react = 1.5) {
        setup(profile); st.flaps = st.flapPos = 2; put(from, kt, 0, vs); let tw = null, r = { from, kt, vs, profile, how, lo: from };
        for (let i = 0; i < 60 * 40; i++) {
            const t = i / 60, go = tw !== null && t >= tw + react; level(); st.thr = go ? 1 : 0; s.stick.y = go ? (how === "back" ? 1 : 0) : cl((vs - st.vel.y) * 0.25);
            s.tick(1 / 60); if (s.state !== "fly") { r.hit = true; r.lo = 0; break; }
            if (tw === null && st.warn) { tw = t; r.warnH = height(); r.warnKt = st.ias * KT; } r.lo = Math.min(r.lo, height()); if (height() <= 0) { r.hit = true; break; } if (go && st.vel.y > 0.5) { r.saved = true; break; }
        }
        return r;
    }
    out.save = []; for (const profile of ["arcade", "pilot"]) for (const how of ["off", "back"]) { for (const [k, v] of [[65, -5], [60, -5], [60, -2], [62, -7]]) out.save.push(save(profile, how, k, v, 45)); out.save.push(save(profile, how, 60, -2, 15)); out.save.push(save(profile, how, 60, -5, 15)); }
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
    // air brakes
    setup("pilot"); put(600, 270); st.spoil = 1; { let t = 0; while (st.ias * KT > 150 && t < 60) { level(); s.stick.y = cl(-st.vel.y * 0.1); s.tick(1 / 60); t += 1 / 60; } out.brakes = t; } st.spoil = 0;
    // the same flight at 30, 60 and 144 frames a second, every change on a whole physics step
    out.fps = [30, 60, 144].map(fps => { setup("arcade"); put(500, 160, 0.4); for (let i = 0; i < 12 * fps; i++) { const t = i / fps; st.thr = t < 5 ? 1 : 0.2; s.stick.y = t < 3 ? 0.3 : t < 6 ? -0.1 : 0.6; s.stick.x = t >= 2 && t < 4 ? 0.5 : 0; st.spoil = t >= 8 ? 1 : 0; s.tick(1 / fps); } st.spoil = 0; return [st.pos.x - at.x, st.pos.y, st.pos.z - at.z, st.q.x, st.q.y, st.q.z, st.q.w, st.vel.x, st.vel.y, st.vel.z, st.rpm, st.law]; });
    // off the home strip and the wheels away, which are only drawn: slow again they are out
    { setup("arcade"); const S = out.strip = {}, rw = s.islandOf(s.save.at).rw, p0 = st.pos.clone(); st.flaps = 1; const steer = () => { const f = ax(0, 0, -1), se = f.x * rw.dx + f.z * rw.dz >= 0 ? 1 : -1, rx = -rw.dz * se, rz = rw.dx * se; s.stick.x = cl(-0.08 * ((st.pos.x - rw.x) * rx + (st.pos.z - rw.z) * rz) - 0.35 * (st.vel.x * rx + st.vel.z * rz)); };
        for (let i = 0; i < 60 * 60; i++) { st.thr = 1; if (st.wheels) steer(); else level(); s.stick.y = st.ias * KT > 62 ? cl((0.17 - pitch()) * 6) : 0; s.tick(1 / 60); if (s.state !== "fly") { S.crashed = why(); break; } if (!st.wheels && !S.m && st.pos.y - s.groundAt(p0.x, p0.z) > 3) S.m = Math.hypot(st.pos.x - p0.x, st.pos.z - p0.z); if (S.m && st.flaps && st.ias * KT > 100) st.flaps = 0; if (st.ias * KT > 160) break; }
        for (let i = 0; i < 180 && s.state === "fly"; i++) { level(); s.stick.y = 0; s.tick(1 / 60); } S.up = st.gear; S.kt = st.ias * KT; st.thr = 0; st.spoil = 1; for (let i = 0; i < 60 * 40 && s.state === "fly" && st.ias * KT > 100; i++) { level(); s.stick.y = cl(-st.vel.y * 0.1); s.tick(1 / 60); } for (let i = 0; i < 150 && s.state === "fly"; i++) { level(); s.tick(1 / 60); } S.down = st.gear; st.spoil = 0; }
    { const [p, u, as, pr] = JSON.parse(keep); s.save.plane = p; for (const k in s.save.up) delete s.save.up[k]; Object.assign(s.save.up, u); s.save.assist = as; s.save.profile = pr; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setWind(0, 0); }
    return out;
}
function judge(o, check) {
    const f = (v, n = 1) => v == null || Number.isNaN(+v) ? "?" : (+v).toFixed(n), name = r => `${r.profile} stick ${r.how} ${r.kt} kt ${r.vs} m/s: ` + (r.warnH === undefined ? "no warning" : `warned ${f(r.warnH, 0)} m, `) + (r.hit ? "hit" : `lowest ${f(r.lo)} m`);
    const high = o.save.filter(r => r.from === 45), low = o.save.filter(r => r.from === 15 && r.vs === -2), hard = o.save.filter(r => r.from === 15 && r.vs === -5);
    check("the jet's low and slow warning: full power 1.5 s later saves it from 45 m, whatever the stick does", high.length === 16 && high.every(r => r.saved && r.lo > 5), high.filter(r => !r.saved || r.lo <= 5).map(name).join("; ") || `least height left ${f(Math.min(...high.map(r => r.lo)))} m`);
    check("from 15 m it saves a gentle sink", low.length === 4 && low.every(r => r.saved), low.map(name).join("; "));
    // 15 m at 5 m/s down is 3 s from the ground and the turbine needs more: too late in every style. The figures are kept
    // in the log so that nobody takes the warning for more than it is
    check("from 15 m sinking 5 m/s it is warned", hard.length === 4 && hard.every(r => r.warnH !== undefined), "cannot be saved so late: " + hard.map(name).join("; "));
    check("a proper approach is not warned about", o.quiet.every(q => q.n === 0 && Math.abs(q.kt - 65) < 6), o.quiet.map(q => `${q.n} frames warned, ${f(q.kt, 0)} kt`).join("; "));
    check("the jet is fast and climbs", o.top.state === "fly" && o.top.kt > 270 && o.top.kt < 300 && o.climb.fpm > 4500 && o.climb.fpm < 6500, `${f(o.top.kt, 0)} kt flat out, ${f(o.climb.fpm, 0)} ft/min at ${f(o.climb.kt, 0)} kt`);
    check("the stick hard back is held to four g", o.pull.every(p => p.g > 3 && p.g < 4.4 && p.bank < 0.1), o.pull.map(p => `${f(p.g, 2)} g`).join(", "));
    check("the jet's stall is a level mush", o.stall.every(q => q.state === "fly" && q.roll < 0.1 && q.sink < 14) && o.stall[1].min < o.stall[0].min, o.stall.map((q, i) => `${i ? "flaps 30" : "clean"} ${f(q.min, 0)} kt, sinking ${f(q.sink)} m/s, wings within ${f(q.roll * 57.3)}°`).join("; "));
    check("the turbine takes seconds from idle, the air brakes slow it", o.spool > 2.5 && o.spool < 8 && o.brakes > 4 && o.brakes < 14, `idle to 90% in ${f(o.spool)} s; 270 to 150 kt in ${f(o.brakes)} s`);
    const w = Math.max(...o.fps[0].map((v, i) => Math.max(Math.abs(v - o.fps[1][i]), Math.abs(v - o.fps[2][i]))));
    check("the jet flies the same at 30, 60 and 144 fps", w < 1e-6, `largest difference ${w.toExponential(1)} after 12 s`);
    check("the jet leaves its strip and folds its wheels, and has them out again when slow", !o.strip.crashed && o.strip.m > 100 && o.strip.m < 420 && o.strip.up === 0 && o.strip.down === 1, o.strip.crashed || `3 m high after ${f(o.strip.m, 0)} m; wheels ${o.strip.up} at ${f(o.strip.kt, 0)} kt, ${o.strip.down} when slow`);
}
module.exports = { fly, judge };
if (require.main === module) console.log("run by tests/flight.test.js");

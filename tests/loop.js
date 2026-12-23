// The Loop Runner's flight tests (src/data/aircraft.js `loop`): what a player would notice of it. Run in the game's page
// by tests/flight.test.js, like tests/jet.js: fly() is evaluated in the page and returns numbers; judge() checks them.
function fly() {
    const s = window.__sky, st = s.st, KT = 1.944, V3 = st.pos.constructor, out = {}, keep = JSON.stringify([s.save.plane, s.save.up, s.save.assist, s.save.profile]);
    const why = () => document.getElementById("crashWhy").textContent, cl = v => Math.max(-1, Math.min(1, v));
    function setup(profile = "pilot") {
        s.save.plane = "loop"; for (const k in s.save.up) s.save.up[k] = 0; s.save.assist = profile === "arcade"; s.save.profile = profile; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0);
        st.cargo = 0; for (const k in s.keys) delete s.keys[k]; s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0; st.trim = 0;
    }
    const is = s.island(0);
    function put(h, kt, thr = 0) { const v = kt / KT; st.pos.set(is.x + 6000, h, is.z); st.q.set(0, 0, 0, 1); st.vel.set(0, 0, -v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = thr; st.ias = st.was = v; st.impact = 0; st.fuel = s.SP.cap; }
    const ax = (x, y, z) => new V3(x, y, z).applyQuaternion(st.q), pitch = () => Math.asin(cl(ax(0, 0, -1).y)), roll = () => Math.atan2(-ax(1, 0, 0).y, ax(0, 1, 0).y), run = (n, f = () => {}) => { for (let i = 0; i < n && s.state === "fly"; i++) { f(i / 60); s.tick(1 / 60); } };
    const level = () => { s.stick.x = cl(-2 * roll()); };
    // off the home strip
    { setup("arcade"); st.flaps = st.flapPos = 1; const p0 = st.pos.clone(), S = out.strip = {}; run(60 * 25, () => { st.thr = 1; if (!st.wheels) level(); s.stick.y = st.ias * KT > 50 ? cl((0.17 - pitch()) * 6) : 0; if (!st.wheels && S.m === undefined && st.pos.y > p0.y + 0.4) S.m = Math.hypot(st.pos.x - p0.x, st.pos.z - p0.z); }); if (s.state !== "fly") S.crashed = why(); }
    // the climb: height gained, speed gained counted as height
    { setup(); put(300, 74, 1); const E = () => st.pos.y + st.vel.lengthSq() / 19.62; let e = 0; run(60 * 25, t => { level(); s.stick.y = cl((st.ias * KT - 74) * 0.05 - st.w.x * 2); if (Math.abs(t - 5) < 0.001) e = E(); }); out.climb = (E() - e) / 20 * 196.85; }
    // the roll it settles to, stick over all the way, and a loop from level flight, stick back all the way
    { setup(); put(800, 100, 0.8); let a = 0; for (let t = 0; a < 2 * Math.PI && t < 9; t += 1 / 60) { s.stick.x = 1; s.tick(1 / 60); a += Math.abs(st.w.z) / 60; out.roll = Math.max(out.roll || 0, Math.abs(st.w.z) * 57.3); } }
    { setup("arcade"); put(500, 107, 1); let a = 0, t = 0, up = 0; while (a < 2 * Math.PI && t < 20 && s.state === "fly") { s.stick.y = 1; s.stick.x = 0; s.tick(1 / 60); a += st.w.x / 60; t += 1 / 60; up = Math.max(up, st.pos.y - 500); } out.loop = { t, up, end: st.pos.y - 500, state: s.state }; }
    // on its back the engine goes on
    { setup(); put(800, 97, 1); st.q.set(0, 0, 1, 0); run(60 * 10, () => { s.stick.y = -0.35; }); out.back = { feed: st.feed, state: s.state }; }
    // a spin, by the stick held back and the rudder over, and then hands off
    out.spin = ["arcade", "pilot"].map(p => { setup(p); put(2000, 52); let turn = 0; const v = new V3(); run(60 * 8, t => { s.stick.y = 1; s.stick.x = 0; if (t > 1) s.keys.KeyE = true; if (t > 2) turn += Math.abs(v.copy(st.w).applyQuaternion(st.q).y) / 60; }); delete s.keys.KeyE; s.stick.y = 0; const y = st.pos.y; let stop = null; run(60 * 8, t => { if (stop === null && Math.abs(st.w.y) < 0.25 && st.alpha < 0.2) stop = t; }); return { turn: turn * 57.3 / 6, stop, lost: y - st.pos.y, bank: Math.abs(roll()) * 57.3, state: s.state }; });
    { const [p, u, as, pr] = JSON.parse(keep); s.save.plane = p; for (const k in s.save.up) delete s.save.up[k]; Object.assign(s.save.up, u); s.save.assist = as; s.save.profile = pr; delete s.keys.KeyE; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setWind(0, 0); }
    return out;
}
function judge(o, check) {
    const f = (v, n = 0) => v == null || Number.isNaN(+v) ? "?" : (+v).toFixed(n), L = o.loop;
    check("the Loop Runner is off the strip in 120 m and climbs well", !o.strip.crashed && o.strip.m < 120 && o.climb > 2000, o.strip.crashed || `${f(o.strip.m)} m, ${f(o.climb)} ft/min`);
    check("it rolls fast and loops from level flight", o.roll > 180 && L.state === "fly" && L.t < 12 && L.end > -60, `${f(o.roll)}° a second; the loop ${f(L.t, 1)} s and ${f(L.up)} m high, ending at ${f(L.end)} m`);
    check("its engine runs upside down", o.back.state === "fly" && o.back.feed > 0.95, `feed ${f(o.back.feed, 2)}`);
    check("it spins when asked to, and comes out by itself", o.spin.every(q => q.state === "fly" && q.turn > 60 && q.stop !== null && q.stop < 2 && q.lost < 200 && q.bank < 45), o.spin.map(q => `${f(q.turn)}° a second, out ${f(q.stop, 1)} s after letting go, ${f(q.lost)} m lower 8 s later`).join("; "));
}
module.exports = { fly, judge };
if (require.main === module) require("./jet.js").alone("loop", fly, judge);   // node tests/loop.js [--gpu]

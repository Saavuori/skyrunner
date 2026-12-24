// The Swift Runner's flight tests (src/data/aircraft.js `swift`): what a player would notice of it. Run in the game's page
// by tests/flight.test.js, like tests/loop.js: fly() is evaluated in the page and returns numbers; judge() checks them.
function fly() {
    const s = window.__sky, st = s.st, KT = 1.944, V3 = st.pos.constructor, out = {}, keep = JSON.stringify([s.save.plane, s.save.up, s.save.assist, s.save.profile]);
    const why = () => document.getElementById("crashWhy").textContent, cl = v => Math.max(-1, Math.min(1, v));
    function setup(profile = "pilot") {
        s.save.plane = "swift"; for (const k in s.save.up) s.save.up[k] = 0; s.save.assist = profile === "arcade"; s.save.profile = profile; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0);
        st.cargo = 0; for (const k in s.keys) delete s.keys[k]; s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0; st.trim = 0;
    }
    const is = s.island(0);
    function put(h, kt, thr = 0) { const v = kt / KT; st.pos.set(is.x + 6000, h, is.z); st.q.set(0, 0, 0, 1); st.vel.set(0, 0, -v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = thr; st.ias = st.was = v; st.impact = 0; st.fuel = s.SP.cap; }
    const ax = (x, y, z) => new V3(x, y, z).applyQuaternion(st.q), pitch = () => Math.asin(cl(ax(0, 0, -1).y)), roll = () => Math.atan2(-ax(1, 0, 0).y, ax(0, 1, 0).y), run = (n, f = () => {}) => { for (let i = 0; i < n && s.state === "fly"; i++) { f(i / 60); s.tick(1 / 60); } };
    const level = () => { s.stick.x = cl(-2 * roll()); };
    // off the home strip, and the wheels away by themselves
    { setup("arcade"); st.flaps = st.flapPos = 1; const p0 = st.pos.clone(), S = out.strip = {}; run(60 * 30, () => { st.thr = 1; if (!st.wheels) level(); s.stick.y = st.ias * KT > 57 ? cl((0.15 - pitch()) * 6) : 0; if (!st.wheels && S.m === undefined && st.airT > 0.3) S.m = st.pos.distanceTo(p0); if (st.pos.y > 120) st.flaps = 0; }); S.crashed = s.state === "fly" ? "" : why(); S.gear = st.gear; }
    { setup(); put(300, 105, 1); const E = () => st.pos.y + st.vel.lengthSq() / 19.62; let e = 0; run(60 * 20, t => { level(); s.stick.y = cl((st.ias * KT - 105) * 0.04 - st.w.x * 2); if (Math.abs(t - 5) < 0.001) e = E(); }); out.climb = (E() - e) / 15 * 196.85; }
    // flat out and level; then the stick let go: it flies on, and full back it is a firm turn, not more
    { setup(); put(200, 200, 1); st.gear = st.gearTo = 0; run(60 * 60, () => { level(); s.stick.y = cl((200 - st.pos.y) * 0.004 - st.vel.y * 0.03); }); out.top = st.ias * KT; const y = st.pos.y; s.stick.x = s.stick.y = 0; run(60 * 8); out.free = { up: st.pos.y - y, pitch: pitch() * 57.3 }; let g = 0; run(60 * 1.5, () => { s.stick.y = 1; g = Math.max(g, st.gz); }); out.g = g; }
    // slowing down, the wheels come out again
    { setup(); put(400, 110, 0); st.gear = st.gearTo = 0; run(60 * 25, () => { level(); s.stick.y = cl((400 - st.pos.y) * 0.01 - st.vel.y * 0.08); if (st.ias * KT < 80) st.thr = 0.5; }); out.down = st.gear; }
    { const [p, u, as, pr] = JSON.parse(keep); s.save.plane = p; for (const k in s.save.up) delete s.save.up[k]; Object.assign(s.save.up, u); s.save.assist = as; s.save.profile = pr; delete s.keys.KeyE; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setWind(0, 0); }
    return out;
}
function judge(o, check) {
    const f = (v, n = 0) => v == null || Number.isNaN(+v) ? "?" : (+v).toFixed(n);
    check("the Swift Runner is off the strip in 200 m and climbs well", !o.strip.crashed && o.strip.m < 200 && o.climb > 2800, o.strip.crashed || `${f(o.strip.m)} m, ${f(o.climb)} ft/min`);
    check("it is the fastest propeller aircraft", o.top > 200 && o.top < 245, `${f(o.top)} kt`);
    check("flat out it flies on with the stick let go, and pulls a firm turn", Math.abs(o.free.up) < 160 && Math.abs(o.free.pitch) < 12 && o.g > 3.5 && o.g < 5.2, `${f(o.free.up)} m, nose ${f(o.free.pitch, 1)}°, ${f(o.g, 1)} g`);
    check("its wheels fold and come out by themselves", o.strip.gear === 0 && o.down === 1, `${o.strip.gear}, ${o.down}`);
}
module.exports = { fly, judge };
if (require.main === module) require("./jet.js").alone("swift", fly, judge);   // node tests/swift.js [--gpu]

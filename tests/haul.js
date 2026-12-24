// The Haul Runner's flight tests (src/data/aircraft.js `haul`): what a player would notice of it. Run in the game's page
// by tests/flight.test.js, like tests/loop.js: fly() is evaluated in the page and returns numbers; judge() checks them.
function fly() {
    const s = window.__sky, st = s.st, KT = 1.944, V3 = st.pos.constructor, out = {}, keep = JSON.stringify([s.save.plane, s.save.up, s.save.assist, s.save.profile]);
    const why = () => document.getElementById("crashWhy").textContent, cl = v => Math.max(-1, Math.min(1, v));
    function setup(profile = "pilot") {
        s.save.plane = "haul"; for (const k in s.save.up) s.save.up[k] = 0; s.save.assist = profile === "arcade"; s.save.profile = profile; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0);
        st.cargo = 0; for (const k in s.keys) delete s.keys[k]; s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0; st.trim = 0;
    }
    const is = s.island(0);
    function put(h, kt, thr = 0) { const v = kt / KT; st.pos.set(is.x + 6000, h, is.z); st.q.set(0, 0, 0, 1); st.vel.set(0, 0, -v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = thr; st.ias = st.was = v; st.impact = 0; st.fuel = s.SP.cap; }
    const ax = (x, y, z) => new V3(x, y, z).applyQuaternion(st.q), pitch = () => Math.asin(cl(ax(0, 0, -1).y)), roll = () => Math.atan2(-ax(1, 0, 0).y, ax(0, 1, 0).y), run = (n, f = () => {}) => { for (let i = 0; i < n && s.state === "fly"; i++) { f(i / 60); s.tick(1 / 60); } };
    const level = () => { s.stick.x = cl(-2 * roll()); };
    // off the home strip
    { setup("arcade"); st.flaps = st.flapPos = 1; const p0 = st.pos.clone(), S = out.strip = {}; run(60 * 25, () => { st.thr = 1; if (!st.wheels) level(); s.stick.y = st.ias * KT > 56 ? cl((0.13 - pitch()) * 6) : 0; if (!st.wheels && S.m === undefined && st.airT > 0.3) S.m = st.pos.distanceTo(p0); }); S.crashed = s.state === "fly" ? "" : why(); }
    const speed = kt => { let I = 0; return () => { level(); const v = st.ias * KT - kt; I = Math.max(-0.3, Math.min(0.3, I + v * 0.001)); s.stick.y = cl(2.2 * (Math.max(-0.3, Math.min(0.4, v * 0.01 + I)) - pitch()) - 0.9 * st.w.x); }; }, E = () => st.pos.y + st.vel.lengthSq() / 19.62;
    { setup(); put(300, 80, 1); const hold = speed(80); let e = 0; run(60 * 20, t => { hold(); if (Math.abs(t - 8) < 0.001) e = E(); }); out.climb = (E() - e) / 12 * 196.85; }
    // rolls slowly, and the stick held right back only makes it sink with its wings level
    { setup(); put(600, 110, 0.8); let r = 0; run(90, () => { s.stick.x = 1; r = Math.max(r, Math.abs(st.w.z)); }); out.roll = r * 57.3; }
    { setup(); put(900, 70, 0); let r = 0; run(60 * 20, t => { s.stick.y = 1; s.stick.x = 0; if (t > 4) r = Math.max(r, Math.abs(roll())); }); out.stall = { lost: 900 - st.pos.y, roll: r * 57.3, state: s.state }; }
    { const [p, u, as, pr] = JSON.parse(keep); s.save.plane = p; for (const k in s.save.up) delete s.save.up[k]; Object.assign(s.save.up, u); s.save.assist = as; s.save.profile = pr; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setWind(0, 0); }
    return out;
}
function judge(o, check) {
    const f = (v, n = 0) => v == null || Number.isNaN(+v) ? "?" : (+v).toFixed(n);
    check("the Haul Runner is off the strip in 200 m and climbs well", !o.strip.crashed && o.strip.m < 200 && o.climb > 1450, o.strip.crashed || `${f(o.strip.m)} m, ${f(o.climb)} ft/min`);
    check("it rolls slowly, like the heavy aircraft it is", o.roll > 22 && o.roll < 45, `${f(o.roll)} degrees a second`);
    check("held in the stall it sinks with its wings level", o.stall.state === "fly" && o.stall.roll < 12 && o.stall.lost < 200, `${f(o.stall.lost)} m in 20 s, ${f(o.stall.roll)} degrees`);
}
module.exports = { fly, judge };
if (require.main === module) require("./jet.js").alone("haul", fly, judge);   // node tests/haul.js [--gpu]

// The Wind Runner's flight tests (src/data/aircraft.js `wind`): what a player would notice of it. Run in the game's page
// by tests/flight.test.js, like tests/loop.js: fly() is evaluated in the page and returns numbers; judge() checks them.
function fly() {
    const s = window.__sky, st = s.st, KT = 1.944, V3 = st.pos.constructor, out = {}, keep = JSON.stringify([s.save.plane, s.save.up, s.save.assist, s.save.profile]);
    const why = () => document.getElementById("crashWhy").textContent, cl = v => Math.max(-1, Math.min(1, v));
    function setup(profile = "pilot") {
        s.save.plane = "wind"; for (const k in s.save.up) s.save.up[k] = 0; s.save.assist = profile === "arcade"; s.save.profile = profile; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0, 0);
        st.cargo = 0; for (const k in s.keys) delete s.keys[k]; s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0; st.trim = 0;
    }
    const is = s.island(0);
    function put(h, kt, thr = 0) { const v = kt / KT; st.pos.set(is.x + 6000, h, is.z); st.q.set(0, 0, 0, 1); st.vel.set(0, 0, -v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = thr; st.ias = st.was = v; st.impact = 0; st.fuel = s.SP.cap; }
    const ax = (x, y, z) => new V3(x, y, z).applyQuaternion(st.q), pitch = () => Math.asin(cl(ax(0, 0, -1).y)), roll = () => Math.atan2(-ax(1, 0, 0).y, ax(0, 1, 0).y), run = (n, f = () => {}) => { for (let i = 0; i < n && s.state === "fly"; i++) { f(i / 60); s.tick(1 / 60); } };
    const level = () => { s.stick.x = cl(-2 * roll()); };
    // off the home strip, and the climb at 50 knots
    { setup("arcade"); st.flaps = st.flapPos = 1; const p0 = st.pos.clone(), S = out.strip = {}; run(60 * 20, () => { st.thr = 1; if (!st.wheels) level(); s.stick.y = st.ias * KT > 41 ? cl((0.13 - pitch()) * 6) : 0; if (!st.wheels && S.m === undefined && st.airT > 0.3) S.m = st.pos.distanceTo(p0); }); S.crashed = s.state === "fly" ? "" : why(); }
    const speed = kt => { let I = 0; return () => { level(); const v = st.ias * KT - kt; I = Math.max(-0.3, Math.min(0.3, I + v * 0.001)); s.stick.y = cl(2.2 * (Math.max(-0.3, Math.min(0.4, v * 0.01 + I)) - pitch()) - 0.9 * st.w.x); }; }, E = () => st.pos.y + st.vel.lengthSq() / 19.62;
    { setup(); put(300, 50, 1); const hold = speed(50); let e = 0; run(60 * 20, t => { hold(); if (Math.abs(t - 8) < 0.001) e = E(); }); out.climb = (E() - e) / 12 * 196.85; }
    // the throttle shut: the engine stops and the propeller folds; how far it glides; open again: it runs
    { setup(); put(900, 48, 0); const hold = speed(48); let t0 = 0; run(60 * 20, t => { hold(); if (st.furl === 1 && !t0) t0 = t; }); out.off = t0; const e = E(), p0 = st.pos.clone(); run(60 * 60, hold); out.glide = Math.hypot(st.pos.x - p0.x, st.pos.z - p0.z) / (e - E()); let on = 0; run(60 * 8, t => { hold(); st.thr = 1; if (st.rpm > 0.7 && !on) on = t; }); out.on = on; out.furl = st.furl; }
    // the air rises along the home island's slopes and under a white cloud, and only this aircraft feels it so
    { setup(); s.setWeather("fair"); s.setWind(0, 0); s.tick(1 / 60); let up = 0, down = 0; for (let x = -1500; x <= 1500; x += 50) for (let z = -1500; z <= 1500; z += 50) { const p = { x: is.x + x, z: is.z + z }, h = s.groundAt(p.x, p.z); if (h < 2) continue; const r = s.risingAt({ ...p, y: h + 40 }); up = Math.max(up, r); down = Math.min(down, r); }
      const c = s.clouds.filter(q => q.visible && !q.userData.cell && s.groundAt(q.position.x, q.position.z) < 5)[0]; out.air = { up, down, cloud: c ? s.risingAt({ x: c.position.x, y: c.position.y - 200, z: c.position.z }) : null, over: c ? s.risingAt({ x: c.position.x, y: c.position.y + 50, z: c.position.z }) : null }; }
    { const [p, u, as, pr] = JSON.parse(keep); s.save.plane = p; for (const k in s.save.up) delete s.save.up[k]; Object.assign(s.save.up, u); s.save.assist = as; s.save.profile = pr; delete s.keys.KeyE; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setWind(0, 0); }
    return out;
}
function judge(o, check) {
    const f = (v, n = 0) => v == null || Number.isNaN(+v) ? "?" : (+v).toFixed(n);
    check("the Wind Runner is off the strip in 130 m and climbs well", !o.strip.crashed && o.strip.m < 130 && o.climb > 1250, o.strip.crashed || `${f(o.strip.m)} m, ${f(o.climb)} ft/min`);
    check("with the throttle shut its engine stops, and it glides 30 to 1", o.off > 1 && o.off < 5 && o.glide > 30 && o.glide < 40, `folded after ${f(o.off, 1)} s, ${f(o.glide, 1)} to 1`);
    check("in the air its engine starts again within 6 seconds", o.on > 0.5 && o.on < 6 && o.furl === 0, `${f(o.on, 1)} s`);
    check("the air rises along the hills and under the clouds", o.air.up > 1.5 && o.air.down < 0 && o.air.cloud > 1.5 && Math.abs(o.air.over) < 0.5, JSON.stringify(o.air));
}
module.exports = { fly, judge };
if (require.main === module) require("./jet.js").alone("wind", fly, judge);   // node tests/wind.js [--gpu]

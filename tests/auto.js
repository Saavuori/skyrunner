// The flaps and the brakes that work themselves (src/ui/auto.js): run in the game's page by tests/flight.test.js. fly()
// is evaluated in the page and returns numbers; judge() checks them. The pilot here has a stick and a throttle, as a new
// player has: it never touches flaps or brakes.
function fly() {
    const s = window.__sky, st = s.st, KT = 1.944, V3 = st.pos.constructor, H = 1 / 60, cl = v => Math.max(-1, Math.min(1, v)), out = { land: {} };
    const keep = JSON.stringify([s.save.plane, s.save.up, s.save.assist, s.save.profile]);
    s.auto.on = true;
    const ax = (x, y, z) => new V3(x, y, z).applyQuaternion(st.q), pitch = () => Math.asin(cl(ax(0, 0, -1).y)), roll = () => Math.asin(cl(-ax(1, 0, 0).y));
    let rw, up, was, fl, rate, brakes, held, flips;
    // the strip under this run: its surface, and its slope the way it is flown (+ uphill)
    function strip(plane = "runner", surf = "paved", grade = 0) {
        // (the strip as it was before the aircraft is put on it: the last run may have tilted it)
        if (was) Object.assign(rw, was);
        s.save.plane = plane; for (const k in s.save.up) s.save.up[k] = 0; s.save.assist = true; s.save.profile = "arcade"; s.spec(); s.respawn(); s.setWeather("calm"); s.setWind(0);
        rw = s.islandOf(s.save.at).rw; was = was || { surf: rw.surf, slope: rw.slope, elev: rw.elev };
        const f = ax(0, 0, -1); up = f.x * rw.dx + f.z * rw.dz >= 0 ? 1 : -1;
        Object.assign(rw, was, { surf }); if (grade) { rw.slope = grade * up; rw.elev = Math.max(rw.elev, 2.5 + Math.abs(grade) * rw.len / 2); }
        for (const k in s.keys) delete s.keys[k]; s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0; st.t = 0; st.ias = 0; st.cargo = 0;
        if (grade) { st.pos.y = level() + 1.45; st.q.multiply(new st.q.constructor().setFromAxisAngle({ x: 1, y: 0, z: 0 }, Math.atan(grade))); }
        fl = st.flapPos; rate = brakes = held = flips = 0;
    }
    const level = () => rw.elev + rw.slope * ((st.pos.x - rw.x) * rw.dx + (st.pos.z - rw.z) * rw.dz);
    const along = () => ((st.pos.x - rw.x) * rw.dx + (st.pos.z - rw.z) * rw.dz) * up, off = () => (-(st.pos.x - rw.x) * rw.dz + (st.pos.z - rw.z) * rw.dx) * up, latv = () => (-st.vel.x * rw.dz + st.vel.z * rw.dx) * up;
    function tick(e, a) {
        s.stick.y = cl(e); s.stick.x = cl(a); const b = st.brake; s.tick(H);
        rate = Math.max(rate, Math.abs(st.flapPos - fl) / H); fl = st.flapPos; if (st.brake !== b) flips++; if (st.brake) brakes++;
    }
    const steer = () => -0.08 * off() - 0.35 * latv(), wings = () => (cl((-0.01 * off() - 0.06 * latv()) * 5) / 5 - roll()) * 3, climb = () => (0.14 - pitch()) * 5 - st.w.x;
    const why = () => s.state === "crashed" ? document.getElementById("crashWhy").textContent : null;
    // full power from a standstill, rotating at the speed the game gives, and 25 s of climb
    function takeoff(plane) {
        strip(plane); const o = { flap0: st.flapPos, brake0: st.brake, x0: along() };
        for (let i = 0; i < 120; i++) tick(0, 0);
        o.crept = Math.abs(along() - o.x0); st.thr = 1; const rot = s.rotateKt(s.AC[plane].mass); let sink = 0;
        for (let i = 0; i < 60 * 40 && !(st.airT > 25); i++) {
            const g = st.wheels > 0; tick(g ? (st.ias * KT > rot ? 0.45 : 0) : climb(), g ? steer() : wings());
            if (why()) return { why: why() };
            if (g && st.wheels === 0) o.lift = { m: along() - o.x0, flap: st.flapPos };
            if (st.airT > 1.5) sink = Math.min(sink, st.vel.y);
        }
        return Object.assign(o, { sink, flap: st.flapPos, kt: st.ias * KT, rate, agl: st.pos.y - level() });
    }
    // from 1.2 km out, clean, at 80 kt, down to the strip on the stick and the throttle; the throttle is closed over the
    // threshold and left there. vs: how fast it meets the ground; then what: "stop", or "go" (power again after a second)
    function land(plane, o = {}, then = "stop") {
        strip(plane, o.surf, o.grade); s.autoReset(true); st.flapPos = 0;
        const app = s.approachKt(s.AC[plane].mass), D = rw.len / 2 + 1200, f = { x: rw.dx * up, z: rw.dz * up };
        st.pos.set(rw.x - f.x * D, rw.elev + 72, rw.z - f.z * D); st.q.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-f.x, -f.z)); st.vel.set(f.x * 80 / KT, 0, f.z * 80 / KT); st.w.set(0, 0, 0);
        st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = 0.35; s.meas.kind = "air";
        const r = {}; let td = null, low = 9, gone = 0;
        fl = 0;
        for (let i = 0; i < 60 * 150; i++) {
            const aim = -rw.len / 2 + 40 - along(), gnd = aim > 0 ? rw.elev - (rw.slope * up) * rw.len / 2 : level(), h = st.pos.y - gnd - 1.5;
            if (!td) {
                const vs = h > 5 ? Math.max(-4.5, Math.min(0.5, (Math.max(0, aim * 0.055) - h) * 0.3 - 1.6)) : -(o.vs || 0.6);
                st.thr = h < 6 ? 0 : Math.max(0, Math.min(1, 0.35 + (app / KT - st.ias) * 0.1)); tick(-0.24 * (st.vel.y - vs) - 1.2 * st.w.x + 0.05, wings());
            } else if (then === "go" && st.t - td.t > 1) {
                if (st.thr < 1) { r.braked = brakes; flips = 0; } st.thr = 1; gone += st.brake ? 1 : 0;
                tick(st.wheels > 0 ? (st.ias * KT > 50 ? 0.45 : 0) : climb(), st.wheels > 0 ? steer() : wings());
                if (st.airT > 8) return Object.assign(r, { gone, off: true, flap: st.flapPos, h });
            } else { st.thr = 0; tick(0, steer()); }
            if (why()) return { why: why() };
            if (!td && st.wheels > 0) { td = { x: along(), kt: st.ias * KT, t: st.t, flap: st.flapPos }; brakes = flips = 0; }
            if (td) low = Math.min(low, pitch());
            if (td && (s.state !== "fly" || (st.brake && st.vel.length() < 0.3))) break;
        }
        return Object.assign(r, { kt: td && td.kt, flap: td && td.flap, m: td && along() - td.x, stopped: st.vel.length() < 1.05, left: rw.len / 2 - along(), flips, rate, nose: low * 57.3, state: s.state });
    }
    out.off = ["runner", "bush", "tide", "twin", "jet", "loop", "swift", "wind", "haul"].map(p => ({ p, ...takeoff(p) }));
    for (const p of ["runner", "bush", "tide", "twin", "jet", "loop", "swift", "wind", "haul"]) out.land[p] = land(p);
    out.land.grass = land("runner", { surf: "grass" }); out.land.firm = land("runner", { surf: "gravel", vs: 2.4 });
    out.go = ["runner", "twin"].map(p => ({ p, ...land(p, {}, "go") }));
    // parked across the grades strips have: a minute at idle, then a little power, taxiing, and the throttle closed again
    out.hold = [0.025, -0.025, 0].map(grade => {
        strip("runner", "grass", grade); for (let i = 0; i < 180; i++) tick(0, 0);
        const x0 = along(); for (let i = 0; i < 3600; i++) tick(0, 0); const moved = Math.abs(along() - x0);
        st.thr = 0.45; brakes = 0; let v = 0; for (let i = 0; i < 480; i++) { tick(0, steer()); v = st.vel.length(); } const taxi = brakes;
        st.thr = 0; let n = 0; while (st.vel.length() > 0.3 && n++ < 1200) tick(0, steer());
        return { grade, moved, v, taxi, stop: n / 60, why: why() };
    });
    // the glider with its engine off: a minute of sailing over the open sea stays clean; in line with a runway and high, it comes down on it
    const sail = (x, y, z, dx, dz, kt) => { st.pos.set(x, y, z); st.q.setFromAxisAngle({ x: 0, y: 1, z: 0 }, Math.atan2(-dx, -dz)); st.vel.set(dx * kt / KT, 0, dz * kt / KT); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = 0; st.furl = 1; st.shut = 9; st.ias = kt / KT; s.autoReset(true); st.flapPos = 0; s.meas.kind = "air"; };
    const nose = kt => (cl((st.ias - kt / KT) * 0.03 * 5) / 5 - 0.03 - pitch()) * 4 - 1.5 * st.w.x;
    { strip("wind"); sail(rw.x + 9000, 300, rw.z + 9000, 0, -1, 47); let m = 0; for (let i = 0; i < 3600; i++) { tick(nose(47), -3 * roll()); m = Math.max(m, st.flapPos, st.spoilPos); } out.sail = { most: m, sink: (300 - st.pos.y) / 60, why: why() }; }
    out.glide = [[1200, 90], [900, 120]].map(([D, up0]) => {
        strip("wind"); const d = rw.len / 2 + D, fx = rw.dx * up, fz = rw.dz * up; sail(rw.x - fx * d, rw.elev + up0, rw.z - fz * d, fx, fz, 50); let td = null, air = 0;
        for (let i = 0; i < 60 * 150; i++) { const h = st.pos.y - level() - 1; tick(td ? 0 : h > 4 ? nose(50) : -0.24 * (st.vel.y + 0.6) - 1.2 * st.w.x + 0.05, td ? steer() : wings()); if (!td) air = Math.max(air, st.spoilPos); if (why()) return { why: why() }; if (!td && st.wheels > 0) td = along() + rw.len / 2; if (td !== null && (s.state !== "fly" || st.vel.length() < 0.3)) break; }
        return { air, td, end: along() + rw.len / 2, len: rw.len };
    });
    // on the water: no brakes, whatever the throttle does
    { strip("tide"); const is = s.island(0); let r = 1500; const z = is.z; while (r < 6000 && s.groundAt(is.x + r, z) > -12) r += 100; const x = is.x + r + 300; st.pos.set(x, 1.1, z); st.vel.set(0, 0, 0); st.q.set(0, 0, 0, 1); st.wheels = 0; st.airT = 0; st.gear = st.gearTo = 0; s.autoReset(true); brakes = 0;
      for (let i = 0; i < 600; i++) { st.thr = i < 300 ? 0 : 0.3; tick(0, 0); } out.water = { afloat: st.afloat, brakes, v: st.vel.length(), why: why() }; }
    // low and level with less than full power, no landing in mind: the flaps stay in
    { strip(); st.pos.set(rw.x, rw.elev + 180, rw.z); st.vel.set(0, 0, -95 / KT); st.q.set(0, 0, 0, 1); st.wheels = 0; st.airT = 10; st.parked = false; s.autoReset(true); st.flapPos = 0; st.thr = st.rpm = 0.45; const y = st.pos.y; let m = 0;
      for (let i = 0; i < 60 * 40; i++) { tick(-0.15 * st.vel.y + 0.01 * (y - st.pos.y) - 1.2 * st.w.x, -3 * roll()); m = Math.max(m, st.flapPos); } out.cruise = { flap: m, kt: st.ias * KT, why: why() }; }
    // held level from its cruise with the throttle at thr: how long until it has slowed to `to` kt, and how far the air brakes came out and stood at the end
    const slow = (p, from, to, thr, fuel) => {
        strip(p); st.pos.set(rw.x + 9000, 600, rw.z + 9000); st.vel.set(0, 0, -from / KT); st.q.set(0, 0, 0, 1); st.w.set(0, 0, 0); st.wheels = 0; st.airT = 10; st.parked = false; s.autoReset(true); st.flapPos = st.spoilPos = 0; st.ias = from / KT; st.thr = st.rpm = thr; if (fuel === 0) st.fuel = 0; s.meas.kind = "air"; let t = 0, most = 0;
        for (; t < 60 && st.ias * KT > to && !why(); t += H) { tick(-0.15 * st.vel.y + 0.01 * (600 - st.pos.y) - 1.2 * st.w.x, -3 * roll()); most = Math.max(most, st.spoilPos); }
        return { p, t, most, end: st.spoilPos, dy: st.pos.y - 600, why: why() };
    };
    out.slow = { closed: [["runner", 110, 60], ["twin", 110, 65], ["swift", 160, 70], ["jet", 200, 70], ["haul", 110, 65]].map(q => slow(...q, 0)), power: slow("runner", 110, 80, 0.3), dead: slow("runner", 110, 80, 0, 0) };
    // the same flight at three frame rates: off with full power, down with little (in Pilot: Arcade's helping hands on the
    // rudder look once a frame)
    out.same = [30, 60, 144].map(fps => {
        strip("twin"); s.save.profile = "pilot"; for (let i = 0; i < 26 * fps; i++) { const t = i / fps; st.thr = t < 1 ? 0 : t < 14 ? 1 : t < 22 ? 0.2 : 0.8; s.stick.x = 0; s.stick.y = t < 6 ? 0 : t < 14 ? 0.3 : -0.05; s.tick(1 / fps); if (why()) return { why: why() }; }
        return { p: [st.pos.x, st.pos.y, st.pos.z], flap: st.flapPos, set: st.flaps, kt: st.ias * KT };
    });
    Object.assign(rw, was); s.auto.on = false;
    [s.save.plane, s.save.up, s.save.assist, s.save.profile] = JSON.parse(keep); s.spec(); s.dress(); s.respawn(); s.stick.x = s.stick.y = 0;
    return out;
}
function judge(o, check) {
    const f = (v, n = 1) => typeof v === "number" ? v.toFixed(n) : String(v), L = Object.entries(o.land), RUN = 0.31;
    check("the flaps set themselves for the take-off", o.off.every(q => !q.why && q.flap0 === 1 && q.brake0 && q.crept < 0.5 && q.lift && q.lift.flap > 0.9 && q.lift.m < 300 && q.flap < 0.05 && q.sink > -0.3 && q.agl > 40),
        o.off.map(q => q.why || `${q.p}: off in ${f(q.lift && q.lift.m, 0)} m with flap ${f(q.lift && q.lift.flap)}, in at ${f(q.kt, 0)} kt, lowest climb rate ${f(q.sink)} m/s`).join("; "));
    check("with the throttle closed it brakes by itself and stops", L.every(([, q]) => !q.why && q.stopped && q.m < 260 && q.left > 40 && q.nose > -4), L.map(([k, q]) => `${k}: ${q.why || `${f(q.kt, 0)} kt, ${f(q.m, 0)} m, lowest nose ${f(q.nose)}°`}`).join("; "));
    check("the brakes come on once, bounce or not", L.every(([, q]) => q.flips === 1), L.map(([k, q]) => `${k} ${q.flips}`).join(", "));
    check("the landing flaps are out in time, and never jump", L.every(([, q]) => q.flap > 1.9 && q.rate < RUN) && o.off.every(q => q.rate < RUN), `at the touchdown ${L.map(([k, q]) => `${k} ${f(q.flap)}`).join(", ")}; fastest ${f(Math.max(...L.map(([, q]) => q.rate), ...o.off.map(q => q.rate)), 2)} notches a second`);
    check("a touch-and-go rolls on: power lets the brakes go", o.go.every(q => !q.why && q.off && q.gone <= 2 && q.flap < 1.2), o.go.map(q => `${q.p}: ${q.why || `braked ${f(q.braked / 60)} s, then ${q.gone} frames with power, ${f(q.h, 0)} m up 8 s later`}`).join("; "));
    check("parked at idle it stays put on any slope, and taxies on a little power", o.hold.every(q => !q.why && q.moved < 0.3 && q.v > 1.5 && q.taxi <= 1 && q.stop < 8), o.hold.map(q => `${f(q.grade * 100)}%: ${f(q.moved, 2)} m in a minute, ${f(q.v)} m/s, stopped in ${f(q.stop)} s${q.why ? ", " + q.why : ""}`).join("; "));
    check("no brakes on the water, no flaps in the cruise", !o.water.why && o.water.afloat > 0 && o.water.brakes === 0 && !o.cruise.why && o.cruise.flap === 0, `${o.water.why || o.cruise.why || ""}afloat ${o.water.afloat}, ${f(o.water.v)} m/s, braked ${o.water.brakes} frames; ${f(o.cruise.kt, 0)} kt at 180 m: flap ${f(o.cruise.flap, 2)}`);
    check("the glider sails clean, and its air brakes bring it down on the runway", !o.sail.why && o.sail.most < 0.05 && o.sail.sink < 1.5 && o.glide.every((q, i) => !q.why && q.air > (i ? 0.5 : 0.03) && q.td > 20 && q.end < q.len - 40), `${o.sail.why || `most flap or brake ${f(o.sail.most, 2)}, sinking ${f(o.sail.sink)} m/s`}; ${o.glide.map(q => q.why || `air brakes at most ${f(q.air, 2)}, down ${f(q.td, 0)} m past the threshold, stopped at ${f(q.end, 0)} of ${f(q.len, 0)}`).join("; ")}`);
    { const q = o.slow; check("with the throttle closed in the air it slows soon, and the air brakes fold before landing speed", q.closed.every((v, i) => !v.why && v.t < [16, 15, 26, 30, 17][i] && v.most > 0.9 && v.end < 0.6 && Math.abs(v.dy) < 20) && !q.power.why && q.power.most === 0 && !q.dead.why && q.dead.most === 0,
        `${q.closed.map(v => v.why || `${v.p} ${f(v.t)} s, air brakes ${f(v.most)} then ${f(v.end)}, height ${f(v.dy, 0)} m`).join("; ")}; with some power ${f(q.power.most)}, out of fuel ${f(q.dead.most)}`); }
    const [a, b, c] = o.same, d = (p, q) => Math.max(...p.p.map((v, i) => Math.abs(v - q.p[i])), Math.abs(p.flap - q.flap), Math.abs(p.set - q.set));
    check("the automatic flaps and brakes are the same at 30, 60 and 144 fps", !o.same.some(q => q.why) && d(a, b) < 1e-6 && d(a, c) < 1e-6, o.same.some(q => q.why) ? o.same.map(q => q.why).join() : `${f(d(a, b), 9)} and ${f(d(a, c), 9)} apart, flap ${f(a.flap, 2)} at ${f(a.kt, 0)} kt`);
}
module.exports = { fly, judge };
if (require.main === module) require("./jet.js").alone("wind", fly, judge);   // node tests/auto.js [--gpu]

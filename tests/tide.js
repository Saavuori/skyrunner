// The flying boat's flight tests (the Tide Runner, src/data/hull.js, src/flight/hull.js): run in the game's page by
// tests/flight.test.js. fly() is evaluated in the page and returns numbers; judge() checks them.
function fly() {
    const s = window.__sky, st = s.st, KT = 1.944, SEAS = s.sea.SEAS, W = s.sea.waves, V3 = st.pos.constructor, H = s.HULLS.tide, out = {}, keep = JSON.stringify([s.save.plane, s.save.up, s.save.assist, s.save.profile]);
    const why = () => document.getElementById("crashWhy").textContent, cl = v => Math.max(-1, Math.min(1, v));
    function setup({ wind = 0, wx = "calm", from = 0.6, assist = true, cargo = 0 } = {}) {
        s.save.plane = "tide"; for (const k in s.save.up) s.save.up[k] = 0; s.save.assist = assist; s.save.profile = assist ? "arcade" : "pilot"; s.spec(); s.respawn(); s.setWeather(wx); s.setWind(wind, from);
        st.cargo = cargo; st.ias = 0; st.t = 0; for (const k in s.keys) delete s.keys[k]; s.stick.x = s.stick.y = 0; s.ctl.e = s.ctl.a = s.ctl.r = 0; s.sea.sync(); s.sea.forget();
    }
    const at = (() => { const is = s.island(0); for (let r = 2500; r < 8000; r += 250) for (let a = 0; a < 6.3; a += 0.4) { const x = is.x + Math.sin(a) * r, z = is.z + Math.cos(a) * r; let ok = true; for (let d = -1500; d <= 1500 && ok; d += 250) for (let e = -1500; e <= 1500 && ok; e += 250) if (s.groundAt(x + d, z + e) > -20) ok = false; if (ok) return { x, z }; } })();
    function put(y, v, yaw = 0) { st.pos.set(at.x, y, at.z); st.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); st.vel.set(-Math.sin(yaw) * v, 0, -Math.cos(yaw) * v); st.w.set(0, 0, 0); st.airT = v > 5 ? 10 : 0; st.wheels = 0; st.parked = false; st.thr = st.rpm = 0; st.impact = 0; st.gear = st.gearTo = 0; }
    const ax = (x, y, z) => new V3(x, y, z).applyQuaternion(st.q), pitch = () => Math.asin(cl(ax(0, 0, -1).y)), roll = () => Math.asin(cl(-ax(1, 0, 0).y)), head = () => { const f = ax(0, 0, -1); return Math.atan2(-f.x, -f.z); };
    const hold = (p, k = 6) => { s.stick.y = cl((p - pitch()) * k - st.w.x * 0.6); s.stick.x = cl(-roll() * 2); };
    // at rest, settled: how it floats
    function rest(o) { setup(o); put(1.1 + s.sea.height(at.x, at.z, 0), 0); let lo = 9, hi = -9, p = 0, r = 0, d = 0; for (let i = 0; i < 1200; i++) { s.tick(1 / 60); if (s.state !== "fly") return { crashed: why() }; if (i > 480) { lo = Math.min(lo, st.pos.y); hi = Math.max(hi, st.pos.y); p = Math.max(p, Math.abs(pitch() - 0.05)); r = Math.max(r, Math.abs(roll())); d += (s.sea.height(at.x, at.z, st.t) - st.pos.y) / 719; } } return { y: st.pos.y, line: d, heave: hi - lo, pitch: p, roll: r, afloat: st.afloat, gear: st.gear }; }
    const calm = rest({}); s.sea.lineStep(); const L = s.sea.line();
    out.rest = { calm, line: { ready: L.ready, k: L.k, off: L.level - (s.sea.detail().moved ? s.sea.height(st.pos.x, st.pos.z) : 0) }, rough: rest({ wind: 9, wx: "showers" }) };
    // full power from rest: hands off (assist levels it, nobody holds the nose), and flown; the trim must settle on the step
    function off(o, yaw, hands) {
        setup(o); put(0.9, 0, yaw); for (let i = 0; i < 240; i++) s.tick(1 / 60);
        const p0 = st.pos.clone(); st.flaps = hands ? 0 : 1; let swing = 0, last = 0, dir = 0, top = 0, hump = 0, off = 0;
        for (let i = 0; i < 60 * 60; i++) {
            st.thr = 1; const V = st.ias * KT, p = pitch(); if (!hands) hold(V < 14 ? 0.1 : V < 42 ? 0.05 : 0.14, 14);
            if (V < 15) hump = Math.max(hump, p);
            // porpoising: each reversal of the pitching past planing speed, and how far it went since the one before
            if (V > 20 && V < 41 && st.afloat) { const d = Math.sign(p - top); if (d && d !== dir) { swing = Math.max(swing, dir ? Math.abs(p - last) : 0); last = p; dir = d; } } top = p;
            s.tick(1 / 60);
            if (s.state !== "fly") return { crashed: why(), kt: V };
            if (st.afloat) off = Math.hypot(st.pos.x - p0.x, st.pos.z - p0.z);
            if (!st.afloat && st.pos.y > 4) return { off, s: i / 60, m: Math.hypot(st.pos.x - p0.x, st.pos.z - p0.z), kt: V, swing, hump };
        }
        return { stuck: st.ias * KT, swing };
    }
    out.to = { hands: off({}, 0, true), calm: off({}, 0), loaded: off({ cargo: 100 }, 0), breeze: off({ wind: 5, wx: "fair" }, 0.6), rough: [0.6, 2.17, 3.74].map(y => off({ wind: 9, wx: "showers" }, y)) };
    // the waves at a set moment (o.ph), whatever was flown before
    const phases = o => { if (o.ph === undefined) return; W.reframeSea(SEAS, Float64Array.from({ length: SEAS.n }, (_, i) => o.ph * (i + 1)), at.x, at.z); s.sea.forget(); };
    function on(o, yaw = 0) {
        setup(o); phases(o); put(25, 58 / KT, yaw); st.flaps = st.flapPos = 2; st.thr = st.rpm = 0.3; let td = null, peak = 0, hop = 0;
        for (let i = 0; i < 60 * 120; i++) {
            const h = st.pos.y - 0.7, wv = st.afloat ? 0 : h > 6 ? -2.2 : -0.5;
            hold(st.afloat ? 0.06 : Math.max(-0.12, Math.min(0.16, 0.03 + (wv - st.vel.y) * 0.06 + (52 / KT - st.ias) * -0.01))); st.thr = st.afloat || td ? 0 : h > 6 ? 0.3 : 0.2;
            const V = st.ias * KT; s.tick(1 / 60);
            if (s.state !== "fly") return { crashed: why(), kt: V };
            if (st.afloat && !td) td = { kt: V, at: st.pos.clone() };
            if (td) { peak = Math.max(peak, st.impact); if (!st.afloat) hop = Math.max(hop, st.pos.y - 0.7 - s.sea.height(st.pos.x, st.pos.z, st.t)); }
            if (td && st.vel.length() < 2.5) return { kt: td.kt, peak, hop, run: st.pos.distanceTo(td.at), gear: st.gear };
        }
        return { stuck: true };
    }
    out.ld = { calm: on({}), breeze: on({ wind: 5, wx: "fair" }, 0.6), rough: [0.6, 2.17, 3.74].map(y => on({ wind: 9, wx: "showers" }, y)) };
    // a wave face met at landing speed, across and down the swell: how high it is thrown after the first touch
    out.thrown = ["fair", "showers"].map(wx => { const r = []; for (const yaw of [4.53, 5.31, 6.1]) for (const ph of [0, 0.9, 1.8, 2.7]) r.push(on({ wind: wx === "fair" ? 5 : 9, wx, ph }, yaw)); return r; });
    // the bow under: set down at 55 kt with the nose 3° low and nobody pulling for 0.4 s; and a hard plough into the waves
    function low(kt, yaw, ph, fast) {
        const o = { wind: 9, wx: "showers", ph }; setup(o); phases(o); put(s.sea.height(at.x, at.z, 0) + (fast ? 2.2 : 0.6), kt / KT, yaw); st.q.setFromEuler(new (Object.getPrototypeOf(s.camera.rotation).constructor)(fast ? -0.052 : 0.052, yaw, 0, "YXZ")); if (fast) st.vel.y = -1; else st.airT = 0;
        st.flaps = st.flapPos = fast ? 2 : 1; let wet = 0, min = 9; const v = kt / KT;
        for (let i = 0; i < 60 * 12; i++) { s.stick.x = cl(-roll() * 2); s.stick.y = fast && wet && i - wet > 24 ? Math.max(-0.6, Math.min(0.6, 3 * (0.06 - pitch()))) : 0; st.thr = fast ? (wet ? 0 : 0.2) : Math.max(0, Math.min(1, 0.4 + (v - Math.hypot(st.vel.x, st.vel.z)) * 0.3)); s.tick(1 / 60); if (s.state !== "fly") return { crashed: why() }; if (st.afloat && !wet) wet = i || 1; if (wet) min = Math.min(min, pitch()); }
        return { min };
    }
    out.low = { fast: [0.6, 2.17, 3.74, 5.31].map((y, i) => low(55, y, i * 0.7, true)), plough: [15, 20, 25].flatMap(kt => [0.6, 3.74].map((y, i) => low(kt, y, i * 0.7, false))) };
    // turning on the water: full rudder, idling and at a taxi; the water rudder is what turns it (the same with it held up)
    function turn(thr, rud) { setup({}); put(0.8, 0); for (let i = 0; i < 240; i++) s.tick(1 / 60); s.keys.KeyE = true; const keepR = H.rudder.push; if (!rud) H.rudder.push = 0; let a = head(), sum = 0, r = 0, v = 0; const n = 60 * 20; for (let i = 0; i < n; i++) { st.thr = thr; s.tick(1 / 60); if (s.state !== "fly") { H.rudder.push = keepR; return { crashed: why() }; } if (i >= n / 2) { const b = head(); let d = b - a; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; sum += d; v += Math.hypot(st.vel.x, st.vel.z) / 60; r = Math.max(r, Math.abs(roll())); a = b; } else a = head(); } H.rudder.push = keepR; delete s.keys.KeyE; return { rate: Math.abs(sum) * 57.3 / 10, radius: v / Math.abs(sum), roll: r, down: st.wrud }; }
    out.turn = { idle: turn(0, true), taxi: turn(0.25, true), noRudder: turn(0.25, false) };
    // fast on the step with the stick hard back, then hard forward: it may skip, it must not blow up
    out.abuse = [1, -1].map(e => { setup({ wind: 4, wx: "fair" }); put(0.7, 34 / KT, 0.6); st.airT = 0; let up = 0, vy = 0; for (let i = 0; i < 60 * 12; i++) { st.thr = 0.4; s.stick.y = e; s.stick.x = cl(-roll() * 2); s.tick(1 / 60); if (s.state !== "fly") return { crashed: why() }; up = Math.max(up, st.pos.y); if (st.afloat) vy = Math.max(vy, Math.abs(st.vel.y)); } return { up, vy, kt: st.ias * KT }; });
    // the same run across waves at 30, 60 and 144 fps, every change on a whole physics step
    out.fps = [30, 60, 144].map(fps => { setup({ wind: 6, wx: "fair" }); W.reframeSea(SEAS, Float64Array.from({ length: SEAS.n }, (_, i) => 0.7 * i), at.x, at.z); s.sea.forget(); put(0.7, 30 / KT, 1.1); st.airT = 0;
        for (let i = 0; i < 10 * fps; i++) { const t = i / fps; st.thr = t < 4 ? 0.8 : t < 7 ? 0.2 : 0; s.stick.y = t < 5 ? 0.1 : 0.3; s.stick.x = t >= 2 && t < 3 ? 0.2 : 0; s.tick(1 / fps); if (s.state !== "fly") return { crashed: why() }; }
        return { v: [st.pos.x - at.x, st.pos.y, st.pos.z - at.z, st.q.x, st.q.y, st.q.z, st.q.w, st.vel.x, st.vel.y, st.vel.z], afloat: st.afloat }; });
    // the stall: power off, the stick slowly to its stop and held there. It mushes, wings level, and answers its ailerons
    out.stall = [0, 2].map(fl => { setup({ assist: false }); put(900, 65 / KT); st.flaps = st.flapPos = fl; let min = 99, r = 0, drop = 0, a = 0, sink = 0, n = 0; for (let i = 0; i < 60 * 24; i++) { s.stick.y = Math.min(1, i / 600); s.tick(1 / 60); const V = st.ias * KT; if (i > 300) min = Math.min(min, V); r = Math.max(r, Math.abs(roll())); drop = Math.min(drop, pitch()); a = Math.max(a, st.alpha); if (i > 60 * 14) { sink -= st.vel.y; n++; } } s.stick.x = 1; const r0 = roll(); for (let i = 0; i < 90; i++) s.tick(1 / 60); return { min, roll: r, drop, alpha: a * 57.3, sink: sink / n, answers: Math.abs(roll() - r0) }; });
    // the strip: at rest, the take-off run, and the wheels up after it
    const steer = () => { const rw = s.islandOf(s.save.at).rw, f = ax(0, 0, -1), se = f.x * rw.dx + f.z * rw.dz >= 0 ? 1 : -1, rx = -rw.dz * se, rz = rw.dx * se; s.stick.x = cl(-0.08 * ((st.pos.x - rw.x) * rx + (st.pos.z - rw.z) * rz) - 0.35 * (st.vel.x * rx + st.vel.z * rz)); };
    { setup({}); for (let i = 0; i < 120; i++) s.tick(1 / 60); const S = out.strip = { y: st.pos.y - s.groundAt(st.pos.x, st.pos.z), wheels: st.wheels }, p0 = st.pos.clone(); st.flaps = 1;
        for (let i = 0; i < 60 * 40; i++) { st.thr = 1; steer(); s.stick.y = st.ias * KT > 44 ? cl((0.13 - pitch()) * 8) : 0; s.tick(1 / 60); if (s.state !== "fly") { S.crashed = why(); break; } if (!st.wheels && st.pos.y - s.groundAt(p0.x, p0.z) > 3) { S.m = Math.hypot(st.pos.x - p0.x, st.pos.z - p0.z); S.kt = st.ias * KT; break; } }
        for (let i = 0; i < 60 * 14 && s.state === "fly"; i++) { hold(0.12); s.tick(1 / 60); } S.gearAfter = st.gear; S.climb = st.vel.y; }
    // the stick hard back all the way: the bumper takes the tail, and it flies away
    out.yank = [0, 1].map(fl => { setup({}); st.flaps = fl; s.flight.to = 0; for (let i = 0; i < 60 * 40 && s.state === "fly" && !s.flight.to; i++) { st.thr = 1; steer(); s.stick.y = st.ias * KT > 45 ? 1 : 0; s.tick(1 / 60); }
        const r = { m: s.flight.to }; for (let i = 0; i < 300 && s.state === "fly"; i++) { s.stick.x = cl(-2 * roll()); s.tick(1 / 60); } if (s.state !== "fly") r.why = why(); return r; });
    // down the approach to the strip with the wheels left to themselves: down in time, and it stops and is let into the hangar
    { setup({}); const S = out.land = {}, rw = s.islandOf(s.save.at).rw, yaw = Math.atan2(-rw.dx, -rw.dz), D = rw.len / 2 + 480; put(40, 56 / KT, yaw); st.pos.set(rw.x - rw.dx * D, rw.elev + 42, rw.z - rw.dz * D); st.flaps = st.flapPos = 2; st.thr = st.rpm = 0.3; let td = null;
        for (let i = 0; i < 60 * 90; i++) { const h = st.pos.y - rw.elev - 1.24, wv = h > 4 ? -1.75 : -0.45; if (st.wheels) steer(); else { const ox = (st.pos.x - rw.x) * -rw.dz + (st.pos.z - rw.z) * rw.dx, vx = st.vel.x * -rw.dz + st.vel.z * rw.dx; s.stick.x = cl((Math.max(-0.2, Math.min(0.2, -0.01 * ox - 0.06 * vx)) - roll()) * 2); } if (td) { s.stick.y = 0; st.brake = true; st.spoil = 1; } else s.stick.y = cl((Math.max(-0.1, Math.min(0.17, 0.05 + (wv - st.vel.y) * 0.07 + (50 / KT - st.ias) * -0.01)) - pitch()) * 8); st.thr = td ? 0 : h > 5 ? 0.3 : 0.12;
            const V = st.ias * KT; if (td) S.run = st.pos.distanceTo(td); s.tick(1 / 60); if (S.downAt === undefined && st.gear > 0.99) S.downAt = h; if (st.wheels && !td) { td = st.pos.clone(); S.kt = V; S.along = Math.abs((td.x - rw.x) * rw.dx + (td.z - rw.z) * rw.dz) - rw.len / 2; } if (s.state !== "fly") { S.state = s.state; if (s.state === "crash") S.why = why(); break; } if (td && st.vel.length() < 0.5) break; }
        st.brake = false; st.spoil = 0; }
    // the wheels held up by hand over the strip: a slide on the keel, not a crash; put down again, it stands on them
    { setup({}); const S = out.belly = {}, rw = s.islandOf(s.save.at).rw, yaw = Math.atan2(-rw.dx, -rw.dz); put(5, 50 / KT, yaw); st.pos.set(rw.x - rw.dx * (rw.len / 2 - 40), rw.elev + 4, rw.z - rw.dz * (rw.len / 2 - 40)); st.gearMode = 2; st.flaps = st.flapPos = 2; S.warned = false;
        for (let i = 0; i < 60 * 30; i++) { steer(); s.stick.y = cl((Math.max(-0.1, Math.min(0.12, 0.04 + (-0.7 - st.vel.y) * 0.07)) - pitch()) * 8); if (s.gearWrong(H)) S.warned = true; s.tick(1 / 60); if (s.state !== "fly") { S.crashed = why(); break; } if (st.keel && st.vel.length() < 0.3) break; }
        S.y = st.pos.y - rw.elev; st.gearMode = 1; s.stick.y = 0; for (let i = 0; i < 300 && s.state === "fly"; i++) s.tick(1 / 60); S.stands = st.wheels; }
    // the drop that breaks it, and on its side
    out.drop = (() => { setup({}); put(9, 20); st.vel.y = -8; for (let i = 0; i < 600; i++) { s.tick(1 / 60); if (s.state !== "fly") return why(); } return "afloat"; })();
    out.capsize = (() => { setup({ wind: 3, wx: "fair" }); put(1.2, 3); st.q.set(0, 0, Math.sin(0.8), Math.cos(0.8)); for (let i = 0; i < 600; i++) { s.tick(1 / 60); if (s.state !== "fly") return why(); } return "afloat"; })();
    // Floats don't fit a boat: owned from another aircraft, they do nothing to this one
    { setup({}); const a = JSON.stringify(s.SP); s.save.up.floats = 1; s.spec(); out.floats = { same: JSON.stringify(s.SP) === a, fits: s.fits("floats"), other: s.fits("floats", "bush") }; }
    { const [p, u, as, pr] = JSON.parse(keep); s.save.plane = p; for (const k in s.save.up) delete s.save.up[k]; Object.assign(s.save.up, u); s.save.assist = as; s.save.profile = pr; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setWind(0, 0); }
    return out;
}
function judge(o, check) {
    const f = (v, n = 2) => v == null || Number.isNaN(+v) ? "?" : (+v).toFixed(n), J = JSON.stringify, R = o.rest, T = o.to, L = o.ld, all = [T.calm, T.breeze, T.loaded, T.hands, ...T.rough];
    check("the flying boat floats level on its hull and sponsons, and rides a rough sea", !R.calm.crashed && R.calm.y > 0.4 && R.calm.y < 0.9 && R.calm.heave < 0.3 && R.calm.roll < 0.03 && R.calm.gear === 0 && !R.rough.crashed && R.rough.heave > 3 * R.calm.heave && R.rough.heave < 3 && R.rough.roll < 0.25,
        R.calm.crashed || R.rough.crashed || `calm: heaving ${f(R.calm.heave)} m, rolling ${f(R.calm.roll * 57.3, 1)}°; rough: heaving ${f(R.rough.heave)} m, rolling ${f(R.rough.roll * 57.3, 1)}°`);
    // (its keel is 0.95 m and its sponsons 0.72 m under its middle, the picture its waterline is drawn from cut at 0.72 and 0.55)
    check("the water meets the floating hull where its waterline is drawn", R.calm.line < -0.6 && R.calm.line > -0.72 && R.line.k === 1 && Math.abs(R.line.off) < 0.02, `the water stands ${f(-R.calm.line)} m under its middle; the line ${R.line.ready ? "" : "is not loaded, "}${f(R.line.off, 3)} m off the drawn water`);
    check("it leaves the water in every sea, sooner than on floats", all.every(r => r.m > 0) && T.calm.off > 80 && T.calm.off < 330 && T.calm.m < 420 && T.breeze.m < T.calm.m && T.loaded.m > T.calm.m * 1.15 && T.loaded.m < 700,
        `calm: off the water after ${f(T.calm.off, 0)} m, 4 m high after ${f(T.calm.m, 0)} m, ${f(T.calm.s, 0)} s at ${f(T.calm.kt, 0)} kt; with 100 kg ${f(T.loaded.m, 0)} m; breeze ${f(T.breeze.m, 0)} m; rough ${T.rough.map(r => r.crashed || f(r.m, 0)).join(", ")} m; hands off ${T.hands.crashed || f(T.hands.m, 0) + " m"}`);
    check("no porpoising on the step, hands off or flown", [T.calm, T.loaded, T.hands].every(r => r.swing < 0.05), `largest swing of the nose past 20 kt: flown ${f(T.calm.swing * 57.3, 1)}°, loaded ${f(T.loaded.swing * 57.3, 1)}°, hands off ${f(T.hands.swing * 57.3, 1)}°; nose up ${f(T.calm.hump * 57.3, 1)}° over the hump`);
    check("it lands on the water with its wheels left up", [L.calm, L.breeze, ...L.rough].every(r => r.run > 0 && r.gear === 0) && L.calm.peak < 3 && L.calm.run > 100 && L.calm.run < 400, L.calm.run ? `on at ${f(L.calm.kt, 0)} kt, knock ${f(L.calm.peak)} m/s, stopped in ${f(L.calm.run, 0)} m; rough: ${L.rough.map(r => r.crashed || f(r.peak)).join(", ")} m/s` : J(L));
    const [TF, TS] = o.thrown, hi = r => Math.max(...r.map(q => q.hop || 0)), hard = r => Math.max(...r.map(q => q.peak || 0)), lost = r => r.filter(q => q.crashed || q.stuck).length;
    // (the hardest knock in showers is 4.9 of the 5 allowed. That close is all right only because these landings are the same
    // every time: the same waves at the same moments, the same pilot, fixed steps. If it fails, something changed the hull, the
    // wing or the waves: fly the landings again and look at what, don't raise the limit. The hull breaks at 5.95)
    // (fair: 2 m, and 1.5 before the sea grew: its swell went from 0.24 to 0.95 m. On it this hull rises 1.7 m, the hull before
    // it 5.5. If a later change of the waves goes over 2, that change is at fault, not the limit)
    check("a wave face doesn't throw it into the air", !lost(TF) && !lost(TS) && hi(TF) < 2 && hi(TS) < 3.5 && hard(TS) < 5, `after the first touch it rises at most ${f(hi(TF), 1)} m on a fair day's sea and ${f(hi(TS), 1)} m in showers; hardest knock ${f(hard(TF), 1)} and ${f(hard(TS), 1)} m/s; lost ${lost(TF)} and ${lost(TS)} of 12`);
    const G = o.low, ends = [...G.fast, ...G.plough].filter(r => r.crashed), nose = r => Math.min(...r.map(q => q.min ?? 0)) * 57.3;
    check("its bow doesn't dig in", !ends.length && nose(G.fast) > -10 && nose(G.plough) > -10, ends.length ? J(ends) : `set down at 55 kt nose low: down to ${f(nose(G.fast), 0)}°; ploughing at 15 to 25 kt into showers' waves: ${f(nose(G.plough), 0)}°`);
    const U = o.turn;
    check("the water rudder turns it at a taxi", !U.taxi.crashed && U.idle.rate > 1.5 && U.taxi.radius < 30 && U.taxi.rate > 2 * U.noRudder.rate && U.taxi.roll < 0.15, `idling ${f(U.idle.rate, 1)}°/s; at a taxi ${f(U.taxi.rate, 1)}°/s, ${f(U.taxi.radius, 0)} m radius, leaning ${f(U.taxi.roll * 57.3, 1)}°; without the water rudder ${f(U.noRudder.rate, 1)}°/s`);
    check("stick hard back or forward on the step doesn't throw it", o.abuse.every(a => !a.crashed && a.up < 12 && a.vy < 5), o.abuse.map(a => a.crashed || `up to ${f(a.up, 1)} m, ${f(a.vy, 1)} m/s`).join("; "));
    const F = o.fps, w = F.some(r => r.crashed) ? 1 : Math.max(...F[0].v.map((v, i) => Math.max(Math.abs(v - F[1].v[i]), Math.abs(v - F[2].v[i]))));
    check("the hull's run on the water is the same at 30, 60 and 144 fps", w < 1e-6, F.some(r => r.crashed) ? J(F) : `largest difference ${w.toExponential(1)} after 10 s across waves`);
    check("the stall is a gentle mush", o.stall.every(q => q.roll < 0.12 && q.alpha < 16 && q.drop > -0.35 && q.sink < 6 && q.answers > 0.12) && o.stall[0].min > 36 && o.stall[0].min < 46 && o.stall[1].min < o.stall[0].min - 2, o.stall.map((q, i) => `${i ? "flaps 30" : "clean"}: slowest ${f(q.min, 0)} kt, ${f(q.alpha, 0)}° to the air, sinking ${f(q.sink, 1)} m/s, wings within ${f(q.roll * 57.3, 0)}°, then ${f(q.answers * 57.3, 0)}° of roll on the ailerons`).join("; "));
    const S = o.strip, D = o.land;
    check("it takes off from a strip and puts its wheels away", S.wheels === 3 && Math.abs(S.y - 1.24) < 0.05 && S.m > 120 && S.m < 330 && S.gearAfter === 0 && S.climb > 1.5, S.crashed || `standing ${f(S.y)} m, ${f(S.m, 0)} m to 3 m high at ${f(S.kt, 0)} kt, wheels ${S.gearAfter ? "still down" : "up"}`);
    check("the stick hard back on the strip scrapes the bumper and flies", o.yank.every(r => !r.why && r.m > 100 && r.m < 280), o.yank.map(r => r.why || `${f(r.m, 0)} m`).join(", with flaps "));
    check("its wheels come down by themselves for a strip", D.downAt > 6 && D.along < 0 && D.state !== "crash" && D.run > 20 && D.run < 200, D.why || `down by ${f(D.downAt, 0)} m up; on at ${f(D.kt, 0)} kt, stopped in ${f(D.run, 0)} m`);
    check("wheels up on a strip is a slide, not a crash", !o.belly.crashed && o.belly.warned && o.belly.stands === 3, o.belly.crashed || `warned ${o.belly.warned}, stopped on the keel ${f(o.belly.y)} m up; lowered, it stands on ${o.belly.stands} wheels`);
    check("dropped hard the hull breaks, on its side it capsizes", o.drop === "Hull broken" && o.capsize === "Capsized", `${o.drop}; ${o.capsize}`);
    check("the Floats upgrade does nothing to a flying boat", o.floats.same && !o.floats.fits && o.floats.other, J(o.floats));
}
module.exports = { fly, judge };
if (require.main === module) require("./jet.js").alone("tide", fly, judge);   // node tests/tide.js [--gpu]

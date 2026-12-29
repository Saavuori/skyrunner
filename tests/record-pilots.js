// ---------- the tests' pilots for the records ----------
// Each flies one record in the game's own steps, as worse and better players would (window.__sky.recorder.pilot); what they
// score is what the computer pilots on those tables have (src/data/rivals.js). RECORD_FLIGHTS[record](skill) sets the flight
// up, flies it and returns the figure the board took.
window.RECORD_FLIGHTS = (() => {
    const c = v => Math.max(-1, Math.min(1, v));
    const s = window.__sky, st = s.st;
    // on the first strip, calm air
    function fresh() {
        s.state = "fly"; s.save.assist = true; s.save.plane = "runner"; s.spec(); s.save.at = "home.strip.00"; s.respawn(); s.setWeather("calm"); s.setWind(0);
        st.t = 0; st.cht = 80; s.ctl.e = s.ctl.a = s.ctl.r = 0; s.auto.on = true; s.auto.foot = false;
    }
    const bank = () => Math.asin(c(-new st.pos.constructor(1, 0, 0).applyQuaternion(st.q).y));
    const level = (ctl, want = 0) => { ctl.a = c((want - bank()) * 2.4); if (st.wheels === 0) ctl.r = c(8 * (st.beta || 0)); };
    // the lowest wheel held `h` m over the sea
    const hold = (M, ctl, h, v) => {
        const want = 1.55 + h, vy = Math.max(-1.2, Math.min(3, (want - st.pos.y) * 0.45)), acc = (st.vel.y - (M.vy ?? st.vel.y)) * 240; M.vy = st.vel.y;
        ctl.e = Math.max(-0.4, Math.min(0.7, (vy - st.vel.y) * 0.12 - acc * 0.05 + 0.03));
        st.thr = Math.max(0, Math.min(1, 0.45 + (v - Math.hypot(st.vel.x, st.vel.z)) * 0.08));
    };
    // over the open sea, level, heading east
    function atSea(y, v) {
        fresh(); st.pos.set(3000, y, 3000); st.q.setFromAxisAngle(new st.pos.constructor(0, 1, 0), -Math.PI / 2); st.vel.set(v, 0, 0); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = 0.5; st.ias = v; st.flaps = st.flapPos = 0;
    }
    const run = (pilot, secs, until) => { s.recorder.pilot = pilot; const hz = window.RC_HZ || 60; for (let i = 0; i < secs * hz && s.state === "fly" && !(until && until()); i++) s.tick(1 / hz); s.recorder.pilot = null; };
    const took = id => { const e = s.challenges.board.read(id).filter(q => !q.cpu); return e.length ? e[0].score : null; };
    return {
        // low over the sea, the height wandering as a hand's would: it ends when a swing meets the ceiling that has come down
        // (the first of them climbs away early)
        low(skill) {
            const K = { pip: { h: 5, amp: 0, far: 380 }, tansy: { h: 5.1, amp: 2.2, wave: 700, far: 1e5 }, bram: { h: 3.4, amp: 1.5, far: 1e5 }, ottilie: { h: 2.3, amp: 0.8, far: 1e5 } }[skill], M = {}; atSea(1.55 + K.h, 36); const x0 = st.pos.x; let up = false;
            run((t, st, ctl) => { level(ctl); up ||= st.pos.x - x0 > K.far; hold(M, ctl, up ? 30 : K.h + K.amp * Math.sin((st.pos.x - x0) / (K.wave || 260)), 36); }, 320, () => st.pos.y > 20 || took("low") !== null);
            return took("low");
        },
        // the take-off: how much throttle, whether the brakes hold till it is all there, and when and how hard the nose comes up
        takeoff(skill) {
            const K = { pip: { thr: 0.75, hold: 0, at: 33, pull: 0.3 }, tansy: { thr: 1, hold: 0, at: 30, pull: 0.35 }, bram: { thr: 1, hold: 3, at: 27, pull: 0.45 }, ottilie: { thr: 1, hold: 4, at: 23, pull: 0.6 } }[skill];
            fresh(); let t0 = null;
            run((t, st, ctl) => { t0 ??= st.t; level(ctl); s.auto.foot = st.t - t0 < K.hold; st.thr = K.thr; const V = Math.hypot(st.vel.x, st.vel.z); ctl.e = V > K.at ? (st.wheels ? K.pull : st.pos.y > 30 ? 0 : 0.18) : 0; if (st.wheels) ctl.r = 0; }, 60, () => st.wheels === 0 && st.airT > 3);
            return took("takeoff");
        },
        // a landing on the first strip: how slow it comes in, and how soon the brakes are on
        landing(skill) {
            const K = { pip: { v: 34, brake: 4 }, tansy: { v: 30, brake: 1.5 }, bram: { v: 27, brake: 0.5 }, ottilie: { v: 24.5, brake: 0 } }[skill];
            fresh(); const rw = s.islandOf("home.strip.00").rw; let down = null;
            const aim = -rw.len / 2 + 40, along = () => (st.pos.x - rw.x) * rw.dx + (st.pos.z - rw.z) * rw.dz, y0 = rw.elev, back = 400;
            st.pos.set(rw.x + rw.dx * (aim - back), y0 + 26, rw.z + rw.dz * (aim - back)); st.q.setFromAxisAngle(new st.pos.constructor(0, 1, 0), Math.atan2(-rw.dx, -rw.dz)); st.vel.set(rw.dx * K.v, -1.8, rw.dz * K.v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = st.rpm = 0.3; st.ias = K.v;
            run((t, st, ctl) => {
                const d = along() - aim, h = st.pos.y - 1.55 - y0, V = Math.hypot(st.vel.x, st.vel.z), off = -(st.pos.x - rw.x) * rw.dz + (st.pos.z - rw.z) * rw.dx, voff = -st.vel.x * rw.dz + st.vel.z * rw.dx;
                if (st.wheels && down === null) down = st.t;
                level(ctl, c(-(off * 0.012 + voff * 0.09)) * 0.3);
                const path = Math.max(0, -d) * 0.065, vy = h < 3 ? -(0.4 + h * 0.3) : -V * 0.065 + c((path - h) / 12) * 2.5;
                ctl.e = c((vy - st.vel.y) * 0.16 + (h < 3 ? 0.1 : 0));
                st.thr = down !== null || h < 3 && d > -40 ? 0 : Math.max(0, Math.min(1, 0.28 + (K.v - V) * 0.08 + (path - h) * 0.012));
                if (down !== null) { ctl.e = 0.15; ctl.r = c(-(off * 0.06 + voff * 0.2)); ctl.a = 0; }
                s.auto.foot = down !== null && st.t - down >= K.brake;
            }, 90, () => down !== null && st.vel.length() < 0.5);
            return took("landing");
        },
        // the wheels brushing the water for so long, then up: held a hair over the surface, pushed back down as it lifts them
        ski(skill) {
            const K = { pip: { h: 0.02, secs: 2.4 }, tansy: { h: 0.02, secs: 3 }, bram: { h: 0.02, secs: 4.5 }, ottilie: { h: 0.02, secs: 30 } }[skill]; let M = {}, wet = null; atSea(3.55, 30);
            run((t, st, ctl) => {
                if (wet === null && st.wade > 0) wet = st.t;
                const up = wet !== null && st.t - wet > K.secs, want = 1.55 + (up ? 25 : K.h), vy = Math.max(up ? -1 : -0.35, Math.min(3, (want - st.pos.y) * 2)), acc = (st.vel.y - (M.vy ?? st.vel.y)) * 240; M.vy = st.vel.y;
                ctl.e = Math.max(-0.6, Math.min(0.7, (vy - st.vel.y) * 0.3 - acc * 0.04 + 0.03)); level(ctl);
                st.thr = Math.max(0, Math.min(1, 0.55 + (30 - Math.hypot(st.vel.x, st.vel.z)) * 0.15));
            }, 60, () => st.pos.y > 18);
            return took("ski");
        },
    };
})();

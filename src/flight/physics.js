import { Q, V3, clamp, noise, smooth } from "../util.js";
import { MASS, SP, profile, save } from "../progress.js";
import { SURF, approachKt, bumpAt, groundAt, surfaceAt } from "../world/jobs.js";
import { UP } from "../render/graphics.js";
import { crash, flash, target } from "../game.js";
import { MISSIONS } from "../data/missions.js";
import { cdAirframe, propForce } from "./aero.js";

// ---------- flight model ----------
// Rigid body: forces from lift, drag, side force, thrust, gravity and spring-damper wheels. The airframe's drag and the
// propeller (which drags when the throttle is closed) are in flight/aero.js.
// Control moments scale with dynamic pressure (plus prop wash on the tail), so the
// controls go soft when slow and the wing stalls past ~15° angle of attack.
const INERTIA = new V3(1300, 2300, 1000);
// the touchdown sink rate the gear is rated for: less when it carries more
export const sinkLimit = () => SP.sink * Math.sqrt(MASS / (MASS + st.cargo));
// how fast the main wheels may slide sideways as they touch down: a crabbed or drifting touchdown loads the
// gear sideways, and past twice this it folds. About a 4° crab at approach speed; stronger gear takes more.
export const sideLimit = () => 0.75 * SP.side * sinkLimit();
// the wind across and along a runway landing in direction s: + from the right, + headwind
export function windOn(rw, s, w = wind) {
    const wx = -Math.sin(w.from) * w.spd, wz = Math.cos(w.from) * w.spd, fx = rw.dx * s, fz = rw.dz * s;
    return { cross: wx * fz - wz * fx, head: -(wx * fx + wz * fz) };
}
export const WHEELS = [{ p: new V3(1.2, -1.55, 0.1), main: true, comp: 0.1 }, { p: new V3(-1.2, -1.55, 0.1), main: true, comp: 0.1 }, { p: new V3(0, -1.55, -2.4), nose: true, comp: 0.04 }, { p: new V3(0, -0.55, 4.3), skid: true }];
const HARD = [["Belly strike", new V3(0, -0.68, -0.6), "The fuselage hit the ground. Touch down on the main wheels with the nose a little up."], ["Tail strike", new V3(0, -0.5, 2.2), "The tail hit the ground: too much nose-up. Rotate gently on take-off and don't over-flare."], ["Prop strike", new V3(0, -1.05, -4.08)], ["Wingtip strike", new V3(5.1, 0.72, -0.5)], ["Wingtip strike", new V3(-5.1, 0.72, -0.5)], ["Flipped over", new V3(0, 1.65, 3.95)], ["Flipped over", new V3(0, 0.75, -1.4)], ["Nosed in", new V3(0, -0.6, -3.6)]];
export const st = { pos: new V3(), vel: new V3(), q: new Q(), w: new V3(), thr: 0, rpm: 0, feed: 1, gz: 1, flaps: 0, flapPos: 0, cargo: 0, spoil: 0, spoilPos: 0, ias: 0, brake: false, fuel: 30, alpha: 0, trim: 0, cht: 80, hot: 1, turb: 0, wheels: 0, airT: 0, tdT: 0, impact: 0, parked: true, t: 0, lastSink: 9, drift: 0, lastDrift: 0 };
export const windV = new V3(), _va = new V3();
export let wind = { from: 0, spd: 0 };
// the mission in flight: time since take-off, the passengers' comfort, and whether the examiner has cut the engine
export const mis = { t: 0, comfort: 100, cool: 0, cut: false, pv: new V3() };
export const _n = new V3(), _f = new V3(), _r = new V3(), _u = new V3(), _vb = new V3(), _qi = new Q(), _F = new V3(), _T = new V3(), _a = new V3(), _b = new V3(), _ww = new V3(), _rp = new V3(), _wp = new V3(), _pv = new V3(), _d = new V3(), _lat = new V3(), _Fc = new V3(), _tq = new V3(), _dq = new Q(), _up = new V3();
// The wing is cambered: it lifts at zero angle of attack and stalls at CL 1.6 the right way up, but upside down
// (a negative angle) it gives at most -0.6 before it stalls at about -10°: flying inverted takes some 60% more speed.
export const NEG_STALL = -0.17;
// lift coefficient at angle of attack a; brk: how fast lift falls away past the stall (the control profile's stallBreak)
function CLof(a, brk = 3.5) {
    if (a > 0.27) return Math.max(1.6 - (a - 0.27) * brk, 0.9 * Math.sin(2 * a));
    if (a < NEG_STALL) return Math.min(0.25 + 5 * NEG_STALL + (NEG_STALL - a) * 3.5, 0.9 * Math.sin(2 * a));
    return 0.25 + 5 * a;
}
// cylinder-head temperature (°C): power heats the engine, air through the cowling cools it. Full power at climb speed
// sits in the green; full power held slow (a long run-up, a nose-high crawl) creeps past the red line at 245°, where
// the engine starts to detonate and lose power. Lower the nose for airspeed or ease the throttle and it cools.
export const CHT = { green: 120, red: 245 };
export const chtTarget = (rpm, V) => 70 + 170 * rpm ** 1.3 * (1.25 - 0.45 * Math.min(1, V / 50));
export let hotWarned = false;
export function missionTick(dt) {
    const job = save.job, kind = job ? job.kind : null;
    if (st.wheels === 0 || mis.t > 0) mis.t += dt;
    mis.cool -= dt;
    if (kind === "passengers" && st.airT > 1 && mis.primed) {
        // how hard the seats push: the plane's acceleration plus gravity, along its up axis
        _u.set(0, 1, 0).applyQuaternion(st.q);
        const gz = ((st.vel.y - mis.pv.y) / dt + 9.81) * _u.y / 9.81 + ((st.vel.x - mis.pv.x) * _u.x + (st.vel.z - mis.pv.z) * _u.z) / dt / 9.81;
        _r.set(1, 0, 0).applyQuaternion(st.q);
        const C = MISSIONS.passengers.comfort, bankD = Math.abs(Math.asin(clamp(_r.y, -1, 1))) * 57.3, rough = bankD > C.bank ? C.bankLoss : 0, hard = gz > C.gHigh || gz < C.gLow ? C.gLoss : 0, stall = st.alpha > C.stallAlpha ? C.stallLoss : 0;
        const loss = rough + hard + stall;
        if (loss) { mis.comfort = Math.max(0, mis.comfort - loss * dt); if (mis.cool <= 0) { mis.cool = C.nag; flash("Passengers", stall ? "Screams from the cabin: the stall horn scared them." : hard ? "Coffee everywhere: ease the stick, smoother pulls and pushes." : "Steep turns make them queasy: keep the bank under 40°.", 3); } }
    }
    mis.pv.copy(st.vel); mis.primed = true;
    const G = MISSIONS.glide.cut;
    if (kind === "glide" && !mis.cut && st.airT > G.after) {
        // the examiner pulls the throttle once the strip is within an easy glide
        const t = target(), d = Math.hypot(t.rw.x - st.pos.x, t.rw.z - st.pos.z), agl = st.pos.y - Math.max(0, groundAt(st.pos.x, st.pos.z));
        if (d < Math.min(G.within, agl * G.glide) && d > G.closest) { mis.cut = st.engineOut = true; flash("Engine failure!", `The examiner has cut the engine. Glide at about ${approachKt(MASS + st.cargo) + 5} kt, flaps up until the landing is made, and put it down on the strip ahead.`, 6); }
    }
}
export function engineHeat(dt) {
    const T = st.fuel > 0 ? chtTarget(st.rpm, st.ias) : 30;
    st.cht += (T - st.cht) * Math.min(1, dt / (T > st.cht ? 30 : 20));
    st.hot = 1 - 0.3 * smooth(250, 285, st.cht);
    if (st.cht > 238 && !hotWarned) { hotWarned = true; flash("Engine hot", "The cylinder heads are near the red line. Lower the nose for more airspeed or ease the throttle, or it loses power.", 5); }
    else if (st.cht < 215) hotWarned = false;
}
export function physics(dt, c) {
    const { pos, vel, q, w } = st;
    // cargo adds mass (longer runs, faster stalls, slower climbs) and inertia (slower to respond),
    // and the gear takes a softer touchdown when it carries more
    const M = MASS + st.cargo, kI = MASS / (MASS + 0.5 * st.cargo) / SP.inertia, sinkMax = sinkLimit();
    _f.set(0, 0, -1).applyQuaternion(q); _r.set(1, 0, 0).applyQuaternion(q);
    _qi.copy(q).invert();
    _va.copy(vel).sub(windV);   // the wing feels the air, not the ground
    _vb.copy(_va).applyQuaternion(_qi);
    const V = _va.length(), u = -_vb.z;
    const alpha = V > 2 ? Math.atan2(-_vb.y, u) : 0, beta = V > 2 ? Math.asin(clamp(_vb.x / V, -1, 1)) : 0;
    st.alpha = alpha; st.beta = beta; st.ias = V;
    // only the air flowing across the wing, along its chord, makes it lift; air flowing along the span (in a sideslip)
    // doesn't. c2: that share of the dynamic pressure, cos² of the sideslip. A plane skidding sideways loses its lift.
    const c2 = V > 2 ? (_vb.y * _vb.y + _vb.z * _vb.z) / (V * V) : 1, sb = V > 2 ? _vb.x / V : 0;
    // the control profile: Arcade tames the engine's swing, the wing drop and the stall's bite (src/data/profiles.js)
    const P = profile(), brk = P.stallBreak;
    const qd = 0.6125 * V * V, qn = qd / 1531, sq = Math.sqrt(qn);
    const stalled = alpha > 0.27 || alpha < NEG_STALL;
    // ground effect: within about a wingspan of the surface induced drag falls away and lift rises a little
    const hg = Math.max(0.3, pos.y + 0.7 - Math.max(0, groundAt(pos.x, pos.z))), gr = (16 * hg / (10.2 * SP.span)) ** 2, ge = gr / (1 + gr);
    const cl = (CLof(alpha, brk) + st.flapPos * SP.flap) * (1 - 0.3 * st.spoilPos) * (1 + 0.12 * (1 - ge));
    // the drag of making lift (and of a stalled wing) comes from the air across the wing too, like the lift itself
    const cd = cdAirframe(cl * c2, ge) + st.flapPos * 0.022 + 0.06 * st.spoilPos + (stalled ? 0.9 * c2 * Math.sin(Math.abs(alpha)) ** 2 : 0);
    _F.set(0, -9.81 * M, 0);
    if (V > 0.5) {
        _a.copy(_va).divideScalar(V);
        _b.crossVectors(_r, _a);
        if (_b.lengthSq() > 1e-6) _F.addScaledVector(_b.normalize(), qd * c2 * SP.S * cl);
        _F.addScaledVector(_a, -qd * SP.S * cd);
        // side force: the fin and fuselage push back against a sideslip, and a fully sideways flow meets their whole
        // side like a flat plate
        _F.addScaledVector(_r, -qd * (3 * sb * Math.sqrt(c2) + SP.fuse * sb * Math.abs(sb)));
    }
    const pw = st.rpm;
    _F.addScaledVector(_f, propForce(pw, u, qd, st.hot));

    // control and stability moments as angular accelerations (body axes: x pitch, y yaw (+ = nose left), z roll (+ = left))
    // The fin and rudder sit in the propeller's slipstream, which adds to the dynamic pressure on them as much as the
    // propeller pushes: most at full power standing still, fading as the thrust does with speed. qe: the rudder's
    // dynamic pressure. The slipstream blows along the nose, so it doesn't share the sideslip: the fin's pull back into
    // the airflow grows only with the square root of it (qy). Full rudder holds about 15° of sideslip, a little more
    // slow at full power.
    const qe = qn + 0.35 * pw * st.hot * Math.max(0, 1 - Math.max(u, 0) / SP.propV), qy = Math.sqrt(qn * qe);
    const E = clamp(c.e + st.trim, -1, 1), wash = pw * 0.3 * Math.max(0, 1 - V / 30);
    // P-factor and engine torque: at high power and low speed the nose swings left and the plane rolls left
    const pf = pw * Math.max(0, 1 - V / 45) * SP.pf * P.pFactor;
    // weight and balance: the crates ride in the hold behind the centre of gravity, so a loaded plane
    // wants to pitch up (more so the more the wing lifts) and is less steady in pitch
    const cg = Math.min(1.5, st.cargo / 400);
    // each wing half meets the air at its own angle: the wing going down at a steeper one, the wing going up
    // at a shallower one. Below the stall that only damps the roll (the w.z term in aZ); past it the dropping
    // wing loses lift and keeps dropping, and its extra drag swings the nose after it: a wing drop. Real wings
    // never stall quite evenly, so a slow wander in the two angles decides which wing goes first.
    const dA = V > 10 ? clamp(w.z * 2.2 * SP.span / V, -0.3, 0.3) : 0, wander = (noise(st.t * 0.6, 4.2) - 0.5) * 0.03;
    const aL = alpha + dA + wander, aR = alpha - dA - wander, wd = P.wingDrop;
    const asym = CLof(aL, brk) - CLof(aR, brk) - 5 * (aL - aR), sdrag = a => 0.9 * Math.sin(a) ** 2 * smooth(0.25, 0.32, Math.abs(a));
    // rough air rocks the wings and bobs the nose
    const tb = st.turb * qn, tX = tb ? tb * (noise(st.t * 1.3, 73) - 0.5) * 1.2 : 0, tZ = tb ? tb * (noise(st.t * 1.7, 61) - 0.5) * 2.5 : 0;
    // the elevator pushes the nose down less far than it pulls it up (its travel is about 28° up and 21° down): holding
    // a wing upside down at a negative angle of attack takes most of the forward stick
    const aX = tX + 12 * qn * (0.07 + (E > 0 ? 0.35 : 0.25) * E - alpha) + 0.6 * qn * cl * cg + 4.5 * wash * E - (4.5 * sq + 0.6) * w.x;
    const aY = -6 * qy * beta - SP.rudder * qe * c.r + 0.7 * qn * c.a + 0.5 * pf - (3 * sq + 0.5) * w.y + 4 * qn * (sdrag(aL) - sdrag(aR)) * wd;
    const aZ = tZ - 5 * qn * c.a + 1.5 * qn * beta + 0.25 * pf - (4 * sq + 0.5) * w.z - 9 * qn * asym * wd;

    _T.set(0, 0, 0);
    _ww.copy(w).applyQuaternion(q);
    let wheels = 0, sink = 0;
    for (const wh of WHEELS) {
        _rp.copy(wh.p).applyQuaternion(q);
        _wp.copy(_rp).add(pos);
        const gh0 = groundAt(_wp.x, _wp.z), surf = gh0 >= 0 ? surfaceAt(_wp.x, _wp.z) : SURF.paved, gh = gh0 >= 0 ? gh0 + bumpAt(surf, _wp.x, _wp.z) * SP.rough : gh0;
        const pen = Math.max(gh, 0) - _wp.y;
        wh.comp = Math.max(0, pen);
        if (pen <= 0) { wh.on = wh.first = false; continue; }
        if (gh < 0) return crash("Ditched in the sea", "Wheels and salt water don't mix. Only the airstrips are safe to land on.");
        // the ground's slope around the wheel: it pushes back square to the surface, so on a sloped strip some of
        // the weight runs downhill, and the wheels roll and brake along the slope
        _n.set((groundAt(_wp.x - 1, _wp.z) - groundAt(_wp.x + 1, _wp.z)) / 2, 1, (groundAt(_wp.x, _wp.z - 1) - groundAt(_wp.x, _wp.z + 1)) / 2).normalize();
        _pv.crossVectors(_ww, _rp).add(vel);
        const vn = _pv.dot(_n);
        // the sink rate as each wheel meets the ground; past the gear's rating it bottoms out, far past it the gear breaks
        if (!wh.on) { wh.on = true; wh.first = true; st.impact = Math.max(st.impact, -vn); }
        if (-vn > sinkMax * 1.4) return crash("Hard landing", `You hit the ground at ${(-vn).toFixed(1)} m/s and the gear broke. It is rated for ${sinkMax.toFixed(1)} m/s${st.cargo ? " with this load" : ""}. Flare: ease back just above the runway so you settle on.`);
        if (!wh.skid) { wheels++; sink = Math.max(sink, -vn); }
        // sprung legs with about 30 cm of travel, then a stiff stop when the gear bottoms out
        const N = Math.max(0, 38000 * pen + (pen > 0.3 ? 500000 * (pen - 0.3) : 0) - 4200 * vn);
        _d.copy(_f); _d.y = 0;
        if (_d.lengthSq() < 1e-6) _d.set(0, 0, -1);
        _d.normalize();
        if (wh.nose) _d.applyAxisAngle(UP, -c.r * 0.55 / (1 + V / 8));   // nosewheel steers with the rudder pedals
        _d.addScaledVector(_n, -_d.dot(_n)).normalize();
        _lat.crossVectors(_d, _n);
        const vl = _pv.dot(_d), vt = _pv.dot(_lat);
        // sideways slide as each main wheel meets the ground (again, after a bounce)
        // (the plane's own slide across its nose, so a wing rocking as it lands doesn't count)
        if (wh.main && wh.first && (st.airT > 1.5 || st.tdT > 0)) {
            wh.first = false;
            const slide = Math.abs(vel.dot(_lat));
            st.drift = Math.max(st.drift, slide);
            if (slide > sideLimit() * 2) return crash("Gear collapsed", `You touched down sliding sideways at ${slide.toFixed(1)} m/s and the gear folded. In a crosswind, crab into the wind on the approach, then straighten the nose with the rudder just before the wheels touch, and lower the upwind wing to stop the drift.`);
        }
        const braking = wh.main && st.brake;
        const mu = wh.skid ? 0.4 : braking ? SP.brake * surf.brake : surf === SURF.paved ? surf.roll : surf.roll * SP.rough;
        if (!wh.skid) st.surf = surf;
        // a stiff hold when braking so a full-power run-up doesn't creep
        _Fc.copy(_n).multiplyScalar(N).addScaledVector(_d, -clamp(vl * (braking ? 40000 : 3000), -mu * N, mu * N)).addScaledVector(_lat, -clamp(vt * 5000, -0.85 * N, 0.85 * N));
        _F.add(_Fc);
        _T.add(_tq.crossVectors(_rp, _Fc));
    }
    for (const [why, p, txt] of HARD) {
        _wp.copy(p); _wp.x *= SP.span;
        _wp.applyQuaternion(q).add(pos);
        const gh = groundAt(_wp.x, _wp.z);
        if (_wp.y >= Math.max(gh, 0)) continue;
        if (gh < 0) return crash("Ditched in the sea", "The sea came up to meet you.");
        return crash(why, txt || "Keep the wings level and the nose up on the ground.");
    }
    st.wheels = wheels;
    // the load along the cabin floor, in g (everything but gravity, along the plane's up axis): 1 in level flight,
    // negative pushing over or upside down. The engine's fuel feed reads it (flight/systems.js).
    _up.set(0, 1, 0).applyQuaternion(q);
    st.gz = (_F.dot(_up) / M + 9.81 * _up.y) / 9.81;

    vel.addScaledVector(_F, dt / M);
    pos.addScaledVector(vel, dt);
    _T.applyQuaternion(_qi);
    w.x += (aX + _T.x / INERTIA.x) * kI * dt;
    w.y += (aY + _T.y / INERTIA.y) * kI * dt;
    w.z += (aZ + _T.z / INERTIA.z) * kI * dt;
    const wl = w.length();
    if (wl > 1e-6) { _dq.setFromAxisAngle(_a.copy(w).divideScalar(wl), wl * dt); q.multiply(_dq).normalize(); }
    if (pos.y > 3000) { pos.y = 3000; vel.y = Math.min(vel.y, 0); }
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setWind(v) { wind = v; }
export function setHotWarned(v) { hotWarned = v; }

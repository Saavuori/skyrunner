import { V3, clamp, smooth } from "../util.js";
import { SP } from "../progress.js";
import { groundAt } from "../world/jobs.js";
import { UP } from "../render/graphics.js";
import { crash } from "../game.js";
import { SEAS, nearSea, seaAt } from "../world/seastate.js";
import { freshLevel, st } from "./physics.js";

// ---------- the flying boat: a hull that floats, planes, turns and wheels itself ashore ----------
// Its numbers are in src/data/hull.js. physics() calls hullForces() in every fixed step for an aircraft with a hull
// (SP.hull), instead of the Floats upgrade's floats, and gearStep() moves the wheels and the water rudder.
//
// The hull is a set of points on its bottom. Each one under the surface is pushed up by the water it displaces, and,
// moving, by the water its plate of the bottom turns downwards: density × area × speed × the speed at which the plate
// meets the water (its slope and the hull's trim times the speed, plus its own sinking). That second push is planing:
// it grows with the square of the speed, lifts the hull out onto its step, and leans back by the trim, which is its
// drag. Between floating and planing the hull climbs its own bow wave, the hump. A point rising gets less lift and one
// sinking more, and the afterbody holds the tail from digging in, so the hull doesn't porpoise.
const _u = new V3(), _d = new V3(), _lat = new V3(), _rp = new V3(), _wp = new V3(), _pv = new V3(), _n = new V3(), _Fc = new V3(), _tq = new V3(), _ww = new V3(), _sea = {};
const WET = [];
// the water's level over the ground at (x, z), or null where there is none: the lakes' own, or the still sea
function waterOver(x, z) {
    const f = freshLevel(x, z), g = groundAt(x, z);
    if (f !== null && g < f) return { level: f, depth: f - g };
    return g < 0 ? { level: 0, depth: -g } : null;
}

// Where the wheels belong now: 1 down, 0 up. By hand (st.gearMode 1 or 2) or by what lies where the aircraft will touch.
let look = 0;
export function gearWanted(H) { return st.gearMode ? (st.gearMode === 1 ? 1 : 0) : gearFor(H); }
// set by hand against what lies below, low down in the air: worth a warning, never a crash (the keel slides on land)
export const gearWrong = H => !!st.gearMode && !st.wheels && !st.afloat && st.vel.y < 0.5 && st.pos.y - Math.max(0, groundAt(st.pos.x, st.pos.z)) < H.auto.below && gearFor(H) !== (st.gearMode === 1 ? 1 : 0);
function gearFor(H) {
    const A = H.auto, { pos, vel } = st, here = waterOver(pos.x, pos.z), V = Math.hypot(vel.x, vel.z);
    if (st.afloat || (st.wheels && here)) {
        // on the water: up, unless a beach or a ramp is just ahead; rolling into the water, up once the hull floats
        if (V > A.slow) return 0;
        _d.set(0, 0, -1).applyQuaternion(st.q); _d.y = 0; _d.normalize();
        for (const r of [0, 0.5, 1]) { const w = waterOver(pos.x + _d.x * (2 + A.reach * r), pos.z + _d.z * (2 + A.reach * r)); if (!w || w.depth < A.shoal) return 1; }
        return here && here.depth < A.shoal ? 1 : 0;
    }
    if (st.wheels) return 1;
    const agl = pos.y - (here ? here.level : Math.max(0, groundAt(pos.x, pos.z)));
    if (agl > A.below) return 0;
    if (vel.y > 0.5) return agl > 8 || here ? 0 : 1;
    const t = clamp((agl - 1) / Math.max(0.9, -vel.y), 0, A.look);
    return waterOver(pos.x + vel.x * t, pos.z + vel.z * t) ? 0 : 1;
}
export function gearStep(dt, H) {
    // the look ahead ten times a second: a count of steps, the same at any frame rate
    if (--look <= 0) { look = 24; st.gearTo = gearWanted(H); }
    const g = st.gear;
    st.gear = clamp(g + clamp(st.gearTo - g, -dt / H.gear.time, dt / H.gear.time), 0, 1);
    const V = Math.hypot(st.vel.x, st.vel.z), want = st.afloat ? 1 - smooth(H.rudder.slow[0], H.rudder.slow[1], V) : 0;
    st.wrud += clamp(want - st.wrud, -dt * 1.5, dt * 1.5);
}
export function hullReset() { look = 0; WET.length = 0; st.gear = st.gearTo = 1; st.gearMode = 0; st.wrud = 0; }
// the wheels by hand: from Auto to Down, to Up, and back to Auto
export function cycleGear() { if (SP.hull) { st.gearMode = (st.gearMode + 1) % 3; look = 0; } }

// adds the hull's forces to F and T (world axes, T about the centre of gravity)
export function hullForces(H, c, F, T, fresh, sinkMax) {
    const { pos, vel, q, w } = st, L = nearSea(groundAt, pos.x, pos.z), top = SEAS.top;
    _u.set(0, 1, 0).applyQuaternion(q);
    _d.set(0, 0, -1).applyQuaternion(q); _d.y = 0;
    if (_d.lengthSq() < 1e-6) _d.set(0, 0, -1);
    _d.normalize(); _lat.crossVectors(_d, UP);
    _ww.copy(w).applyQuaternion(q);
    const add = () => { F.add(_Fc); T.add(_tq.crossVectors(_rp, _Fc)); };
    let afloat = 0, floated = 0, speed = 0, i = -1;
    for (const p of H.points) for (const sd of [1, -1]) {
        i++;
        _rp.set(sd * p.x * (p.tip ? SP.span : 1), p.y, p.z).applyQuaternion(q);
        _wp.copy(_rp).add(pos);
        const gh = groundAt(_wp.x, _wp.z), lake = fresh !== null && gh < fresh;
        _pv.crossVectors(_ww, _rp).add(vel);
        // the keel on the ground, or on the bottom in the shallows: it slides, and the hull is none the worse
        if (gh > _wp.y && !p.tip) {
            if (gh >= 0 && !lake && -_pv.y > sinkMax * 1.4) return crash("Hard landing", `The hull met the ground at ${(-_pv.y).toFixed(1)} m/s and broke. Flare: ease back just above the ground so you settle on.`);
            if (gh >= 0 && !lake) st.keel++;
            const N = Math.max(0, 60000 * (gh - _wp.y) - 2500 * _pv.y), vh = Math.hypot(_pv.x, _pv.z) || 1, mu = Math.min(H.slide * N, 1500 * vh) / vh;
            _Fc.set(-_pv.x * mu, N, -_pv.z * mu); add();
            _pv.crossVectors(_ww, _rp).add(vel);
        }
        if (gh >= 0 && !lake) { WET[i] = false; continue; }
        if (_wp.y >= (lake ? fresh : top)) { WET[i] = false; continue; }
        if (lake) { _sea.h = fresh; _sea.sx = _sea.sz = _sea.vx = _sea.vy = _sea.vz = 0; }
        else seaAt(SEAS, L, _wp.x, _wp.z, st.t, _sea);
        const s = _sea.h - _wp.y;
        if (s <= 0) { WET[i] = false; continue; }
        if (p.tip && s > H.tipDeep) return crash("Capsized", "A wing went into the water and the aircraft rolled over. On the water keep the wings level with the ailerons, and turn gently when a rough sea is on the beam.");
        if (!p.tip) afloat++;
        const frac = Math.min(1, s / p.depth), wet = Math.min(1, s / H.skim);
        _n.set(-_sea.sx, 1, -_sea.sz).normalize();
        _pv.x -= _sea.vx; _pv.y -= _sea.vy; _pv.z -= _sea.vz;
        const vn = _pv.dot(_n), vf = _pv.dot(_d), av = Math.abs(vf);
        if (!WET[i]) {
            WET[i] = true;
            if (!p.tip) {
                const hit = -_pv.y + H.face * Math.max(0, _pv.y - vn);
                st.impact = Math.max(st.impact, hit); st.slap = Math.max(st.slap, hit);
                if (hit > H.slam * sinkMax) return crash("Hull broken", `The hull met the water at ${hit.toFixed(1)} m/s and broke open. It takes ${(H.slam * sinkMax).toFixed(1)} m/s${st.cargo ? " with this load" : ""}. Come down slowly, nose a little up, and along a rough sea's waves rather than into their faces.`);
            }
        }
        if (p.bow && s > p.depth + H.dig && av > H.digV) return crash("Nosed over", "The bow dug into the water at speed and the aircraft went over. Keep the nose a little up on the water.");
        // floating: by how deep the point is; behind the step the water breaks away at speed
        const hold = p.aft ? 1 - H.vent[2] * smooth(H.vent[0], H.vent[1], av) : 1, b = p.buoy * frac * hold;
        floated += b; speed += vf * b;
        _Fc.copy(_n).multiplyScalar(Math.max(0, b - H.damp * hold * Math.max(frac, 0.5 * wet) * vn));
        // planing: the plate meets the water at its slope and trim times the speed, plus its own sinking. The trim is the
        // hull's against the wave under it
        const meet = p.tilt * av - _pv.dot(_u);
        if (vf > 0 && meet > 0) {
            const lift = Math.min(H.rho * p.plate * wet * vf * meet * (1 - H.rise.share * smooth(0, H.rise.v, vn)), p.bow ? H.bowMost : H.most);
            _Fc.addScaledVector(_u, lift).addScaledVector(_d, -lift * p.tilt);
        }
        // thrown up by a wave, the hull drags water with it
        if (!p.tip) _Fc.y -= H.rise.hold * wet * Math.max(0, _pv.y - H.rise.from);
        _Fc.addScaledVector(_d, -Math.sign(vf) * H.skin * wet * vf * vf - H.slow * frac * vf - (p.tip ? 25 * wet * vf * av : 0));
        _Fc.addScaledVector(_lat, -H.side * _pv.dot(_lat) * (frac + 0.2 * wet));
        add();
    }
    // and against its pitching
    if (afloat) { const r = _ww.dot(_lat); T.addScaledVector(_lat, -H.rise.pitch * Math.min(1, afloat / 6) * r * Math.abs(r)); }
    if (floated > 0) {
        // the bow wave: the hump, felt by the weight still floating, low on the hull
        const v = speed / floated, r = Math.min(Math.abs(v) / H.humpV, 40), k = 2 * r * r / (1 + r * r * r * r);
        _rp.set(0, -0.55, 0).applyQuaternion(q);
        _Fc.copy(_d).multiplyScalar(-Math.sign(v) * H.hump * k * floated); add();
        // the water rudder, in the wash of the propeller when the hull is hardly moving
        const R = H.rudder, ve = Math.max(Math.abs(v), R.least);
        if (st.wrud > 0) {
            _rp.set(R.at[0], R.at[1], R.at[2]).applyQuaternion(q);
            _Fc.copy(_lat).multiplyScalar(-c.r * R.push * st.wrud * ve * ve * (v < -0.5 ? -1 : 1)); add();
        }
    }
    return afloat;
}

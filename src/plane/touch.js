import { V3, clamp, smooth } from "../util.js";
import { SP } from "../progress.js";
import { KINDS, THROW, TIERS, WADE } from "../data/touch.js";
import { BODY, WETS } from "../flight/ditch.js";
import { noiseBurst } from "../audio.js";
import { FLOATS } from "../data/sea.js";
import { VIEW } from "../data/isleview.js";
import { FAMILIES } from "../data/biomes.js";
import { SURF, groundAt, land, surfaceAt } from "../world/jobs.js";
import { epicAt } from "../world/epic.js";
import { biomeAt, familyAt } from "../world/biome.js";
import { atHome, frame } from "../world/origin.js";
import { rainAt } from "../world/daytime.js";
import { WHEELS, st, wheelAt, windV } from "../flight/physics.js";
import { dust, dustFrame, dustNow } from "../render/dust.js";
import { STREAK, throwPuffs } from "../render/puffs.js";
import { seaRing, seaTrail } from "../render/sea.js";
import { tierOf } from "../render/tier.js";

// ---------- what the wheels and the floats throw up ----------
// Each wheel by itself: a burst of dust as it meets the ground, more the harder it comes down, then a trail behind it for as long
// as it rolls fast; of the colour of what it rolls on. A float or a hull meeting the water throws up white, and a ring spreads
// from each. Only drawn: read from the flight's state once a frame, and nothing in the flight reads it.
const off = [0, 0, 0], due = [0, 0, 0], _w = new V3(), _s = new V3(), _was = new V3(), B = {}, NEAR = { x: 1e9, z: 0, f: null, kind: "earth" };
let sink = 0, dry = 9;
export const TOUCH = { kind: null, bursts: 0, splashes: 0, wade: 0 };   // (for the tests)
const wetDue = [0, 0, 0, 0], wetWas = [0, 0, 0, 0], dropDue = [0, 0, 0, 0], DROP = [0.86, 0.9, 0.93], _d = new V3();
let ringT = 0, soundT = 0, bodyWas = 0, bodyDue = 0;
// what a wheeled aeroplane's wheels and belly throw up in the water (flight/ditch.js says what they meet): a fan in a film, a
// sheet as it digs in, a ring and foam behind, and the splash's sound by the speed
function wading(dt, few, wind) {
    let most = 0, fast = 0;
    for (let i = 0; i < 4; i++) {
        const W = WETS[i];
        if (!(W.h > 0.004)) { wetWas[i] = 0; wetDue[i] = 0; continue; }
        const k = smooth(WADE.v[0], WADE.v[1], W.v), deep = smooth(WADE.film, WADE.sheet, W.h), Vx = st.vel.x, Vz = st.vel.z, V = Math.hypot(Vx, Vz) || 1, px = -Vz / V, pz = Vx / V;
        if (!wetWas[i] && k > 0) {
            dust(few(KINDS.sheet.burst * k * (0.3 + 0.7 * deep)), deep > 0.3 ? KINDS.sheet : KINDS.film, W.x, W.y + 0.05, W.z, { v: [Vx * 0.45, 0, Vz * 0.45], out: 1.5 + 0.08 * W.v, wind, ground: W.y });
            seaRing(W.x, W.z, 0.12 + 0.2 * k, 3.2, 1.2, 0.35); noiseBurst(0.35, 0.06 + 0.3 * k * (0.4 + deep), 900 + 40 * W.v); TOUCH.splashes++;
        }
        wetWas[i] = 1;
        most = Math.max(most, W.h); fast = Math.max(fast, W.v);
        if (k <= 0) continue;
        const K = deep > 0.5 ? KINDS.sheet : KINDS.film;
        // drops torn off it, drawn out along their way (render/puffs.js): low and wide off a film, high off a wheel dug in
        dropDue[i] += dt * WADE.drops * k * (0.3 + 0.7 * deep);
        if (dropDue[i] >= 1) {
            const n = few(Math.floor(dropDue[i])); dropDue[i] %= 1;
            throwPuffs(n, _s.set(W.x - Vx * 0.02, W.y + 0.05, W.z - Vz * 0.02), { kind: STREAK, v: _d.set(Vx * (0.3 + 0.2 * deep), 0, Vz * (0.3 + 0.2 * deep)), out: 1.2 + WADE.wide * W.v * (1.4 - deep), up: [0.6, 1.8 + 6.5 * deep * k], wide: 0.2, size: [0.012, 0.03 + 0.02 * deep], grow: [0, 0.02], life: [0.3, 0.55 + 0.5 * deep], hold: 0.3, fall: 9.8, color: DROP, alpha: 0.65, wind: 0.2 });
        }
        wetDue[i] += dt * K.roll * k * (0.35 + 0.65 * deep);
        for (let n = Math.floor(wetDue[i]); n > 0; n--, wetDue[i]--) {
            const back = Math.random() * dt, side = Math.random() < 0.5 ? -1 : 1, out = WADE.wide * W.v * (1 - 0.5 * deep) * side;
            dust(few(1), K, W.x - Vx * back, W.y + 0.04, W.z - Vz * back, { v: [Vx * (0.2 + 0.25 * deep) + px * out, 0.08 * W.v * deep, Vz * (0.2 + 0.25 * deep) + pz * out], out: 0.6, wind, ground: W.y, size: 0.7 + 0.6 * deep });
        }
    }
    // the belly, or the nose, in it
    if (BODY.s > 0.02 && BODY.v > 1.5) {
        const k = smooth(1.5, 14, BODY.v);
        if (!bodyWas) { dust(few(40 * k), KINDS.sheet, BODY.x, BODY.y, BODY.z, { v: [st.vel.x * 0.35, 0, st.vel.z * 0.35], out: 2.5 + 0.15 * BODY.v, wind, ground: BODY.y, size: 1.4 }); seaRing(BODY.x, BODY.z, 0.6, 3, 1.5, 0.25); noiseBurst(0.6, 0.15 + 0.4 * k, 600); }
        bodyDue += dt * 40 * k;
        for (; bodyDue >= 1; bodyDue--) dust(few(1), KINDS.sheet, BODY.x, BODY.y, BODY.z, { v: [st.vel.x * 0.25, 0, st.vel.z * 0.25], out: 2.2, wind, ground: BODY.y });
        most = Math.max(most, BODY.s); fast = Math.max(fast, BODY.v);
    }
    bodyWas = BODY.s > 0.02 ? 1 : 0;
    TOUCH.wade = most;
    if (!most) { ringT = soundT = 0; return; }
    const k = smooth(WADE.v[0], WADE.v[1], fast);
    ringT -= dt; soundT -= dt;
    if (k > 0) seaTrail("plane", st.pos.x, st.pos.z, WADE.wake, 0.4 + 0.08 * fast, 0.25 + 0.6 * k, { v: fast });
    if (ringT <= 0 && fast > 0.4) { ringT = WADE.ring * (k > 0.3 ? 1 : 4); seaRing(st.pos.x, st.pos.z, 0.08 + 0.1 * k, 1.8, 1.6, 0.12); }
    if (soundT <= 0 && k > 0.02) { soundT = WADE.sound; noiseBurst(0.16, 0.03 + 0.14 * k * Math.min(1, most * 5), 1100 + 50 * fast); }
}
// the generated ground's own (world/biome.js), looked at again every 30 m
function wild(x, z, h) {
    if (NEAR.f === frame && Math.hypot(x - NEAR.x, z - NEAR.z) < 30) return NEAR.kind;
    const p = frame.toUnit(x, z), b = biomeAt(p[0], p[1], p[2], h, 0.05, B);
    NEAR.x = x; NEAR.z = z; NEAR.f = frame;
    return NEAR.kind = b.snow > 0.5 ? "snow" : b.beach > 0.5 ? "sand" : FAMILIES[familyAt(b)] === "arid" ? "dry" : "earth";
}
// what lies under a wheel at (x, z), its ground h m up: a name in KINDS
export function groundKind(x, z, h) {
    const S = surfaceAt(x, z);
    if (rainAt(x, h, z).k > THROW.rain) return "wet";
    if (S === SURF.paved) return "paved";
    const e = atHome() ? epicAt(x, z) : null;
    if (e) {
        const V = VIEW[e.key], G = V && V.ground, k = G && { dune: "sand", salt: "salt", dry: "dry", ash: "ash", ice: "snow" }[G.kind];
        // (ash and ice lie from some height up: below it the island is as green as the others)
        if (k && (G.from === undefined || h > G.from)) return k;
        if (S.name === "bare rock") return "rock"; if (S.name === "loose stones") return "scree";
    }
    for (const k of ["grass", "gravel", "dirt"]) if (S === SURF[k]) return k === "dirt" && !atHome() && wild(x, z, h) === "dry" ? "dry" : k;
    if (!atHome()) return wild(x, z, h);
    const is = e ? null : land.find(i => Math.hypot(i.x - x, i.z - z) < i.R * 1.5);
    if (!e && !is) return wild(x, z, h);
    return h < THROW.beach ? is && is.type === "volcanic" ? "blacksand" : "sand" : "earth";
}
// once a frame. state: the game's (out of flight what is in the air only settles); level(x, z): the water's height
export function touchFrame(dt, state, level) {
    const T = tierOf(TIERS, "touch");
    dustFrame(dt, T.cap);
    if (state !== "fly") return;
    // (put somewhere else, a respawn say: whatever it stands on now it did not come down on)
    if (_was.distanceToSquared(st.pos) > 900) { off.fill(0); due.fill(0); dry = 0; sink = 0; }
    _was.copy(st.pos);
    const V = Math.hypot(st.vel.x, st.vel.z), wind = [windV.x, windV.z], few = n => { const m = n * T.share; return Math.floor(m) + (Math.random() < m % 1 ? 1 : 0); };
    for (let i = 0; i < 3; i++) {
        const at = wheelAt(i);
        if (!at || !(WHEELS[i].comp > 0)) { off[i] += dt; due[i] = 0; continue; }
        const clear = off[i]; off[i] = 0;
        _w.copy(at); if (SP.floats > 0) _w.y -= FLOATS.drop; _w.applyQuaternion(st.q).add(st.pos);
        const h = groundAt(_w.x, _w.z); if (h < 0 || WETS[i].h > 0) continue;
        const first = clear > THROW.off && dt > 0; if (!first && V < THROW.v[0]) continue;
        const kind = groundKind(_w.x, _w.z, h), K = KINDS[kind], v = [st.vel.x * THROW.carry, 0, st.vel.z * THROW.carry], share = WHEELS[i].nose ? THROW.nose : 1;
        if (first) {
            const n = K.burst * share * Math.min(THROW.most, 1 + THROW.sink * sink) * smooth(0.5, 12, V + 4 * sink);
            dust(few(n), K, _w.x, h + 0.1, _w.z, { v, out: 1.6 + 0.5 * sink, wind, ground: h, size: 1 + 0.12 * Math.min(4, sink) });
            TOUCH.kind = kind; TOUCH.bursts++;
        }
        const k = smooth(THROW.v[0], THROW.v[1], V);
        due[i] += dt * K.roll * share * T.share * k;
        // (set down along the way rolled this frame, so that the trail has no gaps at any speed or frame rate)
        for (const n = Math.floor(due[i]); due[i] >= 1; due[i]--) { const b = n > 1 ? Math.random() * dt : 0; dust(1, K, _w.x - st.vel.x * b, h + 0.08, _w.z - st.vel.z * b, { v, out: 0.9, wind, ground: h, thick: 0.45 + 0.55 * k, size: 0.7 + 0.4 * k }); }
    }
    if (dt > 0) wading(dt, few, wind);
    // the floats, or the hull
    if (!st.afloat) dry += dt;
    else {
        if (dry > THROW.dry && dt > 0 && V > 2) {
            for (const s of SP.hull ? [0] : [1, -1]) {
                _s.set(s * FLOATS.x, SP.hull ? -0.6 : FLOATS.y, 0.2).applyQuaternion(st.q).add(st.pos);
                const h = level(_s.x, _s.z), n = KINDS.water.burst * (SP.hull ? 1.5 : 1) * Math.min(THROW.most, 1 + THROW.sink * sink);
                dust(few(n), KINDS.water, _s.x, h + 0.05, _s.z, { v: [st.vel.x * 0.4, 0.3 * sink, st.vel.z * 0.4], out: 1.8 + 0.5 * sink, wind, ground: h });
                seaRing(_s.x, _s.z, clamp(0.55 + 0.2 * sink, 0, 1.1));
            }
            TOUCH.kind = "water"; TOUCH.splashes++;
        }
        dry = 0;
    }
    // (how fast it comes down, from the frame before: the step that meets the ground has already taken some of it)
    sink = Math.max(0, -st.vel.y);
}
export { dustNow };

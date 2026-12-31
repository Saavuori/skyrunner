import { V3, clamp, smooth } from "../util.js";
import { SP } from "../progress.js";
import { KINDS, SPRAY, THROW, TIERS, WADE } from "../data/touch.js";
import { WATER } from "../data/shallows.js";
import { BODY, WETS } from "../flight/ditch.js";
import { noiseBurst, skiSound } from "../audio.js";
import { FLOATS } from "../data/sea.js";
import { VIEW } from "../data/isleview.js";
import { FAMILIES } from "../data/biomes.js";
import { SURF, groundAt, land, surfaceAt } from "../world/jobs.js";
import { epicAt } from "../world/epic.js";
import { biomeAt, familyAt } from "../world/biome.js";
import { atHome, frame } from "../world/origin.js";
import { rainAt } from "../world/daytime.js";
import { WHEELS, airHard, freshLevel, st, wheelAt, windV } from "../flight/physics.js";
import { AIR } from "./aircraft.js";
import { OTHERS, craftRound, craftStroke, wadeRound, wadeSpot } from "../render/waterline.js";
import { uCraftSun } from "../render/landlight.js";
import { OTHER_CRAFT } from "../net/craft.js";
import { skyUniforms } from "../render/sky.js";
import { dust, dustFrame, dustNow } from "../render/dust.js";
import { filmAt } from "../render/saltmirror.js";
import { DROP as BEAD, throwPuffs } from "../render/puffs.js";
import { seaRing, seaTrail } from "../render/sea.js";
import { sprayFrame, sprayNow, sprayOne, spraySend } from "../render/spray.js";
import { glassFrame } from "../render/glass.js";
import { slalomFrame } from "../render/slalom.js";
import { tierOf } from "../render/tier.js";

// ---------- what the wheels and the floats throw up ----------
// Each wheel by itself: a burst of dust as it meets the ground, more the harder it comes down, then a trail behind it for as long
// as it rolls fast; of the colour of what it rolls on. A float or a hull meeting the water throws up white, and a ring spreads
// from each. Only drawn: read from the flight's state once a frame, and nothing in the flight reads it.
const off = [0, 0, 0], due = [0, 0, 0], _w = new V3(), _s = new V3(), _was = new V3(), B = {}, NEAR = { x: 1e9, z: 0, f: null, kind: "earth" };
let sink = 0, dry = 9, braking = false;
export const TOUCH = { kind: null, bursts: 0, splashes: 0, wade: 0, spraying: 0 };   // (for the tests)
const wetWas = [0, 0, 0, 0], dropDue = [0, 0, 0, 0], sheetDue = [0, 0, 0, 0], mistDue = [0, 0, 0, 0], plumeDue = [0, 0, 0, 0], DROP = [0.95, 0.98, 1], _d = new V3();
let ringT = 0, soundT = 0, bodyWas = 0, bodyDue = 0;
// the main wheels as render/slalom.js takes them
const SKI = [0, 1].map(() => ({ on: 0, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0 }));
function skiing(dt, level) {
    for (let i = 0; i < 2; i++) {
        const W = WETS[i], q = SKI[i], wet = dt > 0 && W.h > 0.004;
        if (wet) { q.x = W.x; q.y = W.y; q.z = W.z; q.h = W.h; }
        else { _w.copy(wheelAt(i)).applyQuaternion(st.q).add(st.pos); q.x = _w.x; q.z = _w.z; q.y = level(_w.x, _w.z); q.h = 0; }
        // (kept a moment through a skip off the top of a wave)
        q.on = wet ? smooth(8, 20, W.v) * smooth(0.004, 0.035, W.h) * 0.6 + 0.4 * smooth(8, 20, W.v) : Math.max(0, q.on - dt * 12);
        q.vx = st.vel.x; q.vz = st.vel.z;
    }
    return SKI;
}
// n drops from (x, y, z), going (vx, vz), `out` m/s every way and up to `up` upward; deep: 0 a film, 1 a sheet. In three lots
// that keep less and less of the way, so that they spread out behind and fall back
function drops(n, x, y, z, vx, vz, out, up, deep) {
    for (const [part, keep] of [[0.4, 1.15], [0.35, 0.75], [0.25, 0.35]]) {
        const m = Math.round(n * part);
        if (m > 0) throwPuffs(m, _s.set(x, y + 0.04, z), { kind: BEAD, v: _d.set(vx * keep, 0, vz * keep), out, up: [up * 0.2, up * (1.4 - 0.4 * keep)], wide: 0.22, size: [0.022, 0.038 + 0.022 * deep], grow: [0, 0.02], life: [0.35, 0.6 + 0.09 * up], hold: 0.35, fall: 9.8, color: DROP, tint: 0.04, alpha: 0.95, wind: 0.15 });
    }
}
const rand = (a, b) => a + (b - a) * Math.random();
// the drops and sheets one wheel throws in dt s. d: its depth as a share of the one the water takes hold at; k: how much by its
// speed (0 to 1); share: of the numbers, by the graphics
function wheelSpray(i, W, dt, d, k, share) {
    const P = SPRAY, Vx = st.vel.x, Vz = st.vel.z, V = Math.hypot(Vx, Vz) || 1, ax = Vx / V, az = Vz / V, px = -az, pz = ax;
    const deep = Math.min(1.3, d), much = k * (P.kiss + (1 - P.kiss) * Math.min(1, d)), wall = smooth(P.wall - 0.15, P.wall + 0.25, d);
    // (the wheel's own side throws the more: right wheel right)
    const own = i === 0 ? 1 : i === 1 ? -1 : 0;
    dropDue[i] += dt * P.drops * much * share;
    for (; dropDue[i] >= 1; dropDue[i]--) {
        const ago = Math.random() * dt, tail = Math.random() < 0.3, side = !own ? (Math.random() < 0.5 ? -1 : 1) : Math.random() < 0.72 ? own : -own;
        const out = tail ? rand(-0.8, 0.8) : side * (P.fan.out[0] + P.fan.out[1] * V * (0.35 + 0.65 * deep)) * rand(0.45, 1);
        const up = tail ? (P.tail.up[0] + P.tail.up[1] * deep * k) * rand(0.45, 1) : (P.fan.up[0] + P.fan.up[1] * deep * k) * rand(0.35, 1);
        const keep = tail ? rand(P.tail.keep[0], P.tail.keep[1]) : rand(P.fan.keep[0], P.fan.keep[1]);
        sprayOne(W.x - Vx * ago + px * out * ago - ax * 0.15, W.y + 0.03, W.z - Vz * ago + pz * out * ago - az * 0.15, Vx * keep + px * out, up, Vz * keep + pz * out,
            rand(P.drop[0], P.drop[1]) * (0.8 + 0.4 * deep), 0.004, rand(P.life[0], P.life[1]) * (0.7 + 0.4 * deep), P.hold, 0.95, false, W.y, ago);
    }
    sheetDue[i] += dt * P.sheets * much * (0.4 + 0.6 * Math.min(1, d) + wall) * share;
    for (; sheetDue[i] >= 1; sheetDue[i]--) {
        const ago = Math.random() * dt, side = !own ? (Math.random() < 0.5 ? -1 : 1) : Math.random() < 0.75 ? own : -own, tail = Math.random() < 0.3;
        const out = tail ? rand(-0.5, 0.5) : side * (P.fan.out[0] + P.fan.out[1] * V * deep) * rand(0.3, 0.8);
        const up = (tail ? P.tail.up[0] + P.tail.up[1] * deep : P.fan.up[0] * 0.6 + P.fan.up[1] * deep) * k * rand(0.3, 0.75) * (1 + 0.5 * wall), keep = rand(P.tail.keep[0], P.fan.keep[1]);
        sprayOne(W.x - Vx * ago - ax * 0.25, W.y + 0.04, W.z - Vz * ago - az * 0.25, Vx * keep + px * out, up, Vz * keep + pz * out,
            P.sheet[0] * rand(0.7, 1.3), (P.sheet[1] - P.sheet[0]) * (0.4 + deep) * (1 + wall), rand(P.life[0], P.life[1]) * (0.6 + 0.4 * deep), P.hold * 1.6, 0.4 + 0.25 * Math.min(1, d) + 0.25 * wall, true, W.y, ago);
    }
    // the plume: the body of the throw, clumps torn off it from the wheel's own side, each on its own arc
    const M3 = P.plume;
    // (a kiss throws a small feather, deep in a great one)
    plumeDue[i] += dt * M3.rate * k * (0.08 + 0.92 * Math.min(1, d) ** 1.6) * share * (own ? 1 : 0);
    for (; plumeDue[i] >= 1; plumeDue[i]--) {
        const ago = Math.random() * dt, a = (M3.angle[0] + (M3.angle[1] - M3.angle[0]) * Math.random()) * Math.PI / 180, rr = Math.random();
        const u = Math.min(M3.speed[2], M3.speed[0] + M3.speed[1] * W.h) * (0.4 + 0.6 * Math.sqrt(rr)), up = u * Math.sin(a), out = own * u * Math.cos(a) * M3.wide * rand(0.75, 1.15), keep = rand(0.74, 0.86);
        sprayOne(W.x - Vx * ago + px * out * ago, W.y + 0.05, W.z - Vz * ago + pz * out * ago, Vx * keep + px * out, up, Vz * keep + pz * out,
            M3.size[0] * rand(0.6, 1.3) * (0.5 + 0.6 * Math.min(1, d)), M3.size[1] * rand(0.6, 1.4) * (0.3 + 0.8 * Math.min(1.2, d)), rand(M3.life[0], M3.life[1]), P.hold, M3.thick * rand(0.6, 1.2) * (0.6 + 0.6 * Math.min(1, d)), true, W.y, ago);
    }
    // mist: what is torn finest hangs in the air behind and is left there
    const M_ = P.mist;
    mistDue[i] += dt * M_.rate * much * (0.3 + 0.7 * Math.min(1, d) + wall) * share;
    for (; mistDue[i] >= 1; mistDue[i]--) {
        const ago = Math.random() * dt;
        sprayOne(W.x - Vx * ago - ax * 0.6, W.y + rand(0.15, 0.4 + 0.5 * deep), W.z - Vz * ago - az * 0.6, Vx * rand(0.15, 0.35) + px * rand(-1.5, 1.5), rand(0.3, 1.2 + deep), Vz * rand(0.15, 0.35) + pz * rand(-1.5, 1.5),
            M_.size[0] * rand(0.7, 1.3), (M_.size[1] - M_.size[0]) * (0.5 + deep), rand(M_.life[0], M_.life[1]), 1.4, M_.thick * (0.5 + Math.min(1, d)), false, W.y, ago, M_.bear);
    }
}
// what a wheeled aeroplane's wheels and belly throw up in the water (flight/ditch.js says what they meet): the spray
// (render/spray.js) from a kiss to a wall of water, foam behind (two lines when they ski), rings, the hiss and the splashes
function wading(dt, share, few) {
    let most = 0, fast = 0, carried = 0, depth = 0;
    const hold = WATER.ski.warn;
    for (let i = 0; i < 4; i++) {
        const W = WETS[i];
        if (!(W.h > 0.004)) { wetWas[i] = 0; continue; }
        const k = smooth(WADE.v[0], WADE.v[1], W.v), d = W.deep / hold;
        if (!wetWas[i] && k > 0) {
            for (let n = few(80 * k * (0.3 + 0.7 * Math.min(1, d))); n > 0; n--) {
                const a = Math.random() * 6.283, o = rand(0.4, 1.5 + 0.06 * W.v);
                sprayOne(W.x, W.y + 0.03, W.z, st.vel.x * rand(0.3, 0.75) + Math.cos(a) * o, rand(0.6, 2 + 3 * Math.min(1, d)), st.vel.z * rand(0.3, 0.75) + Math.sin(a) * o, rand(SPRAY.drop[0], SPRAY.drop[1]), 0.004, rand(0.3, 0.7), SPRAY.hold, 0.95, false, W.y);
            }
            if (W.skim < 0.5) seaRing(W.x, W.z, 0.12 + 0.2 * k, 3.2, 1.2, 0.35); noiseBurst(0.3, 0.05 + 0.22 * k * (0.4 + Math.min(1, d)), 900 + 40 * W.v); TOUCH.splashes++;
        }
        wetWas[i] = 1;
        most = Math.max(most, W.h); fast = Math.max(fast, W.v); carried = Math.max(carried, W.skim); depth = Math.max(depth, d);
        if (k > 0) wheelSpray(i, W, dt, d, k, share);
    }
    // the belly, or the nose, in it
    if (BODY.s > 0.02 && BODY.v > 1.5) {
        const k = smooth(1.5, 14, BODY.v);
        if (!bodyWas) { drops(few(160 * k), BODY.x, BODY.y, BODY.z, st.vel.x * 0.35, st.vel.z * 0.35, 2.5 + 0.15 * BODY.v, 4 + 5 * k, 1); seaRing(BODY.x, BODY.z, 0.6, 3, 1.5, 0.25); noiseBurst(0.6, 0.15 + 0.4 * k, 600); }
        bodyDue += dt * 40 * k;
        for (; bodyDue >= 1; bodyDue--) drops(few(5), BODY.x, BODY.y, BODY.z, st.vel.x * 0.25, st.vel.z * 0.25, 2.2, 3.5 * k, 1);
        most = Math.max(most, BODY.s); fast = Math.max(fast, BODY.v);
    }
    bodyWas = BODY.s > 0.02 ? 1 : 0;
    TOUCH.wade = most;
    const k = most ? smooth(WADE.v[0], WADE.v[1], fast) : 0, deep = Math.min(1, depth), H = SPRAY.hiss;
    // the hiss of the tyres, lower and louder the deeper they go
    skiSound(k * (most ? H.gain[0] + (H.gain[1] - H.gain[0]) * deep * deep : 0), H.freq[0] + (H.freq[1] - H.freq[0]) * deep, k * H.roar * deep * deep);
    TOUCH.spraying = k * (0.25 + 0.75 * deep);
    if (!most) { ringT = soundT = 0; return; }
    ringT -= dt; soundT -= dt;
    // (a wading wheel churns the water; a skiing one's wake is render/slalom.js)
    if (k > 0 && carried < 0.5) seaTrail("plane", st.pos.x, st.pos.z, WADE.wake, 0.4 + 0.08 * fast, 0.25 + 0.6 * k, { v: fast });
    if (ringT <= 0 && fast > 0.4 && carried < 0.5) { ringT = WADE.ring * (k > 0.3 ? 1 : 4); seaRing(st.pos.x, st.pos.z, 0.08 + 0.1 * k, 1.8, 1.6, 0.12); }
    if (soundT <= 0 && k > 0.02 && carried < 0.5) { soundT = WADE.sound; noiseBurst(0.16, 0.03 + 0.14 * k * Math.min(1, most * 5), 1100 + 50 * fast); }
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
        if (V.mirror && h < V.mirror.level + 0.4 && filmAt(V.mirror, x - e.X, z - e.Z) > 0.4) return "film";
        if (k && (G.from === undefined || h > G.from)) return k;
        if (S.name === "bare rock") return "rock"; if (S.name === "loose stones") return "scree";
    }
    for (const k of ["grass", "gravel", "dirt"]) if (S === SURF[k]) return k === "dirt" && !atHome() && wild(x, z, h) === "dry" ? "dry" : k;
    if (!atHome()) return wild(x, z, h);
    const is = e ? null : land.find(i => Math.hypot(i.x - x, i.z - z) < i.R * 1.5);
    if (!e && !is) return wild(x, z, h);
    return h < THROW.beach ? is && is.type === "volcanic" ? "blacksand" : "sand" : "earth";
}
// ---------- where it stands in the water, drawn by the water (render/waterline.js) ----------
const _c = new V3(), _a = new V3(), _b = new V3();
let wadeT = 0;
function wadeDraw(dt, state, level) {
    wadeT += dt;
    const on = state === "fly" && !SP.hull && !(SP.floats > 0);
    // the water here, and how deep it stands: the wheels' own, or what was last met
    let lv = null;
    for (const W of WETS) if (W.h > 0) { lv = W.y; }
    if (BODY.s > 0) lv = BODY.y;
    // (the water's own picture of her, the tinted patch, is a wader's: a skiing one has its spray and wake)
    if (!on || lv === null || WETS[0].skim > 0.5 && WETS[0].h > 0 || WETS[1].skim > 0.5 && WETS[1].h > 0) { for (let i = 0; i < 5; i++) wadeSpot(i, 0, 0, 1, 0, 0.1, 0.1, 0, 0); wadeRound(0, 0, 0, wadeT); return; }
    const V = Math.hypot(st.vel.x, st.vel.z);
    _b.set(0, 0, -1).applyQuaternion(st.q); const l = Math.hypot(_b.x, _b.z) || 1, fx = _b.x / l, fz = _b.z / l;
    // each wheel as it is drawn: the water's own line round the tyre (a chord of it), or round the leg above it
    const gear = AIR.rig ? AIR.rig.gear : [];
    for (let i = 0; i < 3; i++) {
        const G = gear.find(g => g.side === "RLN"[i]), at = wheelAt(i);
        let r = 0.3, bottom;
        if (G) { G.wheel.getWorldPosition(_c); r = G.r * (G.wheel.scale.x || 1); bottom = _c.y - r; }
        else if (at) { _c.copy(at).applyQuaternion(st.q).add(st.pos); bottom = _c.y + 0.12; }
        const h = at && st.gear >= 0.5 ? (level(_c.x, _c.z) - bottom) * (1 - WETS[i].skim * (WETS[i].h > 0 ? 1 : 0)) : 0;
        if (!(h > 0.01)) { wadeSpot(i, 0, 0, 1, 0, 0.1, 0.1, 0, 0); continue; }
        const half = h < 2 * r ? Math.sqrt(h * (2 * r - h)) : 0.07;
        wadeSpot(i, _c.x, _c.z, fx, fz, Math.max(0.07, half), 0.06 + 0.12 * r, Math.min(1, h * 12), V, Math.min(h, 2 * r));
    }
    // the belly, the nose or the tail, floating or dug in: a line round what is in the water
    for (const [i, z, len, wid] of [[3, -1, 2.3, 0.6], [4, -3, 0.8, 0.45]]) {
        _c.set(0, -0.55, z).applyQuaternion(st.q).add(st.pos);
        const k = smooth(0, 0.15, level(_c.x, _c.z) - _c.y);
        wadeSpot(i, _c.x, _c.z, fx, fz, len, wid, k, V, 0.3 * k);
    }
    let span = 5;
    for (const [why, p] of airHard()) if (why === "Wingtip strike" && p.x > 0) span = p.x * SP.span;
    wadeRound(st.pos.x, st.pos.z, span + 6, wadeT);
}
// ---------- the aeroplanes' shadows on the water (render/waterline.js craftShadow) ----------
// h m over the water: none past 150 m, paler and softer on the way there
const shadowK = (h, sun) => (1 - smooth(60, 150, h)) / (1 + h / 300) * smooth(0.06, 0.22, sun.y);
const soft = h => 0.1 + h * 0.02;
// a point of an aeroplane (its own frame, at pos, turned q) laid along the sun's rays onto the water at lv
function cast(x, y, z, pos, q, sun, lv, out) {
    out.set(x, y, z).applyQuaternion(q).add(pos);
    const up = Math.max(0, out.y - lv);
    out.x -= sun.x / sun.y * up; out.z -= sun.z / sun.y * up;
    return out;
}
// the water under the shadow of an aeroplane at pos, and how high it is over it
function under(pos, sun, level) {
    const run = Math.max(0, pos.y - level(pos.x, pos.z)) / Math.max(sun.y, 0.06), lv = level(pos.x - sun.x * run, pos.z - sun.z * run);
    return { lv, h: Math.max(0, pos.y - lv) };
}
const _p = new V3();
function craftShadows(state, level) {
    const sun = skyUniforms.uSun.value;
    let mine = 0, mx = 0, mz = 0;
    if (state !== "hangar") {
        const { lv, h } = under(st.pos, sun, level), k = h < 150 ? shadowK(h, sun) * uCraftSun.value : 0;
        if (k > 0.01) {
            let span = 5, wingY = 0.7, wingZ = -0.5, nose = -3.4, tail = 3.9;
            for (const [why, p] of airHard()) {
                if (why === "Wingtip strike" && p.x > 0) { span = p.x * SP.span; wingY = p.y; wingZ = p.z; }
                nose = Math.min(nose, p.z); tail = Math.max(tail, p.z);
            }
            const strokes = [[0, 0, nose, 0, 0.2, tail, 0.55], [-span, wingY, wingZ, span, wingY, wingZ, Math.max(0.5, span * 0.14)], [-span * 0.34, 0.2, tail - 0.3, span * 0.34, 0.2, tail - 0.3, Math.max(0.28, span * 0.07)]];
            strokes.forEach(([ax, ay, az, bx, by, bz, r], i) => {
                cast(ax, ay, az, st.pos, st.q, sun, lv, _p); const x = _p.x, z = _p.z;
                cast(bx, by, bz, st.pos, st.q, sun, lv, _p);
                craftStroke(i, x, z, _p.x, _p.z, r, soft(h), k);
            });
            cast(0, 0, 0, st.pos, st.q, sun, lv, _p); mx = _p.x; mz = _p.z; mine = Math.max(span, tail) + soft(h) + 3;
        }
    }
    let n = 0;
    for (const o of OTHER_CRAFT) {
        if (n === OTHERS) break;
        const { lv, h } = under(o.pos, sun, level), k = h < 150 ? shadowK(h, sun) * o.k : 0;
        if (!(k > 0.01)) continue;
        const half = 5.1 * o.span, i = 3 + 2 * n++;
        for (const [j, ax, ay, az, bx, by, bz, r] of [[0, 0, 0, -3.4, 0, 0.2, 3.9, 0.6], [1, -half, 0.7, -0.5, half, 0.7, -0.5, Math.max(0.55, half * 0.15)]]) {
            cast(ax, ay, az, o.pos, o.q, sun, lv, _p); const x = _p.x, z = _p.z;
            cast(bx, by, bz, o.pos, o.q, sun, lv, _p);
            craftStroke(i + j, x, z, _p.x, _p.z, r, soft(h), k);
        }
    }
    for (let i = n; i < OTHERS; i++) for (let j = 0; j < 2; j++) craftStroke(3 + 2 * i + j, 0, 0, 0, 0, 0, 0, 0);
    craftRound(mx, mz, mine, n);
}
// once a frame. state: the game's (out of flight what is in the air only settles); level(x, z): the water's height
export function touchFrame(dt, state, level) {
    const T = tierOf(TIERS, "touch");
    dustFrame(dt, T.cap);
    sprayFrame(dt, T.spray, st.vel);
    wadeDraw(dt, state, level);
    craftShadows(state, level);
    if (state !== "fly") { skiSound(0, 1000); glassFrame(dt, 0, 0, T.share); return; }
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
        // (a braked wheel tears up more of a loose surface)
        due[i] += dt * K.roll * share * T.share * k * (st.brake && !WHEELS[i].nose && kind !== "paved" ? 2 : 1);
        // (set down along the way rolled this frame, so that the trail has no gaps at any speed or frame rate)
        for (const n = Math.floor(due[i]); due[i] >= 1; due[i]--) { const b = n > 1 ? Math.random() * dt : 0; dust(1, K, _w.x - st.vel.x * b, h + 0.08, _w.z - st.vel.z * b, { v, out: 0.9, wind, ground: h, thick: 0.45 + 0.55 * k, size: 0.7 + 0.4 * k }); }
    }
    // the tyres' short chirp as the brakes bite on tarmac
    const bite = st.brake && st.wheels > 0 && V > 8;
    if (bite && !braking && dt > 0 && groundKind(st.pos.x, st.pos.z, groundAt(st.pos.x, st.pos.z)) === "paved") noiseBurst(0.18, 0.09, 3400);
    braking = bite;
    TOUCH.spraying = 0;
    if (dt > 0) { wading(dt, T.share, few); spraySend(); }
    else skiSound(0, 1000);
    if (!SP.hull && !(SP.floats > 0)) slalomFrame(dt, skiing(dt, level), level);
    glassFrame(dt, TOUCH.spraying, V, T.share);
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
export { dustNow, sprayNow };

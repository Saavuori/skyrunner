// ---------- challenges: the rules ----------
// What each kind of challenge (src/data/challenges.js) scores, apart from how it is flown (src/run.js), drawn
// (src/render/course.js) and shown (src/ui/challenges.js). Pure: no DOM, no three.js. A run is fed once every fixed
// physics step, so the same flight gives the same points at any frame rate. A course is given in its island's own frame;
// resolve() puts it where the island is.
//
// A step: { t: seconds since the start, dt: the step, p: { x, y, z } now, prev: before it, vel, fwd: the way the nose
// points (x, z), wheels: how many are down, impact: the hardest sink onto them lately (m/s), drift: the sideways slide as
// they met (m/s), h: the lowest wheel's height over the water (m), Infinity over land, wade: how deep the wheels are in it (m) }
//
// A result: { points, medal, measure: the thing done in its own words ("4 m from the line"), parts: [{ label, points (or
// null), of }], note }
import { MAX, MEDALS, challenge } from "./data/challenges.js";
import { crossed } from "./finds.js";
import { dcos, dsin, hypot } from "./world/dmath.js";

const RAD = 3.141592653589793 / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const share = (v, full, zero) => clamp((zero - v) / (zero - full), 0, 1);
export const medal = points => points >= MEDALS.gold ? "gold" : points >= MEDALS.silver ? "silver" : points >= MEDALS.bronze ? "bronze" : "";
// the next medal above these points, and how many are missing: null above gold
export function nextMedal(points) {
    for (const k of ["bronze", "silver", "gold"]) if (points < MEDALS[k]) return { medal: k, by: MEDALS[k] - points };
    return null;
}
const result = (points, measure, parts, note = "", won = null) => { const p = Math.round(clamp(points, 0, MAX)); return { points: p, medal: won === null ? medal(p) : won, measure, parts, note }; };
// the medal for these points when some need more than points (the spot landing, the line's)
export function medalWith(points, has, needs) { let won = ""; for (const k of ["bronze", "silver", "gold"]) if (points >= MEDALS[k] && has >= needs[k]) won = k; return won; }
const metres = v => `${Math.round(v).toLocaleString("en-US")} m`;

// a line through the given points, smoothed (Catmull-Rom), as short pieces with the distance along them
export function smoothLine(pts, per = 24) {
    const out = [], at = i => pts[clamp(i, 0, pts.length - 1)];
    for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < per; j++) {
        const t = j / per, t2 = t * t, t3 = t2 * t, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
        out.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
    }
    out.push(pts[pts.length - 1].slice());
    let s = 0;
    return out.map((p, i) => ({ x: p[0], z: p[1], s: i ? (s += hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1])) : 0 }));
}
// the point `s` m along a smoothed line, and the way it runs there
export function lineAt(L, s) {
    let i = 1; while (i < L.length - 1 && L[i].s < s) i++;
    const a = L[i - 1], b = L[i], d = b.s - a.s || 1, k = (s - a.s) / d;
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, dx: (b.x - a.x) / d, dz: (b.z - a.z) / d };
}

// the course where its island is now. isle: { D, X, Z, places } (world/epic.js), or anything shaped like it
export function resolve(C, isle) {
    const at = p => [isle.X + p[0], isle.Z + p[1]], way = hdg => ({ x: dsin(hdg * RAD), z: -dcos(hdg * RAD) });
    const G = { C, isle };
    if (C.kind === "spot") {
        const pl = isle.places[isle.D.places.findIndex(p => p.key === C.strip)], rw = pl.rw, dx = rw.dx * C.sense, dz = rw.dz * C.sense;
        // the painted line, square across the runway
        const t = -rw.len / 2 + C.line, y = d => rw.elev + (rw.slope || 0) * clamp(d * C.sense, -rw.len / 2, rw.len / 2);
        Object.assign(G, { strip: pl, rw, dir: { x: dx, z: dz }, mark: { x: rw.x + dx * t, z: rw.z + dz * t, y: y(t) } });
        const b = C.start.back;
        G.start = { x: G.mark.x - dx * b, z: G.mark.z - dz * b, y: rw.elev + C.start.up, dir: G.dir, speed: C.start.speed, throttle: C.start.throttle, flaps: C.start.flaps, down: C.start.up / b };
    } else if (C.kind === "gates") {
        G.gates = C.gates.map(g => { const [x, z] = at(g.at); return { x, z, hdg: g.hdg, w: g.w, y: g.y }; });
        const [x, z] = at(C.start.at);
        G.start = { x, z, y: C.start.y, dir: way(C.start.hdg), speed: C.start.speed, throttle: C.start.throttle, down: 0 };
    } else {
        G.line = smoothLine(C.line.map(at));
        G.len = G.line[G.line.length - 1].s;
        const a = lineAt(G.line, 0);
        G.start = { x: a.x - a.dx * C.start.back, z: a.z - a.dz * C.start.back, y: C.start.y, dir: { x: a.dx, z: a.dz }, speed: C.start.speed, throttle: C.start.throttle, down: 0 };
    }
    return G;
}

// ---------- spot landing ----------
// how long after the first touch the sink and drift are still taken, how long the roll is watched, and the speed it ends at
const WINDOW = 0.35, ROLL = 5, SLOW = 12;
function spot(G) {
    const C = G.C, { rw, dir, mark } = G, S = C.score;
    let touch = null, off = false, done = null;
    const along = p => (p.x - mark.x) * dir.x + (p.z - mark.z) * dir.z;
    // on the runway, and metres off its middle
    const on = p => { const a = (p.x - rw.x) * dir.x + (p.z - rw.z) * dir.z, c = Math.abs((p.x - rw.x) * -dir.z + (p.z - rw.z) * dir.x); return { c, in: Math.abs(a) < rw.len / 2 && c < rw.hw }; };
    const where = () => { const d = Math.abs(touch.d); return d < 1 ? "On the line" : `${d < 10 ? d.toFixed(1) : Math.round(d)} m ${touch.d < 0 ? "short of" : "past"} the line`; };
    // the line's points d metres from it
    const lineAt_ = d => { const L = S.line; if (d <= L[0][0]) return L[0][1]; for (let i = 1; i < L.length; i++) if (d <= L[i][0]) { const [a, p] = L[i - 1], [b, q] = L[i]; return p + (q - p) * (d - a) / (b - a); } return 0; };
    function worth() {
        const d = Math.abs(touch.d), line = Math.round(lineAt_(d)), soft = Math.round(S.soft[0] * share(touch.sink, S.soft[1], S.soft[2]));
        const [most, dr, nose, side] = S.straight, straight = Math.round(most * (0.5 * share(touch.drift, ...dr) + 0.25 * share(touch.nose, ...nose) + 0.25 * share(touch.side, ...side)));
        // (far from the line, the rest counts only in part)
        const share_ = Math.min(1, line / S.near), rest = Math.round((soft + straight) * share_), total = Math.round((line + rest) * (off ? C.off : 1));
        const parts = [
            { label: where(), points: line, of: S.line[0][1] },
            { label: `${touch.sink.toFixed(1)} m/s sink`, points: soft, of: S.soft[0] },
            { label: "Straight", points: straight, of: S.straight[0] },
        ];
        if (share_ < 1) parts.push({ label: "Far from the line", points: rest - soft - straight, of: 0 });
        if (off) parts.push({ label: "Off the runway", points: total - line - rest, of: 0 });
        return { total, parts, line };
    }
    const finish = () => {
        const w = worth(), won = medalWith(w.total, w.line, S.needs);
        return done = result(w.total, where(), w.parts, won !== medal(w.total) ? "Come nearer the line for a medal to match." : "", won);
    };
    return {
        get done() { return done; }, get touch() { return touch; },
        step(s) {
            if (done) return done;
            const V = hypot(s.vel.x, s.vel.z);
            if (!touch) {
                if (s.wheels > 0) {
                    const q = on(s.p), fl = hypot(s.fwd.x, s.fwd.z) || 1, cos = V > 1 ? clamp((s.fwd.x * s.vel.x + s.fwd.z * s.vel.z) / (fl * V), -1, 1) : 1;
                    touch = { t: s.t, d: along(s.p), side: q.c, nose: Math.acos(cos) / RAD, sink: s.impact, drift: s.drift };
                    off = !q.in;
                } else if (along(s.p) > rw.len + 100) done = result(0, "No landing", [], "You flew past the runway.");
                else if (s.t > C.limit) done = result(0, "No landing", [], "Out of time.");
                return done;
            }
            const since = s.t - touch.t;
            if (since <= WINDOW) { touch.sink = Math.max(touch.sink, s.impact); touch.drift = Math.max(touch.drift, s.drift); }
            if (s.wheels > 0 && !on(s.p).in) off = true;
            if (since > WINDOW && (V < SLOW || since > ROLL || s.t > C.limit)) finish();
            return done;
        },
        crash(why) {
            if (done) return done;
            return done = result(0, why, [], touch ? `The touchdown would have been worth ${worth().total}.` : "");
        },
        hud(s) {
            if (touch) return { main: where(), sub: "" };
            return { main: metres(Math.max(0, -along(s.p))), sub: "to the line" };
        },
    };
}

// ---------- gate run ----------
function gates(G) {
    const C = G.C, n = G.gates.length, [fast, slow] = C.time, got = [];
    let next = 0, passed = 0, done = null;
    const early = why => done = result(passed * C.each, `${passed} of ${n} gates`, [{ label: `${passed} of ${n} gates`, points: passed * C.each, of: 0 }], why);
    return {
        get done() { return done; }, got, get next() { return next; },
        step(s) {
            if (done) return done;
            const g = G.gates[next], c = crossed(g.x, g.z, g.hdg, s.prev, s.p);
            if (c && c.forward) {
                const ok = c.side >= -g.w && c.side <= g.w && c.y >= g.y[0] && c.y <= g.y[1];
                got[next] = ok; if (ok) passed++;
                if (++next === n) {
                    const T = s.t - (1 - c.t) * s.dt, miss = n - passed, total = T + miss * C.miss;
                    const time = Math.round(MAX * share(T, fast, slow)), pts = passed ? Math.round(MAX * share(total, fast, slow)) : 0;
                    const parts = [{ label: `${T.toFixed(1)} s`, points: time, of: MAX }];
                    if (miss) parts.push({ label: `${miss} missed, +${miss * C.miss} s`, points: pts - time, of: 0 });
                    done = result(pts, `${total.toFixed(1)} s`, parts, `${passed} of ${n} gates.`);
                }
            } else if (s.t > C.limit) early("Out of time.");
            return done;
        },
        crash(why) { return done || early(`${why}.`); },
        hud(s) { return { main: `${s.t.toFixed(1)} s`, sub: `gate ${Math.min(n, next + 1)} of ${n}${next - passed ? `, ${next - passed} missed` : ""}` }; },
    };
}

// ---------- sea skimmer ----------
function skim(G) {
    const C = G.C, L = G.line, R = C.rate, D = C.deep;
    let pts = 0, far = 0, run = 0, longest = 0, skied = 0, off = 0, deepRun = 0, depth = 0, star = false, i = 1, done = null, mult = 1, scoring = false, boost = 0, passed = 0;
    const N = C.narrows, through = [];
    const finish = note => done = result(pts, `${metres(skied)} on the water`, [
        { label: `${metres(skied)} skied, ${metres(longest)} unbroken`, points: Math.round(pts) - (star ? D.bonus : 0), of: MAX },
        { label: `${passed} of ${N.at.length} narrows`, points: null, of: 0 },
        ...(star ? [{ label: "★ deep but alive", points: D.bonus, of: D.bonus }] : []),
    ], note);
    // where p is along the line and how far off it, looked for round where it was last
    function where(p) {
        let near = 1e18, at = 0, k = i;
        for (let j = Math.max(1, i - 4); j < Math.min(L.length, i + 30); j++) {
            const a = L[j - 1], b = L[j], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / l, 0, 1), ex = p.x - a.x - dx * t, ez = p.z - a.z - dz * t, d = ex * ex + ez * ez;
            if (d < near) { near = d; at = a.s + (b.s - a.s) * t; k = j; }
        }
        i = k;
        return { s: at, off: Math.sqrt(near) };
    }
    return {
        get done() { return done; }, get mult() { return mult; }, get far() { return far; }, get scoring() { return scoring; }, get points() { return pts; }, get star() { return star; }, through, get passed() { return passed; },
        step(s) {
            if (done) return done;
            const q = where(s.p), ds = clamp(q.s - far, 0, 2), was = far;
            far = Math.max(far, q.s);
            // past a pair of buoys: between them and low enough?
            const n = through.length;
            if (n < N.at.length && was < N.at[n] && far >= N.at[n]) { const ok = q.off <= N.w && s.h < N.under; through.push(ok); if (ok) { passed++; boost = N.at[n] + N.for; } }
            const near = q.off <= C.wide && q.s > 0, deep = s.wade || 0, on = near && deep > 0;
            // (the depth as it is felt, over about a third of a second: waves do not break it)
            depth += (deep - depth) * Math.min(1, s.dt * 3);
            // (a skip off the top of a wave does not break the run)
            if (on) off = 0; else { off += s.dt; deepRun = 0; if (off > R.gap) { run = 0; mult = 1; } }
            scoring = on || near && s.h < C.under;
            if (on) {
                run += ds; skied += ds; longest = Math.max(longest, run);
                mult = 1 + (R.mult - 1) * Math.min(1, run / R.grow);
                pts = Math.min(MAX, pts + ds * R.base * mult * (far < boost ? 2 : 1));
                deepRun = depth >= D.from ? deepRun + ds : 0;
                if (!star && deepRun >= D.for) { star = true; pts = Math.min(MAX, pts + D.bonus); }
            } else if (scoring) pts = Math.min(MAX, pts + ds * R.base * R.low);
            if (far >= G.len - 1) finish("");
            else if (s.t > C.limit) finish("Out of time.");
            return done;
        },
        crash() { return done || finish("She went in. You keep what you had."); },
        hud() { return { main: `${Math.round(pts)}`, sub: scoring ? `${run > 0 ? `×${mult.toFixed(1)}` : "touch the water"}${far < boost ? " ×2" : ""}${star ? " ★" : ""}` : far >= G.len - 1 ? "" : "Get down to the water" }; },
    };
}
const KINDS = { spot, gates, skim };
// a new run of the course G (resolve())
export const makeRun = G => KINDS[G.C.kind](G);
export { challenge };

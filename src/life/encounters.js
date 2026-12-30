// ---------- the director: meetings brought to the pilot's own way ----------
// Herds placed at fixed spots are missed: players turn, climb, fly valleys. So, besides those, some groups wait out of the
// world, and while one flies the director sets one down beside the way the aircraft is going: ahead and to the side, in the
// open, where it will be seen from the pilot's seat, and only where nobody can see it appear. Well behind, it goes back.
// Behaviour only, no drawing and no DOM: it moves the herds of life/herds.js (W.pool, W.summon, W.release). This is life,
// not geography: nothing is saved, and every flight differs (the seed is the flight's).
// Positions are from the island's middle, as the herds'; headings turn from south (+z) towards east (+x).
import { ENCOUNTERS as E } from "../data/encounters.js";
import { SEEN } from "../data/creatures.js";
import { rng } from "../world/dmath.js";

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
// how much larger than life a kind is drawn d m off (data/creatures.js SEEN.small; the great ones count as they are)
const grown = (species, d) => { const S = SEEN.small; if (!S.kinds.includes(species)) return 1; const q = clamp((d - S.from) / (S.to - S.from), 0, 1); return 1 + (S.most - 1) * q * q * (3 - 2 * q); };

// ----- other kinds of meeting (birds, the sea): plug-ins -----
// plug: { id, start(P, key) }. When a meeting is due the director may give the turn to one (never twice running, unless the herds are overdue): start it
// there and then and return true, or return false and the herds take the turn. P as step() has it.
export const PLUGS = new Map();
export const plugMeeting = plug => { PLUGS.set(plug.id, plug); };

// ground(x, z) and woods(x, z): what can hide an animal; dry(x, z): could one stand there at all; places: [[x, z, type], ...], the open ground known so far (it may grow)
export function makeEncounters(W, key, { ground, woods, dry = () => false, places }, { seed = 1, tier = "high" } = {}) {
    const kinds = E.isles[key]; if (!kinds) return null;   // ({}: no herds here, only the plug-ins' meetings)
    const R = rng(seed ^ 0x3e7c11), between = (a, b) => a + (b - a) * R(), pick = L => L[Math.floor(R() * L.length)], most = E.most[tier] ?? E.most.high;
    const pool = [];
    for (const [species, k] of Object.entries(kinds)) for (const n of k.pool) { const H = W.pool({ species, n: Math.max(1, Math.round(n * (tier === "high" ? 1 : 0.5))) }); if (H) pool.push(H); }
    if (!pool.length && !PLUGS.size) return null;
    const M = { list: [], log: [], t: 0, next: between(...E.first), due: null, job: null, looked: 0, great: -1e9, last: {}, tick: 0, hd: null, rate: 0, pool };

    // is (x, y, z) seen from (ex, ey, ez), past the ground and the woods' crowns?
    function sees(ex, ey, ez, x, y, z) {
        const d = Math.hypot(x - ex, z - ez), n = Math.ceil(d / 20);
        for (let i = 1; i < n; i++) { const q = i / n, px = ex + (x - ex) * q, pz = ez + (z - ez) * q, ly = ey + (y - ey) * q, g = ground(px, pz); if (g > ly || (ly - g < 16 && q * d < d - 25 && woods(px, pz) > 0.4)) return false; }
        return true;
    }
    // the places by squares, so that only those within reach are gone through (the list grows as the worker finds them)
    const SQ = 250, squares = new Map(); let sorted = 0;
    function near(x, z, r) {
        for (let n = Math.min(places.length, sorted + 1500); sorted < n; sorted++) { const p = places[sorted], id = Math.floor(p[0] / SQ) * 4096 + Math.floor(p[1] / SQ); let L = squares.get(id); if (!L) squares.set(id, L = []); L.push(p); }
        const out = []; for (let i = Math.floor((x - r) / SQ); i <= Math.floor((x + r) / SQ); i++) for (let j = Math.floor((z - r) / SQ); j <= Math.floor((z + r) / SQ); j++) { const L = squares.get(i * 4096 + j); if (L) out.push(L); }
        return out;
    }
    // where the aircraft will be in t seconds, if it goes on as it is (a turn dies away)
    function ahead(P, t) {
        let x = P.x, z = P.z, hd = M.hd; const v = Math.hypot(P.vx, P.vz), n = Math.ceil(t), h = t / n;
        for (let i = 0; i < n; i++) { hd += M.rate * Math.exp(-i * h / 16) * h; x += Math.sin(hd) * v * h; z += Math.cos(hd) * v * h; }
        return { x, z, hd, y: Math.max(P.y + clamp(P.vy, -4, 4) * Math.min(t, 6), ground(x, z) + 15) };
    }
    // could it be seen now: near enough to make out, inside the picture, nothing between
    const inView = (P, x, y, z) => { const d = Math.hypot(x - P.x, z - P.z); return d < E.hidden && (d < 80 || Math.abs(wrap(Math.atan2(x - P.x, z - P.z) - M.hd)) < 1.1) && sees(P.x, P.y + 3, P.z, x, y + 2, z); };

    // ----- what comes next: never the same kind, size, doing or side twice running -----
    const other = (L, was) => { const f = L.filter(v => v !== was); return pick(f.length ? f : L); };
    function choose(agl, late) {
        const free = pool.filter(H => !H.out), names = [...new Set(free.map(H => H.id))]; if (!names.length) return null;
        // (late: any kind, or one that finds no place would hold up all the others)
        let species = late ? pick(names) : other(names, M.last.species);
        // (where meetings are to be grand: one kind at a time, in turn, the great ones first)
        if (E.grand.includes(key)) {
            // (one of them still to be met holds the kind; one passed does not)
            const on = [...M.list].reverse().find(m => !m.passed), all = Object.keys(kinds); if (on) species = on.species; else for (let i = 1; i <= all.length; i++) { const s = all[(all.indexOf(M.last.species) + i) % all.length]; if (names.includes(s)) { species = s; break; } }
            if (!names.includes(species)) return null;
        }
        const k = kinds[species], room = Math.max(...free.filter(H => H.id === species).map(H => H.max));
        const fits = k.sizes.filter(s => E.sizes[s][0] <= room && (s !== "great" || M.t - M.great > E.great) && (agl < E.crowds || Math.min(room, E.sizes[s][1]) >= E.crowd));
        let sizes = fits.filter(s => s !== M.last.size); if (!sizes.length) sizes = fits; if (!sizes.length) return null;
        let u = R() * sizes.reduce((a, s) => a + E.sizes[s][2], 0), size = sizes[0]; for (const s of sizes) { u -= E.sizes[s][2]; if (u <= 0) { size = s; break; } }
        const n = Math.min(room, Math.max(agl < E.crowds ? 1 : E.crowd, Math.round(between(E.sizes[size][0], E.sizes[size][1]))));
        const H = free.filter(h => h.id === species && h.max >= n).sort((a, b) => a.max - b.max)[0];
        return H && { H, species, size, n, doing: n === 1 ? other(["graze", "walk"], M.last.doing) : other(k.doing, M.last.doing), side: M.last.side ? -M.last.side : R() < 0.5 ? 1 : -1, types: n > 8 ? k.place.filter(t => t !== "narrow") : k.place, keep: k.side || E.side, high: !!k.high, coat: k.coats && pick(k.coats), long: W.kinds.get(species).length_m * (W.kinds.get(species).ways.scale || 1) };
    }
    // a place for it beside the way: of the open ground known, what lies ahead and to the side. How far to the side follows
    // the height over the ground there. late: nothing fitted for a while, so any open one near the way, to run into view from
    function place(P, C, late) {
        const path = []; for (let t = E.ahead[0]; t <= E.ahead[1]; t++) { const a = ahead(P, t); path.push({ t, agl: Math.max(20, a.y - ground(a.x, a.z)), ...a }); }
        const v = Math.hypot(P.vx, P.vz), keep = C.keep, far = late ? Math.max(E.wide, keep[1] + 70) : keep[1], k = between(...E.reach), turn = between(...E.angle) * Math.PI / 180, found = [];
        const mid = path[path.length >> 1], half = (E.ahead[1] - E.ahead[0]) / 2 * v + far;
        for (const L of near(mid.x, mid.z, half)) for (const [x, z, type] of L) {
            if (!C.types.includes(type) || Math.abs(x - mid.x) > half || Math.abs(z - mid.z) > half) continue;
            let a = null, d = 1e18; for (const p of path) { const q = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z); if (q < d) { d = q; a = p; } }
            if (d > far * far) continue; d = Math.sqrt(d);
            const most = Math.min(keep[1], Math.max(keep[0] + 10, a.agl * E.most_side), C.n === 1 ? Math.max(E.lone, keep[0] + 30) : 1e9), want = clamp(Math.min(a.agl * k * Math.sin(turn), most), keep[0], most);
            if (d < Math.max(keep[0], want * 0.6) || d > (late ? far : Math.min(most, want * 1.4 + 20))) continue;
            // (its own side first, and nearer to where it should be)
            const side = (x - a.x) * Math.cos(a.hd) - (z - a.z) * Math.sin(a.hd) > 0 ? 1 : -1;
            found.push({ x, z, a, side, off: d, want, most, rank: R() * 0.6 + (side === C.side ? 0 : 0.5) + Math.abs(d - want) / 100 });
        }
        // (long overdue and nothing known there: ground beside the way as it is)
        if (M.due !== null && M.t - M.due > E.rough && !C.types.includes("water")) for (let i = 0; i < 24; i++) {
            const a = path[Math.floor(R() * path.length)], want = clamp(a.agl * k * Math.sin(turn), keep[0], keep[1]), side = i % 2 ? 1 : -1, off = want * between(0.8, 1.2), x = a.x + Math.cos(a.hd) * off * side, z = a.z - Math.sin(a.hd) * off * side;
            if (dry(x, z) && woods(x, z) < 0.25) found.push({ x, z, a, side, off, want, most: keep[1], rank: 2 + R() });
        }
        found.sort((p, q) => p.rank - q.rank);
        // (the rays are the costly part: a few at a step, the best first; the rest another time)
        M.looked = found.length ? (M.looked + E.looks) % Math.min(found.length, 8 * E.looks) : 0;
        for (const { x, z, a, side, off, want, most } of found.slice(M.looked, M.looked + E.looks)) {
            const y = ground(x, z); if (a.y - y > E.under || a.y - y < (C.high ? -20 : 8)) continue;
            // (never where it would be a speck when it is met: the camera sees the ground from some 2.4 heights ahead)
            { const up = Math.max(0, a.y - y), side_ = Math.min(off, want), near_ = Math.max(up * 2.4, side_ / 1.4, 40); const far_ = Math.hypot(near_, side_, up); if (C.long * grown(C.species, far_) * 1198 / far_ < (C.n >= 6 ? E.least_group_px : E.least_px)) continue; }
            // (where they will be looked at: at the spot, or for those that come running, beside the way)
            const come = off > Math.min(most, want * 1.4 + 20), at = come ? { x: a.x + Math.cos(a.hd) * want * side, z: a.z - Math.sin(a.hd) * want * side } : { x, z }, ay = ground(at.x, at.z);
            const q = ahead(P, Math.max(1, a.t - want / Math.tan(turn) / v));
            // (on level ground or a slope that falls gently to the pilot's way, never up a wall; a crowd wants it flat)
            const off_ = Math.hypot(at.x - a.x, at.z - a.z); if (!C.high && ay - ground(a.x, a.z) > Math.max(10, off_ * 0.15)) continue;
            if (C.n >= 20 && [[30, 0], [-30, 0], [0, 30], [0, -30]].some(([dx, dz]) => Math.abs(ground(at.x + dx, at.z + dz) - ay) > 6)) continue;
            // (a tall one against the sky or water: nothing higher behind it)
            if (E.tall.includes(C.species)) { const ux = (at.x - q.x), uz = (at.z - q.z), l = Math.hypot(ux, uz) || 1; if ([60, 130, 220].some(r => ground(at.x + ux / l * r, at.z + uz / l * r) > ay + 4 + r * 0.02)) continue; }
            if (!sees(q.x, q.y + 3, q.z, at.x, ay + 1.5, at.z)) continue;
            // (never set down where its coming could be seen, nor on the way itself)
            if (inView(P, x, y, z)) continue;
            if ([1, 3, 5, 7, 9].some(s => { const p = ahead(P, s); return Math.hypot(p.x - x, p.z - z) < 30 && Math.abs(p.y - y) < 30; })) continue;
            if (W.herds.some(H => H.state !== "air" && Math.hypot(H.x - x, H.z - z) < 70)) continue;
            return { x, z, y, side, path: a.hd, t: a.t, come: come ? at : null };
        }
        return null;
    }
    function bring(P, agl) {
        const late = M.due !== null && M.t - M.due > E.overdue;
        if (PLUGS.size && (late || !M.plugged && R() < PLUGS.size / (PLUGS.size + 2)) && pick([...PLUGS.values()]).start(P, key)) { M.plugged = true; return true; }
        // (with no herd to bring, the plug-ins may take the next turn too: else birds alone would be asked once a flight)
        const C = choose(agl, late); if (!C) { if (!pool.length) M.plugged = false; return false; }
        if (M.list.reduce((s, m) => s + m.n, 0) + C.n > most) return false;
        const p = place(P, C, late); if (!p) return false;
        // (it faces across the way or along it, never all the same)
        const face = p.path + (R() < 0.5 ? Math.PI / 2 : -Math.PI / 2) * p.side + between(-0.7, 0.7);
        M.job = W.summon(C.H, { x: p.x, z: p.z, n: C.n, doing: p.come ? "graze" : C.doing, face, coat: C.coat }); M.job.next(); C.H.out = true;
        const m = { H: C.H, species: C.species, size: C.size, n: C.n, doing: p.come ? "come" : C.doing, side: p.side, x: p.x, z: p.z, come: p.come, at: M.t, ran: false, from: Math.hypot(p.x - P.x, p.z - P.z) };
        M.plugged = false; M.list.push(m); M.log.push(m); if (M.log.length > 60) M.log.shift();
        M.last = { species: C.species, size: C.size, doing: C.doing, side: p.side }; if (C.size === "great") M.great = M.t;
        return true;
    }
    // ----- a step: P the aircraft from the island's middle { x, y, z, vx, vy, vz, speed, parked }, or null; quiet: a challenge -----
    M.step = (dt, P, quiet = false) => {
        if (M.job && M.job.next().done) M.job = null;
        M.t += dt; M.tick += dt; if (M.tick < 0.25 || M.job) return; const h = M.tick; M.tick = 0;
        const v = P ? Math.hypot(P.vx, P.vz) : 0;
        if (P && v > 4) { const hd = Math.atan2(P.vx, P.vz); if (M.hd !== null) M.rate += (clamp(wrap(hd - M.hd) / h, -0.35, 0.35) - M.rate) * Math.min(1, h); M.hd = hd; }
        for (let i = M.list.length - 1; i >= 0; i--) {
            const m = M.list[i], H = m.H, x = H.x, z = H.z, d = P ? Math.hypot(P.x - x, P.z - z) : 1e9;
            // (one the aircraft has turned away from before it was met is given up at once, out of the picture, and another set)
            const off = P && M.hd !== null ? Math.abs(wrap(Math.atan2(x - P.x, z - P.z) - M.hd)) : 0;
            if (d < 320 && off < 1) m.met = true;
            if (off > 1.6) m.passed = true;
            if (P && !m.met && !M.job && M.t - m.at > 4 && d > 300 && off > 1.9) { W.release(H); M.list.splice(i, 1); M.next = Math.min(M.next, 1); continue; }
            if (!P || d > E.behind && M.t - m.at > 20 && (d > 2200 || Math.abs(wrap(Math.atan2(x - P.x, z - P.z) - M.hd)) > 1.3)) { W.release(H); M.list.splice(i, 1); continue; }
            // (startled as it comes on, so that they are running by the time it is beside them, along its way)
            if (!m.ran && M.job === null) { if (m.come) { m.ran = true; W.run(H, Math.atan2(m.come.x - x, m.come.z - z), Math.hypot(m.come.x - x, m.come.z - z) / 9 + 3); } else if (d < E.startle && M.hd !== null) { m.ran = true; W.run(H, M.hd); } }
        }
        if (!P || M.hd === null || quiet || P.parked || v < 18) return;
        const agl = P.y - Math.max(0, ground(P.x, P.z)); if (agl < 25 || agl > E.high) return;
        M.next -= h; if (M.next > 0) return;
        M.due ??= M.t;
        if (bring(P, agl)) { M.due = null; M.next = between(...(agl < E.low ? E.every.low : E.every.mid)); } else M.next = 0.25;
    };
    return M;
}

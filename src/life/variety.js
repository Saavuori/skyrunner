// How an island's herds are shared out (pure: herds.js asks once, as the island's animals are made). The island's data says
// where each kind keeps to; how they stand together is nature's: very uneven groups (many small, a few huge), new ones in the
// stretches round the old haunts, a shape and a doing to each, never its neighbour's. The numbers are data/creatures.js
// GROUPS. Deterministic: the island's own seed and the project's own stream.
import { rng } from "../world/dmath.js";
import { greenAt, woodsAt } from "../world/epic.js";
import { GROUPS, WAYS } from "../data/creatures.js";

const TAU = Math.PI * 2;

export function varied(D, C) {
    const out = { herds: D.herds || [], haunts: D.haunts }, plan = GROUPS[D.key];
    if (!plan) return out;
    const R = rng((D.seed || 1) ^ 0x7e12d), haunts = { ...D.haunts }, herds = [], taken = [];
    const between = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = a => a[Math.floor(R() * a.length)];
    // (those named for themselves stay as written: a great bull, a pale one, what comes only at dawn)
    const own = q => !plan[q.species] || q.pale || q.white || q.yawns || q.hours || q.size !== undefined;
    for (const q of D.herds || []) if (own(q)) { herds.push(q); for (const h of q.haunts || []) taken.push({ x: haunts[h].at[0], z: haunts[h].at[1] }); }

    const h0 = (x, z) => C.ground(x, z);
    // (in the open: under a forest's crowns nobody sees them)
    const open = (x, z) => woodsAt(C, x, z, h0(x, z), 1) < 0.25;
    const good = (x, z, y0, low, wide = 0, rough = 5) => {
        for (let k = -1; k < 8; k++) { const a = k / 8 * TAU, r = k < 0 ? 0 : Math.max(24, wide * 0.8); if (!open(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; }
        // (a great crowd wants dry ground all round it, not only under its middle)
        for (let r = 30; r <= wide; r += 20) for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; if (C.water(x + Math.cos(a) * r, z + Math.sin(a) * r) !== null) return false; }
        if (C.water(x, z) !== null) return false;
        const y = h0(x, z); if (y < low || Math.abs(y - y0) > 60) return false;
        for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, px = x + Math.cos(a) * 16, pz = z + Math.sin(a) * 16; if (C.water(px, pz) !== null || Math.abs(h0(px, pz) - y) > rough) return false; }
        // clear of every strip and its two ends' approaches
        return (D.places || []).every(p => { if (p.hdg === undefined) return Math.hypot(x - p.x, z - p.z) > 200; const s = Math.sin(p.hdg * Math.PI / 180), c = -Math.cos(p.hdg * Math.PI / 180), dx = x - p.x, dz = z - p.z; return Math.abs(dx * s + dz * c) > (p.len || 300) / 2 + 250 || Math.abs(dx * c - dz * s) > 90; });
    };
    let made = 0;
    const roomy = n => Math.round(20 + 2.6 * Math.sqrt(n));
    const add = (at, n, what) => { const key = `v_${made++}`; haunts[key] = { at, r: roomy(n), do: what, plain: true }; return key; };
    // a new place for a group of n in the stretches round one of the kind's haunts: from 150 m to some 3 km from its like
    function place(bases, n, low) {
        for (const apart of [190, 140, 90]) for (let i = 0; i < 90; i++) {
            const b = haunts[pick(bases)], a = R() * TAU, q = R(), d = 150 + q * q * (i < 60 ? 1100 : 2200), x = Math.round(b.at[0] + Math.cos(a) * d), z = Math.round(b.at[1] + Math.sin(a) * d);
            if (!taken.every(t => Math.hypot(t.x - x, t.z - z) > apart) || !good(x, z, h0(b.at[0], b.at[1]), low, n > 60 ? roomy(n) + 30 : 0)) continue;
            taken.push({ x, z }); return add([x, z], n, b.do === "rest" ? "rest" : "graze");
        }
        return null;
    }
    // (a herd that walks goes straight: only where the way is dry from end to end)
    const dry = (a, b) => { for (let t = 0; t <= 1; t += 0.05) if (C.water(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) !== null) return false; return true; };
    // (for a great crowd with nowhere new to go: the old place with the most open, dry ground about it)
    const roomiest = list => list.map(h => { let s = 0; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, r = 25 + 55 * (k % 3) / 2, x = haunts[h].at[0] + Math.cos(a) * r, z = haunts[h].at[1] + Math.sin(a) * r; if (open(x, z) && C.water(x, z) === null) s++; } return [s, h]; }).sort((a, b) => b[0] - a[0])[0][1];
    const last = [];
    // a doing that no group near by has
    function doing(list, at) {
        const near = last.filter(t => Math.hypot(t.x - at[0], t.z - at[1]) < 700).map(t => t.d), free = list.filter(d => !near.includes(d));
        const d = free.length ? pick(free) : pick(list); last.push({ x: at[0], z: at[1], d }); return d;
    }
    // crowds keep ahead of the usual way, one after another, where the pilot really sees them: in the open, with nothing of the
    // ground or a wood's crowns between, so that from there there is always one to see
    function beside(list) {
        const way = WAYS[D.key]; if (!way || !(D.places || []).length) return;
        const path = [[D.places[0].x, D.places[0].z], ...way], big = list.filter(q => q.varied && q.n >= 7 && !q.surf && !q.file && !q.walks && !plan[q.species].keep).sort((a, b) => b.n - a.n);
        const at = d => { for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= l) return [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l, (b[0] - a[0]) / l, (b[1] - a[1]) / l]; d -= l; } return null; };
        const sight = (p, x, z) => {
            const y = Math.max(h0(p[0], p[1]), 0) + 91, to = h0(x, z) + 2, ex = x - p[0], ez = z - p[1], n = Math.ceil(Math.hypot(ex, ez) / 16);
            for (let i = 1; i < n; i++) { const q = i / n, px = p[0] + ex * q, pz = p[1] + ez * q, ly = y + (to - y) * q, gy = h0(px, pz); if (gy > ly || ly - gy < 16 && woodsAt(C, px, pz, gy, 1) > 0.4) return false; }
            return true;
        };
        // (the great ones first and then every other place along: they are spread over the whole way)
        const spots = []; for (let d = 700; d < 6200; d += 560) spots.push(d);
        const order = spots.map((d, i) => [(i % 3) * 100 + i, d]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
        for (const d of order) {
            if (!big.length) break;
            const p = at(d - 550) || at(0), q = big[0]; let best = null, bs = -1e9;
            // (round the point ahead and to either side: open and dry, and for the striped ones green)
            for (let i = 0; i < 160; i++) {
                const ahead = at(d + (R() - 0.3) * 300); if (!ahead) continue;
                const off = (R() < 0.5 ? -1 : 1) * (15 + R() * (i < 100 ? 120 : 260)), x = Math.round(ahead[0] - ahead[3] * off), z = Math.round(ahead[1] + ahead[2] * off);
                if (!good(x, z, h0(x, z), 1.5, i < 100 ? roomy(q.n) : 0, i < 100 ? 5 : 9) || !taken.every(t => Math.hypot(t.x - x, t.z - z) > 110) || !sight(p, x, z)) continue;
                const s = (q.green ? 300 * greenAt(C, x, z) : 0) - Math.abs(off);
                if (s > bs) { bs = s; best = [x, z]; }
            }
            if (!best) continue;
            big.shift(); taken.push({ x: best[0], z: best[1] }); q.haunts = [add(best, q.n, "graze")];
            // (standing wide, so that from far off it is a band and not a speck; across the way they come from)
            q.doing = q.green ? "crescent" : ["line", "crescent", "front"][made % 3]; q.face = Math.atan2(best[0] - p[0], best[1] - p[1]);
        }
    }
    for (const [id, P] of Object.entries(plan)) {
        const all = (D.herds || []).filter(q => q.species === id && !own(q)), list = [];
        for (const [count, a, b, as] of P.groups) for (let i = 0; i < count; i++) list.push({ n: between(a, b), as });
        list.sort((a, b) => b.n - a.n);
        // (where the data says the kind wanders: as many groups as the island had herds on the move take those herds' rounds, so
        // that there are still animals walking from place to place; the great one stays where it is met)
        const walk = P.walks ? all.filter(q => q.haunts.length > 1 && !q.stay) : [];
        const base = all.length ? [...new Set(all.flatMap(q => q.haunts))] : P.near.filter(h => haunts[h]);
        if (!base.length) continue;
        // (those of the water keep to their pools and beaches: the biggest to the first written, the odd ones by them)
        const spare = P.keep ? all.slice().sort((a, b) => b.n - a.n) : base.slice(), low = P.keep ? 0.6 : 1.5;
        list.forEach((g, i) => {
            let at = null, surf;
            const does = P.does[g.as] || P.does.any;
            if (P.keep) {
                const q = spare[i];
                if (q) { at = q.haunts[0]; surf = q.surf; if (g.n > 20) haunts[at] = { ...haunts[at], r: roomy(g.n) + 6 }; }
                else at = place(base, g.n, low) || pick(base);
            } else {
                // (the old places go to the great ones and some of the small: the rest stand in the stretches between)
                if (spare.length && g.n <= 60 && (i < 3 || R() < 0.3)) at = spare.splice(Math.floor(R() * spare.length), 1)[0];
                else at = place(base, g.n, low) || (g.n > 60 ? roomiest(base) : pick(base));
                if (g.n > 20) haunts[at] = { ...haunts[at], r: Math.max(haunts[at].r, roomy(g.n)) };
                // (a crowd at a water's edge would be pushed in)
                if (g.n > 12) haunts[at] = { ...haunts[at], do: "graze" };
            }
            const d = doing(does, haunts[at].at);
            const herd = { species: id, n: g.n, haunts: [at], varied: true, as: g.as, doing: d, tints: P.tints, tight: P.tight, green: P.green };
            if (surf) herd.surf = surf;
            if (i && walk.length) { herd.haunts = [...walk.shift().haunts]; herd.walks = true; delete herd.file; }
            // (one that walks in line has somewhere to walk to)
            if (d === "file" && !P.keep) { const to = base.find(h => h !== at && haunts[h].do === "drink" && dry(haunts[at].at, haunts[h].at)) || place([at], g.n, low); if (to && dry(haunts[at].at, haunts[to].at)) { herd.haunts = [at, to]; herd.file = true; } }
            if ((all.length && all[0].stay || P.stay) && !herd.walks) herd.stay = true;
            if (all.length && all[0].leash !== undefined) herd.leash = all[0].leash;
            herds.push(herd);
        });
    }
    beside(herds);
    // (groups the island keeps in a place of their own: a glade's, or a string along a ledge)
    for (const [species, n, x, z, ax, az] of D.keeps || []) {
        const at = add([x, z], n, "graze"); haunts[at].r = 30;
        const herd = { species, n, haunts: [at], stay: true, varied: true, as: "troop", doing: ax === undefined ? "front" : "line", tints: plan[species]?.tints };
        if (ax !== undefined) Object.assign(herd, { face: Math.atan2(-az, ax), along: true });
        herds.push(herd);
    }
    return { herds, haunts };
}

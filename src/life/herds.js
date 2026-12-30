// ---------- how the great animals live: herds, and what they make of you ----------
// The behaviour, with no drawing and no DOM: src/life/creatures.js draws what this says, src/life/voices.js makes it heard,
// and the tests run it in Node. An island lists its herds, the haunts they go to and the trails between them
// (src/data/epic.js); the animals' own numbers (speeds, senses, clips) come with their art
// (assets/creatures/creatures.json), and how each kind takes things from src/data/creatures.js.
// A herd rests at a haunt (each animal by itself: grazing, looking about, moving on a few steps, drinking at the shore),
// then walks a trail to the next. An aircraft that comes near is looked at, one head after another; nearer, a herd
// bunches, turns to face it, or runs, by its nerve. The hunter walks between the herds, and they watch it. The young keep to an
// adult. The pterosaurs circle off the walls and come out to fly beside a slow aircraft; the marine reptiles lie at the
// surface and go down when they are frightened.
// No animal moves except in a clip made for moving, and at that clip's speed (±15%, the clip's rate with it), and none
// turns on the spot: so feet never slide.
// Where the animals start is seeded; what they do after that needn't be the same twice.
// Positions are from the island's middle, metres; headings turn from south (+z) towards east (+x), as the models face.
import { varied } from "./variety.js";
import { rng } from "../world/dmath.js";
import { smoothPath } from "../world/epic.js";
import { DEEP, ESCORT, HERD, SPECIES } from "../data/creatures.js";
import { makeLizards } from "./lizards.js";

const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (p, u) => p[0] + (p[1] - p[0]) * u;
const wrap = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
const D2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function makeHerds(D, C, art, { share = 1, seed = 1, herds = null } = {}) {
    // (the island's own herds are shared out as the kinds stand: variety.js; a list handed in is taken as it is)
    if (!herds) { const V = varied(D, C); herds = V.herds; D = { ...D, haunts: V.haunts }; }
    // (the lizards draw from a stream of their own, a.R: where they live the others go on as they would without them)
    const R = rng(seed ^ 0x51ab1e), RL = rng(seed ^ 0x112a2d), pick = a => a[Math.floor(R() * a.length)], between = (a, b) => a + (b - a) * R();
    const kinds = new Map(art.creatures.map(c => [c.id, { ...c, clip: Object.fromEntries(c.clips.map(k => [k.name, k])), ways: SPECIES[c.id] }]));
    const W = { agents: [], herds: [], events: [], t: 0, kinds, foot: null };
    const haunt = id => D.haunts[id], hx = id => ({ x: haunt(id).at[0], z: haunt(id).at[1], r: haunt(id).r });

    // ---------- the ground ----------
    // can an animal stand at (x, z)? Not in water deeper than `wade`, nor on ground steeper than about 30°
    const wade = 0.7;
    let over = 2.4;      // (over: the deepest a walker finds its way across)
    // (those of the sea go down into it: low is the lowest ground the herd being moved may stand on, deep how deep)
    let low = 1, sea = false, depth = wade, pool = [0.15, 0.65];
    function tune(H) {
        const S = SPECIES[H.id] || {}, out = H.q.surf && (H.at === H.q.surf || H.next === H.q.surf);
        sea = !!S.sea; depth = out ? S.deep ?? 1.6 : S.wade ?? wade; low = S.wade ? -40 : !sea ? 1 : out ? -1.6 : 0.4; pool = S.wallow ?? [0.15, 0.65]; over = out ? 2.4 : H.state === "flee" ? S.over ?? 2.4 : 2.4;
        // (a herd the director set down keeps to the shallows: a ford at the most, unless it is one that wallows)
        if (H.out && !S.wallow) { depth = Math.min(depth, 0.7); over = Math.min(over, 0.7); }
    }
    function ground(x, z) { const h = C.ground(x, z), w = C.water(x, z); return { h, deep: w === null ? sea && h < 0 ? -h : 0 : w - h }; }
    function standable(x, z, deep = depth) { const g = ground(x, z); if (g.deep > deep || g.h < low) return false; const e = 4, a = C.ground(x + e, z) - C.ground(x - e, z), b = C.ground(x, z + e) - C.ground(x, z - e); return a * a + b * b < (2 * e * 0.58) ** 2; }
    const clearLine = (x, z, hd, len) => { for (let d = 25; d <= len; d += 25) if (!standable(x + Math.sin(hd) * d, z + Math.cos(hd) * d, over)) return d - 25; return len; };
    // the spots at a drinking haunt's waterline, each with the heading to the water
    const shores = new Map();
    function shoreOf(id) {
        if (shores.has(id)) return shores.get(id);
        const H = haunt(id), out = [];
        // (where they stand in the water: places 0.15 to 0.65 m deep)
        if (H.do === "wallow") for (let i = 0; i < 900 && out.length < 40; i++) {
            const a = R() * TAU, d = Math.sqrt(R()) * H.r * 1.2, x = H.at[0] + Math.cos(a) * d, z = H.at[1] + Math.sin(a) * d, g = ground(x, z);
            if (g.deep > pool[0] && standable(x, z, pool[1]) && out.every(o => Math.hypot(o.x - x, o.z - z) > 6)) out.push({ x, z, hd: null });
        }
        else
        for (let i = 0; i < 500 && out.length < 26; i++) {
            const a = R() * TAU, d = Math.sqrt(R()) * H.r * 1.5, x = H.at[0] + Math.cos(a) * d, z = H.at[1] + Math.sin(a) * d;
            if (C.water(x, z) !== null) continue;
            for (let k = 0; k < 12; k++) { const hd = k / 12 * TAU, w = C.water(x + Math.sin(hd) * 5, z + Math.cos(hd) * 5); if (w === null) continue; if (standable(x, z) && w - C.ground(x + Math.sin(hd) * 5, z + Math.cos(hd) * 5) < 2.5 && out.every(o => Math.hypot(o.x - x, o.z - z) > 6)) out.push({ x, z, hd }); break; }
        }
        shores.set(id, out);
        return out;
    }

    // ---------- the trails ----------
    const links = new Map();
    for (const t of D.trails || []) {
        const at = t.map(p => typeof p === "string" ? haunt(p).at : p), a = t[0], b = t[t.length - 1], S = smoothPath(at.map(p => [p[0], p[1], 0, 0])), pts = [];
        for (let i = 0; i < S.n; i++) pts.push({ x: S.a[i * 5], z: S.a[i * 5 + 1] });
        for (const [f, g, p] of [[a, b, pts], [b, a, pts.slice().reverse()]]) { if (!links.has(f)) links.set(f, []); links.get(f).push({ to: g, pts: p }); }
    }
    // the way from haunt a to haunt b along the trails (the fewest of them), or straight there if none lead to it
    function way(a, b) {
        const from = new Map([[a, null]]), q = [a];
        while (q.length) { const n = q.shift(); if (n === b) break; for (const l of links.get(n) || []) if (!from.has(l.to)) { from.set(l.to, { prev: n, pts: l.pts }); q.push(l.to); } }
        if (!from.has(b)) return [hx(b)];
        let out = []; for (let n = b; from.get(n); n = from.get(n).prev) out = from.get(n).pts.concat(out);
        return out;
    }

    // ---------- one animal ----------
    function setClip(a, name, { rate = 1, from = null } = {}) {
        const c = a.k.clip[name] || a.k.clip.idle || a.k.clip.glide;
        a.rate = rate;
        if (a.clip === c) return;
        a.last = { clip: a.clip, frame: a.frame, rate: a.rate }; a.fade = 0; a.fadeS = c.fade_s || 0.4;
        a.clip = c; a.frame = from !== null ? from : c.loop ? a.R() * c.frames : 0; a.done = false;
    }
    const R0 = R;
    function animal(id, herd, x, z) {
        const k = kinds.get(id), S = k.ways.sizes, R = S ? RL : R0;
        const a = { k, id, herd, R, i: W.agents.length, coat: undefined, x, z, y: C.ground(x, z), hd: R() * TAU, pitch: 0, roll: 0, size: S ? lerp(S, R()) : (1 + (R() - 0.5) * 0.16) * (herd.q.size ?? k.ways.scale ?? 1), tone: 0.9 + R() * 0.2, clip: null, frame: 0, rate: 1, last: null, fade: 1, fadeS: 0.4, wait: R() * 6, goal: null, v: 0, plan: null, slot: { x: 0, z: 0 }, lag: R(), up: true, gaze: 0, dread: 0 };
        if (S && !herd.all.length && herd.q.n > 1) a.size = k.ways.elder;
        // (where its herd has a colour of its own, each stays near it: hue, 0 the first of the two coats, 1 the second)
        if (herd.q.hue !== undefined) a.coat = clamp(herd.q.hue + (a.lag - 0.5) * 0.35, 0, 1) * 0.99;
        if (k.ways.pale) a.coat = herd.q.pale ? 0.99 : 0;
        // (a white one: the herd list's `white`)
        if (k.ways.greys && herd.q.white) a.coat = 0.999;
        if (herd.q.varied && !S) make(a, herd);
        else {
            if (k.ways.bulls && herd.all.length % 9 === 4) a.size *= k.ways.bulls;
            if (k.ways.calves && herd.q.n > 4 && herd.all.length % 5 === 3) a.size *= k.ways.calves;
        }
        a.clip = k.clip.idle || k.clip.glide; a.frame = R() * a.clip.frames;
        // the plane it stands on: a height and two slopes, looked up now and then as it walks
        a.foot = { x, z, h: a.y, gx: 0, gz: 0, t: 0 };
        W.agents.push(a); herd.all.push(a);
        return a;
    }
    // males, females and young of different sizes (a sixth to either side), and the colour variants; the last of a mixed group
    // are its young, each by a grown one
    function make(a, H) {
        const q = H.q, i = H.all.length, n = q.n, alone = ["bull", "one", "lone", "stray", "males"].includes(q.as), r = a.R();
        a.young = !alone && n > 3 && i >= n - Math.round(n * 0.25);
        a.size *= a.young ? 0.5 + a.R() * 0.18 : alone ? 1.14 + a.R() * 0.1 : r < 0.3 ? 1.06 + a.R() * 0.1 : 0.88 + a.R() * 0.12;
        // (two variants chosen for the ground it stands on, data/creatures.js tints; the old bull is the dark one, and a white one is a find)
        const c = a.R(), two = q.tints || [0, 1], tint = q.as === "bull" || q.as === "lone" || q.as === "one" ? 2 : c > 0.996 ? 4 : c < 0.7 ? two[0] : two[1];
        if (!a.k.ways.coats && !a.k.ways.sea && !(a.k.ways.pale && q.pale)) a.coat = tint / 10;
    }
    function footing(a, force) {
        const F = a.foot, small = a.on, e = small ? a.k.length_m * a.size * 0.2 : clamp(a.k.length_m * 0.28, 1.2, 6);
        if (!force && Math.hypot(a.x - F.x, a.z - F.z) < (small ? 0.12 : a.k.ways.leash ? 2 : 0.9) && !(small && Math.abs(wrap(a.hd - F.hd)) > 0.2)) return;
        // (a lizard lies on what is under its belly from end to end, a perch too)
        if (small) {
            const s = Math.sin(a.hd), c = Math.cos(a.hd), w = e * 0.4, at = (on, off) => small(a.x + s * on + c * off, a.z + c * on - s * off), h = at(0, 0), f = at(e, 0), b = at(-e, 0), l = at(0, w), r = at(0, -w), up = clamp((f - b) / (2 * e), -0.75, 0.75), side = clamp((l - r) / (2 * w), -0.75, 0.75);
            F.gx = up * s + side * c; F.gz = up * c - side * s; F.x = a.x; F.z = a.z; F.hd = a.hd; F.h = Math.max(h, (f + b) / 2, (l + r) / 2); F.deep = 0; return;
        }
        const h = C.ground(a.x, a.z), w = C.water(a.x, a.z);
        F.gx = (C.ground(a.x + e, a.z) - C.ground(a.x - e, a.z)) / (2 * e); F.gz = (C.ground(a.x, a.z + e) - C.ground(a.x, a.z - e)) / (2 * e);
        F.x = a.x; F.z = a.z; F.h = h; F.deep = w === null ? 0 : w - h;
    }
    // where the feet are, and the body leaning with the ground
    function stand(a, dt) {
        footing(a);
        const F = a.foot, y = F.h + F.gx * (a.x - F.x) + F.gz * (a.z - F.z), k = Math.min(1, dt * 6), s = Math.sin(a.hd), c = Math.cos(a.hd), T = a.k.ways.tilt;
        a.y = Math.abs(y - a.y) > 3 || dt >= 1 ? y : a.y + (y - a.y) * Math.min(1, dt * 10);
        const up = Math.atan(F.gx * s + F.gz * c) * T, side = Math.atan(F.gx * c - F.gz * s) * T;
        a.pitch += (-clamp(up, -0.5, 0.5) - a.pitch) * k; a.roll += (clamp(side, -0.4, 0.4) - a.roll) * k;
    }
    // walk or run towards (tx, tz): the clip's own speed, a turn no tighter than the animal's, and stop on arriving.
    // hurry: 0 to walk, 1 to run; pace: what the speed should be if it can be. Returns true once there
    function go(a, tx, tz, dt, { hurry = 0, pace = null, near = 1.2, through = false } = {}) {
        const dx = tx - a.x + (a.px || 0), dz = tz - a.z + (a.pz || 0), d = Math.hypot(tx - a.x, tz - a.z), run = hurry && a.k.clip.run, c = a.k.clip[run ? "run" : "walk"], lim = run ? HERD.runOf : HERD.walkOf;
        const off = wrap(Math.atan2(dx, dz) - a.hd), rad = a.k.turn_radius_m * a.size * (run ? 1.7 : 1);
        if (!through && (d < near || (d < rad * 1.5 && Math.abs(off) > 1.2))) return true;
        const rate = clamp((pace === null ? c.speed_mps : pace) / c.speed_mps, lim[0], lim[1]) * (a.k.ways.step || 1);
        setClip(a, c.name, { rate });
        const v = c.speed_mps * rate * a.size * (a.fade < 1 && a.last && !a.last.clip.speed_mps ? a.fade : 1);
        a.v = v;
        a.hd = wrap(a.hd + clamp(off, -1, 1) * Math.min(1, v / rad * dt * 1.6));
        // round what it can't cross
        a.probe = (a.probe || 0) - dt;
        if (a.probe <= 0) { a.probe = (a.k.ways.leash && !through ? 1.2 : 0.35) + R() * 0.2; const L = 4 + v * 1.6, side = q => standable(a.x + Math.sin(a.hd + q) * L, a.z + Math.cos(a.hd + q) * L, over); a.veer = side(0) ? 0 : side(0.7) ? 1 : side(-0.7) ? -1 : 2; if (!a.mother) { if (!a.veer) a.veer = around(a, L, side); apart(a, d); } }
        if (a.veer) a.hd = wrap(a.hd + (a.veer === 2 ? 1 : a.veer) * v / rad * dt * 1.8);
        a.x += Math.sin(a.hd) * v * dt; a.z += Math.cos(a.hd) * v * dt;
        return false;
    }
    // a herd-mate in the way: go round it, by the side it isn't on (0: nothing there, or no ground to do it on)
    function around(a, L, side) {
        const s = Math.sin(a.hd), c = Math.cos(a.hd);
        for (const o of a.herd.all) {
            if (o === a || o.mother === a) continue;
            const dx = o.x - a.x, dz = o.z - a.z, on = dx * s + dz * c, off = dx * c - dz * s, w = least(a, o);
            if (on > 0 && on < L + w && Math.abs(off) < w) { const k = off > 0 ? -1 : 1; if (side(k * 0.7)) return k; }
        }
        return 0;
    }
    // two walking side by side too near each other draw apart: the place each is bound for is set over a few metres (px, pz)
    function apart(a, d) {
        a.px = a.pz = 0;
        if (d < 12) return;
        for (const o of a.herd.all) {
            if (o === a || o.mother) continue;
            const dx = a.x - o.x, dz = a.z - o.z, l = Math.hypot(dx, dz), w = least(a, o) * 1.15;
            if (l < w) { const k = (1 - l / w) * 26, e = l > 0.3 ? 1 / l : 0; a.px += e ? dx * e * k : (a.lag < o.lag ? k : -k); a.pz += e ? dz * e * k : 0; }
        }
    }
    // what it does while it stays where it is; drink: it is at the water
    function linger(a, dt) {
        a.v = 0; a.wait -= dt;
        if (a.wait > 0 && !(a.clip.loop === false && a.done)) return;
        const S = a.k.ways.still, r = R(), H = a.herd, rest = a.k.ways.tall && a.lag > 0.2 || H.q.pale || (haunt(H.at) && haunt(H.at).do === "rest");      // (the great pale one holds its head up)
        a.wait = lerp(S, R());
        const does = H.q.doing;
        // (rolling: now one, now another goes down in a cloud of its own dust; pairs toss and call at each other)
        if (a.k.ways.dusty && r < 0.05) { W.events.push({ kind: "roll", a }); return; }
        if (does === "watch" && r < 0.85) { setClip(a, "look"); return; }
        if (does === "dust" && r < 0.3 && !a.young) { setClip(a, "graze"); W.events.push({ kind: "roll", a }); return; }
        if (does === "pairs" && r < 0.45) { if (r < 0.15) say(a); else setClip(a, r < 0.3 ? "graze" : "look"); return; }
        if (does === "clump" && r < 0.7) { setClip(a, "idle"); return; }
        // (one of a grazing group keeps a lookout)
        if (does === "front" && a.lead && H.q.n > 4) { setClip(a, "look"); return; }
        if (r < (rest ? 0.12 : 0.56)) setClip(a, "graze");
        else if (r < 0.8) setClip(a, "idle");
        else if (r < 0.86) setClip(a, "look");
        else if (r < (a.k.ways.yawn ?? 0.88) && !a.mother) say(a);
        else if (!H.stay) { const s = spot(H, a); a.goal = { x: s.x, z: s.z, hd: s.hd }; }
        else setClip(a, "idle");
    }
    function say(a) { if (a.k.clip.call) { setClip(a, "call", { from: 0 }); a.wait = a.clip.seconds; W.events.push({ kind: "call", a }); } }

    // the ground a great one covers for the same clip
    const gait = k => (k.ways.scale || 1) * (k.ways.step || 1);
    // ---------- a herd ----------
    // how near two animals may stand (middle to middle), and whether (x, z) is that clear of the rest of a's herd: of where
    // each one is going, or of where it stands
    const least = (a, b, k = HERD.room) => (a.k.length_m * a.size + b.k.length_m * b.size) * k;
    const clear = (H, a, x, z, k) => H.all.every(o => { if (o === a) return true; const p = o.goal || o; return Math.hypot(p.x - x, p.z - z) > least(a, o, k); });
    // the nearest place to (x0, z0) where a can stand clear of the others, looked for outwards in rings from r0 to r1 metres.
    // A haunt's middle may lie in a lake: then this is the shore nearest it, and each animal after the first further along
    function nearest(H, a, x0, z0, r0, r1) {
        const turn = R() * TAU;
        for (let r = r0; r <= r1; r += 4) for (let i = 0, n = Math.max(8, Math.ceil(r * TAU / 14)); i < n; i++) { const q = turn + i / n * TAU, x = x0 + Math.sin(q) * r, z = z0 + Math.cos(q) * r; if (standable(x, z) && clear(H, a, x, z)) return { x, z, hd: null }; }
        return null;
    }
    // a place for animal a at the herd's haunt: at the water's edge for some where there is one, else somewhere clear; when
    // neither turns up, the nearest good ground to the haunt's middle (never the middle itself, unasked)
    // the place of a in its group's shape, round the haunt: null where the ground will not have it
    function shaped(H, a) {
        const d = H.q.doing, i = H.all.indexOf(a), n = H.q.n, h = H.here; if (!d || d === "file" || i < 0) return null;
        const g = H.q.tight && H.all.length > 1 ? H.q.tight * 1.5 : Math.max(1.4, a.k.length_m * (a.k.ways.scale || 1) * 1.15), q = H.face ?? (H.face = H.q.face ?? R() * TAU), jit = (a.lag - 0.5) * g * 0.6;
        // (a half circle about the hunter that lies there, every head its way, the young behind)
        if (d === "watch") {
            const L = haunt(H.at).lair, m = Math.ceil(n / 2), t = -Math.PI / 2 + ((i % m) / Math.max(1, m - 1) - 0.5) * 2.7, r = 34 + Math.floor(i / m) * g * 1.3 + jit, X = L[0] + Math.sin(t) * r, Z = L[1] + Math.cos(t) * r;
            return standable(X, Z) && clear(H, a, X, Z, 0.26) ? { x: X, z: Z, hd: Math.atan2(L[0] - X, L[1] - Z) } : null;
        }
        let x = 0, z = 0, hd = q;
        if (d === "line") { const row = Math.floor(i / 24); x = ((i % 24) - Math.min(n, 24) / 2) * g * 0.95; z = -row * g * 1.6 + jit * 0.5; }
        else if (d === "crescent") { const row = Math.floor(i / 22), m = Math.min(n, 22), t = (m > 1 ? (i % 22) / (m - 1) - 0.5 : 0) * 2.4, r = Math.max(g * 2.2, g * m / 2.3) + row * g * 1.5; x = Math.sin(t) * r; z = Math.cos(t) * r - r; hd = q - t; }
        else if (d === "clump" || d === "dust") { const r = g * 0.82 * Math.sqrt(i), t = i * 2.4; x = Math.cos(t) * r; z = Math.sin(t) * r; hd = a.lag * TAU; }
        else if (d === "front") { const w = Math.ceil(Math.sqrt(n * 4)), row = Math.floor(i / w); x = ((i % w) - w / 2) * g * 1.5 + jit * 2; z = -row * g * 2.4 + jit * 2.5; hd = q + (a.lag - 0.5) * 0.7; }
        else if (d === "pairs") { const p = i >> 1, r = g * 2.4 * Math.sqrt(p), t = p * 2.4, side = i & 1 ? 1 : -1; x = Math.cos(t) * r + side * g * 0.55; z = Math.sin(t) * r; hd = q - side * Math.PI / 2; }
        else if (d === "ring") { if (a.young) { const t = i * 2.4; x = Math.cos(t) * g * 0.8 * (1 + i % 3); z = Math.sin(t) * g * 0.8 * (1 + i % 3); hd = a.lag * TAU; } else { const m = Math.max(5, Math.round(n * 0.75)), t = i / m * TAU, r = Math.max(g * 1.8, g * m / TAU * 1.05); x = Math.sin(t) * r; z = Math.cos(t) * r; hd = t; } }
        // (a string along a ledge stands along it, head to tail or the other way)
        if (H.q.along) hd = q + (a.lag < 0.7 ? 1 : -1) * Math.PI / 2;
        const s = Math.sin(q), c = Math.cos(q), X = h.x + c * x + s * z, Z = h.z - s * x + c * z;
        return standable(X, Z) && clear(H, a, X, Z, 0.26) ? { x: X, z: Z, hd } : null;
    }
    function spot(H, a) {
        const S = shaped(H, a); if (S) return S;
        const h = H.here, gap = a.k.herd.spacing_m * HERD.spread * (a.k.ways.scale || 1) * (H.q.spread || 1);
        if (h.shore && R() < (h.wet ? a.k.ways.wade ? 1 : 0.75 : 0.45)) { const free = h.shore.filter(s => clear(H, a, s.x, s.z) && H.all.every(o => o === a || !o.goal || Math.hypot(o.goal.x - s.x, o.goal.z - s.z) > gap * 0.7)); if (free.length) return pick(free); }
        let best = null, bs = -1;
        for (let i = 0; i < 9; i++) {
            const near = a.goal || i > 5 ? null : a, q = R() * TAU, d = near ? gap * lerp(HERD.shuffle, R()) : Math.sqrt(R()) * Math.min(h.r, gap * 0.62 * Math.sqrt(H.all.length) + 4), x = (near ? a.x : h.x) + Math.cos(q) * d, z = (near ? a.z : h.z) + Math.sin(q) * d;
            if (Math.hypot(x - h.x, z - h.z) > h.r * 1.2 || !standable(x, z) || !clear(H, a, x, z)) continue;
            let m = 1e9; for (const o of H.all) if (o !== a) m = Math.min(m, Math.hypot((o.goal || o).x - x, (o.goal || o).z - z));
            if (m > bs) { bs = m; best = { x, z, hd: null }; }
            if (m > gap) break;
        }
        return best || nearest(H, a, h.x, h.z, 0, h.r * 2 + 120) || { x: a.x, z: a.z, hd: null };
    }
    const place = id => { const h = hx(id), d = haunt(id).do; return { ...h, wet: d === "wallow", shore: d === "drink" || d === "wallow" ? shoreOf(id) : null }; };
    function makeHerd(q) {
        tune({ id: q.species, q, at: q.haunts[0] });
        const n = Math.max(q.least || 1, Math.round(q.n * share)), H = { q, id: q.species, all: [], at: q.haunts[0], here: place(q.haunts[0]), state: "rest", t: 0, rest: lerp(q.rest || SPECIES[q.species].rest, R()), route: null, x: 0, z: 0, v: 0, hd: 0, stay: !!q.stay, alarm: 0, looked: -99 };
        H.x = H.here.x; H.z = H.here.z;
        for (let i = 0; i < n; i++) { const a = animal(q.species, H, H.x, H.z), s = spot(H, a); a.x = s.x; a.z = s.z; a.goal = { x: s.x, z: s.z }; if (s.hd !== null) a.hd = s.hd; a.goal = null; a.lead = i === 0; footing(a, true); a.y = a.foot.h; stand(a, 1); setClip(a, R() < 0.6 ? "graze" : "idle"); a.fade = 1; a.last = null; }
        // (none on top of another: where the shape and the chances left two together, the later one moves to clear ground)
        if (q.varied) H.all.forEach((a, i) => { if (H.all.slice(0, i).some(o => Math.hypot(o.x - a.x, o.z - a.z) < least(a, o, 0.3))) { for (let r = 1, k = 0; r < 60; r += 1.5) { for (; k < 12; k++) { const t = a.lag * TAU + k / 12 * TAU, x = a.x + Math.cos(t) * r, z = a.z + Math.sin(t) * r; if (standable(x, z) && clear(H, a, x, z, 0.3)) { a.x = x; a.z = z; footing(a, true); a.y = a.foot.h; r = 99; break; } } k = 0; } } });
        // (the young of a shared-out herd keep by a grown one; in a ring they stand inside it)
        const grown = H.all.filter(a => !a.young);
        if (q.doing !== "ring" && grown.length) H.all.filter(a => a.young).forEach((a, i) => { const m = grown[i % grown.length]; a.mother = m; a.side = i % 2 ? 1 : -1; });
        for (let i = 0; i < Math.round((q.young || 0) * (share < 1 ? 0.7 : 1)); i++) { const m = H.all[i % n], a = animal(kinds.has(q.species + "_young") ? q.species + "_young" : "sauropod_young", H, m.x, m.z), s = nearest(H, a, m.x, m.z, 5, 90); if (s) { a.x = s.x; a.z = s.z; } a.mother = m; a.side = i % 2 ? 1 : -1; footing(a, true); a.y = a.foot.h; a.fade = 1; }
        // (calves: that many of them are half grown)
        for (let i = 0; i < Math.round((q.calves || 0) * share); i++) { const a = H.all[H.all.length - 1 - i]; if (a) a.size *= 0.55; }
        // each one's place in the walking herd: along and across the way it goes
        const rows = H.all.filter(a => !a.mother), wide = SPECIES[q.species].file ? 1 : 3; rows.forEach((a, i) => { if (q.file) { const gap = a.k.herd.spacing_m * 0.8 * (a.k.ways.scale || 1); a.slot = { row: i, x: (R() - 0.5) * 1.5, z: -i * gap }; return; } const gap = Math.max(a.k.herd.spacing_m * 0.85, a.k.length_m * 0.8) * (a.k.ways.scale || 1), row = Math.floor(i / wide); a.slot = { row, x: (wide === 1 ? 0 : ((i % 3) - 1) * gap * 0.9) + (R() - 0.5) * gap * 0.3, z: -row * gap + (R() - 0.5) * gap * 0.4 }; });
        W.herds.push(H);
        // (a file is strung out along its way from the first, already walking)
        if (q.file && q.haunts.length > 1) {
            const path = [{ x: H.here.x, z: H.here.z }, ...way(q.haunts[0], q.haunts[1])], gap = -rows[1]?.slot.z || 8;
            const at = d => { for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (d <= l) return { x: a.x + (b.x - a.x) * d / l, z: a.z + (b.z - a.z) * d / l, hd: Math.atan2(b.x - a.x, b.z - a.z), i }; d -= l; } // (a way shorter than the file goes on straight past its end)
                const e = path[path.length - 1], b = path[path.length - 2] || e, l = Math.hypot(e.x - b.x, e.z - b.z) || 1; return { x: e.x + (e.x - b.x) / l * d, z: e.z + (e.z - b.z) / l * d, hd: Math.atan2(e.x - b.x, e.z - b.z), i: path.length - 1 }; };
            const head = gap * rows.length + 30, h = at(head);
            rows.forEach((a, i) => { const p = at(head - i * gap); a.x = p.x; a.z = p.z; a.hd = p.hd; footing(a, true); a.y = a.foot.h; });
            Object.assign(H, { x: h.x, z: h.z, hd: h.hd, state: "travel", next: q.haunts[1], route: path.slice(h.i), leg: 0, hurry: 0 });
        }
        return H;
    }
    function depart(H, to, hurry = 0) {
        const route = H.at ? way(H.at, to) : [hx(to)], pts = [{ x: H.x, z: H.z }, ...route];
        Object.assign(H, { state: "travel", next: to, route: pts, leg: 0, hurry, t: 0 });
        for (const a of H.all) a.goal = null;
        // the places in the herd go to those nearest them, so that nobody crosses the others to reach its own: the foremost
        // three take the first row, from one side to the other
        const f = pts.find(p => D2(p, H) > 20) || pts[pts.length - 1], q = Math.atan2(f.x - H.x, f.z - H.z), s = Math.sin(q), c = Math.cos(q), near = H.all.filter(a => !a.mother), slots = near.map(a => a.slot).sort((a, b) => a.row - b.row || a.x - b.x);
        near.sort((a, b) => (b.x - a.x) * s + (b.z - a.z) * c);
        if (!H.q.file) for (let i = 0; i < near.length; i += 3) near.slice(i, i + 3).sort((a, b) => (a.x - b.x) * c - (a.z - b.z) * s).forEach((a, j) => { a.slot = slots[i + j]; });
    }
    // the middle of a travelling herd goes along its way; the animals keep their places in it
    function travel(H, dt) {
        const lead = H.all[0].k, run = H.hurry, sp = lead.clip[run ? "run" : "walk"].speed_mps * gait(lead), near = H.all.filter(a => !a.mother);
        // it waits for the stragglers
        let far = 0; for (const a of near) far += Math.max(0, Math.hypot(a.x - H.x, a.z - H.z) - 30); far /= near.length;
        let step = sp * clamp(1.1 - far / 60, 0.12, 1) * dt;
        while (step > 0 && H.leg + 1 < H.route.length) {
            const b = H.route[H.leg + 1], dx = b.x - H.x, dz = b.z - H.z, d = Math.hypot(dx, dz) || 1e-6;
            H.hd = wrap(H.hd + wrap(Math.atan2(dx, dz) - H.hd) * Math.min(1, dt * 1.2));
            if (d <= step) { H.x = b.x; H.z = b.z; step -= d; H.leg++; } else { H.x += dx / d * step; H.z += dz / d * step; step = 0; }
        }
        const s = Math.sin(H.hd), c = Math.cos(H.hd);
        for (const a of near) {
            const tx = H.x + s * (a.slot.z + 14) + c * a.slot.x, tz = H.z + c * (a.slot.z + 14) - s * a.slot.x, ahead = (tx - a.x) * s + (tz - a.z) * c, d = Math.hypot(tx - a.x, tz - a.z);   // (along the herd's way, not its own nose: one facing off it would never turn round)
            if (a.pause > 0) { a.pause -= dt; a.v = 0; continue; }
            go(a, tx, tz, dt, { hurry: run || d > 55, pace: lead.clip[run || d > 55 ? "run" : "walk"].speed_mps * clamp(1 + ahead * 0.02, 0.8, 1.2), through: ahead > -10 });
            if (!run && ahead < -8) { a.pause = 2 + R() * 3; setClip(a, R() < 0.5 ? "idle" : "graze"); }
        }
        if (H.leg + 1 >= H.route.length) arrive(H);
    }
    function arrive(H) {
        H.at = H.next; H.here = place(H.at); H.state = "rest"; H.rest = H.at === H.q.surf ? 35 + R() * 25 : lerp(H.q.rest || SPECIES[H.id].rest, R()); H.t = 0; H.hurry = 0;
        for (const a of H.all) if (!a.mother) { const s = spot(H, a); a.goal = { x: s.x, z: s.z, hd: s.hd }; a.wait = 0; }
    }
    function restHerd(H, dt) {
        H.t += dt;
        let x = 0, z = 0; for (const a of H.all) { x += a.x; z += a.z; } H.x = x / H.all.length; H.z = z / H.all.length;
        for (const a of H.all) {
            if (a.mother || startled(a, dt)) continue;
            if (a.goal) { if (go(a, a.goal.x, a.goal.z, dt)) { const hd = a.goal.hd; a.goal = null; a.v = 0; if (hd !== null && hd !== undefined && Math.abs(wrap(hd - a.hd)) > 0.6 && !a.turned) { a.turned = true; a.goal = { x: a.x + Math.sin(hd) * 3, z: a.z + Math.cos(hd) * 3, hd: null }; } else { a.turned = false; a.wait = lerp(a.k.ways.still, R()); setClip(a, hd != null || R() < 0.6 ? "graze" : "idle"); } } }
            else {
                // stopped too near another (a head came up on the way, the herd ran into itself): the later of the two moves off
                if (!H.stay && a.wait > 1 && a.v === 0 && a.clip.name !== "call" && (H.all.length < 14 || (turn + a.i) % 16 === 0) && H.all.some(o => o !== a && !o.goal && !o.mother && o.lag < a.lag && Math.hypot(o.x - a.x, o.z - a.z) < least(a, o))) a.goal = nearest(H, a, a.x, a.z, 8, 80);
                if (!a.goal) linger(a, dt);
            }
        }
        if (!H.stay && H.t > H.rest && (H.q.haunts.length > 1 || H.at === H.q.surf)) depart(H, pick(H.q.haunts.filter(h => h !== H.at)));
    }
    // ---------- fright ----------
    // run from (fx, fz), the way out that is clearest; then walk on, and back to a haunt
    function bolt(H, fx, fz, why) {
        if (H.stay || H.state === "flee") return;
        // (one with a surf to go to gallops into it, and hauls out again later)
        if (H.q.surf) {
            if (H.at === H.q.surf || H.next === H.q.surf && H.state === "travel") return;
            depart(H, H.q.surf, 1); W.events.push({ kind: "stampede", herd: H }); W.events.push({ kind: "call", a: pick(H.all) }); return;
        }
        const away = Math.atan2(H.x - fx, H.z - fz); let best = away, bl = -1;
        for (const q of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) { const L = clearLine(H.x, H.z, away + q, 320) * (1 - Math.abs(q) * 0.22); if (L > bl) { bl = L; best = away + q; } }
        Object.assign(H, { state: "flee", t: 0, run: lerp(HERD.flee.run, R()), hd: best, bend: (R() - 0.5) * 0.09, why });
        W.events.push({ kind: "stampede", herd: H });
        // (the nearest first, some only look for a while, and the group parts and closes again)
        let first = 1e9; for (const a of H.all) first = Math.min(first, Math.hypot(a.x - fx, a.z - fz));
        H.all.forEach((a, i) => { a.goal = null; a.pause = 0; a.split = i & 1 ? 1 : -1; a.delay = a.lead ? 0 : Math.min(3.5, (Math.hypot(a.x - fx, a.z - fz) - first) * 0.035) + a.lag * 0.9 + (a.lag > 0.84 ? 2 + (a.lag - 0.84) * 24 : 0); });
        const c = pick(H.all); if (!c.mother) W.events.push({ kind: "call", a: c });
    }
    const nearHaunt = H => H.q.haunts.map(hx).sort((a, b) => Math.hypot(a.x - H.x, a.z - H.z) - Math.hypot(b.x - H.x, b.z - H.z))[0];
    function flee(H, dt) {
        H.t += dt;
        const lead = H.all[0].k, sp = lead.clip.run.speed_mps, calm = H.t > H.run, v = (calm ? lead.clip.walk.speed_mps : sp) * gait(lead);
        H.probe = (H.probe || 0) - dt;
        if (H.probe <= 0) { H.probe = 0.5; if (clearLine(H.x, H.z, H.hd, 75) < 75) { let b = 0, bl = -1; for (const q of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.4]) { const L = clearLine(H.x, H.z, H.hd + q, 150) - Math.abs(q) * 12; if (L > bl) { bl = L; b = q; } } H.turn = b; } else H.turn = 0; }
        // (one that keeps to its meadow swings round in a wide arc once it is as far from home as it goes)
        const leash = H.q.leash ?? H.all[0].k.ways.leash, home = leash && nearHaunt(H);
        if (home && !H.turn && Math.hypot(home.x - H.x, home.z - H.z) > leash) H.hd = wrap(H.hd + clamp(wrap(Math.atan2(home.x - H.x, home.z - H.z) - H.hd), -1, 1) * 1.1 * dt);
        else H.hd = wrap(H.hd + (H.turn ? Math.sign(H.turn) * 0.55 : H.bend) * dt);
        H.x += Math.sin(H.hd) * v * dt; H.z += Math.cos(H.hd) * v * dt;
        const s = Math.sin(H.hd), c = Math.cos(H.hd), wide = calm ? 1 : 1.35;
        for (const a of H.all) {
            if (a.mother) continue;
            if (a.delay > 0) { a.delay -= dt; setClip(a, "look"); a.v = 0; continue; }
            const part = (a.split || 0) * (H.all.length > 6 ? 14 * Math.sin(Math.PI * clamp(H.t / (H.run + 1), 0, 1)) : 0), tx = H.x + s * (a.slot.z * 0.7 + 22) + c * (a.slot.x * wide + part), tz = H.z + c * (a.slot.z * 0.7 + 22) - s * (a.slot.x * wide + part), ahead = (tx - a.x) * s + (tz - a.z) * c;
            go(a, tx, tz, dt, { hurry: !calm || ahead > 35, pace: (calm && ahead <= 35 ? lead.clip.walk.speed_mps : sp) * clamp(1 + ahead * 0.012, 0.85, 1.15), through: true });
        }
        if (H.t > H.run + HERD.flee.calm) {
            // back to the haunt nearest where it has come to
            const n = H.q.haunts.map(id => [id, Math.hypot(hx(id).x - H.x, hx(id).z - H.z)]).sort((a, b) => a[1] - b[1])[0][0];
            H.at = null; depart(H, n); H.next = n;
        }
    }
    // what a herd makes of an aircraft or a hunter: P { x, y, z (over the sea), speed, power, parked }
    function mind(H, P, dt) {
        const k = H.all[0].k, S = k.senses, W0 = k.ways, y = H.all[0].y;
        H.alarm = Math.max(0, H.alarm - dt);
        // (some answer a passing aircraft together: trunks up, or the great bull's yawn)
        if (P && !P.parked && (W0.salute || H.q.yawns) && (H.saluted || 0) < W.t && Math.hypot(P.x - H.x, P.z - H.z, P.y - y) < S.wake_m) {
            H.saluted = W.t + (H.q.yawns ? 7 : 25); for (const a of H.all) if (H.q.yawns || R() < 0.7) a.cry = 0.1 + a.lag * 2.5;
        }
        if (P) {
            const flat = Math.max(0, Math.hypot(P.x - H.x, P.z - H.z) - 15 - k.herd.spacing_m * (W0.scale || 1) * 0.4 * Math.sqrt(H.all.length)), up = Math.max(0, P.y - y), loud = clamp(P.speed / HERD.loud * (0.5 + 0.5 * P.power), 1 / HERD.quiet, 1.25), d = Math.hypot(flat, up) / loud;
            H.near = d;
            if (P.parked && W0.nerve === "curious" && flat < 700 && H.state !== "flee" && H.state !== "visit") { H.state = "visit"; H.t = 0; for (const a of H.all) a.goal = null; }
            if (!P.parked && H.state !== "flee") {
                // a low pass: under the art's flee distance, a good deal further for a fast one coming straight on
                const low = d < Math.max(S.flee_m, 40) * (W0.nerve === "bolt" ? 1.5 : 1) && P.speed > 8;
                if (low && !H.out && (W0.nerve === "bolt" || W0.nerve === "stand" || W0.nerve === "curious" || (W0.nerve === "calm" && d < S.flee_m * 0.8))) { bolt(H, P.x - P.vx * 1.5, P.z - P.vz * 1.5, "aircraft"); return; }
                if (d < S.look_m && W.t - H.looked > 14) {
                    H.looked = W.t; const some = d < S.wake_m ? 1 : 0.5;
                    for (const a of H.all) if (R() < some) { a.startle = 0.2 + a.lag * 2.8; a.watch = 4 + R() * 5; }
                    if (d < S.wake_m && H.alarm <= 0) { H.alarm = 40; const c = pick(H.all); if (!c.mother) c.cry = 1.5 + R() * 2; }
                }
            }
        }
        // the hunter, if it is another's
        for (const O of W.herds) if (O.id === "hunter" && O !== H && W0.nerve !== "none") {
            const h = O.all[0], d = Math.hypot(h.x - H.x, h.z - H.z) - k.herd.spacing_m * 0.4 * Math.sqrt(H.all.length);
            if (d < HERD.stalk.run && H.state !== "flee" && W0.nerve !== "hunker") { if (W0.nerve !== "calm" || O.charging) bolt(H, h.x, h.z, "hunter"); }
            else if (d < HERD.stalk.look && W.t - (H.feared || -99) > 16) { H.feared = W.t; for (const a of H.all) if (R() < 0.7) { a.startle = a.lag * 4; a.watch = 5 + R() * 6; a.dreads = h; a.dread = a.startle + a.watch; } }
        }
    }
    // each animal's own start: a head comes up, and stays up a while
    function startled(a, dt) {
        if (a.cry > 0) { a.cry -= dt; if (a.cry <= 0 && a.v === 0) say(a); }
        if (a.startle === undefined) return false;
        a.startle -= dt;
        if (a.startle > 0) return false;
        if (a.watch > 0 && a.herd.state === "rest") { a.watch -= dt; if (a.v === 0 || a.goal) { a.goal = null; a.v = 0; if (a.clip.name !== "call") setClip(a, "look"); a.wait = 0.5; return true; } }
        a.startle = undefined;
        return false;
    }
    // the head and neck turn towards what it is looking at (the hunter if that is what brought its head up, else the aircraft),
    // as far as they go, and back when it has seen enough: a.gaze, radians from straight ahead, + towards its left
    // (the way headings turn). Something right behind it is kept over the shoulder it is over already
    function gaze(a, P, dt) {
        const [most, rate] = a.k.ways.neck, T = a.dread > 0 ? a.dreads : P; if (a.dread > 0) a.dread -= dt;
        let want = 0;
        if (T && a.clip.name === "look" && Math.hypot(T.x - a.x, T.z - a.z) < a.k.senses.look_m * 1.5) { const b = wrap(Math.atan2(T.x - a.x, T.z - a.z) - a.hd); want = Math.abs(b) > 2.6 && a.gaze ? Math.sign(a.gaze) * most : clamp(b, -most, most); }
        // (easing in: slower over the last of the way)
        const to = want - a.gaze; a.gaze += clamp(to * Math.min(1, dt * 3.5), -rate * dt, rate * dt);
        if (!want && Math.abs(a.gaze) < 1e-3) a.gaze = 0;
    }
    // the feathered ones come to look at an aircraft that has stopped
    function visit(H, P, dt) {
        H.t += dt; H.x = H.all.reduce((s, a) => s + a.x, 0) / H.all.length; H.z = H.all.reduce((s, a) => s + a.z, 0) / H.all.length;
        if (!P || !P.parked || H.t > 150) { if (P && P.speed > 2) bolt(H, P.x, P.z, "aircraft"); else { H.at = null; H.next = pick(H.q.haunts); depart(H, H.next); } return; }
        H.all.forEach((a, i) => {
            if (!a.goal && !(a.wait > 0)) { const q = i * 2.4 + a.lag * 3 + H.t * 0.02, r = 11 + a.lag * 12; a.goal = { x: P.x + Math.cos(q) * r, z: P.z + Math.sin(q) * r }; }
            if (a.goal) { if (go(a, a.goal.x, a.goal.z, dt, { hurry: Math.hypot(a.x - a.goal.x, a.z - a.goal.z) > 30 })) { a.goal = null; a.wait = 3 + R() * 9; a.v = 0; setClip(a, R() < 0.6 ? "look" : "idle"); if (R() < 0.12) say(a); } }
            else { a.wait -= dt; a.v = 0; }
        });
    }
    // ---------- the hunter ----------
    function hunt(H, P, dt) {
        const a = H.all[0], S = HERD.stalk; H.x = a.x; H.z = a.z; H.t += dt; H.charging = H.state === "charge";
        if (H.state === "rest") {
            if (startled(a, dt)) return;
            if (a.goal) { if (go(a, a.goal.x, a.goal.z, dt)) { a.goal = null; a.wait = 4; setClip(a, "idle"); } } else linger(a, dt);
            if (H.t > H.rest && !track(H)) { H.t = 0; H.rest = 20; }
        } else if (H.state === "stalk") {
            // whichever herd is nearest now: it has a nose, and they move on
            if (D2(H.prey, a) > 420 && H.t - H.nose > 25) track(H);
            const p = H.prey, d = D2(p, a);
            // along the trails until it is near, then round the herd at a distance, stopping to look
            if (d > 420 && H.leg < H.via.length) { const v = H.via[H.leg]; go(a, v.x, v.z, dt, { through: true, pace: 2.3 }); if (D2(v, a) < 25) H.leg++; }
            else if (a.wait > 0) { a.wait -= dt; a.v = 0; }
            else { const q = Math.atan2(a.x - p.x, a.z - p.z) + H.side * 0.5, r = S.near + 14 * Math.sqrt(p.all.length) * 0.5; if (go(a, p.x + Math.sin(q) * r, p.z + Math.cos(q) * r, dt, { near: 6 }) || R() < dt * 0.08) { a.wait = 3 + R() * 6; setClip(a, R() < 0.5 ? "look" : "idle"); } }
            if (d < 330) H.close = (H.close || 0) + dt;
            if (d < 330 && H.close > H.next && a.wait <= 0) { H.state = "charge"; H.t = 0; H.burst = lerp(S.secs, R()); W.events.push({ kind: "call", a }); }
            if (H.t > 1500) home(H);
        } else if (H.state === "charge") { const p = H.prey; go(a, p.x, p.z, dt, { hurry: 1, through: true }); if (H.t > H.burst || (p.state === "flee" && H.t > 4)) { H.state = "spent"; H.t = 0; a.wait = 8; setClip(a, "idle"); } }
        else if (H.state === "spent") { a.v = 0; if (H.t > 9) home(H); }
        else if (H.state === "travel") { const v = H.route[H.leg]; if (!v) { H.at = H.next; H.here = place(H.at); H.state = "rest"; H.t = 0; H.rest = lerp(a.k.ways.rest, R()); a.goal = null; a.wait = 5; setClip(a, "idle"); } else { go(a, v.x, v.z, dt, { through: true }); if (D2(v, a) < 22) H.leg++; } }
    }
    // take up the trail of the nearest herd worth it
    function track(H) {
        const a = H.all[0], prey = W.herds.filter(o => ["duckbill", "horned", "sauropod"].includes(o.id) && !o.stay && D2(o, a) < 3000).sort((p, q) => D2(p, a) - D2(q, a))[0];
        if (!prey) return false;
        if (H.state !== "stalk") Object.assign(H, { state: "stalk", t: 0, close: 0, side: R() < 0.5 ? 1 : -1, next: lerp(HERD.stalk.charge, R()) });
        const from = Object.keys(D.haunts).filter(id => links.has(id)).sort((p, q) => D2(hx(p), a) - D2(hx(q), a))[0], via = D2(hx(from), prey) < D2(a, prey) || D2(a, prey) > 700 ? way(from, prey.at || from) : [];
        // (from where it is along the way, not back to its start)
        let k = 0; via.forEach((p, i) => { if (D2(p, a) < D2(via[k], a)) k = i; });
        Object.assign(H, { prey, via: via.slice(k + 1), leg: 0, nose: H.t });
        return true;
    }
    function home(H) { const to = pick(H.q.haunts), a = H.all[0], from = Object.keys(D.haunts).filter(id => links.has(id)).sort((p, q) => D2(hx(p), a) - D2(hx(q), a))[0]; Object.assign(H, { state: "travel", next: to, route: way(from, to), leg: 0, t: 0 }); }
    // the young one keeps beside its mother, and trots to catch up
    function follow(a, dt) {
        const m = a.mother, q = m.hd + a.side * 1.9; let by = a.herd.q.varied ? m.k.length_m * m.size * 1.1 + 0.8 : 6.5;
        // (on a water's edge it keeps behind her rather than walk in beside her)
        if (a.herd.q.varied && ground(m.x + Math.sin(q) * by, m.z + Math.cos(q) * by).deep > depth) by = 0;
        const tx = m.x + Math.sin(q) * by, tz = m.z + Math.cos(q) * by, d = Math.hypot(tx - a.x, tz - a.z);
        const still = d <= (a.v ? 3 : 8) || go(a, tx + Math.sin(m.hd) * m.v * 2, tz + Math.cos(m.hd) * m.v * 2, dt, { hurry: d > 13 || m.v > a.k.clip.walk.speed_mps * 1.1, pace: Math.max(m.v, a.k.clip.walk.speed_mps) * clamp(0.9 + d * 0.03, 0.9, 1.3) });
        if (still) { if (a.v > 0 || a.clip.speed_mps > 0) { a.v = 0; setClip(a, "idle"); a.wait = 1 + R() * 2; } linger(a, dt); }
        a.goal = null;
    }

    // ---------- the wings ----------
    function makeFlight(q) {
        const n = Math.max(2, Math.round(q.n * Math.sqrt(share))), H = { q, id: q.species, all: [], state: "air" };
        for (let i = 0; i < n; i++) { const a = animal(q.species, H, q.at[0], q.at[1]), c = q.rings[i % q.rings.length]; Object.assign(a, { ring: { x: c[0], z: c[1], y: c[2] + (R() - 0.5) * 50, r: c[3] * (0.8 + R() * 0.45), way: c[4] || 1 }, th: R() * TAU, beat: R() * 9, vx: 0, vy: 0, vz: 0, bank: 0, formed: 0, cool: 0 }); const g = a.ring; a.x = g.x + Math.sin(a.th) * g.r; a.z = g.z + Math.cos(a.th) * g.r; a.y = g.y; a.fade = 1; a.vx = Math.cos(a.th) * 15 * g.way; a.vz = -Math.sin(a.th) * 15 * g.way; }
        W.herds.push(H);
    }
    function fly(H, P, dt) {
        const E = ESCORT, out = H.all.filter(a => a.beside).length;
        for (const a of H.all) {
            a.beat -= dt; a.cool -= dt;
            let tx, ty, tz, ff = null, most = 19;
            if (a.beside) {
                a.stay -= dt;
                if (!P || a.stay < 0 || P.speed > E.leave || P.parked || P.y < a.floor || (Math.abs(P.bank) > E.turn * Math.PI / 180 && Math.sign(P.bank) === a.wing && a.formed > 1)) { a.beside = false; a.cool = 25 + R() * 30; a.formed = 0; a.beat = 0; W.events.push({ kind: "call", a }); }
                else {
                    // its place: off a wing tip, a little above and behind, breathing in and out a metre or two
                    const s = P.speed || 1, fx = P.vx / s, fz = P.vz / s, l = Math.hypot(fx, fz) || 1, rx = -fz / l, rz = fx / l, w = Math.sin(W.t * 0.4 + a.lag * 9) * 1.8, k = E.off[0] + w;
                    tx = P.x + rx * a.wing * k - fx * E.off[2]; tz = P.z + rz * a.wing * k - fz * E.off[2]; ty = P.y + E.off[1] + Math.sin(W.t * 0.27 + a.lag * 5) * 1.3; ff = [P.vx, P.vy, P.vz]; most = E.most + 6;
                }
            } else if (P && !P.parked && a.cool < 0 && out < E.max && P.speed < E.most && P.speed > 14 && Math.hypot(P.x - a.x, P.y - a.y, P.z - a.z) < E.wake && P.y > C.ground(P.x, P.z) + 40) {
                const taken = H.all.find(o => o.beside); a.beside = true; a.wing = taken ? -taken.wing : 1; a.stay = lerp(E.stay, R()); a.formed = 0; a.floor = Math.max(0, C.ground(P.x, P.z)) + 25; W.events.push({ kind: "call", a }); continue;
            }
            if (!a.beside) { const g = a.ring; a.th += 15 / g.r * dt * g.way; const q = a.th + 0.35 * g.way; tx = g.x + Math.sin(q) * g.r; tz = g.z + Math.cos(q) * g.r; ty = g.y + Math.sin(W.t * 0.05 + a.lag * 7) * 26; }
            // steer: towards the place, with its motion added when it is an aircraft's; no harder than a big wing can
            const ex = tx - a.x, ey = ty - a.y, ez = tz - a.z, d = Math.hypot(ex, ey, ez) || 1, kp = ff ? 0.75 : 0.5;
            let wx = ex * kp + (ff ? ff[0] : 0), wy = ey * kp + (ff ? ff[1] : 0), wz = ez * kp + (ff ? ff[2] : 0); const ws = Math.hypot(wx, wy, wz) || 1, cap = clamp(ws, 12.5, most) / ws; wx *= cap; wy *= cap; wz *= cap; wy = clamp(wy, -11, 6);
            const acc = ff ? 13 : 5, ax = clamp((wx - a.vx) * 1.7, -acc, acc), ay = clamp((wy - a.vy) * 1.7, -acc, acc), az = clamp((wz - a.vz) * 1.7, -acc, acc);
            a.vx += ax * dt; a.vy += ay * dt; a.vz += az * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
            const sp = Math.hypot(a.vx, a.vz) || 1, hd = Math.atan2(a.vx, a.vz), side = (ax * a.vz - az * a.vx) / sp; a.v = Math.hypot(sp, a.vy);
            a.hd = hd; a.roll += (clamp(-Math.atan2(side, 9.8), -0.9, 0.9) - a.roll) * Math.min(1, dt * 2.2); a.pitch += (-Math.atan2(a.vy, sp) * 0.8 - a.pitch) * Math.min(1, dt * 2.5);
            if (ff && d < E.formed) a.formed += dt; else if (!ff) a.formed = 0;
            // the wings: hard work to climb or keep up, else some beats and a glide; looking across at you now and then
            if (a.beat <= 0) {
                a.beat = 2 + R() * 3.5;
                if (a.vy < -6 && a.v > 21) setClip(a, "stoop"); else if (a.vy > 1.8 || (ff && d > 45)) setClip(a, "climb", { rate: 1.05 });
                else if (ff && a.wing === 1 && a.formed > 1 && R() < 0.45) { setClip(a, "look"); a.beat = 3.5; } else if (R() < 0.05) say(a);
                else setClip(a, a.clip.name === "glide" || R() < 0.4 || (ff && a.v > 22) ? "flap" : "glide", { rate: clamp(a.v / 19, 0.9, 1.25) });
            }
        }
    }
    // ---------- the lake ----------
    function makeDeep(q) {
        const n = Math.max(1, Math.round(q.n * Math.sqrt(share))), H = { q, id: q.species, all: [], state: "water" };
        for (let i = 0; i < n; i++) { const a = animal(q.species, H, q.at[0], q.at[1]); Object.assign(a, { up: i === 0, wait: 15 + R() * 50, depth: i === 0 ? 0 : DEEP.depth, turnTo: a.hd }); const s = deepSpot(q); a.x = s.x; a.z = s.z; a.fade = 1; setClip(a, a.up ? "idle" : "swim"); a.fade = 1; }
        W.herds.push(H);
    }
    function deepSpot(q) { for (let i = 0; i < 60; i++) { const t = R() * TAU, d = Math.sqrt(R()) * q.r, x = q.at[0] + Math.cos(t) * d, z = q.at[1] + Math.sin(t) * d; if (ground(x, z).deep > 7) return { x, z }; } return { x: q.at[0], z: q.at[1] }; }
    function swim(H, P, dt) {
        for (const a of H.all) {
            const level = C.water(a.x, a.z) ?? a.level ?? 0; a.level = level; a.wait -= dt;
            const d = P ? Math.hypot(P.x - a.x, P.y - level, P.z - a.z) : 1e9;
            if (a.up && a.phase !== "dive" && d < DEEP.scare && P.speed > 3) a.wait = 0;
            if (a.phase === "dive") { a.depth = DEEP.depth * clamp(a.frame / a.clip.frames, 0, 1); if (a.done) { a.phase = null; a.up = false; a.wait = lerp(DEEP.under, R()); setClip(a, "swim", { from: 0 }); } }
            else if (a.phase === "rise") { if (a.done) { a.phase = null; a.up = true; a.wait = lerp(DEEP.up, R()); setClip(a, "idle"); } }
            else if (a.wait <= 0) { if (a.up) { a.phase = "dive"; setClip(a, "dive", { from: 0 }); W.events.push({ kind: "splash", a }); } else if (d > DEEP.scare * 1.6) { a.phase = "rise"; setClip(a, "surface", { from: 0 }); W.events.push({ kind: "blow", a }); } else a.wait = 8; }
            else if (a.up) { a.next = (a.next || 0) - dt; if (a.next <= 0) { a.next = 7 + R() * 9; const r = R(); if (d < a.k.senses.look_m || r < 0.35) setClip(a, "look"); else if (r < 0.45) say(a); else setClip(a, "idle"); } }
            // the one-shots carry their own depth; the swim is drawn that far down
            a.y = level - (a.clip.name === "swim" || a.clip.name === "run" ? DEEP.depth : 0);
            a.probe = (a.probe || 0) - dt; if (a.probe <= 0) { a.probe = 1.5; const L = 34; if (ground(a.x + Math.sin(a.hd) * L, a.z + Math.cos(a.hd) * L).deep < 6) a.turnTo = Math.atan2(H.q.at[0] - a.x, H.q.at[1] - a.z) + (R() - 0.5); else if (R() < 0.2) a.turnTo = a.hd + (R() - 0.5) * 1.6; }
            a.v = a.clip.speed_mps; a.hd = wrap(a.hd + clamp(wrap(a.turnTo - a.hd), -1, 1) * Math.min(1, a.v / 9 * dt * 1.5)); a.x += Math.sin(a.hd) * a.v * dt; a.z += Math.cos(a.hd) * a.v * dt; a.pitch = a.roll = 0;
        }
    }

    // ---------- groups that wait out of the world, for the director (life/encounters.js) ----------
    function spare(q) {
        if (!kinds.has(q.species)) return null;
        const id = `meet_${W.pooled = (W.pooled || 0) + 1}`;
        D.haunts[id] = { at: firstDry(), r: 30, do: "graze", plain: true };
        const n = q.n, H = makeHerd({ species: q.species, n, least: n, haunts: [id], rest: [600, 900], face: 0 });
        // (at its full strength whatever the tier's share: the director counts for itself)
        W.herds.splice(W.herds.indexOf(H), 1); H.id2 = id; H.pool = H.all.slice(); H.max = H.pool.length; H.out = false;
        for (const a of H.pool) { a.gone = true; a.size0 = a.size; }
        return H;
    }
    function firstDry() { const k = Object.values(D.haunts)[0]; return k ? k.at : [0, 0]; }
    // set n of them down round (x, z), doing: graze, clump, line, crescent, front, dust (shapes), walk, run. A few a step (a
    // great herd at once would hold up a frame): call next() until done; they are in the world only when all are placed
    function room(H, a) {
        const h = H.here, S = shaped(H, a); if (S) return S;
        for (let i = 0; i < 14; i++) { const t = R() * TAU, r = Math.sqrt((i + R()) / 14) * h.r * 1.8, x = h.x + Math.cos(t) * r, z = h.z + Math.sin(t) * r; if (standable(x, z) && clear(H, a, x, z, 0.3)) return { x, z, hd: null }; }
        return null;
    }
    function* summon(H, { x, z, n, doing = "graze", face = 0, coat }) {
        const id = H.id2, k = H.pool[0].k;
        for (const a of H.pool) a.gone = true;
        // (no shore looked for, even for those that wallow: that search is too much for one frame)
        D.haunts[id] = { at: [x, z], r: Math.round(16 + 2.4 * Math.sqrt(n) * Math.max(1, k.length_m * (k.ways.scale || 1) / 2)), do: "graze", plain: true };
        const shape = ["clump", "line", "crescent", "front", "dust", "pairs"].includes(doing) ? doing : undefined;
        H.all = H.pool.slice(0, n); H.q = { ...H.q, n, doing: shape, face, as: n === 1 ? "one" : undefined };
        Object.assign(H, { face, at: id, here: place(id), state: "rest", t: 0, rest: 1e9, route: null, next: null, alarm: 0, looked: -99, hurry: 0, x, z, out: true });
        tune(H);
        const young = n > 4 ? Math.round(n * 0.2) : 0;
        H.all.forEach((a, i) => { Object.assign(a, { mother: null, young: i >= n - young, goal: null, v: 0, startle: undefined, watch: 0, pause: 0, delay: 0, dread: 0, gaze: 0, last: null, fade: 1, veer: 0, px: 0, pz: 0 }); if (coat !== undefined) a.coat = coat; a.size = n === 1 ? a.size0 * 1.2 : a.young ? a.size0 * 0.58 : a.size0; a.x = x; a.z = z; });
        H.all.forEach(a => { a.goal = { x: 1e9, z: 1e9 }; });
        // (one of them a step: nothing of this may hold up a frame. A few tries for a place each, never the wide search of
        // spot(): one with no ground is left out)
        const left = new Set();
        for (let i = 0; i < H.all.length; i++) {
            yield; tune(H);
            const a = H.all[i], s = room(H, a); if (!s) { left.add(a); a.goal = null; continue; }
            a.x = s.x; a.z = s.z; a.goal = null; a.lead = i === 0; a.hd = s.hd !== null && s.hd !== undefined ? s.hd : face + (R() - 0.5) * 1.2; footing(a, true); a.y = a.foot.h; a.pitch = a.roll = 0; stand(a, 1); setClip(a, R() < 0.55 ? "graze" : R() < 0.5 ? "look" : "idle"); a.fade = 1; a.last = null;
        }
        if (left.size === H.all.length) { H.all = []; return; }
        H.all = H.all.filter(a => !left.has(a));
        for (const a of H.all) a.gone = false;
        yield; tune(H);
        const grown = H.all.filter(a => !a.young); if (grown.length) H.all.filter(a => a.young).forEach((a, i) => { a.mother = grown[i % grown.length]; a.side = i % 2 ? 1 : -1; });
        const wide = SPECIES[H.id].file ? 1 : 3; H.all.filter(a => !a.mother).forEach((a, i) => { const gap = Math.max(a.k.herd.spacing_m * 0.85, a.k.length_m * 0.8) * (a.k.ways.scale || 1), row = Math.floor(i / wide); a.slot = { row, x: (wide === 1 ? 0 : ((i % 3) - 1) * gap * 0.9) + (R() - 0.5) * gap * 0.3, z: -row * gap + (R() - 0.5) * gap * 0.4 }; });
        if (!H.all.length) return;
        W.herds.push(H);
        // (walking: on across the ground it stands on)
        if (doing === "walk") {
            let best = null; for (const t of [0, 0.6, -0.6, 1.3, -1.3, 2.2, -2.2, Math.PI]) { const L = clearLine(x, z, face + t, 200); if (!best || L > best.L + 20) best = { L, t: face + t }; }
            if (best.L > 40) { const to = `${id}_to`; D.haunts[to] = { at: [x + Math.sin(best.t) * best.L, z + Math.cos(best.t) * best.L], r: D.haunts[id].r, do: "graze", plain: true }; H.q.haunts = [id, to]; H.at = null; depart(H, to); H.hd = best.t; } else H.q.haunts = [id];
        } else H.q.haunts = [id];
    }
    // away they go along `hd` (the director's: they run with the one who comes, not from it), for `secs` s
    function run(H, hd, secs = 14) {
        if (H.stay || H.state === "flee") return;
        Object.assign(H, { state: "flee", t: 0, run: secs, hd: clearLine(H.x, H.z, hd, 200) > 90 ? hd : clearLine(H.x, H.z, hd + 0.8, 200) > clearLine(H.x, H.z, hd - 0.8, 200) ? hd + 0.8 : hd - 0.8, bend: (R() - 0.5) * 0.03, turn: 0, why: "aircraft" });
        W.events.push({ kind: "stampede", herd: H });
        for (const a of H.all) { a.goal = null; a.pause = 0; a.delay = a.lag * 0.7; a.startle = undefined; }
    }
    function release(H) { const i = W.herds.indexOf(H); if (i >= 0) W.herds.splice(i, 1); H.out = false; for (const a of H.pool) a.gone = true; }

    // ---------- all together ----------
    const lizards = makeLizards(D, { R: RL, W, C, art, setClip, say, animal, footing, stand, hx, species: id => SPECIES[id] });
    W.perches = lizards.perches.list; W.surface = lizards.perches.height;
    for (const q of herds) { const k = kinds.get(q.species); if (!k) continue; if (k.ways.lizard) lizards.makeGroup(q, share); else if (k.air) makeFlight(q); else if (k.water) makeDeep(q); else makeHerd(q); }
    // one step of dt seconds. P: the aircraft from the island's middle, { x, y, z, vx, vy, vz, speed, power (0 to 1), bank (radians,
    // + to the right), parked }, or null with none near. eye: where it is watched from: a herd more than 1200 m from it is moved
    // only every fourth step, four steps' worth at once
    let turn = 0, afoot = false;
    W.step = (dt, P, eye = null) => {
        W.t += dt; W.events.length = 0; turn++; if (W.foot && !afoot) W.out = { x: W.foot.x, z: W.foot.z }; afoot = !!W.foot;      // (out: where they stepped out of the aircraft)
        W.herds.forEach((H, i) => {
            H.owed = (H.owed || 0) + dt;
            if (eye) { const d = D2(H.all[0], eye), many = H.all[0].k.ways.many, rate = !many ? d > 1200 ? 4 : 1 : d > 900 ? 16 : d > 450 ? 8 : d > 220 ? 4 : d > 90 ? 2 : 1, every = many && H.state === "rest" && d > 90 ? Math.min(16, rate * 2) : rate; if ((turn + i) % every) return; }
            const h = H.owed; H.owed = 0; stepHerd(H, h, P);
        });
        return W.events;
    };
    function stepHerd(H, dt, P) {
        // (W.foot: where someone is on foot, { x, z }, or null)
        tune(H);
        if (H.lizard) lizards.step(H, P, W.foot, dt); else if (H.state === "air") fly(H, P, dt); else if (H.state === "water") swim(H, P, dt);
        else {
            mind(H, P, dt);
            if (H.id === "hunter") hunt(H, P, dt);
            else if (H.state === "travel") travel(H, dt); else if (H.state === "flee") flee(H, dt); else if (H.state === "visit") visit(H, P, dt);
            else restHerd(H, dt);
            for (const a of H.all) if (a.mother && !startled(a, dt)) follow(a, dt);
            for (const a of H.all) { stand(a, dt); gaze(a, P, dt); }
        }
        // (out of the sea they are dark with water, and dry again over a minute or two)
        if (SPECIES[H.id]?.sea) for (const a of H.all) { a.dry ??= a.tone; a.wet = C.ground(a.x, a.z) < 0.1 ? 1 : Math.max(0, (a.wet || 0) - dt / 90); a.tone = a.dry * (1 - 0.55 * a.wet); }
        for (const a of H.all) {
            const c = a.clip; a.frame += dt * c.fps * a.rate;
            if (c.loop) { if (a.frame >= c.frames) a.frame %= c.frames; else if (a.frame < 0) a.frame += c.frames; } else if (a.frame >= c.frames - 1) { a.frame = c.frames - 1.001; a.done = true; }
            if (a.fade < 1) { a.fade = Math.min(1, a.fade + dt / a.fadeS); if (a.last) { a.last.frame += dt * a.last.clip.fps * a.last.rate; if (a.last.clip.loop) a.last.frame %= a.last.clip.frames; else a.last.frame = Math.min(a.last.frame, a.last.clip.frames - 1.001); } if (a.fade >= 1) a.last = null; }
        }
    }
    // (those that live beside a strip, src/meet.js, are no find)
    // the kinds an aircraft at p has now seen: near enough, and for the wings only once one flies beside you, for the
    // marine reptile only while it is up
    W.seen = p => { const out = new Set(); for (const a of W.agents) { if (a.gone || out.has(a.id) || a.herd.q.host) continue; if (a.herd.state === "air" ? a.formed > 2.5 : a.herd.state === "water" ? a.up && !a.phase && Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) < a.k.ways.see : Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) < a.k.ways.see) out.add(a.id); } return out; };
    W.pool = spare; W.summon = summon; W.release = release; W.run = run; W.scare = bolt; W.haunt = hx; W.way = way; W.depart = depart; W.standable = standable;
    return W;
}

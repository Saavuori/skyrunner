import { clamp, dcos, dsin, hypot } from "./dmath.js";
import { byId } from "./islands.js";
import { RADIUS, homeFrame } from "./planet.js";
import { CHARTED, SIGHTED, UNKNOWN, aim, isLead, level, placeId } from "../discovery.js";
import { DIFFICULTY, LEVELS, PAY } from "../data/pay.js";
import { CRATE } from "../data/missions.js";
import { REGION } from "../data/settlements.js";

// ---------- deliveries: where to fly, and what it pays ----------
// The rules behind the hub's "Fly to" list and its cargo control (src/ui/hub.js): every strip the player has charted
// or visited is a destination, and a load flown there pays by the distance, the load and how hard the strip is to land
// on (src/data/pay.js has the numbers). Places not yet charted can be flown to, to explore them, but pay nothing.
// Pure functions over a save (anything with places, leads and visited) and the islands: no DOM, no live save, so
// save.js migrates with them and the tests run them on plain objects.

// the usual crosswind on a strip, in knots: its prevailing wind across the runway
export function crossKt(is) {
    const w = is.wind0, rw = is.rw;
    if (!w || !rw) return 0;
    return Math.abs(-dsin(w.from) * rw.dz - dcos(w.from) * rw.dx) * w.spd * 1.944;
}
// How hard strip `is` is to land on: { level: 1 to 5, name, mult: what it multiplies the pay by, points, why: the
// reasons, in words }. From the strip's own data only, so every strip always has the same level.
export function difficulty(is) {
    const D = DIFFICULTY, rw = is && is.rw;
    if (!rw) return { level: 1, name: LEVELS[1].name, mult: LEVELS[1].mult, points: 0, why: [] };
    const why = [], add = (p, text) => { if (p > 0) { pts += p; why.push(text); } };
    let pts = 0;
    add(Math.max(0, (D.long - rw.len) / 100) * D.perShort, `short runway, ${Math.round(rw.len)} m`);
    add(D.surface[rw.surf] || 0, `${rw.surf} surface`);
    add(Math.abs(rw.slope || 0) * 100 * D.slope, `${Math.abs((rw.slope || 0) * 100).toFixed(1)}% slope`);
    add(rw.elev >= D.highFrom ? Math.min(D.highMax, rw.elev / 100 * D.high) : 0, `${Math.round(rw.elev)} m up`);
    const xk = crossKt(is);
    add(Math.max(0, (xk - D.cross.from) / D.cross.per), `crosswinds, often ${Math.round(xk)} kt`);
    add(is.plateau ? D.plateau : 0, "on a cliff top");
    add(is.cone ? D.cone : 0, "a volcano beside it");
    const level = clamp(1 + Math.round(pts), 1, 5);
    return { level, name: LEVELS[level].name, mult: LEVELS[level].mult, points: pts, why };
}
// the distance between two strips, in km: across the home frame between the islands (as it always was), along the
// ground (the chord, near enough) when either is a generated settlement's (is.u: its strip's unit vector)
const unitOf = is => is.u || homeFrame.toUnit(is.rw.x, is.rw.z);
export function kmBetween(a, b) {
    if (!a.gen && !b.gen) return hypot(b.rw.x - a.rw.x, b.rw.z - a.rw.z) / 1000;
    const p = unitOf(a), q = unitOf(b);
    return RADIUS * hypot(hypot(p[0] - q[0], p[1] - q[1]), p[2] - q[2]) / 1000;
}
// What `crates` flown from strip `from` to strip `to` (islands) pay: { total, base, dist, load, km, kg, level, mult }
// (base, dist and load are the formula's parts before the difficulty; total is all of it, rounded). Nothing without
// a load.
export function payFor(from, to, crates) {
    const km = kmBetween(from, to), kg = Math.max(0, Math.floor(crates || 0)) * CRATE, d = difficulty(to);
    const base = PAY.base, dist = PAY.perKm * km, load = PAY.perKgKm * kg * km;
    const total = kg > 0 ? Math.round((base + dist + load) * d.mult) : 0;
    return { total, base, dist, load, km, kg, level: d.level, mult: d.mult };
}
// Where the player can fly from strip `here`: { paid: the strips charted or visited, each { id: its strip's ID, is,
// km, diff }, nearest first; explore: the places with a strip known only as sighted or rumoured, { id, is, km (to
// where the player believes it is), lv, lead } }. Not the strip the plane stands on.
export function destinations(s, here) {
    const paid = [], explore = [], seen = new Set([here.id]);
    const ids = [...Object.keys(s.places || {}), ...(s.visited || []), ...(s.leads || []).map(l => l && l.id)];
    for (const raw of ids) {
        const p = typeof raw === "string" && placeId(raw);
        if (!p || seen.has(p)) continue;
        seen.add(p);
        const is = byId(p);
        if (!is || !is.rw) continue;
        // the archipelago and the mainland's settlements are an ocean apart: the ferry links them, not a delivery
        if (!!is.gen !== !!here.gen) continue;
        // and of the mainland's, those in the region round here (the map's)
        if (is.gen && kmBetween(here, is) > REGION.km) continue;
        const lv = level(s, p);
        if (lv >= CHARTED) paid.push({ id: is.rw.id, is, km: kmBetween(here, is), diff: difficulty(is) });
        else if (lv === SIGHTED || (lv === UNKNOWN && isLead(s, p))) { const a = aim(s, is), km = is.gen && setGenAim.f ? setGenAim.f(here, is, a) : hypot(a.x - here.rw.x, a.z - here.rw.z) / 1000; explore.push({ id: is.rw.id, is, km, lv, lead: lv === UNKNOWN, name: a.name }); }
    }
    paid.sort((a, b) => a.km - b.km || (a.id < b.id ? -1 : 1));
    explore.sort((a, b) => a.km - b.km || (a.id < b.id ? -1 : 1));
    return { paid, explore };
}
// how far (km) from generated place here the place is believed to be (a: discovery.js aim()), worked out in the
// frame the game is in by world/fields.js, which sets it: the home frame can't hold places far from home
export function setGenAim(f) { setGenAim.f = f; }
// whether strip `id` is a destination that pays: charted or visited (not the strip `here`)
export const pays = (s, id, here) => { const is = byId(id); return !!is && !!is.rw && is.rw.id !== (here && here.rw.id) && level(s, id) >= CHARTED; };

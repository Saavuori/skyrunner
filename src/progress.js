import { AIRCRAFT, BASE, START } from "./data/aircraft.js";
import { HULLS } from "./data/hull.js";
import { UPGRADES } from "./data/upgrades.js";
import { DEF, SETTINGS, freeKey, memoryStore, saveStore, withAssist } from "./save.js";
import { asFree, newFree } from "./free.js";
import { FREE } from "./mode.js";
import { DEFAULT_PROFILE, PROFILES } from "./data/profiles.js";
import { reachOf } from "./world/ids.js";
export { DEF, FREE };

// ---------- progress ----------
// The live save: the slot in use, with the settings. save.js keeps the slots, their backups and their versions.
// Without localStorage (blocked storage, some private modes) the game still runs, but saves only until it closes.
export const store = (() => { try { const s = globalThis.localStorage; s.getItem("skyrunner-v2"); return s; } catch (e) { return memoryStore(); } })();
// (free flying keeps its own record beside each slot, and leaves the slots alone: free.js)
export const saves = FREE ? saveStore(store, { key: freeKey, seed: newFree }) : saveStore(store);
const play = s => withAssist(FREE ? asFree(s) : s);
const first = saves.load();
// saveNote: what went wrong reading the save, for the menu to say (a damaged save rescued from its backup)
export let save = play(first.save), saveNote = first.note;
export const persist = () => real ? false : saves.persist(save);
// A challenge (src/run.js) plays on a copy of the game, which is never written: on = true swaps it in, false puts the real
// one back as it was, keeping only what was changed in the settings meanwhile.
let real = null;
export function practice(on) {
    if (on && !real) { real = save; save = withAssist(JSON.parse(JSON.stringify(real))); }
    else if (!on && real) {
        let changed = false;
        for (const k of SETTINGS) if (save[k] !== undefined && JSON.stringify(save[k]) !== JSON.stringify(real[k])) { real[k] = save[k]; changed = true; }
        save = real; real = null;
        if (changed) persist();
    }
    spec();
}
// how far along the chain the player has got: the highest main island whose strip is in save.visited (0: Home Key)
export const reach = () => reachOf(save.visited);
// still learning: fewer than n islands along the chain reached (in free flying, where any order goes: nor n landings made)
export const novice = n => reach() < n && (!FREE || save.trips < n);
// the control profile in use (src/data/profiles.js)
export const profile = () => PROFILES[save.profile] || PROFILES[DEFAULT_PROFILE];
// developer mode (the settings screen's Flying tab, or ?dev in the address): upgrades and aircraft cost nothing, for
// trying them out. A setting of the device, so it never goes into a slot or an exported save.
export const devMode = () => !!save.dev || /[?&]dev\b/.test(globalThis.location ? location.search : "");
// what an upgrade level or an aircraft costs now: its price, or nothing in developer mode
export const price = c => devMode() ? 0 : c;

// the aircraft and the upgrades are content: src/data/ holds them, and spec() turns them into flight numbers
export const UPS = UPGRADES, AC = AIRCRAFT;
export let SP, MASS = 1000;
// a number of the plane: the Island Runner's own (BASE, or 1 for span), with every upgrade's per-level scale and add
// (an upgrade the aircraft has no use for does nothing to it: aircraft.js without)
export const fits = (upg, id = save.plane) => !((AC[id] || AC[START]).without || []).includes(upg);
function upgraded(key, u, id) {
    let v = BASE[key] ?? 1;
    for (const g of UPS) {
        if (!fits(g.id, id)) continue;
        if (g.scale && g.scale[key] !== undefined) v *= 1 + g.scale[key] * u[g.id];
        if (g.add && g.add[key] !== undefined) v += g.add[key] * u[g.id];
    }
    return v;
}
// the wing's length for a set of upgrade levels (1 = stock): the physics and the plane's looks both use it
export const spanOf = lv => upgraded("span", lv);
// a negative angle of attack at which the wing stalls upside down: the Island Runner's (flight/physics.js CLof)
export const NEG_STALL = -0.17;
const NO_AIR = {};
// What aircraft `id` is with the upgrade levels `u`: its mass and its flight numbers. It reads no save and changes nothing.
export function computeSpec(id, u) {
    const A = AC[id] || AC[START];
    const sp = { thrust: upgraded("thrust", u, id) * A.thrust, cap: upgraded("cap", u, id) * A.cap, burn: upgraded("burn", u, id) * A.burn, S: upgraded("S", u, id) * A.S, span: upgraded("span", u, id), sink: upgraded("sink", u, id) + A.sink, brake: upgraded("brake", u, id), crates: upgraded("crates", u, id) + A.crates,
        cd0: upgraded("cd0", u, id) * A.drag, k: upgraded("k", u, id), propV: upgraded("propV", u, id), prop: upgraded("prop", u, id) * A.prop, fuse: upgraded("fuse", u, id), rudder: upgraded("rudder", u, id),
        flap: A.flap, side: A.side, pf: A.pf, rough: A.rough, inertia: A.inertia, floats: upgraded("floats", u, id),
        // how gently it stalls (aircraft.js): the wing drop, the lift's fall past the stall and the elevator's reach; and its hull
        drop: A.drop ?? 1, tyre: A.tyre, ski: A.ski ?? 1, brk: A.stall ?? 1, pull: A.pull ?? 0.35, settle: A.settle ?? 0, hull: A.hull ? HULLS[A.hull] : null };
    // where its wheels and its hard points are, when they are its own (a jet's are with its other numbers)
    sp.body = A.jet || A.body || null;
    // how its wing and tail differ from the Island Runner's (aircraft.js air); 1 and none change nothing
    const W = A.air || NO_AIR;
    sp.k *= W.k ?? 1; sp.propV *= W.propV ?? 1; sp.wide = W.span ?? 1; sp.roll = W.roll ?? 1; sp.soft = W.soft ?? 0; sp.load = W.load || null; sp.push = W.push ?? 0.25; sp.neg = W.neg ?? NEG_STALL; sp.feed = !!W.feed; sp.spin = W.spin ?? 0; sp.level = W.level ?? 0; sp.bulk = W.bulk ?? 1;
    if (A.sail) sp.sail = A.sail;
    // (only a jet has this key)
    if (A.jet) sp.jet = A.jet;
    return { mass: A.mass, sp };
}
// the live numbers, of the aircraft flown with the upgrades bought (a new SP each time)
export function spec() { ({ mass: MASS, sp: SP } = computeSpec(save.plane, save.up)); }
spec();

// other modules can read these, but only this one can assign them: they go through these setters
export function setSave(v, note = "") { save = play(v); saveNote = note; }

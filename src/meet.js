// Free flying on the dinosaur island (src/data/mode.js MEET): the herds are a kilometre and more from its strip,
// behind trees and to the side, so a few animals of their own live beside the strip, in view of the start, and the HUD's
// arrow leads to the nearest of the other herds first. Once that is reached it points to the next island again, for the rest of that flight.
// On a reef (src/data/reeflife.js lead) it leads to the mantas, until a game has once been near one (save.met): not at every flight.
import { MEET } from "./data/mode.js";
import { REEFS } from "./data/reeflife.js";
import { persist, save } from "./progress.js";
import { FREE } from "./mode.js";
import { atHome } from "./world/origin.js";

let isle = null, met = true;
const at = { x: 0, z: 0, d: 0, name: "" };
// a flight starts from strip `is`
export function meetStart(is) {
    const k = is.epic && is.epic.D.key, reef = k && REEFS[k] && !(save.met || []).includes(k);
    isle = FREE && k && (MEET[k] || reef) ? is.epic : null; met = !isle;
}
// the island's animals with those that live in view of its strip added (life/creatures.js makes them of this). They are not
// in data/epic.js, where a haunt also levels the ground and clears the trees round it
export function withHosts(D) {
    const M = FREE && MEET[D.key]; if (!M || !M.hosts) return D;
    return { ...D, haunts: { ...D.haunts, hosts: M.hosts.haunt }, herds: [...D.herds, { ...M.hosts.herd, haunts: ["hosts"], stay: true, host: true }] };
}
// what the flight is being led to, or null
export const meeting = () => {
    if (met) return null;
    const M = MEET[isle.D.key];
    return M ? { say: M.hosts ? M.hosts.say : "Herds graze beside the strip and round the crater lake: fly low to see them run.", more: M.hosts ? "The arrow points to the other herds: fly low to see them." : "" } : { say: REEFS[isle.D.key].lead.say, more: "The arrow points to them: come in low." };
};
export const meetIsle = () => met ? null : isle.D.key;
// the nearest of them from p (the home frame), or null when there is nothing (more) to lead to. creatures: the island's
// animals (life/creatures.js), or null while they are still on their way: then where the first herd grazes. reef: a reef's
// animals (life/reef.js), or null likewise
export function meetAt(p, creatures, reef) {
    if (met || !atHome()) return null;
    if (!MEET[isle.D.key]) return mantasAt(p, reef);
    const M = MEET[isle.D.key], W = creatures && creatures.W; at.d = 1e9; at.name = M.name;
    const to = (x, z) => { const d = Math.hypot(x - p.x, z - p.z); if (d < at.d) { at.d = d; at.x = x; at.z = z; } };
    if (W) for (const a of W.agents) if (!a.gone && !a.herd.stay && M.species.includes(a.id)) to(isle.X + a.x, isle.Z + a.z);
    if (at.d === 1e9) to(isle.X + M.x, isle.Z + M.z);
    if (at.d < M.near) { met = true; return null; }
    return at;
}
function mantasAt(p, reef) {
    const k = isle.D.key, D = REEFS[k], L = D.lead, list = reef && reef.key === k && reef.kinds.manta;
    at.d = 1e9; at.name = L.name;
    const to = (x, z) => { const d = Math.hypot(x - p.x, z - p.z); if (d < at.d) { at.d = d; at.x = x; at.z = z; } };
    if (list) for (const a of list) to(isle.X + a.x, isle.Z + a.z); else to(isle.X + D.manta[0].at[0], isle.Z + D.manta[0].at[1]);
    // (near over the ground, and low enough to have seen it)
    if (list && at.d < L.near && p.y < 250) { met = true; if (!(save.met || (save.met = [])).includes(k)) { save.met.push(k); persist(); } return null; }
    return at;
}

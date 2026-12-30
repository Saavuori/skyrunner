// Free flying on the dinosaur island (src/data/mode.js MEET): the herds are a kilometre and more from its strip,
// behind trees and to the side, so a few animals of their own live beside the strip, in view of the start, and the HUD's
// arrow leads to the nearest of the other herds first. Once that is reached it points to the next island again, for the rest of that flight.
import { MEET } from "./data/mode.js";
import { FREE } from "./mode.js";
import { atHome } from "./world/origin.js";

let isle = null, met = true;
const at = { x: 0, z: 0, d: 0, name: "" };
// a flight starts from strip `is`
export function meetStart(is) { isle = FREE && is.epic && MEET[is.epic.D.key] ? is.epic : null; met = !isle; }
// the island's animals with those that live in view of its strip added (life/creatures.js makes them of this). They are not
// in data/epic.js, where a haunt also levels the ground and clears the trees round it
export function withHosts(D) {
    const M = FREE && MEET[D.key]; if (!M || !M.hosts) return D;
    return { ...D, haunts: { ...D.haunts, hosts: M.hosts.haunt }, herds: [...D.herds, { ...M.hosts.herd, haunts: ["hosts"], stay: true, host: true }] };
}
// what the flight is being led to, or null
export const meeting = () => met ? null : MEET[isle.D.key];
export const meetIsle = () => met ? null : isle.D.key;
// the nearest of them from p (the home frame), or null when there is nothing (more) to lead to. creatures: the island's
// animals (life/creatures.js), or null while they are still on their way: then where the first herd grazes
export function meetAt(p, creatures) {
    if (met || !atHome()) return null;
    const M = MEET[isle.D.key], W = creatures && creatures.W; at.d = 1e9; at.name = M.name;
    const to = (x, z) => { const d = Math.hypot(x - p.x, z - p.z); if (d < at.d) { at.d = d; at.x = x; at.z = z; } };
    if (W) for (const a of W.agents) if (!a.gone && !a.herd.stay && M.species.includes(a.id)) to(isle.X + a.x, isle.Z + a.z);
    if (at.d === 1e9) to(isle.X + M.x, isle.Z + M.z);
    if (at.d < M.near) { met = true; return null; }
    return at;
}

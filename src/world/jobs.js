import { hypot, legacyNoise as noise } from "./dmath.js";
import { MASS, SP, reach, save } from "../progress.js";
import { EASY, island, landH, rwLocal } from "./islands.js";
import { CRATE, JOBS, MISSIONS } from "../data/missions.js";
import { SURFACES } from "../data/islands.js";
import { cdAirframe, propForce } from "../flight/aero.js";
import { CHARTED, level } from "../discovery.js";
import { atHome, frame } from "./origin.js";
import { surfaceAt as streamedAt } from "./height.js";
import { homeDistance } from "./geo.js";
import { HEIGHT } from "../data/terrain.js";
export { CRATE };

// ---------- cargo and missions ----------
export const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
// what the hub says of each kind of load (src/data/missions.js has the words); the contracts themselves are built by
// world/contracts.js
export const MISSION = Object.fromEntries(Object.entries(MISSIONS).map(([k, m]) => [k, j => m.label.replace(/\{(\w+)\}/g, (_, f) => f === "limit" ? mmss(j.limit) : j[f])]));
export const rangeEst = () => SP.cap / (SP.burn * 0.7) * 46;
// the airstrips a job from island `is` could go to: those along the chain up to the next new island, and the practice
// strips beside the islands reached, that a full tank reaches with fuel to spare
function inRange(is) {
    const out = [], max = reach();
    for (let k = 0; k <= max + 1; k++) for (const n of k <= max ? [k, EASY + k] : [k]) {
        if (n === is.n) continue;
        const to = island(n), d = hypot(to.rw.x - is.rw.x, to.rw.z - is.rw.z);
        if (d < rangeEst() * JOBS.range) out.push({ to: to.rw.id, d });
    }
    return out;
}
// The airstrips in range that aren't on the player's chart (src/discovery.js): no job goes to them. A contract names
// its destination, runway and all, so taking one would give away what only charting it should reveal; the board
// says how many there are instead, as a reason to go and look (and offers to chart them: world/contracts.js).
export const unchartedInRange = is => inRange(is).filter(j => level(save, j.to) < CHARTED).length;
// speeds for a total mass: the stall is where the wing's best lift (CL 1.6, +0.3 per flap notch) just carries the weight
export const stallV = (m, flaps) => Math.sqrt(m * 9.81 / (0.6125 * SP.S * (1.6 + SP.flap * flaps)));
const kts = v => Math.round(v * 1.944 / 5) * 5;
export const rotateKt = m => kts(stallV(m, 0) * 1.05), approachKt = m => kts(stallV(m, 2) * 1.4);
// a 1-D take-off roll at full power from a braked run-up, without flaps, lifting off a little above the stall; the
// wing rolls along at about CL 0.6, and the thrust and drag are the flight model's own (flight/aero.js)
export function runEstimate(m, roll = 0.02, grade = 0) {
    const vlo = stallV(m, 0) * 1.03, h = 0.02, CL = 0.6, cd = cdAirframe(CL);
    let v = 0, x = 0;
    for (let i = 0; i < 5000 && v < vlo; i++) {
        const qd = 0.6125 * v * v, a = (propForce(1, v, qd) - qd * SP.S * cd - roll * Math.max(0, m * 9.81 - qd * SP.S * CL)) / m - 9.81 * grade;
        v += a * h; x += v * h;
    }
    return x + vlo * 0.5;
}
// the heaviest load that still leaves thrust of a quarter of the weight, enough to climb away over the hills
export const liftCrates = () => Math.max(0, Math.min(SP.crates, Math.floor((SP.thrust / (0.25 * 9.81) - MASS) / CRATE)));

// how each surface rolls, brakes and shakes: rolling friction, share of the wheel brakes' grip, bump height (m).
// "rough" is everything off the strips: tufty grass and sand.
// (the surfaces are content, in src/data/islands.js)
export const SURF = SURFACES;
// what is under a wheel: the strip, its taxiway and apron, or rough ground
export function surfaceAt(x, z) {
    for (const is of land) {
        const rw = is.rw;
        if (!rw) continue;
        const [a, c] = rwLocal(rw, x, z);
        if ((Math.abs(a) <= rw.len / 2 + 6 && Math.abs(c) <= rw.hw + 2) || (Math.abs(a) <= 8 && c > 0 && c <= rw.hw + 16) || (Math.abs(a) <= 38 && c >= rw.hw + 9 && c <= rw.hw + 51)) return SURF[rw.surf] || SURF.paved;
    }
    return SURF.rough;
}
// small bumps in an unpaved surface: a few centimetres, a metre or two apart
export const bumpAt = (S, x, z) => S.bump ? S.bump * ((noise(x * 0.55, z * 0.55) - 0.5) * 1.4 + (noise(x * 1.9 + 7, z * 1.9) - 0.5) * 0.6) : 0;
export let land = [];
// The ground's height at (x, z) of the frame the game is in: the authored islands (in the home frame) and the
// streamed terrain beyond them (world/height.js: the surface its tiles draw), never below the sea's floor at −25 m.
// Within the home sea the streamed ground stays below that floor (HEIGHT.home), so there it is not even looked at.
const QUIET2 = (HEIGHT.home.clearKm * 750) * (HEIGHT.home.clearKm * 750);
export function groundAt(x, z) {
    let h = -25;
    if (atHome()) {
        for (const is of land) { const v = landH(is, x, z); if (v > h) h = v; }
        if (x * x + z * z < QUIET2) return h;
        const p = frame.toUnit(x, z);
        if (homeDistance(p[0], p[1], p[2]) < HEIGHT.home.clearKm - 1) return h;
        const s = streamedAt(p);
        return s > h ? s : h;
    }
    const s = streamedAt(frame.toUnit(x, z));
    return s > h ? s : h;
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setLand(v) { land = v; }

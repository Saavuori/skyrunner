import { hypot, legacyNoise as noise, rng } from "./dmath.js";
import { MASS, SP, reach, save } from "../progress.js";
import { EASY, island, landH, rwLocal } from "./islands.js";
import { CRATE, GOODS, JOBS, MISSIONS, OFFER, PAY } from "../data/missions.js";
import { SURFACES } from "../data/islands.js";
import { cdAirframe, propForce } from "../flight/aero.js";
import { CHARTED, level } from "../discovery.js";
export { CRATE };

// ---------- cargo and missions ----------
export const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
// what the job list says for each kind of mission (src/data/missions.js has the words, the pay and the chances)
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
// says how many there are instead, as a reason to go and look.
export const unchartedInRange = is => inRange(is).filter(j => level(save, j.to) < CHARTED).length;
// jobs from an island: the nearest charted airstrips in range (above); the goods change after every delivery. A job
// goes to a strip: its to is the strip's ID (world/ids.js)
export function jobsAt(is) {
    const r = rng(911 + is.n * 131 + save.trips * 977), max = reach();
    const out = inRange(is).filter(j => level(save, j.to) >= CHARTED);
    return out.sort((a, b) => a.d - b.d).slice(0, JOBS.count).map(j => {
        const [goods, f] = GOODS[Math.floor(r() * GOODS.length)], q = r(), base = Math.round((PAY.base + PAY.perKm * j.d / 1000) * f);
        // missions: passengers who mind a rough ride, medicine against the clock, and a check flight where the
        // examiner cuts the engine on the way in; plain cargo the rest of the time
        const kind = OFFER.find(k => max >= MISSIONS[k].from && q < MISSIONS[k].upTo) || "cargo", M = MISSIONS[kind];
        if (kind === "cargo") return { to: j.to, d: j.d, kind, goods, rate: base };
        const job = { to: j.to, d: j.d, kind, goods: M.goods, rate: M.rate === 1 ? base : Math.round(base * M.rate) };
        if (M.limit) job.limit = Math.round(j.d / M.limit.per + M.limit.add);
        if (M.bonus) job.bonus = M.bonus;
        return job;
    });
}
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
export function groundAt(x, z) { let h = -25; for (const is of land) { const v = landH(is, x, z); if (v > h) h = v; } return h; }

// other modules can read these, but only this one can assign them: they go through these setters
export function setLand(v) { land = v; }

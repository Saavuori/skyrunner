import { noise, rng } from "../util.js";
import { MASS, SP, save } from "../progress.js";
import { EASY, island, landH, rwLocal } from "./islands.js";

// ---------- cargo and missions ----------
export const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
export const MISSION = {
    cargo: j => j.goods,
    passengers: () => "passengers: a smooth ride pays",
    medical: j => `medicine: ${mmss(j.limit)} limit`,
    glide: j => `check flight: engine cut, +${j.bonus}`,
};
export const CRATE = 50;
const GOODS = [["mail", 1], ["fresh fish", 1.25], ["spare parts", 1.1], ["medicine", 1.4], ["coconuts", 0.9], ["tools", 1.05], ["ice cream", 1.3], ["timber", 0.95]];
export const rangeEst = () => SP.cap / (SP.burn * 0.7) * 46;
// jobs from an island: the nearest airstrips already reached (or the next new one) that a full tank reaches with fuel to spare;
// the goods change after every delivery
export function jobsAt(is) {
    const r = rng(911 + is.n * 131 + save.trips * 977), out = [];
    for (let k = 0; k <= save.max + 1; k++) for (const id of k <= save.max ? [k, EASY + k] : [k]) {
        if (id === is.n) continue;
        const to = island(id), d = Math.hypot(to.rw.x - is.rw.x, to.rw.z - is.rw.z);
        if (d < rangeEst() * 0.8) out.push({ to: id, d });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, 3).map(j => {
        const [goods, f] = GOODS[Math.floor(r() * GOODS.length)], q = r(), base = Math.round((8 + 10 * j.d / 1000) * f);
        // missions: passengers who mind a rough ride, medicine against the clock, and a check flight where the
        // examiner cuts the engine on the way in; plain cargo the rest of the time
        const kind = save.max >= 1 && q < 0.2 ? "passengers" : save.max >= 2 && q < 0.33 ? "medical" : save.max >= 3 && q < 0.42 ? "glide" : "cargo";
        if (kind === "passengers") return { to: j.to, d: j.d, kind, goods: "passengers", rate: Math.round(base * 1.35) };
        if (kind === "medical") return { to: j.to, d: j.d, kind, goods: "medicine", rate: Math.round(base * 1.2), limit: Math.round(j.d / 38 + 75) };
        if (kind === "glide") return { to: j.to, d: j.d, kind, goods: "an examiner", rate: base, bonus: 150 };
        return { to: j.to, d: j.d, kind, goods, rate: base };
    });
}
// speeds for a total mass: the stall is where the wing's best lift (CL 1.6, +0.3 per flap notch) just carries the weight
export const stallV = (m, flaps) => Math.sqrt(m * 9.81 / (0.6125 * SP.S * (1.6 + SP.flap * flaps)));
const kts = v => Math.round(v * 1.944 / 5) * 5;
export const rotateKt = m => kts(stallV(m, 0) * 1.05), approachKt = m => kts(stallV(m, 2) * 1.4);
// a 1-D take-off roll at full power from a braked run-up, without flaps, lifting off a little above the stall
export function runEstimate(m, roll = 0.02, grade = 0) {
    const vlo = stallV(m, 0) * 1.03, h = 0.02;
    let v = 0, x = 0;
    for (let i = 0; i < 5000 && v < vlo; i++) {
        const qd = 0.6125 * v * v, a = (SP.thrust * (1 - v / 95) - qd * SP.S * 0.05 - roll * Math.max(0, m * 9.81 - qd * SP.S * 0.6)) / m - 9.81 * grade;
        v += a * h; x += v * h;
    }
    return x + vlo * 0.5;
}
// the heaviest load that still leaves thrust of a quarter of the weight, enough to climb away over the hills
export const liftCrates = () => Math.max(0, Math.min(SP.crates, Math.floor((SP.thrust / (0.25 * 9.81) - MASS) / CRATE)));

// how each surface rolls, brakes and shakes: rolling friction, share of the wheel brakes' grip, bump height (m).
// "rough" is everything off the strips: tufty grass and sand.
export const SURF = {
    paved: { name: "paved runway", roll: 0.02, brake: 1, bump: 0 },
    grass: { name: "grass strip", roll: 0.065, brake: 0.55, bump: 0.035 },
    gravel: { name: "gravel strip", roll: 0.045, brake: 0.7, bump: 0.025 },
    rough: { name: "rough ground", roll: 0.1, brake: 0.45, bump: 0.06 },
};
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

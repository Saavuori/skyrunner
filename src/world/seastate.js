// ---------- the sea now: the one sea state the flight model, the drawing and the sound read ----------
// world/waves.js is the model; this holds the state for the flight's wind and weather, made again when either
// changes (syncSea, called before the physics steps and before the frame is drawn), and the sea round the aircraft
// (the depth, the lee: nearSea, looked up again as the aircraft moves on).
import { OPEN, localSea, makeSea, phasesAt, reframeSea, seaAt, seaTop, setSea } from "./waves.js";

export const SEAS = setSea(makeSea(), 0, 0, "calm", 0.7);
let key = "0|0|calm|0.7";
export function syncSea(wind, kind, gust) {
    const k = wind.from + "|" + wind.spd + "|" + kind + "|" + gust;
    if (k !== key) { key = k; setSea(SEAS, wind.from, wind.spd, kind, gust); NEAR.x = 1e12; }
    return SEAS;
}
// a new flat frame (main.js reanchor): before() where the aircraft is in the old one, then, the wind turned and
// syncSea called, after() where it is in the new: the waves round it carry on unbroken
let held = null;
export function seaBefore(x, z) { held = phasesAt(SEAS, x, z); }
export function seaAfter(x, z) { if (held) reframeSea(SEAS, held, x, z); held = null; NEAR.x = 1e12; }
// The sea round a point: looked up at the middle of the 4 m square of the frame it is in, and again when it is in
// another (the ground's height is costly, and the depth and the lee change slowly). So it is a function of the place
// alone, whatever path led there.
const STEP = 4, NEAR = { x: 1e12, z: 0, L: { ...OPEN } };
export function nearSea(ground, x, z) {
    const cx = (Math.floor(x / STEP) + 0.5) * STEP, cz = (Math.floor(z / STEP) + 0.5) * STEP;
    if (cx !== NEAR.x || cz !== NEAR.z) { NEAR.x = cx; NEAR.z = cz; localSea(SEAS, ground, cx, cz, NEAR.L); }
    return NEAR.L;
}
export function forgetNear() { NEAR.x = 1e12; }
const _o = {};
// the surface's height at (x, z) and time t, with everything the place does to it (for effects, cameras and tests:
// the flight model keeps its own look-up)
export function seaHeight(ground, x, z, t) { return seaAt(SEAS, localSea(SEAS, ground, x, z, {}), x, z, t, _o).h; }
export { OPEN, seaAt, seaTop };

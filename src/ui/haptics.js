import { save } from "../progress.js";

// ---------- haptic feedback ----------
// A short buzz on a phone that can (navigator.vibrate; iPhones can't), when the setting is on: the wheels touching
// down (harder the harder they hit), the stall warning while it sounds, and the gear taking damage. A buzz never
// repeats faster than `gap` seconds for the same thing.
const last = {};
export const hapticsOn = () => !!(save.input ? save.input.haptics !== false : true) && typeof navigator.vibrate === "function";
export function buzz(kind, pattern, gap = 0) {
    if (!hapticsOn()) return false;
    const now = performance.now() / 1000;
    if (gap && last[kind] !== undefined && now - last[kind] < gap) return false;
    last[kind] = now;
    try { return navigator.vibrate(pattern) !== false; } catch (e) { return false; }
}
// the wheels touching down at sink m/s
export const buzzTouchdown = sink => buzz("touchdown", Math.round(14 + Math.min(3, sink) * 18));
// the stall warning: a short tick every half second while it lasts
export const buzzStall = () => buzz("stall", 22, 0.5);
// leaves brushing past
export const buzzLeaves = () => buzz("leaves", 12, 0.15);
// the gear damaged (a heavy or sideways landing) or broken
export const buzzGear = () => buzz("gear", [70, 40, 110]);

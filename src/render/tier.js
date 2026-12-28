import { save } from "../progress.js";
import { BASE, DRAW, OVER, TIERS } from "../data/graphics.js";

// ---------- which graphics tier is on ----------
// The one place that reads the player's Graphics setting (save.gfx: "auto" or a tier of src/data/graphics.js). A module
// with numbers for each tier asks tierOf(table, name); one that only needs to know when the tier has changed compares
// tier(). `part` (a PARTS name) is for what the player can set by itself: the trees on Ultra, the rest on Medium.
// ?gfx=low (or medium, high, ultra) picks one for this visit; a test's page sets window.__skyGfx, what Auto then is.
const has = v => TIERS.includes(v), own = v => has(v) ? v : null;
const asked = own(new URLSearchParams(location.search).get("gfx")), forced = own(window.__skyGfx);
export const PHONE = matchMedia("(pointer: coarse)").matches;
if (!has(save.gfx) && save.gfx !== "auto") save.gfx = "auto";
// Auto: what its test picked; before it has run, High on a computer and Low on a phone or tablet
export const autoTier = () => forced || own(save.gfxAuto && save.gfxAuto.tier) || (PHONE ? "low" : "high");
// (a tier picked in the address or by a test is not Auto's to change)
export const autoFixed = !!(asked || forced);
export const mainTier = () => asked || own(save.gfx) || autoTier();
export const tier = part => part && own(save.fx && save.fx[part]) || mainTier();
// a whole-desktop tier, or a phone's
export const full = part => BASE[tier(part)] === "high";
// what the renderer does on it
export const draw = part => DRAW[tier(part)];
// the entry of a data table { high, balanced } for the tier, with the tier's own changes (OVER[tier][name]) in it. The
// same object each time, so it can be compared
const made = new Map();
export function tierOf(table, name, part) {
    const t = tier(part), base = table[BASE[t]], over = OVER[t][name];
    if (over === undefined) return base;
    if (typeof base !== "object") return over;
    const key = t + "|" + name;
    if (!made.has(key)) {
        const o = { ...base };
        for (const k in over) o[k] = over[k] && typeof over[k] === "object" && !Array.isArray(over[k]) ? { ...base[k], ...over[k] } : over[k];
        made.set(key, o);
    }
    return made.get(key);
}

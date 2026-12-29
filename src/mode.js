import { MODE, OFF_CHART } from "./data/mode.js";
import { LEGACY_EASY, parseHome } from "./world/ids.js";

// ---------- which game this is ----------
// FREE: free flying (src/data/mode.js holds the switch), fixed for as long as the page is open. The address can ask for
// the other one (?mode=full, ?mode=free), and so can a test, by setting window.__skyMode before the page's scripts run
// (tests/mode.js). What it changes:
//   progress.js         the live save is free flying's own record (free.js), not the full game's
//   ui/freefly.js       the chooser (aircraft and place) in the menu, after a landing and from the pause menu; there is
//                       no hangar and no ground operations
//   game.js, tick.js    an arrival opens the chooser and pays nothing; the fuel never runs out
//   ui/atlas.js         no layers or lines about services, pay or ownership; "Guide me there" and "Start from here"
//   index.html          .full-only and .free-only elements (style.css, by body.free)
const asked = (globalThis.location && new URLSearchParams(location.search).get("mode")) || globalThis.__skyMode;
export const FREE = asked === "full" ? false : asked === "free" ? true : MODE.free;
// whether free flying leaves the place or strip `id` off its map and its list (data/mode.js OFF_CHART)
export const offChart = id => {
    const p = FREE && parseHome(id);
    if (!p) return false;
    return p.n >= LEGACY_EASY ? OFF_CHART.easy.includes(p.n - LEGACY_EASY) : OFF_CHART.main.includes(p.n);
};
if (globalThis.document) {
    document.body.classList.toggle("free", FREE);
    // the save slots are folded away in free flying only: the full game's menu has them in the open, without the fold
    const fold = document.querySelector("details.saved");
    if (fold && !FREE) fold.replaceWith(...[...fold.children].slice(1));
}

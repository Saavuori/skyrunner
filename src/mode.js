import { MODE } from "./data/mode.js";

// ---------- which game this is ----------
// FREE: free flying (src/data/mode.js holds the switch), fixed for as long as the page is open. The address can ask for
// the other one (?mode=full, ?mode=free), and so can a test, by setting window.__skyMode before the page's scripts run
// (tests/mode.js). What it changes:
//   progress.js         the live save is free flying's own record (free.js), not the full game's
//   ui/freefly.js       the chooser (aircraft and place) in the menu, after a landing and from the pause menu; there is
//                       no hangar and no ground operations
//   game.js, tick.js    an arrival opens the chooser and pays nothing; the tank fills wherever the aircraft stops
//   ui/atlas.js         no layers or lines about services, pay or ownership; "Guide me there" and "Start from here"
//   index.html          .full-only and .free-only elements (style.css, by body.free)
const asked = (globalThis.location && new URLSearchParams(location.search).get("mode")) || globalThis.__skyMode;
export const FREE = asked === "full" ? false : asked === "free" ? true : MODE.free;
if (globalThis.document) {
    document.body.classList.toggle("free", FREE);
    // the save slots are folded away in free flying only: the full game's menu has them in the open, without the fold
    const fold = document.querySelector("details.saved");
    if (fold && !FREE) fold.replaceWith(...[...fold.children].slice(1));
}

import { $ } from "../util.js";

// ---------- the menus and the map by gamepad ----------
// While a menu, a card or the map is up (never in flight, where these buttons fly the aircraft): the d-pad moves from
// button to button in the order they stand on the page, A presses the one marked, B goes back. Polled once a frame from
// ui/input.js; no other part of the game reads these.
const B = { ok: 0, back: 1, up: 12, down: 13, left: 14, right: 15, lb: 4, rb: 5 };
// (the title screen takes left, right, the shoulder buttons and back for itself: ui/title.js)
export const padHooks = {};
const was = {};
const PANELS = ["pChal", "pFly", "pMenu", "pPause", "pCrash"];
// what back means on each, where it means anything
const BACK = { pMap: "mapClose", pFly: "flyBack", pPause: "bResume", pChal: "chBack" };

export function padNav() {
    let g = null;
    try { g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(p => p && p.connected !== false); } catch (e) { /* no pads here */ }
    const hit = {};
    for (const [k, i] of Object.entries(B)) {
        const b = g && g.buttons && g.buttons[i], down = !!b && (typeof b === "object" ? b.pressed || b.value > 0.5 : b > 0.5);
        hit[k] = down && !was[k];
        was[k] = down;
    }
    // (the left stick, pushed to a side, as the d-pad)
    const x = g && g.axes ? g.axes[0] : 0, side = x > 0.6 ? 1 : x < -0.6 ? -1 : 0;
    if (side !== was.stick && padHooks.menu && $("pMenu").classList.contains("on") && !$("pMap").classList.contains("on")) hit[side > 0 ? "right" : "left"] = side !== 0;
    was.stick = side;
    if (!Object.values(hit).some(Boolean)) return;
    const scope = $("pMap").classList.contains("on") ? $("pMap") : PANELS.map($).find(p => p.classList.contains("on"));
    if (!scope) return;
    if (scope.id === "pMenu" && padHooks.menu && padHooks.menu(hit)) return;
    // (what is folded away in a closed list has boxes of its own, but is not there to press)
    const seen = e => !e.disabled && e.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true });
    const items = [...scope.querySelectorAll("button, summary, input:not([type=file])")].filter(seen), i = items.indexOf(document.activeElement);
    const step = hit.down || hit.right ? 1 : hit.up || hit.left ? -1 : 0;
    if (step) {
        const to = items[i < 0 ? step > 0 ? 0 : items.length - 1 : (i + step + items.length) % items.length];
        if (to) { to.focus({ preventScroll: true, focusVisible: true }); to.scrollIntoView({ block: "nearest" }); }
    } else if (hit.ok && i >= 0) items[i].click();
    else if (hit.back) { const e = BACK[scope.id] && $(BACK[scope.id]); if (e && seen(e)) e.click(); }
}

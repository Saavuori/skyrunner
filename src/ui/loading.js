// ---------- the cover before a flight ----------
// Pressing Fly (or Back to last airstrip, a challenge, a new place) is answered at once. If what is seen from the strip
// is not all there yet, a cover stands over the view with the place's name, its sign, a line of what is there, and the
// loading screen's own bar (index.html, window.__bar); it opens when the ground is made, the trees have their leaves,
// the scenery and the animals near by are in and their shaders are done. A challenge's cover is the same one. Meanwhile
// the aircraft stands. It always opens: a file that fails counts as done, after a while it offers ways out, and at the
// latest it opens by itself. (docs/ARCHITECTURE.md, "Loading")
import { $ } from "../util.js";
import { FREE } from "../mode.js";
import { save } from "../progress.js";
import { VIEW } from "../data/isleview.js";
import { islandOf } from "../world/islands.js";
import { atHome } from "../world/origin.js";
import { EL, epicDrawn, epicWooded } from "../world/epicland.js";
import { sceneryState } from "../world/scenery.js";
import { PIPES } from "../render/engine.js";
import { loading } from "../assets.js";
import { st } from "../flight/physics.js";
import { active, run as run_ } from "../run.js";
import { state } from "../game.js";
import { changeTier } from "./settings.js";
import { openName, signSvg } from "./startlist.js";

const TIPS = [
    "Land into the wind: watch the windsock.",
    "Two red and two white lights: you are on the glide path.",
    "Pull back gently at take-off. The aircraft flies when it is ready.",
    "Touch down early, close the throttle and hold the brake.",
    "The two gold beams mark your runway, the bright one nearer.",
    "Fly low over a new place to put it on your map.",
];
const LIMIT = 45000, AFTER_GROUND = 20000, SMALL = 20000;   // ms: the longest a cover stands (an island; an island once its ground is there; elsewhere)
const IDLE = 8000;   // ms: nothing at all on the way and still not there (a file failed for good): no use waiting
const SHOW_AFTER = 150;                                     // ms: a wait shorter than this needs no cover

const veil = $("veil"), bar = window.__bar(veil, 15000);
export const COVER = { armed: false, on: false, skip: false };
let idleAt = 0, since = 0, groundAt_ = 0, quiet = 0, heldT = 0, shown = "", put = 0, forced = false, tip = 0, most = {};
const menuBar = window.__bar($("menuBusy"), 1e9);
let busyT = 0, idleT = 0;

// a flight is about to start where the aircraft now stands (game.js spawnOn)
export function arm() { COVER.armed = true; since = groundAt_ = idleAt = quiet = 0; forced = false; most = {}; }
$("veilGo").onclick = () => { forced = true; };
bar.lower = veil.querySelector("[data-lower]");
// (the cover's own "Lower graphics" changes the setting in place: no reload, the flight stays)
bar.lower.onclick = () => { changeTier(() => { save.gfx = "low"; }); bar.lower.hidden = true; };

// islands chosen in a list but not yet flown from: made ready at once (world/epicland.js holds those of EL.want)
let held = null;
export function makeReady(is) {
    if (held) EL.want.delete(held);
    held = is && is.epic ? is.epic.key : null;
    if (held) EL.want.add(held);
}

const left = (name, n) => { most[name] = Math.max(most[name] || 0, n); return most[name] ? 1 - n / most[name] : 1; };
// what is still missing of what would be seen from the strip on isle (null: an island of the chain, or far from home)
function missing(isle) {
    const sc = sceneryState(), ground = !isle || epicDrawn(isle), trees = ground && (!isle || epicWooded(isle));
    let jobs = 0;
    if (isle) { for (const q of EL.jobs.queue) if (q.m.key === isle.key) jobs++; for (const q of EL.jobs.wait.values()) if (q.m.key === isle.key) jobs++; }
    let beasts = 0;
    if (isle) for (const id of loading.asked) if (id.startsWith(`creature.${isle.key}.`)) beasts++;
    const files = sc.pending + sc.queued + beasts, paint = PIPES.pending + (PIPES.put > put ? 1 : 0);
    put = PIPES.put;
    const parts = isle
        ? [[0.45, ground ? 1 : 0.9 * left("jobs", jobs)], [0.2, trees ? 1 : 0], [0.2, files ? 0.9 * left("files", files) : 1], [0.15, paint ? 0.9 * left("paint", paint) : 1]]
        : [[0.5, files ? 0.9 * left("files", files) : 1], [0.5, paint ? 0.9 * left("paint", paint) : 1]];
    const words = !ground ? `Building the land…` : !trees ? "Growing the trees…" : beasts ? "Letting the animals out…" : files ? "Fetching the scenery…" : "Painting the view…";
    return { ok: ground && trees && !files && !paint, idle: !files && !paint && !jobs && !EL.ready.length, ground, v: parts.reduce((a, [w, k]) => a + w * k, 0), words };
}

function dress(course) {
    const is = course ? run_.G.isle.main : islandOf(save.at), M = is.epic && (VIEW[is.epic.key] || {}).mark;
    const key = `${course ? run_.id : is.id}`;
    if (shown === key) return;
    shown = key;
    bar.reset();
    $("veilSign").innerHTML = signSvg(is);
    $("veilName").textContent = course ? run_.G.C.name : openName(is) || is.name;
    $("veilSay").textContent = course ? (run_.brief || run_.G.C.tag) : M ? `${openName(is) ? is.name + ": " : ""}${M.say}` : TIPS[tip++ % TIPS.length];
}

// behind the menu the islands' scenery comes piece by piece: a small line says that there is more on the way
function menuLine(now, busy) {
    const line = $("menuBusy");
    if (busy) { busyT ||= now; idleT = 0; } else { idleT ||= now; if (now - idleT > 500) busyT = 0; }
    const on = busyT > 0 && now - busyT > 300;
    if (line.hidden !== !on) { line.hidden = !on; if (on) { menuBar.reset(); menuBar.at(0.05, 0.95); } }
}

// once a frame (main.js). true: the flight waits
export function coverFrame(now) {
    // (a challenge waits for its island too, in either game, before the aircraft moves: src/run.js)
    const course = active() && !run_.over && run_.t === 0 && state === "fly";
    if (COVER.armed && state === "fly" && st.vel.lengthSq() >= 1) COVER.armed = false;   // (flying already)
    const flight = !course && COVER.armed && state === "fly";
    const preview = !course && FREE && state === "menu" && st.vel.lengthSq() < 1;
    if (state === "menu") menuLine(now, sceneryState().pending > 0 || PIPES.pending > 0); else if (!$("menuBusy").hidden) { $("menuBusy").hidden = true; busyT = 0; }
    const isle = atHome() && (course ? run_.G.isle : (flight || preview) && islandOf(save.at).epic) || null;
    let on = false, m = null;
    if (course || flight || preview && isle) {
        m = missing(isle);
        if (course && !isle) m.ok = false;
        // it has to have been so for a few frames on end (a thing is asked for when it is first drawn); trying a
        // challenge again, all is there, and the first time there is long enough to read the one line that matters
        quiet = m.ok ? quiet + 1 : 0;
        since ||= now;
        if (m.ground) groundAt_ ||= now;
        const need = course ? (run_.seen ? 2 : 20) : preview ? 1 : 3;
        if (m.ok || !m.idle) idleAt = 0; else idleAt ||= now;
        const long = !course && idleAt && now - idleAt > IDLE || (!isle ? now - since > SMALL : now - since > LIMIT && !(groundAt_ && now - groundAt_ < AFTER_GROUND));
        on = !forced && !long && (quiet < need || course && run_.brief && now - (heldT ||= now) < 3500);
        if (!on) { if (course) run_.seen = true; if (flight) COVER.armed = false; heldT = 0; }
    } else { quiet = heldT = since = groundAt_ = idleAt = 0; }
    EL.first = on && isle ? isle.key : null;
    // (a cover only for a wait worth one)
    // (behind the menu at once: a place just picked would else be seen as open sea until it is made)
    // (no ground yet: that is never over in a moment)
    const see = on && (!course && !m.ground || course && !!run_.brief || COVER.on || !m.ok && now - since >= SHOW_AFTER);
    if (see && !COVER.on && preview) COVER.skip = true;
    if (see) { dress(course); bar.at(m.v, Math.min(0.99, m.v + 0.2), m.words); }
    else if (!on) shown = "";
    veil.classList.toggle("wait", see); COVER.on = see;
    return on;
}

// A button that starts a flight: answered in the next frame, the flight itself begins just after. (Only for a real press:
// a script's click, as in the tests, starts it at once.)
export function press(button, go) {
    button.onclick = e => {
        if (!e.isTrusted) return go();
        if (button.classList.contains("going")) return;
        button.classList.add("going");
        let ran = false;
        const run = () => {
            if (ran) return;
            ran = true;
            button.classList.remove("going");
            go();
            // the cover, if one is needed, is on screen before the first heavy frame
            const course = active() && !run_.over && run_.t === 0, isle = atHome() && (course ? run_.G.isle : islandOf(save.at).epic) || null;
            if (state === "fly" && (course || COVER.armed) && !missing(isle).ok) {
                since = performance.now() - SHOW_AFTER; dress(course); bar.at(0.04, 0.2, "Building the land…");
                veil.classList.add("wait"); COVER.on = true; COVER.skip = true;
            }
        };
        // (once the pressed button has been drawn; not by requestAnimationFrame, which the tests hold for the game's frames)
        button.animate(null, 1).finished.then(() => setTimeout(run, 0), run);
        setTimeout(run, 200);
    };
}

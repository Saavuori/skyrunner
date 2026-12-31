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
import { warmPending, warmStart, warmStep } from "../render/warm.js";
import { LOAD } from "../world/load.js";
import { POST } from "../render/post.js";
import { camera, renderer, scene } from "../render/graphics.js";
import { assetUrl, loading } from "../assets.js";
import { st } from "../flight/physics.js";
import { active, run as run_ } from "../run.js";
import { state } from "../game.js";
import { changeTier } from "./settings.js";
import { openName, signSvg } from "./startlist.js";

const LIMIT = 45000, AFTER_GROUND = 8000, SMALL = 6000;   // ms: the longest a cover stands (an island; an island once its ground is there; elsewhere)
const IDLE = 8000;   // ms: nothing at all on the way and still not there (a file failed for good): no use waiting
const VIEW_OF = { renderer, camera, scene, post: POST };
const WARM_MOST = 500;                                      // ms: the longest the cover stays for shaders alone (render/warm.js)
const SHOW_AFTER = 150;                                     // ms: a wait shorter than this needs no cover

const veil = $("veil"), bar = window.__bar(veil, 15000);
// (log: when each part of the wait that stands was first done, ms from its start: for measuring the bar's weights)
export const COVER = { armed: false, on: false, skip: false, pressed: false, log: {} };
let idleAt = 0, since = 0, groundAt_ = 0, quiet = 0, heldT = 0, shown = "", put = 0, forced = false, most = {};
const menuBar = window.__bar($("menuBusy"), 1e9);
let busyT = 0, idleT = 0;

// a flight is about to start where the aircraft now stands (game.js spawnOn)
export function arm() { COVER.armed = true; since = groundAt_ = idleAt = quiet = 0; forced = false; most = {}; COVER.log = {}; warmed = again = false; readyAt = 0; rolls = 0; }
let warmed = false, again = false, readyAt = 0, rolls = 0;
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

// In the air a shader is put together only at a calm moment (wings near level, neither climbing nor sinking much, no island
// within CALM m), and only the rock of an island one is coming up to: under COMING m, so that it is there before the 9000 m
// from which it is drawn
const CALM = 1500, COMING = 14000;
const calm = () => Math.abs(st.vel.y) < 2 && st.w.lengthSq() < 0.01 && st.q.x * st.q.x + st.q.z * st.q.z < 0.01 && ![...EL.views.values()].some(V => V.near < CALM);
const coming = o => o.name.startsWith("epic solid") && o.parent && o.parent.userData.epicView && o.parent.userData.epicView.near < COMING;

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
    // (by the times measured: an island's ground is most of the wait; files and shaders mostly run beside it)
    const parts = isle
        ? [[0.6, ground ? 1 : 0.9 * left("jobs", jobs)], [0.1, trees ? 1 : 0], [0.2, files ? 0.9 * left("files", files) : 1], [0.1, paint ? 0.9 * left("paint", paint) : 1]]
        : [[0.5, files ? 0.9 * left("files", files) : 1], [0.5, paint ? 0.9 * left("paint", paint) : 1]];
    const words = !ground ? "Raising the mountains…" : !trees ? "Planting the trees…" : beasts ? "Letting the animals out…" : files ? "Bringing in the scenery…" : "Warming the engine…";
    return { done: { ground, trees, files: !files, paint: !paint }, ok: ground && trees && !files && !paint, idle: !files && !paint && !jobs && !EL.ready.length, ground, v: parts.reduce((a, [w, k]) => a + w * k, 0), words };
}

// ---------- the pictures behind the cover ----------
// A still of each big island and of Home Key, taken in the game (tests/shots.js "cover-"), in assets/loading/. Fetched when the
// menu stands (the place one is at first), so that a press finds them there; until one is, the cover is plain blue.
const PICS = new Map(), PIC_KEYS = ["home", ...Object.keys(VIEW)];
export const picKey = is => is.epic && PIC_KEYS.includes(is.epic.key) ? is.epic.key : "home";
// the picture's address once it is here and unpacked, null if it can't be had; asked for once
export function picture(key) {
    if (!PICS.has(key)) PICS.set(key, assetUrl(`loading.${key}`).then(async url => {
        if (!url) return null;
        const img = new Image(); img.src = url;
        await img.decode();
        return url;
    }).catch(() => null));
    return PICS.get(key);
}
let picsAsked = false;
function fetchPictures() {
    if (picsAsked) return;
    picsAsked = true;
    const first = picKey(islandOf(save.at));
    (async () => { for (const key of [first, ...PIC_KEYS.filter(k => k !== first)]) await picture(key); })();
}

// the cover's picture, words and sign for the place a flight starts on; the bar begins anew for another one
// (to: {is, id, name, say}: what a challenge says of itself)
function dress(to) {
    const is = to.is, M = is.epic && (VIEW[is.epic.key] || {}).mark, key = `${to.id || is.id}`;
    const pic = $("veilPic");
    if (shown !== key) {
        shown = key;
        bar.reset();
        $("veilSign").innerHTML = M ? signSvg(is) : "";
        pic.style.backgroundImage = "";
        // (the slow push in begins again)
        pic.style.animation = "none"; void pic.offsetWidth; pic.style.animation = "";
    }
    // (the picture as soon as it is here, if the cover is still for this place)
    pic.dataset.key = key;
    if (!pic.style.backgroundImage) picture(picKey(is)).then(url => { if (url && pic.dataset.key === key) pic.style.backgroundImage = `url("${url}")`; });
    $("veilName").textContent = to.name || openName(is) || is.name;
    $("veilSay").textContent = to.say || (M ? `${openName(is) ? is.name + ": " : ""}${M.say}` : "");
}
const destination = course => course ? { is: run_.G.isle.main, id: run_.id, name: run_.G.C.name, say: run_.brief || run_.G.C.tag } : { is: islandOf(save.at) };

// behind the menu the islands' scenery comes piece by piece: a small line says that there is more on the way
function menuLine(now, busy) {
    const line = $("menuBusy");
    if (busy) { busyT ||= now; idleT = 0; } else { idleT ||= now; if (now - idleT > 500) busyT = 0; }
    const on = busyT > 0 && now - busyT > 300;
    if (line.hidden !== !on) { line.hidden = !on; if (on) { menuBar.reset(); menuBar.at(0.05, 0.95); } }
}

// once a frame (main.js). true: the flight waits
export function coverFrame(now) {
    // (a button has just been pressed: the cover is up, and what it starts has not begun)
    if (state === "menu") fetchPictures();
    if (COVER.pressed) return false;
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
        // (under the cover, everything that is built is put together: no island's first look is then in the air)
        if (m.ground && !warmed) { warmed = true; warmStart(); }
        if (warmed) warmStep(12, VIEW_OF);
        // (once more when all else is there: the flocks, the reef and what the meetings brought are built under the cover too)
        if (warmed && !again && m.ok && !warmPending()) { again = true; warmStart(); }
        if (!on && !forced && !long && warmPending() && now - (readyAt ||= now) < WARM_MOST) on = true;
        if (!on) { if (course) run_.seen = true; if (flight) COVER.armed = false; heldT = 0; }
    } else {
        quiet = heldT = since = groundAt_ = idleAt = 0;
        // (what the cover had no time for, one now and then: while the aircraft stands (on the roll one of them was a jolt of its own); in the
        // air only the rock one is flying towards, at a calm moment. Islands built meanwhile are taken in while it stands)
        if (state === "fly" && st.wheels > 0) {
            const standing = st.vel.lengthSq() < 2;
            if (standing && warmed && !warmPending() && rolls % 120 === 0) warmStart();
            if (++rolls % 6 === 0 && standing && warmPending()) warmStep(0, VIEW_OF);
        } else if (state === "fly" && warmed && !st.wheels && ++rolls % 60 === 0 && calm()) {
            if (rolls % 600 === 0) warmStart();
            warmStep(0, VIEW_OF, coming);
        }
    }
    // how hard the workers may go (world/load.js): all out under the cover and while standing
    const down = st.wheels > 0 || st.afloat > 0;
    LOAD.ground = state === "fly" && (on || down);
    LOAD.flying = state === "fly" && !on && !(down && st.vel.lengthSq() < 2);
    EL.first = on && isle ? isle.key : null;
    // (a cover only for a wait worth one)
    // (behind the menu at once: a place just picked would else be seen as open sea until it is made)
    // (no ground yet: that is never over in a moment)
    const see = on && (!course && !m.ground || course && !!run_.brief || COVER.on || !m.ok && now - since >= SHOW_AFTER);
    if (see && !COVER.on && preview) COVER.skip = true;
    if (m && since) for (const k of ["ground", "trees", "files", "paint"]) if (m.done[k] && COVER.log[k] === undefined) COVER.log[k] = Math.round(now - since);
    // (never full while something is still on the way)
    if (see) { dress(destination(course)); bar.at(Math.min(0.95, m.v), Math.min(0.95, m.v + 0.2), m.words); }
    else if (!on) shown = "";
    veil.classList.toggle("wait", see); veil.classList.toggle("front", see && state !== "menu"); COVER.on = PIPES.covered = see;
    // (render/engine.js counts what holds the picture up once the cover has lifted)
    if (see) { PIPES.sync.length = 0; PIPES.gone = {}; PIPES.waits.length = 0; PIPES.lifted = false; } else if (!PIPES.lifted) { PIPES.lifted = true; PIPES.since = performance.now(); }
    return on;
}

// A flight the player starts is answered at once: the cover goes up over everything with the place it starts from
// (to), nothing more of the view is drawn (main.js, COVER.pressed: the graphics card is free to show the cover), and the
// flight's heavy work (go) begins only when the cover is on the screen: two frames have gone by with it, and the card has
// done what it was given.
export function starting(to, go) {
    // (a script's click, as in the tests, starts it at once)
    if (window.event && window.event.isTrusted === false) return go();
    if (COVER.pressed) return;
    forced = false; shown = ""; dress(to); bar.at(0.03, 0.15, "Getting ready…");
    veil.classList.add("wait", "front"); COVER.pressed = COVER.on = PIPES.covered = true;
    let ran = false;
    const run = () => {
        if (ran) return;
        ran = true;
        COVER.pressed = false;
        go();
    };
    // (a frame is waited for by an animation's end, not by requestAnimationFrame, which the tests hold for the game's
    // own. The long timer is only for a page whose frames don't come: one nobody sees)
    const frame = () => veil.animate(null, 1).finished;
    frame().then(frame).then(() => renderer.backend.device.queue.onSubmittedWorkDone()).then(() => setTimeout(run, 0), run);
    setTimeout(run, 4000);
}
// a button that starts one (to(): where it starts). A script's click, as in the tests, starts it at once.
export function press(button, go, to) {
    button.onclick = e => e.isTrusted && to ? starting(to(), go) : go();
}

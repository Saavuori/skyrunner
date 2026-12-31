// ---------- the title screen ----------
// Free flying's menu (style.css, body.free #pMenu; the elements are in index.html). Two steps over one full-screen
// picture: browse the islands and Choose one, then browse the aircraft and Fly. The pictures are the cover's stills
// (ui/loading.js), and while they cover the view it is drawn only now and then. (docs/ARCHITECTURE.md, "The title screen")
import { $ } from "../util.js";
import { FREE } from "../mode.js";
import { AC, save } from "../progress.js";
import { FLY_GOOD, FLY_WORDS, OPEN_ISLES, PLACE_WORDS } from "../data/mode.js";
import { byId, islandOf } from "../world/islands.js";
import { epicPlaceId } from "../world/ids.js";
import { stripSuits } from "../world/jobs.js";
import { bearing, compass } from "../discovery.js";

import { picture, picKey } from "./loading.js";
import { BUILD, DATE, NEWS } from "../version.js";
import { choose } from "./freefly.js";
import { renderer } from "../render/graphics.js";
import { autoWanted } from "../render/quality.js";
import { padHooks } from "./padnav.js";

const IDLE = 30000, TURN = 8000;   // ms: nobody touches anything, then the pictures go round by themselves, each so long
const HOME = "home.strip.00";
const menu = $("pMenu"), bg = $("titleBg"), slides = [...bg.querySelectorAll(".slide")], strip = menu.querySelector(".bstrip"), shot = menu.querySelector(".bshot");
const T = { step: 1, i: 0, plane: 0, layer: 0, pic: "", key: "", at: "", looked: 0, touched: 0, turned: 0, shown: false, next: null, changing: false, frame: 0, fresh: 0, drawing: false };

// the places: Home Key and the big islands, and the one the aircraft stands at if it is none of those
function places() {
    const list = [HOME, ...Object.keys(OPEN_ISLES).map(k => byId(epicPlaceId(k))).filter(p => p && p.rw).map(p => p.rw.id)].map(id => islandOf(id));
    const here = islandOf(save.at);
    if (!list.some(p => p.id === here.id)) list.push(here);
    return list;
}
const planes = () => Object.keys(AC);
const isHome = is => is.rw.id === HOME;
const WAY = { N: "north", NE: "north-east", E: "east", SE: "south-east", S: "south", SW: "south-west", W: "west", NW: "north-west" };
const far = m => m >= 10000 ? `${Math.round(m / 1000)} km` : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
function facts(is) {
    const home = islandOf(HOME), out = [];
    if (!isHome(is)) out.push(`${far(Math.hypot(is.rw.x - home.rw.x, is.rw.z - home.rw.z))} ${WAY[compass(bearing(home.rw.x, home.rw.z, is.rw.x, is.rw.z))]} of home`);
    const E = is.epic, all = E ? E.D.finds.length : 0;
    if (all) {
        const left = all - E.D.finds.filter(f => save.finds.includes(`epic.${E.key}.find.${f.id}`)).length;
        out.push(left ? `${left} secret${left > 1 ? "s" : ""} still to find` : "every secret found");
    }
    return out.join(" · ");
}
const warning = (is, id) => { const w = stripSuits(is.rw, AC[id].jet); return w ? `Careful: this strip is ${w} for this aircraft` : ""; };

// the picture behind: the island's still. From the menu's first moment a still covers the view: a new one fades in over
// the one shown, which stays at full until the new one is, and only then goes (both fading at once let the view through)
function behind(key) {
    if (key === T.pic) return;
    T.pic = key;
    picture(key).then(url => { if (url && T.pic === key) { T.next = url; change(); } });
}
// one change at a time, so that the still that covers is never taken for the next one; the last asked for follows
function change() {
    if (T.changing || !T.next) return;
    const next = slides[T.layer ^ 1], was = slides[T.layer];
    next.style.backgroundImage = `url("${T.next}")`;
    T.next = null; T.changing = true; T.layer ^= 1; T.shown = true;
    next.style.animation = "none"; void next.offsetWidth; next.style.animation = "";
    next.style.zIndex = 1; was.style.zIndex = 0;
    next.classList.add("on");
    const done = () => {
        was.style.transition = "none"; was.classList.remove("on"); void was.offsetWidth; was.style.transition = "";
        T.changing = false; change();
    };
    // (the fade's own end; a menu not on screen has none, and it is done at once)
    Promise.all(next.getAnimations().filter(a => a.transitionProperty === "opacity").map(a => a.finished)).then(done, done);
}
const thumb = (el, key) => picture(key).then(url => { if (url) el.style.backgroundImage = `url("${url}")`; });

// the strip of cards: the places or the aircraft, whichever is being chosen
function cards() {
    const list = T.step === 1 ? places() : planes(), key = `${T.step}|${T.step === 1 ? list.map(p => p.rw.id) : list}`;
    if (strip.dataset.key !== key) {
        strip.dataset.key = key;
        strip.replaceChildren(...list.map((p, k) => {
            const b = document.createElement("button"), pic = document.createElement("i"), name = document.createElement("b"), note = document.createElement("small");
            b.type = "button"; b.className = "bcard"; b.dataset.id = T.step === 1 ? p.rw.id : p; b.append(pic, name, note);
            name.textContent = T.step === 1 ? p.name : AC[p].name;
            thumb(pic, T.step === 1 ? picKey(p) : `ac-${p}`);
            b.onclick = () => go(k);
            return b;
        }));
    }
    const at = T.step === 1 ? T.i : T.plane;
    [...strip.children].forEach((b, k) => {
        const p = list[k];
        b.classList.toggle("sel", k === at); b.setAttribute("aria-pressed", k === at);
        b.lastChild.textContent = T.step === 2 ? p === save.plane ? "Flown last" : "" : p.id === islandOf(save.at).id ? isHome(p) ? "Home · you are here" : "You are here" : isHome(p) ? "Home" : "";
    });
    const c = strip.children[at];
    if (c && strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: c.offsetLeft - (strip.clientWidth - c.offsetWidth) / 2 });
}
function render() {
    const all = places(), is = T.step === 1 ? all[T.i] : islandOf(save.at), id = planes()[T.plane];
    const q = s => menu.querySelector(s);
    menu.classList.toggle("step2", T.step === 2); $("bBack").hidden = T.step === 1;
    q(".bkick").textContent = T.step === 1 ? "" : `From ${is.name}`;
    q(".bname").textContent = T.step === 1 ? is.name : AC[id].name;
    q(".bsay").textContent = T.step === 1 ? PLACE_WORDS[is.epic ? is.epic.key : isHome(is) ? "home" : ""] || "Palms, beaches and short strips." : FLY_WORDS[id];
    q(".bfacts").textContent = T.step === 1 ? facts(is) : warning(is, id) || FLY_GOOD[id];
    behind(picKey(is));
    if (T.step === 2) { shot.style.backgroundImage = ""; const want = id; picture(`ac-${id}`).then(url => { if (url && planes()[T.plane] === want) shot.style.backgroundImage = `url("${url}")`; }); }
    cards();
    // (the neighbours, fetched ahead)
    if (T.step === 1) for (const d of [1, -1]) picture(picKey(all[(T.i + d + all.length) % all.length]));
    else for (const d of [1, -1]) picture(`ac-${planes()[(T.plane + d + planes().length) % planes().length]}`);
}
function go(k) {
    const n = (T.step === 1 ? places() : planes()).length, v = ((k % n) + n) % n;
    if (T.step === 1) T.i = v; else T.plane = v;
    render();
}
const move = d => go((T.step === 1 ? T.i : T.plane) + d);
function step(n) {
    T.step = n;
    if (n === 2) T.plane = Math.max(0, planes().indexOf(save.plane));
    else T.i = Math.max(0, places().findIndex(p => p.id === islandOf(save.at).id));
    render();
    (n === 1 ? $("bChoose") : $("bPlay")).focus({ preventScroll: true });
}
$("bChoose").onclick = () => {
    const is = places()[T.i];
    if (is.id !== islandOf(save.at).id) choose({ at: is.rw.id });
    T.at = save.at;
    step(2);
};
$("bBack").onclick = () => step(1);
// (before the button's own work, ui/loading.js press: the aircraft shown is the one flown)
const takePlane = () => { if (FREE && T.step === 2 && planes()[T.plane] !== save.plane) choose({ plane: planes()[T.plane] }); };
$("bPlay").addEventListener("click", takePlane, true);
menu.querySelector(".prev").onclick = () => move(-1);
menu.querySelector(".next").onclick = () => move(1);
$("bMapMenu").onclick = menu.querySelector(".bsmall").onclick = () => menu.querySelector(".picker [data-map]").click();

// Enter, A or Start: on to the next step, then away
function onward() {
    if (T.step === 1) return $("bChoose").onclick();
    takePlane();
    $("bPlay").onclick({ isTrusted: true });
}
const up = () => FREE && menu.classList.contains("on") && !$("pLoad").classList.contains("on") && !$("pMap").classList.contains("on");

// the first picture behind: the loading screen's own, at once, with no fade
const FIRST = "assets/loading/first.webp";
function first() {
    const s = slides[T.layer];
    s.style.backgroundImage = `url("${FIRST}")`; s.style.transition = "none"; s.classList.add("on");
    s.animate(null, 1).finished.then(() => { s.style.transition = ""; });
    T.shown = true;
}
// put there before the loading screen goes (main.js), once it is unpacked: else the menu's first moment shows the view
// behind it, not yet made. A picture that fails, or takes longer than FIRST_WAIT, holds nothing up
const FIRST_WAIT = 3000;   // ms
export function titleReady() {
    if (!FREE) return Promise.resolve();
    const img = new Image(); img.src = FIRST;
    return Promise.race([img.decode().then(() => { if (!T.shown) first(); }, () => {}), new Promise(ok => setTimeout(ok, FIRST_WAIT))]);
}

// ---------- once a frame, while the menu is up (main.js) ----------
export function titleFrame(now) {
    if (!FREE) return;
    if (!T.looked) {
        // (the loading screen's own picture is there already: nothing to wait for before the first is in)
        if (!T.shown) first();
        T.touched = now; T.key = ""; T.step = 1; T.at = "";
    }
    if (!T.looked || now - T.looked > 500) {
        const fresh = !T.looked;
        T.looked = now;
        const key = `${save.at}|${save.plane}|${save.finds.length}`;
        if (key !== T.key) {
            // (a place picked elsewhere, on the map: shown as any other)
            if (T.at !== save.at) { T.at = save.at; T.i = Math.max(0, places().findIndex(p => p.id === islandOf(save.at).id)); }
            T.key = key; render();
        }
        if (fresh && matchMedia("(pointer: fine)").matches) $("bChoose").focus({ preventScroll: true });
    }
    // (left alone, the islands go round: what is chosen stays as it is)
    if (T.step === 1 && now - T.touched > IDLE && now - T.turned > TURN) { T.turned = now; if (now - T.touched > IDLE + TURN) move(1); }
}
export function titleGone() { T.looked = 0; T.fresh = 0; }
// whether the view behind need not be drawn this frame: the loading screen or the pictures cover it. It still is, so that
// what is made ready for the flight has its shaders made (busy: something is on its way; else now and then), but never a
// frame on top of one the card has not finished: a queue of hidden frames keeps the menu itself from reaching the screen.
// Nor in the menu's first frames: its own picture and words come first.
export function titleCovers(busy, loading) {
    if (!FREE || !(loading || T.shown)) return false;
    // (Auto's test measures the view behind the menu: it is drawn in full meanwhile, render/quality.js)
    if (!loading && T.fresh >= 3 && autoWanted()) return false;
    if (T.drawing || !loading && (T.fresh++ < 3 || !busy && ++T.frame % 8 !== 0)) return true;
    T.drawing = true;
    // (asked once this frame's work has been handed over)
    const done = () => { T.drawing = false; };
    queueMicrotask(() => renderer.backend.device.queue.onSubmittedWorkDone().then(done, done));
    return false;
}

const wake = () => { T.touched = performance.now(); };
for (const ev of ["pointermove", "pointerdown", "keydown", "focusin", "wheel", "touchstart"]) addEventListener(ev, wake, { passive: true });
addEventListener("keydown", e => {
    if (!up()) return;
    const c = e.code;
    if (c === "ArrowLeft" || c === "ArrowRight" || c === "KeyA" || c === "KeyD") { e.preventDefault(); move(c === "ArrowLeft" || c === "KeyA" ? -1 : 1); }
    else if ((c === "Escape" || c === "Backspace") && T.step === 2) { e.preventDefault(); step(1); }
    // (a button that has the focus is pressed by the browser)
    else if (c === "Enter" && !e.repeat && !(e.target.closest && e.target.closest("button,summary,input,select"))) { e.preventDefault(); onward(); }
});
let wheeled = 0;
menu.addEventListener("wheel", e => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!up() || Math.abs(d) < 10 || e.target.closest("details") || performance.now() - wheeled < 250) return;
    wheeled = performance.now(); move(d > 0 ? 1 : -1);
}, { passive: true });
let from = null;
menu.addEventListener("pointerdown", e => { from = e.pointerType !== "mouse" && !e.target.closest(".bstrip,details") ? [e.clientX, e.clientY] : null; });
menu.addEventListener("pointerup", e => {
    if (!from || !up()) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    from = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
});
if (FREE) {
    // (one quiet line at the bottom: the small islands, saved games, how to fly, and the version, its news on hovering)
    const foot = menu.querySelector(".foot"), ver = menu.querySelector(".card>.ver");
    ver.dataset.short = "1"; ver.textContent = `Version ${BUILD} · ${DATE}`; ver.title = NEWS;
    foot.prepend(menu.querySelector(".bsmall")); foot.append(ver);
    padHooks.menu = hit => {
        wake();
        if (hit.left || hit.lb) move(-1);
        else if (hit.right || hit.rb) move(1);
        else if (hit.back && T.step === 2) step(1);
        else if (hit.ok && !menu.contains(document.activeElement)) onward();
        else return false;
        return true;
    };
    padHooks.start = () => { if (up()) onward(); };
}

// ---------- the title screen ----------
// Free flying's menu as a title screen (style.css, body.free #pMenu; the buttons and lists are the menu's own, index.html and
// ui/freefly.js). Behind it great moments of the islands: the cover's stills (ui/loading.js), drifting slowly and fading
// from one to the next; while they cover the view it is drawn only now and then. Beside the choices: what one has, and what
// to go for next. When nobody touches anything it fades back to the title and Fly. (docs/ARCHITECTURE.md, "The title screen")
import { $ } from "../util.js";
import { FREE } from "../mode.js";
import { AC, save } from "../progress.js";
import { FLY_WORDS, OPEN_ISLES } from "../data/mode.js";
import { RECORDS } from "../data/records.js";
import { CHALLENGES } from "../data/challenges.js";
import { medal } from "../challenges.js";
import { byId, islandOf } from "../world/islands.js";
import { epicPlaceId } from "../world/ids.js";
import { bearing, compass } from "../discovery.js";
import { board } from "../run.js";
import { markOf, openName } from "./startlist.js";
import { picture, picKey } from "./loading.js";

// the moments, in their order: the still's name and what it is called
const MOMENTS = [["choir", "The Choir's channel"], ["lanternwell", "The Well"], ["skyglass", "The mirror at Skyglass"], ["veilcrown", "Veilcrown"],
    ["emberhorn", "Emberhorn's river of fire"], ["stillwater", "Stillwater's reef"], ["winterhark", "Winterhark's ice"], ["home", "Home Key"]];
const HOLD = 8000, CHOSEN = 16000, REST = 10000;   // ms: a picture; the picked island's; no touch until the rest fades
const bg = $("titleBg"), menu = $("pMenu"), slides = [...bg.querySelectorAll(".slide")], cap = bg.querySelector(".tname"), dots = bg.querySelector(".tdots");
dots.innerHTML = "<s></s>".repeat(MOMENTS.length);
const T = { at: 0, i: -1, layer: 0, shown: false, key: "", looked: 0, touched: 0, place: "", busy: false, frame: 0 };

function show(i, hold) {
    if (T.busy) return;
    T.busy = true;
    const [key, name] = MOMENTS[i];
    picture(key).then(url => {
        T.busy = false;
        if (!url) { T.i = i; T.at = performance.now(); return; }
        const next = slides[T.layer ^ 1], was = slides[T.layer];
        next.style.backgroundImage = `url("${url}")`;
        // (the slow drift begins again)
        next.style.animation = "none"; void next.offsetWidth; next.style.animation = "";
        next.classList.add("on"); was.classList.remove("on");
        T.layer ^= 1; T.i = i; T.at = performance.now() + (hold - HOLD); T.shown = true;
        cap.textContent = name;
        [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i));
    });
}

function first() {
    const s = slides[T.layer], i = MOMENTS.findIndex(m => m[0] === "veilcrown");
    s.style.backgroundImage = 'url("assets/loading/first.webp")'; s.style.transition = "none"; s.classList.add("on");
    s.animate(null, 1).finished.then(() => { s.style.transition = ""; });
    T.i = i; T.at = performance.now(); T.shown = true;
    cap.textContent = MOMENTS[i][1];
    [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i));
}

// ---------- what one has, and what to go for ----------
const far = m => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
const figure = (T_, v) => T_.unit === "m" ? far(v) : `${v} ${T_.unit}`;
const line = (k, v) => { const p = document.createElement("p"), i = document.createElement("i"), b = document.createElement("span"); i.textContent = k; b.textContent = v; p.append(i, b); return p; };
function nextGoal(here) {
    if (!save.trips && save.visited.length < 2) return "Your first flight: take off and land somewhere else";
    let best = null;
    for (const key of Object.keys(OPEN_ISLES)) {
        const is = byId(epicPlaceId(key));
        if (!is || !is.rw || save.visited.includes(is.rw.id)) continue;
        const d = Math.hypot(is.rw.x - here.rw.x, is.rw.z - here.rw.z);
        if (!best || d < best.d) best = { d, is };
    }
    if (best) return `Land on ${openName(best.is) || best.is.name}, ${far(best.d)} ${compass(bearing(here.rw.x, here.rw.z, best.is.rw.x, best.is.rw.z))}`;
    return "Every big island is behind you: beat your own records";
}
function records() {
    const out = [];
    for (const R of RECORDS) { const b = board.best(R.id); if (b && out.length < 2) out.push(`${R.name.toLowerCase()} ${figure(R, b.score)}`); }
    const medals = CHALLENGES.filter(c => { const b = board.best(c.id); return b && (b.medal ?? medal(b.score)); }).length;
    if (medals) out.push(`${medals} of ${CHALLENGES.length} medals`);
    const s = out.join(" · ");
    return s && s[0].toUpperCase() + s.slice(1);
}
function refresh() {
    const is = islandOf(save.at);
    $("bPlay").dataset.to = `${openName(is) || is.name} · ${AC[save.plane].name}`;
    const G = $("goals"), seen = Object.keys(OPEN_ISLES).filter(k => { const p = byId(epicPlaceId(k)); return p && p.rw && save.visited.includes(p.rw.id); }).length, r = records();
    G.replaceChildren(line("Next", nextGoal(is)), ...(r ? [line("Records", r)] : []), ...(seen ? [line("Explored", `${seen} of ${Object.keys(OPEN_ISLES).length} big islands, ${save.visited.length} airstrips`)] : []));
    // (the two cards' own lines: what is there and what to do, and the aircraft's character. In the style sheet's hands, so
    // that the buttons' words stay as they are)
    const E = is.epic, all = E ? E.D.finds.length : 0, found = E ? E.D.finds.filter(f => save.finds.includes(`epic.${E.key}.find.${f.id}`)).length : 0, M = markOf(is);
    const there = M ? M.say[0].toUpperCase() + M.say.slice(1) : "Palms, beaches and short strips";
    const todo = all ? found === all ? "Every secret here is found" : found ? `To do: ${all - found} of ${all} secrets left to find` : `To do: ${all} secrets to find` : "To do: pick an island on the horizon and go";
    const css = t => JSON.stringify(t).replace(/\\n/g, "\\a ");
    menu.style.setProperty("--isle-more", css(`${there}\n${todo}`));
    menu.style.setProperty("--plane-more", css(FLY_WORDS[save.plane] || ""));
    menu.style.setProperty("--isle-pic", "none");
    const key = picKey(is);
    picture(key).then(url => { if (url && picKey(islandOf(save.at)) === key) menu.style.setProperty("--isle-pic", `url("${url}")`); });
    // (and the aircraft's: assets/loading/ac-<id>.webp)
    const plane = save.plane;
    menu.style.setProperty("--plane-show", "none");
    picture(`ac-${plane}`).then(url => { if (url && save.plane === plane) { menu.style.setProperty("--plane-pic", `url("${url}")`); menu.style.setProperty("--plane-show", "block"); } });
}

// ---------- once a frame, while the menu is up (main.js) ----------
export function titleFrame(now) {
    if (!FREE) return;
    if (!T.looked) { wake(); if (matchMedia("(pointer: fine)").matches && !menu.contains(document.activeElement)) $("bPlay").focus({ preventScroll: true }); }
    if (!T.looked || now - T.looked > 500) {
        T.looked = now;
        const key = `${save.at}|${save.plane}|${save.visited.length}|${save.finds.length}|${save.trips}`;
        if (key !== T.key) {
            const moved = T.key && T.place !== save.at;
            T.key = key; T.place = save.at; refresh();
            // (a place just picked: its own picture, and it stays a while)
            const k = MOMENTS.findIndex(m => m[0] === picKey(islandOf(save.at)));
            if (moved && k >= 0) show(k, CHOSEN);
        }
    }
    // (the first is the loading screen's own picture, there already: nothing to wait for)
    if (!T.shown && !T.busy) first();
    else if (now - T.at > HOLD) show((T.i + 1) % MOMENTS.length, HOLD);
    menu.classList.toggle("rest", now - T.touched > REST);
}
export function titleGone() { T.looked = 0; }
// whether the view behind need not be drawn this frame: the pictures cover it. (Now and then it still is, so that what
// is made ready for the flight has its shaders made.) busy: something is on its way
export function titleCovers(busy) { return FREE && T.shown && !busy && ++T.frame % 8 !== 0; }

function wake() { T.touched = performance.now(); menu.classList.remove("rest"); }
for (const ev of ["pointermove", "pointerdown", "keydown", "focusin", "wheel", "touchstart"]) addEventListener(ev, wake, { passive: true });
$("bMapMenu").onclick = () => menu.querySelector(".picker [data-map]").click();

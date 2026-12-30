import { $ } from "../util.js";
import { AC, persist, save, spec } from "../progress.js";
import { FLY_WORDS } from "../data/mode.js";
import { islandOf } from "../world/islands.js";
import { onGateway, wantGateway } from "../world/fields.js";
import { isNight, applySky, setClock } from "../world/daytime.js";
import { visit } from "../discovery.js";
import { engGain, ac } from "../audio.js";
import { dressPlane } from "../plane/upgrades.js";
import { REC, startReplay } from "../replay.js";
import { arrival, play, show, spawnOn, state, taxiOn } from "../game.js";
import { openAtlas } from "./atlas.js";
import { listHtml, signSvg, starts, words } from "./startlist.js";
import { makeReady, press } from "./loading.js";
import { target } from "../game.js";
import { FREE } from "../mode.js";
export { starts };

// ---------- free flying's chooser ----------
// One control, the aircraft and the place to start from, in two places: the main menu (picks show at once behind it),
// and the card (#pFly) after a landing, from the pause menu and after a crash, where they wait for Fly. Every aircraft
// is there; the places are the dinosaur island, the ordinary islands and practice strips, whatever else has been found, and the mainland's
// first strip. What hasn't been found isn't listed. (src/mode.js; the full game has ui/hub.js instead)
const pick = { plane: null, at: null };
let why = "change", back = null;
const now = () => ({ plane: pick.plane || save.plane, at: pick.at || save.at });

// which choosers have their list of places unfolded, in it the small islands, and which their aircraft
const unfolded = new WeakSet(), smalls = new WeakSet(), hangar = new WeakSet();
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
function pickerHtml(el) {
    const P = now(), is = islandOf(P.at), [title, line] = words(is, P.plane), open = unfolded.has(el), crafts = hangar.has(el);
    // the island first; the aircraft folded away under it, like the list of places
    return `<div class="from"><button type="button" class="startbtn" data-unfold aria-expanded="${open}">${signSvg(is)}<span><i>Start from</i><b>${title}</b>${line ? `<small>${line}</small>` : ""}</span>${CHEV}</button><button class="alt" data-map>Map</button></div>
        <div class="startlist"${open ? "" : " hidden"}>${open ? listHtml({ at: P.at, plane: P.plane, fold: smalls.has(el) }) : ""}</div>
        <button type="button" class="startbtn craftbtn" data-crafts aria-expanded="${crafts}" style="--paint:${AC[P.plane].paint}"><span><i>Aircraft</i><b>${AC[P.plane].name}</b></span>${CHEV}</button>
        <div class="crafts" role="radiogroup" aria-label="Aircraft"${crafts ? "" : " hidden"}>${Object.entries(AC).map(([id, a]) => `<button class="craft${id === P.plane ? " sel" : ""}" role="radio" aria-checked="${id === P.plane}" data-plane="${id}" style="--paint:${a.paint}"><b>${a.name}</b><span>${FLY_WORDS[id] || ""}</span></button>`).join("")}</div>`;
}
// the chooser wherever it is showing, its list staying where it was scrolled to and the same button focused
export function syncPicker() {
    if (!FREE) return;
    for (const el of document.querySelectorAll(".picker")) {
        const top = (el.querySelector(".startlist") || {}).scrollTop, on = el.contains(document.activeElement) && document.activeElement.dataset;
        const q = on && (on.start ? `[data-start="${on.start}"]` : on.plane ? `[data-plane="${on.plane}"]` : "unfold" in on ? "[data-unfold]" : "crafts" in on ? "[data-crafts]" : "map" in on ? "[data-map]" : "");
        el.innerHTML = pickerHtml(el);
        const list = el.querySelector(".startlist"), d = el.querySelector("details");
        list.scrollTop = top || 0;
        if (d) d.addEventListener("toggle", () => d.open ? smalls.add(el) : smalls.delete(el));
        if (q) el.querySelector(q)?.focus({ preventScroll: true });
    }
}
// the picks made: the aircraft and the strip are the ones flown from now on
function apply() {
    const P = now(), is = islandOf(P.at);
    pick.plane = pick.at = null;
    if (P.at !== save.at) {
        save.at = P.at;
        // the mainland is an ocean away: arriving there is a visit, and its locals say where the next strips are
        if (is.gen) visit(save, P.at);
        if (save.dest === P.at || (save.dest && !!islandOf(save.dest).gen !== !!is.gen)) save.dest = null;
    }
    save.plane = P.plane;
    spec(); persist();
}
export function choose(what) {
    Object.assign(pick, what);
    // (an island picked in the card is begun on at once, not at Fly; in the menu it is stood on anyway)
    if (what.at) makeReady(islandOf(what.at));
    // in the menu the aircraft stands there at once
    if (state === "menu") { apply(); spawnOn(islandOf(save.at)); dressPlane(); }
    syncPicker();
}
export function flyNow() { apply(); play(); makeReady(null); }

// ---------- the card ----------
const TITLES = { change: "Change aircraft or place", crash: "Change aircraft or place" };
// w: "landed" (arrive in game.js), "change" (the pause menu) or "crash"
export function openFly(w) {
    why = w; back = w === "change" ? "pPause" : w === "crash" ? "pCrash" : null;
    pick.plane = pick.at = null;
    for (const el of document.querySelectorAll(".picker")) { unfolded.delete(el); smalls.delete(el); hangar.delete(el); }
    if (engGain) engGain.gain.setTargetAtTime(0, ac.currentTime, 0.2);
    render();
    show("pFly");
}
function render() {
    const landed = why === "landed", is = islandOf(save.at);
    $("flyTitle").textContent = landed ? `Landed at ${is.name}` : TITLES[why];
    $("flyNote").innerHTML = "";
    if (landed) for (const [t, cls] of report(is)) { const p = document.createElement("p"); p.className = cls; p.textContent = t; $("flyNote").appendChild(p); }
    $("flyGo").textContent = landed ? "Fly on" : "Fly";
    $("flyTaxi").hidden = !landed; $("flyReplay").hidden = !landed || REC.len < 20; $("flyBack").hidden = landed; $("flyMenu").hidden = !landed;
    $("flyMorning").hidden = !isNight();
    $("flyMenu").textContent = "Change island or aircraft";
    syncPicker();
}
// how the landing went and what the flight found, in lines
function report(is) {
    const A = arrival, L = A.ld, out = [];
    if (L) out.push([`${L.word} ${L.sink.toFixed(1)} m/s, stopped after ${L.used} of ${L.len} m.${L.best ? " Your shortest landing roll yet." : ""}`, "note"]);
    for (const n of A.notes) out.push([n, "found"]);
    if (A.first) out.push([`Your first landing ${is.gen ? "at" : "on"} ${is.name}.`, "note"]);
    if (A.leads.length) out.push([`Word at the strip: ${A.leads.length > 1 ? "there are places" : "there is a place"} out there no chart shows. Look for the dashed circle on the map.`, "found"]);
    return out;
}
press($("flyGo"), flyNow, () => ({ is: islandOf(now().at) }));
$("flyTaxi").onclick = () => taxiOn();
$("flyBack").onclick = () => show(back);
$("flyReplay").onclick = () => startReplay("landed");
$("flyMenu").onclick = () => $("bMenu").click();
$("flyMorning").onclick = () => { save.clock = setClock(6.2); applySky(true); persist(); render(); };
// (the way back leads to the title screen's first step, the islands: ui/title.js)
$("bChange").onclick = $("bChangeCrash").onclick = () => $("bMenu").click();
export const reopenLanded = () => { render(); show("pFly"); };

for (const el of document.querySelectorAll(".picker")) {
    el.addEventListener("click", e => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.plane) { hangar.delete(el); choose({ plane: b.dataset.plane }); el.querySelector("[data-crafts]").focus({ preventScroll: true }); }
        else if ("crafts" in b.dataset) {
            hangar.has(el) ? hangar.delete(el) : hangar.add(el);
            unfolded.delete(el);
            syncPicker();
            const s = el.querySelector("[data-crafts]");
            s.focus({ preventScroll: true });
            if (hangar.has(el)) s.scrollIntoView({ block: "start" });
        }
        else if ("unfold" in b.dataset) {
            unfolded.has(el) ? unfolded.delete(el) : unfolded.add(el);
            hangar.delete(el);
            syncPicker();
            const s = el.querySelector("[data-unfold]");
            s.focus({ preventScroll: true });
            // (the list comes into view under its button)
            if (unfolded.has(el)) s.scrollIntoView({ block: "start" });
        }
        else if (b.dataset.start) { unfolded.delete(el); choose({ at: b.dataset.start }); el.querySelector("[data-unfold]").focus({ preventScroll: true }); }
        else if ("map" in b.dataset) openAtlas({ mode: "pick", here: islandOf(now().at), target, plane: now().plane, onStart: id => choose({ at: id }) });
    });
}
if (FREE) {
    // the mainland's first strip takes a while to work out: it joins the list when it is known
    wantGateway(); onGateway(syncPicker);
}

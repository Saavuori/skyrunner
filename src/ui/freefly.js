import { $ } from "../util.js";
import { AC, persist, save, spec } from "../progress.js";
import { FLY_WORDS, OPEN_ISLES } from "../data/mode.js";
import { byId, islandOf } from "../world/islands.js";
import { SURF, stripSuits } from "../world/jobs.js";
import { epicPlaceId } from "../world/ids.js";
import { FD, onGateway, wantGateway } from "../world/fields.js";
import { isNight, applySky, setClock } from "../world/daytime.js";
import { CHARTED, level, visit } from "../discovery.js";
import { engGain, ac } from "../audio.js";
import { dressPlane } from "../plane/upgrades.js";
import { REC, startReplay } from "../replay.js";
import { arrival, play, show, spawnOn, state, taxiOn } from "../game.js";
import { openAtlas } from "./atlas.js";
import { target } from "../game.js";
import { FREE } from "../mode.js";

// ---------- free flying's chooser ----------
// One control, the aircraft and the place to start from, in two places: the main menu (picks show at once behind it),
// and the card (#pFly) after a landing, from the pause menu and after a crash, where they wait for Fly. Every aircraft
// is there; the places are the dinosaur island, the ordinary islands and practice strips, whatever else has been found, and the mainland's
// first strip. What hasn't been found isn't listed. (src/mode.js; the full game has ui/hub.js instead)
const pick = { plane: null, at: null };
let why = "change", back = null;
const now = () => ({ plane: pick.plane || save.plane, at: pick.at || save.at });

// what the list calls an island that is offered from the start (data/mode.js OPEN_ISLES), or nothing for any other
const openName = is => Object.keys(OPEN_ISLES).filter(k => is.id === epicPlaceId(k)).map(k => OPEN_ISLES[k])[0];
// the strips to start from, in groups, nearest home first
export function starts() {
    const G = { open: [], islands: [], practice: [], found: [], mainland: [] }, seen = new Set();
    const add = is => {
        if (!is || !is.rw || seen.has(is.id)) return;
        seen.add(is.id);
        (is.gen ? G.mainland : openName(is) ? G.open : is.epic ? G.found : is.easy ? G.practice : G.islands).push(is);
    };
    for (const id of Object.keys(save.places)) if (level(save, id) >= CHARTED) add(byId(id));
    add(islandOf(save.at));
    if (FD.gateway) add(FD.gateway);
    G.islands.sort((a, b) => a.n - b.n); G.practice.sort((a, b) => a.n - b.n);
    const order = Object.keys(OPEN_ISLES).map(k => epicPlaceId(k)); G.open.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return [["Big islands", G.open], ["Islands", G.islands], ["Practice strips, easy to land on", G.practice], ["Found by you", G.found], ["The mainland", G.mainland]].filter(([, l]) => l.length);
}
const surface = rw => (SURF[rw.surf] || SURF.paved).name.replace(/ (runway|strip)$/, "");
const suits = (rw, id) => { const w = stripSuits(rw, AC[id].jet); return w && `, ${w} for this jet`; };
function pickerHtml() {
    const P = now();
    return `<div class="crafts" role="radiogroup" aria-label="Aircraft">${Object.entries(AC).map(([id, a]) => `<button class="craft${id === P.plane ? " sel" : ""}" role="radio" aria-checked="${id === P.plane}" data-plane="${id}" style="--paint:${a.paint}"><b>${a.name}</b><span>${FLY_WORDS[id] || ""}</span></button>`).join("")}</div>
        <div class="from"><label><span>Start from</span><select data-from>${starts().map(([g, l]) => `<optgroup label="${g}">${l.map(is => `<option value="${is.rw.id}"${is.rw.id === P.at ? " selected" : ""}>${openName(is) ? `${openName(is)}: ` : ""}${is.name} (${Math.round(is.rw.len)} m, ${surface(is.rw)}${suits(is.rw, P.plane)})</option>`).join("")}</optgroup>`).join("")}</select></label><button class="alt" data-map>Map</button></div>`;
}
// the chooser wherever it is showing
export function syncPicker() { if (FREE) for (const el of document.querySelectorAll(".picker")) el.innerHTML = pickerHtml(); }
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
function choose(what) {
    Object.assign(pick, what);
    // in the menu the aircraft stands there at once
    if (state === "menu") { apply(); spawnOn(islandOf(save.at)); dressPlane(); }
    syncPicker();
}
export function flyNow() { apply(); play(); }

// ---------- the card ----------
const TITLES = { change: "Change aircraft or place", crash: "Change aircraft or place" };
// w: "landed" (arrive in game.js), "change" (the pause menu) or "crash"
export function openFly(w) {
    why = w; back = w === "change" ? "pPause" : w === "crash" ? "pCrash" : null;
    pick.plane = pick.at = null;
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
$("flyGo").onclick = flyNow;
$("flyTaxi").onclick = () => taxiOn();
$("flyBack").onclick = () => show(back);
$("flyReplay").onclick = () => startReplay("landed");
$("flyMenu").onclick = () => $("bMenu").click();
$("flyMorning").onclick = () => { save.clock = setClock(6.2); applySky(true); persist(); render(); };
$("bChange").onclick = () => openFly("change");
$("bChangeCrash").onclick = () => openFly("crash");
export const reopenLanded = () => { render(); show("pFly"); };

for (const el of document.querySelectorAll(".picker")) {
    el.addEventListener("click", e => {
        const b = e.target.closest("button");
        if (!b) return;
        if (b.dataset.plane) { choose({ plane: b.dataset.plane }); const s = el.querySelector(".craft.sel"); if (s) s.focus({ preventScroll: true }); }
        else if ("map" in b.dataset) openAtlas({ mode: "pick", here: islandOf(now().at), target, onStart: id => choose({ at: id }) });
    });
    el.addEventListener("change", e => { if ("from" in e.target.dataset) choose({ at: e.target.value }); });
}
if (FREE) {
    // the mainland's first strip takes a while to work out: it joins the list when it is known
    wantGateway(); onGateway(() => { if (!document.activeElement || document.activeElement.tagName !== "SELECT") syncPicker(); });
}

import { AC, save } from "../progress.js";
import { OPEN_ISLES } from "../data/mode.js";
import { VIEW } from "../data/isleview.js";
import { byId, islandOf } from "../world/islands.js";
import { stripSuits } from "../world/jobs.js";
import { epicPlaceId } from "../world/ids.js";
import { FD } from "../world/fields.js";
import { CHARTED, level } from "../discovery.js";
import { offChart } from "../mode.js";

// ---------- where free flying can start from ----------
// One list, shown in two places: under the chooser's "Start from" button (ui/freefly.js) and beside the map
// (ui/atlas.js). The big islands come first, each with its own sign and a line of what is there (src/data/isleview.js);
// the small islands and practice strips are folded under one line; what has been found, and the mainland, follow.

// what the list calls an island that is offered from the start (data/mode.js OPEN_ISLES), or nothing for any other
export const openName = is => Object.keys(OPEN_ISLES).filter(k => is.id === epicPlaceId(k)).map(k => OPEN_ISLES[k])[0];
// the strips to start from, in groups, nearest home first
export function starts() {
    const G = { open: [], islands: [], practice: [], found: [], mainland: [] }, seen = new Set();
    const add = is => {
        if (!is || !is.rw || seen.has(is.id)) return;
        seen.add(is.id);
        (is.gen ? G.mainland : openName(is) ? G.open : is.epic ? G.found : is.easy ? G.practice : G.islands).push(is);
    };
    for (const id of Object.keys(save.places)) if (level(save, id) >= CHARTED && !offChart(id)) add(byId(id));
    // (where the plane stands and where it is guided to are listed wherever they are)
    add(islandOf(save.at));
    if (save.dest) add(byId(save.dest));
    if (FD.gateway) add(FD.gateway);
    G.islands.sort((a, b) => a.n - b.n); G.practice.sort((a, b) => a.n - b.n);
    const order = Object.keys(OPEN_ISLES).map(k => epicPlaceId(k)); G.open.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    return [["Big islands", G.open], ["Islands", G.islands], ["Practice strips, easy to land on", G.practice], ["Found by you", G.found], ["The mainland", G.mainland]].filter(([, l]) => l.length);
}
const FOLDED = ["Islands", "Practice strips, easy to land on"];

// ---------- the signs ----------
export const markOf = is => is && is.epic ? (VIEW[is.epic.key] || {}).mark : undefined;
// an island's sign as a picture on the page; a place without one (a small island, a settlement) is a dot
export function signSvg(is) {
    const M = markOf(is);
    const inner = !M ? '<circle r="5" fill="#9fc4c8"/>' : `<circle r="20.5" fill="#08182a" stroke="#ffc935" stroke-width="2"/>${M.sign.map(([c, d, w]) => w ? `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>` : `<path d="${d}" fill="${c}"/>`).join("")}`;
    return `<svg class="sign" viewBox="-22 -22 44 44" aria-hidden="true">${inner}</svg>`;
}

// ---------- the rows ----------
// a warning when the strip is short for the aircraft chosen; the strip's length and surface are on the map's card
const suits = (rw, id) => { const w = stripSuits(rw, AC[id].jet); return w ? `${w} for this jet` : ""; };
// a place's name, and its line: what is there, and the warning (either may be missing)
export function words(is, plane) {
    const open = openName(is), M = markOf(is);
    const what = open ? `${is.name}: ${M.say}` : is.epic ? `on ${is.epic.main.name}` : "";
    return [open || is.name, [what, suits(is.rw, plane)].filter(Boolean).join(" · ")];
}
const row = (is, plane, at) => {
    const [title, line] = words(is, plane), sel = is.rw.id === at;
    return `<button type="button" class="srow${sel ? " sel" : ""}" data-start="${is.rw.id}" aria-pressed="${sel}">${signSvg(is)}<span><b>${title}</b>${line ? `<small>${line}</small>` : ""}</span></button>`;
};
// the list's rows. at: the strip that is chosen; plane: the aircraft; fold: whether the small ones are unfolded;
// only: which places belong here (the map shows one side of the ocean)
export function listHtml({ at, plane, fold = false, only = () => true }) {
    const G = starts().map(([g, l]) => [g, l.filter(only)]).filter(([, l]) => l.length);
    const small = G.filter(([g]) => FOLDED.includes(g)), n = small.reduce((a, [, l]) => a + l.length, 0);
    const rows = l => l.map(is => row(is, plane, at)).join("");
    const group = ([g, l]) => `<div class="sgroup" role="group" aria-label="${g}"><h4>${g}</h4>${rows(l)}</div>`;
    const folded = n ? `<details class="small"${fold ? " open" : ""}><summary>Small islands and practice strips (${n})</summary>${small.map(group).join("")}</details>` : "";
    const big = G.filter(([g]) => g === "Big islands"), rest = G.filter(([g]) => g !== "Big islands" && !FOLDED.includes(g));
    return big.map(group).join("") + folded + rest.map(group).join("");
}

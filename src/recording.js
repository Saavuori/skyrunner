// ---------- the records: counting them in the flight ----------
// Feeds the rules (src/records.js) from the aircraft in every physics step of free flying, takes what it finds to the board
// (src/board.js, the scoreboard the challenges share), says a new record, and keeps the one line that counts along.
// Nothing counts in a challenge, in developer mode or after a teleport until the next flight starts.
import { $, V3 } from "./util.js";
import { AC, FREE, SP, devMode, save, profile } from "./progress.js";
import { BUILD } from "./version.js";
import { RECORDS, SHOW, record } from "./data/records.js";
import { makeRecorder } from "./records.js";
import { board } from "./run.js";
import { WHEELS, freshLevel, st, wheelAt } from "./flight/physics.js";
import { WETS } from "./flight/ditch.js";
import { groundAt } from "./world/jobs.js";
import { flash, runwayUnder, state } from "./game.js";
import { nameField } from "./ui/challenges.js";
import { chime } from "./audio.js";

const rec = makeRecorder();
const _w = new V3(), _up = new V3();
export function recordsReset() { rec.reset(); cheer = null; line(null); }
const today = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
// whether anything counts now
const counting = () => FREE && !devMode();
const sample = { thr: 0, up: 1, side: 0, nose: 0, sink: 0, vy: 0, dt: 0, v: 0, wheels: 0, wet: false, height: 0, runway: false, upright: true, y: 0, floating: false };
export function recordStep(dt) {
    if (!counting()) return;
    _up.set(0, 1, 0).applyQuaternion(st.q);
    sample.dt = dt; sample.v = Math.hypot(st.vel.x, st.vel.z); sample.wheels = st.wheels; sample.y = st.pos.y; sample.upright = _up.y > 0.85;
    sample.floating = st.afloat > 0;
    sample.thr = st.engineOut || st.fuel <= 0 ? 0 : st.thr; sample.up = _up.y; sample.sink = st.impact; sample.vy = st.vel.y;
    sample.side = _w.set(1, 0, 0).applyQuaternion(st.q).y; sample.nose = _w.set(0, 0, -1).applyQuaternion(st.q).y; sample.wet = WETS.some(w => w.h > 0) || st.wade > 0;
    // the lowest wheel over the land, or the water at rest (no need to look high up)
    let h = 1e9;
    if (st.pos.y < 2000) {
        let y = 1e9;
        for (let i = 0; i < 3; i++) y = Math.min(y, _w.copy(wheelAt(i) || WHEELS[i].p).applyQuaternion(st.q).y + st.pos.y);
        const g = groundAt(st.pos.x, st.pos.z), lake = freshLevel(st.pos.x, st.pos.z);
        h = y - Math.max(0, g, lake ?? -1e9);
    }
    sample.height = h;
    // (over a runway: looked for only where it matters)
    sample.runway = st.wheels === 0 && h < 12 && !!runwayUnder();
    for (const r of rec.update(sample)) finish(r);
}
function finish({ id, score }) {
    const r = record(id), ac = save.plane, best = board.best(id, ac);
    const added = board.add({ t: id, score, help: save.profile, date: today(), game: BUILD, ac });
    if (!added || (best && (r.low ? score >= best.score : score <= best.score))) return;
    // (said at the next frame: after the game's own word about the take-off, or on the card a landing opens)
    cheer = [`New record: ${r.name}`, `${score.toLocaleString("en-US")} ${r.unit}${r.craft ? ` in the ${(AC[ac] || {}).name}` : ""}.`];
}
let cheer = null;
function say() {
    const [title, text] = cheer; cheer = null;
    chime([659, 880, 1175]);
    if (!$("pFly").classList.contains("on")) return flash(title, text, 5);
    const p = document.createElement("p"); p.className = "found"; p.textContent = `${title}, ${text}`; $("flyNote").appendChild(p);
}
// (the browser loads its number formats at the first such call, 14 ms of one frame: here, not in the air)
(1000).toLocaleString("en-US");
// the one line that counts along: the most promising of what is being counted, for how near it is to the best there is
let shown = "";
function line(text) {
    if (text === shown) return;
    shown = text || "";
    const e = $("rec");
    e.hidden = !text;
    e.textContent = text || "";
}
let wait = 0;
// the name, asked with the first record as the challenges ask it: on the pause card or the one a landing opens, never in the air
function ask() {
    const panel = state === "paused" && ["pPause", "pFly"].map($).find(p => p.classList.contains("on"));
    if (!panel || panel.querySelector(".chname") || board.name || !board.unnamed) return;
    panel.querySelector(".card").appendChild(nameField("Your name for the records", "", () => panel.querySelector(".chname").remove()));
}
export function recordLine(dt, on) {
    if (cheer) say();
    ask();
    if ((wait -= dt) > 0) return;
    wait = 0.2;
    // (never when the aircraft is in trouble, and not with the switch off: the records count all the same)
    _up.set(0, 1, 0).applyQuaternion(st.q);
    if (!on || !counting() || board.quiet || st.warn) return line(null);
    // (on its back and high pulls are what some of them are made of; the rest are not said of an aircraft in trouble)
    const trouble = _up.y < 0.8 || st.alpha > 0.24 && st.wheels === 0;
    let top = null;
    for (const c of rec.live()) {
        if (trouble && c.id !== "inverted") continue;
        const r = record(c.id), best = board.best(c.id, save.plane), bar = best ? best.score : r.least;
        // (a short landing or take-off is worth saying while it may still beat the best; a long one is not)
        const worth = r.low ? c.value < bar && c.value > 5 : c.value >= bar * SHOW && c.value >= r.least * SHOW;
        const share = r.low ? 1 - c.value / bar : c.value / bar;
        if (worth && (!top || share > top.share)) top = { r, value: c.value, under: c.under, best, share };
    }
    // (the low flyer says its ceiling instead of the best: that is what has to be watched)
    line(top && `${top.r.short}: ${Math.round(top.value).toLocaleString("en-US")} ${top.r.unit}${top.under ? `, stay under ${top.under} m` : top.best ? `, best ${top.best.score.toLocaleString("en-US")}` : ""}`);
}
// the game's own shortest take-off, carried over to the board once
export function carryOver() {
    if (!counting() || !(save.best.to > 0) || board.best("takeoff") || !board.first("carried-takeoff")) return;
    board.add({ t: "takeoff", score: Math.round(save.best.to), help: "", date: "", game: 0, ac: "" });
}
export const recorder = rec;
export { RECORDS };

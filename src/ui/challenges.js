// ---------- challenges: the cards and the line in flight ----------
// One card (#pChal) with four faces: the list, a result, the scoreboard and the pause card of a run. Names are what a player
// typed: they go into the page as text only, never as markup.
import { $ } from "../util.js";
import { AC } from "../progress.js";
import { CHALLENGES, challenge } from "../data/challenges.js";
import { medal, nextMedal } from "../challenges.js";
import { NAME_MAX, TABLES, table } from "../board.js";
import { PROFILES } from "../data/profiles.js";
import { board, leaveChallenge, nextChallenge, prepare, run, startChallenge } from "../run.js";
import { resumeGame, show } from "../game.js";
import { chime } from "../audio.js";
import { openSettings } from "./settings.js";

const MEDAL_NAMES = { bronze: "Bronze", silver: "Silver", gold: "Gold" };
// what the card shows: { face, back: the panel to return to from the list, tab: the board's table }
const view = { face: "list", back: "pMenu", tab: "total", from: "list" };

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (cls, text, go) => { const b = el("button", cls, text); b.onclick = go; return b; };
const dot = m => el("i", `medal ${m || "none"}`);
function card(...parts) {
    const c = $("chalCard");
    c.replaceChildren(...parts.filter(Boolean));
    c.scrollTop = 0; $("pChal").scrollTop = 0;
    show("pChal");
}
const focus = b => { if (b && matchMedia("(pointer: fine)").matches) b.focus({ preventScroll: true }); };

// the list: each challenge with your best and its medal
export function openList(back = view.back) {
    view.face = "list"; view.back = back;
    // (its island is made ready while you read: the longest wait is the first one's)
    prepare(CHALLENGES[0].id);
    const name = board.name, list = el("div", "chlist");
    for (const c of CHALLENGES) {
        const mine = board.read(c.id).find(e => !name || e.name === name), b = button("chrow", undefined, () => { startChallenge(c.id, view.back); });
        b.dataset.ch = c.id;
        const words = el("span", "chwords"); words.append(el("b", "", c.name), el("span", "", c.tag), el("small", "", c.place));
        const best = el("span", "chbest"); if (mine) best.append(dot(medal(mine.score)), el("b", "", String(mine.score))); else best.append(el("small", "", "not flown"));
        b.append(words, best);
        b.onpointerenter = b.onfocus = () => prepare(c.id);
        list.append(b);
    }
    const row = el("div", "row");
    row.append(button("alt", "Scoreboard", () => openBoard("list")), button("alt", "Back", () => { prepare(null); show(view.back); }));
    card(el("h2", "", "Challenges"), list, row);
    focus(list.firstChild);
}

// the result of the run just flown
export function showCard(face = "result") {
    if (face === "paused") return pauseCard();
    const r = run.result, C = challenge(run.id), a = run.added;
    view.face = "result";
    const head = el("h2", "", C.name);
    const big = el("div", "chbig");
    const pts = el("div", "chpts"); pts.append(el("b", "", String(r.points)), el("span", "", "points"));
    const got = el("div", "chgot"); got.append(el("b", "", r.measure));
    big.append(pts, got);
    const mLine = el("p", "chmedal");
    if (r.medal) mLine.append(dot(r.medal), el("b", "", MEDAL_NAMES[r.medal]));
    const nx = nextMedal(r.points);
    mLine.append(el("span", "", nx ? `${nx.by} more for ${nx.medal}` : "Nothing above gold"));
    const parts = el("ul", "chparts");
    for (const p of r.parts) { const li = el("li"); li.append(el("span", "", p.label), el("b", "", p.points === null ? "" : `${p.points < 0 ? "−" : ""}${Math.abs(p.points)}${p.of ? ` / ${p.of}` : ""}`)); parts.append(li); }
    const note = r.note && el("p", "note", r.note);
    const rank = a && a.rank ? el("p", "chrank", a.record ? "New best!" : `Number ${a.rank} on the board`) : null;
    const again = button("main", "Try again", () => startChallenge(run.id));
    again.id = "chAgain";
    const row = el("div", "row");
    row.append(again, button("alt", "Next challenge", () => startChallenge(nextChallenge(run.id))), button("alt", "Scoreboard", () => openBoard("result")), button("alt", "Done", leaveChallenge));
    // the name, asked once: with the first result that goes on the board
    const ask = a && a.rank && !board.name ? nameField("Your name for the board", "", () => showCard()) : null;
    card(head, big, mLine, rank, note, parts.childElementCount ? parts : null, ask, row);
    if (r.medal && !run.cheered) { run.cheered = true; chime(r.medal === "gold" ? [523, 659, 784, 1047] : [587, 784]); }
    focus(ask ? ask.querySelector("input") : again);
}
function nameField(label, value, done) {
    const form = el("form", "chname"), input = el("input"), lab = el("label", "", label);
    input.maxLength = NAME_MAX; input.value = value; input.autocomplete = "nickname"; input.id = "chName"; lab.htmlFor = "chName";
    const ok = el("button", "alt", "Save"); ok.type = "submit";
    form.append(lab, input, ok);
    form.onsubmit = e => { e.preventDefault(); if (board.setName(input.value)) done(); };
    return form;
}

function pauseCard() {
    view.face = "paused";
    const list = el("div", "list");
    const again = button("alt", "Try again", () => startChallenge(run.id)); again.id = "chAgain";
    list.append(again, button("alt", "Settings", () => openSettings("pChal")), button("alt", "Done", leaveChallenge));
    const go = button("main", "Resume", resumeGame);
    card(el("h2", "", challenge(run.id).name), go, list);
    focus(go);
}

// the scoreboard: the totals, or one table
function openBoard(from, tab) {
    view.face = "board"; view.from = from; view.tab = tab || (from === "result" ? run.id : view.tab);
    const tabs = el("div", "chtabs");
    for (const [id, label] of [["total", "Totals"], ...TABLES.map(t => [t.id, t.name])]) {
        const b = button("alt" + (id === view.tab ? " sel" : ""), label, () => openBoard(view.from, id));
        b.setAttribute("aria-pressed", String(id === view.tab)); tabs.append(b);
    }
    const rows = el("ol", "chboard");
    if (view.tab === "total") {
        for (const t of board.totals()) {
            const li = el("li", t.name && t.name === board.name ? "me" : "");
            li.append(el("span", "nm", t.name || "No name"), el("b", "", String(t.total)), el("small", "", TABLES.filter(T => T.challenge).map(T => `${T.name} ${t.each[T.id] ?? "–"}`).join(" · ")));
            rows.append(li);
        }
    } else {
        const T = table(view.tab), last = run.added && run.added.entry;
        for (const e of board.read(view.tab)) {
            const mine = last && e.t === last.t && e.score === last.score && e.date === last.date && e.name === (last.name || board.name);
            const li = el("li", mine ? "me" : "");
            const help = PROFILES[e.help] ? PROFILES[e.help].name : "";
            const score = el("b"); if (T.challenge) score.append(dot(medal(e.score)), String(e.score)); else score.textContent = `${e.score} ${T.unit}`;
            li.append(el("span", "nm", e.name || "No name"), score, el("small", "", [e.measure, (AC[e.ac] || {}).name, help, e.date].filter(Boolean).join(" · ")));
            rows.append(li);
        }
    }
    const empty = !rows.childElementCount && el("p", "note", "Nothing here yet. Go and fly one.");
    const name = board.name ? nameField("Name", board.name, () => openBoard(view.from, view.tab)) : null;
    const row = el("div", "row");
    row.append(button("main", "Back", () => view.from === "result" && run.id ? showCard() : openList()));
    card(el("h2", "", "Scoreboard"), tabs, rows, empty, name, row);
}

// the one line in flight: what counts now
export function showLine(r) {
    $("chal").hidden = !r;
    if (r) challengeLine();
}
let shown = "";
export function challengeLine() {
    if (!run.id || run.over) return;
    const h = run.R.hud({ t: run.t, p: run.p }), text = `${h.main}|${h.sub}|${h.left ?? ""}`;
    if (text === shown) return;
    shown = text;
    $("chalMain").textContent = h.main;
    $("chalSub").textContent = h.left === undefined ? h.sub : `${h.sub} · ${h.left} m left`;
}

$("bChalMenu").onclick = () => openList("pMenu");
$("bChalPause").onclick = () => openList("pPause");

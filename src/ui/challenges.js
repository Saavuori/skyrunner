// ---------- challenges: the cards and the line in flight ----------
// One card (#pChal) with four faces: the list, a result, the scoreboard and the pause card of a run. Names are what a player
// typed: they go into the page as text only, never as markup.
import { $ } from "../util.js";
import { AC } from "../progress.js";
import { CHALLENGES, challenge } from "../data/challenges.js";
import { medal, nextMedal } from "../challenges.js";
import { medalSvg } from "./medals.js";
import { signSvg } from "./startlist.js";
import { NAME_MAX, TABLES, table } from "../board.js";
import { PROFILES } from "../data/profiles.js";
import { board, courseIsle, leaveChallenge, nextChallenge, prepare, run, startChallenge } from "../run.js";
import { resumeGame, show } from "../game.js";
import { chime } from "../audio.js";
import { press } from "./loading.js";
import { openSettings } from "./settings.js";

const MEDAL_NAMES = { bronze: "Bronze", silver: "Silver", gold: "Gold" };
// what the card shows: { face, back: the panel to return to from the list, tab: the board's table }
const view = { face: "list", back: "pMenu", tab: "", group: "challenges", from: "list" };

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const button = (cls, text, go) => { const b = el("button", cls, text); b.onclick = go; return b; };
// (a result's medal as kept, or worked out from its points)
const medalOf = e => e.medal ?? medal(e.score);
const figure = (T, v) => T.challenge ? `${v.toLocaleString("en-US")}` : `${v.toLocaleString("en-US")} ${T.unit}`;
const pilot = e => e.name || "No name";
const dated = d => { if (!d) return ""; const [y, m, day] = d.split("-").map(Number); return new Date(y, m - 1, day).toLocaleDateString(); };
function cpuSign() { const s = el("i", "chtag", "computer"); s.title = "A computer pilot"; return s; }
// how much the game helped: a small sign, explained when pointed at
function helpSign(id) { const P = PROFILES[id]; if (!P) return null; const s = el("i", "chtag", P.name); s.title = `Flown in ${P.name}. ${P.desc}`; return s; }
function card(...parts) {
    const c = $("chalCard");
    c.replaceChildren(...parts.filter(Boolean));
    c.scrollTop = 0; $("pChal").scrollTop = 0;
    show("pChal");
}
const focus = b => { if (b && matchMedia("(pointer: fine)").matches) b.focus({ preventScroll: true }); };

// its island's sign, as the start list and the map have it (ui/startlist.js)
function sign(C) { const s = el("span", "chsign"); s.innerHTML = signSvg(courseIsle(C.id).main); return s; }
// the one to beat on a table, for your best so far
function toBeat(T, mine) {
    const r = board.next(T.id, mine ? mine.score : null);
    if (!r) return null;
    const line = el("span", "chnext", `Next: ${pilot(r)}, ${figure(T, r.score)}`);
    return line;
}
const myBest = id => board.best(id);

// the list: each challenge with your best and its medal
export function openList(back = view.back) {
    view.face = "list"; view.back = back;
    // (their islands are made ready while you read: the gate run's first, which takes longest)
    const all = ["gates", ...CHALLENGES.map(c => c.id).filter(id => id !== "gates")];
    prepare(...all);
    const list = el("div", "chlist");
    for (const c of CHALLENGES) {
        const mine = myBest(c.id), b = button("chrow");
        press(b, () => { startChallenge(c.id, view.back); }, () => ({ is: courseIsle(c.id).main, id: c.id, name: c.name, say: c.tag }));
        b.dataset.ch = c.id;
        const words = el("span", "chwords"), next = toBeat(table(c.id), mine);
        words.append(el("b", "", c.name), el("span", "", c.tag), el("small", "", c.place));
        if (next) words.append(next);
        const best = el("span", "chbest"); best.append(medalSvg(mine ? medalOf(mine) : "", 26)); if (mine) best.append(el("b", "", String(mine.score)));
        b.append(sign(c), words, best);
        b.onpointerenter = b.onfocus = () => prepare(c.id, ...all.filter(id => id !== c.id));
        list.append(b);
    }
    const row = el("div", "row");
    const back_ = button("alt", "Back", () => { prepare(); show(view.back); }); back_.id = "chBack";
    row.append(button("alt", "Scoreboard", () => { view.tab = ""; openBoard("list"); }), back_);
    card(el("h2", "", "Challenges"), list, row);
    focus(list.firstChild);
}

// counts up to n in under a second (by the clock, so it ends on time whatever the frame rate)
function countUp(node, n) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { node.textContent = String(n); return; }
    const t0 = performance.now(), D = 700;
    const step = () => { const k = Math.min(1, (performance.now() - t0) / D); node.textContent = String(Math.round(n * (1 - (1 - k) ** 3))); if (k < 1 && node.isConnected) setTimeout(step, 30); };
    node.textContent = "0"; setTimeout(step, 30);
}

// the result of the run just flown
export function showCard(face = "result") {
    if (face === "paused") return pauseCard();
    const r = run.result, C = challenge(run.id), T = table(run.id), a = run.added;
    view.face = "result";
    const head = el("h2", "", C.name);
    const big = el("div", "chbig");
    const num = el("b", "", String(r.points)), pts = el("div", "chpts"); pts.append(num, el("span", "", "points"));
    const got = el("div", "chgot"); got.append(el("b", "", r.measure));
    big.append(pts, got);
    const mLine = el("p", "chmedal");
    if (r.medal) mLine.append(medalSvg(r.medal, 44), el("b", "", MEDAL_NAMES[r.medal]));
    const nx = nextMedal(r.points);
    if (nx) mLine.append(el("span", "", `${nx.by} more for ${nx.medal}`));
    const beat = toBeat(T, myBest(run.id));
    const parts = el("ul", "chparts");
    for (const p of r.parts) { const li = el("li"); li.append(el("span", "", p.label), el("b", "", p.points === null ? "" : `${p.points < 0 ? "−" : ""}${Math.abs(p.points)}${p.of ? ` / ${p.of}` : ""}`)); parts.append(li); }
    const note = r.note && el("p", "note", r.note);
    const rank = a && a.rank ? el("p", "chrank", a.record ? "Your new best!" : `Number ${a.rank} on the board`) : null;
    const again = button("main", "Try again", () => startChallenge(run.id));
    again.id = "chAgain";
    const row = el("div", "row");
    row.append(again, button("alt", "Next challenge", () => startChallenge(nextChallenge(run.id))), button("alt", "Scoreboard", () => { view.tab = run.id; view.group = "challenges"; openBoard("result"); }), button("alt", "Done", leaveChallenge));
    // the name, asked once: with the first result that goes on the board
    const ask = a && a.rank && !board.name ? nameField("Your name for the board", "", () => showCard()) : null;
    card(head, big, mLine, rank, beat, note, parts.childElementCount ? parts : null, ask, row);
    if (!run.cheered) {
        countUp(num, r.points);
        run.cheered = true;
        if (r.medal) chime(r.medal === "gold" ? [523, 659, 784, 1047] : r.medal === "silver" ? [587, 784, 988] : [587, 784]);
    }
    focus(ask ? ask.querySelector("input") : again);
}
export function nameField(label, value, done) {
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
    const go = button("main", "Resume", resumeGame); go.id = "chBack";
    card(el("h2", "", challenge(run.id).name), go, list);
    focus(go);
}

// the scoreboard: the challenges or the records, each table's holder and best; a tap opens its ten best
function openBoard(from) {
    view.face = "board"; view.from = from;
    const groups = el("div", "chtabs");
    const note = view.group === "records" && !view.tab && el("p", "note", "Records count by themselves while you fly. Nothing to start.");
    for (const [id, label] of [["challenges", "Challenges"], ["records", "Records"]]) {
        const b = button("alt" + (id === view.group ? " sel" : ""), label, () => { view.group = id; view.tab = ""; openBoard(view.from); });
        b.setAttribute("aria-pressed", String(id === view.group)); groups.append(b);
    }
    const last = run.added && run.added.entry, mineRow = e => last && !e.cpu && e.t === last.t && e.score === last.score && e.date === last.date;
    let body, empty = null;
    if (view.tab) {
        const T = table(view.tab), list = el("ol", "chboard");
        for (const e of board.read(T.id)) {
            const li = el("li", mineRow(e) ? "me" : e.cpu ? "cpu" : "");
            const who = el("span", "nm", pilot(e)), score = el("b"); if (T.challenge) score.append(medalSvg(medalOf(e), 14)); score.append(figure(T, e.score));
            const more = el("small"); more.append([e.measure, (AC[e.ac] || {}).name, dated(e.date)].filter(Boolean).join(" · "), " ");
            const sign = e.cpu ? cpuSign() : helpSign(e.help); if (sign) more.append(sign);
            li.append(who, score, more); list.append(li);
        }
        body = list; if (!list.childElementCount) empty = el("p", "note", "Nothing here yet. Go and fly one.");
    } else {
        body = el("div", "chlist");
        for (const T of TABLES.filter(t => t.challenge === (view.group === "challenges"))) {
            const top = board.read(T.id)[0], b = button("chrow thin", undefined, () => { view.tab = T.id; openBoard(view.from); });
            const words = el("span", "chwords"); words.append(el("b", "", T.name));
            const holder = el("small"); if (top) { holder.append(pilot(top), " "); if (top.cpu) holder.append(cpuSign()); } else holder.textContent = "Nobody yet";
            words.append(holder);
            const best = el("span", "chbest"); if (top) best.append(el("b", "", figure(T, top.score)));
            b.append(words, best); body.append(b);
        }
        // the totals: people only
        if (view.group === "challenges") {
            const rows = el("ol", "chboard");
            for (const t of board.totals()) {
                const li = el("li", t.name && t.name === board.name ? "me" : "");
                li.append(el("span", "nm", pilot(t)), el("b", "", String(t.total)), el("small", "", "Total of each best"));
                rows.append(li);
            }
            if (rows.childElementCount) body.append(el("h3", "", "Totals"), rows);
        }
    }
    const row = el("div", "row"), up = button("main", "Back", () => view.tab && !(view.from === "result" && view.tab === run.id) ? (view.tab = "", openBoard(view.from)) : view.from === "result" && run.id ? showCard() : openList()); up.id = "chBack";
    row.append(up);
    if (board.name || board.unnamed) row.append(button("alt small", board.name ? "Change name" : "Your name", e => { const f = nameField("Name", board.name, () => openBoard(view.from)); row.replaceWith(f, row); e.target.remove(); f.querySelector("input").focus(); }));
    card(el("h2", "", view.tab ? table(view.tab).name : "Scoreboard"), view.tab ? el("p", "note", table(view.tab).tag || "") : groups, note, body, empty, row);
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

// (a key still held from the flight must not press the card's button)
$("pChal").addEventListener("keydown", e => { if (e.repeat && (e.code === "Space" || e.code === "Enter")) e.preventDefault(); });
$("bChalMenu").onclick = () => openList("pMenu");
$("bChalPause").onclick = () => openList("pPause");

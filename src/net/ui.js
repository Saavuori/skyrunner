// ---------- flying together: in the game ----------
// docs/MULTIPLAYER.md. "Fly together" on the menu and the pause card (only where a server's address is set), its panel,
// and netFrame: called once a frame by main.js, it does nothing while not joined.
import { $ } from "../util.js";
import { NET, address, join, leave, nameText, rename, report, setLook, setShared } from "./client.js";
import { viewFrame, viewStart, viewStop } from "./view.js";
import { toPlanet } from "./peers.js";
import { F } from "./protocol.js";
import { DELAY } from "../data/net.js";
import { show, startBeside, state } from "../game.js";
import { save } from "../progress.js";
import { active } from "../run.js";
import { st, setWind } from "../flight/physics.js";
import { frame } from "../world/origin.js";
import { groundAt } from "../world/jobs.js";
import { setWeather, wx } from "../world/weather.js";
import { applySky, clock, setClock } from "../world/daytime.js";

// ---- where we are ----
const out = { lat: 0, lon: 0, alt: 0, q: null, v: null, rpm: 0, flags: 0, agl: 0 };
function tell(now = false) {
    const playing = state === "fly" && !active(), put = state === "paused" && !active();
    const ground = (playing || put) && st.wheels > 0 && !st.afloat, hidden = !playing || document.hidden;
    const p = toPlanet(frame, st.pos.x, st.pos.z, [st.vel.x, st.vel.y, st.vel.z], [st.q.x, st.q.y, st.q.z, st.q.w]);
    out.lat = p.lat; out.lon = p.lon; out.alt = st.pos.y; out.q = p.q; out.v = p.v; out.rpm = st.rpm;
    if (hidden) out.v = [0, 0, 0];
    out.agl = ground ? Math.max(0, st.pos.y - groundAt(st.pos.x, st.pos.z)) : 0;
    out.flags = (ground ? F.ground : 0) | (st.parked ? F.parked : 0) | (hidden ? F.hidden : 0) | (st.gear < 0.5 ? F.gearUp : 0) | (!hidden && st.rpm > 0.05 ? F.engine : 0) | (st.flapPos > 0.1 ? F.flaps : 0);
    report(out, hidden || st.parked && st.vel.length() < 0.5, now);
}

// ---- the shared sky ----
let skySet = null, skyAt = 0;
function sharedSky() {
    const k = NET.sky;
    if (!NET.shared || !k) return;
    if (k !== skySet) { skySet = k; skyAt = performance.now(); }
    // (only when nothing would be seen to change under way: not flying, or standing)
    if (state === "fly" && !st.parked || active()) return;
    const hour = (k.hour + (performance.now() - skyAt) / 300000) % 24, off = Math.abs(((clock - hour + 36) % 24) - 12);
    if (wx.seed !== k.seed || wx.kind !== k.kind) { setClock(hour); setWeather(k.kind, k.seed); setWind({ from: k.from, spd: k.spd }); }
    else if (off > 0.2) { setClock(hour); applySky(true); }
}

let was = "off";
export function netFrame(dt) {
    if (NET.state === "off") return;
    const from = performance.now();
    setLook(save.plane, save.up);
    tell();
    sharedSky();
    if (NET.offset !== null) viewFrame(NET.peers, performance.now() - NET.offset - DELAY * 1000, st.pos, state === "paused" ? 0 : dt, performance.now() / 1000, state === "fly");
    cost.ms += performance.now() - from; cost.frames++;
}
// its own share of the processor (tests; what drawing the others takes of three.js is not in it)
const cost = { ms: 0, frames: 0 };
// (put away: told at once, after the game has paused itself; no more frames come)
document.addEventListener("visibilitychange", () => { if (NET.state === "on") setTimeout(() => tell(true), 0); });

// ---- the panel ----
let back = "pMenu", refresh = 0;
function panel() {
    const card = $("pTogether").firstElementChild, on = NET.state !== "off";
    $("netStatus").textContent = NET.note;
    $("netName").textContent = nameText(NET.name);
    $("netRename").hidden = on;
    $("netShared").checked = NET.shared;
    $("netJoin").textContent = on ? "Leave" : "Join";
    card.classList.toggle("on", on);
    const list = $("netList");
    list.textContent = "";
    const others = [...NET.peers.values()].filter(p => p.name).map(p => ({ p, s: p.samples[p.samples.length - 1] }));
    others.sort((a, b) => a.p.dist - b.p.dist);
    for (const { p, s } of others.slice(0, 100)) {
        const row = document.createElement("div"), who = document.createElement("span"), go = document.createElement("button");
        who.textContent = nameText(p.name) + (p.dist < Infinity ? ` · ${p.dist < 1000 ? Math.round(p.dist) + " m" : Math.round(p.dist / 1000) + " km"}` : "");
        go.className = "alt small"; go.textContent = "Start beside"; go.disabled = !s || active();
        go.onclick = () => { const l = p.samples[p.samples.length - 1]; if (l && startBeside(l, nameText(p.name))) clearInterval(refresh); };
        row.append(who, go); list.append(row);
    }
    if (on && !others.length) list.textContent = "Nobody else is here just now.";
}
function open(from) {
    back = from;
    show("pTogether"); panel();
    clearInterval(refresh);
    refresh = setInterval(() => { if ($("pTogether").classList.contains("on")) panel(); else clearInterval(refresh); }, 2000);
}
if (address()) {
    for (const [button, from] of [["bTogether", "pMenu"], ["bTogether2", "pPause"]]) { $(button).hidden = false; $(button).onclick = () => open(from); }
    $("netBack").onclick = () => { clearInterval(refresh); show(back); };
    $("netRename").onclick = () => rename();
    $("netShared").onchange = e => setShared(e.target.checked);
    $("netJoin").onclick = () => { if (NET.state === "off") { viewStart(); join(); } else { leave(); viewStop(); } };
    NET.changed = () => {
        if (NET.state !== was) { was = NET.state; if (NET.state === "on") viewStart(); else if (NET.state !== "joining") viewStop(); }
        if ($("pTogether").classList.contains("on")) panel();
    };
}
// for tests
export const netInfo = () => ({ state: NET.state, note: NET.note, id: NET.id, name: nameText(NET.name), peers: NET.peers.size, ms: cost.ms / Math.max(1, cost.frames), reset: (cost.ms = cost.frames = 0) });

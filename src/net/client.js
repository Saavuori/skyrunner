// ---------- flying together: the connection ----------
// Off until the player joins. Holds the others (net/peers.js), tells the server where we are, and comes back by itself
// when the line drops. No three.js. The pilot name and the choice about the sky are kept on this device only, apart
// from the saved games.
import { ADJECTIVES, IDLE_HZ, NOUNS, SEND_HZ, SERVER } from "../data/net.js";
import { CLOSE, LEFT, PLAYER, SKY, SNAP, WELCOME, decodePlayer, decodeSky, decodeSnap, decodeWelcome, encodeHello, encodeState } from "./protocol.js";
import { Peer } from "./peers.js";

const KEY = "farwing-net";
const kept = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ name: NET.name, shared: NET.shared })); } catch (e) { /* not kept */ } };

const draw = n => Math.floor(Math.random() * n);
const newName = () => [draw(ADJECTIVES.length), draw(NOUNS.length), 10 + draw(90)];
const good = n => Array.isArray(n) && n[0] >= 0 && n[0] < ADJECTIVES.length && n[1] >= 0 && n[1] < NOUNS.length && n[2] >= 10 && n[2] < 100;
export const nameText = n => n ? `${ADJECTIVES[n[0]] || "?"} ${NOUNS[n[1]] || "?"} ${n[2]}` : "A pilot";

// state: "off", "joining", "on", "waiting" (to try again), "reload" (this game is out of date)
export const NET = { state: "off", note: "", name: good(kept.name) ? kept.name : newName(), shared: kept.shared !== false, id: 0, max: 0, sky: null, peers: new Map(), offset: null, changed: () => {} };
export function rename() { NET.name = newName(); keep(); lookSent = ""; NET.changed(); }
export function setShared(v) { NET.shared = !!v; keep(); }

// the server's address: the setting, or on a page served from this computer ?fly=ws://localhost:…
export function address() {
    const here = typeof location !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    const own = here && new URLSearchParams(location.search).get("fly");
    if (own && /^ws:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/.test(own)) return own;
    return SERVER;
}

let ws = null, again = 0, wait = 1000, lookSent = "", lookAt = 0, sentAt = 0, began = 0;
function status(state, note = "") { NET.state = state; NET.note = note; NET.changed(); }

export function join() {
    if (ws || !address()) return;
    clearTimeout(again);
    if (NET.state !== "waiting") wait = 1000;
    keep();
    status("joining", "Looking for the others…");
    try { ws = new WebSocket(address()); } catch (e) { ws = null; return retry("Cannot reach the server."); }
    ws.binaryType = "arraybuffer";
    began = performance.now(); lookSent = "";
    const mine = ws;
    mine.onopen = () => sendLook();
    mine.onmessage = e => { if (mine === ws && e.data instanceof ArrayBuffer && e.data.byteLength > 1) receive(new DataView(e.data)); };
    mine.onclose = e => {
        if (mine !== ws) return;
        ws = null; NET.peers.clear(); NET.offset = null;
        if (e.code === CLOSE.proto) return status("reload", "A newer version of the game is needed: please reload the page.");
        if (e.code === CLOSE.full) return retry("The sky is full. Trying again in a while.", 30000);
        if (e.code === CLOSE.address) return retry("Too many players from your network. Trying again in a while.", 30000);
        retry("The connection dropped. Trying again…");
    };
}
// (by chance, 1 to 6 s after the line first drops, and about the wait after that: a restarted server's players must not
// all come back in one instant)
function retry(note, least = 0) {
    const after = least ? least * (1 + Math.random() / 3) : wait === 1000 ? 1000 + Math.random() * 5000 : wait * (0.75 + Math.random() / 2);
    wait = Math.min(15000, wait * 2);
    status("waiting", note);
    again = setTimeout(join, after);
}
export function leave() {
    clearTimeout(again);
    const w = ws; ws = null;
    if (w) w.close(1000);
    NET.peers.clear(); NET.offset = null; NET.sky = null;
    status("off");
}

const peer = id => { let p = NET.peers.get(id); if (!p) NET.peers.set(id, p = new Peer(id)); return p; };
function receive(d) {
    const type = d.getUint8(0);
    if (type === SNAP) {
        const snap = decodeSnap(d), now = performance.now();
        // the server's clock against ours: the least delay seen, let out slowly
        const off = now - snap.now;
        NET.offset = NET.offset === null || off < NET.offset || off - NET.offset > 2000 ? off : NET.offset + 0.05;
        for (const s of snap.list) peer(s.id).add(s);
    } else if (type === PLAYER) {
        const who = decodePlayer(d), p = peer(who.id);
        // (the same number with another name is somebody new)
        if (p.name && String(p.name) !== String(who.name)) p.samples.length = 0;
        Object.assign(p, { name: who.name, plane: who.plane, up: who.up });
        NET.changed();
    } else if (type === LEFT) { NET.peers.delete(d.getUint8(1)); NET.changed(); }
    else if (type === WELCOME) {
        const w = decodeWelcome(d);
        NET.id = w.id; NET.max = w.max; NET.sky = w.sky; wait = 1000;
        status("on", "You are flying together.");
    } else if (type === SKY) NET.sky = decodeSky(d);
}

let look = null;
function sendLook() {
    if (!ws || ws.readyState !== 1 || !look) return;
    ws.send(encodeHello({ name: NET.name, plane: look.plane, up: look.up }));
    lookSent = JSON.stringify([NET.name, look]); lookAt = performance.now();
}
// our aircraft, as others are to see it
export function setLook(plane, up) {
    look = { plane, up };
    if (ws && ws.readyState === 1 && JSON.stringify([NET.name, look]) !== lookSent && (!lookSent || performance.now() - lookAt > 3500)) sendLook();
}
// where we are (the fields of protocol.js encodeState but the clock); idle: standing still or put away; now: at once
export function report(state, idle, at = false) {
    if (!ws || ws.readyState !== 1 || !lookSent || ws.bufferedAmount > 4000) return;
    const now = performance.now();
    if (!at && now - sentAt < 1000 / (idle ? IDLE_HZ : SEND_HZ) - 4) return;
    sentAt = now;
    state.t = Math.round(now - began);
    ws.send(encodeState(state));
}

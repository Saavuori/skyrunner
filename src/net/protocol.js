// ---------- flying together: the messages ----------
// docs/MULTIPLAYER.md. Binary WebSocket messages, little-endian. server/src/protocol.rs reads and writes the same bytes on
// its own (it is built without the game's files); the simulated players (server/sim.js) use this module against it.
// Places are on the planet (latitude, longitude, height), and attitude and velocity are told in the east, up and south
// of that place (world/planet.js localFrame), so one player's floating origin never shows to another.
// Pure: no DOM, no three.js.

// Change it with the bytes: a server of another number answers with CLOSE.proto, and the game says to reload
export const PROTO = 1;
// client to server
export const HELLO = 1, STATE = 2;
// server to client
export const WELCOME = 10, PLAYER = 11, LEFT = 12, SNAP = 13, SKY = 14;
// why the server closes a connection
export const CLOSE = { full: 4001, proto: 4002, bad: 4003, address: 4005 };
export const HELLO_BYTES = 10, STATE_BYTES = 28, FULL_BYTES = 28, SHORT_BYTES = 16, SNAP_HEAD = 7;
// state flags (the two low bits say which of the attitude's four numbers was left out)
export const F = { ground: 4, parked: 8, hidden: 16, gearUp: 32, engine: 64, flaps: 128 };
// aircraft and upgrades by number: only ever add at the end
export const PLANES = ["runner", "bush", "tide", "twin", "jet", "loop", "swift", "wind", "haul"];
export const UPGRADES = ["engine", "tank", "eff", "wing", "gear", "hold", "floats"];

const DEG = 1e7, SQ2 = Math.SQRT1_2, i16 = v => Math.max(-32767, Math.min(32767, Math.round(v)));
const u8 = v => Math.max(0, Math.min(255, Math.round(v)));

export const packLook = lv => UPGRADES.reduce((n, id, i) => n + Math.min(15, Math.max(0, (lv && lv[id]) | 0)) * 16 ** i, 0);
export const unpackLook = n => Object.fromEntries(UPGRADES.map((id, i) => [id, Math.floor(n / 16 ** i) % 16]));

// look: { name: [adj, noun, number], plane: id, up: levels }
export function encodeHello(look) {
    const v = new DataView(new ArrayBuffer(HELLO_BYTES));
    v.setUint8(0, HELLO); v.setUint8(1, PROTO);
    for (let i = 0; i < 3; i++) v.setUint8(2 + i, look.name[i]);
    v.setUint8(5, Math.max(0, PLANES.indexOf(look.plane)));
    v.setUint32(6, packLook(look.up), true);
    return v.buffer;
}

// s: { t (the sender's clock, ms), lat, lon (degrees), alt (m), q: [x, y, z, w], v: [x, y, z] (m/s), rpm (0..1), flags,
// agl (on the ground: how high the aircraft's origin stands over the ground under it, m) }
export function encodeState(s) {
    const d = new DataView(new ArrayBuffer(STATE_BYTES)), q = s.q;
    let big = 0;
    for (let i = 1; i < 4; i++) if (Math.abs(q[i]) > Math.abs(q[big])) big = i;
    const sign = q[big] < 0 ? -1 : 1;
    d.setUint8(0, STATE); d.setUint16(1, s.t & 0xffff, true); d.setUint8(3, (s.flags & ~3) | big);
    d.setInt32(4, Math.round(s.lat * DEG), true); d.setInt32(8, Math.round(s.lon * DEG), true);
    d.setUint16(12, Math.max(0, Math.min(65535, Math.round((s.alt + 1000) * 4))), true);
    for (let i = 0, at = 14; i < 4; i++) if (i !== big) { d.setInt16(at, i16(q[i] * sign / SQ2 * 32767), true); at += 2; }
    for (let i = 0; i < 3; i++) d.setInt16(20 + i * 2, i16(s.v[i] * 50), true);
    d.setUint8(26, u8(s.rpm * 255));
    d.setUint8(27, u8((s.agl || 0) * 50));
    return d.buffer;
}

// the shared sky: the hour now, a weather by number (SKIES), a seed for its showers, and the wind
export const SKIES = ["fair", "hazy", "scattered", "showers"];
export function decodeSky(d, at = 1) {
    return { hour: d.getFloat32(at, true), kind: SKIES[d.getUint8(at + 4)] || "fair", seed: d.getUint32(at + 5, true), from: d.getUint16(at + 9, true) * Math.PI / 180, spd: d.getUint8(at + 11) / 10 };
}
export function decodeWelcome(d) {
    return { proto: d.getUint8(1), id: d.getUint8(2), max: d.getUint8(3), tickHz: d.getUint8(4), sky: decodeSky(d, 5) };
}
export function decodePlayer(d) {
    return { id: d.getUint8(1), name: [d.getUint8(2), d.getUint8(3), d.getUint8(4)], plane: PLANES[d.getUint8(5)] || PLANES[0], up: unpackLook(d.getUint32(6, true)) };
}

// the time of a sample: the server's clock cut to 16 bits, made whole again from the packet's own time
const whole = (now, t) => now - ((now - t) & 0xffff);
function fullSample(d, at, now) {
    const flags = d.getUint8(at + 3), big = flags & 3, q = [0, 0, 0, 0];
    let sum = 0;
    for (let i = 0, p = at + 14; i < 4; i++) if (i !== big) { q[i] = d.getInt16(p, true) / 32767 * SQ2; sum += q[i] * q[i]; p += 2; }
    q[big] = Math.sqrt(Math.max(0, 1 - sum));
    return {
        id: d.getUint8(at), full: true, t: whole(now, d.getUint16(at + 1, true)), flags: flags & ~3,
        lat: d.getInt32(at + 4, true) / DEG, lon: d.getInt32(at + 8, true) / DEG, alt: d.getUint16(at + 12, true) / 4 - 1000,
        q, v: [d.getInt16(at + 20, true) / 50, d.getInt16(at + 22, true) / 50, d.getInt16(at + 24, true) / 50],
        rpm: d.getUint8(at + 26) / 255, agl: d.getUint8(at + 27) / 50,
    };
}
// a far player: place, heading and speed only
function shortSample(d, at, now) {
    const h = d.getUint8(at + 14) / 256 * Math.PI * 2, spd = d.getUint8(at + 15) * 2, flags = d.getUint8(at + 3);
    return {
        id: d.getUint8(at), full: false, t: whole(now, d.getUint16(at + 1, true)), flags: flags & ~3,
        lat: d.getInt32(at + 4, true) / DEG, lon: d.getInt32(at + 8, true) / DEG, alt: d.getUint16(at + 12, true) / 4 - 1000,
        q: [0, -Math.sin(h / 2), 0, Math.cos(h / 2)], v: [Math.sin(h) * spd, 0, -Math.cos(h) * spd], rpm: 0.7, agl: 0,
    };
}
export function decodeSnap(d) {
    const now = d.getUint32(1, true), nFull = d.getUint8(5), nShort = d.getUint8(6), list = [];
    if (d.byteLength !== SNAP_HEAD + nFull * FULL_BYTES + nShort * SHORT_BYTES) return { now, list };
    let at = SNAP_HEAD;
    for (let i = 0; i < nFull; i++, at += FULL_BYTES) list.push(fullSample(d, at, now));
    for (let i = 0; i < nShort; i++, at += SHORT_BYTES) list.push(shortSample(d, at, now));
    return { now, list };
}

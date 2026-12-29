// ---------- flight tracks: the route atlas ----------
// The path of every piloted flight (docs/MASTER_PLAN_ADDENDUM.md, section 22.7), from the strip it left to where it
// ended, kept in the save (save.tracks) for the map and the hub's flight log. A track is recorded as the flight goes
// (tick.js adds a point every CADENCE s of flight, in the physics steps) and kept, or not, when it ends. The numbers
// are in src/data/discovery.js (TRACKS). No DOM, no three.js.
//
// A kept track: { no, kind, from, to, out, ac, wx, hr, job, km, s, found, pts }
//   no     its number (1, 2, 3...: the log counts on when the oldest are dropped)
//   kind   "piloted" (fast travel, Release 6, will add "fasttravel": drawn apart, and it reveals nothing)
//   from   the strip it took off from; to: the strip it landed on (null if it didn't)
//   out    how it ended: "landed", "crashed" or "abandoned" (back to the strip, or the main menu, mid-flight)
//   ac     the aircraft; wx: the weather; hr: the hour it left (game clock); job: what it carried, or null
//   km     the distance flown; s: the time flown (s); found: the places it sighted or charted
//   pts    the path, flat: x and z in tens of metres, height in metres and time in seconds, four whole numbers a point
import { OUTCOMES, TRACKS, TRACK_KINDS } from "./data/discovery.js";
import { ID_RE } from "./world/ids.js";

// the flight being recorded (null between flights); only this module changes it
export let live = null;
// a new flight from strip `from`: { ac, wx, hr, job } describe it
export function startTrack(from, info = {}) {
    live = { kind: "piloted", from, ac: info.ac || null, wx: info.wx || null, hr: info.hr ?? null, job: info.job || null, pts: [], step: TRACKS.step, km: 0, t: 0, air: false, prev: null, head: null, found: [] };
    return live;
}
const add = (L, x, y, z, t) => {
    L.pts.push(Math.round(x / 10), Math.round(z / 10), Math.max(0, Math.round(y)), Math.round(t));
    // too many points: drop every other one (keeping the newest) and space them twice as far from now on
    if (L.pts.length / 4 > TRACKS.points) {
        const P = L.pts, keep = [];
        for (let i = 0; i < P.length / 4; i++) if (i % 2 === 0 || i === P.length / 4 - 1) keep.push(P[i * 4], P[i * 4 + 1], P[i * 4 + 2], P[i * 4 + 3]);
        L.pts = keep; L.step *= 2;
    }
};
// the aircraft at (x, y, z) at flight time t s, airborne or not; force: add the point whatever the spacing (a flight's end)
export function trackPoint(x, y, z, t, airborne, force = false) {
    const L = live;
    if (!L) return;
    if (airborne) L.air = true;
    if (L.prev) L.km += Math.sqrt((x - L.prev.x) ** 2 + (z - L.prev.z) ** 2) / 1000;
    L.prev = { x, z };
    L.t = t;
    const n = L.pts.length;
    if (!n) { add(L, x, y, z, t); return; }
    const lx = L.pts[n - 4] * 10, lz = L.pts[n - 3] * 10, d = Math.sqrt((x - lx) ** 2 + (z - lz) ** 2);
    const head = Math.atan2(x - lx, z - lz), turn = L.head === null ? 0 : Math.abs(((head - L.head) * 180 / Math.PI + 540) % 360 - 180);
    if (force ? d > 5 : d >= L.step || (d >= TRACKS.turnMin && turn > TRACKS.turn)) { add(L, x, y, z, t); L.head = head; }
}
// a place sighted or charted on this flight
export function trackFound(id) { if (live && !live.found.includes(id)) live.found.push(id); }
// End the flight: keep it in s.tracks if it flew (left the ground and covered TRACKS.minKm), with outcome `out`
// (a key of OUTCOMES) and the strip it landed on. Returns the kept track, or null.
export function endTrack(s, out, to = null) {
    const L = live;
    live = null;
    if (!L || !L.air || L.km < TRACKS.minKm || L.pts.length < 8) return null;
    if (!Array.isArray(s.tracks)) s.tracks = [];
    const no = s.tracks.reduce((m, t) => Math.max(m, t.no | 0), 0) + 1;
    const rec = { no, kind: L.kind, from: L.from, to, out: OUTCOMES[out] ? out : "abandoned", ac: L.ac, wx: L.wx, hr: L.hr === null ? null : Math.round(L.hr * 10) / 10, job: L.job, km: Math.round(L.km * 10) / 10, s: Math.round(L.t), found: L.found.slice(), pts: L.pts };
    s.tracks.push(rec);
    while (s.tracks.length > TRACKS.max) s.tracks.shift();
    return rec;
}
// set the flight being recorded aside (a challenge is flown meanwhile: src/run.js), and take it up again
export function holdTrack() { const L = live; live = null; return L; }
export function resumeTrack(L) { live = L; }
// forget the flight being recorded without keeping it (a new game loaded mid-flight)
export function dropTrack() { live = null; }
// the points of a track (or the live one) as [{ x, z, y, t }]
export function points(tr) { const P = tr.pts, out = []; for (let i = 0; i + 3 < P.length; i += 4) out.push({ x: P[i] * 10, z: P[i + 1] * 10, y: P[i + 2], t: P[i + 3] }); return out; }

// A save's tracks as this version keeps them: entries that aren't tracks (a hand-edited save) are left out, and at most
// TRACKS.max of them, the newest. History only: nothing else depends on them.
export function cleanTracks(list) {
    if (!Array.isArray(list)) return [];
    const ok = t => t && typeof t === "object" && TRACK_KINDS.includes(t.kind) && Array.isArray(t.pts) && t.pts.length % 4 === 0 && t.pts.every(Number.isInteger)
        && (t.from === null || (typeof t.from === "string" && ID_RE.test(t.from))) && (t.to === null || (typeof t.to === "string" && ID_RE.test(t.to)));
    return list.filter(ok).slice(-TRACKS.max);
}

// ---------- the flat frame the game runs in (the floating origin) ----------
// docs/ARCHITECTURE.md ("Streamed terrain"). The physics, the camera and everything drawn work in a flat frame
// (world/planet.js localFrame: x east, z south, y up, in metres). Near home that is the home frame, Home Key at
// 0, 0, which the authored archipelago, its strips, the saves and the map are written in. Far from home a flat frame
// would stretch and its numbers grow too big for the GPU, so the game moves to a frame anchored at the aircraft, and
// moves it on every few km (ORIGIN in src/data/terrain.js). main.js's reanchor() carries everything over in one
// place; this module only decides when and keeps the frame. Pure (dmath only, no three.js).
import { ORIGIN } from "../data/terrain.js";
import { homeFrame, latLon, localFrame, tileKey, unitToTile } from "./planet.js";
import { datan2, hypot } from "./dmath.js";

// the frame now, and how many times it has moved (others read these; setFrame moves it)
export let frame = homeFrame;
export let frameNo = 0;
export function setFrame(F) { frame = F; frameNo++; }
export const atHome = () => frame === homeFrame;

// a point (x, z) of frame A in frame B
export function mapPoint(A, B, x, z) { return A === B ? { x, z } : B.fromUnit(A.toUnit(x, z)); }
// the turn (radians about up, as three.js turns: x towards −z) that carries directions at (x, z) of A into B
export function mapTurn(A, B, x, z) {
    if (A === B) return 0;
    const e = 10, p = mapPoint(A, B, x, z), px = mapPoint(A, B, x + e, z), pz = mapPoint(A, B, x, z + e);
    const J00 = px.x - p.x, J10 = px.z - p.z, J01 = pz.x - p.x, J11 = pz.z - p.z;
    return datan2(J01 - J10, J00 + J11);
}
// where a point of the current frame is in the home frame (for the map, the tracks and the saves); null when it is
// too far round the planet for the home frame to hold it
export function toHome(x, z) {
    if (frame === homeFrame) return { x, z };
    const p = frame.toUnit(x, z), a = homeFrame.anchor;
    if (p[0] * a[0] + p[1] * a[1] + p[2] * a[2] < 0.2) return null;
    return homeFrame.fromUnit(p);
}
// where a home-frame point is in the current frame
export function fromHome(x, z) { return frame === homeFrame ? { x, z } : frame.fromUnit(homeFrame.toUnit(x, z)); }
// a point of the current frame on the planet: its terrain tile (level 9) and where in it, latitude, longitude
export function globalOf(x, y, z) {
    const p = frame.toUnit(x, z), { tile, fx, fy } = unitToTile(p, 9), ll = latLon(p);
    return { tile: tileKey(tile), fx, fy, lat: ll.lat, lon: ll.lon, alt: y, unit: p };
}
// The frame the aircraft at (x, z) should be in, or null to stay. near(hx, hz, km): is an authored place (a built
// island) within km of this home-frame point? Out of the home frame beyond ORIGIN.homeKm with nothing authored near;
// back into it within 97% of that, or near an authored place; elsewhere, a new frame every ORIGIN.shiftKm.
export function frameFor(x, z, near = () => false) {
    const O = ORIGIN;
    if (frame === homeFrame) {
        if (hypot(x, z) < O.homeKm * 1000 || near(x, z, O.authoredKm)) return null;
        return localFrame(frame.toUnit(x, z));
    }
    if (hypot(x, z) < O.shiftKm * 1000) return null;
    const h = toHome(x, z);
    if (h && (hypot(h.x, h.z) < O.homeKm * 970 || near(h.x, h.z, O.authoredKm * 0.9))) return homeFrame;
    return localFrame(frame.toUnit(x, z));
}


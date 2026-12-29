import { clamp, dcos, dsin, hypot, smooth } from "./dmath.js";

// ---------- the air over a burning island ----------
// What an island's `fire` (src/data/epic.js) does to an aircraft at (x, y, z) from the island's middle: warm air rising over the lava and
// out of the vent (up, m/s), and how deep it is in the smoke (ash, 0 to 1). No drawing (render/fire.js has that).
const RAD = Math.PI / 180, out = { up: 0, ash: 0 };
export function fireAir(e, x, y, z) {
    const F = e.D.fire, C = e.C; out.up = out.ash = 0;
    const V = F.vent, dv = hypot(x - V.at[0], z - V.at[1]), gv = C.ground(V.at[0], V.at[1]);
    if (dv < V.r && y > gv - 40) out.up = V.up * smooth(1, 0.15, dv / V.r) * smooth(V.rise, V.rise * 0.35, y - gv) * 0.32;
    const L = F.lava;
    for (const l of C.lakes) if (l.lava && y > l.level) { const d = Math.max(0, hypot(x - l.x, z - l.z) - l.rmin); out.up = Math.max(out.up, L.lake * smooth(L.out, 0, d) * smooth(L.top, L.top * 0.3, y - l.level)); }
    for (const r of C.rivers) if (r.lava) { const B = r.P.box, m = L.out + 60; if (x < B[0] - m || x > B[2] + m || z < B[1] - m || z > B[3] + m) continue; const q = C.riverAt(r, x, z); out.up = Math.max(out.up, L.up * smooth(L.out, 0, q.d - q.w) * smooth(L.top, L.top * 0.3, y - q.level)); }
    // the smoke leans downwind as it rises, wider and wider
    const P = F.plume, h = y - P.from[1];
    if (h > -60 && h < P.rise) { const a = e.D.wind.from * RAD, lean = P.lean * Math.max(0, h), cx = P.from[0] - dsin(a) * lean, cz = P.from[2] + dcos(a) * lean, r = P.r[0] + (P.r[1] - P.r[0]) * clamp(h / P.rise, 0, 1); out.ash = smooth(1, 0.7, hypot(x - cx, z - cz) / r); }
    return out;
}
// whether what fills the hollow at (x, z) is molten rock
export function isLava(e, x, z) {
    for (const l of e.C.lakes) if (l.lava && hypot(x - l.x, z - l.z) < l.rmax) return true;
    for (const r of e.C.rivers) if (r.lava) { const q = e.C.riverAt(r, x, z); if (q.d < q.w) return true; }
    return false;
}

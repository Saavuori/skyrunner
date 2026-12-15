// ---------- the world's generation in a Web Worker ----------
// A module worker (new Worker(url, { type: "module" })) that runs world/geo.js, world/climate.js and
// world/drainage.js off the main thread: the developer map (ui/geomap.js) keeps a few of these busy. Each worker
// builds the planet's coarse passes itself the first time it needs them (they are deterministic, so every worker
// gets the same), and answers with plain typed arrays, transferred, not copied. 5a-3's streamed terrain will use the
// same jobs. Messages: { id, job, ... } in, { id, ok, ... } or { id, error } out.
//   heights   rows y0..y1 of a map projection (see project() below): Float32Array of heights; with `biomes`, also
//             each pixel's biome (world/biome.js): Uint8Array of 6 a pixel (the four families' weights, tundra and
//             snow, × 255)
//   basins    the coarse drainage (world/drainage.js basins()) and the coarse heights
//   climate   the climate grid (world/climate.js climateGrid()) and the distance to the coast
//   drainage  one macro-region on the fine grid (world/drainage.js macroDrainage())
import { sample, geoGrid } from "./geo.js";
import { climateGrid } from "./climate.js";
import { biomeAt } from "./biome.js";
import { basins, macroDrainage } from "./drainage.js";
import { RADIUS } from "./planet.js";
import { PI, dcos, dsin, hypot } from "./dmath.js";

// a map projection's point for pixel (i, j) of a W × H image:
//   { kind: "planet" }: longitude −180..180 across, latitude 90..−90 down (lon 0 at +x, east towards −z)
//   { kind: "disc", centre, east, north, span }: azimuthal equidistant round centre, span km across
export function project(P, i, j, W, H, out) {
    if (P.kind === "planet") {
        const lat = (0.5 - (j + 0.5) / H) * PI, lon = ((i + 0.5) / W - 0.5) * 2 * PI, c = dcos(lat);
        out[0] = c * dcos(lon); out[1] = dsin(lat); out[2] = -c * dsin(lon);
        return out;
    }
    const k = P.span / W, X = (i + 0.5 - W / 2) * k, Y = (H / 2 - j - 0.5) * k, d = hypot(X, Y), rho = d / (RADIUS / 1000);
    const c = dcos(rho), s = d > 0 ? dsin(rho) / d : 0, C = P.centre, E = P.east, N = P.north;
    for (let a = 0; a < 3; a++) out[a] = C[a] * c + s * (E[a] * X + N[a] * Y);
    return out;
}

const copy = a => a.slice();
if (typeof self !== "undefined" && typeof window === "undefined") {
    self.onmessage = e => {
        const m = e.data, t0 = performance.now();
        try {
            let res, transfer = [];
            if (m.job === "heights") {
                const { proj, W, H, y0, y1 } = m, h = new Float32Array((y1 - y0) * W), p = [0, 0, 0], S = {}, b = m.biomes ? new Uint8Array((y1 - y0) * W * 6) : null, o = {};
                for (let j = y0; j < y1; j++) for (let i = 0; i < W; i++) {
                    const k = (j - y0) * W + i;
                    project(proj, i, j, W, H, p); h[k] = sample(p[0], p[1], p[2], S).h;
                    if (b && h[k] >= 0) { biomeAt(p[0], p[1], p[2], h[k], 0, o); for (let f = 0; f < 4; f++) b[k * 6 + f] = Math.round(o.w[f] * 255); b[k * 6 + 4] = Math.round(o.tundra * 255); b[k * 6 + 5] = Math.round(o.snow * 255); }
                }
                res = { h, b, y0, y1 }; transfer = b ? [h.buffer, b.buffer] : [h.buffer];
            } else if (m.job === "basins") {
                const B = basins(), G = geoGrid();
                res = { down: copy(B.down), flow: copy(B.flow), area: copy(B.area), level: copy(B.level), lake: copy(B.lake), lakes: B.lakes.map(l => l.level), outlet: copy(G.outlet), h: copy(G.h) };
                transfer = [res.down.buffer, res.flow.buffer, res.area.buffer, res.level.buffer, res.lake.buffer, res.outlet.buffer, res.h.buffer];
            } else if (m.job === "climate") {
                const C = climateGrid(), G = geoGrid();
                res = { tSea: copy(C.tSea), rain: copy(C.rain), moist: copy(C.moist), runoff: copy(C.runoff), windE: copy(C.windE), windN: copy(C.windN), coastKm: copy(G.coastKm) };
                transfer = Object.values(res).map(a => a.buffer);
            } else if (m.job === "drainage") {
                const r = macroDrainage(m.tile);
                res = { tile: r.tile, size: r.size, x0: r.x0, y0: r.y0, elev: Float32Array.from(r.elev), down: copy(r.down), flow: copy(r.flow), area: copy(r.area), lake: Float32Array.from(r.lake), exits: r.exits, entries: r.entries, ms: r.ms };
                transfer = [res.elev.buffer, res.down.buffer, res.flow.buffer, res.area.buffer, res.lake.buffer];
            } else throw new Error(`no job ${m.job}`);
            self.postMessage({ id: m.id, ok: true, ms: performance.now() - t0, ...res }, transfer);
        } catch (err) { self.postMessage({ id: m.id, error: String(err && err.stack || err) }); }
    };
}

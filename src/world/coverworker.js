// ---------- the ground cover's cells in a Web Worker ----------
// A module worker for world/groundcover.js: which clumps stand in a cell (world/cover.js cellCover) is dear, 2 ms and more on an
// authored island, and in flight a hundred new ones a second come within reach. { land: [the islands' IDs], gen: [the generated strips] }
// in, whenever those change, then { id, face, X, Y, n }; { id, data } or { id, error } out, the array handed over, not copied.
// In the home frame only (the one a worker starts in).
import { cellCover } from "./cover.js";
import { byId } from "./islands.js";
import { setGenRunways, setLand } from "./jobs.js";

if (typeof self !== "undefined" && typeof window === "undefined") self.onmessage = e => {
    const m = e.data;
    try {
        if (m.land) { setLand(m.land.map(byId)); setGenRunways(m.gen); return; }
        const data = cellCover(m.face, m.X, m.Y, m.n);
        self.postMessage({ id: m.id, data }, [data.buffer]);
    } catch (err) { self.postMessage({ id: m.id, error: String(err && err.stack || err) }); }
};

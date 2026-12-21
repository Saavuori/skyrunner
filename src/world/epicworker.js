// ---------- the authored islands' pieces in a Web Worker ----------
// A module worker for world/epicland.js: { id, what, ... } in (world/epicgen.js runJob), { id, r } or { id, error } out,
// the arrays handed over, not copied.
import { buffersOf, runJob } from "./epicgen.js";
const state = {};
if (typeof self !== "undefined" && typeof window === "undefined") self.onmessage = e => {
    try { const r = runJob(e.data, state); self.postMessage({ id: e.data.id, r }, buffersOf(r)); } catch (err) { self.postMessage({ id: e.data.id, error: String(err && err.stack || err) }); }
};

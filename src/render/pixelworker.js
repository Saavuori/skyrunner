// ---------- the picture work in a Web Worker ----------
// A module worker for render/pixels.js: { id, ...job } in (render/pixelwork.js work), { id, r } or { id, error } out, the arrays handed over, not copied.
import { work } from "./pixelwork.js";
const buffers = r => { const out = []; for (const v of Object.values(r)) { if (v && v.buffer) out.push(v.buffer); else if (Array.isArray(v) || (v && typeof v === "object")) out.push(...buffers(v)); } return [...new Set(out)]; };
if (typeof self !== "undefined" && typeof window === "undefined") self.onmessage = async e => {
    const { id, ...job } = e.data;
    try { const r = await work(job, (w, h) => new OffscreenCanvas(w, h)); self.postMessage({ id, r }, buffers(r)); } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};

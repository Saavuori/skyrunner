import { work } from "./pixelwork.js";

// ---------- picture work, asked for ----------
// pix(job): what render/pixelwork.js makes of it, from a worker; on the main thread where a worker can't be had, or failed to start
export const PIX = { off: typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || (typeof location !== "undefined" && /[?&]nopixelworker\b/.test(location.search)), workers: [], made: 0, here: 0 };
const N = Math.max(1, Math.min(4, (typeof navigator !== "undefined" && navigator.hardwareConcurrency || 4) - 2)), wait = new Map(); let id = 0;
const here = job => { PIX.here++; return work(job, (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }); };
function off(why) { if (PIX.off) return; console.warn("pictures: the workers failed, doing it here:", why); PIX.off = true; for (const w of PIX.workers) w.w.terminate(); PIX.workers = []; for (const q of wait.values()) here(q.job).then(q.ok, q.no); wait.clear(); }
function start() {
    try {
        for (let i = 0; i < N; i++) {
            const o = { w: new Worker(new URL("./pixelworker.js", import.meta.url), { type: "module" }), busy: 0 };
            o.w.onmessage = ({ data: m }) => { const q = wait.get(m.id); if (!q) return; wait.delete(m.id); o.busy--; PIX.made++; if (m.error) q.no(new Error(m.error)); else q.ok(m.r); };
            o.w.onerror = e => { e.preventDefault && e.preventDefault(); off(e.message || "a worker error"); };
            PIX.workers.push(o);
        }
    } catch (e) { off(e.message); }
}
export function pix(job) {
    if (!PIX.off && !PIX.workers.length) start();
    if (PIX.off) return here(job);
    return new Promise((ok, no) => { const o = PIX.workers.reduce((a, b) => b.busy < a.busy ? b : a), n = ++id; o.busy++; wait.set(n, { job, ok, no }); o.w.postMessage({ id: n, ...job }); });
}

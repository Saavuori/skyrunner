// ---------- world/relief.js in a Web Worker ----------
// { id, q } in, { id, r } out, the arrays handed over, not copied.
import { reliefWith } from "./relief.js";
if (typeof self !== "undefined" && typeof window === "undefined") self.onmessage = e => {
    const r = reliefWith(e.data.q); self.postMessage({ id: e.data.id, r }, [...Object.values(r), ...Object.values(r.layers)].filter(v => v.buffer).map(v => v.buffer));
};

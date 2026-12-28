// ---------- world/relief.js in a Web Worker ----------
// { id, q } in, { id, r } out, the arrays handed over, not copied.
import { reliefMesh } from "./relief.js";
if (typeof self !== "undefined" && typeof window === "undefined") self.onmessage = e => {
    const r = reliefMesh(e.data.q); self.postMessage({ id: e.data.id, r }, Object.values(r).filter(v => v.buffer).map(v => v.buffer));
};

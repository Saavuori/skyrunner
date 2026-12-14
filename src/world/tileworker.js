// ---------- streamed terrain tiles in a Web Worker ----------
// A module worker (new Worker(url, { type: "module" })) that makes tiles with world/tilegen.js for world/stream.js,
// which keeps a few of them busy. Messages: { id, tile, N, props } in; { id, ok, ...tile } (its arrays transferred,
// not copied) or { id, error } out.
import { buildTile, tileBuffers } from "./tilegen.js";

if (typeof self !== "undefined" && typeof window === "undefined") {
    self.onmessage = e => {
        const m = e.data;
        try {
            const r = buildTile(m.tile, m.N, { props: m.props });
            self.postMessage({ id: m.id, ok: true, ...r }, tileBuffers(r));
        } catch (err) { self.postMessage({ id: m.id, error: String(err && err.stack || err) }); }
    };
}

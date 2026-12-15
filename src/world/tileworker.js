// ---------- streamed terrain tiles in a Web Worker ----------
// A module worker (new Worker(url, { type: "module" })) that makes tiles with world/tilegen.js for world/stream.js,
// which keeps a few of them busy. Messages: { id, tile, N, props } in; { id, ok, ...tile } (its arrays transferred,
// not copied) or { id, error } out. world/fields.js also asks one for settlements (world/sites.js): { id, near: [unit
// vector, km] } or { id, gateway: [home, north, east] } in; { id, ok, sites: [[key, record or null], ...], gateway } out.
import { buildTile, tileBuffers } from "./tilegen.js";
import { cellKey, cellsNear, gateway, site } from "./sites.js";

if (typeof self !== "undefined" && typeof window === "undefined") {
    self.onmessage = e => {
        const m = e.data;
        try {
            if (m.near || m.gateway) {
                const out = [];
                let g = null;
                if (m.near) for (const t of cellsNear(m.near[0], m.near[1])) out.push([cellKey(t.face, t.x, t.y), site(t.face, t.x, t.y)]);
                if (m.gateway) { g = gateway(...m.gateway); if (g) out.push([g.site.key, g.site]); }
                self.postMessage({ id: m.id, ok: true, sites: out, gateway: g && { key: g.site.key, km: g.km } });
                return;
            }
            const r = buildTile(m.tile, m.N, { props: m.props });
            self.postMessage({ id: m.id, ok: true, ...r }, tileBuffers(r));
        } catch (err) { self.postMessage({ id: m.id, error: String(err && err.stack || err) }); }
    };
}

import { renderer } from "./graphics.js";

// ---------- big pictures, sent a little at a time ----------
// three.js sends a picture to the graphics card in the frame that first draws it, all of it: the stacks of scans, 128 MB each, held the game for
// seconds after the menu came up. Here one is sent before anything uses it, CHUNK bytes at a time with the game running on in between.
//   await toCard(t)          a DataTexture or DataArrayTexture (with its own levels in t.mipmaps, or none: then they are made on the card)
//   await toCard(t, true)    and the game's own copy is let go afterwards (nothing may ask for t.image.data, or dispose of t and use it again)
const CHUNK = 6 * 1048576;
export const CARD = { on: true, sent: 0, waiting: 0 };
const breath = () => new Promise(ok => setTimeout(ok, 0));
let last = Promise.resolve(), left = CHUNK;
export function toCard(t, letGo = false) { CARD.waiting++; const p = last.then(() => send(t, letGo)).catch(e => { console.warn("a picture goes to the graphics card whole:", e.message); t.source.dataReady = true; t.needsUpdate = true; }).finally(() => { CARD.waiting--; }); last = p; return p.then(() => t); }
async function send(t, letGo) {
    const B = renderer.backend, dev = B.device, own = t.mipmaps && t.mipmaps.length > 1 ? t.mipmaps : null, L = own || [t.image], D = t.image.depth || 1;
    if (!CARD.on || !dev || t.flipY) return;
    // (the room for it, empty: three.js leaves the pixels alone while the source says they aren't there)
    t.source.dataReady = false; renderer.initTexture(t);
    const gpu = B.get(t).texture; if (!gpu || gpu.width !== t.image.width || gpu.mipLevelCount < L.length) throw new Error("not made as expected");
    for (let l = 0; l < L.length; l++) {
        const { data, width: w, height: h } = L[l], line = data.length / D / h, bytes = line * data.BYTES_PER_ELEMENT;
        for (let z = 0; z < D; z++) for (let y = 0; y < h;) {
            if (left < bytes) { await breath(); left = CHUNK; }
            const n = Math.min(h - y, Math.max(1, Math.floor(left / bytes)));
            dev.queue.writeTexture({ texture: gpu, mipLevel: l, origin: [0, y, z] }, data, { offset: (z * h + y) * bytes, bytesPerRow: bytes }, [w, n, 1]);
            y += n; left -= n * bytes; CARD.sent += n * bytes;
        }
    }
    if (!own && t.generateMipmaps) B.generateMipmaps(t);
    t.source.dataReady = true;
    if (letGo) { const { width, height } = t.image; t.source.data = D > 1 ? { width, height, depth: D, data: null } : { width, height, data: null }; }
}

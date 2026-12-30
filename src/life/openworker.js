// The director's open places looked for off the main thread (a module worker). In: { key, types, x, z } to begin, then
// { x, z } now and then as the aircraft moves (what is near it is done first). Out: { places: [[x, z, type], ...] }, a few at a time.
import { placeAt, placeQueue } from "./openplaces.js";

let key = null, types = [], queue = [], at = { x: 0, z: 0 }, busy = false;
const sort = () => { const d = p => (p[0] - at.x) ** 2 + (p[1] - at.z) ** 2; queue.sort((a, b) => d(b) - d(a)); };      // (the nearest last)
function work() {
    const places = [], t = performance.now();
    while (queue.length && performance.now() - t < 120) { const [x, z] = queue.pop(); for (const type of types) if (placeAt(key, x, z, type)) places.push([x, z, type]); }
    if (places.length) self.postMessage({ places });
    busy = queue.length > 0; if (busy) setTimeout(work, 30);
}
self.onmessage = e => {
    const m = e.data; at = { x: m.x, z: m.z };
    try { if (m.key) { key = m.key; types = m.types; queue = placeQueue(key, at.x, at.z).reverse(); } else sort(); if (!busy && queue.length) { busy = true; work(); } } catch (err) { console.warn("open places:", err); }
};

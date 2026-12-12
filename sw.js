// Service worker: makes Sky Runner installable and playable offline once it has been opened.
// The game's own files are fetched fresh when online (so updates arrive) and served from the
// cache when not; three.js and the fonts never change at their address, so they come from the cache.
const CACHE = "skyrunner-v1";
const CORE = ["./", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"];
const LIBS = ["https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"];

self.addEventListener("install", (e) => {
    e.waitUntil((async () => {
        const c = await caches.open(CACHE);
        await c.addAll(CORE);
        // best effort: the page caches the library itself on first use if this fails
        await Promise.all(LIBS.map((u) => c.add(u).catch(() => {})));
        await self.skipWaiting();
    })());
});

self.addEventListener("activate", (e) => {
    e.waitUntil((async () => {
        for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET" || !req.url.startsWith("http")) return;
    const own = new URL(req.url).origin === self.location.origin;
    e.respondWith(own ? fresh(req) : cached(req));
});

async function fresh(req) {
    const c = await caches.open(CACHE);
    try {
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
    } catch (err) {
        const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === "navigate" && await c.match("./"));
        if (hit) return hit;
        throw err;
    }
}

async function cached(req) {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok || res.type === "opaque") c.put(req, res.clone());
    return res;
}

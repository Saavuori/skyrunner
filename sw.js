// Service worker: makes Sky Runner installable and playable offline once it has been opened.
// The game's own files are fetched fresh when online (so updates arrive) and served from the
// cache when not; the fonts never change at their address, so they come from the cache.
// CORE lists every file the game needs: add new modules here.
const CACHE = "skyrunner-v6";
const CORE = ["./", "style.css", "vendor/three.webgpu.js", "vendor/three.tsl.js", "vendor/three.core.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png",
    "src/util.js", "src/progress.js", "src/world/islands.js", "src/world/jobs.js", "src/render/graphics.js", "src/render/sky.js", "src/render/sea.js", "src/world/terrain.js", "src/world/vegetation.js", "src/world/airfield.js", "src/world/beacons.js", "src/world/weather.js", "src/world/daytime.js", "src/plane/model.js", "src/plane/upgrades.js", "src/ui/hangar.js", "src/render/effects.js", "src/ui/panel.js", "src/audio.js", "src/flight/physics.js", "src/ui/input.js", "src/game.js", "src/tick.js", "src/ui/map.js", "src/ui/hud.js", "src/ui/stats.js", "src/replay.js", "src/render/quality.js", "src/main.js"];

self.addEventListener("install", (e) => {
    e.waitUntil((async () => {
        const c = await caches.open(CACHE);
        await c.addAll(CORE);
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

// Service worker: makes Farwing installable and playable offline once it has been opened.
// The game's own files are fetched fresh when online (so updates arrive) and served from the
// cache when not; the fonts never change at their address, so they come from the cache.
// CORE lists every file the game needs: add new modules here.
// Files under assets/ (models, textures, sounds; their URLs carry a version, ?v=) are kept in a cache of their own and
// served from it first: they are large, and a new version of one has a new URL anyway. Only the newest version of
// each is kept. assets/manifest.json itself is fetched fresh like the code, so new versions are found.
const CACHE = "skyrunner-v179", ASSETS = "skyrunner-assets-v1";
const CORE = ["./", "style.css", "vendor/three.webgpu.js", "vendor/three.tsl.js", "vendor/three.nodes.js", "vendor/three.core.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "assets/manifest.json",
    "src/util.js", "src/version.js", "src/data/solids.js", "src/flight/hit.js", "src/solids.js", "src/world/dmath.js", "src/world/ids.js", "src/data/world.js", "src/world/planet.js", "src/save.js", "src/data/mode.js", "src/data/graphics.js", "src/render/tier.js", "src/render/fade.js", "src/render/leaves.js", "src/render/shadowkeep.js", "src/render/shapes.js", "src/render/pixels.js", "src/render/tocard.js", "src/render/pixelwork.js", "src/render/pixelworker.js", "src/render/uniforms.js", "src/render/engine.js", "src/render/warm.js", "src/render/precise.js", "src/render/still.js", "src/render/culled.js", "src/render/cutout.js", "src/render/crowns.js", "src/render/gputime.js", "src/mode.js", "src/free.js", "src/meet.js", "src/ui/freefly.js", "src/ui/startlist.js", "src/ui/title.js", "src/ui/padnav.js", "src/ui/auto.js", "src/assets.js", "src/data/aircraft.js", "src/flight/aero.js", "src/data/upgrades.js", "src/data/missions.js", "src/data/islands.js", "src/data/weather.js", "src/data/sea.js", "src/data/hull.js", "src/flight/hull.js", "src/plane/frame.js", "src/plane/boat.js", "src/flight/jet.js", "src/plane/jet.js", "src/plane/spray.js", "src/plane/touch.js", "src/render/dust.js", "src/render/spray.js", "src/render/splash.js", "src/render/wakestrip.js", "src/data/touch.js", "src/world/waves.js", "src/world/seastate.js", "src/data/profiles.js", "src/data/validate.js", "src/data/geo.js", "src/data/biomes.js", "src/world/grid.js", "src/world/geo.js", "src/world/climate.js", "src/world/biome.js", "src/world/drainage.js", "src/world/geoworker.js", "src/ui/geomap.js", "vendor/addons/utils/BufferGeometryUtils.js", "src/progress.js", "src/world/islands.js", "src/world/jobs.js", "src/data/epic.js", "src/data/isleview.js", "src/world/isleskin.js", "src/world/islemodels.js", "src/world/fire.js", "src/render/fire.js", "src/world/bergs.js", "src/render/ice.js", "src/world/needles.js", "src/world/cavegen.js", "src/world/caveview.js", "src/data/isles/emberhorn.js", "src/data/isles/lanternwell.js", "src/data/isles/highshade.js", "src/data/isles/stillwater.js", "src/data/isles/palesand.js", "src/data/isles/skyglass.js", "src/data/isles/hacklestone.js", "src/data/isles/hacklestone-rocks.js", "src/data/isles/winterhark.js", "src/data/creatures.js", "src/life/herds.js", "src/data/encounters.js", "src/life/encounters.js", "src/life/openplaces.js", "src/life/openworker.js", "src/life/variety.js", "src/life/openground.js", "src/life/lizards.js", "src/life/nearby.js", "src/life/creatures.js", "src/life/voices.js", "src/life/pods.js", "src/life/seahomes.js", "src/life/seaspray.js", "src/life/seavoices.js", "src/life/wetskin.js", "src/life/opensea.js", "src/world/epic.js", "src/world/cave.js", "src/world/epicgen.js", "src/world/watershape.js", "src/world/epicworker.js", "src/world/epicland.js", "src/world/epicground.js", "src/data/reef.js", "src/world/reefmask.js", "src/world/reefheads.js", "src/data/lagoon.js", "src/world/lagoon.js", "src/world/lagoonview.js", "src/world/lagoonshows.js", "src/world/pool.js", "src/render/clearwater.js", "src/world/land.js", "src/world/epicfinds.js", "src/world/wildlife.js", "src/world/cavelight.js", "src/ui/loading.js", "src/render/saltmirror.js", "src/render/cloudreflect.js", "src/net/craft.js", "src/render/hillsun.js", "src/life/iceview.js", "src/life/flyfishview.js", "src/life/flyfish.js", "src/life/colony.js", "src/data/icelife.js", "src/world/birdmodels.js", "src/world/birdflocks.js", "src/data/birdshapes.js", "src/data/birds.js", "src/data/flyfish.js", "src/render/slalom.js", "src/render/glass.js", "src/world/stripskin.js", "src/render/icecliff.js", "src/world/lifeplace.js", "src/data/reeflife.js", "src/life/near.js", "src/life/reef.js", "src/life/reefshapes.js", "src/life/reefview.js", "src/life/flocks.js", "src/finds.js", "src/render/inland.js", "src/render/lakemirror.js", "src/render/graphics.js", "src/render/sky.js", "src/render/cloudfield.js", "src/render/solidclouds.js", "src/render/vclouds.js", "vendor/addons/csm/CSMShadowNode.js", "vendor/addons/csm/CSMFrustum.js", "src/render/atmosphere.js", "src/render/waterline.js", "src/render/sea.js", "src/render/lagoon.js",
    "src/render/ripples.js", "src/render/bark.js", "src/world/terrain.js", "src/world/vegetation.js", "src/world/airfield.js", "src/data/scenery.js", "src/world/envkit.js", "src/world/ground.js", "src/world/scatter.js", "src/world/flora.js", "src/world/props.js", "src/world/scenery.js", "src/world/homekey.js", "src/world/homeplan.js", "src/data/homekey.js", "src/world/beacons.js", "src/world/weather.js", "src/world/daytime.js", "src/plane/model.js", "src/plane/upgrades.js", "src/ui/hangar.js", "src/render/puffs.js", "src/plane/wreck.js", "src/data/crash.js", "src/ui/panel.js", "src/audio.js", "src/flight/physics.js", "src/flight/ditch.js", "src/data/shallows.js", "src/world/shelf.js", "src/render/shelf.js", "src/ui/input.js", "src/game.js", "src/tick.js", "src/ui/map.js", "src/ui/hud.js", "src/ui/stats.js", "src/replay.js", "src/render/quality.js", "src/render/batch.js", "src/render/tone.js", "src/render/eye.js", "src/render/motion.js", "src/data/light.js", "src/render/post.js", "src/plane/rig.js", "src/plane/cockpit.js", "src/plane/aircraft.js", "vendor/addons/tsl/display/BloomNode.js", "vendor/addons/tsl/display/FXAANode.js", "vendor/addons/tsl/display/SMAANode.js", "vendor/addons/tsl/display/GTAONode.js", "vendor/addons/tsl/utils/TAAUtils.js", "src/render/cameras.js", "src/flight/systems.js", "src/ui/curves.js", "src/ui/gamepad.js", "src/ui/haptics.js", "src/ui/tilt.js", "src/ui/layout.js", "src/ui/settings.js", "src/main.js", "src/data/services.js", "src/ops.js", "src/ui/hub.js", "src/data/discovery.js", "src/discovery.js", "src/devmode.js", "src/tracks.js", "src/ui/atlas.js", "src/data/pay.js", "src/world/delivery.js", "src/data/terrain.js", "src/world/height.js", "src/world/tilegen.js", "src/world/tileworker.js", "src/world/origin.js", "src/world/load.js", "src/world/stream.js", "src/world/biomeflora.js", "src/render/curve.js", "src/data/settlements.js", "src/world/sites.js", "src/world/fields.js", "src/data/bases.js", "src/bases.js", "src/data/groundcover.js", "src/world/cover.js", "src/world/coverworker.js", "src/world/splat.js", "src/world/groundcover.js", "src/data/surfaces.js", "src/render/surfaces.js", "src/render/grade.js", "src/render/landlight.js", "src/world/landshade.js", "src/world/scanground.js", "src/world/relief.js", "src/world/blades.js", "src/render/wear.js", "src/data/wear.js", "src/world/reliefworker.js", "src/world/realground.js", "src/world/realstrip.js", "src/data/sights.js", "src/data/sightshapes.js", "src/world/sights.js", "src/world/sightland.js", "src/life/shore.js", "src/plane/likeness.js", "src/data/lift.js", "src/flight/lift.js", "src/data/challenges.js", "src/challenges.js", "src/board.js", "src/run.js", "src/ui/challenges.js", "src/render/course.js", "src/data/records.js", "src/data/rivals.js", "src/ui/medals.js", "src/records.js", "src/recording.js",
    // flying together (docs/MULTIPLAYER.md)
    "src/data/net.js", "src/net/protocol.js", "src/net/peers.js", "src/net/client.js", "src/net/view.js", "src/net/labels.js", "src/net/ui.js",
    // the loaders for assets/ (the aircraft are Draco-compressed: the decoder too, so they open offline)
    "vendor/addons/tsl/display/TAAUNode.js", "vendor/addons/math/Halton.js", "vendor/addons/utils/Reprojection.js", "vendor/addons/tsl/display/SharpenNode.js", "vendor/addons/tsl/display/SSGINode.js", "vendor/addons/tsl/display/SSSNode.js", "vendor/addons/tsl/utils/traceLinear.js", "vendor/addons/loaders/GLTFLoader.js", "vendor/addons/utils/SkeletonUtils.js", "vendor/addons/loaders/DRACOLoader.js", "vendor/addons/libs/meshopt_decoder.module.js", "vendor/addons/loaders/KTX2Loader.js", "vendor/addons/libs/ktx-parse.module.js", "vendor/addons/libs/zstddec.module.js", "vendor/addons/math/ColorSpaces.js", "vendor/addons/utils/WorkerPool.js", "vendor/addons/libs/draco/gltf/draco_wasm_wrapper.js", "vendor/addons/libs/draco/gltf/draco_decoder.wasm"];

self.addEventListener("install", (e) => {
    e.waitUntil((async () => {
        const c = await caches.open(CACHE);
        await c.addAll(CORE);
        await self.skipWaiting();
    })());
});

self.addEventListener("activate", (e) => {
    e.waitUntil((async () => {
        for (const k of await caches.keys()) if (k !== CACHE && k !== ASSETS) await caches.delete(k);
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET" || !req.url.startsWith("http")) return;
    const url = new URL(req.url), own = url.origin === self.location.origin;
    const asset = own && url.pathname.startsWith(new URL("assets/", self.registration.scope).pathname) && !url.pathname.endsWith("/manifest.json");
    e.respondWith(asset ? stored(req) : own ? fresh(req) : cached(req));
});

async function stored(req) {
    const c = await caches.open(ASSETS);
    const hit = await c.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) {
        await c.put(req, res.clone());
        // the same file at another version is out of date now
        const path = new URL(req.url).pathname;
        for (const k of await c.keys()) if (k.url !== req.url && new URL(k.url).pathname === path) await c.delete(k);
    }
    return res;
}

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

# Sky Runner: architecture

How the game is put together today (Sky Runner 2.0, step 1a). Written from the code; keep it in step with the code
when either changes. The master plan (docs/MASTER_PLAN.md) says where this is going; this file says where it is.

## In one paragraph

A static web page: `index.html`, `style.css` (its tokens at the top: one gold accent, red only for warnings, three type sizes, the safe-area insets), ES modules under `src/`, three.js r188 under `vendor/` (resolved by an
import map), a service worker (`sw.js`) for offline play. No build step, no runtime dependencies on other sites
except the fonts. Rendering is three.js's `WebGPURenderer`, on WebGPU only: `index.html` looks for an
adapter before any of the game loads, and shows a page of its own (`#pNoGpu`) where there is none; `graphics.js` takes
three.js's silent WebGL fallback away. Every material is a node material and every custom shader is TSL. Where this
file says *Balanced*, it means the graphics tier Low, which reads the tables' `balanced` entries. The flight model is a rigid body stepped at a fixed 240 Hz. The world is a chain of procedurally
generated islands built from seeded random numbers and the game's own deterministic maths (`world/dmath.js`), so it
is the same for everyone, in every browser, and nothing about it is stored. The islands are the authored starting
region of a planet-sized world of cube-sphere tiles (`world/planet.js`; "World foundation" below), and every island
and strip has a stable ID (`world/ids.js`).
Progress lives in `localStorage`, in three versioned save slots.

The game opens in one of two modes, fixed for the life of the page: free flying (now) or the full game. "Free flying"
below says what differs; the rest of this file describes the full game, which free flying is a part of.

## Module map

Sizes are lines, to show where the weight is.

| Area | Module | What it does |
| --- | --- | --- |
| Start-up | `main.js` (181) | The render loop (`frame`), which camera runs when, per-frame scenery updates (sky, sea, shadows, clouds, beams, PAPI), the loading screen's steps and `window.__sky`, the hook the tests drive the game through. Imported first; imports everything. |
| Flying together | `net/` (`protocol`, `peers`, `client`, `view`, `ui`) | Players see each other through the server in `server/`: `docs/MULTIPLAYER.md`. `main.js` calls `netFrame` once a frame; without a server address, or before joining, it does nothing. |
| | `version.js` | The version on screen: `BUILD`, `DATE`, `NEWS`; `askNewer()` reads the number in the site's `sw.js` and offers a reload. |
| | `util.js` (7) | `$`, vector aliases; re-exports `clamp`, `smooth`, `noise`, `fbm` and `rng` from `world/dmath.js`. |
| Game flow | `game.js` (319) | The state machine (below), spawning on a strip (`spawnOn`, and `prepareLeg` for everything but the plane's place), arrival and pay, opening and leaving the ground operations hub (`openHub`, `departHub`, `parkFromHub`, `parkedOn`), crashes, the menu (settings, save slots, export and import), the service-worker registration. |
| Ground operations | `ops.js` (129), `ui/hub.js` (313), `data/services.js` | The hub after a landing (docs/MASTER_PLAN_ADDENDUM.md, section 21). `ops.js` holds the rules: which services a strip offers (its kind's facilities in `data/services.js`), buying upgrades and aircraft, the destination and the load (`setDest`, `clearDest`, `setLoad`, `suggestLoad`, `quote`, `maxLoad`; below), and the departure check (blocks with what to do, warnings). `ui/hub.js` renders the areas (Fly to: the destinations with distance, difficulty dots and pay, nearest or best pay first, then the places to explore; Cargo: the crate stepper with the pay, weight, take-off run and range; Fleet, Upgrades, Map, Services, Flight log), the navigation (a rail, a bottom bar with More on a phone held upright), the departure summary (one line, a tap for the details; what blocks the take-off always shown) and the confirming taps, and passes taps to `ops.js` and `game.js`; it changes no coins, upgrades or loads itself. |
| Deliveries | `world/delivery.js` (70), `data/pay.js` (38) | Destination and cargo (below). `world/delivery.js` is pure, no DOM: a strip's landing `difficulty` (level 1–5 from its runway, surface, slope, height, crosswind and type), `payFor(from, to, crates)` with its parts, `destinations(save, here)` (the paying ones and the ones to explore, nearest first) and `pays`. The numbers are in `data/pay.js`. |
| Exploration | `discovery.js` (205), `tracks.js` (75), `ui/atlas.js` (589), `data/discovery.js` | The exploration map (docs/MASTER_PLAN_ADDENDUM.md, section 22; below). `discovery.js` holds the rules, pure: the four states per place and the leads, raising a state (never lowering), what a landing gives (`visit`), migrating an old save (`fromVisited`), one look round from the aircraft (`survey`) and what the player may be shown of a place (`aim`, `leadArea`). `tracks.js` records the flight being flown and ends it into the save's log. `ui/atlas.js` is the full-screen map: drawing, panning and pinching, the layers, the destination panel, and a small copy for the hub. |
| | `tick.js` (165) | The game logic in flight: the fixed step (`flightStep`: control lag, the engine model and systems the control profile asks for, flaps and spoilers, gusts and thermals, fuel, the flight clock, physics) and the drawn pose between steps; per frame, the time of day, missions, take-off and landing measurement, touchdowns, hints. |
| | `replay.js` (78) | The 30 s flight recorder (20 Hz ring buffer) and its playback with a ghost plane (batched like the plane), filmed by the director in `render/cameras.js`. |
| Flight | `flight/physics.js` (213) | The flight state `st`, wheels, wind on the runway, the rigid-body step `physics(dt, controls)` (P-factor, wing drop and how sharply lift breaks past the stall come from the control profile; lift from the air across the wing only, falling with cos² of the sideslip; a cambered wing that lifts less upside down; the rudder (the aircraft's `rudder`) against the fin's pull into the airflow, both in the propeller's slipstream, which fades with the thrust; the load on the cabin floor `st.gz`), mission effects in flight (passenger comfort, the examiner's engine cut). |
| | `flight/aero.js` (21) | The airframe's drag polar (`cdAirframe`: the lift-free drag plus the induced drag) and the propeller (`propForce`: thrust that fades with airspeed, and the windmilling drag when the throttle is closed), from the aircraft's numbers in `SP`. Shared by the physics and the take-off estimate, so the two can't drift apart. |
| | `flight/jet.js` | A jet (an aircraft with `jet` in `data/aircraft.js`, `SP.jet`): the turbine and its approach idle (`turbineTick`, `st.appr`), its push, the stick that asks for g (`jetAngle`, `st.law`), the low-and-slow warning (`warnStep`, `st.warn`), the wheels that fold for the eye only (`wheelsStep`). |
| | `flight/hull.js`, `data/hull.js` | The flying boat (an aircraft with `hull`): `hullForces` in place of the floats in every step, `gearStep` (wheels that follow what lies below, `st.gear` 1 down to 0 up, `st.gearMode` by hand; the water rudder `st.wrud`); `gearWrong` for the warning; its numbers. See *Sky, clouds and light* and `docs/AMPHIBIAN.md`. |
| | `flight/systems.js` (46) | The fuel feed (`FEED`: a float carburettor that starves under negative g, `st.feed`) and extension points for Simulation: `ENGINES` (engine models: `simple`; `managed` is simple until engine management lands) and `SYSTEMS` (`registerSystem({ id, reset, tick })`), run in every fixed physics step by `tick.js` for the systems the profile lists. |
| Airstrips | `bases.js`, `data/bases.js` | Owning airstrips and repositioning between them (the addendum's Releases 5 and 6, simplified). `data/bases.js` holds the numbers: each kind of strip (a settlement tier, an island's, a practice strip) for sale or not (with why), its price and demand; the income and upkeep a delivery, the owner's bonus, four upgrades (one price, one effect each), the reposition's rates. `bases.js` holds the rules over a save, pure (no DOM, no three.js): `assess` (price, what it brings, why not), `buy`, `sell`, `buyFix`, `setHome`, `ledger` (each strip's income less upkeep a delivery, and the total), `bonus`, `facilities` (a strip's own and those its upgrades add; `ops.js` asks it), `moveQuote`, `canMove` and `move` (the reposition: coins and the strip; the clock is the caller's). Each checks everything before it changes anything, so a refused one changes nothing and a repeated one does nothing. `game.js` `arrive` adds the bonus and the "Your strips" line to a delivery's receipt and mends the gear free at your own strip; `game.js` `reposition` moves the plane (no track, landing, discovery or receipt), advances the clock and opens the hub there. `ui/hub.js` draws the card at the top of Services; `ui/atlas.js` flags your strips and offers Reposition on their cards; `world/fields.js` builds a generated strip with the hangar or lights its owner bought (`rebuildField`). |
| Free flying | `mode.js`, `free.js`, `ui/freefly.js`, `data/mode.js` | Which game this is, free flying's record, and its chooser ("Free flying" below) |
| Save | `save.js` (295) | Save slots, versions and migrations (the assists switch became the control profile in version 3; `withAssist` keeps `save.assist` working on top of it; island numbers became stable IDs in version 5; discovery in 6; contracts and the pilot record in 7, gone again in 8, where a contract became a plain delivery), backup and recovery, export and import. Pure: no DOM, no three.js. |
| | `progress.js` (50) | The live save (`save`, `persist`), `reach()` (the farthest main island reached, from `save.visited`), `profile()` (the control profile in use), `devMode()` and `price()` (developer mode, from the setting or `?dev`: every upgrade and aircraft costs nothing), and `spec()`, which turns the aircraft and its upgrades into the flight numbers `SP` and `MASS`. |
| | `devmode.js` (68) | Developer mode's map and travel: every home place whatever has been found (`homePlaces`), the ground's height anywhere (`groundOver`, `safeHeight`), and the home islands built near the aircraft (`landNear`, `landFrame`, through `extraLand` in `world/airfield.js`). The teleports themselves are in `game.js`, their buttons in `ui/atlas.js` and `ui/geomap.js`. |
| | `stripskin.js` | The material an authored island's unpaved strip is laid in (`data/isleview.js` `runway`); drawn only |
| Content | `data/aircraft.js`, `upgrades.js`, `missions.js`, `pay.js`, `islands.js`, `weather.js`, `profiles.js`, `scenery.js`, `world.js`, `biomes.js` | Plain data with a `VERSION` each: the world's identity (seed, generator and definition versions), the planet's radius, the tile levels and the home region's anchor tile (`world.js`), the aircraft, upgrades (prices, effects, looks), the crate and the landing rewards (`missions.js`), what a delivery pays and how hard each strip is to land on (`pay.js`), island names and types, strip surfaces, weather profiles and forecast chances, the island scenery's rules (`scenery.js`: every env model, the ground sets per island type, where plants, rocks, villages, boats and landmarks go, the airfield layout, and each graphics tier's distances), and the control profiles (Arcade, Pilot, Simulation: coordinated rudder, turn coordinator, de-crab, auto-trim, P-factor, wing drop, stall break, engine model, systems). |
| | `data/validate.js` (425) | Checks all of the above (ranges, ids, chance tables, cross-references); the tests run it. |
| Title screen | `ui/title.js` | Free flying's menu as a title screen ("The title screen" below). |
| Loading | `ui/loading.js` | The cover before a flight ("Loading" below). |
| Assets | `assets.js` (90) | Reads `assets/manifest.json`, loads models and textures (glTF with Draco, meshopt and KTX2; WebP), drives the loading screen, never blocks the game. |
| World | `world/dmath.js` (258) | The deterministic maths (pure): `dsin`, `dcos`, `dtan`, `datan`, `datan2`, `dexp`, `dlog`, `dpow`, `hypot`; integer hashes (`mix32`, `hash2`, `hash3`, `hashStr`, `hashNum`); the generators (`rng`, the game's mulberry32, and `sfc32`) and the named streams (`stream`); value and gradient noise, `fbm`, domain `warp`; 3D gradient noise on the sphere (`gnoise3`, `fbm3`, `ridged3`); the home archipelago's noise (`legacyNoise`, `legacyFbm`). |
| | `world/planet.js` (134) | World identity (`WORLD_ID`, `worldStream`), cube-sphere tile IDs (`encodeTile`, `decodeTile`, `tileKey`, `neighbours`, `parentTile`, `childTiles`), tiles to the sphere and back, flat local frames (`localFrame`, `homeFrame`). Pure. |
| | `world/geo.js` (412) | The planet's macro-geography (step 5a-2): plates, continents, mountain ranges, island arcs, trenches, ridges, rifts, old sutures, hotspot chains, the home archipelago's bank. `elevationAt(p)`, `sample(x, y, z)` (height, crust, plate, boundary), `zoneOf(h)`, `geoGrid()` (the coarse grid's heights, sea, outlets, distance to the coast). Pure. |
| | `world/grid.js` (89) | A whole level of cube-sphere tiles as one grid: 8 neighbours per cell across the cube's edges, cell centres, `sample`/`weights` (bilinear, continuous over the edges); `queue`, a binary heap with insertion-order ties. Pure. |
| | `world/climate.js` (152) | Annual climate on the coarse grid: zonal temperature, wind and rain, moisture carried on the wind with rain shadows, aridity, runoff (`climateGrid`, `climateAt`), and the map's biome class (`biomeOf`, from `world/biome.js`'s families). Pure. |
| | `world/drainage.js` (267) | Basins, rivers and lakes: the whole planet on the coarse grid (`basins`), then a macro-region at a time on the fine grid (`macroDrainage`, cached by tile and generator version), agreeing across region borders. Pure, typed arrays, Worker-ready. |
| | `world/geoworker.js` (58) | Runs geo, climate and drainage jobs in a module Web Worker (map heights, basins, climate, a macro-region), answering with transferred typed arrays; `project` (the map's projections). |
| | `world/height.js` (93) | The streamed terrain's height (step 5a-3; "Streamed terrain" below): `heightAt(p)` (the planet's geography from `geo.js` with a few octaves of detail, held under the sea's floor round the home archipelago), the height lattice (`latticeHeight`, cached) and `surfaceAt(p)`, the surface the tiles draw, as two triangles a lattice cell: what `groundAt` gives the wheels away from the islands. Deterministic maths only. |
| | `world/tilegen.js` (171) | Makes one terrain tile (`buildTile(tile, cells)`): its vertices as directions from its centre and heights on the lattice, slopes, the ground's colour and its eight detail layers' weights from the biome (`world/biome.js`), the skirt round its edges, and its plants and rocks on the finer tiles, by the biome's weights (one spot per lattice cell, kept or not by a hash, so a coarser tile's set is a subset of its children's). Pure: runs in a worker or on the main thread, the same to the bit. |
| | `world/biome.js` (116) | The biomes (below, "Biomes"): `biomeAt` gives a point's four families' weights, temperature and aridity, forest cover, tundra, rock, snow and beach, the colour seen from the air and the detail layers; `slowClimate` the part that changes over tens of km, which a tile samples on a 9 × 9 grid. Pure, dmath only. |
| | `world/tileworker.js` (15) | The module worker that runs `buildTile` for `stream.js` (its arrays transferred, not copied). |
| | `world/load.js` | Whether a flight still stands on the ground, so that another island's maps wait until it is up (`ui/loading.js` says). |
| | `world/stream.js` (631) | The streamed terrain itself: which tiles (a quadtree of cube-sphere tiles round the camera and ahead of the aircraft, culled by the horizon and the view), made where (workers, nearest and most needed first; unwanted work dropped) and kept how long (a cache by tier, least recently drawn first out); drawn how (every tile in one `BatchedMesh`, a slot each, its per-tile numbers in a small float texture; the material projects into the frame and turns the slopes, in TSL), the ground's detail textures (eight tileable sets packed in two textures, weighted per vertex by the biome), the plants and rocks (`world/biomeflora.js` once their models are in, simple coloured shapes until then), the debug overlay (`?tiles`), and the numbers for `?stats`. `?nostream` turns it off, `?noworkers` makes tiles on the main thread. |
| | `world/cover.js` (174) | The ground cover's placement, pure (dmath, no three.js): which clumps of grass, wildflowers and ferns stand in a lattice cell (`cellCover`), by the ground's rules (below, "Ground cover"). |
| | `world/groundcover.js` (248) | The ground cover drawn: the lattice cells round the camera (a few made a frame, nearest first), every clump of blades in one instanced draw (a shared clump of ten tapered blades, three with flower or seed heads), the kinds that name a Blender model in a draw each; wind sway and the fade with distance in the vertex shader. `__sky.world.cover`. |
| | `world/biomeflora.js` (177) | The streamed tiles' plants and rocks from `assets/env/` (step 5a-4): the biome kinds' models in `BatchedMesh` pools per material, full model near and decimated further (the tier's `lod0` and `mesh` distances in `data/biomes.js`), and impostors beyond, sharing `world/flora.js`'s impostor material and gains. Refilled when the set of tiles within reach changes. |
| | `world/sites.js` (290), `data/settlements.js` (107) | The generated world's settlements (step 5a-5; below): one at most per level-9 cell (about 8 km), placed by suitability, ranked into tiers, its strip fitted to the ground, its houses picked; plain records, worked out the same in the workers and on the main thread, and the levelled ground under each strip (`padAt`) that `world/height.js` builds into the heights. |
| | `world/fields.js` (382) | The settlements as places the game knows: like islands to the hub, map, deliveries and discovery (`placeFor`, in the home frame), and in the frame the game is in now (`live`) for the flight; the strips, airfield buildings and houses near the aircraft built and dropped (`fieldsFrame`), the settlements round it asked of a worker, the gateway the ferry flies to; their houses and airfield buildings merged, their shaders built ahead (`warmFrame`). |
| | `world/origin.js` (56) | The floating origin: the flat frame the game runs in (`frame`, `setFrame`, `atHome`), `frameFor` (when to move it), mapping points and turns between frames, `toHome`/`fromHome` (for the map, tracks and discoveries, which stay in the home frame) and `globalOf` (a place as tile, offset, latitude and longitude). |
| | `world/ids.js` (42) | Stable place IDs: `islandId`, `stripId`, `isletId`, `parseHome`, `reachOf`, and the old island numbers (`legacyStrip`) for the save migration. Pure, no imports. |
| | `world/islands.js` (162) | The home archipelago: `island(k)`, island types, the easy islands, each island's and strip's ID and tile, `byId`/`islandOf`, runway geometry helpers, the height function `landH`. Pure. |
| | `world/jobs.js` (71) | Speeds for a mass (`stallV`, `rotateKt`, `approachKt`), take-off estimates (with the flight model's thrust and drag from `flight/aero.js`), the crates the aircraft lifts (`liftCrates`), the range estimate, surfaces, `groundAt`, the list of built islands `land`. |
| | `world/terrain.js` (46) | The procedural ground material (the fallback): colour by height, slope and moisture, detail texture. |
| | `world/scanground.js`, `world/landshade.js` | The test area's ground, strip and bark made with the surface library; the horizons and canopy per point of a height grid (pure numbers, for the VR build too). |
| | `world/relief.js`, `world/reliefworker.js`, `world/realground.js`, `world/realstrip.js`, `world/blades.js` | *High* and *Ultra*: the hills' drawn shape (on steep faces moved back towards what is hit, the smooth ground: `HELD` in `data/surfaces.js`), their ground, the used tarmac, the blades of grass. |
| | `world/ground.js` (199) | The splatted ground: `splatWeights` (six slots: sand, wet sand, grass, forest floor, rock, dirt, by height, slope, moisture and the strip) baked into each terrain vertex; the Blender ground sets (`assets/env/textures`) packed into two texture arrays (colour with AO and roughness, normals); `groundMaterial(type)` (TSL: island-local UVs, height-blended weights, the macro variation map, a noise grain a few metres across that keeps the near ground from going smooth; on High the sets sampled a little sharper close up, a second 7.3× scale mixed half-way in far off, crisper seams and normal maps); the strips' asphalt, concrete and gravel (`stripMaps`). Which file each map comes from is settled by `groundTexId`: on Balanced the half-size `_512` ones the manifest lists (and no normal maps), so a phone neither downloads nor shrinks the 1024² files (`groundFiles()` for the tests). |
| | `world/scenery.js` (221) | The island scenery's conductor: when an island's terrain is built (`sceneryAdd`, from `vegetation.js`) it waits until the camera comes within the tier's plant distance of its shore (looked at every 200 m moved), then queues the island and places its scenery between frames, asks for the models it needs (lazy manifest entries), swaps the ground material when the textures are in, starts the plants when every plant model and impostor is in, rebuilds the airfields when their models are in (`onAirfieldModels`), bobs the boats, and drops it all with the island. `sceneryReady(ms, all)` (all: place every island now), `sceneryState()` and `plantMatch()` (each plant as model and impostor side by side, mean colour and cover) for the tests. |
| | `world/homekey.js` | Home Key's own dressing (`data/homekey.js`): what the scenery places there besides, and its small moving things (drawn only) |
| | `world/homeplan.js` | Where Home Key's own things stand, pure: what the scattered plants keep out of, and what is planted by hand (the rules are in the module) |
| | `world/scatter.js` (229) | Placement, pure (no three.js): the island's height grid with a distance-to-shore field (`makeGrid`), plants and rocks by the rules in `data/scenery.js` (a jittered grid per rule, clumped by noise, off the strips, out of every approach's 2° obstacle slope, clear of buildings), villages along gentle coast with a jetty, boats, canoes and a lighthouse, and landmarks by island type. Seeded from the island's own hash, so the same every visit. |
| | `world/envkit.js` (140) | Takes a Blender model apart once into a kit: geometry per level of detail and material (merged, plain floats, RGBA colours), moving parts (the windsock's sock) in their own frame, named anchors; the plants share their materials across files. Foliage cut-outs get `keepCover`: an opacity node that scales the alpha up by a quarter per mip level down, so leaves and fronds do not erode to nothing far away (the renderer copies node properties from plain materials onto the node materials it makes). |
| | `world/flora.js` (298) | Every plant of every built island in one set of `BatchedMesh`es: per material, a near band (full model, casting shadows on High) and a middle band (decimated model; the palms keep their full model, out to the tier's `whole` distance, since their decimated fronds break up into bare trunks), refilled from a 64 m cell grid whenever the camera moves 8 m; beyond, one instanced quad per plant showing its impostor (front or side picture by the view angle, in a texture array, each picture's plain albedo scaled by its gain in `data/scenery.js` so it matches the lit model; on High lit by the impostors' own normal pictures, so a far crown is rounded and sunlit on one side, on Balanced by one normal leaning up, with its own gains), thinned with distance like the old forests. Nine draws for all the plants in view, plus one. The foliage's alpha test keeps its coverage far off (`keepCover` in `envkit.js`), and a palm's far picture keeps its trunk a texel wide at every mip (`cutoutMips`' `stems`, `render/pixelwork.js`). A tree in flower (`BLOOM` in `data/scenery.js`) has blossom on part of its leaves only, in clumps (`blossomAt`, `envkit.js`; the far picture likewise). Its impostor texture array, quad and material are shared with `world/biomeflora.js` (`impostorArray`, `impostorGeometry`, `impostorMaterial`). `impostorProbe` draws one impostor alone for `plantMatch` (`world/scenery.js`), which the tests use to hold each impostor to its model's colour and size. Each far picture has a second, flat quad at the crown (the picture from above, two plants to a layer of the same texture arrays), which comes in as the view down steepens (`FLAT`, `UPRIGHT`, `WIDEN`). The wood of the trees and palms sways by one field in the grass's wind (`render/leaves.js`: `sways`, `thins`, `frondSway` for the palms' fronds); what casts the shadow stands still and a moved leaf takes its shade from where it rests. A far picture's shader hands on few values (an island's woods are close to WebGPU's 16): pack what is new. |
| | `world/props.js` (337) | Everything else from `assets/env/` (airfield buildings, PAPI housings, edge-light fittings, houses, boats, rocks, landmarks): one `BatchedMesh` per material of each model for all its copies, full model near, decimated further, nothing beyond the tier's far distance; each batch culled by a sphere round its live copies, and casting shadows only with a copy within 220 m. On Balanced (`props.atlas`) the baked maps of every opaque prop material go into one texture-array atlas (colour and metalness, normal, roughness and occlusion), so all those props share a few batches (one per side and shadow setting) instead of one per material; moving copies (boats, the sock) updated each frame within `props.animate`; lamp materials brighten at dusk. `mergedProps` merges copies that never move into one mesh per material (the settlements' houses and airfield buildings). |
| | `world/vegetation.js` (152) | Builds an island's mesh (with its splat weights) and the procedural palms, bushes and forests (instanced; hidden once the Blender plants are in), then hands the island to `world/scenery.js`; each frame thins far forests, drops palm trunks past 2.5 km and an airfield's detail group past 7 km (High) or 5 km (Balanced). |
| | `world/airfield.js` (334) | Runways, markings, lights, buildings, windsocks, the parked sister plane (the Blender hangar, terminal, tower, fuel tank, windsock, PAPI housings and edge-light fittings as props once loaded, the procedural ones until then; the strips are built again when the models arrive); the strip and its lights in one group, everything else in a `detail` group that is merged (`render/batch.js`) and dropped far away; PAPI and threshold bulbs instanced; one runway-number material for every strip. The unpaved strips (every generated one, and the home islands' grass) share a material a surface whose picture is evened out to white, coloured per vertex from `STRIP_LOOK` (`data/scenery.js`) and, on generated land, the ground's colour round the strip (`fields.js` `groundColour`, from the biome); the grass's mowing stripes are the vertices' colours, blended across each stripe. `refreshLand` builds the islands near you and drops the rest. |
| | `world/beacons.js` (82) | Which end to land on and take off from, the two beams (slim camera-facing shafts, gone within 600 m of the eye and whole beyond 1.7 km: `placeBeams`) and the lead-in lights to the next strip. |
| | `world/weather.js` | Cumulus clouds (where they are; drawn as baked puffs where the volumetric clouds don't run: lit by each puff's baked normal, thin edges letting the sun through, flat bases; frustum-culled, with bounds padded by the largest puff), towering cumulus over showers, the stratus sheet (`deck`), where the clouds sit (a seeded stream per weather), their drift with the wind aloft and the white-out inside one (`inCloud`, `cloudFrame`), the per-flight forecast, showers (cells, shafts, rain). |
| | `world/daytime.js` | The clock, sun and moon, the sky asked of `render/sky.js` for the sun's height, the camera's height and the weather, the sunlight's colour and strength through the air (the atmosphere's transmittance), the sky light, the clouds' light, night lighting, rain and air movement at a point (`airAt`). |
| The authored islands | `data/epic.js`, `world/epic.js` | Each authored island as plain data, and the small deterministic functions that turn it into heights, fresh water, solid rock (arches, roofs) and forest density; its places in the shape the rest of the game uses for an island. Pure. See "The Sleeping Isles". |
| | `world/epicgen.js`, `world/epicworker.js` | Making an authored island's pieces, pure: ground tiles, the relief and light maps, the plants of a chunk, the skin of a solid; `epicworker.js` runs them in Web Workers. |
| | `world/land.js`, `world/epicground.js` | What an authored island's ground is made of (rock, scree, earth, dry or wet turf, which stone), and the ground's material drawn from it. |
| | `world/epicland.js` | Drawing one: which tiles, the ground's material (three-sided rock, moss, canopy, shores), the haze over something tall (`tallHaze`), the forest's chunks, the light under the trees; `epicFrame` once a frame, `epicReady` for the tests. |
| | `world/wildlife.js`, `world/epicfinds.js` | The animals (instanced, moved in the vertex shader; the hook for large creatures), and what the hidden things look like (props, the camp, the glowing plants). |
| | `data/sights.js`, `world/sights.js`, `world/sightland.js`, `life/shore.js` | The places to come upon (abandoned houses, a jetty, a camp, a lookout, a wreck) and the shores' small life. The data says what stands where on which island; `sights.js` works out each piece's height and turn, what is solid, what can be stood on and which plants make way (no three.js, ported to C#); `sightland.js` joins a place's pieces into one mesh per level of detail (fine within 40 m), hung on the island's own group, and draws the animals `shore.js` moves near the viewer. Models and their solids: `assets/sights/sights.glb` and `data/sightshapes.js`, made by `art/scripts/sights/`. |
| | `finds.js` | The rules of the hidden things: found by flying through, passing near or landing; what they pay; the atlas's hints. Pure. |
| | `challenges.js`, `run.js`, `board.js` | The challenges: their rules (pure), flying one, and the scoreboard on this device ("Challenges" below). `ui/challenges.js`, `ui/medals.js` and `render/course.js` show them; their courses are in `data/challenges.js`. |
| The great animals | `data/creatures.js`, `life/herds.js`, `life/lizards.js`, `life/creatures.js`, `life/nearby.js`, `life/voices.js` | The herds of an authored island: how they behave (no drawing, runs in Node), how they are drawn, and what they and the forest sound like. See "The great animals". |
| Winterhark's penguins | `data/icelife.js`, `life/colony.js`, `life/iceview.js` | The colony: how it behaves (no drawing, runs in Node), and the view that draws it with `life/creatures.js`, lays the snow and the floe and throws the splashes. |
| A reef's animals | `data/reeflife.js`, `life/reef.js`, `life/reefshapes.js`, `life/reefview.js`, `life/near.js` | Mantas, rays, turtles, sharks, shoals, seabirds and a whale shark on an island listed in `REEFS` (Stillwater). `reef.js` is the behaviour with no drawing (fixed 1/30 s steps, its own streams of chance, the ground kept on a 6 m grid, the groups made one a frame); `reefshapes.js` makes the models in code; `reefview.js` draws one instanced draw a kind, shadows for the big ones and the stirred sand, and is hung on the island by `world/wildlife.js`. Not solid. `near.js` answers which animals are near (every kind of animal registers there). |
| The flying fish | `data/flyfish.js`, `life/flyfish.js`, `life/flyfishview.js` | Bouts of flying fish beside an aircraft skimming deep water: the behaviour with no drawing, one instanced draw, splashes; started from `main.js` after the open sea. |
| The dolphins and the whales | `life/seahomes.js`, `life/pods.js`, `life/opensea.js`, `life/wetskin.js`, `life/seaspray.js`, `life/seavoices.js` | The open sea's animals: where they live, how they behave (no drawing, runs in Node), how they are drawn in and under the water, their spray and their sounds. |
| What is solid | `data/solids.js`, `flight/hit.js`, `solids.js` | The trees and the great animals as the aircraft meets them. The data: the rules, each aircraft, plant and animal as capsules (the plants' and animals' measured by the headset game's `tools/make-solids.py`). `hit.js`, pure, follows each fixed step in pieces of 15 cm (the core's `Hitter.cs`: keep them alike). `solids.js` lists what is near once a frame, from what is drawn: `floraNear`, `biomeFloraNear`, `creaturesNear`. Stepped and felt in `tick.js`. |
| | `render/inland.js` | Fresh water: lakes, rivers, falls, spray and mist, and their sound. See "Inland water". |
| Rendering | `render/graphics.js` (89) | The renderer (`await renderer.init()` at import), scene, camera, colour helpers, light units. |
| | `render/sky.js` (107) | Sky dome (the atmosphere's table, the sun's disc, cirrus, moon, stars and the Milky Way), the shared sky and haze functions (`skyColor`, `hazeColor`, with `uFogTint` for the inside of a cloud), the sky's table baked in steps over frames (`bakeSky`, `skyFrame`) and what it gives the lights (`SKYLIGHT`), the shadow box snapped to texels (`placeSunShadow`) and the cascades on High (`setCascades`, `cascadeFrame`), `translucency` for foliage materials, the material output stage (haze and cloud shadows in display colours, then back to linear light for the post chain; the whole tone mapping only when drawing straight to the screen), the sun and fill light. |
| | `render/cloudfield.js` | The clouds' cover map (`cloudMap`, `CF`, `cfU`) drawn from the cumulus, `fieldAt` (the map on the CPU), the clouds' light (`CL`) and the 3D noise for the volumetric clouds (`cloudNoise`). A leaf: three.js and `graphics.js` only. |
| | `render/vclouds.js` | The volumetric clouds (Medium and up): the half-resolution raymarch, the clouds' distance, the temporal pass and the depth-aware upsampling (`vclouds(depth, camera)`, `.over(colour)`), for `render/post.js`. |
| | `render/solidclouds.js` | The solid clouds (Low): one box a cloud round one of four shapes made beforehand (`assets/env/clouds.bin`, `art/scripts/clouds/make_clouds.py`), walked through pixel by pixel. |
| | `render/bark.js` | The trees' trunks on High and Ultra (the section "Bark"). |
| | `render/wear.js`, `render/crowns.js`, `render/ripples.js`, `render/motion.js` | The wear on what is built and flown; forests from above; the sea's small waves; where each point was a frame ago (the sections of those names). |
| | `render/atmosphere.js` | The physically based atmosphere, on the CPU: Rayleigh, Mie and ozone over a planet of the real size; the transmittance table and the sky's light in any direction (`skyRadiance`), for `render/sky.js` to turn into the sky view table. Its numbers are `ATMOSPHERE` in `data/weather.js`. |
| | `render/tone.js` | The tone curve (Khronos PBR Neutral) with its exact inverse, and the exposure (`toneMappingExposure` × `EXPOSURE.base`). |
| | `render/fade.js` | One version of a plant dissolving into the next ("From near to far" below). |
| | `render/cutout.js` | Cut-out pictures (leaves, far trees) that cover as much at every distance: alpha scales measured for each level (`keepCover`), and the far pictures' own levels (`cutoutMips`). |
| | `render/leaves.js` | A tree's leaves going one card at a time with distance, the rest wider: the order, the shader, how much of the index each distance draws. |
| | `render/culled.js` | Of a batch of plants, only those each camera sees, by 64 m patches. |
| | `render/uniforms.js`, `render/precise.js`, `render/still.js`, `render/engine.js` | Less work for each object drawn: shared values sent once a pass; exact places in two parts, sent only when a thing moves; what stands still straight to its draw; other changes to three.js r188. `docs/SPEED_AND_QUALITY.md`. |
| | `world/coverworker.js`, `world/splat.js` | The ground cover's cells made in a Web Worker; which kind of ground lies where, apart from the drawing so that the worker can use it. |
| | `render/lakemirror.js`, `render/surfaces.js`, `render/landlight.js`, `render/hillsun.js`, `render/cloudreflect.js`, `render/grade.js` | The scanned surface library for any shader; the land's shade for what stands on it; the camera's grade as a table ("Scanned surfaces", "Light on the land", "Colour" below). |
| | `render/post.js` | The post chain (`RenderPipeline`): scene pass in half floats, GTAO, TRAA, sun glare, bloom, tone curve, colour grade, vignette, sRGB, SMAA or FXAA. Each effect has a tier (`FX`) and a setting (`save.fx`); `drawFrame(scene, camera)` draws every frame, falling back to drawing direct if the chain fails. |
| | `data/sea.js` | The sea's numbers (`SEA`: the wind sea's growth with wind and fetch, the swell by weather, the wave sets, shoaling, the lee, surf, foam) and the floats' (`FLOATS`). Validated in `data/validate.js`. |
| | `world/waves.js` | The wave model, pure and deterministic (`dmath.js`): `setSea` (wind and weather to twelve trochoidal waves), `waveAt` (height, slope, the water's velocity at a point), `localSea` (shoaling and lee at a point), `surfAt` (the breakers), `reframeSea` (the phases carried through a move of the floating origin). "The sea" below. |
| | `world/seastate.js` | The live sea (`SEAS`), kept to the wind and weather by `syncSea` (from `tick.js` before the physics steps, and `main.js`), and `nearSea`, the cached local factors the flight model reads. |
| | `render/lagoon.js` | The lagoons and reefs round warm coasts, a map round the camera (the section "The sea"). |
| | `render/sea.js` | The sea drawn from the wave model (`seaFrame` sends it to the shader; the moved polar grid on High, the flat grid on Balanced, `setSeaDetail`; whitecaps, streaks, the wake, rings and rain rings, `seaTrail`/`seaRing`/`seaFxFrame`), over the ripple map (ripples in five layers from a swell kilometres across to fine ripples, each layer's strength wandering with its own slow noise so no repeat lines up into a grid from the air; glint; turquoise shallows by depth, see-through over the sand and all but opaque in deep water; the waterline's foam line, wider with distance so an island keeps its rim of surf from 1,500 ft; surf), the shore map (an orthographic height render around the camera: the islands, and the streamed tiles through `SHORE.extra`, world/stream.js `drawStreamShore`, so the generated coasts have shallows and surf too), and the sea and its floor as grids finer near the camera, scaled to the view's reach (`seaReach`). |
| | `render/curve.js` (26) | The planet's curve, drawn: every node material's vertices drop d²/2R in view space, beyond 1.5 km from the camera (`curveOn`/`curveOff` round the main view; `material.userData.flat` opts out). |
| | `render/puffs.js` (124) | A crash's fire, smoke, dust, thrown earth and water: one instanced draw, sorted from back to front, and the thick of it once more into the depth, so that the clouds stay behind. |
| | `plane/wreck.js` (344) | The crash: the aircraft drawn is cut into pieces (any model, by place and by the names of its moving parts), made ready while it stands at the start; the pieces' motion, the mark on the ground, what burns and smokes. Its numbers are in `data/crash.js`. |
| | `data/graphics.js` | The four graphics tiers: what each draws (`DRAW`), which entry of the other tables it starts from (`BASE`: `balanced` for Low, `high` for the rest) and what it changes in them (`OVER`); the frame rates to choose from; the adaptive resolution's and Auto's numbers. |
| | `render/tier.js` | The tier in use, and the only reader of `save.gfx`: `tier(part)` (a part, *shadows*, *trees* or *grass*, can have its own: `save.fx`), `draw(part)`, `tierOf(table, name, part)`. |
| | `render/quality.js` | `applyGfx` sets the renderer up for the tier; `adaptQuality` moves the resolution to hold the player's frame rate, by the GPU's time where the browser gives it; Auto's test (`autoFrame`, `pickTier`) behind the menu. |
| | `render/gputime.js` | The GPU's time for a frame (`GPU`): each pass timed by itself (three.js's timestamp pool) and the time some pass was being drawn added up, so waiting for a slow processor does not count; one frame in four, the middle of the last nine. |
| | `render/cameras.js` (289) | Every view: chase, cockpit, wing, tail, nose, orbit, landing (a long lens beside the destination strip within 4 km); free-look by drag or the gamepad's right stick, springing back; sway under g, shake in turbulence, the stall buffet and rough strips, the touchdown jolt (scaled by *Camera motion*); the menu circle; the replay director (`directorStart/Frame/Next`), which plans seeded cuts between angles and ends on the long lens. |
| | `render/batch.js` (146) | Static batching: `bake(root)` merges every visible, non-moving mesh under root per material and shadow setting and hides the originals; `bakeSkinned(root)` merges every mesh, moving or not, per material into one `SkinnedMesh` whose bones are the parts that move (each vertex bound to its nearest moving ancestor, so the GPU moves the controls, propeller and gear), taking the originals off every layer so their children still draw; `unbake`, `cloneBaked`. `bakeSkinned` draws the plane (about 8 objects instead of 25), `bake` the replay ghost and each airfield's detail. |
| Aircraft | `plane/model.js` (218) | The procedural aircraft under `proc` (the fallback): lofted fuselage, aerofoil wings, control surfaces, gear, props, cockpit. |
| | `plane/rig.js` | An authored aircraft model (`assets/aircraft/*.glb`) by its node names (`assets/aircraft/README.md`): control surfaces, propellers with blade sets and blur discs, gear legs and wheels, light anchors with glows, the cockpit panel showing the instruments, glass, upgrade parts (`dressRig`), the pose of the moving parts (`poseRig`). |
| | `plane/frame.js`, `plane/boat.js`, `plane/jet.js`, `plane/likeness.js` | What differs on an aircraft of another shape (the eye, cameras, hangar views, tyre height, panel); the flying boat, the jet and (one table entry each, `likeness.js` `SHAPES`) the others made in code, shown until their models have loaded. |
| | `render/waterline.js` | Where a floating hull meets the water: the foam line and darker patch drawn by the sea's and the lakes' own materials (`hullWater`, no extra draw), the wet edge in the hull's (`wetHull`), set each frame by `lineFrame`. The hull's outline is a baked distance picture (`art/scripts/tide_waterline.py`); the numbers are `WATERLINE` in `data/hull.js`. |
| | `plane/touch.js`, `render/dust.js`, `render/spray.js` (the water off skiing tyres and what the floats throw: drops, the plume's clumps, mist, one instanced draw), `render/wakestrip.js` (the foam behind a pair of floats, its own ribbon on the waves), `render/splash.js` (the body of a splash, from `assets/splash/`), `render/slalom.js` (the wake left on the water), `render/glass.js` (drops on the windscreen from the seat), `data/touch.js` | What the wheels and the floats throw up: `touchFrame` reads each wheel's contact once a frame (a burst as it meets the ground, a trail as it rolls; `groundKind` says of what) and the floats' meeting the water; `dust` throws soft puffs, all one instanced draw whose shader works out their whole way, faded by height over the ground, at the rim and before the eye. Drawn only. |
| | `plane/spray.js` | The sheets of water a planing hull throws off its chines: two ribbons of ballistic points in one mesh (`hullSpray`). |
| | `plane/aircraft.js` | Which model the plane draws (`useModel`): the authored one once loaded, else the procedural one; `poseAircraft`, the cockpit, the replay's ghost (full model near, far model beyond 140 m) and the parked sister ship (far model). |
| | `plane/upgrades.js` (90) | What each upgrade level looks like on the plane (`dressPlane`: unbake, dress the authored model or the procedural one, merge it again with `bakeSkinned`). |
| Interface | `ui/input.js` (155), `ui/hud.js` (124), `ui/map.js` (58), `ui/panel.js` (77), `ui/hangar.js` (216), `ui/stats.js` (26) | Touch stick, throttle and rudder, keyboard, the gamepad and tilt mixed into the controls with the control profile's help (the surfaces follow in the physics steps: `controlStep`); the flaps and air brakes that work themselves, and the wheel brakes (the player's hold: Space, the Brake button, the gamepad's A; a parking brake once stopped), in the same steps (`ui/auto.js`; the flight tests that set them by hand turn it off, `__sky.auto.on`); the HUD (`ui/hud.js`): speed, the target's arrow and distance and height with the fuel as a line under them, a second row opened by a tap (`body.hudmore`, open by default only on a big screen), a warning chip only while one applies, the destination with the load aboard under the numbers, and the approach cue that `tick.js` sets on final (`setCue`) and the HUD clears on touchdown; `body.near` shows the approach map on a phone near the destination, `body.learn` labels the touch controls until the second island; the approach map; the cockpit instrument panel (canvas); the hangar scene behind the ground operations hub, and its camera; the frame-stats readout. |
| | `ui/geomap.js` (402) | The developer's world map (`?geo`, `__sky.geoMap`), loaded only when asked for: the planet, the region round home or a river system, in relief, temperature, rain or biome families, with rivers, lakes and the home chain, drawn on a 2D canvas from a pool of `world/geoworker.js` workers. |
| | `ui/settings.js` (137), `ui/layout.js` (97), `ui/curves.js` (22), `ui/gamepad.js` (44), `ui/tilt.js` (41), `ui/haptics.js` (21) | The settings screen (tabs Flying, with developer mode, Controls, Touch, Gamepad, Graphics); the touch-layout editor (per orientation and stick side); the input curve (dead zone, expo, sensitivity; pure); the Gamepad API with the standard mapping and edge-detected buttons (`ui/padnav.js`: the d-pad, A and B in the menus, the pause and crash cards and on the map); tilt steering (DeviceOrientation, iOS permission, calibration); vibration with rate limits. |
| | `audio.js` (48) | Engine, stall horn, rain and wind from oscillators and noise: no sound files. |

The modules import each other freely, including in cycles (`game.js` ↔ `tick.js`, `main.js` ↔ `game.js`,
`flight/physics.js` ↔ `hull.js` and `jet.js`). `flight/` imports neither `game.js` nor anything in `render/`, so it loads
and steps without a page or a graphics card: what it has to tell the game, a crash or a message, goes through
`heard` in `flight/physics.js`, which `tick.js` fills with `game.js`'s `crash` and `flash`. They are called on the spot, inside
the step, and a crash ends the step. (`world/scanground.js` imports `game.js` for nothing but the order the modules
are evaluated in, which is the one there was when the flight model brought the game with it: kept as it was, no
dependence on it found.) That works because nothing in a cycle is used while the modules are still being evaluated, only later
from functions. Module-level `let`s that other modules read are exported and changed only through a setter in their
own module (`setSave`, `setState`, `setClock`, …), because an importer can't assign to an import.

## States

`game.js` holds `state`:

```
            loading screen (pLoad; state is "menu" underneath)
                 │ assets ready (or late)
                 ▼
  ┌──────────► menu ──Fly/Continue──► fly ◄──────Resume──── paused
  │             ▲                     │ │ │ ──P / tab hidden──►  │
  │             └────Main menu────────┼─┼─┼──────────────────────┘
  │                                   │ │ └─crash()──► crashed ──Try again──► fly
  │                                   │ │                 └──Watch the replay──► replay ──► crashed
  │                                   │ └─stopped after a landing: arrive()──► hangar ──Take off──► fly (on the runway)
  │                                   │                                         │ └──Back to the aircraft──► fly (parked)
  │                                   │                                         └──replay──► replay ──► hangar
  │                                   └──paused while parked on a strip: Ground operations──► hangar
  └── (page load)
```

- **menu**: the title card over the home strip, the camera circling the plane. Nothing is simulated.
- **fly**: `gameTick` runs every frame; the HUD is up.
- **paused**: nothing runs; the pause card has the settings, Ground operations (only while parked on a strip), Back to last airstrip, Main menu, and Reset progress.
- **crashed**: the plane is hidden and `plane/wreck.js` has its pieces: how many, and whether they burn, by how hard it hit. `CRASH` says where to look for the camera (`crashCamera` in `render/cameras.js`); the
  card comes after `TIMES.card` seconds. The next leg clears it (`endCrash`).
- **hangar**: the ground operations hub (`ui/hub.js`) over a scene of its own (`ui/hangar.js`) with the plane under
  work lights; `main.js` hands the whole frame to `hangarFrame`. Stopping counts as an arrival (pay, then the hub)
  only after a touchdown (`meas.kind === "landing"`); stopping again while taxiing does not, so the hub opens from
  the pause menu then.
- **replay**: the recorder plays back on a ghost plane; it returns to the state it came from.

The panels (`pLoad`, `pMenu`, `pHangar`, `pCrash`, `pPause`) are switched by `show(id)`, which also hides the HUD
whenever a panel is up.

## A frame

`renderer.setAnimationLoop(frame)` calls `frame(now)` once per display frame:

1. `dt` = time since the last frame, capped at 50 ms (a stall doesn't become a teleport).
2. **fly**: `gameTick(dt)`:
   - read the controls (keys, touch stick, gamepad, tilt, each through the curve; then the profile's help: coordinated rudder, turn coordinator, de-crab, auto-trim) into where the pilot's hands put them;
   - **the flight in fixed steps**: `stepAcc += dt × 240`; run `floor(stepAcc)` steps of exactly 1/240 s, keeping the
     pose before each step; the remainder carries to the next frame. Each step (`flightStep`) moves the control
     surfaces towards the pilot's hands (`controlStep`), runs the profile's engine model (`ENGINES[profile.engine]`:
     spool and cylinder-head temperature) and its systems, sets and moves the flaps, brakes and spoilers, samples the wind, gusts and
     the weather's air, burns fuel, advances the flight clock `st.t`, then runs `physics`. Whatever changes how the
     plane flies is in the step, so a flight comes out the same at any frame rate (a test flies one at 30, 60 and
     144 fps and compares);
   - once a frame: the time of day, the missions (on the time the steps covered), the flap-limit and run-up hints,
     take-off and landing measurement, touchdown detection and the jolt, arrival.
   - then `recTick(dt)` records the replay, `adaptQuality(dt)` adjusts the resolution.
3. **hangar**: `hangarFrame(dt)` and nothing else.
4. The **drawn pose**: in flight (and paused) the plane is drawn between its last two physics steps,
   `lerp/slerp(previous, current, stepAcc)`, so it moves evenly even when one frame holds one step and the next two;
   a jump of more than 30 m in a step is a teleport and is drawn at once. The plane, both cameras and the shadow box
   follow the drawn pose; the HUD and instruments read the physics state.
5. The plane's moving parts from the state (`poseAircraft`: control surfaces, gear legs on their springs, wheels rolling
   with the ground speed, propellers and their blur, strobes, beacon, landing-light glow), and the windsocks.
6. The camera (`render/cameras.js`): the menu circle; in a replay the director; otherwise the view picked (chase:
   direction smoothed over ~0.3 s, height over ~0.15 s, kept above the ground; cameras fixed to the airframe;
   orbit; landing), turned by free-look, moved by g, turbulence and the touchdown jolt. `pollInput` reads the
   gamepad once a frame in every state before this, so Start pauses and resumes anywhere.
7. Scenery that follows the camera: sky dome, sea, shore map (redrawn after 1 km), the sun's shadow box (14 m ahead
   of the plane along the view), clouds drifting and wrapping at 7.2 km, the weather (and the clouds' cover map), the shadow cascades, the
   beams and lead-in lights, the PAPI, particles, forest thinning, and `sceneryFrame` (`world/scenery.js`): which plants
   are models and which impostors, the props' levels of detail (both only after the camera has moved 8 m), the boats
   bobbing, the windsock's sock.
8. HUD, then `drawFrame(scene, camera)` (`render/post.js`): the scene into a half-float target in linear light, then
   the post chain to the screen. The hangar draws its own scene the same way, with its own pipeline (SMAA: TRAA's
   jitter would undo the hangar's view offset).
9. `statsFrame` (the ?stats readout) and, when a test asks, a per-frame log (`__sky.PERF.log`).

## Free flying

`src/data/mode.js` holds the switch (`MODE.free`), `src/mode.js` reads it and exports `FREE`. The address (`?mode=full`,
`?mode=free`) or a test (`window.__skyMode`, set by `tests/mode.js` before the page's scripts) can ask for the other mode.
With `FREE` false nothing below runs. With it true:

- **The dinosaurs** are out of sight of their island's strip: `meet.js` adds a few that live in view of the start and
  gives the HUD's arrow the nearest other herd until it is reached (`MEET` in `src/data/mode.js`).
- **The save** is another record, `skyrunner-v2-free0` … `free2`, in the same format as a slot, plus `mode: "free"`.
  `free.js` makes it: `newFree` begins it from the slot's game (place, discoveries, flights, best runs), and `asFree` holds
  it to the mode on every load: no coins, upgrades, load or airstrips, every aircraft, the ordinary islands charted. The
  slot itself is only read. `progress.js` picks the store. An export holds both records; importing one writes both.
- **The chooser** (`ui/freefly.js`) fills every `.picker`: in the main menu a pick shows at once; on the card `#pFly`
  (after a landing, from the pause menu, after a crash) it waits for Fly. The place comes first and the aircraft under it,
  each behind one button that unfolds its list.
- **The list of places** (`ui/startlist.js`), in the chooser and beside the map: `starts()` gives the strips at Charted
  or better in groups; `listHtml` draws the big islands first with their signs, the plain ones folded under one line. A
  row names a strip's length or surface nowhere (the map's card does): only that it is short for the aircraft.
- **Off the chart:** `OFF_CHART` in `data/mode.js` names the far plain islands free flying leaves off its map, its list
  and the HUD's arrow (`offChart` in `mode.js`); where the aircraft stands or is guided to still shows.
- **An arrival** (`arriveFree` in `game.js`) logs the flight and the finds and opens `#pFly` in place of the hub. `spawnOn`
  builds the islands round any starting strip (`landNear`, as developer mode does). `tick.js` keeps the tank full: the fuel never runs out, and the HUD and the map leave it out.
- **The map** (`ui/atlas.js`) leaves out its services, deliveries and ownership, and gets two actions, *Guide me there*
  (`guideTo`) and *Start from here*; `#mapOver` starts from the other side of the ocean.
- **Texts** differ where they would name something that isn't there; in `index.html`, `.full-only` and `.free-only`.

## Loading

One bar, `window.__bar`, written in `index.html` with its styles, so it is on screen before the style sheet, the fonts and
any script. It moves by `transform` alone (a sheen, and a creep towards the next known point), which the compositor carries
on while the page's own thread is busy; it never goes back, and after 20 s without a step it offers *Try again* and *Lower
graphics* (after 20 s in all it says it is still working). Two users:

- **The loading screen** (`#pLoad`): modules as they arrive (`modulepreload`), the engine, the aircraft, the first look.
- **The cover before a flight** (`#veil`, `ui/loading.js`): pressing Fly, *Back to last airstrip*, *Fly* on the change-place
  card or a challenge puts it up in the next frame (`press()`), over everything, and only two frames later does the flight's
  work begin. It has the place's name, sign and a line, and opens when the island's ground and trees are there, the scenery
  and the animals near by are in and no shader is on its way; the aircraft stands meanwhile. A big island is waited for
  however one comes to it (`spawnOn`), other places when the player starts a flight (`arm()`). It always opens: after 8 s
  with nothing on the way (a file failed for good), at the latest after 20 to 45 s, or by *Fly anyway*.

Both wear one look (`.cover` in `index.html`): a full-screen picture that drifts closer, the place's name, a wide bar
with a small aircraft at the head of what is done, the step and the per cent, and a line of help changing every 4 s; all of what moves
is CSS, so it goes on while the page's thread is busy. The pictures are stills from the game, `assets/loading/<island>.webp`
(1920 wide, about 220 kB) and `first.webp` (1280 wide, about 55 kB, in the page's first load): scenes of `tests/shots.js`, made anew
with `node tests/covers.js <work folder> [island ...]`. They are fetched when the menu stands; until one is in, the cover
is plain blue.

While the cover stands the view is not seen, so even what has been drawn waits for a new shader from the driver's thread
(`PIPES.covered`, `render/engine.js`): asked for the other way it holds everything that goes to the card, the bar too.

## The title screen

Free flying's menu (`body.free #pMenu`) is a title screen in two steps over one full-screen picture (`ui/title.js`; its
elements are in `index.html`, their layout in `style.css`). Step 1 browses the places (Home Key, the big islands, and
where the aircraft stands if it is none of those) and `#bChoose` takes one (`ui/freefly.js` `choose`); step 2 browses the
aircraft, and `#bPlay` flies. The pictures are the cover's stills (`assets/loading/`), cross-faded; the first is
`first.webp`, which the loading screen has already fetched, and the neighbours are asked for ahead. While a picture covers
the view it is drawn only every eighth frame, unless scenery or shaders are on their way. Left alone for 30 s step 1 goes
round by itself. Keys, wheel and swipe are heard in `title.js`; a gamepad's through `padHooks` (`ui/padnav.js`). The words
for each place and aircraft are in `data/mode.js` (`PLACE_WORDS`, `FLY_WORDS`, `FLY_GOOD`). The old chooser (`.picker`)
is still filled but not shown in the menu; its Map button is what the screen's Map presses. The pause and crash cards' way
to another place or aircraft leads here. The full game's menu is as it was.

## Challenges

`data/challenges.js` holds the three courses as plain data, each place in its island's own frame. `challenges.js` has the
rules, pure, fed one sample per physics step (`resolve()` puts a course where its island is; `makeRun()` scores it).
`run.js` flies one: `progress.js` `practice(true)` swaps the live save for a copy and makes `persist()` a no-op, so nothing
reaches the slot however the challenge is left; from the pause menu it also snapshots the flight (`st`, weather, clock,
frame, track) and puts it back. `tick.js` calls `challengeStep` after each step and skips discovery, arrival and messages;
`game.js` sends a crash to the challenge's card. The cover before a flight ("Loading" below) holds the start until the island
and everything round it is drawn (`EL.want` in `world/epicland.js` makes the island ready from the list). `render/course.js` draws the line,
gates and floats (a draw or two each), `ui/challenges.js` the cards (`#pChal`) and the line in flight.

The scoreboard (`board.js`) is a record of its own, `skyrunner-v2-board` `{ version, name, told, entries }`, apart from the
save slots (`BOARD_VERSION`, `BOARD_MIGRATE`), behind `read()` and `add()`. `data/rivals.js` are the computer pilots' figures,
flown by `tests/pilots.js`. The records' come from `tests/record-pilots.js`.

**Records** (`data/records.js`, `records.js`, `recording.js`): `records.js` is pure and fed once per physics step in free
flying; distances are summed from the speed, so a change of frame moves nothing. `recording.js` builds the sample from the
aircraft, puts results on the board, cheers a new best and keeps the counting line (`#rec`). Nothing counts in a
challenge or in developer mode, and `newLeg` and a teleport reset it. The low flyer and upside down have a ceiling
that comes down with the distance, so that they end by skill (`ceiling()`). Export and import of a save carry the board; import adds to it.

## Save

`save.js` and `progress.js`. In `localStorage`:

| Key | Holds |
| --- | --- |
| `skyrunner-v2` | `{ version: 3, slot, invert, profile, hand, input, camera, gfx, renderer, stats, dev }`: the settings (shared by all slots) and the slot in use. `input` = `{ sens, expo, dead, padDead, tilt, tiltCal, tiltSens, haptics, layout }`, with `layout` keyed by `landscape-right`, `portrait-left` and so on; `camera` = `{ motion }` |
| `skyrunner-v2-slot0` … `slot2` | `{ version: 12, savedAt, coins, up, at, visited, places, leads, tracks, finds, dest, worldId, generatorVersion, settlements, job, trips, best, clock, plane, owned, bases, home, moves }`: `at` is the strip the plane stands on, `visited` the strips landed on, `job.to` the strip the cargo is for, all stable IDs (`world/ids.js`); `places` the discovery state of each place found, by island ID (1 sighted, 2 charted, 3 visited); `leads` the places heard of, `[{ id, from }]`; `tracks` the flight log (below); `dest` the strip picked on the map as the next destination, or null; `job` the load aboard, `{ to, from, crates, pay }` (the pay quoted from `from`); `trips` the deliveries made; `bases` the airstrips owned, by strip ID, each with its upgrades (`{ "home.strip.00": [], "gen.0.258.387.strip": ["hangar", "lights"] }`); `home` the home base (an owned strip); `moves` the last 20 repositions, `[{ from, to, km, cost, h, hr, ac }]` |
| `skyrunner-v2-free0` … `free2` | free flying's record beside each slot, in the same format ("Free flying" above), with its own `.bak` and `.bad` |
| `skyrunner-v2-slotN.bak` | the slot as it was before its last write, if it was good then |
| `skyrunner-v2-slotN.bad` | the raw text of a slot that couldn't be read |
| `skyrunner-islands-v1` | the version-1 save (one game, settings mixed in). Moved into slot 1 on the first start with slots, then left alone so an older copy of the game still finds it. |

In memory `save` is one object, the slot's game plus the settings, exactly as before slots; `persist()` splits it on
the way out. Reading a slot: parse, `migrate` (version 1 → 2 adds `version` and `savedAt`; 2 → 3 turns `assist` into
`profile`, off being Pilot and on Arcade, and `migratePrefs` does the same to the settings; 3 → 4 changes nothing in
a slot; 4 → 5 turns island numbers into IDs, below), `normalize` (fill in what is missing from `DEF`, keep unknown fields), `problems` (types and ranges). A slot
that fails is replaced by its backup (or a new game), its text is kept as `.bad`, and the menu says what happened. A
save written by a newer version is read but never written back. Export writes the slot's game as
`{ game: "skyrunner", kind: "save", version: 7, exported, save }`; import takes that or a bare version-1 save, checks
it the same way, and asks before replacing a slot that has a game in it (the replaced game stays as the backup).

Version 5 (step 5a-1): places by stable ID, not by number. `at: 4` became `at: "home.strip.04"`; `max` (the farthest
main island reached; every one up to it counted as reached) and `seen` (the easy islands landed on) became `visited`,
the strips landed on (`max: 5, seen: [101, 103]` → `home.strip.00` … `home.strip.05`, `home.strip.easy.01`,
`home.strip.easy.03`); `job.to` became the destination strip's ID; `worldId` and `generatorVersion` record the world.
`reach()` (the farthest main island, which decides the next new island and which missions are offered) is worked out
from `visited`. A `max` that wasn't a whole number stays, and `problems()` reports it. A save from a newer version is
read with its places taken as Home Key if this version can't read them. One limit: the version-4 game checks a save
before it notices it is newer, so it would take a version-5 slot for damaged (it keeps the text as `.bad` and starts
over); only an old offline copy of the game could meet one.

Version 6 (Release 2): discovery. `places`, `leads`, `tracks` and `dest` are new. An older save keeps everything and
gets discoveries that match where it has been (`discovery.js` `fromVisited`): every strip landed on visited, every
main island up to the farthest reached charted (the old game showed them all), the job's destination charted (it was
offered), the easy islands and islets up to there sighted, and the leads a landing at its strip gives; the next island
along the chain is always a lead (`settle`, run by `normalize` on every load). No tracks, no destination.
`normalize` drops a damaged track, a destination that isn't a strip and any place state out of range.

Version 7 (Release 3): contracts. `contracts` and `pilot` were new; the job aboard became a contract's leg.

Version 8: contracts gone (the user chose destination and cargo instead). The load aboard keeps its destination and
crates, from the strip the plane stands on, with the pay worked out again by `data/pay.js`; with nothing aboard, the
contract in hand's next leg decides: a load waiting elsewhere sends the plane there, a load waiting here is loaded,
anything else becomes the destination. `contracts` and `pilot` are dropped; `trips` stays. `normalize` makes the
load's destination the destination.

Version 9 (step 5a-5): the generated world's settlements. Their places and strips have IDs a save holds like the
islands' (`gen.F.X.Y`, `gen.F.X.Y.strip`: the level-9 cell, `world/ids.js`), in `at`, `visited`, `places`, `leads`,
`dest` and `job`; `settlements` records the version of `data/settlements.js` that placed them, so a later change to
the placement can carry a save's places over. A version-8 save holds none, and gains `settlements: 1`. An ID whose
cell has no settlement (after such a change) reads as Home Key, as any unknown ID does.

Version 10 (Releases 5 and 6, simplified): airstrip ownership. `bases`, `home` and `moves` are new; an older save
keeps everything and owns Home Key, its home base, with no repositions. `cleanBases` (`bases.js`, from `normalize`)
keeps a hand-edited save sane: only strip IDs owned, only known upgrades, each once and at most two, Home Key always
owned, a home base that is owned (else Home Key), moves that name two strips.

Nothing about the world is saved: islands come from seeds. A save is a few kilobytes: the tracks are most of it (at
most 24 flights of 160 points, each point four small integers).

## Deliveries

Pick a destination, set the load, fly. `data/pay.js` (version 1) holds the numbers and `data/validate.js` checks them:

- `PAY`: `base` 30 + `perKm` 14 a kilometre + `perKgKm` 0.16 a kilogram-kilometre, times the destination's
  difficulty multiplier. No load, no pay.
- `DIFFICULTY`: points for a runway under `long` (600 m, one a 100 m short), the surface, the slope (half a point a
  percent), the height above `highFrom` (one a 100 m), the crosswind of the island's prevailing wind on the strip
  past `cross.from` (one per `cross.per` knots), a plateau or a cone. Level = 1 + the points, rounded, 1 to 5.
- `LEVELS`: 1 to 5, *Easy* ×1, *Fair* ×1.25, *Tricky* ×1.5, *Hard* ×1.8, *Extreme* ×2.2.
- `LANDING`: shares of the pay for a gentle touchdown (+), a clean crosswind landing (+), a short-field landing (+),
  a firm (−) or heavy (−) one. `SUGGEST.run`: the suggested load keeps the take-off run within 75% of the runway.

A strip pays once it is charted or visited (`pays`); a place only sighted or heard of can be the destination, flown to
for nothing. `ops.js` `setDest` keeps the load (or suggests one) and quotes it (`quote`: `job.from`, `job.pay`);
`game.js` quotes it again at the take-off from where the plane is, and `arrive` pays `job.pay` at its strip with the
breakdown lines (the trip, the load, the difficulty, then the landing's share). A crash loses it. The hub's Fly to
list and the map's *Fly here* both call `setDest`, so they pick the same thing.

## Discovery and map

Release 2 of the addendum (section 22). Each place (an island or islet, by ID; a strip counts as its island) is
unknown, sighted, charted or visited, stored as 0–3 in `save.places` (absent is unknown). States only go up
(`raise`). The numbers are in `data/discovery.js` (version 1), which `data/validate.js` checks, including that a
lead's area is always within sighting range of its island, so following a lead finds it.

- **Sighted** when the aircraft is within sighting range of the coast: `SIGHT.base` (3.5 km) plus `SIGHT.perM` (8 m a
  metre of height, up to 600 m), capped at 60% of the weather's visibility, times 0.6 at night, times the island's
  size against 500 m (0.55–1.25).
- **Charted** after `CHART.hold` (5 s) in a row within `CHART.near` (800 m) of the coast and below `CHART.maxAlt`
  (600 m); leaving starts it over.
- **Visited** by landing on its strip (`game.js` `arrive` → `visit`), which also gives up to `LEADS.perVisit` (2) new
  leads: the islands either side of it along the chain and its easy islands (`rumours`). A lead is shown as a circle
  of `LEADS.r` (1.5 km) round a point fixed by the place's ID (`leadArea`), never the place itself.
- `tick.js` runs `explore()` every `CADENCE` (0.5 s) of flight, counted in physics steps: it records the track and
  surveys the candidates (`candidates`: the chain up to five islands past the reach, their easy islands and
  islets), announcing a sighting or a charting on the HUD. Only piloted flight surveys, so fast travel, when it
  comes, discovers nothing.
- What the game shows follows the state: deliveries pay only to charted strips (`world/delivery.js` `pays`); the gold beams show a target once sighted; the approach map draws other strips
  once sighted, and a target not yet sighted as a dashed circle; the approach call, the runway briefing and the
  target's name need it charted (`game.js` `legText`, `discovery.js` `aim`: "Uncharted island" at the island's
  middle, "Rumoured island" at its lead's middle).
- **Tracks** (`tracks.js`): from take-off to landing, crash or giving up, a point every `TRACKS.step` (250 m) or
  sooner in a turn, as `[x/10, z/10, height, seconds]` integers, halved (every other point dropped, the step
  doubled) whenever there are more than `TRACKS.points` (160). A flight is kept if it left the ground and flew
  `TRACKS.minKm`; its record holds its number, kind (`piloted` now; `fasttravel` reserved), from, to, outcome,
  aircraft, weather, hour, job, distance, time, what it found and the points. The log keeps the last `TRACKS.max` (24).
- **The big islands lead the map.** Each charted authored island has its sign, name and line (`mark` in
  `data/isleview.js`: an island brings its own, and `validate.js` asks for it); `mark.hood` names the neighbourhood, drawn
  quietly where those islands lie within 20 km of their middle. Below `DOT` px the chain's islands are dots, named when
  pointed at, tapped, or where the aircraft is or goes; a big island's strips are drawn from `NEAR` px. Free flying
  opens the map fitted to the big islands and the player. Nothing here depends on where the islands are.
- **The map** (`ui/atlas.js`, `#pMap` over everything): a 2D canvas, north up. Coastlines and two contour lines are
  traced once per place from `landH` along 48 rays. The fog is a hatched pattern with a mask cut out of it: soft
  discs round every track point and round each place known. Labels are placed greedily, the picked place first.
  The hub opens it with `mode: "hub"` (a destination can be picked: `ops.setDest`, and a place's jobs found), the
  pause menu with `mode: "flight"` (read only, with the flight so far). While it is open `main.js` draws no 3D frame.
  `drawPreview` draws the same map into the hub's Map area.

## Clear water, the reef's floor and the rocks in the sea

Over the authored islands that are warm (all but the iced one) the water is glass and the floor is what you see. Drawn
only, but for the calm round rocks. Numbers: `data/reef.js`.

- **What water does** (`render/clearwater.js` `underWater(colour, worldPos, { caustics })`): light lost by depth and by the
  way to the eye (red first), the water's own blue added, a net of light down to some 6 m. Whatever is drawn under the
  sea there uses it as its material's `afterLight`: the island's ground and rocks (`world/epicland.js`), the coral, and
  the animals of the sea. `sunkLight` lights a floor from all round, so a shadow on it stays soft and turquoise.
- **The floor** (`floorPaint`, in both ground shaders): rippled sand, coral by depth round noise that `world/reefmask.js`
  repeats in plain numbers, sea grass, rubble. An island with `reef` in its data (Stillwater) has the coral, and says
  where to keep sand (`bare`: [x, z, r, how bare], `lane`, `hole`), all from its own middle.
- **Coral heads** (`world/reefheads.js`): five shapes made in code, instanced round the camera by 40 m squares, on the
  painted coral, never over 1 m, shrunk to nothing towards the far edge (none on *Low*).
- **The sea over it** (`render/sea.js`, `glassAt`): the mirrored sky (little of it looking down), glitter and foam only.
  Breakers in the lagoon are left out; the swell breaks along the reef's edge (`reefEdge`, found from the ground on 128
  bearings), and foam and a wake of calmer water stand round each rock (`rockAt`, a map of distances from the solids).
  The painted lagoons off the home and generated coasts take their colours from the same rule (`clearColour`).
- **Calm round rocks** is in the model too (`world/waves.js` `localSea`, `setRocks`), so the floats ride what is drawn:
  within 16 m of a waterline the waves fall to a seventh.
- A ground's shader has no sampler to spare (16): the rocks' map is read by `textureLoad`.

## The Sleeping Isles (authored islands)

`docs/EPIC_ISLANDS.md` is the design. An island is a record in the list of `data/epic.js`, each new one in a file of its own (`data/isles/<key>.js`; list it in `sw.js` too). One with `held: true` is not in the game yet: `world/epic.js` leaves it out of `epicIsles`, and only `heldIsles()`, for tools, has it (none now). One with a glacier (relief ops `trough` and `glacier`) may say what ice stands in its water (`ice`: the front, bergs, floes), and its land map tells ice from rock. An island may have a `cave` (`world/cave.js`): the rock's hollow as a field, and its floor as a ground of its own (`under`). One is built, **Veilcrown**
(`epic.veilcrown`, 17.5 km east and 5.5 km north of Home Key). The big islands stand round Home Key in four neighbourhoods (`docs/EPIC_ISLANDS.md`).
The generated world can't reach them (its sea stays empty for 200 km round the chain). Ten practice islands stand on the ways between
them: `STEPPING` in `src/data/islands.js`, by the island's number (`world/islands.js easyIsland` moves them after drawing their numbers,
so their size, hills, wind, strip and ID are what they were).

**Which islands are built** (`world/epicland.js` `choose`, numbers in `data/epic.js BUILD`): every one within `always` m of its shore, every
one the haze of a clear day would let at least `least` of through (`seenShare`, the same thinning as the shader's `tallHaze`, for the island's
top), and the others up to `ahead` held in all, made ready at quiet moments, nearest and those ahead of the nose first (an island a
challenge asks for, `EL.want`, is among those that must be there).

**Far off** (`tallHaze`, `farDim`; numbers in `data/isleview.js FAR`): in clear weather, past `from` m, an island's own materials take a
share `haze` of the haze (more at its foot), are no brighter than `white` times the low sky, and fade wholly into the haze over `fade` of
`camera.far`. Low islands have a cloud bank of their own (`VIEW[key].bank`, mist cards of kind 6 in `render/inland.js`).

**Ground** (`world/epic.js` `compile(data)`): `ground(x, z)`, from the island's middle, runs the island's `relief` list
in order, each entry a building block of `OPS` (coast, crown, horn, flutes, rough, bands, hollow, stack, pillars, fin, crack, tilt, dome, crest, edge, bench,
table, ridge, cut, plate) that takes the height so far and returns the next. The point is first pushed about by three
scales of noise, so no ridge runs true. Then the lakes, rivers and strips are cut in, so the water, the strips, the
mesh and the wheels agree. With `whole: true` (The Blank) the blocks, rivers and lakes run into each other without sudden
steps; the other islands still have some. About 3 to 5 µs a point. `water(x, z)` is the fresh water's level or null. `woodsAt` says how
thick the forest stands; the scatter places trees by it and the far ground is drawn as canopy by it.

**Places**: every strip is a place object like a chain island's (`id`, `name`, `x`, `z`, `R`, `rw`, `wind`), with `epic`
(the isle: `D` data, `C` compiled, `X`, `Z`, `main`, `places`, `solids`), `sub` (not the island's own strip) and
`hidden` (on no map until found). `byId`, `landH`, `groundAt`, `splatWeights`, discovery, deliveries, the hub and the map
take them as they are; `airfield.js refreshLand` puts the strips up once an island is near. IDs: `epic.<key>`,
`epic.<key>.<place>`, `epic.<key>.strip.<place>`, `epic.<key>.find.<find>`. `rw.oneWay` (1 or −1) fixes which way a
strip is landed on (`beacons.js`).

**Solid rock** (`solids`): arches, roofs, overhangs and standing stones are chains of balls (`partsOf`). `epicSolid` is the
distance to them: `tick.js overIsle` tests the nose, wing tips, tail and fin each step when within 8 m. The mesh is a
surface-nets skin of the same distance with rock noise (`epicgen.js buildSolid`).

**What the ground is made of** (`world/land.js`, islands with a `look` in `data/epic.js`; so far The Blank): one deterministic
answer on a lattice of 1024 × 1024 nodes, four bytes each (rock; earth below 128 and scree above; how dry; which of two
stones), worked out in blocks when first asked for, from the height alone: how steep, hollow or crested, the beds in the
rock, chutes down the slope, a rock face within reach above (scree lies under one) and which side faces the sun. Its bytes
are the shader's picture, and `C.land.at` answers everybody else: `woodsAt` (no tree on rock or scree), `buildWoods` (bushes
on open hills, fallen rock on scree and below it), the tufts (`ground.js epicSplat`), the animals (`wildlife.js`) and the wheels
(`jobs.js surfaceAt`, `data/islands.js GROUNDS`). Its numbers are `LAND` in `data/epic.js`; the haunts of the great animals stay soft.
`world/epicground.js` draws it from the scans (`data/surfaces.js LANDS`), each read at the size for its distance and the next,
four times as large. `?landmask` shows the map in flat colours. The Quest build has the same map in `Land.cs`.

**Drawing** (`world/epicland.js`, made in workers, a few pieces put in a frame): beyond the tier's `far` one coarse mesh;
nearer a quadtree of tiles with skirts. The **relief map** (height, normal, canopy; 1024² or 512², half floats) lights the
far ground finer than its mesh, fades the mist where it meets the ground and is what the lakes reflect. The **light
map** (384² or 192²: how much of the sun the mountains let through, and how open the sky is) is worked out again in a
worker whenever the sun has moved about 0.7°; ground, trees, water, mist and animals all read it, on every tier, so
the crater lies in shadow until the sun clears the rim. Trees: chunks of 704 m, each one instanced draw of impostors
(sorted so that drawing the first k thins them evenly); chunks near the camera also hand their plants to `flora.js`
(`ownImpostors`) and their undergrowth to `biomeflora.js`, so near models share the chain islands' batches.
Every island plant's own colour comes from `flora.js plantColour()` (four numbers: its leaves' or flowers', and its
wood's; an authored island gives its stands' greens, `epicland.js standGreen()`), kept in the list's `col` and given to
the batches (`setColorAt`) and to the impostors (attribute `aL`) alike, so a tree keeps its colour from near to far; `tests/shots.js`
scenes 283 to 285 show each kind near, middle and far side by side. A card is cut to what its pictures fill (`cardCorner()`).
`tallHaze` thins the haze by how much of the line of sight is above it (half gone 1,100 m over the lowest air), so a peak stands
clearer than its foot. On the tiers with the big scans a face too steep for turf is bare rock whatever the land map's
texel says (`MOUNTAIN.bare`), dark and grey; green holds on the ledges, in the gullies and on the gentler slopes.

**Shadows and leaves, in turns** (`docs/SPEED_AND_QUALITY.md`). `render/shadowkeep.js` keeps the two nearest shadow maps' still things and draws the `movers` on top each frame; `cascadeFrame` (`render/sky.js`)
says when a map is due. `render/shapes.js` draws the leaf batches' depth first and their light where it shows (Medium up). A batch's tables go to the graphics card by the rows that changed (`render/engine.js`). Shaders are put together beside the game (`render/engine.js`), pictures gone through in workers (`render/pixels.js`, `pixelwork.js`, `pixelworker.js`) and the big ones sent a little at a time (`render/tocard.js`).

**The islands that are not green** (`data/isleview.js` says what each looks like here; the headset game does not read it). `world/isleskin.js` lays sand, salt, ash, ice or dry
stone over the ground's own material, near, far and solid rock alike. `render/fire.js` is lava (a material for a lake's or river's mesh), the smoke and the glowing seam, and
`world/fire.js` what they do to an aircraft (`tick.js`, `systems.js` by `st.ash`). `world/bergs.js` turns the ice list into solids; `render/ice.js` draws floes, the broken front
and the aurora; `render/icecliff.js` is the glacier's cliff and what falls from it (its line and its notches are the ground's: `iceFace`, `iceNotch` in `world/epic.js`). `world/needles.js` has one shape for the standing rocks, for the mesh and for `epicSolid`. `world/islemodels.js` makes the small models the pack lacks.
What stands or runs in a lake or river says so to its shader in `aWater.z` (`world/watershape.js`): 0 water, 1 to 2 a hot pool (middle to rim),
3 to 4 a warm stream (middle to banks), under 0 tar, and for lava how far across or out it is.

**A cave** (`world/cave.js` is the hollow): `cavegen.js` meshes the rock and the floor in the workers, with the daylight at every corner; `caveview.js` draws them, and on the floor a view of its own
(river, woods, glow, life); `cavelight.js` is the daylight in it: what the water mirrors, the sun's way down a well, the shafts, the creepers and stones. `epic.js setRoof`, called before each physics step, says whether the aircraft is under the roof: then `epicH` and `epicWater` answer with the cave's floor for everybody. The walls are
`-hollow` in `epicSolid`. The eye opens in the dark: `uEye` brightens the rock as `dimFrame` lowers the light on all else.

**Finds** (`finds.js`): `look(save, p, q, cond)` tests the path flown between two looks (every `CADENCE`, in the physics
steps) against each find: `gate` (the crossing of a vertical plane inside an opening), `run` (a row of `gates` crossed one after
another, either way, `within` so many seconds; how far along it a flight is, is kept in the plain object `runs` that `tick.js` owns and
empties at take-off), `near` (a radius and a height; `night`, or `hours: [from, to]` of the day), `land` (from `game.js arrive`). `save.finds` keeps their IDs in order.

**Animals** (`life`): one instanced draw an entry, moved in the vertex shader. A record with `creature` looks for the asset
`epic.creature.<name>` in the manifest (a GLB; its first clip plays) and is left out while it isn't listed.

**Adding an island**: write its record, look at it with `art/scripts/epic/map.mjs`, run the tests (they check every
strip's ground, every way in, every gate's opening), then `node tests/fixtures/make-determinism.mjs`.

**The stands.** Which tree stands at a spot and how large it is comes from `data/scenery.js STANDS`, by numbers of the spot's own, so
no plant has moved since there were only two kinds. `epicgen.js standAt` gives a place its stand (the nearest of one middle to a
240 m square) and that stand's shade of green, which is three quarters of each tree's own. The scatter's squares are taken four by
four: one grows a wide crown of the canopy, one a narrower tree beside it, the third either, and the rest young trees, ferns and
bushes; so crowns close over the ground with about half the leaf area an even mix needs. Giants come one to a square of 125 m at the
most. The generated world has the same idea in `tilegen.js standAt` (`data/biomes.js` `stands`), the island chain in `scatter.js
formOf` (`FORMS`).

**The plains.** `woods.plains` are circles of open grassland: `epicgen.js buildWoods` puts thickets and lone trees there from streams of chance of
their own, after the forest, so the forest is as it was. The ground's material gives every meadow dry, wet and thin patches.

**Light.** `dimFrame` lays the forest's light over the sky's. In the evening `daytime.js` has already opened the shade, so it adds
little then, and turns the last sun gold rather than red. `dull()` takes the grazing-angle sheen off crowns and grass.

**For the VR port**: `world/epic.js` and `finds.js` line by line (the `epic` part of `determinism.json` holds 400 heights,
the water, woods, solids, strips, and digests of a tile, a chunk of forest and a solid); `epicgen.js` as jobs.

## The great animals

An authored island's `herds`, `haunts` and `trails` (`data/epic.js`) become animals in three steps:

- **`life/herds.js`, what they do.** `makeHerds(D, C, art, { share, seed })` places every animal (seeded) and returns `step(dt, P, eye)`, `agents`
  and `herds`. P is the aircraft from the island's middle, or null. A herd rests at a haunt (each animal by itself: grazing, moving on a few
  steps, drinking at the waterline), then walks a trail to another. `mind()` is what it makes of an aircraft or the hunter: heads up,
  a call, then by its nerve it stays, or bolts along the clearest line. The hunter follows the trails to the nearest herd, circles it and charges. The
  pterosaurs steer for a place off a slow aircraft's wingtip. **An animal only moves in a clip made for moving, at that clip's speed ±15%
  with the clip's rate to match, and never turns on the spot**, so feet do not slide; keep that rule in anything added (a test measures it).
  A herd over 1,200 m from the camera is stepped every fourth frame. About 0.1 ms a frame for The Blank's 150 on a desktop. What they do need not be
  the same twice, so this may use `Math.*`; nothing in it shapes the world.
- **`life/creatures.js`, how they look.** One material a species and level of detail, one instanced draw each. The vertex shader reads the pose
  from the bone texture (two rows of the clip it is in, and of the one it is leaving, mixed). The nearest one (Balanced) or three (High) are the full model,
  with its four bones a vertex read from the same texture, so there is no mixer and no change of pose when one takes over. A soft patch under each
  sets its feet down; High casts real shadows from the nearer ones. Nothing is fetched until the island is within `TIERS.wake`; the full models only as
  one comes close. `seenOn(view)` hands `finds.js` the species seen since last asked (`how: "see"`).
- **Where they stand.** `spot()` takes only ground a herd can stand on and clear of the others (`HERD.room`, a share of their lengths); if it
  finds none, `nearest()` searches outwards ring by ring from the haunt's middle, so in a lake they line the nearest shore. `around` and `apart`
  keep walkers off each other.
- **Heads.** `gaze()` turns `a.gaze` (radians, left or right of the way it faces) to what an animal looks up at, within its kind's `neck`
  ([reach, rate]); the shader turns each vertex by its place along the neck (`aNeck`, worked out from the model) about the neck's root.
- **The hoofed ones of Veilcrown** (`stag`, `buffalo` in `data/creatures.js`; art: `creature_def_stag.py`, `creature_def_buffalo.py`, the clips they share in
  `creature_mammal.py`) are species like the others, with numbers of their own: `scale` (× the art's size) and `step` (× the clips' rate: the great ones step slower;
  the herd's way goes `scale × step` as fast, so feet still do not slide), `leash` (a fleeing herd swings round to stay near its haunt; a herd in the list may give its
  own), `over` (the deepest it runs across), `pale` (the colour of the rare one a herd list marks `pale`; `size` in a herd list makes a giant, `stay` keeps it there). A haunt
  with `do: "wallow"` puts them in the water; one that says `plain` has no bush in flower round it (`world/epicgen.js`). Running and wading throw dust and spray
  (`HERD_DUST`, drawn by `render/dust.js`).
- **Emberhorn's** (`tortoise`, `sealion`: `creature_def_tortoise.py`, `creature_def_sealion.py`). `many` makes a herd step less often the farther it is from the
  eye; `sea` lets it stand in the surf, and a herd with `surf` (a haunt's name) gallops there from a low aircraft and hauls out again after half a minute or so.
- **Highshade's** (`hippo`, `elephant`, `giraffe`, `zebra`). Per species: `wade` (how deep it goes), `wallow` (the depths it stands at in a `wallow` haunt), `deep`
  (how deep it rushes), `yawn`, `file` (walks one behind another), `calves`, `salute` (all call as one as an aircraft passes; a herd with `yawns: true` again and
  again).
- **Meetings** (`life/encounters.js`, `data/encounters.js`): a director that brings herds to the pilot's way. `herds.js` keeps spare herds out of the world
  (`W.spare`), sets one down (`W.summon`, a generator: one animal a step), starts it running (`W.run`) and takes it back (`W.release`). Where it may stand
  is looked for off the main thread (`life/openworker.js`, `life/openplaces.js`, judged by the plants themselves, `life/openground.js`). The distance to the
  side follows the height; nothing is set down where its coming could be seen. Nothing is saved and every flight differs. Other kinds of meeting join with
  `plugMeeting({ id, start(P, key) })`. Only the islands listed in `data/encounters.js` have one.
- **How herds are shared out** (`life/variety.js`, `data/creatures.js` GROUPS, WAYS, TINTS): the island's herd list is re-made deterministically into uneven groups
  with a shape and a doing each; `herds.js` shaped() and linger() carry them out. `life/openground.js` says how open a place is.
- **Flocks that rise** (`life/flocks.js`, pure; drawn by `world/wildlife.js`): a `life` entry with `move: "flush"` sits in the trees (`roost: [low, high]` m over the
  ground) or wades (`roost: "water"`) until the aircraft is within `wake` m, goes up bird by bird, circles and settles. The shader works each bird's way out from two
  numbers a flock (seconds since it went up, and since it began to come down).
- **`life/near.js`** answers which animals are near a place, for a game that counts them: each source registers one function.
- **`life/voices.js`, how they sound.** Calls from oscillators and a filter by the species' `voice`; footfalls and wingbeats when the clip's own phase says so;
  the forest's insects, birds and night. Steady noise is `audio.js noiseBed`: two players of one buffer that never come back into step, so no loop is
  heard. `tests/listen.js` plays all of it into WAV files and measures them. All made here; loudness, dullness, side and delay from where each is.

**Winterhark's penguins** (`life/colony.js`) are some 700 agents of the same shape as the herds' animals, so `life/creatures.js` draws them by level of detail in a few instanced draws. `life/iceview.js` makes the view beside the island's own (in `world/epicland.js`), looks the ground up a few hundred places a frame before it is wanted, lays stained snow where they stand, and tells the orcas (`lureSea`) where they went in. The orcas are two kinds of the open sea with a home of their own that has a `patrol`; such a pod takes no notice of the strips' landing water.

**The dolphins and the whales** live in the open sea, not on an island. They are drawn by `life/creatures.js` like the others; the rest is their own:

- **`life/seahomes.js`, where they live.** Each tile of the planet at `SEA_LIFE.level` may be home to one school and one group of whales, drawn from the world's
  named streams, if the water there is as deep and as far from land as they want. `always` are those there in any world. Home IDs and seeds are stable.
- **`life/pods.js`, what they do** (no drawing, runs in Node, 20 steps a second or as the frame comes). The caller gives it the sea floor, the waves, the strips' water, the homes
  near by and the boats; it gives back `events` (blow, splash, call and so on). A school has a middle that travels, each dolphin a place round it; whales have
  states (`up`, `under`). `clearance(a)` is the distance from the nearest part of an animal, flippers and flukes included, to the nearest hull: every rule about keeping off uses it.
- **`SEA_LIFE.owed`** keeps the promises: over whales' water with none seen for a while, the next to rise does so ahead of the aircraft; a school nobody can see is moved
  on to the way of someone who flies out low.
- **`life/opensea.js`, the join.** One view whose middle moves along with the camera. It looks after the floating origin (`shiftSeaLife`), makes spray (`life/seaspray.js`),
  rings and sound (`life/seavoices.js`) of the events, and answers `seaLifeAt` for the aircraft's collisions.
- **`life/wetskin.js`, how they look.** Each is drawn twice: what is over the water, wet, with water running off; and what is under it, right after the sea, its own
  colour lost with depth. It needs no picture of what is under the sea, so it costs the same on every tier and on both backends.
- **The budget:** `SEA_LIFE.budget`, draws and triangles in one view by tier. The Quest build has a port of `pods.js`, so a change to the behaviour changes there too.

**The big lizards** (the Komodo dragon, the green iguana, the shore iguana) are species like the others, with a few things of their own:

- **`life/lizards.js`, what they do.** `makeHerds` hands a herd to it when its species has `lizard` in `SPECIES`. A group has no trails: each
  one has a spot (`home`) in the sun, on the ground or on a *perch*, and a `mode`. Iguanas (`nerve: "slip"`): watch, run for the nearest deep water that does
  not lead past you, swim, go under (`gone`), come back and climb to their spot. Dragons (`nerve: "hold"`): watch, walk round to face you and hiss (`call`). A rush
  (`LIZARD.rush`) comes only at someone on foot who walks on at it through at least 1.5 s of that hiss; it stops 1.9 m short or more, also of someone who comes
  to meet it, and the group then leaves them alone for a minute. Come nearer than that and it backs off (`yield`, its walk played backwards). None rushes
  within 15 m of where they stepped out of an aircraft (`W.out`). `W.foot` ({ x, z } or null) is someone on foot; the web game has
  nobody on foot yet, so only the aircraft and the tests set anything off. They draw from a random stream of their own, so other herds go on as they did.
- **They turn only while they walk.** `crawl()` has three walks: straight, `walk_l` and `walk_r`. The art's `turn_per_m` says how far each turns in a metre,
  and the heading follows exactly that, so no foot slides in a bend either. The gait is a lizard's: a diagonal pair at a time, the body bending from side to side.
- **Perches** (`perches` on an island or in `NEARBY`: `searock`, `driftlog`) are things to lie on. Their art has the height of their top on a grid and
  the spots that suit, so `W.surface(x, z)` is the ground or the top of one, and a lizard's belly follows it end to end. They are drawn as animals that never move.
  On a start island the ground is `drawnH` (`world/vegetation.js`), the flat triangles as drawn, since those lie off the exact height between their corners.
- **No two alike:** `sizes` and `coats` in `SPECIES`: each animal is somewhere between two sizes, and its picture is multiplied by a colour between two.
  The first of a group is an old one (`elder`), larger than all the others.
- **Loose skin:** the folds on the dragon's neck and flanks are part of the model. When a lizard turns its head, the skin on the inside of the bend swells
  by up to `LIZARD.fold` × its length and its relief deepens, and on the outside both go flat (`squeeze` in `life/creatures.js`, from the same `aNeck` weights that
  turn the head). The scales come from `Tex.beads` in `creature_skin.py`: seeds moved into even places first, so they are round and of one size.
- **`life/nearby.js`**: `NEARBY` puts groups on the start islands, which have no `epic` view. It gives `creatures.js` the same few things an authored island's
  view does (the ground, the water, who lives there), so there is one system. Home Key has all three kinds, within a short walk of the strip.
- **Pairs:** a tier's `share` thins the iguanas' groups; the dragons' herds have `least: 2` (`data/epic.js`), so a pair stays a pair everywhere.
- **The budget:** `LIZARD.budget.triangles`, the worst one group and its perches can cost, is checked by `tests/flight.test.js`.
- **The art:** `art/scripts/creature_lizard.py` (the clips of any lizard from a table), `creature_def_dragon.py`, `creature_def_iguana.py` (both
  kinds; `creature_def_iguana_shore.py` asks it for the second), `creature_perch.py` with `creature_def_searock.py` and `creature_def_driftlog.py`.

**The Stone Choir's own** (`data/epic.js`, key `choir`), all usable by any island:

- `stone: "lime"` dresses the island in the scanned surfaces (`data/surfaces.js` STONES: which scan for rock, grass, forest floor and sand,
  and the rock's colours). `groundMat` keeps the broad colours as they were and lays each scan over them as its share of its own average, so
  the far mesh, the tiles and the solids agree; near rock takes a second, larger copy on High so it never repeats, and the scans' normals.
  The library is fetched when the island's view is made and the materials are made again with it (`dress`). `?surfaces=old` leaves it out.
- `detail` multiplies how far off tiles split and how fine the far mesh is: slender pillars turn to tents on a 44 m grid.
- A solid with `unseen: true` is hit but not drawn (the rope bridge, which `relics` draws).
- `relics` also makes `bridge`, `stair` (steps along a path of [x, y, z]), `garden`, `shrine` and `junk`. `glow` with `sea: true` is light in the
  water that brightens round the camera.
- `life`: `leap` (a school goes round a ring together, in and out of the water), `swim` with `sea: -1.4` (in the sea, in water at least that deep
  and under 3 m, where it can be seen), and `hours`.
- `tones` are the notes its stones hum: each two detuned oscillators a partial, a breath of filtered noise and a slow swell, as loud as
  `toneAt` (`world/epic.js`) says from how far it is. At most eight, so about 40 oscillators, silent (gain 0) away from the island.
- `word: "<island>"`: anybody may sight and chart it, but it is only talked of once that island's finds are complete (`clue` hides it altogether).

**An island on no chart** has `clue: "<island>"`: `discovery.js` (`clued`) leaves it out of rumours, sightings and charting until every find
of that island is made (`followClue` then adds the lead at once). A place with `unmarked: true` is ground that happens to be level: no lights, windsock,
markings or cleared approach, and only the fuel `data/services.js` STRIPS.wild gives it. `mists` with `ring` lie along a crown's crest; kind 5 lifts for a while after
first light (`doorAt`).

## Inland water

`render/inland.js`; the sea keeps to `render/sea.js`. One material draws an island's lakes and rivers from two vertex
attributes: how deep, how broken, how hot, how fast; and the flow's own coordinates. It reflects the sky's table and,
by following the reflected ray 20 steps (High) or 7 (Balanced) over the relief map, the mountains, lit as they are by
the light map: no second view of the scene. The banks fade by depth. Running water has pools and riffles down its bed, stones along its banks and across the riffles (drawn by the material, none from far off) and foam that runs, collars and trails with the current. A fall's shape is made in the island's worker (`fallShape`, `world/watershape.js`): the water leaves the lip, follows the
rock down, jumps off ledges, and is one mesh of wet dark rock, foam on the water at the foot, a thin veil and strands
turned to the eye, their pattern coming down at two speeds (`fallMaterial`); its mist is put only where it strikes, each
card kept clear of the rock. Spray, dawn mist
(by the clock), steam and the cloud on the peaks are instanced cards, torn by noise, faded where the relief map says
the ground is, with a rainbow in the spray when the sun is behind you. The falls' roar and the river's rush are
filtered noise, as loud as the nearest is near. To the flight model a lake is flat water at its level (`physics.js
freshLevel`): floats ride it as a calm sea, and wheels wade in it as in the sea ("Wheels in water"). Wakes, the floats' lines and rings (`seaTrail`,
`seaRing`) are drawn by the lakes' material too (`stirred` in `render/sea.js`). The generated world's rivers and lakes (`world/drainage.js`) are still
not drawn; they could use this material once the streamed tiles cut their beds.

A lake may be a winding water instead of a ring (`path`: [x, z, half width]; `world/epic.js lakesOf`, `lakeOut`, and its own mesh in
`world/watershape.js`); lagoons of one level join. **The mirror of salt** (`render/saltmirror.js`, VIEW `mirror`) is a sheet of its own over
Skyglass: the sky, the cloud field and the relief map (`landMirror`) worked into a strip as the camera's image under the water sees them, a slice a
frame, which the sheet reads once; and images of the aeroplane, the towers and the flamingos (their own
meshes, each vertex laid on the water where its image is seen). A sand sea's great dunes are the relief op `erg` (crest lines, `ergRidges`).

## Wheels in water

A wheeled aeroplane (no floats, no hull) in the sea, a lake or a river. `flight/physics.js` finds the bottom and the
water over each wheel and hard point (`bedAt`, `levelOver`: the sea's waves, calmer the shallower the shelf; a lake's
level); the wheels stand on the bottom with the springs they have on land, on wet sand; `flight/ditch.js` adds the water
on top: a slow tyre drags by wetted area and speed squared, a fast one planes (water skiing: lift by depth and speed
squared, damped, a share of it as drag, the nose-down moment mostly not felt unless the stick pushes the nose in), the
airframe's points (held up, dragged, damped), the nose dug in. In `physics.js airframe()`: a nosewheel leg folds past
`WATER.fold` times the weight (`st.dug`), water stops the engine (`st.engineOut`), a floating aeroplane fills
(`st.flood`), and the ends of a flight ("Nosed over", "Caught a wing tip", "Ditched in the water", "Hard landing").
Numbers in `data/shallows.js`; the short check flies them (`tests/flight.test.js`).

**The wading shelf** (`world/shelf.js`): off the authored home islands (islets, practice islands and an atoll's lagoon
too) the heights fall to the sea floor within metres, so this is the depth the physics uses instead, never changing
`groundAt`. Along 256 bearings an island the outermost shore is found, a polygon, with whether a beach is at each corner
and how wide the shelf is off it (6 m under a cliff, up to some 90 m off a beach). The depth at a point is the least any
stretch of that polygon gives at its true distance: 0.05 m at the shore, 1.8 m at the shelf's width, then 0.3 m a metre
deeper. So the bed has no wall in it anywhere. `render/shelf.js` draws the same rule into a tile for each of the sixteen
nearest rings, a little each frame, and the sea's shader lays a soft strip of sand seen through water where that depth is
less than about 0.7 m, over the lagoon as it was. A wreck's pieces rest on it too (`plane/wreck.js`). It is part of the
flight model: the headset game has to port it.

**In the water** (`st.inWater`, for half a second after the last drop): for `tick.js` the aircraft is then neither flying
nor down, so driving into the sea is no take-off and drifting back onto the bottom no landing.

**Light on open water.** The sea and the lakes draw three things that the shadow map and the sky alone do not give them: the
shadow of aircraft (`render/waterline.js craftShadow`, strokes set each frame by `plane/touch.js`; the other players' through
`net/craft.js`; it goes where the bed is seen), the cumulus in the lakes' reflected sky (`render/cloudreflect.js`, High and Ultra; not the sea's),
and the mountains before the sun (`render/hillsun.js`: the home islands' horizons, `sunAt`, and the nearest great island's
light map, `isleSunAt`, set by `world/epicland.js`).

**One's own aeroplane in a lake** (`render/lakemirror.js`, High and Ultra). The shown parts of the aeroplane, joined into one mesh per material (a group a frame,
again when it is changed or its undercarriage has come to rest; skinned parts by themselves; control surfaces as they were,
propellers left out), are turned over about the water's level in a scene of their own and drawn into a
half-size, four-sample picture, which the lakes' shared material reads at its place on the screen (`lakeImage`, after the
hills, before the Fresnel mix; its shift is the ripples'; the aeroplane's shadow is kept off it). No varying and one texture
more (nine in the water's shader). Only under 60 m over fresh water (`freshLevel`) with the image in view: otherwise no
pass, and the read is skipped. The stand-ins' shaders are made by `render/warm.js` (`userData.aside`: a mesh with a scene
and a target of its own); until they are, the lake is drawn without the image, and one not made in 15 s is asked for again.
Materials that nothing wears any more are disposed when the aeroplane is changed. Not the salt mirror, which has its own.

**What is seen there**: `render/waterline.js wadeWater`, drawn by the sea and the lakes themselves, set each frame by
`plane/touch.js`: a broken line of foam, ripples and a clearer tinted patch round each drawn wheel, and the aeroplane's
shadow laid down the sun's rays to the depth; the spray is drops and thin sheets that fly and fall (`render/puffs.js`).

## World foundation

Step 5a-1 laid the ground the large world (docs/MASTER_PLAN_WORLD.md) is built on, without changing what the player
sees: the archipelago is the same to within a few nanometres.

**Deterministic maths** (`world/dmath.js`). Whatever decides geography, IDs, placement or physics is computed from
`+ - * /`, `Math.imul`, `Math.floor`, `Math.sqrt` (exact in IEEE), comparisons and bit operations, never `Math.sin`,
`Math.exp`, `Math.pow`, `Math.hypot`, `Math.atan2` or `Math.random`, whose last bits may differ between JavaScript
engines (decision 2). The replacements are within one or two units in the last place of the true value (`dpow` about
a dozen, through `exp(y log x)`): trigonometry reduces by π/2 split in four 26-bit parts (exact for |x| < 2e8) then
runs a Taylor series; `dexp` and `dlog` reduce by ln 2 split the same way; `datan` folds to |x| ≤ tan π/8.
`tests/flight.test.js` holds them, and everything built on them, to `tests/fixtures/determinism.json` bit for bit,
in Node, in Chromium and in installed Chrome (`tests/determinism-probe.js`; regenerate the file with
`tests/fixtures/make-determinism.mjs` only when the world is meant to change). A lint test keeps the banned functions
(and `**`) out of `src/world/` except in the modules that only draw, animate or run the weather: `airfield.js`,
`beacons.js`, `daytime.js`, `envkit.js`, `flora.js`, `ground.js`, `props.js`, `scenery.js`, `terrain.js`,
`vegetation.js`, `weather.js`. New modules there are checked unless added to that list with a reason.

**Random streams.** `stream(worldSeed, generatorVersion, tileId, name)` hashes its four keys (`mix32`, FNV-1a for
strings) into the state of an `sfc32` generator: `r()` in [0, 1), `r.u32()`, `r.int(n)`, `r.range(a, b)`.
`worldStream(tile, name)` is the same for this world. Every stream is independent, so adding one, or drawing more
from one, moves nothing else. Use one per system and tile: "terrain", "vegetation", "airfields"…

**The world.** `data/world.js`: `seed` 20261214, `generatorVersion` 1, `definitionVersion` 1; the world's ID is
`local-<seed in hex>` (`local-0135295e`); the online world will get its ID from the server (decision 4). Never change
what a generator version makes: bump the version and keep the old one working.

**The planet and its tiles.** A sphere of radius 2,607.6 km, so a cube face spans 4,096 km (a quarter of a great
circle). Faces: 0 +x, 1 −x, 2 +y (north pole), 3 −y, 4 +z, 5 −z; on each, tile x grows along `r` and y along `u`
(east and north on the four faces round the equator). Level L splits a face into 2^L × 2^L tiles, even in angle (a
grid coordinate s sits at tan(s·π/4) on the face), so a tile is about 4,096 km / 2^L across:

| Level | Size | Use |
| --- | --- | --- |
| 0 | 4,096 km | a face |
| 2 | 1,024 km | macro-regions |
| 5 | 128 km | regions |
| 9 | 8 km | terrain tiles |
| 12 | 1 km | detail tiles |
| 22 | 1 m | the finest a tile ID holds |

A tile is `{ face, level, x, y }`; its ID packs it into one whole number below 2^53, `((face·32 + level)·2^22 + y)·2^22
+ x` (`encodeTile`, `decodeTile`), or the string `"face/level/x/y"` (`tileKey`, `parseTileKey`). `neighbours(t)` gives
the four tiles across its edges, `[+x, +y, −x, −y]`; across a cube edge it folds the cell over in whole numbers, so it
is exact, and tiles on either side of an edge meet at bit-identical points (tested for every tile to level 4 and a
sample at levels 9, 12 and 22). `parentTile`, `childTiles` walk the quadtree.

**Frames** (decision 1, section 5.3). Physics and rendering never see the sphere:
- *Planet*: unit vectors (× radius), the y axis through the poles; longitude 0 at +x, east towards −z.
- *Cube face*: (face, a, b) with a, b in [-1, 1] on the face; tile grids are even in angle across it.
- *Tile*: (face, level, x, y) and a fraction (fx, fy) across the tile (`tileToUnit`, `unitToTile`).
- *Local flat frame* (`localFrame(anchor)`): metres x east and z south of an anchor point (north is −z, as on the
  game's compass), y up; the tangent plane at the anchor, mapped to the sphere gnomonically (`toUnit`, `fromUnit`,
  `tileAt`, `tileCentre`). Within 100 km a distance is off by less than 0.15%; nothing in play can tell.
- *Render frame*: today the local frame of the home region, unmoved. Step 5a-3's floating origin will re-anchor the
  frame as the aircraft travels; places keep their tile and IDs, only their x, z change.

`homeFrame` is anchored at the centre of the home tile, `0/9/200/336` (about 14° N, 10° W), and Home Key's centre is
its origin: the game's x, z are this frame's. Each island records its terrain tile (`is.tile`, as `"face/level/x/y"`).

**Stable IDs** (`world/ids.js`, MASTER_PLAN_ADDENDUM 28.1): dot-separated, `<region>.<kind>.<number>[...]`, numbers
with at least two digits, exactly one ID per place. The home region: `home.island.07`, `home.easy.07` (the easy
island beside island 7), `home.islet.07.1` (the second islet on the way to island 7), `home.strip.07`,
`home.strip.easy.07`. `byId(id)` finds the island (or islet), `islandOf(id)` the island with that strip, falling back
to Home Key. Saves, jobs and the arrival logic use strip IDs; `is.n` (the island's number in the chain) still orders
the chain and seeds it. Future places in generated tiles will take IDs from their tile (`<tile key>/<kind>.<n>`, or
similar), with the change records of section 10 keyed by world, tile and place.

**The home region.** `island(k)` builds the chain exactly as before, on the new maths: its random sequences stay
pinned to the seeds the game always used (`SEEDS` in `islands.js`: chain, strip, type, easy), and the noise is the
old sin-hash value noise computed with `dsin` (`legacyNoise`, `legacyFbm`), which is within 1e-11 of what `Math.sin`
gave. Against the old code the strips are within 6e-11 m in place, heading, length and height, and the land within
4e-9 m. `groundAt(x, z)` is still the highest `landH` of the built islands (`land`), and on every strip exactly the
strip's own height. New terrain should use the integer-hashed `vnoise`, `gnoise`, `fbm` and `warp` instead.

## Geography, climate and drainage

Step 5a-2 generates the planet around the home archipelago at the scale of continents (MASTER_PLAN_WORLD sections 3
and 4.1): its land and sea, its climate and its rivers. Nothing in the game uses it yet, and nothing the player sees
changed; 5a-3 streams terrain from it and 5a-4 grows biomes on it. Everything is a pure function of the world seed and
generator version, on the deterministic maths, and its tunable numbers are in `src/data/geo.js` (checked by
`data/validate.js`). Changing one moves the world: do it only with a new generator version once a world is played.

**Plates** (`world/geo.js`). Fifteen plate seeds are spread over the sphere at least 26° apart; a plate's cell is
everything nearer its seed than any other, looked up through a domain warp so the boundaries wander. About 40% of the
plates lean continental. Each plate turns about its own pole, so at every boundary the two plates' relative motion
says whether they converge or part, and how fast. The crust field is that lean, blended between plates over 650 km of
their boundary and tilted across each plate (passive margins), plus a nine-octave fbm pushed about by two domain
warps: where it is above zero is land. That gives a third of the surface as land (34%), in a few large continents,
some smaller ones and islands, with coasts that wander at every scale.

On land the height rises from low coastal plains to plateaus where a slow field is high, with hills everywhere and
ridged relief that grows with height. Under the sea a shelf runs to 150 m, a slope falls to the abyss at 4.4 km, with
abyssal hills. At converging boundaries a mountain range rises on the overriding plate, set in from the boundary,
textured by ridged noise; where two continents collide it is higher and wider; at sea the same uplift makes a ridge
of volcanic cones (an island arc), with a trench on the sinking plate. Parting plates make mid-ocean ridges at sea and
rift valleys with raised shoulders on land. Boundary features fade out near triple junctions (the third plate's
distance, taken as the nearest over every other plate, so the fade itself never jumps). A second, finer set of cells
draws old sutures inside the continents, some raised as worn ranges, and fourteen hotspots leave chains of volcanoes
that shrink along the plate's motion. The fine textures (hills, relief, ridges, cones) are sampled at the unwarped
point, so the warps bend coasts and boundaries but never stretch the texture. Continuity is tested: points 50 m apart
never differ by more than a few metres.

**The home sea.** The archipelago is authored, so the generated world keeps out of its way: the whole generated
planet is turned about the polar axis (`GEO.turn`, 44°) so that home falls in open tropical sea, about 650 km from the
nearest continent; the chain's first 26 islands sit on the crest of a submerged volcanic arc, a bank 30 m deep (the
islands' own sea floor is at −25 m), which carries on along the chain's direction beyond its ends (curving gently)
and falls to the ocean floor within a few hundred kilometres, with generated volcanic islands along its far parts.
No generated land comes within 200 km of the chain. The home strips, `groundAt` and the physics are untouched: the
game does not read `elevationAt` yet. 5a-3 blends the authored islands onto this bank.

**Grids** (`world/grid.js`). The planet-wide passes run on a whole level of tiles as one grid: level 7 (98,304 cells
of about 32 km, 870 km²) for the coarse geography, climate and basins; drainage refines at level 10 (about 4 km).
Every cell has eight neighbours; the four across its edges come from `planet.neighbours`, so they fold over the cube's
edges exactly; diagonals stay within a face. `sample` interpolates a grid field bilinearly, continuous across the
cube's edges.

**Climate** (`world/climate.js`). Annual means, no seasons yet. Temperature is a zonal mean by latitude at sea level,
colder in high-latitude continental interiors, less 6.5 °C per km of height. The prevailing wind is a band by
latitude (easterly trades, westerlies, polar easterlies). Rain is the zonal mean (wet equator, dry subtropics, wet
westerlies) times the air's moisture, which the wind carries across the coarse grid: 64 sweeps, in each of which every
cell takes the moisture of the point one cell upwind (semi-Lagrangian, bilinear), mixes a little with its neighbours
(more near the equator), is filled by the sea, rains out slowly over land (less where much of the rain comes back to
the air: the wet tropics) and fast where the ground rises under the wind. So windward slopes are wet and the lee of a
range is dry (rain shadows); the subtropical interiors are deserts, the equatorial ones rain forest. Where the trade
winds meet (the ITCZ) the air rises and rains whatever came on the wind. Aridity is rain over potential evaporation
(which rises with temperature); runoff is what is left after evaporation (Fu's form of the Budyko curve). `biomeOf`
sorts a point into the map's classes (ocean, ice, tundra and alpine, and the four families of `world/biome.js`,
below).

**Drainage** (`world/drainage.js`), in two passes:

- `basins()`, once for the planet on the coarse grid. A priority flood from every outlet (sea) cell fills each hollow
  to the height at which it spills (heap ties broken by insertion order, so the result is fixed). Each cell drains to
  its steepest lower neighbour on that filled surface, or over a flat back along the flood: so every path goes
  downhill or level to an outlet and none loops, and the flood's order, reversed, has every cell after all of its
  upstream cells. The water adds up in that order, in whole numbers: area in fine cells, flow as fine cells × runoff
  (in 10 mm units). Filled hollows are lakes only as far as the water reaching them outlasts evaporation from their
  surface: filled, they spill on (less what evaporated); not, they are terminal lakes at the level where inflow and
  evaporation balance and nothing flows on (dry basins and salt lakes in the deserts, overflowing lakes where it is
  wet). Lakes smaller than 8 cells (about 7,000 km²), larger than 40 (35,000 km²: a wider filled basin stands for a plain
  whose sill the river has cut, or a salt flat) or shallower than 60 m are only routed through, so lakes are
  occasional.
- `macroDrainage(tile)`, a macro-region (level 2, 1,024 km) on the fine grid (level 10, 256 × 256 cells of about
  4 km). Each coarse cell's 8 × 8 fine cells are routed on their own: water leaves the coarse cell only where the
  basins say, at its *crossing* into the cell downstream (the lowest point of their shared edge, the ends counting a
  little higher), and comes in at the crossings of the cells upstream with exactly the coarse flows. Inside, a small
  priority flood from the crossing (or, at the coast, from the cell's fine sea) routes every fine cell to it: flats are
  spread in an order shuffled by each cell's hash and each cell takes the steepest way down with each way's slope
  scaled by its hash (random eight directions), so channels wander instead of running straight along the grid. The
  water's level is held between the coarse cell's filled height and the next one's, so it never rises downstream.

**Rivers across region borders.** Everything a coarse cell's routing needs is its own fine heights, the crossings of
its edges (which depend on the fine heights either side of the edge) and the planet-wide basins: none of it depends on
which macro-region asks or in which order regions are built. So a river leaving one macro-region enters the next at the
same fine cell with exactly the same area and flow (whole numbers, compared exactly in the tests), with no halo to
compute and nothing to reconcile, and a region can be built alone, in any order, in a worker. The price: inside a
coarse cell a river is routed to the crossing the coarse network chose, so the fine rivers follow the coarse basins
(their divides are 32 km cells). Sea inside a land coarse cell (a cove narrower than a cell) is routed through like land.

**Cost** (Node 22 on the development desktop; one thread): the coarse geography 0.8–1.4 s (98,304 heights), the climate 0.2–0.3 s,
the basins 40–80 ms (once per world, together about 1–2 s); a macro-region's fine drainage 0.28–1.4 s, median 0.48 s over 32 macro-regions
(65,536 heights at about 10 µs each are most of it), kept in memory (the last 48, by tile ID and generator version).
`tests/flight.test.js` requires a macro-region in under 4 s. MASTER_PLAN_WORLD 13 asks for a macro-region well within
the time it takes to fly across one: hours, at these speeds.

**The map** (`ui/geomap.js`, developer tool). `?geo` in the URL (`?geo=region`, `?geo=rivers`) opens it over the game
once it has loaded, `window.__sky.geoMap({ view, layer, rivers })` opens it from a test or the console (resolving when
drawn) and Esc closes it. Views: the planet (equirectangular, coarse rivers), the region round home (azimuthal
equidistant, 5,200 km across, fine rivers of every macro-region with land in view) and the biggest river system
within reach of home; layers: shaded relief in natural colours, temperature, rain (with the wind) and biome families;
lakes, the coastline, the chain of authored islands and Home Key marked. The heights, climate and drainage are worked
out in a pool of module workers (`world/geoworker.js`), so the page stays responsive; a planet view takes a few
seconds, the home region about ten the first time. `tests/shots.js` draws all three views and the climate layers
(scenes 40–45).

## Streamed terrain

Step 5a-3 (docs/MASTER_PLAN_WORLD.md, phase 4): beyond the archipelago the planet's own ground, generated, streamed
and drawn as the aircraft flies, with the archipelago unchanged in the middle of it. The numbers are in
`src/data/terrain.js` (each tier's budgets among them); `validate.js` checks them.

**Heights** (`world/height.js`). `heightAt(p)` at a point of the unit sphere: `geo.js`'s height (plates, ranges, seas:
step 5a-2) plus five octaves of noise 2.4 km and finer, stronger on high and deep ground (`HEIGHT.detail`). Round the
home archipelago the generated ground is held at 26 m under the sea (below the dark floor the sea is drawn over, at
−24.5 m) out to 200 km from the chain, rising from there at 50 m a km, and under every authored island's footprint: so
the islands, strips and shallows are exactly as they were, and nothing generated shows through their sea. Heights are
taken on one lattice for the whole planet (each cube face split 2¹⁸ times, about 16 m): every tile's vertices are
lattice points, and `surfaceAt(p)` interpolates the lattice cell's two triangles, split as the tiles' meshes are. So the
ground under the wheels (`groundAt`, away from the islands) is the drawn surface to the centimetre, and the physics
stays deterministic (dmath only, no GPU heights). The archipelago's own `landH` is unchanged; near home `groundAt`
skips the generated ground altogether (it is under the floor), so the strips stay exactly flat.

**Tiles** (`world/tilegen.js`). A tile is a cube-sphere tile (`world/planet.js`) of `cells`² cells (32 on both tiers;
the tiers differ in how soon tiles split), so the finest tiles are level 13, about 500 m across, with 16 m cells on the
lattice. A tier with 16 cells would go a level finer on the same lattice.
Vertices are kept as directions from the tile's centre (small numbers, fine in float32) with their heights, slopes and
colours; a skirt hangs from the edges (4 m plus a third of a cell) to hide the steps where a tile meets a coarser one
(at most a quarter of the skirt in the tests, over mountains). Neighbours of one level share their edge vertices
exactly. Tiles of level 11 and finer carry plants and rocks by the biome (below), shown within 5 km (High) or 2 km
(Balanced, at half the density). A tile
takes about 10 ms to make (Chrome, development desktop; `?stats` shows it per level).

**Choosing** (`world/stream.js`, each frame). The level-6 tiles (about 64 km) within the view's reach, from under the
camera outwards; each splits while the camera is nearer than `split` × its size (from the point the aircraft will be
at in 12 s or more, the higher the further, too), down to the finest level, within `maxTiles` tiles. A tile beyond the
horizon (its highest point too low to show over the curve) is left out; one that never rises above the sea's floor is
not drawn, nor split if it is well below it; the home sea's tiles are known to be under the floor without being made.
A tile is drawn only once its four children are made, so the view never has holes: the parent shows until then.

**Making.** Tiles are made in module workers (3 on High, 2 on Balanced), in the order of
docs/MASTER_PLAN_WORLD.md 5.2: round the aircraft and its landing area, ahead, the horizon and coasts, airfields, then
behind (airfields are a class with nothing in it until 5a-4 adds them). A queued tile no longer wanted is dropped
(`cancelled`), one that comes back unwanted for 20 frames is thrown away (`discarded`). If workers can't start or one
fails, the main thread makes the tiles from then on, `mainMs` a frame. Made tiles go into the batch a few a frame
(`builds`), the most urgent first.

**Keeping.** Up to `cache` tiles stay made (480 on High, 260 on Balanced), each in a slot of the batch, whose buffers
are made for that many once per tier (about 30 MB on High and 17 MB on Balanced, vertices and indices); the least
recently drawn go first (a few more than needed at once) and their slots go to the next tiles. The tests fly a long way with a small cache and
check it holds.

**Drawing.** A tile's vertices are projected into the frame on the GPU (TSL): x and z from
the direction's gnomonic projection, worked out so that only small numbers are added in float32, plus the tile's offset
from the batch (which sits at the camera, moved in 2 km steps), so a tile made once serves every frame, and its normals
come from the slopes turned into the frame. All the tiles are one `BatchedMesh`: tile s's vertices are slot s of its
buffers, and what the projection needs per tile (its centre against the frame's axes, the slopes' matrix, its offset)
is row s of a 3-texel-wide float texture, which the shader reads by `vertexIndex / V`. A new tile sends only its own
slot to the GPU (its index was written when the slot was first made); a tile is shown or hidden by the batch's own
per-instance visibility after a frustum test on the CPU, and the batch draws the visible slots as merged ranges. The plants and rocks of every tile within reach are refilled when that set of tiles changes (below, "Biomes"). The tiles to draw are chosen every other frame (at once after a jump or a move of
the frame), and culled every frame. Each object's place against the camera is exact (`render/precise.js`: whole cells of 1,024 m and the rest, taken apart in the shader; not `renderer.highPrecision`, which sends every object again in every pass),
so nothing jitters even 500 km from the frame's centre. `?tiles` (or `__sky.world.debug(true)`) colours each level.

**Floating origin** (`world/origin.js`, `reanchor` in `main.js`). The game runs in a flat frame: the home frame
(Home Key at 0, 0, as always) within 500 km of Home Key or 150 km of a built island; beyond, a frame anchored at the
aircraft, moved to it again every 4 km. Moving the frame (`reanchor(F)`, the one place that does it) maps every position
held in frame coordinates through the sphere (the aircraft, its drawn pose, the camera, particles, the replay's
recording, clouds, showers, the take-off and landing measures) and turns directions and attitudes by the frames'
relative turn there (velocity, attitude, the camera, the wind's direction). The physics is the same flat-frame physics
as ever: a glide with the frame moving ends within millimetres of the
same glide without, at the same height and speed to the micrometre, and a flight 7000 km away is the same flight as at
Home Key. The map, the flight log and discoveries stay in the home frame (`toHome`); the authored scene (islands,
airfields, scenery) is hidden while the view is drawn away from home; spawning on a strip goes back to the home
frame, and only the home frame has strips under the wheels.

**The curve and the haze.** The ground and sea drop d²/2R below the flat frame beyond 1.5 km from the camera
(`render/curve.js`, in every node material's vertex stage, the main view only): at 3000 m the horizon is 125 km off
and the far terrain falls away to it. The haze thins with height (`CURVE.hazeFrom`, `hazeScale`), the view reaches to
where the haze hides everything, from 30 km up to the tier's `view` (120 km on High, 60 km on Balanced), and never
thinner than hides the end of that view. The sea and its floor are grids finer near the camera, scaled to that reach.

**Measuring.** `?stats` adds the terrain's lines: tiles drawn and in view, the queue, tiles being made and kept, hits,
cancelled and discarded, let go, the stream's own time a frame, memory, workers or main thread, the frame (home or
its number) and the time per tile by level. `window.__sky.world` has the same (`info()`), and `along`, `coast`,
`teleport` for tests. `tests/perf.js` flies fast low along a coast, high over a continent and low over its hills
(docs/PERFORMANCE.md, step 5a-3).

**Left after 5a-5.** Roads and rivers drawn, and the far terrain's shadows. Settlements and their strips are in (below).

## Biomes

Step 5a-4 (docs/MASTER_PLAN_WORLD.md, phase 4): the generated land is four families of country, blended into each
other, with mountains, coasts and the forest's mosaic on top. The numbers are in `src/data/biomes.js` (version 2),
checked by `validate.js`; the code is `world/biome.js` (what a point is like), `world/tilegen.js` (a tile's colours,
layers and plants), `world/stream.js` (drawing the ground) and `world/biomeflora.js` (drawing the plants).

**Families.** Tropical (hot and wet: rain forest and savanna), temperate (broadleaf woods and meadows), boreal (spruce,
pine and birch over mossy ground) and arid (sand and dry earth with acacias, saguaros and dry scrub). Each point has a
weight for each, summing to 1, from smooth steps of the temperature at sea level and the aridity (rain over potential
evaporation; `CLIMATE` in the data), with the air moister near the coast: so a family fades into the next over tens
to hundreds of km, never at a line. The climate is the coarse grid's (`world/climate.js`), looked up through a domain
warp (70 km over 520 km) and nudged by slow noise, so the borders wander instead of following the grid's cells. A tile
reads this slow part on a 9 × 9 grid and interpolates it, so a tile costs no more than it did.

**On the ground.** Then the point's own height and slope: the temperature falls 6.5 °C a km, so where it is colder
than about −2 °C the trees give way to tundra and alpine meadow, and below about −6 °C to snow; steep ground is rock
(red sandstone in the arid family); the first metres above the sea, where flat, are beach (shingle in the boreal
family). The forest's cover is the family's share of forest at that aridity times a mosaic of noise patches about
1.8 km across with crisp edges, and the open ground has its own patches of drier grass. All with `dmath`: the same in
every browser and in the workers, so the map, the tiles and the tests agree.

**Drawn.** The colour seen from the air (`PALETTE`, matched to the mean of the ground textures as the islands draw them)
goes into each vertex. Near the ground eight tileable detail textures (`LAYERS`: tropical grass, meadow, forest floor,
needle moss, dry earth, desert sand, rock and snow, made by `art/scripts/env_ground*.py`) are packed as luminance into
two RGBA textures (`biome_detail_a/b`, 512 px; 256 px on Balanced) and weighted per vertex (two `vec4`s of bytes);
the shader multiplies the vertex colour by the weighted detail, whose mean is 1, so near and far agree. The detail's
UV comes from the tile's lattice origin (in the per-tile texture) and the vertex's index, so it is continuous across
tiles of one level; on High a second, coarser sample hides the repeat further out.

**Plants and rocks** (`KINDS`, `PLANTS`). Each lattice cell of a tile of level 11 and finer is a spot; a hash keeps it
with a chance from the cover (forest or open) and the tier's density, then picks the family by the weights and the
kind by that family's table (forest, open, coast, rocks on steep ground). The kinds are the islands' models and nine
made for 5a-4 (oak, pine, spruce, birch, hedge, acacia, saguaro, dry shrub, sandstone rock: `assets/env/biome/`, from
`art/scripts/env_biome.py`). `world/biomeflora.js` draws them as `world/flora.js` draws the islands' plants: full
models within `lod0`, decimated models within `mesh` (170 m and 650 m on Ultra; `OVER` in `src/data/graphics.js`), impostors beyond to
the tier's prop distance; rocks as models within `rocks`. The pools hold at most 2,400 near and 9,000 middle instances;
once loaded, each pool is drawn for three frames with one instance of each model shrunk to nothing, so its shaders are
built before the first forest is met. Until the models and pictures are in (or if they fail), simple coloured shapes
stand in (cones, rounds, columns, rocks): the procedural fallback, hidden when empty (an empty instanced mesh drawn
would send its whole buffers to the GPU every frame).

**The undergrowth** (`UNDER`): each lattice cell has `spots` more spots, with their own hashes, kept by the same share
on coarser tiles and the same rules (height, slope, snow, beaches, a settlement's strip, approaches and houses). A spot
keeps a bush, sapling, fallen log, stump or stones (`assets/env/vegetation/`, the kinds after the rocks, `kind:
"under"`) with a chance under the canopy, in the open, and most along the forest's edge (where its share f is between:
× 4 f (1 − f)), × a noise 45 m across so it gathers in thickets; the kind from the family's edge, forest or open table.
`world/tilegen.js` keeps them apart from the plants (`under`, so the plants' numbers in tests/fixtures/determinism.json
and the Quest port are unchanged); `world/stream.js` puts them after the plants in the props it hands to
`world/biomeflora.js`, which draws them as models to the tier's `under` distance (230 m High, 90 m Balanced) and nothing
beyond: no impostors. The flora set's foliage (`flora.Shrub`, shared with the Scots pine) is lit with its normals
leaning halfway to the sky, so a bush reads as one mass and its shaded side isn't black. Every `flora.*` material sways
(`world/envkit.js`): its geometry keeps the second UV set, the wind channel (x the sway weight, y a phase per card;
zeros where a file has none), and its position node moves each vertex by `windAt`, the same wind as the ground cover's
(`WIND`, set once a frame by `world/groundcover.js`), `SWAY.plants` m at full weight (`data/groundcover.js`).

**The home islands' undergrowth** (`data/scenery.js UNDERGROWTH`, version 5): `world/scatter.js scatterUnder` puts a
candidate every `spacing` m on a jittered grid seeded by the island and dresses it by the splat slot under it
(`world/ground.js splatWeights`: the forest floor's share f, the grass's, the dirt's: chances `forest` × f, `edge` ×
4 f (1 − f), `open`, `dirt`, × a clumping noise; the tables by island type), never on sand, wet sand or rock, low or
near the waterline, steep, by a strip, past its ends, on its apron (`underClear`), in an approach or on a building.
`world/scenery.js` hands each island's to `world/biomeflora.js biomeFloraHome`, which cuts it into 160 m squares
shaped like streamed tiles' props and draws them in the same pools as the generated land's, in the home frame only.
(Asking for them loads the streamed plants' models at home too.)

**The far plants' shadows** (High): the models cast shadows as far as they are drawn, the decimated one for the near plants too; beyond them every plant, island
or streamed, casts through a card (`world/flora.js impostorShadowMesh`): a second mesh over the impostors' own instance
buffers, its impostor's front picture alpha-tested, upright and turned square to the sun, shown from the last model to the
tier's `shadowFar` (by the main camera's distance, `uEye`), thinned as the impostors are; the big islands' tree chunks
(`world/epicland.js`) have theirs too, one material for all. The card leans back along the sun's rays, behind the crown: upright in
the plant's middle it cut the plant's own picture into a light half and a dark one; its shadow on the ground is the same. It is on layer 7
(`SHADOW_LAYER`), which no camera sees and only the far three cascades' shadow cameras enable (`render/sky.js
tuneCascades`), so it costs two draws in each of those passes and nothing in the main view; on Balanced it is hidden.
`?nofarshadows` leaves it out, to compare.

**The map** (`?geo`): the biome layer shows each point's dominant family (or tundra, snow and ice), from the same
`biomeAt`. `WEATHER` in the data is a tendency per family (more showers in the tropics, dust and gusts in the arid
lands) for the weather to read later; nothing reads it yet.

**From near to far** (`render/fade.js`, `render/leaves.js`): a tree's leaves are one model as far as it is a model, fewer and wider with distance; its wood has two. A plant's full model, its decimated one and its picture do not swap at a line. Over
the last quarter (`FADE`) of each distance both are drawn, the coming one let in and the going one out pixel by pixel in a
fine noise (it changes every frame under TRAA, which smooths it), overlapping so there is never a hole. The batches share
their materials, so each instance carries the row of its distances in the alpha of its colour (`ROW`, `fadeColor`). A plant
in such a stretch is in both pools (band 3), and is put in a pool `SLACK` m before it shows there. The palms' two bands are
the same model and swap unseen. The shadow is the decimated model's from the camera out to the last model, so a crown's own
shade does not change as it comes near; the near plants are in both pools for it, the decimated one hidden from the eye.
On Ultra the trees are models to 800 m: seen from above, a picture that stands upright is a flat cut-out, and it used to
start 260 m off, under the aircraft. The low plants (`LOW`: bushes, ferns) end at `LOW_REACH` of that. `grouped` puts a batch's
instances in order of shape, so three.js draws all of one kind with one command instead of one for nearly every tree.

## Ground cover

On *High* and *Ultra* the grass is single blades (`world/blades.js`, `BLADES` in `src/data/groundcover.js`), all of them near the camera, fewer and wider beyond; the cards below are for the lower tiers.

Grass, wildflowers, ferns and reeds round the camera, on the home islands and the generated land alike (numbers in
`src/data/groundcover.js`, version 3, checked by `validate.js`; placement `world/cover.js`, drawing
`world/groundcover.js`). Nothing reads it but the drawing: it never changes heights, IDs or physics.

**Where.** The ground is cut into the height lattice's cells (`world/height.js`, about 15.6 m), the same cells in every
frame of the floating origin. A cell holds a grid of spots, `15.6 / spacing` along each edge; each spot is jittered,
ranked, kept and dressed by hashes of its place on the lattice (`dmath.hash3`), so the same clump stands in the same
spot every visit and in every browser. What it carries comes from the ground: on a home island the splat slot under it
(`world/ground.js splatWeights`: grass → `ISLAND_SETS[type].grass`, forest floor, dirt; nothing where sand, wet sand
and rock pass `RULES.bare`), elsewhere the biome at the cell's middle (`world/biome.js`: each family's open or forest
set by the forest's cover, the tundra's set by its weight; nothing on rock, snow or beaches). Nothing grows on or
within `RULES.strip` m of a strip, past its ends, on its apron and buildings (on the hangar's side), below
`RULES.above` m over the sea or on slopes over `RULES.slope`. Within `RULES.shore` m of the sea a set's `shore` share
of the spots are reeds. A set's flowers come in patches (value noise on the lattice, `patch` m across), and every
kind, grass or flower, in drifts of its own (its weight scaled by its own noise, by `drift`), so lupins stand with
lupins and the tall grass in swathes; a slower noise makes stretches drier and yellower. The home islands' strips
count only in the home frame (`land` keeps their home-frame numbers far from home).

**Drawn.** Each clump is 28 floats (`cover.js STRIDE`: place and turn, height, width, lean, head size, the blades' foot,
tip and head colours, a rank and a phase, the ground's colour under it and how much the clump takes of it, a tint) in
one interleaved instanced buffer per mesh, refilled when the cells change or the camera moves 6 m (in flight, 6% of the radius). Each mesh is two (a slot): the one in
front is drawn while the one behind is filled, an eighteenth of the tier's `max` a frame, each slice sent as it is made, and they change places when it is
all there (`startFill`, `stepFill`). Where more clumps are asked for than `max`, all of them are thinned alike and drawn wider
(`uAll`), so the grass never stops in a line; all at once only in a new frame of the origin or after a jump. A kind that names a
model (`grass_meadow`, `grass_tall`, `grass_dry`, `reeds_cattail`, the flowers, `clover_patch`, `flower_heather`,
`fern_moss`: assets/env/vegetation/) is drawn as that model once it has loaded, one instanced mesh for its full version
(LOD0) in the cells within the tier's `lod0` and one for its decimated one beyond; the clumps share each material's
colour picture (flora.Grass, flora.Flowers), and the files' other pictures are let go. Every other clump (and the
model kinds until their model is in, if it fails, or where the tier doesn't draw it: Balanced draws three) is one draw
of a shared clump of ten tapered blades. The vertex shader sways them with the wind (`physics.js windV`; a slow sway, a
flutter and gusts rolling across the field, `SWAY`): a model by the sway weight and phase of its second UV set, the
blades stronger at the tip. A model is its pictures and vertex colours × its tint × the ground's colour over the
model's own mean colour (`impostors.json` `mean_srgb`), by the kind's `ground`: the grass round the camera is on
average the colour of the ground, so where the cover ends the ground beyond carries on in the same colour.

**Near and far.** Every spot is drawn out to the tier's `near` distance; beyond it fewer (by rank, the flowers first),
down to `share` of them at (1 − `fade`) of the radius, each left drawn up to 1.4× wider so the ground stays covered,
and from there they shrink away to none at the radius (150 m High, 64 m Balanced), so there is no edge. A cell is made
once, whole, and before it is needed: those within the radius of where the camera will be 1.5 s on are made too, nearest
first. (Most of a cell's cost is its ground, not its spots. They were once made sparse and remade as the camera came near,
which cost four times as much, and in flight the cover fell behind until it appeared under the aircraft.) Lit with the normal straight up, as the ground is. Above `ceiling` m over the ground nothing is drawn or
made. `?noenv` and `?nocover` leave it out. The streamed ground under it also has variety (`world/stream.js`): drier
and lusher stretches and a mottle a hundred metres across on open ground, crowns and gaps a few metres across in the
forest's canopy, and wet sand with the swash running up its beaches.

**Heads.** A clump's three heads are crossed quads cut out in the fragment shader to their kind's shape
(`data/groundcover.js HEADS`, the clump's last float): a round head, a daisy's rays round a yellow eye, a cup of five
petals round a dark eye, a spike of florets (stretched up, lighter towards the top), a seed head; the blade material
is alpha-tested for it. So the flowers Balanced draws as blades read as flowers, at no more vertices.

**The boreal sets.** A spot takes its family's forest set with a chance rising over `forestFrom` of the forest's
share (default 0.25 to 0.85; the boreal 0.62 to 0.95), so the boreal forest's ferns over moss stay well inside the
trees and the open heath runs up to them.

**The undergrowth** (bushes, saplings, fallen logs, stumps, stones) is not the cover's: the streamed ground's and the
home islands' (see "Biomes").

## Settlements and airfields

Step 5a-5 (docs/MASTER_PLAN_WORLD.md, phase 5): the generated land has settlements, each with a strip the starting
aircraft can use, places the game knows like the islands. Numbers in `src/data/settlements.js` (version 1), checked by
`validate.js`; the code is `world/sites.js` (where and what, pure), `world/height.js` and `world/tilegen.js` (the
levelled ground), `world/fields.js` (places, building them, the ferry) and `world/airfield.js` (the strip drawn).

**Where** (`world/sites.js`, `CELLS`, `SUIT`). Each level-9 cell (512 × 512 a cube face, about 8 km) is tried at nine
jittered spots kept 20% inside its edges. A spot's score multiplies flatness (the slope over 60 m), height (best low,
none above 2.2 km), water (a river by its flow, a lake, the coast: from `world/drainage.js`'s basins and the raw
height round it), the biome family (`world/biome.js`: tropical and temperate best, arid least), a slow noise for
regional density, and less for snow and tundra. The best spot is a settlement if it beats `SUIT.min` and every
neighbouring cell's best within `SPACING` km; so settlements are about one cell apart, denser where the land is
kind. All with `dmath`, the same everywhere.

**What** (`TIERS`). The best spot in a 5 × 5 cells is a hub (a port if on the coast) if its score is high enough, the
best in 3 × 3 a town; then by its setting a fishing community (coast), an outpost (high, or arid and boreal land), a
village (by a river or lake, or on the best ground), else a homestead. The tier gives the strip's length range and width, its surface by
family (grass, gravel, dirt or paved: towns and hubs paved, boreal outposts gravel, arid ones dirt), the facilities
(every strip has fuel; a homestead nothing else, a hub all), the airfield buildings (hangar, terminal, tower, fuel
tank by tier) and the houses (a count range; the family's mix in `HOUSES`, with the boreal log cabin and the arid
adobe house made for this step). A name from the family's syllables (`NAMES`). A record: `{ key, face, x, y, id,
strip, name, tier, family, score, coast, river, lake, u (the strip's middle), rw: { len, hw, surf, elev, slope, dx,
dz, cut, wind }, houses, seed }`.

**The strip** (`STRIP`). Twelve headings through the spot are tried; for each, the ground along four lines of the
strip is sampled (9 points each) and fitted with a plane by least squares. A heading is out if it crosses the sea, the
levelling would cut or fill more than `maxCut` m, or the approach (600 m out from each end, 6% up from the threshold
plus 8 m) hits the ground; of the rest the one needing the least earthwork, then the least crosswind from the local
prevailing wind (`world/climate.js` `windAt`, its strength in `WIND`), wins. The slope is the fitted plane's along the
strip, at most 2% (`maxSlope`), and none below 0.4%. The strip and its pad (60 m past each end, 30 m on the far side,
110 m on the apron side) are kept within the cell.

**Levelled before the tiles are made.** `padAt` (in `world/sites.js`) is the strip's plane over its pad, blended into
the raw ground over 140 m with a smooth step. `world/height.js` applies it at every lattice point (`latticeHeight`
takes its cell's settlement; a pad never leaves its cell), so the tiles, the wheels (`surfaceAt`: the same triangles)
and the drawn strip agree to float precision; tiles coarser than level 9 aren't levelled (too coarse to show it). A tile
worker works out its cell's settlement as it makes the tile and returns the record with it, so the main thread learns
the settlements it flies over without working them out itself (`world/stream.js` `gotSite`); the first `site()` call
on the main thread for a cell it hasn't been told of works it out there (the coarse grids the first time: about 1 s
on a desktop, more on a phone; the tests and shots do, the game rarely). Plants keep off the pad, the approaches and
the village (`clearAt`).

**Places** (`world/fields.js`). `placeFor(record)` is the place the hub, map, deliveries and discovery use, like an
island: `{ id, gen: true, n: 1e6 + key, name, tier, tierName, family, facilities, u, R, x, z, rw, wind0 }`, with `x`,
`z` and `rw` in the home frame (beyond about 78° from Home Key, NaN: not on the map). `world/islands.js` `byId`
resolves `gen.` IDs through a hook (so a save's places come back), and `landH` reads the generated ground there. For
the flight, `live(place)` is the same place in the frame the game is in (`world/origin.js`), kept per frame number:
the beams, approach cue, approach map, landing camera, replay, `runwayUnder` and arrival use it (and a home island
seen from another frame gets one too). Pay over a generated leg uses the great circle (`world/delivery.js`);
`destinations` keeps the archipelago and the mainland apart (an ocean between them).

**Built near the aircraft** (`fieldsFrame`, each frame; rescanned every 400 m or on a new frame). The settlements
within 16 km come from what is known (`sites.js` `knownKey`), and a worker of their own (a tile worker) is asked for
those within 22 km every 5 km flown; within 10 km a settlement is built (dropped beyond 13 km): a group placed and
turned to the strip in the frame, holding `world/airfield.js` `buildRunway` (markings by surface, the dirt strip's
texture new, a windsock, edge lights and PAPI for towns and bigger; the airfield's Blender models by the tier), and its
houses: plain boxes in one mesh until every house model has loaded, then the models merged (`world/props.js`
`mergedProps`: one mesh per material, a single atlas material on Balanced) at both levels of detail, the full ones
within the tier's `houses.lod0`, the decimated ones to `houses.far` (`data/scenery.js`). The airfield's buildings,
PAPI housings and edge-light fittings are merged the same way (`buildRunway`'s `merge`), only the windsock stays a
prop (its sock swings). The strip's detail (paint, numbers, lights) is drawn within `DETAIL` (`data/settlements.js`:
2.5 km on Balanced, distances through the air), and by day the edge-light bulbs, their glow and the worn patches
only within `DETAIL.smallByDay` (800 m). The merging waits until the settlement is near enough to draw them. All strips share one runway-number material (every
number in one texture). Before the first settlement is drawn, a strip of each surface with its lights, merged
buildings and a stand-in house is drawn shrunk to nothing for three frames, so their shaders are built early
(`warmFrame`) rather than in a 250 ms frame when the first settlement comes into reach. `world/jobs.js`
`surfaceAt` reads the near strips (`setGenRunways`), so wheels roll on their surface.

**The ferry.** The mainland's nearest land is some 600 km from Home Key, beyond any aircraft's range, so Home Key's
Fly to list offers a ferry (free, the aircraft and the load aboard carried) to the gateway: the nearest town, hub or
port found along bearings from home (`GATEWAY`), asked of the worker when the hub opens. Every generated strip offers
the ferry back. The ferry's strip counts as visited, so its locals' leads to the settlements round it are heard.

**Discovery** works as on the islands (four states, `discovery.js`): the places near the aircraft are checked with
the islands (`GEN.near`), a landing gives leads to the nearest settlements within 20 km, and the map (`ui/atlas.js`)
shows the side of the ocean it is seen from: settlements in their family's colours, sighted ones as rough shapes,
leads as dashed circles. A first landing at a generated strip pays as a new airstrip. The map, the hub's place list
and the Fly to list at a generated strip cover the places within `REGION.km` (120 km) of it. Distances and
directions there (the HUD's target arrow and distance, the approach map, the leg in words, the hub's departure line
and place list, the explore rows of Fly to) are worked out in the frame the game is in (`fields.js` `aimHere`, a lead's
area by `discovery.js` `leadOffset` from the live place), not the home frame, which stretches places far from home.

## Sky, clouds and light

**The atmosphere.** `render/atmosphere.js` models the air physically (Hillaire 2020): Rayleigh scattering (blue),
Mie scattering by haze (white, a glow round the sun; the weather's `turb` scales it) and ozone absorption, over a
6360 km planet, with multiple scattering as a cheap blue isotropic term. It works on the CPU, in plain JavaScript, so
both backends see the same numbers: a 64 × 32 transmittance table (sunlight left after crossing the air), and
`skyRadiance(camH, el, az, sunEl)`. `render/sky.js` bakes from it a 64 × 48 sky view table (half floats): azimuth from
the sun's, elevation above the horizon (square-root spaced, fine near the horizon), for the camera's height. It is
stored as the colours shown: exposed for the sun's height (the sky's mean at `key`, capped by `maxExposure`, higher in
twilight), with a hue-keeping roll-off and a touch more saturation, then greyed by the weather (`grey` towards the
`GREY` overcast colours) and given the night's own blue. `skyColor(d)` is one texture read plus the sun's aureole;
`hazeColor(d)` reads it at the horizon in the direction of a far thing, so the haze matches the sky behind it.
`world/daytime.js applySky` asks for a new table when the sun has moved 0.35°, the camera climbed 350 m or the
weather changed: forced (the clock or weather jumped) it is worked out at once (about 10 ms), otherwise three rows a
frame (`skyFrame`, about 0.4 ms) and uploaded when done.

**What the sky gives the rest.** `SKY.zenith`, `horizon`, `ground` are set from the table (other modules have always
read them). `SKYLIGHT` holds the sun's colour and strength through the air from the camera's height (also put straight
into `sun.color`, `sun.intensity` and the sea's glint by `applySky`), and the sky's mean colour above, which tints the
hemisphere light and the clouds' shadowed sides. The image-based light (`bakeEnv`, a PMREM of the same sky dome)
follows as before, always into the same texture: a new one has every lit material built again (a second or more on a phone). `lightU` and `translucency(viewDir, thin)` give foliage materials the light through a leaf: `world/envkit.js`
`leafGlow(thin)` adds it, in the material's own colour, to the emissive of the plant models' leaf cards (0.55; not
bark, wood or stones), the impostors' crowns (0.3) and the ground cover's blades and clumps (0.6).

**Clouds.** Where the cumulus are is `world/weather.js`'s, as before: 30 clouds from `rng(901)`, placed per weather
by a seeded stream (`placeCloud`), their bases within a fifth of the weather's `spread` of its `base` (the
condensation level, so they line up), raised over high ground so a base is at least `CUMULUS.overGround` above the
highest ground under the cloud's middle and edges (`liftClouds`: one cloud's ground looked at again each frame, by
turns, through `groundAt`, which `main.js` hands over with `setCloudGround`; eased, so a cloud rises as it drifts
onto hills; the rain shafts reach up to theirs), each a cluster of puffs whose footprint the weather's `cover` widens and whose
height `tops` raises (`src/data/weather.js`); over showers the clouds are stretched 2.6 times upwards and darker
(towering cumulus). Every frame `cloudFrame` hands the visible clouds to `render/cloudfield.js`, which rasterises
their puffs into the **cover map** (`cloudMap`, 256² texels over 16 km round the camera, redrawn every 20 frames (60 with the
wide map), on a change, or when the camera is 2.5 km off its middle, and slid with the wind between; the regular redraw is made beside
the one in use, a slice a frame, and takes its place when done): R how much cloud stands over
a place, G how high its top is above its base, B how far its base is above the layer's, A whether it is a dark shower
cloud. Three things read it: the clouds' shadows (`cloudShade` in the output stage: the map where the ray to the sun
meets the clouds' lower part, its edge broken up by a noise), `inCloud` (the map on the CPU, `fieldAt`), and the
volumetric clouds.

**The sky between them** (only with volumetric clouds; `smallClouds` in `render/cloudfield.js`, drawn and shading,
no rising air under them): small and middling cumulus from a hash of their place in the air; tall ones (the weather's
`tall`, more over land) and great towers (`towers`, sinking away near an island) built by `heap` of a few round puffs
whose base is noted a little beyond them (else the rim of a lifted cloud hung down in threads); and a group over each
big island that goes slowly round it. Inside one, `CloudsNode.over` lays one veil over everything beyond the aircraft
(`uInCloud`, wisps from the noise, brighter towards the sun), so that sea and sky meet in no line. From 34 degrees of sun down
the march lights them for the evening (`evening` in `render/vclouds.js`: a soft wrap of the low sun, a warm tint by its
height, blue-violet shade; gone after dusk).

*High, with WebGPU: volumetric clouds* (`render/vclouds.js`, the post chain's `clouds` effect). A raymarch at half
the screen's resolution, after TRAA, each frame's rays sent through a different point of their pixel (a
low-discrepancy sequence, so the temporal pass smooths the edges): between the layer's lowest base and highest top, up
to 180 steps in two paces, long strides through clear air (three times longer where the map has no cloud) and, where
a stride meets cloud, a step back to march it a few metres at a time (else where a ray first met a cloud varied by a
stride from pixel to pixel, and the edges were grain). The density is made from the cover map (a flat base, a top
that a slow noise heaps into towers and that narrows as it rises), lobes from a Worley noise of cells about a hundred
metres across that swell the heap and pinch it between them (the cauliflower: else the map's smooth domes showed),
and a 64³ tileable Perlin-Worley noise (`cloudNoise`, made on the CPU while the game loads, about 0.25 s; no feature
under four texels, whose facets showed as little blocks), the edges eroded by a finer Worley noise (wispy low,
billowing high) that fades into the coarser one and then out with distance, as a pixel comes to span several of its
cells, and thinned towards the edge so it is soft. Each sample is lit by six samples towards the sun (Beer's law), three
octaves of multiple scattering, a two-lobe phase (the silver lining towards the sun), the powder darkening of the
sunlit side's crevices and the sky's light from above, dimmer at the base; the deeper octaves carry a greyer sun (a
golden-hour cloud's shade is a cool grey, not brown), and the light comes to a colour through a soft shoulder rather
than a clip at white, so sunlit heaps keep their modelling. The colours are the clouds' light from
`world/daytime.js` (`CL`), and each sample is hazed by the air in front of it as the world is. A cheap second march
finds how far the clouds are through each pixel, so a temporal pass can find them in the last frame (reprojected,
held to this frame's neighbourhood, 85 % history) and the march's jitter settles into smooth clouds. The upsampling
weighs the four half-resolution texels by how close their depth is to the pixel's (no fringe round the aircraft or a
hill), and the post chain composites it over the scene; a cloud in front of the sun hides its glare. The puff
clusters are hidden while it runs (`CF.vol`).

*Low: solid clouds* (`render/solidclouds.js`). Each cumulus is a box round one of four shapes made
beforehand: the distance to its skin and the light reaching inside it from six sides, as small 3D textures. A pixel walks
its line of sight by that distance (30 steps at most, 22 on Balanced), gathers how much the soft skin hides, and is lit
from the sun's and the sky's directions in the cloud's own frame. Nothing turns to face the camera, so a cloud keeps its
shape as you fly past. `?puffs` in the address shows the old puffs instead.

*Until those shapes have loaded: baked puffs.* The same clusters of camera-facing puffs, but each puff is one of four baked
puffs from an atlas (`puffAtlas`: heaps of overlapping balls broken into cauliflower by a noise, stored as thickness,
the front face's normal and opacity): lit by that normal turned back into the quad (blended with the puff's ball),
the sun let through where it is thin (the silver lining), the thick middles of low puffs darker, cut flat at the
cloud's base.

The stratus (`deck`) is one 64 km sheet at the weather's `deckH` following the camera, its cover a two-octave noise
thresholded by `deck`, grey from below, sunlit from above; cirrus is drawn in the sky dome from the same noise on a
plane 8 km up. Everything drifts with the wind aloft (`wx.drift`: the wind here × 1.6 plus a light westerly). Inside
a cumulus or the stratus (`inCloud`) the haze closes in to about 100 m and takes the cloud's colour (`uFogTint`).

**Shadows.** On High, four cascades (three's `CSMShadowNode`, vendored in `vendor/addons/csm/`; `setCascades` in
`render/sky.js`, switched by `render/quality.js`): 2048² maps over slices of the view ending at 60 m, 250 m, 900 m and
the tier's `shadowFar` (`src/data/graphics.js`: 2.5 km on Medium, 3.5 on High, 5 on Ultra), each box snapped to its texels, its depth range and bias its own (the bias in metres a texel and a half),
the last faded out at its far end; `cascadeFrame` refits them when the field of view or the window's shape changes.
The streamed ground casts on High (`src/data/terrain.js` `shadows`), into all four cascades
(`SHADOWS.terrainIn`, on its own layer, `LAYER.terrain`, `render/graphics.js`): in the two nearest only, a hill's shadow came out of
nowhere at 250 m. Pushed down where it is under the sea so the shallows over it stay lit. The nearest is drawn every
frame, and below 260 m over the ground the second too (the aircraft's own shadow falls there); the others by turns, or at once when one no
longer covers its slice of the view (`holds`). One that is kept keeps the matrix it was drawn with. On Balanced, one map in a 110 m box that
follows the aircraft, snapped to whole texels in the light's frame (`placeSunShadow`), 1024². What casts is as before:
the aircraft, buildings and props out to the cascades' end (220 m on Low; the smallest, under 0.6 m, not at all), and plants as far as they are models (`src/data/biomes.js`,
`src/data/scenery.js`); beyond the models, the plants cast through cards of their impostors turned to the sun,
into the three far cascades only (layer 7, `world/flora.js`).

**The shallows.** The sea's shallow colour, foam and wave damping come from the shore map (`SHORE`, a 1024² top-down
depth of the ground over 6 km round the camera, redrawn after 1 km), read unflipped: its rows run with z on both
backends (it was read flipped, which mirrored each island's shallows across the map's middle into a ghost shelf with
a hard edge in open water), and faded out over its last 400 m so its square edge never shows. Its depth is the mean of four
reads 1.5 texels apart. The sea is see-through only over the shallows (less than about 5 m); deeper it is opaque,
with the dark floor's colour mixed in as it showed through before, so the edge of the streamed ground under the sea
never shows as a line.

**The sea.** One wave model (`world/waves.js`, numbers in `data/sea.js`) is what is drawn, what the floats ride and
what is heard. `setSea` turns the flight's wind and weather into twelve trochoidal (Gerstner) waves: four of swell
(height, length, bearing and spread, `fan`, by weather, arriving at an angle to the wind) and eight of wind sea, whose significant
height and peak period grow with the wind and the weather's fetch (`Hs = min(0.0016 U sqrt(F/g), 0.0246 U²)`,
`Tp = 0.2857 (U F)^(1/3) / g^(2/3)`) and whose crests are sharpened up to a total steepness of `SEA.steep`. Each wave
is `theta = k d·p − sqrt(g k) t + phase`; the height is the sum of `a cos theta`, the water moves `−q a d sin theta`
sideways. It uses the project's sine (`dsincos`), so physics is the same in every browser; the shader sums the same
waves with the GPU's sine from uniforms `seaFrame` fills each frame (`WA`, `WB`: the phase is taken at the texture
origin in doubles, so it stays exact far from the origin), and a test reads the shader's own surface
back from the GPU and checks that the two agree. The sea's
clock is the flight clock (`st.t`), so a paused game holds the waves still and the physics is repeatable; a move of
the floating origin carries every wave's phase across (`seaBefore`/`seaAfter`).

*Near shore* (`localSea`, and `localOf` in the shader from the shore map): waves grow by up to `shore.gain` as the
water shoals, then die between the breaking depth (`shore.brk` × Hs) and the waterline; the wind sea is cut where
land stands within `lee.reach` upwind (five taps on the CPU; in the shader a second shore-map target, `SHORE.map`,
holds height, wind exposure and swell exposure), the swell less. Lines of breakers (`surfAt`) run in over the
shallows at the pace of the old surf.

*Drawn.* On High the sea within about 2 km is a polar grid round the camera (1.2 m cells at the centre, growing 2.2%
a ring), moved by the waves whose length is more than a few cells there, each fading in by its length against the
cell, so there is no ring where moving stops; out to 200 km the same grid goes on flat. The fragment shader takes
its normal from the same sum, each wave weighted by its length against the pixel's footprint, so from altitude the
swell reads as wave trains and the short waves average out instead of aliasing; the ripple map stands for the waves
too short to simulate. Whitecaps appear where the wind sea's crests pinch (`uCap`, by wind), with streaks of foam
down the wind above `foam.streak` m/s; all the foam goes through one lace (`lace`: solid where it is thick, holes and
threads where it thins, just its cover far off). On Balanced the sea is the flat grid as before, shaded by six of the waves,
without the lace, the streaks and one ripple layer.

*Disturbances* are part of the same shader, with no textures: a trail of up to 16 points (the wake behind the floats:
churned water, two arms, wavelets, and the thin line each float draws, `LINES` in `data/touch.js`, all measured from the nearest place on the trail; or the streak a low pass's
propeller wash ruffles, `seaTrail("wash", …)`, a point with its strength negative, written so a rotor's downwash can
drive it; its first point moves with the aircraft, and the others lie further apart the faster it goes), up to eight expanding rings (`seaRing`: an alighting, a splash), and rain rings
under the shower cells. `waterFrame` in `main.js` feeds them and the spray.

*Ridden* (`flight/physics.js`, numbers in `FLOATS`). With the Floats upgrade (`SP.floats`) eight points, four along
each float, are each tested against the surface at that point every 240 Hz step: buoyancy along the wave's normal by
how deep the point is, damping, planing lift on the forebody that grows with speed (the step), water drag, a side
force that keeps the floats tracking, and the water's own orbital velocity. A point that meets the water faster
than `slam` × the gear's rated sink breaks the floats; bows buried at speed nose the aircraft over; a wingtip or the
cabin top in the water is a capsize. Without floats nothing changes except that the sea's level, where a wheel or a
hard point is tested against it, is the wave's and not zero: land-plane flights that don't touch the sea are
bit-for-bit as before. `nearSea` looks the local factors up at the middle of the 4 m
square the aircraft is in, so a step costs eight wave sums. On a strip the aircraft stands on the floats' own wheels,
`FLOATS.drop` lower than its legs (`rideHeight`).

*A hull* (`flight/hull.js`, numbers in `data/hull.js`). The Tide Runner rides on points under its bottom, sponsons and
wing tips. Each floats by its depth and planes by the water its patch turns down (density × area × speed × the speed at
which it meets the water); between the two the hull climbs its bow wave, a drag that peaks at `humpV` and fades. The
afterbody lets go of the water at speed (`vent`). Its spray (`main.js waterFrame`) leaves the chines at the bow while it
ploughs and by the step once it planes.

*Heard* (`audio.js` `seaSound`): surf by the sea state and the distance to a shore, water along the hulls by speed,
a slap for each wave met.

Not there yet: lakes and rivers (`world/drainage.js` knows where they are; nothing draws them), sand that stays
dark after the swash and dries, refraction by the moved surface, and a camera under a wave.

**Light through leaves.** `translucency` (`render/sky.js`, for the plants' and the ground cover's materials) is
multiplied by the sun's shadow as the light uses it (`SunShadowNode`: the cascades on High, the box on Balanced, which
`setCascades` makes the sun's explicit shadow node), so a blade in a shadow doesn't glow.

## Scanned surfaces

The island chain (`src/data/surfaces.js` `ISLE_LAYERS`, by island type) and the generated land (`LAND_LAYERS`) are drawn with
photographs of real ground. `?surfaces=old` draws them, the trees and the grade as before; `?surfaces=new` as now; `DEFAULT_LOOK` is what the game does without either.

- **The library** (`render/surfaces.js`, data in `src/data/surfaces.js`, pictures in `assets/env/surfaces/`): 25 surfaces
  from Poly Haven's CC0 scans (`assets/CREDITS.md`), made by `art/scripts/surfaces/` (`fetch.py` → `process.py` →
  `manifest.py`): de-lit, brought to the brightness such ground has in nature, their height range worked out from their
  normals. `await surfaceLibrary([names])` packs those asked for into two texture arrays (colour + height; normal,
  roughness, occlusion: High only) and gives `lib.layer(name, { P, N, g, w, dist, cliff, scale })` → `{ albedo, height,
  rough, ao, bump }`, to call inside any `Fn`; `blendLayers()` mixes layers by weight and height, `wetten()` wets one,
  `surfaceMaps(name)` gives plain textures for a material with UVs of its own. Any module may use it.
- **What a pixel costs.** A layer is sampled only where its weight is above nothing and nearer than the tier's `far`
  (1,500 m on High, 900 m on Balanced), so of the nine a pixel of Home Key could blend it reads the one to three it shows. Balanced
  samples one surface a slot (the second only turns its colour), from one side on cliffs, colour and height alone, drawn larger than life (`BALANCED_SCALE`).
  The branches take explicit gradients (`lib.grads(P)`, worked out before them). Each lookup is shifted by an offset from
  a slow noise so the picture never repeats, with a second lookup only where two offsets meet. `cliff` projects from the
  sides on steep ground, again reading only the sides that show.
- **The ground** (`world/scanground.js`): the same weights per vertex as the painted ground (`splatWeights`), so what
  grows and stands where is unchanged. Over the layers: tone over 9 to 160 m, the rock's own large shapes (the same scan at
  fourteen times its size), sand wet as far as the last wave and a line of drift above it, the rain's wetness, foam. The
  strip and apron (`stripMaterial`) have paving joints and a broken edge. Sand thins out over the grass in tongues and patches, but
  stays whole on the beach (below 3 m). `GRASS_TONES`, `GRASS_BALANCED`, `SOIL_TONE` and `ASPHALT` set the scans' colours and the runway's grain.

- **The base set and the rest.** `surfaceSet(base, names)` makes one library of two: the tropical islands' surfaces, shared by all
  the ground, and the few an island type or the generated land needs besides. A type's are fetched when such an island is in sight (`scanNear`).
- **The generated land** (`scanLand` in `world/stream.js`): one scan for each of the biomes' detail layers, as shares of its average
  over the land's own colours (`LAND_LOOK`), so the far view keeps them. It works in the lattice's axes, whose coordinates start again every
  256 cells: whatever is laid over them must repeat a whole number of times in that (`every`, `fit`), or there is a seam. High adds each scan
  again nine times larger from 25 m on. The detail textures stay until the scans are in, or if they fail.

## Relief

What *High* and *Ultra* add to the scanned ground, wherever the tier's `surfaces.relief` is above nothing (`hasRelief()`,
`world/scanground.js`; *Low* and *Medium* draw as the section above says). It is drawn only: no height, placement or physics reads it.

- **Shape** (`world/relief.js`, in a Web Worker: `reliefworker.js`; `RELIEF`): the steep squares of the island chain's height field are cut finer
  and pushed out into buttresses, gullies, ledges and blocks. Level ground and everything near a strip stays exactly as it was.
- **The big scans** (`SURFACES` with `big`, 14 to 50 m across): cliffs, hillsides, turf, soil and tarmac, in a library of their own beside
  the small ones (`surfaceSet`).
- **The islands' ground** (`world/realground.js`, `REAL`), **the strips** (`world/realstrip.js`, `PAVED`: cracks, tar, patches, rubber, paint, from
  the strip's own metres), **the mountain islands** (`mountainRock` and `mountainSlope` in `world/epicground.js`, `MOUNTAIN`) and **the mainland** (`realLand`
  in `world/stream.js`, `PLAIN`).
- **No repeats.** The noise picture repeats too, and one read of it shows rows from the air: every large pattern reads it at least twice, turned, at sizes
  that never line up. On the mainland all of them must fit the lattice's lap, so they are turned by whole steps of it. When a pixel is wider than a picture's features only its
  repeat is left, a grid: the noise and the scans fade to their mean before that.
- **Crowns** (`render/crowns.js`): a forest or bushes from above, as domes of many sizes pushed together; `show` says how much of them a pixel still tells apart.

## Wear

`render/wear.js` (`src/data/wear.js`, one picture made by `art/scripts/env_wear.py`): `worn(material, kit)` lays over a model's own pictures what use and weather do to it,
by cause: an aircraft (kit null) in its own frame, what stands still in the world's, so no two houses are alike. `wearTier(on)` puts it on and takes it off with the
tier. The cockpits have their own (`AGE` in `src/plane/cockpit.js`).

## Bark

`render/bark.js` (`TRUNKS` in `src/data/surfaces.js`), where the tier has the relief. `barkGeometry` works on each bark mesh once, as its model is taken apart
(`world/envkit.js`): it finds the separate trunks, limbs and buttresses, gives each its place in the bark in metres, its kind of bark and its thickness (`aBark`), and
draws the full model's trunks and limbs again along a smooth curve: rounder, lumpy, with roots at the foot that go on into the ground. `barked(material)` then shows the
scanned barks in place of the small painted pictures: every tree its own shade, dark damp feet, moss on the shaded side, lichen, rain stains, orange upper pines, black marks on birches.
`barkTier()` puts the material on and takes it off with the tier; the shapes are those of the tier the game loaded on. The far cards still show the painted trunks.
`node tests/shots.js <dir>` scenes `286-trunks-0` to `-4` line up all the trunks without leaves.

## The cockpits

`src/plane/cockpit.js` shows, in the cockpit view on *High* and *Ultra*, the headset game's detailed cockpits (`assets/aircraft/cockpit_*.glb`, made from
`art/export/quest/cockpits` by `art/scripts/cockpit_web.py`), fetched the first time they are looked at. Each moving part names the readings that move it (`ch` in its extras);
`readings()` gives them. Until they are in, or if they fail, the plain panel is drawn.

## The sea's small waves

`render/ripples.js` (`SEALOOK.tiles` in `data/graphics.js`; `SEA.small` keeps how steep they are together): three pictures, each the sum of 56 waves at their own speeds, worked out on the GPU every frame, holding the slope, its square and how the crests crowd.
Their mipmaps tell a far pixel how rough its water is, which sets the sun's glitter and the sky's reflection. Drawn only: the floats ride `world/waves.js`. *Medium* and up.

**Lagoons** (`render/lagoon.js`, `SEALOOK.lagoon`; *Medium* and up; drawn only, nothing reads them back). A map 28 km across round the camera, made from the land seen from above (`render/sea.js` `heightsInto`,
the shore map's own way, so the streamed coasts are in it): a jump flood gives each texel its nearest land, and the last pass stores how far across the lagoon it lies (0 the shore, 1 the reef's edge), how open it is to
wind and swell, how whole the reef is, and the lagoon's width. Width, bare coasts and passes come from noise on the planet, so they stay put when the frame moves. `drawShore` redraws it after 2.5 km, in a new frame,
or, when land has streamed in, at most every 2 s. `seaMaterial` colours the water by it (`lagoonAt`) and calms the small waves inside.

## Motion

The temporal upscaler (`TAAUNode`, `DRAW.scale`) finds each point in the last frame by its motion. `render/motion.js` gives what is placed by its material (the streamed
ground, the sea, the grass, the far trees) the right one: it stands still in the world.

## Light on the land

`world/landshade.js` (pure numbers, no three.js; made to be ported to the VR build: `art/export/quest/surfaces/README.md`)
works out, for each point of a height grid, the sine of the horizon's angle in eight directions, a byte each, by walking the
grid's lines with a hull (Home Key's 32,000 points on High take about 20 ms, its 16,000 on Balanced about 7 ms on this PC, once, when the island is built). From those eight bytes the shader gets the hills'
shadow at any hour (the horizon towards the sun is a mix of two of them, with weights that are the same for the whole
scene) and the share of open sky (one less the mean of the squares), which darkens creases and valley floors. `canopy()`
adds the shade under the trees. All of it is per vertex but one `smoothstep`; it scales the sun's light alone
(`builtinShadowContext`) and the ambient occlusion. On High the shadow cascades draw the trees' shadows as before; on Balanced
the canopy stands in for them. It reads heights and writes none.

A hill's shadow has a soft edge that widens as the sun sinks, with some of the glow round the sun still reaching ground from
which the sun itself is just hidden (`pastHorizon`, `landLightHour` in `render/landlight.js`). The light in the shade is
`SHADE` in `src/data/surfaces.js`, set by `world/daytime.js`: sunlight sent back up by the ground (the hemisphere light's lower half),
and at a low sun a stronger, less blue sky and a stronger sun. This part is for the whole game, not only the test area.

What stands on the land takes the same shade: `inLandLight(material)` for plants, props and the airfield's things (each looks its place
up in the horizons), `inCraftLight` for the aircraft (one number a frame, `sunPast`, a walk over the height grid towards the
sun). three.js leaves the shade out of any mesh with `receiveShadow` off, so a mesh without shadows needs it on and the
material's `alone` option, or it glows in the shade. The uniforms behind the shade are in nearly every material and three.js writes each
material's copy when one changes, so `scanFrame` sets them twice a second, not every frame.

## Light

Everything drawn is light until the post chain's tone curve, which is applied once, at the end (`render/tone.js`). One sun above
the air lights both the ground and the sky: `render/sky.js` holds the sky's light in a table, on the same scale as the sun's, so
their ratio is the atmosphere model's (about 9 to 1 on level ground at noon, 1 to 1 at 7° of height). Numbers: `DAYLIGHT` in
`src/data/light.js`.

- **The time of day**: `adaptTo(sun's height)` is how far the eye has opened; the sun and the sky are both multiplied by it.
- **What it looks at**: `render/eye.js` measures the middle of the picture on the GPU into one pixel and moves the whole picture's
  brightness slowly towards it (`EYE`).
- **Shade** is the baked sky (`bakeEnv`): without the sun's disc, most of its blue taken out (as the eye does), and with the light that
  comes back off the ground below the horizon. The hemisphere light is only a little fill.
- **A cloud's shadow** is in the sun's own colour (`sun.colorNode`), so the sky still lights what lies in it.
- **How much haze** lies in front of a thing is `hazeOf(distance)` (`render/sky.js`), one function for the land, the sea, the clouds and
  the mist: `AIR` in `src/data/graphics.js`, `1 - exp(-(near·d + far·d²))`, so the air is already seen a few kilometres off; the plain fog's
  square alone on *Low* (`draw().air`). Red goes a little slower than blue (`AIR.tint`), which turns a far dark slope blue.
- **Haze** is mixed in light by every material's output stage. A material that writes light itself is marked with `asLight()`; one that
  is neither marked nor tone mapped writes the colour it should show (lamps, instruments, spray) and is turned back into light.
  `paintedLight(c)` is a colour picked by eye as the light daylight makes of it; `lightU.uFlat` and `uShade` are what a white level
  ground gives off now, in the sun and in the shade (foam).
- **`envMapIntensity`** counts on every material (three.js reads the scene's number alone; `sky.js` mends that).
- `PAINT` is the aircraft's coat: dull enough that a red wing seen along its top stays red.

## Colour

`render/grade.js` is the camera's grade as one function of the colour (highlights that roll off, greens turned towards yellow
and calmed, warm lights and cool shades: `GRADE` in `src/data/surfaces.js`), worked out once into a 32³ table the post chain
reads with one lookup in place of the old grade's arithmetic. `art/scripts/surfaces/grade_lut.mjs` writes the same table as
the strip Unity takes. Trees: each its own colour from dark and old to yellow and young (`TREE_TINTS`, the same for model and
impostor), scanned bark, and the sun coming through the far side of a leaf (`throughLeaf`, `render/sky.js`).

## World generation and seeding

Everything is seeded; nothing is stored.

- `rng(seed)` (`world/dmath.js`) is a 32-bit mulberry-style generator; `noise`/`fbm` are hash-based value noise
  (the home region's, made deterministic: "World foundation" above).
- `island(k)` builds islands in order and caches them: island *n* draws from `rng(7001 + n × 7919)` for its place
  (the chain turns by `chainYaw`, a running sum, so island *n* depends on all before it), size, hills, strip length
  and heading, wind, and the islets between it and the one before.
- Anything added later draws from its own hashed seed so it doesn't shift what came before: strip surface and slope
  (`rng(imul(n + 1, 0x9E3779B1) ^ …)`), island type (`rng(imul(n + 7, 0x27d4eb2d) ^ …)`), the easy islands
  (`rng(5003 + m × 613)`), each flight's forecast (`forecast(t)`, from the destination, where you are and how many
  deliveries you have made).
- Jobs on offer come from `rng(911 + n × 131 + trips × 977)`: they change after each delivery and are the same on
  a reload.
- Scenery is seeded per island: palms and bushes from the island's own seed in `buildLand`, the strip's buildings
  and lights from `rng(n × 31 + 5)` in `buildRunway`; cloud shapes from `rng(901)`, where they sit (`placeCloud`)
  from `rng(seed × 7 + 3)`, reseeded by each `setWeather`.
- Content (`src/data/`) holds the tables these draws index into: the chance of each island type, the forecast
  tables, the goods. Changing a chance changes which islands get which type; the chain's geography does not move.

## The Quest build and the shared core (github.com/Saavuori/skyrunnerVR)

The native Meta Quest 3 build (`docs/QUEST3_PLAN.md`) is a Unity 6 project in its own repository,
**Saavuori/skyrunnerVR**, which has this repository as a git submodule (`web/`, pinned to a commit). It shares no code
with the web game at run time; it shares the world, the flight model and the content through a contract:

- Its shared core is this repository's world generation (`dmath` to `tilegen` and the deterministic part of `sites`)
  and flight model (`physics.js`, `aero.js`, the simple engine, `spec()`) ported to plain C#.
- **Content:** its `tools/export-data.mjs` writes this repository's `src/data/` to JSON; a check fails when they differ.
- **World: bit-exact.** Its tests rebuild `tests/determinism-probe.js` in C# and compare it with
  `tests/fixtures/determinism.json` (here) value for value, plus a generated cross-check of its own.
- **Flight: within tolerance.** `tests/fixtures/golden-flights.json` (here) holds four flights of the web build's model
  under a scripted pilot (recorded by the VR repository's `tools/record-flights.js`); the C# model replays them
  within 1e-6 m and m/s; `spec()` matches exactly.
- So: a change here that moves the world or the flight model regenerates these fixtures in the same change, and is
  then ported in the VR repository, whose CI checks this repository's latest main once a day.

## Assets

`assets/manifest.json` lists the files made for the game; `src/assets.js` loads them. The loading screen waits for
the required ones for at most the manifest's `wait` (20 s); the rest load after the menu is up. A file that fails
or is late is `null` and the code that wanted it keeps drawing its procedural model. URLs carry the file's version
(`?v=`); the service worker keeps `assets/` in its own cache, cache-first, newest version only, and fetches the
manifest fresh. The loaders (`GLTFLoader` with `DRACOLoader`, `KTX2Loader`, the meshopt decoder) are vendored under
`vendor/addons/` and fetched only when a file needs them. `wantAsset(id)` starts a file that isn't required early.

The aircraft: each has a full model (`aircraft.<id>`, about 5 MB with its textures) and a far one
(`aircraft.<id>.lod1`, about 1.2 MB, no cockpit or upgrade parts). The loading screen waits up to 15 s more for the
models of the aircraft flown; the others load when the player switches to them. Until a model is in (or if it
fails), the procedural plane flies; when it arrives `dressPlane` swaps it in, and the airfields are built again with
the far model as the parked sister ship.

The island scenery (`assets/env/`, about 37 MB: 56 models with LODs, plant impostors, 12 ground texture sets) is all
`lazy` in the manifest: nothing loads it until an island is built, then `world/scenery.js` asks for what that island
needs. The ground switches to the splat material when every ground texture is in; the plants switch from the
procedural palms and bushes only when every plant model and impostor is in (so an island is never half one, half the
other); each airfield is rebuilt once all the airfield models are in; anything else appears when its own model
arrives. Whatever fails stays procedural (`?noenv` turns the scenery off, for comparison). Placement runs one island
per timer tick, off the frame. Draws stay flat however much is placed: the plants are about 10 batches in all, the
props one batch per material of each model in sight (about 30–45 near an airfield and a village).

## The tests on GitHub

`.github/workflows/tests.yml` runs `tests/flight.test.js`, the short check, once a night on `main` (02:37 UTC) and by hand, on a
computer with no graphics card. Nobody waits for it: the pass on the owner's PC decides about a merge. The
repository is public: the jobs may only read, and hold no secrets.

- **Not twice for the same files.** When a run on `main` has passed, its last job leaves an artifact `passed-<tree>` (the
  hash of every file), kept 30 days. A later run of that very tree runs no check: the job "tested" finds the note, and the
  last job is then named "not run again, these files passed before" and links the run that passed. Only a successful run
  of this workflow on `main`, by the clock or by hand, counts; anything else, and the tests run.
- **Frames drawn only when looked at** (`tests/frames.js`). Without a graphics card a picture takes 2 to 4 s, so on the
  pages that step hundreds of frames one is drawn only while the card is free. A check that looks at what drawing does (a
  picture, a count of what is drawn or sent, the card's errors) asks for its frames: `__raf(t, true)`.

- **WebGPU** is drawn by the processor there (SwiftShader). The job installs Mesa's Vulkan driver, without which the page
  has no canvas to draw on.

## Preserve, refactor, replace

**Preserve**
- The flight model (`flight/physics.js`, `flight/aero.js`): validated by the scenario tests in `tests/flight.test.js`
  (take-off distances by surface and slope, stall speeds and wing drop, crosswind touchdowns, trim, engine heat, the
  idle glide ratio, how fast the plane slows with the throttle closed, the top speed, the aircraft's differences).
  Any change needs a flight test.
- The fixed 240 Hz step and the drawn pose between steps.
- Seeded world generation and the rule that new randomness gets its own seed.
- The TSL shading (sky, sea, terrain, clouds, output stage) and the WebGPU renderer.
- The post chain and its tone curve with an exact inverse: materials that set their own display colour (sky, sea,
  clouds, lights) go back to light through the inverse, so the curve gives them their colour again.
- The test harness: the real game in a real browser through `window.__sky`, plus GPU screenshots.
- The save format's rules: versioned, migrated, backed up, never silently lost.

**Refactor**
- `game.js` (284 lines) still mixes the state machine, arrival and pay and the menu (the hangar screen moved to
  `ui/hub.js` and `ops.js`). Split into `game/state.js`, `game/arrive.js` and `ui/menu.js` next.
- `main.js` `frame0` does every per-frame system inline; give scenery systems an `update(dt, camera)` each and keep
  the frame a list.
- The module cycles (`main.js` ↔ `game.js` ↔ `tick.js`) work but make the order of evaluation fragile
  (`world/scanground.js` has to import `game.js` to keep it).
- `window.__sky` is a grab-bag of internals for the tests; give the tests a stable, documented surface.
- `islands.js` builds the chain through a module-level `chainYaw`: generation depends on the order islands are asked
  for. It is always 0, 1, 2… today; make each island's place a function of its index.
- `groundAt(x, z)` takes the highest `landH` of the islands built (`land`), so its answer depends on which islands
  are loaded; it agrees with what is drawn, but streamed terrain (5a-3) should make it a function of the tiles alone.
- Easy islands are numbered `100 + m` inside the chain (`EASY`), so the chain's main islands stop at 99. The IDs
  keep them apart (`home.easy.03`), but `island(k)` still uses the old numbering.

**Replace**

## Technical debt and known limits

- Per-frame systems in `gameTick` (engine spool, gusts, flaps, fuel) still run once per frame with the frame's `dt`,
  not in the fixed step. They are smooth first-order changes, so the frame rate hardly shows, but a flight is
  bit-identical only between frame rates that are whole numbers of steps (30, 40, 48, 60, 80, 120, 240 fps).
- The drawn pose is one physics step (4.2 ms) behind the simulation.
- `persist()` writes the whole slot and rotates its backup on every call (settings toggles, arrivals); cheap at a few
  hundred bytes.
- Shadows: one directional shadow map in a box that follows the plane; there are no cascades.
- Terrain is one mesh per island at a fixed resolution; level of detail is limited to thinning far forests and
  dropping far palm trunks and far airfield detail. The streamed terrain round them has its own levels of detail.
- The streamed tiles meet coarser neighbours with skirts, not stitched edges. Their batch's buffers are made whole for
  the tier's cache (its index too, the same pattern in every slot), and their props are not culled by the view.
- The streamed terrain casts no shadows, and the far sea's shallows over generated banks are the floor's colour, not
  turquoise (the shore map covers the authored islands only).
- Batching merges geometry once (`render/batch.js`); anything that changes visibility under a baked root must
  unbake first and bake again, as `dressPlane` does. A part merged by `bakeSkinned` keeps `visible` (its children, sprites and the disc, still draw) but leaves every layer: test `layers.mask`, not `visible`, to see whether it draws.
- The sun's shadow is one map in a box round the aircraft (55 m each way): the trees and buildings beyond it, and the
  hills, cast none. Cascades (three.js's `CSMShadowNode`, not vendored yet) are the next step for shadows.
- The aircraft models are over the 1 MB budget (about 5 MB each with textures); they load after the menu for the
  aircraft not flown.
- `save.assist` is an accessor over `save.profile` (not stored); new code should read `profile()`.
- Simulation has extension points (`flight/systems.js`) but no systems yet, so it flies as Pilot.
- Most of a frame's CPU time is three.js's own work in `renderer.render()`, per object drawn (`tests/perf.js`
  measures it; `docs/PERFORMANCE.md`). Step 1b merged each airfield's static detail and the plane's
  fixed parts and culls clouds, which cut draw calls by about a third; most of the rest is instanced vegetation, the
  plane's moving parts, shadows and the strip lights.
- `renderer.info` is reset once per animation frame (r188), so the frame-stats readout and `tests/perf.js` count the
  whole frame: the shadow pass (which draws the near scene again), the main view and, when it is redrawn, the shore
  map.
- The tests hijack `requestAnimationFrame` and step frames by hand; the real-time loop is exercised by
  `tests/perf.js` and by playing.

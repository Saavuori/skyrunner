# Sky Runner: notes for contributors and coding agents

Sky Runner is a bush-flying game in the browser: three.js r188 (`vendor/`), drawn with `WebGPURenderer` (WebGPU only: `index.html` looks for it before the game loads, and says so where it is missing), ES modules under `src/`, no build step. `docs/MASTER_PLAN.md` is the product direction, and `docs/MASTER_PLAN_ADDENDUM.md` details its ground operations, map and discovery, missions, cargo, airstrip ownership and fast travel (with the delivery order and the guardrails to keep); `docs/MASTER_PLAN_WORLD.md` is the design for the large procedural world and the optional backend (its section 0 holds the decisions that override the rest); `docs/QUEST3_PLAN.md` is the proposed plan for a native Meta Quest 3 VR version (not adopted yet); `docs/ARCHITECTURE.md` maps the code as it is (keep it current); `docs/ENGINE_DECISION.md` and `docs/PERFORMANCE.md` record the engine choice and the frame-time baseline; `docs/SPEED_AND_QUALITY.md` holds the rules that keep the game fast and nothing changing in view (read it before touching anything drawn); `AGENTS.md` says how a change gets to the players, and `docs/DEVELOPMENT_MANAGER.md` how the agent that leads the work turns the owner's wishes into briefs and checks the results; `README.md` describes the game as it is for players; `ROADMAP.md` records what each round of work did.

## Rules

- Keep the game playable at every step, and keep old saves working (migrate them, never drop them). A change to the save's fields bumps `VERSION` in `src/save.js` and adds a step to `MIGRATE`, with a test.
- Content (aircraft, upgrades, missions, islands, weather) is plain data in `src/data/`, each module with a `VERSION`. Change numbers there, not in the code, and keep `src/data/validate.js` checking whatever you add.
- Physics gives the same result at any frame rate. Every change to the flight model comes with a flight test.
- Shaders are written in TSL (three.js's node language), for WebGPU. There is no WebGL fallback.
- No runtime dependencies on other sites (the fonts are the one exception). A future backend is opt-in: the game must work fully offline without it.
- World generation is deterministic across browsers: anything that affects geography, IDs, placement or physics uses integer hashing and the project's own maths, not `Math.sin`/`exp`/`pow`, and never GPU-computed heights. Libraries are vendored from npm into `vendor/` (three.js add-ons in `vendor/addons/`, imported as `three/addons/…`; see `vendor/addons/README.md`). Assets live in `assets/` and are made here (Blender, scripts), not downloaded (the one exception, agreed with the owner: CC0 surface scans from Poly Haven, with source and licence recorded); list each in `assets/manifest.json` with a version, and keep the procedural model as the fallback when it fails to load.
- Graphics have four tiers, *Low* (phones) to *Ultra*, in `src/data/graphics.js`, asked for through `src/render/tier.js` only (`tier`, `draw`, `tierOf`), never from `save.gfx`. The other tables in `src/data/` keep two entries, `high` and `balanced` (Low): the headset game copies them. Measure (Frame stats, `?stats`, which shows the GPU's time) before adding an expensive effect, and give it a tier.
- Every change to the game that is merged (not documents or tests alone) raises `BUILD` in `src/version.js` by one (with its date and a few words on what is new: players see them) and `CACHE` in `sw.js` to the same number; the tests check both. Tell the user the number.
- When you add a module or an asset the game needs offline, add it to `sw.js` (CORE for modules; assets may be cached at runtime). The tests check that every module is listed.
- Write the README for players (what the game does and how to play it), and the ROADMAP for what changed.
- Nothing slow on the main thread: pictures are gone through in workers (`pix`, `src/render/pixels.js`), big ones sent with `toCard`, and a material already in view gets a new look through `built` or `remade` (`src/render/engine.js`), never by `needsUpdate` alone.
- Other modules can read a module's `export let` variables but not assign them: give them setters.

## Checking your work

Playwright is not in the repo. Point Node at an installed copy whose browsers are present, for example:

```
export NODE_PATH="C:/Users/samps/AppData/Local/skyrunner-tools/node_modules"   # Playwright 1.66 (browsers: npx playwright install chromium chromium-headless-shell)
node tests/flight.test.js            # the flight model, game logic, saves, assets, add-ons, headless, on WebGPU (tests/browser.js: the installed Chrome on the real GPU here, SwiftShader's Vulkan driver on GitHub); all must pass
node tests/flight.test.js --part 2/7 --out <dir>/part-2.json   # one of its seven parts (tests/parts.js says what is in each): before a merge run all seven, two at a time, then
node tests/parts.js <dir>            # checks that together they were the whole suite and passed
node tests/flight.test.js --only cover,webgpu   # some sections alone (the names are in tests/parts.js), while working
node tests/solids.test.js --gpu      # while working, the small suites by themselves: also free, sights, sealife (no --gpu)
node tests/shots.js <outDir>         # screenshots of fixed scenes on the real GPU (installed Chrome, WebGPU)
node tests/shots.js <outDir> --gfx=low --only=232-blank-valley,06-low-sea   # on another tier (low, medium, high, ultra), and only these scenes (whole names: SCENES in the file)
node tests/steady.js                 # each tree's size and brightness with distance, model and picture (docs/SPEED_AND_QUALITY.md)
node tests/perf.js                   # real-time frame and GPU times, draw calls and triangles on the real GPU (docs/PERFORMANCE.md)
```

**Which tests a change needs.** While working, only the sections of what you change; what has passed is not run again until something it tests changes. The full suite once before a merge, on what will be merged, and not again after it.
- Documents alone: none.
- Pictures and looks (`src/render/`, shaders, assets, style): `scenery,cover,balanced,webgpu,cameras`, and shots of the scenes that changed (`steady.js` for trees, `perf.js` for speed).
- Flight (flight model, aircraft, upgrades, weather): `flight,islands,controls,sea,solids,challenges,records,free`.
- World (`src/world/`, island and geography data): `content,world,planet,stream,settlements,epic,sights,solids`.
- Menus, saves, the full game: `saves,menu,hub,deliveries,bases,map,phone,free`.
- The aircraft models or `src/plane/`: `aircraft,nomodels`.
- `game.js`, `main.js`, `tick.js`, `vendor/`, or in doubt: all of it.

`tests/flight.test.js` does not run again what has already passed on exactly the same files (documents aside), browser and Playwright: it says so in one line and writes its `--out` file as before. `--again` runs it anyway; on GitHub it always runs.

The glTF test fixtures are made by `tests/fixtures/make-fixtures.js`, whose header lists the npm tools it needs (install them outside the repo).

`tests/shots.js` holds the render loop and steps it with fixed frames, so its shots are repeatable. Open the PNGs and look at them: a change to how the game looks is not done until the shots show it working on the tiers it touches with no page errors. Add a scene there when you add something worth seeing. `window.__sky` exposes the game's state and functions to the tests; extend it rather than reaching into modules some other way. `window.__sky.ready` resolves once the loading screen is done (required assets in, failed or late). The tests hold `requestAnimationFrame`, so give every `waitForFunction` on a game page `polling: <ms>`: Playwright's default re-checks on animation frames and never re-checks there.

## Layout

- `src/util.js`; `src/save.js` (slots, versions, migrations, backups, export and import); `src/progress.js` (the live save, and `spec()`: aircraft plus upgrades to flight numbers); `src/assets.js` (the asset manifest and loaders)
- `src/data/` content: aircraft, upgrades, missions, islands, weather, the world (seed and generator version), and `validate.js`
- `src/world/` islands and strips, jobs and missions, terrain, vegetation, airfields, beacons, weather, time of day; `dmath.js` (deterministic maths, hashes, named random streams, noise: use it for anything that shapes the world), `planet.js` (cube-sphere tile IDs and flat local frames), `ids.js` (stable place IDs), `geo.js` (the planet's plates, continents, mountains and seas), `grid.js` (a level of tiles as one grid), `climate.js` (temperature, wind, rain), `drainage.js` (basins, rivers, lakes), `geoworker.js` (those in a Web Worker); their numbers are in `src/data/geo.js`
- the streamed terrain (`src/world/`): `height.js` (the generated ground's height and the surface the wheels meet), `tilegen.js` (one terrain tile; `tileworker.js` runs it in a Web Worker), `stream.js` (which tiles, made where, kept how long, drawn how), `origin.js` (the floating origin: the flat frame the game runs in; `reanchor` in `main.js` moves everything into a new one); `src/render/curve.js` (the planet's curve, drawn); their numbers are in `src/data/terrain.js`
- the sea: `src/data/sea.js` (the waves' and the floats' numbers), `src/world/waves.js` (the wave model: pure, deterministic; drawn, ridden and heard from it), `src/world/seastate.js` (the live sea state the flight model and the shader read)
- `src/render/` renderer, sky, sea, effects, quality settings
- `src/plane/` the aircraft model and upgrade parts
- `src/flight/physics.js` the flight model (fixed 240 Hz steps, run from `src/tick.js`)
- `src/ui/` hangar, cockpit panel, input, approach map, HUD, frame stats; `geomap.js` is the developer's world map (`?geo`)
- `src/game.js` menus, take-off, arrival, crashes; `src/tick.js` per-frame logic; `src/main.js` the render loop
- The native Quest 3 build (Unity 6) and the shared C# core live in their own repository, github.com/Saavuori/skyrunnerVR,
  which has this one as a submodule. It holds the C# port to `tests/fixtures/determinism.json` and
  `tests/fixtures/golden-flights.json` (kept here) and to `src/data/`; a change to the world, the flight model or
  `src/data/` should be ported there (its CI checks this repository's latest main every day)

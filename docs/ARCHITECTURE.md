# Sky Runner: architecture

How the game is put together today (Sky Runner 2.0, step 1a). Written from the code; keep it in step with the code
when either changes. The master plan (docs/MASTER_PLAN.md) says where this is going; this file says where it is.

## In one paragraph

A static web page: `index.html`, `style.css`, ES modules under `src/`, three.js r187 under `vendor/` (resolved by an
import map), a service worker (`sw.js`) for offline play. No build step, no runtime dependencies on other sites
except the fonts. Rendering is three.js's `WebGPURenderer`, which draws through WebGPU where the browser has it and
falls back to WebGL 2 otherwise; every material is a node material and every custom shader is TSL, so the same shaders
run on both. The flight model is a rigid body stepped at a fixed 240 Hz. The world is a chain of procedurally
generated islands built from seeded random numbers, so it is the same for everyone and nothing about it is stored.
Progress lives in `localStorage`, in three versioned save slots.

## Module map

Sizes are lines, to show where the weight is. `src/` has 37 modules, about 3,700 lines.

| Area | Module | What it does |
| --- | --- | --- |
| Start-up | `main.js` (179) | The render loop (`frame`), the cameras, per-frame scenery updates (sky, sea, shadows, clouds, beams, PAPI), the loading screen and `window.__sky`, the hook the tests drive the game through. Imported first; imports everything. |
| | `util.js` (15) | `$`, vector aliases, `clamp`, `smooth`, value noise, `fbm`, the seeded `rng`. |
| Game flow | `game.js` (349) | The state machine (below), spawning on a strip, arrival and pay, crashes, the hangar screen's contents and buttons, the menu (settings, save slots, export and import), the service-worker registration. |
| | `tick.js` (117) | The per-frame game logic in flight: the fixed physics step and the drawn pose between steps, engine spool and heat, clock, flaps, gusts and thermals, fuel, take-off and landing measurement, touchdowns, hints. |
| | `replay.js` (69) | The 30 s flight recorder (20 Hz ring buffer) and its playback with a ghost plane and a long lens. |
| Flight | `flight/physics.js` (188) | The flight state `st`, wheels, wind on the runway, the rigid-body step `physics(dt, controls)`, mission effects in flight (passenger comfort, the examiner's engine cut). |
| Save | `save.js` (142) | Save slots, versions and migrations, backup and recovery, export and import. Pure: no DOM, no three.js. |
| | `progress.js` (39) | The live save (`save`, `persist`), and `spec()`, which turns the aircraft and its upgrades into the flight numbers `SP` and `MASS`. |
| Content | `data/aircraft.js`, `upgrades.js`, `missions.js`, `islands.js`, `weather.js` | Plain data with a `VERSION` each: the aircraft, upgrades (prices, effects, looks), cargo, mission kinds and pay, island names and types, strip surfaces, weather profiles and forecast chances. |
| | `data/validate.js` (142) | Checks all of the above (ranges, ids, chance tables, cross-references); the tests run it. |
| Assets | `assets.js` (90) | Reads `assets/manifest.json`, loads models and textures (glTF with Draco, meshopt and KTX2; WebP), drives the loading screen, never blocks the game. |
| World | `world/islands.js` (134) | The island chain: `island(k)`, island types, the easy islands, runway geometry helpers, the height function `landH`. |
| | `world/jobs.js` (71) | Jobs and missions on offer, speeds for a mass (`stallV`, `rotateKt`, `approachKt`), take-off estimates, surfaces, `groundAt`, the list of built islands `land`. |
| | `world/terrain.js` (46) | The ground material: colour by height, slope and moisture, detail texture. |
| | `world/vegetation.js` (130) | Builds an island's mesh, palms, bushes and forests (instanced), and thins far forests each frame. |
| | `world/airfield.js` (196) | Runways, markings, lights, buildings, windsocks; `refreshLand` builds the islands near you and drops the rest. |
| | `world/beacons.js` (82) | Which end to land on and take off from, the gold beams and the lead-in lights to the next strip. |
| | `world/weather.js` (157) | Cumulus clouds, the per-flight forecast, showers (cells, shafts, rain). |
| | `world/daytime.js` (131) | The clock, sun and moon, sky colours, night lighting, rain and air movement at a point (`airAt`). |
| Rendering | `render/graphics.js` (89) | The renderer (`await renderer.init()` at import), scene, camera, colour helpers, light units. |
| | `render/sky.js` (107) | Sky dome, the shared sky and haze functions, the material output stage (tone mapping, sRGB, haze, cloud shadows) that every lit material uses, the sun and fill light. |
| | `render/sea.js` (97) | The sea shader and the shore map (an orthographic height render around the camera). |
| | `render/effects.js` (34) | Smoke, fire, spray particles. |
| | `render/quality.js` (32) | The High and Balanced settings and the adaptive resolution. |
| Aircraft | `plane/model.js` (218) | The procedural aircraft: lofted fuselage, aerofoil wings, control surfaces, gear, props, cockpit. |
| | `plane/upgrades.js` (82) | What each upgrade level looks like on the plane (`dressPlane`). |
| Interface | `ui/input.js` (115), `ui/hud.js` (79), `ui/map.js` (39), `ui/panel.js` (77), `ui/hangar.js` (216), `ui/stats.js` (26) | Touch stick, throttle and rudder, keyboard; the HUD; the approach map; the cockpit instrument panel (canvas); the hangar scene and its camera; the frame-stats readout. |
| | `audio.js` (48) | Engine, stall horn, rain and wind from oscillators and noise: no sound files. |

The modules import each other freely, including in cycles (`game.js` ↔ `tick.js` ↔ `flight/physics.js`, `main.js`
↔ `game.js`). That works because nothing in a cycle is used while the modules are still being evaluated, only later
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
  │                                   │ └─stopped on a strip: arrive()──► hangar ──Take off──► fly
  │                                   │                                    └──replay──► replay ──► hangar
  └── (page load)
```

- **menu**: the title card over the home strip, the camera circling the plane. Nothing is simulated.
- **fly**: `gameTick` runs every frame; the HUD is up.
- **paused**: nothing runs; the pause card has the settings, Back to last airstrip, Main menu, and Reset progress.
- **crashed**: the wreck burns; the plane is hidden.
- **hangar**: a scene of its own (`ui/hangar.js`) with the plane under work lights; `main.js` hands the whole frame
  to `hangarFrame`.
- **replay**: the recorder plays back on a ghost plane; it returns to the state it came from.

The panels (`pLoad`, `pMenu`, `pHangar`, `pCrash`, `pPause`) are switched by `show(id)`, which also hides the HUD
whenever a panel is up.

## A frame

`renderer.setAnimationLoop(frame)` calls `frame(now)` once per display frame:

1. `dt` = time since the last frame, capped at 50 ms (a stall doesn't become a teleport).
2. **fly**: `gameTick(dt)`:
   - read the controls (keys, touch stick, assists);
   - **physics in fixed steps**: `stepAcc += dt × 240`; run `floor(stepAcc)` steps of exactly 1/240 s, keeping the
     pose before each step; the remainder carries to the next frame;
   - the per-frame systems with `dt`: engine spool and cylinder-head temperature, the clock, mission timers, flaps and
     spoilers, gusts and the weather's air, fuel, take-off and landing measurement, touchdown detection and the
     jolt, arrival.
   - then `recTick(dt)` records the replay, `adaptQuality(dt)` adjusts the resolution.
3. **hangar**: `hangarFrame(dt)` and nothing else.
4. The **drawn pose**: in flight (and paused) the plane is drawn between its last two physics steps,
   `lerp/slerp(previous, current, stepAcc)`, so it moves evenly even when one frame holds one step and the next two;
   a jump of more than 30 m in a step is a teleport and is drawn at once. The plane, both cameras and the shadow box
   follow the drawn pose; the HUD and instruments read the physics state.
5. Propeller blur, strobes, control surfaces, gear legs and windsocks from the state.
6. The camera: menu orbit, cockpit (fixed to the airframe), or chase (direction smoothed over ~0.3 s, height over
   ~0.15 s, kept above the ground); a touchdown shakes it.
7. Scenery that follows the camera: sky dome, sea, shore map (redrawn after 1 km), the sun's shadow box (14 m ahead
   of the plane along the view), clouds drifting and wrapping at 7.2 km, the weather, cloud-shadow uniforms, the
   beams and lead-in lights, the PAPI, particles, forest thinning.
8. HUD, then `renderer.render(scene, camera)`.
9. `statsFrame` (the ?stats readout) and, when a test asks, a per-frame log (`__sky.PERF.log`).

## Save

`save.js` and `progress.js`. In `localStorage`:

| Key | Holds |
| --- | --- |
| `skyrunner-v2` | `{ version, slot, invert, assist, hand, gfx, renderer, stats }`: the settings (shared by all slots) and the slot in use |
| `skyrunner-v2-slot0` … `slot2` | `{ version: 2, savedAt, coins, up, at, max, job, trips, best, clock, seen, plane, owned }` |
| `skyrunner-v2-slotN.bak` | the slot as it was before its last write, if it was good then |
| `skyrunner-v2-slotN.bad` | the raw text of a slot that couldn't be read |
| `skyrunner-islands-v1` | the version-1 save (one game, settings mixed in). Moved into slot 1 on the first start with slots, then left alone so an older copy of the game still finds it. |

In memory `save` is one object, the slot's game plus the settings, exactly as before slots; `persist()` splits it on
the way out. Reading a slot: parse, `migrate` (version 1 → 2 adds `version` and `savedAt`; future versions add a step
each), `normalize` (fill in what is missing from `DEF`, keep unknown fields), `problems` (types and ranges). A slot
that fails is replaced by its backup (or a new game), its text is kept as `.bad`, and the menu says what happened. A
save written by a newer version is read but never written back. Export writes the slot's game as
`{ game: "skyrunner", kind: "save", version: 2, exported, save }`; import takes that or a bare version-1 save, checks
it the same way, and asks before replacing a slot that has a game in it (the replaced game stays as the backup).

Nothing about the world is saved: islands come from seeds. A save is a few hundred bytes.

## World generation and seeding

Everything is seeded; nothing is stored.

- `rng(seed)` (`util.js`) is a 32-bit mulberry-style generator; `noise`/`fbm` are hash-based value noise.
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
  and lights from `rng(n × 31 + 5)` in `buildRunway`; cloud shapes from `rng(901)`. Where the clouds sit
  (`placeCloud`) uses `Math.random` and is the one thing that differs between runs.
- Content (`src/data/`) holds the tables these draws index into: the chance of each island type, the forecast
  tables, the goods. Changing a chance changes which islands get which type; the chain's geography does not move.

## Assets

`assets/manifest.json` lists the files made for the game; `src/assets.js` loads them. The loading screen waits for
the required ones for at most the manifest's `wait` (20 s); the rest load after the menu is up. A file that fails
or is late is `null` and the code that wanted it keeps drawing its procedural model. URLs carry the file's version
(`?v=`); the service worker keeps `assets/` in its own cache, cache-first, newest version only, and fetches the
manifest fresh. The loaders (`GLTFLoader` with `DRACOLoader`, `KTX2Loader`, the meshopt decoder) are vendored under
`vendor/addons/` and fetched only when a file needs them. The shipped manifest is empty: no part of the game uses a
loaded model yet.

## Preserve, refactor, replace

**Preserve**
- The flight model (`flight/physics.js`): validated by the scenario tests in `tests/flight.test.js` (take-off
  distances by surface and slope, stall speeds and wing drop, crosswind touchdowns, trim, engine heat, the aircraft's
  differences). Any change needs a flight test.
- The fixed 240 Hz step and the drawn pose between steps.
- Seeded world generation and the rule that new randomness gets its own seed.
- The TSL shading (sky, sea, terrain, clouds, output stage) and the WebGPU-with-WebGL-fallback renderer.
- The test harness: the real game in a real browser through `window.__sky`, plus GPU screenshots.
- The save format's rules: versioned, migrated, backed up, never silently lost.

**Refactor**
- `game.js` (349 lines) mixes the state machine, arrival and pay, the hangar screen and the menu. Split into
  `game/state.js`, `game/arrive.js`, `ui/menu.js` and `ui/hangarScreen.js` before more screens arrive.
- `main.js` `frame0` does every per-frame system inline; give scenery systems an `update(dt, camera)` each and keep
  the frame a list.
- The module cycles (`main.js` ↔ `game.js` ↔ `tick.js` ↔ `physics.js`) work but make the order of evaluation
  fragile; flight logic shouldn't import the game flow (`physics.js` calls `crash()` and `flash()` directly).
- `window.__sky` is a grab-bag of internals for the tests; give the tests a stable, documented surface.
- `islands.js` builds the chain through a module-level `chainYaw`: generation depends on the order islands are asked
  for. It is always 0, 1, 2… today; make each island's place a function of its index.

**Replace**
- The procedural aircraft (`plane/model.js`) with authored glTF models through the asset system, keeping the
  procedural one as the fallback.
- The material output stage that tone maps inside every material: move tone mapping, haze and sRGB to a post chain
  (`RenderPipeline`) so bloom, GTAO and anti-aliasing can work on linear HDR colour.
- `Math.random` cloud placement, with seeded placement, so screenshots and replays repeat exactly.

## Technical debt and known limits

- Per-frame systems in `gameTick` (engine spool, gusts, flaps, fuel) still run once per frame with the frame's `dt`,
  not in the fixed step. They are smooth first-order changes, so the frame rate hardly shows, but a flight is
  bit-identical only between frame rates that are whole numbers of steps (30, 40, 48, 60, 80, 120, 240 fps).
- The drawn pose is one physics step (4.2 ms) behind the simulation.
- `persist()` writes the whole slot and rotates its backup on every call (settings toggles, arrivals); cheap at a few
  hundred bytes.
- Shadows: one directional shadow map in a box that follows the plane; there are no cascades.
- Terrain is one mesh per island at a fixed resolution; there is no level of detail beyond thinning far forests.
- Most of a frame's CPU time is three.js's own work in `renderer.render()`, per object drawn (`tests/perf.js`
  measures it; `docs/PERFORMANCE.md`). Each airfield is a few dozen separate meshes (strip, paint, lights, hangar,
  terminal, tank, windsock); palms, bushes, edge lights and markers are instanced. Fewer draw calls is the first
  performance lever.
- `renderer.info` is reset once per animation frame (r187), so the frame-stats readout and `tests/perf.js` count the
  whole frame: the shadow pass (which draws the near scene again), the main view and, when it is redrawn, the shore
  map.
- The tests hijack `requestAnimationFrame` and step frames by hand; the real-time loop is exercised by
  `tests/perf.js` and by playing.

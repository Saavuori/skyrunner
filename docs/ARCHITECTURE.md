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

Sizes are lines, to show where the weight is. `src/` has 58 modules, about 6,500 lines.

| Area | Module | What it does |
| --- | --- | --- |
| Start-up | `main.js` (181) | The render loop (`frame`), which camera runs when, per-frame scenery updates (sky, sea, shadows, clouds, beams, PAPI), the loading screen and `window.__sky`, the hook the tests drive the game through. Imported first; imports everything. |
| | `util.js` (15) | `$`, vector aliases, `clamp`, `smooth`, value noise, `fbm`, the seeded `rng`. |
| Game flow | `game.js` (349) | The state machine (below), spawning on a strip, arrival and pay, crashes, the hangar screen's contents and buttons, the menu (settings, save slots, export and import), the service-worker registration. |
| | `tick.js` (117) | The per-frame game logic in flight: the fixed physics step and the drawn pose between steps, the engine model and systems the control profile asks for, clock, flaps, gusts and thermals, fuel, take-off and landing measurement, touchdowns, hints. |
| | `replay.js` (78) | The 30 s flight recorder (20 Hz ring buffer) and its playback with a ghost plane (batched like the plane), filmed by the director in `render/cameras.js`. |
| Flight | `flight/physics.js` (188) | The flight state `st`, wheels, wind on the runway, the rigid-body step `physics(dt, controls)` (P-factor, wing drop and how sharply lift breaks past the stall come from the control profile), mission effects in flight (passenger comfort, the examiner's engine cut). |
| | `flight/systems.js` (37) | Extension points for Simulation: `ENGINES` (engine models: `simple`; `managed` is simple until engine management lands) and `SYSTEMS` (`registerSystem({ id, reset, tick })`), run each frame by `tick.js` for the systems the profile lists. |
| Save | `save.js` (175) | Save slots, versions and migrations (the assists switch became the control profile in version 3; `withAssist` keeps `save.assist` working on top of it), backup and recovery, export and import. Pure: no DOM, no three.js. |
| | `progress.js` (42) | The live save (`save`, `persist`), `profile()` (the control profile in use), and `spec()`, which turns the aircraft and its upgrades into the flight numbers `SP` and `MASS`. |
| Content | `data/aircraft.js`, `upgrades.js`, `missions.js`, `islands.js`, `weather.js`, `profiles.js`, `scenery.js` | Plain data with a `VERSION` each: the aircraft, upgrades (prices, effects, looks), cargo, mission kinds and pay, island names and types, strip surfaces, weather profiles and forecast chances, the island scenery's rules (`scenery.js`: every env model, the ground sets per island type, where plants, rocks, villages, boats and landmarks go, the airfield layout, and each graphics tier's distances), and the control profiles (Arcade, Pilot, Simulation: coordinated rudder, turn coordinator, de-crab, auto-trim, P-factor, wing drop, stall break, engine model, systems). |
| | `data/validate.js` (235) | Checks all of the above (ranges, ids, chance tables, cross-references); the tests run it. |
| Assets | `assets.js` (90) | Reads `assets/manifest.json`, loads models and textures (glTF with Draco, meshopt and KTX2; WebP), drives the loading screen, never blocks the game. |
| World | `world/islands.js` (134) | The island chain: `island(k)`, island types, the easy islands, runway geometry helpers, the height function `landH`. |
| | `world/jobs.js` (71) | Jobs and missions on offer, speeds for a mass (`stallV`, `rotateKt`, `approachKt`), take-off estimates, surfaces, `groundAt`, the list of built islands `land`. |
| | `world/terrain.js` (46) | The procedural ground material (the fallback): colour by height, slope and moisture, detail texture. |
| | `world/ground.js` (199) | The splatted ground: `splatWeights` (six slots: sand, wet sand, grass, forest floor, rock, dirt, by height, slope, moisture and the strip) baked into each terrain vertex; the Blender ground sets (`assets/env/textures`) packed into two texture arrays (colour with AO and roughness, normals); `groundMaterial(type)` (TSL: island-local UVs, height-blended weights, the macro variation map, a noise grain a few metres across that keeps the near ground from going smooth; on High the sets sampled a little sharper close up, a second 7.3× scale mixed half-way in far off, crisper seams and normal maps); the strips' asphalt, concrete and gravel (`stripMaps`). Which file each map comes from is settled by `groundTexId`: on Balanced the half-size `_512` ones the manifest lists (and no normal maps), so a phone neither downloads nor shrinks the 1024² files (`groundFiles()` for the tests). |
| | `world/scenery.js` (221) | The island scenery's conductor: when an island's terrain is built (`sceneryAdd`, from `vegetation.js`) it waits until the camera comes within the tier's plant distance of its shore (looked at every 200 m moved), then queues the island and places its scenery between frames, asks for the models it needs (lazy manifest entries), swaps the ground material when the textures are in, starts the plants when every plant model and impostor is in, rebuilds the airfields when their models are in (`onAirfieldModels`), bobs the boats, and drops it all with the island. `sceneryReady(ms, all)` (all: place every island now), `sceneryState()` and `plantMatch()` (each plant as model and impostor side by side, mean colour and cover) for the tests. |
| | `world/scatter.js` (229) | Placement, pure (no three.js): the island's height grid with a distance-to-shore field (`makeGrid`), plants and rocks by the rules in `data/scenery.js` (a jittered grid per rule, clumped by noise, off the strips, out of every approach's 2° obstacle slope, clear of buildings), villages along gentle coast with a jetty, boats, canoes and a lighthouse, and landmarks by island type. Seeded from the island's own hash, so the same every visit. |
| | `world/envkit.js` (140) | Takes a Blender model apart once into a kit: geometry per level of detail and material (merged, plain floats, RGBA colours), moving parts (the windsock's sock) in their own frame, named anchors; the plants share their materials across files. Foliage cut-outs get `keepCover`: an opacity node that scales the alpha up by a quarter per mip level down, so leaves and fronds do not erode to nothing far away (the renderer copies node properties from plain materials onto the node materials it makes). |
| | `world/flora.js` (284) | Every plant of every built island in one set of `BatchedMesh`es: per material, a near band (full model, casting shadows on High) and a middle band (decimated model; the palms keep their full model, out to the tier's `whole` distance, since their decimated fronds break up into bare trunks), refilled from a 64 m cell grid whenever the camera moves 8 m; beyond, one instanced quad per plant showing its impostor (front or side picture by the view angle, in a texture array, each picture's plain albedo scaled by its gain in `data/scenery.js` so it matches the lit model; on High lit by the impostors' own normal pictures, so a far crown is rounded and sunlit on one side, on Balanced by one normal leaning up, with its own gains), thinned with distance like the old forests. Nine draws for all the plants in view, plus one. The foliage's alpha test keeps its coverage far off (`keepCover` in `envkit.js`). `impostorProbe` draws one impostor alone for `plantMatch` (`world/scenery.js`), which the tests use to hold each impostor to its model's colour and size. |
| | `world/props.js` (271) | Everything else from `assets/env/` (airfield buildings, PAPI housings, edge-light fittings, houses, boats, rocks, landmarks): one `BatchedMesh` per material of each model for all its copies, full model near, decimated further, nothing beyond the tier's far distance; each batch culled by a sphere round its live copies, and casting shadows only with a copy within 220 m. On Balanced (`props.atlas`) the baked maps of every opaque prop material go into one texture-array atlas (colour and metalness, normal, roughness and occlusion), so all those props share a few batches (one per side and shadow setting) instead of one per material; moving copies (boats, the sock) updated each frame; lamp materials brighten at dusk. |
| | `world/vegetation.js` (152) | Builds an island's mesh (with its splat weights) and the procedural palms, bushes and forests (instanced; hidden once the Blender plants are in), then hands the island to `world/scenery.js`; each frame thins far forests, drops palm trunks past 2.5 km and an airfield's detail group past 7 km (High) or 5 km (Balanced). |
| | `world/airfield.js` (291) | Runways, markings, lights, buildings, windsocks, the parked sister plane (the Blender hangar, terminal, tower, fuel tank, windsock, PAPI housings and edge-light fittings as props once loaded, the procedural ones until then; the strips are built again when the models arrive); the strip and its lights in one group, everything else in a `detail` group that is merged (`render/batch.js`) and dropped far away; PAPI and threshold bulbs instanced. `refreshLand` builds the islands near you and drops the rest. |
| | `world/beacons.js` (82) | Which end to land on and take off from, the gold beams and the lead-in lights to the next strip. |
| | `world/weather.js` (160) | Cumulus clouds (frustum-culled, with bounds padded by the largest puff), the per-flight forecast, showers (cells, shafts, rain). |
| | `world/daytime.js` (131) | The clock, sun and moon, sky colours, night lighting, rain and air movement at a point (`airAt`). |
| Rendering | `render/graphics.js` (89) | The renderer (`await renderer.init()` at import), scene, camera, colour helpers, light units. |
| | `render/sky.js` (107) | Sky dome, the shared sky and haze functions, the material output stage (haze and cloud shadows in display colours, then back to linear light for the post chain; the whole tone mapping only when drawing straight to the screen), the sun and fill light. |
| | `render/tone.js` | The tone curve (Khronos PBR Neutral) with its exact inverse, and the exposure (`toneMappingExposure` × `EXPOSURE.base`). |
| | `render/post.js` | The post chain (`RenderPipeline`): scene pass in half floats, GTAO, TRAA, sun glare, bloom, tone curve, colour grade, vignette, sRGB, SMAA or FXAA. Each effect has a tier (`FX`) and a setting (`save.fx`); `drawFrame(scene, camera)` draws every frame, falling back to drawing direct if the chain fails. |
| | `render/sea.js` (106) | The sea shader (ripples, glint, turquoise shallows by depth, the waterline's foam line, surf) and the shore map (an orthographic height render around the camera). |
| | `render/effects.js` (34) | Smoke, fire, spray particles. |
| | `render/quality.js` (32) | The High and Balanced settings and the adaptive resolution. |
| | `render/cameras.js` (289) | Every view: chase, cockpit, wing, tail, nose, orbit, landing (a long lens beside the destination strip within 4 km); free-look by drag or the gamepad's right stick, springing back; sway under g, shake in turbulence, the stall buffet and rough strips, the touchdown jolt (scaled by *Camera motion*); the menu circle; the replay director (`directorStart/Frame/Next`), which plans seeded cuts between angles and ends on the long lens. |
| | `render/batch.js` (146) | Static batching: `bake(root)` merges every visible, non-moving mesh under root per material and shadow setting and hides the originals; `bakeSkinned(root)` merges every mesh, moving or not, per material into one `SkinnedMesh` whose bones are the parts that move (each vertex bound to its nearest moving ancestor, so the GPU moves the controls, propeller and gear), taking the originals off every layer so their children still draw; `unbake`, `cloneBaked`. `bakeSkinned` draws the plane (about 8 objects instead of 25), `bake` the replay ghost and each airfield's detail. |
| Aircraft | `plane/model.js` (218) | The procedural aircraft under `proc` (the fallback): lofted fuselage, aerofoil wings, control surfaces, gear, props, cockpit. |
| | `plane/rig.js` | An authored aircraft model (`assets/aircraft/*.glb`) by its node names (`assets/aircraft/README.md`): control surfaces, propellers with blade sets and blur discs, gear legs and wheels, light anchors with glows, the cockpit panel showing the instruments, glass, upgrade parts (`dressRig`), the pose of the moving parts (`poseRig`). |
| | `plane/aircraft.js` | Which model the plane draws (`useModel`): the authored one once loaded, else the procedural one; `poseAircraft`, the cockpit, the replay's ghost (full model near, far model beyond 140 m) and the parked sister ship (far model). |
| | `plane/upgrades.js` (90) | What each upgrade level looks like on the plane (`dressPlane`: unbake, dress the authored model or the procedural one, merge it again with `bakeSkinned`). |
| Interface | `ui/input.js` (147), `ui/hud.js` (81), `ui/map.js` (39), `ui/panel.js` (77), `ui/hangar.js` (216), `ui/stats.js` (26) | Touch stick, throttle and rudder, keyboard, the gamepad and tilt mixed into the controls with the control profile's help; the HUD; the approach map; the cockpit instrument panel (canvas); the hangar scene and its camera; the frame-stats readout. |
| | `ui/settings.js` (120), `ui/layout.js` (97), `ui/curves.js` (22), `ui/gamepad.js` (44), `ui/tilt.js` (41), `ui/haptics.js` (21) | The settings screen (tabs Flying, Controls, Touch, Gamepad, Graphics); the touch-layout editor (per orientation and stick side); the input curve (dead zone, expo, sensitivity; pure); the Gamepad API with the standard mapping and edge-detected buttons; tilt steering (DeviceOrientation, iOS permission, calibration); vibration with rate limits. |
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
   - read the controls (keys, touch stick, gamepad, tilt, each through the curve; then the profile's help: coordinated rudder, turn coordinator, de-crab, auto-trim);
   - **physics in fixed steps**: `stepAcc += dt × 240`; run `floor(stepAcc)` steps of exactly 1/240 s, keeping the
     pose before each step; the remainder carries to the next frame;
   - the per-frame systems with `dt`: the profile's engine model (`ENGINES[profile.engine]`: spool and cylinder-head temperature) and its systems, the clock, mission timers, flaps and
     spoilers, gusts and the weather's air, fuel, take-off and landing measurement, touchdown detection and the
     jolt, arrival.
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
   of the plane along the view), clouds drifting and wrapping at 7.2 km, the weather, cloud-shadow uniforms, the
   beams and lead-in lights, the PAPI, particles, forest thinning, and `sceneryFrame` (`world/scenery.js`): which plants
   are models and which impostors, the props' levels of detail (both only after the camera has moved 8 m), the boats
   bobbing, the windsock's sock.
8. HUD, then `drawFrame(scene, camera)` (`render/post.js`): the scene into a half-float target in linear light, then
   the post chain to the screen. The hangar draws its own scene the same way, with its own pipeline (SMAA: TRAA's
   jitter would undo the hangar's view offset).
9. `statsFrame` (the ?stats readout) and, when a test asks, a per-frame log (`__sky.PERF.log`).

## Save

`save.js` and `progress.js`. In `localStorage`:

| Key | Holds |
| --- | --- |
| `skyrunner-v2` | `{ version: 3, slot, invert, profile, hand, input, camera, gfx, renderer, stats }`: the settings (shared by all slots) and the slot in use. `input` = `{ sens, expo, dead, padDead, tilt, tiltCal, tiltSens, haptics, layout }`, with `layout` keyed by `landscape-right`, `portrait-left` and so on; `camera` = `{ motion }` |
| `skyrunner-v2-slot0` … `slot2` | `{ version: 3, savedAt, coins, up, at, max, job, trips, best, clock, seen, plane, owned }` |
| `skyrunner-v2-slotN.bak` | the slot as it was before its last write, if it was good then |
| `skyrunner-v2-slotN.bad` | the raw text of a slot that couldn't be read |
| `skyrunner-islands-v1` | the version-1 save (one game, settings mixed in). Moved into slot 1 on the first start with slots, then left alone so an older copy of the game still finds it. |

In memory `save` is one object, the slot's game plus the settings, exactly as before slots; `persist()` splits it on
the way out. Reading a slot: parse, `migrate` (version 1 → 2 adds `version` and `savedAt`; 2 → 3 turns `assist` into
`profile`, off being Pilot and on Arcade, and `migratePrefs` does the same to the settings), `normalize` (fill in what is missing from `DEF`, keep unknown fields), `problems` (types and ranges). A slot
that fails is replaced by its backup (or a new game), its text is kept as `.bad`, and the menu says what happened. A
save written by a newer version is read but never written back. Export writes the slot's game as
`{ game: "skyrunner", kind: "save", version: 3, exported, save }`; import takes that or a bare version-1 save, checks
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

## Preserve, refactor, replace

**Preserve**
- The flight model (`flight/physics.js`): validated by the scenario tests in `tests/flight.test.js` (take-off
  distances by surface and slope, stall speeds and wing drop, crosswind touchdowns, trim, engine heat, the aircraft's
  differences). Any change needs a flight test.
- The fixed 240 Hz step and the drawn pose between steps.
- Seeded world generation and the rule that new randomness gets its own seed.
- The TSL shading (sky, sea, terrain, clouds, output stage) and the WebGPU-with-WebGL-fallback renderer.
- The post chain and its tone curve with an exact inverse: materials that set their own display colour (sky, sea,
  clouds, lights) go back to light through the inverse, so the curve gives them their colour again.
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
- `Math.random` cloud placement, with seeded placement, so screenshots and replays repeat exactly.

## Technical debt and known limits

- Per-frame systems in `gameTick` (engine spool, gusts, flaps, fuel) still run once per frame with the frame's `dt`,
  not in the fixed step. They are smooth first-order changes, so the frame rate hardly shows, but a flight is
  bit-identical only between frame rates that are whole numbers of steps (30, 40, 48, 60, 80, 120, 240 fps).
- The drawn pose is one physics step (4.2 ms) behind the simulation.
- `persist()` writes the whole slot and rotates its backup on every call (settings toggles, arrivals); cheap at a few
  hundred bytes.
- Shadows: one directional shadow map in a box that follows the plane; there are no cascades.
- Terrain is one mesh per island at a fixed resolution; level of detail is limited to thinning far forests and
  dropping far palm trunks and far airfield detail.
- Batching merges geometry once (`render/batch.js`); anything that changes visibility under a baked root must
  unbake first and bake again, as `dressPlane` does. A part merged by `bakeSkinned` keeps `visible` (its children, sprites and the disc, still draw) but leaves every layer: test `layers.mask`, not `visible`, to see whether it draws.
- The haze and cloud shadows are still mixed in each material, in display colours (the inverse tone curve takes them
  back to light). Moving them into the post chain needs the depth there, which only the High chain has.
- The aircraft models are over the 1 MB budget (about 5 MB each with textures); they load after the menu for the
  aircraft not flown.
- `save.assist` is an accessor over `save.profile` (not stored); new code should read `profile()`.
- Simulation has extension points (`flight/systems.js`) but no systems yet, so it flies as Pilot.
- Most of a frame's CPU time is three.js's own work in `renderer.render()`, per object drawn (`tests/perf.js`
  measures it; `docs/PERFORMANCE.md`). Step 1b merged each airfield's static detail and the plane's
  fixed parts and culls clouds, which cut draw calls by about a third; most of the rest is instanced vegetation, the
  plane's moving parts, shadows and the strip lights.
- `renderer.info` is reset once per animation frame (r187), so the frame-stats readout and `tests/perf.js` count the
  whole frame: the shadow pass (which draws the near scene again), the main view and, when it is redrawn, the shore
  map.
- The tests hijack `requestAnimationFrame` and step frames by hand; the real-time loop is exercised by
  `tests/perf.js` and by playing.

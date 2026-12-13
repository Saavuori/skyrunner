# Sky Runner roadmap

The direction: somewhere between a polished arcade game and a light bush-flying simulator. Make it more immersive before making it bigger: beautiful islands, convincing handling, satisfying short-field flying.

Rules for every step:

- Keep a playable game at every stage, and keep old saves working.
- Graphics scale from *Balanced* on phones to *High* on desktops; measure before adding an expensive effect.
- Physics gives the same result at any frame rate (`tests/flight.test.js` checks it).
- Every change to the flight model comes with a flight test.

## Where it stands

Much of the "next level" list is already in the game:

| Area | Already there |
|---|---|
| Rendering | Physically based materials, filmic tone mapping, image-based light from the sky, soft sun shadows |
| Sea | Fresnel sky reflections, sun glint, layered ripples, calm and choppy patches, see-through shallows |
| Flight model | Lift from angle of attack with a stall and post-stall drop, induced drag, ground effect, controls that go soft when slow, propeller wash over the tail, P-factor and torque, adverse yaw, gusts and wind shear near the ground |
| Physics loop | Fixed 240 Hz steps, with the plane drawn between them, so the result doesn't depend on the frame rate and motion is even at any refresh rate |
| Landing | Sprung gear with a hard stop, sink-rate grading, wheel brakes, nosewheel steering, PAPI and approach guides |

## Done in this round

- **Atmosphere:** distant islands, sea and clouds fade into the sky in their own direction, warmer towards the sun, instead of one flat haze colour.
- **Cloud shadows:** the real clouds cast soft, drifting shadows on the islands, the sea and the plane.
- **Surf:** a height map of the islands, drawn from above around the camera, tells the sea how shallow it is; foam lines roll in over the shallows and wash up the beaches.
- **Wing drop:** each wing half has its own angle of attack. Past the stall the dropping wing loses lift and keeps dropping, and its extra drag swings the nose after it. Assists soften it.
- **Weight and balance:** cargo sits behind the centre of gravity, so a loaded plane pitches up and is less steady in pitch.
- **Crosswind landings:** the crosswind is given on the island screen, the approach call and the map; sideways drift at touchdown is measured and graded with the sink rate (sideways, heavy, gear folded); assists straighten the nose in the last few metres; a clean crosswind landing pays a bonus.
- **Landing surfaces:** paved, grass and gravel strips, each with its own rolling drag, brake grip and bumps, and rough ground off the strips; sloped strips (1–2.5%) with land-uphill, take-off-downhill in light wind; the wheels push back square to the ground, so slopes speed you up or slow you down.
- **Trim and instruments:** manual trim (buttons, or [ and ]) that stays put when assists are off; cylinder-head temperature that rises with power and falls with airspeed, with power loss past the red line; a cockpit panel row with angle of attack, flap position, trim and temperature, plus cargo, brake and stall lamps; an angle-of-attack bar and trim marker on the HUD.
- **Weather:** a forecast for each flight (fair, hazy, scattered showers, showers) with visibility and cloud base on the island screen; the wind veers and changes strength between flights; drifting shower cells with rain shafts, dark clouds, rain streaks and sound, thicker haze, sinking air, outflow gusts and turbulence; rising, bumpy air under cumulus; greyer sky, dimmer sun and less glint in poor weather.
- **Time of day:** a clock that runs in flight and on the ground; the sun moves across the sky, with sky, haze, sea, clouds and light following it through golden hour, sunset and twilight to a moonlit night with stars; glowing runway lights and a landing light at night; *Wait for morning* on the island screen. Built-in materials now read the sky from live uniforms, so the haze matches the weather too.
- **Missions:** passengers who pay for comfort (bank, g and stall warnings tracked in flight), medicine against the clock, and check flights where the engine is cut within gliding range of the strip.
- **More aircraft:** the Bush Runner (short-field: bigger wing, stronger flaps, fat tyres, tough gear, less crosswind) and the Twin Runner (two counter-rotating engines, big tank, more crates, more crosswind, heavier and thirstier), bought and switched in the hangar; upgrades fit all of them.
- **Island types:** volcanic cones beside the strip, rocky plateaus with clifftop strips, and flat coral atolls with lagoons, from the fifth island on; approach valleys cut through hills (and islets) so every 3° approach is clear. That fixed hills that rose 60 m into the approach on some existing islands.
- **Easy islands:** a small companion island beside every main island with a long, level, paved strip along a light wind and fair weather; short cargo jobs to them, and 60 coins for the first landing on each.
- **Polish:** replays of the last 30 s after every landing and crash, watched through a long lens from beside the strip; an engine with a second, rasping voice and wind noise that rises with airspeed; adaptive resolution that renders fewer pixels when frames slow below about 40 a second and more when they recover.
- **Code layout:** the game is split into 28 ES modules under `src/` (`world/`, `render/`, `plane/`, `flight/`, `ui/`), with no build step; three.js now ships in `vendor/` instead of loading from a CDN.
- **three.js r187:** upgraded from r128. The game keeps its colours as before (it converts them itself, so three.js's own colour management is off), light intensities are scaled to the new physical units, and the fog and foliage shader patches follow the renamed shader chunks. Screenshots of seven scenes match the r128 ones.
- **WebGPU:** the renderer is three.js's `WebGPURenderer`, which uses WebGPU where the browser has it and falls back to WebGL2. Every custom shader (sky, sea, clouds, rain, light shafts, terrain, runway and lead-in lights) is rewritten in TSL, and the haze, cloud shadows, tone mapping and sRGB output are one shared output stage for all materials. The pause menu switches renderers, and `?webgl` forces WebGL2. The two backends render the same scenes alike.
- **Measuring and tuning:** three.js is minified (3.9 MB down to 1.2 MB); a Frame stats readout (menu, or `?stats`) shows frame rate, frame times, draw calls and triangles on any device; far forests are thinned, down to 40% of their trees from 4 km, which cuts a fifth of the triangles at the home strip and more between islands.
- **Flight tests:** `tests/flight.test.js` runs the real game headless and checks the take-off run, frame-rate independence, stall speeds, wing drop, stall recovery, crosswind touchdowns, runs and stops on each surface, slopes, the cargo's pitch effect, trim, engine heat, weather, time of day, the easy islands, island approaches, each aircraft, the missions, replays, adaptive resolution and both renderer backends.

## Sky Runner 2.0, step 1a: foundation

The first step of `docs/MASTER_PLAN.md`: no new gameplay, but the ground the next steps build on.

- **Engine decision:** stay on three.js r187 with `WebGPURenderer` (WebGL2 fallback) rather than move to Unity. The reasons and the measurements are in `docs/ENGINE_DECISION.md`; `docs/ARCHITECTURE.md` maps the code as it is (modules, states, the frame, the save, world seeding, what to keep, refactor and replace).
- **Fixed timestep:** the physics now runs in whole steps of exactly 1/240 s with the remainder carried to the next frame (before, each frame was cut into equal sub-steps of 2.1 to 4.2 ms, so the step size followed the frame rate). The plane, the cameras and the shadow box use a pose interpolated between the last two steps, so motion is even at 144 Hz, where frames alternate between one and two steps. At 30, 60 and 120 fps the steps are exactly what they were, and every flight test gives the same numbers as before.
- **Save slots:** three slots in the main menu, each a versioned save that migrations bring up to date; the old single save moves into slot 1 untouched. Each slot keeps a backup of how it was before its last write; a damaged save is restored from it (the damaged text is kept), and a save from a newer version is never written over. *Export* and *Import* move a game to and from a file. *Main menu* in the pause card leads back to the slots.
- **Content as data:** the aircraft, upgrades (prices, effects and looks), cargo goods, mission kinds and pay, island names and types, strip surfaces, and weather profiles and forecast chances moved into `src/data/` as plain data, each with a content version, checked by `src/data/validate.js` in the tests. The game plays exactly as before.
- **Assets:** `src/assets.js` loads what `assets/manifest.json` lists (glTF with Draco or meshopt geometry and KTX2 or WebP textures) behind a new loading screen. Required files are waited for, but never for more than the manifest says, and a missing or broken file leaves the game on its own procedural models. The service worker keeps asset files in a cache of their own, cache-first by version. Nothing uses a loaded model yet; the manifest ships empty.
- **three.js add-ons:** `GLTFLoader`, `DRACOLoader` (with the WebAssembly decoder), `KTX2Loader` (with the Basis transcoder), the meshopt decoder, `BufferGeometryUtils`, `SkeletonUtils`, `LUTCubeLoader`, and the TSL post-processing nodes (GTAO, bloom, TRAA, FXAA, SMAA, outline, 3D LUT, depth of field, SSR) are vendored from npm `three@0.187.0` into `vendor/addons/`, minified like the core, and reached through the import map as `three/addons/…`. The tests load every one and render the post effects on both backends.
- **Performance baseline:** `tests/perf.js` runs fixed scenes in real time on the real GPU at High and Balanced, and on a phone-sized screen with the CPU slowed 4×, and reports average and 95th-percentile frame times, CPU time per frame and how much of it is three.js's `render()`, draw calls and triangles. `docs/PERFORMANCE.md` sets the target device matrix and budgets and records today's numbers. The finding: almost all of a frame is CPU time in `render()`, about 65 to 90 µs per draw call with the CPU slowed 4×, so 160 to 340 draw calls cost 13 to 21 ms on a phone-class CPU: cutting draw calls comes first.
- **Tests:** content checks; smooth drawing between fixed steps; v1 migration, damaged-save recovery, slots, export and import (in code and through the menu); models loading on WebGL2 and WebGPU with failures and a time-out; the service worker's asset cache; the add-ons. The WebGPU checks fall back to the installed Chrome when Playwright's Chromium has no adapter, so they run on Windows too.

## Next

Everything on the old roadmap is done; `docs/MASTER_PLAN.md` now sets the direction. Next for performance: cut the draw calls (merge each airfield's static meshes, cull far islands, render bundles on WebGPU) until the CPU ÷4 set-up in `tests/perf.js` is within its 8 ms budget, then fly it on real phones, measure the frame rate (turn on Frame stats in the menu, or add `?stats`), and tune from there.

# Sky Runner: notes for contributors and coding agents

Sky Runner is a bush-flying game in the browser: three.js r187 (`vendor/`), drawn with `WebGPURenderer` (WebGPU, falling back to WebGL2), ES modules under `src/`, no build step. `docs/MASTER_PLAN.md` is the product direction; `README.md` describes the game as it is for players; `ROADMAP.md` records what each round of work did.

## Rules

- Keep the game playable at every step, and keep old saves working (migrate them, never drop them).
- Physics gives the same result at any frame rate. Every change to the flight model comes with a flight test.
- Shaders are written in TSL (three.js's node language), so the same code runs on WebGPU and WebGL2. Check both.
- No runtime dependencies on other sites (the fonts are the one exception). Libraries are vendored from npm into `vendor/`. Assets live in `assets/` and are made here (Blender, scripts), not downloaded.
- Graphics scale from *Balanced* (phones) to *High* (desktops). Measure (Frame stats, `?stats`) before adding an expensive effect, and give it a quality tier.
- When you add a module or an asset the game needs offline, add it to `sw.js` (CORE for modules; assets may be cached at runtime) and bump `CACHE`. The tests check that every module is listed.
- Write the README for players (what the game does and how to play it), and the ROADMAP for what changed.
- Other modules can read a module's `export let` variables but not assign them: give them setters.

## Checking your work

Playwright is not in the repo. Point Node at an installed copy whose browsers are present, for example:

```
export NODE_PATH="C:/Users/samps/AppData/Local/npm-cache/_npx/705bc6b22212b352/node_modules"   # Playwright 1.62
node tests/flight.test.js            # the flight model and game logic, headless (SwiftShader), ~3 minutes; all must pass
node tests/shots.js <outDir>         # screenshots of fixed scenes on the real GPU (installed Chrome, WebGPU)
node tests/shots.js <outDir> --webgl # the same on the WebGL2 fallback
```

`tests/shots.js` holds the render loop and steps it with fixed frames, so its shots are repeatable. Open the PNGs and look at them: a change to how the game looks is not done until the shots show it working on both backends with no page errors. Add a scene there when you add something worth seeing. `window.__sky` exposes the game's state and functions to the tests; extend it rather than reaching into modules some other way.

## Layout

- `src/util.js`, `src/progress.js` (the save, upgrades, aircraft)
- `src/world/` islands and strips, jobs and missions, terrain, vegetation, airfields, beacons, weather, time of day
- `src/render/` renderer, sky, sea, effects, quality settings
- `src/plane/` the aircraft model and upgrade parts
- `src/flight/physics.js` the flight model (240 Hz sub-steps)
- `src/ui/` hangar, cockpit panel, input, approach map, HUD, frame stats
- `src/game.js` menus, take-off, arrival, crashes; `src/tick.js` per-frame logic; `src/main.js` the render loop

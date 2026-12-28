# Engine decision

(Since 28 December 2026 the game draws with WebGPU only; the WebGL 2 numbers and fallback below are history.)

**Decision (Sky Runner 2.0, step 1a):** keep three.js r187 with `WebGPURenderer` (WebGPU, falling back to WebGL 2),
as the game is built today. Don't start a Unity URP port now. Revisit when one of the conditions at the end is met.

The master plan (§12.1) recommends *evaluating* Unity URP for a premium native mobile edition, and says the decision
should come from evidence. This file records that evidence as it stands, what the current engine can already do, what
Unity would bring and cost this project, and what would change the answer.

## The evidence

Measured on this machine with `tests/perf.js` (real time, uncapped frame rate, the installed Chrome on the real GPU:
a GeForce RTX 5060 Ti with a Ryzen 5 5600X), at the end of step 1a. The full table, the method and the device matrix
are in `docs/PERFORMANCE.md`; the short of it:

Medians of three runs per backend, ranges over the three scenes (runway, climb-out, low over the sea):

| Set-up | Backend | Frame time, avg (p95) | CPU per frame | of it in `render()` | Draw calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- |
| High, 1280×720 | WebGPU | 2.0–3.4 ms (2.9–5.3) | 1.7–3.0 ms | 1.6–2.8 ms | 168–339 | 757k–820k |
| | WebGL 2 | 2.5–3.9 ms (3.9–6.3) | 2.1–3.5 ms | 2.0–3.3 ms | 168–340 | 756k–820k |
| Balanced, 1280×720 | WebGPU | 1.5–2.4 ms (2.7–4.2) | 1.3–2.0 ms | 1.2–1.9 ms | 158–237 | 350k–373k |
| | WebGL 2 | 2.1–2.9 ms (3.6–4.9) | 1.8–2.5 ms | 1.6–2.4 ms | 158–237 | 350k–373k |
| Balanced, phone screen, CPU ÷4 | WebGPU | 15.6–20.1 ms (34–36) | 12.6–16.7 ms | 10.8–15.2 ms | 158–239 | 349k–380k |
| | WebGL 2 | 16.9–24.5 ms (36–45) | 14.3–21.2 ms | 12.7–19.5 ms | 158–239 | 349k–379k |

What the numbers say:

- **A desktop GPU is nowhere near its limit.** Every scene runs at several hundred frames a second on both backends.
- **Nearly all of a frame is CPU time inside `renderer.render()`**: three.js walking the scene, updating each
  object's node uniforms and recording the draw calls, in JavaScript. The game's own work (physics, scenery updates,
  the HUD) is the small remainder, a few tenths of a millisecond, 1 to 2 ms with the CPU slowed 4×. The GPU's own
  time isn't measured separately, but with the frame rate uncapped it is at most the frame time.
- **That CPU cost is the risk on phones.** With the CPU slowed 4× (roughly a mid-range phone's CPU), `render()`
  alone takes 11 to 20 ms a frame, 65 to 90 µs per draw call, and one frame in twenty takes 34 to 45 ms. A mainstream
  phone would not hold a steady 60 fps today whatever its GPU; the older tier's 30 fps is within reach. WebGPU is a
  little cheaper on the CPU than WebGL 2, but single runs overlap (this machine wasn't idle, and the throttled set-up
  varied by up to 2× between runs).
- **So the first performance work is on the CPU side, and it is work three.js supports**: fewer draw calls (each
  strip's static furniture merged into one mesh, `BatchedMesh` for buildings and markers, whole islands culled when
  out of view or lost in the haze), render bundles (`BundleGroup`) for static scenery on WebGPU, fewer per-object
  uniform updates. The cost grows with the number of objects drawn (on WebGPU, 158 draws: 11 ms; 239 draws: 15 ms).
- **Download and start-up are modest.** The first visit fetches 47 files, 1.8 MB raw, about 0.8 MB with gzip
  (0.7 MB with brotli), most of it three.js. The model loaders (glTF, Draco, KTX2, meshopt) are another 1.0 MB raw
  (0.4 MB gzip), fetched only when a model is loaded. The service worker makes every later start offline and instant.

What isn't measured yet, and needs a real phone, not this machine: sustained frame rate over a long flight, thermal
throttling, battery drain, and the memory ceiling of mobile Safari. The device matrix in `docs/PERFORMANCE.md` lists
the phones to measure; step 1a only sets the baseline and the harness.

## What three.js r187 already offers

Everything below ships in the release vendored here (`vendor/` and `vendor/addons/`), runs on both backends unless
noted, and needs no build step.

- **TSL (three.js shading language).** Every material and custom shader in the game is already a node material
  written in TSL, which compiles to WGSL for WebGPU and GLSL for WebGL 2. Shader work done now carries over to both.
- **Compute shaders.** `renderer.compute()` runs TSL compute nodes on the GPU: particles, the sea's spectrum, wind on
  grass, culling. On WebGPU these are true compute passes; on the WebGL 2 backend they fall back to transform feedback,
  which handles per-vertex style work (particles) but not shared memory or arbitrary storage writes, so heavy compute
  features need a cheaper path for WebGL 2 devices.
- **Post-processing nodes** (vendored in `vendor/addons/tsl/display/`; `tests/flight.test.js` loads them all and
  renders GTAO, bloom, TRAA, SMAA and FXAA on both backends): `GTAONode` (ambient occlusion), `BloomNode`, `TRAANode` (temporal anti-aliasing),
  `SMAANode` and `FXAANode`, `SSRNode` (screen-space reflections, for the sea and wet strips), `DepthOfFieldNode`,
  `OutlineNode`, `Lut3DNode` (colour grading from `.cube` LUTs). r187 also has, not yet vendored: `TAAUNode` and
  `FSR1Node` (render below screen resolution and upscale, the single most useful thing for phones at 3× pixels),
  `SSGINode`, `SSAONode`, `GodraysNode`, and clustered lights for many small lights at night.
- **Shadows.** Shadow map types Basic, PCF and VSM (PCF soft was folded into PCF in r180). The add-ons (not yet
  vendored) add `CSMShadowNode`, cascaded shadow maps for the sun, so near shadows stay sharp while far ones still
  exist, and `TileShadowNode`, which splits a large shadow map into tiles. The game uses one PCF map in a box that
  follows the plane today.
- **Fewer draw calls.** `BatchedMesh` (many different meshes with one material in one draw call), instancing, and on
  WebGPU `BundleGroup`, which records static scenery into a render bundle once and replays it each frame.
- **Assets.** `GLTFLoader` with Draco and meshopt geometry compression, KTX2 (Basis Universal) textures transcoded
  to whatever the GPU takes (BC7 on this desktop, ASTC or ETC2 on phones), WebP textures. All vendored, all loaded by
  `src/assets.js`, all tested on both backends with the fixtures in `tests/fixtures/`.
- **What it doesn't have** and Unity does: an editor, baked global illumination and light probes, a terrain system,
  a streaming and addressable-asset system, an animation state machine, a profiler that sees the GPU on device, and a
  physics engine (the game has its own flight model and doesn't need one).

## What Unity URP would offer here

- **Native performance and control on phones**: IL2CPP-compiled C#, Vulkan and Metal directly, the SRP batcher and
  GPU instancing, a frame-rate and thermal API, and on-device GPU profiling. On a mid-range Android phone this is the
  difference that matters most: the browser adds its own compositing and GPU-process overhead to every frame, and
  mobile browsers throttle harder.
- **A content pipeline for artists**: the editor, prefabs, Shader Graph, baked lighting and light probes, LOD groups,
  the terrain tools, Addressables for streaming content, Timeline for cinematics.
- **Store distribution and platform features**: App Store and Google Play presence, in-app purchases, Game Center
  and Play Games, haptics, notifications.

## What Unity would cost this project

- **A rewrite, not a port.** About 3,700 lines of game code (flight model, world generation, missions, save, UI, the
  shaders) would be rewritten in C#, and the flight model re-proved against the 59 checks in
  `tests/flight.test.js`, which would also have to be rewritten. The procedural world, the TSL shaders and the HTML
  menus have no direct Unity equivalents.
- **Two games instead of one.** Unity's web export is a poor fit for a phone browser (a download of several megabytes
  even when compressed, slow start-up, high memory use), so a Unity edition would sit beside this one rather than
  replace it. Every feature would be built twice or the web edition would fall behind, which the master plan wants
  to keep as the "web edition and experimental platform".
- **Store overheads**: developer accounts, signing, review times for every update (today an update is a file copy and
  a service-worker version), and platform rules on payments.
- **Licence and tools**: Unity's licence tiers and their terms, and machines and seats for the editor, versus no
  licence and a text editor today.
- **Time.** Months before the Unity edition is back where the web game is now; the master plan's phase 1 work
  (visual prototype, aircraft framework) would wait for it.

## Why stay

The game's real requirements today (a small, procedurally generated archipelago, a handful of aircraft, phone
controls, instant start in a browser, offline play) fit the current engine, and the GPU features the master plan
asks for in phase 1 (better water, lighting, shadows, post-processing, authored aircraft models) are all in r187 and
now vendored.

The measurements do show where Unity would be stronger: the CPU cost of each draw call, which a native engine with the
SRP batcher pays far less of. That is the honest case for a port, and it is why the first condition below is written
in terms of it. But the game draws only 160 to 340 things a frame, and the cost falls as that number does; the
tools to cut it (merging, `BatchedMesh`, instancing, culling, render bundles) are in r187 and are days of
work, not months. A port would spend months to arrive where the game already is, and split it in two. Cut the draw
calls first, measure on real phones, and decide with those numbers.

## When to revisit

Reopen this decision, with a Unity vertical slice of the same scene as the comparison (master plan §19, step 4), if
any of these hold:

1. **A mainstream phone can't hold the target.** After the draw-call work above and the planned GPU work (cascades,
   upscaling, Balanced tuned), a mid-range Android phone from the device matrix in `docs/PERFORMANCE.md` can't hold a
   steady 60 fps at Balanced, or an older supported phone a steady 30 fps, over a 20-minute flight, or it throttles
   from heat inside that time. An early sign: the CPU time per frame in `tests/perf.js`'s CPU ÷4 set-up stays above
   8 ms (its budget) once the draw calls are down.
2. **Memory runs out.** The world, aircraft and textures the plan wants can't fit the mobile Safari tab memory limit
   even with streaming and unloading.
3. **The product needs the stores.** The business model needs App Store or Google Play features (in-app purchases,
   store discovery, platform services) that a web app wrapped for the stores (a Trusted Web Activity or a native
   shell around the page) can't provide.
4. **The browser lets the game down.** WebGPU or WebGL 2 on a target platform has blocking bugs or missing features
   that stay unfixed for more than a release cycle, and the WebGL 2 fallback can't cover them.
5. **The team changes shape.** The content plan needs several artists or designers working in an editor every day,
   and a web-based pipeline (Blender, glTF, data files) is measurably slowing them down.
6. **three.js stalls.** The WebGPU renderer stops being maintained, or a release breaks the game in a way that can't
   be held back by staying on the vendored version.

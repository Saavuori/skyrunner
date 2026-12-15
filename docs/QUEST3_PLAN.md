# Sky Runner on Meta Quest 3: a plan for AAA-quality VR

**Status:** proposed (15 December 2026). Nothing here is built yet.  
**Goal:** Sky Runner in VR on a standalone Meta Quest 3 that looks and feels like a top-tier Quest title. You sit in a
cockpit you could reach out and touch. You fly over the same world as on the desktop and phone, with a steady frame
rate and nothing that makes you sick.  
**Relationship to the other plans:** this adds a platform. It doesn't replace `MASTER_PLAN.md`,
`MASTER_PLAN_ADDENDUM.md` or `MASTER_PLAN_WORLD.md`, and every rule in `CLAUDE.md` still holds: the desktop and phone
game stays playable at every step, saves keep working, physics stays the same at any frame rate, shaders stay in TSL,
nothing loads from other sites, and assets are made here.

---

## 0. What "AAA on Quest 3" means here, honestly

The Quest 3 runs everything on a mobile chip (Snapdragon XR2 Gen 2). The best-looking Quest games don't get their
look from desktop effects; they fake them cleverly:

- **The hero is what's close.** In a flight game, most of what you see is the cockpit, the panel, your hands and the
  aircraft's nose and wings. Those must be film-quality up close: modelled and textured in detail, with lighting baked
  in. The distant world can be simpler as long as it's stable, has no pop-in, and the light and haze are convincing.
- **Lighting is baked, not computed.** Ambient occlusion, bounce light and contact shadows are painted into textures
  in Blender. Each frame computes only the sun, one small shadow area and cheap reflections.
- **No full-screen post-processing.** Bloom, GTAO, TRAA, FXAA and SMAA, which the desktop uses, are too expensive per
  eye. VR uses 4× MSAA and does tone mapping inside the materials. Glows are drawn as sprites.
- **Frame rate is quality.** A dropped frame in VR is worse than a missing effect. The target is 90 Hz (11.1 ms for
  both eyes, game logic included). 72 Hz is the floor. Heavy scenes can use Application SpaceWarp (rendering at 45 Hz,
  shown at 90 Hz).
- **Comfort is part of quality.** A seated cockpit with a fixed frame of reference is the most comfortable kind of
  VR, and a big advantage for this game. Keep it that way: no camera shake, and no forced camera moves.

## 1. Platform decision: stay on the web first, with a gate

**Recommendation: build on WebXR in the Quest Browser with the current engine, and decide on a native port only if a
measured gate fails (section 1.3).** The game's value is in code that already runs here: the deterministic world, the
flight model, the streamed terrain in workers and the saves. A native port would mean rewriting all of it.

### 1.1 What the stack already has

- three.js r187 (`vendor/three.webgpu.js`) includes `XRManager`. It can render through WebGL2 with `OVR_multiview2`
  (both eyes in one pass) or through WebGPU with `XRGPUBinding`, and it sets foveation (`setFoveation`) and uses
  WebXR layers.
- Meta's Quest Browser release notes list WebGPU in WebXR as experimental in 146.0 (April 2026), add space-warp layers
  for WebGPU in 149.1 and experimental foveation for WebGPU in WebXR in 150.1, and list WebGPU in WebXR as a new
  feature in 156.0. Whether it is on by default must be checked on a current headset (Phase 0).
- The engine already works to tight budgets: the phone tier, `BatchedMesh` terrain, merged props, texture-array atlases,
  KTX2 and meshopt loaders, and generation in workers.

### 1.2 What doesn't carry over

- **The HTML interface.** The HUD, hub, map, receipt and settings are DOM elements. In immersive VR the page isn't
  visible, so every screen needs a world-space version (section 5).
- **Post-processing** (bloom, GTAO, TRAA, SMAA, FXAA) has to be off in VR.
- **Touch and keyboard controls** are replaced by Touch Plus controllers, hand tracking and optionally a gamepad
  (section 6).
- **Camera behaviour.** The chase camera, camera shake and cinematic cameras must not drive the head in VR.

### 1.3 The gate (end of Phase 0)

Stay on the web if, on a Quest 3 in the Quest Browser, the Phase 0 spike shows all of these:

| Check | Pass |
|---|---|
| Frame rate in the cockpit over the home islands and over streamed land | 72 Hz with headroom; a path to 90 Hz |
| GPU time per frame (both eyes) with the Quest tier | ≤ 9 ms at 72 Hz |
| Main-thread time per frame | ≤ 5 ms, including physics and streaming |
| No stalls in a 10-minute flight | no frame over 2× budget after the first 30 s |
| Memory | stays bounded on a long flight, no browser reload |

If it fails and profiling shows the browser, not our code, is the limit, the fallback is a native OpenXR app:
**Godot 4**, which is open source, keeps the "no runtime dependencies" spirit and exports to Quest. The flight model
and world generation would be ported from their tested JS with the determinism fixtures as the contract, so both
builds produce the same world. That is a large project: plan it only if the gate fails.

## 2. Budgets for the Quest tier

A new quality tier, **Quest**, joins Balanced and High in `src/render/quality.js` and the data modules' `TIERS`. These
are starting budgets to confirm on the device in Phase 0. Sources disagree for WebXR (one guide says under 100 draws
and 200–300k triangles; Meta's native Unity guidance says 1.3–1.8M triangles), so measure.

| Item | Starting budget |
|---|---|
| Frame | 11.1 ms at 90 Hz (13.9 ms at 72 Hz), both eyes and game logic |
| Draw calls (multiview: one per object for both eyes) | ≤ 150 for the scene, plus ≤ 30 for the cockpit and the interface |
| Triangles drawn | ≤ 500k, of which the cockpit ≤ 150k |
| Eye resolution | `framebufferScaleFactor` from 0.8 to 1.0, adjusted at runtime to hold the frame rate |
| Foveation | fixed, medium by default, high under load |
| Anti-aliasing | 4× MSAA; no post-process anti-aliasing |
| Shadows | one cascade of about 60 m around the aircraft, 1024²; the cockpit's own shadows baked |
| Textures | KTX2 (ASTC via Basis UASTC) for everything; the cockpit at 2K, the world mostly 512–1K |
| Memory | ≤ 1.5 GB for the tab, measured |

## 3. Visual pillars

### 3.1 The hero cockpit (the biggest single item)

- A new Blender cockpit for each aircraft, modelled for viewing at 20–60 cm:
  - a real panel: bevelled bezels, screws, worn paint, placards, a glare shield, a compass, a yoke or stick, a throttle
    quadrant, flap and trim controls, switches, seat, belts, side walls, door handles and window frames;
  - gauges with modelled needles, and readouts drawn as signed-distance-field text so they stay sharp;
  - glass with a cheap reflection (a cube map baked from the sky) and dust and scratch layers.
- Lighting: AO and bounce light baked into a second UV set. The sun adds a real-time shadow from the window frames
  through a small shadow map aimed at the cockpit.
- Detail: 2K texture sets in KTX2. LOD isn't needed because the distance never changes, but the interior is culled
  when viewed from outside.
- The pilot: hands that follow the controllers or tracked hands, and a body seen when you look down. No floating hands
  inside the yoke.
- The outside of the aircraft as seen from the cockpit: wings, struts, the cowling and a propeller disc with motion
  blur done in the shader, all close-up quality.

### 3.2 Sky, light and weather

- Sky: the existing analytic sky, baked into a cube map a few times a minute or when the sun moves, and sampled by
  every material. It isn't drawn per pixel per eye.
- Clouds: layered cloud impostors (pre-lit sprite cards made in Blender and by script), sorted, with soft edges where
  they meet the ground and the view. Volumetric raymarching is out of budget.
- Haze: a single analytic fog in every material. This matters a lot in VR because it hides the end of the streamed
  terrain without pop-in.
- Rain and showers: the existing rain streaks, rendered with multiview; drops on the windshield as a cheap shader.

### 3.3 The world

- Terrain: the current streamed tiles, with the Quest tier's views and tile counts. The biome detail textures are
  KTX2 arrays, and far terrain uses one baked colour map per region so distant land reads like a photograph.
- Vegetation: the existing LOD0, LOD1 and impostors, sized for VR. Impostors use the normal map so they don't look
  flat in stereo, and fade in over distance.
- Water: the sea shader cut down to cheap normal maps, Fresnel, sun glint and shore foam. No screen-space reflections.
- Airfields close up: runway decals (numbers, wear, tyre marks), a windsock, lights, and buildings with baked
  lighting. You see them clearly on final and while taxiing.

### 3.4 Sound and haptics (half of "feeling AAA")

- Spatial sound: the engine and propeller from the nose, wind noise that grows with airspeed and sideslip, gear and
  flap motors, tyre rumble by surface, rain on the canopy, and the stall horn. The cockpit has its own reverb.
- Haptics on the controllers: the engine's vibration, runway bumps, the stall buffet and touchdown. All off-able.

## 4. Comfort (non-negotiable)

- Seated by default, with recentering on a button hold. The cockpit is the fixed frame of reference.
- The physics' camera never moves the head: no camera shake, no G-force camera bob, and no forced view changes.
  Crashes fade to black rather than tumbling the view.
- Optional: a vignette when taxiing or at high roll rates, and a "comfort horizon" line. Settings for both.
- Outside views (chase, tower) are offered as a mixed-reality window, a floating panel in the cockpit, not as a
  head-locked camera.
- Write a comfort rating for the store listing (section 8).

## 5. Interface in VR: diegetic and minimal

The user wants a minimal, uncluttered interface; VR makes that easier.

- **Flight information** stays on the instruments in the cockpit: speed, height, heading, vertical speed and fuel.
  A small, optional glass strip on the glare shield shows the next destination and its distance.
- **A kneeboard tablet**, held on your leg and raised by looking down or with a button, carries the ground-operations
  hub: Fly to, Cargo, Fleet, Upgrades, Map, Services and Flight log, plus the arrival receipt. It is the same data and
  actions as `src/ui/hub.js`, drawn into a world-space panel.
- **The map** on the tablet, with pinch-zoom with hands or a thumbstick.
- **Rendering** the panels: lay out text and controls in a canvas or SDF text on a texture, and show it as a WebXR quad
  layer where available so it stays crisp. A UI library could be vendored instead (for example uikit for three.js) if
  it saves work; check its size and licence first.
- Every action stays reachable with a controller ray, a tracked-hand poke, or a gamepad.

## 6. Controls

- **Touch Plus controllers.** Grab the yoke (or stick) and fly with your hand; grab the throttle and push. Buttons
  for flaps, brakes, trim and air brake, with labels on the controllers in learn mode.
- **Hand tracking.** Grab and poke the same controls with your hands. Pinch to operate switches.
- **Gamepad over Bluetooth**, through the existing `src/ui/gamepad.js`.
- **Assists:** the existing profiles (Arcade, Pilot, Simulation) carry over unchanged.

## 7. Mixed reality (the showcase feature)

An `immersive-ar` mode with passthrough: the cockpit appears in your room. The world outside the windows shows as
normal, and outside the cockpit you see your real room. It costs little (no world drawn behind the cockpit sides),
shows off the Quest 3, and is a good first-time experience.

## 8. Delivery, testing and release

### 8.1 Phases (each keeps the game playable on desktop and phone)

| Phase | Content | Exit criteria |
|---|---|---|
| 0. Spike | Enter VR in the Quest Browser with the current scene. Try WebGPU-in-XR and the WebGL2 multiview fallback. Measure the budgets. Pass or fail the gate (1.3). | A written measurement in `docs/PERFORMANCE.md` and a decision |
| 1. Playable in VR | XR session and the Quest tier; seated cockpit camera; controller flying; instruments only; comfort settings; post-processing off in XR | A full delivery flight in VR at 72 Hz, no comfort issues |
| 2. Hero cockpit | The Blender cockpit, hands, and the aircraft's exterior up close; baked lighting; KTX2 | Cockpit shots that stand up next to top Quest titles; within its budget |
| 3. Kneeboard | The hub, map, Fly to and receipt on a world-space tablet | No DOM needed to play in VR |
| 4. World for VR | The sky cube map, cloud impostors, water and terrain for the Quest tier; airfield decals | 90 Hz over the home islands, 72 Hz minimum everywhere |
| 5. Sound and haptics | Spatial sound and controller haptics | Sound checked on the device |
| 6. Mixed reality and hands | Passthrough mode and hand tracking | Both playable end to end |
| 7. Polish and release | SpaceWarp for heavy scenes, dynamic resolution, a store build (the PWA, plus a Meta Horizon Store listing if wanted) | A 30-minute session with no dropped frames above the floor, no reloads |

### 8.2 Testing without a headset in CI

- The existing tests keep running headless. A test with a mocked WebXR session (no headset) checks that the game
  enters and leaves XR, that multiview and the Quest tier switch on, that no post-processing runs in XR, and that the
  physics is unchanged.
- `tests/shots.js` adds stereo scenes: a stereo pair from the cockpit, and the kneeboard. Shots on both backends.
- Measured on the device itself: frame and GPU times through the Quest Browser's remote dev tools and Meta's
  performance overlay, recorded in `docs/PERFORMANCE.md` per phase.

### 8.3 Assets

Every new model and texture is made in Blender or by script, saved in `art/blender/`, exported to `assets/`, listed
in `assets/manifest.json`, and has a procedural fallback, as now. The cockpit sets are the largest new assets; keep
the download for the first flight small by loading the cockpit's 2K sets after the 1K ones.

## 9. Risks

| Risk | Mitigation |
|---|---|
| WebGPU-in-XR on Quest is new and may have driver or browser bugs | Keep the WebGL2 multiview path working; pick per device at runtime |
| The streamed terrain's main-thread work causes stalls at 90 Hz | Phase 0 measures it; spread uploads further; SpaceWarp as a backstop |
| The DOM interface is a large rewrite | Share the data and actions with the hub; only the drawing is new |
| A native port turns out to be needed | The gate is at the start; determinism fixtures make a port verifiable |
| VR sickness | Seated cockpit, no camera motion from physics, settings; test with new users |

## 10. First steps if this plan is adopted

1. Phase 0 spike on a branch: an `Enter VR` button behind `?xr`, the current scene, multiview on, post-processing off,
   and a frame-time overlay. Take it on a Quest 3 and measure.
2. Record the numbers and the gate's result in `docs/PERFORMANCE.md`.
3. Start the Blender cockpit for the Runner, which takes longest and doesn't depend on the gate.

Sources for the platform facts in section 1.1: Meta's Quest Browser release notes
(https://developers.meta.com/horizon/release-notes/?search_key=browser) and the WebXR performance pages
(https://developers.meta.com/horizon/documentation/web/webxr-perf-bp/).

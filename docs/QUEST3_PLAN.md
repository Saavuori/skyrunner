# Sky Runner on Meta Quest 3: a plan for AAA-quality, maximum-performance VR

**Status:** adopted (15 December 2026); phase 0 under way (see Progress below).  
**Goal:** Sky Runner in VR on a standalone Meta Quest 3 that looks and feels like a top-tier Quest title, at the highest
frame rate the headset can hold. You sit in a cockpit you could reach out and touch, over the same world as on the
desktop and phone, with nothing that makes you sick.  
**Priority order:** performance first, then look, then features. A dropped frame in VR is worse than a missing effect.  
**Progress (16 December 2026):** Phase 2's cockpit art has started early, alongside Phase 0. The three cockpits are
modelled in `art/blender/cockpits.blend` by `art/scripts/cockpit_*.py` and exported to `art/export/quest/cockpits/`
(FBX for Unity, GLB, a JSON sidecar with every needle's and control's pivot, axis and value-to-angle mapping, baked
2K atlases and a sky lightmap). See that folder's README for the numbers and section 3.1 for what is still to do
(hands, the pilot's body, a reflection cube map for the glass, the real-time sun shadow, ASTC).  
**Relationship to the other plans:** this adds a platform. It doesn't replace `MASTER_PLAN.md`,
`MASTER_PLAN_ADDENDUM.md` or `MASTER_PLAN_WORLD.md`. The web game (desktop and phone) stays as it is, and every rule
in `CLAUDE.md` still holds for it.

---

## Progress

- **The Quest build moved to its own repository (15 December 2026):** github.com/Saavuori/skyrunnerVR, with this
  repository as a submodule at `web/`. Its README says how to run the demo on a Quest 3.
- **Phase 0, the half that needs no editor (December 2026):** the VR repository holds the Unity 6 project's manifest,
  editor version and rules (its `CLAUDE.md`). The shared core is in C# (`Packages/com.skyrunner.core` there): the world
  generation from `dmath` to `tilegen` and `sites`' settlements, and the flight model with `spec()`, reading
  `src/data/` exported to JSON. `dotnet test` reproduces every value of `tests/fixtures/determinism.json` exactly and
  a generated cross-check of 39,066 values (points, 213 settlements, tiles with plants); four golden flights recorded
  from the web build replay within 2e-10 m. CI runs it on every change. Still to do in phase 0, with the editor: the
  scene, the core in Burst jobs (checked against the managed digests), streaming one region, a grey cockpit, the
  Android build, and the frame times on a Quest 3 in `docs/PERFORMANCE.md`.

## 0. What "AAA on Quest 3" means, honestly

The Quest 3 runs everything on a mobile chip (Snapdragon XR2 Gen 2). The best-looking Quest games don't get their look
from desktop effects; they fake them cleverly:

- **The hero is what's close.** In a flight game, most of what you see is the cockpit, the panel, your hands and the
  aircraft's nose and wings. Those must be film-quality up close. The distant world can be simpler as long as it's
  stable, has no pop-in, and the light and haze are convincing.
- **Lighting is baked, not computed.** AO, bounce light and contact shadows are painted into textures. Each frame
  computes only the sun, one small shadow area and cheap reflections.
- **No full-screen post-processing.** 4× MSAA, tone mapping inside the materials, glows as sprites.
- **Frame rate is quality.** The target is **90 Hz** everywhere and **120 Hz** in the cockpit-only and mixed-reality
  modes. 72 Hz is never the target, only an emergency floor.
- **Comfort is part of quality.** A seated cockpit with a fixed frame of reference is the most comfortable kind of
  VR. Keep it that way.

## 1. Platform decision: a native Quest app

**Recommendation: build the Quest version as a native OpenXR app in Unity 6 (URP, Vulkan, Meta XR SDK), sharing the
world and the flight model with the web game through a strict determinism contract.** The web game stays the
desktop and phone version.

### 1.1 Why native rather than WebXR in the Quest Browser

The vendored three.js (r187) can do WebXR (multiview, foveation, WebGPU in XR), and Meta's Quest Browser now lists WebGPU
in WebXR as a feature (release 156.0). A browser build would be quicker to make. But it can't reach the highest
performance:

| | Native (Unity 6, Vulkan) | WebXR in the Quest Browser |
|---|---|---|
| CPU | compiled C# (IL2CPP) and Burst-compiled jobs on every core | one JS main thread plus workers; garbage-collection pauses |
| GPU | Vulkan, multiview, fixed foveated rendering, subsampled layouts, GPU and CPU level hints | the browser's compositor in the way; fewer controls |
| Frame pacing | Application SpaceWarp, dynamic resolution, 120 Hz | some of this is new or experimental in the browser |
| Budget (Meta's Unity guidance, Quest 3) | 1.3–1.8M triangles; 200–300 draw calls for a busy simulation | one WebXR guide says under 100 draws and 200–300k triangles |
| Tools | RenderDoc, Meta's OVR Metrics and Perfetto traces, Unity's profiler on device | remote dev tools only |

That is roughly 3–5× the triangles and draw calls, and much more CPU for streaming. For "as high performance as
possible" that settles it.

### 1.2 Why Unity 6 rather than Unreal or Godot

- **Runtime procedural generation is the game.** Unity's Burst compiler and Jobs system generate terrain, vegetation
  and settlements on all cores at near-C++ speed, and its Mesh API uploads them without copies. This replaces the web
  game's workers one for one.
- **The best Quest tools.** The Meta XR SDK (hands, passthrough, SpaceWarp, haptics, performance settings) is most
  complete in Unity, and many top Quest titles ship on it.
- **Unreal** looks great on Quest but its renderer is heavier on mobile, and runtime mesh generation at this scale is
  more work. It's a reasonable alternative if the team is Unreal-first.
- **Godot 4** is open source and exports to Quest through OpenXR, but its mobile Vulkan renderer and its XR tools
  are a step behind for a performance-critical title.
- **Licence:** Unity Personal is free below Unity's revenue threshold. Check the current terms before starting.

### 1.3 One world, two builds: the determinism contract

The web and Quest builds must produce the same world, the same flight and compatible saves.

- **World generation** (`src/world/dmath.js`, `planet.js`, `ids.js`, `geo.js`, `climate.js`, `drainage.js`,
  `biome.js`, `height.js`, `tilegen.js`, `sites.js`) is ported to C# as Burst jobs. It uses integer hashing and the
  project's own maths, which port exactly. `tests/fixtures/determinism.json` becomes the contract: the C# build must
  reproduce every stored value, checked in CI on every change to either side.
- **The flight model** (`src/flight/physics.js`, fixed 240 Hz steps) is ported to C#. Golden flights recorded from the
  web build (inputs plus states) must replay within tolerance in the C# build.
- **Content** (`src/data/*.js`) is exported to JSON by a script, so both builds read the same numbers and the
  `VERSION`s stay in step.
- **Saves** use the same JSON format and versions, so a pilot can export from the web and import on the Quest.
- Later option: a shared core in Rust compiled both to WebAssembly (web) and natively (Quest) would remove the double
  maintenance. Only consider it if keeping two ports in step costs too much.

### 1.4 Where it lives

The Unity project has its own repository, github.com/Saavuori/skyrunnerVR, with this one as a git submodule (`web/`,
pinned to a commit), so the VR build always names the exact web game it matches. The web game's rules (no build
step, vendored three.js, TSL) don't apply there; its own rules are in its `CLAUDE.md`. Shared art is made in this
repository's `art/blender/` and exported for each target.

## 2. Performance budgets (Quest tier)

These are starting budgets, confirmed on the headset in Phase 0 and recorded in `docs/PERFORMANCE.md`.

| Item | Budget |
|---|---|
| Frame | 11.1 ms at 90 Hz (8.3 ms at 120 Hz), both eyes |
| CPU main thread | ≤ 5 ms at 90 Hz; streaming and generation on job threads only |
| GPU | ≤ 9 ms at 90 Hz with fixed foveation on |
| Draw calls (multiview) | ≤ 250 total: ≤ 150 world, ≤ 60 cockpit, ≤ 40 interface and effects |
| Triangles | ≤ 1.2M drawn: cockpit ≤ 250k, aircraft ≤ 100k, world the rest |
| Eye resolution | 1.0–1.2 scale with dynamic resolution down to 0.8 under load |
| Foveation | fixed, high in the periphery |
| Anti-aliasing | 4× MSAA |
| Shadows | one cascade of about 60 m, 1024²; the cockpit's own shadows baked |
| Textures | ASTC everywhere; cockpit 2K, world 512–1K, arrays and atlases |
| Memory | ≤ 2.5 GB, with streaming pools of fixed size (as in the web build) |
| Hitches | no frame over 1.5× budget after loading; shaders pre-warmed |

**Techniques that buy the budget:**
- multiview, SRP batcher and GPU instancing for every repeated object;
- one material per atlas and texture arrays;
- occlusion of the cockpit interior when viewed from outside;
- LOD groups with crossfade;
- impostors for distant trees;
- Application SpaceWarp only as a safety net, never to hide a steady overrun;
- CPU and GPU level hints raised only where measured.

## 3. Visual pillars

### 3.1 The hero cockpit (the biggest single item)

- **A new Blender cockpit for each aircraft**, modelled for viewing at 20–60 cm:
  - the panel: bevelled bezels, screws, worn paint, placards, a glare shield and a compass;
  - the controls: a yoke or stick, a throttle quadrant, flap and trim controls, and switches;
  - the cabin: seat, belts, side walls, door handles and window frames.
- **Gauges** with modelled needles, and signed-distance-field text so readouts stay sharp.
- **Glass** with a baked reflection cube map, plus dust and scratches.
- **Lighting:** AO and bounce light baked into lightmaps. The sun adds a real-time shadow from the window frames
  through a small shadow map aimed at the cockpit.
- **The pilot:** hands that follow the controllers or tracked hands, and a body seen when you look down.
- **The exterior seen from the cockpit:** wings, struts, cowling and a propeller disc with blur done in the shader,
  all close-up quality.

### 3.2 Sky, light and weather

- Sky: the web game's analytic sky, ported, and baked into a reflection probe whenever the sun moves enough.
- Clouds: layered pre-lit cloud impostors with soft edges where they meet the ground and the view. Volumetric
  raymarching is out of budget.
- Haze: analytic fog in every material, which hides the end of the streamed terrain without pop-in.
- Rain: particle streaks, plus drops on the windshield as a cheap shader.

### 3.3 The world

- **Terrain:** streamed quadtree tiles generated by Burst jobs from the shared world code, with the web build's tile
  budgets scaled to the Quest's. Biome detail textures come from ASTC arrays, and far terrain uses one baked colour
  map per region.
- **Vegetation:** the shared Blender trees with LOD0, LOD1 and impostors, GPU-instanced. The impostors use their
  normal maps so they don't look flat in stereo.
- **Water:** cheap normal maps, Fresnel, sun glint and shore foam. No screen-space reflections.
- **Airfields close up:** runway decals, a windsock, lights, and buildings with baked lighting.

### 3.4 Sound and haptics (half of "feeling AAA")

- **Spatial sound** (Meta XR Audio):
  - engine and propeller from the nose;
  - wind that grows with airspeed and sideslip;
  - gear and flap motors, and tyre rumble by surface;
  - rain on the canopy and the stall horn;
  - cockpit reverb.
- **Controller haptics:** engine vibration, runway bumps, the stall buffet and touchdown.

## 4. Comfort (non-negotiable)

- Seated by default, with recentering on a button hold. The cockpit is the fixed frame of reference.
- The physics never moves the head: no camera shake, no G-force bob and no forced view changes. Crashes fade to black.
- Optional comfort settings: a vignette when taxiing or rolling fast, and a "comfort horizon" line.
- Outside views (chase, tower) appear as a floating window in the cockpit, never as a head-locked camera.
- A comfort rating for the store listing.

## 5. Interface in VR: diegetic and minimal

- **Flight information** stays on the instruments in the cockpit. An optional glass strip on the glare shield shows
  the next destination and its distance.
- **A kneeboard tablet** on your leg carries the ground-operations hub: Fly to, Cargo, Fleet, Upgrades, Map, Services,
  Flight log and the arrival receipt. It has the same data and rules as the web hub (`src/ui/hub.js`, `src/ops.js`,
  `src/bases.js`), ported.
- **The map** on the tablet, zoomed with a pinch or the thumbstick.
- Panels are drawn as compositor layers where possible, so text stays sharp.
- Every action can be reached with a controller ray, a hand poke or a gamepad.

## 6. Controls

- **Touch Plus controllers:** grab the yoke or stick and fly with your hand, grab the throttle and push. Buttons for
  flaps, brakes, trim and air brake, labelled in learn mode.
- **Hand tracking:** grab and poke the same controls; pinch for switches.
- **Bluetooth gamepad**, and the existing assist profiles: Arcade, Pilot, Simulation.

## 7. Mixed reality (the showcase feature)

A passthrough mode puts the cockpit in your room. The world outside the windows shows as normal, and outside the
cockpit you see your real room. It costs little, because no world is drawn behind the cockpit sides, and it can run
at 120 Hz.

## 8. Delivery, testing and release

### 8.1 Phases

| Phase | Content | Exit criteria |
|---|---|---|
| 0. Spike | Unity project (Saavuori/skyrunnerVR), the C# deterministic maths and terrain tile generator in Burst, one streamed region, a grey cockpit, controller flying of a ported flight model | Matches `determinism.json`; streamed flight at 90 Hz on a Quest 3 with the measured budgets recorded |
| 1. Shared core | The whole world generation and flight model in C#; content exported from `src/data/` to JSON; golden flights replayed; CI checks both builds | Every determinism value and golden flight matches |
| 2. Hero cockpit | The Blender cockpit, hands, and the aircraft's exterior up close; baked lighting; ASTC | Cockpit shots that stand up next to top Quest titles, within budget |
| 3. Game loop | The kneeboard hub, deliveries, map and discovery, airstrips and repositioning; save import and export with the web | A full career session in VR |
| 4. World for VR | Sky, clouds, water, terrain, vegetation and airfields at the Quest tier | 90 Hz everywhere, no hitch over 1.5× budget |
| 5. Sound and haptics | Spatial sound and haptics | Checked on the device |
| 6. Mixed reality and hands | Passthrough and hand tracking | Both playable end to end; 120 Hz in passthrough |
| 7. Release | Store build and listing on the Meta Horizon Store, comfort rating, performance sign-off | A 60-minute session at 90 Hz with no hitches, no crashes |

### 8.2 Testing

- **CI on every change:**
  - the C# determinism and golden-flight tests;
  - the web build's existing suite;
  - a check that the two builds agree on the shared data.
- **On the device:** OVR Metrics overlay and Perfetto traces for every phase. Results go in `docs/PERFORMANCE.md`,
  with the same scenes as `tests/perf.js` (strip, coast, high over land, hills, a generated field).
- **Screenshots:** a stereo capture of fixed scenes from the device or the editor, viewed before every merge.

### 8.3 Assets

Every model and texture is made in Blender or by script and saved in `art/blender/`, as now. They are exported to the
web build (glTF, KTX2) and the Quest build (FBX or glTF, ASTC) from the same source files.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Two ports of the world and flight model drift apart | The determinism fixtures and golden flights in CI on both sides; consider a shared Rust core later |
| Scope: a native app is a large project | The phases ship value early: the spike proves performance before the art and game loop are ported |
| Streaming stalls at 90 Hz | Burst jobs off the main thread, fixed pools, pre-warmed shaders; SpaceWarp only as a safety net |
| VR sickness | Seated cockpit, no camera motion from physics, comfort settings; test with new players |
| Store requirements | Read Meta's current store and performance requirements before Phase 7 |

## 10. First steps if this plan is adopted

1. Phase 0 spike: create the Unity 6 project (now Saavuori/skyrunnerVR) (URP, Vulkan, Meta XR SDK). Port `dmath.js` and the tile generator to
   Burst, check them against `determinism.json`, stream one region, and fly it with a grey cockpit on a Quest 3.
2. Record the frame times and the budgets in `docs/PERFORMANCE.md`.
3. Start the Blender cockpit for the Runner. It takes longest and doesn't depend on the spike.

**Needs from the project owner:** a Quest 3 for on-device measurement, a Unity account (Personal is enough to start),
and a Meta developer account for the store when release comes.

Sources for the platform facts: Meta's Quest Browser release notes
(https://developers.meta.com/horizon/release-notes/?search_key=browser), Meta's WebXR performance guidance
(https://developers.meta.com/horizon/documentation/web/webxr-perf-bp/), and Meta's Unity performance guidance
(https://developers.meta.com/horizon/documentation/unity/unity-perf).

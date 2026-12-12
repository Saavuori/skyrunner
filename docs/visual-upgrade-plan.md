# Sky Runner: visual upgrade plan

Three upgrades, chosen for how much they change the look of a flight game:

1. **Volumetric clouds and a physical sky**
2. **An FFT ocean with foam and breaking shorelines**
3. **A hero plane and cockpit model, with bloom and ambient occlusion**

This plan assumes no limit on time or money. It is ordered so that each step ships on its own and the game is never broken in between.

---

## Where the game is today

| Area | Today | Code |
|---|---|---|
| Engine | three.js **r128**, loaded as a global script from cdnjs; the service worker caches it | `index.html:176`, `sw.js` |
| Output | `outputEncoding = sRGB`, ACES tone mapping in each material, **no post-processing**, MSAA through `antialias: true` | `index.html:333-339` |
| Sky | A gradient-and-sun function (`SKY_GLSL`) shared by the sky dome, the sea's reflections and the PMREM environment map; `FogExp2` matches its horizon colour | `index.html:347-391` |
| Sun | A fixed direction (`SUN`), one `DirectionalLight` with a 110 m shadow box, a hemisphere light | `index.html:304, 385-391` |
| Clouds | 30 clusters of camera-facing puffs in a sprite shader, 650-1100 m up, placed again around the player | `index.html:716-789` |
| Sea | A 60 km flat plane, four layers of a procedural normal map, Fresnel sky reflection, sun glint, wind-slick noise; shallows come from the terrain shader | `index.html:393-451` |
| Plane | Built in code: lofted fuselage, NACA aerofoil wings, box control surfaces, a canvas-painted livery; upgrades scale the wing (`SP.span`) and switch parts | `index.html:790-963` |
| Cockpit | A lining shell and a flat panel drawn on a 2D canvas each frame; keyboard only | `index.html:944-958, 1000-1044` |
| Quality | High or Balanced: pixel ratio, shadow map size, a third of the clouds | `applyGfx()`, `index.html:1046` |
| Wind | Each island has its own wind (`from`, `spd` of 1.5-7.5 m/s) and the flight model adds gusts | `index.html:240, 1100-1115` |

These facts set the constraints: the game is a **single-file installable app (PWA) that works offline**, it **runs on phones**, and the art is **procedural**.

---

## Phase 0: Groundwork (needed by all three picks)

**Length:** about 2-3 weeks for one graphics engineer.

### 0.1 Upgrade three.js from r128 to the current release
- Load it as ES modules through an import map, from **files kept in the repo** (`vendor/three/`) instead of a CDN, so the offline app stays whole. List them in the service worker cache and bump `CACHE` to `skyrunner-v2`.
- API changes to make:
  - `encoding` / `sRGBEncoding` → `colorSpace` / `SRGBColorSpace`
  - `outputEncoding` → `outputColorSpace`
  - `convertSRGBToLinear` → colour management
- Lighting units switched to physically based light in r155, so the sun (2.4), the hemisphere light, the exposure and every emissive value must be tuned again. Take reference screenshots before the upgrade and match them afterwards.
- Check every shader patched through `onBeforeCompile` (land, trees) against the new shader chunks.
- **Stay on WebGL2 for this plan.** The WebGPU renderer would mean rewriting every custom shader in TSL. That is a separate project, and nothing below needs it.

### 0.2 An HDR render pipeline
- Render the scene into a half-float HDR target, with MSAA on the target where the device supports it.
- Do tone mapping and sRGB conversion once, at the end, in an output pass. Remove `toneMapped: false` workarounds where values should now be true HDR: the sun disc, the lights, the glint.
- Add a depth texture, which clouds, AO and soft particles all need.
- Evaluate the `postprocessing` library (pmndrs), which merges effects into fewer full-screen passes, against three's own `EffectComposer`. On phones, merging passes matters more than anything else.

### 0.3 Quality tiers and a performance budget
- Tiers: **Balanced** (phones), **High** (laptops), **Ultra** (desktop GPUs). Every feature below states what it does in each tier.
- Frame budget at 60 fps is 16.6 ms. Visual features may use about **8 ms on High** and **6 ms on Balanced**, measured on reference devices (see Testing).
- A `?debug` overlay with GPU time per pass, using `EXT_disjoint_timer_query_webgl2` where available.
- Automatic fallback: if the frame time stays over budget for 5 seconds, drop one tier and tell the player once.

### 0.4 Visual regression shots
- A `?shot=<name>` URL parameter that loads a fixed seed, time of day, wind and camera pose, freezes time and hides the HUD.
- 12 named shots: runway at noon, final approach, inside a cloud, sea glint, shoreline, cockpit, sunset, night landing, and so on.
- A Playwright script renders them and compares them with reference images. Every change below is checked against these shots.

**Done when:** the game looks the same as today, runs at the same speed on the reference devices, works offline, and the shot set passes.

---

## Pick 1: Volumetric clouds and a physical sky

**Length:** about 8-10 weeks.

### 1A. Physical sky and aerial perspective (3 weeks)

Use Hillaire's 2020 method (*A Scalable and Production Ready Sky and Atmosphere Rendering Technique*). It is cheap, accurate at every altitude, and suited to the web.

| Look-up table (LUT) | Size | When it is rendered |
|---|---|---|
| Transmittance | 256×64 | Once, or when the atmosphere settings change |
| Multiple scattering | 32×32 | Once |
| Sky view | 192×108 | Each frame (very cheap) |
| Aerial perspective, a 3D texture in camera space | 32×32×32 | Each frame, or every other frame on Balanced |

Integration:
- **Keep the `skyColor(d)` signature** but have it sample the sky-view LUT. The sea, the environment map and the sky dome then all upgrade at once.
- **Replace `FogExp2`** with aerial perspective: one shader chunk added to every material's fog step (land, trees, airstrip, plane, clouds, sea). Distant islands then turn blue and fade naturally, instead of fading to a flat colour.
- **Sun colour and strength** come from the transmittance LUT, so the sun goes golden near the horizon on its own.
- **Regenerate the environment map** through PMREM when the sun moves more than about 1°, spread over several frames.

#### Time of day
- `SUN` becomes a variable. Each flight starts at a time that follows the in-game calendar (or real local time, as a setting).
- **Night:** a star map, the moon, and the moon as a weak directional light. The runway, threshold, PAPI and navigation lights are already modelled and gain the most from this.
- **Sunrise and sunset** come out of the LUTs; no extra art is needed.

### 1B. Raymarched volumetric clouds (5-7 weeks)

The approach follows Schneider's Horizon Zero Dawn and Nubis work, and the Frostbite and Unreal cloud papers.

#### Model
- **A cloud slab from 600 m to 2,200 m**, wrapped over the curve of the planet. Today's clouds sit at 650-1100 m, so cruise height still works out.
- **Weather map:** a 2D texture of about 512² covering 40 km, holding coverage, cloud type (stratus to cumulus) and precipitation. It is generated from the island seed, so the sky is deterministic and repeatable for each route. It moves with the island wind.
- **Noise:**
  - a 128³ Perlin-Worley shape texture
  - a 32³ Worley detail texture
  - a 2D curl noise texture for wispy edges
- Generate the noise **offline into KTX2** (about 2.5 MB). Generating it on the GPU at load is the fallback.
- Sample with the same 4096 m origin snapping the sea uses (`texOrigin`), so precision holds far from home.

#### Lighting
- Beer's law with a powder term.
- A two-lobe Henyey-Greenstein phase function, giving a silver lining towards the sun.
- Approximated multiple scattering (Wrenninge's octave method).
- Six samples in a cone towards the sun.
- Ambient light from the sky LUT, top and bottom.

#### Rendering
- Render at **quarter resolution on Balanced** and **half resolution on High/Ultra**.
- Temporal reprojection: march **1 of 16 pixels per frame** (Balanced) or **1 of 4** (High). Jitter with blue noise to remove banding. Reproject with the previous view-projection and a cloud depth.
- **Ghosting risk:** the plane turns quickly. Reject history on large reprojection errors and reset it on camera cuts (view changes, crash, respawn).
- Upsample with depth awareness and composite before aerial perspective.
- **Flying inside a cloud:** the march starts at the camera. Near density fades the view towards white-grey, and condensation streaks drift past the windscreen in the cockpit view.

#### Cloud shadows and god rays
- A top-down **cloud shadow map**: 512² of transmittance covering 8 km around the camera. Terrain, sea, trees and the plane sample it, so moving shadows cross the sea and the islands.
- **God rays** from a screen-space radial blur of cloud transmittance (High), or 16-step light shafts in the aerial perspective volume (Ultra).

#### Gameplay tie-in (optional)
- Light turbulence inside and under cumulus, through the existing gust model. The look and the feel of the flight then agree.

#### Tiers
- **Balanced:** quarter resolution, 48 steps, 3 light samples, no god rays. If that is still over budget, fall back to today's sprite clouds, lit by the new sky.
- **High:** half resolution, 96 steps.
- **Ultra:** half resolution, 128 steps, volumetric shafts, a second high cirrus layer as a 2D texture.

#### Budget
- About 3 ms on High.
- About 3.5 ms on Balanced, at the lower settings above.

**Done when:**
- Flying through a cloud has no popping, flicker or ghost trails on the reference devices.
- Cloud shadows move over the sea and land.
- Sunset and night shots pass review.
- The budget holds on the reference devices.

---

## Pick 2: FFT ocean with foam and shorelines

**Length:** about 8-10 weeks. Start after 1A, because the ocean reflects the new sky and receives cloud shadows.

### 2A. Open ocean (4-5 weeks)

#### Simulation (Tessendorf)
- A **JONSWAP spectrum** with directional spreading, driven by the **island wind already in the game** (`is.wind.from`, `is.wind.spd`). It is mixed towards the destination's wind during the flight, so the sea at each island looks the way its windsock reads.
- **Three cascades** with patch sizes around 500 m, 85 m and 13 m, chosen so the tiling doesn't line up.
  - 256² each on High/Ultra
  - 128² on Balanced
- Each frame:
  1. Evolve the spectrum.
  2. Run a Stockham FFT as ping-pong fragment passes in half-float.
  3. Output displacement (x, y, z), slope and the Jacobian.
- **Balanced alternative:** a looping 64-frame simulation baked offline for each wind band, stored as KTX2 texture arrays. It costs almost nothing per frame and looks nearly the same from the air.

#### Geometry
- Replace the 60 km plane with a **camera-centred clipmap**: nested rings that keep about the same triangle size on screen. Snap each ring to its grid spacing so the waves don't swim.
- Vertex displacement fades out with distance. Beyond about 3 km the sea is shaded with normals only, as it is today, so the horizon stays calm and doesn't flicker.
- **Physics keep `y = 0`**: waves are 0.2-1.5 m in these winds, and the plane never lands on water. Only ditching uses the displaced height, for the splash point.

#### Shading
- Reflect the sky LUT (Fresnel, as today), plus the cloud shadow map.
- **Subsurface scattering** on thin wave crests facing the sun: the turquoise glow through waves.
- **Foam:** where the Jacobian drops below about 0.6, foam builds up in a per-cascade foam texture that fades over 2-4 s. Its strength scales with wind speed: almost no whitecaps at 2 m/s, many at 7 m/s. Use a foam albedo texture (bubbles, streaks) so it doesn't look like a flat white blob.
- **Glint without shimmer:** derive roughness from the variance of the filtered normals (a light version of LEADR mapping), so the glint widens into a sun path at a distance instead of sparkling.
- **Reflections of islands and the plane:** screen-space reflections from the HDR colour and depth on Ultra; a sky-only fallback elsewhere.

### 2B. Shorelines (3-4 weeks)

#### Depth and distance data for each island
- When `buildLand(is)` runs, bake a 512² texture holding water depth and a **signed distance to the shore**, together with its gradient. The game already knows the height everywhere through `landH`.
- Cache the result next to the island mesh.

#### Using it
- **Wave shoaling:** FFT amplitude fades in shallow water.
- **Breaking waves:** Gerstner wave trains move along the distance gradient towards the beach. They steepen, crest and **break into foam** at a set depth.
- **Swash and backwash:** a foam line runs up the sand and back, timed with the breakers.
- **Wet sand:** a darker, glossier band on the terrain above the waterline, following the swash.
- **Caustics:** an animated caustic texture projected along the sun direction onto the sea floor in the shallows, fading with depth. The see-through shallows already exist and gain the most from it.
- **Reefs:** a line of breaking foam over shallow reef edges, where the depth texture shows them.

### 2C. Interaction (1 week)
- A small **wave-equation ripple sim** (256² over about 60 m, following the plane) adds to the FFT normals.
- Its sources:
  - **prop wash:** a ring of ripples and spray when flying under 5 m above the water
  - **wingtip disturbance**
  - **ditching:** a splash, a wake, and floating debris on a crash into the sea
- Spray particles, using the GPU particles from Pick 3's effects pass.

#### Budget
- **High:** about 2.5 ms including the FFT.
- **Balanced** (baked loop and clipmap): about 1.2 ms.

**Done when:**
- Wind speed visibly changes the sea.
- Every island has breaking surf.
- There is no shimmer at the horizon and no visible tiling from 2,000 m up.
- The budget holds.

---

## Pick 3: Hero plane, cockpit, bloom and AO

**Length:** the art runs **in parallel from week 1**, for 10-12 weeks. Engineering takes about 4-5 weeks.

### 3A. Post-processing (do it first, right after Phase 0: 1-2 weeks)

The pass order is:

1. Scene into the HDR target
2. **Ambient occlusion:** ground-truth AO (GTAO) or N8AO at half resolution with a depth-aware blur. It gives contact shadows under the plane, in the hangar, at gear legs and at tree bases.
3. Cloud composite and aerial perspective (from Pick 1)
4. **Bloom:** physically based, mip-chain style (as in Call of Duty: Advanced Warfare). Use a soft threshold on HDR values, so only the sun, glint, lights, strobes and fire bloom, not white paint.
5. **Sun glare and lens flare:** only when the sun is visible, with strength taken from the cloud and terrain occlusion of the sun.
6. Tone mapping (ACES, or AgX after a comparison), with a **colour grade from a 3D LUT that changes with time of day**.
7. **Anti-aliasing:** SMAA on High, FXAA on Balanced, and MSAA kept where cheap. Thin runway markings and palm fronds are the test cases.
8. Light film grain and vignette in the cockpit view only.

Optional, for **Ultra**:
- motion blur per object (the propeller, the ground at speed)
- auto-exposure, adapting between the dark cockpit and a bright sky

On **Balanced**: bloom at quarter resolution, AO off, FXAA.

**Budget:** about 2 ms on High.

### 3B. The hero plane (art, 8-10 weeks)

#### Hiring
- A vehicle artist experienced in aircraft.
- A technical artist for export and shader set-up.
- Optionally, an art director who sets the look across all three picks.

#### Brief
- An **original** high-wing touring plane with the **same layout and size as today's**, so the flight model, the camera and the gear contacts don't change:
  - fuselage from z −3.72 to +4.7
  - wing at y 0.72, span ±5.1
  - wheel contact at y −1.55
  - prop disc at z −3.86
- **Required node names and pivots,** so the existing animation code keeps working:
  - `prop`, `spinner`
  - `ailL`/`ailR`, `flapL`/`flapR`, `spL`/`spR`, `elev`, `rudder`
  - three gear pivots
  - empties for each light, the cockpit eye point (0, 0.58, −1.15) and the smoke and fire emitters
- **Upgrade variants as swappable parts:**
  - spinners and cowlings for each engine level
  - propellers for each propeller level (2-blade and 3-blade)
  - tip tanks
  - wing extensions for each wing level, replacing `wing.scale.x` stretching
  - a cargo pod for larger holds
  - a gear variant with fairings
- **Geometry:**
  - LOD0 about 80k triangles (exterior)
  - LOD1 about 20k
  - LOD2 about 4k, for distant views and replays
- **Materials:** PBR (base colour, ORM, normal).
  - 4k texture sets on High/Ultra, 2k on Balanced.
  - The livery is a **mask texture**, so players can choose colours later (a reward in the hangar).
  - "OH-SKY" stays.
- **Wear driven by gameplay:** dirt, exhaust streaks and scratches in a wear mask, controlled by a uniform tied to heavy landings and repairs. The gear shows damage after a heavy landing.

#### Pipeline
- Keep the Blender source files in `art/` through Git LFS.
- Export with a gltf-transform script: meshopt compression, KTX2 (UASTC for normals, ETC1S for colour), automatic LODs.
- Load with `GLTFLoader`, `KTX2Loader` and `MeshoptDecoder`, kept in `vendor/` and cached by the service worker.
- **Keep today's code-built plane as the fallback and loading placeholder**, swapped out once the model has loaded.

### 3C. The 3D cockpit (art 6-8 weeks, alongside 3B)
- A full interior: seats, a modelled panel, glare shield, yoke, throttle quadrant, flap lever, rudder pedals, door frames, harnesses and placards. About 100k triangles, loaded only when the cockpit view opens.
- **Real gauges:**
  - 3D needles and a moving attitude ball
  - glass faces with reflections
  - driven by the same values `drawPanel()` uses today: airspeed, attitude, altimeter, vertical speed, rpm, fuel
  - The canvas panel stays as the Balanced fallback.
- **Moving controls:** the yoke follows pitch and roll input, the pedals follow the rudder, and the throttle and flap levers follow their settings.
- **Glass:** a windscreen with smudge and dust, a sun-glare streak, and condensation inside clouds (Pick 1). Rain later.
- **Night:** a red or white panel light, and instruments lit by emissive light that blooms softly.
- **Head movement:** a little sway with g-load and a jolt on touchdown (the camera code already jolts).
- **Make the cockpit view available on phones** with a touch button. It becomes a showcase rather than a keyboard extra.

**Done when:**
- The new plane passes the shot set in all upgrade combinations.
- Control surfaces and the gear animate as they do today.
- The cockpit works on keyboard and touch.
- The download grows by no more than about 25 MB on High and 10 MB on Balanced; Balanced loads the 2k textures.

---

## Order and timeline

Assuming one graphics engineer, one vehicle artist and one technical artist:

```
Week        1    3    5    7    9   11   13   15   17   19   21   23
Phase 0    ███
3A Post        ██
1A Sky           ███
1B Clouds           ███████
2A Ocean                   █████
2B Shore                        ████
2C Wake                             █
3B Plane   ██████████████                  (art, in parallel)
3C Cockpit      ████████████               (art, in parallel)
3 Integr.                              ████
Polish/perf                                ████
```

**About 23 weeks (5-6 months).**

A second graphics engineer would cut it to about 4 months, by running clouds and ocean side by side after 1A.

### Why this order
- **Phase 0** unlocks everything: modern three.js, HDR, budgets and screenshot tests.
- **Post-processing comes first** because it is the fastest visible win, and clouds need its HDR composite anyway.
- **The sky comes before the ocean and clouds,** because both read the sky LUTs and aerial perspective.
- **Clouds come before the ocean,** because the ocean receives cloud shadows.
- **Art starts on day one,** because it has the longest lead time and needs no code until integration.

---

## Testing

### Reference devices
- **Balanced:** a mid-range Android (about 3 years old) and an iPhone from 3 generations back.
- **High:** a recent iPhone and an Apple Silicon Mac.
- **Ultra:** a Windows PC with a mid-range discrete GPU.

### Each change
- The `?shot` set must pass on every device.
- GPU time per pass must stay within budget.
- Thermal soak: 15 minutes of flying on the phones without dropping below 50 fps.

### Each milestone
- A full playtest: take-off, cruise through cloud, landing in a crosswind, a cockpit approach at sunset, a night landing, a crash into the sea.
- An offline check: install, go offline, play.

### Risks and how to handle them

| Risk | Mitigation |
|---|---|
| Ghosting when clouds are reprojected during fast turns | Reject history on large errors, reset on camera cuts, march more pixels per frame while turning fast |
| Half-float render targets missing or slow on some phones | Detect at start-up. Use the baked ocean loop and sprite clouds as fallbacks |
| Download size of the plane and noise textures | KTX2 and meshopt, separate Balanced texture sets, the cockpit loaded only on demand |
| Light units change in the three.js upgrade | Phase 0 tunes against reference shots before anything new is added |
| A new plane changes the feel | Same layout and pivots by contract; flight-model code is not touched |
| Scope creep | Each pick ships on its own behind its tier, and each has its "done when" list |

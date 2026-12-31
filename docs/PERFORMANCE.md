# Performance: targets and baseline

Since 28 December 2026 there are four graphics tiers and WebGPU only. What was *Balanced* is now *Low*; *High* is as it was; the WebGL 2
rows below are history. `tests/perf.js` measures the four tiers at 1920×1080, with the GPU's own time.

The home strip at 1920×1080, 28 December 2026 (this desktop; another program was using about half of its GPU, so compare the
tiers with each other, not with the tables below):

| Tier | GPU | The game's own time | Draw calls | Triangles |
| --- | --- | --- | --- | --- |
| Low | 1.1 ms | 5.7 ms | 210 | 0.8 M |
| Medium | 2.8 ms | 8.9 ms | 440 | 1.9 M |
| High | 3.4 ms | 11.1 ms | 770 | 2.2 M |
| Ultra | 4.7 ms | 13.0 ms | 1560 | 3.4 M |

- The processor, not the GPU, sets the frame rate on this desktop. Auto weighs both (`AUTO.cost` and `AUTO.work` in `src/data/graphics.js`).
- What High spends the GPU on: the volumetric clouds 0.8 ms, the trees 0.3, the grass 0.25, GTAO 0.2, bloom 0.1.
- three.js's `GPUTimer` gives the time from a frame's first pass to its last, the waits for the processor in between included:
  8 to 20 ms here for 3 to 4 ms of drawing. `src/render/gputime.js` adds up the passes instead.

What the game should reach on which devices (master plan §9.3), the budgets that follow from that, how frame times
are measured, and the numbers measured at Sky Runner 2.0 step 1a. Re-run `tests/perf.js` after any change that could
cost frame time and add the results here with the date and what changed.

## Device matrix

The targets are for a long flight (20 minutes or more, after the device has warmed up), not a short burst. The
examples are the kind of device in each tier, to be replaced by the actual test phones once there are some.

| Tier | Examples | Graphics | Target |
| --- | --- | --- | --- |
| High-end phone | iPhone 15 Pro or newer, Galaxy S24, Pixel 9 | High | 60 fps or more (the display's rate where it is 90 or 120 Hz), no throttling within 20 minutes |
| Mainstream phone | Galaxy A55, Pixel 8a, iPhone 12 or 13 | Balanced | A steady 60 fps |
| Older supported phone | Galaxy A15, Redmi Note 12, iPhone XR or 11 | Balanced, adaptive resolution allowed to drop | A steady 30 fps, the controls never late |
| Tablet | iPad (10th generation), iPad Air M1, Galaxy Tab S9 FE | Balanced | A steady 60 fps at the tablet's larger pixel count |
| Desktop, integrated graphics | Laptops with Intel Iris Xe or AMD Radeon 680M, Apple M1 | High | A steady 60 fps at 1080p |
| Desktop, discrete graphics | GeForce GTX 1060 and newer | High | The monitor's refresh rate, up to 144 fps |

Touch devices start on Low; elsewhere Auto times the GPU and the game behind the first start's menu and picks a tier. The adaptive resolution
(`src/render/quality.js`) renders fewer pixels when the GPU takes more than 95% of a frame at the frame rate the player
chose, down to 0.7 of the CSS pixel size.

Older than the bottom phone tier (WebGPU is the minimum; phones with 3 GB of memory or less, GPUs older than about
Mali-G52 or Adreno 610) the game should still start and be flyable, but there is no frame-rate promise.

## Budgets

What a frame and a start may cost, so the targets above hold with headroom. They are starting points, to be tightened
once there are measurements from real phones.

| What | Budget | Why |
| --- | --- | --- |
| Frame time on the mainstream phone | 16.7 ms at the 95th percentile | 60 fps without visible hitches |
| CPU time per frame (the "game" column below: the game's work plus `renderer.render()`) | 8 ms with the CPU slowed 4× | half a 60 fps frame; the browser, the compositor and the GPU driver need the rest |
| Draw calls | about 100 at Balanced, 200 at High, at today's cost per draw call | each costs 65 to 90 µs of CPU with the CPU slowed 4× (below), so 100 is 6.5 to 9 ms; more once that cost comes down |
| Triangles drawn | 1 million at Balanced, 2 million at High | phone vertex throughput, with room for authored aircraft |
| Shadow map | 1024² at Balanced, 2048² at High (as today) | the shadow pass draws the near scene a second time |
| First visit download | 1.5 MB compressed before the menu | start in a few seconds on a mobile connection |
| One aircraft model | 1 MB, Draco or meshopt geometry and KTX2 textures | loaded in the background, cached offline by the service worker |
| Memory | 500 MB for the tab, GPU included | leaves room on a 4 GB phone, where the browser closes tabs that use too much |

## How it is measured

`node tests/perf.js` starts the real game in the installed Chrome on this
machine's GPU, in real time, with the frame rate uncapped (`--disable-gpu-vsync --disable-frame-rate-limit`) so a
frame time is what a frame costs rather than the display's 16.7 ms. The adaptive resolution is held still so runs
compare. Three set-ups:

- **High**: Graphics High, 1280×720 at 1× pixels.
- **Balanced**: Graphics Balanced, 1280×720 at 1× pixels.
- **Balanced, phone screen, CPU ÷4**: Graphics Balanced on an 844×390 screen at 3× pixels (a landscape phone; the
  game draws it at its 1.3× cap, 1097×507), with Chrome's CPU throttling at 4×. This is a rough stand-in for a
  mid-range phone's CPU; it doesn't slow the GPU, so it says nothing about a phone's GPU.

Each goes through six scenes, each settled for 1.5 s (4 s for the first of each kind, while the shaders compile and
the scenery and shadows build, or the first terrain streams in) and then sampled for 5 s (`--secs=` changes that):

- **strip**: parked on the home island's runway at 10:00, fair weather: the most scenery in view.
- **climbout**: 120 m up, 700 m past the runway, climbing away from the island at 75 kt.
- **low-sea**: 40 m over the sea at 85 kt, turned away from the island, at 15:00.
- **coast-low**, **land-high**, **hills-low** (step 5a-3): the streamed terrain, flown fast so tiles keep coming in
  (the aircraft is carried on at 150 or 250 m/s on top of its own speed): 150 m up along a generated coast 550 km from
  home; 2,500 m over a continent 2,100 km away; 250 m over its cold uplands 4,100 km away. The terrain's own lines
  follow: tiles drawn, their memory, tiles still to come and the stream's own time a frame on the main thread.

Single runs vary, more so when the machine is busy: to compare a change, run each side three times and compare the
medians (`--json=<file>` writes a run's numbers for that).

Columns: the average and 95th-percentile time between frames and the frame rate; the CPU time of the game's own frame
(`frame()` in `src/main.js`: physics, scenery updates, the HUD, and the call to `renderer.render()`), and how much of
that is `renderer.render()` (three.js walking the scene, updating uniforms, recording and submitting draw calls); and
`renderer.info`'s draw calls and triangles for the frame.

### A cost is measured in one page

Two pages are not alike for minutes after they load: one may still be streaming, warming or at another clock. A feature that
can be switched off while the game runs is measured on and off in one page, in turns (on, off, on, off), from well after
setting down, with every pass's time and draws listed. The lake mirror (31 December 2026) read as +1.0 ms of GPU time between
two pages, and as nothing at all in one (14.02 ms on, 14.06 off); what it did cost was processor time, which the same run showed.

## Baseline: step 1a (13 December 2026)

This machine: Windows 11, a Ryzen 5 5600X and a GeForce RTX 5060 Ti (the browser reports "nvidia blackwell"), Chrome
158 headless. The machine wasn't idle (other work ran alongside), and the CPU-throttled set-up varied by up to 2×
between runs, so each row is the median of three runs of `node tests/perf.js` and `node tests/perf.js --webgl`, with
the range of the three averages in brackets. Times are milliseconds.

| Backend | Set-up | Scene | Frame, avg ms (range) | Frame, p95 ms | fps | Game ms | of which render() | Draw calls | Triangles | Pixels |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| WebGPU | High | strip | 2.6 (1.8–2.9) | 4.2 | 384 | 2.3 | 2.1 | 226 | 820k | 1280×720 |
| WebGPU | High | climbout | 2.0 (1.6–2.6) | 2.9 | 499 | 1.7 | 1.6 | 168 | 757k | 1280×720 |
| WebGPU | High | low-sea | 3.4 (2.2–3.5) | 5.3 | 296 | 3.0 | 2.8 | 339 | 809k | 1280×720 |
| WebGPU | Balanced | strip | 2.2 (1.6–2.3) | 3.7 | 457 | 1.8 | 1.7 | 185 | 373k | 1280×720 |
| WebGPU | Balanced | climbout | 1.5 (1.3–2.0) | 2.7 | 645 | 1.3 | 1.2 | 158 | 350k | 1280×720 |
| WebGPU | Balanced | low-sea | 2.4 (1.6–2.6) | 4.2 | 416 | 2.0 | 1.9 | 237 | 361k | 1280×720 |
| WebGPU | Balanced, phone screen, CPU ÷4 | strip | 19.9 (11.6–20.6) | 35.9 | 50 | 16.7 | 14.5 | 185 | 373k | 1097×507 |
| WebGPU | Balanced, phone screen, CPU ÷4 | climbout | 15.6 (10.5–16.7) | 34.7 | 64 | 12.6 | 10.8 | 158 | 349k | 1097×507 |
| WebGPU | Balanced, phone screen, CPU ÷4 | low-sea | 20.1 (13.9–20.2) | 33.6 | 50 | 16.7 | 15.2 | 239 | 379k | 1097×507 |
| WebGL2 | High | strip | 3.1 (2.3–3.1) | 4.8 | 324 | 2.7 | 2.6 | 226 | 820k | 1280×720 |
| WebGL2 | High | climbout | 2.5 (1.7–2.6) | 3.9 | 402 | 2.1 | 2.0 | 168 | 756k | 1280×720 |
| WebGL2 | High | low-sea | 3.9 (2.7–4.1) | 6.3 | 254 | 3.5 | 3.3 | 340 | 810k | 1280×720 |
| WebGL2 | Balanced | strip | 2.4 (1.8–2.4) | 4.0 | 421 | 2.0 | 1.9 | 185 | 373k | 1280×720 |
| WebGL2 | Balanced | climbout | 2.1 (1.7–2.2) | 3.6 | 471 | 1.8 | 1.6 | 158 | 350k | 1280×720 |
| WebGL2 | Balanced | low-sea | 2.9 (2.7–3.0) | 4.9 | 341 | 2.5 | 2.4 | 237 | 361k | 1280×720 |
| WebGL2 | Balanced, phone screen, CPU ÷4 | strip | 21.8 (19.4–22.8) | 41.0 | 46 | 19.0 | 16.9 | 185 | 373k | 1097×507 |
| WebGL2 | Balanced, phone screen, CPU ÷4 | climbout | 16.9 (13.5–22.5) | 35.8 | 59 | 14.3 | 12.7 | 158 | 349k | 1097×507 |
| WebGL2 | Balanced, phone screen, CPU ÷4 | low-sea | 24.5 (18.5–30.3) | 45.0 | 41 | 21.2 | 19.5 | 239 | 378k | 1097×507 |

What it says:

- On this desktop everything runs at several hundred frames a second. Balanced costs less than High through fewer
  draw calls and triangles (coarser terrain and vegetation, fewer clouds, plainer airfields) and the smaller shadow
  map.
- Almost all of the CPU time per frame is in `renderer.render()`; the game's own work (physics, scenery, HUD) is
  0.1 to 0.2 ms, or 1.5 to 2.2 ms with the CPU slowed 4×.
- With the CPU slowed 4× the frame costs 13 to 21 ms of CPU, against a budget of 8: **the CPU side, through draw
  calls, is the first thing to fix for phones.** At 65 to 90 µs per draw call, the budget allows about 100 draws at
  Balanced; the home strip has 185.
- The low-sea scene draws the most (237 to 340 draws) although it shows the least. Every island in view is drawn in
  full (only far forests are thinned), however far away and hazy, which is the likely reason: culling islands by
  distance, and plainer far islands, are worth trying first. (Step 1b did that: below.)

## Step 1b: fewer draw calls (13 December 2026)

What changed, none of it visible in the screenshots (`tests/shots.js` scenes 1–9 match step 1a on both backends):

- **Static batching** (`src/render/batch.js`): `bake(root)` merges every visible mesh under a root that doesn't move
  against it into one mesh per material and shadow setting, and hides the originals. The plane's airframe is merged
  (and each moving part within itself: gear legs, propeller, control surfaces), so it draws 22 meshes instead
  of 32; the replay's ghost plane is batched the same way.
- **Airfields:** each strip is split into the strip with its lights, and a *detail* group (paint, hangar, terminal,
  tank, windsock mast, parked sister plane, signs) that is merged. The PAPI boxes are one instanced mesh per strip
  (colours set per instance), the threshold and edge bulbs another, and both runway numbers share one texture and
  material.
- **Distance:** an airfield's detail group is dropped beyond 7 km (High) or 5 km (Balanced), where a hangar is a
  speck in the haze; palm trunks (20 cm thick) beyond 2.5 km. The strip, its lights and the fronds stay.
- **Clouds** are frustum-culled: their bounding spheres are padded by the largest puff (the puffs are pushed out to
  their corners in the vertex shader), so the clouds behind you are no longer drawn.

Medians of three runs each side, the same machine and session (the "before" runs were made just before the changes,
so they differ a little from the step 1a table above, which was another session):

| Backend | Set-up | Scene | Frame, avg ms | Frame, p95 ms | Game ms | of which render() | Draw calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| WebGPU | High | strip | 3.2 → 1.8 | 4.2 → 2.4 | 2.8 → 1.5 | 2.6 → 1.4 | 226 → 145 | 820k → 788k |
| WebGPU | High | climbout | 2.9 → 1.8 | 3.8 → 2.3 | 2.4 → 1.5 | 2.3 → 1.4 | 168 → 118 | 756k → 691k |
| WebGPU | High | low-sea | 4.1 → 2.0 | 5.2 → 2.9 | 3.6 → 1.7 | 3.4 → 1.6 | 340 → 193 | 809k → 749k |
| WebGPU | Balanced | strip | 2.6 → 1.5 | 4.8 → 2.1 | 2.2 → 1.3 | 2.0 → 1.2 | 185 → 131 | 373k → 356k |
| WebGPU | Balanced | climbout | 2.1 → 1.3 | 3.2 → 1.9 | 1.7 → 1.0 | 1.6 → 0.9 | 158 → 114 | 350k → 318k |
| WebGPU | Balanced | low-sea | 2.7 → 1.7 | 4.0 → 2.7 | 2.3 → 1.4 | 2.1 → 1.2 | 236 → 159 | 360k → 333k |
| WebGPU | Balanced, phone screen, CPU ÷4 | strip | 14.1 → 11.0 | 20.6 → 15.7 | 11.9 → 9.0 | 10.5 → 7.7 | 185 → 132 | 373k → 356k |
| WebGPU | Balanced, phone screen, CPU ÷4 | climbout | 15.9 → 10.8 | 33.4 → 15.5 | 12.3 → 8.2 | 10.6 → 6.9 | 158 → 114 | 350k → 319k |
| WebGPU | Balanced, phone screen, CPU ÷4 | low-sea | 22.6 → 10.6 | 32.4 → 14.0 | 19.0 → 8.5 | 17.3 → 7.7 | 238 → 162 | 376k → 351k |
| WebGL2 | High | strip | 3.3 → 2.3 | 6.4 → 3.4 | 3.0 → 2.0 | 2.8 → 1.9 | 226 → 145 | 820k → 788k |
| WebGL2 | High | climbout | 2.8 → 3.1 | 4.3 → 2.7 | 2.3 → 2.8 | 2.2 → 2.7 | 168 → 118 | 756k → 696k |
| WebGL2 | High | low-sea | 4.3 → 2.0 | 5.8 → 2.9 | 3.9 → 1.7 | 3.7 → 1.6 | 340 → 185 | 810k → 742k |
| WebGL2 | Balanced | strip | 2.4 → 1.5 | 3.1 → 2.1 | 2.1 → 1.3 | 2.0 → 1.2 | 185 → 132 | 373k → 356k |
| WebGL2 | Balanced | climbout | 2.3 → 1.3 | 3.1 → 1.7 | 2.0 → 1.1 | 1.8 → 1.0 | 158 → 115 | 350k → 319k |
| WebGL2 | Balanced | low-sea | 3.0 → 2.0 | 4.0 → 3.0 | 2.6 → 1.7 | 2.5 → 1.5 | 237 → 159 | 361k → 332k |
| WebGL2 | Balanced, phone screen, CPU ÷4 | strip | 19.1 → 14.8 | 33.4 → 28.3 | 16.7 → 12.5 | 15.0 → 11.1 | 185 → 133 | 373k → 356k |
| WebGL2 | Balanced, phone screen, CPU ÷4 | climbout | 15.6 → 12.4 | 31.3 → 15.6 | 13.0 → 10.1 | 11.5 → 8.7 | 158 → 114 | 349k → 318k |
| WebGL2 | Balanced, phone screen, CPU ÷4 | low-sea | 21.5 → 16.7 | 35.3 → 33.4 | 18.7 → 14.1 | 17.3 → 13.0 | 239 → 163 | 378k → 349k |

What it says:

- Draw calls fall by 30 to 45% everywhere; the most in the low-sea scene (340 → 190 at High), where far islands with
  airfields filled the view.
- On the throttled phone set-up the CPU time per frame falls from 12–19 ms to 8–9 ms on WebGPU, and from 13–19 ms
  to 10–14 ms on WebGL2: WebGPU is now at or near the 8 ms budget, WebGL2 not yet.
- `render()` time follows the draw calls almost linearly, as the step 1a analysis predicted; triangles fall a
  little (far palm trunks and far airfields).
- The WebGL2 High climbout row went the wrong way (2.8 → 3.1 ms) in the median; its three runs ranged widely and the
  scene draws fewer objects than before, so it is noise from the busy machine (a Blender job ran alongside).
- What is left at the home strip (High, 145): the shadow pass (the near scene drawn again), the instanced vegetation (three meshes
  per island, each drawn in both passes), the plane's moving parts (about 20 with their shadows), the strip lights
  and markings, the clouds in view and the sky, sea and terrain. Next: fewer shadow casters (vegetation beyond the
  shadow box, the plane's small parts), one batched mesh for all islands' vegetation (`BatchedMesh`), and render
  bundles on WebGPU.

## Step 4a: aircraft models and the post chain (14 December 2026)

Same machine and harness as before; `tests/perf.js` gained `--setups=High,Balanced,Phone` and `--fx={...}` (the post
effects set by hand, as in Settings, Graphics). Frame time, average, ms; draw calls and triangles for the whole frame.

| Setup | Scene | Before (WebGPU) | After (WebGPU) | Before (WebGL2) | After (WebGL2) |
| --- | --- | --- | --- | --- | --- |
| High | strip | 1.68, 149 draws, 788k tris | 4.82, 160 draws, 859k tris | 1.92 | 17.7 (with GTAO), 3.7 without |
| High | climbout | 1.50 | 4.36 / 4.66 | 2.68 | 10.2 (with GTAO), 2.3 without |
| High | low-sea | 1.59 | 3.54 / 5.51 | 3.67 | 14.5 (with GTAO), 3.3 without |
| Balanced | strip | 1.13, 129 draws, 356k tris | 1.40 / 2.69, 134–138 draws, 431k tris | 2.65 | 2.71 |
| Balanced | climbout | 1.03 | 1.75 / 2.42 | 2.33 | 2.44 |
| Balanced | low-sea | 1.23 | 2.52 / 3.12 | 2.86 | 1.92 |

What the effects cost on WebGPU at High (strip / climbout / low-sea, one run each): the whole chain 4.4–5.5 ms; without
GTAO 4.4 / 4.2 / 5.1; without GTAO and with FXAA in place of TRAA 2.6 / 2.6 / 4.6. TRAA is the dearest (about 1.5 ms of
CPU time per frame in `render()`), GTAO about 0.4 ms. On WebGL2, GTAO cost 30 to 50 ms a frame (with SMAA as well as
with TRAA), against 1.5–2.7 ms with every effect off: **GTAO is now on by itself only on WebGPU** (it can still be
switched on in the settings). With it off, WebGL2 High is 2.3–3.7 ms.

The models: the flown plane adds about 75k triangles (356k → 431k at Balanced, drawn twice with the shadow pass), and
about 5 draw calls (its moving parts). Static batching gains nothing on them: they come merged by material.

**Phone screen, CPU ÷4 (Balanced): not settled, and probably over budget.** Repeated runs of the same build gave 6.5 to
17.5 ms (WebGPU, strip and climbout) and 3.3 to 18.3 ms (WebGL2) where step 1b's runs agreed within a millisecond; the
machine was shared with a Blender session during these runs. The low-sea scene, the steadiest, went from 9.1–11.8 ms to
13–17.5 ms on WebGPU. With every post effect off but the tone curve (`--fx={"aa":"off","lens":false}`) the WebGPU runs
gave 10.1 and 18–25 ms, so the chain's own passes (one full-screen pass for the grade and FXAA) are not most of it; the
extra triangles of the model and its shadow are the likelier cost. Balanced is over the 8 ms CPU budget here and was
already at its edge before this step. To do: measure again on a quiet machine; if the model is the cost, fly the far
model (`*_lod1.glb`, a quarter the size) on Balanced outside the cockpit view.

## Step 4b: the island scenery (14 December 2026)

Same machine and harness; `tests/perf.js` now waits for the scenery (`__sky.sceneryReady()`) before measuring and
gained `--noenv` (the same build without the scenery). "Before" is the step 4a build with the old aircraft files;
"after" includes the polished, Draco-compressed aircraft (far fewer triangles), so the triangle counts mostly show
that, not the scenery. One run each; average frame time in ms, draw calls, triangles.

| Setup | Scene | Before WebGPU | After WebGPU | Before WebGL2 | After WebGL2 |
| --- | --- | --- | --- | --- | --- |
| High | strip | 5.22, 159 draws, 859k | 3.48, 254 draws, 260k | 2.69, 159 | 4.29, 137 |
| High | climbout | 4.67, 132, 766k | 3.27, 91, 186k | 2.13, 131 | 3.09, 90 |
| High | low-sea | 5.62, 200, 813k | 3.47, 168, 350k | 2.89, 193 | 3.97, 158 |
| Balanced | strip | 2.47, 134, 431k | 2.24, 125, 187k | 1.67, 133 | 2.68, 113 |
| Balanced | climbout | 2.42, 114, 393k | 2.02, 75, 153k | 1.48, 118 | 2.38, 73 |
| Balanced | low-sea | 2.75, 162, 408k | 1.97, 136, 243k | 1.84, 169 | 2.60, 132 |
| Phone, CPU ÷4 | strip | 3.12 (noisy) | 11.7 | 12.87 | 23.2 |
| Phone, CPU ÷4 | climbout | 8.58 | 11.7 | 10.43 | 21.3 |
| Phone, CPU ÷4 | low-sea | 12.75 | 13.3 | 14.34 | 23.3 |

The phone rows for WebGPU are after the two fixes below; the WebGL2 phone rows are from the first run, before them.
Measured the same afternoon without the scenery (`--noenv`), the WebGPU phone setup was 9.2 / 8.5 / 10.4 ms: **the
scenery costs about 2.5–3 ms of CPU time per frame on the throttled phone** (about 0.7 ms on the desktop), nearly all
of it inside `renderer.render()`. The first measurement was worse (15–16 ms); two changes brought it down: per-object
frustum culling off on the batches (three.js walks every instance of every batch for every pass to cull them; the
plants are already limited to those near the camera) and, on Balanced, no shadows from the plants and a shorter model
range (40 m full model, 150 m decimated, impostors beyond).

**After the review fixes** (same day; palms keep their full model to 200 m on High and 110 m on Balanced, impostors
recoloured, foliage alpha kept far off). One run each, average ms and draws; "without" is `--noenv`, the same build
with no scenery:

| Setup | Scene | WebGPU | WebGPU without | WebGL2 | WebGL2 without |
| --- | --- | --- | --- | --- | --- |
| High | strip / climbout / low-sea | 3.27 / 3.22 / 3.30 | | 3.60 / 2.91 / 3.46 | |
| Balanced | strip / climbout / low-sea | 1.74 / 1.54 / 1.72 | | 2.23 / 2.11 / 2.36 | |
| Phone, CPU ÷4 | strip | 12.0 (158 draws) | 9.1 (134) | 17.3 (138) | 11.6 (139) |
| Phone, CPU ÷4 | climbout | 11.4 (149) | 8.8 (115) | 16.5 (132) | 10.1 (117) |
| Phone, CPU ÷4 | low-sea | 13.5 (176) | 11.4 (167) | 20.0 (157) | 13.1 (169) |

**Against the 8 ms phone budget: every phone row is over it, with or without the scenery.** The game without the
scenery is already at 8.8–13 ms on this throttled setup; the scenery adds about 2.5–3 ms on WebGPU and 5–6 ms on
WebGL2, almost all of it CPU time inside `renderer.render()`. Two things were tried and measured:

- An `InstancedMesh` per plant kind and material on WebGPU in place of the `BatchedMesh` per material: the same frame
  time and draw count within noise (phone 13.2 / 11.5 / 12.7 ms against 13.7 / 11.9 / 13.0), so it was not kept. The
  plants are not where the draws go: at the strip on Balanced most of the ~157 draws are the procedural world (about
  60 meshes), the aircraft (about 25) and the props (about 35 batches).
- The WebGPU High strip count read 895 draws in this run (205 in the runs before it, same build but for the palms'
  range): not explained yet; most likely the shadow pass's batches counted per plant on WebGPU. The frame time was
  3.3 ms, no worse.

Next for the phone: fewer props batches (merge the small airfield and village models into one atlas material), the
procedural island meshes merged per island, and the aircraft's parts merged where they don't move.

Where the time goes and what to do next (first measurement):

- On WebGPU a `BatchedMesh` is drawn as one draw per instance range (no multi-draw), so the plants' and props' batches
  cost more draws than on WebGL2 (254 against 137 at the strip on High). Instanced meshes per plant kind and band
  (about 40) would draw them in a fixed number of calls on both backends. That is the next step for the phone.
- The props are one batch per material of each model in sight (25–45 near an airfield and a village), the plants nine
  batches and one impostor mesh, wherever you are: the draw count does not grow with the number of islands.
- On WebGL2 at High the frame went from 2.1–2.9 to 3.1–4.3 ms (the ground's texture arrays, normal maps and the extra
  props); still well inside the 16 ms desktop budget.
- Downloads: the scenery is 37.3 MB (`assets/env/`), all of it lazy. Every island uses most of the models, so the first
  islands built fetch most of it in the background soon after the game starts. Balanced still downloads the ground
  textures (13 MB, 1024²) and shrinks them to 512²; half-size variants in the manifest would save phones most of that.

## Step 4c: the phone budget (14 December 2026)

Same machine and harness, phone setup only (Balanced, 844×390 at 3×, CPU ÷4). The machine was busy with other work
this day, so "before" (the step 4b commit, `git archive HEAD`) and "after" (this step, with the Blender pass's
updated assets) were run **interleaved**, three rounds of before/after on each backend, and the table gives the median
of three of the game's own time per frame (`cpu` in `tests/perf.js`: what the 8 ms budget is about), then the median
frame time and the draw counts.

| Backend | Scene | Before game ms | After game ms | Before frame | After frame | Draws before → after |
| --- | --- | --- | --- | --- | --- | --- |
| WebGPU | strip | 12.6 (14.8, 12.6, 12.5) | **7.7** (8.0, 7.5, 7.7) | 14.7 | 9.5 | 156–163 → 227–244 |
| WebGPU | climbout | 11.6 (11.3, 12.0, 11.6) | **7.0** (7.2, 6.8, 7.0) | 13.9 | 9.3 | 145–150 → 154–168 |
| WebGPU | low-sea | 13.8 (14.0, 13.8, 13.7) | **8.1** (8.1, 8.1, 8.5) | 16.2 | 10.5 | 173–176 → 157–160 |
| WebGL2 | strip | 20.1 (20.3, 20.1, 20.1) | **9.5** (9.5, 9.2, 9.5) | 22.2 | 11.2 | 140–145 → 60–63 |
| WebGL2 | climbout | 18.0 (17.9, 18.0, 18.7) | **7.7** (7.7, 7.6, 7.8) | 20.4 | 9.6 | 133–137 → 52–54 |
| WebGL2 | low-sea | 21.1 (20.6, 21.1, 21.3) | **10.8** (10.3, 11.3, 10.8) | 23.7 | 13.0 | 157–163 → 79–87 |
| WebGPU `--noenv` | strip / climbout / low-sea | 9.4 / 8.5 / 10.8 | 7.9 / 7.1 / 9.4 | | | 134–140 → 103–107 (strip) |

**Against the 8 ms budget:** WebGPU is now at or just under it (7.0–8.1 ms, low over the sea the one at 8.1); WebGL2
halved, to 7.7–10.8 ms, still over at the strip and over the sea. The scenery itself now costs about nothing on WebGPU
(7.7 ms with it against 7.9 without, at the strip: within noise), where it cost 3 ms before.

The WebGPU draw count went *up* at the strip while the time went down: on WebGPU three.js counts each copy in a
`BatchedMesh` as a draw (it has no multi-draw there), and the props now share three atlas batches with many copies
each. The CPU cost is per object the renderer visits, which `__sky.objectsIn(fn)` counts: **about 160 objects in all
passes at the strip on Balanced before, about 60 after** (the test holds it to 80).

Where the objects went (WebGPU, throttled, at the strip, every pass; profiled by wrapping the renderer's per-object
draw):

| What | Before | After | How |
| --- | --- | --- | --- |
| The aircraft | 27 main + 18 shadow | 8 + 4, plus about 5 sprites | `bakeSkinned`: every part merged per material into a `SkinnedMesh`, the moving parts as bones |
| Props (buildings, houses, boats, rocks, landmarks) | 33 main + 26 shadow | 3–6 main + 1 shadow | one texture-array atlas on Balanced (3 shared batches); each batch culled by a sphere round its live copies; shadows only from batches with a copy within 220 m |
| Airfield detail and strip | 18 | 18 | unchanged (next) |
| Clouds, sky, sea, beams, plants | about 15 | about 15 | unchanged |

Also measured and kept: the glass and the beacon beams as single-pass materials (`forceSinglePass`: a double-sided
transparent material draws twice). Measured per object on WebGL2 throttled, a skinned plane mesh costs about 0.4 ms,
a props batch about 0.25 ms, an airfield detail mesh about 0.13 ms.

Downloads on Balanced: the ground and strip maps are the `_512` files (27 maps, a quarter of the bytes of the 1024²
ones) and no ground normal maps; an island's plants, villages and landmarks are placed and fetched only once the camera
is within the tier's plant distance (5 km on Balanced, 8 km on High) of its shore.

Left for the phone: WebGL2 at the strip and over the sea (9.5 and 10.8 ms): the airfield's detail and strip objects
(about 18) merged per material, the plane's sprites (nav lights, glows) in one instanced draw, and fewer cloud
objects on Balanced. Then real phones.

## Step 5a-3: streamed terrain (14 December 2026)

Same machine and harness, all three set-ups on both backends, one run each (the "before" runs are the 5a-2 code, the
morning of the same day; the machine was otherwise idle for both). The six columns per row: average frame time, the
game's own time per frame (`cpu`), how much of it is `renderer.render()`, and draw calls.

**The home scenes**, before → after:

| Backend | Set-up | strip | climbout | low-sea |
| --- | --- | --- | --- | --- |
| WebGPU | High | 2.96 → 3.29 ms (game 2.35 → 2.63) | 2.78 → 2.89 (2.03 → 2.12) | 3.01 → 3.41 (2.34 → 2.74) |
| WebGPU | Balanced | 1.15 → 1.35 (0.89 → 1.06) | 1.06 → 1.22 (0.78 → 0.93) | 1.18 → 1.45 (0.91 → 1.16) |
| WebGPU | Phone, CPU ÷4 | 7.63 → 8.18 (6.12 → 6.64) | 7.37 → 7.83 (5.56 → 5.93) | 8.82 → 9.48 (6.77 → 7.59) |
| WebGL2 | High | 3.34 → 3.51 (3.08 → 3.23) | 2.18 → 2.32 (1.90 → 2.02) | 2.98 → 3.14 (2.67 → 2.82) |
| WebGL2 | Balanced | 1.37 → 1.43 (1.13 → 1.20) | 1.22 → 1.22 (0.97 → 0.98) | 1.38 → 1.48 (1.12 → 1.24) |
| WebGL2 | Phone, CPU ÷4 | 11.50 → 9.74 (9.73 → 8.35) | 8.74 → 8.93 (6.93 → 7.24) | 10.35 → 11.49 (8.54 → 9.77) |

Draw calls at home are unchanged (the home sea's tiles are never made; the stream costs 0.01–0.1 ms a frame there).
Most of the rise on WebGPU is `renderer.highPrecision` (each object's model-view matrix in doubles on the CPU): with it
off, Balanced measured 1.19 / 1.11 / 1.26 ms, so it costs about 15% of `render()`. It stays on: the archipelago's chain
runs 1,800 km from Home Key in the home frame, where float32 positions would shimmer by centimetres to decimetres, and
the far streamed tiles are up to 120 km out in any frame.

**The streamed terrain** (after only), frame time (game, render()), draws, tiles drawn, memory and the stream's own
time a frame:

| Backend | Set-up | coast-low | land-high | hills-low |
| --- | --- | --- | --- | --- |
| WebGPU | High | 4.08 ms (3.33, 2.92), 190 draws, 97 tiles, 4.6 MB, 0.27 ms | 3.74 (3.12, 2.43), 149, 286, 14.4 MB, 0.51 | 4.50 (3.86, 3.09), 196, 298, 15.7 MB, 0.55 |
| WebGPU | Balanced | 1.67 (1.37, 1.10), 100, 66, 3.2 MB, 0.17 | 1.62 (1.32, 0.95), 83, 147, 7.0 MB, 0.22 | 1.89 (1.59, 1.20), 105, 157, 8.5 MB, 0.27 |
| WebGPU | Phone, CPU ÷4 | 11.26 (9.25, 7.28), p95 13.4 | 11.20 (9.18, 6.58), p95 14.0 | 13.94 (11.69, 8.75), p95 22.7 |
| WebGL2 | High | 3.53 (3.19, 2.79), 187, 94, 4.5 MB, 0.22 | 3.26 (2.94, 2.27), 149, 286, 14.4 MB, 0.47 | 4.12 (3.78, 3.03), 194, 298, 15.7 MB, 0.49 |
| WebGL2 | Balanced | 1.71 (1.46, 1.20), 100, 66, 3.2 MB, 0.15 | 1.57 (1.33, 0.99), 79, 147, 7.0 MB, 0.22 | 1.87 (1.62, 1.26), 101, 157, 8.5 MB, 0.24 |
| WebGL2 | Phone, CPU ÷4 | 13.56 (11.61, 9.44), p95 15.9 | 12.24 (10.32, 7.72), p95 15.7 | 16.33 (14.17, 11.12), p95 25.3 |

On the phone set-up the stream's own work is 0.9–1.5 ms a frame (choosing the tiles; the tiles themselves are made in
the workers), and the worst frames are 32–44 ms, when several new meshes go to the GPU at once. The draw count is what
the tiles cost: each is a draw (with a per-tile uniform update), and up to two more for its trees and rocks.

**Budgets chosen** (`TIERS` in `src/data/terrain.js`). A first set (Balanced: 16 cells, split at 1.7× a tile's size,
220 tiles) measured 15–17 ms a frame on the phone set-up with 113–217 tiles and 180 draws; tiles of 32 cells split at
1.1× their size (a finer cell for its distance than before: 1/35 of it against 1/27) halved the tiles and the draws
for the same ground. Now: High 32 cells, split 1.8, view 120 km, at most 300 tiles drawn, 480 kept, 3 workers, props
to 5 km; Balanced 32 cells, split 1.1, view 60 km, at most 160 drawn, 260 kept, 2 workers, half the props to 2 km. The
tiles kept cost at most about 17 MB (High) and 9 MB (Balanced) of vertex data, plus a pool of 48 meshes' buffers.

**Against the 8 ms budget (first cut):** the home scenes are where they were (WebGPU at or under it, WebGL2 1–2 ms over
over the sea). Over the streamed terrain the phone set-up was over: 9.2–11.7 ms of game time on WebGPU and 10.3–14.2 ms
on WebGL2, in this harness's fast flight (500 kt and more over the ground), with worst frames of 32–44 ms.

### Streamed terrain within the phone budget (same day)

What changed (`world/stream.js`, `TIERS` in `src/data/terrain.js`):

- **One draw for all the tiles.** Every tile is a slot of one `BatchedMesh` (the tier's cache plus 8 slots, made once
  per tier); what was two uniforms per tile (its centre against the frame's axes, the slopes' matrix) plus its offset
  is a row of a small float texture, which the shader finds by `vertexIndex / V`. The batch sits at the camera in 2 km
  steps, so near tiles are still drawn from small numbers. Tiles are shown or hidden through the batch's per-instance
  visibility after the same frustum test; WebGL2 draws them in one multi-draw, WebGPU in merged ranges of one object.
- **Props merged:** one instanced mesh per kind (trees, rocks) for every tile within reach, refilled only when that set
  of tiles changes or the batch moves; a tile's matrices are worked out once per frame of reference.
- **Uploads spread and ordered:** a new tile writes only its own slot's vertex ranges (the slot's index stays as it
  was first written), at most `builds` a frame, the most urgent first (`pri`, not arrival order). Balanced's `builds`
  went from 2 to 1: at 2, the start of the hills scene (still filling in after the jump) showed 30–45 ms frames in two
  runs of four; at 1, none in two runs, with nothing left to come by the time it is measured.
- **Less per frame on the main thread:** the tiles are chosen every other frame (at once after a jump of 100 m or a
  move of the frame) and culled every frame; the cache is trimmed to 94% of its size when over it, so the sort is rare.
- Not needed in the end: coarser outer levels on Balanced. The triangles were never the cost on the CPU side.

Same machine and harness; "before" is the first cut above, "after" the final run. Frame time (game time), and the
worst frame in the 5 s window:

| Backend | Set-up | coast-low | land-high | hills-low |
| --- | --- | --- | --- | --- |
| WebGPU | Phone, CPU ÷4, before | 11.26 ms (game 9.25), worst 35 | 11.20 (9.18), worst 32 | 13.94 (11.69), worst 35 |
| WebGPU | Phone, CPU ÷4, after | 8.31 (6.09), worst 34.6 | 8.16 (6.04), worst 49.7 | 8.25 (6.09), worst 13.9 |
| WebGPU | Phone, CPU ÷4, after (second run) | 7.31 (5.37), worst 13.7 | 7.54 (5.56), worst 12.5 | 8.06 (5.93), worst 30.5 |
| WebGL2 | Phone, CPU ÷4, before | 13.56 (11.61), worst 34 | 12.24 (10.32), worst 33 | 16.33 (14.17), worst 34.9 |
| WebGL2 | Phone, CPU ÷4, after | 6.91 (5.23), worst 12.0 | 7.29 (5.51), worst 13.7 | 8.20 (6.18), worst 34.8 |
| WebGL2 | Phone, CPU ÷4, after (second run) | 6.81 (5.14), worst 12.8 | 7.62 (5.81), worst 33.3 | 8.26 (6.39), worst 15.4 |
| WebGPU | Balanced | 1.67 (1.37) → 1.06 (0.78) | 1.62 (1.32) → 1.08 (0.81) | 1.89 (1.59) → 1.13 (0.85) |
| WebGPU | High | 4.08 (3.33) → 2.77 (2.32) | 3.74 (3.12) → 2.87 (2.35) | 4.50 (3.86) → 2.89 (2.40) |
| WebGL2 | Balanced | 1.71 (1.46) → 0.97 (0.74) | 1.57 (1.33) → 0.99 (0.76) | 1.87 (1.62) → 1.02 (0.79) |
| WebGL2 | High | 3.53 (3.19) → 2.04 (1.71) | 3.26 (2.94) → 2.21 (1.86) | 4.12 (3.78) → 2.07 (1.74) |

Draw calls over the streamed land: WebGPU Balanced 100/83/105 → 71/78/91 (the rest of the frame is the sky, sea,
clouds and aircraft; the terrain is now 1 to 3 of them), WebGL2 Balanced 100/79/101 → 30/26/29, High 187–196 → 40–42
on WebGL2. The stream's own time a frame on the phone set-up is 0.6–0.9 ms (was 0.9–1.5). The home scenes are as
before (WebGPU phone 6.6–7.8 ms of game time, WebGL2 7.1–10.3).

**Against the budget now:** game time over the streamed terrain on the phone set-up is 5.1–6.4 ms on both backends,
under 8 ms with room to spare, and its p95 is 6.3–9.1 ms. Most windows have their worst frame at 12–17 ms, under twice
the median frame. Single frames of 27–50 ms still turn up in about a third of the windows, and as often in the home
scenes, which stream nothing (strip 27, climbout 31, low-sea 33–34 ms in the same runs): in a profiled run such a
frame's gap was about 34 ms while the game's own time in it was about 8 ms and the stream's under 3.3 ms, so the stall
is outside the frame (the browser, a garbage collection or the GPU process under the throttle), not tile uploads. Finding
those needs a trace on a real phone.

**Memory:** the batch's buffers are made whole for the tier (vertices and indices for `cache` + 8 tiles: about 17 MB on
Balanced and 30 MB on High, of which the index, the same pattern in every slot, is 7 and 13 MB), against at most 9 and
17 MB before, plus a pool. A shared index with per-slot base vertices would need multi-draw with base vertex, which
neither backend offers here.

## Step 5a-4: biomes (15 December 2026)

Same machine and harness, all three set-ups on both backends, one run each; "before" is main at the end of 5a-3
(846f645), "after" this step, measured the same afternoon. Frame time (game time), and the worst frame in the 5 s
window, over the streamed terrain:

| Backend | Set-up | coast-low | land-high | hills-low |
| --- | --- | --- | --- | --- |
| WebGPU | Phone, CPU ÷4 | 6.94 (5.33) → 7.35 (5.58), worst 12 → 28 | 7.22 (5.55) → 7.81 (5.95), worst 12 → 15 | 7.93 (6.16) → 9.19 (7.16), worst 15 → 149 |
| WebGL2 | Phone, CPU ÷4 | 6.75 (5.35) → 7.02 (5.55), worst 12 → 31 | 6.82 (5.41) → 7.43 (5.92), worst 14 → 15 | 7.51 (5.95) → 9.47 (7.72), worst 22 → 150 |
| WebGPU | Balanced | 1.17 (0.85) → 1.08 (0.77) | 1.17 (0.88) → 1.22 (0.87) | 1.24 (0.92) → 1.26 (0.94) |
| WebGPU | High | 2.95 (2.44) → 2.67 (1.92) | 3.00 (2.50) → 3.04 (2.21) | 3.18 (2.57) → 3.27 (2.51) |
| WebGL2 | Balanced | 1.08 (0.82) → 1.08 (0.81) | 1.06 (0.80) → 1.18 (0.89) | 1.11 (0.84) → 1.31 (1.02) |
| WebGL2 | High | 2.04 (1.66) → 2.29 (1.92) | 2.17 (1.79) → 2.39 (1.98) | 2.17 (1.80) → 2.77 (2.30) |

The home scenes are unchanged (within the runs' noise: phone 6.2–9.2 ms of game time before and after). Draw calls over
the land are the same give or take a few (the plants are a few batches and one impostor draw).

**Against the budget:** game time over the streamed terrain on the phone set-up is 5.6–7.7 ms on both backends, under
8 ms; hills-low, the densest (forest on every lattice cell near the aircraft), costs 1–1.8 ms more than before: the
stream's own time a frame is 0.9–1.2 ms (was 0.6–0.8: the plants' places worked out for each tile near enough), and
the rest is the plants' upkeep and the extra vertex data. Each tile takes about 19% longer to make in the workers
(the biome at every vertex; 8.8 ms against 7.4 ms in Node). The worst frame of hills-low (about 150 ms) is the one
after the harness's jump from the previous scene, when the renderer makes a new pass for the view and builds every
visible material for it, the aircraft's included; the plants' materials add about 130 ms to that one frame. Flown over
the same hills for 12 s, throttled, without a jump, no frame went over 40 ms; after a jump there from high over a
continent, the longest frames were 56–67 ms in the first second (as the first models came in) and none over 46 ms
after it.

**What it took** (measured with a CPU profile and by counting what goes to the GPU each frame):

- **Empty instanced meshes hidden.** The procedural stand-ins (four instanced meshes) stay in the scene once the
  models are in, with no instances; drawn, three.js sent their whole instance buffers to the GPU every frame (4 × 76 KB
  a frame). Hidden when empty, the stream's uploads are back to the tiles' own. This was most of the first cut's cost
  (phone hills-low 8.3–9.7 ms of game time before the fix).
- **The plants' shaders built ahead:** for three frames after the models load, every pool is drawn with one instance
  of each model shrunk to nothing, so its shaders exist for every pass before the first forest is met (that frame was
  100 ms and more on the phone set-up).
- **Small pools:** the near and middle bands hold at most 600 and 2,500 instances; each instance's matrix is a row of a
  texture sent whole when one changes, so a big pool cost a big upload for every plant that changed band.
- Not needed: the detail textures (four more samples a fragment) and the two layer weights a vertex measured no
  difference on either backend.

## Step 5a-5: settlements and airfields (15 December 2026)

Same machine and harness, all three set-ups on both backends. "Before" is main at the start of the step (a6a2e75, one
run); "first cut" the step as first finished (one run); "after" the step as merged, two runs each (both shown). A new
scene, `gen-field`, flies low (90 m) towards the mainland's gateway port from 1.2 km out along its runway: its strip,
airfield buildings and houses, and the settlements round it. Game time (ms) on the phone set-up (Balanced, phone
screen, CPU ÷4):

| Scene | WebGPU before | first cut | after | WebGL2 before | first cut | after |
| --- | --- | --- | --- | --- | --- | --- |
| strip | 7.45 | 7.43 | 7.06, 7.32 | 9.58 | 9.65 | 9.33, 9.16 |
| climbout | 6.71 | 6.41 | 6.29, 6.29 | 7.40 | 7.68 | 7.76, 7.54 |
| low-sea | 8.37 | 8.19 | 7.96, 7.92 | 11.67 | 10.71 | 10.11, 10.41 |
| coast-low | 5.92 | 5.66 | 5.55, 5.44 | 5.81 | 6.02 | 5.68, 5.68 |
| land-high | 6.18 | 7.17 | 6.44, 6.45 | 6.32 | 8.33 | 7.06, 7.15 |
| hills-low | 8.03 | 7.75 | 7.39, 7.05 | 8.14 | 8.33 | 7.70, 7.83 |
| gen-field | | 8.44 | 6.97, 6.87 | | 9.88 | 9.07, 9.00 |

Worst frames: land-high's first cut had a 119–136 ms frame (the first settlement's shaders); after, 30 ms on both.
Draw calls at gen-field on the phone set-up: WebGPU 131 → 97, WebGL2 48 → 47. Balanced and High at 1280×720 stay
where they were (gen-field: Balanced 1.12 and 1.21 ms, High 2.39 and 2.31, WebGPU and WebGL2).

**Against the budget:** everything on WebGPU is under 8 ms again, gen-field included. On WebGL2 land-high is back
under the line (7.1, 0.8 above main: the settlements' strips seen from 2.5 km up, and the HUD and map's per-frame work
for generated places), but gen-field is not: 9.0 ms. At that spot, run with parts of the scene hidden (two runs each,
the same scene order as the harness): hiding the settlements (still built) gives 7.7–7.9, hiding the streamed plants
7.0–7.1. So the settlement costs about 1.2 ms on WebGL2 there (13 draws at ~0.1 ms each on the throttled CPU: four
strips, the gateway's paint, numbers, apron and PAPI, its merged buildings and houses, the windsock, and a few in
the shadow pass), and the plants about 2 ms, 0.3 of it a single 150 ms frame that comes from the plants (hidden, it
goes) and was already there before this step (hills-low: 148 ms on main). The rest of the scene (terrain at four
levels and the coast) is about 7 ms by itself. Getting under 8 there on WebGL2 needs the plants' frame fixed and
cheaper plants on Balanced, or fewer strips drawn, which is a choice about how far settlements are seen.

**What it took** (first cut, then after):

- **One runway-number material for every strip** (`world/airfield.js`: all 36 numbers in one texture, each plate's
  corners picked from it): a material per strip was a new shader to prepare, tens of milliseconds on the phone
  set-up, whenever a settlement came within reach.
- **The next stop worked out only when something changes** (`game.js` `nextStop`): the HUD asks for it every frame.
- **The settlement's houses and airfield buildings merged** (`world/props.js` `mergedProps`, used by
  `world/fields.js`): one mesh per material at each level of detail, a single atlas material on Balanced, so a
  village is a draw or two (as a `BatchedMesh` it was a draw per house on WebGPU, which can't multi-draw). Merged
  only once near enough to be drawn; the decimated level casts no shadow. The windsock stays a prop.
- **The first settlement's shaders built ahead** (`fields.js` `warmFrame`): once the airfield models are in, a strip
  of each surface with lights, merged buildings and a stand-in house is drawn shrunk to nothing for three frames.
  That removed land-high's 120–136 ms frame.
- **Distances through the air, and small details only near by day** (`DETAIL` in `src/data/settlements.js`): a
  settlement's strip detail within 2.5 km on Balanced, the edge-light bulbs, their glow and the worn patches within
  800 m by day; seen from 2.5 km up nothing but the strip is drawn.
- **The discovery state's ID parsing kept** (`discovery.js` `placeId`, `stripOf`): the HUD, the map and the sighting
  checks asked for it many times a frame, a string split each time (0.5 ms of land-high's game time on WebGL2).
- **Moving props moved only near** (`props.animate` in `data/scenery.js`): a far windsock no longer re-sends its
  batch's matrices every frame.
- Houses drawn to 1.6 km on Balanced, 4 km on High (`TIERS.*.houses`); settlements built within 10 km, dropped beyond
  13 km.

**The two console warnings.** "CopyExternalImageToTexture … fails extracting valid resource" on WebGPU (on WebGL2:
"texSubImage2D: The source data has been detached") came from the props atlas closing a model's own pictures once
copied into the atlas, while the streamed plants (step 5a-4's boreal and tundra boulders) draw the same models with
those pictures: the atlas now leaves the plants' models' pictures alone. TSL's "Vertex attribute "normal" not found"
comes from the streamed terrain's material (`world/stream.js`, step 5a-3): its tiles carry no normals (the shader
works them out from the height gradient), but the shadow's normal bias asks for the geometry's normal and falls back
to straight up, which is near enough for ground. It is harmless and was not changed here.

## Ground cover and water (16 December 2026)

Same harness. "Before" is main (8956776), "after" this change, run back to back on both backends; then the change
alone with the cover on and off (`node tests/perf.js --nocover`, new), twice each, interleaved. **The machine was
heavily loaded by other work during these runs** (CPU near 100%), so frame times swung two to four times between runs
of the same build (main's own High strip: 8.4 ms on WebGPU, 30 ms on WebGL2; the cover-off build's High strip 40.9
then 11.2 ms) and say nothing either way here. The counts are steady:

| Scene and set-up | draws before | after | triangles before | after |
| --- | --- | --- | --- | --- |
| strip, High (WebGPU) | 494 | 497 | 560k | 1002k |
| strip, High (WebGL2) | 123 | 128 | 560k | 1002k |
| strip, Balanced (WebGPU) | 242 | 236 | 364k | 437k |
| strip, Balanced (WebGL2) | 77 | 76 | 364k | 437k |
| strip, phone set-up (WebGPU) | 248 | 243 | 395k | 468k |
| gen-field, High (WebGPU) | 110 | 132 | 214k | 1059k |
| climbout, High (WebGPU) | 390 | 420 | 456k | 517k |

Cover on against off, same build: High adds about 440k triangles at the strip and 600–800k on the generated meadows
(up to 26,000 clumps of ten tapered blades), Balanced about 73k (up to 7,000 clumps, no models, no shadows); one to
three draws (the blades, and the fern and grass-clump models on High). Nothing is drawn above 140 m (High) or 70 m
(Balanced) over the ground, so the climbout, sea and altitude scenes are unchanged within noise. Placing the clumps
costs about 0.7 ms per 31 m cell on a desktop CPU, made nearest first within 1.5 ms a frame in flight (3 ms on the
ground), and only when the camera has moved 2 m. The sea's extra noise lookups and the streamed ground's new colour
terms are a few texture reads a pixel; the shore map is redrawn when coastal streamed tiles arrive inside it, at most
twice a second.

**Still to measure on a quiet machine:** frame and game times before and after, the phone set-up above all, where the
cover is on Balanced at 42 m.

## The sky, clouds and light (16 December 2026)

What it adds: the sky dome reads a 64×48 sky-view table (one texture read, plus the cirrus layer's noise when there is
cirrus, and the stars, moon and Milky Way at night), the clouds' shading is a few more instructions each, and a
stratus deck (one draw) is drawn in scattered weather and showers. The tables are worked out on the CPU
(`render/atmosphere.js`): at once when the clock or weather jumps (about 10 ms), otherwise three rows a frame (about
0.4 ms on this desktop, about 1.5 ms on the CPU-throttled phone set-up) while one is being made, which is only after
the sun has moved 0.35° or the camera 350 m up or down. No new shadow pass or post effect, so no new quality tier:
Balanced and High draw the same sky.

`node tests/perf.js --setups=High,Balanced`, three runs each of `main` (8956776) and this branch taken in turn, the
median of each (frame time / the game's own time per frame, ms). Two other agents were running tests on this machine
at the time, so the numbers swing a lot between runs (the same build gave 6.7 and 19.0 ms on High's climb-out); the
changes go both ways and are within that noise. The draw calls are the same within the streamed tiles and clouds in
view at that moment (checked directly: with the same scene and the shadow on or off, both builds draw 493–495 at the
strip, 43–44 over the coast).

| Set-up | Scene | Frame, main | Frame, this | Game, main | Game, this |
| --- | --- | --- | --- | --- | --- |
| High | strip | 20.99 | 21.08 | 17.70 | 17.48 |
| High | climbout | 19.04 | 8.91 | 15.56 | 7.24 |
| High | low-sea | 22.11 | 13.69 | 17.23 | 10.40 |
| High | coast-low | 9.09 | 11.27 | 6.40 | 8.40 |
| High | land-high | 9.21 | 11.26 | 6.73 | 8.65 |
| High | hills-low | 10.17 | 10.31 | 6.78 | 7.39 |
| High | gen-field | 15.76 | 21.95 | 12.33 | 15.64 |
| Balanced | strip | 7.41 | 4.75 | 5.25 | 3.58 |
| Balanced | climbout | 5.67 | 6.35 | 3.27 | 4.28 |
| Balanced | low-sea | 4.65 | 4.93 | 3.47 | 3.50 |
| Balanced | coast-low | 5.11 | 7.88 | 3.05 | 4.95 |
| Balanced | land-high | 5.31 | 6.62 | 3.82 | 3.86 |
| Balanced | hills-low | 4.19 | 7.74 | 2.65 | 4.96 |
| Balanced | gen-field | 4.99 | 7.87 | 3.50 | 5.58 |

The WebGL2 backend and the throttled phone set-up ran once each on this branch with no page errors; their numbers
were as noisy and are not recorded here. These should be measured again on a quiet machine.

## Flora in the game: meadows and undergrowth (16 December 2026)

The ground cover drawn as the Blender clumps (denser near the camera: High 0.55 m spacing, all to 24 m, thinning to
90 m; Balanced 1 m to 42 m with three models), the undergrowth on the generated land (models only, to 230 m High,
90 m Balanced), and the sun through the leaves (a few instructions a fragment in the foliage materials). `node
tests/perf.js`, WebGPU, RTX 5060 Ti, 1280×720, before (main at a322759, the sky round) and after (this branch), three
runs each alternating. **The machine was busy with other work throughout** (another agent's test suite, CPU load
about 70%): the "before" runs alone ranged from 5.4 to 13.7 ms at the strip on High, so the times below are medians
of noisy runs and only the draw calls and triangles (from the last pair) are firm.

| Tier | Scene | before ms (median) | after ms (median) | draws before | after | triangles before | after |
| --- | --- | --- | --- | --- | --- | --- | --- |
| High | strip | 10.82 | 16.11 | 498 | 512 | 1003k | 1240k |
| High | climbout | 8.57 | 10.00 | 362 | 404 | 472k | 508k |
| High | low-sea | 8.14 | 8.59 | 121 | 121 | 327k | 322k |
| High | coast-low | 8.78 | 8.90 | 45 | 113 | 133k | 331k |
| High | land-high | 4.51 | 7.19 | 58 | 113 | 143k | 292k |
| High | hills-low | 7.41 | 7.68 | 52 | 134 | 139k | 339k |
| High | gen-field | 10.62 | 14.68 | 158 | 175 | 1122k | 1321k |
| Balanced | strip | 4.36 | 5.52 | 261 | 245 | 437k | 427k |
| Balanced | climbout | 3.43 | 4.00 | 187 | 167 | 317k | 316k |
| Balanced | low-sea | 2.96 | 4.28 | 166 | 157 | 266k | 266k |
| Balanced | coast-low | 4.28 | 4.90 | 29 | 28 | 124k | 119k |
| Balanced | land-high | 3.66 | 5.51 | 41 | 64 | 150k | 206k |
| Balanced | hills-low | 3.39 | 4.10 | 40 | 37 | 155k | 147k |
| Balanced | gen-field | 4.05 | 6.82 | 89 | 90 | 240k | 240k |

On High the cover's models add about 0.2 M triangles at the strip and the generated field, and the undergrowth's
models up to about 80 draws over generated land seen from low down (each kind's LOD0 and LOD1 a batch). Balanced keeps
its draws and triangles about where they were. The extra milliseconds (roughly 1 to 4 on High, 1 to 3 on Balanced) are
within the noise of these runs; they should be measured again on a quiet machine, with `--nocover` for the cover's
own share.

## The sky, second round: volumetric clouds and cascaded shadows (16 December 2026)

What it adds. On High: four shadow cascades of 2048² (the scene's shadow casters drawn four times instead of once; the
streamed ground now casts too, which is most of the extra draws over land: coast-low 142 → 406), the volumetric
clouds (WebGPU only: a half-resolution march of up to 110 steps with six light samples each, a coarse march for the
clouds' distance, the temporal pass and the upsampling: four full-screen passes, three at half resolution; tier: the
`clouds` effect, on by itself on High with WebGPU, off on Balanced and WebGL, *3D clouds* in Settings), and the 64³
cloud noise made while the game loads (about 0.25 s on this desktop, only when the effect will run). On every
setting: the cover map (redrawn on the CPU every 20 frames, a 256² texture upload), the clouds' shadows as one texture
read in place of a 30-cloud loop, the baked puff atlas (made once, 256², a few ms), and the leaves' glow reading the
sun's shadow (one more shadow lookup per foliage pixel).

`node tests/perf.js --setups=High,Balanced`, two runs each of `main` (9391418) and this branch taken in turn (frame
time, the two runs' lower and higher; the game's own time per frame, the lower; draw calls). Other agents' tests were
running on this machine part of the time, so the higher numbers swing; compare the lower ones.

| Set-up | Scene | Frame, main | Frame, this | Game, main | Game, this | Draws, main | Draws, this |
| --- | --- | --- | --- | --- | --- | --- | --- |
| High | strip | 7.24 / 12.23 | 9.37 / 13.76 | 6.46 | 8.51 | 512 | 589 |
| High | climbout | 4.02 / 7.38 | 9.09 / 9.60 | 3.31 | 8.08 | 343 | 392 |
| High | low-sea | 3.64 / 5.71 | 6.51 / 8.53 | 2.81 | 5.44 | 121 | 136 |
| High | coast-low | 2.76 / 4.29 | 5.03 / 8.52 | 2.51 | 3.87 | 142 | 406 |
| High | land-high | 3.18 / 4.80 | 5.87 / 7.59 | 2.37 | 4.72 | 124 | 381 |
| High | hills-low | 3.25 / 5.71 | 5.23 / 8.04 | 2.51 | 4.04 | 153 | 508 |
| High | gen-field | 7.46 / 12.59 | 13.48 / 13.60 | 6.56 | 12.10 | 182 | 438 |
| Balanced | strip | 1.86 / 3.13 | 3.41 / 3.80 | 1.55 | 2.88 | 257 | 245 |
| Balanced | climbout | 1.41 / 2.00 | 2.15 / 2.34 | 1.08 | 1.67 | 184 | 170 |
| Balanced | low-sea | 1.55 / 2.39 | 2.53 / 2.58 | 1.19 | 2.01 | 162 | 158 |
| Balanced | coast-low | 1.13 / 1.84 | 2.03 / 2.20 | 0.81 | 1.53 | 73 | 72 |
| Balanced | land-high | 1.26 / 2.47 | 2.73 / 2.73 | 0.94 | 2.07 | 80 | 74 |
| Balanced | hills-low | 1.32 / 2.33 | 2.46 / 2.54 | 0.97 | 1.89 | 89 | 77 |
| Balanced | gen-field | 1.42 / 2.73 | 2.89 / 2.94 | 1.10 | 2.30 | 93 | 93 |

So on this desktop High costs about 2 to 6 ms more a frame (still 75 to 200 fps uncapped) and Balanced about 1 ms
more (still well over 300 fps). The volumetric clouds' own share could not be told apart from the noise: High with
`--fx={"clouds":false}` and with them, taken in turn twice while the machine was busy, came out 8.9–33 ms and
9.1–18.6 ms, each faster than the other in some scenes. The cascades and the ground's casting are the larger part
(the draws). To measure again on a quiet machine, and on the throttled phone set-up (unchanged in what it draws:
Balanced has neither the cascades nor the volumetric clouds); if the cascades prove too dear on weaker desktops,
three cascades or the ground not casting (`src/data/terrain.js` `shadows`) are the first things to try.

## Flora, third round: flower heads, swaying bushes, home undergrowth, far tree shadows (18 December 2026)

What it adds. On every setting: the flower heads cut to a shape in the blade material (a few ALU ops and an alpha
test per head pixel, no new draws), the bushes' and saplings' sway (one vertex offset in the plants' own materials,
no new draws), and the home islands' undergrowth (2,773 bushes, logs, stumps, stones and saplings on the nine home
islands, placed once when an island is built, drawn by the streamed plants' batches: one draw per material and band,
shared with the generated land). On High only: the far plants' shadows, the impostor cards drawn upright and turned
to the sun into shadow cascades 2 to 4 with an alpha test, one more draw per cascade, culled by the cascades' own
frusta (`?nofarshadows` turns them off).

`node tests/perf.js --setups=High,Balanced`, two runs of `main` (cfcb3e3) and four of this branch taken in turn, and
two of this branch with `--query=nofarshadows` (High only). Frame time is the runs' lower and higher; the game's own
time per frame is the lowest; draws are from the first run (they swing by a few tens with what has streamed in).

| Set-up | Scene | Frame, main | Frame, this | Game, main | Game, this | Draws, main | Draws, this | Frame, no far shadows | Game | Draws |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| High | strip | 10.99 / 14.08 | 10.90 / 17.07 | 10.02 | 9.95 | 589 | 680 | 9.94 / 12.32 | 9.10 | 677 |
| High | climbout | 6.82 / 15.05 | 6.28 / 9.54 | 5.97 | 5.45 | 435 | 421 | 5.98 / 9.23 | 5.15 | 408 |
| High | low-sea | 6.11 / 13.37 | 5.49 / 7.04 | 5.09 | 4.49 | 137 | 139 | 5.02 / 5.65 | 4.10 | 136 |
| High | coast-low | 4.75 / 13.22 | 4.10 / 6.26 | 3.63 | 3.96 | 87 | 420 | 4.00 / 5.28 | 3.83 | 440 |
| High | land-high | 5.10 / 8.49 | 4.54 / 7.02 | 4.09 | 3.56 | 327 | 381 | 4.96 / 6.47 | 3.99 | 399 |
| High | hills-low | 5.26 / 8.02 | 4.99 / 6.69 | 4.10 | 3.96 | 353 | 462 | 4.80 / 7.53 | 3.91 | 494 |
| High | gen-field | 8.84 / 14.18 | 9.14 / 12.37 | 7.86 | 8.20 | 438 | 442 | 10.83 / 11.75 | 9.71 | 439 |
| Balanced | strip | 1.95 / 3.66 | 1.96 / 3.14 | 1.62 | 1.66 | 262 | 263 | | | |
| Balanced | climbout | 1.55 / 3.53 | 1.49 / 1.86 | 1.19 | 1.14 | 185 | 183 | | | |
| Balanced | low-sea | 1.55 / 4.98 | 1.57 / 2.70 | 1.20 | 1.23 | 166 | 162 | | | |
| Balanced | coast-low | 1.25 / 3.76 | 1.31 / 1.65 | 0.92 | 0.96 | 64 | 74 | | | |
| Balanced | land-high | 1.66 / 2.70 | 1.64 / 2.10 | 1.26 | 1.24 | 74 | 76 | | | |
| Balanced | hills-low | 1.53 / 1.63 | 1.58 / 2.05 | 1.14 | 1.21 | 85 | 82 | | | |
| Balanced | gen-field | 1.84 / 1.84 | 1.62 / 2.15 | 1.46 | 1.28 | 93 | 93 | | | |

So the frame time is the same as main's within the noise on both settings. The draws at the home strip on High go up
by about 90: the undergrowth's batches in the view and in the four cascades (on Balanced, with one shadow map and
the undergrowth's shorter reach, by one). The far shadows themselves cost a few draws (strip 677 → 680) and nothing
that shows in the frame time; the coast-low line of `main` (87 draws) caught the scene before its tiles had streamed
in. The flower heads and the sway add no draws. The Balanced object budget check (80 objects at the strip) still
passes with 74. The home undergrowth makes the streamed plants' models load at home too (they were loaded only over
generated land before); they are the same models, cached once.

## The sky, third round: soft cloud edges, cheaper cascades (18 December 2026)

What changes. On High: the streamed ground casts into the two nearest shadow cascades only (it was in all four), and
the two far cascades are redrawn every other frame by turns; the volumetric march's two paces (long strides in clear
air, short steps once in cloud: about as many samples as before where there is cloud, fewer where there is not), the
lobe noise (one more 3D texture read a sample), the per-frame sub-pixel jitter (free). On every setting: one ground
height lookup per frame for the clouds' lift (a cloud a frame, by turns).

`node tests/perf.js --setups=High,Balanced`, two runs each of `main` (ad55ae8) and this branch taken in turn, and two
of this branch with `--fx={"clouds":false}` (High), on a quiet machine (no other tests running). Frame time is the
two runs; game time the lower; draws from the first run.

| Set-up | Scene | Frame, main | Frame, this | Game, main | Game, this | Draws, main | Draws, this | Frame, this without 3D clouds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| High | strip | 10.06 / 9.41 | 9.32 / 10.44 | 8.59 | 8.55 | 680 | 648 | 9.16 / 9.91 |
| High | climbout | 5.79 / 5.75 | 5.57 / 5.64 | 4.93 | 4.79 | 417 | 400 | 5.14 / 5.25 |
| High | low-sea | 5.10 / 5.01 | 4.80 / 4.81 | 4.02 | 3.86 | 139 | 126 | 4.49 / 4.45 |
| High | coast-low | 3.93 / 3.89 | 4.00 / 4.18 | 3.74 | 3.08 | 441 | 313 | 3.73 / 3.86 |
| High | land-high | 4.49 / 4.44 | 4.66 / 4.16 | 3.38 | 3.27 | 432 | 283 | 3.79 / 3.75 |
| High | hills-low | 4.60 / 4.63 | 4.36 / 4.43 | 3.66 | 3.37 | 529 | 342 | 4.07 / 4.00 |
| High | gen-field | 8.72 / 8.56 | 8.84 / 8.79 | 7.68 | 7.94 | 443 | 310 | 8.51 / 9.13 |
| Balanced | strip | 1.89 / 1.90 | 1.91 / 2.22 | 1.60 | 1.60 | 267 | 267 |  |
| Balanced | climbout | 1.44 / 1.44 | 1.42 / 1.43 | 1.09 | 1.09 | 186 | 186 |  |
| Balanced | low-sea | 1.55 / 1.52 | 1.53 / 1.53 | 1.19 | 1.19 | 164 | 164 |  |
| Balanced | coast-low | 1.29 / 1.19 | 1.24 / 1.22 | 0.87 | 0.88 | 74 | 74 |  |
| Balanced | land-high | 1.32 / 1.36 | 1.32 / 1.34 | 1.00 | 1.00 | 80 | 80 |  |
| Balanced | hills-low | 1.35 / 1.38 | 1.38 / 1.39 | 1.01 | 1.03 | 88 | 89 |  |
| Balanced | gen-field | 1.40 / 1.47 | 1.47 / 1.46 | 1.10 | 1.15 | 93 | 93 |  |

So the draws over land on High drop by a third (coast-low 441 → 313, hills-low 529 → 342, gen-field 443 → 310) and
the frame time is the same as main's or a little lower; Balanced is unchanged. Against the numbers before the second
round of the sky (the table above it, a busier day) High is now about 1 to 1.5 ms dearer over land and sea
(coast-low 2.76 → 4.0, gen-field 7.46 → 8.8), most of it the cascades and the flora's third round; the strip's extra
draws are that round's undergrowth.

**The volumetric clouds' own cost**, measured at last on a quiet machine: 0.2 to 0.6 ms a frame on this desktop at
1280×720 (climbout 5.14 → 5.57, low-sea 4.47 → 4.80, coast-low 3.80 → 4.09, land-high 3.77 → 4.41, hills-low 4.04
→ 4.40; the means of two runs, without and with). Gen-field and the strip vary more between runs than that.

## The sea as a simulation (22 December 2026)

The PC was saturated by other work (Unity builds, all cores at 100%), so whole-frame times from `tests/perf.js` swung
two- to sixfold between runs of the same code, before and after alike, and say nothing about this change. (They are in
the pull request.) What the change costs is the sea's own draw, so that was timed alone: 100 renders of only the sea
into a 2560×1440 half-float target, then a wait for the GPU; the median of seven, in a page of its own. Fresh wind
(16 kt) under scattered cloud; `main` (26dfea6) and this branch in turn, two rounds. Milliseconds a draw, the two rounds.

| Backend | Setting | View | main | this |
| --- | --- | --- | --- | --- |
| WebGPU | High | 20 m up | 0.31 / 0.44 | 0.83 / 0.83 |
| WebGPU | High | 460 m up | 0.56 / 0.66 | 1.20 / 1.16 |
| WebGPU | High | by a beach | 0.35 / 0.36 | 0.87 / 0.85 |
| WebGPU | Balanced | 20 m up | 0.38 / 0.48 | 0.42 / 0.41 |
| WebGPU | Balanced | 460 m up | 0.70 / 0.61 | 0.68 / 0.77 |
| WebGPU | Balanced | by a beach | 0.36 / 0.38 | 0.43 / 0.43 |
| WebGL2 | High | 20 m up | 0.32 / 0.37 | 0.77 / 0.75 |
| WebGL2 | High | 460 m up | 0.62 / 0.64 | 1.10 / 1.21 |
| WebGL2 | High | by a beach | 0.32 / 0.34 | 0.74 / 0.86 |
| WebGL2 | Balanced | 20 m up | 0.32 / 0.35 | 0.38 / 0.41 |
| WebGL2 | Balanced | 460 m up | 0.60 / 0.62 | 0.61 / 0.64 |
| WebGL2 | Balanced | by a beach | 0.33 / 0.34 | 0.38 / 0.42 |

So High's sea costs about 0.4 to 0.6 ms more at 1440p on this desktop (a quarter of that at the tables' 1280×720), and
Balanced's up to 0.1 ms more at 1440p, about 0.02 ms at 1280×720. Balanced first came out half as dear again as before;
it now shades with six waves rather than twelve and does without the foam's lace, the wind streaks and one ripple layer,
which brought it to that. High also draws 171,000 triangles of sea instead of 18,000. On the CPU the sea adds a few
wave sums a physics step only near the water. What the last bit costs a phone's GPU is not measured.

## Scanned surfaces and the land's shade (22 December 2026)

Other work kept this PC's CPU at 90 to 100%, so as for the sea the change was timed alone: 60 renders of only Home Key's
ground, strip and apron into a 2560×1440 half-float target, then a wait for the GPU; the median of seven, in a page of
its own, `?surfaces=old` and `?surfaces=new` in turn, two rounds. Milliseconds a draw, the two rounds.

| Backend | Setting | View | old | new |
| --- | --- | --- | --- | --- |
| WebGPU | High | eye height | 1.54 / 1.42 | 1.38 / 1.53 |
| WebGPU | High | 30 m up | 1.94 / 1.90 | 1.30 / 1.29 |
| WebGPU | High | 460 m up | 1.20 / 1.18 | 1.44 / 1.32 |
| WebGPU | Balanced | eye height | 0.76 / 0.70 | 0.83 / 0.86 |
| WebGPU | Balanced | 30 m up | 0.92 / 0.98 | 0.92 / 0.64 |
| WebGPU | Balanced | 460 m up | 0.82 / 0.83 | 1.02 / 0.68 |
| WebGL2 | High | eye height | 1.86 / 1.81 | 1.70 / 1.67 |
| WebGL2 | High | 30 m up | 2.26 / 2.26 | 1.63 / 1.59 |
| WebGL2 | High | 460 m up | 1.49 / 1.43 | 1.84 / 1.76 |
| WebGL2 | Balanced | eye height | 0.89 / 0.87 | 0.91 / 0.75 |
| WebGL2 | Balanced | 30 m up | 0.99 / 1.04 | 0.91 / 0.77 |
| WebGL2 | Balanced | 460 m up | 0.81 / 0.89 | 0.99 / 0.86 |

High is 0.3 to 0.7 ms cheaper low down, where the branches skip the surfaces a pixel doesn't show, and 0.1 to 0.35 ms dearer from
460 m, at 1440p (a quarter of that at 1280×720). Balanced is within its own noise (its first version, which sampled eight
surfaces and blended three sides on cliffs, was a quarter to a half dearer). The plants' own additions (the land's shade
per clump, light through leaves) and the grade are not in these numbers.

Whole frames, old → new, on the merged build. `tests/perf.js` (WebGPU, real time, medians of three rounds):

| Setting | Strip | Climb-out |
| --- | --- | --- |
| High | 38.5 → 36.4 ms | 30.9 → 29.7 ms |
| Balanced | 8.45 → 10.22 ms | 7.34 → 8.19 ms |
| Balanced, the calmest round | 5.6 → 6.8 ms | 4.9 → 5.5 ms |

So those rounds had Balanced 0.6 to 1.8 ms slower. It was looked into again in the fix round (the tables above are from before it):

- **One cause found and removed.** Balanced's frame made some 50 more uniform writes with the new look (582 → 633 `writeBuffer`
  calls at the strip; High 1,972 → 2,203): the sun's place among the horizons changed every frame, and three.js writes it again for
  each material that uses it. Set twice a second instead, it is 592 on Balanced and 2,079 on High. Draws, pipelines, bind groups and
  triangles are all but equal between the looks.
- **Parts switched off one at a time** (ground, land shade, bark and leaves, grade; before that change; Balanced, WebGPU, pages stepped in turn, PC
  36% busy): render() 1.40 ms old and new, and within 0.1 ms with any part off. None of them stands out.
- **Stepped in turn after it**, CPU time in render(), median difference new − old of 24 pairs (High: 12):

| | PC busy | render() old | new | difference |
| --- | --- | --- | --- | --- |
| Balanced, strip, WebGPU | 50% | 1.65 ms | 1.70 ms | +0.05 ms |
| Balanced, climb-out, WebGPU | 43% | 0.79 ms | 0.76 ms | +0.02 ms |
| Balanced, strip, WebGL2 | 36% | 2.37 ms | 2.52 ms | +0.17 ms |
| Balanced, climb-out, WebGL2 | 42% | 0.98 ms | 1.09 ms | +0.13 ms |
| High, strip, WebGPU | 52% | 8.54 ms | 8.88 ms | +0.55 ms |
| High, strip, WebGL2 | 41% | 8.89 ms | 8.50 ms | −0.27 ms |

- **`tests/perf.js` on the finished build**, Balanced, order old new new old old new new old, 8 s scenes, whole frame in ms. The PC was never idle:
  Unity test runs by another job came and went, so its load (all cores, this run included) is beside each run.

| | old (PC busy) | median | new (PC busy) | median |
| --- | --- | --- | --- | --- |
| WebGPU, strip | 2.10 (48%), 3.90 (61%), 2.94 (54%), 3.94 (68%) | 3.42 | 3.60 (66%), 2.65 (54%), 1.99 (38%), 3.00 (56%) | 2.83 |
| WebGPU, climb-out | 2.07, 2.11, 1.87, 3.30 | 2.09 | 2.65, 1.65, 1.82, 2.20 | 2.01 |
| WebGL2, strip | 3.16 (51%), 3.62 (55%), 4.69 (68%), 6.96 (94%) | 4.16 | 3.17 (63%), 2.49 (46%), 4.15 (42%), 2.92 (48%) | 3.04 |
| WebGL2, climb-out | 1.76, 3.54, 3.54, 8.30 | 3.54 | 2.96, 3.10, 3.13, 2.94 | 3.03 |

The frame time follows the PC's load more than the look, and the old look had the busier runs, so this does not show the new
one to be faster; it shows no slowdown on WebGPU. On WebGL2 the stepped pairs have it 0.1 to 0.2 ms slower. The writes removed
are too few to explain all of the first gap, which did not come back. Not measured: an idle PC, a phone, and the ground's own draw time (first table)
after the fix round, which added one noise lookup to it.

Working out the horizons takes 11 to 24 ms on High and 4 to 7 ms on Balanced, once, when Home Key is built. The scans add
0.80 MB to what a phone fetches (ten colour and ten height pictures of 512²) and 8.95 MB on High, on demand, on top
of the painted sets (2.6 and 16.5 MB), which the other islands still use.

## Download sizes (step 1a)

Measured from the files as served, compressed as a static host would.

| What | Files | Raw | gzip | brotli |
| --- | --- | --- | --- | --- |
| Everything the first visit needs (the service worker's list: page, styles, three.js, all modules, icons) | 47 | 1,825 kB | 789 kB | 717 kB |
| The model loaders, fetched only when a model is loaded (`vendor/addons/`: GLTFLoader, DRACOLoader, KTX2Loader, meshopt, the Draco and Basis decoders) | | 1,003 kB | 389 kB | |

three.js itself is most of the first download. The web fonts (Russo One and Barlow) come from Google Fonts and are not
counted.

## Known gaps

- Nothing here has been measured on a phone yet. The CPU-throttled run shows the CPU cost of drawing is the problem
  to fix first; it can't show what a phone GPU makes of the draw calls, the shadow pass and 3× pixel density, or what
  happens after twenty minutes of heat. Chrome's throttling also slows the whole CPU evenly, which a phone's mix of
  fast and slow cores doesn't. The first real measurements should be the mainstream phone and the older phone in the matrix, on a long
  flight, with the frame-stats readout (menu: Frame stats) or remote debugging.
- The draw calls and triangles are the whole frame's (`renderer.info` is reset once per animation frame): the shadow
  pass, which draws the near scene a second time, the main view, and the shore map when it is redrawn (once per
  kilometre flown). In a quick check at the home strip, turning the sun's shadow off removed 45 of 146 draw calls.
- The GPU's own time per frame isn't measured; on this card it is hidden inside the frame time. WebGPU timestamp
  queries (`trackTimestamp` in three.js) could add it where the browser allows them.
- The perf run is short. Long-session numbers (memory growth, thermal throttling) need a real device.

## Veilcrown, the first authored island (22 December 2026)

`node tests/perf.js --secs=4 --scenes=strip,isle-sea,isle-canyon,isle-crater`, WebGPU, one run while other builds used the
machine, so read each against `strip` (Home Key's runway, the heaviest scene before it) in the same run, not against
the tables above. Frame, ms (average / p95), draws as `renderer.info` counts them (it counts every copy in a batch on
WebGPU) and triangles:

| Scene | High | Balanced |
| --- | --- | --- |
| strip | 16.9 / 34.6, 655 draws, 1.71 M | 5.8 / 7.4, 274 draws, 450k |
| isle-sea: towards it at 1,500 ft | 9.9 / 13.1, 188 draws, 649k | 5.0 / 7.2, 104 draws, 303k |
| isle-canyon: low up the river | 26.1 / 33.7, 1,204 draws, 1.71 M | 7.1 / 8.9, 157 draws, 428k |
| isle-crater: over the lake | 14.6 / 21.8, 1,457 draws, 1.12 M | 7.5 / 11.3, 172 draws, 386k |

On the phone set-up (Balanced, 844×390 at 3×, CPU slowed 4×, a later run on the same busy machine), average / p95: strip
35.4 / 52.8 ms, 272 draws, 481k; isle-canyon 45.3 / 66.8 ms, 126 draws, 523k; isle-crater 49.1 / 86.0 ms, 150 draws, 519k. So
the island is a quarter to a third dearer than Home Key's strip there, most of it in the forest's chunks. (Ground tiles of
64 cells instead of 32, four times as big for the same detail, had taken the canyon from 61.7 to 45.3 ms: the table above
is from before that.)

- Objects really drawn (`__sky.objectsIn`, every pass, High, with the smaller tiles): from Home Key the island was 3 of 130; in
  the canyon 203 of 324. With the larger ones whole frames are 218 (arriving) to 235 (over Blindwater) against High's budget
  of 200. Merging the far tree chunks is the next step there.
- Balanced stays inside its budget for triangles; its 126 to 150 draws are over the 100 aimed at, as the strip's 272 are.
- The canyon on High spends about 8 ms a frame (on the busy machine) outside `render()`, against 1 ms at the strip: mostly
  the ground cover's cells, which ask the island's ground and forest at every spot. Worth caching if it shows.
- The light map takes about 0.2 s in a worker each time the sun has moved 0.7° (every 14 s or so in flight, where the clock runs twelve times fast).
- **For the Quest 3** (limit 1.5 M triangles and 350 draws, both eyes): Balanced's island is about 430k triangles and 160 draws
  for one eye. With single-pass instanced stereo that is about 0.9 M triangles and the same draws, which leaves room for the
  cockpit; the falls' and mist's overdraw is the thing to watch.

## The Blank and its herds (22 December 2026)

`node tests/perf.js --secs=4 --scenes=isle-crater,blank-mouth,blank-herds`, WebGPU, on a PC other builds were using, so the
times are upper bounds: compare the scenes with each other. Frame, ms (average / p95), draws as `renderer.info` counts them
(every copy in a batch) and triangles. The last column is the phone set-up (Balanced, 844×390 at 3×, CPU slowed 4×):

| Scene | High | Balanced | Phone set-up |
| --- | --- | --- | --- |
| isle-crater: Veilcrown, over the lake | not in this run | 5.1 / 7.7, 141 draws, 473k | 47.6 / 113.7 |
| blank-mouth: through the river mouth | 8.1 / 12.8, 159 draws, 706k | 4.7 / 6.5, 91 draws, 355k | 42.5 / 133.7, 92 draws, 358k |
| blank-herds: low past the herds at the lake | 16.2 / 33.7, 872 draws, 2.16 M | 11.0 / 23.7, 120 draws, 475k | 45.9 / 117.1, 133 draws, 541k |

- The forest is now merged in chunks 1,056 m across instead of 704: about 150 objects really drawn over Veilcrown on High, against
  218 to 235, inside the budget of 200. Batched copies counted there: 1,068 in the canyon (1,088 before), 1,390 over the
  crater (1,442).
- The herds' behaviour is 0.08 to 0.13 ms a step for all 151 animals (87 on Balanced), run in Node; those over 1,200 m away
  are stepped every fourth frame. Setting the island's herds up takes about 22 ms, once.
- `blank-herds` on Balanced is over twice `blank-mouth` on the PC, with a p95 of 23.7 ms: the first thing to measure again on a quiet
  machine, and High's 2.16 M triangles there the first thing to trim.
- **For the Quest 3**: not measured. From the counts, Balanced's 475k triangles and 120 draws for one eye are about 1 M triangles
  and the same draws with single-pass instanced stereo, inside the 1.5 M and 350, before the cockpit.

### The tuning round (22 December 2026)

`node tests/perf.js --secs=6 --scenes=isle-crater,blank-mouth,blank-herds`, WebGPU, old (1404914) and new taking turns, twice each, on a quiet PC
(2 to 22% busy at the start of a run). Frame, ms (average / p95), and triangles; both runs where they differ:

| Scene | High, old | High, new | Phone set-up, old | Phone set-up, new |
| --- | --- | --- | --- | --- |
| isle-crater | 9.6 / 15.7, 8.9 / 21.4, 1.29 M | 8.2 / 15.3, 7.9 / 16.1, 1.21 M | 20.2 / 34.0, 515k | 20.1 / 34.0, 19.8 / 33.9, 516k |
| blank-mouth | 6.8 / 9.1, 6.6 / 8.3, 722k | 6.6 / 8.3, 6.5 / 8.0, 722k | 17.6 / 33.5, 361k | 15.2 / 31.5, 15.9 / 32.1, 361k |
| blank-herds | 15.8 / 32.8, 14.5 / 19.1, 2.19 M | 8.8 / 13.0, 9.8 / 13.6, 1.32 M | 18.2 / 33.2, 18.1 / 32.9, 499k | 19.0 / 33.2, 19.4 / 33.4, 511k |

- **The table above this one was taken on a loaded PC.** Its phone p95 of 114 to 134 ms was the load: the same build gives 33 ms on a quiet one.
- **High's triangles** were ground cover: the cells to draw were chosen by distance over the ground, but the shader fades by true distance, so
  from 100 m up tens of thousands of clumps were sent to be drawn at no size. Now chosen by true distance.
- **What did stall a phone** shows only in flight. Forty-eight seconds round The Blank at 230 m/s, CPU slowed 4×, in-game time a frame:

| | median | p95 | worst | sum over 33 ms |
| --- | --- | --- | --- | --- |
| old | 17.8 | 33.4 | 1,556 | 4,407 |
| new | 18.0 | 33.7 | 216 | 1,835 |
| new, without the plains' thickets | 17.4 | 32.7 | 179 | 1,819 |

  The baked sky light was a new texture every 1.5° of sun, which rebuilt every lit material; the animals' 2048² pictures were decoded in the
  frame that first drew them. What is left (100 to 220 ms, about ten times in the flight) is a shader built when its thing is first seen.
- **Building those ahead was tried and taken out.** `renderer.compileAsync` with the scene pass's target, while the game goes on drawing, gave
  invalid pipelines on WebGPU, which stay in the cache: whole islands were not drawn, with only a console error. Do not try it again without
  checking for "pipeline creation failed" (`tests/perf.js` now counts console errors).

## The Stone Choir (22 December 2026)

`node tests/perf.js --secs=5 --scenes=isle-crater,blank-herds,choir-nave,choir-bay`, WebGPU, old (e183430) and new (aae7980) taking
turns, twice each, **on a busy PC, and busier for the new build**: 25 to 59% before the old runs, 66 to 100% before the new ones (a Unity build
beside them). The times are upper bounds; the draws and triangles do not depend on the load. Frame, ms (average / p95), both runs:

| Scene | High, old | High, new | Balanced, new | Phone set-up, old | Phone set-up, new |
| --- | --- | --- | --- | --- | --- |
| isle-crater | 15.4 / 33.3, 12.5 / 17.7 | 11.8 / 15.7, 13.1 / 16.8, 1.27 M | 7.1 / 11.0, 5.6 / 9.7 | 38 / 69, 57 / 110 | 52 / 104, 26 / 77 |
| blank-herds | 24.8 / 45.2, 27.0 / 35.6 | 23.8 / 35.3, 20.2 / 34.3, 1.32 M | 4.5 / 7.5, 5.6 / 9.2 | 50 / 101, 54 / 115 | 88 / 169, 78 / 202 |
| choir-nave: down the row of arches | | 10.9 / 14.5, 14.8 / 30.8, 1.08 M | 5.0 / 8.3, 6.8 / 9.4, 138 draws, 540k | | 42 / 68, 50 / 138 |
| choir-bay: over the bay's stones | | 13.2 / 17.5, 13.6 / 18.5, 0.96 M | 7.3 / 12.7, 7.1 / 11.2, 130 draws, 443k | | 43 / 66, 62 / 148 |

- **To time again on a quiet PC: blank-herds on the phone set-up**, slower here in both new runs (78 to 88 ms against 50 to 54). An earlier round of
  the same scene, both builds under like loads, gave 33 and 61 new against 38 and 52 old, so the load is the likely reason, but it is not shown.
- Objects really drawn (`__sky.objectsIn`, every pass): 188 (nave) and 215 (the bay in the evening) on High, against 199 over
  The Blank's herds and a budget of 200; 109 and 122 on Balanced, against 105.
- The scanned rock's cost does not show above the noise: without it (`--query=surfaces=old`, one run at 84 to 99% load) High gives 14.7 and 14.2 ms, Balanced
  7.0 and 6.0.
- **For the Quest 3**: not measured. From the counts, Balanced's 540k triangles and 138 draws for one eye are about 1.1 M triangles and the
  same draws with single-pass instanced stereo, inside the 1.5 M and 350, before the cockpit.
- **The scans speckled on WebGL2.** three.js writes `dFdx(P).toVar()` out where the variable is first used, which was inside the
  surfaces' branches, and there WebGL2 leaves derivatives undefined. `grads()` (`src/render/surfaces.js`) now assigns them, which
  fixes their place. Home had the same fault. Assign a derivative that a branch will read.

## The Tide Runner (22 December 2026)

`tests/perf.js --plane=bush` against `--plane=tide`, WebGPU, two runs of each in turn, before the Stone Choir was merged. The
PC was shared with other jobs, and one run differed from the next by up to 40%, so this says only that no cost shows:

| mean of 12 scenes | Bush Runner | Tide Runner |
| --- | --- | --- |
| High | 11.7 ms | 10.6 ms |
| Balanced | 4.5 ms | 4.3 ms |

Where the scene is the same in both, the Tide Runner draws 12,000 to 28,000 triangles fewer, in about as many draws. None of these scenes has
its hull on the water: the spray (one draw, 640 triangles) and the hull's step were not timed.

## What is sent to the graphics card (26 December 2026)

A buffer marked `DynamicDrawUsage` is sent whole by three.js in every frame, whether or not it has changed. The ground cover's (up to 3.5 MB each), the animals', the spray's, the shore life's and the streamed plants' were marked so, though each already says when it changes (`needsUpdate`). Without the mark, and with the animals' buffers sent only as far as they are filled, `tests/perf.js` (2 s a scene, WebGPU, RTX 5060 Ti, the two versions run one after the other):

| Set-up | Scene | Before | After |
| --- | --- | --- | --- |
| High | strip | 11.8 ms (85 fps) | 6.4 ms (156 fps) |
| High | blank-herds | 10.1 ms (100 fps) | 6.3 ms (160 fps) |
| High | isle-canyon | 6.2 ms | 6.2 ms |
| High | choir-bay | 6.7 ms | 7.1 ms (within what runs differ by) |
| High, WebGL2 | strip | 11.0 ms (91 fps) | 8.4 ms (120 fps) |
| High, WebGL2 | blank-herds | 8.8 ms (115 fps) | 7.4 ms (136 fps) |
| Balanced, phone screen, CPU ÷4 | strip | 21.5 and 21.8 ms (47 fps) | 16.3 and 16.3 ms (62 fps) |
| Balanced, phone screen, CPU ÷4 | blank-herds | 20.4 and 21.5 ms | 20.3 and 20.2 ms |

Sent in a frame at the strip on High: 8,255 KB before, 135 KB after. What is left on the phone set-up is mostly three.js going through its objects, then the dolphins' and the ground's own arithmetic (about 1 ms each).

## Ultra and High on a wide screen (28 December 2026)

3440 × 1440, uncapped, `tests/perf.js`'s scenes, 3 s each, one run (a run differs from the next by some 5%). Milliseconds of the graphics card, and frames a second. PC: RTX 5060 Ti, Ryzen 5 5600X.

| Scene | Ultra before | Ultra after | High before | High after |
| --- | --- | --- | --- | --- |
| strip | 16.9 ms, 48 | 12.8 ms, 70 | 10.1 ms, 74 | 8.8 ms, 95 |
| climbout | 13.1 ms, 74 | 10.5 ms, 86 | 7.8 ms, 110 | 7.1 ms, 114 |
| isle-canyon | 14.6 ms, 59 | 11.0 ms, 71 | 8.9 ms, 84 | 8.9 ms, 85 |
| blank-herds | 16.0 ms, 51 | 12.1 ms, 71 | 9.9 ms, 83 | 9.5 ms, 85 |
| gen-field | 16.5 ms, 62 | 12.8 ms, 76 | 9.3 ms, 108 | 8.4 ms, 119 |

What did it: the ground cover filled and sent a slice a frame (it was 8 to 10 ms of the processor's frame in low flight on Ultra) and fewer clumps (26,000 for 60,000); tree models to 360 m for 480; two slices of indirect light for three, 0.9 of the resolution, clouds at 1/1.6 for 1/1.34; no shadows of the runway lamps. The clouds' map, 5 to 8 ms in one frame each second, is spread over several. Shadows go further meanwhile: to 5 km on Ultra and 3.5 km on High, with the big islands' woods and the hills in them.

What is left is even: about 12 ms of the processor and as much of the graphics card on Ultra. Most of the processor's is three.js going through the objects of each pass (8 to 9 ms). One frame in twenty still takes about 30 ms.

## Bare mountains and real air (28 December 2026)

1920 × 1080, *Ultra*, one run each, before → after (milliseconds of the graphics card): climbout 5.25 → 5.26, low-sea 5.6 → 5.9, isle-sea 3.85 → 3.83, blank-mouth 6.16 → 6.23, isle-canyon 5.72 → 5.74. The haze is a few sums more in every material; within what runs differ by.

## Lagoons and the darker sea (28 December 2026)

3440 × 1440, *Ultra*, one run each, before → after (milliseconds of the graphics card): climbout 10.5 → 10.9, low-sea 11.3 → 11.5, isle-sea 7.8 → 8.0. Frames a second in low-sea 83 → 82, isle-sea 111 → 107 (within what runs differ by).

## Less drawn and sent, steadier trees (29 December 2026)

The Blank at 1920×1080, *Ultra*, RTX 5060 Ti, one run of 24 frames each, before → after (milliseconds of the graphics card): at the strip 10.3 → 9.8, low over the
forest 16.4 → 14.4, high over the lake 12.1 → 11.2. What was done and what each part gave: `docs/SPEED_AND_QUALITY.md`.

## three.js r188 (26 December 2026)

Medians of three runs each, taken in turn (`--secs=4`), frames a second, r187 → r188. Before the hemisphere light's reflection was taken out again, which only leaves work out.

| Set-up | strip | blank-herds | isle-canyon | choir-bay |
| --- | --- | --- | --- | --- |
| WebGPU, High | 155 → 162 | 163 → 172 | 163 → 168 | 144 → 147 |
| WebGL2, High | 119 → 127 | 128 → 142 | 151 → 149 | |
| WebGPU, Balanced, phone screen, CPU ÷4 | 61 → 63 | 53 → 53 | 55 → 57 | 54 → 54 |

Draw calls are the same. No real phone was tried.

## Speed runs: from when (31 December 2026)

A speed run samples from 40 s after the aircraft is set down, or says "while filling". The water-speed pair of this night was taken sooner; both sides alike, so its difference stands.

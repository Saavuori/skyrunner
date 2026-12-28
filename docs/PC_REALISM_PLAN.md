# The PC browser game, as realistic as it can be

Status: being built since 28 December 2026. Each step below says when it was done; ROADMAP.md says what came of it.

**Goal.** On a PC the browser game should look as close to a photograph as WebGPU allows. WebGPU becomes the only
renderer. Players choose how much of it their PC draws, and the game picks a good starting point for them.

## 1. What holds it back today

Seen in 1920×1080 pictures taken from `tests/shots.js` on High, WebGPU, RTX 5060 Ti.

| What you see | Why | Fixed in |
| --- | --- | --- |
| Red paint turns pink, and shadows on white runway paint are bright blue | The baked sky reflection is too strong. Tested: without it the paint is red, without the clear coat it is nearly red; bloom and the fill light change nothing. The code's `envMapIntensity` numbers (0.6 for the ground) do nothing, because three.js uses `scene.environmentIntensity` for a scene's own environment | Step 2 |
| Everything looks a little painted | Haze, sky, sea, clouds and cloud shadows are mixed in *screen colours*, not in light (`src/render/sky.js`, "the output stage"). Bright things can't be truly bright | Step 2 |
| Flat shade, trees that don't sit on the ground | Only half-resolution ambient occlusion within 160 m. No light bouncing from ground to wing or leaf to leaf | Step 3 |
| Combed stripes in big clouds, thin hard scraps round the edges | The clouds are drawn at half resolution with visible march steps | Step 4 |
| No air between near and far hills | One haze density, no sun shafts, no mist in valleys | Step 4 |
| The sea is smooth and blurry up close, dark blue all over | Waves shorter than a few metres are one repeating ripple picture; nothing but the sky is reflected | Step 5 |
| Bare, evenly green land outside the islands, with straight colour seams | Scanned surfaces are only on Home Key and the authored islands | Step 6 |
| Tree crowns are lumps of big leaf cards. Grass stops at 90 m in a visible edge | The models, and a CPU-filled plant budget | Step 7 |
| Angular cockpit, gaps at the door post, speckled shade, overlapping dial text | The cockpit models and their baked shading | Step 8 |
| Touch controls on a PC screen, light beams standing on the islands | The interface | Step 1 |

There is room to spend: the airstrip on High takes about 6.4 ms a frame at 1280×720 on that card (`docs/PERFORMANCE.md`).
2560×1440 has four times the pixels, so the new effects need the upscaling in step 3.

## 2. Decisions

1. **WebGPU only, for everybody.** The Renderer button, the saved `renderer` setting, `?webgl` and the automatic fallback
   all go. A browser without WebGPU gets a clear page saying which browser to use.
   Chrome and Edge have it on Windows and macOS from version 113, Firefox on Windows from 141 and on Apple-chip Macs from
   145, Safari from 26 ([web.dev](https://web.dev/blog/webgpu-supported-major-browsers)). **What this costs:** older phones
   and many Linux set-ups can no longer play. Android needs Chrome 121 and Android 12.
2. **Phones keep today's look.** The new work is for PCs. "Balanced" stays, renamed *Low*, and is what phones start on.
3. **The world itself does not change.** Heights, places, physics and waves you float on stay the same, so saves, tests and the
   VR game's port are untouched. New detail is only drawn.
4. **Scans:** Poly Haven surfaces (CC0) as already agreed. Trees, aircraft and buildings are still made here.
5. **Every effect earns its place:** a picture before and after, a GPU time, and a tier. If it can't be seen, it is left out.

## 3. Graphics settings

One main choice, with *Auto* first:

| | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- |
| Meant for (to be measured) | built-in graphics, phones | GTX 1660 class, 1080p | RTX 4060 class, 1440p | RTX 4070 and up, 4K |
| Drawn at, then sharpened up | native, adaptive | 67% | 75% | 75 to 100% |
| Sun shadows | one box | 3 cascades, 2048 | 4 cascades, 2048 | 4 cascades, 4096, soft with distance |
| Shade and bounced light | none | ambient occlusion | bounced light, low | bounced light, high |
| Reflections | sky | sky | sea and wet ground | sea, wet ground, paint, glass |
| Clouds | solid shapes | volume, half size | volume, half size, finer steps | volume, full detail |
| Air | haze | haze by height | sun shafts, valley mist | the same, finer |
| Grass reaches | 42 m | 90 m | 250 m | 400 m |
| Full tree models reach | 40 m | 95 m | 200 m | 350 m |
| Surface pictures | 512 | 1024 | 2048 | 2048, with relief |

- **Auto** runs a short hidden test at first start: a fixed scene, timed with three.js's `GPUTimer`. It picks the highest tier
  that holds the target. "Test again" is a button. Where the browser gives no GPU times, it uses frame times.
- **Frame rate target:** 30, 60, 120 or the screen's own. The drawn resolution moves up and down to hold it. Today it only
  drops below about 40 fps.
- **Advanced:** each row above can be changed by itself; the main choice then reads *Custom*.
- **Interface on PC:** touch controls hide until the screen is touched, and "Island light beams" can be turned off.
- Settings show what they cost: the GPU time of the last second, beside the choices.

## 4. The steps

Each step is one pull request. The game stays playable after every one, and each can be judged by pictures alone.

### Step 1: WebGPU only, and the new settings (done 28 December 2026)
- Remove the WebGL choice and fallback; add the "your browser needs WebGPU" page. The renderer check runs before
  the game loads, because three.js would otherwise fall back silently.
- Tiers Low, Medium, High, Ultra in `src/data/`. High starts as a copy of today's High, so nothing looks worse; Medium has fewer trees, less grass and coarser clouds. About 40
  lines read `save.gfx`; they go through one function.
- Save version 13: `balanced` becomes Low, `high` becomes Auto, `renderer` is dropped. With a test.
- GPU times in Frame stats and in `tests/perf.js`.
- **Tests must move first.** Most of `tests/flight.test.js` runs on the WebGL fallback today, on GitHub too. All parts switch to
  WebGPU on the software driver that part 7 already uses. If that is too slow, the logic tests run without drawing.
- Mend `tests/shots.js`: island scenes taken after generated-world scenes show empty sea and wait 150 s each.

### Step 2: Real light (the biggest change to the look; done 28 December 2026)
- Sky, sea, clouds, haze and cloud shadows are worked out in linear light. The tone curve is applied once, at the end.
- Sun and sky get their true ratio, from the atmosphere model already in the game. The sun is taken out of the baked sky,
  where it is counted a second time.
- Reflection strength per material works again. Red is red, shadows are neutral with a trace of blue.
- Exposure adapts like an eye: slowly, and darker looking at the sun, brighter in a forest.
- Tone curve: the present one stayed (the pictures are right with it; AgX and ACES were not tried again).
- Risk: every tuned colour in the game shifts. So this step also retunes all 20 comparison scenes, day, dusk, night and rain.

### Step 3: Light that bounces, and sharp pictures at any size (done 28 December 2026)
- A first pass for depth, normals and motion, which the rest needs.
- Bounced light and ambient occlusion (`SSGINode`), thin contact shadows under wheels, grass and leaves (`SSSNode`).
- Temporal upscaling with sharpening (`TAAUNode`, `SharpenNode`) replaces plain TAA. Propeller, leaves, grass and water write proper
  motion, or they smear.
- *Auto* and the frame rate target are finished here, since they rest on the upscaler.

### Step 4: Air and clouds (the clouds done 28 December 2026; the haze volume, sun shafts and rain curtains still to do)
- Haze as a volume filled on the GPU: thicker low down, mist in valleys and over the forest in the morning, sun shafts past
  clouds and ridges.
- Clouds: no combing, softer edges, finer detail near, darker flat bases, light through thin edges, proper shadows on ground and sea.
- Better high cloud, and rain curtains lit by the sun.

### Step 5: The sea (done 28 December 2026, but for reflections of what stands round it and light patterns on the sand; a sum of waves in place of the FFT)
- The big waves stay exactly those the floats ride. Below them, short waves from a GPU wave simulation (FFT), so the surface
  is crisp from the cockpit to the horizon with no repeat.
- Reflections of islands, clouds and aircraft (`SSRNode`, the sky where there is nothing to reflect).
- Water coloured by depth and seabed, light patterns on the sand, foam that lasts, wet sand, breaking waves on beaches.

### Step 6: The land (done 28 December 2026)
- Scanned surfaces on all ground, generated world included, blended by height so gravel shows between grass. No repeats, no seams.
- Relief on near rock and earth. It stays off strips and wherever wheels can touch.
- Cliffs with real fracture, erosion lines down slopes, large variation of colour seen from the air.
- Hills shade each other far beyond the shadow maps.

### Step 7: Plants (the most work, and the most gain near the ground; leaves, grass blades and canopies done 28 December 2026, choosing plants on the GPU still to do)
- New trees in Blender with real branch structure and small leaf clusters, in the kinds the game has. One tree first,
  compared side by side, before the other 30 or so.
- Plants chosen and hidden on the GPU (compute with indirect drawing), so many more fit.
- Grass blades that fade into the ground's own colour, with no edge. Distant forest as a continuous canopy, not dots.

### Step 8: Aircraft, cockpit, airfields (done 28 December 2026, but for lit windows)
- Paint with flakes, dust, oil and worn edges; panel lines and rivets; glass with scratches and raindrops.
- Cockpits remodelled for a near camera: Island Runner first, the others after you approve it.
- Runways with tyre marks, cracks and worn paint; buildings with weathering and lit windows at night.

### Step 9: The camera, and the last tuning
- Soft lens effects, slight motion blur on the propeller and ground (off by default), film grain (off by default).
- Photo mode: hide the interface, choose the hour and the weather, draw at full quality.
- All tiers measured again on a real weaker PC, if you have one to lend.

## 5. How we know it worked

- **The same 20 scenes** before and after each step, 1920×1080, by day, low sun, night, cloud and rain. You judge the look.
- **Frame times:** one short run a step, on this PC. Targets on the RTX 5060 Ti, both upscaled: High 60 fps and Ultra 60 fps
  at 1440p. 4K at Ultra is for faster cards. All targets are guesses until step 3 is measured.
- **Low must not get slower** for phones, and the first download must not grow. Bigger pictures and trees are fetched later, by tier.
  Assets are 149 MB now; I expect the High and Ultra files to be the main growth, so they are never fetched on Low.
- No page errors, all tests green, old saves load.

## 6. What could go wrong

| Risk | What we do |
| --- | --- |
| Step 2 shifts every colour at once | Old and new light side by side behind an address switch until you approve, then the old one is deleted |
| First-use shader stalls (100 to 220 ms today) grow with more effects | Few material variants; build shaders behind the loading cover. Building them ahead during play broke whole islands before, so not that |
| Upscaling smears the propeller and leaves | Motion for each moving thing is part of step 3, and moving scenes are filmed, not only photographed |
| three.js effects don't fit cascaded shadows or the floating origin | Each is tried alone in step 3 and 4 first; where one fails we write our own |
| The VR game drifts from the web game | Only drawing changes. New trees and surfaces can be shared with it |

## 7. Order, if you want results early

Steps 1 and 2 come first: everything after is tuned against the new light. After that, steps 3 to 8 can change places.
My recommendation is the order above. The largest gains for the eye are steps 2, 3 and 7.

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
| Physics loop | 240 Hz sub-steps, so the result doesn't depend on the frame rate |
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

## Next

Everything on the roadmap is done. What is left is to fly it on real phones, measure the frame rate (turn on Frame stats in the menu, or add `?stats`), and tune from there.

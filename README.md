# Sky Runner

An island-hopping flight game in the browser, built with [three.js](https://threejs.org/).

Take off, fly to the next island, land and stop on its airstrip to refuel, and spend the coins you earn on engine, fuel tank, propeller, wing and landing gear upgrades. Every hop is longer than the last.

**Play:** https://saavuori.github.io/skyrunner/

## Flying

- **Physics:** lift, drag and stall, spring-loaded wheels, engine spool-up, P-factor and adverse yaw, ground effect, and gusty wind.
- **Equipment:** retractable gear, flaps, air brakes (spoilers) and wheel brakes. Hold the brakes at full power for a quicker take-off run.
- **Landing aids:** windsocks show the wind, and glide-path lights (PAPI) show your approach angle: two red and two white means on the glide path.

## Look

- **Sky and light:** a sky with sun glow and horizon haze, sun shadows, filmic tone mapping, and reflections of the sky on the plane's paint and glass.
- **Sea:** moving ripples with sun glint, sky reflections, calm and choppy patches, and see-through turquoise shallows around the islands.
- **Islands:** smooth terrain with beaches, grass, forest and rock, plus palms along the coast and trees inland.
- **Airstrips:** runway markings and numbers, tyre marks, edge and threshold lights, an arched hangar, a fuel tank and a small terminal.
- **The plane:** a painted high-wing tourer with a moving propeller, control surfaces, flaps, spoilers, folding gear, and navigation, strobe and beacon lights.
- **Cockpit view:** a working instrument panel with airspeed, attitude, altimeter, vertical speed, rpm and fuel.
- **Clouds and effects:** soft cumulus clouds, tyre smoke on touchdown, and fire and smoke in a crash.

*Graphics: High* or *Balanced* in the menu trades detail (trees, terrain, shadows, resolution) for speed. Phones start on Balanced.

## Controls

**Phone:** steer with your right thumb anywhere in the lower right. Your left thumb has the rudder bar, the throttle, and the Gear, Flaps, Air brake and Brake buttons. *Stick: left* in the menu mirrors the layout.

**Keyboard:**

| Key | Action |
|---|---|
| W/S or ↑/↓ | Pitch (↓ pulls back) |
| A/D or ←/→ | Bank |
| Q/E | Rudder |
| Shift/Ctrl | Throttle up/down |
| G | Gear |
| F | Flaps |
| X | Air brake |
| B | Toggle brake (hold Space) |
| C | Switch view (chase or cockpit) |
| P | Pause |

Progress is saved in your browser.

## Running it

It is a single `index.html` with no build step. Open it in a browser, or serve the folder with any static server. three.js r128 and the fonts load from public CDNs.

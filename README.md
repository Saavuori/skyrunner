# Sky Runner

An island-hopping flight game in the browser, built with [three.js](https://threejs.org/).

Take off, fly to the next island, land and stop on its airstrip to refuel, and spend the coins you earn on engine, fuel tank, propeller, wing and landing gear upgrades. Every hop is longer than the last.

**Play:** https://saavuori.github.io/skyrunner/

## Flying

- **Physics:** lift, drag and stall, spring-loaded wheels, engine spool-up, P-factor and adverse yaw, ground effect, and gusty wind.
- **Equipment:** retractable gear, flaps, air brakes (spoilers) and wheel brakes. Hold the brakes at full power for a quicker take-off run.
- **Landing aids:** windsocks show the wind, and glide-path lights (PAPI) show your approach angle: two red and two white means on the glide path.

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
| C | Switch view |
| P | Pause |

Progress is saved in your browser.

## Running it

It is a single `index.html` with no build step. Open it in a browser, or serve the folder with any static server. three.js r128 and the fonts load from public CDNs.

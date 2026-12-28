# Sky Runner VR cockpits (Quest 3 build)

Cockpit interiors and working instruments for the three aircraft, for the native Quest 3 build (`docs/QUEST3_PLAN.md`, Phase 2). Original designs: no real makes, logos or replica panels. Made by the scripts in `art/scripts/cockpit_*.py` from `art/blender/cockpits.blend` (one collection per aircraft, `cockpit_<ac>`; `ext_<ac>` is the exterior from `aircraft.blend`, there only for renders and the lightmap bake). The web game's *High* and *Ultra* cockpits are made from these files by `art/scripts/cockpit_web.py`.

Rebuild: `python art/scripts/cockpit_dials.py` (graphics atlases), then in Blender 5.3 `import cockpit_main as P; P.run("runner")` (and `bush`, `twin`): build, tex, export, render. `python art/scripts/cockpit_sheet.py` makes the contact sheet.

## Files per aircraft (`<ac>/`)

| File | What |
|---|---|
| `cockpit_<ac>.fbx` | Unity: Y up, metres, scale 1, textures referenced from `textures/` |
| `cockpit_<ac>.glb` | glTF binary, Draco off, textures embedded as JPEG (q 90) |
| `cockpit_<ac>.json` | the sidecar: every instrument and control, its node, pivot, axis and value-to-angle mapping |
| `textures/cockpit_<ac>_<slot>_color/orm/normal.png` | 2K baked atlases (sRGB base colour; ORM = occlusion, roughness, metallic; tangent normal, OpenGL +Y) |
| `textures/cockpit_<ac>_lightmap.png` | 2K lightmap of the sky light on `UVLightmap` (TEXCOORD_1); scale in the sidecar |
| `textures/instruments_<ac>.png` | 2K graphics atlas: dial faces, cards, the attitude ball, radio faces, placards, colour swatches |
| `textures/instruments_<ac>_sdf.png` | its distance field (light ink), for sharp markings in a custom shader |
| `textures/gaugeglass_dust.png` | dust and smudges for the cover-glass shader |
| `stats_<ac>.json` | the numbers below, per object |

The 4K texture sources are rebuilt into `art/textures/cockpits_4k/` (ignored by git).

## Numbers

| Aircraft | Triangles | Mesh draws | Materials | Moving parts | GLB MB | FBX MB | Pivot check |
|---|---|---|---|---|---|---|---|
| runner | 180,460 | 48 | 7 | 41 | 12.72 | 14.84 | 41 nodes, worst 0.005 mm |
| bush | 163,584 | 47 | 7 | 40 | 12.09 | 13.5 | 40 nodes, worst 0.005 mm |
| twin | 203,045 | 56 | 7 | 49 | 14.11 | 16.71 | 49 nodes, worst 0.005 mm |

Budget per cockpit: 250k triangles, 60 draw calls. Draws count one per mesh node: the static interior is joined into one mesh per material, every moving part is its own node with one material. A skinned rig (one draw for all needles) would bring that down further if the frame needs it.

### runner

Materials: `CK_Controls_runner`, `CK_GaugeGlass_runner`, `CK_Glass_runner`, `CK_Instruments_runner`, `CK_Panel_runner`, `CK_Seats_runner`, `CK_Shell_runner`

| Static mesh | Triangles |
|---|---|
| `Static_Shell` | 41,728 |
| `Static_Seats` | 28,240 |
| `Static_Panel` | 88,066 |
| `Static_Controls` | 96 |
| `Static_Instruments` | 4,316 |
| `Static_Glass` | 1,486 |
| `Static_GaugeGlass` | 1,472 |

Textures: `cockpit_runner_controls_color.png` 2048², `cockpit_runner_controls_normal.png` 2048², `cockpit_runner_controls_orm.png` 2048², `cockpit_runner_lightmap.png` 2048², `cockpit_runner_panel_color.png` 2048², `cockpit_runner_panel_normal.png` 2048², `cockpit_runner_panel_orm.png` 2048², `cockpit_runner_seats_color.png` 2048², `cockpit_runner_seats_normal.png` 2048², `cockpit_runner_seats_orm.png` 2048², `cockpit_runner_shell_color.png` 2048², `cockpit_runner_shell_normal.png` 2048², `cockpit_runner_shell_orm.png` 2048², `gaugeglass_dust.png` 512², `instruments_runner.png` 2048², `instruments_runner_sdf.png` 2048²

### bush

Materials: `CK_Controls_bush`, `CK_GaugeGlass_bush`, `CK_Glass_bush`, `CK_Instruments_bush`, `CK_Panel_bush`, `CK_Seats_bush`, `CK_Shell_bush`

| Static mesh | Triangles |
|---|---|
| `Static_Shell` | 41,916 |
| `Static_Seats` | 15,388 |
| `Static_Panel` | 85,254 |
| `Static_Controls` | 1,192 |
| `Static_Instruments` | 2,948 |
| `Static_Glass` | 1,486 |
| `Static_GaugeGlass` | 1,400 |

Textures: `cockpit_bush_controls_color.png` 2048², `cockpit_bush_controls_normal.png` 2048², `cockpit_bush_controls_orm.png` 2048², `cockpit_bush_lightmap.png` 2048², `cockpit_bush_panel_color.png` 2048², `cockpit_bush_panel_normal.png` 2048², `cockpit_bush_panel_orm.png` 2048², `cockpit_bush_seats_color.png` 2048², `cockpit_bush_seats_normal.png` 2048², `cockpit_bush_seats_orm.png` 2048², `cockpit_bush_shell_color.png` 2048², `cockpit_bush_shell_normal.png` 2048², `cockpit_bush_shell_orm.png` 2048², `gaugeglass_dust.png` 512², `instruments_bush.png` 2048², `instruments_bush_sdf.png` 2048²

### twin

Materials: `CK_Controls_twin`, `CK_GaugeGlass_twin`, `CK_Glass_twin`, `CK_Instruments_twin`, `CK_Panel_twin`, `CK_Seats_twin`, `CK_Shell_twin`

| Static mesh | Triangles |
|---|---|
| `Static_Shell` | 46,790 |
| `Static_Seats` | 28,240 |
| `Static_Panel` | 102,490 |
| `Static_Controls` | 96 |
| `Static_Instruments` | 4,612 |
| `Static_Glass` | 1,689 |
| `Static_GaugeGlass` | 1,760 |

Textures: `cockpit_twin_controls_color.png` 2048², `cockpit_twin_controls_normal.png` 2048², `cockpit_twin_controls_orm.png` 2048², `cockpit_twin_lightmap.png` 2048², `cockpit_twin_panel_color.png` 2048², `cockpit_twin_panel_normal.png` 2048², `cockpit_twin_panel_orm.png` 2048², `cockpit_twin_seats_color.png` 2048², `cockpit_twin_seats_normal.png` 2048², `cockpit_twin_seats_orm.png` 2048², `cockpit_twin_shell_color.png` 2048², `cockpit_twin_shell_normal.png` 2048², `cockpit_twin_shell_orm.png` 2048², `gaugeglass_dust.png` 512², `instruments_twin.png` 2048², `instruments_twin_sdf.png` 2048²

## Materials (7 per cockpit)

| Material | Covers |
|---|---|
| `CK_Shell_<ac>` | lining, headliner, carpet, door panels, window reveals, overhead console, visors |
| `CK_Seats_<ac>` | seats (stitched pleats, piping), belts and harnesses, seat frames and rails |
| `CK_Panel_<ac>` | panel, glare shield, bezels, screws, radios, switches, breakers, knobs, pedestal or tunnel |
| `CK_Controls_<ac>` | yokes or sticks, levers, pedals, trim wheel, fuel selectors, flap lever or switch |
| `CK_Instruments_<ac>` | dial faces, needles, cards, the attitude ball, radio faces and buttons, placards (the graphics atlas, not baked) |
| `CK_Glass_<ac>` | windscreen and side windows (alpha-blended) |
| `CK_GaugeGlass_<ac>` | instrument cover glass and the compass lens (alpha-blended; dust texture for a custom shader) |

## Names

- `Cockpit`: the root, at the aircraft origin of the game (`src/plane/model.js`).
- `Static_<slot>`: the joined static interior, one per material.
- `INST_<id>`: an instrument's frame (local +Z out of the dial towards the pilot, +Y up the dial); its moving parts are `INST_<id>_<part>`, e.g. `INST_ASI_needle`, `INST_ALT_needle100/1000/10000`, `INST_AI_roll` → `INST_AI_ball`, `INST_TC_plane`, `INST_TC_ball`, `INST_HI_card`, `INST_TACH_L_needle`, `INST_COMPASS_card`, `INST_CLOCK_hour/minute`.
- `CTL_<name>`: controls, e.g. `CTL_YOKE_L` → `CTL_YOKE_L_wheel`, `CTL_STICK_L` → `CTL_STICK_L_pitch`, `CTL_THROTTLE` (twin: `CTL_THROTTLE_L/R`), `CTL_PROP`, `CTL_MIXTURE`, `CTL_FLAP`, `CTL_TRIM_wheel`, `CTL_PEDAL_PL` → `CTL_PEDAL_PL_toe` (P pilot, C copilot; L/R pedal), `CTL_FUELSEL`, `CTL_IGNITION`.

## The sidecar

```
{ "aircraft", "conventions": {...}, "eye": {"pilot": [x,y,z], "copilot": [...]}, "inputs": {name: meaning},
  "lightmap": {"file", "uv", "scale", "encoding"},
  "instruments": {"ASI": {"node": "INST_ASI", "kind", "size_mm", "centre": [x,y,z],
                          "parts": [{"node": "INST_ASI_needle", "parent", "pivot": [x,y,z], "channels": [
                              {"kind": "rotate", "axis": [0,0,1], "input": "airspeed_kt", "unit": "kt",
                               "rest_deg": 149, "deg_per_unit": -1.8625, "min": 0, "max": 160,
                               "clockwise_rest_deg": -149, "clockwise_deg_per_unit": 1.8625}]}]}, ...},
  "controls": [{"node": "CTL_YOKE_L", "pivot", "channels": [{"kind": "translate", "axis": [0,0,1], "input": "pitch",
                "rest_m": 0, "m_per_unit": 0.075, "min": -1, "max": 1}]}, ...] }
```

angle = rest_deg + deg_per_unit × clamp(value, min, max), applied about the node's local axis on top of its bind pose; the full rules (and the sign flips Unity's X mirror needs) are in each sidecar's `conventions`.

# Sky Runner aircraft models

Nine original aircraft, modelled, shaded and baked entirely in Blender 5.3 from Python (`art/scripts/`).
No downloaded textures, HDRIs or models. Source file: `art/blender/aircraft.blend` (the Tide Runner: `art/blender/amphibian.blend`, the Jet Runner: `art/blender/jet.blend`, the Loop Runner: `art/blender/loop.blend`, the Swift Runner: `art/blender/swift.blend`, the Wind Runner: `art/blender/wind.blend`, the Haul Runner: `art/blender/haul.blend`). Textures are kept as
files under `art/textures/` and are not packed into the .blend. Preview renders are in `docs/art/`.

| file | size | visible tris | hidden-by-default tris | textures |
|---|---|---|---|---|
| `runner.glb` | 1.38 MB | 51,701 | 57,124 | 16 WebP |
| `bush.glb` | 1.46 MB | 53,449 | 57,444 | 16 WebP |
| `twin.glb` | 1.40 MB | 60,329 | 59,164 | 13 WebP |
| `tide.glb` | 1.08 MB | 47,566 | 30,709 | 13 WebP |
| `jet.glb` | 0.63 MB | 43,473 | 0 | 10 WebP |
| `loop.glb` | 0.74 MB | 49,807 | 0 | 10 WebP |
| `runner_lod1.glb` | 0.66 MB | 5,302 | 1,732 | 9 WebP |
| `bush_lod1.glb` | 0.72 MB | 5,300 | 1,732 | 9 WebP |
| `twin_lod1.glb` | 0.66 MB | 6,256 | 1,792 | 6 WebP |
| `tide_lod1.glb` | 0.51 MB | 5,927 | 1,043 | 6 WebP |
| `jet_lod1.glb` | 0.39 MB | 4,678 | 0 | 6 WebP |
| `loop_lod1.glb` | 0.49 MB | 4,949 | 0 | 6 WebP |
| `swift.glb` | 0.66 MB | 47,694 | 0 | 10 WebP |
| `swift_lod1.glb` | 0.42 MB | 5,006 | 0 | 6 WebP |
| `wind.glb` | 0.61 MB | 44,527 | 0 | 10 WebP |
| `wind_lod1.glb` | 0.37 MB | 5,219 | 0 | 6 WebP |
| `haul.glb` | 1.14 MB | 79,178 | 0 | 10 WebP |
| `haul_lod1.glb` | 0.88 MB | 7,628 | 0 | 9 WebP |

The hidden triangles are the upgrade parts, the alternative blade sets and the floats. Only a few of them are
shown at once.

## Frame and units

The frame is the game frame: metres, Y up, nose toward -Z, right wing toward +X. The root node is named after the
aircraft (`runner`, `bush`, `twin`) and sits at the origin with no rotation. All other nodes have identity
rotation and scale, except `LandingLight` and `TaxiLight`, which are tilted down about X. Every pivot listed below
was read back from the exported GLB (`sr_export.verify`).

The bounding box of the runner is x ±5.111, y -1.549 to 1.694, z -4.03 to 4.841. The tyre bottoms are at
y = -1.55, the physics wheel contact height at rest.

## Node contract (as built)

Positions are world positions in the game frame, for the runner. Differences in the bush and twin are listed after.

| node | position | notes |
|---|---|---|
| `Body` | 0,0,0 | All fixed exterior in one mesh, with materials `Paint` (clear-coated faces) and `Trim` (metal, rubber, lenses). |
| `FlapL` / `FlapR` | ±1.75, 0.7365, 0.25 | Rotate about local X. Junkers-style external flaps. |
| `AileronL` / `AileronR` | ±3.70, 0.789, 0.20 | Rotate about local X. |
| `SpoilerL` / `SpoilerR` | ±2.10, 0.887, -0.75 | Rotate about local X. The hinge sits on the wing skin. |
| `Elevator` | 0, 0.36, 4.42 | Rotates about local X. Both halves, the torque tube and the trim tab move as one. |
| `Rudder` | 0, 0.42, 4.47 | Rotates about local Y. |
| `Prop` | 0, -0.05, -3.86 | Spins about local Z. Children: `Blades` (2 blades, shown) and `Blades_1`…`Blades_5` (hidden). |
| `Spinner` | 0, -0.05, -3.86 | Separate node at the hub. It does not need to spin. |
| `GearL` / `GearR` | ±0.54, -0.60, 0.10 | Top of the leg (x·0.45, as model.js). Move it on Y for suspension. Children: `LegL/R` (mesh), `WheelL/R`. |
| `WheelL` / `WheelR` | ±1.20, -1.25, 0.10 | Origin on the axle; spin about local X. Tyre radius 0.30. |
| `GearN` | 0, -0.60, -2.40 | Children: `LegN` and `WheelN`. |
| `WheelN` | 0, -1.31, -2.40 | Nose tyre radius 0.24 (see deviations). |
| `Cockpit` | 0,0,0 | Interior mesh (10.5k tris). Child: `PanelFace`. |
| `PanelFace` | 0, 0.26, -1.92 | Flat quad 0.96 × 0.283, tilted 0.12 rad back in the mesh, UV 0..1 (u to the right, v up), material `PanelScreen`. |
| `Glass` | 0,0,0 | All panes, material `Glass` (alpha blend, double-sided). |
| `NavL` / `NavR` | ∓5.112, 0.837, -0.99 | Red on the left, green on the right. Empties on the wingtip lenses. |
| `StrobeL` / `StrobeR` | ∓5.10, 0.837, -0.86 | Empties. |
| `Beacon` | 0, 1.667, 4.30 | On top of the fin. |
| `TailLight` | 0, 0.31, 4.75 | Extra: the white tail light on the tail cone. |
| `LandingLight` | -1.72, 0.754, -1.254 | Left wing leading edge. Points along -Z, tilted 8° down. |
| `TaxiLight` | -1.98, 0.760, -1.254 | Points along -Z, tilted 3° down. |
| `Floats` | 0, -1.30, 0 | Amphibious floats with struts, spreader bars and the wheels in their wells (runner and bush only). Hidden. |
| `WaterRudderL/R` | ±1.25, -1.433, 2.26 | Children of `Floats`. Hinge origin; turn about local Y. Hidden. |

**Bush.** `AileronL/R` at ±3.95, 0.795, 0.43; `FlapL/R` at ±1.835, 0.738, 0.48; `SpoilerL/R` at ±2.22, 0.917,
-0.67. The bigger wing has a deeper chord, so the hinge lines move aft. Wingtips are at x ±5.40 and the
nav lights at ±5.412. `WheelL/R` are at y -1.10 (tyre radius 0.45) and `WheelN` at -1.19 (radius 0.36). The tyre
bottoms are still at -1.55.

**Twin.** No `Prop` or `Spinner`. Instead it has `PropL` / `PropR` at ±2.05, 0.5, -2.32, each holding its own
`Blades` (3 blades) and `Blades_1`…`Blades_5`. Node names repeat under the two props, so look them up with
`propL.getObjectByName('Blades')`. `SpinnerL` / `SpinnerR` sit at the same hubs. The right prop's blades are
mirrored, so it turns the other way (model.js `twinProps[1].rotation.z -= …`). The nacelles are part of `Body`.
`AileronL/R` are at ±3.925, 0.794, 0.50 and `FlapL/R` at ±1.80, 0.738, 0.55; each flap has two pieces, inboard
and outboard of the nacelle. `SpoilerL/R` are at ±2.18, 0.94, -0.65. Wingtips are at ±5.30. The twin has no
`Floats`.

**Jet (the Jet Runner).** `art/scripts/jet_build.py`, `jet_tex.py`, `jet_main.py`. No `Prop` and no upgrade parts. `GearR`, `GearL`
and `GearN` carry `fold` (the turn that puts them away: the mains inwards into the wing's root, the nose wheel forwards), and `WellR`,
`WellL`, `WellN` are the dark openings, shrunk away once the wheels are up. In the cabin `StickL`, `StickR`, `Throttle`, and
beside it `FlapLever` and `BrakeLever`, turn about local X. The pilot's eye is at (-0.30, 0.62, -1.02); the tyres' bottoms are at
y = -1.35 (mains) and -1.22 (nose), legs at full reach.

**Tide (the flying boat).** Its own layout, in the same frame (`src/plane/frame.js` holds what the game needs to know of
it); the tyre bottoms are at y -1.30. The common names mean the same things, with these differences and additions:

| node | position | notes |
|---|---|---|
| `WingL` / `WingR` | ±0.97, 0.80, 0.80 | Empties at the fold. Children: `WingPanelL/R`, the flap, aileron, spoiler, nav and strobe light of that side. `extras.fold`. |
| `Prop`, `Spinner` | 0, 1.02, 1.46 | A pusher: three blades (and the upgrade's sets) behind the pod. |
| `GearL` / `GearR`, `GearN` | ±0.68, -0.56, 0.34; 0, -0.45, -1.72 | The legs turn about these to fold; `extras.fold`, and the main wheels' own on `WheelL/R`. |
| `WellL` / `WellR` / `WellN` | | The dark openings the wheels fold into. The game shrinks them away once the wheels are up. |
| `WaterRudder` | 0, -0.33, 2.80 | Turns about Y to steer; `extras.fold` lifts it. |
| `StickL` / `StickR` | ±0.28, -0.49, -1.42 | Children of `Cockpit`, as all below. Pivot at the boot: X pitch, Z roll. |
| `Throttle` | 0, -0.32, -1.33 | Turns about X, forward for power. |
| `WheelLever` | 0, -0.29, -1.475 | The wheels' lever, at the head of the console: turns about X. |
| `TrimWheel` | 0, -0.305, -1.13 | Turns about X. |
| `PedalLL` `PedalLR` `PedalRL` `PedalRR` | | Seat, then pedal. Turn about X. |
| `StartButton` | -0.12, -0.137, -1.595 | Pushes along Z. |
| `PanelFace` | 0, 0.045, -1.62 | 0.90 × 0.264, tilted 0.30 rad. The raised ring round its middle fits the angle-of-attack dial (`ui/panel.js`). |

`extras.fold` is `[x, y, z]`: folded, the part has turned about that axis by its length in radians.

### Hidden-by-default parts

Every part that starts hidden carries `extras.default_hidden = 1`, which appears in three.js as
`userData.default_hidden`. Hide these after loading:

```js
gltf.scene.traverse(o => { if (o.userData.default_hidden) o.visible = false; });
```

### Blade sets (Prop children)

| node | runner / bush | twin (per engine) |
|---|---|---|
| `Blades` | 2 blades, chord 0.17 | 3 blades, chord 0.17 |
| `Blades_1` | 2 blades, wide chord 0.21 | 3 blades, wide 0.20 |
| `Blades_2` | 3 blades | 3 blades, swept |
| `Blades_3` | 3 blades, swept (scimitar) | 4 blades |
| `Blades_4` | 4 blades, swept | 4 blades, swept |
| `Blades_5` | 4 blades, swept, polished | 4 blades, swept, polished |

The blade radius is 0.98 on the runner and bush and 0.80 on the twin. All sets are twisted aerofoils, painted
black with yellow tips; `Blades_5` is bare polished metal. Show one set at a time.

### Upgrade parts `up_<upgrade>_<level>_<part>`

All upgrade parts are hidden by default. When the parts of one kind replace each other, show only the
highest-level variant at or below the current level.

| upgrade | parts (runner / bush) | twin |
|---|---|---|
| engine 1 | `up_engine_1_stacks` (exhaust stacks) | stacks on both nacelles |
| engine 2 | `up_engine_2_scoop` (chin intake), `up_engine_2_spinner` (livery colour) | `up_engine_2_spinnerL/R` |
| engine 3 | `up_engine_3_louvres` (cowl louvres) | none |
| engine 4 | `up_engine_4_stacks` (chrome), `up_engine_4_spinner` (chrome) | `up_engine_4_spinnerL/R` |
| engine 5 | `up_engine_5_band` (gold nose band), `up_engine_5_spinner` (gold) | `up_engine_5_spinnerL/R` |
| efficiency 5 | `up_eff_5_spinner` (long polished spinner) | `up_eff_5_spinnerL/R` |
| fuel 1–3 | `up_tank_N_tiptankL/R` (1 small, 2 full size, 3 gold) | same |
| fuel 4–5 | `up_tank_N_droptankL/R` with pylons (5 gold) | same |
| wing 1–4 | `up_wing_N_tipL/R`: tip extensions out to x = ±Xt·(1 + 0.07N), matching progress.js span. Each has its own nav and strobe lenses; extras `nav_anchor` gives the new nav-light position. | same |
| wing 1 | `up_wing_1_cuffs` (leading-edge cuffs) | same |
| wing 2 | `up_wing_2_vgs` (vortex generators) | same |
| wing 3 | `up_wing_3_fences`, plus `up_wing_3_flapL/R` (flap extensions, children of `FlapL/R`, so they move with them) | same |
| wing 4 | `up_wing_4_stripes` (gold) | same |
| gear 1 | no mesh. Scale `WheelL/R/N` by 1.15 and lower the axle by r·0.15 so the tyre stays on the ground. | same |
| gear 2 | `up_gear_2_legL/R/N` (sturdier legs: hide `LegL/R/N`), `up_gear_2_hubL/R/N` (gold hub caps, children of the wheels) | same |
| gear 3 | `up_gear_3_spatL/R/N` (wheel spats in livery colour, children of `GearL/R/N`, sized for 1.15× tyres) | same |
| gear 4 | `up_gear_4_legL/R/N` (chrome legs), `up_gear_4_spatL/R/N` (chrome spats) | same |
| hold 1, 2, 4 | `up_hold_N_pod` (belly cargo pod; 4 has a gold band) | same |
| hold 3 | `up_hold_3_doors` (big aft cargo doors on both sides) | same |

When a wing tip extension is shown, move the nav and strobe lights to the new tip (`userData.nav_anchor`). The
physics wingtip contact point should scale with the span in the same way.

## Materials and textures

All materials are glTF PBR and are built from baked textures. The textures come from Cycles bakes of position,
normal, a material-zone attribute, part class, curvature and AO, combined with numpy synthesis (`sr_tex.py`):
livery, decals, panel lines, rivets, dirt, exhaust soot and chipping. Each texture set has base colour (sRGB),
ORM (R = AO, G = roughness, B = metallic; exported as the occlusion and metallicRoughness textures) and a
tangent-space normal map (OpenGL, +Y up). The GLBs store them as WebP (`EXT_texture_webp`, required) at quality
80. After export, `art/scripts/sr_pack.py` (plain Python with Pillow; `sr_export` runs it) re-encodes the ORM
images at half size: they hold no fine detail. Base colour and normal maps keep their full size.

The meshes are Draco-compressed (`KHR_draco_mesh_compression`, required): positions at 13 bits, normals 9,
UVs 12, compression level 10. The game's GLTFLoader has the DRACOLoader set up (`src/assets.js`).

| material | texture set | notes |
|---|---|---|
| `<id>.Paint` | ext, 2048² | `KHR_materials_clearcoat`: coat 1.0, coat roughness 0.04; base specular 0.3 |
| `<id>.Trim` | ext (shares the Paint images) | no coat |
| `<id>.Parts` | parts, 1024² | gear legs, wheels, spinner(s), blades |
| `<id>.Interior` | int, 1024² | cockpit |
| `<id>.Upgrades` | up, 1024² | all `up_*` parts; light coat 0.6 |
| `<id>.Floats` | float, 1024² | floats (runner and bush) |
| `<id>.Glass` | none | tint (0.06, 0.08, 0.085), alpha 0.26, roughness 0.03, BLEND, double-sided |
| `<id>.PanelScreen` | `panel_placeholder` 1024×304 | Emissive stand-in. Replace `map` / `emissiveMap` with the game's instrument canvas. |

The exporter marks every material double-sided because Blender's backface culling was left off. The game draws
them single-sided (`THREE.FrontSide`), so every exterior shell must face outward: `sr_main.fix_shells` runs at the
end of each build and turns inside-out closed shells (negative volume) and open shells facing their own centre
the right way out. It skips the cockpit lining, the glass, the panel face and the inward-facing ducts (inlets,
exhaust bores). The left wing half used to be inside-out, so the underside registration showed through its top
skin, mirrored.

The liveries are SR-101 Island Runner (red #b5261d over white), SR-214 Bush Runner (yellow-orange #d9930f with a
dark belly and wingtips) and SR-330 Twin Runner (blue #2456a8 over white with a gold pinstripe). Each has its
registration on both sides of the aft fuselage, on top of the right wing and under the left wing, and its name in
script on both sides of the fin; the Island Runner carries the game's, Farwing (`art/scripts/sr_letter.py` repaints
the name alone, without a new bake).

## LOD1

LOD1 has the same node contract **minus `Cockpit`/`PanelFace` and all `up_*` parts**. The meshes are decimated
and the textures scaled down (ext 512², parts and floats 256²). `Blades_1…5` and `Floats` are still present and
hidden. The glass is nearly opaque (alpha 0.82) because there is no interior behind it.

## Deviations from model.js / physics.js, and why

- **Nose stations.** The first two fuselage stations of the single-engine nose are wider (z -3.72: 0.40/0.32/-0.07;
  z -3.5: 0.48/0.41/-0.10) so the spinner and the cowl inlets fit. The twin has its own pointed nose that runs to
  z -4.06.
- **Hinge heights.** Flap hinges sit at y = wingY - 0.022 (about 0.737 instead of 0.74), and the spoiler hinges
  sit on the wing skin (0.887 instead of 0.87), so the surfaces meet the wing without gaps. On the bush and twin
  the hinge lines follow their deeper chord, as listed above.
- **Runner trailing edge.** Ahead of the ailerons the trailing edge is straightened, which adds up to about 0.1 m
  of chord outboard, so the aileron gap stays even.
- **Nose wheel.** The nose wheel radius is 0.24, not 0.30, so the axle is at y -1.31; the tyre still touches
  y -1.55.
- **Wing span.** The bush wingtip is at x ±5.40 (0.30 m beyond the physics wingtip point) and the twin's at ±5.30
  (+0.20). The twin wing is cantilevered with no struts, and its flaps are split around the nacelles.
- **Panel face.** The model.js panel face (1.12 × 0.33) pokes through the fuselage skin at its top corners, so
  `PanelFace` is 0.96 × 0.283 (same aspect) at the same centre and tilt. Size the canvas plane from the
  `PanelFace` mesh.
- **Windscreen.** The windscreen reaches back to z -1.43, under the wing leading edge.
- **Tail skid contact.** The physics tail-skid contact point (0, -0.55, 4.3) is about 0.7 m below the tail cone,
  so there is no geometry there. The tail bumper sits on the cone at z ≈ 4.05.
- **Extra nodes.** `LegL/R/N` and `TailLight` are extra nodes; model.js does not name them.

## Rebuilding

In Blender, with the Blender MCP or the Python console:

```python
import sys; sys.path.insert(0, r"<repo>/art/scripts")
import sr_main; sr_main.reload(); import sr_pipeline as P
for ac in ('runner', 'bush', 'twin'):
    P.stage_build(ac)
    P.stage_tex(ac, ('ext', 'parts', 'int'))
    P.stage_tex(ac, ('up', 'float'))
    print(P.stage_export(ac))   # writes <ac>.glb and <ac>_lod1.glb and verifies them
P.save()
```

Each aircraft takes about 6 minutes on an RTX 5060 Ti (Cycles OptiX). The bakes dominate.

**Loop (the Loop Runner).** `art/scripts/loop_build.py`, `loop_tex.py`, `loop_main.py`. One `Prop` with one set of `Blades`, no upgrade
parts. An open cockpit for one, in the middle: `StickL`, `PedalLL` and `PedalLR`, and on the left rail `Throttle`, `FlapLever` and
`BrakeLever`, turning about local X. The spoilers are on the lower wing. The pilot's eye is at (0, 0.72, 0.95); the tyres' bottoms are
at y = -1.35 (mains) and -1.31 (nose), legs at full reach.

**Swift (the Swift Runner).** `art/scripts/swift_build.py`, `swift_tex.py`, `swift_main.py`; its cockpit is the Loop Runner's
(`loop_build.py build_cockpit`), moved. One `Prop` of four blades, no upgrade parts. `GearL/R/N` carry `fold` (an axis, its length the
whole turn in radians), and the wells are drawn only while the wheels are out. `StickL`, `PedalLL`, `PedalLR`, `Throttle`, `FlapLever`,
`BrakeLever` as the Loop Runner's; the shelf under the dials is left bare for buttons. The pilot's eye is at (0, 0.80, 0.75); the
tyres' bottoms are at y = -1.33 (mains) and -1.28 (nose), legs at full reach.

**Haul (the Haul Runner).** `art/scripts/haul_build.py`, `haul_tex.py`, `haul_main.py`; its cockpit has the Loop Runner's controls
on the left of two seats, up a step at the front of a hold one can walk through (`Cockpit` holds both). Four propellers: `PropL`, `PropR` (inner), `PropL2`, `PropR2`
(outer). `Ramp` and `RampFloor` (its outside and its inside) hinge at (0, -1.25, 4.30); their `fold` (radians about x) lets the ramp
down to the ground of an aircraft standing level. The web game keeps it shut. The pilot's eye is at (-0.46, 0.32, -5.55), the hold's
floor at y = -1.25, the tyres' bottoms at y = -2.40, legs at full reach. `PanelFace` is 0.86 x 0.252 m, its right end for the four
engines. The sloping top of the stand between the seats (17.5 x 23.5 cm at (0, -0.40, -5.90)) is left free for buttons.

**Wind (the Wind Runner).** `art/scripts/wind_build.py`, `wind_tex.py`, `wind_main.py`; its cockpit is the Loop Runner's made
wider, under one clear canopy. `Prop` has two halves, `Blades` and `Blades2`, each on its own hinge at the hub; their `fold`
(radians about x, y, z) lays them back along the nose (`rig.js` poses them by `furl`). The wheels do not fold. The bare shelf
under the dials is left free for buttons.

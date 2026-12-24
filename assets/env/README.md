# Environment assets

Scenery for Sky Runner's archipelago and the generated world's biomes: vegetation, rocks, the airfield set, villages, boats, landmarks, ground textures,
tree impostors, a cumulus sprite sheet and two animated animals. Everything here was modelled and textured in this
repository. The procedural Blender materials are baked to images, and nothing was downloaded (but
for `surfaces/`, made from Poly Haven's CC0 scans: `assets/CREDITS.md`). The sources are in
`art/blender/environment.blend`, `art/scripts/env_*.py` and `art/textures/env/` (see "Rebuilding" below). The preview
renders are in `docs/art/env/`.

The game loads these through `assets/manifest.json` (each file lazy, with a version: bump it when the file changes);
the procedural scenery stays the fallback for anything that is missing or fails.

Total: about 60 MB, of which:

| group | MB |
|---|---:|
| ground textures | 24.1 |
| biome plants and rock | 9.4 |
| vegetation | 8.9 |
| landmarks | 4.0 |
| village | 3.8 |
| rocks | 3.5 |
| airfield | 3.4 |
| boats | 1.0 |
| impostors | 3.4 |
| sky | 0.1 |
| fauna | 0.06 |

## Conventions (all files)

**Frame and units.**
- Units are metres; the frame is glTF's Y-up.
- Every model stands on its origin at ground level. Exceptions:
  - boats, the shipwreck and the waterfall pool: origin on the waterline;
  - the jetty: origin at its shore end, on the waterline;
  - the bird and the turtle: origin at the body centre.
- Rocks and trunks sink 0.1–0.5 m below the origin, so they sit in uneven ground without gaps.
- **Front** is game **+Z**: building doors, boat bows, the bird's head. In Blender that is -Y.
- Node names have the asset prefix stripped. A file's top node is the asset's name.

**LODs.** Most models come as:

```
<name>                       (root; extras.kind = "palm", "house", "boat", ...)
 ├─ <name>_LOD0              (full model: one or more meshes and named empties)
 └─ <name>_LOD1              (one decimated mesh; extras.default_hidden = 1)
```

- Hide `<name>_LOD1` on load (`extras.default_hidden`). Switch to it at about 150–250 m for buildings and boats,
  and at 80–120 m for trees.
- Both LODs share one material, so a LOD swap changes no textures.
- Small props have no LOD1. They are cheap enough, and they should be culled by distance instead.

**Materials.**
- Each model has one baked PBR material, `<name>.Baked`:
  - base colour (with baked ambient occlusion mixed in);
  - ORM (R occlusion, G roughness, B metallic);
  - tangent-space normal.
- Textures are embedded WebP. Baked sets are 2048² for the hangar, the shipwreck and the waterfall, 1024² for the other
  buildings, boats, rocks and landmarks, and 256–512² for props and the seabird.
- Materials named `K_…` are kept unbaked:
  - emissive lenses and lamps: `K_Lamp`, `K_LampBulb`, `K_Beacon`, `K_EdgeLens`, `K_PAPILens`, `K_LighthouseLamp`;
  - alpha-tested meshes: `K_Chainlink`, `K_FishNet` (`MASK`, double-sided, tiled UVs);
  - water: `K_Waterfall`, `K_Pool` (`BLEND`);
  - the turtle's flat colours.
- The game can find these by name and swap or animate them (lamp intensity at night, PAPI colours).

## Vegetation: `vegetation/` (8.9 MB)

| file | height | LOD0 tris | LOD1 tris |
|---|---|---:|---:|
| palm_a.glb | 13 m (leaning) | 1572 | 196 |
| palm_b.glb | 16 m | 1888 | 224 |
| palm_c.glb | 18 m | 1732 | 216 |
| palm_d.glb | 21 m (strong lean) | 1340 | 184 |
| tree_rainforest.glb | 24 m, 25 m crown | 2880 | 388 |
| tree_broadleaf.glb | 14 m | 2480 | 344 |
| tree_flowering.glb | 13 m, red-orange blossom | 2500 | 388 |
| shrub_round.glb | 2.9 m (LOD1 3.1 m) | 1300 | 344 |
| shrub_flowering.glb | 2.7 m | 1100 | 320 |
| mangrove.glb | 7 m, on prop roots | 1474 | 294 |

### The flora set (in `vegetation/`)

Ground cover, bushes, saplings, deadwood and stones for meadows, forest edges, shores and dry country, made by
`art/scripts/env_flora*.py` (collection `vegetation` of `art/blender/environment.blend`). They are listed in the
manifest and in `MODELS.vegetation` of `src/data/scenery.js`. The grasses, flowers, clover, heather, reeds and ferns are
the ground cover round the camera (`src/data/groundcover.js`, `world/groundcover.js`, which reads the wind UVs); the
bushes, saplings, logs, stumps and stones are the streamed ground's undergrowth (`src/data/biomes.js` `UNDER`).

| file | height, what | LOD0 tris | LOD1 tris | KB |
|---|---|---:|---:|---:|
| grass_meadow.glb | 0.7 m, lush meadow tuft, two top-view cards over the base | 52 | 20 | 636 |
| grass_tall.glb | 1.1 m, tall seeding grass: nodding panicles, timothy spikes | 56 | 24 | 636 |
| grass_dry.glb | 0.9 m, dry golden grass with oat-like heads | 48 | 18 | 636 |
| reeds_cattail.glb | 1.9 m, reeds and cattails for wet shores | 48 | 18 | 635 |
| flower_lupin.glb | 1.5 m, lupins: blue, violet and pink spikes over palmate leaves | 40 | 16 | 473 |
| flower_daisy.glb | 0.7 m, ox-eye daisies | 38 | 14 | 474 |
| flower_poppy.glb | 0.7 m, red field poppies | 42 | 12 | 474 |
| flower_buttercup.glb | 0.7 m, yellow meadow buttercups | 42 | 12 | 474 |
| flower_fireweed.glb | 1.1 m, pink fireweed | 40 | 16 | 473 |
| flower_heather.glb | 0.3 m, a mound of flowering heather | 24 | 12 | 473 |
| clover_patch.glb | 0.3 m, white and red clover, flat over the ground | 16 | 6 | 472 |
| fern_moss.glb | 0.6 m, lady ferns arching out of a moss carpet | 94 | 32 | 639 |
| bush_berry.glb | 2.5 m, berry bush: glossy oval leaves, red berries | 1258 | 448 | 1698 |
| bush_rose.glb | 2.4 m, wild rose in flower on arching canes | 1352 | 472 | 1703 |
| bush_juniper.glb | 2.7 m, common juniper, a narrow blue-green column | 1234 | 440 | 1709 |
| sapling_birch.glb | 4.8 m, young silver birch | 1144 | 436 | 1431 |
| sapling_spruce.glb | 2.7 m, young Norway spruce | 876 | 410 | 1418 |
| log_fallen.glb | 0.6 m, fallen mossy log, 4.2 m long, a sawn end and a broken one | 291 | 80 | 1172 |
| stump.glb | 0.6 m, weathered stump: rings, checks, flared roots | 218 | 104 | 1172 |
| stones_scatter.glb | 0.3 m, nine lichen-spotted stones over 1.6 m | 480 | 140 | 1204 |

- **Cards from full 3D plants.** Each card picture is a render of a real 3D plant (`env_flora_src.py`: stems, leaves,
  petals and seed heads as geometry, colour from vertex colours and leaf-vein noise), from the side or from above, with
  an ambient-occlusion pass and a view-space normal pass. `env_flora_pack.py` packs them into three 1024² atlases:
  `flora_flowers` (lupin, fireweed, daisy, poppy, buttercup, heather, clover; clover and meadow from above),
  `flora_grass` (meadow, tall and dry grass, reeds, a fern frond; moss and grass from above), `flora_shrub` (berry
  bush, wild rose, juniper, spruce, birch and pine sprays). Colour has the occlusion in it; the normal map is eased
  toward the card's own normal; ORM is 512².
- **Materials:** `flora.Flowers`, `flora.Grass`, `flora.Shrub` (`MASK` at 0.5, double-sided), `flora.Wood` (bark,
  end grain and lichen stone in one 1024² set, `env_flora_tex.py`), and the saplings' bark is `veg.BarkB`. A clump
  is one material; a bush is two.
- **Ground cover** is bent cards (two to four rows, curving out from the clump) crossed round the centre, plus near-flat
  cards of the top-view pictures; normals lean up so a clump shades as one tuft. LOD1 keeps about 40 % of the cards,
  grown a little.
- **Wind:** a second UV set (`TEXCOORD_1`): x is the sway weight, 0 at the root to 1 at the tips (ground cover:
  (height / plant height)^1.5; bushes and saplings: 0.35 (height / H)² + 0.65 (distance from the axis / crown
  radius)^1.5; deadwood and stones 0); y is a phase, one random value per card or branch. The ground cover sways by it (`world/groundcover.js`); the bushes and saplings don't sway yet.
- Each has impostors in `impostors/` like the trees'.

**LOD1.** Each LOD1 keeps the LOD0's outline and 85–110 % of its cover seen from the side, from 30° and 60° up and
from above (measured with `art/scripts/env_cover.py`; `docs/art/env/vegetation_lod1_palms.png` and
`vegetation_lod1_trees.png` show each LOD0 beside its LOD1):
- palms: every frond of the LOD0 as one flat card through the same rachis points (3 segments, the V fold opened flat),
  so the crown no longer thins out; no coconuts;
- trees and shrubs: 85–95 large cards, one per branch end in turn, pulled in toward the crown centre so the crown is
  no wider or taller than the LOD0's (the shrubs' LOD1s were half again as big as the LOD0s before).

**Materials.**
- Trunks and branches are `veg.PalmBark` and `veg.Bark` (opaque).
- Foliage is alpha-cutout cards:
  - `veg.Frond` (palm fronds);
  - `veg.Leaf` (four leaf-cluster kinds in one atlas);
  - `veg.GrassFern` (grass and fern cards).
- The cards are `alphaMode: MASK` and double-sided.
- Their normals point outward from the crown, so a crown shades as one volume.
- The coconuts are `veg.Coconut`.

**Tint.**
- Every foliage vertex carries a colour in `COLOR_0`, the `tint` attribute: per frond or per cluster, about 0.65–0.95
  green-yellow.
- Multiply it into the base colour. three.js does this with `vertexColors: true`; the exported materials already
  expect it.
- For more variety per instance, multiply an instance colour on top: slightly yellower on dry islands, darker in
  rainforest.

**Scattering.**
- Use random yaw and 0.85–1.15 uniform scale. Lean palms a few degrees toward the sea; palm_a and palm_d already
  lean.
- Palms: a band 10–40 m behind the high-water line, 1 per 80–150 m² on beaches and more sparsely inland.
- Broadleaf, flowering and rainforest trees: inland at 1 per 60–120 m². Rainforest dense on wet windward slopes,
  flowering trees near villages.
- Shrubs: 1 per 20–40 m² at forest edges.
- Mangroves: in tidal water at 0 to -0.5 m, in clumps of 3–8.
- Grass clumps: 1 per 2–4 m² near the camera (fade out by 60–80 m).
- Fern clumps: under trees, 1 per 3–6 m².

**Impostors: `impostors/`** (1.9 MB). Three RGBA WebPs per tree or shrub, each 1024 × 512, rendered orthographically
from the LOD0 (`env_impostor.py`, packed by `env_impostor_pack.py`):

| file | left half | right half |
|---|---|---|
| `<name>_impostor.webp` | albedo, front view (looking along -Z) | albedo, side view (looking along -X) |
| `<name>_impostor_normal.webp` | normals, front view | normals, side view |
| `<name>_impostor_top.webp` | albedo, from straight above | normals, from straight above |

- **Albedo** is the plain base colour (texture × tint): no sky, sun or occlusion is baked in, so light it as the game
  lights the trees, with no colour gain. `mean_srgb` in the JSON is each atlas's mean colour over its opaque texels.
- **Normals** are the crown's shading normals (the cards' crown-outward normals with their normal maps) in each view's
  own frame: X to the right of the picture, Y up the picture, Z toward the viewer, stored as `n * 0.5 + 0.5` like a
  tangent-space normal map (OpenGL +Y). Lit with them, the billboard shades as a rounded crown instead of a flat disc.
  The alpha is the same as the albedo's.
- **Top view**: image right = +X, image up = -Z, the plant's origin at the centre of each half; the quad is
  `top_quad_m` square, laid flat at about the crown's height. Use it for views from high above, blending from the
  side views as the camera climbs past about 50°.
- `impostors.json` keeps its fields (`file`, `size_px`, `quad_width_m` = `quad_height_m`, `plant_top_m`, `origin`:
  bottom centre of each half = the plant's base) and adds `colour`, `mean_srgb`, `normal_file`, `normal_space`,
  `top_file`, `top_views`, `top_quad_m` and `top_origin` (and the files' `*_kb`).
- Draw two crossed quads, or one camera-facing quad that blends between the halves by view angle; beyond the LOD1
  distance. `docs/art/env/impostors_sheet.jpg` shows every impostor plain and lit by its normals.

## Biomes: `biome/` (9.4 MB)

Plants and a rock for the generated world's four families of country (step 5a-4; `src/data/biomes.js` places them,
`src/world/biomeflora.js` draws them). Built by `art/scripts/env_biome.py` into the `biome` collection of
`art/blender/environment.blend` (one `A_<name>` collection each, LOD0 and LOD1), with the same materials, bake, export
and checks as the islands' plants.

| file | family | height | LOD0 tris | LOD1 tris |
|---|---|---|---:|---:|
| tree_oak.glb | temperate | 19 m, broad round crown | 3440 | 476 |
| tree_pine.glb | temperate, boreal | 23.6 m, Scots pine (rebuilt by `env_flora.py`): bare trunk, grey below and orange above, dead stubs, an open crown of needle pads on near-level limbs | 3042 | 980 |
| shrub_hedge.glb | temperate, tundra | 3.4 m | 1580 | 378 |
| tree_spruce.glb | boreal | 21.5 m, narrow cone of drooping whorls | 6446 | 410 |
| tree_birch.glb | boreal | 17 m, white bark, light open crown | 3152 | 524 |
| tree_acacia.glb | tropical savanna, arid | 9.3 m, flat umbrella crown on three leaders | 2856 | 508 |
| cactus_saguaro.glb | arid | 8.7 m, ribbed column with three arms | 4608 | 1096 |
| shrub_dry.glb | arid | 2.6 m, grey-green scrub | 1548 | 420 |
| rock_sandstone.glb | arid | 3 m, red sandstone (sculpted and baked as the granite boulders) | 1638 | 200 |

- The Scots pine's needles are `flora.Shrub`'s pine sprays (see the flora set above); the rest's foliage is `veg.LeafB`, a 2 × 2 atlas of spruce sprays, pine tufts, birch leaves and dry leaflets
  (`art/textures/env/leaf_biome_*`), alpha-cutout cards as the islands' plants; bark is `veg.BarkB`, four columns
  (birch, pine, acacia, the cactus's 16 ribs; `bark_biome_*`), made by `env_foliage.py` (`biomeleaves`, `biomebark`).
- LOD1s are cards per branch end (one spray per whorl for the spruce), keeping the LOD0's outline.
- Each plant has impostors in `impostors/` (front and side, normal and top pictures), listed in `impostors.json`
  with the islands' plants; their colour gains are `imp` and `impFlat` in `src/data/biomes.js`'s `KINDS`.
- The game draws simple coloured shapes in their place until they load, or if they fail (`fallback` and `colour` in
  `KINDS`).

## Trees of other outlines and sizes (`trees/`)

Twenty-four trees made to differ in outline first: which one it is should be plain from its shadow alone. Built by
`art/scripts/env_trees.py` into `art/blender/trees.blend` (run with `env_trees_run.py`: `build`, `sheet`, `web`, `quest`).
They hold no pictures of their own: leaves and bark are the shared sets in `assets/env/` (`src/world/envkit.js` SETS).
The shade of the crown (darker inside, underneath and towards the rim) is in the vertices. Their sizes in the game, and
which stand together, are in `src/data/scenery.js` (STANDS, FORMS) and `src/data/biomes.js` (PLANTS `stands`).

| file | height | where | LOD0 tris | LOD1 tris |
|---|---|---|---:|---:|
| tree_giant.glb | 44.7 m, a buttressed giant with a dome of boughs over everything else | rainforest | 2552 | 882 |
| tree_umbrella.glb | 27.02 m, a bare trunk under a wide flat umbrella; pink blossom now and then | rainforest | 1600 | 540 |
| tree_pole.glb | 24.89 m, a thin pole with a small tuft at the top | rainforest | 458 | 170 |
| tree_vines.glb | 29.93 m, a tall narrow crown hung with creepers | rainforest | 1062 | 608 |
| tree_forked.glb | 20.83 m, forks low into leaders with a clump each; yellow blossom now and then | rainforest | 1160 | 408 |
| tree_tiered.glb | 21.45 m, level shelves of leaves with air between | rainforest | 2238 | 1374 |
| tree_spreading.glb | 12.76 m, broader than tall, on heavy level limbs | rainforest, open ground | 2126 | 730 |
| tree_leaning.glb | 16.41 m, leans, its crown to one side; white blossom now and then | rainforest, shores | 852 | 434 |
| tree_fig.glb | 21.73 m, many hanging roots under a dense dome | rainforest | 2534 | 792 |
| tree_stilt.glb | 12.33 m, stands on stilt roots | swamp | 650 | 316 |
| tree_fern.glb | 6.55 m, a tree fern: a rosette of fronds | clearings, stream sides | 278 | 116 |
| tree_young_a.glb | 10.45 m, a young tree, slender | clearings, edges | 326 | 90 |
| tree_young_b.glb | 5.84 m, a young tree, low and round | clearings, edges | 246 | 90 |
| tree_dead.glb | 19.4 m, a dead trunk with broken limbs | clearings, edges | 680 | 300 |
| tree_oak_old.glb | 13.9 m, an old oak: short thick trunk, broader than tall | temperate | 2222 | 830 |
| tree_oak_tall.glb | 25.75 m, a forest oak: long trunk, narrow high crown | temperate | 1142 | 558 |
| tree_spruce_tall.glb | 32.15 m, a tall thin spire | boreal | 2564 | 400 |
| tree_spruce_broken.glb | 18.35 m, its top broken off, boughs missing | boreal | 1934 | 374 |
| tree_pine_flat.glb | 14.95 m, a wind-shaped pine with flat plates | temperate, boreal | 906 | 386 |
| tree_pine_mast.glb | 29.74 m, a long bare mast with a small crown | temperate, boreal | 810 | 428 |
| tree_birch_clump.glb | 13.73 m, several stems from one foot | temperate, boreal | 1368 | 504 |
| tree_birch_weeping.glb | 21.1 m, long hanging twigs | boreal | 1196 | 534 |
| tree_acacia_low.glb | 5.89 m, low, wide and many-stemmed | arid | 792 | 324 |
| tree_acacia_tall.glb | 14.71 m, tall, in two storeys | arid | 1200 | 596 |

The rainforest tree, the broadleaf and the oak have the same trunks, sizes and outlines as before, with smaller leaves and the
same shade in the crown (`RELEAF` in `env_trees.py`).

## Rocks: `rocks/` (3.5 MB)

| file | size (w × h × d) | LOD0 tris | LOD1 tris |
|---|---|---:|---:|
| boulder_granite_a.glb | 2.6 × 2.0 × 2.2 m | 1500 | 186 |
| boulder_granite_b.glb | 4.3 × 1.5 × 3.1 m, mossy | 1800 | 224 |
| boulder_basalt.glb | 2.9 × 1.9 × 2.5 m, black volcanic | 1800 | 224 |
| outcrop_basalt.glb | 5.7 × 3.4 × 4.9 m, columnar joints | 940 | 299 |
| outcrop_granite.glb | 9.4 × 2.9 × 6.2 m, a cluster | 3200 | 380 |
| cliff_chunk_a.glb | 12 × 7.8 × 6 m | 2500 | 350 |
| cliff_chunk_b.glb | 8 × 10 × 5 m, tall | 2500 | 350 |
| cliff_chunk_c.glb | 10 × 5 × 7 m, limestone | 2500 | 350 |

- Each rock was sculpted as a dense mesh (160–800k triangles): fracture planes cut its faces, fractal noise roughens
  it, a Voronoi network cuts cracks and steps between blocks, and the cliffs are layered into beds of uneven thickness that dip and warp, hard beds standing out as ledges and soft ones weathered back, the ledges fading in and out along the face. The LOD0 is a
  decimated copy, and the dense mesh's colour, normals and occlusion are baked onto it, so the cracks and edges you
  see are in the normal map. The columnar basalt outcrop is bevelled columns, subdivided and displaced the same way.
- The cliff chunks have flat tops and steep faces: line plateau edges with them, rotated and scaled 0.7–2× (scale
  non-uniformly within ±20 %).
- Scatter boulders by 1 per 200–800 m² on slopes and beaches, half-buried (sink 10–30 % of their height).

## Airfield: `airfield/` (3.4 MB)

| file | what | LOD0 / LOD1 tris | nodes that matter |
|---|---|---|---|
| hangar.glb | Corrugated arched hangar, 22 m span × 8.6 m × 20 m deep, with joint strips over the arch sheets, polycarbonate skylights and roof vents. Door opening 16.3 × 6.2 m, facing +Z; two corrugated sliding leaves with bracing, and clad door pockets either side (35 m wide overall). | 5098 / 420 | `DoorL`, `DoorR`, `DoorLight`, `Shell` |
| hangar_interior.glb | The inside of the same hangar, for the hangar scene: polished floor with yellow lines, I-section ribs, tie beams, purlins. Doors slid open. | 6502 (no LOD) | `Shell`, `Floor`, `Trusses`, `DoorL/R`, `Bench_1/2`, `Shelf_1–3`, `ToolChest`, `Drums`, `Tug`, `Lamps`, `Light_1…6` |
| terminal.glb | Office/terminal, 14 × 8 m: rendered walls on a slab, framed aluminium windows and glazed double doors, weathered rust-red corrugated roof with gutters and downpipes, a deep veranda on timber posts with railings, steps, a bench and a blank sign board, two AC units, a rain tank. | 5170 / 660 | `Building` |
| control_tower.glb | 10 m board-marked concrete shaft with recessed windows and a door canopy, a walkway on brackets with a railing and AC units, an octagonal cab with raked glazing between steel mullions, an overhanging roof, mast, ladder and beacon. | 2292 / 598 | `Tower`, `Beacon` |
| fuel_tank.glb | Horizontal tank on saddles, ladder, pump cabinet with hose, on a pad. | 1838 / 489 | `Tank`, `Pump` |
| windsock.glb | 7 m red/white pole with a sock on a swivel. | 660 | `Pole`, `Sock` |
| runway_edge_light.glb | 0.45 m edge light. | 136 | `Light`, `Glow` |
| papi.glb | One PAPI box (place four in a row, 9 m apart, left of the threshold). | 356 | `Housing`, `Lens` |
| strip_marker_board.glb, strip_marker_tyre.glb, strip_marker_cone.glb | Strip edge markers: a white board, a half-buried white tyre, an orange-and-white cone. | 68 / 480 / 220 | — |
| fence_section.glb | 3 m chain-link section, 2 m high with barbed-wire outriggers. Tile end to end at 3.0 m. | 190 | `Frame`, `Mesh` |
| fence_gate.glb | 4 m double gate. | 292 | `Posts`, `LeafL`, `LeafR` |

**Moving parts and lights.**
- **Hangar doors.**
  - `DoorL` and `DoorR` slide along X.
  - Their `extras.slide_open_x` (−8.35 and +8.35 m) is the offset to add to the node's x when fully open. Open,
    each leaf parks inside its door pocket, the clad box either side of the opening.
  - `DoorLight` is an empty for a lamp over the doors.
- **Hangar interior.**
  - `Light_1…6` are empties under the six work lamps, 3.85 m up: put point or spot lights there.
  - `hangar_interior.glb` replaces `hangar.glb` for the inside view. The shell faces inward, and the floor
    is at y = 0.
- **Windsock.**
  - The `Sock` node's origin is the swivel at 7.2 m; the sock points along local +X.
  - Yaw it about Y to point downwind.
  - Droop it with a rotation about its local Z: about -60° in calm air, 0° at 15 kt and above.
- **PAPI.** `Lens` holds both lenses of the box. Set its material colour red or white from the approach angle.
- **Edge lights.** `Glow` (0.4 m) is the place for a sprite. Space them at 60 m (25–30 m on short strips),
  1.5 m outside the strip edge.
- **Control tower.** `Beacon` is an empty at the rotating beacon.
- **Fence gate.** `LeafL` and `LeafR` are hinged at their outer posts: rotate them about Y to open.

## Settlements: `village/` (3.6 MB)

| file | what | LOD0 / LOD1 tris |
|---|---|---|
| house_stilt.glb | Plank house on log stilts with braces, a thick sago-thatch roof with ragged eaves and a ridge roll, a railed veranda and a ladder. | 2144 / 492 |
| house_tin_cottage.glb | White lapped-weatherboard cottage on stumps: corrugated red roof with gutters, fascias and barge boards, framed windows with shutters and a jalousie, door hood, landing and steps, rain tank and downpipes. | 3288 / 483 |
| house_tin_cottage_b.glb | Yellow cottage, the same build with a rusting galvanised roof and green shutters. | 3384 / 482 |
| house_concrete_a.glb | Turquoise block house: jalousie windows with grilles, plinth band, blue corrugated roof, porch on columns, rain tank, downpipes, AC unit. | 3480 / 585 |
| house_concrete_b.glb | Pink two-storey block house: floor band, balcony with a railing, the same details. | 4726 / 636 |
| house_log_cabin.glb | Log cabin for the generated world's boreal settlements: round logs crossing at notched corners on a stone footing, steep green steel roof with deep eaves, stone chimney, porch on posts with a bench, woodpile. Made by `art/scripts/env_village_b.py`. | 5316 / 499 |
| house_adobe.glb | Adobe house for the arid settlements: earth walls with rounded corners, flat roof behind a parapet on vigas whose ends show, deep small windows, blue door, rain spouts, ladder to the roof, bread oven and a low yard wall. `env_village_b.py`. | 1666 / 483 |
| chapel.glb | Whitewashed chapel, 13 m nave with buttresses and tall windows, corrugated roof with downpipes, a bell tower with louvred belfry and pyramid roof, double doors, steps and a cross. | 5134 / 598 |
| shop.glb | Yellow general store with a false front and sign board, shop windows and roller shutters, an awning on posts, a cooler, crates, a bench, gas bottles and a rain tank. | 3945 / 534 |
| jetty.glb | 32 m timber jetty with a 7 × 5 m T-head, bollards, a ladder and a life ring. Deck 1.4 m above the waterline. | 1404 / 349 |
| lighthouse.glb | 16 m red-and-white tower with a lantern, plus a keeper's hut. | 1048 / 358 |
| canoe_outrigger.glb | 6 m outrigger canoe. | 507 / 150 |
| net_rack.glb | Drying rack with a hanging net (`Net`, `K_FishNet`, alpha-tested). | 632 |
| drums_cluster.glb | Oil drums on a pallet. | 360 / 160 |

- The jetty runs from its origin (the shore end) along +Z out to sea, with piles reaching 3 m below the waterline.
- The lighthouse's `Lamp` empty sits at 17 m, inside the lantern: put a light or a rotating beam there.
- **Village layout.** Group 6–20 houses within 150 m of the shore, 12–25 m apart and facing roughly seaward, around a
  chapel and a shop. Put one jetty per village, canoes on the beach, and the net rack and drums near the jetty.
  Mix the colours freely.

## Boats: `boats/` (1.0 MB)

| file | length | LOD0 / LOD1 tris |
|---|---|---|
| fishing_boat.glb | 11 m | 1689 / 399 |
| sailing_yacht.glb | 12.5 m, 17 m mast | 1737 / 449 |
| ferry.glb | 28 m | 2261 / 415 |
| cargo_coaster.glb | 46 m | 1813 / 442 |

- The origin is on the waterline amidships, with the bow toward +Z. `extras.length_m` gives the length.
- Hulls below the waterline are antifouling red, so bob them ±0.1–0.3 m and pitch and roll them a few degrees.
- The yacht's sails are their own node, `Sails`, double-sided: hide it for a boat at anchor.
- Cruise speeds: 3–8 kt for the fishing boat and yacht, 10–14 kt for the ferry and coaster.

## Landmarks: `landmarks/` (4.0 MB)

| file | what | LOD0 / LOD1 tris |
|---|---|---|
| shipwreck.glb | A 34 m coastal freighter broken in two on a coral reef. The hull is a lofted steel shell with a flat bottom, a rounded bilge, flare at the bow and a raked stem; welded plate seams run in strakes with staggered butts, the frames show faintly through the plating. Grey topsides over a red antifouling bottom with a black boot-top; rust bloom along the seams, rust runs from the scuppers and fittings, white deck-house paint flaking to rust. At the waterline a tide stain, green algae and barnacles, weed below. The bow section sits high and listing with its starboard bow stove in, an open hold, the windlass and a fallen derrick; the stern settled deeper with the deckhouse, wheelhouse, funnel, bent davits and mast. The break is ragged with curled plating, showing the inner skin, frames and a bulkhead. Origin on the waterline; four reef humps 2–3 m below it. 2048² baked set (`env_wreck.py`). | 8258 / 874 |
| aircraft_wreck.glb | High-wing transport of an original design, bellied in. One wing gone, creepers over the hull, no markings. | 2100 / 443 |
| bunker.glb | Ruined hexagonal concrete pillbox: firing slits, a collapsed roof corner, a blast wall, moss. No insignia. | 1064 / 346 |
| waterfall.glb | 46 m wide face of stacked basalt flows with an 18 m fall into a pool: ledges, undercuts, column joints and fallen blocks, an alcove behind the water, moss on the ledges, boulders in the pool. The rock is baked from a 700k-triangle sculpt. | 4461 / 500 |
| stone_ruin.glb | Ruined stone chapel or fort: walls, a standing arch, column stumps, fallen blocks. | 1728 / 424 |

The waterfall comes in three nodes:
- `Rock`: the cliff.
- `Water`: a curved sheet with `K_Waterfall` (`BLEND`, double-sided). Its V coordinate runs down the fall, one tile
  per 8 m. Scroll the texture offset in V at about 1.5–2 tiles a second for falling water.
- `Pool`: a flat disc at y = 0 (`K_Pool`). Replace it with the game's water if the pool sits at sea level.

`extras.lip_height_m` is 18.2.

## Animals: `fauna/` (60 KB)

**seabird.glb**
- A gull-like seabird with a 1.4 m wingspan.
- It has one looping animation clip, `Flap`, 0.5 s long (2 Hz), which animates the nodes:
  - `WingL`, `WingR` (inner panels, pivoting at the shoulders);
  - `WingLTip`, `WingRTip` (outer panels);
  - `Body` (a small bob).
- For gliding, stop the clip and reset the four wing nodes' rotations to identity: that is the flat glide pose.
- Flocks: 3–12 birds circling at 20–60 m over cliffs and boats.

**sea_turtle.glb**
- A 1.2 m sea turtle.
- One looping clip, `Swim`, 2 s long, paddling `FlipperFL/FR/BL/BR`.
- Place them just under the surface over reefs.

The seabird has one baked 256² texture set (`seabird.Baked`): white head and body, a pale grey mantle and upper wings
with feather rows and a white trailing edge, black wing tips with white mirrors, a yellow bill with a red spot. The
turtle uses flat colours only.

## Ground textures: `textures/` (24.1 MB, 3.8 MB of it the 512 px sets)

Tileable sets, each `<name>_color.webp` (sRGB), `<name>_normal.webp` (tangent space, OpenGL +Y, as glTF expects) and
`<name>_orm.webp` (R occlusion, G roughness, B metallic = 0):

| name | tile size (metres per repeat) | colour px | normal/ORM px |
|---|---|---|---|
| beach_sand | 4 | 2048 | 1024 |
| wet_sand | 4 | 1024 | 1024 |
| tropical_grass | 3 | 2048 | 1024 |
| forest_floor | 4 | 1024 | 1024 |
| mossy_rock | 4 | 1024 | 1024 |
| granite_rock | 6 | 1024 | 1024 |
| volcanic_rock (rock and ash) | 4 | 1024 | 1024 |
| gravel | 2 | 1024 | 1024 |
| packed_dirt (laterite) | 4 | 1024 | 1024 |
| coral_rubble | 3 | 1024 | 1024 |
| asphalt | 4 | 1024 | 1024 |
| concrete_apron (saw-cut joints on the tile edges, so 5 m slabs) | 5 | 1024 | 1024 |
| meadow_grass (temperate grass with clover and seed heads) | 3 | 1024 | 1024 |
| needle_moss (boreal moss, needles and lichen) | 4 | 1024 | 1024 |
| dry_earth (cracked clay with dry tufts) | 4 | 1024 | 1024 |
| desert_sand (wind ripples) | 4 | 1024 | 1024 |
| snow (wind-packed, sastrugi) | 4 | 1024 | 1024 |

- Set the UV scale so one repeat covers the size above: `uv = worldXZ / tile`.
- Every texture tiles seamlessly. The brightness variation at one to two cycles per tile is flattened out of each set,
  and the granite and concrete sets carry no large single features, so no blotch marks the repeat; from 300 m the sets
  read as even fields (`docs/art/env/textures_aerial_300m.png`). Variation at larger scales has to come from the
  terrain:
- `ground_macro.webp` (1024², 77 KB, linear data, not colour) is a tileable variation map covering 256 m: three
  independent low-frequency fields, mean 0.5, in R, G and B. Sample it at `worldXZ / 256` and:
  - multiply the albedo by `0.8 + 0.4 * R` (brightness);
  - shift hue or blend toward a drier or wetter variant by `G` (for example grass toward forest floor);
  - modulate the splat thresholds or the detail-normal strength by `B`.
- Blend two scales: the near tile plus the same texture at about 7.3× the tile size, mixed by distance.
- Splat between sets by slope and height:
  - sand to wet sand at the waterline;
  - grass to forest floor under trees;
  - rock on slopes above 35°.
- The normals are fine detail; use strength 0.6–1.0 on terrain.

`docs/art/env/textures_cycles.png` and `docs/art/env/textures_swatches.png` show the first twelve; the last five are
the biomes' (step 5a-4).

**The biomes' detail textures.** The streamed ground uses eight of the sets (tropical grass, meadow, forest floor,
needle moss, dry earth, desert sand, granite rock, snow) as luminance detail over its vertex colours:
`biome_detail_a.webp` and `biome_detail_b.webp` (512², RGBA, lossless, linear data) hold one set's luminance over its
mean, × 0.5, in each channel (the first four in `a`, the rest in `b`), so the shader's weighted sum × 2 averages 1;
`biome_detail_a_512.webp` and `_b_512` are the 256² versions for Balanced. The dry earth and the moss are a little
softer than their sets, so their cracks and lichen don't read as a grid from a low pass. Made by
`art/scripts/env_ground_detail.py` (plain Python) from the sets in `art/textures/env/`.

**Half-size sets for phones.** Every set also comes at 512 px: `<name>_color_512.webp`, `<name>_normal_512.webp` and
`<name>_orm_512.webp` next to the originals (2.8 MB for all twelve; `art/scripts/env_ground_half.py`). Use them for the
Balanced tier's 512 splat arrays instead of resizing on the device. They tile like the originals (resampled
wrap-around) and look the same at the same screen size (`docs/art/env/textures_512_compare.jpg`):
- colour: Lanczos, then a light unsharp mask so the first mip keeps the grain; the mean colour is unchanged;
- normal: the original's normals averaged (a true mip), lifted 12 % and renormalised;
- ORM: occlusion averaged; roughness raised by the normal detail the averaging removed (Toksvig), so distant ground
  does not turn glossy.

## Sky: `sky/cumulus_sheet.webp` (0.1 MB)

- A 2048 × 1024 RGBA sprite sheet: 8 cumulus clouds in a 4 × 2 grid of 512 px cells.
- The clouds were rendered as volumes, lit from the upper left by a high sun. The colour is straight (not
  premultiplied).
- Each cloud sits on the bottom third of its cell with a flat base: use it on camera-facing quads 300–900 m wide at
  600–1500 m.
- Tint toward orange at dawn and dusk, and darken the base with height fog.

## Rebuilding

The sources are in `art/scripts/`:

| script | builds |
|---|---|
| `env_ground.py` | ground textures (plain Python with numpy and Pillow) |
| `env_foliage.py` | card and bark textures |
| `env_veg.py` | vegetation |
| `env_rocks.py` | rocks |
| `env_airfield.py`, `env_airfield_b.py` | airfield set |
| `env_village.py` | settlements |
| `env_village_b.py` | the generated world's houses: boreal log cabin, arid adobe |
| `env_boats.py` | boats |
| `env_landmarks.py` | landmarks |
| `env_fauna.py` | animals |
| `env_impostor.py` and `env_impostor_pack.py` | impostors |
| `env_ground_half.py` | the 512 px ground sets (plain Python; `python env_ground_half.py <set> ...` for some) |
| `env_ground_detail.py` | the biomes' packed detail textures (plain Python) |
| `env_biome.py` | the biomes' plants and sandstone rock (`build_all`, `ship_all`, by name) |
| `env_flora_src.py`, `env_flora_pack.py`, `env_flora_tex.py` | the flora set's atlases: card pictures rendered from 3D plants, packed (plain Python); the wood set |
| `env_flora.py` | the flora set and the Scots pine (`build_all`, `ship_all`) |
| `env_flora_quest.py`, `env_flora_render.py`, `env_flora_sheet.py` | the Quest 3 plant set (`art/export/quest/env/`), the review renders (`docs/art/flora/`) |
| `manifest_add.py` | adds or refreshes entries of `assets/manifest.json` (id, path, kind; bumps the version of a changed file) |
| `env_wreck.py` | the shipwreck |
| `env_cover.py` | measures a plant's LOD1 against its LOD0 (cover and size from six views) |
| `env_clouds.py` | cloud sheet |
| `env_previews.py` | preview renders |

`env_common.py`, `env_mats.py` and `env_asset.py` hold the shared mesh builder, the bake, the export and the
verification. `env_tables.py` prints the tables in this file from the GLBs.

Each Blender module runs inside Blender 5.3 with `art/scripts` on `sys.path`. For example, in a background run:

```
blender -b art/blender/environment.blend --python-expr "import sys; sys.path.insert(0, 'art/scripts'); import env_village as V; V.chapel()"
```

Each builder bakes, exports, reads the GLB back to verify it, and saves the .blend.

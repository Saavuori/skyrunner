# Sky Runner detail props and wildlife for the Quest 3 build

Small things to find on foot in the native Quest 3 build: ground litter, shore finds, airfield and camp clutter, two
wrecks, animals, and ground decals. All are made here by scripts (`art/scripts/env_props_*.py`, Blender 5.3 and
Python); none are downloaded, and the designs are original (no makes, logos or lettering). These files are not used
by the web game. The placement rules are suggestions for the VR build's scatter: nothing here changes world
generation.

- `props.json`: every model (family, what it is, triangles per LOD, size, materials, LOD distances, placement,
  animation notes, child nodes), the atlas cells and the decals' rectangles, and the models listed by family, by
  place and by biome family.
- `<id>/`: one folder per model:
  - `<id>_lod0.glb`, `<id>_lod1.glb` (the smallest things and the decals have LOD0 only): the root node is
    `<id>_LOD0` / `<id>_LOD1`. A few models have child nodes under it for parts that turn (`wing_L`, `wing_R`,
    `neck`, `head`, `tail`, `leaf` of the gate, `seal`); each child's origin is its pivot. Materials are named and
    carry no images.
  - `<id>.json`: the sidecar, in the plants' format (`../env/`): `lods` (file, node, triangles, vertices,
    materials, child nodes), `lod_distances`, `materials` (maps, alpha mode, cut-off, double-sided), `vertex_data`,
    `wind`, the bounds in the glTF frame, and three additions: `placement`, `animation` (a sentence on how to move
    it) and `pivots_gltf` (named points, including every child node's origin). `strip_name_board` also has
    `text_area_gltf`: where to put the strip's name.
- `textures/`: two atlases, three materials, so everything batches:

| material | maps | use |
| --- | --- | --- |
| `props.Opaque` | `props_color.png` (2048², RGBA), `props_normal.png` and `props_orm.png` (1024²) | everything solid: rows 0 to 5 of the 8 × 8 grid of swatches |
| `props.Cutout` | the same three maps; alpha test at 0.5, double-sided | cards: grass, leaves, seaweed, net, wire, spokes, insect wings (rows 6 and 7) |
| `props.Decal` | `props_decals_color.png` (2048², RGBA, straight alpha) | the ground decals: alpha blended, no depth write, drawn after the ground |

The swatches are plain materials (planks, paint, bark, rock, metal, canvas, fur, feathers and so on), many of them
near white, and each part's colour comes from its vertex colour: one blue drum and one rusty drum share a swatch.
Compress the atlases as ASTC in the VR build (6×6 for colour is enough; keep the decals' alpha).

## Budgets

| what | LOD0 | LOD1 |
| --- | --- | --- |
| tiny scatter (twigs, cones, pebbles, shells, leaves, mushrooms, tussocks, feathers) | 2 to 190 triangles, most under 120 | 4 to 73, or none |
| litter and shore finds seen close (rocks, nest, bones, driftwood, crab, buoy, post) | 80 to 350 | 37 to 120 |
| clutter and furniture seen from a metre or two | 60 to 620 | 12 to 210 |
| the large pieces (rowing boat, tractor, pickup, tent, shed) | 320 to 880 | 86 to 292 |
| animals | 205 to 500 (insects 14 to 22) | 89 to 206 |
| decals | 2 | |

`props.json` has the exact counts (`totals`: all LOD0s together are about 18,500 triangles). There are no
impostors: the things are small, so the last LOD is drawn to the cull distance in the sidecar and then dropped
(fade the density out rather than popping single props).

## Vertex data

| attribute | Unity | meaning |
| --- | --- | --- |
| `COLOR_0` | colors | tint: multiplies the base colour (alpha 1). It carries each part's colour and a baked contact shade near the ground |
| `TEXCOORD_0` | uv | atlas UV |
| `TEXCOORD_1` | uv2 | motion: x = weight 0 to 1, y = phase 0 to 1 per part |
| normals | normals | smooth where vertices are shared; cards lying on the ground and the decals point straight up |

The motion weight is the wind's sway for plants-like parts (tussocks, straw, the tent's canvas, a rope) and the
reach of a simple animation for animals (0 on the still body, up to 1 at wing tips, ears, a tail's end, a seal's
nose): the sidecar's `wind.mode` and `animation` say which. Parts meant to be seen from both sides on the opaque
material (wings, ears, a tent's canvas, mudguards) are built with two faces, so the material stays single-sided.

## Frame

glTF: +Y up, metres, the origin on the ground under the prop; the animals and vehicles face glTF +Z (Blender -Y).
Flying animals and insects have the origin at the body, a swimming duck at the waterline. Unity (glTFast) mirrors X.
A wall-leaning or wall-hung prop says in its `placement.note` which way it leans.

## Placement (suggestions)

`placement` in each sidecar: `places` (forest_floor, meadow, beach, shore_rocks, airfield_apron, settlement, runway,
water, air), `biomes` (families), `per_100m2` (0: place by hand or by rule, such as a fence run), `min_spacing_m`,
`cluster` (count and radius), `near` (what it belongs beside), `align` (`yaw`: any heading; `slope`: lies on the
ground's slope; `upright`), `contact_shade` (whether it wants a blob shadow), and a `note`.

## Making them again

```
python art/scripts/env_props_tex.py                                  # the atlases (Python with numpy and Pillow)
blender --background --python art/scripts/env_props_build.py -- all   # the models, sidecars, props.json, art/blender/props.blend
blender --background --python art/scripts/env_props_build.py -- count # triangles per LOD, without exporting
blender --background art/blender/environment.blend --python art/scripts/env_props_render.py -- tiles
python art/scripts/env_props_sheet.py                                # docs/art/props/props_<family>.jpg
blender --background art/blender/environment.blend --python art/scripts/env_props_render.py -- scenes
```

The models are in `env_props_models.py` (litter, shore), `env_props_models_b.py` (airfield, camp, wrecks),
`env_props_models_c.py` (wildlife) and `env_props_decalmodels.py`; `env_props_lib.py` is the mesh builder and
`env_props_atlas.py` the atlas layout. The review tiles draw the back of an opaque face in magenta, so a face turned
the wrong way shows at once.

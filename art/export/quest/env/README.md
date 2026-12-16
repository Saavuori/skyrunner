# Sky Runner plants for the Quest 3 build

Trees, bushes, ground cover, deadwood and stones for the native Quest 3 build (`docs/QUEST3_PLAN.md`), sized for the
headset. All are made here in Blender from scripts; none are downloaded. These files are not used by the web game,
which loads its own copies from `assets/env/`.

- `flora.json`: every plant (kind, what it is, biome families, habitat, height, triangles per LOD, materials), the
  biome models of `src/data/biomes.js` (`KINDS`) and the Quest plant that stands for each, and per biome family the
  flora set's plants by layer (ground cover, forest floor, shore, small things) for the VR build's scatter.
- `<name>/`: one folder per plant:
  - `<name>_lod0.glb`, `<name>_lod1.glb`: one mesh node each (`<name>_LOD0`, `<name>_LOD1`). Materials are named
    and carry no images: the atlases they use are in `textures/`, and the sidecar names each material's maps.
  - `<name>_impostor.png` (albedo; front view on the left half, side view on the right), `_impostor_normal.png` (the
    same views' normals: X right, Y up, Z toward the viewer, rgb = n × 0.5 + 0.5), `_impostor_top.png` (from above:
    albedo left half, normal right half). The sidecar's `impostor` gives the quad sizes and origins.
  - `<name>.json`: the sidecar: triangles, vertices and materials per LOD, LOD1's share of LOD0, each material's
    maps, alpha mode and cut-off, the bounds (glTF frame), bounding radius and centre, height, footprint, the
    wind channel, suggested LOD distances, the biomes.
- `textures/`: the shared atlases (PNG, colour 1024², normal 1024², ORM 512² or 1024²): `flora_flowers`,
  `flora_grass`, `flora_shrub` (the flora set's cards), `flora_wood` (bark, end grain, lichen stone), `bark_biome`,
  `leaf_biome` (the biome trees), and the islands' sets (`leaf_clusters`, `palm_frond`, `palm_bark`, `tree_bark`).

## Budgets

| kind | LOD0 | LOD1 |
| --- | --- | --- |
| trees, palms, cacti | 1.5k to 4k triangles | about 40% of LOD0 |
| bushes, deadwood, stones | under 1.5k | about 40% |
| ground cover | under 300 | about 40% |

The flora set's LODs are built at these sizes. The older trees and bushes (`env_veg.py`, `env_biome.py`) are the
web model where it fits; over budget, their foliage cards are thinned (a share kept, each grown about its centre so
the crown keeps its cover; bark kept), and their LOD1 is thinned the same way from LOD0. The palms keep the web LOD1 (one card per frond, 184 to 224 triangles): thinning a crown of a dozen fronds leaves it bare.

## Vertex data

| attribute | Unity | meaning |
| --- | --- | --- |
| `COLOR_0` | colors | tint: multiplies the base colour (alpha 1) |
| `TEXCOORD_0` | uv | atlas UV |
| `TEXCOORD_1` | uv2 | wind: x = sway weight, 0 where rooted (the ground, the trunk's foot) to 1 at the tips; y = a phase 0 to 1, one value per card or branch |

Ground cover: weight = (height / plant height)^1.5. Trees and bushes: 0.35 (height / H)² + 0.65 (distance from the
trunk axis / crown radius)^1.5, clamped to 1. Deadwood and stones: 0.

Normals: the cards' normals are authored, not geometric (ground cover leans up so a clump shades as one tuft; crowns
point out of the crown). Alpha-cut materials are double-sided: keep the front face's normal on the back face, do not
flip it.

## Rebuild

In Blender 5.3 with `art/blender/environment.blend` (scripts in `art/scripts/`):

```
python art/scripts/env_flora_tex.py          # flora_wood (plain Python)
# Blender: import env_flora_src as S; S.render_all()          (the atlases' cells, from full 3D plants)
python art/scripts/env_flora_pack.py         # pack the cells into flora_flowers / flora_grass / flora_shrub
# Blender: import env_flora as F; F.build_all(); F.ship_all()  (the web GLBs)
# Blender: import env_flora_quest as Q; Q.export_all()          (this folder)
# Blender: import env_flora_render as FR; FR.contact_sheet(); FR.meadow(); FR.forest_edge(); FR.dry_grass()
python art/scripts/env_flora_sheet.py <tiles> # docs/art/flora/flora_contact_sheet.jpg
```

The frame is glTF's: +Y up, metres, the origin at the plant's foot on the ground; glTFast mirrors X into Unity.

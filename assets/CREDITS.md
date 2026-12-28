# Credits: what in assets/ was not made here

Everything in `assets/` is made for this game (Blender, scripts), with one exception, decided on 2026-12-22: the
**surfaces** in `assets/env/surfaces/` (rock, soil, sand, bark, asphalt, concrete, leaves, grass and forest floor) are made
from scans published by [Poly Haven](https://polyhaven.com). No other site, and nothing but surfaces: no models, no
skies. Aircraft, animals, props and islands are our own.

- **Licence:** CC0 (public domain), <https://polyhaven.com/license>, read on 2026-12-22: any use, commercial included,
  changing and passing on allowed, no credit required. We credit them anyway: thank you.
- **Fetched:** 2026-12-22, through Poly Haven's public API (`art/scripts/surfaces/fetch.py`), at 2048². The originals are not
  in this repository.
- **What they became:** each scan was de-lit, brought to a natural brightness and our palette, and packed
  (`art/scripts/surfaces/process.py`): `<surface>_a.webp`, `_a_512`, `_n`, `_h` and `_m` here, and PNGs for the Quest build in
  `art/export/quest/surfaces/`.

<!-- table -->
| Surface | Scan | One picture covers |
| --- | --- | --- |
| `sand_dry` | [dense_sand](https://polyhaven.com/a/dense_sand) | 1.8 m |
| `sand_wet` | [damp_beach_sand](https://polyhaven.com/a/damp_beach_sand) | 2.0 m |
| `sand_coarse` | [coast_sand_03](https://polyhaven.com/a/coast_sand_03) | 3.0 m |
| `sand_black` | [coast_sand_04](https://polyhaven.com/a/coast_sand_04) | 3.9 m |
| `coral_rubble` | [coral_mud_01](https://polyhaven.com/a/coral_mud_01) | 2.0 m |
| `jungle_floor` | [forest_leaves_03](https://polyhaven.com/a/forest_leaves_03) | 2.3 m |
| `leaf_litter` | [leaves_forest_ground](https://polyhaven.com/a/leaves_forest_ground) | 1.3 m |
| `forest_soil` | [forest_ground_04](https://polyhaven.com/a/forest_ground_04) | 3.2 m |
| `moss_rock` | [mossy_rock](https://polyhaven.com/a/mossy_rock) | 3.0 m |
| `cliff_rock` | [rock_face_03](https://polyhaven.com/a/rock_face_03) | 2.7 m |
| `basalt` | [dark_rock_02](https://polyhaven.com/a/dark_rock_02) | 2.0 m |
| `granite` | [rock_boulder_dry](https://polyhaven.com/a/rock_boulder_dry) | 1.8 m |
| `scree` | [gray_rocks](https://polyhaven.com/a/gray_rocks) | 1.8 m |
| `pebbles` | [ganges_river_pebbles](https://polyhaven.com/a/ganges_river_pebbles) | 2.2 m |
| `grass_green` | [leafy_grass](https://polyhaven.com/a/leafy_grass) | 2.0 m |
| `grass_dry` | [withered_grass](https://polyhaven.com/a/withered_grass) | 2.0 m |
| `meadow` | [grass_ground](https://polyhaven.com/a/grass_ground) | 2.5 m |
| `soil_brown` | [brown_mud_dry](https://polyhaven.com/a/brown_mud_dry) | 1.3 m |
| `soil_red` | [red_laterite_soil_stones](https://polyhaven.com/a/red_laterite_soil_stones) | 2.0 m |
| `bark_palm` | [palm_bark](https://polyhaven.com/a/palm_bark) | 1.9 m |
| `bark_smooth` | [japanese_camphor_bark](https://polyhaven.com/a/japanese_camphor_bark) | 1.8 m |
| `bark_rough` | [bark_willow](https://polyhaven.com/a/bark_willow) | 1.0 m |
| `bark_pine` | [pine_bark](https://polyhaven.com/a/pine_bark) | 2.0 m |
| `asphalt` | [asphalt_04](https://polyhaven.com/a/asphalt_04) | 4.0 m |
| `concrete` | [concrete_floor_worn_001](https://polyhaven.com/a/concrete_floor_worn_001) | 3.0 m |
| `crag` | [marble_cliff_06](https://polyhaven.com/a/marble_cliff_06) | 8.1 m |
| `bluff` | [marble_cliff_05](https://polyhaven.com/a/marble_cliff_05) | 20 m |
| `ledge` | [marble_cliff_03](https://polyhaven.com/a/marble_cliff_03) | 5.7 m |
| `hillside` | [aerial_rocks_02](https://polyhaven.com/a/aerial_rocks_02) | 50 m |
| `stony_turf` | [aerial_grass_rock](https://polyhaven.com/a/aerial_grass_rock) | 15 m |
| `worn_soil` | [dirt_aerial_02](https://polyhaven.com/a/dirt_aerial_02) | 20 m |
| `tarmac` | [aerial_asphalt_01](https://polyhaven.com/a/aerial_asphalt_01) | 30 m |
<!-- /table -->

The fallen granite boulders (`env/rocks/boulder_granite_a` and `_b`) are our own shapes, their pictures baked from the
`cliff_rock` scan above (`art/scripts/rocks_rescan.py`). The sea rocks the shore iguanas lie on carry the same scan, darkened (`art/scripts/creature_perch.py`).

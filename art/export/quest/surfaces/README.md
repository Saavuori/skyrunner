# Scanned surfaces, the land's shade and the grade, for the Quest build

Made by `art/scripts/surfaces/` (see `docs/ARCHITECTURE.md`, "Scanned surfaces"), from Poly Haven's scans (CC0,
`assets/CREDITS.md`). The twelve surfaces Home Key uses are here; the other thirteen of the library come out of the same
script (`fetch.py`, then `process.py <cache> --quest=all`).

- `<surface>_a.png` (1024²): colour (sRGB) in RGB, height (0 to 1, linear) in A.
- `<surface>_n.png` (1024², linear): normal x, normal y (+Y towards the picture's top), roughness, occlusion.
- `surfaces.json`: for each, `m` (metres one picture covers), `avg` (average colour, linear light), `rough`, `ao`
  (averages), `height` (m from its lowest to its highest points), `heightMean` (0 to 1).
- `grade_lut_32.png`: the camera's grade as a 1024 × 32 strip (sRGB in, sRGB out), the lookup table URP's colour grading takes.

Import: colour ASTC 6×6 sRGB, the `_n` maps ASTC 6×6 linear, mipmaps on, trilinear. In two `Texture2DArray`s, twelve
surfaces are 12 × 2 × 0.6 MB = about 14 MB of memory.

## What to port, and what it should cost

Costs are counted from the shader (texture reads and arithmetic per pixel), not measured on a headset.

| Piece | Data | Per pixel |
| --- | --- | --- |
| **The land's shade** (do this first: hills' shadows and dark valleys, with no shadow map) | 9 bytes a vertex: `horizons()` and `canopy()` in `src/world/landshade.js` | no texture read; about 6 ALU. The rest is two `dot`s a vertex |
| **The surfaces**, 2 a pixel, colour + height only | `_a` array | 2 reads; +1 for the no-repeat offset; about 25 ALU |
| the same with normal and roughness | `_n` array too | 4 to 5 reads; about 45 ALU |
| cliffs from the sides (steep ground only) | | the dominant side only: no more reads; about 8 ALU |
| **Wetness** | the height above the sea, a rain uniform | about 8 ALU |
| **The grade** | the strip | in URP's own post pass; on Quest bake it into the materials' output instead (2 reads), as a separate full-screen pass breaks tiled rendering |

### The land's shade

Port `horizons`, `sunWeights` and `canopy` to C# as they are (integers in, bytes out; no trigonometry but the sun's own
`atan2` (the project's `datan2`), once a frame) and run them per terrain tile with a margin of neighbouring heights as wide as the longest shadow
wanted. Each vertex carries `hzA`, `hzB` (UNorm8×4) and `canopy` (UNorm8). They are drawing data only: never let them into
heights, placement or the determinism fixtures.

```hlsl
// globals, once a frame: _SunA, _SunB = sunWeights(sunDir.xz); _SunSin = sunDir.y
// vertex
o.hz   = dot(v.hzA, _SunA) + dot(v.hzB, _SunB);
o.open = 1 - (dot(v.hzA, v.hzA) + dot(v.hzB, v.hzB)) * 0.125;
// fragment
half sun = smoothstep(i.hz - 0.025, i.hz + 0.025, _SunSin + 0.004) * (1 - i.canopy * 0.6);
half sky = i.open * (1 - i.canopy * 0.45);
half3 lit = albedo * (_SunColor * saturate(dot(n, _SunDir)) * sun + Ambient(n) * sky);
```

### Blending two surfaces

Pick the two heaviest weights at the vertices (or in the tile's splat map) and blend by height, so sand fills the gaps
between stones:

```hlsl
half4 a = SAMPLE(_Colour, uv / _M[ia], ia), b = SAMPLE(_Colour, uv / _M[ib], ib);
half ha = wa * 1.4 + a.a, hb = wb * 1.4 + b.a, top = max(ha, hb) - 0.25;
half ka = max(ha - top, 0), kb = max(hb - top, 0);
half3 albedo = (a.rgb * ka + b.rgb * kb) / (ka + kb);
albedo = lerp(albedo, _Avg, smoothstep(300, 500, dist));   // beyond that a surface is its average
```

# Sky Runner creatures: the prehistoric animals, for the Quest 3 build

Nine animated animals for the epic islands (the Blank, `docs/EPIC_ISLANDS.md`): a giant sauropod and its young, a
horned grazer, an armoured one, a duck-billed herd animal, a large hunter, a feathered pack hunter, a giant pterosaur
and a long-necked marine reptile. Everything is made here by scripts (`art/scripts/creature_*.py`, Python and Blender
5.3); nothing is downloaded. The bodies follow published skeletons, skin impressions and trackways; the mixes, the
colours, the patterns and the names are our own.

The sea's own animals are made the same way (`creature_cetacean.py` and a `creature_def_` file each): a bottlenose dolphin,
a humpback whale and a blue whale, as in nature. Their origin is the body's middle, on its axis; the tail beats up and down.
Dolphin: `swim`, `fast`, `ride`, `glide`, `look`, `surface`, `leap`, `leap_low`, `leap_turn`; humpback: `swim`, `glide`, `blow`,
`roll`, `dive`, `breach`; blue whale: `swim`, `glide`, `blow`, `dive`.

```
creatures.json              every animal's numbers: size, mass, speeds, herds, senses, sounds, clips, LODs, triangles
textures/                   the atlases: <atlas>_color.png, <atlas>_normal.png (2048), <atlas>_orm.png (1024)
<id>/<id>.glb               the skinned model: skeleton, LOD0, LOD1, LOD2, every clip
<id>/<id>_herd.glb          LOD1, LOD2 and LOD3 without a skeleton, to be drawn instanced and moved by the bone texture
<id>/<id>_bones.bin         the bone texture: every clip baked, one row a frame
<id>/<id>.json              the same record as in creatures.json
```

| material | atlas | animals |
| --- | --- | --- |
| `creatures.Giants` | `giants` | `sauropod`, `sauropod_young`, `horned`, `duckbill` |
| `creatures.Grazers` | `grazers` | `armoured` |
| `creatures.Hunters` | `hunters` | `hunter`, `runner` |
| `creatures.Skysea` | `skysea` | `skysail`, `marine` |
| `creatures.Dolphins` | `dolphins` | `dolphin` |
| `creatures.Whales` | `whales` | `humpback`, `bluewhale` |

The GLBs name their material and carry no images: make one material per atlas. All are opaque and single-sided (thin
things such as wings and feathers are built with two faces). ORM: red occlusion, green roughness, blue metal (always
0). Normal maps are the OpenGL kind (green up), as glTF wants. For the VR build ASTC 6×6 is enough for all three; keep
the mip levels.

## Which form to draw

| distance | draw |
| --- | --- |
| to `lods[0].to_m` | the skinned model, LOD0. Only the few nearest: at most three or four at a time |
| to `lods[1].to_m`, `lods[2].to_m` | the herd model's LOD1, then LOD2, instanced |
| to `lods[3].to_m` | the herd model's LOD3 (74 to 230 triangles), instanced, a clip row picked once every few frames |

There is no impostor: LOD3 costs less than a card with alpha and still walks. The skinned and the herd forms share the
vertices, the texture coordinates and the clips' timing, so an animal can change from one to the other in mid-stride:
start the skinned clip at the instance's own time. Cross-fade or swap when the animal is not in the middle of the view.

## The bone texture (the vertex-animation format)

A classic vertex-animation texture stores every vertex in every frame. These store every **bone** in every frame instead:
the same per-instance, no-CPU animation, but one small texture (0.2 to 0.8 MB) that serves all the LODs, exact to a
millimetre, and two clips can be blended.

- `<id>_bones.bin` is raw little-endian float32 RGBA, row 0 first: `bone_texture.width` × `bone_texture.height`
  texels. Load it into an `RGBAFloat` texture: no mip levels, point sampling, clamped, linear (not sRGB).
- Row *y* is one frame. A clip's rows start at `texture_row` and there are `texture_rows` of them, at `fps`. A looping
  clip's last row repeats its first, so blending between two rows never has to wrap.
- Bone *b* has two texels: at x = 2*b* the turn from the rest pose, a unit quaternion (x, y, z, w); at x = 2*b* + 1 the
  move (x, y, z) and the scale (w). A point of the resting model goes to `scale * rotate(q, p) + move`. Bones are
  numbered as in `bone_names`.
- The herd models carry their two strongest bones in the texture-coordinate channels, because importers drop joints
  without a skeleton: **TEXCOORD_1 = (bone A, bone B)**, **TEXCOORD_2 = (weight A, weight B)**, floats. Note that
  Unity's glTF importers turn every V coordinate over: there, `boneB = 1 - uv1.y` and `weightB = 1 - uv2.y`. (The
  weights add up to 1, so `weightB = 1 - weightA` is safest everywhere.)
- The data is in the glTF frame. glTFast mirrors X for Unity: a move is `(-x, y, z)` there and a quaternion
  `(x, -y, -z, w)`. Convert once when loading the file.

```hlsl
// per instance: _Clip = (first row, rows - 1, frames per second, start time)
float3 Turn(float4 q, float3 v) { return v + 2 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void Bone(int b, float row, float3 p, float3 n, out float3 P, out float3 N) {
    int y = (int)row; float f = row - y;                          // the last row of a loop repeats the first
    float4 q0 = _Bones.Load(int3(2 * b, y, 0)),     q1 = _Bones.Load(int3(2 * b, y + 1, 0));
    float4 m  = lerp(_Bones.Load(int3(2 * b + 1, y, 0)), _Bones.Load(int3(2 * b + 1, y + 1, 0)), f);
    float4 q  = normalize(lerp(q0, q1, f));                       // neighbours are stored on the same side: no flip needed
    P = m.w * Turn(q, p) + m.xyz;  N = Turn(q, n);
}
float t   = (_Time.y - _Clip.w) * _Clip.z;
float row = _Clip.x + fmod(t, _Clip.y);                           // a one-shot: min(t, _Clip.y - 0.001)
float3 Pa, Na, Pb, Nb; Bone(boneA, row, v.pos, v.nrm, Pa, Na); Bone(boneB, row, v.pos, v.nrm, Pb, Nb);
v.pos = lerp(Pb, Pa, weightA);  v.nrm = normalize(lerp(Nb, Na, weightA));
```

That is eight texel loads a vertex (four for LOD3, which can use bone A alone). Give the instances' bounds the size of
`bounds_gltf` plus a neck's length, because the shader moves the vertices.

`python art/scripts/creature_check.py` reads the exported files back and compares the two forms.

## Clips

All clips play in place. `loop: false` ones start and end in the pose their note names. Move the animal at the clip's
`speed_mps` and the feet stand still on the ground: they are placed by inverse kinematics at exactly that speed
(`foot_slide_mps` is measured on the finished model). To go a little faster or slower, scale the play rate by the same
factor, 0.85 to 1.15, and an instance's scale and speed together. Every joint that any clip moves has a track in every clip. `fade_s` is a good cross-fade into the clip.

The walkers have `idle`, `graze`, `walk`, `run`, `look` (up at an aircraft) and `call`; the pterosaur `glide`, `flap`,
`climb`, `soar`, `look`, `call`, `stoop`; the marine reptile `swim`, `run` (fast swimming), `idle` (at the surface),
`surface`, `dive`, `look`, `call`. `graze` is also drinking; the hunter's is feeding. Offset every animal's start time,
and vary size by ±8% and tone by ±10% (multiply the base colour), and a herd does not look copied.

Feet follow flat ground. On a slope, tilt the whole animal to the ground (the two-legged ones only half); for the nearest skinned
ones a two-bone foot correction on `foot_L`, `foot_R` (and `hand_*`) can take up the rest.

## Frame

glTF: +Y up, metres, facing +Z, the origin on the ground between the feet; for `skysail` the origin is the body, for
`marine` it is the water's surface. `points_gltf` has the eyes, the mouth, the chest and the tail's tip in the rest pose. The rest pose
has the jaw a little open; every clip closes it, so never draw the rest pose. Every joint's rest rotation is the identity.

## Making them again

The order, from the repository's root, in Git Bash (`CREATURE_PY`: a Python with numpy, scipy, OpenCV and Pillow):

```
sh art/scripts/creature_make.sh sauropod            # sculpt, LODs, charts, texture layout, weights, skin: 5 to 20 minutes each
python art/scripts/creature_def_sauropod_young.py   # the young, from the adult's finished model
python art/scripts/creature_atlas.py giants sauropod horned duckbill      # likewise grazers, hunters, skysea
python art/scripts/creature_glb.py sauropod sauropod_young ...            # GLBs, bone textures, sidecars
python art/scripts/creature_index.py --manifest     # creatures.json, and the web files in assets/manifest.json
python art/scripts/creature_check.py                # reads it all back
blender -b --python art/scripts/creature_blend.py   # art/blender/creatures.blend
blender -b --python art/scripts/creature_render.py -- side sauropod out.jpg     # also head, clip, lods
blender -b --python art/scripts/creature_scenes.py -- lake out.png              # also eye, sky
```

`creature_core.py` is the sculpting (signed distance fields), `creature_rig.py` the skeleton and the gaits,
`creature_common.py` what the animals share, and each `creature_def_<id>.py` is one animal: its skeleton, contours,
clips, colours and numbers.

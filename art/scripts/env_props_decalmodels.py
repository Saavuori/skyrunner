# Sky Runner props: the ground decals as models: one flat quad each, on the decal atlas (material props.Decal, alpha
# blended, no depth write). The quad lies 4 mm above the origin with its normals straight up; its length runs along X.
# A game that has decal projectors can use the rectangle in props.json (decals) instead of the quad.
import env_props_atlas as A
from env_props_models import asset, ALL


def _make(name):
    (rect, (length, width), what, places) = A.DECALS[name]
    repeats = 'repeats' in what

    @asset('decal_' + name, 'decal', f'{what}, {length:g} x {width:g} m', places, ALL, per100=0.0, spacing=max(length, width), shade=False, lods=1, lod0_to=None,
           cull=max(40, int(length * 12)), align='slope',
           note=('lay copies end to end along X; ' if repeats else '') + 'a quad with up normals: lay it on flat ground, or project it')
    def fn(b, name=name, length=length, width=width):
        b.ao = None
        b.flatcard((0, 0, 0), length, width, 'decal:' + name, z=0.004)
    return fn


for _n in A.DECALS:
    _make(_n)

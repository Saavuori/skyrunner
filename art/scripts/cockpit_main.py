# Sky Runner VR cockpits: the pipeline, one aircraft at a time. Run in Blender 5.3 (background is fine):
#   blender -b --python-expr "import sys; sys.path.insert(0, r'<repo>/art/scripts'); import cockpit_main as P; P.run('runner')"
# Stages: build (geometry, procedural materials), tex (bake the slot atlases at 4K, export 2K; the UV2 lightmap),
# export (GLB, FBX, sidecar JSON, README numbers), render (Cycles review shots). The .blend is saved after each stage.
# The graphics atlas is made first, outside Blender: python art/scripts/cockpit_dials.py
import importlib, time, json
import cockpit_common as C

MODS = {'runner': 'cockpit_runner', 'bush': 'cockpit_bush', 'twin': 'cockpit_twin'}


def build(ac):
    import cockpit_build as B
    t = time.time()
    C.open_blend()
    B.load_exterior(ac)
    mod = importlib.import_module(MODS[ac])
    ctx = mod.build()
    C.purge()
    C.save()
    return dict(ac=ac, seconds=round(time.time() - t, 1), objects=len(ctx.c.all_objects), moving=len(ctx.moving))


def tex(ac, res=4096):
    import cockpit_tex as T
    C.open_blend()
    out = T.texture(ac, res)
    C.save()
    return out


def export(ac):
    import cockpit_export as E
    C.open_blend()
    out = E.export(ac)
    C.save()
    return out


def render(ac, **kw):
    import cockpit_render as R
    C.open_blend()
    out = R.review(ac, **kw)
    C.save()
    return out


def run(ac, stages=('build', 'tex', 'export', 'render')):
    log = {}
    for s in stages:
        log[s] = globals()[s](ac)
        print('STAGE', s, json.dumps(log[s], default=str)[:2000])
    return log

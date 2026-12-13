# Sky Runner aircraft: the full pipeline, one aircraft at a time (run the stages from Blender, see README in assets/aircraft).
#   import sr_pipeline as P; P.stage_build('runner'); P.stage_tex('runner', ('ext',)); P.stage_tex('runner', ('parts', 'int', 'up', 'float'))
#   P.stage_export('runner')
import bpy, os, sys, importlib, time
import sr_main

CTX = {}


def stage_build(ac):
    t = time.time()
    CTX[ac] = sr_main.build(ac)
    return dict(build=round(time.time() - t, 1))


def stage_tex(ac, sets):
    import sr_tex as T
    log = []
    T.texture(ac, CTX[ac], only=sets, log=log)
    return log


def stage_export(ac):
    import sr_export as E
    out = E.export_all(ac)
    v0 = E.verify(out['lod0']); v1 = E.verify(out['lod1'])
    return dict(lod0=dict(size=v0['size'], vis=v0['vis_tris'], hid=v0['hidden_tris'], bbox=v0['bbox']),
                lod1=dict(size=v1['size'], vis=v1['vis_tris'], hid=v1['hidden_tris'], bbox=v1['bbox']), renamed=out['renamed'])


def save():
    bpy.ops.wm.save_mainfile(compress=True)
    return os.path.getsize(bpy.data.filepath)

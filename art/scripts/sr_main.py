# Sky Runner aircraft: build entry point. Run inside Blender:
#   import sys; sys.path.insert(0, r"<repo>/art/scripts"); import sr_main; sr_main.reload(); sr_main.build_all()
import importlib
import sys

MODS = ['sr_common', 'sr_fus', 'sr_build', 'sr_wing', 'sr_gear', 'sr_details', 'sr_cockpit', 'sr_upgrades', 'sr_floats',
        'sr_tex', 'sr_export', 'sr_render', 'sr_lod']


def reload():
    for m in MODS:
        if m in sys.modules:
            importlib.reload(sys.modules[m])


def build(ac, stages=None):
    import sr_build, sr_wing
    stages = stages or ['fuselage', 'wing', 'tail', 'struts', 'gear', 'prop', 'details', 'lights', 'cockpit', 'upgrades', 'floats']
    ctx = sr_build.new_aircraft(ac)
    if 'fuselage' in stages:
        sr_build.build_fuselage(ctx)
    if 'wing' in stages:
        sr_wing.build_wing(ctx)
    if 'tail' in stages:
        sr_wing.build_tail(ctx)
    if 'struts' in stages:
        sr_wing.build_struts(ctx)
    if 'gear' in stages or 'prop' in stages:
        import sr_gear
        if 'gear' in stages:
            sr_gear.build_gear(ctx)
        if 'prop' in stages:
            sr_gear.build_props(ctx)
    if 'details' in stages:
        import sr_details
        sr_details.build_details(ctx)
    if 'lights' in stages:
        import sr_details
        sr_details.build_lights(ctx)
    if 'cockpit' in stages:
        import sr_cockpit
        sr_cockpit.build_cockpit(ctx)
    if 'upgrades' in stages:
        import sr_upgrades
        sr_upgrades.build_upgrades(ctx)
    if 'floats' in stages:
        import sr_floats
        sr_floats.build_floats(ctx)
    return ctx

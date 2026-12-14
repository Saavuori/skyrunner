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
    ctx.shells_fixed = fix_shells(ctx.root if hasattr(ctx, 'root') else None, ac)
    return ctx


def fix_shells(root, ac):
    """turn every closed exterior shell that faces inward the right way out. The game draws front faces only, so an
    inside-out part shows its far side from within (a mirrored wing registration, hollow tyres and spinners).
    Open shells, the cockpit, the glass and the panel face are left alone."""
    import bpy, bmesh
    from mathutils import Vector
    root = root or bpy.data.objects[ac]
    out = []

    def walk(o):
        yield o
        for c in o.children:
            yield from walk(c)
    for o in walk(root):
        # skip the cabin lining, the glass, the panel face and the ducts built to face inward (inlets, exhaust bores)
        if o.type != 'MESH' or any(k in o.name for k in ('Cockpit', 'Glass', 'PanelFace', 'inlet', 'bore', 'filter_in')):
            continue
        bm = bmesh.new(); bm.from_mesh(o.data)
        bm.faces.ensure_lookup_table()
        seen = set(); flipped = 0
        for f0 in bm.faces:
            if f0.index in seen:
                continue
            isl = []; stack = [f0]; seen.add(f0.index)
            while stack:
                f = stack.pop(); isl.append(f)
                for e in f.edges:
                    for g in e.link_faces:
                        if g.index not in seen:
                            seen.add(g.index); stack.append(g)
            fs = set(isl)
            closed = all(sum(1 for g in e.link_faces if g in fs) == 2 for f in isl for e in f.edges)
            if len(isl) < 4:
                continue
            if not closed:
                # an open shell (a spinner open at its backplate, a fairing): flip it only when nearly all of its area
                # faces its own centre. Cabin parts are lined on purpose and are left alone.
                if any(k in o.name.lower() for k in ('cockpit', 'cabin', 'interior', 'lining', 'panel')):
                    continue
                A = sum(f.calc_area() for f in isl)
                c = sum((f.calc_center_median() * f.calc_area() for f in isl), Vector()) / max(A, 1e-12)
                outw = sum(f.calc_area() for f in isl if f.normal.dot(f.calc_center_median() - c) > 0) / max(A, 1e-12)
                if outw < 0.2:
                    bmesh.ops.reverse_faces(bm, faces=isl)
                    flipped += 1
                continue
            c = sum((v.co for f in isl for v in f.verts), Vector()) / sum(len(f.verts) for f in isl)
            vol = 0.0
            for f in isl:
                vs = [v.co - c for v in f.verts]
                for i in range(1, len(vs) - 1):
                    vol += vs[0].dot(vs[i].cross(vs[i + 1])) / 6
            if vol < 0:
                bmesh.ops.reverse_faces(bm, faces=isl)
                flipped += 1
        if flipped:
            bm.to_mesh(o.data); o.data.update()
            out.append((o.name, flipped))
        bm.free()
    return out

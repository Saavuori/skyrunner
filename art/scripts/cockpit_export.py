# Sky Runner VR cockpits: export. Saves the .blend, then (destructively, and reverted afterwards) joins the static
# interior into one mesh per material slot, keeps every moving part a node of its own, and writes
#   art/export/quest/cockpits/<ac>/cockpit_<ac>.glb   (glTF binary, Draco off, JPEG-embedded textures)
#   art/export/quest/cockpits/<ac>/cockpit_<ac>.fbx   (for Unity: Y up, metres, scale 1; textures beside it)
#   art/export/quest/cockpits/<ac>/cockpit_<ac>.json  (instruments and controls: pivots, axes, angle mappings)
# and returns the numbers for the README. The GLB is read back to check that every pivot landed where the sidecar
# says.
import bpy, os, json, math, struct
import numpy as np
from mathutils import Matrix, Vector
import cockpit_common as C
import cockpit_spec as S
import cockpit_render as R

G2B = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)

CONVENTIONS = {
    'frame': 'glTF axes: +X right, +Y up, +Z aft (towards the pilot); metres; positions are in the Cockpit root frame, '
             'whose origin is the game\'s aircraft origin (src/plane/model.js)',
    'rotate': 'angle_deg = rest_deg + deg_per_unit * clamp(value, min, max); node.localRotation = '
              'bindLocalRotation * AngleAxis(angle_deg, axis); axis is in the node\'s own local frame. With a "table", '
              'angle_deg is read (linearly between entries) from [value, angle_deg] pairs instead.',
    'translate': 'node.localPosition = bindLocalPosition + axis * (rest_m + m_per_unit * clamp(value, min, max)), axis in '
                 'the parent\'s frame as rotated by the node\'s bind rotation',
    'bind_pose': 'the files hold every part in its modelled pose (needles pointing at 12 o\'clock, levers at rest, yokes '
                 'centred); apply the channels on top of that pose every frame',
    'dials': 'needle and card axes are the instrument\'s local +Z, which points out of the dial towards the pilot. '
             'clockwise_* fields give the same mapping as the pilot sees it (clockwise positive)',
    'unity': 'Unity imports glTF (glTFast) and FBX with X mirrored: a rotation about local X keeps its sign, rotations '
             'about local Y or Z change sign, and translations along X change sign',
}

INPUTS = {
    'airspeed_kt': 'indicated airspeed, kt (game: st.ias)', 'bank_deg': 'bank angle, deg, right wing down positive',
    'pitch_deg': 'pitch attitude, deg, nose up positive', 'altitude_ft': 'indicated altitude, ft',
    'turn_rate_dps': 'turn rate, deg/s, right positive (standard rate = 3)', 'lateral_g': 'slip ball: lateral acceleration, g',
    'heading_deg': 'magnetic heading, deg', 'vertical_speed_fpm': 'vertical speed, ft/min',
    'rpm': 'engine rpm (game: 600 + 2100 * st.rpm)', 'oil_temp_c': 'oil temperature, °C', 'oil_press_psi': 'oil pressure, psi',
    'cht_c': 'cylinder head temperature, °C (red line 245)', 'fuel_fraction': 'tank contents, 0..1', 'amps': 'ammeter, A',
    'flap_deg': 'flap angle, deg', 'trim': 'pitch trim, physics st.trim', 'clock_hours': 'hours, 0..12 (fractional)',
    'clock_minutes': 'minutes, 0..60 (fractional)', 'clock_seconds': 'seconds, 0..60',
    'pitch': 'pitch input, -1 push .. +1 pull', 'roll': 'roll input, -1 left .. +1 right', 'rudder': 'rudder, -1 left .. +1 right',
    'brake_left': 'left toe brake 0..1', 'brake_right': 'right toe brake 0..1', 'throttle': '0 idle .. 1 full',
    'prop': '0 low rpm .. 1 high rpm', 'mixture': '0 cut-off .. 1 full rich', 'flap_select': 'flap selector, game flapPos 0..2',
    'ignition': 'key position 0 OFF, 1 R, 2 L, 3 BOTH, 4 START', 'fuel_selector': 'see unit',
}


def strip(ac, name):
    return name[len(ac) + 1:] if name.startswith(ac + '.') else name


def gpos(o, root):
    """o's origin in the root frame, glTF axes"""
    p = root.matrix_world.inverted() @ o.matrix_world.translation
    return [round(float(v), 5) for v in C.b2g(p)]


def reset_pose(ac):
    c = bpy.data.collections[f'cockpit_{ac}']
    for o in c.all_objects:
        if 'rest' in o:
            o.matrix_basis = Matrix([o['rest'][i * 4:(i + 1) * 4] for i in range(4)])


def export_glass_materials(ac):
    """the window and cover-glass materials for export: plain alpha-blended Principled (the Cycles-only light-path
    mix comes out); gaugeglass_dust.png ships beside them for a custom shader"""
    for kind, alpha in (('window', 0.10), ('gauge', 0.08)):
        name = f'CK_{"Glass" if kind == "window" else "GaugeGlass"}_{ac}'
        m = bpy.data.materials[name]
        nt = m.node_tree
        b = [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'][0]
        out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
        for n in list(nt.nodes):
            if n not in (b, out):
                nt.nodes.remove(n)
        nt.links.new(b.outputs[0], out.inputs['Surface'])
        b.inputs['Transmission Weight'].default_value = 0.0
        b.inputs['Roughness'].default_value = 0.04
        b.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'


def build_export_tree(ac):
    """join statics per slot; returns (root, statics, moving)"""
    c = bpy.data.collections[f'cockpit_{ac}']
    root = bpy.data.objects[f'{ac}.Cockpit']
    reset_pose(ac)
    bpy.context.view_layer.update()
    meshes = [o for o in c.all_objects if o.type == 'MESH']
    for o in meshes:
        for m in list(o.modifiers):
            if m.name == 'render_thickness':
                o.modifiers.remove(m)
        if o.modifiers:
            C.apply_mods(o)
    moving = [o for o in c.all_objects if 'drive' in o]
    keep_nodes = set(moving)
    for o in moving:
        p = o.parent
        while p is not None and p is not root:
            keep_nodes.add(p)
            p = p.parent
    insts = [o for o in c.all_objects if o.type == 'EMPTY' and o.name.startswith(f'{ac}.INST_')]
    keep_nodes |= set(insts)
    statics = {}
    for slot in C.SLOTS:
        objs = [o for o in c.all_objects if o.type == 'MESH' and o.get('slot') == slot and o not in keep_nodes
                and '.Static_' not in o.name]
        if not objs:
            continue
        # the same UV layers, in the same order, on every part
        want = ['UVMap'] + (['UVLightmap'] if slot not in ('Glass', 'GaugeGlass') else [])
        for o in objs:
            for nm in want:
                if not o.data.uv_layers.get(nm):
                    o.data.uv_layers.new(name=nm)
            for l in list(o.data.uv_layers):
                if l.name not in want:
                    o.data.uv_layers.remove(l)
        for o in objs:
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
        # the seats slide in the game: nodes of their own, one mesh per material
        for nd in sorted({o['node'] for o in objs if 'node' in o}):
            own = [o for o in objs if o.get('node') == nd]
            objs = [o for o in objs if o.get('node') != nd]
            e = C.join(own, f'{ac}.{nd}' if slot == 'Seats' else f'{ac}.{nd}_{slot}')
            C.set_parent(e, root)
            e['slot'] = slot
        if not objs:
            continue
        j = C.join(objs, f'{ac}.Static_{slot}')
        C.set_parent(j, root)
        j['slot'] = slot
        statics[slot] = j
    # leftover empties that are not instrument frames or parents of moving parts go
    for o in list(c.all_objects):
        if o.type == 'EMPTY' and o is not root and o not in keep_nodes:
            for ch in list(o.children):
                mw = ch.matrix_world.copy(); ch.parent = root; ch.matrix_world = mw
            bpy.data.objects.remove(o)
    return root, statics, moving, insts


def sidecar(ac, root, moving, insts, tex):
    data = dict(aircraft=ac, name=S.NAME[ac], registration=S.REG[ac], version=S.VERSION, conventions=CONVENTIONS,
                eye=dict(pilot=[round(v, 4) for v in C.b2g(S.EYE['pilot'])], copilot=[round(v, 4) for v in C.b2g(S.EYE['copilot'])]),
                inputs=INPUTS, instruments={}, controls=[], textures=tex)
    lm = bpy.data.collections[f'cockpit_{ac}'].get('lightmap')
    if lm:
        lmd = json.loads(lm)
        data['lightmap'] = dict(file=f'textures/cockpit_{ac}_lightmap.png', uv='TEXCOORD_1 (UVLightmap; the second UV set)',
                                scale=lmd['scale'], encoding=lmd['encoding'],
                                use='sky light only (direct and bounced, the airframe occluding); multiply the albedo by '
                                    'irradiance, add the sun at runtime')
    for e in insts:
        kind = e.get('instrument')
        gid = strip(ac, e.name)[5:]
        entry = dict(node=strip(ac, e.name), kind=kind, title=S.GAUGES[kind]['title'] if 'title' in S.GAUGES[kind] else kind,
                     size_mm=S.GAUGES[kind]['size'], centre=gpos(e, root), parts=[])
        data['instruments'][gid] = entry
    for o in moving:
        chans = json.loads(o['drive'])
        rec = dict(node=strip(ac, o.name), parent=strip(ac, o.parent.name) if o.parent else None, pivot=gpos(o, root),
                   channels=chans)
        par = o.parent
        inst = None
        while par is not None:
            if par.name.startswith(f'{ac}.INST_') and par.type == 'EMPTY':
                inst = strip(ac, par.name)[5:]
                break
            par = par.parent
        if inst and inst in data['instruments']:
            data['instruments'][inst]['parts'].append(rec)
        elif strip(ac, o.name).startswith('INST_'):
            gid = strip(ac, o.name)[5:].rsplit('_', 1)[0]
            data['instruments'].setdefault(gid, dict(node=None, kind=gid, parts=[]))['parts'].append(rec)
        else:
            data['controls'].append(rec)
    return data


def read_glb(path):
    with open(path, 'rb') as f:
        b = f.read()
    n = struct.unpack_from('<I', b, 12)[0]
    return json.loads(b[20:20 + n])


def _trs(nd):
    t = np.array(nd.get('translation', [0, 0, 0]), float)
    q = nd.get('rotation', [0, 0, 0, 1])
    s = np.array(nd.get('scale', [1, 1, 1]), float)
    from mathutils import Quaternion
    Rm = np.array(Quaternion((q[3], q[0], q[1], q[2])).to_matrix())
    M_ = np.eye(4); M_[:3, :3] = Rm * s; M_[:3, 3] = t
    return M_


def verify_glb(path, data):
    """every node's pivot (from the GLB's own node tree) against the sidecar"""
    g = read_glb(path)
    nodes = g['nodes']
    parent = {}
    for i, nd in enumerate(nodes):
        for ch in nd.get('children', []):
            parent[ch] = i
    byname = {nd.get('name'): i for i, nd in enumerate(nodes)}
    root_i = byname.get('Cockpit')

    def world(i):
        M_ = _trs(nodes[i])
        while i in parent and parent[i] != root_i:
            i = parent[i]
            M_ = _trs(nodes[i]) @ M_
        return M_
    worst = 0.0
    n = 0
    recs = list(data['controls'])
    for e in data['instruments'].values():
        recs += e['parts']
    for r in recs:
        i = byname.get(r['node'])
        if i is None:
            raise RuntimeError(f'{r["node"]} missing from the GLB')
        p = world(i)[:3, 3]
        worst = max(worst, float(np.abs(p - np.array(r['pivot'])).max()))
        n += 1
    meshes = sum(1 for nd in nodes if 'mesh' in nd)
    prims = sum(len(g['meshes'][nd['mesh']]['primitives']) for nd in nodes if 'mesh' in nd)
    return dict(checked=n, worst_pivot_error_m=worst, mesh_nodes=meshes, primitives=prims, materials=len(g.get('materials', [])),
                images=len(g.get('images', [])))


def export(ac):
    out = os.path.join(C.EXPORT, ac)
    os.makedirs(out, exist_ok=True)
    C.save()
    R.only(ac)
    vl = bpy.context.view_layer
    for lc in vl.layer_collection.children:
        lc.exclude = lc.collection.name != f'cockpit_{ac}'
    export_glass_materials(ac)
    root, statics, moving, insts = build_export_tree(ac)
    # bare names in the files: the aircraft is the file
    c = bpy.data.collections[f'cockpit_{ac}']
    for o in c.all_objects:
        o.name = strip(ac, o.name)
        if o.type == 'MESH':
            o.data.name = o.name
    root.name = 'Cockpit'
    # numbers
    tri_total = 0
    tris = {}
    for o in c.all_objects:
        if o.type == 'MESH':
            t = C.tris(o)
            tri_total += t
            tris[o.name] = t
    mats = sorted({s.material.name for o in c.all_objects if o.type == 'MESH' for s in o.material_slots if s.material})
    draws = sum(max(1, len({p.material_index for p in o.data.polygons})) for o in c.all_objects if o.type == 'MESH')
    tex = sorted(f for f in os.listdir(C.tex_dir(ac)) if f.endswith('.png'))
    data = sidecar(ac, root, [o for o in c.all_objects if 'drive' in o], [o for o in c.all_objects
                   if o.type == 'EMPTY' and o.name.startswith('INST_')], tex)
    # GLB
    bpy.ops.object.select_all(action='DESELECT')
    for o in c.all_objects:
        o.select_set(True)
    glb = os.path.join(out, f'cockpit_{ac}.glb')
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_extras=True, export_yup=True,
                              export_apply=True, export_texcoords=True, export_normals=True, export_tangents=True,
                              export_materials='EXPORT', export_image_format='JPEG', export_jpeg_quality=90,
                              export_draco_mesh_compression_enable=False, export_animations=False, export_cameras=False,
                              export_lights=False)
    check = verify_glb(glb, data)
    # FBX for Unity: textures referenced from ./textures
    fbx = os.path.join(out, f'cockpit_{ac}.fbx')
    bpy.ops.export_scene.fbx(filepath=fbx, use_selection=True, object_types={'EMPTY', 'MESH'}, apply_unit_scale=True,
                             apply_scale_options='FBX_SCALE_UNITS', axis_forward='-Z', axis_up='Y', bake_space_transform=False,
                             use_mesh_modifiers=True, mesh_smooth_type='FACE', use_tspace=True, add_leaf_bones=False,
                             use_custom_props=True, path_mode='RELATIVE', embed_textures=False, bake_anim=False)
    data['files'] = dict(glb=os.path.basename(glb), fbx=os.path.basename(fbx))
    with open(os.path.join(out, f'cockpit_{ac}.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    stats = dict(aircraft=ac, triangles=tri_total, tris_by_object=tris, materials=mats, draws=draws,
                 statics={k: C.tris(bpy.data.objects[f'Static_{k}']) for k in statics},
                 moving=len(data['controls']) + sum(len(e['parts']) for e in data['instruments'].values()),
                 glb_mb=round(os.path.getsize(glb) / 2 ** 20, 2), fbx_mb=round(os.path.getsize(fbx) / 2 ** 20, 2),
                 textures={t: list(bpy.data.images.load(os.path.join(C.tex_dir(ac), t), check_existing=True).size) for t in tex},
                 check=check)
    with open(os.path.join(out, f'stats_{ac}.json'), 'w', encoding='utf-8') as f:
        json.dump(stats, f, indent=1)
    # back to the saved, unjoined file
    bpy.ops.wm.revert_mainfile()
    return {k: v for k, v in stats.items() if k != 'tris_by_object'}


def write_readme():
    """art/export/quest/cockpits/README.md from the stats_<ac>.json files the exports leave"""
    rows = []
    for ac in ('runner', 'bush', 'twin'):
        p = os.path.join(C.EXPORT, ac, f'stats_{ac}.json')
        if os.path.exists(p):
            with open(p, encoding='utf-8') as f:
                rows.append(json.load(f))
    L = []
    w = L.append
    w('# Sky Runner VR cockpits (Quest 3 build)')
    w('')
    w('Cockpit interiors and working instruments for the three aircraft, for the native Quest 3 build (`docs/QUEST3_PLAN.md`, '
      'Phase 2). Original designs: no real makes, logos or replica panels. Made by the scripts in `art/scripts/cockpit_*.py` '
      'from `art/blender/cockpits.blend` (one collection per aircraft, `cockpit_<ac>`; `ext_<ac>` is the exterior from '
      '`aircraft.blend`, there only for renders and the lightmap bake). These files are not used by the web game.')
    w('')
    w('Rebuild: `python art/scripts/cockpit_dials.py` (graphics atlases), then in Blender 5.3 '
      '`import cockpit_main as P; P.run("runner")` (and `bush`, `twin`): build, tex, export, render. '
      '`python art/scripts/cockpit_sheet.py` makes the contact sheet.')
    w('')
    w('## Files per aircraft (`<ac>/`)')
    w('')
    w('| File | What |')
    w('|---|---|')
    w('| `cockpit_<ac>.fbx` | Unity: Y up, metres, scale 1, textures referenced from `textures/` |')
    w('| `cockpit_<ac>.glb` | glTF binary, Draco off, textures embedded as JPEG (q 90) |')
    w('| `cockpit_<ac>.json` | the sidecar: every instrument and control, its node, pivot, axis and value-to-angle mapping |')
    w('| `textures/cockpit_<ac>_<slot>_color/orm/normal.png` | 2K baked atlases (sRGB base colour; ORM = occlusion, roughness, metallic; tangent normal, OpenGL +Y) |')
    w('| `textures/cockpit_<ac>_lightmap.png` | 2K lightmap of the sky light on `UVLightmap` (TEXCOORD_1); scale in the sidecar |')
    w('| `textures/instruments_<ac>.png` | 2K graphics atlas: dial faces, cards, the attitude ball, radio faces, placards, colour swatches |')
    w('| `textures/instruments_<ac>_sdf.png` | its distance field (light ink), for sharp markings in a custom shader |')
    w('| `textures/gaugeglass_dust.png` | dust and smudges for the cover-glass shader |')
    w('| `stats_<ac>.json` | the numbers below, per object |')
    w('')
    w('The 4K texture sources are rebuilt into `art/textures/cockpits_4k/` (ignored by git).')
    w('')
    w('## Numbers')
    w('')
    w('| Aircraft | Triangles | Mesh draws | Materials | Moving parts | GLB MB | FBX MB | Pivot check |')
    w('|---|---|---|---|---|---|---|---|')
    for r in rows:
        ck = r['check']
        w(f"| {r['aircraft']} | {r['triangles']:,} | {r['draws']} | {len(r['materials'])} | {r['moving']} | {r['glb_mb']} | "
          f"{r['fbx_mb']} | {ck['checked']} nodes, worst {ck['worst_pivot_error_m'] * 1000:.3f} mm |")
    w('')
    w('Budget per cockpit: 250k triangles, 60 draw calls. Draws count one per mesh node: the static interior is joined '
      'into one mesh per material, every moving part is its own node with one material. A skinned rig (one draw for all '
      'needles) would bring that down further if the frame needs it.')
    w('')
    for r in rows:
        w(f"### {r['aircraft']}")
        w('')
        w('Materials: ' + ', '.join(f'`{m}`' for m in r['materials']))
        w('')
        w('| Static mesh | Triangles |')
        w('|---|---|')
        for k, v in r['statics'].items():
            w(f'| `Static_{k}` | {v:,} |')
        w('')
        w('Textures: ' + ', '.join(f'`{t}` {s[0]}²' for t, s in r['textures'].items()))
        w('')
    w('## Materials (7 per cockpit)')
    w('')
    w('| Material | Covers |')
    w('|---|---|')
    w('| `CK_Shell_<ac>` | lining, headliner, carpet, door panels, window reveals, overhead console, visors |')
    w('| `CK_Seats_<ac>` | seats (stitched pleats, piping), belts and harnesses, seat frames and rails |')
    w('| `CK_Panel_<ac>` | panel, glare shield, bezels, screws, radios, switches, breakers, knobs, pedestal or tunnel |')
    w('| `CK_Controls_<ac>` | yokes or sticks, levers, pedals, trim wheel, fuel selectors, flap lever or switch |')
    w('| `CK_Instruments_<ac>` | dial faces, needles, cards, the attitude ball, radio faces and buttons, placards (the graphics atlas, not baked) |')
    w('| `CK_Glass_<ac>` | windscreen and side windows (alpha-blended) |')
    w('| `CK_GaugeGlass_<ac>` | instrument cover glass and the compass lens (alpha-blended; dust texture for a custom shader) |')
    w('')
    w('## Names')
    w('')
    w('- `Cockpit`: the root, at the aircraft origin of the game (`src/plane/model.js`).')
    w('- `Static_<slot>`: the joined static interior, one per material.')
    w('- `INST_<id>`: an instrument\'s frame (local +Z out of the dial towards the pilot, +Y up the dial); its moving parts '
      'are `INST_<id>_<part>`, e.g. `INST_ASI_needle`, `INST_ALT_needle100/1000/10000`, `INST_AI_roll` → `INST_AI_ball`, '
      '`INST_TC_plane`, `INST_TC_ball`, `INST_HI_card`, `INST_TACH_L_needle`, `INST_COMPASS_card`, `INST_CLOCK_hour/minute`.')
    w('- `CTL_<name>`: controls, e.g. `CTL_YOKE_L` → `CTL_YOKE_L_wheel`, `CTL_STICK_L` → `CTL_STICK_L_pitch`, '
      '`CTL_THROTTLE` (twin: `CTL_THROTTLE_L/R`), `CTL_PROP`, `CTL_MIXTURE`, `CTL_FLAP`, `CTL_TRIM_wheel`, '
      '`CTL_PEDAL_PL` → `CTL_PEDAL_PL_toe` (P pilot, C copilot; L/R pedal), `CTL_FUELSEL`, `CTL_IGNITION`.')
    w('')
    w('## The sidecar')
    w('')
    w('```')
    w('{ "aircraft", "conventions": {...}, "eye": {"pilot": [x,y,z], "copilot": [...]}, "inputs": {name: meaning},')
    w('  "lightmap": {"file", "uv", "scale", "encoding"},')
    w('  "instruments": {"ASI": {"node": "INST_ASI", "kind", "size_mm", "centre": [x,y,z],')
    w('                          "parts": [{"node": "INST_ASI_needle", "parent", "pivot": [x,y,z], "channels": [')
    w('                              {"kind": "rotate", "axis": [0,0,1], "input": "airspeed_kt", "unit": "kt",')
    w('                               "rest_deg": 149, "deg_per_unit": -1.8625, "min": 0, "max": 160,')
    w('                               "clockwise_rest_deg": -149, "clockwise_deg_per_unit": 1.8625}]}]}, ...},')
    w('  "controls": [{"node": "CTL_YOKE_L", "pivot", "channels": [{"kind": "translate", "axis": [0,0,1], "input": "pitch",')
    w('                "rest_m": 0, "m_per_unit": 0.075, "min": -1, "max": 1}]}, ...] }')
    w('```')
    w('')
    w('angle = rest_deg + deg_per_unit × clamp(value, min, max), applied about the node\'s local axis on top of its bind '
      'pose; the full rules (and the sign flips Unity\'s X mirror needs) are in each sidecar\'s `conventions`.')
    w('')
    with open(os.path.join(C.EXPORT, 'README.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(L))
    return os.path.join(C.EXPORT, 'README.md')

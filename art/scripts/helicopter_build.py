# Sky Runner utility helicopter: builds the model into art/blender/helicopter.blend and exports it for Quest 3.
#   blender -b --factory-startup --python art/scripts/helicopter_build.py -- [build] [bake] [export] [fbx]
# build: textures, materials and the LOD collections; bake: the LOD0 airframe and cabin atlases; export: the GLB/FBX
# files and helicopter.json (the sidecar).
import bpy, sys, os, json, math, importlib, struct, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import helicopter_common as C
import helicopter_body as B
import helicopter_cabin as CB
import helicopter_dials as D
import helicopter_tex as T
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['build', 'bake', 'export', 'fbx']
LOD_SUFFIX = {0: '', 1: '_LOD1', 2: '_LOD2'}
V = C.V
DOOR_OPEN_DEG = 78.0


def nm(base, q):
    return base + LOD_SUFFIX[q]


def decals():
    """the registration on both sides of the boom, bent round it"""
    mb = C.MB()
    u0, v0, u1, v1 = D.uv('TAIL_REG', 2)
    fa, fb = -2.62, -3.42
    rad = lambda f: 0.142 + (0.123 - 0.142) * (f + 2.2) / -0.8 if f > -3.0 else 0.123 + (0.105 - 0.123) * (f + 3.0) / -0.8
    cu = lambda f: 1.54 + (f + 2.2) / -0.8 * 0.025 if f > -3.0 else 1.565 + (f + 3.0) / -0.8 * 0.02
    for sg in (-1, 1):
        na = 5; half = math.radians(34)
        verts = []; uvl = []
        for i in range(na + 1):
            a = -half + 2 * half * i / na
            for k, f in enumerate((fa, fb)):
                verts.append(V(f, 0, cu(f)) + (B.LEFT * -sg * math.cos(a) + B.UP * math.sin(a)) * (rad(f) + 0.0015))
                fwd_u = u1 if sg > 0 else u0; aft_u = u0 if sg > 0 else u1
                uvl.append((fwd_u if k == 0 else aft_u, v0 + (v1 - v0) * i / na))
        for i in range(na):
            f = [2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]
            p = [verts[j] for j in f]
            n = (p[1] - p[0]).cross(p[2] - p[0])
            if n.dot(B.LEFT * -sg) < 0:
                f = f[::-1]
            mb.add(verts, [f], 'placard', uvs=[[uvl[j] for j in f]], smooth=True)
    return mb


def assemble(q, mats):
    """one LOD's collection: the root, the airframe and its moving parts, the cockpit"""
    cname = f'Helicopter_LOD{q}'
    C.clear_coll(cname)
    c = C.coll(cname)
    root = C.empty(nm('Helicopter', q), c, (0, 0, 0), size=0.5, kind='ARROWS')
    objs = {'Helicopter': root}; world = {'Helicopter': Matrix.Identity(4)}
    C.DETAIL = 1.75 if q == 0 else 1.0
    cab, meta = CB.build(q)
    parts = B.build(q) + cab
    C.DETAIL = 1.0
    if q == 0:
        parts.append(dict(name='Decals', mb=decals(), origin=Vector((0, 0, 0)), parent='Helicopter', mat='inst'))
        pts = [('EyePoint', V(*CB.EYE), 'Cockpit'), ('EyePointPassenger', V(*CB.EYE_PAX), 'Cockpit'),
               ('GripCyclic', V(*CB.CYCLIC_GRIP), 'CTL_CYCLIC'), ('GripCollective', V(*CB.COLL_PIVOT) + CB.COLL_DIR * CB.COLL_GRIP_AT, 'CTL_COLLECTIVE')]
        parts += [dict(name=n, mb=None, origin=p, parent=par) for n, p, par in pts]
    for p in parts:
        M = p.get('matrix') or Matrix.Translation(Vector(p['origin']))
        if p['mb'] is None:
            o = bpy.data.objects.new(nm(p['name'], q), None)
            o.empty_display_size = 0.03
            c.objects.link(o)
        else:
            key = p['mat']
            mat = mats['low'] if key in ('body', 'cabin') else mats[key]
            o = p['mb'].build(nm(p['name'], q), c, [mat], (0, 0, 0), None, matfn=lambda s: 0)
            o.data.transform(M.inverted())
            o['he_mat'] = key
        o.parent = objs[p['parent']]
        o.matrix_parent_inverse = Matrix.Identity(4)
        o.matrix_basis = world[p['parent']].inverted() @ M
        objs[p['name']] = o; world[p['name']] = M
    return objs, meta


def tris(o):
    if o.type != 'MESH':
        return 0
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def select_only(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def export_glb(path, objs):
    select_only(objs)
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_texcoords=True,
              export_normals=True, export_tangents=False, export_materials='EXPORT', export_cameras=False, export_lights=False,
              export_animations=False, export_extras=False, export_image_format='JPEG')
    try:
        bpy.ops.export_scene.gltf(export_image_quality=90, **kw)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    return os.path.getsize(path)


def strip_lod_names(path):
    """LOD1/LOD2 files: the same node names as LOD0 (Fuselage_LOD1 -> Fuselage), so the game can swap them freely"""
    with open(path, 'rb') as f:
        data = f.read()
    jl = struct.unpack_from('<I', data, 12)[0]
    js = json.loads(data[20:20 + jl])
    for k in ('nodes', 'meshes'):
        for n in js.get(k, []):
            if 'name' in n:
                n['name'] = re.sub(r'_LOD[12]$', '', n['name'])
    rest = data[20 + jl:]
    j = json.dumps(js, separators=(',', ':')).encode('utf-8')
    j += b' ' * ((4 - len(j) % 4) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + len(rest)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j); f.write(rest)


def export_fbx(path, objs):
    select_only(objs)
    bpy.ops.export_scene.fbx(filepath=path, use_selection=True, object_types={'EMPTY', 'MESH'}, apply_unit_scale=True,
                             apply_scale_options='FBX_SCALE_UNITS', axis_forward='-Z', axis_up='Y', bake_space_transform=True,
                             use_mesh_modifiers=True, mesh_smooth_type='FACE', use_tspace=True, add_leaf_bones=False,
                             bake_anim=False, path_mode='RELATIVE', embed_textures=False)
    return os.path.getsize(path)


def sidecar(meta, counts, files, textures):
    g = lambda p: C.gltf(V(*p))
    u = lambda p: C.unity(V(*p))
    gv = C.gltf
    hub = B.HUB
    ext = []
    ext.append(dict(node='MainRotor', parent='Helicopter', pivot=g(hub), children=['RotorHub', 'Blade1', 'Blade2'], channels=[
        dict(kind='rotate', axis=[0, 1, 0], input='rotor_angle_deg', unit='deg, growing as the rotor turns', rest_deg=0.0, deg_per_unit=1.0, min=None, max=None,
             note='anticlockwise seen from above (the advancing blade on the right). 490 rpm = 2940 deg/s at 100 %. At rest blade 1 points forward')]))
    for k in (1, 2):
        s, lead = B.blade_dirs(k)
        ext.append(dict(node='Blade%d' % k, parent='MainRotor', pivot=gv(V(*hub) + s * B.BLADE_ROOT), span=gv(s), channels=[
            dict(kind='rotate', axis=gv(lead), input='coning_deg', unit='deg, tip up +', rest_deg=0.0, deg_per_unit=1.0, min=-3, max=6,
                 note='about the blade\'s chordwise axis at its grip: -1.5 parked (droop), +2 in a hover, more with load'),
            dict(kind='rotate', axis=gv(s), input='blade%d_pitch_deg' % k, unit='deg, leading edge up +', rest_deg=0.0, deg_per_unit=-1.0, min=-4, max=16,
                 note='feathering about the span, on top of the modelled 9 deg root to 1 deg tip twist; optional')]))
    ext.append(dict(node='RotorDisc', parent='Helicopter', pivot=g(hub), radius=B.R_MAIN + 0.02, cone_deg=2.0,
                    show='cross-fade from the blades to the disc between 35 % and 60 % rotor rpm; hide Blade1 and Blade2 above that',
                    channels=[dict(kind='rotate', axis=[0, 1, 0], input='rotor_disc_angle_deg', unit='deg', rest_deg=0.0, deg_per_unit=1.0, min=None, max=None,
                                   note='turn it slowly (about 60 deg/s) so the streaks drift; tilt the node with the cyclic for the tip-path plane if wanted')]))
    ext.append(dict(node='TailRotor', parent='Helicopter', pivot=g(B.TR_HUB), radius=B.TR_R, blades=2, channels=[
        dict(kind='rotate', axis=[1, 0, 0], input='tail_rotor_angle_deg', unit='deg', rest_deg=0.0, deg_per_unit=1.0, min=None, max=None,
             note='the upper blade moves forward. 2920 rpm at 100 % (5.96 x the main rotor)')]))
    ext.append(dict(node='TailRotorDisc', parent='Helicopter', pivot=g(B.TR_HUB), radius=B.TR_R + 0.01, show='as RotorDisc',
                    channels=[dict(kind='rotate', axis=[1, 0, 0], input='rotor_disc_angle_deg', unit='deg', rest_deg=0.0, deg_per_unit=1.0, min=None, max=None)]))
    for side, sg, inp in (('L', -1, 'door_left'), ('R', 1, 'door_right')):
        a, b = B.door_hinge(sg)
        ext.append(dict(node='Door' + side, parent='Helicopter', pivot=gv((a + b) / 2), hinge_bottom=gv(a), hinge_top=gv(b), children=['DoorGlass' + side], channels=[
            dict(kind='rotate', axis=gv((b - a).normalized()), input=inp, unit='0 shut .. 1 open', rest_deg=0.0, deg_per_unit=DOOR_OPEN_DEG * sg, min=0, max=1,
                 note='hinged on its front edge, opens outwards and forwards; hide the node to fly with the door off (Vne 90 kt)')]))
    sk = B.SKID_HALF
    data = {
        'aircraft': 'helicopter',
        'name': 'HOPPER',
        'description': 'Sky Runner Hopper: an original two-seat light piston utility helicopter (skids, two-blade teetering main rotor, tail rotor, bubble canopy with chin windows, a cargo basket and a belly hook)',
        'registration': 'SR-H12',
        'version': 1,
        'conventions': {
            'frame': 'glTF axes of the files: +X = the pilot\'s left, +Y = up, +Z = forward; metres. Origin: on the ground (skids resting) straight under the main rotor\'s mast. All positions here are in that frame (the root node Helicopter); *_unity fields give the same point after a glTF import into Unity (X negated: +X right, +Y up, +Z forward)',
            'rotate': 'angle_deg = rest_deg + deg_per_unit * clamp(value, min, max); node.localRotation = bindLocalRotation * AngleAxis(angle_deg, axis); axis is in the node\'s own local frame; a null min or max means no clamp. Several channels on a node are applied in the order listed',
            'translate': 'node.localPosition = bindLocalPosition + axis * (rest_m + m_per_unit * clamp(value, min, max)), axis in the parent\'s frame as rotated by the node\'s bind rotation',
            'bind_pose': 'the files hold every part in its modelled pose: needles at 12 o\'clock, the cyclic centred, the collective down, the throttle closed, pedals level, doors shut, blade 1 forward, the lit warning caps hidden behind their dark caps',
            'dials': 'INST_<id> frames have local +Z out of the dial towards the pilot and +Y up the dial; needle and card axes are that +Z. clockwise_* fields give the same mapping as the pilot sees it (clockwise positive)',
            'controls': 'CTL_* nodes, the rotors and the doors have identity rotation in the aircraft frame, so their axes are aircraft axes',
            'unity': 'Unity imports glTF (glTFast) with X mirrored: a rotation about local X keeps its sign, rotations about local Y or Z change sign, and translations along X change sign (as CockpitRig does for the aeroplanes\' cockpits). The instruments, controls and lights lists are in the aeroplane cockpits\' schema and can be driven by the same code; exterior uses the same channels',
            'lod': 'helicopter_lod0.glb is the pilot\'s own aircraft and the close view (every node here). LOD1 and LOD2 keep the airframe\'s node names (Fuselage, Glass, DoorL/R, DoorGlassL/R, Skids, MainRotor, RotorHub, Blade1/2, RotorDisc, TailRotor, TailRotorDisc, Cockpit, Static_Cabin) but have no INST_ or LIGHT_ nodes; LOD1 keeps the CTL_ nodes',
        },
        'dimensions': {'length_fuselage': 8.19, 'length_rotors_turning': 10.07, 'height_to_hub': hub[2], 'height_overall': 2.91, 'width_skids': round(2 * sk + 0.08, 2),
                       'width_with_basket': round(sk + 0.04 + 1.316, 2), 'main_rotor_diameter': 2 * B.R_MAIN, 'tail_rotor_diameter': 2 * B.TR_R,
                       'cabin_width_inside': 1.44, 'floor_height': CB.FLOOR, 'belly_clearance': 0.50, 'door_sill_height': 0.74},
        'eye': {'pilot': g(CB.EYE), 'passenger': g(CB.EYE_PAX), 'pilot_unity': u(CB.EYE), 'passenger_unity': u(CB.EYE_PAX),
                'node': 'EyePoint', 'note': 'the pilot sits on the right; seated, eyes level, 0.78 m above the cushion'},
        'hands': {
            'cyclic_grip': {'node': 'GripCyclic', 'parent': 'CTL_CYCLIC', 'gltf': g(CB.CYCLIC_GRIP), 'unity': u(CB.CYCLIC_GRIP), 'hand': 'right',
                            'axis_gltf': gv((B.UP * 0.985 + B.FWD * 0.17).normalized()), 'grip_length': 0.12, 'grip_diameter': 0.04,
                            'travel_m': round(0.443 * math.sin(math.radians(CB.CYCLIC_DEG)), 3), 'note': 'the middle of the grip; the node moves with the stick'},
            'collective_grip': {'node': 'GripCollective', 'parent': 'CTL_COLLECTIVE', 'gltf': gv(V(*CB.COLL_PIVOT) + CB.COLL_DIR * CB.COLL_GRIP_AT),
                                'unity': C.unity(V(*CB.COLL_PIVOT) + CB.COLL_DIR * CB.COLL_GRIP_AT), 'hand': 'left', 'axis_gltf': gv(CB.COLL_DIR),
                                'grip_length': 0.13, 'grip_diameter': 0.042, 'rise_m': round(CB.COLL_GRIP_AT * math.sin(math.radians(CB.COLL_DEG)), 3),
                                'note': 'the middle of the twist grip (the throttle), collective fully down; the node moves with the lever'},
        },
        'feet': {'pedal_left': g((CB.PEDAL_F - 0.04, CB.PEDAL_R[0], CB.PEDAL_U + 0.20)), 'pedal_right': g((CB.PEDAL_F - 0.04, CB.PEDAL_R[1], CB.PEDAL_U + 0.20))},
        'seats': {'pilot': {'cushion_gltf': g((0.52, CB.SEAT_R, 0.92)), 'side': 'right'}, 'passenger': {'cushion_gltf': g((0.52, -CB.SEAT_R, 0.92)), 'side': 'left'},
                  'exit': 'step out through the door on your own side: the sill is 0.74 m up, the boarding step on the forward cross tube at 0.31 m; stand at about 1.5 m from the centreline'},
        'inputs': {
            'airspeed_kt': 'indicated airspeed, kt', 'bank_deg': 'bank angle, deg, right side down positive', 'pitch_deg': 'pitch attitude, deg, nose up positive',
            'altitude_ft': 'indicated altitude, ft', 'heading_deg': 'magnetic heading, deg', 'vertical_speed_fpm': 'vertical speed, ft/min',
            'lateral_g': 'slip ball: lateral acceleration, g, positive pushes the ball right',
            'engine_rpm_pct': 'engine rpm, % (100 = 2700 rpm)', 'rotor_rpm_pct': 'main rotor rpm, % (100 = 490 rpm)',
            'manifold_inhg': 'manifold pressure, in Hg (about 12 at idle, 21 to 24 in a hover, 29 the limit)', 'fuel_fraction': 'tank contents, 0..1 (95 L usable)',
            'pitch': 'cyclic fore and aft, -1 forward .. +1 back', 'roll': 'cyclic left and right, -1 left .. +1 right',
            'collective': 'collective lever, 0 down .. 1 up', 'throttle': 'twist grip, 0 closed .. 1 open (the governor holds it near open in flight)',
            'rudder': 'anti-torque pedals, -1 left pedal forward (nose left) .. +1 right pedal forward',
            'rotor_angle_deg': 'the main rotor\'s azimuth, deg, integrated from its rpm', 'tail_rotor_angle_deg': 'the tail rotor\'s angle, deg',
            'rotor_disc_angle_deg': 'a slow drift for the blur discs', 'coning_deg': 'blade coning (flap) angle, deg',
            'blade1_pitch_deg': 'optional', 'blade2_pitch_deg': 'optional',
            'door_left': '0 shut .. 1 open', 'door_right': '0 shut .. 1 open',
            'warn_low_rpm': '1 when the rotor is below 95 % with the collective raised (with the horn)', 'warn_oil': '1 when the oil pressure is low (engine stopped)',
            'warn_fuel_low': '1 below 1/8 of a tank', 'warn_gen': '1 when the generator is off line (engine below 50 %)',
            'warn_gov': '1 when the governor is switched off', 'warn_clutch': '1 while the rotor clutch is engaging (start-up)',
        },
        'instruments': meta['instruments'],
        'controls': meta['controls'],
        'lights': meta['lights'],
        'exterior': ext,
        'rotor': {'blades': 2, 'type': 'teetering (see-saw), underslung', 'radius': B.R_MAIN, 'chord': B.CHORD, 'rpm': 490, 'tip_speed_ms': round(490 * 2 * math.pi / 60 * B.R_MAIN, 1),
                  'direction': 'anticlockwise seen from above', 'hub_gltf': g(hub), 'hub_unity': u(hub), 'root_cutout': 0.42,
                  'tail': {'blades': 2, 'radius': B.TR_R, 'chord': B.TR_CHORD, 'rpm': 2920, 'hub_gltf': g(B.TR_HUB), 'hub_unity': u(B.TR_HUB), 'side': 'left of the boom'}},
        'contact_points': {'note': 'the skid tubes\' undersides, for ground contact', 'gltf': [g((1.42, sk, 0.0)), g((-1.10, sk, 0.0)), g((1.42, -sk, 0.0)), g((-1.10, -sk, 0.0))],
                           'tail_guard_gltf': g((-5.15, 0.0, 0.855)), 'cargo_hook_gltf': g((0.24, 0.0, 0.34)), 'basket_floor_gltf': g((0.35, -1.05, 0.60))},
        'materials': {
            'HE_Body': 'the airframe on LOD0 (Fuselage, doors, skids, rotors): a 2048 baked atlas, textures/body_base|orm|nrm.png; rivet rows and panel seams are in the normal map',
            'HE_Cabin': 'the cabin on LOD0 (Static_Cabin and the CTL_ controls): a 2048 baked atlas, textures/cabin_base|orm|nrm.png',
            'HE_Instruments': 'dial faces, needles, cards, placards, the registration: textures/instruments.png, the 2048 graphics atlas (not baked; flat ORM and normal)',
            'HE_InstrumentsLit': 'the same atlas, emissive: the warning lights\' lit caps (LIGHT_ nodes)',
            'HE_Glass': 'canopy, chin windows, skylights, door windows: alpha blended (0.16), double sided',
            'HE_RotorDisc': 'the main rotor\'s blur disc: alpha blended, double sided (textures/rotordisc_base.png)',
            'HE_TailRotorDisc': 'the tail rotor\'s blur disc',
            'HE_Low': 'LOD1 and LOD2: a 256 px palette (base colour, ORM, flat normal)',
        },
        'textures': textures,
        'triangles': counts,
        'files': files,
    }
    return data


def bake_all():
    import helicopter_bake as BK
    importlib.reload(BK)
    lod0 = list(bpy.data.collections['Helicopter_LOD0'].all_objects)
    keep = set(lod0)
    hidden = []
    for o in bpy.data.objects:
        if o not in keep or o.get('he_mat') in ('glass', 'disc', 'tdisc', 'inst', 'inst_lit'):
            if not o.hide_render:
                o.hide_render = True; hidden.append(o)
    for key, name, prefix in (('body', 'HE_Body', 'body'), ('cabin', 'HE_Cabin', 'cabin')):
        objs = [o for o in lod0 if o.type == 'MESH' and o.get('he_mat') == key and len(o.data.polygons)]
        BK.bake(objs, name, prefix)
    for o in hidden:
        o.hide_render = False


def main():
    if 'build' in ARGS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.unit_settings.system = 'METRIC'
        mats = T.all_materials()
        lods = [int(a[3:]) for a in ARGS if a.startswith('lod')] or [0, 1, 2]
        metas = {}
        for q in lods:
            _, metas[q] = assemble(q, mats)
        if 0 in metas:
            bpy.context.scene['he_meta'] = json.dumps(metas[0])
        C.save()
    if 'bake' in ARGS:
        if not bpy.data.collections.get('Helicopter_LOD0'):
            bpy.ops.wm.open_mainfile(filepath=C.BLEND)
        bake_all()
        C.save()
    if 'export' in ARGS:
        if not bpy.data.collections.get('Helicopter_LOD0'):
            bpy.ops.wm.open_mainfile(filepath=C.BLEND)
        os.makedirs(C.OUT, exist_ok=True)
        meta = json.loads(bpy.context.scene['he_meta'])
        files = {}; counts = {}; allobjs = []
        for q in (0, 1, 2):
            c = bpy.data.collections.get(f'Helicopter_LOD{q}')
            if not c:
                continue
            objs = list(c.all_objects)
            allobjs += objs
            per = {o.name: tris(o) for o in objs if o.type == 'MESH'}
            cock = bpy.data.objects[nm('Cockpit', q)]
            inside = set(cock.children_recursive)
            counts[f'LOD{q}'] = {'total': sum(per.values()), 'exterior': sum(tris(o) for o in objs if o not in inside),
                                 'cockpit': sum(tris(o) for o in inside), 'mesh_nodes': len(per), 'nodes': per}
            p = os.path.join(C.OUT, f'helicopter_lod{q}.glb')
            files[os.path.basename(p)] = export_glb(p, objs)
            if q:
                strip_lod_names(p)
                files[os.path.basename(p)] = os.path.getsize(p)
            else:
                p = os.path.join(C.OUT, 'helicopter_cockpit.glb')
                files[os.path.basename(p)] = export_glb(p, [bpy.data.objects['Helicopter'], cock] + list(inside))
        if 'fbx' in ARGS and allobjs:
            root0 = bpy.data.objects['Helicopter']
            root0.name = 'Helicopter_LOD0'
            try:
                p = os.path.join(C.OUT, 'helicopter.fbx')
                files[os.path.basename(p)] = export_fbx(p, allobjs)
            finally:
                root0.name = 'Helicopter'
        textures = {}
        for fn in sorted(os.listdir(C.TEX)):
            if fn.endswith('.png'):
                im = bpy.data.images.load(os.path.join(C.TEX, fn))
                textures[fn] = list(im.size); bpy.data.images.remove(im)
        data = sidecar(meta, counts, files, textures)
        with open(os.path.join(C.OUT, 'helicopter.json'), 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=1)
        print(json.dumps({k: {a: b for a, b in v.items() if a != 'nodes'} for k, v in counts.items()}, indent=1))
        print(json.dumps(files, indent=1))


main()

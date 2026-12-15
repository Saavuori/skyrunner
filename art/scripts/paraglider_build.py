# Sky Runner paraglider trike: builds the model into art/blender/paraglider.blend and exports it for Quest 3.
#   blender -b --factory-startup --python art/scripts/paraglider_build.py -- [build] [export]
# build: textures, materials and the LOD collections (saved after each); export: the GLB/FBX files and paraglider.json.
import bpy, sys, os, json, math, importlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import paraglider_common as C
import paraglider_chassis as CH
import paraglider_wing as W
import paraglider_tex as T
for m in (C, CH, W, T):
    importlib.reload(m)
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['build', 'bake', 'export', 'fbx']
LOD_SUFFIX = {0: '', 1: '_LOD1', 2: '_LOD2'}
MOVING = ['Prop', 'PropDisc', 'Throttle', 'FootBar', 'NoseWheel', 'NoseWheelRoll', 'WheelL', 'WheelR']


def nm(base, q):
    return base + LOD_SUFFIX[q]


def assemble(q, mats):
    """one LOD's collection: the root, the chassis and its moving parts, the wing on its pendulum pivot"""
    cname = f'Paraglider_LOD{q}'
    C.clear_coll(cname)
    c = C.coll(cname)
    root = C.empty(nm('Paraglider', q), c, (0, 0, 0), size=0.5, kind='ARROWS')
    parts = CH.build(q)
    objs = {}
    ch = parts.pop('Chassis')
    objs['Chassis'] = ch.build(nm('Chassis', q), c, [mats['chassis'], mats['glass']], (0, 0, 0), root)
    for key in ('Prop', 'PropDisc', 'Throttle', 'FootBar', 'NoseWheel', 'WheelL', 'WheelR'):
        mlist = [mats['disc']] if key == 'PropDisc' else [mats['chassis']]
        objs[key] = parts[key].build(nm(key, q), c, mlist, C.V(*CH.PIVOTS[key]), root)
    objs['NoseWheelRoll'] = parts['NoseWheelRoll'].build(nm('NoseWheelRoll', q), c, [mats['chassis']], C.V(*CH.PIVOTS['NoseWheelRoll']), objs['NoseWheel'])
    if q == 0:
        C.empty('EyePoint', c, C.V(*CH.EYE), root, size=0.05, kind='SPHERE')
        C.empty('HangPointL', c, C.V(0, -CH.HANG_R, CH.HANG[2]), root, size=0.03)
        C.empty('HangPointR', c, C.V(0, CH.HANG_R, CH.HANG[2]), root, size=0.03)
    wing = C.empty(nm('Wing', q), c, C.V(*CH.HANG), root, size=0.3, kind='ARROWS')
    objs['Wing'] = wing
    wp = W.build(q)
    for key in ('Canopy', 'Lines', 'Risers'):
        objs[key] = wp[key].build(nm(key, q), c, [mats['wing']], C.V(*CH.HANG), wing)
    if q == 0:
        # the alternative to Lines for headsets: flat strips with an alpha texture (show one of the two)
        objs['LinesAlpha'] = wp['LinesAlpha'].build('LinesAlpha', c, [mats['lines_alpha']], C.V(*CH.HANG), wing)
    for sgn, side in ((-1, 'L'), (1, 'R')):
        pl = W.pulley(sgn)
        objs['Toggle' + side] = wp['Toggle' + side].build(nm('Toggle' + side, q), c, [mats['wing']], pl, wing)
        bl = wp['BrakeLine' + side].build(nm('BrakeLine' + side, q), c, [mats['wing']], pl, wing)
        bl.scale = (1, 1, W.TOGGLE_REST)
        objs['BrakeLine' + side] = bl
    return objs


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
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_yup=True, export_texcoords=True, export_normals=True, export_tangents=False,
                              export_materials='EXPORT', export_image_format='AUTO', export_cameras=False,
                              export_lights=False, export_animations=False, export_extras=False)
    return os.path.getsize(path)


def lod_objs(q):
    c = bpy.data.collections[f'Paraglider_LOD{q}']
    return list(c.all_objects)


FP_KEEP = ('Paraglider', 'Chassis', 'Prop', 'PropDisc', 'Throttle', 'FootBar', 'NoseWheel', 'NoseWheelRoll', 'WheelL', 'WheelR',
           'EyePoint', 'HangPointL', 'HangPointR', 'Wing', 'Risers', 'ToggleL', 'ToggleR', 'BrakeLineL', 'BrakeLineR')


def sidecar(counts, files):
    wn = W.numbers()
    v = lambda p: C.gltf(C.V(*p))
    u = lambda p: C.unity(C.V(*p))
    vd = lambda d: C.gltf(C.V(*d).normalized())
    ud = lambda d: C.unity(C.V(*d).normalized())
    steer = Vector(CH.STEER_DIR).normalized()
    up_axis = (-steer.x, 0.0, -steer.z)        # up the steering axis
    pulleys = {s: W.pulley(sg) for s, sg in (('L', -1), ('R', 1))}
    hang = CH.HANG
    rel = lambda bp: [round(a - b, 4) for a, b in zip(C.gltf(bp), v(hang))]
    rel_u = lambda bp: [round(a - b, 4) for a, b in zip(C.unity(bp), u(hang))]
    mass_empty = 92.0; fuel_l = 16.0; fuel_kg = round(fuel_l * 0.74, 1); wing_kg = 5.8; pilot_kg = 85.0
    data = {
        'name': 'Paraglider trike (powered paraglider, single seat)',
        'version': 1,
        'frame': {
            'units': 'metres, kilograms, degrees',
            'gltf': 'GLB files: +X = the pilot\'s left, +Y = up, +Z = forward (glTF\'s front). Origin: on the ground (tyres resting, unloaded) straight under the hang point.',
            'unity': 'After a glTF import into Unity (glTFast / UnityGLTF negate X): +X = right, +Y = up, +Z = forward. Every point below is given in both frames.',
            'pivots': 'Every moving node keeps identity rotation and has its origin on its pivot; rotate it about the axis given here (in its parent\'s frame, which for all of them is the aircraft frame or the Wing node\'s, both unrotated).',
        },
        'dimensions': {'length': 2.66, 'width_wheel_track': round(2 * CH.MAIN_AXLE[1], 3), 'width_overall': round(2 * CH.MAIN_AXLE[1] + CH.MAIN_TYRE[1], 3),
                       'height_chassis': round(CH.PROP_HUB[2] + CH.CAGE_R, 3), 'height_with_wing_inflated': round(W.CANOPY_U + 0.6, 2),
                       'wheelbase': round(CH.NOSE_AXLE[0] - CH.MAIN_AXLE[0], 3),
                       'main_tyre_diameter': CH.MAIN_TYRE[0], 'main_tyre_width': CH.MAIN_TYRE[1], 'nose_tyre_diameter': CH.NOSE_TYRE[0],
                       'prop_diameter': round(2 * CH.PROP_R, 2), 'cage_diameter': round(2 * CH.CAGE_R + 0.03, 2)},
        'eye_point': {'gltf': v(CH.EYE), 'unity': u(CH.EYE), 'note': 'seated pilot, eyes level; 0.80 m above the seat cushion'},
        'hang_point': {'gltf': v(hang), 'unity': u(hang), 'note': 'the middle of the two riser attachments; the Wing node pivots here (pendulum)',
                       'left_gltf': v((0, -CH.HANG_R, hang[2])), 'right_gltf': v((0, CH.HANG_R, hang[2])),
                       'left_unity': u((0, -CH.HANG_R, hang[2])), 'right_unity': u((0, CH.HANG_R, hang[2]))},
        'moving_parts': {
            'Wing': {'pivot_gltf': v(hang), 'pivot_unity': u(hang), 'children': ['Canopy', 'Lines', 'LinesAlpha', 'Risers', 'ToggleL', 'ToggleR', 'BrakeLineL', 'BrakeLineR'],
                     'bank_axis_gltf': [0, 0, 1], 'bank_axis_unity': [0, 0, 1], 'pitch_axis_gltf': [1, 0, 0], 'pitch_axis_unity': [1, 0, 0],
                     'limits_deg': {'bank': [-35, 35], 'pitch': [-25, 25]},
                     'sign': {'gltf': 'right-handed: +angle about +Z (forward) = right wing down; +angle about +X (left) = leading edge down',
                              'unity': 'left-handed: +angle about +Z = left wing down (use -bank for right); +angle about +X = leading edge down'},
                     'note': 'The pendulum: rotate the Wing node about the hang point. The rest pose is the trim pose: the hang line vertical, the chord at the rigging angle, 2 deg leading edge down.'},
            'Prop': {'pivot_gltf': v(CH.PROP_HUB), 'pivot_unity': u(CH.PROP_HUB), 'axis_gltf': [0, 0, 1], 'axis_unity': [0, 0, 1],
                     'turns': 'clockwise seen from the seat looking forward: glTF +angle about +Z; Unity -angle about +Z. 2400 rpm at full power after the 2.6:1 belt reduction, 900 at idle',
                     'blades': 3, 'diameter': round(2 * CH.PROP_R, 2)},
            'PropDisc': {'pivot_gltf': v(CH.PROP_HUB), 'pivot_unity': u(CH.PROP_HUB), 'axis_gltf': [0, 0, 1], 'axis_unity': [0, 0, 1],
                         'note': 'Show instead of Prop above about 600 rpm (cross-fade); spin it slowly about the same axis.'},
            'NoseWheel': {'pivot_gltf': v(CH.STEER_TOP), 'pivot_unity': u(CH.STEER_TOP), 'axis_gltf': vd(up_axis), 'axis_unity': ud(up_axis),
                          'limits_deg': [-30, 30], 'sign': {'gltf': '+angle = steer left', 'unity': '+angle = steer right'},
                          'note': 'The steering: fork, horn and the wheel (child NoseWheelRoll). The axis (up along it) is raked 20 deg back. The foot bar drives it 1:1.'},
            'NoseWheelRoll': {'pivot_gltf': v(CH.NOSE_AXLE), 'pivot_unity': u(CH.NOSE_AXLE), 'axis_gltf': [1, 0, 0], 'axis_unity': [1, 0, 0], 'radius': CH.NOSE_TYRE[0] / 2, 'sign': '+angle rolls forward in both frames'},
            'WheelL': {'pivot_gltf': v((CH.MAIN_AXLE[0], -CH.MAIN_AXLE[1], CH.MAIN_AXLE[2])), 'pivot_unity': u((CH.MAIN_AXLE[0], -CH.MAIN_AXLE[1], CH.MAIN_AXLE[2])),
                       'axis_gltf': [1, 0, 0], 'axis_unity': [1, 0, 0], 'radius': CH.MAIN_TYRE[0] / 2},
            'WheelR': {'pivot_gltf': v(CH.MAIN_AXLE), 'pivot_unity': u(CH.MAIN_AXLE), 'axis_gltf': [1, 0, 0], 'axis_unity': [1, 0, 0], 'radius': CH.MAIN_TYRE[0] / 2},
            'FootBar': {'pivot_gltf': v(CH.FOOTBAR_PIVOT), 'pivot_unity': u(CH.FOOTBAR_PIVOT), 'axis_gltf': [0, 1, 0], 'axis_unity': [0, 1, 0], 'limits_deg': [-30, 30],
                        'sign': {'gltf': '+angle = right foot forward = steer left', 'unity': '+angle = left foot forward = steer right'},
                        'note': 'Linked 1:1 to the fork like a handlebar: push the left foot forward to steer right. Give NoseWheel the same angle.'},
            'Throttle': {'pivot_gltf': v(CH.THROTTLE_PIVOT), 'pivot_unity': u(CH.THROTTLE_PIVOT), 'axis_gltf': [1, 0, 0], 'axis_unity': [1, 0, 0],
                         'travel_deg': [0, 55], 'note': 'Hand lever by the left hip. 0 = idle (lever leaning back 20 deg); +55 deg about +X swings the knob forward = full power (the same sign in glTF and Unity).'},
            'ToggleL': {'pivot_gltf': rel(pulleys['L']), 'pivot_unity': rel_u(pulleys['L']), 'pivot_in': 'Wing node',
                        'pivot_aircraft_gltf': C.gltf(pulleys['L']), 'pivot_aircraft_unity': C.unity(pulleys['L']),
                        'travel_axis_gltf': [0, -1, 0], 'travel_axis_unity': [0, -1, 0], 'travel_m': [0.0, W.TOGGLE_TRAVEL],
                        'slack_m': 0.08, 'note': 'Translate the node down by the pull (0 = hands up, trim; 0.60 = full brake, hands at the hips). The first 0.08 m is slack: no brake.'},
            'ToggleR': {'pivot_gltf': rel(pulleys['R']), 'pivot_unity': rel_u(pulleys['R']), 'pivot_in': 'Wing node',
                        'pivot_aircraft_gltf': C.gltf(pulleys['R']), 'pivot_aircraft_unity': C.unity(pulleys['R']),
                        'travel_axis_gltf': [0, -1, 0], 'travel_axis_unity': [0, -1, 0], 'travel_m': [0.0, W.TOGGLE_TRAVEL], 'slack_m': 0.08},
            'BrakeLineL': {'pivot_gltf': rel(pulleys['L']), 'pivot_in': 'Wing node', 'scale_axis': 'Y',
                           'scale': 'set local scale Y to %.2f + the toggle\'s travel (m): the mesh is 1 m of line hanging down from the pulley' % W.TOGGLE_REST},
            'Lines': {'note': 'The suspension lines as thin 3-sided prisms (PG_Wing, opaque). Sharp up close; on a headset they can alias (shimmer) at a distance.'},
            'LinesAlpha': {'pivot_gltf': v(hang), 'pivot_in': 'Wing node (same origin as Lines)', 'lod': 'LOD0 and paraglider_wing.glb only',
                           'note': 'The same lines as flat strips 8 mm wide, each turned to face the eye point, with PG_LinesAlpha: a soft opaque core in a clear strip, so the texture\'s mips fade distant lines instead of breaking them up. Show either Lines or LinesAlpha, not both. Best with alpha-to-coverage (MSAA) or alpha blending, mipmaps and anisotropic filtering on.'},
            'BrakeLineR': {'pivot_gltf': rel(pulleys['R']), 'pivot_in': 'Wing node', 'scale_axis': 'Y',
                           'scale': 'set local scale Y to %.2f + the toggle\'s travel (m)' % W.TOGGLE_REST},
        },
        'wing': dict(wn, **{'model': 'ram-air, 48 cells, reflex-leaning profile, closed tip cells and stabilos', 'lines': 'A, B, C, D rows on 12 loaded ribs a side, 3 levels of cascade; brakes 8 points a side'}),
        'mass': {'empty_kg': mass_empty, 'wing_kg': wing_kg, 'fuel_l': fuel_l, 'fuel_kg_full': fuel_kg, 'pilot_kg_design': pilot_kg,
                 'loaded_kg': round(mass_empty + wing_kg + fuel_kg + pilot_kg, 1), 'max_takeoff_kg': 230.0,
                 'note': 'empty = the trike with its engine, without the wing and fuel'},
        'engine': {'type': 'single-cylinder two-stroke, air cooled, 313 cc, electric start, 2.6:1 belt reduction', 'power_kw': 20.0, 'static_thrust_n': 900},
        'triangles': counts,
        'files': files,
        'materials': {
            'PG_Chassis': 'the trike on LOD0 and the first-person rig: a 2048 baked atlas (base colour, ORM, normal)',
            'PG_ChassisLow': 'the trike on LOD1 and LOD2: a 256 px palette (base colour, ORM, flat normal), no per-part detail',
            'PG_Glass': 'the wind deflector and the instrument glass: alpha blended, base colour alpha 0.22',
            'PG_Wing': 'canopy (top 0..0.46 V, underside 0.5..0.96 V), ribs, lines, risers, toggles, maillons; 2048 atlas; double sided',
            'PG_PropDisc': 'the spinning-propeller disc: alpha blended, double sided',
            'PG_LinesAlpha': 'the LinesAlpha strips: 64x80 RGBA, one row per line colour, alpha soft core; double sided, alpha blended (or alpha-to-coverage)',
        },
    }
    return data


def strip_lod_names(path):
    """LOD1/LOD2 files: the same node names as LOD0 (Chassis_LOD1 -> Chassis), so the game can swap them freely"""
    import struct, re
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
                             bake_anim=False, path_mode='COPY', embed_textures=True)
    return os.path.getsize(path)


def main():
    if 'build' in ARGS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.unit_settings.system = 'METRIC'
        mats = T.all_materials()
        C.save()
        lods = [int(a[3:]) for a in ARGS if a.startswith('lod')] or [0, 1, 2]
        for q in lods:
            assemble(q, mats)
            C.save()
    if 'bake' in ARGS:
        if not bpy.data.collections.get('Paraglider_LOD0'):
            bpy.ops.wm.open_mainfile(filepath=C.BLEND)
        import paraglider_bake as BK
        importlib.reload(BK)
        objs = [o for o in bpy.data.collections['Paraglider_LOD0'].all_objects
                if o.type == 'MESH' and o.data.materials and o.data.materials[0].name == 'PG_ChassisLow']
        BK.bake(objs, 'PG_Chassis', bpy.data.materials['PG_Glass'])
        C.save()
    if 'export' in ARGS:
        if not bpy.data.collections.get('Paraglider_LOD0'):
            bpy.ops.wm.open_mainfile(filepath=C.BLEND)
        os.makedirs(C.OUT, exist_ok=True)
        files = {}; counts = {}
        allobjs = []
        for q in (0, 1, 2):
            c = bpy.data.collections.get(f'Paraglider_LOD{q}')
            if not c:
                continue
            objs = list(c.all_objects)
            allobjs += objs
            counts[f'LOD{q}'] = {o.name: tris(o) for o in objs if o.type == 'MESH'}
            counts[f'LOD{q}']['total'] = sum(tris(o) for o in objs)
            p = os.path.join(C.OUT, f'paraglider_lod{q}.glb')
            files[os.path.basename(p)] = export_glb(p, objs)
            if q:
                strip_lod_names(p)
                files[os.path.basename(p)] = os.path.getsize(p)
            if q == 0:
                fp = [o for o in objs if o.name in FP_KEEP]
                counts['first_person_rig'] = sum(tris(o) for o in fp)
                p = os.path.join(C.OUT, 'paraglider_fp.glb')
                files[os.path.basename(p)] = export_glb(p, fp)
                wing = [o for o in objs if o.name in ('Paraglider', 'Wing', 'Canopy', 'Lines', 'LinesAlpha', 'Risers', 'ToggleL', 'ToggleR', 'BrakeLineL', 'BrakeLineR')]
                counts['wing'] = {o.name: tris(o) for o in wing if o.type == 'MESH'}
                p = os.path.join(C.OUT, 'paraglider_wing.glb')
                files[os.path.basename(p)] = export_glb(p, wing)
        if 'fbx' in ARGS and allobjs:
            root0 = bpy.data.objects['Paraglider']
            root0.name = 'Paraglider_LOD0'
            try:
                p = os.path.join(C.OUT, 'paraglider.fbx')
                files[os.path.basename(p)] = export_fbx(p, allobjs)
            finally:
                root0.name = 'Paraglider'
        data = sidecar(counts, files)
        with open(os.path.join(C.OUT, 'paraglider.json'), 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2)
        print(json.dumps(counts, indent=1))
        print(json.dumps(files, indent=1))


main()

# Sky Runner environment: a seabird with a looping wing-flap animation (node animation, no skin), and a sea turtle
# with a slow paddle loop. The bird's plumage is baked to one 256 px texture set; the turtle has flat materials (K_). Origin at the body centre; the head
# points toward Blender -Y (game +Z).
import bpy, json, math, os, struct
import numpy as np
import env_common as C

CAT = 'fauna'
FPS = 24


def merge_animations(path, name):
    """merge the GLB's animations into one clip called name (the exporter writes one per animated node)"""
    with open(path, 'rb') as f:
        data = f.read()
    n = struct.unpack_from('<I', data, 12)[0]
    j = json.loads(data[20:20 + n])
    merged = {'name': name, 'channels': [], 'samplers': []}
    for a in j.get('animations', []):
        off = len(merged['samplers'])
        merged['samplers'] += a['samplers']
        for ch in a['channels']:
            ch = dict(ch); ch['sampler'] += off
            merged['channels'].append(ch)
    j['animations'] = [merged]
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    rest = data[20 + n:]
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest
    with open(path, 'wb') as f:
        f.write(out)


def _key_loop(o, frames, fn):
    """fn(phase 0..1) -> (rot_euler, loc or None); keys every frame, the last equal to the first"""
    for k in range(frames + 1):
        ph = k / frames
        rot, loc = fn(ph)
        o.rotation_euler = rot
        o.keyframe_insert('rotation_euler', frame=k)
        if loc is not None:
            o.location = loc
            o.keyframe_insert('location', frame=k)


def seabird():
    name = 'seabird'
    c, root = C.asset(name, CAT)
    import env_mats as Mt
    fm = Mt.birdmat(f'{name}.plumage')
    M = [fm, fm, fm, fm]          # one plumage material, baked to a small texture set
    b = C.MB()
    b.sphere(0.1, seg=10, rings=7, scale=(0.85, 2.3, 0.9), mi=0)
    b.sphere(0.065, at=(0, -0.24, 0.05), seg=8, rings=6, mi=0)
    b.cyl(0.02, 0.003, 0.08, at=(0, -0.29, 0.045), rot=(math.pi / 2, 0, 0), seg=6, mi=3)
    b.poly([(-0.06, 0.18, 0.0), (0.06, 0.18, 0.0), (0.08, 0.34, 0.01), (-0.08, 0.34, 0.01)], mi=0)
    b.poly([(-0.08, 0.34, 0.01), (0.08, 0.34, 0.01), (0.06, 0.18, -0.005), (-0.06, 0.18, -0.005)], mi=0)
    body = b.obj(f'{name}.Body', c, M, parent=root, smooth=True, sharp=None)
    # wings: an inner panel pivoting at the shoulder and an outer panel pivoting at the wrist; thin wedge sections
    def panel(spans, mi_list):
        """spans: [(x, chord, sweep), ...] along the wing; mi_list: material per span segment"""
        p = C.MB()
        bm = p.bm
        V = []
        for x, ch, sw in spans:
            le = -0.05 + sw; te = le + ch
            V.append([bm.verts.new((x, le, 0.0)), bm.verts.new((x, (le + te) / 2 - ch * 0.15, 0.012)), bm.verts.new((x, te, 0.0))])
        for i, mi in enumerate(mi_list):
            a, b_ = V[i], V[i + 1]
            for f in (bm.faces.new((a[0], b_[0], b_[1], a[1])), bm.faces.new((a[1], b_[1], b_[2], a[2]))):
                f.material_index = mi
            bm.faces.new((a[0], a[2], b_[2], b_[0])).material_index = 0 if mi != 2 else 2
        return p
    nodes = {}
    for side, s in (('L', -1), ('R', 1)):
        p = panel([(0.0, 0.2, 0.0), (0.3, 0.17, 0.03)], [1])
        inner = p.obj(f'{name}.Wing{side}', c, M, parent=root, at=(s * 0.07, 0, 0.03), sharp=None, recalc=False)
        if s < 0:
            inner.data.transform(__import__('mathutils').Matrix.Scale(-1, 4, (1, 0, 0)))
            inner.data.flip_normals()
        q = panel([(0.0, 0.17, 0.0), (0.2, 0.12, 0.08), (0.36, 0.05, 0.16)], [1, 2])
        outer = q.obj(f'{name}.Wing{side}Tip', c, M, parent=inner, at=(s * 0.3, 0.03, 0), sharp=None, recalc=False)
        if s < 0:
            outer.data.transform(__import__('mathutils').Matrix.Scale(-1, 4, (1, 0, 0)))
            outer.data.flip_normals()
        nodes[side] = (inner, outer, s)
    # the loop: 0.5 s (12 frames at 24 fps); the outer panel lags the inner by a quarter cycle
    frames = 12
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 0, frames
    for side, (inner, outer, s) in nodes.items():
        _key_loop(inner, frames, lambda ph, s=s: ((0, -s * (math.radians(5) + math.radians(32) * math.sin(2 * math.pi * ph)), 0), None))
        _key_loop(outer, frames, lambda ph, s=s: ((0, -s * (math.radians(-4) + math.radians(22) * math.sin(2 * math.pi * ph - 1.2)), 0), None))
    _key_loop(body, frames, lambda ph: ((0, 0, 0), (0, 0, -0.025 * math.sin(2 * math.pi * ph))))
    for o in (body,) + tuple(x for v in nodes.values() for x in v[:2]):
        if o.animation_data and o.animation_data.action:
            for fc in getattr(o.animation_data.action, 'fcurves', []):
                for kp in fc.keyframe_points:
                    kp.interpolation = 'LINEAR'
    root['kind'] = 'bird'; root['flap_hz'] = FPS / frames; root['wingspan_m'] = 1.4
    sc.frame_set(0)
    for o in (body,) + tuple(x for v in nodes.values() for x in v[:2]):
        o.data.materials.clear(); o.data.materials.append(fm)
    C.bake(name, [body] + [x for v in nodes.values() for x in v[:2]], 256, ao_samples=32, ao_dist=0.15)
    r = C.ship(name, CAT, anim=True)
    merge_animations(os.path.join(C.OUT, CAT, name + '.glb'), 'Flap')
    C.save()
    return r


def turtle():
    name = 'sea_turtle'
    c, root = C.asset(name, CAT)
    shell = C.flat('K_TurtleShell', (0.16, 0.13, 0.07), rough=0.45)
    skin = C.flat('K_TurtleSkin', (0.32, 0.30, 0.22), rough=0.7)
    belly = C.flat('K_TurtleBelly', (0.62, 0.56, 0.4), rough=0.7)
    M = [shell, skin, belly]
    b = C.MB()
    vs = b.sphere(0.45, seg=14, rings=8, scale=(1.0, 1.25, 0.38), mi=0)
    for v in vs:
        if v.co.z < 0:
            v.co.z *= 0.45
            for f in v.link_faces:
                f.material_index = 2
    b.sphere(0.12, at=(0, -0.62, 0.02), seg=10, rings=6, scale=(1.0, 1.3, 0.85), mi=1)
    b.cyl(0.07, 0.03, 0.18, at=(0, 0.55, -0.01), rot=(-math.pi / 2, 0, 0), seg=6, mi=1)
    body = b.obj(f'{name}.Body', c, M, parent=root, smooth=True, sharp=None)
    flips = []
    for nm, s, y, L, w in (('FlipperFL', -1, -0.3, 0.55, 0.16), ('FlipperFR', 1, -0.3, 0.55, 0.16), ('FlipperBL', -1, 0.38, 0.22, 0.12),
                            ('FlipperBR', 1, 0.38, 0.22, 0.12)):
        f = C.MB()
        pts = [(0, 0, 0), (s * L * 0.5, 0.05, 0), (s * L, 0.18 if L > 0.3 else 0.08, 0)]
        f.tube(pts, [w * 0.5, w * 0.45, 0.02], seg=6, mi=1)
        o = f.obj(f'{name}.{nm}', c, M, parent=root, at=(s * 0.36, y, -0.02), smooth=True, sharp=None)
        o.scale = (1, 1, 0.3)
        flips.append((o, s, L > 0.3))
    frames = 48    # 2 s stroke
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 0, frames
    for o, s, front in flips:
        amp = math.radians(28 if front else 10)
        _key_loop(o, frames, lambda ph, s=s, amp=amp, front=front: ((0, -s * amp * math.sin(2 * math.pi * ph + (0 if front else 1.5)),
                                                                     s * (math.radians(10) * math.cos(2 * math.pi * ph) if front else 0)), None))
    root['kind'] = 'turtle'
    r = C.ship(name, CAT, anim=True)
    merge_animations(os.path.join(C.OUT, CAT, name + '.glb'), 'Swim')
    C.save()
    return r


ALL = [seabird, turtle]

# Sky Runner environment: landmarks: a shipwreck on a reef, an overgrown aircraft wreck, a ruined concrete outpost
# (no insignia), a waterfall rock face and a stone ruin. Fronts face Blender -Y (game +Z). The shipwreck and the
# waterfall pool have their origin on the waterline; the others stand on the ground.
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix, Euler
import env_common as C
import env_mats as Mt
import env_asset as A
from env_boats import hull
from env_rocks import rock_mesh

CAT = 'landmarks'


def lib(name, keys, **over):
    M = Mt.lib(name, keys, **over)
    return M, {k: i for i, k in enumerate(M)}


def _xf(o, rot=(0, 0, 0), at=(0, 0, 0)):
    o.data.transform(Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4())


def shipwreck():
    name = 'shipwreck'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['hull_black', 'rust', 'deck_grey', 'steel_dark', 'coral', 'paint_white'],
               hull_black=dict(rust=0.55, ground=-1.5, splash=0.0), deck_grey=dict(rust=0.5, grime=1.0), paint_white=dict(rust=0.6, grime=1.0))
    mb = C.MB()
    L, B = 34.0, 8.0
    hull(mb, L, B, 2.6, 2.2, I['hull_black'], I['rust'], I['deck_grey'], sheer=1.0, transom=0.8, vee=0.4, n=22)
    # stern house, broken and rusted; a toppled mast; a gash in the side
    mb.box((6.0, 5.0, 2.6), at=(0, L / 2 - 5.5, 2.2 + 1.3), mi=I['paint_white'])
    mb.box((4.5, 3.5, 2.0), at=(0.4, L / 2 - 6.0, 4.8 + 0.9), rot=(0, 0.08, 0), mi=I['rust'])
    mb.box((1.4, 1.6, 2.4), at=(0, L / 2 - 2.6, 3.5), mi=I['rust'])
    mb.box((5.5, 7.0, 0.8), at=(0, -4.0, 2.6), mi=I['rust'])
    mb.cyl(0.25, 0.18, 9.0, at=(0, -L / 2 + 6.0, 2.2), rot=(0.9, 0.3, 0), seg=8, mi=I['steel_dark'])
    mb.box((0.15, 3.5, 1.4), at=(B / 2 - 0.2, 2.0, 0.6), rot=(0, 0, 0.05), mi=I['steel_dark'])
    body = mb.obj(f'{name}.Hull', c, list(M.values()), parent=root, sharp=40)
    # aground: bow up, listing to port, sunk so the waterline sits along the hull
    _xf(body, rot=(math.radians(-6), math.radians(-14), math.radians(8)), at=(0, 0, -1.2))
    # the reef: coral-crusted rock humps round the hull, mostly under water
    parts = [body]
    for k, (sz, at) in enumerate([((14, 9, 3.2), (-2, -12, -3.4)), ((10, 8, 2.6), (6, 6, -3.0)), ((12, 7, 2.4), (-6, 8, -2.9)), ((7, 6, 2.8), (5, -6, -3.0))]):
        r = rock_mesh(f'{name}.reef{k}', c, root, sz, 40 + k, planes=4, rough=0.14, facet=0.3, sub=4, sink=0.0)
        r.data.materials.append(M['coral'])
        C.decimate(r, 500)
        _xf(r, at=at)
        parts.append(r)
    root['kind'] = 'wreck'; root['waterline'] = 0.0
    return A.finish(name, CAT, [(name, parts, 1024)], lod1_target=450)


def aircraft_wreck():
    """an old high-wing transport (original design) bellied in, one wing broken off, overgrown with creepers"""
    name = 'aircraft_wreck'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['alu_old', 'paint_green', 'rust', 'glass', 'rubber', 'moss_stone', 'steel_dark'],
               paint_green=dict(wear=0.9, rust=0.5, grime=1.0), alu_old=dict(grime=1.0))
    mb = C.MB()
    # fuselage: lofted circular sections along -Y (nose) .. +Y (tail)
    st = [(-8.0, 0.25, 1.1), (-7.4, 0.9, 1.15), (-6.0, 1.35, 1.2), (-2.0, 1.45, 1.2), (3.0, 1.35, 1.3), (6.0, 0.9, 1.6), (8.5, 0.35, 2.0)]
    rings = []
    seg = 14
    bm = mb.bm
    for y, r, zc in st:
        rings.append([bm.verts.new((r * math.cos(a), y, zc + r * math.sin(a) * 1.05)) for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
    for i in range(len(rings) - 1):
        for k in range(seg):
            f = bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))
            f.material_index = I['paint_green']
    f = bm.faces.new(rings[0][::-1]); f.material_index = I['alu_old']
    f = bm.faces.new(rings[-1]); f.material_index = I['alu_old']
    # cockpit glazing, cargo door hole, wing (left intact, right a stub), struts, tail, engines
    for s in (-1, 1):
        mb.box((0.05, 1.2, 0.5), at=(s * 1.0, -6.6, 2.05), rot=(0, s * 0.5, 0), mi=I['glass'])
    mb.box((0.06, 1.8, 1.6), at=(1.42, 1.0, 1.1), mi=I['steel_dark'])
    mb.box((11.0, 2.6, 0.28), at=(-6.4, -2.6, 2.75), rot=(0, -0.06, 0), mi=I['paint_green'])
    mb.box((2.2, 2.6, 0.28), at=(1.9, -2.6, 2.75), mi=I['paint_green'])
    mb.box((4.6, 2.2, 0.22), at=(6.0, 4.5, 0.25), rot=(0.1, -0.15, 0.7), mi=I['paint_green'])     # the torn-off panel
    mb.tube([(-1.3, -2.4, 0.6), (-5.5, -2.4, 2.6)], [0.06, 0.06], seg=6, mi=I['steel_dark'])
    mb.cyl(0.65, 0.55, 2.6, at=(-3.8, -4.6, 2.6), rot=(math.pi / 2, 0, 0), seg=12, mi=I['paint_green'])
    mb.cyl(0.6, 0.6, 0.1, at=(-3.8, -4.6, 2.6), rot=(math.pi / 2, 0, 0), seg=12, mi=I['steel_dark'])
    mb.cyl(0.6, 0.4, 1.6, at=(2.4, -4.2, 0.45), rot=(math.pi / 2 - 0.3, 0.4, 0), seg=12, mi=I['rust'])
    mb.box((0.18, 2.6, 2.8), at=(0, 7.8, 3.2), rot=(0.25, 0, 0), mi=I['paint_green'])
    mb.box((6.0, 1.6, 0.12), at=(0, 8.2, 2.3), mi=I['paint_green'])
    for s in (-1, 1):
        mb.box((0.04, 0.9, 0.6), at=(s * 0.4, -8.3, 1.1), rot=(0, 0, s * 0.6 + 0.3), mi=I['steel_dark'])
    # creepers: thick moss-covered vines draped over the hull and wing
    rng = np.random.default_rng(9)
    for k in range(14):
        y = rng.uniform(-6, 7); s = rng.choice([-1, 1])
        zc = 1.2 + (0.3 if y > 3 else 0)
        pts = []
        for a in np.linspace(-0.3, math.pi * 0.95, 9):
            r = 1.48 + 0.08 * rng.random()
            pts.append((s * r * math.cos(a), y + 0.25 * math.sin(a * 3 + k), zc + r * math.sin(a)))
        pts.append((pts[-1][0] - s * 0.4, y, 0.0))
        mb.tube(pts, [0.07 + 0.03 * rng.random()] * len(pts), seg=5, mi=I['moss_stone'])
    for k in range(8):
        x = rng.uniform(-11, -1); y = rng.uniform(-3.8, -1.4)
        mb.sphere(0.5 + 0.4 * rng.random(), at=(x, y, 2.9), seg=8, rings=4, mi=I['moss_stone'], scale=(1.4, 1.0, 0.45))
    body = mb.obj(f'{name}.Wreck', c, list(M.values()), parent=root, sharp=40)
    _xf(body, rot=(math.radians(-3), math.radians(-5), math.radians(20)), at=(0, 0, -0.35))
    root['kind'] = 'wreck'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=450)


def bunker():
    """a ruined coastal outpost: a hexagonal concrete pillbox with firing slits, a collapsed roof corner, a blast wall"""
    name = 'bunker'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['concrete_old', 'moss_stone', 'steel_dark', 'rust', 'blocks'], concrete_old=dict(grime=1.0))
    mb = C.MB()
    R, H, T = 3.6, 2.4, 0.5
    n = 6
    for k in range(n):
        a0 = 2 * math.pi * k / n; a1 = 2 * math.pi * (k + 1) / n
        p0 = Vector((R * math.cos(a0), R * math.sin(a0), 0)); p1 = Vector((R * math.cos(a1), R * math.sin(a1), 0))
        mid = (p0 + p1) / 2; L = (p1 - p0).length; ang = math.atan2(p1.y - p0.y, p1.x - p0.x)
        if k == 4:    # the doorway side
            for t in (-0.33, 0.33):
                q = mid + (p1 - p0) * t
                mb.box((L * 0.34, T, H), at=(q.x, q.y, H / 2), rot=(0, 0, ang), mi=I['concrete_old'])
            continue
        mb.box((L + 0.3, T, 1.0), at=(mid.x, mid.y, 0.5), rot=(0, 0, ang), mi=I['concrete_old'])
        mb.box((L + 0.3, T, H - 1.45), at=(mid.x, mid.y, 1.45 + (H - 1.45) / 2), rot=(0, 0, ang), mi=I['concrete_old'])
        for t in (-0.42, 0.42):
            q = mid + (p1 - p0) * t
            mb.box((L * 0.16, T, 0.45), at=(q.x, q.y, 1.22), rot=(0, 0, ang), mi=I['concrete_old'])
        mb.box((L * 0.5, 0.06, 0.4), at=(mid.x * 0.9, mid.y * 0.9, 1.22), rot=(0, 0, ang), mi=I['steel_dark'])
    # roof slab with one corner fallen in
    rs = mb.cyl(R + 0.6, R + 0.6, 0.45, at=(0, 0, H), seg=6, mi=I['concrete_old'])
    for v in rs:
        if v.co.x > 1.5 and v.co.y > 1.0:
            v.co.z -= 1.4
    mb.box((2.6, 1.8, 0.4), at=(2.2, 1.6, 0.55), rot=(0.4, -0.5, 0.3), mi=I['concrete_old'])
    for k in range(5):
        mb.box((0.6, 0.5, 0.4), at=(2.8 + 0.3 * k, 2.5 - 0.4 * k, 0.2), rot=(0.2 * k, 0.3, k), mi=I['concrete_old'])
    for k in range(4):
        mb.box((0.02 + 0.01 * k, 0.02, 1.6), at=(2.4 + 0.2 * k, 1.8, 1.9), rot=(0.4 * k, 0.6, 0), mi=I['rust'])
    # blast wall before the door and sandbag-like block courses
    mb.box((3.2, 0.5, 1.6), at=(-1.0, -R - 2.2, 0.8), rot=(0, 0, -0.1), mi=I['concrete_old'])
    for k in range(9):
        a = math.radians(200 + k * 14)
        mb.box((0.7, 0.4, 0.3), at=((R + 1.6) * math.cos(a), (R + 1.6) * math.sin(a), 0.15 + 0.3 * (k % 2)), rot=(0, 0, a + math.pi / 2), mi=I['blocks'])
    # moss on the roof
    rng = np.random.default_rng(3)
    for k in range(10):
        a = rng.uniform(0, 2 * math.pi); r = rng.uniform(0, R)
        if r * math.cos(a) > 1.5 and r * math.sin(a) > 1.0:
            continue
        mb.sphere(0.6 + 0.5 * rng.random(), at=(r * math.cos(a), r * math.sin(a), H + 0.45), seg=8, rings=4, mi=I['moss_stone'], scale=(1.2, 1.0, 0.18))
    body = mb.obj(f'{name}.Bunker', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'ruin'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=350)


def waterfall():
    """a basalt rock face 26 m high with a notch; the falling water and the pool are separate nodes (Water, Pool)
    with UVs running down the fall, so the game can scroll a foam texture; LOD1 keeps them."""
    name = 'waterfall'
    c, root = C.asset(name, CAT)
    rm = Mt.rockmat(f'{name}.rock', 'basalt', moss=0.9)
    parts = []
    for k, (sz, at, seed) in enumerate([((15, 11, 27), (-7.2, 1.0, 0), 61), ((15, 11, 25), (7.4, 1.5, 0), 62), ((12, 9, 21), (0, 4.0, 0), 63),
                                         ((12, 10, 16), (-17, 3.0, 0), 66), ((11, 10, 14), (17, 3.5, 0), 67),
                                         ((7, 5, 5), (-5, -6, -1), 64), ((6, 5, 4), (6, -7, -1), 65)]):
        o = rock_mesh(f'{name}.p{k}', c, root, sz, seed, planes=18, rough=0.2, facet=0.95, strata=0.03, shape='cube', sink=0.5, flat_top=True)
        o.data.materials.append(rm)
        _xf(o, at=at)
        parts.append(o)
    rock = C.join(parts, f'{name}.Rock')
    C.decimate(rock, 4200)
    rock.data.set_sharp_from_angle(angle=math.radians(45))
    # water: a curved sheet from the lip (z 18) down into the pool, UV v = metres down the fall / 4
    water = C.texset('K_Waterfall', 'waterfall', alpha_clip=False, double=True)
    nt = water.node_tree
    tb = next(n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image and 'color' in n.image.name)
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    nt.links.new(tb.outputs['Alpha'], bs.inputs['Alpha'])
    tb.image.alpha_mode = 'STRAIGHT'
    water.surface_render_method = 'BLENDED'      # exported as alphaMode BLEND
    pool = C.flat('K_Pool', (0.05, 0.16, 0.16), rough=0.05, alpha=0.9)
    V = []; UV = []; F = []
    nu, nv = 6, 12
    for j in range(nv + 1):
        t = j / nv
        z = 18.2 * (1 - t) + 0.2 * t
        y = -4.2 - 2.2 * t ** 1.6
        w = 2.4 + 1.4 * t
        for i in range(nu + 1):
            u = i / nu
            V.append(((u - 0.5) * w, y - 0.3 * math.sin(u * math.pi), z))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            F.append((a, a + nu + 1, a + nu + 2, a + 1))
            for (ii, jj) in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)):
                UV.append((ii / nu * (2.4 + 1.4 * jj / nv) / 4.0, -jj / nv * 18.0 / 8.0))
    wo = C.mesh_obj(f'{name}.Water', V, F, c, parent=root, uv=UV, mats=[water], smooth=True)
    pv = [(7.5 * math.cos(a), -8.5 + 5.0 * math.sin(a), 0.0) for a in np.linspace(0, 2 * math.pi, 20, endpoint=False)]
    po = C.mesh_obj(f'{name}.Pool', pv, [tuple(range(20))], c, parent=root, uv=[(p[0] / 4, p[1] / 4) for p in pv], mats=[pool])
    root['kind'] = 'waterfall'; root['lip_height_m'] = 18.2
    log = {'bake': C.bake(name, [rock], 1024)}
    log['lod1'] = A.lod1(name, 500)
    log['ship'] = C.ship(name, CAT, quality=80)
    C.save()
    return log


def stone_ruin():
    """a ruined stone chapel or fort: broken walls with an arch, column stumps, fallen blocks, overgrown floor"""
    name = 'stone_ruin'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['stone', 'moss_stone', 'blocks'], stone=dict(grime=1.0))
    rng = np.random.default_rng(12)
    mb = C.MB()
    W, D, T = 10.0, 14.0, 0.8

    def wall(x0, y0, x1, y1, hmax, seed):
        r = np.random.default_rng(seed)
        L = math.hypot(x1 - x0, y1 - y0); ang = math.atan2(y1 - y0, x1 - x0)
        n = max(2, int(L / 1.2))
        for k in range(n):
            t = (k + 0.5) / n
            h = max(0.4, hmax * (0.35 + 0.65 * math.sin(math.pi * (t * 0.8 + 0.1 * r.random())) ** 0.6) + r.normal(0, 0.4))
            x = x0 + (x1 - x0) * t; y = y0 + (y1 - y0) * t
            mb.box((L / n + 0.02, T, h), at=(x, y, h / 2 - 0.1), rot=(0, 0, ang), mi=I['stone'])
            # ragged top: a couple of stones
            for j in range(r.integers(0, 3)):
                mb.box((0.5, T * 0.8, 0.35), at=(x + r.normal(0, 0.3) * math.cos(ang), y + r.normal(0, 0.3) * math.sin(ang), h - 0.1 + 0.17),
                       rot=(0, 0, ang + r.normal(0, 0.1)), mi=I['stone'])
    wall(-W / 2, D / 2, W / 2, D / 2, 5.5, 1)              # back wall, tallest
    wall(-W / 2, -D / 2 + 2.5, -W / 2, D / 2, 3.8, 2)      # left wall
    wall(W / 2, 1.5, W / 2, D / 2, 4.2, 3)                 # right wall, broken short
    # front wall with a standing arch
    for s in (-1, 1):
        mb.box((3.2, T, 4.2 if s < 0 else 2.6), at=(s * 3.4, -D / 2, (4.2 if s < 0 else 2.6) / 2 - 0.1), mi=I['stone'])
        mb.box((0.9, T, 3.0), at=(s * 1.4, -D / 2, 1.4), mi=I['stone'])
    n = 9
    for k in range(n):
        a0 = math.pi * k / n; a1 = math.pi * (k + 1) / n
        am = (a0 + a1) / 2
        mb.box((0.95, T, 0.55), at=(1.4 * math.cos(am), -D / 2, 2.9 + 1.4 * math.sin(am)), rot=(0, -(am - math.pi / 2), 0), mi=I['stone'])
    # column stumps down the nave
    for y in (-3.0, 0.5, 4.0):
        for s in (-1, 1):
            h = rng.uniform(0.6, 3.2)
            mb.cyl(0.42, 0.38, h, at=(s * 2.4, y, -0.05), seg=10, mi=I['stone'])
            mb.box((1.0, 1.0, 0.25), at=(s * 2.4, y, 0.0), mi=I['stone'])
    # fallen blocks and a toppled column drum
    for k in range(16):
        x = rng.uniform(-W / 2 - 2, W / 2 + 2); y = rng.uniform(-D / 2 - 2, D / 2 + 1)
        mb.box((rng.uniform(0.4, 0.9), rng.uniform(0.3, 0.6), rng.uniform(0.25, 0.45)), at=(x, y, 0.12), rot=tuple(rng.normal(0, 0.25, 2)) + (rng.uniform(0, 3),), mi=I['stone'])
    mb.cyl(0.4, 0.4, 1.6, at=(4.5, -5.5, 0.38), rot=(math.pi / 2, 0, 0.6), seg=10, mi=I['stone'])
    # moss on wall tops and a few low cushions on the floor
    for k in range(12):
        mb.sphere(0.5 + 0.5 * rng.random(), at=(rng.uniform(-W / 2, W / 2), rng.uniform(-D / 2, D / 2), 0.0), seg=8, rings=4, mi=I['moss_stone'], scale=(1.5, 1.2, 0.2))
    mb.box((W - 1.4, D - 1.0, 0.12), at=(0, 0.2, -0.02), mi=I['blocks'])
    body = mb.obj(f'{name}.Ruin', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'ruin'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=450)


ALL = [shipwreck, aircraft_wreck, bunker, waterfall, stone_ruin]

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


def _hull_section(mb, L, B, T, F, I, keep, cut, rng, n=26, m=7):
    """one broken-off section of a double-skinned hull: outer plating, an inner skin facing inward (seen through the
    break), the deck and its underside; keep = 'bow' (y < cut) or 'stern' (y > cut); the torn edge is jagged"""
    bm = mb.bm
    n0 = len(bm.faces)
    hull(mb, L, B, T, F, I['hull'], I['bottom'], I['deck'], sheer=1.0, transom=0.8, vee=0.4, n=n, m=m)
    bm.faces.ensure_lookup_table()
    outer = [bm.faces[k] for k in range(n0, len(bm.faces))]
    # hull() leaves the deck facing down and relies on a normal recalculation; the wreck is open, so fix it here
    for f in outer:
        f.normal_update()
        if f.material_index == I['deck'] and f.normal.z < 0:
            f.normal_flip()
        elif len(f.verts) > 4 and f.normal.y < 0:      # the transom faces aft (+Y)
            f.normal_flip()
    dup = bmesh.ops.duplicate(bm, geom=outer)
    inner_f = [g for g in dup['geom'] if isinstance(g, bmesh.types.BMFace)]
    inner_v = [g for g in dup['geom'] if isinstance(g, bmesh.types.BMVert)]
    for v in inner_v:
        v.co.x *= 0.975; v.co.z = v.co.z * 0.985 - 0.06
    bmesh.ops.reverse_faces(bm, faces=inner_f)
    for f in inner_f:
        f.material_index = I['inner']
    geom = list({v for f in outer + inner_f for v in f.verts}) + list({e for f in outer + inner_f for e in f.edges}) + outer + inner_f
    r = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, cut, 0), plane_no=(0, 1, 0), clear_outer=(keep == 'bow'), clear_inner=(keep == 'stern'))
    # tear the cut: push the new edge verts in and out along the hull so the plating looks ripped
    for v in r['geom_cut']:
        if isinstance(v, bmesh.types.BMVert):
            k = rng.normal(0, 0.45)
            v.co.y += (-abs(k) if keep == 'bow' else abs(k))
            v.co.z += rng.normal(0, 0.08)


def shipwreck():
    """a 34 m coaster broken in two on a reef: the bow section tilted up and listing, the stern settled deeper with
    the wheelhouse (windows smashed), funnel, davits and bent rails; rust runs, flaking paint, barnacles and weed at
    the waterline. Origin on the waterline."""
    name = 'shipwreck'
    c, root = C.asset(name, CAT)
    M = {
        'hull': Mt.wreckmat(f'{name}.hull', '#23272a', rust=0.55, flakes=0.6, streaks=0.9),
        'bottom': Mt.wreckmat(f'{name}.bottom', '#6b2a1c', rust=0.7, flakes=0.5, streaks=0.4),
        'deck': Mt.wreckmat(f'{name}.deck', '#5d5f5a', rust=0.85, flakes=0.7, streaks=0.3),
        'inner': Mt.wreckmat(f'{name}.inner', '#3c2a1e', rust=0.95, flakes=0.3, streaks=0.5),
        'house': Mt.wreckmat(f'{name}.house', '#d4d0c4', rust=0.45, flakes=0.8, streaks=1.0),
        'steel': Mt.wreckmat(f'{name}.steel', '#3a3c3c', rust=0.8, flakes=0.5, streaks=0.6),
        'funnel': Mt.wreckmat(f'{name}.funnel', '#8c2a1e', rust=0.6, flakes=0.7, streaks=0.9),
        'dark': Mt.pmat(f'{name}.dark', col='#0d0b09', rough=0.9, grime=0.0, splash=0.0),
        'coral': Mt.pmat(f'{name}.coral', **dict(Mt.LIB['coral'], wear=0.5, wear_col='#4f5c2a')),
    }
    mats_ = list(M.values()); I = {k: i for i, k in enumerate(M)}
    rng = np.random.default_rng(17)
    L, B, T, F = 34.0, 8.0, 2.6, 2.2
    # stern section: superstructure, funnel, davits
    ms = C.MB()
    _hull_section(ms, L, B, T, F, I, 'stern', 0.8, rng)
    import env_arch as AR
    hw = AR.Wall((-3.0, L / 2 - 8.0), (3.0, L / 2 - 8.0))
    zt = F + 0.6
    walls = [AR.Wall((-3.0, L / 2 - 8.0), (3.0, L / 2 - 8.0)), AR.Wall((3.0, L / 2 - 8.0), (3.0, L / 2 - 3.0)),
             AR.Wall((3.0, L / 2 - 3.0), (-3.0, L / 2 - 3.0)), AR.Wall((-3.0, L / 2 - 3.0), (-3.0, L / 2 - 8.0))]
    port = dict(kind='win', w=0.5, h=0.5, z=zt + 1.0, frame=I['steel'], glass=I['dark'], sill_mi=I['steel'], rev=0.08, mullion=False)
    for k, Wl in enumerate(walls):
        ops = [dict(port, u=u) for u in np.arange(1.2, Wl.L - 0.6, 2.4)]
        if k == 0:
            ops.append(dict(kind='door', u=Wl.L / 2, z=zt, w=0.8, h=1.9, frame=I['steel'], leaf=I['dark'], handle=I['steel'], sill_mi=I['steel'], rev=0.08))
            ops = [o for o in ops if abs(o['u'] - Wl.L / 2) > 0.9]
        AR.wall(ms, Wl, zt - 0.6, zt + 2.4, I['house'], ops)
    ms.box((6.3, 5.3, 0.12), at=(0, L / 2 - 5.5, zt + 2.45), mi=I['house'])
    # wheelhouse on top, front windows smashed out
    wh = [AR.Wall((-2.2, L / 2 - 7.2), (2.2, L / 2 - 7.2)), AR.Wall((2.2, L / 2 - 7.2), (2.2, L / 2 - 4.4)),
          AR.Wall((2.2, L / 2 - 4.4), (-2.2, L / 2 - 4.4)), AR.Wall((-2.2, L / 2 - 4.4), (-2.2, L / 2 - 7.2))]
    win = dict(kind='win', w=0.8, h=0.75, z=zt + 3.5, frame=I['steel'], glass=I['dark'], sill_mi=I['steel'], rev=0.06, mullion=False)
    for k, Wl in enumerate(wh):
        AR.wall(ms, Wl, zt + 2.5, zt + 4.6, I['house'], [dict(win, u=u) for u in np.arange(0.7, Wl.L - 0.4, 1.2 if k % 2 == 0 else 1.4)])
    ms.box((4.9, 3.3, 0.14), at=(0, L / 2 - 5.8, zt + 4.66), rot=(0.03, 0.05, 0), mi=I['house'])
    # the roof is caved in on one corner
    ms.box((2.0, 1.6, 0.1), at=(1.3, L / 2 - 6.6, zt + 4.3), rot=(0.4, -0.3, 0.1), mi=I['steel'])
    # funnel, tilted, with a rusted cap
    ms.cyl(0.75, 0.62, 3.2, at=(0, L / 2 - 2.0, zt + 2.4), rot=(0.12, 0.05, 0), seg=14, mi=I['funnel'])
    ms.cyl(0.66, 0.66, 0.12, at=(0, L / 2 - 1.62, zt + 5.55), rot=(0.12, 0.05, 0), seg=14, mi=I['dark'])
    # davits (one bent over), a vent, bollards
    for s_, bend in ((-1, 0.0), (1, 0.9)):
        for y in (L / 2 - 7.5, L / 2 - 3.5):
            ms.tube([(s_ * 3.3, y, zt), (s_ * 3.4, y, zt + 1.6), (s_ * (3.6 + bend), y, zt + 2.2 - bend * 0.8)], [0.07] * 3, seg=6, mi=I['steel'])
    for y in (L / 2 - 1.0, L / 2 - 9.5):
        for s_ in (-1, 1):
            ms.cyl(0.14, 0.14, 0.45, at=(s_ * 2.6, y, F + 0.05), seg=8, mi=I['steel'])
    ms.tube([(-1.8, L / 2 - 9.0, F), (-1.8, L / 2 - 9.0, F + 1.4), (-1.8, L / 2 - 9.4, F + 1.7)], [0.18, 0.18, 0.2], seg=8, mi=I['steel'])
    # rails along the stern deck, some posts missing and the rail sagging
    for s_ in (-1, 1):
        ys = [y for y in np.arange(1.5, L / 2 - 0.8, 1.6) if rng.random() > 0.2]
        for y in ys:
            ms.box((0.05, 0.05, 1.0), at=(s_ * (B / 2 * (0.82 + 0.18 * min(1, (L / 2 - y) / 6)) - 0.1), y, F + 0.5), rot=(rng.normal(0, 0.1), rng.normal(0, 0.1), 0), mi=I['steel'])
        pts = [(s_ * (B / 2 - 0.12), y, F + 1.0 - (0.35 if 6 < y < 10 else 0.0)) for y in np.arange(1.5, L / 2 - 0.8, 2.0)]
        ms.tube(pts, [0.03] * len(pts), seg=5, mi=I['steel'])
    # exposed frames at the break
    for y in (1.0, 1.6):
        prof = [(x, y, z) for x, z in ((-3.7, 2.0), (-3.6, 0.6), (-2.8, -1.2), (0, -2.2), (2.8, -1.2), (3.6, 0.6), (3.7, 2.0))]
        ms.tube(prof, [0.06] * len(prof), seg=4, mi=I['inner'])
    stern = ms.obj(f'{name}._stern', c, mats_, sharp=40, recalc=False)
    stern.data.transform(Matrix.Translation((0, 0.6, -1.9)) @ Euler((math.radians(1.5), math.radians(-17), math.radians(6))).to_matrix().to_4x4())
    # bow section: the forecastle, a cargo hatch with its cover gone, the foremast fallen across the deck
    mbw = C.MB()
    _hull_section(mbw, L, B, T, F, I, 'bow', -0.6, rng)
    mbw.box((5.6, 4.6, 1.3), at=(0, -L / 2 + 4.0, F + 0.95), mi=I['house'])
    for s_ in (-1, 1):
        mbw.box((0.25, 8.0, 0.8), at=(s_ * 2.6, -6.0, F + 0.4), mi=I['steel'])
    for y in (-10.1, -1.9):
        mbw.box((5.45, 0.25, 0.8), at=(0, y, F + 0.4), mi=I['steel'])
    mbw.box((5.0, 7.7, 0.05), at=(0, -6.0, F + 0.1), mi=I['dark'])
    mbw.box((2.4, 1.6, 0.06), at=(1.0, -8.2, F + 0.75), rot=(0.5, 0.2, 0.3), mi=I['steel'])
    mbw.cyl(0.22, 0.14, 9.0, at=(0.4, -L / 2 + 7.5, F + 0.5), rot=(1.25, 0.3, -0.2), seg=8, mi=I['steel'])
    mbw.tube([(0.4, -L / 2 + 7.5, F + 3.0), (-2.5, -L / 2 + 9.0, F + 1.5), (-3.6, -L / 2 + 9.5, F - 0.3)], [0.03] * 3, seg=4, mi=I['steel'])
    for s_ in (-1, 1):
        pts = [(s_ * (B / 2 * max(0.15, min(1, (y + L / 2) / 8)) - 0.12), y, F + 1.0 + 0.6 * max(0, (-y - 8) / 9)) for y in np.arange(-L / 2 + 1.5, -1.5, 2.0)]
        ms_pts = pts
        mbw.tube(ms_pts, [0.03] * len(ms_pts), seg=5, mi=I['steel'])
        for p_ in ms_pts[::1]:
            mbw.box((0.05, 0.05, 1.0), at=(p_[0], p_[1], p_[2] - 0.5), mi=I['steel'])
    for y in (-1.0, -1.6):
        prof = [(x, y, z) for x, z in ((-3.7, 2.0), (-3.6, 0.6), (-2.8, -1.2), (0, -2.2), (2.8, -1.2), (3.6, 0.6), (3.7, 2.0))]
        mbw.tube(prof, [0.06] * len(prof), seg=4, mi=I['inner'])
    bow = mbw.obj(f'{name}._bow', c, mats_, sharp=40, recalc=False)
    bow.data.transform(Matrix.Translation((0.3, -1.6, -0.6)) @ Euler((math.radians(-9), math.radians(-11), math.radians(-9))).to_matrix().to_4x4())
    body = C.join([stern, bow], f'{name}.Hull')
    body.parent = root
    # the reef: coral-crusted humps round the hull, mostly under water
    parts = [body]
    for k, (sz, at) in enumerate([((14, 9, 3.2), (-2, -12, -3.4)), ((10, 8, 2.6), (6, 6, -3.0)), ((12, 7, 2.4), (-6, 8, -2.9)), ((7, 6, 2.8), (5, -6, -3.0))]):
        r = rock_mesh(f'{name}.reef{k}', c, root, sz, 40 + k, planes=4, rough=0.14, facet=0.3, sub=4, sink=0.0)
        r.data.materials.append(M['coral'])
        C.decimate(r, 260)
        _xf(r, at=at)
        parts.append(r)
    root['kind'] = 'wreck'; root['waterline'] = 0.0
    return A.finish(name, CAT, [(name, parts, 2048, dict(drip=0.6))], lod1_target=700)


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


def _cliff_face(nx=560, ns=420, seed=61):
    """the waterfall's rock as one dense sheet: for each x a profile runs up the face (y = depth into the cliff) and
    back over the top. The face is stacked basalt: horizontal flows 0.8-1.6 m thick with ledges and undercut joints,
    vertical column joints, blocks fallen out; a notch in the middle down to the lip (18.2 m) where the river leaves
    its channel. Returns (V, F) arrays."""
    from env_rocks import fbm, vnoise, voronoi_edge, _sstep
    xs = np.linspace(-24.0, 24.0, nx)
    Hmax, back = 27.0, 11.0
    S = np.linspace(0.0, 1.0, ns)
    X, Sg = np.meshgrid(xs, S)            # (ns, nx)
    x = X.ravel(); sg = Sg.ravel()
    rng = np.random.default_rng(seed)
    # crest height along x: a notch to the lip in the middle, uneven shoulders, falling away at the wings
    ax = np.abs(x)
    notch = _sstep(2.4, 6.0, ax)
    pts = np.stack([x * 0.15, np.zeros_like(x), np.zeros_like(x)], -1)
    top = 18.2 + (24.5 - 18.2) * notch + fbm(pts + 3.1, 4, seed) * 3.0 * notch
    top = top - (top - 1.2) * _sstep(13.0, 23.5, ax) ** 1.3
    zb = -1.5
    # arc length split: the face takes the first part of s, the top surface the rest
    face_frac = (top - zb) / (top - zb + back)
    on_face = sg <= face_frac
    z = np.where(on_face, zb + sg / np.maximum(face_frac, 1e-3) * (top - zb), top)
    yb = np.where(on_face, 0.0, (sg - face_frac) / np.maximum(1 - face_frac, 1e-3) * back)
    # base plan of the face: a shallow amphitheatre round the pool, wings swinging forward
    y0 = -4.0 + 0.012 * x * x * (1 - _sstep(18, 24, ax)) * 0 - 4.5 * _sstep(8, 22, ax) * (1 - 0.0)
    y0 = -3.6 - 0.0 * x + (-4.0) * _sstep(9.0, 21.0, ax) + 2.5 * _sstep(21.0, 24.0, ax)
    q = np.stack([x, z, np.zeros_like(x)], -1)
    # flows: layer boundaries wander; each layer's face sits a little forward or back; ledges at the tops
    zw = z + fbm(np.stack([x * 0.06, z * 0.02, np.full_like(x, 5.0)], -1), 3, seed + 1) * 2.0
    layer = 1.25
    li = np.floor(zw / layer); fr = zw / layer - li
    lay_off = (vnoise(np.stack([li * 1.7, x * 0.04, np.full_like(x, 2.0)], -1), seed + 2) - 0.5) * 1.6
    undercut = (1 - _sstep(0.0, 0.22, fr)) * 0.55          # recess at the base of each flow
    ledge = _sstep(0.82, 0.97, fr) * 0.35                  # lip at the top of each flow
    # columns: vertical joints every 1-2 m, wobbling; each column stands slightly proud or recessed
    qc = np.stack([x * 0.75 + fbm(q * 0.15, 3, seed + 3) * 0.8, z * 0.08, li * 0.37], -1)
    e = voronoi_edge(qc, seed + 4)
    joint = (1 - _sstep(0.0, 0.08, e)) * 0.35
    col = (vnoise(np.floor(qc) + 0.5, seed + 5) - 0.5) * 0.7
    rough = fbm(q * 0.9, 5, seed + 6) * 0.45 + fbm(q * 4.0, 3, seed + 7) * 0.1
    # fallen blocks: some patches pushed deep, leaving overhangs
    hole = _sstep(0.72, 0.8, vnoise(np.stack([x * 0.25, z * 0.3, np.full_like(x, 9.0)], -1), seed + 8)) * 1.2
    depth = lay_off + undercut - ledge + joint + col + rough + hole
    # behind the falling water the face is recessed (an alcove) so the sheet falls clear
    wc = (1 - _sstep(2.6, 4.6, ax)) * (1 - _sstep(17.6, 18.6, z))
    alc = _sstep(-1.0, 3.0, z) * (1 - _sstep(15.0, 17.6, z)) * 2.2
    yface = (1 - wc) * (y0 + depth) + wc * (-3.85 + rough * 0.4 + joint * 0.5 + alc)
    y = np.where(on_face, yface, np.where(wc > 0.5, -3.85, y0) + yb + rough * 0.3)
    # the top: rounded rim, the river channel cut into it behind the lip
    zt = z + np.where(on_face, 0.0, fbm(q * 0.3, 3, seed + 9) * 0.6 - 0.8 * (1 - _sstep(2.5, 4.0, ax)) * _sstep(0.0, 2.0, yb))
    V = np.stack([x, y, zt], -1)
    # the top skin's steep parts (the notch walls, the shoulders falling to the wings) get the same layered relief as
    # the face, pushed along the sheet's own normal, so they are not smooth slabs
    Vg = V.reshape(ns, nx, 3)
    n = np.cross(np.gradient(Vg, axis=1), np.gradient(Vg, axis=0))
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    n = n.reshape(-1, 3)
    if n[on_face, 1].mean() > 0:
        n = -n
    steep = _sstep(0.25, 0.7, 1 - np.abs(n[:, 2]))
    V = V - n * (np.where(on_face, 0.0, depth * 0.9) * steep)[:, None]
    F = []
    idx = np.arange(nx * ns).reshape(ns, nx)
    a = idx[:-1, :-1].ravel(); b = idx[:-1, 1:].ravel(); c_ = idx[1:, 1:].ravel(); d = idx[1:, :-1].ravel()
    F = np.stack([a, b, c_, d], -1)
    return V, F


def waterfall():
    """a 46 m wide stacked-basalt face with an 18 m fall into a pool: flows with ledges and undercuts, column joints,
    fallen blocks, moss and ferns on the ledges (in the texture). The high-poly sheet (about 235k vertices) is
    decimated to the LOD0 and its material, normals and occlusion baked onto it. Water and Pool are separate nodes."""
    name = 'waterfall'
    c, root = C.asset(name, CAT)
    Mt.rockmat(f'{name}.rock', 'basalt', moss=1.0)
    V, F = _cliff_face()
    me = bpy.data.meshes.new(f'{name}._hi')
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(len(F) * 4); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 4, 4, dtype=np.int32))
    me.update(); me.validate()
    hi = bpy.data.objects.new(f'{name}._hi', me); c.objects.link(hi)
    # make the face point out (toward -Y / up)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    nrm = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('normal', nrm)
    if nrm.reshape(-1, 3)[:, 1].mean() > 0:
        me.flip_normals()
    # boulders in the pool
    from env_rocks import rock_hi, lowpoly_from, finish_hilo
    parts = [hi]
    for k, (sz, at, sd) in enumerate([((6, 5, 4.5), (-6.0, -8.5, -1.0), 64), ((5, 4.5, 3.5), (6.5, -9.5, -1.0), 65), ((3, 2.5, 2.0), (2.5, -12.5, -0.6), 66)]):
        b = rock_hi(f'{name}._b{k}', c, sz, sd, planes=10, rough=0.08, facet=0.85, cracks=0.8, res=7)
        b.data.transform(Matrix.Translation(at))
        parts.append(b)
    hi = C.join(parts, f'{name}._hi')
    lo = lowpoly_from(hi, f'{name}.Rock', 4300, c, root)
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
    hi.data.materials.clear(); hi.data.materials.append(bpy.data.materials[f'{name}.rock'])
    for o in (lo, wo, po):
        for k in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow'):
            setattr(o, k, False)
    log = {'bake': C.bake_hilo(name, lo, hi, res=2048, extrusion=0.25, ray=0.7, ao_dist=2.5)}
    for o in (lo, wo, po):
        for k in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow'):
            setattr(o, k, True)
    me = hi.data; bpy.data.objects.remove(hi); bpy.data.meshes.remove(me)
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

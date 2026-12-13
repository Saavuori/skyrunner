# Sky Runner environment: boats. Origin on the waterline amidships; bow toward Blender -Y (game +Z), so a boat
# moving "forward" moves along its local +Z in the game. Hulls are lofted from stations (half-breadth, keel and sheer).
import bpy, bmesh, math
import numpy as np
from mathutils import Vector
import env_common as C
import env_mats as Mt
import env_asset as A

CAT = 'boats'


def hull(mb, L, B, T, F, mi_top, mi_bottom, mi_deck, n=22, m=7, bow_rake=0.35, transom=0.75, sheer=0.6, vee=0.6,
         waterline_split=0.05, deck=True, y0=0.0, skip=None):
    """L length, B beam, T draft (keel below the waterline), F freeboard amidships. Bow at -Y.
    Returns the deck-edge points (for railings) as a list of (port, starboard) Vectors."""
    rings = []
    for i in range(n + 1):
        s = i / n                       # 0 stern .. 1 bow
        y = y0 + L / 2 - s * L
        if s < 0.5:
            hb = B / 2 * (transom + (1 - transom) * math.sin(math.pi * s) ** 0.6)
        else:
            u = (s - 0.5) / 0.5
            hb = B / 2 * max(0.02, (1 - u ** 2.0)) ** 0.7
        zk = -T * (1 - 0.8 * max(0, (s - 0.78) / 0.22) ** 1.5) * (0.85 + 0.15 * min(1, s * 4))
        zd = F + sheer * (max(0, s - 0.55) / 0.45) ** 2 + 0.15 * (1 - s) ** 3
        if s > 0.92:   # raked stem
            y -= bow_rake * (s - 0.92) / 0.08 * 0
        pts = []
        for k in range(m + 1):
            t = k / m
            yy = hb * math.sin(t * math.pi / 2) ** vee
            zz = zk + (zd - zk) * (1 - math.cos(t * math.pi / 2)) ** 0.9
            pts.append((yy, zz))
        rings.append((y, pts))
    bm = mb.bm
    verts = []
    for y, pts in rings:
        row = []
        for side in (-1, 1):
            row.append([bm.verts.new((side * xx, y, zz)) for xx, zz in pts])
        verts.append(row)
    for i in range(n):
        for si, side in enumerate((-1, 1)):
            for k in range(m):
                a, b_ = verts[i][si][k], verts[i][si][k + 1]
                c_, d = verts[i + 1][si][k + 1], verts[i + 1][si][k]
                q = (a, b_, c_, d) if side > 0 else (d, c_, b_, a)
                f = bm.faces.new(q)
                zc = (a.co.z + b_.co.z + c_.co.z + d.co.z) / 4
                f.material_index = mi_bottom if zc < waterline_split else mi_top
    # transom (stern face)
    st = verts[0][0][::-1] + verts[0][1][1:]
    f = bm.faces.new(st[::-1]); f.material_index = mi_top
    if deck:
        edge = [verts[i][0][m] for i in range(n + 1)]
        edge2 = [verts[i][1][m] for i in range(n + 1)]
        for i in range(n):
            f = bm.faces.new((edge[i], edge2[i], edge2[i + 1], edge[i + 1])); f.material_index = mi_deck
    return [(verts[i][0][m].co.copy(), verts[i][1][m].co.copy()) for i in range(n + 1)]


def rail(mb, edge, h, mi, every=2, r=0.02, start=0, stop=None):
    pts_l = [p for p, q in edge[start:stop]]; pts_r = [q for p, q in edge[start:stop]]
    for pts in (pts_l, pts_r):
        top = [p + Vector((0, 0, h)) for p in pts]
        mb.tube(top, [r] * len(top), seg=5, mi=mi)
        for k in range(0, len(pts), every):
            mb.tube([pts[k], top[k]], [r * 0.8] * 2, seg=4, mi=mi)


def lib(name, keys, **over):
    M = Mt.lib(name, keys)
    for k, kw in over.items():
        M[k] = Mt.pmat(f'{name}.{k}', **dict(Mt.LIB[k], **kw))
    return M, {k: i for i, k in enumerate(M)}


def fishing_boat():
    name = 'fishing_boat'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['hull_blue', 'antifoul', 'wood_deck', 'paint_white', 'steel_grey', 'glass', 'rubber', 'steel_orange', 'rope', 'wood_dark'],
               hull_blue=dict(ground=-0.5, splash=0.0), wood_deck=dict(axis='X', splash=0.0))
    mb = C.MB()
    L, B = 11.0, 3.6
    edge = hull(mb, L, B, 1.0, 1.0, I['hull_blue'], I['antifoul'], I['wood_deck'], sheer=0.7)
    # bulwark rubbing strake
    mb.tube([p + Vector((0, 0, -0.15)) for p, q in edge], [0.05] * len(edge), seg=5, mi=I['paint_white'])
    mb.tube([q + Vector((0, 0, -0.15)) for p, q in edge], [0.05] * len(edge), seg=5, mi=I['paint_white'])
    # wheelhouse forward of amidships
    mb.box((2.2, 2.0, 1.9), at=(0, -0.8, 1.0 + 0.95), mi=I['paint_white'], bevel=0.03)
    mb.box((2.4, 2.3, 0.1), at=(0, -0.8, 2.95), mi=I['paint_white'])
    for y in (-1.81,):
        mb.box((1.8, 0.05, 0.6), at=(0, y, 2.4), mi=I['glass'])
    for s in (-1, 1):
        mb.box((0.05, 1.4, 0.55), at=(s * 1.11, -0.8, 2.4), mi=I['glass'])
    mb.box((0.7, 0.05, 1.5), at=(0.5, 0.21, 1.8), mi=I['wood_dark'])
    # mast, boom and outrigger poles
    mb.cyl(0.08, 0.06, 6.0, at=(0, -2.6, 1.1), seg=8, mi=I['steel_grey'])
    mb.tube([(0, -2.6, 2.4), (0, 2.5, 3.2)], [0.05, 0.04], seg=6, mi=I['steel_grey'])
    for s in (-1, 1):
        mb.tube([(s * 0.2, -2.6, 2.0), (s * 4.5, -1.0, 3.8)], [0.05, 0.03], seg=6, mi=I['steel_grey'])
    # net drum, fish hold hatch, life ring, buoys, crates
    mb.cyl(0.45, 0.45, 1.6, at=(-0.8, 3.4, 1.55), rot=(0, math.pi / 2, 0), seg=14, mi=I['steel_grey'])
    mb.cyl(0.4, 0.4, 1.5, at=(-0.75, 3.4, 1.55), rot=(0, math.pi / 2, 0), seg=14, mi=I['rope'])
    mb.box((1.4, 1.2, 0.25), at=(0, 1.4, 1.15), mi=I['wood_dark'])
    mb.cyl(0.3, 0.3, 0.08, at=(1.12, -0.6, 2.0), rot=(0, math.pi / 2, 0), seg=14, mi=I['steel_orange'])
    for k, (x, y) in enumerate(((1.1, 2.0), (1.0, 2.6), (-1.1, 2.3))):
        mb.sphere(0.2, at=(x, y, 1.3), seg=8, rings=5, mi=I['steel_orange'])
    for (x, y) in ((0.9, 4.2), (0.9, 3.6), (0.3, 4.2)):
        mb.box((0.5, 0.4, 0.3), at=(x, y, 1.15), mi=I['paint_white'])
    mb.box((0.3, 0.25, 0.05), at=(0, -L / 2 + 0.3, 1.75), mi=I['rubber'])
    body = mb.obj(f'{name}.Hull', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'boat'
    root['length_m'] = L
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=400)


def ferry():
    name = 'ferry'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['hull_white', 'hull_blue', 'antifoul', 'deck_grey', 'paint_white', 'glass', 'steel_grey', 'paint_blue', 'steel_orange', 'paint_black'],
               hull_white=dict(ground=-1.0, splash=0.0))
    mb = C.MB()
    L, B = 28.0, 7.4
    edge = hull(mb, L, B, 1.6, 1.8, I['hull_white'], I['antifoul'], I['deck_grey'], sheer=0.9, transom=0.85, vee=0.45)
    # blue band along the hull
    for side in (0, 1):
        pts = [(e[side] + Vector((0, 0, -0.55))) for e in edge[1:-2]]
        mb.tube(pts, [0.18] * len(pts), seg=6, mi=I['hull_blue'])
    # main deck cabin, upper deck cabin with the bridge, funnel
    mb.box((6.4, 17.0, 2.3), at=(0, 1.0, 1.8 + 1.15), mi=I['paint_white'], bevel=0.05)
    for s in (-1, 1):
        mb.box((0.05, 15.4, 0.9), at=(s * 3.21, 1.0, 3.25), mi=I['glass'])
    mb.box((6.8, 17.6, 0.12), at=(0, 1.0, 4.15), mi=I['paint_white'])
    mb.box((5.6, 8.0, 2.0), at=(0, -2.5, 4.2 + 1.0), mi=I['paint_white'], bevel=0.05)
    mb.box((5.2, 0.05, 0.8), at=(0, -6.52, 5.5), mi=I['glass'])
    for s in (-1, 1):
        mb.box((0.05, 6.8, 0.8), at=(s * 2.81, -2.5, 5.4), mi=I['glass'])
    mb.box((6.0, 8.4, 0.12), at=(0, -2.5, 6.25), mi=I['paint_white'])
    mb.box((1.1, 1.6, 1.8), at=(0, 2.5, 4.2 + 0.9), mi=I['paint_blue'], bevel=0.1)
    mb.box((1.15, 1.65, 0.3), at=(0, 2.5, 6.1), mi=I['paint_black'])
    mb.cyl(0.05, 0.03, 3.0, at=(0, -4.5, 6.3), seg=6, mi=I['steel_grey'])
    # railings on the main and upper decks, lifebuoys and rafts
    rail(mb, edge, 1.0, I['steel_grey'], every=2, start=1, stop=-1)
    for y in (-1.0, 4.0, 7.5):
        mb.cyl(0.55, 0.55, 1.4, at=(-2.9, y, 4.25), rot=(math.pi / 2, 0, 0), seg=10, mi=I['steel_orange'])
    for s in (-1, 1):
        mb.cyl(0.28, 0.28, 0.07, at=(s * 3.25, -5.5, 3.0), rot=(0, math.pi / 2, 0), seg=12, mi=I['steel_orange'])
    # bow ramp hint and bollards
    for s in (-1, 1):
        mb.cyl(0.15, 0.15, 0.4, at=(s * 1.8, -L / 2 + 3, 1.85 + 0.6), seg=8, mi=I['paint_black'])
        mb.cyl(0.15, 0.15, 0.4, at=(s * 2.6, L / 2 - 1.5, 1.85), seg=8, mi=I['paint_black'])
    body = mb.obj(f'{name}.Hull', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'boat'; root['length_m'] = L
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=420)


def yacht():
    name = 'sailing_yacht'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['hull_white', 'antifoul', 'wood_deck', 'sail', 'alu', 'glass', 'steel_grey', 'paint_blue', 'canvas'],
               hull_white=dict(ground=-0.5, splash=0.0, pattern=None), wood_deck=dict(axis='Y', board=0.06, splash=0.0),
               alu=dict(pattern=None))
    mb = C.MB()
    L, B = 12.5, 3.9
    edge = hull(mb, L, B, 0.7, 0.85, I['hull_white'], I['antifoul'], I['wood_deck'], sheer=0.35, transom=0.8, vee=0.45, n=24)
    # keel fin and rudder
    mb.box((0.18, 1.6, 1.4), at=(0, 0.3, -1.2), mi=I['antifoul'])
    mb.box((0.35, 1.8, 0.3), at=(0, 0.5, -1.95), mi=I['antifoul'])
    mb.box((0.08, 0.6, 0.9), at=(0, 5.3, -0.7), mi=I['antifoul'])
    # coachroof, cockpit coaming, windows, sprayhood
    mb.box((2.2, 4.0, 0.5), at=(0, -0.4, 0.85 + 0.25), mi=I['hull_white'], bevel=0.08)
    for s in (-1, 1):
        mb.box((0.03, 2.2, 0.2), at=(s * 1.1, -0.4, 1.12), mi=I['glass'])
    mb.box((2.6, 2.6, 0.35), at=(0, 3.4, 0.9), mi=I['hull_white'])
    mb.box((2.1, 2.2, 0.36), at=(0, 3.4, 0.92), mi=I['wood_deck'])
    mb.box((2.0, 0.8, 0.5), at=(0, 1.75, 1.35), mi=I['paint_blue'], bevel=0.1)
    # mast, boom, stays
    MH = 16.0
    mb.cyl(0.1, 0.07, MH, at=(0, -1.3, 0.85), seg=8, mi=I['alu'])
    for s in (-1, 1):
        mb.box((1.4, 0.05, 0.05), at=(s * 0.0, -1.3, 0.85 + MH * 0.55), mi=I['alu'])
        mb.tube([(s * 1.75, -1.3, 0.9), (s * 0.7, -1.3, 0.85 + MH * 0.55), (0, -1.3, 0.85 + MH - 0.3)], [0.008] * 3, seg=4, mi=I['steel_grey'])
    mb.tube([(0, -L / 2 + 0.2, 1.1), (0, -1.3, 0.85 + MH - 0.2)], [0.008] * 2, seg=4, mi=I['steel_grey'])
    mb.tube([(0, L / 2 - 0.3, 1.0), (0, -1.3, 0.85 + MH - 0.1)], [0.008] * 2, seg=4, mi=I['steel_grey'])
    mb.cyl(0.07, 0.07, 4.8, at=(0, -1.3, 2.0), rot=(-math.pi / 2, 0, 0), seg=8, mi=I['alu'])
    rail(mb, edge, 0.6, I['steel_grey'], every=3, start=2, stop=-2)
    body = mb.obj(f'{name}.Hull', c, list(M.values()), parent=root, sharp=40)
    # sails: mainsail and genoa, gently curved double-sided panels (node Sails, so the game may hide them)
    sb = C.MB()
    bm = sb.bm

    def sail(p_tack, p_head, p_clew, belly, mi, nu=6, nv=8):
        A_, H, Cl = Vector(p_tack), Vector(p_head), Vector(p_clew)
        rows = []
        for i in range(nv + 1):
            v = i / nv
            luff = A_.lerp(H, v); leech = Cl.lerp(H, v)
            row = []
            for j in range(nu + 1):
                u = j / nu
                p = luff.lerp(leech, u)
                p.x += belly * math.sin(math.pi * u) * (1 - v * 0.7)
                row.append(bm.verts.new(p))
            rows.append(row)
        for i in range(nv):
            for j in range(nu):
                f = bm.faces.new((rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j])); f.material_index = mi
    sail((0, -1.3, 2.1), (0, -1.3, 0.85 + MH - 0.4), (0.25, 3.4, 2.1), 0.45, 0)
    sail((0, -L / 2 + 0.4, 1.3), (0, -1.45, 0.85 + MH - 0.6), (0.6, 1.3, 1.6), 0.6, 0)
    sails = sb.obj(f'{name}.Sails', c, [M['sail']], parent=root, smooth=True, sharp=None)
    root['kind'] = 'boat'; root['length_m'] = L
    C.bake(name, [body, sails], 1024)
    bpy.data.materials[f'{name}.Baked'].use_backface_culling = False
    return dict(lod1=A.lod1(name, 450), ship=C.ship(name, CAT, quality=80), save=C.save())


def cargo_coaster():
    name = 'cargo_coaster'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['hull_black', 'antifoul', 'deck_grey', 'paint_white', 'glass', 'steel_grey', 'steel_red', 'steel_yellow',
                      'steel_blue', 'steel_green', 'paint_black', 'steel_orange'], hull_black=dict(ground=-2.0, splash=0.0, rust=0.35))
    mb = C.MB()
    L, B = 46.0, 9.5
    edge = hull(mb, L, B, 2.8, 2.4, I['hull_black'], I['antifoul'], I['deck_grey'], sheer=1.2, transom=0.85, vee=0.35, n=26)
    # forecastle, hatch coamings, containers, derrick crane, bridge house and funnel aft
    mb.box((B * 0.8, 6.0, 1.6), at=(0, -L / 2 + 5.5, 2.4 + 0.8), mi=I['steel_red'])
    for y in (-8.0, 2.0):
        mb.box((7.0, 9.0, 0.9), at=(0, y, 2.4 + 0.45), mi=I['steel_green'])
    colours = ['steel_blue', 'steel_orange', 'steel_red', 'steel_yellow', 'paint_white', 'steel_green']
    rng = np.random.default_rng(7)
    for y in (-10.6, -5.4, 4.6):
        for x in (-1.3, 1.3):
            for z in range(1 + int(rng.random() < 0.5)):
                mb.box((2.44, 6.06 * 0.85, 2.59), at=(x, y + (0 if y < 0 else -2.6), 3.3 + 1.3 + z * 2.6), mi=I[colours[rng.integers(0, len(colours))]])
    mb.cyl(0.35, 0.3, 9.0, at=(0, -2.5, 2.4), seg=10, mi=I['steel_yellow'])
    mb.tube([(0, -2.5, 4.0), (0, -9.0, 9.5)], [0.18, 0.12], seg=8, mi=I['steel_yellow'])
    mb.tube([(0, -2.5, 11.3), (0, -9.0, 9.6)], [0.02, 0.02], seg=4, mi=I['steel_grey'])
    mb.box((8.0, 7.0, 3.0), at=(0, L / 2 - 7.5, 2.4 + 1.5), mi=I['paint_white'])
    mb.box((7.0, 5.5, 2.6), at=(0, L / 2 - 8.0, 5.4 + 1.3), mi=I['paint_white'])
    mb.box((9.2, 3.0, 2.4), at=(0, L / 2 - 9.2, 8.0 + 1.2), mi=I['paint_white'])
    mb.box((9.0, 0.05, 1.0), at=(0, L / 2 - 10.72, 9.4), mi=I['glass'])
    for s in (-1, 1):
        for z in (4.2, 6.8):
            mb.box((0.05, 4.0, 0.8), at=(s * (3.5 if z > 5 else 4.0) * 1.0 + s * 0.01, L / 2 - 7.8, z), mi=I['glass'])
    mb.box((9.6, 3.4, 0.15), at=(0, L / 2 - 9.2, 10.45), mi=I['paint_white'])
    mb.box((1.8, 2.2, 3.2), at=(0, L / 2 - 4.5, 5.4 + 1.6), mi=I['steel_red'], bevel=0.15)
    mb.box((1.85, 2.25, 0.6), at=(0, L / 2 - 4.5, 8.9), mi=I['paint_black'])
    mb.cyl(0.08, 0.05, 5.0, at=(0, L / 2 - 9.0, 10.5), seg=6, mi=I['steel_grey'])
    mb.box((2.0, 0.08, 0.08), at=(0, L / 2 - 9.0, 13.5), mi=I['steel_grey'])
    mb.cyl(0.08, 0.05, 6.0, at=(0, -L / 2 + 6.0, 4.0), seg=6, mi=I['steel_grey'])
    rail(mb, edge, 1.0, I['steel_grey'], every=3, start=1, stop=-1)
    body = mb.obj(f'{name}.Hull', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'boat'; root['length_m'] = L
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=450)


ALL = [fishing_boat, ferry, yacht, cargo_coaster]

# Sky Runner environment: the shipwreck landmark. A 34 m steel coastal freighter broken in two on a reef:
# - the hull is lofted from stations: flat bottom, rounded bilge, flared bow with a raked stem, sheer rising to a
#   forecastle, bulwarks along both sides, a cruiser stern;
# - the break is torn plate by plate (the stations are close together there), the torn plating curls outward, the
#   frames stand out past it, and a bulkhead behind the tear closes each half; the bow is stove in on the starboard
#   side where it struck the reef;
# - the forward hold is open with its hatch covers gone and a derrick fallen into it; aft are the deckhouse, the
#   wheelhouse with its windows out, a tilted funnel and bent davits;
# - every hull vertex keeps its pre-wreck position ('rest') and its girth round the section ('girth'), so the plate
#   seams, the frames' dishing and the antifouling line stay in the hull's own frame while the rust runs, the tide
#   staining and the weed follow the water and gravity in the final pose.
# Origin on the waterline; bow toward Blender -Y (game +Z).
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix, Euler
import env_common as C
import env_mats as Mt
import env_asset as A
from env_mats import NB, lin, _in, _out
from env_rocks import rock_mesh

CAT = 'landmarks'
L, B, T, F = 34.0, 8.0, 2.6, 2.0
BULWARK = 0.95
CUT_STERN, CUT_BOW = 0.8, -0.6          # where each half was torn off (y, metres)
HATCH_BOW = (-10.4, -4.4)
HATCH_STERN = (4.3, 8.1)
HATCH_X = 2.4


# ---------------------------------------------------------------- hull form
def _sm(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def form(s):
    """the hull at station s (0 stern .. 1 bow): half-breadth at the deck and at the bilge, keel, deck height, bilge
    radius, and how far the stem rakes forward at the deck"""
    if s < 0.08:
        hb = B / 2 * (0.8 + 0.2 * math.sin(math.pi / 2 * s / 0.08))
    elif s < 0.6:
        hb = B / 2
    else:
        u = (s - 0.6) / 0.4
        hb = B / 2 * max(0.0, 1 - u ** 2.1) ** 0.62
    hb = max(hb, 0.04)
    hbb = hb * (1 - 0.3 * _sm(0.6, 1.0, s))              # flare: the bow sections narrow below the deck
    zk = -T
    if s < 0.15:
        zk = -T + (T - 0.45) * ((0.15 - s) / 0.15) ** 1.6
    if s > 0.86:
        zk = -T + (T + 0.2) * ((s - 0.86) / 0.14) ** 2.2
    zd = F + 1.05 * max(0.0, (s - 0.62) / 0.38) ** 2 + 0.4 * max(0.0, (0.2 - s) / 0.2) ** 2
    r = 1.0 + 1.6 * _sm(0.6, 0.95, s) + 0.9 * max(0.0, (0.22 - s) / 0.22)
    r = max(0.02, min(r, hbb * 0.97, (zd - zk) * 0.55))
    rake = 2.2 * _sm(0.78, 1.0, s)
    return hb, hbb, zk, zd, r


def section(s):
    """one side's section from the keel: [(x, z, girth, kind)], kind 0 shell, 1 bulwark inside, 2 deck edge"""
    hb, hbb, zk, zd, r = form(s)
    dr = 0.06
    fb = max(0.0, hbb - r)
    pts = [(0.0, zk), (fb, zk + dr * fb)]
    cz = zk + dr * fb + r
    for a in (-72, -54, -36, -18, 0):
        t = math.radians(a)
        pts.append((fb + r * math.cos(t), cz + r * math.sin(t)))
    for t in (0.35, 0.7):
        pts.append((hbb + (hb - hbb) * t ** 1.5, cz + (zd - cz) * t))
    pts.append((hb, zd))
    out = [(x, z, 0) for x, z in pts]
    out.append((hb + 0.03, zd + BULWARK, 0))
    xi = max(0.02, hb - 0.16)
    out.append((xi, zd + BULWARK, 1))
    out.append((xi, zd, 2))
    g = 0.0; res = []
    for i, (x, z, k) in enumerate(out):
        if i:
            g += math.hypot(x - out[i - 1][0], z - out[i - 1][1])
        res.append((x, z, g, k))
    return res


def stem_shift(s, z, zk, zd):
    """the raked stem: points high on the bow move forward (-Y)"""
    w = _sm(0.8, 1.0, s)
    return -2.4 * w * max(0.0, (z - zk) / max(0.5, zd + BULWARK - zk)) ** 1.3


def stations(y0, y1, cuts=()):
    """station y values from y0 to y1 (y0 > y1): about 1 m apart, 0.44 m apart within 2.2 m of a cut, and the
    hatch ends included"""
    ys = set(np.linspace(y1, y0, int(round((y0 - y1) / 1.05)) + 1).round(4).tolist())
    for c in cuts:
        ys |= set(np.arange(c - 2.2, c + 2.21, 0.44).round(4).tolist())
    ys |= {HATCH_BOW[0], HATCH_BOW[1], HATCH_STERN[0], HATCH_STERN[1]}
    ys |= set(np.arange(-14.4, -9.6, 0.5).round(4).tolist())          # the stove-in bow
    ys |= set(np.arange(-L / 2, -14.4, 0.45).round(4).tolist())         # the curve of the stem
    return sorted([y for y in ys if y1 <= y <= y0], reverse=True)


# ---------------------------------------------------------------- noise helpers (numpy, deterministic)
_R = np.random.default_rng(5).random(4096)


def vn(x, seed=0):
    x = x + seed * 37.1
    i = math.floor(x); f = x - i; f = f * f * (3 - 2 * f)
    return _R[i % 4096] * (1 - f) + _R[(i + 1) % 4096] * f


def fbm1(x, seed=0):
    return 0.55 * vn(x, seed) + 0.3 * vn(x * 2.3, seed + 3) + 0.15 * vn(x * 5.1, seed + 7)


# ---------------------------------------------------------------- hull halves
class Hull:
    def __init__(self, mb):
        self.mb = mb
        bm = mb.bm
        self.lg = bm.verts.layers.float.get('girth') or bm.verts.layers.float.new('girth')
        self.lp = bm.verts.layers.float.get('plate') or bm.verts.layers.float.new('plate')

    def build(self, ys, I, keep, cut, seed):
        """the shell, bulwarks and deck for stations ys; keep 'stern' (y > tear) or 'bow' (y < tear); returns the
        faces of the shell and the deck faces"""
        bm = self.mb.bm
        rows = []
        for y in ys:
            s = (L / 2 - y) / L
            sec = section(s)
            hb, hbb, zk, zd, r = form(s)
            row = {}
            for side in (-1, 1):
                vs = []
                for (x, z, g, k) in sec:
                    v = bm.verts.new((side * x, y + stem_shift(s, z, zk, zd), z))
                    v[self.lg] = g; v[self.lp] = 1.0 if k == 0 else 0.6
                    vs.append(v)
                row[side] = vs
            # the deck across: edge, hatch side, centre (cambered), hatch side, edge
            xi = sec[-1][0]
            xs = [-xi, -min(HATCH_X, xi * 0.9), 0.0, min(HATCH_X, xi * 0.9), xi]
            dv = [row[-1][-1]] + [bm.verts.new((x, y + stem_shift(s, zd, zk, zd), zd + 0.12 * (1 - (x / max(xi, 0.1)) ** 2)))
                                  for x in xs[1:4]] + [row[1][-1]]
            rows.append((y, s, row, dv))
        shell = []; deck = []
        for i in range(len(rows) - 1):
            ya, sa, ra, da = rows[i]; yb, sb, rb, db = rows[i + 1]
            for side in (-1, 1):
                A_, B_ = ra[side], rb[side]
                for k in range(len(A_) - 1):
                    q = (A_[k], A_[k + 1], B_[k + 1], B_[k])
                    if side < 0:
                        q = q[::-1]
                    # the stations run toward the bow (-Y): (a, a+1, b+1, b) faces outward on the starboard (+X) side
                    try:
                        f = bm.faces.new(q)
                    except ValueError:
                        continue
                    kind = 'bulwark' if k >= len(A_) - 4 else 'shell'
                    f.material_index = I['hull'] if kind == 'shell' or k == len(A_) - 4 else I['bulwark']
                    shell.append(f)
            for k in range(4):
                ym = (ya + yb) / 2
                hatch = k in (1, 2) and (HATCH_BOW[0] < ym < HATCH_BOW[1] or HATCH_STERN[0] < ym < HATCH_STERN[1])
                if hatch:
                    continue
                try:
                    f = bm.faces.new((da[k], db[k], db[k + 1], da[k + 1]))
                except ValueError:
                    continue
                f.material_index = I['deck']
                deck.append(f)
        # close the hull's ends: the transom at the stern, the narrow stem bar at the bow
        for end, want in ((0, 1.0), (-1, -1.0)):
            y_end = rows[end][0]
            if abs(abs(y_end) - L / 2) > 1e-3:
                continue
            ring = rows[end][2][-1][:-3][::-1] + rows[end][2][1][:-3][1:]
            try:
                f = bm.faces.new(ring)
            except ValueError:
                continue
            f.normal_update()
            if f.normal.y * want < 0:
                f.normal_flip()
            f.material_index = I['hull']
            shell.append(f)
        # port and starboard meet at the keel: weld them
        allv = list({v for f in shell + deck for v in f.verts})
        bmesh.ops.remove_doubles(bm, verts=allv, dist=0.002)
        shell = [f for f in shell if f.is_valid]; deck = [f for f in deck if f.is_valid]
        bmesh.ops.recalc_face_normals(bm, faces=shell + deck)
        for f in shell + deck:
            f.normal_update()
        # orient: shell faces point away from the centreline, deck faces up
        for f in shell:
            c = f.calc_center_median()
            if f.material_index == I['bulwark']:
                continue
            if Vector((c.x, 0, c.z - 0.3)).dot(f.normal) < 0 and abs(f.normal.y) < 0.9:
                f.normal_flip()
        for f in deck:
            if f.normal.z < 0:
                f.normal_flip()
        for f in shell:
            if f.material_index != I['bulwark']:
                continue
            if abs(f.normal.z) > 0.7:
                if f.normal.z < 0:
                    f.normal_flip()
            elif f.normal.x * f.calc_center_median().x > 0:
                f.normal_flip()
        self.tear(shell + deck, keep, cut, seed, I)
        return rows

    def tear(self, faces, keep, cut, seed, I):
        """tear the plating at the break: faces past a ragged line are removed, the torn edges curl outward"""
        bm = self.mb.bm
        rng = np.random.default_rng(seed)
        dead = []
        sg = 1 if keep == 'stern' else -1        # +1: keep y > line
        for f in faces:
            if not f.is_valid:
                continue
            c = f.calc_center_median()
            g = sum(v[self.lg] for v in f.verts) / len(f.verts)
            key = g if f.material_index != I['deck'] else 30 + c.x * 0.8
            key += 0 if c.x > 0 else 50
            line = cut + sg * (2.4 * fbm1(key * 0.38, seed) - 0.9 + 0.9 * (vn(key * 2.3, seed + 1) - 0.5))
            if sg * (c.y - line) < 0:
                dead.append(f)
        bmesh.ops.delete(bm, geom=dead, context='FACES_ONLY')
        loose = [v for v in bm.verts if not v.link_faces and v.is_valid]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.normal_update()
        # curl the torn edges: boundary verts near the cut bend outward and toward the gap
        edge_v = set()
        for e in bm.edges:
            if e.is_boundary:
                for v in e.verts:
                    if abs(v.co.y - cut) < 3.2:
                        edge_v.add(v)
        ring2 = set()
        for v in edge_v:
            for e in v.link_edges:
                o = e.other_vert(v)
                if o not in edge_v:
                    ring2.add(o)
        for vs, k in ((edge_v, 1.0), (ring2, 0.4)):
            for v in vs:
                n = v.normal.copy()
                if n.length < 1e-3:
                    continue
                a = (0.15 + 0.75 * vn(v.co.z * 1.3 + v.co.x * 0.7, seed + 4) ** 1.5) * k
                v.co += n * a + Vector((0, -sg * 0.35 * a, -0.2 * a))

    def inner(self, keep, cut, I, depth=2.4):
        """inside the break: the plating seen from inside (a flipped, inset copy of the shell and deck within
        `depth` of the cut), and the transverse bulkhead that closes the half"""
        bm = self.mb.bm
        sg = 1 if keep == 'stern' else -1
        src = [f for f in bm.faces if f.material_index in (I['hull'], I['deck']) and sg * (f.calc_center_median().y - cut) < depth + 0.4]
        bm.normal_update()
        d = bmesh.ops.duplicate(bm, geom=src)
        fs = [g for g in d['geom'] if isinstance(g, bmesh.types.BMFace)]
        vs = [g for g in d['geom'] if isinstance(g, bmesh.types.BMVert)]
        for v in vs:
            n = Vector((0, 0, 0))
            for f in v.link_faces:
                n += f.normal
            if n.length > 1e-6:
                v.co -= n.normalized() * 0.07
            v[self.lp] = 0.0
        bmesh.ops.reverse_faces(bm, faces=fs)
        for f in fs:
            f.material_index = I['inner']
        # the bulkhead: the section at y = cut + sg * depth, as one polygon facing the break
        y = cut + sg * depth
        s = (L / 2 - y) / L
        sec = section(s)
        half = [(x, z) for x, z, g, k in sec if k == 0][:-1] + [(sec[-1][0], sec[-1][1])]
        ring = [(-x, z) for x, z in half[::-1]] + [(x, z) for x, z in half[1:]]
        ring = [(x * 0.97, z + (0.05 if z < 0 else 0.0)) for x, z in ring]
        vs = [bm.verts.new((x, y, z)) for x, z in ring]
        f = bm.faces.new(vs)
        f.normal_update()
        if f.normal.y * sg > 0:
            f.normal_flip()
        f.material_index = I['inner']

    def frames(self, keep, cut, I, seed):
        """the ribs at the break: frames every 0.6 m, inside the shell; those past the tear stand out bare, some
        broken short and bent"""
        mb = self.mb
        rng = np.random.default_rng(seed)
        sg = 1 if keep == 'stern' else -1
        for k in range(0, 4):
            y = cut + sg * (0.3 + 0.6 * k)
            s = (L / 2 - y) / L
            sec = [(x, z) for i, (x, z, g, kk) in enumerate(section(s)) if kk == 0 and i in (0, 1, 3, 5, 7, 8, 9)]
            prof = [(-x * 0.985, z + 0.06) for x, z in sec[::-1]] + [(x * 0.985, z + 0.06) for x, z in sec[1:]]
            # broken frames: past the tear, keep a random run of the profile
            if k < 2:
                a = rng.integers(0, len(prof) // 2); b = rng.integers(len(prof) // 2 + 1, len(prof) + 1)
                prof = prof[a:b]
            if len(prof) < 2:
                continue
            bend = rng.normal(0, 0.12)
            pts = [(x, y + sg * bend * abs(x) * (0.0 if k >= 2 else 0.3), z) for x, z in prof]
            mb.tube(pts, [0.07] * len(pts), seg=3, mi=I['inner'])


# ---------------------------------------------------------------- the wreck's materials (for the bake)
def _attr(B_, name, out='Fac'):
    n = B_.N('ShaderNodeAttribute'); n.attribute_name = name
    return n.outputs[out]


def _dist_to_grid(B_, v, period):
    """distance (in v's units) from v to the nearest multiple of period"""
    f = B_.math('FRACT', B_.math('ADD', B_.math('DIVIDE', v, period), 0.5))
    return B_.math('MULTIPLY', B_.math('ABSOLUTE', B_.math('SUBTRACT', f, 0.5)), period)


def skin(name, paint, rust=0.5, streaks=0.8, antifoul=None, boot=0.2, seams=True, guano=0.0, marine=True,
         strake=1.55, plate_len=5.4, rough=0.55, rust_hue=0.0):
    """weathered ship steel for the bake: faded paint, per-plate tone, welded seams (strakes in girth, butts along
    the hull, staggered), the plating dished between frames, rust weeping from the seams in narrow runs, rust
    blooming along the seams and on the decks, a boot-top line and antifouling below it, the tide's stains above the
    waterline, green algae at it, barnacles and weed below, guano on the tops"""
    m = bpy.data.materials.get(name)
    if m is not None:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    B_ = NB(m)
    out = B_.N('ShaderNodeOutputMaterial'); bs = B_.N('ShaderNodeBsdfPrincipled'); B_.L(bs.outputs[0], out.inputs['Surface'])
    geo = B_.N('ShaderNodeNewGeometry'); P = geo.outputs['Position']
    X, Y, Z = B_.sep(P)
    NZ = B_.sep(geo.outputs['Normal'])[2]
    RA = _attr(B_, 'rest', 'Vector')
    RX, RY, RZ = B_.sep(RA)
    G = _attr(B_, 'girth')
    PL = _attr(B_, 'plate')
    PLs = B_.ramp(PL, 0.8, 0.95)                       # 1 on the shell plating
    # paint, sun-faded in broad patches
    pc = B_.rgb(lin(paint))
    c = B_.mix(B_.ramp(B_.noise(RA, 0.25, 3, 0.5), 0.35, 0.8), pc, B_.mix(0.4, pc, B_.rgb(lin('#9a9a92'))))
    c = B_.mix(B_.math('MULTIPLY', B_.ramp(B_.noise(RA, 1.3, 4, 0.6), 0.5, 0.75), 0.35), c, B_.mix(0.25, pc, B_.rgb(lin('#c8c4b8'))))
    rgh = B_.math('ADD', 0.0, rough)
    height = B_.math('MULTIPLY', B_.noise(RA, 60, 3), 0.03)
    # seams and plates
    if seams:
        sidx = B_.math('FLOOR', B_.math('DIVIDE', G, strake))
        u = B_.math('ADD', RY, B_.math('MULTIPLY', sidx, plate_len * 0.5))
        pidx = B_.math('FLOOR', B_.math('DIVIDE', u, plate_len))
        wn = B_.N('ShaderNodeTexWhiteNoise'); wn.noise_dimensions = '3D'
        B_.L(B_.comb(sidx, pidx, RX), wn.inputs['Vector'])
        tone = B_.math('MULTIPLY_ADD', _out(wn, 'Value'), 0.14, 0.93)
        cc = B_.N('ShaderNodeCombineColor'); [B_.L(tone, cc.inputs[i]) for i in range(3)]
        mm = B_.N('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'
        B_.L(PLs, _in(mm, 'Factor', 'VALUE')); B_.L(c, _in(mm, 'A', 'RGBA')); B_.L(cc.outputs[0], _in(mm, 'B', 'RGBA'))
        c = _out(mm, 'Result', 'RGBA')
        ds = _dist_to_grid(B_, G, strake)
        db = _dist_to_grid(B_, u, plate_len)
        line = B_.math('MULTIPLY', B_.math('MAXIMUM', B_.ramp(ds, 0.03, 0.0), B_.ramp(db, 0.03, 0.0)), PLs)
        halo = B_.math('MULTIPLY', B_.math('MAXIMUM', B_.ramp(ds, 0.16, 0.0), B_.ramp(db, 0.12, 0.0)), PLs)
        height = B_.math('ADD', height, B_.math('MULTIPLY', line, 0.5))
        c = B_.mix(B_.math('MULTIPLY', line, 0.5), c, B_.rgb(lin('#2a2420')))
        # dished plating between the frames (0.6 m apart) and between the strakes' longitudinals
        fr = _dist_to_grid(B_, RY, 0.6)
        dish = B_.math('MULTIPLY', B_.math('POWER', B_.math('DIVIDE', fr, 0.3), 2.0), 0.45)
        height = B_.math('SUBTRACT', height, B_.math('MULTIPLY', B_.math('SUBTRACT', 1.0, dish), B_.math('MULTIPLY', PLs, 0.5)))
        # distance below the seam above (metres of girth): rust weeps down from it
        below = B_.math('MULTIPLY', B_.math('SUBTRACT', 1.0, B_.math('FRACT', B_.math('DIVIDE', G, strake))), strake)
    else:
        line = B_.math('MULTIPLY', 0.0, 0.0); halo = line
        below = B_.math('ADD', 0.0, 5.0)
    # rust colours
    rust_col = B_.mix(B_.noise(RA, 14, 6, 0.6), B_.rgb(lin('#45261a')), B_.rgb(lin('#7a4a2e')))
    rust_col = B_.mix(B_.math('MULTIPLY', B_.ramp(B_.noise(RA, 2.5, 4), 0.55, 0.8), 0.6), rust_col, B_.rgb(lin('#9a6038')))
    dark_rust = B_.rgb(lin('#3a1c0d'))
    # rust blooming along the seams, with ragged edges
    bloom = B_.math('MULTIPLY', halo, B_.ramp(B_.math('ADD', B_.noise(RA, 1.6, 6, 0.6), B_.math('MULTIPLY', B_.noise(RA, 12, 4), 0.15)), 0.66 - 0.1 * rust, 0.7 - 0.1 * rust))
    # paint chips: small sharp flakes showing primer and rust
    chip_v = B_.noise(RA, 5.0, 12, 0.75, 0.1)
    chip = B_.ramp(chip_v, 0.73 - 0.06 * rust, 0.735 - 0.06 * rust)
    rim = B_.math('SUBTRACT', B_.ramp(chip_v, 0.71 - 0.06 * rust, 0.73 - 0.06 * rust), chip)
    c = B_.mix(B_.math('MULTIPLY', rim, 0.6), c, B_.rgb(lin('#20160f')))
    c = B_.mix(chip, c, B_.mix(B_.ramp(B_.noise(RA, 9, 3), 0.4, 0.6), B_.rgb(lin('#6f6556')), rust_col))
    # decks and other tops rust through where water stands
    tops = B_.math('MULTIPLY', B_.ramp(NZ, 0.55, 0.85), B_.ramp(B_.math('ADD', B_.noise(RA, 0.9, 5, 0.6), B_.math('MULTIPLY', B_.noise(RA, 7, 4), 0.2)), 0.74 - 0.28 * rust, 0.8 - 0.28 * rust))
    corr = B_.math('MAXIMUM', B_.math('MAXIMUM', bloom, chip), tops)
    c = B_.mix(B_.math('MAXIMUM', bloom, tops), c, rust_col)
    rgh = B_.math('MULTIPLY_ADD', corr, 0.35, rgh)
    height = B_.math('ADD', height, B_.math('MULTIPLY', B_.noise(RA, 30, 6, 0.7), B_.math('MULTIPLY', corr, 0.5)))
    height = B_.math('SUBTRACT', height, B_.math('MULTIPLY', chip, 0.2))
    # rust runs. Weeping from the seam above: thin vertical runs whose length varies along the seam; the runs fall
    # with gravity (world Z), so they are stretched in Z and narrow in the horizontal
    hv = B_.math('ADD', B_.math('MULTIPLY', X, 0.7), Y)
    run_n = B_.noise(B_.comb(B_.math('MULTIPLY', hv, 9.0), B_.math('MULTIPLY', Z, 0.35), 0.0), 1.0, 4, 0.55)
    run_m = B_.math('MULTIPLY', B_.ramp(run_n, 0.63, 0.71), B_.ramp(B_.noise(B_.comb(B_.math('MULTIPLY', hv, 1.3), 0.0, 0.0), 1.0, 2), 0.38, 0.55))
    Lr = B_.math('MULTIPLY_ADD', B_.noise(B_.comb(B_.math('MULTIPLY', hv, 1.7), 0.0, 0.0), 1.0, 2), 1.6, 0.05)
    fall = B_.math('MAXIMUM', B_.math('SUBTRACT', 1.0, B_.math('DIVIDE', below, Lr)), 0.0)
    weep = B_.math('MULTIPLY', B_.math('MULTIPLY', run_m, B_.math('POWER', fall, 1.4)), streaks)
    # long runs from the deck edge and openings (any height, sparse)
    long_n = B_.noise(B_.comb(B_.math('MULTIPLY', hv, 5.0), B_.math('MULTIPLY', Z, 0.12), 0.0), 1.0, 3, 0.5)
    long_m = B_.math('MULTIPLY', B_.math('MULTIPLY', B_.ramp(long_n, 0.645, 0.72), B_.ramp(B_.noise(B_.comb(B_.math('MULTIPLY', hv, 0.8), 0.0, 0.0), 1.0, 2), 0.42, 0.6)), 0.95 * streaks)
    runs = B_.math('MAXIMUM', weep, long_m)
    runs = B_.math('MULTIPLY', runs, B_.ramp(B_.math('ABSOLUTE', NZ), 0.75, 0.5))       # not on decks
    c = B_.mix(B_.math('MULTIPLY', runs, 0.8), c, B_.mix(B_.math('MULTIPLY', runs, 0.6), rust_col, dark_rust))
    rgh = B_.math('MULTIPLY_ADD', runs, 0.15, rgh)
    # the boot-top line and antifouling below the old waterline (the hull's own frame)
    if antifoul is not None:
        af = B_.math('MULTIPLY', B_.ramp(RZ, boot + 0.03, boot - 0.03), PLs)
        afc = B_.mix(B_.ramp(B_.noise(RA, 0.8, 4), 0.3, 0.8), B_.rgb(lin(antifoul)), B_.rgb(lin('#8a4a3a')))
        c = B_.mix(af, c, afc)
        bt = B_.math('MULTIPLY', B_.math('MULTIPLY', B_.ramp(RZ, boot + 0.4, boot + 0.36), B_.ramp(RZ, boot - 0.0, boot + 0.04)), PLs)
        c = B_.mix(B_.math('MULTIPLY', bt, 0.85), c, B_.rgb(lin('#202020')))
    if marine:
        wv = B_.math('MULTIPLY', B_.noise(B_.mapping(P, (1, 1, 0.2)), 1.5, 3), 0.3)
        dz = B_.math('SUBTRACT', B_.math('ADD', Z, wv), 0.15)
        # tide staining: a pale salt-and-lime band and dark wet streaks over the splash zone
        tide = B_.math('MULTIPLY', B_.ramp(dz, 1.6, 0.5), B_.ramp(dz, 0.1, 0.45))
        tide = B_.math('MULTIPLY', tide, B_.ramp(B_.noise(B_.comb(B_.math('MULTIPLY', hv, 4), B_.math('MULTIPLY', Z, 0.6), 0), 1.0, 4), 0.35, 0.65))
        c = B_.mix(B_.math('MULTIPLY', tide, 0.35), c, B_.rgb(lin('#b9b4a2')))
        wet = B_.ramp(dz, 0.5, 0.0)
        c = B_.mix(B_.math('MULTIPLY', wet, 0.45), c, B_.rgb(lin('#2a2a22')))
        # green algae just above the water, barnacles across it, weed and slime below
        algae = B_.math('MULTIPLY', B_.ramp(dz, 0.45, 0.1), B_.ramp(dz, -0.8, -0.4))
        algae = B_.math('MULTIPLY', algae, B_.ramp(B_.noise(P, 3, 5, 0.6), 0.3, 0.5))
        c = B_.mix(B_.math('MULTIPLY', algae, 0.9), c, B_.mix(B_.noise(P, 14, 4), B_.rgb(lin('#34461a')), B_.rgb(lin('#6c7a2c'))))
        vb = B_.N('ShaderNodeTexVoronoi'); vb.inputs['Scale'].default_value = 34; B_.L(P, vb.inputs['Vector'])
        bar = B_.math('MULTIPLY', B_.ramp(_out(vb, 'Distance'), 0.32, 0.12), B_.math('MULTIPLY', B_.ramp(dz, 0.15, -0.1), B_.ramp(dz, -1.3, -0.8)))
        bar = B_.math('MULTIPLY', bar, B_.ramp(B_.noise(P, 3, 3), 0.35, 0.55))
        c = B_.mix(bar, c, B_.mix(B_.noise(P, 30, 2), B_.rgb(lin('#8f8a7a')), B_.rgb(lin('#cfc8b2'))))
        height = B_.math('ADD', height, B_.math('MULTIPLY', bar, 1.5))
        below_w = B_.ramp(dz, -0.35, -1.0)
        c = B_.mix(B_.math('MULTIPLY', below_w, 0.85), c, B_.mix(B_.noise(P, 6, 4), B_.rgb(lin('#1f2a17')), B_.rgb(lin('#45522a'))))
        rgh = B_.math('MULTIPLY_ADD', B_.ramp(dz, 0.4, -0.1), -0.3, rgh)
        height = B_.math('ADD', height, B_.math('MULTIPLY', below_w, B_.math('MULTIPLY', B_.noise(P, 14, 5), 0.6)))
    if guano > 0:
        gu = B_.math('MULTIPLY', B_.ramp(NZ, 0.6, 0.9), B_.ramp(B_.noise(P, 4, 6, 0.65), 0.6, 0.68))
        gu = B_.math('MAXIMUM', gu, B_.math('MULTIPLY', B_.ramp(NZ, 0.3, 0.6), B_.ramp(B_.noise(P, 18, 3), 0.72, 0.76)))
        c = B_.mix(B_.math('MULTIPLY', gu, guano), c, B_.rgb(lin('#e6e2d6')))
    # grime in the corners
    ao = B_.N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.6; ao.samples = 8
    g = B_.math('MULTIPLY', B_.math('SUBTRACT', 1.0, ao.outputs['AO']), 0.6)
    c = B_.mix(g, c, B_.rgb(lin('#2a1d12')))
    B_.L(c, bs.inputs['Base Color'])
    B_.L(B_.math('MINIMUM', B_.math('MAXIMUM', rgh, 0.2), 0.97), bs.inputs['Roughness'])
    bp = B_.N('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.45; bp.inputs['Distance'].default_value = 0.012
    B_.L(height, bp.inputs['Height']); B_.L(bp.outputs['Normal'], bs.inputs['Normal'])
    return m


# ---------------------------------------------------------------- the wreck
def _deck_z(y):
    s = (L / 2 - y) / L
    return form(s)[3]


def _hold(mb, I, y0, y1, zt):
    """an open hold (y1 < y0): the coaming (outside, inside and top faces), the hold's walls below it and the tank
    top, all facing into the hold"""
    import env_arch as AR
    x = HATCH_X; t = 0.1
    za = min(_deck_z(y0), _deck_z(y1)) - 0.25
    zc = max(_deck_z(y0), _deck_z(y1)) + 0.75
    bm = mb.bm
    yc = (y0 + y1) / 2
    for (ax, ay), (bx, by) in (((-x, y1), (x, y1)), ((x, y1), (x, y0)), ((x, y0), (-x, y0)), ((-x, y0), (-x, y1))):
        outw = Vector(((ax + bx) / 2, (ay + by) / 2 - yc, 0)).normalized()
        AR.face(bm, [(ax, ay, za), (bx, by, za), (bx, by, zc), (ax, ay, zc)], outw, I['steel'])
        ia = Vector((ax, ay, 0)) - outw * t; ib = Vector((bx, by, 0)) - outw * t
        # pull the inner corners in along the other axis too
        ia = Vector((ia.x - math.copysign(t, ax) * (abs(outw.y) > 0.5), ia.y - math.copysign(t, ay - yc) * (abs(outw.x) > 0.5), 0))
        ib = Vector((ib.x - math.copysign(t, bx) * (abs(outw.y) > 0.5), ib.y - math.copysign(t, by - yc) * (abs(outw.x) > 0.5), 0))
        AR.face(bm, [(ia.x, ia.y, zt), (ib.x, ib.y, zt), (ib.x, ib.y, zc), (ia.x, ia.y, zc)], -outw, I['inner'])
        AR.face(bm, [(ax, ay, zc), (bx, by, zc), (ib.x, ib.y, zc), (ia.x, ia.y, zc)], (0, 0, 1), I['steel'])
    AR.face(bm, [(-x + t, y1 + t, zt), (x - t, y1 + t, zt), (x - t, y0 - t, zt), (-x + t, y0 - t, zt)], (0, 0, 1), I['inner'])


def build(rng):
    name = 'shipwreck'
    c, root = C.asset(name, CAT)
    M = {
        'hull': skin(f'{name}.hull', '#34434c', rust=0.45, streaks=0.9, antifoul='#7a3024', boot=0.15, guano=0.0),
        'bulwark': skin(f'{name}.bulwark', '#34434c', rust=0.5, streaks=0.6, seams=False, marine=True, guano=0.15),
        'deck': skin(f'{name}.deck', '#5b5d50', rust=0.9, streaks=0.2, seams=False, guano=0.6, rough=0.7),
        'inner': skin(f'{name}.inner', '#6e4a32', rust=0.7, streaks=0.5, seams=False, rough=0.85),
        'house': skin(f'{name}.house', '#d6d2c4', rust=0.15, streaks=1.0, seams=False, guano=0.3, rough=0.5),
        'steel': skin(f'{name}.steel', '#3e3f3c', rust=0.85, streaks=0.5, seams=False, guano=0.2, rough=0.6),
        'funnel': skin(f'{name}.funnel', '#8a2c1e', rust=0.55, streaks=0.9, seams=False, marine=False, rough=0.5),
        'dark': Mt.pmat(f'{name}.dark', col='#0d0b09', rough=0.9, grime=0.0, splash=0.0),
        'coral': Mt.pmat(f'{name}.coral', **dict(Mt.LIB['coral'], wear=0.5, wear_col='#4f5c2a')),
    }
    mats_ = list(M.values()); I = {k: i for i, k in enumerate(M)}
    import env_arch as AR

    # ---- stern half: shell, deckhouse, wheelhouse, funnel, davits, a hatch with a few boards left
    ms = C.MB()
    H = Hull(ms)
    H.build(stations(L / 2, CUT_STERN - 2.8, cuts=(CUT_STERN,)), I, 'stern', CUT_STERN, seed=3)
    H.inner('stern', CUT_STERN, I)
    H.frames('stern', CUT_STERN, I, seed=4)
    _hold(ms, I, HATCH_STERN[1], HATCH_STERN[0], -T + 1.0)
    for k, yb in enumerate(np.arange(HATCH_STERN[0] + 0.3, HATCH_STERN[1], 0.75)):
        if rng.random() < 0.45:
            ms.box((2 * HATCH_X + 0.3, 0.7, 0.1), at=(rng.normal(0, 0.15), yb, _deck_z(yb) + 0.82 - (0.5 if rng.random() < 0.3 else 0)),
                   rot=(rng.normal(0, 0.15), rng.normal(0, 0.2), rng.normal(0, 0.05)), mi=I['steel'])
    y_a, y_b = L / 2 - 8.0, L / 2 - 3.2                       # the deckhouse (aft of the hatch)
    zt = _deck_z(y_a) + 0.05
    walls = [AR.Wall((-3.0, y_a), (3.0, y_a)), AR.Wall((3.0, y_a), (3.0, y_b)),
             AR.Wall((3.0, y_b), (-3.0, y_b)), AR.Wall((-3.0, y_b), (-3.0, y_a))]
    port = dict(kind='win', w=0.42, h=0.42, z=zt + 1.1, frame=I['steel'], glass=I['dark'], sill_mi=I['steel'], rev=0.06, mullion=False)
    for k, Wl in enumerate(walls):
        ops = [dict(port, u=u) for u in np.arange(1.0, Wl.L - 0.5, 1.6)]
        if k == 0:
            ops = [o for o in ops if abs(o['u'] - Wl.L / 2) > 0.9]
            ops.append(dict(kind='door', u=Wl.L / 2, z=zt, w=0.8, h=1.9, frame=I['steel'], leaf=I['dark'], handle=I['steel'], sill_mi=I['steel'], rev=0.08))
        AR.wall(ms, Wl, zt - 0.4, zt + 2.4, I['house'], ops)
    ms.box((6.5, y_b - y_a + 0.5, 0.14), at=(0, (y_a + y_b) / 2, zt + 2.45), mi=I['house'])
    # the wheelhouse on top, its front windows out, the roof caved in at one corner
    w_a, w_b = y_a + 0.6, y_a + 3.4
    wh = [AR.Wall((-2.3, w_a), (2.3, w_a)), AR.Wall((2.3, w_a), (2.3, w_b)), AR.Wall((2.3, w_b), (-2.3, w_b)), AR.Wall((-2.3, w_b), (-2.3, w_a))]
    win = dict(kind='win', w=0.85, h=0.8, z=zt + 3.55, frame=I['steel'], glass=I['dark'], sill_mi=I['steel'], rev=0.06, mullion=False)
    for k, Wl in enumerate(wh):
        AR.wall(ms, Wl, zt + 2.5, zt + 4.7, I['house'], [dict(win, u=u) for u in np.arange(0.65, Wl.L - 0.4, 1.15 if k % 2 == 0 else 1.3)])
    ms.box((5.2, 3.5, 0.14), at=(0, (w_a + w_b) / 2, zt + 4.76), rot=(0.03, 0.05, 0), mi=I['house'])
    ms.box((2.0, 1.6, 0.1), at=(1.3, w_a + 0.9, zt + 4.4), rot=(0.4, -0.3, 0.1), mi=I['steel'])
    # bridge wings (one torn and hanging), a mast and a lamp bracket on the wheelhouse
    ms.box((1.2, 1.1, 0.1), at=(-2.9, w_a + 0.7, zt + 2.5), mi=I['house'])
    ms.box((1.2, 1.1, 0.1), at=(3.0, w_a + 0.7, zt + 2.2), rot=(0.1, 0.55, 0.0), mi=I['house'])
    ms.cyl(0.07, 0.05, 3.2, at=(0, w_b - 0.6, zt + 4.8), rot=(0.08, 0.04, 0), seg=6, mi=I['steel'])
    ms.box((1.4, 0.08, 0.08), at=(0, w_b - 0.55, zt + 7.2), rot=(0.08, 0.04, 0), mi=I['steel'])
    # the funnel, tilted, with a rusted cap
    ms.cyl(0.75, 0.62, 3.2, at=(0, y_b + 1.1, zt + 2.4), rot=(0.12, 0.05, 0), seg=14, mi=I['funnel'])
    ms.cyl(0.66, 0.66, 0.12, at=(0, y_b + 1.48, zt + 5.55), rot=(0.12, 0.05, 0), seg=14, mi=I['dark'])
    # davits (one bent over), vents, bollards
    for s_, bend in ((-1, 0.0), (1, 0.9)):
        for y in (y_a + 0.5, y_b - 0.4):
            ms.tube([(s_ * 3.3, y, zt + 2.5), (s_ * 3.4, y, zt + 3.9), (s_ * (3.6 + bend), y, zt + 4.4 - bend * 0.8)], [0.07] * 3, seg=6, mi=I['steel'])
    for y in (L / 2 - 1.2, 2.6):
        for s_ in (-1, 1):
            ms.cyl(0.14, 0.14, 0.45, at=(s_ * 2.9, y, _deck_z(y) + 0.05), seg=8, mi=I['steel'])
    ms.tube([(-1.8, 2.3, _deck_z(2.3)), (-1.8, 2.3, _deck_z(2.3) + 1.4), (-1.8, 1.9, _deck_z(2.3) + 1.7)], [0.18, 0.18, 0.2], seg=8, mi=I['steel'])
    stern = ms.obj(f'{name}._stern', c, mats_, sharp=40, recalc=False)

    # ---- bow half: shell stove in on the starboard bow, the open hold, windlass, foremast, the fallen derrick
    mbw = C.MB()
    Hb = Hull(mbw)
    Hb.build(stations(CUT_BOW + 2.8, -L / 2, cuts=(CUT_BOW,)), I, 'bow', CUT_BOW, seed=7)
    Hb.inner('bow', CUT_BOW, I)
    Hb.frames('bow', CUT_BOW, I, seed=8)
    # stove in: where the bow struck the reef the plating is pushed in, deepest at the centre, crumpled
    ctr = Vector((3.0, -12.0, -0.2)); rad = 2.8
    for v in mbw.bm.verts:
        if v.co.x <= 0.2 or v[Hb.lp] < 0.9:
            continue
        d = (Vector((v.co.x * 0.4, v.co.y, v.co.z)) - Vector((ctr.x * 0.4, ctr.y, ctr.z))).length
        if d < rad:
            k = (1 - d / rad) ** 1.6
            v.co.x -= k * (1.5 + 0.5 * vn(v.co.y * 3.1 + v.co.z * 2.3, 9))
            v.co.z += k * 0.3 * (vn(v.co.y * 4.0, 11) - 0.5)
    _hold(mbw, I, HATCH_BOW[1], HATCH_BOW[0], -T + 1.0)
    zf = _deck_z(-14.0)
    for s_ in (-1, 1):                                       # the windlass
        mbw.cyl(0.32, 0.32, 0.5, at=(s_ * 0.5, -14.0, zf + 0.55), rot=(0, math.pi / 2, 0), seg=10, mi=I['steel'])
    mbw.box((1.6, 0.8, 0.5), at=(0, -14.0, zf + 0.3), mi=I['steel'])
    for s_ in (-1, 1):                                       # bitts
        for y in (-15.4, -6.0):
            mbw.cyl(0.14, 0.14, 0.5, at=(s_ * 1.6 if y < -10 else s_ * 3.0, y, _deck_z(y) + 0.05), seg=8, mi=I['steel'])
    # the foremast stump and its derrick, fallen into the hold
    mbw.cyl(0.24, 0.2, 3.6, at=(0, HATCH_BOW[0] - 0.9, _deck_z(HATCH_BOW[0] - 0.9)), rot=(0.06, -0.12, 0), seg=10, mi=I['steel'])
    yb0 = HATCH_BOW[0] - 0.6
    mbw.cyl(0.13, 0.09, 8.2, at=(0.2, yb0, _deck_z(yb0) + 0.6), rot=(-1.35, 0.0, 0.25), seg=8, mi=I['steel'])
    mbw.tube([(0.2, yb0, _deck_z(yb0) + 3.6), (1.2, -7.0, _deck_z(-7.0) + 1.2), (2.0, -5.0, -0.6)], [0.025] * 3, seg=4, mi=I['steel'])
    # the anchor stowed in the starboard hawse pipe
    sh = (L / 2 + 14.6) / L
    hb, hbb, zk, zd, r = form(sh)
    hx = hb - 0.05
    chain = [(hx + 0.05, -14.6 + stem_shift(sh, zd - 0.7, zk, zd), zd - 0.7)]
    for t in np.linspace(0.15, 1, 6):
        chain.append((hx + 0.25 + 0.6 * t, -14.6 - 1.2 * t, zd - 0.7 - (zd + 2.6) * t ** 1.3))
    mbw.cyl(0.32, 0.32, 0.12, at=(hx - 0.02, -14.6 + stem_shift(sh, zd - 0.7, zk, zd), zd - 0.7), rot=(0, math.pi / 2, 0), seg=10, mi=I['steel'])
    bow = mbw.obj(f'{name}._bow', c, mats_, sharp=40, recalc=False)
    return c, root, M, stern, bow


def _rest(o):
    """store every vertex's position before the hull is posed as the 'rest' attribute"""
    me = o.data
    a = me.attributes.get('rest') or me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT')
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co)
    a.data.foreach_set('vector', co)


def _uv_islands(o):
    """the UV islands of a mesh: lists of polygon indices (faces joined across edges whose UVs agree)"""
    me = o.data
    uv = me.uv_layers[0].data
    par = list(range(len(me.polygons)))

    def find(i):
        while par[i] != i:
            par[i] = par[par[i]]; i = par[i]
        return i
    seen = {}
    for p in me.polygons:
        n = p.loop_total
        for k in range(n):
            la, lb = p.loop_start + k, p.loop_start + (k + 1) % n
            va, vb = me.loops[la].vertex_index, me.loops[lb].vertex_index
            key = (min(va, vb), max(va, vb))
            ua = tuple(round(x, 5) for x in uv[la].uv); ub = tuple(round(x, 5) for x in uv[lb].uv)
            ent = (p.index, {va: ua, vb: ub})
            if key in seen:
                q, m = seen[key]
                if m.get(va) == ua and m.get(vb) == ub:
                    par[find(p.index)] = find(q)
            else:
                seen[key] = ent
    isl = {}
    for p in me.polygons:
        isl.setdefault(find(p.index), []).append(p.index)
    return list(isl.values())


def _uv_weighted(objs, weights, deep=-1.0, deep_w=0.3):
    """one UV atlas over objs: each object's islands scaled by its weight (the reef gets fewer texels than the hull),
    and islands lying deep under water (mean z below `deep`) by deep_w, then packed again"""
    C.uv_atlas(objs)
    for o, w in zip(objs, weights):
        me = o.data
        uv = me.uv_layers[0]
        a = np.empty(len(uv.data) * 2, np.float32); uv.data.foreach_get('uv', a); a = a.reshape(-1, 2)
        mw = o.matrix_world
        for isl in _uv_islands(o):
            loops = [l for i in isl for l in range(me.polygons[i].loop_start, me.polygons[i].loop_start + me.polygons[i].loop_total)]
            z = np.mean([(mw @ me.polygons[i].center).z for i in isl])
            k = w * (deep_w if z < deep else 1.0)
            if k == 1.0:
                continue
            ctr = a[loops].mean(0)
            a[loops] = (a[loops] - ctr) * k + ctr
        uv.data.foreach_set('uv', a.ravel())
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    try:
        bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, scale=True, margin_method='FRACTION', margin=0.003, shape_method='CONCAVE')
    except TypeError:
        bpy.ops.uv.pack_islands(rotate=True, margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')


def shipwreck(res=2048, quality=66):
    """a 34 m coaster broken in two on a reef (see the module header). Origin on the waterline."""
    name = 'shipwreck'
    C.include_all()
    rng = np.random.default_rng(17)
    c, root, M, stern, bow = build(rng)
    for o in (stern, bow):
        _rest(o)
    # pose: the stern settled deep and listing to port, the bow thrown up on the reef and listing to starboard
    stern.data.transform(Matrix.Translation((0, 0.6, -1.6)) @ Euler((math.radians(1.5), math.radians(-14), math.radians(6))).to_matrix().to_4x4())
    bow.data.transform(Matrix.Translation((0.4, -1.8, -0.5)) @ Euler((math.radians(-8), math.radians(-10), math.radians(-9))).to_matrix().to_4x4())
    body = C.join([stern, bow], f'{name}.Hull')
    body.parent = root
    parts = [body]
    for k, (sz, at) in enumerate([((14, 9, 3.2), (-2, -12, -3.4)), ((10, 8, 2.6), (6, 6, -3.0)), ((12, 7, 2.4), (-6, 8, -2.9)), ((7, 6, 2.8), (5, -6, -3.0))]):
        r = rock_mesh(f'{name}.reef{k}', c, root, sz, 40 + k, planes=4, rough=0.14, facet=0.3, sub=4, sink=0.0)
        r.data.materials.append(M['coral'])
        C.decimate(r, 260)
        r.data.transform(Matrix.Translation(at))
        parts.append(r)
    root['kind'] = 'wreck'; root['waterline'] = 0.0
    st = C._set_lc_exclude(c.name)          # only this asset in the view layer, so its objects can be selected
    try:
        _uv_weighted(parts, [1.0] + [0.35] * (len(parts) - 1))
    finally:
        for lc, ex in st:
            lc.exclude = ex
    log = {'bake': C.bake(name, parts, res, skip_uv=True, drip=0.6)}
    log['lod1'] = A.lod1(name, 760)
    log['ship'] = C.ship(name, CAT, quality=quality)
    C.include_all()
    C.save()
    return log

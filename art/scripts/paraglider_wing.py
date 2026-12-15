# Sky Runner paraglider trike: the ram-air wing (canopy, ribs, stabilos), its line cascades, the risers and the
# brake toggles. build(q) returns mesh builders with explicit UVs into the wing atlas (paraglider_tex.py paints it).
# Design frame (f forward, r right, u up), metres; origin on the ground under the hang point.
import math
from mathutils import Vector, Matrix
import paraglider_common as C
from paraglider_common import V, MB, tube, revolve, rbox, strip, prism, frame_from
from paraglider_chassis import HANG, HANG_R, EYE

FLAT_SPAN = 12.0      # m, laid flat
FLAT_AREA = 34.0      # m^2, laid flat
NCELL = 48
ARC_R = 6.5           # the spanwise arc's radius
CANOPY_U = HANG[2] + 7.50   # the root rib's lower surface (at the 30% chord point) above the ground
TRIM_PITCH = -2.0     # deg, the chord's angle (leading edge up +) with the hang line vertical: the rigging angle at trim
RISER_LEN = 0.50
OPEN_X = 0.055        # the cell openings: the lower surface starts this far back from the nose
CLOSED_TIP_CELLS = 3  # closed cells at each tip
ROWS = {'A': 0.10, 'B': 0.31, 'C': 0.55, 'D': 0.76}
BRAKE_X = 0.995


def _chord_shape(x):
    return math.sqrt(max(0.0, 1 - 0.93 * x * x))


def _c0():
    n = 2000
    s = sum(_chord_shape(-1 + 2 * (i + 0.5) / n) for i in range(n)) * 2 / n
    return FLAT_AREA / (FLAT_SPAN / 2 * s)


C0 = _c0()


def chord(s):
    return C0 * _chord_shape(s / (FLAT_SPAN / 2))


def le_f(s):
    """the leading edge's forward position relative to the root's 30 % chord point: the 80 % chord line is nearly
    straight, so the trailing edge stays almost straight while the leading edge sweeps back to the tips (a crescent)"""
    x = s / (FLAT_SPAN / 2)
    return 0.8 * chord(s) - 0.5 * C0 - 0.25 * x * x


def airfoil(x, s):
    """the rib's section: (upper, lower) heights over the chord line, in chords"""
    t = 0.155 - 0.03 * abs(s) / (FLAT_SPAN / 2)
    yt = 5 * t * (0.2969 * math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
    yc = 0.035 * 4 * x * (1 - x) * (1 - 0.45 * x) - 0.012 * x ** 6 * 0
    return yc + yt, yc - yt * 0.55


def point(s, x, h):
    """a canopy point: flat span position s, chord fraction x (0 nose .. 1 tail), height h (in chords) over the chord
    line, measured along the rib's own up (the rib leans with the arc); the whole wing pitched by TRIM_PITCH about
    the root's 30 % chord point"""
    th = s / ARC_R
    c = chord(s)
    fwd = le_f(s) - x * c
    hh = h * c
    lat = ARC_R * math.sin(th) + hh * math.sin(th)
    du = ARC_R * math.cos(th) - ARC_R + hh * math.cos(th)
    p = math.radians(TRIM_PITCH)
    f2 = fwd * math.cos(p) - du * math.sin(p)
    u2 = fwd * math.sin(p) + du * math.cos(p)
    return V(f2, lat, CANOPY_U + u2)


def up_dir(s):
    th = s / ARC_R
    return V(0, math.sin(th), math.cos(th)) - V(0, 0, 0)


def rib_s(j):
    return -FLAT_SPAN / 2 + FLAT_SPAN * j / NCELL


# ---------------------------------------------------------------- the atlas layout (UV)
def uv_top(s, x):
    return (0.01 + 0.98 * (s + FLAT_SPAN / 2) / FLAT_SPAN, 0.005 + 0.45 * x)


def uv_bot(s, x):
    return (0.01 + 0.98 * (s + FLAT_SPAN / 2) / FLAT_SPAN, 0.505 + 0.45 * x)


SWATCH = ['line_A', 'line_B', 'line_C', 'line_brake', 'riser', 'maillon', 'carabiner', 'toggle', 'toggle_trim', 'pulley', 'line_main', 'stabilo']


def sw(name):
    i = SWATCH.index(name)
    return (0.335 + (i + 0.5) * 0.054, 0.98)


def uv_rib(x, y):
    return (0.01 + 0.30 * x, 0.966 + 0.028 * max(0.0, min(1.0, (y + 0.06) / 0.20)))


# ---------------------------------------------------------------- the canopy
def canopy(q):
    mb = MB()
    sub = (4, 2, 0)[q]           # span stations between two ribs (billow)
    nx = (30, 16, 9)[q]
    xs = [0.5 - 0.5 * math.cos(math.pi * k / (nx - 1)) for k in range(nx)]
    # make sure the opening's edge is a chord station
    xs = sorted(set([round(x, 5) for x in xs] + [OPEN_X]))
    stations = []                 # (s, t within the cell, cell index)
    for j in range(NCELL):
        for k in range(sub + 1):
            stations.append((rib_s(j) + FLAT_SPAN / NCELL * k / (sub + 1), k / (sub + 1), j))
    stations.append((FLAT_SPAN / 2, 0.0, NCELL - 1))

    def billow(t, x, upper):
        if t == 0.0:
            return 0.0
        b = math.sin(math.pi * t)
        return (0.016 * b * math.sin(math.pi * min(1, x * 1.05)) ** 0.6) if upper else (-0.005 * b * math.sin(math.pi * x))

    def tex(s, t, x):
        # the trailing edge scallops forward between the ribs
        return x * (1 - 0.018 * math.sin(math.pi * t)) if t > 0 else x
    for upper in (True, False):
        grid = []
        for (s, t, j) in stations:
            row = []
            for x in xs:
                xx = tex(s, t, x)
                yu, yl = airfoil(max(xx, 1e-5), s)
                h = (yu if upper else yl) + billow(t, x, upper)
                row.append(point(s, xx, h))
            grid.append(row)
        verts = [p for row in grid for p in row]
        faces = []; uvs = []
        W = len(xs)
        for i in range(len(stations) - 1):
            s0 = stations[i][0]; s1 = stations[i + 1][0]; j = stations[i][2]
            open_cell = CLOSED_TIP_CELLS <= j < NCELL - CLOSED_TIP_CELLS
            for k in range(W - 1):
                if not upper and open_cell and xs[k + 1] <= OPEN_X + 1e-6:
                    continue
                fc = [i * W + k, i * W + k + 1, (i + 1) * W + k + 1, (i + 1) * W + k]
                if not upper:
                    fc = fc[::-1]
                faces.append(fc)
                uvf = uv_top if upper else uv_bot
                pts = {i * W + k: (s0, xs[k]), i * W + k + 1: (s0, xs[k + 1]), (i + 1) * W + k + 1: (s1, xs[k + 1]), (i + 1) * W + k: (s1, xs[k])}
                uvs.append([uvf(*pts[v]) for v in fc])
        mb.add(verts, faces, 'none', uvs=uvs, smooth=True)
    # the ribs, seen through the cell openings (and the end ribs closing the tips)
    if q < 2:
        nr = (24, 12, 0)[q]
        rx = [0.5 - 0.5 * math.cos(math.pi * k / (nr - 1)) for k in range(nr)]
        for j in range(NCELL + 1):
            if q == 1 and j % 2 and 0 < j < NCELL:
                continue
            s = rib_s(j)
            loop = [(x, airfoil(max(x, 1e-5), s)[0]) for x in rx] + [(x, airfoil(max(x, 1e-5), s)[1]) for x in reversed(rx[1:-1])]
            verts = [point(s, x, y) for (x, y) in loop]
            mb.add(verts, [list(range(len(loop)))], 'none', uvs=[[uv_rib(x, y) for (x, y) in loop]], smooth=False)
    # the stabilos: a small fin under each tip
    for sgn in (-1, 1):
        s = sgn * FLAT_SPAN / 2
        d = up_dir(s)
        a = point(s, 0.18, airfoil(0.18, s)[1]); b = point(s, 0.80, airfoil(0.80, s)[1])
        tip = point(s, 0.42, airfoil(0.42, s)[1]) - d * 0.42 + V(0, 0.06 * sgn, 0) - V(0, 0, 0)
        mb.add([a, b, tip], [[0, 1, 2] if sgn > 0 else [0, 2, 1]], 'none', uvs=[[sw('stabilo')] * 3], smooth=False)
    return mb


STAB_TIP = {}


def stab_tip(sgn):
    s = sgn * FLAT_SPAN / 2
    return point(s, 0.42, airfoil(0.42, s)[1]) - up_dir(s) * 0.42 + (V(0, 0.06 * sgn, 0) - V(0, 0, 0))


def attach(row_x, j):
    s = rib_s(j)
    return point(s, row_x, airfoil(row_x, s)[1])


# ---------------------------------------------------------------- risers and lines
def riser_frame(sgn):
    """the riser's bottom (at the hang point) and its unit direction, leaning out towards the half wing"""
    base = V(0, HANG_R * sgn, HANG[2])
    pts = [attach(ROWS['B'], j) for j in range(NCELL // 2 + 1, NCELL + 1) if True] if sgn > 0 else [attach(ROWS['B'], j) for j in range(0, NCELL // 2)]
    cen = sum(pts, Vector()) / len(pts)
    d = (cen - base).normalized()
    return base, d


def maillons(sgn):
    base, d = riser_frame(sgn)
    top = base + d * RISER_LEN
    fw = V(1, 0, 0) - V(0, 0, 0)
    return {'A': top + fw * 0.045, 'B': top + fw * 0.0 - d * 0.01, 'C': top - fw * 0.045}


def pulley(sgn):
    base, d = riser_frame(sgn)
    fw = V(1, 0, 0) - V(0, 0, 0)
    out = V(0, sgn, 0) - V(0, 0, 0)
    return base + d * 0.34 - fw * 0.03 + out * 0.015


LA_BANDS = ['line_A', 'line_B', 'line_C', 'line_brake', 'line_main']   # the rows of the LinesAlpha texture, bottom up
LA_HALF = 0.004     # half the width of a LinesAlpha strip (m); the line itself is the soft core of the texture


def lines(q, alpha=False):
    """the cascades: gallery lines to the canopy, middle lines, main lines to the maillons; and the brake cascade.
    alpha=False: thin prisms (the Lines object). alpha=True: the same lines as flat strips turned towards the eye point,
    for an alpha texture whose soft core filters smoothly at a distance (the LinesAlpha object)"""
    mb = MB()
    eye = V(*EYE)
    uv2name = {sw(n): n for n in LA_BANDS}

    def E(a, b, rad, uv, sides):
        if not alpha:
            prism(mb, a, b, rad, uv, sides)
            return
        a = Vector(a); b = Vector(b); t = (b - a).normalized()
        side = t.cross(eye - (a + b) / 2)
        if side.length < 1e-6:
            side = t.orthogonal()
        side = side.normalized() * max(LA_HALF, rad * 4)
        v = (LA_BANDS.index(uv2name[uv]) + 0.5) / len(LA_BANDS)
        mb.add([a - side, a + side, b + side, b - side], [[0, 1, 2, 3]], 'none',
               uvs=[[(0.0, v), (1.0, v), (1.0, v), (0.0, v)]], smooth=False)

    sides = (3, 3, 3)[q]
    rg, rm, rM = 0.0007, 0.0009, 0.0012
    if q == 2:
        rg, rm, rM = 0.0014, 0.0016, 0.0018
    groups = {'A': 'line_A', 'B': 'line_B', 'C': 'line_C', 'D': 'line_C'}
    junctions = {}
    for sgn in (-1, 1):
        M = maillons(sgn)
        js = list(range(NCELL // 2 + 1, NCELL, 2)) if sgn > 0 else list(range(NCELL // 2 - 1, 0, -2))   # 12 loaded ribs a side
        for row, x in ROWS.items():
            m = M['C'] if row == 'D' else M[row]
            P = [attach(x, j) for j in js]
            col = groups[row]
            if q == 2:
                # distance LOD: only the main lines and one line per group
                cen = sum(P, Vector()) / len(P)
                for g in range(0, 12, 4):
                    c3 = sum(P[g:g + 4], Vector()) / 4
                    j2 = m + (c3 - m) * 0.5
                    E(m, j2, rM, sw('line_main'), sides)
                    E(j2, c3, rm, sw(col), sides)
                continue
            J1 = []
            for g in range(0, 12, 2):
                cen = (P[g] + P[g + 1]) / 2
                j1 = m + (cen - m) * 0.80
                J1.append(j1)
                for k in (g, g + 1):
                    E(j1, P[k], rg, sw(col), sides)
            J2 = []
            for g in range(0, 6, 3):
                cen = sum(J1[g:g + 3], Vector()) / 3
                j2 = m + (cen - m) * 0.45
                J2.append(j2)
                for k in range(g, g + 3):
                    E(j2, J1[k], rm, sw(col), sides)
            for j2 in J2:
                E(m, j2, rM, sw('line_main'), sides)
        # the stabilo line to the B maillon
        st = stab_tip(sgn)
        E(M['B'], M['B'] + (st - M['B']) * 0.6, rm, sw('line_main'), sides)
        E(M['B'] + (st - M['B']) * 0.6, st, rg, sw('line_B'), sides)
        # brakes: 8 trailing-edge points -> 4 -> 2 -> 1 -> the pulley
        pl = pulley(sgn)
        bj = [NCELL // 2 + o * sgn for o in (2, 5, 8, 11, 14, 17, 20, 23)]
        P = [point(rib_s(j), BRAKE_X, airfoil(BRAKE_X, rib_s(j))[1]) for j in bj]
        top = pl + (sum(P, Vector()) / len(P) - pl) * 0.30
        junctions[sgn] = top
        if q == 2:
            E(pl, top, rM, sw('line_brake'), sides)
            for g in (0, 4):
                c4 = sum(P[g:g + 4], Vector()) / 4
                E(top, c4, rm, sw('line_brake'), sides)
            continue
        E(pl, top, rM, sw('line_brake'), sides)
        B1 = []
        for g in range(0, 8, 2):
            cen = (P[g] + P[g + 1]) / 2
            j1 = top + (cen - top) * 0.80
            B1.append(j1)
            for k in (g, g + 1):
                E(j1, P[k], rg, sw('line_brake'), sides)
        for g in (0, 2):
            cen = (B1[g] + B1[g + 1]) / 2
            j2 = top + (cen - top) * 0.5
            E(top, j2, rm, sw('line_brake'), sides)
            for k in (g, g + 1):
                E(j2, B1[k], rm, sw('line_brake'), sides)
    return mb


def risers(q):
    """webbing risers from the carabiner at each hang point to the maillons, with trimmers and the brake pulleys"""
    mb = MB()
    sm = (10, 6, 4)[q]
    for sgn in (-1, 1):
        base, d = riser_frame(sgn)
        M = maillons(sgn)
        out = V(0, sgn, 0) - V(0, 0, 0)
        split = base + d * 0.16
        # the carabiner: an oval ring at the hang point, its plane holding the riser's loop
        car_c = base + d * 0.035
        ring = []
        n = (16, 10, 6)[q]
        fw = V(1, 0, 0) - V(0, 0, 0)
        for k in range(n):
            a = 2 * math.pi * k / n
            ring.append(car_c + fw * 0.032 * math.cos(a) + d * 0.05 * math.sin(a))
        tube(mb, ring, 0.0055, (8, 6, 4)[q], src='none', closed=True)
        _uv(mb, sw('carabiner'))
        strip(mb, base + d * 0.06, split, 0.025, 0.004, up=out, uv=sw('riser'))
        for k, m in M.items():
            strip(mb, split, m - d * 0.012, 0.02, 0.003, up=out, uv=sw('riser'))
            # the quick link at the top of each riser strap
            ring = [m + fw * 0.009 * math.cos(2 * math.pi * i / 8) + d * 0.014 * math.sin(2 * math.pi * i / 8) for i in range(8)]
            tube(mb, ring, 0.0022, 4, src='none', closed=True)
            _uv(mb, sw('maillon'))
        if q < 2:
            # the trimmer buckle on the rear riser
            tb = split + (M['C'] - split) * 0.45
            rbox(mb, tb, (0.03, 0.012, 0.05), rr=0.004, n=1, src='none', rot=frame_from(d, out) @ Matrix.Rotation(math.pi / 2, 3, 'X'))
            _uv(mb, sw('pulley'))
        # the brake pulley
        pl = pulley(sgn)
        revolve(mb, [(0.0, -0.006), (0.014, -0.006), (0.014, 0.006), (0.0, 0.006)], pl, fw, seg=sm, src='none', smooth=False)
        _uv(mb, sw('pulley'))
    return mb


def _uv(mb, uv):
    """give every face added since the last call that has no UVs the swatch uv"""
    for i in range(len(mb.uv)):
        if mb.uv[i] is None:
            mb.uv[i] = [uv] * len(mb.f[i])


TOGGLE_REST = 0.06      # the handle's top hangs this far under the pulley at rest (hands up)
TOGGLE_TRAVEL = 0.60    # full brake pulls it this much further down


def toggle(q, sgn):
    """the brake toggle hanging from the pulley; origin at the pulley, it travels straight down (-u)"""
    mb = MB()
    pl = pulley(sgn)
    top = pl - Vector((0, 0, TOGGLE_REST))
    fw = V(1, 0, 0) - V(0, 0, 0)
    up = Vector((0, 0, 1))
    # the snap swivel: a small ring on the line, a barrel, and the eye the handle's loop is sewn through
    n_ring = (10, 8, 6)[q]
    ring = [top - up * 0.008 + fw * 0.006 * math.cos(2 * math.pi * k / n_ring) + up * 0.008 * math.sin(2 * math.pi * k / n_ring) for k in range(n_ring)]
    tube(mb, ring, 0.0013, 4, src='none', closed=True)
    revolve(mb, [(0.0, 0.0), (0.0045, 0.0), (0.0055, 0.006), (0.0055, 0.018), (0.0045, 0.024), (0.0, 0.024)],
            top - up * 0.042, up, seg=(10, 8, 6)[q], src='none', smooth=True)
    _uv(mb, sw('maillon'))
    # the handle: a soft webbing loop, padded at the bottom where the hand closes, hanging in the riser's plane
    hc = top - up * 0.115
    n = (22, 16, 10)[q]
    pts, rads = [], []
    for k in range(n):
        a = 2 * math.pi * k / n
        # a teardrop: narrow at the top where it is sewn, wide and round at the grip
        x = 0.045 * math.cos(a) * (0.25 + 0.75 * (1 - math.sin(a)) / 2)
        z = 0.068 * math.sin(a)
        pts.append(hc + fw * x + up * z)
        g = max(0.0, -math.sin(a))          # 1 at the bottom
        rads.append(0.0045 + 0.0065 * g ** 1.5)
    tube(mb, pts, rads, (8, 6, 4)[q], src='none', closed=True)
    _uv(mb, sw('toggle'))
    # the sewn tab joining the loop to the swivel's eye
    strip(mb, top - up * 0.040, top - up * 0.056, 0.014, 0.004, up=fw, uv=sw('toggle_trim'))
    return mb


def brake_line(sgn):
    """one metre of brake line hanging down from the pulley: the rig scales it to the handle's distance"""
    mb = MB()
    pl = pulley(sgn)
    prism(mb, pl, pl - Vector((0, 0, 1.0)), 0.0015, sw('line_brake'), 4)
    return mb


def build(q=0):
    return {'Canopy': canopy(q), 'Lines': lines(q), 'LinesAlpha': lines(q, alpha=True), 'Risers': risers(q),
            'ToggleL': toggle(q, -1), 'ToggleR': toggle(q, 1), 'BrakeLineL': brake_line(-1), 'BrakeLineR': brake_line(1)}


def numbers():
    """the wing's geometry, for the sidecar"""
    tips = [point(sg * FLAT_SPAN / 2, 0.3, 0) for sg in (-1, 1)]
    proj_span = (tips[1] - tips[0]).length
    # projected area: the chord's footprint seen from above
    n = 400; pa = 0.0
    for i in range(n):
        s0 = -FLAT_SPAN / 2 + FLAT_SPAN * i / n; s1 = s0 + FLAT_SPAN / n
        w = abs(point(s1, 0.3, 0).x - point(s0, 0.3, 0).x)
        pa += w * chord((s0 + s1) / 2) * math.cos(math.radians(TRIM_PITCH))
    m = maillons(1)['B']
    cen_line = (attach(ROWS['B'], NCELL // 2 + 1) - m).length
    tip_drop = point(0, 0.3, 0).z - tips[0].z
    return {'flat_span': FLAT_SPAN, 'flat_area': FLAT_AREA, 'flat_aspect': FLAT_SPAN ** 2 / FLAT_AREA,
            'projected_span': round(proj_span, 3), 'projected_area': round(pa, 2), 'projected_aspect': round(proj_span ** 2 / pa, 2),
            'root_chord': round(C0, 3), 'tip_chord': round(chord(FLAT_SPAN / 2), 3), 'cells': NCELL,
            'line_length_centre_B': round(cen_line, 3), 'riser_length': RISER_LEN,
            'hang_to_canopy': round(CANOPY_U - HANG[2], 3), 'tip_drop': round(tip_drop, 3), 'trim_chord_pitch_deg': TRIM_PITCH}

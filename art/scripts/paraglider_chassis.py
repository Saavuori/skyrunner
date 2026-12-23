# Sky Runner paraglider trike: the chassis (frame, seat, engine, cage, propeller, wheels, controls).
# build(q) returns the parts as mesh builders; q = 0 (LOD0, full detail), 1 (LOD1), 2 (LOD2).
# All dimensions in metres in the design frame (f forward, r right, u up), origin on the ground under the hang point.
import math
from mathutils import Vector, Matrix
import paraglider_common as C
from paraglider_common import V, MB, tube, revolve, rbox, bolt, weld, strip, fillet, frame_from

# ---------------------------------------------------------------- the numbers the sidecar and the rig share
HANG_R = 0.46                 # the two riser attachments, each this far from the centreline
HANG = (0.0, 0.0, 1.50)       # the hang point: the middle of the two attachments (f, r, u)
EYE = (-0.08, 0.0, 1.32)      # the seated pilot's eyes
MAIN_AXLE = (-0.15, 0.80, 0.205)   # (f, ±r, u)
MAIN_TYRE = (0.41, 0.165)          # diameter, width (16x6.50-8 tundra-style)
NOSE_AXLE = (1.50, 0.0, 0.18)
NOSE_TYRE = (0.36, 0.12)           # 14x4.00-6
STEER_TOP = (1.36, 0.0, 0.66)      # the top of the steering head; the steering axis runs down-forward from it
STEER_DIR = (0.34, 0.0, -0.94)     # down the axis (design frame), 20 deg rake
PROP_HUB = (-0.90, 0.0, 1.05)
PROP_R = 0.70
CAGE_R = 0.80
CAGE_F = (-0.80, -1.04)            # the front and rear hoops
FOOTBAR_PIVOT = (1.02, 0.0, 0.36)
THROTTLE_PIVOT = (0.22, -0.31, 0.50)


def seg(q, a, b, c):
    return (a, b, c)[q]


def sweep(mb, pts, prof, ups, src='powder', smooth=False, cap=True):
    """a profile [(x side, y up)] swept along pts, each section turned so its y follows ups[i]"""
    pts = [Vector(p) for p in pts]; n = len(pts); m = len(prof)
    verts = []
    for i in range(n):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        u = Vector(ups[i] if (isinstance(ups, list) and hasattr(ups[0], "__len__")) else ups)
        u = (u - t * u.dot(t)).normalized(); x = t.cross(u)
        for (a, b) in prof:
            verts.append(pts[i] + x * a + u * b)
    faces = []
    for i in range(n - 1):
        for k in range(m):
            k2 = (k + 1) % m
            faces.append([i * m + k, (i + 1) * m + k, (i + 1) * m + k2, i * m + k2])
    mb.add(verts, faces, src, smooth=smooth)
    if cap:
        mb.add(verts[:m], [list(range(m))], src, smooth=False)
        mb.add(verts[-m:], [list(range(m))[::-1]], src, smooth=False)


def axis_pt(t):
    """a point on the steering axis, t metres down from its top"""
    a = Vector(STEER_TOP); d = Vector(STEER_DIR).normalized()
    p = a + d * t
    return (p.x, p.y, p.z)


# ---------------------------------------------------------------- wheels
def wheel(q, center, dia, width, side=1, brake=True):
    """a bush wheel around an axle along r: tyre with knobby tread, split rim, hub, brake disc"""
    mb = MB()
    c = V(*center); ax = V(0, side, 0) - V(0, 0, 0)
    R = dia / 2; w = width / 2; rim = R * 0.52
    sg = seg(q, 32, 24, 14)
    # the tyre's section: a fat balloon around the rim
    prof = []
    nsec = seg(q, 12, 9, 6)
    for k in range(nsec + 1):
        a = -math.pi / 2 + math.pi * k / nsec          # -90 (inner bead) .. +90 (outer bead), via the tread
        rr = rim + (R - rim) * (0.5 + 0.5 * math.cos(a)) * 1.0
        rr = rim + (R - rim) * math.cos(a) ** 0.55 if math.cos(a) > 0 else rim
        ax_ = w * math.sin(a) * (1.0 if abs(a) > 0.3 else 0.98)
        prof.append((rr, ax_))
    prof = [(rim * 0.98, -w * 0.82)] + prof[1:-1] + [(rim * 0.98, w * 0.82)]
    revolve(mb, prof, c, ax, seg=sg, src='rubber')
    # tread: two staggered rows of knobs
    if q < 2:
        nk = seg(q, 22, 18, 0)
        for row, off in ((-1, 0.0), (1, 0.5)):
            for k in range(nk):
                a = 2 * math.pi * (k + off) / nk
                d = Vector((0, math.cos(a), math.sin(a)))
                # the knob sits on the tread's crown
                p = c + d * (R - 0.002) + ax * (row * w * 0.42)
                M = frame_from(d.cross(ax), d)
                C.box8(mb, p, (w * 0.62, 0.028, 0.024), src='rubber', rot=M)
    # the rim: two halves, a hub and the bolts
    revolve(mb, [(rim * 0.96, -w * 0.80), (rim, -w * 0.78), (rim, w * 0.78), (rim * 0.96, w * 0.80),
                 (rim * 0.90, w * 0.55), (rim * 0.45, w * 0.40), (0.035, w * 0.42), (0.035, -w * 0.42),
                 (rim * 0.45, -w * 0.40), (rim * 0.90, -w * 0.55), (rim * 0.96, -w * 0.80)], c, ax, seg=sg, src='rim')
    revolve(mb, [(0.0, -w - 0.02), (0.022, -w - 0.02), (0.022, w + 0.02), (0.0, w + 0.02)], c, ax, seg=seg(q, 12, 8, 6), src='alu_dark', smooth=False)
    if q == 0:
        for k in range(6):
            a = 2 * math.pi * k / 6
            d = Vector((0, math.cos(a), math.sin(a)))
            for s in (-1, 1):
                bolt(mb, c + d * rim * 0.68 + ax * s * w * 0.41, ax * s, d=0.006)
        # the valve stem
        tube(mb, [c + Vector((0, 0, 1)) * rim * 0.9 + ax * w * 0.5, c + Vector((0, 0.01, 1)) * rim * 1.02 + ax * w * 0.65], 0.003, seg=6, src='steel')
    if brake:
        # a disc on the inboard side and its caliper
        dc = c - ax * (w + 0.012)
        revolve(mb, [(0.035, -0.0025), (0.075, -0.0025), (0.075, 0.0025), (0.035, 0.0025)], dc, ax, seg=seg(q, 28, 16, 10), src='disc', smooth=False)
    return mb


def caliper(mb, center, side):
    c = V(*center); ax = V(0, side, 0)
    p = c - ax * (MAIN_TYRE[1] / 2 + 0.012) + Vector((0, 0, 0.07)) + V(0.02, 0, 0) - V(0, 0, 0)
    rbox(mb, p, (0.03, 0.045, 0.03), rr=0.006, n=2, src='alu_dark')


# ---------------------------------------------------------------- the frame
def frame(q, mb):
    big = seg(q, 16, 10, 6); mid = seg(q, 12, 8, 6); sml = seg(q, 10, 6, 4)
    R1 = 0.025; R2 = 0.02; R3 = 0.0125
    # the keel: rear cross-beam to the steering head
    keel = fillet([V(-0.46, 0, 0.31), V(1.02, 0, 0.32), V(*axis_pt(0.05))], 0.16, seg(q, 8, 4, 2))
    tube(mb, keel, R1, big)
    # the head tube on the steering axis
    tube(mb, [V(*axis_pt(-0.06)), V(*axis_pt(0.13))], 0.03, big, src='powder')
    # the rear cross-beam
    tube(mb, [V(-0.46, -0.36, 0.31), V(-0.46, 0.36, 0.31)], R1, big)
    # the uprights and the hang arms
    for s in (-1, 1):
        up = fillet([V(-0.46, 0.30 * s, 0.31), V(-0.48, 0.33 * s, 1.20), V(-0.40, 0.36 * s, 1.64),
                     V(-0.10, 0.44 * s, 1.63), V(0.03, HANG_R * s, 1.57)], 0.12, seg(q, 10, 4, 2))
        # 38 mm brushed aluminium, smooth where it passes close to the pilot's eyes
        tube(mb, up, 0.019, seg(q, 18, 8, 6), src='alu')
        # the hang bracket: a plate under the arm's end, with three trim holes (the middle one used)
        pl = V(0.0, HANG_R * s, 1.535)
        rbox(mb, pl, (0.012, 0.09, 0.08), rr=0.004, n=1, src='alu_dark', rot=None, smooth=False)
        if q == 0:
            for k in (-1, 0, 1):
                bolt(mb, V(0.03 * k, HANG_R * s, 1.555) + Vector((-0.006 * s, 0, 0)), Vector((-s, 0, 0)), d=0.006)
        # the seat-back struts to the uprights
        tube(mb, [V(-0.33, 0.24 * s, 1.05), V(-0.475, 0.325 * s, 1.05)], R3, sml)
        # the engine mount arms
        tube(mb, [V(-0.47, 0.31 * s, 0.52), V(-0.63, 0.15 * s, 0.52)], 0.016, sml)
        tube(mb, [V(-0.48, 0.33 * s, 1.12), V(-0.63, 0.15 * s, 1.12)], 0.016, sml)
        # the seat frame: side rails, front legs
        rail = fillet([V(0.36, 0.27 * s, 0.42), V(-0.12, 0.27 * s, 0.44), V(-0.34, 0.27 * s, 1.15)], 0.08, seg(q, 6, 3, 2))
        tube(mb, rail, R3, sml)
        tube(mb, [V(0.36, 0.27 * s, 0.42), V(0.40, 0.02 * s, 0.335)], R3, sml)
        tube(mb, [V(-0.12, 0.27 * s, 0.44), V(-0.44, 0.27 * s, 0.32)], R3, sml)
        # the main gear: a curved leaf spring from the cross-beam's end to the axle stub
        lp = [V(-0.46, 0.33 * s, 0.30), V(-0.40, 0.45 * s, 0.285), V(-0.30, 0.58 * s, 0.25), V(-0.19, 0.68 * s, 0.215), V(-0.15, 0.71 * s, 0.205)]
        sweep(mb, lp, [(-0.03, -0.007), (0.03, -0.007), (0.03, 0.007), (-0.03, 0.007)], [0, 0, 1], src='alu_dark')
        tube(mb, [V(MAIN_AXLE[0], 0.69 * s, MAIN_AXLE[2]), V(MAIN_AXLE[0], 0.91 * s, MAIN_AXLE[2])], 0.011, sml, src='steel')
        rbox(mb, V(-0.155, 0.6985 * s, 0.205), (0.02, 0.07, 0.07), rr=0.008, n=1, src='alu_dark')
        caliper(mb, MAIN_AXLE[:1] + (MAIN_AXLE[1] * s,) + MAIN_AXLE[2:], s)
        # bumper pads where the keel meets the seat
        if q == 0:
            for (f, u) in ((-0.46, 0.31), (0.36, 0.42)):
                weld(mb, V(f, 0.30 * s if f < 0 else 0.24 * s, u), V(0, 0, 1) - V(0, 0, 0), 0.02 if f < 0 else R3)
            weld(mb, V(-0.475, 0.325 * s, 1.05), V(0, s, 0) - V(0, 0, 0), R3)
            weld(mb, V(-0.47, 0.31 * s, 0.52), V(0.7, -0.7 * s, 0) - V(0, 0, 0), 0.016)
            weld(mb, V(-0.48, 0.33 * s, 1.12), V(0.7, -0.7 * s, 0) - V(0, 0, 0), 0.016)
            bolt(mb, V(-0.43, 0.38 * s, 0.30), Vector((0, 0, 1)), d=0.007)
            bolt(mb, V(-0.49, 0.38 * s, 0.30), Vector((0, 0, 1)), d=0.007)
    # cross bars: seat front, seat top, the bar behind the head
    tube(mb, [V(0.36, -0.27, 0.42), V(0.36, 0.27, 0.42)], R3, sml)
    tube(mb, [V(-0.339, -0.27, 1.1503), V(-0.339, 0.27, 1.1503)], R3, sml)
    tube(mb, fillet([V(-0.41, -0.36, 1.62), V(-0.44, 0.0, 1.66), V(-0.41, 0.36, 1.62)], 0.2, seg(q, 6, 3, 2)), 0.016, sml)
    # the engine mount plate
    rbox(mb, V(-0.64, 0, 0.82), (0.26, 0.010, 0.66), rr=0.03, n=seg(q, 3, 2, 1), src='alu_dark', smooth=False)
    if q == 0:
        weld(mb, V(-0.46, 0, 0.31), V(1, 0, 0) - V(0, 0, 0), R1)
        weld(mb, V(*axis_pt(0.05)), V(0.95, 0, 0.3) - V(0, 0, 0), R1)
        for s in (-1, 1):
            for u in (0.52, 1.12):
                for d in (-0.04, 0.04):
                    bolt(mb, V(-0.635, 0.15 * s + d, u), V(1, 0, 0) - V(0, 0, 0), d=0.006)
    # the fork: crown, legs, axle, steering horn (built in the NoseWheel part)


def footbar(q):
    mb = MB()
    p = Vector(FOOTBAR_PIVOT)
    tube(mb, [V(*p), V(p.x, 0, 0.50)], 0.016, seg(q, 10, 6, 4), src='powder')
    tube(mb, fillet([V(p.x - 0.05, -0.32, 0.53), V(p.x, -0.26, 0.50), V(p.x, 0.26, 0.50), V(p.x - 0.05, 0.32, 0.53)], 0.06, seg(q, 5, 3, 1)),
         0.014, seg(q, 10, 6, 4), src='powder')
    for s in (-1, 1):
        # a stirrup plate and a rubber pad where each foot pushes
        rbox(mb, V(p.x + 0.01, 0.24 * s, 0.52), (0.13, 0.03, 0.09), rr=0.008, n=seg(q, 2, 1, 1), src='rubber',
             rot=Matrix.Rotation(0.25, 3, 'X'))
        if q < 2:
            tube(mb, fillet([V(p.x - 0.03, 0.30 * s, 0.51), V(p.x - 0.07, 0.30 * s, 0.60), V(p.x - 0.07, 0.19 * s, 0.60), V(p.x - 0.03, 0.19 * s, 0.51)], 0.03, 3),
                 0.006, 6, src='alu_dark')
    revolve(mb, [(0.0, -0.03), (0.024, -0.03), (0.024, 0.03), (0.0, 0.03)], V(*p) + Vector((0, 0, 0.02)), Vector((0, 0, 1)), seg=seg(q, 12, 8, 6), src='alu_dark', smooth=False)
    if q == 0:
        bolt(mb, V(*p) + Vector((0, 0, 0.05)), Vector((0, 0, 1)), d=0.008)
    return mb


def nose_fork(q):
    """the steering part: head stem, horn, fork crown, legs, mudguard; the wheel is its own part"""
    mb = MB()
    sm = seg(q, 10, 6, 4)
    tube(mb, [V(*axis_pt(-0.10)), V(*axis_pt(0.17))], 0.017, sm, src='steel')
    # the steering horn with the cable ends
    tube(mb, [V(*axis_pt(-0.08)) + V(0, -0.11, 0), V(*axis_pt(-0.08)) + V(0, 0.11, 0)], 0.011, sm, src='alu_dark')
    crown = Vector(axis_pt(0.17))
    rbox(mb, V(*crown), (0.05, 0.19, 0.035), rr=0.01, n=seg(q, 2, 1, 1), src='alu_dark')
    for s in (-1, 1):
        tube(mb, [V(crown.x, 0.075 * s, crown.z), V(NOSE_AXLE[0] - 0.005, 0.075 * s, NOSE_AXLE[2] + 0.02)], 0.014, sm, src='powder')
        rbox(mb, V(NOSE_AXLE[0], 0.075 * s, NOSE_AXLE[2]), (0.045, 0.02, 0.05), rr=0.008, n=1, src='alu_dark')
    tube(mb, [V(NOSE_AXLE[0], -0.09, NOSE_AXLE[2]), V(NOSE_AXLE[0], 0.09, NOSE_AXLE[2])], 0.008, sm, src='steel')
    # a short mudguard over the tyre
    if q < 2:
        R = NOSE_TYRE[0] / 2 + 0.03
        nn = seg(q, 9, 5, 3)
        angs = [math.radians(35 + 110 * k / (nn - 1)) for k in range(nn)]
        pts = [V(NOSE_AXLE[0] + R * math.cos(a), 0, NOSE_AXLE[2] + R * math.sin(a)) for a in angs]
        ups = [V(math.cos(a), 0, math.sin(a)) - V(0, 0, 0) for a in angs]
        sweep(mb, pts, [(-0.065, -0.002), (0.065, -0.002), (0.065, 0.002), (-0.065, 0.002)], ups, src='powder', smooth=False)
    return mb


# ---------------------------------------------------------------- the seat and the harness
def seat(q, mb):
    n = seg(q, 3, 2, 1)
    tilt = Matrix.Rotation(math.radians(-5), 3, 'X')
    rbox(mb, V(0.12, 0, 0.49), (0.44, 0.46, 0.09), rr=0.035, n=n, src='seat', rot=tilt)
    back = Matrix.Rotation(math.radians(-17.6), 3, 'X')
    rbox(mb, V(-0.235, 0, 0.83), (0.44, 0.08, 0.64), rr=0.035, n=n, src='seat', rot=back)
    rbox(mb, V(-0.355, 0, 1.20), (0.24, 0.08, 0.13), rr=0.03, n=n, src='seat', rot=back)
    # side bolsters with orange panels
    for s in (-1, 1):
        rbox(mb, V(0.10, 0.215 * s, 0.53), (0.06, 0.36, 0.07), rr=0.025, n=n, src='seat_trim', rot=Matrix.Rotation(math.radians(-5), 3, 'X') @ Matrix.Rotation(math.radians(90), 3, 'Z'))
        rbox(mb, V(-0.215, 0.215 * s, 0.80), (0.06, 0.06, 0.50), rr=0.025, n=n, src='seat_trim', rot=back)
    if q == 2:
        return
    # the 4-point harness lying on the empty seat, and its buckle
    W = 0.045
    for s in (-1, 1):
        sp = [V(-0.33, 0.09 * s, 1.15), V(-0.29, 0.085 * s, 1.03), V(-0.20, 0.08 * s, 0.77), V(-0.15, 0.07 * s, 0.60),
              V(-0.08, 0.05 * s, 0.552), V(0.10, 0.02 * s, 0.548)]
        for a, b in zip(sp, sp[1:]):
            strip(mb, a, b, W, 0.004, src='webbing', up=V(0.3, 0, 1) - V(0, 0, 0) if a.z < 0.6 else V(1, 0, 0.3) - V(0, 0, 0))
        lp = [V(-0.04, 0.235 * s, 0.56), V(0.02, 0.17 * s, 0.552), V(0.11, 0.04 * s, 0.548)]
        for a, b in zip(lp, lp[1:]):
            strip(mb, a, b, W, 0.004, src='webbing')
        # adjusters
        rbox(mb, V(-0.18, 0.078 * s, 0.72), (0.055, 0.03, 0.012), rr=0.004, n=1, src='steel',
             rot=Matrix.Rotation(math.radians(-17), 3, 'X'))
    revolve(mb, [(0.0, 0.0), (0.04, 0.0), (0.04, 0.014), (0.0, 0.014)], V(0.12, 0, 0.548), Vector((0, 0, 1)), seg=seg(q, 16, 10, 6), src='steel', smooth=False)
    revolve(mb, [(0.0, 0.014), (0.026, 0.014), (0.026, 0.02), (0.0, 0.02)], V(0.12, 0, 0.548), Vector((0, 0, 1)), seg=seg(q, 16, 10, 6), src='red', smooth=False)


# ---------------------------------------------------------------- the engine, the exhaust, the tank
def engine(q, mb):
    sm = seg(q, 16, 10, 6)
    # crankcase and the belt reduction housing up to the propeller shaft
    rbox(mb, V(-0.72, 0, 0.62), (0.24, 0.16, 0.20), rr=0.035, n=seg(q, 3, 2, 1), src='engine')
    rbox(mb, V(-0.825, 0, 0.84), (0.20, 0.05, 0.60), rr=0.07, n=seg(q, 4, 2, 1), src='engine')
    # the cylinder: lying to the right, its fins and head
    cyl_c = V(-0.72, 0.0, 0.64); ax = V(0, 1, 0) - V(0, 0, 0)
    revolve(mb, [(0.046, 0.10), (0.046, 0.30)], cyl_c, ax, seg=sm, src='engine')
    nf = seg(q, 9, 5, 3)
    for k in range(nf):
        a = 0.125 + 0.15 * k / (nf - 1)
        r_ = 0.086 if k < nf - 2 else 0.078
        revolve(mb, [(0.046, a - 0.003), (r_, a - 0.0025), (r_, a + 0.0025), (0.046, a + 0.003)], cyl_c, ax, seg=sm, src='fins', smooth=q > 0)
    revolve(mb, [(0.0, 0.30), (0.07, 0.30), (0.07, 0.32), (0.035, 0.335), (0.0, 0.335)], cyl_c, ax, seg=sm, src='fins', smooth=False)
    # the spark plug and its boot, the lead to the coil
    tube(mb, [cyl_c + ax * 0.335, cyl_c + ax * 0.37], 0.009, 8, src='steel')
    tube(mb, [cyl_c + ax * 0.36, cyl_c + ax * 0.39 + Vector((0, 0, 0.03))], 0.012, 8, src='rubber')
    if q < 2:
        tube(mb, fillet([cyl_c + ax * 0.39 + Vector((0, 0, 0.03)), V(-0.70, 0.30, 0.82), V(-0.66, 0.12, 0.86)], 0.05, 4), 0.004, 6, src='rubber')
        rbox(mb, V(-0.6635, 0.08, 0.86), (0.05, 0.06, 0.06), rr=0.01, n=1, src='engine')
    # carburettor and air filter on the left, the electric starter under it
    tube(mb, [V(-0.72, -0.08, 0.68), V(-0.72, -0.16, 0.68)], 0.022, sm, src='fins')
    revolve(mb, [(0.0, 0.0), (0.03, 0.0), (0.055, 0.02), (0.058, 0.12), (0.045, 0.14), (0.0, 0.14)], V(-0.72, -0.16, 0.68), V(0, -1, 0) - V(0, 0, 0), seg=sm, src='foam')
    tube(mb, [V(-0.69, -0.08, 0.54), V(-0.69, -0.20, 0.54)], 0.032, sm, src='alu_dark')
    # the propeller drive: hub bearing boss
    revolve(mb, [(0.05, 0.0), (0.05, 0.04), (0.035, 0.05)], V(*PROP_HUB) + V(0.05, 0, 0) - V(0, 0, 0), V(-1, 0, 0) - V(0, 0, 0), seg=sm, src='alu_dark')
    # rubber engine mounts
    for (r, u) in ((-0.05, 0.56), (0.05, 0.56), (-0.05, 0.70), (0.05, 0.70)):
        tube(mb, [V(-0.645, r, u), V(-0.60 - 0.0, r, u)], 0.014, 8, src='rubber')
    # the expansion chamber and silencer on the right
    path = fillet([V(-0.72, 0.18, 0.585), V(-0.69, 0.26, 0.50), V(-0.66, 0.37, 0.55), V(-0.69, 0.41, 0.76), V(-0.73, 0.37, 0.95)], 0.07, seg(q, 6, 3, 2))
    n = len(path)
    rads = []
    for i in range(n):
        t = i / (n - 1)
        rads.append(0.019 + 0.034 * math.sin(math.pi * min(1, t * 1.15)) ** 0.8 if t < 0.87 else 0.013)
    tube(mb, path, rads, sm, src='stainless')
    tube(mb, [V(-0.74, 0.34, 0.98), V(-0.80, 0.29, 1.22)], 0.046, sm, src='stainless')
    tube(mb, [V(-0.80, 0.29, 1.22), V(-0.84, 0.27, 1.27)], 0.017, 10, src='stainless')
    if q < 2:
        for t in (0.15, 0.85):
            p = V(-0.74, 0.34, 0.98).lerp(V(-0.80, 0.29, 1.22), t)
            weld(mb, p, V(-0.06, -0.05, 0.24) - V(0, 0, 0), 0.046, src='alu_dark', w=0.008)
        # springs holding the exhaust joint
        for k in (-1, 1):
            tube(mb, [V(-0.72, 0.19 + 0.02 * k, 0.56), V(-0.70, 0.24 + 0.02 * k, 0.50)], 0.004, 6, src='steel')
    # the fuel tank under the engine, its cap, the fuel line to the carburettor
    rbox(mb, V(-0.62, 0, 0.40), (0.42, 0.22, 0.17), rr=0.04, n=seg(q, 3, 2, 1), src='tank')
    revolve(mb, [(0.0, 0.0), (0.03, 0.0), (0.03, 0.025), (0.0, 0.025)], V(-0.62, -0.12, 0.485), Vector((0, 0, 1)), seg=seg(q, 14, 8, 6), src='red', smooth=False)
    if q < 2:
        tube(mb, fillet([V(-0.56, -0.06, 0.48), V(-0.58, -0.10, 0.60), V(-0.70, -0.12, 0.68)], 0.05, 4), 0.004, 6, src='tank')
        # straps holding the tank
        for r in (-0.13, 0.13):
            strip(mb, V(-0.62, r, 0.49), V(-0.62, r, 0.315), 0.025, 0.003, src='webbing', up=(0, 0, 0) and V(1, 0, 0) - V(0, 0, 0))
        # the battery box on the left mount arm
        rbox(mb, V(-0.56, -0.24, 0.62), (0.10, 0.08, 0.12), rr=0.008, n=1, src='engine')


def cage(q, mb):
    ring = seg(q, 64, 40, 24)
    hub = Vector(PROP_HUB)
    for f in CAGE_F:
        pts = [V(f, CAGE_R * math.cos(2 * math.pi * k / ring), hub.z + CAGE_R * math.sin(2 * math.pi * k / ring)) for k in range(ring)]
        tube(mb, pts, 0.014, seg(q, 10, 6, 4), src='alu', closed=True)
    # struts between the hoops
    ns = seg(q, 12, 8, 6)
    for k in range(ns):
        a = 2 * math.pi * (k + 0.5) / ns
        p = (CAGE_R * math.cos(a), hub.z + CAGE_R * math.sin(a))
        tube(mb, [V(CAGE_F[0], p[0], p[1]), V(CAGE_F[1], p[0], p[1])], 0.009, seg(q, 8, 6, 4), src='alu')
        if q == 0:
            for f in CAGE_F:
                revolve(mb, [(0.0, -0.022), (0.02, -0.022), (0.02, 0.022), (0.0, 0.022)], V(f, p[0], p[1]),
                        V(0, math.cos(a + math.pi / 2), math.sin(a + math.pi / 2)) - V(0, 0, 0), seg=8, src='alu_dark', smooth=False)
    # spokes from the front hoop into the frame
    for (adeg, tgt) in ((62, (-0.41, 0.36, 1.62)), (118, (-0.41, -0.36, 1.62)), (8, (-0.62, 0.15, 1.12)), (172, (-0.62, -0.15, 1.12)),
                        (-62, (-0.47, 0.31, 0.52)), (-118, (-0.47, -0.31, 0.52))):
        a = math.radians(adeg)
        p = V(CAGE_F[0], CAGE_R * math.cos(a), hub.z + CAGE_R * math.sin(a))
        t = V(*tgt)
        tube(mb, [p, t], 0.011, seg(q, 8, 6, 4), src='alu')
        if q == 0:
            bolt(mb, t + (p - t).normalized() * 0.03, (p - t).cross(Vector((0, 0, 1))).normalized() if abs((p - t).normalized().z) < 0.9 else Vector((1, 0, 0)), d=0.006)
    # the net on the pilot's side: radial cords and rings
    if q < 2:
        fn = CAGE_F[0] + 0.015
        nr = seg(q, 24, 12, 0)
        for k in range(nr):
            a = 2 * math.pi * k / nr
            C.prism(mb, V(fn, 0.16 * math.cos(a), hub.z + 0.16 * math.sin(a)), V(fn, CAGE_R * math.cos(a), hub.z + CAGE_R * math.sin(a)), 0.0025, sides=3, src='net')
        for rr in ((0.35, 0.55, 0.72) if q == 0 else (0.5,)):
            pts = [V(fn, rr * math.cos(2 * math.pi * k / 48), hub.z + rr * math.sin(2 * math.pi * k / 48)) for k in range(48)]
            tube(mb, pts, 0.0025, 3, src='net', closed=True)
    # the tail skid under the cage
    rbox(mb, V(sum(CAGE_F) / 2, 0, hub.z - CAGE_R - 0.03), (0.30, 0.05, 0.05), rr=0.015, n=seg(q, 2, 1, 1), src='rubber')


def controls(q, mb):
    """the instrument pod and the wind deflector (static), the kill switch"""
    head = Vector(axis_pt(-0.06))
    # instrument stalk and pod facing the pilot
    tube(mb, fillet([V(head.x - 0.04, 0, head.z + 0.0), V(1.27, 0, 0.78)], 0.03, 2), 0.009, seg(q, 8, 6, 4), src='alu_dark')
    tilt = Matrix.Rotation(math.radians(35), 3, 'X')
    rbox(mb, V(1.26, 0, 0.80), (0.13, 0.03, 0.085), rr=0.01, n=seg(q, 2, 1, 1), src='engine', rot=tilt)
    rbox(mb, V(1.245, 0, 0.806), (0.10, 0.006, 0.06), rr=0.002, n=1, src='screen', rot=tilt, smooth=False)
    # the wind deflector: a small curved clear screen
    nx = seg(q, 12, 6, 3); ny = seg(q, 4, 2, 1)
    verts = []; faces = []
    for side in (0, 1):
        for j in range(ny + 1):
            for i in range(nx + 1):
                x = -0.21 + 0.42 * i / nx; y = j / ny
                f = 1.40 - 0.24 * y * math.tan(math.radians(32)) - 0.07 * (x / 0.21) ** 2
                u = 0.70 + 0.24 * y * math.cos(math.radians(8)) - 0.025 * (x / 0.21) ** 2 * 0
                off = 0.002 if side else -0.002
                verts.append(V(f + off, x, u))
    W = nx + 1
    for side in (0, 1):
        o = side * W * (ny + 1)
        for j in range(ny):
            for i in range(nx):
                qd = [o + j * W + i, o + j * W + i + 1, o + (j + 1) * W + i + 1, o + (j + 1) * W + i]
                faces.append(qd if side else qd[::-1])
    o = W * (ny + 1)
    for i in range(nx):      # top and bottom rims
        faces.append([ny * W + i, ny * W + i + 1, o + ny * W + i + 1, o + ny * W + i][::-1])
        faces.append([i, i + 1, o + i + 1, o + i])
    mb.add(verts, faces, 'glass', smooth=True)
    for s in (-1, 1):
        tube(mb, [V(1.37, 0.12 * s, 0.70), V(head.x + 0.0, 0.04 * s, head.z - 0.02)], 0.006, 6, src='alu_dark')
    # kill switch and start button by the throttle
    rbox(mb, V(0.30, -0.29, 0.46), (0.07, 0.04, 0.04), rr=0.006, n=1, src='engine')
    tube(mb, [V(0.30, -0.29, 0.48), V(0.30, -0.29, 0.50)], 0.008, 8, src='red')


def throttle(q):
    mb = MB()
    p = Vector(THROTTLE_PIVOT)
    ax = V(0, 1, 0) - V(0, 0, 0)
    revolve(mb, [(0.0, -0.02), (0.03, -0.02), (0.03, 0.02), (0.0, 0.02)], V(*p), ax, seg=seg(q, 14, 8, 6), src='alu_dark', smooth=False, cap0=False)
    # the lever, idle position: leaning back 20 deg
    a = math.radians(-20)
    top = V(p.x + 0.20 * math.sin(a), p.y, p.z + 0.20 * math.cos(a))
    tube(mb, [V(*p), top], 0.008, seg(q, 8, 6, 4), src='alu_dark')
    revolve(mb, [(0.0, -0.02), (0.016, -0.02), (0.019, 0.0), (0.016, 0.03), (0.0, 0.035)], top, (top - V(*p)).normalized(), seg=seg(q, 12, 8, 6), src='yellow', cap0=False)
    if q == 0:
        bolt(mb, V(*p) + V(0, -0.02, 0) - V(0, 0, 0), V(0, -1, 0) - V(0, 0, 0), d=0.008)
    return mb


# ---------------------------------------------------------------- the propeller
def propeller(q):
    """three carbon blades, pusher; it turns clockwise seen from the pilot's seat looking aft... see the sidecar"""
    mb = MB()
    hub = V(*PROP_HUB); axf = V(1, 0, 0) - V(0, 0, 0)     # forward
    nb = 3; P = 0.80   # pitch (m)
    ns = seg(q, 12, 7, 4); npf = seg(q, 10, 6, 4)
    for b in range(nb):
        a0 = 2 * math.pi * b / nb + 0.3
        er = Vector((0, 0, 0)) + (V(0, math.cos(a0), math.sin(a0)) - V(0, 0, 0))
        # the blade moves along et (the prop turns about +forward, right-handed)
        et = axf.cross(er)
        rings = []
        for i in range(ns):
            t = i / (ns - 1)
            r = 0.085 + (PROP_R - 0.085) * t
            chord = 0.045 + 0.055 * math.sin(math.pi * min(1.0, 0.2 + t * 0.9)) ** 0.8
            chord = max(0.032, chord * (1 - 0.3 * t))
            th = chord * (0.18 - 0.10 * t)
            beta = math.atan(P / (2 * math.pi * r))
            if t < 0.08:
                chord = 0.05; th = 0.03; beta = 0.6
            cd = et * math.cos(beta) + axf * math.sin(beta)          # towards the leading edge
            nd = -et * math.sin(beta) + axf * math.cos(beta)         # the suction side, facing forward
            ring = []
            for k in range(npf):           # upper surface LE->TE then lower TE->LE (closed loop)
                x = 0.5 - 0.5 * math.cos(math.pi * k / (npf - 1))
                y = th * (1.4 * math.sqrt(max(x, 0)) * (1 - x) + 0.02)
                ring.append((x, y))
            for k in range(npf - 2, 0, -1):
                x = 0.5 - 0.5 * math.cos(math.pi * k / (npf - 1))
                y = -th * 0.25 * math.sqrt(max(x, 0)) * (1 - x)
                ring.append((x, y))
            pc = hub + er * r
            rings.append([pc + cd * (chord * (0.35 - x)) + nd * y for (x, y) in ring])
        m = len(rings[0])
        verts = [p for rg in rings for p in rg]
        faces = []
        for i in range(ns - 1):
            for k in range(m):
                k2 = (k + 1) % m
                faces.append([i * m + k, i * m + k2, (i + 1) * m + k2, (i + 1) * m + k])
        mb.add(verts, faces, 'carbon', smooth=True)
        mb.add(rings[-1], [list(range(m))], 'carbon', smooth=False)
    # hub plates and the spinner (behind the blades)
    sm = seg(q, 20, 12, 8)
    revolve(mb, [(0.0, 0.03), (0.075, 0.03), (0.075, -0.03), (0.0, -0.03)][::-1], hub, axf, seg=sm, src='alu_dark', smooth=False)
    prof = [(0.09, 0.0)]
    for k in range(1, 8):
        t = k / 7
        prof.append((0.09 * math.cos(t * math.pi / 2) ** 0.8 + 0.0, -0.03 - 0.13 * math.sin(t * math.pi / 2)))
    revolve(mb, [(r, -a) for (r, a) in prof][::-1], hub, -axf, seg=sm, src='carbon')
    if q == 0:
        for k in range(6):
            a = 2 * math.pi * (k + 0.5) / 6
            d = V(0, math.cos(a), math.sin(a)) - V(0, 0, 0)
            bolt(mb, hub + d * 0.055 + axf * 0.03, axf, d=0.006)
    return mb


def prop_disc(q):
    """the blurred disc shown while the propeller spins: an annulus at the blades' plane, its own material"""
    mb = MB()
    hub = V(*PROP_HUB)
    n = seg(q, 48, 32, 16)
    verts = []; faces = []; uvs = []
    rings = (0.09, 0.40, PROP_R + 0.01)
    for r in rings:
        for k in range(n):
            a = 2 * math.pi * k / n
            verts.append(hub + Vector((-0.0, 0, 0)) + (V(0, r * math.cos(a), r * math.sin(a)) - V(0, 0, 0)))
    for j in range(len(rings) - 1):
        for k in range(n):
            k2 = (k + 1) % n
            fc = [j * n + k, j * n + k2, (j + 1) * n + k2, (j + 1) * n + k]
            faces.append(fc)
            uvs.append([(0.5 + 0.5 * (verts[i].x - hub.x) / (PROP_R + 0.01), 0.5 + 0.5 * (verts[i].z - hub.z) / (PROP_R + 0.01)) for i in fc])
    mb.add(verts, faces, 'carbon', uvs=uvs, smooth=False)
    return mb


# ---------------------------------------------------------------- all of it
def build(q=0):
    parts = {}
    st = MB()
    frame(q, st); seat(q, st); engine(q, st); cage(q, st); controls(q, st)
    parts['Chassis'] = st
    parts['Prop'] = propeller(q)
    parts['PropDisc'] = prop_disc(q)
    parts['Throttle'] = throttle(q)
    parts['FootBar'] = footbar(q)
    parts['NoseWheel'] = nose_fork(q)
    parts['NoseWheelRoll'] = wheel(q, NOSE_AXLE, *NOSE_TYRE, side=1, brake=False)
    parts['WheelL'] = wheel(q, (MAIN_AXLE[0], -MAIN_AXLE[1], MAIN_AXLE[2]), *MAIN_TYRE, side=-1)
    parts['WheelR'] = wheel(q, MAIN_AXLE, *MAIN_TYRE, side=1)
    return parts


PIVOTS = {
    'Prop': PROP_HUB, 'PropDisc': PROP_HUB, 'Throttle': THROTTLE_PIVOT, 'FootBar': FOOTBAR_PIVOT,
    'NoseWheel': STEER_TOP, 'NoseWheelRoll': NOSE_AXLE,
    'WheelL': (MAIN_AXLE[0], -MAIN_AXLE[1], MAIN_AXLE[2]), 'WheelR': MAIN_AXLE,
}

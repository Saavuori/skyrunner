# Sky Runner utility helicopter: the cabin (floor, seats, the instrument binnacle and console, the flight controls)
# and its working instruments. build(q) returns (parts, meta): parts as helicopter_body.build's, with 'matrix' for
# the nodes that are turned (instrument frames: local -Y out of the dial, +Z up the dial in Blender, which the glTF
# exporter writes as +Z out of the dial and +Y up it); meta holds what the sidecar says about every moving part.
import math
from mathutils import Vector, Matrix
import helicopter_common as C
import helicopter_body as B
import helicopter_dials as D

V = C.V
UP = Vector((0, 0, 1)); LEFT = V(0, -1, 0); FWD = V(1, 0, 0); RIGHT = -LEFT
FLOOR = 0.63
SEAT_R = 0.36
EYE = (0.40, SEAT_R, 1.72)            # the pilot (right seat), eyes level, 0.82 m above the cushion (a man of 180 cm)
EYE_PAX = (0.40, -SEAT_R, 1.72)
TILT = math.radians(25)
PC = V(1.24, 0.06, 1.20)              # the panel's face, its middle
N = V(-math.cos(TILT), 0, math.sin(TILT))        # out of the panel, towards the pilot
XD = RIGHT                                        # the dials' right (the pilot's right)
YD = V(math.sin(TILT), 0, math.cos(TILT))         # up the dials
PW, PH = 0.40, 0.305
M3 = Matrix((XD, -N, YD)).transposed()            # columns: local X, Y, Z

CYCLIC_PIVOT = (0.925, SEAT_R, 0.66)
CYCLIC_GRIP = (0.80, SEAT_R, 1.085)     # 40 cm ahead of the eye
COLL_PIVOT = (0.30, 0.105, 0.80)
COLL_DIR = V(math.cos(math.radians(14)), 0, math.sin(math.radians(14)))   # along the lever, down position
COLL_GRIP_AT = 0.47                    # the twist grip's middle, along the lever from the pivot
PEDAL_F, PEDAL_U = 1.50, 0.67
PEDAL_R = (0.30, 0.50)                 # the pilot's left and right pedals
CYCLIC_DEG = 11.0; COLL_DEG = 20.0; PEDAL_DEG = 13.0; TWIST_DEG = 80.0
ROWS = (0.056, -0.032); COLS = (-0.132, -0.044, 0.044, 0.132)
GAUGES = [('ASI', 0, 0), ('AI', 1, 0), ('ALT', 2, 0), ('RPM', 3, 0), ('MAP', 0, 1), ('HI', 1, 1), ('VSI', 2, 1), ('FUEL', 3, 1)]
LIGHT_Y = 0.128; SWITCH_Y = -0.128
AI_R = 0.070; AI_BACK = 0.062; AI_GAIN = 0.5
COMPASS_AT = (1.33, 0.06, 1.435)


def Pp(x, y, z=0.0):
    """a point given in the panel's frame: x right, y up the panel, z out of it"""
    return PC + XD * x + YD * y + N * z


def frame(at):
    return Matrix.Translation(at) @ M3.to_4x4()


def ident(at):
    return Matrix.Translation(Vector(at))


# ---------------------------------------------------------------- textured pieces (the instruments' atlas)
def sw(name):
    u0, v0, u1, v1 = D.uv('SW_' + name)
    return ((u0 + u1) / 2, (v0 + v1) / 2)


def tex_quad(mb, c, w, h, rect, xd=None, yd=None, inset=1.0):
    xd = xd or XD; yd = yd or YD
    u0, v0, u1, v1 = D.uv(rect, inset)
    pts = [c - xd * w / 2 - yd * h / 2, c + xd * w / 2 - yd * h / 2, c + xd * w / 2 + yd * h / 2, c - xd * w / 2 + yd * h / 2]
    mb.add(pts, [[0, 1, 2, 3]], 'placard', uvs=[[(u0, v0), (u1, v0), (u1, v1), (u0, v1)]], smooth=False)


def tex_disc(mb, c, radius, rect, seg=28, r_uv=1.0, r_in=0.0, xd=None, yd=None):
    """a disc (or a ring from r_in) showing the middle of a rect; r_uv: the disc's radius as a share of the rect's half"""
    xd = xd or XD; yd = yd or YD
    u0, v0, u1, v1 = D.uv(rect)
    cu, cv = (u0 + u1) / 2, (v0 + v1) / 2; ru, rv = (u1 - u0) / 2 * r_uv, (v1 - v0) / 2 * r_uv
    ring = lambda rr: [(c + (xd * math.cos(2 * math.pi * k / seg) + yd * math.sin(2 * math.pi * k / seg)) * rr,
                        (cu + ru * rr / radius * math.cos(2 * math.pi * k / seg), cv + rv * rr / radius * math.sin(2 * math.pi * k / seg))) for k in range(seg)]
    outer = ring(radius)
    if r_in > 0:
        inner = ring(r_in)
        verts = [p for p, _ in outer] + [p for p, _ in inner]
        faces = []; uvs = []
        for k in range(seg):
            k2 = (k + 1) % seg
            faces.append([k, k2, seg + k2, seg + k]); uvs.append([outer[k][1], outer[k2][1], inner[k2][1], inner[k][1]])
    else:
        verts = [c] + [p for p, _ in outer]
        faces = [[0, 1 + k, 1 + (k + 1) % seg] for k in range(seg)]
        uvs = [[(cu, cv), outer[k][1], outer[(k + 1) % seg][1]] for k in range(seg)]
    mb.add(verts, faces, 'placard', uvs=uvs, smooth=False)


def flat(mb, c, pts, colour, xd=None, yd=None):
    """a flat convex shape (points in metres in the dial's plane) in one swatch colour"""
    xd = xd or XD; yd = yd or YD
    uvc = sw(colour)
    area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    if area < 0:
        pts = pts[::-1]
    mb.add([c + xd * x + yd * y for (x, y) in pts], [list(range(len(pts)))], 'placard', uvs=[[uvc] * len(pts)], smooth=False)


def circle_pts(r, n=12, cx=0.0, cy=0.0):
    return [(cx + r * math.cos(2 * math.pi * k / n), cy + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


def needle(c, length, tail=0.008, w=0.0016, colour='white', hub=0.0045, z=0.0):
    mb = C.MB()
    o = c + N * z
    flat(mb, o, [(-w, -tail), (w, -tail), (w * 0.85, length * 0.8), (0.0, length), (-w * 0.85, length * 0.8)], colour)
    if hub:
        flat(mb, o + N * 0.0006, circle_pts(hub, 12), 'black')
    return mb


# ---------------------------------------------------------------- the cabin's fixed parts
def prism(mb, prof, r0, r1, src, smooth=False):
    """a side profile [(f, u)] (a convex loop) extruded from r0 to r1, with both ends"""
    a = [V(f, r0, u) for f, u in prof]; b = [V(f, r1, u) for f, u in prof]
    B.loft(mb, [a, b], src, cap0=True, cap1=True, smooth=smooth)


def seat(mb, r0, q):
    n = 3 if q == 0 else 1
    C.rbox(mb, V(0.50, r0, FLOOR + 0.10), (0.40, 0.42, 0.20), 0.012, 1, 'console')
    C.rbox(mb, V(0.52, r0, FLOOR + 0.245), (0.44, 0.46, 0.09), 0.035, n, 'seat')
    rot = Matrix.Rotation(math.radians(-12), 3, 'X')
    C.rbox(mb, V(0.232, r0, 1.25), (0.42, 0.085, 0.70), 0.035, n, 'seat', rot=rot)
    C.rbox(mb, V(0.135, r0, 1.675), (0.23, 0.075, 0.17), 0.03, n, 'seat', rot=rot)
    if q <= 1:
        # the amber centre panels, standing a little proud
        C.rbox(mb, V(0.53, r0, FLOOR + 0.288), (0.20, 0.36, 0.012), 0.005, 1, 'seat_trim')
        C.rbox(mb, V(0.277, r0, 1.26), (0.20, 0.012, 0.52), 0.005, 1, 'seat_trim', rot=rot)
        C.tube(mb, [V(0.19, r0 - 0.05, 1.56), V(0.17, r0 - 0.05, 1.61)], 0.008, 6, 'steel', cap=False)
        C.tube(mb, [V(0.19, r0 + 0.05, 1.56), V(0.17, r0 + 0.05, 1.61)], 0.008, 6, 'steel', cap=False)
    if q == 0:
        # the harness: two shoulder straps to a buckle, the lap belt, the inertia reel on the bulkhead
        bk = V(0.56, r0, FLOOR + 0.31)
        for s in (-1, 1):
            top = V(0.235, r0 + s * 0.085, 1.56)
            mid = V(0.315, r0 + s * 0.08, 1.12)
            C.strip(mb, top, mid, 0.045, 0.004, 'webbing', up=-FWD)
            C.strip(mb, mid, bk + RIGHT * s * 0.03, 0.045, 0.004, 'webbing', up=-FWD)
            C.strip(mb, V(0.36, r0 + s * 0.225, FLOOR + 0.26), bk + RIGHT * s * 0.03, 0.045, 0.004, 'webbing', up=UP)
            C.rbox(mb, V(0.36, r0 + s * 0.228, FLOOR + 0.22), (0.02, 0.05, 0.07), 0.005, 1, 'steel')
        C.revolve(mb, [(0.0, 0.012), (0.026, 0.012), (0.03, 0.006), (0.03, 0.0)], bk, UP, 12, 'steel')
        C.rbox(mb, bk + UP * 0.014, (0.02, 0.03, 0.006), 0.002, 1, 'red')
        # seat rails and the under-seat stowage door
        for s in (-1, 1):
            C.box8(mb, V(0.50, r0 + s * 0.17, FLOOR + 0.006), (0.03, 0.52, 0.012), 'alu')
        C.rbox(mb, V(0.713, r0, FLOOR + 0.10), (0.30, 0.008, 0.13), 0.003, 1, 'console')
        C.rbox(mb, V(0.72, r0, FLOOR + 0.15), (0.06, 0.012, 0.014), 0.003, 1, 'alu_dark')


def fixed(q, mb):
    # the floor: full width to the pedals, then a strip under the console (the chin windows stay clear)
    fs = [0.06, 0.25, 0.50, 0.80, 1.10, 1.38]
    for a, b in zip(fs[:-1], fs[1:]):
        wa = B.inner_half_width(a, FLOOR) + 0.01; wb = B.inner_half_width(b, FLOOR) + 0.01
        mb.add([V(a, -wa, FLOOR), V(a, wa, FLOOR), V(b, wb, FLOOR), V(b, -wb, FLOOR)], [[0, 1, 2, 3]], 'floor', smooth=False)
    mb.add([V(1.38, -0.12, FLOOR), V(1.38, 0.24, FLOOR), V(1.86, 0.20, FLOOR + 0.03), V(1.86, -0.08, FLOOR + 0.03)], [[0, 1, 2, 3]], 'floor', smooth=False)
    wb = B.inner_half_width(1.38, FLOOR) + 0.01
    for s in (-1, 1):       # the floor's front lip beside the console
        a = 0.24 if s > 0 else -0.12
        pts = [V(1.38, a, FLOOR), V(1.38, s * wb, FLOOR), V(1.38, s * wb, FLOOR - 0.05), V(1.38, a, FLOOR - 0.05)]
        mb.add(pts if s > 0 else pts[::-1], [[0, 1, 2, 3]], 'alu_dark', smooth=False)
    # the rear bulkhead
    TH = B.TH_LOD[min(q, 1)]
    ring = TH + [360 - t for t in reversed(TH[1:-1])]
    pts = [B.pt(0.06, t, B.INSET) for t in ring]
    mb.add(pts, [list(range(len(pts)))], 'liner', smooth=False)
    seat(mb, SEAT_R, q); seat(mb, -SEAT_R, q)
    # the binnacle: the panel's box and glare shield, and the console running down to the floor in the same plane
    C.rbox(mb, Pp(0, 0, -0.045), (PW, 0.09, PH), 0.012, 2 if q == 0 else 1, 'panel', rot=M3)
    C.rbox(mb, Pp(0, PH / 2 + 0.008, -0.01), (PW + 0.03, 0.17, 0.02), 0.008, 2 if q == 0 else 1, 'panel', rot=M3)
    y0 = -PH / 2
    a = Pp(0, y0 + 0.01); b = Pp(0, y0 - 0.468)
    tf = lambda p: (-p.y, p.z)
    (f0, u0), (f1, u1) = tf(a), tf(b)
    prism(mb, [(f0, u0), (f1, FLOOR), (1.46, FLOOR), (1.46, u0 - 0.02), (f0 + 0.085, u0 + 0.03)], 0.06 - 0.10, 0.06 + 0.10, 'console')
    # the centre console between the seats (the collective's mount, the fuel valve)
    C.rbox(mb, V(0.62, -0.04, FLOOR + 0.07), (0.13, 0.74, 0.14), 0.015, 1, 'console')
    if q <= 1:
        # pedal cross tube, the cyclic's boot, the extinguisher, the rotor brake
        C.tube(mb, [V(PEDAL_F, 0.16, PEDAL_U), V(PEDAL_F, 0.60, PEDAL_U)], 0.016, 8, 'alu_dark')
        C.revolve(mb, [(0.075, 0.0), (0.06, 0.03), (0.035, 0.05), (0.02, 0.075)], V(CYCLIC_PIVOT[0], CYCLIC_PIVOT[1], FLOOR), UP, 14 if q == 0 else 8, 'rubber')
        C.revolve(mb, [(0.0, 0.0), (0.05, 0.0), (0.05, 0.26), (0.03, 0.30), (0.018, 0.30), (0.018, 0.34), (0.0, 0.34)], V(0.115, -0.04, FLOOR + 0.02), UP, 14 if q == 0 else 8, 'red')
        C.tube(mb, C.fillet([V(0.52, 0.0, 1.925), V(0.60, 0.0, 1.87), V(0.86, 0.0, 1.87)], 0.03, 3), 0.009, 6, 'steel')
        C.tube(mb, [V(0.86, 0.0, 1.87), V(0.98, 0.0, 1.87)], 0.016, 8, 'red')
    if q == 0:
        detail(mb)


def detail(mb):
    """the small things that make the cabin read as a machine: fasteners, switches, knobs, vents, the hung headset"""
    # panel screws at the corners of every dial, glare shield stitching edge, console screws
    for name, ci, ri in GAUGES:
        for sx in (-1, 1):
            for sy in (-1, 1):
                C.bolt(mb, Pp(COLS[ci] + sx * 0.0395, ROWS[ri] + sy * 0.0395, 0.0), N, 0.0032, 'steel', 6)
    for sx in (-1, 1):
        for sy in (-1, 1):
            C.bolt(mb, Pp(sx * (PW / 2 - 0.012), sy * (PH / 2 - 0.010), 0.0), N, 0.004, 'steel', 6)
    # toggle switches under the labels, each on its nut
    for i in range(10):
        x = -0.165 + (i + 0.5) * 0.033
        p = Pp(x, SWITCH_Y - 0.002, 0.0)
        C.revolve(mb, [(0.0, 0.0035), (0.0045, 0.0035), (0.0055, 0.0)], p, N, 6, 'steel', smooth=False)
        C.tube(mb, [p + N * 0.003, p + N * 0.017 - YD * 0.006], [0.0018, 0.0028], 6, 'placard')
    # the console: knobs (mixture red, carburettor heat black, cabin heat), the key, breakers, the fuel valve
    y0 = -PH / 2
    for x, src, pull in ((-0.06, 'red', 0.035), (0.0, 'bezel', 0.02), (0.06, 'console', 0.02)):
        p = Pp(x, y0 - 0.185, 0.0)
        C.tube(mb, [p, p + N * pull], 0.004, 6, 'steel', cap=False)
        C.revolve(mb, [(0.008, 0.0), (0.016, 0.004), (0.017, 0.016), (0.012, 0.022), (0.0, 0.023)], p + N * pull, N, 12, src)
        C.revolve(mb, [(0.0, 0.004), (0.009, 0.004), (0.011, 0.0)], p, N, 8, 'steel', smooth=False)
    p = Pp(0.07, y0 - 0.135, 0.0)
    C.revolve(mb, [(0.0, 0.006), (0.012, 0.006), (0.015, 0.0)], p, N, 12, 'steel')
    C.rbox(mb, p + N * 0.014, (0.006, 0.016, 0.02), 0.002, 1, 'bezel', rot=M3)
    for i in range(8):
        p = Pp(-0.0745 + i * 0.0213, y0 - 0.262, 0.0)
        C.revolve(mb, [(0.006, 0.0), (0.006, 0.003), (0.0042, 0.003), (0.0042, 0.011), (0.0, 0.012)], p, N, 8, 'bezel')
    for sx in (-1, 1):
        for y in (y0 - 0.012, y0 - 0.16, y0 - 0.30, y0 - 0.44):
            C.bolt(mb, Pp(sx * 0.092, y, 0.0), N, 0.0035, 'steel', 6)
    # eyeball vents on the binnacle's sides, the panel's dimmer and two knobs beside the lights
    for s in (-1, 1):
        p = Pp(s * (PW / 2), -0.05, -0.045)
        C.revolve(mb, [(0.026, 0.0), (0.026, 0.008), (0.02, 0.012), (0.014, 0.004), (0.0, 0.004)], p, XD * s, 14, 'bezel')
        C.revolve(mb, [(0.0, 0.006), (0.006, 0.006), (0.0075, 0.0)], Pp(s * 0.176, LIGHT_Y, 0.0), N, 10, 'bezel')
    # the fuel valve lever and its guard on the centre console, the collective's friction knob
    p = V(0.86, -0.04, FLOOR + 0.14)
    C.revolve(mb, [(0.0, 0.006), (0.022, 0.006), (0.025, 0.0)], p, UP, 12, 'alu_dark')
    C.rbox(mb, p + UP * 0.012 + FWD * 0.02, (0.014, 0.06, 0.012), 0.004, 1, 'red')
    C.revolve(mb, [(0.0, 0.0), (0.014, 0.0), (0.016, 0.018), (0.0, 0.02)], V(0.33, 0.04, 0.80), LEFT, 10, 'bezel')
    # pedal adjusters, the heel plates, floor screws
    for r in PEDAL_R:
        C.rbox(mb, V(1.30, r, FLOOR + 0.002), (0.10, 0.16, 0.004), 0.001, 1, 'alu')
    for f in (0.2, 0.9):
        for s in (-1, 1):
            C.bolt(mb, V(f, s * 0.60, FLOOR), UP, 0.004, 'steel', 6)
    # a headset on its hook behind the left seat, the first-aid pouch on the bulkhead, the dome light and overhead vents
    hk = V(0.075, -0.60, 1.52)
    C.tube(mb, C.fillet([hk, hk + FWD * 0.05, hk + FWD * 0.05 + UP * 0.03], 0.012, 2), 0.004, 5, 'steel')
    band = [hk + FWD * 0.045 + RIGHT * (0.085 * math.sin(a)) + UP * (0.085 * math.cos(a) - 0.085) for a in [math.radians(t) for t in range(-110, 111, 22)]]
    C.tube(mb, band, 0.007, 6, 'rubber')
    for e in (band[0], band[-1]):
        C.revolve(mb, [(0.0, -0.022), (0.036, -0.022), (0.042, -0.012), (0.042, 0.012), (0.036, 0.022), (0.0, 0.022)], e - UP * 0.03, RIGHT, 12, 'bezel')
    C.tube(mb, C.fillet([band[0] - UP * 0.05, band[0] - UP * 0.05 + FWD * 0.07 + RIGHT * 0.03, band[0] - UP * 0.02 + FWD * 0.10 + RIGHT * 0.07], 0.02, 2), 0.003, 5, 'bezel')
    C.rbox(mb, V(0.085, 0.60, 1.30), (0.20, 0.04, 0.15), 0.012, 2, 'red')
    C.rbox(mb, V(0.108, 0.60, 1.30), (0.07, 0.004, 0.07), 0.001, 1, 'placard')
    C.revolve(mb, [(0.045, 0.0), (0.045, -0.008), (0.035, -0.018), (0.0, -0.02)], V(0.62, 0.0, 1.928), UP, 14, 'lamp')
    for s in (-1, 1):
        C.revolve(mb, [(0.03, 0.0), (0.03, -0.008), (0.022, -0.014), (0.016, -0.004), (0.0, -0.004)], V(0.95, s * 0.10, 1.925), UP, 12, 'bezel')
    # door sills' tread strips
    for s in (-1, 1):
        w = B.inner_half_width(0.7, FLOOR)
        C.box8(mb, V(0.70, s * (w - 0.03), FLOOR + 0.003), (0.045, 1.0, 0.006), 'alu')


# ---------------------------------------------------------------- the controls
def cyclic(q):
    mb = C.MB()
    p = V(*CYCLIC_PIVOT); g = V(*CYCLIC_GRIP)
    seg = 10 if q == 0 else 6
    path = C.fillet([p, p + UP * 0.14, g - UP * 0.085 + FWD * 0.012, g - UP * 0.06], 0.07, 4 if q == 0 else 2)
    C.tube(mb, path, 0.011, seg, 'alu_dark')
    ax = (UP * 0.985 + FWD * 0.17).normalized()
    C.revolve(mb, [(0.012, -0.06), (0.018, -0.055), (0.0195, -0.02), (0.018, 0.02), (0.0205, 0.045), (0.022, 0.058), (0.016, 0.068), (0.0, 0.07)],
              g, ax, 14 if q == 0 else 8, 'rubber')
    if q == 0:
        # the trim hat, the transmit trigger, a red cut-out button, the finger rest
        top = g + ax * 0.068
        C.revolve(mb, [(0.0, 0.010), (0.006, 0.010), (0.008, 0.004), (0.006, 0.0)], top - RIGHT * 0.008 - FWD * 0.004, ax, 8, 'bezel')
        C.revolve(mb, [(0.0, 0.005), (0.0045, 0.005), (0.0055, 0.0)], top + RIGHT * 0.010 - FWD * 0.004, ax, 8, 'red')
        C.rbox(mb, g + ax * 0.03 + FWD * 0.024, (0.012, 0.012, 0.03), 0.004, 1, 'red')
        C.rbox(mb, g - ax * 0.05 + FWD * 0.012, (0.03, 0.045, 0.008), 0.003, 1, 'rubber')
    return mb


def collective(q):
    mb = C.MB(); twist = C.MB()
    p = V(*COLL_PIVOT); d = COLL_DIR
    seg = 10 if q == 0 else 6
    C.tube(mb, [p - d * 0.04, p + d * 0.39], 0.013, seg, 'alu_dark')
    C.tube(mb, [p + LEFT * 0.035, p - LEFT * 0.035], 0.016, seg, 'steel')
    g = p + d * COLL_GRIP_AT
    # the head: a switch box past the grip
    hd = p + d * 0.585
    C.rbox(mb, hd, (0.05, 0.07, 0.045), 0.008, 2 if q == 0 else 1, 'bezel', rot=C.frame_from(d, UP))
    C.tube(mb, [p + d * 0.54, p + d * 0.56], 0.016, seg, 'alu_dark')
    if q == 0:
        nrm = d.cross(LEFT).normalized()
        if nrm.z < 0:
            nrm = -nrm
        C.revolve(mb, [(0.0, 0.008), (0.005, 0.008), (0.006, 0.0)], hd + nrm * 0.0225 + d * 0.012, nrm, 8, 'red')
        C.tube(mb, [hd + nrm * 0.022 - d * 0.014, hd + nrm * 0.036 - d * 0.018], [0.002, 0.003], 6, 'placard')
        C.revolve(mb, [(0.0, 0.006), (0.0065, 0.006), (0.0075, 0.0)], hd + d * 0.035, d, 8, 'yellow')
    # the twist grip (the throttle): ribbed rubber
    prof = [(0.0125, -0.07)]
    nrib = 9 if q == 0 else 2
    for k in range(nrib):
        a = -0.065 + k * 0.13 / nrib
        prof += [(0.021, a), (0.021, a + 0.13 / nrib * 0.62), (0.0185, a + 0.13 / nrib * 0.74), (0.0185, a + 0.13 / nrib * 0.94)]
    prof += [(0.021, 0.065), (0.0125, 0.07)]
    C.revolve(twist, prof, g, d, 14 if q == 0 else 8, 'rubber')
    if q == 0:
        C.box8(twist, g + UP * 0.0215, (0.004, 0.02, 0.002), 'placard', rot=C.frame_from(d, UP))
    return mb, twist


def pedal(q, r):
    mb = C.MB()
    p = V(PEDAL_F, r, PEDAL_U)
    C.tube(mb, [p + LEFT * 0.03, p - LEFT * 0.03], 0.021, 8, 'alu_dark')
    C.tube(mb, [p, p + UP * 0.17 - FWD * 0.03], 0.010, 6, 'alu_dark', cap=False)
    rot = Matrix.Rotation(math.radians(-18), 3, 'X')
    c = p + UP * 0.20 - FWD * 0.04
    C.rbox(mb, c, (0.085, 0.016, 0.10), 0.006, 2 if q == 0 else 1, 'alu', rot=rot)
    if q == 0:
        for k in range(4):
            C.box8(mb, c + rot @ Vector((0, 0.009, -0.036 + k * 0.024)), (0.075, 0.005, 0.008), 'rubber', rot=rot)
    return mb


# ---------------------------------------------------------------- the instruments
BEZEL = [(0.0365, 0.0006), (0.0365, 0.0062), (0.0380, 0.0086), (0.0402, 0.0078), (0.0410, 0.0)]
BEZEL_AI = [(0.0325, 0.006), (0.0335, 0.0098), (0.0380, 0.0108), (0.0402, 0.0090), (0.0410, 0.0)]


def rot_channel(input_, unit, rest, per, mn, mx, axis=(0, 0, 1), note=None, cw=True):
    ch = dict(kind='rotate', axis=list(axis), input=input_, unit=unit, rest_deg=round(rest, 5), deg_per_unit=round(per, 6), min=mn, max=mx)
    if cw:
        ch['clockwise_rest_deg'] = round(-rest, 5); ch['clockwise_deg_per_unit'] = round(-per, 6)
    if note:
        ch['note'] = note
    return ch


def instruments(q, S, parts, meta):
    cab, ins = S['cabin'], S['inst']
    full = q == 0
    seg = 32 if full else 12
    for name, ci, ri in GAUGES:
        c = Pp(COLS[ci], ROWS[ri], 0.0)
        if q <= 1:
            C.revolve(cab, BEZEL_AI if name == 'AI' else BEZEL, c, N, seg, 'bezel')
        if not full:
            if name not in ('AI',):
                tex_disc(ins, c + N * 0.0008, 0.0366, name if name != 'AI' else 'AI_MASK', 12, 0.989)
            continue
        inst = dict(node='INST_' + name, kind=name, size_mm=80, centre=C.gltf(c), parts=[])
        parts.append(dict(name='INST_' + name, mb=None, matrix=frame(c), parent='Cockpit'))

        def add(part, mb, at, parent, channels):
            node = 'INST_%s_%s' % (name, part)
            parts.append(dict(name=node, mb=mb, matrix=frame(at), parent=parent, mat='inst'))
            inst['parts'].append(dict(node=node, parent=parent, pivot=C.gltf(at), channels=channels))
            return node
        if name in D.DIALS and name != 'RPM':
            d = D.DIALS[name]
            inst['title'] = d['title']
            tex_disc(ins, c + N * 0.0008, 0.0366, name, 32, 0.989)
            add('needle', needle(c, 0.030, z=0.004), c + N * 0.004, inst['node'],
                [rot_channel(d['input'], d['unit'] or '0 empty .. 1 full', -d['a0'], -d['k'], d['min'], d['max'])])
        elif name == 'RPM':
            d = D.DIALS[name]; inst['title'] = 'ENGINE AND ROTOR RPM'
            tex_disc(ins, c + N * 0.0008, 0.0366, name, 32, 0.989)
            add('engine', needle(c, 0.031, w=0.0015, z=0.0038), c + N * 0.0038, inst['node'],
                [rot_channel('engine_rpm_pct', '% of 2700 engine rpm', -d['a0'], -d['k'], d['min'], d['max'], note='the white needle, marked E')])
            add('rotor', needle(c, 0.026, w=0.0021, colour='amber', hub=0.0035, z=0.0052), c + N * 0.0052, inst['node'],
                [rot_channel('rotor_rpm_pct', '% of 490 rotor rpm', -d['a0'], -d['k'], d['min'], d['max'], note='the amber needle, marked R; in powered flight the two lie together')])
        elif name == 'ALT':
            inst['title'] = 'ALTITUDE'
            tex_disc(ins, c + N * 0.0008, 0.0366, name, 32, 0.989)
            m = C.MB()
            flat(m, c + N * 0.0030, [(-0.0009, 0.0), (0.0009, 0.0), (0.0009, 0.027), (-0.0009, 0.027)], 'white')
            flat(m, c + N * 0.0030, [(-0.0032, 0.027), (0.0032, 0.027), (0.0, 0.034)], 'white')
            add('needle10000', m, c + N * 0.0030, inst['node'], [rot_channel('altitude_ft', 'ft', 0.0, -0.0036, -1000, 20000, note='one turn per 100,000 ft')])
            add('needle1000', needle(c, 0.019, tail=0.006, w=0.0030, hub=0.0, z=0.0040), c + N * 0.0040, inst['node'],
                [rot_channel('altitude_ft', 'ft', 0.0, -0.036, -1000, 20000, note='one turn per 10,000 ft')])
            add('needle100', needle(c, 0.031, w=0.0014, z=0.0050), c + N * 0.0050, inst['node'],
                [rot_channel('altitude_ft', 'ft', 0.0, -0.36, -1000, 20000, note='one turn per 1,000 ft')])
        elif name == 'HI':
            inst['title'] = 'HEADING'
            m = C.MB(); tex_disc(m, c + N * 0.0020, 0.0366, 'HI', 32, 0.989)
            add('card', m, c + N * 0.0020, inst['node'], [rot_channel('heading_deg', 'deg', 0.0, 1.0, 0, 360, note='the card turns anticlockwise as the heading grows; the heading reads under the lubber line at the top')])
            flat(ins, c + N * 0.0052, [(-0.0022, 0.0366), (0.0022, 0.0366), (0.0, 0.029)], 'orange')
            for pts in ([(-0.0012, -0.013), (0.0012, -0.013), (0.0012, 0.013), (0.0, 0.017), (-0.0012, 0.013)],
                        [(-0.012, -0.001), (0.012, -0.001), (0.012, 0.0025), (-0.012, 0.0025)], [(-0.005, -0.012), (0.005, -0.012), (0.005, -0.0095), (-0.005, -0.0095)]):
                flat(ins, c + N * 0.0052, pts, 'orange')
        elif name == 'AI':
            inst['title'] = 'ATTITUDE'
            o = c - N * AI_BACK
            ball = C.MB()
            u0, v0, u1, v1 = D.uv('AI_BALL')
            nl, na = 12, 14
            lat = [math.radians(-40 + 80 * i / nl) for i in range(nl + 1)]; lon = [math.radians(-40 + 80 * i / na) for i in range(na + 1)]
            verts = []; uvl = []
            for la in lat:
                for lo in lon:
                    verts.append(o + (N * math.cos(lo) + XD * math.sin(lo)) * (AI_R * math.cos(la)) + YD * AI_R * math.sin(la))
                    uvl.append((u0 + (u1 - u0) * (0.5 + math.degrees(lo) / 80.0 / 2 * 0.9), v0 + (v1 - v0) * (0.5 + math.degrees(la) / AI_GAIN / 160.0)))
            faces = []; uvs = []
            for i in range(nl):
                for j in range(na):
                    f = [i * (na + 1) + j, i * (na + 1) + j + 1, (i + 1) * (na + 1) + j + 1, (i + 1) * (na + 1) + j]
                    faces.append(f); uvs.append([uvl[k] for k in f])
            ball.add(verts, faces, 'placard', uvs=uvs)
            roll = C.MB()
            flat(roll, c + N * 0.0086, [(-0.0026, 0.0262), (0.0026, 0.0262), (0.0, 0.0318)], 'white')
            rn = add('roll', roll, o, inst['node'], [rot_channel('bank_deg', 'deg (right bank +)', 0.0, 1.0, -180, 180, note='the horizon and the pointer turn anticlockwise in a right bank')])
            add('ball', ball, o, rn, [dict(kind='rotate', axis=[1, 0, 0], input='pitch_deg', unit='deg (nose up +)', rest_deg=0.0, deg_per_unit=AI_GAIN,
                                           min=-24, max=24, pilot_view='positive = the horizon moves down (nose up); the ball is geared 2:1, its lines drawn to match')])
            tex_disc(ins, c + N * 0.0092, 0.0366, 'AI_MASK', 32, 0.989, r_in=0.0318)
            for sx in (-1, 1):
                flat(ins, c + N * 0.0094, [(sx * 0.007, -0.0008), (sx * 0.022, -0.0008), (sx * 0.022, 0.0012), (sx * 0.007, 0.0012)], 'orange')
            flat(ins, c + N * 0.0094, circle_pts(0.0016, 10), 'orange')
        meta['instruments'][name] = inst
    # warning lights: a dark cap on the panel, the lit cap behind it comes forward when on
    for i, (key, label, colour) in enumerate(D.LIGHTS):
        c = Pp(-0.125 + i * 0.05, LIGHT_Y, 0.0)
        if q <= 1:
            C.rbox(cab, c + N * 0.0015, (0.046, 0.003, 0.026), 0.001, 1, 'bezel', rot=M3)
            tex_quad(ins, c + N * 0.0032, 0.042, 0.022, 'L_%s_off' % key)
        if full:
            m = C.MB(); tex_quad(m, c + N * 0.0026, 0.042, 0.022, 'L_%s_on' % key)
            node = 'LIGHT_' + key
            parts.append(dict(name=node, mb=m, matrix=frame(c + N * 0.0026), parent='Cockpit', mat='inst_lit'))
            meta['lights'].append(dict(node=node, parent='Cockpit', pivot=C.gltf(c + N * 0.0026), colour=colour, label=label.replace('\n', ' '),
                                       input='warn_' + key.lower(),
                                       channels=[dict(kind='translate', axis=[0, 0, 1], input='warn_' + key.lower(), unit='0 off, 1 on', rest_m=0.0, m_per_unit=0.0012, min=0, max=1)]))
    if q <= 1:
        tex_quad(ins, Pp(0.0, SWITCH_Y + 0.004, 0.0006), 0.33, 0.33 * 150 / 1008, 'SWITCHES')
        tex_quad(ins, Pp(0.105, -0.0875, 0.0006), 0.08, 0.08 * 136 / 500, 'PLACARD_LIMITS')
        y0 = -PH / 2
        tex_quad(ins, Pp(0.0, y0 - 0.038, 0.0006), 0.16, 0.16 * 130 / 480, 'RADIO')
        tex_quad(ins, Pp(0.0, y0 - 0.087, 0.0006), 0.16, 0.16 * 130 / 480, 'XPDR')
        tex_quad(ins, Pp(-0.04, y0 - 0.135, 0.0006), 0.07, 0.035, 'HOBBS')
        tex_quad(ins, Pp(0.0, y0 - 0.262, 0.0006), 0.17, 0.17 * 150 / 480, 'CB')
        tex_quad(ins, Pp(0.0, y0 - 0.335, 0.0006), 0.15, 0.15 * 136 / 500, 'PLACARD_REG')
        tex_quad(ins, Pp(0.0, y0 - 0.40, 0.0006), 0.15, 0.15 * 120 / 448, 'PLACARD_DOOR')
        tex_quad(ins, V(0.50, -0.04, FLOOR + 0.1405), 0.11, 0.11 * 120 / 448, 'PLACARD_COLL', xd=RIGHT, yd=FWD)
        # the slip ball's tube
        sc = Pp(-0.044, -0.093, 0.0)
        C.rbox(cab, sc + N * 0.002, (0.076, 0.004, 0.019), 0.0015, 1, 'bezel', rot=M3)
        tex_quad(ins, sc + N * 0.0042, 0.07, 0.07 * 96 / 448, 'SLIP')
        if full:
            m = C.MB(); flat(m, sc + N * 0.0048, circle_pts(0.0046, 14), 'black')
            parts.append(dict(name='INST_SLIP_ball', mb=m, matrix=frame(sc + N * 0.0048), parent='Cockpit', mat='inst'))
            meta['instruments']['SLIP'] = dict(node='INST_SLIP_ball', kind='SLIP', title='SLIP', size_mm=70, centre=C.gltf(sc), parts=[
                dict(node='INST_SLIP_ball', parent='Cockpit', pivot=C.gltf(sc + N * 0.0048), channels=[
                    dict(kind='translate', axis=[1, 0, 0], input='lateral_g', unit='g (ball to the right +)', rest_m=0.0, m_per_unit=0.09, min=-0.25, max=0.25,
                         note='the axis is the node\'s local +X = the pilot\'s right as modelled; the ball runs 22 mm either way')])])
    # the compass on the glare shield: a drum in a housing
    co = V(*COMPASS_AT)
    if q <= 1:
        for u in (-0.031, 0.031):
            C.rbox(cab, co + UP * u, (0.078, 0.07, 0.012), 0.005, 1, 'bezel')
        for s in (-1, 1):
            C.rbox(cab, co + RIGHT * s * 0.034, (0.010, 0.066, 0.056), 0.003, 1, 'bezel')
        C.rbox(cab, co + FWD * 0.03, (0.07, 0.008, 0.056), 0.003, 1, 'bezel')
        C.tube(cab, [co - UP * 0.037, co - UP * 0.075 - FWD * 0.01], 0.008, 6, 'bezel')
        flat(ins, co - FWD * 0.0335, [(-0.0006, -0.025), (0.0006, -0.025), (0.0006, 0.025), (-0.0006, 0.025)], 'orange', xd=RIGHT, yd=UP)
    drum = C.MB()
    u0, v0, u1, v1 = D.uv('COMPASS')
    ns = 24 if full else 10
    R = 0.029
    verts = []; faces = []; uvs = []
    for k in range(ns + 1):
        phi = 2 * math.pi * k / ns               # from the side facing the pilot, towards the pilot's left
        d = -FWD * math.cos(phi) + LEFT * math.sin(phi)
        verts += [co + d * R - UP * 0.024, co + d * R + UP * 0.024]
    for k in range(ns):
        f = [2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2]
        faces.append(f)
        ua = u0 + (u1 - u0) * (1 - k / ns); ub = u0 + (u1 - u0) * (1 - (k + 1) / ns)
        uvs.append([(ua, v0), (ua, v1), (ub, v1), (ub, v0)])
    drum.add(verts, faces, 'placard', uvs=uvs)
    if full:
        parts.append(dict(name='INST_COMPASS', mb=None, matrix=ident(co), parent='Cockpit'))
        parts.append(dict(name='INST_COMPASS_card', mb=drum, matrix=ident(co), parent='INST_COMPASS', mat='inst'))
        meta['instruments']['COMPASS'] = dict(node='INST_COMPASS', kind='COMPASS', title='COMPASS', size_mm=58, centre=C.gltf(co), parts=[
            dict(node='INST_COMPASS_card', parent='INST_COMPASS', pivot=C.gltf(co), channels=[
                dict(kind='rotate', axis=[0, 1, 0], input='heading_deg', unit='deg', rest_deg=0.0, deg_per_unit=-1.0, min=0, max=360,
                     note='a drum about the vertical; the numbers grow to the right, the heading reads under the lubber line')])])
    elif q == 1:
        S['inst'].extend(drum)


def build(q):
    S = {'cabin': C.MB(), 'inst': C.MB()}
    parts = [dict(name='Cockpit', mb=None, origin=Vector((0, 0, 0)), parent='Helicopter')]
    meta = dict(instruments={}, controls=[], lights=[])
    if q == 2:
        # from afar: the floor, the seats and the binnacle as blocks
        fixed(2, S['cabin'])
        parts.append(dict(name='Static_Cabin', mb=S['cabin'], origin=Vector((0, 0, 0)), parent='Cockpit', mat='cabin'))
        return parts, meta
    fixed(q, S['cabin'])
    instruments(q, S, parts, meta)
    z = Vector((0, 0, 0))
    parts.insert(1, dict(name='Static_Cabin', mb=S['cabin'], origin=z, parent='Cockpit', mat='cabin'))
    parts.insert(2, dict(name='Static_Instruments', mb=S['inst'], origin=z, parent='Cockpit', mat='inst'))
    cy = V(*CYCLIC_PIVOT); co = V(*COLL_PIVOT)
    parts.append(dict(name='CTL_CYCLIC', mb=cyclic(q), origin=cy, parent='Cockpit', mat='cabin'))
    lever, twist = collective(q)
    parts.append(dict(name='CTL_COLLECTIVE', mb=lever, origin=co, parent='Cockpit', mat='cabin'))
    tw = co + COLL_DIR * COLL_GRIP_AT
    parts.append(dict(name='CTL_THROTTLE', mb=twist, origin=tw, parent='CTL_COLLECTIVE', mat='cabin'))
    for side, r in zip('LR', PEDAL_R):
        parts.append(dict(name='CTL_PEDAL_' + side, mb=pedal(q, r), origin=V(PEDAL_F, r, PEDAL_U), parent='Cockpit', mat='cabin'))
    g = C.gltf
    d = C.gltf(COLL_DIR)
    meta['controls'] = [
        dict(node='CTL_CYCLIC', parent='Cockpit', pivot=g(cy), grip=g(V(*CYCLIC_GRIP)), channels=[
            dict(kind='rotate', axis=[1, 0, 0], input='pitch', unit='-1 stick forward .. +1 stick back', rest_deg=0.0, deg_per_unit=-CYCLIC_DEG, min=-1, max=1,
                 note='about the lateral axis: the grip moves %.0f mm fore and aft' % (1000 * 0.44 * math.sin(math.radians(CYCLIC_DEG)))),
            dict(kind='rotate', axis=[0, 0, 1], input='roll', unit='-1 stick left .. +1 stick right', rest_deg=0.0, deg_per_unit=CYCLIC_DEG, min=-1, max=1,
                 note='about the longitudinal axis, applied after the pitch channel')]),
        dict(node='CTL_COLLECTIVE', parent='Cockpit', pivot=g(co), grip=g(tw), channels=[
            dict(kind='rotate', axis=[1, 0, 0], input='collective', unit='0 full down .. 1 full up', rest_deg=0.0, deg_per_unit=-COLL_DEG, min=0, max=1,
                 note='the grip rises %.0f mm' % (1000 * COLL_GRIP_AT * math.sin(math.radians(COLL_DEG))))]),
        dict(node='CTL_THROTTLE', parent='CTL_COLLECTIVE', pivot=g(tw), channels=[
            dict(kind='rotate', axis=d, input='throttle', unit='0 closed .. 1 open', rest_deg=0.0, deg_per_unit=-TWIST_DEG, min=0, max=1,
                 note='the twist grip, about the lever; the index mark on top rolls outboard (to the left) as it opens')]),
        dict(node='CTL_PEDAL_L', parent='Cockpit', pivot=g(V(PEDAL_F, PEDAL_R[0], PEDAL_U)), pad=g(V(PEDAL_F - 0.04, PEDAL_R[0], PEDAL_U + 0.20)), channels=[
            dict(kind='rotate', axis=[1, 0, 0], input='rudder', unit='-1 left pedal forward .. +1 right pedal forward', rest_deg=0.0, deg_per_unit=-PEDAL_DEG, min=-1, max=1)]),
        dict(node='CTL_PEDAL_R', parent='Cockpit', pivot=g(V(PEDAL_F, PEDAL_R[1], PEDAL_U)), pad=g(V(PEDAL_F - 0.04, PEDAL_R[1], PEDAL_U + 0.20)), channels=[
            dict(kind='rotate', axis=[1, 0, 0], input='rudder', unit='-1 left pedal forward .. +1 right pedal forward', rest_deg=0.0, deg_per_unit=PEDAL_DEG, min=-1, max=1)]),
    ]
    return parts, meta

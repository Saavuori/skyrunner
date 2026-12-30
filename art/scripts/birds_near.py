# The near shapes of the birds (src/data/birds.js): one lofted body running into neck, head and tail, wings with thickness,
# a wrist and spread tips, feather colours painted on the corners. Writes src/data/birdshapes.js; with --sheet also a sheet
# of all of them from the side, from above and from behind, on grey.
#   blender -b --factory-startup --python art/scripts/birds_near.py -- [--sheet out.png]
# Frame of the game: x to the right wing, y up, z to the nose. Metres at true size. Colours linear.
import sys, math, os
# (bpy only for the sheet: the shapes are written with plain Python)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
WHITE = (0.80, 0.80, 0.78); INK = (0.012, 0.012, 0.015); SCARLET = (0.80, 0.030, 0.018); BLUE = (0.015, 0.09, 0.60); YELLOW = (0.90, 0.55, 0.015)
ORANGE = (0.90, 0.24, 0.012); GREY = (0.24, 0.25, 0.27); SLATE = (0.17, 0.20, 0.27); SILVER = (0.33, 0.32, 0.31); BUFF = (0.34, 0.22, 0.10); PALE = (0.62, 0.55, 0.40)

class Mesh:
    inner = 1.0
    def __init__(s): s.v = []; s.c = []; s.part = []; s.f = []
    # part: 0 body, 1 left wing, 2 right wing; tip: beyond the wrist
    def vert(s, p, c, part=0, tip=0): s.v.append(tuple(p)); s.c.append(c); s.part.append((part, tip)); return len(s.v) - 1
    def tri(s, a, b, c): s.f.append((a, b, c))
    def quad(s, a, b, c, d): s.tri(a, b, c); s.tri(a, c, d)

def loft(M, stations, sides=10):
    # stations: (z, y, half width, half height, back colour, belly colour), tail to nose
    rings = []
    z0, z1 = stations[0][0], stations[-1][0]; third = (z1 - z0) / 3
    for z, y, w, h, top, low in stations:
        if z < z0 + third:
            f = max(0.12, ((z - z0) / third)) ** 0.85; w *= f; h *= f
        deep = 1 + 0.28 * max(0, 1 - abs((z - z0) / (z1 - z0) - 0.55) / 0.25)
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides + math.pi / 2
            c = top if math.sin(a) > 0.2 else low if math.sin(a) < -0.2 else tuple((i + j) / 2 for i, j in zip(top, low))
            ring.append(M.vert((math.cos(a) * w, y + math.sin(a) * h * (deep if math.sin(a) < 0 else 1), z), c))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(sides): M.quad(a[k], b[k], b[(k + 1) % sides], a[(k + 1) % sides])
    for ring, st, back in ((rings[0], stations[0], True), (rings[-1], stations[-1], False)):
        m = M.vert((0, st[1], st[0]), st[4])
        for k in range(sides):
            i, j = ring[k], ring[(k + 1) % sides]
            M.tri(m, j, i) if back else M.tri(m, i, j)

def wing(M, side, root_x, stations, fingers, wrist):
    # stations: (share of half span, z of leading edge, z of trailing edge, y, thickness, top colour, under colour)
    half, st = stations[0], stations[1]
    part = 1 if side < 0 else 2
    prev = None
    def broad(sh):
        pts = ((0, 1.2), (0.22, 1.22), (0.45, 1.05), (0.66, 0.74), (0.82, 0.5), (1, 0.4))
        for (a, va), (b, vb) in zip(pts, pts[1:]):
            if sh <= b: return va + (vb - va) * (sh - a) / (b - a)
        return 0.4
    root_x *= 0.35
    for sh, le, te, y, th, top, low in st:
        te = le - (le - te) * broad(sh) * (M.inner if sh < 0.5 else 1)
        x = side * (root_x + sh * (half - root_x)); tip = 1 if sh > wrist + 1e-3 else 0; mid = le + (te - le) * 0.3
        sec = [M.vert((x, y, le), top, part, tip), M.vert((x, y + th, mid), top, part, tip), M.vert((x, y - th * 0.2, te), top, part, tip), M.vert((x, y - th * 0.2, te), low, part, tip), M.vert((x, y - th * 0.45, mid), low, part, tip)]
        if prev:
            for k in (0, 1, 3, 4):
                a, b, c, d = prev[k], sec[k], sec[(k + 1) % 5], prev[(k + 1) % 5]
                M.quad(a, b, c, d) if side > 0 else M.quad(d, c, b, a)
        prev = sec
    # spread primaries: (share of span at the root of the feather, its tip's share, z root, z tip, chord, colour)
    sh0, le, te, y = st[-1][0], st[-1][1], st[-1][2], st[-1][3]
    end = le - (le - te) * broad(st[-1][0]); centre = (le + end) / 2; had = (le + st[-1][2]) / 2
    for reach, back, width, col in fingers:
        back = (centre + (back[0] - had) * 0.62, centre + (back[1] - had) * 0.62); width *= 0.8
        x0 = side * (root_x + sh0 * (half - root_x)); x1 = side * (root_x + reach * (half - root_x))
        a = M.vert((x0, y, back[0] + width), col, part, 1); b = M.vert((x0, y, back[0] - width), col, part, 1)
        c = M.vert((x1, y + 0.02 * half, back[1] - width * 0.25), col, part, 1); d = M.vert((x1, y + 0.02 * half, back[1] + width * 0.25), col, part, 1)
        u = M.vert(((x0 + x1) / 2, y + width * 0.35, (back[0] + back[1]) / 2), col, part, 1)
        for p, q in ((a, d), (d, c), (c, b), (b, a)):
            M.tri(p, q, u) if side > 0 else M.tri(q, p, u)
        M.quad(a, b, c, d) if side > 0 else M.quad(d, c, b, a)

def tail(M, z0, y, length, width, colour, fork=0.0, tip_colour=None, thick=0.01):
    tc = tip_colour or colour
    pts = [(-width * 0.35, z0), (-width * 0.55, z0 - length * 0.55), (-width * 0.5 - fork * width, z0 - length), (-width * 0.12, z0 - length * (1 - fork * 0.62)), (width * 0.12, z0 - length * (1 - fork * 0.62)), (width * 0.5 + fork * width, z0 - length), (width * 0.55, z0 - length * 0.55), (width * 0.35, z0)]
    for dy, flip in ((thick, False), (-thick, True)):
        ids = [M.vert((x, y + dy * (1 if z > z0 - length * 0.7 else 0.3), z), tc if z < z0 - length * 0.7 else colour) for x, z in pts]
        for k in range(1, len(ids) - 1):
            M.tri(ids[0], ids[k + 1], ids[k]) if not flip else M.tri(ids[0], ids[k], ids[k + 1])

def spike(M, pts, colour, sides=6, tip_colour=None):
    # a beak or a leg: rings (x, y, z, half width, half height) to a point
    rings = []
    for i, (x, y, z, w, h) in enumerate(pts):
        c = tip_colour if tip_colour and i >= len(pts) - 2 else colour
        rings.append([M.vert((x + math.cos(2 * math.pi * k / sides) * w, y + math.sin(2 * math.pi * k / sides) * h, z), c) for k in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides): M.quad(a[k], b[k], b[(k + 1) % sides], a[(k + 1) % sides])

def both_wings(M, half, root_x, st, fingers, wrist):
    for side in (-1, 1): wing(M, side, root_x, (half, st), fingers, wrist)

def legs(M, x, y, z0, z1, colour, r):
    for s in (-1, 1): spike(M, [(s * x, y, z0, r, r), (s * x * 0.8, y - r, (z0 + z1) / 2, r * 0.7, r * 0.7), (s * x * 0.8, y - r, z1, r * 0.4, r * 0.4)], colour, 4)

def pelican():
    M = Mesh(); M.inner = 1.18; back = (0.30, 0.30, 0.31); belly = (0.055, 0.038, 0.028); neck = (0.11, 0.045, 0.02)
    loft(M, [(-0.52, 0.01, 0.034, 0.020, back, belly), (-0.34, 0.0, 0.087, 0.074, back, belly), (-0.05, -0.01, 0.127, 0.114, back, belly), (0.22, 0.0, 0.121, 0.107, back, belly), (0.40, 0.05, 0.074, 0.080, back, neck),
             (0.46, 0.14, 0.065, 0.075, WHITE, neck), (0.42, 0.21, 0.055, 0.06, WHITE, neck), (0.50, 0.25, 0.10, 0.098, PALE, WHITE), (0.61, 0.25, 0.082, 0.08, (0.85, 0.66, 0.2), PALE)])
    spike(M, [(0, 0.24, 0.595, 0.042, 0.04), (0, 0.20, 0.82, 0.04, 0.045), (0, 0.14, 1.02, 0.03, 0.032), (0, 0.085, 1.16, 0.016, 0.014), (0, 0.055, 1.18, 0.001, 0.001)], (0.34, 0.27, 0.17), tip_colour=(0.6, 0.3, 0.05))
    spike(M, [(0, 0.205, 0.60, 0.02, 0.025), (0, 0.12, 0.80, 0.03, 0.085), (0, 0.09, 1.00, 0.014, 0.04), (0, 0.075, 1.12, 0.002, 0.005)], (0.08, 0.06, 0.05))
    both_wings(M, 1.12, 0.15, [(0.0, 0.24, -0.28, 0.06, 0.055, back, belly), (0.22, 0.27, -0.27, 0.10, 0.05, SILVER, belly), (0.45, 0.30, -0.24, 0.12, 0.042, SILVER, GREY), (0.68, 0.23, -0.20, 0.11, 0.028, (0.05, 0.045, 0.045), GREY), (0.82, 0.16, -0.17, 0.10, 0.018, INK, INK)],
               [(1.00, (0.12, 0.06), 0.035, INK), (0.99, (0.045, -0.05), 0.035, INK), (0.97, (-0.03, -0.15), 0.035, INK), (0.93, (-0.10, -0.24), 0.035, INK)], 0.45)
    tail(M, -0.48, 0.02, 0.2, 0.2, back)
    legs(M, 0.07, -0.11, -0.3, -0.55, (0.05, 0.04, 0.035), 0.018)
    return M, 0.45

def macaw():
    M = Mesh()
    loft(M, [(-0.24, 0.0, 0.035, 0.03, SCARLET, SCARLET), (-0.12, 0.0, 0.08, 0.075, SCARLET, SCARLET), (0.03, 0.0, 0.11, 0.11, SCARLET, SCARLET), (0.15, 0.015, 0.09, 0.095, SCARLET, SCARLET), (0.22, 0.04, 0.065, 0.07, SCARLET, SCARLET),
             (0.29, 0.055, 0.075, 0.078, SCARLET, WHITE), (0.35, 0.055, 0.055, 0.058, SCARLET, WHITE)])
    spike(M, [(0, 0.065, 0.345, 0.042, 0.042), (0, 0.06, 0.42, 0.026, 0.03), (0, 0.025, 0.45, 0.012, 0.015), (0, -0.01, 0.445, 0.001, 0.001)], (0.75, 0.68, 0.5), tip_colour=INK)
    spike(M, [(0, 0.035, 0.345, 0.028, 0.022), (0, 0.012, 0.40, 0.012, 0.012), (0, 0.012, 0.41, 0.001, 0.001)], INK)
    both_wings(M, 0.56, 0.085, [(0.0, 0.13, -0.14, 0.03, 0.028, SCARLET, SCARLET), (0.22, 0.14, -0.14, 0.045, 0.024, SCARLET, SCARLET), (0.45, 0.15, -0.13, 0.055, 0.02, YELLOW, SCARLET), (0.62, 0.12, -0.12, 0.052, 0.014, BLUE, SCARLET), (0.82, 0.075, -0.10, 0.048, 0.008, BLUE, (0.5, 0.2, 0.01))],
               [(1.00, (0.06, 0.02), 0.02, BLUE), (0.98, (0.015, -0.045), 0.02, BLUE), (0.95, (-0.035, -0.11), 0.02, BLUE), (0.90, (-0.075, -0.16), 0.02, BLUE)], 0.45)
    tail(M, -0.2, 0.01, 0.34, 0.11, SCARLET, tip_colour=BLUE)
    spike(M, [(0, 0.008, -0.40, 0.022, 0.006), (0, 0.004, -0.64, 0.012, 0.004), (0, 0.0, -0.80, 0.001, 0.001)], SCARLET, 4, tip_colour=BLUE)
    return M, 0.45

def long_neck(body, belly, neckc, headc, T, L, reach, head):
    # a wader's or crane's body with its neck stretched ahead
    return [(-L * 0.5, 0.0, T * 0.25, T * 0.18, body, belly), (-L * 0.32, 0.0, T * 0.68, T * 0.6, body, belly), (-L * 0.02, -T * 0.05, T, T * 0.95, body, belly), (L * 0.25, 0.0, T * 0.82, T * 0.82, body, belly), (L * 0.42, T * 0.2, T * 0.42, T * 0.45, neckc, neckc),
            (L * 0.5 + reach * 0.35, T * 0.36, T * 0.24, T * 0.26, neckc, neckc), (L * 0.5 + reach * 0.78, T * 0.46, T * 0.22, T * 0.24, neckc, neckc), (L * 0.5 + reach, T * 0.52, head, head, headc, neckc), (L * 0.5 + reach + head * 1.3, T * 0.5, head * 0.7, head * 0.75, headc, headc)]

def ibis():
    M = Mesh(); T, L, R, H = 0.095, 0.40, 0.26, 0.048
    loft(M, long_neck(SCARLET, SCARLET, SCARLET, SCARLET, T, L, R, H)); z = L * 0.5 + R + H * 1.3; y = T * 0.5
    spike(M, [(0, y, z, 0.022, 0.024), (0, y - 0.005, z + 0.07, 0.012, 0.014), (0, y - 0.03, z + 0.13, 0.008, 0.009), (0, y - 0.075, z + 0.17, 0.001, 0.001)], (0.45, 0.07, 0.04), 5)
    both_wings(M, 0.55, 0.075, [(0.0, 0.11, -0.13, 0.025, 0.024, SCARLET, SCARLET), (0.22, 0.125, -0.13, 0.045, 0.022, SCARLET, SCARLET), (0.45, 0.14, -0.11, 0.055, 0.018, SCARLET, SCARLET), (0.65, 0.11, -0.10, 0.052, 0.012, SCARLET, SCARLET), (0.82, 0.075, -0.085, 0.048, 0.008, INK, INK)],
               [(1.00, (0.055, 0.03), 0.018, INK), (0.98, (0.015, -0.03), 0.018, INK), (0.95, (-0.03, -0.085), 0.018, INK), (0.90, (-0.065, -0.13), 0.018, INK)], 0.45)
    tail(M, -L * 0.46, 0.005, 0.13, 0.11, SCARLET)
    legs(M, 0.028, -0.06, -0.12, -L * 0.5 - 0.3, (0.5, 0.05, 0.035), 0.011)
    return M, 0.45

def crane():
    M = Mesh(); T, L, R, H = 0.16, 0.72, 0.52, 0.055
    loft(M, long_neck(GREY, (0.30, 0.31, 0.34), SLATE, (0.55, 0.03, 0.02), T, L, R, H)); z = L * 0.5 + R + H * 1.3; y = T * 0.5
    spike(M, [(0, y, z, 0.026, 0.028), (0, y - 0.006, z + 0.08, 0.013, 0.015), (0, y - 0.012, z + 0.14, 0.001, 0.001)], (0.25, 0.22, 0.15), 5)
    for s in (-1, 1): spike(M, [(s * 0.05, y - 0.012, z - 0.14, 0.008, 0.016), (s * 0.048, y - 0.012, z - 0.04, 0.009, 0.018), (s * 0.03, y - 0.012, z + 0.0, 0.002, 0.004)], WHITE, 4)
    both_wings(M, 1.15, 0.13, [(0.0, 0.23, -0.27, 0.05, 0.045, GREY, (0.3, 0.31, 0.34)), (0.22, 0.26, -0.27, 0.085, 0.042, GREY, (0.3, 0.31, 0.34)), (0.45, 0.29, -0.23, 0.105, 0.035, GREY, GREY), (0.66, 0.23, -0.21, 0.10, 0.024, SLATE, GREY), (0.80, 0.17, -0.18, 0.09, 0.015, INK, INK)],
               [(1.00, (0.14, 0.09), 0.035, INK), (0.995, (0.065, -0.02), 0.035, INK), (0.975, (-0.015, -0.12), 0.035, INK), (0.94, (-0.09, -0.21), 0.035, INK), (0.89, (-0.15, -0.28), 0.035, INK)], 0.45)
    tail(M, -L * 0.46, 0.01, 0.22, 0.18, SLATE, tip_colour=INK)
    legs(M, 0.045, -0.10, -0.2, -L * 0.5 - 0.6, (0.035, 0.03, 0.03), 0.018)
    return M, 0.45

def stork():
    M = Mesh(); T, L, R, H = 0.16, 0.66, 0.40, 0.062
    loft(M, long_neck(WHITE, WHITE, WHITE, WHITE, T, L, R, H)); z = L * 0.5 + R + H * 1.3; y = T * 0.5
    spike(M, [(0, y, z, 0.035, 0.038), (0, y - 0.015, z + 0.13, 0.018, 0.02), (0, y - 0.035, z + 0.23, 0.001, 0.001)], (0.75, 0.05, 0.02), 6)
    both_wings(M, 1.05, 0.13, [(0.0, 0.23, -0.29, 0.05, 0.045, WHITE, WHITE), (0.22, 0.26, -0.29, 0.085, 0.042, WHITE, WHITE), (0.45, 0.28, -0.27, 0.105, 0.035, WHITE, WHITE), (0.60, 0.24, -0.25, 0.10, 0.026, INK, WHITE), (0.80, 0.17, -0.20, 0.09, 0.016, INK, INK)],
               [(1.00, (0.14, 0.09), 0.036, INK), (0.995, (0.065, -0.02), 0.036, INK), (0.975, (-0.015, -0.12), 0.036, INK), (0.94, (-0.09, -0.21), 0.036, INK), (0.89, (-0.16, -0.29), 0.036, INK)], 0.45)
    tail(M, -L * 0.46, 0.01, 0.2, 0.19, WHITE)
    legs(M, 0.045, -0.10, -0.2, -L * 0.5 - 0.52, (0.7, 0.07, 0.03), 0.018)
    return M, 0.45

def tern():
    M = Mesh(); grey = (0.68, 0.71, 0.74)
    loft(M, [(-0.17, 0.0, 0.02, 0.018, WHITE, WHITE), (-0.08, 0.0, 0.05, 0.045, grey, WHITE), (0.02, 0.0, 0.066, 0.062, grey, WHITE), (0.11, 0.005, 0.055, 0.055, grey, WHITE), (0.16, 0.015, 0.038, 0.04, WHITE, WHITE), (0.19, 0.024, 0.043, 0.047, INK, WHITE), (0.25, 0.024, 0.033, 0.036, INK, WHITE)])
    spike(M, [(0, 0.02, 0.248, 0.02, 0.022), (0, 0.012, 0.32, 0.008, 0.009), (0, 0.0, 0.37, 0.001, 0.001)], ORANGE, 5, tip_colour=INK)
    both_wings(M, 0.50, 0.05, [(0.0, 0.075, -0.085, 0.018, 0.015, grey, WHITE), (0.22, 0.09, -0.075, 0.032, 0.014, grey, WHITE), (0.45, 0.095, -0.05, 0.042, 0.011, grey, WHITE), (0.66, 0.065, -0.055, 0.038, 0.007, grey, WHITE), (0.84, 0.02, -0.07, 0.034, 0.004, (0.14, 0.15, 0.17), WHITE)],
               [(1.00, (-0.02, -0.11), 0.012, (0.10, 0.10, 0.12)), (0.95, (-0.055, -0.13), 0.012, grey)], 0.45)
    tail(M, -0.15, 0.003, 0.22, 0.09, WHITE, fork=0.85)
    return M, 0.45

def frigate():
    M = Mesh()
    loft(M, [(-0.40, 0.0, 0.03, 0.025, INK, INK), (-0.22, 0.0, 0.075, 0.065, INK, INK), (0.02, 0.0, 0.11, 0.095, INK, INK), (0.20, 0.0, 0.095, 0.09, INK, INK), (0.30, 0.0, 0.065, 0.07, INK, SCARLET), (0.38, 0.02, 0.066, 0.064, INK, SCARLET), (0.45, 0.025, 0.045, 0.045, INK, INK)])
    spike(M, [(0, 0.025, 0.445, 0.032, 0.03), (0, 0.015, 0.57, 0.014, 0.015), (0, 0.005, 0.64, 0.011, 0.012), (0, -0.03, 0.655, 0.001, 0.001)], (0.22, 0.24, 0.28), 5)
    spike(M, [(0, -0.035, 0.20, 0.02, 0.02), (0, -0.095, 0.31, 0.065, 0.06), (0, -0.04, 0.41, 0.022, 0.02)], SCARLET, 8)
    both_wings(M, 1.15, 0.085, [(0.0, 0.13, -0.15, 0.03, 0.032, INK, INK), (0.22, 0.20, -0.07, 0.075, 0.028, INK, INK), (0.42, 0.27, 0.04, 0.11, 0.022, (0.04, 0.03, 0.02), INK), (0.66, 0.12, -0.07, 0.095, 0.014, INK, INK), (0.84, -0.04, -0.17, 0.085, 0.008, INK, INK)],
               [(1.00, (-0.12, -0.34), 0.026, INK), (0.95, (-0.17, -0.37), 0.022, INK)], 0.42)
    tail(M, -0.36, 0.005, 0.46, 0.13, INK, fork=1.0)
    return M, 0.42

def puffin():
    M = Mesh()
    loft(M, [(-0.14, 0.0, 0.017, 0.013, INK, INK), (-0.08, 0.0, 0.046, 0.042, INK, WHITE), (0.01, -0.005, 0.068, 0.066, INK, WHITE), (0.09, 0.0, 0.055, 0.058, INK, WHITE), (0.125, 0.018, 0.041, 0.044, INK, INK), (0.17, 0.03, 0.053, 0.054, INK, WHITE), (0.215, 0.028, 0.039, 0.039, INK, WHITE)])
    spike(M, [(0, 0.022, 0.21, 0.018, 0.036), (0, 0.016, 0.25, 0.01, 0.026), (0, 0.008, 0.275, 0.005, 0.01), (0, 0.0, 0.282, 0.001, 0.001)], ORANGE, 6, tip_colour=(0.7, 0.04, 0.02))
    both_wings(M, 0.32, 0.065, [(0.0, 0.05, -0.065, 0.02, 0.015, INK, GREY), (0.22, 0.055, -0.062, 0.028, 0.013, INK, GREY), (0.48, 0.055, -0.05, 0.033, 0.01, INK, GREY), (0.70, 0.04, -0.045, 0.031, 0.007, INK, GREY), (0.86, 0.022, -0.038, 0.029, 0.004, INK, INK)],
               [(1.00, (0.012, -0.012), 0.01, INK), (0.96, (-0.016, -0.045), 0.01, INK)], 0.48)
    tail(M, -0.12, 0.0, 0.07, 0.07, INK)
    legs(M, 0.035, -0.055, -0.07, -0.21, ORANGE, 0.011)
    return M, 0.48

def vulture():
    M = Mesh(); M.inner = 1.18; body = BUFF; ruff = (0.70, 0.64, 0.48)
    loft(M, [(-0.45, 0.0, 0.05, 0.03, body, body), (-0.28, 0.0, 0.14, 0.11, body, body), (0.0, -0.01, 0.21, 0.17, body, body), (0.22, 0.0, 0.18, 0.15, body, body), (0.35, 0.03, 0.13, 0.12, ruff, ruff), (0.41, 0.045, 0.07, 0.07, ruff, ruff), (0.50, 0.05, 0.045, 0.048, (0.55, 0.4, 0.3), (0.55, 0.4, 0.3)), (0.57, 0.065, 0.06, 0.062, (0.62, 0.5, 0.38), (0.45, 0.3, 0.2)), (0.63, 0.06, 0.042, 0.045, (0.62, 0.5, 0.38), GREY)])
    spike(M, [(0, 0.062, 0.625, 0.032, 0.038), (0, 0.052, 0.70, 0.022, 0.028), (0, 0.022, 0.73, 0.01, 0.012), (0, -0.005, 0.722, 0.001, 0.001)], (0.30, 0.25, 0.16), 6, tip_colour=INK)
    both_wings(M, 1.30, 0.17, [(0.0, 0.28, -0.34, 0.06, 0.065, body, (0.24, 0.16, 0.08)), (0.22, 0.31, -0.37, 0.11, 0.06, body, (0.45, 0.34, 0.18)), (0.45, 0.33, -0.36, 0.14, 0.05, BUFF, (0.24, 0.16, 0.08)), (0.60, 0.31, -0.34, 0.14, 0.038, INK, INK), (0.75, 0.25, -0.29, 0.135, 0.025, INK, INK)],
               [(1.00, (0.23, 0.22), 0.042, INK), (0.99, (0.13, 0.08), 0.045, INK), (0.975, (0.025, -0.07), 0.045, INK), (0.95, (-0.08, -0.21), 0.045, INK), (0.91, (-0.17, -0.33), 0.045, INK), (0.86, (-0.24, -0.40), 0.045, INK)], 0.45)
    tail(M, -0.40, 0.01, 0.24, 0.26, INK)
    legs(M, 0.07, -0.12, -0.22, -0.46, (0.18, 0.16, 0.13), 0.022)
    return M, 0.45

def albatross():
    M = Mesh(); dark = (0.045, 0.04, 0.04)
    loft(M, [(-0.55, 0.01, 0.04, 0.03, dark, WHITE), (-0.36, 0.0, 0.11, 0.095, WHITE, WHITE), (-0.05, -0.01, 0.17, 0.16, WHITE, WHITE), (0.24, 0.0, 0.15, 0.145, WHITE, WHITE), (0.40, 0.03, 0.09, 0.095, WHITE, WHITE), (0.50, 0.055, 0.075, 0.078, WHITE, WHITE), (0.59, 0.075, 0.09, 0.09, WHITE, WHITE), (0.68, 0.07, 0.062, 0.062, WHITE, WHITE)])
    spike(M, [(0, 0.068, 0.675, 0.044, 0.048), (0, 0.055, 0.82, 0.022, 0.026), (0, 0.048, 0.89, 0.018, 0.022), (0, 0.012, 0.91, 0.001, 0.001)], (0.85, 0.52, 0.36), 6, tip_colour=(0.8, 0.55, 0.1))
    both_wings(M, 1.70, 0.13, [(0.0, 0.17, -0.19, 0.05, 0.05, dark, WHITE), (0.22, 0.19, -0.16, 0.10, 0.042, dark, WHITE), (0.45, 0.20, -0.11, 0.13, 0.032, dark, WHITE), (0.68, 0.12, -0.10, 0.125, 0.022, dark, WHITE), (0.86, 0.03, -0.11, 0.115, 0.012, INK, INK)],
               [(1.00, (-0.04, -0.17), 0.028, INK), (0.95, (-0.085, -0.19), 0.025, INK)], 0.45)
    tail(M, -0.50, 0.015, 0.2, 0.19, WHITE, tip_colour=dark)
    legs(M, 0.06, -0.11, -0.3, -0.62, (0.7, 0.45, 0.4), 0.018)
    return M, 0.45

KINDS = dict(pelican=pelican, macaw=macaw, ibis=ibis, crane=crane, tern=tern, frigate=frigate, puffin=puffin, vulture=vulture, stork=stork, albatross=albatross)

def write(made):
    out = ["// Made by art/scripts/birds_near.py: the near shapes of the birds. Edit that, not this.",
           "// Each: p positions (mm), c colours (0-255, linear), w part of each corner (0 body, 1 left wing, 2 right; +4 beyond the wrist),",
           "// i triangles, wrist: [shoulder x, wrist x] in m.", "export const VERSION = 1;", "export const SHAPES = {"]
    for name, (M, wrist) in made.items():
        half = max(abs(v[0]) for v in M.v); root = min(abs(v[0]) for v, p in zip(M.v, M.part) if p[0])
        p = ",".join(str(int(round(a * 1000))) for v in M.v for a in v)
        c = ",".join(str(int(round(min(1, a) * 255))) for q in M.c for a in q)
        w = "".join(str(a + 4 * b) for a, b in M.part)
        i = ",".join(str(a) for f in M.f for a in f)
        out.append(f'    {name}: {{ wrist: [{root:.3f}, {root + wrist * (half - root):.3f}], w: "{w}",\n        p: [{p}],\n        c: [{c}],\n        i: [{i}] }},')
    out.append("};")
    open(os.path.join(ROOT, "src", "data", "birdshapes.js"), "w", newline="\n").write("\n".join(out) + "\n")

def sheet(made, path):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    def obj(name, M, place):
        me = bpy.data.meshes.new(name); me.from_pydata([place(v) for v in M.v], [], M.f); me.update()
        col = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
        for k, q in enumerate(M.c): col.data[k].color = (*q, 1)
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    cw, ch = 3.0, 1.75
    names = list(made)
    for k, name in enumerate(names):
        M = made[name][0]; span = 2 * max(abs(v[0]) for v in M.v); s = 2.5 / span
        cx, cy = (k % 2) * cw * 3.15, -(k // 2) * ch
        # side: nose to the right; above: nose to the right; behind: as one follows it (world: x across, z up, seen along +y)
        obj(name + "s", M, lambda v: (cx + v[2] * s, -v[0] * s, cy + v[1] * s))
        obj(name + "t", M, lambda v: (cx + cw + v[2] * s * 0.62, -v[1] * s * 0.62, cy - v[0] * s * 0.62))
        obj(name + "b", M, lambda v: (cx + cw * 2.05 + v[0] * s, v[2] * s, cy + v[1] * s))
        cu = bpy.data.curves.new(name, "FONT"); cu.body = f"{name}  {span:.2f} m  {len(M.f)} tris"; cu.size = 0.16
        t = bpy.data.objects.new(name + "n", cu); t.location = (cx - 1.3, -3, cy + 0.66); t.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(t)
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; rows = (len(names) + 1) // 2
    W, H = cw * 3.15 * 2, ch * rows
    cam.ortho_scale = max(W, H)
    o = bpy.data.objects.new("c", cam); o.location = (-1.55 + W / 2, -30, -(rows - 1) * ch / 2); o.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(o); sc.camera = o
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading; sh.light = "STUDIO"; sh.color_type = "VERTEX"; sh.background_type = "VIEWPORT"; sh.background_color = (0.22, 0.22, 0.22)
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = 3200; sc.render.resolution_y = int(3200 * H / W); sc.render.filepath = path
    bpy.ops.render.render(write_still=True)

made = {k: f() for k, f in KINDS.items()}
for k, (M, _) in made.items(): print(k, "triangles", len(M.f), "corners", len(M.v))
write(made)
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if "--sheet" in args: sheet(made, args[args.index("--sheet") + 1])

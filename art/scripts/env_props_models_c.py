# Sky Runner props: wildlife (see env_props_models.py). Static models posed to read at a glance, with what a simple
# animation needs: child nodes for the parts that turn (wings, a neck, a tail), named pivots in the sidecar, and a
# motion weight in UV2 x (0: the still body; up to 1: wing tips, ears, a tail's end), with a phase per part in UV2 y.
# The animals face -Y (glTF +Z); their left is +X.
import math
import numpy as np
from env_props_lib import lin, grad, ring, unit
from env_props_models import asset, ALL, COOL, WOODED, tuft

TAU = 2 * math.pi


def body(b, spine, cell, n=8, tint=None, tip0=None, tip1=None, x0=0.0, **kw):
    """a body along a spine in the YZ plane: [(y, z, half width, half height above[, below]), ...]; the sections do not
    twist where the spine turns upward (a neck). tip0/tip1: how far past the ends it closes to a point"""
    sp = list(spine)
    if b.lod and len(sp) > 4:
        sp = sp[::2] + ([sp[-1]] if (len(sp) - 1) % 2 else [])
        if isinstance(tint, list):
            tint = tint[::2] + ([tint[-1]] if (len(tint) - 1) % 2 else [])
    k = len(sp)
    n = b.n(n, max(4, n // 2 + 1))
    a = -math.pi / 2 + np.arange(n) * TAU / n
    ca, sa = np.cos(a), np.sin(a)
    R = []; T = []
    for i, s in enumerate(sp):
        p0 = sp[max(i - 1, 0)]; p1 = sp[min(i + 1, k - 1)]
        t = unit((0, p1[0] - p0[0], p1[1] - p0[1]))
        ny, nz = t[2], -t[1]
        h = np.where(sa >= 0, s[3], s[4] if len(s) > 4 else s[3])
        R.append(np.stack([x0 + ca * s[2], s[0] + sa * h * ny, s[1] + sa * h * nz], -1))
        T.append(t)
    tl = list(tint) if isinstance(tint, list) else None
    if tip0 is not None:
        R.insert(0, np.array([x0, sp[0][0], sp[0][1]]) - T[0] * tip0)
        tl = [tl[0]] + tl if tl else tl
    if tip1 is not None:
        R.append(np.array([x0, sp[-1][0], sp[-1][1]]) + T[-1] * tip1)
        tl = tl + [tl[-1]] if tl else tl
    kw.setdefault('cap0', tip0 is None); kw.setdefault('cap1', tip1 is None)
    b.skin(R, cell, tint=tl if tl else tint, **kw)


def eye(b, p, r=0.01, tint='#141414'):
    if b.hi():
        b.blob(p, r, 'plain_dark', n=4, m=1, noise=0.0, tint=tint)


# ---------------------------------------------------------------- birds
def wing(b, side, root, span, le, chord, zs, tint=None, cell='wing', ph=0.0):
    """a spread wing as a thin two-sided sheet: stations from the root out; le: the leading edge's y at each (forward is
    -y), chord: its width there, zs: its height. UV: u along the span, the leading edge at the cell's top. UV2 x: the
    span fraction (a flap bends the wing by it)"""
    k = len(le)
    idx = list(range(k)) if b.hi() or k <= 3 else [0, k // 2, k - 1]
    P = []; uv = []
    for i in idx:
        t = i / (k - 1)
        x = root[0] + side * span * t
        P += [(x, root[1] + le[i], root[2] + zs[i]), (x, root[1] + le[i] + chord[i], root[2] + zs[i] - 0.15 * chord[i] * (1 - t))]
        uv += [(t, 1.0), (t, 0.0)]
    faces = []
    for j in range(len(idx) - 1):
        q = [2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2]
        if side > 0:
            q = q[::-1]
        faces.append((q, [uv[i] for i in q]))
    x0 = abs(root[0])
    b._add(P, faces, cell, tint=tint, ds=True, ph=ph, sw=lambda Q: np.clip((np.abs(Q[:, 0]) - x0) / span, 0, 1))


def bird(b, spine, tint, head, head_r, beak, legs=None, tail=None, folded=None, eye_r=0.007, head_tint=None, n=8, feet='toes', cell='feathers'):
    """a bird standing, swimming or flying, facing -Y. spine: tail root to neck top (see body); head: (y, z) of its
    centre; beak: (length, radius, colour, droop); legs: (y, x, top z, colour, radius) or None; tail: (length, half width
    at the root, at the end, colour, rise); folded: (colour, tip colour) for wings folded on the flanks"""
    body(b, spine, cell, n=n, tint=tint, tip0=spine[0][2] * 0.6)
    hy, hz = head
    b.blob((0, hy, hz), (head_r * 0.92, head_r * 1.15, head_r), cell, n=b.n(7, 5), m=b.n(3, 2), noise=0.0,
           tint=head_tint if head_tint is not None else (tint[-1] if isinstance(tint, list) else tint), uvr=(0, 0, 0.5, 0.5), sw=0.6)
    bl, br, bc, droop = beak
    y0 = hy - head_r * 0.85
    b.tube([(0, y0, hz - head_r * 0.1), (0, y0 - bl * 0.55, hz - head_r * 0.12 - droop * 0.3), (0, y0 - bl, hz - head_r * 0.15 - droop)], [br, br * 0.75, br * 0.2], 'plain_white',
           n=b.n(5, 3), tint=bc, tip=True, sw=0.6)
    for s in (-1, 1):
        eye(b, (s * head_r * 0.8, hy - head_r * 0.45, hz + head_r * 0.2), eye_r)
    if tail:
        tlen, w0, w1, tc, rise = tail
        y, z = spine[0][0], spine[0][1]
        b._add([(-w0, y - 0.02, z), (w0, y - 0.02, z), (w1, y + tlen, z + rise), (0, y + tlen * 1.08, z + rise * 1.05), (-w1, y + tlen, z + rise)],
               [([0, 1, 2, 3, 4], [(0.1, 0.0), (0.1, 0.9), (0.6, 1.0), (0.66, 0.5), (0.6, 0.0)])], 'wing', tint=tc, ds=True, sw=0.4)
    if folded:
        wc, tc = folded
        i0 = len(spine) // 2
        w = spine[i0][2]; hh = spine[i0][3]; zc = spine[i0][1]
        ys = [spine[0][0] + (tail[0] * 0.75 if tail else 0.03), spine[1][0], spine[i0][0], spine[min(i0 + 1, len(spine) - 2)][0]]
        sec = [(ys[0], zc + hh * 0.1, w * 0.1, hh * 0.2, w * 0.3), (ys[1], zc + hh * 0.3, w * 0.2, hh * 0.5, w * 0.72), (ys[2], zc + hh * 0.3, w * 0.26, hh * 0.72, w * 0.84),
               (ys[3], zc + hh * 0.4, w * 0.2, hh * 0.5, w * 0.74)]
        for s in (-1, 1):
            # a flattened pod lying on the flank, closing to a point at the tip and at the shoulder
            k = b.n(6, 4)
            a = -math.pi / 2 + np.arange(k) * TAU / k * s
            R = [np.array([s * sec[0][4] * 0.5, sec[0][0] + 0.25 * (sec[0][0] - sec[1][0]), sec[0][1]])]
            for (y, z, ww, h, x) in sec:
                R.append(np.stack([s * x + np.cos(a) * ww, np.full(k, y), z + np.sin(a) * h], -1))
            R.append(np.array([s * sec[3][4] * 0.8, sec[3][0] - 0.3 * (sec[2][0] - sec[3][0]), sec[3][1]]))
            if s < 0:
                R = [r if r.ndim == 1 else r[::-1] for r in R]
            b.skin(R, 'feathers', tint=[tc, tc, wc, wc, wc, wc])
    if legs:
        ly, lx, lz, lc, lr = legs
        for s in (-1, 1):
            b.tube([(s * lx, ly + lr, lz), (s * lx, ly + lr * 2.5, lz * 0.45), (s * lx, ly, 0.004)], [lr * 1.3, lr, lr], 'plain_white', n=3, tint=lc)
            if feet and (b.hi() or feet == 'web'):
                f = lr * 9
                if feet == 'web':
                    b.poly([(s * lx, ly + f * 0.25, 0.004), (s * lx - f * 0.55, ly - f, 0.004), (s * lx + f * 0.55, ly - f, 0.004)], 'plain_white', tint=lc, nup=True)
                else:
                    for dx in (-0.5, 0, 0.5):
                        b.tube([(s * lx, ly, 0.004), (s * lx + dx * f, ly - f * (1 - abs(dx) * 0.3), 0.003)], lr * 0.6, 'plain_white', n=3, tint=lc)
    b.pivot('head', (0, hy, hz))


GULL = [(0.19, 0.27, 0.02, 0.016), (0.11, 0.265, 0.055, 0.045), (0.0, 0.26, 0.082, 0.07, 0.075), (-0.1, 0.275, 0.078, 0.07, 0.078), (-0.165, 0.315, 0.05, 0.05, 0.055),
        (-0.19, 0.37, 0.034, 0.034)]


@asset('gull_standing', 'wildlife', 'a gull standing, 0.45 m tall', ['beach', 'shore_rocks', 'airfield_apron', 'settlement', 'water'], ALL, per100=0.15, spacing=1.5, cluster=(1, 6, 5),
       lod0_to=14, cull=140, near=['jetty_post', 'rowboat', 'shed_small', 'water_edge'], align='upright',
       anim='the head turns about the pivot head (UV2 x is 0.6 there); it takes off when the player comes within 5 m: swap for gull_flying',
       note='stands on posts, roofs, rocks and the sand; on water sink it 0.2 m so the legs are under')
def gull_standing(b):
    b.ao = (0.05, 0.75)
    bird(b, GULL, '#f4f2ea', (-0.205, 0.415), 0.04, (0.07, 0.014, '#e3b52a', 0.012), legs=(0.01, 0.032, 0.2, '#e0a08a', 0.006), tail=(0.1, 0.022, 0.04, '#f4f2ea', -0.01),
         folded=('#a4adb6', '#1c1c20'), feet='web')


def _flyer(b, spine, tint, head, head_r, beak, span, le, chord, zs, wing_tint, tail, root, head_tint=None, tuck=None, n=8):
    bird(b, spine, tint, head, head_r, beak, tail=tail, head_tint=head_tint, n=n)
    for s, name in ((1, 'wing_L'), (-1, 'wing_R')):
        pv = (s * root[0], root[1], root[2])
        with b.node(name, pv):
            wing(b, s, pv, span, le, chord, zs, tint=wing_tint, ph=0.0)
    if tuck and b.hi():
        for s in (-1, 1):
            b.tube([(s * tuck[1], tuck[0], tuck[2]), (s * tuck[1], tuck[0] + 0.1, tuck[2] + 0.005)], 0.006, 'plain_white', n=3, tint=tuck[3], tip=True)


@asset('gull_flying', 'wildlife', 'a gull gliding, wings spread 1.3 m (each wing its own node)', ['air'], ALL, per100=0.0, spacing=8, cluster=(1, 5, 30), shade=False, lod0_to=25,
       cull=400, near=['shore', 'water', 'jetty', 'airfield'], align='upright',
       anim='the child nodes wing_L and wing_R turn about their origins (the shoulders) on the body\'s long axis (glTF Z): +-25 degrees for a flap, held near 5 for a glide; '
            'or bend the wings in the vertex shader by UV2 x (the span fraction). Fly it on a slow circle, banked 10 degrees',
       note='the origin is the body\'s centre: place it in the air; 5 to 40 m up near a shore')
def gull_flying(b):
    b.ao = None
    sp = [(0.2, 0.0, 0.02, 0.016), (0.11, 0.0, 0.055, 0.045), (0.0, 0.0, 0.075, 0.06, 0.065), (-0.11, 0.005, 0.07, 0.058, 0.062), (-0.19, 0.012, 0.045, 0.042), (-0.235, 0.016, 0.034, 0.032)]
    _flyer(b, sp, '#f4f2ea', (-0.265, 0.02), 0.038, (0.07, 0.014, '#e3b52a', 0.01), 0.6, [-0.02, -0.07, -0.1, -0.04, 0.1], [0.17, 0.19, 0.17, 0.13, 0.03],
           [0.0, 0.035, 0.06, 0.05, 0.02], '#b4bcc4', (0.11, 0.022, 0.05, '#f4f2ea', 0.0), (0.045, -0.1, 0.03), tuck=(0.06, 0.025, -0.05, '#e0a08a'))


@asset('eagle_soaring', 'wildlife', 'an eagle soaring, broad fingered wings spread 2.1 m (each wing its own node)', ['air'], ALL, per100=0.0, spacing=300, shade=False,
       lod0_to=40, cull=900, near=['mountain', 'cliff', 'lake', 'shore'], align='upright',
       anim='the child nodes wing_L and wing_R turn about their origins on the body\'s long axis: a slow +-6 degree rock while it soars; fly it on a wide circle (60 m), banked 15 degrees, '
            'rising slowly', note='the origin is the body\'s centre: place it high (60 to 300 m), one or two over a valley')
def eagle_soaring(b):
    b.ao = None
    sp = [(0.3, 0.0, 0.035, 0.025), (0.18, 0.0, 0.085, 0.065), (0.0, 0.0, 0.115, 0.09, 0.1), (-0.17, 0.005, 0.105, 0.085, 0.095), (-0.29, 0.015, 0.07, 0.06), (-0.35, 0.02, 0.052, 0.05)]
    _flyer(b, sp, '#4a3524', (-0.4, 0.025), 0.058, (0.085, 0.024, '#e0b030', 0.035), 0.98, [0.0, -0.06, -0.09, -0.07, -0.02], [0.36, 0.4, 0.4, 0.38, 0.3],
           [0.0, 0.04, 0.09, 0.15, 0.22], '#5a4330', (0.24, 0.05, 0.13, '#e9e4d6', 0.0), (0.08, -0.2, 0.04), head_tint='#d9cdb4', tuck=(0.1, 0.04, -0.08, '#e0b030'), n=9)


@asset('songbird', 'wildlife', 'a small songbird perched, 14 cm', ['forest_floor', 'meadow', 'settlement', 'airfield_apron'], ['temperate', 'boreal', 'tropical', 'tundra'],
       per100=0.3, spacing=2, cluster=(1, 4, 4), shade=False, lod0_to=8, cull=40, near=['fence_section', 'fence_wire', 'signpost', 'bush', 'branch_fallen', 'bench'], align='upright',
       anim='hops: move the whole bird 5 cm up and forward in a tenth of a second, twice a second, with pauses; the tail flicks by UV2 x; it flies off when the player comes within 3 m',
       note='on fence posts and rails, signposts, branches and the ground')
def songbird(b):
    b.ao = (0.02, 0.8)
    sp = [(0.045, 0.058, 0.008, 0.007), (0.025, 0.056, 0.022, 0.02), (0.0, 0.055, 0.03, 0.028, 0.03), (-0.028, 0.062, 0.028, 0.027, 0.03), (-0.045, 0.078, 0.02, 0.02)]
    bird(b, sp, grad('#e9a05a', '#6a5a44', 0.045, 0.07), (-0.052, 0.094), 0.019, (0.016, 0.005, '#3a3026', 0.002), legs=(0.004, 0.012, 0.035, '#5a4a3a', 0.0018),
         tail=(0.05, 0.006, 0.012, '#4a4034', 0.012), folded=('#5a4c3a', '#3a3026'), eye_r=0.0035, head_tint='#5a4c3c', n=6, feet=None)


@asset('crow', 'wildlife', 'a crow standing, 0.33 m tall', ['meadow', 'airfield_apron', 'settlement', 'forest_floor', 'beach'], COOL, per100=0.08, spacing=3, cluster=(1, 4, 8),
       lod0_to=14, cull=120, near=['wreck_car', 'wreck_tractor', 'fence_section', 'shed_small', 'field_edge'], align='upright',
       anim='pecks: the whole bird pitches 35 degrees forward about its feet and back, now and then; the head turns about the pivot head; it flies off within 6 m',
       note='on the ground in ones and twos, on roofs and fence posts')
def crow(b):
    b.ao = (0.04, 0.8)
    sp = [(0.16, 0.2, 0.018, 0.014), (0.09, 0.2, 0.048, 0.04), (0.0, 0.2, 0.068, 0.058, 0.062), (-0.085, 0.215, 0.064, 0.058, 0.064), (-0.14, 0.25, 0.044, 0.044, 0.048),
          (-0.165, 0.295, 0.032, 0.032)]
    bird(b, sp, grad('#1a1b20', '#2c2e38', 0.15, 0.3), (-0.18, 0.33), 0.036, (0.065, 0.015, '#18181a', 0.012), legs=(0.01, 0.028, 0.15, '#1c1c1e', 0.0055),
         tail=(0.13, 0.02, 0.04, '#1c1d22', -0.02), folded=('#22242c', '#141418'), eye_r=0.006, feet='toes')


@asset('duck', 'wildlife', 'a duck swimming, 0.5 m (the origin at the waterline)', ['water'], ['temperate', 'boreal', 'tundra', 'tropical'], per100=0.05, spacing=1.5,
       cluster=(2, 6, 5), shade=False, lod0_to=14, cull=140, near=['lake_shore', 'reeds', 'jetty', 'river'], align='upright',
       anim='drifts slowly along a path, bobbing 1 cm with the waves; now and then it tips up (pitch 80 degrees forward for two seconds)',
       note='on calm water near a shore: the part below the origin is under water')
def duck(b):
    b.ao = None
    sp = [(0.24, 0.07, 0.02, 0.016), (0.17, 0.045, 0.07, 0.045, 0.06), (0.04, 0.03, 0.105, 0.07, 0.085), (-0.1, 0.035, 0.1, 0.07, 0.09), (-0.175, 0.08, 0.06, 0.055, 0.07),
          (-0.19, 0.14, 0.032, 0.032)]
    bird(b, sp, ['#3a3430', '#9a9488', '#b4aea0', '#8a5a3a', '#6a3e28', '#e9e6dc'], (-0.2, 0.185), 0.04, (0.06, 0.02, '#d9b430', 0.012),
         tail=(0.06, 0.03, 0.02, '#2a2826', 0.035), folded=('#8a8478', '#3a4a7a'), head_tint='#1f5a3a', eye_r=0.006)


@asset('heron', 'wildlife', 'a grey heron standing in the shallows, 0.95 m tall (the neck is its own node)', ['water', 'beach', 'shore_rocks'], ['temperate', 'boreal', 'tropical'],
       per100=0.01, spacing=60, lod0_to=22, cull=220, near=['lake_shore', 'reeds', 'river', 'water_edge'], align='upright',
       anim='stands still for long spells; the neck (child node neck) dips 40 degrees forward about its origin to strike, rarely; it flies off within 12 m',
       note='alone, at a water\'s edge, up to its ankles (sink it up to 0.15 m)')
def heron(b):
    b.ao = (0.05, 0.8)
    grey = grad('#e6e4dc', '#8f98a2', 0.45, 0.66)
    sp = [(0.24, 0.5, 0.022, 0.018), (0.14, 0.53, 0.07, 0.06), (0.0, 0.57, 0.095, 0.085, 0.09), (-0.1, 0.61, 0.08, 0.075, 0.085), (-0.15, 0.66, 0.05, 0.05)]
    body(b, sp, 'feathers', n=8, tint=grey, tip0=0.02)
    # the folded wings
    for s in (-1, 1):
        k = b.n(6, 4)
        a = -math.pi / 2 + np.arange(k) * TAU / k
        R = [np.array([s * 0.03, 0.3, 0.47])]
        for (y, z, ww, h, x) in ((0.2, 0.5, 0.02, 0.05, 0.06), (0.05, 0.57, 0.025, 0.075, 0.09), (-0.08, 0.62, 0.02, 0.06, 0.08)):
            R.append(np.stack([s * x + np.cos(a) * ww, np.full(k, y), z + np.sin(a) * h], -1))
        R.append(np.array([s * 0.06, -0.14, 0.65]))
        b.skin(R, 'feathers', tint=['#30343c', '#4a525c', '#7c8690', '#8a949e', '#8a949e'])
    with b.node('neck', (0, -0.14, 0.66)):
        nk = [(-0.14, 0.66, 0.04, 0.04), (-0.2, 0.74, 0.026, 0.028), (-0.17, 0.83, 0.02, 0.022), (-0.15, 0.9, 0.019, 0.02), (-0.17, 0.95, 0.024, 0.024)]
        body(b, nk, 'feathers', n=6, tint='#e9e7df', sw=0.5)
        b.blob((0, -0.19, 0.955), (0.024, 0.04, 0.025), 'feathers', n=b.n(6, 4), m=b.n(2, 1), noise=0.0, tint='#f0eee6', sw=0.6)
        b.tube([(0, -0.215, 0.955), (0, -0.29, 0.945), (0, -0.37, 0.93)], [0.014, 0.009, 0.002], 'plain_white', n=b.n(4, 3), tint='#e0a83a', tip=True, sw=0.7)
        if b.hi():
            # the black plume
            b.tube([(0, -0.2, 0.975), (0, -0.14, 0.975), (0, -0.06, 0.94)], [0.012, 0.008, 0.002], 'plain_dark', n=3, tint='#1c1c22', tip=True, sw=0.8)
            for s in (-1, 1):
                eye(b, (s * 0.021, -0.2, 0.96), 0.005)
    for s in (-1, 1):
        b.tube([(s * 0.035, 0.03, 0.5), (s * 0.035, 0.07, 0.27), (s * 0.035, 0.02, 0.004)], [0.012, 0.007, 0.006], 'plain_white', n=b.n(4, 3), tint='#8a8a5a')
        if b.hi():
            for dx in (-0.6, 0, 0.6):
                b.tube([(s * 0.035, 0.02, 0.004), (s * 0.035 + dx * 0.06, -0.06 + abs(dx) * 0.03, 0.003)], 0.004, 'plain_white', n=3, tint='#8a8a5a')
    b.pivot('head', (0, -0.19, 0.955))


def _insect(b, cell, w, h, body_len, body_r, body_tint, up=28.0, y0=0.0):
    b.ao = None
    if body_len:
        b.tube([(0, -body_len * 0.35, 0), (0, body_len * 0.1, 0.0), (0, body_len * 0.65, 0)], [body_r, body_r, body_r * 0.4], 'plain_dark', n=3, tint=body_tint, cap=(True, False), tip=True)
    dz = w * math.sin(math.radians(up)); dx = w * math.cos(math.radians(up))
    for s, name in ((1, 'wing_L'), (-1, 'wing_R')):
        with b.node(name, (0, y0, 0)):
            P = [(0, y0 + h / 2, 0), (0, y0 - h / 2, 0), (s * dx, y0 - h / 2, dz), (s * dx, y0 + h / 2, dz)]
            q = [0, 1, 2, 3] if s < 0 else [3, 2, 1, 0]
            uv = [(0, 0), (0, 1), (1, 1), (1, 0)]
            b._add(P, [(q, [uv[i] for i in q])], cell, sw=lambda Q: np.clip(np.abs(Q[:, 0]) / dx, 0, 1), ph=0.0)


FLUTTER = ('the child nodes wing_L and wing_R turn about their origins on the body\'s long axis (glTF Z): {a}; or fold the wings in the vertex shader by UV2 x (0 at the body, 1 at the '
           'tips). {m}')


@asset('butterfly_a', 'wildlife', 'an orange butterfly, 7 cm across: two alpha-cut quads (each wing pair its own node)', ['meadow', 'forest_floor', 'settlement', 'airfield_apron'],
       ['temperate', 'boreal', 'tropical'], per100=0.4, spacing=2, cluster=(1, 3, 3), shade=False, lods=1, lod0_to=10, cull=25, near=['flowers', 'meadow_grass', 'bush'], align='upright',
       anim=FLUTTER.format(a='between +70 (closed over the back) and -20 degrees, 8 to 10 beats a second with pauses on a flower', m='Move it on a wandering path 0.3 to 1.5 m above the grass'),
       note='by day in warm weather, over flowers; the origin is the body')
def butterfly_a(b):
    _insect(b, 'butterfly_a', 0.036, 0.066, 0.03, 0.0025, '#1c1814', y0=-0.004)


@asset('butterfly_b', 'wildlife', 'a blue butterfly, 5 cm across: two alpha-cut quads (each wing pair its own node)', ['meadow', 'forest_floor', 'beach'], ['temperate', 'boreal', 'tropical', 'tundra'],
       per100=0.3, spacing=2, cluster=(1, 4, 3), shade=False, lods=1, lod0_to=10, cull=25, near=['flowers', 'meadow_grass', 'puddle'], align='upright',
       anim=FLUTTER.format(a='between +70 (closed over the back) and -20 degrees, 10 beats a second with pauses', m='Move it on a wandering path 0.2 to 1 m above the grass'),
       note='by day in warm weather; several gather at a puddle\'s edge')
def butterfly_b(b):
    _insect(b, 'butterfly_b', 0.026, 0.048, 0.022, 0.002, '#1a1c24', y0=-0.003)


@asset('dragonfly', 'wildlife', 'a dragonfly, 9 cm across: a thin body and two alpha-cut wing quads (each side its own node)', ['water', 'beach', 'meadow'], ['temperate', 'boreal', 'tropical'],
       per100=0.2, spacing=3, cluster=(1, 3, 6), shade=False, lods=1, lod0_to=10, cull=30, near=['lake_shore', 'reeds', 'river', 'puddle'], align='upright',
       anim=FLUTTER.format(a='+-12 degrees at 30 beats a second (or blur: swap the wing quads\' alpha for a 50 % fade)', m='It darts: straight runs of 1 to 3 m, then hovers for a second; '
                           '0.3 to 2 m over water or a shore'), note='by day near water')
def dragonfly(b):
    _insect(b, 'dragonfly_wing', 0.045, 0.05, 0.07, 0.003, '#2a7a8a', up=6.0, y0=-0.012)
    b.blob((0, -0.03, 0.001), (0.0045, 0.005, 0.004), 'plain_dark', n=4, m=1, noise=0.0, tint='#3a6a3a')


# ---------------------------------------------------------------- mammals
def leg(b, x, pts, r, tint, cell='fur', n=5, **kw):
    """a leg in the plane x: pts [(y, z)...] hip to hoof, r: a radius per point"""
    b.tube([(x, y, z) for y, z in pts], r, cell, n=n, tint=tint, cap=(True, True), up=(1, 0, 0), **kw)


def ears(b, y, z, x, length, wid, tint, back=0.3, out=0.5, sw=1.0):
    for s in (-1, 1):
        base = np.array([s * x, y, z])
        tipp = base + np.array([s * out * length, back * length, length])
        mid = (base + tipp) / 2
        b._add([base + (0, -wid * 0.3, 0), base + (0, wid * 0.5, 0), mid + (s * wid * 0.2, wid * 0.75, 0), tipp, mid + (-s * wid * 0.1, -wid * 0.6, 0)],
               [([0, 1, 2, 3, 4][::s], [(0.1, 0.2), (0.1, 0.8), (0.5, 0.95), (0.9, 0.5), (0.5, 0.05)][::s])], 'fur', tint=tint, ds=True, sw=sw)


def deer(b, grazing=False, antlers=True):
    b.ao = (0.12, 0.75)
    coat = grad('#d9c8a8', '#8a5a36', 0.72, 1.0)
    torso = [(0.66, 1.0, 0.07, 0.08), (0.52, 1.02, 0.15, 0.16, 0.17), (0.26, 1.0, 0.17, 0.165, 0.2), (-0.05, 0.98, 0.175, 0.16, 0.23), (-0.34, 1.0, 0.165, 0.17, 0.25),
             (-0.5, 1.06, 0.12, 0.15, 0.2), (-0.58, 1.13, 0.085, 0.11, 0.13)]
    body(b, torso, 'fur', n=10, tint=coat, tip0=0.05)
    # the pale tail
    with b.node('tail', (0, 0.69, 1.05)):
        b.blob((0, 0.71, 0.98), (0.035, 0.03, 0.08), 'fur', n=5, m=1, noise=0.0, tint='#efe6d2', sw=1.0)
    legtint = grad('#2a2018', '#8a5a36', 0.02, 0.75)
    fy = -0.36 if not grazing else -0.4
    for s in (-1, 1):
        fo = (0.05 * s if grazing else 0.0)
        leg(b, s * 0.1, [(fy, 0.92), (fy - 0.01 + fo, 0.52), (fy + 0.01 + fo * 1.6, 0.1), (fy - 0.015 + fo * 1.8, 0.0)], [0.06, 0.03, 0.022, 0.028], legtint)
        leg(b, s * 0.11, [(0.5, 0.95), (0.44, 0.62), (0.57, 0.42), (0.53, 0.1), (0.51, 0.0)], [0.085, 0.05, 0.028, 0.022, 0.028], legtint)
    with b.node('neck', (0, -0.52, 1.08)):
        if grazing:
            nk = [(-0.5, 1.06, 0.1, 0.12), (-0.66, 0.9, 0.075, 0.085), (-0.8, 0.62, 0.062, 0.07), (-0.86, 0.4, 0.06, 0.066)]
            hd = [(-0.83, 0.42, 0.066, 0.07), (-0.89, 0.27, 0.052, 0.056), (-0.94, 0.13, 0.034, 0.036)]
            ear = (-0.8, 0.44, 0.06); eyes = (-0.875, 0.335); poll = (-0.84, 0.47)
        else:
            nk = [(-0.5, 1.06, 0.1, 0.12), (-0.6, 1.24, 0.075, 0.085), (-0.66, 1.44, 0.06, 0.068), (-0.69, 1.56, 0.058, 0.064)]
            hd = [(-0.66, 1.6, 0.066, 0.07), (-0.82, 1.55, 0.054, 0.058), (-0.96, 1.49, 0.034, 0.036)]
            ear = (-0.63, 1.63, 0.06); eyes = (-0.76, 1.6); poll = (-0.66, 1.67)
        ncol = '#9a6a42'
        body(b, nk, 'fur', n=8, tint=ncol, sw=0.4)
        body(b, hd, 'fur', n=7, tint=[ncol, '#8a5c3a', '#3a2a20'], tip0=0.05, tip1=0.02, sw=0.6)
        ears(b, ear[0], ear[1], ear[2], 0.14, 0.07, '#9a6a42', back=0.35 if not grazing else -0.5, out=0.6)
        for s in (-1, 1):
            eye(b, (s * 0.053, eyes[0], eyes[1]), 0.011)
        if antlers:
            for s in (-1, 1):
                p0 = np.array([s * 0.035, poll[0], poll[1]])
                beam = [p0, p0 + (s * 0.1, 0.06, 0.16), p0 + (s * 0.2, 0.1, 0.34), p0 + (s * 0.22, 0.02, 0.52)]
                b.tube(beam, [0.018, 0.015, 0.012, 0.004], 'bone', n=b.n(4, 3), tint='#b9a078', tip=True, sw=0.6)
                if b.hi():
                    b.tube([beam[0] + (0, 0, 0.03), beam[0] + (s * 0.03, -0.14, 0.12)], [0.012, 0.003], 'bone', n=3, tint='#b9a078', tip=True, sw=0.6)
                    b.tube([beam[1], beam[1] + (s * 0.05, -0.13, 0.1)], [0.012, 0.003], 'bone', n=3, tint='#b9a078', tip=True, sw=0.6)
                b.tube([beam[2], beam[2] + (s * 0.08, 0.12, 0.1)], [0.011, 0.003], 'bone', n=3, tint='#b9a078', tip=True, sw=0.6)
    b.pivot('head', (0, hd[0][0], hd[0][1]))


@asset('deer_standing', 'wildlife', 'a stag standing alert, head up, 1.05 m at the shoulder (neck and tail are their own nodes)', ['meadow', 'forest_floor'], ['temperate', 'boreal', 'tundra'],
       per100=0.004, spacing=40, cluster=(1, 3, 12), lod0_to=40, cull=500, near=['forest_edge', 'meadow_grass'], align='upright',
       anim='the child node neck turns +-25 degrees about its origin (it looks toward the player within 60 m); the node tail flicks; ears twitch by UV2 x; '
            'within 25 m swap the herd for nothing after a run (no run cycle is given)', note='at a forest\'s edge at dawn and dusk; with one or two deer_grazing')
def deer_standing(b):
    deer(b, False, True)


@asset('deer_grazing', 'wildlife', 'a hind grazing, head down, 1.05 m at the shoulder (neck and tail are their own nodes)', ['meadow', 'forest_floor'], ['temperate', 'boreal', 'tundra'],
       per100=0.006, spacing=30, cluster=(1, 4, 12), lod0_to=40, cull=500, near=['forest_edge', 'meadow_grass'], align='upright',
       anim='the child node neck swings +-8 degrees about its origin as it crops the grass, and lifts 60 degrees now and then; the node tail flicks',
       note='in meadows near cover; put a deer_standing with a group')
def deer_grazing(b):
    deer(b, True, False)


@asset('sheep', 'wildlife', 'a woolly sheep with a dark face, 0.7 m at the shoulder (the head is its own node)', ['meadow', 'settlement'], ['temperate', 'boreal', 'tundra'], per100=0.03,
       spacing=4, cluster=(3, 9, 15), lod0_to=30, cull=400, near=['fence_section', 'fence_wire', 'gate', 'field'], align='upright',
       anim='the child node head turns about its origin: down 50 degrees to graze for long spells, up to look; the tail and ears twitch by UV2 x',
       note='flocks in fenced fields by a settlement or a grass strip')
def sheep(b):
    b.ao = (0.1, 0.75)
    wool = grad('#b9b2a0', '#efeadc', 0.35, 0.75)
    torso = [(0.5, 0.6, 0.1, 0.1), (0.4, 0.62, 0.21, 0.2, 0.21), (0.15, 0.62, 0.25, 0.22, 0.25), (-0.12, 0.62, 0.25, 0.22, 0.26), (-0.36, 0.64, 0.21, 0.21, 0.23), (-0.47, 0.68, 0.13, 0.15)]
    body(b, torso, 'wool', n=10, tint=wool, tip0=0.06, tip1=0.04, S=0.5)
    b.blob((0, 0.53, 0.56), (0.035, 0.03, 0.07), 'wool', n=4, m=1, noise=0.0, tint='#d9d2c0', sw=1.0)
    face = '#2c2824'
    for s in (-1, 1):
        leg(b, s * 0.12, [(-0.3, 0.5), (-0.3, 0.26), (-0.29, 0.06), (-0.31, 0.0)], [0.055, 0.026, 0.02, 0.026], grad('#1c1a18', '#d9d2c0', 0.25, 0.45))
        leg(b, s * 0.13, [(0.36, 0.5), (0.33, 0.3), (0.4, 0.2), (0.38, 0.05), (0.37, 0.0)], [0.065, 0.035, 0.024, 0.02, 0.026], grad('#1c1a18', '#d9d2c0', 0.25, 0.45))
    with b.node('head', (0, -0.44, 0.74)):
        body(b, [(-0.42, 0.72, 0.1, 0.11), (-0.52, 0.8, 0.085, 0.09)], 'wool', n=7, tint='#e6e0d0', sw=0.4)
        body(b, [(-0.5, 0.85, 0.07, 0.07), (-0.62, 0.8, 0.058, 0.06), (-0.73, 0.74, 0.04, 0.042)], 'fur', n=7, tint=face, tip0=0.05, tip1=0.025, sw=0.6)
        b.blob((0, -0.5, 0.89), (0.075, 0.07, 0.05), 'wool', n=b.n(6, 4), m=1, noise=0.1, tint='#efeadc', sw=0.6)
        ears(b, -0.5, 0.84, 0.06, 0.1, 0.06, face, back=0.2, out=1.6, sw=1.0)
        for s in (-1, 1):
            eye(b, (s * 0.056, -0.6, 0.83), 0.009, tint='#b9a060')
    b.pivot('tail', (0, 0.52, 0.62))


@asset('fox', 'wildlife', 'a red fox standing, looking round, 0.38 m at the shoulder (head and tail are their own nodes)', ['meadow', 'forest_floor', 'beach', 'airfield_apron'],
       ['temperate', 'boreal', 'tundra'], per100=0.002, spacing=200, lod0_to=30, cull=300, near=['forest_edge', 'field_edge', 'wreck_car', 'shed_small'], align='upright',
       anim='the child node head turns +-40 degrees about its origin toward the player; the node tail sways +-10 degrees; within 20 m it slips away (fade it out behind cover)',
       note='alone, at dawn and dusk, on the edge of things')
def fox(b):
    b.ao = (0.06, 0.75)
    coat = grad('#efe6d6', '#c4622a', 0.24, 0.36)
    torso = [(0.3, 0.36, 0.04, 0.045), (0.22, 0.37, 0.075, 0.075, 0.08), (0.05, 0.36, 0.08, 0.07, 0.09), (-0.12, 0.37, 0.085, 0.075, 0.1), (-0.23, 0.4, 0.07, 0.075, 0.09), (-0.3, 0.44, 0.05, 0.06)]
    body(b, torso, 'fur', n=8, tint=coat, tip0=0.03)
    socks = grad('#1c1614', '#c4622a', 0.1, 0.3)
    for s in (-1, 1):
        leg(b, s * 0.05, [(-0.2, 0.34), (-0.2, 0.18), (-0.195, 0.04), (-0.215, 0.0)], [0.032, 0.017, 0.013, 0.016], socks, n=4)
        leg(b, s * 0.055, [(0.2, 0.34), (0.17, 0.22), (0.24, 0.14), (0.22, 0.03), (0.2, 0.0)], [0.045, 0.026, 0.015, 0.013, 0.016], socks, n=4)
    with b.node('tail', (0, 0.3, 0.37)):
        tl = [(0.3, 0.36, 0.03, 0.03), (0.42, 0.3, 0.055, 0.055), (0.56, 0.25, 0.062, 0.062), (0.68, 0.24, 0.045, 0.045)]
        body(b, tl, 'fur', n=7, tint=['#c4622a', '#c4622a', '#b4582a', '#f2ece0'], tip1=0.07, sw=lambda P: np.clip((P[:, 1] - 0.3) / 0.45, 0, 1))
    with b.node('head', (0, -0.3, 0.45)):
        body(b, [(-0.28, 0.43, 0.05, 0.058), (-0.34, 0.5, 0.045, 0.05)], 'fur', n=7, tint='#c4622a', sw=0.4)
        body(b, [(-0.33, 0.54, 0.056, 0.052), (-0.41, 0.52, 0.045, 0.042), (-0.49, 0.49, 0.02, 0.02)], 'fur', n=7, tint=['#c4622a', '#d98a4a', '#efe6d6'], tip0=0.04, tip1=0.012, sw=0.6)
        ears(b, -0.32, 0.575, 0.03, 0.085, 0.05, '#2a1c16', back=0.1, out=0.35)
        for s in (-1, 1):
            eye(b, (s * 0.04, -0.4, 0.545), 0.007)
        if b.hi():
            b.blob((0, -0.5, 0.49), 0.009, 'plain_dark', n=4, m=1, noise=0.0)


@asset('rabbit', 'wildlife', 'a rabbit sitting up, ears raised, 0.3 m', ['meadow', 'forest_floor', 'airfield_apron', 'settlement'], ['temperate', 'boreal', 'arid'], per100=0.05, spacing=3,
       cluster=(1, 4, 6), lod0_to=14, cull=90, near=['burrow', 'tussock_a', 'meadow_grass', 'fence_section'], align='upright',
       anim='the ears turn and the nose twitches by UV2 x (ears 1, head 0.5); it bolts for a burrow when the player comes within 8 m: slide it fast along the ground and remove it at the burrow',
       note='near a burrow, on short grass at a strip\'s edge, at dawn and dusk')
def rabbit(b):
    b.ao = (0.04, 0.75)
    coat = grad('#d9cdb8', '#8a7458', 0.03, 0.14)
    sp = [(0.13, 0.07, 0.05, 0.05, 0.06), (0.06, 0.085, 0.075, 0.075, 0.08), (-0.03, 0.1, 0.07, 0.075, 0.09), (-0.09, 0.13, 0.055, 0.06, 0.075), (-0.115, 0.17, 0.04, 0.04)]
    body(b, sp, 'fur', n=8, tint=coat, tip0=0.04)
    b.blob((0, 0.17, 0.07), (0.028, 0.025, 0.028), 'wool', n=5, m=1, noise=0.0, tint='#f4f0e6', sw=0.8)
    hc = '#8f7a5e'
    body(b, [(-0.1, 0.2, 0.04, 0.042), (-0.155, 0.195, 0.036, 0.036), (-0.2, 0.18, 0.02, 0.02)], 'fur', n=7, tint=[hc, hc, '#b9a888'], tip0=0.035, tip1=0.012, sw=0.5)
    for s in (-1, 1):
        # the haunch and the long hind foot, the fore leg, the ear
        b.blob((s * 0.06, 0.07, 0.06), (0.035, 0.065, 0.058), 'fur', n=b.n(6, 4), m=b.n(2, 1), noise=0.0, tint=coat)
        b.tube([(s * 0.065, 0.09, 0.014), (s * 0.068, -0.02, 0.012)], [0.016, 0.012], 'fur', n=b.n(4, 3), tint='#b9a888', cap=(False, True))
        b.tube([(s * 0.035, -0.08, 0.1), (s * 0.035, -0.095, 0.04), (s * 0.035, -0.11, 0.006)], [0.02, 0.012, 0.011], 'fur', n=b.n(4, 3), tint='#a8936f', cap=(False, True))
        e0 = np.array([s * 0.018, -0.1, 0.23])
        b.tube([e0, e0 + (s * 0.012, 0.015, 0.06), e0 + (s * 0.02, 0.035, 0.115)], [0.011, 0.016, 0.004], 'fur', n=b.n(4, 3), tint=['#8f7a5e', '#a08a6c', '#3a3028'], tip=True, sw=1.0,
               up=(0, 1, 0))
        eye(b, (s * 0.034, -0.15, 0.205), 0.0065)
    b.pivot('head', (0, -0.12, 0.2)); b.pivot('ears', (0, -0.1, 0.23))


@asset('seal_on_rock', 'wildlife', 'a grey seal hauled out on a low rock, head raised, 1.7 m (rock 2.2 m; the seal is its own node)', ['shore_rocks', 'water', 'beach'],
       ['temperate', 'boreal', 'tundra'], per100=0.003, spacing=25, cluster=(1, 3, 10), lod0_to=35, cull=450, near=['skerry', 'water_edge', 'shore_rocks'], align='upright',
       anim='the head and neck lift and turn by UV2 x (0 at the belly, 1 at the nose) about the pivot neck; the hind flippers fan by UV2 x about the pivot flippers; '
            'within 15 m it slides off: sink the seal (the child node seal) into the water behind the rock',
       note='on skerries and rocks at the waterline: sink the rock 0.2 to 0.4 m into the sea; the seal is the child node seal, the rock is the root')
def seal_on_rock(b):
    b.ao = (0.1, 0.75)
    b.blob((0, 0.05, 0), (0.85, 1.15, 0.42), 'rock', n=11, m=3, noise=0.16, bottom=-0.25, seed=7, tint=grad('#4f5a4c', '#c9c6bc', 0.0, 0.3))
    if b.hi():
        b.blob((0.75, -0.55, 0), (0.35, 0.4, 0.2), 'rock', n=7, m=2, noise=0.2, bottom=-0.2, seed=9, tint=grad('#4f5a4c', '#b9b6ac', 0.0, 0.2))
    with b.node('seal', (0, 0.0, 0.4)):
        z0 = 0.4
        sp = [(0.82, z0 + 0.1, 0.05, 0.03), (0.66, z0 + 0.05, 0.1, 0.07, 0.06), (0.4, z0 + 0.1, 0.19, 0.14, 0.12), (0.1, z0 + 0.14, 0.24, 0.17, 0.16), (-0.2, z0 + 0.17, 0.23, 0.17, 0.17),
              (-0.45, z0 + 0.25, 0.17, 0.14, 0.15), (-0.6, z0 + 0.4, 0.115, 0.1, 0.11), (-0.7, z0 + 0.52, 0.095, 0.085, 0.09), (-0.83, z0 + 0.54, 0.06, 0.055)]
        skin = grad('#c9c2b0', '#5f666c', z0 + 0.02, z0 + 0.26)
        body(b, sp, 'seal', n=10, tint=skin, tip0=0.03, tip1=0.035, sw=lambda P: np.clip((-P[:, 1] - 0.35) / 0.5, 0, 1) ** 1.5, ph=0.0)
        for s in (-1, 1):
            # the fore flippers lie on the rock; the hind flippers are held up together
            b._add([(s * 0.2, -0.25, z0 + 0.08), (s * 0.24, -0.05, z0 + 0.06), (s * 0.5, 0.1, z0 + 0.0), (s * 0.46, -0.1, z0 + 0.02)],
                   [([0, 1, 2, 3][::s], [(0.1, 0.1), (0.1, 0.5), (0.9, 0.5), (0.9, 0.1)][::s])], 'seal', tint='#4a5056', ds=True)
            b._add([(s * 0.02, 0.8, z0 + 0.1), (s * 0.05, 0.98, z0 + 0.22), (s * 0.19, 1.02, z0 + 0.2), (s * 0.12, 0.84, z0 + 0.1)],
                   [([0, 1, 2, 3][::s], [(0.1, 0.5), (0.9, 0.5), (0.9, 0.9), (0.1, 0.9)][::s])], 'seal', tint='#4a5056', ds=True, sw=0.8)
            eye(b, (s * 0.07, -0.77, z0 + 0.57), 0.014)
        if b.hi():
            b.blob((0, -0.865, z0 + 0.535), 0.016, 'plain_dark', n=4, m=1, noise=0.0)
    b.pivot('neck', (0, -0.45, 0.65)); b.pivot('flippers', (0, 0.8, 0.5))


# ---------------------------------------------------------------- the Stone Choir's (docs/EPIC_ISLANDS.md)
@asset('tropicbird', 'wildlife', 'a white tropicbird in flight, wings spread 1 m, two long tail streamers (each wing its own node)', ['air'], ['tropical'], per100=0.0, spacing=8, cluster=(1, 4, 30),
       shade=False, lod0_to=25, cull=400, near=['cliff', 'shore', 'water'], align='upright',
       anim='the child nodes wing_L and wing_R turn about their origins (the shoulders) on the body\'s long axis: quick shallow beats, +-20 degrees',
       note='the origin is the body\'s centre: place it in the air before a cliff')
def tropicbird(b):
    b.ao = None
    sp = [(0.17, 0.0, 0.016, 0.013), (0.09, 0.0, 0.045, 0.037), (0.0, 0.0, 0.06, 0.05, 0.055), (-0.1, 0.005, 0.056, 0.048, 0.05), (-0.16, 0.012, 0.038, 0.036), (-0.2, 0.016, 0.03, 0.028)]
    _flyer(b, sp, '#fbfaf4', (-0.225, 0.018), 0.034, (0.07, 0.013, '#e0582a', 0.006), 0.47, [-0.02, -0.07, -0.09, -0.02, 0.12], [0.13, 0.14, 0.12, 0.08, 0.02],
           [0.0, 0.03, 0.05, 0.045, 0.02], '#f6f5ee', (0.08, 0.016, 0.03, '#fbfaf4', 0.0), (0.036, -0.09, 0.025))
    for s in (-1, 1):
        # the streamers, as long again as the bird
        b.tube([(s * 0.008, 0.2, 0.0), (s * 0.02, 0.45, 0.012), (s * 0.035, 0.72, -0.012)], [0.008, 0.006, 0.003], 'plain_white', n=3, tint='#fbfaf4', tip=True, sw=0.8)


@asset('dolphin', 'wildlife', 'a slim grey dolphin, 2.3 m (the origin is the middle of its body; the tail is its own node)', ['water'], ['temperate', 'tropical'], per100=0.0, spacing=4,
       cluster=(3, 9, 12), shade=False, lod0_to=60, cull=700, near=['shore', 'reef', 'boat'], align='upright',
       anim='the whole animal goes over an arc out of the water and in again, its nose along the arc; the child node tail beats up and down +-25 degrees',
       note='in water deeper than 4 m, in schools')
def dolphin(b):
    b.ao = None
    skin = grad('#e4e6e2', '#4d5a66', -0.12, 0.06)
    sp = [(0.62, 0.02, 0.07, 0.1), (0.36, 0.01, 0.15, 0.17, 0.17), (0.05, 0.0, 0.2, 0.2, 0.21), (-0.3, 0.0, 0.205, 0.2, 0.2), (-0.6, 0.0, 0.17, 0.18, 0.165), (-0.8, -0.01, 0.12, 0.13, 0.12),
          (-0.88, -0.035, 0.055, 0.05, 0.05), (-1.03, -0.05, 0.038, 0.03, 0.03)]
    body(b, sp, 'seal', n=10, tint=skin, tip1=0.03)
    # the back fin, swept, and the two in front
    b._add([(0, -0.12, 0.18), (0, 0.2, 0.14), (0, 0.24, 0.36), (0, 0.13, 0.39)], [([0, 1, 2, 3], [(0.1, 0.1), (0.1, 0.8), (0.9, 0.8), (0.9, 0.4)])], 'seal', tint='#46525e', ds=True)
    for s in (-1, 1):
        b._add([(s * 0.16, -0.5, -0.1), (s * 0.17, -0.28, -0.12), (s * 0.42, -0.1, -0.24), (s * 0.4, -0.22, -0.22)],
               [([0, 1, 2, 3][::s], [(0.1, 0.1), (0.1, 0.6), (0.9, 0.6), (0.9, 0.2)][::s])], 'seal', tint='#46525e', ds=True)
        eye(b, (s * 0.115, -0.79, 0.0), 0.014)
    with b.node('tail', (0, 0.6, 0.02)):
        body(b, [(1.06, 0.02, 0.03, 0.035), (0.85, 0.02, 0.045, 0.065), (0.6, 0.02, 0.072, 0.102)], 'seal', n=8, tint=skin, sw=0.6)
        for s in (-1, 1):
            b._add([(0, 0.98, 0.02), (s * 0.3, 1.18, 0.02), (s * 0.27, 1.24, 0.02), (0, 1.12, 0.02)],
                   [([0, 1, 2, 3][::s], [(0.1, 0.1), (0.9, 0.3), (0.9, 0.6), (0.1, 0.8)][::s])], 'seal', tint='#46525e', ds=True, sw=1.0)


@asset('turtle_swimming', 'wildlife', 'a green sea turtle swimming, 1.1 m long (each front flipper its own node: wing_L, wing_R)', ['water'], ['tropical'], per100=0.0, spacing=10, cluster=(1, 3, 15),
       shade=False, lod0_to=30, cull=300, near=['reef', 'beach'], align='upright',
       anim='the child nodes wing_L and wing_R turn about their origins on the body\'s long axis: slow beats, +-30 degrees', note='0.3 m under the surface of clear water 1.5 to 6 m deep')
def turtle_swimming(b):
    b.ao = None
    b.blob((0, 0.02, -0.06), (0.37, 0.47, 0.2), 'seal', n=10, m=4, noise=0.02, bottom=-0.08, seed=3, tint=grad('#c9bd8a', '#5d6236', -0.1, 0.03))
    body(b, [(-0.4, 0.0, 0.085, 0.07), (-0.52, 0.015, 0.075, 0.065), (-0.63, 0.015, 0.07, 0.06), (-0.71, 0.0, 0.04, 0.035)], 'seal', n=7, tint='#8f8a55', tip1=0.02)
    for s, name in ((1, 'wing_L'), (-1, 'wing_R')):
        eye(b, (s * 0.062, -0.65, 0.03), 0.01)
        with b.node(name, (s * 0.26, -0.27, -0.02)):
            b._add([(s * 0.24, -0.36, -0.02), (s * 0.27, -0.2, -0.02), (s * 0.55, -0.12, 0.0), (s * 0.78, 0.1, 0.0), (s * 0.6, -0.3, 0.0)],
                   [([0, 1, 2, 3, 4][::s], [(0.1, 0.1), (0.1, 0.6), (0.5, 0.7), (0.9, 0.6), (0.5, 0.1)][::s])], 'seal', tint='#7c7a48', ds=True, sw=0.8)
        b._add([(s * 0.2, 0.32, -0.04), (s * 0.12, 0.42, -0.04), (s * 0.24, 0.64, -0.04), (s * 0.36, 0.55, -0.04)],
               [([0, 1, 2, 3][::-s], [(0.1, 0.1), (0.1, 0.6), (0.9, 0.6), (0.9, 0.2)][::-s])], 'seal', tint='#7c7a48', ds=True, sw=0.5)


@asset('monkey_sitting', 'wildlife', 'a long-tailed grey monkey sitting, 0.55 m tall (the head is its own node, neck; the tail hangs down behind)', ['forest_floor', 'shore_rocks', 'settlement'], ['tropical'],
       per100=0.02, spacing=3, cluster=(2, 9, 8), lod0_to=25, cull=250, near=['cliff', 'big_tree', 'fence_section'], align='upright',
       anim='the child node neck nods and turns +-40 degrees about its origin; the tail swings by UV2 x', note='at the edges of cliffs and on walls, looking out')
def monkey_sitting(b):
    b.ao = (0.06, 0.75)
    coat = grad('#b8b2a4', '#6a655c', 0.1, 0.4)
    body(b, [(0.1, 0.06, 0.09, 0.07), (0.07, 0.15, 0.115, 0.1, 0.1), (0.02, 0.28, 0.1, 0.085, 0.09), (-0.02, 0.38, 0.085, 0.07, 0.075), (-0.035, 0.44, 0.045, 0.045)], 'fur', n=8, tint=coat, tip0=0.02)
    for s in (-1, 1):
        # the knees up, the hands on them
        b.tube([(s * 0.07, 0.05, 0.08), (s * 0.13, -0.13, 0.22), (s * 0.1, -0.12, 0.03), (s * 0.1, -0.2, 0.015)], [0.055, 0.036, 0.022, 0.016], 'fur', n=5, tint=coat, cap=(True, True))
        b.tube([(s * 0.085, -0.02, 0.39), (s * 0.15, -0.05, 0.27), (s * 0.12, -0.17, 0.23)], [0.032, 0.024, 0.016], 'fur', n=5, tint=coat, cap=(True, True))
    b.tube([(0, 0.13, 0.05), (0, 0.24, 0.03), (0.03, 0.33, -0.1), (0.02, 0.31, -0.32), (0.05, 0.36, -0.46)], [0.022, 0.018, 0.016, 0.014, 0.012], 'fur', n=5, tint='#6a655c', cap=(True, True), sw=0.8)
    with b.node('neck', (0, -0.03, 0.43)):
        b.blob((0, -0.045, 0.485), (0.07, 0.075, 0.072), 'fur', n=8, m=3, noise=0.0, tint=grad('#8f897c', '#5c574e', 0.44, 0.53), sw=0.6)
        b.blob((0, -0.105, 0.47), (0.04, 0.035, 0.035), 'fur', n=6, m=2, noise=0.0, tint='#3a332e', sw=0.7)
        for s in (-1, 1):
            b.blob((s * 0.07, -0.03, 0.49), (0.012, 0.022, 0.026), 'fur', n=5, m=1, noise=0.0, tint='#4a433c', sw=0.7)
            eye(b, (s * 0.024, -0.118, 0.495), 0.008)
